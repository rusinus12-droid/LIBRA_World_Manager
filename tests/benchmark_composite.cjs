'use strict';
// Synthetic Korean recall diagnostic. No embedding or external inference required.
const assert=require('node:assert/strict');
const {createRisuHost,waitFor}=require('./harness/risu-host.cjs');
const encode=process.argv.includes('--tokens')?require('./locomo-cache/node_modules/gpt-tokenizer/cjs/encoding/o200k_base.js').encode:null;
async function run(){
    const host=createRisuHost();
    host.install('LIBRA_World_Manager.js');
    const lib=()=>host.sandboxOf('libra_world_manager')?.LIBRA;
    await waitFor(lib,3000,'boot');
    for(const ext of ['entity_core','world_core','story_author_core']) host.install('extensions/libra_'+ext+'.js');
    await waitFor(()=>['libra.entity.core','libra.world.core','libra.story.author'].every(id=>
        lib()._internal.ExtensionKernel.list().some(x=>x.id===id&&x.transport==='link')),6000,'linked cores');
    const db=lib().DbMemoryEngine;
    const fixtures=[
        ['세령','관측소','나침반','은빛 단발','북문 폐쇄','바늘이 멈췄다','렌즈 교체'],
        ['도윤','비행장','비행선','금빛 장발','이륙 금지','엔진이 꺼졌다','연료 보충'],
        ['윤아','기록관','일기장','붉은 안경','열람 제한','표지가 찢어졌다','문서 복구'],
        ['주현','선착장','돛단배','보라색 망토','출항 통제','돛대가 부러졌다','노 전달'],
        ['하린','종탑','시계','초록 두건','출입 금지','태엽이 풀렸다','부품 배달'],
        ['미르','온실','화분','검은 장갑','급수 중단','새싹이 돋았다','묘목 분양']
    ];
    const rows=[];
    for(const gap of [1,24,80]){
        const key='axes-'+gap,store=await db.loadChatStore(key,key);
        function add(cleanA,extra=''){
            const turnIdx=store.manifest.activeChain.length+1,id='t'+turnIdx;
            const packet=db.parseFlatPacket('S: '+cleanA+'\n'+extra,{source:'llm',allowBare:true});
            store.manifest.activeChain.push(id);
            store.recordsById.set(id,{id,turnIdx,origin:'live',cleanU:'',cleanA,packet});
        }
        for(let axis=0;axis<4;axis++){
            for(const [who,where,what,e,w,n,p] of fixtures){
                const event=where+'에서 '+what+' 사고로 '+n;
                const fact=['E: '+who+'.외형 | '+e,'W: '+where+'.규칙 | '+w,'N: '+what+' 사고 | '+event,'P: '+who+' 약속 | '+p][axis];
                add(axis===2?event:axis===3&&gap!==24?who+' 일행이 '+what+' 관련 '+p+' 약속을 남겼다.':who+' 일행이 '+where+' 안에서 '+what+' 기록을 확인했다.','CAST: '+who+'\nLOC: '+where+'\n'+fact);
            }
            for(let j=0;j<gap;j++)add('도시 정찰대의 순찰 보고서 '+axis+'번 구역 '+j+'회');
        }
        for(const [who,where,what,...gold] of fixtures){
            for(const budget of [2600,12000]){
                for(const query of [who+' 외형 그리고 '+where+' 규칙 및 '+what+' 사고와 약속은?','그때 '+where+' 사건 때 '+who+' 모습과 '+what+' 문제, 이후 약속과 현장 규정은?']){
                    const start=performance.now();
                    const out=await db.buildRecallContext(store,[],{queryText:query,excludeRecentTurns:0,totalBudgetChars:budget,readOnly:true});
                    const ms=performance.now()-start, text=out.dynamicBlock;
                    const counts=gold.map(g=>text.split(g).length-1);
                    const distractors=fixtures.filter(f=>f[0]!==who).flatMap(f=>f.slice(3)).filter(g=>text.includes(g)).length;
                    const over=Math.max(0,out.block.length-budget);
                    rows.push({distractors,over,gap,budget,who,ms,counts,chars:text.length,tokens:encode?encode(text).length:null});
                }
            }
        }
    }
    assert.equal(host.runLlmCalls.length+host.nativeFetchCalls.length,0);
    function summary(group){
        const mean=f=>+(group.reduce((s,r)=>s+f(r),0)/group.length).toFixed(2);
        return {overflow:group.filter(r=>r.over).length,maxOver:Math.max(...group.map(r=>r.over)),n:group.length,axes:Object.fromEntries([... 'EWNP'].map((a,i)=>[a,group.filter(r=>r.counts[i]>0).length])),
            ewn:group.filter(r=>r.counts.slice(0,3).every(Boolean)).length,complete:group.filter(r=>r.counts.every(Boolean)).length,
            otherFacts:mean(r=>r.distractors),duplicates:mean(r=>r.counts.reduce((s,n)=>s+Math.max(0,n-1),0)),chars:mean(r=>r.chars),
            tokens:encode?mean(r=>r.tokens):null,ms:mean(r=>r.ms)};
    }
    if(process.argv.includes("--check")){
        assert.equal(rows.length,72);
        for(const r of rows){
            assert.equal(r.over,0,JSON.stringify(r));
            assert.ok(r.counts.every(Boolean),JSON.stringify(r));
        }
        if(encode)assert.ok(summary(rows).tokens<=550);
    }
    console.log(JSON.stringify({total:summary(rows),budgets:[2600,12000].map(b=>summary(rows.filter(r=>r.budget===b))),gaps:[1,24,80].map(g=>summary(rows.filter(r=>r.gap===g)))},null,2));
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
