'use strict';
// LIBRA World Manager v4 verification suite.
// Runs every plugin in its own isolated vm context (RisuAI @api 3.0 semantics) via tests/harness.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRisuHost, parseHeader, waitFor, tick, ROOT, RAW_PREFIX } = require('./harness/risu-host.cjs');
const verifyArayaTakeover = require('./araya_takeover.cjs');

const CORE = 'LIBRA_World_Manager.js';
const ENTITY = 'extensions/libra_entity_core.js';
const WORLD = 'extensions/libra_world_core.js';
const STORY = 'extensions/libra_story_author_core.js';
const THEME = 'extensions/libra_theme_studio.js';
const LORE = 'extensions/libra_lore_reranker.js';
const OOC = 'extensions/libra_ooc_assistant.js';
const GUARD = 'extensions/libra_output_guard.js';
const WRITER = 'extensions/libra_input_writer.js';
const PERSONA = 'extensions/libra_persona_linker.js';
const JOURNAL = 'extensions/libra_chat_journal.js';
const VOICE = 'extensions/libra_voice_director.js';
const CORE_NAME = 'libra_world_manager';
const SDK_SOURCE = fs.readFileSync(path.join(ROOT, 'sdk', 'libra-link.js'), 'utf8');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const LEGACY_ARGS = [
    ['master_enabled', '1'], ['debug', '0'],
    ['llm_provider', 'openai'], ['llm_url', 'https://api.openai.com/v1'], ['llm_key', 'sk-test-main-key'], ['llm_model', 'gpt-4o-mini'], ['llm_temp', '0'], ['llm_timeout', '18000'],
    ['aux_llm_enabled', '0'],
    ['embed_provider', 'openai'], ['embed_url', 'https://api.openai.com/v1'], ['embed_key', 'sk-test-embed-key'], ['embed_model', 'text-embedding-3-small']
];
const configuredHost = (opts = {}) => {
    const host = createRisuHost(opts);
    host.argsByPlugin.set(CORE_NAME, new Map(LEGACY_ARGS));
    return host;
};
const libraOf = (host) => host.sandboxOf(CORE_NAME)?.LIBRA || null;
const kernelOf = (host) => libraOf(host)?._internal.ExtensionKernel;
const bootCore = async (host) => {
    host.install(CORE);
    await waitFor(() => libraOf(host), 3000, 'core boot');
    return libraOf(host);
};
// Values from a plugin realm carry that realm's prototypes; copy them before deep comparisons.
const plain = (v) => JSON.parse(JSON.stringify(v));
const linkedIds = (host) => plain((kernelOf(host)?.list() || []).filter(e => e.transport === 'link').map(e => e.id)).sort();

// A throwaway LibraLink plugin used to probe the SDK surface. It borrows a plugin name the core
// already allows over IPC (libra_story_author_core) because RisuAI IPC needs exact names.
const probeScript = ({ name = 'libra_story_author_core', id = 'test.probe', caps = [], allowIpc = true, extra = '' } = {}) => `//@name ${name}
//@display-name Probe
//@api 3.0
//@version 0.0.1
${allowIpc ? '//@allowed-ipc libra_world_manager' : ''}
(() => {
${SDK_SOURCE}
  const seen = { settings: [], turns: [] };
  globalThis.__seen = seen;
  globalThis.__probe = LibraLink.define({
    id: '${id}', name: 'Probe', version: '0.0.1',
    capabilities: ${JSON.stringify(caps)},
    settings: [{ key: 'mode', type: 'select', defaultValue: 'a', options: ['a', 'b'] }]
  }, (sdk) => ({
    onSettingsChanged: ({ values }) => { seen.settings.push(values); },
    onTurnAnalyzed: ({ turn }) => { seen.turns.push(turn.id); },
    selfCheck: () => ({ ok: true, probe: true })
  }), { pluginName: '${name}', launcher: false });
  ${extra}
})();`;

// The three v3 sub-plugins ported to independent LibraLink extensions.
const PORTED_CORES = [
    { file: 'extensions/libra_story_author_core.js', name: 'libra_story_author_core', id: 'libra.story.author', api: 'LIBRA_StoryAuthorAPI' },
    { file: 'extensions/libra_entity_core.js', name: 'libra_entity_core', id: 'libra.entity.core', api: 'LIBRA_EntityCoreAPI' },
    { file: 'extensions/libra_world_core.js', name: 'libra_world_core', id: 'libra.world.core', api: 'LIBRA_WorldCoreAPI' }
];
// Synthetic catalog entry that is still "migrating" (no real registry entry is any more).
const MIGRATING_ENTRY = {
    id: 'libra.test.migrating', pluginName: 'libra_test_migrating', name: 'Migrating Probe', version: '0.1.0',
    path: 'extensions/migrating/libra_test_migrating.js', icon: '🧪', category: 'developer', status: 'migrating', recommended: false,
    description: '이식 중 표시 검사용 항목', capabilities: ['memory:read']
};
const REGISTRY_WITH_MIGRATING = (() => {
    const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'registry.json'), 'utf8'));
    reg.extensions.push(MIGRATING_ENTRY);
    return JSON.stringify(reg, null, 2);
})();

const results = [];
const test = async (name, fn) => {
    const started = Date.now();
    try {
        await fn();
        results.push({ name, ok: true });
        console.log(`[PASS] ${name} (${Date.now() - started}ms)`);
    } catch (err) {
        results.push({ name, ok: false });
        console.error(`[FAIL] ${name}:`, err?.stack || err);
    }
};

