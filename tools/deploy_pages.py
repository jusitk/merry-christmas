"""Upload the Aurora Wish tree to GitHub Pages and verify the live files.

Usage:
    python tools/deploy_pages.py

Uses the GitHub credential already stored in Git Credential Manager; the token
is never printed. Uploads assets before the pages that reference them.
"""

import base64
import subprocess
import sys
import time
from pathlib import Path

import requests
import truststore

truststore.inject_into_ssl()
sys.stdout.reconfigure(encoding="utf-8")

OWNER = "jusitk"
REPO = "merry-christmas"
BRANCH = "main"
PAGE_URL = f"https://{OWNER}.github.io/{REPO}/"
API = "https://api.github.com"
ROOT = Path(__file__).resolve().parents[1]
GCM = r"C:\Program Files\Git\mingw64\bin\git-credential-manager.exe"

# Assets first, then the HTML that points at them, then documentation.
UPLOADS = [
    ("assets/fonts/cormorant-garamond-latin.woff2", "Fonts: Cormorant Garamond regular subset"),
    ("assets/fonts/cormorant-garamond-italic-latin.woff2", "Fonts: Cormorant Garamond italic subset"),
    ("assets/fonts/noto-serif-sc-subset.woff2", "Fonts: Noto Serif SC subset for the new copy"),
    ("assets/fonts/ma-shan-zheng-subset.woff2", "Fonts: Ma Shan Zheng brand subset"),
    ("assets/css/style.css", "Aurora Wish v3: styles for the new raw-WebGL scene"),
    ("assets/js/app.js", "Aurora Wish v3: raw WebGL1 tree, clean point sprites, wish postcard"),
    ("globe.html", "Keep the previous snow-globe Christmas page available at /globe.html"),
    ("index.html", "Aurora Wish v3: lighter 3D particle tree with wish postcards"),
    ("README.md", "Document Aurora Wish v3: clean sprites, performance tiers, wish postcards"),
    ("THIRD_PARTY_NOTICES.md", "Third-party notices: fonts only (SIL OFL 1.1)"),
    ("parts/01-core.js", "Source: core math, state and layout"),
    ("parts/02-geo.js", "Source: tree, rings, sky, gifts, snow and shapes geometry"),
    ("parts/03-gl.js", "Source: WebGL shaders and passes"),
    ("parts/04-poster.js", "Source: wish postcard and static 2D scene painter"),
    ("parts/04b-fallback2d.js", "Source: lightweight animated Canvas 2D fallback"),
    ("parts/05-audio.js", "Source: synthesized music box"),
    ("parts/06-app.js", "Source: interactions, wish flow and render loop"),
    ("tools/build.py", "Add the parts-to-app build script"),
    ("tools/subset_fonts.py", "Add the font subsetting tool"),
    ("tools/deploy_pages.py", "Add GitHub Pages deployment script"),
    (".nojekyll", "Disable Jekyll for direct static serving"),
]

DESCRIPTION = "极光星愿 · Aurora Wish — a 24,628-particle raw-WebGL Christmas tree over a frozen lake, with wish lanterns, three shape-shifting forms and a wish→postcard generator."

# Files left over from the previous Three.js version of the site.
OBSOLETE = ["assets/vendor/three.min.js"]


def fail(message, response=None):
    print("ERROR", message)
    if response is not None:
        print("HTTP", response.status_code)
        try:
            print("BODY", str(response.json())[:1200])
        except Exception:
            print("BODY", response.text[:1200])
    sys.exit(1)


def get_token():
    proc = subprocess.run(
        [GCM, "get"],
        input="protocol=https\nhost=github.com\n\n",
        capture_output=True,
        text=True,
        timeout=25,
        creationflags=0x08000000,
    )
    if proc.returncode != 0:
        fail(f"credential manager exited {proc.returncode}")
    creds = {}
    for line in proc.stdout.splitlines():
        if "=" in line:
            key, value = line.split("=", 1)
            creds[key] = value
    if not creds.get("password"):
        fail("no stored GitHub credential")
    print("AUTH credential loaded for", creds.get("username") or "(unknown)")
    return creds["password"]


def put_file(session, path, content, message):
    url = f"{API}/repos/{OWNER}/{REPO}/contents/{path}"
    payload = {
        "message": message,
        "content": base64.b64encode(content).decode("ascii"),
        "branch": BRANCH,
    }
    current = session.get(url, params={"ref": BRANCH, "t": str(int(time.time()))}, timeout=30)
    if current.status_code == 200:
        payload["sha"] = current.json()["sha"]
    elif current.status_code != 404:
        fail(f"could not inspect {path}", current)
    for attempt in range(3):
        result = session.put(url, json=payload, timeout=180)
        if result.status_code in (200, 201):
            print("UPLOADED", path, result.json()["content"]["size"], "bytes")
            return
        print("UPLOAD retry", path, result.status_code)
        time.sleep(2 + attempt * 2)
    fail(f"could not upload {path}", result)


