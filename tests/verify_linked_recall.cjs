'use strict';
const assert=require('node:assert/strict');
const {createRisuHost,waitFor}=require('./harness/risu-host.cjs');
async function run(){
    const host=createRisuHost();
    host.install('LIBRA_World_Manager.js');
    const lib=()=>host.sandboxOf('libra_world_manager')?.LIBRA;
    await waitFor(lib,3000,'boot');
    const db=lib().DbMemoryEngine;
    const store=await db.loadChatStore('linked','linked');
    for(let i=1;i<=32;i++){
        const id='row'+i;
        const body=i%2?'Ada: Where did you put the silver compass?':'Noa: I put the silver compass in compartment '+i+' yesterday.';
        store.recordsById.set(id,{id,turnIdx:i,origin:'live',cleanU:'',cleanA:body,
            computedTime:{display:(i===3||i===4)?'2024-03-05':'2024-01-10'},packet:db.emptyPacket('none')});
        store.manifest.activeChain.push(id);
    }
    const opts={queryText:'Where did Noa put the silver compass on March 5, 2024?',queryIntent:'balanced',readOnly:true,excludeRecentTurns:0};
    const recall=(over={})=>db.buildRecallContext(store,[],{...opts,...over});
    const first=await recall();
    assert.equal(first.results[0].id,'row4');
    const excerpts=first.stats.delivery.excerpts;
    assert.ok(first.stats.delivery.compact && excerpts.length>3 && excerpts.length<=18);
    for(const x of excerpts)assert.ok(first.dynamicBlock.includes('[T'+x.turn+' ·'));
    const turns=[...first.dynamicBlock.split('[PAST EPISODES]')[1].matchAll(/^- \[T(\d+)/gm)].map(m=>Number(m[1]));
    assert.equal(turns.indexOf(4),turns.indexOf(3)+1);
    assert.ok(turns.includes(3));
    assert.equal((await recall({queryIntent:'state'})).stats.delivery.excerpts.length,1);
    assert.ok((await recall({queryAdaptiveRecall:false})).stats.delivery.excerpts.length<=2);
    assert.ok((await recall({queryIntent:'verbatim'})).stats.delivery.excerpts.length<=3);
    const tiny=await recall({totalBudgetChars:800});
    assert.ok(tiny.stats.delivery.excerpts.length<=Math.floor(800*.38/84));
    assert.ok(tiny.dynamicBlock.length<=800);
    const muted=store.recordsById.get('row4');
    muted.muted=true;
    assert.ok(!(await recall()).dynamicBlock.includes('compartment 4 '));
    muted.muted=false;
    muted.cleanA='Noa: '+'Long story. '.repeat(17)+'I found the silver compass.';
    db.setRecordExtTag(store,muted.id,'libra.entity.core',{secretBoundary:{hiddenFrom:['Ada'],knownBy:['Noa']}});
    const guarded=await recall();
    assert.match(guarded.dynamicBlock,/Ada 모름/);
    assert.ok(guarded.dynamicBlock.includes(muted.cleanA),'high-priority evidence retains the whole statement');
    assert.ok(!guarded.memoryCallbacks.some(x=>x.id===muted.id));
    assert.equal(host.runLlmCalls.length+host.nativeFetchCalls.length,0);
    console.log('PASS linked evidence, date, budgets, provenance and privacy');
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
