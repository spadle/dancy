/* Original procedural pixel art. Every shape lands on the logical pixel grid. */
'use strict';
window.Pixels = (() => {
  const font = {
    A:'010101111101101',B:'110101110101110',C:'011100100100011',D:'110101101101110',E:'111100110100111',F:'111100110100100',G:'011100101101011',H:'101101111101101',I:'111010010010111',J:'001001001101010',K:'101101110101101',L:'100100100100111',M:'101111111101101',N:'101111111111101',O:'010101101101010',P:'110101110100100',Q:'010101101111011',R:'110101110101101',S:'011100010001110',T:'111010010010010',U:'101101101101111',V:'101101101101010',W:'101101111111101',X:'101101010101101',Y:'101101010010010',Z:'111001010100111',
    '0':'111101101101111','1':'010110010010111','2':'110001010100111','3':'110001010001110','4':'101101111001001','5':'111100110001110','6':'011100111101111','7':'111001010010010','8':'111101111101111','9':'111101111001110','-':'000000111000000','_':'000000000000111','.':'000000000000010',':':'000010000010000','/':'001001010100100','?':'110001010000010','!':'010010010000010','+':'000010111010000',' ':'000000000000000', '~':'000011110000000', '>':'100010001010100', '<':'001010100010001', '#':'101111101111101', '*':'101010111010101',
  };
  const palettes = { claude:'#ee985e', codex:'#71d5c1', gemini:'#a599f1', grok:'#bcb8d4', ollama:'#e5d7bc' };
  function rect(c,x,y,w,h,color) { c.fillStyle=color; c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h)); }
  function text(c,value,x,y,color='#f6e3bb',scale=1) {
    [...String(value).toUpperCase()].forEach((letter,index) => {
      const bits=font[letter] || font['?'];
      for(let i=0;i<15;i++) if(bits[i]==='1') rect(c,x+index*4*scale+(i%3)*scale,y+Math.floor(i/3)*scale,scale,scale,color);
    });
  }
  function frame(c,x,y,w,h,fill,edge='#413840') {
    rect(c,x+2,y,w-4,h,edge); rect(c,x,y+2,w,h-4,edge);
    rect(c,x+2,y+2,w-4,h-4,fill);
  }
  function star(c,x,y,color,size=3) { rect(c,x,y-size,1,size*2+1,color); rect(c,x-size,y,size*2+1,1,color); }
  function bubble(c,x,y,symbol) { frame(c,x,y,12,11,'#fff1cc'); rect(c,x+3,y+10,3,3,'#fff1cc'); text(c,symbol,x+4,y+3,'#69505a'); }
  function room(c,w,t,count,working) {
    // Thin architectural silhouette with an inset wallpaper, wooden skirting and platform.
    frame(c,4,29,w-8,108,'#514349','#302d38');
    rect(c,7,32,w-14,88,'#756052'); rect(c,7,32,w-14,2,'#a78669');
    for(let x=13;x<w-8;x+=13) { rect(c,x,35,1,80,'#806a58'); rect(c,x+2,38,1,2,'#90765f'); }
    rect(c,7,115,w-14,7,'#4e3c38'); rect(c,7,116,w-14,2,'#ad8156');
    frame(c,0,126,w,20,'#8f603f','#392f35'); rect(c,3,128,w-6,2,'#ce9c61');
    for(let y=132;y<143;y+=5) { rect(c,3,y,w-6,1,'#6d4835'); for(let x=12+(y%2)*15;x<w-3;x+=31) rect(c,x,y-3,1,3,'#6d4835'); }
    rect(c,6,144,w-12,2,'#282a32');
    // Sign and occupancy lights.
    frame(c,14,20,121,18,'#38343e'); rect(c,17,22,115,1,'#bc9270');
    text(c,'DANCY',21,25,'#f3c586'); text(c,'AGENT OFFICE',49,25,'#dccbb1');
    rect(c,124,25,3,3,working?'#93dba8':'#b0a18b');
    // Rug, sofa, cushions and legs.
    rect(c,18,122,86,8,'#453d48'); rect(c,21,122,80,5,'#b77967');
    for(let x=24;x<100;x+=7) rect(c,x,124,3,1,'#e0aa81');
    frame(c,29,91,64,28,'#526d67'); rect(c,33,94,56,10,'#739087');
    rect(c,32,105,27,10,'#91a598'); rect(c,61,105,27,10,'#82998d');
    frame(c,25,102,8,18,'#647e74'); frame(c,89,102,8,18,'#647e74');
    rect(c,32,119,5,5,'#42363a'); rect(c,85,119,5,5,'#42363a');
    rect(c,37,98,12,8,'#cda775'); rect(c,39,99,8,2,'#e7c58d');
    // Floor lamp: stepped shade, warm pool of light.
    rect(c,16,79,2,43,'#423944'); rect(c,11,123,13,2,'#423944');
    rect(c,9,67,16,13,'#efc57e'); rect(c,7,76,20,5,'#ffd88f'); rect(c,12,68,4,9,'#ffe2a0');
    // Arcade cabinet, its own tiny invaders game.
    frame(c,111,78,29,47,'#383848'); rect(c,114,81,23,6,'#bc776c'); text(c,'PLAY',118,82,'#ffe0a0');
    rect(c,115,89,21,19,'#172f3b'); rect(c,117,91,17,14,'#27485a');
    for(let i=0;i<3;i++) { const x=119+i*5+Math.floor(Math.sin(t*2)); rect(c,x,94,3,2,i%2?'#ce9ee5':'#7cd1b3'); rect(c,x+1,96,1,1,'#7cd1b3'); }
    rect(c,123+Math.floor(Math.sin(t)*6),102,4,2,'#f4cc8d');
    rect(c,112,109,27,5,'#72627a'); rect(c,118,107,2,4,'#f2b887'); rect(c,128,110,3,2,'#ef8c87');
    rect(c,117,116,17,7,'#454051'); rect(c,124,117,5,2,'#a8908d');
    // Wall clock uses real local wall time.
    frame(c,146,43,19,19,'#ecd9b0');
    const date=new Date(), cx=155, cy=52;
    for(const [angle,length,color] of [[(date.getHours()%12+date.getMinutes()/60)*Math.PI/6,4,'#6d5451'],[date.getMinutes()*Math.PI/30,6,'#443d46'],[date.getSeconds()*Math.PI/30,7,'#bf806b']])
      for(let r=0;r<=length;r++) rect(c,cx+Math.sin(angle)*r,cy-Math.cos(angle)*r,1,1,color);
    // Shelf and living greenery.
    rect(c,23,55,68,3,'#3e363d'); rect(c,26,52,5,3,'#d29d76');
    rect(c,34,43,5,12,'#b67c76'); rect(c,40,46,4,9,'#d6b178'); rect(c,46,42,5,13,'#7f9c8b');
    frame(c,61,41,22,14,'#b7bd9d'); rect(c,64,48,16,4,'#789183'); star(c,73,45,'#f4ddb0',2);
    const px=w-15; rect(c,px-5,114,11,10,'#b77759'); rect(c,px-6,113,13,3,'#dea073');
    rect(c,px,94,2,20,'#547b58'); const sway=Math.round(Math.sin(t)*1);
    for(let i=0;i<3;i++) { rect(c,px-7+sway,96+i*5,8,3,'#8ca56b'); rect(c,px+1+sway,93+i*5,6,3,'#a6bc7a'); }
    if(!count) { text(c,'THE OFFICE IS OPEN',176,79,'#ecd1a6'); text(c,'WAITING FOR AGENTS',176,91,'#c0aa91'); }
  }
  function desk(c,x,width,name,state,t,front=false) {
    const center=x+width/2;
    if(!front) {
      rect(c,center-13,96,26,23,'#3b3b48'); rect(c,center-10,97,20,17,'#645463');
      rect(c,center-1,117,2,8,'#3b3540'); rect(c,center-10,124,21,2,'#3b3540');
      frame(c,center-20,62,40,28,'#333441');
      rect(c,center-17,65,34,21,state==='working'?'#244e58':state==='ended'?'#2d313c':'#34414a');
      if(state==='working') {
        const bright=Math.floor(t*4)%2?'#95d5b5':'#80c6ad';
        text(c,'>',center-14,68,bright);
        for(let i=0;i<4;i++) rect(c,center-8,69+i*4,8+((i*7+Math.floor(t))%17),1,i%2?'#8bacbb':bright);
        rect(c,center+11,81,2,2,bright);
      } else if(state==='idle') { text(c,'...',center-5,75,'#8a9299'); }
      rect(c,center-2,90,4,8,'#46414b'); rect(c,center-10,97,20,2,'#3b3540');
      // Mug sits next to the keyboard.
      rect(c,x+width-13,96,7,7,'#e3be93'); rect(c,x+width-7,98,3,3,'#e3be93'); rect(c,x+width-12,95,5,2,'#634c46');
      if(state==='working') rect(c,x+width-10+Math.floor(Math.sin(t*2)),90,1,3,'#c9bca0');
    } else {
      rect(c,x+3,105,width-6,4,'#d3a46e'); rect(c,x+3,109,width-6,13,'#875e48');
      rect(c,x+5,121,4,6,'#4f3d3c'); rect(c,x+width-9,121,4,6,'#4f3d3c');
      rect(c,center-13,102,26,3,'#c1b7a2'); for(let k=0;k<7;k++) rect(c,center-12+k*4,102,2,1,'#6c6570');
      const labelWidth=Math.min(width-12,64); frame(c,center-labelWidth/2,111,labelWidth,10,'#e8d4af','#553e3c');
      const label=name.length>14?name.slice(0,13)+'~':name;
      text(c,label,Math.round(center-label.length*2+0.5),114,'#594445');
      rect(c,x+width-7,107,2,2,palettes[state] || (state==='working'?'#a4d799':'#a18877'));
    }
  }
  function character(c,provider,x,y,t,mode,number=1,phase=0,spin=0,action='') {
    c.save(); c.translate(Math.round(x),Math.round(y));
    const walk=mode==='walk'||mode==='run', step=walk?(Math.floor(t*(mode==='run'?15:8))%2)*2:0;
    const typing=mode==='typing', blink=(t+phase)%4.7<0.13, arm=typing?(Math.floor(t*14)%2)*3:0;
    const wave=mode==='wave'?Math.round(Math.sin(t*12)*3)-7:0;
    rect(c,-12,-1,24,3,'#554644');
    const bob=provider==='gemini'?Math.round(Math.sin(t*3+phase)*2)-3:walk?-step:0;
    c.translate(0,bob);
    const scarf=['#84d0b4','#e2a0b7','#ebc37c','#94b7e0'][(number-1)%4];
    if(provider==='claude') {
      for(const side of [-1,1]) for(let i=0;i<3;i++) rect(c,side<0?-15-i:10+i,-8+i*3+(i%2?step:-step),6,3,'#c96c47');
      frame(c,-13,-23,26,19,'#ed9457','#9c543e'); rect(c,-9,-22,18,4,'#ffb975');
      rect(c,-9,-27,5,6,'#e99760'); rect(c,5,-27,5,6,'#e99760');
      rect(c,-8,-26,3,blink?1:3,'#382f37'); rect(c,6,-26,3,blink?1:3,'#382f37');
      for(const side of [-1,1]) {
        const ax=side<0?-20:14, ay=-18+arm+(side>0?wave:0)-(typing&&Math.floor(t)%17===0?7:0);
        rect(c,ax,ay,7,7,'#f5a568'); rect(c,ax,ay-3,2,4,'#fbc68b'); rect(c,ax+5,ay-3,2,4,'#fbc68b');
      }
      rect(c,-3,-12,6,1,'#904c3c'); rect(c,-9,-15,3,2,'#f6ba85');
      if(mode==='sleep') { bubble(c,11,-36,'~'); rect(c,22,-40,2,2,'#d0ded0'); }
    } else if(provider==='codex') {
      rect(c,-10,-7+step,6,7,'#555460'); rect(c,4,-7-step,6,7,'#555460');
      frame(c,-11,-19,22,14,'#cbc9bd'); rect(c,-6,-14,12,5,'#676673');
      c.save(); if(spin>0) c.scale(Math.cos(spin*Math.PI*2),1);
      frame(c,-13,-34,26,19,'#d9d8ca'); rect(c,-10,-31,20,11,'#393b46');
      rect(c,-7,-27,14,blink?1:3,'#7cd4c1'); rect(c,-10,-33,12,2,'#f4f0db'); c.restore();
      rect(c,-16,-17+arm,5,9,'#c7c6bb'); rect(c,11,-17-arm+wave,5,9,'#c7c6bb');
      rect(c,-16,-8+arm,5,3,'#70b6ab'); rect(c,11,-8-arm+wave,5,3,'#70b6ab');
    } else if(provider==='gemini') {
      // A stepped four-point spirit, with original face and little mittens.
      for(let row=0;row<30;row++) {
        const distance=Math.abs(row-14), half=distance<5?15-distance*2:Math.max(1,5-Math.floor((distance-4)/2));
        rect(c,-half,-34+row,half*2+1,1,row<15?'#8ca6e5':'#ab8bd2');
      }
      rect(c,-4,-23,2,blink?1:3,'#34344f'); rect(c,4,-23,2,blink?1:3,'#34344f');
      rect(c,-12,-13+arm,4,4,'#d3b9f1'); rect(c,9,-13-arm+wave,4,4,'#d3b9f1');
      star(c,17,-31+Math.sin(t)*2,'#eee0a6',Math.floor(t*3)%3+1);
    } else if(provider==='grok') {
      const rocket=(t+phase)%13; if(!typing&&rocket<0.8) { c.translate(0,-Math.round(Math.sin(rocket/0.8*Math.PI)*8)); rect(c,-4,-2,8,5,'#e7a174'); }
      rect(c,-9,-6+step,6,6,'#565166'); rect(c,4,-6-step,6,6,'#565166');
      frame(c,-13,-29,26,24,'#30313e','#696075'); rect(c,-10,-27,7,3,'#494759');
      rect(c,0,-36,2,7,'#9690a6'); rect(c,-2,-38,6,3,'#c1a4da');
      if(blink) rect(c,-5,-21,10,1,'#f4eddb'); else star(c,0,-21,'#f4eddb',4);
      rect(c,-17,-16+arm,5,7,'#494355'); rect(c,12,-16-arm+wave,5,7,'#494355');
    } else {
      rect(c,-9,-7+step,4,7,'#b4a795'); rect(c,6,-7-step,4,7,'#b4a795');
      frame(c,-13,-23,26,18,'#e9dfc7','#a69b92');
      rect(c,0,-33,11,23,'#eee6d0'); rect(c,-1,-38,4,9,'#e6dcc7'); rect(c,9,-38,4,9,'#e6dcc7');
      rect(c,0,-36,2,5,'#ce9f93'); rect(c,10,-36,2,5,'#ce9f93');
      frame(c,-2,-31,16,14,'#f3ead4','#c9bfad');
      rect(c,1,-27,2,blink?1:2,'#534951'); rect(c,9,-27,2,blink?1:2,'#534951');
      rect(c,4,-22,9,4,'#d9c4ad'); rect(c,8,-20,3,1,'#706052');
      if(!typing) rect(c,12,-21+Math.floor(t*3)%2,3,1,'#85a173');
      rect(c,-16,-16+arm,5,8,'#eee5ce'); rect(c,12,-14-arm+wave,4,6,'#eee5ce');
      for(let i=0;i<4;i++) rect(c,-10+i*5,-23-(i%2),3,3,'#fff2d8');
    }
    rect(c,-6,-8,12,3,scarf); if(number>1) { frame(c,8,-10,7,9,'#3e3948'); text(c,number,10,-8,'#f9e3b5'); }
    if(action==='sip') { rect(c,9,-20,6,6,'#e9c596'); rect(c,14,-19,2,3,'#e9c596'); }
    if(action==='stretch') { rect(c,-18,-28,4,10,palettes[provider]); rect(c,14,-28,4,10,palettes[provider]); }
    if(action==='scratch') rect(c,12,-30,4,7,palettes[provider]);
    if(mode==='sleep') text(c,'Z',-3,-43-Math.floor(t%2),'#f1d2a2');
    if(mode==='arcade' && Math.floor(t)%7===0) bubble(c,11,-40,'!');
    c.restore();
  }
  return { rect, text, frame, star, bubble, room, desk, character, palettes };
})();
