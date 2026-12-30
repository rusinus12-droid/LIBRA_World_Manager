'use strict';
// Minimal RisuAI @api 3.0 host simulator for LIBRA tests.
//  - every plugin runs in its own vm context (no shared globalThis, like v3 sandboxed iframes)
//  - plugin channel IPC is delivered asynchronously, structured-cloned, and only between
//    plugins that list each other in //@allowed-ipc (exact names, no wildcard)
//  - pluginStorage / local plugin storage are shared host stores
//  - setDatabase({ plugins }) asks a confirm callback per new/changed plugin; loadPlugins()
//    reloads every enabled plugin from the database
//  - nativeFetch serves GitHub raw URLs from the working tree and mocks LLM/embedding APIs
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const RAW_PREFIX = 'https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/';

function parseHeader(script) {
    const out = { name: '', displayName: '', api: '', version: '', allowedIPC: [], updateURL: '' };
    for (const raw of String(script).slice(0, 65536).split(/\r?\n/)) {
        const line = raw.trim();
        if (!line.startsWith('//@')) continue;
        const m = line.slice(3).match(/^(\S+)(?:\s+([\s\S]*))?$/);
        if (!m) continue;
        const d = m[1].toLowerCase();
        const rest = String(m[2] || '').trim();
        if (d === 'name' && !out.name) out.name = rest;
        else if (d === 'display-name' && !out.displayName) out.displayName = rest;
        else if (d === 'api' && !out.api) out.api = rest;
        else if (d === 'version' && !out.version) out.version = rest;
        else if (d === 'update-url' && !out.updateURL) out.updateURL = rest;
        else if (d === 'allowed-ipc') rest.split(/[\s,]+/).filter(Boolean).forEach(n => out.allowedIPC.push(n));
    }
    return out;
}

