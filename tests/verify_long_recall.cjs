'use strict';
const assert = require('node:assert/strict');
const {createRisuHost,waitFor}=require('./harness/risu-host.cjs');
async function run(){
    const host=createRisuHost();
    host.install('LIBRA_World_Manager.js');
    const lib=()=>host.sandboxOf('libra_world_manager')?.LIBRA;
    await waitFor(lib,3000,'boot');
    const db=lib().DbMemoryEngine;
    let failures=0;
    for(const n of (process.argv.includes('--stress')?[10000,20000]:[250,1000,3000,4101])){
        const store=await db.loadChatStore('size'+n,'size'+n);
        const keys=['청동열쇠','은빛등대','흑단상자','자주빛인장','황금나침반','여우가면','수정단검','백금왕관'];
        const turns=[3,42,Math.floor(n/3),Math.floor(n/2),n-62,n-39,n-10,n-6];
        for(let i=1;i<=n;i++){
            const id='t'+i, k=turns.indexOf(i);
            const s=k<0?'여행 기록 '+i+' 항구 시장에서 상인과 대화했다':keys[k]+' 보관 장소';
            const cleanA=k<0?s:((k===0?'보관 목록. 장소 미정. 청동열쇠. ':'')+'기록을 확인했다. '.repeat(130)+s+' 정답'+i);
            store.manifest.activeChain.push(id);
            store.recordsById.set(id,{id,turnIdx:i,origin:'live',cleanU:'일지',cleanA,packet:{...db.emptyPacket('llm'),s}});
        }
        const recall=(queryText,opts={})=>db.buildRecallContext(store,[],{queryText,queryIntent:'balanced',readOnly:true,totalBudgetChars:9000,...opts});
        const start=performance.now();
        await recall(keys[0]);
        const cold=performance.now()-start, times=[];
        const digest=require('node:crypto').createHash('sha256');
        let hits=0, total=0;
        for(let i=0;i<16;i++){
            const expected=i<8?[i]:[i-8,(i-5)%8];
            const t=performance.now();
            const out=await recall(expected.map(k=>keys[k]+' 보관 장소').join(' 그리고 '));
            times.push(performance.now()-t);
            digest.update(JSON.stringify([out.block,out.stats.delivery,out.results]));
            for(const k of expected){
                total++;
                if(out.stats.delivery.excerpts.some(x=>x.id==='t'+turns[k]) && out.dynamicBlock.includes('정답'+turns[k])) hits++;
            }
        }
        times.sort((a,b)=>a-b);
        const checksum=digest.digest('hex');
        // Pre-optimization blocks, delivery metadata and ranked results for all 16 queries.
        const baseline={
            10000:'3268101bd5afb7c1ae2bdd45cb5f3bade99898b115e03f8f9cfdc9f65742160a',
            20000:'2f99e70da48c1eca35441f77e3c410d4db2f3a06393587385e4b68887cbf1728'
        };
        if(baseline[n]) assert.equal(checksum,baseline[n]);
        console.log({n,hits,total,digest:checksum,coldMs:Math.round(cold),medianMs:Math.round((times[7]+times[8])/2),maxMs:Math.round(times.at(-1))});
        failures+=total-hits;
        if(n>4096){
            const row=store.recordsById.get('t257');
            const original=row.cleanA;
            const before=db.getBm25CacheStats();
            assert.ok(before.indexUnits>0 && before.indexUnits<=before.maxIndexUnits);
            row.cleanA='호박유리 수정된 문서';
            const changed=await recall('호박유리');
            console.log({units:before.indexUnits,hits:changed.stats.bm25CacheHits,misses:changed.stats.bm25CacheMisses});
            assert.match(changed.dynamicBlock,/호박유리/);
            assert.ok(changed.stats.bm25CacheMisses>=256);
            assert.ok(changed.stats.bm25CacheHits>=Math.min(n-260,9000));
            if(n<=10000) assert.equal(changed.stats.bm25CacheMisses,256);
            row.cleanA=original;
            assert.ok(!(await recall('호박유리')).dynamicBlock.includes('호박유리'));
        }
        const muted=store.recordsById.get('t3');
        const latest=store.recordsById.get('t'+turns.at(-1));
        for(const [row,value] of [[muted,'긴 생머리'],[latest,'짧은 단발']]){
            row.packet=db.parseFlatPacket('S: '+row.packet.s+'\nCAST: 세령\nE: 세령.머리 | '+value,
                {allowBare:true,source:'llm'});
        }
        muted.extTags={'libra.entity.core':{secretBoundary:{knownBy:['세령'],hiddenFrom:['도현']}}};
        const past=await recall('청동열쇠 보관 장소 기억나?',{queryIntent:'narrative'});
        assert.match(past.dynamicBlock,/짧은 단발/);
        assert.match(past.dynamicBlock,/도현 모름/);
        assert.ok(!past.memoryCallbacks.some(x=>x.id===muted.id));
        delete muted.extTags;
        const tiny=await recall('청동열쇠 보관 장소 기억나?',{queryIntent:'narrative',totalBudgetChars:800});
        assert.ok(tiny.memoryCallbacks.every(x=>tiny.stats.delivery.excerpts.some(e=>e.id===x.id)));
        latest.sourceReanalyzePending=true;
        const edited=await recall('세령 머리',{queryIntent:'state'});
        assert.ok(!edited.dynamicBlock.includes('짧은 단발'));
        latest.locked=true;
        assert.match((await recall('세령 머리',{queryIntent:'state'})).dynamicBlock,/짧은 단발/);
        muted.muted=true;
        store.episodesById.set('ep',{id:'ep',seq:1,turnIds:['t3'],packet:{...db.emptyPacket('llm'),s:'유출금지문구'}});
        const out=await recall(keys[0]);
        if(out.block.includes('유출금지문구')){console.log('muted episode leak'); failures++;}
        if(n===4101){
            // One muted plus four recent records puts us exactly at the small-cache limit.
            assert.equal(out.stats.candidateTurns,4096);
            muted.muted=false;
            const first=await recall(keys[1],{focusText:keys[2]});
            assert.equal(first.stats.candidateTurns,4097);
            const id='new';
            store.manifest.activeChain.push(id);
            store.recordsById.set(id,{id,turnIdx:n+1,origin:'live',cleanU:'일지',cleanA:'추가',packet:db.emptyPacket('llm')});
            const next=await recall(keys[1],{focusText:keys[2]});
            assert.ok(next.stats.bm25CacheHits>=4096);
            assert.equal(next.stats.bm25CacheMisses,2);
            db.cleanup();
            assert.equal(db.getBm25CacheStats().indexUnits,0);
        }
    }
    assert.equal(host.runLlmCalls.length+host.nativeFetchCalls.length,0);
    assert.equal(failures,0);
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
