function setupSheet(map) {
  const panel = document.querySelector('main');
  const grip = document.getElementById('grip');
  const details = document.getElementById('details');
  let closed = false, drag = null;
  function updateTouch() {
    details.style.touchAction = details.scrollHeight > details.clientHeight ? "pan-y" : "none";
  }
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(updateTouch);
    observer.observe(details);
    for (const child of details.children) observer.observe(child);
  }
  window.addEventListener("resize",updateTouch);
  updateTouch();

  function settle(next) {
    closed = next;
    document.body.classList.toggle('fullmap', closed);
    panel.style.removeProperty('--slide');
    grip.setAttribute('aria-expanded', String(!closed));
    grip.setAttribute('aria-label', closed ? 'Standortdetails anzeigen' : 'Vollbildkarte anzeigen');
    details.hidden = closed;
    updateTouch();
    map.invalidateSize({animate:false,pan:true});
  }
  panel.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || e.target.closest('#details button')) return;
    if (details.scrollHeight > details.clientHeight && !closed && !grip.contains(e.target)) return;
    drag = {id:e.pointerId, y:e.clientY, onGrip:grip.contains(e.target)};
    if (drag.onGrip) grip.setPointerCapture(e.pointerId);
    else panel.setPointerCapture(e.pointerId);
  });
  panel.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    const distance = closed ? Math.max(-65, Math.min(0,dy)) : Math.min(panel.offsetHeight-40,Math.max(0,dy));
    panel.style.setProperty('--slide',distance+'px');
  });
  panel.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    const tap = drag.onGrip && Math.abs(dy)<8;
    drag = null;
    settle(tap ? !closed : dy>32 ? true : dy< -24 ? false : closed);
  });
  panel.addEventListener('lostpointercapture', e => {
    if (drag && drag.id === e.pointerId) { drag=null; settle(closed); }
  });
  window.setSheet = next => { if (next !== closed) settle(next); return closed; };
  window.sheetClosed = () => closed;
  // Prevent a synthetic tap on the map after the handle moves.
  grip.addEventListener('touchstart', e => e.preventDefault(), {passive:false});
  grip.addEventListener('click', e => {
    if (e.detail === 0) settle(!closed);
  });
}
