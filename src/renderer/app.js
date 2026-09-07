'use strict';
const canvas=document.getElementById('office'), office=new Office(canvas);
let settings={sounds:false}, dragging=false, hover=false, audioContext, lastClick=0;
window.dancy.on('office-state', snapshot=>{ settings=snapshot.settings; office.update(snapshot); });
window.addEventListener('resize',()=>office.layout());
canvas.addEventListener('mousemove',event=>{
  const hit=office.hit(event.clientX,event.clientY);
  if(hit!==hover) { hover=hit; window.dancy.send('set-ignore',!hit); }
  canvas.style.cursor=hit&&office.floor(event.clientY)?'grab':'default';
});
canvas.addEventListener('mouseleave',()=>{ if(!dragging) { hover=false; window.dancy.send('set-ignore',true); } });
canvas.addEventListener('pointerdown',event=>{
  if(event.button===0 && office.floor(event.clientY) && office.hit(event.clientX,event.clientY)) {
    dragging=true; canvas.setPointerCapture(event.pointerId); window.dancy.send('drag-start');
  }
});
function endDrag() { if(dragging) { dragging=false; window.dancy.send('drag-end'); } }
window.addEventListener('pointerup',endDrag); window.addEventListener('blur',endDrag); canvas.addEventListener('lostpointercapture',endDrag);
canvas.addEventListener('contextmenu',event=>{ event.preventDefault(); if(office.hit(event.clientX,event.clientY)) window.dancy.send('context-menu'); });
function sound(now) {
  if(!settings.sounds || now-lastClick<160 || ![...office.actors.values()].some(a=>a.mode==='typing')) return;
  lastClick=now;
  try {
    audioContext ||= new AudioContext(); if(audioContext.state==='suspended') audioContext.resume();
    const oscillator=audioContext.createOscillator(), gain=audioContext.createGain();
    oscillator.type='square'; oscillator.frequency.value=180+Math.random()*100;
    gain.gain.setValueAtTime(0.008,audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(0.0001,audioContext.currentTime+0.022);
    oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(); oscillator.stop(audioContext.currentTime+0.025);
    oscillator.onended=()=>{ oscillator.disconnect(); gain.disconnect(); };
  } catch { /* Optional audio cannot interrupt the scene. */ }
}
function frame(now) { office.frame(now); sound(now); requestAnimationFrame(frame); }
window.dancy.send('ready'); requestAnimationFrame(frame);
