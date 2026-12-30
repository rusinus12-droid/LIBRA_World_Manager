'use strict';
// Run with --baseline <commit> from any working directory to compare a historical bundle.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),file='extensions/libra_game_weaver.js';
const encode=process.argv.includes('--tokens')?require('./locomo-cache/node_modules/gpt-tokenizer/cjs/encoding/o200k_base.js').encode:null;
const snap={state:{author:{nextBeats:['탑 조사']},director:{sceneMandate:'기록 확인'},ledger:{conflictTraces:[{label:'왕실 갈등',status:'active'}],payoffTracker:[{label:'열쇠',status:'open'}]},steering:{direction:'수색'}},roadmapInfo:{roadmap:{shortTerm:{beats:['탑 조사']},midTerm:{objective:'지도 회수'},longTerm:{arc:'성 구출'}}}};
const w={meta:{lastLoc:'왕도'},events:[{subject:'성',text:'왕궁 화재'}],clocks:[{label:'종전',status:'resolved'}]};
function load(src){
  const part=(a,b)=>{
    const i=src.indexOf(a),j=src.indexOf(b,i+a.length);
    if(i<0||j<=i)throw Error('Missing summary markers '+a);
    return src.slice(i,j);
  };
  const shared=src.includes('// <libra-context>')?part('// <libra-context>','// </libra-context>'):'';
const [story,world]=Function('textOf','ensureArray','strOr',shared+part('    const summarizeWorld =','    const summarizeMemory =')+part('    const summarizeStory =','    const entityNameCache')+'return [summarizeStory,summarizeWorld]')(x=>String(x??'').trim(),x=>Array.isArray(x)?x:[],(x,n)=>String(x).slice(0,n));
  const render=()=>story(snap)+'\n'+world(w);
  const output=render();
  const expected=['수색','탑 조사','지도 회수','성 구출','열쇠','왕실 갈등','왕도','왕궁 화재'];
  return {render,metrics:{output,retained:expected.filter(x=>output.includes(x)).length,requested:expected.length,
    invalid:/종전|object Object/.test(output),tokens:encode?.(output).length,msPer10000:[]}};
}
const samples={};
const arg=process.argv.indexOf('--baseline');
if(arg>=0){
  const ref=process.argv[arg+1];
  if(!/^[a-zA-Z0-9_][a-zA-Z0-9_.~-]*$/.test(ref||''))throw Error('Invalid commit');
  const commit=execFileSync('git',['rev-parse','--verify',ref+'^{commit}'],{cwd:root,encoding:'utf8'}).trim();
  samples.before=load(execFileSync('git',['show',commit+':'+file],{cwd:root,maxBuffer:8*1024*1024,encoding:'utf8'}));
  samples.before.metrics.commit=commit;
}
samples.after=load(fs.readFileSync(path.join(root,file),'utf8'));
let length=0;
for(let j=0;j<9;j++){
  const list=Object.values(samples);
  for(const sample of j%2?list:list.reverse()){
    const t=performance.now();
    for(let i=0;i<10000;i++)length+=sample.render().length;
    if(j>=2)sample.metrics.msPer10000.push(+(performance.now()-t).toFixed(2));
  }
}
if(!length)throw Error('Empty benchmark');
for(const x of Object.values(samples))x.metrics.medianMs=x.metrics.msPer10000.slice().sort((a,b)=>a-b)[3];
console.log(JSON.stringify(Object.fromEntries(Object.entries(samples).map(([k,x])=>[k,x.metrics])),null,2));
if(samples.after.metrics.invalid||samples.after.metrics.retained!==samples.after.metrics.requested)process.exitCode=1;
