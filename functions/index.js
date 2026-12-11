"use strict";

const { onRequest } = require("firebase-functions/v2/https");
const dns = require("node:dns").promises;
const net = require("node:net");

const MAX_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 25000;
const MAX_REDIRECTS = 5;

function isPrivateIPv4(ip) {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (p[2] === 0 || p[2] === 2)))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && p[2] === 100))) ||
    (a === 203 && b === 0 && p[2] === 113);
}

function isPublicAddress(ip) {
  const family = net.isIP(ip);
  if (family === 4) return !isPrivateIPv4(ip);
  if (family === 6) {
    const value = ip.toLowerCase();
    return (value.startsWith("2") || value.startsWith("3")) &&
      !value.startsWith("2001:db8:") && !value.startsWith("2001:0000:");
  }
  return false;
}

async function validateDestination(url) {
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP and HTTPS URLs are supported.");
  if (url.username || url.password) throw new Error("URLs containing credentials are not supported.");
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("Private network destinations are blocked.");
  }
  const records = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true, verbatim: true });
  if (!records.length || records.some(({ address }) => !isPublicAddress(address))) {
    throw new Error("Private or non-public network destinations are blocked.");
  }
}

function proxiedUrl(raw, baseUrl) {
  const value = raw.trim();
  if (!value || value.startsWith("#") || /^(data:|javascript:|mailto:|tel:|blob:)/i.test(value)) return raw;
  try {
    const absolute = new URL(value, baseUrl);
    if (!["http:", "https:"].includes(absolute.protocol)) return raw;
    return "/api/proxy?url=" + encodeURIComponent(absolute.href);
  } catch { return raw; }
}

function rewriteHtml(html, baseUrl) {
  return html
    .replace(/\b(href|src|action|poster)\s*=\s*(["'])(.*?)\2/gi,
      (match, attr, quote, value) => attr + "=" + quote + proxiedUrl(value, baseUrl) + quote)
    .replace(/\bsrcset\s*=\s*(["'])(.*?)\1/gi, (match, quote, value) => {
      const rewritten = value.split(",").map(item => {
        const parts = item.trim().split(/\s+/);
        parts[0] = proxiedUrl(parts[0], baseUrl);
        return parts.join(" ");
      }).join(", ");
      return "srcset=" + quote + rewritten + quote;
    });
}

function rewriteCss(css, baseUrl) {
  return css.replace(/url\(\s*(["']?)(.*?)\1\s*\)/gi,
    (match, quote, value) => "url(" + quote + proxiedUrl(value, baseUrl) + quote + ")");
}

exports.neonProxy = onRequest(
  { region: "us-central1", timeoutSeconds: 60, memory: "512MiB", maxInstances: 20 },
  async (req, res) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "no-referrer");
    if (req.method === "OPTIONS") return res.status(204).end();
    if (!["GET", "HEAD"].includes(req.method)) return res.status(405).send("Only GET and HEAD are supported.");
    if (req.path !== "/api/proxy") return res.status(404).send("Not found.");

    let target;
    try {
      target = new URL(String(req.query.url || ""));
      await validateDestination(target);
    } catch (error) {
      return res.status(400).type("text/plain").send(error.message || "Enter a valid public URL.");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      let response;
      let current = target;
      for (let i = 0; i <= MAX_REDIRECTS; i++) {
        await validateDestination(current);
        response = await fetch(current, {
          method: req.method,
          redirect: "manual",
          signal: controller.signal,
          headers: {
            "User-Agent": "NeonBrowser/1.0",
            "Accept": req.get("accept") || "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
            "Accept-Language": req.get("accept-language") || "en-US,en;q=0.8"
          }
        });
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        const location = response.headers.get("location");
        if (!location || i === MAX_REDIRECTS) return res.status(502).send("Too many redirects.");
        current = new URL(location, current);
      }

      const contentType = response.headers.get("content-type") || "application/octet-stream";
      const length = Number(response.headers.get("content-length") || 0);
      if (length > MAX_BYTES) return res.status(413).send("Response exceeds the 8 MB limit.");
      res.status(response.status);
      res.set("Cache-Control", "no-store");
      res.set("Content-Security-Policy", "frame-ancestors 'self'");
      for (const header of ["content-language", "last-modified"]) {
        const value = response.headers.get(header);
        if (value) res.set(header, value);
      }
      if (req.method === "HEAD") {
        res.set("Content-Type", contentType);
        return res.end();
      }
      const body = Buffer.from(await response.arrayBuffer());
      if (body.length > MAX_BYTES) return res.status(413).send("Response exceeds the 8 MB limit.");
      if (/text\/html|application\/xhtml\+xml/i.test(contentType)) {
        res.set("Content-Type", "text/html; charset=utf-8");
        return res.send(rewriteHtml(body.toString("utf8"), current));
      }
      if (/text\/css/i.test(contentType)) {
        res.set("Content-Type", "text/css; charset=utf-8");
        return res.send(rewriteCss(body.toString("utf8"), current));
      }
      res.set("Content-Type", contentType);
      return res.send(body);
    } catch (error) {
      const timeout = error.name === "AbortError";
      return res.status(timeout ? 504 : 502).type("text/plain")
        .send(timeout ? "The destination timed out." : "Unable to fetch this destination.");
    } finally {
      clearTimeout(timer);
    }
  }
);
