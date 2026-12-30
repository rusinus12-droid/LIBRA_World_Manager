/* Game Weaver • single-scene rules and action catalogue. */
(function (global) {
  'use strict';

  const VERSION = '4.1.2';

  const GAUGE_KEYS = Object.freeze([
    'goal', 'control', 'risk', 'heat', 'bond', 'stamina', 'attention'
  ]);

  const GAUGE_META = Object.freeze({
    goal:      { key: 'goal',      label: '목표',   icon: '🎯', direction: 'up' },
    control:   { key: 'control',   label: '주도',   icon: '🎮', direction: 'up' },
    risk:      { key: 'risk',      label: '위험',   icon: '⚠️', direction: 'down' },
    heat:      { key: 'heat',      label: '열기',   icon: '🔥', direction: 'up' },
    bond:      { key: 'bond',      label: '교감',   icon: '💞', direction: 'up' },
    stamina:   { key: 'stamina',   label: '체력',   icon: '🫁', direction: 'up' },
    attention: { key: 'attention', label: '주목도', icon: '👁️', direction: 'down' }
  });

  const MODULES = Object.freeze({
    QTE: 'qte',
    TEMPO: 'tempo',
    BODY_TOOLS: 'bodyTools',
    DEEP_INTIMACY: 'deepIntimacy',
    STEALTH_ENV: 'stealthEnv',
    RPG_SYNC: 'rpgSync'
  });

  const TACTICS = Object.freeze({
    ...Object.fromEntries(Object.entries({
      date_route0:'첫 장소',date_route1:'두 번째 장소',date_route2:'세 번째 장소',date_route3:'네 번째 장소',
      date_activity:'함께 시간 보내기',date_help:'함께 대응하기',date_avoid:'잠시 피하기',
      date_ask:'오늘 하고 싶은 일 물어보기',date_cafe:'카페에서 쉬자고 제안',date_walk:'공원 산책 제안',date_art:'전시회 제안',
      date_taste:'서로 고른 디저트 나눠 먹기',date_view:'풍경을 보며 걷기',date_exhibit:'마음에 든 작품 소개하기',
      date_photo:'함께 사진 찍자고 묻기',date_memory:'오늘 좋았던 순간 나누기',date_rest:'잠시 쉬며 속도 맞추기',
      date_next:'다른 날 다시 만나자고 제안',date_bye:'집에 가는 길 배웅하기'
    }).map(([id,label])=>[id,Object.freeze({id,label,role:'safe',deltas:{bond:2}})])),
    sleep: Object.freeze({id:'sleep',label:'수면',role:'manage',deltas:{risk:-3}}),
    garment: Object.freeze({id:'garment',label:'세부 의상 조정',role:'manage',deltas:{attention:1}}),
    request_pass: Object.freeze({ id:'request_pass', role:'setup', label:'통행 허가 요청', deltas:{bond:4, attention:4} }),
    pass_gate: Object.freeze({ id:'pass_gate', role:'safe', label:'허가를 제시하고 통과', deltas:{goal:25, risk:-8} }),
    // common
    observe: Object.freeze({
      id: 'observe', role: 'manage', label: '관찰',
      deltas: { goal: 3, control: 2, risk: -2, bond: 1 }
    }),
    private_place: Object.freeze({
      id: 'private_place', role: 'setup', label: '아무도 안 보는 곳으로',
      deltas: { attention: -15, control: 2, risk: -3, heat: 2 }
    }),
    take_initiative: Object.freeze({
      id: 'take_initiative', role: 'manage', label: '주도권 잡기',
      deltas: { control: 5, goal: 4, risk: 2, stamina: -2 }
    }),

    ability: Object.freeze({id:'ability',label:'능력 사용',role:'gamble',deltas:{stamina:-12,risk:3,control:6}}),
    order_meal: Object.freeze({id:'order_meal',label:'메뉴 주문',role:'safe',deltas:{bond:2}}),
    evidence: Object.freeze({id:'evidence',label:'증거 확보',role:'manage',deltas:{stamina:-3,control:4}}),
    deduce: Object.freeze({id:'deduce',label:'추론 검증',role:'setup',deltas:{control:5,risk:2}}),
    disarm: Object.freeze({id:'disarm',label:'함정 해제',role:'manage',deltas:{risk:4,stamina:-4}}),
    track: Object.freeze({id:'track',label:'흔적 추적',role:'safe',deltas:{stamina:-4,attention:2}}),
    // combat
    strike: Object.freeze({
      id: 'strike', role: 'gamble', label: '강공',
      deltas: { goal: 10, risk: 4, stamina: -3 }
    }),
    guard: Object.freeze({
      id: 'guard', role: 'safe', label: '방어',
      deltas: { control: 6, risk: -3, stamina: -1 }
    }),
    feint: Object.freeze({
      id: 'feint', role: 'setup', label: '페인트',
      deltas: { goal: 4, control: 2, risk: -2 }
    }),
    evade: Object.freeze({
      id: 'evade', role: 'safe', label: '회피',
      deltas: { control: 4, risk: -4 }
    }),
    parry: Object.freeze({
      id: 'parry', role: 'manage', label: '받아치기',
      deltas: { control: 7, risk: -5, stamina: -2 }
    }),
    intimidate: Object.freeze({
      id: 'intimidate', role: 'gamble', label: '위압',
      deltas: { goal: 5, control: 3, risk: 3, bond: -2 }
    }),

    // subdue
    approach: Object.freeze({
      id: 'approach', role: 'safe', label: '접근/포지션',
      deltas: { control: 4, risk: -2, attention: 2 }
    }),
    grapple: Object.freeze({
      id: 'grapple', role: 'gamble', label: '붙잡기',
      deltas: { control: 8, risk: -5, attention: 4, stamina: -3 }
    }),
    pin: Object.freeze({
      id: 'pin', role: 'gamble', label: '눌러 제압',
      deltas: { control: 9, risk: -6, attention: 5, stamina: -4 }
    }),
    restrain: Object.freeze({
      id: 'restrain', role: 'manage', label: '결박',
      deltas: { control: 8, risk: -6, attention: 4, stamina: -3 }
    }),
    gag: Object.freeze({
      id: 'gag', role: 'setup', label: '입막음',
      deltas: { control: 4, risk: -4, attention: -10, stamina: -2 }
    }),
    drag: Object.freeze({
      id: 'drag', role: 'gamble', label: '끌어내기',
      deltas: { control: 5, risk: -3, attention: 3, stamina: -4 }
    }),

    // adventure
    inspect: Object.freeze({
      id: 'inspect', role: 'manage', label: '지형 살피기',
      deltas: { goal: 5, risk: -3 }
    }),
    advance: Object.freeze({
      id: 'advance', role: 'gamble', label: '돌파',
      deltas: { goal: 12, risk: 4, stamina: -4 }
    }),
    cautious: Object.freeze({
      id: 'cautious', role: 'safe', label: '우회/신중',
      deltas: { goal: 5, risk: -5, stamina: -1 }
    }),
    tool: Object.freeze({
      id: 'tool', role: 'manage', label: '도구 활용',
      deltas: { goal: 9, risk: -2, stamina: -2 }
    }),
    assist: Object.freeze({
      id: 'assist', role: 'setup', label: '동행 호흡',
      deltas: { goal: 7, bond: 4, stamina: -2 }
    }),
    camp: Object.freeze({
      id: 'camp', role: 'safe', label: '정비',
      deltas: { goal: 1, risk: -4, stamina: 10 }
    }),
    endure: Object.freeze({
      id: 'endure', role: 'manage', label: '버티기',
      deltas: { risk: 3, heat: 5, stamina: -7 }
    }),
    escape: Object.freeze({
      id: 'escape', role: 'gamble', label: '도주',
      deltas: { risk: 5, stamina: -4 }
    }),

    // mission
    plan: Object.freeze({
      id: 'plan', role: 'setup', label: '작전 합의',
      deltas: { goal: 4, bond: 5, risk: -3 }
    }),
    split: Object.freeze({
      id: 'split', role: 'setup', label: '역할 분담',
      deltas: { goal: 10, risk: 4, attention: 2 }
    }),
    hide: Object.freeze({
      id: 'hide', role: 'manage', label: '함께 은폐',
      deltas: { risk: -6, bond: 2, attention: -15 }
    }),
    cover: Object.freeze({
      id: 'cover', role: 'safe', label: '서로 엄호',
      deltas: { bond: 6, risk: -4, stamina: -2 }
    }),
    improvise: Object.freeze({
      id: 'improvise', role: 'gamble', label: '즉석 대응',
      deltas: { goal: 12, risk: 6, stamina: -3 }
    }),
    regroup: Object.freeze({
      id: 'regroup', role: 'manage', label: '재정비/합류',
      deltas: { bond: 5, risk: -5, stamina: 3 }
    }),

    // stealth
    sneak: Object.freeze({
      id: 'sneak', role: 'safe', label: '은밀 이동',
      deltas: { goal: 10, risk: -2, attention: 2 }
    }),
    hideStealth: Object.freeze({
      id: 'hideStealth', role: 'manage', label: '은폐',
      deltas: { risk: -6, attention: -4 }
    }),
    distract: Object.freeze({
      id: 'distract', role: 'setup', label: '시선 돌리기',
      deltas: { risk: -3, attention: -20, stamina: -2 }
    }),
    lockpick: Object.freeze({
      id: 'lockpick', role: 'gamble', label: '잠금 해제',
      deltas: { goal: 12, risk: 3, attention: 2 }
    }),
    takedown: Object.freeze({
      id: 'takedown', role: 'gamble', label: '제압',
      deltas: { goal: 8, risk: 2, attention: 5, stamina: -3 }
    }),
    hold_breath: Object.freeze({
      id: 'hold_breath', role: 'manage', label: '숨죽이기',
      deltas: { risk: -4, attention: -6, stamina: -2 }
    }),

    // undercover
    bluff: Object.freeze({
      id: 'bluff', role: 'gamble', label: '연기/위장',
      deltas: { goal: 8, risk: 4, control: 2 }
    }),
    probe: Object.freeze({
      id: 'probe', role: 'setup', label: '떠보기',
      deltas: { goal: 10, risk: 3 }
    }),
    flatter: Object.freeze({
      id: 'flatter', role: 'safe', label: '비위 맞추기',
      deltas: { goal: 5, bond: 4, risk: -2 }
    }),
    deflect: Object.freeze({
      id: 'deflect', role: 'manage', label: '화제 전환',
      deltas: { control: 4, risk: -5 }
    }),
    bribe: Object.freeze({
      id: 'bribe', role: 'gamble', label: '거래/뇌물',
      deltas: { goal: 9, risk: 3, bond: -2 }
    }),

    // parley
    logic: Object.freeze({
      id: 'logic', role: 'setup', label: '논리',
      deltas: { goal: 8, control: 2, risk: -2 }
    }),
    empathy: Object.freeze({
      id: 'empathy', role: 'safe', label: '공감',
      deltas: { goal: 7, bond: 6, risk: -4 }
    }),
    bargain: Object.freeze({
      id: 'bargain', role: 'gamble', label: '조건 거래',
      deltas: { goal: 12, risk: 3 }
    }),
    pressure: Object.freeze({
      id: 'pressure', role: 'gamble', label: '압박',
      deltas: { goal: 9, risk: 5, control: 2 }
    }),
    honesty: Object.freeze({
      id: 'honesty', role: 'safe', label: '진심',
      deltas: { goal: 10, bond: 4, risk: -3 }
    }),

    // date
    compliment: Object.freeze({
      id: 'compliment', role: 'setup', label: '칭찬',
      deltas: { goal: 7, bond: 4, heat: 2 }
    }),
    tease: Object.freeze({
      id: 'tease', role: 'gamble', label: '가벼운 장난',
      deltas: { goal: 8, heat: 4, risk: 2 }
    }),
    listen: Object.freeze({
      id: 'listen', role: 'safe', label: '경청',
      deltas: { goal: 6, bond: 7, heat: 2 }
    }),
    sincere: Object.freeze({
      id: 'sincere', role: 'manage', label: '진솔한 고백',
      deltas: { goal: 10, bond: 6, heat: 3 }
    }),
    touch_light: Object.freeze({
      id: 'touch_light', role: 'gamble', label: '가벼운 스킨십',
      deltas: { goal: 5, heat: 6, bond: 2, risk: 1 }
    }),
    gift: Object.freeze({
      id: 'gift', role: 'setup', label: '작은 배려',
      deltas: { goal: 7, bond: 5, heat: 2 }
    }),

    // intimacy
    gentle: Object.freeze({
      id: 'gentle', role: 'manage', label: '부드럽게',
      deltas: { heat: 8, bond: 6, risk: -4, control: 2 }
    }),
    passionate: Object.freeze({
      id: 'passionate', role: 'gamble', label: '강하게 이끌기',
      deltas: { heat: 14, bond: 3, risk: 4, stamina: -4 }
    }),
    whisper: Object.freeze({
      id: 'whisper', role: 'safe', label: '속삭임',
      deltas: { heat: 6, bond: 5, control: 2, risk: -4 }
    }),
    tease_slow: Object.freeze({
      id: 'tease_slow', role: 'setup', label: '느린 애태우기',
      deltas: { heat: 10, control: 3, risk: 2 }
    }),
    yield: Object.freeze({
      id: 'yield', role: 'safe', label: '주도권 맡기기',
      deltas: { heat: 6, bond: 5, control: -3, risk: -3 }
    }),
    gaze: Object.freeze({
      id: 'gaze', role: 'safe', label: '시선 맞추기',
      deltas: { bond: 6, heat: 4, control: 1 }
    }),

    // nonintimate
    teaseDetached: Object.freeze({
      id: 'teaseDetached', role: 'safe', label: '애태우기',
      deltas: { heat: 8, control: 2, risk: 3, bond: -2 }
    }),
    demand: Object.freeze({
      id: 'demand', role: 'gamble', label: '요구/주도',
      deltas: { heat: 5, control: 5, risk: 3, bond: -3 }
    }),
    keep_distance: Object.freeze({
      id: 'keep_distance', role: 'manage', label: '거리 유지',
      deltas: { risk: -2, bond: -6, control: 3, heat: -2 }
    }),

    // bodyTools module
    touch_part: Object.freeze({
      id: 'touch_part', role: 'safe', label: '부위 접촉',
      deltas: { heat: 7, bond: 3, risk: -1, control: 1 }
    }),
    undress_layer: Object.freeze({
      id: 'undress_layer', role: 'gamble', label: '옷 벗기기',
      deltas: { heat: 8, risk: 3, control: 2 }
    }),
    undress_all: Object.freeze({
      id: 'undress_all', role: 'gamble', label: '모두 벗기기',
      deltas: { heat: 14, risk: 7, control: 3, stamina: -2 }
    }),
    join: Object.freeze({
      id: 'join', role: 'gamble', label: '결합하기',
      deltas: { heat: 12, bond: 4, control: 2, risk: -3, stamina: -5 }
    }),
    pace: Object.freeze({
      id: 'pace', role: 'setup', label: '속도 조절',
      deltas: { heat: 6, control: 2, stamina: -2 }
    }),

    // deepIntimacy module
    caress: Object.freeze({
      id: 'caress', role: 'safe', label: '살며시 어루만지기',
      deltas: { heat: 10, bond: 8, risk: -4, control: 2 }
    }),
    kiss_deep: Object.freeze({
      id: 'kiss_deep', role: 'setup', label: '깊게 키스하기',
      deltas: { heat: 12, bond: 7, risk: -3 }
    }),
    foreplay: Object.freeze({
      id: 'foreplay', role: 'setup', label: '애무로 고조시키기',
      deltas: { heat: 15, bond: 5, risk: 2, stamina: -3 }
    }),
    pace_slow: Object.freeze({
      id: 'pace_slow', role: 'manage', label: '천천히 이어가기',
      deltas: { heat: 7, bond: 5, control: 2, stamina: -2 }
    }),
    pace_fast: Object.freeze({
      id: 'pace_fast', role: 'gamble', label: '빠르게 몰아가기',
      deltas: { heat: 16, risk: 5, stamina: -6 }
    }),
    aftercare: Object.freeze({
      id: 'aftercare', role: 'manage', label: '여운을 달래기',
      deltas: { heat: -5, bond: 8, risk: -4, stamina: 5 }
    }),
    position: Object.freeze({
      id: 'position', role: 'setup', label: '체위 선택',
      deltas: { heat: 12, control: 4, risk: 3, stamina: -3 }
    }),
    condom: Object.freeze({
      id: 'condom', role: 'safe', label: '콘돔 장착',
      deltas: { risk: -2, control: 2 }
    }),
    internal_ejaculation: Object.freeze({
      id: 'internal_ejaculation', role: 'gamble', label: '질내사정',
      deltas: { heat: 18, bond: 4, stamina: -5, risk: 5 }
    }),
    external_ejaculation: Object.freeze({
      id: 'external_ejaculation', role: 'gamble', label: '질외사정',
      deltas: { heat: 14, control: 2, stamina: -4, risk: 3 }
    })
  });

  const TACTIC_LIST = Object.freeze(Object.values(TACTICS));

  function textOf(value) {
    return String(value == null ? '' : value).trim();
  }

  function clamp(value, min = 0, max = 100) {
    const number = Number(value);
    if (!Number.isFinite(number)) return min;
    return Math.max(min, Math.min(max, Math.round(number)));
  }

  function isPlainObject(value) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
  }

  function tacticById(id,scene) {
    const d=scene?.objective?.date;
    if ((d?.spots || d?.customSpot) && Object.hasOwn(TACTICS,id)) {
      const spot=d.spots?.[id];
      const label=spot ? (d.proposal && id===d.preference?'제안 수락 · ':'')+spot.name+' · '+spot.doing :
        id==='date_activity'?(d.customSpot||d.spots?.[d.course])?.doing:id==='date_help'?d.event?.help:id==='date_avoid'?d.event?.avoid:'';
      if (label) return {...TACTICS[id],label};
    }
    return Object.prototype.hasOwnProperty.call(TACTICS,textOf(id)) ? TACTICS[textOf(id)] : null;
  }

  function ruleMatches(rule, gauges = {}) {
    if (!rule || !rule.key) return false;
    const value = Number(gauges[rule.key] ?? 0);
    const target = Number(rule.value);
    if (!Number.isFinite(value) || !Number.isFinite(target)) return false;
    const op = textOf(rule.op || 'gte');
    if (op === 'gte') return value >= target;
    if (op === 'lte') return value <= target;
    if (op === 'gt') return value > target;
    if (op === 'lt') return value < target;
    if (op === 'eq') return value === target;
    return false;
  }

  function ruleMatchesWithAlso(rule, gauges) {
    if (!ruleMatches(rule, gauges)) return false;
    return (Array.isArray(rule?.also) ? rule.also : []).every(also => ruleMatches(also, gauges));
  }

  // Stages are data owned by the engine. Saved games carry only the route key and cursor.
  const step = (label,...actions) => ({label,actions});
  const scan=step('주변 조사','inspect','observe');
  const enemies={
    boss:['던전 수호자',160,[['파쇄격',13],['광폭 강타',23],['방패 밀치기',9]]],
    hunt:['사냥감',78,[['물어뜯기',9],['도약 공격',16],['할퀴기',7]]],
    combat:['적 전사',100,[['베기',10],['내려치기',18],['견제',7]]]
  };
  function spawnEnemy(kind,source) {
    const [fallback,maxHp,skills]=enemies[kind];
    const name=textOf(source).match(/(?:고대의? |거대 |붉은 |검은 |얼음 |화염 )?(?:드래곤|용왕|마왕|오우거|오크|고블린|슬라임|늑대|와이번|트롤|미노타우로스|골렘|리치왕|해골 기사|산적|도적|암살자|기사단장|수호자|흑룡|거미|멧돼지)/)?.[0] || fallback;
    if (/드래곤|흑룡|와이번/.test(name)) return {name,maxHp,hp:maxHp,skills:[{name:'꼬리 휘두르기',power:12},{name:'화염 숨결',power:22},{name:'발톱 공격',power:9}],round:0,exposed:false};
    return {name,maxHp,hp:maxHp,skills:skills.map(([name,power])=>({name,power})),round:0,exposed:false};
  }
  function enemyIntent(enemy) {
    if (!enemy?.hp) return null;
    const skill=enemy.skills[enemy.round%enemy.skills.length];
    return {...skill,power:skill.power+(enemy.maxHp>=150 && enemy.hp<=enemy.maxHp/2 ? 5 : 0)};
  }
  function fight(scene,id,action) {
    const foe=scene.objective.enemy;
    const skill=enemyIntent(foe);
    if (!skill) return null;
    const campaign=scene.campaign;
    const stats=campaign ? effectiveCampaignStats(campaign) : null;
    const ok=!action.rejected && !action.godmod && !action.unclassified && action.qteResult!=='miss';
    const learned=id==='ability' && ok && campaign?.skills?.length
      ? campaign.skills.find(s=>s.id===action.skillId) || campaign.skills.reduce((a,b)=>a.power>=b.power?a:b)
      : null;
    const power={strike:26,ability:learned?.power || 42,parry:14,feint:10,takedown:32,grapple:12,pin:16};
    const setup=ok && ['feint','track','inspect','observe','guard'].includes(id);
    const base=ok && Object.hasOwn(power,id) ? power[id] : 0;
    const attackScale=campaign ? 1 + stats.str*0.015 + stats.agi*0.01 + campaign.level*0.01 : 1;
    const damage=Math.min(foe.hp,Math.round(base*attackScale*(foe.exposed?1.6:1)*(action.qteResult==='perfect'?1.3:1)));
    foe.hp-=damage;
    const defend=ok && (['guard','evade','parry'].includes(id) || ['star_ward','shadow_step'].includes(learned?.id));
    const rawIncoming=!foe.hp || (defend && id!=='parry') ? 0 : defend ? Math.ceil(skill.power*.3) : skill.power;
    const mitigation=campaign ? 1 - Math.min(0.3, stats.vit*0.012) : 1;
    const incoming=Math.ceil(rawIncoming*mitigation);
    scene.gauges.stamina=Math.max(0,scene.gauges.stamina-incoming);
    foe.exposed=foe.hp>0 && (setup || ['rift_slash','warding_light'].includes(learned?.id) || (foe.exposed && !damage));
    foe.round++;
    return {name:foe.name,hp:foe.hp,damage,incoming,skill:skill.name,usedSkill:learned?.name||'',defend,exposed:foe.exposed};
  }
  const routes = {
    date:[step('취향 알아보기','date_ask','listen'),step('함께 갈 곳 정하기','date_cafe','date_walk','date_art'),
      step('함께 시간 보내기','date_photo'),step('추억 나누기','date_memory','honesty'),step('마무리','date_next','date_bye')],
    boss:[step('보스 처치','strike','ability','parry')],
    hunt:[step('사냥감 처치','strike','ability','parry')],
    combat:[step('적 제압','strike','ability','parry')],
    explore:[scan,step('경로 확인','track','cautious','plan'),step('탐색 지점 진입','advance','sneak'),step('발견물 확인','inspect','observe','tool')],
    mystery:[scan,step('단서 확보','evidence','probe'),step('증언과 증거 대조','logic','listen','probe'),step('가설 검증','deduce')],
    dungeon:[scan,step('함정 돌파','disarm','cautious','ability'),step('통로 개방','lockpick','tool','advance'),step('심층 진입','advance','sneak'),step('최종 구역 확보','inspect','strike','ability')],
    ability:[step('발동 조건 확인','observe','inspect','plan'),step('능력 발동','ability'),step('효과 확인','observe','inspect')],
    meal:[step('메뉴 확인','observe','inspect'),step('일행의 의견 확인','listen','empathy','probe'),step('주문 결정','plan','honesty','bargain'),step('주문 전달','order_meal')],
    passage:[step('조건 확인','observe','listen','probe'),step('허가 획득','request_pass'),step('통과','pass_gate')]
  };
  const routeRules = [
    ['date',/데이트|소개팅|첫 만남을 즐|둘만의 나들이/,'서로의 취향을 알아가며 데이트를 즐긴다'],
    ['boss',/보스(?!턴)|마왕|우두머리|\bboss\b/i,'보스의 공격 패턴을 읽고 빈틈을 만들어 쓰러뜨린다'],
    ['mystery',/추리|범인|살인 사건|사건 현장|증거|용의자|단서|수수께끼|알리바이/,'현장의 단서를 모아 추리하고 가설을 검증한다'],
    ['hunt',/사냥|수렵|토벌|(?:몬스터|마물|괴물|슬라임|고블린|늑대|오크|트롤|드래곤|골렘|오우거).{0,18}(?:처치|잡|추적|발견|나타|몰려|쓰러|죽이|무찌|무찔|격파|덮쳐|달려들|공격)/,'사냥감의 약점을 노려 제압한다'],
    ['dungeon',/던전|미궁|던젼|dungeon/i,'던전의 함정을 넘어 최종 구역을 확보한다'],
    ['ability',/(?:능력|스킬|마법|주문|이능|초능력).{0,10}(?:발동|시전|사용|시험|연습|써 보)|(?:파이어볼|화염구|텔레포트|치유술)/,'능력의 발동 조건을 확인하고 사용한 뒤 효과를 살핀다'],
    ['combat',/전투|교전|격투|결투|몸싸움|칼싸움|공격해 왔|공격해왔|(?:적|적군|상대)(?:을|를)?\s*(?:처치|제압|쓰러|무찌|무찔|격파)|전장|습격|쓰러뜨려야|무찔러야/,'전투에서 상대의 빈틈을 만들어 제압한다'],
    ['explore',/탐색|탐사|수색|탐험|유적|미지의|동굴|보물찾기/,'주변을 탐색해 안전한 경로와 발견물을 확인한다'],
    ['meal',/메뉴.{0,30}주문|식사 주문/,'메뉴를 확인하고 함께 주문을 마친다'],
    ['passage',/통행 조건|통행 허가를 (?:얻|받)/,'통행 조건을 확인하고 허가를 얻어 통과한다']
  ];

  // ── 원정(탐색 퀘스트 · 층별 던전) ──
  // 숨은 미로, 이벤트 확률, 적의 HP 같은 내부 수치는 campaignView/describeObjective로 내보내지 않는다.
  const CAMPAIGN_KINDS = Object.freeze(['dungeon', 'quest']);
  const CAMPAIGN_TONES = Object.freeze(['serious', 'comedy']);
  const CAMPAIGN_DEFAULT_FLOORS = 3;
  const CAMPAIGN_MAX_FLOORS = 10;
  const CAMPAIGN_MAX_LEVEL = 20;

  const CAMPAIGN_FLOOR_TABLE = Object.freeze({
    serious: Object.freeze([
      { name: '잿빛 회랑', boss: '잿빛 문지기', skills: [['재의 강타', 14], ['갈라진 틈', 20], ['무너지는 벽', 11]] },
      { name: '침묵의 예배당', boss: '기도하지 않는 사제', skills: [['찬송가', 16], ['무릎 꿇리기', 22], ['성수 세례', 12]] },
      { name: '심연의 눈', boss: '이름 없는 목격자', skills: [['시선', 18], ['형체 없는 손', 25], ['침묵의 파문', 13]] },
      { name: '무너진 성좌', boss: '별을 삼킨 자', skills: [['중력 왜곡', 20], ['성좌 붕괴', 27], ['빛의 부재', 15]] }
    ]),
    comedy: Object.freeze([
      { name: '두더지 아지트', boss: '두더지 두목', skills: [['흙 던지기', 12], ['땅굴 강타', 18], ['삽 휘두르기', 10]] },
      { name: '닌자 수련장', boss: '닌자 대장', skills: [['표창 세례', 13], ['연막 참격', 21], ['분신술', 9]] },
      { name: '금태양의 별장', boss: '황금 태양의 대리인', skills: [['금빛 미소', 15], ['재력 과시', 23], ['졸개 부르기', 11]] },
      { name: '코즈믹 주차장', boss: '주차 요정', skills: [['견인', 14], ['층간 소음', 19], ['별의 주차권', 12]] }
    ])
  });

  const CAMPAIGN_AREA_NAMES = Object.freeze({
    dungeon: Object.freeze({
      serious: Object.freeze(['이끼 낀 회랑', '부서진 계단', '물방울 소리', '봉인된 문', '잿빛 제단', '어둠이 고인 우물']),
      comedy: Object.freeze(['미끄러운 복도', '간식 창고', '닌자 매복 구역', '금빛 응접실', '주차 금지 구역', '공구실'])
    }),
    quest: Object.freeze(['버려진 역', '안개 낀 골목', '서고의 뒷방', '지하 수로', '폐가의 응접실', '오래된 다리'])
  });

  const CAMPAIGN_CLUE_TEXT = Object.freeze([
    '젖은 발자국이 한 방향으로만 이어져 있다. 무언가를 끌고 간 자국이다.',
    '벽의 긁힌 자국이 목표가 있는 쪽을 가리킨다. 아직 누가 지나간 흔적이 남아 있다.',
    '버려진 장비 조각에 최근의 흙이 묻어 있다. 이 길이 폐쇄된 지 오래되지 않았다.',
    '멀리서 들리는 소리가 이쪽 방향과 겹친다. 발소리는 하나가 아니다.',
    '촛농이 굳은 방향과 공기의 흐름이 일치한다. 바깥으로 통하는 길이 가깝다.',
    '문틈에 끼인 천 조각과 발자국의 간격이 같은 방향을 가리킨다.',
    '바닥의 먼지가 한쪽만 쓸려 있다. 누군가 급히 지나간 자리다.',
    '낡은 표식이 가리키는 곳에서 같은 문양이 한 번 더 발견된다.'
  ]);

  const CAMPAIGN_SKILLS = Object.freeze([
    { id: 'rift_slash', name: '균열 베기', power: 48, desc: '공간의 틈을 베어 적의 자세를 무너뜨린다.' },
    { id: 'warding_light', name: '수호의 빛', power: 44, desc: '짧게 빛을 터뜨려 적의 시야를 빼앗는다.' },
    { id: 'shadow_step', name: '그림자 걸음', power: 46, desc: '그림자 사이를 건너뛰어 빈틈을 찌른다.' },
    { id: 'star_ward', name: '별의 수호', power: 52, desc: '별빛을 모아 방어막을 만들고 반격한다.' },
    { id: 'ember_burst', name: '잿불 폭발', power: 50, desc: '잿불을 한 점으로 모아 터뜨린다.' }
  ]);

  const CAMPAIGN_GEAR = Object.freeze([
    { id: 'iron_helm', name: '무쇠 투구', slot: 'head', bonus: { vit: 2 }, desc: '체력 +2' },
    { id: 'swift_boots', name: '신속의 장화', slot: 'feet', bonus: { agi: 2 }, desc: '민첩 +2' },
    { id: 'hunter_gloves', name: '사냥꾼의 장갑', slot: 'hands', bonus: { str: 2 }, desc: '힘 +2' },
    { id: 'sage_ring', name: '현자의 반지', slot: 'ring', bonus: { int: 2 }, desc: '지능 +2' },
    { id: 'lucky_charm', name: '행운의 부적', slot: 'charm', bonus: { luck: 2 }, desc: '행운 +2' },
    { id: 'warden_cloak', name: '수호자의 망토', slot: 'back', bonus: { vit: 1, int: 1 }, desc: '체력 +1 · 지능 +1' },
    { id: 'duelist_blade', name: '결투가의 검', slot: 'weapon', bonus: { str: 1, agi: 1 }, desc: '힘 +1 · 민첩 +1' },
    { id: 'star_lens', name: '별의 렌즈', slot: 'trinket', bonus: { int: 1, luck: 1 }, desc: '지능 +1 · 행운 +1' }
  ]);

  // 이벤트는 '무엇이 나타났는가'만 노출하고, 실제 확률·내부 분기·미로 좌표는 scene.campaign 내부에만 둔다.
  const CAMPAIGN_EVENTS = Object.freeze({
    trap: Object.freeze([
      { id: 'collapsing_floor', category: 'trap', title: '무너지는 발판', hint: '발밑에서 돌이 갈라지는 소리가 난다.', actions: ['inspect', 'disarm', 'evade', 'cautious', 'escape'], flee: true, success: { risk: -3, xp: 18 }, failure: { risk: 12, stamina: -8 } },
      { id: 'needle_ceiling', category: 'trap', title: '천장의 바늘', hint: '천장 틈으로 금속이 스치는 소리가 이어진다.', actions: ['inspect', 'disarm', 'evade', 'hold_breath', 'escape'], flee: true, success: { stamina: -2, xp: 16 }, failure: { risk: 10, stamina: -10 } },
      { id: 'cursed_bell', category: 'trap', title: '저주받은 종', hint: '닿지도 않았는데 낮은 종소리가 뼛속을 울린다.', actions: ['inspect', 'disarm', 'ability', 'cautious', 'escape'], flee: true, success: { risk: -2, xp: 20 }, failure: { risk: 14, attention: 8 } }
    ]),
    ero: Object.freeze([
      { id: 'succubus_mist', category: 'ero', title: '황홀의 안개', hint: '달콤한 냄새가 피어오르고 무릎에 힘이 빠진다.', actions: ['hold_breath', 'ability', 'evade', 'endure', 'escape'], flee: true, escapeBonus: -5, success: { heat: 5, stamina: -3, xp: 18 }, failure: { heat: 14, stamina: -8, risk: 6 } },
      { id: 'vine_cage', category: 'ero', title: '덩굴 우리', hint: '바닥의 덩굴이 발목을 휘감고 벽 쪽으로 끌어당긴다.', actions: ['ability', 'evade', 'disarm', 'endure', 'escape'], flee: true, success: { stamina: -4, xp: 20 }, failure: { heat: 12, risk: 8, stamina: -6 } },
      { id: 'pollen_bloom', category: 'ero', title: '마취 꽃가루', hint: '어디선가 꽃가루가 흩날리고 공기가 무거워진다.', actions: ['hold_breath', 'inspect', 'ability', 'endure', 'escape'], flee: true, success: { stamina: -3, xp: 16 }, failure: { heat: 10, stamina: -9 } }
    ]),
    surprise: Object.freeze({
      serious: Object.freeze([
        { id: 'wounded_knight', category: 'surprise', title: '부상당한 기사', hint: '피 묻은 갑옷을 끌며 한 기사가 벽에 기대어 숨을 고른다.', actions: ['observe', 'listen', 'empathy', 'bluff', 'escape'], flee: false, success: { bond: 7, xp: 24 }, failure: { risk: 7, attention: 6 } },
        { id: 'masked_stranger', category: 'surprise', title: '가면의 방문자', hint: '얼굴을 가린 인물이 횃불 앞에 서서 이쪽을 본다.', actions: ['observe', 'listen', 'bluff', 'probe', 'escape'], flee: true, success: { xp: 22, risk: -2 }, failure: { risk: 9, attention: 5 } },
        { id: 'lost_scribe', category: 'surprise', title: '길 잃은 기록관', hint: '두루마리를 끌어안은 기록관이 같은 길을 맴돌고 있다.', actions: ['listen', 'empathy', 'plan', 'probe', 'escape'], flee: false, success: { bond: 5, xp: 20 }, failure: { risk: 5, stamina: -3 } },
        { id: 'nameless_paladin', category: 'hiddenBoss', title: '무명의 성기사', hint: '문장이 지워진 갑옷의 기사가 길을 막고 검을 겨눈다.', actions: ['observe', 'strike', 'parry', 'ability', 'intimidate', 'escape'], flee: true, hiddenBoss: { name: '무명의 성기사', maxHp: 140, skills: [['맹세의 검', 16], ['철벽 방어', 20], ['최후의 일격', 11]] }, success: { xp: 70 }, failure: { risk: 8 } },
        { id: 'mirror_self', category: 'hiddenBoss', title: '거울 속의 자신', hint: '물에 비친 모습이 한 박자 늦게 고개를 든다.', actions: ['observe', 'logic', 'ability', 'strike', 'escape'], flee: true, hiddenBoss: { name: '거울 속의 자신', maxHp: 130, skills: [['뒤집힌 일격', 15], ['기억의 파편', 19], ['침묵의 손', 10]] }, success: { xp: 65 }, failure: { risk: 9 } }
      ]),
      comedy: Object.freeze([
        { id: 'ninja_ambush', category: 'hiddenBoss', title: '닌자가 나타났다', hint: '연막이 터지고 검은 그림자가 천장에서 거꾸로 내려온다.', actions: ['observe', 'strike', 'parry', 'ability', 'intimidate', 'escape'], flee: true, hiddenBoss: { name: '닌자', maxHp: 120, skills: [['표창', 12], ['연막 참격', 18], ['분신', 8]] }, success: { xp: 60 }, failure: { risk: 8 } },
        { id: 'pure_love_knight', category: 'hiddenBoss', title: '순애 기사가 나타났다', hint: '반짝이는 갑옷의 기사가 “그 마음을 지킬 맹세를 하겠다”고 외친다.', actions: ['observe', 'listen', 'empathy', 'bluff', 'strike', 'escape'], flee: true, hiddenBoss: { name: '순애 기사', maxHp: 135, skills: [['맹세의 일격', 15], ['순정 돌진', 21], ['눈물의 호소', 9]] }, success: { xp: 60 }, failure: { risk: 7 } },
        { id: 'golden_sun', category: 'hiddenBoss', title: '금태양이 나타났다', hint: '눈부신 금빛 미소와 함께 “주인공은 늘 한 걸음 늦지”라는 목소리가 울린다.', actions: ['observe', 'bluff', 'strike', 'parry', 'ability', 'escape'], flee: true, hiddenBoss: { name: '금태양', maxHp: 150, skills: [['금빛 미소', 16], ['재력 과시', 23], ['졸개 호출', 11]] }, success: { xp: 70 }, failure: { risk: 9 } }
      ])
    }),
    cosmic: Object.freeze([
      { id: 'nameless_eye', category: 'cosmic', title: '이름 없는 눈', hint: '벽의 틈에서 거대한 눈이 천천히 깜빡인다.', actions: ['observe', 'logic', 'ability', 'hold_breath', 'escape'], flee: true, escapeBonus: -10, success: { risk: 6, xp: 30 }, failure: { risk: 18, stamina: -10 } },
      { id: 'geometry_hymn', category: 'cosmic', title: '기하학의 성가', hint: '직각이어야 할 복도가 구부러지고, 공간 자체가 낮게 노래한다.', actions: ['observe', 'logic', 'ability', 'hold_breath', 'escape'], flee: true, escapeBonus: -8, success: { risk: 7, xp: 34 }, failure: { risk: 20, stamina: -12 } },
      { id: 'star_well', category: 'cosmic', title: '별이 내려앉은 우물', hint: '우물 바닥에 별이 떠 있다. 내려다볼수록 하늘이 가까워진다.', actions: ['observe', 'logic', 'ability', 'camp', 'escape'], flee: true, escapeBonus: -6, success: { risk: 5, xp: 32 }, failure: { risk: 17, stamina: -9 } }
    ]),
    despair: Object.freeze([
      { id: 'expedition_remains', category: 'despair', title: '돌아오지 못한 원정대', hint: '부서진 방패와 식량 자루가 한곳에 쌓여 있다. 전부 오래되었다.', actions: ['camp', 'empathy', 'plan', 'regroup', 'escape'], flee: false, success: { stamina: 4, xp: 22 }, failure: { risk: 10, stamina: -6 } },
      { id: 'unanswered_prayer', category: 'despair', title: '응답 없는 기도', hint: '벽에 새겨진 기도문이 같은 문장을 수백 번 반복한다.', actions: ['camp', 'empathy', 'plan', 'logic', 'escape'], flee: true, success: { risk: -2, xp: 24 }, failure: { risk: 12, stamina: -5 } },
      { id: 'endless_descent', category: 'despair', title: '끝없는 하강', hint: '계단을 내려도 같은 층의 표식이 다시 나타난다.', actions: ['camp', 'plan', 'logic', 'regroup', 'escape'], flee: true, escapeBonus: -4, success: { stamina: -3, xp: 26 }, failure: { risk: 13, stamina: -8 } }
    ]),
    comedy: Object.freeze([
      { id: 'toll_imp', category: 'trap', title: '던전 통행료 징수관', hint: '작은 악마가 “통행료는 동전 세 닢”이라며 손을 내민다.', actions: ['bluff', 'bargain', 'intimidate', 'observe', 'escape'], flee: true, success: { risk: -2, xp: 20 }, failure: { stamina: -5, risk: 4 } },
      { id: 'mimic_chest', category: 'surprise', title: '말 많은 미믹', hint: '보물상자가 하품을 하며 “닫아 줄래?”라고 묻는다.', actions: ['observe', 'listen', 'bluff', 'strike', 'escape'], flee: true, success: { xp: 22 }, failure: { risk: 7, stamina: -4 } }
    ])
  });

  function campaignKindOf(value) {
    const kind = textOf(value);
    return CAMPAIGN_KINDS.includes(kind) ? kind : '';
  }

  function hashText(value) {
    let hash = 2166136261;
    const text = String(value == null ? '' : value);
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    let state = seed >>> 0;
    return function random() {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function campaignRoll(campaign, turn, salt, ...parts) {
    return hashText([campaign.seed, campaign.floor, campaign.progress, turn, salt, ...parts].join('|')) / 4294967296;
  }

  function inferCampaignPersonality(value) {
    const text = textOf(value).toLowerCase();
    return {
      coward: /비겁|겁쟁이|소심|겁이 많|겁많|도망|회피형/.test(text),
      brave: /용감|대담|기사|정의|겁이 없|의협|불굴/.test(text),
      kind: /친절|다정|배려|상냥|선량|자애|동료를/.test(text)
    };
  }

  function normalizeCampaignSettings(raw = {}) {
    const direct = isPlainObject(raw) ? raw : {};
    const source = isPlainObject(direct.settings) ? { ...direct, ...direct.settings } : direct;
    return {
      tone: source.tone === 'comedy' ? 'comedy' : 'serious',
      cosmicHorror: source.cosmicHorror === true,
      deathAllowed: source.deathAllowed === true,
      eroTraps: source.eroTraps !== false,
      hiddenBosses: source.hiddenBosses !== false
    };
  }

  function campaignOptionSource(options = {}) {
    const nested = options.campaign === true ? {} : (isPlainObject(options.campaign) ? options.campaign : null);
    const dungeon = isPlainObject(options.dungeon) ? { ...options.dungeon, kind: 'dungeon' } : null;
    const quest = isPlainObject(options.quest) ? { ...options.quest, kind: 'quest' } : null;
    const activity = campaignKindOf(options.activity);
    const source = nested || dungeon || quest;
    if (!source && !activity) return null;
    return {
      ...(source || {}),
      ...(activity ? { kind: activity } : {})
    };
  }

  function normalizeCampaignOptions(options = {}, objectiveText = '') {
    const raw = campaignOptionSource(options);
    if (!raw) return null;
    const inferred = inferMission(objectiveText);
    if (inferred?.kind==='date') return null;
    const detectedKind = inferred?.kind === 'dungeon' || /던전|미궁|던젼/i.test(textOf(objectiveText))
      ? 'dungeon'
      : (inferred?.kind === 'explore' || /탐색|탐험|수색|유적|미지의|동굴|보물찾기|단서를 찾/i.test(textOf(objectiveText))
        ? 'quest'
        : '');
    const kind = campaignKindOf(raw.kind) || detectedKind;
    if (!kind) return null;
    const floors = kind === 'dungeon'
      ? clamp(Math.round(Number(raw.floors) || CAMPAIGN_DEFAULT_FLOORS), 1, CAMPAIGN_MAX_FLOORS)
      : 0;
    const seed = (Number(raw.seed) >>> 0) || hashText(`${objectiveText}|${kind}|${Number(options.seed) || 0}|${raw.tone || ''}`) || 0x9e3779b9;
    const personalitySource = isPlainObject(raw.personality) ? raw.personality : inferCampaignPersonality(`${objectiveText} ${textOf(raw.personality)} ${textOf(raw.protagonist)} ${textOf(raw.sourceText)}`);
    return {
      kind,
      objectiveText: textOf(objectiveText),
      seed,
      settings: normalizeCampaignSettings(raw),
      floors,
      party: (Array.isArray(raw.party) ? raw.party : []).map(textOf).filter(Boolean).slice(0, 6),
      personality: {
        coward: personalitySource.coward === true,
        brave: personalitySource.brave === true,
        kind: personalitySource.kind === true
      }
    };
  }

  function buildCampaignMaze(campaign) {
    const width = 7;
    const height = 7;
    const total = width * height;
    const cells = Array.from({ length: total }, () => ({ n: true, e: true, s: true, w: true }));
    const visited = new Uint8Array(total);
    const stack = [0];
    visited[0] = 1;
    const random = mulberry32(hashText(`${campaign.seed}|${campaign.kind}|${campaign.floor}|maze`));
    const open = (a, b, dir) => {
      cells[a][dir] = false;
      cells[b][{ n: 's', s: 'n', e: 'w', w: 'e' }[dir]] = false;
    };
    while (stack.length) {
      const at = stack[stack.length - 1];
      const x = at % width;
      const y = Math.floor(at / width);
      const options = [];
      if (y > 0 && !visited[at - width]) options.push([at - width, 'n']);
      if (x < width - 1 && !visited[at + 1]) options.push([at + 1, 'e']);
      if (y < height - 1 && !visited[at + width]) options.push([at + width, 's']);
      if (x > 0 && !visited[at - 1]) options.push([at - 1, 'w']);
      if (!options.length) { stack.pop(); continue; }
      const [next, dir] = options[Math.floor(random() * options.length)];
      open(at, next, dir);
      visited[next] = 1;
      stack.push(next);
    }
    const previous = new Int32Array(total).fill(-1);
    const queue = [0];
    previous[0] = 0;
    for (let head = 0; head < queue.length && previous[total - 1] < 0; head++) {
      const at = queue[head];
      const x = at % width;
      const y = Math.floor(at / width);
      const nexts = [];
      if (!cells[at].n && y > 0) nexts.push(at - width);
      if (!cells[at].e && x < width - 1) nexts.push(at + 1);
      if (!cells[at].s && y < height - 1) nexts.push(at + width);
      if (!cells[at].w && x > 0) nexts.push(at - 1);
      for (const next of nexts) {
        if (previous[next] >= 0) continue;
        previous[next] = at;
        queue.push(next);
      }
    }
    const path = [];
    let cursor = total - 1;
    if (previous[cursor] < 0) return buildCampaignMaze({ ...campaign, seed: hashText(`${campaign.seed}|retry`) });
    while (cursor !== 0) { path.push(cursor); cursor = previous[cursor]; }
    path.push(0);
    path.reverse();
    const areas = CAMPAIGN_AREA_NAMES[campaign.kind === 'dungeon' ? 'dungeon' : 'quest'];
    const areaList = campaign.kind === 'dungeon'
      ? areas[campaign.settings.tone] || areas.serious
      : areas;
    const checkpointCount = campaign.kind === 'quest' ? 3 : 2;
    const checkpoints = [];
    const used = new Set();
    for (let i = 0; i < checkpointCount; i++) {
      let index = Math.round((path.length - 1) * (i + 1) / (checkpointCount + 1));
      while (used.has(index) && index < path.length - 2) index++;
      while (used.has(index) && index > 1) index--;
      used.add(index);
      const clueIndex = (campaign.floor * 7 + i * 3 + campaign.seed) % CAMPAIGN_CLUE_TEXT.length;
      checkpoints.push({
        id: `${campaign.kind}:${campaign.floor}:${i + 1}`,
        title: `단서 ${i + 1}`,
        pathIndex: index,
        found: false,
        hint: CAMPAIGN_CLUE_TEXT[clueIndex]
      });
    }
    const areaIndex = (campaign.floor + hashText(`${campaign.seed}|area`)) % areaList.length;
    const zones = [];
    for (let i = 0; i < Math.min(4, areaList.length); i++) {
      zones.push(areaList[(areaIndex + i) % areaList.length]);
    }
    return {
      width,
      height,
      cells,
      path,
      checkpoints,
      area: zones[0] || areaList[areaIndex],
      zones,
      deadEnds: cells.filter((cell, index) => {
        if (index === 0 || index === total - 1) return false;
        return [cell.n, cell.e, cell.s, cell.w].filter(Boolean).length >= 3;
      }).length
    };
  }

  function effectiveCampaignStats(campaign) {
    const stats = { str: 5, agi: 5, vit: 5, int: 5, luck: 5, ...(campaign?.stats || {}) };
    for (const item of campaign?.gear || []) {
      for (const [key, value] of Object.entries(item?.bonus || {})) {
        if (Object.hasOwn(stats, key)) stats[key] += Number(value) || 0;
      }
    }
    return stats;
  }

  function campaignFloorDefinition(campaign) {
    const table = CAMPAIGN_FLOOR_TABLE[campaign.settings.tone] || CAMPAIGN_FLOOR_TABLE.serious;
    const base = table[(campaign.floor - 1) % table.length];
    if (campaign.floor > table.length) {
      return {
        name: `${campaign.floor}층`,
        boss: `${campaign.floor}층의 주인`,
        skills: base.skills
      };
    }
    return base;
  }

  function spawnCampaignBoss(scene, override = null) {
    const campaign = scene.campaign;
    const definition = campaignFloorDefinition(campaign);
    const floor = campaign.floor;
    const maxHp = Math.max(40, Math.round(
      Number(override?.maxHp) || (150 + (floor - 1) * 65 + (campaign.level - 1) * 12)
    ));
    const rawSkills = Array.isArray(override?.skills) && override.skills.length
      ? override.skills
      : definition.skills;
    return {
      name: textOf(override?.name) || definition.boss,
      maxHp,
      hp: maxHp,
      skills: rawSkills.map(([name, power]) => ({ name: textOf(name) || '공격', power: Number(power) || 10 })),
      round: 0,
      exposed: false
    };
  }

  function grantCampaignXp(scene, amount) {
    const campaign = scene.campaign;
    const gained = Math.max(0, Math.round(Number(amount) || 0));
    if (!campaign || !gained) return { gained: 0, levels: 0, level: campaign?.level || 1 };
    campaign.xp += gained;
    let levels = 0;
    while (campaign.xp >= campaign.xpNext && campaign.level < CAMPAIGN_MAX_LEVEL) {
      campaign.xp -= campaign.xpNext;
      campaign.level += 1;
      levels += 1;
      Object.keys(campaign.stats).forEach(key => { campaign.stats[key] += 1; });
      campaign.xpNext = Math.round(80 + campaign.level * 55);
      scene.gauges.stamina = clamp(scene.gauges.stamina + 12);
    }
    return { gained, levels, level: campaign.level };
  }

  function grantCampaignReward(scene, forcedKind = '') {
    const campaign = scene.campaign;
    if (!campaign) return null;
    const kind = forcedKind || (campaign.kind === 'quest' ? 'gear' : (campaign.floor % 2 === 1 ? 'skill' : 'gear'));
    if (kind === 'skill') {
      const index = hashText(`${campaign.seed}|${campaign.floor}|skill`) % CAMPAIGN_SKILLS.length;
      const template = CAMPAIGN_SKILLS[index];
      const existing = campaign.skills.find(skill => skill.id === template.id);
      if (existing) {
        existing.power += 4;
        campaign.lastReward = { kind: 'skill', name: template.name, desc: `${template.desc} (강화 +4)`, turn: scene.turn };
      } else {
        campaign.skills.push({ ...template });
        campaign.lastReward = { kind: 'skill', name: template.name, desc: template.desc, turn: scene.turn };
      }
    } else {
      const index = hashText(`${campaign.seed}|${campaign.floor}|gear`) % CAMPAIGN_GEAR.length;
      const template = CAMPAIGN_GEAR[index];
      const item = { ...template };
      campaign.gear.push(item);
      campaign.lastReward = { kind: 'gear', name: template.name, desc: template.desc, turn: scene.turn };
    }
    return campaign.lastReward;
  }

  function createCampaignState(kindValue, raw = {}, objectiveText = '') {
    const kind = campaignKindOf(kindValue);
    if (!kind) return null;
    const normalized = raw && raw.settings && raw.seed && raw.floors != null && raw.personality
      ? raw
      : null;
    const options = normalized || normalizeCampaignOptions({ campaign: { ...(raw || {}), kind } }, objectiveText) || normalizeCampaignOptions({ campaign: { kind } }, objectiveText);
    if (!options) return null;
    const campaign = {
      version: 1,
      kind,
      seed: options.seed,
      text: textOf(objectiveText),
      settings: options.settings,
      level: 1,
      xp: 0,
      xpNext: 135,
      stats: { str: 5, agi: 5, vit: 5, int: 5, luck: 5 },
      gear: [],
      skills: [],
      floors: options.floors,
      floor: 1,
      cleared: 0,
      phase: 'exploring',
      status: 'ongoing',
      progress: 0,
      clues: [],
      pendingEvent: null,
      eventBoss: null,
      lastEvent: null,
      lastReward: null,
      lastSurvival: null,
      lastMove: null,
      escapes: 0,
      deaths: [],
      party: options.party,
      personality: options.personality,
      log: []
    };
    campaign.maze = buildCampaignMaze(campaign);
    return campaign;
  }

  function campaignPathEnd(campaign) {
    return Math.max(1, (campaign?.maze?.path?.length || 2) - 1);
  }

  function campaignZone(campaign) {
    const zones = campaign?.maze?.zones;
    if (!Array.isArray(zones) || !zones.length) return campaign?.maze?.area || '';
    const pathEnd = campaignPathEnd(campaign);
    const ratio = Math.max(0, Math.min(0.999, (Number(campaign?.progress) || 0) / pathEnd));
    return zones[Math.min(zones.length - 1, Math.floor(ratio * zones.length))] || zones[0];
  }
  function campaignPlace(campaign) {
    const name=(campaign.kind==='dungeon'?campaign.floor+'층 · ':'')+campaignZone(campaign);
    return {name,people:0,attention:0,privacy:100,kind:'private',source:'campaign'};
  }
  // A side passage in the generated tree cannot rejoin the solution path.
  function sidePassage(campaign,from,to) {
    const {path,cells,width}=campaign.maze;
    for(let i=from;i<to;i++){
      const cell=path[i];
      for(const [dir,offset] of [['n',-width],['s',width],['w',-1],['e',1]]){
        const branch=cell+offset;
        if (!cells[cell][dir] && !path.includes(branch) && !campaign.checkedPaths?.includes(branch)) return branch;
      }
    }
    return null;
  }

  function campaignClueTotal(campaign) {
    return campaign?.maze?.checkpoints?.length || 0;
  }

  function campaignCluesFound(campaign) {
    return campaign?.clues?.length || 0;
  }

  function campaignFloorProgress(campaign) {
    const pathEnd = campaignPathEnd(campaign);
    const pathFraction = Math.max(0, Math.min(1, (Number(campaign?.progress) || 0) / pathEnd));
    const clueFraction = campaignClueTotal(campaign)
      ? campaignCluesFound(campaign) / campaignClueTotal(campaign)
      : 0;
    return Math.max(0, Math.min(0.8, (pathFraction * 0.75 + clueFraction * 0.25) * 0.8));
  }

  function campaignProgress(scene) {
    const campaign = scene?.campaign;
    const target = Number(scene?.objective?.successRules?.[0]?.value) || 100;
    if (!campaign) return 0;
    if (campaign.status === 'cleared') return target;
    if (campaign.kind === 'quest') {
      const pathEnd = campaignPathEnd(campaign);
      const base = Math.max(0, Math.min(1, (Number(campaign.progress) || 0) / pathEnd));
      const clue = campaignClueTotal(campaign) ? campaignCluesFound(campaign) / campaignClueTotal(campaign) : 1;
      return Math.min(target - 1, Math.floor(target * (base * 0.65 + clue * 0.35)));
    }
    const floors = Math.max(1, Number(campaign.floors) || 1);
    const floorEnemy = scene.objective?.enemy || null;
    let floorFraction = campaignFloorProgress(campaign);
    if (floorEnemy?.maxHp) floorFraction = 0.8 + 0.2 * (1 - floorEnemy.hp / floorEnemy.maxHp);
    const ratio = Math.max(0, Math.min(0.999, (Number(campaign.cleared) + floorFraction) / floors));
    return Math.min(target - 1, Math.floor(target * ratio));
  }

  function campaignView(scene) {
    const campaign = scene?.campaign;
    if (!campaign) return null;
    const stats = effectiveCampaignStats(campaign);
    const clueTotal = campaignClueTotal(campaign);
    const cluesFound = campaignCluesFound(campaign);
    const enemy = scene.objective?.enemy;
    const event = campaign.pendingEvent ? {
      id: campaign.pendingEvent.id,
      category: campaign.pendingEvent.category,
      title: campaign.pendingEvent.title,
      hint: campaign.pendingEvent.hint,
      actions: campaign.pendingEvent.actions.slice(),
      flee: campaign.pendingEvent.flee !== false,
      escapeChance: campaign.pendingEvent.flee !== false ? escapeChance(scene) : null
    } : null;
    const short = campaign.kind === 'quest'
      ? `탐색 · 단서 ${cluesFound}/${clueTotal} · Lv.${campaign.level}`
      : `던전 ${campaign.floor}/${campaign.floors}층 · Lv.${campaign.level} · 단서 ${cluesFound}/${clueTotal}${enemy?.hp ? ` · 보스 ${enemy.name}` : ''}`;
    return {
      kind: campaign.kind,
      status: campaign.status,
      phase: campaign.phase,
      level: campaign.level,
      xp: campaign.xp,
      xpNext: campaign.xpNext,
      floor: campaign.floor,
      floors: campaign.floors,
      cleared: campaign.cleared,
      clues: campaign.clues.map(clue => ({ title: clue.title, hint: clue.hint })),
      clueTotal,
      cluesFound,
      stats,
      gear: campaign.gear.map(item => ({ name: item.name, desc: item.desc })),
      skills: campaign.skills.map(skill => ({ name: skill.name, power: skill.power, desc: skill.desc })),
      event,
      lastEvent: campaign.lastEvent ? { ...campaign.lastEvent } : null,
      lastReward: campaign.lastReward && Number(campaign.lastReward.turn) >= scene.turn - 1 ? { ...campaign.lastReward } : null,
      lastSurvival: campaign.lastSurvival && Number(campaign.lastSurvival.turn) >= scene.turn - 1 ? { ...campaign.lastSurvival } : null,
      settings: { ...campaign.settings },
      short,
      area: campaignZone(campaign)
    };
  }

  function campaignSummary(scene) {
    const campaign = scene?.campaign;
    if (!campaign) return '';
    const view = campaignView(scene);
    const settingLabels = [
      campaign.settings.tone === 'comedy' ? '코믹 톤' : '진지한 톤',
      campaign.settings.cosmicHorror ? '코즈믹 호러 허용' : '코즈믹 호러 없음',
      campaign.settings.deathAllowed ? '인물 사망 허용' : '인물 사망 금지',
      campaign.settings.eroTraps ? '에로트랩 허용' : '에로트랩 없음',
      campaign.settings.hiddenBosses ? '히든 보스 허용' : '히든 보스 없음'
    ];
    const enemy = scene.objective?.enemy;
    const lines = [
      `[원정] ${campaign.kind === 'quest' ? '탐색 퀘스트' : '던전'} · ${view.short} · 상태 ${campaign.status}`,
      `[구역] ${view.area}`,
      `[설정] ${settingLabels.join(' · ')}`,
      `[단서] ${view.clues.length ? view.clues.map((clue, index) => `${index + 1}. ${clue.hint}`).join(' / ') : '아직 없음'}`,
      enemy?.hp ? `[보스] ${enemy.name} HP ${enemy.hp}/${enemy.maxHp}` : '',
      campaign.pendingEvent ? `[사건] ${campaign.pendingEvent.title} — ${campaign.pendingEvent.hint}` : '',
      campaign.lastReward && Number(campaign.lastReward.turn) >= scene.turn - 1 ? `[획득] ${campaign.lastReward.name} — ${campaign.lastReward.desc}` : '',
      campaign.lastSurvival && Number(campaign.lastSurvival.turn) >= scene.turn - 1 ? `[구사일생] ${campaign.lastSurvival.text}` : '',
      campaign.skills.length || campaign.gear.length
        ? `[보유] ${[
            campaign.skills.length ? `기술 ${campaign.skills.map(skill => skill.name).join(' · ')}` : '',
            campaign.gear.length ? `장비 ${campaign.gear.map(item => item.name).join(' · ')}` : ''
          ].filter(Boolean).join(' / ')}`
        : '',
      `[레벨] Lv.${campaign.level} XP ${campaign.xp}/${campaign.xpNext} · 힘 ${view.stats.str} 민첩 ${view.stats.agi} 체력 ${view.stats.vit} 지능 ${view.stats.int} 행운 ${view.stats.luck}`
    ];
    return lines.filter(Boolean).join('\n');
  }

  function campaignStep(scene) {
    const campaign = scene?.campaign;
    if (!campaign || campaign.status !== 'ongoing') return null;
    if (campaign.pendingEvent) {
      const event = campaign.pendingEvent;
      const actions = event.flee
        ? ['escape', ...event.actions.filter(id => id !== 'escape')]
        : event.actions;
      return step(`사건 · ${event.title}`, ...actions);
    }
    if (campaign.kind === 'quest') {
      if (campaign.phase === 'cleared') return null;
      if ((Number(campaign.progress) || 0) >= campaignPathEnd(campaign)) {
        return step('목표 확인', 'inspect', 'evidence', 'observe', 'deduce');
      }
      return step(`탐색 · 단서 ${campaignCluesFound(campaign)}/${campaignClueTotal(campaign)}`,
        'track', 'inspect', 'observe', 'cautious', 'advance', 'sneak', 'tool');
    }
    if (campaign.phase === 'boss' && scene.objective?.enemy?.hp > 0) return null;
    if (campaign.phase === 'boss') return step('보스의 문', 'inspect', 'observe', 'advance', 'ability');
    return step(`${campaign.floor}층 탐색`, 'track', 'inspect', 'observe', 'cautious', 'advance', 'sneak', 'tool');
  }

  function campaignEventPool(target) {
    const campaign = target?.campaign || target;
    if (!campaign?.settings) return [];
    const events = [];
    const push = (items, weight = 1) => {
      for (let i = 0; i < weight; i++) for (const item of items) events.push(item);
    };
    push(CAMPAIGN_EVENTS.trap, 2);
    if (campaign.settings.eroTraps) push(CAMPAIGN_EVENTS.ero, 2);
    push(CAMPAIGN_EVENTS.surprise[campaign.settings.tone === 'comedy' ? 'comedy' : 'serious'].filter(event => !event.hiddenBoss), 2);
    if (campaign.settings.cosmicHorror) push(CAMPAIGN_EVENTS.cosmic, 2);
    if (campaign.settings.tone === 'serious') push(CAMPAIGN_EVENTS.despair, 2);
    else push(CAMPAIGN_EVENTS.comedy, 2);
    if (campaign.settings.hiddenBosses) {
      push(CAMPAIGN_EVENTS.surprise[campaign.settings.tone === 'comedy' ? 'comedy' : 'serious'].filter(event => event.hiddenBoss), 1);
    }
    const lastTemplate = textOf(campaign.lastEvent?.id).split(':')[0];
    const filtered = lastTemplate ? events.filter(event => event.id !== lastTemplate) : events;
    return filtered.length ? filtered : events;
  }

  function materializeCampaignEvent(scene, template) {
    const campaign = scene.campaign;
    return {
      id: `${template.id}:${campaign.floor}:${scene.turn}`,
      templateId: template.id,
      category: template.category,
      title: template.title,
      hint: template.hint,
      actions: template.actions.slice(),
      flee: template.flee !== false,
      escapeBonus: Number(template.escapeBonus) || 0,
      hiddenBoss: template.hiddenBoss ? { ...template.hiddenBoss } : null,
      success: { ...(template.success || {}) },
      failure: { ...(template.failure || {}) }
    };
  }

  function maybeTriggerCampaignEvent(scene, reason = 'move') {
    const campaign = scene?.campaign;
    if (!campaign || campaign.status !== 'ongoing' || campaign.phase !== 'exploring' || campaign.pendingEvent) return null;
    const chance = reason === 'deadEnd' ? 0.5 : reason === 'checkpoint' ? 0.25 : 0.22;
    if (campaignRoll(campaign, scene.turn, 'event', reason, campaign.progress) >= chance) return null;
    const pool = campaignEventPool(campaign);
    if (!pool.length) return null;
    const index = Math.floor(campaignRoll(campaign, scene.turn, 'event-pick', reason, campaign.progress) * pool.length);
    const template = pool[Math.min(index, pool.length - 1)];
    const event = materializeCampaignEvent(scene, template);
    campaign.pendingEvent = event;
    campaign.lastEvent = {
      id: event.id,
      category: event.category,
      title: event.title,
      hint: event.hint,
      status: 'triggered',
      turn: scene.turn
    };
    campaign.log.push(`[T${scene.turn}] 사건 · ${event.title}`);
    if (campaign.log.length > 30) campaign.log.shift();
    return event;
  }

  function applyCampaignEffects(scene, effects = {}) {
    for (const [key, value] of Object.entries(effects || {})) {
      if (!GAUGE_KEYS.includes(key)) continue;
      scene.gauges[key] = clamp(scene.gauges[key] + (Number(value) || 0));
    }
  }

  function escapeChance(scene) {
    const campaign = scene?.campaign;
    if (!campaign) return 0;
    const stats = effectiveCampaignStats(campaign);
    const event = campaign.pendingEvent;
    const base = 34 + stats.agi * 3 + stats.luck * 2 + (Number(event?.escapeBonus) || 0) - scene.gauges.risk * 0.45;
    return clamp(Math.round(base), 8, 90);
  }

  function resolveCampaignEvent(scene, actionId, success) {
    const campaign = scene.campaign;
    const event = campaign?.pendingEvent;
    if (!event || !event.actions.includes(actionId)) return null;
    if (actionId === 'escape') {
      const chance = escapeChance(scene);
      const roll = campaignRoll(campaign, scene.turn, 'escape', event.id);
      if (success && roll * 100 < chance) {
        campaign.pendingEvent = null;
        campaign.escapes += 1;
        campaign.progress = Math.max(0, campaign.progress - 1);
        campaign.lastEvent = {
          id: event.id, category: event.category, title: event.title,
          status: 'escaped', chance, turn: scene.turn
        };
        applyCampaignEffects(scene, { risk: -4, stamina: -2 });
        campaign.log.push(`[T${scene.turn}] ${event.title}에서 도주`);
        return { milestone: '위기에서 도주', escaped: true, chance };
      }
      if (event.category !== 'cosmic') campaign.pendingEvent = null;
      applyCampaignEffects(scene, event.failure);
      campaign.lastEvent = {
        id: event.id, category: event.category, title: event.title,
        status: 'escape_failed', chance, turn: scene.turn
      };
      return { milestone: '도주 실패', escaped: false, chance };
    }
    campaign.pendingEvent = null;
    if (event.hiddenBoss) {
      scene.objective.enemy = spawnCampaignBoss(scene, event.hiddenBoss);
      scene.objective.index = 0;
      campaign.phase = 'boss';
      campaign.eventBoss = {
        ...event.hiddenBoss,
        xp: Number(event.success?.xp) || 60,
        source: event.title
      };
      campaign.lastEvent = {
        id: event.id, category: event.category, title: event.title,
        status: 'boss', turn: scene.turn
      };
      if (!success) applyCampaignEffects(scene, event.failure);
      campaign.log.push(`[T${scene.turn}] 히든 보스 · ${event.hiddenBoss.name}`);
      return { milestone: '히든 보스 조우', hiddenBoss: event.hiddenBoss.name };
    }
    const effects = success ? event.success : event.failure;
    applyCampaignEffects(scene, effects);
    let level = null;
    if (success && Number(effects?.xp) > 0) level = grantCampaignXp(scene, effects.xp);
    campaign.lastEvent = {
      id: event.id, category: event.category, title: event.title,
      status: success ? 'resolved' : 'failed', turn: scene.turn
    };
    campaign.log.push(`[T${scene.turn}] ${event.title} ${success ? '대응' : '실패'}`);
    return { milestone: `${event.title} ${success ? '대응' : '실패'}`, level, effects };
  }

  function resolveCampaignBoss(scene, combat) {
    const campaign = scene?.campaign;
    if (!campaign || !combat || combat.hp > 0) return null;
    scene.objective.index = 1;
    if (campaign.eventBoss) {
      const event = campaign.eventBoss;
      const level = grantCampaignXp(scene, Number(event.xp) || 60);
      const reward = grantCampaignReward(scene, 'gear');
      campaign.eventBoss = null;
      campaign.phase = 'exploring';
      scene.objective.enemy = null;
      scene.objective.index = 0;
      campaign.lastEvent = { ...campaign.lastEvent, status: 'boss_defeated', turn: scene.turn };
      return { milestone: `히든 보스 ${combat.name} 처치`, level, reward };
    }
    const floor = campaign.floor;
    campaign.cleared += 1;
    const level = grantCampaignXp(scene, 90 + floor * 55);
    const reward = grantCampaignReward(scene);
    scene.objective.enemy = null;
    scene.objective.index = 0;
    campaign.lastEvent = { category: 'boss', title: combat.name, hint: `${floor}층의 보스를 쓰러뜨렸다.`, status: 'floor_cleared', turn: scene.turn };
    if (campaign.cleared >= campaign.floors) {
      campaign.status = 'cleared';
      campaign.phase = 'cleared';
      campaign.lastReward = reward;
      campaign.lastEvent = { category: 'goal', title: '던전 공략 완료', hint: '마지막 층의 보스가 쓰러졌다.', status: 'cleared', turn: scene.turn };
      return { milestone: `던전 공략 완료 · ${floor}층`, level, reward, cleared: true };
    }
    campaign.floor += 1;
    campaign.checkedPaths=[];
    campaign.progress = 0;
    campaign.phase = 'exploring';
    campaign.clues = [];
    campaign.maze = buildCampaignMaze(campaign);
    scene.gauges.stamina = clamp(scene.gauges.stamina + 10);
    scene.gauges.risk = clamp(scene.gauges.risk - 8);
    return { milestone: `${floor}층 공략 · ${campaign.floor}층 진입`, level, reward, cleared: true };
  }

  function resolveCampaignMove(scene, actionId, success) {
    const campaign = scene.campaign;
    const current = campaignStep(scene);
    if (!campaign || !current?.actions.includes(actionId)) return null;
    if (campaign.pendingEvent) return null;
    const stats = effectiveCampaignStats(campaign);
    const actionBonus = {
      track: 12, inspect: 8, observe: 6, cautious: 16, advance: -8,
      sneak: 4, tool: 10, evidence: 6, deduce: 4, ability: 2
    }[actionId] || 0;
    const chance = clamp(Math.round(52 + stats.agi * 2 + stats.luck * 1.5 + actionBonus - scene.gauges.risk * 0.22), 20, 92);
    const roll = campaignRoll(campaign, scene.turn, 'move', actionId, campaign.progress);
    const move = actionId === 'advance' ? 3 : actionId === 'cautious' ? 1 : 2;
    const destination=Math.min(campaignPathEnd(campaign),campaign.progress+move);
    const branch=sidePassage(campaign,campaign.progress,destination);
    const ok = success && (branch===null || roll * 100 < chance);
    if (!ok) {
      const deadEnd=success && branch!==null;
      if(deadEnd) (campaign.checkedPaths ||= []).push(branch);
      campaign.lastMove = { ok: false, chance, deadEnd, actionId, turn: scene.turn };
      applyCampaignEffects(scene, { risk: 4, stamina: -3 });
      const event = maybeTriggerCampaignEvent(scene, 'deadEnd');
      return { milestone:deadEnd?'막다른 길에서 갈림길로 복귀':'이동 중단', chance, deadEnd, event };
    }
    const before = campaign.progress;
    campaign.progress = destination;
    const found = [];
    for (const checkpoint of campaign.maze.checkpoints) {
      if (!checkpoint.found && checkpoint.pathIndex <= campaign.progress) {
        checkpoint.found = true;
        campaign.clues.push({ title: checkpoint.title, hint: checkpoint.hint });
        found.push(checkpoint);
      }
    }
    campaign.lastMove = { ok: true, chance, from: before, to: campaign.progress, clues: found.length, actionId, turn: scene.turn };
    if (campaign.kind === 'dungeon' && campaign.progress >= campaignPathEnd(campaign)) {
      scene.objective.enemy = spawnCampaignBoss(scene);
      scene.objective.index = 0;
      campaign.phase = 'boss';
      campaign.lastEvent = {
        category: 'boss', title: scene.objective.enemy.name,
        hint: `${campaign.floor}층의 보스가 길을 막아선다.`, status: 'boss', turn: scene.turn
      };
      campaign.log.push(`[T${scene.turn}] ${campaign.floor}층 보스 · ${scene.objective.enemy.name}`);
      return { milestone: `${campaign.floor}층 보스 등장`, chance, boss: scene.objective.enemy.name, clues: found.length };
    }
    if (campaign.kind === 'quest' && campaign.progress >= campaignPathEnd(campaign) && campaignCluesFound(campaign) >= campaignClueTotal(campaign)) {
      campaign.status = 'cleared';
      campaign.phase = 'cleared';
      const level = grantCampaignXp(scene, 140);
      const reward = grantCampaignReward(scene, 'gear');
      campaign.lastReward = reward;
      const target=campaign.text.match(/([가-힣A-Za-z0-9]+)(?:을|를)\s*(?:찾|발견|회수)/)?.[1];
      campaign.lastEvent = { category: 'goal', title: target?target+' 발견':'목표 발견', hint: '모은 단서를 따라 마지막 장소에서 찾던 대상을 확인했다.', status: 'cleared', turn: scene.turn };
      return { milestone:campaign.lastEvent.title, chance, clues: found.length, level, reward, cleared: true };
    }
    const event = maybeTriggerCampaignEvent(scene, found.length ? 'checkpoint' : 'move');
    return {
      milestone: found.length ? `단서 발견 (${campaignCluesFound(campaign)}/${campaignClueTotal(campaign)})` : '경로 확보',
      chance, clues: found.length, event
    };
  }

  function campaignSurvivalStyle(campaign) {
    const ally = textOf(campaign.party[0]) || '동료';
    const withSubject = (name) => {
      const value = textOf(name);
      const last = value.charCodeAt(value.length - 1);
      if (last >= 0xAC00 && last <= 0xD7A3) return value + ((last - 0xAC00) % 28 ? '이' : '가');
      return value + '이(가)';
    };
    if (campaign.personality.coward) {
      return { id: 'flee', label: '도주', text: '위험을 감지한 발이 먼저 움직였다. 등을 보이는 대신 목숨을 건졌다.', risk: 54, stamina: 12 };
    }
    if (campaign.personality.brave && campaign.personality.kind && campaign.party.length) {
      return { id: 'party_rescue', label: '동료의 구조', text: `${withSubject(ally)} 뒤에서 어깨를 붙잡아 끌어냈다. 대신 동료가 부상을 입었다.`, risk: 58, stamina: 12 };
    }
    if (campaign.personality.kind && !campaign.personality.brave) {
      return { id: 'someone_helps', label: '도움의 손길', text: '누군가의 손이 어둠을 가르고 몸을 받아냈다. 인연이 목숨을 붙잡았다.', risk: 60, stamina: 12 };
    }
    if (campaign.personality.brave) {
      return { id: 'last_stand', label: '필사의 방어', text: '마지막 힘으로 무기를 세워 공격을 흘려냈다. 장비 하나가 부서졌다.', risk: 66, stamina: 12 };
    }
    return { id: 'narrow_escape', label: '구사일생', text: '무너진 구조물이 공격을 대신 맞았다. 먼지 속에서 간신히 몸을 일으켰다.', risk: 56, stamina: 12 };
  }

  function applyCampaignLethalPolicy(scene) {
    const campaign = scene?.campaign;
    if (!campaign || campaign.status !== 'ongoing') return null;
    const lethal = scene.gauges.stamina <= 0 || scene.gauges.risk >= 100;
    if (!lethal) return null;
    const cause = scene.gauges.stamina <= 0 ? '체력 소진' : '치명적인 위험';
    if (campaign.settings.deathAllowed) {
      campaign.status = 'dead';
      campaign.phase = 'dead';
      campaign.pendingEvent = null;
      campaign.deaths.push({ turn: scene.turn, cause, floor: campaign.floor });
      campaign.lastSurvival = null;
      campaign.log.push(`[T${scene.turn}] 사망 · ${cause}`);
      return { fatal: true, cause };
    }
    const style = campaignSurvivalStyle(campaign);
    if (style.id==='flee' && scene.objective.enemy) {
      scene.objective.enemy=null;
      campaign.phase='exploring';
      campaign.eventBoss=null;
    }
    scene.gauges.stamina = Math.max(1, Number(style.stamina) || 1);
    scene.gauges.risk = clamp(Number(style.risk) || 62);
    campaign.pendingEvent = null;
    campaign.progress = Math.max(0, campaign.progress - 1);
    campaign.lastSurvival = { ...style, turn: scene.turn, cause };
    campaign.log.push(`[T${scene.turn}] 구사일생 · ${style.label}`);
    return { survival: campaign.lastSurvival };
  }

  function campaignContract(scene) {
    const campaign = scene?.campaign;
    if (!campaign) return '';
    const settings = campaign.settings;
    const lines = [
      '[원정 계약 — 내부 미로·정답 경로·확률·판정 수치는 절대 독자에게 설명하지 않는다.]',
      `현재 구역: ${campaignZone(campaign)}. 같은 구역을 반복 설명하지 말고, 이동과 단서 발견을 자연스럽게 이어 간다.`,
      settings.tone === 'comedy'
        ? '톤: 코믹. 과장된 상황과 우스운 인물 등장을 허용하되, 인물의 고통 자체를 희화화하지는 않는다.'
        : '톤: 진지. 코믹·패러디·밈·느슨한 농담을 넣지 않는다. 절망과 공포의 무게를 유지한다.',
      settings.cosmicHorror
        ? '코즈믹 호러: 허용. 형언할 수 없는 존재·기하학·시선·별의 계시를 공포의 원천으로 쓴다.'
        : '코즈믹 호러: 금지. 우주적 존재나 형언 불가능한 계시를 새로 등장시키지 않는다.',
      settings.deathAllowed
        ? '죽음: 허용. 확정된 치명적 결과일 때만 인물이 죽는다. 죽음은 갑작스러운 장식이 아니라 선택과 대가의 결말로 쓴다.'
        : '죽음: 금지. 어떤 인물도 죽지 않는다. 치명타는 부상·후퇴·구조·동료의 희생적 구조로 살아남는다. 비겁한 인물은 도망치고, 용감하고 친절한 인물은 동료가 뒤로 빼낸다. 억지 부활이나 무시는 금지하고, 부상과 상실의 대가를 남긴다.',
      settings.eroTraps
        ? '에로트랩: 허용. 함정의 감각적 위협은 묘사하되, 확정된 판정과 인물의 의사를 벗어나지 않는다.'
        : '에로트랩: 금지. 성적 함정을 새로 만들지 않는다.',
      '레벨·스탯·장비·스킬 변화는 아래 확정된 보상만 묘사하고, 없는 보상을 새로 만들지 않는다.'
    ];
    if (campaign.skills.length || campaign.gear.length) {
      const skills = campaign.skills.map(skill => `${skill.name}(위력 ${skill.power})`).join(' · ');
      const gear = campaign.gear.map(item => `${item.name}(${item.desc})`).join(' · ');
      lines.push(`보유 능력: ${[skills ? `기술 ${skills}` : '', gear ? `장비 ${gear}` : ''].filter(Boolean).join(' / ')}.`);
    }
    const lastAction = textOf(scene.history?.at?.(-1)?.actionId);
    if (campaign.lastMove && campaign.lastMove.turn >= scene.turn - 1 &&
      lastAction && lastAction === textOf(campaign.lastMove.actionId)) {
      lines.push(campaign.lastMove.ok
        ? `이번 이동 판정: 진전. 단서 ${campaignCluesFound(campaign)}/${campaignClueTotal(campaign)}.`
        : '이번 이동 판정: 진전 없음. 우회로나 막힌 길을 자연스럽게 겪되 미로 구조를 설명하지 않는다.');
    }
    if (campaign.pendingEvent) {
      lines.push(`이번 사건: ${campaign.pendingEvent.title} — ${campaign.pendingEvent.hint}`);
    }
    const lastEvent = campaign.lastEvent;
    const recentEvent = lastEvent && Number(lastEvent.turn) >= scene.turn - 1;
    if (recentEvent && lastEvent.status === 'escaped') lines.push(`직전 판정: ${lastEvent.title}에서 확률적으로 도주했다. 추격을 뿌리치는 과정을 묘사한다.`);
    if (recentEvent && lastEvent.status === 'escape_failed') lines.push(`직전 판정: ${lastEvent.title}에서 도주에 실패했다. 적의 반격과 남은 위협을 묘사한다.`);
    if (lastEvent?.status === 'boss' && campaign.phase === 'boss') lines.push(`보스 조우: ${lastEvent.title}. 전투를 서두르지 말고 다음 선택을 기다린다.`);
    if (campaign.lastReward && Number(campaign.lastReward.turn) >= scene.turn - 1) {
      lines.push(`확정 보상: ${campaign.lastReward.name} (${campaign.lastReward.desc}).`);
    }
    if (campaign.lastSurvival && Number(campaign.lastSurvival.turn) >= scene.turn - 1) {
      lines.push(`구사일생 확정: ${campaign.lastSurvival.text} 이 장면을 실제로 살아남은 과정으로 묘사한다.`);
    }
    if (campaign.status === 'cleared') lines.push('원정 완료. 마지막 보스/목표의 결말을 확정한다.');
    if (campaign.status === 'dead') lines.push('원정 실패. 인물의 죽음을 확정하고, 남은 동료의 반응으로 매듭짓는다.');
    return lines.join('\n');
  }

  function inferMission(text) {

    const value=textOf(text);
    if (/전투|보스|마왕|몬스터|사냥|적군/.test(value) && /도망|도주|피해 |몰래 지나|협상|대화|설득|싸우지|처치하지|전투를? 피|전투 종료|이미 처치/.test(value)) return null;
    const match=routeRules.find(([,re])=>re.test(value));
    return match ? {kind:match[0],text:match[2]} : null;
  }
  const dateSpots={
    date_cafe:{name:'디저트 카페',activity:'date_taste',people:5,attention:25},
    date_walk:{name:'호숫가 공원',activity:'date_view',people:3,attention:12},
    date_art:{name:'미술관 전시실',activity:'date_exhibit',people:6,attention:30}
  };
  function datePreference(source) {
    const text=textOf(source);
    for (const [id,re] of [['date_art',/전시|그림|미술|예술/],['date_walk',/산책|공원|자연|조용한|걷기/],['date_cafe',/커피|디저트|카페|단것/]]) {
      if (re.test(text) && !new RegExp('(?:'+re.source+').{0,8}(?:싫|기피|질색|못 먹)').test(text)) return id;
    }
    return '';
  }
  const cleanDateText=(v,n)=>typeof v==='string' && !/[<>\r\n]/.test(v) ? v.trim().slice(0,n) : '';
  function dateRoutes(scene,plan,roll) {
    const clean=cleanDateText;
    const spots={}, names=new Set([scene.place?.name,...(scene.objective.date.places||[]),...(scene.objective.date.refusals||[])]);
    for (const r of Array.isArray(plan?.routes)?plan.routes.slice(0,4):[]) {
      const name=clean(r?.name,40),doing=clean(r?.activity,45);
      if (!name || !doing || names.has(name)) continue;
      const e=r.event, text=clean(e?.text,110),help=clean(e?.help,38),avoid=clean(e?.avoid,38);
      const people=clamp(Math.round(Number(r.people??4)||0),0,40);
      const attention=clamp(Math.round(Number(r.attention??30)||0));
      spots['date_route'+Object.keys(spots).length]={name,doing,people,attention,activity:'date_activity',photo:r.photo===true,
        travel:clamp(r.travel??15,5,60),duration:clamp(r.duration??40,15,120),effort:clamp(r.effort??15,5,35),
        from:clamp(r.from??0,0,23),until:clamp(r.until??24,1,24),
        event:text && help && avoid && help!==avoid && (typeof roll==='function'?roll():roll)<0.45 ? {text,help,avoid}:null};
      names.add(name);
    }
    return spots;
  }
  function installDatePlan(scene,plan,actor,roll) {
    const o=scene?.objective,d=o?.date;
    if (!d || o.index || d.spots) return false;
    const spots=dateRoutes(scene,plan,roll);
    if (Object.keys(spots).length<2) return false;
    d.spots=spots;
    d.partner=textOf(actor);
    d.preference='date_route0';
    const rel=scene.relationship||{};
    const line=cleanDateText(plan.proposal,110);
    if (line.includes(spots.date_route0.name) && !scene.facts.hostile && !rel.hostile && (rel.tension??20)<60) {
      d.proposal=line;
      o.index=1;
      setGoalProgress(scene);
    }
    return true;
  }
  function dateTick(scene,action,minutes,effort,mood) {
    const d=scene.objective.date;
    const now=action.dateTime;
    d.minutes=((now ? now.hour*60+now.minute : d.minutes??540)+minutes)%1440;
    d.clock=[Math.floor(d.minutes/60),d.minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
    d.elapsed=(d.elapsed||0)+minutes;
    d.turnMinutes=minutes;
    d.fatigue=clamp((d.fatigue??10)+effort);
    d.mood=clamp((d.mood??50)+mood);
    d.affinity=clamp(action.affinity??scene.relationship?.affinity??50);
  }
  function dateDecision(scene) {
    const d=scene.objective.date,spots=d.spots||dateSpots,rel=scene.relationship||{};
    const score=d.affinity*.4+d.mood*.4+scene.gauges.bond*.2-(rel.tension??20)*.25;
    const limit=(score>=62?23:22)*60;
    const remaining=Object.keys(spots).filter(id=>!(d.places?.includes(spots[id].name) ?? d.visited.includes(id)) &&
      !d.refusals?.includes(spots[id].name) && id!==d.declined && spots[id].name!==scene.place.name);
    const cost=s=>(s.effort??15)+Math.ceil((s.travel??15)/3);
    const options=remaining.filter(id=>{
      const s=spots[id],arrival=d.minutes+(s.travel??15),end=arrival+(s.duration??40);
      const open=(s.from??0)*60,close=(s.until??24)*60;
      return end<=limit && (open<close ? arrival>=open && end<=close : arrival>=open || end<=close);
    });
    if (d.fatigue>=40 || score<45) options.sort((a,b)=>cost(spots[a])-cost(spots[b]));
    d.options=[]; d.proposal=''; d.preference=''; d.wantsRest=false; d.exhausted=false;
    if (rel.hostile || scene.facts.hostile || d.mood<30 || d.affinity<15 || score<25 || rel.tension>=80)
      d.wish='마음이 불편해 오늘은 여기서 헤어지고 싶어 한다';
    else if (d.fatigue>=85) d.wish='기력이 다해 돌아가고 싶어 한다';
    else if (d.minutes<360 || d.minutes>=limit) d.wish='시간이 늦어 집에 돌아가고 싶어 한다';
    else if ((options.length && options.every(id=>d.fatigue+cost(spots[id])>85)) || d.fatigue>=60) {
      d.wantsRest=!d.rested;
      d.wish=d.rested?'더 걷기는 무리라 오늘은 그만하고 싶어 한다':'잠시 쉬었다가 다음 일정을 정하자고 한다';
    }
    else if (!options.length) {
      d.exhausted=true;
      d.wish='다른 장소를 제안하거나 오늘 일정을 마칠 수 있다';
    } else {
      d.options=options.filter(id=>d.fatigue+cost(spots[id])<=85);
      if (score>=40) {
        d.preference=d.options[0];
        d.proposal=spots[d.preference].name+'에서 '+spots[d.preference].doing;
        d.wish='조금 더 함께 있고 싶어 먼저 제안한다 · '+d.proposal;
      } else d.wish='조금 더 함께할지 상대의 의견을 기다린다';
    }
    d.wantsEnd=!d.options.length && !d.wantsRest && !d.exhausted;
  }
  function renewDatePlan(scene,plan,roll) {
    const o=scene.objective,d=o.date;
    if (!d || o.index!==4 || d.wantsEnd || d.wantsRest || d.uncomfortable) return false;
    const spots=dateRoutes(scene,plan,roll);
    if (!Object.keys(spots).length) return false;
    const candidate={...d,spots,declined:'',course:'',customSpot:null,offer:null};
    dateDecision({...scene,objective:{...o,date:candidate}});
    if (!candidate.options.length) return false;
    Object.assign(d,candidate);
    d.last='함께한 일을 돌아봤다 · '+d.memory+' · '+d.wish;
    return true;
  }
  function canOfferDate(scene) {
    const o=scene?.objective,d=o?.date;
    return !!d && [0,1,4].includes(o.index) && !d.event && !d.uncomfortable && !d.wantsRest && !d.wantsEnd && !d.ending;
  }
  function dateStep(o,scene) {
    const d=o.date;
    const spots=d.spots||dateSpots;
    if (o.index>=routes.date.length || d.endedEarly) return null;
    if (d.event) return step(d.event.text,'date_help','date_avoid','date_bye');
    if (d.uncomfortable) return step('상대의 의사 존중','date_rest','date_bye');
    if (o.index===4 && d.wish) {
      if (d.wantsRest) return step(d.wish,'date_rest','date_bye');
      return step(d.wish,...d.options.slice(0,2),'date_bye','date_next');
    }
    if (o.index===1) {
      const ids=Object.keys(spots).filter(id=>id!==d.declined && !d.refusals?.includes(spots[id].name));
      if (ids.includes(d.preference)) ids.unshift(...ids.splice(ids.indexOf(d.preference),1));
      return step(d.preference?'선호 · '+spots[d.preference].name:'함께 갈 곳 정하기',...ids);
    }
    if (o.index===2) {
      const spot=d.customSpot||spots[d.course];
      if (!spot || scene?.place?.name!==spot.name) return step('현재 장소에서 다시 정하기',...Object.keys(spots).filter(id=>!d.places?.includes(spots[id].name)),'date_bye');
      return step('함께 시간 보내기',spot.activity,...(d.noPhoto||(d.spots&&!spot.photo)?[]:['date_photo']),...(d.rested?[]:['date_rest']),'date_bye');
    }
    return routes.date[o.index];
  }
  function resolveDate(scene,action,id,success) {
    const o=scene.objective,d=o.date,rel=scene.relationship||{};
    const offer=id==='date_offer';
    if (!success || !(offer?canOfferDate(scene):dateStep(o,scene)?.actions.includes(id))) return '';
    if (d.partner && action.actor && action.actor!==d.partner) return '';
    d.partner ||= textOf(action.actor);
    const old=o.index;
    const spots={...(d.spots||dateSpots)};
    d.visited ||= [];
    d.places ||= d.visited.map(key=>spots[key]?.name).filter(Boolean);
    d.memories ||= [];
    const spot=d.customSpot||spots[d.course];
    d.offer=null;
    if (offer) {
      const {name,answer,roll}=action.dateOffer;
      const dest=cleanDateText(name,40);
      const custom=dateRoutes(scene,{routes:[{...answer?.route,name:dest}]},roll).date_route0;
      const check={...d,spots:{date_offer:custom},minutes:d.minutes??540,affinity:action.affinity??rel.affinity??50,
        fatigue:d.fatigue??10,mood:d.mood??50};
      if (custom) dateDecision({...scene,objective:{...o,date:check}});
      const accepted=!!custom && answer?.accepted===true && check.options.includes(id);
      d.offer={name:dest,accepted,reason:accepted?'':answer?.accepted===false?cleanDateText(answer.reason,90):''};
      if (!accepted) {
        if (answer?.accepted===false) (d.refusals ||= []).push(dest);
        dateTick(scene,action,5,1,-2);
        if (old===4) dateDecision(scene);
        d.last=dest+' 제안을 거절했다. '+(d.offer.reason || '지금은 그곳으로 이동하기 어렵다.');
        return d.last;
      }
      spots[id]=custom;
    }
    const moving=Object.hasOwn(spots,id);
    const refused=moving && !offer && (rel.hostile || scene.facts.hostile || (d.preference && d.preference!==id && (rel.tension>=50 || rel.trust<40)));
    const photoRefused=id==='date_photo' && (rel.tension>=50 || rel.hostile);
    if (refused || photoRefused) dateTick(scene,action,5,1,-12);
    else if (id==='date_rest') dateTick(scene,action,20,-32,7);
    else if (moving) dateTick(scene,action,spots[id].travel??15,Math.ceil((spots[id].travel??15)/3),id===d.preference?5:0);
    else if (d.event) dateTick(scene,action,10,id==='date_help'?8:2,id==='date_help'?5:-2);
    else if (old===2 && id!=='date_bye') dateTick(scene,action,spot.duration??40,spot.effort??15,6);
    else dateTick(scene,action,5,1,1);
    let beat=offer?'장소 제안':tacticById(id,scene).label;
    if (id==='date_bye') {
      d.event=null;
      d.ending=old<4?'서로의 의사를 존중해 일찍 헤어짐':d.wantsEnd?'상대의 뜻을 존중해 배웅했다':'기분 좋게 배웅';
      beat=d.ending;
      if (old<4) d.endedEarly=true;
      else o.index++;
    } else if (d.event) {
      d.eventResult=d.event.text+' · '+beat;
      (d.events ||= []).push(d.eventResult);
      d.event=null;
      scene.gauges.risk=clamp(scene.gauges.risk+(id==='date_help'?4:-5));
      if (id==='date_help') scene.gauges.bond=clamp(scene.gauges.bond+3);
      beat=d.eventResult;
    } else if (id==='date_rest') {
      d.rested=true;
      d.uncomfortable=false;
      scene.gauges.risk=clamp(scene.gauges.risk-8);
      scene.gauges.stamina=clamp(scene.gauges.stamina+6);
      beat='무리하지 않고 쉬어 가기로 했다';
    } else if (old===0 && !offer) {
      if (!d.spots) d.preference=datePreference(action.profile || '') || d.preference;
      beat=d.preference?'가고 싶은 곳은 '+spots[d.preference].name:'서로 하고 싶은 일을 이야기했다';
      o.index++;
    } else if (Object.hasOwn(spots,id)) {
      const spot=spots[id];
      if (refused) {
        d.declined=id; d.uncomfortable=true;
        beat='제안에 응하지 않았다. 쉬거나 일정을 마칠 수 있다';
      } else {
        d.course=id; o.index=2;
        d.visited.push(id);
        d.places.push(spot.name);
        d.customSpot=offer?spot:null;
        d.rested=false; d.wish=''; d.options=[]; d.proposal=''; d.eventResult=''; d.memory='';
        scene.place={name:spot.name,people:spot.people,attention:spot.attention,source:'date',kind:spot.people>=6?'public':'semi',privacy:clamp(100-spot.attention-spot.people*3)};
        scene.gauges.attention=spot.attention;
        if (d.preference===id) scene.gauges.bond=clamp(scene.gauges.bond+6);
        beat=(offer?'제안을 받아들여 ':'')+spot.name+'에서 시간을 보내기로 했다';
      }
    } else if (id==='date_next') {
      d.ending=!rel.hostile && !scene.facts.hostile && d.mood>=40 && d.affinity>=35 && scene.gauges.bond>=55 && (rel.tension??20)<55
        ? '다음에 다시 만나기로 했다' : '다음 약속은 정하지 않고 인사를 나눴다';
      beat=d.ending; o.index++;
    } else if (photoRefused) {
      beat='사진은 찍지 않기로 했다'; d.uncomfortable=true; d.noPhoto=true;
    } else {
      if (old===2) {
        d.memory=scene.place.name+' · '+beat;
        d.event=spot.event||null;
        if (d.event) beat+=' · '+d.event.text;
      }
      beat=old===3 && d.memory?'함께한 일을 돌아봤다 · '+d.memory:beat;
      if (old===3) d.memories.push(d.memory);
      o.index++;
    }
    if (o.index===4 && !d.endedEarly && !d.uncomfortable) {
      dateDecision(scene);
      beat+=' · '+d.wish;
    }
    d.last=beat;
    return beat;
  }
  function currentStep(objective, scene = null) {
    if (objective?.date && !scene?.campaign) return dateStep(objective,scene);
    if (objective?.enemy?.hp) {
      const e=objective.enemy;
      const combatActions = e.exposed ? ['strike','ability','parry','evade'] : ['strike','ability','parry','feint'];
      if (scene?.campaign?.phase==='boss') combatActions.unshift('escape');
      if (!e.exposed && enemyIntent(e).power>=16) {
        const defendActions=['guard','evade','parry','ability'];
        if (scene?.campaign?.phase==='boss') defendActions.unshift('escape');
        return step('강한 공격 대비',...defendActions);
      }
      if (!e.exposed && !e.round && objective.kind==='hunt') return step('사냥감의 약점 노리기','track','strike','ability','guard');
      return step(e.exposed?'약점 공격':'적 공격', ...combatActions);
    }
    if (scene?.campaign) return campaignStep(scene);
    return routes[objective?.kind]?.[objective?.index] || null;
  }
  function setGoalProgress(scene) {
    const o=scene.objective;
    if (scene.campaign) {
      scene.gauges.goal=campaignProgress(scene);
      return;
    }
    if (o.enemy) scene.gauges.goal=Math.floor(o.successRules[0].value*(o.enemy.maxHp-o.enemy.hp)/o.enemy.maxHp);
    else if (o.kind) {
      const stage=o.date?.memories?.length && o.index<5 ? 4+Math.min(.9,(o.date.memories.length-1)*.25+(o.index===3 ? .15 : 0)) : o.index;
      scene.gauges.goal=Math.floor(o.successRules[0].value*stage/routes[o.kind].length);
    }
  }
  function goalStepGain(scene) {
    const o=scene?.objective || {};
    if (scene?.campaign) return 1;
    if (o.enemy) return 1;
    const target=clamp(Math.round(Number(o.successRules?.[0]?.value)||100),1,100);
    const routeLengths={date:5,meal:4,passage:3,explore:5,mystery:4,dungeon:4,ability:3,boss:1,hunt:1,combat:1};
    const length=routeLengths[textOf(o.kind)] || 4;
    return Math.max(1,Math.floor(target/length));
  }
  function reviseObjective(scene,text,target,avoidDetection) {
    const old=scene.objective;
    const name=textOf(text).slice(0,160) || old.text;
    if (name!==old.text) {
      scene.objective=composeObjective({text:name,target:old.successRules[0].value});
      scene.gauges.goal=0;
    }
    const o=scene.objective;
    if (scene.campaign && name!==old.text && o.kind!==(scene.campaign.kind==='dungeon'?'dungeon':'explore')) {
      delete scene.campaign;
    }
    if (scene.campaign) {
      o.kind = scene.campaign.kind === 'dungeon' ? 'dungeon' : 'explore';
      o.index = 0;
      if (scene.campaign.phase === 'boss') {
        o.enemy = old.enemy || spawnCampaignBoss(scene, scene.campaign.eventBoss || null);
      } else if (o.enemy) {
        o.enemy = null;
      }
    }
    if (target!=null) o.successRules[0].value=clamp(Math.round(Number(target)||o.successRules[0].value),1,100);
    o.avoidDetection=avoidDetection==null?old.avoidDetection:!!avoidDetection;
    setGoalProgress(scene);
    scene.objectiveHints=objectiveHints(o);
  }
  function composeObjective({text, target = 100, avoidDetection = false,sourceText} = {}) {
    const kind=inferMission(text)?.kind;
    return {
      ...(kind ? {kind,index:0} : {}),
      ...(kind==='date'?{date:{preference:datePreference(sourceText||text)}}:{}),
      ...(Object.hasOwn(enemies,kind) ? {enemy:spawnEnemy(kind,textOf(text)+' '+textOf(sourceText))} : {}),
      text: textOf(text) || '상대가 원하는 것을 알아내고 다음 행동을 함께 정한다',
      successRules: [{key:'goal', op:'gte', value:clamp(Math.round(Number(target) || 100),1,100), reason:'목표 달성'}],
      failureRules: [
        {key:'risk', op:'gte', value:100, reason:'위험 한계 도달'},
        {key:'stamina', op:'lte', value:0, reason:'체력 소진'}
      ],
      avoidDetection: Boolean(avoidDetection)
    };
  }

  function describeObjective(scene) {
    const ruleText = r => GAUGE_META[r.key].label + ' ' + ({gte:'≥',lte:'≤',lt:'<',gt:'>',eq:'='}[r.op || 'gte']) + ' ' + r.value;
    const describe = rs => rs.map(r => [r,...(r.also || [])].map(ruleText).join(' + ')).join(' 또는 ');
    const o = scene.objective;
    const next=currentStep(o, scene);
    const campaign = scene.campaign ? campaignView(scene) : null;
    const stage = campaign
      ? [campaign.short,
          campaign.area ? `구역 ${campaign.area}` : '',
          o.enemy?.hp ? `${o.enemy.name} HP ${o.enemy.hp}/${o.enemy.maxHp}` : '',
          next ? next.label + ' (' + next.actions.map(id=>TACTICS[id].label).join(' / ') + ')' : '',
          campaign.event ? `사건 ${campaign.event.title}${campaign.event.escapeChance ? ` · 도주 ${campaign.event.escapeChance}%` : ''}` : '',
          campaign.lastReward ? `획득 ${campaign.lastReward.name}` : '',
          campaign.lastSurvival ? `구사일생 ${campaign.lastSurvival.label}` : ''
        ].filter(Boolean).join(' · ')
      : o.enemy ? o.enemy.name+' HP '+o.enemy.hp+'/'+o.enemy.maxHp+' · '+(next?.label || '처치 완료')
        : o.date ? (next?.label || '데이트 종료')+' · 방문 '+(o.date.visited?.length||0)+'곳'
        : o.kind ? (next ? (o.index+1)+'/'+routes[o.kind].length+' '+next.label+' ('+next.actions.map(id=>TACTICS[id].label).join(' / ')+')' : '필수 단계 완료') : '';
    return [o.text,stage,'성공 ' + describe(o.successRules), '실패 ' + (describe(o.failureRules) || '없음'),
      o.avoidDetection ? '발각 시 실패' : '', scene.facts.detected ? '발각됨' : '', scene.facts.hostile ? '대치 중' : '', scene.facts.permit ? '통행 허가' : ''].filter(Boolean).join(' · ');
  }

  function objectiveHints(objective) {
    const hints = {};
    const add = (rule) => {
      if (!rule?.key) return;
      if (!hints[rule.key]) hints[rule.key] = [];
      const op = textOf(rule.op || 'gte');
      const label = op === 'lte' || op === 'lt'
        ? `${rule.value} 이하 유지`
        : `${rule.value} 이상`;
      if (!hints[rule.key].includes(label)) hints[rule.key].push(label);
    };
    (objective.successRules || []).forEach((rule) => {
      add(rule);
      (rule.also || []).forEach(add);
    });
    (objective.failureRules || []).forEach(add);
    return hints;
  }

  function createScene(options = {}) {
    const modules = Object.values(MODULES);
    const gauges = {goal:0, control:50, risk:15, heat:0, bond:40, stamina:100, attention:0};
    if (Number.isFinite(options.place?.attention)) gauges.attention = clamp(options.place.attention);
    if (options.relationship) {
      const rel = Number(options.relationship.trust ?? options.relationship.affinity);
      if (Number.isFinite(rel)) {
        gauges.bond = clamp(Math.round((gauges.bond * 0.6) + (rel * 0.4)), 0, 100);
      }
    }

    const objective = composeObjective({...options, text:options.objective});
    const campaignOptions = normalizeCampaignOptions(options, objective.text);
    const campaign = campaignOptions ? createCampaignState(campaignOptions.kind, campaignOptions, objective.text) : null;
    // 원정 모드의 보스는 해당 층에 도달했을 때 엔진이 직접 배치한다.
    // 목표 문구에 '보스'가 있어 미리 생긴 적은 원정 상태와 충돌하므로 비운다.
    if (campaign) {
      objective.enemy = null;
      delete objective.date;
      objective.kind = campaign.kind === 'dungeon' ? 'dungeon' : 'explore';
      objective.index = 0;
    }

    return {
      version: VERSION,
      seed: Number(options.seed) || 0,
      turn: 0,
      facts: { detected: !!options.facts?.detected, permit: !!options.facts?.permit, hostile: !!options.facts?.hostile },
      modules,
      gauges,
      objective,
      ...(campaign ? { campaign } : {}),
      objectiveHints: objectiveHints(objective),
      place: campaign ? campaignPlace(campaign) : options.place ? { ...options.place } : null,
      relationship: options.relationship ? { ...options.relationship } : null,
      history: [],
      outcome: { status: 'ongoing', reason: '' },
      warnings: [],
      moduleState: {
        climax: 0,
        wakeRisk: 0,
        position: '',
        penetrated: false,
        wardrobe: { outerTop: 'on', outerBottom: 'on', underwearTop: 'on', underwearBottom: 'on' }
      }
    };
  }

  function restoreScene(saved) {
    const copy = JSON.parse(JSON.stringify(saved));
    const scene = createScene({facts:copy.facts});
    for (const key of ['turn','seed','objective','gauges','history','outcome','place','relationship','campaign']) {
      if (copy[key] != null) scene[key] = copy[key];
    }
    Object.assign(scene.moduleState, copy.moduleState);
    const validation = validateScene(scene);
    if (!validation.ok || !copy.objective || !copy.gauges) throw new Error('저장된 목표와 수치를 확인하세요. ' + validation.errors.join(', '));
    scene.objectiveHints = objectiveHints(scene.objective);
    setGoalProgress(scene);
    return scene;
  }

  function blockedReason(scene,id) {
    if (!tacticById(id)) return '알 수 없는 행동';
    const campaign = scene.campaign;
    const stepNow = currentStep(scene.objective, scene);
    if (scene.objective.date?.wantsEnd && !stepNow?.actions.includes(id)) return '상대가 오늘 일정을 마치고 싶어 합니다';
    if (scene.objective.date?.event && !stepNow?.actions.includes(id)) return '먼저 데이트 중 생긴 일에 대응하세요';
    if (id.startsWith('date_') && !stepNow?.actions.includes(id)) return '지금은 선택할 수 없는 데이트 행동입니다';
    if (!goalAtPlace(scene) && ['order_meal','pass_gate','request_pass'].includes(id)) return '목표 장소로 돌아가세요';
    if (campaign?.status==='ongoing' && ['move_place','private_place'].includes(id)) return '원정에서는 탐색 행동으로 이동하세요';
    if (campaign?.pendingEvent) {
      if (!campaign.pendingEvent.actions.includes(id)) return '먼저 사건에 대응하세요';
    }
    if (id==='order_meal' && !stepNow?.actions.includes(id)) return '주문할 메뉴를 먼저 정하세요';
    if (id==='ability') {
      if (scene.gauges.stamina<12) return '체력 12 필요';
      if (scene.history.some(e=>e.turn===scene.turn && e.actionId==='ability')) return '능력 재사용 대기 1턴';
    }
    if (id==='deduce' && scene.objective.kind==='mystery' && scene.objective.index<3) return '먼저 단서를 확보하고 대조하세요';
    if (id==='escape') {
      const canFlee = Boolean(campaign?.pendingEvent?.flee) || campaign?.phase==='boss';
      if (!canFlee) return '지금은 도주할 수 없습니다';
    }
    if (id==='endure') {
      const event = campaign?.pendingEvent;
      if (!event || !event.actions.includes('endure') || !['ero','trap'].includes(event.category)) return '지금은 버틸 상황이 아닙니다';
    }
    if (campaign && !campaign.pendingEvent && campaign.status==='ongoing' &&
      ['advance','sneak','track','inspect','observe','cautious','tool'].includes(id) &&
      scene.gauges.stamina < 8) return '체력 8 필요 · 정비로 회복하세요';
    if (scene.facts.detected && ['sneak','takedown','hideStealth'].includes(id)) return '먼저 시야를 벗어나세요';
    if (scene.objective.kind==='passage' && id==='pass_gate' && scene.objective.index<2) return '먼저 통행 조건과 허가를 확인하세요';
    if (id === 'pass_gate' && scene.facts.hostile) return '먼저 대치 상황을 해소하세요';
    if (id === 'request_pass' && scene.facts.hostile) return '공감이나 대화로 긴장을 낮추세요';
    if (id === 'pass_gate' && !scene.facts.permit) return '먼저 통행 허가를 받으세요';
    if (id === 'request_pass' && scene.facts.permit && !(scene.objective.kind==='passage' && scene.objective.index===1)) return '이미 허가를 받았습니다';
    return '';
  }

  function availableTactics(scene) {
    const {facts, gauges} = scene;
    const last = scene.history[scene.history.length - 1]?.actionId;
    const campaign = scene.campaign;
    if (campaign?.pendingEvent) {
      const event = campaign.pendingEvent;
      const order = event.flee
        ? ['escape', ...event.actions.filter(id => id !== 'escape')]
        : event.actions;
      const rank = id => order.indexOf(id);
      return TACTIC_LIST
        .filter(t => event.actions.includes(t.id) && !blockedReason(scene,t.id))
        .sort((a,b) => rank(a.id) - rank(b.id));
    }
    const preferred = [
      ...(gauges.stamina <= 20 ? ['camp'] : []),
      ...(gauges.risk >= 70 ? ['guard','regroup'] : []),
      ...(goalAtPlace(scene) ? currentStep(scene.objective, scene)?.actions || [] : []),
      ...(campaign?.phase==='boss' ? ['escape'] : []),
      ...(facts.permit ? ['pass_gate'] : []),
      ...(facts.hostile ? ['evade','empathy','guard','strike'] : []),
      ...(facts.detected ? ['request_pass','evade','logic','distract'] : []),
      ...(gauges.attention >= 50 ? ['hide','distract','cautious','logic'] : []),
      ...(['logic','honesty','listen','empathy'].includes(last) ? ['bargain','honesty','probe','listen'] : []),
      ...(['hide','evade','distract','lockpick'].includes(last) ? ['sneak','inspect','advance','cautious'] : []),
      ...(['inspect','plan'].includes(last) ? ['tool','assist','advance','cautious'] : []),
      'advance','sneak','logic','observe'
    ];
    const rank = t => preferred.includes(t.id) ? preferred.indexOf(t.id) : preferred.length;
    return TACTIC_LIST.filter(t => !blockedReason(scene,t.id)).sort((a,b) => rank(a)-rank(b))
      .map(t=>scene.objective.date?tacticById(t.id,scene):t);
  }

  function resolveSituation(scene,id,miss) {
    const {facts,gauges} = scene;
    if (['strike','grapple','pin'].includes(id)) {
      facts.hostile = true;
      facts.permit = false;
    }
    if (!miss && ['empathy','honesty','logic','evade','private_place'].includes(id)) facts.hostile = false;
    if (id === 'request_pass') {
      if (!miss && gauges.bond + gauges.control >= 85) facts.permit = true;
      else facts.detected = true;
    }
    if (['strike','grapple','pin'].includes(id) || gauges.attention >= 80 || (id === 'sneak' && miss)) facts.detected = true;
    if (!miss && ['evade','hide','private_place'].includes(id)) {
      facts.detected = false;
      gauges.attention = Math.min(gauges.attention, 45);
    }
    if (id === 'pass_gate' && !miss) {
      facts.permit = false;
      facts.detected = false;
      gauges.attention = 0;
    }
  }

  function tacticLabel(tactic, scene) {
    if (!tactic) return '';
    return tactic.label || tactic.id;
  }

  function applyQte(deltas, qteResult) {
    if (!qteResult) return { ...deltas };
    const out = { ...deltas };
    if (qteResult === 'perfect') {
      Object.keys(out).forEach((key) => { if (out[key] > 0) out[key] = Math.round(out[key] * 1.25); });
    } else if (qteResult === 'good') {
      Object.keys(out).forEach((key) => { if (out[key] > 0) out[key] = Math.round(out[key] * 1.1); });
    } else if (qteResult === 'miss') {
      Object.keys(out).forEach((key) => { if (out[key] > 0) out[key] = Math.round(out[key] * 0.6); });
      out.risk = Number(out.risk || 0) + 5;
    }
    return out;
  }

  function applyTempo(deltas, tempo, scene) {
    if (!scene.modules.includes('tempo') || !Number.isFinite(Number(tempo))) return { ...deltas };
    const out = { ...deltas };
    const t = clamp(Number(tempo), 0, 100);
    if (t >= 70) {
      if (out.heat > 0) out.heat += 4;
      out.stamina = Number(out.stamina || 0) - 3;
      out.risk = Number(out.risk || 0) + 2;
    } else if (t <= 30) {
      out.bond = Number(out.bond || 0) + 3;
      out.risk = Number(out.risk || 0) - 3;
    }
    return out;
  }

  function stealthChance(scene,id) {
    const crowd = Math.min(20, Math.max(0,Number(scene.place?.people)||0)*2);
    const setup = ['hide','distract','hideStealth'].includes(scene.history.at(-1)?.actionId);
    return clamp(Math.round(95 - scene.gauges.attention * .85 - crowd
      + (setup ? 10 : 0) + (id==='whisper' ? 5 : 0) - (scene.facts.detected ? 30 : 0)),5,98);
  }

  function evaluateTurn(scene, action = {}) {
    if (!scene || scene.outcome?.status !== 'ongoing') {
      return { ok: false, error: 'scene_not_ongoing', scene };
    }
    const actionId = textOf(action.actionId || action.tactic || 'custom');
    const available = availableTactics(scene);
    if (scene.objective.date?.wantsEnd && !dateStep(scene.objective,scene)?.actions.includes(actionId)) return {ok:false,error:'date_ending'};
    if (scene.objective.date?.event && !dateStep(scene.objective,scene)?.actions.includes(actionId)) return {ok:false,error:'event_action_required'};
    let tactic = null;

    if (scene.campaign?.pendingEvent && !scene.campaign.pendingEvent.actions.includes(actionId)) return {ok:false,error:'event_action_required'};
    if (actionId==='move_place' && scene.campaign?.status==='ongoing') return {ok:false,error:'campaign_route_only'};
    const moving = actionId === 'move_place' && textOf(action.place?.name) && Number.isFinite(action.place?.attention);
    if (actionId==='date_offer') {
      if (!canOfferDate(scene) || !action.dateOffer?.name) return {ok:false,error:'date_offer_unavailable'};
      tactic={id:actionId,label:'데이트 장소 제안 · '+action.dateOffer.name,deltas:{}};
    } else if (moving) {
      tactic = { id: actionId, label: '장소 이동 · ' + action.place.name, deltas: {} };
    } else if (actionId !== 'custom') {
      tactic = available.find(t => t.id === actionId) || null;
      if (!tactic) {
        return { ok: false, error: 'tactic_not_active', actionId, available: available.map(t => t.id) };
      }
    }

    let deltas = tactic
      ? { ...tactic.deltas }
      : { ...(isPlainObject(action.deltas) ? action.deltas : {}) };

    const checks = actionId === 'touch_part' && Array.isArray(action.contactResults) ? action.contactResults : [];
    const missedContact = checks.length > 0 && (action.qteResult==='miss' || !checks.some(c=>c.ok));
    const contacts = checks.length > 1 ? checks : null;
    if (contacts) {
      // All contacts use the same starting gauges. Apply turn modifiers only once.
      deltas = {heat:0,bond:0,control:0,risk:0};
      for (const c of contacts) {
        if (!c.ok) continue;
        deltas.heat += Number.isFinite(c.heat) ? c.heat : tactic.deltas.heat;
        deltas.bond += Number.isFinite(c.bond) ? c.bond : tactic.deltas.bond;
        deltas.control += tactic.deltas.control;
        deltas.risk += tactic.deltas.risk;
      }
    }
    if (actionId==='sleep' && Number.isFinite(action.sleepRisk)) deltas.risk = clamp(action.sleepRisk,-5,15);
    if (!moving && actionId!=='date_offer' && !Object.keys(deltas).length) {
      return { ok: false, error: 'missing_deltas' };
    }

    const unknown = Object.keys(deltas).filter(key => !GAUGE_KEYS.includes(key));
    if (unknown.length) {
      return { ok: false, error: 'unknown_gauges', keys: unknown };
    }

    deltas = scene.modules.includes('qte') ? applyQte(deltas, action.qteResult) : { ...deltas };
    deltas = applyTempo(deltas, action.tempo, scene);
    if (scene.campaign && !scene.campaign.pendingEvent && scene.campaign.phase==='exploring' &&
      ['advance','sneak','track','inspect','observe','cautious','tool'].includes(actionId)) {
      deltas.stamina = Math.max(Number(deltas.stamina) || 0, -2);
    }
    const stealth = ['sneak','whisper'].includes(actionId) && Number.isFinite(action.stealthRoll)
      ? {chance:stealthChance(scene,actionId)} : null;
    if (stealth) stealth.ok = action.qteResult !== 'miss' && action.stealthRoll * 100 < stealth.chance;
    if (action.visibility?.caught) {
      const severity=action.visibility.severity;
      deltas={attention:6+severity*4,risk:1+severity*3};
    } else if (action.intervention) {
      const level = action.intervention.level;
      deltas = {risk: 6 + level * 5, attention: 12 + level * 4, bond: -4 - level * 2};
    } else if (action.rejected) deltas = { risk: 4 };
    else if (stealth && !stealth.ok) deltas = {risk:9, attention:16};
    else if (missedContact) deltas = {risk: checks.length*4 + (action.qteResult==='miss' ? 5 : 0)};
    else if (contacts) deltas.risk += contacts.filter(c=>!c.ok).length * 4;
    if (actionId === 'private_place' && action.qteResult === 'miss') deltas = {};

    // 높은 위험은 목표/열기 상승을 둔화시킨다. (위험이 죽은 게이지가 되지 않게)
    if (scene.gauges.risk >= 70) {
      if (Number(deltas.goal) > 0) deltas.goal = Math.round(Number(deltas.goal) * 0.7);
      if (Number(deltas.heat) > 0) deltas.heat = Math.round(Number(deltas.heat) * 0.7);
    }

    GAUGE_KEYS.forEach((key) => {
      const numeric = Number(deltas[key]);
      deltas[key] = Number.isFinite(numeric) ? clamp(numeric, -25, 25) : 0;
    });

    const before = { ...scene.gauges };
    GAUGE_KEYS.forEach((key) => {
      scene.gauges[key] = clamp(scene.gauges[key] + Number(deltas[key] || 0), 0, 100);
    });

    const moved = Boolean((moving || (actionId === 'private_place' && action.place?.name)) && action.qteResult !== 'miss');
    if (moved) {
      scene.place = { ...action.place };
      scene.gauges.attention = clamp(scene.place.attention);
    }
    if (action.intervention?.destination) scene.place = {...action.intervention.destination};
    if (action.visibility?.caught || (stealth && !stealth.ok)) scene.facts.detected = true;
    if (action.intervention?.level >= 2) scene.facts.detected = true;
    resolveSituation(scene, actionId, action.qteResult === 'miss');
    const success=!missedContact && !action.unclassified && !action.rejected && !action.intervention && !action.visibility?.caught &&
      !action.godmod && action.qteResult!=='miss' && (!stealth || stealth.ok);
    const campaign=scene.campaign;
    if (campaign?.pendingEvent && !campaign.pendingEvent.actions.includes(actionId)) {
      return { ok:false, error:'event_action_required', actionId };
    }
    let bossEscape=null;
    if (campaign && actionId==='escape' && campaign.phase==='boss' && !campaign.pendingEvent && scene.objective.enemy?.hp>0) {
      const chance=escapeChance(scene);
      const roll=campaignRoll(campaign, scene.turn, 'escape-boss', scene.objective.enemy.name);
      bossEscape={escaped: success && roll*100 < chance, chance};
      if (bossEscape.escaped) {
        campaign.phase='exploring';
        campaign.progress=Math.max(0,campaign.progress-2);
        campaign.escapes+=1;
        campaign.eventBoss=null;
        campaign.lastEvent={category:'boss',title:scene.objective.enemy.name,hint:'추격을 뿌리치고 물러났다.',status:'escaped',chance,turn:scene.turn};
        scene.objective.enemy=null;
        scene.objective.index=0;
        applyCampaignEffects(scene,{risk:-3,stamina:-2});
      } else {
        campaign.lastEvent={category:'boss',title:scene.objective.enemy.name,hint:'도주에 실패하고 추격당했다.',status:'escape_failed',chance,turn:scene.turn};
        campaign.log.push(`[T${scene.turn}] 도주 실패 · ${scene.objective.enemy.name}`);
      }
    }
    const combat=fight(scene,actionId,action);
    if (scene.place) scene.place.attention = scene.gauges.attention;

    let campaignResult=null;
    if (campaign) {
      if (campaign.pendingEvent) {
        campaignResult=resolveCampaignEvent(scene,actionId,success);
      } else if (combat && !combat.hp) {
        campaignResult=resolveCampaignBoss(scene,combat);
      } else if (!scene.objective.enemy && campaignStep(scene)?.actions.includes(actionId)) {
        campaignResult=resolveCampaignMove(scene,actionId,success);
      }
      const lethal=applyCampaignLethalPolicy(scene);
      if (lethal) campaignResult={...(campaignResult||{}), ...lethal};
      if (bossEscape) campaignResult={...(campaignResult||{}), escape:bossEscape};
      const destination=campaignPlace(campaign);
      if (destination.name!==scene.place?.name) {
        scene.place=destination;
        scene.gauges.attention=destination.attention;
      }
    }

    const applied = {};
    GAUGE_KEYS.forEach((key) => { applied[key] = scene.gauges[key] - before[key]; });

    let climaxCritical = 0;
    if (scene.modules.includes('deepIntimacy') && Number(applied.heat) > 0) {
      const beforeClimax = scene.moduleState.climax;
      const critical = action.qteResult === 'perfect' || (action.gaugeCritical && action.qteResult !== 'miss');
      scene.moduleState.climax = clamp(scene.moduleState.climax + Math.round(Number(applied.heat) * 0.8) + (critical ? 30 : 0), 0, 100);
      if (critical) climaxCritical = scene.moduleState.climax - beforeClimax;
    }

    const objective=scene.objective;
    const required=currentStep(objective, scene);
    let milestone='';
    if (objective.kind) {
      if (campaign) {
        milestone=campaignResult?.milestone || (combat && !combat.hp ? combat.name+' 처치' : '');
      } else if (objective.date) {
        objective.date.turnMinutes=0;
        milestone=resolveDate(scene,action,actionId,success);
        if (!milestone) {
          dateTick(scene,action,5,1,action.rejected || action.intervention ? -15 : success ? 0 : -4);
          if (objective.index===4 && !objective.date.wantsEnd && !objective.date.uncomfortable) dateDecision(scene);
        }
        if (actionId.startsWith('date_') && (!milestone || objective.date.uncomfortable || actionId==='date_rest')) scene.gauges.bond=before.bond;
        for(const key of ['attention','bond','risk','stamina']) applied[key]=scene.gauges[key]-before[key];
      } else if (combat && !combat.hp) {
        milestone=combat.name+' 처치';
        objective.index=1;
      } else if (!objective.enemy && goalAtPlace(scene) && action.objectiveRelevant!==false && required?.actions.includes(actionId) && success && (actionId!=='request_pass' || scene.facts.permit)) {
        milestone=required.label;
        objective.index++;
      }
      setGoalProgress(scene);
      applied.goal=scene.gauges.goal-before.goal;
    } else if (action.godmod || action.unclassified || action.qteResult==='miss' || actionId==='custom') {
      scene.gauges.goal=before.goal;
      applied.goal=0;
    }
    const outcome = checkObjective(scene.objective, scene.gauges, scene.facts, scene.campaign||null);
    scene.turn += 1;
    scene.outcome = outcome;
    const campaignPublic = scene.campaign ? {
      ...campaignView(scene),
      lastMove: scene.campaign.lastMove ? {ok:scene.campaign.lastMove.ok,deadEnd:scene.campaign.lastMove.deadEnd,clues:scene.campaign.lastMove.clues} : null,
      escapeChance: scene.campaign.pendingEvent?.flee || scene.campaign.phase==='boss' ? escapeChance(scene) : null
    } : null;
    const entry = {
      turn: scene.turn,
      actionId: tactic ? tactic.id : 'custom',
      ...(milestone ? {milestone} : {}),
      ...(combat ? {combat} : {}),
      ...(campaignResult ? {campaign:campaignResult} : {}),
      ...(moved ? { destination: scene.place.name } : {}),
      ...(action.intervention ? {intervention: action.intervention} : {}),
      ...(stealth ? {stealth} : {}),
      ...(action.visibility ? {visibility:action.visibility} : {}),
      facts: {...scene.facts},
      label: tactic ? tacticLabel(tactic, scene) : (textOf(action.text) || '직접 행동'),
      deltas: applied,
      gauges: { ...scene.gauges },
      outcome: { ...outcome }
    };
    scene.history.push(entry);

    const flash = campaignResult?.milestone
      || (campaignResult?.survival ? `구사일생 · ${campaignResult.survival.label}` : '')
      || (campaignResult?.fatal ? '원정 실패' : '');
    return {
      ok: true,
      turn: scene.turn,
      action: entry.actionId,
      moved, climaxCritical, stealth, milestone, combat, campaignResult, campaignPublic,
      label: entry.label,
      deltas: applied,
      gauges: { ...scene.gauges },
      outcome,
      summary: `${entry.label} → ${outcome.status === 'win' ? '목표 달성' : outcome.status === 'lose' ? '실패' : '진행 중'}${flash ? ' · '+flash : ''}`
    };
  }

  function checkObjective(objective, gauges, facts = {}, campaign = null) {
    if (campaign?.status === 'dead') return { status: 'lose', reason: '원정대가 돌아오지 못했다' };
    if (objective.avoidDetection && facts.detected) return {status:'lose', reason:'발각 금지 조건 위반'};
    if (campaign?.status === 'cleared') return { status: 'win', reason: '원정 목표 달성' };
    const failed = (objective.failureRules || []).find(rule => ruleMatchesWithAlso(rule, gauges));
    if (failed) return { status: 'lose', reason: failed.reason || '실패 조건 도달' };
    if (objective.date?.endedEarly) return {status:'partial',reason:objective.date.ending};
    if (campaign) return { status: 'ongoing', reason: '' };
    if (objective.enemy?.hp>0) return {status:'ongoing',reason:''};
    if (objective.kind && objective.index!==routes[objective.kind]?.length) return {status:'ongoing',reason:''};
    const won = (objective.successRules || []).some(rule => ruleMatchesWithAlso(rule, gauges));
    if (won) return { status: 'win', reason: (objective.successRules || []).find(rule => ruleMatchesWithAlso(rule, gauges))?.reason || '목표 달성' };
    return { status: 'ongoing', reason: '' };
  }

  function gaugeView(scene) {
    const hints = scene.objectiveHints || objectiveHints(scene.objective);
    return GAUGE_KEYS
      .map((key) => {
        const label = GAUGE_META[key].label;
        return {
          key,
          label,
          icon: GAUGE_META[key].icon,
          direction: GAUGE_META[key].direction,
          value: scene.gauges[key],
          hint: (hints[key] || []).join(' · ')
        };
      });
  }

  function refillChoices(scene, choices = [], count = 4) {
    const available = availableTactics(scene);
    const byId = new Map(available.map(t => [t.id, t]));
    const valid = [];
    const seen = new Set();
    (Array.isArray(choices) ? choices : []).forEach((choice) => {
      const tacticId = textOf(choice?.tactic || choice?.actionId);
      if (!tacticId || !byId.has(tacticId) || seen.has(tacticId)) return;
      seen.add(tacticId);
      const tactic = byId.get(tacticId);
      valid.push({
        ...choice,
        tactic: tacticId,
        label: tactic.label,
        text: textOf(choice.text) || tactic.label
      });
    });
    if (valid.length >= count) return valid.slice(0, count);

    const candidates = available
      .filter(t => !seen.has(t.id));
    for (const tactic of candidates) {
      if (valid.length >= count) break;
      valid.push({
        tactic: tactic.id,
        label: tactic.label,
        text: tactic.label
      });
      seen.add(tactic.id);
    }
    return valid.slice(0, count);
  }

  // 식사 목표는 식당 이름이 일반 명사(파스타집·식당)가 아니어도 진행돼야 한다.
  // 장소 이름 자체가 목표 문구에 등장하거나, 목표가 식사·메뉴 맥락이고 장소가
  // 명백한 비식사 장소(공원·집·성문 등)가 아니면 식사 장소로 본다.
  const DINING_PLACE_RE = /(?:식당|음식점|레스토랑|파스타|카페|커피|맛집|주점|술집|restaurant|cafe|diner)/i;
  const DINING_OBJECTIVE_RE = /(?:메뉴|음식|요리|식사|주문|맛집|식당|레스토랑|카페|커피|주점|술집|restaurant|cafe|diner|menu|food|meal|order)/i;
  const NON_DINING_PLACE_RE = /(?:공원|광장|거리|숲|산|강|바다|해변|다리|역|정류장|성문|정문|뒷문|출입구|검문|관문|통행|경비|체크포인트|gate|checkpoint|entrance|park|square|street|station|forest|mountain|river|sea|beach|bridge|(?:^|[\s의])집(?:$|[\s에서으로에])|\bhouse\b|\bhome\b)/i;
  function goalAtPlace(scene) {
    const name=scene.place?.name;
    if (!name) return true;
    const objectiveText=textOf(scene.objective?.text);
    if (scene.objective.kind==='meal') {
      if (DINING_PLACE_RE.test(name)) return true;
      if (objectiveText && objectiveText.includes(name)) return true;
      if (NON_DINING_PLACE_RE.test(name)) return false;
      return DINING_OBJECTIVE_RE.test(objectiveText);
    }
    if (scene.objective.kind==='passage') {
      if (/성문|정문|뒷문|출입구|검문|관문|통행|경비|체크포인트|gate|checkpoint|entrance/i.test(name)) return true;
      if (objectiveText && objectiveText.includes(name)) return true;
      return false;
    }
    return true;
  }
  function buildJevPrompt(scene, action = {}) {
    return [goalAtPlace(scene)?describeObjective(scene):'이전 장소 목표 보류', JSON.stringify(scene.gauges),
      scene.turn===0 && scene.objective.date?.proposal ? '상대가 먼저 제안한다. 수락이나 이동은 아직이다. 첫 대사 '+scene.objective.date.proposal : '',
      scene.campaign ? campaignSummary(scene) : '',
      scene.campaign ? campaignContract(scene) : '',
      '가능 행동 ' + availableTactics(scene).map(t => t.id + '=' + t.label).join(', '),
      '선택 ' + textOf(action?.tactic || action?.actionId)].filter(Boolean).join('\n');
  }

  function buildWriterPrompt(scene, action = {}, judge = {}, persona = '') {
    const holder = textOf(persona) || '유저';
    const {spots,proposal,customSpot,...date}=scene.objective.date||{};
    return [describeObjective(scene), '행동 ' + textOf(action.tactic || action.actionId),
      '확정 결과 ' + JSON.stringify(judge.gauges || scene.gauges), scene.outcome.reason,
      scene.campaign ? campaignContract(scene) : '',
      scene.objective.date ? '데이트 상대와 함께한 일 '+JSON.stringify(date)+' · 상대의 취향, 피로와 거절을 존중한다. 확정된 장소에서 함께한 구체적인 순간으로 이어간다. 다음 약속이나 연애를 임의로 확정하지 않는다.' : '',
      date.event ? '지금 막 일어난 사건으로 장면을 끝내고 대응은 유저에게 맡긴다. '+date.event.text : '',
      date.offer?.accepted===false ? '제안 거절이 확정됐다. 현재 위치에 머물며 상대의 말투로 이유를 전한다. '+date.last :
      date.wish && !date.ending ? '상대가 자신의 말투로 지금의 의사를 먼저 표현한다. 수치와 판정은 말하지 않는다. 이동이나 수락은 미리 확정하지 않는다. '+date.wish : '',
      scene.history.at(-1)?.combat ? '전투 판정 '+JSON.stringify(scene.history.at(-1).combat)+' · damage는 적이 입은 피해, incoming은 반격 피해다. HP가 남으면 적은 살아 있다. 0이면 반격하지 못한다. 동료와 공격 대상을 혼동하지 마라.' : '',
      scene.objective.kind ? '이번에 완료한 단계: '+(scene.history.at(-1)?.milestone || '없음')+'. 미완료 단계와 최종 성공을 앞당겨 묘사하지 않는다. 목표와 관련된 선택지를 먼저 제시한다. 능력은 인물 설정에 근거하고 단서와 적의 상태를 이어간다.' : '',
      `확정된 상태와 판정을 유지하고 다음 행동은 ${holder}에게 맡긴다.`].filter(Boolean).join('\n');
  }

  function validateScene(scene) {
    const errors = [];
    const warnings = [];
    if (!scene || typeof scene !== 'object') return { ok: false, errors: ['scene is missing'], warnings };
    const valid = r => GAUGE_KEYS.includes(r?.key) && Number.isFinite(r.value) && ['gte','lte','gt','lt','eq'].includes(r.op || 'gte');
    const rules = scene.objective;
    const e=rules?.enemy;
    const campaign=scene.campaign;
    const validEnemy = enemy => Boolean(enemy && textOf(enemy.name) && Number.isInteger(enemy.maxHp) && enemy.maxHp>0 &&
      Number.isInteger(enemy.hp) && enemy.hp>=0 && enemy.hp<=enemy.maxHp &&
      Number.isInteger(enemy.round) && enemy.round>=0 && Array.isArray(enemy.skills) && enemy.skills.length &&
      enemy.skills.every(skill=>textOf(skill?.name) && Number.isFinite(skill.power) && skill.power>=0));
    if (Object.hasOwn(enemies,rules?.kind) && (!validEnemy(e) || (e.hp===0)!==(rules.index===1))) errors.push('invalid enemy');
    if (rules?.kind && (!Object.hasOwn(routes,rules.kind) || !Number.isInteger(rules.index) || rules.index<0 || rules.index>routes[rules.kind].length)) errors.push('invalid stage');
    if (e && !Object.hasOwn(enemies,rules.kind) && !campaign) errors.push('unexpected enemy');
    if (campaign && e && (!validEnemy(e) || (e.hp===0)!==(rules.index===1))) errors.push('invalid campaign enemy');
    if (!rules?.successRules?.length || ![rules.successRules,rules.failureRules].every(rs =>
      Array.isArray(rs) && rs.every(r => valid(r) && (!r.also || (Array.isArray(r.also) && r.also.every(valid)))))) errors.push('invalid objective');
    if (!scene.facts || !Array.isArray(scene.history) || !Number.isInteger(scene.turn) || scene.turn < 0) errors.push('invalid scene');
    GAUGE_KEYS.forEach((key) => {
      const value = scene.gauges?.[key];
      if (!Number.isFinite(value) || value < 0 || value > 100) errors.push('invalid gauge: ' + key);
    });
    if (campaign) {
      const settings=campaign.settings;
      const maze=campaign.maze;
      const phaseValid=['exploring','boss','cleared','dead'].includes(campaign.phase);
      const statusValid=['ongoing','cleared','dead'].includes(campaign.status);
      if (!CAMPAIGN_KINDS.includes(campaign.kind)) errors.push('invalid campaign kind');
      if (!Number.isInteger(campaign.seed) || campaign.seed<0) errors.push('invalid campaign seed');
      if (!settings || !CAMPAIGN_TONES.includes(settings.tone) ||
        ['cosmicHorror','deathAllowed','eroTraps','hiddenBosses'].some(key=>typeof settings[key] !== 'boolean')) errors.push('invalid campaign settings');
      if (!Number.isInteger(campaign.level) || campaign.level<1 || campaign.level>CAMPAIGN_MAX_LEVEL ||
        !Number.isFinite(campaign.xp) || campaign.xp<0 || !Number.isFinite(campaign.xpNext) || campaign.xpNext<1) errors.push('invalid campaign level');
      if (!campaign.stats || ['str','agi','vit','int','luck'].some(key=>!Number.isFinite(campaign.stats[key]))) errors.push('invalid campaign stats');
      if (!Number.isInteger(campaign.floors) || campaign.floors < (campaign.kind==='dungeon'?1:0) || campaign.floors>CAMPAIGN_MAX_FLOORS ||
        !Number.isInteger(campaign.floor) || campaign.floor<1 || campaign.floor>Math.max(1,campaign.floors) ||
        !Number.isInteger(campaign.cleared) || campaign.cleared<0 || campaign.cleared>Math.max(1,campaign.floors)) errors.push('invalid campaign floor');
      if (!phaseValid || !statusValid) errors.push('invalid campaign phase');
      if (campaign.status==='cleared' && campaign.phase!=='cleared') errors.push('invalid cleared campaign');
      if (campaign.status==='dead' && campaign.phase!=='dead') errors.push('invalid dead campaign');
      if (campaign.phase==='boss' && campaign.status==='ongoing' && !e) errors.push('campaign boss missing');
      if (campaign.phase==='exploring' && e) errors.push('unexpected campaign boss');
      if (!maze || !Array.isArray(maze.path) || maze.path.length<2 || !Array.isArray(maze.cells) ||
        !Array.isArray(maze.checkpoints) || !Number.isInteger(campaign.progress) ||
        campaign.progress<0 || campaign.progress>Math.max(1,maze.path.length-1)) errors.push('invalid campaign maze');
      if (maze?.checkpoints?.some(cp=>!Number.isInteger(cp.pathIndex) || cp.pathIndex<1 || cp.pathIndex>=maze.path.length ||
        typeof cp.found !== 'boolean' || !textOf(cp.title) || !textOf(cp.hint))) errors.push('invalid campaign checkpoint');
      if (!Array.isArray(campaign.clues) || campaign.clues.length > (maze?.checkpoints?.length || 0) ||
        campaign.clues.some(clue=>!textOf(clue?.title) || !textOf(clue?.hint))) errors.push('invalid campaign clues');
      if (!Array.isArray(campaign.gear) || !Array.isArray(campaign.skills) || !Array.isArray(campaign.deaths)) errors.push('invalid campaign inventory');
      if (campaign.pendingEvent) {
        const event=campaign.pendingEvent;
        if (!textOf(event.title) || !textOf(event.hint) || !Array.isArray(event.actions) ||
          !event.actions.length || event.actions.some(id=>!tacticById(id)) || typeof event.flee !== 'boolean') errors.push('invalid campaign event');
      }
      if (campaign.eventBoss && !['boss','dead'].includes(campaign.phase)) errors.push('orphan campaign hidden boss');
      if (campaign.eventBoss && !campaign.pendingEvent) {
        if (!textOf(campaign.eventBoss.name) || !Number.isFinite(campaign.eventBoss.maxHp) || campaign.eventBoss.maxHp<=0) errors.push('invalid campaign hidden boss');
      }
    }
    return { ok: errors.length === 0, errors, warnings };
  }

  const api = {
    version: VERSION,
    GAUGE_KEYS,
    restoreScene, blockedReason, describeObjective,
    GAUGE_META,
    MODULES,
    TACTICS,
    TACTIC_LIST,
    CAMPAIGN_KINDS,
    CAMPAIGN_TONES,
    CAMPAIGN_MAX_FLOORS,
    CAMPAIGN_MAX_LEVEL,
    textOf,
    clamp,
    tacticById,
    ruleMatches,
    ruleMatchesWithAlso,
    composeObjective,
    inferMission, currentStep, reviseObjective, enemyIntent, goalAtPlace, goalStepGain, installDatePlan, renewDatePlan, canOfferDate,
    objectiveHints,
    createScene,
    createCampaignState,
    campaignView,
    campaignSummary,
    campaignStep,
    campaignProgress,
    campaignEventPool,
    escapeChance,
    availableTactics,
    stealthChance,
    evaluateTurn,
    checkObjective,
    gaugeView,
    refillChoices,
    buildJevPrompt,
    buildWriterPrompt,
    validateScene
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.LibraGameWeaverCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
