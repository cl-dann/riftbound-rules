"""Cardmarket árak a deck építőhöz.

A Cardmarket publikus product catalog és price guide letöltéseit használja
(downloads.s3.cardmarket.com). A Riftbound idGame értékét a singles katalógusból
ismeri fel ismert lapnevek alapján, mert hivatalosan nincs publikálva.
Kimenet: web/public/prices.json, EUR-ban, 1 és 7 napos átlag: 'cards' Cardmarket névenként a legolcsóbb termék
(normál ár, vagy ha a névnek nincs normál ára, foil ár 'f': 1 jelöléssel), 'pr' nyomatonként (kártyakód szerint, normál
és foil), 'ex' a nyomathoz nem párosítható termékek a lap kulcsával. Hiba esetén nem ír fájlt, az oldal ilyenkor
"ár nem elérhető" állapotot mutat.
"""
import json, re, sys, urllib.request, datetime, os
sys.path.insert(0, os.path.dirname(__file__))
import history  # noqa: E402

BASE = 'https://downloads.s3.cardmarket.com/productCatalog'
PROBE = ['annie stubborn', 'jinx loose cannon', 'darius trifarian', 'kai sa survivor']
KNOWN_GAME = 22
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'web', 'public', 'prices.json')

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'riftbound-rules price sync'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)

def pn(s):
    s = re.sub(r'\([^)]*\)', ' ', s.lower())
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

def find_game():
    forced = os.environ.get('CM_GAME')
    # A korábban felismert idGame (22) az első próba, így nem kell a többi játék teljes katalógusát letölteni.
    rng = [int(forced)] if forced else [KNOWN_GAME] + [g for g in range(1, 40) if g != KNOWN_GAME]
    for g in rng:
        try:
            p = get(f'{BASE}/productList/products_singles_{g}.json')
        except Exception:
            continue
        names = {pn(x.get('name', '')) for x in p.get('products', [])}
        hits = sum(any(n.startswith(k) for n in names) for k in PROBE)
        print('idGame', g, 'products', len(names), 'probe hits', hits)
        if hits >= 2:
            return g, p
    return None, None

RAW = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'data', 'cards.json')


def prow(r, pid):
    """Egy Cardmarket termék árai: normál és foil, 1 és 7 napos átlag."""
    return {'a1': r.get('avg1'), 'a7': r.get('avg7'), 'f1': r.get('avg1-foil'), 'f7': r.get('avg7-foil'), 'id': pid}


def numkey(code):
    """Nyomatok sorrendje egy szetten belül: előbb a csak számos kódok (001-298), utána a betűs előtagúak (sp1-005, r01,
    t01); azonos számon belül az alap, a betűs alt art (027a), majd a csillagos (303-star)."""
    m = re.match(r'^[a-z]+-(?:([a-z]+)(\d+)|(\d+))([a-z]*)(.*)$', code)
    if not m:
        return (9, code)
    pre = m.group(1) or ''
    num = int(m.group(2) or m.group(3))
    return (1 if pre else 0, num, len(m.group(4)) + (2 if m.group(5).count('-') > 1 else 0), code)


def audit(ours, byname, main, emap, pr, byid):
    """Diagnosztika (CM_DEBUG): eltérő darabszámú szettek és gyanús párosítások listája a naplóba."""
    inv = {}
    for e, s in emap.items():
        inv.setdefault(s, []).append(e)

    def pp(p):
        r = byid.get(p['idProduct']) or {}
        return f"{p['idProduct']}:e{p['idExpansion']}:n{r.get('avg7')}:f{r.get('avg7-foil')}"
    for k, plist in sorted(byname.items()):
        for s, e in main.items():
            mine = sorted([c for c in ours[k] if c['setCode'] == s], key=lambda c: numkey(c['cardCode']))
            if not mine:
                continue
            theirs = sorted([p for p in plist if p['idExpansion'] == e], key=lambda p: p['idProduct'])
            other = [p for p in plist if p['idExpansion'] in inv.get(s, []) and p['idExpansion'] != e]
            if len(mine) != len(theirs):
                print('AUD-COUNT', k, s, [c['cardCode'] + '/' + c['rarity'] for c in mine], [pp(p) for p in theirs], 'other', [pp(p) for p in other])
                continue
            vals = [(c, pr.get(c['cardCode'])) for c in mine]
            base = [v for c, v in vals if v and c['rarity'] != 'Showcase']
            for c, v in vals:
                if c['rarity'] == 'Showcase' and v and base:
                    b = base[0]
                    bn = b['a7'] or b['f7'] or 0
                    vn = v['a7'] or v['f7'] or 0
                    if vn and bn and vn < bn:
                        print('AUD-SUSPECT', k, c['cardCode'], 'showcase olcsobb mint alap', vn, bn)


