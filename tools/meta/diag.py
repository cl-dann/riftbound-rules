"""Felderítés: a riftdecks.com szerkezete a meta deck gyűjtéshez (csak diagnosztika, nem ír adatot).

Udvarias: azonosítható User-Agent, robots.txt tisztelete, kérések között késleltetés, kevés oldal.
Kimenet: a letöltött oldalak a RAW könyvtárba, összefoglaló a naplóba.
"""
import os, re, sys, time, urllib.request, urllib.error, urllib.robotparser, json
from urllib.parse import urljoin

BASE = 'https://riftdecks.com'
UA = 'RiftboundHU-meta-diag/0.1 (+https://github.com/cl-dann/riftbound-rules)'
RAW = os.environ.get('META_RAW', '/tmp/meta-raw')
DELAY = 4
os.makedirs(RAW, exist_ok=True)
rp = urllib.robotparser.RobotFileParser()
n = 0
cache = {}


def fetch(path, force=False):
    global n
    url = urljoin(BASE, path)
    if url in cache:
        return cache[url]
    if not force and not rp.can_fetch(UA, url):
        print(f'### ROBOTS TILTJA: {url}')
        return None, None
    if n:
        time.sleep(DELAY)
    n += 1
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html,application/json;q=0.9,*/*;q=0.8'})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            body = r.read()
            st, hdr = r.status, dict(r.headers)
    except urllib.error.HTTPError as e:
        body, st, hdr = e.read(), e.code, dict(e.headers)
    except Exception as e:
        print(f'### HIBA {url}: {e!r}')
        return None, None
    txt = body.decode('utf-8', 'replace')
    name = re.sub(r'[^a-zA-Z0-9]+', '_', path.strip('/'))[:120] or 'root'
    with open(os.path.join(RAW, name + '.txt'), 'w') as f:
        f.write(f'URL {url}\nSTATUS {st}\n' + json.dumps(hdr, indent=1) + '\n\n' + txt)
    title = re.search(r'<title[^>]*>(.*?)</title>', txt, re.S)
    print(f'### {st} {url} {len(body)} bájt, cím: {title.group(1).strip()[:150] if title else "-"}')
    for k in ('server', 'cf-ray', 'cf-mitigated', 'content-type', 'x-powered-by'):
        if k in {h.lower() for h in hdr}:
            print('   ', k, '=', [v for h, v in hdr.items() if h.lower() == k][0])
    if 'challenge-platform' in txt or 'Just a moment' in txt[:3000]:
        print('### BOT-VÉDELEM (Cloudflare challenge) jelei')
    cache[url] = (st, txt)
    return st, txt


def links(txt):
    return sorted(set(re.findall(r'href="([^"#]+)"', txt)))


def summary(txt, label):
    ls = links(txt)
    print(f'--- {label}: {len(ls)} link')
    for x in ls[:400]:
        print('   L', x)
    for m in sorted(set(re.findall(r'(?:src|action|data-[a-z-]+)="([^"]*(?:api|json|export|ajax|download)[^"]*)"', txt, re.I)))[:50]:
        print('   API?', m)
    for m in sorted(set(re.findall(r'["\'](/api/[^"\']+|[^"\']*\.json[^"\']*)["\']', txt)))[:50]:
        print('   JSON?', m)
    if '__NEXT_DATA__' in txt:
        print('   NEXT_DATA jelen')


def main():
    st, robots = fetch('/robots.txt', force=True)
    print('=== robots.txt ===')
    print(robots)
    rp.parse((robots or '').splitlines())
    for p in ('/', '/riftbound-tournaments', '/legends?metagame_id=5&minimum_players=100&relevance=3&top_percent=16&hide_banned=0',
              '/terms', '/terms-of-service', '/tos', '/privacy', '/about', '/faq'):
        st, t = fetch(p)
        if t and st == 200:
            summary(t, p)
    st, t = fetch('/riftbound-tournaments')
    tour = None
    if t:
        cands = [x for x in links(t) if re.search(r'/riftbound-tournaments/.+-\d+$', x)]
        print('versenylinkek:', cands[:40])
        tour = cands[0] if cands else None
    tour = tour or '/riftbound-tournaments/convergence-iv-tournament-decks-18621'
    st, t = fetch(tour)
    deck = None
    if t:
        summary(t, tour)
        dl = [x for x in links(t) if re.search(r'/riftbound-decks?/', x) or '/decks/' in x]
        print('decklinkek:', dl[:40])
        deck = next((x for x in dl if re.search(r'\d', x)), None)
    fetch(tour.split('?')[0] + '/stats')
    if deck:
        st, t = fetch(deck)
        if t:
            summary(t, deck)
            for x in links(t):
                if re.search(r'export|download|text|txt|copy|json', x, re.I):
                    print('   EXPORT?', x)
    return 0


if __name__ == '__main__':
    sys.exit(main())
