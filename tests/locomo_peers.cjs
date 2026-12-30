'use strict';
// Component-only control. All candidates are eligible; compare the same raw turns,
// query and cosine scores. Never feed evidence ids or answers into a ranker.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
function between(src,from,to){
    const i=src.indexOf(from),j=src.indexOf(to,i+from.length);
    assert.ok(i>=0 && j>i,from);
    return src.slice(i,j);
}
module.exports=function compare(){
    const lib=fs.readFileSync(path.join(process.env.LIB_ROOT,'PROGRAM/plugins/LIBRA.js'),'utf8');
    const dusk=fs.readFileSync(path.join(process.env.DUSK_ROOT,'src/engine/memoryinject.js'),'utf8');
    const engine=vm.runInNewContext(between(lib,'const tokenStream = (function createLibraRecallTokenizer','// END LIBRA RECALL TOKENIZER')+
        between(lib,'const createLibraStateMemoryEngine = (function','const createLibraStateMemoryCapture =')+
        'createLibraStateMemoryEngine({tokenizer:tokenStream})',{Map});
    const rank=vm.runInNewContext(between(dusk,'const wordSet =','// 2.2.2')+
        'function rank(rows,recentText){const settings={};'+between(dusk,'const qWords = wordSet(recentText), kw','const capR = settings.recallTokens')+
        'return rows.slice(0,10).map(x=>x.r.id)};rank',{});
    return (store,ranked,question)=>{
        const scores=new Map(ranked.map(row=>[row.rec.id,row.sem]));
        const ids=store.manifest.activeChain, index=new Map(), semanticScores=new Map(), rows=[];
        ids.forEach((id,i)=>{
            const raw=store.recordsById.get(id).cleanA;
            index.set(i+1,raw);
            semanticScores.set(i+1,scores.get(id)||0);
            rows.push({r:{id,act:raw},v:scores.get(id)||0});
        });
        const micro=engine.rankMicroTurns({turns:[...index.keys()],index,query:question,limit:10,semanticScores});
        return {libMicro:Array.from(micro.turns,t=>ids[t-1]),duskRecord:Array.from(rank(rows,question))};
    };
};
