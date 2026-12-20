"""Build the foreign-country data for abroad.js: one file per country in src/main/assets/abroad/<CC>.json.gz
(bundled, read via Native.abroad) and the small country outlines in
src/main/assets/countries.js (bundled, used to pick which country files to load).

Sources (run in a scratch directory, files are downloaded when missing):
 - Eurostat GISCO LAU 2024, 1:1 million (municipalities, population 2024, area)
   https://gisco-services.ec.europa.eu/distribution/v2/lau/geojson/LAU_RG_01M_2024_4326.geojson
 - Eurostat GISCO NUTS 2024 levels 1-3 (1:1 million) and level 0 (1:10 million)
   © EuroGeographics for the administrative boundaries
 - OpenStreetMap via Overpass for districts that NUTS does not have
   (CZ okres, SK okres, HU járás, CH Bezirk), © OpenStreetMap contributors, ODbL
Requires shapely 2. Usage: python3 abroad.py
"""
import json, gzip, re, urllib.request, urllib.parse
from pathlib import Path
import shapely as s
from shapely.geometry import shape
from shapely.ops import polygonize, unary_union

root = Path(__file__).resolve().parents[2]
GISCO = 'https://gisco-services.ec.europa.eu/distribution/v2/'
OVERPASS = 'https://overpass.openstreetmap.fr/api/interpreter'

# German country names, the upper and lower admin level shown in the app and their source.
# ('N',level) = NUTS level, ('O',admin_level) = OSM boundary relations, None = not shown.
COUNTRIES = {
 'DE': ('Deutschland', ('N',1,'Bundesland'), ('N',3,'Kreis')),
 'CZ': ('Tschechien', ('N',3,'Kraj'), ('O',5,'Okres')),
 'SK': ('Slowakei', ('N',3,'Kraj'), ('O',6,'Okres')),
 'HU': ('Ungarn', ('N',3,'Komitat'), ('O',7,'Kreis')),
 'SI': ('Slowenien', ('N',3,'Region'), None),
 'IT': ('Italien', ('N',2,'Region'), ('N',3,'Provinz')),
 'CH': ('Schweiz', ('N',3,'Kanton'), ('O',6,'Bezirk')),
 'LI': ('Liechtenstein', None, None),
 'BE': ('Belgien', ('N',2,'Provinz'), ('N',3,'Arrondissement')),
 'NL': ('Niederlande', ('N',2,'Provinz'), None),
 'SE': ('Schweden', ('N',3,'Län'), None),
 'NO': ('Norwegen', ('N',3,'Fylke'), None),
}

def fetch(name, url, data=None):
 p = Path(name)
 if not p.exists():
  print('lade', url)
  req = urllib.request.Request(url, data=data, headers={'User-Agent': 'geoGURU data build (github.com/ochtii/MyLocation)'})
  p.write_bytes(urllib.request.urlopen(req, timeout=600).read())
 return json.loads(p.read_text())

def clean(name):
 # Drop admin prefixes so the app shows "Kladno", not "okres Kladno".
 name = re.sub(r'^(okres|SO|Arr\.|Bezirk|District d[eu]s?|Distretto d[ie]l?l?[ao]?|Region|Verwaltungskreis|Wahlkreis)\s+', '', name.strip())
 name = re.sub(r'^(Prov\.|de)\s+', '', name).replace('/Arr. ', '/')
 name = re.sub(r'\s*\((BE|NL|DE|IT|CH)\)$', '', name)
 return re.sub(r'^obvod Praha.*', 'Praha', name).strip()

def town_name(cc, name):
 # German names carry the municipality type: "Freilassing, St", "Rade b. Rendsburg, M".
 name = name.strip()
 if cc == 'DE' and ',' in name:
  base, kind = name.rsplit(',', 1)
  return base.strip() + (' (gemeindefrei)' if kind.strip().startswith('gem') else '')
 return name

def osm_areas(cc, level):
 q = f'[out:json][timeout:300];area["ISO3166-1"="{cc}"][admin_level=2]->.c;rel(area.c)[boundary=administrative][admin_level={level}];out geom;'
 d = fetch(f'osm_{cc}_{level}.json', OVERPASS, urllib.parse.urlencode({'data': q}).encode())
 out = []
 for e in d['elements']:
  def faces(roles):
   lines = [s.LineString([(p['lon'], p['lat']) for p in m['geometry']])
            for m in e.get('members', []) if m['type'] == 'way' and m.get('role') in roles and len(m.get('geometry') or []) > 1]
   return unary_union(list(polygonize(unary_union(lines)))) if lines else None
  g = faces(('outer', ''))
  if g is None or g.is_empty: continue
  inner = faces(('inner',))
  if inner is not None and not inner.is_empty: g = g.difference(inner)
  tags = e.get('tags', {})
  out.append((clean(tags.get('name:de') if cc == 'CH' and tags.get('name:de') else tags.get('name', '?')), g))
 return out