function createMockElement(tagName = 'div', ownerDoc = null) {
    const attrs = new Map();
    const classes = new Set();
    const children = [];
    const listeners = new Map();
    const el = {
        nodeType: 1,
        tagName: String(tagName || 'div').toUpperCase(),
        ownerDocument: ownerDoc,
        parentNode: null,
        style: {},
        dataset: {},
        id: '',
        value: '',
        checked: false,
        disabled: false,
        _textContent: '',
        _innerHTML: '',
        className: '',
        children,
        classList: {
            add: (...n) => n.forEach(c => classes.add(c)),
            remove: (...n) => n.forEach(c => classes.delete(c)),
            toggle: (c, f) => { const on = f === undefined ? !classes.has(c) : !!f; if (on) classes.add(c); else classes.delete(c); return on; },
            contains: (c) => classes.has(c)
        },
        setAttribute: (k, v) => { attrs.set(String(k), String(v)); if (k === 'id') el.id = String(v); },
        getAttribute: (k) => (k === 'id' ? (el.id || null) : (attrs.has(k) ? attrs.get(k) : null)),
        removeAttribute: (k) => attrs.delete(k),
        hasAttribute: (k) => attrs.has(k),
        appendChild: (child) => { if (!child) return child; child.parentNode = el; children.push(child); return child; },
        removeChild: (child) => { const i = children.indexOf(child); if (i >= 0) children.splice(i, 1); if (child) child.parentNode = null; return child; },
        remove: () => { if (el.parentNode) el.parentNode.removeChild(el); },
        contains: (node) => { let n = node; while (n) { if (n === el) return true; n = n.parentNode; } return false; },
        addEventListener: (type, fn) => {
            if (ownerDoc?.blockFormListeners && (type === 'input' || type === 'change')) {
                throw new Error(`Event listener of type '${type}' is not allowed for security reasons.`);
            }
            if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn);
        },
        removeEventListener: (type, fn) => { listeners.get(type)?.delete(fn); },
        dispatch: async (type, event) => { for (const fn of [...(listeners.get(type) || [])]) await fn(event); },
        listenerCount: (type) => (listeners.get(type)?.size || 0),
        querySelector: (sel) => {
            const s = String(sel || '').trim();
            return s.startsWith('#') ? findById(el, s.slice(1)) : findBySelector(el, s);
            return null;
        },
        querySelectorAll: () => [],
        click: () => {},
        focus: () => {},
        get isConnected() { let n = el; while (n.parentNode) n = n.parentNode; return n === ownerDoc?.body || n === ownerDoc?.head; },
        get textContent() { return el._textContent; },
        set textContent(v) { el._textContent = String(v ?? ''); },
        setTextContent: async (v) => { el._textContent = String(v ?? ''); },
        setStyleAttribute: async (v) => { attrs.set('style', String(v ?? '')); },
        setStyle: async (k, v) => { el.style[k] = v; },
        get innerHTML() { return el._innerHTML; },
        set innerHTML(v) { el._innerHTML = String(v ?? ''); }
    };
    return el;
}
function findById(node, id) {
    for (const ch of node.children || []) {
        if (ch.id === id) return ch;
        const sub = findById(ch, id);
        if (sub) return sub;
    }
    return null;
}
function matchesSimpleSelector(node, sel) {
    const m = /^([a-z0-9_-]*)\[([^=\]]+)="([^"]*)"\]$/i.exec(String(sel || '').trim());
    if (!m) return false;
    const [, tag, attr, val] = m;
    if (tag && String(node.tagName || '').toLowerCase() !== tag.toLowerCase()) return false;
    return node.getAttribute?.(attr) === val;
}
function findBySelector(node, sel) {
    for (const ch of node.children || []) {
        if (matchesSimpleSelector(ch, sel)) return ch;
        const sub = findBySelector(ch, sel);
        if (sub) return sub;
    }
    return null;
}
function createMockDocument(options = {}) {
    const listeners = new Map();
    const doc = {
        nodeType: 9,
        hidden: false,
        blockFormListeners: options.blockFormListeners === true,
        createElement: (tag) => createMockElement(tag, doc),
        getElementById: (id) => findById(doc.body, String(id)) || findById(doc.head, String(id)),
        querySelector: (sel) => { const s = String(sel || '').trim(); if (s === 'body') return doc.body; if (s === 'head') return doc.head; if (s.startsWith('#')) return findById(doc.body, s.slice(1)) || findById(doc.head, s.slice(1)); return findBySelector(doc.body, s) || findBySelector(doc.head, s); },
        querySelectorAll: () => [],
        addEventListener: (t, fn) => {
            if (doc.blockFormListeners && (t === 'input' || t === 'change')) {
                throw new Error(`Event listener of type '${t}' is not allowed for security reasons.`);
            }
            if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn);
        },
        removeEventListener: (t, fn) => listeners.get(t)?.delete(fn),
        dispatch: async (t, ev) => { for (const fn of [...(listeners.get(t) || [])]) await fn(ev); },
        listenerCount: (t) => (listeners.get(t)?.size || 0),
        dispatchKey: async (key) => { for (const fn of [...(listeners.get('keydown') || [])]) await fn({ key }); },
        defaultView: null
    };
    doc.body = createMockElement('body', doc);
    doc.head = createMockElement('head', doc);
    return doc;
}

function binaryResponse(bytes, contentType = 'audio/mpeg', status = 200) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    return {
        ok: status >= 200 && status < 300,
        status,
        statusText: status === 200 ? 'OK' : 'ERR',
        headers: new Map([['content-type', contentType]]),
        async arrayBuffer() { return ab.slice(0); },
        async text() { return Buffer.from(u8).toString('utf8'); },
        async json() { return JSON.parse(Buffer.from(u8).toString('utf8')); }
    };
}

function jsonResponse(payload, status = 200) {
    const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
    return {
        ok: status >= 200 && status < 300,
        status,
        statusText: status === 200 ? 'OK' : 'ERR',
        headers: new Map(),
        async text() { return text; },
        async json() { return JSON.parse(text); }
    };
}

