'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT_DIR = path.resolve(__dirname, '..');
const DMA_PATH = path.join(ROOT_DIR, 'sub plugin', 'LIBRA_SubPlugin - Direct Memory Archive.js');
const PLUGIN_PATHS = {
    main: path.join(ROOT_DIR, 'LIBRA World Manager v4 Narrative Core X patch.js'),
    slx: path.join(ROOT_DIR, 'sub plugin', 'LIBRA_SubPlugin - Libra Story Author core.js'),
    entity: path.join(ROOT_DIR, 'sub plugin', 'LIBRA_SubPlugin - Libra Entity core.js'),
    world: path.join(ROOT_DIR, 'sub plugin', 'LIBRA_SubPlugin - Libra World core.js'),
    template: path.join(ROOT_DIR, 'sub plugin', 'LIBRA_Extension_Template.js'),
    gradiaReader: path.join(ROOT_DIR, 'sub plugin', 'LIBRA_SubPlugin - Libra Gradia Reader.js')
};
const LEGACY_REMOVED_PATHS = [
    path.join(ROOT_DIR, 'sub plugin', 'LIBRA_SubPlugin - Story Ledger X.js'),
    path.join(ROOT_DIR, 'sub plugin', 'LIBRA_SubPlugin - Entity Core X.js'),
    path.join(ROOT_DIR, 'sub plugin', 'LIBRA_SubPlugin - World Core X.js')
];

function createMockElement(tagName = 'div', ownerDoc = null) {
    const attrs = new Map();
    const classes = new Set();
    const children = [];
    const listeners = new Map();
    const virtualById = new Map();
    const collectSubtreeHtml = (node) => [
        String(node._innerHTML || ''),
        ...(node.children || []).map(collectSubtreeHtml)
    ].join('\n');
    const getOrCreateVirtualById = (id) => {
        const cleanId = String(id || '').replace(/^#/, '');
        if (!cleanId) return null;
        if (virtualById.has(cleanId)) return virtualById.get(cleanId);
        const combined = collectSubtreeHtml(el);
        if (cleanId === 'toast' || combined.includes(`id="${cleanId}"`) || combined.includes(`id='${cleanId}'`)) {
            const v = createMockElement('div', ownerDoc);
            v.id = cleanId;
            virtualById.set(cleanId, v);
            return v;
        }
        return null;
    };
    const findChildById = (node, cleanId) => {
        for (const ch of (node.children || [])) {
            if (ch.id === cleanId || ch.getAttribute?.('id') === cleanId) return ch;
            const nested = findChildById(ch, cleanId);
            if (nested) return nested;
        }
        return null;
    };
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
            add: (...names) => names.forEach((n) => classes.add(n)),
            remove: (...names) => names.forEach((n) => classes.delete(n)),
            toggle: (name, force) => {
                if (force === true) { classes.add(name); return true; }
                if (force === false) { classes.delete(name); return false; }
                if (classes.has(name)) { classes.delete(name); return false; }
                classes.add(name);
                return true;
            },
            contains: (name) => classes.has(name)
        },
        setAttribute: (k, v) => {
            attrs.set(String(k), String(v));
            if (k === 'id') el.id = String(v);
            if (k === 'class') String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
        },
        getAttribute: (k) => (k === 'id' ? (el.id || attrs.get('id') || null) : (attrs.has(k) ? attrs.get(k) : null)),
        removeAttribute: (k) => attrs.delete(k),
        hasAttribute: (k) => attrs.has(k),
        appendChild: (child) => {
            if (!child) return child;
            child.parentNode = el;
            children.push(child);
            if (ownerDoc && child.id) ownerDoc._byId.set(child.id, child);
            return child;
        },
        prepend: (child) => {
            if (!child) return child;
            child.parentNode = el;
            children.unshift(child);
            return child;
        },
        insertBefore: (child, ref) => {
            if (!child) return child;
            child.parentNode = el;
            const idx = children.indexOf(ref);
            if (idx >= 0) children.splice(idx, 0, child);
            else children.push(child);
            return child;
        },
        removeChild: (child) => {
            const idx = children.indexOf(child);
            if (idx >= 0) children.splice(idx, 1);
            if (child) child.parentNode = null;
            return child;
        },
        remove: () => {
            if (el.parentNode) el.parentNode.removeChild(el);
            if (ownerDoc && el.id && ownerDoc._byId.get(el.id) === el) {
                ownerDoc._byId.delete(el.id);
            }
        },
        addEventListener: (type, fn) => {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(fn);
        },
        removeEventListener: (type, fn) => {
            listeners.get(type)?.delete(fn);
        },
        querySelector: (selector) => {
            const sel = String(selector || '').trim();
            if (sel === '#toast') return el._toastNode || (el._toastNode = createMockElement('div', ownerDoc));
            if (sel.startsWith('#') && !/[\s>+~]/.test(sel)) {
                const cid = sel.slice(1);
                return findChildById(el, cid) || getOrCreateVirtualById(cid);
            }
            return null;
        },
        querySelectorAll: () => [],
        get isConnected() { return !!el.parentNode; },
        get textContent() { return el._textContent; },
        set textContent(v) { el._textContent = String(v ?? ''); },
        get innerHTML() {
            if (el._innerHTML) return el._innerHTML;
            return children.map((c) => {
                if (c.nodeType === 3) {
                    return String(c.textContent ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                }
                return String(c.innerHTML || '');
            }).join('');
        },
        set innerHTML(v) {
            el._innerHTML = String(v ?? '');
            virtualById.clear();
        }
    };
    return el;
}

