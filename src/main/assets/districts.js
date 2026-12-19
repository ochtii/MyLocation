function addDistricts(map) {
  const palette = ['#009989','#ff9325','#7954e8','#e43570','#248cf4','#a0bd22'];
  const renderer = L.canvas({padding:0.25});
  const shapes = areas.map(([name,box,rings]) =>
    L.polygon(rings.map(ring=>ring.map(([x,y])=>[y,x])), {
      renderer, interactive:false, smoothFactor:0.5,
      color:'#213855', fillColor:palette[districtColors[name]], fillOpacity:0.27
    }));
  const group = L.layerGroup(shapes);
  const controls = L.control({position:'topleft'});
  const panel = L.DomUtil.create('div','district-controls');
  L.DomEvent.disableClickPropagation(panel);
  controls.onAdd = () => panel;
  controls.addTo(map);
  let flags = window.Device && Device.layers ? Device.layers() : 3;
  const drawNames = borderNames(map, () => !!(flags & 1));
  function paint() {
    const z = map.getZoom();
    for (const shape of shapes) {
      shape.setStyle({stroke:!!(flags&1),fill:!!(flags&2),
        weight:z<8?0.8:z<12?1.5:2.4, opacity:z<8?0.62:0.87});
    }
    if(flags) group.addTo(map);
    else group.remove();
    drawNames();
    for(const button of panel.children)
      button.setAttribute('aria-pressed',String(!!(flags & Number(button.dataset.bit))));
  }
  for(const [bit,title] of [[1,'Grenzen'],[2,'Farben']]){
    const button=L.DomUtil.create('button','',panel);
    button.dataset.bit=bit;
    button.textContent=title;
    button.onclick=()=>{
      flags ^= bit;
      paint();
      if(window.Device && Device.saveLayers) Device.saveLayers(flags);
    };
  }
  map.on('zoomend',paint);
  paint();
  return group;
}