def delete_file(session, path, message):
    url = f"{API}/repos/{OWNER}/{REPO}/contents/{path}"
    current = session.get(url, params={"ref": BRANCH, "t": str(int(time.time()))}, timeout=30)
    if current.status_code == 404:
        print("OBSOLETE already gone", path)
        return
    if current.status_code != 200:
        print("OBSOLETE cleanup skipped", path, current.status_code)
        return
    result = session.delete(
        url,
        json={"message": message, "sha": current.json()["sha"], "branch": BRANCH},
        timeout=60,
    )
    if result.status_code in (200, 204):
        print("DELETED obsolete", path)
    else:
        print("OBSOLETE cleanup failed", path, result.status_code)


token = get_token()
session = requests.Session()
session.headers.update(
    {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "aurora-wish-v3-deploy",
    }
)

who = session.get(f"{API}/user", timeout=30)
if not who.ok:
    fail("could not authenticate", who)
login = who.json().get("login")
if login.lower() != OWNER:
    fail(f"authenticated as {login}, expected {OWNER}")
print("AUTHENTICATED", login)

repo_url = f"{API}/repos/{OWNER}/{REPO}"
repo = session.get(repo_url, timeout=30)
if not repo.ok:
    fail("could not inspect repository", repo)
print("REPO", repo.json()["html_url"])
BRANCH = repo.json().get("default_branch") or BRANCH

for relative, message in UPLOADS:
    if relative == ".nojekyll":
        content = b"\n"
    else:
        source = ROOT / relative
        if not source.is_file():
            fail(f"missing local file {source}")
        content = source.read_bytes()
    put_file(session, relative, content, message)

for relative in OBSOLETE:
    delete_file(session, relative, "Remove obsolete Three.js runtime from the previous version")

updated = session.patch(
    repo_url,
    json={"description": DESCRIPTION, "homepage": PAGE_URL},
    timeout=30,
)
print("REPO UPDATED", updated.status_code)

pages_url = f"{repo_url}/pages"
pages = session.get(pages_url, timeout=30)
if pages.status_code == 404:
    print("ENABLING GitHub Pages (main /)")
    pages = session.post(pages_url, json={"source": {"branch": BRANCH, "path": "/"}}, timeout=60)
    if pages.status_code not in (201, 204):
        fail("could not enable Pages", pages)
else:
    pages = session.put(pages_url, json={"source": {"branch": BRANCH, "path": "/"}}, timeout=60)
    if pages.status_code not in (200, 204):
        fail("could not update Pages", pages)

build_status = None
for attempt in range(70):
    current = session.get(pages_url, timeout=30)
    if current.ok:
        data = current.json()
        build_status = data.get("status")
        print("PAGES", build_status, "url:", data.get("html_url"), "https:", data.get("https_enforced"))
        if build_status == "built":
            break
    time.sleep(3)
if build_status != "built":
    fail("Pages build did not finish in time")

print("VERIFYING", PAGE_URL)
stamp = str(int(time.time()))
http = requests.Session()
http.headers["User-Agent"] = "aurora-wish-v3-check"


def fetch(path):
    url = PAGE_URL + path + "?v=" + stamp
    r = http.get(url, headers={"Cache-Control": "no-cache"}, timeout=45)
    r.encoding = "utf-8"
    return r


for attempt in range(40):
    live = fetch("")
    print("LIVE", live.status_code, len(live.content), "bytes")
    if (
        live.status_code == 200
        and "极光星愿 · 3D 粒子圣诞树" in live.text
        and "A WISH UNDER THE AURORA" in live.text
        and "assets/js/app.js" in live.text
    ):
        break
    time.sleep(3)
else:
    fail(f"new page did not become available at {PAGE_URL}")

checks = [
    ("globe.html", "掌心里的圣诞夜"),
    ("assets/css/style.css", "极光星愿 · 3D 粒子圣诞树"),
    ("assets/js/app.js", "aurora-wish-tree-wishes-v2"),
    ("README.md", "极光星愿 · Aurora Wish"),
    ("THIRD_PARTY_NOTICES.md", "SIL OFL 1.1"),
]
for path, needle in checks:
    r = fetch(path)
    print("CHECK", path, r.status_code, len(r.content), "bytes")
    if r.status_code != 200 or needle not in r.text:
        fail(f"live check failed for {path}")

for font in (
    "assets/fonts/cormorant-garamond-latin.woff2",
    "assets/fonts/cormorant-garamond-italic-latin.woff2",
    "assets/fonts/noto-serif-sc-subset.woff2",
    "assets/fonts/ma-shan-zheng-subset.woff2",
):
    r = fetch(font)
    print("ASSET", font, r.status_code, len(r.content), "bytes")
    if r.status_code != 200 or len(r.content) < 1000:
        fail(f"asset check failed for {font}")

# The new page must not depend on the old Three.js bundle, and it should be gone.
home = fetch("")
if "three.min.js" in home.text:
    fail("home page still references three.min.js")
gone = fetch("assets/vendor/three.min.js")
print("OBSOLETE remote status", gone.status_code)
if gone.status_code != 404:
    print("NOTE obsolete vendor file still reachable; not referenced by the new page")

print("SUCCESS", PAGE_URL)
print("PREVIOUS", PAGE_URL + "globe.html")
print("REPO", f"https://github.com/{OWNER}/{REPO}")
print("DONE")