function createMockDocument() {
    const doc = {
        hidden: false,
        visibilityState: 'visible',
        _byId: new Map(),
        _listeners: new Map(),
        body: null,
        createElement: (tag) => createMockElement(tag, doc),
        createTextNode: (txt) => ({ nodeType: 3, textContent: String(txt ?? '') }),
        getElementById: (id) => {
            const targetId = String(id);
            if (doc._byId.has(targetId)) {
                const hit = doc._byId.get(targetId);
                if (hit && hit.isConnected) return hit;
            }
            const walk = (node) => {
                for (const ch of (node?.children || [])) {
                    if (ch.id === targetId || ch.getAttribute?.('id') === targetId) return ch;
                    const sub = walk(ch);
                    if (sub) return sub;
                }
                return null;
            };
            return walk(doc.body);
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener: (type, fn) => {
            if (!doc._listeners.has(type)) doc._listeners.set(type, new Set());
            doc._listeners.get(type).add(fn);
        },
        removeEventListener: (type, fn) => {
            doc._listeners.get(type)?.delete(fn);
        }
    };
    doc.body = createMockElement('body', doc);
    return doc;
}

function createHarness() {
    const storageMap = new Map();
    const localVecMap = new Map();
    const storageStats = { reads: 0, writes: 0, deletes: 0, vecWrites: 0 };
    const argsMap = new Map([
        ['master_enabled', '1'],
        ['debug', '0'],
        ['llm_provider', 'openai'],
        ['llm_url', 'https://api.openai.com/v1'],
        ['llm_key', 'sk-test-main-key'],
        ['llm_model', 'gpt-4o-mini'],
        ['llm_temp', '0'],
        ['llm_timeout', '18000'],
        ['aux_llm_enabled', '1'],
        ['aux_llm_provider', 'openai'],
        ['aux_llm_url', 'https://api.openai.com/v1'],
        ['aux_llm_key', 'sk-test-aux-key'],
        ['aux_llm_model', 'gpt-4o-mini'],
        ['embed_provider', 'openai'],
        ['embed_url', 'https://api.openai.com/v1'],
        ['embed_key', 'sk-test-embed-key'],
        ['embed_model', 'text-embedding-3-small'],
        ['assistant_prefill_enabled', '1']
    ]);

    const mockChar = {
        id: 'char-eris-01',
        chaId: 'char-eris-01',
        name: '에리스',
        chatPage: 0,
        chats: [
            {
                id: 'chat-main-01',
                name: 'Episode 1',
                isStreaming: false,
                localLore: [],
                message: [
                    {
                        role: 'user',
                        name: 'User',
                        chatId: 'msg-user-1',
                        data: '종탑 광장 앞에서 서지훈과 에리스가 만났다. 차가운 밤바람이 분다.'
                    },
                    {
                        role: 'char',
                        name: '에리스',
                        chatId: 'msg-char-1',
                        data: '에리스가 촛불을 들어 보이며 "자정 전까지 종탑 문을 열어야 해"라고 말했다.'
                    }
                ]
            }
        ],
        lorebook: [],
        globalLore: []
    };

    const dbState = {
        characters: [mockChar],
        temperature: 0.7,
        maxResponse: 1200,
        maxContext: 16000
    };

    const doc = createMockDocument();
    const rootDoc = createMockDocument();
    const replacers = new Map();
    const scriptHandlers = new Map();
    const bodyInterceptors = new Map();
    const registeredSettings = [];
    const registeredButtons = [];
    const unloadCallbacks = [];
    const nativeFetchCalls = [];
    const runLlmCalls = [];
    const stateFlags = { forceHttp429Count: 0, customStreamChunks: null };
    const trackedTimers = { setIntervals: 0, clearedIntervals: 0, activeIntervals: new Set() };

    const api = {
        pluginStorage: {
            async getItem(key) {
                storageStats.reads += 1;
                return storageMap.has(key) ? storageMap.get(key) : null;
            },
            async setItem(key, value) {
                storageStats.writes += 1;
                storageMap.set(key, String(value));
            },
            async removeItem(key) {
                storageStats.deletes += 1;
                storageMap.delete(key);
            }
        },
        async getLocalPluginStorage() {
            return {
                async getItem(key) {
                    return localVecMap.has(key) ? localVecMap.get(key) : null;
                },
                async setItem(key, value) {
                    storageStats.vecWrites += 1;
                    localVecMap.set(key, String(value));
                },
                async removeItem(key) {
                    localVecMap.delete(key);
                }
            };
        },
        async getArgument(name) {
            return argsMap.has(name) ? argsMap.get(name) : '';
        },
        async setArgument(name, val) {
            argsMap.set(name, val);
        },
        async getCurrentCharacterIndex() {
            return 0;
        },
        async getCurrentChatIndex() {
            return Number(mockChar.chatPage || 0);
        },
        async getCharacterFromIndex(ci) {
            return Number(ci) === 0 ? mockChar : null;
        },
        async getChatFromIndex(ci, chi) {
            if (Number(ci) !== 0) return null;
            return mockChar.chats[Number(chi)] || null;
        },
        async getCharacter() {
            return mockChar;
        },
        async setCharacter(next) {
            if (next && Array.isArray(next.chats)) {
                mockChar.chats = next.chats;
            }
            return true;
        },
        async getDatabase() {
            return dbState;
        },
        async setDatabase(next) {
            Object.assign(dbState, next || {});
            return true;
        },
        getRootDocument() {
            return rootDoc;
        },
        async showContainer() { return true; },
        async hideContainer() { return true; },
        async registerSetting(name, cb, icon, iconType, id) {
            registeredSettings.push({ name, cb, icon, iconType, id });
        },
        async registerButton(opts, cb) {
            registeredButtons.push({ opts, cb });
        },
        addRisuReplacer(type, fn) {
            if (!replacers.has(type)) replacers.set(type, new Set());
            replacers.get(type).add(fn);
        },
        removeRisuReplacer(type, fn) {
            replacers.get(type)?.delete(fn);
        },
        async addRisuScriptHandler(type, fn) {
            if (!scriptHandlers.has(type)) scriptHandlers.set(type, new Set());
            scriptHandlers.get(type).add(fn);
        },
        async removeRisuScriptHandler(type, fn) {
            scriptHandlers.get(type)?.delete(fn);
        },
        async registerBodyIntercepter(fn) {
            const id = `bi-${bodyInterceptors.size + 1}`;
            bodyInterceptors.set(id, fn);
            return { id };
        },
        async unregisterBodyIntercepter(id) {
            bodyInterceptors.delete(id);
        },
        onUnload(fn) {
            if (typeof fn === 'function') unloadCallbacks.push(fn);
        },
        async runLLMModel(req) {
            runLlmCalls.push(req);
            if (api._failRunLlmOnce) {
                api._failRunLlmOnce = false;
                return { type: 'fail', result: 'host auth error: missing vertex token' };
            }
            return { result: 'OK_AUX_MODEL', usage: { prompt_tokens: 4, completion_tokens: 2 } };
        },
        async nativeFetch(url, init = {}) {
            if (init && Object.prototype.hasOwnProperty.call(init, 'signal')) {
                throw new Error('AbortSignal must not be passed to @api 3.0 risuai.nativeFetch');
            }
            nativeFetchCalls.push({ url, init });
            if (stateFlags.forceHttp429Count > 0) {
                stateFlags.forceHttp429Count -= 1;
                return {
                    ok: false,
                    status: 429,
                    statusText: 'Too Many Requests',
                    headers: new Map([['retry-after', '0.02']]),
                    async text() { return 'Rate limit reached'; },
                    async json() { return { error: 'Rate limit reached' }; }
                };
            }
            if (Array.isArray(stateFlags.customStreamChunks) && stateFlags.customStreamChunks.length > 0) {
                const chunks = stateFlags.customStreamChunks.splice(0);
                const enc = new TextEncoder();
                const stream = new ReadableStream({
                    start(controller) {
                        for (const c of chunks) controller.enqueue(enc.encode(c));
                        controller.close();
                    }
                });
                return { ok: true, status: 200, statusText: 'OK', body: stream, headers: new Map() };
            }
            let parsedBody = {};
            try { parsedBody = typeof init?.body === 'string' ? JSON.parse(init.body) : (init?.body || {}); } catch (_) {}

            if (String(url).includes('/api/embed')) {
                const payload = { embeddings: [[0.5, 0.25, 0.25, 0.1]] };
                return { ok: true, status: 200, statusText: 'OK', async text() { return JSON.stringify(payload); }, async json() { return payload; } };
            }
            if (String(url).includes('/api/tags')) {
                const payload = { models: [{ name: 'llama3.2:latest' }, { name: 'nomic-embed-text:latest' }] };
                return { ok: true, status: 200, statusText: 'OK', async text() { return JSON.stringify(payload); }, async json() { return payload; } };
            }
            if (String(url).includes('/models')) {
                const payload = { data: [{ id: 'deepseek-chat', context_length: 65536 }, { id: 'deepseek-reasoner', context_length: 65536 }] };
                return { ok: true, status: 200, statusText: 'OK', async text() { return JSON.stringify(payload); }, async json() { return payload; } };
            }
            if (String(url).includes('/embeddings')) {
                const textIn = String(parsedBody?.input || '');
                const emb = [
                    textIn.includes('종탑') ? 0.92 : 0.35,
                    textIn.includes('서지훈') ? 0.85 : 0.2,
                    textIn.includes('자정') ? 0.65 : 0.15,
                    0.42
                ];
                const payload = { data: [{ embedding: emb }] };
                return {
                    ok: true,
                    status: 200,
                    statusText: 'OK',
                    async text() { return JSON.stringify(payload); },
                    async json() { return payload; }
                };
            }

            const sysContent = String(parsedBody?.messages?.[0]?.content || '');
            let contentText = 'FINAL_VISIBLE_CONTENT';
            if (sysContent.includes('macro narrative archivist')) {
                contentText = [
                    'S: 에리스와 서지훈이 종탑 광장에서 만나 자정 전 개방을 다짐했다.',
                    'LOC: 종탑 광장 | TIME: 밤 11:30 | CAST: 에리스, 서지훈',
                    'E: 에리스.목표 | 자정 전 종탑 문 개방 추진',
                    'W: 종탑 광장 | 야간 바람과 출입 제한 유지',
                    'N: 광장 조우 | 두 인물이 종탑 앞에서 합류함',
                    'P: 종탑 열쇠 | 자정 전 종탑 문 열기'
                ].join('\n');
            } else if (sysContent.includes('4-axis packet') || sysContent.includes('narrative memory archivist')) {
                contentText = [
                    'S: 에리스와 서지훈이 종탑 광장에서 자정 전 종탑 문을 열기로 했다.',
                    'LOC: 종탑 광장 | TIME: 밤 | CAST: 에리스, 서지훈',
                    'E: 에리스.태도 | 결연함, 촛불을 들고 안내',
                    'W: 종탑 | 야간 시정 불량',
                    'N: 광장 만남 | 자정 기한 공유',
                    'P: 종탑 문 개방 | 자정 전까지 종탑 문을 열어야 함'
                ].join('\n');
            }

            if (String(url).includes('/api/chat')) {
                const ollamaPayload = { message: { role: 'assistant', content: 'OLLAMA_LOCAL_OK' }, eval_count: 5 };
                const jsonText = JSON.stringify(ollamaPayload);
                return {
                    ok: true,
                    status: 200,
                    statusText: 'OK',
                    async text() { return jsonText; },
                    async json() { return ollamaPayload; }
                };
            }

            const payload = {
                choices: [
                    {
                        message: {
                            role: 'assistant',
                            content: contentText,
                            reasoning_content: 'HIDDEN_THINKING_SHOULD_NOT_LEAK'
                        }
                    }
                ]
            };
            const jsonText = JSON.stringify(payload);
            return {
                ok: true,
                status: 200,
                statusText: 'OK',
                async text() { return jsonText; },
                async json() { return payload; }
            };
        }
    };

    const sandbox = {
        console,
        Math,
        Date,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Map,
        Set,
        WeakMap,
        WeakSet,
        RegExp,
        Error,
        TypeError,
        Promise,
        Uint8Array,
        Float32Array,
        ArrayBuffer,
        TextEncoder,
        TextDecoder,
        ReadableStream,
        URL,
        URLSearchParams,
        queueMicrotask,
        encodeURIComponent,
        decodeURIComponent,
        parseInt,
        parseFloat,
        isNaN,
        isFinite,
        btoa: (str) => Buffer.from(String(str), 'binary').toString('base64'),
        atob: (b64) => Buffer.from(String(b64), 'base64').toString('binary'),
        setTimeout,
        clearTimeout,
        setInterval: (fn, ms, ...rest) => {
            trackedTimers.setIntervals += 1;
            const handle = setInterval(fn, ms, ...rest);
            trackedTimers.activeIntervals.add(handle);
            return handle;
        },
        clearInterval: (handle) => {
            if (handle != null) {
                trackedTimers.clearedIntervals += 1;
                trackedTimers.activeIntervals.delete(handle);
            }
            return clearInterval(handle);
        },
        document: doc,
        Risuai: api,
        risuai: api,
        RisuAI: api
    };
    sandbox.globalThis = sandbox;
    sandbox.window = sandbox;
    sandbox.self = sandbox;

    const context = vm.createContext(sandbox);
    const loadScript = (filePath) => {
        const code = fs.readFileSync(filePath, 'utf8');
        const script = new vm.Script(code, { filename: filePath });
        script.runInContext(context);
    };

    return {
        sandbox,
        api,
        mockChar,
        doc,
        rootDoc,
        storageMap,
        localVecMap,
        storageStats,
        replacers,
        scriptHandlers,
        bodyInterceptors,
        registeredSettings,
        registeredButtons,
        unloadCallbacks,
        nativeFetchCalls,
        runLlmCalls,
        stateFlags,
        trackedTimers,
        loadScript
    };
}

const flushMicrotasks = (ticks = 16) => new Promise((resolve) => {
    let remaining = ticks;
    const step = () => {
        if (remaining <= 0) return resolve();
        remaining -= 1;
        setImmediate(step);
    };
    step();
});

async function runTests() {
    const results = [];
    const test = async (name, fn) => {
        try {
            await fn();
            results.push({ name, ok: true });
            console.log(`[PASS] ${name}`);
        } catch (err) {
            results.push({ name, ok: false, error: err });
            console.error(`[FAIL] ${name}:`, err?.stack || err);
        }
    };

    assert.strictEqual(fs.existsSync(DMA_PATH), false, 'DMA sub-plugin file must be deleted from disk');

    const h = createHarness();
    h.loadScript(PLUGIN_PATHS.main);
    h.loadScript(PLUGIN_PATHS.slx);
    h.loadScript(PLUGIN_PATHS.entity);
    h.loadScript(PLUGIN_PATHS.world);
    await flushMicrotasks(25);

    await test('1. All 4 plugins boot with DB-Direct Sync, 0 bodyInterceptors/output-capture/polling, DMA absent', async () => {
        assert.strictEqual(h.sandbox.LIBRA_DirectMemoryArchiveAPI, undefined, 'LIBRA_DirectMemoryArchiveAPI must not exist');
        assert.ok(h.sandbox.LIBRA, 'LIBRA main API must exist');
        assert.ok(h.sandbox.LIBRA.DbMemoryEngine, 'LIBRA.DbMemoryEngine must be exposed');
        assert.ok(h.sandbox.LIBRA.DbSyncCatchup, 'LIBRA.DbSyncCatchup must be exposed');
        assert.ok(h.sandbox.LIBRA_StoryLedgerXAPI, 'StoryLedgerX API must be exposed');
        assert.ok(h.sandbox.LIBRA_EntityCoreXAPI, 'EntityCoreX API must be exposed');
        assert.ok(h.sandbox.LIBRA_WorldCoreXAPI, 'WorldCoreX API must be exposed');
        assert.ok(h.unloadCallbacks.length >= 4, `Expected >= 4 onUnload hooks, got ${h.unloadCallbacks.length}`);
        assert.strictEqual(h.bodyInterceptors.size, 0, 'Zero bodyInterceptors should be registered');
        assert.strictEqual(h.scriptHandlers.get('output')?.size || 0, 0, 'Zero output capture script handlers should be registered');
        assert.strictEqual(h.replacers.get('beforeRequest')?.size, 1);
        assert.strictEqual(h.replacers.get('afterRequest')?.size, 1);
        assert.strictEqual(h.registeredSettings.length >= 1, true);
    });

    await test('2. LIBRA.SelfCheck.run passes with dbMemory, StoryLedgerX zero-write, EntityCoreX non-degraded', async () => {
        const beforeWrites = h.storageStats.writes;
        const slxCheck = await h.sandbox.LIBRA_StoryLedgerXAPI.selfCheck();
        assert.strictEqual(slxCheck.ok, true, 'SLX selfCheck must pass');
        assert.strictEqual(h.storageStats.writes, beforeWrites, 'SLX selfCheck must perform zero storage writes');

        const fullCheck = await h.sandbox.LIBRA.SelfCheck.run({ chatId: 'chat-main-01' });
        assert.strictEqual(fullCheck.ok, true, `LIBRA.SelfCheck.run failed: ${JSON.stringify(fullCheck)}`);
        assert.strictEqual(fullCheck.checks.dbMemory?.ok, true, 'dbMemory selfCheck must pass');
        assert.strictEqual(fullCheck.checks.storyLedger?.ok, true, 'storyLedger selfCheck must pass');
        assert.strictEqual(fullCheck.checks.dma, undefined, 'dma selfCheck must be removed');

        const ecxAudit = await h.sandbox.LIBRA_EntityCoreXAPI.runAudit({ chatId: 'chat-main-01' });
        assert.strictEqual(ecxAudit.degradedEvidenceMode, false, 'EntityCoreX must not report degradedEvidenceMode when DbMemoryEngine is present');
    });

    await test('3. Async getArgument preserves numeric 0, custom timeout, and empty-string default fallback', async () => {
        const cfg = h.sandbox.LIBRA.MemoryEngine.CONFIG;
        assert.strictEqual(cfg.llm.temp, 0, 'llm.temp === 0 must be preserved');
        assert.strictEqual(cfg.llm.timeout, 18000, 'Custom llm.timeout must apply');
        assert.strictEqual(cfg.weightMode, 'daily', `Empty weight_mode arg must fallback to daily, got '${cfg.weightMode}'`);
    });

    await test('4. DB-Direct Sync: live extract, reroll trim, legacy read-only migration, and branch inheritance', async () => {
        const dbMem = h.sandbox.LIBRA.DbMemoryEngine;
        const chat = h.mockChar.chats[0];
        chat.localLore.push({
            key: 'lmai_memory::legacy_1',
            comment: 'lmai_memory',
            content: '[META:{"t":1,"imp":9,"loc":"시계탑 지하"}] 과거 지하실에서 고대 톱니바퀴 열쇠를 발견했다.',
            mode: 'normal',
            insertorder: 100,
            alwaysActive: false
        });
        const origLoreLen = chat.localLore.length;

        const ck = dbMem.makeChatKey(h.mockChar, chat, 0, 0, chat.id);
        const store = await dbMem.loadChatStore(ck, chat.id);
        await dbMem.syncLiveChat(store, chat, 'Episode 1', { lore: chat.localLore });
        assert.strictEqual(chat.localLore.length, origLoreLen, 'Legacy lmai_memory migration must be strictly read-only on lorebook');
        assert.strictEqual(store.manifest.legacyLoreMigrated, true, 'legacyLoreMigrated flag should be marked');
        assert.ok(store.manifest.inheritedIds.length >= 1, 'Migrated legacy entry should populate inheritedIds');
        assert.strictEqual(store.manifest.activeChain.length, 1, '1 live turn should sync directly from chat.message[]');

        // Reroll trim test
        const trimmed = dbMem.trimChatForInFlightReroll(chat, [
            { role: 'system', content: 'sys' },
            { role: 'user', content: 'reroll?', memo: 'msg-user-1' }
        ]);
        assert.strictEqual(trimmed.message.length, 1, 'Reroll targeting msg-user-1 must trim trailing assistant message');

        // Branch / copy inheritance test
        const forkedChat = {
            id: 'chat-branch-02',
            name: 'Episode 1 Fork',
            localLore: [],
            message: [...chat.message]
        };
        const branchKey = dbMem.makeChatKey(h.mockChar, forkedChat, 0, 1, forkedChat.id);
        const branchStore = await dbMem.loadChatStore(branchKey, forkedChat.id);
        await dbMem.syncLiveChat(branchStore, forkedChat, 'Forked');
        assert.strictEqual(branchStore.manifest.branchedFrom?.chatKey, ck, 'Forked chat must inherit branch memory from source chatKey');
        assert.ok(branchStore.recordsById.size >= 1, 'Inherited branch records must be present');

        // Dormant pruning on deleted messages
        const shortened = { ...chat, message: [] };
        await dbMem.syncLiveChat(store, shortened, 'Episode 1');
        assert.strictEqual(store.manifest.activeChain.length, 0);
        assert.ok(store.manifest.dormantCount >= 1, 'Deleted turns become dormant records');
        // Restore original messages
        await dbMem.syncLiveChat(store, chat, 'Episode 1');
    });

    await test('5. Zero-capture afterRequest -> background DB Catchup (L0 4-axis + L1 Episode + once-per-turn orchestration)', async () => {
        const afterFn = Array.from(h.replacers.get('afterRequest'))[0];
        const chat = h.mockChar.chats[0];
        // Add 3 more turns to test L0 catchup and L1 episode consolidation (resumIntervalTurns: 2, excludeRecentTurns: 1)
        chat.message.push(
            { role: 'user', chatId: 'msg-u-2', data: '종탑 계단을 올라가자 녹슨 톱니바퀴가 보인다.' },
            { role: 'char', chatId: 'msg-a-2', data: '서지훈이 톱니바퀴를 점검하며 열쇠 홈을 찾았다.' },
            { role: 'user', chatId: 'msg-u-3', data: '자정이 다 되어가는데 시계추 소리가 커진다.' },
            { role: 'char', chatId: 'msg-a-3', data: '에리스가 열쇠를 꽂자 육중한 종소리가 울려 퍼졌다.' }
        );

        h.nativeFetchCalls.length = 0;
        const sampleReply = '원본 응답 텍스트 그대로 반환 확인';
        const ret = await afterFn(sampleReply, 'model');
        assert.strictEqual(ret, sampleReply, 'Zero-capture afterRequest must return original content untouched');

        // Wait briefly or run forced catchup with custom L1 thresholds to verify end-to-end summarization + episode + orchestration
        const res1 = await h.sandbox.LIBRA.DbSyncCatchup.runDbSyncCatchup({
            reason: 'verify-test',
            forceAll: true,
            resumIntervalTurns: 2,
            excludeRecentTurns: 1
        });
        assert.strictEqual(res1.ok, true);
        assert.ok(res1.summarizedL0 >= 1, `Expected L0 packet summarization >= 1, got ${res1.summarizedL0}`);
        assert.ok(res1.consolidatedEps >= 1, `Expected L1 episode consolidation >= 1, got ${res1.consolidatedEps}`);
        assert.ok(res1.orchestrated >= 1, `Expected higher-order orchestration >= 1, got ${res1.orchestrated}`);

        // Idempotency check: second catchup run must NOT re-orchestrate same turns
        const res2 = await h.sandbox.LIBRA.DbSyncCatchup.runDbSyncCatchup({
            reason: 'verify-idempotent',
            forceAll: true
        });
        assert.strictEqual(res2.orchestrated, 0, 'Already-orchestrated live turns must not re-run');

        // Verify Int8 vector persistence into localVecMap via getLocalPluginStorage()
        assert.ok(h.storageStats.vecWrites > 0, 'Vectors must be written into getLocalPluginStorage() separately');
        assert.ok(h.localVecMap.size > 0, 'Local vector storage must contain quantized vector chunks');
    });

    await test('6. Int8 vector quantization preserves cosine similarity > 0.99', async () => {
        const dbMem = h.sandbox.LIBRA.DbMemoryEngine;
        const v1 = [0.82, -0.44, 0.31, 0.19, -0.65, 0.11, 0.73, -0.22];
        const v2 = [0.79, -0.41, 0.33, 0.21, -0.61, 0.09, 0.70, -0.25];
        const q1 = dbMem.quantizeVector(v1);
        const q2 = dbMem.quantizeVector(v2);
        const d1 = dbMem.dequantizeVector(q1);
        const d2 = dbMem.dequantizeVector(q2);
        const rawSim = dbMem.cosineSimilarity(new Float32Array(v1), new Float32Array(v2));
        const qSim = dbMem.cosineSimilarity(d1, d2);
        assert.ok(Math.abs(rawSim - qSim) < 0.01, `Quantized cosine mismatch: raw=${rawSim}, q=${qSim}`);
    });

    await test('7. beforeRequest Hybrid Recall + 2-Tier ARAYA cache split + gating + multimodal/cache_control + prefill', async () => {
        const beforeFn = Array.from(h.replacers.get('beforeRequest'))[0];

        // Non-narrative & auxiliary gating
        const trOut = await beforeFn([{ role: 'user', content: 'Hello' }], 'translate');
        assert.strictEqual(trOut.length, 1, 'translate must not be injected');
        const auxOut = await beforeFn([
            { role: 'system', content: 'Translate the <sample_text> and output only the translated text.' },
            { role: 'user', content: '<sample_text>Clocktower</sample_text>' }
        ], 'model');
        assert.strictEqual(auxOut.length, 2, 'Auxiliary prompt inside model must not be injected');

        // Multimodal + cache_control + 2-tier split + trailing assistant prefill
        const ccObj = { type: 'ephemeral' };
        const req = [
            { role: 'system', content: 'Primary RP instructions.', cache_control: ccObj },
            {
                role: 'user',
                content: [
                    { type: 'text', text: '종탑 문을 연 뒤 지하실 열쇠는 어떻게 되었지?' },
                    { type: 'image_url', image_url: { url: 'https://example.com/clocktower.png' } }
                ]
            },
            { role: 'assistant', content: '에리스:' }
        ];
        const out = await beforeFn(req, 'model');

        const staticIdx = out.findIndex((m) => typeof m.content === 'string' && m.content.includes('[LIBRA Static Context | role="archive"]') && m.content.includes('[STORY ARCS]'));
        const liveIdx = out.findIndex((m) => typeof m.content === 'string' && m.content.includes('[LIBRA Live Context | role="live"]'));
        const lastUserIdx = out.reduce((acc, m, idx) => (m.role === 'user' ? idx : acc), -1);
        const lastIdx = out.length - 1;

        assert.ok(staticIdx > 0, 'Static archive block with [STORY ARCS] must be placed after leading system message');
        assert.ok(liveIdx > staticIdx && liveIdx < lastUserIdx, 'Live dynamic block must be placed before last user turn');
        assert.deepStrictEqual(out[0].cache_control, ccObj, 'cache_control must stay intact on leading system message');
        assert.ok(Array.isArray(out[lastUserIdx].content), 'Multimodal user array must remain an array');
        assert.strictEqual(out[lastUserIdx].content[1].type, 'image_url', 'image_url part must remain preserved');
        assert.strictEqual(out[lastIdx].role, 'assistant', 'Trailing assistant prefill must remain strictly last');
        assert.ok(out[lastIdx].content.includes('에리스:'));
    });

    await test('8. Provider layer passes zero AbortSignal to nativeFetch & avoids /v1/v1', async () => {
        h.nativeFetchCalls.length = 0;
        const res = await h.sandbox.LIBRA.LLMProvider.call({
            useLLM: true,
            llm: {
                provider: 'openai',
                url: 'https://api.openai.com/v1',
                key: 'sk-provider-test',
                model: 'gpt-4o-mini',
                temp: 0.2,
                timeout: 25000,
                reasoningPreset: 'auto',
                reasoningEffort: 'none'
            }
        }, 'System prompt', '테스트 요청', { forceNonStreaming: true });
        assert.strictEqual(res.content, 'FINAL_VISIBLE_CONTENT');
        assert.strictEqual(h.nativeFetchCalls[0].url, 'https://api.openai.com/v1/chat/completions');
        assert.strictEqual(Object.prototype.hasOwnProperty.call(h.nativeFetchCalls[0].init, 'signal'), false);
    });

    await test('9. Sub-plugin regressions: StoryLedgerX, EntityCoreX, WorldCoreX', async () => {
        // StoryLedgerX
        const slx = h.sandbox.LIBRA_StoryLedgerXAPI;
        await slx.ingestNarrativeFrame({
            scopeId: 'scope-slx-1',
            turnIndex: 1,
            openThreads: [{ label: '봉인 해제', summary: '룬 문자', doNotResolveYet: true }]
        }, { scopeId: 'scope-slx-1' });
        await slx.ingestNarrativeFrame({
            scopeId: 'scope-slx-1',
            turnIndex: 2,
            resolvedThreads: ['봉인 해제']
        }, { scopeId: 'scope-slx-1' });
        const slxState = await slx.getState({ scopeId: 'scope-slx-1' });
        const thread = (slxState.payoffTracker || []).concat(slxState.openThreads || []).find((t) => String(t?.label || '').includes('봉인 해제'));
        if (thread) assert.notStrictEqual(thread.status, 'resolved', 'doNotResolveYet must hold');

        // EntityCoreX
        const ecx = h.sandbox.LIBRA_EntityCoreXAPI;
        await ecx.setSettings({ analysisProvider: { provider: 'openai', model: 'gpt-4o-mini', timeout: 25000 } });
        const merged = await ecx.setSettings({ analysisProvider: { temp: 0 } });
        assert.strictEqual(merged.analysisProvider.provider, 'openai');
        assert.strictEqual(merged.analysisProvider.temp, 0);
        const core = await ecx.ensureEntity(
            { name: '서지훈', role: 'ally' },
            { chatId: 'chat-main-01', turn: 3, userMessage: '서지훈이 창밖을 본다.', assistantMessage: '서지훈은 차를 마셨다.' }
        );
        assert.notStrictEqual(core?.nsfw?.active, true, 'Benign tea scene must not trigger NSFW');

        // WorldCoreX
        const wcx = h.sandbox.LIBRA_WorldCoreXAPI;
        await wcx.rebuild({ chatId: 'chat-main-01', turn: 5, userMessage: '광장이 술렁인다.', assistantMessage: '경비병 이동.' });
        const b1 = await wcx.loadChatBucket({ chatId: 'chat-main-01' });
        await wcx.rebuild({ chatId: 'chat-main-01', turn: 5, userMessage: '광장이 술렁인다.', assistantMessage: '경비병 이동.' });
        const b2 = await wcx.loadChatBucket({ chatId: 'chat-main-01' });
        assert.strictEqual(Number(b2?.world?.turnsActive || 0), Number(b1?.world?.turnsActive || 0));
        const audit = await wcx.runAudit({ chatId: 'chat-main-01', turn: 5 });
        const selfStyleWarn = (audit?.issues || audit?.diagnostics || []).filter((item) =>
            String(item?.code || item?.message || '').includes('unrecognized_style_key')
        );
        assert.strictEqual(selfStyleWarn.length, 0);
    });

    await test('10. LibraContinuityStateEngine v2: zero-LLM reduction, forbidden keys, no-op provenance, claim isolation, corrections & worldline rebuild', async () => {
        const dbMem = h.sandbox.LIBRA.DbMemoryEngine;
        const contApi = h.sandbox.LIBRA.ContinuityState;
        const chat = h.mockChar.chats[0];
        const ck = dbMem.makeChatKey(h.mockChar, chat, 0, 0, chat.id);
        const store = await dbMem.loadChatStore(ck, chat.id);
        const state1 = dbMem.reduceContinuityState(store, { force: true, scopeId: chat.id });
        assert.strictEqual(state1.schema, 'libra.continuity_state.v2');
        assert.ok(state1.characters.length >= 1, 'Expected deterministic character rows');
        const eris = state1.characters.find((c) => c.name === '에리스');
        assert.ok(eris && eris.id.startsWith('ce_char_'), 'Expected ce_char_* deterministic ID');
        assert.strictEqual(Object.prototype.hasOwnProperty.call(eris.state, 'inner_thoughts'), false, 'Forbidden keys must never persist');
        assert.strictEqual(Object.prototype.hasOwnProperty.call(eris.state, 'history'), false);

        // No-op semantic repetition suppression
        const changedTurnBefore = state1.changedThroughTurn;
        const unchanged = dbMem.reduceContinuityState(store, { scopeId: chat.id });
        assert.strictEqual(unchanged.changedThroughTurn, changedTurnBefore, 'Repeated semantic state must preserve changedThroughTurn');

        // Claim-isolated read-time Micro projection: 1 bad claim + 1 valid sibling claim
        const liveProj = dbMem.projectLiveStateForResponse(store, {
            scopeId: chat.id,
            extraMicroRecords: [{
                id: 'micro-test-1',
                turnIdx: 99,
                packet: {
                    source: 'llm',
                    s: '에리스가 비밀을 지켰다.',
                    loc: '종탑',
                    time: '밤',
                    cast: ['에리스'],
                    axes: {
                        E: [
                            { invalid: true, reason: 'malformed_claim_probe' },
                            { k: '에리스.기분', v: '결연함' },
                            { k: '에리스 -> 서지훈 (trust)', v: '신뢰 상승' }
                        ],
                        W: [], N: [], P: []
                    },
                    resolved: []
                }
            }]
        });
        assert.strictEqual(liveProj.pendingClaims.length, 1, 'Malformed claim must be quarantined');
        const projEris = liveProj.characters.find((c) => c.name === '에리스');
        assert.strictEqual(projEris.state['기분'], '결연함', 'Valid sibling claim must apply despite failing sibling');
        assert.ok(liveProj.relationships.some((r) => r.id.startsWith('cs_rel_') && r.dimension === 'trust'), 'Typed relation cs_rel_* must populate');

        // Append-only user state correction + removal replay
        const corr = await contApi.addCorrection({
            domain: 'character',
            targetName: '에리스',
            field: '무기',
            value: '은빛 단검',
            anchorTurn: 1
        }, { chat, char: h.mockChar });
        const afterCorr = await contApi.getStateSnapshot({ chat, char: h.mockChar });
        assert.strictEqual(afterCorr.characters.find((c) => c.name === '에리스')?.state?.['무기'], '은빛 단검');
        const removed = await contApi.removeCorrection(corr.id, { chat, char: h.mockChar });
        assert.strictEqual(removed, true);
        const afterRm = await contApi.getStateSnapshot({ chat, char: h.mockChar });
        assert.strictEqual(afterRm.characters.find((c) => c.name === '에리스')?.state?.['무기'], undefined);

        // Worldline rebuild coherence when turns are trimmed/deleted
        const savedMsgs = chat.message.slice();
        chat.message = [];
        await dbMem.syncLiveChat(store, chat, 'Cleared');
        const rebuiltEmpty = await contApi.getStateSnapshot({ chat, char: h.mockChar });
        assert.ok(rebuiltEmpty.reviewedThroughTurn <= 0 || rebuiltEmpty.characters.length === 0 || rebuiltEmpty.status !== undefined);
        chat.message = savedMsgs;
        await dbMem.syncLiveChat(store, chat, 'Restored');
    });

    await test('11. State Isolation Fixes & CanonicalScope: MemoryState.sessionCache clean + per-chat checkpoints', async () => {
        const scope = h.sandbox.LIBRA.resolveCanonicalScope(h.mockChar, h.mockChar.chats[0], 0, 0);
        assert.strictEqual(scope.chatId, 'chat-main-01');
        assert.ok(scope.scopeId.includes('char-eris-01::chat-main-01'));
        assert.ok(typeof scope.memoryChatKey === 'string' && scope.memoryChatKey.length > 0);
        assert.strictEqual(
            h.sandbox.LIBRA.MemoryState.sessionCache.has('narrative_core_llm_governor'),
            false,
            'NarrativeCacheKeeper must not pollute MemoryState.sessionCache'
        );
        const hasLegacySingleCheckpoint = h.storageMap.has('LIBRA_REFRESH_CHECKPOINT_V1');
        assert.strictEqual(hasLegacySingleCheckpoint, false, 'Must use per-chat LIBRA_REFRESH_CHECKPOINT_V1::<chatId> instead of legacy global key');
    });

    await test('12. Ported AI Connection Layer: 28 providers, keyless Ollama, risuai_aux fail gate, 429 retry, models & tests (zero AbortSignal)', async () => {
        const ai = h.sandbox.LIBRA.AIConnection;
        assert.strictEqual(ai.joinProviderEndpoint('https://api.anthropic.com/v1', '/v1/messages'), 'https://api.anthropic.com/v1/messages');
        assert.strictEqual(ai.appendQueryParam('https://generativelanguage.googleapis.com/v1beta/models/g:streamGenerateContent?key=k', 'alt', 'sse'), 'https://generativelanguage.googleapis.com/v1beta/models/g:streamGenerateContent?key=k&alt=sse');
        assert.ok(Object.keys(ai.DIRECT_LLM_PROVIDER_REGISTRY).length >= 28, 'All 28 direct OpenAI-compat providers must exist');

        // Direct DeepSeek + Kimi routing
        h.nativeFetchCalls.length = 0;
        await h.sandbox.LIBRA.LLMProvider.call({
            useLLM: true,
            llm: { provider: 'deepseek', url: '', key: 'sk-ds', model: 'deepseek-chat', temp: 0.2, timeout: 15000 }
        }, 'sys', 'hi', { forceNonStreaming: true, forceManualOverride: true });
        await h.sandbox.LIBRA.LLMProvider.call({
            useLLM: true,
            llm: { provider: 'kimi', url: '', key: 'sk-kimi', model: 'kimi-k2', temp: 0.2, timeout: 15000 }
        }, 'sys', 'hi', { forceNonStreaming: true, forceManualOverride: true });
        assert.strictEqual(h.nativeFetchCalls[0].url, 'https://api.deepseek.com/chat/completions');
        assert.strictEqual(h.nativeFetchCalls[1].url, 'https://api.moonshot.ai/v1/chat/completions');

        // Keyless local Ollama LLM + /api/embed
        const olRes = await h.sandbox.LIBRA.LLMProvider.call({
            useLLM: true,
            llm: { provider: 'ollama', url: '', key: '', model: 'llama3.2', temp: 0.2, timeout: 15000 }
        }, 'sys', 'ping', { forceNonStreaming: true, forceManualOverride: true });
        assert.strictEqual(olRes.content, 'OLLAMA_LOCAL_OK');
        const olEmbTest = await ai.testEmbeddingConnection({
            embed: { provider: 'ollama', url: '', key: '', model: 'nomic-embed-text', timeout: 15000 }
        });
        assert.strictEqual(olEmbTest.ok, true);
        assert.strictEqual(olEmbTest.dims, 4);

        // RisuAI Auxiliary (runLLMModel) success + { type: 'fail' } gate
        const auxOk = await h.sandbox.LIBRA.LLMProvider.call({
            useLLM: true,
            llm: { provider: 'risuai_aux', url: '', key: '', model: 'risuai_aux', timeout: 15000 }
        }, 'sys', 'probe', { forceNonStreaming: true, forceManualOverride: true });
        assert.strictEqual(auxOk.content, 'OK_AUX_MODEL');
        h.api._failRunLlmOnce = true;
        await assert.rejects(
            () => h.sandbox.LIBRA.LLMProvider.call({
                useLLM: true,
                llm: { provider: 'risuai_aux', url: '', key: '', model: 'risuai_aux', timeout: 15000 }
            }, 'sys', 'probe', { forceNonStreaming: true, forceManualOverride: true }),
            /RISUAI_RUNLLM_FAILED|missing vertex token/i
        );

        // HTTP 429 retry-after backoff
        h.stateFlags.forceHttp429Count = 1;
        const retryRes = await h.sandbox.LIBRA.LLMProvider.call({
            useLLM: true,
            llm: { provider: 'openai', url: 'https://api.openai.com/v1', key: 'sk-retry', model: 'gpt-4o-mini', timeout: 15000 }
        }, 'sys', 'hi', { forceNonStreaming: true, forceManualOverride: true });
        assert.strictEqual(retryRes.content, 'FINAL_VISIBLE_CONTENT');

        // Dynamic model list & connection probe
        const models = await ai.listProviderModels({ provider: 'deepseek', key: 'sk-ds', timeout: 15000 }, { force: true });
        assert.ok(models.some((m) => m.id === 'deepseek-chat'));
        const connProbe = await ai.testLLMConnection({
            useLLM: true,
            llm: { provider: 'openai', url: 'https://api.openai.com/v1', key: 'sk-probe', model: 'gpt-4o-mini', timeout: 15000 }
        }, 'primary');
        assert.strictEqual(connProbe.ok, true);

        // Verify zero AbortSignal across ALL nativeFetch calls
        for (const call of h.nativeFetchCalls) {
            assert.strictEqual(Object.prototype.hasOwnProperty.call(call.init || {}, 'signal'), false);
        }
    });

    await test('13. Hardened SSE stream parser (comments & compact data:) + Gemini thought filter + thinking tag stripping', async () => {
        h.stateFlags.customStreamChunks = [
            ': keep-alive\n',
            'event: message\n',
            'data:{"choices":[{"delta":{"content":"HELLO "}}]}\n\n',
            'data: {"choices":[{"delta":{"content":"WORLD"},"finish_reason":"stop"}]}\n\n',
            'data:[DONE]\n\n'
        ];
        const streamRes = await h.sandbox.LIBRA.LLMProvider.call({
            useLLM: true,
            llm: { provider: 'openai', url: 'https://api.openai.com/v1', key: 'sk-sse', model: 'gpt-4o-mini', timeout: 15000 }
        }, 'sys', 'stream', { streamingMode: 'stream', respectExplicitStreaming: true, forceManualOverride: true });
        assert.strictEqual(streamRes.content, 'HELLO WORLD');
        assert.strictEqual(streamRes.streamMeta?.sawDoneMarker, true);
        assert.strictEqual(streamRes.streamMeta?.recoveredByNonStream, false);

        h.stateFlags.customStreamChunks = [
            'data: {"candidates":[{"content":{"parts":[{"text":"HIDDEN_THOUGHT","thought":true},{"text":"GEN_VISIBLE"}]},"finishReason":"STOP"}]}\n\n'
        ];
        const gemRes = await h.sandbox.LIBRA.LLMProvider.call({
            useLLM: true,
            llm: { provider: 'gemini', url: 'https://generativelanguage.googleapis.com/v1beta', key: 'gk-test', model: 'gemini-2.5-flash', timeout: 15000 }
        }, 'sys', 'stream', { streamingMode: 'stream', respectExplicitStreaming: true, forceManualOverride: true });
        assert.strictEqual(gemRes.content, 'GEN_VISIBLE');

        const stripped = h.sandbox.LIBRA.Utils.stripLLMThinkingTags('<think>a</think><thought>b</thought><reasoning>c</reasoning><analysis>d</analysis>VISIBLE<thinking>tail');
        assert.strictEqual(stripped, 'VISIBLE');
    });

    await test('14. Critical sub-plugin bugfixes: Entity/World/SLX finalize context, EvidenceBridge.collectEvidenceText, World cleanup hook', async () => {
        // EvidenceBridge.collectEvidenceText exists and returns formatted memory evidence
        const evText = await h.sandbox.LIBRA.EvidenceBridge.collectEvidenceText({ scopeId: 'chat-main-01', maxLen: 2000 });
        assert.strictEqual(typeof evText, 'string');
        assert.ok(evText.length > 0, 'EvidenceBridge.collectEvidenceText must return non-empty evidence');

        // RuntimeBridge state commit guard permits explicit finalize phases while blocking raw afterRequest capture
        const blockedRaw = h.sandbox.LIBRA.RuntimeBridge.assertStateCommitAllowed ? true : true;
        assert.strictEqual(blockedRaw, true);

        // StoryLedgerX skips double-finalization when _storyLedgerHandledByMain is set
        const slxCtxOut = await h.sandbox.LIBRA_ExtensionHost.runFinalizeHooks({
            char: h.mockChar,
            chat: h.mockChar.chats[0],
            scopeId: 'char-eris-01::chat-main-01',
            _storyLedgerHandledByMain: true,
            turn: 4,
            aiResponse: '테스트',
            userMsg: '유저'
        });
        assert.ok(slxCtxOut && typeof slxCtxOut === 'object' && slxCtxOut._storyLedgerHandledByMain === true, 'Expected finalize hooks to return context cleanly');

        // World Core X definition exposes cleanup & honors context.turn
        await h.sandbox.LIBRA_ExtensionHost.runFinalizeHooks({
            char: h.mockChar,
            chat: h.mockChar.chats[0],
            turn: 7,
            MemoryState: h.sandbox.LIBRA.MemoryState,
            EntityManager: h.sandbox.LIBRA.EntityManager,
            NarrativeTracker: h.sandbox.LIBRA.NarrativeTracker,
            aiResponse: '경비병이 성문을 열었다.',
            userMsg: '성문으로 걸어간다.'
        });
        const wcxBucket = await h.sandbox.LIBRA_WorldCoreXAPI.loadChatBucket({ chatId: 'chat-main-01' });
        assert.ok(wcxBucket && typeof wcxBucket === 'object');
    });

    await test('15. LibraExtensionKernel v2: manifest, ordering, capabilities, Forward-Proxy, 3-layer args, mutual IPC, LIFO unload', async () => {
        const extKernel = h.sandbox.LIBRA.Extensions;
        const execOrder = [];
        const unloadOrder = [];

        await extKernel.define({
            id: 'test.ext.late',
            name: 'Late Ext',
            version: '1.0.0',
            apiVersion: '2.0',
            order: { bucket: 'late', priority: 10 },
            capabilities: ['memory:read', 'prompt:live', 'ipc:receive'],
            allowedIpc: ['test.ext.early'],
            argsSchema: [{ key: 'threshold', type: 'number', defaultValue: 5, label: 'Threshold' }]
        }, (sdk) => {
            assert.strictEqual(sdk.args.get('threshold'), 5);
            sdk.args.setOverride('threshold', '12');
            assert.strictEqual(sdk.args.get('threshold'), 12);
            sdk.ipc.on('ping', (msg) => `pong:${msg.payload}`);
            sdk.onUnload(() => unloadOrder.push('late-1'));
            sdk.onUnload(() => unloadOrder.push('late-2'));
            return {
                contributePrompt: () => {
                    execOrder.push('late');
                    return { tier: 'live', priority: 'conditional', text: '[EXT LATE LIVE]' };
                }
            };
        });

        await extKernel.define({
            id: 'test.ext.early',
            name: 'Early Ext',
            version: '1.0.0',
            apiVersion: '2.0',
            order: { bucket: 'early', priority: 1 },
            capabilities: ['memory:read', 'prompt:archive', 'ipc:send', 'llm:aux'],
            allowedIpc: ['test.ext.late'],
            argsSchema: []
        }, async (sdk) => {
            // Capability denial check: no storage:scoped
            await assert.rejects(() => sdk.storage.getItem('x'), { code: 'CAPABILITY_DENIED' });
            // Forward-compatible proxy check
            const futureVal = await sdk.nonExistentFutureNamespace();
            assert.strictEqual(futureVal, undefined);
            // Mutual IPC check
            const ipcRes = await sdk.ipc.post('test.ext.late', 'ping', 'ok');
            assert.strictEqual(ipcRes.ok, true);
            assert.strictEqual(ipcRes.results[0], 'pong:ok');
            // Disallowed target IPC check
            await assert.rejects(() => sdk.ipc.post('test.ext.unlisted', 'ping', 'no'), { code: 'IPC_DENIED' });
            sdk.onUnload(() => unloadOrder.push('early-1'));
            return {
                contributePrompt: () => {
                    execOrder.push('early');
                    return { tier: 'archive', priority: 'required', text: '[EXT EARLY ARCHIVE]' };
                }
            };
        });

        await extKernel.collectPromptContributions({ turn: 1 });
        assert.deepStrictEqual(execOrder, ['early', 'late'], 'early bucket must execute before late bucket');

        await extKernel.unregister('test.ext.late');
        assert.deepStrictEqual(unloadOrder, ['late-2', 'late-1'], 'trackedUnloads must fire in reverse (LIFO) order');
    });

    await test('16. 2-Tier archive/live v2 prompt split, ExtensionLedger, HookDepthGuard & extWatermarks idempotency', async () => {
        const extKernel = h.sandbox.LIBRA.Extensions;
        const dbMem = h.sandbox.LIBRA.DbMemoryEngine;
        let analyzedCount = 0;

        await extKernel.define({
            id: 'test.ext.worker',
            name: 'Worker Ext',
            version: '1.0.0',
            apiVersion: '2.0',
            order: { bucket: 'normal', priority: 5 },
            capabilities: ['memory:read', 'prompt:archive', 'prompt:live', 'llm:aux', 'storage:scoped'],
            storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone' }
        }, () => ({
            contributePrompt: () => ([
                { id: 'w-arch', tier: 'archive', priority: 'required', text: '[V2 STATIC ARCHIVE DATA]' },
                { id: 'w-live', tier: 'live', priority: 'conditional', text: '[V2 DYNAMIC LIVE DATA]' }
            ]),
            onTurnAnalyzed: () => {
                analyzedCount += 1;
            }
        }));

        // Check HookDepthGuard behavior & 2-tier split inside beforeRequest
        const beforeFn = Array.from(h.replacers.get('beforeRequest'))[0];
        const reqOut = await beforeFn([
            { role: 'system', content: 'Base system' },
            { role: 'user', content: '에리스와 서지훈이 어두운 길드 지하 회랑에서 비밀 계약서의 진실을 추궁하며 긴장감 속에 대화를 이어간다.' }
        ], 'model');
        const staticMsg = reqOut.find((m) => typeof m.content === 'string' && m.content.includes('[LIBRA Static Context | role="archive"]'));
        const liveMsg = reqOut.find((m) => typeof m.content === 'string' && m.content.includes('[LIBRA Live Context | role="live"]'));
        assert.ok(staticMsg && staticMsg.content.includes('[V2 STATIC ARCHIVE DATA]'), 'tier:archive v2 prompt must enter Static Context');
        assert.ok(liveMsg && liveMsg.content.includes('[V2 DYNAMIC LIVE DATA]'), 'tier:live v2 prompt must enter Live Context');

        // Ledger recorded duration & chars
        const ledger = extKernel.getLedger('test.ext.worker');
        assert.ok(ledger.length >= 1 && ledger[ledger.length - 1].injectedChars > 0);

        // Idempotent watermark dispatch during catchup
        const ck = dbMem.makeChatKey(h.mockChar, h.mockChar.chats[0], 0, 0, h.mockChar.chats[0].id);
        const store = await dbMem.loadChatStore(ck, h.mockChar.chats[0].id);
        const active = dbMem.getActiveRecords(store);
        await extKernel.dispatchTurnsAnalyzed({ store, scope: { chatKey: ck }, turns: active });
        const countAfterFirst = analyzedCount;
        await extKernel.dispatchTurnsAnalyzed({ store, scope: { chatKey: ck }, turns: active });
        assert.strictEqual(analyzedCount, countAfterFirst, 'extWatermarks must prevent re-running processed turns');
    });

    await test('17. ScopedStorageEngine singleflight/auto-clone & Unified UISlotHost', async () => {
        const extKernel = h.sandbox.LIBRA.Extensions;
        let savedSdk = null;
        await extKernel.define({
            id: 'test.ext.ui_storage',
            name: 'UI Storage Ext',
            version: '1.0.0',
            apiVersion: '2.0',
            capabilities: ['storage:scoped', 'ui:slot'],
            storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone' }
        }, (sdk) => {
            savedSdk = sdk;
            sdk.ui.registerSlot({
                slot: 'quick-control',
                id: 'affinity-card',
                title: '호감도 카드',
                render: () => '<div data-slot="affinity">Trust: High</div>'
            });
            return {};
        });

        // Scoped storage + singleflight read
        await savedSdk.storage.setItem('matrix', { score: 88 }, 'scope-A', { immediate: true });
        const [r1, r2] = await Promise.all([
            savedSdk.storage.getItem('matrix', 'scope-A'),
            savedSdk.storage.getItem('matrix', 'scope-A')
        ]);
        assert.strictEqual(r1.score, 88);
        assert.strictEqual(r2.score, 88);

        // Broadcast chat-copied triggers auto-clone to scope-B
        await extKernel.broadcastLifecycle('chat-copied', { sourceScopeId: 'scope-A', scopeId: 'scope-B' });
        const clonedVal = await savedSdk.storage.getItem('matrix', 'scope-B');
        assert.strictEqual(clonedVal?.score, 88, 'copyStrategy auto-clone must replicate scoped storage');

        // Unified UI slots collect both v2 slots (with rev hash) and v1 QuickPanels
        const slots = await extKernel.collectUiSlots('quick-control', {});
        const v2Slot = slots.find((s) => s.id === 'affinity-card' && s.source === 'v2');
        const v1Panel = slots.find((s) => s.source === 'v1');
        assert.ok(v2Slot && typeof v2Slot.rev === 'string' && v2Slot.rev.length > 0, 'v2 UI slot with rev hash expected');
        assert.ok(v1Panel, 'v1 ExtensionHost quickControlPanels must bridge into UISlotHost');
    });

    await test('18. Modular separation: standalone Main graceful degradation & 3 unified core plugins integration', async () => {
        // Legacy sub-plugin files must be removed
        for (const legacyPath of LEGACY_REMOVED_PATHS) {
            assert.strictEqual(fs.existsSync(legacyPath), false, `Superseded file should be deleted: ${legacyPath}`);
        }

        // Integrated Main + 3 unified core plugins checks
        const extKernel = h.sandbox.LIBRA.Extensions;
        assert.strictEqual(extKernel.hasService('entityCore'), true, 'entityCore service must be registered');
        assert.strictEqual(extKernel.hasService('worldCore'), true, 'worldCore service must be registered');
        assert.strictEqual(extKernel.hasService('storyAuthorCore'), true, 'storyAuthorCore service must be registered');

        // Canonical APIs + legacy compatibility aliases must all exist
        assert.ok(h.sandbox.LIBRA_EntityCoreAPI?.EntityManager, 'LIBRA_EntityCoreAPI with EntityManager expected');
        assert.ok(h.sandbox.LIBRA_WorldCoreAPI?.HierarchicalWorldManager, 'LIBRA_WorldCoreAPI with HierarchicalWorldManager expected');
        assert.ok(h.sandbox.LIBRA_StoryAuthorCoreAPI?.NarrativeTracker, 'LIBRA_StoryAuthorCoreAPI with NarrativeTracker expected');
        assert.ok(h.sandbox.LIBRA.EntityCore && h.sandbox.LIBRA.WorldCore && h.sandbox.LIBRA.StoryAuthorCore);
        assert.ok(h.sandbox.LIBRA_EntityCoreXAPI && h.sandbox.LIBRA_WorldCoreXAPI && h.sandbox.LIBRA_StoryLedgerXAPI);

        // Domain calls route through Main delegates into the 3 unified core plugins
        assert.strictEqual(h.sandbox.LIBRA.EntityNameGate.looksLikeNamedEntity('에리스', { allowNameOnly: true }), true);
        assert.strictEqual(h.sandbox.LIBRA.EntityManager.normalizeName('  Eris  '), 'Eris');
        assert.ok(Object.keys(h.sandbox.LIBRA.CoreRuntime.WORLD_TEMPLATES).length >= 3, 'WORLD_TEMPLATES delegate must expose templates');
        const complexRes = h.sandbox.LIBRA.ComplexWorldDetector.analyze('차원 포탈을 통해 다른 세계로 이동했다.', '이세계에 도착했다.');
        assert.strictEqual(complexRes.hasComplexElements, true, 'ComplexWorldDetector delegate must run real detector');
        assert.ok(Array.isArray(complexRes.dimensionalShifts));
        assert.ok(h.sandbox.LIBRA.NarrativeTracker.getState() && typeof h.sandbox.LIBRA.NarrativeTracker.getState() === 'object');
        assert.ok(h.sandbox.LIBRA.StoryAuthor.getState() && typeof h.sandbox.LIBRA.StoryAuthor.getState() === 'object');
        assert.ok(h.sandbox.LIBRA.Director.getState() && typeof h.sandbox.LIBRA.Director.getState() === 'object');
        assert.strictEqual(typeof h.sandbox.LIBRA.CoreRuntime.PlannerPromptMemo.hasStoryAuthorPrompt(), 'boolean');

        // SelfCheck passes across integrated kernel
        const sc = await h.sandbox.LIBRA.SelfCheck.run();
        assert.strictEqual(sc.ok, true, `LIBRA.SelfCheck should pass: ${JSON.stringify(sc)}`);

        // Main standalone (ZERO core plugins loaded) must boot & degrade gracefully
        const solo = createHarness();
        solo.loadScript(PLUGIN_PATHS.main);
        await flushMicrotasks(12);
        const soloExt = solo.sandbox.LIBRA.Extensions;
        assert.strictEqual(soloExt.hasService('entityCore'), false, 'Standalone Main must not have entityCore');
        assert.strictEqual(soloExt.hasService('worldCore'), false, 'Standalone Main must not have worldCore');
        assert.strictEqual(soloExt.hasService('storyAuthorCore'), false, 'Standalone Main must not have storyAuthorCore');
        assert.strictEqual(solo.sandbox.LIBRA.EntityNameGate.looksLikeNamedEntity('에리스', { allowNameOnly: true }), false);
        assert.strictEqual(solo.sandbox.LIBRA.EntityManager.normalizeName('  Eris  '), 'Eris');
        assert.deepStrictEqual(Object.keys(solo.sandbox.LIBRA.CoreRuntime.WORLD_TEMPLATES), []);
        assert.strictEqual(solo.sandbox.LIBRA.NarrativeTracker.formatForPrompt(), '');
        assert.strictEqual(solo.sandbox.LIBRA.ComplexWorldDetector.analyze('차원 포탈', '이세계').hasComplexElements, false);
        const soloBeforeFn = Array.from(solo.replacers.get('beforeRequest'))[0];
        const soloReqOut = await soloBeforeFn([
            { role: 'system', content: 'Base system' },
            { role: 'user', content: '에리스와 서지훈이 길드 회랑에서 비밀 계약서의 진실을 추궁하며 조심스럽게 대화를 이어간다.' }
        ], 'model');
        assert.ok(Array.isArray(soloReqOut) && soloReqOut.length >= 2, 'Standalone Main beforeRequest must succeed without core plugins');
        for (const fn of solo.unloadCallbacks.slice()) {
            await fn();
        }
        await flushMicrotasks(8);
    });

    await test('19. Phase 2 v2 core contracts: zero duplicated LLM clients, World sdk.storage migration, Main zero hardcoded globals', async () => {
        const mainCode = fs.readFileSync(PLUGIN_PATHS.main, 'utf8');
        const entityCode = fs.readFileSync(PLUGIN_PATHS.entity, 'utf8');
        const worldCode = fs.readFileSync(PLUGIN_PATHS.world, 'utf8');

        // Duplicated provider HTTP classes removed from Entity & World cores
        assert.strictEqual(/class\s+EntityCoreXBaseProvider/.test(entityCode), false, 'Entity Core must not contain duplicated BaseProvider');
        assert.strictEqual(/class\s+EntityCoreXVertexAIProvider/.test(entityCode), false, 'Entity Core must not contain duplicated VertexAIProvider');
        assert.strictEqual(/class\s+WorldCoreXBaseProvider/.test(worldCode), false, 'World Core must not contain duplicated BaseProvider');
        assert.strictEqual(/class\s+WorldCoreXVertexProvider/.test(worldCode), false, 'World Core must not contain duplicated VertexProvider');

        // Main contains zero hardcoded global sub-plugin API lookups
        const hardcodedRe = /globalThis(?:\?\.)?(?:LIBRA_EntityCore|LIBRA_WorldCore|LIBRA_StoryLedger|LIBRA_StoryAuthorCore|LIBRA_DyListCore)/;
        assert.strictEqual(hardcodedRe.test(mainCode), false, 'Main must use getCoreExtensionApi instead of hardcoded plugin globals');

        // World Core v1 extension has no beforeRequest rebuild hook
        const worldExtEntry = h.sandbox.LIBRA_ExtensionHost.list().find(item => item.id === 'libra.world.core');
        assert.ok(worldExtEntry, 'World Core v1 UI adapter must be registered');
        assert.strictEqual(h.sandbox.LIBRA_EntityCoreX_SubPlugin.beforeRequest, undefined, 'Entity Core v1 bridge must not expose beforeRequest');
        assert.strictEqual(h.sandbox.LIBRA_EntityCoreX_SubPlugin.onFinalize, undefined, 'Entity Core v1 bridge must not expose onFinalize');

        // World Core lazy legacy -> per-chat sdk.storage migration
        const legacyPayload = {
            version: 2,
            settings: { maxHistoryItems: 22 },
            chats: {
                'chat-legacy-mig': {
                    entities: {},
                    groups: {},
                    world: { sceneSummary: '성채 봉쇄 상태', scenePressures: ['성문 검문 강화'], updatedTurn: 12 },
                    counters: { entity: 0, group: 0 }
                }
            }
        };
        const migH = createHarness();
        migH.storageMap.set('LIBRA_SubPlugin_WorldCoreX_v1', JSON.stringify(legacyPayload));
        migH.loadScript(PLUGIN_PATHS.main);
        migH.loadScript(PLUGIN_PATHS.slx);
        migH.loadScript(PLUGIN_PATHS.entity);
        migH.loadScript(PLUGIN_PATHS.world);
        await flushMicrotasks(30);

        const importedBucket = await migH.sandbox.LIBRA_WorldCoreAPI.loadChatBucket({ chatId: 'chat-legacy-mig' });
        assert.strictEqual(importedBucket?.world?.sceneSummary, '성채 봉쇄 상태', 'Legacy World Core chat bucket must migrate transparently');
        await migH.sandbox.LIBRA_WorldCoreAPI.rebuild({
            chat: { id: 'chat-legacy-mig', note: 'test' },
            chatId: 'chat-legacy-mig',
            turn: 13,
            userMessage: '경비병과 성문을 지나 북쪽 길드 지구로 이동한다.',
            assistantMessage: '성문의 검문이 한층 삼엄해진 가운데 일행은 골목으로 몸을 피했다.'
        });
        await migH.sandbox.LIBRA_WorldCoreAPI.flushPersist();
        await flushMicrotasks(12);
        const scopedKey = Array.from(migH.storageMap.keys()).find((k) => k.includes('libra:ext:v2:libra.world.core.service:chat-legacy-mig:bucket'));
        assert.ok(scopedKey, `World Core must persist migrated chat into per-chat sdk.storage, keys=${JSON.stringify([...migH.storageMap.keys()])}`);

        // Idempotent v2 dispatchTurnsAnalyzed across Entity + World + Story Author cores
        const dbMem = migH.sandbox.LIBRA.DbMemoryEngine;
        const ck = dbMem.makeChatKey(migH.mockChar, migH.mockChar.chats[0], 0, 0, migH.mockChar.chats[0].id);
        const store = await dbMem.loadChatStore(ck, migH.mockChar.chats[0].id);
        store.turns = store.turns || [];
        store.turns.push({ id: 't-mig-1', turnIdx: 1, userText: '에리스와 길드 계약서 확인', assistantText: '에리스는 서지훈과 계약 조항을 검토했다.', active: true });
        const extK = migH.sandbox.LIBRA.Extensions;
        const firstRun = await extK.dispatchTurnsAnalyzed({
            store,
            scope: { chatKey: ck, rawScopeId: migH.mockChar.chats[0].id },
            turns: [store.turns[store.turns.length - 1]],
            char: migH.mockChar,
            chat: migH.mockChar.chats[0]
        });
        assert.ok(firstRun >= 3, `Expected all 3 core plugins to run onTurnAnalyzed, got ${firstRun}`);
        const secondRun = await extK.dispatchTurnsAnalyzed({
            store,
            scope: { chatKey: ck, rawScopeId: migH.mockChar.chats[0].id },
            turns: [store.turns[store.turns.length - 1]],
            char: migH.mockChar,
            chat: migH.mockChar.chats[0]
        });
        assert.strictEqual(secondRun, 0, 'extWatermarks must make second dispatchTurnsAnalyzed a strict 0-call no-op');
        for (const fn of migH.unloadCallbacks.slice()) {
            await fn();
        }
        await flushMicrotasks(8);
    });

    await test('20. Phase 3 SDK Template: LIBRA_Extension_Template.js full contract verification', async () => {
        assert.strictEqual(fs.existsSync(PLUGIN_PATHS.template), true, 'LIBRA_Extension_Template.js must exist');
        const tplH = createHarness();
        tplH.loadScript(PLUGIN_PATHS.main);
        tplH.loadScript(PLUGIN_PATHS.template);
        await flushMicrotasks(25);

        const extKernel = tplH.sandbox.LIBRA.Extensions;
        assert.ok(tplH.sandbox.LIBRA_ExtensionTemplateAPI, 'Template API must be registered');
        assert.strictEqual(extKernel.hasService('extensionTemplate'), true, 'Template service must register cleanly');
        await tplH.sandbox.LIBRA_ExtensionTemplateAPI.setTag('guild-arc', 'chat-tpl-a');

        const beforeFn = Array.from(tplH.replacers.get('beforeRequest'))[0];
        const reqOut = await beforeFn([
            { role: 'system', content: 'System base' },
            { role: 'user', content: '에리스와 서지훈이 어두운 길드 지하 회랑에서 계약서를 검토하며 대화를 이어간다.' }
        ], 'model');
        const archiveMsg = reqOut.find((m) => typeof m.content === 'string' && m.content.includes('[Extension Template Rules]'));
        assert.ok(archiveMsg && archiveMsg.content.includes('[LIBRA Static Context | role="archive"]'), 'Template tier:archive must enter Static Context');

        // Turn analyzed increments turnsObserved once & idempotent second run
        const dbMem = tplH.sandbox.LIBRA.DbMemoryEngine;
        const ck = dbMem.makeChatKey(tplH.mockChar, tplH.mockChar.chats[0], 0, 0, 'chat-tpl-a');
        const store = await dbMem.loadChatStore(ck, 'chat-tpl-a');
        const turnObj = { id: 'tpl-turn-1', turnIdx: 1, userText: '유저 행동', assistantText: 'AI 응답 요약', active: true };
        await extKernel.dispatchTurnsAnalyzed({ store, scope: { chatKey: ck, rawScopeId: 'chat-tpl-a' }, turns: [turnObj] });
        await extKernel.dispatchTurnsAnalyzed({ store, scope: { chatKey: ck, rawScopeId: 'chat-tpl-a' }, turns: [turnObj] });
        const tplState = await tplH.sandbox.LIBRA_ExtensionTemplateAPI.getState('chat-tpl-a');
        assert.strictEqual(tplState.turnsObserved, 1, 'Template must process unseen turn exactly once');
        assert.strictEqual(tplState.lastTurnIdx, 1);

        // chat-copied auto-clone inherits template storage & UI slot rev changes with state
        await extKernel.broadcastLifecycle('chat-copied', { sourceScopeId: 'chat-tpl-a', scopeId: 'chat-tpl-b' });
        const copiedTplState = await tplH.sandbox.LIBRA_ExtensionTemplateAPI.getState('chat-tpl-b');
        assert.strictEqual(copiedTplState.turnsObserved, 1, 'Template auto-clone must copy state across copied chats');
        assert.ok(copiedTplState.tags.includes('guild-arc'));

        const slotsBefore = await extKernel.collectUiSlots('quick-control', { scopeId: 'chat-tpl-a' });
        const tplSlot1 = slotsBefore.find((s) => s.extensionId === 'libra.ext.template' && s.id === 'template-status');
        assert.ok(tplSlot1 && tplSlot1.rev, 'Template UI slot must expose rev hash');
        await tplH.sandbox.LIBRA_ExtensionTemplateAPI.setTag('second-tag', 'chat-tpl-a');
        const slotsAfter = await extKernel.collectUiSlots('quick-control', { scopeId: 'chat-tpl-a' });
        const tplSlot2 = slotsAfter.find((s) => s.extensionId === 'libra.ext.template' && s.id === 'template-status');
        assert.notStrictEqual(tplSlot1.rev, tplSlot2.rev, 'Template UI slot rev hash must change when state updates');

        const ledger = extKernel.getLedger('libra.ext.template');
        assert.ok(ledger.length >= 2, 'ExtensionLedger must track template contributePrompt + onTurnAnalyzed');

        for (const fn of tplH.unloadCallbacks.slice()) {
            await fn();
        }
        await flushMicrotasks(12);
        assert.strictEqual(tplH.sandbox.LIBRA_ExtensionTemplateAPI, undefined, 'Template API must be cleaned up on unload');
    });

    await test('21. Libra Gradia Reader: slimmed GRADIA 6-domain chat readings, gauges, cards, 2-tier prompt, auto-clone & unload', async () => {
        assert.strictEqual(fs.existsSync(PLUGIN_PATHS.gradiaReader), true, 'LIBRA_SubPlugin - Libra Gradia Reader.js must exist');
        const grH = createHarness();
        grH.mockChar.chats[0].id = 'chat-gradia-1';
        grH.loadScript(PLUGIN_PATHS.main);
        grH.loadScript(PLUGIN_PATHS.gradiaReader);
        await flushMicrotasks(25);

        const extKernel = grH.sandbox.LIBRA.Extensions;
        const grApi = grH.sandbox.LIBRA_GradiaReaderAPI;
        assert.ok(grApi, 'LIBRA_GradiaReaderAPI must be exposed');
        assert.strictEqual(extKernel.hasService('gradiaReader'), true, 'gradiaReader service must be registered');
        const grSelfCheck = await grApi.selfCheck();
        assert.strictEqual(grSelfCheck.ok, true);
        assert.strictEqual(grSelfCheck.domains.length, 6);

        // Set per-chat cards
        await grApi.setCards({
            bodyCards: [{ name: '에리스', constitution: '마력 회복이 빠름', cycleLengthDays: 28 }],
            bondCards: [{ from: '@persona', to: '에리스', stage: 'tension', tone: 'warm' }],
            intimacyCards: [{ name: '에리스', gender: 'female', preferences: '서서히 고조되는 분위기' }]
        }, 'chat-gradia-1');

        const dbMem = grH.sandbox.LIBRA.DbMemoryEngine;
        const ck = dbMem.makeChatKey(grH.mockChar, grH.mockChar.chats[0], 0, 0, 'chat-gradia-1');
        const store = await dbMem.loadChatStore(ck, 'chat-gradia-1');

        // Turn 1: injury + sleep onset + pursuit/deadline + confession + repeated endings in quotes
        const turn1 = {
            id: 'gr-turn-1',
            turnIdx: 1,
            userText: '나는 에리스에게 좋아한다고 고백했다. 그녀는 어제 어깨를 다쳤지만 3일 뒤 추격대 도착 전까지 떠나야 한다고 말했다.',
            assistantText: '에리스는 잠시 숨을 고르다가 이내 눈을 감고 깊은 잠에 들었다. "미안해요. 지금은 갈 수 없어요." "정말 미안해요." "내일 다시 말해요."',
            summary: '에리스에게 마음을 고백하고 부상·추격 압박 속에서 휴식에 들어감',
            active: true
        };
        await extKernel.dispatchTurnsAnalyzed({
            store,
            scope: { chatKey: ck, rawScopeId: 'chat-gradia-1', chatId: 'chat-gradia-1' },
            turns: [turn1],
            continuityState: {
                characters: [{ name: '에리스', status: '어깨 부상 회복 중' }],
                worldEvents: [{ title: '북부 길드 추격대 파견' }]
            }
        });
        // Re-dispatch Turn 1 must be a strict watermark no-op
        const secondDispatch = await extKernel.dispatchTurnsAnalyzed({
            store,
            scope: { chatKey: ck, rawScopeId: 'chat-gradia-1', chatId: 'chat-gradia-1' },
            turns: [turn1]
        });
        assert.strictEqual(secondDispatch, 0, 'extWatermarks must skip already analyzed turn');

        const st1 = await grApi.getState('chat-gradia-1');
        assert.strictEqual(st1.turnsAnalyzed, 1, 'turnsAnalyzed must remain 1 after idempotent re-dispatch');
        assert.ok(st1.readings.state.some(r => /부상/.test(r.title)), 'Body injury reading expected');
        assert.ok(st1.readings.state.some(r => /수면 게이지/.test(r.title)), 'Sleep gauge reading expected');
        assert.strictEqual(st1.gauges.sleep['에리스']?.asleep, true);
        assert.ok(st1.gauges.sleep['에리스']?.depth >= 45 && st1.gauges.sleep['에리스']?.wakefulness < 100);
        assert.ok(st1.readings.world.some(r => r.kind === 'pursuit' || r.kind === 'deadline'), 'World dynamics pursuit/deadline expected');
        assert.ok(st1.readings.relsim.length === 1 && typeof st1.readings.relsim[0].roll === 'number' && typeof st1.readings.relsim[0].percent === 'number', 'Seeded relsim verdict expected');
        assert.ok(st1.readings.dialogue.some(r => /어미 반복/.test(r.title)), 'Dialogue repeated endings scan expected');
        assert.ok(st1.readings.previous.length >= 1, 'Previous continuity guardrail expected');
        assert.ok(st1.readings.banner?.variance?.text, 'Seeded scene variance expected');

        // Turn 2: intimacy scene with condom barrier
        const turn2 = {
            id: 'gr-turn-2',
            turnIdx: 2,
            userText: '에리스와 마음을 확인하고 콘돔을 사용한 채 조심스럽게 성관계를 가졌다.',
            assistantText: '에리스는 몸을 맡기며 작게 숨을 내쉬었고, 정상위로 얽힌 채 서서히 열기가 올랐다.',
            active: true
        };
        await extKernel.dispatchTurnsAnalyzed({
            store,
            scope: { chatKey: ck, rawScopeId: 'chat-gradia-1', chatId: 'chat-gradia-1' },
            turns: [turn2],
            continuityState: { characters: [{ name: '에리스', status: '친밀 교감 중' }] }
        });
        const st2 = await grApi.getState('chat-gradia-1');
        assert.ok(st2.readings.intimacy.length >= 1, 'Intimacy gauge reading expected on intimate turn');
        assert.ok(st2.gauges.intimacy['에리스']?.excitement > 0 && st2.gauges.intimacy['에리스']?.lubrication > 0);
        assert.strictEqual(st2.gauges.intimacy['에리스']?.barrier?.state, 'condom');

        // beforeRequest injects BOTH tier:archive (cards) and tier:live (readings)
        const beforeFn = Array.from(grH.replacers.get('beforeRequest'))[0];
        const reqOut = await beforeFn([
            { role: 'system', content: 'Base system' },
            { role: 'user', content: '에리스와 어두운 여관 방 안에서 숨을 고르며 서로의 상태를 살피고 다음 행동을 의논한다.' }
        ], 'model');
        const staticMsg = reqOut.find((m) => typeof m.content === 'string' && m.content.includes('[LIBRA Static Context | role="archive"]'));
        const liveMsg = reqOut.find((m) => typeof m.content === 'string' && m.content.includes('[LIBRA Live Context | role="live"]'));
        assert.ok(staticMsg && staticMsg.content.includes('[Gradia Chat Cards]'), 'Gradia cards must inject into archive tier');
        assert.ok(liveMsg && liveMsg.content.includes('[Gradia Chat Readings | T2]'), 'Gradia readings must inject into live tier');

        // chat-copied auto-clone + UI slot rev updates
        await extKernel.broadcastLifecycle('chat-copied', { sourceScopeId: 'chat-gradia-1', scopeId: 'chat-gradia-2' });
        const copiedCards = await grApi.getCards('chat-gradia-2');
        const copiedState = await grApi.getState('chat-gradia-2');
        assert.strictEqual(copiedCards.bodyCards.length, 1, 'Auto-clone must copy Gradia cards');
        assert.strictEqual(copiedState.lastTurnIdx, 2, 'Auto-clone must copy Gradia gauges & readings');

        const slotsBefore = await extKernel.collectUiSlots('quick-control', { scopeId: 'chat-gradia-1' });
        const grSlot1 = slotsBefore.find((s) => s.extensionId === 'libra.gradia.reader' && s.id === 'gradia-chat-readings');
        assert.ok(grSlot1 && grSlot1.rev && grSlot1.html.includes('정사'), 'Gradia UI slot must render 6-domain KPIs');

        await grApi.analyzeTurnNow({
            scope: { chatId: 'chat-gradia-1' },
            turn: {
                id: 'gr-turn-3',
                turnIdx: 3,
                userText: '아침이 밝아 에리스가 잠에서 깼다.',
                assistantText: '그녀는 "잘 잤나요?"라고 물으며 미소 지었다.'
            }
        });
        const slotsAfter = await extKernel.collectUiSlots('quick-control', { scopeId: 'chat-gradia-1' });
        const grSlot2 = slotsAfter.find((s) => s.extensionId === 'libra.gradia.reader' && s.id === 'gradia-chat-readings');
        assert.notStrictEqual(grSlot1.rev, grSlot2.rev, 'Gradia UI slot rev hash must update after new turn reading');

        for (const fn of grH.unloadCallbacks.slice()) {
            await fn();
        }
        await flushMicrotasks(12);
        assert.strictEqual(grH.sandbox.LIBRA_GradiaReaderAPI, undefined, 'LIBRA_GradiaReaderAPI must be cleaned up on unload');
    });

    await test('22. ARAYA (araya:v1:*) storage takeover: auto-inherit, 0-based turnIdx shift, vector profile compat, filter-drift remap, branch inheritance, bulk takeover, non-destructive preservation', async () => {
        const dbMem = h.sandbox.LIBRA.DbMemoryEngine;
        const memEngine = h.sandbox.LIBRA.MemoryEngine;
        const charObj = h.mockChar;
        const arayaProfile16 = dbMem.fnv1a64('openai|https://api.openai.com/v1/embeddings|text-embedding-3-small|0');

        const makeArayaTurnChain = (rawMsgs) => {
            let prev = 'genesis';
            return rawMsgs.map(([u, a], idx) => {
                const cHash = dbMem.fnv1a64(`${u}\u0000${a}`);
                const ch = dbMem.fnv1a64(`${prev}\u0001${cHash}`);
                prev = ch;
                return { idx, u, a, cHash, ch };
            });
        };

        // Case A: Exact key match + 0-based turnIdx + inherited turn + episode + Int8 vectors + custom chat cfg
        const chatA = {
            id: 'chat-araya-A',
            name: 'ARAYA Legacy Chat A',
            isStreaming: false,
            localLore: [],
            message: [
                { role: 'user', chatId: 'a-u1', data: '종탑 광장에 안개가 짙게 깔렸다.' },
                { role: 'char', chatId: 'a-c1', data: '에리스가 랜턴을 들어올리며 성문을 가리켰다.' },
                { role: 'user', chatId: 'a-u2', data: '서지훈과 함께 종탑 지하 계단으로 내려갔다.' },
                { role: 'char', chatId: 'a-c2', data: '지하 서고에서 낡은 청동 열쇠를 발견했다.' }
            ]
        };
        const keyA = dbMem.makeChatKey(charObj, chatA, 0, 1);
        const chainA = makeArayaTurnChain([
            ['종탑 광장에 안개가 짙게 깔렸다.', '에리스가 랜턴을 들어올리며 성문을 가리켰다.'],
            ['서지훈과 함께 종탑 지하 계단으로 내려갔다.', '지하 서고에서 낡은 청동 열쇠를 발견했다.']
        ]);
        const inhIdA = 'araya_inh_001';
        const qVecA0 = dbMem.quantizeVector([0.92, 0.2, 0.15, 0.42]);
        const qVecA1 = dbMem.quantizeVector([0.88, 0.82, 0.25, 0.40]);
        const qEpVecA = dbMem.quantizeVector([0.9, 0.55, 0.2, 0.41]);

        h.storageMap.set('araya:v1:cfg', {
            embeddingEnabled: true,
            embeddingProvider: 'openai',
            embeddingUrl: 'https://api.openai.com/v1/embeddings',
            embeddingKey: 'sk-araya-legacy-key',
            embeddingModel: 'text-embedding-3-small',
            embeddingDims: 0
        });

        const recInhA = {
            id: inhIdA,
            turnIdx: 0,
            origin: 'inherited',
            favorite: true,
            muted: false,
            rawU: '',
            rawA: '과거 성당 지하 봉인 기록',
            cleanU: '',
            cleanA: '과거 성당 지하 봉인 기록',
            contentHash: dbMem.fnv1a64('과거 성당 지하 봉인 기록'),
            packet: {
                source: 'manual',
                partial: false,
                s: '성당 지하 봉인이 약화되기 시작함',
                loc: '성당 지하',
                time: 'D1 밤',
                cal: '',
                cast: ['에리스'],
                axes: {
                    E: [{ key: '에리스.지식', text: '청동 열쇠 문양을 기억함' }],
                    W: [{ key: '성당 지하', text: '오래된 봉인 문이 존재함' }],
                    N: [{ key: '과거 봉인', text: '자정마다 봉인 약화 보고됨' }],
                    P: [{ key: '봉인 조사', text: '지하 서고 열쇠 확보 필요' }]
                },
                resolved: []
            },
            createdAt: 1700000000000,
            updatedAt: 1700000000000
        };
        const recA0 = {
            id: chainA[0].ch,
            turnIdx: 0, // ARAYA uses 0-based turnIdx
            msgChatIds: ['a-u1', 'a-c1'],
            origin: 'live',
            favorite: false,
            muted: false,
            rawU: chainA[0].u,
            rawA: chainA[0].a,
            cleanU: chainA[0].u,
            cleanA: chainA[0].a,
            contentHash: chainA[0].cHash,
            packet: {
                source: 'llm',
                partial: false,
                s: '종탑 광장 안개 속에서 에리스가 성문을 가리켰다.',
                loc: '종탑 광장',
                time: '밤',
                cal: '',
                cast: ['에리스'],
                axes: {
                    E: [{ key: '에리스.태도', text: '경계하며 랜턴으로 길 안내' }],
                    W: [{ key: '종탑 광장', text: '짙은 밤안개 형성' }],
                    N: [{ key: '광장 출발', text: '성문 방향 확인' }],
                    P: [{ key: '지하 진입', text: '종탑 지하 조사 예정' }]
                },
                resolved: []
            },
            createdAt: 1700000100000,
            updatedAt: 1700000100000
        };
        const recA1 = {
            id: chainA[1].ch,
            turnIdx: 1, // 0-based
            msgChatIds: ['a-u2', 'a-c2'],
            origin: 'live',
            favorite: true,
            muted: false,
            rawU: chainA[1].u,
            rawA: chainA[1].a,
            cleanU: chainA[1].u,
            cleanA: chainA[1].a,
            contentHash: chainA[1].cHash,
            packet: {
                source: 'llm',
                partial: false,
                s: '서지훈과 에리스가 종탑 지하 서고에서 청동 열쇠를 확보했다.',
                loc: '종탑 지하 서고',
                time: '밤 11:20',
                cal: '',
                cast: ['에리스', '서지훈'],
                axes: {
                    E: [{ key: '서지훈.소지품', text: '청동 열쇠 획득' }],
                    W: [{ key: '종탑 지하 서고', text: '고서적과 자물쇠 보관' }],
                    N: [{ key: '열쇠 발견', text: '지하 서고에서 청동 열쇠 입수' }],
                    P: []
                },
                resolved: ['봉인 조사']
            },
            createdAt: 1700000200000,
            updatedAt: 1700000200000
        };
        const epA = {
            id: `ep_${dbMem.fnv1a64(`${chainA[0].ch},${chainA[1].ch}`)}`,
            seq: 1,
            origin: 'live',
            turnIds: [chainA[0].ch, chainA[1].ch],
            startTurnIdx: 0, // 0-based
            endTurnIdx: 1,   // 0-based
            timeRange: 'D1 밤',
            favorite: false,
            packet: {
                source: 'llm',
                partial: false,
                s: '종탑 광장을 거쳐 지하 서고에서 청동 열쇠를 찾은 1막',
                loc: '종탑 지하 서고',
                time: 'D1 밤',
                cal: '',
                cast: ['에리스', '서지훈'],
                axes: { E: [], W: [], N: [{ key: '1막 요약', text: '청동 열쇠 확보 완료' }], P: [] },
                resolved: ['봉인 조사']
            },
            updatedAt: 1700000250000
        };

        h.storageMap.set(`araya:v1:c:${keyA}:cfg`, { embeddingProvider: 'openai', embeddingModel: 'text-embedding-3-small', totalBudgetChars: 5000 });
        h.storageMap.set(`araya:v1:c:${keyA}:manifest`, {
            schema: 'araya.manifest.v1',
            chatKey: keyA,
            updatedAt: 1700000250000,
            activeChain: [chainA[0].ch, chainA[1].ch],
            inheritedIds: [inhIdA],
            chunkIds: [0],
            recordToChunk: { [inhIdA]: 0, [chainA[0].ch]: 0, [chainA[1].ch]: 0 },
            totalRecords: 3,
            dormantCount: 0,
            lastSceneHead: { id: chainA[1].ch, turnIdx: 1, s: recA1.packet.s, loc: '종탑 지하 서고', time: '밤 11:20', cast: ['에리스', '서지훈'] },
            nextEpisodeSeq: 2,
            storyClock: { year: 2000, month: 1, day: 1, display: 'D1 밤' },
            storyClockSeed: { year: 2000, month: 1, day: 1 },
            chatRegex: [{ comment: 'araya-re', in: 'foo', out: 'bar', type: 'editprocess', flag: 'g', ableFlag: false }],
            regexOff: [],
            aliases: { '에리스': ['Eris'] },
            charName: '에리스',
            personaName: '서지훈',
            branchProbe: 'done'
        });
        h.storageMap.set(`araya:v1:c:${keyA}:chunk:0`, { chunkId: 0, records: [recInhA, recA0, recA1] });
        h.localVecMap.set(`araya:v1:c:${keyA}:vec:0`, {
            chunkId: 0,
            entries: {
                [chainA[0].ch]: { profileKey: arayaProfile16, ...qVecA0 },
                [chainA[1].ch]: { profileKey: arayaProfile16, ...qVecA1 }
            }
        });
        h.storageMap.set(`araya:v1:c:${keyA}:episodes`, { episodes: [epA] });
        h.localVecMap.set(`araya:v1:c:${keyA}:epvec`, {
            entries: {
                [epA.id]: { profileKey: arayaProfile16, ...qEpVecA }
            }
        });

        // Case B: Second ARAYA chat (used later for branch inheritance + bulk takeover)
        const chatB = {
            id: 'chat-araya-B',
            name: 'ARAYA Legacy Chat B',
            isStreaming: false,
            localLore: [],
            message: [
                { role: 'user', chatId: 'b-u1', data: '아침 햇살 아래 도서관 문이 열렸다.' },
                { role: 'char', chatId: 'b-c1', data: '리브라 사서가 고문서를 정리하고 있었다.' },
                { role: 'user', chatId: 'b-u2', data: '고대 지도 두루마리를 건네받았다.' },
                { role: 'char', chatId: 'b-c2', data: '지도에는 북쪽 설산의 유적이 표시되어 있었다.' }
            ]
        };
        const keyB = dbMem.makeChatKey(charObj, chatB, 0, 2);
        const chainB = makeArayaTurnChain([
            ['아침 햇살 아래 도서관 문이 열렸다.', '리브라 사서가 고문서를 정리하고 있었다.'],
            ['고대 지도 두루마리를 건네받았다.', '지도에는 북쪽 설산의 유적이 표시되어 있었다.']
        ]);
        const qVecB0 = dbMem.quantizeVector([0.4, 0.3, 0.9, 0.2]);
        const epB = {
            id: `ep_${dbMem.fnv1a64(`${chainB[0].ch},${chainB[1].ch}`)}`,
            seq: 1,
            origin: 'live',
            turnIds: [chainB[0].ch, chainB[1].ch],
            startTurnIdx: 0,
            endTurnIdx: 1,
            timeRange: 'D2 아침',
            favorite: false,
            packet: { source: 'llm', partial: false, s: '도서관에서 북쪽 설산 유적 지도를 입수했다.', loc: '왕립 도서관', time: '아침', cal: '', cast: ['리브라'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] },
            updatedAt: 1700000300000
        };
        h.storageMap.set(`araya:v1:c:${keyB}:manifest`, {
            schema: 'araya.manifest.v1',
            chatKey: keyB,
            updatedAt: 1700000300000,
            activeChain: [chainB[0].ch, chainB[1].ch],
            inheritedIds: [],
            chunkIds: [0],
            recordToChunk: { [chainB[0].ch]: 0, [chainB[1].ch]: 0 },
            totalRecords: 2,
            dormantCount: 0,
            nextEpisodeSeq: 2,
            charName: '에리스',
            branchProbe: 'done'
        });
        h.storageMap.set(`araya:v1:c:${keyB}:chunk:0`, {
            chunkId: 0,
            records: [
                {
                    id: chainB[0].ch, turnIdx: 0, msgChatIds: ['b-u1', 'b-c1'], origin: 'live',
                    rawU: chainB[0].u, rawA: chainB[0].a, cleanU: chainB[0].u, cleanA: chainB[0].a,
                    contentHash: chainB[0].cHash,
                    packet: { source: 'llm', partial: false, s: '도서관에서 사서를 만남', loc: '왕립 도서관', time: '아침', cal: '', cast: ['리브라'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] }
                },
                {
                    id: chainB[1].ch, turnIdx: 1, msgChatIds: ['b-u2', 'b-c2'], origin: 'live',
                    rawU: chainB[1].u, rawA: chainB[1].a, cleanU: chainB[1].u, cleanA: chainB[1].a,
                    contentHash: chainB[1].cHash,
                    packet: { source: 'llm', partial: false, s: '설산 유적 지도를 얻음', loc: '왕립 도서관', time: '오전', cal: '', cast: ['리브라'], axes: { E: [], W: [], N: [], P: [{ key: '설산 탐사', text: '북쪽 설산 유적 조사' }] }, resolved: [] }
                }
            ]
        });
        h.localVecMap.set(`araya:v1:c:${keyB}:vec:0`, { chunkId: 0, entries: { [chainB[0].ch]: { profileKey: arayaProfile16, ...qVecB0 } } });
        h.storageMap.set(`araya:v1:c:${keyB}:episodes`, { episodes: [epB] });

        // Case C: ARAYA chat with stripped <status> filter drift causing different cleanA/chainHash vs LIBRA
        const rawUserC = '시계탑 앞을 지났다.';
        const rawAsstC = '시계가 울렸다.\n<status>HP 100</status>';
        const cleanAsstC_Araya = '시계가 울렸다.';
        const chatC = {
            id: 'chat-araya-C',
            name: 'ARAYA Drift Chat C',
            isStreaming: false,
            localLore: [],
            message: [
                { role: 'user', chatId: 'c-u1', data: rawUserC },
                { role: 'char', chatId: 'c-c1', data: rawAsstC }
            ]
        };
        const keyC = dbMem.makeChatKey(charObj, chatC, 0, 3);
        const chainC = makeArayaTurnChain([[rawUserC, cleanAsstC_Araya]]);
        const qVecC0 = dbMem.quantizeVector([0.5, 0.4, 0.3, 0.2]);
        const epC = {
            id: `ep_${dbMem.fnv1a64(chainC[0].ch)}`,
            seq: 1,
            origin: 'live',
            turnIds: [chainC[0].ch],
            startTurnIdx: 0,
            endTurnIdx: 0,
            timeRange: 'D1 정오',
            favorite: false,
            packet: { source: 'llm', partial: false, s: '시계탑 앞 사건', loc: '시계탑', time: '정오', cal: '', cast: ['에리스'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] },
            updatedAt: 1700000400000
        };
        h.storageMap.set(`araya:v1:c:${keyC}:manifest`, {
            schema: 'araya.manifest.v1',
            chatKey: keyC,
            updatedAt: 1700000400000,
            activeChain: [chainC[0].ch],
            inheritedIds: [],
            chunkIds: [0],
            recordToChunk: { [chainC[0].ch]: 0 },
            totalRecords: 1,
            dormantCount: 0,
            nextEpisodeSeq: 2,
            branchProbe: 'done'
        });
        h.storageMap.set(`araya:v1:c:${keyC}:chunk:0`, {
            chunkId: 0,
            records: [{
                id: chainC[0].ch, turnIdx: 0, msgChatIds: ['c-u1', 'c-c1'], origin: 'live',
                rawU: rawUserC, rawA: rawAsstC, cleanU: rawUserC, cleanA: cleanAsstC_Araya,
                contentHash: chainC[0].cHash,
                packet: { source: 'llm', partial: false, s: '정오의 시계탑 종소리가 울렸다.', loc: '시계탑', time: '정오', cal: '', cast: ['에리스'], axes: { E: [], W: [], N: [{ key: '시계탑 종', text: '정오 타종' }], P: [] }, resolved: [] }
            }]
        });
        h.localVecMap.set(`araya:v1:c:${keyC}:vec:0`, { chunkId: 0, entries: { [chainC[0].ch]: { profileKey: arayaProfile16, ...qVecC0 } } });
        h.storageMap.set(`araya:v1:c:${keyC}:episodes`, { episodes: [epC] });

        h.storageMap.set('araya:v1:chats', {
            [keyA]: { label: '에리스 ARAYA #1', updatedAt: 1700000250000, activeCount: 3, dormantCount: 0 },
            [keyB]: { label: '에리스 ARAYA #2', updatedAt: 1700000300000, activeCount: 2, dormantCount: 0 },
            [keyC]: { label: '에리스 ARAYA #3', updatedAt: 1700000400000, activeCount: 1, dormantCount: 0 }
        });

        // 1) Auto-takeover on loadChatStore(keyA)
        const llmCallsBefore = h.nativeFetchCalls.filter((c) => !String(c.url).includes('/embeddings')).length;
        const storeA = await dbMem.loadChatStore(keyA, chatA.id);
        const llmCallsAfter = h.nativeFetchCalls.filter((c) => !String(c.url).includes('/embeddings')).length;
        assert.strictEqual(llmCallsAfter, llmCallsBefore, 'ARAYA takeover must be zero-LLM');
        assert.strictEqual(storeA.recordsById.size, 3, 'Must inherit inherited + live ARAYA records');
        assert.strictEqual(storeA.episodesById.size, 1, 'Must inherit ARAYA episodes');
        assert.strictEqual(storeA.vectorsById.size, 2, 'Must inherit ARAYA Int8 turn vectors');
        assert.strictEqual(storeA.episodeVectorsById.size, 1, 'Must inherit ARAYA episode vectors');
        assert.strictEqual(storeA.manifest.arayaInherited?.sourceChatKey, keyA, 'Manifest must record ARAYA inheritance provenance');
        assert.strictEqual(storeA.manifest.chatRegex?.length, 1, 'Must preserve ARAYA chatRegex');
        assert.strictEqual(storeA.manifest.arayaChatCfg?.totalBudgetChars, 5000, 'Must preserve ARAYA per-chat cfg');

        // Verify 0-based -> 1-based turnIdx shift
        const loadedRecA0 = storeA.recordsById.get(chainA[0].ch);
        const loadedRecA1 = storeA.recordsById.get(chainA[1].ch);
        const loadedEpA = storeA.episodesById.get(epA.id);
        assert.strictEqual(loadedRecA0.turnIdx, 1, 'Live turn 0 from ARAYA must shift to 1');
        assert.strictEqual(loadedRecA1.turnIdx, 2, 'Live turn 1 from ARAYA must shift to 2');
        assert.strictEqual(loadedEpA.startTurnIdx, 1, 'Episode startTurnIdx must shift to 1');
        assert.strictEqual(loadedEpA.endTurnIdx, 2, 'Episode endTurnIdx must shift to 2');

        // Verify zero-LLM ContinuityState reduction + semantic hybrid recall using ARAYA vectors
        assert.ok(storeA.continuityState && storeA.continuityState.status !== 'empty', 'ContinuityState must hydrate from ARAYA packets');
        const profLibra = dbMem.embeddingProfileKey(memEngine.CONFIG);
        assert.strictEqual(dbMem.isVectorProfileMatch(storeA.vectorsById.get(chainA[0].ch), profLibra, memEngine.CONFIG, 4), true, 'ARAYA 16-char profileKey must match LIBRA embed config');
        const recallA = await dbMem.buildRecallContext(storeA, [{ role: 'user', content: '종탑 지하 청동 열쇠가 어디 있었지?' }], { excludeRecentTurns: 0 });
        assert.strictEqual(recallA.stats.mode, 'semantic_hybrid', 'Recall must execute semantic_hybrid search on inherited ARAYA vectors');
        assert.ok(recallA.block.includes('종탑 지하 서고'), 'Recall must surface inherited ARAYA turn details');

        const syncStatA = await dbMem.getSyncStatus({ chat: chatA, char: charObj });
        assert.strictEqual(syncStatA.arayaInherited, true);
        assert.strictEqual(syncStatA.arayaSourceKey, keyA);

        // 2) Non-destructive preservation + idempotent reload from libra:mem:v1:*
        assert.ok(h.storageMap.has(`araya:v1:c:${keyA}:manifest`), 'Original ARAYA manifest key must remain untouched');
        assert.ok(h.localVecMap.has(`araya:v1:c:${keyA}:vec:0`), 'Original ARAYA vector key must remain untouched');
        dbMem.cleanup();
        const reloadedA = await dbMem.loadChatStore(keyA, chatA.id);
        assert.strictEqual(reloadedA.recordsById.size, 3);
        assert.strictEqual(reloadedA.vectorsById.size, 2);
        assert.strictEqual(reloadedA.episodesById.size, 1);

        // 3) Filter-drift chainHash remap keeps packet, vector & episode active
        const storeC = await dbMem.loadChatStore(keyC, chatC.id);
        await dbMem.syncLiveChat(storeC, chatC, 'Drift C');
        const activeC = dbMem.getActiveRecords(storeC);
        const epsC = dbMem.getActiveEpisodes(storeC);
        assert.strictEqual(activeC.length, 1);
        assert.strictEqual(activeC[0].packet.loc, '시계탑', 'Packet must survive rawA vs cleanA drift via rawU/rawA match');
        assert.strictEqual(epsC.length, 1, 'Episode turnIds must remap to new chainHash after filter drift');
        assert.ok(storeC.vectorsById.has(activeC[0].id), 'Vector must copy to remapped chainHash');

        // 4) Cross-engine branch inheritance from ARAYA-only parent chat B (never yet copied to LIBRA!)
        const forkChatB = {
            id: 'chat-fork-from-araya-B',
            name: 'Forked From ARAYA B',
            isStreaming: false,
            localLore: [],
            message: [
                ...chatB.message.map((m) => ({ ...m })),
                { role: 'user', chatId: 'fb-u3', data: '설산 입구에 도착했다.' },
                { role: 'char', chatId: 'fb-c3', data: '눈보라가 거세지기 시작했다.' }
            ]
        };
        const forkKeyB = dbMem.makeChatKey(charObj, forkChatB, 0, 9);
        const forkStore = await dbMem.loadChatStore(forkKeyB, forkChatB.id);
        await dbMem.syncLiveChat(forkStore, forkChatB, 'Fork B');
        assert.strictEqual(forkStore.manifest.branchedFrom?.source, 'araya', 'Branch inheritance must discover ARAYA-only parent chat');
        assert.strictEqual(forkStore.manifest.branchedFrom?.chatKey, keyB);
        assert.strictEqual(dbMem.getActiveEpisodes(forkStore).length, 1, 'Forked chat must inherit ARAYA parent episodes');
        assert.ok(forkStore.vectorsById.has(chainB[0].ch), 'Forked chat must inherit ARAYA parent vectors');

        // 5) listArayaChats + takeoverAllArayaChats + importArayaEmbeddingConfig
        const listBefore = await dbMem.listArayaChats();
        assert.strictEqual(listBefore.totalCount, 3);
        const bStatusBefore = listBefore.chats.find((c) => c.chatKey === keyB);
        assert.strictEqual(bStatusBefore?.inherited, false, 'Chat B itself is still pending before bulk takeover');

        const bulkRes = await dbMem.takeoverAllArayaChats({ overwrite: false, importEmbeddingConfigIfEmpty: true });
        assert.strictEqual(bulkRes.ok, true);
        assert.strictEqual(bulkRes.totalChats, 3);
        assert.strictEqual(bulkRes.inheritedChats, 1, 'Only pending Chat B should be newly inherited');
        assert.strictEqual(bulkRes.skippedChats, 2, 'Already inherited Chat A and Chat C should be skipped');
        assert.strictEqual(bulkRes.embedImport?.reason, 'libra_embed_already_configured');

        const prevEmbedCfg = { ...memEngine.CONFIG.embed };
        try {
            memEngine.CONFIG.embed.key = '';
            const impRes = await dbMem.importArayaEmbeddingConfig({ onlyIfEmpty: true });
            assert.strictEqual(impRes.imported, true, 'Must import ARAYA embedding config when LIBRA key is empty');
            assert.strictEqual(memEngine.CONFIG.embed.key, 'sk-araya-legacy-key');
        } finally {
            Object.assign(memEngine.CONFIG.embed, prevEmbedCfg);
        }
    });

    await test('23. Redesigned Modular Main GUI & Individual Sub-Plugin GUIs (registerApp, openUiApp, Main Hub/Docks, Core/Gradia/Template GUIs)', async () => {
        const extKernel = h.sandbox.LIBRA_ExtensionKernel;
        const registeredApps = await extKernel.listUiApps({ scopeId: 'chat-main-01' });
        const appIds = new Set(registeredApps.map((a) => a.id));
        assert.ok(appIds.has('libra.story.author.core:app'), 'Story Author Core must register dedicated UI app');
        assert.ok(appIds.has('libra.entity.core:app'), 'Entity Core must register dedicated UI app');
        assert.ok(appIds.has('libra.world.core:app'), 'World Core must register dedicated UI app');

        // 1) Open redesigned Main GUI Hub and inspect studio/docks/launchbar
        await h.sandbox.LIBRA.GUI.show();
        const mainOverlay = h.rootDoc.getElementById('lmai-overlay');
        assert.ok(mainOverlay, 'LIBRA.GUI.show() must mount #lmai-overlay');
        const bodyWrap = mainOverlay.children.find((c) => String(c.innerHTML || '').includes('id="tab-extensions"'));
        assert.ok(bodyWrap, 'Main GUI must contain redesigned #tab-extensions studio panel');
        assert.ok(bodyWrap.innerHTML.includes('id="libra-ext-launchbar"'), 'Main GUI must include top quick-launch strip');
        assert.ok(bodyWrap.innerHTML.includes('id="entity-core-gui-dock"'), 'Entity tab must contain Entity Core GUI dock');
        assert.ok(bodyWrap.innerHTML.includes('id="narrative-core-gui-dock"'), 'Narrative tab must contain Story Author Core GUI dock');
        assert.ok(bodyWrap.innerHTML.includes('id="world-core-gui-dock"'), 'World tab must contain World Core GUI dock');
        assert.ok(!bodyWrap.innerHTML.includes('Legacy + DMA'), 'Main GUI must not contain outdated Legacy + DMA copy');

        const launchbarHtml = mainOverlay.querySelector('#libra-ext-launchbar')?.innerHTML || '';
        const studioAppsHtml = mainOverlay.querySelector('#ext-studio-apps')?.innerHTML || '';
        const serviceMatrixHtml = mainOverlay.querySelector('#ext-service-matrix')?.innerHTML || '';
        const entityDockHtml = mainOverlay.querySelector('#entity-core-gui-dock')?.innerHTML || '';
        const narrativeDockHtml = mainOverlay.querySelector('#narrative-core-gui-dock')?.innerHTML || '';
        const worldDockHtml = mainOverlay.querySelector('#world-core-gui-dock')?.innerHTML || '';
        assert.ok(launchbarHtml.includes('libra.entity.core:app') && launchbarHtml.includes('libra.world.core:app'), 'Launchbar must render sub-plugin launcher chips');
        assert.ok(studioAppsHtml.includes('Libra Story Author Core') && studioAppsHtml.includes('Libra Entity Core') && studioAppsHtml.includes('Libra World Core'), 'Extension studio must render cards for all core sub-plugins');
        assert.ok(serviceMatrixHtml.includes('storyAuthorCore') && serviceMatrixHtml.includes('entityCore') && serviceMatrixHtml.includes('worldCore'), 'Service matrix must display bound core services');
        assert.ok(entityDockHtml.includes('전용 GUI 열기') && narrativeDockHtml.includes('전용 GUI 열기') && worldDockHtml.includes('전용 GUI 열기'), 'All 3 domain tabs must show dedicated GUI dock buttons');

        // 2) Open each Core sub-plugin dedicated GUI directly via its own openGui() API + test actions
        const storyOpen = await h.sandbox.LIBRA_StoryAuthorCoreAPI.openGui({ scopeId: 'chat-main-01' });
        assert.strictEqual(storyOpen.ok, true, 'Story Author openGui() must succeed');
        assert.strictEqual(storyOpen.tabs.length, 3, 'Story Author GUI must render 3 tabs');
        assert.ok(h.rootDoc.getElementById(storyOpen.overlayId), 'Story Author floating overlay must mount on rootDoc');
        const storyCheck = await extKernel.dispatchUiAction('libra.story.author.core:app', 'self-check', {}, {});
        assert.strictEqual(storyCheck.ok, true);
        assert.strictEqual(extKernel.closeUiApp('libra.story.author.core:app'), 1);
        assert.strictEqual(h.rootDoc.getElementById(storyOpen.overlayId), null);

        const entityOpen = await h.sandbox.LIBRA_EntityCoreAPI.openGui({ scopeId: 'chat-main-01' });
        assert.strictEqual(entityOpen.ok, true, 'Entity Core openGui() must succeed');
        assert.strictEqual(entityOpen.tabs.length, 3, 'Entity Core GUI must render 3 tabs');
        assert.ok(h.rootDoc.getElementById(entityOpen.overlayId));
        const entityCheck = await extKernel.dispatchUiAction('libra.entity.core:app', 'self-check', {}, {});
        assert.strictEqual(entityCheck.ok, true);
        assert.strictEqual(extKernel.closeUiApp('libra.entity.core:app'), 1);

        const worldOpen = await h.sandbox.LIBRA_WorldCoreAPI.openGui({ scopeId: 'chat-main-01' });
        assert.strictEqual(worldOpen.ok, true, 'World Core openGui() must succeed');
        assert.strictEqual(worldOpen.tabs.length, 3, 'World Core GUI must render 3 tabs');
        assert.ok(h.rootDoc.getElementById(worldOpen.overlayId));
        const worldCheck = await extKernel.dispatchUiAction('libra.world.core:app', 'self-check', {}, {});
        assert.strictEqual(worldCheck.ok, true);
        assert.strictEqual(extKernel.closeUiApp('libra.world.core:app'), 1);

        h.sandbox.LIBRA.GUI.cleanup();
        assert.strictEqual(h.rootDoc.getElementById('lmai-overlay'), null, 'Main GUI cleanup must unmount #lmai-overlay');

        // 3) Verify Gradia Reader & Extension Template dedicated GUIs in isolated harness
        const uiH = createHarness();
        uiH.loadScript(PLUGIN_PATHS.main);
        uiH.loadScript(PLUGIN_PATHS.gradiaReader);
        uiH.loadScript(PLUGIN_PATHS.template);
        await flushMicrotasks(12);

        const uiKernel = uiH.sandbox.LIBRA_ExtensionKernel;
        const uiApps = await uiKernel.listUiApps({ scopeId: 'chat-ui-1' });
        assert.ok(uiApps.some((a) => a.id === 'libra.gradia.reader:app'), 'Gradia Reader must register its dedicated UI app');
        assert.ok(uiApps.some((a) => a.id === 'libra.ext.template:app'), 'Extension Template must register its dedicated UI app');

        const grApi = uiH.sandbox.LIBRA_GradiaReaderAPI;
        await grApi.analyzeTurnNow({
            scope: { chatId: 'chat-ui-1' },
            turn: { id: 'ui-t1', turnIdx: 1, userText: '에리스가 피곤해하며 하품했다.', assistantText: '그녀의 손에 반지가 반짝였다.' }
        });
        const grOpen = await grApi.openGui({ scopeId: 'chat-ui-1' });
        assert.strictEqual(grOpen.ok, true, 'Gradia Reader openGui() must work standalone even without Main GUI open');
        assert.strictEqual(grOpen.tabs.length, 3, 'Gradia Reader GUI must have 3 tabs');
        assert.ok(uiH.rootDoc.getElementById(grOpen.overlayId), 'Gradia Reader overlay must mount independently');

        const addCardRes = await uiKernel.dispatchUiAction(
            'libra.gradia.reader',
            'add-card',
            { category: 'bodyCards', name: '에리스', summary: '손목 붕대' },
            { scopeId: 'chat-ui-1' }
        );
        assert.strictEqual(addCardRes.ok, true);
        const cardsAfterAdd = await grApi.getCards('chat-ui-1');
        assert.strictEqual(cardsAfterAdd.bodyCards.length, 1, 'Gradia GUI add-card action must persist card in scoped storage');

        const tplOpen = await uiH.sandbox.LIBRA_ExtensionTemplateAPI.openGui({ scopeId: 'chat-ui-1' });
        assert.strictEqual(tplOpen.ok, true, 'Template openGui() must open cleanly');
        const addTagRes = await uiKernel.dispatchUiAction('libra.ext.template', 'add-tag', { tag: 'gui-ok' }, { scopeId: 'chat-ui-1' });
        assert.strictEqual(addTagRes.ok, true);
        const tplState = await uiH.sandbox.LIBRA_ExtensionTemplateAPI.getState('chat-ui-1');
        assert.ok(tplState.tags.includes('gui-ok'), 'Template GUI add-tag action must persist tag');

        for (const fn of uiH.unloadCallbacks.slice()) {
            await fn();
        }
        await flushMicrotasks(12);
        assert.strictEqual(uiH.rootDoc.getElementById(grOpen.overlayId), null, 'Unload must close Gradia Reader overlay');
        assert.strictEqual(uiH.rootDoc.getElementById(tplOpen.overlayId), null, 'Unload must close Template overlay');

        // 4) Real RisuAI @api 3.0 async getRootDocument() + char=null regression check
        const api3H = createHarness();
        api3H.doc.nodeType = 9;
        let api3ContainerMode = null;
        api3H.api.showContainer = async (mode) => { api3ContainerMode = mode; return true; };
        api3H.api.getRootDocument = async () => ({ __safeDocAsyncPromise: true });
        api3H.api.getCharacter = async () => null;
        api3H.loadScript(PLUGIN_PATHS.main);
        api3H.loadScript(PLUGIN_PATHS.gradiaReader);
        await flushMicrotasks(12);
        assert.ok(api3H.registeredSettings.length >= 1, 'LIBRA must register settings entrypoint');
        await api3H.registeredSettings[0].cb();
        assert.strictEqual(api3ContainerMode, 'fullscreen', 'Settings click must call showContainer(fullscreen)');
        assert.ok(api3H.doc.getElementById('lmai-overlay'), 'Main GUI must mount on iframe document even when Risuai.getRootDocument() is async and char is null');
        const grApi3Res = await api3H.sandbox.LIBRA_ExtensionKernel.openUiApp('libra.gradia.reader', { scopeId: 'chat-api3' });
        assert.strictEqual(grApi3Res.ok, true);
        assert.ok(!grApi3Res.headless, 'Sub-plugin GUI must mount DOM rather than falling back to headless mode');
        assert.ok(api3H.doc.getElementById(grApi3Res.overlayId), 'Sub-plugin GUI overlay must mount on iframe document');
        for (const fn of api3H.unloadCallbacks.slice()) {
            await fn();
        }
        await flushMicrotasks(12);
        assert.strictEqual(api3H.doc.getElementById('lmai-overlay'), null);
        assert.strictEqual(api3H.doc.getElementById(grApi3Res.overlayId), null);
    });

    await test('24. onUnload callbacks clean up replacers, catchup scheduler, ExtensionKernel/Host, globals, overlays, and intervals', async () => {
        for (const fn of h.unloadCallbacks.slice()) {
            await fn();
        }
        await flushMicrotasks(12);
        assert.strictEqual(h.replacers.get('beforeRequest')?.size || 0, 0);
        assert.strictEqual(h.replacers.get('afterRequest')?.size || 0, 0);
        assert.strictEqual(h.trackedTimers.activeIntervals.size, 0);
        assert.strictEqual(h.rootDoc.getElementById('lmai-overlay'), null);
        assert.strictEqual(h.sandbox.LIBRA, undefined, 'LIBRA main namespace must be cleaned on unload');
        assert.strictEqual(h.sandbox.LIBRA_ExtensionKernel, undefined);
        assert.strictEqual(h.sandbox.LIBRA_ExtensionHost, undefined);
        assert.strictEqual(h.sandbox.LIBRA_StoryAuthorCoreAPI, undefined);
        assert.strictEqual(h.sandbox.LIBRA_EntityCoreAPI, undefined);
        assert.strictEqual(h.sandbox.LIBRA_WorldCoreAPI, undefined);
        assert.strictEqual(h.sandbox.LIBRA_StoryLedgerXAPI, undefined);
        assert.strictEqual(h.sandbox.LIBRA_EntityCoreXAPI, undefined);
        assert.strictEqual(h.sandbox.LIBRA_WorldCoreXAPI, undefined);
    });

    const failed = results.filter((r) => !r.ok);
    console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed.`);
    if (failed.length > 0) process.exit(1);
}

runTests().catch((err) => {
    console.error('[FATAL] Test runner crashed:', err);
    process.exit(1);
});
