'use strict';
// Run with Electron. All settings and fake data are isolated inside the worktree.
const { app, BrowserWindow, screen } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(process.cwd(), '.verification', 'shell');
fs.mkdirSync(root, { recursive: true });
app.setPath('userData', path.join(root, 'profile'));
process.env.DANCY_FAKE_SESSIONS = path.join(root, 'sessions.json');
process.env.DANCY_SHOT_PATH = path.join(root, 'shot.png');
const records = Array.from({length:6}, (_,i)=>({id:String(i), provider:['claude','codex','gemini','grok','ollama','codex'][i],projectName:i>3?'same-project':'project-'+i,state:'working'}));
fs.writeFileSync(process.env.DANCY_FAKE_SESSIONS,JSON.stringify(records));
const { buildMenu } = require('../src/main');
const pause = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const find = label=>buildMenu().items.find(item=>item.label===label);
app.whenReady().then(async()=>{
  try {
    await pause(5500);
    const win=BrowserWindow.getAllWindows()[0]; assert(win); assert.equal(BrowserWindow.getAllWindows().length,1);
    assert(win.isAlwaysOnTop());
    const evaluate=code=>win.webContents.executeJavaScript(code);
    const before=win.getBounds(), bottom=before.y+before.height;
    assert.equal(before.height,82); assert(before.width<=screen.getPrimaryDisplay().workArea.width);
    assert.equal(await evaluate('office.actors.size'),6);
    assert.equal(await evaluate('office.hit(1,1)'),false);
    assert.equal(await evaluate('office.hit(34,65)'),true);
    assert.equal(await evaluate('office.hit(101,3)'),false);
    assert.equal(await evaluate('typeof require'), 'undefined');
    console.log('[shell] six compact desks, alpha gaps and renderer isolation passed');
    for(const item of find('Scale').submenu.items) {
      item.click(); await pause(650);
      const b=win.getBounds(); assert.equal(b.y+b.height,bottom); assert(b.width<=screen.getPrimaryDisplay().workArea.width);
      console.log(`[shell] ${item.label}: ${b.width}x${b.height}, fixed bottom=${bottom}`);
    }
    find('Scale').submenu.items[0].click(); await pause(600);
    find('Opacity').submenu.items[1].click(); assert(Math.abs(win.getOpacity()-0.85)<0.02);
    find('Opacity').submenu.items[0].click();
    find('Keyboard sounds').click(); find('Keyboard sounds').click();
    find('Always on top').click(); assert(!win.isAlwaysOnTop()); find('Always on top').click();
    find('Hide office').click(); assert(!win.isVisible()); find('Show office').click(); assert(win.isVisible());
    find('Providers').submenu.items[0].click(); await pause(5000);
    assert.equal(await evaluate("[...office.actors.values()].filter(a=>a.provider==='claude').length"),0);
    find('Providers').submenu.items[0].click(); await pause(3500);
    assert.equal(await evaluate("[...office.actors.values()].filter(a=>a.provider==='claude').length"),1);
    const compactWidth=win.getBounds().width;
    records[0].state='needs-input';
    fs.writeFileSync(process.env.DANCY_FAKE_SESSIONS,JSON.stringify(records)); await pause(4500);
    assert.equal(win.getBounds().width,compactWidth+42);
    assert.equal(win.getBounds().y+win.getBounds().height,bottom);
    assert(await evaluate("[...office.actors.values()].some(a=>a.provider==='claude' && a.mode==='attention' && a.x+20<a.deskX && a.y===125)"));
    records[0].state='working';
    fs.writeFileSync(process.env.DANCY_FAKE_SESSIONS,JSON.stringify(records)); await pause(4500);
    assert.equal(win.getBounds().width,compactWidth);
    assert(await evaluate("[...office.actors.values()].some(a=>a.provider==='claude' && a.mode==='typing')"));
    console.log('[shell] held-sign standing bay and working recovery passed');
    // Use actual pointer events on a visible couch pixel; native cursor sampling drives the move.
    await evaluate("document.getElementById('office').dispatchEvent(new MouseEvent('mousemove',{clientX:34,clientY:65,bubbles:true}))");
    await evaluate("window.dancy.send('drag-start')"); await pause(120); await evaluate("window.dancy.send('drag-end')");
    find('Bring office back here').click();
    const data=JSON.parse(fs.readFileSync(path.join(root,'profile','settings.json'),'utf8'));
    assert.equal(data.scale,1); assert.equal(data.sounds,false); assert.equal(data.opacity,100);
    assert(!JSON.stringify(data).includes('DANCY_')); assert(!JSON.stringify(data).includes('sessions.json'));
    console.log('[shell] menu callbacks, toggles, rescue, drag IPC and settings privacy passed');
    app.exit(0);
  } catch(error) { console.error('[shell FAIL]',error.stack); app.exit(1); }
});
