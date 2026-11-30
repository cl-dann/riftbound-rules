"""Árletöltő (tools/prices/fetch.py) egy kicsi, mentett Cardmarket mintán (src/tests/fixtures/cardmarket).

A minta a Cardmarket product catalog és price guide letöltés formátumát követi (products, priceGuides, createdAt).
Az idProduct és az ár értékek a commitolt web/public/prices.json-ból valók (2026-11-22), az idExpansion
mintaérték. A kártyaadat 7 valós lap: a generált cards.json-ban nincs 'pr', a nyomatok a cards-detail.json-ban
vannak (PR #10), ezért a párosítás csak akkor ad nyomatot, ha a szkript a detail fájlt olvassa.
"""
import json
import os
import shutil
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'tools', 'prices'))
import fetch as F  # noqa: E402

FIX = os.path.join(os.path.dirname(__file__), 'fixtures', 'cardmarket')
# Valós részlet a teljes Cardmarket letöltésből (product catalog 2026-11-30, price guide 2026-11-29, a prices.yml diagnosztikai
# futásának nyers adatából), a generált kártyaadat 16 lapjával. Az idProduct, idExpansion, dateAdded és az árak a Cardmarket
# értékei; a párosítás eredménye ezen a részleten azonos a teljes adaton kapottal.
FIX2 = os.path.join(os.path.dirname(__file__), 'fixtures', 'cardmarket-2026-11-30')


def load(name, fix=FIX):
    with open(os.path.join(fix, name), encoding='utf-8') as f:
        return json.load(f)


def setup(tmp_path, monkeypatch, detail=True, fix=FIX):
    gen = tmp_path / 'src' / 'generated'
    gen.mkdir(parents=True)
    (tmp_path / 'public').mkdir()
    shutil.copy(os.path.join(fix, 'cards.json'), gen / 'cards.json')
    if detail:
        shutil.copy(os.path.join(fix, 'cards-detail.json'), gen / 'cards-detail.json')
    monkeypatch.setattr(F, 'RAW', os.path.join(fix, 'raw_cards.json'))
    monkeypatch.setattr(F, 'OUT', str(tmp_path / 'public' / 'prices.json'))


def byid(fix=FIX):
    return {x['idProduct']: x for x in load('price_guide_22.json', fix)['priceGuides']}


def test_mintaadat_valos_lapok():
    names = {c['n'] for c in load('cards.json')}
    assert 'Darius, Trifarian' in names and 'Akali, Rogue Assassin' in names
    assert all('pr' not in c for c in load('cards.json'))
    assert all(d['pr'] for d in load('cards-detail.json'))


def test_nyomatok_a_detail_fajlbol(tmp_path, monkeypatch):
    setup(tmp_path, monkeypatch)
    pr, ex, emap = F.printings(load('products_singles_22.json'), byid())
    # kiadás -> szett szavazással (legalább 3 egyszettes lap, 80%)
    assert emap == {'5900': 'ogn', '6301': 'ven'}
    # szetten belül gyűjtői szám szerint (alap, betűs alt art, csillagos), a Cardmarket idProduct szerint
    assert pr['ogn-027-298']['id'] == 847142 and pr['ogn-027a-298']['id'] == 847143
    assert [pr[c]['id'] for c in ('ogn-251-298', 'ogn-301-298', 'ogn-301-star-298')] == [847451, 847503, 847504]
    # legend: a nyers név champion nélküli ("Rogue Assassin"), a párosítás a megjelenített teljes névvel megy
    assert [pr[c]['id'] for c in ('ven-139-166', 'ven-189-166', 'ven-189-star-166')] == [898093, 898141, 898161]
    assert pr['ven-189-star-166'] == {'a1': 2299, 'a7': 459.86, 'f1': 1350, 'f7': 2093.22, 'id': 898161}
    assert len(pr) == 12
    # a többlet termék (a mi adatunkban nincs ilyen nyomat) az 'ex' alá kerül, a szettjével
    assert ex == {'jinx loose cannon': [{'a1': None, 'a7': None, 'f1': 1500, 'f7': 1054.75, 'id': 871239, 's': 'ogn'}]}


def test_detail_nelkul_nincs_nyomat(tmp_path, monkeypatch):
    setup(tmp_path, monkeypatch, detail=False)
    pr, ex, _ = F.printings(load('products_singles_22.json'), byid())
    assert pr == {} and ex == {}