def card_keys(card, own):
    """A lap Cardmarket nevei (normalizálva): a megjelenített név, a vesszős álnév (legend teljes neve), és Signature
    lapnál a vessző előtti rész, mert a Cardmarket a champion nevét elhagyja ("Bullet Time, Miss Fortune" -> "Bullet
    Time", "Tibbers, Annie" -> "Tibbers"), ha az nem egy másik lapunk neve. A zárójeles rész a pn()-ben kiesik, így
    a "Recruit (DE)", "(NX)", "(ZN)" és a "Recruit" ugyanaz a Cardmarket név."""
    keys = [pn(card['n'])] + [pn(a) for a in card.get('a', []) if ',' in a]
    if 'Signature' in (card.get('st') or []) and ',' in card['n']:
        short = pn(card['n'].split(',')[0])
        if short not in own:
            keys.append(short)
    return [k for k in dict.fromkeys(keys) if k]


def load_ours():
    """Normalizált Cardmarket név -> (a lap kulcsa, a nyomatok nyers adata). Az azonos Cardmarket nevű lapok nyomatai
    egy listába kerülnek (Recruit (DE), (NX), (ZN) és Recruit), a lap kulcsa az első ilyen lap megjelenített neve."""
    raw = {c['cardCode']: c for c in json.load(open(RAW, encoding='utf-8')) if c.get('cardType') != 'Token'}
    # A legendek nyers neve champion nélküli ("Rogue Assassin"), a Cardmarket viszont a teljes
    # nevet használja ("Akali, Rogue Assassin"). Ezért a generált kártyaadat megjelenített nevével
    # és álneveivel is kulcsolunk; a nyomatok listája ott a 'pr' mezőben van.
    gen = os.path.join(os.path.dirname(OUT), '..', 'src', 'generated', 'cards.json')
    cj = json.load(open(gen, encoding='utf-8'))
    cj = cj if isinstance(cj, list) else cj['cards']
    # A nyomatok ('pr') a lustán betöltött cards-detail.json-ban vannak, a cards.json-nal azonos sorrendben.
    det = os.path.join(os.path.dirname(gen), 'cards-detail.json')
    if os.path.exists(det):
        for card, d in zip(cj, json.load(open(det, encoding='utf-8'))):
            if not card.get('pr') and d.get('pr'):
                card['pr'] = d['pr']
    own = {pn(c['n']) for c in cj}
    ours, canon = {}, {}
    for card in cj:
        prs = [raw[x[0]] for x in (card.get('pr') or []) if x[0] in raw]
        if not prs:
            continue
        for key in card_keys(card, own):
            lst = ours.setdefault(key, [])
            lst.extend(c for c in prs if c not in lst)
            canon.setdefault(key, pn(card['n']))
    return ours, canon


def printings(prods, byid):
    """A Cardmarket termékek párosítása a saját nyomatainkkal.

    A Cardmarket adatban a nyomat típusa (alap, Showcase, overnumber) nem szerepel, csak a
    kiadás azonosítója. Ezért: 1) a Cardmarket kiadásokat szavazással a szettjeinkhez rendeljük
    (azonos nevű lapok alapján); 2) szetten belül a saját nyomatainkat gyűjtői szám szerint, a
    Cardmarket termékeket idProduct szerint rendezzük, és csak akkor párosítunk, ha legalább annyi
    termék van, ahány nyomat. Ami nem párosítható, az 'ex' alá kerül a lap kulcsával és a kiadás
    szettjével, típuscímke nélkül.
    """
    ours, canon = load_ours()
    votes = {}
    for p in prods['products']:
        cs = ours.get(pn(p.get('name', '')))
        if not cs:
            continue
        sets = {c['setCode'] for c in cs}
        if len(sets) == 1:
            v = votes.setdefault(p['idExpansion'], {})
            s = next(iter(sets))
            v[s] = v.get(s, 0) + 1
    emap = {}
    for e, v in votes.items():
        s, n = max(v.items(), key=lambda x: x[1])
        if n >= 3 and n >= 0.8 * sum(v.values()):
            emap[e] = s
    # szettenként a fő kiadás: amelyikben a legtöbb termék van
    cnt = {}
    for p in prods['products']:
        cnt[p['idExpansion']] = cnt.get(p['idExpansion'], 0) + 1
    main = {}
    for e, s in emap.items():
        if s not in main or cnt[e] > cnt[main[s]]:
            main[s] = e
    pr, ex = {}, {}
    byname = {}
    for p in prods['products']:
        k = pn(p.get('name', ''))
        if k in ours:
            byname.setdefault(k, []).append(p)
    for k, plist in byname.items():
        used = set()
        for s, e in main.items():
            mine = sorted([c for c in ours[k] if c['setCode'] == s], key=lambda c: numkey(c['cardCode']))
            theirs = sorted([p for p in plist if p['idExpansion'] == e], key=lambda p: p['idProduct'])
            # Ha a Cardmarketen több termék van (pl. a mi adatunkból hiányzó csillagos vagy
            # később felvett változat), az első N termék a mi N nyomatunk, a többlet az 'ex' alá kerül.
            if mine and len(theirs) >= len(mine):
                for c, p in zip(mine, theirs):
                    r = byid.get(p['idProduct'])
                    if r:
                        pr[c['cardCode']] = prow(r, p['idProduct'])
                    used.add(p['idProduct'])
        for p in plist:
            if p['idProduct'] in used:
                continue
            r = byid.get(p['idProduct'])
            if not r or not any(r.get(x) for x in ('avg1', 'avg7', 'avg1-foil', 'avg7-foil')):
                continue
            row = prow(r, p['idProduct'])
            row['s'] = emap.get(p['idExpansion'])
            ex.setdefault(canon[k], []).append(row)
    if os.environ.get('CM_DEBUG'):
        audit(ours, byname, main, emap, pr, byid)
    return pr, ex, {str(e): s for e, s in emap.items()}


