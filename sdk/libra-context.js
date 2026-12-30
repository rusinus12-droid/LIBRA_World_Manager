  // <libra-context>
  // Generated from sdk/libra-context.js by tools/sync-context.cjs
  const LibraContext = (() => {
    const rows = x => Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : [];
    const sensitive=/미공개|비밀|숨겨진|secret|hidden/i;
    const str = (v,n=96) => typeof v==='string' && !sensitive.test(v) ? v.replace(/\s+/g,' ').trim().slice(0,n) : '';
    const safe = v => !!v && !v.hidden && !v.private && !v.secret && v.visibility!=='미공개' && ![v.label,v.text,v.title,v.name,v.content,v.summary,typeof v==='string'?v:''].some(x=>typeof x==='string'&&sensitive.test(x));
    const state = snap => snap?.state || snap || {};
    const list = (xs,n=3) => rows(xs).filter(safe).map(x=>str(x.label||x.text||x.title||x.summary||x.name||x,72)).filter(Boolean).slice(0,n);
    const story = snap => {
      const s=state(snap), r=snap?.roadmapInfo?.roadmap||s.roadmap||snap?.roadmapInfo||{}, l=s.ledger||{};
      const protectedLabels=new Set(rows(s.weave?.threads).filter(x=>x&&(x.secret||x.hold)).map(x=>x.label));
      const active=x=>x&&!protectedLabels.has(x.label||x)&&!['paid','resolved','dropped','expired','dormant','hidden','closed'].includes(x.status);
      const beat=str(s.author?.nextBeats?.[0]||s.author?.nextBeat||s.nextBeat||s.currentBeat);
      return {beat,director:str(s.director?.sceneMandate||s.director?.note||s.directorNote),direction:str(s.steering?.direction||s.direction),
        short:str(r.shortTerm?.beats?.[0]||r.shortTerm?.objective||r.shortTerm||r.short)||beat,
        mid:str(r.midTerm?.objective||r.midTerm?.title||r.midTerm||r.mid),
        long:str(r.longTerm?.arc||r.longTerm?.title||r.longTerm||r.long),
        conflicts:list(rows(l.conflictTraces||s.conflicts).filter(active),4),
        threads:list(rows(l.payoffTracker||s.threads||s.foreshadowing||s.openHooks||l.openThreads).filter(x=>active(x)&&!['doNotResolveYet','continuityLock'].includes(x.kind)&&x.source!=='director'),4)};
    };
    const world = (snap,validation=snap?.validation) => {
      const s=state(snap), loc=str(s.meta?.lastLoc), b=s.book||{};
      const local=x=>!loc||x.name===loc||x.region===loc||x.location===loc||x.subject===loc||rows(x.regions).includes(loc);
      return {loc,clocks:list(rows(s.clocks).filter(x=>x&&!x.done&&(!x.status||x.status==='open'))),
        events:list(rows(s.events).filter(x=>x&&!x.closed).slice(-3).reverse()),
        ripples:list(rows(s.ripples).filter(x=>x&&!x.mended&&local(x)&&(validation?.activeRipples?.includes(x.id)??(x.permanent||x.category==='rule'||Number(s.meta?.lastTurnIdx||0)-Number(x.startTurn||0)<Number(x.durationTurns||10))))),
        items:rows(b.items).filter(safe).filter(local).slice(-4).map(x=>str([x.name,x.owner,x.status,x.location].filter(Boolean).join(' · '))),
        weather:str(rows(b.sky).find(x=>safe(x)&&x.name===loc&&x.time===s.timeline?.current)?.text,60),
        groups:rows(s.factions).filter(safe).filter(local).slice(0,3).map(x=>str(x.name)+(Number.isFinite(x.disposition)?' '+x.disposition:''))};
    };
    const validate=(snap,kind,scope)=>{
      const s=state(snap);
      if(!snap||snap.ok===false||scope&&[snap.scopeId,s.scopeId].some(x=>x&&x!==scope))return false;
      return !!({story:s.ledger||s.author,entity:s.entities,world:s.regions||s.rules||s.ripples}[kind])&&
        (!s.version||Number(s.version)<=({story:3,entity:2,world:2}[kind]));
    };
    const revision=snap=>{const v=state(snap);return [v.scopeId,v.version,v.updatedAt,v.meta?.lastTurnIdx,snap?.validation?.revision].join('|');};
    const join=parts=>[...new Set(parts.filter(Boolean))].join(' / ');
    const flight=()=>{const active=new Map();return (key,fn)=>{
      if(active.has(key))return active.get(key);
      const job=Promise.resolve().then(fn).finally(()=>active.delete(key));
      active.set(key,job);return job;
    };};
    return Object.freeze({schema:1,story,world,validate,revision,rows,str,safe,join,flight});
  })();
  // </libra-context>
