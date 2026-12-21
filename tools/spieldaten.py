#!/usr/bin/env python3
"""Spieldaten aus dem Spielclient lesen und js/catalog.js neu schreiben.

Seit Spielversion 0.7 liegen alle Inhaltsdateien des Spiels (Waren, Händler, Rezepte, Systeme, Tore …) als YAML in der
Programmdatei data_SpaceGameClient_windows_x86_64/SpaceGameClient.dll. Dieses Skript zieht sie heraus und rechnet daraus
die Tabellen, die der Rechner braucht (Grundpreise, Volumen, Normal-/Höchstbestand, Aufschläge je System, Sprünge,
Werft- und Gürtelwerte, Waren ohne Verkauf).

  python3 tools/spieldaten.py <Pfad zu SpaceGameClient.dll> [Version]     # schreibt js/catalog.js

Nur Python 3 und PyYAML (pip install pyyaml). Die DLL wird nur gelesen.
"""
import fnmatch, json, math, os, re, struct, sys
from collections import deque
import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Systeme des Spiels → Stations-Id und Name im Rechner (Reihenfolge = Reihenfolge im Rechner)
SYSTEMS = [('system_1', 'tau', 'tau Ceti'), ('system_1b', 'alp', 'Alpha Centauri'), ('system_2', 'eri40', '40 Eridani B'),
           ('system_4a', 'sir', 'Sirius'), ('system_3', 'pro', 'Procyon'), ('system_4b', 'aus', 'Austrini'),
           ('system_4c', 'wolf', 'Wolf 359'), ('system_4', 'epseri', 'epsilon Eridani'), ('system_5', 'luy', 'Luytens Stern')]
SID = {s: i for s, i, _ in SYSTEMS}
# Verpackte Schiffe: Masse im Spiel abgelesen (Eigenschaften → Details, Alex 20.12.2026); Volumen steht in den Daten
HULL_MASS = {'hull_miner': 1_050_000, 'hull_hauler': 3_000_000}
# Namen, die der Rechner seit jeher anders schreibt als das Spiel
# Schiffe heißen im Rechner wie in den Patchnotes (ohne Hersteller)
HULL_NAME = {'hull_rts56': 'Tyr', 'hull_sr6': 'Maulwurf', 'hull_rts42': 'Argonaut'}
ALIAS = {'Großes Schrottteil': 'Große Schrottteile', 'Helium-3-Eis': 'Helium-3-Erz', 'Kohlenstoff-Chondrit': 'Kohlenstoff-Erz'}
ORE_ITEM = {'Silikatgestein': 'ore_silicate', 'Eisen-Nickel-Erz': 'ore_iron_nickel', 'Kohlenstoff-Chondrit': 'ore_carbonaceous',
            'Kometeneis': 'ore_comet_ice', 'Helium-3-Eis': 'ore_helium3_ice'}


def blobs(dll):
    """Alle eingebetteten Textdateien der DLL (Länge als int32 davor, UTF-8)."""
    d = open(dll, 'rb').read()
    out, seen = [], set()
    for m in re.finditer(rb'(?:[\x09\x0a\x0d\x20-\x7e]|[\xc2-\xf4][\x80-\xbf]+){200,}', d):
        s = m.start()
        for back in range(4):
            ss = s - back
            n = struct.unpack('<I', d[ss - 4:ss])[0]
            if 0 < n < 5_000_000 and ss + n <= len(d) and n >= m.end() - ss - 8:
                if ss not in seen:
                    seen.add(ss); out.append(d[ss:ss + n].decode('utf-8', 'replace'))
                break
    return out