(async () => {
    const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'registry.json'), 'utf8'));
    const coreSource = fs.readFileSync(path.join(ROOT, CORE), 'utf8');

    await test('1. Repository contract: headers, registry, allowed-ipc and SDK sync', async () => {
        const h = parseHeader(coreSource);
        assert.strictEqual(h.name, CORE_NAME);
        assert.strictEqual(h.api, '3.0');
        assert.ok(coreSource.indexOf('//@version') < 500, '//@version must sit within the first 500 bytes');
        assert.strictEqual(h.version, registry.core.version, 'registry core version must match the core header');
        assert.strictEqual(h.updateURL, `https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/${registry.core.path}`);
        for (const e of registry.extensions) {
            assert.ok(h.allowedIPC.includes(e.pluginName), `core //@allowed-ipc must list ${e.pluginName}`);
            const file = path.join(ROOT, e.path);
            assert.ok(fs.existsSync(file), `registry path missing: ${e.path}`);
            if (e.status !== 'migrating') {
                const eh = parseHeader(fs.readFileSync(file, 'utf8'));
                assert.strictEqual(eh.name, e.pluginName, `${e.path} //@name`);
                assert.strictEqual(eh.version, e.version, `${e.path} //@version`);
                assert.ok(eh.allowedIPC.includes(CORE_NAME), `${e.path} must allow IPC with the core`);
                assert.strictEqual(eh.updateURL.endsWith(e.path), true, `${e.path} update-url`);
            }
        }
        assert.ok(coreSource.includes(`const LIBRA_CORE_VERSION = '${registry.core.version}'`));
        const coreTierIds = ['libra.entity.core', 'libra.story.author', 'libra.world.core'];
        for (const cid of coreTierIds) {
            const ce = registry.extensions.find(e => e.id === cid);
            assert.ok(ce && ce.tier === 'core' && ce.recommended === true, `${cid} must be tier=core & recommended=true in registry.json`);
        }
        const sync = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'tools', 'sync-sdk.cjs'), '--check']);
        assert.strictEqual(sync.status, 0, `SDK out of sync: ${sync.stderr}`);
        assert.ok(!/LMAI_Narrative|NarrativeDirector|StoryLedgerX|HierarchicalWorldManager\b|EntityManager\b/.test(coreSource), 'narrative layers must be gone from the core');
    });

    await test('2. Fresh install boots isolated and opens "처음 시작하기" once', async () => {
        const host = createRisuHost();
        const LIBRA = await bootCore(host);
        assert.strictEqual(LIBRA.coreVersion, registry.core.version);
        assert.strictEqual(host.replacers.filter(r => r.plugin === CORE_NAME && r.type === 'beforeRequest').length, 1);
        assert.strictEqual(host.replacers.filter(r => r.plugin === CORE_NAME && r.type === 'afterRequest').length, 1);
        await waitFor(() => host.settings.length === 1 && host.buttons.length === 2, 2000, 'gui entry points');
        assert.strictEqual(LIBRA._internal.LinkBridge.isRunning(), true);
        await waitFor(() => host.containers.get(CORE_NAME) === 'fullscreen', 3000, 'wizard auto-open');
        assert.strictEqual(LIBRA._internal.LibraGUI.getState().mode, 'wizard');
        const root = LIBRA._internal.LibraGUI._root();
        assert.ok(root.innerHTML.includes('처음 시작하기') && root.innerHTML.includes('시작하기 →'));
        assert.strictEqual(LIBRA.Config.get().setup.step, 'welcome');
        // Second boot: no automatic popup any more.
        host.unload(CORE_NAME);
        host.load(coreSource, { quiet: true });
        await waitFor(() => libraOf(host), 2000, 'reboot');
        await sleep(1500);
        assert.strictEqual(host.containers.get(CORE_NAME) || null, null, 'wizard must open by itself only once');
    });

    await test('3. v3 settings migrate into the slim v4 config (no wizard for upgraders)', async () => {
        const host = configuredHost();
        const LIBRA = await bootCore(host);
        const cfg = LIBRA._internal.CORE_CONFIG;
        assert.strictEqual(cfg.llm.key, 'sk-test-main-key');
        assert.strictEqual(cfg.llm.temp, 0, 'numeric 0 must survive migration');
        assert.strictEqual(cfg.llm.timeout, 18000);
        assert.strictEqual(cfg.embed.model, 'text-embedding-3-small');
        assert.strictEqual(cfg.setup.completed, true);
        assert.deepStrictEqual(Object.keys(cfg).sort(), ['auxLlm', 'debug', 'embed', 'extensions', 'llm', 'masterEnabled', 'memory', 'setup', 'useLLM'].sort());
        assert.ok(host.storageMap.has('LIBRA_Core_Config_v4'), 'migrated config must be persisted');
        assert.strictEqual(LIBRA.Config.get().llm.key.startsWith('••••'), true, 'public config view must mask keys');
        await sleep(1400);
        assert.strictEqual(host.containers.get(CORE_NAME) || null, null);
    });

    const mem = configuredHost();
    const MEM = await bootCore(mem);

    await test('4. DB-Direct sync: live extract, reroll trim and branch inheritance', async () => {
        const db = MEM.DbMemoryEngine;
        const chat = mem.mockChar.chats[0];
        const ck = db.makeChatKey(mem.mockChar, chat, 0, 0, chat.id);
        const store = await db.loadChatStore(ck, chat.id);
        await db.syncLiveChat(store, chat, 'Episode 1', { lore: [] });
        assert.strictEqual(store.manifest.activeChain.length, 1);
        const trimmed = db.trimChatForInFlightReroll(chat, [{ role: 'system', content: 'sys' }, { role: 'user', content: 'reroll?', memo: 'msg-user-1' }]);
        assert.strictEqual(trimmed.message.length, 1, 'reroll must trim the trailing assistant message');
        const fork = { id: 'chat-branch-02', name: 'Fork', localLore: [], message: [...chat.message] };
        const forkStore = await db.loadChatStore(db.makeChatKey(mem.mockChar, fork, 0, 1, fork.id), fork.id);
        await db.syncLiveChat(forkStore, fork, 'Fork');
        assert.strictEqual(forkStore.manifest.branchedFrom?.chatKey, ck);
    });

    await test('5. Memory sync: L0 packets, L1 episode and vectors through the core AI/embedding connection', async () => {
        mem.mockChar.chats[0].message.push(
            { role: 'user', chatId: 'msg-u-2', data: '종탑 계단을 올라가자 녹슨 톱니바퀴가 보인다.' },
            { role: 'char', chatId: 'msg-a-2', data: '서지훈이 톱니바퀴를 점검하며 열쇠 홈을 찾았다.' },
            { role: 'user', chatId: 'msg-u-3', data: '자정이 다 되어가는데 시계추 소리가 커진다.' },
            { role: 'char', chatId: 'msg-a-3', data: '에리스가 열쇠를 꽂자 육중한 종소리가 울려 퍼졌다.' }
        );
        const out = await mem.runAfterRequest('그대로 반환', 'model');
        assert.strictEqual(out, '그대로 반환', 'afterRequest must never touch the response');
        const r = await MEM.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 1 });
        assert.strictEqual(r.ok, true, JSON.stringify(r));
        assert.ok(r.summarizedL0 >= 1, `L0 summaries expected, got ${r.summarizedL0}`);
        assert.ok(r.consolidatedEps >= 1, `L1 episode expected, got ${r.consolidatedEps}`);
        assert.ok(r.embeddedCount >= 1, `vectors expected, got ${r.embeddedCount}`);
        const status = await MEM.Memory.getStatus();
        assert.strictEqual(status.ok, true);
        assert.strictEqual(status.totalTurns, 3);
        assert.ok(mem.localVecMap.size > 0, 'vectors must live in local plugin storage');
    });

    await test('6. beforeRequest: 2-tier archive/live injection, prefill last, gates', async () => {
        await MEM.Config.update({ memory: { excludeRecentTurns: 0 } });
        const msgs = [
            { role: 'system', content: 'SYSTEM PROMPT' },
            { role: 'user', content: '앞선 질문' },
            { role: 'assistant', content: '앞선 답' },
            { role: 'user', content: '종탑 열쇠는 어디 있지?' },
            { role: 'assistant', content: '{{prefill}}' }
        ];
        const out = await mem.runBeforeRequest(msgs, 'model');
        const texts = out.map(m => String(m.content));
        const liveIdx = texts.findIndex(t => t.startsWith('[LIBRA Live Context'));
        const staticIdx = texts.findIndex(t => t.startsWith('[LIBRA Static Context'));
        assert.ok(staticIdx >= 0, 'archive (static) block must be injected once an episode exists');
        assert.ok(liveIdx >= 0, 'live block must be injected once turns are summarized');
        assert.strictEqual(staticIdx, 1, 'archive block goes right after the last system message');
        assert.strictEqual(texts[liveIdx + 1], '종탑 열쇠는 어디 있지?', 'live block sits right before the last user message');
        assert.strictEqual(out.filter(m => String(m.content).startsWith('[LIBRA')).length, 2, 'exactly two LIBRA blocks');
        assert.strictEqual(texts[texts.length - 1], '{{prefill}}', 'assistant prefill stays last');
        assert.ok(MEM._internal.MemoryState.lastInjection?.memoryChars > 0);
        assert.strictEqual((await mem.runBeforeRequest(msgs, 'submodel')).length, msgs.length, 'non-narrative requests pass through');
        const devMsgs = [{ role: 'developer', content: 'dev' }, { role: 'user', content: '종탑?' }];
        const devOut = await mem.runBeforeRequest(devMsgs, 'model');
        assert.ok(devOut.filter(m => String(m.content).startsWith('[LIBRA')).every(m => m.role === 'developer'));
        await MEM.Config.update({ masterEnabled: false });
        assert.strictEqual((await mem.runBeforeRequest(msgs, 'model')).length, msgs.length, 'master switch off passes through');
        await MEM.Config.update({ masterEnabled: true });
    });

    await test('7. ARAYA storage takeover (engine contract preserved)', async () => {
        await verifyArayaTakeover(mem, MEM);
    });

    const net = configuredHost();
    const NET = await bootCore(net);
    net.install(ENTITY);
    net.install(WORLD);

    await test('8. LibraLink: independent plugins register with the core over IPC', async () => {
        await waitFor(() => linkedIds(net).length === 2, 5000, 'two linked extensions');
        assert.deepStrictEqual(linkedIds(net), ['libra.entity.core', 'libra.world.core']);
        assert.strictEqual(net.ipcDenied.length, 0, JSON.stringify(net.ipcDenied));
        const g = kernelOf(net).get('libra.entity.core');
        assert.strictEqual(g.pluginName, 'libra_entity_core');
        assert.strictEqual(g.hasApp, true);
        assert.ok(g.settingsSchema.some(f => f.key === 'sceneVariance'));
        // Extension apps get their own RisuAI settings entry.
        await waitFor(() => net.settings.some(s => s.plugin === 'libra_entity_core'), 2000, 'entity core launcher');
    });

    await test('9. IPC is refused unless both plugins allow each other', async () => {
        net.load(probeScript({ name: 'libra_unknown_ext', id: 'test.rogue', caps: ['memory:read'] }), { quiet: true });
        net.load(probeScript({ name: 'libra_story_author_core', id: 'test.noallow', caps: ['memory:read'], allowIpc: false }), { quiet: true });
        await sleep(400);
        assert.ok(net.ipcDenied.some(d => d.from === 'libra_unknown_ext'), 'core does not list libra_unknown_ext');
        assert.ok(net.ipcDenied.some(d => d.from === 'libra_story_author_core'), 'plugin without //@allowed-ipc cannot reach the core');
        assert.ok(!linkedIds(net).includes('test.rogue') && !linkedIds(net).includes('test.noallow'));
        net.unload('libra_unknown_ext');
        net.unload('libra_story_author_core');
    });

    await test('10. Extension prompt contributions and turn dispatch run across the IPC boundary', async () => {
        const r1 = await NET.Memory.syncNow();
        assert.ok(r1.dispatched >= 1, `turns must reach extensions, got ${r1.dispatched}`);
        const stateKey = 'libra:ext:v2:libra.world.core:chat-main-01:state';
        await waitFor(() => net.storageMap.has(stateKey), 3000, 'world core state write');
        assert.ok(JSON.parse(net.storageMap.get(stateKey)).meta.lastTurnIdx >= 1);
        const r2 = await NET.Memory.syncNow();
        assert.strictEqual(r2.dispatched, 0, 'watermarks keep onTurnAnalyzed idempotent');
        const out = await net.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑으로 가자' }], 'model');
        const liveBlock = out.find(m => String(m.content).startsWith('[LIBRA Live Context'));
        assert.ok(liveBlock && liveBlock.content.includes('[World Core Live]'), 'world core live contribution must be injected');
        const inj = NET._internal.MemoryState.lastInjection;
        assert.ok(inj.extensions.some(e => e.ext === 'libra.world.core' && e.tier === 'live'));
        await NET.Config.update({});
        await kernelOf(net).setEnabled('libra.world.core', false);
        const off = await net.runBeforeRequest([{ role: 'user', content: '다시' }], 'model');
        assert.ok(!off.some(m => String(m.content).includes('[World Core Live]')), 'disabled extension contributes nothing');
        await kernelOf(net).setEnabled('libra.world.core', true);
    });

    await test('11. SDK surface: capability checks, AI/embedding/memory borrowing, settings and lifecycle', async () => {
        net.load(probeScript({ caps: ['memory:read', 'embedding', 'storage:scoped'] }), { quiet: true });
        await waitFor(() => linkedIds(net).includes('test.probe'), 4000, 'probe link');
        const probe = net.sandboxOf('libra_story_author_core').__probe;
        const seen = net.sandboxOf('libra_story_author_core').__seen;
        await assert.rejects(() => probe.sdk.llm.call('EXT_ECHO', 'hi'), /CAPABILITY|Capability denied/);
        const snap = await probe.sdk.memory.getSnapshot({});
        assert.ok(Array.isArray(snap.activeTurns) && snap.activeTurns.length >= 1, 'memory snapshot over IPC');
        const vec = await probe.sdk.embedding.embed('종탑 서지훈');
        assert.ok(Array.isArray(vec) && vec.length === 4, 'embedding borrowed from the core');
        assert.ok((await probe.sdk.embedding.similarity(vec, vec)) > 0.99);
        await assert.rejects(() => probe.sdk.memory.search({ query: 'x' }), /memory:query/);
        // Settings edited in the hub reach the plugin through onSettingsChanged.
        await kernelOf(net).updateSettings('test.probe', { mode: 'b' });
        await waitFor(() => seen.settings.length > 0, 2000, 'settings hook');
        assert.strictEqual(probe.sdk.settings.get('mode'), 'b');
        assert.strictEqual(seen.settings[seen.settings.length - 1].mode, 'b');
        // Plugin-side settings writes persist in the core.
        await probe.sdk.settings.set('mode', 'a');
        assert.strictEqual(kernelOf(net).getSettings('test.probe').mode, 'a');
        // Chat branch → the SDK clones its own scoped storage.
        await probe.sdk.storage.setItem('note', { v: 1 }, 'chat-main-01');
        await kernelOf(net).broadcastLifecycle('chat-branched', { sourceScopeId: 'chat-main-01', scopeId: 'chat-fork-9' });
        assert.deepStrictEqual(JSON.parse(net.storageMap.get('libra:ext:v2:test.probe:chat-fork-9:note')), { v: 1 });
        const check = await NET.SelfCheck();
        assert.strictEqual(check.extensions['test.probe'].probe, true);
        assert.strictEqual(check.extensions['libra.entity.core'].ok, true);
        // An aux-capable plugin may call the shared AI connection.
        net.unload('libra_story_author_core');
        await waitFor(() => !linkedIds(net).includes('test.probe'), 3000, 'goodbye unregisters');
        net.load(probeScript({ id: 'test.probe2', caps: ['llm:aux'] }), { quiet: true });
        await waitFor(() => linkedIds(net).includes('test.probe2'), 4000, 'probe2 link');
        const res = await net.sandboxOf('libra_story_author_core').__probe.sdk.llm.call('EXT_ECHO', '안녕');
        assert.strictEqual(res.content, 'ECHO:안녕');
        net.unload('libra_story_author_core');
        await waitFor(() => !linkedIds(net).includes('test.probe2'), 3000, 'probe2 goodbye');
    });

    await test('12. Extension apps render in their own container and badges come from the plugin', async () => {
        const apps = await kernelOf(net).listUiApps({ scopeId: 'chat-main-01' });
        const g = apps.find(a => a.extensionId === 'libra.entity.core');
        assert.ok(g && /인물.*판독/.test(g.badge), `badge expected, got ${g?.badge}`);
        await NET.GUI.open('extensions');
        assert.strictEqual(net.containers.get(CORE_NAME), 'fullscreen');
        const res = await kernelOf(net).openUiApp('libra.entity.core', {});
        assert.strictEqual(res.ok, true, JSON.stringify(res));
        assert.strictEqual(net.containers.get(CORE_NAME), null, 'hub hands the screen over');
        assert.strictEqual(net.containers.get('libra_entity_core'), 'fullscreen');
        const doc = net.plugins.get('libra_entity_core').doc;
        const overlay = doc.body.children.find(c => c.className === 'libra-ext-app-overlay');
        assert.ok(overlay && overlay.innerHTML.includes('6대 도메인') && overlay.innerHTML.includes('ext-app-kpi'));
    });

    await test('13. Core reload: plugins reconnect on core.ready; extension-first load order works', async () => {
        net.unload(CORE_NAME);
        net.load(coreSource, { quiet: true });
        await waitFor(() => linkedIds(net).length === 2, 6000, 'relink after core reload');
        const host = configuredHost();
        host.install(ENTITY);
        await sleep(300);
        await bootCore(host);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'late core');
    });

    await test('14. Installer: GitHub registry, plugin record, reload, fallbacks and refusals', async () => {
        const host = configuredHost();
        // Serve a registry with one extra entry still marked "migrating" so locked entries stay covered.
        host.fileOverrides.set('registry.json', REGISTRY_WITH_MIGRATING);
        let L = await bootCore(host);
        const cat = await L.Installer.listCatalog({ refresh: true });
        assert.strictEqual(cat.source, 'github');
        assert.strictEqual(cat.items.length, registry.extensions.length + 1);
        assert.strictEqual(cat.items.find(i => i.pluginName === MIGRATING_ENTRY.pluginName).installable, false);
        for (const name of PORTED_CORES.map(c => c.name)) {
            assert.strictEqual(cat.items.find(i => i.pluginName === name).installable, true, `${name} is installable`);
        }
        const r = await L.Installer.install(['libra_entity_core'], { reloadDelayMs: 50 });
        assert.strictEqual(r.ok, true, JSON.stringify(r));
        const rec = host.db.plugins.find(p => p.name === 'libra_entity_core');
        assert.ok(rec, 'record written through setDatabase');
        assert.strictEqual(rec.version, '3.0');
        assert.strictEqual(rec.versionOfPlugin, registry.extensions.find(e => e.pluginName === 'libra_entity_core').version);
        assert.deepStrictEqual(rec.allowedIPC, [CORE_NAME]);
        assert.strictEqual(rec.enabled, true);
        assert.ok(rec.updateURL.endsWith('extensions/libra_entity_core.js'));
        for (const k of ['displayName', 'script', 'arguments', 'realArg', 'argMeta', 'customLink']) assert.ok(k in rec, `record field ${k}`);
        assert.ok(host.db.plugins.some(p => p.name === CORE_NAME), 'existing plugins are preserved');
        await waitFor(() => host.loadPluginsCalls === 1 && libraOf(host) && libraOf(host) !== L, 3000, 'plugin reload');
        L = libraOf(host);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'installed plugin connects');
        // Migrating entries are not installable; ported cores install from GitHub like any extension.
        assert.strictEqual((await L.Installer.install([MIGRATING_ENTRY.pluginName], { reload: false })).results[0].reason, 'migrating');
        const wc = await L.Installer.install(['libra_world_core'], { reload: false });
        assert.strictEqual(wc.ok, true, JSON.stringify(wc));
        const wcRec = host.db.plugins.find(p => p.name === 'libra_world_core');
        assert.strictEqual(wcRec.versionOfPlugin, registry.extensions.find(e => e.pluginName === 'libra_world_core').version);
        assert.deepStrictEqual(wcRec.allowedIPC, [CORE_NAME]);
        // File whose header does not match the registry entry is refused.
        host.fileOverrides.set('extensions/libra_story_author_core.js', fs.readFileSync(path.join(ROOT, STORY), 'utf8').replace('//@name libra_story_author_core', '//@name evil_plugin'));
        assert.match((await L.Installer.install(['libra_story_author_core'], { reload: false })).results[0].reason, /불일치/);
        host.fileOverrides.clear();
        // The user declines the host confirmation.
        host.confirmPlugin = () => false;
        assert.strictEqual((await L.Installer.install(['libra_story_author_core'], { reload: false })).results[0].reason, 'declined');
        host.confirmPlugin = () => true;
        // Host refuses dbWrite → manual install fallback.
        host.permissions.dbWrite = false;
        const manual = await L.Installer.install(['libra_story_author_core'], { reload: false });
        assert.strictEqual(manual.manual, true);
        assert.ok(manual.downloads[0].script.startsWith('//@name libra_story_author_core'));
        host.permissions.dbWrite = true;
        // Update detection and offline fallbacks.
        host.db.plugins.find(p => p.name === 'libra_entity_core').versionOfPlugin = '1.0.0';
        assert.strictEqual((await L.Installer.listCatalog({ refresh: true })).items.find(i => i.pluginName === 'libra_entity_core').updateAvailable, true);
        host.offline = true;
        assert.strictEqual((await L.Installer.getRegistry({ refresh: true })).source, 'cache');
        host.storageMap.delete('libra:core:registry-cache:v1');
        const builtin = await L.Installer.getRegistry({ refresh: true });
        assert.strictEqual(builtin.source, 'builtin');
        assert.deepStrictEqual(plain(builtin.registry.extensions.map(e => [e.id, e.pluginName, e.path, e.status, e.version])), registry.extensions.map(e => [e.id, e.pluginName, e.path, e.status, e.version]), 'builtin registry must mirror registry.json');
        // Uninstall removes the plugin record and the link.
        host.offline = false;
        const un = await L.Installer.uninstall('libra_entity_core');
        assert.strictEqual(un.ok, true);
        assert.ok(!host.db.plugins.some(p => p.name === 'libra_entity_core'));
        assert.strictEqual((await L.Installer.uninstall(CORE_NAME)).ok, false, 'the core protects itself');
    });

    await test('15. "처음 시작하기" end to end: AI → embedding → pick extensions → install → reload', async () => {
        const host = createRisuHost();
        host.fileOverrides.set('registry.json', REGISTRY_WITH_MIGRATING);
        let L = await bootCore(host);
        await waitFor(() => L._internal.LibraGUI.getState().mode === 'wizard' && L._internal.LibraGUI.isOpen(), 3000, 'wizard');
        const gui = L._internal.LibraGUI;
        const root = gui._root();
        const typeInto = async (bind, value) => {
            const el = { getAttribute: (k) => (k === 'data-bind' ? bind : null), value, type: 'text', parentNode: root };
            await root.dispatch('input', { target: el });
        };
        await gui._act('wiz-next');
        assert.strictEqual(gui.getState().step, 1);
        assert.ok(root.innerHTML.includes('API 키'));
        await typeInto('llm.key', 'sk-wizard');
        await typeInto('llm.model', 'gpt-4o-mini');
        await gui._act('test-llm', { profile: 'primary' });
        assert.ok(root.innerHTML.includes('연결 성공'), 'connection test against the unsaved draft');
        assert.strictEqual(L._internal.CORE_CONFIG.llm.key, '', 'nothing is saved before finishing');
        await gui._act('wiz-next');
        await typeInto('embed.key', 'sk-embed');
        await gui._act('test-embed', { profile: 'embed' });
        assert.ok(root.innerHTML.includes('4차원'));
        await gui._act('wiz-next');
        await waitFor(() => !root.innerHTML.includes('불러오는 중') && root.innerHTML.includes('3대 확장 코어 · 권장 설치'), 3000, 'catalog from GitHub');
        assert.ok(root.innerHTML.includes('이식 중'), 'migrating extensions are shown but locked');
        assert.ok(root.innerHTML.includes('3대 확장 코어') && root.innerHTML.includes('권장 설치'), 'wizard shows 3대 확장 코어 & 권장 설치');
        for (const label of ['Story Author', 'Entity Core', 'World Core']) assert.ok(root.innerHTML.includes(label), `${label} is offered`);
        const isPicked = (plugin) => root.innerHTML.includes(`lb-pick is-on" data-action="wiz-pick" data-plugin="${plugin}"`);
        for (const reqCore of ['libra_entity_core', 'libra_story_author_core', 'libra_world_core']) {
            assert.ok(isPicked(reqCore), `${reqCore} is pre-selected as recommended`);
        }
        assert.ok(root.innerHTML.includes('(3개 선택)'), 'footer shows 3 core extensions selected');
        // Toggle one core pick off and back on to verify selection toggling still works cleanly
        await gui._act('wiz-pick', { plugin: 'libra_world_core' });
        assert.ok(!isPicked('libra_world_core'));
        await gui._act('wiz-pick', { plugin: 'libra_world_core' });
        assert.ok(isPicked('libra_world_core'));
        await gui._act('wiz-next');
        assert.ok(root.innerHTML.includes('설치하고 시작하기'));
        await gui._act('wiz-finish', { profile: 'wizard' });
        assert.ok(root.innerHTML.includes('준비가 끝났습니다'), root.innerHTML.slice(0, 300));
        const cfg = L._internal.CORE_CONFIG;
        assert.strictEqual(cfg.llm.key, 'sk-wizard');
        assert.strictEqual(cfg.embed.key, 'sk-embed');
        assert.strictEqual(cfg.setup.completed, true);
        assert.ok(
            host.db.plugins.some(p => p.name === 'libra_entity_core')
            && host.db.plugins.some(p => p.name === 'libra_story_author_core')
            && host.db.plugins.some(p => p.name === 'libra_world_core'),
            'all 3 core extensions installed'
        );
        await waitFor(() => host.loadPluginsCalls === 1 && libraOf(host) !== L, 4000, 'reload after install');
        L = libraOf(host);
        await waitFor(() => linkedIds(host).length === 3, 6000, 'all 3 core extensions connected after reload');
        assert.strictEqual(L._internal.CORE_CONFIG.llm.key, 'sk-wizard', 'settings survive the reload');
        await sleep(1400);
        assert.strictEqual(L._internal.LibraGUI.isOpen(), false, 'wizard does not reopen after completion');
    });

    await test('16. Hub pages render and save; extension settings are edited in the hub', async () => {
        const L = libraOf(net); // test 13 reloaded the core, so take the live instance
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'home' });
        const root = gui._root();
        const typeInto = async (bind, value, type = 'text') => {
            const el = { getAttribute: (k) => (k === 'data-bind' ? bind : null), value, type, parentNode: root };
            await root.dispatch('input', { target: el });
        };
        const expect = { home: '최근 컨텍스트 주입', memory: '기억 뷰어', extensions: '연결된 확장', ai: '주 모델', embed: '임베딩 모델' };
        for (const [page, marker] of Object.entries(expect)) {
            await gui._act('nav', { page });
            await tick(40);
            assert.ok(root.innerHTML.includes(marker), `${page} page should render ${marker}`);
        }
        await gui._act('nav', { page: 'extensions' });
        await waitFor(() => root.innerHTML.includes('GitHub 카탈로그'), 3000, 'catalog');
        assert.ok(root.innerHTML.includes('Entity Core') && root.innerHTML.includes('독립 플러그인'));
        await gui._act('nav', { page: 'memory' });
        const settingsIdx = root.innerHTML.indexOf('data-action="mem-settings-toggle"');
        const closeIdx = root.innerHTML.indexOf('data-action="close"');
        assert.ok(settingsIdx > 0 && closeIdx > settingsIdx && root.innerHTML.includes('>⚙ 설정<'), '설정 button sits immediately to the left of X button');
        assert.ok(!root.innerHTML.includes('memory.recallBudgetChars'), '기억 설정 is separated from the main memory viewer page');
        await gui._act('mem-settings-toggle');
        assert.ok(root.innerHTML.includes('기억 설정') && root.innerHTML.includes('memory.recallBudgetChars'), 'clicking 설정 opens dedicated 기억 설정 view');
        await typeInto('memory.recallBudgetChars', 5200, 'number');
        gui.refresh();
        await tick(5);
        assert.ok(root.innerHTML.includes('저장하지 않은 변경 사항'));
        await gui._act('save', { section: 'memory' });
        assert.strictEqual(L._internal.CORE_CONFIG.memory.recallBudgetChars, 5200);
        assert.strictEqual(JSON.parse(net.storageMap.get('LIBRA_Core_Config_v4')).memory.recallBudgetChars, 5200);
        await gui._act('mem-settings-close');
        assert.ok(root.innerHTML.includes('기억 뷰어') && !root.innerHTML.includes('memory.recallBudgetChars'), 'closing memory settings returns to viewer');
        await gui._act('nav', { page: 'extensions' });
        await gui._act('ext-expand', { ext: 'libra.entity.core' });
        assert.ok(root.innerHTML.includes('장면 변수 강도'));
        const extEl = { getAttribute: (k) => ({ 'data-ext-bind': 'libra.entity.core', 'data-key': 'sceneVariance' }[k] ?? null), value: 'high', type: 'text', parentNode: root };
        await root.dispatch('input', { target: extEl });
        await gui._act('ext-save', { ext: 'libra.entity.core' });
        assert.strictEqual(kernelOf(net).getSettings('libra.entity.core').sceneVariance, 'high');
        await net.plugins.get(CORE_NAME).doc.dispatchKey('Escape');
        assert.strictEqual(gui.isOpen(), false);
        assert.strictEqual(net.containers.get(CORE_NAME), null);
    });

    await test('17. In-realm fallback: LibraLink.define uses the kernel when it shares the realm', async () => {
        const host = configuredHost();
        await bootCore(host);
        const ctx = host.sandboxOf(CORE_NAME);
        new vm.Script(fs.readFileSync(path.join(ROOT, WORLD), 'utf8')).runInContext(ctx);
        await waitFor(() => kernelOf(host).get('libra.world.core'), 2000, 'local define');
        assert.strictEqual(kernelOf(host).get('libra.world.core').transport, 'local');
        await libraOf(host).Memory.syncNow();
        const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: 'u' }], 'model');
        assert.ok(out.some(m => String(m.content).includes('[World Core Live]')));
    });

    await test('18. Unload cleans up globals, link bridge and pending work', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).length === 1, 5000, 'link');
        const bridge = L._internal.LinkBridge;
        host.unload(CORE_NAME);
        await tick(30);
        assert.strictEqual(bridge.isRunning(), false);
        const ctx = host.plugins.get(CORE_NAME);
        assert.strictEqual(ctx, undefined);
        assert.ok(host.ipcLog.some(e => e.from === CORE_NAME && e.m === 'core.unload'), 'extensions are told the core went away');
    });

    await test('19. Ported v3 cores (Story Author, Entity Core, World Core) link over IPC and contribute their blocks', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        PORTED_CORES.forEach(c => host.install(c.file));
        await waitFor(() => linkedIds(host).length === PORTED_CORES.length, 6000, 'ported cores linked');
        assert.deepStrictEqual(linkedIds(host), PORTED_CORES.map(c => c.id).sort());
        assert.strictEqual(host.ipcDenied.length, 0, JSON.stringify(host.ipcDenied));
        for (const c of PORTED_CORES) {
            const rec = kernelOf(host).get(c.id);
            assert.strictEqual(rec.pluginName, c.name);
            assert.strictEqual(rec.hasApp, true, `${c.id} has its own app`);
            assert.ok(rec.settingsSchema.some(f => f.key === 'enabled') && rec.settingsSchema.length >= 6, `${c.id} keeps its settings in its manifest`);
        }
        // Entity/World AI passes are opt-in; switch them on so the AI path through the core connection is covered.
        await kernelOf(host).updateSettings('libra.entity.core', { aiAnalysis: true, aiInterval: 1 });
        await kernelOf(host).updateSettings('libra.world.core', { aiAnalysis: true, aiInterval: 1 });
        host.mockChar.chats[0].message.push(
            { role: 'user', chatId: 'msg-u-2', data: '종탑 계단을 올라가자 녹슨 톱니바퀴가 보인다.' },
            { role: 'char', chatId: 'msg-a-2', data: '서지훈이 톱니바퀴를 점검하며 열쇠 홈을 찾았다.' },
            { role: 'user', chatId: 'msg-u-3', data: '자정이 다 되어가는데 시계추 소리가 커진다.' },
            { role: 'char', chatId: 'msg-a-3', data: '에리스가 열쇠를 꽂자 "이제 열린다"라고 속삭였다.' }
        );
        const sync = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(sync.ok, true, JSON.stringify(sync));
        assert.ok(sync.dispatched >= 3, `turns reach the ported cores, got ${sync.dispatched}`);
        const apis = Object.fromEntries(PORTED_CORES.map(c => [c.id, host.sandboxOf(c.name)[c.api]]));
        for (const api of Object.values(apis)) await api.whenIdle(20000);

        const story = plain(await apis['libra.story.author'].getState('chat-main-01'));
        assert.strictEqual(story.author.source, 'ai', 'Story Author planned through the core AI connection');
        assert.strictEqual(story.director.source, 'ai', 'Director ran through the core AI connection');
        assert.ok(story.ledger.payoffTracker.length > 0, 'P hooks reach the story ledger');
        const ent = plain(await apis['libra.entity.core'].getState('chat-main-01'));
        assert.ok(ent.entities['에리스'] && ent.entities['서지훈'], 'cast becomes tracked entities');
        assert.ok(ent.entities['에리스'].voice.count >= 2, 'dialogue is attributed to its speaker');
        assert.strictEqual(ent.entities['에리스'].profile?.source, 'ai', 'entity profile from the AI pass');
        const world = plain(await apis['libra.world.core'].getState('chat-main-01'));
        assert.ok(world.regions['종탑 광장'], 'LOC becomes a region');
        assert.ok(world.clocks.some(c => c.status === 'open'), 'deadline hooks become pressure clocks');
        assert.ok(world.rules.some(r => r.kind === 'rule'), 'episode W facts become world rules');
        assert.strictEqual(world.codex?.source, 'ai', 'world codex from the AI pass');
        assert.strictEqual(world.offscreen, undefined, 'World Core no longer tracks off-screen actors');
        const wcSchemaKeys = kernelOf(host).get('libra.world.core').settingsSchema.map(f => f.key);
        assert.ok(!wcSchemaKeys.includes('offscreenMode') && !wcSchemaKeys.includes('ignoreNames'), 'off-screen settings removed from World Core');

        // Prompt contributions cross the IPC boundary: archive → Static Context, live → Live Context.
        const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑으로 가자' }], 'model');
        const staticBlock = String(out.find(m => String(m.content).startsWith('[LIBRA Static Context'))?.content || '');
        const liveBlock = String(out.find(m => String(m.content).startsWith('[LIBRA Live Context'))?.content || '');
        for (const marker of ['[Story Author Plan]', '[Entity Core Archive]', '[World Core Codex]']) assert.ok(staticBlock.includes(marker), `${marker} in Static Context`);
        for (const marker of ['[Director]', '[Story Ledger Hints]', '[Entity Core Live]', '[Entity Core Readings', '[World Core Live]']) assert.ok(liveBlock.includes(marker), `${marker} in Live Context`);
        assert.ok(staticBlock.includes('Core Mind: 약속한 기한을 지켜 종탑을 연다'), 'entity AI profile is injected');
        assert.ok(staticBlock.includes('Law: 종탑 광장은 야간 출입이 제한된다'), 'world AI codex is injected');
        assert.ok(liveBlock.includes('Pressure Clock: 종탑 문 개방'), 'pressure clock is injected');
        assert.ok(!liveBlock.includes('Off-screen:'), 'World Core no longer injects off-screen actor lines');
        const inj = L._internal.MemoryState.lastInjection;
        for (const c of PORTED_CORES) {
            assert.ok(inj.extensions.some(e => e.ext === c.id && e.tier === 'archive'), `${c.id} archive block injected`);
            assert.ok(inj.extensions.some(e => e.ext === c.id && e.tier === 'live'), `${c.id} live block injected`);
        }
        assert.ok(!plain(inj.skipped || []).some(s => s.reason !== 'duplicate'), `nothing dropped: ${JSON.stringify(inj.skipped)}`);

        // Every tab of each core's own app renders in that plugin's container; badges come from the plugin.
        const appRows = plain(await kernelOf(host).listUiApps({ scopeId: 'chat-main-01' }));
        const TAB_TEXT = {
            // Story Author: one board (author · director · conflicts · hooks) and a settings view.
            'libra.story.author': { main: '종소리의 여파를 구체적 사건으로 보여준다', settings: '📎 주입 미리보기' },
            // Entity Core: one character at a time (tab = section), plus the scene page, the add form and settings.
            'libra.entity.core': { profile: '약속한 기한을 지켜 종탑을 연다', relations: 'data-ext-change="ec-rel-set"', domains: '대사 · 종결어미', gauges: '수면 깊이', cards: '어깨 상처 흔적', scene: '세계 오프신 동태', add: 'data-ext-action="ec-add-entity"', settings: '📎 주입 미리보기' },
            // World Core: a status window with region cards, a one-screen world dashboard, and settings (with the prompt preview).
            'libra.world.core': { map: '📍 지금 있는 곳', rules: '기한 압력', settings: '📎 주입 미리보기' }
        };
        assert.ok(apis['libra.entity.core'] && typeof apis['libra.entity.core'].getReadings === 'function', 'Entity Core exposes merged reader API');
        const readings = plain(await apis['libra.entity.core'].getReadings('chat-main-01'));
        assert.ok(readings && Array.isArray(readings.state), 'Entity Core reader state populated from turns');
        await apis['libra.entity.core'].setCards({ bodyCards: [{ name: '에리스', constitution: '민감', baselineNotes: '어깨 상처 흔적' }] }, 'chat-main-01');
        const outCards = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑으로 가자' }], 'model');
        const staticWithCards = String(outCards.find(m => String(m.content).startsWith('[LIBRA Static Context'))?.content || '');
        assert.ok(staticWithCards.includes('[Entity Core Cards]') && staticWithCards.includes('어깨 상처 흔적'), 'Entity Core Cards injected into static context');
        for (const c of PORTED_CORES) {
            assert.ok(appRows.some(a => a.extensionId === c.id && a.badge), `${c.id} badge`);
            for (const [tab, text] of Object.entries(TAB_TEXT[c.id])) {
                const res = await kernelOf(host).openUiApp(c.id, { scopeId: 'chat-main-01', tab, entity: '에리스' });
                assert.strictEqual(res.ok, true, JSON.stringify(res));
                const overlay = host.plugins.get(c.name).doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
                assert.ok(overlay && overlay.innerHTML.includes(text), `${c.id} tab "${tab}" renders "${text}"`);
                if (c.id === 'libra.world.core' && tab === 'map') {
                    assert.ok(!overlay.innerHTML.includes('장면 밖 인물'), 'World Core map tab omits off-screen actor card');
                }
            }
        }

        // Self checks run in each plugin realm against the link; rebuild re-reads turns over IPC and keeps AI profiles.
        for (const c of PORTED_CORES) {
            const sc = plain(await apis[c.id].selfCheck());
            assert.strictEqual(sc.ok, true, `${c.id} selfCheck ${JSON.stringify(sc.checks)}`);
            assert.strictEqual(sc.transport, 'link');
        }
        const rb = plain(await apis['libra.entity.core'].rebuild('chat-main-01'));
        assert.strictEqual(rb.turns, 3);
        assert.strictEqual(plain(await apis['libra.entity.core'].getState('chat-main-01')).entities['에리스'].profile?.source, 'ai');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('20. Continuity state keeps packet values (E/W/N/P text), not their keys', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const r = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(r.ok, true, JSON.stringify(r));
        assert.ok(r.summarizedL0 >= 1, 'the turn is summarized into an L0 packet');
        const { store, rawScopeId } = await L.DbMemoryEngine.resolveStoreForOptions({});
        const state = plain(L.DbMemoryEngine.projectLiveStateForResponse(store, { scopeId: rawScopeId }));
        const eris = state.characters.find(c => c.name === '에리스');
        assert.strictEqual(eris?.state?.['태도'], '결연함, 촛불을 들고 안내', `E value, got ${JSON.stringify(eris?.state)}`);
        assert.strictEqual(state.world.find(w => w.name === '종탑')?.state?.condition, '야간 시정 불량', `W value, got ${JSON.stringify(state.world)}`);
        assert.ok(state.narrative.recentEvents.includes('광장 만남: 자정 기한 공유'), `N value, got ${JSON.stringify(state.narrative.recentEvents)}`);
        assert.strictEqual(state.narrative.openThreads.find(t => t.key === '종탑 문 개방')?.text, '자정 전까지 종탑 문을 열어야 함', 'P value');
        // The same state reaches the model in the Live Context.
        const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑으로 가자' }], 'model');
        const live = String(out.find(m => String(m.content).startsWith('[LIBRA Live Context'))?.content || '');
        assert.ok(live.includes('태도=결연함, 촛불을 들고 안내') && live.includes('[World] 종탑: condition=야간 시정 불량'), live.slice(0, 600));
        assert.ok(!live.includes('태도=에리스.태도'), 'keys must not leak into state values');
    });

    await test('21. A background extension AI call does not suppress injection for concurrent user requests', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(WORLD);
        host.load(probeScript({ caps: ['llm:aux'] }), { quiet: true });
        await waitFor(() => linkedIds(host).length === 2, 5000, 'world core + probe linked');
        await L.Memory.syncNow();
        const probe = host.sandboxOf('libra_story_author_core').__probe;
        let release = null;
        host.llmGate = new Promise((resolve) => { release = resolve; });
        const pending = probe.sdk.llm.call('EXT_SLOW background analysis system', 'EXT_SLOW background analysis input');
        await waitFor(() => host.nativeFetchCalls.some(c => String(c.init?.body || '').includes('EXT_SLOW background analysis input')), 3000, 'extension AI call in flight');
        try {
            // A real chat request while the extension call is pending still gets memory and extension blocks.
            const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑으로 가자' }], 'model');
            const liveBlock = String(out.find(m => String(m.content).startsWith('[LIBRA Live Context'))?.content || '');
            assert.ok(liveBlock.includes('[World Core Live]'), 'extension contributions survive a concurrent extension AI call');
            assert.ok(L._internal.MemoryState.lastInjection.extensions.some(e => e.ext === 'libra.world.core'));
            // The extension's own request, if it is routed through RisuAI, is still left untouched.
            const own = [{ role: 'system', content: 'EXT_SLOW background analysis system' }, { role: 'user', content: 'EXT_SLOW background analysis input' }];
            const ownOut = await host.runBeforeRequest(own, 'model');
            assert.ok(!ownOut.some(m => String(m.content).startsWith('[LIBRA ')), 'no LIBRA injection into the extension\'s own AI call');
        } finally {
            release();
            host.llmGate = null;
        }
        const res = await pending;
        assert.strictEqual(String(res?.content || '').trim(), 'OK');
        const after = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '다시' }], 'model');
        assert.ok(after.some(m => String(m.content).includes('[World Core Live]')));
    });

    await test('22. RisuAI auxiliary model (ARAYA-style runLLMModel): modes, staticModel, allowPlugins, stream/think extraction, fail, timeout, self-call guard, memory sync & extension llm:aux', async () => {
        const host = createRisuHost();
        const L = await bootCore(host);
        await L.Config.update({ setup: { completed: true, step: 'done' } });
        host.install(WORLD);
        await waitFor(() => linkedIds(host).length === 1, 5000, 'world core linked');
        const wcSandbox = host.sandboxOf(WORLD.replace(/^extensions\/|\.js$/g, ''));

        // 1) One-click GUI switch and dynamic RisuAI mode controls
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'ai' });
        const root = gui._root();
        assert.ok(root.innerHTML.includes('RisuAI 보조 모델 바로 쓰기'), 'quick switch button shown when runLLMModel exists');
        await gui._act('use-risu-aux', { profile: 'primary', base: 'llm' });
        assert.ok(root.innerHTML.includes('RisuAI 요청 모드') && root.innerHTML.includes('staticModel') && root.innerHTML.includes('allowPlugins'));
        assert.ok(!root.innerHTML.includes('data-bind="llm.key"'), 'API key field hidden for risuai_aux');

        const bindSet = async (bind, value, type = 'text') => {
            const el = { getAttribute: (k) => (k === 'data-bind' ? bind : (k === 'data-rerender' ? '1' : null)), value, checked: Boolean(value), type, parentNode: root };
            await root.dispatch('change', { target: el });
        };
        await bindSet('llm.risuMode', 'custom');
        await tick(5);
        assert.ok(root.innerHTML.includes('사용자 지정 모드 이름'), 'custom mode input renders when risuMode is custom');
        await bindSet('llm.risuMode', 'translate');
        await bindSet('llm.risuStaticModel', 'gemini-flash');
        await bindSet('llm.allowPlugins', true, 'checkbox');
        await bindSet('llm.timeout', 45000, 'number');
        await gui._act('save', { section: 'ai' });
        gui.close();

        const pub = L.Config.get();
        assert.strictEqual(pub.llm.provider, 'risuai_aux');
        assert.strictEqual(pub.llm.risuMode, 'translate');
        assert.strictEqual(pub.llm.risuStaticModel, 'gemini-flash');
        assert.strictEqual(pub.llm.allowPlugins, true);
        assert.strictEqual(L.AI.getStatus().primary.ready, true);
        assert.strictEqual(L.AI.getStatus().primary.model, 'translate · gemini-flash');

        // 2) Connection test, L0 memory sync, and extension llm:aux with ZERO API key
        host.runLlmResponder = async (payload) => {
            const sys = String(payload?.messages?.[0]?.content || '');
            if (sys.includes('4-axis packet') || sys.includes('narrative memory archivist')) {
                return {
                    type: 'success',
                    result: '<think>내부 추론</think>\nS: 종탑 앞에서 촛불을 켰다.\nLOC: 종탑 광장 | TIME: 밤 | CAST: 에리스, 서지훈\nE: 에리스.상태 | 집중\nW: 종탑 | 어둠\nN: 점화 | 에리스가 촛불을 켬\nP: 종탑 문 | 자정 전 개방'
                };
            }
            return { type: 'success', result: '<think>reasoning</think>\nOK_TRANSLATE' };
        };
        const probe = await L.AI.test('primary');
        assert.strictEqual(probe.ok, true);
        assert.strictEqual(probe.content, 'OK_TRANSLATE');
        assert.strictEqual(host.runLlmCalls[0].mode, 'translate');
        assert.strictEqual(host.runLlmCalls[0].staticModel, 'gemini-flash');
        assert.strictEqual(host.runLlmCalls[0].allowPlugins, true);

        const syncRes = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(syncRes.ok, true, JSON.stringify(syncRes));
        assert.strictEqual(syncRes.summarizedL0, 1);

        const extRes = await L._internal.LinkBridge.request('libra_world_core', 'selfCheck', [], 5000);
        assert.strictEqual(extRes.ok, true);
        const wcApi = wcSandbox.LIBRA_WorldCoreAPI;
        assert.ok(wcApi);
        const extLlm = await L._internal.ExtensionKernel.handleLinkCall('libra_world_core', 'llm.call', ['EXT_SYS', 'EXT_USER']);
        assert.strictEqual(extLlm.content, 'OK_TRANSLATE');

        // 3) Custom mode resolution & omitted staticModel when blank
        await L.Config.update({ llm: { risuMode: 'custom', risuCustomMode: 'emotion', risuStaticModel: '', allowPlugins: false } });
        const customCall = await L.AI.call('SYS', 'USER_CUSTOM');
        assert.strictEqual(customCall.content, 'OK_TRANSLATE');
        const lastCall = host.runLlmCalls[host.runLlmCalls.length - 1];
        assert.strictEqual(lastCall.mode, 'emotion');
        assert.strictEqual(lastCall.allowPlugins, false);
        assert.strictEqual(Object.prototype.hasOwnProperty.call(lastCall, 'staticModel'), false, 'empty staticModel must not be attached');

        // 4) ReadableStream chunked UTF-8 draining + OpenAI/Gemini response shapes
        await L.Config.update({ llm: { risuMode: 'otherAx', risuCustomMode: '' } });
        host.runLlmResponder = async () => {
            const chunks = [Buffer.from('<think>생각중</think>\n', 'utf8'), Buffer.from('안녕', 'utf8'), Buffer.from(' 리브라', 'utf8')];
            return new ReadableStream({
                start(controller) {
                    chunks.forEach(c => controller.enqueue(new Uint8Array(c)));
                    controller.close();
                }
            });
        };
        assert.strictEqual((await L.AI.call('S', 'U_STREAM')).content, '안녕 리브라');

        host.runLlmResponder = async () => ({ choices: [{ message: { content: 'OPENAI_SHAPE' } }] });
        assert.strictEqual((await L.AI.call('S', 'U_OAI')).content, 'OPENAI_SHAPE');

        host.runLlmResponder = async () => ({ candidates: [{ content: { parts: [{ thought: true, text: 'skip' }, { text: 'GEMINI_SHAPE' }] } }] });
        assert.strictEqual((await L.AI.call('S', 'U_GEM')).content, 'GEMINI_SHAPE');

        // 5) Error propagation and timeout enforcement
        host.runLlmResponder = async () => ({ type: 'fail', result: 'quota exceeded' });
        await assert.rejects(() => L.AI.call('S', 'U_FAIL'), /quota exceeded/);

        host.runLlmResponder = () => new Promise((resolve) => setTimeout(() => resolve('LATE'), 300));
        await assert.rejects(() => L.AI.call('S', 'U_TIMEOUT', { timeoutMs: 30 }), /시간 초과|TIMEOUT/);

        // 6) Self-call guard blocks re-entrant beforeRequest while allowing concurrent user chat injection
        let releaseSlow = null;
        host.runLlmResponder = () => new Promise((resolve) => { releaseSlow = resolve; });
        const pendingAux = L.AI.call('RISU_SELF_SYS', 'RISU_SELF_INPUT');
        await waitFor(() => host.runLlmCalls.some(c => JSON.stringify(c.messages).includes('RISU_SELF_INPUT')), 2000, 'runLLMModel in-flight');
        try {
            const selfOut = await host.runBeforeRequest([{ role: 'system', content: 'RISU_SELF_SYS' }, { role: 'user', content: 'RISU_SELF_INPUT' }], 'model');
            assert.ok(!selfOut.some(m => String(m.content).startsWith('[LIBRA ')), 're-entrant runLLMModel request must pass through untouched');

            const userOut = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑?' }], 'model');
            assert.ok(userOut.some(m => String(m.content).includes('[World Core Live]')), 'concurrent user request still gets LIBRA injection');
        } finally {
            releaseSlow('DONE');
        }
        assert.strictEqual((await pendingAux).content, 'DONE');
    });

    await test('23. Long-term memory viewer (ARAYA-style): turns, episodes, search, filter, expand, inline edit/lock, favorite, mute, reanalyze, resummarize & delete inherited', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message.push(
            { role: 'user', chatId: 'msg-u-2', data: '종탑 계단을 올라가자 녹슨 톱니바퀴가 보인다.' },
            { role: 'char', chatId: 'msg-a-2', data: '서지훈이 톱니바퀴를 점검하며 열쇠 홈을 찾았다.' },
            { role: 'user', chatId: 'msg-u-3', data: '자정이 다 되어가는데 시계추 소리가 커진다.' },
            { role: 'char', chatId: 'msg-a-3', data: '에리스가 열쇠를 꽂자 육중한 종소리가 울려 퍼졌다.' }
        );
        const L = await bootCore(host);
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        const syncRes = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 1 });
        assert.strictEqual(syncRes.ok, true);
        assert.strictEqual(syncRes.summarizedL0, 3);
        assert.strictEqual(syncRes.consolidatedEps, 1);

        // Populate scoresById via beforeRequest
        await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑 열쇠는?' }], 'model');

        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'memory' });
        const root = gui._root();
        await waitFor(() => root.innerHTML.includes('기억 뷰어') && root.innerHTML.includes('T3'), 3000, 'memory viewer loaded');

        assert.ok(root.innerHTML.includes('T1') && root.innerHTML.includes('T2') && root.innerHTML.includes('T3'));
        assert.ok(root.innerHTML.includes('턴 (3)') && root.innerHTML.includes('에피소드 (1)') && root.innerHTML.includes('미기억 (0)'));
        assert.ok(root.innerHTML.includes('주입 '), 'recall injection badge shown for selected turns');

        // Scrollable viewer shell, CSS constraints, top/bottom jump controls, and scroll event handling
        assert.ok(
            root.innerHTML.includes('lb-mv-box') &&
            root.innerHTML.includes('lb-mv-scroll') &&
            root.innerHTML.includes('data-mem-scroll="1"') &&
            root.innerHTML.includes('data-mem-count="1"') &&
            root.innerHTML.includes('mem-scroll-top') &&
            root.innerHTML.includes('mem-scroll-bottom') &&
            root.innerHTML.includes('표시 3 / 전체 3'),
            'memory viewer renders dedicated scroll container and count footer'
        );
        const coreStyle = host.plugins.get(CORE_NAME).doc.getElementById('libra-root-style')?.textContent || '';
        assert.ok(coreStyle.includes('.lb-main{') && coreStyle.includes('min-height:0'), 'Hub main container constrains height for scrolling');
        assert.ok(coreStyle.includes('.lb-mv-scroll{') && coreStyle.includes('overflow-y:auto'), 'Memory viewer scroll pane enables vertical scrolling');
        await gui._act('mem-scroll-bottom');
        await gui._act('mem-scroll-top');
        const mockScroller = { getAttribute: (k) => (k === 'data-mem-scroll' ? '1' : null), scrollTop: 420, clientHeight: 400, scrollHeight: 820 };
        await root.dispatch('scroll', { target: mockScroller });

        const vData = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        const t1 = vData.records.find(r => r.turnIdx === 1);
        const ep1 = vData.episodes[0];
        assert.ok(t1 && ep1);

        // Expand T1 & inspect 4-axis grid and raw transcript
        await gui._act('mem-toggle', { id: t1.id });
        assert.ok(root.innerHTML.includes('인물') && root.innerHTML.includes('세계') && root.innerHTML.includes('원문 보기'));

        // Search filter
        const dispatchSearch = async (value) => {
            const el = { getAttribute: (k) => (k === 'data-mem-search' ? '1' : null), value, type: 'text', parentNode: root };
            await root.dispatch('input', { target: el });
            await tick(5);
        };
        await dispatchSearch('에리스');
        assert.ok(root.innerHTML.includes('T1'));
        await dispatchSearch('존재하지않는검색어XYZ');
        assert.ok(root.innerHTML.includes('일치하는 기억이 없습니다'));
        await dispatchSearch('');
        assert.ok(root.innerHTML.includes('T3'));

        // Inline edit & lock
        await gui._act('mem-edit', { id: t1.id, ep: '0' });
        assert.ok(root.innerHTML.includes('저장 · 잠금'));
        const editInputEl = {
            getAttribute: (k) => (k === 'data-mem-edit-input' ? '1' : null),
            value: 'S: 수정된 T1 요약\nLOC: 수정 광장 | CAST: 에리스\nE: 에리스.상태 | 경계함',
            type: 'textarea',
            parentNode: root
        };
        await root.dispatch('input', { target: editInputEl });
        await gui._act('mem-save-pkt', { id: t1.id, ep: '0' });
        assert.ok(root.innerHTML.includes('수정된 T1 요약') && root.innerHTML.includes('잠금'));

        // Toggle lock off, reanalyze, favorite + favOnly filter, mute/unmute
        await gui._act('mem-lock', { id: t1.id, ep: '0' });
        let afterUnlock = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        assert.strictEqual(afterUnlock.records.find(r => r.id === t1.id).locked, false);

        await gui._act('mem-reanalyze', { id: t1.id });
        let afterReanalyze = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        assert.ok(afterReanalyze.records.find(r => r.id === t1.id).packet.s.includes('에리스'));

        await gui._act('mem-fav', { id: t1.id, ep: '0' });
        await gui._act('mem-fav-only');
        assert.ok(root.innerHTML.includes('T1') && !root.innerHTML.includes('>T2<'));
        await gui._act('mem-fav-only');

        await gui._act('mem-mute', { id: t1.id, ep: '0' });
        assert.ok(root.innerHTML.includes('제외됨') && root.innerHTML.includes('다시 기억하기'));
        await gui._act('mem-mute', { id: t1.id, ep: '0' });
        assert.ok(!root.innerHTML.includes('제외됨'));

        // Episodes tab: expand, inline edit & lock, unlock, resummarize
        await gui._act('mem-filter', { val: 'episodes' });
        assert.ok(root.innerHTML.includes('EP1'));
        await gui._act('mem-toggle', { id: ep1.id });
        await gui._act('mem-edit', { id: ep1.id, ep: '1' });
        await root.dispatch('input', { target: { ...editInputEl, value: 'S: 수정된 에피소드 1\nLOC: 종탑\nN: 사건 | 수정됨' } });
        await gui._act('mem-save-pkt', { id: ep1.id, ep: '1' });
        assert.ok(root.innerHTML.includes('수정된 에피소드 1'));
        await gui._act('mem-lock', { id: ep1.id, ep: '1' });
        await gui._act('mem-resum', { id: ep1.id });
        const afterResum = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        assert.ok(afterResum.episodes[0].packet.s.includes('종탑 광장'));

        // Missing turns tab
        host.mockChar.chats[0].message.push(
            { role: 'user', chatId: 'msg-u-4', data: '4번째 유저 메시지' },
            { role: 'char', chatId: 'msg-a-4', data: '4번째 응답 메시지' }
        );
        await gui._act('mem-refresh');
        await gui._act('mem-filter', { val: 'missing' });
        assert.ok(root.innerHTML.includes('T4') && root.innerHTML.includes('미기억'));

        // Inherited record deletion via importBackup + deleteItem
        const backup = plain(await L.Memory.exportBackup({}));
        backup.records = [{
            id: 'inh_test_1',
            turnIdx: 0,
            origin: 'inherited',
            cleanU: '이어받은 질문',
            cleanA: '이어받은 답',
            packet: { source: 'llm', s: '이어받은 기억 요약', loc: '성문', time: '', cal: '', cast: [], resolved: [], axes: { E: [], W: [], N: [], P: [] } }
        }];
        backup.episodes = [];
        await L.Memory.importBackup(backup, 'migrate', {});
        const withInh = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        assert.ok(withInh.records.some(r => r.id === 'inh_test_1'));
        await L.Memory.deleteItem(withInh.chatKey, 'inh_test_1', false, withInh.label);
        const afterDel = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        assert.ok(!afterDel.records.some(r => r.id === 'inh_test_1'));
        gui.close();
    });

    await test('24. Entity Core: character app, user edits (pins, timeline, relation gauges) reach the prompt and survive rebuild', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        host.mockChar.chats[0].message.push(
            { role: 'user', chatId: 'msg-u-2', data: '종탑 계단을 올라가자 녹슨 톱니바퀴가 보인다.' },
            { role: 'char', chatId: 'msg-a-2', data: '서지훈이 톱니바퀴를 점검하며 열쇠 홈을 찾았다.' }
        );
        const sync = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(sync.ok, true, JSON.stringify(sync));
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        await api.whenIdle(5000);
        const S = 'chat-main-01';
        const live = async () => {
            const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑으로 가자' }], 'model');
            return {
                stat: String(out.find(m => String(m.content).startsWith('[LIBRA Static Context'))?.content || ''),
                live: String(out.find(m => String(m.content).startsWith('[LIBRA Live Context'))?.content || '')
            };
        };

        // API edits: a pinned identity field, a state fix that follows the story, a hand-set relation gauge.
        const ed = plain(await api.editEntity(S, '에리스', { coreMind: '종탑을 반드시 연다', mood: '초조함', custom: { 무기: '은 단검' } }));
        assert.strictEqual(ed.ok, true, JSON.stringify(ed));
        let st = plain(await api.getState(S));
        assert.strictEqual(st.entities['에리스'].profile.coreMind, '종탑을 반드시 연다');
        assert.strictEqual(st.entities['에리스'].mood, '초조함');
        assert.deepStrictEqual(st.entities['에리스'].custom, { 무기: '은 단검' });
        assert.notStrictEqual(plain(await api.getRawState(S)).entities['에리스'].profile?.coreMind, '종탑을 반드시 연다', 'pins are an overlay, not written into the tracked state');
        const rel = plain(await api.setRelation(S, '에리스', '서지훈', { score: -80, trust: 15 }));
        assert.strictEqual(rel.ok, true);
        assert.strictEqual(rel.gauge.score, -80);
        assert.strictEqual(rel.gauge.label, '증오');
        assert.strictEqual(rel.gauge.trust, 15);
        let blocks = await live();
        assert.ok(blocks.stat.includes('Core Mind: 종탑을 반드시 연다') && blocks.stat.includes('무기=은 단검'), blocks.stat.slice(0, 800));
        assert.ok(blocks.live.includes('mood=초조함') && blocks.live.includes('에리스 -> 서지훈: 증오 (-80)'), blocks.live.slice(0, 900));

        // A hand-made character; hiding takes a character out of the list and the prompt.
        const add = plain(await api.addEntity(S, { name: '카일', mood: '경계', coreMind: '복수를 꿈꾼다' }));
        assert.strictEqual(add.ok, true, JSON.stringify(add));
        assert.strictEqual(plain(await api.addEntity(S, { name: '카일' })).reason, 'exists');
        await api.hideEntity(S, '서지훈', true);
        st = plain(await api.getState(S));
        assert.ok(st.entities['카일']?.manual && st.entities['카일'].profile.coreMind === '복수를 꿈꾼다' && st.entities['카일'].mood === '경계');
        assert.ok(!st.entities['서지훈'], 'hidden character leaves the effective state');
        await api.hideEntity(S, '서지훈', false);

        // Rebuild re-reads the turns and replays the edits at their turn.
        const rb = plain(await api.rebuild(S));
        assert.ok(rb.replayedEdits >= 2, JSON.stringify(rb));
        st = plain(await api.getState(S));
        assert.strictEqual(st.entities['에리스'].mood, '초조함', 'state edit survives rebuild');
        assert.strictEqual(st.entities['에리스'].profile.coreMind, '종탑을 반드시 연다');
        assert.ok(st.entities['카일'] && st.entities['서지훈']);
        assert.strictEqual(plain(await api.getRelation(S, '에리스', '서지훈')).score, -80);

        // The app: per-character page; gauges are dragged (change) and forms post their f_ fields (click).
        const res = await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, tab: 'relations', entity: '에리스' });
        assert.strictEqual(res.ok, true, JSON.stringify(res));
        const overlay = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const html = () => overlay.innerHTML;
        assert.ok(html().includes('class="ec-side"') && html().includes('＋ 추가') && html().includes('⚙ 설정'), 'list on the left, add button, settings in the top bar');
        assert.ok(html().includes('에리스 → 서지훈') && html().includes('data-ext-gauge-label>증오<'), 'relation gauge with its label');
        const fake = (attr, action, data = {}, fields = null) => {
            const form = fields ? { querySelectorAll: () => Object.entries(fields).map(([name, value]) => ({ type: typeof value === 'boolean' ? 'checkbox' : 'text', value, checked: value === true, getAttribute: k => (k === 'name' ? name : null) })) } : null;
            const node = { dataset: { ...data }, getAttribute: k => (k === attr ? action : null), closest: sel => (sel === '[data-ext-form]' ? form : null) };
            return { type: 'button', value: '', closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        const click = (action, data, fields) => overlay.dispatch('click', { target: fake('data-ext-action', action, data, fields) });
        const drag = async (action, data, value) => { const t = fake('data-ext-change', action, data); t.type = 'range'; t.value = String(value); await overlay.dispatch('change', { target: t }); };

        await drag('ec-rel-set', { from: '에리스', to: '서지훈', metric: 'score' }, 55);
        assert.strictEqual(plain(await api.getRelation(S, '에리스', '서지훈')).label, '친밀');
        assert.ok(html().includes('data-ext-gauge-label>친밀<'));
        await drag('ec-rel-set', { from: '@persona', to: '에리스', metric: 'score' }, 90);
        const pr = plain(await api.getRelation(S, '@persona', '에리스'));
        assert.strictEqual(pr.label, '애정');
        assert.strictEqual(pr.source, 'relsim', 'the protagonist relation is the relsim pair');

        await click('ec-section', { section: 'gauges' });
        assert.ok(html().includes('수면 깊이') && html().includes('ec-gauge-set'));
        await drag('ec-gauge-set', { kind: 'sleep', key: '에리스', field: 'depth' }, 130);
        assert.strictEqual(plain(await api.getState(S)).reader.gauges.sleep['에리스']?.tier, '깊은 수면');

        await click('ec-section', { section: 'profile' });
        await click('ec-edit', { target: 'profile:에리스' });
        assert.ok(html().includes('data-ext-form="profile"') && html().includes('name="f_coreMind"'));
        await click('ec-save-profile', { key: '에리스' }, { f_location: '종탑 계단', f_mood: '초조함', f_health: '', f_goals: '열쇠를 돌린다', f_coreMind: '종탑을 반드시 연다', f_fk_0: '무기', f_fv_0: '', f_fo_0: '무기' });
        st = plain(await api.getState(S));
        assert.strictEqual(st.entities['에리스'].location, '종탑 계단');
        assert.deepStrictEqual(st.entities['에리스'].goals.map(g => g.text), ['열쇠를 돌린다']);
        assert.ok(!st.entities['에리스'].custom?.무기, 'emptying a field value removes it');
        await click('ec-reset-field', { key: '에리스', field: 'coreMind' });
        assert.strictEqual(plain(await api.getState(S)).entities['에리스'].profile?.coreMind, plain(await api.getRawState(S)).entities['에리스'].profile?.coreMind, 'reset returns to the tracked value');

        await click('ec-view', { view: 'add' });
        assert.ok(html().includes('data-ext-form="add"'));
        await click('ec-add-entity', {}, { f_name: '리나', f_mood: '침착함', f_coreMind: '진실을 기록한다', f_goals: '', f_locks: '', f_rel_persona: '45', f_stage: 'aware', f_body_notes: '왼손잡이', f_boundaries: '' });
        st = plain(await api.getState(S));
        assert.ok(st.entities['리나']?.manual && st.entities['리나'].profile.coreMind === '진실을 기록한다');
        assert.strictEqual(plain(await api.getRelation(S, '@persona', '리나')).stage, 'aware');
        assert.ok(plain(await api.getCards(S)).bodyCards.some(c => c.name === '리나' && c.baselineNotes === '왼손잡이'));
        assert.ok(html().includes('ec-hero-name">리나<'), 'the new character is selected');

        await click('ec-section', { section: 'cards' });
        assert.ok(html().includes('왼손잡이') && html().includes('＋ 유대 카드'));
        await click('ec-card-new', { cat: 'bondCards', key: '리나' });
        assert.ok(html().includes('data-ext-form="card"'));

        await click('ec-view', { view: 'settings' });
        assert.ok(html().includes('주입 미리보기') && html().includes('data-ext-change="ec-setting"') && !html().includes('class="ec-side"'));
        await drag('ec-setting', { key: 'aiAnalysis' }, 'true');
        await waitFor(() => kernelOf(host).getSettings('libra.entity.core').aiAnalysis === true, 3000, 'setting saved through the core');
        const sc = plain(await api.selfCheck());
        assert.strictEqual(sc.checks.edits, true, JSON.stringify(sc.checks));

        // Live AI panel: an analysis is listed by name while it runs and after it finishes.
        assert.ok(!html().includes('class="ext-live-row'), 'no panel rows before any AI call');
        let release = null;
        host.llmGate = new Promise((resolve) => { release = resolve; });
        host.llmGateMatch = /Characters to profile/;
        const pending = api.analyze(S);
        try {
            await waitFor(() => host.nativeFetchCalls.some(c => String(c.init?.body || '').includes('Characters to profile')), 3000, 'profile analysis in flight');
            await click('ec-section', { section: 'profile' });
            assert.ok(html().includes('ext-live-row is-run') && html().includes('인물 프로필 분석') && html().includes('진행 중 1건'), 'running analysis is named in the panel');
        } finally {
            release();
            host.llmGate = null;
            host.llmGateMatch = null;
        }
        await pending;
        await click('ec-view', { view: 'main' });
        assert.ok(html().includes('ext-live-row is-ok') && html().includes('인물 프로필 분석'), 'finished analysis stays listed');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('25. Source tag filter principle: adding/editing/removing ignore tags preserves existing L0/vector/episode; real edits & rerolls still detected', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'tag-u-1', data: '에리스가 종탑 계단을 오른다.' },
            { role: 'char', chatId: 'tag-a-1', data: '에리스는 촛불을 들었다.<lb-xnai id="s1">{{inlay::scene-1}}</lb-xnai>\n<status>HP: 100</status>\n<status-extra>유지됨</status-extra>\n<status>미닫힘' },
            { role: 'user', chatId: 'tag-u-2', data: '카엘이 문을 잠근다.' },
            { role: 'char', chatId: 'tag-a-2', data: '카엘이 철문을 닫았다.' }
        ];
        const L = await bootCore(host);
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        const initSync = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(initSync.ok, true);
        assert.strictEqual(initSync.summarizedL0, 2);
        assert.strictEqual(initSync.consolidatedEps, 1);

        let v1 = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        const origT1 = v1.records.find(r => r.turnIdx === 1);
        const origEp1 = v1.episodes[0];
        assert.ok(origT1 && origEp1);
        assert.ok(!origT1.cleanA.includes('<lb-xnai'), 'default lb-xnai illustration block stripped');
        assert.ok(origT1.cleanA.includes('<status>HP: 100</status>'), 'unregistered tag kept initially');
        assert.ok(origT1.cleanA.includes('<status-extra>유지됨</status-extra>') && origT1.cleanA.includes('<status>미닫힘'));

        // 1) Adding a custom ignore tag ('status') must NOT invalidate or re-summarize existing records/vectors/episodes.
        await L.SourceFilter.setTags(['lb-xnai', 'status']);
        const afterAddTag = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterAddTag.summarizedL0, 0, 'adding ignore tag triggers zero re-analysis');
        let v2 = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        const keptT1 = v2.records.find(r => r.turnIdx === 1);
        assert.strictEqual(keptT1.id, origT1.id, 'existing record ID preserved');
        assert.strictEqual(keptT1.packet.s, origT1.packet.s, 'existing L0 summary preserved');
        assert.ok(!keptT1.cleanA.includes('<status>HP: 100</status>'), 'new ignore tag is stripped on projection');
        assert.ok(keptT1.cleanA.includes('<status-extra>유지됨</status-extra>'), 'prefix-similar tag name not stripped');
        assert.ok(keptT1.cleanA.includes('<status>미닫힘'), 'unclosed tag preserved');
        assert.strictEqual(v2.episodes[0].id, origEp1.id, 'episode preserved');

        // 2) Mutating ONLY ignored blocks in raw text (same native chatId) -> still same turn, 0 re-analysis.
        host.mockChar.chats[0].message[1].data = '에리스는 촛불을 들었다.<lb-xnai id="s1">{{inlay::scene-2}}</lb-xnai>\n<status>HP: 80</status>\n<status-extra>유지됨</status-extra>\n<status>미닫힘<img cmd="bg"/>';
        const afterIgnoredEdit = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterIgnoredEdit.summarizedL0, 0, 'editing only ignored blocks triggers zero re-analysis');
        assert.strictEqual(plain(await L.Memory.getViewerData({ fresh: false, syncLive: false })).records.find(r => r.turnIdx === 1).id, origT1.id);

        // 3) Removing the custom ignore tag -> rawHash match keeps existing record without re-analysis.
        host.mockChar.chats[0].message[1].data = '에리스는 촛불을 들었다.<lb-xnai id="s1">{{inlay::scene-1}}</lb-xnai>\n<status>HP: 100</status>\n<status-extra>유지됨</status-extra>\n<status>미닫힘';
        await L.SourceFilter.setTags(['lb-xnai']);
        const afterRestoreTag = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterRestoreTag.summarizedL0, 0);
        await L.SourceFilter.setTags(['lb-xnai', 'status']);

        // 4) Real visible edit with SAME chatId (cached reroll) -> MUST detect change and re-analyze.
        host.mockChar.chats[0].message[1].data = '에리스는 은빛 단검을 꺼내 들었다.<status>HP: 80</status>';
        const afterRealEdit = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterRealEdit.summarizedL0, 1, 'real body edit triggers re-analysis even with same chatId');

        // 5) New chatId reroll -> MUST detect change and create new record.
        host.mockChar.chats[0].message[1] = { role: 'char', chatId: 'tag-a-1-reroll', data: '에리스는 등불을 밝혔다.<status>HP: 80</status>' };
        const afterNewId = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterNewId.summarizedL0, 1, 'new chatId reroll detected');
    });

    await test('26. OOC auto-silence & @기억 read-only OOC answer mode (core foundation)', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'rp-u-1', data: '에리스가 종탑 계단 밑에서 황금 열쇠를 주웠다.' },
            { role: 'char', chatId: 'rp-a-1', data: '황금 열쇠는 비밀 서고 문을 여는 열쇠였다.' }
        ];
        const L = await bootCore(host);
        host.install(WORLD);
        await waitFor(() => linkedIds(host).includes('libra.world.core'), 5000, 'world core linked');
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        const initSync = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(initSync.summarizedL0, 1);

        // 1) Active OOC marker silences both core recall & extension prompt contributions + afterRequest sync.
        const silentOut = await host.runBeforeRequest([
            { role: 'system', content: 'S\n[LIBRARIAN_OOC_MODE:ACTIVE]' },
            { role: 'user', content: '지금까지 전개 어때?' }
        ], 'model');
        assert.ok(!silentOut.some(m => String(m.content).startsWith('[LIBRA ')), 'silent OOC injects nothing');
        assert.strictEqual(L._internal.MemoryState.lastInjection.skipReason, 'ooc_mode_silent');
        assert.strictEqual(L._internal.MemoryState.lastInjection.extensions.length, 0);
        const afterRet = await L._internal.RequestPipeline.afterRequest('<ooc>좋아요</ooc>', 'model');
        assert.strictEqual(afterRet, '<ooc>좋아요</ooc>');

        // 2) Manual OOC mode toggle & inline (OOC: ...) also silence automatically.
        await L.OOC.setMode(true);
        const manualOut = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '잠깐 쉬자' }], 'model');
        assert.ok(!manualOut.some(m => String(m.content).startsWith('[LIBRA ')));
        assert.strictEqual(L._internal.MemoryState.lastInjection.oocMode, 'silent');
        await L.OOC.setMode(false);

        const inlineOut = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '(OOC: 캐릭터 톤만 조금 부드럽게)' }], 'model');
        assert.strictEqual(L._internal.MemoryState.lastInjection.skipReason, 'ooc_mode_silent');
        assert.ok(!inlineOut.some(m => String(m.content).startsWith('[LIBRA ')));

        // 3) @기억 during OOC triggers read-only OOC Answer Mode with memory evidence & zero persistence pollution.
        const queryOut = await host.runBeforeRequest([
            { role: 'system', content: 'S\n[LIBRARIAN_OOC_MODE:ACTIVE]' },
            { role: 'user', content: '@기억 종탑 열쇠가 어디 있었지?' }
        ], 'model');
        const qMsg = queryOut.find(m => String(m.content).includes('[LIBRA OOC Memory Query | role="readonly"]'));
        assert.ok(qMsg, '@기억 injects readonly OOC query block');
        assert.ok(qMsg.content.includes('OOC Answer Mode:') && qMsg.content.includes('Question: 종탑 열쇠가 어디 있었지?'));
        assert.ok(qMsg.content.includes('황금 열쇠') || qMsg.content.includes('종탑'), 'retrieved memory evidence included');
        assert.strictEqual(L._internal.MemoryState.lastInjection.oocMode, 'query');
        assert.strictEqual(L._internal.MemoryState.lastInjection.readOnly, true);

        // Append OOC Q&A turn to chat and verify syncNow excludes OOC turns from long-term memory.
        host.mockChar.chats[0].message.push(
            { role: 'user', chatId: 'ooc-u-2', data: '@기억 종탑 열쇠가 어디 있었지?' },
            { role: 'char', chatId: 'ooc-a-2', data: '<ooc>에리스가 종탑 계단 밑에서 주웠습니다.</ooc>' }
        );
        const afterOocSync = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(afterOocSync.summarizedL0, 0, 'OOC Q&A turn is excluded from long-term memory');
        assert.strictEqual((await L.Memory.getStatus()).totalTurns, 1, 'totalTurns remains 1');

        // 4) Memory Settings GUI renders sourceIgnoreTags and OOC controls cleanly.
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'memory', memSettings: true });
        const root = gui._root();
        assert.ok(root.innerHTML.includes('원문 태그 필터 · OOC') && root.innerHTML.includes('data-bind="memory.sourceIgnoreTags"'));
        assert.ok(root.innerHTML.includes('data-bind="memory.oocAutoSilence"') && root.innerHTML.includes('data-bind="memory.oocMode"'));
        gui.close();
    });

    await test('27. Story Author: plans and directions follow the story language; board marks survive rebuild', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(STORY);
        await waitFor(() => linkedIds(host).includes('libra.story.author'), 6000, 'story author linked');
        const sync = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(sync.ok, true, JSON.stringify(sync));
        const api = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        await api.whenIdle(20000);
        const S = 'chat-main-01';
        // The AI prompts name the story language (Korean here), for the author and the director.
        const bodies = host.nativeFetchCalls.map(c => String(c.init?.body || ''));
        const authorCall = bodies.find(b => b.includes('LIBRA Story Author'));
        const directorCall = bodies.find(b => b.includes('LIBRA Director'));
        assert.ok(authorCall && authorCall.includes('Korean (한국어)'), 'author prompt names the story language');
        assert.ok(directorCall && directorCall.includes('Korean (한국어)') && directorCall.includes('never translate into English'), 'director prompt names the story language');
        let st = plain(await api.getState(S));
        assert.strictEqual(st.meta.lang, 'ko');
        // Without AI the fallback direction is written in Korean too.
        await kernelOf(host).updateSettings('libra.story.author', { useAI: false });
        const re = plain(await api.replan(S));
        assert.strictEqual(re.directiveSource, 'heuristic');
        st = plain(await api.getState(S));
        assert.ok(/[가-힣]/.test(st.director.sceneMandate) && st.director.requiredOutcomes.every(x => /[가-힣]/.test(x)), JSON.stringify(st.director.requiredOutcomes));
        assert.ok(!/Execute Story Author plan|must take a decisive action/.test(JSON.stringify(st.director)), 'no English fallback text in a Korean story');

        // Board: one page with the author, the director, conflicts (with their causes) and hooks; settings in the top bar.
        const res = await kernelOf(host).openUiApp('libra.story.author', { scopeId: S });
        assert.strictEqual(res.ok, true, JSON.stringify(res));
        const overlay = host.plugins.get('libra_story_author_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const html = () => overlay.innerHTML;
        for (const text of ['✍️ 작가', '🎬 감독', '⚔️ 갈등', '🎯 떡밥', '다음 비트', '반드시', '⚙ 설정']) assert.ok(html().includes(text), `board shows ${text}`);
        assert.ok(!html().includes('인과 원장') && !html().includes('class="ext-app-tabs"'), 'no separate causality ledger tab');
        const conflict = st.ledger.conflictTraces.find(c => c.status !== 'resolved');
        assert.ok(conflict, 'a conflict to mark');
        const fake = (action, data) => {
            const node = { dataset: { ...data }, getAttribute: k => (k === 'data-ext-action' ? action : null), closest: () => null };
            return { type: 'button', closest: sel => (sel === '[data-ext-action]' ? node : null) };
        };
        const click = (action, data) => overlay.dispatch('click', { target: fake(action, data) });
        const key = html().match(/data-ext-action="sa-mark" data-key="(c:[^"]+)" data-status="resolved" data-label="([^"]+)"/);
        assert.ok(key, 'conflicts carry a resolve button');
        await click('sa-mark', { key: key[1], status: 'resolved', label: key[2] });
        st = plain(await api.getState(S));
        assert.ok(st.ledger.conflictTraces.some(c => c.status === 'resolved') && html().includes('해결 · 휴면'), 'marked conflict is resolved');
        // A conflict read from the turn packets is derived again on rebuild; its mark is applied again.
        const fromTurns = st.ledger.conflictTraces.find(c => c.source === 'packet' && c.status !== 'resolved');
        assert.ok(fromTurns, 'a packet conflict to mark');
        assert.strictEqual(plain(await api.mark(S, 'conflict', fromTurns.label, 'resolved')).ok, true);
        await api.rebuild(S);
        st = plain(await api.getState(S));
        assert.ok(Object.keys(st.marks).includes(key[1]), 'mark is kept');
        assert.strictEqual(st.ledger.conflictTraces.find(c => c.label === fromTurns.label)?.status, 'resolved', 'mark is re-applied after rebuild');
        await click('sa-view', { view: 'settings' });
        assert.ok(html().includes('주입 미리보기') && html().includes('직접 표시한 항목') && html().includes('Korean (한국어)'));
        await click('sa-unmark', { key: key[1] });
        assert.ok(!Object.keys(plain(await api.getState(S)).marks).includes(key[1]), 'mark cleared from settings');
        const sc = plain(await api.selfCheck());
        assert.strictEqual(sc.checks.language, true, JSON.stringify(sc.checks));
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('28. World Core: status window, region cards, one-screen world dashboard; settings hold the prompt preview', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(WORLD);
        await waitFor(() => linkedIds(host).includes('libra.world.core'), 6000, 'world core linked');
        await kernelOf(host).updateSettings('libra.world.core', { aiAnalysis: true, aiInterval: 1 });
        host.mockChar.chats[0].message.push(
            { role: 'user', chatId: 'msg-u-2', data: '종탑 계단을 올라가자 녹슨 톱니바퀴가 보인다.' },
            { role: 'char', chatId: 'msg-a-2', data: '서지훈이 톱니바퀴를 점검하며 열쇠 홈을 찾았다.' }
        );
        const sync = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(sync.ok, true, JSON.stringify(sync));
        const api = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        await api.whenIdle(20000);
        const S = 'chat-main-01';
        assert.strictEqual(plain(await api.getState(S)).codex?.source, 'ai', 'codex from the AI pass');

        const res = await kernelOf(host).openUiApp('libra.world.core', { scopeId: S, tab: 'map' });
        assert.strictEqual(res.ok, true, JSON.stringify(res));
        const overlay = host.plugins.get('libra_world_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const html = () => overlay.innerHTML;
        const fake = (attr, action, data = {}) => {
            const node = { dataset: { ...data }, getAttribute: k => (k === attr ? action : null), closest: () => null };
            return { type: 'button', value: '', closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        const click = (action, data) => overlay.dispatch('click', { target: fake('data-ext-action', action, data) });
        const tab = id => overlay.dispatch('click', { target: fake('data-ext-tab', id) });
        const change = async (action, data, value) => { const t = fake('data-ext-change', action, data); t.value = value; await overlay.dispatch('change', { target: t }); };

        // 현황 · 지역: the scene as a status window, places as cards; no timeline list, no prompt preview.
        for (const text of ['🧭 현황 · 지역', '📜 세계 질서', '⚙ 설정', '📍 지금 있는 곳', '👥 함께 있는 인물', '⏳ 가장 급한 기한', 'class="wc-region is-now"', '종탑 앞 광장, 밤에는 시정이 나쁘다', '🧭 세계 초점', '🔮 전망']) {
            assert.ok(html().includes(text), `status/regions show ${text}`);
        }
        assert.ok(!html().includes('🕰 타임라인') && !html().includes('📎 주입 미리보기') && !html().includes('제어 · 진단'), 'timeline list and preview are gone from the main view');
        assert.ok(html().includes('세계 코덱스 정리'), 'the live AI panel names the codex pass');

        // 세계 질서: genre strip, three tiles side by side, faction/institution cards.
        await tab('rules');
        for (const text of ['🎭 장르 · 톤', 'mystery, low fantasy', 'class="wc-dash"', '⏳ 기한 압력', '종탑 문 개방', '📜 세계 규칙', '종탑 광장은 야간 출입이 제한된다', '🌫 환경 상태', '야간 시정 불량', '🏛 세력 · 기관', '종지기 조합', '>기관<']) {
            assert.ok(html().includes(text), `world dashboard shows ${text}`);
        }
        assert.ok(!html().includes('📎 주입 미리보기'), 'no prompt preview on the dashboard');

        // 설정: actions, manifest settings and the prompt preview.
        await click('wc-view', { view: 'settings' });
        assert.ok(!html().includes('class="ext-app-tabs"') && html().includes('📎 주입 미리보기') && html().includes('[World Core Codex]') && html().includes('[World Core Live]'), 'settings view holds the preview');
        assert.ok(html().includes('data-ext-change="wc-setting"') && html().includes('세계 압력 주입 강도'));
        await change('wc-setting', { key: 'promptMode' }, 'heavy');
        await waitFor(() => kernelOf(host).getSettings('libra.world.core').promptMode === 'heavy', 3000, 'setting saved through the core');
        assert.ok(html().includes('주입 강하게'), 'header badge follows the setting');
        await click('wc-confirm', { target: 'clear' });
        assert.ok(html().includes('정말 초기화'));
        await click('wc-cancel', {});
        assert.ok(!html().includes('정말 초기화') && Object.keys(plain(await api.getState(S)).regions).length > 0, 'cancel keeps the world');
        await click('self-check', {});
        assert.ok(html().includes('✅ 정상'), 'self check result is shown');
        await click('wc-view', { view: 'main' });
        assert.ok(html().includes('class="ext-app-tabs"') && html().includes('📍 지금 있는 곳'), 'back to the world');

        // Live AI panel while the codex pass runs.
        let release = null;
        host.llmGate = new Promise((resolve) => { release = resolve; });
        host.llmGateMatch = /You are LIBRA World Core/;
        const codexCalls = () => host.nativeFetchCalls.filter(c => String(c.init?.body || '').includes('You are LIBRA World Core')).length;
        const callsBefore = codexCalls();
        const pending = api.analyze(S);
        try {
            await waitFor(() => codexCalls() > callsBefore, 3000, 'codex pass in flight');
            await tab('map');
            assert.ok(html().includes('ext-live-row is-run') && html().includes('세계 코덱스 정리'), 'running codex pass is named in the panel');
        } finally {
            release();
            host.llmGate = null;
            host.llmGateMatch = null;
        }
        await pending;
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('29. Leave r2 compatibility: default statusdata filter, secret markup sanitization, and ARAYA-aligned memory rules & active cast', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'leave-u-1', data: '에리스와 종탑 창가를 살핀다.' },
            {
                role: 'char',
                chatId: 'leave-a-1',
                data: '에리스가 창밖을 바라보았다.\n[[비밀 유저만 암]]몰래 숨긴 암호[[/비밀]]\n[[secret]]hidden note[[/secret]]\n[[공개 단서]][[reveal clue]]\n<statusdata>현장: 종탑 / 국면: 긴장</statusdata>'
            }
        ];
        const L = await bootCore(host);
        assert.ok(L.SourceFilter.getTags().includes('lb-xnai') && L.SourceFilter.getTags().includes('statusdata'), 'default sourceIgnoreTags includes lb-xnai and statusdata');

        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        const sync1 = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(sync1.summarizedL0, 1);

        const view1 = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        const t1 = view1.records.find(r => r.turnIdx === 1);
        assert.ok(t1 && t1.cleanA.includes('에리스가 창밖을 바라보았다.'), 'visible prose preserved');
        for (const leaked of ['statusdata', '국면: 긴장', '몰래 숨긴 암호', 'hidden note', '[[비밀', '[[공개', '[[reveal']) {
            assert.ok(!t1.cleanA.includes(leaked), `cleanA must strip ${leaked}`);
        }

        // Mutating ONLY <statusdata> HUD with the same chatId must NOT re-summarize.
        host.mockChar.chats[0].message[1].data = '에리스가 창밖을 바라보았다.\n[[비밀 유저만 암]]몰래 숨긴 암호[[/비밀]]\n[[secret]]hidden note[[/secret]]\n[[공개 단서]][[reveal clue]]\n<statusdata>현장: 종탑 / 국면: 위기</statusdata>';
        const hudOnlySync = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(hudOnlySync.summarizedL0, 0, 'statusdata-only edit triggers zero re-summarization');

        const reqOut = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'user', content: '종탑에서 무슨 일이 있었지?' }
        ], 'model');
        const staticMsg = reqOut.find(m => String(m.content).includes('[LIBRA Static Context | role="archive"]'));
        const liveMsg = reqOut.find(m => String(m.content).includes('[LIBRA Live Context | role="live"]'));
        assert.ok(staticMsg && liveMsg, 'two-tier context blocks injected');
        assert.ok(
            staticMsg.content.includes('[MEMORY RULES]')
            && staticMsg.content.includes('relative timestamps')
            && staticMsg.content.includes('strictly isolated')
            && staticMsg.content.includes('passive background reminders'),
            'static block includes Leave r2 ARAYA memory rules'
        );
        assert.ok(
            liveMsg.content.includes('[ACTIVE CAST]')
            && liveMsg.content.includes('에리스')
            && liveMsg.content.includes('[CHARACTER ISOLATION]'),
            'live block includes [ACTIVE CAST] and [CHARACTER ISOLATION]'
        );
        const joined = `${staticMsg.content}\n${liveMsg.content}`;
        for (const leaked of ['국면: 긴장', '국면: 위기', '몰래 숨긴 암호', 'hidden note']) {
            assert.ok(!joined.includes(leaked), `injected prompt must not leak ${leaked}`);
        }
    });

    await test('30. Theme Studio: links over IPC, applies presets/stealth/layout CSS, renders studio app, persists settings and cleans up on unload', async () => {
        const host = configuredHost();
        await bootCore(host);
        host.install(THEME);
        await waitFor(() => linkedIds(host).includes('libra.theme.studio'), 6000, 'theme studio linked');

        const api = host.sandboxOf('libra_theme_studio').LIBRA_ThemeStudioAPI;
        assert.ok(api, 'LIBRA_ThemeStudioAPI exposed');
        assert.deepStrictEqual(
            plain(api.listPresets()).sort(),
            ['ai-chatgpt', 'ai-claude', 'ai-gemini', 'epub-night', 'epub-sepia', 'forest-moss', 'midnight-glass', 'minimal-amoled', 'original', 'sakura-dream']
        );

        const doc = host.plugins.get('libra_theme_studio').doc;
        await waitFor(() => Boolean(doc.getElementById('libra-theme-style-theme-layout-stealth') && doc.getElementById('libra-theme-topbar-root')), 3000, 'default theme style and topbar mounted');
        const initialStyle = doc.getElementById('libra-theme-style-theme-layout-stealth').textContent;
        assert.ok(initialStyle.includes('#131314') && initialStyle.includes('.default-chat-screen .chattext img'), 'default ai-gemini + stealth CSS injected');

        const res = await kernelOf(host).openUiApp('libra.theme.studio', {});
        assert.strictEqual(res.ok, true, JSON.stringify(res));
        const overlay = doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay, 'studio overlay opened');
        const html = () => overlay.innerHTML;
        for (const label of ['🎨 테마 프리셋', '🎛️ 레이아웃 · 글꼴', '🕶️ 스텔스 · 편의', 'Gemini 공홈']) {
            assert.ok(html().includes(label), `studio shows ${label}`);
        }

        const fake = (attr, action, data = {}) => {
            const node = { dataset: { ...data }, getAttribute: k => (k === attr ? action : null), closest: () => null };
            return { type: 'button', value: '', checked: false, closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        const click = (action, data) => overlay.dispatch('click', { target: fake('data-ext-action', action, data) });
        const tab = id => overlay.dispatch('click', { target: fake('data-ext-tab', id) });
        const change = async (action, data, value, isCheck = false) => {
            const t = fake('data-ext-change', action, data);
            if (isCheck) { t.type = 'checkbox'; t.checked = Boolean(value); }
            else { t.value = String(value); }
            await overlay.dispatch('change', { target: t });
        };

        // Switch preset to epub-sepia
        await click('ts-preset', { preset: 'epub-sepia' });
        assert.strictEqual(api.getConfig().theme.preset, 'epub-sepia');
        const sepiaStyle = doc.getElementById('libra-theme-style-theme-layout-stealth').textContent;
        assert.ok(sepiaStyle.includes('#e8dec6') && sepiaStyle.includes('RIDIBatang'), 'epub-sepia background and serif stack applied');

        // Switch to style tab and update zenMode + customCSS
        await tab('style');
        assert.ok(html().includes('젠(Zen) 집중 모드') && html().includes('추가 커스텀 CSS'));
        await change('ts-field', { path: 'layout.zenMode' }, true, true);
        await change('ts-field', { path: 'theme.customCSS' }, '.my-custom-rule { color: #ff9900; }');
        const styledCss = doc.getElementById('libra-theme-style-theme-layout-stealth').textContent;
        assert.ok(styledCss.includes('.rs-sidebar { display: none !important; }'), 'zenMode CSS applied');
        assert.ok(styledCss.includes('.my-custom-rule { color: #ff9900; }'), 'customCSS appended');

        const savedRaw = host.storageMap.get('libra_theme_studio_v1');
        assert.ok(savedRaw && JSON.parse(savedRaw).theme.preset === 'epub-sepia', 'config persisted in pluginStorage');

        // Reset restores original preset & removes floating top bar
        await click('ts-reset', {});
        assert.strictEqual(api.getConfig().theme.preset, 'original');
        assert.strictEqual(doc.getElementById('libra-theme-topbar-root'), null, 'topbar removed on reset to original');

        // Re-apply midnight-glass then unload cleanly
        await api.setPreset('midnight-glass');
        await waitFor(() => Boolean(doc.getElementById('libra-theme-style-theme-layout-stealth') && doc.getElementById('libra-theme-topbar-root')), 2000, 'midnight-glass mounted');
        host.unload('libra_theme_studio');
        await waitFor(() => !doc.getElementById('libra-theme-style-theme-layout-stealth') && !doc.getElementById('libra-theme-style-anti-flicker') && !doc.getElementById('libra-theme-topbar-root'), 2000, 'theme assets removed on unload');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('31. Lore Reranker: strips aux blocks, evaluates BM25F + per-chat pins, injects prompt and renders UI', async () => {
        const host = configuredHost();
        host.mockChar.lorebook = [
            { uid: 'l-bell', key: '종탑, 황금 열쇠', comment: '종탑 비밀', content: '자정에만 종탑의 철문이 열린다.' },
            { uid: 'l-guild', key: '길드, 종지기', comment: '종지기 조합', content: '열쇠를 관리하는 오래된 길드다.' },
            { uid: 'l-noise', key: '사과', comment: '과일 가게', content: '시장에서 파는 달콤한 사과.' }
        ];
        await bootCore(host);
        host.install(LORE);
        await waitFor(() => linkedIds(host).includes('libra.lore.reranker'), 6000, 'lore reranker linked');
        const api = host.sandboxOf('libra_lore_reranker').LIBRA_LoreRerankerAPI;

        const cleaned = api.stripAuxBlocksForLoreScan('에리스<statusdata>사과</statusdata><ooc>사과</ooc>[[비밀]]사과[[/비밀]]');
        assert.strictEqual(cleaned, '에리스', 'aux blocks excluded from lore scan');

        // Pin l-guild ON, l-bell OFF
        await api.setPin('l-guild', 'force_on', { scopeId: 'chat-main-01' });
        await api.setPin('l-bell', 'force_off', { scopeId: 'chat-main-01' });
        const ev = plain(await api.evaluate({ scopeId: 'chat-main-01', queryText: '종탑의 황금 열쇠' }));
        assert.ok(ev.selected.some(e => e.uid === 'l-guild' && e.matchType === 'pinned'), 'force_on honored');
        assert.ok(!ev.selected.some(e => e.uid === 'l-bell'), 'force_off excludes entry');

        await api.setPin('l-bell', 'auto', { scopeId: 'chat-main-01' });
        const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑의 황금 열쇠' }], 'model');
        const liveMsg = out.find(m => String(m.content).includes('[Lore Reranker'));
        assert.ok(liveMsg && liveMsg.content.includes('종탑의 철문이 열린다'), 'reranked lore injected');

        const ui = await kernelOf(host).openUiApp('libra.lore.reranker', { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_lore_reranker').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay && overlay.innerHTML.includes('📚 로어 목록') && overlay.innerHTML.includes('종탑 비밀'));
        assert.ok(overlay.innerHTML.includes('data-ext-change="lr-filter-q"') && overlay.innerHTML.includes('data-ext-action="lr-filter-mode"'), 'filter bar rendered');
        // What goes in next, and why, is shown before the list.
        assert.ok(overlay.innerHTML.includes('다음 응답에 넣을 로어') && overlay.innerHTML.includes('<b>종지기 조합</b><span class="lr-why is-pinned">📌 항상 넣기로 고정</span>'), 'picked lore listed with the reason');
        assert.ok(overlay.innerHTML.includes('캐릭터 로어') && !overlay.innerHTML.includes('활성(hard'), 'plain source and status labels');
        // One select per entry sets 자동 / 항상 넣기 / 빼기.
        assert.ok(overlay.innerHTML.includes('data-ext-change="lr-pin-select" data-uid="l-guild"') && overlay.innerHTML.includes('<option value="force_on" selected>항상 넣기</option>'), 'pin select rendered');
        await overlay.dispatch('change', { target: { type: 'select-one', value: 'force_off', closest: sel => (sel === '[data-ext-change]' ? { dataset: { uid: 'l-guild' }, getAttribute: k => (k === 'data-ext-change' ? 'lr-pin-select' : null), closest: () => null } : null) } });
        assert.strictEqual(plain(await api.getPins({ scopeId: 'chat-main-01' }))['l-guild'], 'force_off', 'select changes the pin');
        assert.ok(overlay.innerHTML.includes('<span class="lr-why is-out">빼 둠</span>'), 'excluded entry marked');
        // The test tab ranks the picks instead of dumping the prompt.
        await overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-tab]' ? { getAttribute: () => 'test', dataset: {} } : null) } });
        const lrTestNode = { dataset: {}, getAttribute: k => (k === 'data-ext-action' ? 'lr-test' : null), closest: () => ({ querySelectorAll: () => [{ getAttribute: () => 'query', type: 'text', value: '종탑의 황금 열쇠' }] }) };
        await overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-action]' ? lrTestNode : null) } });
        assert.ok(overlay.innerHTML.includes('결과: 넣을 로어') && overlay.innerHTML.includes('<ol class="lr-rank">') && overlay.innerHTML.includes('🔑 키워드 일치') && overlay.innerHTML.includes('AI에게 보내는 원문 보기'), 'test shows a ranked list');
        host.unload('libra_lore_reranker');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('32. OOC & @기억 도우미: side thread never pollutes main chat, pins inject in RP and silence in OOC mode', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(OOC);
        await waitFor(() => linkedIds(host).includes('libra.ooc.assistant'), 6000, 'ooc assistant linked');
        const api = host.sandboxOf('libra_ooc_assistant').LIBRA_OocAssistantAPI;

        const beforeMsgCount = host.mockChar.chats[0].message.length;
        const entry = plain(await api.ask('@기억 종탑 열쇠', { scopeId: 'chat-main-01' }));
        assert.strictEqual(host.mockChar.chats[0].message.length, beforeMsgCount, 'side thread does not mutate main chat');
        assert.strictEqual(entry.mode, 'memory');

        await api.addPin('에리스는 아직 열쇠 출처를 밝히지 않는다', { scopeId: 'chat-main-01' });
        const rpOut = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '에리스에게 말을 건다.' }], 'model');
        const liveMsg = rpOut.find(m => String(m.content).includes('[OOC Director Notes]'));
        assert.ok(liveMsg && liveMsg.content.includes('아직 열쇠 출처를 밝히지 않는다'), 'pinned directive injected in normal RP turn');

        // Core OOC auto-silence suppresses directive injection when OOC mode is active
        const oocOut = await host.runBeforeRequest([{ role: 'system', content: 'S\n[LIBRARIAN_OOC_MODE:ACTIVE]' }, { role: 'user', content: '잠깐 설정 상의하자' }], 'model');
        assert.ok(!oocOut.some(m => String(m.content).includes('[OOC Director Notes]')), 'silenced in OOC mode');

        const ui = await kernelOf(host).openUiApp('libra.ooc.assistant', { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_ooc_assistant').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay && overlay.innerHTML.includes('data-ext-action="ooc-quick"'), 'quick @기억 chips rendered');
        assert.ok(overlay.innerHTML.includes('🔍 @기억 · 종탑 열쇠') && !overlay.innerHTML.includes('@기억 · @기억'), 'memory question shown once, without a doubled @기억');
        await overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-tab]' ? { getAttribute: () => 'pins', dataset: {} } : null) } });
        assert.ok(overlay.innerHTML.includes('oa-pin-text') && overlay.innerHTML.includes('data-ext-action="ooc-edit-start"') && !overlay.innerHTML.includes('data-ext-action="ooc-edit-pin"'), 'pins read as text until 수정');
        assert.ok(overlay.innerHTML.includes('주입 미리보기'), 'directive preview rendered');
        const pinId = plain(await api.getState({ scopeId: 'chat-main-01' })).pins[0].id;
        const pinBtn = action => {
            const node = { dataset: { id: pinId }, getAttribute: k => ({ 'data-ext-action': action }[k] ?? null), closest: () => null };
            return { type: 'button', closest: sel => (sel === '[data-ext-action]' ? node : null) };
        };
        await overlay.dispatch('click', { target: pinBtn('ooc-edit-start') });
        assert.ok(overlay.innerHTML.includes('data-ext-action="ooc-edit-pin"') && overlay.innerHTML.includes('data-ext-action="ooc-edit-cancel"'), '수정 opens the editor');
        await overlay.dispatch('click', { target: pinBtn('ooc-edit-cancel') });
        assert.ok(!overlay.innerHTML.includes('data-ext-action="ooc-edit-pin"'), '취소 closes the editor');
        host.unload('libra_ooc_assistant');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('33. Output Guard: entity particles, dialogue shadow, foreign/diagnostic audits, pattern guard & clean unload', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'og-u-1', data: '"창문을 열어봐"' },
            { role: 'char', chatId: 'og-a-1', data: '서윤가 숨을 고르고 입술을 깨물며 시선을 돌렸다. 어두운 복도에 촛불이 흔들렸다.' },
            { role: 'user', chatId: 'og-u-2', data: '조심해' },
            { role: 'char', chatId: 'og-a-2', data: '서윤가 숨을 고르고 입술을 깨물며 시선을 돌렸다. 어두운 복도에 촛불이 흔들렸다.' }
        ];
        await bootCore(host);
        host.install(GUARD);
        await waitFor(() => linkedIds(host).includes('libra.output.guard'), 6000, 'output guard linked');
        const api = host.sandboxOf('libra_output_guard').LIBRA_OutputGuardAPI;

        const fixed = api.normalizeKoreanEntityParticles('에리스이 웃고 서윤가 답했다.<statusdata>서윤가 유지</statusdata>', ['에리스', '서윤']);
        assert.ok(fixed.includes('에리스가 웃고 서윤이 답했다.') && fixed.includes('<statusdata>서윤가 유지</statusdata>'), `particles fixed safely: ${fixed}`);

        const noShadow = api.stripLeadingDialogueShadow('"창문을 열어봐"\n에리스가 창가로 걸어갔다.', '"창문을 열어봐"');
        assert.strictEqual(noShadow.stripped, true);
        assert.strictEqual(noShadow.text, '에리스가 창가로 걸어갔다.');

        const aRes = plain(api.audit('에리스가 잠시 멈춰 섰다. 그건 그녀가 두려움을 감추는 방어기제였다. 그리고 汉字가 섞였다. 한글 문장 길이를 충분히 채우기 위해 서사를 덧붙인다.'));
        assert.ok(aRes.diagnosticFormulas.length >= 1, 'diagnostic formula detected');
        assert.ok(aRes.foreignLeaks.length >= 1, 'CJK leak detected');

        const rpOut = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '계속' }], 'model');
        assert.ok(rpOut.some(m => String(m.content).includes('[Pattern Guard]')), 'pattern guard injected for repetitive AI history');

        // afterRequest replacer cleans entity particles + secret markup
        const sanitizedOut = await host.runAfterRequest('에리스이 [[비밀]]비밀내용[[/비밀]]문 앞에 섰다.', 'model');
        assert.strictEqual(sanitizedOut, '에리스가 문 앞에 섰다.');

        const ui = await kernelOf(host).openUiApp('libra.output.guard', { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_output_guard').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay && overlay.innerHTML.includes('🔁 반복 줄이기') && overlay.innerHTML.includes('[Pattern Guard]') && overlay.innerHTML.includes('조사를 고칠 이름'), 'pattern guard card & name chips rendered');
        assert.ok(overlay.innerHTML.includes('og-kpi') && /반복도<\/span><b>\d+<small>\/10/.test(overlay.innerHTML), 'repetition score shown up top');
        // The corrections made to the reply above are listed with what changed and when.
        const ogLog = plain(await api.getAuditLog({ scopeId: 'chat-main-01' }));
        const ogLast = ogLog[ogLog.length - 1];
        assert.ok(ogLast && ogLast.at > 0 && ogLast.fixes.some(x => x.kind === 'particle' && x.changes.some(c => c.before === '에리스이' && c.after === '에리스가')), 'particle fix logged');
        assert.ok(ogLast.fixes.some(x => x.kind === 'secret') && !JSON.stringify(ogLast).includes('비밀내용'), 'secret removal logged without its content');
        assert.ok(overlay.innerHTML.includes('에리스이 → <b>에리스가</b>') && overlay.innerHTML.includes('오늘 '), 'log shows the change and its time');
        // Rules live on the ⚙ 설정 page, built from the manifest.
        await overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-win-action]' ? { getAttribute: () => 'settings' } : null) } });
        assert.ok(overlay.innerHTML.includes('data-ext-setting="extraEntityNames"') && overlay.innerHTML.includes('예: &quot;에리스이&quot; → &quot;에리스가&quot;'), 'settings page with descriptions');
        await overlay.dispatch('change', { target: { type: 'text', value: '카엘, 아카데미', closest: sel => (sel === '[data-ext-setting]' ? { getAttribute: () => 'extraEntityNames' } : null) } });
        assert.strictEqual(api.sanitize('카엘이 아카데미를 떠났다. 카엘가 웃었다.'), '카엘이 아카데미를 떠났다. 카엘이 웃었다.', 'names added on the settings page are used');

        host.unload('libra_output_guard');
        await waitFor(() => !host.replacers.some(r => r.plugin === 'libra_output_guard'), 2000, 'afterRequest replacer unregistered');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('34. Input Writer: expands short note using memory context and saves draft history', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(WRITER);
        await waitFor(() => linkedIds(host).includes('libra.input.writer'), 6000, 'input writer linked');
        const api = host.sandboxOf('libra_input_writer').LIBRA_InputWriterAPI;

        const res = plain(await api.draft({ scopeId: 'chat-main-01', note: '촛불을 들고 문 틈을 살핀다', tone: 'literary', pov: '1st', length: 'medium' }));
        assert.ok(res.id && res.draft.length > 0);
        const hist = plain(await api.getHistory({ scopeId: 'chat-main-01' }));
        assert.strictEqual(hist.length, 1);
        const ui = await kernelOf(host).openUiApp('libra.input.writer', { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_input_writer').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay && overlay.innerHTML.includes('data-ext-action="iw-copy"') && overlay.innerHTML.includes('data-ext-action="iw-save-draft"') && overlay.innerHTML.includes('data-ext-action="iw-regen"'), 'copy/edit/regen controls rendered');
        assert.ok(overlay.innerHTML.includes('data-ext-action="iw-send"') && overlay.innerHTML.includes('채팅으로 보내기'), 'send-to-chat button rendered');

        // 채팅으로 보내기: the draft goes into the chat through risuai.sendChat and the app closes.
        const doc = host.plugins.get('libra_input_writer').doc;
        const appOverlay = () => doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const sendBtn = id => {
            const node = { dataset: { id }, getAttribute: k => ({ 'data-ext-action': 'iw-send' }[k] ?? null), closest: () => null };
            return { type: 'button', closest: sel => (sel === '[data-ext-action]' ? node : null) };
        };
        await overlay.dispatch('click', { target: sendBtn(res.id) });
        await waitFor(() => host.sentChats.length === 1, 2000, 'draft sent to chat');
        assert.strictEqual(host.sentChats[0].text, res.draft);
        assert.strictEqual(host.sentChats[0].by, 'libra_input_writer');
        assert.ok(!appOverlay(), 'app closes once the draft is sent');

        // Permission refused: nothing is sent and the app comes back.
        host.permissions.sendChat = false;
        await kernelOf(host).openUiApp('libra.input.writer', { scopeId: 'chat-main-01' });
        await appOverlay().dispatch('click', { target: sendBtn(res.id) });
        await waitFor(() => Boolean(appOverlay()), 2000, 'app reopened after refusal');
        assert.strictEqual(host.sentChats.length, 1, 'nothing sent without permission');
        host.unload('libra_input_writer');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('35. Persona Linker: generates from lore + memory, binds, injects archive block and syncs state', async () => {
        const host = configuredHost();
        host.mockChar.lorebook = [{ uid: 'l-p', key: '기록관', comment: '왕립 기록관', content: '왕립 기록관은 오래된 열쇠의 역사를 쫓는다.' }];
        const L = await bootCore(host);
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(PERSONA);
        await waitFor(() => linkedIds(host).includes('libra.persona.linker'), 6000, 'persona linker linked');
        const api = host.sandboxOf('libra_persona_linker').LIBRA_PersonaLinkerAPI;

        const p = plain(await api.generate({ scopeId: 'chat-main-01', nameHint: '카엘', concept: '왕립 기록관', bindNow: true }));
        assert.strictEqual(p.name, '카엘');

        const reqOut = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑 안으로 들어간다.' }], 'model');
        const archiveMsg = reqOut.find(m => String(m.content).includes('[Bound Persona | role="user_reference"]'));
        assert.ok(archiveMsg && archiveMsg.content.includes('카엘'), 'bound persona injected into archive tier');

        await api.syncFromMemory({ scopeId: 'chat-main-01' });
        const ui = await kernelOf(host).openUiApp('libra.persona.linker', { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_persona_linker').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        // The connected persona reads as a profile; the fields open only after ✏️ 편집.
        assert.ok(overlay && overlay.innerHTML.includes('🪪 카엘') && overlay.innerHTML.includes('<dt>외모</dt>') && overlay.innerHTML.includes('data-ext-action="pl-edit-start"') && !overlay.innerHTML.includes('name="appearance"'), 'read-only profile rendered');
        assert.ok(overlay.innerHTML.includes('주입 미리보기') && overlay.innerHTML.includes('[Bound Persona') && !overlay.innerHTML.includes('바인딩'), 'preview rendered, no "바인딩" wording');
        const plBtn = (action, id = '', fields = []) => {
            const node = { dataset: id ? { id } : {}, getAttribute: k => (k === 'data-ext-action' ? action : null), closest: () => (fields.length ? { querySelectorAll: () => fields } : null) };
            return { type: 'button', closest: sel => (sel === '[data-ext-action]' ? node : null) };
        };
        await overlay.dispatch('click', { target: plBtn('pl-edit-start', p.id) });
        assert.ok(overlay.innerHTML.includes('name="appearance"') && overlay.innerHTML.includes('name="currentState"') && overlay.innerHTML.includes('data-ext-action="pl-edit-cancel"'), 'full edit fields after 편집');
        await overlay.dispatch('click', { target: plBtn('pl-edit-cancel') });
        assert.ok(!overlay.innerHTML.includes('name="appearance"'), '취소 returns to the profile');
        // Generating with the box unticked keeps the current connection.
        const field = (name, value, type = 'text') => ({ getAttribute: () => name, type, value, checked: value === true });
        await overlay.dispatch('click', { target: plBtn('pl-generate', '', [field('nameHint', '세린'), field('concept', '견습 마법사'), field('bindNow', false, 'checkbox')]) });
        const plState = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.strictEqual(plState.personas.length, 2, 'second persona made');
        assert.strictEqual(plState.boundId, p.id, 'unticked box leaves the connection alone');
        await api.unbind({ scopeId: 'chat-main-01' });
        assert.strictEqual(plain(await api.getState({ scopeId: 'chat-main-01' })).boundId, '');
        host.unload('libra_persona_linker');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('36. Chat Recovery Journal: detects strict-prefix truncation via FNV-1a digests and restores lost tail', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'j1', data: '첫 번째 행동' },
            { role: 'char', chatId: 'j2', data: '첫 번째 응답' },
            { role: 'user', chatId: 'j3', data: '두 번째 행동' },
            { role: 'char', chatId: 'j4', data: '잃어버리면 안 되는 두 번째 응답' }
        ];
        await bootCore(host);
        host.install(JOURNAL);
        await waitFor(() => linkedIds(host).includes('libra.chat.journal'), 6000, 'chat journal linked');
        const api = host.sandboxOf('libra_chat_journal').LIBRA_ChatJournalAPI;

        assert.strictEqual(api.fnv1a64Hex('abc').length, 16);
        const rec1 = plain(await api.recordSnapshot({ scopeId: 'chat-main-01' }));
        assert.strictEqual(rec1.recorded, true);
        assert.strictEqual(rec1.snapshot.count, 4);

        // Simulate tail loss (last 2 messages truncated)
        host.mockChar.chats[0].message = host.mockChar.chats[0].message.slice(0, 2);
        const rec2 = plain(await api.recordSnapshot({ scopeId: 'chat-main-01' }));
        assert.strictEqual(rec2.truncated, true);
        assert.strictEqual(rec2.alert.lostCount, 2);

        const ui = await kernelOf(host).openUiApp('libra.chat.journal', { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_chat_journal').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay && overlay.innerHTML.includes('유실된 메시지 미리보기') && overlay.innerHTML.includes('잃어버리면 안 되는 두 번째 응답') && overlay.innerHTML.includes('data-ext-action="cj-export"'), 'lost message preview & export rendered');
        const html = () => overlay.innerHTML;
        assert.ok(html().includes('data-ext-confirm="유실된 메시지 2건을'), 'restore asks first');
        assert.ok(html().includes('⚠️ 유실 2건') && !html().includes('무결성 정상'), 'badge reports the loss');
        assert.ok(html().includes('data-ext-action="cj-clear"') && html().includes('data-ext-confirm="스냅샷 1건을 모두 지웁니다'), 'clearing the journal asks first');

        // Restore through the screen: the confirm card comes first; Escape and 취소 back out without touching the chat.
        const snapId = rec1.snapshot.id;
        const restoreBtn = () => {
            const node = { dataset: { id: snapId }, getAttribute: k => ({ 'data-ext-action': 'cj-restore', 'data-ext-confirm': '유실된 메시지 2건을 지금 채팅 끝에 다시 붙입니다.', 'data-ext-confirm-label': '2건 복구' }[k] ?? null), closest: () => null };
            return { type: 'button', closest: sel => (sel === '[data-ext-action]' ? node : null) };
        };
        const confirmBtn = which => ({ closest: sel => (sel === `[data-ext-confirm-${which}]` ? {} : null) });
        const chatLen = () => host.mockChar.chats[0].message.length;
        await overlay.dispatch('click', { target: restoreBtn() });
        assert.strictEqual(chatLen(), 2, 'nothing restored before confirming');
        assert.ok(html().includes('data-ext-confirm-ok="1"') && html().includes('2건 복구'), 'confirm card shown');
        await host.plugins.get('libra_chat_journal').doc.dispatchKey('Escape');
        await waitFor(() => !html().includes('data-ext-confirm-ok="1"'), 2000, 'Escape cancels the confirm');
        assert.ok(host.plugins.get('libra_chat_journal').doc.body.children.includes(overlay), 'Escape on a confirm keeps the app open');
        await overlay.dispatch('click', { target: restoreBtn() });
        await overlay.dispatch('click', { target: confirmBtn('cancel') });
        assert.ok(!html().includes('data-ext-confirm-ok="1"'));
        assert.strictEqual(chatLen(), 2, '취소 restores nothing');
        await overlay.dispatch('click', { target: restoreBtn() });
        await overlay.dispatch('click', { target: confirmBtn('ok') });
        assert.strictEqual(chatLen(), 4);
        assert.strictEqual(host.mockChar.chats[0].message[3].data, '잃어버리면 안 되는 두 번째 응답');
        assert.ok(html().includes('채팅 끝부분 유실이 감지되지 않았습니다'), 'alert gone after restoring');
        assert.ok(html().includes('끝부분 이상 없음'), 'badge clears once restored');

        // Nothing is missing any more: restoring again appends nothing.
        const again = plain(await api.restoreMissingTail({ scopeId: 'chat-main-01', snapshotId: snapId }));
        assert.strictEqual(again.ok, true);
        assert.strictEqual(again.restoredCount, 0);
        assert.strictEqual(chatLen(), 4);

        // A chat that went another way is never mixed with the snapshot.
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'j1', data: '첫 번째 행동' },
            { role: 'char', chatId: 'j2b', data: '다시 생성한 다른 응답' }
        ];
        const diverged = plain(await api.restoreMissingTail({ scopeId: 'chat-main-01', snapshotId: snapId }));
        assert.strictEqual(diverged.ok, false);
        assert.strictEqual(diverged.reason, 'diverged');
        assert.strictEqual(chatLen(), 2);
        assert.strictEqual(host.mockChar.chats[0].message[1].data, '다시 생성한 다른 응답');
        assert.deepStrictEqual(plain(api.relationTo(rec1.snapshot.messages, host.mockChar.chats[0].message.slice(0, 1))), { status: 'missing', missingCount: 3, extraCount: 0 });
        await overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-tab]' ? { getAttribute: () => 'snaps', dataset: {} } : null) } });
        assert.ok(html().includes('지금 채팅과 내용이 달라 복구할 수 없음') && !html().includes('data-ext-action="cj-restore"'), 'a diverged snapshot offers no restore');
        assert.ok(!html().includes('끝부분 이상 없음') && (html().includes('마지막 스냅샷 뒤로 내용이 바뀜') || html().includes('마지막 스냅샷보다')), 'badge does not call a diverged chat fine');

        host.unload('libra_chat_journal');
        await waitFor(() => !host.replacers.some(r => r.plugin === 'libra_chat_journal'), 2000, 'journal replacer unregistered');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('37. Voice Director TTS: strips aux tags, segments dialogue/thought/narration, caches script & voice profiles', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(VOICE);
        await waitFor(() => linkedIds(host).includes('libra.voice.director'), 6000, 'voice director linked');
        const api = host.sandboxOf('libra_voice_director').LIBRA_VoiceDirectorAPI;

        const raw = '<thinking>내부 생각</thinking>에리스가 멈춰 섰다. "자정 전까지 열어야 해" <i>제발 늦지 마.</i><statusdata>현장: 종탑</statusdata>{{inlay::bg}}[[비밀]]숨김[[/비밀]]';
        const segs = plain(api.segmentTurnText(raw));
        assert.strictEqual(segs.length, 3);
        assert.strictEqual(segs[0].kind, 'narration');
        assert.strictEqual(segs[1].kind, 'dialogue');
        assert.strictEqual(segs[1].text, '자정 전까지 열어야 해');
        assert.strictEqual(segs[2].kind, 'thought');
        assert.strictEqual(segs[2].text, '제발 늦지 마.');

        const sc1 = plain(await api.directTurn({ scopeId: 'chat-main-01', turnKey: 't-1', text: raw, useAI: false }));
        assert.strictEqual(sc1.cached, false);
        assert.strictEqual(sc1.segments.length, 3);
        const sc2 = plain(await api.directTurn({ scopeId: 'chat-main-01', turnKey: 't-1', text: raw, useAI: false }));
        assert.strictEqual(sc2.cached, true);

        await api.setVoiceProfile('에리스', { voiceName: 'Korean Female', rate: 1.15 }, { scopeId: 'chat-main-01' });
        const st = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.strictEqual(st.voices['에리스'].rate, 1.15);

        // The chat now has two AI turns: [1] msg-char-1 and [3] msg-char-2 (the latest).
        host.mockChar.chats[0].message.push(
            { role: 'user', name: 'User', chatId: 'msg-user-2', data: '서두르자.' },
            { role: 'char', name: '에리스', chatId: 'msg-char-2', data: '에리스가 고개를 끄덕였다. "따라와"' }
        );
        const ui = await kernelOf(host).openUiApp('libra.voice.director', { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_voice_director').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const html = () => overlay.innerHTML;
        assert.ok(overlay && html().includes('data-ext-change="vd-select-turn"'), 'turn selector rendered');
        // The script made through the API (t-1) belongs to no turn in this chat, so it is not shown under the selector.
        assert.ok(html().includes('아직 분석하지 않은 응답입니다') && !html().includes('data-ext-action="vd-edit-seg"') && !html().includes('data-ext-action="vd-play"'), 'selected turn not analyzed yet');
        const vdFake = (attr, action, extra = {}) => {
            const node = { dataset: {}, getAttribute: k => (k === attr ? action : null), closest: () => null };
            return { type: 'button', value: '', ...extra, closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        const vdClick = action => overlay.dispatch('click', { target: vdFake('data-ext-action', action) });
        const vdSelect = idx => overlay.dispatch('change', { target: vdFake('data-ext-change', 'vd-select-turn', { type: 'select-one', value: String(idx) }) });

        await vdClick('vd-direct-latest');
        assert.ok(html().includes('최신 응답의 대본') && html().includes('따라와</div>') && html().includes('data-ext-action="vd-edit-seg"') && html().includes('data-ext-action="vd-play"'), 'latest turn analyzed and shown');
        await vdSelect(1);
        assert.ok(html().includes('<option value="1" selected>'), 'selector follows the pick');
        assert.ok(html().includes('아직 분석하지 않은 응답입니다') && !html().includes('따라와</div>') && !html().includes('data-ext-action="vd-play"'), 'another turn never shows the latest turn script');

        // While the AI call for this turn runs, a second click does not start another call.
        const vdCalls = () => host.nativeFetchCalls.filter(c => String(c.init?.body || '').includes('LIBRA Voice Director')).length;
        const callsBefore = vdCalls();
        let release;
        host.llmGate = new Promise((r) => { release = r; });
        host.llmGateMatch = /LIBRA Voice Director/;
        const first = vdClick('vd-direct-latest');
        await vdClick('vd-direct-latest');
        await waitFor(() => vdCalls() === callsBefore + 1, 4000, 'first AI call held');
        release();
        await first;
        host.llmGate = null;
        host.llmGateMatch = null;
        assert.strictEqual(vdCalls(), callsBefore + 1, 'double click made one AI call');
        assert.ok(html().includes('응답 #2의 대본') && html().includes('자정 전까지 종탑 문을 열어야 해</div>') && !html().includes('따라와</div>'), 'selected turn script shown');
        await vdSelect(3);
        assert.ok(html().includes('최신 응답의 대본') && html().includes('따라와</div>'));

        assert.ok(html().includes('data-ext-action="vd-play-seg"'), 'each line has its own play button');
        assert.ok(!/<option[^>]*>[^<]*&lt;\/?i&gt;/.test(html()), 'turn previews show no <i> tags');
        assert.ok(!/· (narration|dialogue|thought) ·/.test(html()), 'line kinds shown in Korean');
        await overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-tab]' ? { getAttribute: () => 'voices', dataset: {} } : null) } });
        assert.ok(overlay.innerHTML.includes('name="pitch"') && overlay.innerHTML.includes('data-ext-action="vd-test-voice"') && overlay.innerHTML.includes('읽기 엔진: 브라우저 Web Speech'), 'pitch, voice test & engine info rendered');
        const winBtn = which => ({ closest: sel => (sel === '[data-ext-win-action]' ? { getAttribute: () => which } : null) });
        await overlay.dispatch('click', { target: winBtn('settings') });
        assert.ok(html().includes('data-ext-setting="provider"') && html().includes('data-ext-setting="ttsEndpoint"') && !html().includes('name="pitch"'), '⚙ 설정 shows the settings page in place of the tabs');
        await overlay.dispatch('change', { target: { type: 'select-one', value: 'openai', closest: sel => (sel === '[data-ext-setting]' ? { getAttribute: () => 'provider' } : null) } });
        await overlay.dispatch('click', { target: winBtn('settings') });
        assert.ok(html().includes('읽기 엔진: OpenAI 호환 TTS'), 'the setting took effect');
        host.unload('libra_voice_director');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('38. Third-party extension ecosystem: external IPC auto-allow patches core header & custom registry URL installs external plugin', async () => {
        const host = configuredHost();
        const L = await bootCore(host);

        const extEchoScript = probeScript({
            name: 'community_echo_ext',
            id: 'community.echo',
            caps: ['memory:read'],
            allowIpc: true
        });
        const h1 = parseHeader(extEchoScript);
        host.db.plugins.push({
            name: h1.name,
            displayName: h1.displayName,
            script: extEchoScript,
            version: '3.0',
            versionOfPlugin: h1.version,
            enabled: true,
            allowedIPC: h1.allowedIPC
        });
        host.load(extEchoScript, { quiet: true });
        await sleep(350);
        assert.ok(!linkedIds(host).includes('community.echo'), 'external plugin blocked before IPC allow');

        const cand = plain(await L.Installer.listExternalCandidates());
        assert.ok(cand.candidates.some(c => c.pluginName === 'community_echo_ext' && c.allowed === false), 'external candidate auto-detected');

        const allowRes = plain(await L.Installer.allowExternalIpc('community_echo_ext', { reload: false }));
        assert.strictEqual(allowRes.ok, true);
        assert.ok(allowRes.allowed.includes('community_echo_ext'));
        const coreDbRec = host.db.plugins.find(p => p.name === CORE_NAME);
        assert.ok(coreDbRec.allowedIPC.includes('community_echo_ext') && coreDbRec.script.includes('//@allowed-ipc community_echo_ext'), 'core db script patched');

        await host.reloadAll();
        await waitFor(() => linkedIds(host).includes('community.echo'), 5000, 'external plugin connects after core header patch');
        const L2 = libraOf(host);

        // Register custom registry URL and install external plugin from it
        const customRegUrl = `${RAW_PREFIX}custom-test/registry.json`;
        const regExtScript = probeScript({
            name: 'community_reg_ext',
            id: 'community.reg',
            caps: ['memory:read', 'ui:slot'],
            allowIpc: true
        });
        host.fileOverrides.set('custom-test/registry.json', JSON.stringify({
            schema: 1,
            updatedAt: '2026-12-07',
            extensions: [{
                id: 'community.reg',
                pluginName: 'community_reg_ext',
                name: 'Community Reg Ext',
                version: '1.0.0',
                path: 'community_reg_ext.js',
                icon: '🧩',
                category: 'utility',
                status: 'stable',
                description: '서드파티 테스트 확장',
                capabilities: ['memory:read', 'ui:slot']
            }]
        }));
        host.fileOverrides.set('custom-test/community_reg_ext.js', regExtScript);

        const regAdd = plain(await L2.Installer.addCustomRegistry(customRegUrl));
        assert.strictEqual(regAdd.ok, true);
        assert.strictEqual(regAdd.count, 1);

        const cat = plain(await L2.Installer.listCatalog({ refresh: true }));
        const regItem = cat.items.find(i => i.pluginName === 'community_reg_ext');
        assert.ok(regItem && regItem.customRegistry === customRegUrl, 'custom registry item listed in catalog');

        const instRes = plain(await L2.Installer.install(['community_reg_ext'], { reload: false }));
        assert.strictEqual(instRes.ok, true, JSON.stringify(instRes));
        const coreAfterInst = host.db.plugins.find(p => p.name === CORE_NAME);
        assert.ok(coreAfterInst.allowedIPC.includes('community_reg_ext'), 'installing from custom registry auto-allows IPC');

        // Hub extensions page renders third-party IPC & custom registry panels
        const gui = L2._internal.LibraGUI;
        await gui.open({ page: 'extensions' });
        const html = gui._root().innerHTML;
        assert.ok(html.includes('외부 확장 연결 (서드파티 IPC 허용)') && html.includes('커스텀 레지스트리 (외부 카탈로그 URL)') && html.includes(customRegUrl), 'third-party UI panels rendered');
        gui.close();

        // Revoking removes from customIpcAllow & core header
        const revRes = plain(await L2.Installer.revokeExternalIpc('community_echo_ext', { reload: false }));
        assert.strictEqual(revRes.ok, true);
        assert.ok(!revRes.allowed.includes('community_echo_ext'));
        assert.ok(!host.db.plugins.find(p => p.name === CORE_NAME).allowedIPC.includes('community_echo_ext'));
    });

    await test('39. App shell safety (in-realm overlay): destructive actions ask first, a running action is not started twice', async () => {
        const host = configuredHost();
        await bootCore(host);
        const runs = { wipe: 0, slow: 0 };
        let release;
        const gate = new Promise((r) => { release = r; });
        await kernelOf(host).define({ id: 'test.shell.safety', name: 'Shell Safety Probe', capabilities: ['ui:slot'] }, (sdk) => {
            sdk.ui.registerApp({
                render: async () => ({
                    headerActions: [{ action: 'wipe', label: '비우기', danger: true, confirm: '기록 3건을 모두 지웁니다.', confirmLabel: '지우기' }],
                    bodyHtml: `<div class="ext-app-card">wipe ${runs.wipe} · slow ${runs.slow}</div>`
                }),
                onAction: async (action) => {
                    if (action === 'wipe') runs.wipe += 1;
                    if (action === 'slow') { runs.slow += 1; await gate; }
                    return { ok: true };
                }
            });
            return {};
        });
        const opened = plain(await kernelOf(host).openUiApp('test.shell.safety', {}));
        assert.strictEqual(opened.ok, true, JSON.stringify(opened));
        const doc = host.plugins.get(CORE_NAME).doc;
        const overlay = doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const html = () => overlay.innerHTML;
        assert.ok(html().includes('ext-app-btn danger') && html().includes('data-ext-confirm="기록 3건을 모두 지웁니다."') && html().includes('data-ext-confirm-label="지우기"'), 'header action marked');
        const btn = (action, attrs = {}) => {
            const node = { dataset: {}, getAttribute: k => ({ 'data-ext-action': action, ...attrs }[k] ?? null), closest: () => null };
            return { type: 'button', closest: sel => (sel === '[data-ext-action]' ? node : null) };
        };
        const wipe = () => overlay.dispatch('click', { target: btn('wipe', { 'data-ext-confirm': '기록 3건을 모두 지웁니다.', 'data-ext-confirm-label': '지우기' }) });
        const confirmBtn = which => ({ closest: sel => (sel === `[data-ext-confirm-${which}]` ? {} : null) });

        await wipe();
        assert.strictEqual(runs.wipe, 0, 'nothing runs before confirming');
        assert.ok(html().includes('data-ext-confirm-ok="1"') && html().includes('>지우기</button>'), 'confirm card shown');
        await overlay.dispatch('click', { target: confirmBtn('cancel') });
        assert.ok(!html().includes('data-ext-confirm-ok="1"'));
        await wipe();
        await doc.dispatchKey('Escape');
        await waitFor(() => !html().includes('data-ext-confirm-ok="1"'), 2000, 'Escape cancels the confirm');
        assert.ok(doc.body.children.includes(overlay), 'Escape on a confirm keeps the app open');
        assert.strictEqual(runs.wipe, 0);
        await wipe();
        await overlay.dispatch('click', { target: confirmBtn('ok') });
        assert.strictEqual(runs.wipe, 1, 'runs once confirmed');

        const first = overlay.dispatch('click', { target: btn('slow') });
        await overlay.dispatch('click', { target: btn('slow') });
        assert.strictEqual(runs.slow, 1, 'a second click while running is ignored');
        release();
        await first;
        await overlay.dispatch('click', { target: btn('slow') });
        assert.strictEqual(runs.slow, 2, 'runs again after the first run finished');

        await doc.dispatchKey('Escape');
        await waitFor(() => !doc.body.children.includes(overlay), 2000, 'Escape closes the app');

        // ⚙ 설정: a page built from the manifest settings takes the place of the tabs and saves on change.
        let probeSdk = null;
        await kernelOf(host).define({
            id: 'test.shell.settings', name: 'Settings Probe', capabilities: ['ui:slot'],
            settings: [
                { key: 'mode', type: 'select', defaultValue: 'a', label: '모드', description: '모드 설명 문구', section: '기본', options: [{ value: 'a', label: '가' }, { value: 'b', label: '나' }] },
                { key: 'limit', type: 'number', defaultValue: 3, min: 1, max: 9, label: '개수', section: '기본' },
                { key: 'secret', type: 'boolean', defaultValue: false, label: '숨김 항목', hidden: true }
            ]
        }, (sdk) => {
            probeSdk = sdk;
            sdk.ui.registerApp({
                settingsPage: true,
                render: async () => ({ headerActions: [{ action: 'noop', label: '탭 동작' }], tabs: [{ id: 'main', label: '메인 탭', html: `<div>mode=${sdk.settings.getAll().mode}</div>` }] }),
                onAction: async () => ({ ok: true })
            });
            return {};
        });
        await kernelOf(host).openUiApp('test.shell.settings', {});
        const sOverlay = doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const sHtml = () => sOverlay.innerHTML;
        assert.ok(sHtml().includes('data-ext-win-action="settings"') && sHtml().includes('mode=a') && sHtml().includes('탭 동작'), 'settings button next to the tabs');
        const winBtn = which => ({ closest: sel => (sel === '[data-ext-win-action]' ? { getAttribute: () => which } : null) });
        await sOverlay.dispatch('click', { target: winBtn('settings') });
        assert.ok(sHtml().includes('data-ext-setting="mode"') && sHtml().includes('모드 설명 문구') && sHtml().includes('data-ext-setting="limit"') && sHtml().includes('max="9"'), 'settings page built from the manifest');
        assert.ok(!sHtml().includes('data-ext-setting="secret"') && !sHtml().includes('탭 동작') && !sHtml().includes('mode=a'), 'hidden fields, tabs and tab actions stay out of the settings page');
        const setChange = (key, value, type = 'select-one') => sOverlay.dispatch('change', { target: { type, value, closest: sel => (sel === '[data-ext-setting]' ? { getAttribute: () => key } : null) } });
        await setChange('mode', 'b');
        assert.strictEqual(probeSdk.settings.getAll().mode, 'b', 'select saved');
        await setChange('limit', '42', 'number');
        assert.strictEqual(Number(probeSdk.settings.getAll().limit), 9, 'out-of-range number kept within max');
        await setChange('limit', 'abc', 'number');
        assert.strictEqual(Number(probeSdk.settings.getAll().limit), 9, 'non-number refused');
        await setChange('limit', '7', 'number');
        assert.strictEqual(Number(probeSdk.settings.getAll().limit), 7, 'number saved');
        await sOverlay.dispatch('click', { target: winBtn('settings') });
        assert.ok(sHtml().includes('mode=b') && !sHtml().includes('data-ext-setting="mode"'), 'back to the tabs with the new value');
        await kernelOf(host).openUiApp('test.shell.settings', { tab: '@settings' });
        const sOverlay2 = doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(sOverlay2.innerHTML.includes('data-ext-setting="mode"'), "tab: '@settings' opens on the settings page");
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('40. Reroll/Rollback turn-reverted lifecycle broadcast + JSON restore & episodeVectors parity', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'u-1', data: '1턴 유저 입력' },
            { role: 'char', chatId: 'a-1', data: '1턴 AI 응답' },
            { role: 'user', chatId: 'u-2', data: '2턴 유저 입력' },
            { role: 'char', chatId: 'a-2', data: '2턴 AI 응답' },
            { role: 'user', chatId: 'u-3', data: '3턴 유저 입력' },
            { role: 'char', chatId: 'a-3', data: '3턴 AI 응답' }
        ];
        const L = await bootCore(host);
        const revertedEvents = [];
        await kernelOf(host).define({ id: 'test.revert.probe', name: 'Revert Probe', capabilities: ['memory:read'] }, () => ({
            onTurnReverted(payload) { revertedEvents.push(plain(payload)); }
        }));

        await L.Memory.syncNow({});
        assert.strictEqual(revertedEvents.length, 0, 'initial sync does not fire turn-reverted');
        assert.strictEqual(L._internal.MemoryState.currentTurn, 3);

        // Rollback: remove turn 3
        host.mockChar.chats[0].message = host.mockChar.chats[0].message.slice(0, 4);
        await L.Memory.syncNow({});
        assert.strictEqual(revertedEvents.length, 1, 'rollback fires turn-reverted');
        assert.strictEqual(revertedEvents[0].prevLength, 3);
        assert.strictEqual(revertedEvents[0].nextLength, 2);
        assert.strictEqual(revertedEvents[0].revertedIds.length, 1);
        assert.strictEqual(L._internal.MemoryState.currentTurn, 2, 'turn counter adjusts downward on rollback');

        // Reroll: replace turn 2 assistant response
        host.mockChar.chats[0].message[3] = { role: 'char', chatId: 'a-2-reroll', data: '2턴 리롤된 새 응답' };
        await L.Memory.syncNow({});
        assert.strictEqual(revertedEvents.length, 2, 'reroll fires turn-reverted');
        assert.strictEqual(revertedEvents[1].prevLength, 2);
        assert.strictEqual(revertedEvents[1].nextLength, 2);
        assert.strictEqual(revertedEvents[1].revertedIds.length, 1);

        // JSON export/restore parity including episodeVectors + muted preservation vs migrate clearing muted
        const backup = plain(await L.Memory.exportBackup({ includeDormant: false }));
        assert.ok(backup.records.length >= 2);
        backup.records[0].muted = true;
        backup.episodes = [{
            id: 'ep_test_1',
            seq: 1,
            turnIds: [backup.records[0].id],
            origin: 'live',
            muted: true,
            favorite: true,
            locked: true,
            packet: { source: 'llm', s: '에피소드 1 요약', loc: '성문', time: '', cal: '', cast: [], resolved: [], axes: { E: [], W: [], N: [], P: [] } }
        }];
        backup.episodeVectors = { ep_test_1: { q8: [12, 24, 36, 48], scale: 1, dim: 4, profileKey: 'mock' } };

        const restoreRes = plain(await L.Memory.importBackup(backup, 'restore', {}));
        assert.strictEqual(restoreRes.ok, true);
        assert.strictEqual(restoreRes.mode, 'restore');
        assert.strictEqual(restoreRes.imported, backup.records.length);
        assert.strictEqual(restoreRes.importedRecords, backup.records.length);
        assert.strictEqual(restoreRes.importedEpisodes, 1);

        const scope = await L.Memory.resolveScope(false);
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
        assert.strictEqual(store.recordsById.get(backup.records[0].id).muted, true, 'restore preserves record muted');
        assert.strictEqual(store.episodesById.get('ep_test_1').muted, true, 'restore preserves episode muted');
        assert.deepStrictEqual(plain(store.episodeVectorsById.get('ep_test_1').q8), [12, 24, 36, 48], 'episodeVectors restored');

        const migBackup = {
            schema: 'libra.mem.backup.v1',
            records: [{
                id: 'mig_turn_1',
                turnIdx: 1,
                muted: true,
                favorite: true,
                cleanU: '이전 채팅 질문',
                cleanA: '이전 채팅 응답',
                packet: { source: 'llm', s: '이어받은 기억 1', loc: '항구', time: '', cal: '', cast: [], resolved: [], axes: { E: [], W: [], N: [], P: [] } }
            }],
            episodes: [{
                id: 'ep_mig_1',
                seq: 2,
                turnIds: ['mig_turn_1'],
                muted: true,
                packet: { source: 'llm', s: '이어받은 에피소드', loc: '항구', time: '', cal: '', cast: [], resolved: [], axes: { E: [], W: [], N: [], P: [] } }
            }],
            episodeVectors: { ep_mig_1: { q8: [5, 10, 15, 20], scale: 1, dim: 4, profileKey: 'mock' } }
        };
        const migRes = plain(await L.Memory.importBackup(migBackup, 'migrate', {}));
        assert.strictEqual(migRes.mode, 'migrate');
        assert.strictEqual(migRes.importedRecords, 1);
        assert.strictEqual(migRes.importedEpisodes, 1);
        assert.strictEqual(store.recordsById.get('mig_turn_1').origin, 'inherited');
        assert.strictEqual(store.recordsById.get('mig_turn_1').muted, false, 'migrate clears record muted');
        assert.strictEqual(store.episodesById.get('ep_mig_1').muted, false, 'migrate clears episode muted');
        assert.deepStrictEqual(plain(store.episodeVectorsById.get('ep_mig_1').q8), [5, 10, 15, 20], 'migrate restores episodeVectors');

        // Hub UI renders export, migrate (이어받기), and restore (복원) buttons inside 기억 설정
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'memory' });
        await gui._act('mem-settings-toggle');
        const html = gui._root().innerHTML;
        assert.ok(html.includes('data-action="mem-export"') && html.includes('data-action="mem-import"') && html.includes('data-action="mem-restore"'), 'Hub backup buttons rendered');
        gui.close();
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('41. Unified sub-plugin & global settings backup/restore via LibraLink (IPC scoped + settings without API keys)', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Memory.syncNow({ excludeRecentTurns: 0 });

        host.install(ENTITY);
        host.install(LORE);
        await waitFor(() => linkedIds(host).includes('libra.entity.core') && linkedIds(host).includes('libra.lore.reranker'), 6000, 'extensions linked');

        const S = 'chat-main-01';
        const entityApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const loreApi = host.sandboxOf('libra_lore_reranker').LIBRA_LoreRerankerAPI;
        await entityApi.whenIdle(5000);

        // Populate scoped extension data + global settings + global extension state
        await entityApi.addEntity(S, { name: '세라핀', mood: '결의', coreMind: '진실을 밝힌다' });
        await loreApi.setPin('l-guild', 'force_on', { scopeId: S });
        await kernelOf(host).updateSettings('libra.lore.reranker', { maxEntries: 9 });
        await kernelOf(host).setEnabled('libra.lore.reranker', false);

        // 1) Chat backup automatically includes connected extensions' scoped data
        const backup = plain(await L.Memory.exportBackup({}));
        assert.ok(backup.extensions && backup.extensions['libra.entity.core']?.scoped, 'entity core scoped data exported');
        assert.ok(backup.extensions['libra.lore.reranker']?.scoped, 'lore reranker scoped data exported');

        // Wipe scoped keys + add an extra key + reload Entity Core so RAM caches start empty (with temp state populated)
        for (const k of [...host.storageMap.keys()]) {
            if (k.includes(`libra:ext:v2:libra.entity.core:${S}:`) || k.includes(`libra:ext:v2:libra.lore.reranker:${S}:`)) {
                host.storageMap.delete(k);
            }
        }
        await loreApi.setPin('l-extra-temp', 'force_on', { scopeId: S });
        host.unload('libra_entity_core');
        await waitFor(() => !linkedIds(host).includes('libra.entity.core'), 4000, 'entity core disconnected');
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core relinked');
        const entityApiFresh = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        await entityApiFresh.whenIdle(5000);
        assert.ok(!plain(await entityApiFresh.getState(S)).entities['세라핀'], 'manual entity wiped before restore');

        // Include one unloaded extension entry to ensure safe skip reporting
        backup.extensions['community.missing.ext'] = { name: 'Missing Ext', scoped: { foo: 1 } };
        const restoreRes = plain(await L.Memory.importBackup(backup, 'restore', {}));
        assert.strictEqual(restoreRes.ok, true);
        assert.ok(restoreRes.extensions && restoreRes.extensions.restoredExtensions >= 2, JSON.stringify(restoreRes));
        assert.ok(restoreRes.extensions.skipped.some(s => s.id === 'community.missing.ext' && s.reason === 'not_loaded'), 'unloaded ext safely skipped');

        // Both extensions reflect restored data immediately (cache invalidated + extra stale key removed)
        const restoredEntity = plain(await entityApiFresh.getState(S)).entities['세라핀'];
        assert.ok(restoredEntity && restoredEntity.profile?.coreMind === '진실을 밝힌다', 'Entity Core manual entity restored & cache invalidated');
        const restoredPins = plain(await loreApi.getPins({ scopeId: S }));
        assert.strictEqual(restoredPins['l-guild'], 'force_on', 'Lore Reranker pin restored');
        assert.strictEqual(restoredPins['l-extra-temp'], undefined, 'restore mode removes stale keys not in backup');

        // 2) Global settings & extension profile backup strips API keys and preserves current device keys on import
        const origKey = L._internal.CORE_CONFIG.llm.key;
        assert.ok(origKey && origKey.length > 0);
        const gBackup = plain(await L.Memory.exportGlobalBackup({}));
        assert.strictEqual(gBackup.schema, 'libra.settings.backup.v1');
        assert.strictEqual(gBackup.coreConfig.llm.key, '', 'API key stripped from global export');
        assert.strictEqual(gBackup.extensions['libra.lore.reranker'].enabled, false);
        assert.strictEqual(gBackup.extensions['libra.lore.reranker'].settings.maxEntries, 9);

        // Mutate settings and restore from global backup
        await kernelOf(host).updateSettings('libra.lore.reranker', { maxEntries: 3 });
        await kernelOf(host).setEnabled('libra.lore.reranker', true);
        const gRestoreRes = plain(await L.Memory.importGlobalBackup(gBackup, {}));
        assert.strictEqual(gRestoreRes.ok, true);
        assert.strictEqual(L._internal.CORE_CONFIG.llm.key, origKey, 'existing API key preserved when backup has blank key');
        assert.strictEqual(kernelOf(host).isEnabled('libra.lore.reranker'), false, 'extension enabled state restored');
        assert.strictEqual(kernelOf(host).getSettings('libra.lore.reranker').maxEntries, 9, 'extension settings restored');

        // 3) Hub 기억 설정 UI shows global backup controls
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'memory' });
        await gui._act('mem-settings-toggle');
        const html = gui._root().innerHTML;
        assert.ok(html.includes('data-action="cfg-export"') && html.includes('data-action="cfg-import"'), 'Hub global backup buttons rendered');
        gui.close();
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('42. Voice Director: RisuStand Voice API port (5 providers, 7 presets, Fish/OpenAI synthesis, discovery, LRU cache & separate Voice key)', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(VOICE);
        await waitFor(() => linkedIds(host).includes('libra.voice.director'), 6000, 'voice director linked');
        const api = host.sandboxOf('libra_voice_director').LIBRA_VoiceDirectorAPI;

        // 1) Config normalization, 7 presets, model specs, and S1 tag sanitization ported from RisuStand
        assert.strictEqual(api.ENDPOINT_PRESETS.length, 7);
        assert.strictEqual(api.OPENAI_BUILTIN_VOICES.length, 11);
        assert.strictEqual(api.QWEN_BUILTIN_VOICES.length, 9);
        assert.strictEqual(api.normalizeTtsEndpointUrl('127.0.0.1:8080', 'fish_local'), 'http://127.0.0.1:8080/v1/tts');
        assert.strictEqual(api.normalizeTtsEndpointUrl('127.0.0.1:8881/v1', 'openai_compat_local'), 'http://127.0.0.1:8881/v1/audio/speech');
        assert.strictEqual(api.resolveSpeechModelSpec({ provider: 'fish_local', model: 's2-pro', fishTagStyle: 'brackets' }).id, 'fish_s2');
        assert.strictEqual(api.resolveSpeechModelSpec({ provider: 'fish_local', model: 's1', fishTagStyle: 'brackets' }).id, 'fish_s1');
        assert.strictEqual(api.resolveSpeechModelSpec({ provider: 'openai_compat_cloud' }).id, 'openai_tts');
        assert.strictEqual(api.resolveSpeechModelSpec({ provider: 'openai_compat_local' }).id, 'qwen3_tts');
        assert.strictEqual(api.formatFishTaggedText('안녕', ['playful'], 'brackets'), '[playful] 안녕');
        assert.strictEqual(api.formatFishTaggedText('안녕', ['joyful'], 'parens'), '(joyful) 안녕');
        assert.strictEqual(api.sanitizeModelToneTag('[happy]', api.resolveSpeechModelSpec({ provider: 'fish_local', model: 's1' })), 'joyful');

        // 2) Separate Voice API key is isolated from LIBRA Core LLM key
        await api.setVoiceApiConfig({
            provider: 'fish_cloud',
            apiUrl: 'https://api.fish.audio/v1/tts',
            apiKey: 'fish-secret-9999',
            model: 's2-pro',
            fishTagStyle: 'brackets',
            format: 'mp3'
        });
        const maskedCfg = plain(await api.getVoiceApiConfig());
        assert.strictEqual(maskedCfg.provider, 'fish_cloud');
        assert.strictEqual(maskedCfg.hasApiKey, true);
        assert.strictEqual(maskedCfg.apiKey, '••••9999');
        assert.notStrictEqual(L._internal.CORE_CONFIG.llm.key, 'fish-secret-9999', 'Voice API key stays separate from Core LLM key');

        // 3) Fish Speech discovery & HTTP synthesis + LRU audio cache
        await api.setVoiceProfile('에리스', { voiceName: 'ref_eris_1', rate: 1.1 }, { scopeId: 'chat-main-01' });
        const fishCallsBefore = host.nativeFetchCalls.length;
        const synth1 = await api.synthesizeSegment({ kind: 'dialogue', speaker: '에리스', emotion: '장난', text: '자정 전까지 열어야 해' }, { scopeId: 'chat-main-01' });
        assert.strictEqual(synth1.ok, true);
        assert.strictEqual(synth1.mime, 'audio/mpeg');
        assert.strictEqual(synth1.cacheHit, false);
        const fishReq = host.nativeFetchCalls.slice(fishCallsBefore).find(c => String(c.url).includes('/v1/tts'));
        assert.ok(fishReq, 'sent Fish /v1/tts request');
        assert.strictEqual(fishReq.init.headers.Authorization, 'Bearer fish-secret-9999');
        const fishBody = JSON.parse(fishReq.init.body);
        assert.strictEqual(fishBody.reference_id, 'ref_eris_1');
        assert.ok(fishBody.text.startsWith('[playful] '), fishBody.text);

        const synth2 = await api.synthesizeSegment({ kind: 'dialogue', speaker: '에리스', emotion: '장난', text: '자정 전까지 열어야 해' }, { scopeId: 'chat-main-01' });
        assert.strictEqual(synth2.cacheHit, true, 'LRU cache hit on repeat synthesis');

        // 4) Qwen3 / OpenAI compat local discovery + binary WAV synthesis + readLatestTurn
        await api.setVoiceApiConfig({ provider: 'openai_compat_local', apiUrl: 'http://127.0.0.1:8881/v1/audio/speech', model: 'tts-1', format: 'wav' });
        const disc = plain(await api.discoverModelsAndVoices());
        assert.ok(disc.discoveredVoices.some(v => v.id === 'Sohee') && disc.discoveredVoices.some(v => v.id === 'Ryan'), 'Qwen3 builtin & server voices loaded');
        const readRes = plain(await api.readLatestTurn({ scopeId: 'chat-main-01' }));
        assert.strictEqual(readRes.ok, true, JSON.stringify(readRes));
        assert.strictEqual(readRes.mode, 'http');
        assert.ok(readRes.synthesized >= 1);

        // 5) Studio UI 3rd tab (보이스 API 설정) & preset apply
        const ui = await kernelOf(host).openUiApp('libra.voice.director', { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_voice_director').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        await overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-tab]' ? { getAttribute: () => 'api', dataset: {} } : null) } });
        assert.ok(overlay.innerHTML.includes('RisuStand 보이스 프리셋 빠른 적용') && overlay.innerHTML.includes('data-ext-action="vd-apply-preset"') && overlay.innerHTML.includes('data-ext-action="vd-discover"'), 'Voice API settings tab rendered');
        host.unload('libra_voice_director');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('43. Unified Book Floating Bar & 3D Book-Page-Flip Launchpad (LibraDock IPC + Drag + Book Page Flip + Voice Quick Read)', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(VOICE);
        host.install(THEME);
        await waitFor(() => linkedIds(host).includes('libra.voice.director') && linkedIds(host).includes('libra.theme.studio'), 6000, 'voice & theme extensions linked');

        // Switch Voice Director to local Fish TTS so quick-read runs over HTTP without needing browser speechSynthesis
        const voiceApi = host.sandboxOf('libra_voice_director').LIBRA_VoiceDirectorAPI;
        await voiceApi.setVoiceApiConfig({ provider: 'fish_local', apiUrl: 'http://127.0.0.1:8080/v1/tts', model: 's2-pro' });

        // 1) Floating book dock mounted on host getRootDocument with Voice quick-read bar button
        const coreDoc = host.plugins.get(CORE_NAME).doc;
        await waitFor(() => {
            const rootEl = coreDoc.getElementById('libra-book-dock-root');
            return rootEl && coreDoc.getElementById('libra-book-dock-style') && rootEl.children.some(c => c.getAttribute('data-dock-ext') === 'libra.voice.director');
        }, 3000, 'book dock bar mounted with Voice button');
        const barEl = coreDoc.getElementById('libra-book-dock-root');
        const styleEl = coreDoc.getElementById('libra-book-dock-style');
        assert.strictEqual(barEl.getAttribute('x-libra-book-dock'), 'root');
        const barStyle = String(barEl.getAttribute('style'));
        assert.ok(barStyle.includes('position:fixed') && barStyle.includes('z-index:9940'), 'inline style applied for SafeElement');
        assert.ok(barStyle.includes('contain:layout style paint') && !barStyle.includes('backdrop-filter'), 'floating bar uses paint containment without backdrop-filter blur');
        assert.ok(!String(styleEl.textContent || '').includes('backdrop-filter'), 'host stylesheet avoids backdrop-filter');
        assert.strictEqual(coreDoc.listenerCount('pointermove'), 0, 'no idle host pointermove IPC listener');
        assert.strictEqual(coreDoc.listenerCount('pointerup'), 0, 'no idle host pointerup listener');
        assert.strictEqual(L.BookDock.getState().mounted, true);
        const btnTexts = barEl.children.map(c => c.textContent);
        assert.ok(btnTexts.some(t => t.includes('📖 책장')), JSON.stringify(btnTexts));
        assert.ok(btnTexts.some(t => t.includes('읽기')), 'Voice Director read-latest button sits on Unified Floating Bar');

        // 2) Move floating bar in-place (API + no-op refresh + drag grip lazy listeners & coalescing) and verify persistence
        await L.BookDock.setPosition(140, 90);
        assert.deepStrictEqual(plain(L.BookDock.getState().pos), { x: 140, y: 90 });
        assert.strictEqual(coreDoc.getElementById('libra-book-dock-root'), barEl, 'setPosition updates bar in-place without DOM teardown');
        assert.ok(String(barEl.getAttribute('style')).includes('translate3d(140px,90px,0)'));
        await L.BookDock.refresh();
        assert.strictEqual(coreDoc.getElementById('libra-book-dock-root'), barEl, 'unchanged refresh skips DOM rebuild');

        const gripEl = barEl.children[0];
        assert.ok(gripEl && gripEl.getAttribute('class') === 'lb-dock-grip', 'drag grip present');
        await gripEl.dispatch('pointerdown', { clientX: 100, clientY: 100 });
        assert.strictEqual(coreDoc.listenerCount('pointermove'), 1, 'drag attaches pointermove lazily');
        assert.strictEqual(coreDoc.listenerCount('pointerup'), 1, 'drag attaches pointerup lazily');
        await coreDoc.dispatch('pointermove', { clientX: 185, clientY: 155 });
        await new Promise(r => setTimeout(r, 15));
        const activeDragStyle = String(barEl.getAttribute('style'));
        assert.ok(activeDragStyle.includes('transition:transform 48ms linear') && activeDragStyle.includes('will-change:transform'), 'active drag enables compositor transform interpolation');
        await coreDoc.dispatch('pointerup', { clientX: 185, clientY: 155 });
        assert.strictEqual(coreDoc.listenerCount('pointermove'), 0, 'drag detaches pointermove on release');
        assert.strictEqual(coreDoc.listenerCount('pointerup'), 0, 'drag detaches pointerup on release');
        assert.deepStrictEqual(plain(L.BookDock.getState().pos), { x: 225, y: 145 }, 'drag persists coalesced final coordinates');
        const postDragStyle = String(barEl.getAttribute('style'));
        assert.ok(postDragStyle.includes('translate3d(225px,145px,0)') && !postDragStyle.includes('will-change:transform') && !postDragStyle.includes('transition:transform'), 'final dragged transform persisted without idle will-change/transition');

        // 2b) Minimize into single tiny circular icon (32x32), drag while minimized (suppressing click), then click to expand back
        const minBtn = barEl.children.find(c => c.getAttribute('class') === 'lb-dock-fold');
        assert.ok(minBtn, 'minimize fold button present');
        await minBtn.dispatch('click', {});
        await waitFor(() => {
            const el = coreDoc.getElementById('libra-book-dock-root');
            return L.BookDock.getState().minimized === true && el && el.children.length === 1 && el.children[0].getAttribute('class') === 'lb-dock-mini';
        }, 2000, 'book dock enters single-icon minimized state');
        const miniBar = coreDoc.getElementById('libra-book-dock-root');
        assert.ok(miniBar && miniBar.children.length === 1, 'minimized dock renders only one tiny icon');
        const miniBtn = miniBar.children[0];
        assert.strictEqual(miniBtn.getAttribute('class'), 'lb-dock-mini');
        assert.strictEqual(miniBtn.textContent, '📖');
        const miniStyle = String(miniBar.getAttribute('style'));
        assert.ok(miniStyle.includes('width:32px;height:32px') && miniStyle.includes('border-radius:999px'), 'minimized dock uses 32x32 pill dimensions');

        await miniBtn.dispatch('pointerdown', { clientX: 200, clientY: 200 });
        await coreDoc.dispatch('pointermove', { clientX: 240, clientY: 230 });
        await new Promise(r => setTimeout(r, 15));
        await coreDoc.dispatch('pointerup', { clientX: 240, clientY: 230 });
        await miniBtn.dispatch('click', {});
        await waitFor(() => L.BookDock.getState().pos?.x === 265 && L.BookDock.getState().pos?.y === 175, 2000, 'minimized icon drags cleanly');
        assert.strictEqual(L.BookDock.getState().minimized, true, 'post-drag click suppressed so minimized state stays');

        await new Promise(r => setTimeout(r, 270));
        await miniBtn.dispatch('click', {});
        await waitFor(() => {
            const el = coreDoc.getElementById('libra-book-dock-root');
            return L.BookDock.getState().minimized === false && el && el.children.some(c => c.textContent.includes('📖 책장'));
        }, 2000, 'clicking tiny minimized icon expands bar back');
        const restoredBar = coreDoc.getElementById('libra-book-dock-root');
        assert.ok(restoredBar.children.some(c => c.textContent.includes('📖 책장')), 'expanded floating bar restored');

        // 3) Trigger Voice Director 1-click read right from the Unified Floating Bar button via IPC!
        const ttsCallsBefore = host.nativeFetchCalls.filter(c => String(c.url).includes('/v1/tts')).length;
        const dockReadBtn = coreDoc.getElementById('libra-book-dock-root').children.find(c => c.getAttribute('data-dock-ext') === 'libra.voice.director');
        assert.ok(dockReadBtn, 'voice bar DOM button present');
        await dockReadBtn.dispatch('click', {});
        await waitFor(() => host.nativeFetchCalls.filter(c => String(c.url).includes('/v1/tts')).length > ttsCallsBefore, 4000, 'clicking floating bar read button synthesized real TTS audio');

        // 4) Open 3D Book-Page-Flip Launchpad, register extra sub-plugin buttons to test multi-spread book page flip
        for (let i = 1; i <= 8; i += 1) {
            await kernelOf(host).define({ id: `test.book.slot.${i}`, name: `Book Slot ${i}`, capabilities: ['ui:slot'] }, (sdk) => {
                sdk.ui.registerDockButton({ id: `act-${i}`, placement: 'launchpad', icon: '📘', label: `책장 액션 ${i}`, category: '유틸', order: 60 + i, onClick: () => ({ ok: true }) });
                return {};
            });
        }
        const lpOpen = plain(await L.BookDock.openLaunchpad());
        assert.strictEqual(lpOpen.ok, true);
        assert.ok(lpOpen.totalSpreads >= 2, 'multi-spread book generated for many sub-plugin buttons');
        const lpEl = coreDoc.getElementById('libra-book-launchpad');
        assert.ok(lpEl, 'book launchpad overlay mounted');
        assert.ok(!lpEl.innerHTML.includes('backdrop-filter'), 'launchpad avoids backdrop-filter blur behind 3D flip');
        assert.ok(lpEl.innerHTML.includes('LIBRA 서재') && lpEl.innerHTML.includes('3대 확장 코어') && lpEl.innerHTML.includes('lbBookOpen'), 'book cover & left spread rendered');
        assert.ok(lpEl.innerHTML.includes('스텔스 모드 전환') && lpEl.innerHTML.includes('data-book-pin="libra.theme.studio:toggle-stealth"'), 'Theme Studio dock button & pin rendered');

        // Flip page next -> verify 3D page-turn leaf CSS & spread 2 content -> flip prev back
        assert.strictEqual(L.BookDock.flipSpread('next'), true);
        assert.strictEqual(L.BookDock.getState().spread, 1);
        assert.ok(lpEl.innerHTML.includes('lb-book-leaf is-next') && lpEl.innerHTML.includes('Spread 2 / '), 'book page flip next animation & spread 2');
        await coreDoc.dispatchKey('ArrowLeft');
        assert.strictEqual(L.BookDock.getState().spread, 0, 'ArrowLeft flips back to spread 1');

        // Toggle pin on Theme Studio action to promote it onto the floating bar
        await lpEl.dispatch('click', { target: { closest: sel => (sel === '[data-book-pin]' ? { getAttribute: () => 'libra.theme.studio:toggle-stealth' } : null) } });
        assert.ok(L.BookDock.getState().pinnedKeys.includes('libra.theme.studio:toggle-stealth'));
        await waitFor(() => coreDoc.getElementById('libra-book-dock-root').children.some(c => c.getAttribute('data-dock-id') === 'toggle-stealth'), 2000, 'pinned Theme button promoted to floating bar');

        // Reset position & verify core unload removes dock & launchpad cleanly
        await L.BookDock.resetPosition();
        assert.strictEqual(L.BookDock.getState().pos, null);
        host.unload(CORE_NAME);
        await waitFor(() => !coreDoc.getElementById('libra-book-dock-root') && !coreDoc.getElementById('libra-book-dock-style') && !coreDoc.getElementById('libra-book-launchpad'), 2000, 'book dock cleaned up on core unload');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('44. ARAYA Context Cutter: token threshold trim, onlyMemorized & tool protection, cache TTL freeze, recall eligibility, reset & Hub UI', async () => {
        const host = configuredHost();
        const mkTurnMsgs = (n, hangulRepeat, tailNote = '') => ([
            { role: 'user', chatId: `cut-u-${n}`, data: `턴${n}유저행동 `.repeat(hangulRepeat) + tailNote },
            { role: 'char', chatId: `cut-a-${n}`, data: `턴${n}응답서사 `.repeat(hangulRepeat) + tailNote }
        ]);
        host.mockChar.chats[0].message = [
            ...mkTurnMsgs(1, 120, '첫번째턴비밀열쇠단서'),
            ...mkTurnMsgs(2, 365, '미요약보존턴단서'),
            ...mkTurnMsgs(3, 120, '세번째턴기억된단서'),
            ...mkTurnMsgs(4, 35),
            ...mkTurnMsgs(5, 35),
            ...mkTurnMsgs(6, 35)
        ];
        const L = await bootCore(host);
        await L.Memory.syncNow({ forceAll: true, maxTurns: 10, excludeRecentTurns: 0 });
        await L.Config.update({
            memory: {
                excludeRecentTurns: 6,
                autoSummarize: false,
                contextCutterEnabled: true,
                contextCutterMaxTokens: 4000,
                contextCutterTrimPercent: 30,
                contextCutterPreserveMessages: 6,
                contextCutterOnlyMemorized: true,
                contextCutterCacheTtlSec: 300
            }
        });

        const scope = await L.Memory.resolveScope(false);
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
        // Mark Turn 2 unmemorized to verify onlyMemorized protects it while memorized turns 1 & 3 are cut
        const rec2 = L.DbMemoryEngine.getActiveRecords(store).find(r => Array.isArray(r.msgChatIds) && r.msgChatIds.includes('cut-u-2'));
        assert.ok(rec2, 'turn 2 record exists');
        rec2.packet = null;
        await L.DbMemoryEngine.saveChatStore(store, scope.label);

        const chatMsgs = host.mockChar.chats[0].message;
        const reqMessages = [
            { role: 'system', content: 'SYSTEM_CORE_PROMPT' },
            { role: 'user', memo: chatMsgs[0].chatId, content: chatMsgs[0].data },
            { role: 'assistant', memo: chatMsgs[1].chatId, content: chatMsgs[1].data },
            { role: 'tool', memo: 'cut-tool-1', content: '도구호출결과 '.repeat(4) },
            ...chatMsgs.slice(2).map(m => ({ role: m.role === 'char' ? 'assistant' : 'user', memo: m.chatId, content: m.data }))
        ];

        const out = await host.runBeforeRequest(reqMessages, 'model');
        const outMemos = new Set(out.map(m => m.memo).filter(Boolean));
        assert.ok(out.some(m => m.role === 'system' && m.content === 'SYSTEM_CORE_PROMPT'), 'system message preserved');
        assert.ok(!outMemos.has('cut-u-1') && !outMemos.has('cut-a-1'), 'memorized older Turn 1 cut from outgoing request');
        assert.ok(!outMemos.has('cut-u-3') && !outMemos.has('cut-a-3'), 'memorized older Turn 3 cut from outgoing request');
        assert.ok(outMemos.has('cut-u-2') && outMemos.has('cut-a-2'), 'unmemorized Turn 2 protected by onlyMemorized');
        assert.ok(outMemos.has('cut-tool-1'), 'tool message protected');
        for (const k of ['cut-u-4', 'cut-a-4', 'cut-u-5', 'cut-a-5', 'cut-u-6', 'cut-a-6']) {
            assert.ok(outMemos.has(k), `recent message ${k} preserved`);
        }
        assert.strictEqual(L._internal.MemoryState.lastInjection.cutIndex, 2, 'contiguous prefix stops at unmemorized turn 2');
        assert.strictEqual(L._internal.MemoryState.lastInjection.omittedCount, 4);
        assert.strictEqual(store.manifest.cutter.omittedCount, 4);

        // Cut turns become eligible for recall even though excludeRecentTurns=6 would normally hide all 6 turns
        const status = await L.Memory.getStatus();
        assert.strictEqual(status.cutter.omittedCount, 4);
        const injText = out.filter(m => m.role === 'system').map(m => m.content).join('\n');
        assert.ok(injText.includes('첫번째턴비밀열쇠단서') || Number(L._internal.MemoryState.lastInjection.memoryChars || 0) > 0, 'cut turn 1 eligible for memory recall despite excludeRecentTurns=6');

        // OOC @기억 read-only query does not mutate store.manifest.cutter
        const prevCutterJson = JSON.stringify(store.manifest.cutter);
        await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '@기억 첫번째턴비밀열쇠단서' }], 'model');
        assert.strictEqual(JSON.stringify(store.manifest.cutter), prevCutterJson, 'OOC read-only preserves cutter state');

        // Prompt cache TTL freeze: add extra un-cut memorized turn keeping kept <= hardCap (4600), verify cacheFrozen=true inside TTL then unfreezes past TTL
        rec2.packet = { v: 1, s: '둘째턴요약완료', cast: [], loc: '', time: '', axes: { E: [], W: [], N: [], P: [] }, partial: false };
        const t0 = Number(store.manifest.cutter.lastAt || Date.now());
        const frozenEval = await L.DbMemoryEngine.evaluateContextCut(store, host.mockChar.chats[0], reqMessages, L._internal.CORE_CONFIG.memory, { now: t0 + 5000 });
        assert.strictEqual(frozenEval.cacheFrozen, true, 'cacheFrozen activates within TTL when <= hardCap');
        assert.strictEqual(frozenEval.omittedCount, 4, 'removedIds stay frozen during cache TTL');

        const thawedEval = await L.DbMemoryEngine.evaluateContextCut(store, host.mockChar.chats[0], reqMessages, L._internal.CORE_CONFIG.memory, { now: t0 + 350000 });
        assert.strictEqual(thawedEval.cacheFrozen, false, 'past TTL allows new cut pass');
        assert.ok(thawedEval.omittedCount >= 5 && thawedEval.cutIndex >= 3 && thawedEval.removedSet.has('cut-u-2'), 'memorized Turn 2 cut after cache TTL expiry');

        // Reset cut restores full state
        const resetRes = await L.Memory.resetContextCut();
        assert.strictEqual(resetRes.cutIndex, -1);
        assert.strictEqual(resetRes.omittedCount, 0);

        // Hub Memory Settings UI shows Context Cutter controls
        await L.GUI.open('memory');
        await L._internal.LibraGUI._act('mem-settings-toggle');
        const root = L._internal.LibraGUI._root();
        assert.ok(
            root.innerHTML.includes('컨텍스트 커터')
            && root.innerHTML.includes('memory.contextCutterMaxTokens')
            && root.innerHTML.includes('memory.contextCutterCacheTtlSec')
            && root.innerHTML.includes('data-action="mem-reset-cut"'),
            'Hub memory settings renders Context Cutter controls'
        );
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('45. ARAYA full port: sourceRules engine, Light CBS & RisuAI editprocess regex, inline packet mode, custom Story Clock, footer/hook post-processing & Hub UI', async () => {
        const host = configuredHost();
        const L = await bootCore(host);

        // 1) Full SourceFilter rules engine (sourceTags -> ignoredTags -> unwrapTags -> controls + conflict guard + scanChat)
        const rules = L.SourceFilter.normalizeRules({
            version: 1,
            sourceTags: ['story'],
            ignoredTags: ['status', { open: '[[MEMO]]', close: '[[/MEMO]]' }],
            unwrapTags: ['narration'],
            controls: ['html-comment', 'lbdata']
        });
        const sample = '머리글<story><narration>에리스가 열쇠를 들었다.</narration><status>HP:99</status>[[MEMO]]비밀메모[[/MEMO]]<!-- hidden -->[LBDATA START]x=1[LBDATA END]<lb-xnai>삽화설명{{inlay::k1}}</lb-xnai></story>꼬리글';
        const proj = L.SourceFilter.project(sample, rules);
        assert.ok(proj.text.includes('에리스가 열쇠를 들었다.'), 'sourceTags + unwrapTags preserves inner story prose');
        assert.ok(!proj.text.includes('<narration>') && !proj.text.includes('HP:99') && !proj.text.includes('비밀메모') && !proj.text.includes('hidden') && !proj.text.includes('x=1'), 'ignored/unwrap/controls applied in order');
        assert.ok(!proj.text.includes('머리글') && !proj.text.includes('꼬리글'), 'outside sourceTags excluded');
        assert.throws(() => L.SourceFilter.normalizeRules({ version: 1, ignoredTags: ['status'], unwrapTags: ['status'], sourceTags: [], controls: [] }), /SOURCE_RULES_CONFLICT/);
        const unclosed = L.SourceFilter.project('<status>제거대상</status>\n<status>미닫힘', { version: 1, ignoredTags: ['status'], unwrapTags: [], sourceTags: [], controls: [] });
        assert.ok(!unclosed.text.includes('제거대상') && unclosed.text.includes('<status>미닫힘') && unclosed.warnings.length > 0, 'unclosed tag preserved with warning while balanced pair removed');
        const scanned = plain(L.SourceFilter.scanChat(['본문 <custom_hud>1</custom_hud> <!-- c --> [LBDATA START]a[LBDATA END]'], L.SourceFilter.defaultRules()));
        assert.ok(scanned.some(x => x.name === 'custom_hud') && scanned.some(x => x.name === '@html-comment' && x.action === 'ignoredTags'));

        // 2) Light CBS + RisuAI editprocess regex runner (with order, case-insensitive, capture group, toggleRegex)
        const cbsOut = L.DbMemoryEngine.evalLightCbs('{{#if {{equal::{{getvar::flag}}::on}}}}{{user}}->{{char}}{{/if}}', { chatVars: { flag: 'on' }, personaName: '서지훈', charName: '에리스' });
        assert.strictEqual(cbsOut, '서지훈->에리스');
        const rxOut = L.DbMemoryEngine.runRegexScripts('editprocess', 'HUD [debug: abc]', [
            { comment: 'strip debug', type: 'editprocess', in: '\\[debug:\\s*(\\w+)\\]', out: '($1)', ableFlag: true, flag: '<ignore_case>' }
        ]);
        assert.strictEqual(rxOut, 'HUD (abc)');

        // 3) Inline Packet Mode + Legacy HAYAKU cleanup + Footer contract reconciliation + Transient Hook Pruning + Story Clock Custom Calendar
        await L.Config.update({
            memory: {
                excludeRecentTurns: 0,
                packetMode: 'inline',
                packetLang: 'ko',
                cleanContextPackets: true,
                cleanLegacyHayakuPackets: true,
                postPruneStaleHooks: true,
                postReconcileFooter: true,
                storyCalendar: '황제력|월:30x12|요일:빛,불,물'
            }
        });
        host.mockChar.chats[0].message = [
            {
                role: 'user', chatId: 'inl-u-1',
                data: '에리스가 황실 시계탑으로 향했다.'
            },
            {
                role: 'char', chatId: 'inl-a-1',
                data: '황제력 412년 3월 1일 밤, 에리스가 시계탑 문을 열었다.\n<!-- LIBRA_PKT\nS: 에리스가 황제력 412년 3월 1일 밤 시계탑에 도착했다.\nLOC: 황실 시계탑 | TIME: 412년 3월 1일 밤 | CAST: 에리스\nP: 답변 대기 | 상대의 응답 대기\nP: 비밀 계약 | 자정까지 종탑 문 개방\n-->'
            },
            {
                role: 'user', chatId: 'inl-u-2',
                data: '다음 날 아침 계단을 오른다.'
            },
            {
                role: 'char', chatId: 'inl-a-2',
                data: '다음 날 아침 햇살이 비췄다.\n<!-- LIBRA_PKT\nS: 다음 날 아침 에리스가 계단을 올랐다.\nLOC: 시계탑 계단 | TIME: 다음 날 아침 | CAST: 에리스\n-->'
            },
            {
                role: 'user', chatId: 'inl-u-3',
                data: '종탑 꼭대기를 살핀다.'
            },
            {
                role: 'char', chatId: 'inl-a-3',
                data: '꼭대기에는 톱니바퀴가 멈춰 있었다.\n<!-- LIBRA_PKT\nS: 종탑 꼭대기의 정지된 톱니바퀴를 발견했다.\nLOC: 종탑 정상 | TIME: 같은 날 낮 | CAST: 에리스\n-->'
            },
            {
                role: 'user', chatId: 'inl-u-4',
                data: '태엽을 감아 본다.'
            },
            {
                role: 'char', chatId: 'inl-a-4',
                data: '태엽이 묵직하게 돌아갔다.\n<!-- LIBRA_PKT\nS: 정지된 태엽을 감아 가동했다.\nLOC: 종탑 정상 | TIME: 같은 날 오후 | CAST: 에리스\n-->'
            }
        ];

        const llmCallsBefore = host.nativeFetchCalls.filter(c => String(c.url).includes('/chat/completions')).length;
        const syncRes = await L.Memory.syncNow({ forceAll: true, excludeRecentTurns: 0 });
        const llmCallsAfter = host.nativeFetchCalls.filter(c => String(c.url).includes('/chat/completions')).length;
        assert.strictEqual(syncRes.summarizedL0, 0, 'inline packet turns need zero separate L0 LLM calls');
        assert.strictEqual(llmCallsAfter, llmCallsBefore, 'no chat completion call fired for already-inlined turns');

        const scope = await L.Memory.resolveScope(false);
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
        const recs = L.DbMemoryEngine.getActiveRecords(store);
        assert.strictEqual(recs.length, 4);
        assert.strictEqual(recs[0].packet.source, 'inline');
        assert.ok(recs[1].computedTime?.display?.includes('412년') && recs[1].computedTime?.weekday, 'custom calendar + weekday propagated to Turn 2');

        // Apply per-chat editprocess regex without losing inline L0 packets
        const rxSet = await L.Memory.setChatRegex([{ comment: 'mask tag', type: 'editprocess', in: '황실 시계탑', out: '중앙 시계탑', ableFlag: true, flag: 'g' }]);
        assert.strictEqual(rxSet.count, 1);
        assert.ok(L.DbMemoryEngine.getActiveRecords(store)[0].cleanA !== undefined && L.DbMemoryEngine.getActiveRecords(store)[0].packet.source === 'inline');

        // beforeRequest in inline mode: strips stale packets & legacy HAYAKU, injects [LIBRA_PACKET_GUIDE], reconciles Leave footer, prunes 3-turn-old transient P hook
        const reqOut = await host.runBeforeRequest([
            { role: 'system', content: '[LEAVE FINAL EXECUTION CHECK]\nSTEP 3 — CHARACTER-CARD STATUS LINE\nOutput <statusdata>...\nIMMEDIATELY BEFORE </statusdata>. FINAL CONTENT MUST END WITH: </statusdata>\n[LIBRA_PACKET_GUIDE] placeholder [/LIBRA_PACKET_GUIDE]' },
            { role: 'user', content: 'u1' },
            { role: 'assistant', content: '텍스트\n<!-- LIBRA_PKT\nS: stale\n-->\n<!-- HAYAKU_STATE_PACKET_START -->old<!-- HAYAKU_STATE_PACKET_END -->' },
            { role: 'user', content: '지금 탑 상태를 살핀다.' }
        ], 'model');

        const allSys = reqOut.filter(m => m.role === 'system').map(m => m.content).join('\n');
        assert.ok(allSys.includes('[LIBRA_PACKET_GUIDE]') && allSys.includes('<!-- LIBRA_PKT') && allSys.includes('한국어'), 'inline packet guide injected with packetLang');
        assert.ok(allSys.includes('비밀 계약') && !allSys.includes('답변 대기'), 'postPruneStaleHooks keeps durable contract P and prunes 3-turn-old transient waiting P');
        assert.ok(allSys.includes('AFTER </statusdata> and any character-card status line'), 'postReconcileFooter resolved Leave <statusdata> contract conflict');
        const cleanedAsst = reqOut.find(m => m.role === 'assistant');
        assert.ok(cleanedAsst && !cleanedAsst.content.includes('LIBRA_PKT') && !cleanedAsst.content.includes('HAYAKU_STATE_PACKET_START'), 'cleanContextPackets + cleanLegacyHayakuPackets stripped outgoing artifacts');

        // 4) Maintenance & Hub 기억 설정 UI surfaces all ARAYA controls
        const clr = await L.Memory.clearEmbeddingCache();
        assert.strictEqual(clr.ok, true);
        await L.GUI.open('memory');
        await L._internal.LibraGUI._act('mem-settings-toggle');
        const root = L._internal.LibraGUI._root();
        for (const token of [
            'memory.packetMode',
            'memory.packetLang',
            'memory.splitMemoryInjection',
            'memory.resumInputMode',
            'memory.postPruneStaleHooks',
            'memory.postReconcileFooter',
            'memory.storyCalendar',
            'data-action="sr-apply"',
            'data-action="sr-preview"',
            'data-action="sr-scan"',
            'data-action="rx-refresh"',
            'data-action="mem-reanalyze-recent"',
            'data-action="mem-clear-emb"'
        ]) {
            assert.ok(root.innerHTML.includes(token), `Hub memory settings missing ${token}`);
        }
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('46. Startup permissions: core requests all required permissions at registration time, skips recently-denied on reload, and supports forced re-request & Hub UI', async () => {
        const host = configuredHost();
        const L = await bootCore(host);

        // 1) Registration time requests all required permissions upfront
        const bootReqs = host.permissionRequests.filter(r => r.by === CORE_NAME).map(r => r.permission);
        assert.deepStrictEqual(bootReqs.slice(0, 4), ['db', 'dbWrite', 'mainDom', 'replacer']);
        const st1 = plain(L.Permissions.getState());
        assert.strictEqual(st1.allGranted, true);
        assert.strictEqual(st1.localStorageReady, true);
        assert.deepStrictEqual(st1.denied, []);
        const sc = plain(await L.SelfCheck());
        assert.strictEqual(sc.permissions.allGranted, true);

        // 2) Denied permission is persisted and skipped on routine reload within TTL, without blocking boot
        const host2 = configuredHost();
        host2.permissions.dbWrite = false;
        const L2 = await bootCore(host2);
        const st2 = plain(L2.Permissions.getState());
        assert.strictEqual(st2.results.dbWrite, false);
        assert.strictEqual(st2.allGranted, false);
        assert.deepStrictEqual(st2.denied, ['dbWrite']);
        assert.ok(host2.replacers.some(r => r.plugin === CORE_NAME && r.type === 'beforeRequest'), 'replacers still registered when dbWrite denied');

        host2.permissionRequests.length = 0;
        host2.unload(CORE_NAME);
        host2.loadFile(CORE, { quiet: true });
        await waitFor(() => host2.sandboxOf(CORE_NAME)?.LIBRA?.Permissions?.getState?.().requestedAt > 0, 4000, 'reloaded core completes permission pass');
        const reloadReqs = host2.permissionRequests.filter(r => r.by === CORE_NAME).map(r => r.permission);
        assert.ok(!reloadReqs.includes('dbWrite'), `recently denied dbWrite skipped on routine reload: ${JSON.stringify(reloadReqs)}`);
        assert.deepStrictEqual(reloadReqs.slice(0, 3), ['db', 'mainDom', 'replacer']);

        // 3) Hub UI shows permission card & forced re-request prompts denied permissions again
        host2.permissions.dbWrite = true;
        host2.permissionRequests.length = 0;
        const L2Reloaded = host2.sandboxOf(CORE_NAME).LIBRA;
        await L2Reloaded.GUI.open('home');
        const root = L2Reloaded._internal.LibraGUI._root();
        assert.ok(root.innerHTML.includes('플러그인 권한') && root.innerHTML.includes('data-action="perms-request-all"'), 'Hub home renders plugin permissions card');
        await L2Reloaded._internal.LibraGUI._act('perms-request-all');
        const forcedReqs = host2.permissionRequests.filter(r => r.by === CORE_NAME).map(r => r.permission);
        assert.deepStrictEqual(forcedReqs, ['db', 'dbWrite', 'mainDom', 'replacer']);
        assert.strictEqual(L2Reloaded.Permissions.getState().allGranted, true);
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
        assert.strictEqual(host2.errors.length, 0, JSON.stringify(host2.errors.slice(0, 3)));
    });

    const failed = results.filter(r => !r.ok);
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    process.exit(failed.length ? 1 : 0);
})().catch((err) => {
    console.error(err);
    process.exit(1);
});
