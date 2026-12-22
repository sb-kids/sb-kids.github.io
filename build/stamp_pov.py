#!/usr/bin/env python3
"""Cache-bust the POV module graph.

pov.html loads pov/js/main.js?v=<build>, but every module it imports is fetched by
its plain path, so a phone that already has the old set keeps running it until its
cache expires. This rewrites the relative imports inside pov/js/**/*.js and the
import map entry in pov.html so the whole graph carries the same build id.

The bare specifier "three" is mapped in pov.html, so the map entry has to carry the
same query as the direct './vendor/three.module.js' imports or the page would load
two separate copies of three.js.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VER = sys.argv[1] if len(sys.argv) > 1 else ""

IMPORT_RE = re.compile(r'(from\s+["\'])(\.{1,2}/[^"\']*?\.js)(?:\?v=[^"\']*)?(["\'])')
MAP_RE = re.compile(r'("three"\s*:\s*")(\./pov/js/vendor/three\.module\.js)(?:\?v=[^"]*)?(")')


def stamp_file(path, ver):
    with open(path, encoding="utf-8") as f:
        s = f.read()
    new = IMPORT_RE.sub(lambda m: m.group(1) + m.group(2) + "?v=" + ver + m.group(3), s)
    if new != s:
        with open(path, "w", encoding="utf-8") as f:
            f.write(new)
        return True
    return False


def main():
    if not VER:
        print("usage: stamp_pov.py <build-id>")
        return 1
    changed = 0
    for base, _dirs, files in os.walk(os.path.join(ROOT, "pov", "js")):
        for name in files:
            if name.endswith(".js"):
                if stamp_file(os.path.join(base, name), VER):
                    changed += 1
    html = os.path.join(ROOT, "pov.html")
    if os.path.exists(html):
        with open(html, encoding="utf-8") as f:
            s = f.read()
        new = MAP_RE.sub(lambda m: m.group(1) + m.group(2) + "?v=" + VER + m.group(3), s)
        if new != s:
            with open(html, "w", encoding="utf-8") as f:
                f.write(new)
            changed += 1
    print("pov cache-bust: %d files -> %s" % (changed, VER))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