function createRisuHost(options = {}) {
    const host = {
        storageMap: new Map(),
        localVecMap: new Map(),
        argsByPlugin: new Map(),
        plugins: new Map(),          // name -> { header, context, api, listeners, unloads, ... }
        db: { plugins: [] },
        replacers: [],               // { plugin, type, fn }
        settings: [],                // { plugin, name, cb }
        buttons: [],                 // { plugin, opts, cb }
        containers: new Map(),       // plugin -> mode | null
        ipcLog: [],
        ipcDenied: [],               // permission refusals (one side does not list the other)
        ipcUndelivered: [],          // target plugin is not loaded (dropped, not a permission problem)
        dbWrites: [],
        loadPluginsCalls: 0,
        nativeFetchCalls: [],
        runLlmCalls: [],
        runLlmResponder: null,
        offline: false,
        permissions: { dbWrite: true },
        permissionRequests: [],
        chatWrites: [],              // risuai.setChatToIndex calls: { by, ci, chi, granted }
        sentChats: [],               // risuai.sendChat calls: { by, text }
        mockAssets: new Map(),       // assetPath -> Uint8Array / data URL for risuai.readImage
        mockInlays: new Map(),       // inlayId -> { data, ext } for risuai.readInlay
        onShowContainer: null,       // optional hook invoked inside showContainer
        blockFormListeners: options.blockFormListeners === true, // RisuAI builds that reject input/change listeners
        confirmPlugin: () => true,
        fileOverrides: new Map(),    // repo path -> content (for GitHub raw)
        llmGate: null,               // promise that holds back AI calls whose system prompt contains EXT_SLOW
        llmGateMatch: null,          // optional RegExp on the whole request body: hold matching calls instead
        llmReply: null,              // (systemPrompt, body) => string|null: replace the mocked AI reply for one test
        llmNativeToolCalls: null,    // array|((systemPrompt, body) => array|null): attach OpenAI-style tool_calls to the mocked reply
        llmUsage: null,              // (systemPrompt, body) => usage object|null: attach provider usage to the mocked reply
        fetchLogs: [],               // RisuAI getFetchLogs() mock (null = permission denied)
        strictRootDom: false,        // getRootDocument() elements refuse attributes other than "x-…", as RisuAI's SafeElement does
        autoReload: options.autoReload !== false,
        errors: []
    };

    host.mockChar = {
        id: 'char-eris-01',
        chaId: 'char-eris-01',
        name: '에리스',
        chatPage: 0,
        chats: [{
            id: 'chat-main-01',
            name: 'Episode 1',
            isStreaming: false,
            localLore: [],
            message: [
                { role: 'user', name: 'User', chatId: 'msg-user-1', data: '종탑 광장 앞에서 서지훈과 에리스가 만났다. 차가운 밤바람이 분다.' },
                { role: 'char', name: '에리스', chatId: 'msg-char-1', data: '에리스가 촛불을 들어 보이며 "자정 전까지 종탑 문을 열어야 해"라고 말했다.' }
            ]
        }],
        lorebook: [],
        globalLore: []
    };
    host.dbState = { characters: [host.mockChar], personas: [], selectedPersona: 0 };

    const serveRaw = (url) => {
        const rel = decodeURIComponent(String(url).slice(RAW_PREFIX.length).split('?')[0]);
        if (host.fileOverrides.has(rel)) return jsonResponse(host.fileOverrides.get(rel));
        const p = path.join(ROOT, rel);
        if (!p.startsWith(ROOT) || !fs.existsSync(p)) return jsonResponse('404: Not Found', 404);
        return jsonResponse(fs.readFileSync(p, 'utf8'));
    };

    const nativeFetch = async (url, init = {}) => {
        if (init && Object.prototype.hasOwnProperty.call(init, 'signal')) throw new Error('AbortSignal must not be passed to nativeFetch');
        host.nativeFetchCalls.push({ url: String(url), init });
        if (String(url).startsWith(RAW_PREFIX)) {
            if (host.offline) throw new Error('network offline');
            return serveRaw(url);
        }
        let body = {};
        try { body = typeof init?.body === 'string' ? JSON.parse(init.body) : (init?.body || {}); } catch (_) {}
        if (String(url).includes('/embeddings')) {
            const t = String(Array.isArray(body?.input) ? body.input[0] : body?.input || '');
            return jsonResponse({ data: [{ embedding: [t.includes('종탑') ? 0.92 : 0.35, t.includes('서지훈') ? 0.85 : 0.2, t.includes('자정') ? 0.65 : 0.15, 0.42] }] });
        }
        // Ollama System One (판단 전용) 엔드포인트 mock. choice는 첫 옵션(또는 host.systemOneChoice)을 고른다.
        if (/\/v1\/systemone\/?$/.test(String(url).split('?')[0])) {
            if (host.systemOneError) return jsonResponse({ error: host.systemOneError }, 400);
            const answers = {};
            for (const [name, q] of Object.entries(body?.questions || {})) {
                const type = String(q?.type || '');
                if (type === 'choice') {
                    const keys = Object.keys(q?.criteria || {});
                    const choice = host.systemOneChoice?.[name] || keys[0] || '';
                    answers[name] = {
                        type: 'choice',
                        choice,
                        probabilities: Object.fromEntries(keys.map(k => [k, k === choice ? 0.9 : 0.1])),
                        confidence: 0.8
                    };
                } else if (type === 'noul') {
                    answers[name] = { type: 'noul', noul: 0.98 };
                } else {
                    const criteria = Array.isArray(q?.criteria) ? q.criteria : [];
                    answers[name] = {
                        type: 'score',
                        score: Math.max(0, criteria.length - 1),
                        legend: Object.fromEntries(criteria.map((c, i) => [String(i), c])),
                        probabilities: Object.fromEntries(criteria.map((_, i) => [String(i), i === criteria.length - 1 ? 0.9 : 0.05])),
                        confidence: 0.8
                    };
                }
            }
            return jsonResponse({ model: body?.model || 'clef', answers, usage: { input_tokens: 12, output_tokens: 1 } });
        }
        if (String(url).includes('/api/tags')) return jsonResponse({ models: [
            { name: 'qwen3:32b', model: 'qwen3:32b', details: { family: 'qwen', parameter_size: '32B', quantization_level: 'Q4_K_M' } },
            { name: 'clef-2:35b-a3b', model: 'clef-2:35b-a3b', details: { family: 'clef', parameter_size: '35B', quantization_level: 'Q4_K_M' } }
        ] });
        if (String(url).includes('/v1/health')) return jsonResponse({ status: 'ok' });
        if (String(url).includes('/v1/tts/defaults')) return jsonResponse({ model_family: 's2-pro' });
        if (String(url).includes('/v1/references/list')) return jsonResponse({ reference_ids: ['ref_eris_1', 'ref_narrator_2'] });
        if (String(url).includes('/v1/audio/voices')) return jsonResponse({ voices: [{ id: 'Sohee' }, { id: 'Ryan' }] });
        if (String(url).includes('api.fish.audio/model')) return jsonResponse({ items: [{ _id: 'fish-cloud-1', title: 'Eris Cloud' }] });
        if (/\/v1\/tts\/?$|\/v1\/audio\/speech\/?$/.test(String(url).split('?')[0])) {
            const fmt = String(body?.format || body?.response_format || 'mp3').toLowerCase();
            if (fmt === 'wav') return binaryResponse(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0]), 'audio/wav');
            return binaryResponse(new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x01, 0x02, 0x03]), 'audio/mpeg');
        }
        if (String(url).includes('/models')) return jsonResponse({ data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4.1' }] });
        const extractPartText = (v) => (Array.isArray(v) ? v.map(b => b?.text || b?.content || '').join('\n') : String(v || ''));
        const sys = body?.system !== undefined
            ? extractPartText(body.system)
            : extractPartText(body?.messages?.find(m => m?.role === 'system')?.content || body?.messages?.[0]?.content);
        const usr = (body?.messages || []).filter(m => m?.role !== 'system').map(m => extractPartText(m?.content)).join('\n');
        if (host.llmGate && (host.llmGateMatch ? host.llmGateMatch.test(String(init?.body || '')) : sys.includes('EXT_SLOW'))) await host.llmGate;
        let content = 'OK';
        if (sys.includes('macro narrative archivist')) {
            content = ['S: 에리스와 서지훈이 종탑 광장에서 만나 자정 전 개방을 다짐했다.', 'LOC: 종탑 광장 | TIME: 밤 11:30 | CAST: 에리스, 서지훈', 'E: 에리스.목표 | 자정 전 종탑 문 개방 추진', 'W: 종탑 광장 | 야간 바람과 출입 제한 유지', 'N: 광장 조우 | 두 인물이 종탑 앞에서 합류함', 'P: 종탑 열쇠 | 자정 전 종탑 문 열기'].join('\n');
        } else if (sys.includes('4-axis packet') || sys.includes('narrative memory archivist')) {
            content = ['S: 에리스와 서지훈이 종탑 광장에서 자정 전 종탑 문을 열기로 했다.', 'LOC: 종탑 광장 | TIME: 밤 | CAST: 에리스, 서지훈', 'E: 에리스.태도 | 결연함, 촛불을 들고 안내', 'W: 종탑 | 야간 시정 불량', 'N: 광장 만남 | 자정 기한 공유', 'P: 종탑 문 개방 | 자정 전까지 종탑 문을 열어야 함'].join('\n');
        } else if (usr.includes('[STAGE: LIBRA Director]') || (sys.includes('You are LIBRA Director') && !usr.includes('[STAGE: LIBRA Story Author]'))) {
            content = JSON.stringify({ sceneMandate: '종소리의 여파를 구체적 사건으로 보여준다', executionMode: 'forceful', beatTypeToExecute: 'reveal', requiredOutcomes: ['종소리가 광장에 변화를 일으킨다'], forbiddenMoves: ['장면을 정지 상태로 끝내지 않는다'], emphasis: ['감각 묘사'], stagingInstructions: ['종탑 광장에 고정'], dialogueInstructions: [], pacingInstructions: ['빠르게'], continuityLocks: ['자정 기한'], authorPlanInputs: [], targetPacing: 'brisk', pressureLevel: 'strong', focusCharacters: ['에리스'], endingRequirement: '유저 입력에 분명히 응답한다' });
        } else if (usr.includes('[STAGE: LIBRA Story Author]') || sys.includes('You are LIBRA Story Author')) {
            content = JSON.stringify({ currentArc: '자정 전 종탑 개방', narrativeGoal: '종탑 문을 여는 대가를 드러낸다', scenePhase: 'escalation', activeTensions: ['자정 기한'], primaryTension: '자정 전 종탑 문 개방', openQuestions: ['종소리가 무엇을 깨우는가'], payoffCandidates: ['종탑 열쇠'], recommendedBeatType: 'reveal', nextBeats: ['종소리의 여파가 광장에 퍼진다', '서지훈이 열쇠 홈의 문양을 알아본다'], beatReason: '기한 압력 상승', escalationDelta: 1, guardrails: ['유저 페르소나의 행동을 대신 정하지 않는다'], doNotResolveYet: ['종탑 안의 정체'], relationStateSignals: [], environmentPressures: ['야간 시정 불량'], focusCharacters: ['에리스', '서지훈'], recentDecisions: ['종탑 문을 열기로 했다'], userIntentAlignment: '유저가 종탑으로 향함' });
        } else if (sys.includes('You are LIBRA Entity Core')) {
            content = JSON.stringify({ entities: [{ name: '에리스', coreMind: '약속한 기한을 지켜 종탑을 연다', selfNarrative: '스스로를 길잡이로 여긴다', psyche: '결연하지만 긴장함', persona: '침착한 안내자', desire: '종탑 문 개방', fear: '자정을 넘기는 것', wound: '', mask: '불안을 감춘 침착함', bond: '서지훈을 신뢰', fixation: '', goals: ['자정 전 종탑 문 개방'], continuityLocks: ['촛불을 들고 다닌다'], voice: '짧은 반말 지시' }] });
        } else if (sys.includes('You are LIBRA World Core')) {
            content = JSON.stringify({ summary: '자정 기한이 걸린 종탑 광장', laws: ['종탑 광장은 야간 출입이 제한된다'], institutions: [{ name: '종지기 조합', summary: '종탑 열쇠를 관리한다' }], factions: [], regions: [{ name: '종탑 광장', summary: '종탑 앞 광장, 밤에는 시정이 나쁘다' }], tone: 'mystery, low fantasy', forecast: '자정이 지나면 종탑 문이 다시 봉인된다', warnings: ['열쇠의 출처를 바꾸지 말 것'] });
        } else if (sys.includes('EXT_ECHO')) {
            content = `ECHO:${usr}`;
        }
        if (typeof host.llmReply === 'function') {
            const reply = host.llmReply(sys, body);
            if (reply != null) content = reply;
        }
        const nativeToolCalls = typeof host.llmNativeToolCalls === 'function'
            ? host.llmNativeToolCalls(sys, body)
            : host.llmNativeToolCalls;
        if (String(url).includes('/v1/messages')) {
            const anthropicContent = [{ type: 'text', text: content }];
            for (const tc of (Array.isArray(nativeToolCalls) ? nativeToolCalls : [])) {
                anthropicContent.push({ type: 'tool_use', id: tc?.id, name: tc?.function?.name || tc?.name, input: (() => { try { return JSON.parse(tc?.function?.arguments || '{}'); } catch (_) { return {}; } })() });
            }
            return jsonResponse({ id: 'msg-test', type: 'message', role: 'assistant', content: anthropicContent, usage: { input_tokens: 100, output_tokens: 10 } });
        }
        return jsonResponse({ choices: [{ message: { role: 'assistant', content, ...(Array.isArray(nativeToolCalls) && nativeToolCalls.length ? { tool_calls: nativeToolCalls } : {}) }, ...(Array.isArray(nativeToolCalls) && nativeToolCalls.length ? { finish_reason: 'tool_calls' } : {}) }], ...(typeof host.llmUsage === 'function' && host.llmUsage(sys, body) ? { usage: host.llmUsage(sys, body) } : {}) });
    };

    const pluginStorage = {
        getItem: async (k) => (host.storageMap.has(k) ? host.storageMap.get(k) : null),
        setItem: async (k, v) => { host.storageMap.set(k, typeof v === 'string' ? v : v); },
        removeItem: async (k) => { host.storageMap.delete(k); },
        keys: async () => [...host.storageMap.keys()]
    };
    const localStorageApi = {
        getItem: async (k) => (host.localVecMap.has(k) ? host.localVecMap.get(k) : null),
        setItem: async (k, v) => { host.localVecMap.set(k, String(v)); },
        removeItem: async (k) => { host.localVecMap.delete(k); }
    };

    const allowed = (from, to) => {
        const a = host.plugins.get(from);
        const b = host.plugins.get(to);
        return Boolean(a && b && a.header.allowedIPC.includes(to) && b.header.allowedIPC.includes(from));
    };

    const createApi = (pluginName) => {
        const P = () => host.plugins.get(pluginName);
        const api = {
            pluginStorage,
            getLocalPluginStorage: async () => localStorageApi,
            getArgument: async (k) => {
                const m = host.argsByPlugin.get(pluginName);
                return m && m.has(k) ? m.get(k) : '';
            },
            setArgument: async (k, v) => {
                if (!host.argsByPlugin.has(pluginName)) host.argsByPlugin.set(pluginName, new Map());
                host.argsByPlugin.get(pluginName).set(k, v);
            },
            getCurrentCharacterIndex: async () => Number(host.currentCharacterIndex || 0),
            getCurrentChatIndex: async () => Number(host.mockChar.chatPage || 0),
            getCharacterFromIndex: async (ci) => {
                const idx = Number(ci);
                if (Array.isArray(host.characters) && host.characters.length) return host.characters[idx] || null;
                return idx === 0 ? host.mockChar : null;
            },
            getChatFromIndex: async (ci, chi) => {
                const idx = Number(ci);
                const ch = Array.isArray(host.characters) && host.characters.length ? host.characters[idx] : (idx === 0 ? host.mockChar : null);
                return ch ? ch.chats[Number(chi)] || null : null;
            },
            getCharacter: async () => host.mockChar,
            setCharacter: async () => true,
            // RisuAI v3 replaces the whole chat and, without the dbWrite permission, skips the write without an error.
            setChatToIndex: async (ci, chi, chat) => {
                const granted = host.permissions.dbWrite !== false;
                host.chatWrites.push({ by: pluginName, ci: Number(ci), chi: Number(chi), granted });
                if (!granted || Number(ci) !== 0 || !host.mockChar.chats[Number(chi)]) return undefined;
                host.mockChar.chats[Number(chi)] = structuredClone(chat);
                return undefined;
            },
            getDatabase: async (keys) => {
                const all = { ...host.dbState, plugins: host.db.plugins.map(p => ({ ...p })) };
                if (Array.isArray(keys)) return Object.fromEntries(keys.map(k => [k, all[k]]));
                return all;
            },
            setDatabase: async (patch = {}) => {
                if (Array.isArray(patch.personas) && host.permissions.dbWrite !== false) {
                    host.dbState.personas = structuredClone(patch.personas);
                }
                if (Array.isArray(patch.plugins)) {
                    const next = [];
                    for (const rec of patch.plugins) {
                        const prev = host.db.plugins.find(p => p.name === rec.name);
                        const changed = !prev || prev.script !== rec.script;
                        if (changed && !host.confirmPlugin(rec.name, rec)) {
                            if (prev) next.push(prev);
                            continue;
                        }
                        next.push(JSON.parse(JSON.stringify(rec)));
                    }
                    host.dbWrites.push({ by: pluginName, names: next.map(p => p.name) });
                    host.db.plugins = next;
                }
                return true;
            },
            requestPluginPermission: async (perm) => {
                const p = String(perm || '');
                const granted = host.permissions[p] !== false;
                host.permissionRequests.push({ by: pluginName, permission: p, granted });
                return granted;
            },
            sendChat: async (text) => { host.sentChats.push({ by: pluginName, text: String(text ?? '') }); return true; },
            loadPlugins: async () => {
                host.loadPluginsCalls += 1;
                if (host.autoReload) setTimeout(() => { void host.reloadAll(); }, 0);
                return true;
            },
            nativeFetch,
            runLLMModel: async (payload = {}) => {
                host.runLlmCalls.push(structuredClone(payload));
                if (typeof host.runLlmResponder === 'function') {
                    return host.runLlmResponder(payload);
                }
                return { result: 'OK_AUX_MODEL' };
            },
            getFetchLogs: async () => (host.fetchLogs === null ? null : (host.fetchLogs || [])),
            getRootDocument: async () => {
                const d = P()?.doc;
                if (!d || !host.strictRootDom) return d;
                // RisuAI hands plugins a SafeDocument whose elements only accept x- attributes.
                if (!d.strictView) {
                    const strict = (el) => {
                        const raw = el.setAttribute;
                        el.setAttribute = async (k, v) => {
                            if (!String(k).startsWith('x-')) throw new Error("Can only set attributes starting with 'x-' for security reasons. for other attributes, use dedicated methods.");
                            return raw(k, v);
                        };
                        return el;
                    };
                    d.strictView = Object.assign(Object.create(d), { createElement: (tag) => strict(d.createElement(tag)) });
                }
                return d.strictView;
            },
            showContainer: async (mode = 'fullscreen') => {
                host.containers.set(pluginName, mode);
                if (typeof host.onShowContainer === 'function') await host.onShowContainer(pluginName, mode);
                return true;
            },
            hideContainer: async () => { host.containers.set(pluginName, null); return true; },
            readImage: async (assetPath) => host.mockAssets.get(String(assetPath || '')) || null,
            readInlay: async (id) => host.mockInlays.get(String(id || '')) || null,
            registerSetting: async (name, cb, icon, iconType, id) => { host.settings.push({ plugin: pluginName, name, cb, icon, id }); },
            registerButton: async (opts, cb) => { host.buttons.push({ plugin: pluginName, opts, cb }); },
            addRisuReplacer: (type, fn) => { host.replacers.push({ plugin: pluginName, type, fn }); },
            removeRisuReplacer: (type, fn) => { host.replacers = host.replacers.filter(r => !(r.plugin === pluginName && r.type === type && r.fn === fn)); },
            onUnload: (fn) => { if (typeof fn === 'function') P()?.unloads.push(fn); },
            addPluginChannelListener: async (channel, cb) => { P()?.listeners.set(String(channel), cb); return true; },
            removePluginChannelListener: async (channel) => { P()?.listeners.delete(String(channel)); return true; },
            postPluginChannelMessage: async (target, channel, message) => {
                const to = String(target);
                if (!host.plugins.has(to)) {
                    host.ipcUndelivered.push({ from: pluginName, to, channel });
                    return false;
                }
                if (!allowed(pluginName, to)) {
                    host.ipcDenied.push({ from: pluginName, to, channel });
                    return false;
                }
                const cloned = structuredClone(message);
                host.ipcLog.push({ from: pluginName, to, channel, t: cloned?.t, m: cloned?.m });
                setTimeout(() => {
                    const cb = host.plugins.get(to)?.listeners.get(String(channel));
                    if (typeof cb === 'function') {
                        try { cb(cloned, { sender: pluginName, channel: String(channel) }); } catch (err) { host.errors.push(err); }
                    }
                }, 0);
                return true;
            }
        };
        return api;
    };

    host.load = (script, opts = {}) => {
        const header = parseHeader(script);
        if (!header.name) throw new Error('plugin has no //@name');
        if (host.plugins.has(header.name)) host.unload(header.name);
        const doc = createMockDocument({ blockFormListeners: host.blockFormListeners });
        const entry = { header, doc, listeners: new Map(), unloads: [], api: null, context: null, script };
        host.plugins.set(header.name, entry);
        const api = createApi(header.name);
        entry.api = api;
        const sandbox = {
            console: opts.quiet ? { log() {}, warn() {}, error: (...a) => host.errors.push(a), info() {} } : console,
            setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, structuredClone,
            TextEncoder, TextDecoder, URL, URLSearchParams, ReadableStream, Blob, Response,
            CompressionStream, DecompressionStream,
            btoa: (s) => Buffer.from(String(s), 'binary').toString('base64'),
            atob: (b) => Buffer.from(String(b), 'base64').toString('binary'),
            document: doc,
            risuai: api,
            Risuai: api
        };
        sandbox.globalThis = sandbox;
        sandbox.window = sandbox;
        entry.context = vm.createContext(sandbox);
        doc.defaultView = sandbox;
        new vm.Script(script, { filename: `${header.name}.js` }).runInContext(entry.context);
        return entry;
    };
    host.loadFile = (rel, opts) => host.load(fs.readFileSync(path.join(ROOT, rel), 'utf8'), opts);
    host.unload = (name) => {
        const p = host.plugins.get(name);
        if (!p) return;
        for (const fn of p.unloads.splice(0)) { try { fn(); } catch (err) { host.errors.push(err); } }
        p.listeners.clear();
        host.replacers = host.replacers.filter(r => r.plugin !== name);
        host.settings = host.settings.filter(s => s.plugin !== name);
        host.buttons = host.buttons.filter(b => b.plugin !== name);
        host.containers.delete(name);
        host.plugins.delete(name);
    };
    // Mirrors RisuAI: plugins registered in the database are the ones that get (re)loaded.
    host.install = (rel) => {
        const script = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const h = parseHeader(script);
        host.db.plugins = host.db.plugins.filter(p => p.name !== h.name);
        host.db.plugins.push({ name: h.name, displayName: h.displayName, script, version: '3.0', versionOfPlugin: h.version, enabled: true, arguments: {}, realArg: {}, allowedIPC: h.allowedIPC });
        return host.load(script, { quiet: true });
    };
    host.reloadAll = async () => {
        for (const name of [...host.plugins.keys()]) host.unload(name);
        for (const rec of host.db.plugins) if (rec.enabled !== false) host.load(rec.script, { quiet: true });
    };
    host.sandboxOf = (name) => host.plugins.get(name)?.context;
    host.runBeforeRequest = async (messages, type = 'model') => {
        let cur = messages;
        for (const r of host.replacers.filter(x => x.type === 'beforeRequest')) cur = await r.fn(cur, type);
        return cur;
    };
    host.runAfterRequest = async (content, type = 'model') => {
        let cur = content;
        for (const r of host.replacers.filter(x => x.type === 'afterRequest')) cur = await r.fn(cur, type);
        return cur;
    };
    return host;
}

const tick = (n = 20) => new Promise((resolve) => {
    let left = n;
    const step = () => { if (left-- <= 0) resolve(); else setImmediate(step); };
    step();
});
const waitFor = async (pred, timeoutMs = 4000, label = 'condition') => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try { if (await pred()) return true; } catch (_) {}
        await new Promise(r => setTimeout(r, 10));
    }
    throw new Error(`timeout waiting for ${label}`);
};

module.exports = { createRisuHost, parseHeader, tick, waitFor, ROOT, RAW_PREFIX };