def load(dll):
    docs = []
    for t in blobs(dll):
        if t.startswith(('msgid', 'WHAT', 'WAS IST')): continue
        try:
            y = yaml.safe_load(t)
        except Exception:
            continue
        if isinstance(y, dict): docs.append(y)
    G = {'names': {}, 'items': {}, 'traders': [], 'recipes': [], 'modules': [], 'hulls': {}, 'systems': {}, 'locs': {}}
    for d in docs:
        if 'names' in d and isinstance(d['names'], dict): G['n'] = d['names']
        if 'items' in d:
            if all('group' in it for it in d['items'][:3]):
                for it in d['items']: G['names'][it['id']] = it.get('name')
            else:
                for it in d['items']: G['items'][it['id']] = it
        if 'traders' in d: G['traders'] += d['traders']
        if 'recipes' in d: G['recipes'] += d['recipes'] or []
        if 'modules' in d: G['modules'] += d['modules']
        if str(d.get('id', '')).startswith('hull_'): G['hulls'][d['id']] = d
        if str(d.get('id', '')).startswith('system_') and d.get('type') == 'system': G['systems'][d['id']] = d
        if 'placement' in d or 'dynamic_belt' in d: G['locs'][d['id']] = d
        if 'origins' in d: G['origins'] = d
        if 'core_goods' in d: G['core'] = d['core_goods']
        if 'connections' in d and 'systems' in d: G['world'] = d
        if 'containers' in d: G['containers'] = d['containers']
        if 'fees_share_of_spread' in d: G['orders'] = d
    return G


