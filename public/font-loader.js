// Non-blocking webfont loading. index.html preloads the Google Fonts
// stylesheet (fetch starts early, render does not wait); this script —
// deferred, same-origin, CSP script-src 'self' compatible, no inline
// handler — applies it after first paint. Text renders immediately in
// system fallbacks and swaps (display=swap) when fonts arrive.
// Families: Plus Jakarta Sans (display) + Inter (UI) + JetBrains Mono,
// Noto Sans/Serif Devanagari for Hindi. Fraunces/Manrope are kept during
// the design transition so the current CSS layer never falls back to a
// serif default; remove them once no CSS references them.
(function () {
  var HREF = "https://fonts.googleapis.com/css2"
    + "?family=Plus+Jakarta+Sans:wght@600;700;800"
    + "&family=Inter:wght@400;500;600;700"
    + "&family=JetBrains+Mono:wght@400;600"
    + "&family=Noto+Sans+Devanagari:wght@400;600"
    + "&family=Noto+Serif+Devanagari:wght@600"
    + "&family=Fraunces:opsz,wght@9..144,600"
    + "&family=Manrope:wght@400;600;800"
    + "&display=swap";
  function apply() {
    if (document.querySelector('link[data-mco-fonts="applied"]')) return;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = HREF;
    link.setAttribute("data-mco-fonts", "applied");
    document.head.appendChild(link);
  }
  if ("requestIdleCallback" in window) {
    requestIdleCallback(apply, { timeout: 1200 });
  } else if (document.readyState === "complete") {
    setTimeout(apply, 0);
  } else {
    window.addEventListener("load", function () { setTimeout(apply, 0); }, { once: true });
  }
})();
