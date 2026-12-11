#!/usr/bin/env python3
"""BioMap website builder — stdlib only, so it runs the same on this Mac and in GitHub Actions.

    python3 Website/build.py                 # publishable build: posts dated <= today, not drafts
    python3 Website/build.py --preview       # include drafts + future-dated posts (local review only)
    python3 Website/build.py --today 2026-12-08

Reads   Website/site.json, Website/templates/*.html, Website/content/posts/*.md, Website/static/**
Writes  Website/dist/  (the deploy root: index, /blog/, /blog/<slug>/, /tools/…, sitemap, robots, feed)

Post front matter (between --- lines):  title, description, date (YYYY-MM-DD, the publish day),
updated (optional), status (draft | scheduled), hero (/img/... path), hero_alt, seed (demo-data seed
the screenshots came from — one seed per post), tags (comma list), sources (one per line: "Label | URL"),
seo_title (optional: a shorter <title> for search results when the headline is long).
In the body, {{app_link}} becomes a campaign-tagged App Store URL (ct=website, like every link on the site).

Sitemap <lastmod> dates are real, never the build day (the site rebuilds daily): a post uses its
`updated` or `date`; home and /blog/ use the newest live post or site.json "site_updated", whichever
is later; the converter uses "site_updated". Bump "site_updated" when templates, the home page or the
converter change. indexnow.py pings only URLs whose lastmod is today or yesterday.
"""
import argparse
import datetime as dt
import html
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = json.loads((ROOT / "site.json").read_text())
TPL = ROOT / "templates"
DIST = ROOT / "dist"


# One campaign token for every App Store link on the site (user, 2026-12-04), so App Store
# Connect reports all website traffic as a single campaign. Which badge was tapped is
# measured in Umami instead (static/js/track.js labels each link by where it sits).
WEB_CT = SITE.get("web_campaign", "website")


def store_link(ct):
    return f"{SITE['store_url']}?pt={SITE['provider_token']}&ct={ct}&mt=8"


def esc(s):
    return html.escape(s, quote=True)


def render(name, **ctx):
    out = (TPL / name).read_text()
    for k, v in ctx.items():
        out = out.replace("{{" + k + "}}", str(v))
    left = re.findall(r"\{\{[a-z_]+\}\}", out)
    if left:
        raise SystemExit(f"{name}: unfilled placeholders {sorted(set(left))}")
    return out


# ---------------------------------------------------------------- markdown (the subset we write)
def inline(t):
    t = esc(t)
    t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
    t = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![*\w])\*([^*]+)\*(?!\w)", r"<em>\1</em>", t)

    def link(m):
        text, url = m.group(1), m.group(2)
        ext = url.startswith("http") and "apps.apple.com" not in url
        rel = ' rel="noopener" target="_blank"' if ext else ""
        return f'<a href="{url}"{rel}>{text}</a>'
    return re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", link, t)


def figure(alt, src, cap):
    cap_html = f"<figcaption>{inline(cap)}</figcaption>" if cap else ""
    return (f'<figure class="shot"><img src="{src}" alt="{esc(alt)}" loading="lazy" '
            f'decoding="async">{cap_html}</figure>')


