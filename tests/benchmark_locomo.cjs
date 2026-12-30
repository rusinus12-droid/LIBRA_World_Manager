'use strict';
// Download https://raw.githubusercontent.com/snap-research/locomo/main/data/locomo10.json
// to tests/locomo10.local.json or pass a path. No answers or evidence enter the index.
const {createRisuHost,waitFor}=require('./harness/risu-host.cjs');
const fs=require('node:fs'), assert=require('node:assert/strict');
const raw=fs.readFileSync(process.argv.slice(2).find(a=>!a.startsWith('--'))||__dirname+'/locomo10.local.json');
const dataset=JSON.parse(raw);
const dates=process.argv.includes('--dates');
const times=[],size=[], rows=[];
const encode=process.argv.includes('--tokens')?require('./locomo-cache/node_modules/gpt-tokenizer/cjs/encoding/o200k_base.js').encode:null;
async function run(){
 const peers=process.argv.includes('--compare')?require('./locomo_peers.cjs')():null;
 const host=createRisuHost();
 const instructed=process.argv.includes('--instruct');
 const dense=instructed||process.argv.includes('--dense');
 if(peers)assert.ok(dense,'--compare requires --instruct or --dense');
 if(dense){
   // Substitute only the embedding transport, never the scoring or candidate selection.
   const src=fs.readFileSync(__dirname+'/../LIBRA_World_Manager.js','utf8');
   const call='await MemoryEngine.EmbeddingEngine.getEmbedding(embeddingInput)';
   assert.ok(src.includes(call));
   host.load(src.replace(call,'options.lookup(embeddingInput)').replace('const flashbackCands = scoredTurns','options.observe(scoredTurns); const flashbackCands = scoredTurns'),{quiet:true});
 }else host.install('LIBRA_World_Manager.js');
 const lib=()=>host.sandboxOf('libra_world_manager')?.LIBRA;
 await waitFor(lib,3000,'boot');
 const db=lib().DbMemoryEngine;
 for(const [i,{conversation:c,qa}] of dataset.entries()){
    if(process.argv.includes('--dev')&&i>=3 || process.argv.includes('--holdout')&&i<3)continue;
    const key='locomo'+i,store=await db.loadChatStore(key,key);
    for(let j=1;c['session_'+j];j++)for(const d of c['session_'+j]){
        const id=d.dia_id;
        assert.ok(!store.recordsById.has(id));
        const cleanA=d.speaker+': '+d.text;
        store.manifest.activeChain.push(id);
        const date=dates?new Date(c['session_'+j+'_date_time'].split(' on ').pop()+' UTC').toISOString().slice(0,10):null;
        store.recordsById.set(id,{id,...(date?{computedTime:{display:date}}:{}),turnIdx:store.manifest.activeChain.length,origin:'live',cleanU:'',cleanA,packet:db.emptyPacket('none')});
    }
    size.push(store.recordsById.size);
    const cfg={...lib()._internal.CORE_CONFIG,embed:{provider:'custom',model:instructed?'qwen3-embedding:8b':'raw-query-control'}};
    let offset=0,bytes,prefix='';
    const vector=()=>{
      if(offset%64===0)bytes=fs.readFileSync(__dirname+'/locomo-cache/'+prefix+i+'-'+offset+'.bin');
      return Array.from(new Float32Array(bytes.buffer,bytes.byteOffset+((offset++)%64)*4096*4,4096));
    };
    if(dense)for(const id of store.manifest.activeChain)store.vectorsById.set(id,{profileKey:db.embeddingProfileKey(cfg),...db.quantizeVector(vector())});
    if(instructed){prefix='query-';offset=0;}
    for(const {question,category,evidence} of qa){
        const cached=dense?vector():null;
        let lookups=0, ranked;
        const options=dense?{cfg,observe:items=>{ranked=items;},lookup:input=>{
            const expected=(instructed?'Instruct: Retrieve the dialogue utterance that provides evidence answering the question about past conversations.\nQuery: ':'')+question.trim();
            if(input===expected)lookups++;
            return cached;
        }}:{};
        const start=performance.now();
        const out=await db.buildRecallContext(store,[],{...options,queryText:question,excludeRecentTurns:0,readOnly:true});
        times.push(performance.now()-start);
        if(dense)assert.equal(lookups,1,question);
        const top=out.results.filter(r=>r.kind==='turn').map(r=>r.id);
        const excerpt=out.stats.delivery.excerpts.map(e=>e.id);
        const comparisons=peers&&category!==5?peers(store,ranked,question):null;
        const gold=[...new Set(evidence.flatMap(e=>e.split(/[;\s]+/).filter(Boolean).map(id=>id.replace(/^D:?(\d+):0*(\d+)$/,'D$1:$2'))))];
        const valid=gold.length>0 && gold.every(id=>store.recordsById.has(id));
        const count=ids=>gold.filter(id=>ids.includes(id)).length;
        // Stricter diagnostic: at least one labelled source is present unabridged.
        // This is a lower bound on useful evidence, not an answer score.
        const full=excerpt.filter(id=>gold.includes(id) && out.dynamicBlock.includes(store.recordsById.get(id).cleanA));
        const ranks=dense?gold.map(id=>ranked.findIndex(t=>t.rec.id===id)+1):[];
        rows.push({...(comparisons?{libMicro:count(comparisons.libMicro),duskRecord:count(comparisons.duskRecord)}:{}),worst:ranks.includes(0)?Infinity:Math.max(0,...ranks),tokens:encode?encode(out.dynamicBlock).length:0,blockTokens:encode?encode(out.block).length:0,chars:out.dynamicBlock.length,amount:excerpt.length,unabridged:full.length,conversation:i,category,valid,gold:gold.length,one:count(top.slice(0,1)),five:count(top.slice(0,5)),ten:count(top.slice(0,10)),excerpt:count(excerpt)});
    }
    db.cleanup();
 }
 assert.equal(host.runLlmCalls.length+host.nativeFetchCalls.length,0);
 function summary(group){
    const r=group.filter(x=>x.valid);
    const pct=f=>+(100*r.reduce((s,x)=>s+Number(f(x)),0)/r.length).toFixed(2);
    return {n:r.length,...(peers&&r.length&&r[0].libMicro!==undefined?{libMicroHit10:pct(x=>x.libMicro>0),duskRecordHit10:pct(x=>x.duskRecord>0)}:{}),...(dense?{missesByWorstRank:Object.fromEntries([24,48,96,Infinity].map((cap,i)=>[String(cap),r.filter(x=>x.excerpt!==x.gold && x.worst>[0,24,48,96][i] && x.worst<=cap).length]))}:{}),...(encode?{tokenizer:'o200k_base',avgLiveTokens:pct(x=>x.tokens)/100,avgBlockTokens:pct(x=>x.blockTokens)/100}:{}),unabridgedAll:pct(x=>x.unabridged===x.gold),excerptRecall:pct(x=>x.excerpt/x.gold),unabridgedHit:pct(x=>x.unabridged>0),avgCount:+(pct(x=>x.amount)/100).toFixed(3),avgChars:Math.round(pct(x=>x.chars)/100),excluded:group.length-r.length,hit1:pct(x=>x.one),hit5:pct(x=>x.five>0),hit10:pct(x=>x.ten>0),recall10:pct(x=>x.ten/x.gold),all10:pct(x=>x.ten===x.gold),excerptHit:pct(x=>x.excerpt>0),excerptAll:pct(x=>x.excerpt===x.gold),hits10:r.filter(x=>x.ten).length,excerpts:r.filter(x=>x.excerpt).length};
 }
 times.sort((a,b)=>a-b);
 const result={dates,dense,instructed,sha256:require('crypto').createHash('sha256').update(raw).digest('hex'),size,questions:times.length,ms:{median:times[Math.floor(times.length/2)],p95:times[Math.ceil(times.length*.95)-1],sum:times.reduce((a,b)=>a+b)},multiSource:summary(rows.filter(x=>x.category!==5&&x.gold>1)),heldOut:summary(rows.filter(x=>x.category!==5&&x.conversation>=3)),normal:summary(rows.filter(x=>x.category!==5)),categories:[1,2,3,4,5].map(c=>summary(rows.filter(x=>x.category===c)))};
 console.log(JSON.stringify(result));
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
