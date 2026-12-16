"""Bundle the client. Optional --portable PATH creates an offline solo edition."""
from pathlib import Path
from base64 import b64encode
import argparse

root = Path(__file__).resolve().parent
public = root.parent / "public"
parser = argparse.ArgumentParser()
parser.add_argument("--portable", type=Path)
args = parser.parse_args()
def read(filename):
    return filename.read_text(encoding="utf-8").rstrip() + "\n"

body = "\n".join(read(p) for p in sorted((root/'src').glob("*.js")))
assert "</script" not in body.lower()
js = """function RR_MAIN() {
'use strict';
const THREE = window.THREE;
""" + body + """}
if (window.THREE) RR_MAIN();
else document.getElementById("boot").textContent = "Missing 3D engine. Check the assets folder and reload.";
"""
css = "\n".join(read(root/p) for p in ["fonts.css", "menu.css", "hud.css", "locker.css"])
tpl = read(root/'template.html')
assert "/*__GAME__*/" in tpl and "/*__CSS__*/" in tpl
page = tpl.replace("/*__CSS__*/", css).replace("/*__GAME__*/",js)
out = public / "index.html"
if args.portable:
    out = args.portable
    for asset in (public/"assets").iterdir():
        name = 'assets/' + asset.name
        if name not in page:
            continue
        mime = {'.webp':'image/webp', '.woff2':'font/woff2', '.js':'text/javascript'}[asset.suffix]
        page = page.replace(name, 'data:' + mime + ';base64,' + b64encode(asset.read_bytes()).decode('ascii'))
    licenses = "\n".join(read(p) for p in sorted((public/'assets').glob('*-LICENSE.txt')))
    page += '<!--\n' + licenses.replace('--','—') + '-->\n'
out.write_bytes(page.encode('utf8'))
print(out.name, out.stat().st_size, 'bytes')
