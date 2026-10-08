#!/usr/bin/env python3
"""Import the legacy WordPress content into this site.

Source: a checkout of gbarrera74/irishlifeexperience (the WordPress export
that currently serves irishlifeexperience.com). Reads its MDX posts, the
Elementor block trees, and the handful of standalone pages, and writes:

  content/blog/<slug>.json    one file per post (blocks + metadata)
  content/blog/_index.json    lightweight list used by listings / search
  content/pages/<slug>.json   ambassador pages, gallery, in memoriam
  public/wp-images/...        every referenced photo as WebP, <=1400px

Re-runnable: images already written are reused. Needs Pillow:

  python3 -m venv .venv && .venv/bin/pip install pillow
  .venv/bin/python scripts/import-legacy.py ../ile-old
"""
from __future__ import annotations

import html
import json
import re
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path

from PIL import Image, ImageOps

OLD = Path(sys.argv[1] if len(sys.argv) > 1 else '../ile-old').resolve()
ROOT = Path(__file__).resolve().parent.parent
OUT_BLOG = ROOT / 'content/blog'
OUT_PAGES = ROOT / 'content/pages'
IMG_OUT = ROOT / 'public/wp-images'
DIMS_CACHE = ROOT / 'scripts/.image-dims.json'

warnings: list[str] = []

# ── images ────────────────────────────────────────────────────────────────

wanted: dict[str, Path] = {}  # published rel path -> source file


def resolve_img(src: str | None) -> str | None:
    """Map any legacy image reference to /wp-images/<rel>, or None if missing."""
    if not src:
        return None
    src = src.strip().split('?')[0]
    m = re.search(r'/wp-content/uploads/(.+)$', src)
    if m:
        rel = m.group(1)
    elif src.startswith('/images/'):
        rel = src[len('/images/'):]
        if rel.startswith('wp/'):
            rel = rel[3:]
    else:
        return None
    out = re.sub(r'\.(jpe?g|png)$', '.webp', rel, flags=re.I)
    # recovered/ holds photos fetched back from the Wayback Machine.
    for cand in (OLD / 'public/images/wp' / rel, OLD / 'public/images' / rel, OLD / 'public/images/recovered' / rel):
        if cand.is_file():
            wanted[out] = cand
            return f'/wp-images/{out}'
    warnings.append(f'missing image: {src}')
    return None


def process_images() -> dict[str, list[int]]:
    dims: dict[str, list[int]] = json.loads(DIMS_CACHE.read_text()) if DIMS_CACHE.exists() else {}

    def one(item):
        rel, src = item
        dst = IMG_OUT / rel
        if dst.exists() and rel in dims:
            return rel, dims[rel]
        dst.parent.mkdir(parents=True, exist_ok=True)
        if dst.suffix.lower() == '.webp':
            with Image.open(src) as im:
                im = ImageOps.exif_transpose(im)  # phone photos rely on EXIF rotation
                im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
                im.thumbnail((1400, 1400))
                im.save(dst, 'WEBP', quality=70, method=5)
                return rel, list(im.size)
        shutil.copyfile(src, dst)
        with Image.open(dst) as im:
            return rel, list(im.size)

    with ThreadPoolExecutor(8) as ex:
        for rel, d in ex.map(one, wanted.items()):
            dims[rel] = d
    DIMS_CACHE.write_text(json.dumps(dims, sort_keys=True))
    return dims


# ── inline text ───────────────────────────────────────────────────────────

SITE_HOSTS = r'https?://(?:www\.)?(?:irishlifeexperience\.com|irishway\.org)'


def fix_link(href: str) -> str:
    href = html.unescape(href.strip())
    if re.search(r'/wp-content/uploads/', href):
        local = resolve_img(href)
        return local or href
    href = re.sub(r'^' + SITE_HOSTS + r'(?=/|$)', '', href) or '/'
    # Only plain web, mail and phone links survive; blocks javascript: etc.
    if not re.match(r'^(https?://|mailto:|tel:|/|#)', href, re.I):
        return '#'
    return href


