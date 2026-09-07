'use strict';
window.Office = class Office {
  constructor(canvas) {
    this.canvas=canvas; this.context=canvas.getContext('2d', { willReadFrequently: true });
    this.surface=document.createElement('canvas'); this.c=this.surface.getContext('2d');
    this.actors=new Map(); this.scale=3; this.width=254; this.height=148; this.debug=false;
    this.config={ graceMs:10000, exitMs:4500 }; this.last=performance.now(); this.count=-1;
    this.serial={}; this.layout();
  }
  layout() {
    const dpr=window.devicePixelRatio || 1;
    this.canvas.width=Math.round(innerWidth*dpr); this.canvas.height=Math.round(innerHeight*dpr);
    this.width=Math.floor(innerWidth/this.scale); this.surface.width=this.width; this.surface.height=this.height;
    this.context.imageSmoothingEnabled=false; this.c.imageSmoothingEnabled=false;
  }
  update(snapshot) {
    this.debug=snapshot.debug; this.config=snapshot.config;
    if(this.scale!==snapshot.settings.effectiveScale) { this.scale=snapshot.settings.effectiveScale; this.layout(); }
    const now=performance.now(), active=new Set();
    for(const session of snapshot.sessions) {
      active.add(session.id); let actor=this.actors.get(session.id);
      if(!actor && session.state!=='ended') {
        const number=(this.serial[session.provider] || 0)+1; this.serial[session.provider]=number;
        actor={ ...session, number, born:now, changed:now, x:this.width+20, y:112,
          phase:Math.random()*5, zone:Math.random()<0.55?'couch':'arcade', zoneChanged:now, mode:'run', spin:0 };
        this.actors.set(session.id,actor);
      }
      if(!actor) continue;
      if(actor.state!==session.state) {
        if(actor.state==='working' && session.state==='idle') actor.spin=now;
        actor.changed=now; actor.state=session.state;
        if(session.state==='ended') actor.exitX=actor.x;
      }
      actor.projectName=session.projectName;
    }
    for(const actor of this.actors.values()) if(!active.has(actor.id) && actor.state!=='ended') {
      actor.state='ended'; actor.changed=now; actor.exitX=actor.x;
    }
  }
  frame(now) {
    const dt=Math.min(0.05,(now-this.last)/1000); this.last=now;
    for(const [id,actor] of this.actors) if(actor.state==='ended' && now-actor.changed>=this.config.exitMs) this.actors.delete(id);
    const actors=[...this.actors.values()];
    if(actors.length!==this.count) { this.count=actors.length; window.dancy.send('desk-count',actors.length); }
    const c=this.c, p=Pixels, t=now/1000;
    c.clearRect(0,0,this.width,this.height);
    p.room(c,this.width,t,actors.length,actors.some(a=>a.state==='working'));
    const spacing=Math.min(86,(this.width-169)/Math.max(1,actors.length));
    const duplicateNames=new Map();
    for(const actor of actors) duplicateNames.set(actor.projectName,(duplicateNames.get(actor.projectName)||0)+1);
    const usedNames=new Map(); let couch=0, arcade=0;
    actors.forEach((actor,i)=>{
      actor.deskX=158+i*spacing; actor.deskCenter=actor.deskX+spacing/2;
      const nameIndex=(usedNames.get(actor.projectName)||0)+1; usedNames.set(actor.projectName,nameIndex);
      actor.label=duplicateNames.get(actor.projectName)>1 ? actor.projectName.slice(0,11)+'-'+nameIndex : actor.projectName;
      const age=now-actor.changed, before=actor.mode;
      let target=actor.deskCenter, targetY=112;
      const onBreak=actor.state==='idle' && age>=this.config.graceMs;
      if(onBreak && now-actor.zoneChanged>25000+actor.phase*1500) {
        actor.zone=actor.zone==='couch'?'arcade':'couch'; actor.zoneChanged=now;
      }
      if(onBreak) {
        if(actor.zone==='couch') { target=41+(couch++%3)*20; targetY=112; }
        else { target=105+(arcade++%2)*14; targetY=122; }
      }
      if(actor.state==='ended') {
        if(age<900) actor.mode='stretch'; else if(age<2000) actor.mode='wave';
        else { actor.mode='walk'; actor.x=actor.exitX+(this.width+25-actor.exitX)*Math.min(1,(age-2000)/(this.config.exitMs-2000)); }
      } else {
        const dx=target-actor.x, dy=targetY-actor.y, distance=Math.hypot(dx,dy);
        if(distance>0.7) {
          actor.mode=actor.state==='working'?'run':'walk'; const movement=Math.min(distance,(actor.mode==='run'?155:48)*dt);
          actor.x+=dx/distance*movement; actor.y+=dy/distance*movement;
        } else {
          actor.x=target; actor.y=targetY;
          actor.mode=actor.state==='working'?'typing':onBreak?(actor.zone==='arcade'?'arcade':age>45000?'sleep':'couch'):'waiting';
        }
      }
      if(this.debug && before!==actor.mode) console.log(`[scene] ${actor.provider} project=${JSON.stringify(actor.projectName)} ${before}->${actor.mode}`);
      actor.fade=actor.state==='ended'?Math.max(0,1-Math.max(0,age-2800)/1700):Math.min(1,(now-actor.born)/350);
      actor.drop=actor.state==='ended'?Math.max(0,(age-2800)/1700)*12:-Math.max(0,1-(now-actor.born)/550)*16;
      c.save(); c.globalAlpha=actor.fade; c.translate(0,Math.round(actor.drop));
      p.desk(c,actor.deskX,spacing-3,actor.label,actor.state,t); c.restore();
    });
    // Seated characters belong behind desk fronts. Walking and lounging characters are in front.
    const seated=actors.filter(a=>['typing','waiting'].includes(a.mode));
    const drawActor=actor=>{
      const age=now-actor.changed;
      c.save(); if(actor.state==='ended') c.globalAlpha=Math.min(1,(this.config.exitMs-age)/500);
      const micro=(t+actor.phase)%19;
      const action=actor.mode==='stretch'?'stretch':actor.mode==='typing'&&micro<1.3?['sip','scratch','stretch'][Math.floor(t/19)%3]:actor.mode==='couch'&&micro<3?'sip':'';
      const spin=actor.spin && now-actor.spin<800?(now-actor.spin)/800:0;
      p.character(c,actor.provider,actor.x,actor.y,t,actor.mode,actor.number,actor.phase,spin,action);
      c.restore();
    };
    seated.forEach(drawActor);
    actors.forEach(actor=>{
      c.save(); c.globalAlpha=actor.fade; c.translate(0,Math.round(actor.drop));
      p.desk(c,actor.deskX,spacing-3,actor.label,actor.state,t,true); c.restore();
      const popAge=(now-actor.born)/1000;
      if(popAge<0.75) for(let n=0;n<4;n++) p.rect(c,actor.deskCenter+(n-1.5)*popAge*14,125-popAge*8+(n%2)*2,3,2,'#d1b38b');
    });
    actors.filter(a=>!seated.includes(a)).sort((a,b)=>a.y-b.y).forEach(drawActor);
    const social=actors.filter(a=>['couch','arcade'].includes(a.mode));
    if(social.length>1 && Math.floor(t)%13<2) { p.bubble(c,social[0].x+9,social[0].y-48,'?'); p.bubble(c,social[1].x+9,social[1].y-48,'!'); }
    // Platform remains the accessible drag handle, with a subtle center grip.
    for(let i=0;i<3;i++) p.rect(c,this.width/2-4+i*4,139,2,2,'#ce9e68');
    const dpr=window.devicePixelRatio || 1;
    this.context.clearRect(0,0,this.canvas.width,this.canvas.height);
    this.context.drawImage(this.surface,0,0,this.width,this.height,0,Math.round((innerHeight-this.height*this.scale)*dpr),Math.round(this.width*this.scale*dpr),Math.round(this.height*this.scale*dpr));
  }
  hit(x,y) {
    const dpr=window.devicePixelRatio || 1;
    if(x<0 || y<0 || x>=innerWidth || y>=innerHeight) return false;
    return this.context.getImageData(Math.floor(x*dpr),Math.floor(y*dpr),1,1).data[3]>20;
  }
  floor(y) { return y>=innerHeight-22*this.scale; }
};
