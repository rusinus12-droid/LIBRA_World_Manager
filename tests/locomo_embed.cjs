'use strict';
const fs=require('node:fs');
const data=require('./locomo10.local.json');
const dir=__dirname+'/locomo-cache/';
fs.mkdirSync(dir,{recursive:true});
async function main(){
 const url='http://127.0.0.1:21471/api/embed';
 for(let i=0;i<data.length;i++){
  const {conversation:c,qa}=data[i], rows=[];
  for(let j=1;c['session_'+j];j++) for(const d of c['session_'+j]) rows.push(d.speaker+': '+d.text);
  const instructed=process.argv.includes('--instruct');
  const input=instructed?qa.map(q=>'Instruct: Retrieve the dialogue utterance that provides evidence answering the question about past conversations.\nQuery: '+q.question.trim()):rows.concat(qa.map(q=>q.question.trim()));
  for(let j=0;j<input.length;j+=64){
   const file=dir+(instructed?'query-':'')+i+'-'+j+'.bin',batch=input.slice(j,j+64);
   const corrected=qa.some((q,k)=>q.question.trim()!==q.question && Math.floor((k+(instructed?0:rows.length))/64)===j/64);
   if(!corrected && fs.existsSync(file)&&fs.statSync(file).size===batch.length*4096*4)continue;
   const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'qwen3-embedding:8b',input:batch,keep_alive:'2m'})});
   if(!res.ok)throw Error(await res.text());
   const {embeddings:e}=await res.json();
   if(e.length!==batch.length||e.some(v=>v.length!==4096))throw Error('unexpected dimensions');
   fs.writeFileSync(file,Buffer.from(new Float32Array(e.flat()).buffer));
  }
  console.log('cached',i,input.length);
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