def a_tag(href: str, text: str) -> str:
    href = fix_link(href)
    ext = re.match(r'https?://', href)
    rel = ' target="_blank" rel="noopener noreferrer"' if ext else ''
    return f'<a href="{html.escape(href)}"{rel}>{text}</a>'


def inline_md(s: str) -> str:
    s = re.sub(r'\\([\\`*_{}\[\]()#+\-.!<>|~])', r'\1', s)
    s = html.escape(html.unescape(s), quote=False)
    s = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', lambda m: a_tag(m.group(2), m.group(1)), s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', s)
    s = re.sub(r'(?<![\w*])\*(?![\s*])(.+?)(?<![\s*])\*(?![\w*])', r'<em>\1</em>', s)
    s = re.sub(r'(?<![\w_/])_(?![\s_])(.+?)(?<![\s_])_(?![\w_])', r'<em>\1</em>', s)
    return tidy(s)


def tidy(s: str) -> str:
    s = s.replace(' ', ' ').replace('&nbsp;', ' ')
    s = re.sub(r'[ \t\r\n]+', ' ', s).strip()
    s = re.sub(r'^(<br>\s*)+|(\s*<br>)+$', '', s)
    return s


def plain(s: str) -> str:
    return html.unescape(re.sub(r'<[^>]+>', ' ', s)).replace(' ', ' ').strip()


def video_block(url: str | None):
    if not url:
        return None
    u = url.strip()
    m = (re.search(r'(?:youtube\.com/(?:watch\?v=|embed/|shorts/)|youtu\.be/)([\w-]{11})', u))
    if m:
        return {'t': 'video', 'provider': 'youtube', 'id': m.group(1)}
    m = re.search(r'vimeo\.com/(?:video/)?(\d+)', u)
    if m:
        return {'t': 'video', 'provider': 'vimeo', 'id': m.group(1)}
    if 'maps.google' in u or 'google.com/maps' in u:
        return None  # decorative location maps — dropped
    warnings.append(f'unsupported video: {u}')
    return None


# ── HTML → blocks (Elementor text widgets) ────────────────────────────────

