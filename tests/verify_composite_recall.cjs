'use strict';
const assert=require('node:assert/strict');
const {createRisuHost,waitFor}=require('./harness/risu-host.cjs');
async function run(){
    const host=createRisuHost();
    host.install('LIBRA_World_Manager.js');
    const lib=()=>host.sandboxOf('libra_world_manager')?.LIBRA;
    await waitFor(lib,3000,'boot');
    for(const ext of ['entity_core','world_core','story_author_core']) host.install('extensions/libra_'+ext+'.js');
    await waitFor(()=>['libra.entity.core','libra.world.core','libra.story.author'].every(id=>
        lib()._internal.ExtensionKernel.list().some(x=>x.id===id&&x.transport==='link')),6000,'linked cores');
    const db=lib().DbMemoryEngine, store=await db.loadChatStore('composite','composite');
    const event='강변 관측소에서 붉은 안개 때문에 은빛 나침반이 멈췄다.';
    for(let i=1;i<=22;i++){
        const id='turn'+i, cleanA=i===18?event:'은빛 나침반을 확인한 세령의 관측 기록 '+i;
        const packet=db.parseFlatPacket('S: '+cleanA+'\nCAST: 세령\nLOC: 강변 관측소\n'+({
          18:'N: 나침반 고장 | '+event,
          19:'W: 강변 관측소.규칙 | 안개 경보 중에는 북문 폐쇄',
          20:'P: 수리 약속 | 세령에게 은빛 나침반을 수리해 주기로 약속',
          21:'E: 세령.머리 | 짧은 단발'
        }[i]||''),{source:'llm',allowBare:true});
        store.manifest.activeChain.push(id);
        store.recordsById.set(id,{id,turnIdx:i,origin:'live',cleanU:'',cleanA,packet});
    }
    const recall=(budget)=>db.buildRecallContext(store,[],{queryText:'세령과 강변 관측소에서 은빛 나침반 고장과 약속을 기억나?',queryIntent:'balanced',excludeRecentTurns:0,totalBudgetChars:budget,readOnly:true});
    for(const budget of [12000,2600]){
        const out=await recall(budget), text=out.dynamicBlock;
        if(process.env.SHOW_SAMPLE)console.log(text);
        assert.ok(out.stats.delivery.compact);
        for(const term of ['짧은 단발','북문 폐쇄','나침반이 멈췄다','수리해 주기로']) assert.ok(text.includes(term),term);
        assert.equal(text.split(event).length-1,1);
        assert.ok(out.block.length<=budget);
    }
    const prompt=[{role:'system',content:'SYS'},{role:'user',content:'관측소에서 만나자.'},
        {role:'assistant',content:'세령이 은빛 나침반을 든다.'},{role:'user',content:'세령과 강변 관측소의 약속을 기억나?'}];
    await lib().Memory.syncNow({excludeRecentTurns:0});
    const scope=await lib().Memory.resolveScope(false);
    const target=await db.loadChatStore(scope.chatKey,scope.rawScopeId);
    for(const [id,r] of store.recordsById)target.recordsById.set(id,{...r,origin:'inherited'});
    target.manifest.inheritedIds=[...store.manifest.activeChain];
    await db.saveChatStore(target);
    const merged=await host.runBeforeRequest(prompt,'model');
    const contexts=merged.filter(m=>/^\[LIBRA (Static|Live) Context/.test(m.content));
    assert.equal(contexts.length,2);
    const live=contexts.find(m=>m.content.startsWith('[LIBRA Live Context')).content;
    for(const term of ['[Entity Core Readings','짧은 단발','북문 폐쇄','나침반이 멈췄다','수리해 주기로']) assert.ok(live.includes(term),term);
    assert.equal(contexts.map(m=>m.content).join('\n').split(event).length-1,1);
    assert.equal(host.runLlmCalls.length+host.nativeFetchCalls.length,0);
    console.log('PASS composite entity/world/story recall and duplicate suppression');
}
run().then(()=>process.exit(0)).catch(err=>{console.error(err);process.exit(1)});