def cheapest(prods, byid):
    """Cardmarket névenként a legolcsóbb termék 1 és 7 napos átlaga. A normál ár az elsődleges; ha a névnek egyik
    termékén sincs normál ár (csak foilban kapható, például a Radiance ritkább lapjai), a legolcsóbb foil ár, 'f': 1
    jelöléssel."""
    out, foil = {}, {}
    for p in prods['products']:
        k = pn(p.get('name', ''))
        r = byid.get(p['idProduct'])
        if not k or not r:
            continue
        for dst, a1, a7, extra in ((out, r.get('avg1'), r.get('avg7'), {}), (foil, r.get('avg1-foil'), r.get('avg7-foil'), {'f': 1})):
            if not a7 and not a1:
                continue
            cur = dst.get(k)
            if cur is None or (a7 or a1) < (cur['a7'] or cur['a1']):
                dst[k] = {'a1': a1, 'a7': a7, 'id': p['idProduct'], **extra}
    for k, v in foil.items():
        out.setdefault(k, v)
    return out


def main():
    g, prods = find_game()
    if not g:
        print('Riftbound idGame nem található, prices.json nem készül'); return 0
    pg = get(f'{BASE}/priceGuide/price_guide_{g}.json')
    raw_dir = os.environ.get('CM_RAW')
    if raw_dir:
        os.makedirs(raw_dir, exist_ok=True)
        json.dump(prods, open(os.path.join(raw_dir, f'products_singles_{g}.json'), 'w'))
        json.dump(pg, open(os.path.join(raw_dir, f'price_guide_{g}.json'), 'w'))
    if os.environ.get('CM_DEBUG'):
        print('PRODKEYS', sorted(prods['products'][0].keys()), 'TOP', sorted(k for k in prods if k != 'products'))
        print('PGKEYS', sorted(pg['priceGuides'][0].keys()))
        exps = {}
        for p in prods['products']:
            exps[p.get('idExpansion')] = exps.get(p.get('idExpansion'), 0) + 1
        print('EXPANSIONS', exps)
    byid = {x['idProduct']: x for x in pg.get('priceGuides', [])}
    out = cheapest(prods, byid)
    pr, ex, emap = printings(prods, byid)
    doc = {'updated': pg.get('createdAt') or datetime.datetime.now(datetime.timezone.utc).isoformat(), 'game': g, 'cards': out, 'pr': pr, 'ex': ex}
    print('printings', len(pr), 'extra names', len(ex), 'extra rows', sum(len(v) for v in ex.values()), 'expansion map', emap)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(doc, open(OUT, 'w'), separators=(',', ':'))
    hist = history.update(doc)
    print('history', len(hist['d']), 'nap,', len(hist['s']), 'nyomat')
    print('prices', len(out))
    try:
        ours, canon = load_ours()
        names = set(canon.values())
        priced = {canon[k] for k in ours if k in out}
        print('matched', len(priced), 'of', len(names))
        print('MISSING', ' | '.join(sorted(names - priced)))
        print('CMONLY', ' | '.join(sorted(k for k in out if k not in ours)))
    except Exception as e:
        print('match check skipped', e)
    return 0

if __name__ == '__main__':
    sys.exit(main())
