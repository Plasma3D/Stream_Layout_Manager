import re, os, sys
S = sys.argv[1]
body = open(os.path.join(S, 'readme_body.html'), encoding='utf-8').read()
body = body.replace('<details>', '<details open>')
body = re.sub(r'<a [^>]*class="anchor"[^>]*>.*?</a>', '', body, flags=re.S)
# drop the README's own title + mockup: the cover page has them
body = body[body.index('Animated tournament overlays'):]
body = '<p>' + body
body = re.sub(r'<p[^>]*>\s*<a [^>]*>\s*<img src="screenshots/mockup.jpg"[^>]*>\s*</a>\s*</p>', '', body, flags=re.S)
body = re.sub(r'<a [^>]*href="screenshots/[^"]*"[^>]*>\s*(<img[^>]*>)\s*</a>', r'\1', body, flags=re.S)
html = f"""<!DOCTYPE html><html><head><meta charset="utf-8">
<base href="file:///C:/Users/garud/Desktop/SF%20Template/">
<title>Stream Layout Manager - User Guide</title>
<style>
@page {{ size: A4; margin: 16mm 15mm 18mm; }}
@page :first {{ margin: 0; }}
* {{ box-sizing: border-box; }}
body {{ font: 10.5pt/1.5 "Segoe UI", system-ui, sans-serif; color: #1c1c28; margin: 0; }}
.cover {{ height: 297mm; padding: 26mm 18mm; background: linear-gradient(160deg, #120c22, #241434 60%, #10101c); color: #f2f2fa;
  display: flex; flex-direction: column; break-after: page; }}
.cover img.logo {{ height: 34mm; align-self: flex-start; }}
.cover h1 {{ font-size: 38pt; margin: 8mm 0 2mm; border: 0; color: #fff; letter-spacing: -.5pt; }}
.cover .sub {{ font-size: 14pt; color: #c3bfe0; margin: 0 0 12mm; }}
.cover img.hero {{ width: 100%; border-radius: 3mm; box-shadow: 0 4mm 12mm rgba(0,0,0,.5); }}
.cover .meta {{ margin-top: auto; font-size: 10pt; color: #9c97bd; display: flex; justify-content: space-between; }}
h2 {{ font-size: 17pt; color: #2a1b52; border-bottom: 2.5pt solid #ff2e63; padding-bottom: 1.5mm; margin: 9mm 0 3mm; break-after: avoid; }}
h3 {{ font-size: 12.5pt; color: #2a1b52; margin: 6mm 0 2mm; break-after: avoid; }}
h2:first-of-type {{ margin-top: 0; }}
p, li {{ orphans: 3; widows: 3; }}
ul, ol {{ padding-left: 6mm; }} li {{ margin: .6mm 0; }}
code {{ font: 9pt Consolas, monospace; background: #f0eef8; padding: .3mm 1.2mm; border-radius: 1mm; color: #3b2a7a; }}
table {{ border-collapse: collapse; width: 100%; margin: 3mm 0 5mm; font-size: 9.5pt; break-inside: auto; }}
th, td {{ border: .5pt solid #d6d3e6; padding: 1.6mm 2.4mm; vertical-align: top; text-align: left; }}
th {{ background: #2a1b52; color: #fff; font-weight: 600; }}
tr {{ break-inside: avoid; }}
tr:nth-child(even) td {{ background: #f7f6fc; }}
details {{ margin: 3mm 0 6mm; }}
summary {{ font-size: 12.5pt; font-weight: 600; color: #2a1b52; list-style: none; margin-bottom: 2mm; break-after: avoid; }}
summary::-webkit-details-marker {{ display: none; }}
details table td {{ width: 50%; font-weight: 600; font-size: 9pt; color: #3a3550; background: #fff !important; }}
details table th:empty, details table thead {{ display: none; }}
img {{ max-width: 100%; }}
td img {{ display: block; width: 100%; border-radius: 1.2mm; margin-bottom: 1mm; }}
td img[width] {{ width: 46mm; }}
a {{ color: #c4144a; text-decoration: none; }}
strong {{ color: #15121f; }}
</style></head><body>
<section class="cover">
  <img class="logo" src="assets/logo.png">
  <h1>Stream Layout Manager</h1>
  <p class="sub">User guide · Animated tournament overlays for OBS</p>
  <img class="hero" src="screenshots/mockup.jpg">
  <div class="meta"><span>Version 2.4.0</span><span>github.com/Plasma3D/Stream_Layout_Manager</span></div>
</section>
<main>{body}</main></body></html>"""
open(os.path.join(S, 'guide.html'), 'w', encoding='utf-8').write(html)
print('ok')