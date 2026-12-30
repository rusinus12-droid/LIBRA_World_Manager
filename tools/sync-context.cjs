'use strict';
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const shared=read('sdk/libra-context.js').trimEnd();
for(const name of ['expanded_universe','overseer','game_weaver']){
  const f='extensions/libra_'+name+'.js',s=read(f);
  const marker='  // </libra-link-sdk>';
  let next=s.includes('// <libra-context>')?s.replace(/  \/\/ <libra-context>[\s\S]*?  \/\/ <\/libra-context>/,()=>shared):s.replace(marker,()=>marker+'\n'+shared);
  if(name==='game_weaver'){
    const bridge=read('tools/game-weaver-context.js').trimEnd();
    const start=next.indexOf('  const createContextBridge =');
    const end=next.indexOf('\n  };',start);
    if(start<0||end<start||!bridge.startsWith('  const createContextBridge ='))throw Error('Bridge markers missing');
    next=next.slice(0,start)+bridge+next.slice(end+5);
    if(!next.includes(read('tools/game-weaver-core.js').trim()))throw Error('Sync game-weaver-core first');
  }
  if(!next.includes(shared))throw Error(f);
  if(next!==s){
    if(process.argv.includes('--check'))throw Error('Stale context adapter: '+f);
    fs.writeFileSync(path.join(root,f),next);
  }
}
console.log('Context adapters in sync (3)');