def test_main_teljes_futas(tmp_path, monkeypatch):
    setup(tmp_path, monkeypatch)
    prods, pg = load('products_singles_22.json'), load('price_guide_22.json')

    def get(url):
        if url.endswith('/productList/products_singles_22.json'):
            return prods
        if url.endswith('/priceGuide/price_guide_22.json'):
            return pg
        raise OSError('nincs ilyen minta: ' + url)

    hist = {}
    monkeypatch.setattr(F, 'get', get)
    monkeypatch.setattr(F.history, 'update', lambda doc: hist.setdefault('doc', doc) and {'d': [1], 's': {}})
    monkeypatch.setenv('CM_GAME', '22')
    assert F.main() == 0
    doc = json.load(open(F.OUT))
    assert doc['game'] == 22 and doc['updated'] == '2026-11-22T02:44:20+0100'
    # névenként a legolcsóbb nyomat (7 napos átlag), ár nélküli és ismeretlen termék nélkül
    assert doc['cards']['darius trifarian'] == {'a1': 0.89, 'a7': 1.5, 'id': 847142}
    assert doc['cards']['akali rogue assassin']['id'] == 898093
    assert 'fury rune' not in doc['cards']
    assert len(doc['pr']) == 12
    assert hist['doc']['pr'] == doc['pr']


def valos(tmp_path, monkeypatch):
    setup(tmp_path, monkeypatch, fix=FIX2)
    prods = load('products_singles_22.json', FIX2)
    return prods, byid(FIX2), F.printings(prods, byid(FIX2))


def test_valos_kiadasok(tmp_path, monkeypatch):
    _, _, (pr, ex, emap) = valos(tmp_path, monkeypatch)
    # A fő kiadások (legtöbb termék) és a mellékkiadás (6921: Radiance mellett), szavazással.
    assert emap == {'6286': 'ogn', '6289': 'ogs', '6587': 'ven', '6659': 'rad', '6921': 'rad'}
    assert len(pr) == 30


def test_signature_nev_a_champion_nelkul(tmp_path, monkeypatch):
    # A Cardmarket a Signature lap nevéből a championt elhagyja: "Bullet Time", "Tibbers" (unit is).
    prods, bid, (pr, ex, _) = valos(tmp_path, monkeypatch)
    assert pr['ogn-268-298']['id'] == 847468 and pr['ogs-018-024']['id'] == 847540
    # a promó változat a lap kulcsával kerül az 'ex' alá (a frontend a lap nevével keresi)
    assert [r['id'] for r in ex['tibbers annie']] == [874130]
    out = F.cheapest(prods, bid)
    assert out['tibbers']['id'] == 847540 and out['bullet time']['id'] == 847468


def test_azonos_cardmarket_nev_tobb_lapon(tmp_path, monkeypatch):
    # Recruit (DE), (NX), (ZN) és Recruit: a Cardmarketen mind "Recruit"; az Origins három nyomata gyűjtői szám szerint.
    _, _, (pr, ex, _) = valos(tmp_path, monkeypatch)
    assert [pr[c]['id'] for c in ('ogn-271-298', 'ogn-272-298', 'ogn-273-298', 'ven-t04')] == [847471, 847472, 847473, 898151]
    assert [r['id'] for r in ex['recruit']] == [867775, 917617]


def test_tobblet_termek_a_fo_kiadasban(tmp_path, monkeypatch):
    # A fő kiadásban több termék van, mint nyomat (a mi adatunkból hiányzó, később felvett változat): az első N párosul.
    _, _, (pr, ex, _) = valos(tmp_path, monkeypatch)
    assert [pr[c]['id'] for c in ('rad-139-167', 'rad-168-167')] == [917341, 917369]
    assert [r['id'] for r in ex['ekko boy who shattered time']] == [917486]
    assert [pr[c]['id'] for c in ('rad-086-167', 'rad-086a-167', 'rad-178-167')] == [917288, 917289, 917377]
    assert [pr[c]['id'] for c in ('ogn-255-298', 'ogn-303-298', 'ogn-303-star-298')] == [847455, 847507, 847508]
    # Vendetta rune: a második (alternatív) rune termék a mi adatunkban nem szerepel
    assert pr['ven-r01']['id'] == 898154 and 898178 in [r['id'] for r in ex['fury rune']]
    # különleges sorozat (sp) a számozott nyomat után; ár nélküli termék nem kerül az 'ex' alá
    assert pr['rad-sp1-005']['id'] == 917459 and 'ahri confident' not in ex


def test_csak_foil_lap_ara(tmp_path, monkeypatch):
    prods, bid, _ = valos(tmp_path, monkeypatch)
    out = F.cheapest(prods, bid)
    # Radiance: a ritkább lapoknak csak foil ára van; névenként a legolcsóbb foil, f jelöléssel
    assert out['ahri confident'] == {'a1': 0.1, 'a7': 0.15, 'id': 917243, 'f': 1}
    # ha van normál ár, az marad (f nélkül), akkor is, ha egy foil olcsóbb
    assert out['recruit'] == {'a1': 0.04, 'a7': 0.05, 'id': 847471}
    assert all('f' not in v for k, v in out.items() if k in ('jinx loose cannon', 'fury rune', 'akali rogue assassin'))
