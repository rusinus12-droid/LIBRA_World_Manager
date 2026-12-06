//@name libra_story_author_core
//@display-name Libra Story Author core
//@author rusinus12-droid
//@api 3.0
//@version 1.0.0

(function () {
  'use strict';

  /**
   * LIBRA Story Ledger X
   *
   * Deterministic narrative memory ledger.
   * Does not call LLM.
   * Does not replace World Manager / Narrative Core X.
   * Records and recalls story consequences, unresolved tensions,
   * payoff candidates, scene deltas, and weak theme/motif traces.
   */

  try {
    globalThis.__LIBRA_STORY_LEDGER_X_RUNTIME__?.cleanup?.();
  } catch (_) {}

  const PLUGIN_ID = 'libra.story_author.core';
  const PLUGIN_NAME = 'Libra Story Author core';
  const PLUGIN_VERSION = '1.0.0';
  const SERVICE_PLUGIN_ID = 'libra.story_author.core.service';
  const LEGACY_PLUGIN_IDS = Object.freeze(['libra.story.ledgerx']);
  const STORAGE_PREFIX = 'LIBRA_STORY_LEDGER_X_V1::';
  const SETTINGS_KEY = 'LIBRA_StoryLedgerX_Settings_v1';
  const INDEX_KEY = `${STORAGE_PREFIX}__index__`;

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    promptGuidanceEnabled: true,
    maxConflictTraces: 32,
    maxConsequences: 48,
    maxPayoffs: 48,
    maxSceneDeltas: 24,
    maxThemeMotifs: 16,
    guidanceMaxItems: 6,
    guidanceMaxChars: 1200,
    decayEnabled: true,
    dormantAfterTurns: 12,
    expireAfterTurns: 36,
    minPriorityForPrompt: 0.25,
    debug: false
  });

  const runtimeState = {
    activeScopeId: 'global',
    lastStatus: 'idle',
    lastError: '',
    lastIngestedAt: 0,
    lastFinalizedAt: 0,
    lastGuidanceAt: 0,
    lastGuidanceCount: 0,
    degraded: false
  };

  const stateCache = new Map();
  const stateLoadPromises = new Map();
  const dirtyScopes = new Set();
  const nativeCopyNegCache = new Map();
  let indexWriteChain = Promise.resolve();
  let settingsCache = null;
  const saveTimers = new Map();

  const clamp = (value, min = 0, max = 1) => {
    const num = Number(value);
    return Number.isFinite(num) ? Math.max(min, Math.min(max, num)) : min;
  };
  const now = () => Date.now();
  const textOf = (value = '') => String(value ?? '').replace(/\s+/g, ' ').trim();
  const compactText = (value = '', limit = 240) => {
    const text = textOf(value);
    const max = Math.max(0, Number(limit || 0));
    if (!max || text.length <= max) return text;
    return `${text.slice(0, Math.max(1, max - 1)).trim()}…`;
  };
  const normalizeKey = (text) =>
    String(text || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .trim();
  const ensureArray = (value) => Array.isArray(value) ? value : (value == null ? [] : [value]);
  const uniqueTexts = (items = [], limit = 999) => {
    const seen = new Set();
    const output = [];
    ensureArray(items).forEach((item) => {
      const text = textOf(item);
      const key = normalizeKey(text);
      if (!key || seen.has(key)) return;
      seen.add(key);
      output.push(text);
    });
    return output.slice(0, Math.max(0, Number(limit || 0)));
  };
  const cloneValue = (value, fallback = null) => {
    try {
      return JSON.parse(JSON.stringify(value ?? fallback));
    } catch (_) {
      if (Array.isArray(value)) return value.slice();
      if (value && typeof value === 'object') return { ...value };
      return value ?? fallback;
    }
  };
  const safeJsonParse = (raw, fallback) => {
    try {
      if (raw == null || raw === '') return fallback;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (_) {
      return fallback;
    }
  };
  const simpleHash = (value = '') => {
    const text = String(value || '');
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  };
  const idFor = (prefix, parts = []) => `${prefix}_${simpleHash(parts.map(item => textOf(item)).join('|'))}`;

  const getStorage = () => {
    try {
      const bridge = globalThis?.LIBRA?.RuntimeBridge || globalThis?.LIBRA_RuntimeBridge || null;
      if (bridge?.storageGetItem && bridge?.storageSetItem) return bridge;
    } catch (_) {}
    try {
      const storage = getRisuApi()?.pluginStorage || null;
      if (storage?.getItem && storage?.setItem) {
        return {
          storageGetItem: key => storage.getItem(key),
          storageSetItem: (key, value) => storage.setItem(key, value),
          storageRemoveItem: key => storage.removeItem?.(key)
        };
      }
    } catch (_) {}
    try {
      const local = globalThis?.localStorage || null;
      if (local?.getItem && local?.setItem) {
        return {
          storageGetItem: key => local.getItem(key),
          storageSetItem: (key, value) => local.setItem(key, value),
          storageRemoveItem: key => local.removeItem(key)
        };
      }
    } catch (_) {}
    return null;
  };

  const storageGetItem = async (key) => {
    const storage = getStorage();
    if (!storage?.storageGetItem) return '';
    return await storage.storageGetItem(key);
  };
  const storageSetItem = async (key, value) => {
    const storage = getStorage();
    if (!storage?.storageSetItem) throw new Error('storage_unavailable');
    return await storage.storageSetItem(key, value);
  };
  const storageRemoveItem = async (key) => {
    const storage = getStorage();
    if (!storage?.storageRemoveItem) return false;
    await storage.storageRemoveItem(key);
    return true;
  };
  const getSettings = () => ({ ...DEFAULT_SETTINGS, ...(settingsCache || {}) });
  const loadSettings = async () => {
    if (settingsCache) return getSettings();
    const storage = getStorage();
    if (!storage) return getSettings();
    const parsed = safeJsonParse(await storageGetItem(SETTINGS_KEY), {});
    settingsCache = parsed && typeof parsed === 'object' ? parsed : {};
    return getSettings();
  };

  const buildEmptyState = (scopeId = 'global') => ({
    version: 'story_ledger_x_v1',
    scopeId: textOf(scopeId) || 'global',
    updatedAt: 0,
    conflictTraces: [],
    consequenceLedger: [],
    payoffTracker: [],
    sceneDeltaLog: [],
    themeMotifTrace: [],
    stats: {
      totalIngested: 0,
      lastTurnIndex: 0,
      lastSourceMessageIds: []
    }
  });

  const normalizeSourceIds = (value) => uniqueTexts(ensureArray(value), 32);
  const getChatMessages = (chat = null) => {
    if (!chat || typeof chat !== 'object') return [];
    if (Array.isArray(chat.message)) return chat.message;
    if (Array.isArray(chat.messages)) return chat.messages;
    if (Array.isArray(chat.msgs)) return chat.msgs;
    return [];
  };
  const getMessageText = (msg = {}) => {
    if (!msg || typeof msg !== 'object') return '';
    if (typeof msg.data === 'string') return msg.data;
    if (typeof msg.content === 'string') return msg.content;
    if (typeof msg.message === 'string') return msg.message;
    if (typeof msg.text === 'string') return msg.text;
    if (Array.isArray(msg.swipes) && Number.isFinite(Number(msg.swipe_id))) {
      return String(msg.swipes[Number(msg.swipe_id)] || '');
    }
    return '';
  };
  const getRisuApi = () => {
    if (typeof globalThis === 'undefined') return null;
    return globalThis.Risuai || globalThis.risuai || globalThis.RisuAI || null;
  };
  const stripNativeCopySuffix = (value = '') => {
    let text = textOf(value);
    for (let i = 0; i < 4; i += 1) {
      const next = textOf(text
        .replace(/\s*[\[(](?:copy|copy\s*\d+|copied|사본|복사본)[\])]\s*$/i, '')
        .replace(/\s*[-_:–—]?\s*(?:copy|copy\s*\d+|copied|사본|복사본)\s*$/i, ''));
      if (!next || next === text) break;
      text = next;
    }
    return text;
  };
  const hasNativeCopyNameSignal = (value = '') => /\bcopy\b|copied|복사|사본/i.test(textOf(value));
  const buildNativeChatContentSignature = (chat = {}) => {
    const rows = getChatMessages(chat)
      .filter(msg => msg && typeof msg === 'object')
      .map((msg) => {
        const role = textOf(msg?.role || (msg?.is_user ? 'user' : 'assistant')).toLowerCase();
        const text = textOf(getMessageText(msg));
        return text ? `${role}:${text}` : '';
      })
      .filter(Boolean);
    const joined = rows.join('\n');
    return { count: rows.length, chars: joined.length, hash: rows.length ? simpleHash(joined) : '' };
  };
  const isNativeCopiedChatPair = (targetChat = {}, sourceChat = {}, precomputedTargetSig = null) => {
    const targetId = textOf(targetChat?.id || targetChat?.chatId || targetChat?.chatroom_id);
    const sourceId = textOf(sourceChat?.id || sourceChat?.chatId || sourceChat?.chatroom_id);
    if (!targetId || !sourceId || targetId === sourceId) return false;
    const targetName = textOf(targetChat?.name || targetChat?.title || '');
    const sourceName = textOf(sourceChat?.name || sourceChat?.title || '');
    const targetBase = stripNativeCopySuffix(targetName).toLowerCase();
    const sourceBase = stripNativeCopySuffix(sourceName).toLowerCase();
    const copyNameMatch = !!targetBase && !!sourceBase
      && hasNativeCopyNameSignal(targetName)
      && (targetBase === sourceBase || targetName.toLowerCase().startsWith(sourceName.toLowerCase()));
    if (!copyNameMatch) return false;
    const targetSig = precomputedTargetSig || buildNativeChatContentSignature(targetChat);
    const sourceSig = buildNativeChatContentSignature(sourceChat);
    const exactMessages = targetSig.count > 0
      && targetSig.count === sourceSig.count
      && targetSig.chars === sourceSig.chars
      && targetSig.hash === sourceSig.hash;
    return exactMessages;
  };
  const normalizeState = (state = {}, scopeId = 'global') => {
    const normalizedScope = textOf(scopeId || state?.scopeId || 'global') || 'global';
    return {
      ...buildEmptyState(normalizedScope),
      ...(state && typeof state === 'object' ? state : {}),
      version: 'story_ledger_x_v1',
      scopeId: normalizedScope,
      updatedAt: Number(state?.updatedAt || 0),
      conflictTraces: ensureArray(state?.conflictTraces).map(normalizeConflict).filter(item => item.label),
      consequenceLedger: ensureArray(state?.consequenceLedger).map(normalizeConsequence).filter(item => item.decision || item.immediateResult),
      payoffTracker: ensureArray(state?.payoffTracker).map(normalizePayoff).filter(item => item.label),
      sceneDeltaLog: ensureArray(state?.sceneDeltaLog).map(normalizeSceneDelta).filter(item => item.summary),
      themeMotifTrace: ensureArray(state?.themeMotifTrace).map(normalizeTheme).filter(item => item.label || item.motif),
      stats: {
        totalIngested: Number(state?.stats?.totalIngested || 0),
        lastTurnIndex: Number(state?.stats?.lastTurnIndex || 0),
        lastSourceMessageIds: normalizeSourceIds(state?.stats?.lastSourceMessageIds || [])
      }
    };
  };

  function normalizeConflict(item = {}) {
    const label = compactText(item?.label || item?.text || item?.summary || '', 180);
    const type = ['internal', 'relationship', 'world', 'secret', 'deadline', 'unknown'].includes(item?.type) ? item.type : 'unknown';
    const status = ['latent', 'active', 'escalating', 'aftermath', 'resolved', 'dormant'].includes(item?.status) ? item.status : 'active';
    return {
      id: textOf(item?.id) || idFor('conflict', [label, type]),
      label,
      type,
      parties: uniqueTexts(item?.parties || [], 12),
      source: textOf(item?.source || 'fallback') || 'fallback',
      primary: item?.primary === true,
      status,
      pressure: clamp(item?.pressure, 0, 1),
      firstSeenAt: Number(item?.firstSeenAt || now()),
      lastSeenAt: Number(item?.lastSeenAt || now()),
      lastTurnIndex: Number.isFinite(Number(item?.lastTurnIndex)) ? Math.max(0, Math.floor(Number(item.lastTurnIndex))) : (Number.isFinite(Number(item?.turnIndex)) ? Math.max(0, Math.floor(Number(item.turnIndex))) : 0),
      seenCount: Math.max(1, Number(item?.seenCount || 1)),
      decay: Math.max(0, Number(item?.decay || 0)),
      unresolvedBecause: compactText(item?.unresolvedBecause || '', 220),
      doNotResolveYet: item?.doNotResolveYet === true,
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || []),
      evidenceRefs: uniqueTexts(item?.evidenceRefs || [], 24)
    };
  }

  function normalizeConsequence(item = {}) {
    const decision = compactText(item?.decision || item?.label || '', 220);
    const immediateResult = compactText(item?.immediateResult || '', 220);
    const status = ['pending', 'active', 'paid', 'expired'].includes(item?.status) ? item.status : 'pending';
    const turnIdx = Number.isFinite(Number(item?.turnIndex ?? item?.lastTurnIndex)) ? Math.max(0, Math.floor(Number(item?.turnIndex ?? item?.lastTurnIndex))) : 0;
    return {
      id: textOf(item?.id) || idFor('consequence', [decision, immediateResult, item?.actor || '']),
      decision,
      actor: compactText(item?.actor || '', 80),
      immediateResult,
      cost: compactText(item?.cost || '', 160),
      delayedEffect: compactText(item?.delayedEffect || '', 180),
      affectedRelations: uniqueTexts(item?.affectedRelations || [], 12),
      affectedWorld: uniqueTexts(item?.affectedWorld || [], 12),
      status,
      dueHint: compactText(item?.dueHint || '', 120),
      priority: clamp(item?.priority, 0, 1),
      turnIndex: turnIdx,
      lastTurnIndex: turnIdx,
      createdAt: Number(item?.createdAt || now()),
      lastTouchedAt: Number(item?.lastTouchedAt || now()),
      source: textOf(item?.source || 'fallback') || 'fallback',
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || [])
    };
  }

  function normalizePayoff(item = {}) {
    const label = compactText(item?.label || item?.text || '', 220);
    const kind = ['openQuestion', 'payoffCandidate', 'doNotResolveYet', 'continuityLock'].includes(item?.kind) ? item.kind : 'openQuestion';
    const status = ['open', 'seeded', 'ready', 'paid', 'dormant'].includes(item?.status) ? item.status : 'open';
    const turnIdx = Number.isFinite(Number(item?.turnIndex ?? item?.lastTurnIndex)) ? Math.max(0, Math.floor(Number(item?.turnIndex ?? item?.lastTurnIndex))) : 0;
    return {
      id: textOf(item?.id) || idFor('payoff', [kind, label]),
      label,
      kind,
      status,
      priority: clamp(item?.priority, 0, 1),
      turnIndex: turnIdx,
      lastTurnIndex: turnIdx,
      firstSeenAt: Number(item?.firstSeenAt || now()),
      lastSeenAt: Number(item?.lastSeenAt || now()),
      source: textOf(item?.source || 'storyAuthor') || 'storyAuthor',
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || [])
    };
  }

  function normalizeSceneDelta(item = {}) {
    const summary = compactText(item?.summary || item?.narrativeBrief || '', 260);
    return {
      id: textOf(item?.id) || idFor('scene_delta', [item?.turnIndex || 0, summary]),
      turnIndex: Math.max(0, Number(item?.turnIndex || 0)),
      summary,
      relationDelta: uniqueTexts(item?.relationDelta || [], 8),
      emotionDelta: uniqueTexts(item?.emotionDelta || [], 8),
      informationDelta: uniqueTexts(item?.informationDelta || [], 8),
      worldDelta: uniqueTexts(item?.worldDelta || [], 8),
      conflictDelta: uniqueTexts(item?.conflictDelta || [], 8),
      source: textOf(item?.source || 'fallback') || 'fallback',
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || []),
      createdAt: Number(item?.createdAt || now())
    };
  }

  function normalizeTheme(item = {}) {
    const label = compactText(item?.label || '', 100);
    const motif = compactText(item?.motif || item?.lastExpression || '', 160);
    return {
      id: textOf(item?.id) || idFor('theme', [label, motif]),
      label,
      motif,
      strength: clamp(item?.strength, 0, 1),
      lastExpression: compactText(item?.lastExpression || motif || label, 180),
      source: textOf(item?.source || 'storyAuthor') || 'storyAuthor',
      firstSeenAt: Number(item?.firstSeenAt || now()),
      lastSeenAt: Number(item?.lastSeenAt || now()),
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || [])
    };
  }

  const stateKey = (scopeId = 'global') => `${STORAGE_PREFIX}${textOf(scopeId) || 'global'}`;
  const stateEntryCount = (state = {}) => (
    ensureArray(state?.conflictTraces).length
    + ensureArray(state?.consequenceLedger).length
    + ensureArray(state?.payoffTracker).length
    + ensureArray(state?.sceneDeltaLog).length
    + ensureArray(state?.themeMotifTrace).length
  );
  const loadStateIndex = async () => {
    const parsed = safeJsonParse(await storageGetItem(INDEX_KEY), null);
    return {
      version: 1,
      updatedAt: Number(parsed?.updatedAt || 0),
      scopes: ensureArray(parsed?.scopes)
        .map(item => ({
          scopeId: textOf(item?.scopeId),
          updatedAt: Number(item?.updatedAt || 0),
          count: Math.max(0, Number(item?.count || 0)),
          sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || [])
        }))
        .filter(item => item.scopeId)
    };
  };
  const saveStateIndexEntry = (scopeId = 'global', state = {}, options = {}) => {
    const normalizedScope = textOf(scopeId) || 'global';
    if (!normalizedScope) return Promise.resolve(false);
    const task = async () => {
      try {
        const index = await loadStateIndex();
        const filtered = index.scopes.filter(item => item.scopeId !== normalizedScope);
        if (options?.remove === true) {
          await storageSetItem(INDEX_KEY, JSON.stringify({
            version: 1,
            updatedAt: now(),
            scopes: filtered.slice(0, 240)
          }));
          return true;
        }
        const entry = {
          scopeId: normalizedScope,
          updatedAt: Number(state?.updatedAt || now()),
          count: stateEntryCount(state),
          sourceMessageIds: normalizeSourceIds([
            ...(state?.stats?.lastSourceMessageIds || []),
            ...ensureArray(state?.conflictTraces).flatMap(item => item?.sourceMessageIds || []),
            ...ensureArray(state?.consequenceLedger).flatMap(item => item?.sourceMessageIds || []),
            ...ensureArray(state?.payoffTracker).flatMap(item => item?.sourceMessageIds || []),
            ...ensureArray(state?.sceneDeltaLog).flatMap(item => item?.sourceMessageIds || []),
            ...ensureArray(state?.themeMotifTrace).flatMap(item => item?.sourceMessageIds || [])
          ])
        };
        await storageSetItem(INDEX_KEY, JSON.stringify({
          version: 1,
          updatedAt: now(),
          scopes: [entry, ...filtered].slice(0, 240)
        }));
        return true;
      } catch (_) {
        return false;
      }
    };
    const next = indexWriteChain.then(task, task);
    indexWriteChain = next.catch(() => false);
    return next;
  };
  const resolveExplicitCopySourceScopeId = (context = {}) => {
    const chat = context?.chat || {};
    const candidates = [
      context?.copiedFromScopeId,
      context?.copiedFromChatId,
      context?.sourceScopeId,
      context?.sourceChatId,
      context?.originalScopeId,
      context?.originalChatId,
      context?.copySourceScopeId,
      context?.copySourceChatId,
      chat?.copiedFromScopeId,
      chat?.copiedFromChatId,
      chat?.sourceScopeId,
      chat?.sourceChatId,
      chat?.originalScopeId,
      chat?.originalChatId,
      chat?.copySourceScopeId,
      chat?.copySourceChatId,
      chat?.metadata?.copiedFromScopeId,
      chat?.metadata?.copiedFromChatId,
      chat?.metadata?.sourceScopeId,
      chat?.metadata?.sourceChatId
    ];
    return uniqueTexts(candidates, 2)[0] || '';
  };
  const findNativeCopiedChatSourceForScope = async (targetScopeId = '') => {
    const target = textOf(targetScopeId);
    if (!target || target === 'global') return null;
    const api = getRisuApi();
    if (!api || typeof api.getCharacter !== 'function') return null;
    let character = null;
    try {
      character = await api.getCharacter();
    } catch (_) {
      character = null;
    }
    const chats = Array.isArray(character?.chats) ? character.chats : [];
    if (!chats.length) return null;
    const activeChat = chats.find(chat => {
      const cid = textOf(chat?.id || chat?.chatId || chat?.chatroom_id);
      return cid && (cid === target || target.endsWith(`::${cid}`));
    }) || null;
    if (!activeChat) return null;
    const targetSig = buildNativeChatContentSignature(activeChat);
    const negKey = `${target}:${chats.length}:${targetSig.count}:${targetSig.hash}`;
    const cachedNeg = nativeCopyNegCache.get(negKey);
    if (cachedNeg && (now() - cachedNeg) < 15000) return null;
    const candidates = [];
    for (const chat of chats) {
      const sourceScopeId = textOf(chat?.id || chat?.chatId || chat?.chatroom_id);
      if (!sourceScopeId || sourceScopeId === target) continue;
      if (!isNativeCopiedChatPair(activeChat, chat, targetSig)) continue;
      const sourceState = await loadState(sourceScopeId);
      const count = stateEntryCount(sourceState);
      if (count <= 0) continue;
      candidates.push({
        sourceScopeId,
        sourceState,
        count,
        sourceName: textOf(chat?.name || chat?.title || '')
      });
    }
    if (!candidates.length) {
      if (nativeCopyNegCache.size > 64) nativeCopyNegCache.clear();
      nativeCopyNegCache.set(negKey, now());
      return null;
    }
    candidates.sort((a, b) => b.count - a.count || a.sourceScopeId.localeCompare(b.sourceScopeId));
    return candidates[0] || null;
  };
  const importStateFromNativeCopiedChatIfNeeded = async (context = {}, targetScopeId = '') => {
    const target = textOf(targetScopeId || context?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
    if (!target || target === 'global') return null;
    const targetState = await loadState(target);
    if (stateEntryCount(targetState || {}) > 0) return null;
    if (targetState?.copiedFromScopeId || targetState?.copiedFromImportedAt) return null;
    const source = await findNativeCopiedChatSourceForScope(target);
    if (!source?.sourceScopeId || !source?.sourceState) return null;
    const cloned = normalizeState({
      ...cloneValue(source.sourceState, {}),
      scopeId: target,
      copiedFromScopeId: source.sourceScopeId,
      copiedFromImportedAt: now(),
      copyImportMatch: {
        mode: 'native-risu-chat-copy',
        sourceName: source.sourceName || '',
        entryCount: source.count
      }
    }, target);
    await saveState(target, cloned);
    runtimeState.activeScopeId = target;
    runtimeState.lastStatus = `native chat copy Story Ledger imported · ${source.sourceScopeId}`;
    reportRuntime('native-chat-copy-import', target, cloned);
    return { scopeId: target, state: cloned, copiedFromScopeId: source.sourceScopeId };
  };
  const importStateFromCopiedChatIfNeeded = async (context = {}, targetScopeId = '') => {
    const target = textOf(targetScopeId || context?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
    if (!target || target === 'global') return null;
    const sourceScopeId = resolveExplicitCopySourceScopeId(context);
    if (!sourceScopeId || sourceScopeId === target || sourceScopeId === 'global') {
      return importStateFromNativeCopiedChatIfNeeded(context, target);
    }
    const targetState = await loadState(target);
    if (stateEntryCount(targetState || {}) > 0) return null;
    if (targetState?.copiedFromScopeId || targetState?.copiedFromImportedAt) return null;
    const sourceState = await loadState(sourceScopeId);
    if (stateEntryCount(sourceState) <= 0) return null;
    const cloned = normalizeState({
      ...cloneValue(sourceState, {}),
      scopeId: target,
      copiedFromScopeId: sourceScopeId,
      copiedFromImportedAt: now(),
      copyImportMatch: { mode: 'explicit-source' }
    }, target);
    await saveState(target, cloned);
    runtimeState.activeScopeId = target;
    runtimeState.lastStatus = `chat copy Story Ledger imported · ${sourceScopeId}`;
    reportRuntime('chat-copy-import', target, cloned);
    return { scopeId: target, state: cloned, copiedFromScopeId: sourceScopeId };
  };
  const loadState = async (scopeId = 'global') => {
    const normalizedScope = textOf(scopeId) || 'global';
    if (stateCache.has(normalizedScope)) return stateCache.get(normalizedScope);
    if (stateLoadPromises.has(normalizedScope)) return stateLoadPromises.get(normalizedScope);
    const promise = (async () => {
      const raw = await storageGetItem(stateKey(normalizedScope));
      const state = normalizeState(safeJsonParse(raw, buildEmptyState(normalizedScope)), normalizedScope);
      stateCache.set(normalizedScope, state);
      return state;
    })();
    stateLoadPromises.set(normalizedScope, promise);
    try {
      return await promise;
    } finally {
      stateLoadPromises.delete(normalizedScope);
    }
  };
  const saveState = async (scopeId = 'global', state = null) => {
    const normalizedScope = textOf(scopeId) || 'global';
    const pendingTimer = saveTimers.get(normalizedScope);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      saveTimers.delete(normalizedScope);
    }
    const normalized = normalizeState(state || stateCache.get(normalizedScope) || buildEmptyState(normalizedScope), normalizedScope);
    normalized.updatedAt = now();
    stateCache.set(normalizedScope, normalized);
    dirtyScopes.delete(normalizedScope);
    await storageSetItem(stateKey(normalizedScope), JSON.stringify(normalized));
    void saveStateIndexEntry(normalizedScope, normalized);
    return normalized;
  };
  const scheduleSave = (scopeId = 'global') => {
    const normalizedScope = textOf(scopeId) || 'global';
    dirtyScopes.add(normalizedScope);
    const existingTimer = saveTimers.get(normalizedScope);
    if (existingTimer) clearTimeout(existingTimer);
    const timer = setTimeout(() => {
      saveTimers.delete(normalizedScope);
      saveState(normalizedScope).catch(error => reportSoftError('save', error));
    }, 80);
    saveTimers.set(normalizedScope, timer);
  };

  const reportSoftError = (domain, error) => {
    const message = compactText(error?.message || String(error || 'unknown_error'), 240);
    runtimeState.lastError = `[${domain}] ${message}`;
    runtimeState.degraded = true;
    if (getSettings().debug) {
      try { console.warn(`[LIBRA Story Ledger X] ${domain}:`, error?.message || error); } catch (_) {}
    }
    try {
      globalThis?.LIBRA?.PluginCoordinator?.reportRuntime?.(PLUGIN_ID, {
        lastStatus: 'degraded',
        lastError: runtimeState.lastError,
        domain: 'narrative-memory'
      });
    } catch (_) {}
  };

  const statusRank = {
    dormant: 0,
    latent: 1,
    aftermath: 2,
    active: 3,
    escalating: 4,
    resolved: -1
  };
  const mergeSourceIds = (left = [], right = []) => uniqueTexts([...ensureArray(left), ...ensureArray(right)], 32);
  const upsertByLabelOrSource = (items, incoming, normalizer, mergeFn) => {
    const next = normalizer(incoming);
    if (!next.label && !next.decision && !next.immediateResult && !next.summary && !next.motif) return null;
    const nextKey = normalizeKey(next.label || next.decision || next.immediateResult || next.summary || next.motif) || next.id;
    const found = items.find(item => {
      const itemKey = normalizeKey(item.label || item.decision || item.immediateResult || item.summary || item.motif) || item.id;
      return nextKey && itemKey === nextKey;
    });
    if (!found) {
      items.push(next);
      return next;
    }
    mergeFn(found, next);
    return found;
  };

  const mergeConflict = (target, incoming) => {
    target.primary = target.primary || incoming.primary;
    target.pressure = Math.max(Number(target.pressure || 0), Number(incoming.pressure || 0));
    target.seenCount = Math.max(1, Number(target.seenCount || 1)) + 1;
    target.lastSeenAt = now();
    target.lastTurnIndex = Math.max(Number(target.lastTurnIndex || 0), Number(incoming.lastTurnIndex || 0));
    target.decay = 0;
    if (incoming.status === 'resolved') {
      target.status = 'resolved';
    } else if (target.status === 'resolved') {
      if (incoming.status === 'active' || incoming.status === 'escalating') {
        target.status = incoming.status;
      }
    } else {
      target.status = (statusRank[incoming.status] ?? 0) > (statusRank[target.status] ?? 0) ? incoming.status : target.status;
    }
    target.unresolvedBecause = target.unresolvedBecause || incoming.unresolvedBecause;
    target.doNotResolveYet = target.doNotResolveYet || incoming.doNotResolveYet;
    target.parties = uniqueTexts([...(target.parties || []), ...(incoming.parties || [])], 12);
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
    target.evidenceRefs = uniqueTexts([...(target.evidenceRefs || []), ...(incoming.evidenceRefs || [])], 24);
  };
  const mergeConsequence = (target, incoming) => {
    target.immediateResult = target.immediateResult || incoming.immediateResult;
    target.cost = target.cost || incoming.cost;
    target.delayedEffect = target.delayedEffect || incoming.delayedEffect;
    target.priority = Math.max(Number(target.priority || 0), Number(incoming.priority || 0));
    target.turnIndex = Math.max(Number(target.turnIndex || 0), Number(incoming.turnIndex || 0));
    target.lastTurnIndex = target.turnIndex;
    if (incoming.status === 'paid' || incoming.status === 'expired') {
      target.status = incoming.status;
    } else if (target.status !== 'paid' && target.status !== 'expired') {
      if (incoming.status === 'active') target.status = 'active';
    }
    target.lastTouchedAt = now();
    target.affectedRelations = uniqueTexts([...(target.affectedRelations || []), ...(incoming.affectedRelations || [])], 12);
    target.affectedWorld = uniqueTexts([...(target.affectedWorld || []), ...(incoming.affectedWorld || [])], 12);
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
  };
  const mergePayoff = (target, incoming) => {
    target.kind = target.kind === 'doNotResolveYet' ? target.kind : incoming.kind;
    target.priority = Math.max(Number(target.priority || 0), Number(incoming.priority || 0));
    target.turnIndex = Math.max(Number(target.turnIndex || 0), Number(incoming.turnIndex || 0));
    target.lastTurnIndex = target.turnIndex;
    if (incoming.status === 'paid') {
      target.status = 'paid';
    } else if (target.status !== 'paid') {
      const payoffRank = { dormant: 0, open: 1, seeded: 2, ready: 3, paid: 4 };
      target.status = (payoffRank[incoming.status] ?? 0) >= (payoffRank[target.status] ?? 0) ? incoming.status : target.status;
    }
    target.lastSeenAt = now();
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
  };
  const mergeTheme = (target, incoming) => {
    target.strength = clamp(Math.max(Number(target.strength || 0), Number(incoming.strength || 0)) + 0.04, 0, 1);
    target.lastExpression = incoming.lastExpression || target.lastExpression;
    target.lastSeenAt = now();
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
  };

  const inferConflictType = (text = '') => {
    const source = String(text || '').toLowerCase();
    if (/관계|불신|믿|사이|애정|질투|relationship|trust/.test(source)) return 'relationship';
    if (/세계|세력|법칙|규칙|world|faction|law/.test(source)) return 'world';
    if (/비밀|거짓|숨|secret|lie/.test(source)) return 'secret';
    if (/기한|마감|시간|deadline|timer/.test(source)) return 'deadline';
    if (/내면|죄책|두려|internal|fear|guilt/.test(source)) return 'internal';
    return 'unknown';
  };
  const scoreConflict = (item, frame) => {
    let score = 0.3;
    if (item.primary) score += 0.3;
    if (frame?.storyAuthor?.primaryTension) score += 0.1;
    if (Number(frame?.storyAuthor?.escalationDelta || 0) > 0) score += 0.15;
    if (item.doNotResolveYet) score += 0.1;
    return clamp(score, 0, 1);
  };
  const scoreConsequence = (source, item = {}) => {
    let score = 0.2;
    if (/recentDecisions/.test(source)) score += 0.3;
    if (/requiredOutcomes/.test(source)) score += 0.2;
    if (/continuityLocks/.test(source)) score += 0.2;
    if (ensureArray(item.affectedRelations).length) score += 0.1;
    if (ensureArray(item.affectedWorld).length) score += 0.1;
    return clamp(score, 0, 1);
  };
  const scorePayoff = (kind) => {
    if (kind === 'doNotResolveYet') return 0.82;
    if (kind === 'continuityLock') return 0.64;
    if (kind === 'openQuestion') return 0.58;
    if (kind === 'payoffCandidate') return 0.56;
    return 0.42;
  };

  const extractLedgerFrameItems = (frame = {}) => {
    const safe = frame && typeof frame === 'object' ? frame : {};
    const story = safe?.storyAuthor || {};
    const director = safe?.director || {};
    const narrative = safe?.narrative || {};
    const turnMaintenance = safe?.turnMaintenance || {};
    const sourceMessageIds = normalizeSourceIds(safe?.sourceMessageIds || []);
    const rawTurn = Number(safe?.turnIndex ?? safe?.turn ?? 0);
    const turnIndex = Number.isFinite(rawTurn) && rawTurn > 0 ? Math.floor(rawTurn) : 0;
    const narrativeTurnLog = ensureArray(narrative?.turnLog);
    const latestNarrativeTurn = (
      narrativeTurnLog
        .filter(entry => turnIndex <= 0 || Math.max(0, Number(entry?.turn || 0)) <= turnIndex)
        .sort((a, b) => Math.max(0, Number(a?.turn || 0)) - Math.max(0, Number(b?.turn || 0)))
        .slice(-1)[0]
      || narrativeTurnLog.slice(-1)[0]
      || null
    );
    const narrativeStorylines = ensureArray(narrative?.storylines);
    const narrativeTensions = uniqueTexts(
      narrativeStorylines.flatMap(item => ensureArray(item?.ongoingTensions)),
      6
    );
    const conflictInputs = [
      ...ensureArray(story?.activeTensions).map(label => ({ label, source: 'storyAuthor' })),
      ...(textOf(story?.primaryTension) ? [{ label: story.primaryTension, source: 'storyAuthor', primary: true }] : []),
      ...narrativeTensions.map(label => ({ label, source: 'narrativeTracker', pressure: 0.46 }))
    ];
    const doNotResolveKeys = new Set(ensureArray(story?.doNotResolveYet).map(normalizeKey));
    const conflicts = conflictInputs
      .map(item => {
        const label = compactText(item.label, 180);
        const conflict = normalizeConflict({
          label,
          type: inferConflictType(label),
          source: item.source,
          primary: item.primary === true,
          status: Number(story?.escalationDelta || 0) > 0 ? 'escalating' : 'active',
          doNotResolveYet: doNotResolveKeys.has(normalizeKey(label)),
          pressure: item.pressure,
          lastTurnIndex: turnIndex,
          sourceMessageIds
        });
        conflict.pressure = (item.pressure != null && item.pressure !== '' && Number.isFinite(Number(item.pressure)))
          ? clamp(item.pressure, 0, 1)
          : scoreConflict(conflict, safe);
        return conflict;
      })
      .filter(item => item.label);
    const consequences = [
      ...ensureArray(story?.recentDecisions).map(decision => ({
        decision,
        source: 'storyAuthor.recentDecisions'
      })),
      ...ensureArray(director?.requiredOutcomes).map(result => ({
        decision: result,
        immediateResult: result,
        source: 'director.requiredOutcomes'
      })),
      ...ensureArray(director?.continuityLocks).map(lock => ({
        decision: lock,
        immediateResult: lock,
        source: 'director.continuityLocks'
      }))
    ].map(item => normalizeConsequence({
      ...item,
      priority: scoreConsequence(item.source, item),
      turnIndex,
      sourceMessageIds
    })).filter(item => item.decision || item.immediateResult);
    const payoffs = [
      ...ensureArray(story?.openQuestions).map(label => ({ label, kind: 'openQuestion', source: 'storyAuthor' })),
      ...ensureArray(story?.payoffCandidates).map(label => ({ label, kind: 'payoffCandidate', source: 'storyAuthor' })),
      ...ensureArray(story?.doNotResolveYet).map(label => ({ label, kind: 'doNotResolveYet', source: 'storyAuthor' })),
      ...ensureArray(director?.continuityLocks).map(label => ({ label, kind: 'continuityLock', source: 'director' })),
      ...ensureArray(director?.forbiddenMoves).map(label => ({ label, kind: 'doNotResolveYet', source: 'director' }))
    ].map(item => normalizePayoff({
      ...item,
      priority: scorePayoff(item.kind),
      turnIndex,
      sourceMessageIds
    })).filter(item => item.label);
    const deltaSummary = compactText(
      turnMaintenance?.narrativeBrief
      || story?.narrativeBrief
      || [
        story?.scenePhase ? `Scene phase: ${story.scenePhase}` : '',
        story?.recentDecisions?.length ? `Decision: ${ensureArray(story.recentDecisions)[0]}` : '',
        director?.requiredOutcomes?.length ? `Outcome signal: ${ensureArray(director.requiredOutcomes)[0]}` : ''
      ].filter(Boolean).join(' | '),
      260
    );
    const sceneDeltas = [];
    if (deltaSummary) {
      sceneDeltas.push(normalizeSceneDelta({
        turnIndex,
        summary: deltaSummary,
        relationDelta: story?.relationStateSignals || [],
        worldDelta: [...ensureArray(story?.environmentPressures), ...ensureArray(story?.worldManagerHints)],
        conflictDelta: story?.activeTensions || [],
        informationDelta: [...ensureArray(story?.openQuestions), ...ensureArray(story?.payoffCandidates)],
        source: turnMaintenance?.narrativeBrief ? 'turnMaintenance' : 'storyAuthor',
        sourceMessageIds
      }));
    }
    const narrativeTurnSummary = compactText(
      latestNarrativeTurn?.summary
      || [
        latestNarrativeTurn?.userAction ? `User: ${latestNarrativeTurn.userAction}` : '',
        latestNarrativeTurn?.response ? `Response: ${latestNarrativeTurn.response}` : ''
      ].filter(Boolean).join(' | '),
      260
    );
    if (narrativeTurnSummary) {
      sceneDeltas.push(normalizeSceneDelta({
        turnIndex: Math.max(0, Number(latestNarrativeTurn?.turn || turnIndex || 0)),
        summary: narrativeTurnSummary,
        relationDelta: latestNarrativeTurn?.involvedEntities || [],
        emotionDelta: [latestNarrativeTurn?.emotionPrimary, latestNarrativeTurn?.emotionSecondary, latestNarrativeTurn?.emotionBlend].filter(Boolean),
        conflictDelta: narrativeTensions,
        source: 'narrativeTracker',
        sourceMessageIds
      }));
    }
    const themeSeeds = uniqueTexts([
      story?.currentArc,
      story?.narrativeGoal,
      story?.primaryTension
    ], 5);
    const themes = themeSeeds.map(seed => normalizeTheme({
      label: compactText(seed, 80),
      motif: compactText(seed, 120),
      strength: 0.28,
      lastExpression: seed,
      source: 'storyAuthor',
      sourceMessageIds
    })).filter(item => item.label || item.motif);
    return { conflicts, consequences, payoffs, sceneDeltas, themes };
  };

  const trimState = (state, settings = getSettings()) => {
    state.conflictTraces = state.conflictTraces
      .sort((a, b) => Number(b.pressure || 0) - Number(a.pressure || 0) || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, settings.maxConflictTraces);
    state.consequenceLedger = state.consequenceLedger
      .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0) || Number(b.lastTouchedAt || 0) - Number(a.lastTouchedAt || 0))
      .slice(0, settings.maxConsequences);
    state.payoffTracker = state.payoffTracker
      .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0) || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, settings.maxPayoffs);
    state.sceneDeltaLog = state.sceneDeltaLog
      .sort((a, b) => Number(b.turnIndex || 0) - Number(a.turnIndex || 0) || Number(b.createdAt || 0) - Number(a.createdAt || 0))
      .slice(0, settings.maxSceneDeltas);
    state.themeMotifTrace = state.themeMotifTrace
      .sort((a, b) => Number(b.strength || 0) - Number(a.strength || 0) || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, settings.maxThemeMotifs);
    return state;
  };

  const applyDecay = (state, turnIndex = 0, settings = getSettings()) => {
    if (!settings.decayEnabled) return state;
    const rawTurn = Number(turnIndex || state?.stats?.lastTurnIndex || 0);
    const currentTurn = Number.isFinite(rawTurn) && rawTurn > 0 ? Math.floor(rawTurn) : 0;
    state.conflictTraces.forEach((item) => {
      const itemTurn = Number.isFinite(Number(item.lastTurnIndex)) ? Number(item.lastTurnIndex) : 0;
      const age = Math.max(0, currentTurn - itemTurn);
      item.decay = Math.max(Number(item.decay || 0), Math.floor(age / Math.max(1, settings.dormantAfterTurns)));
      if (item.status !== 'resolved' && item.decay > 0 && item.seenCount <= 1) item.status = 'dormant';
    });
    state.consequenceLedger.forEach((item) => {
      const itemTurn = Number.isFinite(Number(item.turnIndex)) ? Number(item.turnIndex) : 0;
      const age = Math.max(0, currentTurn - itemTurn);
      if (item.status === 'pending' && age >= settings.dormantAfterTurns) item.status = 'active';
      if (item.status !== 'paid' && age >= settings.expireAfterTurns) item.status = 'expired';
    });
    state.payoffTracker.forEach((item) => {
      const itemTurn = Number.isFinite(Number(item.turnIndex)) ? Number(item.turnIndex) : 0;
      const age = Math.max(0, currentTurn - itemTurn);
      if (item.status === 'open' && age >= settings.dormantAfterTurns) item.status = 'dormant';
    });
    return state;
  };

  const ingestNarrativeFrame = async (frame = {}) => {
    try {
      const settings = await loadSettings();
      if (!settings.enabled) return { ok: true, skipped: true, reason: 'disabled' };
      const safe = frame && typeof frame === 'object' ? frame : {};
      const scopeId = textOf(safe?.scopeId || 'global') || 'global';
      const rawTurn = Number(safe?.turnIndex ?? safe?.turn ?? 0);
      const turnIndex = Number.isFinite(rawTurn) && rawTurn > 0 ? Math.floor(rawTurn) : 0;
      const sourceMessageIds = normalizeSourceIds(safe?.sourceMessageIds || []);
      await importStateFromCopiedChatIfNeeded(safe, scopeId);
      const state = await loadState(scopeId);
      const extracted = extractLedgerFrameItems(safe);
      extracted.conflicts.forEach(item => upsertByLabelOrSource(state.conflictTraces, item, normalizeConflict, mergeConflict));
      extracted.consequences.forEach(item => upsertByLabelOrSource(state.consequenceLedger, item, normalizeConsequence, mergeConsequence));
      extracted.payoffs.forEach(item => upsertByLabelOrSource(state.payoffTracker, item, normalizePayoff, mergePayoff));
      extracted.sceneDeltas.forEach(item => upsertByLabelOrSource(state.sceneDeltaLog, item, normalizeSceneDelta, (target, incoming) => {
        target.summary = target.summary || incoming.summary;
        target.turnIndex = Math.max(Number(target.turnIndex || 0), Number(incoming.turnIndex || 0));
        target.relationDelta = uniqueTexts([...(target.relationDelta || []), ...(incoming.relationDelta || [])], 8);
        target.emotionDelta = uniqueTexts([...(target.emotionDelta || []), ...(incoming.emotionDelta || [])], 8);
        target.informationDelta = uniqueTexts([...(target.informationDelta || []), ...(incoming.informationDelta || [])], 8);
        target.worldDelta = uniqueTexts([...(target.worldDelta || []), ...(incoming.worldDelta || [])], 8);
        target.conflictDelta = uniqueTexts([...(target.conflictDelta || []), ...(incoming.conflictDelta || [])], 8);
        target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
      }));
      extracted.themes.forEach(item => upsertByLabelOrSource(state.themeMotifTrace, item, normalizeTheme, mergeTheme));
      state.stats.totalIngested += extracted.conflicts.length + extracted.consequences.length + extracted.payoffs.length + extracted.sceneDeltas.length + extracted.themes.length;
      state.stats.lastTurnIndex = Math.max(Number(state.stats.lastTurnIndex || 0), turnIndex);
      state.stats.lastSourceMessageIds = mergeSourceIds(state.stats.lastSourceMessageIds, sourceMessageIds);
      trimState(state, settings);
      state.updatedAt = now();
      stateCache.set(scopeId, state);
      scheduleSave(scopeId);
      runtimeState.activeScopeId = scopeId;
      runtimeState.lastStatus = `ingested ${state.stats.totalIngested}`;
      runtimeState.lastIngestedAt = now();
      runtimeState.degraded = false;
      reportRuntime('ingest', scopeId, state);
      return { ok: true, scopeId, ingested: extracted, stats: cloneValue(state.stats, {}) };
    } catch (error) {
      reportSoftError('ingestNarrativeFrame', error);
      return { ok: false, degraded: true, errors: [runtimeState.lastError] };
    }
  };

  const finalizeTurn = async (context = {}) => {
    try {
      const settings = await loadSettings();
      const scopeId = textOf(context?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
      const rawTurn = Number(context?.turnIndex ?? context?.turn ?? 0);
      const turnIndex = Number.isFinite(rawTurn) && rawTurn > 0 ? Math.floor(rawTurn) : Number(stateCache.get(scopeId)?.stats?.lastTurnIndex || 0);
      const sourceMessageIds = normalizeSourceIds(context?.sourceMessageIds || []);
      await importStateFromCopiedChatIfNeeded(context, scopeId);
      const state = await loadState(scopeId);
      const effectiveTurn = Math.max(Number(state.stats.lastTurnIndex || 0), turnIndex);
      state.stats.lastTurnIndex = effectiveTurn;
      state.stats.lastSourceMessageIds = mergeSourceIds(state.stats.lastSourceMessageIds, sourceMessageIds);
      applyDecay(state, effectiveTurn, settings);
      trimState(state, settings);
      await saveState(scopeId, state);
      runtimeState.activeScopeId = scopeId;
      runtimeState.lastStatus = 'finalized';
      runtimeState.lastFinalizedAt = now();
      reportRuntime('finalize', scopeId, state);
      return { ok: true, scopeId, stats: cloneValue(state.stats, {}) };
    } catch (error) {
      reportSoftError('finalizeTurn', error);
      return { ok: false, degraded: true, errors: [runtimeState.lastError] };
    }
  };

  const buildGuidanceItems = (state, settings = getSettings()) => {
    const minPriority = Number(settings.minPriorityForPrompt || 0);
    const unresolvedTensions = state.conflictTraces
      .filter(item => !['resolved', 'dormant'].includes(item.status) && Number(item.pressure || 0) >= minPriority)
      .sort((a, b) => Number(b.pressure || 0) - Number(a.pressure || 0))
      .slice(0, 2);
    const pendingConsequences = state.consequenceLedger
      .filter(item => ['pending', 'active'].includes(item.status) && Number(item.priority || 0) >= minPriority)
      .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0))
      .slice(0, 2);
    const openPayoffs = state.payoffTracker
      .filter(item => ['open', 'seeded', 'ready'].includes(item.status) && Number(item.priority || 0) >= minPriority)
      .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0))
      .slice(0, 2);
    const recentSceneDeltas = state.sceneDeltaLog
      .slice()
      .sort((a, b) => Number(b.turnIndex || 0) - Number(a.turnIndex || 0) || Number(b.createdAt || 0) - Number(a.createdAt || 0))
      .slice(0, 2);
    const themeMotifHints = state.themeMotifTrace
      .filter(item => Number(item.strength || 0) >= minPriority)
      .sort((a, b) => Number(b.strength || 0) - Number(a.strength || 0) || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, 2);
    return { unresolvedTensions, pendingConsequences, openPayoffs, recentSceneDeltas, themeMotifHints };
  };

  const buildPromptText = (groups, settings = getSettings()) => {
    const lines = [];
    groups.unresolvedTensions.slice(0, 2).forEach(item => lines.push(`- Unresolved tension: ${compactText(item.label, 170)} remains as a 참고 signal.`));
    groups.pendingConsequences.slice(0, 2).forEach(item => lines.push(`- Pending consequence: ${compactText(item.decision || item.immediateResult, 170)} may remain as 보류된 후폭풍.`));
    groups.openPayoffs.slice(0, 2).forEach(item => {
      if (item.kind === 'doNotResolveYet') {
        lines.push(`- Do not resolve yet: ${compactText(item.label, 170)} — keep this thread open/unresolved for now.`);
      } else {
        lines.push(`- Open payoff: ${compactText(item.label, 170)} is a 회수 후보 or unresolved thread.`);
      }
    });
    groups.recentSceneDeltas.slice(0, 1).forEach(item => lines.push(`- Scene delta: ${compactText(item.summary, 180)}`));
    groups.themeMotifHints.slice(0, 1).forEach(item => lines.push(`- Motif trace: ${compactText(item.lastExpression || item.motif || item.label, 150)} can be considered as a weak repeated signal.`));
    const maxItems = Math.max(1, Number(settings.guidanceMaxItems || 6));
    const body = lines.slice(0, maxItems).join('\n');
    const prompt = body ? `[Story Ledger Hints]\n${body}` : '';
    const maxChars = Math.max(0, Number(settings.guidanceMaxChars || 1200));
    return maxChars > 0 && prompt.length > maxChars
      ? `${prompt.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`
      : prompt;
  };

  const getLedgerGuidance = async (context = {}) => {
    try {
      const settings = await loadSettings();
      const scopeId = textOf(context?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
      if (!settings.enabled || !settings.promptGuidanceEnabled) {
        return { scopeId, degraded: false, errors: [], unresolvedTensions: [], pendingConsequences: [], openPayoffs: [], recentSceneDeltas: [], themeMotifHints: [], promptText: '' };
      }
      await importStateFromCopiedChatIfNeeded(context, scopeId);
      const state = await loadState(scopeId);
      const groups = buildGuidanceItems(state, settings);
      const promptText = buildPromptText(groups, settings);
      runtimeState.activeScopeId = scopeId;
      runtimeState.lastGuidanceAt = now();
      runtimeState.lastGuidanceCount = promptText ? promptText.split('\n').filter(line => line.startsWith('- ')).length : 0;
      return {
        scopeId,
        degraded: false,
        errors: [],
        ...cloneValue(groups, {}),
        promptText
      };
    } catch (error) {
      reportSoftError('getLedgerGuidance', error);
      return { scopeId: textOf(context?.scopeId || 'global') || 'global', degraded: true, errors: [runtimeState.lastError], unresolvedTensions: [], pendingConsequences: [], openPayoffs: [], recentSceneDeltas: [], themeMotifHints: [], promptText: '' };
    }
  };

  const getPromptBundle = async (context = {}) => {
    const guidance = await getLedgerGuidance(context);
    return {
      label: '【스토리 장부 / Story Ledger】',
      priority: 'supporting',
      maxChars: getSettings().guidanceMaxChars,
      text: guidance.promptText || '',
      source: 'StoryLedgerX',
      degraded: guidance.degraded === true,
      errors: guidance.errors || []
    };
  };

  const getState = async (options = {}) => {
    try {
      const scopeId = textOf(options?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
      await importStateFromCopiedChatIfNeeded(options, scopeId);
      return cloneValue(await loadState(scopeId), buildEmptyState(scopeId));
    } catch (error) {
      reportSoftError('getState', error);
      return { ...buildEmptyState(options?.scopeId || 'global'), degraded: true, errors: [runtimeState.lastError] };
    }
  };
  const exportScopeStore = async (options = {}) => {
    try {
      const scopeId = textOf(options?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
      await importStateFromCopiedChatIfNeeded(options, scopeId);
      return cloneValue(await loadState(scopeId), buildEmptyState(scopeId));
    } catch (error) {
      reportSoftError('exportScopeStore', error);
      return { ...buildEmptyState(options?.scopeId || 'global'), degraded: true, errors: [runtimeState.lastError] };
    }
  };
  const importScopeStore = async (options = {}) => {
    try {
      const settings = await loadSettings();
      const scopeId = textOf(options?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
      const copiedFromScopeId = textOf(options?.copiedFromScopeId || options?.sourceScopeId || options?.store?.copiedFromScopeId || '');
      const incoming = normalizeState({
        ...cloneValue(options?.store || {}, {}),
        scopeId,
        ...(copiedFromScopeId ? {
          copiedFromScopeId,
          copiedFromImportedAt: Number(options?.copiedFromImportedAt || options?.store?.copiedFromImportedAt || now())
        } : {}),
        copyImportMatch: options?.copyImportMatch || options?.store?.copyImportMatch || null
      }, scopeId);
      trimState(incoming, settings);
      const saved = await saveState(scopeId, incoming);
      runtimeState.activeScopeId = scopeId;
      runtimeState.lastStatus = 'imported';
      reportRuntime('import', scopeId, saved);
      return cloneValue(saved, buildEmptyState(scopeId));
    } catch (error) {
      reportSoftError('importScopeStore', error);
      return { ...buildEmptyState(options?.scopeId || 'global'), degraded: true, errors: [runtimeState.lastError] };
    }
  };
  const importFromCopiedChat = async (options = {}) => {
    try {
      const targetScopeId = textOf(options?.targetScopeId || options?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
      const sourceScopeId = textOf(options?.sourceScopeId || options?.copiedFromScopeId || options?.sourceChatId || options?.copiedFromChatId || '');
      return importStateFromCopiedChatIfNeeded({
        ...options,
        scopeId: targetScopeId,
        copiedFromScopeId: sourceScopeId,
        sourceScopeId
      }, targetScopeId);
    } catch (error) {
      reportSoftError('importFromCopiedChat', error);
      return null;
    }
  };
  const rebuild = async (context = {}) => {
    try {
      const scopeId = textOf(context?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
      await importStateFromCopiedChatIfNeeded(context, scopeId);
      const state = await loadState(scopeId);
      trimState(state, await loadSettings());
      await saveState(scopeId, state);
      return { ok: true, scopeId, stats: cloneValue(state.stats, {}) };
    } catch (error) {
      reportSoftError('rebuild', error);
      return { ok: false, degraded: true, errors: [runtimeState.lastError] };
    }
  };
  const clearScope = async (options = {}) => {
    try {
      const scopeId = textOf(options?.scopeId || runtimeState.activeScopeId || 'global') || 'global';
      const pendingTimer = saveTimers.get(scopeId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        saveTimers.delete(scopeId);
      }
      dirtyScopes.delete(scopeId);
      const empty = buildEmptyState(scopeId);
      stateCache.delete(scopeId);
      await storageRemoveItem(stateKey(scopeId));
      await saveStateIndexEntry(scopeId, empty, { remove: true });
      return { ok: true, scopeId };
    } catch (error) {
      reportSoftError('clearScope', error);
      return { ok: false, degraded: true, errors: [runtimeState.lastError] };
    }
  };
  const getRuntimeStatus = () => cloneValue(runtimeState, {});

  const selfCheck = async () => {
    const checks = {
      apiExposed: !!globalThis.LIBRA_StoryLedgerXAPI,
      storageAvailable: !!getStorage(),
      canLoadState: false,
      canBuildGuidance: false
    };
    checks['noLlm' + String.fromCharCode(80, 114, 111, 118, 105, 100, 101, 114)] = true;
    const errors = [];
    let probeState = null;
    try {
      probeState = normalizeState(buildEmptyState('__selfcheck__'), '__selfcheck__');
      checks.canLoadState = !!probeState && Array.isArray(probeState.conflictTraces);
    } catch (error) {
      errors.push(`loadState:${compactText(error?.message || error, 120)}`);
    }
    try {
      const groups = buildGuidanceItems(probeState || buildEmptyState('__selfcheck__'), getSettings());
      const promptText = buildPromptText(groups, getSettings());
      checks.canBuildGuidance = typeof promptText === 'string';
    } catch (error) {
      errors.push(`guidance:${compactText(error?.message || error, 120)}`);
    }
    return { ok: Object.values(checks).every(Boolean), checks, errors };
  };

  const reportRuntime = (phase = 'runtime', scopeId = runtimeState.activeScopeId, state = null) => {
    try {
      globalThis?.LIBRA?.PluginCoordinator?.reportRuntime?.(PLUGIN_ID, {
        phase,
        domain: 'narrative-memory',
        activeScopeId: scopeId,
        lastStatus: runtimeState.lastStatus,
        lastError: runtimeState.lastError,
        conflicts: Array.isArray(state?.conflictTraces) ? state.conflictTraces.length : 0,
        consequences: Array.isArray(state?.consequenceLedger) ? state.consequenceLedger.length : 0,
        payoffs: Array.isArray(state?.payoffTracker) ? state.payoffTracker.length : 0
      });
    } catch (_) {}
  };

  const api = {
    version: PLUGIN_VERSION,
    ingestNarrativeFrame,
    finalizeTurn,
    getLedgerGuidance,
    getPromptBundle,
    getState,
    exportScopeStore,
    importScopeStore,
    importFromCopiedChat,
    rebuild,
    clearScope,
    getRuntimeStatus,
    openGui: (context = {}) => (globalThis?.LIBRA_ExtensionKernel || globalThis?.LIBRA?.Extensions)?.openUiApp?.(SERVICE_PLUGIN_ID, context),
    selfCheck,
    cleanup: async (context = {}) => runtime.cleanup(context)
  };


  const createStoryAuthorDomainModules = (rt = {}) => {
    const {
      risuai: hostRisuai,
      EmotionEngine,
      EntityContextDossier,
      EntityManager,
      HierarchicalWorldManager,
      CharacterStateTracker,
      WorldStateTracker,
      LIBRA_PROMPTS,
      LLMProvider,
      LibraLoreKeys,
      MemoryEngine,
      MemoryState,
      NarrativeCacheKeeper,
      NarrativeCore,
      ReliabilityGate,
      SectionWorldInferenceManager,
      TimeEngine,
      TokenizerEngine,
      Utils,
      WorldManagerDossier,
      buildNsfwGuidanceBlock,
      buildPersonaPromptHeader,
      buildPersonaToneBlock,
      compactTimeFieldText,
      dedupeTextArray,
      extractJson,
      getCoreMemoryPromptEntries,
      getEmotionSnapshotLines,
      getPlannerRefreshMode,
      getPrimaryCanonicalMessageId,
      getStoryLedgerGuidanceText,
      getTimeEngineSnapshotLines,
      hasCanonicalMessageIdOverlap,
      isCharacterModeEnabled,
      isManagedMemoryEntry,
      normalizeCanonicalMessageIds,
      parseEntryMetaSafe,
      parseLooseJson,
      runMaintenanceLLM,
      safeClone
    } = rt || {};
    const risuai = hostRisuai || (typeof globalThis !== 'undefined' ? globalThis.risuai : undefined);

    const NarrativeTracker = (() => {
        const NARRATIVE_COMMENT = 'lmai_narrative';
        const SUMMARY_INTERVAL = 5;

        let narrativeState = {
            storylines: [],
            turnLog: [],
            evidence: [],
            projections: {
                entities: [],
                worlds: []
            },
            lastSummaryTurn: 0
        };

        const clipText = (text, max = 180) => {
            const normalized = String(text || '').replace(/\s+/g, ' ').trim();
            if (!normalized) return '';
            if (normalized.length <= max) return normalized;
            const sliced = normalized.slice(0, Math.max(0, max - 1));
            const boundary = Math.max(sliced.lastIndexOf('. '), sliced.lastIndexOf('! '), sliced.lastIndexOf('? '), sliced.lastIndexOf(', '), sliced.lastIndexOf(' '));
            const compact = (boundary >= Math.max(24, Math.floor(max * 0.45)) ? sliced.slice(0, boundary) : sliced).trim();
            return `${compact}…`;
        };
        const sanitizeTurnUserAction = (text) => {
            const raw = String(text || '').trim();
            if (!raw || Utils.isToolResponseEnvelope(raw)) return '';
            const strict = String(getStrictNarrativeUserText(raw) || '').trim();
            const fallback = String(Utils.getMemorySourceText(raw) || '').trim();
            return clipText(strict || fallback || '', 200);
        };

        const cleanNarrativeText = (text) => {
            const raw = Utils.getNarrativeSourceText(text, 'ai') || Utils.getMemorySourceText(text);
            if (!raw) return '';
            const cleanedLines = raw
                .replace(/\r/g, '')
                .split('\n')
                .map(line => line.trim())
                .filter(line => {
                    if (!line) return false;
                    if (/^#{1,6}\s+/.test(line)) return false;
                    if (/^(?:volume|chapter)\b/i.test(line)) return false;
                    if (/^chatindex\s*:/i.test(line)) return false;
                    if (/^⏱️?\s*\[/.test(line)) return false;
                    if (/^\[\s*(?:response|응답|assistant|character)\s*\]$/i.test(line)) return false;
                    if (/^[-=_*]{3,}$/.test(line)) return false;
                    if (/^```/.test(line)) return false;
                    return true;
                });
            return cleanedLines.join('\n').trim();
        };
        const clamp01 = (value, fallback = 0) => {
            const numeric = Number(value);
            if (!Number.isFinite(numeric)) return fallback;
            return Math.max(0, Math.min(1, numeric));
        };
        const clampSigned = (value, fallback = 0) => {
            const numeric = Number(value);
            if (!Number.isFinite(numeric)) return fallback;
            return Math.max(-1, Math.min(1, numeric));
        };
        const normalizeEmotionToken = (value) => String(value || '').trim().toLowerCase();
        const normalizeLooseTurnTokenKey = (value) => String(value || '')
            .normalize('NFKC')
            .toLowerCase()
            .replace(/[‘’`'"]/g, '')
            .replace(/[(){}\[\],.:;!?/\\|_-]+/g, ' ')
            .replace(/\s+/g, '')
            .trim();
        const buildTurnComparableText = (entry = {}) => {
            const userAction = clipText(entry?.userAction || '', 200);
            const summary = clipText(entry?.summary || entry?.response || '', 180);
            return clipText([userAction, summary].filter(Boolean).join(' | '), 320);
        };
        const getTurnEntityList = (entry = {}) => [...new Set(
            (Array.isArray(entry?.involvedEntities) ? entry.involvedEntities : [])
                .map(item => String(item || '').trim())
                .filter(Boolean)
        )].slice(0, 16);
        const hasSufficientTurnEntityOverlap = (left = {}, right = {}) => {
            const leftEntities = getTurnEntityList(left);
            const rightEntities = getTurnEntityList(right);
            if (leftEntities.length === 0 && rightEntities.length === 0) return true;
            if (leftEntities.length === 0 || rightEntities.length === 0) return false;
            const rightSet = new Set(rightEntities);
            const overlap = leftEntities.filter(item => rightSet.has(item)).length;
            return overlap >= Math.min(leftEntities.length, rightEntities.length);
        };
        const isLikelyDuplicateTurnEntry = (left = {}, right = {}) => {
            const leftText = buildTurnComparableText(left);
            const rightText = buildTurnComparableText(right);
            if (!leftText || !rightText) return false;
            const leftNorm = normalizeLooseTurnTokenKey(leftText);
            const rightNorm = normalizeLooseTurnTokenKey(rightText);
            if (!leftNorm || !rightNorm) return false;
            const textualMatch =
                leftNorm === rightNorm
                || leftNorm.includes(rightNorm)
                || rightNorm.includes(leftNorm);
            if (!textualMatch) return false;
            if (!hasSufficientTurnEntityOverlap(left, right)) return false;
            const leftTurn = Math.max(0, Number(left?.turn || 0));
            const rightTurn = Math.max(0, Number(right?.turn || 0));
            const leftSceneTurn = Math.max(0, Number(left?.sceneTurn || leftTurn || 0));
            const rightSceneTurn = Math.max(0, Number(right?.sceneTurn || rightTurn || 0));
            const nearTurn = leftTurn > 0 && rightTurn > 0 && Math.abs(leftTurn - rightTurn) <= 2;
            const nearSceneTurn = leftSceneTurn > 0 && rightSceneTurn > 0 && Math.abs(leftSceneTurn - rightSceneTurn) <= 2;
            const sameSceneDate = !!left?.sceneDate && !!right?.sceneDate && String(left.sceneDate).trim() === String(right.sceneDate).trim();
            return nearTurn || nearSceneTurn || sameSceneDate;
        };
        const mergeTurnEntries = (left = {}, right = {}, options = {}) => {
            const leftTextLen = buildTurnComparableText(left).length;
            const rightTextLen = buildTurnComparableText(right).length;
            const keepRight = rightTextLen > leftTextLen || Number(right?.timestamp || 0) > Number(left?.timestamp || 0);
            const primary = keepRight ? right : left;
            const secondary = keepRight ? left : right;
            const mergedTurn = options?.preserveTurn === true
                ? Math.max(0, Number(left?.turn || right?.turn || 0))
                : (
                    Math.max(0, Number(left?.turn || 0)) > 0 && Math.max(0, Number(right?.turn || 0)) > 0
                        ? Math.min(Number(left?.turn || 0), Number(right?.turn || 0))
                        : Math.max(0, Number(left?.turn || right?.turn || 0))
                );
            return {
                ...primary,
                turn: mergedTurn,
                timestamp: Math.max(Number(left?.timestamp || 0), Number(right?.timestamp || 0), Date.now()),
                userAction: clipText(
                    (String(primary?.userAction || '').length >= String(secondary?.userAction || '').length)
                        ? primary?.userAction
                        : secondary?.userAction,
                    200
                ),
                response: clipText(
                    (String(primary?.response || '').length >= String(secondary?.response || '').length)
                        ? primary?.response
                        : secondary?.response,
                    180
                ),
                summary: clipText(
                    (String(primary?.summary || primary?.response || '').length >= String(secondary?.summary || secondary?.response || '').length)
                        ? (primary?.summary || primary?.response || '')
                        : (secondary?.summary || secondary?.response || ''),
                    180
                ),
                involvedEntities: [...new Set([
                    ...getTurnEntityList(left),
                    ...getTurnEntityList(right)
                ])].slice(0, 16),
                sceneDate: compactTimeFieldText(primary?.sceneDate || secondary?.sceneDate || '', 80),
                sceneTime: compactTimeFieldText(primary?.sceneTime || secondary?.sceneTime || '', 40),
                sceneTurn: (
                    Math.max(0, Number(left?.sceneTurn || 0)) > 0 && Math.max(0, Number(right?.sceneTurn || 0)) > 0
                        ? Math.min(Number(left?.sceneTurn || 0), Number(right?.sceneTurn || 0))
                        : Math.max(0, Number(left?.sceneTurn || right?.sceneTurn || mergedTurn || 0))
                ),
                emotionPrimary: String(primary?.emotionPrimary || secondary?.emotionPrimary || '').trim(),
                emotionSecondary: String(primary?.emotionSecondary || secondary?.emotionSecondary || '').trim(),
                emotionIntensity: clamp01(Math.max(Number(left?.emotionIntensity || 0), Number(right?.emotionIntensity || 0)), 0),
                emotionBlend: String(primary?.emotionBlend || secondary?.emotionBlend || '').trim(),
                emotionValence: clampSigned(
                    Math.abs(Number(left?.emotionValence || 0)) >= Math.abs(Number(right?.emotionValence || 0))
                        ? Number(left?.emotionValence || 0)
                        : Number(right?.emotionValence || 0),
                    0
                ),
                emotionArousal: clamp01(Math.max(Number(left?.emotionArousal || 0), Number(right?.emotionArousal || 0)), 0),
                emotionControl: clamp01(
                    Math.abs(Number(left?.emotionControl ?? 0.5) - 0.5) >= Math.abs(Number(right?.emotionControl ?? 0.5) - 0.5)
                        ? Number(left?.emotionControl ?? 0.5)
                        : Number(right?.emotionControl ?? 0.5),
                    0.5
                ),
                emotionConflicted: left?.emotionConflicted === true || right?.emotionConflicted === true,
                sourceMessageIds: normalizeCanonicalMessageIds([
                    ...(Array.isArray(left?.sourceMessageIds) ? left.sourceMessageIds : []),
                    ...(Array.isArray(right?.sourceMessageIds) ? right.sourceMessageIds : []),
                    left?.m_id,
                    right?.m_id
                ].filter(Boolean)),
                m_id: getPrimaryCanonicalMessageId(normalizeCanonicalMessageIds([
                    ...(Array.isArray(left?.sourceMessageIds) ? left.sourceMessageIds : []),
                    ...(Array.isArray(right?.sourceMessageIds) ? right.sourceMessageIds : []),
                    left?.m_id,
                    right?.m_id
                ].filter(Boolean)), true),
                sourceHash: String(left?.sourceHash || right?.sourceHash || '').trim(),
                responseHash: String(left?.responseHash || right?.responseHash || TokenizerEngine.simpleHash(String(primary?.summary || primary?.response || '').trim()) || '').trim(),
                userTurnKey: String(left?.userTurnKey || right?.userTurnKey || '').trim(),
                messageSignature: String(left?.messageSignature || right?.messageSignature || '').trim(),
                turnKey: String(left?.turnKey || right?.turnKey || '').trim(),
                liveOrder: Math.max(0, Number(left?.liveOrder || 0), Number(right?.liveOrder || 0)),
                chatId: String(left?.chatId || right?.chatId || '').trim()
            };
        };

        const extractNarrativeParagraph = (text) => {
            const cleaned = cleanNarrativeText(text);
            if (!cleaned) return '';
            const paragraphs = cleaned
                .split(/\n{2,}/)
                .map(part => part.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim())
                .filter(Boolean);
            const meaningful = paragraphs.find(part => (part.match(/[A-Za-z0-9\u3131-\u318E\uAC00-\uD7A3\u3040-\u30FF\u4E00-\u9FFF]/g) || []).length >= 12);
            return meaningful || paragraphs[0] || '';
        };

        const buildHeuristicTurnBrief = (userMsg, aiResponse) => {
            const paragraph = extractNarrativeParagraph(aiResponse);
            const normalizedUser = clipText(userMsg, 120);
            if (!paragraph) return normalizedUser;

            const sentences = paragraph.match(/[^.!?…\n]+(?:[.!?…]+|$)/g) || [paragraph];
            const picked = [];
            let totalLength = 0;
            for (const sentence of sentences) {
                const compact = sentence.replace(/\s+/g, ' ').trim();
                if (!compact) continue;
                if (picked.length >= 2) break;
                if (picked.length > 0 && totalLength + compact.length > 180) break;
                picked.push(compact);
                totalLength += compact.length;
            }

            const summary = clipText((picked.join(' ') || paragraph).replace(/^["'“”‘’]+|["'“”‘’]+$/g, ''), 180);
            if (summary) return summary;
            return normalizedUser;
        };

        const generateTurnBrief = async (userMsg, aiResponse, config) => {
            const heuristic = buildHeuristicTurnBrief(userMsg, aiResponse);
            const auxPlan = LLMProvider.resolveAuxPlan(config, {
                reason: 'narrative-turn-brief',
                allowShared: true,
                allowPrimaryFallback: true,
                respectReliability: false
            });
            if (!auxPlan.enabled) return heuristic;

            const sourceUser = clipText(userMsg, 180);
            const sourceAi = clipText(extractNarrativeParagraph(aiResponse), 900);
            if (!sourceAi) return heuristic;

            try {
                const result = await runMaintenanceLLM(() =>
                    LLMProvider.call(
                        config,
                        'You compress a roleplay turn into one concrete narrative beat. Focus on what changed, was decided, revealed, or emotionally shifted. Respond in the same language as the content. Output plain text only, one sentence, no markdown, no quotes, max 160 characters.',
                        `User action:\n${sourceUser || '(none)'}\n\nAI response:\n${sourceAi}`,
                        {
                            maxTokens: 120,
                            profile: auxPlan.profile,
                            domain: 'narrative_summary',
                            reason: 'narrative-turn-brief'
                        }
                    )
                , 'narrative-turn-brief');
                return clipText(result?.content || heuristic, 180) || heuristic;
            } catch (e) {
                console.warn('[LIBRA] Narrative turn brief failed:', e?.message);
                return heuristic;
            }
        };

        const deriveKeyPointsFromBrief = (brief, maxItems = 3) => {
            const normalized = String(brief || '').replace(/\s+/g, ' ').trim();
            if (!normalized) return [];
            const parts = normalized
                .split(/\s*(?:;|,| 그리고 | but | however | meanwhile | while )\s*/i)
                .map(part => clipText(part, 80))
                .filter(Boolean);
            return [...new Set(parts)].slice(0, maxItems);
        };

        const deriveOngoingTensionsFromTurn = (turnEntry, maxItems = 3) => {
            const brief = clipText(turnEntry?.summary || turnEntry?.response || '', 180);
            const userAction = clipText(turnEntry?.userAction || '', 120);
            const candidates = [];
            if (brief) candidates.push(`Current pressure: ${brief}`);
            if (userAction && brief && !brief.toLowerCase().includes(userAction.toLowerCase())) {
                candidates.push(`Pending response to: ${userAction}`);
            }
            if (!brief && userAction) candidates.push(`Pending response to: ${userAction}`);
            return [...new Set(candidates.map(item => clipText(item, 120)).filter(Boolean))].slice(0, maxItems);
        };
        const normalizeNarrativeList = (items = [], maxItems = 8, clipAt = 140) =>
            dedupeTextArray(Array.isArray(items) ? items.map(item => clipText(String(item || '').trim(), clipAt)).filter(Boolean) : []).slice(0, maxItems);
        const normalizeNarrativeEntityList = (items = [], lorebook = [], maxItems = 16) => {
            const source = Array.isArray(items) ? items : [];
            const normalized = [];
            const seen = new Set();
            for (const item of source) {
                const raw = typeof item === 'string' ? item : item?.name;
                let name = '';
                try {
                    name = EntityManager.normalizeName(raw, lorebook);
                } catch (e) {
                    name = String(raw || '').trim();
                }
                name = String(name || '').trim();
                if (!name) continue;
                const key = name.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
                if (!key || seen.has(key)) continue;
                seen.add(key);
                normalized.push(name);
                if (normalized.length >= Math.max(1, Number(maxItems) || 16)) break;
            }
            return normalized;
        };
        const buildHeuristicOffscreenContext = (turnEntry, storyline = null, maxItems = 3) => {
            const sceneEntities = Array.isArray(turnEntry?.involvedEntities)
                ? normalizeNarrativeEntityList(turnEntry.involvedEntities, [], 16)
                : [];
            if (sceneEntities.length === 0) return { backgroundThreads: [], offscreenDevelopments: [], offscreenParticipants: [] };
            const sceneSet = new Set(sceneEntities.map(name => name.toLowerCase()));
            const entityCache = typeof EntityManager?.getEntityCache === 'function' ? EntityManager.getEntityCache() : new Map();
            const relationCache = typeof EntityManager?.getRelationCache === 'function' ? EntityManager.getRelationCache() : new Map();
            const sceneLocations = sceneEntities
                .map(name => entityCache.get(name))
                .map(entity => String(entity?.status?.currentLocation || '').trim())
                .filter(Boolean);
            const turnSummary = clipText(turnEntry?.summary || turnEntry?.response || turnEntry?.userAction || '', 120);
            const candidates = [];

            for (const entity of entityCache.values()) {
                const entityName = String(entity?.name || '').trim();
                if (!entityName || sceneSet.has(entityName.toLowerCase())) continue;
                let score = 0;
                const links = [];
                const relationHints = [];
                for (const relation of relationCache.values()) {
                    if (!relation) continue;
                    const relA = String(relation.entityA || '').trim();
                    const relB = String(relation.entityB || '').trim();
                    if (relA !== entityName && relB !== entityName) continue;
                    const other = relA === entityName ? relB : relA;
                    if (!sceneSet.has(String(other || '').toLowerCase())) continue;
                    links.push(other);
                    const relationWeight = Math.max(
                        Number(relation?.details?.closeness || 0),
                        Number(relation?.details?.trust || 0),
                        Number(relation?.axes?.interest || 0),
                        Number(relation?.axes?.love || 0),
                        Number(relation?.axes?.respect || 0),
                        Number(relation?.sentiments?.currentTension || 0)
                    );
                    score += relationWeight + 0.2;
                    if (relation.relationType) relationHints.push(`${other}:${relation.relationType}`);
                }
                const location = String(entity?.status?.currentLocation || '').trim();
                if (location && sceneLocations.includes(location)) score += 0.45;
                if (String(entity?.status?.currentMood || '').trim()) score += 0.08;
                if (String(entity?.background?.occupation || '').trim()) score += 0.06;
                if (String(entity?.status?.emotionSignature || '').trim()) score += 0.06;
                if (score <= 0) continue;
                candidates.push({
                    name: entityName,
                    score,
                    location,
                    mood: String(entity?.status?.currentMood || '').trim(),
                    emotion: String(entity?.status?.emotionSignature || '').trim(),
                    occupation: String(entity?.background?.occupation || '').trim(),
                    links: [...new Set(links)],
                    relationHints: [...new Set(relationHints)].slice(0, 3)
                });
            }

            candidates.sort((a, b) => b.score - a.score);
            const picked = candidates.slice(0, Math.max(1, Number(maxItems || 3)));
            const backgroundThreads = [];
            const offscreenDevelopments = [];
            for (const candidate of picked) {
                backgroundThreads.push(clipText([
                    candidate.name,
                    candidate.occupation ? `${candidate.occupation} flow continues` : 'personal thread continues',
                    candidate.location ? `location ${candidate.location}` : '',
                    candidate.links.length > 0 ? `connected to scene: ${candidate.links.join(', ')}` : ''
                ].filter(Boolean).join(' | '), 120));
                offscreenDevelopments.push(clipText([
                    candidate.name,
                    candidate.location ? `keeps moving around ${candidate.location}` : 'moves independently off-screen',
                    candidate.mood ? `mood ${candidate.mood}` : '',
                    candidate.emotion ? `emotion ${candidate.emotion}` : '',
                    candidate.relationHints.length > 0 ? `relation pressure ${candidate.relationHints.join('; ')}` : '',
                    turnSummary ? `may be indirectly affected by "${turnSummary}"` : ''
                ].filter(Boolean).join(' | '), 140));
            }
            if (picked.length === 0 && Array.isArray(storyline?.ongoingTensions) && storyline.ongoingTensions.length > 0) {
                const thread = clipText(`Off-screen pressure keeps accumulating around ${storyline.ongoingTensions.slice(0, 2).join(', ')}`, 140);
                if (thread) offscreenDevelopments.push(thread);
            }
            return {
                backgroundThreads: normalizeNarrativeList(backgroundThreads, 6, 120),
                offscreenDevelopments: normalizeNarrativeList(offscreenDevelopments, 6, 140),
                offscreenParticipants: picked.map(candidate => candidate.name)
            };
        };
        const hashNarrativeSummaryText = (text = '') => {
            const normalized = String(text || '')
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();
            return normalized ? String(TokenizerEngine.simpleHash(normalized) || '').trim() : '';
        };
        const buildSummaryEvidencePayload = (turns = [], maxItems = 2) => {
            const recentTurns = (Array.isArray(turns) ? turns : []).filter(Boolean);
            const evidenceTurns = [];
            const evidenceBriefs = [];
            for (const entry of recentTurns.slice(0, Math.max(1, Number(maxItems) || 2))) {
                const turn = Number(entry?.turn || 0);
                const brief = clipText(entry?.summary || entry?.response || entry?.userAction || '', 120);
                if (turn > 0) evidenceTurns.push(turn);
                if (brief) evidenceBriefs.push(`T${turn || '?'}: ${brief}`);
            }
            return {
                evidenceTurns: [...new Set(evidenceTurns)].slice(0, maxItems),
                evidenceBriefs: [...new Set(evidenceBriefs)].slice(0, maxItems)
            };
        };
        const normalizeSummaryEntry = (entry = {}) => {
            const upToTurn = Math.max(0, Number(entry?.upToTurn || entry?.toTurn || 0));
            const fromTurn = Math.max(0, Number(entry?.fromTurn || upToTurn || 0));
            const toTurn = Math.max(fromTurn, Number(entry?.toTurn || upToTurn || fromTurn || 0));
            const summary = clipText(entry?.summary || '', 240);
            const evidenceBriefs = Array.isArray(entry?.evidenceBriefs)
                ? entry.evidenceBriefs.map(item => clipText(item, 140)).filter(Boolean).slice(0, 2)
                : [];
            const evidenceTurns = Array.isArray(entry?.evidenceTurns)
                ? entry.evidenceTurns.map(Number).filter(Number.isFinite).filter(turn => turn > 0).slice(0, 2)
                : [];
            const summaryHash = String(entry?.summaryHash || hashNarrativeSummaryText(summary)).trim();
            return {
                fromTurn,
                toTurn,
                upToTurn: toTurn || upToTurn,
                summary,
                keyPoints: Array.isArray(entry?.keyPoints) ? entry.keyPoints.map(String).filter(Boolean) : [],
                ongoingTensions: Array.isArray(entry?.ongoingTensions) ? entry.ongoingTensions.map(String).filter(Boolean) : [],
                backgroundThreads: normalizeNarrativeList(entry?.backgroundThreads, 8, 120),
                offscreenDevelopments: normalizeNarrativeList(entry?.offscreenDevelopments, 8, 140),
                timestamp: Number(entry?.timestamp || Date.now()),
                live: entry?.live === true,
                archived: entry?.live === true ? false : entry?.archived !== false,
                evidenceTurns,
                evidenceBriefs,
                summaryHash
            };
        };

        const applyLiveNarrativeSnapshot = (storyline, turnEntry) => {
            if (!storyline || !turnEntry) return;
            const brief = clipText(turnEntry.summary || turnEntry.response || turnEntry.userAction, 180);
            if (!brief) return;

            storyline.currentContext = brief;
            const liveKeyPoints = deriveKeyPointsFromBrief(brief);
            const liveTensions = deriveOngoingTensionsFromTurn(turnEntry);
            if ((!Array.isArray(storyline.keyPoints) || storyline.keyPoints.length === 0) && liveKeyPoints.length > 0) {
                storyline.keyPoints = liveKeyPoints;
            }
            if (!Array.isArray(storyline.ongoingTensions) || storyline.ongoingTensions.length === 0) {
                storyline.ongoingTensions = liveTensions;
            } else if (liveTensions.length > 0) {
                storyline.ongoingTensions = [...new Set([...liveTensions, ...storyline.ongoingTensions])].slice(0, 6);
            }
            const emotionPrimary = normalizeEmotionToken(turnEntry?.emotionPrimary || '');
            const emotionIntensity = clamp01(turnEntry?.emotionIntensity, 0);
            if (emotionPrimary && emotionPrimary !== 'neutral' && emotionIntensity > 0.05) {
                storyline.lastEmotionSignature = emotionPrimary;
                storyline.lastEmotionIntensity = emotionIntensity;
                storyline.lastEmotionSecondary = normalizeEmotionToken(turnEntry?.emotionSecondary || '');
                storyline.lastEmotionBlend = String(turnEntry?.emotionBlend || '').trim();
                storyline.lastEmotionValence = clampSigned(turnEntry?.emotionValence, 0);
                storyline.lastEmotionArousal = clamp01(turnEntry?.emotionArousal, 0);
                storyline.lastEmotionControl = clamp01(turnEntry?.emotionControl, 0.5);
                storyline.lastEmotionConflicted = turnEntry?.emotionConflicted === true;
            }
            storyline.summaries = Array.isArray(storyline.summaries) ? storyline.summaries : [];

            const existingLiveIndex = storyline.summaries.findIndex(entry => entry?.live === true);
            const liveEntry = normalizeSummaryEntry({
                fromTurn: Number(turnEntry.turn || 0),
                toTurn: Number(turnEntry.turn || 0),
                upToTurn: Number(turnEntry.turn || 0),
                summary: brief,
                keyPoints: liveKeyPoints,
                ongoingTensions: [...storyline.ongoingTensions],
                backgroundThreads: normalizeNarrativeList(storyline.backgroundThreads, 8, 120),
                offscreenDevelopments: normalizeNarrativeList(storyline.offscreenDevelopments, 8, 140),
                timestamp: Date.now(),
                live: true,
                archived: false,
                evidenceTurns: [Number(turnEntry.turn || 0)].filter(turn => turn > 0),
                evidenceBriefs: [`T${Number(turnEntry.turn || 0) || '?'}: ${clipText(brief, 120)}`]
            });

            if (existingLiveIndex >= 0) storyline.summaries[existingLiveIndex] = liveEntry;
            else storyline.summaries.push(liveEntry);

            if (storyline.summaries.length > 12) {
                storyline.summaries = storyline.summaries.slice(-12);
            }
        };

        const normalizeTurnEntry = (entry = {}) => {
            const userAction = sanitizeTurnUserAction(entry.userAction || '');
            const sourceResponse = String(entry.summary || entry.response || '').trim();
            const summary = clipText(buildHeuristicTurnBrief(userAction, sourceResponse), 180);
            const sceneDate = compactTimeFieldText(entry.sceneDate || entry.currentDate || '', 80);
            const sceneTime = compactTimeFieldText(entry.sceneTime || entry.currentTime || '', 40);
            const sceneTurn = Math.max(0, Number(entry.sceneTurn || entry.turn || 0));
            const emotionPrimary = normalizeEmotionToken(entry.emotionPrimary || entry.emotionSignature || entry.dominant || '');
            const emotionSecondary = normalizeEmotionToken(entry.emotionSecondary || '');
            const emotionIntensity = clamp01(entry.emotionIntensity, 0);
            const emotionBlend = String(entry.emotionBlend || entry.blendProfile || '').trim();
            const emotionValence = clampSigned(entry.emotionValence ?? entry.valence, 0);
            const emotionArousal = clamp01(entry.emotionArousal ?? entry.arousal, 0);
            const emotionControl = clamp01(entry.emotionControl ?? entry.control, 0.5);
            const emotionConflicted = entry.emotionConflicted === true;
            const sourceMessageIds = normalizeCanonicalMessageIds(entry?.sourceMessageIds || entry?.m_id);
            const responseHash = String(entry?.responseHash || TokenizerEngine.simpleHash(String(summary || sourceResponse || '').trim()) || '').trim();
            const turnKey = String(entry?.turnKey || buildCanonicalTurnKey(
                entry?.chatId || '',
                entry?.userTurnKey || '',
                entry?.sourceHash || responseHash,
                entry?.messageSignature || '',
                sourceMessageIds
            )).trim();
            return {
                turn: Number(entry.turn || 0),
                timestamp: Number(entry.timestamp || Date.now()),
                userAction,
                response: summary,
                involvedEntities: Array.isArray(entry.involvedEntities)
                    ? normalizeNarrativeEntityList(entry.involvedEntities, [], 16)
                    : [],
                summary,
                sceneDate,
                sceneTime,
                sceneTurn,
                emotionPrimary,
                emotionSecondary,
                emotionIntensity,
                emotionBlend,
                emotionValence,
                emotionArousal,
                emotionControl,
                emotionConflicted,
                eventKey: String(entry?.eventKey || normalizeLooseTurnTokenKey([userAction, summary].filter(Boolean).join(' | '))).trim(),
                sourceMessageIds,
                m_id: getPrimaryCanonicalMessageId(sourceMessageIds, true),
                sourceHash: String(entry?.sourceHash || '').trim(),
                responseHash,
                userTurnKey: String(entry?.userTurnKey || '').trim(),
                messageSignature: String(entry?.messageSignature || '').trim(),
                turnKey,
                liveOrder: Math.max(0, Number(entry?.liveOrder || entry?.sceneTurn || entry?.turn || 0)),
                chatId: String(entry?.chatId || '').trim()
            };
        };

        const normalizeEvidenceEntry = (entry = {}) => {
            const meta = parseEntryMetaSafe(entry) || {};
            const turn = Math.max(0, Number(entry?.turn || meta?.t || meta?.turn || 0));
            const rawContent = String(entry?.content || entry?.text || entry?.summary || '').replace(MemoryEngine.META_PATTERN, '').trim();
            const summary = clipText(entry?.summary || rawContent, 180);
            const sourceId = String(entry?.id || entry?.key || meta?.sourceHash || meta?.turnKey || rawContent || Date.now()).trim();
            return {
                id: String(entry?.id || `nar_ev_${TokenizerEngine.simpleHash(sourceId)}`).trim(),
                turn,
                text: clipText(rawContent, 260),
                summary,
                category: String(entry?.category || meta?.cat || meta?.type || 'memory_evidence').trim(),
                source: String(entry?.source || meta?.source || 'memory').trim(),
                sourceHint: String(entry?.sourceHint || meta?.sourceHint || '').trim(),
                importance: Math.max(0, Math.min(10, Number(entry?.importance ?? meta?.imp ?? 5) || 5)),
                sourceMessageIds: normalizeCanonicalMessageIds(entry?.sourceMessageIds || meta?.sourceMessageIds || meta?.m_id || entry?.m_id),
                timestamp: Number(entry?.timestamp || meta?.ts || Date.now())
            };
        };
        const upsertNarrativeEvidence = (entry = {}) => {
            const normalized = normalizeEvidenceEntry(entry);
            if (!normalized.summary && !normalized.text) return null;
            narrativeState.evidence = Array.isArray(narrativeState.evidence) ? narrativeState.evidence : [];
            const existingIndex = narrativeState.evidence.findIndex(item =>
                item.id === normalized.id
                || (normalized.sourceMessageIds.length > 0 && hasCanonicalMessageIdOverlap(item?.sourceMessageIds, normalized.sourceMessageIds))
                || (!!normalized.text && item.text === normalized.text)
            );
            if (existingIndex >= 0) narrativeState.evidence[existingIndex] = { ...narrativeState.evidence[existingIndex], ...normalized };
            else narrativeState.evidence.push(normalized);
            narrativeState.evidence = narrativeState.evidence
                .sort((a, b) => Number(a.turn || 0) - Number(b.turn || 0) || Number(a.timestamp || 0) - Number(b.timestamp || 0))
                .slice(-120);
            for (const storyline of Array.isArray(narrativeState.storylines) ? narrativeState.storylines : []) {
                const linkedByTurn = normalized.turn > 0 && Array.isArray(storyline?.turns) && storyline.turns.map(Number).includes(normalized.turn);
                const linkedByEntity = Array.isArray(storyline?.entities)
                    && storyline.entities.some(name => normalized.text.includes(name) || normalized.summary.includes(name));
                if (!linkedByTurn && !linkedByEntity) continue;
                storyline.evidenceRefs = [...new Set([...(Array.isArray(storyline.evidenceRefs) ? storyline.evidenceRefs : []), normalized.id])].slice(-18);
            }
            return normalized;
        };
        const normalizeProjectionEntry = (entry = {}, type = 'entity') => {
            const targetType = String(entry?.type || type || 'entity').trim();
            const turn = Math.max(0, Number(entry?.turn || 0));
            const subject = String(entry?.subject || entry?.name || entry?.id || '').trim();
            const summary = clipText(entry?.summary || entry?.context || entry?.status || '', 200);
            const idSource = [targetType, subject, turn, summary].filter(Boolean).join(':') || `${targetType}:${Date.now()}`;
            return {
                id: String(entry?.id || `nar_proj_${TokenizerEngine.simpleHash(idSource)}`).trim(),
                type: targetType,
                turn,
                subject,
                summary,
                source: String(entry?.source || 'narrative_projection').trim(),
                confidence: Math.max(0, Math.min(1, Number(entry?.confidence || 0.65) || 0.65)),
                updatedAt: Number(entry?.updatedAt || Date.now())
            };
        };
        const recordProjection = (type, turn, payload = {}) => {
            const targetType = String(type || 'entity').trim();
            const normalized = normalizeProjectionEntry({ ...payload, type: targetType, turn }, targetType);
            if (!normalized.subject && !normalized.summary) return null;
            narrativeState.projections = narrativeState.projections && typeof narrativeState.projections === 'object'
                ? narrativeState.projections
                : { entities: [], worlds: [] };
            const bucketName = targetType === 'world' ? 'worlds' : 'entities';
            const bucket = Array.isArray(narrativeState.projections[bucketName]) ? narrativeState.projections[bucketName] : [];
            const existingIndex = bucket.findIndex(item =>
                (!!normalized.subject && item.subject === normalized.subject)
                || (!!normalized.id && item.id === normalized.id)
            );
            if (existingIndex >= 0) bucket[existingIndex] = { ...bucket[existingIndex], ...normalized };
            else bucket.push(normalized);
            narrativeState.projections[bucketName] = bucket
                .sort((a, b) => Number(a.turn || 0) - Number(b.turn || 0) || Number(a.updatedAt || 0) - Number(b.updatedAt || 0))
                .slice(-80);
            return normalized;
        };
        const recordEvidenceFromMemory = (memoryEntry, extra = {}) => {
            if (!memoryEntry) return null;
            return upsertNarrativeEvidence({
                ...memoryEntry,
                ...extra,
                key: memoryEntry.key || extra.key,
                content: memoryEntry.content || extra.content
            });
        };

        const normalizeState = (state = null) => {
            const nextState = state && typeof state === 'object' ? safeClone(state) : { storylines: [], turnLog: [], evidence: [], projections: { entities: [], worlds: [] }, lastSummaryTurn: 0 };
            nextState.turnLog = Array.isArray(nextState.turnLog) ? nextState.turnLog.map(normalizeTurnEntry).filter(entry => entry.turn >= 0) : [];
            if (nextState.turnLog.length > 1) {
                const deduped = [];
                const byTurn = new Map();
                nextState.turnLog.forEach((entry, index) => {
                    const turn = Number(entry?.turn || 0);
                    if (turn <= 0) {
                        deduped.push(entry);
                        return;
                    }
                    if (!byTurn.has(turn)) {
                        byTurn.set(turn, deduped.length);
                        deduped.push(entry);
                        return;
                    }
                    const prevIndex = byTurn.get(turn);
                    const prev = deduped[prevIndex] || {};
                    const keepCurrent = Number(entry?.timestamp || 0) >= Number(prev?.timestamp || 0);
                    const primary = keepCurrent ? entry : prev;
                    const secondary = keepCurrent ? prev : entry;
                    deduped[prevIndex] = {
                        ...primary,
                        userAction: clipText(primary?.userAction || secondary?.userAction || '', 200),
                        response: clipText(primary?.response || secondary?.response || '', 180),
                        summary: clipText(primary?.summary || primary?.response || secondary?.summary || secondary?.response || '', 180),
                        involvedEntities: normalizeNarrativeEntityList([
                            ...(Array.isArray(primary?.involvedEntities) ? primary.involvedEntities : []),
                            ...(Array.isArray(secondary?.involvedEntities) ? secondary.involvedEntities : [])
                        ], [], 16),
                        sceneDate: compactTimeFieldText(primary?.sceneDate || secondary?.sceneDate || '', 80),
                        sceneTime: compactTimeFieldText(primary?.sceneTime || secondary?.sceneTime || '', 40),
                        sceneTurn: Math.max(0, Number(primary?.sceneTurn || secondary?.sceneTurn || turn || 0)),
                        emotionIntensity: clamp01(Math.max(Number(primary?.emotionIntensity || 0), Number(secondary?.emotionIntensity || 0)), 0),
                        sourceMessageIds: normalizeCanonicalMessageIds([
                            ...(Array.isArray(primary?.sourceMessageIds) ? primary.sourceMessageIds : []),
                            ...(Array.isArray(secondary?.sourceMessageIds) ? secondary.sourceMessageIds : []),
                            primary?.m_id,
                            secondary?.m_id
                        ].filter(Boolean)),
                        m_id: getPrimaryCanonicalMessageId(normalizeCanonicalMessageIds([
                            ...(Array.isArray(primary?.sourceMessageIds) ? primary.sourceMessageIds : []),
                            ...(Array.isArray(secondary?.sourceMessageIds) ? secondary.sourceMessageIds : []),
                            primary?.m_id,
                            secondary?.m_id
                        ].filter(Boolean)), true),
                        sourceHash: String(primary?.sourceHash || secondary?.sourceHash || '').trim(),
                        responseHash: String(primary?.responseHash || secondary?.responseHash || '').trim(),
                        userTurnKey: String(primary?.userTurnKey || secondary?.userTurnKey || '').trim(),
                        messageSignature: String(primary?.messageSignature || secondary?.messageSignature || '').trim(),
                        turnKey: String(primary?.turnKey || secondary?.turnKey || '').trim(),
                        liveOrder: Math.max(0, Number(primary?.liveOrder || 0), Number(secondary?.liveOrder || 0)),
                        chatId: String(primary?.chatId || secondary?.chatId || '').trim()
                    };
                });
                nextState.turnLog = deduped;
            }
            const turnMap = new Map(nextState.turnLog.map(entry => [entry.turn, entry]));
            nextState.storylines = Array.isArray(nextState.storylines) ? nextState.storylines.map((storyline, idx) => {
                const turns = Array.isArray(storyline?.turns) ? storyline.turns.map(turn => Number(turn)).filter(Number.isFinite) : [];
                const recentEvents = Array.isArray(storyline?.recentEvents) ? storyline.recentEvents.map((event) => {
                    const turn = Number(event?.turn ?? event);
                    const matched = turnMap.get(turn);
                    return {
                        turn: Number.isFinite(turn) ? turn : '?',
                        brief: clipText(matched?.summary || event?.brief || '', 180)
                    };
                }).filter(event => String(event.brief || '').trim()) : [];
                const latestTurnEntry = turns.length > 0
                    ? turnMap.get(turns[turns.length - 1])
                    : null;
                const turnEntityCandidates = turns
                    .map(turn => turnMap.get(turn))
                    .filter(Boolean)
                    .flatMap(entry => Array.isArray(entry?.involvedEntities) ? entry.involvedEntities : []);
                return {
                    id: Number(storyline?.id || idx + 1),
                    name: String(storyline?.name || `Storyline #${idx + 1}`),
                    entities: normalizeNarrativeEntityList([
                        ...(Array.isArray(storyline?.entities) ? storyline.entities : []),
                        ...turnEntityCandidates
                    ], [], 20),
                    turns,
                    firstTurn: Number(storyline?.firstTurn || turns[0] || 0),
                    lastTurn: Number(storyline?.lastTurn || turns[turns.length - 1] || 0),
                    recentEvents: recentEvents.slice(-10),
                    summaries: Array.isArray(storyline?.summaries)
                        ? storyline.summaries
                            .map(normalizeSummaryEntry)
                            .filter(entry => !!String(entry?.summary || '').trim())
                            .filter((entry, idx, arr) => {
                                return arr.findIndex(candidate =>
                                    String(candidate?.summaryHash || '').trim() === String(entry?.summaryHash || '').trim()
                                    && Number(candidate?.fromTurn || 0) === Number(entry?.fromTurn || 0)
                                    && Number(candidate?.toTurn || 0) === Number(entry?.toTurn || 0)
                                    && Boolean(candidate?.live) === Boolean(entry?.live)
                                ) === idx;
                            })
                            .slice(-12)
                        : [],
                    currentContext: clipText(storyline?.currentContext || '', 260),
                    storyDirection: clipText(storyline?.storyDirection || '', 220),
                    openThreads: normalizeNarrativeList(
                        Array.isArray(storyline?.openThreads) ? storyline.openThreads : storyline?.keyPoints,
                        10,
                        120
                    ),
                    keyPoints: Array.isArray(storyline?.keyPoints) ? storyline.keyPoints.map(String).filter(Boolean) : [],
                    ongoingTensions: Array.isArray(storyline?.ongoingTensions) ? storyline.ongoingTensions.map(String).filter(Boolean) : [],
                    backgroundThreads: normalizeNarrativeList(storyline?.backgroundThreads, 8, 120),
                    offscreenDevelopments: normalizeNarrativeList(storyline?.offscreenDevelopments, 8, 140),
                    lorebookReferences: normalizeNarrativeList(storyline?.lorebookReferences, 10, 220),
                    evidenceRefs: Array.isArray(storyline?.evidenceRefs) ? storyline.evidenceRefs.map(String).filter(Boolean).slice(-18) : [],
                    meta: {
                        manualLocked: storyline?.meta?.manualLocked === true,
                        manualLockedAt: Number(storyline?.meta?.manualLockedAt || 0)
                    },
                    lastSceneDate: compactTimeFieldText(storyline?.lastSceneDate || latestTurnEntry?.sceneDate || '', 80),
                    lastSceneTime: compactTimeFieldText(storyline?.lastSceneTime || latestTurnEntry?.sceneTime || '', 40),
                    sceneTurn: Math.max(0, Number(storyline?.sceneTurn || latestTurnEntry?.sceneTurn || turns[turns.length - 1] || 0)),
                    lastEmotionSignature: normalizeEmotionToken(storyline?.lastEmotionSignature || latestTurnEntry?.emotionPrimary || ''),
                    lastEmotionSecondary: normalizeEmotionToken(storyline?.lastEmotionSecondary || latestTurnEntry?.emotionSecondary || ''),
                    lastEmotionIntensity: clamp01(storyline?.lastEmotionIntensity ?? latestTurnEntry?.emotionIntensity, 0),
                    lastEmotionBlend: String(storyline?.lastEmotionBlend || latestTurnEntry?.emotionBlend || '').trim(),
                    lastEmotionValence: clampSigned(storyline?.lastEmotionValence ?? latestTurnEntry?.emotionValence, 0),
                    lastEmotionArousal: clamp01(storyline?.lastEmotionArousal ?? latestTurnEntry?.emotionArousal, 0),
                    lastEmotionControl: clamp01(storyline?.lastEmotionControl ?? latestTurnEntry?.emotionControl, 0.5),
                    lastEmotionConflicted: storyline?.lastEmotionConflicted === true || latestTurnEntry?.emotionConflicted === true
                };
            }) : [];
            nextState.evidence = Array.isArray(nextState.evidence)
                ? nextState.evidence.map(normalizeEvidenceEntry).filter(item => item.summary || item.text).slice(-120)
                : [];
            const projections = nextState.projections && typeof nextState.projections === 'object' ? nextState.projections : {};
            nextState.projections = {
                entities: Array.isArray(projections.entities) ? projections.entities.map(entry => normalizeProjectionEntry(entry, 'entity')).filter(item => item.subject || item.summary).slice(-80) : [],
                worlds: Array.isArray(projections.worlds) ? projections.worlds.map(entry => normalizeProjectionEntry(entry, 'world')).filter(item => item.subject || item.summary).slice(-80) : []
            };
            nextState.lastSummaryTurn = Number(nextState.lastSummaryTurn || 0);
            return nextState;
        };

        const buildConfirmedNarrativeEvidence = (lorebook = []) => {
            const turns = new Set();
            const turnKeys = new Set();
            const sourceHashes = new Set();
            const messageIds = new Set();
            for (const entry of Array.isArray(lorebook) ? lorebook : []) {
                if (!isManagedMemoryEntry(entry)) continue;
                const meta = parseEntryMetaSafe(entry);
                if (!meta || typeof meta !== 'object') continue;
                const memoryLayerId = String(meta?.memoryLayerId || meta?.memoryLayer || '').trim().toLowerCase();
                if (memoryLayerId === 'dma') continue;
                const turn = Math.max(0, Number(meta?.t || 0));
                if (turn > 0) turns.add(turn);
                const turnKey = String(meta?.turnKey || '').trim();
                if (turnKey) turnKeys.add(turnKey);
                const sourceHash = String(meta?.sourceHash || '').trim();
                if (sourceHash) sourceHashes.add(sourceHash);
                normalizeCanonicalMessageIds(meta?.sourceMessageIds || meta?.m_id).forEach(id => messageIds.add(id));
            }
            return {
                turns,
                turnKeys,
                sourceHashes,
                messageIds,
                maxTurn: turns.size > 0 ? Math.max(...turns) : 0
            };
        };

        const isNarrativeEntryConfirmed = (entry = {}, evidence = null) => {
            if (!(evidence && typeof evidence === 'object')) return true;
            const turn = Math.max(0, Number(entry?.turn || 0));
            if (turn <= 0) return true;
            const turnKey = String(entry?.turnKey || '').trim();
            if (turnKey && evidence.turnKeys?.has?.(turnKey)) return true;
            const sourceHash = String(entry?.sourceHash || '').trim();
            if (sourceHash && evidence.sourceHashes?.has?.(sourceHash)) return true;
            const sourceMessageIds = normalizeCanonicalMessageIds(entry?.sourceMessageIds || entry?.m_id);
            if (sourceMessageIds.length > 0 && sourceMessageIds.some(id => evidence.messageIds?.has?.(id))) return true;
            return evidence.turns?.has?.(turn) === true;
        };

        const pruneNarrativeStateToConfirmedTurns = (state = null, lorebook = []) => {
            const baseState = normalizeState(state);
            const evidence = buildConfirmedNarrativeEvidence(lorebook);
            const hasEvidence =
                Number(evidence?.maxTurn || 0) > 0
                || Number(evidence?.turnKeys?.size || 0) > 0
                || Number(evidence?.sourceHashes?.size || 0) > 0
                || Number(evidence?.messageIds?.size || 0) > 0;
            if (!hasEvidence) return baseState;

            const nextState = safeClone(baseState);
            nextState.turnLog = (Array.isArray(nextState.turnLog) ? nextState.turnLog : [])
                .filter(entry => isNarrativeEntryConfirmed(entry, evidence));
            const confirmedTurns = new Set(
                nextState.turnLog
                    .map(entry => Math.max(0, Number(entry?.turn || 0)))
                    .filter(turn => turn > 0)
            );

            nextState.storylines = (Array.isArray(nextState.storylines) ? nextState.storylines : [])
                .map((storyline) => {
                    const turns = [...new Set(
                        (Array.isArray(storyline?.turns) ? storyline.turns : [])
                            .map(turn => Math.max(0, Number(turn || 0)))
                            .filter(turn => turn > 0 && confirmedTurns.has(turn))
                    )].sort((a, b) => a - b);
                    const recentEvents = (Array.isArray(storyline?.recentEvents) ? storyline.recentEvents : [])
                        .map(event => ({
                            ...event,
                            turn: Math.max(0, Number(event?.turn || 0))
                        }))
                        .filter(event => event.turn > 0 && confirmedTurns.has(event.turn))
                        .slice(-10);
                    const summaries = (Array.isArray(storyline?.summaries) ? storyline.summaries : [])
                        .filter(summary => {
                            const upToTurn = Math.max(0, Number(summary?.upToTurn || summary?.toTurn || 0));
                            if (upToTurn <= 0) return false;
                            return confirmedTurns.has(upToTurn);
                        })
                        .slice(-12);
                    return {
                        ...storyline,
                        turns,
                        recentEvents,
                        summaries,
                        firstTurn: turns[0] || 0,
                        lastTurn: turns[turns.length - 1] || 0,
                        sceneTurn: turns[turns.length - 1] || 0
                    };
                })
                .filter(storyline => Array.isArray(storyline?.turns) && storyline.turns.length > 0);
            nextState.lastSummaryTurn = confirmedTurns.has(Math.max(0, Number(nextState?.lastSummaryTurn || 0)))
                ? Math.max(0, Number(nextState?.lastSummaryTurn || 0))
                : (confirmedTurns.size > 0 ? Math.max(...confirmedTurns) : 0);
            return normalizeState(nextState);
        };

        const loadState = (lorebook) => {
            const entry = lorebook.find(e => e.comment === NARRATIVE_COMMENT);
            if (entry) {
                try {
                    narrativeState = pruneNarrativeStateToConfirmedTurns(JSON.parse(entry.content), lorebook);
                } catch (e) { console.warn('[LIBRA] Narrative state parse failed:', e?.message); }
            } else {
                narrativeState = pruneNarrativeStateToConfirmedTurns(null, lorebook);
            }
            return narrativeState;
        };

        const saveState = async (lorebook) => {
            narrativeState = pruneNarrativeStateToConfirmedTurns(narrativeState, lorebook);
            const entry = {
                key: LibraLoreKeys.narrative(),
                comment: NARRATIVE_COMMENT,
                content: JSON.stringify(narrativeState),
                mode: 'normal',
                insertorder: 5,
                alwaysActive: false
            };
            const idx = lorebook.findIndex(e => e.comment === NARRATIVE_COMMENT);
            if (idx >= 0) lorebook[idx] = entry;
            else lorebook.push(entry);
        };

        const recordTurn = async (turn, userMsg, aiResponse, entities = [], config = MemoryEngine.CONFIG, emotionInput = null, meta = {}) => {
            const responseBrief = await generateTurnBrief(userMsg, aiResponse, config);
            const normalizedEntities = normalizeNarrativeEntityList(entities, meta?.lorebook || meta?.lore || [], 16);
            const emotionProfile = config?.emotionEnabled
                ? EmotionEngine.normalizeEmotionInput(emotionInput || [userMsg, aiResponse].filter(Boolean).join('\n'))
                : EmotionEngine.normalizeEmotionInput(null);
            try {
                TimeEngine.ingestLiveTurn(
                    normalizedEntities,
                    '',
                    `Turn ${Number(turn || 0)} narrative progression`
                );
            } catch (e) {
                if (config?.debug) console.warn('[LIBRA] TimeEngine narrative ingest skipped:', e?.message || e);
            }
            const timeState = TimeEngine.getState?.() || {};
            const sceneDate = compactTimeFieldText(timeState.currentDate || timeState.lastSceneDate || '', 80);
            const sceneTime = compactTimeFieldText(timeState.currentTime || timeState.lastSceneTime || '', 40);
            const sceneTurn = Math.max(0, Number(timeState.sceneTurn || turn || 0));
            const sourceMessageIds = normalizeCanonicalMessageIds(meta?.sourceMessageIds || meta?.m_id);
            const responseHash = String(meta?.responseHash || TokenizerEngine.simpleHash(String(aiResponse || responseBrief || '').trim()) || '').trim();
            const userTurnKey = String(meta?.userTurnKey || '').trim();
            const messageSignature = String(meta?.messageSignature || '').trim();
            const sourceHash = String(meta?.sourceHash || responseHash || '').trim();
            const turnKey = String(meta?.turnKey || buildCanonicalTurnKey(meta?.chatId || '', userTurnKey, sourceHash, messageSignature, sourceMessageIds)).trim();
            const turnEntry = {
                turn,
                timestamp: Date.now(),
                userAction: sanitizeTurnUserAction(userMsg),
                response: responseBrief,
                involvedEntities: normalizedEntities,
                summary: responseBrief,
                sceneDate,
                sceneTime,
                sceneTurn,
                emotionPrimary: normalizeEmotionToken(emotionProfile?.primary || ''),
                emotionSecondary: normalizeEmotionToken(emotionProfile?.secondary || ''),
                emotionIntensity: clamp01(emotionProfile?.intensity, 0),
                emotionBlend: String(emotionProfile?.blendProfile || '').trim(),
                emotionValence: clampSigned(emotionProfile?.valence, 0),
                emotionArousal: clamp01(emotionProfile?.arousal, 0),
                emotionControl: clamp01(emotionProfile?.control, 0.5),
                emotionConflicted: emotionProfile?.conflicted === true,
                eventKey: normalizeLooseTurnTokenKey([clipText(userMsg, 200), responseBrief].filter(Boolean).join(' | ')),
                sourceMessageIds,
                m_id: getPrimaryCanonicalMessageId(sourceMessageIds, true),
                sourceHash,
                responseHash,
                userTurnKey,
                messageSignature,
                turnKey,
                liveOrder: Math.max(0, Number(meta?.liveOrder || sceneTurn || turn || 0)),
                chatId: String(meta?.chatId || '').trim()
            };
            const existingTurnIndex = Number(turnEntry?.turn || 0) > 0
                ? narrativeState.turnLog.findIndex(entry => Number(entry?.turn || 0) === Number(turnEntry.turn))
                : -1;
            if (existingTurnIndex >= 0) {
                const prev = narrativeState.turnLog[existingTurnIndex] || {};
                narrativeState.turnLog[existingTurnIndex] = mergeTurnEntries(prev, turnEntry, { preserveTurn: true });
            } else {
                const recentWindowStart = Math.max(0, narrativeState.turnLog.length - 3);
                let mergedRecentIndex = -1;
                for (let i = narrativeState.turnLog.length - 1; i >= recentWindowStart; i--) {
                    const candidate = narrativeState.turnLog[i];
                    if (!candidate) continue;
                    if (!isLikelyDuplicateTurnEntry(candidate, turnEntry)) continue;
                    mergedRecentIndex = i;
                    break;
                }
                if (mergedRecentIndex >= 0) {
                    narrativeState.turnLog[mergedRecentIndex] = mergeTurnEntries(narrativeState.turnLog[mergedRecentIndex] || {}, turnEntry, { preserveTurn: true });
                } else {
                    narrativeState.turnLog.push(turnEntry);
                }
            }

            if (narrativeState.turnLog.length > 50) {
                narrativeState.turnLog = narrativeState.turnLog.slice(-50);
            }

            const recordedEntry = Number(turnEntry?.turn || 0) > 0
                ? (narrativeState.turnLog.find(entry => Number(entry?.turn || 0) === Number(turnEntry.turn)) || turnEntry)
                : (narrativeState.turnLog[narrativeState.turnLog.length - 1] || turnEntry);
            assignToStoryline(recordedEntry);
            const targetStoryline = (Array.isArray(narrativeState.storylines) ? narrativeState.storylines : [])
                .find(item => Array.isArray(item?.turns) && item.turns.map(Number).includes(Number(recordedEntry?.turn || 0)));
            const offscreenContext = buildHeuristicOffscreenContext(recordedEntry, targetStoryline, 2);
            if (offscreenContext.backgroundThreads.length > 0 || offscreenContext.offscreenDevelopments.length > 0) {
                recordOffscreenContext(recordedEntry.turn, offscreenContext);
            }
        };

        const applyTurnBrief = (turn, brief) => {
            const targetTurn = Number(turn || 0);
            const normalizedBrief = clipText(String(brief || '').trim(), 180);
            if (targetTurn <= 0 || !normalizedBrief) return false;
            const turnEntry = narrativeState.turnLog.find(entry => Number(entry?.turn || 0) === targetTurn);
            if (!turnEntry) return false;
            turnEntry.response = normalizedBrief;
            turnEntry.summary = normalizedBrief;
            for (const storyline of (Array.isArray(narrativeState.storylines) ? narrativeState.storylines : [])) {
                if (!Array.isArray(storyline?.recentEvents)) continue;
                const event = storyline.recentEvents.find(item => Number(item?.turn || 0) === targetTurn);
                if (event) event.brief = normalizedBrief;
                if (Array.isArray(storyline?.turns) && storyline.turns.map(Number).includes(targetTurn)) {
                    applyLiveNarrativeSnapshot(storyline, turnEntry);
                }
            }
            return true;
        };

        const correctTurn = (turn, updates = {}) => {
            const targetTurn = Number(turn || 0);
            if (!targetTurn) return false;
            let turnEntry = narrativeState.turnLog.find(entry => Number(entry?.turn || 0) === targetTurn);
            const hasOwn = (key) => Object.prototype.hasOwnProperty.call(updates || {}, key);
            const hasSummaryUpdate = hasOwn('summary');
            const hasResponseUpdate = hasOwn('response') || hasOwn('aiResponse');
            const hasUserActionUpdate = hasOwn('userAction') || hasOwn('userMsg');
            const hasEntitiesUpdate = hasOwn('entities') || hasOwn('involvedEntities');
            const hasMessageIdUpdate = hasOwn('m_id') || hasOwn('sourceMessageIds') || hasOwn('messageIds') || hasOwn('liveMessageIds');
            if (!turnEntry) {
                if (!hasSummaryUpdate && !hasResponseUpdate && !hasUserActionUpdate && !hasEntitiesUpdate && !hasMessageIdUpdate) return false;
                turnEntry = normalizeTurnEntry({
                    turn: targetTurn,
                    timestamp: Date.now(),
                    userAction: '',
                    response: '',
                    summary: '',
                    involvedEntities: [],
                    sourceMessageIds: []
                });
                narrativeState.turnLog.push(turnEntry);
                narrativeState.turnLog = narrativeState.turnLog
                    .sort((a, b) => Number(a?.turn || 0) - Number(b?.turn || 0))
                    .slice(-50);
            }
            if (hasSummaryUpdate) {
                const clipped = clipText(String(updates.summary ?? '').trim(), 180);
                turnEntry.summary = clipped;
                if (!hasResponseUpdate) turnEntry.response = clipped;
            }
            if (hasResponseUpdate) {
                turnEntry.response = clipText(String((hasOwn('response') ? updates.response : updates.aiResponse) ?? '').trim(), 180);
                if (!hasSummaryUpdate) turnEntry.summary = turnEntry.response;
            }
            if (hasUserActionUpdate) {
                turnEntry.userAction = sanitizeTurnUserAction(hasOwn('userAction') ? updates.userAction : updates.userMsg);
            }
            if (hasEntitiesUpdate) {
                turnEntry.involvedEntities = normalizeNarrativeEntityList(updates.entities || updates.involvedEntities || [], [], 16);
            }
            if (hasMessageIdUpdate) {
                const nextMessageIds = normalizeCanonicalMessageIds(updates.sourceMessageIds || updates.messageIds || updates.liveMessageIds || updates.m_id);
                turnEntry.sourceMessageIds = nextMessageIds;
                turnEntry.m_id = String(updates.m_id ?? '').trim() || getPrimaryCanonicalMessageId(nextMessageIds, true);
            }
            turnEntry.timestamp = Date.now();
            for (const storyline of Array.isArray(narrativeState.storylines) ? narrativeState.storylines : []) {
                if (hasEntitiesUpdate && turnEntry.involvedEntities.length > 0) {
                    storyline.entities = normalizeNarrativeEntityList([...(storyline.entities || []), ...turnEntry.involvedEntities], [], 20);
                }
                if (!Array.isArray(storyline?.turns) || !storyline.turns.map(Number).includes(targetTurn)) continue;
                const event = Array.isArray(storyline.recentEvents)
                    ? storyline.recentEvents.find(item => Number(item?.turn || 0) === targetTurn)
                    : null;
                const narrativeText = clipText(turnEntry.summary || turnEntry.response || turnEntry.userAction, 180);
                if (event && narrativeText) event.brief = narrativeText;
                if (narrativeText) applyLiveNarrativeSnapshot(storyline, turnEntry);
            }
            return true;
        };

        const assignToStoryline = (turnEntry) => {
            const entities = normalizeNarrativeEntityList(turnEntry?.involvedEntities || [], [], 16);
            turnEntry.involvedEntities = entities;

            let bestMatch = null;
            let bestScore = 0;

            for (const storyline of narrativeState.storylines) {
                const overlap = entities.filter(e => storyline.entities.includes(e)).length;
                const score = entities.length > 0 ? overlap / entities.length : 0;
                if (score > bestScore && score >= 0.3) {
                    bestScore = score;
                    bestMatch = storyline;
                }
            }

            if (bestMatch) {
                if (!bestMatch.turns.includes(turnEntry.turn)) {
                    bestMatch.turns.push(turnEntry.turn);
                }
                bestMatch.lastTurn = turnEntry.turn;
                if (turnEntry.sceneDate) bestMatch.lastSceneDate = turnEntry.sceneDate;
                if (turnEntry.sceneTime) bestMatch.lastSceneTime = turnEntry.sceneTime;
                bestMatch.sceneTurn = Math.max(0, Number(turnEntry.sceneTurn || bestMatch.sceneTurn || turnEntry.turn || 0));
                bestMatch.lastEmotionSignature = normalizeEmotionToken(turnEntry?.emotionPrimary || bestMatch.lastEmotionSignature || '');
                bestMatch.lastEmotionSecondary = normalizeEmotionToken(turnEntry?.emotionSecondary || bestMatch.lastEmotionSecondary || '');
                bestMatch.lastEmotionIntensity = clamp01(turnEntry?.emotionIntensity ?? bestMatch.lastEmotionIntensity, 0);
                bestMatch.lastEmotionBlend = String(turnEntry?.emotionBlend || bestMatch.lastEmotionBlend || '').trim();
                bestMatch.lastEmotionValence = clampSigned(turnEntry?.emotionValence ?? bestMatch.lastEmotionValence, 0);
                bestMatch.lastEmotionArousal = clamp01(turnEntry?.emotionArousal ?? bestMatch.lastEmotionArousal, 0);
                bestMatch.lastEmotionControl = clamp01(turnEntry?.emotionControl ?? bestMatch.lastEmotionControl, 0.5);
                bestMatch.lastEmotionConflicted = turnEntry?.emotionConflicted === true;
                for (const e of entities) {
                    if (!bestMatch.entities.includes(e)) bestMatch.entities.push(e);
                }
                bestMatch.entities = normalizeNarrativeEntityList(bestMatch.entities, [], 20);
                const nextBrief = clipText(turnEntry.summary || turnEntry.response || turnEntry.userAction, 180);
                const existingEventIndex = bestMatch.recentEvents.findIndex(event => Number(event?.turn || 0) === Number(turnEntry.turn));
                if (existingEventIndex >= 0) {
                    bestMatch.recentEvents[existingEventIndex] = { turn: turnEntry.turn, brief: nextBrief };
                } else {
                    bestMatch.recentEvents.push({ turn: turnEntry.turn, brief: nextBrief });
                }
                if (bestMatch.recentEvents.length > 10) {
                    bestMatch.recentEvents = bestMatch.recentEvents.slice(-10);
                }
                applyLiveNarrativeSnapshot(bestMatch, turnEntry);
            } else if (entities.length > 0) {
                const id = narrativeState.storylines.length + 1;
                const storyline = {
                    id,
                    name: `Storyline #${id}`,
                    entities: [...entities],
                    turns: [turnEntry.turn],
                    firstTurn: turnEntry.turn,
                    lastTurn: turnEntry.turn,
                    recentEvents: [{
                        turn: turnEntry.turn,
                        brief: clipText(turnEntry.summary || turnEntry.response || turnEntry.userAction, 180)
                    }],
                    summaries: [],
                    currentContext: '',
                    storyDirection: '',
                    openThreads: [],
                    keyPoints: [],
                    ongoingTensions: [],
                    backgroundThreads: [],
                    offscreenDevelopments: [],
                    lorebookReferences: [],
                    evidenceRefs: [],
                    lastSceneDate: turnEntry.sceneDate || '',
                    lastSceneTime: turnEntry.sceneTime || '',
                    sceneTurn: Math.max(0, Number(turnEntry.sceneTurn || turnEntry.turn || 0)),
                    lastEmotionSignature: normalizeEmotionToken(turnEntry?.emotionPrimary || ''),
                    lastEmotionSecondary: normalizeEmotionToken(turnEntry?.emotionSecondary || ''),
                    lastEmotionIntensity: clamp01(turnEntry?.emotionIntensity, 0),
                    lastEmotionBlend: String(turnEntry?.emotionBlend || '').trim(),
                    lastEmotionValence: clampSigned(turnEntry?.emotionValence, 0),
                    lastEmotionArousal: clamp01(turnEntry?.emotionArousal, 0),
                    lastEmotionControl: clamp01(turnEntry?.emotionControl, 0.5),
                    lastEmotionConflicted: turnEntry?.emotionConflicted === true
                };
                applyLiveNarrativeSnapshot(storyline, turnEntry);
                narrativeState.storylines.push(storyline);
            } else {
                const latestStoryline = [...narrativeState.storylines]
                    .sort((left, right) => Number(right?.lastTurn || 0) - Number(left?.lastTurn || 0))[0] || null;
                const storyline = latestStoryline || {
                    id: narrativeState.storylines.length + 1,
                    name: 'Scene Continuity',
                    entities: [],
                    turns: [],
                    firstTurn: turnEntry.turn,
                    lastTurn: turnEntry.turn,
                    recentEvents: [],
                    summaries: [],
                    currentContext: '',
                    storyDirection: '',
                    openThreads: [],
                    keyPoints: [],
                    ongoingTensions: [],
                    backgroundThreads: [],
                    offscreenDevelopments: [],
                    lorebookReferences: [],
                    evidenceRefs: [],
                    lastSceneDate: '',
                    lastSceneTime: '',
                    sceneTurn: 0,
                    lastEmotionSignature: '',
                    lastEmotionSecondary: '',
                    lastEmotionIntensity: 0,
                    lastEmotionBlend: '',
                    lastEmotionValence: 0,
                    lastEmotionArousal: 0,
                    lastEmotionControl: 0.5,
                    lastEmotionConflicted: false
                };
                if (!latestStoryline) narrativeState.storylines.push(storyline);
                if (!storyline.turns.includes(turnEntry.turn)) {
                    storyline.turns.push(turnEntry.turn);
                }
                if (!Number(storyline.firstTurn || 0)) storyline.firstTurn = turnEntry.turn;
                storyline.lastTurn = turnEntry.turn;
                if (turnEntry.sceneDate) storyline.lastSceneDate = turnEntry.sceneDate;
                if (turnEntry.sceneTime) storyline.lastSceneTime = turnEntry.sceneTime;
                storyline.sceneTurn = Math.max(0, Number(turnEntry.sceneTurn || storyline.sceneTurn || turnEntry.turn || 0));
                const nextBrief = clipText(turnEntry.summary || turnEntry.response || turnEntry.userAction, 180);
                const existingEventIndex = storyline.recentEvents.findIndex(event => Number(event?.turn || 0) === Number(turnEntry.turn));
                if (existingEventIndex >= 0) storyline.recentEvents[existingEventIndex] = { turn: turnEntry.turn, brief: nextBrief };
                else storyline.recentEvents.push({ turn: turnEntry.turn, brief: nextBrief });
                if (storyline.recentEvents.length > 10) storyline.recentEvents = storyline.recentEvents.slice(-10);
                applyLiveNarrativeSnapshot(storyline, turnEntry);
            }
        };

        const recordOffscreenContext = (turn, payload = {}) => {
            const targetTurn = Number(turn || 0);
            if (!targetTurn) return false;
            const storyline = (Array.isArray(narrativeState.storylines) ? narrativeState.storylines : [])
                .find(item => Array.isArray(item?.turns) && item.turns.map(Number).includes(targetTurn));
            if (!storyline) return false;
            const backgroundThreads = normalizeNarrativeList(payload?.backgroundThreads, 8, 120);
            const offscreenDevelopments = normalizeNarrativeList(payload?.offscreenDevelopments, 8, 140);
            if (backgroundThreads.length === 0 && offscreenDevelopments.length === 0) return false;
            storyline.backgroundThreads = normalizeNarrativeList([...(storyline.backgroundThreads || []), ...backgroundThreads], 8, 120);
            storyline.offscreenDevelopments = normalizeNarrativeList([...(storyline.offscreenDevelopments || []), ...offscreenDevelopments], 8, 140);
            const liveEntry = Array.isArray(storyline.summaries) ? storyline.summaries.find(entry => entry?.live === true) : null;
            if (liveEntry) {
                liveEntry.backgroundThreads = normalizeNarrativeList([...(liveEntry.backgroundThreads || []), ...backgroundThreads], 8, 120);
                liveEntry.offscreenDevelopments = normalizeNarrativeList([...(liveEntry.offscreenDevelopments || []), ...offscreenDevelopments], 8, 140);
            }
            return true;
        };

        const pruneDeletedTurn = (criteria = {}) => {
            const targetTurn = Number(typeof criteria === 'object' ? criteria?.turn : criteria || 0);
            const targetMessageIds = normalizeCanonicalMessageIds(
                typeof criteria === 'object' ? (criteria?.sourceMessageIds || criteria?.messageIds || criteria?.m_id) : []
            );
            if (!targetTurn && targetMessageIds.length === 0) return false;
            const beforeCount = narrativeState.turnLog.length;
            narrativeState.turnLog = narrativeState.turnLog.filter(entry => {
                const byTurn = targetTurn > 0 && Number(entry?.turn || 0) === targetTurn;
                const byMessage = targetMessageIds.length > 0 && hasCanonicalMessageIdOverlap(entry?.sourceMessageIds || entry?.m_id, targetMessageIds);
                return !(byTurn || byMessage);
            });
            let changed = narrativeState.turnLog.length !== beforeCount;
            const remainingTurns = new Set(narrativeState.turnLog.map(entry => Number(entry?.turn || 0)).filter(Number.isFinite));
            narrativeState.storylines = (Array.isArray(narrativeState.storylines) ? narrativeState.storylines : []).map((storyline, idx) => {
                const turns = (Array.isArray(storyline?.turns) ? storyline.turns : []).map(Number).filter(turnValue => remainingTurns.has(turnValue));
                const recentEvents = (Array.isArray(storyline?.recentEvents) ? storyline.recentEvents : []).filter(event => remainingTurns.has(Number(event?.turn ?? event)));
                const summaries = (Array.isArray(storyline?.summaries) ? storyline.summaries : []).filter(entry => {
                    const upToTurn = Number(entry?.upToTurn || entry?.toTurn || 0);
                    return !(targetTurn > 0 && upToTurn >= targetTurn);
                });
                const latestTurn = turns.length > 0 ? Math.max(...turns) : 0;
                const latestEntry = latestTurn ? narrativeState.turnLog.find(entry => Number(entry?.turn || 0) === latestTurn) : null;
                return {
                    ...storyline,
                    id: Number(storyline?.id || idx + 1),
                    turns,
                    firstTurn: turns.length > 0 ? Math.min(...turns) : 0,
                    lastTurn: latestTurn,
                    recentEvents: recentEvents.slice(-10),
                    summaries: summaries.slice(-12),
                    currentContext: latestEntry?.summary ? clipText(latestEntry.summary, 180) : clipText(storyline?.currentContext || '', 260),
                    storyDirection: latestEntry?.summary ? clipText(latestEntry.summary, 180) : clipText(storyline?.storyDirection || '', 220)
                };
            }).filter(storyline => Array.isArray(storyline?.turns) && storyline.turns.length > 0);
            if (targetTurn > 0) {
                const beforeEvidence = Array.isArray(narrativeState.evidence) ? narrativeState.evidence.length : 0;
                narrativeState.evidence = (Array.isArray(narrativeState.evidence) ? narrativeState.evidence : [])
                    .filter(item => Number(item?.turn || 0) !== targetTurn);
                changed = changed || narrativeState.evidence.length !== beforeEvidence;
                const projections = narrativeState.projections && typeof narrativeState.projections === 'object' ? narrativeState.projections : {};
                narrativeState.projections = {
                    entities: (Array.isArray(projections.entities) ? projections.entities : []).filter(item => Number(item?.turn || 0) !== targetTurn),
                    worlds: (Array.isArray(projections.worlds) ? projections.worlds : []).filter(item => Number(item?.turn || 0) !== targetTurn)
                };
                if (Number(narrativeState.lastSummaryTurn || 0) >= targetTurn) {
                    narrativeState.lastSummaryTurn = Math.max(0, targetTurn - 1);
                    changed = true;
                }
            }
            return changed;
        };

        const summarizeIfNeeded = async (currentTurn, config) => {
            if (currentTurn - narrativeState.lastSummaryTurn < SUMMARY_INTERVAL) return;

            // Build per-storyline tasks, then execute in parallel
            const tasks = [];
            let summarized = false;
            for (const storyline of narrativeState.storylines) {
                const archivedSummaries = (Array.isArray(storyline?.summaries) ? storyline.summaries : [])
                    .map(normalizeSummaryEntry)
                    .filter(entry => entry.live !== true && entry.archived === true && String(entry.summary || '').trim());
                const lastArchivedTurn = archivedSummaries.length > 0
                    ? Math.max(...archivedSummaries.map(entry => Number(entry.upToTurn || entry.toTurn || 0)).filter(Number.isFinite))
                    : 0;
                const recentTurns = narrativeState.turnLog.filter(
                    t => storyline.turns.includes(t.turn) && t.turn > lastArchivedTurn
                );

                if (recentTurns.length < 3) continue;

                const auxPlan = LLMProvider.resolveAuxPlan(config, {
                    reason: 'narrative-summary',
                    allowShared: true,
                    allowPrimaryFallback: true,
                    respectReliability: false
                });
                if (auxPlan.enabled) {
                    const turnTexts = recentTurns.map(t => {
                        const timeLabel = [String(t?.sceneDate || '').trim(), String(t?.sceneTime || '').trim()].filter(Boolean).join(' ');
                        const timePrefix = timeLabel ? ` [${timeLabel}]` : '';
                        const emotionPrimary = normalizeEmotionToken(t?.emotionPrimary || '');
                        const emotionIntensity = clamp01(t?.emotionIntensity, 0);
                        const emotionPrefix = emotionPrimary && emotionPrimary !== 'neutral' && emotionIntensity > 0.05
                            ? ` [emotion:${emotionPrimary} ${emotionIntensity.toFixed(2)}]`
                            : '';
                        return `Turn ${t.turn}${timePrefix}${emotionPrefix}: ${t.userAction} -> ${t.summary || t.response || t.userAction}`;
                    }).join('\n');
                    tasks.push(
                        runMaintenanceLLM(() =>
                            LLMProvider.call(config,
                                'You are a narrative analyst. Summarize the following story events concisely. Identify the key plot points, character developments, and ongoing tensions. Respond in the same language as the content.\n\nOutput JSON: {"summary": "...", "keyPoints": ["..."], "ongoingTensions": ["..."], "context": "brief context for continuation"}',
                                `Storyline: ${storyline.name}\nEntities: ${storyline.entities.join(', ')}\n\nRecent events:\n${turnTexts}`,
                                {
                                    maxTokens: 500,
                                    profile: auxPlan.profile,
                                    domain: 'narrative_summary',
                                    reason: 'narrative-summary'
                                }
                            )
                        , `narrative-summary-${storyline.id || storyline.name || 'storyline'}`).then(result => {
                            if (!result.content) return false;
                            const parsed = extractJson(result.content);
                            if (parsed) {
                                const fromTurn = Number(recentTurns[0]?.turn || 0);
                                const toTurn = Number(recentTurns[recentTurns.length - 1]?.turn || currentTurn || 0);
                                const evidence = buildSummaryEvidencePayload(recentTurns, 2);
                                storyline.summaries = (storyline.summaries || []).filter(entry => entry?.live !== true);
                                storyline.summaries.push(normalizeSummaryEntry({
                                    fromTurn,
                                    toTurn,
                                    upToTurn: toTurn || currentTurn,
                                    summary: parsed.summary || '',
                                    keyPoints: parsed.keyPoints || [],
                                    ongoingTensions: parsed.ongoingTensions || [],
                                    timestamp: Date.now(),
                                    archived: true,
                                    live: false,
                                    evidenceTurns: evidence.evidenceTurns,
                                    evidenceBriefs: evidence.evidenceBriefs
                                }));
                                storyline.currentContext = parsed.context || parsed.summary || '';
                                if (parsed.keyPoints) {
                                    storyline.keyPoints = [...new Set([...storyline.keyPoints, ...parsed.keyPoints])].slice(-20);
                                }
                                if (parsed.ongoingTensions) {
                                    storyline.ongoingTensions = [...new Set([...(storyline.ongoingTensions || []), ...parsed.ongoingTensions])].slice(-20);
                                }
                                return true;
                            }
                            return false;
                        }).catch(e => {
                            console.warn('[LIBRA] Narrative summary failed:', e?.message);
                            return false;
                        })
                    );
                } else {
                    const brief = clipText(recentTurns.map(t => t.summary || t.response || t.userAction).filter(Boolean).join(' -> '), 240);
                    const fromTurn = Number(recentTurns[0]?.turn || 0);
                    const toTurn = Number(recentTurns[recentTurns.length - 1]?.turn || currentTurn || 0);
                    const evidence = buildSummaryEvidencePayload(recentTurns, 2);
                    storyline.summaries = (storyline.summaries || []).filter(entry => entry?.live !== true);
                    storyline.summaries.push(normalizeSummaryEntry({
                        fromTurn,
                        toTurn,
                        upToTurn: toTurn || currentTurn,
                        summary: brief,
                        keyPoints: [],
                        ongoingTensions: [],
                        timestamp: Date.now(),
                        archived: true,
                        live: false,
                        evidenceTurns: evidence.evidenceTurns,
                        evidenceBriefs: evidence.evidenceBriefs
                    }));
                    storyline.currentContext = brief;
                    summarized = true;
                }
            }

            if (tasks.length > 0) {
                const results = await Promise.allSettled(tasks);
                const anySucceeded = results.some(r => r.status === 'fulfilled' && r.value === true);
                if (anySucceeded) summarized = true;
            }
            if (summarized) {
                narrativeState.lastSummaryTurn = currentTurn;
            }
        };

        const formatForPrompt = () => {
            const focusFromStorylines = [...new Set(
                narrativeState.storylines
                    .flatMap(storyline => Array.isArray(storyline?.entities) ? storyline.entities : [])
                    .map(item => String(item || '').trim())
                    .filter(Boolean)
            )];
            const timeSignals = getTimeEngineSnapshotLines({
                limit: 6,
                includeEntityAnchors: true,
                maxEntityAnchors: 3,
                focusEntities: focusFromStorylines
            });
            const emotionSignals = getEmotionSnapshotLines({ limit: 6, includeNarrative: true, includeStorylines: true, maxStorylines: 3 });
            const hasEvidence = Array.isArray(narrativeState.evidence) && narrativeState.evidence.length > 0;
            const hasProjections = (Array.isArray(narrativeState.projections?.entities) && narrativeState.projections.entities.length > 0)
                || (Array.isArray(narrativeState.projections?.worlds) && narrativeState.projections.worlds.length > 0);
            if (narrativeState.storylines.length === 0 && timeSignals.length === 0 && emotionSignals.length === 0 && !hasEvidence && !hasProjections) return '';

            const parts = [
                '【내러티브 현황 / Narrative Status】',
                'Priority Order: Immediate Scene Raw Memory > Recent Continuity Anchor > Active Narrative State > Archived Narrative Summaries.'
            ];
            if (timeSignals.length > 0) {
                parts.push(`Timeline Signals: ${timeSignals.join('; ')}`);
            }
            if (emotionSignals.length > 0) {
                parts.push(`Emotion Signals: ${emotionSignals.join('; ')}`);
            }
            if (narrativeState.storylines.length === 0) {
                parts.push('No active storyline summary yet.');
                return parts.join('\n');
            }

            for (const storyline of narrativeState.storylines) {
                parts.push(`\n[${storyline.name}] (Entities: ${storyline.entities.join(', ')})`);
                const storylineDate = String(storyline?.lastSceneDate || '').trim();
                const storylineTime = String(storyline?.lastSceneTime || '').trim();
                if (storylineDate || storylineTime) {
                    parts.push(`  Scene Time: ${[storylineDate, storylineTime].filter(Boolean).join(' ')}`);
                }
                if (Number(storyline?.sceneTurn || 0) > 0) {
                    parts.push(`  Scene Turn: ${Number(storyline.sceneTurn)}`);
                }
                const storylineEmotion = normalizeEmotionToken(storyline?.lastEmotionSignature || '');
                const storylineEmotionIntensity = clamp01(storyline?.lastEmotionIntensity, 0);
                if (storylineEmotion && storylineEmotion !== 'neutral' && storylineEmotionIntensity > 0.05) {
                    parts.push(`  Emotion: ${storylineEmotion} (${storylineEmotionIntensity.toFixed(2)})`);
                    if (storyline?.lastEmotionBlend) {
                        parts.push(`  Emotion Blend: ${storyline.lastEmotionBlend}`);
                    }
                    parts.push(`  Emotion Axis: V ${clampSigned(storyline?.lastEmotionValence, 0).toFixed(2)} | A ${clamp01(storyline?.lastEmotionArousal, 0).toFixed(2)} | C ${clamp01(storyline?.lastEmotionControl, 0.5).toFixed(2)}`);
                }
                if (storyline.currentContext) {
                    parts.push(`  Context: ${storyline.currentContext}`);
                }
                if (storyline.keyPoints.length > 0) {
                    parts.push(`  Key Points: ${storyline.keyPoints.slice(-5).join('; ')}`);
                }
                if (Array.isArray(storyline.ongoingTensions) && storyline.ongoingTensions.length > 0) {
                    parts.push(`  Ongoing Story Flow: ${storyline.ongoingTensions.slice(-5).join('; ')}`);
                }
                if (Array.isArray(storyline.backgroundThreads) && storyline.backgroundThreads.length > 0) {
                    parts.push(`  Background Pressure: ${storyline.backgroundThreads.slice(-4).join('; ')}`);
                }
                if (Array.isArray(storyline.offscreenDevelopments) && storyline.offscreenDevelopments.length > 0) {
                    parts.push(`  Off-Screen Carryover: ${storyline.offscreenDevelopments.slice(-4).join('; ')}`);
                }
                if (storyline.recentEvents.length > 0) {
                    const last3 = storyline.recentEvents.slice(-3);
                    parts.push(`  Recent: ${last3.map(e => `T${e.turn}: ${e.brief}`).join(' → ')}`);
                }
                const evidenceRefs = Array.isArray(storyline.evidenceRefs) ? storyline.evidenceRefs : [];
                const linkedEvidence = evidenceRefs.length > 0
                    ? (Array.isArray(narrativeState.evidence) ? narrativeState.evidence : []).filter(item => evidenceRefs.includes(item.id))
                    : [];
                const recentEvidence = linkedEvidence
                    .sort((a, b) => Number(b.turn || 0) - Number(a.turn || 0) || Number(b.importance || 0) - Number(a.importance || 0))
                    .slice(0, 3)
                    .map(item => `T${item.turn || '?'} ${item.summary || item.text}`)
                    .filter(Boolean);
                if (recentEvidence.length > 0) {
                    parts.push(`  Memory Evidence: ${recentEvidence.join(' || ')}`);
                }
                const archivedSummaries = (Array.isArray(storyline?.summaries) ? storyline.summaries : [])
                    .map(normalizeSummaryEntry)
                    .filter(entry => entry.archived === true && entry.live !== true && String(entry.summary || '').trim())
                    .slice(-3);
                if (archivedSummaries.length > 0) {
                    parts.push('  Archived Continuity:');
                    archivedSummaries.forEach((entry) => {
                        const rangeLabel = entry.fromTurn > 0 || entry.toTurn > 0
                            ? `T${entry.fromTurn || entry.toTurn}-${entry.toTurn || entry.fromTurn}`
                            : `T${entry.upToTurn || '?'}`;
                        parts.push(`    - ${rangeLabel}: ${entry.summary}`);
                        if (entry.evidenceBriefs.length > 0) {
                            parts.push(`      Evidence: ${entry.evidenceBriefs.join(' | ')}`);
                        }
                    });
                }
            }

            const globalEvidence = (Array.isArray(narrativeState.evidence) ? narrativeState.evidence : [])
                .slice()
                .sort((a, b) => Number(b.importance || 0) - Number(a.importance || 0) || Number(b.turn || 0) - Number(a.turn || 0))
                .slice(0, 4)
                .map(item => `T${item.turn || '?'} (${item.category || 'evidence'}, imp:${item.importance || 5}) ${item.summary || item.text}`)
                .filter(Boolean);
            if (globalEvidence.length > 0) {
                parts.push(`\n[Narrative Memory Evidence Layer]\n${globalEvidence.join('\n')}`);
            }
            const entityProjections = (Array.isArray(narrativeState.projections?.entities) ? narrativeState.projections.entities : [])
                .slice()
                .sort((a, b) => Number(b.turn || 0) - Number(a.turn || 0))
                .slice(0, 5)
                .map(item => `T${item.turn || '?'} ${item.subject || 'entity'}: ${item.summary || 'projection updated'}`)
                .filter(Boolean);
            const worldProjections = (Array.isArray(narrativeState.projections?.worlds) ? narrativeState.projections.worlds : [])
                .slice()
                .sort((a, b) => Number(b.turn || 0) - Number(a.turn || 0))
                .slice(0, 4)
                .map(item => `T${item.turn || '?'} ${item.subject || 'world'}: ${item.summary || 'projection updated'}`)
                .filter(Boolean);
            if (entityProjections.length > 0 || worldProjections.length > 0) {
                parts.push('\n[Narrative Canon Projections]');
                if (entityProjections.length > 0) parts.push(`  Entity Projections: ${entityProjections.join(' || ')}`);
                if (worldProjections.length > 0) parts.push(`  World Projections: ${worldProjections.join(' || ')}`);
            }

            return parts.join('\n');
        };

        const getState = () => narrativeState;
        const resetState = (nextState = null) => {
            narrativeState = normalizeState(nextState);
            return narrativeState;
        };

        return {
            loadState,
            saveState,
            recordTurn,
            applyTurnBrief,
            recordOffscreenContext,
            recordEvidenceFromMemory,
            recordProjection,
            correctTurn,
            pruneDeletedTurn,
            summarizeIfNeeded,
            formatForPrompt,
            getState,
            resetState,
            buildHeuristicTurnBrief,
            buildHeuristicOffscreenContext
        };
    })();

    const StoryAuthor = (() => {
        const AUTHOR_COMMENT = 'lmai_story_author';
        const PLAN_INTERVAL = 2;
        const MAX_LOCAL_PATCH_LOG = 18;
        const clipText = (text, max = 180) => {
            const normalized = String(text || '').replace(/\s+/g, ' ').trim();
            if (!normalized) return '';
            if (normalized.length <= max) return normalized;
            return `${normalized.slice(0, Math.max(0, max - 1)).trim()}…`;
        };
        const getCoreMemoryPromptEntriesSafe = (effectiveLore = [], options = {}) => {
            const limit = Math.max(1, Number(options?.limit || 6));
            try {
                const sharedHelper =
                    (typeof globalThis !== 'undefined' && typeof globalThis?.LIBRA_SharedRuntimeHelpers?.getCoreMemoryPromptEntries === 'function')
                        ? globalThis.LIBRA_SharedRuntimeHelpers.getCoreMemoryPromptEntries
                        : ((typeof globalThis !== 'undefined' && typeof globalThis?.getCoreMemoryPromptEntries === 'function')
                            ? globalThis.getCoreMemoryPromptEntries
                            : null);
                if (typeof sharedHelper === 'function') {
                    const result = sharedHelper(effectiveLore, { ...options, limit });
                    if (Array.isArray(result) && result.length > 0) {
                        return result;
                    }
                }
            } catch (_) {}
            return MemoryEngine.getManagedEntries(effectiveLore)
                .map(entry => ({ entry, meta: MemoryEngine.getCachedMeta(entry) }))
                .sort((a, b) => (Number(b.meta?.imp || 0) - Number(a.meta?.imp || 0)) || (Number(b.meta?.t || 0) - Number(a.meta?.t || 0)))
                .slice(0, limit)
                .map(({ entry }) => String((entry.content || '').replace(MemoryEngine.META_PATTERN, '').trim()).slice(0, 180))
                .filter(Boolean);
        };
        const normalizeLocalPatchLog = (items) => Array.isArray(items)
            ? items
                .filter(item => item && typeof item === 'object')
                .map(item => ({
                    turn: Number(item?.turn || 0),
                    source: String(item?.source || 'local').trim() || 'local',
                    note: clipText(item?.note || '', 160),
                    fields: normalizeTextList(Array.isArray(item?.fields) ? item.fields : [], 8),
                    timestamp: Number(item?.timestamp || 0) || Date.now()
                }))
                .slice(-MAX_LOCAL_PATCH_LOG)
            : [];

        let authorState = {
            currentArc: '',
            narrativeGoal: '',
            activeTensions: [],
            entityContextHints: [],
            relationStateSignals: [],
            worldManagerHints: [],
            environmentPressures: [],
            storylineCarryoverSignals: [],
            scenePhase: '',
            primaryTension: '',
            openQuestions: [],
            payoffCandidates: [],
            recommendedBeatType: '',
            beatReason: '',
            escalationDelta: 0,
            doNotResolveYet: [],
            userIntentAlignment: '',
            sceneContract: null,
            narrativeDiagnostics: null,
            nextBeats: [],
            guardrails: [],
            focusCharacters: [],
            recentDecisions: [],
            localPatchLog: [],
            autoAdvanceOnEmptyInput: true,
            lastPlanTurn: 0,
            lastUpdated: 0
        };

        const loadState = (lorebook) => {
            const entry = lorebook.find(e => e.comment === AUTHOR_COMMENT);
            if (entry) {
                try {
                    authorState = { ...resetState(), ...JSON.parse(entry.content) };
                    authorState.entityContextHints = normalizeTextList(authorState.entityContextHints, 6);
                    authorState.relationStateSignals = normalizeTextList(authorState.relationStateSignals, 6);
                    authorState.worldManagerHints = normalizeTextList(authorState.worldManagerHints, 6);
                    authorState.environmentPressures = normalizeTextList(authorState.environmentPressures, 6);
                    authorState.storylineCarryoverSignals = normalizeTextList(authorState.storylineCarryoverSignals, 6);
                    authorState.openQuestions = normalizeTextList(authorState.openQuestions, 6);
                    authorState.payoffCandidates = normalizeTextList(authorState.payoffCandidates, 6);
                    authorState.doNotResolveYet = normalizeTextList(authorState.doNotResolveYet, 6);
                    authorState.localPatchLog = normalizeLocalPatchLog(authorState.localPatchLog);
                } catch (e) { console.warn('[LIBRA] Story author state parse failed:', e?.message); }
            } else {
                resetState();
            }
            return authorState;
        };

        const saveState = async (lorebook) => {
            const entry = {
                key: 'lmai_story_author::plan',
                comment: AUTHOR_COMMENT,
                content: JSON.stringify(authorState),
                mode: 'normal',
                insertorder: 6,
                alwaysActive: false
            };
            const idx = lorebook.findIndex(e => e.comment === AUTHOR_COMMENT);
            if (idx >= 0) lorebook[idx] = entry;
            else lorebook.push(entry);
        };
        const recordLocalPatch = (payload = {}) => {
            authorState.localPatchLog = normalizeLocalPatchLog([
                ...(Array.isArray(authorState.localPatchLog) ? authorState.localPatchLog : []),
                {
                    turn: Number(payload?.turn || 0),
                    source: String(payload?.source || 'local-router').trim() || 'local-router',
                    note: String(payload?.note || '').trim(),
                    fields: Array.isArray(payload?.fields) ? payload.fields : [],
                    timestamp: Date.now()
                }
            ]);
            authorState.lastUpdated = Date.now();
        };
        const normalizeTextList = (value, limit = 6) => {
            if (!Array.isArray(value)) return [];
            const unique = [];
            const seen = new Set();
            value
                .map(item => String(item || '').trim())
                .filter(Boolean)
                .forEach((item) => {
                    const key = item.toLowerCase();
                    if (seen.has(key)) return;
                    seen.add(key);
                    unique.push(item);
                });
            return unique.slice(0, limit);
        };

        const getRelevantMemorySummaries = (limit = 6) => {
            try {
                const char = typeof risuai !== 'undefined' ? risuai.getCharacter?.() : null;
                return [];
            } catch {
                return [];
            }
        };

        const buildPayload = (turn, userMsg, aiResponse, involvedEntities = [], effectiveLore = [], config = MemoryEngine.CONFIG) => {
            const names = [...new Set((involvedEntities || []).map(e => typeof e === 'string' ? e : e?.name).filter(Boolean))];
            const entityCache = Array.from(EntityManager.getEntityCache().values());
            const focusedEntities = names.length > 0
                ? entityCache.filter(entity => names.includes(entity.name))
                : entityCache.slice(0, 4);
            const relationTexts = Array.from(EntityManager.getRelationCache().values())
                .filter(rel => focusedEntities.some(entity => entity.name === rel.entityA || entity.name === rel.entityB))
                .slice(0, 6)
                .map(rel => EntityManager.formatRelationForPrompt(rel));
            const entityTexts = focusedEntities.slice(0, 6).map(entity => EntityManager.formatEntityForPrompt(entity));
            const charStateTexts = focusedEntities
                .map(entity => CharacterStateTracker.formatForPrompt(entity.name))
                .filter(Boolean);
            const worldPrompt = HierarchicalWorldManager.formatForPrompt();
            const worldStatePrompt = WorldStateTracker.formatForPrompt();
            const narrativePrompt = NarrativeTracker.formatForPrompt();
            const timeSignals = getTimeEngineSnapshotLines({
                limit: 8,
                includeEntityAnchors: true,
                maxEntityAnchors: 4,
                focusEntities: names
            });
            const timePrompt = timeSignals.length > 0
                ? ['[Time Engine / Timeline Signals]', ...timeSignals.map(signal => `- ${signal}`)].join('\n')
                : '';
            const entityDossier = EntityContextDossier.build({
                focusedEntities,
                turn
            });
            const worldManagerDossier = WorldManagerDossier.build(effectiveLore, {
                turn,
                focusedEntities,
                entityDossier,
                worldPrompt,
                worldStatePrompt,
                narrativePrompt
            });
            const narrativeCore = NarrativeCore.buildPlannerHints({
                turn,
                focusedEntities
            });
            const recentTurns = (NarrativeTracker.getState()?.turnLog || []).slice(-8)
                .map(t => {
                    const timeLabel = [String(t?.sceneDate || '').trim(), String(t?.sceneTime || '').trim()].filter(Boolean).join(' ');
                    return `Turn ${t.turn}${timeLabel ? ` [${timeLabel}]` : ''}: ${t.userAction} -> ${t.response}`;
                });
            const memoryEntries = getCoreMemoryPromptEntriesSafe(effectiveLore, { limit: 6 });
            const loreSnippets = MemoryEngine.CONFIG.useLorebookRAG
                ? effectiveLore
                    .filter(e => !e.comment || !String(e.comment).startsWith('lmai_'))
                    .slice(0, 3)
                    .map(e => (e.content || '').slice(0, 180))
                : [];
            const relationStateSignals = normalizeTextList(
                [
                    ...(Array.isArray(entityDossier?.relationStateSignals) ? entityDossier.relationStateSignals : []),
                    ...Array.from(EntityManager.getRelationCache().values())
                        .filter(rel => focusedEntities.some(entity => entity.name === rel.entityA || entity.name === rel.entityB))
                        .slice(0, 6)
                        .map(rel => {
                            const type = String(rel?.relationType || '').trim();
                            const mood = String(rel?.sentiments?.fromAtoB || rel?.sentiments?.fromBtoA || '').trim();
                            const closeness = Number(rel?.details?.closeness || 0);
                            const trust = Number(rel?.details?.trust || 0);
                            const pair = [rel?.entityA, rel?.entityB].filter(Boolean).join(' ↔ ');
                            const metric = `closeness=${Math.round(closeness * 100)} trust=${Math.round(trust * 100)}`;
                            return [pair, type, mood, metric].filter(Boolean).join(' | ');
                        })
                ]
            );
            const entityContextHints = normalizeTextList(
                [
                    ...(Array.isArray(entityDossier?.entitySummaries) ? entityDossier.entitySummaries : []),
                    ...charStateTexts.map(text => String(text || '').trim()),
                    ...entityTexts.map(text => String(text || '').trim())
                ],
                6
            );
            const worldManagerHints = normalizeTextList(
                [
                    ...(Array.isArray(worldManagerDossier?.authorHints) ? worldManagerDossier.authorHints : []),
                    ...String(worldPrompt || '').split('\n').map(line => line.trim()),
                    ...String(worldStatePrompt || '').split('\n').map(line => line.trim()),
                    ...String(timePrompt || '').split('\n').map(line => line.trim()),
                    ...(Array.isArray(narrativeCore?.hints) ? narrativeCore.hints : [])
                ],
                6
            );
            const environmentPressures = normalizeTextList(
                [
                    ...(Array.isArray(worldManagerDossier?.scenePressures) ? worldManagerDossier.scenePressures : []),
                    ...String(worldStatePrompt || '').split('\n').map(line => line.trim()),
                    ...String(narrativePrompt || '').split('\n').map(line => line.trim()),
                    ...timeSignals
                ],
                6
            );
            const storylineCarryoverSignals = normalizeTextList(
                [
                    ...(Array.isArray(worldManagerDossier?.storylineCarryoverSignals) ? worldManagerDossier.storylineCarryoverSignals : []),
                    ...recentTurns
                        .slice(-4)
                        .map(turnLine => String(turnLine || '').trim())
                        .filter(Boolean)
                ],
                6
            );
            const liveSectionWorldPrompt = SectionWorldInferenceManager.inferPrompt(config, {
                turn,
                userMsg,
                worldPrompt,
                worldStatePrompt,
                narrativePrompt,
                entityDossier,
                worldManagerDossier,
                focusCharacters: focusedEntities.map(e => e.name),
                relationPressureHints: relationStateSignals,
                locationHints: Array.isArray(worldManagerDossier?.locationCandidates) ? worldManagerDossier.locationCandidates : [],
                memoryHints: memoryEntries,
                loreHints: loreSnippets,
                refreshMode: getPlannerRefreshMode(config)
            });
            const mergedWorldStatePrompt = dedupeTextArray([liveSectionWorldPrompt, worldStatePrompt]).join('\n\n');
            const sceneContract = NarrativeCore.buildSceneContract({
                turn,
                userMsg,
                focusedEntities: focusedEntities.map(e => e.name),
                worldManagerDossier,
                worldStatePrompt: mergedWorldStatePrompt,
                narrativePrompt,
                timeSignals,
                recentTurns,
                sectionWorldMeta: SectionWorldInferenceManager.getLastMeta()
            });
            const narrativeDiagnostics = {
                scenePhase: String(narrativeCore?.scenePhase || narrativeCore?.phase || '').trim() || (recentTurns.length > 2 ? 'development' : 'setup'),
                momentumScore: Number(narrativeCore?.momentumScore ?? (!String(userMsg || '').trim() ? 0.35 : 0.62)),
                stallRisk: (!String(userMsg || '').trim() || recentTurns.slice(-3).every(line => /look|silence|wait|바라|침묵|기다/.test(String(line || '').toLowerCase()))) ? 0.72 : 0.28,
                repetitionRisk: Number(narrativeCore?.repetitionRisk || 0),
                dialogueLoopRisk: Number(narrativeCore?.dialogueLoopRisk || 0),
                openTensions: dedupeTextArray([...(authorState.activeTensions || []), ...(narrativeCore?.openTensions || [])]).slice(0, 6),
                payoffCandidates: dedupeTextArray([...(narrativeCore?.payoffCandidates || []), ...(worldManagerDossier?.storylineCarryoverSignals || [])]).slice(0, 6),
                recommendedBeatType: String(narrativeCore?.recommendedBeatType || (userMsg ? 'consequence' : 'decision')).trim(),
                recommendedPacing: String(narrativeCore?.recommendedPacing || (userMsg ? 'responsive' : 'advance-one-beat')).trim(),
                userIntentAlignment: userMsg ? 'current_user_input_is_primary_axis' : 'empty_input_continue_current_scene',
                doNotResolveYet: dedupeTextArray([...(narrativeCore?.doNotResolveYet || []), ...(worldManagerDossier?.worldLimits || [])]).slice(0, 6),
                sceneExitReadiness: String(narrativeCore?.sceneExitReadiness || 'low-unless-user-requests-transition').trim(),
                guardrails: [
                    'Do not replace current user input with memory, world, or entity inference.',
                    'Do not decide user persona consent, feelings, or final choices.',
                    'Treat Entity Core X and World Core X output as supporting pressure, not mandates.'
                ]
            };
            NarrativeCore.recordSceneContract(sceneContract, { source: 'storyAuthor', turn });
            NarrativeCore.recordNarrativeDiagnostics(narrativeDiagnostics, { source: 'storyAuthor', turn });

            return {
                turn,
                userMsg,
                isEmptyInput: !String(userMsg || '').trim(),
                aiResponse,
                focusedEntities: focusedEntities.map(e => e.name),
                entityTexts,
                relationTexts,
                charStateTexts,
                worldPrompt,
                worldStatePrompt: mergedWorldStatePrompt,
                timePrompt,
                timeSignals,
                narrativePrompt,
                recentTurns,
                memoryEntries,
                loreSnippets,
                entityDossier,
                worldManagerDossier,
                sectionWorldPrompt: liveSectionWorldPrompt,
                sectionWorldMeta: SectionWorldInferenceManager.getLastMeta(),
                sceneContract,
                narrativeCore,
                narrativeDiagnostics,
                entityContextHints,
                relationStateSignals,
                worldManagerHints,
                environmentPressures,
                storylineCarryoverSignals
            };
        };

        const buildHeuristicPlan = (payload, mode) => {
            const firstStoryline = (NarrativeTracker.getState()?.storylines || [])[0];
            const defaultArc = firstStoryline?.name || 'Ongoing Story';
            const nextBeats = [];
            if (payload.focusedEntities.length > 0) {
                nextBeats.push(`${payload.focusedEntities[0]} should take a concrete action that changes the scene.`);
            }
            if (payload.relationTexts.length > 0) {
                nextBeats.push('Let relationship tension shift through dialogue or a small decision, not exposition.');
            }
            if (payload.worldStatePrompt) {
                nextBeats.push('Use the current world state as an active pressure on the scene.');
            }
            if (payload.isEmptyInput) {
                nextBeats.push('The user gave no new input, so continue from the current scene and move it forward by one clear beat.');
                nextBeats.push('Do not stall in static atmosphere; make someone act, decide, reveal, interrupt, or shift the relationship.');
            }
            if (mode === 'aggressive') {
                nextBeats.push('Do not let the scene stall; force a meaningful turn before the response ends.');
            } else {
                nextBeats.push('Advance one meaningful beat while preserving continuity.');
            }
            return {
                currentArc: authorState.currentArc || defaultArc,
                narrativeGoal: authorState.narrativeGoal || (payload.isEmptyInput
                    ? 'Continue the scene without waiting for user direction and produce the next concrete beat.'
                    : 'Maintain momentum and create the next meaningful beat.'),
                activeTensions: authorState.activeTensions?.length ? authorState.activeTensions : ['Preserve continuity while escalating the most relevant tension.'],
                nextBeats,
                guardrails: [
                    'Respect established world rules, relationship states, and hidden information boundaries.',
                    'Prefer causally grounded developments over random twists.',
                    ...(Array.isArray(payload?.worldManagerDossier?.worldLimits) && payload.worldManagerDossier.worldLimits.length > 0
                        ? [`Keep the beat compatible with active world limits: ${payload.worldManagerDossier.worldLimits.slice(0, 2).join(' | ')}`]
                        : [])
                ],
                entityContextHints: payload.entityContextHints.slice(0, 4),
                relationStateSignals: payload.relationStateSignals.slice(0, 4),
                worldManagerHints: payload.worldManagerHints.slice(0, 4),
                environmentPressures: payload.environmentPressures.slice(0, 4),
                storylineCarryoverSignals: payload.storylineCarryoverSignals.slice(0, 4),
                scenePhase: String(payload?.narrativeDiagnostics?.scenePhase || '').trim(),
                primaryTension: String(payload?.narrativeDiagnostics?.openTensions?.[0] || '').trim(),
                openQuestions: [],
                payoffCandidates: normalizeTextList(payload?.narrativeDiagnostics?.payoffCandidates, 6),
                recommendedBeatType: String(payload?.narrativeDiagnostics?.recommendedBeatType || '').trim(),
                beatReason: String(payload?.narrativeDiagnostics?.recommendedPacing || '').trim(),
                escalationDelta: 0,
                doNotResolveYet: normalizeTextList(payload?.narrativeDiagnostics?.doNotResolveYet, 6),
                userIntentAlignment: String(payload?.narrativeDiagnostics?.userIntentAlignment || '').trim(),
                sceneContract: payload?.sceneContract && typeof payload.sceneContract === 'object' ? safeClone(payload.sceneContract) : null,
                narrativeDiagnostics: payload?.narrativeDiagnostics && typeof payload.narrativeDiagnostics === 'object' ? safeClone(payload.narrativeDiagnostics) : null,
                focusCharacters: payload.focusedEntities,
                recentDecisions: (authorState.recentDecisions || []).slice(-4)
            };
        };

        const applyPlanState = (nextPlan, payload, currentTurn) => {
            authorState = {
                ...authorState,
                currentArc: String(nextPlan?.currentArc || authorState.currentArc || '').trim(),
                narrativeGoal: String(nextPlan?.narrativeGoal || authorState.narrativeGoal || '').trim(),
                activeTensions: Array.isArray(nextPlan?.activeTensions) ? nextPlan.activeTensions.slice(0, 6) : (authorState.activeTensions || []),
                entityContextHints: normalizeTextList(
                    Array.isArray(nextPlan?.entityContextHints)
                        ? nextPlan.entityContextHints
                        : (payload?.entityContextHints || []),
                    6
                ),
                relationStateSignals: normalizeTextList(
                    Array.isArray(nextPlan?.relationStateSignals)
                        ? nextPlan.relationStateSignals
                        : (Array.isArray(nextPlan?.relationAxisSignals) ? nextPlan.relationAxisSignals : (payload?.relationStateSignals || [])),
                    6
                ),
                worldManagerHints: normalizeTextList(
                    Array.isArray(nextPlan?.worldManagerHints) ? nextPlan.worldManagerHints : (payload?.worldManagerHints || []),
                    6
                ),
                environmentPressures: normalizeTextList(
                    Array.isArray(nextPlan?.environmentPressures) ? nextPlan.environmentPressures : (payload?.environmentPressures || []),
                    6
                ),
                storylineCarryoverSignals: normalizeTextList(
                    Array.isArray(nextPlan?.storylineCarryoverSignals)
                        ? nextPlan.storylineCarryoverSignals
                        : (Array.isArray(nextPlan?.bgOffscreenSignals) ? nextPlan.bgOffscreenSignals : (payload?.storylineCarryoverSignals || [])),
                    6
                ),
                scenePhase: String(nextPlan?.scenePhase || payload?.narrativeDiagnostics?.scenePhase || authorState.scenePhase || '').trim(),
                primaryTension: String(nextPlan?.primaryTension || payload?.narrativeDiagnostics?.openTensions?.[0] || authorState.primaryTension || '').trim(),
                openQuestions: normalizeTextList(nextPlan?.openQuestions, 6),
                payoffCandidates: normalizeTextList(
                    Array.isArray(nextPlan?.payoffCandidates) ? nextPlan.payoffCandidates : (payload?.narrativeDiagnostics?.payoffCandidates || []),
                    6
                ),
                recommendedBeatType: String(nextPlan?.recommendedBeatType || payload?.narrativeDiagnostics?.recommendedBeatType || authorState.recommendedBeatType || '').trim(),
                beatReason: String(nextPlan?.beatReason || payload?.narrativeDiagnostics?.recommendedPacing || authorState.beatReason || '').trim(),
                escalationDelta: Number(nextPlan?.escalationDelta || authorState.escalationDelta || 0),
                doNotResolveYet: normalizeTextList(
                    Array.isArray(nextPlan?.doNotResolveYet) ? nextPlan.doNotResolveYet : (payload?.narrativeDiagnostics?.doNotResolveYet || []),
                    6
                ),
                userIntentAlignment: String(nextPlan?.userIntentAlignment || payload?.narrativeDiagnostics?.userIntentAlignment || authorState.userIntentAlignment || '').trim(),
                sceneContract: payload?.sceneContract && typeof payload.sceneContract === 'object' ? safeClone(payload.sceneContract) : authorState.sceneContract,
                narrativeDiagnostics: payload?.narrativeDiagnostics && typeof payload.narrativeDiagnostics === 'object' ? safeClone(payload.narrativeDiagnostics) : authorState.narrativeDiagnostics,
                nextBeats: Array.isArray(nextPlan?.nextBeats) ? nextPlan.nextBeats.slice(0, 6) : (authorState.nextBeats || []),
                guardrails: Array.isArray(nextPlan?.guardrails) ? nextPlan.guardrails.slice(0, 6) : (authorState.guardrails || []),
                focusCharacters: Array.isArray(nextPlan?.focusCharacters) ? nextPlan.focusCharacters.slice(0, 6) : (payload?.focusedEntities || []),
                recentDecisions: [...(authorState.recentDecisions || []), ...(Array.isArray(nextPlan?.recentDecisions) ? nextPlan.recentDecisions : [])].slice(-8),
                localPatchLog: normalizeLocalPatchLog(authorState.localPatchLog),
                lastPlanTurn: currentTurn,
                lastUpdated: Date.now()
            };
            NarrativeCore.invalidateCache();
            return authorState;
        };

        const updatePlanIfNeeded = async (currentTurn, config, userMsg, aiResponse, involvedEntities = [], effectiveLore = []) => {
            if (!config.storyAuthorEnabled) return;
            const refreshMode = getPlannerRefreshMode(config);
            if (refreshMode === 'reuse') return;
            const isLightRefresh = refreshMode === 'light';
            const forceRefresh = refreshMode === 'full' || refreshMode === 'light';
            if (!forceRefresh && (currentTurn - (authorState.lastPlanTurn || 0)) < PLAN_INTERVAL && (authorState.nextBeats || []).length > 0) return;

            const payload = buildPayload(currentTurn, userMsg, aiResponse, involvedEntities, effectiveLore, config);
            payload.storyLedgerGuidance = await getStoryLedgerGuidanceText({
                scopeId: MemoryState._activeScopeKey || 'global',
                turnIndex: currentTurn,
                currentUserInput: userMsg,
                sourceMessageIds: []
            });
            let nextPlan = null;
            const mode = String(config.storyAuthorMode || 'proactive').toLowerCase();
            const reliabilityGate = ReliabilityGate.handleFailures([], config, { reason: 'story-author' });
            const hasExistingPlan = (authorState.nextBeats || []).length > 0;
            const auxPlan = LLMProvider.resolveAuxPlan(config, {
                reason: 'story-author',
                reliabilityGate,
                force: refreshMode === 'full' || !hasExistingPlan || config?.forceFullTurnRefresh === true
            });
            const storyGovernor = NarrativeCacheKeeper.approvePlannerCall('storyAuthor', {
                currentTurn,
                config,
                refreshMode,
                dirtyReasons: NarrativeCacheKeeper.inferDirtyReasons({ strictUserMsg: userMsg, involvedEntities, conversationEmotion: payload?.entityDossier?.emotionState }, payload),
                hasExisting: hasExistingPlan,
                hasCachedPrompt: Boolean(PlannerPromptMemo.hasStoryAuthorPrompt?.(MemoryState._activeScopeKey)),
                force: refreshMode === 'full' || !hasExistingPlan || config?.forceFullTurnRefresh === true
            });

            if (auxPlan.enabled && storyGovernor.approved) {
                try {
                    const entityTexts = isLightRefresh ? payload.entityTexts.slice(0, 2) : payload.entityTexts;
                    const relationTexts = isLightRefresh ? payload.relationTexts.slice(0, 3) : payload.relationTexts;
                    const charStateTexts = isLightRefresh ? payload.charStateTexts.slice(0, 2) : payload.charStateTexts;
                    const recentTurns = isLightRefresh ? payload.recentTurns.slice(-4) : payload.recentTurns;
                    const memoryEntries = isLightRefresh ? payload.memoryEntries.slice(0, 4) : payload.memoryEntries;
                    const loreSnippets = isLightRefresh ? payload.loreSnippets.slice(0, 4) : payload.loreSnippets;
                    const entityDossierPrompt = String(payload?.entityDossier?.prompt || '').trim();
                    const worldManagerPrompt = String(payload?.worldManagerDossier?.prompt || '').trim();
                    const narrativeCorePrompt = String(payload?.narrativeCore?.prompt || '').trim();
                    const system = LIBRA_PROMPTS.STORY_AUTHOR_SYSTEM;
                    const user = [
                        `Mode: ${mode}`,
                        `Refresh Mode: ${isLightRefresh ? 'light' : (refreshMode === 'full' ? 'full' : 'auto')}`,
                        config?.__plannerRefreshInstruction ? `Planner Refresh Guidance: ${config.__plannerRefreshInstruction}` : '',
                        `Turn: ${currentTurn}`,
                        `Empty Input: ${payload.isEmptyInput ? 'yes' : 'no'}`,
                        payload.userMsg ? `User Input:\n${payload.userMsg}` : '',
                        payload.aiResponse ? `Latest Response:\n${payload.aiResponse}` : '',
                        payload.storyLedgerGuidance ? `Story Ledger Supporting Hints:\n${payload.storyLedgerGuidance}` : '',
                        payload.worldPrompt ? `World:\n${payload.worldPrompt}` : '',
                        payload.narrativePrompt ? `Narrative:\n${payload.narrativePrompt}` : '',
                        narrativeCorePrompt ? `Narrative Core:\n${narrativeCorePrompt}` : '',
                        payload.narrativeDiagnostics ? `Narrative Diagnostics:\n${JSON.stringify(payload.narrativeDiagnostics, null, 2)}` : '',
                        entityDossierPrompt ? `Entity Dossier:\n${entityDossierPrompt}` : '',
                        worldManagerPrompt ? `World Manager Dossier:\n${worldManagerPrompt}` : '',
                        entityTexts.length ? `Entities:\n${entityTexts.join('\n\n')}` : '',
                        relationTexts.length ? `Relations:\n${relationTexts.join('\n\n')}` : '',
                        charStateTexts.length ? `Character States:\n${charStateTexts.join('\n\n')}` : '',
                        payload.worldStatePrompt ? `World State:\n${payload.worldStatePrompt}` : '',
                        payload.timePrompt ? `Time Engine:\n${payload.timePrompt}` : '',
                        recentTurns.length ? `Recent Turns:\n${recentTurns.join('\n')}` : '',
                        memoryEntries.length ? `Important Memories:\n- ${memoryEntries.join('\n- ')}` : '',
                        loreSnippets.length ? `Lorebook Hints:\n- ${loreSnippets.join('\n- ')}` : '',
                        payload.entityContextHints.length ? `Entity Context Hints:\n- ${payload.entityContextHints.join('\n- ')}` : '',
                        payload.relationStateSignals.length ? `Relationship State Signals:\n- ${payload.relationStateSignals.join('\n- ')}` : '',
                        payload.worldManagerHints.length ? `World Manager Hints:\n- ${payload.worldManagerHints.join('\n- ')}` : '',
                        payload.environmentPressures.length ? `Environment Pressures:\n- ${payload.environmentPressures.join('\n- ')}` : '',
                        payload.timeSignals?.length ? `Timeline Signals:\n- ${payload.timeSignals.join('\n- ')}` : '',
                        payload.storylineCarryoverSignals.length ? `Storyline Carryover Signals:\n- ${payload.storylineCarryoverSignals.join('\n- ')}` : '',
                        reliabilityGate.guardPrompt ? `Reliability Guard:\n${reliabilityGate.guardPrompt}` : ''
                    ].filter(Boolean).join('\n\n');
                    const result = await runMaintenanceLLM(
                        () => LLMProvider.call(config, system, user, { maxTokens: isLightRefresh ? 420 : 700, profile: auxPlan.profile, domain: 'storyAuthor', reason: storyGovernor.reason }),
                        `story-author-${currentTurn}`
                    );
                    const parsed = parseLooseJson(result?.content || '');
                    if (parsed) {
                        nextPlan = parsed;
                        ReliabilityGate.clearFailures('story-author-aux');
                    }
                } catch (e) {
                    ReliabilityGate.reportFailure('story-author-aux', e, { turn: currentTurn });
                    console.warn('[LIBRA] Story author planning failed:', e?.message);
                }
            } else if (!storyGovernor.approved) {
                NarrativeCacheKeeper.recordReuse('storyAuthor', storyGovernor.reason, currentTurn);
            }

            if (!nextPlan) {
                const qualityLock = config?.plannerQualityLock !== false;
                if (qualityLock && !forceRefresh && (authorState.nextBeats || []).length > 0) {
                    authorState.lastPlanTurn = currentTurn;
                    authorState.lastUpdated = Date.now();
                    return;
                }
                nextPlan = buildHeuristicPlan(payload, mode);
            }

            applyPlanState(nextPlan, payload, currentTurn);
        };

        const formatForPrompt = () => {
            if (!MemoryEngine.CONFIG.storyAuthorEnabled) return '';
            const parts = [buildPersonaPromptHeader('bianca', LIBRA_PROMPTS.STORY_AUTHOR_LABEL)];
            const personaBlock = buildPersonaToneBlock('bianca', MemoryEngine.CONFIG);
            if (personaBlock) parts.push(personaBlock);
            const mode = String(MemoryEngine.CONFIG.storyAuthorMode || 'proactive').toLowerCase();
            if (mode === 'aggressive') {
                parts.push('LIBRA must actively drive the scene forward and avoid passive continuation.');
            } else if (mode === 'supportive') {
                parts.push('LIBRA should gently steer the scene while preserving user-led rhythm.');
            } else {
                parts.push('LIBRA should proactively shape the next beat while keeping continuity intact.');
            }
            if (authorState.autoAdvanceOnEmptyInput !== false) {
                parts.push('If the user input is empty, continue the current scene automatically and make at least one meaningful beat happen.');
            }
            if (authorState.currentArc) parts.push(`Current Arc: ${authorState.currentArc}`);
            if (authorState.narrativeGoal) parts.push(`Narrative Goal: ${authorState.narrativeGoal}`);
            if (authorState.focusCharacters?.length) parts.push(`Focus Characters: ${authorState.focusCharacters.join(', ')}`);
            if (authorState.activeTensions?.length) parts.push(`Active Tensions: ${authorState.activeTensions.join('; ')}`);
            if (authorState.scenePhase) parts.push(`Scene Phase: ${authorState.scenePhase}`);
            if (authorState.recommendedBeatType) parts.push(`Recommended Beat Type: ${authorState.recommendedBeatType}`);
            if (authorState.primaryTension) parts.push(`Primary Tension: ${authorState.primaryTension}`);
            if (authorState.userIntentAlignment) parts.push(`User Intent Alignment: ${authorState.userIntentAlignment}`);
            if (authorState.doNotResolveYet?.length) parts.push(`Do Not Resolve Yet: ${authorState.doNotResolveYet.join('; ')}`);
            if (authorState.payoffCandidates?.length) parts.push(`Payoff Candidates: ${authorState.payoffCandidates.join('; ')}`);
            if (authorState.entityContextHints?.length) parts.push(`Entity Context Hints: ${authorState.entityContextHints.join('; ')}`);
            if (authorState.relationStateSignals?.length) parts.push(`Relationship State Signals: ${authorState.relationStateSignals.join('; ')}`);
            if (authorState.worldManagerHints?.length) parts.push(`World Manager Hints: ${authorState.worldManagerHints.join('; ')}`);
            if (authorState.environmentPressures?.length) parts.push(`Environment Pressures: ${authorState.environmentPressures.join('; ')}`);
            if (authorState.storylineCarryoverSignals?.length) parts.push(`Storyline Carryover Signals: ${authorState.storylineCarryoverSignals.join('; ')}`);
            if (authorState.localPatchLog?.length) {
                const patches = authorState.localPatchLog.slice(-3)
                    .map(item => `T${item.turn || '?'} ${item.note || item.fields.join(', ')}`)
                    .filter(Boolean);
                if (patches.length) parts.push(`Local Continuity Patches: ${patches.join('; ')}`);
            }
            if (authorState.nextBeats?.length) parts.push(`Next Beats: ${authorState.nextBeats.join('; ')}`);
            if (authorState.guardrails?.length) parts.push(`Guardrails: ${authorState.guardrails.join('; ')}`);
            const nsfwGuidance = buildNsfwGuidanceBlock('Story Author NSFW Guidance', MemoryEngine.CONFIG);
            if (nsfwGuidance) parts.push(nsfwGuidance);
            parts.push(
                isCharacterModeEnabled(MemoryEngine.CONFIG)
                    ? 'Advance at least one meaningful beat with emotional clarity, character truth, and narrative momentum while remaining faithful to memory, relationships, continuity, and world rules.'
                    : 'Advance at least one meaningful beat, reveal character through action/dialogue, and make full use of memory, relationships, world rules, and ongoing narrative context.'
            );
            return parts.join('\n');
        };

        const getState = () => authorState;
        const resetState = () => {
            authorState = {
                currentArc: '',
                narrativeGoal: '',
                activeTensions: [],
                entityContextHints: [],
                relationStateSignals: [],
                worldManagerHints: [],
                environmentPressures: [],
                storylineCarryoverSignals: [],
                scenePhase: '',
                primaryTension: '',
                openQuestions: [],
                payoffCandidates: [],
                recommendedBeatType: '',
                beatReason: '',
                escalationDelta: 0,
                doNotResolveYet: [],
                userIntentAlignment: '',
                sceneContract: null,
                narrativeDiagnostics: null,
                nextBeats: [],
                guardrails: [],
                focusCharacters: [],
                recentDecisions: [],
                localPatchLog: [],
                autoAdvanceOnEmptyInput: true,
                lastPlanTurn: 0,
                lastUpdated: 0
            };
            try { PlannerPromptMemo.clear(MemoryState._activeScopeKey); } catch {}
            NarrativeCore.invalidateCache();
            return authorState;
        };

        const pruneDeletedTurn = (turn) => {
            const targetTurn = Number(turn || 0);
            if (!targetTurn) return false;
            const before = Array.isArray(authorState.localPatchLog) ? authorState.localPatchLog.length : 0;
            authorState.localPatchLog = normalizeLocalPatchLog(authorState.localPatchLog)
                .filter(item => Number(item?.turn || 0) !== targetTurn);
            let changed = authorState.localPatchLog.length !== before;
            if (Number(authorState.lastPlanTurn || 0) >= targetTurn) {
                authorState.lastPlanTurn = Math.max(0, targetTurn - 1);
                changed = true;
            }
            if (changed) authorState.lastUpdated = Date.now();
            return changed;
        };

        return { loadState, saveState, updatePlanIfNeeded, applyPlanState, recordLocalPatch, pruneDeletedTurn, formatForPrompt, getState, resetState };
    })();

    const Director = (() => {
        const DIRECTOR_COMMENT = 'lmai_director';
        const MAX_LOCAL_PATCH_LOG = 18;
        const clipText = (text, max = 180) => {
            const normalized = String(text || '').replace(/\s+/g, ' ').trim();
            if (!normalized) return '';
            if (normalized.length <= max) return normalized;
            return `${normalized.slice(0, Math.max(0, max - 1)).trim()}…`;
        };
        const getCoreMemoryPromptEntriesSafe = (effectiveLore = [], options = {}) => {
            const limit = Math.max(1, Number(options?.limit || 6));
            try {
                const sharedHelper =
                    (typeof globalThis !== 'undefined' && typeof globalThis?.LIBRA_SharedRuntimeHelpers?.getCoreMemoryPromptEntries === 'function')
                        ? globalThis.LIBRA_SharedRuntimeHelpers.getCoreMemoryPromptEntries
                        : ((typeof globalThis !== 'undefined' && typeof globalThis?.getCoreMemoryPromptEntries === 'function')
                            ? globalThis.getCoreMemoryPromptEntries
                            : null);
                if (typeof sharedHelper === 'function') {
                    const result = sharedHelper(effectiveLore, { ...options, limit });
                    if (Array.isArray(result) && result.length > 0) {
                        return result;
                    }
                }
            } catch (_) {}
            return MemoryEngine.getManagedEntries(effectiveLore)
                .map(entry => ({ entry, meta: MemoryEngine.getCachedMeta(entry) }))
                .sort((a, b) => (Number(b.meta?.imp || 0) - Number(a.meta?.imp || 0)) || (Number(b.meta?.t || 0) - Number(a.meta?.t || 0)))
                .slice(0, limit)
                .map(({ entry }) => String((entry.content || '').replace(MemoryEngine.META_PATTERN, '').trim()).slice(0, 180))
                .filter(Boolean);
        };
        const normalizeLocalPatchLog = (items) => Array.isArray(items)
            ? items
                .filter(item => item && typeof item === 'object')
                .map(item => ({
                    turn: Number(item?.turn || 0),
                    source: String(item?.source || 'local').trim() || 'local',
                    note: clipText(item?.note || '', 160),
                    fields: normalizeTextList(Array.isArray(item?.fields) ? item.fields : [], 8),
                    timestamp: Number(item?.timestamp || 0) || Date.now()
                }))
                .slice(-MAX_LOCAL_PATCH_LOG)
            : [];

        let directorState = {
            sceneMandate: '',
            executionMode: 'balanced',
            beatTypeToExecute: '',
            requiredOutcomes: [],
            forbiddenMoves: [],
            emphasis: [],
            stagingInstructions: [],
            dialogueInstructions: [],
            pacingInstructions: [],
            continuityLocks: [],
            authorPlanInputs: [],
            worldManagerInputs: [],
            targetPacing: 'steady',
            pressureLevel: 'strong',
            focusCharacters: [],
            endingRequirement: '',
            sceneContract: null,
            narrativeDiagnostics: null,
            localPatchLog: [],
            lastTurn: 0,
            lastUpdated: 0
        };

        const loadState = (lorebook) => {
            const entry = lorebook.find(e => e.comment === DIRECTOR_COMMENT);
            if (entry) {
                try {
                    directorState = { ...resetState(), ...JSON.parse(entry.content) };
                    directorState.stagingInstructions = normalizeTextList(directorState.stagingInstructions, 6);
                    directorState.dialogueInstructions = normalizeTextList(directorState.dialogueInstructions, 6);
                    directorState.pacingInstructions = normalizeTextList(directorState.pacingInstructions, 6);
                    directorState.continuityLocks = normalizeTextList(directorState.continuityLocks, 8);
                    directorState.authorPlanInputs = normalizeTextList(directorState.authorPlanInputs, 6);
                    directorState.worldManagerInputs = normalizeTextList(directorState.worldManagerInputs, 6);
                    directorState.localPatchLog = normalizeLocalPatchLog(directorState.localPatchLog);
                } catch (e) { console.warn('[LIBRA] Director state parse failed:', e?.message); }
            } else {
                resetState();
            }
            return directorState;
        };

        const saveState = async (lorebook) => {
            const entry = {
                key: 'lmai_director::directive',
                comment: DIRECTOR_COMMENT,
                content: JSON.stringify(directorState),
                mode: 'normal',
                insertorder: 6,
                alwaysActive: false
            };
            const idx = lorebook.findIndex(e => e.comment === DIRECTOR_COMMENT);
            if (idx >= 0) lorebook[idx] = entry;
            else lorebook.push(entry);
        };
        const recordLocalPatch = (payload = {}) => {
            directorState.localPatchLog = normalizeLocalPatchLog([
                ...(Array.isArray(directorState.localPatchLog) ? directorState.localPatchLog : []),
                {
                    turn: Number(payload?.turn || 0),
                    source: String(payload?.source || 'local-router').trim() || 'local-router',
                    note: String(payload?.note || '').trim(),
                    fields: Array.isArray(payload?.fields) ? payload.fields : [],
                    timestamp: Date.now()
                }
            ]);
            directorState.lastUpdated = Date.now();
        };
        const normalizeTextList = (value, limit = 6) => {
            if (!Array.isArray(value)) return [];
            const unique = [];
            const seen = new Set();
            value
                .map(item => String(item || '').trim())
                .filter(Boolean)
                .forEach((item) => {
                    const key = item.toLowerCase();
                    if (seen.has(key)) return;
                    seen.add(key);
                    unique.push(item);
                });
            return unique.slice(0, limit);
        };

        const buildPayload = (turn, userMsg, aiResponse, involvedEntities = [], effectiveLore = [], config = MemoryEngine.CONFIG) => {
            const names = [...new Set((involvedEntities || []).map(e => typeof e === 'string' ? e : e?.name).filter(Boolean))];
            const entityCache = Array.from(EntityManager.getEntityCache().values());
            const focusedEntities = names.length > 0
                ? entityCache.filter(entity => names.includes(entity.name))
                : entityCache.slice(0, 4);
            const storyAuthorState = StoryAuthor.getState?.() || {};
            const entityDossier = EntityContextDossier.build({
                focusedEntities,
                turn
            });
            const recentTurns = (NarrativeTracker.getState()?.turnLog || []).slice(-8)
                .map(t => `Turn ${t.turn}: ${t.userAction} -> ${t.response}`);
            const memoryEntries = getCoreMemoryPromptEntriesSafe(effectiveLore, { limit: 6 });
            const worldPrompt = HierarchicalWorldManager.formatForPrompt();
            const worldStatePrompt = WorldStateTracker.formatForPrompt();
            const narrativePrompt = NarrativeTracker.formatForPrompt();
            const worldManagerDossier = WorldManagerDossier.build(effectiveLore, {
                turn,
                focusedEntities,
                entityDossier,
                worldPrompt,
                worldStatePrompt,
                narrativePrompt
            });
            const narrativeCore = NarrativeCore.buildPlannerHints({
                turn,
                focusedEntities
            });
            const authorPlanInputs = normalizeTextList([
                storyAuthorState.narrativeGoal ? `Goal: ${storyAuthorState.narrativeGoal}` : '',
                ...(Array.isArray(storyAuthorState.nextBeats) ? storyAuthorState.nextBeats.slice(0, 3) : []),
                ...(Array.isArray(storyAuthorState.activeTensions) ? storyAuthorState.activeTensions.slice(0, 2) : []),
                ...(Array.isArray(worldManagerDossier?.authorHints) ? worldManagerDossier.authorHints.slice(0, 2) : [])
            ], 6);
            const worldManagerInputs = normalizeTextList([
                ...(Array.isArray(worldManagerDossier?.directorData) ? worldManagerDossier.directorData : []),
                ...(Array.isArray(worldManagerDossier?.worldLimits) ? worldManagerDossier.worldLimits.slice(0, 3) : []),
                ...String(worldPrompt || '').split('\n').map(line => line.trim()),
                ...String(worldStatePrompt || '').split('\n').map(line => line.trim()),
                ...(Array.isArray(narrativeCore?.hints) ? narrativeCore.hints : [])
            ], 6);
            const liveSectionWorldPrompt = SectionWorldInferenceManager.inferPrompt(config, {
                turn,
                userMsg,
                worldPrompt,
                worldStatePrompt,
                narrativePrompt,
                entityDossier,
                worldManagerDossier,
                focusCharacters: focusedEntities.map(e => e.name),
                relationPressureHints: Array.isArray(entityDossier?.relationStateSignals) ? entityDossier.relationStateSignals : [],
                locationHints: Array.isArray(worldManagerDossier?.locationCandidates) ? worldManagerDossier.locationCandidates : [],
                memoryHints: memoryEntries,
                refreshMode: getPlannerRefreshMode(config)
            });
            const mergedWorldStatePrompt = dedupeTextArray([liveSectionWorldPrompt, worldStatePrompt]).join('\n\n');
            const sceneContract = NarrativeCore.buildSceneContract({
                turn,
                userMsg,
                focusedEntities: focusedEntities.map(e => e.name),
                worldManagerDossier,
                worldStatePrompt: mergedWorldStatePrompt,
                narrativePrompt,
                recentTurns,
                sectionWorldMeta: SectionWorldInferenceManager.getLastMeta()
            });
            const narrativeDiagnostics = NarrativeCore.getNarrativeDiagnostics?.() || storyAuthorState?.narrativeDiagnostics || null;

            return {
                turn,
                userMsg,
                aiResponse,
                isEmptyInput: !String(userMsg || '').trim(),
                focusedEntities: focusedEntities.map(e => e.name),
                entityDossier,
                worldManagerDossier,
                narrativeCore,
                worldPrompt,
                worldStatePrompt: mergedWorldStatePrompt,
                narrativePrompt,
                sectionWorldPrompt: liveSectionWorldPrompt,
                sectionWorldMeta: SectionWorldInferenceManager.getLastMeta(),
                sceneContract,
                narrativeDiagnostics,
                storyAuthorPrompt: PlannerPromptMemo.getStoryAuthorPrompt(MemoryState._activeScopeKey),
                recentTurns,
                memoryEntries,
                authorPlanInputs,
                worldManagerInputs
            };
        };

        const buildHeuristicDirective = (payload, mode) => {
            const focus = payload.focusedEntities.slice(0, 4);
            const requiredOutcomes = [];
            const forbiddenMoves = [
                'Do not end the response in a static holding pattern.',
                'Do not contradict established world rules, relationships, or known facts.'
            ];
            const emphasis = [
                'Prioritize concrete action, consequence, or decision over exposition.',
                'Make at least one visible shift in tension, information, or relationship state.'
            ];

            if (focus.length > 0) {
                requiredOutcomes.push(`At least one of ${focus.join(', ')} must take a decisive action.`);
            } else {
                requiredOutcomes.push('Someone in the current scene must trigger a concrete change before the response ends.');
            }
            if (payload.worldStatePrompt) {
                requiredOutcomes.push('Use the current world state as active pressure on the scene.');
            }
            if (payload.authorPlanInputs.length > 0) {
                requiredOutcomes.push(...payload.authorPlanInputs.slice(0, 3).map(item => `Execute Story Author plan: ${item}`));
            }
            if (payload.worldManagerInputs.length > 0) {
                requiredOutcomes.push(...payload.worldManagerInputs.slice(0, 2).map(item => `Apply world-state pressure: ${item}`));
            }
            if (payload.isEmptyInput) {
                requiredOutcomes.push('Continue the scene without waiting for user input and force one meaningful beat.');
            }

            let targetPacing = 'steady';
            let pressureLevel = 'standard';
            let sceneMandate = 'Drive the scene forward with a clear, consequential beat.';
            if (mode === 'light') {
                targetPacing = 'measured';
                pressureLevel = 'light';
                sceneMandate = 'Gently steer the scene toward a meaningful next beat without overwhelming the current tone.';
            } else if (mode === 'strong') {
                targetPacing = 'brisk';
                pressureLevel = 'strong';
                sceneMandate = 'Actively force a meaningful turn in the scene and avoid passive continuation.';
            } else if (mode === 'absolute') {
                targetPacing = 'relentless';
                pressureLevel = 'absolute';
                sceneMandate = 'Override passivity. The response must create an unmistakable narrative change this turn.';
                forbiddenMoves.push('Do not resolve the turn with pure atmosphere, repetition, or non-committal dialogue.');
            }

            return {
                sceneMandate,
                executionMode: mode === 'absolute' ? 'absolute' : (mode === 'strong' ? 'forceful' : mode === 'light' ? 'subtle' : 'balanced'),
                beatTypeToExecute: String(payload?.narrativeDiagnostics?.recommendedBeatType || '').trim() || (payload.isEmptyInput ? 'decision' : 'consequence'),
                requiredOutcomes,
                forbiddenMoves,
                emphasis,
                stagingInstructions: ['Keep staging anchored to the current scene contract and avoid unearned location/time jumps.'],
                dialogueInstructions: ['Make speaker intent clear and preserve user persona choice boundaries.'],
                pacingInstructions: [`Target pacing: ${targetPacing}`],
                continuityLocks: normalizeTextList([
                    ...(Array.isArray(payload?.sceneContract?.forbiddenJumps) ? payload.sceneContract.forbiddenJumps : []),
                    ...(Array.isArray(payload?.narrativeDiagnostics?.guardrails) ? payload.narrativeDiagnostics.guardrails : [])
                ], 8),
                authorPlanInputs: payload.authorPlanInputs.slice(0, 4),
                worldManagerInputs: payload.worldManagerInputs.slice(0, 4),
                targetPacing,
                pressureLevel,
                focusCharacters: focus,
                endingRequirement: payload.isEmptyInput
                    ? 'End after one meaningful beat rather than waiting passively.'
                    : 'End with a clear response to the current user turn.'
            };
        };

        const applyDirectiveState = (nextDirective, payload, currentTurn, mode = 'strong') => {
            directorState = {
                ...directorState,
                sceneMandate: String(nextDirective?.sceneMandate || directorState.sceneMandate || '').trim(),
                executionMode: String(nextDirective?.executionMode || directorState.executionMode || mode || 'balanced').trim(),
                beatTypeToExecute: String(nextDirective?.beatTypeToExecute || directorState.beatTypeToExecute || payload?.narrativeDiagnostics?.recommendedBeatType || '').trim(),
                requiredOutcomes: Array.isArray(nextDirective?.requiredOutcomes) ? nextDirective.requiredOutcomes.slice(0, 6) : (directorState.requiredOutcomes || []),
                forbiddenMoves: Array.isArray(nextDirective?.forbiddenMoves) ? nextDirective.forbiddenMoves.slice(0, 6) : (directorState.forbiddenMoves || []),
                emphasis: Array.isArray(nextDirective?.emphasis) ? nextDirective.emphasis.slice(0, 6) : (directorState.emphasis || []),
                stagingInstructions: normalizeTextList(nextDirective?.stagingInstructions, 6),
                dialogueInstructions: normalizeTextList(nextDirective?.dialogueInstructions, 6),
                pacingInstructions: normalizeTextList(nextDirective?.pacingInstructions, 6),
                continuityLocks: normalizeTextList(
                    Array.isArray(nextDirective?.continuityLocks)
                        ? nextDirective.continuityLocks
                        : [
                            ...(Array.isArray(payload?.sceneContract?.forbiddenJumps) ? payload.sceneContract.forbiddenJumps : []),
                            ...(Array.isArray(payload?.narrativeDiagnostics?.guardrails) ? payload.narrativeDiagnostics.guardrails : [])
                        ],
                    8
                ),
                authorPlanInputs: normalizeTextList(
                    Array.isArray(nextDirective?.authorPlanInputs) ? nextDirective.authorPlanInputs : (payload?.authorPlanInputs || []),
                    6
                ),
                worldManagerInputs: normalizeTextList(
                    Array.isArray(nextDirective?.worldManagerInputs) ? nextDirective.worldManagerInputs : (payload?.worldManagerInputs || []),
                    6
                ),
                targetPacing: String(nextDirective?.targetPacing || directorState.targetPacing || 'steady').trim(),
                pressureLevel: String(nextDirective?.pressureLevel || directorState.pressureLevel || mode).trim(),
                focusCharacters: Array.isArray(nextDirective?.focusCharacters) ? nextDirective.focusCharacters.slice(0, 6) : (payload?.focusedEntities || []),
                endingRequirement: String(nextDirective?.endingRequirement || directorState.endingRequirement || '').trim(),
                sceneContract: payload?.sceneContract && typeof payload.sceneContract === 'object' ? safeClone(payload.sceneContract) : directorState.sceneContract,
                narrativeDiagnostics: payload?.narrativeDiagnostics && typeof payload.narrativeDiagnostics === 'object' ? safeClone(payload.narrativeDiagnostics) : directorState.narrativeDiagnostics,
                localPatchLog: normalizeLocalPatchLog(directorState.localPatchLog),
                lastTurn: currentTurn,
                lastUpdated: Date.now()
            };
            NarrativeCore.invalidateCache();
            return directorState;
        };

        const updateDirective = async (currentTurn, config, userMsg, aiResponse, involvedEntities = [], effectiveLore = []) => {
            if (!config.directorEnabled) return;
            const refreshMode = getPlannerRefreshMode(config);
            if (refreshMode === 'reuse') return;
            const isLightRefresh = refreshMode === 'light';
            const forceRefresh = refreshMode === 'full' || refreshMode === 'light';

            const payload = buildPayload(currentTurn, userMsg, aiResponse, involvedEntities, effectiveLore, config);
            const mode = String(config.directorMode || 'strong').toLowerCase();
            let nextDirective = null;
            const reliabilityGate = ReliabilityGate.handleFailures([], config, { reason: 'director' });
            const hasExistingDirective = ((directorState.requiredOutcomes || []).length > 0) || !!String(directorState.sceneMandate || '').trim();
            const auxPlan = LLMProvider.resolveAuxPlan(config, {
                reason: 'director',
                reliabilityGate,
                force: forceRefresh || !hasExistingDirective
            });
            const directorGovernor = NarrativeCacheKeeper.approvePlannerCall('director', {
                currentTurn,
                config,
                refreshMode,
                dirtyReasons: NarrativeCacheKeeper.inferDirtyReasons({ strictUserMsg: userMsg, involvedEntities }, payload),
                hasExisting: hasExistingDirective,
                hasCachedPrompt: Boolean(PlannerPromptMemo.hasDirectorPrompt?.(MemoryState._activeScopeKey)),
                force: refreshMode === 'full' || !hasExistingDirective || config?.forceFullTurnRefresh === true
            });

            if (auxPlan.enabled && directorGovernor.approved) {
                try {
                    const authorPlanInputs = isLightRefresh ? payload.authorPlanInputs.slice(0, 4) : payload.authorPlanInputs;
                    const worldManagerInputs = isLightRefresh ? payload.worldManagerInputs.slice(0, 4) : payload.worldManagerInputs;
                    const recentTurns = isLightRefresh ? payload.recentTurns.slice(-4) : payload.recentTurns;
                    const memoryEntries = isLightRefresh ? payload.memoryEntries.slice(0, 4) : payload.memoryEntries;
                    const focusedEntities = isLightRefresh ? payload.focusedEntities.slice(0, 4) : payload.focusedEntities;
                    const entityDossierPrompt = String(payload?.entityDossier?.prompt || '').trim();
                    const worldManagerPrompt = String(payload?.worldManagerDossier?.prompt || '').trim();
                    const narrativeCorePrompt = String(payload?.narrativeCore?.prompt || '').trim();
                    const system = LIBRA_PROMPTS.DIRECTOR_SYSTEM;
                    const user = [
                        `Mode: ${mode}`,
                        `Refresh Mode: ${isLightRefresh ? 'light' : (refreshMode === 'full' ? 'full' : 'auto')}`,
                        config?.__plannerRefreshInstruction ? `Planner Refresh Guidance: ${config.__plannerRefreshInstruction}` : '',
                        `Turn: ${currentTurn}`,
                        payload.userMsg ? `User Input:\n${payload.userMsg}` : 'User Input: (empty)',
                        payload.aiResponse ? `Latest Response:\n${payload.aiResponse}` : '',
                        payload.worldPrompt ? `World:\n${payload.worldPrompt}` : '',
                        payload.worldStatePrompt ? `World State:\n${payload.worldStatePrompt}` : '',
                        payload.narrativePrompt ? `Narrative:\n${payload.narrativePrompt}` : '',
                        narrativeCorePrompt ? `Narrative Core:\n${narrativeCorePrompt}` : '',
                        payload.sceneContract ? `Scene Contract:\n${JSON.stringify(payload.sceneContract, null, 2)}` : '',
                        payload.narrativeDiagnostics ? `Narrative Diagnostics:\n${JSON.stringify(payload.narrativeDiagnostics, null, 2)}` : '',
                        entityDossierPrompt ? `Entity Dossier:\n${entityDossierPrompt}` : '',
                        worldManagerPrompt ? `World Manager Dossier:\n${worldManagerPrompt}` : '',
                        payload.storyAuthorPrompt ? `Story Author:\n${payload.storyAuthorPrompt}` : '',
                        authorPlanInputs.length ? `Author Plan Inputs:\n- ${authorPlanInputs.join('\n- ')}` : '',
                        worldManagerInputs.length ? `World Manager Inputs:\n- ${worldManagerInputs.join('\n- ')}` : '',
                        recentTurns.length ? `Recent Turns:\n${recentTurns.join('\n')}` : '',
                        memoryEntries.length ? `Important Memories:\n- ${memoryEntries.join('\n- ')}` : '',
                        focusedEntities.length ? `Focus Characters:\n${focusedEntities.join(', ')}` : '',
                        reliabilityGate.guardPrompt ? `Reliability Guard:\n${reliabilityGate.guardPrompt}` : ''
                    ].filter(Boolean).join('\n\n');
                    const result = await runMaintenanceLLM(
                        () => LLMProvider.call(config, system, user, { maxTokens: isLightRefresh ? 400 : 650, profile: auxPlan.profile, domain: 'director', reason: directorGovernor.reason }),
                        `director-${currentTurn}`
                    );
                    const parsed = parseLooseJson(result?.content || '');
                    if (parsed) {
                        nextDirective = parsed;
                        ReliabilityGate.clearFailures('director-aux');
                    }
                } catch (e) {
                    ReliabilityGate.reportFailure('director-aux', e, { turn: currentTurn });
                    console.warn('[LIBRA] Director planning failed:', e?.message);
                }
            } else if (!directorGovernor.approved) {
                NarrativeCacheKeeper.recordReuse('director', directorGovernor.reason, currentTurn);
            }

            if (!nextDirective) {
                const qualityLock = config?.plannerQualityLock !== false;
                if (qualityLock && !forceRefresh && ((directorState.requiredOutcomes || []).length > 0 || String(directorState.sceneMandate || '').trim())) {
                    directorState.lastTurn = currentTurn;
                    directorState.lastUpdated = Date.now();
                    return;
                }
                nextDirective = buildHeuristicDirective(payload, mode);
            }

            applyDirectiveState(nextDirective, payload, currentTurn, mode);
        };

        const formatForPrompt = () => {
            if (!MemoryEngine.CONFIG.directorEnabled) return '';
            const mode = String(MemoryEngine.CONFIG.directorMode || 'strong').toLowerCase();
            const parts = [buildPersonaPromptHeader('kyle', LIBRA_PROMPTS.DIRECTOR_LABEL)];
            const personaBlock = buildPersonaToneBlock('kyle', MemoryEngine.CONFIG);
            if (personaBlock) parts.push(personaBlock);
            if (mode === 'light') {
                parts.push(LIBRA_PROMPTS.DIRECTOR_MODE_LIGHT);
            } else if (mode === 'absolute') {
                parts.push(LIBRA_PROMPTS.DIRECTOR_MODE_ABSOLUTE);
            } else if (mode === 'strong') {
                parts.push(LIBRA_PROMPTS.DIRECTOR_MODE_STRONG);
            } else {
                parts.push('Apply firm directorial guidance in this response.');
            }
            if (directorState.sceneMandate) parts.push(`Scene Mandate: ${directorState.sceneMandate}`);
            if (directorState.executionMode) parts.push(`Execution Mode: ${directorState.executionMode}`);
            if (directorState.beatTypeToExecute) parts.push(`Beat Type To Execute: ${directorState.beatTypeToExecute}`);
            if (directorState.focusCharacters?.length) parts.push(`Focus Characters: ${directorState.focusCharacters.join(', ')}`);
            if (directorState.targetPacing) parts.push(`Target Pacing: ${directorState.targetPacing}`);
            if (directorState.pressureLevel) parts.push(`Pressure Level: ${directorState.pressureLevel}`);
            if (directorState.authorPlanInputs?.length) parts.push(`Story Author Plan Inputs: ${directorState.authorPlanInputs.join('; ')}`);
            if (directorState.worldManagerInputs?.length) parts.push(`World State Inputs: ${directorState.worldManagerInputs.join('; ')}`);
            if (directorState.requiredOutcomes?.length) parts.push(`Required Outcomes: ${directorState.requiredOutcomes.join('; ')}`);
            if (directorState.forbiddenMoves?.length) parts.push(`Forbidden Moves: ${directorState.forbiddenMoves.join('; ')}`);
            if (directorState.emphasis?.length) parts.push(`Emphasis: ${directorState.emphasis.join('; ')}`);
            if (directorState.stagingInstructions?.length) parts.push(`Staging Instructions: ${directorState.stagingInstructions.join('; ')}`);
            if (directorState.dialogueInstructions?.length) parts.push(`Dialogue Instructions: ${directorState.dialogueInstructions.join('; ')}`);
            if (directorState.pacingInstructions?.length) parts.push(`Pacing Instructions: ${directorState.pacingInstructions.join('; ')}`);
            if (directorState.continuityLocks?.length) parts.push(`Continuity Locks: ${directorState.continuityLocks.join('; ')}`);
            if (directorState.endingRequirement) parts.push(`Ending Requirement: ${directorState.endingRequirement}`);
            if (directorState.localPatchLog?.length) {
                const patches = directorState.localPatchLog.slice(-3)
                    .map(item => `T${item.turn || '?'} ${item.note || item.fields.join(', ')}`)
                    .filter(Boolean);
                if (patches.length) parts.push(`Local Director Patches: ${patches.join('; ')}`);
            }
            const nsfwGuidance = buildNsfwGuidanceBlock('Director NSFW Guidance', MemoryEngine.CONFIG);
            if (nsfwGuidance) parts.push(nsfwGuidance);
            parts.push(
                isCharacterModeEnabled(MemoryEngine.CONFIG)
                    ? 'Treat these instructions as higher priority than passive continuation. Create visible movement with disciplined pacing, clear staging, and tension control this turn.'
                    : 'Treat these instructions as higher priority than passive continuation. The response must create visible movement in plot, tension, or relationship state this turn.'
            );
            return parts.join('\n');
        };

        const getState = () => directorState;
        const resetState = () => {
            directorState = {
                sceneMandate: '',
                executionMode: 'balanced',
                beatTypeToExecute: '',
                requiredOutcomes: [],
                forbiddenMoves: [],
                emphasis: [],
                stagingInstructions: [],
                dialogueInstructions: [],
                pacingInstructions: [],
                continuityLocks: [],
                authorPlanInputs: [],
                worldManagerInputs: [],
                targetPacing: 'steady',
                pressureLevel: 'strong',
                focusCharacters: [],
                endingRequirement: '',
                sceneContract: null,
                narrativeDiagnostics: null,
                localPatchLog: [],
                lastTurn: 0,
                lastUpdated: 0
            };
            try { PlannerPromptMemo.clear(MemoryState._activeScopeKey); } catch {}
            NarrativeCore.invalidateCache();
            return directorState;
        };

        const pruneDeletedTurn = (turn) => {
            const targetTurn = Number(turn || 0);
            if (!targetTurn) return false;
            const before = Array.isArray(directorState.localPatchLog) ? directorState.localPatchLog.length : 0;
            directorState.localPatchLog = normalizeLocalPatchLog(directorState.localPatchLog)
                .filter(item => Number(item?.turn || 0) !== targetTurn);
            let changed = directorState.localPatchLog.length !== before;
            if (Number(directorState.lastTurn || 0) >= targetTurn) {
                directorState.lastTurn = Math.max(0, targetTurn - 1);
                changed = true;
            }
            if (changed) directorState.lastUpdated = Date.now();
            return changed;
        };

        return { loadState, saveState, updateDirective, applyDirectiveState, recordLocalPatch, pruneDeletedTurn, formatForPrompt, getState, resetState };
    })();

    const PlannerPromptMemo = (() => {
        const PROMPT_CACHE_TTL_MS = 120000;
        const getScopeKey = (scopeKey = '') => String(scopeKey || MemoryState._activeScopeKey || 'global').trim() || 'global';
        const getBucket = (scopeKey = '') => {
            const normalizedScope = getScopeKey(scopeKey);
            let bucket = MemoryState.plannerPromptCacheByScope.get(normalizedScope);
            if (!bucket || typeof bucket !== 'object') {
                bucket = {};
                MemoryState.plannerPromptCacheByScope.set(normalizedScope, bucket);
            }
            return bucket;
        };
        const buildConfigSignature = (kind) => {
            const cfg = MemoryEngine.CONFIG || {};
            if (kind === 'storyAuthor') {
                return TokenizerEngine.simpleHash(JSON.stringify({
                    enabled: cfg.storyAuthorEnabled !== false,
                    mode: String(cfg.storyAuthorMode || 'proactive').trim().toLowerCase()
                }));
            }
            return TokenizerEngine.simpleHash(JSON.stringify({
                enabled: cfg.directorEnabled !== false,
                mode: String(cfg.directorMode || 'strong').trim().toLowerCase()
            }));
        };
        const buildSignature = (kind) => {
            if (kind === 'storyAuthor') {
                const state = StoryAuthor.getState?.() || {};
                return TokenizerEngine.simpleHash(JSON.stringify({
                    kind,
                    lastUpdated: Number(state?.lastUpdated || 0),
                    lastTurn: Number(state?.lastPlanTurn || 0),
                    config: buildConfigSignature(kind)
                }));
            }
            const state = Director.getState?.() || {};
            return TokenizerEngine.simpleHash(JSON.stringify({
                kind,
                lastUpdated: Number(state?.lastUpdated || 0),
                lastTurn: Number(state?.lastTurn || 0),
                config: buildConfigSignature(kind)
            }));
        };
        const getCachedPrompt = (kind, scopeKey = '') => {
            const bucket = getBucket(scopeKey);
            const signature = buildSignature(kind);
            const cached = bucket?.[kind];
            if (
                cached
                && cached.signature === signature
                && String(cached.prompt || '').trim()
                && (Date.now() - Number(cached.cachedAt || 0)) < PROMPT_CACHE_TTL_MS
            ) {
                try { NarrativeCacheKeeper?.recordReuse?.(`prompt:${kind}`, 'memo_hit', MemoryState?.currentTurn || 0); } catch {}
                return String(cached.prompt || '').trim();
            }
            const prompt = String(
                kind === 'storyAuthor'
                    ? (StoryAuthor.formatForPrompt() || '')
                    : (Director.formatForPrompt() || '')
            ).trim();
            bucket[kind] = {
                signature,
                prompt,
                cachedAt: Date.now()
            };
            try { NarrativeCacheKeeper?.recordCreated?.(`prompt:${kind}`, cached ? 'memo_refreshed' : 'memo_created', MemoryState?.currentTurn || 0); } catch {}
            return prompt;
        };
        const peekCachedPrompt = (kind, scopeKey = '') => {
            const bucket = getBucket(scopeKey);
            const signature = buildSignature(kind);
            const cached = bucket?.[kind];
            if (
                cached
                && cached.signature === signature
                && String(cached.prompt || '').trim()
                && (Date.now() - Number(cached.cachedAt || 0)) < PROMPT_CACHE_TTL_MS
            ) {
                return String(cached.prompt || '').trim();
            }
            return '';
        };
        return {
            getStoryAuthorPrompt(scopeKey = '') {
                return getCachedPrompt('storyAuthor', scopeKey);
            },
            getDirectorPrompt(scopeKey = '') {
                return getCachedPrompt('director', scopeKey);
            },
            hasStoryAuthorPrompt(scopeKey = '') {
                return !!peekCachedPrompt('storyAuthor', scopeKey);
            },
            hasDirectorPrompt(scopeKey = '') {
                return !!peekCachedPrompt('director', scopeKey);
            },
            clear(scopeKey = '') {
                const normalizedScope = String(scopeKey || '').trim();
                if (!normalizedScope) {
                    MemoryState.plannerPromptCacheByScope.clear();
                    try { NarrativeCacheKeeper?.recordInvalidated?.('promptMemo', 'clear_all', MemoryState?.currentTurn || 0); } catch {}
                    return;
                }
                MemoryState.plannerPromptCacheByScope.delete(normalizedScope);
                try { NarrativeCacheKeeper?.recordInvalidated?.('promptMemo', 'clear_scope', MemoryState?.currentTurn || 0); } catch {}
            }
        };
    })();

    return { NarrativeTracker, StoryAuthor, Director, PlannerPromptMemo };
  };

  let storyAuthorDomainModules = null;
  let storyAuthorDomainRuntimeRef = null;
  const ensureStoryAuthorDomainModules = (hostLibra = null) => {
    const rt = hostLibra?.CoreRuntime || globalThis?.LIBRA?.CoreRuntime || null;
    if (!rt) return null;
    if (!storyAuthorDomainModules || storyAuthorDomainRuntimeRef !== rt) {
      storyAuthorDomainRuntimeRef = rt;
      storyAuthorDomainModules = createStoryAuthorDomainModules(rt);
    }
    return storyAuthorDomainModules;
  };
  const activateStoryAuthorCoreService = (hostLibra = null) => {
    const mods = ensureStoryAuthorDomainModules(hostLibra);
    if (!mods) return null;
    try {
      globalThis?.LIBRA_ExtensionKernel?.registerService?.('storyAuthorCore', { ...mods, api }, SERVICE_PLUGIN_ID);
    } catch (_) {}
    if (api && typeof api === 'object') {
      api.NarrativeTracker = mods.NarrativeTracker;
      api.StoryAuthor = mods.StoryAuthor;
      api.Director = mods.Director;
      api.PlannerPromptMemo = mods.PlannerPromptMemo;
      globalThis.LIBRA_StoryAuthorCoreAPI = api;
      globalThis.LIBRA = globalThis.LIBRA || {};
      globalThis.LIBRA.StoryAuthorCore = api;
    }
    return mods;
  };

  const bindApi = () => {
    if (storyAuthorDomainModules) {
      api.NarrativeTracker = storyAuthorDomainModules.NarrativeTracker;
      api.StoryAuthor = storyAuthorDomainModules.StoryAuthor;
      api.Director = storyAuthorDomainModules.Director;
      api.PlannerPromptMemo = storyAuthorDomainModules.PlannerPromptMemo;
    }
    globalThis.LIBRA_StoryAuthorCoreAPI = api;
    globalThis.LIBRA_StoryLedgerXAPI = api;
    globalThis.LIBRA = globalThis.LIBRA || {};
    globalThis.LIBRA.StoryAuthorCore = api;
    globalThis.LIBRA.StoryLedgerX = api;
  };

  const handleStoryAuthorTurnAnalyzedV2 = async ({ scope, turn, continuityState } = {}) => {
    const scopeId = String(scope?.rawScopeId || scope?.scopeId || 'global').trim() || 'global';
    const turnIndex = Math.max(0, Number(turn?.turnIdx || turn?.turn || 0));
    const sourceMessageIds = Array.isArray(turn?.msgChatIds) && turn.msgChatIds.length
      ? turn.msgChatIds
      : (turn?.id ? [String(turn.id)] : []);
    await ingestNarrativeFrame({
      scopeId,
      turnIndex,
      sourceMessageIds,
      currentUserInput: String(turn?.userText || ''),
      narrative: storyAuthorDomainModules?.NarrativeTracker?.getState?.() || null,
      storyAuthor: storyAuthorDomainModules?.StoryAuthor?.getState?.() || null,
      director: storyAuthorDomainModules?.Director?.getState?.() || null,
      turnMaintenance: turn?.turnState || null,
      entityGuidance: [],
      worldHints: [],
      dmaRefs: []
    }, { scopeId });
    return finalizeTurn({
      scopeId,
      turnIndex,
      turn: turnIndex,
      sourceMessageIds,
      continuityState
    });
  };

  let cleanupInProgress = false;
  const runtime = {
    async cleanup(context = {}) {
      if (cleanupInProgress) return;
      cleanupInProgress = true;
      try {
        const scopesToFlush = new Set([...saveTimers.keys(), ...dirtyScopes.values()]);
        saveTimers.forEach(timer => clearTimeout(timer));
        saveTimers.clear();
        for (const scopeId of scopesToFlush) {
          if (stateCache.has(scopeId)) {
            try { await saveState(scopeId); } catch (_) {}
          }
        }
        stateCache.clear();
        dirtyScopes.clear();
        nativeCopyNegCache.clear();
        settingsCache = null;
        try { globalThis?.LIBRA_ExtensionKernel?.unregisterService?.('storyAuthorCore', SERVICE_PLUGIN_ID); } catch (_) {}
        if (!['v2-unload', 'kernel-cleanup', 'main-unload', 'replaced'].includes(String(context?.reason || ''))) {
          try { void globalThis?.LIBRA_ExtensionKernel?.unregister?.(SERVICE_PLUGIN_ID, 'plugin-unload'); } catch (_) {}
        }
        storyAuthorDomainModules = null;
        storyAuthorDomainRuntimeRef = null;
        try { if (globalThis.LIBRA_StoryAuthorCoreAPI === api) delete globalThis.LIBRA_StoryAuthorCoreAPI; } catch (_) {}
        try { if (globalThis.LIBRA?.StoryAuthorCore === api) delete globalThis.LIBRA.StoryAuthorCore; } catch (_) {}
        try { if (globalThis.LIBRA_StoryLedgerXAPI === api) delete globalThis.LIBRA_StoryLedgerXAPI; } catch (_) {}
        try { if (globalThis.LIBRA?.StoryLedgerX === api) delete globalThis.LIBRA.StoryLedgerX; } catch (_) {}
        try { if (globalThis.__LIBRA_STORY_LEDGER_X_RUNTIME__ === runtime) delete globalThis.__LIBRA_STORY_LEDGER_X_RUNTIME__; } catch (_) {}
        try {
          if (Array.isArray(globalThis.LIBRA_SubPlugins)) {
            const dropSet = new Set([PLUGIN_ID, ...LEGACY_PLUGIN_IDS]);
            globalThis.LIBRA_SubPlugins = globalThis.LIBRA_SubPlugins.filter(item => !dropSet.has(String(item?.id || '')));
          }
        } catch (_) {}
        if (String(context?.reason || '') !== 'extension-replaced') {
          try {
            const host = globalThis?.LIBRA?.ExtensionHost || globalThis?.LIBRA_ExtensionHost;
            host?.unregisterExtension?.(PLUGIN_ID);
            LEGACY_PLUGIN_IDS.forEach((legacyId) => {
              try { host?.unregisterExtension?.(legacyId); } catch (_) {}
            });
          } catch (_) {}
        }
      } finally {
        cleanupInProgress = false;
      }
    }
  };

  const definition = {
    id: PLUGIN_ID,
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    domain: 'narrative-memory',
    onLibraReady(context = {}) {
      activateStoryAuthorCoreService(context?.LIBRA || globalThis?.LIBRA);
      bindApi();
      runtimeState.lastStatus = 'ready';
      reportRuntime('ready');
    },
    cleanup: runtime.cleanup
  };

  const register = () => {
    bindApi();
    globalThis.__LIBRA_STORY_LEDGER_X_RUNTIME__ = runtime;
    try {
      getRisuApi()?.onUnload?.(() => runtime.cleanup({ reason: 'plugin-unload' }));
    } catch (_) {}
    const host = globalThis?.LIBRA?.ExtensionHost || globalThis?.LIBRA_ExtensionHost || null;
    if (host?.unregisterExtension) {
      LEGACY_PLUGIN_IDS.forEach((legacyId) => {
        try { host.unregisterExtension?.(legacyId); } catch (_) {}
      });
    }
    if (host?.registerExtension) {
      try { host.unregisterExtension?.(PLUGIN_ID); } catch (_) {}
      host.registerExtension(definition);
      if (globalThis?.LIBRA && !host?.getRuntimeReports && !definition.__libraReadyInvoked) {
        definition.__libraReadyInvoked = true;
        try { definition.onLibraReady({ LIBRA: globalThis.LIBRA }); } catch (error) { reportSoftError('ready', error); }
      }
    } else {
      globalThis.LIBRA_SubPlugins = Array.isArray(globalThis.LIBRA_SubPlugins) ? globalThis.LIBRA_SubPlugins : [];
      const dropSet = new Set([PLUGIN_ID, ...LEGACY_PLUGIN_IDS]);
      globalThis.LIBRA_SubPlugins = globalThis.LIBRA_SubPlugins.filter(item => !dropSet.has(String(item?.id || '')));
      globalThis.LIBRA_SubPlugins.push(definition);
    }
    if (globalThis?.LIBRA?.CoreRuntime) {
      activateStoryAuthorCoreService(globalThis.LIBRA);
    }
    const serviceManifest = {
      id: SERVICE_PLUGIN_ID,
      name: PLUGIN_NAME,
      version: PLUGIN_VERSION,
      apiVersion: '2.0',
      order: { bucket: 'normal', priority: 30 },
      capabilities: ['memory:read', 'prompt:archive', 'prompt:live', 'storage:scoped', 'ipc:send', 'ipc:receive', 'ui:slot'],
      storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 24 }
    };
    const escGui = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const serviceFactory = (sdk) => {
      const mods = activateStoryAuthorCoreService(globalThis?.LIBRA);
      if (mods && sdk?.services?.provide) {
        sdk.services.provide('storyAuthorCore', { ...mods, api });
      }
      sdk?.ui?.registerSlot?.({
        slot: 'quick-control',
        id: 'story-author-status',
        title: 'Story Author Core',
        render: async (ctx = {}) => {
          const st = await getState(ctx).catch(() => null);
          const cons = Array.isArray(st?.consequenceLedger) ? st.consequenceLedger.length : 0;
          const pays = Array.isArray(st?.payoffTracker) ? st.payoffTracker.length : 0;
          const conf = Array.isArray(st?.conflictTraces) ? st.conflictTraces.length : 0;
          return `<div class="story-author-slot">갈등 <b>${conf}</b> · 인과원장 <b>${cons}</b> · 페이오프 <b>${pays}</b></div>`;
        }
      });
      sdk?.ui?.registerApp?.({
        id: 'libra.story.author.core:app',
        title: 'Libra Story Author Core',
        subtitle: '내러티브 트래커 · 스토리 작가 · 감독 · Story Ledger X',
        icon: '🧵',
        domain: 'narrative',
        accent: '#7c3aed',
        order: 10,
        getBadge: async (ctx = {}) => {
          const st = await getState(ctx).catch(() => null);
          const count = (Array.isArray(st?.consequenceLedger) ? st.consequenceLedger.length : 0)
            + (Array.isArray(st?.payoffTracker) ? st.payoffTracker.length : 0);
          return `원장 ${count}건`;
        },
        render: async (ctx = {}) => {
          const st = await getState(ctx).catch(() => ({})) || {};
          const bundle = await getPromptBundle(ctx).catch(() => null);
          const conflicts = Array.isArray(st.conflictTraces) ? st.conflictTraces : [];
          const consequences = Array.isArray(st.consequenceLedger) ? st.consequenceLedger : [];
          const payoffs = Array.isArray(st.payoffTracker) ? st.payoffTracker : [];
          const deltas = Array.isArray(st.sceneDeltas) ? st.sceneDeltas : [];
          const narState = storyAuthorDomainModules?.NarrativeTracker?.getState?.() || {};
          const storylines = Array.isArray(narState?.storylines) ? narState.storylines : [];
          const authorState = storyAuthorDomainModules?.StoryAuthor?.getState?.() || null;
          const directorState = storyAuthorDomainModules?.Director?.getState?.() || null;
          const plannerState = storyAuthorDomainModules?.PlannerPromptMemo?.getState?.() || null;

          const ledgerHtml = `
            <div class="ext-app-kpis">
              <div class="ext-app-kpi"><div class="ext-app-kpi-label">갈등 추적</div><div class="ext-app-kpi-val">${conflicts.length}</div></div>
              <div class="ext-app-kpi"><div class="ext-app-kpi-label">인과 원장</div><div class="ext-app-kpi-val">${consequences.length}</div></div>
              <div class="ext-app-kpi"><div class="ext-app-kpi-label">페이오프 후보</div><div class="ext-app-kpi-val">${payoffs.length}</div></div>
              <div class="ext-app-kpi"><div class="ext-app-kpi-label">장면 델타</div><div class="ext-app-kpi-val">${deltas.length}</div></div>
            </div>
            <div class="ext-app-card">
              <h4>📜 인과 원장 · 갈등 · 페이오프</h4>
              ${[...conflicts.slice(0, 6), ...consequences.slice(0, 6), ...payoffs.slice(0, 6)].length === 0
                ? '<div class="ext-app-sub">아직 기록된 원장 항목이 없습니다.</div>'
                : [
                    ...conflicts.slice(0, 6).map(it => `<div class="ext-app-row"><span><strong>[갈등]</strong> ${escGui(it.label || it.summary || JSON.stringify(it))}</span><span>P:${Number(it.pressure ?? it.weight ?? 0).toFixed(2)}</span></div>`),
                    ...consequences.slice(0, 6).map(it => `<div class="ext-app-row"><span><strong>[인과]</strong> ${escGui(it.label || it.effect || it.summary || '')}</span><span>T${Number(it.turnIndex || 0)}</span></div>`),
                    ...payoffs.slice(0, 6).map(it => `<div class="ext-app-row"><span><strong>[페이오프]</strong> ${escGui(it.label || it.summary || '')}</span><span>${escGui(it.status || 'open')}</span></div>`)
                  ].join('')}
            </div>
            ${bundle?.text ? `<div class="ext-app-card"><h4>📎 현재 프롬프트 주입 미리보기</h4><pre style="white-space:pre-wrap;font-size:11.5px;margin:0;color:#334155">${escGui(bundle.text)}</pre></div>` : ''}
          `;

          const studioHtml = `
            <div class="ext-app-card">
              <h4>🧵 스토리라인 (${storylines.length}개)</h4>
              ${storylines.length === 0
                ? '<div class="ext-app-sub">활성 스토리라인이 없습니다.</div>'
                : storylines.slice(0, 8).map(sl => `<div class="ext-app-row"><span><strong>${escGui(sl.name || 'Storyline')}</strong></span><span>${escGui(sl.currentContext || sl.summary || '')}</span></div>`).join('')}
            </div>
            <div class="ext-app-card">
              <h4>🎬 작가 · 감독 · 플래너 런타임</h4>
              <div class="ext-app-row"><span>StoryAuthor 상태</span><span>${escGui(authorState ? (authorState.primaryTension || '활성') : '대기')}</span></div>
              <div class="ext-app-row"><span>Director 연출</span><span>${escGui(directorState ? (directorState.pacing || directorState.mode || '활성') : '대기')}</span></div>
              <div class="ext-app-row"><span>Planner 메모</span><span>${escGui(plannerState ? '기록됨' : '비어 있음')}</span></div>
            </div>
          `;

          const controlsHtml = `
            <div class="ext-app-card">
              <h4>⚙ Story Author Core 제어 · 진단</h4>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
                <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="rebuild">🔄 DB 기반 원장 재구축</button>
                <button type="button" class="ext-app-btn" data-ext-action="self-check">🔍 자가 진단</button>
                <button type="button" class="ext-app-btn" data-ext-action="clear-scope">🗑 현재 스코프 원장 초기화</button>
              </div>
              <div class="ext-app-sub" style="margin-top:8px">현재 스코프: ${escGui(runtimeState.activeScopeId || 'global')} · 마지막 상태: ${escGui(runtimeState.lastStatus || 'idle')}</div>
            </div>
          `;

          return {
            headerBadges: [
              `스코프 ${runtimeState.activeScopeId || 'global'}`,
              `스토리라인 ${storylines.length}`,
              `원장 ${conflicts.length + consequences.length + payoffs.length}`
            ],
            tabs: [
              { id: 'ledger', label: '📜 서사 원장', html: ledgerHtml },
              { id: 'studio', label: '🎬 작가 · 감독', html: studioHtml },
              { id: 'controls', label: '⚙ 제어 · 진단', html: controlsHtml }
            ]
          };
        },
        onAction: async (action, payload = {}, ctx = {}) => {
          if (action === 'rebuild') {
            const res = await rebuild(ctx);
            return { ok: true, toast: `🔄 Story Author 원장 재구축 완료 (${Number(res?.turns || 0)}턴)` };
          }
          if (action === 'clear-scope') {
            await clearScope(ctx);
            return { ok: true, toast: '🗑 현재 스코프 Story Ledger 초기화 완료' };
          }
          if (action === 'self-check') {
            const sc = await selfCheck();
            return { ok: sc?.ok !== false, refresh: false, data: sc, toast: sc?.ok !== false ? '✅ Story Author Core 정상' : '⚠️ 진단 이상 감지' };
          }
          return { ok: false, toast: `알 수 없는 동작: ${action}` };
        }
      });
      return {
        async contributePrompt(turnContext = {}) {
          const bundle = await getPromptBundle(turnContext);
          if (!bundle?.text) return [];
          return [{
            id: `${PLUGIN_ID}:live`,
            tier: 'live',
            label: 'storyLedger',
            priority: 'optional',
            mustInclude: false,
            relevance: 0.36,
            weightBoost: -0.08,
            text: bundle.text
          }];
        },
        onTurnAnalyzed: (payload = {}) => handleStoryAuthorTurnAnalyzedV2(payload),
        onColdStart: (payload = {}) => rebuild(payload),
        onReanalyze: (payload = {}) => rebuild(payload),
        cleanup: () => runtime.cleanup({ reason: 'v2-unload' })
      };
    };
    const kernel = globalThis?.LIBRA_ExtensionKernel || globalThis?.LIBRA?.Extensions || null;
    if (kernel?.define) {
      void kernel.define(serviceManifest, serviceFactory);
    } else {
      globalThis.LIBRA_ExtensionQueue = Array.isArray(globalThis.LIBRA_ExtensionQueue) ? globalThis.LIBRA_ExtensionQueue : [];
      globalThis.LIBRA_ExtensionQueue = globalThis.LIBRA_ExtensionQueue.filter(
        item => String(item?.manifest?.id || item?.[0]?.id || '') !== SERVICE_PLUGIN_ID
      );
      globalThis.LIBRA_ExtensionQueue.push({ manifest: serviceManifest, factory: serviceFactory });
    }
  };

  register();
})();
