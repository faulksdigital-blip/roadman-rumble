#!/usr/bin/env python3
"""Concatenate src/*.js into one readable inline script inside template.html -> dist/index.html"""
import glob, os, sys

root = os.path.dirname(os.path.abspath(__file__))
parts = []
for f in sorted(glob.glob(os.path.join(root, 'src', '*.js'))):
    parts.append(open(f, encoding='utf-8').read().rstrip() + '\n')
body = '\n'.join(parts)
assert '</script' not in body.lower(), 'script close tag inside JS'
js = (
    "function RR_MAIN() {\n'use strict';\nconst THREE = window.THREE;\n\n" + body + "}\n\n"
    "// three.js comes from cdnjs; if that is blocked, try jsDelivr once before giving up\n"
    "(function () {\n"
    "  function fail() { var b = document.getElementById('boot'); if (b) b.innerHTML = '<b>The 3D library did not load.</b><span>Check your connection, then reload the page.</span>'; }\n"
    "  if (window.THREE) { RR_MAIN(); return; }\n"
    "  var s = document.createElement('script');\n"
    "  s.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';\n"
    "  s.onload = function () { if (window.THREE) RR_MAIN(); else fail(); };\n"
    "  s.onerror = fail;\n"
    "  document.head.appendChild(s);\n"
    "})();\n"
)
tpl = open(os.path.join(root, 'template.html'), encoding='utf-8').read()
assert '/*__GAME__*/' in tpl
out = tpl.replace('/*__GAME__*/', js)
open(os.path.join(root, '..', 'public', 'index.html'), 'w', encoding='utf-8').write(out)
print('built', len(out), 'bytes;', out.count('\n'), 'lines')
