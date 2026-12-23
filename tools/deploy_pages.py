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
    ("assets/fonts/cormorant-garamond-latin.woff2", "Add Cormorant Garamond font subset"),
    ("assets/fonts/cormorant-garamond-italic-latin.woff2", "Add Cormorant Garamond italic subset"),
    ("assets/fonts/noto-serif-sc-subset.woff2", "Add Noto Serif SC subset for the new copy"),
    ("assets/fonts/ma-shan-zheng-subset.woff2", "Add Ma Shan Zheng subset"),
    ("assets/vendor/three.min.js", "Vendor three.js r149 (MIT)"),
    ("assets/css/style.css", "Style the aurora wish tree and compact layouts"),
    ("assets/js/app.js", "Aurora Wish tree: mirror, wish lanterns, eco mode"),
    ("globe.html", "Keep the previous snow-globe Christmas page available at /globe.html"),
    ("index.html", "New home: 极光星愿 · 3D particle Christmas tree over a frozen lake"),
    ("README.md", "Document the Aurora Wish tree and its reusable origin"),
    ("THIRD_PARTY_NOTICES.md", "Add third-party notices for three.js and fonts"),
    ("tools/subset_fonts.py", "Add the font subsetting tool"),
    ("tools/deploy_pages.py", "Add GitHub Pages deployment script"),
    (".nojekyll", "Disable Jekyll for direct static serving"),
]

DESCRIPTION = "极光星愿 — a 35,118-particle 3D Christmas tree under the aurora, with a frozen-lake reflection and wish lanterns."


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


token = get_token()
session = requests.Session()
session.headers.update(
    {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "aurora-wish-tree-deploy",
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
http.headers["User-Agent"] = "aurora-wish-tree-check"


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
    ("assets/js/app.js", "Aurora Wish"),
    ("README.md", "极光星愿 · Aurora Wish"),
    ("THIRD_PARTY_NOTICES.md", "three.js r149"),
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
    "assets/vendor/three.min.js",
):
    r = fetch(font)
    print("ASSET", font, r.status_code, len(r.content), "bytes")
    if r.status_code != 200 or len(r.content) < 1000:
        fail(f"asset check failed for {font}")

print("SUCCESS", PAGE_URL)
print("PREVIOUS", PAGE_URL + "globe.html")
print("REPO", f"https://github.com/{OWNER}/{REPO}")
print("DONE")
