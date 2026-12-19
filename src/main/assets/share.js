// Text shared to the app (WhatsApp, Google Maps, browser, geo: links): coordinates open the point and the
// parcel report directly, an address goes through the normal search and opens the best hit.
function sharedCoordinates(text){
 const num='(-?\\d{1,2}\\.\\d+)',pair=(a,b)=>{const lat=+a,lon=+b;return Math.abs(lat)<=90&&Math.abs(lon)<=180&&(lat||lon)?[lat,lon]:null};
 const tries=[
  new RegExp('!3d'+num+'!4d'+num),                                   // Google place pin
  new RegExp('[?&](?:q|query|ll|sll|daddr|destination|center)=(?:loc:)?'+num+'(?:,|%2C)\\s*'+num,'i'),
  new RegExp('geo:'+num+','+num),
  new RegExp('mlat='+num+'&mlon='+num),
  new RegExp('#map=\\d+/'+num+'/'+num),
  new RegExp('@'+num+','+num),                                        // Google map view
  new RegExp('(?:^|[^\\d.])'+num+'\\s*[,;]\\s*'+num+'(?![\\d.])')      // plain "48.2, 16.3"
 ];
 for(const re of tries){const m=text.match(re);if(m){const p=pair(m[1],m[2]);if(p)return p}}
 return null;
}
function sharedQuery(text){
 // geo:0,0?q=Address or ?q=Address in a maps link, else the text without links.
 const q=text.match(/[?&]q=([^&\s]+)/);
 if(q){const v=decodeURIComponent(q[1].replace(/\+/g,' '));if(!/^-?\d+\.\d+,/.test(v))return v.replace(/\(.*\)$/,'').trim()}
 const place=text.match(/\/maps\/place\/([^/@\s]+)/);
 if(place)return decodeURIComponent(place[1].replace(/\+/g,' '));
 return text.replace(/https?:\/\/\S+|geo:\S+/g,' ').split('\n').map(s=>s.trim()).filter(Boolean).slice(0,3).join(', ').slice(0,200);
}
let sharedOpen=false;
function sharedText(text){
 text=String(text||'');
 ['tools','place','parcelView','tour','replayView'].forEach(id=>{const d=el(id);if(d?.open)d.close()});
 const p=sharedCoordinates(text);
 if(p){
  openHit({lat:p[0],lon:p[1],name:'Geteilter Ort',zoom:17});
  if(district(...p)==='–')notice('Geteilter Punkt liegt außerhalb Österreichs.');
  else if(!live)setTimeout(parcelReportOpen,400);
  return;
 }
 const q=sharedQuery(text);
 if(q.length<2){notice('Im geteilten Text wurde kein Ort gefunden.');return}
 atlasOpen('lookup');
 el('queryAT').value=q;sharedOpen=true;
 el('addressAT').requestSubmit();
}
// Called when the search for a shared address is done: open the best hit and its report.
function sharedSearchDone(groups){
 if(!sharedOpen)return;sharedOpen=false;
 const hit=groups.flat()[0];
 if(!hit){notice('Für die geteilte Adresse wurde nichts gefunden.');return}
 openHit(hit);
 if(!hit.parcel&&!live&&district(hit.lat,hit.lon)!=='–')setTimeout(parcelReportOpen,400);
}
