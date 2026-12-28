/* Game Weaver • single-scene rules and action catalogue. */
(function (global) {
  'use strict';

  const VERSION = '4.1.0';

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
      deltas: { risk: -6, bond: 2, attention: -3 }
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
      deltas: { goal: 5, risk: -3, attention: 5 }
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

  function tacticById(id) {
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

  function composeObjective({text, target = 100, avoidDetection = false} = {}) {
    return {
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
    return [o.text, '성공 ' + describe(o.successRules), '실패 ' + (describe(o.failureRules) || '없음'),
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

    return {
      version: VERSION,
      seed: Number(options.seed) || 0,
      turn: 0,
      facts: { detected: !!options.facts?.detected, permit: !!options.facts?.permit, hostile: !!options.facts?.hostile },
      modules,
      gauges,
      objective,
      objectiveHints: objectiveHints(objective),
      place: options.place ? { ...options.place } : null,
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
    for (const key of ['turn','seed','objective','gauges','history','outcome','place','relationship']) {
      if (copy[key] != null) scene[key] = copy[key];
    }
    Object.assign(scene.moduleState, copy.moduleState);
    const validation = validateScene(scene);
    if (!validation.ok || !copy.objective || !copy.gauges) throw new Error('저장된 목표와 수치를 확인하세요. ' + validation.errors.join(', '));
    scene.objectiveHints = objectiveHints(scene.objective);
    return scene;
  }

  function blockedReason(scene,id) {
    if (!tacticById(id)) return '알 수 없는 행동';
    if (scene.facts.detected && ['sneak','takedown','hideStealth'].includes(id)) return '먼저 시야를 벗어나세요';
    if (id === 'pass_gate' && scene.facts.hostile) return '먼저 대치 상황을 해소하세요';
    if (id === 'request_pass' && scene.facts.hostile) return '공감이나 대화로 긴장을 낮추세요';
    if (id === 'pass_gate' && !scene.facts.permit) return '먼저 통행 허가를 받으세요';
    if (id === 'request_pass' && scene.facts.permit) return '이미 허가를 받았습니다';
    return '';
  }

  function availableTactics(scene) {
    const {facts, gauges} = scene;
    const last = scene.history[scene.history.length - 1]?.actionId;
    const preferred = [
      ...(gauges.stamina <= 20 ? ['camp'] : []),
      ...(gauges.risk >= 70 ? ['guard','regroup'] : []),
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
    return TACTIC_LIST.filter(t => !blockedReason(scene,t.id)).sort((a,b) => rank(a)-rank(b));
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

  function evaluateTurn(scene, action = {}) {
    if (!scene || scene.outcome?.status !== 'ongoing') {
      return { ok: false, error: 'scene_not_ongoing', scene };
    }
    const actionId = textOf(action.actionId || action.tactic || 'custom');
    const available = availableTactics(scene);
    let tactic = null;

    const moving = actionId === 'move_place' && textOf(action.place?.name) && Number.isFinite(action.place?.attention);
    if (moving) {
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

    const contacts = actionId === 'touch_part' && Array.isArray(action.contactResults) && action.contactResults.length > 1
      ? action.contactResults : null;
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
    if (!moving && !Object.keys(deltas).length) {
      return { ok: false, error: 'missing_deltas' };
    }

    const unknown = Object.keys(deltas).filter(key => !GAUGE_KEYS.includes(key));
    if (unknown.length) {
      return { ok: false, error: 'unknown_gauges', keys: unknown };
    }

    deltas = scene.modules.includes('qte') ? applyQte(deltas, action.qteResult) : { ...deltas };
    deltas = applyTempo(deltas, action.tempo, scene);
    if (action.rejected) deltas = { risk: 4 };
    else if (contacts) {
      const failures = contacts.filter(c=>!c.ok).length;
      if (failures === contacts.length) deltas = {risk: action.qteResult==='miss' ? 5 : 0};
      deltas.risk += failures * 4;
    }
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
    resolveSituation(scene, actionId, action.qteResult === 'miss');
    const applied = {};
    GAUGE_KEYS.forEach((key) => { applied[key] = scene.gauges[key] - before[key]; });

    let climaxCritical = 0;
    if (scene.modules.includes('deepIntimacy') && Number(applied.heat) > 0) {
      const beforeClimax = scene.moduleState.climax;
      const critical = action.qteResult === 'perfect' || (action.gaugeCritical && action.qteResult !== 'miss');
      scene.moduleState.climax = clamp(scene.moduleState.climax + Math.round(Number(applied.heat) * 0.8) + (critical ? 30 : 0), 0, 100);
      if (critical) climaxCritical = scene.moduleState.climax - beforeClimax;
    }

    const outcome = checkObjective(scene.objective, scene.gauges, scene.facts);
    scene.turn += 1;
    scene.outcome = outcome;
    const entry = {
      turn: scene.turn,
      actionId: tactic ? tactic.id : 'custom',
      ...(moved ? { destination: scene.place.name } : {}),
      facts: {...scene.facts},
      label: tactic ? tacticLabel(tactic, scene) : (textOf(action.text) || '직접 행동'),
      deltas: applied,
      gauges: { ...scene.gauges },
      outcome: { ...outcome }
    };
    scene.history.push(entry);

    return {
      ok: true,
      turn: scene.turn,
      action: entry.actionId,
      moved, climaxCritical,
      label: entry.label,
      deltas: applied,
      gauges: { ...scene.gauges },
      outcome,
      summary: `${entry.label} → ${outcome.status === 'win' ? '목표 달성' : outcome.status === 'lose' ? '실패' : '진행 중'}`
    };
  }

  function checkObjective(objective, gauges, facts = {}) {
    if (objective.avoidDetection && facts.detected) return {status:'lose', reason:'발각 금지 조건 위반'};
    const failed = (objective.failureRules || []).find(rule => ruleMatchesWithAlso(rule, gauges));
    if (failed) return { status: 'lose', reason: failed.reason || '실패 조건 도달' };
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

  function buildJevPrompt(scene, action = {}) {
    return [describeObjective(scene), JSON.stringify(scene.gauges),
      '가능 행동 ' + availableTactics(scene).map(t => t.id + '=' + t.label).join(', '),
      '선택 ' + textOf(action?.tactic || action?.actionId)].join('\n');
  }

  function buildWriterPrompt(scene, action = {}, judge = {}, persona = '') {
    const holder = textOf(persona) || '유저';
    return [describeObjective(scene), '행동 ' + textOf(action.tactic || action.actionId),
      '확정 결과 ' + JSON.stringify(judge.gauges || scene.gauges), scene.outcome.reason,
      `확정된 상태와 판정을 유지하고 다음 행동은 ${holder}에게 맡긴다.`].join('\n');
  }

  function validateScene(scene) {
    const errors = [];
    const warnings = [];
    if (!scene || typeof scene !== 'object') return { ok: false, errors: ['scene is missing'], warnings };
    const valid = r => GAUGE_KEYS.includes(r?.key) && Number.isFinite(r.value) && ['gte','lte','gt','lt','eq'].includes(r.op || 'gte');
    const rules = scene.objective;
    if (!rules?.successRules?.length || ![rules.successRules,rules.failureRules].every(rs =>
      Array.isArray(rs) && rs.every(r => valid(r) && (!r.also || (Array.isArray(r.also) && r.also.every(valid)))))) errors.push('invalid objective');
    if (!scene.facts || !Array.isArray(scene.history) || !Number.isInteger(scene.turn) || scene.turn < 0) errors.push('invalid scene');
    GAUGE_KEYS.forEach((key) => {
      const value = scene.gauges?.[key];
      if (!Number.isFinite(value) || value < 0 || value > 100) errors.push('invalid gauge: ' + key);
    });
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
    textOf,
    clamp,
    tacticById,
    ruleMatches,
    ruleMatchesWithAlso,
    composeObjective,
    objectiveHints,
    createScene,
    availableTactics,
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
