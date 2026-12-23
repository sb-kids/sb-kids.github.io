#!/usr/bin/env python3
"""Stamp every local asset reference with a build version, so a new deploy is
new URLs and no phone can keep serving yesterday's CSS.

Run it before every push:

    python3 build/stamp.py            # version = hash of the deployable files
    python3 build/stamp.py --set v7   # force a version string

What it touches:
  * every .html file: assets/css, assets/js, assets/vendor, data/*.js and the
    favicon get ?v=<version>; a <meta name="sb-build"> plus a small inline
    checker is written between the sb-build markers in <head>
  * data/episodes.js: the same for any script or cover it points at
  * build.json: {version, built, commit}, which the inline checker reads

Fonts, images and video are left alone on purpose: they are big and they keep
their filenames, and a query string on a 19 MB film would re-download it on
every deploy.
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import time

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {".git", "build", "node_modules", "preview"}
# --root preview stamps the private preview copy with its own build.json
ROOT = os.path.join(BASE, sys.argv[sys.argv.index("--root") + 1]) if "--root" in sys.argv else BASE
STAMPED_EXT = (".html",)
ASSET_RE = re.compile(r'((?:href|src)=")((?:assets|data|pov)/[^"?#]+)(?:\?v=[^"#]*)?(")')
JS_ASSET_RE = re.compile(r'("|\')((?:assets|data)/[^"\'?#]+\.(?:js|css|svg))(\?v=[^"\'#]*)?(\1)')
MARK_START = "<!-- sb-build:start -->"
MARK_END = "<!-- sb-build:end -->"
# a file carrying this marker is never rewritten: a page that pins an asset URL
# (a precache list, an integrity hash, anything outside the page) must opt out, or
# the rewrite would change a URL that something else is holding a copy of, and it
# would fail silently for whoever has the old one cached.
NO_STAMP = "sb-no-stamp"


def opted_out(text):
    return NO_STAMP in text

CHECKER = """%(start)s
<meta name="sb-build" content="%(ver)s">
<script>window.SB_BUILD="%(ver)s";
(function(){try{
  if(sessionStorage.getItem("sb.build.tried")===window.SB_BUILD)return;
  fetch("build.json",{cache:"no-store"}).then(function(r){return r.json()}).then(function(b){
    if(!b||!b.version||b.version===window.SB_BUILD)return;
    sessionStorage.setItem("sb.build.tried",b.version);
    var u=location.pathname+location.search.replace(/([?&])v=[^&]*/,"$1").replace(/[?&]$/,"");
    location.replace(u+(u.indexOf("?")>-1?"&":"?")+"v="+b.version);
  }).catch(function(){});
}catch(e){}})();
</script>
%(end)s"""


def deployable():
    out = []
    for base, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for f in files:
            if f in ("build.json",) or f.endswith((".pyc",)):
                continue
            out.append(os.path.relpath(os.path.join(base, f), ROOT))
    return sorted(out)


def version_of(paths):
    h = hashlib.sha1()
    for rel in paths:
        p = os.path.join(ROOT, rel)
        try:
            data = open(p, "rb").read()
        except OSError:
            continue
        # the stamp itself must not feed the hash, or every run would invent a new one
        text = re.sub(rb"\?v=[0-9a-zA-Z._-]+", b"", data)
        text = re.sub(re.escape(MARK_START.encode()) + rb".*?" + re.escape(MARK_END.encode()), b"", text, flags=re.S)
        text = re.sub(rb'content="[0-9a-f]{8}"', b'content=""', text)
        text = re.sub(rb'SB_BUILD="[0-9a-f]{8}"', b'SB_BUILD=""', text)
        h.update(rel.encode() + b"\0" + hashlib.sha1(text).hexdigest().encode() + b"\n")
    return h.hexdigest()[:8]


def git_commit():
    try:
        return subprocess.check_output(["git", "-C", BASE, "rev-parse", "--short", "HEAD"],
                                       stderr=subprocess.DEVNULL).decode().strip()
    except Exception:
        return ""


def stamp_html(path, ver):
    s = open(path, encoding="utf-8").read()
    if opted_out(s):
        return False
    s = ASSET_RE.sub(lambda m: m.group(1) + m.group(2) + "?v=" + ver + m.group(3), s)
    block = CHECKER % {"start": MARK_START, "ver": ver, "end": MARK_END}
    if MARK_START in s:
        s = re.sub(re.escape(MARK_START) + r".*?" + re.escape(MARK_END), block, s, flags=re.S)
    else:
        s = s.replace("</head>", block + "\n</head>", 1)
    open(path, "w", encoding="utf-8").write(s)
    return True


def stamp_js(path, ver):
    s = open(path, encoding="utf-8").read()
    if opted_out(s):
        return False
    new = JS_ASSET_RE.sub(lambda m: m.group(1) + m.group(2) + "?v=" + ver + m.group(4), s)
    if new != s:
        open(path, "w", encoding="utf-8").write(new)
    # True means "not opted out", whether or not it had anything to rewrite: a file
    # with no ?v= references is not a skipped file, and reporting it as one would
    # hide a real opt-out behind a harmless-looking line.
    return True



def i18n_guard():
    """Refuse to stamp a build whose i18n lost a key the code asks for.
    This is what stops a bundle of data/i18n.js silently dropping a string and
    shipping a raw key like chrome.subscribeShort to a public page."""
    import subprocess
    try:
        r = subprocess.run(["node", os.path.join("build", "i18n-check.mjs")],
                           capture_output=True, text=True, timeout=120)
    except FileNotFoundError:
        print("i18n check skipped: node not found")
        return
    out = (r.stdout or "").strip()
    if out:
        print(out)
    if r.returncode != 0:
        raise SystemExit("i18n check failed: keys the code uses are missing, not stamping this build")

def main():
    force = None
    if "--set" in sys.argv:
        force = sys.argv[sys.argv.index("--set") + 1]
    paths = deployable()
    ver = force or version_of(paths)
    skipped = []
    for rel in paths:
        done = None
        if rel.endswith(STAMPED_EXT):
            done = stamp_html(os.path.join(ROOT, rel), ver)
        elif rel in ("data/episodes.js",):
            done = stamp_js(os.path.join(ROOT, rel), ver)
        if done is False:
            skipped.append(rel)
    if skipped:
        print("no-stamp, left alone: " + ", ".join(skipped))
    meta = {"version": ver, "built": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "commit": git_commit()}
    open(os.path.join(ROOT, "build.json"), "w").write(json.dumps(meta, indent=1) + "\n")
    print("build version", ver, "commit", meta["commit"] or "-")


if __name__ == "__main__":
    i18n_guard()
    main()
