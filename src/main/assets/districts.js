function addDistricts(map) {
  const palette = ['#009989','#ff9325','#7954e8','#e43570','#248cf4','#a0bd22'];
  const renderer = L.canvas({padding:0.25});
  const shapes = areas.map(([name,box,rings]) =>
    L.polygon(rings.map(ring=>ring.map(([x,y])=>[y,x])), {
      renderer, interactive:false, smoothFactor:0.5,
      color:'#213855', fillColor:palette[districtColors[name]], fillOpacity:0.27
    }));
  const group = L.layerGroup(shapes);
  let flags = window.Device && Device.layers ? Device.layers() : 3;
  const drawNames = borderNames(map, () => !!(flags & 1));
  function paint() {
    const z = map.getZoom();
    for (const shape of shapes) {
      shape.setStyle({fillOpacity:el('map').classList.contains('imagery') ? 0.10 : 0.27,stroke:!!(flags&1),fill:!!(flags&2),
        weight:z<8?0.8:z<12?1.5:2.4, opacity:z<8?0.62:0.87});
    }
    if(flags) group.addTo(map);
    else group.remove();
    drawNames();
  }
  for(const [bit,id] of [[1,'districtBorders'],[2,'districtFills']]){
    const box=document.getElementById(id);
    box.checked=!!(flags & bit);
    box.onchange=()=>{
      flags=box.checked ? flags | bit : flags & ~bit;
      paint();
      if(window.Device && Device.saveLayers) Device.saveLayers(flags);
    };
  }
  map.on('zoomend basestyle',paint);
  paint();
  return group;
}
