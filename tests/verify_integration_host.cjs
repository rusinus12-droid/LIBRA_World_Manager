'use strict';
const assert=require('node:assert/strict');
const {createRisuHost,waitFor}=require('./harness/risu-host.cjs');
async function main(){
  const host=createRisuHost({quiet:true});
  const sid=host.mockChar.chats[0].id;
  host.install('LIBRA_World_Manager.js');
  const kernel=()=>host.sandboxOf('libra_world_manager')?.LIBRA?._internal.ExtensionKernel;
  await waitFor(kernel,5000,'manager');
  for(const name of ['entity_core','story_author_core','world_core','expanded_universe','overseer','game_weaver'])
    host.install('extensions/libra_'+name+'.js');
  const ids=['libra.expanded.universe','libra.game.weaver.v3','libra.ooc.assistant','libra.entity.core','libra.story.author','libra.world.core'];
  await waitFor(()=>ids.every(id=>kernel().list().some(e=>e.id===id)),10000,'six modules');
  const eu=host.sandboxOf('libra_expanded_universe').LIBRA_ExpandedUniverseAPI;
  const ov=host.sandboxOf('libra_ooc_assistant').LIBRA_OverseerAPI;
  const add=async spec=>(await eu.addManualEntry(sid,{key:'탑',...spec})).entry;
  const root=await add({title:'성문',content:'탑 입구는 서쪽이다.',private:true});
  const dep=await add({title:'문지기',content:'서쪽을 지킨다.',requires:root.id});
  const lore=async()=>{const chat=await host.sandboxOf('libra_expanded_universe').risuai.getChatFromIndex(0,0);return JSON.stringify(chat.localLore||[])};
  assert.doesNotMatch(await lore(),/서쪽/);
  assert.equal((await eu.updateEntry(sid,root.id,{private:false})).ok,true);
  assert.match(await lore(),/서쪽을 지킨다/);
  assert.equal((await eu.updateEntry(sid,root.id,{requires:dep.id})).ok,false);
  assert((await eu.updateEntry(sid,root.id,{restore:true})).ok);
  assert.doesNotMatch(await lore(),/서쪽/);
  const pack=await eu.exportPack(sid);
  assert((await eu.importPack(sid,pack,{mode:'replace'})).ok);
  const entries=(await eu.getState(sid)).entries;
  assert.equal(entries.find(x=>x.title==='문지기').requires,entries.find(x=>x.title==='성문').id);
  assert.doesNotMatch(await lore(),/서쪽/);
  for(const id of ids.slice(0,2)){
    const r=await kernel().handleLinkCall('libra_ooc_assistant','ipc.post',[id,'overseer',{cmd:'integrationStatus',scopeId:sid}]);
    assert.equal(r.results[0]?.ok,true,id);
  }
  const audit=await ov.runSessionAudit({scopeId:sid,autoRectify:false});
  assert(audit.ok);
  assert(!audit.findings.some(x=>x.rule.startsWith('schema.')),JSON.stringify(audit.findings));
  const state=await ov.getOverseerState({scopeId:sid});
  assert(state.metrics&&state.metrics.ms>=0);
  console.log('PASS six linked extensions, private lore, prerequisite, cycle, restore, import, IPC and audit',state.metrics);
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
