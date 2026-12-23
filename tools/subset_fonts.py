"""Rebuild the self-hosted Chinese font subsets for 极光星愿.

The site only loads the characters it actually uses. This script asks Google
Fonts for fresh WOFF2 subsets covering every character in index.html and app.js
(for Noto Serif SC) and the brand characters (for Ma Shan Zheng). The Latin
Cormorant Garamond files are complete and are not touched.

Usage: python tools/subset_fonts.py
"""
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "assets" / "fonts"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=45) as response:
        return response.read()


def page_text():
    raw = (ROOT / "index.html").read_text(encoding="utf-8") + (ROOT / "assets" / "js" / "app.js").read_text(encoding="utf-8")
    return "".join(sorted({ch for ch in raw if ch.isprintable() or ch == " "}))


def download_subset(family, text, out_path, weights="400..700"):
    query = urllib.parse.urlencode({"family": family + ":wght@" + weights, "text": text, "display": "swap"})
    css_url = "https://fonts.googleapis.com/css2?" + query
    css = get(css_url).decode("utf-8", "replace")
    urls = re.findall(r"url\((https://[^)]+)\)", css)
    if not urls:
        raise RuntimeError("No font file URL in CSS for " + family + ": " + css[:400])
    if len(set(urls)) > 1:
        raise RuntimeError("Expected a single variable font file for " + family + ", got " + str(len(set(urls))))
    data = get(urls[0])
    out_path.write_bytes(data)
    font = TTFont(out_path)
    cmap = font.getBestCmap() or {}
    missing = [ch for ch in text if ord(ch) not in cmap and not ch.isspace()]
    if missing:
        print("  missing in %s: %s" % (out_path.name, "".join(missing)))
    print("WROTE %s (%d bytes, %d glyphs, missing %d)" % (out_path.name, len(data), len(cmap), len(missing)))


def main():
    FONTS.mkdir(parents=True, exist_ok=True)
    text = page_text()
    print("Noto Serif SC subset: %d unique characters" % len(text))
    download_subset("Noto Serif SC", text, FONTS / "noto-serif-sc-subset.woff2")
    print("Ma Shan Zheng subset: brand characters")
    download_subset("Ma Shan Zheng", "极光星愿", FONTS / "ma-shan-zheng-subset.woff2", weights="400")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # pragma: no cover - network diagnostics
        print("FONT SUBSET FAILED:", exc, file=sys.stderr)
        sys.exit(1)
