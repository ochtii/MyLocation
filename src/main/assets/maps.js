function initMaps(map){
 const select=el('mapStyle'),frame=el('map'),hint=el('mapHint');
 const country=L.latLngBounds([46.34,9.52],[49.03,17.17]);
 const credit='<a href="https://basemap.at/">basemap.at</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';
 const saved=window.Device?.mapStyle?.();
 if([...select.options].some(o=>o.value===saved))select.value=saved;
 let current='',layers=[];
 function add(url,attribution,maxNativeZoom=19,overlay=false){
  const layer=L.tileLayer(url,{attribution,maxZoom:22,maxNativeZoom,zIndex:overlay?2:1});
  layer.on('loading',()=>{layer.failed=false});
  layer.on('tileerror',()=>{layer.failed=true});
  layer.on('load',()=>{
   if(!layers.includes(layer))return;
   const bad=layers.some(l=>l.failed);
   el('offline').hidden=!bad;
   if(bad)set('offline','Kartenkacheln fehlen · Ansicht im Menü wechseln');
  });
  layers.push(layer);layer.addTo(map);
 }
 function local(id){
  const terrain=id==='bmapgelaende',overlay=id==='bmapoverlay';
  const suffix=terrain||id==='bmaporthofoto30cm'?'jpeg':'png';
  add('https://maps.wien.gv.at/basemap/'+id+'/'+(terrain?'grau':'normal')+'/google3857/{z}/{y}/{x}.'+suffix,
    credit,terrain?17:19,overlay);
 }
 function refresh(){
  const style=select.value,z=map.getZoom(),photo=style==='sat'||style==='hybrid';
  const center=map.getCenter();
  const localCoverage=style!=='osm' && z>=5 && country.contains(center) &&
    (z<=8 || district(center.lat,center.lng)!=='–');
  const mode=photo&&z<=8?'space':localCoverage?style:'osm';
  hint.hidden=style==='osm';
  hint.textContent=(photo?'NASA-Satellitenbild bis Zoom 8, danach Luftbilder in Österreich. ':'')+
    (mode==='osm'?'Außerhalb der Abdeckung ist die Standardkarte aktiv.':'Außerhalb Österreichs wechselt die Detailansicht zur Standardkarte.');
  if(current===mode)return;
  current=mode;
  for(const layer of layers)layer.remove();
  layers=[];el('offline').hidden=true;
  frame.classList.toggle('imagery',mode==='space'||mode==='sat'||mode==='hybrid');
  if(mode==='osm')add('https://tile.openstreetmap.org/{z}/{x}/{y}.png','© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  else if(mode==='space')add('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg','<a href="https://www.earthdata.nasa.gov/">NASA GIBS · Blue Marble</a>',8);
  else{
   local({sat:'bmaporthofoto30cm',hybrid:'bmaporthofoto30cm',terrain:'bmapgelaende',austria:'geolandbasemap',gray:'bmapgrau'}[mode]);
   if(mode==='hybrid'||mode==='terrain')local('bmapoverlay');
  }
  map.fire('basestyle');
 }
 map.setMinZoom(1);map.setMaxZoom(19);
 select.onchange=()=>{window.Device?.saveMapStyle?.(select.value);refresh();el('tools').close()};
 map.on('moveend zoomend',refresh);refresh();
}