def main(dll, ver):
    G = load(dll)
    NM = G['n']

    def res(s, depth=0):
        return re.sub(r'\{n:([a-z0-9_]+)\}', lambda m: res(str(NM.get(m.group(1), m.group(0))), depth + 1) if depth < 5 else m.group(0), str(s))

    def nm(i):
        if i in HULL_NAME: return HULL_NAME[i]
        n = res(G['names'].get(i) or (G['hulls'].get(i) or {}).get('name') or i)
        return ALIAS.get(n, n)

    T = {t['id']: t for t in G['traders']}
    K = T['trader_kessler']
    goods = {}
    for x in K['goods']:
        bp = x.get('base_price')
        if bp is None and x['item'] in G['hulls']: bp = G['hulls'][x['item']].get('price')
        goods[x['item']] = dict(x, base_price=bp)
    core = {c['item']: c['depth'] for c in G.get('core', [])}
    O = G['origins']; per, perO, twins = O['markup_per_jump'], O['origin_goods_markup_per_jump'], O.get('twins', {})
    orig = {o['item']: o for o in O['origins']}

    # Sprünge zwischen den Systemen (Breitensuche über die Tore)
    adj = {s: set() for s, _, _ in SYSTEMS}
    for c in G['world']['connections']:
        a, b = c['systems']
        if a in adj and b in adj: adj[a].add(b); adj[b].add(a)
    def dist(a):
        d, q = {a: 0}, deque([a])
        while q:
            u = q.popleft()
            for v in adj[u]:
                if v not in d: d[v] = d[u] + 1; q.append(v)
        return d
    D = {s: dist(s) for s in adj}

    # Volumen
    vol = {}
    for i, x in G['items'].items():
        if 'volume' in x: vol[nm(i)] = x['volume']
    for m in G['modules']:
        if 'volume' in m and not m['id'].startswith('npc'): vol[nm(m['id'])] = m['volume']
    for c in G.get('containers', []):
        if 'volume' in c: vol[nm(c['id'])] = c['volume']
    for h, x in G['hulls'].items():
        if x.get('packaged_volume') and h in goods: vol[nm(h)] = x['packaged_volume']

    # Masse je Einheit (kg); verpackte Schiffe stehen nicht in den Inhaltsdateien, nur im Spiel (Eigenschaften → Details)
    mass = {}
    for i, x in G['items'].items():
        if x.get('mass') is not None: mass[nm(i)] = x['mass']
    for m in G['modules']:
        if m.get('mass') is not None and not m['id'].startswith('npc'): mass[nm(m['id'])] = m['mass']
    for c in G.get('containers', []):
        if c.get('mass') is not None: mass[nm(c['id'])] = c['mass']
    for h, kg in HULL_MASS.items():
        if h in G['hulls']: mass[nm(h)] = kg

    # Grundpreise, Bestände (Markt von tau Ceti), Aufschläge, Waren ohne Verkauf
    ref, stock, scale, markup = {}, {}, [], {}
    for i, x in goods.items():
        n = nm(i)
        if x['base_price'] is not None: ref[n] = round(x['base_price'], 1)
        t, mx = x.get('target_stock'), x.get('max_stock')
        dep = core.get(i, 1)
        o = orig.get(i, {})
        ov = (o.get('markets') or {}).get('system_1') or {}
        if ov.get('target_stock'): t = ov['target_stock']; mx = ov.get('max_stock', max(mx or 0, t * 5)); dep = 1
        elif o.get('origin_good') and o.get('target_stock'): t = o['target_stock']
        if t: stock[n] = [t * dep, (mx or t) * dep]
        trade = i.startswith(('hull_', 'mod_', 'cont_')) or o.get('origin_good') or bool(ov) or i in ('fuel_jump_tank', 'xmas_star', 'trade_cargo_data')
        if not trade: scale.append(n)
        if i.startswith('hull_') or not o: continue
        f = {}
        for s, sid, _ in SYSTEMS:
            ss = twins.get(s, s)
            src = [twins.get(z, z) for z in o['systems']]
            if s in o['systems'] or ss in src: continue
            mo = (o.get('markets') or {}).get(s) or (o.get('markets') or {}).get(ss)
            if mo and 'markup' in mo: k = 1 + mo['markup']
            else:
                j = min(D[ss].get(z, 99) for z in src)
                if j >= 99: continue
                k = (1 + (perO if o.get('origin_good') else per)) ** j
            if abs(k - 1) > 1e-9: f[sid] = round(k, 4)
        if f: markup[n] = f
    # Eigene Lager je Station (Ziel, Höchst, Start) für Waren mit eigenem Markt dort (origins.markets) und für Herkunftswaren
    # (im Herkunftssystem das Ziellager der Herkunft, anderswo Kesslers Werte, z. B. Stilles Auge in tau Ceti 3 statt 10).
    # Diese Lager wachsen nicht mit den Piloten.
    mstock, mcons = {}, {}
    for i, o in orig.items():
        x = goods.get(i)
        if not x or i.startswith('hull_') or not x.get('target_stock'): continue
        src = [twins.get(z, z) for z in o['systems']]
        for s, sid, _ in SYSTEMS:
            ss = twins.get(s, s)
            mo = (o.get('markets') or {}).get(s) or (o.get('markets') or {}).get(ss) or {}
            if mo.get('target_stock'):
                t = mo['target_stock']; e = [t, mo.get('max_stock', max(x.get('max_stock') or 0, t * 5)), mo.get('start_stock', t)]
            elif o.get('origin_good'):
                if s in o['systems'] or ss in src:
                    t = o.get('target_stock') or x['target_stock']; e = [t, max(x.get('max_stock') or t, t), t]
                else:
                    e = [x['target_stock'], x.get('max_stock') or x['target_stock'], x.get('start_stock', x['target_stock'])]
            else:
                # ohne eigenen Markt: Kesslers Liste, als Massenware mit der Pilotenzahl wachsend (4. Wert 1), z. B. Helium-3 in Procyon
                d = core.get(i, 1)
                e = [x['target_stock'] * d, (x.get('max_stock') or x['target_stock']) * d, x.get('start_stock', x['target_stock']) * d, 1]
            mstock.setdefault(nm(i), {})[sid] = e
            # Eigener Verbrauch über dem Ziel (Stück je Tag): Handelsmärkte erholen sich damit statt mit der Halbwertszeit
            if mo.get('consumption_per_day'):
                mcons.setdefault(nm(i), {})[sid] = [mo['consumption_per_day'], mo.get('players_per_supplier') or 0]
    OR = G.get('orders') or {}
    orders = {'fee': round(OR.get('fees_share_of_spread', 0.1) * K['spread'], 6), 'place': round(OR.get('placement_share', 1 / 3), 6),
              'minFee': OR.get('min_placement_fee', 10), 'hours': OR.get('duration_hours', 168), 'maxOpen': OR.get('max_open_per_pilot', 20)}
    nobuy = {}
    sysinfo = {}
    for s, sid, sname in SYSTEMS:
        sy = G['systems'][s]
        st = next(t for t in G['traders'] if t.get('location') == sy.get('main_station')) if s != 'system_1' else K
        pats = st.get('not_sold', [])
        nb = sorted({nm(i) for i in goods if any(fnmatch.fnmatchcase(i, p) for p in pats)})
        nobuy[sid] = nb
        loc = sy.get('main_station', '')
        yard = next((t for t in G['traders'] if t['id'].startswith('trader_shipyard') and t.get('stock_from') in (st['id'],)), None) \
            or next((t for t in G['traders'] if t['id'] == 'trader_shipyard'), None)
        suf = '' if s == 'system_1' else '_s' + s.split('_')[1]
        belts = []
        for lid, l in sorted(G['locs'].items()):
            b = l.get('dynamic_belt')
            if not b: continue
            lsuf = re.search(r'_(s\d[a-c]?|2)$', lid)
            lsys = 'system_1' if not lsuf else 'system_' + lsuf.group(1).lstrip('s')
            if lsys != s: continue
            ore = re.search(r'\bore:\s*([^\n#]+)', yaml.safe_dump(l, allow_unicode=True))
            ore = ore.group(1).strip().strip("'\"") if ore else None
            belts.append({'name': res(l.get('name', lid)), 'ore': ALIAS.get(ore, ore), 'min': b.get('min_distance_au'), 'max': b.get('max_distance_au'),
                          'grows': b.get('grows', True) is not False})
        sysinfo[sid] = {'name': sname,
                        'warpRep': yard.get('repair_cost_per_percent') if yard else None,
                        'hullRep': yard.get('hull_repair_cost_per_point') if yard else None,
                        'jumpRep': {'Schaltkreise': yard.get('jump_repair_circuits_per_percent', 0.5), 'Aluminium': yard.get('jump_repair_aluminium_per_percent', 1)} if yard else None,
                        'pvp': bool(sy.get('pvp')), 'start': bool(sy.get('starter_system')), 'solar': sy.get('solar_falloff', 0.45), 'belts': belts}
    jumps = {sid: {SID[t]: D[s][t] for t in D[s] if t in SID} for s, sid, _ in SYSTEMS}
    dbp = K.get('depth_by_players', {})
    market = {'spread': K['spread'], 'elasticity': K['elasticity'], 'minF': K['min_factor'], 'maxF': K['max_factor'],
              'depthRef': dbp.get('reference_players', 5), 'depthExp': dbp.get('exponent', 1), 'depthMin': dbp.get('min_factor', 1),
              'depthMax': dbp.get('max_factor', 1), 'halfLife': K.get('recovery_half_life_minutes')}
    J = lambda v: json.dumps(v, ensure_ascii=False, sort_keys=True, separators=(', ', ': '))
    sol = sorted({v['solar'] for v in sysinfo.values()})
    out = f'''/* ERZEUGT von tools/spieldaten.py aus dem Spielclient (SpaceGameClient.dll, Spielversion {ver}) – nicht von Hand ändern,
   sondern das Skript mit der neuen DLL laufen lassen. Werte direkt aus den Inhaltsdateien des Spiels. */
"use strict";
const GAME_VER = {J(ver)};
/* Marktwerte (gelten für jeden Stationsmarkt): Preis = Grundpreis × ((Ziel + 3) ÷ (Bestand + 3))^elasticity, begrenzt auf
   [minF, maxF]; Kauf +spread/2, Verkauf −spread/2. Ziel- und Höchstlager der Massenware wachsen mit den Piloten im System:
   × clamp((Piloten der letzten 24 h, mindestens depthRef ÷ depthRef)^depthExp, depthMin, depthMax). Erholung: Hälfte in halfLife Minuten. */
const MARKET = {J(market)};
/* Grundpreis je Ware (beim Zielbestand, ohne Aufschlag) */
const CAT_REF = {J(ref)};
/* Volumen je Einheit (m³) */
const CAT_VOL = {J(vol)};
/* Masse je Einheit (kg); verpackte Schiffe, soweit im Spiel abgelesen */
const CAT_MASS = {J(mass)};
/* Ziel- und Höchstlager je Ware im Markt von tau Ceti bei wenigen Piloten (Kernwaren schon mit ihrer Tiefe) */
const CAT_STOCK = {J(stock)};
/* Eigene Lager je Station [Ziel, Höchst, Start, wächst] für Waren mit Herkunft (feste Märkte und Herkunftswaren wachsen nicht
   mit den Piloten; steht als 4. Wert 1, gilt Kesslers Liste × Markttiefe wie bei Massenware).
   Start = Lager zu Beginn; bei reinen Verbrauchsmärkten (z. B. Eisen in Procyon) liegt es oft weit unter dem Ziel. */
const MSTOCK = {J(mstock)};
/* Handelsmärkte (Bedarf, Metall): über dem Ziel verbraucht die Station nur [Stück je Tag, Spieler je Lieferant]; sie erholen sich
   NICHT mit der Halbwertszeit (Kessler: „Handelsmärkte ausnehmen“). Ist der zweite Wert > 0, gilt × Spielerzähler (mind. 5) ÷ Wert.
   Beispiel Helium-3 in tau Ceti: 216 je Tag, also 9 je Stunde — ist das Lager voll, nimmt der Händler nur so viel an. */
const MCONS = {J(mcons)};
/* Marktaufträge der Spieler: Gebühren zusammen fee × Auftragswert, davon place als Maklergebühr beim Einstellen
   (mindestens minFee Cr, nicht erstattet), der Rest als Umsatzsteuer für den, der die Ware gibt. Laufzeit hours Stunden. */
const ORDERS = {J(orders)};
/* Waren, deren Lager mit der Pilotenzahl wächst (Massenware; nicht Schiffe, Module, Container, Handelswaren) */
const DEPTH_SCALE = new Set({J(sorted(scale))});
/* Preisaufschlag je Station (Faktor auf den Grundpreis, für Kauf und Verkauf): Ware, die im System nicht entsteht, kostet
   +{round(per * 100)} % je Sprung bis zum nächsten Herkunftssystem (Herkunftswaren +{round(perO * 100, 1)} % je Sprung), manche Märkte haben feste Aufschläge. */
const MARKUP = {J(markup)};
/* Sprünge zwischen den Systemen */
const JUMPS = {J(jumps)};
/* Solarleistung fällt mit (1 AU ÷ Abstand)^SOLAR_EXP */
const SOLAR_EXP = {sol[0]};
/* Je System: Werft (Warp-Socket Cr je %, Rumpf Cr je Punkt, Sprung-Socket Material je %), PvP, Anfängersystem, Abbaugebiete (AU) */
const SYSINFO = {J(sysinfo)};
/* Waren zum festen Preis (kein Mengenabschlag) */
const FIXED = new Set({J(sorted(nm(i) for i in K.get('fixed_price', [])))});
/* Waren, die der Händler der Station nicht verkauft (nur Ankauf) */
const NOBUY = {{{', '.join(f'{sid}: new Set({J(v)})' for sid, v in nobuy.items())}}};
'''
    open(os.path.join(ROOT, 'js', 'catalog.js'), 'w', encoding='utf-8').write(out)
    print('js/catalog.js geschrieben:', len(ref), 'Preise,', len(stock), 'Bestände,', len(markup), 'Aufschläge')


if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'unbekannt')
