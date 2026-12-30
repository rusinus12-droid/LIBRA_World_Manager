'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createRisuHost,waitFor}=require('./harness/risu-host.cjs');
async function run(){
    const host=createRisuHost();
    const src=fs.readFileSync(__dirname+'/../LIBRA_World_Manager.js','utf8');
    host.load(src.replace('selectSemanticEntries,','selectSemanticEntries, cachedContrast, decodeCachedVector, cosineSimilarity,'),{quiet:true});
    const lib=()=>host.sandboxOf('libra_world_manager')?.LIBRA;
    await waitFor(lib,3000,'boot');
    const db=lib().DbMemoryEngine;
    const vec=n=>Array.from({length:48},(_,j)=>Math.sin(n+j*.42));
    const read=(i,v)=>db.decodeCachedVector('recall','r'+i,db.quantizeVector(v));
    const vs=Array.from({length:48},(_,i)=>read(i,vec(i)));
    vs[3]=null;
    vs[6]=read(6,Array(48).fill(0));
    function compare(q){
        const expected=db.sceneContrastScores(q,vs);
        const actual=db.cachedContrast(q,vs,vs.map(v=>db.cosineSimilarity(q,v)));
        assert.equal(actual.count,expected.count);
        expected.scores.forEach((s,i)=>s===null?assert.equal(actual.scores[i],null):
            assert.ok(Math.abs(actual.scores[i]-s)<1e-10,'contrast at '+i));
    }
    compare(vec(1));compare(vec(3.5));compare(vec(-0.7));
    const v=vec(4),old=vs[4];
    v[47]=-v[47];
    assert.equal(db.quantizeVector(v).q8.slice(0,16),db.quantizeVector(vec(4)).q8.slice(0,16));
    vs[4]=read(4,v);
    assert.notEqual(vs[4][47],old[47]);
    compare(vec(8));compare(vec(9));
    vs.reverse();compare(vec(10));compare(vec(11));
    vs.pop();compare(vec(12));compare(vec(13));
    console.log('PASS cached contrast matches full calculation across edits, reordering and removal');
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
