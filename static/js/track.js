/* Labels the site's links for Umami (loaded only when an Umami Website ID is set in site.json).
   - Every App Store link → event "App Store click" with "placement" (where on the page the badge sits:
     nav, hero, demo, demo-app, features, end-cta, in-article, page-cta, footer) and "page" (the path).
     All site links share one App Store campaign token (ct=website), so App Store Connect shows website
     traffic as a single campaign and this is where the per-badge breakdown lives.
   - Social profile links → event "Social click".
   - First tap inside the interactive demo → event "Demo used" (once per page view).
   Umami's own tracker sends these; nothing here stores anything or identifies a visitor. */
(function () {
  "use strict";
  function placement(a) {
    if (a.closest(".nav")) return "nav";
    if (a.closest("footer")) return "footer";
    if (a.closest("#bm-demo")) return "demo-app";
    if (a.closest("#try")) return "demo";
    if (a.closest(".hero-grid,.hero")) return "hero";
    if (a.closest(".all-features,#everything,#features")) return "features";
    if (a.closest(".endcta")) return "end-cta";
    if (a.closest("article,.prose")) return "in-article";
    return "page-cta";
  }
  function label() {
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="apps.apple.com"]'), function (a) {
      a.setAttribute("data-umami-event", "App Store click");
      a.setAttribute("data-umami-event-placement", placement(a));
      a.setAttribute("data-umami-event-page", location.pathname);
    });
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="instagram.com"],a[href*="tiktok.com"],a[href*="facebook.com"],a[href*="x.com/"]'), function (a) {
      a.setAttribute("data-umami-event", "Social click");
      a.setAttribute("data-umami-event-network", a.hostname.replace(/^www\./, ""));
    });
    var demo = document.getElementById("bm-demo");
    if (demo) {
      var sent = false;
      demo.addEventListener("pointerdown", function () {
        if (sent || !window.umami) return;
        sent = true; window.umami.track("Demo used");
      }, { passive: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", label); else label();
})();
