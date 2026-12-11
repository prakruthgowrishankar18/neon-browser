(() => {
  const $ = id => document.getElementById(id);
  const state = { tabs: [], active: 0 };
  const normalize = value => {
    let raw = value.trim();
    if (!raw) return "";
    if (!/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(raw)) {
      raw = raw.includes(".") && !raw.includes(" ") ? "https://" + raw : "https://www.google.com/search?q=" + encodeURIComponent(raw);
    }
    try {
      const u = new URL(raw);
      if (!["http:", "https:"].includes(u.protocol)) return "";
      return u.href;
    } catch { return ""; }
  };
  const proxyUrl = url => "/api/proxy?url=" + encodeURIComponent(url);
  const current = () => state.tabs[state.active];
  function addTab(url = "") {
    state.tabs.push({ url, title: "New tab", history: [], index: -1 });
    state.active = state.tabs.length - 1;
    render();
    if (url) navigate(url);
  }
  function render() {
    $("tabs").innerHTML = "";
    state.tabs.forEach((tab, i) => {
      const b = document.createElement("button");
      b.className = "tab" + (i === state.active ? " active" : "");
      b.textContent = tab.title;
      b.addEventListener("click", () => { state.active = i; render(); showCurrent(); });
      const x = document.createElement("span"); x.className = "x"; x.textContent = "×";
      x.addEventListener("click", e => { e.stopPropagation(); state.tabs.splice(i,1); if (!state.tabs.length) addTab(); else { state.active = Math.max(0, state.active - (i <= state.active ? 1 : 0)); render(); showCurrent(); } });
      b.appendChild(x); $("tabs").appendChild(b);
    });
  }
  function showCurrent() {
    const tab = current();
    const hasPage = !!tab?.url;
    $("welcome").classList.toggle("hidden", hasPage);
    $("browser").classList.toggle("hidden", !hasPage);
    $("address").value = tab?.url || "";
    if (!hasPage) return;
    $("pageLabel").textContent = tab.url;
    $("page").src = proxyUrl(tab.url);
    $("blocked").classList.add("hidden");
    $("back").disabled = tab.index <= 0;
    $("forward").disabled = tab.index >= tab.history.length - 1;
  }
  function navigate(url, push = true) {
    const safe = normalize(url);
    if (!safe) { alert("Enter a valid http:// or https:// website address."); return; }
    const tab = current();
    if (push) { tab.history = tab.history.slice(0, tab.index + 1); tab.history.push(safe); tab.index++; }
    tab.url = safe;
    try { tab.title = new URL(safe).hostname.replace(/^www\./, ""); } catch {}
    render(); showCurrent();
  }
  $("addressForm").addEventListener("submit", e => { e.preventDefault(); navigate($("address").value); });
  $("welcomeForm").addEventListener("submit", e => { e.preventDefault(); navigate($("welcomeAddress").value); });
  $("back").addEventListener("click", () => { const t=current(); if(t.index>0){t.index--;t.url=t.history[t.index];showCurrent();} });
  $("forward").addEventListener("click", () => { const t=current(); if(t.index<t.history.length-1){t.index++;t.url=t.history[t.index];showCurrent();} });
  $("reload").addEventListener("click", () => { if(current()?.url) $("page").src = proxyUrl(current().url); });
  $("newTab").addEventListener("click", () => addTab());
  $("home").addEventListener("click", e => { e.preventDefault(); addTab(); });
  $("fullscreen").addEventListener("click", () => { const el=$("browser"); if(el.requestFullscreen) el.requestFullscreen(); });
  $("openExternal").addEventListener("click", () => { if(current()?.url) window.open(current().url, "_blank", "noopener,noreferrer"); });
  $("blockedOpen").addEventListener("click", () => $("openExternal").click());
  $("copyUrl").addEventListener("click", async () => { if(current()?.url) { try { await navigator.clipboard.writeText(current().url); $("copyUrl").textContent="Copied"; setTimeout(()=>$("copyUrl").textContent="Copy URL",1200); } catch {} } });
  $("page").addEventListener("load", () => $("blocked").classList.add("hidden"));
  $("page").addEventListener("error", () => $("blocked").classList.remove("hidden"));
  document.querySelectorAll("[data-url]").forEach(b => b.addEventListener("click", () => navigate(b.dataset.url)));
  addTab();
})();