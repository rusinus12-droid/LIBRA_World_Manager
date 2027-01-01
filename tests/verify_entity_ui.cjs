'use strict';
// Entity Core screen check: every button and input that existed before the tab redesign must still exist.
//   node tests/verify_entity_ui.cjs            run the checks
//   node tests/verify_entity_ui.cjs --print    print what the screens expose (used to refresh the baseline)
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createRisuHost,waitFor}=require('./harness/risu-host.cjs');

const SOURCE=process.env.EC_SOURCE||path.join(__dirname,'..','extensions','libra_entity_core.js');
const SCOPE='ui-check';

// Names referenced by the screen code, independent of whether the seeded data renders them.
function referencedActions(source){
  const start=source.indexOf('const onAppAction = async');
  const names=[...new Set([...source.slice(start).matchAll(/case '((?:ec-[a-z0-9-]+)|analyze|rebuild|clear-scope|self-check)':/g)].map(m=>m[1]))];
  const markup=source.replace(/case '[a-z0-9-]+':/g,'').replace(/action\s*===\s*'[a-z0-9-]+'/g,'');
  return names.filter(n=>new RegExp(`(["'=])${n}\\1|["']${n}["']`).test(markup)).sort();
}

async function collect(){
  const host=createRisuHost();
  host.mockChar.additionalAssets=[['seryeong_default','assets/s_def.png','png'],['seryeong_swim','assets/s_swim.png','png']];
  host.mockChar.globalLore=[{key:'세령',comment:'세령 설정',content:'세령은 항구 출신의 기록관이다.'}];
  const png=new Uint8Array([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A,1,2,3,4]);
  host.dbState.modules=[
    {id:'mod_on',name:'활성 팩',assets:[['seryeong_uniform','assets/s_uni.png','png']]},
    {id:'mod_off',name:'꺼진 팩',assets:[['seryeong_yukata','assets/s_yuk.png','png']]}
  ];
  host.dbState.enabledModules=['mod_on'];
  for(const p of ['s_def','s_swim','s_uni','s_yuk'])for(const key of [`assets/${p}.png`,`${p}.png`])host.mockAssets.set(key,png);
  host.install('LIBRA_World_Manager.js');
  await waitFor(()=>host.sandboxOf('libra_world_manager')?.LIBRA,4000,'core');
  const source=fs.readFileSync(SOURCE,'utf8');
  host.load(source.replace(/    registerDockSurface\(\);\r?\n/,'    globalThis.uiProbe={renderApp,onAppAction,ui,mutateEdits,emptyState,normalizeEdits,ingestTurn,turnViewOf,analyzeKnowledgeBoundary};\n    registerDockSurface();\n'),{quiet:true});
  const get=()=>host.sandboxOf('libra_entity_core')?.uiProbe;
  await waitFor(get,5000,'entity core screen');
  const p=get(),state=p.emptyState(SCOPE),ed=p.normalizeEdits();
  const turns=['세령은 도윤과 함께 지도를 찾았다. 세령은 왕관을 훔쳤다고 오해했다.','세령은 도윤과 다퉜다. 역무원이 지켜봤다.','세령은 도윤과 화해했다.'];
  turns.forEach((body,i)=>{
    const t=p.turnViewOf({id:'u'+i,turnIdx:i+1,cleanA:body,packet:{cast:['세령','도윤','역무원'],s:body,axes:{E:[{key:'세령.직업',text:'기록관'}]}}});
    p.ingestTurn(state,t,{},null,ed);
    p.analyzeKnowledgeBoundary(t,state.reader,state.entities);
  });
  const ctx={scopeId:SCOPE};
  await p.mutateEdits(SCOPE,st=>Object.assign(st,state,{scopeId:SCOPE}));
  const act=(action,payload={})=>p.onAppAction(action,payload,ctx);
  await act('ec-add-entity',{f_name:'리나',f_coreMind:'진실을 기록한다',f_rel_persona:'45',f_body_notes:'왼손잡이'});
  await act('ec-add-entity',{f_name:'행인'});
  await act('ec-set-persona',{key:'도윤',name:'도윤'});
  await act('ec-add-alias',{key:'세령',f_alias_input:'세령 씨'});
  await act('ec-merge-entity',{key:'리나',f_absorb_source:'역무원'});
  await act('ec-hide',{key:'행인'});
  await act('ec-rel-set',{from:'세령',to:'@persona',metric:'score',value:'40'});
  await act('ec-card-new',{cat:'bondCards',key:'세령'});
  await act('ec-default-outfit-save',{key:'세령',f_def_name:'기록관 제복',f_def_desc:'남색 제복'});
  await act('ec-sit-outfit-save',{key:'세령',f_sit_name:'수영복',f_sit_desc:'검은 수영복',f_sit_places:'수영장'});
  await act('ec-status-add',{key:'세령',f_effect:'hiccups'});
  await act('ec-intimacy-view',{value:true});

  const found={action:new Set(),change:new Set(),form:new Set()};
  const pages={};
  const render=async(name,patch)=>{
    Object.assign(p.ui,{selected:'세령',section:'profile',view:'main',drawer:'',editing:'',confirm:'',gaugeFilter:'all',galleryOpen:false,lorePreviewOpen:false,assetScope:'all',assetZoomKey:'',assetSource:'',journalExport:false,journalFilter:'all',open:{},adjust:{}},patch);
    p.ui.openFor=p.ui.selected;
    const page=await p.renderApp(ctx);
    for(const [,kind,value] of page.bodyHtml.matchAll(/data-ext-(action|change|form)="([^"]*)"/g))found[kind].add(value);
    for(const h of page.headerActions||[])found.action.add(h.action);
    pages[name]=page.bodyHtml.replace(/<style>[\s\S]*?<\/style>/,'');
  };
  for(const key of ['세령','도윤','리나','__scene__'])
    for(const section of ['profile','detail','gauges','memory','wardrobe'])await render(`${key}:${section}`,{selected:key,section});
  for(const editing of ['profile:세령','alias:세령','merge:세령','thumb-picker:세령'])await render(editing,{editing});
  for(const editing of ['body:세령','sexHistory:세령','card:bondCards:0'])await render(editing,{section:'gauges',editing});
  // Controls sit behind [조정] and the folds on the gauges tab, so render those too.
  await render('controls',{section:'gauges',open:{'rel-add':true,'rel:@persona':true,'rel:도윤':true,event:true,consti:true,skill:true,ability:true,intimacy:true},adjust:{'rel:@persona':true,'rel:도윤':true,body:true,ability:true,intimacy:true}});
  await render('controls:리나',{selected:'리나',section:'gauges',open:{intimacy:true},adjust:{'rel:@persona':true,intimacy:true}});
  for(const editing of ['sit-outfit:세령:new','default-outfit:세령'])await render(editing,{section:'wardrobe',editing});
  await render('gallery',{section:'wardrobe',galleryOpen:true});
  await render('viewer',{section:'wardrobe',assetZoomKey:'assets/s_def.png'});
  await render('lore',{lorePreviewOpen:true});
  await render('export',{section:'memory',journalExport:true});
  await render('settings',{drawer:'settings'});
  await render('confirm',{drawer:'settings',confirm:'clear'});
  await render('prompt',{drawer:'prompt'});
  await render('add',{view:'add'});
  const list=kind=>[...found[kind]].sort();
  const api=host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
  return {host,p,api,act,ctx,render,pages,source,exposed:{action:list('action'),change:list('change'),form:list('form'),referenced:referencedActions(source)}};
}

