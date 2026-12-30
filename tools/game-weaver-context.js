  const createContextBridge = (sdk) => {
    const cache = new Map();
    const ipcFetch = async (target, payload = {}, ms = 1800) => {
      try {
        if (!sdk?.ipc?.post) return null;
        const res = await withTimeout(
          sdk.ipc.post(target, 'overseer', { ...payload }, { timeoutMs: ms }),
          ms + 500,
          null
        );
        if (!res) return null;
        if (Array.isArray(res.results) && res.results.length) return res.results[0];
        return res;
      } catch (_) {
        return null;
      }
    };
    const attrValue = (v) => {
      if (v == null) return '';
      if (typeof v === 'string' || typeof v === 'number') return textOf(v);
      if (Array.isArray(v)) return v.map(x => attrValue(x?.value ?? x?.text ?? x)).filter(Boolean).join(', ');
      return textOf(v.value ?? v.text ?? v.label ?? v.summary ?? '');
    };
    const attrPairs = (attrs, limit = 10) => Object.entries(attrs && typeof attrs === 'object' ? attrs : {})
      .map(([k, v]) => [textOf(k), attrValue(v)])
      .filter(([, v]) => v)
      .slice(0, limit);
    const goalText = (goals, limit = 4) => ensureArray(goals)
      .map(g => textOf(g?.text || g?.goal || g))
      .filter(Boolean)
      .slice(0, limit);
    const memoryRows = (res) => {
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.turns)) return res.turns;
      if (Array.isArray(res?.items)) return res.items;
      if (Array.isArray(res?.results)) return res.results;
      return [];
    };
    const summarizeRelation = (r, label) => {
      if (!r || typeof r !== 'object') return '';
      const bits = [
        `${label} ${textOf(r.label || r.stage || '관계')}`,
        r.measured===false?'미측정':r.score != null && Number.isFinite(Number(r.score)) ? `호감도 ${relationAffinity(r.score)}` : '',
        r.trust != null && Number.isFinite(Number(r.trust)) ? `신뢰 ${Math.round(Number(r.trust))}` : '',
        r.tension != null && Number.isFinite(Number(r.tension)) ? `긴장 ${Math.round(Number(r.tension))}` : '',
        textOf(r.calling) ? `호칭 "${textOf(r.calling)}"` : '',
        textOf(r.lastAct) ? `최근 행동 ${textOf(r.lastAct)}` : '',
        textOf(r.notes || r.limits) ? `메모 ${strOr(r.notes || r.limits, 200)}` : ''
      ].filter(Boolean);
      return bits.join(' · ');
    };
    const summarizeEntity = (e) => {
      if (!e || typeof e !== 'object') return '';
      const attrs = attrPairs(e.attributes, 10).map(([k, v]) => `${k}=${v}`).join(', ');
      const goals = goalText(e.goals, 4).join(' / ');
      const memories = ensureArray(e.pivotalMemories).slice(-3).map(m => textOf(m?.summary || m)).filter(Boolean).join(' / ');
      const worn = ensureArray(e.wardrobe?.worn).slice(0, 4).map(x => textOf(x)).filter(Boolean).join(', ');
      const samples = ensureArray(e.voice?.samples).slice(-2).map(s => textOf(s?.text || s)).filter(Boolean).map(s => `"${s}"`).join(' / ');
      // Entity Core가 로어북을 합성해 만든 인물 프로필. 성격·말투·고정 사실을 연출가가 직접 참조한다.
      const p = e.profile && typeof e.profile === 'object' ? e.profile : {};
      const branch = ['desire', 'fear', 'wound', 'mask', 'bond', 'fixation']
        .map(k => textOf(p[k]) ? `${k}=${strOr(p[k], 70)}` : '').filter(Boolean).join(' / ');
      const locks = uniqueTexts([...ensureArray(p.continuityLocks), ...ensureArray(e.locks)], 6);
      return [
        `이름: ${textOf(e.name || '')}${e.gender ? ` (${textOf(e.gender)})` : ''}`,
        ...[['외형',p.appearance || e.appearance],['성격',p.personality || e.personality],
          ['말버릇',p.speechStyle || e.speechStyle],['배경',p.background || e.background]]
          .filter(([,v])=>typeof v==='string' && v.trim()).map(([label,v])=>label+' · '+strOr(v,200)),
        textOf(e.location) ? `위치: ${textOf(e.location)}` : '',
        textOf(e.mood) ? `기분: ${textOf(e.mood)}` : '',
        textOf(e.health) ? `건강: ${textOf(e.health)}` : '',
        attrs ? `속성: ${attrs}` : '',
        textOf(p.coreMind) ? `핵심 동기: ${strOr(p.coreMind, 160)}` : '',
        textOf(p.selfNarrative) ? `자기 서사: ${strOr(p.selfNarrative, 160)}` : '',
        textOf(p.persona) ? `현재 태도: ${strOr(p.persona, 160)}` : '',
        textOf(p.psyche) ? `심리: ${strOr(p.psyche, 140)}` : '',
        textOf(p.range) ? `반응 범위: ${strOr(p.range, 180)}` : '',
        textOf(p.voice) ? `말투 성향: ${strOr(p.voice, 180)}` : '',
        branch ? `욕구/상처/가면: ${branch}` : '',
        textOf(p.agenda) ? `자발적 안건: ${strOr(p.agenda, 120)}` : '',
        locks.length ? `고정 설정: ${locks.map(l => strOr(l, 90)).join(' / ')}` : '',
        goals ? `목표: ${goals}` : '',
        worn ? `복장: ${worn}` : '',
        memories ? `핵심 기억: ${memories}` : '',
        textOf(e.notes) ? `설정 메모: ${strOr(e.notes, 300)}` : '',
        textOf(e.lore) ? `로어: ${strOr(e.lore, 300)}` : '',
        samples ? `말투 예시: ${samples}` : ''
      ].filter(Boolean).join('\n');
    };
    const summarizeWorld = (st,validation) => {
      if(!st)return '';
      const {loc,groups,items,ripples,weather,clocks,events}=LibraContext.world(st,validation);
      const values=xs=>LibraContext.rows(xs).filter(LibraContext.safe).slice(0,3).map(x=>LibraContext.str(x.text||x.name||x.summary||x)).filter(Boolean);
      return Object.entries({'현재 장소':loc,'시간':st.timeline?.current||st.meta?.lastTime,'기상':validation?.weather||weather,'세계 요약':st.codex?.summary,'분위기':st.codex?.tone,
        '지역':values(st.regions),'세력':groups.length?groups:values(st.factions),'규칙':values(st.rules),'진행 중 사건':clocks,'최근 사건':events,'여파':ripples,'물품·소유·상태':items})
        .map(([k,x])=>[k,Array.isArray(x)?LibraContext.join(x):LibraContext.str(x,140)]).filter(([,x])=>x).map(([k,x])=>k+': '+x).join('\n');
    };
    const summarizeMemory = (snap, turns, hits) => {
      const last = cleanMemory(snap?.lastSceneHead?.s || snap?.lastSceneHead);
      const seen = new Set([last]);
      const rows = (items, limit) => items.filter(r => !r?.muted && !r?.deleted)
        .map(r => cleanMemory(r?.packet?.s || r?.summary || r?.s || r?.preview || r?.cleanA || r?.assistantText || r?.text || r?.content))
        .filter(s => s && !seen.has(s) && seen.add(s)).slice(0,limit).map(s => strOr(s,180));
      const recent = rows(memoryRows(turns).slice().reverse(), 3);
      const related = rows(memoryRows(hits), 3);
      return [
        last && '최근 장면: ' + strOr(last,200),
        recent.length && '최근 기억: ' + recent.join(' / '),
        related.length && '관련 기억: ' + related.join(' / ')
      ].filter(Boolean).join('\n');
    };
    const summarizeEu = (eu) => {
      if (!eu || typeof eu !== 'object') return '';
      const places = ensureArray(eu.places).slice(0, 4).map(p => textOf(p?.name || p)).filter(Boolean);
      return [
        textOf(eu.canon?.userName) ? `유저: ${textOf(eu.canon.userName)}` : '',
        textOf(eu.canon?.charName) ? `캐릭터: ${textOf(eu.canon.charName)}` : '',
        textOf(eu.lastScene) ? `최근 장면: ${strOr(eu.lastScene, 140)}` : '',
        textOf(eu.story?.summary) ? `스토리: ${strOr(eu.story.summary, 160)}` : '',
        places.length ? `장소: ${places.join(', ')}` : ''
      ].filter(Boolean).join(' / ');
    };
    const summarizeStory = (snap) => {
      if(!snap)return '';
      const s=LibraContext.story(snap);
      const indirect=LibraContext.rows(snap.state?.weave?.actions).some(x=>x?.phase==='발생'&&x.visibility==='부분 공개'&&LibraContext.safe(x));
      return LibraContext.join([s.direction&&'방향: '+s.direction,s.short&&'단기: '+s.short,s.mid&&'중기: '+s.mid,s.long&&'장기: '+s.long,
        s.threads.length&&'열린 실마리: '+s.threads.join(', '),...s.conflicts,indirect&&'장면 밖 사건은 관측 가능한 여파만 암시']);
    };

    const entityNameCache = new Map();
    const parseJudgeNames = (parsed) => uniqueTexts(
      ensureArray(parsed?.names ?? parsed?.entities ?? parsed?.characters)
        .map(item => textOf(item?.name || item?.label || item)
          .replace(/^["'“”‘’「」『』]+|["'“”‘’「」『』.,!?;:…]+$/g, '')
          .trim())
        .filter(name => name && name.length >= 2 && name.length <= 24 && !NAME_STOP.has(name) && !isLikelyNpcTitle(name)),
      8
    );
    const inferEntityNamesWithJudge = async (scopeId, sceneText, entities = [], turn = 0) => {
      const text = textOf(sceneText);
      if (!text || !sdk?.llm?.call) return [];
      const cacheKey = hash32(`${scopeId}|${Number(turn) || 0}|${text}`).toString(36);
      const hit = entityNameCache.get(cacheKey);
      if (hit && (Date.now() - hit.at) < 600000) return hit.names.slice();
      const known = ensureArray(entities).slice(0, 16)
        .map(e => `${textOf(e.name)}${ensureArray(e.aliases).length ? `(${ensureArray(e.aliases).map(a => textOf(a)).filter(Boolean).slice(0, 3).join('/')})` : ''}`)
        .filter(Boolean);
      const sys = [
        '너는 한국어/다국어 장면에서 실제 등장 인물의 고유명만 추출하는 엔티티 추출기다.',
        '일반 명사·장소·직함·감정·신체 부위·동아리/작품 제목은 이름이 아니다.',
        '이미 알고 있는 인물의 별칭이 장면에 나오면 정규명으로 바꿔 반환하라.',
        '후보에 없는 인물을 만들지 말고, 확실한 이름만 고른다.',
        'JSON만 출력: {"names":["정규명 또는 장면의 고유명"]}'
      ].join('\n');
      const user = [
        known.length ? `[코어 인물과 별칭]\n${known.join(', ')}` : '[코어 인물 없음]',
        `[장면]\n${strOr(text, 900)}`
      ].join('\n\n');
      const meta = {};
      const parsed = await callLlmJson(sdk, sys, user, {
        title: '장면 인물 후보 추출',
        label: 'game-weaver:entities',
        profile: gameJudgeProfileOf(sdk),
        maxTokens: 160,
        temperature: 0.1,
        timeoutMs: 6000,
        meta
      }).catch(() => null);
      const names = parseJudgeNames(parsed);
      if (entityNameCache.size > 64) {
        const oldest = [...entityNameCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (oldest) entityNameCache.delete(oldest[0]);
      }
      entityNameCache.set(cacheKey, { at: Date.now(), names, reason: textOf(meta.reason || 'ok'), ms: Number(meta.ms) || 0 });
      return names.slice();
    };
    const read = async (scopeId, npcName = '', sceneText = '', opts = {}) => {
      const key = `${scopeId}|${opts.pinActor ? 'pin' : 'auto'}|${textOf(npcName)}|${hash32(sceneText).toString(36)}|${Number(opts.turn) || 0}|${opts.judgeEntities === false ? 'noj' : 'j'}`;
      const hit = opts.cast ? null : cache.get(key);
      if (hit && (Date.now() - hit.at) < 6000) return hit.data;

      const entitySvc = serviceOf(sdk, 'entityCore', 'LIBRA_EntityCoreAPI');
      const worldSvc = serviceOf(sdk, 'worldCore', 'LIBRA_WorldCoreAPI');
      const euSvc = serviceOf(sdk, 'expandedUniverse', 'LIBRA_ExpandedUniverseAPI');
      const storyRequest = ipcFetch('libra.story.author', { cmd: 'getSnapshot', scopeId }, 2600);
      const preview = opts.judgeEntities === false;
      let crossBotCfg = {};
      try { crossBotCfg = await currentAssetSettings(sdk); } catch (_) {}
      const risuRequest = readRisuData({
        refresh: !preview, settingScope: crossBotCfg.__settingScope,
        crossBotAssets: !preview && crossBotCfg.crossBotAssets === true,
        crossBotAssetSources: crossBotCfg.crossBotAssetSources || ''
      }).catch(() => ({ assets: [], lore: [], cards: [] }));
      const scopeRequest = Promise.resolve().then(() => withTimeout(sdk?.memory?.getScope?.(), 1400, null)).catch(() => null);
      const persona = await withTimeout(entitySvc?.getPersona?.(scopeId), 1200, null).catch(() => null);
      let personaName = textOf(persona?.name || '');
      let personaGenderText = textOf(persona?.gender || persona?.personaGender || '');
      const personaPromptText = textOf(persona?.personaPrompt || '');
      let scopePersonaName = '';
      let scopePersonaGender = '';
      let memScopeId = scopeId;
      try {
        const sc = await scopeRequest;
        memScopeId = textOf(sc?.rawScopeId || sc?.scopeId) || scopeId;
        scopePersonaName = textOf(sc?.personaName || '');
        scopePersonaGender = textOf(sc?.personaGender || '');
      } catch (_) {}
      const memoryRequest = Promise.all([
        withTimeout(sdk?.memory?.getSnapshot?.({ scopeId: memScopeId }), 5200, null),
        withTimeout(sdk?.memory?.getTurns?.({ scopeId: memScopeId, limit: 8 }), 5200, null),
        withTimeout(sdk?.memory?.search?.({ scopeId: memScopeId, query: npcName || sceneText.slice(0, 60), topK: 6, excludeRecentTurns: 6 }), 5200, null)
      ]).catch(() => [null, null, null]);
      const [estate, edits, wstate, eu] = await Promise.all([
        withTimeout(entitySvc?.getState?.(scopeId), 1800, null),
        withTimeout(entitySvc?.getEdits?.(scopeId), 1800, null),
        withTimeout(worldSvc?.getState?.(scopeId), 1800, null),
        withTimeout(euSvc?.collectWorldContext?.(scopeId, { fast: true }), 2600, null)
      ]);
      const [entitySnap, worldSnap, storySnap, euSnap] = await Promise.all([
        estate ? null : ipcFetch('libra.entity.core', { cmd: 'getSnapshot', scopeId }, 2200),
        wstate ? null : ipcFetch('libra.world.core', { cmd: 'getSnapshot', scopeId }, 2200),
        storyRequest,
        eu ? null : ipcFetch('libra.expanded.universe', { cmd: 'getContext', scopeId }, 2600)
      ]);
      let coreSnap = null;
      if (!(estate || entitySnap?.state) || !(wstate || worldSnap?.state) || !(eu || euSnap) || !storySnap) {
        coreSnap = await withTimeout(sdk?.core?.snapshot?.(scopeId, { timeoutMs: 3200 }), 5200, null).catch(() => null);
      }
      const coreData = coreSnap?.data || null;
      const estateData = estate || entitySnap?.state || coreData?.entity?.state || null;
      const editsData = edits || entitySnap?.edits || coreData?.entity?.edits || null;
      const worldData = wstate || worldSnap?.state || coreData?.world?.state || null;
      const storyData = storySnap || coreData?.story || null;
      const euData = eu || euSnap?.data || euSnap || coreData?.eu?.data || coreData?.eu || null;
      // Entity Core에 페르소나 카드가 없어도 LIBRA 본체가 아는 실제 페르소나 이름을 쓴다.
      personaName = textOf(
        personaName
        || scopePersonaName
        || estateData?.meta?.personaName
        || euData?.canon?.userName
        || euData?.userName
        || coreData?.eu?.data?.canon?.userName
        || coreData?.eu?.canon?.userName
        || ''
      );
      personaGenderText = textOf(personaGenderText || scopePersonaGender || '');
      let resolvedName = pickNpcNameFromEntities(estateData, sceneText, personaName || textOf(estateData?.meta?.personaName || ''), npcName) || '';
      const preMentionName = textOf(resolvedName);
      let [entity, relNpc, relUser, effects] = await Promise.all([
        withTimeout(entitySvc?.getEntity?.(scopeId, resolvedName), 1800, null),
        withTimeout(entitySvc?.getRelation?.(scopeId, resolvedName, personaName), 1400, null),
        withTimeout(entitySvc?.getRelation?.(scopeId, personaName, resolvedName), 1400, null),
        withTimeout(entitySvc?.getStatusEffects?.(scopeId, resolvedName), 1200, null)
      ]);
      let effectList = ensureArray(effects).map(e => textOf(e?.label || e?.name || e?.id || e)).filter(Boolean).slice(0, 6);
      let entityObj = (entity && !isLikelyNpcTitle(entity.name) ? entity : null) || Object.values(estateData?.entities && typeof estateData.entities === 'object' ? estateData.entities : {})
        .find(e => !isLikelyNpcTitle(e?.name) && (textOf(e?.name || '').toLowerCase() === resolvedName.toLowerCase()
          || textOf(e?.name || '').includes(resolvedName)
          || ensureArray(e?.aliases).some(a => textOf(a).toLowerCase() === resolvedName.toLowerCase()))) || null;
      let entityName = textOf(entityObj?.name || '');
      let npcDisplayName = (entityName && !isLikelyNpcTitle(entityName) ? entityName : '')
        || (resolvedName && !isLikelyNpcTitle(resolvedName) ? resolvedName : '')
        || (isLikelyNpcTitle(npcName) ? '상대' : textOf(npcName || '상대'));
      const validEntities = Object.values(estateData?.entities && typeof estateData.entities === 'object' ? estateData.entities : {})
        .filter(e => {
          const name = textOf(e?.name || '');
          return name && !isLikelyNpcTitle(name) && name !== (personaName || textOf(estateData?.meta?.personaName || ''));
        });
      const mergedEntities = [...validEntities];
      const canonicalEntities = [];
      const seenCanonical = new Map();
      mergedEntities.forEach((e) => {
        const canonical = canonicalizeNpcName(e.name, mergedEntities);
        if (!canonical) return;
        const existing = seenCanonical.get(canonical);
        if (!existing || textOf(e.name).length > textOf(existing.name).length) {
          seenCanonical.set(canonical, { ...e, name: canonical });
        }
      });
      seenCanonical.forEach((e) => canonicalEntities.push(e));
      // RisuAI 캐릭터 에셋을 직접 읽어 Entity Core와 동일한 토큰/접두어 규칙으로 분류한다.
      const coreCall = async cmd => {
        try {
          if (typeof entitySvc?.[cmd]==='function') return await withTimeout(entitySvc[cmd](scopeId),3500,null);
          if (estateData) return await ipcFetch('libra.entity.core',{cmd,scopeId},3500);
        } catch (_) {}
        return null;
      };
      const [{assets:risuAssets, lore:risuLore, cards},coreAssets,coreLore, [memSnap, turns, hits]] = await Promise.all([
        risuRequest, crossBotCfg.showAssets === false || preview ? null : coreCall('classifyAssets'),
        coreCall('classifyLorebook'), memoryRequest
      ]);
      const actorAssets=ensureArray(risuAssets).filter(a=>!isEmoAsset(a));
      const classifiedAssets = gwClassifyAssetsForEntities(
        actorAssets,
        canonicalEntities,
        editsData,
        textOf(estateData?.meta?.charName || entityObj?.name || npcDisplayName)
      );
      // Keep explicit imports and local assignments. Add only unambiguous core matches.
      const coreOwners=new Map();
      for(const [key,list] of Object.entries(coreAssets?.byEntity || {})) for(const asset of ensureArray(list)){
        if(!asset?.key || isEmoAsset(asset) || classifiedAssets.assetOwner.has(asset.key)) continue;
        const prev=coreOwners.get(asset.key);
        coreOwners.set(asset.key,prev===undefined || prev?.key===key ? {key,asset} : null);
      }
      for(const item of coreOwners.values()) if(item){
        const {key,asset}=item;
        classifiedAssets.assetOwner.set(asset.key,key);
        if(!classifiedAssets.byEntity.has(key)) classifiedAssets.byEntity.set(key,[]);
        classifiedAssets.byEntity.get(key).push(asset);
      }
      const entityAssetsData = {
        entities: canonicalEntities,
        byEntity: Object.fromEntries(classifiedAssets.byEntity),
        prefixesByEntity: Object.fromEntries(classifiedAssets.prefixesByEntity),
        allAssets: actorAssets
      };
      if (resolvedName) resolvedName = canonicalizeNpcName(resolvedName, mergedEntities);
      if (npcDisplayName) npcDisplayName = canonicalizeNpcName(npcDisplayName, mergedEntities);
      const nameMatchesGuess = (entity, guess) => {
        const g = textOf(guess);
        const name = textOf(entity?.name);
        if (!g || !name) return false;
        if (name === g) return true;
        if (ensureArray(entity?.aliases).some(alias => textOf(alias) === g)) return true;
        if (g.length >= 2 && (name.endsWith(g) || g.endsWith(name))) return true;
        return false;
      };
      let entityResolution = 'core';
      let mentioned = canonicalEntities.filter(e => entityMentionedInText(e, sceneText));
      if (!mentioned.length) {
        // 1) 코어 정규명·별칭과 정규식 후보를 대조한다. 코어가 이미 아는 인물이면 LLM을 부르지 않는다.
        const guessed = extractSceneNames(sceneText);
        const matched = canonicalEntities.filter(e => guessed.some(g => nameMatchesGuess(e, g)));
        if (matched.length) { mentioned = matched; entityResolution = 'core-regex'; }
      }
      if (!mentioned.length && opts.judgeEntities !== false && (typeof sdk?.isConnected !== 'function' || sdk.isConnected())) {
        // 2) 코어 매칭이 완전히 실패한 경우에만 경량 판정 LLM에 후보 추출을 위임한다. 턴 해시로 캐싱.
        const judgedNames = (await inferEntityNamesWithJudge(scopeId, sceneText, canonicalEntities, opts.turn))
          .filter(name => name && name !== personaName);
        if (judgedNames.length) {
          const matched = canonicalEntities.filter(e => judgedNames.some(g => nameMatchesGuess(e, g)));
          if (matched.length) {
            mentioned = matched;
            entityResolution = 'judge';
          } else if (!canonicalEntities.length) {
            const virtuals = judgedNames.map(name => ({
              name,
              key: '',
              aliases: [],
              virtual: true,
              present: true,
              mentions: 0,
              lastSeen: 0,
              location: '',
              assets: [],
              assetKeys: [],
              thumbnail: null
            }));
            canonicalEntities.push(...virtuals);
            mentioned = virtuals;
            entityResolution = 'judge-virtual';
          } else {
            const unmatched = judgedNames.filter(name => !canonicalEntities.some(e => nameMatchesGuess(e, name)));
            if (unmatched.length) {
              const virtuals = unmatched.map(name => ({
                name,
                key: '',
                aliases: [],
                virtual: true,
                present: true,
                mentions: 0,
                lastSeen: 0,
                location: '',
                assets: [],
                assetKeys: [],
                thumbnail: null
              }));
              canonicalEntities.push(...virtuals);
              mentioned = virtuals;
              entityResolution = 'judge-virtual';
            } else {
              entityResolution = 'judge-unmatched';
            }
          }
        }
      }
      const mentionOrdered = mentioned.slice().sort((a, b) => {
        const firstIndexOf = (entity) => {
          const tokens = uniqueTexts([textOf(entity?.name), ...ensureArray(entity?.aliases).map(x => textOf(x))], 12).filter(Boolean);
          let best = Infinity;
          tokens.forEach((token) => {
            const idx = sceneText.indexOf(token);
            if (idx >= 0 && idx < best) best = idx;
          });
          return best;
        };
        return firstIndexOf(a) - firstIndexOf(b);
      });
      const activeMention = (opts.pinActor && textOf(npcName)) || textOf(mentionOrdered[0]?.name || '');
      if (activeMention && !isLikelyNpcTitle(activeMention)) {
        resolvedName = activeMention;
        npcDisplayName = activeMention;
        if (activeMention !== preMentionName) {
          const [entity2, relNpc2, relUser2, effects2] = await Promise.all([
            withTimeout(entitySvc?.getEntity?.(scopeId, activeMention), 1800, null),
            withTimeout(entitySvc?.getRelation?.(scopeId, activeMention, personaName), 1400, null),
            withTimeout(entitySvc?.getRelation?.(scopeId, personaName, activeMention), 1400, null),
            withTimeout(entitySvc?.getStatusEffects?.(scopeId, activeMention), 1200, null)
          ]);
          entity = entity2 || null;
          relNpc = relNpc2 || null;
          relUser = relUser2 || null;
          effects = effects2 || [];
          effectList = ensureArray(effects).map(e => textOf(e?.label || e?.name || e?.id || e)).filter(Boolean).slice(0, 6);
          entityObj = (entity && !isLikelyNpcTitle(entity.name) ? entity : null) || Object.values(estateData?.entities && typeof estateData.entities === 'object' ? estateData.entities : {})
            .find(e => !isLikelyNpcTitle(e?.name) && (textOf(e?.name || '').toLowerCase() === activeMention.toLowerCase()
              || textOf(e?.name || '').includes(activeMention)
              || ensureArray(e?.aliases).some(a => textOf(a).toLowerCase() === activeMention.toLowerCase()))) || null;
          entityName = textOf(entityObj?.name || '');
        }
      }
      const lastCast = ensureArray(estateData?.meta?.lastCast)
        .map(n => canonicalizeNpcName(n, canonicalEntities))
        .filter(n => n && !isLikelyNpcTitle(n) && n !== (personaName || textOf(estateData?.meta?.personaName || '')));
      const presentNames = uniqueTexts(mentioned.map(e => textOf(e.name)), 3);
      const candidateEntities = canonicalEntities;
      const wardrobeOf = (key) => (editsData?.wardrobe && typeof editsData.wardrobe === 'object' ? editsData.wardrobe[key] : null);
      const npcCandidates = candidateEntities
        .map((e) => {
          const w = wardrobeOf(e.key);
          const classified = ensureArray(entityAssetsData?.byEntity?.[e.key]).map(a => ({
            name: textOf(a?.name || a?.key || ''),
            key: textOf(a?.key || ''),
            sourceType: textOf(a?.sourceType || 'character')
          })).filter(a => a.key && !isEmoAsset(a));
          const portraitLike = classified.find(a => /portrait|standing|neutral|default|casual|bust|face|전신|반신|초상|기본/i.test(a.name));
          const thumbRef = w?.thumbnail?.key && !isEmoAsset(w.thumbnail)
            ? { name: textOf(w.thumbnail.name || ''), key: textOf(w.thumbnail.key) }
            : (w?.defaultOutfit?.assetKey && !isEmoAsset(w.defaultOutfit)
              ? { name: textOf(w.defaultOutfit.assetName || w.defaultOutfit.name || ''), key: textOf(w.defaultOutfit.assetKey) }
              : (portraitLike ? { name: portraitLike.name, key: portraitLike.key } : null));
          const prefixes = ensureArray(entityAssetsData?.prefixesByEntity?.[e.key]).map(p => textOf(p).toLowerCase()).filter(Boolean);
          const trusted = classified.filter(a => {
            if (classifiedAssets.assetOwner.get(a.key)===e.key) return true;
            if (thumbRef?.key && a.key === thumbRef.key) return true;
            const n = `${a.name} ${a.key}`.toLowerCase();
            if (prefixes.some(p => p && n.includes(p))) return true;
            return /neutral|normal|default|smile|happy|sad|angry|shy|cold|surprised|blink|talk|portrait|standing|bust|face|casual|uniform|outfit|dress|coat|jacket|nude|naked|sex|정사|야스|섹스|속옷|잠옷|pajama|전신|반신|초상|표정/i.test(n);
          }).slice(0, 80);
          const assets = thumbRef
            ? [{ name: thumbRef.name, key: thumbRef.key, sourceType: 'character' }, ...trusted.filter(a => a.key !== thumbRef.key)]
            : trusted;
          const assetKeys = uniqueTexts([
            ...assets.map(a => a.key),
            w?.thumbnail?.key,
            w?.defaultOutfit?.assetKey,
            ...ensureArray(w?.situationalOutfits).map(o => o.assetKey)
          ], 80).filter(Boolean);
          return {
            name: textOf(e.name),
            key: textOf(e.key || ''),
            gender: textOf(e.gender || e.attrs?.gender || e.basic?.gender || e.profile?.gender || e.meta?.gender || ''),
            aliases: ensureArray(e.aliases).map(a => textOf(a)).filter(Boolean),
            mentions: Number(e.mentions || 0),
            lastSeen: Number(e.lastSeen || 0),
            location: textOf(e.location || ''),
            present: e.virtual === true || presentNames.includes(textOf(e.name)),
            assetKeys,
            assets,
            thumbnail: thumbRef,
            outfitName: textOf(w?.defaultOutfit?.name || '')
          };
        })
        .sort((a, b) => Number(b.present) - Number(a.present) || b.mentions - a.mentions || b.lastSeen - a.lastSeen)
        .slice(0, 12);
      const presentCast = npcCandidates.filter(c => c.present).slice(0, 3);
      const entityText = summarizeEntity(entityObj);
      const recorded = r => r && (r.source !== 'none' || r.edited || r.callingEdited);
      if (!recorded(relNpc)) relNpc = null;
      if (!recorded(relUser)) relUser = null;
      const relationText = summarizeRelation(relNpc, npcDisplayName + ' → ' + (personaName || '사용자'));
      const reverseRelation = summarizeRelation(relUser, (personaName || '사용자') + ' → ' + npcDisplayName);
      // 등장 인물별 Entity Core 프로필 + 매칭되는 로어북 설정.
      const profileNames = uniqueTexts([npcDisplayName,resolvedName,...presentCast.map(c=>c.name),
        ...ensureArray(opts.cast).map(textOf).filter(n=>n!==personaName && !isLikelyNpcTitle(n))],8);
      const knownNames = [...profileNames,...canonicalEntities.flatMap(e=>[e.name,...ensureArray(e.aliases)])];
      const castProfiles = profileNames.map((name) => {
        const ent = canonicalEntities.find(e => textOf(e.name) === name) || (entityObj && textOf(entityObj.name) === name ? entityObj : null);
        const aliases = ensureArray(ent?.aliases);
        const targets = [name,...aliases].map(gwNormNameToken).filter(Boolean);
        const card = cards.find(c=>gwNormNameToken(c.name)===gwNormNameToken(name))
          || cards.find(c=>targets.includes(gwNormNameToken(c.name)));
        const cardText = card ? [
          card.personality && '성격 · '+strOr(card.personality,350),
          card.description && '인물 설명 · '+strOr(card.description,850),
          card.example && '대화 예시 · '+strOr(card.example,320)
        ].filter(Boolean).join('\n') : '';
        const profile = summarizeEntity(ent);
        const loreRows=selectLore(risuLoreFor([name],aliases,risuLore,knownNames),
          ent?.key ? coreLore?.byEntity?.[ent.key] : [],sceneText,crossBotCfg);
        const lore=loreRows.slice(0,6).map(loreLine);
        return (cardText || profile || lore.length) ? { name, cardText, profile, lore, loreRows } : null;
      }).filter(Boolean);
      const loreEntries = castProfiles.find(p=>p.name===npcDisplayName)?.loreRows?.slice(0,6) || [];
      const loreText = loreEntries.map(loreLine).join('\n');
      const possessions=LibraContext.rows(worldData?.book?.items).filter(x=>LibraContext.safe(x)&&!x.location&&x.owner&&[npcDisplayName,personaName].includes(x.owner)).slice(-3);
      const worldText = summarizeWorld(worldData,worldSnap?.validation||(wstate&&worldSvc?.validationFor?.(wstate))||coreData?.world?.validation);
      const gauges=estateData?.reader?.gauges,keyNpc=entityObj?.key;
      const kn=gauges?.knowledge?.byEntity?.[keyNpc],agenda=gauges?.agendas?.[keyNpc];
      const perspective=LibraContext.join([
        ...ensureArray(entityObj?.experience).filter(x=>LibraContext.safe(x)&&!x.until&&!x.conflict&&!x.field).slice(-2).map(x=>LibraContext.str(x.text,74)),
        LibraContext.str(agenda?(agenda.status!=='done'&&LibraContext.safe(agenda)?agenda.text:''):entityObj?.profile?.agenda),
        kn&&['absentFrom','hearsay','misbeliefs','suspecting'].some(k=>kn[k]?.length)&&'부재 중 정보·전언·오해는 직접 확인한 사실로 취급 금지'
      ]);
      const localHooks=ensureArray(euData?.approved).filter(e=>String(e.key||'').split(',').some(k=>k.trim().length>=2&&(sceneText+' '+worldData?.meta?.lastLoc).includes(k.trim())))
        .slice(0,2).map(e=>LibraContext.str(e.title,42)).filter(Boolean);
      const arc = Object.values(estateData?.reader?.gauges?.arcs || {}).find(a => a?.name === resolvedName);
      const arcNotes = ensureArray(arc?.history).slice(-3).map(h =>
        'T' + h.turn + ' ' + h.from + ' → ' + h.stage + ' ' + textOf(h.summary).slice(0,90) + ' ' + ensureArray(h.feelings).join('·')).join('\n');
      const euMemoryText = ensureArray(euData?.recentTurns).slice(-6)
        .map(t => cleanMemory(t?.summary || t?.text || ''))
        .filter(Boolean)
        .map(t => strOr(t, 120))
        .join(' / ');
      const coreMemory = summarizeMemory(memSnap, turns, hits);
      const memoryText = coreMemory || (euMemoryText ? '최근 기억: ' + euMemoryText : '');
      const euText = summarizeEu(euData);
      const storyText = summarizeStory(storyData);
      const measuredScore=relNpc?.measured===false?null:(relNpc?.observedScore??relNpc?.score);
      const affinity = measuredScore != null ? relationAffinity(measuredScore) : 50;
      const trust = clamp(Number(relNpc?.trust ?? 50),0,100);
      const tension = clamp(Number(relNpc?.tension ?? 20),0,100);
      const stage = textOf(relNpc?.stage || '');
      const relTone = textOf(relNpc?.tone || relNpc?.tones || '');
      const relNotes = textOf(relNpc?.notes || relNpc?.limits || '');
      const signal = [stage, relTone, relNotes, relNpc?.label].join(' ');
      const hostile = /hostile|hate|distrust|guarded|enemy|적대|증오|불신|원망|혐오|경계/i.test(signal) || affinity < 28 || tension >= 70;
      const warm = !hostile && (/warm|close|love|호의|친밀|연인|애정|다정/i.test(signal) || affinity >= 68);
      const relationLabel = hostile ? '적대/경계' : (warm ? '호의/친밀' : '중립');
      const sources = {
        risu: castProfiles.some(p=>p.cardText || p.lore.length),
        entity: Boolean(entity || estateData || entityResolution === 'judge-virtual'),
        world: Boolean(worldData),
        memory: Boolean(memSnap || memoryRows(turns).length || memoryText),
        story: Boolean(storyData),
        eu: Boolean(euData)
      };
      const contextText = [
        '[LIBRA 실제 데이터 — 코어·장기기억에서 읽은 사실. 임의로 바꾸거나 무시하지 말 것]',
        entityText ? `[NPC]\n${entityText}` : `[NPC]\n이름: ${npcDisplayName}`,
        relationText || reverseRelation ? '[관계]\n' + [relationText,reverseRelation].filter(Boolean).join('\n') : '',
        measuredScore==null&&!signal.trim() ? '[관계 판정] 기록 없음. 기본 수치를 확정 관계로 해석하지 마라.' : `[관계 판정]\n${relationLabel} — ${hostile ? '유저를 적대/경계한다. 호의·애정·순응으로 쉽게 돌변하지 않고 의심·거리·냉담·거절을 우선한다.' : (warm ? '유저에게 호의/친밀하다. 관계 데이터에 맞게 반응한다.' : '중립이다. 관계 데이터에 맞게 반응한다.')}`,
        loreText ? `[로어북]\n${loreText.slice(0,900)}` : '',
        effectList.length ? `[상태 효과]\n${effectList.join(', ')}` : '',
        arcNotes ? '[인물 변화 이력 · 과거 감정을 현재로 단정하지 않음]\n' + arcNotes : '',
        possessions.length&&'[소지 기록] '+possessions.map(x=>LibraContext.str([x.name,x.owner,x.status].filter(Boolean).join(' · '))).join(' / '),
        perspective&&'[NPC 주관·목표] '+perspective,
        localHooks.length&&'[지역 의뢰·조우 후보] '+localHooks.join(' / '),
        (storyText||worldText)&&'기상·관할·소유권을 행동 조건에 반영. 계획·실마리는 목표 후보이며 확정 판정에 맞는 후속 선택지만 제시.',
        worldText ? `[세계]\n${worldText}` : '',
        storyText ? `[스토리 작가]\n${storyText}` : '',
        memoryText ? `[${coreMemory ? '장기기억' : '확장 세계 기억'}]\n${memoryText}` : '',
        euText ? `[확장 세계]\n${euText}` : ''
      ].filter(Boolean).join('\n');
      const data = {
        scopeId,
        npcName: npcDisplayName,
        npcCandidates,
        presentCast,
        entityResolution,
        // 파일 키 → 소유 인물 키. 무대에서 다른 인물의 에셋을 기준 이미지로 상속하지 않게 한다.
        assetOwners: Object.fromEntries(classifiedAssets.assetOwner),
        castProfiles,
        loreEntries,
        loreText,
        wardrobe: editsData?.wardrobe || null,
        personaName,
        personaGender: personaGenderText,
        personaPrompt: personaPromptText,
        entity: entityObj,
        estate: estateData || null,
        world: worldData || null,
        story: storyData || null,
        localHooks,
        relation: relNpc,
        memorySource: coreMemory ? 'libra-memory' : euMemoryText ? 'expanded-universe' : 'none',
        reverseRelation: relUser || null,
        relationship: { recorded: !!relNpc&&relNpc.measured!==false, stage, tone: relTone, notes: relNotes, affinity, trust, tension, hostile, warm, label: relationLabel },
        effects: effectList,
        memory: { snapshot: memSnap || null, turns: memoryRows(turns), hits: memoryRows(hits) },
        memoryText: memoryText.slice(0,1600),
        eu: euData || null,
        contextText: contextText.slice(0, 5200),
        sources,
        bias: {
          affinity: Number.isFinite(affinity) ? affinity : 50,
          trust: Number.isFinite(trust) ? trust : 50,
          tension: Number.isFinite(tension) ? tension : 20,
          stage,
          hostile,
          warm,
          guardBias: Math.round((50 - (Number.isFinite(affinity) ? affinity : 50)) / 6),
          patienceBias: Math.round(((Number.isFinite(affinity) ? affinity : 50) - 50) / 6),
          trustBias: Math.round(((Number.isFinite(trust) ? trust : 50) - 50) / 6)
        }
      };
      cache.set(key, { at: Date.now(), data });
      if (cache.size > 24) {
        const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (oldest) cache.delete(oldest[0]);
      }
      return data;
    };
    const clear = (opts = {}) => {
      cache.clear();
      if (!opts.keepEntityNames) entityNameCache.clear();
    };
    // Entity Core의 장면 복장 해석기를 그대로 호출한다. 정사/탈의 신호가 있으면
    // 친밀·노출 복장을 우선하고, 장소만으로 노출 복장을 고르는 오탐은 코어가 막는다.
    const resolveSceneOutfit = async (scopeId, name = '', userText = '') => {
      try {
        const svc = serviceOf(sdk, 'entityCore', 'LIBRA_EntityCoreAPI');
        if (typeof svc?.resolveSceneOutfit !== 'function') return ipcFetch('libra.entity.core',{cmd:'resolveSceneOutfit',scopeId,name,scene:userText},2600);
        const res = await withTimeout(svc.resolveSceneOutfit(scopeId, name, userText), 2600, null);
        return res && typeof res === 'object' ? res : null;
      } catch (_) {
        return null;
      }
    };
    const previewSceneOutfit=async(scopeId,name,assetKey)=>{
      const svc=serviceOf(sdk,'entityCore','LIBRA_EntityCoreAPI');
      const result=typeof svc?.previewSceneOutfit==='function'
        ? await withTimeout(svc.previewSceneOutfit(scopeId,name,assetKey),15000,null)
        : await ipcFetch('libra.entity.core',{cmd:'previewSceneOutfit',scopeId,name,assetKey},15000);
      return result?.ok && result.outfit?.assetKey===assetKey ? result.outfit : null;
    };
    return { read, clear, resolveSceneOutfit, previewSceneOutfit };
  };
