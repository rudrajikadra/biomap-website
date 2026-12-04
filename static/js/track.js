/* Labels the site's links for Umami (loaded only when an Umami Website ID is set in site.json).
   - Every App Store link → event "App Store click", with the link's campaign token as "placement"
     (web-nav, web-home, web-demo, a blog post's ct…), so clicks line up with App Store Connect campaigns.
   - Social profile links → event "Social click".
   - First tap inside the interactive demo → event "Demo used" (once per page view).
   Umami's own tracker sends these; nothing here stores anything or identifies a visitor. */
(function () {
  "use strict";
  function label() {
    Array.prototype.forEach.call(document.querySelectorAll('a[href*="apps.apple.com"]'), function (a) {
      var ct = "";
      try { ct = new URL(a.href).searchParams.get("ct") || ""; } catch (e) {}
      a.setAttribute("data-umami-event", "App Store click");
      a.setAttribute("data-umami-event-placement", ct || "untagged");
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