def md(text):
    lines = text.strip("\n").split("\n")
    out, i = [], 0
    para = []

    def flush():
        if para:
            out.append("<p>" + inline(" ".join(para)) + "</p>")
            para.clear()

    while i < len(lines):
        ln = lines[i]
        s = ln.strip()
        if not s:
            flush(); i += 1; continue
        m = re.match(r"^(#{2,4})\s+(.*)$", s)
        if m:
            flush()
            lvl, txt = len(m.group(1)), m.group(2)
            hid = re.sub(r"[^a-z0-9]+", "-", txt.lower()).strip("-")
            out.append(f'<h{lvl} id="{hid}">{inline(txt)}</h{lvl}>')
            i += 1; continue
        m = re.match(r'^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$', s)
        if m:
            flush(); out.append(figure(*m.groups())); i += 1; continue
        if s.startswith("::: "):            # ::: shots  → side-by-side figures until :::
            flush()
            kind = s[4:].strip()
            i += 1
            inner = []
            while i < len(lines) and lines[i].strip() != ":::":
                mm = re.match(r'^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$', lines[i].strip())
                if mm:
                    inner.append(figure(*mm.groups()))
                elif lines[i].strip():
                    inner.append("<p>" + inline(lines[i].strip()) + "</p>")
                i += 1
            out.append(f'<div class="{esc(kind)}">' + "".join(inner) + "</div>")
            i += 1; continue
        if s.startswith(">"):
            flush()
            buf = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                buf.append(lines[i].strip()[1:].strip()); i += 1
            out.append('<aside class="callout"><p>' + inline(" ".join(buf)) + "</p></aside>")
            continue
        if re.match(r"^(-|\d+\.)\s+", s):
            flush()
            tag = "ol" if s[0].isdigit() else "ul"
            items = []
            while i < len(lines) and re.match(r"^(-|\d+\.)\s+", lines[i].strip()):
                items.append(re.sub(r"^(-|\d+\.)\s+", "", lines[i].strip()))
                i += 1
                while i < len(lines) and lines[i].startswith("  ") and lines[i].strip():
                    items[-1] += " " + lines[i].strip(); i += 1
            out.append(f"<{tag}>" + "".join(f"<li>{inline(x)}</li>" for x in items) + f"</{tag}>")
            continue
        if s.startswith("|"):
            flush()
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")]); i += 1
            head, body = rows[0], [r for r in rows[1:] if not re.match(r"^:?-+:?$", r[0])]
            t = "<thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in head) + "</tr></thead>"
            t += "<tbody>" + "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>"
                                     for r in body) + "</tbody>"
            out.append(f'<div class="table-wrap"><table>{t}</table></div>')
            continue
        para.append(s); i += 1
    flush()
    return "\n".join(out)


# ---------------------------------------------------------------- posts
def parse_post(path):
    raw = path.read_text()
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", raw, re.S)
    if not m:
        raise SystemExit(f"{path.name}: missing front matter")
    meta, key = {}, None
    for ln in m.group(1).split("\n"):
        if re.match(r"^[a-z_]+:", ln):
            key, val = ln.split(":", 1)
            meta[key] = val.strip()
        elif key and ln.strip():
            meta[key] += "\n" + ln.strip()
    for req in ("title", "description", "date", "status", "hero", "hero_alt", "seed"):
        if not meta.get(req):
            raise SystemExit(f"{path.name}: front matter needs '{req}'")
    meta["slug"] = path.stem.split("_", 1)[-1]
    meta["body_md"] = m.group(2).replace("{{app_link}}", store_link(WEB_CT))
    meta["date_obj"] = dt.date.fromisoformat(meta["date"])
    meta["sources_list"] = [s.split("|", 1) for s in meta.get("sources", "").split("\n") if "|" in s]
    meta["tags_list"] = [t.strip() for t in meta.get("tags", "").split(",") if t.strip()]
    if len(meta["description"]) > 165:
        print(f"  ! {path.name}: description {len(meta['description'])} chars (aim ≤ 160)")
    return meta


def nice_date(d):
    return d.strftime("%B %-d, %Y")


def head(title, desc, path, og_image="/img/og-default.jpg", kind="website", extra="", robots=""):
    url = SITE["base_url"] + path
    img = SITE["base_url"] + og_image
    if og_image == "/img/og-default.jpg":   # the only 1200×630 card; say so, previews render faster
        extra = ('<meta property="og:image:width" content="1200">\n'
                 '<meta property="og:image:height" content="630">\n') + extra
    if robots:
        extra = f'<meta name="robots" content="{robots}">\n' + extra
    return render("head.html", title=esc(title), desc=esc(desc), url=url, og_image=img,
                  og_type=kind, app_id=SITE["app_id"], extra=extra, analytics=analytics_tags())


def title_tag(t):
    """Add the brand only when it still fits in a search result (~60 chars)."""
    return t + " | BioMap" if len(t) <= 52 else t