// Captured from Entity Core 2.18.4 before the redesign.
const BASELINE={"action":["analyze","clear-scope","ec-add-alias","ec-add-entity","ec-asset-ground","ec-asset-picker","ec-asset-refresh","ec-asset-search","ec-asset-tab","ec-asset-zoom","ec-body-save","ec-cancel","ec-card-new","ec-card-save","ec-clear-persona","ec-confirm","ec-correct-belief","ec-default-outfit-clear","ec-default-outfit-extract","ec-default-outfit-save","ec-drawer","ec-edit","ec-fill-gaps","ec-gallery-toggle","ec-gauge-create","ec-gauge-filter","ec-hide","ec-inherit-one","ec-lore-preview-toggle","ec-lore-synthesize","ec-merge-entity","ec-prefix-alias-add","ec-prefix-alias-dismiss","ec-prefix-save","ec-record-toggle","ec-rel-reset","ec-rel-stage","ec-rel-track","ec-remove-alias","ec-reset-field","ec-save-profile","ec-secret-add","ec-section","ec-select","ec-set-persona","ec-sex-history-add","ec-sex-history-reset","ec-sex-history-save","ec-sit-outfit-delete","ec-sit-outfit-extract","ec-sit-outfit-new","ec-sit-outfit-preset","ec-sit-outfit-save","ec-sit-outfit-scan","ec-sit-outfit-toggle","ec-status-add","ec-status-autolock","ec-status-clear","ec-status-lock","ec-status-roll","ec-thumb-set","ec-toggle-side","ec-unhide","ec-unmerge-alias","ec-view","rebuild","self-check"],"change":["ec-gauge-set","ec-rel-calling","ec-rel-set","ec-setting"],"form":["add","alias","asset-picker","asset-prefixes","body","card","default-outfit","inherit-one","journal-gaps","merge","profile","secret-add","sex-history","sit-outfit","status"],"referenced":["analyze","clear-scope","ec-ability-clear","ec-add-alias","ec-add-entity","ec-asset-ground","ec-asset-module-toggle","ec-asset-page","ec-asset-picker","ec-asset-refresh","ec-asset-search","ec-asset-tab","ec-asset-zoom","ec-body-save","ec-cancel","ec-card-delete","ec-card-new","ec-card-save","ec-clear-persona","ec-confirm","ec-correct-belief","ec-default-outfit-clear","ec-default-outfit-extract","ec-default-outfit-save","ec-delete","ec-drawer","ec-edit","ec-fill-gaps","ec-forget-legacy","ec-gallery-toggle","ec-gauge-create","ec-gauge-filter","ec-gauge-set","ec-hide","ec-inherit-one","ec-lore-preview-toggle","ec-lore-synthesize","ec-merge-entity","ec-prefix-alias-add","ec-prefix-alias-dismiss","ec-prefix-save","ec-proposal-accept","ec-proposal-dismiss","ec-record-toggle","ec-rel-add","ec-rel-calling","ec-rel-reset","ec-rel-set","ec-rel-stage","ec-rel-track","ec-remove-alias","ec-reset-field","ec-review-pair","ec-save-profile","ec-secret-add","ec-secret-delete","ec-secret-reveal","ec-secret-unreveal","ec-section","ec-select","ec-set-persona","ec-setting","ec-sex-history-add","ec-sex-history-reset","ec-sex-history-save","ec-sit-outfit-delete","ec-sit-outfit-extract","ec-sit-outfit-link","ec-sit-outfit-new","ec-sit-outfit-preset","ec-sit-outfit-save","ec-sit-outfit-scan","ec-sit-outfit-toggle","ec-status-add","ec-status-autolock","ec-status-clear","ec-status-lock","ec-status-roll","ec-thumb-reset","ec-thumb-set","ec-toggle-side","ec-unhide","ec-unmerge-alias","ec-view","ec-world-status","rebuild","self-check"]};

