#!/usr/bin/env python3
"""Tell IndexNow search engines (Bing, Yandex, Seznam, Naver…) which pages are new or changed, right
after a deploy. Only URLs whose sitemap <lastmod> is today or yesterday (UTC) are sent: IndexNow is for
changes, and re-sending unchanged pages every day teaches Bing to ignore the pings. Yesterday is kept
so a missed daily build doesn't lose a post. `--all` sends every URL (after a site-wide change).
Run by the deploy workflow. Google doesn't use IndexNow: it reads the sitemap, which Search Console
knows about. The key file (<key>.txt) is written into dist/ by build.py."""
import datetime as dt, json, pathlib, re, sys, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
SITE = json.loads((ROOT / "site.json").read_text())
entries = re.findall(r"<loc>(.*?)</loc><lastmod>(.*?)</lastmod>", (ROOT / "dist" / "sitemap.xml").read_text())
since = (dt.datetime.now(dt.timezone.utc).date() - dt.timedelta(days=1)).isoformat()
urls = [u for u, d in entries if "--all" in sys.argv or d >= since]
if not urls:
    print(f"IndexNow: nothing changed since {since}, no ping ({len(entries)} URLs in the sitemap)")
    sys.exit(0)
host = SITE["base_url"].split("://", 1)[1]
body = json.dumps({"host": host, "key": SITE["indexnow_key"],
                   "keyLocation": f"{SITE['base_url']}/{SITE['indexnow_key']}.txt",
                   "urlList": urls}).encode()
req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body,
                             headers={"Content-Type": "application/json; charset=utf-8"})
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        print(f"IndexNow: {r.status} for {len(urls)} URLs")
except urllib.error.HTTPError as e:
    print(f"IndexNow: HTTP {e.code} (not fatal) for {len(urls)} URLs")