def encode(coords):
 x = y = 0; row = []
 for a, b in coords:
  u, v = round(a * 1e4), round(b * 1e4)
  if row and u == x and v == y: continue
  row.extend([u - x, v - y]); x, y = u, v
 return row

def rings(g):
 out = []
 for part in s.get_parts(g):
  if part.is_empty or part.geom_type != 'Polygon': continue
  for r in [part.exterior, *part.interiors]:
   e = encode(r.coords)
   if len(e) >= 6: out.append(e)
 return out

lau = fetch('lau.geojson', GISCO + 'lau/geojson/LAU_RG_01M_2024_4326.geojson')['features']
nuts = {l: fetch(f'nuts{l}.geojson', GISCO + f'nuts/geojson/NUTS_RG_01M_2024_4326_LEVL_{l}.geojson')['features'] for l in (1, 2, 3)}
nuts0 = fetch('nuts0.geojson', GISCO + 'nuts/geojson/NUTS_RG_10M_2024_4326_LEVL_0.geojson')['features']

dest = root / 'src/main/assets/abroad'; dest.mkdir(parents=True, exist_ok=True)
for cc, (cname, up, low) in COUNTRIES.items():
 towns = [f for f in lau if f['properties']['CNTR_CODE'] == cc]
 geoms = [shape(f['geometry']) for f in towns]
 points = [g.representative_point() for g in geoms]
 levels = []
 for spec in (up, low):
  if not spec: levels.append(None); continue
  kind, lv, label = spec
  if kind == 'N':
   areas = [(clean(f['properties']['NUTS_NAME']), shape(f['geometry'])) for f in nuts[lv] if f['properties']['CNTR_CODE'] == cc]
  else:
   areas = osm_areas(cc, lv)
  # Merge areas that end up with the same name (Prague's ten obvody are one municipality).
  merged = {}
  for n, g in areas: merged[n] = merged[n].union(g) if n in merged else g
  areas = list(merged.items())
  tree = s.STRtree([g for _, g in areas])
  idx = []
  for p in points:
   hit = [i for i in tree.query(p) if areas[i][1].contains(p)]
   if hit: idx.append(int(hit[0])); continue
   # NUTS shares the LAU outlines: nearest area. OSM districts don't cover everything
   # (Budapest has no járás): only accept a nearby one.
   n = int(tree.nearest(p))
   idx.append(n if kind == 'N' or areas[n][1].distance(p) < 0.02 else -1)
  # Drop areas without municipalities (Svalbard, Jan Mayen) and renumber.
  used = sorted(set(idx) - {-1}); remap = {o: n for n, o in enumerate(used)}; remap[-1] = -1
  levels.append((label, [areas[i] for i in used], [remap[i] for i in idx]))
 regions = []
 for lvl in levels:
  if not lvl: regions.append(None); continue
  label, areas, idx = lvl
  pop = [0] * len(areas); km2 = [0.0] * len(areas)
  for t, i in zip(towns, idx):
   pop[i] += int(t['properties']['POP_2024'] or 0); km2[i] += t['properties']['AREA_KM2'] or 0
  regions.append({'label': label, 'list': [[n, pop[i], round(km2[i], 2)] for i, (n, _) in enumerate(areas)]})
 rows = []
 for k, (t, g) in enumerate(zip(towns, geoms)):
  p = t['properties']
  rows.append([p['GISCO_ID'], town_name(cc, p['LAU_NAME']), int(p['POP_2024'] or 0), round(p['AREA_KM2'] or 0, 2),
               levels[0][2][k] if levels[0] else -1, levels[1][2][k] if levels[1] else -1, rings(g)])
 data = {'cc': cc, 'name': cname, 'year': 2024, 'up': regions[0], 'low': regions[1], 'towns': rows}
 blob = gzip.compress(json.dumps(data, separators=(',', ':'), ensure_ascii=False).encode(), 9, mtime=0)
 (dest / f'{cc}.json.gz').write_bytes(blob)
 print(cc, len(rows), 'Gemeinden', len(blob) // 1024, 'KB')

# Country outlines for the lookup: simplified, slightly buffered so border points find both sides.
outlines = []
for f in nuts0:
 cc = f['properties']['CNTR_CODE']
 if cc not in COUNTRIES: continue
 g = shape(f['geometry']).buffer(0.03).simplify(0.01)
 a, b, c, d = g.bounds
 outlines.append([cc, COUNTRIES[cc][0], [round(a, 3), round(b, 3), round(c, 3), round(d, 3)], rings(g)])
(root / 'src/main/assets/countries.js').write_text(
 '// Simplified outlines (buffered ~3 km) of the countries abroad.js knows, from Eurostat GISCO NUTS 2024,\n'
 '// © EuroGeographics. Generated by scripts/geo/abroad.py; coordinates are 1e-4 degree deltas.\n'
 'const abroadCountries=' + json.dumps(outlines, separators=(',', ':'), ensure_ascii=False) + ';\n')
print('countries.js', (root / 'src/main/assets/countries.js').stat().st_size // 1024, 'KB')