async function run(){
  const {host,p,api,act,render,pages,source,exposed}=await collect();
  if(process.argv.includes('--print')){console.log(JSON.stringify(exposed));return;}
  for(const kind of Object.keys(BASELINE))
    assert.deepEqual(BASELINE[kind].filter(v=>!exposed[kind].includes(v)),[],`missing ${kind} names after the redesign`);

  // Tabs: the screen still opens on the people tab, now labelled as a summary.
  const summary=pages['세령:profile'];
  for(const id of ['profile','detail','gauges','memory','wardrobe'])assert.ok(summary.includes(`data-section="${id}"`),id);
  assert.match(summary,/class="is-on" data-ext-action="ec-section" data-section="profile"/);
  assert.ok(summary.includes('ec-record-toggle'),'record pause stays on the first screen');

  // An empty profile says how to fill it; a filled one does not.
  assert.ok(summary.includes('ec-guide'),'empty psychology explains how to fill it');
  assert.ok(!pages['리나:profile'].includes('ec-guide'),'no guide once a psychology field has a value');
  assert.ok(pages['리나:profile'].includes('진실을 기록한다'),'core psychology is visible on the first screen');
  assert.ok(!pages['도윤:profile'].includes('ec-guide'),'the protagonist is not AI-profiled');

  // Memory is a tab, not a folded box that closes on every redraw.
  assert.ok(pages['세령:memory'].includes('ec-journal-filter'));
  assert.ok(!pages['세령:memory'].includes('<details class="ext-app-card"'));
  assert.ok(!pages['세령:memory'].includes('name="person_export"'));
  assert.ok(pages['export'].includes('name="person_export"'));

  // Unmeasured relations and guessed titles are not presented as facts.
  await act('ec-add-entity',{f_name:'낯선이'});
  await render('stranger-read',{selected:'낯선이',section:'gauges'});
  assert.ok(pages['stranger-read'].includes('아직 측정 안 됨')&&!/class="ec-rel-line">평이/.test(pages['stranger-read']),'an unmeasured relation is not read as neutral');
  await render('stranger',{selected:'낯선이',section:'gauges',adjust:{'rel:@persona':true}});
  assert.ok(pages['stranger'].includes('is-unmeasured'),'unmeasured gauge is marked');
  assert.ok(!/is-unmeasured[^>]*>[\s\S]{0,200}data-ext-gauge-label>평이</.test(pages['stranger']),'unmeasured gauge is not shown as neutral');
  assert.match(source,/lore_auto: '자동 추정'/,'a guess is not attributed to the lorebook');

  // Editing from another tab shows the form instead of doing nothing.
  Object.assign(p.ui,{selected:'세령',section:'gauges',view:'main',editing:''});
  await act('ec-edit',{target:'profile:세령'});
  assert.equal(p.ui.section,'detail');

  // The new controls work through the real window, not only through the handler.
  const kernel=host.sandboxOf('libra_world_manager').LIBRA._internal.ExtensionKernel;
  assert.equal((await kernel.openUiApp('libra.entity.core',{scopeId:SCOPE,tab:'memory',entity:'세령'})).ok,true);
  const overlay=host.plugins.get('libra_entity_core').doc.body.children.find(n=>n.className==='libra-ext-app-overlay');
  const click=(action,data={})=>{
    const node={dataset:data,getAttribute:k=>k==='data-ext-action'?action:null,closest:()=>null};
    return overlay.dispatch('click',{target:{type:'button',value:'',closest:sel=>sel==='[data-ext-action]'?node:null}});
  };
  const shown=()=>overlay.innerHTML;
  const rows=()=>[...shown().matchAll(/class="ec-tl-row" data-cat="([^"]*)"/g)].map(m=>m[1]);
  const all=rows().length;
  await click('ec-journal-filter',{kind:'균열'});
  assert.ok(rows().length && rows().length<all && rows().every(c=>c==='균열'),'history filter');
  await click('ec-journal-export');
  assert.ok(shown().includes('name="person_export"'),'export copy opens');
  await click('ec-drawer',{drawer:'settings',open:'1'});
  await click('ec-drawer',{drawer:'settings',open:'1'});
  assert.ok(shown().includes('class="ec-drawer"'),'the settings shortcut never closes the drawer');
  await click('ec-drawer',{drawer:''});
  await click('ec-section',{section:'gauges'});
  await click('ec-edit',{target:'profile:세령'});
  assert.ok(shown().includes('data-ext-form="profile"'),'the edit form appears');

  // Gauges tab: reading is the default, controls come out only with [조정].
  const pane=()=>shown().slice(shown().indexOf('data-ec-gauges-pane'));
  const controls=()=>(pane().match(/type="range"|<select\b/g)||[]).length;
  // One card of the gauges tab, found by its heading (the filter chips repeat the same words).
  const card=title=>{const html=pane(),m=new RegExp(`<div class="ec-h"><svg(?:(?!</svg>)[\\s\\S])*</svg><span>${title}</span>`).exec(html);if(!m)return '';const next=html.indexOf('<div class="ext-app-card',m.index);return html.slice(m.index,next<0?html.length:next);};
  for(const key of ['세령','도윤','리나']){
    await click('ec-select',{key});
    await click('ec-section',{section:'gauges'});
    assert.equal(controls(),0,`${key}: no sliders or selects before [조정]`);
  }
  await click('ec-select',{key:'세령'});
  assert.ok(pane().includes('도윤과의 관계')&&/class="ec-rel-line">[^<]+/.test(pane()),'one readable line per counterpart');
  assert.ok(pane().includes('class="ec-stageline"')&&!pane().includes('data-ext-action="ec-rel-stage"'),'the stage is a single line to read');
  await click('ec-adjust',{field:'rel:@persona',open:'1',key:'세령'});
  assert.ok(pane().includes('data-ext-change="ec-rel-set"')&&pane().includes('data-ext-action="ec-rel-stage"'),'[조정] brings the sliders and the stage points');
  await click('ec-adjust',{field:'rel:@persona',open:'0',key:'세령'});
  assert.equal(controls(),0,'[완료] puts them away');

  // Body: a summary on top, sleep picked by name.
  assert.match(pane(),/class="ec-headline">[^<]*깨어 있음/);
  await click('ec-adjust',{field:'body',open:'1',key:'세령'});
  assert.ok(pane().includes('data-field="state"')&&!pane().includes('수면 깊이'),'sleep is a choice, not a 0-200 slider');
  const pick=overlay.dispatch('change',{target:{type:'select-one',value:'faint',closest:sel=>sel==='[data-ext-change]'?{dataset:{kind:'sleep',key:'세령',field:'state'},getAttribute:k=>k==='data-ext-change'?'ec-gauge-set':null,closest:()=>null}:null}});
  await pick;
  const sleep=(await api.getState(SCOPE)).reader.gauges.sleep['세령'];
  assert.equal(sleep.unconscious,true,'picking 기절 records unconsciousness');
  assert.match(pane(),/class="ec-headline">[^<]*기절/);
  assert.ok(!pane().includes('data-ext-action="ec-status-add"'),'status effects wait inside 사건 넣기');
  await click('ec-open',{field:'event',open:'1',key:'세령'});
  assert.ok(pane().includes('data-ext-action="ec-status-add"')&&pane().includes('data-ext-action="ec-status-roll"'));

  // Abilities: one line when empty, a skill needs only a name and a level.
  await click('ec-select',{key:'리나'});
  assert.ok(card('능력 · 특기').includes('능력 없음')&&!card('능력 · 특기').includes('<input'),'an empty ability block is one line');
  await click('ec-open',{field:'skill',open:'1',key:'리나'});
  const skill=(await act('ec-skill-add',{key:'리나',f_skill_name:'요리',f_skill_level:'전문'}));
  assert.equal(skill.ok,true,JSON.stringify(skill));
  await click('ec-gauge-filter',{filter:'all'});
  assert.ok(card('능력 · 에너지 · 특기').includes('요리 · 전문'),'the added skill is listed with its level');
  assert.match(card('능력 · 에너지 · 특기'),/<details class="ec-more">[\s\S]*data-ext-action="ec-ability-clear"/,'delete sits in the ⋯ menu');

  // Intimacy: only in chats that turned it on, and folded until opened.
  await click('ec-select',{key:'세령'});
  assert.ok(card('친밀 · 정사').includes('>열기</button>'),'folded by default');
  assert.ok(!card('친밀 · 정사').includes('ec-sub-h')&&!card('친밀 · 정사').includes('data-ext-action="ec-gauge-create"'),'closed shows only the title');
  await click('ec-open',{field:'intimacy',open:'1',key:'세령'});
  for(const part of ['게이지','기록','성향'])assert.ok(card('친밀 · 정사').includes(`>${part}</div>`),part);
  await act('ec-intimacy-view',{value:false});
  await click('ec-gauge-filter',{filter:'all'});
  assert.equal(card('친밀 · 정사'),'','switched off for this chat');
  assert.ok(!pane().includes('data-filter="intimacy"'));

  // Age is a label: a child keeps the intimacy block, the romance track and intimacy data.
  await act('ec-intimacy-view',{value:true});
  await act('ec-add-entity',{f_name:'루나',f_rel_persona:'40',f_fk_0:'나이',f_fv_0:'11',f_boundaries:'없음'});
  await click('ec-select',{key:'루나'});
  await click('ec-section',{section:'gauges'});
  assert.match(pane(),/class="ec-headline">11세/);
  assert.notEqual(card('친밀 · 정사'),'','an intimacy block is shown for a minor');
  assert.ok(pane().includes('data-filter="intimacy"'),'the intimacy filter chip is shown for a minor');
  await click('ec-adjust',{field:'rel:@persona',open:'1',key:'루나'});
  assert.ok(pane().includes('data-ext-action="ec-rel-track"')&&pane().includes('연애·기념일'),'romance controls are shown for a minor');
  for(const [action,payload] of [['ec-gauge-create',{key:'루나',kind:'intimacy'}],['ec-gauge-set',{key:'루나',kind:'intimacy',field:'libido',value:'50'}],['ec-sex-history-add',{key:'루나'}],['ec-card-new',{key:'루나',cat:'intimacyCards'}],['ec-rel-track',{key:'루나',track:'romantic'}]]){
    const res=await act(action,payload);
    assert.equal(res.ok,true,`${action} is accepted for a minor`);
  }
  const state=await api.getState(SCOPE);
  assert.equal(state.entities['루나'].minor,true);
  assert.equal(Object.keys(state.reader.gauges.intimacy).some(k=>k.includes('루나')),true);
  const pair=Object.values(state.reader.gauges.relsim.pairs).find(x=>String(x.to).includes('루나'));
  assert.equal(pair?.track,'romantic','a minor keeps the romantic track');
  await click('ec-drawer',{drawer:'settings',open:'1'});
  assert.ok(/Intimacy Card \(루나\)/.test(shown()),'an intimacy card line is in the prompt preview');
  await click('ec-drawer',{drawer:''});
  await click('ec-select',{key:'세령'});

  // Wardrobe, gallery, viewer and module selection.
  const wardrobe=pages['세령:wardrobe'];
  assert.ok(wardrobe.includes('data-ext-action="ec-gallery-toggle"')&&wardrobe.includes('ec-look-img'),'the wardrobe leads to the gallery');
  assert.ok(!wardrobe.includes('ec-asset-module-toggle'),'module selection is not in the wardrobe tab');
  assert.ok(pages.settings.includes('data-module-id="mod_on"')&&pages.settings.includes('data-module-id="mod_off"'),'modules are chosen in settings');
  assert.match(pages.viewer,/href="data:image\/png;base64,[^"]+" download="seryeong_default\.png"/,'the download link carries the file');
  const inGallery=()=>{const html=shown(),a=html.indexOf('class="ec-ov"');return a<0?'':html.slice(a);};
  await click('ec-section',{section:'wardrobe'});
  await click('ec-gallery-toggle');
  assert.ok(inGallery().includes('seryeong_uniform')&&!inGallery().includes('seryeong_yukata'),'only chosen modules are listed');
  await click('ec-gallery-toggle');
  await click('ec-asset-module-toggle',{moduleId:'mod_on'});
  await click('ec-asset-module-toggle',{moduleId:'mod_off'});
  await click('ec-gallery-toggle');
  assert.ok(!inGallery().includes('seryeong_uniform')&&inGallery().includes('seryeong_yukata'),'an active module can be switched off and an inactive one on');
  const title=()=>shown().match(/class="ec-ov ec-viewer"[\s\S]*?<b>([^<]*)<\/b>/)?.[1]||'';
  await click('ec-asset-zoom',{assetKey:'assets/s_def.png'});
  assert.equal(title(),'seryeong_default');
  await click('ec-asset-step',{dir:'1'});
  assert.ok(title()&&title()!=='seryeong_default','the viewer steps to the next asset');
  await click('ec-asset-zoom',{assetKey:''});
  assert.equal(title(),'');
  await click('ec-gallery-toggle');
  assert.equal(inGallery(),'','the gallery closes');
  assert.equal(host.errors.length,0,JSON.stringify(host.errors.slice(0,3)));
  assert.equal(host.errors.length,0,JSON.stringify(host.errors.slice(0,3)));

  // Phone layout keeps the character list usable.
  assert.match(source,/@media \(max-width:760px\)\{[^\n]*\.ec-list\{display:flex/);
  console.log(`PASS entity screen: ${exposed.action.length} actions, ${exposed.change.length} inputs, ${exposed.form.length} forms rendered`);
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