def analytics_tags():
    """Umami Cloud: cookieless, no personal data, honours Do Not Track. Counts only on the
    live domain, so local previews never pollute the numbers. Empty until an ID is set."""
    wid = SITE.get("umami_website_id", "").strip()
    if not wid:
        return ""
    host = SITE["base_url"].split("//", 1)[1]
    return (f'<script defer src="https://cloud.umami.is/script.js" data-website-id="{esc(wid)}" '
            f'data-domains="{host}" data-do-not-track="true"></script>\n'
            '<script defer src="/js/track.js"></script>')


def page(title, desc, path, body, **kw):
    return render("base.html", head=head(title, desc, path, **kw), body=body,
                  nav=render("nav.html", cta=store_link(WEB_CT)),
                  footer=render("footer.html", year=dt.date.today().year, cta=store_link(WEB_CT),
                                privacy=SITE["legal"]["privacy"], terms=SITE["legal"]["terms"],
                                support=SITE["legal"]["support"], social=social_links()))


def social_links():
    return "".join(f'<a href="{esc(s["url"])}" rel="me noopener" target="_blank" '
                   f'aria-label="BioMap on {esc(s["name"])}">{esc(s["name"])}</a>'
                   for s in SITE.get("social", []))


def card(p):
    return (f'<a class="post-card" href="/blog/{p["slug"]}/">'
            f'<img src="{p["hero"]}" alt="{esc(p["hero_alt"])}" loading="lazy">'
            f'<div><span class="meta">{nice_date(p["date_obj"])}</span>'
            f'<h3>{esc(p["title"])}</h3><p>{esc(p["description"])}</p></div></a>')


FEATURES = [
    "Import blood test results from lab PDFs, camera scans, photos, CSV files or manual entry",
    "Review screen to check every value before it is saved",
    "A trend chart for every biomarker across all your reports, with the reference range behind it",
    "View results in US conventional or SI units",
    "Family profiles: up to 15, each with its own dashboard, charts and timeline",
    "Timeline of every report with notes, doctor notes, vaccinations, prescriptions and documents",
    "Apple Health vitals import",
    "Optional Face ID app lock",
    "PDF export of a GP-ready summary, the original reports or the full timeline",
    "Data stays on your device and in your own private iCloud; no BioMap server stores health data",
]


def strip_tags(h):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", h)).strip()


def jsonld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False) + "</script>"


