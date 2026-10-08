#!/usr/bin/env python3
"""Re-apply the county → destination tags (scripts/places.py) to the posts
already in content/blog/, without re-running the full legacy import.

  python3 scripts/retag-places.py
"""
from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

from places import counties_for, destinations_for, post_text

BLOG = Path(__file__).resolve().parent.parent / 'content/blog'


def main():
    index_file = BLOG / '_index.json'
    index = json.loads(index_file.read_text())
    tags = {}
    for f in BLOG.glob('*.json'):
        if f.name.startswith('_'):
            continue
        post = json.loads(f.read_text())
        dests = destinations_for(post['title'], post_text(post['blocks']), post['topics'])
        post['places'], post['counties'] = dests, counties_for(dests)
        tags[post['slug']] = (post['places'], post['counties'])
        f.write_text(json.dumps(post, ensure_ascii=False, indent=1))
    for p in index:
        if p['slug'] in tags:
            p['places'], p['counties'] = tags[p['slug']]
    index_file.write_text(json.dumps(index, ensure_ascii=False, indent=1))

    c = Counter(x for _, cs in tags.values() for x in cs)
    d = Counter(x for ds, _ in tags.values() for x in ds)
    print(f'{len(tags)} posts, {sum(1 for ds, _ in tags.values() if ds)} tagged')
    print('counties:', dict(c.most_common()))
    print('destinations:', dict(d.most_common()))


if __name__ == '__main__':
    main()
