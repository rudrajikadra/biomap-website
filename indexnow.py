#!/usr/bin/env python3
"""Tell IndexNow search engines (Bing, Yandex, Seznam, Naver…) which pages exist, right after a deploy.
Run by the deploy workflow; harmless to run twice. Google doesn't use IndexNow — it reads the sitemap."""
import json, pathlib, re, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
SITE = json.loads((ROOT / "site.json").read_text())
urls = re.findall(r"<loc>(.*?)</loc>", (ROOT / "dist" / "sitemap.xml").read_text())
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
