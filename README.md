# Neon Browser

Neon Browser is a browser-style frontend with a server-side fetch proxy deployed as a Firebase Cloud Function. Firebase Hosting serves the UI and rewrites `/api/**` requests to the `neonProxy` function.

## Deploy

1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Install the CLI: `npm install -g firebase-tools`.
3. Sign in: `firebase login`.
4. Copy `.firebaserc.example` to `.firebaserc` and replace the placeholder with your Firebase project ID.
5. Install function dependencies: `cd functions && npm install && cd ..`.
6. Deploy: `firebase deploy --only hosting,functions`.

After deployment, Firebase Hosting gives you a public `web.app` URL. Opening that URL loads Neon Browser; browsing is handled by the server-side function.

## Proxy limits and safety

- Public HTTP and HTTPS destinations only; localhost and common private/reserved IP ranges are rejected, including redirect targets.
- GET and HEAD only. Visitor cookies, authorization headers, and request bodies are not forwarded.
- 8 MB maximum response body, 25-second upstream timeout, and five redirects.
- Common HTML links, media references, srcsets, and CSS `url()` references are rewritten through the proxy.
- Some websites will still fail because of authentication, anti-bot protections, complex JavaScript/API calls, streaming, or browser security requirements.

This is an experimental public web proxy, not an anonymity or privacy service. The server can see requested URLs and fetched content. Do not enter passwords or sensitive information. Before sharing widely, add Firebase App Check, authentication, rate limiting/quotas, and monitoring to control abuse and unexpected billing. DNS checks are defense-in-depth and do not replace a hardened egress network policy.
