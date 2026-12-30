// Run with node tests/verify_weaver_portrait.cjs [path to Chromium].
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname,'../extensions/libra_game_weaver.js'),'utf8');
const extract = (start,end) => src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const js = extract('  function locatePortraitPart','  class MultiStage') +
  extract('    const portraitAligner =','    const imageSizeOf =');
async function testPortrait() {
  function assertFixed(actor){
    const surface=actor.surface;
    const src=actor.baseEl.src;
    actor.setPointer(1,-1);
    actor.setIntimacy({active:true,pace:1,intensity:1});
    for(let i=0;i<90;i++){
      actor.update(1/30,true,false);
      if(!surface.fixed || actor.baseEl.src!==src || actor.baseEl.style.visibility==='hidden' ||
        surface.canvas.style.display!=='none' || actor.cam.style.transform!=='none') throw Error('background drift');
    }
  }
  // Unregistered faces, varying roll, palette, eye geometry and occlusion.
  function drawFace(angle,skin,iris,lip,shape,cover=''){
    const c=document.createElement('canvas');c.width=256;c.height=300;
    const g=c.getContext('2d');
    g.save();g.translate(128,124);g.rotate(angle);
    g.fillStyle=skin;g.beginPath();g.ellipse(0,0,94,108,0,0,Math.PI*2);g.fill();
    g.fillStyle=iris;
    for(const x of [-34,34]){
      if(cover==='left' && x<0)continue;
      g.beginPath();g.ellipse(x,0,shape,cover==='closed'?3:7,0,0,Math.PI*2);g.fill();
    }
    if(lip){g.fillStyle=lip;g.fillRect(-10,40,20,3);}
    if(cover==='mouth'){g.fillStyle='#343854';g.fillRect(-42,30,84,36);}
    g.restore();
    const r=portraitLandmarks(g,256,300);
    return {g,r};
  }
  for(const a of [-.55,-.28,0,.32,.58]){
    for(const colors of [['#ffdbbf','#4b3529','#a54944',11],['#a87661','#22151d','#592f34',9],['#dddddd','#303030','#555555',12],['#ffdeb8','#2459a4','#974d45',8]]){
      const {r}=drawFace(a,...colors);
      if(r?.eyes.length!==2 || !r.mouth)throw Error('unregistered '+[a,colors[0],r?.eyes.length,r?.mouth?.confidence]);
      const points=[...r.eyes,r.mouth];
      [[-34,0],[34,0],[0,41]].forEach(([x,y],i)=>{
        if(Math.hypot(points[i].x-128-x*Math.cos(a)+y*Math.sin(a),points[i].y-124-y*Math.cos(a)-x*Math.sin(a))>4)
          throw Error('rotated landmark drift '+[a,i]);
      });
    }
  }
  for(const cover of ['mouth','']){
    const {g,r}=drawFace(.25,'#f6ceb0','#2c2030','#efc8ad',10,cover);
    if(!r?.eyes.length || r.mouth)throw Error('unreliable lips accepted or eyes lost');
    const before=g.canvas.toDataURL();
    animatePortrait(g,r,0,1,'neutral');
    if(before!==g.canvas.toDataURL())throw Error('low confidence speech');
  }
  if(drawFace(0,'#ffcda8','#f6c5a0','#b24b43',9).r?.eyes.length)throw Error('low contrast eyes');
  if(drawFace(0,'#ffcda8','#312423',null,9,'left').r?.eyes.length)throw Error('unpaired mark');
  {
    const {g,r}=drawFace(0,'#ffd4ba','#302328','#832830',11,'closed');
    if(!r?.mouth || r.eyes.length)throw Error('closed eyes must not disable speech');
    const before=g.canvas.toDataURL();
    animatePortrait(g,r,1,0,'neutral');
    if(before!==g.canvas.toDataURL())throw Error('low confidence blink');
    animatePortrait(g,r,0,1,'neutral');
    if(before===g.canvas.toDataURL())throw Error('mouth did not move independently');
  }
  if(sideUrl){
    const img=new Image();await new Promise(ok=>{img.onload=ok;img.src=sideUrl;});
    const ear=document.createElement('canvas');
    ear.width=240;ear.height=300;
    const pen=ear.getContext('2d');
    pen.drawImage(img,247,122,120,150,0,0,240,300);
    if(portraitLandmarks(pen,240,300))throw Error('ear alone triggered blink');
    for(const [l,t,w,h] of [[0,0,592,486],[20,17,567,469],[206,44,279,254]])
      for(const width of [420,512,768]) for(const mirror of [false,true]){
        const c=document.createElement('canvas'),s=width/w;
        c.width=width;c.height=Math.round(h*s);
        const ctx=c.getContext('2d');
        if(mirror){ctx.translate(width,0);ctx.scale(-1,1);}
        ctx.drawImage(img,l,t,w,h,0,0,width,c.height);
        ctx.resetTransform();
        const r=portraitLandmarks(ctx,width,c.height);
        const x=(mirror?w-399+l:399-l)*s,y=(200-t)*s;
        if(r?.eyes.length!==1 || Math.hypot(r.eyes[0].x-x,r.eyes[0].y-y)>4*s)
          throw Error('side '+[l,width,mirror]+' '+JSON.stringify(r?.eyes.map(e=>[e.x/s,e.y/s])));
        const pixels=()=>ctx.getImageData(0,0,width,c.height).data;
        const before=pixels();animatePortrait(ctx,r,1,0,'neutral');
        const after=pixels();let count=0;
        for(let i=0;i<before.length;i+=4)if(before[i+1]!==after[i+1]){
          if(Math.hypot((i/4)%width-x,Math.floor(i/4/width)-y)>26*s)throw Error('off-eye blink '+[l,width,mirror,r.d/s,r.slope]);
          count++;
        }
        if(count<50*s*s)throw Error('no blink');
      }
  }
  if(restingUrl){
    const img=new Image();
    await new Promise(ok=>{img.onload=ok;img.src=restingUrl;});
    for(const w of [420,512,768]){
      const base=document.createElement('canvas'),s=w/571;
      base.width=w;base.height=Math.round(856*s);
      base.getContext('2d').drawImage(img,0,0,w,base.height);
      const stage=new CompositeStage(document.createElement('div'),document);
      await stage.load({baseUrl:base.toDataURL(),motionRig:true});
      if(!stage.baseEl.complete) await new Promise(ok=>stage.baseEl.onload=ok);
      stage.phase=0;stage.nextBlink=10;stage.time=0;stage.update(.01,true,false);
      const surf=stage.surface;
      if(surf.fixed){assertFixed(stage);stage.destroy();continue;}
      if(surf?.rig?.profile!=='resting-headband')throw Error('missing resting pose '+w);
      const frame=()=>surf.ctx.getImageData(0,0,w,base.height).data;
      const first=frame();
      stage.time=.9;stage.update(.01,true,false);
      const second=frame();
      function changes(a,b,x,y,r){
        let n=0;
        for(let j=Math.round((y-r)*s);j<(y+r)*s;j++)for(let i=Math.round((x-r)*s);i<(x+r)*s;i++){
          const p=(j*w+i)*4+1;
          if(Math.abs(a[p]-b[p])>3)n++;
        }
        return n;
      }
      for(const [x,y] of [[160,570],[390,567],[454,621],[202,692],[284,642]])
        if(changes(first,second,x,y,25)<4)throw Error('static '+[w,x,y]);
      for(const [x,y] of [[48,122],[276,252],[191,768],[329,782],[520,754]])
        if(changes(first,second,x,y,23))throw Error('drift '+[w,x,y]);
      if(stage.cam.style.transform!=='none')throw Error('camera drift');
      stage.lid=1;surf.draw(stage,Math.sin(stage.time*1.72),0,1);
      const closed=frame();
      for(const [x,y] of [[202,692],[284,642]])if(changes(second,closed,x,y,16)<15)throw Error('lid');
      stage.lid=0;stage.currentEmotion='shy';stage.aperture=.9;
      surf.draw(stage,Math.sin(stage.time*1.72),0,1);
      const speaking=frame();
      if(changes(second,speaking,271,720,12)<5 || changes(second,speaking,208,716,12)<5)
        throw Error('missing speech or expression '+JSON.stringify([w,surf.rig.mouth,surf.rig.eyes.map(e=>e.confidence)]));
      stage.pointer.x=1;
      surf.draw(stage,Math.sin(stage.time*1.72),0,1);
      if(changes(speaking,frame(),284,642,10)<5)throw Error('missing gaze');
      stage.destroy();
    }
  }
  if (tilted) {
    const img=new Image();await new Promise(ok=>{img.onload=ok;img.src=tilted;});
    for(const [left,top,width,height] of [[0,0,628,895],[26,41,575,840],[20,41,585,840]]) {
      for(const w of [420,512,768]) {
        const c=document.createElement('canvas'),s=w/width;
        c.width=w;c.height=Math.round(height*s);
        const ctx=c.getContext('2d');
        ctx.drawImage(img,left,top,width,height,0,0,w,c.height);
        const r=portraitLandmarks(ctx,w,c.height);
        const expected=[[288,190],[368,212]].map(([x,y])=>[(x-left)*s,(y-top)*s]);
        if(!r || r.eyes.some(({x,y},i)=>Math.hypot(x-expected[i][0],y-expected[i][1])>5*s))
          throw Error('tilted '+[left,w]+' '+JSON.stringify(r?.eyes.map(e=>[e.x,e.y])));
        const pixels=()=>ctx.getImageData(0,0,w,c.height).data;
        const before=pixels(),counts=[0,0];
        animatePortrait(ctx,r,1,0,'neutral');
        const after=pixels();
        for(let p=0;p<w*c.height;p++) if(Math.abs(after[p*4+1]-before[p*4+1])>20) {
          const i=expected.findIndex(([x,y])=>Math.hypot(p%w-x,Math.floor(p/w)-y)<33*s);
          if(i<0) throw Error('blink outside eyes');
          counts[i]++;
        }
        if(counts.some(n=>n<25)) throw Error('missing blink');
      }
    }
  }
  if (covered) {
    const src=new Image();await new Promise(ok=>{src.onload=ok;src.src=covered;});
    for(const w of [579,512,420,768]){
      const c=document.createElement('canvas');c.width=w;c.height=Math.round(w*841/579);
      const ctx=c.getContext('2d');ctx.drawImage(src,4,12,579,841,0,0,w,c.height);
      const rig=portraitLandmarks(ctx,w,c.height);
      if(!rig || rig.mouth)throw Error('covered '+w+' '+JSON.stringify(rig,(k,v)=>k==='fringe'?undefined:v).slice(0,230));
    }
  }
  if (poses.length) {
    const actor=new CompositeStage(document.createElement('div'),document);
    await actor.load({baseUrl:poses[0][1],motionRig:true});
    const results=[],signatures={};
    const sheet=document.createElement('canvas');sheet.width=550;sheet.height=21*64;
    const pen=sheet.getContext('2d');
    for(const [name,url] of poses) {
      await actor.setBase(url);
      if(!actor.baseEl.complete)await new Promise((ok,fail)=>{actor.baseEl.onload=ok;actor.baseEl.onerror=fail;});
      actor.setTalking(false);actor.nextBlink=actor.time+2;
      actor.update(.04,true,false);
      const s=actor.surface,r=s.rig || portraitLandmarks(s.paint,s.buffer.width,s.buffer.height);
      if(!s.key || s.url!==url) throw Error(name+' stale base');
      if(r?.profile!==name)throw Error('profile '+name+' '+r?.profile);
      const scaled=document.createElement('canvas');
      scaled.width=512;scaled.height=748;
      const small=scaled.getContext('2d');
      small.drawImage(actor.baseEl,0,0,512,748);
      if(portraitLandmarks(small,512,748)?.profile!==name)throw Error(name+' resized profile');
      const k=s.canvas.width/832;
      signatures[name]=poseSignature(s.paint.getImageData(0,0,s.canvas.width,s.canvas.height).data,s.canvas.width,s.canvas.height);
      const sample=i=>{
        pen.drawImage(s.canvas,210*k,120*k,370*k,270*k,i*150,results.length*64,91,64);
        return s.ctx.getImageData(0,0,s.canvas.width,s.canvas.height*.35).data;
      };
      const diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>20)n++;return n;};
      actor.lid=0;actor.aperture=0;s.draw(actor,0,0,0);
      const rest=sample(0);
      actor.lid=1;s.draw(actor,0,0,0);
      const blink=diff(rest,sample(1));
      actor.lid=0;actor.setTalking(true);actor.update(.08,true,false);actor.time-=.08;s.draw(actor,0,0,0);
      const lips=diff(rest,sample(2));
      if(lips || blink)throw Error(name+' facial movement '+blink+' '+lips);
      pen.fillText(name,460,results.length*64+32);
      const pt=p=>p?[Math.round(p.x/k),Math.round(p.y/k)].join(','):'-';
      results.push([name,...(r?.eyes||[]).map(pt),pt(r?.mouth),blink,lips].join(' '));
    }
    document.body.textContent=JSON.stringify({results,signatures})+'|'+sheet.toDataURL();
    return;
  }
  if (walking) {
    const img=new Image();
    await new Promise(ok=>{img.onload=ok;img.src=walking;});
    for (const width of [584,512,420]) {
      const crop=document.createElement('canvas');crop.width=width;crop.height=Math.round(width*854/584);
      crop.getContext('2d').drawImage(img,738,49,584,854,0,0,width,crop.height);
      const a=new CompositeStage(document.createElement('div'),document);
      await a.load({baseUrl:crop.toDataURL(),motionRig:true});
      if(!a.baseEl.complete)await new Promise(ok=>a.baseEl.onload=ok);
      a.update(.016,true,false);
      if(a.surface.fixed){assertFixed(a);continue;}
      const rig=a.surface.rig,k=width/584;
      if(!rig?.mouth || Math.hypot(rig.mouth.x/k-316,rig.mouth.y/k-215)>4)
        throw Error(width+' mouth '+JSON.stringify(rig,(key,value)=>key==='fringe'?undefined:value));
      const sample=()=>a.surface.canvas.getContext('2d').getImageData(311*k,216*k,10*k,6*k).data.filter((v,i)=>i%4===1 && v<140).length;
      const rest=sample();
      a.setTalking(true);a.update(.08,true,false);
      if(Math.abs(sample()-rest)>4) throw Error(width+' unexpected lip movement');
      a.setTalking(false);a.update(.04,true,false);
      if(sample()>rest+3) throw Error('speech did not stop');
      const regions=[[135,550,112,216],[248,390,145,154],[224,776,223,66]];
      const sampleBody=()=>regions.map(rect=>a.surface.ctx.getImageData(...rect.map(v=>Math.round(v*k))).data);
      a.time=0;a.surface.draw(a,0,0,1);
      const pose=sampleBody();
      a.time=1.3;a.surface.draw(a,0,0,1);
      sampleBody().forEach((bytes,i)=>{
        let changed=0;
        for(let j=0;j<bytes.length;j+=4)if(Math.abs(bytes[j]-pose[i][j])>15)changed++;
        if(changed<20)throw Error('static body region '+i);
      });
      a.setTalking(true);a.speechEnd=a.time+.4;a.update(.45,true,false);
      if(a.talking || a.aperture) throw Error('speech did not expire');
    }
  }
  if (scene) {
    const src=new Image();await new Promise(ok=>{src.onload=ok;src.src=scene;});
    for(const [name,x,y,w,h,centers] of [
      ['Yumin',28,134,490,740,[[250,320],[315,302]]],
      ['Bora',560,131,510,730,[[798,269],[855,252]]]
    ]) for(const scale of [1,.75,1.5,512/w]) {
      const crop=document.createElement('canvas');
      crop.width=w*scale;crop.height=h*scale;
      crop.getContext('2d').drawImage(src,x,y,w,h,0,0,crop.width,crop.height);
      const actor=new CompositeStage(document.createElement('div'),document);
      await actor.load({baseUrl:crop.toDataURL(),motionRig:true});
      if(!actor.baseEl.complete) await new Promise(ok=>actor.baseEl.onload=ok);actor.update(.01,true,false);
      if(actor.surface.fixed){assertFixed(actor);continue;}
      const rig=actor.surface.rig || portraitLandmarks(actor.surface.paint,actor.surface.buffer.width,actor.surface.buffer.height);
      const label=name+' '+scale;
      if(!rig) throw Error(label+' missing eyes');
      const sample=()=>centers.map(([px,py],i)=>{
        const ex=(px-x)*scale,ey=(py-y)*scale;
        if(Math.hypot(rig.eyes[i].x-ex,rig.eyes[i].y-ey)>4*scale) throw Error(label+' misplaced eye '+JSON.stringify([rig.eyes[i].x,rig.eyes[i].y]));
        const data=actor.surface.canvas.getContext('2d').getImageData((ex-crop.width/2)*.97+crop.width/2-15*scale,ey-11*scale,30*scale,22*scale).data;
        let n=0;
        for(let j=0;j<data.length;j+=4) if(data[j+2]-data[j]>30 ||
          (name==='Bora' && data[j+2]>200 && Math.abs(data[j]-data[j+2])<18)) n++;
        return n;
      });
      const open=sample();actor.nextBlink=actor.time;actor.update(.06,true,false);
      const shut=sample();actor.update(.18,true,false);const again=sample();
      if(open.some((n,i)=>n<5 || shut[i]<n*.65 || again[i]<n*.65)) throw Error(label+' blink '+JSON.stringify({open,shut,again}));
    }
  }
  const c=document.createElement('canvas');
  c.width=192; c.height=288;
  const g=c.getContext('2d');
  g.fillStyle='#426da5'; g.fillRect(44,106,100,180);
  g.fillStyle='#533869'; g.fillRect(48,16,96,96);
  g.fillStyle='#fac981'; g.fillRect(56,44,80,60);
  g.fillStyle='#24305b'; g.fillRect(64,64,20,10); g.fillRect(108,64,20,10);
  const url=c.toDataURL(), tile=document.createElement('canvas');
  tile.width=tile.height=96;
  const t=tile.getContext('2d');
  t.drawImage(c,48,16,96,96,0,0,96,96);
  t.fillStyle='red'; t.fillRect(36,74,24,6);
  const patch=await portraitAligner(url)(tile.toDataURL(),'happy');
  if(!patch) throw Error('missing alignment');
  t.fillStyle='#fac981';t.fillRect(8,88,80,7);
  t.fillStyle='#442233';t.fillRect(8,94,80,2);
  if(await portraitAligner(url)(tile.toDataURL(),'happy')) throw Error('displaced jaw accepted');
  t.fillStyle='lime'; t.fillRect(0,0,96,96);
  if(await portraitAligner(url)(tile.toDataURL(),'happy')) throw Error('unmatched crop accepted');
  const room=document.createElement('canvas');
  room.width=c.width;room.height=c.height;
  const wall=room.getContext('2d');
  wall.fillStyle='#f8f5f6';wall.fillRect(0,0,192,288);wall.drawImage(c,0,0);
  const plain=new CompositeStage(document.createElement('div'),document);
  await plain.load({baseUrl:room.toDataURL(),motionRig:true});
  await plain.baseEl.decode();
  plain.update(.016,true,false);
  if(plain.surface.fixed || plain.surface.canvas.style.display==='none')throw Error('flat white portrait frozen');
  plain.destroy();
  wall.fillStyle='#dbba88';wall.fillRect(0,0,192,288);wall.drawImage(c,0,0);
  for(const background of [room.toDataURL(),backgroundUrl].filter(Boolean)){
    const still=new CompositeStage(document.createElement('div'),document);
    await still.load({baseUrl:background,motionRig:true});
    await still.baseEl.decode();
    assertFixed(still);
    await still.setBase(url);
    still.update(.016,true,false);
    if(still.surface.fixed || still.surface.canvas.style.display==='none')throw Error('transparent motion not restored');
    await still.setBase(background);
    assertFixed(still);
    still.destroy();
  }
  const s=new CompositeStage(document.createElement('div'),document);
  await s.load({baseUrl:url,motionRig:true,faceUrls:{happy:patch},alignedUrls:[patch]});
  s.currentEmotion='happy'; s._syncFace();
  await Promise.all([s.baseEl,...s.faceEls.values()].map(el=>el.decode()));
  s.update(.016,true,false);
  const img=s.surface.canvas;
  const px=(x,y)=>img.getContext('2d').getImageData(x,y,1,1).data.join(',');
  const mouth=px(96,93),body=px(96,220);
  // Feathered edges blend with the base, so check red dominance instead of exact 255,0,0.
  const mm=mouth.split(',').map(Number);
  if(!(mm[0]>200 && mm[1]<80 && mm[2]<80) || !body.startsWith('66,109,165')) throw Error(mouth+' '+body);
  const before=img.toDataURL();
  s.setPointer(1,1); s.update(.3,true,false);
  if(img.toDataURL()===before) throw Error('static');
  s.update(.1,true,true);
  if(s.baseEl.style.visibility==='hidden') throw Error('reduced motion');
  g.fillStyle='#fac981';g.fillRect(56,44,80,60);
  g.fillStyle='#392821';g.fillRect(67,64,14,10);g.fillRect(111,64,14,10);
  g.fillRect(90,93,12,2);
  const dark=new CompositeStage(document.createElement('div'),document);
  await dark.load({baseUrl:c.toDataURL(),motionRig:true});
  await dark.baseEl.decode();
  dark.update(.01,true,false);
  if(!dark.surface.rig) throw Error('dark eyes not detected');
  const renderStill=()=>{
    dark.surface.draw(dark,0,0,0);
    return dark.surface.canvas.toDataURL();
  };
  const still=renderStill();
  dark.lid=1;
  if(renderStill()!==still) throw Error('synthetic blink');
  dark.lid=0;dark.aperture=1;
  if(renderStill()!==still) throw Error('synthetic mouth');
  dark.aperture=0;dark.currentEmotion='shy';
  if(renderStill()!==still) throw Error('synthetic expression');
  dark.surface.draw(dark,1,0,0);
  const inhale=dark.surface.canvas.toDataURL();
  dark.surface.draw(dark,-1,0,0);
  if(inhale===dark.surface.canvas.toDataURL()) throw Error('static breathing');
  dark.setIntimacy({active:true,pace:.5,intensity:1,position:'standing'});
  const heights=[];
  for(let i=0;i<120;i++){
    dark.update(1/60,true,false);
    heights.push(dark.bodyRise);
  }
  if(Math.min(...heights)>-.009 || Math.max(...heights)<.009) throw Error('vertical motion');
  const phaseBefore=dark.rhythmPhase;
  dark.setIntimacy({active:true,pace:1});
  dark.update(1/60,true,false);
  if(Math.abs(Math.sin(dark.rhythmPhase-phaseBefore)-Math.sin(1.65*Math.PI/30))>1e-6) throw Error('pace discontinuity');
  dark.setIntimacy({active:false});
  for(let i=0;i<60;i++) dark.update(1/60,true,false);
  if(!dark.surface?.key || Math.abs(dark.shoulderRise)>.0001) throw Error('motion did not settle');
  const oldBase=dark.baseEl;
  const late=dark.setBase(patch);
  if(dark.baseEl!==oldBase) throw Error('frame cleared before decode');
  await dark.setBase(oldBase.src);
  if(await late || dark.baseEl!==oldBase) throw Error('stale asset swap');
  if(!await dark.setBase(patch) || dark.baseEl.src!==patch) throw Error('asset did not switch');
  if (portrait) {
    const original=new Image();
    await new Promise((ok,fail)=>{original.onload=ok;original.onerror=fail;original.src=portrait;});
    const small=document.createElement('canvas');small.width=512;small.height=748;
    const scaled=small.getContext('2d');scaled.drawImage(original,0,0,512,748);
    if(!portraitLandmarks(scaled,512,748))throw Error('resized landmark detection failed');
    const aligned=document.createElement('canvas');aligned.width=aligned.height=320;
    aligned.getContext('2d').drawImage(original,240,40,320,320,0,0,320,320);
    aligned.getContext('2d').fillStyle='#743843';
    aligned.getContext('2d').fillRect(160,266,22,5);
    if(!await portraitAligner(portrait)(aligned.toDataURL(),'neutral'))throw Error('matching face rejected');
    if(screenUrl){
      const screenImg=new Image();
      await new Promise((ok,fail)=>{screenImg.onload=ok;screenImg.onerror=fail;screenImg.src=screenUrl;});
      const crop=document.createElement('canvas');crop.width=1060;crop.height=1100;
      crop.getContext('2d').drawImage(screenImg,992,148,1060,1100,0,0,1060,1100);
      if (brokenUrl) {
        const bad=new Image();
        await new Promise((ok,fail)=>{bad.onload=ok;bad.onerror=fail;bad.src=brokenUrl;});
        const actorCrop=document.createElement('canvas');
        actorCrop.width=818;actorCrop.height=1230;
        actorCrop.getContext('2d').drawImage(bad,1156,99,818,1230,0,0,818,1230);
        const overlay=portraitAligner(actorCrop.toDataURL());
        if(await overlay(crop.toDataURL(),'angry')) throw Error('duplicate face over misaligned jaw');
      }
      if(await portraitAligner(portrait)(crop.toDataURL(),'angry')) throw Error('wrong pose overlaid');
    }
    const actor=new CompositeStage(document.createElement('div'),document);
    await actor.load({baseUrl:portrait,motionRig:true});
    if (!actor.baseEl.complete) await new Promise(resolve=>actor.baseEl.onload=resolve);
    actor.update(.01,true,false);
    const rig=actor.surface.rig;
    if (!rig) throw Error('No facial landmarks');
    const sheet=document.createElement('canvas');
    sheet.width=900;sheet.height=180;
    const capture=i=>sheet.getContext('2d').drawImage(actor.surface.buffer,258,166,300,180,i*300,0,300,180);
    capture(0);
    actor.nextBlink=actor.time;
    actor.update(.06,true,false);capture(1);
    actor.update(.16,true,false);actor.setTalking(true);actor.update(.09,true,false);capture(2);
    if(actor.surface.frame) throw Error('unexpected procedural face');
    actor.setTalking(false);actor.update(.03,true,false);
    if(actor.aperture || actor.lid) throw Error('rest pose');
    document.body.textContent=JSON.stringify(rig,(k,v)=>k==='fringe'?undefined:v)+'|'+sheet.toDataURL();
    return;
  }
  document.body.textContent='PASS portrait';
}
const names='confused sad relieved indifferent jealous laughing kiss happy_tears flustered exhausted excited embarrassed eating depressed disappointed disgusted dressing drinking dazed curious coughing'.split(' ');
const poses=process.env.WEAVER_BORA ? names.map(name=>[name,'data:image/png;base64,'+fs.readFileSync(path.join(process.env.WEAVER_BORA,'bora_'+name.replace('_',' ')+'.png')).toString('base64')]):[];
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'weaver-canvas-'));
const file=path.join(dir,'portrait.html');
fs.writeFileSync(file,`<body>running<script>
const poses=${JSON.stringify(poses)};
const backgroundUrl=${JSON.stringify(process.env.WEAVER_BACKGROUND?'data:image/png;base64,'+fs.readFileSync(process.env.WEAVER_BACKGROUND).toString('base64'):'')};
const sideUrl=${JSON.stringify(process.env.WEAVER_SIDE?'data:image/png;base64,'+fs.readFileSync(process.env.WEAVER_SIDE).toString('base64'):'')};
const restingUrl=${JSON.stringify(process.env.WEAVER_RESTING?'data:image/png;base64,'+fs.readFileSync(process.env.WEAVER_RESTING).toString('base64'):'')};
const tilted=${JSON.stringify(process.env.WEAVER_TILTED?'data:image/png;base64,'+fs.readFileSync(process.env.WEAVER_TILTED).toString('base64'):'')};
const brokenUrl=${JSON.stringify(process.argv[5]?'data:image/png;base64,'+fs.readFileSync(process.argv[5]).toString('base64'):'')};
const screenUrl=${JSON.stringify(process.argv[4]?'data:image/png;base64,'+fs.readFileSync(process.argv[4]).toString('base64'):'')};
const covered=${JSON.stringify(process.env.WEAVER_COVERED?'data:image/png;base64,'+fs.readFileSync(process.env.WEAVER_COVERED).toString('base64'):'')};
const walking=${JSON.stringify(process.env.WEAVER_WALK?'data:image/png;base64,'+fs.readFileSync(process.env.WEAVER_WALK).toString('base64'):'')};
const scene=${JSON.stringify(process.env.WEAVER_SCENE?'data:image/png;base64,'+fs.readFileSync(process.env.WEAVER_SCENE).toString('base64'):'')};
const portrait=${JSON.stringify(process.argv[3]?'data:image/png;base64,'+fs.readFileSync(process.argv[3]).toString('base64'):'')};
const getDocSafe=()=>document,textOf=String,ensureArray=x=>x||[],gwVisualRandom=()=>0.5,clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
${js}
const tick=setInterval(()=>{},5);
(${testPortrait})().catch(e=>document.body.textContent='FAIL '+e.stack).finally(()=>clearInterval(tick));
</script>`);
const browser=process.argv[2] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
new Function(js+"\n("+testPortrait.toString()+")();");
const output=execFileSync(browser,['--headless','--disable-gpu','--no-first-run','--user-data-dir='+path.join(dir,'profile'),
  '--virtual-time-budget=60000','--dump-dom',require('node:url').pathToFileURL(file).href],{encoding:'utf8',maxBuffer:64*1024*1024,timeout:20000,windowsHide:true});
if(process.argv[3] || poses.length) {
  const match=output.match(/<body>(.*?)\|data:image\/png;base64,([^<]+)/);
  if(!match) throw Error(output.slice(0,400));
  if(poses.length)fs.writeFileSync(path.join(dir,'stats.json'),match[1]);else console.log(match[1]);
  fs.writeFileSync(path.join(dir,'frames.png'),Buffer.from(match[2],'base64'));
  console.log(path.join(dir,'frames.png'));
  process.exit(0);
}
assert.match(output.slice(0,300),/<body>PASS portrait<\/body>/);
console.log('PASS Chromium portrait registration, mismatched crop rejection, motion and reduced motion');
