#!/usr/bin/env python3
"""Baut dist/schaltwerk.html – eine einzelne, eigenständige HTML-Datei (offline nutzbar)."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'css/style.css').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + css + '\n</style>')
def inline(m):
    js = (root / m.group(1)).read_text(encoding='utf-8').replace('</script', '<\\/script')
    return '<script>\n' + js + '\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
(root / 'dist').mkdir(exist_ok=True)
(root / 'dist/schaltwerk.html').write_text(html, encoding='utf-8')
print('dist/schaltwerk.html', len(html) // 1024, 'KB')
