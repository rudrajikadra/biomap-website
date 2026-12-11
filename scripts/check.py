#!/usr/bin/env python3
"""Checks the built site (dist/) before anything is published. Standard library only.

    python3 build.py && python3 scripts/check.py        # what CI runs; exit 1 on any error

Errors: broken internal links; missing title, description, canonical or h1; images without alt;
unfilled {{placeholders}}; a noindex page listed in the sitemap; pricing on the site (the site never
mentions price or tiers: user rule, 2026-12-04); "diagnose" without a negation (we never diagnose).
Warnings: title or description length.
"""
import html as htmllib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

PRICING = re.compile(r"\$\s?\d|A\$\d|\bper (month|year)\b|/mo\b|/yr\b|\bfree trial\b|\bsubscription\b|"
                     r"\bBioMap Pro\b|\bPro (plan|tier|feature|subscription)\b|\bupload limit\b|\bin-app purchase", re.I)
NEGATION = re.compile(r"\b(not|never|doesn't|don't|can't|cannot|no|isn't|won't|nor)\b[^.]{0,60}$", re.I)


def text_of(h):
    h = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", h, flags=re.S)
    return htmllib.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h)))


def target_exists(href):
    path = href.split("#", 1)[0].split("?", 1)[0]
    if not path or path == "/":
        return (DIST / "index.html").exists()
    p = DIST / path.lstrip("/")
    return (p / "index.html").exists() if path.endswith("/") else (p.exists() or (p / "index.html").exists())


def main():
    if not DIST.exists():
        sys.exit("dist/ is missing: run python3 build.py first")
    errors, warns = [], []
    sitemap = (DIST / "sitemap.xml").read_text()
    pages = sorted(DIST.rglob("*.html"))
    for f in pages:
        rel = "/" + str(f.relative_to(DIST)).replace("index.html", "")
        h = f.read_text()
        noindex = re.search(r'<meta name="robots" content="[^"]*noindex', h)
        t = re.search(r"<title>(.*?)</title>", h, re.S)
        d = re.search(r'<meta name="description" content="([^"]*)"', h)
        if not t:
            errors.append(f"{rel}: no <title>")
        elif not (20 <= len(htmllib.unescape(t.group(1))) <= 70) and not noindex:
            warns.append(f"{rel}: title is {len(htmllib.unescape(t.group(1)))} chars (aim 30–65)")
        if not d:
            errors.append(f"{rel}: no meta description")
        elif not (70 <= len(htmllib.unescape(d.group(1))) <= 165) and not noindex:
            warns.append(f"{rel}: description is {len(htmllib.unescape(d.group(1)))} chars (aim 120–160)")
        if 'rel="canonical"' not in h:
            errors.append(f"{rel}: no canonical link")
        if len(re.findall(r"<h1[ >]", h)) != 1:
            errors.append(f"{rel}: needs exactly one <h1>")
        for img in re.findall(r"<img\b[^>]*>", h):
            if " alt=" not in img:
                errors.append(f"{rel}: image without alt: {img[:80]}")
        if re.search(r"\{\{[a-z_]+\}\}", h):
            errors.append(f"{rel}: unfilled {{{{placeholder}}}}")
        if noindex and re.search(rf"<loc>https?://[^<]*{re.escape(rel)}</loc>", sitemap):
            errors.append(f"{rel}: noindex but listed in the sitemap")
        for href in re.findall(r'href="(/[^"]*)"', h):
            if not target_exists(href):
                errors.append(f"{rel}: broken internal link {href}")
        body = text_of(h)
        for m in PRICING.finditer(body):
            errors.append(f"{rel}: pricing on the site: '{m.group(0)}' (the site never mentions price or tiers)")
        for m in re.finditer(r"\bdiagnos\w*", body, re.I):
            if not NEGATION.search(body[max(0, m.start() - 80):m.start()]):
                warns.append(f"{rel}: '{m.group(0)}' without a nearby negation: check we aren't diagnosing")

    for w in warns:
        print("  warn ", w)
    for e in errors:
        print("  ERROR", e)
    print(f"check: {len(pages)} pages, {len(errors)} errors, {len(warns)} warnings")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
