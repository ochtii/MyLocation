"""Regenerate the bundled municipality and district lookup for the 2021 boundary set.
Usage: python3 scripts/geo/data.py bezirke_95_geo.json gemeinden_95_geo.json
"""
import sys
import json,gzip,base64
from pathlib import Path
out=Path(__file__).resolve().parents[2]/'src/main/assets'
def readjs(n):return json.loads((out/n).read_text().split('=',1)[1].strip().rstrip(';'))
a=readjs('at.js')
codes={}
for f in json.load(open(sys.argv[1]))['features']:
 code=f['properties']['iso']
 if code=='900':continue
 for poly in f['geometry']['coordinates']:
  n=next(n for n,box,r in a if r[0]==[[round(x,6),round(y,6)]for x,y in poly[0]])
  codes[n]=code
plates='E E EU GS JE MA ND OP OW K VI HE KL SV SP VL VK WO FE KS P WY WN AM BN BL GF GD HL HO KO KR LF ME MI MD NK PL SB TU WT WB ZT L SR WE BR EF FR GM GR KI LL PE RI RO SD SE UU VB WL S HA SL JO TA ZE G DL GU LB LN LI MU VO WZ MT BM HF SO I IM IL KB KU LA LZ RE SZ BZ B DO FK'.split()
assert len(plates)==93
lookup=dict(zip(sorted(set(codes.values())),plates))
print(lookup)
(out/'codes.js').write_text('const districtCodes='+json.dumps({k:[v,lookup.get(v,'W')] for k,v in codes.items()},ensure_ascii=False,indent=1)+';\n')
data=[]
for f in json.load(open(sys.argv[2]))['features']:
 p=f['properties'];g=f['geometry']
 if p['iso'].startswith('9') and p['iso']!='90001':continue
 for poly in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates']):
  result=[]
  for ring in poly:
   x=y=0; row=[]
   for lon,lat in ring:
    u=round(lon*1e5);v=round(lat*1e5)
    row.extend([u-x,v-y]);x,y=u,v
   result.append(row)
  data.append([p['iso'],p['name'],result])
s=base64.b64encode(gzip.compress(json.dumps(data,separators=(',',':'),ensure_ascii=False).encode(),mtime=0)).decode()
print(len(data),len(s))
for i,j in enumerate(range(0,len(s),500000)):
 (out/f'towns{i}.js').write_text('townData+="'+s[j:j+500000]+'";\n')
