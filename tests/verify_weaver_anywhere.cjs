const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const src=fs.readFileSync(require.resolve('../extensions/libra_game_weaver.js'),'utf8');
const take=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const css=take('const GW_RESPONSIVE_UI_CSS = `','const ensureGwResponsiveStyle').split('`')[1];
const controller=take('  const gwEscapeHtml =','  function createQuickEntryManager');
const hook=take('        onToggleAnywhere: () =>','        onOpenPlace:');
const folder=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'weaver-toggle-'));
const file=path.join(folder,'test.html');
const stage=`<!doctype html><meta charset="utf-8"><style>body{height:100vh;margin:0}${css}</style><body><script>
const textOf=x=>String(x??''),ensureArray=x=>Array.isArray(x)?x:[],clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
${controller}
try {
 const session={anywhere:false,place:{name:'후문 거리 파스타 집 안쪽 창가 테이블',people:6,attention:85}};
 const busy=false,scopeId='test',saved=[],saveStageSession=(_,s)=>saved.push(s.anywhere);
 const ui=createCompactStageController(document.body,{${hook}});
 const allTactics=['교류','전투','교류'].map((group,i)=>({id:'t'+i,label:['인사','방어','웃기'][i],group,role:'safe'}));
 const gauges=['주도','위험','열기','교감','체력','주목도','절정'].map(label=>({label,pct:40}));
 const syncCompactUi=()=>ui.render({...session,gauges,allTactics,tactics:[]});
 syncCompactUi();
 const buttons=()=>[...document.querySelectorAll('[data-anywhere]')];
 const visible=buttons().filter(b=>b.offsetWidth);
 if(visible.length!==1) throw Error('visible buttons '+visible.length);
 const b=visible[0],r=b.getBoundingClientRect();
 if(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)!==b || r.right>innerWidth || r.left<0) throw Error('covered '+JSON.stringify(r));
 b.click();
 if(!session.anywhere || buttons().some(x=>x.getAttribute('aria-pressed')!=='true') || document.querySelector('.gw-place-pop.is-open')) throw Error('HUD click');
 const q=sel=>document.querySelector(sel);
 q('[data-tab="detail"]').click();
 if(!q('[data-slot="hud-bars"]').offsetHeight || document.querySelectorAll('[data-gauge]').length<7) throw Error('missing gauges');
 const groups=()=>[...document.querySelectorAll('[data-tactic-section]')].filter(el=>!el.hidden);
 if(groups().length!==2 || groups()[0].querySelectorAll('[data-tactic-id]').length!==2) throw Error('groups');
 q('[data-action-group="전투"]').click();
 if(groups().length!==1 || !groups()[0].textContent.includes('방어')) throw Error('filter');
 q('[data-action-group="전체"]').click();
 q('[data-search-actions]').value='인사';
 q('[data-search-actions]').dispatchEvent(new Event('input',{bubbles:true}));
 if(groups().length!==1 || groups()[0].querySelector('small').textContent!=='1') throw Error('search');
 const esc=gwEscapeHtml,placeAttentionLevel=()=>({label:'높음'}),placeOptions=()=>['집','공원','번화가','산책하기 좋은 곳'];
 const GW_CORE_V4={tacticById:id=>({label:id,deltas:{attention:-10}}),blockedReason:()=>'',stealthChance:()=>45};
 Object.assign(session,{activeNpc:'나리',actorIntimacy:{},cast:['나리','보라'],unified:{facts:{}}});
 ${take('      const buildPlaceSheetHtml =','      const buildCompactStatusExtraHtml =')}
 ui.openPlace(buildPlaceSheetHtml());
 const panel=q('.gw-place-pop');
 if(panel.scrollWidth>panel.clientWidth+1 || !q('[data-place-move]')) throw Error('place overflow');
 if(q('[data-place-input]').getBoundingClientRect().bottom>=q('[data-place-quick]').getBoundingClientRect().top) throw Error('overlap');
 document.querySelector('.gw-place-pop [data-anywhere]').click();
 if(session.anywhere || buttons().some(x=>x.getAttribute('aria-pressed')!=='false') || saved.join(',')!=='true,false') throw Error('panel sync');
 document.body.textContent='PASS '+innerWidth;
} catch(e){document.body.textContent='FAIL '+e.stack}
</script>`;
const doc=stage.replaceAll('&','&amp;').replaceAll('"','&quot;');
for(const width of [390,1101,1440]){
 fs.writeFileSync(file,`<!doctype html><meta charset="utf-8"><body><iframe width="${width}" height="800" srcdoc="${doc}"
   onload="document.body.textContent=this.contentDocument.body.textContent"></iframe></body>`);
 const output=execFileSync(process.argv[2]||'C:/Program Files/Google/Chrome/Application/chrome.exe',
 ['--headless','--disable-gpu','--no-first-run','--user-data-dir='+path.join(folder,'profile'),'--window-size=1550,900','--dump-dom',require('node:url').pathToFileURL(file).href],
 {encoding:'utf8',maxBuffer:4000000,timeout:20000,windowsHide:true});
 const body=output.split('<body>').at(-1).split('</body>')[0];
 assert.equal(body,'PASS '+width,body.slice(0,300));
 console.log(body);
}