class HtmlToBlocks(HTMLParser):
    BLOCK = {'p', 'div', 'section', 'article', 'figure', 'figcaption', 'table', 'tr'}
    INLINE = {'a': 'a', 'strong': 'strong', 'b': 'strong', 'em': 'em', 'i': 'em'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks: list[dict] = []
        self.cur: list[str] = []
        self.kind = 'p'
        self.lst: dict | None = None
        self.open: list[str] = []

    def flush(self):
        for t in reversed(self.open):
            self.cur.append(f'</{t}>')
        self.open = []
        text = tidy(''.join(self.cur))
        self.cur = []
        if not plain(text):
            return
        if self.kind == 'li' and self.lst is not None:
            self.lst['items'].append(text)
        elif self.kind in ('h2', 'h3'):
            self.blocks.append({'t': 'h', 'level': int(self.kind[1]), 'html': text})
        elif self.kind == 'quote':
            self.blocks.append({'t': 'quote', 'html': text})
        else:
            self.blocks.append({'t': 'p', 'html': text})

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in self.BLOCK:
            if self.kind != 'li':
                self.flush()
                self.kind = 'quote' if self.kind == 'quote' else 'p'
        elif tag in ('h1', 'h2'):
            self.flush(); self.kind = 'h2'
        elif tag in ('h3', 'h4', 'h5', 'h6'):
            self.flush(); self.kind = 'h3'
        elif tag in ('ul', 'ol'):
            self.flush()
            self.lst = {'t': 'list', 'ordered': tag == 'ol', 'items': []}
        elif tag == 'li':
            self.flush(); self.kind = 'li'
        elif tag == 'blockquote':
            self.flush(); self.kind = 'quote'
        elif tag == 'br':
            self.cur.append('<br>')
        elif tag == 'a':
            href = a.get('href')
            if href:
                h = fix_link(href)
                ext = ' target="_blank" rel="noopener noreferrer"' if re.match(r'https?://', h) else ''
                self.cur.append(f'<a href="{html.escape(h)}"{ext}>'); self.open.append('a')
        elif tag in self.INLINE:
            t = self.INLINE[tag]; self.cur.append(f'<{t}>'); self.open.append(t)
        elif tag == 'img':
            src = resolve_img(a.get('src'))
            if src:
                self.flush()
                self.blocks.append({'t': 'img', 'src': src, 'alt': a.get('alt') or ''})
        elif tag == 'iframe':
            v = video_block(a.get('src'))
            if v:
                self.flush(); self.blocks.append(v)

    def handle_endtag(self, tag):
        if tag in self.BLOCK or tag in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'):
            if self.kind != 'li':
                self.flush(); self.kind = 'p'
        elif tag == 'li':
            self.flush(); self.kind = 'p'
        elif tag in ('ul', 'ol'):
            self.flush()
            if self.lst and self.lst['items']:
                self.blocks.append(self.lst)
            self.lst = None; self.kind = 'p'
        elif tag in self.INLINE:
            t = self.INLINE[tag] if tag != 'a' else 'a'
            if t in self.open:
                # close back to and including t
                while self.open:
                    x = self.open.pop(); self.cur.append(f'</{x}>')
                    if x == t:
                        break

    def handle_data(self, data):
        self.cur.append(html.escape(data, quote=False))

    def result(self):
        self.flush()
        if self.lst and self.lst['items']:
            self.blocks.append(self.lst)
        return self.blocks


def html_blocks(s: str) -> list[dict]:
    p = HtmlToBlocks()
    p.feed(s or '')
    return p.result()


def tree_blocks(tree: list[dict], drop_headings: set[str] = frozenset()) -> list[dict]:
    """Flatten an Elementor tree: per top-level section, text first, then photos."""
    out: list[dict] = []
    for sec in tree:
        texts: list[dict] = []
        imgs: list[dict] = []

        def walk(n):
            t = n.get('type')
            if t in ('section', 'column', 'container', 'inner-section'):
                for c in n.get('children', []):
                    walk(c)
            elif t == 'heading':
                txt = tidy(html.escape(html.unescape(n.get('text') or ''), quote=False))
                if txt and plain(txt).lower() not in drop_headings:
                    if n.get('tag') in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
                        texts.append({'t': 'h', 'level': 2 if n['tag'] in ('h1', 'h2') else 3, 'html': txt})
                    else:
                        texts.append({'t': 'p', 'html': txt})
            elif t in ('text-editor', 'text'):
                for b in html_blocks(n.get('html') or n.get('text') or ''):
                    (imgs if b['t'] == 'img' else texts).append(b)
            elif t == 'image':
                src = resolve_img(n.get('src'))
                if src:
                    imgs.append({'t': 'img', 'src': src, 'alt': n.get('alt') or ''})
            elif t in ('gallery', 'image-carousel', 'media-carousel'):
                for s in n.get('images') or []:
                    src = resolve_img(s if isinstance(s, str) else s.get('src'))
                    if src:
                        imgs.append({'t': 'img', 'src': src, 'alt': ''})
            elif t == 'video':
                v = video_block(n.get('url'))
                if v:
                    texts.append(v)
            elif t == 'html':
                texts.extend(b for b in html_blocks(n.get('html') or '') if b['t'] in ('video', 'p', 'h'))
            elif t == 'button':
                if n.get('link') and n.get('text'):
                    texts.append({'t': 'button', 'href': fix_link(n['link']), 'label': plain(n['text'])})
            elif t in ('image-box', 'icon-box'):
                if n.get('title'):
                    texts.append({'t': 'h', 'level': 3, 'html': html.escape(n['title'], quote=False)})
                if n.get('description'):
                    texts.append({'t': 'p', 'html': html.escape(n['description'], quote=False)})
            elif t == 'icon-list':
                items = [html.escape(i['text'], quote=False) for i in n.get('items') or [] if i.get('text')]
                if items:
                    texts.append({'t': 'list', 'ordered': False, 'items': items})
            elif t == 'testimonial-carousel':
                for s in n.get('slides') or []:
                    texts.append({'t': 'quote', 'html': html.escape(s.get('quote', ''), quote=False),
                                  'cite': ' — '.join(x for x in (s.get('name'), s.get('detail')) if x)})
            # spacer, divider, google_maps, forms, social-icons, posts…: layout only

        walk(sec)
        out.extend(texts)
        if imgs:
            out.append(imgs[0] if len(imgs) == 1 else {'t': 'gallery', 'images': imgs})
    return dedupe(out)


def dedupe(blocks: list[dict]) -> list[dict]:
    """Elementor sites often repeat a widget for desktop and mobile."""
    seen_txt: set[str] = set()
    seen_img: set[str] = set()
    out = []
    for b in blocks:
        if b['t'] in ('p', 'h', 'quote'):
            k = plain(b['html'])
            if k in seen_txt and len(k) > 20:
                continue
            seen_txt.add(k)
        if b['t'] == 'img':
            if b['src'] in seen_img:
                continue
            seen_img.add(b['src'])
        if b['t'] == 'gallery':
            b['images'] = [i for i in b['images'] if i['src'] not in seen_img]
            seen_img.update(i['src'] for i in b['images'])
            if not b['images']:
                continue
            if len(b['images']) == 1:
                b = b['images'][0]
        out.append(b)
    return out


# ── MDX → blocks ──────────────────────────────────────────────────────────

def attrs(s: str) -> dict[str, str]:
    return {k: html.unescape(v) for k, v in re.findall(r'(\w+)="([^"]*)"', s)}


def mdx_blocks(body: str) -> list[dict]:
    blocks: list[dict] = []
    lines = body.split('\n')
    para: list[str] = []

    def flush():
        if para:
            text = inline_md(' '.join(x.strip() for x in para))
            if plain(text):
                blocks.append({'t': 'p', 'html': text})
            para.clear()

    i = 0
    while i < len(lines):
        s = lines[i].strip()
        if not s:
            flush(); i += 1; continue
        comp = re.match(r'^<(Figure|Gallery|VideoEmbed)\b', s)
        if comp:
            flush()
            buf = s
            while not buf.rstrip().endswith('/>') and i + 1 < len(lines):
                i += 1; buf += ' ' + lines[i].strip()
            a = attrs(buf)
            if comp.group(1) == 'Figure':
                src = resolve_img(a.get('src'))
                if src:
                    blocks.append({'t': 'img', 'src': src, 'alt': a.get('alt', ''), **({'caption': a['caption']} if a.get('caption') else {})})
            elif comp.group(1) == 'Gallery':
                srcs = (a.get('srcs') or '').split('|')
                alts = (a.get('alts') or '').split('|')
                imgs = []
                for j, s2 in enumerate(srcs):
                    r = resolve_img(s2)
                    if r:
                        imgs.append({'t': 'img', 'src': r, 'alt': alts[j] if j < len(alts) else ''})
                if imgs:
                    blocks.append(imgs[0] if len(imgs) == 1 else {'t': 'gallery', 'images': imgs})
            else:
                v = video_block(a.get('src'))
                if v:
                    blocks.append(v)
            i += 1; continue
        h = re.match(r'^(#{1,6})\s+(.*)$', s)
        if h:
            flush()
            txt = inline_md(h.group(2).strip().strip('#').strip())
            if plain(txt):
                blocks.append({'t': 'h', 'level': 2 if len(h.group(1)) <= 2 else 3, 'html': txt})
            i += 1; continue
        if re.match(r'^([-*+]|\d+\.)\s+', s):
            flush()
            ordered = bool(re.match(r'^\d+\.', s))
            items = []
            while i < len(lines) and lines[i].strip():
                ln = lines[i].strip()
                if re.match(r'^([-*+]|\d+\.)\s+', ln):
                    items.append(re.sub(r'^([-*+]|\d+\.)\s+', '', ln))
                elif items:
                    items[-1] += ' ' + ln
                i += 1
            blocks.append({'t': 'list', 'ordered': ordered, 'items': [inline_md(x) for x in items]})
            continue
        if s.startswith('>'):
            flush()
            q = []
            while i < len(lines) and lines[i].strip().startswith('>'):
                q.append(lines[i].strip().lstrip('>').strip()); i += 1
            blocks.append({'t': 'quote', 'html': inline_md(' '.join(q))})
            continue
        para.append(s); i += 1
    flush()
    return blocks


# ── taxonomy ──────────────────────────────────────────────────────────────

TOPICS = {
    'summer-diaries': 'Summer Diaries',
    'meet-the-team': 'Meet the Team',
    'alumni-stories': 'Alumni Stories',
    'irish-culture': 'Irish Culture',
    'holidays': 'Holidays & Gift Ideas',
    'study-abroad-tips': 'Study Abroad Tips',
    'program-news': 'Program News',
}

# place slug -> (label, pattern)
PLACES = {
    'waterford': ('Waterford', r'waterford|newtown|tramore|dunmore|déise|deise'),
    'dublin': ('Dublin', r'dublin|croke park|guinness|king.?s hospital|howth|trinity college|kilmainham'),
    'killarney-kerry': ('Killarney & Kerry', r'killarney|kerry|muckross|torc|ring of kerry|kenmare|gap of dunloe'),
    'dingle': ('Dingle', r'dingle|slea head|slean|fungie|inch beach'),
    'galway': ('Galway', r'galway|eyre square|salthill|connemara|kylemore'),
    'aran-islands': ('Aran Islands', r'aran|inis m[oó]r|dun aengus|d[uú]n aonghasa'),
    'cliffs-of-moher': ('Cliffs of Moher & the Burren', r'moher|burren|doolin|bunratty|clare\b'),
    'cork-blarney': ('Cork & Blarney', r'\bcork\b|blarney|kinsale|cobh|fota'),
    'kilkenny': ('Kilkenny', r'kilkenny'),
    'cashel': ('Rock of Cashel', r'cashel|cahir'),
    'glendalough': ('Glendalough & Wicklow', r'glendalough|wicklow|powerscourt'),
    'northern-ireland': ('Northern Ireland', r'belfast|giant.?s causeway|derry|carrick-a-rede|northern ireland'),
}


def classify(slug: str, title: str, cats: list[str], text: str) -> tuple[list[str], int | None]:
    t = f'{slug} {title}'.lower()
    cl = [c.lower() for c in cats]
    topics: list[str] = []
    years = [int(m) for c in cats for m in re.findall(r'High School (\d{4})', c)]
    year = max(years) if years else None
    if re.search(r'/?(meet-|introducing-)', slug) or slug.startswith(('meet-', 'introducing-')):
        topics.append('meet-the-team')
    if re.search(r'helpful-advice|goes-to-ireland|tyler-krell-2|from-student-to-counselor|alumna|alumnus|summer-that-changed|enlightening|strangers-became|forever-grateful', t) \
            or 'guest bloggers' in cl or 'testimonials' in cl:
        topics.append('alumni-stories')
    if re.search(r'christmas|holiday|gift(?!-?(of-the-)?gab)|present|festive|limerick|noll|st-patrick|blessings|sleigh', t):
        topics.append('holidays')
    if re.search(r'top-10|excuses|fundrais|study-abroad', t):
        topics.append('study-abroad-tips')
    if re.search(r'application|agreement|covid|meet-and-greet|memorial|donation|reunion|livestream|olympic-hopeful|past-testimonials', t) \
            or any(c in cl for c in ('applications', 'donors', 'memorial funds', 'reunion')):
        topics.append('program-news')
    if 'ireland' in cl and not topics:
        topics.append('irish-culture')
    if year and not ({'meet-the-team', 'alumni-stories', 'program-news'} & set(topics)):
        topics.insert(0, 'summer-diaries')
    if not topics:
        topics.append('summer-diaries' if 'student blog' in cl else 'irish-culture')
    return list(dict.fromkeys(topics)), year


def places_for(title: str, text: str, topics: list[str]) -> list[str]:
    if not ({'summer-diaries', 'alumni-stories'} & set(topics)):
        return []
    hay = f'{title} {text}'.lower()
    found = []
    for slug, (_, pat) in PLACES.items():
        n_title = len(re.findall(pat, title.lower()))
        n_body = len(re.findall(pat, hay))
        if n_title or n_body >= 2:
            found.append((n_title * 5 + n_body, slug))
    found.sort(reverse=True)
    return [s for _, s in found[:4]]


# ── posts ─────────────────────────────────────────────────────────────────

def frontmatter(raw: str):
    m = re.match(r'^---\n([\s\S]*?)\n---\n?([\s\S]*)$', raw)
    if not m:
        return {}, raw
    fm = {}
    for line in m.group(1).split('\n'):
        k, _, v = line.partition(':')
        v = v.strip()
        if v.startswith('['):
            fm[k.strip()] = list(dict.fromkeys(json.loads(v)))
        elif v.startswith('"'):
            try:
                fm[k.strip()] = json.loads(v)
            except json.JSONDecodeError:
                fm[k.strip()] = v.strip('"')
        else:
            fm[k.strip()] = v
    return fm, m.group(2)


MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
          'September', 'October', 'November', 'December']


