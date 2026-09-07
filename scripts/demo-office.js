'use strict';
const fs=require('node:fs');
const path=require('node:path');
const file=path.resolve(process.argv[2] || '.verification/demo-sessions.json');
fs.mkdirSync(path.dirname(file),{recursive:true});
const session=(id,provider,projectName,state='working')=>({id,provider,projectName,state});
const a=session('a','claude','dancy'), b=session('b','codex','pos-nextgen'), g=session('g','grok','star-map');
const story=[
  [a,b],
  [{...a,state:'needs-input'},b],
  [a,b],
  [a,{...b,state:'idle'}],
  [a,{...b,state:'idle'},g],
  [a,{...b,state:'idle'},{...g,state:'idle'},session('m','gemini','night-garden'),session('l','ollama','llama3.2')],
  [{...a,state:'ended'},{...b,state:'idle'},{...g,state:'idle'},session('m','gemini','night-garden','idle'),session('l','ollama','llama3.2','idle')],
  [b,{...g,state:'idle'},session('m','gemini','night-garden','idle'),session('l','ollama','llama3.2','idle')],
  [b,{...g,state:'idle'},session('m','gemini','night-garden','idle'),session('l','ollama','llama3.2','idle'),session('c','claude','dancy'),session('d','codex','pos-nextgen')],
  [], [],
];
let beat=0;
function write() {
  const data=story[beat%story.length], temp=file+'.tmp';
  fs.writeFileSync(temp,JSON.stringify(data,null,2)); fs.renameSync(temp,file);
  console.log(`[demo] beat=${beat++} sessions=${data.length}`);
}
write(); const timer=setInterval(write,8000);
process.on('SIGINT',()=>{clearInterval(timer);process.exit();});
