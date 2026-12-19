"""Regenerate src/main/assets/plz.js: postcode -> municipality codes (Gemeindecode).
Source: Statistik Austria, Gemeindeliste mit Postleitzahlen (CC BY 4.0)
https://www.statistik.at/verzeichnis/reglisten/gemliste_knz.csv
Usage: python3 plz.py [gemliste_knz.csv]
The municipality whose office has the postcode comes first. Vienna is left out:
its postcodes name the district (1xx0 -> district xx), see auctions.js.
"""
import csv,io,json,sys,urllib.request
from pathlib import Path
src=sys.argv[1] if len(sys.argv)>1 else None
text=open(src,encoding='utf-8-sig').read() if src else urllib.request.urlopen('https://www.statistik.at/verzeichnis/reglisten/gemliste_knz.csv').read().decode('utf-8-sig')
rows=list(csv.reader(io.StringIO(text),delimiter=';'))
stand=rows[0][0].split('Gebietsstand')[-1].strip()
main,extra={},{}
for r in rows[3:]:
 if len(r)<6 or not r[2].strip().isdigit():continue
 code=r[2].strip()
 if code.startswith('9'):continue
 for p in [r[4]]:
  p=p.strip()
  if p:main.setdefault(p,[]).append(code)
 for p in r[5].split():
  p=p.strip()
  if p:extra.setdefault(p,[]).append(code)
out={}
for p in sorted(set(main)|set(extra)):
 seen=[]
 for c in main.get(p,[])+extra.get(p,[]):
  if c not in seen:seen.append(c)
 out[p]=seen
js='// Postleitzahl -> Gemeindecodes, Statistik Austria Gemeindeliste, Gebietsstand '+stand+' (CC BY 4.0). scripts/geo/plz.py\nconst plzTowns='+json.dumps(out,separators=(',',':'))+';\n'
Path(__file__).resolve().parents[2].joinpath('src/main/assets/plz.js').write_text(js,encoding='utf-8')
print(len(out),'Postleitzahlen',len(js),'Zeichen')
