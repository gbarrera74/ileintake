"""County → destination taxonomy for the blog, shared by import-legacy.py and
retag-places.py. Slugs must match lib/blog/taxonomy.ts (COUNTIES/DESTINATIONS).

Each destination: slug -> (county slug, regex, strict). A post gets a
destination when its title matches, or its body matches at least once for a
specific landmark, or at least twice for a city or region ('strict'), since
those names also turn up in passing ("back to Dublin", "the Waterford crew").
"""
from __future__ import annotations

import html
import re

DESTINATIONS: dict[str, tuple[str, str, bool]] = {
    # County Waterford
    'waterford-city': ('waterford', r'waterford(?! crystal)|newtown|viking triangle|reginald.?s tower|d[ée]ise', True),
    'waterford-crystal': ('waterford', r'waterford crystal|house of waterford', False),
    'tramore': ('waterford', r'tramore', False),
    'waterford-greenway': ('waterford', r'greenway|dungarvan|kilmacthomas', False),
    'dunmore-east': ('waterford', r'dunmore', False),
    # County Dublin
    'dublin-city': ('dublin', r'dublin|temple bar|grafton street|o.?connell street|st\.? stephen.?s green|ha.?penny', True),
    'croke-park': ('dublin', r'croke park|\bcroker\b', False),
    'guinness-storehouse': ('dublin', r'guinness|gravity bar|st\.? james.?s gate', False),
    'trinity-book-of-kells': ('dublin', r'trinity college|book of kells|long room', False),
    'kilmainham-gaol': ('dublin', r'kilmainham', False),
    'howth': ('dublin', r'howth', False),
    'epic-museum': ('dublin', r'epic (?:the irish )?(?:emigration )?museum|emigration museum|\bepic\b(?= ?(?:was|is|museum|exhibit))', False),
    'facebook-hq': ('dublin', r'facebook (?:international |european )?(?:headquarters|hq|offices?)', False),
    'kings-hospital': ('dublin', r'king.?s hospital|palmerstown|liffey valley', True),
    # County Kerry
    'killarney': ('kerry', r'killarney|ross castle|gleneagle', True),
    'muckross-house': ('kerry', r'muckross', False),
    'torc-waterfall': ('kerry', r'\btorc\b', False),
    'ring-of-kerry': ('kerry', r'ring of kerry|kenmare|lady.?s view|kissane|sneem|waterville', False),
    'gap-of-dunloe': ('kerry', r'gap of dunloe|dunloe', False),
    'dingle': ('kerry', r'dingle|slea head|\bslean?\b|fungie|inch beach|blasket', False),
    # County Galway
    'galway-city': ('galway', r'galway|eyre square|salthill|gort na coiribe|quay street', True),
    'aran-islands': ('galway', r'\baran\b|inis m[oó]r|inishmore|d[uú]n a(?:engus|onghasa)', False),
    'connemara': ('galway', r'connemara|dan o.?hara|twelve bens|clifden', False),
    'kylemore-abbey': ('galway', r'kylemore', False),
    # County Clare
    'cliffs-of-moher': ('clare', r'moher', False),
    'the-burren': ('clare', r'burren|aillwee|poulnabrone|birds of prey|dolmen', False),
    'bunratty': ('clare', r'bunratty', False),
    'doolin': ('clare', r'doolin', False),
    # County Cork
    'blarney-castle': ('cork', r'blarney', False),
    'kinsale': ('cork', r'kinsale|charles fort', False),
    'cobh': ('cork', r'\bcobh\b', False),
    'cork-city': ('cork', r'\bcork\b(?! county)|english market', True),
    # County Kilkenny
    'kilkenny': ('kilkenny', r'kilkenny', False),
    # County Tipperary
    'rock-of-cashel': ('tipperary', r'cashel', False),
    'cahir-castle': ('tipperary', r'\bcahir\b', False),
    # County Wicklow
    'glendalough': ('wicklow', r'glendalough', False),
    'wicklow-mountains': ('wicklow', r'wicklow|powerscourt', True),
    # County Meath
    'newgrange': ('meath', r'newgrange|br[uú] na b[oó]inne|hill of tara', False),
    # County Wexford
    'irish-national-heritage-park': ('wexford', r'heritage park|ferrycarrig', False),
    # County Sligo
    'sligo': ('sligo', r'sligo|drumcliff|benbulben', False),
    # County Antrim
    'giants-causeway': ('antrim', r'giant.?s causeway|\bcauseway\b', False),
    'carrick-a-rede': ('antrim', r'carrick.?a.?rede|rope bridge', False),
    'dunluce-castle': ('antrim', r'dunluce', False),
    'belfast': ('antrim', r'belfast|titanic', True),
    # County Derry
    'derry': ('derry', r'\bderry\b|londonderry|bogside', True),
}

# Topics whose posts are about a place. Staff intros, program news and tips
# mention towns only in passing, so they are left untagged.
PLACE_TOPICS = {'summer-diaries', 'alumni-stories', 'irish-culture'}


def destinations_for(title: str, text: str, topics: list[str], limit: int = 8) -> list[str]:
    if not (PLACE_TOPICS & set(topics)):
        return []
    t, hay = title.lower(), f'{title} {text}'.lower()
    found = []
    for slug, (_, pat, strict) in DESTINATIONS.items():
        n_title = len(re.findall(pat, t))
        n_body = len(re.findall(pat, hay))
        if n_title or n_body >= (2 if strict else 1):
            found.append((n_title * 5 + n_body, slug))
    found.sort(key=lambda x: (-x[0], x[1]))
    return [s for _, s in found[:limit]]


def counties_for(destinations: list[str]) -> list[str]:
    return list(dict.fromkeys(DESTINATIONS[d][0] for d in destinations))


def post_text(blocks: list[dict]) -> str:
    """Searchable text of a post: paragraphs, lists, and photo alts/captions."""
    def plain(s: str) -> str:
        return html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))
    out = []
    for b in blocks:
        if 'html' in b:
            out.append(plain(b['html']))
        elif b['t'] == 'list':
            out.extend(plain(x) for x in b['items'])
        for img in ([b] if b['t'] == 'img' else b.get('images', []) if b['t'] == 'gallery' else []):
            out.append(f"{img.get('alt', '')} {img.get('caption', '')}")
    return ' '.join(out)
