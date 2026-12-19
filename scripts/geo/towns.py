"""Regenerate towns0.js, towns1.js, ... from the official municipality boundaries.
Run with pyshp, shapely 2 and pyproj in a directory containing gem.zip.
gem.zip (Statistik Austria, CC BY 4.0)
https://www.statistik.gv.at/gs-open/GEODATA/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=GEODATA:STATISTIK_AUSTRIA_GEM_20260101&outputFormat=SHAPE-ZIP&format_options=CHARSET:UTF-8
Usage: python3 towns.py [tolerance in metres, default 25]
Vienna's 23 districts are merged into one municipality 90001 Wien, as in the
previous data set. district codes stay in codes.js (scripts/geo/data.py).
"""
import sys
from pathlib import Path
import shapefile,json,shapely as s,base64,gzip,pyproj
from shapely.ops import transform
from shapely.geometry import shape
tol=float(sys.argv[1]) if len(sys.argv)>1 else 25
out=Path(__file__).resolve().parents[2]/'src/main/assets'
r=shapefile.Reader('gem.zip')
proj=pyproj.Transformer.from_crs(31287,4326,always_xy=True).transform
def encode(coords):
 x=y=0; row=[]
 for a,b in coords:
  u,v=round(a*1e5),round(b*1e5)
  row.extend([u-x,v-y]);x,y=u,v
 return row
towns={};vienna=[]
for f in r.iterShapeRecords():
 gid,name=str(f.record[0]).strip(),str(f.record[1]).strip()
 g=shape(f.shape.__geo_interface__)
 if gid.startswith('9'):vienna.append(g);continue
 towns[gid]=[name,g]
if vienna:towns['90001']=['Wien',s.union_all(vienna)]
data=[]
for gid in sorted(towns):
 name,g=towns[gid]
 g=transform(proj,g.simplify(tol))
 for part in s.get_parts(g):
  if part.is_empty:continue
  data.append([gid,name,[encode(ring.coords) for ring in [part.exterior,*part.interiors]]])
blob=base64.b64encode(gzip.compress(json.dumps(data,separators=(',',':'),ensure_ascii=False).encode(),mtime=0)).decode()
print(len(towns),'Gemeinden',len(data),'Polygone',len(blob),'Zeichen')
parts=[blob[j:j+500000] for j in range(0,len(blob),500000)]
loaded=sorted(out.glob('towns*.js'))
assert len(parts)<=len(loaded),f'index.html must load towns0.js to towns{len(parts)-1}.js'
for i,f in enumerate(loaded):f.write_text('townData+="'+(parts[i] if i<len(parts) else '')+'";\n')
