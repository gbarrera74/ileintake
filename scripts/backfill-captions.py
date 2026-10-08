#!/usr/bin/env python3
"""One-off: copy photo captions from the legacy Elementor trees onto posts
already in content/blog/ (the importer now keeps them on a fresh run).

  python3 scripts/backfill-captions.py ../ile-old
"""
import json
import re
import sys
from pathlib import Path

OLD = Path(sys.argv[1] if len(sys.argv) > 1 else '../ile-old').resolve()
BLOG = Path(__file__).resolve().parent.parent / 'content/blog'

stem = lambda src: re.sub(r'\.(jpe?g|png|webp)$', '', src.split('?')[0].rsplit('/', 1)[-1], flags=re.I).lower()


def captions(node, out):
    if isinstance(node, dict):
        if node.get('caption') and node.get('src'):
            out[stem(node['src'])] = node['caption'].strip()
        for v in node.values():
            captions(v, out)
    elif isinstance(node, list):
        for v in node:
            captions(v, out)


added = 0
for tree in (OLD / 'src/content/blogpages').glob('*.json'):
    post_file = BLOG / tree.name
    if not post_file.exists():
        continue
    caps: dict[str, str] = {}
    captions(json.loads(tree.read_text()), caps)
    if not caps:
        continue
    post = json.loads(post_file.read_text())
    for b in post['blocks']:
        for img in ([b] if b['t'] == 'img' else b.get('images', []) if b['t'] == 'gallery' else []):
            cap = caps.get(stem(img['src']))
            if cap and img.get('caption') != cap:
                img['caption'] = cap
                added += 1
    post_file.write_text(json.dumps(post, ensure_ascii=False, indent=1))
print(f'captions added: {added}')
