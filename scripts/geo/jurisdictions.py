"""Run with pyshp, shapely 2 and pyproj in a directory containing two inputs.
court.zip (Statistik Austria, CC BY 4.0)
https://www.statistik.gv.at/gs-open/GEODATA/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=GEODATA:STATISTIK_AUSTRIA_GBEZ_20260101&outputFormat=SHAPE-ZIP&format_options=CHARSET:UTF-8
neigh (Natural Earth, public domain)
https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_boundary_lines_land.geojson
Only the country labels use Natural Earth. Union before simplification
preserves the outer boundary without spurious interior state borders.
"""
from pathlib import Path
import shapefile,json,shapely as s,base64,gzip,pyproj
from shapely.ops import transform
from shapely.geometry import shape
r=shapefile.Reader('court.zip')
proj=pyproj.Transformer.from_crs(31287,4326,always_xy=True).transform
def encode(coords):
 x=y=0; row=[]
 for a,b in coords:
  u,v=round(a*1e5),round(b*1e5)
  row.extend([u-x,v-y]);x,y=u,v
 return row
courts=[]; allpolys=[]
for f in r.iterShapeRecords():
 g=shape(f.shape.__geo_interface__)
 allpolys.append(g)
 for part in s.get_parts(transform(proj,g.simplify(6))):
  courts.append([*f.record[:2],[encode(r.coords) for r in [part.exterior,*part.interiors]]])
names=dict(CZE='Tschechien',HUN='Ungarn',CHE='Schweiz',LIE='Liechtenstein',ITA='Italien',DEU='Deutschland',SVN='Slowenien',SVK='Slowakei')
lines=[];ids=[]
for f in json.load(open('neigh'))['features']:
 p=f['properties']; c={p['ADM0_A3_L'],p['ADM0_A3_R']}
 if 'AUT' in c:
  ids.append(names[(c-{'AUT'}).pop()]);lines.append(shape(f['geometry']))
tree=s.STRtree(lines);borders=[]
for poly in s.get_parts(transform(proj,s.union_all(allpolys).simplify(5))):
 for ring in [poly.exterior,*poly.interiors]:
  if ring.length<.01:continue
  pts=list(ring.coords);prev=None
  for a,b in zip(pts,pts[1:]):
   country=ids[tree.nearest(s.Point(a))]
   if country!=prev:
    borders.append([country,[a]]);prev=country
   borders[-1][1].append(b)
print(len(borders),len(courts))
data=[courts,[[k,encode(v)]for k,v in borders]]
out=base64.b64encode(gzip.compress(json.dumps(data,separators=(',',':'),ensure_ascii=False).encode(),mtime=0)).decode()
print(len(out));(Path(__file__).resolve().parents[2]/'src/main/assets/jurisdictions.js').open('w').write('let jurisdictions="'+out+'";\n')
