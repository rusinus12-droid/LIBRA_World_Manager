'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createRisuHost,waitFor}=require('./harness/risu-host.cjs');
async function run(){
    const host=createRisuHost();
    const src=fs.readFileSync(__dirname+'/../LIBRA_World_Manager.js','utf8');
    const call='await MemoryEngine.EmbeddingEngine.getEmbedding(embeddingInput)';
    assert.ok(src.includes(call));
    host.load(src.replace(call,'options.lookup(embeddingInput)'),{quiet:true});
    const lib=()=>host.sandboxOf('libra_world_manager')?.LIBRA;
    await waitFor(lib,3000,'boot');
    const db=lib().DbMemoryEngine, store=await db.loadChatStore('relations','relations');
    const cfg={...lib()._internal.CORE_CONFIG,embed:{provider:'custom',model:'stub'}};
    for(let i=1;i<=42;i++){
        const id='r'+i;
        let cleanA='Ada: I collected samples by the river near station '+i+' and took notes on the weather each day.';
        if(i===3)cleanA='Ada: I kept the compass in the zircon locker.';
        if(i===34)cleanA='Noa: We met in the afternoon after a very long trip. Zircon was not 42. I had to leave for work after lunch.';
        if(i===35)cleanA='Noa: Zircon locker secret 503.';
        store.manifest.activeChain.push(id);
        store.recordsById.set(id,{id,turnIdx:i,origin:'live',cleanU:'',cleanA,muted:i===35,packet:db.emptyPacket('none')});
        const v=i===3?0.99:0.93-i*0.011;
        store.vectorsById.set(id,{profileKey:db.embeddingProfileKey(cfg),...db.quantizeVector([v,Math.sqrt(1-v*v)])});
    }
    let calls=0;
    const recall=()=>db.buildRecallContext(store,[],{cfg,lookup:()=>{calls++;return [1,0];},readOnly:true,excludeRecentTurns:0,queryText:'Where did Ada keep the compass and what was the number?'});
    const out=await recall();
    assert.ok(!out.stats.candidates.some(t=>t.turn===34));
    assert.ok(out.stats.delivery.linked>0);
    assert.ok(out.stats.delivery.excerpts.some(t=>t.id==='r34'));
    assert.match(out.dynamicBlock,/34 Noa: Zircon was not 42\./);
    assert.doesNotMatch(out.dynamicBlock,/503|very long trip/);
    const statements=['Zircon costs $27.','Zircon is never red.','Zircon opens May 8.','Zircon은 7호가 아니다.','Zircon은 취소됐다.'];
    const source=store.recordsById.get('r34'), initial=source.cleanA;
    for(const statement of statements){
        source.cleanA=initial.replace('Zircon was not 42.',statement);
        const changed=await recall();
        assert.ok(changed.dynamicBlock.includes('34 Noa: '+statement),statement+' '+changed.dynamicBlock.split('34 Noa: ').pop().slice(0,60));
    }
    source.muted=true;
    const next=await recall();
    assert.doesNotMatch(next.dynamicBlock,/34 Noa:|503/);
    assert.ok(!next.stats.delivery.excerpts.some(t=>t.id==='r34'));
    assert.equal(calls,2+statements.length);
    // Separate unrelated turns so the compact speaker labels can be shared.
    for(const rec of store.recordsById.values()){
        rec.turnIdx*=3;
        if(rec.turnIdx%2===0)rec.cleanA=rec.cleanA.replace('Ada: I collected','Mira: I gathered');
    }
    const grouped=await recall();
    const text=grouped.dynamicBlock;
    assert.ok(text.includes('\nAda:\n') && text.includes('\nMira:\n'));
    let speaker='',checked=0;
    for(const line of text.split('\n')){
        if(/^(Ada|Mira):$/.test(line))speaker=line.slice(0,-1);
        const compact=line.match(/^(\d+) I (gathered|collected)/);
        if(compact){
            assert.equal(speaker,Number(compact[1])%2?'Ada':'Mira');
            checked++;
        }
    }
    assert.ok(checked>=4);
    assert.equal(calls,3+statements.length);
    const dup=await db.loadChatStore('duplicate','duplicate');
    const repeated='Ada: I stored the jade compass beside the old harbor lighthouse.';
    for(let i=1;i<=18;i++){
        const id='copy'+i;
        dup.recordsById.set(id,{id,turnIdx:i,origin:'live',cleanU:'',cleanA:i<=2?repeated:'Ada: I watched the harbor from platform '+i+'.',packet:db.emptyPacket('none')});
        dup.manifest.activeChain.push(id);
    }
    const query=async q=>db.buildRecallContext(dup,[],{queryText:q,queryIntent:'balanced',readOnly:true,excludeRecentTurns:0});
    const single=await query('Where did Ada store the jade compass beside the old harbor lighthouse?');
    const count=await query('How many times did Ada store the jade compass beside the old harbor lighthouse?');
    const copies=r=>r.stats.delivery.excerpts.filter(e=>['copy1','copy2'].includes(e.id)).length;
    assert.equal(copies(single),1);
    assert.equal(copies(count),2);
    dup.recordsById.get('copy2').favorite=true;
    assert.equal(copies(await query('Where did Ada store the jade compass beside the old harbor lighthouse?')),2);
    console.log('PASS linked source outside primary pool, exact negation and quantity, muted evidence');
    assert.equal(host.runLlmCalls.length+host.nativeFetchCalls.length,0);
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