def excerpt_of(blocks: list[dict], n: int = 165) -> str:
    text = ' '.join(plain(b['html']) for b in blocks if b['t'] == 'p')
    text = re.sub(r'\s+', ' ', text).strip()
    if len(text) <= n:
        return text
    cut = text[:n].rsplit(' ', 1)[0].rstrip(',;:—-')
    return cut + '…'


# 2009-era posts whose forms were lost long before this migration (they are
# blank on the WordPress site too). Keep the URLs alive with a pointer.
_APPLY = {'t': 'button', 'href': '/apply/', 'label': 'Start your application'}
_CONTACT = {'t': 'button', 'href': '/contact/', 'label': 'Contact the ILE team'}
RETIRED = {
    'parents-application': [
        {'t': 'p', 'html': 'This printable parent application and approval form has been retired. Parents now review and approve their student’s application as part of our online application.'},
        _APPLY],
    'application-teacher': [
        {'t': 'p', 'html': 'Interested in teaching on the Irish Life Experience? This older application form has been retired — please get in touch and we will send you the current details for teaching positions.'},
        _CONTACT],
    'application-counselor': [
        {'t': 'p', 'html': 'Interested in joining the Irish Life Experience as a counselor or advisor? This older application form has been retired — please get in touch and we will send you the current details.'},
        _CONTACT],
    'transfer-of-participant-agreement': [
        {'t': 'p', 'html': 'Need to transfer a place on the program to another participant? Please contact our team directly and we will walk you through the current transfer process and paperwork.'},
        _CONTACT],
}


