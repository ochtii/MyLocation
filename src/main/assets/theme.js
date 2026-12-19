// Material You: on Android 12+ the app's greens are replaced by the phone's dynamic colour tones,
// and light/dark follows the system. Every themable colour in the CSS is a variable --t<hex>.
let themeVars=null;
function themeTones(){
 if(themeVars)return themeVars;
 const names=new Set();
 for(const sheet of [...document.querySelectorAll('style')].map(s=>s.textContent))for(const m of sheet.matchAll(/--t([0-9a-f]{6}):/g))names.add(m[1]);
 return themeVars=[...names];
}
function lightness(hex){
 const c=[1,3,5].map(i=>parseInt(hex.substr(i,2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 const y=.2126*c[0]+.7152*c[1]+.0722*c[2];
 return y>.008856?116*Math.cbrt(y)-16:903.3*y;
}
function saturation(hex){
 const c=[1,3,5].map(i=>parseInt(hex.substr(i,2),16)/255),hi=Math.max(...c),lo=Math.min(...c),l=(hi+lo)/2;
 return hi===lo?0:(hi-lo)/(1-Math.abs(2*l-1));
}
function materialOn(){return el('material').checked}
function systemTheme(){
 let pal={};try{pal=JSON.parse(Native.palette())}catch(e){}
 const root=document.documentElement.style,on=materialOn();
 if(on){
  const dark=typeof pal.dark==='boolean'?pal.dark:matchMedia('(prefers-color-scheme: dark)').matches;
  document.body.classList.toggle('night',dark);el('theme').checked=dark;
 }else document.body.classList.toggle('night',el('theme').checked);
 el('theme').disabled=on;
 for(const name of themeTones()){
  // Surfaces (very dark or very light) take the neutral tones, everything with colour the accent tones.
  const target=lightness('#'+name),surface=target<22||target>93;
  const tones=on&&pal.accent&&(saturation('#'+name)>.3&&!surface?pal.accent:pal.neutral);
  if(!tones){root.removeProperty('--t'+name);continue}
  let best=tones[0],gap=Infinity;
  for(const t of tones){const d=Math.abs(lightness(t)-target);if(d<gap){gap=d;best=t}}
  root.setProperty('--t'+name,best);
 }
 const rgb=getComputedStyle(document.querySelector('header')).backgroundColor.match(/\d+/g);
 if(rgb&&window.Device?.statusBar)Device.statusBar('#'+rgb.slice(0,3).map(v=>(+v).toString(16).padStart(2,'0')).join(''));
}
