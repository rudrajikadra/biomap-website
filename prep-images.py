#!/usr/bin/env python3
"""Turn raw simulator captures (assets/shots/**.png, not deployed) into web images
(static/img/shots/**.jpg, 900px wide, ~quality 80) with macOS `sips`. Run on the Mac before build.py;
build.py itself stays stdlib-only so GitHub Actions can run it."""
import subprocess
from pathlib import Path
ROOT = Path(__file__).resolve().parent
SRC, DST = ROOT / "assets" / "shots", ROOT / "static" / "img" / "shots"
n = 0
for png in sorted(SRC.rglob("*.png")):
    out = DST / png.relative_to(SRC).with_suffix(".jpg")
    if out.exists() and out.stat().st_mtime >= png.stat().st_mtime:
        continue
    out.parent.mkdir(parents=True, exist_ok=True)
    w = int(subprocess.run(["sips", "-g", "pixelWidth", str(png)], capture_output=True, text=True)
            .stdout.split()[-1])
    width = 1400 if w > 2000 else 900          # iPad landscape keeps more width
    subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "80", "--resampleWidth",
                    str(min(width, w)), str(png), "--out", str(out)], check=True, capture_output=True)
    n += 1
print(f"prepared {n} image(s) → {DST}")