def import_posts():
    OUT_BLOG.mkdir(parents=True, exist_ok=True)
    tree_dir = OLD / 'src/content/blogpages'
    posts = []
    for f in sorted((OLD / 'src/content/blog').glob('*.mdx')):
        fm, body = frontmatter(f.read_text())
        slug = fm.get('slug') or f.stem
        tree_file = tree_dir / f'{slug}.json'
        if tree_file.exists():
            blocks = tree_blocks(json.loads(tree_file.read_text())['blocks'])
        else:
            blocks = mdx_blocks(body)
        title = html.unescape(fm.get('title') or slug).strip()
        # Elementor posts often repeat the title as their first heading.
        if blocks and blocks[0]['t'] == 'h' and plain(blocks[0]['html']).lower() == title.lower():
            blocks = blocks[1:]
        date = (fm.get('date') or '')[:10]
        y, mo, d = (int(x) for x in date.split('-')) if date else (2000, 1, 1)
        text = ' '.join(plain(b.get('html', '')) for b in blocks)
        topics, year = classify(slug, title, fm.get('categories') or [], text)
        cover = resolve_img(fm.get('featuredImage'))
        if not cover:
            first = next((b for b in blocks if b['t'] in ('img', 'gallery')), None)
            if first:
                cover = first['src'] if first['t'] == 'img' else first['images'][0]['src']
        words = len(text.split())
        post = {
            'slug': slug,
            'title': title,
            'isoDate': date,
            'date': f'{MONTHS[mo - 1]} {d}, {y}',
            'author': 'ILE Diary' if 'summer-diaries' in topics else 'The ILE Team',
            'excerpt': html.unescape(fm['excerpt']).strip() if fm.get('excerpt') else excerpt_of(blocks),
            'cover': cover,
            'topics': topics,
            'places': places_for(title, text, topics),
            'year': year or y,
            'readMinutes': max(1, -(-words // 200)),  # ceil, ~200 wpm
            'legacyCategories': fm.get('categories') or [],
            'blocks': blocks,
        }
        if not blocks:
            post['blocks'] = RETIRED.get(slug) or []
            post['excerpt'] = post['excerpt'] or excerpt_of(post['blocks'])
            if not post['blocks']:
                warnings.append(f'empty post: {slug}')
        posts.append(post)
    return posts


# ── standalone pages ──────────────────────────────────────────────────────

EMAIL_LINE = re.compile(r'e-?mail\s*[»:]|@[\w-]+\.(com|net|org|edu)', re.I)


def import_pages():
    OUT_PAGES.mkdir(parents=True, exist_ok=True)
    index = json.loads((OLD / 'src/content/pages/_index.json').read_text())
    ambassadors = [p for p in index if re.search(r'-ile-20\d\d', p['slug'])]
    pages = []
    for p in ambassadors + [x for x in index if x['slug'] in ('gallery', 'in-memoriam')]:
        doc = json.loads((OLD / f"src/content/pages/{p['slug']}.json").read_text())
        drop = {'our', 'ambassadors', 'gallery', 'in', 'memoriam', 'go back', plain(doc['title']).lower()}
        blocks = tree_blocks(doc['blocks'], drop_headings=drop)
        # Never republish students' personal contact details.
        blocks = [b for b in blocks
                  if not (b['t'] in ('p', 'h') and EMAIL_LINE.search(plain(b['html'])))
                  and b['t'] != 'button'
                  and not re.search(r'reach out to me|contact me|e-?mail me', plain(b.get('html', '')), re.I)]
        kind = 'ambassador' if p in ambassadors else p['slug']
        m = re.match(r'^(.*?)\s*[-–]\s*ILE (\d{4})$', html.unescape(doc['title']))
        page = {
            'slug': p['slug'],
            'kind': kind,
            'title': html.unescape(doc['title']),
            'name': m.group(1).strip() if m else None,
            'year': int(m.group(2)) if m else None,
            'blocks': blocks,
        }
        if kind == 'ambassador':
            img = next((b for b in blocks if b['t'] == 'img'), None)
            page['photo'] = img['src'] if img else None
            page['blocks'] = [b for b in blocks if b is not img]
            page['excerpt'] = excerpt_of(page['blocks'], 155)
        pages.append(page)
    return pages


def main():
    posts = import_posts()
    pages = import_pages()
    dims = process_images()

    def add_dims(blocks):
        for b in blocks:
            for img in ([b] if b['t'] == 'img' else b.get('images', []) if b['t'] == 'gallery' else []):
                w, h = dims.get(img['src'][len('/wp-images/'):], [1600, 1067])
                img['w'], img['h'] = w, h

    for p in posts:
        add_dims(p['blocks'])
        (OUT_BLOG / f"{p['slug']}.json").write_text(json.dumps(p, ensure_ascii=False, indent=1))
    index = [{k: v for k, v in p.items() if k not in ('blocks', 'legacyCategories')} for p in posts]
    index.sort(key=lambda p: p['isoDate'], reverse=True)
    (OUT_BLOG / '_index.json').write_text(json.dumps(index, ensure_ascii=False, indent=1))

    for p in pages:
        add_dims(p['blocks'])
        (OUT_PAGES / f"{p['slug']}.json").write_text(json.dumps(p, ensure_ascii=False, indent=1))

    print(f'posts: {len(posts)}  pages: {len(pages)}  images: {len(wanted)}')
    for w in sorted(set(warnings)):
        print('  !', w)


if __name__ == '__main__':
    main()
