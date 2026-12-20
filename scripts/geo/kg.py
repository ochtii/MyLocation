"""Regenerate src/main/assets/kg.js: cadastral municipalities (Katastralgemeinden) with their
municipality, exact areas and municipality neighbours, from the BEV administrative boundaries.
Source: BEV Verwaltungsgrenzen (VGD) Stichtag, one shapefile per state (CC BY 4.0), e.g.
https://data.bev.gv.at/download/Verwaltungsgrenzen/shp/20261001/VGD_Burgenland_20261002.zip
Usage: python3 kg.py STICHTAG DIR...   (each DIR holds one unpacked VGD_<Land>.shp)
Needs pyshp and shapely 2. Areas are computed in the data's Austria Lambert projection (m²).
Output: const kgData={stand,kg:[[kgnr,name,gkz,km2],...],gem:{gkz:[name,bkz,km2,[neighbour gkz]]},
 bez:{bkz:[name,km2]},bl:{blkz:[name,km2]}}
"""
import sys,json,glob
from pathlib import Path
import shapefile,shapely as s
from shapely.geometry import shape
stand=sys.argv[1]
kg=[];geo={};gem={};bez={};bl={}
for d in sys.argv[2:]:
 shp=glob.glob(str(Path(d)/'*.shp'))[0]
 r=shapefile.Reader(shp)
 names=[f[0] for f in r.fields[1:]]
 for sr in r.iterShapeRecords():
  rec=dict(zip(names,sr.record))
  g=shape(sr.shape.__geo_interface__)
  if not g.is_valid:g=s.make_valid(g)
  a=g.area/1e6
  gkz=rec['GKZ'];bkz=rec['BKZ'];blkz=rec['BL_KZ']
  kg.append([rec['KG_NR'],rec['KG'],gkz,round(a,3)])
  geo.setdefault(gkz,[]).append(g)
  e=gem.setdefault(gkz,[rec['PG'],bkz,0.0,[]]);e[2]+=a
  b=bez.setdefault(bkz,[rec['PB'],0.0]);b[1]+=a
  l=bl.setdefault(blkz,[rec['BL'],0.0]);l[1]+=a
ids=sorted(geo)
polys=[s.union_all(geo[i]) for i in ids]
tree=s.STRtree(polys)
for i,p in zip(ids,polys):
 near=tree.query(p.buffer(2),predicate='intersects')
 n=[ids[j] for j in near if ids[j]!=i and polys[j].intersection(p.buffer(2)).length+polys[j].intersection(p.buffer(2)).area>0]
 gem[i][3]=sorted(set(n))
for v in gem.values():v[2]=round(v[2],3)
for v in bez.values():v[1]=round(v[1],3)
for v in bl.values():v[1]=round(v[1],3)
kg.sort()
data={'stand':stand,'kg':kg,'gem':gem,'bez':bez,'bl':bl}
js='// Katastralgemeinden, Gemeinden, Bezirke, Länder: Flächen und Nachbarn. BEV Verwaltungsgrenzen Stichtag '+stand+' (CC BY 4.0). scripts/geo/kg.py\nconst kgData='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n'
Path(__file__).resolve().parents[2].joinpath('src/main/assets/kg.js').write_text(js,encoding='utf-8')
print(len(kg),'KG',len(gem),'Gemeinden',len(bez),'Bezirke',len(js),'Zeichen')
