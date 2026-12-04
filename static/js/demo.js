/* BioMap interactive demo — a view-only, sample-data rebuild of the app's Refined (2.0) dark UI:
   Dashboard, biomarker Trends, Timeline (+ report sheet), Summary, search and the profile menu.
   Data: window.BM_DEMO_DATA (generated from Marketing/demo-data/01-family-baseline.json — fictional
   people, invented values). Classification, range-bar maths and insight wording are ported from the
   app (BiomarkerReference.swift, Models.swift BiomarkerScale). The UI is laid out at the iPhone's own
   402 × 874 pt and scaled to fit. No storage, no network, nothing can be added or deleted. */
(function () {
  "use strict";
  var root = document.getElementById("bm-demo");
  var DATA = window.BM_DEMO_DATA;
  if (!root || !DATA) return;

  var UIW = 402;
  var C = { ok: "#35D17C", warn: "#FFB340", crit: "#FF4F6D", okM: "#3F5F4E", warnM: "#685436", critM: "#68363E" };
  var AV = { indigo_teal: "#5E5CE6", pink_orange: "#F2677E", blue_cyan: "#2F7CF6", green_mint: "#34C26B", orange_red: "#F7931E" };
  var NOTE = { user: ["You", "#7D7AFF", "note"], doctor: ["Doctor", "#40C8E0", "steth"], vaccine: ["Vaccine", "#BF5AF2", "syringe"] };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS_L = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var NOW = new Date(); NOW.setHours(12, 0, 0, 0);
  var DAY = 864e5;

  /* ---------- helpers ---------- */
  function D(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function num(v) { return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100); }          // formatNumber
  function ins(v) { return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10); }
  function bound(v) {                                                                                       // BiomarkerScale.boundLabel
    var m = Math.abs(v), t;
    if (m >= 100) t = v.toFixed(0); else if (m >= 10) t = v.toFixed(1); else if (m >= 1) t = v.toFixed(2);
    else if (m === 0) return "0"; else t = String(Number(v.toPrecision(2)));
    return t.indexOf(".") >= 0 ? t.replace(/\.?0+$/, "") : t;
  }
  function shortDate(s) { var d = D(s); return MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear(); }
  function longDate(s) { var d = D(s); return MONTHS_L[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear(); }
  function byName(a, b) { var x = a.name.toLowerCase(), y = b.name.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; }

  /* ---------- classification + scale (ported) ---------- */
  var ZN = ["Well Below Range", "Below Range", "In Range", "Above Range", "Well Above Range"];
  var ZS = ["Well Below", "Below", "In Range", "Above", "Well Above"];
  var ZC = ["crit", "warn", "ok", "warn", "crit"];
  function classify(v, r) {                                                                                 // r = [cl, nl, nh, ch]
    if (r[0] != null && v < r[0]) return 0;
    if (r[1] != null && v < r[1]) return 1;
    if (r[2] != null && v > r[2]) return r[3] != null && v > r[3] ? 4 : 3;
    if (r[3] != null && v > r[3]) return 4;
    return 2;
  }
  function tier(z) { return z === 0 || z === 4 ? 0 : z === 1 || z === 3 ? 1 : 2; }
  function scaleOf(r, fallbackMax) {                                                                         // BiomarkerScale.from
    var cl = r[0], nl = r[1], nh = r[2], ch = r[3];
    var lowK = [cl, nl, nh, ch].filter(function (x) { return x != null; })[0];
    var highK = [ch, nh, nl, cl].filter(function (x) { return x != null; })[0];
    var pad = highK > lowK ? (highK - lowK) * 0.15 : Math.max(1, Math.abs(lowK) * 0.4);
    var lo = (cl != null ? cl : nl);
    var barMin = lo != null ? Math.max(0, lo - pad) : 0;
    var top = ch != null ? ch : nh;
    var barMax = top != null ? top + pad : Math.max(fallbackMax, (nl != null ? nl : lowK) + pad);
    var t1 = cl != null ? cl : barMin, t2 = nl != null ? nl : t1, t3 = nh != null ? nh : barMax, t4 = ch != null ? ch : barMax;
    return [barMin, t1, t2, t3, t4, barMax];
  }

  /* ---------- model ---------- */
  var S = { p: 0, tab: "dashboard", stack: [], menu: null, search: null, sheet: null, sumF: null, tlF: "all", range: "2Y", tip: null };
  var cache = {};
  function P() { return DATA.profiles[S.p]; }
  function model(pi) {
    if (cache[pi]) return cache[pi];
    var p = DATA.profiles[pi], hist = {};
    p.reports.forEach(function (rep) {
      Object.keys(rep.e).forEach(function (n) { (hist[n] = hist[n] || []).push({ d: rep.d, v: rep.e[n] }); });
    });
    var markers = Object.keys(hist).map(function (n) {
      var ref = DATA.ref[n + "|" + p.sex], r = ref.slice(1), h = hist[n].sort(function (a, b) { return D(a.d) - D(b.d); });
      h.forEach(function (x) { x.z = classify(x.v, r); });
      var last = h[h.length - 1], maxV = Math.max.apply(0, h.map(function (x) { return x.v; }));
      return { name: n, unit: ref[0], r: r, h: h, v: last.v, z: last.z, sc: scaleOf(r, maxV) };
    }).sort(byName);
    var idx = {}; markers.forEach(function (m) { idx[m.name] = m; });
    return (cache[pi] = { markers: markers, idx: idx, p: p });
  }
  function M() { return model(S.p); }

  /* ---------- icons (SF Symbol look-alikes) ---------- */
  var I = {
    search: '<svg viewBox="0 0 24 24" class="st"><circle cx="10.5" cy="10.5" r="6.6"/><path d="m15.4 15.4 5 5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" class="st chev"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></svg>',
    back: '<svg viewBox="0 0 24 24" class="st"><path d="m14.5 5-7 7 7 7"/></svg>',
    plus: '<svg viewBox="0 0 24 24" class="st"><path d="M12 5v14M5 12h14"/></svg>',
    pin: '<svg viewBox="0 0 24 24" class="fi"><path d="M8.2 3h7.6l-1.1 6.2 3 3.3v1.6h-4.8V21l-.9 1-.9-1v-6.9H6.3v-1.6l3-3.3z"/></svg>',
    lines: '<svg viewBox="0 0 24 24" class="st"><path d="M4.5 7.5h15M7 12h10M9.5 16.5h5"/></svg>',
    close: '<svg viewBox="0 0 24 24" class="st"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/></svg>',
    doc: '<svg viewBox="0 0 24 24" class="st thin"><path d="M7 3.5h6.5l4.5 4.5v12.5H7z"/><path d="M13.5 3.5V8H18M9.8 12.5h5.4M9.8 15.5h5.4M9.8 9.5h2"/></svg>',
    drop: '<svg viewBox="0 0 24 24" class="st thin"><path d="M12 3.6s5.6 6.2 5.6 10.4a5.6 5.6 0 0 1-11.2 0C6.4 9.8 12 3.6 12 3.6z"/></svg>',
    note: '<svg viewBox="0 0 24 24" class="st thin"><path d="M12 5H6.5A2 2 0 0 0 4.5 7v10.5a2 2 0 0 0 2 2H17a2 2 0 0 0 2-2V12"/><path d="M18 3.8a1.8 1.8 0 0 1 2.6 2.6l-8.3 8.3-3.4.8.8-3.4z"/></svg>',
    steth: '<svg viewBox="0 0 24 24" class="st thin"><path d="M6 3.5v5.5a4.5 4.5 0 0 0 9 0V3.5"/><path d="M10.5 13.5v1.8a4.2 4.2 0 0 0 8.4 0v-2.6"/><circle cx="18.9" cy="10.9" r="1.9"/></svg>',
    syringe: '<svg viewBox="0 0 24 24" class="st thin"><path d="m17.5 2.5 4 4M16.5 6.5l2.8-2.8M18.5 8.5 9 18l-4 1 1-4 9.5-9.5zM13.5 8.5l2 2M10.5 11.5l2 2"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" class="st thin"><path d="M4.5 19.5h3.6L19 8.6a2.5 2.5 0 0 0-3.6-3.6L4.5 15.9z"/></svg>',
    lab: '<svg viewBox="0 0 24 24" class="st thin"><rect x="3.5" y="7" width="17" height="12.5" rx="2"/><path d="M9 7V4.5h6V7M12 10.2v6M9 13.2h6"/></svg>',
    info: '<svg viewBox="0 0 24 24" class="st thin"><circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.2M12 7.8v.2"/></svg>',
    xfill: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="rgba(235,235,245,.6)"/><path d="m8.8 8.8 6.4 6.4m0-6.4-6.4 6.4" stroke="#1c1c1e" stroke-width="2" stroke-linecap="round"/></svg>',
    check: '<svg viewBox="0 0 24 24" class="st ck"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'
  };
  function glyph(z) {
    var path = z === 2 ? '<path d="m7.6 12.3 2.9 2.9 5.9-6.1"/>' : (z < 2 ? '<path d="M12 7.3v9.2M8.2 12.8 12 16.6l3.8-3.8"/>' : '<path d="M12 16.7V7.5M8.2 11.2 12 7.4l3.8 3.8"/>');
    return '<svg viewBox="0 0 24 24" class="sg ' + ZC[z] + '"><circle cx="12" cy="12" r="10.5"/>' + path + "</svg>";
  }
  function badge(z) { return '<span class="badge' + (z === 2 ? "" : " out") + '">' + glyph(z) + ZN[z] + "</span>"; }

  /* ---------- shared pieces ---------- */
  function avatarBtn() {
    var p = P();
    return '<button class="hc av" data-act="menu" aria-label="Switch profile: ' + esc(p.name) + '"><span style="background:' + AV[p.color] + '">' + esc(p.initials) + "</span></button>";
  }
  function header(title, sub, btns) {
    return '<header class="hdr"><div class="ht"><h3>' + title + "</h3><p>" + sub + '</p></div><div class="hb">' + btns + "</div></header>";
  }
  function zoneBar(m) {
    var sc = m.sc, span = sc[5] - sc[0] || 1, vis = [], gap = 4, W = 322;
    for (var i = 0; i < 5; i++) if (sc[i + 1] - sc[i] > 0) vis.push(i);
    var usable = W - gap * (vis.length - 1), x = 0, segs = "";
    vis.forEach(function (i) {
      var w = Math.max(usable * (sc[i + 1] - sc[i]) / span, 3);
      segs += '<i style="left:' + x.toFixed(1) + "px;width:" + w.toFixed(1) + "px;background:" + (i === m.z ? C[ZC[i]] : C[ZC[i] + "M"]) + '"></i>';
      x += w + gap;
    });
    var f = Math.min(Math.max((m.v - sc[0]) / span, 0), 1);
    var labels = "", lastX = -99;
    for (var j = 1; j < 5; j++) {
      if (!(sc[j] - sc[j - 1] > 0 && sc[j + 1] - sc[j] > 0)) continue;
      var lx = W * (sc[j] - sc[0]) / span;
      if (lx - lastX >= 40) { labels += '<b style="left:' + lx.toFixed(1) + 'px">' + bound(sc[j]) + "</b>"; lastX = lx; }
    }
    return '<div class="zb"><div class="trk">' + segs + '<em style="left:' + (W * f).toFixed(1) + "px;border-color:" + C[ZC[m.z]] + '"></em></div><div class="zl">' + labels + "</div></div>";
  }
  function markerCard(m) {
    return '<button class="card mk" data-open="' + esc(m.name) + '"><div class="mr"><div class="ml"><div class="mn">' + esc(m.name) + "</div>" + badge(m.z) +
      '</div><div class="mv"><span>' + num(m.v) + "</span><small>" + esc(m.unit) + "</small>" + I.chev + "</div></div>" + zoneBar(m) + "</button>";
  }
  function row(m, v, z) {
    return '<button class="row" data-open="' + esc(m.name) + '"><div class="rl"><div class="rn">' + esc(m.name) + "</div>" + badge(z) +
      '</div><div class="rv"><span>' + num(v) + "</span><small>" + esc(m.unit) + "</small>" + I.chev + "</div></button>";
  }
  function tiles(list, sel, attr) {
    var n = [0, 0, 0];
    list.forEach(function (z) { n[tier(z) === 2 ? 0 : tier(z) === 1 ? 1 : 2]++; });
    var defs = [["ok", "In Range"], ["warn", "Out of Range"], ["crit", "Well Out of Range"]];
    return '<div class="tiles">' + defs.map(function (d, i) {
      var tag = attr ? "button" : "div";
      return "<" + tag + ' class="tile ' + d[0] + (n[i] ? "" : " zero") + (sel === i ? " sel" : "") + '"' + (attr ? " " + attr + '="' + i + '"' : "") +
        "><b>" + n[i] + "</b><span><i></i>" + d[1] + "</span></" + tag + ">";
    }).join("") + "</div>";
  }
  function sections(items) {
    return [[0, "Well Out of Range"], [1, "Out of Range"], [2, "In Range"]].map(function (s) {
      var it = items.filter(function (x) { return tier(x.z) === s[0]; });
      return it.length ? '<p class="sl">' + s[1] + '</p><div class="grp">' + it.map(function (x) { return row(x.m, x.v, x.z); }).join("") + "</div>" : "";
    });
  }

  /* ---------- screens ---------- */
  function dashboard() {
    var mm = M(), p = P();
    var prim = mm.markers.filter(function (m) { return p.pinned.indexOf(m.name) >= 0; });
    var rest = mm.markers.filter(function (m) { return p.pinned.indexOf(m.name) < 0; });
    return header("BioMap", "Blood Test Tracker", '<button class="hc" data-act="search" aria-label="Search biomarkers">' + I.search + "</button>" + avatarBtn()) +
      '<div class="scr"><div class="pg">' +
      (prim.length ? '<p class="sl">Primary Markers</p>' + prim.map(markerCard).join("") +
        '<button class="card exp" data-act="toast">' + I.doc + "<span>Export Report</span>" + I.chev + "</button>" : "") +
      '<p class="sl">' + (prim.length ? "More Biomarkers" : "All Biomarkers") + "</p>" + rest.map(markerCard).join("") + "</div></div>";
  }

  function searchView() {
    var q = S.search.trim().toLowerCase(), mm = M();
    var res = mm.markers.filter(function (m) { return m.name.toLowerCase().indexOf(q) >= 0; });
    return '<header class="hdr srch"><label class="sf">' + I.search + '<input type="search" placeholder="Search biomarkers..." value="' + esc(S.search) + '" aria-label="Search biomarkers" autocomplete="off">' +
      (S.search ? '<button class="sx" data-act="sclear" aria-label="Clear">' + I.xfill + "</button>" : "") + '</label><button class="cancel" data-act="close">Cancel</button></header>' +
      '<div class="scr"><div class="pg">' + (q ? (res.length ? res.map(markerCard).join("") : '<div class="empty"><b>No Results</b><span>No biomarkers match “' + esc(S.search) + '”.</span></div>') :
        '<p class="sl">All Biomarkers</p>' + mm.markers.map(markerCard).join("")) + "</div></div>";
  }

  function summary() {
    var mm = M(), f = S.sumF;
    var items = mm.markers.map(function (m) { return { m: m, v: m.v, z: m.z }; });
    var secs = sections(items).map(function (html, ti) {
      var tileIdx = ti === 2 ? 0 : ti === 1 ? 1 : 2;
      return f != null && f !== tileIdx ? "" : html;
    }).join("");
    return header("Summary", "Health Overview", '<button class="hc" data-act="search" aria-label="Search biomarkers">' + I.search + "</button>" + avatarBtn()) +
      '<div class="scr"><div class="pg">' + tiles(items.map(function (x) { return x.z; }), f, "data-sum") + secs + "</div></div>";
  }

  function reportTitle(r) { return ({ PDF: "PDF", Scan: "Scanned", Photos: "Photos", CSV: "CSV", Manual: "Manual", Merged: "Merged" }[r.src] || r.src) + " Blood Report"; }
  function reportRows(r) {
    var mm = M();
    return Object.keys(r.e).map(function (n) { var m = mm.idx[n]; return { m: m, v: r.e[n], z: classify(r.e[n], m.r) }; });
  }

  function timeline() {
    var p = P(), items = [];
    p.reports.forEach(function (r, i) {
      var rows = reportRows(r).sort(function (a, b) { return tier(a.z) - tier(b.z) || byName(a.m, b.m); });
      var worst = rows.reduce(function (w, x) { return tier(x.z) < tier(w) ? x.z : w; }, 2);
      items.push({ kind: "report", d: r.d, r: r, i: i, rows: rows, worst: worst });
    });
    p.notes.forEach(function (n) { items.push({ kind: n.k, d: n.d, n: n }); });
    items = items.filter(function (it) { return S.tlF === "all" || (S.tlF === "reports" ? it.kind === "report" : it.kind !== "report"); })
      .sort(function (a, b) { return D(b.d) - D(a.d); });
    var latest = p.reports.length ? p.reports[p.reports.length - 1].d : null;
    var h = '<div class="tl"><div class="yr">' + NOW.getFullYear() + "</div>" +
      '<div class="ev today"><div class="dc"><b>' + NOW.getDate() + "</b><small>" + DAYS[NOW.getDay()] + "<br>" + MONTHS[NOW.getMonth()] + '</small></div><div class="nd ring"></div><div class="tdy">Today</div></div>';
    var prev = NOW, year = NOW.getFullYear();
    items.forEach(function (it) {
      var d = D(it.d), months = Math.round((prev - d) / DAY / 30.44);
      if (months >= 1) h += '<div class="gap">≈ ' + months + (months === 1 ? " month" : " months") + "</div>";
      if (d.getFullYear() !== year) { year = d.getFullYear(); h += '<div class="yr">' + year + "</div>"; }
      prev = d;
      var dc = '<div class="dc"><b>' + d.getDate() + "</b><small>" + MONTHS[d.getMonth()] + " " + d.getFullYear() + "</small></div>", body, node;
      if (it.kind === "report") {
        node = C[ZC[it.worst]];
        body = '<button class="card ev-c" data-report="' + it.i + '"><div class="cap rep">' + I.drop + '<span class="ct">' + esc(reportTitle(it.r) + " - " + it.r.lab) + "</span>" +
          (it.d === latest ? '<span class="lat">· Latest</span>' : "") + "</div>" +
          it.rows.slice(0, 3).map(function (x) {
            return '<div class="pr"><i style="background:' + C[ZC[x.z]] + '"></i><span>' + esc(x.m.name) + "</span><b>" + num(x.v) + "</b><small>" + esc(x.m.unit) + "</small></div>";
          }).join("") + (it.rows.length > 3 ? '<div class="more">+' + (it.rows.length - 3) + " more markers</div>" : "") + "</button>";
      } else {
        var k = NOTE[it.kind] || NOTE.user, n = it.n;
        var cap = it.kind === "doctor" && n.a ? n.a : k[0];
        var text = it.kind === "vaccine" ? (n.v + (n.vd ? " · " + n.vd : "")) : n.b;
        node = k[1];
        body = '<div class="card ev-c nt"><div class="cap" style="color:' + k[1] + '">' + I[k[2]] + "<span>" + esc(cap) + '</span><span class="pen">' + I.pencil + "</span></div><p>" + esc(text || k[0]) + "</p></div>";
      }
      h += '<div class="ev">' + dc + '<div class="nd" style="background:' + node + '"></div>' + body + "</div>";
    });
    h += '<div class="end">End of history</div><p class="disc">' + I.info + "<span>Informational only — not medical advice or a diagnosis. Consult a qualified healthcare professional.</span></p></div>";
    var nN = p.notes.length;
    return header("Timeline", p.reports.length + (p.reports.length === 1 ? " report" : " reports") + " · " + nN + (nN === 1 ? " note" : " notes"),
      '<button class="hc" data-act="tlmenu" aria-label="Filter timeline">' + I.lines + '</button><button class="hc acc" data-act="toast" aria-label="Add to timeline">' + I.plus + "</button>" + avatarBtn()) +
      '<div class="scr"><div class="pg">' + h + "</div></div>";
  }

  function detail(name) {
    var m = M().idx[name];
    if (!m) { S.stack = []; return view(); }
    var r = m.r, insight = "Your " + m.name + " is " + ["well below", "below", "within", "above", "well above"][m.z] + " the reference range at " + ins(m.v) + " " + m.unit + ". " +
      (r[1] != null && r[2] != null ? "BioMap's reference range is " + bound(r[1]) + "–" + bound(r[2]) + " " + m.unit + "." :
        r[2] != null ? "BioMap's reference upper limit is " + bound(r[2]) + " " + m.unit + "." : "BioMap's reference lower limit is " + bound(r[1]) + " " + m.unit + ".") + " " +
      (m.z === 2 ? "This result sits inside that range. Ranges vary between laboratories — the one printed on your own report is the one that applies to you."
        : "This result sits outside that range. Ranges vary between laboratories — check the one printed on your own report, and consider discussing this with a qualified healthcare professional.");
    var pinned = P().pinned.indexOf(m.name) >= 0;
    return '<header class="dbar"><button class="hc" data-act="back" aria-label="Back">' + I.back + '</button><div class="hb"><button class="hc' + (pinned ? " acc" : "") +
      '" data-act="toast" aria-label="Pin">' + I.pin + '</button><button class="hc" data-act="toast" aria-label="Add a reading">' + I.plus + "</button></div></header>" +
      '<div class="scr det"><div class="pg"><h3 class="dt">' + esc(m.name) + " Trends</h3>" + badge(m.z) +
      '<div class="card chart">' + chart(m) + '<div class="seg">' + ["3M", "6M", "1Y", "2Y", "All"].map(function (s) {
        return '<button data-range="' + s + '"' + (S.range === s ? ' class="on"' : "") + ">" + s + "</button>";
      }).join("") + "</div></div>" +
      '<div class="card ins"><h4>Latest Insight</h4><p>' + esc(insight) + '</p><p class="disc">' + I.info + "<span>Informational only — not medical advice or a diagnosis. Consult a qualified healthcare professional.</span></p></div>" +
      '<p class="sl">Readings</p><div class="grp">' + m.h.slice().reverse().map(function (x) {
        return '<div class="row rd"><div class="rl"><div class="rn">' + shortDate(x.d) + '</div><div class="rs">From report</div></div><div class="rv"><span>' + num(x.v) + "</span><small>" + esc(m.unit) + "</small></div></div>";
      }).join("") + "</div></div></div>";
  }

  function chart(m) {
    var W = 322, H = 318, x0 = 46, x1 = W - 16, y0 = 18, y1 = 262;
    var days = { "3M": 91, "6M": 182, "1Y": 365, "2Y": 730 }[S.range];
    var t1 = NOW.getTime(), t0 = days ? t1 - days * DAY : D(m.h[0].d).getTime() - 30 * DAY;
    var pts = m.h.filter(function (x) { return D(x.d).getTime() >= t0; });
    var sc = m.sc, r = m.r;
    var lo = sc[0], hi = Math.max.apply(0, m.h.map(function (x) { return x.v; }).concat([sc[5]]));
    function Y(v) { return y1 - (y1 - y0) * (v - lo) / (hi - lo || 1); }
    function X(t) { return x0 + (x1 - x0) * (t - t0) / (t1 - t0 || 1); }
    var g = "";
    // the reference interval is the only shaded zone
    var inLo = r[1] != null ? r[1] : (r[0] != null ? r[0] : lo), inHi = r[2] != null ? r[2] : (r[3] != null ? r[3] : hi);
    var bt = Y(Math.min(inHi, hi)), bb = Y(Math.max(inLo, lo));
    g += '<rect class="band" x="' + x0 + '" y="' + bt + '" width="' + (x1 - x0) + '" height="' + Math.max(0, bb - bt) + '"/>';
    r.forEach(function (b) { if (b != null && b > lo && b < hi) g += '<line class="th" x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(b) + '" y2="' + Y(b) + '"/>'; });
    g += '<line class="th" x1="' + x0 + '" x2="' + x1 + '" y1="' + y1 + '" y2="' + y1 + '"/>';
    // zone names at each band's top-leading corner
    var has = [r[0] != null, r[1] != null, true, r[2] != null, r[3] != null];
    var tops = [r[0], r[1], inHi, r[3] != null ? r[3] : hi, hi], bots = [lo, r[0] != null ? r[0] : lo, inLo, r[2], r[3]];
    var zones = [];
    for (var z = 4; z >= 0; z--) {
      if (!has[z] || tops[z] <= lo || bots[z] >= hi) continue;
      var zt = Y(Math.min(tops[z], hi));
      zones.push({ z: z, y: zt, h: Y(Math.max(bots[z], lo)) - zt });
    }
    var lastY = -99;
    zones.forEach(function (o, i) {
      if (o.h < 17 && i !== zones.length - 1) return;
      var ty = o.y + 14;
      if (ty - lastY < 14) return;
      g += '<text class="zn' + (o.z === 2 ? " in" : "") + '" x="' + (x0 + 10) + '" y="' + ty + '">' + ZS[o.z] + "</text>"; lastY = ty;
    });
    // y axis
    var raw = (hi - lo) / 5, mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    var st = [1, 2, 2.5, 5, 10].map(function (k) { return k * mag; }).filter(function (k) { return k >= raw; })[0] || raw;
    for (var v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) {
      g += '<text class="ax" x="' + (x0 - 8) + '" y="' + (Y(v) + 4) + '">' + Number(v.toFixed(6)).toLocaleString("en-US") + "</text>";
    }
    // x axis on month boundaries
    var spanD = (t1 - t0) / DAY, step = spanD <= 100 ? 1 : spanD <= 200 ? 2 : spanD <= 400 ? 3 : spanD <= 800 ? 6 : 12;
    var s0 = new Date(t0), d = new Date(s0.getFullYear(), s0.getMonth() + 1, 1, 12);
    var want = step === 12 ? 0 : step === 6 ? 5 : 0;
    while (step > 1 && d.getMonth() % step !== want % step) d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12);
    var lx = -99;
    while (d.getTime() <= t1) {
      var xx = X(d.getTime());
      if (xx - lx >= 62 && xx <= W - 4) { g += '<text class="ax xl" x="' + xx + '" y="' + (H - 6) + '">' + MONTHS[d.getMonth()] + " " + d.getFullYear() + "</text>"; lx = xx; }
      d = new Date(d.getFullYear(), d.getMonth() + step, 1, 12);
    }
    // smoothed line + status-coloured points, latest as the ring marker
    var P2 = pts.map(function (p) { return [X(D(p.d).getTime()), Y(p.v), p]; });
    if (P2.length > 1) g += '<path class="ln" d="' + monotone(P2) + '"/>';
    var tip = "";
    if (S.tip != null && P2[S.tip]) g += '<line class="rule" x1="' + P2[S.tip][0] + '" x2="' + P2[S.tip][0] + '" y1="' + y0 + '" y2="' + y1 + '"/>';
    P2.forEach(function (q, i) {
      var last = i === P2.length - 1, col = C[ZC[q[2].z]];
      g += '<g class="pt" data-pt="' + i + '" tabindex="0" role="button" aria-label="' + esc(num(q[2].v) + " " + m.unit + ", " + shortDate(q[2].d)) + '">' +
        (last ? '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="7" fill="' + col + '" stroke="#fff" stroke-width="3"/>' : '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="4.5" fill="' + (q[2].z === 2 ? "#e5e5ea" : col) + '"/>') +
        '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="16" fill="transparent"/></g>';
    });
    if (S.tip != null && P2[S.tip]) {
      var q = P2[S.tip];
      tip = '<div class="tip" style="left:' + Math.max(70, Math.min(W - 70, q[0])) + "px;top:" + Math.max(0, q[1] - 62) + 'px"><b>' + num(q[2].v) + " <small>" + esc(m.unit) + "</small></b><span>" + shortDate(q[2].d) + "</span></div>";
    }
    if (!pts.length) g += '<text class="ax nodata" x="' + ((x0 + x1) / 2) + '" y="' + ((y0 + y1) / 2) + '">No readings in this period</text>';
    return '<div class="cv">' + tip + '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(m.name) + ' trend chart">' + g + "</svg></div>";
  }
  function monotone(p) {
    var n = p.length, dx = [], ms = [], t = [], i;
    for (i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; ms[i] = (p[i + 1][1] - p[i][1]) / (dx[i] || 1); }
    t[0] = ms[0]; t[n - 1] = ms[n - 2];
    for (i = 1; i < n - 1; i++) t[i] = ms[i - 1] * ms[i] <= 0 ? 0 : (ms[i - 1] + ms[i]) / 2;
    for (i = 0; i < n - 1; i++) {
      if (ms[i] === 0) { t[i] = t[i + 1] = 0; continue; }
      var a = t[i] / ms[i], b = t[i + 1] / ms[i], s = a * a + b * b;
      if (s > 9) { var k = 3 / Math.sqrt(s); t[i] = k * a * ms[i]; t[i + 1] = k * b * ms[i]; }
    }
    var out = "M" + p[0][0].toFixed(1) + " " + p[0][1].toFixed(1);
    for (i = 0; i < n - 1; i++) {
      var h = dx[i] / 3;
      out += "C" + (p[i][0] + h).toFixed(1) + " " + (p[i][1] + t[i] * h).toFixed(1) + " " + (p[i + 1][0] - h).toFixed(1) + " " + (p[i + 1][1] - t[i + 1] * h).toFixed(1) + " " + p[i + 1][0].toFixed(1) + " " + p[i + 1][1].toFixed(1);
    }
    return out;
  }

  function reportSheet(i) {
    var r = P().reports[i], rows = reportRows(r).sort(function (a, b) { return byName(a.m, b.m); });
    return '<div class="scrim" data-act="close"></div><div class="sheet" role="dialog" aria-label="' + esc(reportTitle(r)) + '"><div class="grab"></div>' +
      '<div class="sh-h"><div><h3>' + reportTitle(r) + "</h3><p>" + longDate(r.d) + '</p><p class="labn">' + I.lab + esc(r.lab) + '</p></div><button class="hc" data-act="close" aria-label="Close">' + I.close + "</button></div>" +
      '<div class="sh-s">' + tiles(rows.map(function (x) { return x.z; }), null, null) + sections(rows).join("") + "</div></div>";
  }

  function menus() {
    var h = "";
    if (S.menu === "profile") {
      h += '<div class="scrim clear" data-act="close"></div><div class="menu" role="menu">' + DATA.profiles.map(function (q, i) {
        return '<button role="menuitemradio" aria-checked="' + (i === S.p) + '" data-prof="' + i + '"><span class="ma" style="background:' + AV[q.color] + '">' + esc(q.initials) + "</span>" + esc(q.name) + (i === S.p ? I.check : "") + "</button>";
      }).join("") + "</div>";
    }
    if (S.menu === "tl") {
      h += '<div class="scrim clear" data-act="close"></div><div class="menu tlm" role="menu">' + [["all", "All Entries"], ["reports", "Reports"], ["notes", "Notes"]].map(function (o) {
        return '<button role="menuitemradio" aria-checked="' + (S.tlF === o[0]) + '" data-tl="' + o[0] + '">' + o[1] + (S.tlF === o[0] ? I.check : "") + "</button>";
      }).join("") + "</div>";
    }
    if (S.sheet != null) h += reportSheet(S.sheet);
    return h;
  }

  /* ---------- render ---------- */
  var ui = root.querySelector(".bm-ui"), page = root.querySelector(".bm-page"), ovl = root.querySelector(".bm-ovl"), tabs = root.querySelector(".bm-tabs"), toastEl = root.querySelector(".bm-toast");
  function view() {
    if (S.stack.length) return detail(S.stack[S.stack.length - 1]);
    if (S.search != null && S.tab !== "timeline") return searchView();
    return { dashboard: dashboard, timeline: timeline, summary: summary }[S.tab]();
  }
  function render(keep, anim) {
    var old = page.querySelector(".scr"), top = old ? old.scrollTop : 0;
    page.innerHTML = view();
    var sc = page.querySelector(".scr");
    if (sc && keep) sc.scrollTop = top;
    if (anim) { page.classList.remove("push", "pop", "fade"); void page.offsetWidth; page.classList.add(anim); }
    ovl.innerHTML = menus();
    Array.prototype.forEach.call(tabs.querySelectorAll("[data-tab]"), function (b) {
      var on = b.getAttribute("data-tab") === S.tab;
      b.classList.toggle("on", on); b.setAttribute("aria-selected", on);
    });
    tabs.classList.toggle("hide", S.stack.length > 0);
    if (S.focusSearch) { var inp = page.querySelector(".sf input"); if (inp) inp.focus({ preventScroll: true }); S.focusSearch = false; }
  }
  var tt;
  function toast() {
    toastEl.classList.add("on");
    clearTimeout(tt); tt = setTimeout(function () { toastEl.classList.remove("on"); }, 2600);
  }
  function closeOverlays() {
    if (S.menu || S.sheet != null) { S.menu = null; S.sheet = null; render(true); return true; }
    return false;
  }

  root.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act],[data-open],[data-tab],[data-prof],[data-sum],[data-tl],[data-range],[data-report],[data-pt]");
    if (!t || !root.contains(t)) { if (S.tip != null) { S.tip = null; render(true); } return; }
    var a = t.getAttribute("data-act");
    if (t.hasAttribute("data-pt")) { var i = +t.getAttribute("data-pt"); S.tip = S.tip === i ? null : i; render(true); return; }
    if (t.hasAttribute("data-tab")) {
      var tab = t.getAttribute("data-tab");
      if (tab === "add" || tab === "settings") { toast(); return; }
      if (S.tab === tab && !S.stack.length && S.search == null && S.sheet == null) { var sc = page.querySelector(".scr"); if (sc) sc.scrollTo({ top: 0, behavior: "smooth" }); return; }
      S.tab = tab; S.stack = []; S.search = null; S.menu = null; S.sheet = null; S.tip = null; render(false, "fade"); return;
    }
    if (t.hasAttribute("data-open")) { S.stack.push(t.getAttribute("data-open")); S.range = "2Y"; S.tip = null; S.menu = null; S.sheet = null; render(false, "push"); return; }
    if (t.hasAttribute("data-report")) { S.sheet = +t.getAttribute("data-report"); render(true); return; }
    if (t.hasAttribute("data-prof")) { S.p = +t.getAttribute("data-prof"); S.menu = null; S.stack = []; S.sumF = null; S.tip = null; render(false, "fade"); return; }
    if (t.hasAttribute("data-sum")) { var k = +t.getAttribute("data-sum"); S.sumF = S.sumF === k ? null : k; render(true); return; }
    if (t.hasAttribute("data-tl")) { S.tlF = t.getAttribute("data-tl"); S.menu = null; render(false); return; }
    if (t.hasAttribute("data-range")) { S.range = t.getAttribute("data-range"); S.tip = null; render(true); return; }
    if (a === "menu") { S.menu = S.menu === "profile" ? null : "profile"; render(true); }
    else if (a === "tlmenu") { S.menu = S.menu === "tl" ? null : "tl"; render(true); }
    else if (a === "search" || a === "sclear") { S.search = ""; S.focusSearch = true; render(false); }
    else if (a === "back") { S.stack.pop(); S.tip = null; render(false, "pop"); }
    else if (a === "toast") { toast(); }
    else if (a === "close") { if (!closeOverlays() && S.search != null) { S.search = null; render(false); } }
  });
  root.addEventListener("input", function (e) {
    if (!e.target.matches(".sf input")) return;
    S.search = e.target.value;
    var pos = e.target.selectionStart;
    page.innerHTML = view();
    var i = page.querySelector(".sf input"); i.focus({ preventScroll: true }); i.setSelectionRange(pos, pos);
  });
  root.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { if (!closeOverlays() && S.search != null) { S.search = null; render(false); } }
    if ((e.key === "Enter" || e.key === " ") && e.target.getAttribute && e.target.getAttribute("data-pt") != null) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
  });

  /* ---------- scale the 402 × 874 pt UI to the frame ---------- */
  var screen = root.querySelector(".bm-screen");
  function fit() { ui.style.transform = "scale(" + (screen.clientWidth / UIW) + ")"; }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(screen); else window.addEventListener("resize", fit);
  fit();
  root.classList.add("live");
  render(false);
})();