def build(today, preview):
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(ROOT / "static", DIST)
    posts = [parse_post(p) for p in sorted((ROOT / "content" / "posts").glob("*.md"))]
    live = [p for p in posts if preview or (p["status"] != "draft" and p["date_obj"] <= today)]
    live.sort(key=lambda p: p["date_obj"], reverse=True)
    org = {"@type": "Organization", "name": "BioMap", "url": SITE["base_url"] + "/",
           "logo": SITE["base_url"] + "/img/app-icon-512.png",
           "sameAs": [f"https://apps.apple.com/app/id{SITE['app_id']}"]
                     + [s["url"] for s in SITE.get("social", [])]}
    site_day = dt.date.fromisoformat(SITE["site_updated"])
    newest = max([site_day] + [dt.date.fromisoformat(p.get("updated") or p["date"]) for p in live])
    urls = [("/", newest), ("/blog/", newest), ("/tools/lab-unit-converter/", site_day)]

    # posts
    for idx, p in enumerate(live):
        words = len(re.sub(r"<[^>]+>", " ", p["body_md"]).split())
        related = [q for q in live if q is not p][:3]
        src = "".join(f'<li><a href="{u.strip()}" rel="noopener" target="_blank">{esc(l.strip())}</a></li>'
                      for l, u in p["sources_list"])
        upd = p.get("updated") or p["date"]
        ld = jsonld({"@context": "https://schema.org", "@type": "BlogPosting",
                     "headline": p["title"], "description": p["description"],
                     "image": SITE["base_url"] + p["hero"], "datePublished": p["date"],
                     "dateModified": upd, "author": org, "publisher": org,
                     "mainEntityOfPage": SITE["base_url"] + f"/blog/{p['slug']}/",
                     "keywords": ", ".join(p["tags_list"])}) + jsonld(
            {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Blog", "item": SITE["base_url"] + "/blog/"},
                {"@type": "ListItem", "position": 2, "name": p["title"]}]})
        body = render("post.html", title=esc(p["title"]), desc=esc(p["description"]),
                      date=nice_date(p["date_obj"]), iso=p["date"], minutes=max(2, round(words / 220)),
                      hero=p["hero"], hero_alt=esc(p["hero_alt"]), content=md(p["body_md"]),
                      sources=src, updated=nice_date(dt.date.fromisoformat(upd)),
                      cta=store_link(WEB_CT),
                      related="".join(card(q) for q in related))
        out = DIST / "blog" / p["slug"] / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        # Heroes are tall phone screenshots (900×1956): as a link preview they crop to a thin strip,
        # so social cards use the 1200×630 default; the hero stays the BlogPosting image.
        out.write_text(page(title_tag(p.get("seo_title") or p["title"]), p["description"],
                            f"/blog/{p['slug']}/", body, kind="article", extra=ld))
        urls.append((f"/blog/{p['slug']}/", dt.date.fromisoformat(upd)))

    # blog index
    blog = render("blog.html", cta=store_link(WEB_CT), cards="".join(card(p) for p in live) or
                  '<p class="empty">The first articles are on their way.</p>')
    (DIST / "blog").mkdir(exist_ok=True)
    (DIST / "blog" / "index.html").write_text(page(
        "Blood test explainers: what each number measures | BioMap",
        "Plain-English explainers on the numbers in a blood test report: what each biomarker measures, "
        "why units differ between labs, and how to follow results over time.", "/blog/", blog))

    # home
    app_ld = jsonld({"@context": "https://schema.org", "@type": "MobileApplication",
                     "name": SITE["full_name"], "operatingSystem": "iOS 26, iPadOS 26, macOS 26",
                     "applicationCategory": "HealthApplication",
                     "url": f"https://apps.apple.com/app/id{SITE['app_id']}",
                     "description": SITE["description"], "publisher": org,
                     "image": SITE["base_url"] + "/img/app-icon-512.png",
                     "screenshot": [SITE["base_url"] + "/img/shots/02-in-range-drifting/dashboard.jpg",
                                    SITE["base_url"] + "/img/shots/02-in-range-drifting/hba1c.jpg"],
                     "featureList": FEATURES}) + jsonld(
        {"@context": "https://schema.org", "@type": "WebSite", "name": "BioMap",
         "url": SITE["base_url"] + "/", "publisher": org})
    home = render("home.html", cta=store_link(WEB_CT), cta2=store_link(WEB_CT),
                  cta_demo=store_link(WEB_CT), cta_demo_app=store_link(WEB_CT),
                  latest="".join(card(x) for x in live[:3]),
                  latest_display="" if live else ' style="display:none"')
    faq = [{"@type": "Question", "name": strip_tags(q),
             "acceptedAnswer": {"@type": "Answer", "text": strip_tags(a)}}
           for q, a in re.findall(r"<summary>(.*?)</summary><p>(.*?)</p>", home)]
    if faq:
        app_ld += jsonld({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": faq})
    (DIST / "index.html").write_text(page(
        "BioMap: Blood Test Tracker | Track lab results over time",
        SITE.get("home_description") or SITE["description"], "/", home, extra=app_ld))

    # tool
    tool = render("converter.html", cta=store_link(WEB_CT))
    tool_ld = jsonld({"@context": "https://schema.org", "@type": "WebApplication",
                      "name": "Lab unit converter", "applicationCategory": "HealthApplication",
                      "operatingSystem": "Any", "browserRequirements": "Requires JavaScript",
                      "url": SITE["base_url"] + "/tools/lab-unit-converter/",
                      "description": "Convert blood test results between US conventional units and SI units.",
                      "publisher": org})
    (DIST / "tools" / "lab-unit-converter").mkdir(parents=True, exist_ok=True)
    (DIST / "tools" / "lab-unit-converter" / "index.html").write_text(page(
        "Lab unit converter: mg/dL to mmol/L and more | BioMap",
        "Convert blood test results between US conventional units and SI units: glucose, cholesterol, "
        "triglycerides, HbA1c, creatinine, vitamin D, B12 and more.",
        "/tools/lab-unit-converter/", tool, extra=tool_ld))

    (DIST / "404.html").write_text(page("Page not found | BioMap", "This page doesn't exist.", "/404.html",
                                        render("404.html", cta=store_link(WEB_CT)), robots="noindex"))

    # sitemap, robots, feed
    sm = "".join(f"<url><loc>{SITE['base_url']}{u}</loc><lastmod>{d.isoformat()}</lastmod></url>"
                 for u, d in urls)
    (DIST / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>'
                                      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                                      f"{sm}</urlset>\n")
    bots = ["Googlebot", "Bingbot", "Google-Extended", "Applebot", "Applebot-Extended", "OAI-SearchBot",
            "ChatGPT-User", "GPTBot", "Claude-SearchBot", "Claude-User", "ClaudeBot", "PerplexityBot",
            "Perplexity-User", "DuckAssistBot", "Amazonbot", "meta-externalagent", "CCBot"]
    (DIST / "robots.txt").write_text(
        "# BioMap welcomes search engines and AI assistants. Everything here is public.\n"
        + "".join(f"User-agent: {b}\n" for b in bots) + "Allow: /\n\n"
        + "User-agent: *\nAllow: /\n\n"
        + f"Sitemap: {SITE['base_url']}/sitemap.xml\n")
    # llms.txt: a plain-text map of the site for AI assistants (llmstxt.org)
    B = SITE["base_url"]
    llms = [f"# {SITE['full_name']}", "",
            f"> {SITE['description']} It organizes and charts results; it does not diagnose, "
            "interpret or recommend treatment.", "",
            "## Key facts", "",
            f"- App Store: https://apps.apple.com/app/id{SITE['app_id']}",
            "- Platforms: iPhone and iPad (iOS/iPadOS 26+), Mac with Apple silicon (macOS 26+), Apple Vision Pro",
            "- Privacy: results are stored on the device and in the user's own private iCloud; "
            "no BioMap server stores health data",
            f"- Privacy policy: {SITE['legal']['privacy']}"] + \
           [f"- {s['name']}: {s['url']}" for s in SITE.get("social", [])] + [""] + \
           ["## Features", ""] + [f"- {f}" for f in FEATURES] + ["", "## Pages", "",
            f"- [Home]({B}/): what BioMap does, every feature and FAQ",
            f"- [Lab unit converter]({B}/tools/lab-unit-converter/): convert blood test results between "
            "US conventional and SI units",
            f"- [Blog]({B}/blog/): plain-English explainers on what each blood test number measures", ""]
    if live:
        llms += ["## Blog posts", ""] + [f"- [{x['title']}]({B}/blog/{x['slug']}/): {x['description']}"
                                         for x in live] + [""]
    (DIST / "llms.txt").write_text("\n".join(llms))
    if SITE.get("indexnow_key"):
        (DIST / f"{SITE['indexnow_key']}.txt").write_text(SITE["indexnow_key"])
    items = "".join(
        f"<item><title>{esc(x['title'])}</title><link>{SITE['base_url']}/blog/{x['slug']}/</link>"
        f"<guid>{SITE['base_url']}/blog/{x['slug']}/</guid>"
        f"<pubDate>{x['date_obj'].strftime('%a, %d %b %Y')} 12:00:00 GMT</pubDate>"
        f"<description>{esc(x['description'])}</description></item>" for x in live[:20])
    (DIST / "feed.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>'
        f"<title>BioMap blog</title><link>{SITE['base_url']}/blog/</link>"
        f"<description>Blood test explainers from BioMap</description>{items}</channel></rss>\n")
    if SITE["base_url"].startswith("https://") and not preview:
        (DIST / "CNAME").write_text(SITE["base_url"].split("://", 1)[1] + "\n")
    print(f"built {len(live)}/{len(posts)} posts → {DIST}  (today={today}, preview={preview})")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", action="store_true")
    ap.add_argument("--today")
    a = ap.parse_args()
    build(dt.date.fromisoformat(a.today) if a.today else dt.date.today(), a.preview)
