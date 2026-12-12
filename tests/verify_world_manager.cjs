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
const OOC = 'extensions/libra_ooc_assistant.js';
const GUARD = 'extensions/libra_output_guard.js';
const WRITER = 'extensions/libra_input_writer.js';
const PERSONA = 'extensions/libra_persona_linker.js';
const JOURNAL = 'extensions/libra_chat_journal.js';
const VOICE = 'extensions/libra_voice_director.js';
const HYPAV3 = 'extensions/libra_hypav3_linker.js';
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
const probeScript = ({ name = 'libra_story_author_core', id = 'test.probe', caps = [], allowIpc = true, extra = '', label = 'Probe', desc = '' } = {}) => `//@name ${name}
//@display-name Probe
//@api 3.0
//@version 0.0.1
${allowIpc ? '//@allowed-ipc libra_world_manager' : ''}
(() => {
${SDK_SOURCE}
  const seen = { settings: [], turns: [] };
  globalThis.__seen = seen;
  globalThis.__probe = LibraLink.define({
    id: '${id}', name: ${JSON.stringify(label)}, version: '0.0.1',${desc ? ` description: ${JSON.stringify(desc)},` : ''}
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
    if (process.env.ONLY_TEST && !String(name).startsWith(process.env.ONLY_TEST)) return;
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
        assert.deepStrictEqual(Object.keys(cfg).sort(), ['auxLlm', 'debug', 'embed', 'extensions', 'llm', 'llmRouting', 'masterEnabled', 'memory', 'setup', 'useLLM'].sort());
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
        assert.ok(overlay && overlay.innerHTML.includes('6대 도메인') && overlay.innerHTML.includes('ext-app-win') && (doc.getElementById('libra-app-shell-style')?.textContent || '').includes('ext-app-kpi'));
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
        // 호환성: plugin hook + Yumi switches, saved only when the wizard finishes.
        assert.ok(root.innerHTML.includes('플러그인 프로바이더를 사용하시나요?') && root.innerHTML.includes('유미 번역기를 사용하시나요?'), 'compat step asks both questions');
        assert.ok(root.innerHTML.includes('1. 플러그인 훅 켜기') && root.innerHTML.includes('2. 유미 번역기 호환 모드 켜기'));
        const switchOn = async (attr, name, checked = true) => {
            const el = { getAttribute: (k) => (k === attr ? name : (k === 'data-rerender' ? '1' : null)), checked, value: checked, type: 'checkbox', parentNode: root };
            await root.dispatch('change', { target: el });
        };
        assert.ok(!root.innerHTML.includes('data-action-change="wiz-plugin-hook" checked'), 'plugin hook starts off');
        await switchOn('data-action-change', 'wiz-plugin-hook');
        assert.ok(root.innerHTML.includes('data-action-change="wiz-plugin-hook" checked'), 'plugin hook switch turns on');
        assert.ok(root.innerHTML.includes('RisuAI 보조 모델일 때만 적용') || root.innerHTML.includes('<b>RisuAI 보조 모델</b>일 때만 적용'), 'a direct API connection is told the hook needs RisuAI 보조 모델');
        await switchOn('data-bind', 'memory.yumiCompatMode');
        assert.ok(root.innerHTML.includes('data-bind="memory.yumiCompatMode" data-rerender="1" checked'), 'Yumi switch turns on');
        assert.strictEqual(L._internal.CORE_CONFIG.memory.yumiCompatMode, false, 'compat choices wait for the finish');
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
        assert.ok(root.innerHTML.includes('플러그인 훅 켬') && root.innerHTML.includes('유미 번역기 켬'), 'summary lists the compat choices');
        await gui._act('wiz-finish', { profile: 'wizard' });
        assert.ok(root.innerHTML.includes('준비가 끝났습니다'), root.innerHTML.slice(0, 300));
        const cfg = L._internal.CORE_CONFIG;
        assert.strictEqual(cfg.llm.key, 'sk-wizard');
        assert.strictEqual(cfg.embed.key, 'sk-embed');
        assert.strictEqual(cfg.llm.allowPlugins, true, 'plugin hook saved on finish');
        assert.strictEqual(cfg.auxLlm.allowPlugins, true);
        assert.strictEqual(cfg.memory.yumiCompatMode, true, 'Yumi compat saved on finish');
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
        for (const marker of ['[Entity Core Archive]', '[World Core Codex]']) assert.ok(staticBlock.includes(marker), `${marker} in Static Context`);
        for (const marker of ['[Story Author Plan]', '[Director]', '[Story Ledger Hints]', '[Entity Core Live]', '[Entity Core Readings', '[World Core Live]']) assert.ok(liveBlock.includes(marker), `${marker} in Live Context`);
        assert.ok(staticBlock.includes('Core Mind: 약속한 기한을 지켜 종탑을 연다'), 'entity AI profile is injected');
        assert.ok(staticBlock.includes('Law: 종탑 광장은 야간 출입이 제한된다'), 'world AI codex is injected');
        assert.ok(liveBlock.includes('Pressure Clock: 종탑 문 개방'), 'pressure clock is injected');
        assert.ok(!liveBlock.includes('Off-screen:'), 'World Core no longer injects off-screen actor lines');
        const inj = L._internal.MemoryState.lastInjection;
        for (const c of PORTED_CORES) {
            if (c.id !== 'libra.story.author') assert.ok(inj.extensions.some(e => e.ext === c.id && e.tier === 'archive'), `${c.id} archive block injected`);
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
        await drag('ec-rel-set', { from: '에리스', to: '@persona', metric: 'score' }, 90);
        const pr = plain(await api.getRelation(S, '에리스', '@persona'));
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
        assert.strictEqual(plain(await api.getRelation(S, '리나', '@persona')).stage, 'aware');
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
            { role: 'char', chatId: 'tag-a-1', data: '에리스는 촛불을 들었다.<lb-xnai id="s1">{{inlay::scene-1}}</lb-xnai>\n<cardmeta>HP: 100</cardmeta>\n<cardmeta-extra>유지됨</cardmeta-extra>\n<cardmeta>미닫힘' },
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
        assert.ok(origT1.cleanA.includes('<cardmeta>HP: 100</cardmeta>'), 'unregistered tag kept initially');
        assert.ok(origT1.cleanA.includes('<cardmeta-extra>유지됨</cardmeta-extra>') && origT1.cleanA.includes('<cardmeta>미닫힘'));

        // 1) Adding a custom ignore tag ('cardmeta') must NOT invalidate or re-summarize existing records/vectors/episodes.
        await L.SourceFilter.setTags(['lb-xnai', 'cardmeta']);
        const afterAddTag = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterAddTag.summarizedL0, 0, 'adding ignore tag triggers zero re-analysis');
        let v2 = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        const keptT1 = v2.records.find(r => r.turnIdx === 1);
        assert.strictEqual(keptT1.id, origT1.id, 'existing record ID preserved');
        assert.strictEqual(keptT1.packet.s, origT1.packet.s, 'existing L0 summary preserved');
        assert.ok(!keptT1.cleanA.includes('<cardmeta>HP: 100</cardmeta>'), 'new ignore tag is stripped on projection');
        assert.ok(keptT1.cleanA.includes('<cardmeta-extra>유지됨</cardmeta-extra>'), 'prefix-similar tag name not stripped');
        assert.ok(keptT1.cleanA.includes('<cardmeta>미닫힘'), 'unclosed tag preserved');
        assert.strictEqual(v2.episodes[0].id, origEp1.id, 'episode preserved');

        // 2) Mutating ONLY ignored blocks in raw text (same native chatId) -> still same turn, 0 re-analysis.
        host.mockChar.chats[0].message[1].data = '에리스는 촛불을 들었다.<lb-xnai id="s1">{{inlay::scene-2}}</lb-xnai>\n<cardmeta>HP: 80</cardmeta>\n<cardmeta-extra>유지됨</cardmeta-extra>\n<cardmeta>미닫힘<img cmd="bg"/>';
        const afterIgnoredEdit = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterIgnoredEdit.summarizedL0, 0, 'editing only ignored blocks triggers zero re-analysis');
        assert.strictEqual(plain(await L.Memory.getViewerData({ fresh: false, syncLive: false })).records.find(r => r.turnIdx === 1).id, origT1.id);

        // 3) Removing the custom ignore tag -> rawHash match keeps existing record without re-analysis.
        host.mockChar.chats[0].message[1].data = '에리스는 촛불을 들었다.<lb-xnai id="s1">{{inlay::scene-1}}</lb-xnai>\n<cardmeta>HP: 100</cardmeta>\n<cardmeta-extra>유지됨</cardmeta-extra>\n<cardmeta>미닫힘';
        await L.SourceFilter.setTags(['lb-xnai']);
        const afterRestoreTag = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterRestoreTag.summarizedL0, 0);
        await L.SourceFilter.setTags(['lb-xnai', 'cardmeta']);

        // 4) Real visible edit with SAME chatId (cached reroll) -> MUST detect change and re-analyze.
        host.mockChar.chats[0].message[1].data = '에리스는 은빛 단검을 꺼내 들었다.<cardmeta>HP: 80</cardmeta>';
        const afterRealEdit = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterRealEdit.summarizedL0, 1, 'real body edit triggers re-analysis even with same chatId');

        // 5) New chatId reroll -> MUST detect change and create new record.
        host.mockChar.chats[0].message[1] = { role: 'char', chatId: 'tag-a-1-reroll', data: '에리스는 등불을 밝혔다.<cardmeta>HP: 80</cardmeta>' };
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
        const authorCall = bodies.find(b => b.includes('[STAGE: LIBRA Story Author]'));
        const directorCall = bodies.find(b => b.includes('[STAGE: LIBRA Director]'));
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

    await test('30. Theme Studio: links over IPC, applies presets/stealth/layout CSS, registers Dashboard widget, persists settings and cleans up on unload', async () => {
        const host = configuredHost();
        host.strictRootDom = true;
        const L = await bootCore(host);
        host.install(THEME);
        await waitFor(() => linkedIds(host).includes('libra.theme.studio'), 6000, 'theme studio linked');

        const api = host.sandboxOf('libra_theme_studio').LIBRA_ThemeStudioAPI;
        assert.ok(api, 'LIBRA_ThemeStudioAPI exposed');
        assert.deepStrictEqual(
            plain(api.listPresets()).sort(),
            ['ai-chatgpt', 'ai-claude', 'ai-gemini', 'epub-night', 'epub-sepia', 'forest-moss', 'midnight-glass', 'minimal-amoled', 'original', 'sakura-dream']
        );

        const doc = host.plugins.get('libra_theme_studio').doc;
        const coreDoc = host.plugins.get(CORE_NAME).doc;
        // The style tag carries only x- attributes; on LIBRA 4.2+, the floating top bar moves into LIBRA Dashboard as a widget.
        const styleTag = () => doc.querySelector('style[x-libra-theme-style="theme-layout-stealth"]');
        const topBar = () => doc.querySelector('[x-libra-theme-topbar="root"]');
        await waitFor(() => Boolean(styleTag()) && L.BookDock.listWidgets().some(w => w.key === 'libra.theme.studio:theme-bar'), 3000, 'default theme style and dashboard widget mounted');
        assert.strictEqual(topBar(), null, 'standalone topbar suppressed when unified LIBRA Dashboard supports widgets');
        const initialStyle = styleTag().textContent;
        assert.ok(initialStyle.includes('#131314') && initialStyle.includes('.default-chat-screen .chattext :is(img'), 'default ai-gemini + stealth CSS injected');

        // Verify Theme Studio widget works right inside LIBRA Dashboard
        await L.BookDock.openMenu();
        const menuEl = () => coreDoc.querySelector('[x-libra-book-dock="menu"]');
        await waitFor(() => Boolean(menuEl()?.querySelector('[x-lbd-widget="libra.theme.studio:theme-bar"]')), 2000, 'theme widget card in LIBRA Dashboard');
        const zenCtrl = menuEl().querySelector('[x-lbd-widget="libra.theme.studio:theme-bar"]').querySelector('[x-lbd-control="zen"]');
        const bookCtrl = menuEl().querySelector('[x-lbd-widget="libra.theme.studio:theme-bar"]').querySelector('[x-lbd-control="book"]');
        assert.ok(zenCtrl && bookCtrl, 'zen and 2p book controls rendered on Theme Studio widget');
        await zenCtrl.dispatch('click', {});
        await waitFor(() => api.getConfig().layout.zenMode === true && styleTag().textContent.includes('.rs-sidebar { display: none !important; }'), 2000, 'dashboard zen control toggles zenMode');
        await zenCtrl.dispatch('click', {});
        await waitFor(() => api.getConfig().layout.zenMode === false, 2000, 'dashboard zen control restores zenMode off');
        await L.BookDock.closeMenu();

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
        const sepiaStyle = styleTag().textContent;
        assert.ok(sepiaStyle.includes('#e8dec6') && sepiaStyle.includes('RIDIBatang'), 'epub-sepia background and serif stack applied');

        // Switch to style tab and update zenMode + customCSS
        await tab('style');
        assert.ok(html().includes('젠(Zen) 집중 모드') && html().includes('추가 커스텀 CSS'));
        await change('ts-field', { path: 'layout.zenMode' }, true, true);
        await change('ts-field', { path: 'theme.customCSS' }, '.my-custom-rule { color: #ff9900; }');
        const styledCss = styleTag().textContent;
        assert.ok(styledCss.includes('.rs-sidebar { display: none !important; }'), 'zenMode CSS applied');
        assert.ok(styledCss.includes('.my-custom-rule { color: #ff9900; }'), 'customCSS appended');

        const savedRaw = host.storageMap.get('libra_theme_studio_v1');
        assert.ok(savedRaw && JSON.parse(savedRaw).theme.preset === 'epub-sepia', 'config persisted in pluginStorage');

        // Reset restores original preset & removes widget (and leaves no standalone topbar)
        await click('ts-reset', {});
        assert.strictEqual(api.getConfig().theme.preset, 'original');
        await waitFor(() => !L.BookDock.listWidgets().some(w => w.key === 'libra.theme.studio:theme-bar'), 2000, 'theme widget removed on reset to original');
        assert.strictEqual(topBar(), null, 'no topbar on reset to original');

        // Re-apply midnight-glass then unload cleanly
        await api.setPreset('midnight-glass');
        await waitFor(() => Boolean(styleTag()) && L.BookDock.listWidgets().some(w => w.key === 'libra.theme.studio:theme-bar' && w.status === '미드나잇 글래스'), 2000, 'midnight-glass widget restored');
        assert.strictEqual(topBar(), null, 'standalone topbar stays suppressed on new core');
        host.unload('libra_theme_studio');
        await waitFor(() => !styleTag() && !doc.querySelector('style[x-libra-theme-style="anti-flicker"]') && !doc.querySelector('style[x-libra-theme-style="stealth-dynamic"]') && !topBar() && !L.BookDock.listWidgets().some(w => w.key === 'libra.theme.studio:theme-bar'), 2000, 'theme assets and widget removed on unload');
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

        // RisuStand-derived deterministic guards: narrative spacing, <thinking>-preserving shadow strip, foreign English prose vs loanwords
        assert.strictEqual(api.repairKoreanNarrativeSpacing('했다.그녀는 멈추지않았다.', ['세령']), '했다. 그녀는 멈추지 않았다.', 'repairs collapsed Korean spacing deterministically');
        const shadowThink = api.stripLeadingDialogueShadow('<thinking>내부 생각</thinking>\nUser: "창문을 열어봐"\n에리스가 창가로 걸어갔다.', '"창문을 열어봐"');
        assert.strictEqual(shadowThink.stripped, true);
        assert.strictEqual(shadowThink.text, '<thinking>내부 생각</thinking>\n에리스가 창가로 걸어갔다.', 'preserves leading <thinking> block when stripping shadow');
        const leakCheck = plain(api.detectForeignLanguageLeaks('오늘 SNS로 연락을 주고받았고 답장은 OK였다. 한글 서사 분량을 충분히 채우기 위해 문장을 길게 이어 적었다. Suddenly 문이 열렸다.'));
        assert.ok(leakCheck.includes('Suddenly') && !leakCheck.includes('sns') && !leakCheck.includes('ok'), `flags English prose leak while allowing loanwords: ${JSON.stringify(leakCheck)}`);

        // Clean Entity Core name resolution & raw bot-title stripping ("세령, 휴학 중" -> "세령")
        host.mockChar.name = '세령, 휴학 중';
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩' }];
        host.dbState.selectedPersona = 0;
        const fallbackClean = plain(await api.gatherEntityNames('chat-fresh-og-33'));
        assert.ok(fallbackClean.includes('세령') && !fallbackClean.includes('세령, 휴학 중'), `fallback strips bot status subtitle: ${JSON.stringify(fallbackClean)}`);

        host.storageMap.set('libra:ext:v2:libra.entity.core:chat-main-01:state', JSON.stringify({
            entities: {
                세령: { key: '세령', name: '세령' },
                유혜연: { key: '유혜연', name: '유혜연' },
            },
            meta: { personaName: '푸딩' }
        }));
        const ecNames = plain(await api.gatherEntityNames('chat-main-01'));
        assert.ok(ecNames.includes('세령') && ecNames.includes('유혜연') && ecNames.includes('푸딩') && !ecNames.includes('세령, 휴학 중'), `pulls clean names from Entity Core: ${JSON.stringify(ecNames)}`);
        assert.strictEqual(api.getEntityMeta().source, 'entityCore', 'records Entity Core as active name source');
        await kernelOf(host).openUiApp('libra.output.guard', { scopeId: 'chat-main-01' });
        const overlayOgEc = host.plugins.get('libra_output_guard').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlayOgEc.innerHTML.includes('Entity Core 연동') && !overlayOgEc.innerHTML.includes('세령, 휴학 중'), 'Output Guard UI displays Entity Core source badge and hides raw bot title');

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
        const vdFakeData = (attr, action, dataset, extra = {}) => {
            const node = { dataset, getAttribute: k => (k === attr ? action : null), closest: () => null };
            return { type: 'button', value: '', ...extra, closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        await vdClick('vd-settings');
        assert.ok(html().includes('data-ext-change="vd-set" data-key="provider"') && !html().includes('name="pitch"') && !html().includes('data-key="ttsEndpoint"'), '⚙ 설정 shows the settings page in place of the tabs (Web Speech needs no address)');
        await overlay.dispatch('change', { target: vdFakeData('data-ext-change', 'vd-set', { key: 'provider' }, { type: 'select-one', value: 'openai_compat_cloud' }) });
        assert.ok(html().includes('data-key="ttsEndpoint"') && html().includes('type="password"'), 'a cloud engine shows its address and key fields');
        await vdClick('vd-settings');
        await overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-tab]' ? { getAttribute: () => 'voices', dataset: {} } : null) } });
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
        host.install(OOC);
        await waitFor(() => linkedIds(host).includes('libra.entity.core') && linkedIds(host).includes('libra.ooc.assistant'), 6000, 'extensions linked');

        const S = 'chat-main-01';
        const entityApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const oocApi = host.sandboxOf('libra_ooc_assistant').LIBRA_OocAssistantAPI;
        await entityApi.whenIdle(5000);

        // Populate scoped extension data + global settings + global extension state
        await entityApi.addEntity(S, { name: '세라핀', mood: '결의', coreMind: '진실을 밝힌다' });
        await oocApi.addPin('핵심 OOC 지침 유지', { scopeId: S });
        await kernelOf(host).updateSettings('libra.ooc.assistant', { maxThreadEntries: 15 });
        await kernelOf(host).setEnabled('libra.ooc.assistant', false);

        // 1) Chat backup automatically includes connected extensions' scoped data
        const backup = plain(await L.Memory.exportBackup({}));
        assert.ok(backup.extensions && backup.extensions['libra.entity.core']?.scoped, 'entity core scoped data exported');
        assert.ok(backup.extensions['libra.ooc.assistant']?.scoped, 'ooc assistant scoped data exported');

        // Wipe scoped keys + add an extra pin + reload Entity Core so RAM caches start empty
        for (const k of [...host.storageMap.keys()]) {
            if (k.includes(`libra:ext:v2:libra.entity.core:${S}:`) || k.includes(`libra:ext:v2:libra.ooc.assistant:${S}:`)) {
                host.storageMap.delete(k);
            }
        }
        await oocApi.addPin('임시 지침 제거대상', { scopeId: S });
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
        const restoredPins = plain(await oocApi.getState({ scopeId: S })).pins;
        assert.ok(restoredPins.some(p => p.text === '핵심 OOC 지침 유지'), 'OOC pin restored');
        assert.ok(!restoredPins.some(p => p.text === '임시 지침 제거대상'), 'restore mode removes stale keys not in backup');

        // 2) Global settings & extension profile backup strips API keys and preserves current device keys on import
        const origKey = L._internal.CORE_CONFIG.llm.key;
        assert.ok(origKey && origKey.length > 0);
        const gBackup = plain(await L.Memory.exportGlobalBackup({}));
        assert.strictEqual(gBackup.schema, 'libra.settings.backup.v1');
        assert.strictEqual(gBackup.coreConfig.llm.key, '', 'API key stripped from global export');
        assert.strictEqual(gBackup.extensions['libra.ooc.assistant'].enabled, false);
        assert.strictEqual(gBackup.extensions['libra.ooc.assistant'].settings.maxThreadEntries, 15);

        // Mutate settings and restore from global backup
        await kernelOf(host).updateSettings('libra.ooc.assistant', { maxThreadEntries: 40 });
        await kernelOf(host).setEnabled('libra.ooc.assistant', true);
        const gRestoreRes = plain(await L.Memory.importGlobalBackup(gBackup, {}));
        assert.strictEqual(gRestoreRes.ok, true);
        assert.strictEqual(L._internal.CORE_CONFIG.llm.key, origKey, 'existing API key preserved when backup has blank key');
        assert.strictEqual(kernelOf(host).isEnabled('libra.ooc.assistant'), false, 'extension enabled state restored');
        assert.strictEqual(kernelOf(host).getSettings('libra.ooc.assistant').maxThreadEntries, 15, 'extension settings restored');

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

        // 4b) Updating voiceName/reference_id takes effect immediately in testVoiceApi (auto scope) & UI vd-test-voice / vd-save-voice-inline
        await api.setVoiceProfile('에리스', { voiceName: 'Sohee', rate: 1.0 }, { scopeId: 'chat-main-01' });
        await api.setVoiceProfile('에리스', { voiceName: '  Ryan  ', rate: 1.15 }, { scopeId: 'chat-main-01' });
        const qwenCallsBefore = host.nativeFetchCalls.length;
        const tv1 = plain(await api.testVoiceApi({ speaker: '에리스', text: '지금 목소리가 바뀌었나요?' }));
        assert.strictEqual(tv1.ok, true);
        assert.strictEqual(tv1.cacheHit, false, 'updating voice profile clears stale clip cache');
        const qwenReq = host.nativeFetchCalls.slice(qwenCallsBefore).find(c => String(c.url).includes('/v1/audio/speech'));
        assert.ok(qwenReq, 'sent /v1/audio/speech request');
        assert.strictEqual(JSON.parse(qwenReq.init.body).voice, 'Ryan', 'testVoiceApi resolves active chat scope and trims updated voice ID');

        // 4c) Fish reference_id change, Narrator Korean alias & UI live form test/auto-save
        await api.setVoiceApiConfig({ provider: 'fish_local', apiUrl: 'http://127.0.0.1:8080/v1/tts', model: 's2-pro' });
        await api.setVoiceProfile('Narrator', { voiceName: 'ref_narrator_2' }, { scopeId: 'chat-main-01' });
        const narrCallsBefore = host.nativeFetchCalls.length;
        const tvNarr = plain(await api.testVoiceApi({ speaker: '해설', text: '차가운 밤바람이 불었다.' }));
        assert.strictEqual(tvNarr.ok, true);
        const narrReq = host.nativeFetchCalls.slice(narrCallsBefore).find(c => String(c.url).includes('/v1/tts'));
        assert.strictEqual(JSON.parse(narrReq.init.body).reference_id, 'ref_narrator_2', 'Korean narrator alias 해설 resolves Narrator reference_id');

        const uiVoices = await kernelOf(host).openUiApp('libra.voice.director', { scopeId: 'chat-main-01' });
        assert.strictEqual(uiVoices.ok, true);
        const voiceOverlay = host.plugins.get('libra_voice_director').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        await voiceOverlay.dispatch('click', {
            target: { closest: sel => (sel === '[data-ext-tab]' ? { getAttribute: () => 'voices', dataset: {} } : null) },
        });
        assert.ok(voiceOverlay.innerHTML.includes('data-ext-change="vd-save-voice-inline"'), 'voice card inputs auto-save on change');
        const mockCardEvt = (attr, act, dataset, fields = {}) => {
            const formScope = {
                querySelectorAll: () => Object.entries(fields).map(([k, v]) => ({
                    type: 'text',
                    value: String(v),
                    checked: false,
                    getAttribute: a => (a === 'name' ? k : null),
                })),
            };
            const node = {
                dataset,
                getAttribute: k => (k === attr ? act : null),
                closest: s => (s === '[data-ext-form]' ? formScope : null),
            };
            return { type: 'text', value: String(fields.voiceName ?? ''), closest: s => (s === `[${attr}]` ? node : null) };
        };
        const liveCallsBefore = host.nativeFetchCalls.length;
        await voiceOverlay.dispatch('click', {
            target: mockCardEvt('data-ext-action', 'vd-test-voice', { speaker: '에리스' }, { voiceName: '  ref_eris_override  ', rate: '1.1', pitch: '1.0' }),
        });
        await waitFor(() => host.nativeFetchCalls.slice(liveCallsBefore).some(c => String(c.url).includes('/v1/tts')), 2000, 'vd-test-voice dispatches HTTP TTS with unsaved reference_id');
        const liveReq = host.nativeFetchCalls.slice(liveCallsBefore).find(c => String(c.url).includes('/v1/tts'));
        assert.strictEqual(JSON.parse(liveReq.init.body).reference_id, 'ref_eris_override', 'vd-test-voice uses live form reference_id before hitting Save');
        await voiceOverlay.dispatch('change', {
            target: mockCardEvt('data-ext-change', 'vd-save-voice-inline', { speaker: '에리스' }, { voiceName: '  ref_eris_saved  ', rate: '1.2', pitch: '1.0' }),
        });
        assert.strictEqual((await api.getState({ scopeId: 'chat-main-01' })).voices['에리스'].voiceName, 'ref_eris_saved', 'vd-save-voice-inline trims and persists updated reference_id');

        // 5) Presets, key and connection tools sit in ⚙ 설정 › 오디오; there is no separate API tab
        const ui = await kernelOf(host).openUiApp('libra.voice.director', { scopeId: 'chat-main-01', tab: '@settings' });
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_voice_director').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(!overlay.innerHTML.includes('data-ext-tab="api"') && overlay.innerHTML.includes('빠른 프리셋') && overlay.innerHTML.includes('data-ext-action="vd-apply-preset"') && overlay.innerHTML.includes('data-ext-action="vd-discover"'), 'Voice API settings live in ⚙ 설정');
        host.unload('libra_voice_director');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('43. Edge-Docked Book Floating Bar, LIBRA Dashboard, Smooth Drag & 3D Launchpad', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(VOICE);
        host.install(THEME);
        await waitFor(() => linkedIds(host).includes('libra.voice.director') && linkedIds(host).includes('libra.theme.studio'), 6000, 'voice & theme extensions linked');

        // Switch Voice Director to local Fish TTS so quick-read runs over HTTP without needing browser speechSynthesis
        const voiceApi = host.sandboxOf('libra_voice_director').LIBRA_VoiceDirectorAPI;
        await voiceApi.setVoiceApiConfig({ provider: 'fish_local', apiUrl: 'http://127.0.0.1:8080/v1/tts', model: 's2-pro' });

        // 1) Floating book dock defaults to right-edge vertical icon-only column with Voice & Theme dashboard widgets
        const coreDoc = host.plugins.get(CORE_NAME).doc;
        const bar = () => coreDoc.querySelector('[x-libra-book-dock="root"]');
        const menu = () => coreDoc.querySelector('[x-libra-book-dock="menu"]');
        await waitFor(() => {
            const rootEl = bar();
            return rootEl && coreDoc.querySelector('style[x-libra-book-dock="css"]')
                && rootEl.children.some(c => c.getAttribute('x-dock-ext') === 'libra.voice.director')
                && L.BookDock.listWidgets().some(w => w.key === 'libra.voice.director:player')
                && L.BookDock.listWidgets().some(w => w.key === 'libra.theme.studio:theme-bar');
        }, 3000, 'edge-docked bar mounted with Voice button and Voice/Theme widgets');

        const barEl0 = bar();
        const styleEl = coreDoc.querySelector('style[x-libra-book-dock="css"]');
        assert.strictEqual(barEl0.getAttribute('x-lbd-edge'), 'right');
        assert.strictEqual(barEl0.getAttribute('x-lbd-orient'), 'v');
        assert.strictEqual(L.BookDock.getState().edge, 'right');
        assert.strictEqual(L.BookDock.getState().orientation, 'v');
        assert.strictEqual(L.BookDock.getState().mounted, true);
        const rightStyle = String(barEl0.getAttribute('style'));
        assert.ok(rightStyle.includes('position:fixed') && rightStyle.includes('z-index:9940'), 'inline style applied for SafeElement');
        assert.ok(rightStyle.includes('flex-direction:column') && rightStyle.includes('left:calc(100% - 8px)') && rightStyle.includes('translate(-100%,-62%)'), 'right-edge vertical placement');
        assert.ok(rightStyle.includes('contain:layout style paint') && !rightStyle.includes('backdrop-filter'), 'floating bar uses paint containment without backdrop-filter blur');
        assert.ok(!String(styleEl.textContent || '').includes('backdrop-filter'), 'host stylesheet avoids backdrop-filter');
        assert.strictEqual(coreDoc.listenerCount('pointermove'), 0, 'no idle host pointermove IPC listener');
        assert.strictEqual(coreDoc.listenerCount('pointerup'), 0, 'no idle host pointerup listener');
        const vTexts = barEl0.children.map(c => c.textContent);
        assert.ok(vTexts.includes('⋯') && vTexts.includes('📖') && vTexts.includes('🎛') && vTexts.includes('🎙️'), JSON.stringify(vTexts));
        assert.ok(!vTexts.some(t => t.includes('📖 책장')), 'vertical side bar renders icon-only buttons');

        // 2) Dock to top edge -> rebuilds horizontal row with labels; unchanged refresh skips DOM rebuild
        await L.BookDock.setDock('top', 0.5);
        const topBarEl = bar();
        assert.notStrictEqual(topBarEl, barEl0, 'vertical -> horizontal turn rebuilds bar');
        assert.strictEqual(topBarEl.getAttribute('x-lbd-edge'), 'top');
        assert.strictEqual(topBarEl.getAttribute('x-lbd-orient'), 'h');
        const topStyle = String(topBarEl.getAttribute('style'));
        assert.ok(topStyle.includes('flex-direction:row') && topStyle.includes('translate(-50%,0)'), 'top-edge horizontal placement');
        const hTexts = topBarEl.children.map(c => c.textContent);
        assert.ok(hTexts.some(t => t.includes('📖 책장')) && hTexts.some(t => t.includes('읽기')), JSON.stringify(hTexts));
        await L.BookDock.refresh();
        assert.strictEqual(bar(), topBarEl, 'unchanged refresh skips DOM rebuild');

        // 3) Dock left then move to right via legacy setPosition -> updates in-place (v -> v) and updates x-lbd-edge
        await L.BookDock.setDock('left', 0.4);
        const leftBarEl = bar();
        assert.strictEqual(leftBarEl.getAttribute('x-lbd-edge'), 'left');
        assert.ok(String(leftBarEl.getAttribute('style')).includes('left:8px;'));
        await L.BookDock.setPosition(1200, 500);
        assert.strictEqual(bar(), leftBarEl, 'same-shape side-to-side dock updates bar in-place without DOM teardown');
        assert.strictEqual(leftBarEl.getAttribute('x-lbd-edge'), 'right');
        assert.strictEqual(L.BookDock.getState().edge, 'right');

        // 4) Open LIBRA Dashboard (🎛): opens leftward from right bar, hides on drag, reopens downward on top bar, rightward on left bar
        const menuBtn = leftBarEl.children.find(c => c.getAttribute('x-lbd-part') === 'menu');
        assert.ok(menuBtn, 'dashboard toggle button present');
        await menuBtn.dispatch('click', {});
        await waitFor(() => Boolean(menu()), 2000, 'LIBRA Dashboard opens from menu button');
        assert.strictEqual(menu().getAttribute('x-lbd-edge'), 'right');
        assert.ok(String(menu().getAttribute('style')).includes('left:calc(100% - 58px)') && String(menu().getAttribute('style')).includes('translate(-100%,'), 'right dashboard opens leftward');
        assert.ok(menu().querySelector('[x-lbd-widget="libra.voice.director:player"]'), 'Voice Director widget card inside dashboard');
        assert.ok(menu().querySelector('[x-lbd-widget="libra.theme.studio:theme-bar"]'), 'Theme Studio widget card inside dashboard');

        const gripEl = leftBarEl.children.find(c => c.getAttribute('x-lbd-part') === 'grip');
        assert.ok(gripEl, 'drag grip present');
        await gripEl.dispatch('pointerdown', { clientX: 1200, clientY: 500 });
        assert.strictEqual(coreDoc.listenerCount('pointermove'), 1, 'drag attaches pointermove lazily');
        assert.strictEqual(coreDoc.listenerCount('pointerup'), 1, 'drag attaches pointerup lazily');
        await coreDoc.dispatch('pointermove', { clientX: 900, clientY: 180 });
        await new Promise(r => setTimeout(r, 15));
        assert.strictEqual(menu(), null, 'dashboard hides while dragging');
        await coreDoc.dispatch('pointermove', { clientX: 640, clientY: 14 });
        await new Promise(r => setTimeout(r, 15));
        const activeDragStyle = String(leftBarEl.getAttribute('style'));
        assert.ok(activeDragStyle.includes('transition:transform 40ms linear') && activeDragStyle.includes('will-change:transform'), 'smooth drag interpolates transform on compositor');
        await coreDoc.dispatch('pointerup', { clientX: 640, clientY: 14 });
        await waitFor(() => L.BookDock.getState().edge === 'top' && Boolean(menu()), 2000, 'drop on top turns bar horizontal and reopens dashboard');
        assert.strictEqual(coreDoc.listenerCount('pointermove'), 0, 'drag detaches pointermove on release');
        assert.strictEqual(coreDoc.listenerCount('pointerup'), 0, 'drag detaches pointerup on release');
        assert.strictEqual(bar().getAttribute('x-lbd-edge'), 'top');
        assert.strictEqual(menu().getAttribute('x-lbd-edge'), 'top');
        assert.ok(String(menu().getAttribute('style')).includes('top:calc(52px') && String(menu().getAttribute('style')).includes('translate(-50%,0)'), 'top dashboard opens downward');

        await L.BookDock.setDock('left', 0.5);
        await waitFor(() => bar()?.getAttribute('x-lbd-edge') === 'left' && menu()?.getAttribute('x-lbd-edge') === 'left', 2000, 'left dashboard updates placement');
        assert.ok(String(menu().getAttribute('style')).includes('left:58px;'), 'left dashboard opens rightward');

        await coreDoc.dispatchKey('Escape');
        await waitFor(() => !menu(), 2000, 'Escape closes LIBRA Dashboard');

        // 5) Minimize into single tiny circular icon (32x32), drag while minimized (suppressing click), then click to expand back
        const minBtn = bar().children.find(c => c.getAttribute('x-lbd-part') === 'fold');
        assert.ok(minBtn, 'minimize fold button present');
        await minBtn.dispatch('click', {});
        await waitFor(() => {
            const el = bar();
            return L.BookDock.getState().minimized === true && el && el.children.length === 1 && el.children[0].getAttribute('x-lbd-part') === 'mini';
        }, 2000, 'book dock enters single-icon minimized state');
        const miniBar = bar();
        const miniBtn = miniBar.children[0];
        assert.strictEqual(miniBtn.textContent, '📖');
        const miniStyle = String(miniBar.getAttribute('style'));
        assert.ok(miniStyle.includes('width:32px;height:32px') && miniStyle.includes('border-radius:999px'), 'minimized dock uses 32x32 pill dimensions');

        await miniBtn.dispatch('pointerdown', { clientX: 24, clientY: 400 });
        await coreDoc.dispatch('pointermove', { clientX: 1240, clientY: 400 });
        await new Promise(r => setTimeout(r, 15));
        await coreDoc.dispatch('pointerup', { clientX: 1240, clientY: 400 });
        await miniBtn.dispatch('click', {});
        await waitFor(() => L.BookDock.getState().edge === 'right', 2000, 'minimized icon drags between edges cleanly');
        assert.strictEqual(L.BookDock.getState().minimized, true, 'post-drag click suppressed so minimized state stays');

        await new Promise(r => setTimeout(r, 270));
        await miniBtn.dispatch('click', {});
        await waitFor(() => L.BookDock.getState().minimized === false && Boolean(bar()?.children.find(c => c.getAttribute('x-lbd-part') === 'launch')), 2000, 'clicking tiny minimized icon expands bar back');

        // 6) Trigger Voice Director 1-click read right from the Unified Floating Bar button via IPC!
        const ttsCallsBefore = host.nativeFetchCalls.filter(c => String(c.url).includes('/v1/tts')).length;
        const dockReadBtn = bar().children.find(c => c.getAttribute('x-dock-ext') === 'libra.voice.director');
        assert.ok(dockReadBtn, 'voice bar DOM button present');
        await dockReadBtn.dispatch('click', {});
        await waitFor(() => host.nativeFetchCalls.filter(c => String(c.url).includes('/v1/tts')).length > ttsCallsBefore, 4000, 'clicking floating bar read button synthesized real TTS audio');

        // 7) Open 3D Book-Page-Flip Launchpad, register extra sub-plugin buttons to test multi-spread book page flip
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
        const lpStyle = coreDoc.getElementById('libra-launchpad-style')?.textContent || '';
        assert.ok(lpStyle && !lpStyle.includes('backdrop-filter') && !lpEl.innerHTML.includes('<style'), 'launchpad hoists style into head without backdrop-filter blur behind 3D flip');
        assert.ok(lpEl.innerHTML.includes('LIBRA 서재') && lpEl.innerHTML.includes('LIBRA 대시보드') && lpEl.innerHTML.includes('3대 확장 코어') && lpStyle.includes('lbBookOpen') && lpEl.innerHTML.includes('is-opening'), 'book cover & dashboard tile rendered');
        assert.ok((lpEl.innerHTML.includes('스텔스 가리기 ON') || lpEl.innerHTML.includes('스텔스 모드 전환')) && lpEl.innerHTML.includes('data-book-pin="libra.theme.studio:toggle-stealth"'), 'Theme Studio dock button & pin rendered');

        // Flip page next -> verify 3D page-turn leaf CSS & spread 2 content -> flip prev back
        assert.strictEqual(L.BookDock.flipSpread('next'), true);
        assert.strictEqual(L.BookDock.getState().spread, 1);
        assert.ok(lpEl.innerHTML.includes('lb-book-leaf is-next') && lpEl.innerHTML.includes('Spread 2 / ') && !lpEl.innerHTML.includes('is-opening'), 'book page flip next animation & spread 2 without re-opening cover');
        await coreDoc.dispatchKey('ArrowLeft');
        assert.strictEqual(L.BookDock.getState().spread, 0, 'ArrowLeft flips back to spread 1');

        // Toggle pin on Theme Studio action to promote it onto the floating bar
        await lpEl.dispatch('click', { target: { closest: sel => (sel === '[data-book-pin]' ? { getAttribute: () => 'libra.theme.studio:toggle-stealth' } : null) } });
        assert.ok(L.BookDock.getState().pinnedKeys.includes('libra.theme.studio:toggle-stealth'));
        await waitFor(() => bar().children.some(c => c.getAttribute('x-dock-id') === 'toggle-stealth'), 2000, 'pinned Theme button promoted to floating bar');

        // Reset position & verify core unload removes dock, menu, style & launchpad cleanly
        await L.BookDock.resetPosition();
        assert.strictEqual(L.BookDock.getState().edge, 'right');
        assert.strictEqual(L.BookDock.getState().along, 0.62);
        assert.strictEqual(L.BookDock.getState().minimized, false);
        host.unload(CORE_NAME);
        await waitFor(() => !bar() && !menu() && !coreDoc.querySelector('style[x-libra-book-dock="css"]') && !coreDoc.getElementById('libra-book-launchpad') && !coreDoc.getElementById('libra-launchpad-style'), 2000, 'book dock cleaned up on core unload');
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

    await test('47. Entity Core v2.3.0: gender separation, 20 positions, coercion relationship accuracy, auto contraception/cycle & libido lore simulation', async () => {
        const host = configuredHost();
        // Seed character lorebook for lore-based libido simulation & gender inference
        host.mockChar.lorebook = [
            { comment: '세령 설정', key: '세령', content: '성별: 여성. 냉정하지만 내면에는 강한 집착과 소유욕을 품은 주도적 성격. 존댓말을 쓴다.' },
            { comment: '푸딩 설정', key: '푸딩', content: '성별: 남성. 무표정하고 강압적인 태도로 상대를 몰아붙이는 인물.' },
            { comment: '리나 설정', key: '리나', content: '성별: 여성. 수줍고 부끄럼이 많으며 평소엔 욕망을 억제한다.' }
        ];
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-v230';

        // 1) Casual non-intimate posture ("마주 앉아 차를 마셨다") must NOT trigger intimacy
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '세령과 마주 앉아 차를 마셨다.',
                cleanA: '세령은 무표정하게 찻잔을 내려놓았다. 푸딩도 방 안 구석에 서 있었다.',
                packet: { s: '거실 대화', loc: '거실', time: 'Day 1', cast: ['세령', '푸딩'], axes: { E: [{ key: '세령.기분', text: '차분함' }, { key: '푸딩.위치', text: '거실' }] } }
            }
        });
        let st = plain(await api.getState(S));
        assert.strictEqual(st.entities['세령']?.gender, 'female', '세령 gender inferred as female from lore');
        assert.strictEqual(st.entities['푸딩']?.gender, 'male', '푸딩 gender inferred as male from lore');
        const igCasual = st.reader.gauges.intimacy['세령'];
        assert.ok(igCasual && igCasual.excitement === 0 && igCasual.position === '', 'casual "마주 앉아" does not false-trigger intimacy');

        // 2) Forced / painful intimacy must drop affinity & trust, raise tension, NOT advance stage to 표출/결실
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't2', turnIdx: 2,
                cleanU: '억지로 세령을 짓누르며 굴곡위 자세로 삽입했다.',
                cleanA: '세령은 통증을 호소하며 저항했지만 푸딩은 허리를 움직이는 행위를 멈추지 않았다. 세령은 아까의 체념과 다른 무표정으로 푸딩을 편하게 두지 않겠다고 선언했다. 푸딩은 사정했다.',
                packet: {
                    s: '강압적 접촉과 세령의 경고', loc: '1302호 거실 바닥', time: 'Day 1', cast: ['세령', '푸딩'],
                    axes: {
                        E: [
                            { key: '세령.기분', text: '체념과 다른 무표정, 편하게 두지 않겠다고 선언' },
                            { key: '푸딩.행동', text: '세령의 통증 호소에도 멈추지 않음' },
                            { key: '세령 -> 푸딩 (hostility)', text: '편하게 두지 않겠다고 선언하며 적대' }
                        ]
                    }
                }
            }
        });
        const relSeryung = plain(await api.getRelation(S, '세령', '@persona'));
        assert.ok(relSeryung.score < 0, `coercive scene must yield negative affinity score, got ${relSeryung.score}`);
        assert.ok(relSeryung.trust < 40, `coercive scene must drop trust, got ${relSeryung.trust}`);
        assert.ok(relSeryung.tension >= 40, `coercive scene must raise tension, got ${relSeryung.tension}`);
        assert.notStrictEqual(relSeryung.stage, 'expressed', 'coercive scene must not advance stage to 표출');
        assert.notStrictEqual(relSeryung.stage, 'settled', 'coercive scene must not advance stage to 결실');
        const relInter = plain(await api.getRelation(S, '세령', '푸딩'));
        assert.ok(relInter.score < -40, `inter-entity hostility reflected in score, got ${relInter.score}`);

        // 3) Gender separation & expanded positions & auto-contraception
        st = plain(await api.getState(S));
        const igFemale = st.reader.gauges.intimacy['세령'];
        const igMale = st.reader.gauges.intimacy['푸딩'];
        assert.strictEqual(igFemale.position, '굴곡위 / 프레스 (mating press)', 'detects newly added position 굴곡위 / 프레스');
        assert.strictEqual(igFemale.ejaculation, 0, 'female character never accumulates ejaculation');
        assert.ok(igFemale.lubrication > 0, 'female character tracks lubrication');
        assert.strictEqual(igFemale.barrier?.state, 'none', 'unmentioned contraception in penetrative sex auto-infers none');
        assert.strictEqual(igFemale.barrier?.inferred, true, 'auto-inferred barrier marked inferred=true');
        assert.strictEqual(igMale.lubrication, 0, 'male character never accumulates lubrication');
        assert.strictEqual(igMale.climax, 0, 'male character uses ejaculation rather than female climax');
        assert.strictEqual(igMale.ejaculationTriggered, true, 'male ejaculation triggers on 사정');
        assert.strictEqual(igMale.ejaculationCount, 1, 'male ejaculationCount increments on 사정');
        assert.strictEqual(igMale.ejaculation, igMale.climaxFloor, 'male ejaculation resets to sensitized baseline after ejaculation');
        assert.ok(igMale.ejaculation > 0 && igMale.ejaculation < 50, `male sensitized ejaculation floor rises cleanly, got ${igMale.ejaculation}`);
        assert.strictEqual(st.reader.gauges.body['푸딩']?.cycle, null, 'male character has no menstrual cycle');

        // UI rendering check for gender separation & 20 positions
        const openF = await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, tab: 'gauges', entity: '세령' });
        assert.strictEqual(openF.ok, true);
        const overlay = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay.innerHTML.includes('📊 판독 · 게이지') && !overlay.innerHTML.includes('🔎 6대 도메인 판독'), 'domains and gauges tabs merged into one unified tab');
        assert.ok(overlay.innerHTML.includes('절정 (오호고에)'), 'female UI renders 절정 (오호고에)');
        assert.ok(overlay.innerHTML.includes('윤활'), 'female UI renders 윤활');
        assert.ok(!overlay.innerHTML.includes('절정 (사정)'), 'female UI hides male 사정 gauge');
        assert.ok(overlay.innerHTML.includes('체위 (20종)') && overlay.innerHTML.includes('들박 / 대면들박 (standing carry)') && overlay.innerHTML.includes('역기승위 (reverse cowgirl)'), 'UI renders all 20 positions');
        assert.ok(overlay.innerHTML.includes('기억 · 장면 흐름') && overlay.innerHTML.includes('대사 · 종결어미') && overlay.innerHTML.includes('세계 오프신 동태'), 'unified tab includes all domain readings alongside gauges');
        const openDomainsAlias = await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, tab: 'domains', entity: '세령' });
        assert.strictEqual(openDomainsAlias.ok, true);
        const overlayAlias = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlayAlias.innerHTML.includes('ec-gauge-set') && overlayAlias.innerHTML.includes('수면 깊이'), 'legacy domains tab alias resolves to unified gauges/readings view');

        const openM = await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, tab: 'gauges', entity: '푸딩' });
        assert.strictEqual(openM.ok, true);
        const overlayM = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlayM.innerHTML.includes('절정 (사정)'), 'male UI renders 절정 (사정)');
        assert.ok(!overlayM.innerHTML.includes('절정 (오호고에)') && !overlayM.innerHTML.includes('>윤활<'), 'male UI hides female gauges');
        assert.ok(!overlayM.innerHTML.includes('>월경<'), 'male UI hides menstrual gauge');

        // 4) Menstrual cycle & story-time progression + pregnancy risk calculation
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't3', turnIdx: 3,
                cleanU: '세령은 생리 1일차라 아랫배가 묵직하다고 말했다.',
                cleanA: '세령은 침대에 누워 쉬었다.',
                packet: { s: '생리 시작', loc: '침실', time: 'Day 1', cast: ['세령'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.body['세령'].period.active, true);
        assert.strictEqual(st.reader.gauges.body['세령'].period.day, 1);
        // Same-day turn must NOT increment period day
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't4', turnIdx: 4,
                cleanU: '같은 날 저녁, 세령에게 따뜻한 차를 건넸다.',
                cleanA: '세령이 찻잔을 받아 들었다.',
                packet: { s: '같은 날 저녁', loc: '거실', time: 'Day 1', cast: ['세령'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.body['세령'].period.day, 1, 'same-day turn does not advance menstrual day');

        // Advance story time to Day 14 (ovulation) and have unprotected penetrative sex
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't5', turnIdx: 5,
                cleanU: '열흘 넘게 시간이 지나 배란일 당일, 세령과 다정하게 들박 자세로 관계를 가지며 안에 쌌다.',
                cleanA: '세령은 다정하게 목을 감싸 안으며 오호고에와 함께 절정에 달했다.',
                packet: { s: '합의된 친밀한 밤', loc: '침실', time: 'Day 14', cast: ['세령'], axes: { E: [{ key: '세령.기분', text: '다정함, 애정' }] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.body['세령'].period.active, false, 'period ended by Day 14');
        assert.strictEqual(st.reader.gauges.body['세령'].cycle.phase, 'ovulation', 'Day 14 detected as ovulation');
        assert.strictEqual(st.reader.gauges.body['세령'].cycle.lastRisk?.level, '매우 높음', 'unprotected internal ejaculation on ovulation day yields 매우 높음 risk');
        assert.strictEqual(st.reader.gauges.intimacy['세령'].position, '들박 / 대면들박 (standing carry)', 'detects 들박 position');
        assert.strictEqual(st.reader.gauges.intimacy['세령'].climaxTriggered, true, 'female 오호고에 climax triggers');
        assert.strictEqual(st.reader.gauges.intimacy['세령'].climaxCount, 1, 'female climaxCount increments on climax');
        assert.strictEqual(st.reader.gauges.intimacy['세령'].climax, 18, 'female climax resets to sensitized floor 18 after climax');
        assert.strictEqual(st.reader.gauges.intimacy['세령'].climaxFloor, 18, 'female climaxFloor rises to 18 after 1st climax');

        // 5) Libido probability + lore-based behavioral simulation + Character Engine push
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't6', turnIdx: 6,
                cleanU: '리나와 단둘이 침실에 남았다.',
                cleanA: '리나는 침대 끝에 조용히 앉아 시선을 내리깔았다.',
                packet: { s: '침실 단둘', loc: '침실', time: 'Day 14', cast: ['리나'], axes: { E: [] } }
            }
        });
        await api.setGauge(S, 'intimacy', '세령', { libido: 92 });
        await api.setGauge(S, 'intimacy', '리나', { libido: 90 });
        st = plain(await api.getState(S));
        const planSeryung = st.reader.gauges.intimacy['세령'].impulsePlan;
        const planRina = st.reader.gauges.intimacy['리나'].impulsePlan;
        assert.strictEqual(planSeryung.archetype, '주도·집착형', '세령 lore drives 주도·집착형 simulation');
        assert.strictEqual(planRina.archetype, '수줍·억제형', '리나 lore drives 수줍·억제형 simulation');
        assert.strictEqual(planSeryung.triggerTier, 'triggered', 'high libido triggers character engine push');
        assert.ok(planSeryung.initiateProb > planRina.initiateProb, 'dominant/possessive lore yields higher initiateProb than shy/repressed lore');

        const preview = plain(await api.previewPrompt(S, '세령을 바라본다.'));
        assert.ok(preview.live.includes('Libido Impulse [PUSH]') && preview.live.includes('주도·집착형'), 'prompt live block pushes libido simulation to character engine');
        assert.ok(preview.readingsLive.includes('성욕 엔진 [주도 발동]'), 'readings live block surfaces libido trigger');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('48. Entity Core fields: joined packet lines split into fields, one label per meaning, AI profile pass reports real failures', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-fields-01';
        const fieldKeysOk = (attrs) => Object.entries(attrs).every(([k, v]) => !/[=|]/.test(k) && !/[=|]/.test(v.value) && !/^[A-Za-z]/.test(k));

        // One E line carrying three facts; English aspects; a line without "|" (the core keeps it whole as text).
        await api.analyzeTurnNow({ scopeId: S, turn: { turnIdx: 5, packet: { cast: ['에리스', '서지훈'], axes: { E: [
            { key: '에리스.저항 = 단호함', text: '에리스.상태 = 지침 | 서지훈.감정 = 초조함' },
            { key: '에리스.Emotion', text: '조용히 결연함' },
            { key: '에리스.Appearance', text: '회색 망토' },
            { key: '서지훈.위치 = 계단 아래', text: '서지훈.위치 = 계단 아래' }
        ] } } } });
        let st = plain(await api.getState(S));
        const eris = st.entities['에리스'].attributes;
        assert.deepStrictEqual(Object.keys(eris).sort(), ['감정', '상태', '외모', '저항'].sort(), JSON.stringify(eris));
        assert.deepStrictEqual([eris['저항'].value, eris['상태'].value, eris['감정'].value, eris['외모'].value], ['단호함', '지침', '조용히 결연함', '회색 망토']);
        assert.strictEqual(st.entities['에리스'].mood, '조용히 결연함', 'a translated aspect still feeds the mood');
        assert.strictEqual(st.entities['서지훈'].attributes['감정'].value, '초조함', "a fact about another character goes to that character");
        assert.strictEqual(st.entities['서지훈'].attributes['위치'].value, '계단 아래');
        assert.ok(fieldKeysOk(eris) && fieldKeysOk(st.entities['서지훈'].attributes));

        // Fields saved by an older version: English keys, a duplicate in two languages, a joined line as one key.
        const key = [...host.storageMap.keys()].find(k => k.includes('libra.entity.core') && k.includes(S) && /:state$/.test(k));
        const raw = host.storageMap.get(key);
        const obj = typeof raw === 'string' ? JSON.parse(raw) : plain(raw);
        Object.assign(obj.entities['에리스'].attributes, {
            State: { value: '예전 상태', turnIdx: 2 },
            Relationship: { value: '서지훈을 믿기 시작함', turnIdx: 4 },
            '경계 = 높음': { value: '에리스.호흡 = 가빠짐 | 서지훈.위치 = 문 앞', turnIdx: 4 }
        });
        host.storageMap.set(key, typeof raw === 'string' ? JSON.stringify(obj) : obj);
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S });
        st = plain(await api.getState(S));
        const old = st.entities['에리스'].attributes;
        assert.strictEqual(old['상태'].value, '지침', 'of "State" and "상태" the newer one stays');
        assert.strictEqual(old['관계'].value, '서지훈을 믿기 시작함');
        assert.deepStrictEqual([old['경계'].value, old['호흡'].value], ['높음', '가빠짐']);
        assert.ok(!('위치' in old), "another character's fact is not kept on this one");
        assert.ok(fieldKeysOk(old), JSON.stringify(old));

        // The app lists each field as its own row, coloured by kind, with the turn it was seen.
        const res = await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, tab: 'profile', entity: '에리스' });
        assert.strictEqual(res.ok, true, JSON.stringify(res));
        const html = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay').innerHTML;
        assert.ok(html.includes('<div class="ec-attr" data-g="mind"><div class="ec-attr-k">감정</div><div class="ec-attr-v">조용히 결연함</div><div class="ec-attr-m"><span title="5턴에 관찰">T5</span></div></div>'), 'one row per field');
        assert.ok(html.includes('data-g="body"><div class="ec-attr-k">상태</div>') && html.includes('data-g="bond"><div class="ec-attr-k">관계</div>'));
        assert.ok(!/ec-attr-k">[^<]*[=|]/.test(html) && !html.includes('ec-attr-k">State<'), 'no raw keys in the list');

        // AI profile pass. A reply cut off mid-way still applies the characters that arrived whole,
        // and a name written a little differently still finds its character.
        host.llmReply = (sys) => (sys.includes('You are LIBRA Entity Core')
            ? '{"entities":[{"name":"에리스 씨","coreMind":"기한을 지킨다","psyche":"지쳤지만 단호함","goals":["종탑 문을 연다"]},{"name":"서지훈","coreMind":"동료를 지킨다","psyche":"초조' : null);
        const cut = plain(await api.analyze(S));
        assert.deepStrictEqual([cut.ok, cut.applied, cut.truncated], [true, 1, true], JSON.stringify(cut));
        st = plain(await api.getState(S));
        assert.strictEqual(st.entities['에리스'].profile.coreMind, '기한을 지킨다');
        assert.strictEqual(st.entities['에리스'].profile.source, 'ai');
        assert.match(st.meta.lastError, /끊겨 1명만/);
        const sent = host.nativeFetchCalls.filter(c => String(c.init?.body || '').includes('You are LIBRA Entity Core')).pop();
        const sentBody = JSON.parse(sent.init.body);
        assert.ok(Number(sentBody.max_tokens || sentBody.max_completion_tokens) >= 3000, `room for two profiles, asked ${sentBody.max_tokens || sentBody.max_completion_tokens}`);

        // A reply that is not JSON, and no AI connection, say so instead of a generic error.
        host.llmReply = (sys) => (sys.includes('You are LIBRA Entity Core') ? '분석할 수 없습니다.' : null);
        await assert.rejects(api.analyze(S), /JSON을 읽지 못했습니다/);
        host.llmReply = null;
        const cfg = L._internal.CORE_CONFIG;
        const wasOn = cfg.useLLM;
        cfg.useLLM = false;
        try {
            const off = plain(await api.analyze(S));
            assert.deepStrictEqual([off.ok, off.skipped], [false, 'no-ai'], JSON.stringify(off));
        } finally {
            cfg.useLLM = wasOn;
        }
        assert.match(plain(await api.getState(S)).meta.lastError, /AI 연결이 설정되지 않았습니다/);
        const ok = plain(await api.analyze(S));
        assert.strictEqual(ok.applied >= 1, true, JSON.stringify(ok));
        assert.strictEqual(plain(await api.getState(S)).meta.lastError, '', 'a good run clears the last error');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('49. High-capacity prompt & memory budgets: new defaults and one-time legacy-default auto-upgrade', async () => {
        // 1) Fresh install uses high-capacity defaults across core and extensions
        const fresh = configuredHost();
        const LF = await bootCore(fresh);
        for (const f of [ENTITY, WORLD, STORY, OOC]) fresh.install(f);
        await waitFor(() => linkedIds(fresh).length === 4, 6000, 'all 4 prompt extensions linked');

        assert.strictEqual(LF._internal.CORE_CONFIG.memory.recallBudgetChars, 20000);
        assert.strictEqual(LF._internal.CORE_CONFIG.memory.maxExcerptChars, 3000);
        assert.strictEqual(LF._internal.CORE_CONFIG.memory.maxItemsPerAxis, 6);
        assert.strictEqual(LF._internal.CORE_CONFIG.memory.resumMaxRecall, 5);
        assert.strictEqual(LF._internal.CORE_CONFIG.extensions.promptBudgetTokens, 20000);
        assert.strictEqual(LF._internal.CORE_CONFIG.extensions.hookTimeoutMs, 3500);

        const freshEc = plain(kernelOf(fresh).getSettings('libra.entity.core'));
        const freshWc = plain(kernelOf(fresh).getSettings('libra.world.core'));
        const freshSa = plain(kernelOf(fresh).getSettings('libra.story.author'));
        const freshOoc = plain(kernelOf(fresh).getSettings('libra.ooc.assistant'));
        assert.strictEqual(freshEc.maxPromptEntities, 6);
        assert.strictEqual(freshSa.guidanceMaxItems, 12);
        assert.strictEqual(freshEc.promptBudgetChars, undefined, 'retired Entity Core char budget removed');
        assert.strictEqual(freshWc.promptBudgetChars, undefined, 'retired World Core char budget removed');
        assert.strictEqual(freshSa.guidanceMaxChars, undefined, 'retired Story Author char budget removed');
        assert.strictEqual(freshOoc.maxPinnedChars, undefined, 'retired OOC pin char budget removed');
        assert.strictEqual(freshOoc.maxThreadInjectChars, undefined, 'retired OOC thread char budget removed');

        // 2) Pre-seeded legacy storage upgrades Core + remaining count defaults while retiring old char budgets
        const legacyHost = configuredHost();
        legacyHost.storageMap.set('LIBRA_Core_Config_v4', JSON.stringify({
            masterEnabled: true,
            useLLM: true,
            memory: { enabled: true, recallBudgetChars: 4500, maxExcerptChars: 1500, maxItemsPerAxis: 3, resumMaxRecall: 2 },
            extensions: { promptBudgetTokens: 4500, hookTimeoutMs: 1500 },
            setup: { completed: true }
        }));
        legacyHost.storageMap.set('libra:core:ext-settings:v1:libra.entity.core', JSON.stringify({
            promptBudgetChars: 1700,
            maxPromptEntities: 3
        }));
        legacyHost.storageMap.set('libra:core:ext-settings:v1:libra.story.author', JSON.stringify({
            guidanceMaxChars: 2400,
            guidanceMaxItems: 9
        }));
        const LL = await bootCore(legacyHost);
        legacyHost.install(ENTITY);
        legacyHost.install(STORY);
        await waitFor(() => linkedIds(legacyHost).includes('libra.entity.core') && linkedIds(legacyHost).includes('libra.story.author'), 6000, 'legacy host extensions linked');

        assert.strictEqual(LL._internal.CORE_CONFIG.memory.recallBudgetChars, 20000, 'legacy 4500 auto-upgraded to 20000');
        assert.strictEqual(LL._internal.CORE_CONFIG.memory.maxExcerptChars, 1500, 'custom 1500 preserved');
        assert.strictEqual(LL._internal.CORE_CONFIG.memory.maxItemsPerAxis, 6, 'legacy 3 auto-upgraded to 6');
        assert.strictEqual(LL._internal.CORE_CONFIG.memory.resumMaxRecall, 5, 'legacy 2 auto-upgraded to 5');
        assert.strictEqual(LL._internal.CORE_CONFIG.extensions.promptBudgetTokens, 20000, 'legacy 4500 tokens auto-upgraded to 20000');
        assert.strictEqual(LL._internal.CORE_CONFIG.extensions.hookTimeoutMs, 3500, 'legacy 1500ms timeout auto-upgraded to 3500ms');

        const ecSet = plain(kernelOf(legacyHost).getSettings('libra.entity.core'));
        assert.strictEqual(ecSet.promptBudgetChars, undefined, 'Entity Core legacy char budget stripped on load');
        assert.strictEqual(ecSet.maxPromptEntities, 6, 'Entity Core legacy 3 auto-upgraded to 6');
        assert.strictEqual(ecSet.__budgetUpgradedV1, undefined, 'internal marker does not leak into public settings');
        assert.strictEqual(ecSet.__budgetUnifiedV2, undefined, 'unified marker does not leak into public settings');

        const saSet = plain(kernelOf(legacyHost).getSettings('libra.story.author'));
        assert.strictEqual(saSet.guidanceMaxChars, undefined, 'Story Author legacy char budget stripped on load');
        assert.strictEqual(saSet.guidanceMaxItems, 9, 'Story Author custom 9 preserved');

        // 3) Explicitly lowering back to 4500 / 3 AFTER migration must survive reload (one-time guard)
        await LL.Config.update({ memory: { recallBudgetChars: 4500 } });
        await kernelOf(legacyHost).updateSettings('libra.entity.core', { maxPromptEntities: 3 });
        legacyHost.unload(CORE_NAME);
        legacyHost.unload('libra_entity_core');
        const LL2 = await bootCore(legacyHost);
        legacyHost.install(ENTITY);
        await waitFor(() => linkedIds(legacyHost).includes('libra.entity.core'), 6000, 'reloaded entity core linked');
        assert.strictEqual(LL2._internal.CORE_CONFIG.memory.recallBudgetChars, 4500, 'explicit 4500 after migration stays 4500');
        assert.strictEqual(kernelOf(legacyHost).getSettings('libra.entity.core').maxPromptEntities, 3, 'explicit 3 after migration stays 3');
        assert.strictEqual(fresh.errors.length, 0, JSON.stringify(fresh.errors.slice(0, 3)));
        assert.strictEqual(legacyHost.errors.length, 0, JSON.stringify(legacyHost.errors.slice(0, 3)));
    });

    await test('50. Large-session AI analysis: high output budgets, batch chunking, DB-Sync tokens, and truncated-JSON retry recovery', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message.push(
            { role: 'user', chatId: 'ls-u-2', data: '세령, 서지훈, 카엘, 아리아, 레오가 종탑에 모였다.' },
            { role: 'char', chatId: 'ls-a-2', data: '세령이 숨을 고르며 지도를 펼쳤다. "다섯 명이 모두 모였으니 계획을 세우자." 서지훈과 카엘, 아리아, 레오가 고개를 끄덕였다.' }
        );
        const L = await bootCore(host);
        await L.Config.update({ memory: { excludeRecentTurns: 0, episodeTurnThreshold: 2 } });

        // 1) Core DB-Sync L0 & L1 budgets
        const sync = await L.Memory.syncNow({ excludeRecentTurns: 0 });
        assert.strictEqual(sync.ok, true, JSON.stringify(sync));
        const l0Body = JSON.parse(host.nativeFetchCalls.find(c => String(c.init?.body || '').includes('4-axis packet')).init.body);
        assert.ok(Number(l0Body.max_tokens) >= 2000, `DB-Sync L0 max_tokens >= 2000 (got ${l0Body.max_tokens})`);
        const l1Call = host.nativeFetchCalls.find(c => String(c.init?.body || '').includes('macro narrative archivist'));
        if (l1Call) {
            const l1Body = JSON.parse(l1Call.init.body);
            assert.ok(Number(l1Body.max_tokens) >= 3200, `DB-Sync L1 max_tokens >= 3200 (got ${l1Body.max_tokens})`);
        }

        // Install extensions
        for (const f of [STORY, WORLD, ENTITY, VOICE, PERSONA, OOC, WRITER]) host.install(f);
        await waitFor(() => linkedIds(host).length === 7, 6000, 'all 7 AI extensions linked');
        const S = 'chat-main-01';

        // 2) Story Author: high maxTokens (>=3200 / >=2400) + retry recovery when first response is truncated
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        await saApi.whenIdle(15000);
        await kernelOf(host).updateSettings('libra.story.author', { planInterval: 1 });
        let saAuthorAttempt = 0;
        let saDirectorAttempt = 0;
        const saCallLogs = [];
        host.llmReply = (sys, body) => {
            const usr = String((body?.messages || []).filter(m => m?.role !== 'system').map(m => m?.content || '').join('\n'));
            if (usr.includes('[STAGE: LIBRA Story Author]')) {
                saAuthorAttempt += 1;
                saCallLogs.push({ role: 'author', max_tokens: body.max_tokens });
                if (saAuthorAttempt === 1) return '<think>긴 추론</think>{"currentArc":"끊긴 아크","nextBeats":["비트1","비트';
                return '<think>재추론</think>' + JSON.stringify({ currentArc: '대형 세션 재시도 복구 아크', narrativeGoal: '다섯 인물의 갈등을 조율한다', scenePhase: 'escalation', activeTensions: ['자정 기한'], primaryTension: '종탑 개방 주도권', openQuestions: ['열쇠의 비밀'], payoffCandidates: ['비밀 통로'], recommendedBeatType: 'confrontation', nextBeats: ['세령이 지도를 내민다', '카엘이 반론한다'], beatReason: '대립 고조', escalationDelta: 1, guardrails: ['유저 의사 존중'], doNotResolveYet: ['종탑 내부'], relationStateSignals: [], environmentPressures: ['야간 시정 불량'], focusCharacters: ['세령', '서지훈'], recentDecisions: ['모임 성사'], userIntentAlignment: '협상' });
            }
            if (usr.includes('[STAGE: LIBRA Director]')) {
                saDirectorAttempt += 1;
                saCallLogs.push({ role: 'director', max_tokens: body.max_tokens });
                return JSON.stringify({ sceneMandate: '대형 세션 연출 실행', executionMode: 'forceful', beatTypeToExecute: 'confrontation', requiredOutcomes: ['긴장감이 구체화된다'], forbiddenMoves: [], emphasis: [], stagingInstructions: [], dialogueInstructions: [], pacingInstructions: [], continuityLocks: [], authorPlanInputs: [], targetPacing: 'brisk', pressureLevel: 'strong', focusCharacters: ['세령'], endingRequirement: '응답 완료' });
            }
            return null;
        };
        const saRes = plain(await saApi.replan(S));
        assert.strictEqual(saRes.planSource, 'ai', JSON.stringify(saRes));
        assert.strictEqual(saAuthorAttempt, 2, 'Story Author retried once after truncated JSON');
        assert.ok(saCallLogs[0].max_tokens >= 3200, `author initial max_tokens >= 3200 (got ${saCallLogs[0].max_tokens})`);
        assert.ok(saCallLogs[1].max_tokens >= 4800, `author retry max_tokens >= 4800 (got ${saCallLogs[1].max_tokens})`);
        assert.ok(saCallLogs.find(c => c.role === 'director').max_tokens >= 2400, 'director max_tokens >= 2400');
        assert.strictEqual(plain(await saApi.getState(S)).author.currentArc, '대형 세션 재시도 복구 아크');

        // 3) World Core: >=4096 initial + >=8192 retry recovery
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        await wcApi.rebuild(S);
        await kernelOf(host).updateSettings('libra.world.core', { aiAnalysis: true, aiInterval: 1 });
        let wcAttempt = 0;
        const wcTokens = [];
        host.llmReply = (sys, body) => {
            if (!sys.includes('You are LIBRA World Core')) return null;
            wcAttempt += 1;
            wcTokens.push(body.max_tokens);
            if (wcAttempt === 1) return '{"summary":"끊긴 코덱스","laws":["야간 통제","미완';
            return '<think>세계 정리</think>' + JSON.stringify({ summary: '복구된 대형 세계 코덱스', laws: ['야간 통제', '종탑 봉인'], institutions: [{ name: '종지기 조합', summary: '열쇠 관리' }], factions: [{ name: '기록관파', goal: '봉인 해제', stance: '경계' }], regions: [{ name: '종탑 광장', summary: '중심지' }], tone: 'dark mystery', forecast: '자정 봉인 해제', warnings: ['설정 일관성 유지'] });
        };
        const wcRes = plain(await wcApi.analyze(S, { force: true }));
        assert.strictEqual(wcRes.ok, true, JSON.stringify(wcRes));
        assert.strictEqual(wcAttempt, 2, 'World Core retried once after truncated JSON');
        assert.ok(wcTokens[0] >= 4096 && wcTokens[1] >= 8192, `World Core tokens: ${JSON.stringify(wcTokens)}`);
        assert.strictEqual(plain(await wcApi.getState(S)).codex.summary, '복구된 대형 세계 코덱스');

        // 4) Entity Core: 5 characters -> chunked (3 + 2), high budget, truncated chunk retries only missing entity
        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        for (const name of ['세령', '서지훈', '카엘', '아리아', '레오']) {
            await ecApi.addEntity(S, { name, factKey: '역할', factValue: `${name} 동료` });
        }
        await kernelOf(host).updateSettings('libra.entity.core', { aiAnalysis: true, aiMaxEntities: 5 });
        const ecCalls = [];
        let ecTruncateOnce = true;
        host.llmReply = (sys, body) => {
            if (!sys.includes('You are LIBRA Entity Core')) return null;
            const u = String(body?.messages?.[1]?.content || '');
            const m = /Characters to profile:\s*([^\n]+)/.exec(u);
            const names = m ? m[1].split(',').map(x => x.trim()).filter(Boolean) : [];
            ecCalls.push({ names, max_tokens: body.max_tokens });
            if (ecTruncateOnce && names.length === 3) {
                ecTruncateOnce = false;
                return JSON.stringify({
                    entities: names.slice(0, 2).map(n => ({ name: n, gender: 'female', coreMind: `${n} 핵심`, psyche: '집중' }))
                }).slice(0, -2) + ',{"name":"' + names[2] + '","coreMind":"잘림';
            }
            return JSON.stringify({
                entities: names.map(n => ({ name: n, gender: n === '서지훈' || n === '카엘' || n === '레오' ? 'male' : 'female', coreMind: `${n} 완결 프로필`, psyche: '안정' }))
            });
        };
        const ecRes = plain(await ecApi.analyze(S, { force: true }));
        assert.strictEqual(ecRes.ok, true, JSON.stringify(ecRes));
        assert.strictEqual(ecRes.chunks, 2, `5 entities split into 2 chunks: ${JSON.stringify(ecCalls)}`);
        assert.strictEqual(ecCalls[0].names.length, 3, 'first chunk has 3 entities');
        assert.ok(ecCalls[0].max_tokens >= 6000, `3-entity chunk max_tokens >= 6000 (got ${ecCalls[0].max_tokens})`);
        assert.strictEqual(ecCalls[1].names.length, 1, 'truncated chunk retried only the 1 missing entity');
        assert.ok(ecCalls[1].max_tokens >= 4800, `missing entity retry boosted max_tokens >= 4800 (got ${ecCalls[1].max_tokens})`);
        assert.strictEqual(ecCalls[2].names.length, 2, 'second chunk has remaining 2 entities');
        assert.strictEqual(ecRes.applied, 5, JSON.stringify(ecRes));
        assert.strictEqual(ecRes.truncated, false, 'all 5 profiles completed without truncation');

        // 5) Voice Director: 30 segments split into 2 batches (24 + 6) with >=2400 maxTokens
        const vdApi = host.sandboxOf('libra_voice_director').LIBRA_VoiceDirectorAPI;
        const thirtyLines = Array.from({ length: 15 }, (_, i) => `해설 ${i}번째 줄이다.\n"대사 ${i}번째 줄이야!"`).join('\n');
        const vdCalls = [];
        host.llmReply = (sys, body) => {
            if (!sys.includes('You are LIBRA Voice Director')) return null;
            const u = String(body?.messages?.[1]?.content || '');
            const idxs = [...u.matchAll(/^\[(\d+)\]/gm)].map(m => Number(m[1]));
            vdCalls.push({ count: idxs.length, max_tokens: body.max_tokens });
            return JSON.stringify(idxs.map(idx => ({ index: idx, speaker: idx % 2 === 1 ? '세령' : 'Narrator', emotion: '긴장', toneTag: '', instruction: '' })));
        };
        const vdRes = plain(await vdApi.directTurn({ scopeId: S, turnKey: 'vd-large-1', text: thirtyLines, useAI: true, force: true }));
        assert.strictEqual(vdRes.directedBy, 'ai');
        assert.strictEqual(vdCalls.length, 2, `30 segments batched into 24+6: ${JSON.stringify(vdCalls)}`);
        assert.deepStrictEqual([vdCalls[0].count, vdCalls[1].count], [24, 6]);
        assert.ok(vdCalls[0].max_tokens >= 2400 && vdCalls[1].max_tokens >= 2400, JSON.stringify(vdCalls));

        // 6) Utility extensions (Persona Linker, OOC Assistant, Input Writer) pass >=3000 maxTokens
        const utilTokens = [];
        host.llmReply = (sys, body) => {
            if (sys.includes('LIBRA Persona Linker')) {
                utilTokens.push(['persona', body.max_tokens]);
                return JSON.stringify({ name: '카엘', role: '기록관', appearance: '단정함', personality: '신중함', background: '왕립 기록관', relationships: '세령과 협력', currentState: '종탑' });
            }
            if (sys.includes('LIBRA OOC Assistant')) {
                utilTokens.push(['ooc', body.max_tokens]);
                return '종탑 열쇠는 오래전 기록관이 맡긴 물건입니다.';
            }
            if (sys.includes('LIBRA Input Writer')) {
                utilTokens.push(['writer', body.max_tokens]);
                return '나는 조심스레 종탑 문손잡이에 손을 얹었다.';
            }
            return null;
        };
        await host.sandboxOf('libra_persona_linker').LIBRA_PersonaLinkerAPI.generate({ scopeId: S, nameHint: '카엘' });
        await host.sandboxOf('libra_ooc_assistant').LIBRA_OocAssistantAPI.ask('@기억 종탑 열쇠', { scopeId: S });
        await host.sandboxOf('libra_input_writer').LIBRA_InputWriterAPI.draft({ scopeId: S, note: '문손잡이를 잡는다' });
        host.llmReply = null;
        assert.strictEqual(utilTokens.length, 3, JSON.stringify(utilTokens));
        assert.ok(utilTokens.find(([k]) => k === 'persona')[1] >= 3000, 'Persona Linker maxTokens >= 3000');
        assert.ok(utilTokens.find(([k]) => k === 'ooc')[1] >= 3200, 'OOC Assistant maxTokens >= 3200');
        assert.ok(utilTokens.find(([k]) => k === 'writer')[1] >= 3200, 'Input Writer maxTokens >= 3200');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('51. Third-party ecosystem guardrails: mustInclude budget fairness cap & core-update IPC drift recovery banner', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const rp = L._internal.RequestPipeline;

        // 1) Multi-extension mustInclude runaway is capped at 45% of total budget and trimmed cleanly
        const huge = 'X'.repeat(4500); // ~1500 tokens
        const normal = 'Y'.repeat(600); // ~200 tokens
        const multi = plain(rp.selectExtensionContributions([
            { extensionId: 'ext.rogue', key: 'rogue:1', mustInclude: true, priority: 'required', relevance: 1, weightBoost: 0, text: huge },
            { extensionId: 'ext.good', key: 'good:1', mustInclude: false, priority: 'conditional', relevance: 0.8, weightBoost: 0, text: normal }
        ], 1000));
        assert.ok(multi.usedTokens <= 1000, `usedTokens <= budget (got ${multi.usedTokens})`);
        assert.strictEqual(multi.trimmed.length, 1, 'rogue mustInclude was trimmed');
        assert.strictEqual(multi.selected.length, 2, 'other extension still got selected after 45% cap');
        assert.ok(multi.selected[0].text.includes('[예산 상한으로 생략됨]'), 'trimmed suffix appended');

        // 2) Single-extension mustInclude can use up to budgetTokens without exceeding it
        const single = plain(rp.selectExtensionContributions([
            { extensionId: 'ext.solo', key: 'solo:1', mustInclude: true, priority: 'required', relevance: 1, weightBoost: 0, text: huge }
        ], 1000));
        assert.ok(single.usedTokens <= 1000, `single mustInclude stays within budget (${single.usedTokens})`);
        assert.strictEqual(single.trimmed.length, 1);

        // 3) Core update resets //@allowed-ipc -> drift detection flags it & Hub renders 1-click restore banner
        await L.Config.update({ extensions: { customIpcAllow: ['community_drift_ext'] } });
        const coreRec = host.db.plugins.find(p => p.name === CORE_NAME);
        coreRec.script = coreRec.script.replace(/\r?\n?\/\/ \[LIBRA Custom IPC\]\r?\n\/\/@allowed-ipc[^\r\n]*/g, '');
        coreRec.allowedIPC = coreRec.allowedIPC.filter(n => n !== 'community_drift_ext');

        const drift = plain(await L.Installer.getCustomIpcSyncStatus());
        assert.strictEqual(drift.needed, true, JSON.stringify(drift));
        assert.deepStrictEqual(drift.missing, ['community_drift_ext']);
        assert.strictEqual(L._internal.MemoryState.customIpcDrift?.needed, true);

        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'home' });
        assert.ok(gui._root().innerHTML.includes('본체 헤더 지금 복원') && gui._root().innerHTML.includes('community_drift_ext'), 'home page shows IPC drift restore banner');
        await gui.open({ page: 'extensions' });
        assert.ok(gui._root().innerHTML.includes('본체 헤더 지금 복원') && gui._root().innerHTML.includes('community_drift_ext'), 'extensions page shows IPC drift restore banner');

        const synced = plain(await L.Installer.syncCoreIpcHeader({ reload: false }));
        assert.strictEqual(synced.ok, true, JSON.stringify(synced));
        assert.strictEqual(L._internal.MemoryState.customIpcDrift, null, 'drift cleared after sync');
        await gui.open({ page: 'home' });
        assert.ok(!gui._root().innerHTML.includes('본체 헤더 지금 복원'), 'banner gone once restored');
        gui.close();

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('52. Entity Core User Persona separation: auto-detect from host, no self-relations, NPC-only AI & read-only user_reference', async () => {
        const host = configuredHost();
        host.dbState = { username: '푸딩', personas: [{ id: 'p-1', name: '다른페르소나' }, { id: 'p-2', name: '푸딩' }], selectedPersona: 0 };
        host.mockChar.chats[0].bindedPersona = 'p-2';
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');

        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-main-01';

        // Core getScope resolves chat bindedPersona ('푸딩') over selectedPersona[0], and Entity Core reads it over IPC
        const coreScope = plain(await L.DbMemoryEngine.resolveCurrentChatScope(true));
        assert.strictEqual(coreScope.personaName, '푸딩', JSON.stringify(coreScope));
        const detectedPersona = plain(await api.getPersona(S));
        assert.strictEqual(detectedPersona.name, '푸딩', JSON.stringify(detectedPersona));

        // Analyze a turn featuring male user persona 푸딩 and female NPC 세령 (no explicit personaName hint needed)
        await api.analyzeTurnNow({
            scope: { scopeId: S },
            turn: {
                id: 't-p-1', turnIdx: 1,
                cleanU: '푸딩이 조심스럽게 세령에게 다가가 입을 맞추고 허리를 감쌌다.',
                cleanA: '세령이 숨을 고르며 푸딩을 바라보았다. 그의 품에서 세령의 다리가 풀리며 오호고에가 터졌고, 푸딩도 사정 직전에 달했다.',
                packet: {
                    s: '푸딩과 세령이 침실에서 친밀한 시간을 가졌다.',
                    loc: '1302호 침실',
                    cast: ['푸딩', '세령'],
                    axes: {
                        E: [
                            { key: '푸딩.성별', text: '남성' },
                            { key: '세령.성별', text: '여성' },
                            { key: '세령 -> 푸딩 (affection)', text: '조용히 의지하며 마음을 연다' }
                        ]
                    }
                }
            }
        });

        const st = plain(await api.getState(S));
        // 1) No self-relsim pair @persona::푸딩, only @persona::세령 with actor 푸딩
        assert.strictEqual(Boolean(st.reader.gauges.relsim.pairs['@persona::푸딩']), false, 'no self relsim pair for user persona');
        assert.strictEqual(Boolean(st.reader.gauges.relsim.pairs['@persona::세령']), true, 'relsim pair created for NPC 세령');
        assert.ok(st.reader.readings.relsim.every(r => !String(r.pair || '').endsWith('::푸딩')), 'no self-relsim readings');

        // 2) 푸딩 retains male intimacy gauge (no impulsePlan push), 세령 has female intimacy + libido simulation
        assert.strictEqual(st.reader.gauges.intimacy['푸딩']?.gender, 'male');
        assert.strictEqual(st.reader.gauges.intimacy['푸딩']?.impulsePlan, null, 'no libido push for user persona');
        assert.strictEqual(st.reader.gauges.intimacy['세령']?.gender, 'female');
        assert.ok(st.reader.gauges.intimacy['세령']?.impulsePlan !== null, 'NPC keeps libido simulation');

        // 3) AI analysis excludes 푸딩 and profiles only 세령
        let profiledPrompt = '';
        host.llmReply = (sys, body) => {
            if (!sys.includes('You are LIBRA Entity Core')) return null;
            profiledPrompt = String(body?.messages?.[1]?.content || '');
            return JSON.stringify({ entities: [{ name: '세령', gender: 'female', coreMind: '푸딩을 믿으려 한다', psyche: '긴장 속 의지' }] });
        };
        const aiRes = plain(await api.analyze(S));
        host.llmReply = null;
        assert.strictEqual(aiRes.ok, true, JSON.stringify(aiRes));
        assert.deepStrictEqual(aiRes.entities, ['세령'], `AI should only profile NPCs, got ${JSON.stringify(aiRes.entities)}`);
        assert.ok(!profiledPrompt.includes('Characters to profile: 푸딩'), '푸딩 excluded from AI prompt');

        // 4) Prompt separation: 세령 in Archive/Live, 푸딩 in read-only User Persona block
        const prev = plain(await api.previewPrompt(S, '세령에게 말을 건다'));
        assert.ok(prev.archive.includes('Name: 세령') && !prev.archive.includes('Name: 푸딩'), 'Archive only lists NPCs');
        assert.ok(prev.live.includes('Name: 세령') && !prev.live.includes('Name: 푸딩'), 'NPC Live does not list 푸딩 as NPC');
        assert.ok(prev.live.includes('[Entity Core User Persona | role="user_reference"]') && prev.live.includes('푸딩'), '푸딩 emitted in read-only user_reference block');

        // 5) UI separation: sidebar pins ★ 푸딩 separately and counts NPC 1; 푸딩's 관계 tab has no ★ 주인공 self-card
        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, entity: '푸딩', tab: 'relations' });
        const doc = host.plugins.get('libra_entity_core').doc;
        const overlay = () => doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        let html = overlay().innerHTML;
        assert.ok(html.includes('인물<b>1</b>'), 'sidebar counts 1 NPC excluding user persona');
        assert.ok(html.includes('주인공 · 페르소나') && html.includes('★ 주인공 (페르소나)'), '푸딩 marked as user persona in sidebar & hero');
        assert.ok(html.includes('★ 주인공 해제'), 'persona clear button visible');
        assert.ok(html.includes('세령') && !html.includes('★ 주인공</div>') && !html.includes('푸딩 → 주인공'), 'no self-card on 푸딩 relations tab');

        // Also test 1-click ec-clear-persona & ec-set-persona + cleanup of legacy self-pairs
        const clearBtn = { getAttribute: k => (k === 'data-ext-action' ? 'ec-clear-persona' : null), dataset: {}, closest: () => null };
        await overlay().dispatch('click', { target: { closest: s => (s === '[data-ext-action]' ? clearBtn : null) } });
        html = overlay().innerHTML;
        assert.ok(html.includes('인물<b>2</b>') && html.includes('★ 주인공 지정'), 'clearing persona restores NPC count to 2 and shows ★ 주인공 지정 button');

        await api.setPersona(S, '푸딩');
        const pInfo = plain(await api.getPersona(S));
        assert.strictEqual(pInfo.name, '푸딩');
        await api.rebuild(S);
        const stAfter = plain(await api.getState(S));
        assert.strictEqual(Boolean(stAfter.reader.gauges.relsim.pairs['@persona::푸딩']), false, 'self-relsim stays pruned after rebuild');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('53. World Core: reworded deadlines merge, conditions replace their own kind per place, rules keep their own room', async () => {
        const host = configuredHost();
        await bootCore(host);
        host.install(WORLD);
        await waitFor(() => linkedIds(host).includes('libra.world.core'), 4000, 'world core linked');
        const api = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        const S = 'chat-world-53';
        const turn = (turnIdx, axes, extra = {}) => api.analyzeTurnNow({ scopeId: S, turn: { id: `w53-${turnIdx}`, turnIdx, packet: { loc: '시계탑 > 기계실', cast: ['에리스', '서지훈'], axes, ...extra } } });
        const conds = st => st.rules.filter(r => r.kind === 'condition');

        await turn(1, {
            W: [{ key: '시계탑 기계실', text: '창밖 구름이 걷히며 달빛이 톱니 위에 흰 선을 그음' }, { key: '시계탑 기계실 바닥', text: '바닥 돌이 생각보다 차가워 무릎이 시림' }],
            P: [{ key: '경비대의 순찰 또는 방문', text: '서지훈은 경비대가 자정 전에 올 것으로 봄' }]
        });
        // The core keeps a line without "|" whole and keys it by its first 24 characters.
        await turn(2, {
            W: [{ key: '시계탑 기계실', text: '창밖 바람이 세게 불어 유리가 울리고 구름이 두꺼워져 달빛이 사라짐' }, { key: '시계탑 기계실 — 벽시계 진동이 바', text: '시계탑 기계실 — 벽시계 진동이 바닥을 타고 전해짐' }],
            P: [{ key: '경비대의 시계탑 방문 가능성', text: '서지훈은 경비대가 10분 안에 도착할 것으로 예상함' }]
        });
        await turn(3, {
            W: [{ key: '시계탑 기계실 바닥 돌', text: '바닥의 냉기가 등까지 올라옴' }, { key: '시계탑', text: '자정 이후에는 누구도 종을 울릴 수 없음' }],
            P: [
                { key: '경비대의 순찰 또는 시계탑 방문 — 서', text: '경비대의 순찰 또는 시계탑 방문 — 서지훈은 응답이 없으면 경비대가 직접 올 것으로 보고 남은 시간이 몇 분뿐이라 봄' },
                { key: '에리스의 열쇠 반납', text: '새벽까지 열쇠를 관리인에게 돌려줘야 함' }
            ]
        });
        let st = plain(await api.getState(S));
        const open = st.clocks.filter(c => c.status === 'open');
        assert.strictEqual(open.length, 2, `three wordings of one pressure are one clock: ${JSON.stringify(open.map(c => c.label))}`);
        const guard = open.find(c => c.label === '경비대의 순찰 또는 시계탑 방문');
        assert.ok(guard, 'a line cut at 24 characters is split at its own dash');
        assert.strictEqual(guard.text, '서지훈은 응답이 없으면 경비대가 직접 올 것으로 보고 남은 시간이 몇 분뿐이라 봄');
        assert.deepStrictEqual([guard.openedAt, guard.lastSeen, guard.ticks], [1, 3, 3]);
        assert.ok(guard.aliases.length >= 2, 'earlier wordings stay as aliases');
        // Same place, same kind of change: the newer one stays. Different kinds stay side by side.
        const c3 = conds(st);
        assert.deepStrictEqual(c3.map(r => [r.aspect, r.turnIdx]).sort(), [['sky', 2], ['sound', 2], ['temp', 3]], JSON.stringify(c3));
        assert.ok(c3.every(r => !r.subject.includes('—')), 'no cut line as a subject');
        assert.deepStrictEqual(c3.find(r => r.aspect === 'sound').subject, '시계탑 기계실');
        assert.deepStrictEqual(st.rules.filter(r => r.kind === 'rule').map(r => r.text), ['자정 이후에는 누구도 종을 울릴 수 없음']);

        // A RESOLVED key worded differently still closes the clock; a clock left alone goes quiet.
        await turn(4, {}, { resolved: ['경비대 시계탑 방문'] });
        await turn(16, { N: [{ key: '에리스', text: '계단을 내려감' }] });
        st = plain(await api.getState(S));
        assert.strictEqual(st.clocks.find(c => c.label === '경비대의 순찰 또는 시계탑 방문').status, 'resolved');
        const live = (await api.previewPrompt(S)).live;
        assert.ok(!live.includes('에리스의 열쇠 반납'), 'a clock not raised for 12 turns leaves the prompt');

        // A repeated non-weather fact becomes a rule.
        for (const t of [17, 18, 19]) await turn(t, { W: [{ key: '시계탑 정문', text: '정문 열쇠는 관리인만 가지고 있음' }] });
        st = plain(await api.getState(S));
        assert.ok(st.rules.some(r => r.kind === 'rule' && r.text === '정문 열쇠는 관리인만 가지고 있음' && r.hits === 3), JSON.stringify(st.rules));

        // State saved by an older version: every rewording its own clock, a cut key, piled-up conditions.
        const key = [...host.storageMap.keys()].find(k => k.includes('libra.world.core') && k.includes(S) && /:state$/.test(k));
        const raw = host.storageMap.get(key);
        const obj = typeof raw === 'string' ? JSON.parse(raw) : plain(raw);
        const oldClock = (label, text, openedAt, lastSeen, ticks) => ({ key: label.toLowerCase(), label, text, region: '기계실', openedAt, lastSeen, ticks, status: 'open', resolvedAt: 0 });
        obj.clocks = [
            oldClock('관리인의 재방문 또는 호출', '관리인이 곧 다시 올 것으로 봄', 20, 21, 3),
            oldClock('관리인의 기계실 방문 가능성', '관리인이 10분 안에 올 것으로 예상함', 21, 22, 2),
            oldClock('관리인의 재방문 또는 기계실 방문 — 에', '관리인의 재방문 또는 기계실 방문 — 에리스는 남은 시간이 몇 분뿐이라 봄', 23, 23, 1)
        ];
        const oldCond = (subject, text, turnIdx) => ({ key: `${subject}|${text}`, subject, text, kind: 'condition', turnIdx, firstSeen: turnIdx, hits: 1 });
        obj.rules = [
            ...obj.rules.filter(r => r.kind === 'rule'),
            oldCond('종루', '창밖 구름이 걷히며 별이 보임', 20),
            oldCond('종루 계단', '계단 돌이 차가워 발끝이 시림', 20),
            oldCond('종루 계단 난간', '창밖 바람이 거세져 별이 사라짐', 21),
            oldCond('종루 — 멀리서 종 소리가 바람을 타', '종루 — 멀리서 종 소리가 바람을 타고 들려옴', 21),
            oldCond('종루', '벽 틈으로 새는 소리가 멎음', 22),
            oldCond('종루', '경비 명부에 이름을 올려야만 들어올 수 있음', 22)
        ];
        host.storageMap.set(key, typeof raw === 'string' ? JSON.stringify(obj) : obj);
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S });
        st = plain(await api.getState(S));
        assert.strictEqual(st.clocks.length, 1, JSON.stringify(st.clocks.map(c => c.label)));
        assert.deepStrictEqual([st.clocks[0].label, st.clocks[0].text, st.clocks[0].openedAt, st.clocks[0].lastSeen, st.clocks[0].ticks], ['관리인의 재방문 또는 기계실 방문', '에리스는 남은 시간이 몇 분뿐이라 봄', 20, 23, 6]);
        const oldConds = conds(st);
        assert.deepStrictEqual(oldConds.map(r => r.text).sort(), ['벽 틈으로 새는 소리가 멎음', '창밖 바람이 거세져 별이 사라짐', '계단 돌이 차가워 발끝이 시림'].sort(), JSON.stringify(oldConds));
        assert.ok(st.rules.some(r => r.kind === 'rule' && r.text === '경비 명부에 이름을 올려야만 들어올 수 있음'), 'a stored condition that states a rule moves to the rules');
        assert.ok(st.rules.some(r => r.text === '자정 이후에는 누구도 종을 울릴 수 없음'), 'existing rules survive the repair');

        // Conditions have their own room: a long run of them does not push the rules out.
        for (let i = 0; i < 30; i += 1) await turn(30 + i, { W: [{ key: `골목 ${i}`, text: `골목 ${i}에 안개가 낌` }] }, { loc: `골목 ${i}` });
        st = plain(await api.getState(S));
        assert.ok(conds(st).length <= 24, `conditions are capped, got ${conds(st).length}`);
        assert.ok(st.rules.some(r => r.text === '자정 이후에는 누구도 종을 울릴 수 없음'), 'rules are not evicted by conditions');

        // The dashboard: kind icons on conditions; with no rules, a way to ask the AI for them.
        const res = await kernelOf(host).openUiApp('libra.world.core', { scopeId: S, tab: 'rules' });
        assert.strictEqual(res.ok, true, JSON.stringify(res));
        const html = host.plugins.get('libra_world_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay').innerHTML;
        assert.ok(html.includes('<span class="wc-asp" title="하늘·날씨">🌤</span>'), 'condition rows carry their kind');
        assert.ok(!html.includes('wc-subj">골목 0에'), 'no cut line in a subject chip');
        await api.clearScope('chat-world-empty');
        await kernelOf(host).openUiApp('libra.world.core', { scopeId: 'chat-world-empty', tab: 'rules' });
        const emptyHtml = host.plugins.get('libra_world_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay').innerHTML;
        assert.ok(emptyHtml.includes('data-ext-action="analyze">🤖 AI로 법칙 정리'), 'empty rules card offers the AI pass');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('70. Voice Director: LIBRA Dashboard player widget + live bar chip, pause/skip, deletable speakers, engine settings moved into ⚙ 설정', async () => {
        const host = configuredHost();
        host.strictRootDom = true;
        const ID = 'libra.voice.director';
        const CFG_KEY = 'libra:ext:v2:libra.voice.director:global:voice-api-config';
        const readStore = k => { const v = host.storageMap.get(k); return typeof v === 'string' ? JSON.parse(v) : v; };
        // An older version kept the engine in storage, where it won over the settings page.
        host.storageMap.set(CFG_KEY, JSON.stringify({
            provider: 'fish_local', apiUrl: 'http://127.0.0.1:8081/v1/tts', apiKey: 'old-key-1234', model: 's1', format: 'wav', fishTagStyle: 'parens', autoReadOnNewTurn: false,
        }));
        const L = await bootCore(host);
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.mockChar.chats[0].message.push(
            { role: 'user', name: 'User', chatId: 'msg-user-2', data: '서두르자.' },
            { role: 'char', name: '에리스', chatId: 'msg-char-2', data: '에리스가 멈춰 섰다. "자정 전까지 열어야 해" 서지훈이 고개를 끄덕였다. "따라갈게"' }
        );
        host.install(VOICE);
        await waitFor(() => linkedIds(host).includes(ID), 6000, 'voice director linked');
        const sandbox = host.sandboxOf('libra_voice_director');
        const api = sandbox.LIBRA_VoiceDirectorAPI;

        // 1) The stored engine moves into the settings once; storage keeps only the key.
        const cfg = plain(await api.getVoiceApiConfig());
        assert.strictEqual(cfg.provider, 'fish_local');
        assert.strictEqual(cfg.apiUrl, 'http://127.0.0.1:8081/v1/tts');
        assert.strictEqual(cfg.model, 's1');
        assert.strictEqual(cfg.format, 'wav');
        assert.strictEqual(cfg.fishTagStyle, 'parens');
        assert.strictEqual(cfg.hasApiKey, true);
        await waitFor(() => kernelOf(host).getSettings(ID).provider === 'fish_local', 3000, 'engine saved as settings');
        assert.strictEqual(kernelOf(host).getSettings(ID).ttsEndpoint, 'http://127.0.0.1:8081/v1/tts');
        assert.strictEqual(kernelOf(host).getSettings(ID).ttsModel, 's1');
        const stored = readStore(CFG_KEY);
        assert.strictEqual(stored.engineInSettings, true);
        assert.strictEqual(stored.apiKey, 'old-key-1234');
        assert.ok(!('provider' in stored) && !('apiUrl' in stored) && !('model' in stored), 'storage no longer holds the engine');

        // 2) On LIBRA 4.2+, Voice Director integrates into LIBRA Dashboard as a widget (no standalone mini DOM / no own mainDom request).
        const doc = host.plugins.get('libra_voice_director').doc;
        const coreDoc = host.plugins.get(CORE_NAME).doc;
        await waitFor(() => L.BookDock.listWidgets().some(w => w.key === `${ID}:player`), 2000, 'voice dock widget registered');
        assert.strictEqual(doc.querySelector('[x-libra-voice-mini="root"]'), null, 'standalone mini player suppressed on widget core');
        assert.strictEqual(host.permissionRequests.some(r => r.by === 'libra_voice_director' && r.permission === 'mainDom'), false, 'no extra mainDom request needed for widget');
        await L.BookDock.openMenu();
        const menu = () => coreDoc.querySelector('[x-libra-book-dock="menu"]');
        const bar = () => coreDoc.querySelector('[x-libra-book-dock="root"]');
        const card = () => menu()?.querySelector(`[x-lbd-widget="${ID}:player"]`);
        const chip = () => bar()?.querySelector(`[x-lbd-chip="${ID}:player"]`);
        const ctrl = id => card()?.querySelector(`[x-lbd-control="${id}"]`);
        const statusText = () => card()?.querySelector('[x-lbd-part="card-status"]')?.textContent || '';
        await waitFor(() => Boolean(card() && ctrl('play') && ctrl('studio')), 2000, 'idle widget card renders inside LIBRA Dashboard');
        assert.strictEqual(chip(), null, 'no live chip on floating bar while idle');

        // 3) Browser audio is faked, so a line plays and updates both widget card & live bar chip.
        const audios = [];
        sandbox.Blob = class { constructor(parts, o) { this.parts = parts; this.type = o?.type; } };
        sandbox.URL = class extends URL { static createObjectURL() { return 'blob:libra-test'; } static revokeObjectURL() {} };
        sandbox.Audio = class {
            constructor(src) { this.src = src; this.paused = true; this.plays = 0; audios.push(this); }
            play() { this.paused = false; this.plays += 1; return Promise.resolve(); }
            pause() { this.paused = true; }
            end() { this.onended?.(); }
        };
        const current = () => audios[audios.length - 1];
        const state = () => plain(api.getPlaybackState());

        await ctrl('play').dispatch('click', {});
        await waitFor(() => state().active === true && statusText().endsWith(`1/${state().total}`), 3000, 'widget play starts playback and updates status');
        const st0 = state();
        const total = st0.total;
        assert.ok(total >= 3, `script lines: ${total}`);
        assert.ok(ctrl('pause') && ctrl('prev') && ctrl('next') && ctrl('stop'), 'playing widget shows pause, prev, next, stop');
        await waitFor(() => Boolean(chip() && chip().querySelector('[x-lbd-control="pause"]')), 2000, 'live chip appears on floating bar during playback');

        await ctrl('pause').dispatch('click', {});
        await waitFor(() => state().paused === true && Boolean(ctrl('resume')) && statusText().startsWith('일시정지'), 2000, 'widget pause switches to resume');
        assert.strictEqual(current().paused, true, 'audio paused');
        await ctrl('resume').dispatch('click', {});
        await waitFor(() => state().paused === false && current().plays === 2, 2000, 'widget resume continues the same line');

        await ctrl('next').dispatch('click', {});
        await waitFor(() => state().index === 2, 2000, 'next line');
        current().end();
        await waitFor(() => state().index === 3, 2000, 'the line after it starts when the audio ends');
        await ctrl('prev').dispatch('click', {});
        await waitFor(() => state().index === 2 && statusText().endsWith(`2/${total}`), 2000, 'previous line');
        const barProg = card().querySelector('[x-lbd-part="card-progress"]');
        assert.ok(String(barProg?.getAttribute('style')).includes(`width:${Math.round((2 / total) * 100)}%`), 'progress bar follows the line');
        await ctrl('stop').dispatch('click', {});
        await waitFor(() => state().active === false && Boolean(ctrl('play')) && !ctrl('pause') && !chip(), 2000, 'widget returns to idle and removes live chip after stop');

        // 4) Speakers: notes after a name are dropped, and a wrong name can be deleted and restored.
        assert.strictEqual(api.cleanSpeakerName('에리스, 견습 종지기'), '에리스');
        assert.strictEqual(api.cleanSpeakerName('서지훈(본명 미상)'), '서지훈');
        assert.strictEqual(api.cleanSpeakerName('고양이 (통화/언급: 에리스)'), '고양이');
        await api.setVoiceProfile('에리스, 견습 종지기', { voiceName: 'x' }, { scopeId: 'chat-main-01' });
        let cast = plain(await api.getCast({ scopeId: 'chat-main-01' }));
        assert.ok(cast.includes('에리스') && cast.includes('에리스, 견습 종지기'), JSON.stringify(cast));
        await api.removeSpeaker('에리스, 견습 종지기', { scopeId: 'chat-main-01' });
        assert.strictEqual(await api.removeSpeaker('Narrator', { scopeId: 'chat-main-01' }), null, 'the narrator stays');
        cast = plain(await api.getCast({ scopeId: 'chat-main-01' }));
        assert.ok(!cast.includes('에리스, 견습 종지기') && cast.includes('Narrator') && cast.includes('에리스'), JSON.stringify(cast));
        const vst = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.ok(!vst.voices['에리스, 견습 종지기'] && vst.hidden.includes('에리스, 견습 종지기'), 'voice dropped, name hidden');

        const ui = await kernelOf(host).openUiApp(ID, { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const overlay = doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const html = () => overlay.innerHTML;
        const tab = id => overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-tab]' ? { getAttribute: () => id, dataset: {} } : null) } });
        const fake = (attr, action, dataset = {}, extra = {}) => {
            const node = { dataset, getAttribute: k => (k === attr ? action : null), closest: () => null };
            return { type: 'button', value: '', ...extra, closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        assert.ok(!html().includes('data-ext-tab="api"') && !html().includes('보이스 API 설정'), 'no separate API tab');
        await tab('voices');
        assert.ok(html().includes('data-ext-action="vd-del-voice" data-speaker="에리스"') && !html().includes('data-ext-action="vd-del-voice" data-speaker="Narrator"'), 'every speaker but the narrator can be deleted');
        assert.ok(html().includes('지운 화자 1명') && html().includes('data-ext-action="vd-restore-voice"'), 'deleted speakers listed with restore');
        await overlay.dispatch('click', { target: fake('data-ext-action', 'vd-restore-voice', { speaker: '에리스, 견습 종지기' }) });
        assert.ok(!html().includes('지운 화자 1명') && !html().includes('data-ext-action="vd-restore-voice"'), 'restored');

        // 5) ⚙ 설정 holds the engine, presets, a masked key and the mini player / widget visibility.
        await overlay.dispatch('click', { target: fake('data-ext-action', 'vd-settings') });
        assert.ok(html().includes('data-ext-action="vd-apply-preset"') && html().includes('type="password"') && html().includes('data-key="miniPlayer"') && !html().includes('data-key="miniPlayerPos"') && html().includes('data-key="fishTagStyle"') && html().includes('data-ext-action="vd-test-api"'), 'engine, presets, key and widget visibility on one page (no standalone miniPlayerPos)');
        assert.ok(html().includes('저장됨 (••••1234)') && !html().includes('old-key-1234'), 'the key is only shown masked');
        await overlay.dispatch('change', { target: fake('data-ext-change', 'vd-set-key', {}, { type: 'password', value: 'new-key-5678' }) });
        assert.strictEqual(readStore(CFG_KEY).apiKey, 'new-key-5678');
        assert.ok(html().includes('저장됨 (••••5678)') && !html().includes('new-key-5678'), 'new key saved and masked');
        await overlay.dispatch('change', { target: fake('data-ext-change', 'vd-set', { key: 'miniPlayer' }, { type: 'select-one', value: 'off' }) });
        await waitFor(() => !card() && !L.BookDock.listWidgets().some(w => w.key === `${ID}:player`), 2000, 'widget removed when miniPlayer turned off');
        await overlay.dispatch('click', { target: fake('data-ext-action', 'vd-settings') });
        assert.ok(html().includes('data-ext-tab="script"'), 'back to the tabs');

        // 6) Web Speech also reads one line at a time, with each speaker's chosen browser voice.
        const spoken = [];
        sandbox.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
        sandbox.speechSynthesis = { speak: u => spoken.push(u), cancel() {}, pause() {}, resume() {}, getVoices: () => [{ name: 'Korean Female', voiceURI: 'ko-f' }] };
        await api.setVoiceApiConfig({ provider: 'webspeech' });
        await api.setVoiceProfile('에리스', { voiceName: 'Korean Female', rate: 1.2 }, { scopeId: 'chat-main-01' });
        const ws = plain(await api.readLatestTurn({ scopeId: 'chat-main-01', latest: true }));
        assert.strictEqual(ws.ok, true, JSON.stringify(ws));
        assert.strictEqual(spoken.length, 1, 'one line queued at a time');
        spoken[0].onend();
        await waitFor(() => spoken.length === 2, 2000, 'next line after the first ended');
        assert.strictEqual(spoken[1].voice?.name, 'Korean Female', "the speaker's voice is used");
        api.stopPlayback();
        host.unload('libra_voice_director');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('71. Input Writer: Book Dock popup writes a fitting turn from an empty note, expands a short one, and sends the edited text', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(WRITER);
        await waitFor(() => linkedIds(host).includes('libra.input.writer'), 6000, 'input writer linked');
        const api = host.sandboxOf('libra_input_writer').LIBRA_InputWriterAPI;
        const doc = host.plugins.get('libra_input_writer').doc;
        const prompts = [];
        host.llmReply = (sys, body) => {
            if (!sys.includes('LIBRA Input Writer')) return null;
            const msgs = body?.messages || [];
            const user = String(msgs[msgs.length - 1]?.content || '');
            prompts.push({ sys, user });
            const noteLine = (user.split('[Mode: expand]\n')[1] || user).trim();
            return user.includes('[Mode: auto]') ? '나는 촛불을 들어 종탑 문 틈을 비춰 보았다.' : `나는 숨을 고르고 ${noteLine}`;
        };

        // Book Dock opens the popup (no duplicate RisuAI chat menu button).
        const coreDoc = host.plugins.get(CORE_NAME).doc;
        await waitFor(() => (coreDoc.getElementById('libra-book-dock-root')?.children || []).some(c => c.getAttribute('data-dock-ext') === 'libra.input.writer'), 3000, 'Book Dock button');
        assert.ok(!host.buttons.some(b => b.plugin === 'libra_input_writer' && b.opts.location === 'chat'), 'no duplicate RisuAI chat button registered');
        const dockBtn = coreDoc.getElementById('libra-book-dock-root').children.find(c => c.getAttribute('data-dock-ext') === 'libra.input.writer');
        await dockBtn.dispatch('click', {});
        await waitFor(() => api.getQuickWriterState().open, 2000, 'popup open');
        const popup = () => doc.getElementById('libra-input-writer-popup');
        assert.ok(popup() && popup().innerHTML.includes('장면에 맞게 쓰기') && popup().innerHTML.includes('AI가 새로 씁니다'), 'empty note: the button offers a fitting draft');
        assert.strictEqual(host.containers.get('libra_input_writer'), 'fullscreen');

        const target = (attr, value, extra = {}) => ({ ...extra, closest: sel => (sel === `[${attr}]` ? { getAttribute: () => value } : null) });
        const click = act => popup().dispatch('click', { target: target('data-iw-pop', act) });
        const state = () => plain(api.getQuickWriterState());

        // Empty note → a turn that follows the end of the latest reply.
        await click('gen');
        await waitFor(() => state().phase === 'draft', 2000, 'draft ready');
        assert.strictEqual(state().mode, 'auto');
        assert.ok(state().text.includes('종탑 문 틈'), state().text);
        assert.ok(prompts[0].sys.includes('left the note empty') && prompts[0].user.includes('[Mode: auto]') && prompts[0].user.includes('[Recent Turns]') && prompts[0].user.includes('자정 전까지 종탑 문을 열어야 해'), 'the empty-note draft reads the latest reply');
        assert.ok(popup().innerHTML.includes('메모 없이 지금 장면에 맞춰 썼습니다'), 'says it wrote from the scene');

        // A short note → expanded, keeping what was written.
        await click('back');
        assert.strictEqual(state().phase, 'note');
        await popup().dispatch('input', { target: target('data-iw-pop-field', 'text', { value: '문을 민다' }) });
        assert.strictEqual(state().note, '문을 민다');
        await click('gen');
        await waitFor(() => state().phase === 'draft' && state().mode === 'expand', 2000, 'expanded');
        assert.ok(prompts[1].sys.includes('Expand the user') && prompts[1].user.includes('[Mode: expand]\n문을 민다'), JSON.stringify(prompts[1].user));
        assert.ok(state().text.includes('문을 민다'), state().text);

        // Edit, then send: the popup closes and the edited text goes to the chat (and stays in history).
        await popup().dispatch('input', { target: target('data-iw-pop-field', 'text', { value: '나는 문을 힘껏 민다.' }) });
        await click('send');
        await waitFor(() => host.sentChats.length === 1, 2000, 'sent');
        assert.strictEqual(host.sentChats[0].text, '나는 문을 힘껏 민다.');
        assert.strictEqual(host.sentChats[0].by, 'libra_input_writer');
        assert.ok(!popup() && state().open === false, 'popup closed after sending');
        const hist = plain(await api.getHistory({ scopeId: 'chat-main-01' }));
        assert.strictEqual(hist[hist.length - 1].draft, '나는 문을 힘껏 민다.', 'edited text kept in history');
        assert.strictEqual(state().note, '', 'a fresh note next time');

        // Permission refused: the popup comes back with the text and says why.
        host.permissions.sendChat = false;
        await api.openQuickWriter();
        await popup().dispatch('input', { target: target('data-iw-pop-field', 'text', { value: '고개를 든다' }) });
        await click('gen');
        await waitFor(() => state().phase === 'draft', 2000, 'draft ready again');
        await click('send');
        await waitFor(() => state().open && state().error.includes('허용하지 않았습니다'), 2000, 'reopened with the reason');
        assert.strictEqual(host.sentChats.length, 1, 'nothing sent without permission');
        assert.ok(state().text.includes('고개를 든다'), 'the draft is still there');

        // No AI answer for an empty note: a clear message instead of an empty draft.
        await L.Config.update({ llm: { key: '' } });
        await click('back');
        await popup().dispatch('input', { target: target('data-iw-pop-field', 'text', { value: '' }) });
        await click('gen');
        await waitFor(() => state().error.includes('AI가 초안을 쓰지 못했습니다'), 2000, 'error shown');
        assert.strictEqual(state().phase, 'note');

        // Esc closes the popup.
        await doc.dispatchKey('Escape');
        assert.strictEqual(state().open, false);
        assert.strictEqual(host.containers.get('libra_input_writer'), null);
        host.llmReply = null;
        host.unload('libra_input_writer');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('73. OOC: conversations are kept, a checked one is sent with the next replies, and pins are named OOC 고정 지침', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(OOC);
        await waitFor(() => linkedIds(host).includes('libra.ooc.assistant'), 6000, 'ooc assistant linked');
        const api = host.sandboxOf('libra_ooc_assistant').LIBRA_OocAssistantAPI;
        const scope = { scopeId: 'chat-main-01' };
        const answers = {
            '다음 장면은 차분하게 가자': '좋아요. 다음 장면은 서두르지 않고 차분한 톤으로 이어 갑니다.',
            '종탑 열쇠는 누가 갖고 있지?': '지금은 에리스가 품에 넣어 두었습니다.',
            '서지훈 말투는 존댓말 유지': '네. 서지훈은 끝까지 존댓말을 씁니다.',
        };
        host.llmReply = (sys, body) => {
            if (!sys.includes('LIBRA OOC Assistant')) return null;
            const msgs = body?.messages || [];
            const rawU = String(msgs[msgs.length - 1]?.content || '');
            const q = (rawU.split('[Question]\n')[1] || rawU).trim();
            return answers[q] || '확인했습니다.';
        };
        const e1 = plain(await api.ask('다음 장면은 차분하게 가자', scope));
        const e2 = plain(await api.ask('종탑 열쇠는 누가 갖고 있지?', scope));
        await api.ask('서지훈 말투는 존댓말 유지', scope);
        assert.strictEqual(e1.answer, answers['다음 장면은 차분하게 가자']);

        // Unchecked conversations are not sent.
        const before = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '에리스에게 말을 건다.' }], 'model');
        assert.ok(!before.some(m => String(m.content).includes('[OOC Side-Chat Agreements]')), 'nothing checked yet');

        const ui = await kernelOf(host).openUiApp('libra.ooc.assistant', scope);
        assert.strictEqual(ui.ok, true);
        const overlay = host.plugins.get('libra_ooc_assistant').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay.innerHTML.includes(`data-ext-change="ooc-inject-entry" data-id="${e1.id}"`) && overlay.innerHTML.includes('다음 응답에 반영'), 'a checkbox per conversation');
        assert.ok(overlay.innerHTML.includes('📌 OOC 고정 지침') && overlay.innerHTML.includes('OOC 고정 지침으로 저장') && !overlay.innerHTML.includes('감독 지침'), 'renamed to OOC 고정 지침');
        const check = async (id, checked) => {
            const node = { dataset: { id }, getAttribute: k => (k === 'data-ext-change' ? 'ooc-inject-entry' : null), closest: () => null };
            await overlay.dispatch('change', { target: { type: 'checkbox', checked, closest: sel => (sel === '[data-ext-change]' ? node : null) } });
        };
        await check(e1.id, true);
        let st = plain(await api.getState(scope));
        assert.strictEqual(st.thread.find(e => e.id === e1.id).inject, true, 'checked');
        assert.ok(overlay.innerHTML.includes('체크한 대화 <b>1건</b>') && overlay.innerHTML.includes(`data-id="${e1.id}" checked`), 'shows what is sent');

        // The checked exchange goes into the real prompt, the others don't; pins still go in on their own.
        await api.addPin('에리스는 열쇠 출처를 아직 밝히지 않는다', scope);
        const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '에리스에게 말을 건다.' }], 'model');
        const all = out.map(m => String(m.content)).join('\n');
        assert.ok(all.includes('[OOC Side-Chat Agreements]') && all.includes('Q: 다음 장면은 차분하게 가자') && all.includes('차분한 톤으로 이어 갑니다'), 'checked conversation injected');
        assert.ok(!all.includes('품에 넣어 두었습니다') && !all.includes('끝까지 존댓말'), 'unchecked ones are not');
        assert.ok(all.includes('[OOC Director Notes]') && all.includes('열쇠 출처를 아직 밝히지 않는다'), 'OOC 고정 지침 still injected');
        const preview = await api.buildInjection(scope);
        assert.ok(preview.includes('[OOC Director Notes]') && preview.includes('[OOC Side-Chat Agreements]'), 'preview shows both');

        // Not sent while the user is in OOC mode.
        const oocOut = await host.runBeforeRequest([{ role: 'system', content: 'S\n[LIBRARIAN_OOC_MODE:ACTIVE]' }, { role: 'user', content: '잠깐 상의하자' }], 'model');
        assert.ok(!oocOut.some(m => String(m.content).includes('[OOC Side-Chat Agreements]')), 'silenced in OOC mode');

        // Kept: trimming and 대화 비우기 leave checked conversations alone.
        await kernelOf(host).updateSettings('libra.ooc.assistant', { maxThreadEntries: 5 });
        for (let i = 0; i < 5; i += 1) await api.ask(`추가 질문 ${i}`, scope);
        st = plain(await api.getState(scope));
        assert.strictEqual(st.thread.length, 5);
        assert.ok(st.thread.some(e => e.id === e1.id), 'the checked conversation survives trimming');
        assert.ok(!st.thread.some(e => e.id === e2.id), 'old unchecked ones go first');
        assert.strictEqual(st.thread[st.thread.length - 1].question, '추가 질문 4', 'the newest is kept');
        st = plain(await api.clearThread(scope));
        assert.deepStrictEqual(st.thread.map(e => e.id), [e1.id], '대화 비우기 keeps checked conversations');

        // Unchecking stops it.
        await kernelOf(host).openUiApp('libra.ooc.assistant', scope);
        const overlay2 = host.plugins.get('libra_ooc_assistant').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay2.innerHTML.includes('data-ext-action="ooc-del-entry"'), 'a conversation can be deleted on its own');
        assert.ok(
            overlay2.innerHTML.includes('oa-shell') && overlay2.innerHTML.includes('oa-toolbar') && overlay2.innerHTML.includes('oa-dock') && overlay2.innerHTML.includes('oa-card')
            && overlay2.innerHTML.includes('data-ext-change="ooc-persona"') && overlay2.innerHTML.includes('data-ext-action="ooc-filter"'),
            'RisuStand-inspired drawer layout, tone selector, and filter chips rendered'
        );

        // Manual memo save, inline edit, bold formatting (**text** -> <strong>text</strong>), and bulk toggle (전체 ON / OFF)
        const manualMemo = plain(await api.saveThreadEntry({
            title: '핵심 톤 메모',
            answer: '**절대** 서두르지 않는다',
            inject: false,
            mode: 'manual'
        }, scope));
        await api.saveThreadEntry({
            id: manualMemo.id,
            title: '핵심 톤 메모(수정)',
            answer: '**절대** 서두르지 않는다 · 수정본',
            inject: false
        }, scope);
        await api.setAllThreadInject(true, scope);
        st = plain(await api.getState(scope));
        assert.ok(st.thread.every(e => e.inject === true), 'setAllThreadInject(true) activates all entries');
        await api.setAllThreadInject(false, scope);
        await api.setThreadInject(e1.id, true, scope);
        await kernelOf(host).openUiApp('libra.ooc.assistant', scope);
        const overlay3 = host.plugins.get('libra_ooc_assistant').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay3.innerHTML.includes('핵심 톤 메모(수정)') && overlay3.innerHTML.includes('<strong>절대</strong>'), 'manual memo edit and **bold** markup rendered');
        await api.removeThreadEntry(manualMemo.id, scope);
        await kernelOf(host).openUiApp('libra.ooc.assistant', scope);
        const overlay4 = host.plugins.get('libra_ooc_assistant').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');

        const node = { dataset: { id: e1.id }, getAttribute: k => (k === 'data-ext-change' ? 'ooc-inject-entry' : null), closest: () => null };
        await overlay4.dispatch('change', { target: { type: 'checkbox', checked: false, closest: sel => (sel === '[data-ext-change]' ? node : null) } });
        const after = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '에리스에게 말을 건다.' }], 'model');
        assert.ok(!after.some(m => String(m.content).includes('[OOC Side-Chat Agreements]')), 'unchecked: no longer sent');
        st = plain(await api.removeThreadEntry(e1.id, scope));
        assert.strictEqual(st.thread.length, 0);

        host.llmReply = null;
        host.unload('libra_ooc_assistant');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('54. Entity Core real-time intimacy dynamics: climax directive, post-climax reset, sensitization floor, auto-decay & libido homeostasis', async () => {
        const host = configuredHost();
        host.mockChar.lorebook = [
            { comment: '세령 설정', key: '세령', content: '성별: 여성. 평상시 냉정하지만 친밀해지면 민감하게 반응한다.' },
            { comment: '리나 설정', key: '리나', content: '성별: 여성. 조용한 동료.' }
        ];
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-54';

        const step = (turnIdx, cleanU, cleanA, cast = ['세령'], packetExtra = {}) => api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: `ec54-t${turnIdx}`, turnIdx, cleanU, cleanA,
                packet: { s: cleanA.slice(0, 60), loc: '1302호 침실', time: 'Day 1', cast, axes: { E: [] }, ...packetExtra }
            }
        });

        // 0) Both 세령 and 리나 appear casually first so 리나 can be tested for off-screen decay later
        await step(1, '세령, 리나와 거실에서 이야기했다.', '세령과 리나는 차분하게 고개를 끄덕였다.', ['세령', '리나']);
        await step(2, '리나와 짧게 인사하고 헤어졌다.', '리나는 먼저 방으로 돌아갔고, 세령과 키스를 나누며 깊게 밀착했다.', ['리나', '세령']);
        let st = plain(await api.getState(S));
        const igTease = st.reader.gauges.intimacy['세령'];
        assert.ok(igTease.excitement > 0 && igTease.lubrication > 0, `teasing raises excitement & lubrication without decaying: ${JSON.stringify(igTease)}`);
        assert.ok(igTease.libido > igTease.baseLibido, `teasing raises libido (${igTease.libido} > ${igTease.baseLibido})`);

        // Check real-time userText projection without mutating stored state
        const preProjExc = igTease.excitement;
        const preProjLib = igTease.libido;
        await step(3, '세령을 침대에 눕히고 손으로 애무하며 삽입했다.', '세령은 뜨겁게 숨을 내쉬며 몸을 맡겼다.');
        await step(4, '세령을 더 거칠고 깊숙이 안쪽을 찔렀다.', '세령은 숨을 몰아쉬며 허리를 비틀었다.');
        await step(5, '멈추지 않고 클리토리스를 자극하며 피스톤을 이어갔다.', '세령은 눈을 질끈 감고 시트를 움켜쥐었다.');
        st = plain(await api.getState(S));
        let igPeak = st.reader.gauges.intimacy['세령'];
        assert.ok(igPeak.excitement >= 70 && igPeak.lubrication >= 60, `intimate buildup rises smoothly: ${JSON.stringify(igPeak)}`);
        assert.ok(igPeak.climax >= 95 && igPeak.climaxPending === true, `climax hits peak & queues climaxPending: ${JSON.stringify(igPeak)}`);

        const peakPrompt = plain(await api.previewPrompt(S, '계속 깊숙이 밀어붙인다.'));
        assert.ok(peakPrompt.live.includes('Intimacy [CLIMAX PEAK]'), 'prompt injects real-time CLIMAX PEAK directive when climax >= 95');
        // Brink suppression in incoming userText pauses climaxPending without mutating persisted state
        const brinkPrompt = plain(await api.previewPrompt(S, '아슬아슬 직전에 잠깐 멈췄다.'));
        assert.ok(!brinkPrompt.live.includes('Intimacy [CLIMAX PEAK]'), 'incoming brink userText suppresses climax directive in prompt preview');
        assert.strictEqual(plain(await api.getState(S)).reader.gauges.intimacy['세령'].climaxPending, true, 'previewPrompt must not mutate stored state');

        // 1st Climax resolves on turn -> resets/drops to climaxFloor (18), afterglow excitement, high lubrication, libido dip
        await step(6, '마지막까지 깊게 밀어붙이자 세령의 허리가 크게 튕겼다.', '세령은 짧은 신음과 함께 온몸이 경련하며 절정에 달했다.');
        st = plain(await api.getState(S));
        const igC1 = st.reader.gauges.intimacy['세령'];
        assert.strictEqual(igC1.climaxTriggered, true, '1st climax triggers');
        assert.strictEqual(igC1.climaxCount, 1);
        assert.strictEqual(igC1.sessionClimaxCount, 1);
        assert.strictEqual(igC1.climaxPending, false, 'climaxPending clears after climax');
        assert.strictEqual(igC1.climaxFloor, 18, '1st climax raises climaxFloor to 18');
        assert.strictEqual(igC1.excitementFloor, 12, '1st climax raises excitementFloor to 12');
        assert.strictEqual(igC1.climax, 18, 'climax drops to sensitized floor 18');
        assert.ok(igC1.excitement < 100 && igC1.excitement >= 12, `excitement dips into afterglow (${igC1.excitement})`);
        assert.ok(igC1.lubrication >= 65, `lubrication remains high at climax (${igC1.lubrication})`);
        assert.ok(igC1.libido < igPeak.libido, `libido relieves after climax (${igC1.libido} < ${igPeak.libido})`);

        const afterglowPrompt = plain(await api.previewPrompt(S, '세령을 품에 안아 다독인다.'));
        assert.ok(afterglowPrompt.live.includes('Intimacy [AFTERGLOW · SENSITIZED]'), 'prompt injects AFTERGLOW & SENSITIZED note after climax');

        // 2nd & 3rd climaxes -> floor climbs progressively (18 -> 32 -> 44) and sensitivity speeds buildup
        await step(7, '여운이 가시기도 전에 세령의 민감해진 몸을 거칠게 다시 찔렀다.', '세령은 곧바로 두 번째 오호고에와 함께 절정으로 무너졌다.');
        st = plain(await api.getState(S));
        const igC2 = st.reader.gauges.intimacy['세령'];
        assert.strictEqual(igC2.climaxCount, 2);
        assert.strictEqual(igC2.climaxFloor, 32, '2nd climax raises climaxFloor to 32');
        assert.strictEqual(igC2.excitementFloor, 24, '2nd climax raises excitementFloor to 24');
        assert.strictEqual(igC2.climax, 32);

        await step(8, '멈추지 않고 다시 깊숙이 몰아붙였다.', '세령은 격렬한 자극에 정신을 잃을 듯 가버렸다.');
        st = plain(await api.getState(S));
        const igC3 = st.reader.gauges.intimacy['세령'];
        assert.strictEqual(igC3.climaxCount, 3);
        assert.strictEqual(igC3.climaxFloor, 44, '3rd climax raises climaxFloor to 44');
        assert.strictEqual(igC3.excitementFloor, 36, '3rd climax raises excitementFloor to 36');
        assert.strictEqual(igC3.climax, 44);

        // Real-time projection checks on userText for sensitized character
        const projIntimate = plain(await api.previewPrompt(S, '다시 격렬하게 깊숙이 안쪽을 찔렀다.'));
        assert.ok(projIntimate.live.includes('Intimacy Live:') || projIntimate.live.includes('Intimacy [CLIMAX PEAK]'), 'live prompt tracks real-time intimacy status');
        assert.strictEqual(preProjExc < igPeak.excitement && preProjLib > 0, true);

        // Off-screen decay: while 세령 was active in turns 3..8, 리나 was absent and stayed calm/decayed
        assert.ok(st.reader.gauges.intimacy['리나'].lastUpdatedTurn === 8 && st.reader.gauges.intimacy['리나'].calmStreak >= 6, 'off-screen character updates every turn and increments calmStreak');

        // Calm + explicit cool-down turns automatically decay excitement, lubrication, climax, libido & clear position
        const peakLibBeforeCool = igC3.libido;
        await step(9, '이제 그만 정리하고 씻으러 갔다.', '세령은 옷을 입고 차분히 숨을 고르며 침대에서 내려왔다.');
        st = plain(await api.getState(S));
        const igCool1 = st.reader.gauges.intimacy['세령'];
        assert.ok(igCool1.excitement < igC3.excitement, `cooldown drops excitement (${igCool1.excitement} < ${igC3.excitement})`);
        assert.ok(igCool1.lubrication < igC3.lubrication, `cooldown drops lubrication (${igCool1.lubrication} < ${igC3.lubrication})`);
        assert.ok(igCool1.climax < igC3.climax, `cooldown drops climax below post-climax floor (${igCool1.climax} < ${igC3.climax})`);
        assert.ok(igCool1.sessionClimaxCount < 3, `cooldown reduces session sensitization count (${igCool1.sessionClimaxCount})`);
        assert.ok(Math.abs(igCool1.libido - igCool1.baseLibido) < Math.abs(peakLibBeforeCool - igCool1.baseLibido), `libido moves toward baseLibido during rest (${peakLibBeforeCool} -> ${igCool1.libido}, base=${igCool1.baseLibido})`);

        // Also verify elevated libido cools down automatically toward baseLibido over calm turns
        await api.setGauge(S, 'intimacy', '세령', { libido: 55 });
        for (let t = 10; t <= 16; t += 1) {
            await step(t, '거실에서 평범하게 서류를 정리하며 대화를 나누었다.', '세령은 차를 마시며 일정을 확인했다.');
        }
        st = plain(await api.getState(S));
        const igRested = st.reader.gauges.intimacy['세령'];
        assert.strictEqual(igRested.excitement, 0, `excitement decays back to 0 after rest turns, got ${igRested.excitement}`);
        assert.strictEqual(igRested.climax, 0, `climax decays back to 0 after rest turns, got ${igRested.climax}`);
        assert.strictEqual(igRested.lubrication, 0, `lubrication decays back to 0 after rest turns, got ${igRested.lubrication}`);
        assert.strictEqual(igRested.position, '', 'position clears when arousal returns to 0');
        assert.strictEqual(igRested.libido, igRested.baseLibido, `libido settles back toward baseLibido (${igRested.libido} vs ${igRested.baseLibido})`);

        // Manual slider to climax=100 queues climaxPending & CLIMAX PEAK prompt, then resolves cleanly next turn
        await api.setGauge(S, 'intimacy', '세령', { excitement: 90, climax: 100 });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.intimacy['세령'].climaxPending, true, 'manual climax=100 arms climaxPending');
        const manualPeakPrompt = plain(await api.previewPrompt(S, '계속 이어간다.'));
        assert.ok(manualPeakPrompt.live.includes('Intimacy [CLIMAX PEAK]'), 'manual climax=100 emits CLIMAX PEAK prompt');
        await step(17, '세령을 안고 깊게 허리를 움직였다.', '세령이 떨리는 숨을 내뱉었다.');
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.intimacy['세령'].climaxTriggered, true, 'armed climaxPending resolves on next intimate turn');
        assert.strictEqual(st.reader.gauges.intimacy['세령'].climaxPending, false, 'climaxPending disarms after resolution');
        assert.ok(st.reader.gauges.intimacy['세령'].climax < 100 && st.reader.gauges.intimacy['세령'].climax === st.reader.gauges.intimacy['세령'].climaxFloor, 'climax drops to floor after resolution');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('55. Non-character entity filtering (Core + Entity Core): aspect/abstract rejection, swapped/bare E-key attribution, source binding & polluted DB cleanup', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-55';

        // 1) Ingest turns containing realistic bad summarizer E-keys + swapped Aspect.Name + off-screen real name vs hallucination
        const badE = [
            { key: '감정', text: '세령은 화나 서두름 없이 숨을 골랐다' },
            { key: '태도', text: '차분하고 신중함' },
            { key: '계획', text: '내일 아침 이동 준비' },
            { key: '관계', text: '세령과 푸딩은 서로를 경계한다' },
            { key: '신체', text: '가벼운 피로' },
            { key: '결정', text: '거실에 남기로 함' },
            { key: '요구', text: '대화 요청' },
            { key: '인식', text: '위험을 인지' },
            { key: '행동', text: '창문을 닫음' },
            { key: '감정.푸딩', text: '안도함' },
            { key: '요약라벨.상태', text: '원문에 없는 메타 라벨' },
            { key: '미확인단독', text: '단독 키는 새 인물을 만들지 못함' },
            { key: '유혜연.언급', text: '세령이 유혜연 이야기를 꺼냈다' }
        ];
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'ec55-t1', turnIdx: 1,
                cleanU: '푸딩은 세령에게 조용히 말을 걸었다.',
                cleanA: '세령은 숨을 고르며 유혜연의 이름을 꺼냈다.',
                packet: {
                    s: '거실 대화 및 유혜연 언급',
                    loc: '1302호 거실',
                    time: 'Day 1',
                    cast: ['세령', '푸딩'],
                    axes: { E: badE }
                }
            }
        });

        let st = plain(await api.getState(S));
        const ghosts = ['감정', '태도', '계획', '관계', '신체', '결정', '요구', '인식', '행동', '요약라벨', '미확인단독'];
        for (const g of ghosts) {
            assert.strictEqual(Boolean(st.entities[g]), false, `ghost non-character "${g}" must not be registered`);
        }
        assert.ok(st.entities['세령'], 'cast 세령 registered');
        assert.ok(st.entities['푸딩'], 'cast 푸딩 registered');
        assert.strictEqual(st.entities['세령']?.attributes?.['감정']?.value, '세령은 화나 서두름 없이 숨을 골랐다', 'bare "감정" key attributed to unique subject 세령 in value');
        assert.strictEqual(st.entities['푸딩']?.attributes?.['감정']?.value, '안도함', 'swapped "감정.푸딩" repaired to 푸딩.감정');
        assert.ok(st.entities['유혜연'] && st.entities['유혜연'].mentions === 0, 'source-bound off-screen character 유혜연 admitted with 0 mentions');

        // 2) Core continuityState & inline prompt spec protection
        const guide = L.DbMemoryEngine.buildInlinePacketGuide();
        assert.ok(guide.includes('ExactCharacterName.Aspect') && guide.includes('NEVER put bare aspect/category labels'), 'packet spec explicitly warns against bare aspect headers');
        const store = await L.DbMemoryEngine.loadChatStore('chat-core-55', 'core-55');
        store.recordsById.set('c55-r1', {
            id: 'c55-r1', origin: 'live', turnIdx: 1, rolePair: true,
            cleanU: '푸딩은 세령과 대화했다.',
            cleanA: '세령은 유혜연 이야기를 꺼냈다.',
            packet: {
                source: 'llm', s: '대화', loc: '거실', time: '', cal: '',
                cast: ['세령', '푸딩', '태도'],
                resolved: [],
                axes: { E: badE, W: [], N: [], P: [] }
            }
        });
        store.manifest.activeChain.push('c55-r1');
        const coreState = plain(L.DbMemoryEngine.reduceContinuityState(store, { force: true, scopeId: 'core-55' }));
        const coreCharNames = coreState.characters.map(c => c.name);
        for (const g of ghosts) {
            assert.ok(!coreCharNames.includes(g), `core continuityState must exclude "${g}", got ${JSON.stringify(coreCharNames)}`);
        }
        assert.strictEqual(coreState.characters.find(c => c.name === '푸딩')?.state?.['감정'], '안도함', 'core continuityState repairs swapped 감정.푸딩');

        // 3) Auto-cleanup of already-polluted saved DB (while preserving manual entries)
        const storageKey = [...host.storageMap.keys()].find(k => k.includes('libra.entity.core') && k.includes(S) && /:state$/.test(k));
        assert.ok(storageKey, 'entity core state storage key exists');
        const savedRaw = host.storageMap.get(storageKey);
        const savedObj = typeof savedRaw === 'string' ? JSON.parse(savedRaw) : plain(savedRaw);
        const ghostEntry = (name) => ({ key: name, name, mentions: 0, firstSeen: 1, lastSeen: 1, attributes: { 상태: { value: '오염', turnIdx: 1 } }, branches: {}, voice: {}, history: [], locks: [], goals: [] });
        savedObj.entities['감정'] = ghostEntry('감정');
        savedObj.entities['태도'] = ghostEntry('태도');
        savedObj.entities['계획'] = ghostEntry('계획');
        savedObj.entities['감정수동'] = { ...ghostEntry('감정수동'), manual: true };
        savedObj.reader.gauges.intimacy['태도'] = { name: '태도', gender: '', libido: 25, baseLibido: 25, excitement: 0, lubrication: 0, climax: 0, ejaculation: 0 };
        savedObj.reader.gauges.relsim.pairs['@persona::태도'] = { from: '@persona', to: '태도', stage: 'stranger', affinity: 45, trust: 45, tension: 20 };
        host.storageMap.set(storageKey, typeof savedRaw === 'string' ? JSON.stringify(savedObj) : savedObj);

        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S });
        st = plain(await api.getState(S));
        assert.strictEqual(Boolean(st.entities['감정']), false, 'legacy polluted 감정 auto-pruned on load');
        assert.strictEqual(Boolean(st.entities['태도']), false, 'legacy polluted 태도 auto-pruned on load');
        assert.strictEqual(Boolean(st.entities['계획']), false, 'legacy polluted 계획 auto-pruned on load');
        assert.strictEqual(Boolean(st.reader.gauges.intimacy['태도']), false, 'pruned ghost gauge cleaned up');
        assert.strictEqual(Boolean(st.reader.gauges.relsim.pairs['@persona::태도']), false, 'pruned ghost relsim pair cleaned up');
        assert.ok(st.entities['세령'] && st.entities['푸딩'] && st.entities['유혜연'], 'valid characters survive cleanup');
        assert.ok(st.entities['감정수동'] && st.entities['감정수동'].manual === true, 'manually added entry is protected from auto-cleanup');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('56. Entity Core fixes: NPC→Persona relation direction, host persona card gender inference, persona/NPC voice separation & status/JSON quote filtering', async () => {
        const host = configuredHost();
        host.dbState.personas = [
            { id: 'p-pudding', name: '푸딩', personaPrompt: '이름: 푸딩. 24세 남성. 남자 주인공으로 냉정하고 무뚝뚝하며 반말을 쓴다.' }
        ];
        host.dbState.selectedPersona = 0;
        host.mockChar.lorebook = [
            { comment: '세령 설정', key: '세령', alwaysActive: true, content: '성별: 여성. 1302호의 여주인공으로 존댓말을 쓴다.' }
        ];
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-fixes-56';

        // Turn with coercion, active status JSON / HTML attributes, and mixed dialogue
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '"야, 잠깐 거기 서 있어." 나는 세령을 몰아붙였다.',
                cleanA: [
                    '<statusdata>{"location":"1302호 거실 바닥","pose":"벽에 기대 무릎 위에 손을 얹고 기다림","outfit":"lingerie"}</statusdata>',
                    '<span data-outfit="lingerie"></span>',
                    '푸딩의 어깨를 밀며 세령이 말했다. "저 지금, 당신이랑...... 옷, 몸이 붙어 있는 상태예요. 숨도 제대로 못 쉬고."',
                    '세령은 원치 않는 접촉에 치를 떨며 질색했다.'
                ].join('\n'),
                packet: {
                    s: '강압적 접촉과 대치', loc: '1302호 거실 바닥', time: 'Day 1', cast: ['세령', '푸딩'],
                    axes: {
                        E: [
                            { key: '세령.기분', text: '원치 않는 상황에서 혐오와 증오, 두려움을 느낌' },
                            { key: '푸딩.행동', text: '세령을 짓누르며 굴복시키려 함' },
                            { key: '세령 -> 푸딩', text: '강압에 의한 극심한 증오와 거부' }
                        ]
                    }
                }
            }
        });

        let st = plain(await api.getState(S));

        // (a) Relationship direction: NPC → Persona (세령 → 푸딩) holds negative relsim; 푸딩 → 세령 stays 0
        const relNpcToPersona = plain(await api.getRelation(S, '세령', '@persona'));
        const relSeryungToPudding = plain(await api.getRelation(S, '세령', '푸딩'));
        const relPuddingToSeryung = plain(await api.getRelation(S, '푸딩', '세령'));
        assert.ok(relNpcToPersona.score < 0 && relNpcToPersona.source === 'relsim', `expected negative relsim score for 세령 → @persona, got ${JSON.stringify(relNpcToPersona)}`);
        assert.ok(relSeryungToPudding.score < 0, `expected negative score for 세령 → 푸딩, got ${JSON.stringify(relSeryungToPudding)}`);
        assert.strictEqual(relPuddingToSeryung.score, 0, `푸딩 → 세령 must remain neutral 0 unless explicitly set, got ${JSON.stringify(relPuddingToSeryung)}`);

        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, entity: '세령', tab: 'relations' });
        const overlay = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay, 'entity core overlay rendered');
        const relHtml = overlay.innerHTML;
        assert.ok(relHtml.includes('세령 → 푸딩') && relHtml.includes('관계 단계 · 세령 → 푸딩'), `UI relation stage & direction must point 세령 → 푸딩, got snippet: ${relHtml.slice(0, 400)}`);

        // (b) User persona gender inferred as male from db.personas[0].personaPrompt, immune to alwaysActive female lorebook
        assert.strictEqual(st.entities['푸딩']?.gender, 'male', `푸딩 must be male from persona card, got ${st.entities['푸딩']?.gender}`);
        assert.strictEqual(st.reader.gauges.body['푸딩']?.cycle ?? null, null, 'male persona has no menstrual cycle gauge');
        assert.strictEqual(st.reader.gauges.intimacy['푸딩']?.lubrication ?? 0, 0, 'male persona never gets female lubrication');
        assert.strictEqual(st.reader.gauges.intimacy['푸딩']?.impulsePlan ?? null, null, 'persona never receives NPC impulsePlan');

        await api.setGauge(S, 'intimacy', '푸딩', { gender: 'male', libido: 84 });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.intimacy['푸딩']?.impulsePlan ?? null, null, 'manual libido edit on persona still keeps impulsePlan null');

        // (c) Speaker attribution: 푸딩 gets casual cleanU quote only; 세령 gets polite cleanA quote
        const puddingSamples = (st.entities['푸딩']?.voice?.samples || []).map(s => s.text || s);
        const seryungSamples = (st.entities['세령']?.voice?.samples || []).map(s => s.text || s);
        assert.ok(puddingSamples.some(t => t.includes('야, 잠깐 거기 서 있어')), `푸딩 should receive cleanU dialogue, got ${JSON.stringify(puddingSamples)}`);
        assert.ok(!puddingSamples.some(t => t.includes('옷, 몸이 붙어 있는 상태예요')), `푸딩 must NOT receive 세령's cleanA dialogue, got ${JSON.stringify(puddingSamples)}`);
        assert.ok(seryungSamples.some(t => t.includes('옷, 몸이 붙어 있는 상태예요')), `세령 should receive cleanA dialogue despite 푸딩 mention before quote, got ${JSON.stringify(seryungSamples)}`);

        // (d) Status / JSON / HTML attribute strings must NOT be parsed as dialogue quotes
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't2', turnIdx: 2,
                cleanU: '고개를 끄덕였다.',
                cleanA: '<statusdata>{"location":"1302호 거실 바닥","pose":"벽에 기대 무릎 위에 손을 얹고 기다림","outfit":"lingerie"}</statusdata><div data-outfit="lingerie">세령이 나직하게 말했다. "괜찮아요."</div>',
                packet: { s: '상태창 JSON 포함 응답', loc: '1302호 거실 바닥', time: 'Day 1', cast: ['세령', '푸딩'], axes: { E: [{ key: '세령.기분', text: '차분함' }] } }
            }
        });
        st = plain(await api.getState(S));
        const allSamples = [
            ...(st.entities['푸딩']?.voice?.samples || []).map(s => s.text || s),
            ...(st.entities['세령']?.voice?.samples || []).map(s => s.text || s)
        ];
        assert.ok(allSamples.some(t => t.includes('괜찮아요')), `valid dialogue after statusdata survives: ${JSON.stringify(allSamples)}`);
        for (const junk of ['1302호 거실 바닥', '벽에 기대 무릎 위에 손을 얹고 기다림', 'lingerie']) {
            assert.ok(!allSamples.some(t => String(t).includes(junk)), `non-dialogue junk "${junk}" leaked into dialogue quotes: ${JSON.stringify(allSamples)}`);
        }

        // (e) Legacy polluted voice.samples auto-pruned on load (chat-branched)
        const storageKey = [...host.storageMap.keys()].find(k => k.includes('libra.entity.core') && k.includes(S) && /:state$/.test(k));
        assert.ok(storageKey, 'entity core state storage key exists');
        const savedRaw = host.storageMap.get(storageKey);
        const savedObj = typeof savedRaw === 'string' ? JSON.parse(savedRaw) : plain(savedRaw);
        savedObj.entities['세령'].voice = savedObj.entities['세령'].voice || { samples: [] };
        savedObj.entities['세령'].voice.samples = [
            ...(savedObj.entities['세령'].voice.samples || []),
            { text: '1302호 거실 바닥', turnIdx: 1, style: 'unknown' },
            { text: '벽에 기대 무릎 위에 손을 얹고 기다림', turnIdx: 1, style: 'unknown' },
            { text: 'lingerie', turnIdx: 1, style: 'unknown' }
        ];
        host.storageMap.set(storageKey, typeof savedRaw === 'string' ? JSON.stringify(savedObj) : savedObj);

        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S });
        st = plain(await api.getState(S));
        const prunedSeryung = (st.entities['세령']?.voice?.samples || []).map(s => s.text || s);
        for (const junk of ['1302호 거실 바닥', '벽에 기대 무릎 위에 손을 얹고 기다림', 'lingerie']) {
            assert.ok(!prunedSeryung.includes(junk), `legacy polluted voice sample "${junk}" must be pruned on load, got ${JSON.stringify(prunedSeryung)}`);
        }
        assert.ok(prunedSeryung.some(t => t.includes('옷, 몸이 붙어 있는 상태예요')), 'valid dialogue sample survives pruning');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('57. Default status/HUD tag exclusion: <sr-status> void & truncated tags stripped across Core, Entity Core dialogue endings & sibling extensions', async () => {
        const host = configuredHost();
        const voidStatus1 = '<sr-status time="2026-11-08 12:13" user_place="1302호 거실 바닥" mode="inside" pose="waiting" outfit="lingerie">';
        const voidStatus2 = '<sr-status time="2026-11-08 12:40" user_place="침실" mode="outside" pose="standing" outfit="shirt">';
        const truncatedStatus = '<sr-status time="2026-11-08 12:13" user_place="1302호 거실 바닥';
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'st-u-1', data: '세령을 바라보며 고개를 끄덕였다.' },
            {
                role: 'char', chatId: 'st-a-1',
                data: `만둔 게 아니라, 버티는 쪽을 몸이 먼저 포기한 것이었다.\n${voidStatus1}\n<status>HP: 100</status>\n<rp-status>scene=1</rp-status>\n세령이 말했다. "잠깐만요. 숨 좀 고를게요."`
            },
            { role: 'user', chatId: 'st-u-2', data: '대답을 기다렸다.' },
            {
                role: 'char', chatId: 'st-a-2',
                data: `정적이 흘렀다.\n${truncatedStatus}`
            }
        ];
        const L = await bootCore(host);

        // 1) Default SourceFilter includes status/HUD tags
        const defTags = L.SourceFilter.getTags();
        const defRules = L.SourceFilter.defaultRules();
        for (const t of ['sr-status', 'status', 'statusbar', 'status-window', 'hud', 'infobar']) {
            assert.ok(defTags.includes(t), `default sourceIgnoreTags includes ${t}`);
            assert.ok(defRules.ignoredTags.includes(t), `defaultRules.ignoredTags includes ${t}`);
        }

        // 2) Core Memory strips void <sr-status ...>, paired <status>/<rp-status>, and truncated trailing <sr-status ...
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        const initSync = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(initSync.summarizedL0, 2);
        const v1 = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        const r1 = v1.records.find(r => r.turnIdx === 1);
        const r2 = v1.records.find(r => r.turnIdx === 2);
        assert.ok(r1.cleanA.includes('버티는 쪽을 몸이 먼저 포기한 것이었다.'), 'story prose preserved in r1');
        assert.ok(!r1.cleanA.includes('sr-status') && !r1.cleanA.includes('1302호 거실 바닥') && !r1.cleanA.includes('HP: 100') && !r1.cleanA.includes('rp-status'), `status tags stripped in r1: ${r1.cleanA}`);
        assert.ok(r2.cleanA.includes('정적이 흘렀다.') && !r2.cleanA.includes('sr-status') && !r2.cleanA.includes('user_place='), `truncated <sr-status stripped in r2: ${r2.cleanA}`);

        // Mutating ONLY <sr-status ...> attributes must trigger 0 re-analysis
        host.mockChar.chats[0].message[1].data = `만둔 게 아니라, 버티는 쪽을 몸이 먼저 포기한 것이었다.\n${voidStatus2}\n<status>HP: 20</status>\n<rp-status>scene=2</rp-status>\n세령이 말했다. "잠깐만요. 숨 좀 고를게요."`;
        const afterHudEdit = await L.Memory.syncNow({ episodeIntervalTurns: 2, excludeRecentTurns: 0 });
        assert.strictEqual(afterHudEdit.summarizedL0, 0, 'mutating void/paired status tags only triggers zero re-analysis');

        // 3) Entity Core never turns <sr-status ...> or mid-tag truncation into '~de' / '~ng' / '~e=' endings or samples
        host.install(ENTITY);
        host.install(GUARD);
        host.install(VOICE);
        await waitFor(() => linkedIds(host).includes('libra.entity.core') && linkedIds(host).includes('libra.output.guard') && linkedIds(host).includes('libra.voice.director'), 6000, 'all plugins linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-status-tag-57';
        const noisyBody = [
            '만둔 게 아니라, 버티는 쪽을 몸이 먼저 포기한 것이었다.',
            voidStatus1,
            '<sr-status time="2026-11-08 12:14" user_place="1302호 거실 바닥" mode="inside" pose="waiting" outfit="lingerie">',
            '<sr-status time="2026-11-08 12:15" user_place="1302호 거실 바닥" mode="inside" pose="waiting" outfit="lingerie">',
            '세령이 떨리는 목소리로 말했다. "괜찮아요, 아직 버틸 수 있어요."',
            '<sr-status time="2026-11-08 12:13" user_place="1302호 거실 바닥'
        ].join(' ');
        await ecApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '세령을 보았다.',
                cleanA: noisyBody,
                packet: { s: '상태창 태그 혼합 응답', loc: '1302호 거실 바닥', time: '2026-11-08 12:13', cast: ['세령'], axes: { E: [{ key: '세령.기분', text: '긴장함' }] } }
            }
        });
        let st = plain(await ecApi.getState(S));
        const dialogueStr = JSON.stringify(st.reader.readings.dialogue || []);
        for (const bad of ['~de', '~ng', '~e=', 'user_place', '1302호 거실 바닥', 'lingerie']) {
            assert.ok(!dialogueStr.includes(bad), `dialogue readings must not contain "${bad}": ${dialogueStr}`);
        }
        const seryungSamples = (st.entities['세령']?.voice?.samples || []).map(s => s.text || s);
        assert.ok(seryungSamples.some(t => t.includes('아직 버틸 수 있어요')), `valid Korean dialogue survives: ${JSON.stringify(seryungSamples)}`);
        assert.ok(!seryungSamples.some(t => t.includes('user_place') || t.includes('lingerie') || t.includes('1302호 거실 바닥')), 'status attrs excluded from voice samples');

        // Auto-prune previously polluted '~de', '~ng', '~e=' reading on load
        const storageKey = [...host.storageMap.keys()].find(k => k.includes('libra.entity.core') && k.includes(S) && /:state$/.test(k));
        assert.ok(storageKey, 'entity core storage key exists');
        const savedRaw = host.storageMap.get(storageKey);
        const savedObj = typeof savedRaw === 'string' ? JSON.parse(savedRaw) : plain(savedRaw);
        savedObj.reader.readings.dialogue = [
            { speaker: '화자', title: '대사 어미 반복 감지', body: "'~de' (3회), '~ng' (3회), '~e=' (3회) — 어미 변화 권장" },
            { speaker: '화자', title: '화술 스캔 정상', body: '대사 1줄 점검 완료 (반복 어미 특이사항 없음)' }
        ];
        host.storageMap.set(storageKey, typeof savedRaw === 'string' ? JSON.stringify(savedObj) : savedObj);
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S });
        st = plain(await ecApi.getState(S));
        assert.ok(!JSON.stringify(st.reader.readings.dialogue || []).includes('~e='), 'polluted ~e= dialogue reading auto-pruned on load');
        assert.ok(st.reader.readings.dialogue.some(r => r.title === '화술 스캔 정상'), 'clean dialogue reading preserved');

        // 4) Sibling extensions exclude <sr-status ...> & <rp-status>
        const guardApi = host.sandboxOf('libra_output_guard').LIBRA_OutputGuardAPI;
        const voiceApi = host.sandboxOf('libra_voice_director').LIBRA_VoiceDirectorAPI;
        const guardOut = guardApi.normalizeKoreanEntityParticles(`세령이 웃었다.${voidStatus1}<rp-status>세령가</rp-status><sr-status user_place="세령가`, ['세령']);
        assert.ok(guardOut.includes('<rp-status>세령가</rp-status>') && guardOut.includes('<sr-status user_place="세령가'), `OutputGuard protects status tags: ${guardOut}`);
        const segs = plain(voiceApi.segmentTurnText(`세령이 말했다. "괜찮아." ${voidStatus1}<rp-status>내부정보</rp-status>`));
        const segText = segs.map(s => s.text).join(' ');
        assert.ok(segText.includes('괜찮아') && !segText.includes('1302호') && !segText.includes('내부정보'), `VoiceDirector strips status tags: ${segText}`);
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('58. Gradia Tier 1 in Entity Core: Knowledge Boundary, NPC Disposition clamp & Body-Part Intimacy Attribution', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-58', name: '푸딩', personaPrompt: '이름: 푸딩. 남성 주인공.' }];
        host.dbState.selectedPersona = 0;
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-tier1-58';

        await api.setCards({
            npcDispositions: [{ name: '유진', level: 'hostile', note: '결코 흔들리지 않는다' }],
            intimacyCards: [
                { name: '하연', gender: 'female', sensitiveZones: '유두, 외음부', boundaries: '무피임 거부' },
                { name: '소연', gender: 'female' }
            ]
        }, S);

        // 1) Knowledge Boundary: 소연 is absent behind closed door during T1 secret stair event
        await api.addEntity(S, { name: '소연', mood: '차분함' });
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '하연과 복도 계단참에서 만났다.',
                cleanA: '소연은 문이 닫힌 방 안에 있었고, 하연은 복도 계단에서 기다렸다는 비밀을 털어놓았다.',
                packet: { s: '복도 계단 비밀 대화', loc: '복도 계단', cast: ['하연'], axes: { E: [{ key: '하연.기분', text: '긴장함' }] } }
            }
        });
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't2', turnIdx: 2,
                cleanU: '소연에게 다가가 인사한다.',
                cleanA: '소연은 고개를 갸웃하며 나를 바라보았다.',
                packet: { s: '거실 대면', loc: '거실', cast: ['소연'], axes: { E: [{ key: '소연.기분', text: '의아함' }] } }
            }
        });
        let st = plain(await api.getState(S));
        assert.ok(st.reader.readings.knowledge.some(k => k.person === '소연' && k.body.includes('복도 계단 비밀 대화')), `Knowledge Boundary flags unseen secret for 소연: ${JSON.stringify(st.reader.readings.knowledge)}`);
        let pv = plain(await api.previewPrompt(S, '소연과 대화한다'));
        assert.ok(pv.live.includes('Knowledge Boundary [UNKNOWN]') && pv.readingsLive.includes('[지식경계]'), 'Knowledge Boundary prompt line injected');

        // Explicit user grant clears unseen knowledge barrier
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't3', turnIdx: 3,
                cleanU: '어제 복도 계단 비밀 대화 사실을 소연은 이미 알고 있었다.',
                cleanA: '소연이 고개를 끄덕였다.',
                packet: { s: '사전 인지 확인', loc: '거실', cast: ['소연'], axes: { E: [{ key: '소연.기분', text: '담담함' }] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.knowledge.byEntity['소연']?.absentFrom?.length || 0, 0, 'user-authored knowledge grant clears unseen event');

        // 2) NPC Disposition hostile clamp <= 5% & [FIXED] prompt guide
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't4', turnIdx: 4,
                cleanU: '유진에게 다정하게 미소 지으며 좋아한다고 고백한다.',
                cleanA: '유진은 차가운 눈으로 나를 노려보았다.',
                packet: { s: '유진에게 고백 시도', loc: '거실', cast: ['유진'], axes: { E: [{ key: '유진.태도', text: '차분함' }] } }
            }
        });
        st = plain(await api.getState(S));
        const yujinPair = st.reader.gauges.relsim.pairs['@persona::유진'];
        assert.ok(yujinPair?.lastOutcome?.percent <= 5 && yujinPair.disposition === 'hostile', `hostile disposition must clamp percent <= 5, got ${JSON.stringify(yujinPair?.lastOutcome)}`);
        pv = plain(await api.previewPrompt(S, '유진에게 말을 건다'));
        assert.ok(pv.cardsArchive.includes('NPC Disposition (유진): 적대 [고정]') && pv.live.includes('Disposition [FIXED]: 적대'), 'hostile disposition fixed guide reaches prompt');

        // 3) Body-Part Attribution: 소연 touches 하연's breasts/vulva -> only 하연 accrues excitement; 하연 grabs his penis -> no credit to 하연; contraception reaction fires
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't5', turnIdx: 5,
                cleanU: '소연이 뒤에서 하연의 가슴과 외음부를 애무했다.',
                cleanA: '하연이 숨을 삼키며 몸을 떨었다.',
                packet: { s: '애무 장면', loc: '침실', cast: ['소연', '하연'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        const hayeonBefore = st.reader.gauges.intimacy['하연']?.excitement || 0;
        const soyeonAfter = st.reader.gauges.intimacy['소연']?.excitement || 0;
        assert.ok(hayeonBefore > 0, `하연 receives breast/vulva stimulation, got ${hayeonBefore}`);
        assert.strictEqual(soyeonAfter, 0, `소연 (actor only) must NOT gain stimulation for 하연's body part, got ${soyeonAfter}`);

        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't6', turnIdx: 6,
                cleanU: '하연은 그의 남성기를 감쌌다.',
                cleanA: '잠시 정적이 흘렀다.',
                packet: { s: '남성기 접촉', loc: '침실', cast: ['하연'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        assert.ok(!(st.reader.gauges.intimacy['하연']?.stimulatedParts || []).some(p => p.includes('남성기')), 'female 하연 does not absorb male penis zone');

        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't7', turnIdx: 7,
                cleanU: '피임 없이 정상위로 삽입하고 안에 쌌다.',
                cleanA: '하연의 눈이 크게 뜨였다.',
                packet: { s: '무피임 삽입', loc: '침실', cast: ['하연'], axes: { E: [{ key: '하연.기분', text: '긴장함' }] } }
            }
        });
        st = plain(await api.getState(S));
        assert.ok(st.reader.gauges.intimacy['하연']?.contraceptionReaction && st.reader.readings.intimacy.some(r => r.title.includes('피임 반응')), 'contraception reaction engine emits lore-grounded reaction');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('59. Gradia Tier 2 in Entity Core: Sleep continuity/wake-chance/isolation/coupling, Off-Scene Roster & Wardrobe/Continuity guards', async () => {
        const host = configuredHost();
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-tier2-59';

        // 1) Sleep onset -> carried -> wake attempt computes wakeChance -> isolated alcohol -> arousal coupling -> completed wake
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '세라가 있는 방으로 들어갔다.',
                cleanA: '세라는 코트를 벗어 의자에 걸고 침대에 누워 깊이 잠들었다.',
                packet: { s: '세라 수면 시작', loc: '침실', cast: ['세라'], axes: { E: [{ key: '세라.상태', text: '수면 중' }] } }
            }
        });
        let st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.sleep['세라']?.asleep, true, '세라 fell asleep');
        assert.ok(st.entities['세라']?.wardrobe?.removed?.includes('코트'), `coat tracked as removed: ${JSON.stringify(st.entities['세라']?.wardrobe)}`);

        // Wake attempt (keeps asleep, computes wakeChance)
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't2', turnIdx: 2,
                cleanU: '세라를 깨우려고 어깨를 흔든다.',
                cleanA: '세라는 미간만 찌푸렸다.',
                packet: { s: '기상 시도', loc: '침실', cast: ['세라'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        const slAttempt = st.reader.gauges.sleep['세라'];
        assert.strictEqual(slAttempt.asleep, true, 'wake attempt keeps asleep true');
        assert.ok(slAttempt.wakeChance >= 8 && slAttempt.wakeChance <= 92, `wake chance computed: ${slAttempt.wakeChance}`);

        // Off-scene alcohol by 민수 at 골목 창고 must NOT boost 세라's sleepAid, and 세라 remains carried asleep
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't3', turnIdx: 3,
                cleanU: '거실을 내다보았다.',
                cleanA: '거실에서는 민수가 소주를 마시고 있다.',
                packet: { s: '민수 음주', loc: '골목 창고', cast: ['민수'], axes: { E: [{ key: '민수.행동', text: '혼자 소주를 마심' }] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.sleep['세라']?.asleep, true, 'sleeping 세라 carried across turn absent from scene');
        assert.strictEqual(st.reader.gauges.sleep['세라']?.carried, true, '세라 sleep marked carried');
        assert.strictEqual(st.reader.gauges.sleep['세라']?.sleepAid || '', '', 'another person alcohol must NOT pollute 세라 sleepAid');

        // 2) Off-Scene Roster & Zero Bilocation + Wardrobe & Continuity Guardrails in prompt
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't4', turnIdx: 4,
                cleanU: '침실에서 세라의 곁에 앉았다.',
                cleanA: '세라의 숨소리가 고르게 이어졌다.',
                packet: { s: '침실 대기', loc: '침실', cast: ['세라'], axes: { E: [] } }
            }
        });
        const roster = plain(await api.getOffsceneRoster(S));
        assert.ok(roster.some(r => r.name === '민수' && r.place === '골목 창고'), `민수 retained in off-scene roster at 골목 창고: ${JSON.stringify(roster)}`);
        assert.ok(!roster.some(r => r.name === '세라'), 'on-stage 세라 excluded from off-scene roster');
        const pv = plain(await api.previewPrompt(S, '세라를 바라본다'));
        assert.ok(pv.live.includes('[OFF-SCENE WHEREABOUTS | Zero Bilocation]') && pv.live.includes('민수 @ 골목 창고'), 'prompt carries zero-bilocation whereabouts');
        assert.ok(pv.live.includes('Wardrobe [OFF]: 코트') && pv.live.includes('[Continuity Hard Conditions]'), 'prompt carries removed coat & continuity guard');

        // Arousal coupling during sleep & completed wake
        await api.setGauge(S, 'intimacy', '세라', { gender: 'female', excitement: 60 });
        const depthBeforeCoupling = plain(await api.getState(S)).reader.gauges.sleep['세라'].depth;
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't5', turnIdx: 5,
                cleanU: '잠든 세라의 목덜미에 입을 맞춘다.',
                cleanA: '세라의 호흡이 빨라졌다.',
                packet: { s: '수면 중 접촉', loc: '침실', cast: ['세라'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.sleep['세라']?.autonomicArousal, true, 'autonomic arousal flag set on sleeping NPC with excitement >= 15');
        assert.ok(st.reader.gauges.sleep['세라']?.depth <= depthBeforeCoupling + 20, 'arousal tempers sleep depth');

        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't6', turnIdx: 6,
                cleanU: '세라를 부른다.',
                cleanA: '세라는 눈을 뜨고 자리에서 일어났다.',
                packet: { s: '기상', loc: '침실', cast: ['세라'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.sleep['세라']?.asleep, false, 'completed waking ends sleep state');
        assert.strictEqual(st.reader.gauges.sleep['세라']?.depth, 0);
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('60. Gradia Tier 3 in Entity Core: Kinship guard, RelSim profile/anniversary/proposals, Echo-loop dialogue & Pregnancy awareness timeline', async () => {
        const host = configuredHost();
        host.mockChar.lorebook = [
            { comment: '은하 설정', key: '은하', content: '성별: 여성. 주인공의 친동생이며 남매 관계다.' }
        ];
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-tier3-60';

        await api.setCards({
            bondCards: [{ from: '@persona', to: '지수', stage: 'settled', tone: 'warm', tones: '애증, 집착', limits: '폭력 금지' }],
            relsimProfiles: [{ name: '지수', loveStyle: 'mania', disclosure: 'secret', datingSince: 'Day 1', likedDates: '집', sulkStyle: '말수가 줄고 눈을 피한다' }]
        }, S);

        // 1) Kinship guard: 혈연(친동생) blocks romantic escalation beyond tension
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '은하에게 좋아한다고 고백했다.',
                cleanA: '은하는 놀란 눈으로 나를 바라보며 웃었다.',
                packet: { s: '고백 장면', loc: '거실', cast: ['은하'], axes: { E: [{ key: '은하.기분', text: '따뜻하고 다정함' }] } }
            }
        });
        let st = plain(await api.getState(S));
        const eunhaPair = st.reader.gauges.relsim.pairs['@persona::은하'];
        assert.strictEqual(eunhaPair?.kinshipLocked, true, 'sibling lore sets kinshipLocked');
        assert.notStrictEqual(eunhaPair?.stage, 'expressed', 'kinship guard blocks progression to expressed');
        assert.notStrictEqual(eunhaPair?.stage, 'settled', 'kinship guard blocks progression to settled');

        // 2) RelSim Profile (secret + Day 100 missed anniversary -> grievance) & Dialogue Echo-Loop & Pregnancy record
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't2', turnIdx: 2,
                cleanU: '"오늘 진짜 가는 거야?" 나는 지수와 카페에 앉았다.',
                cleanA: '지수가 고개를 끄덕였다. "응, 오늘 진짜 가는 거야." 지수는 임신 8주 판정을 받았다고 털어놓았다.',
                packet: { s: '카페 만남', loc: '카페', time: 'Day 100', cast: ['지수'], axes: { E: [{ key: '지수.기분', text: '조심스러움' }] } }
            }
        });
        st = plain(await api.getState(S));
        const jisuPair = st.reader.gauges.relsim.pairs['@persona::지수'];
        assert.ok(jisuPair?.anniversary?.label === '100일', `100일 anniversary tracked: ${JSON.stringify(jisuPair?.anniversary)}`);
        assert.ok(jisuPair?.grievance >= 1, `missed anniversary bumps grievance: ${jisuPair?.grievance}`);
        assert.ok(st.reader.readings.dialogue.some(d => d.title === '메아리 문답 감지'), `echo-loop dialogue detected: ${JSON.stringify(st.reader.readings.dialogue)}`);
        const jisuBody = st.reader.gauges.body['지수'];
        assert.strictEqual(jisuBody?.pregnancy?.status, 'pregnant', 'pregnancy confirmed from explicit statement');
        assert.strictEqual(jisuBody?.pregnancy?.aware, true, 'confirmed pregnancy sets aware=true');
        assert.ok(jisuBody?.pregnancy?.lmpWeeks >= 8, `LMP weeks >= 8, got ${jisuBody?.pregnancy?.lmpWeeks}`);

        // Inject early unconfirmed/seeded pregnancy (unaware) and check prompt prohibition against premature awareness
        await api.addEntity(S, { name: '수빈', gender: 'female' });
        const storageKey = [...host.storageMap.keys()].find(k => k.includes('libra.entity.core') && k.includes(S) && /:state$/.test(k));
        const savedRaw = host.storageMap.get(storageKey);
        const savedObj = typeof savedRaw === 'string' ? JSON.parse(savedRaw) : plain(savedRaw);
        savedObj.reader.gauges.body['수빈'] = {
            name: '수빈', gender: 'female', illnesses: [], injuries: [], symptoms: [],
            period: { active: false, day: 0, startedTurn: 0 }, cycle: null, contraception: '', recovered: [],
            pregnancy: { status: 'pregnant', conceivedDay: 93, conceivedTurn: 1, aware: false, elapsedDays: 7, lmpWeeks: 3, source: 'seeded' },
            lastUpdatedTurn: 2
        };
        host.storageMap.set(storageKey, typeof savedRaw === 'string' ? JSON.stringify(savedObj) : savedObj);
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S });
        const pv = plain(await api.previewPrompt(S, '지수, 수빈과 대화한다'));
        assert.ok(pv.live.includes('초기 미자각') && pv.live.includes('조기 자각 금지'), 'early unaware pregnancy emits anti-premature-awareness rule');
        assert.ok(pv.live.includes('결=애증+집착') && pv.live.includes('금지선=폭력 금지'), 'compound bond tones & limits emitted to prompt');

        // 3) Strong relationship signal auto-registers bondCard for 도윤 immediately (no manual proposal confirmation needed), without (예:) labels
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't3', turnIdx: 3,
                cleanU: '도윤에게 사과했다.',
                cleanA: '도윤이 짧게 고개를 끄덕였다.',
                packet: { s: '도윤과 화해', loc: '복도', cast: ['도윤'], axes: { E: [{ key: '도윤 -> 푸딩 (trust)', text: '신뢰하고 마음을 염' }] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual((st.reader.gauges.proposals || []).find(p => p.to === '도윤'), undefined, 'proposal queue cleared on auto-registration');
        const cardsAfter = plain(await api.getCards(S));
        const doyunBondIdx = cardsAfter.bondCards.findIndex(b => b.to === '도윤');
        assert.ok(doyunBondIdx >= 0 && cardsAfter.bondCards[doyunBondIdx].auto === true, `bondCard auto-registered for 도윤: ${JSON.stringify(cardsAfter.bondCards)}`);
        const pvCard = plain(await api.previewPrompt(S, '도윤에게 다가간다'));
        assert.ok(pvCard.cardsArchive.includes('Bond Card (@persona -> 도윤)'), 'auto-registered bondCard included in [Entity Core Cards]');

        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S });
        const ecDoc = host.plugins.get('libra_entity_core').doc;
        const ecOverlay = ecDoc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(ecOverlay, 'Entity Core UI opened');
        const clickEc = (action, dataset = {}) => {
            const node = { dataset, getAttribute: k => (k === 'data-ext-action' ? action : null), closest: () => null };
            return ecOverlay.dispatch('click', { target: { type: 'button', closest: sel => (sel === '[data-ext-action]' ? node : null) } });
        };
        await clickEc('ec-select', { key: '도윤' });
        await clickEc('ec-section', { section: 'cards' });
        assert.ok(ecOverlay.innerHTML.includes('복합 결') && !ecOverlay.innerHTML.includes('(예:'), 'card field labels omit (예:)');
        assert.ok(ecOverlay.innerHTML.includes('<span class="ec-chip">자동</span>'), 'auto-registered badge shown on card');

        // Deleting an auto-registered card suppresses re-registration on subsequent turns
        await clickEc('ec-card-delete', { cat: 'bondCards', idx: String(doyunBondIdx) });
        assert.ok(!plain(await api.getCards(S)).bondCards.some(b => b.to === '도윤'), 'deleted bondCard removed');
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't4', turnIdx: 4,
                cleanU: '도윤과 다시 이야기했다.',
                cleanA: '도윤이 고개를 끄덕였다.',
                packet: { s: '도윤과 대화', loc: '복도', cast: ['도윤'], axes: { E: [{ key: '도윤 -> 푸딩 (trust)', text: '신뢰함' }] } }
            }
        });
        assert.ok(!plain(await api.getCards(S)).bondCards.some(b => b.to === '도윤'), 'deleted bondCard stays suppressed on subsequent turn');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('74. Dock Legacy Migration, strictRootDom Dashboard & Core-Dock-Only Policy (No Standalone Mini-Bars)', async () => {
        // Part A: pre-dock free-floating { pos: { x: 40, y: 360 } } migrates to edge 'left' cleanly under strictRootDom
        const hostA = configuredHost();
        hostA.strictRootDom = true;
        hostA.storageMap.set('libra:core:book-dock:v1', JSON.stringify({
            enabled: true, pos: { x: 40, y: 360 }, minimized: false, pinnedKeys: [],
        }));
        const L = await bootCore(hostA);
        const coreDoc = hostA.plugins.get(CORE_NAME).doc;
        await waitFor(() => Boolean(coreDoc.querySelector('[x-libra-book-dock="root"]')), 3000, 'migrated dock bar mounted');
        assert.strictEqual(L.BookDock.getState().edge, 'left');
        assert.strictEqual(L.BookDock.getState().orientation, 'v');
        const barEl = coreDoc.querySelector('[x-libra-book-dock="root"]');
        assert.strictEqual(barEl.getAttribute('x-lbd-edge'), 'left');
        await L.BookDock.openMenu();
        const menuEl = coreDoc.querySelector('[x-libra-book-dock="menu"]');
        assert.ok(menuEl && menuEl.getAttribute('x-lbd-edge') === 'left' && String(menuEl.getAttribute('style')).includes('left:58px;'), 'left dashboard opens rightward under strictRootDom');
        await coreDoc.dispatchKey('Escape');
        await waitFor(() => !coreDoc.querySelector('[x-libra-book-dock="menu"]'), 2000, 'Escape closes strictRootDom dashboard');
        hostA.unload(CORE_NAME);
        assert.strictEqual(hostA.errors.length, 0, JSON.stringify(hostA.errors.slice(0, 3)));

        // Part B: linked to an older LIBRA core without `dockWidgets` feature -> Voice Director & Theme Studio never mount standalone floating bars
        const hostB = createRisuHost();
        hostB.strictRootDom = true;
        const oldCoreStub = `//@name libra_world_manager
//@display-name Old Core Stub
//@api 3.0
//@version 4.0.9
//@allowed-ipc libra_voice_director libra_theme_studio
(() => {
  'use strict';
  risuai.addPluginChannelListener('libra-link', (msg, meta) => {
    if (!msg || msg.t !== 'req') return;
    const sender = meta?.sender || msg.from;
    const respond = (ok, r) => risuai.postPluginChannelMessage(sender, 'libra-link', {
      p: 'libra-link', v: 1, t: 'res', id: msg.id, from: 'libra_world_manager', ok, r,
    });
    if (msg.m === 'register') return respond(true, { ok: true, coreVersion: '4.0.9', protocol: 1, enabled: true, scopeId: 'chat-main-01', settings: {} });
    if (msg.m === 'memory.getScope') return respond(true, { scopeId: 'chat-main-01', rawScopeId: 'chat-main-01', chatKey: 'chat-main-01', characterName: '에리스' });
    if (msg.m === 'settings.setMany') return respond(true, msg.a?.[0] || {});
    if (msg.m === 'storage.getItem') return respond(true, null);
    if (msg.m === 'storage.setItem') return respond(true, true);
    return respond(true, {});
  });
})();`;
        hostB.load(oldCoreStub, { quiet: true });
        hostB.install(VOICE);
        hostB.install(THEME);

        const voiceDoc = hostB.plugins.get('libra_voice_director').doc;
        const themeDoc = hostB.plugins.get('libra_theme_studio').doc;
        await waitFor(() => Boolean(hostB.settings.find(s => s.plugin === 'libra_voice_director')) && Boolean(hostB.settings.find(s => s.plugin === 'libra_theme_studio')), 3000, 'plugins booted');
        await tick(120);
        assert.strictEqual(voiceDoc.querySelector('[x-libra-voice-mini="root"]'), null, 'Voice Director never mounts standalone mini bar');
        assert.strictEqual(themeDoc.querySelector('[x-libra-theme-topbar="root"]'), null, 'Theme Studio never mounts standalone top bar');
        assert.strictEqual(hostB.permissionRequests.some(r => r.by === 'libra_voice_director' && r.permission === 'mainDom'), false, 'Voice Director never requests mainDom');

        // Standalone bar options are removed from Voice Director & Theme Studio settings UIs
        const voiceSetting = hostB.settings.find(s => s.plugin === 'libra_voice_director');
        assert.ok(voiceSetting, 'Voice Director launcher registered');
        voiceSetting.cb();
        await waitFor(() => Boolean(voiceDoc.body.children.find(n => n.className === 'libra-ext-app-overlay')), 2000, 'Voice Director overlay opened');
        const vOverlay = voiceDoc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const fake = (attr, action, dataset = {}, extra = {}) => {
            const node = { dataset, getAttribute: k => (k === attr ? action : null), closest: () => null };
            return { type: 'button', value: '', ...extra, closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        await vOverlay.dispatch('click', { target: fake('data-ext-action', 'vd-settings') });
        assert.ok(vOverlay.innerHTML.includes('data-key="miniPlayer"') && !vOverlay.innerHTML.includes('data-key="miniPlayerPos"'), 'Voice Director shows LIBRA dock widget setting without standalone miniPlayerPos');

        const themeSetting = hostB.settings.find(s => s.plugin === 'libra_theme_studio');
        assert.ok(themeSetting, 'Theme Studio launcher registered');
        themeSetting.cb();
        await waitFor(() => Boolean(themeDoc.body.children.find(n => n.className === 'libra-ext-app-overlay')), 2000, 'Theme Studio overlay opened');
        const tOverlay = themeDoc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        await tOverlay.dispatch('click', { target: fake('data-ext-tab', 'ux') });
        assert.ok(!tOverlay.innerHTML.includes('ts-reset-pos') && !tOverlay.innerHTML.includes('layout.autoMinimizeSec'), 'Theme Studio UX tab has no standalone topbar controls');

        hostB.unload('libra_voice_director');
        hostB.unload('libra_theme_studio');
        await waitFor(() => !voiceDoc.querySelector('[x-libra-voice-mini="root"]') && !themeDoc.querySelector('[x-libra-theme-topbar="root"]'), 2000, 'no standalone bars remain on unload');
        assert.strictEqual(hostB.errors.length, 0, JSON.stringify(hostB.errors.slice(0, 3)));
    });

    await test('75. Theme Studio v1.2.0: 3-stage stealth (blur/hide + <style> url scanner), asset fit & 2-page EPUB Book Spread Viewer', async () => {
        const host = configuredHost();
        host.strictRootDom = true;
        // Pre-seed legacy config with mode:'soft' to test migration -> 'hide'
        host.storageMap.set('libra_theme_studio_v1', JSON.stringify({ stealth: { mode: 'soft', hideSidebarAvatars: true } }));
        host.dbState.username = '푸딩';
        host.mockChar.additionalAssets = [
            ['smile', 'assets/smile.png', 'png'],
            ['bg_room', 'assets/bg_room.webp', 'webp'],
        ];
        host.mockChar.customscript = [
            { type: 'editdisplay', in: '<cg:([^>]+)>', out: '<div class="cg-box" style="background-image:url({{raw::$1}})"></div>', ableFlag: true, flag: 'g' },
        ];
        host.mockAssets.set('assets/smile.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]));
        host.mockAssets.set('assets/bg_room.webp', new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]));
        host.mockInlays.set('inlay-1', {
            data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        });
        host.mockChar.chats[0].message.push(
            { role: 'user', name: 'User', chatId: 'book-u-1', data: '{{user}}는 종탑 문을 열어 보자.' },
            { role: 'char', name: '에리스', chatId: 'book-a-1', data: '에리스가 {{user}}에게 고개를 끄덕였다. "지금이야."\n\n![scene](https://cdn.example/scene.png)\n{{img::smile}}\n<cg:bg_room>\n{{inlay::inlay-1}}\n<sr-status time="2026-12-07" loc="종탑">hidden-status</sr-status>' }
        );
        const containerEvents = [];
        host.onShowContainer = (pluginName, mode) => { containerEvents.push({ pluginName, mode, readerMounted: Boolean(host.plugins.get(pluginName)?.doc?.getElementById?.('libra-theme-book-reader')) }); };
        const L = await bootCore(host);
        host.install(THEME);
        await waitFor(() => linkedIds(host).includes('libra.theme.studio'), 6000, 'theme studio linked');

        const api = host.sandboxOf('libra_theme_studio').LIBRA_ThemeStudioAPI;
        const themeDoc = host.plugins.get('libra_theme_studio').doc;
        const coreDoc = host.plugins.get(CORE_NAME).doc;
        const styleTag = k => themeDoc.querySelector(`style[x-libra-theme-style="${k}"]`);
        await waitFor(() => Boolean(styleTag('theme-layout-stealth')) && L.BookDock.listWidgets().some(w => w.key === 'libra.theme.studio:theme-bar'), 3000, 'stealth style and dashboard widget mounted');

        // 1) Legacy 'soft' migrated -> 'hide', and comprehensive selectors exclude LIBRA own UI
        assert.strictEqual(api.getConfig().stealth.mode, 'hide');
        const hideCss = styleTag('theme-layout-stealth').textContent;
        for (const token of ['[style*="url("]', 'svg:has(image)', '.image-container', '.x-risu-am-illustration-projection', '.default-chat-screen ~ div', '.rs-sidebar img', ':not([x-libra-book-dock])']) {
            assert.ok(hideCss.includes(token), `hide CSS includes ${token}`);
        }

        // 2) Dynamic <style> scanner catches bot stylesheet url(...) images while ignoring @font-face / woff2
        const parsedSels = plain(api.extractAssetSelectorsFromCss(`
          @font-face { font-family: Test; src: url("font.woff2"); }
          .x-risu-secret-cg { background: url("https://cdn.example/cg.png") center/cover; }
          .x-risu-overlay::before { background-image: url("blob:abc"); }
        `));
        assert.deepStrictEqual(parsedSels, ['.x-risu-secret-cg', '.x-risu-overlay::before']);

        const botStyle = themeDoc.createElement('style');
        botStyle.textContent = '@font-face { src: url("font.woff2"); } .x-risu-secret-cg { background: url("https://cdn.example/cg.png"); } .x-risu-overlay::before { background-image: url("blob:abc"); }';
        themeDoc.head.appendChild(botStyle);
        await api.scanStealthStyles();
        const dynHide = styleTag('stealth-dynamic')?.textContent || '';
        assert.ok(dynHide.includes('.x-risu-secret-cg') && dynHide.includes('.x-risu-overlay::before') && !dynHide.includes('woff2') && !dynHide.includes('@font-face'), 'dynamic stealth targets stylesheet background URLs without touching fonts');

        // 3) Switch to 3-stage 'blur' mode -> applies blur filter + hover reveal on both main and dynamic stylesheets
        await api.setStealthMode('blur');
        assert.strictEqual(api.getConfig().stealth.mode, 'blur');
        const blurCss = styleTag('theme-layout-stealth').textContent;
        const dynBlur = styleTag('stealth-dynamic')?.textContent || '';
        assert.ok(blurCss.includes('filter: blur(22px)') && blurCss.includes(':hover'), 'main blur + hover reveal CSS generated');
        assert.ok(dynBlur.includes('.x-risu-secret-cg') && dynBlur.includes('filter: blur(22px)') && dynBlur.includes('.x-risu-secret-cg:hover'), 'dynamic blur + hover reveal CSS generated');

        // Custom stealth selectors + Asset Fit compact scaling
        await api.updateConfig({ stealth: { mode: 'hide', customSelectors: '.custom-cg-box' } });
        assert.ok((styleTag('stealth-dynamic')?.textContent || '').includes('.custom-cg-box { display: none !important;'), 'custom stealth selector applied');
        await api.updateConfig({ stealth: { mode: 'off' }, layout: { assetFit: 'compact', assetScale: 80 } });
        assert.ok(styleTag('theme-layout-stealth').textContent.includes('max-height: 288px !important'), 'compact asset fit scales image max-height cleanly');

        // 4) Switch to EPUB presets & open interactive 2-Page Book Spread Viewer from LIBRA Dashboard
        await api.setPreset('epub-sepia');
        assert.strictEqual(api.getConfig().theme.preset, 'epub-sepia');
        assert.ok(styleTag('theme-layout-stealth').textContent.includes('#e8dec6'), 'epub-sepia background applied');
        await api.setPreset('epub-night');
        assert.ok(styleTag('theme-layout-stealth').textContent.includes('#121215'), 'epub-night background applied');

        // Open via LIBRA Dashboard widget [x-lbd-control="book"] (with blur stealth active to test veil markup)
        await api.setStealthMode('blur');
        await L.BookDock.openMenu();
        await waitFor(() => Boolean(coreDoc.querySelector('[x-libra-book-dock="menu"]')?.querySelector('[x-lbd-widget="libra.theme.studio:theme-bar"]')?.querySelector('[x-lbd-control="book"]')), 2500, 'dashboard book control present');
        const bookBtn = coreDoc.querySelector('[x-libra-book-dock="menu"]').querySelector('[x-lbd-widget="libra.theme.studio:theme-bar"]').querySelector('[x-lbd-control="book"]');
        await bookBtn.dispatch('click', {});
        await waitFor(() => Boolean(themeDoc.getElementById('libra-theme-book-reader')), 2500, '2-page book reader opened from dashboard');

        const readerEl = () => themeDoc.getElementById('libra-theme-book-reader');
        assert.strictEqual(host.containers.get('libra_theme_studio'), 'fullscreen');
        assert.ok(containerEvents.some(e => e.pluginName === 'libra_theme_studio' && e.mode === 'fullscreen' && e.readerMounted), 'showContainer fullscreen invoked after mounting reader so layout can measure');
        assert.strictEqual(readerEl().getAttribute('data-paper'), 'night');
        assert.strictEqual(readerEl().getAttribute('data-stealth'), 'blur');
        assert.ok(readerEl().innerHTML.includes('종탑 문을 열어 보자') && readerEl().innerHTML.includes('ltb-quote'), 'chat turns and dialogue quotes rendered in book reader');
        assert.ok(readerEl().innerHTML.includes('푸딩') && !readerEl().innerHTML.includes('{{user}}'), 'CBS {{user}} macro resolved to persona/username in book reader');
        assert.ok(readerEl().innerHTML.includes('data:image/png;base64,iVBORw0') && readerEl().innerHTML.includes('data:image/webp;base64,UklGR'), 'RisuAI additionalAssets, editdisplay regex bg URLs & inlays resolved in book reader');
        assert.ok(!readerEl().innerHTML.includes('hidden-status') && !readerEl().innerHTML.includes('<sr-status'), 'status tags stripped from book reader');
        assert.ok(readerEl().innerHTML.includes('ltb-img-veil') && readerEl().innerHTML.includes('https://cdn.example/scene.png'), 'blur mode wraps book images with veil');

        // Page navigation, paper tone switch, stealth hide omission, quick reply & Escape close
        const st0 = plain(api.getBookReaderState());
        assert.ok(st0.open && st0.totalSpreads >= 2);
        api.goToBookSpread(0, false);
        assert.strictEqual(api.getBookReaderState().spreadIdx, 0);
        await themeDoc.dispatchKey('ArrowRight');
        assert.strictEqual(api.getBookReaderState().spreadIdx, 1);
        await themeDoc.dispatchKey('ArrowLeft');
        assert.strictEqual(api.getBookReaderState().spreadIdx, 0);

        const bookClick = (act, extraAttrs = {}) => readerEl().dispatch('click', {
            target: { closest: sel => (sel === '[data-ltb-act]' ? { getAttribute: k => (k === 'data-ltb-act' ? act : extraAttrs[k] ?? null) } : null) },
        });
        await bookClick('paper');
        assert.strictEqual(api.getBookReaderState().paper, 'theme');
        await bookClick('paper');
        assert.strictEqual(api.getBookReaderState().paper, 'sepia');
        await bookClick('fs-inc');
        assert.strictEqual(api.getConfig().theme.fontSize, 17);
        await bookClick('send-reply', { 'data-text': '조심스럽게 종탑 안을 살핀다.' });
        assert.strictEqual(host.sentChats.length, 1);
        assert.strictEqual(host.sentChats[0].text, '조심스럽게 종탑 안을 살핀다.');

        // Escape closes reader and restores container
        await themeDoc.dispatchKey('Escape');
        await waitFor(() => !readerEl() && host.containers.get('libra_theme_studio') === null, 2000, 'Escape closes book reader');

        // Re-open under 'hide' stealth mode -> verify images are completely omitted, then toggle to 'off' -> assets reappear
        await api.setStealthMode('hide');
        await api.openBookReader();
        assert.ok(!readerEl().innerHTML.includes('https://cdn.example/scene.png') && !readerEl().innerHTML.includes('data:image/webp;base64,UklGR'), 'hide mode omits all images from book reader');
        await api.setStealthMode('off');
        assert.strictEqual(readerEl().getAttribute('data-stealth'), 'off');
        assert.ok(readerEl().innerHTML.includes('https://cdn.example/scene.png') && readerEl().innerHTML.includes('data:image/webp;base64,UklGR') && !readerEl().innerHTML.includes('🌫️ 클릭하여 보기'), 'switching stealth from hide to off renders all RisuAI & markdown assets cleanly');

        host.unload('libra_theme_studio');
        await waitFor(() => !readerEl() && !styleTag('theme-layout-stealth') && !styleTag('stealth-dynamic') && !styleTag('anti-flicker'), 2000, 'all theme styles and book reader removed on unload');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('76. Prompt/memory quality audit fixes: real user turn extraction, coerced libido suppression, persona mood guard, visible turn/sr-img exclusion, stale pruning, entity/episode dedup & time-colon repair', async () => {
        const host = configuredHost();
        host.dbState = { username: '푸딩', personas: [{ id: 'p-real', name: '푸딩' }], selectedPersona: 0 };
        host.mockChar.chats[0].bindedPersona = 'p-real';
        const chatMsgs = [];
        for (let t = 1; t <= 12; t += 1) {
            chatMsgs.push({ chatId: `q-u-${t}`, role: 'user', data: `유저 발화 ${t}: 세령과 거실에서 이야기를 나눈다.` });
            chatMsgs.push({ chatId: `q-a-${t}`, role: 'char', data: `세령은 ${t}번째 턴에 조용히 고개를 끄덕였다. <sr-img outfit="home" emotion="calm" place="1302호"/> <sr-status time="2026-11-08 12:${String(t).padStart(2, '0')}"/>` });
        }
        // Latest in-flight user message before depth-injected prompt blocks
        chatMsgs.push({ chatId: 'q-u-13', role: 'user', data: '"아니요. 안 멈출 거에요." 그녀의 다리를 다시 벌리고 다시 한 번 삽입했다.' });
        host.mockChar.chats[0].message = chatMsgs;

        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const scope = await L.Memory.resolveScope(false);
        const S = scope.rawScopeId;
        await L.Memory.syncNow({ forceAll: true, maxTurns: 12, excludeRecentTurns: 0 });
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
        const recs = L.DbMemoryEngine.getActiveRecords(store);

        // Seed packets across turns + episode + legacy malformed fields
        // 1) Stale T2 action + world condition + split time-colon + parenthetical/unnamed cast + old evening dinner hook
        recs[1].packet = L.DbMemoryEngine.parseFlatPacket([
            'S: 세령과 푸딩이 거실에서 드라마를 보며 식사하고 유혜연과 카톡했다.',
            'LOC: 1302호 거실',
            'TIME: 2026-11-08 11:10',
            'CAST: 세령, 푸딩, 유혜연(카톡), 9층 여성(단역)',
            'E: 푸딩.행동 | 식사를 시작하며 세령에게 취미를 물음',
            'E: 푸딩.Action | 과자 봉지를 뜯어 건넸다',
            'W: 세령의 집 거실.condition | 드라마 3화가 재생되고 식사 중이며 조용함',
            'P: 저녁 약속 | 푸딩을 데리고 유혜연을 만나러 가야 함',
            'P: 2026-11-08 18:00: 세령이 유혜연과 저녁 약속이 예정됨'
        ].join('\n'), { source: 'llm', allowBare: true });
        assert.ok(recs[1].packet.axes.P.some(p => p.key === '2026-11-08 18:00'), `parseFlatPacket must preserve HH:MM colon: ${JSON.stringify(recs[1].packet.axes.P)}`);
        // Also simulate a legacy pre-stored split HH + MM packet item in T3
        recs[2].packet = L.DbMemoryEngine.emptyPacket('llm');
        recs[2].packet.s = '레거시 시간 키 분할 테스트';
        recs[2].packet.axes.P = [{ key: '2026-11-08 18', text: '00: 세령이 유혜연과 만나기로 함' }];

        // 2) T7 matches visible chat message q-a-7 & has residual <sr-img/> in cleanA to verify runtime stripping & visible-turn exclusion
        recs[6].cleanA = '세령은 7번째 턴에 조용히 고개를 끄덕였다. <sr-img outfit="pajama" emotion="tense" place="living"/>';
        recs[6].packet = L.DbMemoryEngine.parseFlatPacket('S: T7 거실 대치\nLOC: 1302호\nCAST: 세령, 푸딩\nE: 세령.감정 | 경계하며 몸을 굳힘', { source: 'llm', allowBare: true });

        // 3) T11 and T12 have duplicate [P] hooks and updated 저녁 약속 + 최신 행동
        const hookBlock = [
            'LOC: 1302호 거실 바닥',
            'CAST: 세령, 푸딩 (통화 상대: 유혜연)',
            'E: 세령.기분 | 더 이상 밀지 않고 손을 무릎 위에 얹은 채 입을 다물고 말을 끝냄',
            'E: 세령 -> 푸딩 (hostility) | 공포와 눈물, 냉정한 체념과 증오',
            'P: 저녁 약속 | 2026-11-08 18:00 푸딩 없이 혼자 유혜연을 만나기로 함',
            'P: 벽장 위쪽 금지 | 상자와 짐을 내리려 하지 말 것'
        ];
        recs[10].packet = L.DbMemoryEngine.parseFlatPacket(['S: T11 긴장', ...hookBlock].join('\n'), { source: 'llm', allowBare: true });
        recs[11].packet = L.DbMemoryEngine.parseFlatPacket(['S: T12 강압 접촉 후 냉정한 체념', ...hookBlock].join('\n'), { source: 'llm', allowBare: true });

        // Multi-place EP summary that previously stamped joined places onto remote/extra characters
        store.episodes = [{
            id: 'ep-1', seq: 1, origin: 'live', startTurnIdx: 1, endTurnIdx: 6,
            turnIds: recs.slice(0, 6).map(r => r.id),
            timeRange: '11:00 ~ 12:00',
            packet: {
                s: '유혜연과의 연락 및 갈등 전개',
                loc: '13층 복도·1302호(거실 바닥 포함)·1301호·공덕동 횡단보도 앞',
                cast: ['유혜연(카톡)', '9층 여성(단역)', '세령'],
                axes: { E: [], W: [], N: [], P: [] },
                resolved: []
            }
        }];
        await L.DbMemoryEngine.saveChatStore(store, scope.label);

        // Seed Entity Core state: coerced/distressed 세령, persona mood leak attempt, stale health, superseded goal, empty cards
        await ecApi.analyzeTurnNow({
            scope: { scopeId: S },
            turn: {
                id: 'ec-t-2', turnIdx: 2,
                cleanU: '과자 봉지를 뜯었다.',
                cleanA: '세령은 손끝이 벌겋게 부어 있어 과자 봉지 입구를 제대로 벌리지 못했다.',
                packet: {
                    s: '거실 대화', loc: '1302호 거실', cast: ['세령', '푸딩'],
                    axes: {
                        E: [
                            { key: '세령.건강', text: '손끝이 벌겋게 부어 있어 과자 봉지 입구를 제대로 벌리지 못함' },
                            { key: '세령.목표', text: '오후에 푸딩과 홍대에 가기로 함' }
                        ]
                    }
                }
            }
        });
        // Try misattributing long NPC narration mood onto persona 푸딩 + simulate coerced turn at T12
        await ecApi.analyzeTurnNow({
            scope: { scopeId: S },
            turn: {
                id: 'ec-t-12', turnIdx: 12,
                cleanU: '억지로 다리를 벌리고 삽입했다.',
                cleanA: '세령은 더 이상 밀지 않고 손을 무릎 위에 얹은 채 입을 다물고 말을 끝냈다.',
                packet: {
                    s: '강압 접촉', loc: '1302호 거실 바닥', cast: ['세령', '푸딩'],
                    axes: {
                        E: [
                            { key: '세령.심리', text: '공포와 눈물 뒤의 냉정한 체념' },
                            { key: '기분', text: '더 이상 밀지 않고 손을 무릎 위에 얹은 채 입을 다물고 말을 끝냄' },
                            { key: '푸딩.기분', text: '더 이상 밀지 않고 손을 무릎 위에 얹은 채 입을 다물고 말을 끝냄' },
                            { key: '세령.목표', text: '오후 홍대 외출을 취소했고 유혜연은 혼자 만나기로 함' },
                            { key: '세령 -> 푸딩 (hostility)', text: '완전한 증오와 거부' }
                        ]
                    }
                }
            }
        });
        await ecApi.setRelation(S, '세령', '@persona', { score: -100, trust: 0, tension: 100 });
        await ecApi.setGauge(S, 'intimacy', '세령', { libido: 72, excitement: 18, lubrication: 29 });
        await ecApi.setCards({
            bodyCards: [{ name: '유혜령' }, { name: '세령', constitution: '추위에 약함' }],
            intimacyCards: [{ name: '빈카드' }]
        }, S);

        // Build outgoing messages mimicking RisuAI with depth-injected user prompt entries after q-u-13!
        const reqMessages = [
            { role: 'system', content: 'SYSTEM_PROMPT' },
            // Visible window includes T7..T12 assistants + q-u-13 real user input
            { role: 'user', content: chatMsgs[12].data },
            { role: 'assistant', content: chatMsgs[13].data },
            { role: 'user', content: chatMsgs[22].data },
            { role: 'assistant', content: chatMsgs[23].data },
            { role: 'user', content: chatMsgs[24].data }, // q-u-13: 삽입했다.
            { role: 'user', content: '[LEAVE FINAL EXECUTION CHECK — COMMITMENT LOCK]\n- Never invert...' },
            { role: 'user', content: '[Seryeong turning-point evidence]\n{"latest":"distance"}' }
        ];
        const out = await host.runBeforeRequest(reqMessages, 'model');
        const injected = out.filter(m => m.role === 'system' || (m.role === 'user' && String(m.content).includes('[LIBRA'))).map(m => m.content).join('\n');

        // 0 + 1: Real user turn extracted (삽입했다 -> Intimacy Live excitement > 0) AND coerced/distressed NPC gets NO Libido Pull/Push
        assert.ok(!injected.includes('흥분 0 ·'), `Intimacy Live must project real user penetration (excitement > 0), got:\n${injected}`);
        assert.ok(injected.includes('Intimacy Live: 성욕 72 · 흥분 ') || injected.includes('Intimacy [CLIMAX PEAK]'), 'Intimacy Live injected with projected excitement');
        assert.ok(!injected.includes('Libido Pull') && !injected.includes('Libido Impulse [PUSH]'), 'coerced/hated NPC must not emit Libido Pull or Push');

        // 2: Persona 푸딩 does not leak 세령's mood line
        const personaSection = injected.slice(injected.indexOf('[Entity Core User Persona'));
        assert.ok(!personaSection.includes('더 이상 밀지 않고'), `Persona block must not contain leaked NPC mood:\n${personaSection}`);

        // 3: <sr-img> stripped and visible T7 excluded from [PAST EPISODES]
        assert.ok(!injected.includes('<sr-img'), `sr-img tags must be stripped from memory/recall:\n${injected}`);
        assert.ok(!injected.includes('세령은 7번째 턴에 조용히 고개를 끄덕였다'), 'visible turn T7 must not be repeated inside [PAST EPISODES]');

        // 4: Stale T2 action / ephemeral world condition / stale minor health / superseded goal pruned
        const stateStart = injected.indexOf('[CURRENT CONTINUITY STATE');
        const stateEnd = injected.indexOf('\n\n', stateStart);
        const stateBlock = stateStart >= 0 ? injected.slice(stateStart, stateEnd > stateStart ? stateEnd : undefined) : '';
        assert.ok(!stateBlock.includes('식사를 시작하며 세령에게 취미를 물음') && !stateBlock.includes('과자 봉지를 뜯어 건넸다'), 'stale transient T2 actions expired from Continuity State');
        assert.ok(!stateBlock.includes('드라마 3화가 재생되고 식사 중'), 'stale ephemeral world condition expired from Continuity State');
        assert.ok(!injected.includes('손끝이 벌겋게 부어 있어'), 'stale minor health condition (>8 turns) omitted from live row');
        assert.ok(injected.includes('오후 홍대 외출을 취소했고') && !injected.includes('오후에 푸딩과 홍대에 가기로 함'), 'cancelled goal prunes superseded older goal');

        // 5: Parenthetical aliases consolidated, unnamed extra rejected, no ·-concatenated EP location on chars
        assert.ok(!stateBlock.includes('유혜연(카톡)') && !stateBlock.includes('9층 여성(단역)') && !stateBlock.includes('푸딩 (통화 상대'), `unexpected unmerged/extra rows in Continuity State:\n${stateBlock}`);
        assert.ok(!stateBlock.includes('13층 복도·1302호'), `multi-place episode location must not be stamped onto characters:\n${stateBlock}`);
        const castStart = injected.indexOf('[ACTIVE CAST]');
        const castEnd = injected.indexOf('\n\n', castStart);
        const castBlock = castStart >= 0 ? injected.slice(castStart, castEnd > castStart ? castEnd : undefined) : '';
        assert.ok(!castBlock.includes('통화 상대') && !castBlock.includes('단역'), `[ACTIVE CAST] strips parenthetical qualifiers and extras:\n${castBlock}`);

        // 6 + 8: [OPEN HOOKS] deduplicated, stale T2 evening promise dropped from [AXIS SUMMARY], HH:MM colon preserved/repaired
        const hookMatches = injected.match(/벽장 위쪽 금지/g) || [];
        assert.strictEqual(hookMatches.length, 1, `duplicate hooks must be deduplicated in [OPEN HOOKS], got ${hookMatches.length}`);
        assert.ok(!injected.includes('푸딩을 데리고 유혜연을 만나러 가야 함'), 'stale superseded 저녁 약속 P-hook excluded from [AXIS SUMMARY]');
        assert.ok(injected.includes('2026-11-08 18:00 |') && !injected.includes('2026-11-08 18 | 00:'), 'timestamp key preserved & repaired cleanly');

        // 7: Empty Body/Intimacy cards omitted while non-empty cards stay
        assert.ok(!injected.includes('Body Card (유혜령):') && !injected.includes('Intimacy Card (빈카드):'), 'empty cards omitted from [Entity Core Cards]');
        assert.ok(injected.includes('Body Card (세령): 추위에 약함'), 'non-empty Body Card preserved');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('77. Core Final Prompt Inspector: combined memory + sub-plugin archive/live snapshot, read-only previewInjection & Hub prompt page', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message = [
            { chatId: 'fp-u-1', role: 'user', data: '세령과 함께 종탑 광장으로 향한다.' },
            { chatId: 'fp-a-1', role: 'char', data: '세령은 촛불을 켜 들고 광장의 돌계단을 조심스레 내려갔다.' },
            { chatId: 'fp-u-2', role: 'user', data: '에리스와 서지훈이 광장에서 기다리고 있는지 물어본다.' },
            { chatId: 'fp-a-2', role: 'char', data: '세령은 시계를 확인하며 자정 전까지 종탑으로 가야 한다고 답했다.' }
        ];
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(WORLD);
        await waitFor(() => linkedIds(host).includes('libra.entity.core') && linkedIds(host).includes('libra.world.core'), 6000, 'entity & world core linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        const scope = await L.Memory.resolveScope(false);
        const S = scope.rawScopeId;
        await L.Memory.syncNow({ forceAll: true, maxTurns: 4, excludeRecentTurns: 0 });
        await ecApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'fp-ec-1', turnIdx: 1,
                cleanU: '세령과 함께 종탑 광장으로 향한다.',
                cleanA: '세령은 "자정 전에 반드시 종탑 문을 열어야 해요."라며 두려움을 억눌렀다.',
                packet: { s: '종탑 광장 이동', loc: '종탑 광장', time: '22:10', cast: ['세령'], axes: { E: [{ key: '세령.기분', text: '경계하며 집중함' }, { key: '세령.목표', text: '종탑 문을 열기' }] } }
            }
        });
        await ecApi.editEntity(S, '세령', { coreMind: '종탑의 비밀을 지킨다' });
        await wcApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'fp-wc-1', turnIdx: 1,
                cleanU: '세령과 함께 종탑 광장으로 향한다.',
                cleanA: '안개가 자욱한 밤, 자정 이후 출입 통제 규칙이 내려졌다.',
                packet: { s: '종탑 광장 이동', loc: '종탑 광장', time: '22:10', cast: ['세령'], axes: { W: [{ key: '종탑 광장.분위기', text: '안개가 자욱한 밤' }, { key: '출입 통제', text: '자정 이후 출입 통제 규칙' }] } }
            }
        });

        // 1) Read-only previewInjection combines memory + Entity Core + World Core without mutating getLast()
        assert.strictEqual(L.Prompt.getLast(), null, 'lastInjection initially null before any request');
        const pvBefore = await L.Prompt.preview({ userText: '세령에게 종탑 열쇠 위치를 묻는다.' });
        assert.strictEqual(pvBefore.ok, true);
        assert.strictEqual(pvBefore.mode, 'preview');
        assert.strictEqual(pvBefore.readOnly, true);
        assert.strictEqual(L.Prompt.getLast(), null, 'read-only preview must not mutate MemoryState.lastInjection');
        assert.ok(pvBefore.staticBlock.includes('[LIBRA Static Context') && pvBefore.liveBlock.includes('[LIBRA Live Context'), 'preview produces both static & live blocks');
        assert.ok(pvBefore.combinedPrompt.includes('[MEMORY RULES]') && pvBefore.combinedPrompt.includes('[Entity Core Archive]') && pvBefore.combinedPrompt.includes('[Entity Core Live]'), 'combinedPrompt includes core memory and Entity Core archive/live');
        assert.ok(pvBefore.sources.some(s => s.source === 'memory' && s.tier === 'live'), 'sources include live memory');
        assert.ok(pvBefore.sources.some(s => s.ext === 'libra.entity.core'), 'sources include Entity Core');
        assert.ok(pvBefore.sources.some(s => s.ext === 'libra.world.core'), 'sources include World Core');

        // 2) Actual request updates LIBRA.Prompt.getLast() and tracks skipped extension items with ext metadata on tight budget
        await L.Config.update({ extensions: { promptBudgetTokens: 60 } });
        const out = await host.runBeforeRequest([
            { role: 'system', content: 'SYS' },
            { role: 'user', content: '세령과 종탑 문을 살핀다.' }
        ], 'model');
        assert.ok(out.length > 2);
        const lastTight = L.Prompt.getLast();
        assert.ok(lastTight && lastTight.mode === 'live', 'runBeforeRequest populates getLast()');
        assert.ok(Array.isArray(lastTight.skipped) && lastTight.skipped.length > 0 && lastTight.skipped.every(s => typeof s.ext === 'string' && s.ext.length > 0), `tight budget skipped entries carry ext id: ${JSON.stringify(lastTight.skipped)}`);

        // Restore full budget and capture full combined injection
        await L.Config.update({ extensions: { promptBudgetTokens: 2500 } });
        await host.runBeforeRequest([
            { role: 'system', content: 'SYS' },
            { role: 'user', content: '세령과 종탑 문을 살핀다.' }
        ], 'model');
        const lastFull = L.Prompt.getLast();
        assert.ok(lastFull.combinedPrompt.includes('[MEMORY RULES]') && lastFull.combinedPrompt.includes('종탑 광장') && lastFull.combinedPrompt.includes('세령'), 'full lastInjection holds memory + Entity Core + World Core');
        assert.strictEqual(lastFull.totalChars, lastFull.staticChars + lastFull.liveChars);

        // 3) Hub UI: Home shortcut + Prompt Inspector page + filters + views + dry-run preview
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'home' });
        const root = gui._root();
        assert.ok(root.innerHTML.includes('최근 컨텍스트 주입') && root.innerHTML.includes('최종 프롬프트 보기'), 'Home card includes link to prompt inspector');

        await gui._act('nav', { page: 'prompt' });
        await tick(20);
        assert.ok(root.innerHTML.includes('최종 주입 프롬프트') && root.innerHTML.includes('출처별 주입 블록') && root.innerHTML.includes('최종 주입 프롬프트 원문'), 'prompt page renders KPIs, source breakdown & raw prompt');
        assert.ok(root.innerHTML.includes('통합 복사') && root.innerHTML.includes('Archive 복사') && root.innerHTML.includes('Live 복사') && !root.innerHTML.includes('현재 보기 복사'), 'prompt page shows inline 통합 복사 / Archive 복사 / Live 복사 buttons');
        const hubStyleText = (root.ownerDocument?.head?.children || []).map(n => String(n?.textContent || '')).join('\n');
        assert.ok(hubStyleText.includes('.lb-nav>span:not(.lb-dot){flex:1;min-width:0;white-space:nowrap}') && hubStyleText.includes('.lb-dot{width:7px;height:7px;flex:none;'), 'Hub sidebar keeps nav labels single-line and dot flex:none');
        assert.ok(root.innerHTML.includes('장기기억') && root.innerHTML.includes('Entity Core') && root.innerHTML.includes('World Core'), 'source list identifies long-term memory and both sub-plugins');

        // Filter switch: memory vs extensions
        await gui._act('prompt-filter', { val: 'extensions' });
        await tick(10);
        assert.ok(root.innerHTML.includes('Entity Core') && !root.innerHTML.includes('data-prompt-src="memory:live"'), 'extensions filter hides memory source cards');
        await gui._act('prompt-filter', { val: 'memory' });
        await tick(10);
        assert.ok(root.innerHTML.includes('data-prompt-src="memory:live"') && !root.innerHTML.includes('data-prompt-src="ext:libra.entity.core'), 'memory filter hides extension source cards');
        await gui._act('prompt-filter', { val: 'all' });

        // Raw view switch: archive vs live vs combined
        const rawSlice = () => root.innerHTML.slice(root.innerHTML.indexOf('data-prompt-raw="1"'));
        await gui._act('prompt-view', { val: 'archive' });
        await tick(10);
        const rawArchiveHtml = rawSlice();
        assert.ok(rawArchiveHtml.includes('[LIBRA Static Context') && !rawArchiveHtml.includes('[LIBRA Live Context'), 'archive view shows only Static Context');
        await gui._act('prompt-view', { val: 'live' });
        await tick(10);
        const rawLiveHtml = rawSlice();
        assert.ok(rawLiveHtml.includes('[LIBRA Live Context') && !rawLiveHtml.includes('[LIBRA Static Context'), 'live view shows only Live Context');
        await gui._act('prompt-view', { val: 'combined' });

        // Custom query dry-run preview via UI action
        const qInput = { getAttribute: k => (k === 'data-temp-bind' ? 'promptQuery' : null), value: '종탑 열쇠를 찾는다', parentNode: root };
        await root.dispatch('input', { target: qInput });
        await gui._act('prompt-preview');
        await tick(30);
        assert.ok(root.innerHTML.includes('실시간 미리보기 (읽기 전용)') && root.innerHTML.includes('종탑 열쇠를 찾는다'), 'prompt-preview runs read-only combined simulation with custom user query');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('78. Floating Bar LIBRA Dashboard: top real-time work status panel tracks core & extension jobs', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message = [
            { chatId: 'wk-u-1', role: 'user', data: '세령과 거실에서 이야기를 나눈다.' },
            { chatId: 'wk-a-1', role: 'char', data: '세령은 "자정 전에 준비해야 해요."라며 창밖을 살폈다.' }
        ];
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');

        const coreDoc = host.plugins.get(CORE_NAME).doc;
        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const scope = await L.Memory.resolveScope(false);
        const S = scope.rawScopeId;
        await ecApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'wk-ec-1', turnIdx: 1,
                cleanU: '세령과 거실에서 이야기를 나눈다.',
                cleanA: '세령은 "자정 전에 준비해야 해요."라며 창밖을 살폈다.',
                packet: { s: '거실 대화', loc: '거실', time: '22:00', cast: ['세령'], axes: { E: [{ key: '세령.기분', text: '차분함' }] } }
            }
        });

        await L.BookDock.openMenu();
        const menuEl = () => coreDoc.querySelector('[x-libra-book-dock="menu"]');
        const workPanel = () => menuEl()?.querySelector('[x-lbd-part="work-panel"]');
        await waitFor(() => Boolean(workPanel()), 2000, 'work panel mounted inside Dashboard');

        // 1) Positioned at the top of Dashboard (right below header, before widgets label/cards) & no backdrop-filter
        const m = menuEl();
        assert.strictEqual(m.children[1]?.getAttribute('x-lbd-part'), 'work-panel', 'work panel sits at top of LIBRA Dashboard');
        const initState = workPanel().getAttribute('x-lbd-work-state');
        assert.ok(initState === 'idle' || initState === 'ok', `initial work state is idle or ok, got ${initState}`);
        const initBadge = workPanel().querySelector('[x-lbd-part="work-badge"]')?.textContent || '';
        assert.ok(initBadge.includes('대기 중') || initBadge.includes('최근 완료'), `unexpected initial badge: ${initBadge}`);
        assert.ok(Boolean(workPanel().querySelector('[x-lbd-part="work-sync"]')) && Boolean(workPanel().querySelector('[x-lbd-part="work-prompt"]')));
        const styleEl = coreDoc.querySelector('style[x-libra-book-dock="css"]');
        assert.ok(!String(styleEl?.textContent || '').includes('backdrop-filter'), 'dashboard host CSS avoids backdrop-filter');

        // 2) Core WorkMonitor active job + in-place progress update + completion state
        const coreJob = L._internal.WorkMonitor.start({
            source: 'core',
            sourceId: 'core.memory',
            sourceName: '장기기억',
            icon: '❖',
            label: '장기기억 요약 중',
            detail: 'T1 (1/2)',
            progress: 0.25
        });
        await waitFor(() => workPanel()?.getAttribute('x-lbd-work-state') === 'run', 1500, 'work panel switches to running state');
        assert.ok(workPanel().querySelector('[x-lbd-part="work-badge"]')?.textContent.includes('진행 중 1건'));
        assert.ok(workPanel().querySelector('[x-lbd-part="work-title"]')?.textContent.includes('장기기억 요약 중'));
        assert.ok(workPanel().querySelector('[x-lbd-part="work-detail"]')?.textContent.includes('T1 (1/2)'));

        coreJob.update({ detail: 'T2 (2/2)', progress: 0.5 });
        await waitFor(() => String(workPanel()?.querySelector('[x-lbd-part="work-progress"]')?.getAttribute('style') || '').includes('width:50%'), 1500, 'progress bar patches to 50%');
        coreJob.done('요약 2 · 에피소드 0 · 벡터 2');
        await waitFor(() => workPanel()?.getAttribute('x-lbd-work-state') === 'ok', 1500, 'work panel settles to ok after completion');
        assert.ok(workPanel().querySelector('[x-lbd-part="work-badge"]')?.textContent.includes('최근 완료'));
        assert.ok(workPanel().querySelector('[x-lbd-part="work-summary"]')?.textContent.includes('요약 2'));

        // 3) Extension AI call automatically streams into Dashboard top work panel while in flight
        let releaseAi;
        host.llmGateMatch = /You are LIBRA Entity Core/;
        host.llmGate = new Promise((resolve) => { releaseAi = resolve; });
        host.llmReply = (sys) => (sys.includes('You are LIBRA Entity Core')
            ? JSON.stringify({ entities: [{ name: '세령', gender: 'female', coreMind: '신중함', psyche: '긴장' }] })
            : null);
        const aiPromise = ecApi.analyze(S);
        await waitFor(() => workPanel()?.getAttribute('x-lbd-work-state') === 'run' && String(workPanel()?.querySelector('[x-lbd-part="work-title"]')?.textContent || '').includes('Entity Core'), 2500, 'extension AI call reflected live in work panel');
        assert.ok(L.Activity.getWorkSnapshot().busy === true && L.BookDock.getWorkStatus().totalActive >= 1);
        releaseAi();
        const aiRes = plain(await aiPromise);
        host.llmGate = null;
        host.llmGateMatch = null;
        host.llmReply = null;
        assert.strictEqual(aiRes.ok, true);
        await waitFor(() => workPanel()?.getAttribute('x-lbd-work-state') === 'ok' && L.Activity.getWorkSnapshot().busy === false, 2000, 'work panel returns idle/ok after extension AI finishes');

        // 4) Clicking 📜 프롬프트 button in work panel closes Dashboard and opens Hub Prompt Inspector
        const promptBtn = workPanel().querySelector('[x-lbd-part="work-prompt"]');
        await promptBtn.dispatch('click', {});
        await waitFor(() => !menuEl() && L.GUI.isOpen(), 1500, 'work-prompt opens LIBRA Hub');
        await tick(20);
        assert.ok(L._internal.LibraGUI._root().innerHTML.includes('최종 주입 프롬프트'), 'Hub opens directly on Final Prompt Inspector page');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('79. Unified Core extension budget (Option A dynamic redistribution) across idle and heavy extensions', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Config.update({ extensions: { promptBudgetTokens: 6000 }, memory: { enabled: false } });
        host.install(STORY);
        host.install(ENTITY);
        host.install(OOC);
        await waitFor(() => ['libra.story.author', 'libra.entity.core', 'libra.ooc.assistant'].every(id => linkedIds(host).includes(id)), 6000, 'extensions linked');
        const kernel = kernelOf(host);
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        await saApi.whenIdle(5000);

        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 's79-u1', data: '세령이 1302호 거실 창밖 바람 소리를 들으며 서 있다.' },
            { role: 'char', chatId: 's79-a1', data: '세령은 차분히 다음 행동과 약속 시간을 정리했다.' }
        ];
        await saApi.replan('chat-main-01');
        await saApi.whenIdle(5000);

        // 2-pass dynamic surplus redistribution boosts active Story Author budget when Entity Core & OOC are idle
        const out6k = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑 열쇠를 찾는다.' }], 'model');
        const combined6k = out6k.map(m => String(m.content || '')).join('\n');
        assert.ok(combined6k.includes('[Story Author Plan]') && combined6k.includes('[Director]'), 'Story Author plan and director injected');
        const alloc = kernel.getBudgetAllocation();
        assert.ok(alloc && alloc.shares['libra.story.author'].effectiveChars >= alloc.shares['libra.story.author'].initialChars, 'Pass-2 preserves or boosts Story Author budget from idle siblings');

        // Tightening Core budget drops optional sections cleanly while keeping required Core blocks intact
        await L.Config.update({ extensions: { promptBudgetTokens: 1300 } });
        const outTight = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '세령에게 시간을 묻는다.' }], 'model');
        const combinedTight = outTight.map(m => String(m.content || '')).join('\n');
        assert.ok(combinedTight.includes('[Story Author Plan]') || combinedTight.includes('[Director]'), 'required Story Author block preserved under tight budget');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('80. Theme Studio v1.3.0: <sr-img> layered/CBS/DOM assets, always-on book reply, book font switcher, 10 presets & live peek-through preview', async () => {
        const host = configuredHost();
        host.strictRootDom = true;
        // Saved legacy 'epub-2p-day' preset migrates cleanly to 'epub-sepia'
        host.storageMap.set('libra_theme_studio_v1', JSON.stringify({ theme: { preset: 'epub-2p-day' }, stealth: { mode: 'off' } }));
        host.mockChar.additionalAssets = [
            ['nude_crying', 'assets/nude_crying.png', 'png'],
            ['bg_home_living', 'assets/bg_home_living.webp', 'webp'],
            ['bed_close', 'assets/bed_close.png', 'png'],
        ];
        host.mockChar.customscript = [
            {
                type: 'editdisplay',
                in: '<cbs-tag\\s+v="([^"]+)">',
                out: '{{settempvar::v::$1}}{{#when {{gettempvar::v}}::is::bed}}<img src="{{raw::bed_close}}">{{:else}}<span>other</span>{{/when}}',
                ableFlag: true,
                flag: 'g',
            },
        ];
        // Distinct byte headers so rendered data URLs identify each image uniquely
        host.mockAssets.set('assets/nude_crying.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x11, 0x22, 0x33, 0x44]));
        host.mockAssets.set('assets/bg_home_living.webp', new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]));
        host.mockAssets.set('assets/bed_close.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xaa, 0xbb, 0xcc, 0xdd]));
        host.mockChar.chats[0].message.push(
            {
                role: 'char',
                name: '세령',
                chatId: 'sr-turn-1',
                data: '세령이 고개를 숙였다.\n<sr-img outfit="nude" emotion="crying" place="home_living"/>\n<cbs-tag v="bed">',
            },
            {
                role: 'char',
                name: '세령',
                chatId: 'sr-turn-2',
                data: '세령은 창밖을 바라보며 조용히 숨을 골랐다.\n<unknown-lua-asset id="unparsed"/>',
            }
        );

        const L = await bootCore(host);
        host.install(THEME);
        await waitFor(() => linkedIds(host).includes('libra.theme.studio'), 6000, 'theme studio linked');
        const api = host.sandboxOf('libra_theme_studio').LIBRA_ThemeStudioAPI;
        const themeDoc = host.plugins.get('libra_theme_studio').doc;

        // 1) Legacy 2-page preset migrated and removed from preset list
        assert.strictEqual(api.getConfig().theme.preset, 'epub-sepia', 'legacy epub-2p-day migrates to epub-sepia');
        assert.strictEqual(api.listPresets().includes('epub-2p-day'), false);
        assert.strictEqual(api.listPresets().includes('epub-2p-night'), false);

        // Prepare live DOM fallback on rootDoc for sr-turn-2 (mimicking Lua-rendered RisuAI chat DOM)
        const fakeLiveNode = {
            querySelector: async (sel) => (sel === '.chattext' ? fakeLiveNode : null),
            getTextContent: async () => '세령은 창밖을 바라보며 조용히 숨을 골랐다.',
            querySelectorAll: async (sel) => {
                if (sel === 'img') return [{ getAttribute: async (k) => (k === 'src' ? 'https://cdn.example/live-dom-fallback.png' : '') }];
                return [];
            },
        };
        const prevQsa = themeDoc.querySelectorAll;
        themeDoc.querySelectorAll = (sel) => (sel === '.default-chat-screen .risu-chat' ? [fakeLiveNode] : prevQsa.call(themeDoc, sel));

        // 2) Open 2-Page Book Spread Viewer and verify <sr-img> layered asset, CBS v2, live DOM fallback, font switcher & always-on reply
        await api.openBookReader();
        const reader = themeDoc.getElementById('libra-theme-book-reader');
        assert.ok(reader, 'book reader mounted');
        const bookHtml = reader.innerHTML;
        assert.ok(bookHtml.includes('ltb-img-layered') && bookHtml.includes('ltb-img-bg') && bookHtml.includes('ltb-img-fg'), '<sr-img outfit+emotion+place> renders layered bg + fg');
        assert.ok(bookHtml.includes('data:image/webp;base64,UklGR') && bookHtml.includes('GgoRIjNE'), 'layered bg_home_living webp and nude_crying png resolved');
        assert.ok(bookHtml.includes('Ggqqu8zd'), 'CBS v2 {{#when ...::is::...}} + settempvar/gettempvar resolved bed_close png');
        assert.ok(bookHtml.includes('https://cdn.example/live-dom-fallback.png'), 'live DOM chat fallback recovers Lua/runtime images');
        assert.ok(!bookHtml.includes('data-ltb-act="toggle-reply"'), 'toggle-reply button removed');
        assert.ok(bookHtml.includes('data-ltb-part="reply-bar"') && !bookHtml.includes('data-ltb-part="reply-bar" style="display:none"'), 'reply bar visible by default');
        assert.ok(bookHtml.includes('data-ltb-part="font-select"') && bookHtml.includes('고운바탕'), 'font switcher rendered inside book reader toolbar');

        // 3) Book font switch updates config, reader state, and --ltb-font CSS variable without closing
        await reader.dispatch('change', {
            target: { value: 'book-gowun', dataset: { ltbPart: 'font-select' }, getAttribute: k => (k === 'data-ltb-part' ? 'font-select' : null) },
        });
        assert.strictEqual(api.getConfig().layout.bookFont, 'book-gowun');
        assert.strictEqual(api.getBookReaderState().font, 'book-gowun');
        assert.ok(String(reader.style['--ltb-font'] || '').includes('Gowun Batang'), '--ltb-font updated immediately');
        const bookWebfontEl = themeDoc.getElementById('libra-theme-webfonts');
        assert.ok(bookWebfontEl && String(bookWebfontEl.textContent || '').includes('fonts.googleapis.com/css2?family=Gowun+Batang'), 'book reader font switch injects Gowun Batang webfont');

        // Enter key in reply-input sends chat directly
        await reader.dispatch('keydown', {
            key: 'Enter',
            shiftKey: false,
            isComposing: false,
            target: { value: '창가로 다가가 세령을 바라본다.', dataset: { ltbPart: 'reply-input' }, getAttribute: k => (k === 'data-ltb-part' ? 'reply-input' : null) },
        });
        await waitFor(() => host.sentChats.length === 1, 1500, 'Enter inside book reply input sends chat');
        assert.strictEqual(host.sentChats[0].text, '창가로 다가가 세령을 바라본다.');
        await api.closeBookReader();
        themeDoc.querySelectorAll = prevQsa;

        // 4) Live transparent peek-through preview in 레이아웃 · 글꼴 + 화면 배치 옵션
        await kernelOf(host).openUiApp('libra.theme.studio', { tab: 'style' });
        const overlay = themeDoc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay, 'Theme Studio overlay opened');
        assert.ok(!overlay.innerHTML.includes('2쪽 종이책'), 'no 2-page book preset copy in presets UI');
        assert.ok(overlay.innerHTML.includes('data-ts-live-item="1"') && overlay.innerHTML.includes('data-ts-live-hide="1"'), 'style tab fields marked for live peek');
        await tick(10);

        const styleCssText = () => themeDoc.querySelector('style[x-libra-theme-style="theme-layout-stealth"]')?.textContent || '';
        const makeLiveItemNode = (opts = {}) => {
            const cls = new Set();
            const itemNode = {
                classList: {
                    add: (...n) => n.forEach(c => cls.add(c)),
                    remove: (...n) => n.forEach(c => cls.delete(c)),
                    contains: (c) => cls.has(c),
                },
                dataset: {},
                getAttribute: () => null,
                closest: () => itemNode,
                querySelector: () => null,
            };
            const target = {
                type: opts.type || 'range',
                tagName: opts.tagName || 'INPUT',
                value: String(opts.value ?? ''),
                checked: Boolean(opts.checked),
                min: '13',
                max: '21',
                dataset: { path: opts.path },
                getAttribute: (k) => (k === 'data-ext-change' ? 'ts-field' : (k === 'data-path' ? opts.path : null)),
                closest: (sel) => {
                    if (sel === '[data-ts-live-item]') return itemNode;
                    if (sel === '[data-ext-gauge-box]') return itemNode;
                    if (sel === '[data-ext-change]') return target;
                    if (sel === '.is-ts-peek-active') return cls.has('is-ts-peek-active') ? itemNode : null;
                    return null;
                },
            };
            return { itemNode, cls, target };
        };

        // Dragging font size slider enters transparent peek mode & updates CSS live
        const fsMock = makeLiveItemNode({ type: 'range', tagName: 'INPUT', path: 'theme.fontSize', value: 19 });
        await overlay.dispatch('input', { target: fsMock.target });
        assert.ok(overlay.classList.contains('is-ts-peek'), 'range input activates transparent peek mode');
        assert.ok(fsMock.cls.has('is-ts-peek-active'), 'active slider stays visible during peek');
        await waitFor(() => styleCssText().includes('font-size: 19px !important'), 1000, 'range input updates chat CSS immediately');

        // Releasing pointer exits peek mode cleanly
        await overlay.dispatch('pointerdown', { target: fsMock.target });
        await themeDoc.dispatch('pointerup', {});
        await waitFor(() => !overlay.classList.contains('is-ts-peek'), 1200, 'pointerup restores overlay opacity');

        // Toggling zenMode checkbox updates live CSS & activates peek without tearing down overlay
        const zenMock = makeLiveItemNode({ type: 'checkbox', tagName: 'INPUT', path: 'layout.zenMode', checked: true });
        await overlay.dispatch('change', { target: zenMock.target });
        assert.ok(styleCssText().includes('.rs-sidebar { display: none !important; }'), 'zenMode change updates CSS');
        assert.ok(overlay.classList.contains('is-ts-peek') && zenMock.cls.has('is-ts-peek-active'), 'placement toggle shows live peek preview without wiping DOM');

        // 5) Font switching injects @import/@font-face webfonts, updates descendant CSS & works on original preset
        const rootWebfontText = () => themeDoc.querySelector('style[x-libra-theme-style="webfonts"]')?.textContent || '';
        const pluginWebfontText = () => themeDoc.getElementById('libra-theme-webfonts')?.textContent || '';
        assert.ok(overlay.innerHTML.includes('data-ts-font-preview="1"'), 'live font preview rendered in style tab');

        const gothicMock = makeLiveItemNode({ type: 'select-one', tagName: 'SELECT', path: 'theme.fontFamily', value: 'book-gothic' });
        await overlay.dispatch('change', { target: gothicMock.target });
        await waitFor(() => rootWebfontText().includes('nanum-square-neo.css'), 1000, 'NanumSquareNeo @import webfont injected');
        assert.ok(rootWebfontText().includes("@import url('https://hangeul.pstatic.net/hangeul_static/css/nanum-square-neo.css');"), 'NanumSquareNeo @import rule emitted');
        assert.ok(pluginWebfontText().includes('nanum-square-neo.css'), 'plugin webfont style synced for preview/book');
        assert.ok(styleCssText().includes('--risu-font-family: "NanumSquareNeo"'), '--risu-font-family CSS variable updated');
        assert.ok(styleCssText().includes('body .chattext') && styleCssText().includes('font-family: inherit !important;'), 'broadened chattext & descendant inheritance rules emitted');

        const ridiMock = makeLiveItemNode({ type: 'select-one', tagName: 'SELECT', path: 'theme.fontFamily', value: 'epub-serif' });
        await overlay.dispatch('change', { target: ridiMock.target });
        await waitFor(() => rootWebfontText().includes('RIDIBatang.woff'), 1000, 'RIDIBatang @font-face injected');
        const combinedWf = rootWebfontText();
        assert.ok(combinedWf.includes('fonts.googleapis.com/css2?family=Gowun+Batang') && combinedWf.includes('@font-face') && combinedWf.includes('RIDIBatang.woff'), 'active @import and @font-face both present');
        assert.ok(combinedWf.indexOf('@import') < combinedWf.indexOf('@font-face'), 'CSS @import placed before @font-face');

        // Switching font while using 'original' (useNativeDefault) preset still applies font rules
        await api.setPreset('original');
        await overlay.dispatch('change', { target: ridiMock.target });
        await waitFor(() => styleCssText().includes('RIDIBatang') && styleCssText().includes('--risu-font-family'), 1000, 'font override applies even on original preset');

        // Unloading removes both root webfonts and plugin webfont tags cleanly
        host.unload('libra_theme_studio');
        await waitFor(() => !themeDoc.querySelector('style[x-libra-theme-style="webfonts"]') && !themeDoc.getElementById('libra-theme-webfonts'), 2000, 'webfonts cleaned up on unload');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('81. Leave WM compatibility: detects WM/WM_SLIM markers, @wm/@아라야 OOC triggers, protects statusdata in sync, and surfaces Hub preset & prompt badge', async () => {
        const host = configuredHost();
        const L = await bootCore(host);

        // 1) detectLeavePromptCompat across WM, WM_SLIM, generic Leave, and neutral prompts
        const dWm = L.DbMemoryEngine.detectLeavePromptCompat([
            { role: 'system', content: '[LEAVE ENGINE — OUTPUT CONTRACT & BASE QUALITY FLOOR]\n[LEAVE_COMPAT_MODE:WM]\n<statusdata>' }
        ]);
        assert.strictEqual(dWm.detected, true);
        assert.strictEqual(dWm.wmMode, true);
        assert.strictEqual(dWm.wmSlim, false);
        assert.strictEqual(dWm.label, 'WM');

        const dSlim = L.DbMemoryEngine.detectLeavePromptCompat([
            { role: 'system', content: '[LEAVE ENGINE — OUTPUT CONTRACT & BASE QUALITY FLOOR]\n[LEAVE_COMPAT_MODE:WM_SLIM]' }
        ]);
        assert.strictEqual(dSlim.detected, true);
        assert.strictEqual(dSlim.wmMode, true);
        assert.strictEqual(dSlim.wmSlim, true);
        assert.strictEqual(dSlim.label, 'WM 슬림');

        const dOther = L.DbMemoryEngine.detectLeavePromptCompat([
            { role: 'system', content: 'Standard system prompt without Leave headers.' }
        ]);
        assert.strictEqual(dOther.detected, false);
        assert.strictEqual(dOther.wmMode, false);

        // 2) OOC triggers: @wm and @아라야
        const oocWm = L.OOC.parseRequest([{ role: 'user', content: '@wm 지금 세령 어디 있어?' }]);
        assert.strictEqual(oocWm.active, true);
        assert.strictEqual(oocWm.queryTriggered, true);
        assert.strictEqual(oocWm.targets.memory, true);
        assert.strictEqual(oocWm.targets.all, true);
        assert.strictEqual(oocWm.queryText, '지금 세령 어디 있어?');

        const oocAraya = L.OOC.parseRequest([{ role: 'user', content: '@아라야 지난 약속 확인' }]);
        assert.strictEqual(oocAraya.queryTriggered, true);
        assert.strictEqual(oocAraya.targets.memory, true);

        // 3) leaveCompatMode config normalization
        await L.Config.update({ memory: { leaveCompatMode: 'invalid-mode' } });
        assert.strictEqual(L.Config.get().memory.leaveCompatMode, 'auto');
        await L.Config.update({ memory: { leaveCompatMode: 'wm' } });
        assert.strictEqual(L.Config.get().memory.leaveCompatMode, 'wm');

        // 4) Hub UI renders leaveCompatMode + 1-click apply-leave-wm-compat restores statusdata protection & compat defaults
        await L.Config.update({
            memory: {
                leaveCompatMode: 'off',
                postReconcileFooter: false,
                oocAutoSilence: false,
                cleanContextPackets: false,
                sourceIgnoreTags: ['think', 'lb-xnai']
            }
        });
        await L.GUI.open('memory');
        await L._internal.LibraGUI._act('mem-settings-toggle');
        const root = L._internal.LibraGUI._root();
        assert.ok(root.innerHTML.includes('memory.leaveCompatMode'), 'Hub renders leaveCompatMode select');
        assert.ok(root.innerHTML.includes('data-action="apply-leave-wm-compat"'), 'Hub renders 1-click Leave WM compat button');

        await L._internal.LibraGUI._act('apply-leave-wm-compat');
        const cfgAfter = L.Config.get().memory;
        assert.strictEqual(cfgAfter.leaveCompatMode, 'auto');
        assert.strictEqual(cfgAfter.postReconcileFooter, true);
        assert.strictEqual(cfgAfter.oocAutoSilence, true);
        assert.strictEqual(cfgAfter.cleanContextPackets, true);
        assert.ok(cfgAfter.sourceIgnoreTags.includes('statusdata'), 'statusdata restored in sourceIgnoreTags');

        // 5) beforeRequest detects WM_SLIM + removes statusdata from live chat sync even if user removed statusdata tag, and surfaces badge in Prompt viewer
        await L.Config.update({ memory: { sourceIgnoreTags: ['think'] } });
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'wm-u-1', data: '세령이 창문을 연다.' },
            { role: 'char', chatId: 'wm-a-1', data: '바람이 방으로 스며들었다.\n<statusdata>\n📖 Leave HUD · 2026.05.15\n• 현장: 세령\n</statusdata>' },
            { role: 'user', chatId: 'wm-u-2', data: '세령에게 차를 건넨다.' }
        ];
        await host.runBeforeRequest([
            { role: 'system', content: '[LEAVE ENGINE — OUTPUT CONTRACT & BASE QUALITY FLOOR]\n[LEAVE_COMPAT_MODE:WM_SLIM]' },
            { role: 'user', content: '세령이 창문을 연다.' },
            { role: 'assistant', content: '바람이 방으로 스며들었다.' },
            { role: 'user', content: '세령에게 차를 건넨다.' }
        ], 'model');

        const snap = L.Prompt.getLast();
        assert.ok(snap?.leaveCompat?.active && snap?.leaveCompat?.wmSlim, 'lastInjection captured WM_SLIM compat state');
        await L.GUI.open('prompt');
        assert.ok(L._internal.LibraGUI._root().innerHTML.includes('Leave WM 슬림'), 'Prompt viewer shows Leave WM 슬림 badge');

        const scope = await L.Memory.resolveScope(false);
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
        const recs = L.DbMemoryEngine.getActiveRecords(store);
        assert.ok(recs.length >= 1 && !String(recs[0].cleanA || '').includes('Leave HUD'), 'statusdata stripped automatically under Leave WM auto-compat');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('82. Sub-plugin budget starvation fix: calibrated Korean tokens, legacy 3000 upgrade & Core block preservation', async () => {
        // 1) Legacy v4.0 promptBudgetTokens=3000 (even after budgetUpgradedV1) auto-upgrades via budgetUpgradedV2
        const hostMig = createRisuHost();
        hostMig.storageMap.set('LIBRA_Core_Config_v4', JSON.stringify({
            useLLM: true,
            memory: { enabled: true, recallBudgetChars: 3000 },
            extensions: { promptBudgetTokens: 3000, hookTimeoutMs: 1500 },
            setup: { completed: true, budgetUpgradedV1: true }
        }));
        const LMig = await bootCore(hostMig);
        assert.strictEqual(LMig._internal.CORE_CONFIG.extensions.promptBudgetTokens, 20000, 'legacy 3000 tokens auto-upgraded to 20000');
        assert.strictEqual(LMig._internal.CORE_CONFIG.memory.recallBudgetChars, 20000, 'legacy 3000 recall chars auto-upgraded to 20000');

        // 2) Korean token estimation is ~1x instead of ~2.3x over-inflation
        const koSample = '세령은 1302호 거실 바닥에서 천천히 숨을 고르며 창밖 바람 소리를 들었다.';
        const tok = LMig._internal.RequestPipeline.selectExtensionContributions([
            { extensionId: 'test.tok', key: 'test.tok:1', mustInclude: false, priority: 'required', relevance: 1, weightBoost: 0, text: koSample }
        ], 99999).usedTokens;
        assert.ok(tok <= Math.ceil(koSample.length * 1.15) && tok >= Math.floor(koSample.length * 0.65), `Korean token estimate calibrated (got ${tok} for ${koSample.length} chars)`);

        // 3) Full 3-Core integration: Entity + Story + World
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(STORY);
        host.install(WORLD);
        await waitFor(() => ['libra.entity.core', 'libra.story.author', 'libra.world.core'].every(id => linkedIds(host).includes(id)), 6000, 'all 3 core extensions linked');

        // Seed realistic Korean turn history & trigger Story/Entity/World sync
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 's82-u1', data: '세령이 1302호 거실 창밖 바람 소리를 들으며 시간을 확인한다.' },
            { role: 'char', chatId: 's82-a1', data: '세령은 차가운 타일 위에서 고개를 들어 시계를 보았다. 오후 여섯 시 케이크 픽업과 여덟 시 유혜연과의 저녁 약속이 남아 있다.' },
            { role: 'user', chatId: 's82-u2', data: '푸딩이 조용히 담요를 어깨에 걸쳐 준다.' }
        ];
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        await saApi.whenIdle(15000);
        await ecApi.whenIdle(15000);
        await wcApi.whenIdle?.(15000);

        // Seed rich Korean Entity Core character + Story Author plan/director
        await ecApi.addEntity('chat-main-01', {
            name: '세령',
            location: '1302호 거실 바닥',
            mood: '항변을 포기함, 화도 서러움도 없이 다 빠져나간 얇은 목소리',
            health: '손끝이 벌겋게 부어 있음',
            coreMind: '푸딩에게서 몸과 언니를 지키고 오늘 선을 긋는 것'
        });
        await ecApi.editEntity('chat-main-01', '세령', {
            coreMind: '푸딩에게서 몸과 언니를 지키고 오늘 선을 긋는 것',
            custom: { 일정: '18시 케이크 픽업, 20시 유혜연 저녁 약속', 복장: '전라 상태' }
        });
        await saApi.replan('chat-main-01');
        await saApi.whenIdle(15000);

        // With default 20,000 token budget, ALL core blocks inject cleanly without skips or mid-word truncation
        const outDefault = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'user', content: '세령에게 시간을 알려 준다.' }
        ], 'model');
        const snapDefault = L.Prompt.getLast();
        assert.strictEqual(snapDefault.skipped.filter(s => s.reason === 'budget').length, 0, `no budget skips under default 20k budget: ${JSON.stringify(snapDefault.skipped)}`);
        for (const reqLabel of ['entityCoreArchive', 'entityCoreLive', 'storyAuthorPlan', 'storyDirector']) {
            assert.ok(snapDefault.extensions.some(e => e.label === reqLabel), `default budget includes ${reqLabel}`);
        }

        // Even under a constrained 3,500-token budget, required Core blocks survive gracefully without 100% drop
        await L.Config.update({ extensions: { promptBudgetTokens: 3500 } });
        const outTight = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'user', content: '세령에게 1302호 창문을 닫겠다고 말한다.' }
        ], 'model');
        const snapTight = L.Prompt.getLast();
        for (const reqLabel of ['entityCoreArchive', 'entityCoreLive', 'storyAuthorPlan', 'storyDirector']) {
            assert.ok(snapTight.extensions.some(e => e.label === reqLabel), `tight 3500 budget still preserves ${reqLabel}: skipped=${JSON.stringify(snapTight.skipped)}`);
        }
        const combinedTight = outTight.map(m => String(m.content || '')).join('\n\n');
        assert.ok(combinedTight.includes('[Story Author Plan]') && combinedTight.includes('[Director]'), 'Story Author plan & director present in prompt');
        assert.ok(combinedTight.includes('[Entity Core Archive]') && combinedTight.includes('[Entity Core Live]'), 'Entity Core archive & live present in prompt');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('83. RisuMote-aligned CBS & Regex parity: core evalLightCbs + Theme Studio evalBookCBS & display sort', async () => {
        const host = configuredHost();
        host.dbState.modules = [
            {
                id: 'mod-regex-active',
                name: 'Active Regex Mod',
                regex: [
                    { comment: 'mod-mid', in: 'foo', out: 'MID', type: 'editdisplay', ableFlag: true, flag: '<order 5>g' },
                    { comment: 'mod-at-skip', in: 'bar', out: '@@hidden', type: 'editdisplay', ableFlag: true, flag: 'g' }
                ]
            }
        ];
        host.dbState.enabledModules = ['mod-regex-active'];
        host.mockChar.customscript = [
            { comment: 'char-top', in: 'TOKEN', out: 'TOP', type: 'editdisplay', ableFlag: true, flag: '<move_top><order -5>g' },
            { comment: 'char-bot', in: 'TOKEN', out: 'BOT', type: 'editdisplay', ableFlag: true, flag: '<move_bottom><order 99>g' },
            { comment: 'char-norm-high', in: 'TOKEN', out: 'HIGH', type: 'editdisplay', ableFlag: true, flag: '<order 20>g' }
        ];

        const L = await bootCore(host);
        host.install(THEME);
        await waitFor(() => linkedIds(host).includes('libra.theme.studio'), 6000, 'theme linked');

        // 1) Core evalLightCbs nested blocks, vis/tis, #each, #func/call, #escape, #pure, calc & array/dict/math
        const coreCbs = L.DbMemoryEngine.evalLightCbs;
        const coreCtx = { chatVars: { $mood: 'happy', $items: '["x","y"]', $dict: '{"hp":42}' }, globalVars: { toggle_mode: 'pro' } };
        const nestedSrc = '{{#if 1}}OUTER:{{#when mood::vis::sad}}NO{{:elseif mood::vis::happy::and::mode::tis::pro}}INNER:{{calc::(10+5)*2-4/2}}{{:else}}ELSE{{/when}}{{/if}}';
        assert.strictEqual(coreCbs(nestedSrc, coreCtx), 'OUTER:INNER:28', 'Core evalLightCbs handles nested #if/#when/:elseif/vis/tis/calc');
        const funcEachSrc = '{{#func wrap}}[{{arg::0}}:{{arg::1}}]{{/func}}{{#each {{getvar::items}} item}}{{call::wrap::{{slot::item}}::{{array_length::{{getvar::items}}}}}}{{/each}}|{{dictelement::{{getvar::dict}}::hp}}|{{#escape}}{{raw_keep}}{{/escape}}|{{#pure}}{{upper::hi}}{{/pure}}';
        assert.strictEqual(coreCbs(funcEachSrc, coreCtx), '[x:2][y:2]|42|{{raw_keep}}|HI', 'Core evalLightCbs handles #func/call/#each/dictelement/#escape/#pure');

        // 2) Theme Studio evalBookCBS ($scriptstate, vis/tis, nested headers, #each/#func/calc, {{raw::...}} protection) + display sort/@@ skip
        const tsApi = host.sandboxOf('libra_theme_studio').LIBRA_ThemeStudioAPI;
        const bookVars = tsApi.normalizeBookScriptVars({ $hp: '12', $arr: '["1","2"]' });
        const bookCtx = { vars: bookVars, globalVars: { toggle_hud: '1' }, userName: '유저', charName: '세령' };
        const bookSrc = '{{#when {{getvar::hp}}::>=::10::and::hud::tis::1}}HP={{calc::{{getvar::hp}}+8}}{{/when}}|{{#each {{getvar::arr}} n}}({{slot::n}}){{/each}}|{{raw::keep_me}}';
        assert.strictEqual(tsApi.evalBookCBS(bookSrc, bookCtx), 'HP=20|(1)(2)|{{raw::keep_me}}', 'Theme Studio evalBookCBS handles nested header macro, >=, tis, calc, #each & {{raw::}}');

        const sortedScripts = plain(tsApi.collectBookDisplayScripts({}, host.dbState.modules, host.mockChar));
        assert.deepStrictEqual(
            sortedScripts.map(s => s.comment),
            ['char-top', 'char-norm-high', 'mod-mid', 'mod-at-skip', 'char-bot'],
            'collectBookDisplayScripts sorts <move_top> -> desc <order> -> <move_bottom>'
        );
        const rxOut = tsApi.applyBookDisplayRegex('TOKEN bar', { displayScripts: sortedScripts, vars: {} });
        assert.strictEqual(rxOut, 'TOP bar', 'applyBookDisplayRegex applies sorted order and skips @@ output scripts');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('84. Prompt audit fixes: Story Author NPC-only sweet spot, Entity Core Readings/object/goals, World Core genre/region, Core HOOKS/ARCS order', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성, 20대' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(STORY);
        host.install(ENTITY);
        host.install(WORLD);
        await waitFor(() => ['libra.story.author', 'libra.entity.core', 'libra.world.core'].every(id => linkedIds(host).includes(id)), 6000, '3 core extensions linked');

        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;

        // 1) Story Author + Director universal RP/Novel NPC-only sweet spot
        const cleanPlan = plain(saApi.sanitizePlanForNpcOnly({
            narrativeGoal: '세령의 경계가 어떤 값을 치르는지 드러낸다',
            focusCharacters: ['세령', '푸딩'],
            nextBeats: [
                '푸딩이 발목을 잡은 채 "여섯 시까지예요"라고 말한다',
                '푸딩이 세령의 다리를 내려놓는다. 씻고 싶다는 의사를 수용해 삽입하지 않고 물러난다',
                '세령의 들린 다리를 잡은 푸딩이 삽입 상태에서 움직임을 멈추고 \'여섯 시까지예요\'라고 대답한다',
                '세령이 발목에 닿은 손을 보지 않고 천장을 본 채 답한다',
                '세령이 푸딩에게 시선을 돌리지 않은 채 여섯 시 약속을 언급한다',
                '푸딩이 입력한 직후 세령이 한 박자 늦게 시선을 내린다',
                '(선택) 푸딩이 침대에 무릎을 올리고 옆에 눕는다'
            ],
            payoffCandidates: [
                '세령이 \'씻고 싶어요\'라고 답하고 푸딩이 몸을 떼는 첫 양보',
                '유혜연과의 20시 약속 전 세령이 홀로 18시 케이크를 챙긴다'
            ]
        }, '푸딩', 'ko'));
        assert.deepStrictEqual(cleanPlan.focusCharacters, ['세령'], 'persona excluded from Story Author focusCharacters');
        assert.deepStrictEqual(cleanPlan.nextBeats, [
            '세령이 발목에 닿은 손을 보지 않고 천장을 본 채 답한다',
            '세령이 푸딩에게 시선을 돌리지 않은 채 여섯 시 약속을 언급한다',
            '푸딩이 입력한 직후 세령이 한 박자 늦게 시선을 내린다'
        ], 'all persona-scripted beats stripped while NPC beats and past-input anchor kept');
        assert.deepStrictEqual(cleanPlan.payoffCandidates, ['유혜연과의 20시 약속 전 세령이 홀로 18시 케이크를 챙긴다'], 'mid-clause persona payoff stripped');

        const cleanDir = plain(saApi.sanitizeDirectiveForNpcOnly({
            focusCharacters: ['푸딩', '세령'],
            sceneMandate: '세령의 들린 다리를 잡은 푸딩이 삽입 상태에서 움직임을 멈추고 \'여섯 시까지예요\'라고 대답한다',
            requiredOutcomes: [
                '푸딩이 "여섯 시까지예요"라고 시간을 확정한다',
                '세령이 담요를 쥔 채 흔들림을 억누른다'
            ],
            stagingInstructions: [
                '침대 위 시트가 젖어 있는 상태를 유지하고, 푸딩이 무릎을 올릴 때 생기는 침대 스프링의 울림',
                '욕실 문 틈으로 새는 차가운 공기와 타일 바닥의 물기'
            ],
            dialogueInstructions: [
                '푸딩의 "여섯 시까지예요"는 단정적으로 끊는다',
                '세령의 어조는 평평하게 유지하되 사용자 페르소나의 선택 영역은 침범하지 않는다'
            ],
            pacingInstructions: [
                '푸딩의 움직임 정지와 \'여섯 시까지예요\' 발화 뒤 한 박자 정적을 둔다',
                '세령의 호흡 정리로 장면 전환을 준비한다'
            ],
            emphasis: [
                '푸딩의 \'그럼 씻어요\'',
                '세령의 젖은 손끝과 고른 시선'
            ],
            endingRequirement: '푸딩이 몸을 떼며 장면을 닫는다'
        }, '푸딩', 'ko'));
        assert.deepStrictEqual(cleanDir.focusCharacters, ['세령'], 'persona excluded from Director focusCharacters');
        assert.ok(!cleanDir.sceneMandate.includes('푸딩이'), 'persona-scripted sceneMandate replaced');
        assert.deepStrictEqual(cleanDir.requiredOutcomes, ['세령이 담요를 쥔 채 흔들림을 억누른다']);
        assert.deepStrictEqual(cleanDir.stagingInstructions, ['욕실 문 틈으로 새는 차가운 공기와 타일 바닥의 물기']);
        assert.strictEqual(cleanDir.dialogueInstructions.length, 1, 'persona dialogue scripting stripped, guardrail kept');
        assert.deepStrictEqual(cleanDir.pacingInstructions, ['세령의 호흡 정리로 장면 전환을 준비한다']);
        assert.deepStrictEqual(cleanDir.emphasis, ['세령의 젖은 손끝과 고른 시선']);
        assert.ok(!cleanDir.endingRequirement.includes('푸딩이'), 'persona-scripted endingRequirement replaced cleanly');

        // Story Ledger Hints skips bare actor arrows and broken unclosed quotes
        const S = 'chat-audit-84';
        await ecApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                userText: '여섯 시가 되면 나가겠다고 말한다.',
                assistantText: '세령은 창밖을 바라보며 조용히 고개를 끄덕였다. 내용이 분명했다.',
                packet: {
                    s: '세령이 여섯 시 귀가 원칙을 확인했다.',
                    loc: '세령의 집 (현관, 거실)',
                    cast: ['세령'],
                    axes: {
                        N: [{ key: '세령 -> 푸딩', text: '세령이 여섯 시 전까지 혼자 준비하겠다고 통보했다.' }],
                        W: [{ key: '1302호 거실', text: '볕이 유리에 걸리고 방 안이 밝다' }]
                    }
                }
            }
        });
        await saApi.whenIdle(5000);

        // 2) Entity Core: sceneHead object -> string, no conflicting Readings intimacy gauge, clean sentence dynamic snippet, 2-pass goal prune
        assert.strictEqual(ecApi.sceneHeadTextOf({ loc: '1302호 침실', time: '12:28', s: '대치 상태' }), '1302호 침실 · 12:28 · 대치 상태');
        assert.strictEqual(ecApi.sceneHeadTextOf('[object Object]'), '');
        const dyn = {};
        const worldRes = plain(ecApi.analyzeWorldDynamics(
            { turnIdx: 3, userText: '여섯 시까지.', assistantText: '그녀는 멈춘 게 아니라 버티는 쪽을 포기한 것이었다. 예정 1일 내 기한이 남아 있다.' },
            { gauges: { worldDynamics: [] } }
        ));
        assert.ok(!worldRes.length || !worldRes[0].body.startsWith('만둔') && !worldRes[0].body.startsWith('댄 '), `World dynamic snippet clean: ${JSON.stringify(worldRes)}`);
        const pruned = plain(ecApi.pruneSupersededGoals(['푸딩과 홍대에 가기로 함', '홍대 외출을 취소함']));
        assert.deepStrictEqual(pruned, ['홍대 외출을 취소함'], '2-pass pruneSupersededGoals drops cancelled Hongdae goal regardless of ordering');
        const prunedCompound = plain(ecApi.pruneSupersededGoals([
            '푸딩과 홍대에 가기로 함; 18시 케이크를 픽업해야 함',
            '오후 홍대 외출을 취소했고, 20시 유혜연 약속을 지킴'
        ]));
        assert.deepStrictEqual(
            prunedCompound,
            ['18시 케이크를 픽업해야 함', '오후 홍대 외출을 취소했고, 20시 유혜연 약속을 지킴'],
            'pruneSupersededGoals splits compound semicolon goals and scopes cancellation cleanly'
        );

        // Intimacy conflict guard in previewPrompt (Live has 세령 intimacy -> Readings skips 세령 정사 게이지)
        await ecApi.setGauge(S, 'intimacy', '세령', { gender: 'female', excitement: 45, lubrication: 50, climax: 25, libido: 35 });
        await ecApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't2', turnIdx: 2,
                userText: '어깨를 감싼다.',
                assistantText: '세령의 숨이 가빠졌다.',
                packet: { s: '근접 대치', loc: '1302호 침실', cast: ['세령'], axes: { E: [] } }
            }
        });
        const ecPrev = plain(await ecApi.previewPrompt(S, '세령에게 다가간다'));
        assert.ok(ecPrev.live.includes('Intimacy Live:'), 'Entity Core Live shows active intimacy');
        assert.ok(!/세령 · 정사 게이지/.test(ecPrev.readingsLive), `Readings omits duplicate 정사 게이지 when Live already outputs intimacy: ${ecPrev.readingsLive}`);

        // 3) World Core: no Korean '용' or English 'herself' fantasy leak, paren-safe splitLocation, transient paren dedup & ambient light replace
        await wcApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'w1', turnIdx: 1,
                userText: '조용한 거실 내용을 수용하고 이용했다. She kept to herself.',
                assistantText: '방 안의 조명이 켜졌고 세령은 의자를 정리했다.',
                packet: { loc: '세령의 집 (현관, 거실)', axes: { W: [{ key: '1302호 거실', text: '흐린 볕이 유리에 걸려 방이 어둡다' }] } }
            }
        });
        await wcApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'w2', turnIdx: 2,
                userText: '방으로 옮겼다.',
                assistantText: '형광등 불빛이 켜졌다.',
                packet: { loc: '1302호 문 앞(문 반쯤 열림)', axes: { W: [{ key: '1302호 침실', text: '형광등 하나만 켜져 밝게 비춘다' }] } }
            }
        });
        await wcApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'w3', turnIdx: 3,
                userText: '거실로 들어갔다.',
                assistantText: '방으로 돌아왔다.',
                packet: { loc: '1302호 거실', axes: { W: [] } }
            }
        });
        await wcApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'w4', turnIdx: 4,
                userText: '다시 문 앞을 살핀다.',
                assistantText: '복도는 조용했다.',
                packet: { loc: '1302호 문 앞', axes: { W: [] } }
            }
        });
        await wcApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'w5', turnIdx: 5,
                userText: '부엌으로 걸어간다.',
                assistantText: '부엌 불을 켰다.',
                packet: { loc: '1302호 거실 > 부엌 → 푸딩 1301호 귀가', axes: { W: [] } }
            }
        });
        const wcState = plain(await wcApi.getState(S));
        assert.strictEqual(wcState.genre.weights.fantasy || 0, 0, `Korean 조용/내용 and English herself must NOT trigger fantasy genre: ${JSON.stringify(wcState.genre)}`);
        assert.ok(wcState.regions['부엌'] && !wcState.regions['부엌 푸딩 1301호 귀가'], `Movement-arrow stripped to clean region '부엌': ${JSON.stringify(Object.keys(wcState.regions))}`);
        assert.ok(wcState.regions['세령의 집 현관 거실'] && !Object.keys(wcState.regions).some(k => /[()]/.test(wcState.regions[k].name) && wcState.regions[k].name.split('(').length !== wcState.regions[k].name.split(')').length), `Balanced paren location: ${JSON.stringify(Object.keys(wcState.regions))}`);
        assert.ok(wcState.regions['1302호 문 앞'] && wcState.regions['1302호 문 앞'].visits === 2 && !wcState.regions['1302호 문 앞 문 반쯤 열림'], `Transient door state paren stripped and merged into 1302호 문 앞: ${JSON.stringify(wcState.regions)}`);
        const lightConds = wcState.rules.filter(r => r.kind === 'condition' && /유리|형광등/.test(r.text));
        assert.strictEqual(lightConds.length, 1, `Newer 1302호 침실 light replaces older 1302호 거실 light: ${JSON.stringify(lightConds)}`);
        assert.ok(lightConds[0].text.includes('형광등'), `Expected newer light kept: ${JSON.stringify(lightConds)}`);

        // Legacy World Core genre v2 migration clears stale pre-fix fantasy weights on load
        const legacyGenreScope = 'chat-legacy-genre-84';
        host.storageMap.set(`libra:ext:v2:libra.world.core:${legacyGenreScope}:state`, JSON.stringify({
            version: 1,
            scopeId: legacyGenreScope,
            genre: { weights: { fantasy: 5, romance: 2 }, updatedTurn: 50 },
            meta: { lastTurnIdx: 50 },
            rules: [{ kind: 'rule', subject: '1302호', text: '창밖에 볕이 들고 조용한 방', turnIdx: 50, firstSeen: 50, hits: 1 }]
        }));
        const migratedWcState = plain(await wcApi.getState(legacyGenreScope));
        assert.strictEqual(migratedWcState.genre.v, 2, 'World Core genre migrated to v2 on load');
        assert.strictEqual(migratedWcState.genre.weights.fantasy || 0, 0, `Legacy false fantasy cleared on v2 migration: ${JSON.stringify(migratedWcState.genre)}`);

        // 4) Core: [STORY ARCS] chronological order & [OPEN HOOKS] deduplicated key prefix
        const scope84 = await L.DbMemoryEngine.resolveCurrentChatScope(true);
        const store = await L.DbMemoryEngine.loadChatStore(scope84.chatKey, scope84.rawScopeId);
        store.episodesById.set('ep4', { id: 'ep4', seq: 4, startTurnIdx: 40, endTurnIdx: 50, turnIds: ['h84'], timeRange: '2026-11-07 21:48 ~ 2026-11-08 11:21', origin: 'live', packet: { s: '네 번째 아크' } });
        store.episodesById.set('ep5', { id: 'ep5', seq: 5, startTurnIdx: 10, endTurnIdx: 25, turnIds: ['h84'], timeRange: '2026-11-05 22:18 ~ 2026-11-07 21:37', origin: 'live', packet: { s: '다섯 번째 아크(더 과거)' } });
        store.episodesById.set('ep6', { id: 'ep6', seq: 6, startTurnIdx: 51, endTurnIdx: 60, turnIds: ['h84'], timeRange: '2026-11-08 11:25 ~ 2026-11-08 12:20', origin: 'live', packet: { s: '여섯 번째 아크' } });
        store.recordsById.set('h84', {
            id: 'h84', turnIdx: 52, origin: 'live', ts: Date.now(), role: 'turn',
            cleanU: '끝 시점을 묻는다.', cleanA: '여섯 시라고 답한다.',
            packet: { s: '시간 확정', loc: '1302호', cast: ['세령'], axes: { P: [{ key: "푸딩이 '시작'의 끝 시점을 정해 세령에게", text: "푸딩이 '시작'의 끝 시점을 정해 세령에게 제시해야 함" }] } }
        });
        if (!store.manifest.activeChain.includes('h84')) store.manifest.activeChain.push('h84');
        const builtPrompt = await L.DbMemoryEngine.buildRecallContext(store, [], { cfg: L._internal.CORE_CONFIG, queryText: '지금 몇 시인가요', excludeRecentTurns: 0 });
        const fullMemText = `${builtPrompt.staticBlock}\n\n${builtPrompt.dynamicBlock}`;
        const arcsIdx5 = fullMemText.indexOf('[EP5');
        const arcsIdx4 = fullMemText.indexOf('[EP4');
        const arcsIdx6 = fullMemText.indexOf('[EP6');
        assert.ok(arcsIdx5 > 0 && arcsIdx5 < arcsIdx4 && arcsIdx4 < arcsIdx6, `STORY ARCS sorted chronologically (EP5 11-05 -> EP4 11-07 -> EP6 11-08): ${fullMemText.slice(arcsIdx5, arcsIdx6 + 30)}`);
        assert.ok(fullMemText.includes('[OPEN HOOKS]') && !fullMemText.includes("푸딩이 '시작'의 끝 시점을 정해 세령에게: 푸딩이"), 'OPEN HOOKS removes duplicate truncated key prefix');
        assert.ok(fullMemText.includes("푸딩이 '시작'의 끝 시점을 정해 세령에게 제시해야 함"));
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('85. GUI CSS performance & zero-FOUC style hoisting', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(OOC);
        await waitFor(() => linkedIds(host).includes('libra.ooc.assistant'), 6000, 'ooc assistant linked');

        // 1) Core Hub stylesheet avoids expensive backdrop-filter blur and uses containment + content-visibility
        await L._internal.LibraGUI.open({ page: 'home' });
        const coreDoc = host.plugins.get(CORE_NAME).doc;
        const rootStyle = coreDoc.getElementById('libra-root-style')?.textContent || '';
        assert.ok(rootStyle.includes('contain:layout style paint') && rootStyle.includes('contain:layout style'), 'Hub root and main enforce CSS containment');
        assert.ok(rootStyle.includes('content-visibility:auto'), 'long lists use content-visibility:auto');
        assert.ok(!rootStyle.includes('backdrop-filter'), 'Hub CSS removes backdrop-filter compositor bottleneck');

        // 2) Extension App Shell (via LibraLink) hoists APP_SHELL_CSS and extension <style> once into doc.head
        const ui = await kernelOf(host).openUiApp('libra.ooc.assistant', { scopeId: 'chat-main-01' });
        assert.strictEqual(ui.ok, true);
        const oocDoc = host.plugins.get('libra_ooc_assistant').doc;
        const overlay = oocDoc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay && !overlay.innerHTML.includes('<style'), 'overlay body contains zero inline <style> tags');
        const shellStyleEl = oocDoc.getElementById('libra-app-shell-style');
        const extStyleEl = oocDoc.getElementById('libra-ext-style-libra-ooc-assistant');
        assert.ok(shellStyleEl && extStyleEl, 'both app-shell and extension styles are hoisted into doc.head');
        const shellCss = shellStyleEl.textContent || '';
        assert.ok(!shellCss.includes('backdrop-filter') && shellCss.includes('contain:layout style'), 'App Shell avoids backdrop-filter and sets containment');
        assert.ok(shellCss.includes('transform:translateX(300%)') && !/ext-live-slide\{[^}]*left:100%/.test(shellCss), 'live progress bar animates transform instead of layout left');

        // Switching tabs reuses the exact same <style> nodes in head without appending duplicates or inline <style>
        await overlay.dispatch('click', { target: { closest: sel => (sel === '[data-ext-tab]' ? { getAttribute: () => 'pins', dataset: {} } : null) } });
        assert.strictEqual(oocDoc.getElementById('libra-app-shell-style'), shellStyleEl, 'app-shell <style> node is reused across tab switches');
        assert.strictEqual(oocDoc.getElementById('libra-ext-style-libra-ooc-assistant'), extStyleEl, 'extension <style> node is reused across tab switches');
        assert.ok(!overlay.innerHTML.includes('<style'), 'overlay stays free of inline <style> after re-render');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('86. Entity Core: unified menstrual cycle/period gauge, menstrual & body-symptom lore behavior simulation, and conflict-free auto-cards', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-86', name: '준호', personaPrompt: '성별: 남성. 이름: 준호.' }];
        host.dbState.selectedPersona = 0;
        host.mockChar.lorebook = [
            { comment: '세령 설정', key: '세령', content: '성별: 여성. 추위에 약함. 평소 냉정하고 주도적이며 강한 집착을 품고 있다. 존댓말을 쓴다.' },
            { comment: '민지 설정', key: '민지', content: '성별: 여성. 수줍고 다정하며 헌신적인 성격. 비밀 연애를 숨기고 있다.' },
            { comment: '태오 설정', key: '태오', content: '성별: 남성. 무뚝뚝한 경호원.' }
        ];
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-86';

        // 1) Active menstruation (Day 2) + fatigue + pain + transient cold + male character 태오
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '세령에게 다가가 컨디션을 묻는다.',
                cleanA: '세령은 생리 2일차라 생리통이 심하고 피로가 쌓여 기력이 없어 보였다. 감기에 걸려 콧물을 흘렸고, 태오는 문 옆에 서 있었다.',
                packet: {
                    s: '월경·피로 상태의 세령과 대화', loc: '거실', time: 'Day 2', cast: ['세령', '태오'],
                    axes: { E: [{ key: '세령.기분', text: '예민함' }, { key: '세령 -> 준호 (trust)', text: '조금 의지함' }] }
                }
            }
        });

        let st = plain(await api.getState(S));
        const seryungBody = st.reader.gauges.body['세령'];
        const seryungIg = st.reader.gauges.intimacy['세령'];
        assert.strictEqual(seryungBody.period.active, true, '세령 menstruation active');
        assert.strictEqual(seryungBody.period.day, 2, '세령 period day 2');
        assert.ok(seryungBody.symptoms.includes('생리통') && seryungBody.symptoms.includes('피로'), `symptoms extracted: ${JSON.stringify(seryungBody.symptoms)}`);
        assert.ok(seryungBody.behavior?.active, 'body behavior profile active during menstruation + fatigue');
        assert.ok(seryungBody.behavior.tags.some(t => t.includes('월경 2일차')) && seryungBody.behavior.tags.some(t => t.includes('피로')), `behavior tags capture menstruation & fatigue: ${JSON.stringify(seryungBody.behavior.tags)}`);
        assert.ok(seryungIg.impulsePlan?.bodyActive === true, 'impulsePlan marks bodyActive');
        assert.ok(seryungIg.impulsePlan.simulatedAction.includes('신경질') || seryungIg.impulsePlan.simulatedAction.includes('예민') || seryungIg.impulsePlan.enginePush.includes('예민'), `menstrual irritability reflected in lore simulation: ${seryungIg.impulsePlan.simulatedAction} / ${seryungIg.impulsePlan.enginePush}`);
        assert.ok(seryungIg.impulsePlan.simulatedAction.includes('기력') || seryungIg.impulsePlan.enginePush.includes('기력'), `fatigue sluggishness reflected in simulation: ${seryungIg.impulsePlan.simulatedAction} / ${seryungIg.impulsePlan.enginePush}`);

        // Compare initiateProb against non-menstruating healthy baseline at high libido
        await api.setGauge(S, 'intimacy', '세령', { libido: 80 });
        const sickProb = plain(await api.getState(S)).reader.gauges.intimacy['세령'].impulsePlan.initiateProb;
        await api.setGauge(S, 'body', '세령', { cycleDay: 10, illnesses: [], symptoms: [] });
        const healthyProb = plain(await api.getState(S)).reader.gauges.intimacy['세령'].impulsePlan.initiateProb;
        assert.ok(sickProb < healthyProb, `menstruation + fatigue lowers initiateProb (${sickProb} < ${healthyProb})`);

        // Restore cycleDay back to 2 and verify unified UI + [Entity Core Live] prompt + persona read-only isolation
        await api.setGauge(S, 'body', '세령', { cycleDay: 2, symptoms: ['피로', '생리통'] });
        const pv = plain(await api.previewPrompt(S, '세령에게 말을 건다'));
        assert.ok(pv.live.includes('Body Behavior [ACTIVE]:'), 'Body Behavior [ACTIVE] injected into [Entity Core Live]');
        assert.ok(pv.live.includes('예민') && pv.live.includes('기력'), 'Body Behavior directive includes menstrual irritability & fatigue cues');
        if (pv.live.includes('[Entity Core User Persona')) {
            const pSec = pv.live.slice(pv.live.indexOf('[Entity Core User Persona'));
            assert.ok(!pSec.includes('Body Behavior [ACTIVE]'), 'User persona never receives NPC behavioral directives');
        }

        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, tab: 'gauges', entity: '세령' });
        const ecDoc = host.plugins.get('libra_entity_core').doc;
        const overlayF = ecDoc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlayF.innerHTML.includes('>생리 주기 · 월경<'), 'female UI renders unified 생리 주기 · 월경 gauge');
        assert.ok(!overlayF.innerHTML.includes('>생리 주기 일차<') && !overlayF.innerHTML.includes('>월경<'), 'duplicate separate 월경 / 생리 주기 일차 gauges removed');
        assert.ok(overlayF.innerHTML.includes('🧠 로어 · 몸상태 행동 영향'), 'body/sleep card displays lore body behavior box');

        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, tab: 'gauges', entity: '태오' });
        const overlayM = ecDoc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(!overlayM.innerHTML.includes('생리 주기 · 월경'), 'male UI hides unified menstrual cycle gauge');

        // 2) Auto-card generation: baseline constitution kept, transient 감기 & auto-inferred 피임 안 함 excluded, coerced position not saved as likedPositions
        let cards = plain(await api.getCards(S));
        const sBodyCard = cards.bodyCards.find(c => c.name === '세령');
        assert.ok(sBodyCard && sBodyCard.auto === true, `bodyCard auto-generated for 세령: ${JSON.stringify(cards.bodyCards)}`);
        assert.strictEqual(sBodyCard.constitution, '추위에 약함', 'baseline constitution extracted from lore');
        assert.ok(!String(sBodyCard.baselineNotes || '').includes('감기'), 'transient 감기 NOT baked into bodyCard baselineNotes');
        assert.ok(cards.bondCards.some(b => b.to === '세령' && b.auto === true), 'bondCard auto-generated from relsim interaction');

        // Coercive unprotected sex on 민지 must NOT save likedPositions or 피임 안 함 into cards
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't2', turnIdx: 2,
                cleanU: '억지로 민지를 짓누르며 후배위 자세로 삽입했다.',
                cleanA: '민지는 두려움에 눈물을 흘리며 저항했다.',
                packet: { s: '강압적 충돌', loc: '방', time: 'Day 2', cast: ['민지'], axes: { E: [{ key: '민지 -> 준호 (hostility)', text: '거부와 공포' }] } }
            }
        });
        cards = plain(await api.getCards(S));
        const minjiBodyCard = cards.bodyCards.find(c => c.name === '민지');
        assert.ok(!String(minjiBodyCard?.baselineNotes || '').includes('피임 안 함'), 'auto-inferred 피임 안 함 NOT saved into bodyCard baselineNotes');
        const minjiIntimacyCard = cards.intimacyCards.find(c => c.name === '민지');
        assert.ok(!minjiIntimacyCard?.likedPositions, `coerced position must NOT be saved as likedPositions: ${JSON.stringify(minjiIntimacyCard)}`);

        // Consensual romantic progression on 세령 generates relsimProfile with valid disclosure ('public', NOT 'open') and intimacyCard
        await api.setRelation(S, '세령', '@persona', { score: 75, trust: 85, tension: 10, stage: 'settled' });
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't3', turnIdx: 3,
                cleanU: '세령과 다정하게 포옹하고 입맞춤하며 침대에서 대면좌위로 안았다.',
                cleanA: '세령이 따뜻하게 미소 지으며 먼저 기대어 와 목덜미를 내주었다.',
                packet: { s: '다정한 친밀감', loc: '침실', time: 'Day 3', cast: ['세령'], axes: { E: [{ key: '세령.기분', text: '사랑과 안정' }] } }
            }
        });
        cards = plain(await api.getCards(S));
        const sRelProfile = cards.relsimProfiles.find(p => p.name === '세령');
        assert.ok(sRelProfile && sRelProfile.auto === true, `relsimProfile auto-generated for settled 세령: ${JSON.stringify(cards.relsimProfiles)}`);
        assert.strictEqual(sRelProfile.disclosure, 'public', 'auto relsimProfile uses valid disclosure=public (never legacy open)');
        assert.strictEqual(sRelProfile.loveStyle, 'mania', 'auto relsimProfile infers mania loveStyle from possessive lore');
        const sIntimacyCard = cards.intimacyCards.find(c => c.name === '세령');
        assert.ok(sIntimacyCard && sIntimacyCard.gender === 'female' && sIntimacyCard.auto === true, 'intimacyCard auto-generated with canonical female gender');

        // 3) Conflict prevention with regular character info (정규 인물 정보)
        // Pinning canonical gender to 'male' on 세령 overrides auto intimacyCard gender, strips cycle from bodyCard, and omits cycle from [Entity Core Cards]
        await api.editEntity(S, '세령', { gender: 'male' });
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't4', turnIdx: 4,
                cleanU: '세령과 이야기한다.',
                cleanA: '세령이 고개를 끄덕였다.',
                packet: { s: '일상 대화', loc: '거실', time: 'Day 4', cast: ['세령'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        cards = plain(await api.getCards(S));
        assert.strictEqual(st.entities['세령'].gender, 'male', 'canonical pinned gender stays male');
        assert.strictEqual(st.reader.gauges.body['세령'].cycle, null, 'canonical male gender clears menstrual cycle');
        assert.strictEqual(cards.intimacyCards.find(c => c.name === '세령')?.gender, 'male', 'auto intimacyCard gender synced to canonical male');
        assert.strictEqual(cards.bodyCards.find(c => c.name === '세령')?.cycleLengthDays, undefined, 'male canonical gender strips cycleLengthDays from auto bodyCard');

        // Hiding 민지 omits her cards from [Entity Core Cards]
        await api.hideEntity(S, '민지', true);
        const pvHidden = plain(await api.previewPrompt(S, '세령과 대화한다'));
        assert.ok(pvHidden.cardsArchive.includes('Supplementary baseline traits'), '[Entity Core Cards] includes hierarchy rule');
        assert.ok(!pvHidden.cardsArchive.includes('민지'), 'hidden entity cards omitted from [Entity Core Cards]');
        assert.ok(!pvHidden.cardsArchive.includes('주기 28일'), 'male canonical gender omits cycle from [Entity Core Cards]');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('87. Entity Core: irregular menstruation (생리불순) detection, cycle fluctuation, delayed-period behavior simulation, bodyCard & UI', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-87', name: '준호', personaPrompt: '성별: 남성. 이름: 준호.' }];
        host.dbState.selectedPersona = 0;
        host.mockChar.lorebook = [
            { comment: '하린 설정', key: '하린', content: '성별: 여성. 생리불순이 심해 주기가 일정하지 않다. 평소 다정하고 헌신적이다.' }
        ];
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-87';

        // 1) Irregular menstruation detected from lore/turn, varies cycle length across cycle wrap
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '하린과 이야기를 나눈다.',
                cleanA: '하린은 생리 1일차라면서도 이번에도 생리불순 때문에 주기가 들쭉날쭉하다고 털어놓았다.',
                packet: { s: '생리불순 언급', loc: '방', time: 'Day 1', cast: ['하린'], axes: { E: [] } }
            }
        });
        let st = plain(await api.getState(S));
        const body1 = st.reader.gauges.body['하린'];
        assert.strictEqual(body1.cycle.irregular, true, 'irregular menstruation detected');
        assert.strictEqual(body1.cycle.baseCycleLength, 28, 'baseCycleLength defaults to 28');
        assert.notStrictEqual(body1.cycle.cycleLength, 28, `irregular cycleLength fluctuates from 28 (got ${body1.cycle.cycleLength})`);
        const lenCycle0 = body1.cycle.cycleLength;

        // Advance past Day 50 (guarantees at least one cycle wrap since max irregular length is 48)
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't2', turnIdx: 2,
                cleanU: '시간이 한참 흘러 하린과 다정하게 밤을 보내며 피임 없이 안에 쌌다.',
                cleanA: '하린은 조용히 품에 안겼다.',
                packet: { s: '무피임 관계', loc: '침실', time: 'Day 50', cast: ['하린'], axes: { E: [{ key: '하린.기분', text: '다정함' }] } }
            }
        });
        st = plain(await api.getState(S));
        const body2 = st.reader.gauges.body['하린'];
        assert.ok(body2.cycle.cycleIndex >= 1, `cycleIndex incremented on wrap: ${body2.cycle.cycleIndex}`);
        assert.notStrictEqual(body2.cycle.cycleLength, lenCycle0, `new irregular cycle computes fresh length (${lenCycle0} -> ${body2.cycle.cycleLength})`);

        // 2) Delayed irregular period after unprotected sex triggers anxious/irritable behavior without asserting pregnancy
        await api.setGauge(S, 'body', '하린', { cycleDay: 10 });
        await api.setGauge(S, 'intimacy', '하린', { libido: 75 });
        const baselineProb = plain(await api.getState(S)).reader.gauges.intimacy['하린'].impulsePlan.initiateProb;
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't3', turnIdx: 3,
                cleanU: '하린에게 요즘 컨디션이 어떤지 물었다.',
                cleanA: '하린은 생리가 늦어지고 안 와서 신경이 곤두서 있었다.',
                packet: { s: '월경 지연', loc: '거실', time: 'Day 50', cast: ['하린'], axes: { E: [{ key: '하린.기분', text: '초조함' }] } }
            }
        });
        await api.setGauge(S, 'intimacy', '하린', { libido: 75 });
        st = plain(await api.getState(S));
        const body3 = st.reader.gauges.body['하린'];
        const ig3 = st.reader.gauges.intimacy['하린'];
        assert.strictEqual(body3.cycle.phase, 'delayed', 'delayed irregular period enters delayed phase');
        assert.ok(body3.behavior?.active && body3.behavior.factors.includes('irregular_delayed'), `behavior profile captures irregular_delayed: ${JSON.stringify(body3.behavior)}`);
        assert.ok(body3.behavior.tags.some(t => t.includes('생리불순·월경 지연') && t.includes('임신 불안')), `behavior tags mention irregular delay & pregnancy worry: ${JSON.stringify(body3.behavior.tags)}`);
        assert.ok(ig3.impulsePlan.initiateProb < baselineProb, `delayed irregular period lowers initiateProb (${ig3.impulsePlan.initiateProb} < ${baselineProb})`);

        const pv = plain(await api.previewPrompt(S, '하린에게 다가간다'));
        assert.ok(pv.live.includes('Body Behavior [ACTIVE]:') && pv.live.includes('생리불순·월경 지연') && pv.live.includes('임신 단정 금지'), `prompt injects delayed irregular behavior safely: ${pv.live}`);
        assert.ok(pv.cardsArchive.includes('생리불순(불규칙 주기)'), `Entity Core Cards surfaces 생리불순: ${pv.cardsArchive}`);

        // 3) Auto-generated bodyCard, unified UI, and edit form f_irregular + toggle back to regular
        let cards = plain(await api.getCards(S));
        const hBodyCard = cards.bodyCards.find(c => c.name === '하린');
        assert.ok(hBodyCard && hBodyCard.auto === true && hBodyCard.cycleRegularity === 'irregular', `auto bodyCard stores cycleRegularity=irregular: ${JSON.stringify(hBodyCard)}`);

        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, tab: 'gauges', entity: '하린' });
        const ecDoc = host.plugins.get('libra_entity_core').doc;
        const overlay = () => ecDoc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay().innerHTML.includes('생리 주기 · 월경') && overlay().innerHTML.includes('생리불순'), 'unified gauge UI surfaces 생리불순 status');
        await overlay().dispatch('click', {
            target: { closest: sel => (sel === '[data-ext-action]' ? { dataset: { target: 'body:하린' }, getAttribute: k => (k === 'data-ext-action' ? 'ec-edit' : null) } : null) }
        });
        assert.ok(overlay().innerHTML.includes('name="f_irregular"'), 'body edit form renders f_irregular checkbox');

        await api.setGauge(S, 'body', '하린', { irregular: false, cycleDay: 10 });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.body['하린'].cycle.irregular, false, 'manual toggle clears irregular flag');
        assert.strictEqual(st.reader.gauges.body['하린'].cycle.cycleLength, 28, 'clearing irregular restores 28-day cycleLength');

        // Canonical male gender strips cycleRegularity from auto bodyCard
        await api.editEntity(S, '하린', { gender: 'male' });
        await api.analyzeTurnNow({
            scopeId: S,
            turn: { id: 't4', turnIdx: 4, cleanU: '하린과 대화.', cleanA: '하린이 답했다.', packet: { s: '대화', loc: '거실', time: 'Day 51', cast: ['하린'], axes: { E: [] } } }
        });
        cards = plain(await api.getCards(S));
        assert.strictEqual(cards.bodyCards.find(c => c.name === '하린')?.cycleRegularity, undefined, 'male canonical gender strips cycleRegularity from auto bodyCard');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('88. Prompt injection audit fixes: Story Author guardrails/dedup, Body Behavior stoic/coerced, Readings world false-positives, Intimacy contraception dedup & Bond Card owner', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성, 20대' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(STORY);
        host.install(ENTITY);
        await waitFor(() => ['libra.story.author', 'libra.entity.core'].every(id => linkedIds(host).includes(id)), 6000, 'story author & entity core linked');

        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;

        // 1) Story Author sanitizePlanForNpcOnly / sanitizeDirectiveForNpcOnly filter persona presuppositions in guardrails, relationStateSignals, forbiddenMoves while preserving lore guardrails
        const cleanPlan = plain(saApi.sanitizePlanForNpcOnly({
            narrativeGoal: '세령의 반응을 그린다',
            focusCharacters: ['세령'],
            nextBeats: ['세령이 천장을 본 채 짧게 답한다'],
            guardrails: [
                '푸딩의 진짜 이름이나 벽장 위쪽 내용을 언급하는 것',
                '푸딩의 양보를 화해로 처리하지 않는다',
                '세령의 씻고 싶다는 요구를 들어주는 것을 첫 양보로만 처리한다'
            ],
            relationStateSignals: [
                '푸딩이 처음으로 세령의 요구에 말로 응답하며 시간을 양보하는 회계가 발생',
                '세령의 신뢰가 크게 하락해 경계가 유지됨'
            ]
        }, '푸딩', 'ko'));
        assert.ok(cleanPlan.guardrails.includes('푸딩의 진짜 이름이나 벽장 위쪽 내용을 언급하는 것'), 'lore guardrail referencing 푸딩의 진짜 이름 preserved');
        assert.ok(!cleanPlan.guardrails.some(g => g.includes('푸딩의 양보')), 'future persona concession in guardrails stripped');
        assert.strictEqual(cleanPlan.relationStateSignals.length, 1, 'future persona concession in relationStateSignals stripped');
        assert.ok(cleanPlan.relationStateSignals[0].includes('세령의 신뢰'), 'NPC relationStateSignal preserved');

        const cleanDir = plain(saApi.sanitizeDirectiveForNpcOnly({
            focusCharacters: ['세령'],
            sceneMandate: '세령이 여섯 시 기준을 다시 못박는다',
            requiredOutcomes: ['세령이 담요를 쥔 채 시선을 피한다'],
            forbiddenMoves: [
                '푸딩이 세령의 다리를 내려놓은 후에도 삽입을 지속하는 것',
                '세령이 푸딩의 질문에 즉각적으로 답하는 것',
                '푸딩의 진짜 이름이나 벽장 위쪽 내용을 언급하는 것'
            ],
            emphasis: [
                '말이 먼저 나가고 손이 뒤늦게 따라오는 푸딩의 이중성',
                '세령의 평평한 목소리'
            ],
            pacingInstructions: [
                '푸딩의 질문 후 세령의 세 번 숨 고르기를 충분한 정적으로 처리하라',
                '대사 사이 정적을 유지한다'
            ]
        }, '푸딩', 'ko'));
        assert.ok(cleanDir.forbiddenMoves.includes('푸딩의 진짜 이름이나 벽장 위쪽 내용을 언급하는 것'), 'Director lore forbiddenMove preserved');
        assert.strictEqual(cleanDir.forbiddenMoves.length, 1, `Director presupposed persona/question forbiddenMoves stripped: ${JSON.stringify(cleanDir.forbiddenMoves)}`);
        assert.deepStrictEqual(cleanDir.emphasis, ['세령의 평평한 목소리'], 'Director persona 이중성 emphasis stripped');
        assert.deepStrictEqual(cleanDir.pacingInstructions, ['대사 사이 정적을 유지한다'], 'Director presupposed persona question pacing stripped');

        // 2) Story Author contributePrompt deduplicates Ledger tensions/doNotResolveYet already emitted in [Story Author Plan]
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await saApi.whenIdle(15000);
        const saState = plain(await saApi.getState('chat-main-01'));
        const dupTension = saState.author?.primaryTension || saState.author?.activeTensions?.[0] || '';
        const pv = await L.Prompt.preview({ userText: '에리스와 대화한다.' });
        if (dupTension && pv.combinedPrompt.includes('[Story Author Plan]') && pv.combinedPrompt.includes('[Story Ledger Hints]')) {
            const ledgerPart = pv.combinedPrompt.split('[Story Ledger Hints]')[1].split('\n[')[0];
            assert.ok(!ledgerPart.includes(`Unresolved tension: ${dupTension}`), `Story Ledger Hints skips tension already in [Story Author Plan]: ${dupTension}`);
        }

        // 3) Entity Core world dynamics eliminates "포기한" -> 기한·약속 and gaze "향했다" -> 이동·접근 false positives
        const wdState = { gauges: { worldDynamics: [] } };
        const fpRes = plain(ecApi.analyzeWorldDynamics({
            turnIdx: 10,
            userText: '내일 다시 보자고 생각하지는 않았다.',
            assistantText: '저항을 그만둔 게 아니라, 버티는 쪽을 몸이 먼저 포기한 것이었다. 눈만 그를 향했다.'
        }, wdState));
        assert.strictEqual(fpRes.length, 0, `no false-positive deadline/travel from 포기한 or 눈만 그를 향했다: ${JSON.stringify(fpRes)}`);
        const realRes = plain(ecApi.analyzeWorldDynamics({
            turnIdx: 11,
            userText: '기한은 3일 뒤까지입니다. 북쪽 성문으로 이동 중입니다.',
            assistantText: '전령이 대답했다.'
        }, wdState));
        assert.ok(realRes.some(r => r.title.includes('기한·약속') && r.body.includes('예정 3일 기준')), `real deadline captured accurately: ${JSON.stringify(realRes)}`);
        assert.ok(realRes.some(r => r.title.includes('이동·접근')), `real travel captured accurately: ${JSON.stringify(realRes)}`);

        // 4) Entity Core Body Behavior does not mislabel coerced stoic female NPC as 복수·도발형(집착·헌신·다정), avoids duplicate 피임 label, and clarifies Bond Card owner
        const S = 'chat-ec-audit-88';
        await ecApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '억지로 세령을 짓누르며 피임 없이 삽입했다.',
                cleanA: '세령은 무표정한 얼굴로 담요 끝을 놓지 않고 아파서 신음을 삼켰다. 눈물이 흘렀다.',
                packet: {
                    s: '세령이 강압 속에서 통증을 참으며 냉정하게 선을 그었다.',
                    loc: '1302호 침실',
                    time: 'Day 2',
                    cast: ['세령'],
                    axes: {
                        E: [
                            { key: '세령.성별', text: '여성' },
                            { key: '세령.심리', text: '체념과 냉정한 경계' },
                            { key: '세령.성향', text: '몸과 언니를 지키고 끝까지 선을 긋는 성격' },
                            { key: '세령 -> 푸딩 (hostility)', text: '증오와 적의' }
                        ]
                    }
                }
            }
        });
        await ecApi.setGauge(S, 'body', '세령', { symptoms: ['통증'] });
        await ecApi.setGauge(S, 'intimacy', '세령', { excitement: 24, libido: 20 });
        await ecApi.setCards({
            bondCards: [{ from: '@persona', to: '세령', stage: 'stranger', tone: 'cold', tones: '증오', notes: '초기 만남 요약' }]
        }, S);
        const pvEc = plain(await ecApi.previewPrompt(S, '세령을 본다'));
        const bodyLine = pvEc.live.split('\n').find(l => l.startsWith('Body Behavior [ACTIVE]:')) || '';
        assert.ok(bodyLine.includes('Body Behavior [ACTIVE]:'), 'Body Behavior [ACTIVE] rendered for pain');
        assert.ok(!bodyLine.includes('복수·도발형') && !bodyLine.includes('집착') && !bodyLine.includes('헌신·다정'), `coerced stoic NPC avoids misleading 복수·도발형/집착/헌신·다정 labels: ${bodyLine}`);
        const intimacyLine = pvEc.live.split('\n').find(l => l.startsWith('Intimacy Live:')) || '';
        const contraHits = (intimacyLine.match(/피임 안 함/g) || []).length;
        assert.strictEqual(contraHits, 1, `Intimacy Live avoids duplicated contraception label: ${intimacyLine}`);
        assert.ok(!pvEc.readingsLive.includes('피임 반응 ('), `Readings skips duplicated 피임 반응 when Intimacy Live is emitted: ${pvEc.readingsLive}`);
        assert.ok(pvEc.cardsArchive.includes('Bond Card (@persona -> 세령): stage=stranger, tones(세령)=cold / 증오'), `Bond Card clarifies NPC stance owner: ${pvEc.cardsArchive}`);
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('89. Theme Studio CSS latency optimization: no background-attachment:fixed, streamlined stealth/font/light selectors, containment & no-op style write skip', async () => {
        const host = configuredHost();
        await bootCore(host);
        host.install(THEME);
        await waitFor(() => linkedIds(host).includes('libra.theme.studio'), 6000, 'theme studio linked');

        const api = host.sandboxOf('libra_theme_studio').LIBRA_ThemeStudioAPI;
        const themeDoc = host.plugins.get('libra_theme_studio').doc;
        const styleTag = k => themeDoc.querySelector(`style[x-libra-theme-style="${k}"]`);
        await waitFor(() => Boolean(styleTag('theme-layout-stealth')) && Boolean(styleTag('anti-flicker')), 3000, 'theme styles mounted');

        // 1) Dark preset + hide stealth + font override -> no background-attachment:fixed, no :has(> img:only-child), no :not(svg *), content-visibility & containment enabled
        await api.updateConfig({ stealth: { mode: 'hide' }, theme: { fontFamily: 'epub-serif' }, layout: { hoverActionsOnly: true } });
        const darkCss = styleTag('theme-layout-stealth').textContent;
        const antiCss = styleTag('anti-flicker').textContent;
        assert.ok(!darkCss.includes('background-attachment: fixed'), 'no scroll-blocking background-attachment: fixed');
        assert.ok(!darkCss.includes(':has(> img:only-child)'), 'no expensive div:has(> img:only-child) parent selector');
        assert.ok(!darkCss.includes(':not(svg *)') && !darkCss.includes('[class*="lucide"]') && !darkCss.includes('[class*="fa-"]'), 'no heavy universal font :not(...) selector');
        assert.ok(darkCss.includes('body .chattext :where(') && darkCss.includes('font-family: inherit !important;'), 'targeted font inheritance selector emitted');
        assert.ok(!darkCss.includes('transition: opacity'), 'hoverActionsOnly omits scroll-churning opacity transition');
        assert.ok(darkCss.includes('content-visibility: auto') && darkCss.includes('contain-intrinsic-size: auto 260px'), 'themed chat containers enable content-visibility: auto');
        assert.ok(antiCss.includes('contain: layout style') && antiCss.includes('content-visibility: auto'), 'anti-flicker enables layout/style containment & content-visibility on chat messages');

        // 2) Light preset ('epub-sepia') & glass preset ('midnight-glass') emit solid scroll background, no radial-gradient or per-message box-shadow
        await api.setPreset('epub-sepia');
        const lightCss = styleTag('theme-layout-stealth').textContent;
        assert.ok(!lightCss.includes('background-attachment: fixed'), 'light preset also avoids background-attachment: fixed');
        assert.ok(!lightCss.includes('.bg-blue-500 *'), 'no global .bg-blue-500 * descendant wildcard');
        assert.ok(lightCss.includes(':is(.bg-blue-500, .bg-blue-600') && lightCss.includes(':where(span, svg, p, a, strong, b)'), 'light contrast badge rule uses targeted :where(...) selector');
        assert.ok(!lightCss.includes('box-shadow: 0 2px 12px'), 'epub preset omits per-message box-shadow');

        await api.setPreset('midnight-glass');
        const glassCss = styleTag('theme-layout-stealth').textContent;
        assert.ok(!glassCss.includes('radial-gradient(') && !glassCss.includes('linear-gradient(') && !glassCss.includes('box-shadow: inset'), 'glass preset drops full-screen radial-gradient & per-message box-shadow/linear-gradient during scroll');
        assert.ok(glassCss.includes('background-color: #0f1422'), 'glass preset falls back to solid background-color for compositor scrolling');

        // 2b) Blur stealth drops transition: filter on scroll/hover
        await api.setStealthMode('blur');
        assert.ok(!styleTag('theme-layout-stealth').textContent.includes('transition: filter'), 'blur stealth omits transition: filter');

        // 3) Unchanged scanStealthStyles() skips redundant style writes on stealth-dynamic
        await api.setStealthMode('hide');
        const botStyle = themeDoc.createElement('style');
        botStyle.textContent = '.x-risu-cg-box { background-image: url("https://cdn.example/cg.png"); }';
        themeDoc.head.appendChild(botStyle);
        await api.scanStealthStyles();
        const dynEl = styleTag('stealth-dynamic');
        assert.ok(dynEl && dynEl.textContent.includes('.x-risu-cg-box'), 'initial dynamic stealth CSS injected');
        let dynWrites = 0;
        const origSetText = dynEl.setTextContent;
        if (typeof origSetText === 'function') {
            dynEl.setTextContent = async (txt) => { dynWrites += 1; return origSetText.call(dynEl, txt); };
        } else {
            let backing = dynEl.textContent;
            Object.defineProperty(dynEl, 'textContent', {
                configurable: true,
                get: () => backing,
                set: (v) => { dynWrites += 1; backing = v; }
            });
        }
        await api.scanStealthStyles();
        assert.strictEqual(dynWrites, 0, 'unchanged scanStealthStyles skips rewriting stealth-dynamic style tag');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('90. T58 prompt audit fixes: Story Author role-inversion & Ledger Motif/SceneDelta dedup, Entity Core semicolon-blob split, worldDynamics false-positive prune, Bond Card hostile notes suppress, Core semi-hook & P schedule superseding', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(STORY);
        host.install(ENTITY);
        await waitFor(() => ['libra.story.author', 'libra.entity.core'].every(id => linkedIds(host).includes(id)), 6000, 'extensions linked');

        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;

        // 1) Story Author strips NPC-deferred-to-user role inversion and persona ongoing action directives
        const invPlan = plain(saApi.sanitizePlanForNpcOnly({
            focusCharacters: ['세령'],
            narrativeGoal: '세령의 경계를 그린다',
            nextBeats: ['세령이 배수 마개를 뽑고 돌아선다'],
            guardrails: [
                '세령이 푸딩에게 추가로 말을 거는 것을 미리 정하지 말 것 — 세령의 반응은 사용자 입력에 맡길 것',
                '푸딩의 진짜 이름 공개를 미룬다'
            ]
        }, '푸딩', 'ko'));
        assert.deepStrictEqual(invPlan.guardrails, ['푸딩의 진짜 이름 공개를 미룬다'], 'Story Author strips guardrail deferring NPC response to user input');

        const invDir = plain(saApi.sanitizeDirectiveForNpcOnly({
            focusCharacters: ['세령'],
            sceneMandate: '세령이 거부한다',
            requiredOutcomes: ['세령이 물이 빠지는 배수구를 본다'],
            dialogueInstructions: ['이미 거부를 말한 상태이므로 추가 대사는 사용자 입력에 맡긴다', '짧게 끊어 말한다'],
            pacingInstructions: ['마지막 문장은 세령의 다음 행동(말, 몸짓, 침묵)을 사용자에게 넘기는 열린 결말로 마무리한다', '물소리를 유지한다'],
            continuityLocks: ['푸딩이 세령의 가슴을 쥐고 유두를 애무하는 중이다'],
            emphasis: ['푸딩의 애무가 계속되는 압박', '김이 서린 거울'],
            endingRequirement: '세령의 다음 행동을 사용자 입력에 맡기기 위해, 푸딩의 애무가 절정에 이르기 직전의 정지된 순간에서 장면을 끊는다'
        }, '푸딩', 'ko'));
        assert.deepStrictEqual(invDir.dialogueInstructions, ['짧게 끊어 말한다'], 'Director strips deferring NPC dialogue to user input');
        assert.deepStrictEqual(invDir.pacingInstructions, ['물소리를 유지한다'], 'Director strips deferring NPC next action to user input');
        assert.deepStrictEqual(invDir.emphasis, ['김이 서린 거울'], 'Director strips 푸딩의 애무 emphasis');
        assert.ok(!invDir.endingRequirement.includes('사용자 입력에 맡기기') && !invDir.endingRequirement.includes('푸딩의 애무'), `Director replaces role-inverted endingRequirement: ${invDir.endingRequirement}`);

        // 2) Story Author Ledger deduplicates Motif trace (Current Arc/Goal), Scene delta (Required Outcomes) & overlapping tensions
        const saScope = 'chat-ledger-90';
        await ecApi.analyzeTurnNow({
            scopeId: saScope,
            turn: { id: 't1', turnIdx: 1, cleanU: '유저 입력', cleanA: '세령이 답했다.', packet: { s: '세령이 나가 달라고 요구했다.', loc: '욕실', cast: ['세령'] } }
        });
        await saApi.whenIdle(5000);
        // Check buildLedgerPromptText via full contribution after syncing state
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await saApi.whenIdle(15000);
        const pvSa = await L.Prompt.preview({ userText: '에리스에게 말을 건다.' });
        if (pvSa.combinedPrompt.includes('[Story Author Plan]') && pvSa.combinedPrompt.includes('[Story Ledger Hints]')) {
            const saMain = plain(await saApi.getState('chat-main-01'));
            const ledgerTxt = pvSa.combinedPrompt.split('[Story Ledger Hints]')[1].split('\n[')[0];
            if (saMain.author?.currentArc) assert.ok(!ledgerTxt.includes(`Motif trace: ${saMain.author.currentArc}`), 'Motif trace matching Current Arc omitted');
            if (saMain.author?.narrativeGoal) assert.ok(!ledgerTxt.includes(`Motif trace: ${saMain.author.narrativeGoal}`), 'Motif trace matching Narrative Goal omitted');
        }

        // 3) Entity Core: semicolon-joined "이름.키, 값" splits cleanly + liveRowOf strips legacy joined blobs
        const ecScope = 'chat-ec-90';
        await ecApi.analyzeTurnNow({
            scopeId: ecScope,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '다가간다.',
                cleanA: '세령은 굳은 턱과 짧아진 호흡으로 반응을 감추려 했다.',
                packet: {
                    s: '욕실 대치', loc: '1302호 욕실', time: 'Day 1', cast: ['세령'],
                    axes: {
                        E: [
                            { key: '세령.기분', text: '굳은 턱과 짧아진 호흡으로 반응을 감추려 함; 세령.신체, 아랫배가 당기고 젖꼭지가 단단해짐; 세령.태도, 목소리를 높이지 않는 단단한 항의' }
                        ]
                    }
                }
            }
        });
        const pvSplit = plain(await ecApi.previewPrompt(ecScope, '세령을 본다'));
        const liveMoodLine = pvSplit.live.split('\n').find(l => l.startsWith('Current State:')) || '';
        assert.ok(liveMoodLine.includes('mood=목소리를 높이지 않는 단단한 항의') && !liveMoodLine.includes('; 세령.신체') && !liveMoodLine.includes('; 세령.태도'), `semicolon-joined E line split without blob leak: ${liveMoodLine}`);
        const entSeryung = plain(await ecApi.getEntity(ecScope, '세령'));
        assert.ok(entSeryung.attributes?.['감정']?.value?.includes('굳은 턱과 짧아진 호흡'), 'split 기분->감정 attribute preserved cleanly');
        assert.ok(entSeryung.attributes?.['신체']?.value?.includes('아랫배가 당기고'), 'split comma-fact attribute 신체 recorded cleanly');
        assert.ok(entSeryung.attributes?.['태도']?.value?.includes('목소리를 높이지 않는 단단한 항의'), 'split comma-fact attribute 태도 recorded cleanly');

        // Pre-existing false-positive worldDynamics ("시선이 그를 향했다", "포기한 것이었다") pruned
        const wdPre = {
            gauges: {
                worldDynamics: [
                    { id: 't:1', kind: 'travel', kindKo: '이동·접근', keyword: '향했다', summary: '시선이 그를 향했다.', dueInDays: 0, startedTurn: 5, status: 'surfaced' },
                    { id: 'd:1', kind: 'deadline', kindKo: '기한·약속', keyword: '기한', summary: '저항을 그만둔 게 아니라, 버티는 쪽을 몸이 먼저 포기한 것이었다.', dueInDays: 1, startedTurn: 5, status: 'surfaced' }
                ]
            }
        };
        const cleanWd = plain(ecApi.analyzeWorldDynamics({ turnIdx: 6, userText: '말을 건다.', assistantText: '조용했다.' }, wdPre));
        assert.strictEqual(cleanWd.length, 0, `pre-existing false-positive worldDynamics pruned cleanly: ${JSON.stringify(cleanWd)}`);

        // Hostile Bond Card suppresses stale warm episode notes
        await ecApi.setCards({
            bondCards: [{
                from: '@persona', to: '세령', stage: 'stranger', tone: '', tones: '증오',
                notes: '푸딩이 저녁에 음식을 들고 세령의 집을 찾아왔고, 세령은 음식을 받아 들며 다음엔 자신이 뭔가 해서 갚겠다고 말했다. 이어 세령은 푸딩에게 지…'
            }]
        }, ecScope);
        const pvBond = plain(await ecApi.previewPrompt(ecScope, '세령을 본다'));
        const bondLine = pvBond.cardsArchive.split('\n').find(l => l.includes('Bond Card (@persona -> 세령)')) || '';
        assert.ok(bondLine.includes('tones(세령)=증오') && !bondLine.includes('음식을 들고'), `stale warm note suppressed on hostile Bond Card: ${bondLine}`);

        // 4) Core: [OPEN HOOKS] splits semicolon-joined hooks & deduplicates; [AXIS SUMMARY][P] supersedes outdated T37 schedule
        const scope90 = await L.Memory.resolveScope(false);
        const store90 = await L.DbMemoryEngine.loadChatStore(scope90.chatKey, scope90.rawScopeId);
        const recs90 = [
            {
                id: 'r-37', turnIdx: 37,
                cleanU: '약속을 묻는다.', cleanA: '세령이 일정을 말했다.',
                packet: {
                    s: '약속 확인', loc: '거실', cast: ['세령'],
                    axes: {
                        E: [], W: [], N: [],
                        P: [
                            { key: '2026-11-08 20:00', text: '세령이 푸딩을 데리고 유혜연을 만나러 가야 함' },
                            { key: '푸딩의 진짜 이름', text: '시점 미정, 세령이 푸딩의 진짜 이름을 알려받기로 함' }
                        ]
                    },
                    resolved: []
                }
            },
            {
                id: 'r-51', turnIdx: 51,
                cleanU: '저녁 약속은.', cleanA: '세령이 혼자 가겠다고 했다.',
                packet: {
                    s: '약속 변경', loc: '침실', cast: ['세령'],
                    axes: {
                        E: [], W: [], N: [],
                        P: [
                            { key: '저녁 약속', text: '2026-11-08 20:00 세령이 푸딩 없이 혼자 유혜연을 만나러 감' },
                            { key: '복합 훅', text: '푸딩이 씻고 1302호에서 나가야 함 (2026-11-08 당일); 푸딩이 \'시작\'의 끝 시각을 정해 세령에게 제시해야 함' }
                        ]
                    },
                    resolved: []
                }
            },
            {
                id: 'r-58', turnIdx: 58,
                cleanU: '가슴을 만진다.', cleanA: '세령이 배수 마개를 뽑고 나가라고 했다.',
                packet: {
                    s: '욕실 항의', loc: '욕실', cast: ['세령'],
                    axes: {
                        E: [], W: [], N: [],
                        P: [
                            { key: 'T58 정리', text: '푸딩이 씻고 1302호에서 나가야 함 (2026-11-08 당일); 푸딩이 \'시작\'의 끝 시각을 정해 세령에게 제시해야 함; 세령이 대답을 미룬 사이 애무가 진행된 것을 세령이 어떻게 기억할지 미정' }
                        ]
                    },
                    resolved: []
                }
            }
        ];
        store90.recordsById = new Map(recs90.map(r => [r.id, r]));
        store90.manifest.activeChain = recs90.map(r => r.id);
        store90.manifest.inheritedIds = [];
        await L.DbMemoryEngine.saveChatStore(store90, scope90.chatKey);
        const recall = await L.DbMemoryEngine.buildRecallContext(store90, [{ role: 'user', content: '세령과 유혜연 약속을 묻는다.' }], { excludeRecentTurns: 0 });
        const openHooksPart = (recall.dynamicBlock.split('[OPEN HOOKS]')[1] || '').split('\n[')[0];
        const hookOutCount = (openHooksPart.match(/푸딩이 씻고 1302호에서 나가야 함/g) || []).length;
        assert.strictEqual(hookOutCount, 1, `semicolon-joined hook split & deduplicated in [OPEN HOOKS] (count=${hookOutCount}):\n${openHooksPart}`);
        assert.ok(!recall.dynamicBlock.includes('[T51] 복합 훅'), `superseded T51 semicolon compound hook omitted from [AXIS SUMMARY][P]:\n${recall.dynamicBlock}`);
        assert.ok(recall.dynamicBlock.includes('푸딩 없이 혼자 유혜연을 만나러 감') && !recall.dynamicBlock.includes('푸딩을 데리고 유혜연을 만나러 가야 함'), `newer T51 20:00 schedule supersedes older T37 schedule across [AXIS SUMMARY][P] and [OPEN HOOKS]:\n${recall.dynamicBlock}`);
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('91. KV-cache normalization, turnLag sync, Story Author lag downgrade, World Core genre v3/codex stability, Entity Core filters & Core recall hygiene', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(STORY);
        host.install(WORLD);
        host.install(ENTITY);
        await waitFor(() => ['libra.story.author', 'libra.world.core', 'libra.entity.core'].every(id => linkedIds(host).includes(id)), 6000, 'all 3 extensions linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;

        // 1) sanitizeOutgoingMessages strips <sr-img> consistently and lifts last-turn-only <sr-status>
        const t1Msgs = [
            { role: 'system', content: '[1 SYSTEM] Rules' },
            { role: 'user', content: '손을 내밀었다.' },
            { role: 'assistant', content: '세령이 멈칫했다.\n\n<sr-img outfit="nude" emotion="bored" place="bath"/>\n\n물소리가 이어졌다.\n\n<sr-status time="2026-11-08 12:33" user_place="욕실"/>' },
            { role: 'user', content: '가까이 다가갔다.' }
        ];
        const t2Msgs = [
            { role: 'system', content: '[1 SYSTEM] Rules' },
            { role: 'user', content: '손을 내밀었다.' },
            { role: 'assistant', content: '세령이 멈칫했다.\n\n물소리가 이어졌다.' },
            { role: 'user', content: '가까이 다가갔다.' },
            { role: 'assistant', content: '욕조 물이 빠졌다.\n\n<sr-img outfit="nude" emotion="annoyed" place="bath"/>\n\n등을 돌렸다.\n\n<sr-status time="2026-11-08 12:36" user_place="욕실"/>' },
            { role: 'user', content: '턱을 돌려 키스했다.' }
        ];
        const san1 = L.DbMemoryEngine.sanitizeOutgoingMessages(t1Msgs, { stripArtifacts: true });
        const san2 = L.DbMemoryEngine.sanitizeOutgoingMessages(t2Msgs, { stripArtifacts: true });
        assert.strictEqual(san1.messages[2].content, san2.messages[2].content, 'assistant history prefix remains byte-identical across turns after <sr-img> stripping');
        assert.ok(!san2.messages[4].content.includes('<sr-status') && !san2.messages[4].content.includes('<sr-img'), 'last assistant strips <sr-img> and lifts <sr-status>');
        assert.ok(san2.liftedStatusNote.includes('<sr-status time="2026-11-08 12:36"'), 'liftedStatusNote preserves latest <sr-status>');

        // 2) injectTwoTierBlocks hoists static card blocks, splits dynamic trailer, demotes synthetic user meta, and anchors Live before real user
        const rawPrompt = [
            { role: 'system', content: '[LEAVE ENGINE] Core rules', cache_point: true },
            { role: 'assistant', content: '이전 어시스턴트 발화' },
            { role: 'user', content: '가슴을 만진다.' },
            { role: 'assistant', content: '세령이 물러났다.' },
            { role: 'system', content: '[World / Module Lorebook]\n성적 프로필' },
            { role: 'user', content: '턱을 돌려 키스했다.' },
            { role: 'system', content: '[LEAVE FINAL EXECUTION CHECK]\n- LOCK' },
            { role: 'system', content: '[Seryeong voice]\nBefore writing her lines, read her own recent lines in this chat and treat them as a list of things to avoid, not a template. ' + 'x'.repeat(240) },
            { role: 'system', content: '[Seryeong scene status]\nAt the very end of every reply, emit <sr-status/> ' + 'x'.repeat(450) + '\nHer KakaoTalk profile picture now: none.' },
            { role: 'system', content: '[Seryeong inner state]\nWeather now in Seoul (2026-11-08 12:56): cloudy.' },
            { role: 'user', content: '[Seryeong turning-point evidence]\n{"distance":{"latest":1}}' }
        ];
        const injected = L._internal.RequestPipeline.injectTwoTierBlocks(rawPrompt, '[LIBRA Static Context | role="archive"]\n[MEMORY RULES]', '[LIBRA Live Context | role="live"]\n[ACTIVE SCENE]');
        const firstAsst = injected.findIndex(m => m.role === 'assistant');
        const staticIdx = injected.findIndex(m => String(m.content).startsWith('[LIBRA Static Context'));
        const voiceIdx = injected.findIndex(m => String(m.content).startsWith('[Seryeong voice]'));
        const statusStaticIdx = injected.findIndex(m => String(m.content).startsWith('[Seryeong scene status]\n'));
        const statusCurrIdx = injected.findIndex(m => String(m.content).startsWith('[Seryeong scene status — current]'));
        const innerIdx = injected.findIndex(m => String(m.content).startsWith('[Seryeong inner state]'));
        const tpIdx = injected.findIndex(m => String(m.content).startsWith('[Seryeong turning-point evidence]'));
        const liveIdx = injected.findIndex(m => String(m.content).startsWith('[LIBRA Live Context'));
        const realUserIdx = injected.findIndex(m => m.role === 'user' && m.content === '턱을 돌려 키스했다.');
        const finalLockIdx = injected.findIndex(m => String(m.content).startsWith('[LEAVE FINAL EXECUTION CHECK]'));
        assert.ok(voiceIdx > 0 && voiceIdx < firstAsst, 'static [Seryeong voice] hoisted before first chat');
        assert.ok(statusStaticIdx > 0 && statusStaticIdx < firstAsst, 'static [Seryeong scene status] schema hoisted before first chat');
        assert.ok(staticIdx > statusStaticIdx && staticIdx < firstAsst, '[LIBRA Static Context] placed after hoisted static blocks and before first chat');
        assert.ok(statusCurrIdx > firstAsst && statusCurrIdx < realUserIdx, 'split dynamic trailer placed before real user');
        assert.ok(innerIdx > firstAsst && innerIdx < realUserIdx, 'dynamic [Seryeong inner state] placed before real user');
        assert.strictEqual(injected[tpIdx].role, 'system', 'synthetic turning-point evidence user block demoted to system');
        assert.ok(tpIdx > firstAsst && tpIdx < realUserIdx, 'demoted turning-point block placed before real user');
        assert.strictEqual(liveIdx + 1, realUserIdx, '[LIBRA Live Context] placed immediately before real user');
        assert.strictEqual(finalLockIdx, injected.length - 1, '[LEAVE FINAL EXECUTION CHECK] stays last');

        // 3) reduceContinuityState tracks analyzedTurn & turnLag accurately when latest turn lacks packet
        const store91 = await L.DbMemoryEngine.loadChatStore('chat-91-lag', 'chat-91-lag');
        const r1 = { id: 't1', turnIdx: 1, origin: 'live', cleanU: '안녕', cleanA: '안녕하세요', packet: { s: '인사', loc: '거실', cast: ['세령'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] } };
        const r2 = { id: 't2', turnIdx: 2, origin: 'live', cleanU: '키스했다.', cleanA: '눈을 감았다.', packet: null };
        store91.recordsById = new Map([['t1', r1], ['t2', r2]]);
        store91.manifest.activeChain = ['t1', 't2'];
        store91.manifest.charName = '세령';
        store91.manifest.episodes = [];
        const ep1 = { id: 'ep1', origin: 'live', turnIds: ['t1'], seq: 5, startTurnIdx: 1, endTurnIdx: 1, timeRange: '2026-11-05 22:18', packet: { s: '첫 만남', loc: '거실', cast: ['세령'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] } };
        const ep2 = { id: 'ep2', origin: 'live', turnIds: ['t1'], seq: 4, startTurnIdx: 1, endTurnIdx: 1, timeRange: '2026-11-07 21:48', packet: { s: '두 번째 만남', loc: '거실', cast: ['세령'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] } };
        store91.episodesById = new Map([['ep1', ep1], ['ep2', ep2]]);
        const red91 = L.DbMemoryEngine.reduceContinuityState(store91, { force: true });
        assert.strictEqual(red91.reviewedThroughTurn, 1, 'reviewedThroughTurn reflects analyzed packet turn (T1), not unanalyzed T2');
        const recalled91 = await L.DbMemoryEngine.buildRecallContext(store91, [{ role: 'user', content: '그 다음엔?' }], { excludeRecentTurns: 0, charName: '세령' });
        assert.ok(recalled91.dynamicBlock.includes('asOfTurn=T1 | latestTurn=T2 | turnLag=1'), `turnLag=1 accurately reported:\n${recalled91.dynamicBlock}`);
        assert.ok(!recalled91.staticBlock.includes('{{char}}') && recalled91.staticBlock.includes('never project 세령'), 'MEMORY RULES resolves {{char}} to character name');
        assert.ok(recalled91.staticBlock.indexOf('[EP5 · 2026-11-05 22:18]') < recalled91.staticBlock.indexOf('[EP4 · 2026-11-07 21:48]'), 'STORY ARCS ordered chronologically');

        // 4) Story Author downgrades lagging Director from forceful to balanced with Lag Notice
        const saScope91 = 'chat-91-sa';
        await saApi.replan(saScope91);
        await saApi.whenIdle(5000);
        const saStorageKey = [...host.storageMap.keys()].find(k => k.includes('libra.story.author') && k.includes(saScope91) && /:state$/.test(k))
            || `libra:ext:v2:libra.story.author:${saScope91}:state`;
        const saRaw = host.storageMap.has(saStorageKey) ? JSON.parse(host.storageMap.get(saStorageKey)) : { v: 2, updatedAt: Date.now(), chapters: [], arcs: [] };
        saRaw.director = { ...(saRaw.director || {}), sceneMandate: '욕조 물을 뺀다', requiredOutcomes: ['물소리가 난다'], executionMode: 'forceful', lastTurn: 58, lastUpdated: Date.now() };
        host.storageMap.set(saStorageKey, JSON.stringify(saRaw));
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: saScope91 });
        const saContrib = plain(await kernelOf(host).collectPromptContributions({ scopeId: saScope91, turn: 59, userText: '키스했다.' }));
        const dirItem = saContrib.find(x => x.extensionId === 'libra.story.author' && x.label === 'storyDirector');
        assert.ok(dirItem && dirItem.text.includes('Lag Notice (T58 -> T59)'), 'lagging Director includes Lag Notice');
        assert.ok(dirItem && dirItem.text.includes('Execution Mode: balanced'), 'lagging Director downgrades forceful to balanced');

        // 5) World Core ignores '케이크 주문' as fantasy, migrates genre kwV->3, and omits volatile % / visited N× from codex
        const wcScope91 = 'chat-91-wc';
        host.storageMap.set(`libra:ext:v2:libra.world.core:${wcScope91}:state`, JSON.stringify({
            version: 2, scopeId: wcScope91,
            genre: { v: 2, weights: { fantasy: 4.2, romance: 4.2 }, updatedTurn: 10 },
            regions: { '욕실': { key: '욕실', name: '욕실', visits: 3, lastSeen: 58, conditions: [] } },
            rules: [{ id: 'r1', kind: 'rule', subject: '1302호', text: '원룸 구조', hits: 2, turnIdx: 10 }],
            clocks: [], factions: {}, events: [], timeline: { current: '', calendar: '' }, meta: { lastTurnIdx: 58, lastLoc: '욕실' }
        }));
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: wcScope91 });
        await wcApi.analyzeTurnNow({ scopeId: wcScope91, turn: { id: 't59', turnIdx: 59, cleanU: '케이크 주문 확인하고 키스했다.', cleanA: '세령이 고개를 돌렸다.', packet: { s: '키스', loc: '욕실', cast: ['세령'], axes: { W: [{ key: '욕실', text: '조명 깜빡임' }] } } } });
        const wcState91 = plain(await wcApi.getState(wcScope91));
        assert.strictEqual(wcState91.genre.v, 2, 'World Core genre v stays 2');
        assert.strictEqual(wcState91.genre.kwV, 3, 'World Core genre kwV migrated to 3');
        assert.ok(!wcState91.genre.weights.fantasy, '케이크 주문 does not trigger fantasy genre');
        const wcPreview91 = plain(await wcApi.previewPrompt(wcScope91));
        assert.ok(!wcPreview91.archive.includes('visited 3×'), 'World Core Codex omits volatile visited N×');
        assert.ok(!/\d+%/.test(wcPreview91.archive), 'World Core Codex omits volatile genre percentages');

        // 6) Entity Core filters figurative return/deadline noise, expires 12+ turn worldDynamics, resolves {{user}}, and clears stale position on kiss
        const ecScope91 = 'chat-91-ec';
        await ecApi.analyzeTurnNow({
            scopeId: ecScope91,
            turn: {
                id: 't1', turnIdx: 1,
                cleanU: '그녀의 가랑이 사이를 만지다가 입을 맞췄다.',
                cleanA: '그 말이 돌아오는 데 오래 걸리지 않았다. 마감 두 시간 전이라 잔당은 오늘 모두 정리한다는, 매일 같은 목소리였다.',
                packet: { s: '접촉', loc: '욕실', cast: ['세령'], axes: { E: [{ key: '세령.태도', text: '경계' }] } }
            }
        });
        await ecApi.setCards({ bondCards: [{ from: '@persona', to: '세령', stage: 'stranger', tones: '증오' }] }, ecScope91);
        await ecApi.setGauge(ecScope91, 'intimacy', '세령', { position: '수음 / 핸드잡 (handjob / fingering)', excitement: 33 });
        const ecPreviewKiss = plain(await ecApi.previewPrompt(ecScope91, '가슴을 만지던 손으로 그녀의 턱을 돌려 그대로 키스했다.'));
        assert.ok(!ecPreviewKiss.readingsLive.includes('돌아오는 데'), 'figurative return filtered from Entity Core Readings');
        assert.ok(!ecPreviewKiss.readingsLive.includes('잔당'), 'deadline noise quote filtered from Entity Core Readings');
        assert.ok(!ecPreviewKiss.live.includes('{{user}}') && ecPreviewKiss.live.includes('푸딩'), '{{user}} replaced with persona name');
        assert.ok(!ecPreviewKiss.live.includes('체위: 수음 / 핸드잡'), 'stale handjob/fingering position cleared on kiss turn');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('92. Follow-up audit: lagged Story Author compaction, near-hook dedup, sentence-boundary episodes, large lorebook hoisting & World Core overlap dedup', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(STORY);
        host.install(WORLD);
        await waitFor(() => linkedIds(host).includes('libra.story.author') && linkedIds(host).includes('libra.world.core'), 6000, 'story & world linked');
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;

        // 1) Story Author compacts lagged Plan & Director while keeping non-lagged intact
        const saScope = 'chat-92-sa';
        await saApi.replan(saScope);
        await saApi.whenIdle(5000);
        const saKey = [...host.storageMap.keys()].find(k => k.includes('libra.story.author') && k.includes(saScope) && /:state$/.test(k))
            || `libra:ext:v2:libra.story.author:${saScope}:state`;
        const saState = JSON.parse(host.storageMap.get(saKey));
        saState.author = {
            ...(saState.author || {}),
            currentArc: '제2막 · 경계를 긋는 시간',
            narrativeGoal: '세령이 말로 선을 긋는다',
            primaryTension: '경계 인정 여부',
            nextBeats: ['세령이 수건을 당겨 걸친다', '복도 센서등이 켜진다'],
            guardrails: ['푸딩의 다음 행동을 미리 정하지 않는다'],
            userIntentAlignment: '직접 접촉에 대한 방어 반응',
            relationStateSignals: ['말로 거리를 만듦'],
            environmentPressures: ['욕실 등이 깜빡임'],
            lastPlanTurn: 60,
            lastUpdated: Date.now()
        };
        saState.director = {
            ...(saState.director || {}),
            sceneMandate: '분명한 비트로 장면을 앞으로 민다.',
            requiredOutcomes: ['씻는 것까지는 혼자 하겠습니다라고 말한다', '거울에 등허리가 비친다'],
            forbiddenMoves: ['새로운 성적 접촉 금지'],
            continuityLocks: ['시간대는 12:30'],
            emphasis: ['물방울 소리 강조'],
            stagingInstructions: ['수건으로 앞을 가린다'],
            dialogueInstructions: ['존댓말을 유지한다'],
            pacingInstructions: ['정적으로 시작한다'],
            endingRequirement: '욕조 밖에 서 있는 상태에서 끊는다.',
            executionMode: 'forceful',
            beatTypeToExecute: 'decision',
            lastTurn: 60,
            lastUpdated: Date.now()
        };
        host.storageMap.set(saKey, JSON.stringify(saState));
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: saScope });

        // Lagged turn (curTurn=61 > 60)
        const saLagged = plain(await kernelOf(host).collectPromptContributions({ scopeId: saScope, turn: 61, userText: '샤워기를 든다.' }));
        const planLag = saLagged.find(x => x.extensionId === 'libra.story.author' && x.label === 'storyAuthorPlan');
        const dirLag = saLagged.find(x => x.extensionId === 'libra.story.author' && x.label === 'storyDirector');
        assert.ok(planLag && planLag.text.includes('Lag Notice (T60 -> T61)'), 'lagged Author Plan includes Lag Notice');
        assert.ok(planLag && !planLag.text.includes('Next Beats:') && !planLag.text.includes('User Intent Alignment:'), 'lagged Author Plan omits stale beat/alignment fields');
        assert.ok(planLag && planLag.text.includes('Current Arc:') && planLag.text.includes('Guardrails:'), 'lagged Author Plan preserves arc & guardrails');
        assert.ok(dirLag && dirLag.text.includes('Lag Notice (T60 -> T61)') && dirLag.text.includes('Execution Mode: balanced'), 'lagging Director keeps Lag Notice and balanced downgrade');
        assert.ok(dirLag && dirLag.text.includes('Forbidden Moves:'), 'lagging Director preserves constraints');
        assert.ok(!dirLag.text.includes('Scene Mandate:') && !dirLag.text.includes('Dialogue Instructions:'), 'lagged Director omits stale beat mandate and dialogue script');
        assert.ok(!dirLag.text.includes('Required Outcomes:') && !dirLag.text.includes('Staging Instructions:') && !dirLag.text.includes('Ending Requirement:') && !dirLag.text.includes('Continuity Locks:'), 'lagged Director omits stale beat choreography');

        // Non-lagged turn (curTurn=60 === 60)
        const saFresh = plain(await kernelOf(host).collectPromptContributions({ scopeId: saScope, turn: 60, userText: '키스했다.' }));
        const planFresh = saFresh.find(x => x.extensionId === 'libra.story.author' && x.label === 'storyAuthorPlan');
        const dirFresh = saFresh.find(x => x.extensionId === 'libra.story.author' && x.label === 'storyDirector');
        assert.ok(planFresh && planFresh.text.includes('Next Beats:') && !planFresh.text.includes('Lag Notice'), 'non-lagged Author Plan keeps Next Beats');
        assert.ok(dirFresh && dirFresh.text.includes('Scene Mandate:') && dirFresh.text.includes('Dialogue Instructions:') && dirFresh.text.includes('Required Outcomes:') && dirFresh.text.includes('Staging Instructions:') && dirFresh.text.includes('Ending Requirement:'), 'non-lagged Director keeps full fields');

        // 2) Core [OPEN HOOKS] near-duplicate merge + [PAST EPISODES] sentence boundary truncation
        const scope92 = await L.DbMemoryEngine.resolveCurrentChatScope(true);
        const store92 = await L.DbMemoryEngine.loadChatStore(scope92.chatKey, scope92.rawScopeId);
        const longA = [
            '세령은 벽 타일 모서리를 짚고 숨을 골랐다. 물방울이 손목에서 떨어졌다.',
            '복도 센서등이 천장에서 희미하게 흔들렸고 찬 공기가 문틈을 타고 스며들었다.',
            '그녀는 젖은 머리카락을 귀 뒤로 넘기며 식탁 쪽을 바라보았다. 페트병에 꽂힌 분홍 꽃잎이 미지근한 공기 속에서 작게 떨리고 있었다.',
            '창밖 공덕동 골목 끝에서 빗소리가 조금씩 잦아드는 중이었다. 세령은 아직 뜯지 않은 과자 봉지를 잠시 내려다보다가 다시 손가락을 뗐다.',
            '아무도 먼저 말을 꺼내지 않은 채로 몇 초가 흘렀고, 냉장고 돌아가는 낮은 진동만 방 바닥에 깔렸다.'
        ].join(' ') + ' 이 문장은 구백자 제한을 넘어 끝부분이 잘리도록 길게 덧붙이는 마지막 문장입니다.';
        store92.recordsById = new Map([
            ['h1', {
                id: 'h1', turnIdx: 10, origin: 'live', ts: Date.now() - 3000, role: 'turn',
                cleanU: '과자 봉지를 열어 건넨다.', cleanA: longA.repeat(4),
                packet: { s: '과자 봉지를 열어 건네고 잠시 침묵이 흐른다.', loc: '거실', cast: ['세령'], axes: { P: [{ key: '과자 약속', text: '아껴둔 과자 봉지를 나중에 함께 뜯기로 함' }, { key: '기억1', text: '세령이 중단 요청 무시를 어떻게 기억할지 스스로 정하기로 함' }, { key: '이름1', text: '푸딩의 진짜 이름을 알려받기로 한 것' }] }, resolved: [] }
            }],
            ['h2', {
                id: 'h2', turnIdx: 12, origin: 'live', ts: Date.now() - 2000, role: 'turn',
                cleanU: '다시 묻는다.', cleanA: '세령은 대답하지 않고 창밖을 보았다.',
                packet: { s: '다시 물었으나 세령은 창밖을 보며 답을 미뤘다.', loc: '거실', cast: ['세령'], axes: { P: [{ key: '기억2', text: '세령이 제 부탁을 무시당한 것을 어떻게 기억할지 스스로 정할 것' }, { key: '퇴거', text: '푸딩이 씻고 1302호에서 나가야 함 (2026-11-08 당일)' }] }, resolved: [] }
            }],
            ['h3', {
                id: 'h3', turnIdx: 14, origin: 'live', ts: Date.now() - 1000, role: 'turn',
                cleanU: '입을 맞추려 한다.', cleanA: '세령은 입을 다문 채 고개를 돌렸다.',
                packet: { s: '고개를 돌린 채 18시 약속을 확인했다.', loc: '욕실', cast: ['세령'], axes: { P: [{ key: '기억3', text: '세령이 중단·발화 요청이 무시된 것을 어떻게 기억할지 스스로 정할 것' }, { key: '이름2', text: '푸딩의 진짜 이름을 알려받기로 함' }, { key: '케이크', text: '세령이 여섯 시에 나간다는 결정 (2026-11-08 18:00)' }] }, resolved: [] }
            }]
        ]);
        store92.manifest.activeChain = ['h1', 'h2', 'h3'];
        store92.manifest.lastSceneHead = { turnIdx: 14, loc: '욕실', cast: ['세령'], s: '고개를 돌린 채 18시 약속을 확인했다.' };
        const rec92 = await L.DbMemoryEngine.buildRecallContext(store92, [{ role: 'user', content: '과자 이야기하던 때와 방 바닥에 대해 묻는다.' }], { cfg: L._internal.CORE_CONFIG, excludeRecentTurns: 0, maxItemsPerAxis: 1 });
        const hookSec = (rec92.dynamicBlock.split('[OPEN HOOKS]\n')[1] || '').split('\n\n')[0] || '';
        const rememberLines = hookSec.split('\n').filter(l => l.includes('어떻게 기억할지'));
        const nameLines = hookSec.split('\n').filter(l => l.includes('푸딩의 진짜 이름'));
        assert.strictEqual(rememberLines.length, 1, `three reworded memory hooks collapse to 1: ${hookSec}`);
        assert.ok(rememberLines[0].includes('[T14]'), `latest T14 memory hook kept: ${rememberLines[0]}`);
        assert.strictEqual(nameLines.length, 1, `two reworded name hooks collapse to 1: ${hookSec}`);
        assert.ok(nameLines[0].includes('[T14]'), `latest T14 name hook kept: ${nameLines[0]}`);
        assert.ok(hookSec.includes('1302호에서 나가야 함') && hookSec.includes('여섯 시에 나간다는 결정'), 'distinct hooks preserved');
        const epSec = (rec92.dynamicBlock.split('[PAST EPISODES]\n')[1] || '');
        const epALine = epSec.split('\n').find(l => l.startsWith('A: ')) || '';
        assert.ok(epALine.length > 0 && /[.!?…]$/.test(epALine), `[PAST EPISODES] A excerpt ends at sentence/ellipsis boundary: "${epALine.slice(-40)}"`);

        // 3) Core hoists large (>=4000 char) static [World / Module Lorebook] and keeps small (<4000 char) lorebook post-chat
        const largeLore = `[World / Module Lorebook]\n[Seryeong's Sexual Profile]\n${'Detailed adult anatomy and scene texture rule line.\n'.repeat(120)}`;
        const smallLore = `[World / Module Lorebook]\n[Hallway Key]\n${'Short location trigger lorebook note. '.repeat(25)}`;
        assert.ok(largeLore.length >= 4000 && smallLore.length < 4000);
        const outHoist = L._internal.RequestPipeline.injectTwoTierBlocks([
            { role: 'system', content: 'PRESET ROOT', cache_point: true },
            { role: 'user', content: '이전 발화' },
            { role: 'assistant', content: '이전 응답' },
            { role: 'user', content: '새 입력' },
            { role: 'system', content: largeLore },
            { role: 'system', content: smallLore },
            { role: 'system', content: '[LEAVE FINAL EXECUTION CHECK — COMMITMENT LOCK]\nKeep order.' }
        ], '[LIBRA Static Context]\nRule', '[LIBRA Live Context]\nLive');
        const largeIdx = outHoist.findIndex(m => String(m.content || '').includes("[Seryeong's Sexual Profile]"));
        const smallIdx = outHoist.findIndex(m => String(m.content || '').includes('[Hallway Key]'));
        const firstUserIdx = outHoist.findIndex(m => m.role === 'user');
        assert.ok(largeIdx > 0 && largeIdx < firstUserIdx, `large static lorebook hoisted before chat (${largeIdx} < ${firstUserIdx})`);
        assert.ok(smallIdx > firstUserIdx, `small keyword lorebook stays after chat (${smallIdx} > ${firstUserIdx})`);
        assert.strictEqual(outHoist[largeIdx].cache_point, true, 'cache_point moves to last hoisted static block');

        // 4) World Core deduplicates overlapping clause/multi-aspect bathroom conditions while preserving distinct sensor-light sound
        const wcScope92 = 'chat-92-wc';
        const wcT = (turnIdx, texts) => wcApi.analyzeTurnNow({
            scopeId: wcScope92,
            turn: { id: `w92-${turnIdx}`, turnIdx, packet: { loc: '1302호 욕실', cast: ['세령'], axes: { W: texts.map(t => ({ key: '1302호 욕실', text: t })) } } }
        });
        await wcT(1, ['넘친 물이 타일로 번지고 김이 서서히 걷히며 거울이 세령의 등허리를 비춤']);
        await wcT(2, ['욕실 문 너머 복도 센서등의 \'딸깍\' 소리가 한 번 났으나 발소리는 없음']);
        await wcT(3, ['욕실 등이 한 번 깜빡여 잠시 어두워졌다가 돌아옴']);
        await wcT(4, ['배수구 물이 빠져나가고 거울 김서림이 걷혀 등허리가 비침; 욕실 등이 한 번 깜빡였다 돌아옴']);
        const wcPreview92 = plain(await wcApi.previewPrompt(wcScope92)).live;
        const condLines92 = wcPreview92.split('\n').filter(l => l.startsWith('- Condition:'));
        assert.strictEqual(condLines92.length, 2, `Expected 2 unique World Core conditions, got ${condLines92.length}:\n${wcPreview92}`);
        assert.ok(condLines92.some(l => l.includes('센서등의') && l.includes('딸깍')), 'distinct corridor sensor-light sound preserved');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('93. T63 audit fixes: non-sexual body/shower cooldown blocks false Intimacy Live, timeskip+redress clears arousal/wardrobe locks, [P]<->[OPEN HOOKS] cross-dedup & Korean time-colon repair', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;

        // 1) Entity Core: cold-water/shower turn with lip/back/chest mention does NOT spike excitement/lubrication/climax
        const ecScope = 'chat-93-ec';
        await ecApi.analyzeTurnNow({
            scopeId: ecScope,
            turn: {
                id: 'e1', turnIdx: 1,
                cleanU: '그녀의 옷을 벗긴다.',
                cleanA: '세령의 바지와 니트가 벗겨졌다.',
                packet: { s: '탈의', loc: '1302호 욕실', cast: ['세령'], axes: { E: [{ key: '세령.감정', text: '경계' }] } }
            }
        });
        await ecApi.setGauge(ecScope, 'intimacy', '세령', { excitement: 8, lubrication: 45, climax: 0 });
        await ecApi.analyzeTurnNow({
            scopeId: ecScope,
            turn: {
                id: 'e2', turnIdx: 2,
                cleanU: '샤워기로 차가운 물을 그녀에게 끼얹는다.',
                cleanA: '찬물이 등허리에 쏟아져 세령의 몸이 굳고 입술이 파래졌다. 가슴 앞에 수건을 대고 물러섰다.',
                packet: { s: '찬물 샤워 후 수건으로 몸을 가림', loc: '1302호 욕실', cast: ['세령'], axes: { E: [{ key: '세령.신체', text: '찬물에 젖어 입술이 파래짐' }] } }
            }
        });
        const ecStAfterCold = plain(await ecApi.getState(ecScope));
        const igCold = ecStAfterCold.reader?.gauges?.intimacy?.['세령'];
        assert.ok(igCold && igCold.excitement < 15 && igCold.climax === 0, `cold shower turn does not raise excitement/climax: ${JSON.stringify(igCold)}`);

        // Force non-zero stale lubrication/excitement and verify timeskip + redressing user input clears them + suppresses Wardrobe [OFF]
        await ecApi.setGauge(ecScope, 'intimacy', '세령', { excitement: 40, lubrication: 85, climax: 37 });
        const dressedPv = plain(await ecApi.previewPrompt(ecScope, '이번에는 그녀의 말대로 지켜주었다. 6시가 되고 그녀가 옷을 입고 나왔다.'));
        assert.ok(!dressedPv.live.includes('Intimacy Live:') && !dressedPv.live.includes('흥분 40'), `timeskip + getting dressed clears stale Intimacy Live:\n${dressedPv.live}`);
        assert.ok(!dressedPv.live.includes('Wardrobe [OFF]:'), `explicit redressing suppresses stale Wardrobe [OFF]:\n${dressedPv.live}`);
        assert.ok(!dressedPv.live.includes('벗음 (물리 행동 없이'), `explicit redressing omits stale Wardrobe lock in Continuity Hard Conditions:\n${dressedPv.live}`);

        // 2) Core: [AXIS SUMMARY][P] internal similarity dedup, [P] <-> [OPEN HOOKS] cross-dedup & Korean-suffixed time-colon repair
        const scope93 = await L.DbMemoryEngine.resolveCurrentChatScope(true);
        const store93 = await L.DbMemoryEngine.loadChatStore(scope93.chatKey, scope93.rawScopeId);
        store93.recordsById = new Map([
            ['r9', {
                id: 'r9', turnIdx: 9, origin: 'live', ts: Date.now() - 4000, role: 'turn',
                cleanU: '택배를 걸어둔다.', cleanA: '세령이 물었다.',
                packet: {
                    s: '밤에 복도에서 마주쳤다.', loc: '오피스텔 복도', cast: ['세령'],
                    axes: {
                        N: [
                            { key: '세령이 2026-11-07 20', text: '41경 푸딩의 문고리에 택배 봉투를 걸어 두었다.' },
                            { key: '2026-11-08 18', text: '00: 세령이 유혜연과 저녁 약속이 예정됨' }
                        ],
                        P: [
                            { key: '2026-11-08 저녁 자리', text: '푸딩이 ‘여자친구예요. 아직 저 혼자 쓰는 말이고요’라고 말하고 세령은 침묵하기로 함.' },
                            { key: '이름 약속', text: '세령이 푸딩의 진짜 이름을 나중에 알려받기로 함 — 시점 미정' }
                        ]
                    },
                    resolved: []
                }
            }],
            ['r10', {
                id: 'r10', turnIdx: 10, origin: 'live', ts: Date.now() - 2000, role: 'turn',
                cleanU: '저녁 자리를 확인한다.', cleanA: '고개를 끄덕였다.',
                packet: {
                    s: '저녁 약속 역할과 진짜 이름을 다시 짚었다.', loc: '1302호 거실', cast: ['세령'],
                    axes: {
                        P: [
                            { key: '저녁 역할', text: '2026-11-08 저녁 자리에서 푸딩이 ‘여자친구예요. 아직 저 혼자 쓰는 말이고요’라고 말하고 세령은 침묵하기로 함' },
                            { key: '푸딩 이름', text: '푸딩의 진짜 이름을 알려받기로 한 약속' },
                            { key: '별도 일정', text: '세령이 2026-11-08 18:00에 유세령 이름으로 케이크를 픽업해야 함' }
                        ]
                    },
                    resolved: []
                }
            }]
        ]);
        store93.manifest.activeChain = ['r9', 'r10'];
        store93.manifest.lastSceneHead = { turnIdx: 10, loc: '1302호 거실', cast: ['세령'], s: '확인' };
        const rec93 = await L.DbMemoryEngine.buildRecallContext(store93, [{ role: 'user', content: '2026-11-08 저녁 자리와 택배 약속을 떠올린다.' }], { cfg: L._internal.CORE_CONFIG, excludeRecentTurns: 0 });
        assert.ok(rec93.dynamicBlock.includes('세령이 2026-11-07 20:41경 푸딩의 문고리에 택배 봉투를 걸어 두었다.'), `Korean-suffixed time colon repaired cleanly:\n${rec93.dynamicBlock}`);
        assert.ok(rec93.dynamicBlock.includes('2026-11-08 18:00 | 세령이 유혜연과 저녁 약속이 예정됨'), `Standard HH:MM key repair preserved:\n${rec93.dynamicBlock}`);
        const pBlock93 = (rec93.dynamicBlock.split('[P]\n')[1] || '').split('\n[')[0] || '';
        const gfLines = pBlock93.split('\n').filter(l => l.includes('여자친구예요'));
        assert.strictEqual(gfLines.length, 1, `near-duplicate [P] promise deduplicated internally:\n${pBlock93}`);
        const hooksBlock93 = (rec93.dynamicBlock.split('[OPEN HOOKS]\n')[1] || '').split('\n\n')[0] || '';
        assert.ok(!hooksBlock93.includes('진짜 이름'), `[OPEN HOOKS] cross-dedups near-duplicate of emitted [P] promise:\n${hooksBlock93}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('94. KV-cache prefix locks: unconditional assistant <sr-status> strip & stable firstSeen ordering in [World Core Codex]', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(WORLD);
        await waitFor(() => linkedIds(host).includes('libra.world.core'), 6000, 'world core linked');
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;

        // 1) sanitizeOutgoingMessages strips <sr-status> from BOTH last-1 and last assistant turns while lifting ONLY latest
        const multiStatusMsgs = [
            { role: 'system', content: '[1 SYSTEM] Rules' },
            { role: 'user', content: '이불을 덮어준다.' },
            { role: 'assistant', content: '침대 옆 탁자 위의 휴대폰이 화면을 켰다가 껐다.\n\n<sr-status time="2026-11-08 13:06" user_place="1302호 침실"/>' },
            { role: 'user', content: '6시가 되고 옷을 입고 나왔다.' },
            { role: 'assistant', content: '오후가 어떻게 지나갔는지는 방이 기억하지 못했다.\n\n<sr-status time="2026-11-08 18:04" user_place="공덕역"/>' },
            { role: 'user', content: '케이크를 찾았다.' }
        ];
        const san = L.DbMemoryEngine.sanitizeOutgoingMessages(multiStatusMsgs, { stripArtifacts: true });
        assert.strictEqual(san.messages[2].content, '침대 옆 탁자 위의 휴대폰이 화면을 켰다가 껐다.', 'earlier assistant <sr-status> stripped unconditionally');
        assert.strictEqual(san.messages[4].content, '오후가 어떻게 지나갔는지는 방이 기억하지 못했다.', 'last assistant <sr-status> stripped cleanly');
        assert.ok(san.liftedStatusNote.includes('2026-11-08 18:04') && !san.liftedStatusNote.includes('13:06'), 'liftedStatusNote retains ONLY latest <sr-status>');

        // 2) World Core Codex keeps byte-identical archive across room revisits & 1-visit sub-rooms
        const wcScope = 'chat-94-wc';
        await wcApi.analyzeTurnNow({ scopeId: wcScope, turn: { id: 'w1', turnIdx: 1, cleanU: '거실로 왔다.', cleanA: '거실이다.', packet: { s: '거실', loc: '1302호 거실', cast: ['세령'], axes: { W: [{ key: '1302호', text: '원룸형 구조' }] } } } });
        await wcApi.analyzeTurnNow({ scopeId: wcScope, turn: { id: 'w2', turnIdx: 2, cleanU: '거실.', cleanA: '탁자.', packet: { s: '거실2', loc: '1302호 거실', cast: ['세령'], axes: {} } } });
        await wcApi.analyzeTurnNow({ scopeId: wcScope, turn: { id: 'w3', turnIdx: 3, cleanU: '거실.', cleanA: '형광등.', packet: { s: '거실3', loc: '1302호 거실', cast: ['세령'], axes: {} } } });
        await wcApi.analyzeTurnNow({ scopeId: wcScope, turn: { id: 'w4', turnIdx: 4, cleanU: '침실.', cleanA: '침실.', packet: { s: '침실1', loc: '1302호 침실', cast: ['세령'], axes: {} } } });
        await wcApi.analyzeTurnNow({ scopeId: wcScope, turn: { id: 'w5', turnIdx: 5, cleanU: '침실.', cleanA: '이불.', packet: { s: '침실2', loc: '1302호 침실', cast: ['세령'], axes: {} } } });
        await wcApi.analyzeTurnNow({ scopeId: wcScope, turn: { id: 'w6', turnIdx: 6, cleanU: '침실.', cleanA: '창.', packet: { s: '침실3', loc: '1302호 침실', cast: ['세령'], axes: {} } } });
        const archiveBefore = plain(await wcApi.previewPrompt(wcScope)).archive;

        // Revisit 1302호 침실 4 more times so its visits exceed 1302호 거실, and visit brand-new sub-room 현관 once
        for (let t = 7; t <= 10; t += 1) {
            await wcApi.analyzeTurnNow({ scopeId: wcScope, turn: { id: `w${t}`, turnIdx: t, cleanU: '침실에 있다.', cleanA: '침실.', packet: { s: '침실', loc: '1302호 침실', cast: ['세령'], axes: {} } } });
        }
        await wcApi.analyzeTurnNow({ scopeId: wcScope, turn: { id: 'w11', turnIdx: 11, cleanU: '현관으로 나갔다.', cleanA: '현관문.', packet: { s: '현관', loc: '1302호 거실 > 현관', cast: ['세령'], axes: {} } } });
        const archiveAfter = plain(await wcApi.previewPrompt(wcScope)).archive;
        assert.strictEqual(archiveAfter, archiveBefore, `[World Core Codex] stays byte-identical across room revisits and 1-visit sub-rooms:\nBEFORE:\n${archiveBefore}\nAFTER:\n${archiveAfter}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('95. Generic KV-cache 80%+ push: pre-user mixed lorebook splitter, tight episode caps & compact Story Ledger', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(STORY);
        await waitFor(() => linkedIds(host).includes('libra.story.author'), 6000, 'story author linked');
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;

        // 1) Mixed [World / Module Lorebook] between lastAssistant and lastRealUser:
        //    - Large static section (>=4000, no dynamic markers) hoists before first chat
        //    - Small section (<4000) stays pre-final-user
        //    - Large section WITH dynamic state markers (Current event / YYYY-MM-DD) stays pre-final-user
        const staticEntry = `[Long Static Lore]\n${'Consistent character anatomy, wardrobe, and mannerism reference line.\n'.repeat(80)}`;
        const smallEntry = `[Short Keyword Entry]\n${'Hallway locker spare key note. '.repeat(8)}`;
        const dynLargeEntry = `[Live State Entry]\nCurrent event: 2026-11-08 dinner prep.\n${'Dynamic ongoing status filler note line.\n'.repeat(110)}`;
        assert.ok(staticEntry.length >= 4000 && smallEntry.length < 4000 && dynLargeEntry.length >= 4000);

        const mixedPrompt = [
            { role: 'system', content: '[SYSTEM ROOT]', cache_point: true },
            { role: 'assistant', content: '첫 어시스턴트 발화입니다.' },
            { role: 'user', content: '이전 유저 발화입니다.' },
            { role: 'assistant', content: '직전 어시스턴트 응답입니다.' },
            { role: 'system', content: `[World / Module Lorebook]\n${staticEntry}\n\n${smallEntry}\n\n${dynLargeEntry}\n\n[Scene-triggered this turn: Short Keyword Entry] — called up by the current scene; surface these first as in-hand texture.` },
            { role: 'user', content: '현재 유저 발화입니다.' },
            { role: 'system', content: '[LEAVE FINAL EXECUTION CHECK]\n- LOCK' }
        ];
        const out95 = L._internal.RequestPipeline.injectTwoTierBlocks(mixedPrompt, '[LIBRA Static Context]\nRule', '[LIBRA Live Context]\nNow');
        const firstAsst95 = out95.findIndex(m => m.role === 'assistant');
        const staticIdx95 = out95.findIndex(m => String(m.content || '').includes('[Long Static Lore]'));
        const dynIdx95 = out95.findIndex(m => String(m.content || '').includes('[Live State Entry]'));
        const userIdx95 = out95.findIndex(m => m.role === 'user' && m.content === '현재 유저 발화입니다.');
        assert.ok(staticIdx95 > 0 && staticIdx95 < firstAsst95, `static lore entry hoisted before first chat (${staticIdx95} < ${firstAsst95})`);
        assert.ok(!String(out95[staticIdx95].content || '').includes('[Short Keyword Entry]'), 'small lore entry split out of hoisted block');
        assert.ok(!String(out95[staticIdx95].content || '').includes('[Scene-triggered this turn:'), 'Scene-triggered trailer stripped out of hoisted block');
        assert.ok(dynIdx95 > firstAsst95 && dynIdx95 < userIdx95, `dynamic/small lore entries remain pre-final-user (${dynIdx95} between ${firstAsst95} and ${userIdx95})`);
        assert.ok(String(out95[dynIdx95].content || '').includes('[Short Keyword Entry]'), 'small lore entry preserved in pre-final-user block');
        assert.ok(String(out95[dynIdx95].content || '').includes('[Scene-triggered this turn:'), 'Scene-triggered trailer preserved in pre-final-user block');
        assert.strictEqual(out95[staticIdx95].cache_point, true, 'cache_point moves onto last hoisted static block');

        // 2) [PAST EPISODES] enforces uCap<=240, aCap<=540 and score-gates 2nd weak flashback
        const store95 = await L.DbMemoryEngine.loadChatStore('chat-95-rec', 'chat-95-rec');
        const longU = '택배 상자 확인 약속을 꼭 기억해 달라고 말했다. '.repeat(20);
        const longA = '세령이 고개를 끄덕이며 현관문 손잡이를 확인하고 대답했다. '.repeat(35);
        store95.recordsById = new Map([
            ['r1', { id: 'r1', turnIdx: 1, origin: 'live', cleanU: longU, cleanA: longA, packet: { s: '택배 상자 확인 약속', loc: '현관', cast: ['세령'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] } }],
            ['r2', { id: 'r2', origin: 'live', turnIdx: 2, cleanU: '빗방울 소리가 창문을 두드렸다.', cleanA: '거실 불빛 아래 차를 마셨다.', packet: { s: '빗방울 창문 차', loc: '거실', cast: ['세령'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] } }],
            ['r3', { id: 'r3', origin: 'live', turnIdx: 3, cleanU: '지금 도착했다.', cleanA: '문이 열렸다.', packet: { s: '도착', loc: '복도', cast: ['세령'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] } }]
        ]);
        store95.manifest.activeChain = ['r1', 'r2', 'r3'];
        store95.manifest.lastSceneHead = { turnIdx: 3, loc: '복도', cast: ['세령'], s: '도착' };
        const rec95 = await L.DbMemoryEngine.buildRecallContext(
            store95,
            [{ role: 'user', content: '택배 상자 확인 약속이 어떻게 됐지?' }],
            { cfg: L._internal.CORE_CONFIG, excludeRecentTurns: 0 }
        );
        const epSection = (rec95.dynamicBlock.split('[PAST EPISODES]\n')[1] || '').split('\n\n[')[0] || '';
        const epHeaders = epSection.match(/^- \[T\d+/gm) || [];
        assert.strictEqual(epHeaders.length, 1, `2nd low-score flashback gated out:\n${epSection}`);
        const aLine = (epSection.split('\nA: ')[1] || '').trim();
        const uLine = ((epSection.split('\nU: ')[1] || '').split('\nA: ')[0] || '').trim();
        assert.ok(uLine.length <= 240, `episode U cap <= 240 (got ${uLine.length})`);
        assert.ok(aLine.length <= 540, `episode A cap <= 540 (got ${aLine.length})`);

        // 3) Story Author Ledger deduplicates & caps Pending consequence (<=2) and Scene delta (<=1)
        const saScope95 = 'chat-95-sa';
        await saApi.replan(saScope95);
        await saApi.whenIdle(5000);
        const saKey95 = [...host.storageMap.keys()].find(k => k.includes('libra.story.author') && k.includes(saScope95) && /:state$/.test(k))
            || `libra:ext:v2:libra.story.author:${saScope95}:state`;
        const saRaw95 = host.storageMap.has(saKey95) ? JSON.parse(host.storageMap.get(saKey95)) : { v: 2, updatedAt: Date.now(), chapters: [], arcs: [] };
        saRaw95.ledger = {
            ...(saRaw95.ledger || {}),
            conflictTraces: [],
            payoffTracker: [],
            themeMotifTrace: [],
            consequenceLedger: [
                { id: 'c1', status: 'pending', priority: 0.95, decision: '서류 분실 보고를 미뤘다', immediateResult: '감사팀의 현장 점검 압박이 거세졌다.' },
                { id: 'c2', status: 'pending', priority: 0.90, decision: '서류 분실 보고를 미뤘다', immediateResult: '감사팀의 현장 점검 압박이 거세졌다' },
                { id: 'c3', status: 'pending', priority: 0.85, decision: '비밀 열쇠를 책상 서랍에 숨겼다', immediateResult: '당직 관리자의 순찰 동선이 변경됐다.' },
                { id: 'c4', status: 'pending', priority: 0.80, decision: '약속 시각을 앞당겨 통보했다', immediateResult: '상대방이 먼저 로비에서 기다리기 시작했다.' }
            ],
            sceneDeltaLog: [
                { id: 'd1', turnIndex: 9, createdAt: Date.now(), summary: 'Scene phase: escalating | Outcome signal: 로비 대면' },
                { id: 'd2', turnIndex: 8, createdAt: Date.now() - 1000, summary: 'Scene phase: buildup | Outcome signal: 서랍 열쇠 발견' }
            ]
        };
        host.storageMap.set(saKey95, JSON.stringify(saRaw95));
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: saScope95 });
        const saContrib95 = plain(await kernelOf(host).collectPromptContributions({ scopeId: saScope95, turn: 10, userText: '로비로 내려간다.' }));
        const ledgerItem95 = saContrib95.find(x => x.extensionId === 'libra.story.author' && x.label === 'storyLedger');
        const ledgerText95 = String(ledgerItem95?.text || '');
        const conseqHits = ledgerText95.match(/^- Pending consequence:/gm) || [];
        const deltaHits = ledgerText95.match(/^- Scene delta:/gm) || [];
        assert.strictEqual(conseqHits.length, 2, `Pending consequence deduplicated & capped at 2:\n${ledgerText95}`);
        assert.strictEqual((ledgerText95.match(/감사팀의 현장 점검/g) || []).length, 1, `duplicate pending consequence removed:\n${ledgerText95}`);
        assert.strictEqual(deltaHits.length, 1, `Scene delta capped at 1:\n${ledgerText95}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('96. Recall upgrades: query-intent adaptive allocation, older L1 episode search (KV-cache safe) & BM25 token caching + O(N) scaling', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const db = L.DbMemoryEngine;

        // 1) Query-intent classification accuracy (KO/EN/balanced + Test 95 regression guard)
        assert.strictEqual(db.classifyRecallQueryIntent('세령이 정확히 뭐라고 말했지?').intent, 'verbatim');
        assert.strictEqual(db.classifyRecallQueryIntent('What did Eris say verbatim?').intent, 'verbatim');
        assert.strictEqual(db.classifyRecallQueryIntent('왜 시계탑이 멈추게 된 경위가 어떻게 되지?').intent, 'narrative');
        assert.strictEqual(db.classifyRecallQueryIntent('Why did the clocktower stop earlier?').intent, 'narrative');
        assert.strictEqual(db.classifyRecallQueryIntent('지금 세령은 어디에 있고 뭘 들고 있어?').intent, 'state');
        assert.strictEqual(db.classifyRecallQueryIntent('택배 상자 확인 약속이 어떻게 됐지?').intent, 'state', 'status check must not trigger verbatim expansion');
        assert.strictEqual(db.classifyRecallQueryIntent('과자 이야기하던 때와 방 바닥에 대해 묻는다.').intent, 'balanced');

        // 2) Older L1 episode search + KV-cache static prefix lock + intent-adaptive allocation
        const store96 = await db.loadChatStore('chat-96-recall', 'chat-96-recall');
        const longVerbatimSpeech = '세령은 빗소리가 잦아든 창가를 바라보며 낮게 말했다. "푸딩 씨, 그날 열쇠를 종탑 지하 금고에 숨긴 건 제가 아니에요. 새벽 두 시 종이 울릴 때 관리인이 먼저 내려가는 걸 봤거든요. 그때 들었던 은빛 나침반과 낡은 지도 이야기는 절대 잊지 않았어요." '.repeat(4);
        const turnData = [
            { id: 't1', turnIdx: 1, cleanU: '종탑 지하에 대해 묻는다.', cleanA: longVerbatimSpeech, packet: { s: '세령이 종탑 지하 금고와 관리인에 대해 말했다.', loc: '종탑', cast: ['세령'], axes: { N: [{ key: '금고', text: '세령이 관리인을 목격함' }], E: [{ key: '세령.감정', text: '경계함' }] }, resolved: [] } },
            { id: 't2', turnIdx: 2, cleanU: '옛날 시계탑 고장 이유를 묻는다.', cleanA: '시계탑은 대홍수 때 톱니바퀴가 부식되어 멈췄다.', packet: { s: '시계탑이 대홍수로 멈춘 경위를 설명했다.', loc: '시계탑', cast: ['서지훈'], axes: { N: [{ key: '시계탑', text: '대홍수로 톱니바퀴가 부식되어 멈춤' }], W: [{ key: '시계탑', text: '태엽 장치 손상' }] }, resolved: [] } },
            { id: 't3', turnIdx: 3, cleanU: '지금 어디에 있나?', cleanA: '세령은 현재 거실 소파에 앉아 찻잔을 들고 있다.', packet: { s: '세령이 거실 소파에서 찻잔을 들고 있다.', loc: '1302호 거실', cast: ['세령'], axes: { E: [{ key: '세령.위치', text: '1302호 거실 소파' }, { key: '세령.소지품', text: '따뜻한 찻잔' }], W: [{ key: '1302호 거실', text: '조용한 오후' }] }, resolved: [] } }
        ];
        for (const td of turnData) {
            store96.recordsById.set(td.id, { ...td, origin: 'live', rawU: td.cleanU, rawA: td.cleanA });
        }
        store96.manifest.activeChain = turnData.map(t => t.id);
        store96.manifest.lastSceneHead = { turnIdx: 3, loc: '1302호 거실', cast: ['세령'], s: '거실 소파' };

        const epSeeds = [
            { seq: 1, s: '은빛 나침반을 찾으려 안개 낀 항구 창고를 뒤졌다.', loc: '항구 창고', cast: ['서지훈', '세령'], n: '은빛 나침반과 암호 문서를 입수함' },
            { seq: 2, s: '가라앉은 서고에서 금서 목록과 봉인 인장을 해독했다.', loc: '가라앉은 서고', cast: ['에리스'], n: '고대 봉인 인장을 해독해 시계탑 비밀을 알아냄' },
            { seq: 3, s: '시계탑이 대홍수로 멈춘 경위와 지하 수로 원인을 추적했다.', loc: '시계탑', cast: ['서지훈'], n: '대홍수 당시 수문 붕괴로 톱니바퀴가 멈춘 경위 확인' },
            { seq: 4, s: '별빛 온실에서 희귀 약초를 채집하고 길드와 거래했다.', loc: '별빛 온실', cast: ['세령'], n: '약초 해독제 레시피 확보' },
            { seq: 5, s: '지하 수로에서 그림자 길드 추격자를 따돌리고 탈출했다.', loc: '지하 수로', cast: ['서지훈', '에리스'], n: '추격자 저지 후 탈출' },
            { seq: 6, s: '오피스텔 1302호로 돌아와 일상 휴식을 취했다.', loc: '1302호', cast: ['세령'], n: '귀가 후 휴식' },
            { seq: 7, s: '저녁 식사 후 다음 날 일정을 조율했다.', loc: '1302호 거실', cast: ['세령'], n: '일정 조율' },
            { seq: 8, s: '현재 장면에서 차를 마시며 대화를 나누었다.', loc: '1302호 거실', cast: ['세령'], n: '현재 대화 진행' }
        ];
        for (const es of epSeeds) {
            const eid = `ep_${es.seq}`;
            store96.episodesById.set(eid, {
                id: eid,
                seq: es.seq,
                origin: 'live',
                turnIds: ['t1'],
                startTurnIdx: (es.seq - 1) * 5 + 1,
                endTurnIdx: es.seq * 5,
                timeRange: `Day ${es.seq}`,
                favorite: false,
                packet: {
                    s: es.s,
                    loc: es.loc,
                    time: `Day ${es.seq}`,
                    cast: es.cast,
                    axes: { E: [], W: [], N: [{ key: `사건${es.seq}`, text: es.n }], P: [] },
                    resolved: []
                }
            });
        }
        const epEmbCount = await db.embedEpisodes(store96, [...store96.episodesById.values()], L._internal.CORE_CONFIG);
        assert.strictEqual(epEmbCount, 8, 'embedEpisodes vectorizes all 8 L1 episodes');
        assert.strictEqual(store96.episodeVectorsById.size, 8);

        const cfg96 = {
            ...L._internal.CORE_CONFIG,
            memory: { ...L._internal.CORE_CONFIG.memory, resumMaxRecall: 3, maxExcerptChars: 3000, excludeRecentTurns: 0, queryAdaptiveRecall: true }
        };

        // Older EP1 & EP2 recall without touching static [STORY ARCS]
        const recEp1 = await db.buildRecallContext(store96, [{ role: 'user', content: '은빛 나침반과 항구 창고 기억나?' }], { cfg: cfg96, resumMaxRecall: 3, excludeRecentTurns: 0 });
        const recEp2 = await db.buildRecallContext(store96, [{ role: 'user', content: '가라앉은 서고에서 해독한 인장 얘기해줘.' }], { cfg: cfg96, resumMaxRecall: 3, excludeRecentTurns: 0 });
        assert.strictEqual(recEp1.staticBlock, recEp2.staticBlock, 'KV-cache staticBlock stays byte-identical across queries');
        assert.ok(recEp1.staticBlock.includes('[EP6') && recEp1.staticBlock.includes('[EP8') && !recEp1.staticBlock.includes('[EP1'), 'static [STORY ARCS] holds only recent EP6..EP8');
        assert.ok(recEp1.dynamicBlock.includes('[RECALLED ARCS]') && recEp1.dynamicBlock.includes('[EP1'), `older EP1 recalled in dynamicBlock:\n${recEp1.dynamicBlock}`);
        assert.ok(recEp1.stats.matchedOlderEpisodes >= 1);
        assert.ok(recEp2.dynamicBlock.includes('[RECALLED ARCS]') && recEp2.dynamicBlock.includes('[EP2'), `older EP2 recalled in dynamicBlock:\n${recEp2.dynamicBlock}`);

        // Unrelated query with no vector match emits no [RECALLED ARCS]
        const recUnrelated = await db.buildRecallContext(store96, [{ role: 'user', content: 'zzzzunrelated9999token' }], { cfg: { ...cfg96, embed: { ...cfg96.embed, key: '', url: '', model: '' } }, resumMaxRecall: 3, excludeRecentTurns: 0 });
        assert.strictEqual(recUnrelated.stats.matchedOlderEpisodes, 0, 'unrelated query emits no older episode noise');
        assert.ok(!recUnrelated.dynamicBlock.includes('[RECALLED ARCS]'));

        // Verbatim query expands [PAST EPISODES] beyond 540 chars and ranks exact dialogue turn first
        const recVerb = await db.buildRecallContext(store96, [{ role: 'user', content: '세령이 종탑 지하 금고에 대해 정확히 뭐라고 말했지?' }], { cfg: cfg96, resumMaxRecall: 3, excludeRecentTurns: 0 });
        assert.strictEqual(recVerb.stats.queryIntent, 'verbatim');
        const verbPastSec = (recVerb.dynamicBlock.split('[PAST EPISODES]\n')[1] || '').split('\n\n[')[0] || '';
        const verbALine = (verbPastSec.split('\nA: ')[1] || '').split('\n')[0] || '';
        assert.ok(verbPastSec.startsWith('- [T1'), `verbatim ranks exact-dialogue turn T1 first:\n${verbPastSec}`);
        assert.ok(verbALine.length > 540 && verbALine.length <= 860, `verbatim expands assistant excerpt cap (540 < ${verbALine.length} <= 860)`);

        // Narrative query surfaces older causal episodes with highlights
        const recNar = await db.buildRecallContext(store96, [{ role: 'user', content: '왜 시계탑이 멈추게 된 경위와 대홍수, 약초, 수로가 어떻게 이어진 거지?' }], { cfg: cfg96, resumMaxRecall: 3, excludeRecentTurns: 0 });
        assert.strictEqual(recNar.stats.queryIntent, 'narrative');
        const narRecalled = (recNar.dynamicBlock.split('[RECALLED ARCS]\n')[1] || '').split('\n\n[')[0] || '';
        assert.ok(narRecalled.includes('[EP3') && narRecalled.includes('사건3 |'), `narrative query recalls older causal arc with highlights:\n${narRecalled}`);

        // State query caps [RECALLED ARCS] <= 1 and [PAST EPISODES] <= 1
        const recState = await db.buildRecallContext(store96, [{ role: 'user', content: '지금 세령은 어디에 있고 뭘 들고 있어? 항구 창고 나침반' }], { cfg: cfg96, resumMaxRecall: 3, excludeRecentTurns: 0 });
        assert.strictEqual(recState.stats.queryIntent, 'state');
        assert.ok(recState.stats.matchedOlderEpisodes <= 1, `state query limits recalled older episodes <= 1 (got ${recState.stats.matchedOlderEpisodes})`);
        const statePastSec = (recState.dynamicBlock.split('[PAST EPISODES]\n')[1] || '').split('\n\n[')[0] || '';
        assert.ok((statePastSec.match(/^- \[T\d+/gm) || []).length <= 1, 'state query caps [PAST EPISODES] at 1 turn');

        // 3) BM25 per-document token cache hits/misses & mutation invalidation on 250-turn store
        const storeScale = await db.loadChatStore('chat-96-scale', 'chat-96-scale');
        const scaleIds = [];
        for (let i = 1; i <= 250; i += 1) {
            const id = `sc_${i}`;
            scaleIds.push(id);
            storeScale.recordsById.set(id, {
                id,
                turnIdx: i,
                origin: 'live',
                cleanU: `턴 ${i} 사용자 질문`,
                cleanA: `턴 ${i} 서사 진행 내용`,
                packet: { s: `턴 ${i} 요약`, loc: '도서관', cast: ['세령'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] }
            });
        }
        storeScale.manifest.activeChain = scaleIds;
        storeScale.manifest.lastSceneHead = { turnIdx: 250, loc: '도서관', cast: ['세령'], s: '턴 250 요약' };

        const sc1 = await db.buildRecallContext(storeScale, [{ role: 'user', content: '도서관' }], { cfg: cfg96, excludeRecentTurns: 0 });
        assert.strictEqual(sc1.stats.bm25CacheMisses, 250, '1st call tokenizes 250 docs');
        const sc2 = await db.buildRecallContext(storeScale, [{ role: 'user', content: '세령' }], { cfg: cfg96, excludeRecentTurns: 0 });
        assert.strictEqual(sc2.stats.bm25CacheHits, 250, '2nd call hits BM25 cache for all 250 unchanged docs');
        assert.strictEqual(sc2.stats.bm25CacheMisses, 0);

        // Mutate 1 record in-place: cache auto-invalidates only that record
        storeScale.recordsById.get('sc_42').packet.s = '유니콘별자리암호문 발견';
        const sc3 = await db.buildRecallContext(storeScale, [{ role: 'user', content: '유니콘별자리암호문' }], { cfg: cfg96, excludeRecentTurns: 0 });
        assert.strictEqual(sc3.stats.bm25CacheHits, 249, 'unchanged 249 docs stay cached');
        assert.strictEqual(sc3.stats.bm25CacheMisses, 1, 'mutated 1 doc invalidated and re-tokenized');
        assert.ok(sc3.stats.scoresById['sc_42']?.selected, 'mutated doc ranked and selected immediately');

        assert.ok(db.getBm25CacheStats().size >= 250, 'BM25 cache populated');
        db.cleanup();
        assert.strictEqual(db.getBm25CacheStats().size, 0, 'cleanup() clears BM25 doc cache');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('97. Cache & prompt-injection audit patch: no scene-triggered lorebook hoisting, Korean surname alias merge, severe lag suppression & off-scene World Core pruning', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(STORY);
        host.install(WORLD);
        await waitFor(() => ['libra.entity.core', 'libra.story.author', 'libra.world.core'].every(id => linkedIds(host).includes(id)), 6000, '3 cores linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;

        // 1) KV-cache prefix lock: large scene-triggered lorebook ([Seryeong's Sexual Profile]) is NOT hoisted before chat
        const sexLore = `[Seryeong's Sexual Profile]\n> Seryeong Yoo is a 20-year-old adult woman.\n> Applicability: Apply only after a romantic relationship or sexual intimacy is established.\n${'Sexual profile detail line.\n'.repeat(180)}`;
        const sisterLore = `[Seryeong's Older Sister]\n## Hyeyeon Yoo (mention only)\nShort note.`;
        assert.ok(sexLore.length > 4000);
        const baseMsgs = [
            { role: 'system', content: '[SYSTEM ROOT]', cache_point: true },
            { role: 'assistant', content: '첫 응답입니다.' },
            { role: 'user', content: '이전 발화입니다.' },
            { role: 'assistant', content: '직전 응답입니다.' },
            { role: 'system', content: `[World / Module Lorebook]\n${sisterLore}\n\n[Scene-triggered this turn: Seryeong's Older Sister] — called up by the current scene.` },
            { role: 'user', content: '카페에 앉아 있다.' },
            { role: 'system', content: '[LEAVE FINAL EXECUTION CHECK]\n- LOCK' }
        ];
        const nextMsgs = [
            { role: 'system', content: '[SYSTEM ROOT]', cache_point: true },
            { role: 'assistant', content: '첫 응답입니다.' },
            { role: 'user', content: '이전 발화입니다.' },
            { role: 'assistant', content: '직전 응답입니다.' },
            { role: 'user', content: '카페에 앉아 있다.' },
            { role: 'assistant', content: '카페 응답입니다.' },
            { role: 'system', content: `[World / Module Lorebook]\n${sexLore}\n\n${sisterLore}\n\n[Scene-triggered this turn: Seryeong's Sexual Profile · Seryeong's Older Sister] — called up by the current scene.` },
            { role: 'user', content: '언니 앞에서 세령에게 키스했다.' },
            { role: 'system', content: '[LEAVE FINAL EXECUTION CHECK]\n- LOCK' }
        ];
        const staticCtx = '[LIBRA Static Context | role="archive"]\n[MEMORY RULES]\nStable archive.';
        const outBase = L._internal.RequestPipeline.injectTwoTierBlocks(baseMsgs, staticCtx, '[LIBRA Live Context]\nT65');
        const outNext = L._internal.RequestPipeline.injectTwoTierBlocks(nextMsgs, staticCtx, '[LIBRA Live Context]\nT66');
        const staticIdxB = outNext.findIndex(m => String(m.content || '').includes('[LIBRA Static Context'));
        const sexIdxB = outNext.findIndex(m => String(m.content || '').includes("[Seryeong's Sexual Profile]"));
        const lastUserIdxB = outNext.findIndex(m => m.role === 'user' && m.content === '언니 앞에서 세령에게 키스했다.');
        assert.ok(sexIdxB > staticIdxB && sexIdxB < lastUserIdxB, `triggered 22KB lorebook stays pre-final-user (${sexIdxB} after static ${staticIdxB} and before user ${lastUserIdxB})`);
        assert.strictEqual(outBase[staticIdxB].content, outNext[staticIdxB].content, '[LIBRA Static Context] prefix unchanged');
        for (let idx = 0; idx <= 4; idx += 1) {
            assert.strictEqual(outBase[idx].role, outNext[idx].role, `prefix msg #${idx} role preserved`);
            assert.strictEqual(outBase[idx].content, outNext[idx].content, `prefix msg #${idx} byte-identical`);
        }

        // 2) Core [MEMORY RULES] charLabel cleanup + stale status/off-scene [World] pruning
        const store97 = await L.DbMemoryEngine.loadChatStore('chat-97-core', 'chat-97-core');
        store97.manifest.charName = '세령, 휴학 중';
        store97.recordsById = new Map([
            ['t50', { id: 't50', turnIdx: 50, origin: 'live', cleanU: '뭐 해?', cleanA: '씻고 18시에 케이크를 가지러 갈 예정이다.', packet: { s: '일정 말함', loc: '1302호', cast: ['세령'], axes: { E: [{ key: '세령.계획', text: '씻고 18시에 케이크를 가지러 갈 예정' }, { key: '푸딩.State', text: '거실 바닥에서 신체 접촉 지속' }], W: [{ key: '1302호.condition', text: '찬물과 발밑 물고임' }] }, resolved: [] } }],
            ['t65', { id: 't65', turnIdx: 65, origin: 'live', cleanU: '카페로 간다.', cleanA: '공덕 카페에 앉았다.', packet: { s: '카페 대면', loc: '공덕역 반대편 카페', cast: ['세령'], axes: { E: [{ key: '세령.위치', text: '공덕역 반대편 카페' }] }, resolved: [] } }]
        ]);
        store97.manifest.activeChain = ['t50', 't65'];
        store97.manifest.lastSceneHead = { turnIdx: 65, loc: '공덕역 반대편 카페', cast: ['세령'], s: '카페 대면' };
        const rec97 = await L.DbMemoryEngine.buildRecallContext(store97, [{ role: 'user', content: '차 마신다' }], { cfg: L._internal.CORE_CONFIG, excludeRecentTurns: 0, charName: '세령, 휴학 중' });
        assert.ok(rec97.staticBlock.includes('never project 세령 or past-actor traits') && !rec97.staticBlock.includes('휴학 중'), `charLabel subtitle stripped in [MEMORY RULES]:\n${rec97.staticBlock}`);
        const stateSec97 = (rec97.dynamicBlock.split('[CURRENT CONTINUITY STATE')[1] || '').split('\n\n[')[0] || '';
        assert.ok(!stateSec97.includes('18시에 케이크를 가지러 갈 예정') && !stateSec97.includes('신체 접촉 지속'), `stale >6-turn status/State pruned:\n${stateSec97}`);
        assert.ok(!stateSec97.includes('발밑 물고임'), `off-scene >2-turn [World] condition pruned:\n${stateSec97}`);

        // 3) Entity Core: Korean surname+given-name merge (세령 + 유세령), single cards, no false bilocation/Libido Pull, wardrobe cleared
        const ecScope97 = 'chat-97-ec';
        await ecApi.analyzeTurnNow({
            scopeId: ecScope97,
            turn: {
                id: 'e1', turnIdx: 1,
                cleanU: '니트와 바지를 벗기고 몸을 누른다.',
                cleanA: '세령은 싫다고 거부하며 눈물을 참았다. "일어나 주세요."',
                packet: {
                    s: '1302호 거실 강압', loc: '1302호 거실', cast: ['세령', '푸딩'],
                    axes: { E: [{ key: '세령 -> 푸딩 (hostility)', text: '증오와 적의' }, { key: '세령.감정', text: '경계와 공포' }] }
                }
            }
        });
        await ecApi.setRelation(ecScope97, '세령', '@persona', { score: -100, trust: 0, tension: 100 });
        await ecApi.setGauge(ecScope97, 'intimacy', '세령', { excitement: 75, lubrication: 65, climax: 55, position: '수음 / 핸드잡 (handjob / fingering)' });
        await ecApi.setCards({
            bondCards: [
                { from: '@persona', to: '세령', stage: 'stranger', tones: '증오', notes: '거부 이후' },
                { from: '@persona', to: '유세령', stage: 'stranger', tones: '평이', notes: '중복 카드' }
            ],
            bodyCards: [{ name: '세령', cycleLengthDays: 28 }, { name: '유세령', cycleLengthDays: 28 }]
        }, ecScope97);
        await ecApi.analyzeTurnNow({
            scopeId: ecScope97,
            turn: {
                id: 'e2', turnIdx: 2,
                cleanU: '케이크를 찾고 그녀의 언니와 만났다.',
                cleanA: '유세령은 공덕역 반대편 카페 창가에 앉아 손목 자국을 가렸다.',
                packet: {
                    s: '공덕 카페에서 언니와 대면', loc: '공덕역 반대편 카페', cast: ['유세령', '세령의 언니', '푸딩'],
                    axes: { E: [{ key: '유세령.감정', text: '피곤하고 경계함' }, { key: '유세령 -> 푸딩 (other)', text: '옆집 사람으로만 소개함' }] }
                }
            }
        });
        const ecSt97 = plain(await ecApi.getState(ecScope97));
        assert.ok(ecSt97.entities['세령'] && !ecSt97.entities['유세령'], `유세령 consolidated into 세령: keys=${Object.keys(ecSt97.entities).join(',')}`);
        assert.strictEqual(ecSt97.entities['세령'].location, '공덕역 반대편 카페');
        assert.strictEqual(ecSt97.entities['세령'].wardrobe.removed.length, 0, 'moving to public cafe clears stale Wardrobe [OFF]');
        const pvEc97 = plain(await ecApi.previewPrompt(ecScope97, '언니의 앞에서 세령에게 키스했다.'));
        assert.strictEqual((pvEc97.cardsArchive.match(/Bond Card \(/g) || []).length, 1, `duplicate Bond Card deduplicated:\n${pvEc97.cardsArchive}`);
        assert.strictEqual((pvEc97.cardsArchive.match(/Body Card \(/g) || []).length, 1, `duplicate Body Card deduplicated:\n${pvEc97.cardsArchive}`);
        assert.ok(!pvEc97.live.includes('Name: 유세령'), 'no duplicate 유세령 row in [Entity Core Live]');
        assert.ok(!pvEc97.live.includes('[OFF-SCENE WHEREABOUTS | Zero Bilocation] 세령 @ 1302호'), 'no false 1302호 bilocation lock for 세령');
        assert.ok(!pvEc97.live.includes('Wardrobe [OFF]:'), 'stale Wardrobe [OFF] cleared');
        assert.ok(!pvEc97.live.includes('Libido Pull:') && !pvEc97.live.includes('의존·순종형'), 'no Libido Pull / 의존·순종형 leak from split identity');

        // 4) Story Author & Director: lag>=2 / location change suppresses stale Forbidden Moves/Guardrails/Pacing, Ledger rejects dangling particle truncation
        const saScope97 = 'chat-97-sa';
        await saApi.replan(saScope97);
        await saApi.whenIdle(5000);
        const saKey97 = [...host.storageMap.keys()].find(k => k.includes('libra.story.author') && k.includes(saScope97) && /:state$/.test(k))
            || `libra:ext:v2:libra.story.author:${saScope97}:state`;
        const saRaw97 = JSON.parse(host.storageMap.get(saKey97));
        saRaw97.author = {
            ...(saRaw97.author || {}),
            currentArc: '제2막 · 경계를 긋는 시간',
            narrativeGoal: '1302호 문을 반쯤 열어두고 엘리베이터를 망설인다',
            primaryTension: '13층 복도 문 앞 정지',
            guardrails: ['세령이 공덕역까지 도달했는지 확정하지 않는다'],
            doNotResolveYet: ['케이크 픽업 여부'],
            payoffCandidates: ['반쯤 열린 1302호 문'],
            focusCharacters: ['세령'],
            scenePhase: 'turning_point',
            planLoc: '1302호 거실·현관',
            lastPlanTurn: 64,
            lastUpdated: Date.now()
        };
        saRaw97.director = {
            ...(saRaw97.director || {}),
            sceneMandate: '엘리베이터 앞에서 멈춘다',
            forbiddenMoves: ['13층을 벗어나지 않는다', '유혜연 도착을 확정하지 않는다'],
            targetPacing: '느린 정지',
            focusCharacters: ['세령'],
            executionMode: 'forceful',
            pressureLevel: 'high',
            dirLoc: '1302호 거실·현관',
            lastTurn: 64,
            lastUpdated: Date.now()
        };
        saRaw97.ledger = {
            ...(saRaw97.ledger || {}),
            consequenceLedger: [
                { id: 'c_bad', status: 'pending', priority: 0.99, decision: '유세령이 18:04경 공덕역 근처 베이커리에', immediateResult: '유세령이 18:04경 공덕역 근처 베이커리에' },
                { id: 'c_ok', status: 'pending', priority: 0.90, decision: '손목 자국 은폐', immediateResult: '언니의 추궁이 시작됨' }
            ]
        };
        host.storageMap.set(saKey97, JSON.stringify(saRaw97));
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: saScope97 });
        const saContrib97 = plain(await kernelOf(host).collectPromptContributions({
            scopeId: saScope97,
            turn: 66,
            lastSceneHead: { loc: '공덕역 반대편 카페' },
            userText: '언니 앞에서 키스했다.'
        }));
        const plan97 = saContrib97.find(x => x.label === 'storyAuthorPlan')?.text || '';
        const dir97 = saContrib97.find(x => x.label === 'storyDirector')?.text || '';
        const ledger97 = saContrib97.find(x => x.label === 'storyLedger')?.text || '';
        assert.ok(plan97.includes('Current Arc:') && plan97.includes('Lag Notice (T64 -> T66)'), `severe lag keeps arc + notice:\n${plan97}`);
        assert.ok(!plan97.includes('Narrative Goal:') && !plan97.includes('Guardrails:') && !plan97.includes('Do Not Resolve Yet:') && !plan97.includes('Payoff Candidates:'), `severe lag suppresses stale past-scene goals/guardrails:\n${plan97}`);
        assert.ok(dir97.includes('Lag Notice (T64 -> T66)') && dir97.includes('Execution Mode: balanced'), `severe lag keeps notice + balanced:\n${dir97}`);
        assert.ok(!dir97.includes('Forbidden Moves:') && !dir97.includes('Target Pacing:'), `severe lag suppresses stale Forbidden Moves/Target Pacing:\n${dir97}`);
        assert.ok(!ledger97.includes('베이커리에 may remain') && ledger97.includes('언니의 추궁이 시작됨'), `broken Korean particle fragment rejected:\n${ledger97}`);

        // 5) World Core: off-scene >1 turn conditions pruned + World Event duplicate subject prefix avoided
        const wcScope97 = 'chat-97-wc';
        await wcApi.analyzeTurnNow({ scopeId: wcScope97, turn: { id: 'w62', turnIdx: 62, cleanU: '욕실', cleanA: '찬물', packet: { s: '욕실', loc: '1302호 침실', cast: ['세령'], axes: { W: [{ key: '1302호 침실', text: '발자국이 테두리부터 마름' }] } } } });
        await wcApi.analyzeTurnNow({ scopeId: wcScope97, turn: { id: 'w63', turnIdx: 63, cleanU: '거실', cleanA: '거실', packet: { s: '거실', loc: '1302호 거실', cast: ['세령'], axes: {} } } });
        await wcApi.analyzeTurnNow({ scopeId: wcScope97, turn: { id: 'w64', turnIdx: 64, cleanU: '복도', cleanA: '복도', packet: { s: '복도', loc: '복도', cast: ['세령'], axes: {} } } });
        await wcApi.analyzeTurnNow({ scopeId: wcScope97, turn: { id: 'w65', turnIdx: 65, cleanU: '카페', cleanA: '카페', packet: { s: '카페', loc: '공덕역 반대편 카페', cast: ['세령'], axes: { W: [{ key: '공덕역 반대편 카페', text: '젖은 아스팔트에 불빛이 늘어짐' }], N: [{ key: '유세령이 공덕역 카페에서', text: '유세령이 공덕역 카페에서 언니와 만남' }] } } } });
        const wcLive97 = plain(await wcApi.previewPrompt(wcScope97)).live;
        assert.ok(!wcLive97.includes('발자국이 테두리부터 마름'), `off-scene >1 turn condition pruned:\n${wcLive97}`);
        assert.ok(wcLive97.includes('젖은 아스팔트에 불빛이 늘어짐'), `current scene condition preserved:\n${wcLive97}`);
        assert.ok(!wcLive97.includes('유세령이 공덕역 카페에서 — 유세령이 공덕역 카페에서'), `duplicate World Event prefix omitted:\n${wcLive97}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('98. LibraLink hook timeout diagnosis/recovery, zero-RPC contributePrompt caches, possessive alias merge (세령의 언니 + 언니) & manual merge', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(GUARD);
        host.install(PERSONA);
        await waitFor(() => ['libra.entity.core', 'libra.output.guard', 'libra.persona.linker'].every(id => linkedIds(host).includes(id)), 6000, '3 extensions linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const ogApi = host.sandboxOf('libra_output_guard').LIBRA_OutputGuardAPI;
        const plApi = host.sandboxOf('libra_persona_linker').LIBRA_PersonaLinkerAPI;

        // 1) Hook timeout error message includes hook(name) & subsequent success clears rec.status.lastError
        await L.Config.update({ extensions: { hookTimeoutMs: 200 } });
        const coreApi = host.sandboxOf(CORE_NAME).risuai;
        const origCorePost = coreApi.postPluginChannelMessage;
        let delayOnce = true;
        coreApi.postPluginChannelMessage = async (target, channel, msg) => {
            if (delayOnce && target === 'libra_entity_core' && msg?.t === 'req' && msg?.m === 'hook') {
                delayOnce = false;
                await sleep(320);
            }
            return origCorePost(target, channel, msg);
        };
        await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '안녕' }], 'model');
        const errAfterTimeout = kernelOf(host).get('libra.entity.core').status?.lastError || '';
        assert.strictEqual(errAfterTimeout, 'LibraLink timeout: libra_entity_core.hook(contributePrompt)', `expected hook-labeled timeout error, got: ${errAfterTimeout}`);
        coreApi.postPluginChannelMessage = origCorePost;
        await L.Config.update({ extensions: { hookTimeoutMs: 3500 } });
        await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '다시' }], 'model');
        const errAfterRecovery = kernelOf(host).get('libra.entity.core').status?.lastError || '';
        assert.strictEqual(errAfterRecovery, '', `successful hook clears lastError, got: ${errAfterRecovery}`);

        // 2) Output Guard: zero bare getDatabase() and zero live-chat/DB RPCs during contributePrompt
        const ogSandboxApi = host.sandboxOf('libra_output_guard').risuai;
        let ogBareDbCalls = 0;
        let ogDbCallsInHook = 0;
        let ogChatCallsInHook = 0;
        const origOgGetDb = ogSandboxApi.getDatabase;
        const origOgGetChat = ogSandboxApi.getChatFromIndex;
        ogSandboxApi.getDatabase = async (keys) => {
            if (!Array.isArray(keys)) ogBareDbCalls += 1;
            ogDbCallsInHook += 1;
            return origOgGetDb(keys);
        };
        ogSandboxApi.getChatFromIndex = async (ci, chi) => {
            ogChatCallsInHook += 1;
            return origOgGetChat(ci, chi);
        };
        await ogApi.gatherEntityNames('chat-98-og');
        assert.strictEqual(ogBareDbCalls, 0, 'Output Guard readHostPersonaName never calls bare getDatabase()');
        ogDbCallsInHook = 0;
        ogChatCallsInHook = 0;
        await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'assistant', content: '에리스가 창밖을 바라보며 조용히 숨을 내쉬었다. 어둠이 짙어졌다.' },
            { role: 'user', content: '문을 연다' }
        ], 'model');
        assert.strictEqual(ogDbCallsInHook, 0, 'Output Guard contributePrompt makes 0 getDatabase RPCs');
        assert.strictEqual(ogChatCallsInHook, 0, 'Output Guard contributePrompt makes 0 getChatFromIndex RPCs');

        // 3) Entity Core contributePrompt skips loadLoreIndex RPCs & caches cards; Persona Linker caches loadState & clears on branch
        const ecSandboxApi = host.sandboxOf('libra_entity_core').risuai;
        let ecCharRpcCount = 0;
        let ecCardReadCount = 0;
        const origEcGetCharIdx = ecSandboxApi.getCharacterFromIndex;
        const origEcPsGet = ecSandboxApi.pluginStorage.getItem;
        ecSandboxApi.getCharacterFromIndex = async (ci) => { ecCharRpcCount += 1; return origEcGetCharIdx(ci); };
        ecSandboxApi.pluginStorage.getItem = async (k) => {
            if (String(k).endsWith(':cards')) ecCardReadCount += 1;
            return origEcPsGet(k);
        };
        await kernelOf(host).collectPromptContributions({ scopeId: 'chat-98-cache', userText: '테스트', scope: { scopeId: 'chat-98-cache', personaName: '푸딩' } });
        ecCharRpcCount = 0;
        ecCardReadCount = 0;
        await kernelOf(host).collectPromptContributions({ scopeId: 'chat-98-cache', userText: '테스트2', scope: { scopeId: 'chat-98-cache', personaName: '푸딩' } });
        assert.strictEqual(ecCharRpcCount, 0, 'Entity Core contributePrompt skips loadLoreIndex character RPCs');
        assert.strictEqual(ecCardReadCount, 0, 'Entity Core contributePrompt uses cached cards');

        const plSandboxApi = host.sandboxOf('libra_persona_linker').risuai;
        let plStoreReads = 0;
        const origPlPsGet = plSandboxApi.pluginStorage.getItem;
        plSandboxApi.pluginStorage.getItem = async (k) => {
            if (String(k).includes(':persona-store')) plStoreReads += 1;
            return origPlPsGet(k);
        };
        await kernelOf(host).collectPromptContributions({ scopeId: 'chat-98-pl', userText: '안녕' });
        assert.strictEqual(plStoreReads, 1);
        await kernelOf(host).collectPromptContributions({ scopeId: 'chat-98-pl', userText: '안녕2' });
        assert.strictEqual(plStoreReads, 1, 'Persona Linker caches loadState across contributePrompt calls');
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: 'chat-98-pl', sourceScopeId: 'chat-98-pl' });
        await kernelOf(host).collectPromptContributions({ scopeId: 'chat-98-pl', userText: '안녕3' });
        assert.strictEqual(plStoreReads, 2, 'Persona Linker invalidates cache on chat-branched');

        // 4) Possessive role alias unification: 세령의 언니 (T65) + 언니 (T66-T67)
        const ecScope98 = 'chat-98-sister';
        await ecApi.analyzeTurnNow({
            scopeId: ecScope98,
            turn: {
                id: 't65', turnIdx: 65,
                cleanU: '베이커리 앞에서 인사했다.',
                cleanA: '세령의 언니가 잔소리 섞인 걱정을 건넸다.',
                packet: { s: '베이커리 앞 대화', loc: '공덕역 근처 베이커리', cast: ['세령', '세령의 언니', '푸딩'], axes: { E: [{ key: '세령의 언니 -> 푸딩 (hostility)', text: '경계함' }] } }
            }
        });
        await ecApi.analyzeTurnNow({
            scopeId: ecScope98,
            turn: {
                id: 't66', turnIdx: 66,
                cleanU: '세령과 진지하게 교제 중이라고 밝혔다.',
                cleanA: '언니의 표정이 굳었고 세령은 말을 아꼈다.',
                packet: { s: '언니 앞에서 교제 선언', loc: '공덕역 반대편 카페', cast: ['세령', '언니', '푸딩'], axes: { E: [{ key: '언니 -> 푸딩 (hostility)', text: '냉담하게 선을 그음' }] } }
            }
        });
        await ecApi.analyzeTurnNow({
            scopeId: ecScope98,
            turn: {
                id: 't67', turnIdx: 67,
                cleanU: '언니 앞에서 세령에게 키스했다.',
                cleanA: '언니가 낮게 깔린 목소리로 자기 앞에서 벌어진 일을 추궁했다.',
                packet: { s: '언니 앞에서 키스 후 추궁', loc: '공덕역 반대편 카페', cast: ['세령', '언니', '푸딩'], axes: { E: [{ key: '언니.기분', text: '격앙되고 차가움' }] } }
            }
        });
        const st98 = plain(await ecApi.getState(ecScope98));
        assert.ok(st98.entities['세령의 언니'] && !st98.entities['언니'], `언니 unified into 세령의 언니: keys=${Object.keys(st98.entities).join(',')}`);
        assert.ok(st98.entities['세령의 언니'].aliases.includes('언니'), `aliases includes 언니: ${JSON.stringify(st98.entities['세령의 언니'].aliases)}`);
        assert.strictEqual(st98.entities['세령의 언니'].mentions, 3);
        assert.strictEqual(st98.entities['세령의 언니'].lastSeen, 67);
        const knAbsent98 = st98.reader?.gauges?.knowledge?.byEntity?.['세령의 언니']?.absentFrom || [];
        assert.strictEqual(knAbsent98.length, 0, `no bogus 미목격 차단 for T66/T67: ${JSON.stringify(knAbsent98)}`);
        const pv98 = plain(await ecApi.previewPrompt(ecScope98, '언니가 물었다.'));
        assert.ok(!pv98.live.includes('Knowledge Boundary [UNKNOWN]:'), `no bogus Knowledge Boundary leak:\n${pv98.live}`);

        // 5) Pre-existing split state in storage auto-heals on load (removes bogus T66/T67 absentFrom)
        const legacyScope = 'chat-98-legacy';
        host.storageMap.set(`libra:ext:v2:libra.entity.core:${legacyScope}:state`, JSON.stringify({
            version: 2,
            scopeId: legacyScope,
            entities: {
                '세령의 언니': { key: '세령의 언니', name: '세령의 언니', firstSeen: 65, lastSeen: 65, mentions: 1, history: [{ turnIdx: 65, location: '베이커리', mood: '' }] },
                '언니': { key: '언니', name: '언니', firstSeen: 66, lastSeen: 67, mentions: 2, history: [{ turnIdx: 66, location: '카페', mood: '' }, { turnIdx: 67, location: '카페', mood: '' }] }
            },
            relations: {},
            copresence: {},
            reader: {
                version: 1,
                lastTurnIdx: 67,
                turnsAnalyzed: 3,
                gauges: {
                    knowledge: {
                        events: [
                            { turnIdx: 66, text: '푸딩이 언니 앞에서 교제 밝힘', witnesses: ['세령', '언니'] },
                            { turnIdx: 67, text: '푸딩이 언니 앞에서 키스함', witnesses: ['세령', '언니'] }
                        ],
                        byEntity: {
                            '세령의 언니': {
                                knows: [],
                                absentFrom: [
                                    { turnIdx: 66, text: '푸딩이 언니 앞에서 교제 밝힘', keyword: '푸딩이' },
                                    { turnIdx: 67, text: '푸딩이 언니 앞에서 키스함', keyword: '푸딩이' }
                                ]
                            },
                            '언니': { knows: [], absentFrom: [] }
                        }
                    }
                },
                readings: {
                    knowledge: [{ person: '세령의 언니', title: '세령의 언니 · 지식 경계 (미목격 차단)', body: 'T66 / T67' }]
                }
            },
            meta: { lastTurnIdx: 67, personaName: '푸딩' }
        }));
        const healedSt = plain(await ecApi.getState(legacyScope));
        assert.ok(healedSt.entities['세령의 언니'] && !healedSt.entities['언니'], 'legacy split entities auto-healed on load');
        assert.strictEqual((healedSt.reader?.gauges?.knowledge?.byEntity?.['세령의 언니']?.absentFrom || []).length, 0, 'legacy bogus T66/T67 absentFrom removed');
        assert.strictEqual((healedSt.reader?.readings?.knowledge || []).length, 0, 'legacy bogus knowledge reading removed');

        // 6) Ambiguity guard: when both 세령의 언니 and 민수의 언니 exist, bare 언니 is NOT auto-merged
        const ambigScope = 'chat-98-ambig';
        await ecApi.analyzeTurnNow({ scopeId: ambigScope, turn: { id: 'a1', turnIdx: 1, cleanU: '대화', cleanA: '세령의 언니와 민수의 언니가 같이 있었다.', packet: { s: '만남', loc: '카페', cast: ['세령의 언니', '민수의 언니'], axes: {} } } });
        await ecApi.analyzeTurnNow({ scopeId: ambigScope, turn: { id: 'a2', turnIdx: 2, cleanU: '대화', cleanA: '언니가 한마디 했다.', packet: { s: '발언', loc: '카페', cast: ['언니'], axes: {} } } });
        const ambigSt = plain(await ecApi.getState(ambigScope));
        assert.ok(ambigSt.entities['세령의 언니'] && ambigSt.entities['민수의 언니'] && ambigSt.entities['언니'], `ambiguity guard keeps bare 언니 separate: keys=${Object.keys(ambigSt.entities).join(',')}`);

        // 7) Manual merge (수상한 남자 -> 강태오) persists across new turns, UI renders 🔗 병합, & rebuild preserves merge
        const manualScope = 'chat-98-manual';
        const tM1 = { id: 'm1', turnIdx: 1, cleanU: '골목을 살폈다.', cleanA: '수상한 남자가 모자를 눌러쓰고 서 있었다.', packet: { s: '골목 조우', loc: '골목', cast: ['수상한 남자'], axes: { E: [{ key: '수상한 남자.기분', text: '경계함' }] } } };
        const tM2 = { id: 'm2', turnIdx: 2, cleanU: '이름을 물었다.', cleanA: '강태오가 명함을 내밀었다.', packet: { s: '정체 확인', loc: '골목', cast: ['강태오'], axes: { E: [{ key: '강태오 -> 푸딩 (trust)', text: '조심스레 대화함' }] } } };
        await ecApi.analyzeTurnNow({ scopeId: manualScope, turn: tM1 });
        await ecApi.analyzeTurnNow({ scopeId: manualScope, turn: tM2 });
        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: manualScope, entity: '수상한 남자' });
        const ecOverlay98 = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(ecOverlay98 && ecOverlay98.innerHTML.includes('data-target="merge:수상한 남자"') && ecOverlay98.innerHTML.includes('🔗 흡수'), 'Entity Core hero renders 🔗 흡수 button');
        const mergeRes = plain(await ecApi.mergeEntities(manualScope, '수상한 남자', '강태오'));
        assert.strictEqual(mergeRes.ok, true);
        let mergedSt = plain(await ecApi.getState(manualScope));
        assert.ok(mergedSt.entities['강태오'] && !mergedSt.entities['수상한 남자'], 'manual merge folded 수상한 남자 into 강태오');
        assert.ok(mergedSt.entities['강태오'].aliases.includes('수상한 남자'));
        await ecApi.analyzeTurnNow({ scopeId: manualScope, turn: { id: 'm3', turnIdx: 3, cleanU: '다시 마주쳤다.', cleanA: '수상한 남자가 다시 고개를 끄덕였다.', packet: { s: '재회', loc: '카페', cast: ['수상한 남자'], axes: {} } } });
        mergedSt = plain(await ecApi.getState(manualScope));
        assert.ok(mergedSt.entities['강태오'] && !mergedSt.entities['수상한 남자'], 'new turn keeps manually merged alias under 강태오');
        assert.strictEqual(mergedSt.entities['강태오'].mentions, 3);
        const editsAfterMerge = plain(await ecApi.getEdits(manualScope));
        assert.strictEqual(editsAfterMerge.aliases?.['수상한 남자']?.targetKey, '강태오');

        // Verify real rebuild from Core Memory replays turns through edits.aliases
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await ecApi.whenIdle(5000);
        const mainBefore = plain(await ecApi.getState('chat-main-01'));
        assert.ok(mainBefore.entities['에리스'] && mainBefore.entities['서지훈'], 'chat-main-01 seeded 에리스 & 서지훈');
        await ecApi.mergeEntities('chat-main-01', '서지훈', '에리스');
        await ecApi.rebuild('chat-main-01');
        const mainAfterRebuild = plain(await ecApi.getState('chat-main-01'));
        assert.ok(mainAfterRebuild.entities['에리스'] && !mainAfterRebuild.entities['서지훈'], 'rebuild keeps manually merged entity unified');
        assert.ok(mainAfterRebuild.entities['에리스'].aliases.includes('서지훈'), 'rebuild keeps merged alias tag');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('99. Prompt hygiene patches: Story Author stale-location guard, Entity Core 신발/bystander/fertile gating, Core alias merge & deadline pruning', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(STORY);
        await waitFor(() => ['libra.entity.core', 'libra.story.author'].every(id => linkedIds(host).includes(id)), 6000, 'ec + sa linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;

        // 1) Story Author: plan.keep does NOT overwrite planLoc, and textLocStale suppresses 1302호/arrival-ban even at lag=0/1
        const saScope99 = 'chat-99-sa';
        await saApi.replan(saScope99);
        await saApi.whenIdle(5000);
        const saKey99 = [...host.storageMap.keys()].find(k => k.includes('libra.story.author') && k.includes(saScope99) && /:state$/.test(k))
            || `libra:ext:v2:libra.story.author:${saScope99}:state`;
        const saRaw99 = JSON.parse(host.storageMap.get(saKey99));
        saRaw99.author = {
            ...(saRaw99.author || {}),
            currentArc: '제2막 · 카페 대면',
            narrativeGoal: '1302호 거실·현관에서 복도 센서등 아래 대치',
            primaryTension: '세령의 경계',
            guardrails: ['이번 턴에 공덕역까지 곧바로 도착 금지'],
            focusCharacters: ['세령'],
            scenePhase: 'confrontation',
            planLoc: '',
            lastPlanTurn: 66,
            lastUpdated: Date.now()
        };
        saRaw99.director = {
            ...(saRaw99.director || {}),
            sceneMandate: '엘리베이터와 복도 센서등을 유지한다',
            forbiddenMoves: ['공덕역 반대편 카페로 바로 이동 금지'],
            targetPacing: '느린 정지',
            focusCharacters: ['세령'],
            executionMode: 'forceful',
            pressureLevel: 'high',
            dirLoc: '',
            lastTurn: 66,
            lastUpdated: Date.now()
        };
        host.storageMap.set(saKey99, JSON.stringify(saRaw99));
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: saScope99 });
        const saContrib99 = plain(await kernelOf(host).collectPromptContributions({
            scopeId: saScope99,
            turn: 66,
            lastSceneHead: { loc: '공덕역 반대편 카페' },
            userText: '소매를 내려 손목을 가렸다.'
        }));
        const plan99 = saContrib99.find(x => x.label === 'storyAuthorPlan')?.text || '';
        const dir99 = saContrib99.find(x => x.label === 'storyDirector')?.text || '';
        assert.ok(plan99.includes('Lag Notice') && !plan99.includes('Narrative Goal:') && !plan99.includes('Guardrails:'), `lag=0 stale-text plan suppressed:\n${plan99}`);
        assert.ok(dir99.includes('Lag Notice') && !dir99.includes('Forbidden Moves:') && !dir99.includes('Target Pacing:'), `lag=0 stale-text director suppressed:\n${dir99}`);

        // 2) Entity Core: "소매를 내려... 신발을 내려다봤다" false-removal fix, public intimacy reset, bystander isolation & fertile gating
        const ecScope99 = 'chat-99-ec';
        await ecApi.analyzeTurnNow({
            scopeId: ecScope99,
            turn: {
                id: 'ec99-1', turnIdx: 64,
                cleanU: '침실로 들어갔다.',
                cleanA: '세령은 신발을 벗어 현관에 두고 자켓을 벗었다.',
                packet: { s: '현관', loc: '1302호 침실', cast: ['세령'], axes: { E: [] } }
            }
        });
        await ecApi.setGauge(ecScope99, 'intimacy', '세령', { gender: 'female', excitement: 45, lubrication: 35, climax: 20 });
        await ecApi.analyzeTurnNow({
            scopeId: ecScope99,
            turn: {
                id: 'ec99-2', turnIdx: 65,
                cleanU: '공덕역 반대편 카페로 왔다.',
                cleanA: '세령이 소매를 내려 손목 자국을 덮고 신발을 내려다봤다. 세령은 언니와 자리에 앉았다.',
                packet: { s: '카페 대면', loc: '공덕역 반대편 카페', cast: ['세령', '언니'], axes: { E: [] } }
            }
        });
        let ecSt99 = plain(await ecApi.getState(ecScope99));
        assert.strictEqual((ecSt99.entities['세령']?.wardrobe?.removed || []).length, 0, `moving to cafe & looking down at shoes must NOT leave shoes removed: ${JSON.stringify(ecSt99.entities['세령']?.wardrobe)}`);
        assert.strictEqual(ecSt99.reader?.gauges?.intimacy?.['세령']?.excitement || 0, 0, 'moving from private bedroom to public cafe clears stale excitement');

        // Legacy saved state with stale removed=['신발'] in cafe -> suppressed in previewPrompt
        ecSt99.entities['세령'].wardrobe = { removed: ['신발'], worn: ['구두'], lastTurnIdx: 63 };
        ecSt99.meta.lastTurnIdx = 65;
        const ecStorageKey99 = `libra:ext:v2:libra.entity.core:${ecScope99}:state`;
        host.storageMap.set(ecStorageKey99, JSON.stringify(ecSt99));
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: ecScope99 });
        const pvEc99Shoes = plain(await ecApi.previewPrompt(ecScope99, '카페에서 커피를 마신다'));
        assert.ok(!pvEc99Shoes.live.includes('Wardrobe [OFF]: 신발') && !pvEc99Shoes.live.includes('신발 벗음'), `stale footwear suppressed in public cafe prompt:\n${pvEc99Shoes.live}`);

        // Bystander isolation: kissing 세령 in front of 언니 must NOT spike 언니's excitement/lubrication/climax
        await ecApi.analyzeTurnNow({
            scopeId: ecScope99,
            turn: {
                id: 'ec99-3', turnIdx: 66,
                cleanU: '언니 앞에서 세령에게 키스했다.',
                cleanA: '푸딩이 언니 앞에서 세령의 입술에 키스하자, 세령은 당황했고 언니는 차갑게 노려보았다.',
                packet: { s: '카페 키스', loc: '공덕역 반대편 카페', cast: ['세령', '언니'], axes: { E: [{ key: '언니 -> 푸딩 (trust)', text: '냉담하고 적대적' }] } }
            }
        });
        const ecAfterKiss99 = plain(await ecApi.getState(ecScope99));
        const sisterInt99 = ecAfterKiss99.reader?.gauges?.intimacy?.['언니'] || ecAfterKiss99.reader?.gauges?.intimacy?.['세령의 언니'] || {};
        assert.strictEqual(sisterInt99.excitement || 0, 0, `bystander 언니 must stay at excitement=0: ${JSON.stringify(sisterInt99)}`);
        assert.strictEqual(sisterInt99.lubrication || 0, 0, 'bystander 언니 lubrication stays 0');
        assert.ok((ecAfterKiss99.reader?.gauges?.intimacy?.['세령']?.excitement || 0) > 0, 'actual kiss target 세령 still gets excitement update');

        // Fertile-window reading gated in non-sexual scenes, enabled on sexual/ovulation cues
        const fertScope99 = 'chat-99-fertile';
        await ecApi.analyzeTurnNow({
            scopeId: fertScope99,
            turn: { id: 'f0', turnIdx: 1, cleanU: '인사했다.', cleanA: '연아는 여성으로 카페 창가에 앉아 있었다.', packet: { s: '카페', loc: '카페', cast: ['연아'], axes: { E: [] } } }
        });
        await ecApi.setGauge(fertScope99, 'body', '연아', { gender: 'female', cycleDay: 13 });
        await ecApi.analyzeTurnNow({
            scopeId: fertScope99,
            turn: { id: 'f1', turnIdx: 2, cleanU: '메뉴를 골랐다.', cleanA: '연아가 아메리카노를 주문했다.', packet: { s: '주문', loc: '카페', cast: ['연아'], axes: { E: [] } } }
        });
        const pstFert1 = plain(await ecApi.getState(fertScope99));
        const pvFert1 = plain(await ecApi.previewPrompt(fertScope99, '아메리카노 한 잔 주세요.'));
        assert.strictEqual(Boolean(pstFert1.reader?.gauges?.body?.['연아']?.cycle?.fertile), true, 'fertile cycle phase preserved in gauge');
        assert.ok(!(pstFert1.reader?.readings?.state || []).some(r => r.title.includes('주기 상태') && r.body.includes('질내사정')), `non-sexual scene hides fertile reading: ${JSON.stringify(pstFert1.reader?.readings?.state)}`);
        assert.ok(!(pvFert1.readingsLive || '').includes('질내사정') && !pvFert1.live.includes('질내사정'), `non-sexual prompt hides fertile risk:\n${pvFert1.readingsLive}`);
        await ecApi.analyzeTurnNow({
            scopeId: fertScope99,
            turn: { id: 'f2', turnIdx: 3, cleanU: '배란일 얘기를 꺼냈다.', cleanA: '연아는 오늘은 배란일이라고 속삭이며 키스했고 침대에서 성관계를 가졌다.', packet: { s: '배란일·관계', loc: '침실', cast: ['연아'], axes: { E: [] } } }
        });
        const pstFert2 = plain(await ecApi.getState(fertScope99));
        const pvFert2 = plain(await ecApi.previewPrompt(fertScope99, '침대에 함께 누웠다.'));
        assert.ok((pstFert2.reader?.readings?.state || []).some(r => r.body.includes('질내사정')), `ovulation/sexual scene restores fertile reading: ${JSON.stringify(pstFert2.reader?.readings?.state)}`);
        assert.ok((pvFert2.readingsLive || '').includes('질내사정'), `ovulation/sexual prompt restores fertile risk in readingsLive:\n${pvFert2.readingsLive}`);

        // 3) Core Continuity: alias consolidation (유세령+세령, 세령의 언니+언니) & expired-deadline pruning (2026-11-08 20:10)
        const scope99 = await L.Memory.resolveScope(false);
        const store99 = await L.DbMemoryEngine.loadChatStore(scope99.chatKey, scope99.rawScopeId);
        const recs99 = [
            {
                id: 'c-64', turnIdx: 64,
                cleanU: '아침 약속을 물었다.', cleanA: '1302호 현관 확인.',
                packet: {
                    s: '아침 확인', loc: '1302호 현관', time: '2026-11-08 08:30', cast: ['세령'],
                    axes: {
                        P: [
                            { key: '현관', text: '2026-11-08 아침까지 1302호 앞 확인' },
                            { key: '복귀', text: '10:11까지 연락하기' },
                            { key: '대면', text: '오늘 저녁 8시 시한 확인' }
                        ]
                    },
                    resolved: []
                }
            },
            {
                id: 'c-67', turnIdx: 67,
                cleanU: '밤 약속은?', cleanA: '세령의 언니가 지켜보는 가운데 세령은 21시 이후 다시 얘기하기로 했다.',
                packet: {
                    s: '카페 대화', loc: '공덕역 반대편 카페', time: '2026-11-08 20:10', cast: ['세령', '언니'],
                    axes: {
                        E: [
                            { key: '세령.행동', text: '커피를 마심' },
                            { key: '유세령.장소', text: '공덕역 반대편 카페' },
                            { key: '세령.요구', text: '오늘 18:00까지 만나자고 함' },
                            { key: '세령의 언니.기분', text: '차분히 지켜봄' },
                            { key: '언니.위치', text: '창가 테이블' }
                        ],
                        P: [
                            { key: '재연락', text: '2026-11-08 21시 이후 다시 연락하기로 함' }
                        ]
                    },
                    resolved: []
                }
            }
        ];
        store99.recordsById = new Map(recs99.map(r => [r.id, r]));
        store99.manifest.activeChain = recs99.map(r => r.id);
        store99.manifest.inheritedIds = [];
        store99.manifest.lastSceneHead = { turnIdx: 67, loc: '공덕역 반대편 카페', time: '2026-11-08 20:10', s: '카페 대화', cast: ['세령', '언니'] };
        L.DbMemoryEngine.reduceContinuityState(store99, { force: true });
        await L.DbMemoryEngine.saveChatStore(store99, scope99.chatKey);
        const recall99 = await L.DbMemoryEngine.buildRecallContext(store99, [{ role: 'user', content: '카페에서 향후 계획을 묻는다.' }], { excludeRecentTurns: 0 });
        const dyn99 = recall99.dynamicBlock;
        const contSec99 = (dyn99.split('[CURRENT CONTINUITY STATE')[1] || '').split('\n[')[0];
        assert.ok((contSec99.includes('- 유세령:') || contSec99.includes('- 세령:')) && !(contSec99.includes('- 유세령:') && contSec99.includes('- 세령:')), `유세령 and 세령 unified into single row in [CURRENT CONTINUITY STATE]:\n${contSec99}`);
        assert.ok(contSec99.includes('- 세령의 언니:') && contSec99.includes('기분=차분히 지켜봄') && contSec99.includes('위치=창가 테이블') && !contSec99.includes('- 언니:'), `언니 folded into 세령의 언니 in [CURRENT CONTINUITY STATE]:\n${contSec99}`);
        assert.ok(!contSec99.includes('18:00까지'), `expired 18:00까지 state field pruned from [CURRENT CONTINUITY STATE] at 20:10:\n${contSec99}`);
        assert.ok(!dyn99.includes('아침까지') && !dyn99.includes('10:11까지') && !dyn99.includes('저녁 8시 시한'), `expired past deadlines pruned from [P]/[OPEN HOOKS]:\n${dyn99}`);
        assert.ok(dyn99.includes('21시 이후'), `future 21시 이후 schedule preserved:\n${dyn99}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('100. Static Prefix Lock (+ Live [Archive Updates]), query-independent Entity Archive, hostile bond fix, World Core genre guard, Speech pruning & Story Author time staleness', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(WORLD);
        host.install(STORY);
        await waitFor(() => ['libra.entity.core', 'libra.world.core', 'libra.story.author'].every(id => linkedIds(host).includes(id)), 6000, 'ec+wc+sa linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;

        // 1) Entity Core: query-independent Archive order & cold/미련 Bond Card fix
        const ecScope = 'chat-main-01';
        await ecApi.analyzeTurnNow({
            scopeId: ecScope,
            turn: {
                id: 't100-1', turnIdx: 1,
                cleanU: '에리스와 서지훈을 만났다.',
                cleanA: '에리스가 종탑을 가리켰고 서지훈이 뒤따랐다.',
                packet: { s: '만남', loc: '광장', cast: ['에리스', '서지훈'], axes: { E: [] } }
            }
        });
        await ecApi.editEntity(ecScope, '에리스', { coreMind: '종탑의 비밀을 지킨다' });
        await ecApi.editEntity(ecScope, '서지훈', { coreMind: '동료를 끝까지 추적한다' });
        const pvA = plain(await ecApi.previewPrompt(ecScope, '에리스에게 말을 건다.'));
        const pvB = plain(await ecApi.previewPrompt(ecScope, '서지훈에게 말을 건다.'));
        assert.strictEqual(pvA.archive, pvB.archive, `[Entity Core Archive] stays query-independent regardless of userText focus:\nA:\n${pvA.archive}\nB:\n${pvB.archive}`);

        // Hostile/cold NPC (언니) must NOT get '미련' bond tone; legacy cold/미련 self-heals on load/render
        await ecApi.analyzeTurnNow({
            scopeId: ecScope,
            turn: {
                id: 't100-2', turnIdx: 2,
                cleanU: '언니에게 해명하려 했다.',
                cleanA: '언니는 차갑고 냉담하게 선을 그으며 푸딩을 밀어냈다.',
                packet: { s: '언니의 거부', loc: '카페', cast: ['언니'], axes: { E: [{ key: '언니 -> 푸딩 (trust)', text: '경계하고 거부하며 밀어냄' }] } }
            }
        });
        await ecApi.setCards({
            bondCards: [{ from: '@persona', to: '언니', stage: 'tension', tone: 'cold', tones: '미련', limits: '', notes: '장면 관계 판정 기반 자동 생성', auto: true }]
        }, ecScope);
        await ecApi.setRelation(ecScope, '언니', '푸딩', { score: -40 });
        const pvCold = plain(await ecApi.previewPrompt(ecScope, '언니를 본다.'));
        assert.ok(!pvCold.cardsArchive.includes('cold / 미련') && (pvCold.cardsArchive.includes('경계') || pvCold.cardsArchive.includes('증오')), `legacy cold/미련 self-healed cleanly:\n${pvCold.cardsArchive}`);

        // 2) World Core: generic '비명'/'공포'/'마법처럼' must NOT trigger horror/fantasy, legacy horrorV cleans stale horror
        const wcScope = 'chat-100-wc';
        await wcApi.analyzeTurnNow({
            scopeId: wcScope,
            turn: {
                id: 'w100-1', turnIdx: 1,
                cleanU: '카페에서 이야기했다.',
                cleanA: '마법처럼 커피 향이 번졌지만 언니가 비명을 지를 듯한 공포를 참으며 다투었다.',
                packet: { s: '카페 일상 갈등', loc: '카페', cast: ['세령'], axes: { E: [], W: [{ key: '카페', text: '마법처럼 조용한 오후 일상' }] } }
            }
        });
        let wcSt = plain(await wcApi.getState(wcScope));
        assert.strictEqual(wcSt.genre.kwV, 3, 'GENRE_KW_VERSION stays 3');
        assert.strictEqual(wcSt.genre.horrorV, 2, 'GENRE_HORROR_KW_VERSION tracks 2');
        assert.strictEqual(wcSt.genre.weights.horror || 0, 0, `비명/공포 does not pollute horror genre: ${JSON.stringify(wcSt.genre.weights)}`);
        assert.strictEqual(wcSt.genre.weights.fantasy || 0, 0, `마법처럼 does not pollute fantasy genre: ${JSON.stringify(wcSt.genre.weights)}`);
        // Simulate legacy state with horror weight + no horrorV
        const wcKey100 = `libra:ext:v2:libra.world.core:${wcScope}:state`;
        const wcLegacy = JSON.parse(host.storageMap.get(wcKey100));
        wcLegacy.genre = { v: 2, kwV: 3, weights: { slice_of_life: 5, horror: 1.5 }, updatedTurn: 1 };
        host.storageMap.set(wcKey100, JSON.stringify(wcLegacy));
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: wcScope });
        const wcHealed = plain(await wcApi.getState(wcScope));
        assert.strictEqual(wcHealed.genre.weights.horror || 0, 0, `legacy horror weight cleaned on load via horrorV migration: ${JSON.stringify(wcHealed.genre.weights)}`);

        // 3) Story Author: time-window staleness (18:04~18:06 vs curTime 20:10) suppresses stale plan/director even with neutral location text
        const saScope = 'chat-100-sa';
        await saApi.replan(saScope);
        await saApi.whenIdle(5000);
        const saKey = [...host.storageMap.keys()].find(k => k.includes('libra.story.author') && k.includes(saScope) && /:state$/.test(k))
            || `libra:ext:v2:libra.story.author:${saScope}:state`;
        const saRaw = JSON.parse(host.storageMap.get(saKey));
        saRaw.author = {
            ...(saRaw.author || {}),
            currentArc: '제2막 · 갈등',
            narrativeGoal: '18:04~18:06 대치 이후 천천히 호흡을 고른다',
            guardrails: ['18:06 이전 사실과 모순되는 행동 금지'],
            planLoc: '',
            lastPlanTurn: 66,
            lastUpdated: Date.now()
        };
        saRaw.director = {
            ...(saRaw.director || {}),
            sceneMandate: '18:04~18:06 기준의 거리감을 유지한다',
            forbiddenMoves: ['18:06 직전 갈등을 즉시 해소하지 않는다'],
            targetPacing: '느린 정지',
            executionMode: 'forceful',
            dirLoc: '',
            lastTurn: 66,
            lastUpdated: Date.now()
        };
        host.storageMap.set(saKey, JSON.stringify(saRaw));
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: saScope });
        const saContrib = plain(await kernelOf(host).collectPromptContributions({
            scopeId: saScope,
            turn: 66,
            lastSceneHead: { loc: '공덕역 반대편 카페', time: '2026-11-08 20:10' },
            userText: '따뜻한 라떼를 마셨다.'
        }));
        const plan100 = saContrib.find(x => x.label === 'storyAuthorPlan')?.text || '';
        const dir100 = saContrib.find(x => x.label === 'storyDirector')?.text || '';
        assert.ok(plan100.includes('Lag Notice') && !plan100.includes('Narrative Goal:') && !plan100.includes('Guardrails:'), `18:04~18:06 plan suppressed at 20:10:\n${plan100}`);
        assert.ok(dir100.includes('Lag Notice') && !dir100.includes('Forbidden Moves:') && !dir100.includes('Target Pacing:'), `18:04~18:06 director suppressed at 20:10:\n${dir100}`);

        // 4) Core Static Prefix Lock (+ Live [Archive Updates]) on multi-turn chats & reset on turn-reverted
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await ecApi.whenIdle(5000);
        const scope100 = await L.Memory.resolveScope(false);
        const multiMsgs1 = [
            { role: 'system', content: 'SYS' },
            { role: 'user', content: '첫 인사' },
            { role: 'assistant', content: '반가워요.' },
            { role: 'user', content: '에리스 상태를 확인하자.' }
        ];
        const outLock1 = await host.runBeforeRequest(multiMsgs1, 'model');
        const statLock1 = String(outLock1.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        assert.ok(statLock1.includes('[Entity Core Archive]'), 'initial Static Context populated');

        // Mutate Entity Core card/edit after Turn 1 -> Turn 2 Static Context stays byte-for-byte identical, Live gets [Archive Updates]
        const editLockRes = plain(await ecApi.editEntity('chat-main-01', '에리스', { coreMind: '새로운 종탑 결심 — 아카이브 갱신 테스트' }));
        assert.strictEqual(editLockRes.ok, true, 'editEntity succeeded before Turn 2');
        const multiMsgs2 = [
            ...multiMsgs1,
            { role: 'assistant', content: '네, 확인해보죠.' },
            { role: 'user', content: '계속 대화한다.' }
        ];
        const outLock2 = await host.runBeforeRequest(multiMsgs2, 'model');
        const statLock2 = String(outLock2.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        const liveLock2 = String(outLock2.find(m => String(m.content || '').startsWith('[LIBRA Live Context'))?.content || '');
        assert.strictEqual(statLock2, statLock1, 'Static Context stays 100% byte-for-byte locked across multi-turn chats inside TTL');
        assert.ok(liveLock2.includes('[Archive Updates]') && liveLock2.includes('새로운 종탑 결심'), `mutated archive lines delivered via Live [Archive Updates]:\n${liveLock2}`);

        // Lifecycle turn-reverted unlocks prefix so fresh Static Context takes effect
        await kernelOf(host).broadcastLifecycle('turn-reverted', { scopeId: 'chat-main-01', chatKey: scope100.chatKey });
        const outUnlocked = await host.runBeforeRequest(multiMsgs2, 'model');
        const statUnlocked = String(outUnlocked.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        assert.ok(statUnlocked.includes('새로운 종탑 결심'), 'turn-reverted unlocks Static Prefix Lock for fresh snapshot');

        // 5) Core Ephemeral Speech ('발화') pruning (>1 turn old dropped, current kept)
        const store100 = await L.DbMemoryEngine.loadChatStore(scope100.chatKey, scope100.rawScopeId);
        const recs100 = [
            {
                id: 's-64', turnIdx: 64,
                cleanU: '대화했다.', cleanA: '푸딩과 세령이 대화를 나눴다.',
                packet: { s: '과거 대사', loc: '1302호', cast: ['세령'], axes: { E: [{ key: '세령.발화', text: '이제 거부하지 않네요.' }, { key: '세령.감정', text: '불안함' }] } }
            },
            {
                id: 's-66', turnIdx: 66,
                cleanU: '카페로 이동했다.', cleanA: '세령이 카페에서 손을 떨었다.',
                packet: { s: '카페', loc: '공덕역 반대편 카페', cast: ['세령'], axes: { E: [{ key: '세령.행동', text: '소매를 내림' }] } }
            }
        ];
        store100.recordsById = new Map(recs100.map(r => [r.id, r]));
        store100.manifest.activeChain = recs100.map(r => r.id);
        store100.manifest.inheritedIds = [];
        store100.manifest.lastSceneHead = { turnIdx: 66, loc: '공덕역 반대편 카페', time: '2026-11-08 20:10', s: '카페', cast: ['세령'] };
        L.DbMemoryEngine.reduceContinuityState(store100, { force: true });
        await L.DbMemoryEngine.saveChatStore(store100, scope100.chatKey);
        const recall100 = await L.DbMemoryEngine.buildRecallContext(store100, [{ role: 'user', content: '카페 상황' }], { excludeRecentTurns: 0 });
        const cont100 = (recall100.dynamicBlock.split('[CURRENT CONTINUITY STATE')[1] || '').split('\n[')[0];
        assert.ok(!cont100.includes('이제 거부하지 않네요'), `stale T64 발화 pruned from [CURRENT CONTINUITY STATE] at T66:\n${cont100}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('101. Phase 1 critical fixes: keyless lmstudio/custom embed, budgetUpgradedV2 persistence, cache_control no-dup, Static lock invalidation, SDK appShell/core.ready, Theme async scan, Journal clone save, Voice timeout/FishS1 & Output Guard scope isolation', async () => {
        const host = configuredHost();
        const L = await bootCore(host);

        // 1) Core: keyless lmstudio & custom embedding keys produce non-empty profile keys
        assert.ok(L.DbMemoryEngine.embeddingProfileKey({ embed: { provider: 'lmstudio', url: 'http://127.0.0.1:1234', model: 'nomic', key: '' } }).length > 0, 'lmstudio empty key gets valid embeddingProfileKey');
        assert.ok(L.DbMemoryEngine.embeddingProfileKey({ embed: { provider: 'custom', url: 'http://localhost:8090/v1/embeddings', model: 'm', key: '' } }).length > 0, 'custom empty key gets valid embeddingProfileKey');

        // 2) Core: budgetUpgradedV2 persists through normalizeCoreConfig so explicit 3000 is not overwritten on reload
        const hostPersist101 = createRisuHost();
        hostPersist101.storageMap.set('LIBRA_Core_Config_v4', JSON.stringify({
            useLLM: true,
            memory: { enabled: true, recallBudgetChars: 3000 },
            extensions: { promptBudgetTokens: 3000, hookTimeoutMs: 1500 },
            setup: { completed: true, budgetUpgradedV1: true, budgetUpgradedV2: true }
        }));
        const LPersist101 = await bootCore(hostPersist101);
        assert.strictEqual(LPersist101._internal.CORE_CONFIG.setup.budgetUpgradedV2, true, 'budgetUpgradedV2 persists across boot');
        assert.strictEqual(LPersist101._internal.CORE_CONFIG.extensions.promptBudgetTokens, 3000, 'explicit 3000 promptBudgetTokens preserved across reboot');

        // 3) Core: normalizePostChatForCache does not duplicate cache_control / cache_point across split static lore chunks
        const bigLore = `[Lore A]\n${'Alpha rule line.\n'.repeat(220)}\n\n[Lore B]\n${'Beta rule line.\n'.repeat(220)}`;
        const norm101 = L._internal.RequestPipeline.injectTwoTierBlocks([
            { role: 'system', content: 'SYS' },
            { role: 'user', content: 'u1' },
            { role: 'assistant', content: 'a1' },
            { role: 'user', content: 'u2' },
            { role: 'system', content: bigLore, cache_control: { type: 'ephemeral' }, cache_point: true }
        ], '[LIBRA Static Context | role="archive"]\nStatic', '[LIBRA Live Context | role="live"]\nLive');
        const ccMsgs = norm101.filter(m => Boolean(m.cache_control));
        const cpMsgs = norm101.filter(m => m.cache_point === true);
        assert.strictEqual(ccMsgs.length, 1, `cache_control must appear once across split lorebook (got ${ccMsgs.length})`);
        assert.strictEqual(cpMsgs.length, 1, `cache_point must appear once across split lorebook (got ${cpMsgs.length})`);

        // 4) Install extensions & verify Static Prefix Lock invalidation + SDK + Extension fixes
        host.install(ENTITY);
        host.install(THEME);
        host.install(JOURNAL);
        host.install(VOICE);
        host.install(GUARD);
        await waitFor(() => ['libra.entity.core', 'libra.theme.studio', 'libra.chat.journal', 'libra.voice.director', 'libra.output.guard'].every(id => linkedIds(host).includes(id)), 6000, 'phase1 extensions linked');

        // 4a) Static Prefix Lock invalidates on ExtensionKernel.setEnabled & saveManualPacket
        const multi101 = [
            { role: 'system', content: 'SYS' },
            { role: 'user', content: '첫 인사' },
            { role: 'assistant', content: '안녕하세요.' },
            { role: 'user', content: '종탑 얘기' }
        ];
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        const out101a = await host.runBeforeRequest(multi101, 'model');
        const stat101a = String(out101a.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        assert.ok(stat101a.length > 0, 'Static Prefix Lock populated before disable');
        await kernelOf(host).setEnabled('libra.entity.core', false);
        const out101b = await host.runBeforeRequest(multi101, 'model');
        const stat101b = String(out101b.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        assert.ok(!stat101b.includes('[Entity Core Archive]'), 'setEnabled(false) invalidates Static Prefix Lock immediately');
        await kernelOf(host).setEnabled('libra.entity.core', true);

        // 4b) Repeated appShell.open() does not leak duplicate keydown listeners
        const guardPlugin = host.plugins.get('libra_output_guard');
        await kernelOf(host).openUiApp('libra.output.guard', { scopeId: 'chat-main-01' });
        await kernelOf(host).openUiApp('libra.output.guard', { scopeId: 'chat-main-01' });
        await guardPlugin.doc.dispatchKey('Escape');
        await waitFor(() => !guardPlugin.doc.getElementById('libra-ext-app-overlay'), 1500, 'Escape closes overlay cleanly');

        // 4c) Theme Studio: async Promise-returning getAttribute() still scans bot <style> tags
        const tsApi = host.sandboxOf('libra_theme_studio').LIBRA_ThemeStudioAPI;
        const themePlugin = host.plugins.get('libra_theme_studio');
        const botStyleEl = themePlugin.doc.createElement('style');
        botStyleEl.textContent = '.bg-card{background-image:url(https://example.com/secret.png);}';
        // Override getAttribute to return Promise (matching RisuAI SafeElement IPC)
        botStyleEl.getAttribute = async () => '';
        themePlugin.doc.head.appendChild(botStyleEl);
        await tsApi.setStealthMode('hide');
        await tsApi.scanStealthStyles();
        const dynStealth101 = themePlugin.doc.querySelector('style[x-libra-theme-style="stealth-dynamic"]')?.textContent || '';
        assert.ok(dynStealth101.includes('.bg-card') && dynStealth101.includes('background-image'), `async SafeElement getAttribute stealth scan works:\n${dynStealth101}`);

        // 4d) Chat Journal: restoreMissingTail handles disconnected getChatFromIndex clone & preserves metadata
        const cjApi = host.sandboxOf('libra_chat_journal').LIBRA_ChatJournalAPI;
        const backingChar = {
            chatPage: 0,
            chats: [{
                id: 'chat-clone-101',
                message: [
                    { role: 'user', chatId: 'cj1', data: '안녕', time: 1111 },
                    { role: 'char', chatId: 'cj2', data: '소실될 응답', time: 2222 }
                ]
            }]
        };
        const cjPlugin = host.plugins.get('libra_chat_journal');
        const origGetChat = cjPlugin.api.getChatFromIndex;
        const origGetChar = cjPlugin.api.getCharacter;
        const origSetChar = cjPlugin.api.setCharacter;
        let savedCharPayload = null;
        cjPlugin.api.getCharacter = async () => JSON.parse(JSON.stringify(backingChar));
        cjPlugin.api.getChatFromIndex = async (_ci, chi) => JSON.parse(JSON.stringify(backingChar.chats[chi]));
        cjPlugin.api.setCharacter = async (ch) => { savedCharPayload = ch; return true; };
        await cjApi.recordSnapshot({ scopeId: 'chat-clone-101' });
        backingChar.chats[0].message = backingChar.chats[0].message.slice(0, 1);
        const recLost101 = plain(await cjApi.recordSnapshot({ scopeId: 'chat-clone-101' }));
        assert.strictEqual(recLost101.truncated, true);
        const restRes101 = plain(await cjApi.restoreMissingTail({ scopeId: 'chat-clone-101' }));
        assert.strictEqual(restRes101.ok, true);
        assert.strictEqual(restRes101.restoredCount, 1);
        assert.strictEqual(savedCharPayload?.chats?.[0]?.message?.length, 2, 'disconnected clone updated ch.chats[chi].message before setCharacter');
        assert.strictEqual(savedCharPayload?.chats?.[0]?.message?.[1]?.time, 2222, 'restore preserves message metadata fields like time');
        cjPlugin.api.getChatFromIndex = origGetChat;
        cjPlugin.api.getCharacter = origGetChar;
        cjPlugin.api.setCharacter = origSetChar;

        // 4e) Voice Director: timeoutMs aborts hung fetch & Fish S1 strips invalid tags
        const vdApi = host.sandboxOf('libra_voice_director').LIBRA_VoiceDirectorAPI;
        assert.strictEqual(vdApi.sanitizeModelToneTag('[invalid_unknown_tone]', vdApi.resolveSpeechModelSpec({ provider: 'fish_local', model: 's1' })), '', 'Fish S1 drops unsupported tone tags instead of returning raw tag');
        await vdApi.setVoiceApiConfig({ provider: 'fish_local', apiUrl: 'http://127.0.0.1:8080/v1/tts', timeoutMs: 80 });
        const vdPlugin = host.plugins.get('libra_voice_director');
        const origNativeFetch = vdPlugin.api.nativeFetch;
        vdPlugin.api.nativeFetch = () => new Promise(() => {}); // hangs forever
        let timedOut101 = false;
        try {
            await vdApi.testVoiceApi({ text: '타임아웃 테스트' });
        } catch (err) {
            if (/시간 초과|timeout/i.test(String(err?.message || err))) timedOut101 = true;
        }
        assert.strictEqual(timedOut101, true, 'Voice Director enforces timeoutMs via Promise.race');
        vdPlugin.api.nativeFetch = origNativeFetch;

        // 4f) Output Guard: lastAuditSummary does not leak [Style Caution] across chats
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await host.runAfterRequest('에리스가 잠시 멈춰 섰다. 그건 그녀가 두려움을 감추는 방어기제였다. 그리고 汉字가 섞였다. 한글 문장 길이를 충분히 채우기 위해 서사를 덧붙인다.', 'model');
        const contribsA = plain(await kernelOf(host).collectPromptContributions({ scopeId: 'chat-main-01', turn: 1, recentAssistantTexts: ['조용한 오후였다.'] }));
        const ogContribA = contribsA.find(c => c.label === 'outputGuard')?.text || '';
        assert.ok(ogContribA.includes('[Style Caution]'), `foreign leak caution recorded in active chat-main-01:\n${ogContribA}`);
        const contribsB = plain(await kernelOf(host).collectPromptContributions({ scopeId: 'chat-other-101-b', turn: 1, recentAssistantTexts: ['조용한 오후였다.'] }));
        const ogContribB = contribsB.find(c => c.label === 'outputGuard')?.text || '';
        assert.ok(!ogContribB.includes('[Style Caution]'), `foreign leak caution in main chat must NOT leak into chat-other-101-b:\n${ogContribB}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('102. Phase 2 3-Core accuracy & race fixes: Entity Core SFW/loreCache/liveIntimacyKeys/renderApp/revert, Story Author midnight/resolved/noun-fragment/revert, World Core RULE_RE/DEADLINE_RE/stems/factions/revert', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(STORY);
        host.install(WORLD);
        await waitFor(() => ['libra.entity.core', 'libra.story.author', 'libra.world.core'].every(id => linkedIds(host).includes(id)), 6000, '3 cores linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;

        // ── 1) Entity Core: SFW false-positive guard vs genuine signals ──
        const S_EC = 'ec-sfw-102';
        await ecApi.analyzeTurnNow({
            scopeId: S_EC,
            turn: {
                id: 'ec102-1', turnIdx: 1,
                cleanU: 'I walked in the cold wind that cast a shadow to update the candidate.',
                cleanA: '아린은 뒤를 돌아보지 않았다. 마우스를 클릭해서 정사각형을 보고 마술을 부렸다. We discussed analysis of the canal. She became calm and came into the room. 요즘 수면 부족으로 피곤해 보였다.',
                packet: { s: '평범한 대화', loc: '서재', cast: ['아린'], axes: { E: [{ key: '아린.기분', text: '차분함' }] } }
            }
        });
        let ecSt = plain(await ecApi.getState(S_EC));
        const arinBody = ecSt.reader.gauges.body['아린'] || {};
        const arinSleep = ecSt.reader.gauges.sleep['아린'] || {};
        const arinIg = ecSt.reader.gauges.intimacy['아린'] || {};
        const arinRel = ecSt.reader.gauges.relsim?.pairs?.['@persona::아린'] || {};
        assert.strictEqual((arinBody.illnesses || []).length, 0, `SFW cold wind/shadow must not trigger illness: ${JSON.stringify(arinBody.illnesses)}`);
        assert.strictEqual((arinBody.injuries || []).length, 0, `SFW text must not trigger injury: ${JSON.stringify(arinBody.injuries)}`);
        assert.ok(!arinSleep.asleep && Number(arinSleep.depth || 0) === 0, `수면 부족 must not mark asleep: ${JSON.stringify(arinSleep)}`);
        assert.strictEqual(Number(arinIg.excitement || 0), 0, 'SFW 돌아보지/클릭/정사각형/analysis/came into the room must not raise excitement');
        assert.ok(!arinIg.position, `analysis of the canal must not set position: ${arinIg.position}`);
        assert.strictEqual(Number(arinIg.climaxCount || 0), 0, 'came into the room must not trigger climax');
        assert.notStrictEqual(arinRel.lastAct, 'date', 'update the candidate must not trigger relsim date act');

        await ecApi.analyzeTurnNow({
            scopeId: S_EC,
            turn: {
                id: 'ec102-2', turnIdx: 2,
                cleanU: '아린과 술을 마셨다. 클리토리스를 자극하며 anal sex를 했다.',
                cleanA: '아린이 caught a cold로 열이 오르고 손에 깊은 상처가 남았다.',
                packet: { s: '사건', loc: '침실', cast: ['아린'], axes: { E: [{ key: '아린.기분', text: '열기' }] } }
            }
        });
        ecSt = plain(await ecApi.getState(S_EC));
        assert.ok((ecSt.reader.gauges.body['아린']?.illnesses || []).some(i => i.label === '감기'), 'caught a cold still triggers 감기');
        assert.ok((ecSt.reader.gauges.body['아린']?.injuries || []).length >= 1, '깊은 상처 still registers injury');
        assert.strictEqual(ecSt.reader.gauges.intimacy['아린']?.position, '애널 (anal)', 'anal sex still sets 애널 position');
        assert.ok(ecSt.reader.gauges.intimacy['아린']?.libido > 25, '술을 마셨다 boosts libido');

        // ── 2) Entity Core: loreCache isolation across characters ──
        host.mockChar.name = 'CharA';
        host.mockChar.lorebook = [{ comment: '하나 설정', key: '하나', content: '성별: 여성. 주인공의 친남매다.' }];
        await ecApi.analyzeTurnNow({
            scopeId: 'ec-lore-102',
            turn: { id: 'lc1', turnIdx: 1, cleanU: '하나와 대화', cleanA: '하나가 웃었다.', packet: { s: '인사', loc: '방', cast: ['하나'], axes: {} } }
        });
        const stCharA = plain(await ecApi.getState('ec-lore-102'));
        assert.strictEqual(stCharA.reader.gauges.relsim?.pairs?.['@persona::하나']?.kinshipLocked, true, 'CharA sibling lore detected');
        // Switch character within cache TTL
        host.mockChar.name = 'CharB';
        host.mockChar.lorebook = [{ comment: '유나 설정', key: '유나', content: '성별: 남성. 동료 탐색가다.' }];
        await ecApi.analyzeTurnNow({
            scopeId: 'ec-lore-102',
            turn: { id: 'lc2', turnIdx: 2, cleanU: '유나와 대화', cleanA: '유나가 답했다.', packet: { s: '대화', loc: '방', cast: ['유나'], axes: {} } }
        });
        const stCharB = plain(await ecApi.getState('ec-lore-102'));
        assert.strictEqual(stCharB.entities['유나']?.gender, 'male', 'loreCache invalidated when character changed, reading CharB 유나=male');

        // ── 3) Entity Core: liveIntimacyKeys budget clipping accuracy ──
        const S_CLIP = 'ec-clip-102';
        await ecApi.analyzeTurnNow({
            scopeId: S_CLIP,
            turn: {
                id: 'cl1', turnIdx: 1,
                cleanU: '세라와 미아의 목덜미를 만지며 입술을 맞췄다.',
                cleanA: '세라가 숨을 삼켰고 미아의 어깨가 떨렸다. 긴 대화가 이어졌다.',
                packet: {
                    s: '긴장', loc: '응접실', cast: ['세라', '미아'],
                    axes: {
                        E: [
                            { key: '세라.심리', text: '마음을 놓지 못하고 아주 긴장한 채로 상황을 살피며 상대의 반응과 의도를 꼼꼼히 재고 있다' },
                            { key: '미아.심리', text: '복잡한 감정과 오랜 경계심이 뒤섞여 쉽게 다가오지 못한 채 뒤로 물러서서 지켜보고 있다' }
                        ]
                    }
                }
            }
        });
        await ecApi.editEntity(S_CLIP, '세라', {
            goals: [
                '오늘 밤 안으로 숨겨둔 서류와 열쇠의 행방을 반드시 확인하고 주도권을 되찾아야 한다',
                '응접실 바깥의 복도와 계단까지 경비 인원의 동선을 전부 파악해 퇴로를 미리 확보한다',
                '상대가 꺼내는 조건의 허점을 끝까지 파고들어 유리한 합의를 이끌어내려 한다'
            ]
        });
        await ecApi.editEntity(S_CLIP, '미아', {
            goals: [
                '상대의 진짜 속내가 드러날 때까지 침묵을 지키며 안전한 거리를 끝까지 확보한다',
                '창가 쪽 비상문을 통해 언제든 빠져나갈 수 있도록 주위 시선을 분산시켜 둔다',
                '세라가 감추고 있는 비밀 장부의 위치를 알아내기 전에는 결코 물러서지 않는다'
            ]
        });
        const clipContribs = plain(await kernelOf(host).collectPromptContributions({ scopeId: S_CLIP, turn: 1, budgetTokens: 420, userText: '세라와 미아' }));
        const clipLive = clipContribs.find(c => c.label === 'entityCoreLive')?.text || '';
        const clipRead = clipContribs.find(c => c.label === 'entityCoreReadings')?.text || '';
        assert.ok(clipLive.includes('Name: 세라') && clipLive.includes('Intimacy'), `first entity fits in tight live budget:\n${clipLive}`);
        assert.ok(!clipLive.includes('Name: 미아') || !clipLive.split('Name: 미아')[1]?.includes('Intimacy'), `second entity intimacy clipped out of live:\n${clipLive}`);
        assert.ok(clipRead.includes('미아 · 정사 게이지'), `readings must NOT suppress clipped entity 미아:\n${clipRead}`);
        assert.ok(!clipRead.includes('세라 · 정사 게이지'), `readings still suppresses live-present 세라 intimacy gauge:\n${clipRead}`);

        // ── 4) Entity Core: renderApp write-avoidance + minor fixes ──
        const ecPlugin = host.plugins.get('libra_entity_core');
        const firstOpen102 = await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S_EC }); // settle any initial auto-card registration
        assert.strictEqual(firstOpen102.ok, true, JSON.stringify(firstOpen102));
        const origMapSet = host.storageMap.set.bind(host.storageMap);
        let ecStateWrites = 0;
        host.storageMap.set = (k, v) => {
            if (String(k).includes('libra.entity.core') && String(k).includes(S_EC) && /:state$/.test(String(k))) ecStateWrites += 1;
            return origMapSet(k, v);
        };
        const secondOpen102 = await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S_EC });
        host.storageMap.set = origMapSet;
        assert.strictEqual(secondOpen102.ok, true, JSON.stringify(secondOpen102));
        assert.strictEqual(ecStateWrites, 0, 'renderApp must not rewrite STATE_KEY when nothing changed');
        const ecOverlay102 = ecPlugin.doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(ecOverlay102 && ecOverlay102.innerHTML.length > 0, 'Entity Core app overlay renders normally');

        // personaBlockOf /200 depth & conflict_reconcile '미련' proposal
        await ecApi.setPersona(S_EC, '푸딩');
        await ecApi.setGauge(S_EC, 'sleep', '푸딩', { depth: 120 });
        const pvSleep102 = plain(await ecApi.previewPrompt(S_EC, ''));
        assert.ok(pvSleep102.live.includes('depth 120/200'), `personaBlockOf sleep denominator is /200:\n${pvSleep102.live}`);
        await ecApi.analyzeTurnNow({
            scopeId: 'ec-reconcile-102',
            turn: {
                id: 'rec1', turnIdx: 1,
                cleanU: '다연에게 진심으로 미안해하며 화해를 청했다.',
                cleanA: '다연이 조용히 고개를 끄덕였다.',
                packet: { s: '화해 시도', loc: '복도', cast: ['다연'], axes: { E: [{ key: '다연.감정', text: '조용한 침묵' }] } }
            }
        });
        const recSt102 = plain(await ecApi.getState('ec-reconcile-102'));
        const recBond = (plain(await ecApi.getCards('ec-reconcile-102')).bondCards || []).find(b => b.to === '다연');
        const recProp = (recSt102.reader?.gauges?.proposals || []).find(p => p.to === '다연');
        assert.ok(recBond?.tones?.includes('미련') || recProp?.tones?.includes('미련'), `conflict_reconcile proposes 미련 tone: bond=${JSON.stringify(recBond)} prop=${JSON.stringify(recProp)}`);

        // ── 5) Story Author: midnight wrap-around, English deadlines, resolved min-len, Korean nouns ──
        const scopeMainSa = await L.Memory.resolveScope(false);
        const S_SA = scopeMainSa.rawScopeId || 'chat-main-01';
        const storeSa = await L.DbMemoryEngine.loadChatStore(scopeMainSa.chatKey, S_SA);
        storeSa.recordsById = new Map([['sa1', {
            id: 'sa1', turnIdx: 1,
            cleanU: '상황 정리',
            cleanA: '긴장된 대화',
            packet: {
                s: '협의', loc: '서재', time: '2026-12-08 00:45', cast: ['에리스'],
                resolved: ['문'],
                axes: {
                    P: [
                        { key: '비밀 문서 전달', text: '비밀 문서가 아직 전달되지 않음' },
                        { key: '협상의 결과', text: '협상의 결과' },
                        { key: '중요한 회의', text: '중요한 회의' },
                        { key: '오래된 마을', text: '오래된 마을' }
                    ]
                }
            }
        }]]);
        storeSa.manifest.activeChain = ['sa1'];
        storeSa.manifest.inheritedIds = [];
        await L.DbMemoryEngine.saveChatStore(storeSa, scopeMainSa.chatKey);
        await saApi.rebuild(S_SA);
        let saSt = plain(await saApi.getState(S_SA));
        assert.ok(saSt.ledger.payoffTracker.some(p => p.label.includes('비밀 문서 전달') && p.status === 'open'), `1-char resolved key "문" must not wipe "비밀 문서 전달": ${JSON.stringify(saSt.ledger.payoffTracker)}`);

        // Inject author plan to verify isTimeTextStale wrap-around + English deadline + noun ledger retention
        const readMapJson = (k) => { const raw = host.storageMap.get(k); return typeof raw === 'string' ? JSON.parse(raw) : plain(raw); };
        const writeMapJson = (k, obj) => { const raw = host.storageMap.get(k); host.storageMap.set(k, typeof raw === 'string' ? JSON.stringify(obj) : obj); };
        const saKey102 = [...host.storageMap.keys()].find(k => k.includes('libra.story.author') && k.includes(S_SA) && /:state$/.test(k));
        const saObj102 = readMapJson(saKey102);
        saObj102.author = {
            ...saObj102.author,
            currentArc: '심야 대치',
            narrativeGoal: '23:30 상황에 맞춰 문서를 확인한다',
            nextBeats: ['23:30 정각에 맞춰 에리스가 문을 두드린다'],
            planLoc: '서재',
            lastPlanTurn: 1,
            lastUpdated: Date.now(),
            source: 'ai'
        };
        writeMapJson(saKey102, saObj102);
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S_SA });

        // 23:30 vs 00:45 -> 75 min past across midnight => STALE!
        const saWrapStale = plain(await kernelOf(host).collectPromptContributions({
            scopeId: S_SA, turn: 1, lastSceneHead: { turnIdx: 1, loc: '서재', time: '2026-12-08 00:45' }
        }));
        const saPlan1 = saWrapStale.find(c => c.label === 'storyAuthorPlan')?.text || '';
        const saLedger1 = saWrapStale.find(c => c.label === 'storyLedger')?.text || '';
        assert.ok(saPlan1.includes('Stale scene plan'), `23:30 plan is stale at 00:45 across midnight:\n${saPlan1}`);
        assert.ok(saLedger1.includes('협상의 결과') || saLedger1.includes('중요한 회의') || saLedger1.includes('오래된 마을'), `complete Korean noun phrases kept in ledger:\n${saLedger1}`);

        // 00:30 vs 23:45 -> 23h15m ahead / NOT past => NOT stale!
        saObj102.author.narrativeGoal = '00:30 자정 직후 만남 준비';
        saObj102.author.nextBeats = ['00:30 기준으로 동선을 점검한다'];
        writeMapJson(saKey102, saObj102);
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S_SA });
        const saBeforeMidnight = plain(await kernelOf(host).collectPromptContributions({
            scopeId: S_SA, turn: 1, lastSceneHead: { turnIdx: 1, loc: '서재', time: '2026-12-08 23:45' }
        }));
        const saPlan2 = saBeforeMidnight.find(c => c.label === 'storyAuthorPlan')?.text || '';
        assert.ok(saPlan2.includes('Narrative Goal:'), `00:30 plan at 23:45 is NOT falsely marked stale:\n${saPlan2}`);

        // English deadline "by 14:00" when curTime is "16:00" => exempted future deadline => NOT stale!
        saObj102.author.narrativeGoal = 'Meet by 14:00 at the courtyard';
        saObj102.author.nextBeats = ['Wait until 14:00 deadline'];
        writeMapJson(saKey102, saObj102);
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S_SA });
        const saEngDeadline = plain(await kernelOf(host).collectPromptContributions({
            scopeId: S_SA, turn: 1, lastSceneHead: { turnIdx: 1, loc: '서재', time: '2026-12-08 16:00' }
        }));
        const saPlan3 = saEngDeadline.find(c => c.label === 'storyAuthorPlan')?.text || '';
        assert.ok(saPlan3.includes('Narrative Goal:'), `English future deadline "by 14:00" exempted from staleness:\n${saPlan3}`);

        // ── 6) World Core: RULE_RE, access aspect, DEADLINE_RE, stemTokensOf, scanFactions ──
        const S_WC = 'wc-102';
        await wcApi.analyzeTurnNow({
            scopeId: S_WC,
            turn: {
                id: 'wc1', turnIdx: 1,
                packet: {
                    s: '백은기사단과 Silver Guild 그리고 Order of Dawn이 우리교회 및 새조직 그리고 The Guild와 대립한다.',
                    loc: '북쪽 성문',
                    cast: ['에리스'],
                    axes: {
                        W: [
                            { key: '메모', text: 'a hidden flaw in the plan' },
                            { key: '감상', text: 'feeling lonely whenever it rains' },
                            { key: '교본', text: '올바른 호흡법과 방법 설명' },
                            { key: '북쪽 성문', text: '성문 봉쇄' },
                            { key: '왕국 법령', text: 'Law: 야간 출입이 제한된다' },
                            { key: '치안', text: 'curfew after midnight' },
                            { key: '광장', text: 'street condition worsened' },
                            { key: '광장', text: 'storm conflict escalated' }
                        ],
                        P: [
                            { key: '과거1', text: '3 minutes ago something dropped' },
                            { key: '과거2', text: '10일 전에 다녀간 흔적' },
                            { key: '과거3', text: 'We met before in another town' },
                            { key: '과거4', text: '지금까지 버텼다' },
                            { key: '시한1', text: '자정 전에 도착해야 함' },
                            { key: '시한2', text: '3시간 안에 탈출해야 함' }
                        ]
                    }
                }
            }
        });
        const wcSt = plain(await wcApi.getState(S_WC));
        const wcRules = wcSt.rules.filter(r => r.kind === 'rule').map(r => r.text);
        const wcConds = wcSt.rules.filter(r => r.kind === 'condition');
        assert.ok(!wcRules.some(t => /flaw|lonely|whenever|호흡법|성문 봉쇄/.test(t)), `SFW/access terms not classified as rules: ${JSON.stringify(wcRules)}`);
        assert.ok(wcRules.some(t => /야간 출입이 제한된다/.test(t)) && wcRules.some(t => /curfew after midnight/.test(t)), `real rules preserved: ${JSON.stringify(wcRules)}`);
        assert.ok(wcConds.some(c => c.text === '성문 봉쇄' && c.aspect === 'access'), `성문 봉쇄 classified as access condition: ${JSON.stringify(wcConds)}`);
        assert.ok(wcConds.some(c => c.text === 'street condition worsened') && wcConds.some(c => c.text === 'storm conflict escalated'), `English conditions street/storm do not collide on 2-letter stems: ${JSON.stringify(wcConds)}`);

        const wcClocks = wcSt.clocks.map(c => c.key);
        assert.ok(!wcClocks.some(k => /과거/.test(k)), `past-time phrases do not open clocks: ${JSON.stringify(wcClocks)}`);
        assert.ok(wcClocks.includes('시한1') && wcClocks.includes('시한2'), `valid deadlines open clocks: ${JSON.stringify(wcClocks)}`);

        const wcFactions = Object.values(wcSt.factions).map(f => f.name);
        assert.ok(wcFactions.includes('백은기사단') && wcFactions.includes('Silver Guild') && wcFactions.includes('Order of Dawn'), `KO+EN factions captured: ${JSON.stringify(wcFactions)}`);
        assert.ok(!wcFactions.some(n => /^(?:우리교회|새조직|The Guild|Guild)$/i.test(n)), `generic KO/EN stopword factions rejected: ${JSON.stringify(wcFactions)}`);

        // ── 7) Unified onTurnReverted cleanup across all 3 core extensions ──
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'rev-u1', data: '1턴 시작' },
            { role: 'char', chatId: 'rev-a1', data: '에리스가 방에 들어왔다.' },
            { role: 'user', chatId: 'rev-u2', data: '2턴 진행' },
            { role: 'char', chatId: 'rev-a2', data: '에리스가 떠났다.' }
        ];
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await waitFor(async () => (await ecApi.getState('chat-main-01')).meta.lastTurnIdx >= 2, 3000, 'main chat 2 turns ingested');

        // Inject future (turn 5) AI artifacts & future entity edit
        const ecMainKey = [...host.storageMap.keys()].find(k => k.includes('libra.entity.core') && k.includes('chat-main-01') && /:state$/.test(k));
        const ecEdKey = [...host.storageMap.keys()].find(k => k.includes('libra.entity.core') && k.includes('chat-main-01') && /:edits$/.test(k));
        const preMainObj = readMapJson(ecMainKey);
        const revEntKey = Object.keys(preMainObj.entities || {})[0] || '에리스';
        await ecApi.editEntity('chat-main-01', revEntKey, { mood: '미래턴기분' });
        const ecMainObj = readMapJson(ecMainKey);
        ecMainObj.meta.lastAiTurn = 5;
        ecMainObj.meta.lastAiAt = Date.now();
        if (ecMainObj.entities[revEntKey]) {
            ecMainObj.entities[revEntKey].profile = { coreMind: '미래 AI 프로파일', goals: [], traits: [] };
            ecMainObj.entities[revEntKey].locks = ['미래 AI 락'];
        }
        writeMapJson(ecMainKey, ecMainObj);
        const ecEdObj = ecEdKey ? readMapJson(ecEdKey) : { pins: {}, timeline: [], relations: {} };
        ecEdObj.timeline.push({ seq: 99, turnIdx: 5, kind: 'entity', key: revEntKey, name: revEntKey, patch: { location: '미래 장소' } });
        if (ecEdKey) writeMapJson(ecEdKey, ecEdObj);

        const saMainKey = [...host.storageMap.keys()].find(k => k.includes('libra.story.author') && k.includes('chat-main-01') && /:state$/.test(k));
        const saMainObj = readMapJson(saMainKey);
        saMainObj.author.narrativeGoal = '미래 턴 목표';
        saMainObj.author.lastPlanTurn = 5;
        saMainObj.author.lastUpdated = Date.now();
        saMainObj.author.source = 'ai';
        saMainObj.director.sceneMandate = '미래 턴 연출';
        saMainObj.director.lastTurn = 5;
        saMainObj.director.lastUpdated = Date.now();
        saMainObj.director.source = 'ai';
        writeMapJson(saMainKey, saMainObj);

        const wcMainKey = [...host.storageMap.keys()].find(k => k.includes('libra.world.core') && k.includes('chat-main-01') && /:state$/.test(k));
        const wcMainObj = readMapJson(wcMainKey);
        wcMainObj.meta.lastAiTurn = 5;
        wcMainObj.meta.lastAiAt = Date.now();
        wcMainObj.codex = { ...(wcMainObj.codex || {}), laws: ['미래 코덱스 법칙'] };
        writeMapJson(wcMainKey, wcMainObj);

        // Clear caches via chat-branched only to read mutated storage cleanly before revert, then revert turn 2 -> turn 1
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: 'chat-main-01' });
        host.mockChar.chats[0].message = host.mockChar.chats[0].message.slice(0, 2);
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await waitFor(async () => (await ecApi.getState('chat-main-01')).meta.lastTurnIdx === 1, 3000, 'reverted to turn 1');

        const ecRev = plain(await ecApi.getState('chat-main-01'));
        assert.strictEqual(ecRev.meta.lastAiTurn, 0, 'Entity Core clears stale lastAiTurn on revert');
        assert.strictEqual(ecRev.entities[revEntKey]?.profile || null, null, 'Entity Core clears future AI profile on revert');
        assert.strictEqual((ecRev.entities[revEntKey]?.locks || []).length, 0, 'Entity Core clears future AI locks on revert');
        assert.notStrictEqual(ecRev.entities[revEntKey]?.location, '미래 장소', 'Entity Core skips replaying future timeline edits on revert');

        const saRev = plain(await saApi.getState('chat-main-01'));
        assert.strictEqual(saRev.author.lastPlanTurn, 0, 'Story Author clears future author plan on revert');
        assert.strictEqual(saRev.director.lastTurn, 0, 'Story Author clears future director state on revert');

        const wcRev = plain(await wcApi.getState('chat-main-01'));
        assert.strictEqual(wcRev.meta.lastAiTurn, 0, 'World Core clears future lastAiTurn on revert');
        assert.strictEqual((wcRev.codex?.laws || []).length, 0, 'World Core clears future codex on revert');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('103. Phase 3 universalization & legacy cleanup: no card/sentinel leaks, BUILTIN_REGISTRY parity & migrating dir removed', async () => {
        // 1) No card-specific name, Leave r2 UI copy, or OK_AUX_MODEL test sentinel in production scripts
        const extFiles = fs.readdirSync(path.join(ROOT, 'extensions'))
            .filter(f => f.endsWith('.js'))
            .map(f => path.join(ROOT, 'extensions', f));
        const prodFiles = [path.join(ROOT, CORE), ...extFiles];
        for (const filePath of prodFiles) {
            const src = fs.readFileSync(filePath, 'utf8');
            const rel = path.relative(ROOT, filePath);
            assert.ok(!src.includes('세령'), `${rel} must not contain card-specific name 세령`);
            assert.ok(!src.includes('OK_AUX_MODEL'), `${rel} must not contain test sentinel OK_AUX_MODEL`);
            assert.ok(!/Leave r2/i.test(src), `${rel} must not hardcode Leave r2 preset name`);
        }

        // 2) Legacy extensions/migrating directory is deleted
        assert.strictEqual(fs.existsSync(path.join(ROOT, 'extensions', 'migrating')), false, 'extensions/migrating directory must be removed');

        // 3) BUILTIN_REGISTRY in Core is in exact parity with registry.json
        const builtinMatch = coreSource.match(/const BUILTIN_REGISTRY = Object\.freeze\((\{[\s\S]*?\n\s*\})\);/);
        assert.ok(builtinMatch, 'BUILTIN_REGISTRY declaration found in Core');
        const builtinReg = new Function('LIBRA_CORE_PLUGIN_NAME', 'LIBRA_CORE_VERSION', `return (${builtinMatch[1]});`)(CORE_NAME, registry.core.version);
        assert.deepStrictEqual(builtinReg, registry, 'BUILTIN_REGISTRY in LIBRA_World_Manager.js matches registry.json');

        // 4) Input Writer & OOC Assistant accept a literal "OK" AI reply while falling back cleanly on empty string
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(WRITER);
        host.install(OOC);
        await waitFor(() => linkedIds(host).includes('libra.input.writer') && linkedIds(host).includes('libra.ooc.assistant'), 6000, 'writer & ooc linked');
        const iwApi = host.sandboxOf('libra_input_writer').LIBRA_InputWriterAPI;
        const oocApi = host.sandboxOf('libra_ooc_assistant').LIBRA_OocAssistantAPI;

        host.llmReply = () => 'OK';
        const iwOk = plain(await iwApi.draft({ scopeId: 'chat-main-01', note: '고개를 끄덕인다', tone: 'natural', pov: '1st', length: 'short' }));
        assert.strictEqual(iwOk.draft, 'OK', 'Input Writer preserves literal OK AI output');
        assert.strictEqual(iwOk.source, 'ai');
        const oocOk = plain(await oocApi.ask('짧게 답해줘', { scopeId: 'chat-main-01' }));
        assert.strictEqual(oocOk.answer, 'OK', 'OOC Assistant preserves literal OK AI output');

        host.llmReply = () => '';
        const iwEmpty = plain(await iwApi.draft({ scopeId: 'chat-main-01', note: '창밖을 본다', tone: 'natural', pov: '1st', length: 'short' }));
        assert.strictEqual(iwEmpty.source, 'fallback', 'Input Writer falls back cleanly when AI output is empty');
        assert.strictEqual(iwEmpty.draft, '창밖을 본다');
        const oocEmpty = plain(await oocApi.ask('빈 응답 확인', { scopeId: 'chat-main-01' }));
        assert.ok(oocEmpty.answer && oocEmpty.answer !== 'OK', `OOC Assistant falls back cleanly when AI output is empty: ${oocEmpty.answer}`);

        const unexpectedErrors103 = host.errors.filter(e => !JSON.stringify(e).includes('returned no text content'));
        assert.strictEqual(unexpectedErrors103.length, 0, JSON.stringify(unexpectedErrors103.slice(0, 3)));
    });

    await test('104. T69 audit fixes: possessive-role <-> proper-name merge, <sr-status> HUD clock SSOT, scheduled P pruning, World Core 어디까지/sameThing, Entity Core reunion/off-scene/cold-미련', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(WORLD);
        await waitFor(() => ['libra.entity.core', 'libra.world.core'].every(id => linkedIds(host).includes(id)), 6000, 'ec+wc linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;

        // 1) Core Continuity: 세령의 언니 + 유혜연 unification + HUD <sr-status> clock SSOT + past scheduled P pruning
        const store104 = await L.DbMemoryEngine.loadChatStore('core-104', 'core-104');
        const recs104 = [
            {
                id: 't27', turnIdx: 27,
                cleanU: '저녁 약속을 물었다.',
                cleanA: '세령은 저녁 자리와 오늘 안으로 끝낼 일을 확인했다.',
                packet: {
                    s: '약속 확인', loc: '1302호', time: '2026-11-08 10:52', cast: ['세령', '푸딩'],
                    axes: {
                        E: [{ key: '세령.기억', text: '2026-11-08 11:25 거실 기억이 남아 있음' }],
                        P: [
                            { key: '2026-11-08 저녁 8시(조금 일찍)', text: '세령이 푸딩을 데리고 유혜연을 만나러 가야 함.' },
                            { key: '2026-11-08 11:25', text: '세령이 푸딩의 손이 떠지지 않으면 경찰을 부르겠다고 예고함' },
                            { key: '2026-11-08 21:00', text: '카페를 나서기 전 유혜연과 약속한 확인을 하기로 함' }
                        ]
                    },
                    resolved: []
                }
            },
            {
                id: 't67', turnIdx: 67,
                cleanU: '언니가 물었다.',
                cleanA: '세령의 언니, 유혜연이 소매 끝을 확인했다.',
                packet: {
                    s: '카페 대면', loc: '공덕역 반대편 카페', time: '2026-11-08 20:05', cast: ['유세령', '세령의 언니', '푸딩'],
                    axes: {
                        E: [
                            { key: '세령의 언니.위치', text: '공덕역 반대편 카페' },
                            { key: '세령의 언니.태도', text: '손목 자국을 추궁함' }
                        ],
                        P: [{ key: '재연락', text: '2026-11-08 21시 이후 다시 연락하기로 함' }]
                    },
                    resolved: []
                }
            },
            {
                id: 't69', turnIdx: 69,
                cleanU: '잠시 나가자고 했다.',
                cleanA: '푸딩이 유혜연을 카페 화장실로 데려가 문을 닫았다.',
                packet: {
                    s: '화장실 대화', loc: '공덕역 반대편 카페 화장실', time: '2026-11-08 20:10', cast: ['푸딩', '유혜연'],
                    axes: {
                        E: [
                            { key: '유혜연.위치', text: '공덕역 반대편 카페 화장실' },
                            { key: '유혜연.감정', text: '침묵을 견딤' }
                        ]
                    },
                    resolved: []
                }
            }
        ];
        store104.recordsById = new Map(recs104.map(r => [r.id, r]));
        store104.manifest.activeChain = recs104.map(r => r.id);
        store104.manifest.inheritedIds = [];
        store104.manifest.lastSceneHead = { turnIdx: 69, loc: '공덕역 반대편 카페 화장실', time: '2026-11-08 20:10', s: '화장실 대화', cast: ['푸딩', '유혜연'] };
        L.DbMemoryEngine.reduceContinuityState(store104, { force: true });
        await L.DbMemoryEngine.saveChatStore(store104, 'core-104');

        // Newer HUD <sr-status time="2026-11-08 20:26"> drives [ACTIVE SCENE] + [World Core Live] + pruning
        const recallHudNew = await L.DbMemoryEngine.buildRecallContext(
            store104,
            [{ role: 'user', content: '지금 상황을 본다.' }],
            { excludeRecentTurns: 0, liftedStatusTime: '2026-11-08 20:26' }
        );
        const dynNew = recallHudNew.dynamicBlock;
        const contNew = (dynNew.split('[CURRENT CONTINUITY STATE')[1] || '').split('\n[')[0];
        assert.ok(contNew.includes('- 유혜연:') && contNew.includes('위치=공덕역 반대편 카페 화장실'), `세령의 언니 + 유혜연 unified into 유혜연 at 최신 위치:\n${contNew}`);
        assert.ok(!contNew.includes('- 세령의 언니:') && !contNew.includes('- 언니:'), `no duplicate 세령의 언니 row:\n${contNew}`);
        assert.ok(contNew.includes('기억=2026-11-08 11:25 거실 기억이 남아 있음'), `character historical memory field preserved:\n${contNew}`);
        assert.ok(dynNew.includes('[ACTIVE SCENE]') && dynNew.includes('2026-11-08 20:26 @ 공덕역 반대편 카페 화장실'), `HUD clock synced to [ACTIVE SCENE]:\n${dynNew}`);
        const pAndHooksNew = `${(dynNew.split('\n[P]\n')[1] || '').split(/\n\[[A-Z]/)[0]}\n${(dynNew.split('\n[OPEN HOOKS]\n')[1] || '').split(/\n\[[A-Z]/)[0]}`;
        assert.ok(!pAndHooksNew.includes('11:25'), `past 11:25 scheduled P pruned from [P]/[OPEN HOOKS]:\n${pAndHooksNew}`);
        assert.ok(!pAndHooksNew.includes('저녁 8시(조금 일찍)'), `past 20:00 scheduled P pruned at 20:26:\n${pAndHooksNew}`);
        assert.ok(pAndHooksNew.includes('2026-11-08 21:00') && pAndHooksNew.includes('21시 이후'), `future schedules preserved:\n${pAndHooksNew}`);

        // Older HUD time must NOT pull clock backwards
        const recallHudOld = await L.DbMemoryEngine.buildRecallContext(
            store104,
            [{ role: 'user', content: '지금 상황을 본다.' }],
            { excludeRecentTurns: 0, liftedStatusTime: '2026-11-08 19:50' }
        );
        assert.ok(recallHudOld.dynamicBlock.includes('2026-11-08 20:10 @ 공덕역 반대편 카페 화장실'), `older HUD time never rolls clock backwards:\n${recallHudOld.dynamicBlock}`);

        // Ambiguity guard: when two proper names match 세령의 언니, keep separate
        const ambigStore = await L.DbMemoryEngine.loadChatStore('ambig-104', 'ambig-104');
        const ambigRecs = [
            {
                id: 'am1', turnIdx: 1,
                cleanU: '대면', cleanA: '세령의 언니, 유혜연과 세령의 언니, 김수진이 모두 있었다.',
                packet: { s: '모임', loc: '카페', time: '2026-11-08 20:10', cast: ['세령의 언니', '유혜연', '김수진'], axes: { E: [{ key: '세령의 언니.위치', text: '카페' }, { key: '유혜연.위치', text: '창가' }, { key: '김수진.위치', text: '복도' }] } }
            }
        ];
        ambigStore.recordsById = new Map(ambigRecs.map(r => [r.id, r]));
        ambigStore.manifest.activeChain = ['am1'];
        L.DbMemoryEngine.reduceContinuityState(ambigStore, { force: true });
        const ambigRecall = await L.DbMemoryEngine.buildRecallContext(ambigStore, [{ role: 'user', content: '확인' }], { excludeRecentTurns: 0 });
        assert.ok(ambigRecall.dynamicBlock.includes('- 세령의 언니:') && ambigRecall.dynamicBlock.includes('- 유혜연:') && ambigRecall.dynamicBlock.includes('- 김수진:'), `ambiguity guard keeps 세령의 언니 separate:\n${ambigRecall.dynamicBlock}`);

        // Full beforeRequest flow: <sr-status time="2026-11-08 20:26"> syncs both Core [ACTIVE SCENE] and [World Core Live]
        const S_WC104 = 'chat-main-01';
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await waitFor(async () => (await wcApi.getState(S_WC104)).meta.lastTurnIdx >= 1, 3000, 'wc104 synced');
        await wcApi.analyzeTurnNow({
            scopeId: S_WC104,
            turn: {
                id: 'wc104-2', turnIdx: 2,
                packet: {
                    s: '진실 확인과 시한', loc: '공덕역 반대편 카페 화장실', time: '2026-11-08 20:10', cast: ['푸딩', '유혜연'],
                    axes: {
                        P: [
                            { key: '진실 범위', text: '세령이 언니에게 어디까지 진실을 설명할지' },
                            { key: '경위', text: '푸딩이 유혜연에게 어디까지 말할지' },
                            { key: '귀가 마감', text: '자정 전에 돌아와야 함' },
                            { key: '약속 시한', text: '18시까지 확인 필요' }
                        ]
                    }
                }
            }
        });
        const wcSt104 = plain(await wcApi.getState(S_WC104));
        const wcClockKeys = wcSt104.clocks.map(c => c.key);
        assert.ok(!wcClockKeys.some(k => k.includes('진실 범위') || k.includes('경위')), `어디까지 must NOT open clocks: ${JSON.stringify(wcClockKeys)}`);
        assert.ok(wcClockKeys.includes('귀가 마감') && wcClockKeys.includes('약속 시한'), `real deadlines still open clocks: ${JSON.stringify(wcClockKeys)}`);

        // Legacy non-deadline 어디까지 clock pruned by tidyWorld + prefix sameThing clock merge
        const wcKey104 = [...host.storageMap.keys()].find(k => k.includes('libra.world.core') && k.includes(S_WC104) && /:state$/.test(k));
        const readMapJson104 = (k) => { const raw = host.storageMap.get(k); return typeof raw === 'string' ? JSON.parse(raw) : plain(raw); };
        const writeMapJson104 = (k, obj) => { const raw = host.storageMap.get(k); host.storageMap.set(k, typeof raw === 'string' ? JSON.stringify(obj) : obj); };
        const wcRaw104 = readMapJson104(wcKey104);
        wcRaw104.clocks.push(
            { key: '진실 어디까지', label: '세령이 어디까지 진실을 설명할지', text: '어디까지 말할지 미정', region: '카페', openedAt: 1, lastSeen: 1, ticks: 1, status: 'open', resolvedAt: 0, aliases: [] },
            { key: '관리인 도착 예정 확인', label: '관리인 도착 예정 확인', text: '확인 대기', region: '복도', openedAt: 1, lastSeen: 1, ticks: 1, status: 'open', resolvedAt: 0, aliases: [] },
            { key: '관리인 도착 예정 확인 여부', label: '관리인 도착 예정 확인 여부', text: '곧 도착 예정', region: '복도', openedAt: 1, lastSeen: 2, ticks: 1, status: 'open', resolvedAt: 0, aliases: [] }
        );
        writeMapJson104(wcKey104, wcRaw104);
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S_WC104 });
        const wcTidied104 = plain(await wcApi.getState(S_WC104));
        assert.ok(!wcTidied104.clocks.some(c => c.label.includes('어디까지')), `tidyWorld pruned legacy 어디까지 clock: ${JSON.stringify(wcTidied104.clocks.map(c => c.label))}`);
        assert.strictEqual(wcTidied104.clocks.filter(c => c.label.includes('관리인 도착 예정')).length, 1, `prefix sameThing clocks merged: ${JSON.stringify(wcTidied104.clocks.map(c => c.label))}`);

        const brOut104 = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'assistant', content: '문이 닫혔다.\n\n<sr-status time="2026-11-08 20:26" user_place="카페 화장실"/>' },
            { role: 'user', content: '대화를 이어간다.' }
        ], 'model');
        const brLive104 = String(brOut104.find(m => String(m.content).startsWith('[LIBRA Live Context'))?.content || '');
        assert.ok(brLive104.includes('[ACTIVE SCENE]') && brLive104.includes('2026-11-08 20:26'), `[ACTIVE SCENE] synced from HUD status:\n${brLive104}`);
        assert.ok(brLive104.includes('[World Core Live]') && brLive104.includes('2026-11-08 20:26'), `[World Core Live] Scene clock synced from HUD status:\n${brLive104}`);

        // 2) Entity Core: reunion regex + stranger guard, off-scene responder exclusion, cold+auto+미련 -> 경계, Phase 4 possessive <-> proper merge
        const S_EC104 = 'ec-104';
        await ecApi.setPersona(S_EC104, '푸딩');
        await ecApi.analyzeTurnNow({
            scopeId: S_EC104,
            turn: {
                id: 'ec104-1', turnIdx: 1,
                cleanU: '세령을 보았다.',
                cleanA: '세령이 고개를 돌리고 세령의 언니, 유혜연이 손목 자국을 보았다.',
                packet: {
                    s: '카페 만남', loc: '공덕역 반대편 카페', cast: ['세령', '세령의 언니', '유혜연'],
                    axes: {
                        E: [
                            { key: '유혜연.관계', text: '세령의 언니' },
                            { key: '세령.감정', text: '차가운 경계' }
                        ]
                    }
                }
            }
        });
        let ecSt104 = plain(await ecApi.getState(S_EC104));
        assert.ok(ecSt104.entities['유혜연'] && !ecSt104.entities['세령의 언니'], `Phase 4 merged 세령의 언니 into 유혜연: keys=${Object.keys(ecSt104.entities).join(',')}`);
        assert.ok(ecSt104.entities['유혜연'].aliases.includes('세령의 언니'), `aliases includes 세령의 언니: ${JSON.stringify(ecSt104.entities['유혜연'].aliases)}`);

        // Inject auto+cold+미련 Bond Card for 유혜연 and test off-scene 세령 exclusion + reunion stranger/non-romantic guard
        await ecApi.setCards({
            bondCards: [{ from: '@persona', to: '유혜연', stage: 'stranger', tone: 'cold', tones: '미련', auto: true }]
        }, S_EC104);
        await ecApi.analyzeTurnNow({
            scopeId: S_EC104,
            turn: {
                id: 'ec104-2', turnIdx: 2,
                cleanU: '화장실로 들어가며 대화를 다시 시작하자고 했고, 곧 돌아와 달라고 말했다.',
                cleanA: '유혜연은 세령 얘기를 꺼내며 우리 다시 시작이나 재결합 같은 말은 하지 말라고 선을 그었다.',
                packet: {
                    s: '화장실 대화', loc: '공덕역 반대편 카페 화장실', cast: ['푸딩', '유혜연'],
                    axes: { E: [{ key: '유혜연.행동', text: '문을 등지고 서 있음' }] }
                }
            }
        });
        ecSt104 = plain(await ecApi.getState(S_EC104));
        const pairs104 = ecSt104.reader?.gauges?.relsim?.pairs || {};
        assert.strictEqual(pairs104['@persona::세령']?.lastUpdatedTurn, 1, `off-scene 세령 must not be updated by RelSim on turn 2 when cast is [푸딩, 유혜연]: ${JSON.stringify(pairs104['@persona::세령'])}`);
        assert.notStrictEqual(pairs104['@persona::유혜연']?.lastAct, 'reunion', `stranger 유혜연 must not trigger reunion roll: ${JSON.stringify(pairs104['@persona::유혜연'])}`);

        // Also test reunion false-positive words ("돌아와", "대화를 다시 시작") even on an established non-stranger pair
        await ecApi.analyzeTurnNow({
            scopeId: 'ec-104-nonromantic',
            turn: {
                id: 'nr1', turnIdx: 1,
                cleanU: '다연이 카페로 돌아와 대화를 다시 시작했다.',
                cleanA: '다연은 자리에 앉아 메모를 펼쳤다.',
                packet: { s: '회의 재개', loc: '카페', cast: ['다연'], axes: {} }
            }
        });
        const nrSt104 = plain(await ecApi.getState('ec-104-nonromantic'));
        assert.notStrictEqual(nrSt104.reader?.gauges?.relsim?.pairs?.['@persona::다연']?.lastAct, 'reunion', `generic 돌아와 / 다시 시작 must not trigger reunion: ${JSON.stringify(nrSt104.reader?.gauges?.relsim?.pairs?.['@persona::다연'])}`);

        // Verify cold+auto+미련 normalizes to 경계 in [Entity Core Readings]
        await ecApi.analyzeTurnNow({
            scopeId: 'ec-104-bondtone',
            turn: {
                id: 'bt1', turnIdx: 1,
                cleanU: '유혜연과 데이트 하자고 말을 꺼냈다.',
                cleanA: '유혜연이 차갑게 바라보았다.',
                packet: { s: '대화', loc: '카페', cast: ['유혜연'], axes: {} }
            }
        });
        await ecApi.setCards({
            bondCards: [{ from: '@persona', to: '유혜연', stage: 'aware', tone: 'cold', tones: '미련', auto: true }]
        }, 'ec-104-bondtone');
        await ecApi.analyzeTurnNow({
            scopeId: 'ec-104-bondtone',
            turn: {
                id: 'bt2', turnIdx: 2,
                cleanU: '식사 하자고 권했다.',
                cleanA: '유혜연이 짧게 대답했다.',
                packet: { s: '대화', loc: '카페', cast: ['유혜연'], axes: {} }
            }
        });
        const pvTone104 = plain(await ecApi.previewPrompt('ec-104-bondtone', '유혜연'));
        assert.ok(!pvTone104.readingsLive.includes('결:미련') && pvTone104.readingsLive.includes('결:경계'), `cold+auto+미련 normalized to 경계 in Readings:\n${pvTone104.readingsLive}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('105. Static Prefix Lock sliding idle TTL keeps KV-cache locked across active turns even when lockedAt exceeds TTL', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        await L.Config.update({ memory: { contextCutterCacheTtlSec: 300 } });
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        const scope105 = await L.Memory.resolveScope(false);
        const store105 = await L.DbMemoryEngine.loadChatStore(scope105.chatKey, scope105.rawScopeId);
        const chainRef = store105.manifest.activeChain.slice(0, 1);
        assert.ok(chainRef.length >= 1, 'activeChain has at least one turn id');

        store105.episodesById.set('ep-105-6', {
            id: 'ep-105-6',
            seq: 6,
            origin: 'inherited',
            turnIds: [],
            startTurnIdx: 1,
            endTurnIdx: 1,
            timeRange: '2026-11-08 09:00 ~ 2026-11-08 12:00',
            favorite: false,
            muted: false,
            packet: { s: 'EP6 공덕역 이전 장면', loc: '카페', cast: ['세령'], axes: {} },
            updatedAt: Date.now()
        });
        store105.episodesDirty = true;
        await L.DbMemoryEngine.saveChatStore(store105, scope105.chatKey);

        const msgs1 = [
            { role: 'system', content: 'SYS' },
            { role: 'user', content: '첫 인사' },
            { role: 'assistant', content: '반가워요.' },
            { role: 'user', content: '잠깐 멈춘다.' }
        ];
        const out1 = await host.runBeforeRequest(msgs1, 'model');
        const stat1 = String(out1.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        assert.ok(stat1.includes('[EP6 · 2026-11-08 09:00 ~ 2026-11-08 12:00]'), `Turn 1 Static Context includes EP6:\n${stat1}`);
        const lock = kernelOf(host).getStaticPrefixLock(scope105.chatKey);
        assert.ok(lock && Number(lock.lockedAt) > 0 && Number(lock.lastUsedAt) > 0, 'lock initialized with lockedAt and lastUsedAt');

        // Turn 2 at T1 + 257s (<= 300s): lock hits and slides lastUsedAt forward
        const t2Age = 257000;
        lock.lockedAt = Date.now() - t2Age;
        lock.lastUsedAt = lock.lockedAt;
        const msgs2 = [...msgs1, { role: 'assistant', content: '응답 2' }, { role: 'user', content: '계속 진행한다.' }];
        const out2 = await host.runBeforeRequest(msgs2, 'model');
        const stat2 = String(out2.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        assert.strictEqual(stat2, stat1, 'Turn 2 Static Context stays byte-identical');
        assert.ok(Date.now() - lock.lastUsedAt < 5000, `Turn 2 slides lastUsedAt forward (delta=${Date.now() - lock.lastUsedAt}ms)`);

        // Consolidate EP7 in background, then simulate Turn 3 at T1 + 469s (> 300s) & T2 + 212s (<= 300s)
        store105.episodesById.set('ep-105-7', {
            id: 'ep-105-7',
            seq: 7,
            origin: 'inherited',
            turnIds: [],
            startTurnIdx: 1,
            endTurnIdx: 2,
            timeRange: '2026-11-08 12:24 ~ 2026-11-08 18:00',
            favorite: false,
            muted: false,
            packet: { s: '2026-11-08 12:24부터 18:00까지 1302호에서, 세령은 기다렸다.', loc: '1302호', cast: ['세령'], axes: {} },
            updatedAt: Date.now()
        });
        store105.episodesDirty = true;
        await L.DbMemoryEngine.saveChatStore(store105, scope105.chatKey);

        lock.lockedAt = Date.now() - 469000;
        lock.lastUsedAt = Date.now() - 212000;
        const msgs3 = [...msgs2, { role: 'assistant', content: '응답 3' }, { role: 'user', content: '문 잠금 소리가 났다.' }];
        const out3 = await host.runBeforeRequest(msgs3, 'model');
        const stat3 = String(out3.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        const live3 = String(out3.find(m => String(m.content || '').startsWith('[LIBRA Live Context'))?.content || '');
        assert.strictEqual(stat3, stat1, 'Turn 3 Static Context stays byte-identical across sliding TTL even when lockedAt > 300s');
        assert.ok(!stat3.includes('[EP7'), 'EP7 is NOT injected into Static Context while sliding TTL is active');
        assert.ok(live3.includes('[Archive Updates]') && live3.includes('[EP7 · 2026-11-08 12:24 ~ 2026-11-08 18:00]'), `EP7 delivered via Live [Archive Updates]:\n${live3}`);
        assert.ok(Date.now() - lock.lastUsedAt < 5000, `Turn 3 slides lastUsedAt forward again (delta=${Date.now() - lock.lastUsedAt}ms)`);

        // Turn 4 after true idle gap > 300s since lastUsedAt: lock expires and refreshes Static Context cleanly
        lock.lastUsedAt = Date.now() - 305000;
        const msgs4 = [...msgs3, { role: 'assistant', content: '응답 4' }, { role: 'user', content: '다음 장면으로.' }];
        const out4 = await host.runBeforeRequest(msgs4, 'model');
        const stat4 = String(out4.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        const live4 = String(out4.find(m => String(m.content || '').startsWith('[LIBRA Live Context'))?.content || '');
        assert.ok(stat4.includes('[EP7 · 2026-11-08 12:24 ~ 2026-11-08 18:00]'), `Turn 4 Static Context refreshes after idle TTL expiry:\n${stat4}`);
        assert.ok(!live4.includes('[Archive Updates]'), `Turn 4 Live Context has no redundant [Archive Updates]:\n${live4}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('106. Parenthetical cast/E-key qualifier hygiene & legacy auto-heal across Core, Entity Core, Story Author & World Core', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;

        // Discover the exact hashed chatKey for host's active chat, then unload & pre-seed legacy storage before booting Core
        const L0 = await bootCore(host);
        const scope0 = await L0.Memory.resolveScope(false);
        const preChatKey = scope0.chatKey;
        const preScopeId = scope0.rawScopeId;
        host.unload(CORE_NAME);

        host.storageMap.set(`libra:mem:v1:c:${preChatKey}:manifest`, JSON.stringify({
            version: 1,
            chatKey: preChatKey,
            chunkIds: [0],
            recordToChunk: { 't-leg-70': 0 },
            activeChain: ['t-leg-70'],
            inheritedIds: [],
            lastSceneHead: {
                id: 't-leg-70',
                turnIdx: 70,
                s: '화장실 안 대치',
                loc: '공덕역 반대편 카페 화장실',
                time: '2026-11-08 20:10',
                cast: ['푸딩', '유혜연', '세령(문 밖)', '카페 안내 직원(문 밖)']
            },
            nextEpisodeSeq: 1,
            branchProbe: 'done'
        }));
        host.storageMap.set(`libra:mem:v1:c:${preChatKey}:chunk:0`, JSON.stringify({
            chunkId: 0,
            records: [{
                id: 't-leg-70',
                origin: 'live',
                turnIdx: 70,
                cleanU: '화장실 문을 잠갔다.',
                cleanA: '유혜연이 소리 지르면 문이 열려 세령이 보게 될 거라 경고했고, 문 밖에서 안내 직원이 노크했다.',
                packet: {
                    source: 'llm',
                    s: '화장실 안 대치',
                    loc: '공덕역 반대편 카페 화장실',
                    time: '2026-11-08 20:10',
                    cal: '',
                    cast: ['푸딩', '유혜연', '세령(문 밖)', '카페 안내 직원(문 밖)'],
                    axes: {
                        E: [
                            { key: '세령(문 밖).위치', text: '문 밖에 있으며 유혜연이 그 존재를 언급함' },
                            { key: '유혜연.태도', text: '소리치면 오 분 안에 문이 열릴 것이라 경고함' }
                        ],
                        W: [],
                        N: [],
                        P: []
                    },
                    resolved: []
                }
            }]
        }));

        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(STORY);
        host.install(WORLD);
        await waitFor(() => ['libra.entity.core', 'libra.story.author', 'libra.world.core'].every(id => linkedIds(host).includes(id)), 6000, '3 cores linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;

        // 1) Core parser strips qualifiers, drops off-scene/unnamed cast, preserves companion notes & relation dimensions
        const p1 = L.DbMemoryEngine.parseFlatPacket([
            'S: 화장실 대치',
            'LOC: 공덕역 반대편 카페 화장실 | TIME: 2026-11-08 20:10 | CAST: 푸딩, 유혜연, 세령(문 밖), 카페 안내 직원(문 밖)',
            'E: 세령(문 밖).위치 | 문 밖에 있으며 유혜연이 그 존재를 언급함',
            'E: 세령(문 밖) -> 푸딩 (hostility) | 경계'
        ].join('\n'), { source: 'llm', allowBare: true });
        assert.deepStrictEqual(plain(p1.cast), ['푸딩', '유혜연'], `parseFlatPacket drops off-scene qualified cast: ${JSON.stringify(p1.cast)}`);
        assert.strictEqual(p1.axes.E[0].key, '세령.위치', `E key qualifier stripped: ${p1.axes.E[0].key}`);
        assert.strictEqual(p1.axes.E[1].key, '세령 -> 푸딩 (hostility)', `relation dimension preserved while subject qualifier stripped: ${p1.axes.E[1].key}`);

        const p2 = L.DbMemoryEngine.parseFlatPacket([
            'S: 다중 수식어 테스트',
            'LOC: 카페 | CAST: 유혜연(세령의 언니), 푸딩 (통화 상대: 유혜연), 9층 여성(단역), 민수(카톡)'
        ].join('\n'), { source: 'llm', allowBare: true });
        assert.deepStrictEqual(plain(p2.cast), ['유혜연', '푸딩'], `companion channel note keeps 푸딩 while off-scene/단역 dropped: ${JSON.stringify(p2.cast)}`);

        // 2) Core legacy store auto-healed on load: getViewerData, getEvidenceBundle, buildRecallContext
        const viewer106 = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        const legRecView = viewer106.records.find(r => r.id === 't-leg-70');
        assert.ok(legRecView, 'legacy record t-leg-70 loaded');
        assert.deepStrictEqual(legRecView.packet.cast, ['푸딩', '유혜연'], `viewer record cast healed: ${JSON.stringify(legRecView.packet.cast)}`);
        assert.strictEqual(legRecView.packet.axes.E[0].key, '세령.위치');

        const evBundle = plain(await L.DbMemoryEngine.getEvidenceBundle({ scopeId: preScopeId }));
        const legEv = evBundle.directEntries.find(e => e.id === 't-leg-70');
        assert.deepStrictEqual(legEv.entityNames, ['푸딩', '유혜연'], `evidence entityNames healed: ${JSON.stringify(legEv.entityNames)}`);
        assert.deepStrictEqual(legEv.participants, ['푸딩', '유혜연'], `evidence participants healed: ${JSON.stringify(legEv.participants)}`);

        const loadedStore = await L.DbMemoryEngine.loadChatStore(preChatKey, preScopeId);
        const recall106 = await L.DbMemoryEngine.buildRecallContext(loadedStore, [{ role: 'user', content: '문 밖을 살핀다.' }], { excludeRecentTurns: 0 });
        const dyn106 = recall106.dynamicBlock;
        assert.ok(!dyn106.includes('세령(문 밖)') && !dyn106.includes('카페 안내 직원(문 밖)'), `buildRecallContext has zero qualified cast leaks:\n${dyn106}`);
        assert.ok(dyn106.includes('[ACTIVE CAST]\n푸딩, 유혜연'), `[ACTIVE CAST] healed cleanly:\n${dyn106}`);
        assert.ok(dyn106.includes('- 세령: 위치=문 밖에 있으며') && !dyn106.includes('- 세령: 위치=공덕역 반대편 카페 화장실'), `off-scene 세령 keeps 위치=문 밖 and is NOT stamped with bathroom location:\n${dyn106}`);

        // 3) Entity Core direct ingestion with raw qualified cast/E does not split 세령 or create off-scene stubs
        const S_EC106 = 'ec-106-direct';
        await ecApi.setPersona(S_EC106, '푸딩');
        await ecApi.analyzeTurnNow({
            scopeId: S_EC106,
            turn: {
                id: 'ec106-t69', turnIdx: 69,
                cleanU: '세령에게 식사 하자고 말을 꺼냈다.',
                cleanA: '세령은 공덕역 반대편 카페 자리에 앉아 조용히 고개를 끄덕였다.',
                packet: { s: '카페 자리', loc: '공덕역 반대편 카페', cast: ['세령', '푸딩'], axes: { E: [{ key: '세령.기분', text: '긴장함' }] } }
            }
        });
        await ecApi.analyzeTurnNow({
            scopeId: S_EC106,
            turn: {
                id: 'ec106-t70', turnIdx: 70,
                cleanU: '화장실 문을 잠그고 소리 지르지 말라고 위협했다.',
                cleanA: '유혜연이 소리 지르면 문 밖에서 세령이 보게 될 거라 경고했고, 카페 안내 직원이 노크했다.',
                packet: {
                    s: '화장실 대치',
                    loc: '공덕역 반대편 카페 화장실',
                    cast: ['푸딩', '유혜연', '세령(문 밖)', '카페 안내 직원(문 밖)'],
                    axes: {
                        E: [
                            { key: '세령(문 밖).위치', text: '문 밖에 있음' },
                            { key: '유혜연.태도', text: '경계함' }
                        ]
                    }
                }
            }
        });
        const ecDirectSt = plain(await ecApi.getState(S_EC106));
        assert.ok(ecDirectSt.entities['세령'] && !ecDirectSt.entities['세령(문 밖)'] && !ecDirectSt.entities['세령문 밖'], `세령 not split: ${Object.keys(ecDirectSt.entities).join(',')}`);
        assert.ok(!ecDirectSt.entities['카페 안내 직원(문 밖)'] && !ecDirectSt.entities['카페 안내 직원'], `off-scene extra not created: ${Object.keys(ecDirectSt.entities).join(',')}`);
        assert.strictEqual(ecDirectSt.entities['세령'].location, '문 밖에 있음', 'off-scene 세령 reflects E-axis 위치 without bathroom scene location overwrite');
        assert.strictEqual(ecDirectSt.entities['세령'].mentions, 1, 'off-scene 세령(문 밖) does not increment mentions on turn 70');
        assert.strictEqual(ecDirectSt.entities['세령'].attributes['위치']?.value, '문 밖에 있음', '세령.위치 attribute stored under 세령');
        assert.strictEqual(ecDirectSt.reader?.gauges?.relsim?.pairs?.['@persona::세령']?.lastUpdatedTurn, 69, 'off-scene 세령 RelSim not updated on turn 70');

        // 4) Entity Core legacy state auto-heal via Phase 0 on load
        const S_HEAL = 'ec-106-heal';
        const legacyEcState = {
            version: 2,
            scopeId: S_HEAL,
            updatedAt: Date.now(),
            entities: {
                '세령': { key: '세령', name: '세령', aliases: ['세령(문 밖)'], firstSeen: 1, lastSeen: 69, mentions: 67, location: '공덕역 반대편 카페', mood: '불안', attributes: {}, goals: [], branches: {}, body: [], voice: { samples: [], formal: 0, casual: 0, chars: 0, count: 0, addressing: {} }, wardrobe: { removed: [], worn: [], lastTurnIdx: 69 }, history: [{ turnIdx: 69, location: '공덕역 반대편 카페' }] },
                '세령문 밖': { key: '세령문 밖', name: '세령(문 밖)', aliases: [], firstSeen: 70, lastSeen: 70, mentions: 1, location: '공덕역 반대편 카페 화장실', mood: '', attributes: { '위치': { value: '문 밖에 있음', turnIdx: 70 } }, goals: [], branches: {}, body: [], voice: { samples: [], formal: 0, casual: 0, chars: 0, count: 0, addressing: {} }, wardrobe: { removed: [], worn: [], lastTurnIdx: 70 }, history: [{ turnIdx: 70, location: '공덕역 반대편 카페 화장실' }] },
                '카페 안내 직원문 밖': { key: '카페 안내 직원문 밖', name: '카페 안내 직원(문 밖)', aliases: [], firstSeen: 70, lastSeen: 70, mentions: 1, location: '공덕역 반대편 카페 화장실', mood: '', attributes: {}, goals: [], branches: {}, body: [], voice: { samples: [], formal: 0, casual: 0, chars: 0, count: 0, addressing: {} }, wardrobe: { removed: [], worn: [], lastTurnIdx: 70 }, history: [] },
                '유혜연카톡': { key: '유혜연카톡', name: '유혜연(카톡)', aliases: [], firstSeen: 5, lastSeen: 5, mentions: 1, location: '1302호', mood: '', attributes: { '발언': { value: '저녁에 보자고 함', turnIdx: 5 } }, goals: [], branches: {}, body: [], voice: { samples: [], formal: 0, casual: 0, chars: 0, count: 0, addressing: {} }, wardrobe: { removed: [], worn: [], lastTurnIdx: 5 }, history: [] },
                '김민수친구': { key: '김민수친구', name: '김민수(친구)', aliases: [], firstSeen: 3, lastSeen: 3, mentions: 2, location: '공덕역', mood: '쾌활', attributes: {}, goals: [], branches: {}, body: [], voice: { samples: [], formal: 0, casual: 0, chars: 0, count: 0, addressing: {} }, wardrobe: { removed: [], worn: [], lastTurnIdx: 3 }, history: [] },
                '9층 여성단역': { key: '9층 여성단역', name: '9층 여성(단역)', aliases: [], firstSeen: 4, lastSeen: 4, mentions: 1, location: '복도', mood: '', attributes: {}, goals: [], branches: {}, body: [], voice: { samples: [], formal: 0, casual: 0, chars: 0, count: 0, addressing: {} }, wardrobe: { removed: [], worn: [], lastTurnIdx: 4 }, history: [] }
            },
            relations: {},
            copresence: {},
            meta: { lastTurnIdx: 70, turnIds: {}, lastCast: ['푸딩', '세령(문 밖)', '카페 안내 직원(문 밖)'], lastLoc: '공덕역 반대편 카페 화장실', personaName: '푸딩' }
        };
        host.storageMap.set(`libra:ext:v2:libra.entity.core:${S_HEAL}:state`, JSON.stringify(legacyEcState));
        const healedSt = plain(await ecApi.getState(S_HEAL));
        assert.ok(healedSt.entities['세령'] && !healedSt.entities['세령문 밖'], `세령(문 밖) merged into 세령: ${Object.keys(healedSt.entities).join(',')}`);
        assert.strictEqual(healedSt.entities['세령'].location, '공덕역 반대편 카페', '세령 location NOT overwritten by off-scene T70');
        assert.strictEqual(healedSt.entities['세령'].mentions, 67, '세령 mentions NOT inflated by off-scene duplicate');
        assert.ok(!healedSt.entities['세령'].aliases.includes('세령(문 밖)'), `세령 aliases stripped of qualified duplicate: ${JSON.stringify(healedSt.entities['세령'].aliases)}`);
        assert.strictEqual(healedSt.entities['세령'].attributes['위치']?.value, '문 밖에 있음', '세령.위치 preserved from merged duplicate');
        assert.ok(!healedSt.entities['카페 안내 직원문 밖'] && !healedSt.entities['카페 안내 직원'], 'pure off-scene stub 카페 안내 직원(문 밖) pruned');
        assert.ok(!healedSt.entities['9층 여성단역'] && !healedSt.entities['9층 여성'], 'unnamed extra 9층 여성(단역) pruned');
        assert.ok(healedSt.entities['유혜연'] && !healedSt.entities['유혜연카톡'], '유혜연(카톡) with attribute re-keyed to 유혜연');
        assert.strictEqual(healedSt.entities['유혜연'].attributes['발언']?.value, '저녁에 보자고 함');
        assert.strictEqual(healedSt.entities['유혜연'].location, '', 'off-scene 유혜연(카톡) stale location cleared');
        assert.ok(healedSt.entities['김민수'] && !healedSt.entities['김민수친구'], '김민수(친구) re-keyed to 김민수');
        assert.strictEqual(healedSt.entities['김민수'].location, '공덕역', 'non-off-scene qualifier keeps location');
        assert.deepStrictEqual(healedSt.meta.lastCast, ['푸딩'], `meta.lastCast healed: ${JSON.stringify(healedSt.meta.lastCast)}`);

        // 5) Story Author & World Core cast hygiene
        await saApi.rebuild(preScopeId);
        await saApi.replan(preScopeId);
        await saApi.whenIdle();
        const saSt106 = plain(await saApi.getState(preScopeId));
        assert.ok(!JSON.stringify(saSt106).includes('세령(문 밖)') && !JSON.stringify(saSt106).includes('카페 안내 직원(문 밖)'), 'Story Author state/plan has no qualified cast leak');

        const S_SW106 = 'sw-106';
        await wcApi.analyzeTurnNow({
            scopeId: S_SW106,
            turn: {
                id: 'wc106-t70', turnIdx: 70,
                packet: { s: '화장실 대치', loc: '공덕역 반대편 카페 화장실', cast: ['푸딩', '유혜연', '세령(문 밖)', '카페 안내 직원(문 밖)'], axes: { W: [{ key: '카페 화장실.상태', text: '문이 잠김' }] } }
            }
        });
        const wcSt106 = plain(await wcApi.getState(S_SW106));
        assert.ok(!JSON.stringify(wcSt106).includes('세령(문 밖)') && !JSON.stringify(wcSt106).includes('카페 안내 직원(문 밖)'), 'World Core state has no qualified cast leak');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('107. KV-cache prefix stability: strictly static Entity Core Archive (auto-voice in Live), anonymous NPC rejection & scoped updateSettings lock reset', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(THEME);
        await waitFor(() => ['libra.entity.core', 'libra.theme.studio'].every(id => linkedIds(host).includes(id)), 6000, 'ec+theme linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'ec-107-static';
        await ecApi.setPersona(S, '푸딩');

        // 1) [Entity Core Archive] remains byte-identical across dialogue & unprofiled NPC turns
        await ecApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't107-1', turnIdx: 1,
                cleanU: '세령과 유혜연을 바라본다.',
                cleanA: '세령은 조용히 숨을 골랐고, 유혜연이 차갑게 말했다. "갔네."',
                packet: { s: '카페 대면', loc: '공덕역 반대편 카페', cast: ['세령', '유혜연', '푸딩'], axes: { E: [{ key: '세령.기분', text: '불안함' }] } }
            }
        });
        await ecApi.editEntity(S, '세령', { coreMind: '푸딩에게서 자신과 언니를 지킨다' });
        const pv1 = plain(await ecApi.previewPrompt(S, '세령'));
        assert.ok(pv1.archive.includes('Name: 세령') && pv1.archive.includes('Core Mind: 푸딩에게서 자신과 언니를 지킨다'), `세령 profiled in Archive:\n${pv1.archive}`);

        // Turn 2: 유혜연 speaks a new quote ("읍-!"), branch keywords appear, a 1-turn unprofiled NPC appears, and anonymous placeholder is in cast
        await ecApi.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 't107-2', turnIdx: 2,
                cleanU: '화장실 문을 닫았다.',
                cleanA: '유혜연이 입을 틀어막히며 "읍-!" 하고 신음했다. 세령은 두려움과 분노로 문 밖에서 떨었고, 카페 매니저가 "괜찮으세요?" 하고 물었다.',
                packet: {
                    s: '화장실 안',
                    loc: '공덕역 반대편 카페 화장실',
                    cast: ['푸딩', '유혜연', '카페 매니저', '문 밖 정체불명의 인물'],
                    axes: { E: [{ key: '카페 매니저.태도', text: '의아해함' }] }
                }
            }
        });
        const pv2 = plain(await ecApi.previewPrompt(S, '유혜연'));
        assert.strictEqual(pv2.archive, pv1.archive, `[Entity Core Archive] must remain 100% byte-identical across dialogue & unprofiled turns:\nBEFORE:\n${pv1.archive}\nAFTER:\n${pv2.archive}`);
        assert.ok(!pv2.archive.includes('읍-!') && !pv2.archive.includes('갔네.') && !pv2.archive.includes('카페 매니저') && !pv2.archive.includes('문 밖 정체불명의 인물'), `no volatile voice/unprofiled/anonymous lines in Archive:\n${pv2.archive}`);
        assert.ok(pv2.live.includes('Voice Signature:'), `auto-scraped Voice Signature moved to [Entity Core Live]:\n${pv2.live}`);

        // 2) Anonymous placeholder rejection in Core parser & Entity Core legacy state pruning
        const pktAnon = L.DbMemoryEngine.parseFlatPacket('S: 문 밖 소리\nLOC: 화장실 | CAST: 푸딩, 문 밖 정체불명의 인물, 의문의 남성, 알 수 없는 목소리', { source: 'llm', allowBare: true });
        assert.deepStrictEqual(plain(pktAnon.cast), ['푸딩'], `anonymous placeholders dropped from CAST: ${JSON.stringify(pktAnon.cast)}`);

        const S_ANON = 'ec-107-anon-heal';
        host.storageMap.set(`libra:ext:v2:libra.entity.core:${S_ANON}:state`, JSON.stringify({
            version: 2,
            scopeId: S_ANON,
            updatedAt: Date.now(),
            entities: {
                '세령': { key: '세령', name: '세령', aliases: [], firstSeen: 1, lastSeen: 7, mentions: 10, location: '카페', mood: '', attributes: {}, goals: [], branches: {}, body: [], voice: { samples: [], formal: 0, casual: 0, chars: 0, count: 0, addressing: {} }, wardrobe: { removed: [], worn: [], lastTurnIdx: 7 }, history: [] },
                '문 밖 정체불명의 인물': { key: '문 밖 정체불명의 인물', name: '문 밖 정체불명의 인물', aliases: [], firstSeen: 7, lastSeen: 7, mentions: 1, location: '카페 화장실', mood: '', attributes: {}, goals: [], branches: {}, body: [], voice: { samples: [{ text: '그 말, 지금 이 방에서...', turnIdx: 7 }], formal: 1, casual: 0, chars: 14, count: 1, addressing: {} }, wardrobe: { removed: [], worn: [], lastTurnIdx: 7 }, history: [] }
            },
            relations: {},
            copresence: {},
            meta: { lastTurnIdx: 7, turnIds: {}, lastCast: ['푸딩', '문 밖 정체불명의 인물'], lastLoc: '카페 화장실', personaName: '푸딩' }
        }));
        const anonHealed = plain(await ecApi.getState(S_ANON));
        assert.ok(anonHealed.entities['세령'] && !anonHealed.entities['문 밖 정체불명의 인물'], `anonymous NPC pruned on load: ${Object.keys(anonHealed.entities).join(',')}`);
        assert.deepStrictEqual(anonHealed.meta.lastCast, ['푸딩']);

        // 3) Scoped updateSettings Static Prefix Lock invalidation: non-archive Theme Studio keeps lock, archive Entity Core invalidates lock
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await ecApi.analyzeTurnNow({
            scopeId: 'chat-main-01',
            turn: { id: 't107-cm-1', turnIdx: 1, cleanU: '에리스에게 인사한다.', cleanA: '에리스가 고개를 끄덕였다.', packet: { s: '만남', loc: '광장', cast: ['에리스'], axes: {} } }
        });
        await ecApi.editEntity('chat-main-01', '에리스', { coreMind: '고정 잠금 초기 문구' });
        const lockMsgs1 = [
            { role: 'system', content: 'SYS' },
            { role: 'user', content: '첫 대화' },
            { role: 'assistant', content: '안녕하세요.' },
            { role: 'user', content: '에리스와 이야기한다.' }
        ];
        const outLockA = await host.runBeforeRequest(lockMsgs1, 'model');
        const statLockA = String(outLockA.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        assert.ok(statLockA.includes('고정 잠금 초기 문구'), 'initial Static Prefix locked');

        await ecApi.editEntity('chat-main-01', '에리스', { coreMind: '갱신된 테스트 문구' });
        // Non-archive extension setting update must NOT wipe Static Prefix Lock
        await kernelOf(host).updateSettings('libra.theme.studio', { zenMode: true });
        const lockMsgs2 = [...lockMsgs1, { role: 'assistant', content: '네.' }, { role: 'user', content: '계속.' }];
        const outLockB = await host.runBeforeRequest(lockMsgs2, 'model');
        const statLockB = String(outLockB.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        assert.strictEqual(statLockB, statLockA, 'non-archive Theme Studio updateSettings preserves Static Prefix Lock');

        // Archive-capable extension setting update DOES invalidate Static Prefix Lock
        await kernelOf(host).updateSettings('libra.entity.core', { maxPromptEntities: 5 });
        const outLockC = await host.runBeforeRequest(lockMsgs2, 'model');
        const statLockC = String(outLockC.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '');
        assert.ok(statLockC.includes('갱신된 테스트 문구'), 'archive-capable Entity Core updateSettings refreshes Static Prefix Lock');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('108. Continuity spatial/pose lag hygiene: E semicolon-blob split, non-latest <sr-status> lift guard & turnLag>=1 stale pose/ActiveBodySignal suppression', async () => {
        const host = configuredHost();
        host.dbState.personas = [{ id: 'p-pudding', name: '푸딩', personaPrompt: '남성' }];
        host.dbState.selectedPersona = 0;
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;

        // 1) Semicolon E: blob split in parseFlatPacket & Continuity State isolation
        const blobPkt = L.DbMemoryEngine.parseFlatPacket([
            'S: 화장실 대치',
            'LOC: 공덕역 반대편 카페 화장실 | TIME: 2026-11-08 20:40 | CAST: 푸딩, 유혜연',
            'E: 푸딩.행동 | 유혜연의 손을 놓고 코트 한쪽 어깨를 벗긴 뒤 니트를 위로 올려 가슴을 드러냄; 유혜연.신체 | 코트와 니트가 얼굴 반을 가린 채 검은 레이스 브래지어가 드러남; 세령.행동 | 문밖에서 반 뼘 다가와 "언니", "문 열어요"라고 말함'
        ].join('\n'), { source: 'llm', allowBare: true });
        assert.strictEqual(blobPkt.axes.E.length, 3, `semicolon E blob split into 3 items: ${JSON.stringify(blobPkt.axes.E)}`);
        assert.strictEqual(blobPkt.axes.E[0].key, '푸딩.행동');
        assert.strictEqual(blobPkt.axes.E[1].key, '유혜연.신체');
        assert.strictEqual(blobPkt.axes.E[2].key, '세령.행동');

        const store108 = await L.DbMemoryEngine.loadChatStore('core-108', 'core-108');
        const r75 = {
            id: 't75', turnIdx: 75, origin: 'live',
            cleanU: '코트 한쪽을 벗겼다.',
            cleanA: '유혜연의 허리가 뚜껑에서 들렸고, 문 밖에서 세령이 "언니"라고 불렀다.',
            packet: {
                source: 'llm',
                s: '푸딩이 유혜연의 옷을 걷어 올렸다.',
                loc: '공덕역 반대편 카페 화장실',
                time: '2026-11-08 20:38',
                cal: '',
                cast: ['푸딩', '유혜연'],
                axes: {
                    E: [
                        ...blobPkt.axes.E,
                        { key: '유혜연.위치', text: '공덕역 반대편 카페 화장실' },
                        { key: '유혜연.태도', text: '세령을 보호하려 함' },
                        { key: '유혜연.신체', text: '허리가 뚜껑에서 들렸다 떨어지고 등이 물탱크에 부딪힘' },
                        { key: '유혜연.행동', text: '푸딩의 팔뚝을 붙들었다가 놓음' }
                    ],
                    W: [], N: [], P: []
                },
                resolved: []
            }
        };
        const r76 = {
            id: 't76', turnIdx: 76, origin: 'live',
            cleanU: '"아 왔어요?" 변기 위에 앉아 세령에게 인사했다.',
            cleanA: '',
            packet: L.DbMemoryEngine.emptyPacket('none')
        };
        store108.recordsById = new Map([[r75.id, r75], [r76.id, r76]]);
        store108.manifest.activeChain = ['t75', 't76'];
        store108.manifest.lastSceneHead = {
            id: 't75', turnIdx: 75,
            s: r75.packet.s,
            loc: r75.packet.loc,
            time: r75.packet.time,
            cast: ['푸딩', '유혜연']
        };
        L.DbMemoryEngine.reduceContinuityState(store108, { scopeId: 'core-108', force: true });

        // Continuity State keeps 푸딩 free of 유혜연.신체 / 세령.행동 blobs
        const puddingCont = store108.continuityState.characters.find(c => c.name === '푸딩');
        assert.ok(puddingCont && !String(puddingCont.state['행동'] || '').includes('유혜연.신체'), `푸딩 state clean of semicolon blob: ${JSON.stringify(puddingCont?.state)}`);

        // 2) Stale <sr-status> from older assistant turn is NOT lifted as [Last Scene Status], but clock is still extracted
        const olderStatusMsgs = [
            { role: 'system', content: 'SYS' },
            { role: 'user', content: '질문 1' },
            { role: 'assistant', content: '문을 잠갔다.\n<sr-status time="2026-11-08 20:40" user_place="카페 화장실" user_doing="혜연을 붙잡고 있음" sr_place="화장실 문 앞"/>' },
            { role: 'user', content: '그만하죠.' },
            { role: 'assistant', content: '유혜연이 문을 열고 문 옆으로 비켜서고 세령이 들어왔다.' },
            { role: 'user', content: '"아 왔어요?" 변기 위에 앉아 세령에게 인사했다.' }
        ];
        const sanOlder = L.DbMemoryEngine.sanitizeOutgoingMessages(olderStatusMsgs, { stripArtifacts: true });
        assert.ok(sanOlder.strippedCount >= 1, 'older <sr-status> stripped from history');
        assert.strictEqual(sanOlder.liftedStatusNote, '', 'older <sr-status> must NOT be lifted as [Last Scene Status]');
        assert.strictEqual(L.DbMemoryEngine.extractStatusClockTime(sanOlder.liftedStatusClockRaw || sanOlder.liftedStatusNote), '2026-11-08 20:40', 'clock still extracted from older <sr-status>');

        const latestStatusMsgs = [
            { role: 'system', content: 'SYS' },
            { role: 'user', content: '그만하죠.' },
            { role: 'assistant', content: '문이 열렸다.\n<sr-status time="2026-11-08 20:42" user_doing="변기 위에 앉아 있음" sr_place="화장실 문 안"/>' },
            { role: 'user', content: '인사했다.' }
        ];
        const sanLatest = L.DbMemoryEngine.sanitizeOutgoingMessages(latestStatusMsgs, { stripArtifacts: true });
        assert.ok(sanLatest.liftedStatusNote.startsWith('[Last Scene Status]') && sanLatest.liftedStatusNote.includes('20:42'), 'latest assistant <sr-status> IS lifted as [Last Scene Status]');

        // 3) turnLag >= 1 suppresses stale action/body poses in [CURRENT CONTINUITY STATE] and stale summary in [ACTIVE SCENE]
        const recall108 = await L.DbMemoryEngine.buildRecallContext(store108, [{ role: 'user', content: '세령에게 인사했다.' }], { excludeRecentTurns: 0 });
        const dyn108 = recall108.dynamicBlock;
        const contBlock108 = (dyn108.split('[CURRENT CONTINUITY STATE')[1] || '').split('\n[')[0];
        const activeScene108 = (dyn108.split('[ACTIVE SCENE]')[1] || '').split('\n\n')[0];
        assert.ok(contBlock108.includes('turnLag=1') && contBlock108.includes('Lagging 1t behind visible chat'), `lag notice present:\n${contBlock108}`);
        assert.ok(!contBlock108.includes('허리가 뚜껑에서 들렸다') && !contBlock108.includes('팔뚝을 붙들었다'), `stale T75 body/action suppressed on lag:\n${contBlock108}`);
        assert.ok(contBlock108.includes('위치=공덕역 반대편 카페 화장실') && contBlock108.includes('태도=세령을 보호하려 함'), `durable location/attitude kept:\n${contBlock108}`);
        assert.ok(activeScene108.includes('lagging 1t') && !activeScene108.includes('옷을 걷어 올렸다'), `[ACTIVE SCENE] suppresses stale T75 summary prose on lag:\n${activeScene108}`);

        // 4) Entity Core suppresses Active Body Signal when turnLag >= 1, keeps it at turnLag = 0
        const S_EC108 = 'ec-108-lag';
        await ecApi.analyzeTurnNow({
            scopeId: S_EC108,
            turn: {
                id: 'ec108-75', turnIdx: 75,
                cleanU: '손가락을 뺐다.',
                cleanA: '유혜연은 허벅지 힘이 조금 풀리고 몸이 반 뼘 앞으로 기울되 손가락이 들어간 자리는 피하는 각도로 앉아 있었다.',
                packet: { s: '화장실', loc: '카페 화장실', cast: ['유혜연'], axes: { E: [{ key: '유혜연.신체', text: '허벅지 힘이 풀리고 손가락이 들어간 자리는 피하는 각도' }] } }
            }
        });
        const contribLag1 = plain(await kernelOf(host).collectPromptContributions({
            scopeId: S_EC108,
            turn: 76,
            userText: '세령에게 인사했다.',
            continuityState: { turnLag: 1 }
        }));
        const ecLiveLag1 = contribLag1.find(x => x.label === 'entityCoreLive')?.text || '';
        assert.ok(!ecLiveLag1.includes('Active Body Signal:') && !ecLiveLag1.includes('손가락이 들어간 자리'), `turnLag=1 suppresses stale Active Body Signal:\n${ecLiveLag1}`);

        const contribLag0 = plain(await kernelOf(host).collectPromptContributions({
            scopeId: S_EC108,
            turn: 75,
            userText: '세령에게 인사했다.',
            continuityState: { turnLag: 0 }
        }));
        const ecLiveLag0 = contribLag0.find(x => x.label === 'entityCoreLive')?.text || '';
        assert.ok(ecLiveLag0.includes('Active Body Signal:'), `turnLag=0 still emits Active Body Signal:\n${ecLiveLag0}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('109. World Core transient Law prevention, Story Author/Director false door-lock guard & relocated body-pose expiry', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(WORLD);
        host.install(STORY);
        await waitFor(() => linkedIds(host).includes('libra.world.core') && linkedIds(host).includes('libra.story.author'), 6000, 'world & story author linked');

        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;

        // 1) World Core: transient door event & 10-min time limit do NOT become Law:, and auto-heal from saved state
        const S_WC = 'wc-109-transient';
        await wcApi.analyzeTurnNow({
            scopeId: S_WC,
            turn: {
                id: 'wc109-70', turnIdx: 70,
                packet: { loc: '공덕역 반대편 카페 > 카페 화장실', cast: ['푸딩', '유혜연'], axes: { W: [{ key: '카페 화장실', text: '화장실 문이 잠겼고 안내 직원이 문을 두드림' }] } }
            }
        });
        await wcApi.analyzeTurnNow({
            scopeId: S_WC,
            turn: {
                id: 'wc109-79', turnIdx: 79,
                packet: { loc: '공덕역 반대편 카페 > 카페 화장실', cast: ['푸딩', '유세령'], axes: { W: [{ key: '카페 화장실', text: '복도에 안내 직원이 카운터 옆에서 대기 중이며, 화장실 문은 유혜연이 나간 뒤 닫힘; 세령에게 10분 시간 제한이 생김.' }] } }
            }
        });
        let wcSt = plain(await wcApi.getState(S_WC));
        assert.ok(!wcSt.rules.some(r => r.kind === 'rule'), `transient door/timer must classify as condition, not rule: ${JSON.stringify(wcSt.rules)}`);
        assert.ok(wcSt.rules.some(r => r.kind === 'condition' && r.turnIdx === 79 && r.text.includes('10분 시간 제한')), `T79 condition kept: ${JSON.stringify(wcSt.rules)}`);
        assert.ok(!wcSt.rules.some(r => r.turnIdx === 70), `T70 locked condition replaced by T79 access condition: ${JSON.stringify(wcSt.rules)}`);

        // Repeat 3x must NOT settle transient door/timer condition into rule; genuine rule DOES stay rule
        for (const t of [80, 81, 82]) {
            await wcApi.analyzeTurnNow({
                scopeId: S_WC,
                turn: {
                    id: `wc109-${t}`, turnIdx: t,
                    packet: {
                        loc: '공덕역 반대편 카페 > 카페 화장실', cast: ['푸딩', '유세령'],
                        axes: { W: [
                            { key: '카페 화장실', text: '화장실 문은 유혜연이 나간 뒤 닫힘; 세령에게 10분 시간 제한이 생김.' },
                            ...(t === 80 ? [{ key: '종탑 광장', text: '야간 출입이 제한된다' }] : [])
                        ] }
                    }
                }
            });
        }
        wcSt = plain(await wcApi.getState(S_WC));
        assert.ok(wcSt.rules.some(r => r.kind === 'rule' && r.text.includes('야간 출입이 제한된다')), 'genuine law stays rule');
        assert.ok(!wcSt.rules.some(r => r.kind === 'rule' && r.text.includes('10분 시간 제한')), 'repeated 10-min limit does not settle to rule');

        // Self-heal legacy saved state with kind:'rule' + polluted codex.laws
        const wcStorageKey = [...host.storageMap.keys()].find(k => k.includes('libra.world.core') && k.includes(S_WC) && /:state$/.test(k));
        assert.ok(wcStorageKey, 'world core state key exists');
        const rawWc = host.storageMap.get(wcStorageKey);
        const objWc = typeof rawWc === 'string' ? JSON.parse(rawWc) : plain(rawWc);
        objWc.rules.push({
            key: '카페 화장실|복도에 안내 직원이 카운터 옆에서 대기 중이며, 화장실 문은 유혜연이 나간 뒤 닫힘; 세령에게 10분 시간 제한이 생김.',
            subject: '카페 화장실',
            text: '복도에 안내 직원이 카운터 옆에서 대기 중이며, 화장실 문은 유혜연이 나간 뒤 닫힘; 세령에게 10분 시간 제한이 생김.',
            kind: 'rule', turnIdx: 79, firstSeen: 79, hits: 1
        });
        objWc.codex = { summary: '카페 장면', laws: ['카페 화장실: 복도에 안내 직원이 카운터 옆에서 대기 중이며, 화장실 문은 유혜연이 나간 뒤 닫힘; 세령에게 10분 시간 제한이 생김.', '종탑 광장은 야간 출입이 제한된다'], institutions: [], factions: [], regions: [], tone: '', forecast: '', warnings: [], turnIdx: 79, at: Date.now(), source: 'ai' };
        host.storageMap.set(wcStorageKey, typeof rawWc === 'string' ? JSON.stringify(objWc) : objWc);
        await kernelOf(host).broadcastLifecycle('chat-branched', { scopeId: S_WC });
        const wcPrompt109 = await wcApi.previewPrompt(S_WC);
        assert.ok(!wcPrompt109.archive.includes('유혜연이 나간 뒤 닫힘') && !wcPrompt109.archive.includes('10분 시간 제한'), `codex archive clean of transient door/timer Law:\n${wcPrompt109.archive}`);
        assert.ok(wcPrompt109.archive.includes('Law: 종탑 광장은 야간 출입이 제한된다'), `genuine Law preserved:\n${wcPrompt109.archive}`);

        // 2) Story Author & Director: T70 lock -> T76 open -> T79 exit-shut + past quote "잠겨 있었고" => false door-lock directives stripped; real lock kept
        const scope109 = await L.Memory.resolveScope(false);
        const chatKey109 = String(scope109?.rawScopeId || 'chat-main-01');
        const store109 = await L.DbMemoryEngine.loadChatStore(scope109.chatKey, chatKey109);
        const mkTurn = (turnIdx, u, a, wList = [], cast = ['푸딩', '유혜연'], extraE = []) => ({
            id: `sa109-t${turnIdx}`, turnIdx, origin: 'live',
            cleanU: u, cleanA: a,
            packet: {
                source: 'llm', s: a || u, loc: '공덕역 반대편 카페 화장실', time: `2026-11-08 20:${10 + turnIdx}`, cal: '', cast,
                axes: { W: wList, E: extraE, N: [], P: [] }, resolved: []
            }
        });
        const t70 = mkTurn(1, '화장실 문을 잠그고 혜연을 변기에 앉혔다.', '화장실 문이 잠겼고 안내 직원이 노크했다.', [{ key: '카페 화장실', text: '화장실 문이 잠겼고 안내 직원이 문을 두드림' }]);
        const t76 = mkTurn(2, '그만할게요.', '유혜연이 화장실 문을 열었다. 문틈에 세령의 신발이 걸려 반쯤 열렸다.', [{ key: '카페 화장실', text: '유혜연이 문을 열어 반쯤 열린 상태' }]);
        const t79 = mkTurn(3, '"집에서 하던 걸 하려고 했어요."', '유혜연이 나갔다. 문이 닫히며 복도의 소리가 끊겼다. 세령이 말했다. "화장실 문이 잠겨 있었고, 언니 눈이 붉었고..."', [{ key: '카페 화장실', text: '유혜연이 나간 뒤 문이 닫힘; 세령이 10분 시간 제한을 둠' }], ['푸딩', '유세령']);
        const writeStore109 = async (list) => {
            store109.recordsById = new Map(list.map(t => [t.id, t]));
            store109.manifest.chunkIds = [0];
            store109.manifest.recordToChunk = Object.fromEntries(list.map(t => [t.id, 0]));
            store109.manifest.activeChain = list.map(t => t.id);
            const lastT = list[list.length - 1];
            store109.manifest.lastSceneHead = { id: lastT.id, turnIdx: lastT.turnIdx, s: lastT.packet.s, loc: lastT.packet.loc, time: lastT.packet.time, cast: lastT.packet.cast };
            store109.dirtyChunks.add(0);
            store109.manifestDirty = true;
            L.DbMemoryEngine.reduceContinuityState(store109, { scopeId: chatKey109, force: true });
            store109.stateDirty = true;
            await L.DbMemoryEngine.saveChatStore(store109, 'test109');
        };
        await writeStore109([t70, t76, t79]);

        // Capture Author/Director prompts and inject hallucinated locked-door directives
        await kernelOf(host).updateSettings('libra.story.author', { planInterval: 1, useAI: true });
        let capturedAuthorUser = '';
        let capturedDirectorUser = '';
        const prevLlmReply = host.llmReply;
        host.llmReply = (sys, body) => {
            const userPrompt = String((body?.messages || []).filter(m => m?.role !== 'system').map(m => m?.content || '').join('\n'));
            if (userPrompt.includes('[STAGE: LIBRA Story Author]')) {
                capturedAuthorUser = userPrompt;
                return JSON.stringify({
                    currentArc: '제2막 · 화장실 심문', narrativeGoal: '세령이 질문한다', scenePhase: 'escalation',
                    activeTensions: ['10분 시한'], primaryTension: '진실 추궁', openQuestions: ['왜 그랬는가'],
                    payoffCandidates: ['상자 확인'], recommendedBeatType: 'confrontation',
                    nextBeats: ['세령이 상자에 손바닥을 얹는다'], beatReason: '대치', escalationDelta: 1,
                    guardrails: ['결론 확정 금지'], doNotResolveYet: ['자백'], relationStateSignals: [],
                    environmentPressures: ['형광등'], focusCharacters: ['유세령'], recentDecisions: [], userIntentAlignment: '응답 대기'
                });
            }
            if (userPrompt.includes('[STAGE: LIBRA Director]')) {
                capturedDirectorUser = userPrompt;
                return JSON.stringify({
                    sceneMandate: '세령이 질문으로 압박한다.',
                    executionMode: 'forceful',
                    beatTypeToExecute: 'confrontation',
                    requiredOutcomes: ['유세령이 상자를 짚는다'],
                    forbiddenMoves: ['유혜연 자백 확정 금지'],
                    emphasis: ['침묵'],
                    stagingInstructions: ['문은 잠긴 상태를 유지하고, 문밖 소음은 차단된다.', '형광등은 한 개만 켜져 있다.'],
                    dialogueInstructions: ['세령은 짧게 묻는다.'],
                    pacingInstructions: ['장면 마지막은 문이 열리지 않은 채 남겨 둔다.', '질문과 정적을 교차한다.'],
                    continuityLocks: ['화장실 문은 잠긴 상태이며, 잠금은 이 장면에서 해제되지 않는다.', '흰 상자는 닫힌 채로 유지된다.'],
                    authorPlanInputs: [], targetPacing: '긴장', pressureLevel: '높음',
                    focusCharacters: ['유세령'],
                    endingRequirement: "문밖에서 유혜연이 낮게 '세령아' 하고 부르지만 문이 열리지 않는 정적에서 끊는다. 자백은 확정하지 않는다."
                });
            }
            return prevLlmReply ? prevLlmReply(sys, body) : null;
        };
        await saApi.replan(chatKey109);
        const authorWorldSec = (capturedAuthorUser.split('World State:')[1] || '').split('\n\n')[0];
        const directorWorldSec = (capturedDirectorUser.split('World State:')[1] || '').split('\n\n')[0];
        assert.ok(authorWorldSec && !authorWorldSec.includes('화장실 문이 잠겼고') && !authorWorldSec.includes('문을 두드림'), `Author World State suppresses T70 locked line:\n${authorWorldSec}`);
        assert.ok(authorWorldSec.includes('[T3 current] 카페 화장실: 유혜연이 나간 뒤 문이 닫힘'), `Author World State labels current turn:\n${authorWorldSec}`);
        assert.ok(capturedDirectorUser.includes('Latest Response') && !directorWorldSec.includes('화장실 문이 잠겼고'), `Director gets Latest Response ending and no stale T70 lock:\n${capturedDirectorUser}`);

        const saStUnlocked = plain(await saApi.getState(chatKey109));
        assert.strictEqual(saStUnlocked.meta.doorLockActive, false, 'doorLockActive is false after T76 open & T79 exit-shut + past quote');
        assert.ok(!saStUnlocked.director.continuityLocks.some(x => x.includes('잠긴 상태')), `false locked-door ContinuityLock stripped: ${JSON.stringify(saStUnlocked.director.continuityLocks)}`);
        assert.ok(saStUnlocked.director.continuityLocks.some(x => x.includes('흰 상자는 닫힌 채로 유지된다')), 'valid non-door ContinuityLock preserved');
        assert.ok(!saStUnlocked.director.stagingInstructions.some(x => x.includes('잠긴 상태')), `false locked-door Staging stripped: ${JSON.stringify(saStUnlocked.director.stagingInstructions)}`);
        assert.ok(!saStUnlocked.director.pacingInstructions.some(x => x.includes('열리지 않은')), `false unopenable-door Pacing stripped: ${JSON.stringify(saStUnlocked.director.pacingInstructions)}`);
        assert.ok(!saStUnlocked.director.endingRequirement.includes('문이 열리지 않는') && saStUnlocked.director.endingRequirement.includes('자백은 확정하지 않는다'), `endingRequirement trimmed cleanly: ${saStUnlocked.director.endingRequirement}`);

        // Genuine active door lock (no subsequent open) IS preserved unless user asks to open/go outside
        await writeStore109([t70]);
        await saApi.replan(chatKey109);
        const saStLocked = plain(await saApi.getState(chatKey109));
        assert.strictEqual(saStLocked.meta.doorLockActive, true, 'genuine active lock sets doorLockActive=true');
        assert.ok(saStLocked.director.continuityLocks.some(x => x.includes('잠긴 상태')), 'genuine active lock preserved in ContinuityLocks');
        const dirContribHold = plain(await kernelOf(host).collectPromptContributions({ scopeId: chatKey109, turn: 1, userText: '가만히 서 있었다.' }))
            .find(x => x.label === 'storyDirector')?.text || '';
        assert.ok(dirContribHold.includes('잠긴 상태'), `genuine active lock injected when user stays inside:\n${dirContribHold}`);
        const dirContribExit = plain(await kernelOf(host).collectPromptContributions({ scopeId: chatKey109, turn: 1, userText: '"밖에서 하면 안 될까요?"' }))
            .find(x => x.label === 'storyDirector')?.text || '';
        assert.ok(!dirContribExit.includes('잠긴 상태'), `user exit/outside request overrides doorLock in prompt:\n${dirContribExit}`);
        host.llmReply = prevLlmReply;

        // 3) Core Continuity State: relocated character drops older-turn body/pose while keeping current location & action
        const storeReloc = await L.DbMemoryEngine.loadChatStore('core-109-reloc', 'core-109-reloc');
        const r76 = {
            id: 'rel76', turnIdx: 76, origin: 'live',
            cleanU: '손가락을 뺐다.',
            cleanA: '유혜연이 변기 뚜껑 위에 앉아 있었다.',
            packet: {
                source: 'llm', s: '화장실', loc: '카페 화장실', time: '2026-11-08 20:42', cal: '', cast: ['푸딩', '유혜연'],
                axes: { E: [{ key: '유혜연.위치', text: '카페 화장실' }, { key: '유혜연.신체', text: '허리가 떨리고 무릎 힘이 풀려 변기 뚜껑 위에 앉아 벽 타일을 봄' }, { key: '유혜연.감정', text: '당황함' }], W: [], N: [], P: [] },
                resolved: []
            }
        };
        const r79 = {
            id: 'rel79', turnIdx: 79, origin: 'live',
            cleanU: '"집에서 하던 걸 하려고 했어요."',
            cleanA: '유혜연이 복도로 나갔다.',
            packet: {
                source: 'llm', s: '유혜연 퇴장', loc: '카페 화장실', time: '2026-11-08 20:50', cal: '', cast: ['푸딩', '유세령'],
                axes: { E: [{ key: '유혜연.위치', text: '화장실 밖 복도/좌석 쪽' }, { key: '유혜연.행동', text: '코트깃을 여미고 나감' }], W: [], N: [], P: [] },
                resolved: []
            }
        };
        storeReloc.recordsById = new Map([[r76.id, r76], [r79.id, r79]]);
        storeReloc.manifest.activeChain = [r76.id, r79.id];
        storeReloc.manifest.lastSceneHead = { id: r79.id, turnIdx: 79, s: r79.packet.s, loc: r79.packet.loc, time: r79.packet.time, cast: ['푸딩', '유세령'] };
        L.DbMemoryEngine.reduceContinuityState(storeReloc, { scopeId: 'core-109-reloc', force: true });
        const recall109 = await L.DbMemoryEngine.buildRecallContext(storeReloc, [{ role: 'user', content: '밖에서 할까요?' }], { excludeRecentTurns: 0 });
        const cont109 = (recall109.dynamicBlock.split('[CURRENT CONTINUITY STATE')[1] || '').split('\n[')[0];
        assert.ok(cont109.includes('위치=화장실 밖 복도/좌석 쪽') && cont109.includes('행동=코트깃을 여미고 나감'), `T79 location and action kept:\n${cont109}`);
        assert.ok(!cont109.includes('변기 뚜껑 위에 앉아'), `stale T76 body pose dropped after T79 relocation:\n${cont109}`);
        assert.ok(cont109.includes('감정=당황함'), `durable non-pose state kept across relocation:\n${cont109}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('110. Director strips stale deictic user-dismissal, forced user-word echo-back & residual door-open block', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(STORY);
        await waitFor(() => linkedIds(host).includes('libra.story.author'), 6000, 'story author linked');
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;

        const scope110 = await L.Memory.resolveScope(false);
        const chatKey110 = String(scope110?.rawScopeId || 'chat-main-01');
        const store110 = await L.DbMemoryEngine.loadChatStore(scope110.chatKey, chatKey110);
        const turns110 = [
            {
                id: 'sa110-t70', turnIdx: 1, origin: 'live',
                cleanU: '문을 잠갔다.',
                cleanA: '화장실 문이 잠겼다.',
                packet: { source: 'llm', s: '잠김', loc: '카페 화장실', time: '2026-11-08 20:10', cal: '', cast: ['푸딩', '유혜연'], axes: { W: [], E: [], N: [], P: [] }, resolved: [] }
            },
            {
                id: 'sa110-t79', turnIdx: 2, origin: 'live',
                cleanU: '"집에서 하던 걸 하려고 했어요."',
                cleanA: '유혜연이 문을 열고 나갔다. 문이 닫히며 복도의 소리가 끊겼다.',
                packet: { source: 'llm', s: '유혜연 퇴장', loc: '카페 화장실', time: '2026-11-08 20:50', cal: '', cast: ['푸딩', '유세령'], axes: { W: [], E: [], N: [], P: [] }, resolved: [] }
            }
        ];
        store110.recordsById = new Map(turns110.map(t => [t.id, t]));
        store110.manifest.chunkIds = [0];
        store110.manifest.recordToChunk = Object.fromEntries(turns110.map(t => [t.id, 0]));
        store110.manifest.activeChain = turns110.map(t => t.id);
        store110.manifest.lastSceneHead = { id: 'sa110-t79', turnIdx: 2, s: '유혜연 퇴장', loc: '카페 화장실', time: '2026-11-08 20:50', cast: ['푸딩', '유세령'] };
        store110.dirtyChunks.add(0);
        store110.manifestDirty = true;
        L.DbMemoryEngine.reduceContinuityState(store110, { scopeId: chatKey110, force: true });
        store110.stateDirty = true;
        await L.DbMemoryEngine.saveChatStore(store110, 'test110');

        await kernelOf(host).updateSettings('libra.story.author', { planInterval: 1, useAI: true });
        let capturedAuthorSys = '';
        let capturedDirectorSys = '';
        const prevReply = host.llmReply;
        host.llmReply = (sys, body) => {
            const userPrompt = String((body?.messages || []).filter(m => m?.role !== 'system').map(m => m?.content || '').join('\n'));
            if (userPrompt.includes('[STAGE: LIBRA Story Author]')) {
                capturedAuthorSys = sys;
                return JSON.stringify({
                    currentArc: '제2막 · 화장실 심문', narrativeGoal: '세령이 질문한다', scenePhase: 'escalation',
                    activeTensions: ['10분 시한'], primaryTension: '진실 추궁', openQuestions: ['왜 그랬는가'],
                    payoffCandidates: ['상자 확인'], recommendedBeatType: 'confrontation',
                    nextBeats: ['세령이 상자에 손바닥을 얹는다'], beatReason: '대치', escalationDelta: 1,
                    guardrails: ['결론 확정 금지'], doNotResolveYet: ['자백'], relationStateSignals: [],
                    environmentPressures: ['형광등'], focusCharacters: ['유세령'], recentDecisions: [], userIntentAlignment: '응답 대기'
                });
            }
            if (userPrompt.includes('[STAGE: LIBRA Director]')) {
                capturedDirectorSys = sys;
                return JSON.stringify({
                    sceneMandate: '좁은 카페 화장실 안에서 유세령이 주도권을 쥐게 하라. 푸딩의 방금 말은 이미 지나간 발화로만 취급하고, 세령의 질문으로 밀어붙여라. 진실의 확정은 금지하라.',
                    executionMode: 'forceful',
                    beatTypeToExecute: 'confrontation',
                    requiredOutcomes: ['유세령이 상자를 짚는다'],
                    forbiddenMoves: ['유혜연 자백 확정 금지'],
                    emphasis: ['침묵'],
                    stagingInstructions: ['형광등은 한 개만 켜져 있다.'],
                    dialogueInstructions: [
                        '유세령의 대사는 짧고 건조하게 끊는다.',
                        '유세령은 푸딩의 방금 말에 정면으로 화답하지 않고, 그 말을 되받아 되묻는 방식으로 되돌린다.'
                    ],
                    pacingInstructions: ['질문과 정적을 교차한다.'],
                    continuityLocks: ['흰 상자는 닫힌 채로 유지된다.'],
                    authorPlanInputs: [], targetPacing: '긴장', pressureLevel: '높음',
                    focusCharacters: ['유세령'],
                    endingRequirement: "문밖에서 유혜연이 부르지만 문이 열리지 않는 정적에서 끊는다. 자백·결론·문 열림은 확정하지 않는다."
                });
            }
            return prevReply ? prevReply(sys, body) : null;
        };
        await saApi.replan(chatKey110);
        host.llmReply = prevReply;

        assert.ok(capturedAuthorSys.includes('방금 말') && capturedAuthorSys.includes('말을 그대로 되받아'), 'Author system warns against deictic 방금 말 & forced echo-back');
        assert.ok(capturedDirectorSys.includes('방금 말은 지나간 발화') && capturedDirectorSys.includes('그 말을 되받아 되묻는'), 'Director system bans stale dismissal & echo-back');

        const dirPrompt110 = plain(await kernelOf(host).collectPromptContributions({ scopeId: chatKey110, turn: 2, userText: '"뭐가 궁금한데요. 밖에서 하면 안 될까요?"' }))
            .find(x => x.label === 'storyDirector')?.text || '';
        assert.ok(!dirPrompt110.includes('지나간 발화로만 취급') && dirPrompt110.includes('유세령이 주도권을 쥐게 하라') && dirPrompt110.includes('진실의 확정은 금지하라'), `Scene Mandate strips stale user dismissal while keeping surrounding beats:\n${dirPrompt110}`);
        assert.ok(!dirPrompt110.includes('그 말을 되받아 되묻는') && dirPrompt110.includes('유세령의 대사는 짧고 건조하게 끊는다'), `Dialogue Instructions strips forced echo-back while keeping valid style rule:\n${dirPrompt110}`);
        assert.ok(!dirPrompt110.includes('문이 열리지 않는') && !dirPrompt110.includes('문 열림') && dirPrompt110.includes('자백·결론은 확정하지 않는다'), `Ending Requirement removes residual 문 열림 prohibition cleanly:\n${dirPrompt110}`);
        assert.ok(dirPrompt110.includes('never invent or alter unuttered user words'), `Director footer reminds not to misquote user:\n${dirPrompt110}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('111. Depth-injected lorebook: stable entry is hoisted into the cached prefix, changing entry stays at tail, modes & off switch', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const RP = L._internal.RequestPipeline;
        const LORE = '[Seryeong in Love]\nShe hides her feelings behind teasing.';
        const staticCtx = '[LIBRA Static Context | role="archive"]\n[MEMORY RULES]\nStable archive.';
        // RisuAI places a depth=2 lorebook two chat messages from the end, so it drifts every turn.
        const build = (n, loreText = LORE) => {
            const chat = [{ role: 'assistant', content: 'greeting' }];
            for (let i = 1; i <= n; i += 1) {
                chat.push({ role: 'user', content: `u${i}` });
                if (i < n) chat.push({ role: 'assistant', content: `a${i}` });
            }
            chat.splice(chat.length - 3, 0, { role: 'system', content: loreText });
            return [{ role: 'system', content: '[SYSTEM ROOT]' }, ...chat];
        };
        const idxOf = (arr, pred) => arr.findIndex(pred);
        const isLore = (m) => String(m.content).startsWith('[Seryeong in Love]');
        const firstChat = (arr) => idxOf(arr, m => m.content === 'greeting');

        // Turn 1: first sighting -> not yet proven stable -> placed right before the final user (tail).
        const out3 = RP.injectTwoTierBlocks(build(3), staticCtx, '[LIBRA Live Context]\nT3');
        assert.ok(idxOf(out3, isLore) > idxOf(out3, m => m.content === 'a2') && idxOf(out3, isLore) < idxOf(out3, m => m.content === 'u3'), 'first sighting goes to tail');

        // Turn 2: identical content -> hoisted into prefix: after LIBRA static block, right before the first chat message.
        const out4 = RP.injectTwoTierBlocks(build(4), staticCtx, '[LIBRA Live Context]\nT4');
        const lore4 = idxOf(out4, isLore);
        const static4 = idxOf(out4, m => String(m.content).includes('[LIBRA Static Context'));
        assert.ok(static4 < lore4 && lore4 === firstChat(out4) - 1, `stable lore hoisted before first chat after static (static ${static4}, lore ${lore4}, chat ${firstChat(out4)})`);
        assert.strictEqual(out4[lore4].content, LORE, 'hoisted lore verbatim');
        assert.strictEqual(out4.filter(isLore).length, 1, 'no duplicate lore');

        // Turn 3: lore stays put -> everything up to the previous final user's predecessor is byte-identical.
        const out5 = RP.injectTwoTierBlocks(build(5), staticCtx, '[LIBRA Live Context]\nT5');
        const stableEnd = idxOf(out4, m => m.content === 'a3');
        for (let i = 0; i <= stableEnd; i += 1) {
            assert.strictEqual(out5[i].role, out4[i].role, `prefix #${i} role stable`);
            assert.strictEqual(out5[i].content, out4[i].content, `prefix #${i} content stable`);
        }

        // Changing content (e.g. {{getvar}} stats) must NOT enter the prefix -> tail.
        const outChg = RP.injectTwoTierBlocks(build(6, `${LORE}\nAffection: 42`), staticCtx, '[LIBRA Live Context]\nT6');
        assert.ok(idxOf(outChg, isLore) > firstChat(outChg) && idxOf(outChg, isLore) < idxOf(outChg, m => m.content === 'u6'), 'changing lore stays at tail');

        // Tail mode: never hoist.
        await L.Config.update({ memory: { depthInjectionPlacement: 'tail' } });
        RP.injectTwoTierBlocks(build(4), staticCtx, '[LIBRA Live Context]\nX');
        const outTail = RP.injectTwoTierBlocks(build(5), staticCtx, '[LIBRA Live Context]\nX');
        assert.ok(idxOf(outTail, isLore) > idxOf(outTail, m => m.content === 'a4') && idxOf(outTail, isLore) < idxOf(outTail, m => m.content === 'u5'), 'tail mode keeps lore before final user');

        // Off: legacy depth position.
        await L.Config.update({ memory: { floatDepthInjections: false, depthInjectionPlacement: 'prefix' } });
        const outOff = RP.injectTwoTierBlocks(build(5), staticCtx, '[LIBRA Live Context]\nX');
        assert.ok(idxOf(outOff, isLore) < idxOf(outOff, m => m.content === 'u4'), 'off keeps original depth position');
        await L.Config.update({ memory: { floatDepthInjections: true } });
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('112. Depth lorebook matcher recognises enabled MODULE lorebooks (incl. {{macro}} lines) and hoists depth-1 module lore', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const RP = L._internal.RequestPipeline;
        const MOD_LORE = '@@depth 1\nSeryeong secretly keeps the hairpin {{user}} gave her in her pencil case.\nShe blushes whenever {{user}} mentions the festival night they spent together.';
        host.dbState = {
            ...(host.dbState || {}),
            modules: [
                { id: 'mod-seryeong', name: 'Seryeong Pack', lorebook: [{ comment: 'Seryeong in Love', key: 'seryeong', content: MOD_LORE }] },
                { id: 'mod-off', name: 'Disabled', lorebook: [{ comment: 'Other', key: 'x', content: 'This disabled module entry must never be matched by anything at all.' }] }
            ],
            enabledModules: ['mod-seryeong']
        };
        const entries = await RP.collectDepthMatchLorebooks({ chatKey: 'ck-112', char: { lorebook: [] }, chat: { localLore: [] } });
        assert.ok(entries.some(e => e.content === MOD_LORE), 'enabled module lorebook collected');
        assert.ok(!entries.some(e => e.comment === 'Other'), 'disabled module lorebook ignored');
        RP.setActiveLorebookSnippets(entries);

        // Rendered by RisuAI: {{user}} replaced, @@depth stripped, injected at depth 1 (already right before final user).
        const rendered = 'Seryeong secretly keeps the hairpin Minjun gave her in her pencil case.\nShe blushes whenever Minjun mentions the festival night they spent together.';
        const build = (n) => {
            const chat = [{ role: 'assistant', content: 'greeting' }];
            for (let i = 1; i <= n; i += 1) {
                chat.push({ role: 'user', content: `u${i}` });
                if (i < n) chat.push({ role: 'assistant', content: `a${i}` });
            }
            chat.splice(chat.length - 1, 0, { role: 'system', content: rendered });
            return [{ role: 'system', content: '[SYSTEM ROOT]' }, ...chat];
        };
        const isLore = (m) => String(m.content).startsWith('Seryeong secretly');
        RP.injectTwoTierBlocks(build(3), '', '[LIBRA Live Context]\nT3');
        const out4 = RP.injectTwoTierBlocks(build(4), '', '[LIBRA Live Context]\nT4');
        const loreIdx = out4.findIndex(isLore);
        const chatIdx = out4.findIndex(m => m.content === 'greeting');
        assert.ok(loreIdx >= 0 && loreIdx === chatIdx - 1, `depth-1 module lore hoisted before first chat (${loreIdx}/${chatIdx})`);

        // A depth-1 system message that is NOT a lorebook entry (e.g. preset instruction) is left in place.
        const preset = (n) => { const b = build(n).filter(m => !isLore(m)); b.splice(b.length - 1, 0, { role: 'system', content: 'Write the next reply as the narrator, keep it under 600 words please.' }); return b; };
        RP.injectTwoTierBlocks(preset(3), '', '[LIBRA Live Context]\nP3');
        const outP = RP.injectTwoTierBlocks(preset(4), '', '[LIBRA Live Context]\nP4');
        const pIdx = outP.findIndex(m => String(m.content).startsWith('Write the next reply'));
        assert.ok(pIdx > outP.findIndex(m => m.content === 'a3'), 'non-lore depth-1 preset instruction stays near the end');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('113. Lane cache monitor: per-lane usage parsing (DeepSeek/OpenAI/Anthropic/Gemini), prefix divergence & live LLM hook', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const LCM = L._internal.LaneCacheMonitor;
        LCM.reset();
        const n = LCM.normalizeUsage;
        const ds = n({ prompt_tokens: 1000, completion_tokens: 50, prompt_cache_hit_tokens: 640, prompt_cache_miss_tokens: 360 });
        assert.deepStrictEqual([ds.found, ds.provider, ds.prompt, ds.cached], [true, 'openai', 1000, 640], 'DeepSeek hit tokens');
        const oa = n({ prompt_tokens: 2048, completion_tokens: 10, prompt_tokens_details: { cached_tokens: 1024 } });
        assert.deepStrictEqual([oa.prompt, oa.cached], [2048, 1024], 'OpenAI cached_tokens');
        const an = n({ input_tokens: 100, cache_read_input_tokens: 900, cache_creation_input_tokens: 0, output_tokens: 20 });
        assert.deepStrictEqual([an.provider, an.prompt, an.cached], ['anthropic', 1000, 900], 'Anthropic prompt = input + read + write');
        const gm = n({ promptTokenCount: 500, cachedContentTokenCount: 400, candidatesTokenCount: 30 });
        assert.deepStrictEqual([gm.provider, gm.prompt, gm.cached], ['gemini', 500, 400], 'Gemini usageMetadata');
        assert.strictEqual(n({}).found, false, 'empty usage not found');

        // Prefix divergence per lane (direct record).
        LCM.record({ laneId: 'x|a', laneName: 'Lane A', systemPrompt: 'SYS', userContent: 'Episodes:\nEP1\nTurn: 1', usage: { prompt_tokens: 100, prompt_cache_hit_tokens: 0 } });
        const e2 = LCM.record({ laneId: 'x|a', laneName: 'Lane A', systemPrompt: 'SYS', userContent: 'Episodes:\nEP1\nTurn: 2', usage: { prompt_tokens: 100, prompt_cache_hit_tokens: 80 } });
        assert.strictEqual(e2.prefix.part, 'user', 'divergence located in user block');
        assert.strictEqual(e2.prefix.line, 'Turn: 2', 'divergent line reported');
        assert.strictEqual(e2.prefix.prevLine, 'Turn: 1', 'previous line reported');
        const e3 = LCM.record({ laneId: 'x|a', laneName: 'Lane A', systemPrompt: 'SYS2', userContent: 'Episodes:\nEP1\nTurn: 2', usage: {} });
        assert.strictEqual(e3.prefix.part, 'system', 'system change detected');
        assert.strictEqual(e3.usageFound, false, 'missing usage flagged');
        const laneA = LCM.snapshot().lanes.find(l => l.id === 'x|a');
        assert.strictEqual(laneA.calls, 3);
        assert.strictEqual(laneA.usageCalls, 2);
        assert.ok(Math.abs(laneA.hitRate - 0.4) < 1e-9, `weighted hit 80/200 (${laneA.hitRate})`);

        // Live hook: core DB-Sync L0 calls are recorded with provider usage.
        LCM.reset();
        host.llmUsage = () => ({ prompt_tokens: 1200, completion_tokens: 80, prompt_cache_hit_tokens: 960, prompt_cache_miss_tokens: 240 });
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.llmUsage = null;
        const snap = LCM.snapshot();
        const l0 = snap.lanes.find(l => /DB-Sync L0/.test(l.name));
        assert.ok(l0, `L0 lane recorded (${snap.lanes.map(l => l.name).join(', ')})`);
        assert.ok(l0.usageCalls >= 1 && Math.abs(l0.hitRate - 0.8) < 1e-9, `L0 hit 80% (${l0.hitRate})`);
        assert.strictEqual(l0.source, 'core');
        const report = L.CacheLanes.report();
        assert.ok(report.includes('DB-Sync L0') && report.includes('80.0%'), report);
        assert.ok(!report.includes('종탑'), 'report contains no prompt body text');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('114. Lane cache via RisuAI aux route: usage & real model read back from fetch logs (opt-in), SSE parse, denied state', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const LCM = L._internal.LaneCacheMonitor;
        const FLU = L._internal.FetchLogUsage;
        LCM.reset();
        await L.Config.update({ llm: { provider: 'risuai_aux', risuMode: 'otherAx', risuStaticModel: '' } });
        host.fetchLogs = [];
        host.runLlmResponder = async (payload) => {
            // RisuAI performs the HTTP request itself and records it in its fetch log.
            host.fetchLogs.push({
                url: 'https://proxy.example/v1/chat/completions',
                body: JSON.stringify({ model: 'qwen4-35b-iq2s:latest', messages: payload.messages, stream: false }),
                response: JSON.stringify({ choices: [{ message: { content: 'OK' } }], usage: { prompt_tokens: 1000, completion_tokens: 20, prompt_cache_hit_tokens: 700, prompt_cache_miss_tokens: 300 } }),
                status: 200,
                timestamp: Date.now()
            });
            return { type: 'success', result: 'OK_AUX' };
        };

        // Off (default): usage stays unreported, model label is not the stale llm.model default.
        await L.AI.call('LANE_SYS: you are a lane cache probe system prompt', 'LANE_USER first call body with enough characters to match');
        const pickLane = () => LCM.snapshot().lanes.find(l => l.name === 'primary-generic');
        let lane = pickLane();
        assert.ok(lane && lane.last.usageFound === false, 'no usage without fetch-log opt-in');
        assert.ok(/RisuAI 보조 모델/.test(lane.last.model) && !/gpt-4o-mini/.test(lane.last.model), `model label (${lane.last.model})`);

        // On: usage + real model patched in from the matching fetch log.
        const en = await FLU.setEnabled(true);
        assert.strictEqual(en.ok, true, JSON.stringify(en));
        await L.AI.call('LANE_SYS: you are a lane cache probe system prompt', 'LANE_USER second call body with enough characters to match');
        await waitFor(() => pickLane()?.last?.usageFound === true, 4000, 'fetch-log usage patched');
        lane = pickLane();
        assert.strictEqual(lane.last.model, 'qwen4-35b-iq2s:latest', 'real model from request body');
        assert.ok(Math.abs(lane.last.hitRate - 0.7) < 1e-9, `hit 70% (${lane.last.hitRate})`);
        // The first call (made before opt-in) was still pending and is back-filled too; each call claims its own log.
        await waitFor(() => pickLane()?.usageCalls === 2, 4000, 'both calls back-filled');
        lane = pickLane();
        assert.ok(Math.abs(lane.hitRate - 0.7) < 1e-9, 'lane aggregate updated');
        assert.ok(L.CacheLanes.report().includes('primary-generic'), L.CacheLanes.report());

        // SSE response shape (Anthropic-style split usage) parses & merges.
        const sse = 'data: {"type":"message_start","message":{"usage":{"input_tokens":10,"cache_read_input_tokens":90}}}\n\ndata: {"type":"message_delta","usage":{"output_tokens":5}}\n\ndata: [DONE]';
        const parsed = FLU._parseResponseUsage(sse);
        const u = LCM.normalizeUsage(parsed);
        assert.deepStrictEqual([u.provider, u.prompt, u.cached, u.output], ['anthropic', 100, 90, 5], 'SSE usage merged');

        // Denied permission is surfaced and stops lookups.
        host.fetchLogs = null;
        const pr = await FLU.probe();
        assert.strictEqual(pr.ok, false);
        assert.strictEqual(FLU.getState().denied, true);
        host.fetchLogs = [];
        await FLU.setEnabled(false);
        host.runLlmResponder = null;
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('115. Lane cache optimization: Story Author/Director shared prefix, anchored windows, DB-Sync L0 durable hooks, cross-lane diagnostics & provider cache hints', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(STORY);
        host.install(WORLD);
        host.install(ENTITY);
        host.install(VOICE);
        host.install(OOC);
        host.install(WRITER);
        await waitFor(() => linkedIds(host).length >= 6, 6000, 'extensions linked');

        const commonPrefix = (a, b) => {
            const n = Math.min(a.length, b.length);
            let i = 0;
            while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i += 1;
            return i;
        };

        // 1) Story Author & Director share 100% identical system prompt and >=85% common prefix on the same turn,
        //    and >=70% common prefix across consecutive turns with mutating status/world/turn windows.
        const scope115 = await L.Memory.resolveScope(false);
        const chatKey115 = String(scope115?.rawScopeId || 'chat-main-01');
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        await kernelOf(host).updateSettings('libra.story.author', { planInterval: 1, useAI: true });
        await saApi.whenIdle(15000);

        const mkTurn = (idx, statusText, locText) => ({
            id: `t115-${idx}`,
            turnIdx: idx,
            origin: 'live',
            rawU: `유저 행동 ${idx}`,
            rawA: `세령이 ${locText}에서 응답했다. ${'세부 묘사 문장이 이어진다. '.repeat(6)}`,
            cleanU: `유저 행동 ${idx}`,
            cleanA: `세령이 ${locText}에서 응답했다. ${'세부 묘사 문장이 이어진다. '.repeat(6)}`,
            packet: {
                source: 'llm',
                s: `T${idx}에서 유세령이 ${locText}의 상황을 확인하고 대화를 이어갔다.`,
                loc: locText,
                time: `밤 11:${String(10 + idx).padStart(2, '0')}`,
                cast: ['유세령', '한지우'],
                axes: {
                    E: [
                        { key: '유세령.성격', text: '신중하고 직설적임' },
                        { key: '유세령.관계', text: '한지우를 경계하면서도 의지함' },
                        { key: '유세령.상태', text: statusText }
                    ],
                    W: [{ key: '부엌', text: idx === 18 ? '난방이 멈춘 상태, 새 발소리 감지' : '난방이 멈춘 상태, 타일이 차갑다' }],
                    N: [{ key: `사건${idx}`, text: `T${idx} 사건 진행` }],
                    P: idx <= 11 ? [{ key: `약속${idx}`, text: `약속 ${idx}: 자정 전에 열쇠를 확인해야 함` }] : []
                },
                resolved: []
            }
        });
        const store115 = await L.DbMemoryEngine.loadChatStore(scope115.chatKey, chatKey115);
        const writeStore115 = async (list, eps = []) => {
            store115.recordsById = new Map(list.map(t => [t.id, t]));
            store115.manifest.chunkIds = [0];
            store115.manifest.recordToChunk = Object.fromEntries(list.map(t => [t.id, 0]));
            store115.manifest.activeChain = list.map(t => t.id);
            const lastT = list[list.length - 1];
            store115.manifest.lastSceneHead = { id: lastT.id, turnIdx: lastT.turnIdx, s: lastT.packet.s, loc: lastT.packet.loc, time: lastT.packet.time, cast: lastT.packet.cast };
            store115.episodesById = new Map(eps.map(e => [e.id, e]));
            store115.episodesDirty = true;
            store115.dirtyChunks.add(0);
            store115.manifestDirty = true;
            L.DbMemoryEngine.reduceContinuityState(store115, { scopeId: chatKey115, force: true });
            store115.stateDirty = true;
            await L.DbMemoryEngine.saveChatStore(store115, 'test115');
        };
        const initTurns115 = [];
        for (let i = 1; i <= 17; i += 1) {
            initTurns115.push(mkTurn(i, `긴장 상태 ${i}`, i < 10 ? '거실' : '세령의 집, 부엌'));
        }
        const initEps115 = [];
        for (let e = 1; e <= 3; e += 1) {
            initEps115.push({
                id: `ep115-${e}`, seq: e, origin: 'live', turnIds: initTurns115.slice((e - 1) * 4, e * 4).map(t => t.id), startTurnIdx: (e - 1) * 4 + 1, endTurnIdx: e * 4,
                packet: { source: 'llm', s: `EP${e} 아크 요약: 두 사람이 겨울 정전 속에서 서로의 비밀을 탐색하며 갈등이 깊어졌다.`, loc: '세령의 집', time: '밤', cast: ['유세령'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] }
            });
        }
        await writeStore115(initTurns115, initEps115);

        const capturedCalls = [];
        const prevReply = host.llmReply;
        host.llmReply = (sys, body) => {
            const usr = String((body?.messages || []).filter(m => m?.role !== 'system').map(m => m?.content || '').join('\n'));
            capturedCalls.push({ sys, usr, body });
            if (usr.includes('[STAGE: LIBRA Story Author]')) {
                return JSON.stringify({
                    currentArc: '정전 대치', narrativeGoal: '진실 확인', scenePhase: 'escalation',
                    activeTensions: ['정전'], primaryTension: '신뢰 테스트', openQuestions: ['발소리'],
                    payoffCandidates: ['열쇠'], recommendedBeatType: 'confrontation',
                    nextBeats: ['유세령이 부엌 문을 바라본다'], beatReason: '압박', escalationDelta: 1,
                    guardrails: [], doNotResolveYet: [], relationStateSignals: [],
                    environmentPressures: [], focusCharacters: ['유세령'], recentDecisions: [], userIntentAlignment: '응답'
                });
            }
            if (usr.includes('[STAGE: LIBRA Director]')) {
                return JSON.stringify({
                    sceneMandate: '세령이 긴장을 유지하며 반응한다', executionMode: 'forceful', beatTypeToExecute: 'confrontation',
                    requiredOutcomes: ['세령이 반응한다'], forbiddenMoves: [], emphasis: [],
                    stagingInstructions: [], dialogueInstructions: [], pacingInstructions: [],
                    continuityLocks: [], authorPlanInputs: [], targetPacing: 'brisk', pressureLevel: 'high',
                    focusCharacters: ['유세령'], endingRequirement: '여운을 남긴다'
                });
            }
            return prevReply ? prevReply(sys, body) : null;
        };

        await saApi.replan(chatKey115);
        const turn17Author = capturedCalls.filter(c => c.usr.includes('[STAGE: LIBRA Story Author]')).pop();
        const turn17Director = capturedCalls.filter(c => c.usr.includes('[STAGE: LIBRA Director]')).pop();
        assert.ok(turn17Author && turn17Director, 'both Author and Director ran on turn 17');
        assert.strictEqual(turn17Author.sys, turn17Director.sys, 'Author and Director share 100% identical system prompt');
        const epPos17 = turn17Author.usr.indexOf('Episodes:');
        const rtPos17 = turn17Author.usr.indexOf('Recent Turns:');
        const relPos17 = turn17Author.usr.indexOf('Relationships:');
        const charPos17 = turn17Author.usr.indexOf('Characters:');
        const worldPos17 = turn17Author.usr.indexOf('World State:');
        assert.ok(epPos17 >= 0 && rtPos17 > epPos17, `Episodes precedes Recent Turns (${epPos17} < ${rtPos17})`);
        assert.ok(charPos17 > rtPos17 && worldPos17 > charPos17, `Recent Turns precedes Characters and World State (${rtPos17} < ${charPos17} < ${worldPos17})`);
        if (relPos17 >= 0) assert.ok(relPos17 > rtPos17, `Recent Turns precedes Relationships (${rtPos17} < ${relPos17})`);
        const fullA17 = `${turn17Author.sys}\n${turn17Author.usr}`;
        const fullD17 = `${turn17Director.sys}\n${turn17Director.usr}`;
        const sameTurnShareRate = commonPrefix(fullA17, fullD17) / fullA17.length;
        assert.ok(sameTurnShareRate >= 0.85, `same-turn Author->Director prefix share >= 85% (got ${(sameTurnShareRate * 100).toFixed(1)}%)`);

        // Turn 18: mutates character status & [T18 current] world state & adds turn to Recent Turns
        const rec18 = mkTurn(18, '완전히 달라진 격앙 상태 18', '세령의 집, 현관');
        await writeStore115([...initTurns115, rec18], initEps115);
        await saApi.replan(chatKey115);

        const turn18Author = capturedCalls.filter(c => c.usr.includes('[STAGE: LIBRA Story Author]')).pop();
        const fullA18 = `${turn18Author.sys}\n${turn18Author.usr}`;
        const crossTurnAuthorShare = commonPrefix(fullA17, fullA18) / fullA18.length;
        assert.ok(crossTurnAuthorShare >= 0.70, `cross-turn Author prefix share >= 70% (got ${(crossTurnAuthorShare * 100).toFixed(1)}%)`);

        // 2) DB-Sync L0: 11 durable open hooks + expiring transient hook must NOT diverge at char 20
        const recTransient = {
            id: 'r-tr', turnIdx: 1, origin: 'live', cleanU: 'u', cleanA: 'a',
            packet: { source: 'llm', s: 's', loc: 'loc', time: '밤', cast: [], axes: { E: [], W: [], N: [], P: [{ key: '질문?', text: '지금 뭐하는지?' }] }, resolved: [] }
        };
        const mkDurableRec = (i) => ({
            id: `r-d-${i}`, turnIdx: i, origin: 'live', cleanU: `u${i}`, cleanA: `a${i}`,
            packet: { source: 'llm', s: `s${i}`, loc: 'loc', time: '밤', cast: [], axes: { E: [], W: [], N: [], P: [{ key: `기한${i}`, text: `자정 전까지 증거 ${i} 확보 약속` }] }, resolved: [] }
        });
        const l0UserPrompts = [];
        host.llmReply = (sys, body) => {
            if (sys.includes('4-axis packet')) {
                const usr = String((body?.messages || []).find(m => m?.role === 'user')?.content || '');
                l0UserPrompts.push(usr);
                return ['S: 요약', 'LOC: 거실 | TIME: 밤 | CAST: 유세령', 'E: 유세령.태도 | 차분함', 'P: 기한2 | 자정 전까지 증거 2 확보 약속'].join('\n');
            }
            return prevReply ? prevReply(sys, body) : null;
        };
        const l0Store = await L.DbMemoryEngine.loadChatStore('chat-l0-cache', 'chat-l0-cache');
        const l0List = [recTransient];
        for (let i = 2; i <= 10; i += 1) l0List.push(mkDurableRec(i));
        const t11 = { id: 'r-11', turnIdx: 11, origin: 'live', cleanU: '질문 11', cleanA: '응답 11', packet: null, locked: false };
        const t12 = { id: 'r-12', turnIdx: 12, origin: 'live', cleanU: '질문 12', cleanA: '응답 12', packet: null, locked: false };
        l0List.push(t11, t12);
        l0Store.recordsById = new Map(l0List.map(r => [r.id, r]));
        l0Store.manifest.chunkIds = [0];
        l0Store.manifest.recordToChunk = Object.fromEntries(l0List.map(r => [r.id, 0]));
        l0Store.manifest.activeChain = l0List.map(r => r.id);
        await L.DbMemoryEngine.analyzeTurnWithLlm('chat-l0-cache', l0Store, t11, l0List[9]);
        await L.DbMemoryEngine.analyzeTurnWithLlm('chat-l0-cache', l0Store, t12, t11);
        assert.strictEqual(l0UserPrompts.length, 2);
        assert.ok(l0UserPrompts[0].includes('[OPEN P HOOKS]') && l0UserPrompts[1].includes('[OPEN P HOOKS]'), 'L0 includes open hooks');
        assert.strictEqual(l0UserPrompts[1].indexOf('- 기한2:'), l0UserPrompts[0].indexOf('- 기한2:'), 're-mentioned hook keeps original slot offset in [OPEN P HOOKS]');
        assert.ok(l0UserPrompts[1].indexOf('- 기한2:') >= 0 && l0UserPrompts[1].indexOf('- 기한2:') < l0UserPrompts[1].indexOf('- 기한3:'), 're-mentioned hook stays before later hooks');
        const l0Div = commonPrefix(l0UserPrompts[0], l0UserPrompts[1]);
        assert.ok(l0Div > 150, `DB-Sync L0 durable [OPEN P HOOKS] prefix must not diverge at char 17 (diverged at ${l0Div})`);

        // 3) Remaining extension lanes: static system prompts & stable ordering
        const voiceCalls = [];
        const oocCalls = [];
        const inputCalls = [];
        const worldCalls = [];
        const entityCalls = [];
        host.llmReply = (sys, body) => {
            const usr = String((body?.messages || []).find(m => m?.role === 'user')?.content || '');
            if (sys.includes('LIBRA Voice Director')) {
                voiceCalls.push({ sys, usr });
                return JSON.stringify([{ index: 0, speaker: '유세령', emotion: '차분', toneTag: 'calm', instruction: '' }]);
            }
            if (sys.includes('LIBRA OOC Assistant')) {
                oocCalls.push({ sys, usr });
                return 'OOC 답변입니다.';
            }
            if (sys.includes('LIBRA Input Writer')) {
                inputCalls.push({ sys, usr });
                return '나는 조용히 고개를 끄덕였다.';
            }
            if (sys.includes('LIBRA World Core')) {
                worldCalls.push({ sys, usr });
                return JSON.stringify({ summary: '세령의 집', laws: [], institutions: [], factions: [], regions: [], tone: 'mystery', forecast: '대치', warnings: [] });
            }
            if (sys.includes('LIBRA Entity Core')) {
                entityCalls.push({ sys, usr });
                return JSON.stringify({ entities: [{ name: '유세령', coreMind: '진실 추구' }] });
            }
            return prevReply ? prevReply(sys, body) : null;
        };

        const vdApi = host.sandboxOf('libra_voice_director').LIBRA_VoiceDirectorAPI;
        await vdApi.directTurn({ scopeId: chatKey115, text: '"문을 열어 주세요."', turnKey: 'vd-1', force: true, useAI: true });
        await vdApi.directTurn({ scopeId: chatKey115, text: '"잠깐만 기다려요."', turnKey: 'vd-2', force: true, useAI: true });
        assert.strictEqual(voiceCalls.length, 2);
        assert.strictEqual(voiceCalls[0].sys, voiceCalls[1].sys, 'Voice Director system prompt is 100% static');
        assert.ok(!voiceCalls[0].sys.includes('Known cast:') && voiceCalls[0].usr.startsWith('Known cast:'), 'Known cast moved to user prefix');

        const oocApi = host.sandboxOf('libra_ooc_assistant').LIBRA_OocAssistantAPI;
        await oocApi.ask('첫 번째 질문', { scopeId: chatKey115 });
        await oocApi.ask('두 번째 질문', { scopeId: chatKey115 });
        assert.strictEqual(oocCalls.length, 2);
        assert.strictEqual(oocCalls[0].sys, oocCalls[1].sys, 'OOC Assistant system prompt is 100% static');

        const iwApi = host.sandboxOf('libra_input_writer').LIBRA_InputWriterAPI;
        await iwApi.draft({ scopeId: chatKey115, note: '문을 연다' });
        await iwApi.draft({ scopeId: chatKey115, note: '' });
        assert.strictEqual(inputCalls.length, 2);
        assert.strictEqual(inputCalls[0].sys, inputCalls[1].sys, 'Input Writer system prompt stays static across expand/auto modes');

        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        await wcApi.rebuild(chatKey115);
        await kernelOf(host).updateSettings('libra.world.core', { aiAnalysis: true, aiInterval: 1 });
        await wcApi.analyze(chatKey115, { force: true });
        assert.ok(worldCalls.length >= 1);
        assert.ok(!/visited \d+×|\d+ mention\(s\)|, ×\d+\)/.test(worldCalls[0].usr), 'World Core evidence omits volatile hit/visit/mention counters');
        assert.ok(worldCalls[0].usr.indexOf('Episodes:') < worldCalls[0].usr.indexOf('World Facts:'), 'World Core places Episodes before World Facts');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        await ecApi.rebuild(chatKey115);
        await kernelOf(host).updateSettings('libra.entity.core', { aiAnalysis: true, aiInterval: 1 });
        await ecApi.analyze(chatKey115, { force: true });
        assert.ok(entityCalls.length >= 1);
        assert.ok(entityCalls[0].usr.indexOf('Facts:') < entityCalls[0].usr.indexOf('Seen:'), 'Entity Core places Facts before volatile Seen line');

        host.llmReply = prevReply;

        // 4) LaneCacheMonitor: exact user offset (no +3 skew) & cross-lane eviction/share detection
        const LCM = L._internal.LaneCacheMonitor;
        LCM.reset();
        LCM.record({ laneId: 'lane:a', laneName: '작가', systemPrompt: 'SYS_SHARED_12345', userContent: 'ABCD_FIRST', usage: { prompt_tokens: 100, prompt_cache_hit_tokens: 0 } });
        const sharedB = LCM.record({ laneId: 'lane:b', laneName: '감독', systemPrompt: 'SYS_SHARED_12345', userContent: 'ABCD_SECOND', usage: { prompt_tokens: 100, prompt_cache_hit_tokens: 80 } });
        assert.ok(sharedB.crossPrefix && sharedB.crossPrefix.part === 'user' && sharedB.crossPrefix.offset === 5, `exact user offset 5 without +3 skew (got ${sharedB.crossPrefix?.part}@${sharedB.crossPrefix?.offset})`);
        assert.ok(sharedB.crossPrefix.rate > 0.7, 'high cross-lane share recorded');
        // Unshared lane C interrupts, then lane A runs again with 0% cache hit despite 100% self-prefix -> flagged 교차 경합
        LCM.record({ laneId: 'lane:c', laneName: '다른작업', systemPrompt: 'COMPLETELY_DIFFERENT_SYSTEM', userContent: 'XYZ', usage: { prompt_tokens: 50, prompt_cache_hit_tokens: 0 } });
        const evictedA = LCM.record({ laneId: 'lane:a', laneName: '작가', systemPrompt: 'SYS_SHARED_12345', userContent: 'ABCD_FIRST', usage: { prompt_tokens: 100, prompt_cache_hit_tokens: 1 } });
        assert.strictEqual(evictedA.prevLaneName, '다른작업');
        assert.ok(L.CacheLanes.report().includes('교차 경합(다른작업)'), L.CacheLanes.report());

        // 5) AnthropicProvider cache_control & OpenAIProvider prompt_cache_key gating
        const anthropicBodies = [];
        const prevFetch = host.nativeFetchCalls.length;
        await L.Config.update({ llm: { provider: 'claude', key: 'sk-ant-test', model: 'claude-sonnet-4-5', url: 'https://mock.anthropic.local' } });
        await L.AI.call('STATIC_ANTHROPIC_SYS', 'SHARED_PREFIX\n\nVOLATILE_TAIL', {
            cachePrefixEnd: 'SHARED_PREFIX'.length,
            forceNonStreaming: true
        }).catch(() => null);
        for (const call of host.nativeFetchCalls.slice(prevFetch)) {
            if (String(call.url).includes('anthropic')) {
                anthropicBodies.push(JSON.parse(call.init.body));
            }
        }
        assert.ok(anthropicBodies.length === 1, 'Anthropic request captured');
        assert.deepStrictEqual(anthropicBodies[0].system, [{ type: 'text', text: 'STATIC_ANTHROPIC_SYS', cache_control: { type: 'ephemeral' } }], 'Anthropic system uses ephemeral cache_control');
        assert.deepStrictEqual(anthropicBodies[0].messages[0].content, [
            { type: 'text', text: 'SHARED_PREFIX', cache_control: { type: 'ephemeral' } },
            { type: 'text', text: '\n\nVOLATILE_TAIL' }
        ], 'Anthropic user splits prefix with ephemeral cache_control');

        const openaiCountBefore = host.nativeFetchCalls.length;
        await L.Config.update({ llm: { provider: 'openai', key: 'sk-openai-test', model: 'gpt-4o-mini', url: 'https://mock.openai.local/v1' } });
        await L.AI.call('SYS', 'USR', { cacheKey: 'libra:test-key', forceNonStreaming: true });
        const oaBody = JSON.parse(host.nativeFetchCalls[openaiCountBefore].init.body);
        assert.strictEqual(oaBody.prompt_cache_key, 'libra:test-key', 'OpenAI provider sets prompt_cache_key');

        const customCountBefore = host.nativeFetchCalls.length;
        await L.Config.update({ llm: { provider: 'custom', key: 'sk-custom', model: 'local-model', url: 'http://127.0.0.1:1234/v1/chat/completions' } });
        await L.AI.call('SYS', 'USR', { cacheKey: 'libra:test-key', forceNonStreaming: true });
        const customBody = JSON.parse(host.nativeFetchCalls[customCountBefore].init.body);
        assert.strictEqual(customBody.prompt_cache_key, undefined, 'custom provider does NOT send prompt_cache_key');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('116. Leave+Seryeong KV-cache stability: no places() hijack, no keyword-lore hoist, protected depth signatures, user-role depth lore & KO aux gating', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const RP = L._internal.RequestPipeline;

        // 1) Leave + Seryeong 6-lorebook layout (alwaysActive static vs keyword-triggered entries)
        const loreYoo = '### Seryeong Yoo\nName: Seryeong Yoo\nAs an adult she took up dance again.\n## Schooling and places (timeline)\nBorn in 2006 in Seoul and lived abroad before MIT.\n' + 'Profile detail line. '.repeat(25);
        const loreLove = '## Applicability\nApply when Seryeong\'s love is established in the story.\nShe hides her feelings behind teasing and dad jokes.';
        const loreSex = '> Seryeong Yoo is a 20-year-old adult woman.\n>\n> Applicability: Apply only after a romantic relationship or sexual intimacy between Seryeong and {{user}} is established. Every opening scenario (01-06) starts with no sexual relationship.\n' + 'Intimate scene rule line. '.repeat(25);
        const loreSister = '## Seryeong\'s older sister Hyeyeon Yoo (mention only)\nHyeyeon Yoo is Seryeong\'s older sister, 23, living nearby in Gongdeok-dong.';
        const loreNarration = 'Narration rules for every main reply.\n- Point of view: third-person omniscient. The narrator stands outside the characters.';
        const loreWorld = 'This is an independent setting in contemporary Korea (Seoul, the 2020s). Seryeong Yoo is a 20-year-old adult woman.';

        RP.setActiveLorebookSnippets([
            { comment: 'Seryeong Yoo', alwaysActive: true, content: loreYoo },
            { comment: 'Seryeong in Love', alwaysActive: true, content: loreLove },
            { comment: "Seryeong's Sexual Profile", alwaysActive: false, content: loreSex },
            { comment: "Seryeong's Older Sister", alwaysActive: false, content: loreSister },
            { comment: 'Narration', alwaysActive: true, content: loreNarration },
            { comment: 'World', alwaysActive: true, content: loreWorld }
        ]);

        const renderedSex = loreSex.replace(/\{\{user\}\}/g, '푸딩');
        const luaVoice = '[Seryeong voice]\nBefore writing her lines, read her own recent lines in this chat and treat them as a list of things to avoid, not a template. ' + 'v'.repeat(240);
        const luaStatus = '[Seryeong scene status]\nAt the very end of every reply, emit <sr-status/> ' + 's'.repeat(460) + '\nHer KakaoTalk profile picture now: none.';
        const staticCtx = '[LIBRA Static Context | role="archive"]\n[MEMORY RULES]\nStable archive.';

        const buildLeaveSeryeongPrompt = (turnsCount, includeSexual = true) => {
            const msgs = [
                { role: 'system', content: '[LEAVE ENGINE — OUTPUT CONTRACT & BASE QUALITY FLOOR]\n[CHARACTER LORE — 유세령]\nCore prompt.', cache_point: true },
                { role: 'assistant', content: '첫 응답입니다.' }
            ];
            for (let t = 1; t <= turnsCount; t += 1) {
                msgs.push({ role: 'user', content: `유저 발화 ${t}` });
                if (t < turnsCount) msgs.push({ role: 'assistant', content: `세령 응답 ${t}` });
            }
            const preFinalIdx = msgs.length - 1;
            const loreMsgs = [
                { role: 'system', content: loreYoo },
                { role: 'system', content: loreLove },
                ...(includeSexual ? [{ role: 'system', content: renderedSex }] : []),
                { role: 'system', content: loreSister },
                { role: 'system', content: loreNarration },
                { role: 'system', content: loreWorld }
            ];
            msgs.splice(preFinalIdx, 0, ...loreMsgs);
            msgs.push(
                { role: 'system', content: '[LEAVE FINAL EXECUTION CHECK — COMPACT]\n- LOCK' },
                { role: 'system', content: luaVoice },
                { role: 'system', content: luaStatus }
            );
            return msgs;
        };

        // Turn 1 (cold start): all 4 static alwaysActive lorebooks hoist immediately AFTER [Seryeong voice] & [LIBRA Static Context],
        // while keyword-triggered Sexual Profile & Older Sister stay pre-final-user.
        const out1 = RP.injectTwoTierBlocks(buildLeaveSeryeongPrompt(2, true), staticCtx, '[LIBRA Live Context | role="live"]\nT2');
        const firstAsst1 = out1.findIndex(m => m.role === 'assistant');
        const voice1 = out1.findIndex(m => String(m.content).startsWith('[Seryeong voice]'));
        const static1 = out1.findIndex(m => String(m.content).startsWith('[LIBRA Static Context'));
        const yoo1 = out1.findIndex(m => String(m.content).startsWith('### Seryeong Yoo'));
        const love1 = out1.findIndex(m => String(m.content).startsWith('## Applicability'));
        const narr1 = out1.findIndex(m => String(m.content).startsWith('Narration rules'));
        const world1 = out1.findIndex(m => String(m.content).startsWith('This is an independent setting'));
        const sex1 = out1.findIndex(m => String(m.content).startsWith('> Seryeong Yoo is a 20-year-old'));
        const sister1 = out1.findIndex(m => String(m.content).startsWith("## Seryeong's older sister"));
        const user2 = out1.findIndex(m => m.role === 'user' && m.content === '유저 발화 2');

        assert.ok(voice1 > 0 && voice1 < static1, `Lua [Seryeong voice] stays before [LIBRA Static Context] (${voice1} < ${static1})`);
        assert.ok(static1 < yoo1 && yoo1 < love1 && love1 < narr1 && narr1 < world1 && world1 < firstAsst1,
            `all 4 alwaysActive static lorebooks hoist immediately after LIBRA static (${static1} < ${yoo1}..${world1} < ${firstAsst1})`);
        assert.ok(sex1 > firstAsst1 && sex1 < user2, `keyword Sexual Profile stays pre-final-user (${sex1} between ${firstAsst1} and ${user2})`);
        assert.ok(sister1 > firstAsst1 && sister1 < user2, `keyword Older Sister stays pre-final-user (${sister1} between ${firstAsst1} and ${user2})`);

        // Intervening short/empty-depth call must NOT wipe prevDepthSignatures
        RP.injectTwoTierBlocks([
            { role: 'system', content: 'Aux system' },
            { role: 'user', content: 'short' }
        ], '', '');

        // Turn 2: Sexual Profile is turn-anchored before 유저 발화 2 (does NOT shift!), deduped to 1 copy,
        // and the entire prefix through Turn 1 response + Sexual Profile is 100% byte-identical
        const out2 = RP.injectTwoTierBlocks(buildLeaveSeryeongPrompt(3, true), staticCtx, '[LIBRA Live Context | role="live"]\nT3');
        const stableEnd1 = out1.findIndex(m => m.role === 'assistant' && m.content === '세령 응답 1');
        assert.ok(stableEnd1 > firstAsst1);
        const sex2 = out2.findIndex(m => String(m.content).startsWith('> Seryeong Yoo is a 20-year-old'));
        assert.strictEqual(sex2, sex1, `keyword Sexual Profile stays turn-anchored at #${sex1} before 유저 발화 2 (got ${sex2})`);
        assert.strictEqual(out2.filter(m => String(m.content).startsWith('> Seryeong Yoo is a 20-year-old')).length, 1, 'Sexual Profile deduped (appears once)');
        for (let i = 0; i <= sex1; i += 1) {
            assert.strictEqual(out2[i].role, out1[i].role, `T2 prefix #${i} role identical`);
            assert.strictEqual(out2[i].content, out1[i].content, `T2 prefix #${i} content identical`);
        }

        // Turn 3: Sexual Profile deactivates -> remains pinned at sex1 (zero prefix break through Turn 2 response),
        // and [Lorebook State Updates] notifies model it is now inactive
        const out3 = RP.injectTwoTierBlocks(buildLeaveSeryeongPrompt(4, false), staticCtx, '[LIBRA Live Context | role="live"]\nT4');
        const stableEnd2 = out2.findIndex(m => m.role === 'assistant' && m.content === '세령 응답 2');
        assert.ok(stableEnd2 > sex2);
        for (let i = 0; i <= stableEnd2; i += 1) {
            assert.strictEqual(out3[i].role, out2[i].role, `T3 prefix #${i} role identical after keyword lore drop`);
            assert.strictEqual(out3[i].content, out2[i].content, `T3 prefix #${i} content identical after keyword lore drop`);
        }
        assert.strictEqual(out3.findIndex(m => String(m.content).startsWith('> Seryeong Yoo is a 20-year-old')), sex1, 'pinned Sexual Profile replays in place to preserve KV cache');
        const live3 = out3.find(m => String(m.content || '').startsWith('[LIBRA Live Context'));
        assert.ok(live3 && live3.content.includes('[Lorebook State Updates]') && live3.content.includes('Inactive:'),
            `deactivated pinned lorebook emits [Lorebook State Updates] notice:\n${live3?.content}`);

        // 2) Mid-history role='user' depth lorebook (without chatId/memo) is floated / hoisted while real user messages stay intact
        const userDepthLoreText = 'Special depth user-role lorebook entry that explains the rooftop key and curfew rule.';
        const staticUserDepthLoreText = 'Always-active static user-role lorebook entry about Seryeong childhood piano lessons in Seoul.';
        RP.setActiveLorebookSnippets([
            { comment: 'Depth User Lore', content: userDepthLoreText },
            { comment: 'Static User Lore', alwaysActive: true, content: staticUserDepthLoreText }
        ]);
        const userDepthPrompt = [
            { role: 'system', content: '[ROOT]' },
            { role: 'assistant', content: '인사', chatId: 'a0' },
            { role: 'user', content: '첫 대화입니다.', chatId: 'u1' },
            { role: 'assistant', content: '첫 대답입니다.', chatId: 'a1' },
            { role: 'user', content: userDepthLoreText },
            { role: 'user', content: staticUserDepthLoreText },
            { role: 'user', content: '둘째 대화입니다.', chatId: 'u2' },
            { role: 'assistant', content: '둘째 대답입니다.', chatId: 'a2' },
            { role: 'user', content: '마지막 입력입니다.', chatId: 'u3' }
        ];
        const outUserDepth = RP.injectTwoTierBlocks(userDepthPrompt, staticCtx, '[LIBRA Live Context | role="live"]\nLive');
        const firstChatUD = outUserDepth.findIndex(m => m.content === '인사');
        const staticUDIdx = outUserDepth.findIndex(m => m.content === staticUserDepthLoreText);
        const floatedUDIdx = outUserDepth.findIndex(m => m.content === userDepthLoreText);
        const a2UDIdx = outUserDepth.findIndex(m => m.content === '둘째 대답입니다.');
        const u3UDIdx = outUserDepth.findIndex(m => m.content === '마지막 입력입니다.');
        assert.ok(staticUDIdx > 0 && staticUDIdx < firstChatUD && outUserDepth[staticUDIdx].role === 'system',
            `static alwaysActive role=user lorebook hoisted before chat as system (idx=${staticUDIdx}, chat=${firstChatUD}, role=${outUserDepth[staticUDIdx]?.role})`);
        assert.ok(floatedUDIdx > a2UDIdx && floatedUDIdx < u3UDIdx && outUserDepth[floatedUDIdx].role === 'system',
            `first-sighting mid-history role=user depth lore floated before final user as system (idx=${floatedUDIdx}, a2=${a2UDIdx}, u3=${u3UDIdx}, role=${outUserDepth[floatedUDIdx]?.role})`);
        assert.ok(outUserDepth[u3UDIdx].role === 'user' && outUserDepth[u3UDIdx].chatId === 'u3', 'real final user chat message preserved');

        // 3) Korean auxiliary prompt gating via beforeRequest without false-positives on normal RP chat
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        const auxSumReq = [
            { role: 'system', content: '역할극 보조' },
            { role: 'user', content: '다음 대화를 간결하게 요약해 주세요.' }
        ];
        const auxSumOut = await host.runBeforeRequest(auxSumReq, 'model');
        assert.strictEqual(auxSumOut, auxSumReq, 'short Korean summary aux prompt bypassed without LIBRA injection');

        const auxEmoReq = [
            { role: 'user', content: '캐릭터의 감정을 분류해 주세요.' }
        ];
        const auxEmoOut = await host.runBeforeRequest(auxEmoReq, 'model');
        assert.strictEqual(auxEmoOut, auxEmoReq, 'short Korean emotion aux prompt bypassed without LIBRA injection');

        const normalRpReq = [
            { role: 'system', content: '일반 롤플레이 시스템 프롬프트' },
            { role: 'assistant', content: '안녕.' },
            { role: 'user', content: '어제 회의 내용 요약해 줬어?' },
            { role: 'assistant', content: '응, 아까 정리했어.' },
            { role: 'user', content: '고마워, 그럼 다음 대화를 간결하게 요약해 봐.' }
        ];
        const normalRpOut = await host.runBeforeRequest(normalRpReq, 'model');
        assert.ok(normalRpOut.some(m => String(m.content || '').includes('[LIBRA Static Context')),
            'normal 5+ message RP chat mentioning 요약 in user dialogue is NOT misclassified as aux');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('117. Prefix Cache Guard: leading prefixSys freeze + Myers line delta in Live Context, auto re-baseline on major edit, pre-chat & inline keyword lorebook extraction, and reset lifecycle', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const RP = L._internal.RequestPipeline;

        const baseHeader = [
            '[CHARACTER CARD — SERIE]',
            'Seri is an archivist working inside the Old Clocktower Library.',
            'She records timelines carefully, avoids sudden noises, and prefers quiet lantern light over harsh electric lamps.',
            'Always keep narration grounded in physical details, architectural acoustics, and consistent inventory state.',
            'Do not invent sudden teleportation or out-of-character exposition during quiet scenes.',
            'Keep dialogue natural, concise, and faithful to the established tone of the winter archive.'
        ].join('\n');

        const makePrompt = (sysText, extraPreSys = [], userTurn = '다음 서가로 이동한다.') => [
            { role: 'system', content: sysText },
            ...extraPreSys,
            { role: 'assistant', content: '첫 인사입니다.', chatId: 'a0' },
            { role: 'user', content: '도서관 문을 열었다.', chatId: 'u1' },
            { role: 'assistant', content: '세리가 등불을 들었다.', chatId: 'a1' },
            { role: 'user', content: userTurn, chatId: 'u2' }
        ];

        const sysTurn1 = `${baseHeader}\nTurn: 3 | Mood: Calm | Affection: 42\nInventory: Lantern`;
        const sysTurn2 = `${baseHeader}\nTurn: 4 | Mood: Nervous | Affection: 45\nInventory: Lantern, Brass Key`;
        const sysWhitespace = `${baseHeader.replace(/\n/g, '\r\n')}\r\n\r\nTurn: 3 | Mood: Calm | Affection: 42\r\nInventory: Lantern`;

        const staticCtx = '[LIBRA Static Context | role="archive"]\n[MEMORY RULES]\nStable archive.';
        const liveCtx = '[LIBRA Live Context | role="live"]\n[ACTIVE SCENE]\nT4';
        const scopeKey117 = 'chat-117-guard';

        // 1) Turn 1 baselines; Turn 2 freezes prefixSys[0] and emits Myers delta in [LIBRA Live Context]
        const out1 = RP.injectTwoTierBlocks(makePrompt(sysTurn1), staticCtx, liveCtx, { scopeKey: scopeKey117 });
        assert.strictEqual(out1[0].content, sysTurn1, 'Turn 1 establishes frozen baseline');
        assert.ok(!out1.some(m => String(m.content || '').includes('[Prefix State Updates]')), 'Turn 1 has no prefix delta');

        const out2 = RP.injectTwoTierBlocks(makePrompt(sysTurn2), staticCtx, liveCtx, { scopeKey: scopeKey117 });
        assert.strictEqual(out2[0].content, sysTurn1, 'Turn 2 freezes leading system[0] byte-identically to Turn 1');
        const live2 = out2.find(m => String(m.content || '').startsWith('[LIBRA Live Context'));
        assert.ok(live2 && live2.content.includes('[Prefix State Updates]'), 'Turn 2 injects [Prefix State Updates] into Live Context');
        assert.ok(live2.content.includes('Turn: 3 | Mood: Calm | Affection: 42 -> Turn: 4 | Mood: Nervous | Affection: 45'),
            `Turn 2 delta captures CBS line update:\n${live2?.content}`);
        assert.ok(live2.content.includes('Inventory: Lantern -> Inventory: Lantern, Brass Key'),
            `Turn 2 delta captures inventory addition:\n${live2?.content}`);

        // 2) Whitespace / CRLF-only change keeps frozen baseline without emitting bogus [Prefix State Updates]
        const outWs = RP.injectTwoTierBlocks(makePrompt(sysWhitespace), staticCtx, liveCtx, { scopeKey: scopeKey117 });
        assert.strictEqual(outWs[0].content, sysTurn1, 'CRLF/whitespace-only variation preserves frozen baseline');
        const liveWs = outWs.find(m => String(m.content || '').startsWith('[LIBRA Live Context'));
        assert.ok(liveWs && !liveWs.content.includes('[Prefix State Updates]'), 'CRLF/whitespace-only change emits no bogus delta');

        // 3) Major edit (>15% diff) auto re-baselines cleanly
        const majorRewrite = `${baseHeader}\n` + 'Completely rewritten scenario setting and character background rules for Act 2. '.repeat(8);
        const outMajor = RP.injectTwoTierBlocks(makePrompt(majorRewrite), staticCtx, liveCtx, { scopeKey: scopeKey117 });
        assert.strictEqual(outMajor[0].content, majorRewrite, 'Major rewrite (>15% diff) auto re-baselines prefixSys[0]');
        const liveMajor = outMajor.find(m => String(m.content || '').startsWith('[LIBRA Live Context'));
        assert.ok(liveMajor && !liveMajor.content.includes('[Prefix State Updates]'), 'Re-baselined turn omits stale delta');

        // 4) pre-chat standalone keyword-only lorebook & inline system[0] keyword-only lorebook extraction
        const scopeKw = 'chat-117-kw';
        const kwStandaloneBody = 'Keyword Entry: The Obsidian Vault beneath the clocktower opens only when the twin chimes ring at midnight.';
        const kwInlineBody = 'Keyword Inline Lore: {{char}} hides an old silver locket inside the third drawer of the mahogany desk.';
        RP.setActiveLorebookSnippets([
            { comment: 'Static Lore', alwaysActive: true, enabled: true, content: 'Seri is an archivist working inside the Old Clocktower Library.' },
            { comment: 'Vault Lore', alwaysActive: false, enabled: true, content: kwStandaloneBody },
            { comment: 'Locket Lore', alwaysActive: false, enabled: true, content: kwInlineBody }
        ], { charName: 'Seri', userName: 'Alex' });
        const resolvedKwInline = kwInlineBody.replace(/\{\{char\}\}/g, 'Seri');

        // Turn A: without keyword lorebooks
        const outKwA = RP.injectTwoTierBlocks(makePrompt(sysTurn1), staticCtx, liveCtx, { scopeKey: scopeKw });
        assert.strictEqual(outKwA[0].content, sysTurn1);

        // Turn B: standalone pre-chat keyword lore (with cache_point) + inline keyword lore inside system[0] + small CBS tick
        const sysWithInlineKw = `${sysTurn2}\n\n${resolvedKwInline}`;
        const outKwB = RP.injectTwoTierBlocks(
            makePrompt(sysWithInlineKw, [{ role: 'system', content: kwStandaloneBody, cache_point: true }]),
            staticCtx,
            liveCtx,
            { scopeKey: scopeKw }
        );
        assert.strictEqual(outKwB[0].content, sysTurn1, 'prefixSys[0] stays byte-identical even with inline keyword lore + CBS tick');
        assert.strictEqual(outKwB[0].cache_point, true, 'cache_point propagated from extracted pre-chat keyword lorebook');
        const firstAsstKwIdx = outKwB.findIndex(m => m.role === 'assistant' && m.chatId === 'a0');
        const finalUserKwIdx = outKwB.findIndex(m => m.role === 'user' && m.chatId === 'u2');
        const standaloneExtractedIdx = outKwB.findIndex(m => String(m.content || '').includes('The Obsidian Vault'));
        const inlineExtractedIdx = outKwB.findIndex(m => String(m.content || '').includes('old silver locket'));
        assert.ok(standaloneExtractedIdx > firstAsstKwIdx && standaloneExtractedIdx < finalUserKwIdx,
            `standalone pre-chat keyword lore moved after chat body and before final user (${standaloneExtractedIdx} between ${firstAsstKwIdx} and ${finalUserKwIdx})`);
        assert.ok(inlineExtractedIdx > firstAsstKwIdx && inlineExtractedIdx < finalUserKwIdx,
            `inline keyword lore extracted from system[0] and placed before final user (${inlineExtractedIdx} between ${firstAsstKwIdx} and ${finalUserKwIdx})`);
        assert.strictEqual(outKwB[standaloneExtractedIdx].cache_point, undefined, 'extracted tail lorebook does not carry stale cache_point');

        // Turn C: keyword lorebooks deactivate -> prefixSys[0] remains byte-identical and extracted lore is gone
        const outKwC = RP.injectTwoTierBlocks(makePrompt(sysTurn2), staticCtx, liveCtx, { scopeKey: scopeKw });
        assert.strictEqual(outKwC[0].content, sysTurn1, 'prefixSys[0] remains frozen when keyword lorebooks deactivate');
        assert.strictEqual(outKwC.findIndex(m => String(m.content || '').includes('The Obsidian Vault')), -1);
        assert.strictEqual(outKwC.findIndex(m => String(m.content || '').includes('old silver locket')), -1);

        // 5) resetStaticPrefixLock clears prefixFreezeByChat & prefixCacheGuard: false disables guard
        RP.resetStaticPrefixLock(scopeKw);
        const outAfterReset = RP.injectTwoTierBlocks(makePrompt(sysTurn2), staticCtx, liveCtx, { scopeKey: scopeKw });
        assert.strictEqual(outAfterReset[0].content, sysTurn2, 'resetStaticPrefixLock clears prefix freeze baseline');

        await L.Config.update({ memory: { prefixCacheGuard: false } });
        const sysTurn3 = `${baseHeader}\nTurn: 5 | Mood: Alert | Affection: 48\nInventory: Lantern, Brass Key`;
        const outDisabled = RP.injectTwoTierBlocks(makePrompt(sysTurn3), staticCtx, liveCtx, { scopeKey: scopeKw });
        assert.strictEqual(outDisabled[0].content, sysTurn3, 'prefixCacheGuard: false passes prefixSys through unmodified');
        const liveDisabled = outDisabled.find(m => String(m.content || '').startsWith('[LIBRA Live Context'));
        assert.ok(liveDisabled && !liveDisabled.content.includes('[Prefix State Updates]'), 'prefixCacheGuard: false emits no [Prefix State Updates]');

        // 6) Anchored [STORY ARCS] episode window: adding EP8 keeps EP2..EP7 intact; block shift preserves favorite EP1
        const epStore = await L.DbMemoryEngine.loadChatStore('chat-117-arcs', 'chat-117-arcs');
        const mkEp117 = (seq, fav = false) => ({
            id: `ep117-${seq}`, seq, origin: 'live', turnIds: [`t117-${seq}`],
            startTurnIdx: seq, endTurnIdx: seq, timeRange: `2026-11-0${Math.min(9, seq)} 10:00`,
            favorite: fav,
            packet: { source: 'llm', s: `EP${seq} 아크 요약 문장입니다.`, loc: '서고', time: '오전', cast: ['세리'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] }
        });
        const arcRecs = [];
        for (let i = 1; i <= 10; i += 1) {
            arcRecs.push({
                id: `t117-${i}`, turnIdx: i, origin: 'live', cleanU: `u${i}`, cleanA: `a${i}`,
                packet: { source: 'llm', s: `T${i} 요약`, loc: '서고', time: '오전', cast: ['세리'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] }
            });
        }
        epStore.recordsById = new Map(arcRecs.map(r => [r.id, r]));
        epStore.manifest.activeChain = arcRecs.map(r => r.id);
        epStore.episodesById = new Map([1, 2, 3, 4, 5, 6, 7].map(s => [`ep117-${s}`, mkEp117(s, s === 1)]));
        const cfgArc = { ...L._internal.CORE_CONFIG, memory: { ...L._internal.CORE_CONFIG.memory, resumMaxRecall: 5, excludeRecentTurns: 0 } };
        const recArc7 = await L.DbMemoryEngine.buildRecallContext(epStore, [{ role: 'user', content: '다음 질문' }], { cfg: cfgArc, resumMaxRecall: 5, excludeRecentTurns: 0 });
        epStore.episodesById.set('ep117-8', mkEp117(8, false));
        const recArc8 = await L.DbMemoryEngine.buildRecallContext(epStore, [{ role: 'user', content: '다음 질문' }], { cfg: cfgArc, resumMaxRecall: 5, excludeRecentTurns: 0 });
        assert.ok(recArc8.staticBlock.startsWith(recArc7.staticBlock), 'adding EP8 appends without dropping EP2 from [STORY ARCS]');
        assert.ok(recArc8.staticBlock.includes('[EP2') && recArc8.staticBlock.includes('[EP8'), 'EP2 and EP8 both present during anchored block growth');
        epStore.episodesById.set('ep117-9', mkEp117(9, false));
        epStore.episodesById.set('ep117-10', mkEp117(10, false));
        const recArc10 = await L.DbMemoryEngine.buildRecallContext(epStore, [{ role: 'user', content: '다음 질문' }], { cfg: cfgArc, resumMaxRecall: 5, excludeRecentTurns: 0 });
        assert.ok(recArc10.staticBlock.includes('[EP1') && recArc10.staticBlock.includes('[EP10') && !recArc10.staticBlock.includes('[EP2'),
            `anchored block shift drops EP2..EP5 together while preserving favorite EP1:\n${recArc10.staticBlock}`);

        // 7) Static Prefix Lock persists across plugin reload & default TTL is 1800s
        const host2 = configuredHost();
        host2.mockChar.chats[0].message = [
            { role: 'user', chatId: 'u117-1', data: '서고 문을 연다.' },
            { role: 'char', chatId: 'a117-1', data: '세리가 등불을 든다.' },
            { role: 'user', chatId: 'u117-2', data: '일지를 펼친다.' }
        ];
        const L1 = await bootCore(host2);
        assert.strictEqual(L1._internal.CORE_CONFIG.memory.contextCutterCacheTtlSec, 1800, 'default cache TTL raised to 1800s');
        await L1.Memory.syncNow({ forceAll: true, excludeRecentTurns: 0 });
        const scope2 = await L1.Memory.resolveScope(false);
        const store2 = await L1.DbMemoryEngine.loadChatStore(scope2.chatKey, scope2.rawScopeId);
        const firstActiveId = L1.DbMemoryEngine.getActiveRecords(store2)[0]?.id || 't1';
        store2.episodesById.set('ep-persist-1', {
            id: 'ep-persist-1', seq: 1, origin: 'live', turnIds: [firstActiveId],
            startTurnIdx: 1, endTurnIdx: 1, timeRange: '2026-11-08 10:00', favorite: false,
            packet: { source: 'llm', s: '초기 아크 기록입니다.', loc: '서고', time: '오전', cast: ['세리'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] }
        });
        store2.episodesDirty = true;
        await L1.DbMemoryEngine.saveChatStore(store2, scope2.label);

        const sysReload1 = `${baseHeader}\nTurn: 1 | Mood: Calm`;
        const sysReload2 = `${baseHeader}\nTurn: 2 | Mood: Tense`;
        const baseReq2 = [
            { role: 'system', content: sysReload1 },
            { role: 'user', memo: 'u117-1', content: '서고 문을 연다.' },
            { role: 'assistant', memo: 'a117-1', content: '세리가 등불을 든다.' },
            { role: 'user', memo: 'u117-2', content: '일지를 펼친다.' }
        ];
        const beforeReloadOut = await host2.runBeforeRequest(baseReq2, 'model');
        const staticBefore = beforeReloadOut.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '';
        assert.ok(staticBefore.includes('초기 아크 기록입니다.'), 'initial Static Context locked before reload');
        await waitFor(() => host2.storageMap.has('libra:core:static-prefix-locks:v1') && host2.storageMap.has('libra:core:prefix-freeze:v1'), 2000, 'static prefix lock & prefix freeze persisted to pluginStorage');

        await host2.unload(CORE_NAME);
        const L2 = await bootCore(host2);
        const store2After = await L2.DbMemoryEngine.loadChatStore(scope2.chatKey, scope2.rawScopeId);
        store2After.episodesById.set('ep-persist-2', {
            id: 'ep-persist-2', seq: 2, origin: 'live', turnIds: [firstActiveId],
            startTurnIdx: 1, endTurnIdx: 1, timeRange: '2026-11-08 11:00', favorite: false,
            packet: { source: 'llm', s: '리로드 후 추가된 새 아크입니다.', loc: '서고', time: '오전', cast: ['세리'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] }
        });
        store2After.episodesDirty = true;
        await L2.DbMemoryEngine.saveChatStore(store2After, scope2.label);

        const baseReq2After = [
            { role: 'system', content: sysReload2 },
            { role: 'user', memo: 'u117-1', content: '서고 문을 연다.' },
            { role: 'assistant', memo: 'a117-1', content: '세리가 등불을 든다.' },
            { role: 'user', memo: 'u117-2', content: '일지를 펼친다.' }
        ];
        const afterReloadOut = await host2.runBeforeRequest(baseReq2After, 'model');
        const staticAfter = afterReloadOut.find(m => String(m.content || '').startsWith('[LIBRA Static Context'))?.content || '';
        const liveAfter = afterReloadOut.find(m => String(m.content || '').startsWith('[LIBRA Live Context'))?.content || '';
        assert.strictEqual(afterReloadOut[0].content, sysReload1, 'prefixFreezeByChat restored across plugin reload');
        assert.strictEqual(staticAfter, staticBefore, 'Static Prefix Lock restored across plugin reload');
        assert.ok(liveAfter.includes('[Prefix State Updates]') && liveAfter.includes('Turn: 1 | Mood: Calm -> Turn: 2 | Mood: Tense'),
            `prefix delta emitted after reload:\n${liveAfter}`);
        assert.ok(liveAfter.includes('[Archive Updates]') && liveAfter.includes('리로드 후 추가된 새 아크입니다.'),
            `new episode emitted into [Archive Updates] after reload:\n${liveAfter}`);

        // 8) Zone 2 SSOT sanitization: evicts mid-history role='user' depth lorebook with memo / unmatched text
        await L.Config.update({ memory: { prefixCacheGuard: true } });
        const chatIdSet8 = new Set(['c8-u1', 'c8-a1', 'c8-u2', 'c8-a2']);
        const kwDepthText = "Seryeong's Sexual Profile: completely unmatched or memo-tagged user-role depth lore.";
        const customDepthText = 'Unmatched user-role depth rule injected by custom module at depth 4.';
        const buildZone2Msgs = (includeLore) => [
            { role: 'system', content: baseHeader },
            { role: 'assistant', content: '첫 인사말입니다.' },
            { role: 'user', removable: true, memo: 'c8-u1', content: '첫 질문입니다.' },
            { role: 'assistant', removable: true, memo: 'c8-a1', content: '첫 대답입니다.' },
            ...(includeLore ? [
                { role: 'user', memo: 'lorebook', content: kwDepthText },
                { role: 'user', memo: 'depth_custom', content: customDepthText }
            ] : []),
            { role: 'user', removable: true, memo: 'c8-u2', content: '둘째 질문입니다.' },
            { role: 'assistant', removable: true, memo: 'c8-a2', content: '둘째 대답입니다.' },
            { role: 'user', content: '방금 입력한 마지막 유저 발화입니다.' }
        ];
        const z2Opts = { scopeKey: 'chat-117-z2', chatIdSet: chatIdSet8, lastUserText: '방금 입력한 마지막 유저 발화입니다.' };
        const z2OutA = RP.injectTwoTierBlocks(buildZone2Msgs(true), staticCtx, liveCtx, z2Opts);
        // Run a second time with lore still active to ensure neither role='user' lorebook gets falsely hoisted into Zone 1
        const z2OutA2 = RP.injectTwoTierBlocks(buildZone2Msgs(true), staticCtx, liveCtx, z2Opts);
        const z2OutB = RP.injectTwoTierBlocks(buildZone2Msgs(false), staticCtx, liveCtx, z2Opts);

        const a2IdxA = z2OutA2.findIndex(m => m.memo === 'c8-a2');
        const finalUIdxA = z2OutA2.findIndex(m => m.content === '방금 입력한 마지막 유저 발화입니다.');
        const kwIdxA = z2OutA2.findIndex(m => m.content === kwDepthText);
        const customIdxA = z2OutA2.findIndex(m => m.content === customDepthText);
        assert.ok(kwIdxA > a2IdxA && kwIdxA < finalUIdxA && z2OutA2[kwIdxA].role === 'system',
            `memo-tagged role=user lorebook evicted from Zone 2 to tail before final user (${kwIdxA} between ${a2IdxA} and ${finalUIdxA})`);
        assert.ok(customIdxA > a2IdxA && customIdxA < finalUIdxA && z2OutA2[customIdxA].role === 'system',
            `unmatched role=user depth message evicted from Zone 2 to tail before final user (${customIdxA} between ${a2IdxA} and ${finalUIdxA})`);
        assert.ok(z2OutA.findIndex(m => m.content === kwDepthText) > z2OutA.findIndex(m => m.memo === 'c8-a2'));

        const a2IdxB = z2OutB.findIndex(m => m.memo === 'c8-a2');
        assert.strictEqual(a2IdxB, a2IdxA, 'Zone 1 + Zone 2 indices stay identical when mid-history depth lore deactivates');
        for (let i = 0; i <= a2IdxA; i += 1) {
            assert.strictEqual(z2OutB[i].role, z2OutA2[i].role, `Zone 1+2 #${i} role byte-identical`);
            assert.strictEqual(z2OutB[i].content, z2OutA2[i].content, `Zone 1+2 #${i} content byte-identical`);
        }

        // 9) Turn-Anchor Ledger: large keyword lorebook & post-chat rule pin at first-seen turn, replay without shift,
        //    emit [Lorebook State Updates] on deactivation, handle volatility & rewind, persist across reload, and honor reset/off
        await L.Config.update({ memory: { prefixCacheGuard: true } });
        const taStorageMap = new Map();
        const makeTaHost = () => {
            const h = configuredHost();
            h.storageMap = taStorageMap;
            h.dbState = {
                ...(h.dbState || {}),
                chats: [[{
                    id: 'chat-117-ta',
                    note: '',
                    message: [
                        { role: 'char', data: '첫 인사말입니다.', chatId: 'ta-a0' },
                        { role: 'user', data: '첫 질문입니다.', chatId: 'ta-u1' },
                        { role: 'char', data: '첫 대답입니다.', chatId: 'ta-a1' },
                        { role: 'user', data: '세령의 방을 살핀다.', chatId: 'ta-u2' },
                        { role: 'char', data: '책상 위 일기장이 보였다.', chatId: 'ta-a2' },
                        { role: 'user', data: '창문을 연다.', chatId: 'ta-u3' },
                        { role: 'char', data: '차가운 바람이 불어왔다.', chatId: 'ta-a3' },
                        { role: 'user', data: '서랍을 확인한다.', chatId: 'ta-u4' }
                    ]
                }]]
            };
            return h;
        };
        const hostTA1 = makeTaHost();
        const LTA1 = await bootCore(hostTA1);
        const RPTA1 = LTA1._internal.RequestPipeline;
        const taKeywordLore = (`> [Seryeong Night Archive]\n` + 'Archived detail about the rooftop conservatory and midnight curfew rules. '.repeat(6)).trim();
        const taPostRule = (`[Post-Chat Continuity Guidance]\n` + 'Maintain calm nocturnal pacing, sensory acoustics, and consistent prop locations. '.repeat(6)).trim();
        const taVolatileRule = (ver) => (`[Dynamic Mood Tracker]\nRule line version ${ver}. ` + 'Standard guidance filler text. '.repeat(12)).trim();
        assert.ok(taKeywordLore.length >= 300 && taPostRule.length >= 300 && taVolatileRule('v1').length >= 300);

        RPTA1.setActiveLorebookSnippets([
            { comment: 'Seryeong Night Archive', alwaysActive: false, enabled: true, content: taKeywordLore }
        ]);
        const taChatIds = new Set(['ta-u1', 'ta-a1', 'ta-u2', 'ta-a2', 'ta-u3', 'ta-a3', 'ta-u4']);
        const taOpts = { scopeKey: 'chat-117-ta', chatIdSet: taChatIds };
        const buildTaPrompt = (maxTurn, { includeLore = true, includeRule = true, volatileVer = '' } = {}) => {
            const msgs = [
                { role: 'system', content: baseHeader },
                { role: 'assistant', content: '첫 인사말입니다.' },
                { role: 'user', removable: true, memo: 'ta-u1', content: '첫 질문입니다.' },
                { role: 'assistant', removable: true, memo: 'ta-a1', content: '첫 대답입니다.' }
            ];
            if (maxTurn >= 2) {
                msgs.push({ role: 'user', removable: true, memo: 'ta-u2', content: '세령의 방을 살핀다.' });
                if (maxTurn >= 3) msgs.push({ role: 'assistant', removable: true, memo: 'ta-a2', content: '책상 위 일기장이 보였다.' });
            }
            if (maxTurn >= 3) {
                msgs.push({ role: 'user', removable: true, memo: 'ta-u3', content: '창문을 연다.' });
                if (maxTurn >= 4) msgs.push({ role: 'assistant', removable: true, memo: 'ta-a3', content: '차가운 바람이 불어왔다.' });
            }
            if (maxTurn >= 4) {
                msgs.push({ role: 'user', removable: true, memo: 'ta-u4', content: '서랍을 확인한다.' });
            }
            const preFinalIdx = msgs.length - 1;
            const injected = [];
            if (includeLore) injected.push({ role: 'system', content: taKeywordLore });
            if (volatileVer) injected.push({ role: 'system', content: taVolatileRule(volatileVer) });
            if (injected.length) msgs.splice(preFinalIdx, 0, ...injected);
            if (includeRule) msgs.push({ role: 'system', content: taPostRule });
            return msgs;
        };

        // Turn 1 (u2 is final): both taKeywordLore & taPostRule pin at ta-u2
        const taOut1 = RPTA1.injectTwoTierBlocks(buildTaPrompt(2), staticCtx, liveCtx, taOpts);
        const taLoreIdx1 = taOut1.findIndex(m => m.content === taKeywordLore);
        const taRuleIdx1 = taOut1.findIndex(m => m.content === taPostRule);
        const taU2Idx1 = taOut1.findIndex(m => m.memo === 'ta-u2');
        assert.ok(taLoreIdx1 > 0 && taLoreIdx1 < taU2Idx1 && taRuleIdx1 > 0 && taRuleIdx1 < taU2Idx1,
            `T1 pins both lorebook (${taLoreIdx1}) and rule (${taRuleIdx1}) before ta-u2 (${taU2Idx1})`);

        // Turn 2 (u3 is final): both replay at exact T1 indices before ta-u2, single copy each, prefix identical through both
        const taOut2 = RPTA1.injectTwoTierBlocks(buildTaPrompt(3, { volatileVer: 'v1' }), staticCtx, liveCtx, taOpts);
        assert.strictEqual(taOut2.findIndex(m => m.content === taKeywordLore), taLoreIdx1, 'T2 lorebook replays at exact T1 index');
        assert.strictEqual(taOut2.findIndex(m => m.content === taPostRule), taRuleIdx1, 'T2 post-rule replays at exact T1 index');
        assert.strictEqual(taOut2.filter(m => m.content === taKeywordLore).length, 1, 'T2 lorebook deduped');
        assert.strictEqual(taOut2.filter(m => m.content === taPostRule).length, 1, 'T2 post-rule deduped');
        const taPrefixEnd1 = Math.max(taLoreIdx1, taRuleIdx1);
        for (let i = 0; i <= taPrefixEnd1; i += 1) {
            assert.strictEqual(taOut2[i].role, taOut1[i].role, `TA T2 prefix #${i} role identical`);
            assert.strictEqual(taOut2[i].content, taOut1[i].content, `TA T2 prefix #${i} content identical`);
        }

        // Turn 3 (lorebook deactivates, volatile mutates to v2 -> 1st mutation stays tail while pinned v1 stays untouched;
        // Turn 4 mutates to v3 -> marks slot volatile)
        const taOut3 = RPTA1.injectTwoTierBlocks(buildTaPrompt(4, { includeLore: false, includeRule: true, volatileVer: 'v2' }), staticCtx, liveCtx, taOpts);
        assert.strictEqual(taOut3.findIndex(m => m.content === taKeywordLore), taLoreIdx1, 'T3 deactivated lorebook stays pinned at T1 index');
        const taA2Idx3 = taOut3.findIndex(m => m.memo === 'ta-a2');
        for (let i = 0; i <= taA2Idx3; i += 1) {
            assert.strictEqual(taOut3[i].role, taOut2[i].role, `TA T3 prefix #${i} role identical through ta-a2`);
            assert.strictEqual(taOut3[i].content, taOut2[i].content, `TA T3 prefix #${i} content identical through ta-a2`);
        }
        const taLive3 = taOut3.find(m => String(m.content || '').startsWith('[LIBRA Live Context'));
        assert.ok(taLive3 && taLive3.content.includes('[Lorebook State Updates]') && taLive3.content.includes('Seryeong Night Archive'),
            `T3 emits [Lorebook State Updates] notice:\n${taLive3?.content}`);
        const taU3Idx3 = taOut3.findIndex(m => m.memo === 'ta-u3');
        const taV1Idx3 = taOut3.findIndex(m => m.content === taVolatileRule('v1'));
        const taV2Idx3 = taOut3.findIndex(m => m.content === taVolatileRule('v2'));
        assert.ok(taV1Idx3 > taA2Idx3 && taV1Idx3 < taU3Idx3, 'pinned v1 stays untouched at ta-u3 anchor');
        assert.ok(taV2Idx3 > taU3Idx3 && taV2Idx3 < taOut3.findIndex(m => m.memo === 'ta-u4'), 'mutated v2 routed to tail');

        // Persist across plugin reload (ta-u2, ta-u3 anchored entries survive reboot)
        await RPTA1.persistTurnAnchorLedger?.();
        const hostTA2 = makeTaHost();
        const LTA2 = await bootCore(hostTA2);
        const RPTA2 = LTA2._internal.RequestPipeline;
        await RPTA2.ensureTurnAnchorLedgerLoaded?.();
        RPTA2.setActiveLorebookSnippets([
            { comment: 'Seryeong Night Archive', alwaysActive: false, enabled: true, content: taKeywordLore }
        ]);
        const taOutReload = RPTA2.injectTwoTierBlocks(buildTaPrompt(4, { includeLore: true, includeRule: true, volatileVer: 'v3' }), staticCtx, liveCtx, taOpts);
        assert.strictEqual(taOutReload.findIndex(m => m.content === taKeywordLore), taLoreIdx1, 'Reloaded Turn-Anchor Ledger replays pinned lorebook at exact T1 index');
        assert.strictEqual(taOutReload.findIndex(m => m.content === taPostRule), taRuleIdx1, 'Reloaded Turn-Anchor Ledger replays pinned rule at exact T1 index');

        // Rewind cleanup: dropping ta-u2 from chat evicts its anchored entries cleanly
        const rewindMsgs = [
            { role: 'system', content: baseHeader },
            { role: 'assistant', content: '첫 인사말입니다.' },
            { role: 'user', removable: true, memo: 'ta-u1', content: '첫 질문입니다.' },
            { role: 'assistant', removable: true, memo: 'ta-a1', content: '첫 대답입니다.' },
            { role: 'user', removable: true, memo: 'ta-u2-alt', content: '완전히 다른 분기 질문입니다.' }
        ];
        const rewindOut = RPTA2.injectTwoTierBlocks(rewindMsgs, staticCtx, liveCtx, taOpts);
        assert.strictEqual(rewindOut.findIndex(m => m.content === taKeywordLore), -1, 'Rewind evicts vanished ta-u2 lorebook anchor');
        assert.strictEqual(rewindOut.findIndex(m => m.content === taPostRule), -1, 'Rewind evicts vanished ta-u2 rule anchor');

        // prefixCacheGuard: false disables turn-anchoring; resetStaticPrefixLock clears turnAnchorLedgerByChat
        RPTA2.injectTwoTierBlocks(buildTaPrompt(2), staticCtx, liveCtx, taOpts);
        await LTA2.Config.update({ memory: { prefixCacheGuard: false } });
        const taOffOut = RPTA2.injectTwoTierBlocks(buildTaPrompt(3, { includeLore: true, includeRule: false }), staticCtx, liveCtx, taOpts);
        assert.ok(taOffOut.findIndex(m => m.content === taKeywordLore) > taOffOut.findIndex(m => m.memo === 'ta-a2'),
            'prefixCacheGuard: false disables turn-anchor replay');
        await LTA2.Config.update({ memory: { prefixCacheGuard: true } });
        RPTA2.resetStaticPrefixLock('chat-117-ta');
        const taAfterReset = RPTA2.injectTwoTierBlocks(buildTaPrompt(3, { includeLore: false, includeRule: false }), staticCtx, liveCtx, taOpts);
        assert.strictEqual(taAfterReset.findIndex(m => m.content === taKeywordLore), -1, 'resetStaticPrefixLock clears turnAnchorLedgerByChat');

        // 10) Large static rule block mentioning <statusdata> / Currently: pins immediately while short <sr-status>/now: trailer stays tail;
        //     80-299 char small static block waits for a 2nd distinct turn (not same-turn reroll) before pinning
        const smallOpts = { scopeKey: 'chat-117-ta-small', chatIdSet: taChatIds };
        const largeStatusRule = (`[Status Tag Documentation]\nCurrently: keep narrative prose grounded before emitting <statusdata> HUD fields at the end. ` + 'Static formatting rule detail line. '.repeat(7)).trim();
        const shortDynTrailer = '[Live Status Trailer]\nCurrently: rainy balcony scene.\n<sr-status time="15:00" />';
        const smallStaticRule = '[Concise Style Reminder]\nUse sensory verbs, keep dialogue natural, and avoid repetitive stage directions across paragraphs.';
        assert.ok(largeStatusRule.length >= 300 && shortDynTrailer.length < 300 && smallStaticRule.length >= 80 && smallStaticRule.length < 200);
        const withSmallExtras = (maxTurn) => {
            const base = buildTaPrompt(maxTurn, { includeLore: false, includeRule: false });
            base.splice(base.length - 1, 0,
                { role: 'system', content: largeStatusRule },
                { role: 'system', content: shortDynTrailer },
                { role: 'system', content: smallStaticRule }
            );
            return base;
        };
        const smOut1 = RPTA2.injectTwoTierBlocks(withSmallExtras(2), staticCtx, liveCtx, smallOpts);
        const smReroll = RPTA2.injectTwoTierBlocks(withSmallExtras(2), staticCtx, liveCtx, smallOpts);
        const docIdx1 = smOut1.findIndex(m => m.content === largeStatusRule);
        const u2IdxSm1 = smOut1.findIndex(m => m.memo === 'ta-u2');
        assert.ok(docIdx1 > 0 && docIdx1 < u2IdxSm1, `large static rule mentioning <statusdata>/Currently: pins on Turn 1 (${docIdx1} < ${u2IdxSm1})`);
        assert.strictEqual(smReroll.findIndex(m => m.content === largeStatusRule), docIdx1, 'same-turn reroll keeps pinned rule at same index');

        // Turn 2 (ta-u3): smallStaticRule promotes on 2nd distinct turn; shortDynTrailer never promotes
        const smOut2 = RPTA2.injectTwoTierBlocks(withSmallExtras(3), staticCtx, liveCtx, smallOpts);
        assert.strictEqual(smOut2.findIndex(m => m.content === largeStatusRule), docIdx1, 'Turn 2 replays large static rule at Turn 1 index');
        const smallIdx2 = smOut2.findIndex(m => m.content === smallStaticRule);
        const u3IdxSm2 = smOut2.findIndex(m => m.memo === 'ta-u3');
        assert.ok(smallIdx2 > smOut2.findIndex(m => m.memo === 'ta-a2') && smallIdx2 < u3IdxSm2,
            `80-299 char static rule promotes on Turn 2 before ta-u3 (${smallIdx2} < ${u3IdxSm2})`);
        assert.ok(smOut2.findIndex(m => m.content === shortDynTrailer) > smOut2.findIndex(m => m.memo === 'ta-a2')
            && smOut2.findIndex(m => m.content === shortDynTrailer) < u3IdxSm2,
            'short <300 char trailer with <sr-status>/Currently: stays at tail on Turn 2');

        // Turn 3 (ta-u4): smallStaticRule stays pinned at exact Turn 2 index (does not shift after ta-a3), shortDynTrailer shifts to tail
        const smOut3 = RPTA2.injectTwoTierBlocks(withSmallExtras(4), staticCtx, liveCtx, smallOpts);
        assert.strictEqual(smOut3.findIndex(m => m.content === smallStaticRule), smallIdx2, 'Turn 3 replays promoted small static rule at Turn 2 index without shift');
        assert.ok(smOut3.findIndex(m => m.content === shortDynTrailer) > smOut3.findIndex(m => m.memo === 'ta-a3'),
            'short dynamic trailer continues floating at tail on Turn 3');

        // 11) contextCutterMaxTokens default 80000 + budgetUpgradedV3 migration + seenTailByHash reload persistence
        assert.strictEqual(L._internal.CORE_CONFIG.memory.contextCutterMaxTokens, 80000, 'default contextCutterMaxTokens is 80000');

        const legacyCutHost = configuredHost();
        legacyCutHost.storageMap.set('LIBRA_Core_Config_v4', JSON.stringify({
            useLLM: true,
            memory: { enabled: true, contextCutterMaxTokens: 40000 },
            setup: { completed: true, budgetUpgradedV1: true, budgetUpgradedV2: true }
        }));
        const LLegacyCut = await bootCore(legacyCutHost);
        assert.strictEqual(LLegacyCut._internal.CORE_CONFIG.memory.contextCutterMaxTokens, 80000, 'legacy 40000 auto-upgrades to 80000 via budgetUpgradedV3');
        assert.strictEqual(LLegacyCut._internal.CORE_CONFIG.setup.budgetUpgradedV3, true, 'budgetUpgradedV3 marked true after upgrade');

        const customCutHost = configuredHost();
        customCutHost.storageMap.set('LIBRA_Core_Config_v4', JSON.stringify({
            useLLM: true,
            memory: { enabled: true, contextCutterMaxTokens: 55000 },
            setup: { completed: true, budgetUpgradedV1: true, budgetUpgradedV2: true }
        }));
        const LCustomCut = await bootCore(customCutHost);
        assert.strictEqual(LCustomCut._internal.CORE_CONFIG.memory.contextCutterMaxTokens, 55000, 'custom non-40000 contextCutterMaxTokens preserved');

        const optedCutHost = configuredHost();
        optedCutHost.storageMap.set('LIBRA_Core_Config_v4', JSON.stringify({
            useLLM: true,
            memory: { enabled: true, contextCutterMaxTokens: 40000 },
            setup: { completed: true, budgetUpgradedV1: true, budgetUpgradedV2: true, budgetUpgradedV3: true }
        }));
        const LOptedCut = await bootCore(optedCutHost);
        assert.strictEqual(LOptedCut._internal.CORE_CONFIG.memory.contextCutterMaxTokens, 40000, 'explicit 40000 preserved when budgetUpgradedV3 is already true');

        // seenTailByHash reload persistence with empty entries array
        const seenStorageMap = new Map();
        const mkSeenHost = () => {
            const h = configuredHost();
            h.storageMap = seenStorageMap;
            return h;
        };
        const smallSeenOnly = '[Reload Small Rule]\nKeep ambient environmental descriptions tactile and grounded across scenes without repeating recent adjectives.';
        const seenOpts = { scopeKey: 'chat-117-seen-reload', chatIdSet: taChatIds };
        const buildSeenOnlyPrompt = (maxTurn) => {
            const base = buildTaPrompt(maxTurn, { includeLore: false, includeRule: false });
            base.splice(base.length - 1, 0, { role: 'system', content: smallSeenOnly });
            return base;
        };
        const hSeen1 = mkSeenHost();
        const LSeen1 = await bootCore(hSeen1);
        const RPSeen1 = LSeen1._internal.RequestPipeline;
        const sOut1 = RPSeen1.injectTwoTierBlocks(buildSeenOnlyPrompt(2), staticCtx, liveCtx, seenOpts);
        assert.ok(sOut1.findIndex(m => m.content === smallSeenOnly) < sOut1.findIndex(m => m.memo === 'ta-u2'));
        await RPSeen1.persistTurnAnchorLedger();

        const hSeen2 = mkSeenHost();
        const LSeen2 = await bootCore(hSeen2);
        const RPSeen2 = LSeen2._internal.RequestPipeline;
        await RPSeen2.ensureTurnAnchorLedgerLoaded();
        const sOut2 = RPSeen2.injectTwoTierBlocks(buildSeenOnlyPrompt(3), staticCtx, liveCtx, seenOpts);
        const sIdx2 = sOut2.findIndex(m => m.content === smallSeenOnly);
        const sOut3 = RPSeen2.injectTwoTierBlocks(buildSeenOnlyPrompt(4), staticCtx, liveCtx, seenOpts);
        assert.strictEqual(sOut3.findIndex(m => m.content === smallSeenOnly), sIdx2,
            'seenTailByHash persisted across reload with empty entries promotes small block on Turn 2 and pins at exact index on Turn 3');

        assert.strictEqual(hostTA1.errors.length, 0, JSON.stringify(hostTA1.errors.slice(0, 3)));
        assert.strictEqual(hostTA2.errors.length, 0, JSON.stringify(hostTA2.errors.slice(0, 3)));

        assert.strictEqual(host2.errors.length, 0, JSON.stringify(host2.errors.slice(0, 3)));
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('118. Multi-dimensional character anti-one-pattern: Entity Core innerTension/stale expiry/de-caricatured Body Behavior/stagnation readings & Story Author/Director role-inversion guard + variety alert', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(STORY);
        await waitFor(() => ['libra.entity.core', 'libra.story.author'].every(id => linkedIds(host).includes(id)), 6000, 'entity & story author linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        await kernelOf(host).updateSettings('libra.story.author', { planInterval: 1, useAI: true });
        await saApi.whenIdle(10000);

        const scope = await L.Memory.resolveScope(false);
        const chatKey = String(scope?.rawScopeId || 'chat-main-01');
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, chatKey);

        // 1) Entity Core: innerTension parsed + rendered, stale unpinned psyche/persona/goals expired (>16/>20 turns) while pinned preserved,
        //    de-caricatured Body Behavior, and 3-turn reaction/motif stagnation readings
        const staleGoalsTurn = {
            id: 't118-1',
            turnIdx: 1,
            origin: 'live',
            rawU: '홍대 케이크 약속 어떡해?',
            rawA: '세령은 무표정한 얼굴로 "오늘 여섯 시 케이크는 혼자 찾을게요."라고 말하고 담요 끝을 잡았다. 문틈으로 센서등 빛이 들어왔고 손목에 찬 공기가 스쳤다.',
            cleanU: '홍대 케이크 약속 어떡해?',
            cleanA: '세령은 무표정한 얼굴로 "오늘 여섯 시 케이크는 혼자 찾을게요."라고 말하고 담요 끝을 잡았다. 문틈으로 센서등 빛이 들어왔고 손목에 찬 공기가 스쳤다.',
            packet: {
                s: 'T1에서 세령이 케이크와 홍대 외출을 취소했다.',
                loc: '1302호 거실',
                cast: ['유세령'],
                axes: {
                    E: [
                        { key: '유세령.성별', text: '여성' },
                        { key: '유세령.목표', text: '18:00 케이크를 혼자 수령하기' }
                    ]
                },
                resolved: []
            }
        };
        const mkStagnantTurn = (idx) => {
            const text = `세령은 무표정한 얼굴로 입을 다물었다. 목이 잠겼다. "조건이 바뀐 거잖아요. 대신 순서를 바꾸죠. 그러면 벗을게요." 문틈으로 복도 센서등 빛이 타일 위로 흔들렸고, 손목의 붉은 띠가 벽지에 스쳤다.`;
            return {
                id: `t118-${idx}`,
                turnIdx: idx,
                origin: 'live',
                rawU: `유저 압박 ${idx}`,
                rawA: text,
                cleanU: `유저 압박 ${idx}`,
                cleanA: text,
                packet: {
                    s: `T${idx}에서 세령이 문틈 센서등을 의식하며 조건 협상을 반복했다.`,
                    loc: '1302호 거실',
                    cast: ['유세령'],
                    axes: {
                        E: [
                            { key: '유세령.성별', text: '여성' },
                            { key: '유세령.목표', text: idx === 23 ? '문밖 인기척의 정체 확인하기' : '버티기' }
                        ]
                    },
                    resolved: []
                }
            };
        };
        const turns118 = [staleGoalsTurn, mkStagnantTurn(21), mkStagnantTurn(22), mkStagnantTurn(23)];
        store.recordsById = new Map(turns118.map(t => [t.id, t]));
        store.manifest.chunkIds = [0];
        store.manifest.recordToChunk = Object.fromEntries(turns118.map(t => [t.id, 0]));
        store.manifest.activeChain = turns118.map(t => t.id);
        store.manifest.lastSceneHead = { id: 't118-23', turnIdx: 23, s: turns118[3].packet.s, loc: '1302호 거실', time: '22:54', cast: ['유세령'] };
        await L.DbMemoryEngine.saveChatStore(store, scope.label);

        await ecApi.analyzeTurnNow({ scopeId: chatKey, turn: staleGoalsTurn });
        const prevReply = host.llmReply;
        host.llmReply = (sys, body) => {
            if (String(sys || '').includes('LIBRA Entity Core')) {
                return JSON.stringify({
                    entities: [{
                        name: '유세령',
                        gender: 'female',
                        coreMind: '자기 경계와 자존심을 스스로 결정하려는 성향',
                        selfNarrative: '쉽게 흔들리지 않으려 하지만 내면은 계속 균열이 난다',
                        psyche: '초기 정적 심리 (T1 화석)',
                        persona: '담요 끝을 쥔 초기 가면 (T1 화석)',
                        innerTension: '차갑게 거리를 재는 계산과 한 달 버팀 끝에 터질 듯한 날 선 조소 사이의 균열',
                        goals: ['오래된 T1 케이크 목표'],
                        continuityLocks: [],
                        voice: '짧고 직설적이며 때로 비꼬는 말투'
                    }]
                });
            }
            if (String((body?.messages || []).map(m => m?.content || '').join('\n')).includes('[STAGE: LIBRA Story Author]')) {
                return JSON.stringify({
                    currentArc: '교착', narrativeGoal: '대응 전환', scenePhase: 'escalation',
                    activeTensions: ['문밖 인기척'], primaryTension: '협상 교착', openQuestions: ['문밖 존재'],
                    payoffCandidates: ['문밖 소리'], recommendedBeatType: 'confrontation',
                    nextBeats: ['유세령이 예상 밖의 반응을 보인다'], beatReason: '변주', escalationDelta: 1,
                    guardrails: ['유세령의 감정을 대신 결정하지 않는다', '푸딩의 동선만 조정하고 선택을 존중한다'],
                    doNotResolveYet: [], relationStateSignals: [], environmentPressures: [],
                    focusCharacters: ['유세령'], recentDecisions: [], userIntentAlignment: '진행'
                });
            }
            if (String((body?.messages || []).map(m => m?.content || '').join('\n')).includes('[STAGE: LIBRA Director]')) {
                return JSON.stringify({
                    sceneMandate: '세령이 틀에 박힌 협상 대신 날 선 변주를 보인다', executionMode: 'forceful',
                    beatTypeToExecute: 'confrontation', requiredOutcomes: ['세령이 새 수를 던진다'],
                    forbiddenMoves: [
                        '세령의 동의·감정·신체 반응을 대신 결정하거나 서술하지 않는다',
                        '푸딩의 감정을 대신 결정하지 않는다'
                    ],
                    emphasis: [],
                    stagingInstructions: [
                        '세령의 위치는 현관 쪽을 향해 서 있는 것으로 고정하고, 그 앞을 막거나 지나가는 푸딩의 동선만 조정한다.',
                        '찬 공기가 문틈으로 계속 들어오는 감각을 반복 모티프로 쓴다.',
                        '세령이 문고리 옆 벽에서 한 발 비켜서며 무게중심을 바꾼다.'
                    ],
                    dialogueInstructions: [],
                    pacingInstructions: [
                        '두드림 → 푸딩의 경직 → 푸딩의 비트는 발언 → 푸딩의 다음 행동으로 닫는다.',
                        '세령의 짧은 비꼼 뒤 침묵을 둔다.'
                    ],
                    continuityLocks: [], authorPlanInputs: [], targetPacing: 'varied', pressureLevel: 'high',
                    focusCharacters: ['유세령'], endingRequirement: '여운을 남긴다'
                });
            }
            return prevReply ? prevReply(sys, body) : null;
        };

        // Run Entity Core AI profile at T1, then advance 3 consecutive stagnant turns (T21, T22, T23)
        await ecApi.analyze(chatKey);
        for (const t of [mkStagnantTurn(21), mkStagnantTurn(22), mkStagnantTurn(23)]) {
            await ecApi.analyzeTurnNow({ scopeId: chatKey, turn: t });
        }
        await ecApi.setGauge(chatKey, 'body', '유세령', { symptoms: ['통증'] });
        const pvBeforePin = plain(await ecApi.previewPrompt(chatKey, '유세령을 본다'));
        assert.ok(!pvBeforePin.live.includes('초기 정적 심리 (T1 화석)'), `stale unpinned psyche expired at T23:\n${pvBeforePin.live}`);
        assert.ok(!pvBeforePin.live.includes('담요 끝을 쥔 초기 가면 (T1 화석)'), `stale unpinned persona expired at T23:\n${pvBeforePin.live}`);
        assert.ok(!pvBeforePin.live.includes('18:00 케이크를 혼자 수령하기'), `stale >20-turn goal expired:\n${pvBeforePin.live}`);
        assert.ok(pvBeforePin.live.includes('문밖 인기척의 정체 확인하기'), 'fresh T23 goal preserved');

        const bodyBehLine = pvBeforePin.live.split('\n').find(l => l.startsWith('Body Behavior [ACTIVE]:')) || '';
        assert.ok(bodyBehLine.includes('Body Behavior [ACTIVE]:') && bodyBehLine.includes('통증·불편'), `Body Behavior rendered: ${bodyBehLine}`);
        assert.ok(!bodyBehLine.includes('냉정·계산형') && bodyBehLine.includes('단일 표정·고정 자세 반복 금지'),
            `Body Behavior avoids rigid 냉정·계산형 box and bans repeated frozen expression: ${bodyBehLine}`);

        assert.ok(pvBeforePin.readingsLive.includes('반응 원패턴 고착 감지'), `Readings detects 3-turn coping stagnation:\n${pvBeforePin.readingsLive}`);
        assert.ok(pvBeforePin.readingsLive.includes('반복 모티프 고착 감지'), `Readings detects 3-turn motif stagnation:\n${pvBeforePin.readingsLive}`);

        // Fresh AI profile at T23 emits Inner Tension
        await ecApi.analyze(chatKey);
        const pvFresh = plain(await ecApi.previewPrompt(chatKey, '유세령을 본다'));
        assert.ok(pvFresh.live.includes('Inner Tension: 차갑게 거리를 재는 계산과'), `Inner Tension rendered when profile is fresh:\n${pvFresh.live}`);

        // 2) Story Author & Director: role-inversion guard, modifier-padded user scripting guard, motif-repeat guard, & variety alert
        const cleanPlan = saApi.sanitizePlanForNpcOnly({
            currentArc: '교착',
            narrativeGoal: '전환',
            focusCharacters: ['유세령'],
            guardrails: [
                '세령의 동의·감정·신체 반응을 대신 결정하거나 서술하지 않는다',
                '푸딩의 동의와 감정은 대신 결정하지 않는다'
            ],
            nextBeats: ['유세령이 조건 대신 역공을 건넨다']
        }, '푸딩', 'ko');
        assert.strictEqual(cleanPlan.guardrails.length, 1, `NPC-agency inversion removed from guardrails while user guardrail kept: ${JSON.stringify(cleanPlan.guardrails)}`);
        assert.ok(cleanPlan.guardrails[0].includes('푸딩의'), 'legitimate user guardrail preserved');

        const cleanDir = saApi.sanitizeDirectiveForNpcOnly({
            focusCharacters: ['유세령'],
            forbiddenMoves: [
                '세령의 동의·감정·신체 반응을 대신 결정하거나 서술하지 않는다',
                '푸딩의 감정을 대신 결정하지 않는다'
            ],
            stagingInstructions: [
                '현관 쪽을 향해 서 있는 것으로 고정하고, 그 앞을 막거나 지나가는 푸딩의 동선만 조정한다.',
                '찬 공기가 문틈으로 계속 들어오는 감각을 반복 모티프로 쓴다.',
                '세령이 벽에서 한 발 비켜서며 자세를 푼다.'
            ],
            pacingInstructions: [
                '두드림 → 푸딩의 경직 → 푸딩의 비트는 발언 → 푸딩의 다음 행동으로 닫는다.',
                '세령의 짧은 비꼼 뒤 정적을 남긴다.'
            ]
        }, '푸딩', 'ko');
        assert.deepStrictEqual(cleanDir.forbiddenMoves, ['푸딩의 감정을 대신 결정하지 않는다'], `Director forbiddenMoves strips NPC inversion: ${JSON.stringify(cleanDir.forbiddenMoves)}`);
        assert.deepStrictEqual(cleanDir.stagingInstructions, ['세령이 벽에서 한 발 비켜서며 자세를 푼다.'], `Director staging strips frozen pose & motif repeat: ${JSON.stringify(cleanDir.stagingInstructions)}`);
        assert.deepStrictEqual(cleanDir.pacingInstructions, ['세령의 짧은 비꼼 뒤 정적을 남긴다.'], `Director pacing strips modifier-padded user scripting: ${JSON.stringify(cleanDir.pacingInstructions)}`);

        // Verify replan/buildSharedStoryContext emits Reaction & Motif Variety Alert on 3 stagnant turns
        const captured118 = [];
        const baseReply118 = host.llmReply;
        host.llmReply = (sys, body) => {
            const usr = String((body?.messages || []).filter(m => m?.role !== 'system').map(m => m?.content || '').join('\n'));
            if (usr.includes('[STAGE: LIBRA Story Author]') || usr.includes('[STAGE: LIBRA Director]')) captured118.push(usr);
            return baseReply118(sys, body);
        };
        await saApi.replan(chatKey);
        assert.ok(captured118.some(u => u.includes('Reaction & Motif Variety Alert (ANTI-ONE-PATTERN)')),
            `Planner/Director prompt receives Variety Alert on 3-turn stagnation:\n${captured118[0]?.slice(-600)}`);

        host.llmReply = prevReply;
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('119. Sub-plugin startup permissions: all extensions request declared RisuAI permissions upfront, persist denials across reload, and support Hub bulk re-request', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const plugins = [
            [JOURNAL, 'libra.chat.journal', 'libra_chat_journal', ['db', 'dbWrite', 'replacer']],
            [WRITER, 'libra.input.writer', 'libra_input_writer', ['db', 'sendChat']],
            [GUARD, 'libra.output.guard', 'libra_output_guard', ['db', 'replacer']],
            [THEME, 'libra.theme.studio', 'libra_theme_studio', ['db', 'mainDom', 'sendChat', 'inlay']],
            [ENTITY, 'libra.entity.core', 'libra_entity_core', ['db']],
            [STORY, 'libra.story.author', 'libra_story_author_core', ['db']],
            [PERSONA, 'libra.persona.linker', 'libra_persona_linker', ['db']],
            [VOICE, 'libra.voice.director', 'libra_voice_director', ['db']],
            [HYPAV3, 'libra.hypav3.linker', 'libra_hypav3_linker', ['db']],
            [OOC, 'libra.ooc.assistant', 'libra_ooc_assistant', []],
            [WORLD, 'libra.world.core', 'libra_world_core', []]
        ];
        for (const [file] of plugins) host.install(file);
        await waitFor(() => plugins.every(([, id]) => linkedIds(host).includes(id)), 8000, 'all 11 extensions linked');

        for (const [, id, pluginName, expectedPerms] of plugins) {
            const actualReqs = host.permissionRequests.filter(r => r.by === pluginName).map(r => r.permission);
            assert.deepStrictEqual(actualReqs, expectedPerms, `${pluginName} startup permission requests mismatch: ${JSON.stringify(actualReqs)}`);
            const desc = plain(kernelOf(host).get(id));
            assert.ok(desc && desc.permissions, `${pluginName} registered permissions state on core`);
            assert.strictEqual(desc.permissions.allGranted, true, `${pluginName} allGranted`);
            assert.deepStrictEqual(desc.permissions.required.map(r => r.id), expectedPerms, `${pluginName} core required list`);
        }

        // Denied permission persists in pluginStorage and is skipped on routine reload, then forced via Hub perms-request-all
        const host2 = configuredHost();
        host2.permissions.dbWrite = false;
        const L2 = await bootCore(host2);
        host2.install(JOURNAL);
        await waitFor(() => linkedIds(host2).includes('libra.chat.journal'), 6000, 'journal linked with denied dbWrite');
        const stDenied = plain(kernelOf(host2).get('libra.chat.journal').permissions);
        assert.strictEqual(stDenied.results.dbWrite, false);
        assert.strictEqual(stDenied.allGranted, false);
        assert.deepStrictEqual(stDenied.denied, ['dbWrite']);

        const prevJournalConnectedAt = Number(kernelOf(host2).get('libra.chat.journal')?.status?.connectedAt || 0);
        host2.permissionRequests.length = 0;
        host2.unload('libra_chat_journal');
        host2.loadFile(JOURNAL, { quiet: true });
        await waitFor(() => {
            const cur = plain(kernelOf(host2).get('libra.chat.journal'));
            return Number(cur?.status?.connectedAt || 0) > prevJournalConnectedAt && cur?.permissions?.requestedAt > 0 && host2.permissionRequests.some(r => r.by === 'libra_chat_journal');
        }, 6000, 'reloaded journal completes permission pass');
        const reloadReqs = host2.permissionRequests.filter(r => r.by === 'libra_chat_journal').map(r => r.permission);
        assert.deepStrictEqual(reloadReqs, ['db', 'replacer'], `recently denied dbWrite skipped on routine reload: ${JSON.stringify(reloadReqs)}`);

        // Hub UI renders sub-plugin permission badges and bulk re-request prompts both core and sub-plugins
        host2.permissions.dbWrite = true;
        host2.permissionRequests.length = 0;
        await L2.GUI.open('home');
        const root = L2._internal.LibraGUI._root();
        assert.ok(root.innerHTML.includes('Chat Recovery Journal'), 'Hub permissions card renders linked sub-plugin permission badge');
        await L2._internal.LibraGUI._act('perms-request-all');

        const coreForced = host2.permissionRequests.filter(r => r.by === CORE_NAME).map(r => r.permission);
        const journalForced = host2.permissionRequests.filter(r => r.by === 'libra_chat_journal').map(r => r.permission);
        assert.deepStrictEqual(coreForced, ['db', 'dbWrite', 'mainDom', 'replacer']);
        assert.deepStrictEqual(journalForced, ['db', 'dbWrite', 'replacer']);
        assert.strictEqual(plain(kernelOf(host2).get('libra.chat.journal').permissions).allGranted, true);
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
        assert.strictEqual(host2.errors.length, 0, JSON.stringify(host2.errors.slice(0, 3)));
    });

    await test('120. Self-reinforcing loop break, bra/multi-garment wardrobe, T107 role-inversion filters, ledger self-heal & 1-shot role-fix retry', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(STORY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core') && linkedIds(host).includes('libra.story.author'), 6000, 'entity & story author linked');
        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const scope = await L.Memory.resolveScope(false);
        const chatKey = String(scope?.rawScopeId || 'chat-main-01');
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, chatKey);
        host.dbState.username = '푸딩';
        await L.Config.update({ llm: { key: 'sk-test-main-key' }, auxLlm: { enabled: false } });
        await ecApi.setPersona(chatKey, '푸딩');

        // 1) Entity Core: multi-garment summary/bra removal without false panties removal + rigid Current Persona Mode suppression under stagnation
        const mkTurn = (idx, cleanU, cleanA, summary) => ({
            id: `rf-t${idx}`, turnIdx: idx,
            origin: 'live',
            rawU: cleanU, rawA: cleanA,
            cleanU, cleanA,
            packet: {
                s: summary,
                loc: '세령의 집 현관',
                time: `2026-12-08 23:0${idx}`,
                cast: ['유세령', '푸딩'],
                axes: { E: [{ key: '유세령.기분', text: '경계' }], W: [], N: [], P: [] }
            }
        });
        const turns120 = [
            mkTurn(1, '잘했어요. 이제 옷 벗어요.', '"그건 안 돼요. 대신 조건을 걸죠. 제가 말할 때까지 기다려요." 그녀는 문틀에 기대 선 채 무표정하게 말했다.', '세령이 조건을 내걸고 선을 긋는다.'),
            mkTurn(2, '잘했어요. 이제 옷 벗어요.', '"조건이 다르면 못 해요. 약속부터 지켜요." 그녀는 문틀에 기대 선 채 단호하게 끊어 말했다.', '세령이 조건을 내걸고 선을 긋는다.'),
            mkTurn(3, '잘했어요. 이제 옷 벗어요.', '"약속 안 지키면 여기서 끝이에요. 그 조건 먼저 해요." 그녀는 다시 무표정하게 벽에 기대 섰다.', '세령이 조건을 내걸고 선을 긋는다.'),
            mkTurn(
                4,
                '"잘했어요. 이제 옷 벗어요."',
                '세령이 니트에서 팔을 뺐다. 클라스프를 풀고 어깨끈이 미끄러졌다. 그녀는 무표정한 얼굴로 벽에 기대 선 채 조건을 내걸었다. "팬티는 안 벗을게요. 약속 지켜요."',
                '세령이 지시에 따라 니트와 브라를 벗어 발치에 두고 벽에 기대며, 팬티는 벗지 않겠다고 선을 긋는다.'
            )
        ];
        store.recordsById = new Map(turns120.map(t => [t.id, t]));
        store.manifest.chunkIds = [0];
        store.manifest.recordToChunk = Object.fromEntries(turns120.map(t => [t.id, 0]));
        store.manifest.activeChain = turns120.map(t => t.id);
        store.manifest.lastSceneHead = { id: 'rf-t4', turnIdx: 4, s: turns120[3].packet.s, loc: '세령의 집 현관', time: '2026-12-08 23:04', cast: ['유세령', '푸딩'] };
        await L.DbMemoryEngine.saveChatStore(store, scope.label);
        for (const t of turns120) {
            await ecApi.analyzeTurnNow({ scopeId: chatKey, turn: t });
        }

        let authorCalls = 0;
        let dirCalls = 0;
        const capturedPrompts = [];
        const prevReply = host.llmReply;
        host.llmReply = (sys, body) => {
            const usr = String((body?.messages || []).filter(m => m?.role !== 'system').map(m => m?.content || '').join('\n'));
            if (sys.includes('You are LIBRA Entity Core')) {
                return JSON.stringify({
                    entities: [{
                        name: '유세령', gender: 'female',
                        coreMind: '스스로 선택하고 끝을 정하는 주체성',
                        selfNarrative: '쉽게 휘둘리지 않지만 한계 앞에서는 흔들린다',
                        psyche: '지친 몸과 날 선 경계가 뒤엉켜 있다',
                        persona: '문틀에 기대 선 채 감정을 지운 무표정으로 짧고 단호하게 끊어 말한다',
                        innerTension: '목소리는 낮게 누르지만 손끝 떨림과 허탈한 자조가 새어 나오려 한다',
                        desire: '혜연의 안전 확인', fear: '혜연이 자신 때문에 다치는 것', wound: '',
                        mask: '서늘한 농담과 무표정 사이를 오감', bond: '혜연을 지킴', fixation: '',
                        goals: ['언니 통화 확인'], continuityLocks: [], voice: '상황에 따라 냉소·자조·직설이 교차한다'
                    }]
                });
            }
            if (usr.includes('[STAGE: LIBRA Story Author]')) {
                authorCalls += 1;
                capturedPrompts.push(usr);
                if (usr.includes('[ROLE-INVERSION CORRECTION]')) {
                    return JSON.stringify({
                        currentArc: '제2막 · 경계를 긋는 시간',
                        narrativeGoal: '세령이 수동적 조건 제시를 깨고 자조와 즉흥 역공으로 국면을 비튼다',
                        scenePhase: 'escalation',
                        activeTensions: ['세령이 팬티는 거부한 채 통화 약속 이행을 압박하는 구도'],
                        primaryTension: '세령이 무력감과 자조가 치미는 순간에도 언니의 목소리를 먼저 확인하려는 압박',
                        openQuestions: ['문 앞 봉투의 발신인'],
                        payoffCandidates: ['세령이 문 앞 봉투를 역이용함'],
                        recommendedBeatType: 'reveal',
                        nextBeats: ['세령이 낮게 비웃으며 문 앞 봉투 발로 밀어 시선을 돌린다'],
                        beatReason: '세령의 기질적 비꼼과 즉흥 주도권으로 원패턴 협상을 깬다',
                        escalationDelta: 1,
                        guardrails: ['푸딩의 선택과 행동을 대신 결정하지 않는다'],
                        doNotResolveYet: ['혜연의 소재'],
                        relationStateSignals: ['세령의 경계가 날 선 조소로 변한다'],
                        environmentPressures: ['꺼진 복도 센서등'],
                        focusCharacters: ['유세령'],
                        recentDecisions: [],
                        userIntentAlignment: 'CCTV 언급 직후 세령이 역으로 허점을 찌르는 흐름'
                    });
                }
                return JSON.stringify({
                    currentArc: '제2막 · 조건 협상',
                    narrativeGoal: '푸딩이 CCTV를 재생하는 순간 통제력 약화를 감수하는 내적 갈등을 겪는다',
                    scenePhase: 'escalation',
                    activeTensions: ['푸딩이 CCTV를 재생하는 순간 통제력이 약화되는 긴장'],
                    primaryTension: '푸딩이 CCTV를 재생하는 순간, 자신이 통제력을 잃을까 봐 불안해하는 갈등',
                    openQuestions: ['문 앞 봉투'],
                    payoffCandidates: ['푸딩의 다음 행동'],
                    recommendedBeatType: 'confrontation',
                    nextBeats: ['푸딩이 휴대폰 화면을 켠다'],
                    beatReason: '푸딩 자신도 통제력을 잃을까 봐 불안해하는 모습을 보여줌으로써 입체적인 인물로 전환한다',
                    escalationDelta: 1,
                    guardrails: ['세령이 영상을 본 뒤의 감정·판단·대사를 미리 서술하는 것'],
                    doNotResolveYet: [],
                    relationStateSignals: [],
                    environmentPressures: [],
                    focusCharacters: ['푸딩'],
                    recentDecisions: [],
                    userIntentAlignment: '푸딩의 태도 변화를 다룬다'
                });
            }
            if (usr.includes('[STAGE: LIBRA Director]')) {
                dirCalls += 1;
                capturedPrompts.push(usr);
                if (usr.includes('[ROLE-INVERSION CORRECTION]')) {
                    return JSON.stringify({
                        sceneMandate: '세령이 짧은 자조 섞인 비꼼을 던지고 문 앞 봉투를 이용해 장면의 주도권을 비튼다',
                        executionMode: 'balanced',
                        beatTypeToExecute: 'reveal',
                        requiredOutcomes: ['세령이 이전 턴과 다른 감정 균열이나 즉흥 대응을 보인다'],
                        forbiddenMoves: ['푸딩의 감정을 대신 결정하지 않는다'],
                        emphasis: ['세령의 억눌린 피로와 날 선 유머가 동시에 스치는 대사'],
                        stagingInstructions: ['세령이 벽에 기댄 힘을 풀고 봉투 쪽으로 시선을 옮긴다'],
                        dialogueInstructions: ['단문 조건 반복 대신 비꼼과 즉흥 질문으로 어조를 바꾼다'],
                        pacingInstructions: ['잠깐의 정적 뒤 세령의 예상 밖 한마디로 전환한다'],
                        continuityLocks: [],
                        authorPlanInputs: [],
                        targetPacing: '변칙적 전환',
                        pressureLevel: 'medium',
                        focusCharacters: ['유세령'],
                        endingRequirement: '세령의 시선 전환으로 긴장을 남긴다'
                    });
                }
                return JSON.stringify({
                    sceneMandate: '푸딩의 태도 균열과 함께 CCTV 재생을 강하게 압박한다',
                    executionMode: 'forceful',
                    beatTypeToExecute: 'confrontation',
                    requiredOutcomes: ['푸딩이 영상 각도를 조절한다'],
                    forbiddenMoves: [
                        '세령이 영상을 본 뒤의 감정·판단·대사를 미리 서술하는 것',
                        '세령의 신체 반응(추위 외)이나 다음 행동을 대신 결정하는 것',
                        '푸딩의 감정을 대신 결정하지 않는다'
                    ],
                    emphasis: [
                        '푸딩의 내적 갈등: 통제력을 잃을 두려움과 집착',
                        '세령의 벗은 모습과 단호한 시선이 푸딩에게 미치는 영향'
                    ],
                    stagingInstructions: [],
                    dialogueInstructions: [],
                    pacingInstructions: [],
                    continuityLocks: [],
                    authorPlanInputs: [],
                    targetPacing: '푸딩의 태도 균열과 함께 빠르게 진행',
                    pressureLevel: 'high',
                    focusCharacters: ['푸딩'],
                    endingRequirement: '푸딩이 화면을 내민다'
                });
            }
            return prevReply ? prevReply(sys, body) : null;
        };

        await ecApi.analyze(chatKey);
        const pvStag = plain(await ecApi.previewPrompt(chatKey, '유세령을 본다'));
        const wearLine = pvStag.live.split('\n').find(l => l.startsWith('Wardrobe [OFF]:')) || '';
        assert.ok(wearLine.includes('니트') && wearLine.includes('브라'), `Wardrobe tracks both 니트 and 브라: ${wearLine}`);
        assert.ok(!wearLine.includes('팬티'), `Negated 팬티 not marked removed: ${wearLine}`);
        assert.ok(pvStag.readingsLive.includes('반응 원패턴 고착 감지'), 'reaction stagnation detected');
        assert.ok(!pvStag.live.includes('Current Persona Mode:'), `Unpinned rigid Current Persona Mode suppressed during reaction stagnation:\n${pvStag.live}`);

        // Pinned persona still displays even when stagnant
        await ecApi.editEntity(chatKey, '유세령', { persona: '핀 고정: 날 선 농담으로 판을 흔듦' });
        const pvPinned = plain(await ecApi.previewPrompt(chatKey, '유세령을 본다'));
        assert.ok(pvPinned.live.includes('Current Persona Mode: 핀 고정: 날 선 농담으로 판을 흔듦'), 'user-pinned persona preserved');

        // 2) Story Author unit checks for T107 screenshot pollution & role-inversion guards
        const cleanPlan107 = plain(saApi.sanitizePlanForNpcOnly({
            currentArc: '제2막',
            narrativeGoal: '흐름을 유지하며 비트를 만든다',
            primaryTension: '푸딩이 CCTV를 재생하는 순간 통제력이 약화되는 긴장',
            activeTensions: ['푸딩이 CCTV를 재생하는 순간 긴장', '세령이 문 앞 봉투의 정체를 의심하는 긴장'],
            beatReason: '푸딩 자신도 통제력을 잃을까 봐 불안해하는 모습을 보여줌으로써 입체적인 인물로 전환한다',
            guardrails: ['세령이 영상을 본 뒤의 감정·판단·대사를 미리 서술하는 것'],
            focusCharacters: ['푸딩']
        }, '푸딩', 'ko', ['유세령']));
        assert.deepStrictEqual(cleanPlan107.focusCharacters, ['유세령']);
        assert.strictEqual(cleanPlan107.primaryTension, '세령이 문 앞 봉투의 정체를 의심하는 긴장');
        assert.strictEqual(cleanPlan107.beatReason, '');
        assert.strictEqual(cleanPlan107.guardrails.length, 0);

        const cleanDir107 = plain(saApi.sanitizeDirectiveForNpcOnly({
            focusCharacters: [],
            forbiddenMoves: [
                '세령이 영상을 본 뒤의 감정·판단·대사를 미리 서술하는 것',
                '세령의 신체 반응(추위 외)이나 다음 행동을 대신 결정하는 것',
                '푸딩의 감정을 대신 결정하지 않는다'
            ],
            emphasis: [
                '푸딩의 내적 갈등: 통제력을 잃을 두려움과 집착',
                '세령의 벗은 모습과 단호한 시선이 푸딩에게 미치는 영향',
                '세령의 자조 섞인 비꼼'
            ],
            targetPacing: '푸딩의 태도 균열과 함께 빠르게 진행'
        }, '푸딩', 'ko', ['유세령']));
        assert.deepStrictEqual(cleanDir107.forbiddenMoves, ['푸딩의 감정을 대신 결정하지 않는다']);
        assert.deepStrictEqual(cleanDir107.emphasis, ['세령의 자조 섞인 비꼼']);
        assert.strictEqual(cleanDir107.targetPacing, '');

        // Verify shared context labeling & 1-shot role-fix retry
        await saApi.replan(chatKey);
        assert.strictEqual(authorCalls, 2, 'Author auto-retried once on role inversion');
        assert.strictEqual(dirCalls, 2, 'Director auto-retried once on role inversion');
        const stAfter = plain(await saApi.getState(chatKey));
        assert.ok(stAfter.author.narrativeGoal.includes('세령이 수동적 조건 제시를 깨고'), `Author state recovered from role inversion:\n${stAfter.author.narrativeGoal}`);
        assert.ok(stAfter.director.sceneMandate.includes('세령이 짧은 자조 섞인 비꼼을 던지고'), `Director state recovered from role inversion:\n${stAfter.director.sceneMandate}`);
        assert.ok(!stAfter.ledger.conflictTraces.some(c => String(c.label || '').includes('푸딩이 CCTV')), 'No user-centered conflict polluted ledger');
        assert.ok(capturedPrompts.some(p => p.includes('USER PERSONA') && p.includes('AI-CONTROLLED TARGET NPCs')),
            'Shared Story Context renders paired USER PERSONA and AI-CONTROLLED TARGET NPCs headers');

        host.llmReply = prevReply;
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('121. Large-session P0/P1 scalability: lightweight getSnapshot, memory.search results compat, bulk-catchup + >400-turn paginated rebuild, and 3-core long-term context + incremental merge', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        host.install(WORLD);
        host.install(STORY);
        host.install(OOC);
        host.install(WRITER);
        host.install(PERSONA);
        await waitFor(() => linkedIds(host).length >= 6, 6000, 'all 6 extensions linked');

        const ecApi = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const wcApi = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        const saApi = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const oocApi = host.sandboxOf('libra_ooc_assistant').LIBRA_OocAssistantAPI;
        const iwApi = host.sandboxOf('libra_input_writer').LIBRA_InputWriterAPI;
        const plApi = host.sandboxOf('libra_persona_linker').LIBRA_PersonaLinkerAPI;

        const scope = await L.Memory.resolveScope(false);
        const chatKey = String(scope?.rawScopeId || 'chat-main-01');
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, chatKey);

        // Build a 450-turn + 15-episode large session
        const turns450 = [];
        for (let i = 1; i <= 450; i += 1) {
            const loc = i === 1 ? '왕립 도서관 지하' : (i <= 200 ? '벨타워 광장' : '수도 성벽');
            const summary = i === 1
                ? '에리스가 비밀 은열쇠를 지하 도서관 서고에 숨겼다.'
                : `T${i}에서 에리스가 ${loc} 순찰을 이어갔다.`;
            turns450.push({
                id: `ls-t${i}`,
                turnIdx: i,
                origin: 'live',
                rawU: `유저 행동 ${i}`,
                rawA: i === 1 ? '에리스는 조용히 열쇠를 서고에 숨겼다.' : `에리스가 ${loc}에서 주변을 살폈다.`,
                cleanU: `유저 행동 ${i}`,
                cleanA: i === 1 ? '에리스는 조용히 열쇠를 서고에 숨겼다.' : `에리스가 ${loc}에서 주변을 살폈다.`,
                packet: {
                    source: 'llm',
                    s: summary,
                    loc,
                    time: `Day ${Math.ceil(i / 20)}`,
                    cast: ['에리스'],
                    axes: {
                        E: i === 1 ? [{ key: '에리스.목표', text: '은열쇠 수호' }] : [{ key: '에리스.상태', text: '경계 중' }],
                        W: i === 1 ? [{ key: '왕립 도서관', text: '자정 이후 출입 금지 규칙' }] : [],
                        N: i === 1 ? [{ key: '비밀 서고', text: '열쇠 은닉' }] : [],
                        P: i === 1 ? [{ key: '은열쇠 회수', text: '적절한 시기에 되찾기' }] : []
                    },
                    resolved: []
                }
            });
        }
        const eps15 = [];
        for (let e = 1; e <= 15; e += 1) {
            const stTurn = (e - 1) * 30 + 1;
            const enTurn = e * 30;
            eps15.push({
                id: `ls-ep${e}`,
                seq: e,
                startTurnIdx: stTurn,
                endTurnIdx: enTurn,
                timeRange: `Day ${e}`,
                origin: 'live',
                turnIds: turns450.slice(stTurn - 1, enTurn).map(t => t.id),
                packet: {
                    s: e === 1
                        ? '제1막에서 에리스가 은열쇠를 도서관 지하에 봉인하고 결사단과 갈등했다.'
                        : `제${e}막에서 에리스가 수도의 경계를 지켰다.`,
                    loc: e === 1 ? '왕립 도서관 지하' : '수도 성벽',
                    cast: ['에리스'],
                    axes: { N: [], W: [] }
                }
            });
        }
        store.recordsById = new Map(turns450.map(t => [t.id, t]));
        store.episodesById = new Map(eps15.map(ep => [ep.id, ep]));
        store.manifest.chunkIds = [0];
        store.manifest.recordToChunk = Object.fromEntries(turns450.map(t => [t.id, 0]));
        store.manifest.activeChain = turns450.map(t => t.id);
        store.manifest.lastSceneHead = { id: 'ls-t450', turnIdx: 450, s: turns450[449].packet.s, loc: '수도 성벽', time: 'Day 23', cast: ['에리스'] };
        store.manifest.extWatermarks = {};
        await L.DbMemoryEngine.saveChatStore(store, scope.label);

        // 1) Lightweight getSnapshot options & forward-paginated getTurns/getEpisodes
        const coreProbeSdk = L._internal.ExtensionKernel.get('libra.entity.core')
            ? host.sandboxOf('libra_entity_core')
            : null;
        assert.ok(coreProbeSdk);
        const ecP = ecApi;
        const saSnapCalls = [];

        // Probe via OOC/story kernel memory directly from ExtensionKernel internal record
        const memBridge = await kernelOf(host).handleLinkCall('libra_entity_core', 'memory.getSnapshot', [{ scopeId: chatKey, includeTurns: false, includeEpisodes: false }]);
        assert.strictEqual(memBridge.activeTurns.length, 0, 'getSnapshot(includeTurns:false) skips serializing turns');
        assert.strictEqual(memBridge.episodes.length, 0, 'getSnapshot(includeEpisodes:false) skips serializing episodes');
        assert.strictEqual(memBridge.lastSceneHead.turnIdx, 450, 'lastSceneHead still preserved');

        const pagedSnap = await kernelOf(host).handleLinkCall('libra_entity_core', 'memory.getSnapshot', [{ scopeId: chatKey, turnLimit: 12, episodeLimit: 4 }]);
        assert.strictEqual(pagedSnap.activeTurns.length, 12, 'turnLimit slices snapshot activeTurns');
        assert.strictEqual(pagedSnap.episodes.length, 4, 'episodeLimit slices snapshot episodes');

        const firstPageTurns = await kernelOf(host).handleLinkCall('libra_entity_core', 'memory.getTurns', [{ scopeId: chatKey, sinceTurnIdx: -1, limit: 5, order: 'asc' }]);
        assert.deepStrictEqual(plain(firstPageTurns.map(t => t.turnIdx)), [1, 2, 3, 4, 5], 'getTurns supports ascending forward pagination');

        // 2) memory.search returns normalized results array & OOC/InputWriter/PersonaLinker receive hits in AI prompt
        const searchOut = plain(await kernelOf(host).handleLinkCall('libra_ooc_assistant', 'memory.search', [{ scopeId: chatKey, query: '비밀 은열쇠', topK: 5 }]));
        assert.ok(Array.isArray(searchOut.results) && searchOut.results.length > 0 && searchOut.results.length <= 5,
            `memory.search returns normalized results array: ${JSON.stringify(searchOut.results?.slice(0, 2))}`);
        assert.ok(searchOut.results.some(r => String(r.summary || r.preview || '').includes('은열쇠')),
            `memory.search hits recalled 은열쇠 record: ${JSON.stringify(searchOut.results[0])}`);

        const llmCaptures = [];
        const prevReply = host.llmReply;
        let wcCodexCallCount = 0;
        host.llmReply = (sys, body) => {
            const usr = String((body?.messages || []).filter(m => m?.role !== 'system').map(m => m?.content || '').join('\n'));
            llmCaptures.push({ sys: String(sys || ''), usr, cacheKey: body?.prompt_cache_key || '' });
            if (String(sys || '').includes('LIBRA OOC Assistant')) return '에리스가 T1에서 왕립 도서관 지하에 숨겼습니다.';
            if (String(sys || '').includes('LIBRA Input Writer')) return '도서관 지하 서고 쪽으로 걸음을 옮긴다.';
            if (String(sys || '').includes('Persona Linker')) return JSON.stringify({ name: '푸딩', role: '탐색자', appearance: '', personality: '집요함', background: '은열쇠를 쫓음', relationships: '에리스와 대치', currentState: '수색 중' });
            if (String(sys || '').includes('LIBRA Entity Core')) {
                return JSON.stringify({
                    entities: [{
                        name: '에리스', gender: 'female',
                        coreMind: '은열쇠의 비밀을 끝까지 지키는 것',
                        selfNarrative: '서고의 수호자',
                        psyche: '경계를 풀지 않고 주변을 살핌',
                        persona: '신중한 수호자',
                        innerTension: '수호 의무와 지친 몸 사이의 긴장',
                        desire: '열쇠 보전', fear: '결사단의 탈취', wound: '과거 침입 사건',
                        mask: '차분한 순찰자', bond: '도서관 기록관', fixation: '지하 서고 자물쇠',
                        goals: ['수도 성벽 순찰'], continuityLocks: ['은열쇠를 숨김'], voice: '절제된 어조'
                    }]
                });
            }
            if (String(sys || '').includes('LIBRA World Core')) {
                wcCodexCallCount += 1;
                if (wcCodexCallCount === 1) {
                    return JSON.stringify({
                        summary: '결사단의 위협 아래 수도와 도서관이 봉쇄된 상태',
                        laws: ['왕립 도서관은 자정 이후 출입 금지'],
                        institutions: [{ name: '왕립 도서관', summary: '고서와 열쇠를 보관하는 기관' }],
                        factions: [{ name: '결사단', goal: '은열쇠 탈취', stance: '적대적' }],
                        regions: [{ name: '왕립 도서관 지하', summary: '비밀 서고가 있는 구역' }],
                        tone: 'mystery', forecast: '봉쇄 강화', warnings: []
                    });
                }
                return JSON.stringify({
                    summary: '성벽 경비가 한층 삼엄해진 상태',
                    laws: ['성벽 통행 시 통행증 제시 필수'],
                    institutions: [],
                    factions: [{ name: '성벽 경비대', goal: '외부인 통제', stance: '경계' }],
                    regions: [{ name: '수도 성벽', summary: '경비 초소가 배치된 외곽' }],
                    tone: 'mystery, tense', forecast: '검문 확대', warnings: []
                });
            }
            if (usr.includes('[STAGE: LIBRA Story Author]')) {
                return JSON.stringify({
                    currentArc: '수도 경계', narrativeGoal: '에리스가 성벽 순찰 중 이상 징후를 포착한다', scenePhase: 'development',
                    activeTensions: ['결사단의 움직임'], primaryTension: '은열쇠 행방', openQuestions: ['결사단 첩자'],
                    payoffCandidates: ['지하 서고 재확인'], recommendedBeatType: 'reveal',
                    nextBeats: ['에리스가 순찰 기록에서 낯선 서명을 발견한다'], beatReason: '전개', escalationDelta: 1,
                    guardrails: [], doNotResolveYet: ['은열쇠 위치'], relationStateSignals: [],
                    environmentPressures: [], focusCharacters: ['에리스'], recentDecisions: [], userIntentAlignment: '진행'
                });
            }
            if (usr.includes('[STAGE: LIBRA Director]')) {
                return JSON.stringify({
                    sceneMandate: '에리스가 낯선 서명을 확인하며 긴장을 높인다', executionMode: 'balanced',
                    beatTypeToExecute: 'reveal', requiredOutcomes: ['에리스가 단서를 짚는다'],
                    forbiddenMoves: [], emphasis: [], stagingInstructions: [], dialogueInstructions: [],
                    pacingInstructions: [], continuityLocks: [], authorPlanInputs: [],
                    targetPacing: '차분한 압박', pressureLevel: 'medium', focusCharacters: ['에리스'], endingRequirement: '여운 유지'
                });
            }
            return prevReply ? prevReply(sys, body) : null;
        };

        await oocApi.ask('@기억 은열쇠 어디에 숨겼어?', { scopeId: chatKey });
        assert.ok(llmCaptures.some(c => c.sys.includes('LIBRA OOC Assistant') && c.usr.includes('[Memory Evidence]') && c.usr.includes('은열쇠')),
            'OOC Assistant receives recalled Memory Evidence');
        await iwApi.draft({ scopeId: chatKey, note: '은열쇠 행방 확인' });
        assert.ok(llmCaptures.some(c => c.sys.includes('LIBRA Input Writer') && c.usr.includes('[Memory Grounding]') && c.usr.includes('은열쇠')),
            'Input Writer receives Memory Grounding hits');
        await plApi.generate({ scopeId: chatKey, nameHint: '푸딩', concept: '은열쇠 추적자' });
        assert.ok(llmCaptures.some(c => c.sys.includes('Persona Linker') && c.usr.includes('은열쇠')),
            'Persona Linker receives memory search hits');

        // 3) Bulk catch-up (>10 unseen turns) triggers 1 bulk-catchup rebuild (not 450 serial onTurnAnalyzed) & retains all 450 turns
        let onTurnRpcCount = 0;
        for (const t of turns450) { /* inspect ledger post-dispatch */ }
        await kernelOf(host).dispatchTurnsAnalyzed({ store, scope, turns: turns450, episodes: eps15 });
        const ecLedger = kernelOf(host).getLedger('libra.entity.core');
        assert.ok(ecLedger.some(l => l.hook === 'bulk-catchup'), `Entity Core ran bulk-catchup: ${JSON.stringify(ecLedger)}`);
        assert.ok(!ecLedger.some(l => l.hook === 'onTurnAnalyzed'), 'Did not run 450 serial onTurnAnalyzed calls during bulk catch-up');
        assert.strictEqual(store.manifest.extWatermarks['libra.entity.core'].length, 450, 'All 450 turn IDs recorded in extWatermarks');

        const erisAfterRebuild = plain(await ecApi.getEntity(chatKey, '에리스'));
        assert.strictEqual(erisAfterRebuild.firstSeen, 1, 'Paginated 450-turn rebuild retained Turn 1 (no 400-turn cut)');
        assert.strictEqual(erisAfterRebuild.lastSeen, 450, 'Paginated 450-turn rebuild reached Turn 450');

        const wcAfterRebuild = plain(await wcApi.getState(chatKey));
        assert.ok(wcAfterRebuild.rules.some(r => String(r.subject).includes('왕립 도서관')), 'World Core paginated rebuild retained Turn 1 law');

        // 4) P1 checks: Entity Core episodes + expanded previous profile + cacheKey; World Core Previous Codex + incremental merge + cacheKey; Story Author Earlier Story Arcs
        await kernelOf(host).updateSettings('libra.entity.core', { aiAnalysis: true, aiInterval: 1 });
        await ecApi.analyze(chatKey);
        await ecApi.analyze(chatKey);
        const ecCalls = llmCaptures.filter(c => c.sys.includes('LIBRA Entity Core'));
        assert.strictEqual(ecCalls[0].cacheKey, 'libra:entity-profile', 'Entity Core sets cacheKey');
        assert.ok(ecCalls[0].usr.includes('Episodes (long-term arc):') && ecCalls[0].usr.includes('제1막에서 에리스가 은열쇠를'),
            `Entity Core prompt includes early L1 episodes:\n${ecCalls[0].usr.slice(0, 800)}`);
        assert.ok(ecCalls[1].usr.includes('selfNarrative=') && ecCalls[1].usr.includes('desire=') && ecCalls[1].usr.includes('mask='),
            `Entity Core 2nd pass preserves expanded previous profile:\n${ecCalls[1].usr.slice(-600)}`);

        await kernelOf(host).updateSettings('libra.world.core', { aiAnalysis: true, aiInterval: 1 });
        await wcApi.analyze(chatKey);
        await wcApi.analyze(chatKey);
        const wcCalls = llmCaptures.filter(c => c.sys.includes('LIBRA World Core'));
        assert.strictEqual(wcCalls[0].cacheKey, 'libra:world-codex', 'World Core sets cacheKey');
        assert.ok(wcCalls[1].usr.includes('Earlier Arcs (compressed):'), 'World Core includes compressed earlier arcs');
        assert.ok(wcCalls[1].usr.includes('- Laws: 왕립 도서관은 자정 이후 출입 금지') && wcCalls[1].usr.includes('- Factions: 결사단:'),
            `World Core 2nd pass includes structured Previous Codex:\n${wcCalls[1].usr}`);
        const wcMerged = plain(await wcApi.getState(chatKey)).codex;
        assert.ok(wcMerged.laws.includes('왕립 도서관은 자정 이후 출입 금지') && wcMerged.laws.includes('성벽 통행 시 통행증 제시 필수'),
            `World Core incrementally merged earlier + new laws: ${JSON.stringify(wcMerged.laws)}`);
        assert.ok(wcMerged.factions.some(f => f.name === '결사단') && wcMerged.factions.some(f => f.name === '성벽 경비대'),
            `World Core incrementally merged earlier + new factions: ${JSON.stringify(wcMerged.factions)}`);

        await saApi.replan(chatKey);
        const saCalls = llmCaptures.filter(c => c.usr.includes('[STAGE: LIBRA Story Author]'));
        const dirCalls = llmCaptures.filter(c => c.usr.includes('[STAGE: LIBRA Director]'));
        assert.ok(saCalls[0].usr.includes('Earlier Story Arcs (long-term compressed):') && saCalls[0].usr.includes('제1막에서 에리스가 은열쇠를'),
            'Story Author prompt includes compressed earlier story arcs');
        assert.ok(dirCalls[0].usr.includes('Earlier Story Arcs (long-term compressed):'),
            'Director shares identical Earlier Story Arcs prefix');

        host.llmReply = prevReply;
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('122. Refactor guard: shared LibraLink.utils/CONFIG, no duplicated helpers or brand hardcoding outside the SDK block', async () => {
        const sdkSrc = fs.readFileSync(path.join(ROOT, 'sdk', 'libra-link.js'), 'utf8');
        assert.ok(/utils: Utils/.test(sdkSrc) && /CONFIG: SDK_CONFIG/.test(sdkSrc), 'SDK exports utils & CONFIG');
        for (const grp of ['text:', 'cast:', 'async:', 'host:', 'ui:']) assert.ok(sdkSrc.includes(grp), `SDK utils group ${grp}`);
        const dupes = [
            /^\s*const escHtml = /m, /^\s*const getHostApi = /m, /^\s*const stripEntityQualifier = /m,
            /^\s*const isOffSceneQualifiedCast = /m, /^\s*const sanitizeCastList = /m, /^\s*const anchoredTail = /m,
            /^\s*const fetchAllTurns = async /m, /^\s*const parseLooseJson = /m
        ];
        for (const f of fs.readdirSync(path.join(ROOT, 'extensions')).filter(x => x.endsWith('.js'))) {
            const raw = fs.readFileSync(path.join(ROOT, 'extensions', f), 'utf8');
            const body = raw.replace(/\/\/ <libra-link-sdk[\s\S]*?\/\/ <\/libra-link-sdk>/, '');
            for (const re of dupes) assert.ok(!re.test(body), `${f} must not redefine ${re.source}`);
            assert.ok(!/rusinus12-droid/.test(body.split('\n').filter(l => !/^\s*\/\/(?:@| )/.test(l)).join('\n')), `${f} must read repo owner from LibraLink.CONFIG`);
            assert.ok(raw.includes('LibraLink.utils') || !/escHtml|textOf/.test(body), `${f} uses shared utils`);
        }
        assert.ok(!coreSource.includes('Leave 상태창'), 'core UI copy must not hardcode a preset brand label');
        for (const k of ['CORE_LIMITS', 'Z_LAYERS', 'LOCAL_PROVIDER_DEFAULTS', 'CACHE_GUARD_CONFIG', 'LEGACY_COMPAT_PATTERNS', 'RisuAuxBridge', 'ProviderAdapters', 'PromptCacheGuard']) {
            assert.ok(new RegExp(`const ${k} = `).test(coreSource), `core declares ${k}`);
        }
    });

    await test('123. Entity Core sexual-encounter ledger: counts, internal/external ejaculation, first partner, received ml, when/where/how, replay-idempotent', async () => {
        const host = configuredHost();
        host.mockChar.lorebook = [
            { comment: '유나 설정', key: '유나', content: '성별: 여성. 조용한 동료.' },
            { comment: '도현 설정', key: '도현', content: '성별: 남성. 침착한 선배.' }
        ];
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-123';
        const step = (turnIdx, cleanU, cleanA, loc, time) => api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: `ec123-t${turnIdx}`, turnIdx, cleanU, cleanA,
                packet: { s: cleanA.slice(0, 60), loc, time, cast: ['유나', '도현'], axes: { E: [] } }
            }
        });
        const T1 = '2026-11-07 21:48';
        const T2 = '2026-12-01 23:10';
        await step(1, '도현이 유나를 침대에 눕히고 애무했다.', '도현과 유나는 서로를 끌어안고 입을 맞췄다.', '1302호 침실', T1);
        await step(2, '도현이 유나의 안으로 삽입했다. 정상위로 허리를 움직였다.', '유나는 숨을 몰아쉬며 도현의 허리를 끌어안았다. 도현은 허리를 움직이며 삽입을 이어갔다.', '1302호 침실', T1);
        await step(3, '도현이 유나의 안에 쌌다. 질내사정이었다. 약 4ml가 흘러나왔다.', '도현은 유나의 안에 쌌고 유나는 몸을 떨었다. 정상위로 삽입한 채 사정했다.', '1302호 침실', T1);
        let st = plain(await api.getState(S));
        let rec = st.reader.gauges.sexHistory['유나'];
        assert.ok(rec, `ledger created for the receiving partner: ${JSON.stringify(st.reader.gauges.sexHistory)}`);
        assert.strictEqual(rec.events.length, 1, 'consecutive turns merge into one encounter');
        assert.strictEqual(rec.events[0].partner, '도현');
        assert.strictEqual(rec.events[0].loc, '1302호 침실');
        assert.strictEqual(rec.events[0].time, T1);
        assert.ok(rec.events[0].positions.length >= 1, 'position (how) is recorded');
        assert.deepStrictEqual(rec.events[0].ejacs.map(e => e.type), ['internal']);
        assert.ok(rec.events[0].ejacs[0].ml >= 4 && rec.events[0].ejacs[0].estimated === false, 'explicit ml is used as-is');
        assert.strictEqual(rec.firstExperience.partner, '도현', 'first partner is tracked');

        // Re-analysing the same turn must not double count.
        await step(3, '도현이 유나의 안에 쌌다. 질내사정이었다. 약 4ml가 흘러나왔다.', '도현은 유나의 안에 쌌고 유나는 몸을 떨었다. 정상위로 삽입한 채 사정했다.', '1302호 침실', T1);
        st = plain(await api.getState(S));
        rec = st.reader.gauges.sexHistory['유나'];
        assert.strictEqual(rec.events.length, 1);
        assert.strictEqual(rec.events[0].ejacs.length, 1, 'same turn replay does not duplicate ejaculation');

        // A later, separate encounter with withdrawal.
        await step(20, '도현이 다시 유나를 안았다. 정상위로 삽입했다.', '유나는 도현을 받아들였다. 도현은 허리를 움직이며 삽입했다.', '도현의 집 거실', T2);
        await step(21, '도현이 밖으로 뺐고 배 위에 쌌다.', '도현은 밖으로 빼서 유나의 배 위에 쌌다. 정상위였다.', '도현의 집 거실', T2);
        st = plain(await api.getState(S));
        rec = st.reader.gauges.sexHistory['유나'];
        assert.strictEqual(rec.events.length, 2, 'distant turns become a second encounter');
        assert.strictEqual(rec.events[1].time, T2);
        assert.strictEqual(rec.events[1].loc, '도현의 집 거실');
        assert.deepStrictEqual(rec.events[1].ejacs.map(e => e.type), ['external']);
        assert.strictEqual(rec.firstExperience.time, T1, 'first experience is not overwritten');
        const male = st.reader.gauges.sexHistory['도현'];
        assert.ok(male && male.events.length === 2, 'partner ledger is kept too');

        const prompt = plain(await api.previewPrompt(S, '유나를 다시 안았다. 정사를 이어갔다.'));
        const live = String(prompt.readingsLive || '');
        assert.ok(live.includes('성경험 이력') && live.includes('성관계 2회') && live.includes('질내사정 1회') && live.includes('질외사정 1회'), `prompt carries the ledger: ${live.slice(0, 600)}`);
        assert.ok(live.includes(T1) && live.includes('1302호 침실') && live.includes('첫 경험 상대'), 'prompt states when/where and the first partner');
        assert.ok(live.includes('약 3주 전 (24일 전)'), `first encounter is labelled with its elapsed time from the current story time: ${live.slice(0, 700)}`);
    });

    await test('124. Time awareness: elapsed labels from the current story time (SDK + core recall + sex ledger), no "yesterday" for old events', async () => {
        const sdkSrc = fs.readFileSync(path.join(ROOT, 'sdk', 'libra-link.js'), 'utf8');
        const Link = new Function(`${sdkSrc}\nreturn LibraLink;`)();
        const ago = (a, b) => Link.utils.time.describeElapsed(a, b);
        assert.strictEqual(ago('2026-11-08 12:20', '2026-11-08 12:50'), '30분 전');
        assert.strictEqual(ago('2026-11-08 09:00', '2026-11-08 20:00'), '오늘');
        assert.strictEqual(ago('2026-11-07 21:48', '2026-11-08 11:25'), '어제');
        assert.strictEqual(ago('2026-11-07', '2026-11-09'), '그저께');
        assert.strictEqual(ago('2026-11-07 21:48', '2026-12-01 23:10'), '약 3주 전 (24일 전)');
        assert.strictEqual(ago('2026-01-05', '2026-12-09'), '약 11개월 전 (338일 전)');
        assert.strictEqual(ago('2024-12-09', '2026-12-09'), '약 2년 전 (730일 전)');
        assert.strictEqual(ago('Day 1', '2026-12-09'), '', 'undated text yields no label');
        assert.strictEqual(ago('2026-12-10', '2026-12-09'), '', 'future dates yield no label');
        assert.ok(!/yesterday|어제/.test(ago('2026-10-01', '2026-12-09')), 'a 69-day-old event is never "yesterday"');

        // Core recall: dynamic [TIME AWARENESS] with the current story time; static prefix carries only the constant rule.
        const host = configuredHost();
        const L = await bootCore(host);
        const scope = await L.Memory.resolveScope(false);
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
        const recs = [{
            id: 'c-t1', turnIdx: 1, cleanU: '약속을 했다.', cleanA: '카페에서 약속했다.',
            packet: { s: '카페 약속', loc: '카페', time: '2026-11-08 20:10', cast: ['세령'], axes: { E: [{ key: '세령.행동', text: '커피를 마심' }] }, resolved: [] }
        }];
        store.recordsById = new Map(recs.map(r => [r.id, r]));
        store.manifest.activeChain = recs.map(r => r.id);
        store.manifest.inheritedIds = [];
        store.manifest.lastSceneHead = { turnIdx: 1, loc: '카페', time: '2026-11-08 20:10', s: '카페 약속', cast: ['세령'] };
        L.DbMemoryEngine.reduceContinuityState(store, { force: true });
        const recall = await L.DbMemoryEngine.buildRecallContext(store, [{ role: 'user', content: '카페 약속을 떠올린다.' }], { excludeRecentTurns: 0 });
        assert.ok(recall.dynamicBlock.includes('[TIME AWARENESS]') && recall.dynamicBlock.includes('Now (story time): 2026-11-08 20:10'), `dynamic block states the current story time:\n${recall.dynamicBlock}`);
        assert.ok(!recall.staticBlock.includes('Now (story time)'), 'changing time never enters the cache-stable static block');
        assert.ok(recall.staticBlock.includes('never call an older event'), 'static block carries the constant recall-date rule');
    });

    await test('125. Entity Core cast rotation: supporting characters outside aiMaxEntities are profiled in turn, never-analysed first', async () => {
        const host = configuredHost();
        host.mockChar.lorebook = [
            { comment: '유나 설정', key: '유나', content: '성별: 여성.' },
            { comment: '도현 설정', key: '도현', content: '성별: 남성.' }
        ];
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-125';
        await kernelOf(host).updateSettings('libra.entity.core', { aiAnalysis: true, aiInterval: 1, aiMaxEntities: 1, aiRotateEntities: 2 });
        const names = ['유나', '도현', '민재', '서윤', '하준'];
        for (let i = 0; i < names.length; i += 1) {
            const n = names[i];
            await api.analyzeTurnNow({ scopeId: S, turn: { id: 'ec125-a' + i, turnIdx: i + 1, cleanU: n + '이 말했다.', cleanA: n + '은 조용히 고개를 끄덕였다.', packet: { s: n + ' 등장', loc: '교실', time: 'Day 1', cast: [n], axes: { E: [] } } } });
        }
        // Mentions: 유나 gets extra scenes so the others stay supporting characters.
        for (let i = 0; i < 3; i += 1) {
            await api.analyzeTurnNow({ scopeId: S, turn: { id: 'ec125-b' + i, turnIdx: 10 + i, cleanU: '유나가 웃었다.', cleanA: '유나는 창밖을 보았다.', packet: { s: '유나', loc: '교실', time: 'Day 1', cast: ['유나'], axes: { E: [] } } } });
        }
        const asked = [];
        host.llmReply = (sys, body) => {
            if (!sys.includes('You are LIBRA Entity Core')) return null;
            const m = /Characters to profile:\s*([^\n]+)/.exec(String(body?.messages?.[1]?.content || ''));
            const list = m ? m[1].split(',').map(x => x.trim()).filter(Boolean) : [];
            asked.push(list);
            return JSON.stringify({ entities: list.map(name => ({ name, coreMind: name + '의 핵심', psyche: '차분함' })) });
        };
        const first = plain(await api.analyze(S));
        assert.ok(first.ok && Array.isArray(first.rotated) && first.rotated.length === 2, 'two supporting characters were rotated in: ' + JSON.stringify(first));
        const profiled1 = Object.values(plain(await api.getState(S)).entities).filter(e => e.profile).map(e => e.name);
        assert.strictEqual(profiled1.length, 3, 'focus (1) + rotation (2) profiled: ' + profiled1.join(','));
        const second = plain(await api.analyze(S));
        const overlap = second.rotated.filter(n => first.rotated.includes(n));
        assert.strictEqual(overlap.length, 0, 'next pass rotates the remaining never-analysed characters first: ' + JSON.stringify([first.rotated, second.rotated]));
        const profiled2 = Object.values(plain(await api.getState(S)).entities).filter(e => e.profile).length;
        assert.ok(profiled2 >= 4, 'coverage grows pass by pass: ' + profiled2);
        await kernelOf(host).updateSettings('libra.entity.core', { aiRotateEntities: 0 });
        const off = plain(await api.analyze(S));
        assert.deepStrictEqual(off.rotated, [], 'rotation can be switched off');
    });

    await test('126. Voice Director script cache is an LRU: capped, recency-ordered, orphans pruned', async () => {
        const host = configuredHost();
        await bootCore(host);
        host.install(VOICE);
        await waitFor(() => linkedIds(host).includes('libra.voice.director'), 4000, 'voice director linked');
        const api = host.sandboxOf('libra_voice_director').LIBRA_VoiceDirectorAPI;
        const S = 'chat-vd-126';
        const direct = (i) => api.directTurn({ scopeId: S, turnKey: 'turn-' + i, text: '"안녕, 번호 ' + i + '번이야." 그는 말했다.', useAI: false });
        for (let i = 0; i < 12; i += 1) await direct(i);
        // Touch the oldest entry so it becomes the most recently used one.
        const again = await direct(0);
        assert.strictEqual(again.cached, true, 'cache hit');
        for (let i = 12; i < 45; i += 1) await direct(i);
        const st = plain(await api.getState({ scopeId: S }));
        assert.ok(Object.keys(st.scripts).length <= 30, 'script cache stays within the cap: ' + Object.keys(st.scripts).length);
        assert.strictEqual(st.order.length, Object.keys(st.scripts).length, 'order matches stored scripts');
        assert.strictEqual(st.order[st.order.length - 1], 'turn-44', 'newest is last');
        assert.ok(!('turn-1' in st.scripts) && !('turn-0' in st.scripts), 'oldest scripts are evicted');
        // Legacy bloat: many orphan scripts without order are pruned on load.
        const key = [...host.storageMap.keys()].find(k => k.includes('libra.voice.director') && k.includes(S) && /voice-state$/.test(k));
        assert.ok(key, 'voice-state key exists');
        const raw = host.storageMap.get(key);
        const obj = typeof raw === 'string' ? JSON.parse(raw) : plain(raw);
        for (let i = 0; i < 80; i += 1) obj.scripts['legacy-' + i] = { turnKey: 'legacy-' + i, textHash: 'x', createdAt: i, segments: [{ kind: 'narration', text: 'x'.repeat(50) }] };
        obj.order = [];
        host.storageMap.set(key, typeof raw === 'string' ? JSON.stringify(obj) : obj);
        const pruned = plain(await api.getState({ scopeId: S }));
        assert.ok(Object.keys(pruned.scripts).length <= 30, 'orphans pruned to the cap: ' + Object.keys(pruned.scripts).length);
    });

    await test('127. Entity Core sex-history attributes protagonist over bystander NPC and supports direct editing', async () => {
        const host = configuredHost();
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-127';

        // Protagonist is 푸딩; 세령 (younger sister) is only mentioned as a bystander in the turn.
        await api.setPersona(S, '푸딩');
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'ec127-t1',
                turnIdx: 1,
                cleanU: '세령이가 방에서 자고 있는지 확인한 뒤 혜연을 현관 벽에 밀어붙이고 안으로 삽입했다.',
                cleanA: '혜연은 숨을 죽이며 내 목을 끌어안았다. "세령이가 깰지도 몰라요..." 혜연의 안이 뜨겁게 조여왔다.',
                packet: {
                    s: '현관에서 혜연과 관계',
                    loc: '푸딩의 집 현관',
                    time: '2026-12-08 밤',
                    cast: ['혜연', '세령'],
                    axes: { E: [] }
                }
            }
        });

        let st = plain(await api.getState(S));
        let rec = st.reader.gauges.sexHistory['혜연'];
        assert.ok(rec && rec.events.length === 1, '혜연 sex history recorded');
        assert.strictEqual(rec.events[0].partner, '푸딩', 'partner must be protagonist 푸딩, not bystander 세령');
        assert.strictEqual(rec.firstExperience.partner, '푸딩', 'firstExperience partner must be 푸딩');
        assert.strictEqual(st.reader.gauges.sexHistory['세령'], undefined, 'bystander 세령 must NOT receive sexHistory');
        assert.strictEqual(st.reader.gauges.intimacy['세령']?.excitement || 0, 0, 'bystander 세령 must stay at excitement=0');
        assert.ok(!st.reader.gauges.intimacy['세령']?.contraceptionReaction, 'bystander 세령 must NOT receive contraceptionReaction');
        let prompt = plain(await api.previewPrompt(S, '혜연을 다시 바라보았다.'));
        let live = String(prompt.readingsLive || '');
        assert.ok(live.includes('첫 경험 상대(기록상): 푸딩') && live.includes('상대 푸딩'), `readingsLive shows 푸딩: ${live}`);
        assert.ok(!live.includes('상대 세령') && !live.includes('첫 경험 상대(기록상): 세령'), `readingsLive must not blame 세령: ${live}`);

        // Direct editing via setGauge('sexHistory') updates both state and live readings immediately.
        const editRes = plain(await api.setGauge(S, 'sexHistory', '혜연', {
            firstExperience: { partner: '푸딩(주인공)', time: '2026-12-08 밤', loc: '푸딩의 집 거실', narrated: true },
            events: [{ ...rec.events[0], partner: '푸딩(주인공)', loc: '푸딩의 집 거실', locs: ['푸딩의 집 거실'] }],
            base: { encounters: 1, internal: 0, external: 0, condom: 0, unspecified: 0, ml: 0 }
        }));
        assert.strictEqual(editRes.ok, true, 'setGauge sexHistory succeeds');
        st = plain(await api.getState(S));
        rec = st.reader.gauges.sexHistory['혜연'];
        assert.strictEqual(rec.firstExperience.partner, '푸딩(주인공)', 'edited firstExperience partner persisted');
        assert.strictEqual(rec.events[0].partner, '푸딩(주인공)', 'edited event partner persisted');
        assert.strictEqual(rec.base.encounters, 1, 'edited base encounters persisted');
        prompt = plain(await api.previewPrompt(S, '혜연을 다시 바라보았다.'));
        live = String(prompt.readingsLive || '');
        assert.ok(live.includes('성관계 2회') && live.includes('푸딩(주인공)') && live.includes('푸딩의 집 거실'), `edited ledger reflected in prompt: ${live}`);

        // Reset via setGauge('sexHistory', ..., { reset: true }) clears ledger and removes reading.
        await api.setGauge(S, 'sexHistory', '혜연', { reset: true });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.sexHistory['혜연'], undefined, 'reset clears sexHistory record');
        prompt = plain(await api.previewPrompt(S, '혜연을 다시 바라보았다.'));
        live = String(prompt.readingsLive || '');
        assert.ok(!live.includes('성경험 이력'), `reset removes 성경험 이력 from live readings: ${live}`);
    });

    await test('128. Entity Core sleep attribution: no cross-character sleep bleed and reliable wake detection', async () => {
        const host = configuredHost();
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-128';
        await api.setPersona(S, '푸딩');

        // Turn 1: 세령 is sleeping while 푸딩 & 혜연 are awake in the same sentences.
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'ec128-t1', turnIdx: 1,
                cleanU: '푸딩은 잠들어 있는 세령을 두고 현관으로 나갔다.',
                cleanA: '혜연은 세령이 자고 있는 사이 푸딩에게 다가갔다.',
                packet: { s: '현관 대화', loc: '현관', time: '2026-12-08 밤', cast: ['푸딩', '혜연', '세령'], axes: { E: [] } }
            }
        });
        let st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.sleep['세령']?.asleep, true, '세령 is asleep');
        assert.strictEqual(Boolean(st.reader.gauges.sleep['푸딩']?.asleep), false, '푸딩 must NOT inherit 세령 sleep');
        assert.strictEqual(Number(st.reader.gauges.sleep['푸딩']?.depth || 0), 0, '푸딩 sleep depth stays 0');
        assert.strictEqual(Boolean(st.reader.gauges.sleep['혜연']?.asleep), false, '혜연 must NOT inherit 세령 sleep');
        assert.strictEqual(Number(st.reader.gauges.sleep['혜연']?.depth || 0), 0, '혜연 sleep depth stays 0');

        // Turn 2: 혜연 falls asleep.
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'ec128-t2', turnIdx: 2,
                cleanU: '푸딩은 잠든 여동생을 두고 거실로 왔다.',
                cleanA: '혜연은 피곤했는지 소파에 기대어 잠이 들었다.',
                packet: { s: '혜연 수면', loc: '거실', time: '2026-12-09 새벽', cast: ['푸딩', '혜연'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.sleep['혜연']?.asleep, true, '혜연 fell asleep');
        assert.strictEqual(Boolean(st.reader.gauges.sleep['푸딩']?.asleep), false, '푸딩 still awake despite 잠든 여동생');

        // Turn 3: 혜연 wakes up ("일어나서 / 몸을 일으켜") while 세령 is still sleeping in the same sentence.
        await api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: 'ec128-t3', turnIdx: 3,
                cleanU: '혜연에게 물을 건넸다.',
                cleanA: '세령이 방에서 자고 있는데 혜연은 몸을 일으켜 일어나서 물을 받아 마셨다.',
                packet: { s: '혜연 기상', loc: '거실', time: '2026-12-09 아침', cast: ['푸딩', '혜연', '세령'], axes: { E: [] } }
            }
        });
        st = plain(await api.getState(S));
        assert.strictEqual(st.reader.gauges.sleep['혜연']?.asleep, false, '혜연 woke up cleanly');
        assert.strictEqual(st.reader.gauges.sleep['혜연']?.depth, 0, '혜연 sleep depth reset to 0');
        assert.strictEqual(st.reader.gauges.sleep['세령']?.asleep, true, '세령 remains asleep when only 혜연 woke up');
        assert.strictEqual(Boolean(st.reader.gauges.sleep['푸딩']?.asleep), false, '푸딩 remains awake');
    });

    await test('129. Entity Core identity: honorific/title/kin/vocative/romanized variants of one person merge; distinct people stay apart', async () => {
        const host = configuredHost();
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const CASES = [
            // [label, first, second, expectedCount, expectedName]
            ['씨', '세령', '세령 씨', 1, '세령'], ['씨 nospace', '세령', '세령씨', 1, '세령'],
            ['vocative 이', '세령', '세령이', 1, '세령'], ['vocative 아', '세령', '세령아', 1, '세령'],
            ['님', '혜연', '혜연님', 1, '혜연'], ['양', '세령', '세령 양', 1, '세령'],
            ['언니', '혜연', '혜연 언니', 1, '혜연'], ['누나', '혜연', '혜연 누나', 1, '혜연'],
            ['spaced full', '유세령', '유 세령', 1, '유세령'], ['full→given+씨', '유세령', '세령 씨', 1, '유세령'],
            ['팀장', '김민수', '김민수 팀장', 1, '김민수'], ['surname+팀장님', '김민수', '김 팀장님', 1, '김민수'],
            ['선생님', '박지호', '박지호 선생님', 1, '박지호'], ['선배', '지호', '지호 선배', 1, '지호'],
            ['EN full/first', 'Alice Morgan', 'Alice', 1, 'Alice Morgan'], ['EN first/full', 'Alice', 'Alice Morgan', 1, 'Alice'],
            ['EN Dr', 'Morgan', 'Dr. Morgan', 1, 'Morgan'], ['EN Mr', 'Smith', 'Mr. Smith', 1, 'Smith'],
            ['JA さん', '桜', '桜さん', 1, '桜'], ['JA ちゃん', 'さくら', 'さくらちゃん', 1, 'さくら'],
            ['slash', '세령', '세령/Seryeong', 1, '세령'], ['romanized', '세령', 'Seryeong', 1, '세령'],
            ['1-syllable given', '이준', '준', 1, '이준'],
            // Variant seen first: the bare name is tracked, the raw form kept as an alias.
            ['rev 씨', '세령 씨', '세령', 1, '세령'], ['rev Dr', 'Dr. Morgan', 'Morgan', 1, 'Morgan'],
            ['rev 언니', '혜연 언니', '혜연', 1, '혜연'],
            // Controls: must remain separate people.
            ['ctl similar', '세령', '세라', 2, ''], ['ctl possessive', '민수', '민수의 언니', 2, ''],
            ['ctl EN surname', 'Alice Morgan', 'Alice Baker', 2, ''], ['ctl KO surname', '김민수', '이민수', 2, '']
        ];
        const bad = [];
        for (let i = 0; i < CASES.length; i += 1) {
            const [label, first, second, count, name] = CASES[i];
            const S = `chat-ec-129-${i}`;
            await api.setPersona(S, '푸딩');
            const mk = (id, t, who) => ({ scopeId: S, turn: { id, turnIdx: t, cleanU: `${who}에게 인사했다.`, cleanA: `${who}은(는) 고개를 끄덕였다. "${who}"`, packet: { s: `${who} 등장`, loc: '거실', time: '2026-12-08 밤', cast: [who], axes: { E: [{ key: `${who}.감정`, text: '차분함' }] } } } });
            await api.analyzeTurnNow(mk(`ec129-${i}-a`, 1, first));
            await api.analyzeTurnNow(mk(`ec129-${i}-b`, 2, second));
            const st = plain(await api.getState(S));
            const ents = Object.values(st.entities).filter(e => e.key !== '푸딩');
            if (ents.length !== count || (name && ents[0]?.name !== name)) {
                bad.push(`${label}: ${first} + ${second} => ${ents.map(e => e.name).join(', ')}`);
            }
        }
        assert.deepStrictEqual(bad, [], `identity variants:\n${bad.join('\n')}`);
    });

    await test('130. Entity Core 흡수: the card being viewed stays the main record and absorbs the selected character', async () => {
        const host = configuredHost();
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-130';
        await api.setPersona(S, '푸딩');
        await api.analyzeTurnNow({ scopeId: S, turn: { id: 'ec130-1', turnIdx: 1, cleanU: '골목을 살폈다.', cleanA: '수상한 남자가 모자를 눌러쓰고 서 있었다.', packet: { s: '골목 조우', loc: '골목', time: '2026-12-08 밤', cast: ['수상한 남자'], axes: { E: [{ key: '수상한 남자.기분', text: '경계함' }] } } } });
        await api.analyzeTurnNow({ scopeId: S, turn: { id: 'ec130-2', turnIdx: 2, cleanU: '이름을 물었다.', cleanA: '강태오가 명함을 내밀었다.', packet: { s: '정체 확인', loc: '카페', time: '2026-12-08 밤', cast: ['강태오'], axes: { E: [{ key: '강태오.기분', text: '차분함' }] } } } });

        // Stay on 강태오's card and absorb 수상한 남자 into it.
        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, entity: '강태오' });
        const overlay = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const html = () => overlay.innerHTML;
        const fake = (attr, action, data = {}, fields = null) => {
            const form = fields ? { querySelectorAll: () => Object.entries(fields).map(([name, value]) => ({ type: 'text', value, checked: false, getAttribute: k => (k === 'name' ? name : null) })) } : null;
            const node = { dataset: { ...data }, getAttribute: k => (k === attr ? action : null), closest: sel => (sel === '[data-ext-form]' ? form : null) };
            return { type: 'button', value: '', closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        const click = (action, data, fields) => overlay.dispatch('click', { target: fake('data-ext-action', action, data, fields) });
        assert.ok(html().includes('🔗 흡수') && !html().includes('🔗 병합<'), 'hero button reads 🔗 흡수');
        await click('ec-edit', { target: 'merge:강태오' });
        assert.ok(html().includes('다른 인물을 강태오에 흡수하기') && html().includes('name="f_absorb_source"') && html().includes('🔗 흡수 실행'), 'absorb form names the current card as the keeper');
        await click('ec-merge-entity', { key: '강태오' }, { f_absorb_source: '수상한 남자' });

        const st = plain(await api.getState(S));
        assert.ok(st.entities['강태오'] && !st.entities['수상한 남자'], `current card survives, selected one is absorbed: ${Object.keys(st.entities).join(',')}`);
        assert.strictEqual(st.entities['강태오'].name, '강태오');
        assert.ok(st.entities['강태오'].aliases.includes('수상한 남자'), 'absorbed name becomes an alias');
        assert.strictEqual(st.entities['강태오'].mentions, 2, 'mentions combined');
        const ed = plain(await api.getEdits(S));
        assert.strictEqual(ed.aliases?.['수상한 남자']?.targetKey, '강태오', 'alias redirects to the current card');

        // Later sightings of the absorbed name keep folding into the current card.
        await api.analyzeTurnNow({ scopeId: S, turn: { id: 'ec130-3', turnIdx: 3, cleanU: '다시 마주쳤다.', cleanA: '수상한 남자가 고개를 끄덕였다.', packet: { s: '재회', loc: '카페', time: '2026-12-09 낮', cast: ['수상한 남자'], axes: {} } } });
        const st2 = plain(await api.getState(S));
        assert.ok(st2.entities['강태오'] && !st2.entities['수상한 남자'], 'absorbed alias stays under 강태오');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('131. Memory backup carried to a new chat / updated bot: turns continue after the carried memory, extensions follow the new scene', async () => {
        const host = configuredHost();
        const NEW_PACKET = ['S: 에리스와 서지훈이 새벽 항구에서 카이를 만났다.', 'LOC: 새벽 항구 | TIME: 새벽 5시 | CAST: 에리스, 서지훈, 카이', 'E: 카이.태도 | 경계하며 배표를 내민다', 'W: 새벽 항구 | 짙은 안개로 출항 금지', 'N: 항구 조우 | 카이가 배표를 건넴', 'P: 출항 | 안개가 걷히기 전 배에 올라야 함'].join('\n');
        host.llmReply = (sys, body) => {
            const s = JSON.stringify(body);
            return (sys.includes('4-axis packet') || sys.includes('narrative memory archivist')) && s.includes('새채팅') && !s.includes('구채팅') ? NEW_PACKET : null;
        };
        const L = await bootCore(host);
        for (const f of [ENTITY, WORLD, STORY, JOURNAL]) host.install(f);
        await waitFor(() => ['libra.entity.core', 'libra.world.core', 'libra.story.author', 'libra.chat.journal'].every(id => linkedIds(host).includes(id)), 8000, 'extensions linked');
        await kernelOf(host).updateSettings('libra.world.core', { aiAnalysis: true, aiInterval: 2 });
        await kernelOf(host).updateSettings('libra.entity.core', { aiAnalysis: true, aiInterval: 2 });
        const W = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        const E = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const SA = host.sandboxOf('libra_story_author_core').LIBRA_StoryAuthorAPI;
        const CJ = host.sandboxOf('libra_chat_journal').LIBRA_ChatJournalAPI;
        const idle = async () => { await E.whenIdle(8000); await W.whenIdle(8000); await SA.whenIdle?.(8000); };
        const aiCalls = () => {
            const bodies = host.nativeFetchCalls.map(c => String(c.init?.body || ''));
            return { world: bodies.filter(b => b.includes('You are LIBRA World Core')).length, entity: bodies.filter(b => b.includes('You are LIBRA Entity Core')).length, story: bodies.filter(b => b.includes('[STAGE: LIBRA Story Author]')).length };
        };
        const msgs = (prefix, n, tag) => Array.from({ length: n }, (_, k) => k + 1).flatMap(i => [
            { role: 'user', chatId: `${prefix}-u${i}`, data: `${tag}${i}턴: 서지훈이 에리스에게 ${i}번째로 말한다.` },
            { role: 'char', chatId: `${prefix}-a${i}`, data: `${tag}${i}턴 응답: 에리스가 대답했다(${i}).` }
        ]);

        // Source chat: 14 turns at 종탑 광장, a journal snapshot of it
        host.mockChar.chats[0].message = [{ role: 'char', chatId: 'g0', data: '인사' }, ...msgs('A', 14, '구채팅 ')];
        for (let i = 0; i < 2; i += 1) { await L.Memory.syncNow({ excludeRecentTurns: 0 }); await idle(); }
        await CJ.recordSnapshot({ scopeId: 'chat-main-01' });
        assert.strictEqual(plain(await W.getState('chat-main-01')).meta.lastLoc, '종탑 광장');
        const backup = plain(await L.Memory.exportBackup({}));
        assert.strictEqual(backup.records.length, 14);
        for (const id of ['libra.entity.core', 'libra.world.core', 'libra.story.author', 'libra.chat.journal']) {
            assert.ok(backup.extensions?.[id]?.scoped && Object.keys(backup.extensions[id].scoped).length, `${id} chat data travels with the memory backup`);
        }

        // Updated bot: a new character whose chat has only its greeting -> 이어받기
        const v2 = { id: 'char-v2', chaId: 'char-v2', name: '에리스', chatPage: 0, chats: [{ id: 'chat-v2', name: 'v2', isStreaming: false, localLore: [], message: [{ role: 'char', chatId: 'v2g', data: 'v2 인사말' }] }], lorebook: [], globalLore: [] };
        host.mockChar = v2;
        host.dbState.characters = [v2];
        const res = plain(await L.Memory.importBackup(JSON.stringify(backup), 'migrate', {}));
        assert.strictEqual(res.mode, 'migrate');
        assert.strictEqual(res.liveTurnBase, 14, 'this chat continues after the carried 14 turns');
        assert.ok(res.extensions.restoredExtensions >= 4 && !res.extensions.skipped.length, JSON.stringify(res.extensions));
        await idle();
        const pv0 = plain(await L._internal.RequestPipeline.previewInjection({ userText: '종탑 문을 열자' }));
        assert.ok(pv0.ok && pv0.memoryChars > 0 && /자정/.test(pv0.combinedPrompt), 'carried memory is injected before the first new turn');
        assert.strictEqual(plain(await CJ.getState({ scopeId: 'chat-v2' })).snapshots.length, 0, 'the source chat journal snapshots are not this chat’s');

        const before = aiCalls();
        for (let n = 1; n <= 6; n += 1) {
            v2.chats[0].message = [v2.chats[0].message[0], ...msgs('C', n, '새채팅 ')];
            await L.Memory.syncNow({ excludeRecentTurns: 0 });
            await idle();
        }
        const scope = plain(await L.Memory.resolveScope(false));
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
        assert.deepStrictEqual(plain(store.manifest.activeChain.map(id => store.recordsById.get(id).turnIdx)), [15, 16, 17, 18, 19, 20], 'new chat turns are numbered after the carried memory');
        assert.strictEqual(store.manifest.inheritedIds.length, 14);
        const w = plain(await W.getState('chat-v2'));
        assert.strictEqual(w.meta.lastLoc, '새벽 항구', 'World Core follows the new chat scene');
        assert.strictEqual(w.meta.lastTurnIdx, 20);
        assert.ok(plain(await W.previewPrompt('chat-v2')).live.includes('Scene: 새벽 항구'), 'World Core live prompt shows the new scene');
        const e = plain(await E.getState('chat-v2'));
        assert.ok(e.entities['카이'] && e.meta.lastTurnIdx === 20, `Entity Core keeps counting from the carried turns: T${e.meta.lastTurnIdx}`);
        const after = aiCalls();
        assert.ok(after.world > before.world && after.entity > before.entity && after.story > before.story, `extension AI keeps running in the new chat: ${JSON.stringify({ before, after })}`);
        const pv = plain(await L._internal.RequestPipeline.previewInjection({ userText: '계속 간다' }));
        const cont = String(pv.combinedPrompt || '').split('\n');
        const ci = cont.findIndex(l => l.includes('CURRENT CONTINUITY STATE'));
        assert.ok(ci >= 0 && cont[ci].includes('latestTurn=T20') && !cont[ci + 1].includes('Lagging'), cont.slice(ci, ci + 2).join(' / '));
        assert.ok(cont.slice(ci, ci + 8).some(l => l.startsWith('- 에리스:') && l.includes('location=새벽 항구')), `continuity state follows the new scene: ${cont.slice(ci, ci + 6).join(' / ')}`);

        // '복원' into an unrelated empty chat would leave everything dormant: it is carried over instead
        const v3 = { id: 'char-v3', chaId: 'char-v3', name: '에리스', chatPage: 0, chats: [{ id: 'chat-v3', name: 'v3', isStreaming: false, localLore: [], message: [] }], lorebook: [], globalLore: [] };
        host.mockChar = v3;
        host.dbState.characters = [v3];
        const rr = plain(await L.Memory.importBackup(backup, 'restore', {}));
        assert.strictEqual(rr.switchedFrom, 'restore');
        assert.strictEqual(rr.mode, 'migrate');
        assert.strictEqual(rr.liveTurnBase, 14);
        const s3 = plain(await L.Memory.resolveScope(false));
        const st3 = await L.DbMemoryEngine.loadChatStore(s3.chatKey, s3.rawScopeId);
        assert.strictEqual(L.DbMemoryEngine.getActiveRecords(st3).length, 14, 'restored turns are active, not dormant');
        assert.strictEqual(st3.manifest.dormantCount, 0);
        assert.ok(plain(await L._internal.RequestPipeline.previewInjection({ userText: '종탑' })).memoryChars > 0);
        const scan = plain(await CJ.recordSnapshot({ scopeId: 'chat-v3' }));
        assert.strictEqual(scan.truncated, false, 'an empty new chat is not flagged as truncated from another chat’s snapshot');

        // 복원 into the chat the backup came from keeps its own meaning
        host.mockChar = v2;
        host.dbState.characters = [v2];
        const own = plain(await L.Memory.exportBackup({}));
        const rOwn = plain(await L.Memory.importBackup(own, 'restore', {}));
        assert.strictEqual(rOwn.mode, 'restore');
        assert.ok(!rOwn.switchedFrom);
        const stOwn = await L.DbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
        assert.deepStrictEqual(plain(stOwn.manifest.activeChain.map(id => stOwn.recordsById.get(id).turnIdx)), [15, 16, 17, 18, 19, 20]);
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('132. Per-task model routing: memory tasks + one row per AI extension (by manifest), aux off falls back to main, hub UI and global backup', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message.push(
            { role: 'user', name: 'User', chatId: 'msg-user-2', data: '서지훈이 종탑 열쇠를 꺼내 자물쇠에 맞춰 보았다.' },
            { role: 'char', name: '에리스', chatId: 'msg-char-2', data: '에리스가 "자정까지 십 분 남았어"라며 촛불을 열쇠 구멍에 비췄다.' }
        );
        const L = await bootCore(host);
        const cfg = L._internal.CORE_CONFIG;
        const MEMORY_AUTO = { memoryL0: 'auto', memoryL1: 'auto', memoryRework: 'auto' };
        assert.deepStrictEqual(plain(cfg.llmRouting), { ...MEMORY_AUTO, ext: {} }, 'memory tasks start on auto, no extension entries');
        assert.deepStrictEqual(plain(L.Config.get().llmRouting), { ...MEMORY_AUTO, ext: {} }, 'public config view carries the routing');

        const MAIN = 'https://main.example/v1';
        const AUX = 'https://aux.example/v1';
        await L.Config.update({
            llm: { provider: 'openai', url: MAIN, key: 'sk-main', model: 'main-model' },
            auxLlm: { enabled: true, provider: 'openai', url: AUX, key: 'sk-aux', model: 'aux-model' },
            memory: { autoEmbed: false }
        });
        const partText = (v) => (Array.isArray(v) ? v.map(b => b?.text || b?.content || '').join('\n') : String(v || ''));
        const llmCalls = (from) => host.nativeFetchCalls.slice(from).filter(c => String(c.url).includes('/chat/completions')).map((c) => {
            let body = {};
            try { body = JSON.parse(String(c.init?.body || '{}')); } catch (_) {}
            const text = (body.messages || []).map(m => partText(m?.content)).join('\n');
            const url = String(c.url);
            return { to: url.startsWith(AUX) ? 'aux' : (url.startsWith(MAIN) ? 'main' : url), model: body.model, text };
        });
        const kindOf = (c) => (c.text.includes('macro narrative archivist') ? 'L1' : ((c.text.includes('narrative memory archivist') || c.text.includes('4-axis packet')) ? 'L0' : 'other'));
        const routeOf = (from) => llmCalls(from).map(c => `${kindOf(c)}>${c.to}:${c.model}`);
        const setMemory = (patch) => L.Config.update({ llmRouting: { ...MEMORY_AUTO, ...patch } });
        const setExt = (ext) => L.Config.update({ llmRouting: { ext } });

        // 1) Memory: turn summary (L0) pinned to main, episode consolidation (L1) pinned to aux
        await setMemory({ memoryL0: 'primary', memoryL1: 'aux' });
        let mark = host.nativeFetchCalls.length;
        const syncRes = plain(await L.Memory.syncNow({ excludeRecentTurns: 0, episodeIntervalTurns: 2 }));
        assert.strictEqual(syncRes.ok, true, JSON.stringify(syncRes));
        assert.strictEqual(syncRes.summarizedL0, 2, JSON.stringify(syncRes));
        assert.strictEqual(syncRes.consolidatedEps, 1, JSON.stringify(syncRes));
        assert.deepStrictEqual(routeOf(mark), ['L0>main:main-model', 'L0>main:main-model', 'L1>aux:aux-model']);

        // 2) Manual re-analysis follows its own task, not the automatic L0/L1 choice
        const scope = plain(await L.Memory.resolveScope(false));
        const store = await L.DbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
        const rec = L.DbMemoryEngine.getActiveRecords(store)[0];
        const ep = L.DbMemoryEngine.getActiveEpisodes(store)[0];
        assert.ok(rec && ep, 'a turn and an episode exist');
        await setMemory({ memoryL0: 'aux', memoryL1: 'aux', memoryRework: 'primary' });
        mark = host.nativeFetchCalls.length;
        assert.strictEqual(plain(await L.Memory.reanalyzeTurn(scope.chatKey, rec.id)).ok, true);
        assert.strictEqual(plain(await L.Memory.resummarizeEpisode(scope.chatKey, ep.id)).ok, true);
        assert.deepStrictEqual(routeOf(mark), ['L0>main:main-model', 'L1>main:main-model'], 'memoryRework=primary');
        await setMemory({});
        mark = host.nativeFetchCalls.length;
        await L.Memory.reanalyzeTurn(scope.chatKey, rec.id);
        assert.deepStrictEqual(routeOf(mark), ['L0>aux:aux-model'], 'auto keeps the old aux-first behaviour');

        // 3) Hub with no AI extension connected: memory rows only, one short notice for extensions
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'ai' });
        const root = gui._root();
        const html = () => root.innerHTML;
        assert.ok(html().includes('작업별 담당 모델'));
        for (const k of Object.keys(MEMORY_AUTO)) assert.ok(html().includes(`data-bind="llmRouting.${k}"`), `select for ${k}`);
        assert.ok(html().includes('AI를 쓰는 확장이 연결되어 있지 않습니다'), 'empty notice without AI extensions');
        assert.ok(!html().includes('data-route-ext='), 'no extension rows yet');
        assert.ok(!html().includes('그 밖의 확장') && !html().includes('인물 분석'), 'no hard-coded extension rows');
        gui.close();

        // 4) A choice saved for an extension that is not installed yet is kept and applied once it connects
        await setExt({ 'libra.entity.core': 'primary', 'thirdparty.oracle': 'aux' });
        host.load(probeScript({ name: 'libra_entity_core', id: 'libra.entity.core', caps: ['llm:aux'], label: 'Entity Core' }), { quiet: true });
        host.load(probeScript({ name: 'libra_story_author_core', id: 'thirdparty.oracle', caps: ['llm:aux'], label: 'Oracle Probe', desc: '외부 개발자의 점술 도우미' }), { quiet: true });
        host.load(probeScript({ name: 'libra_world_core', id: 'thirdparty.silent', caps: ['memory:read'], label: 'Silent Probe' }), { quiet: true });
        await waitFor(() => ['libra.entity.core', 'thirdparty.oracle', 'thirdparty.silent'].every(id => linkedIds(host).includes(id)), 5000, 'probes linked');
        const entity = host.sandboxOf('libra_entity_core').__probe;
        const oracle = host.sandboxOf('libra_story_author_core').__probe;
        const extTo = async (probe, opts = {}) => {
            const from = host.nativeFetchCalls.length;
            const res = await probe.sdk.llm.call('EXT_ECHO', 'route?', opts);
            assert.strictEqual(res.content, 'ECHO:route?');
            return llmCalls(from).map(c => c.to);
        };

        // 5) Extensions route by their registered manifest id; the caller cannot change task or pin
        assert.deepStrictEqual(await extTo(entity), ['main'], 'entity core pinned to main before it was installed');
        assert.deepStrictEqual(await extTo(entity, { task: 'ext:thirdparty.oracle', profile: 'aux' }), ['main'], 'caller cannot pick another task or override a pin');
        assert.deepStrictEqual(await extTo(entity, { configOverride: { llmRouting: { ext: { 'libra.entity.core': 'aux' } } } }), ['main'], 'configOverride cannot replace the routing');
        assert.deepStrictEqual(await extTo(oracle, { profile: 'primary' }), ['aux'], 'external extension pinned to aux');
        await setExt({ 'thirdparty.oracle': 'auto' });
        assert.deepStrictEqual(await extTo(oracle), ['aux'], 'auto: extensions default to aux');
        assert.deepStrictEqual(await extTo(oracle, { profile: 'primary' }), ['main'], 'auto: an extension may still ask for main');
        assert.deepStrictEqual(plain(await entity.sdk.llm.getStatus()).route, { task: 'ext:libra.entity.core', mode: 'primary', profile: 'primary' });

        // 6) Fallback: aux pinned but aux off / incomplete -> main model
        await setMemory({ memoryRework: 'aux' });
        await setExt({ 'thirdparty.oracle': 'aux' });
        await L.Config.update({ auxLlm: { enabled: false } });
        mark = host.nativeFetchCalls.length;
        await L.Memory.reanalyzeTurn(scope.chatKey, rec.id);
        assert.deepStrictEqual(routeOf(mark), ['L0>main:main-model'], 'aux off -> main');
        assert.deepStrictEqual(await extTo(oracle), ['main'], 'aux off -> main for extensions');
        await L.Config.update({ auxLlm: { enabled: true, provider: 'claude', key: '' } });
        assert.deepStrictEqual(await extTo(oracle), ['main'], 'aux on but missing its key -> main');
        assert.strictEqual(plain(await oracle.sdk.llm.getStatus()).route.profile, 'primary');
        await L.Config.update({ auxLlm: { provider: 'openai', key: 'sk-aux' } });
        assert.deepStrictEqual(await extTo(oracle), ['aux'], 'aux complete again -> aux');

        // 7) Stored values are normalised: unknown modes -> auto, malformed ids dropped
        await L.Config.update({ llmRouting: { memoryL0: 'bogus', ext: { 'thirdparty.oracle': 'AUX', 'bad id!': 'aux', '': 'aux' } } });
        assert.strictEqual(cfg.llmRouting.memoryL0, 'auto');
        assert.strictEqual(cfg.llmRouting.ext['thirdparty.oracle'], 'aux');
        assert.deepStrictEqual(Object.keys(cfg.llmRouting.ext).sort(), ['libra.entity.core', 'thirdparty.oracle']);

        // 8) Hub rows: one per registered extension that declares llm:aux, named from its manifest
        await setMemory({});
        await gui.open({ page: 'ai' });
        const root2 = gui._root();
        const html2 = () => root2.innerHTML;
        assert.ok(html2().includes('data-route-ext="libra.entity.core"') && html2().includes('data-route-ext="thirdparty.oracle"'), 'AI extensions get rows');
        assert.ok(html2().includes('Oracle Probe') && html2().includes('외부 개발자의 점술 도우미'), 'external row uses its manifest name and description');
        assert.ok(!html2().includes('thirdparty.silent') && !html2().includes('Silent Probe'), 'an extension without llm:aux gets no row');
        assert.ok(!html2().includes('AI를 쓰는 확장이 연결되어 있지 않습니다'));
        assert.ok(/data-route-ext="libra\.entity\.core"[^>]*>(?:(?!<\/select>).)*<option value="primary" selected>/.test(html2()), 'entity row shows its stored pin');
        const pick = async (extId, value) => {
            const el = { getAttribute: (k) => (k === 'data-route-ext' ? extId : (k === 'data-rerender' ? '1' : null)), value, type: 'select-one', parentNode: root2 };
            await root2.dispatch('change', { target: el });
        };
        await pick('__proto__', 'aux');
        await pick('thirdparty.oracle', 'primary');
        await tick(5);
        assert.ok(html2().includes('저장하지 않은 변경 사항'), 'routing edits mark the AI section dirty');
        const bindSet = async (bind, value, type = 'text') => {
            const el = { getAttribute: (k) => (k === 'data-bind' ? bind : (k === 'data-rerender' ? '1' : null)), value, checked: Boolean(value), type, parentNode: root2 };
            await root2.dispatch('change', { target: el });
        };
        await bindSet('llmRouting.memoryL1', 'aux');
        await bindSet('auxLlm.enabled', false, 'checkbox');
        await tick(5);
        assert.ok(html2().includes('보조 모델이 꺼져 있거나 설정이 끝나지 않았습니다'), 'fallback notice follows the unsaved aux switch');
        assert.ok(html2().includes('(보조 모델을 쓸 수 없어 대체)'), 'aux-pinned rows show the main-model fallback');
        await bindSet('auxLlm.enabled', true, 'checkbox');
        await gui._act('save', { section: 'ai' });
        gui.close();
        assert.strictEqual(cfg.llmRouting.ext['thirdparty.oracle'], 'primary');
        assert.strictEqual(cfg.llmRouting.memoryL1, 'aux');
        assert.strictEqual(cfg.auxLlm.enabled, true);
        assert.ok(!Object.prototype.hasOwnProperty.call(cfg.llmRouting.ext, '__proto__'));
        assert.strictEqual(Object.getPrototypeOf(cfg.llmRouting.ext).aux, undefined, 'no prototype write from the UI');
        assert.deepStrictEqual(await extTo(oracle, { profile: 'aux' }), ['main'], 'the saved row routes the real call');

        // 9) Removing an extension drops its row but keeps its choice for a reinstall
        host.unload('libra_entity_core');
        await waitFor(() => !linkedIds(host).includes('libra.entity.core'), 3000, 'entity probe goodbye');
        await gui.open({ page: 'ai' });
        assert.ok(!gui._root().innerHTML.includes('data-route-ext="libra.entity.core"'), 'uninstalled extension has no row');
        gui.close();
        assert.strictEqual(cfg.llmRouting.ext['libra.entity.core'], 'primary', 'its stored choice survives');
        host.load(probeScript({ name: 'libra_entity_core', id: 'libra.entity.core', caps: ['llm:aux'], label: 'Entity Core' }), { quiet: true });
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 5000, 'entity probe back');
        assert.deepStrictEqual(await extTo(host.sandboxOf('libra_entity_core').__probe), ['main'], 'reinstall picks the stored choice up again');

        // 10) Global settings backup carries memory + per-extension routing; junk keys never reach Object.prototype
        const backup = plain(await L.Memory.exportGlobalBackup({}));
        const expected = { ...MEMORY_AUTO, memoryL1: 'aux', ext: { 'libra.entity.core': 'primary', 'thirdparty.oracle': 'primary' } };
        assert.deepStrictEqual(backup.coreConfig.llmRouting, expected);
        assert.strictEqual(backup.coreConfig.auxLlm.key, '', 'secrets stay out of the backup');
        await L.Config.update({ llmRouting: { ...MEMORY_AUTO, ext: { 'libra.entity.core': 'auto', 'thirdparty.oracle': 'auto' } } });
        const tampered = JSON.stringify(backup).replace('"ext":{', '"ext":{"__proto__":{"polluted":"aux"},"bad id!":"aux",');
        assert.ok(tampered.includes('"__proto__"'), 'tampered backup carries a __proto__ key');
        const imp = plain(await L.Memory.importGlobalBackup(tampered, {}));
        assert.strictEqual(imp.ok, true);
        assert.deepStrictEqual(plain(cfg.llmRouting), expected);
        assert.strictEqual(Object.getPrototypeOf(cfg).polluted, undefined, 'imported __proto__ did not pollute Object.prototype');
        assert.strictEqual(cfg.auxLlm.key, 'sk-aux', 'restore keeps the existing aux key');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('133. Post-chat assistant + closing user command blocks (비망록-style): never end with assistant, keep order and live placement', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const RP = L._internal.RequestPipeline;
        const staticCtx = '[LIBRA Static Context | role="archive"]\n[MEMORY RULES]';
        const liveCtx = '[LIBRA Live Context | role="live"]\n[ACTIVE SCENE]';

        // 1) Novel mode: chatId/removable chat turns, <collections> system block, post-chat assistant blocks (<prewriting> + prefill), closing user <compiler>
        const novelMsgs = [
            { role: 'system', content: '<charter>rules</charter>' },
            { role: 'user', memo: 'c1', chatId: 'c1', removable: true, content: '안녕' },
            { role: 'assistant', memo: 'c2', chatId: 'c2', removable: true, content: '반가워' },
            { role: 'user', memo: 'c3', chatId: 'c3', removable: true, content: '다음 화 진행해줘' },
            { role: 'system', content: '<collections>로어북 내용</collections>' },
            { role: 'assistant', content: '<prewriting>\n# My Notes for the Next Episode\n</prewriting>' },
            { role: 'assistant', content: '비망록 프리필 [2] 내용' },
            { role: 'user', content: '<compiler priority="high">\n# Compile Format\n</compiler>' }
        ];
        const outNovel = RP.injectTwoTierBlocks(novelMsgs, staticCtx, liveCtx, {
            chatIdSet: new Set(['c1', 'c2', 'c3']),
            lastUserText: '다음 화 진행해줘'
        });
        assert.strictEqual(outNovel[outNovel.length - 1].role, 'user', 'novel mode ends with user');
        assert.ok(outNovel[outNovel.length - 1].content.includes('<compiler'), 'closing <compiler> block stays last');
        const c1N = outNovel.findIndex(m => m.content === '안녕');
        const c3N = outNovel.findIndex(m => m.content === '다음 화 진행해줘');
        const staticN = outNovel.findIndex(m => String(m.content).startsWith('[LIBRA Static Context'));
        const liveN = outNovel.findIndex(m => String(m.content).startsWith('[LIBRA Live Context'));
        const prewriteN = outNovel.findIndex(m => String(m.content).includes('<prewriting>'));
        const prefillN = outNovel.findIndex(m => m.content === '비망록 프리필 [2] 내용');
        const compN = outNovel.findIndex(m => String(m.content).includes('<compiler'));
        assert.ok(staticN > 0 && staticN < c1N, 'Static context placed before first chat');
        assert.strictEqual(liveN + 1, c3N, 'Live context placed immediately before real user turn c3');
        assert.ok(c3N < prewriteN && prewriteN < prefillN && prefillN < compN, 'post-chat assistant blocks stay after c3 and before <compiler>');

        // 2) Multi-turn post-chat dialogue: assistant -> user -> assistant -> user -> user(<compiler>) -> user(<command>)
        const multiMsgs = [
            { role: 'system', content: '<charter>rules</charter>' },
            { role: 'user', memo: 'c1', chatId: 'c1', removable: true, content: '안녕' },
            { role: 'assistant', memo: 'c2', chatId: 'c2', removable: true, content: '반가워' },
            { role: 'user', memo: 'c3', chatId: 'c3', removable: true, content: '다음 화 진행해줘' },
            { role: 'system', content: '<collections>로어북 내용</collections>' },
            { role: 'assistant', content: '프리필 A1' },
            { role: 'user', content: '프리필 U1' },
            { role: 'assistant', content: '프리필 A2' },
            { role: 'user', content: '프리필 U2' },
            { role: 'user', content: '<compiler>형식</compiler>' },
            { role: 'user', content: '<command>실행</command>' }
        ];
        const outMulti = RP.injectTwoTierBlocks(multiMsgs, staticCtx, liveCtx, {
            chatIdSet: new Set(['c1', 'c2', 'c3']),
            lastUserText: '다음 화 진행해줘'
        });
        assert.strictEqual(outMulti[outMulti.length - 1].role, 'user');
        assert.strictEqual(outMulti[outMulti.length - 1].content, '<command>실행</command>');
        const tailStartMulti = outMulti.findIndex(m => m.content === '다음 화 진행해줘');
        assert.deepStrictEqual(
            plain(outMulti.slice(tailStartMulti).map(m => [m.role, m.content])),
            [
                ['user', '다음 화 진행해줘'],
                ['assistant', '프리필 A1'],
                ['user', '프리필 U1'],
                ['assistant', '프리필 A2'],
                ['user', '프리필 U2'],
                ['user', '<compiler>형식</compiler>'],
                ['user', '<command>실행</command>']
            ],
            'multi-turn post-chat dialogue preserves exact relative order and roles'
        );

        // 3) OOC mode: closing user command starts with '# 4. Chat Format' (matches PROMPT_META_USER_RE), both WITH and WITHOUT chatId/removable markers
        const oocWithMarkers = [
            { role: 'system', content: '<charter>rules</charter>' },
            { role: 'user', memo: 'c1', chatId: 'c1', removable: true, content: '안녕' },
            { role: 'assistant', memo: 'c2', chatId: 'c2', removable: true, content: '반가워' },
            { role: 'user', memo: 'c3', chatId: 'c3', removable: true, content: 'OOC 질문이야' },
            { role: 'system', content: '<collections>로어북 내용</collections>' },
            { role: 'assistant', content: 'OOC 대화 지침' },
            { role: 'user', content: '# 4. Chat Format\n</guidebook>' }
        ];
        const outOocMarked = RP.injectTwoTierBlocks(oocWithMarkers, staticCtx, liveCtx, {
            chatIdSet: new Set(['c1', 'c2', 'c3']),
            lastUserText: 'OOC 질문이야'
        });
        assert.strictEqual(outOocMarked[outOocMarked.length - 1].role, 'user', 'OOC (marked) ends with user');
        assert.ok(outOocMarked[outOocMarked.length - 1].content.startsWith('# 4. Chat Format'), 'OOC (marked) # 4. Chat Format stays last');
        const c3OocM = outOocMarked.findIndex(m => m.content === 'OOC 질문이야');
        const liveOocM = outOocMarked.findIndex(m => String(m.content).startsWith('[LIBRA Live Context'));
        assert.strictEqual(liveOocM + 1, c3OocM, 'OOC (marked) Live context placed before OOC 질문이야');
        assert.ok(outOocMarked.findIndex(m => m.content === 'OOC 대화 지침') < outOocMarked.length - 1, 'OOC 대화 지침 precedes # 4. Chat Format');

        const oocNoMarkers = oocWithMarkers.map(({ memo, chatId, removable, ...rest }) => rest);
        const outOocPlain = RP.injectTwoTierBlocks(oocNoMarkers, staticCtx, liveCtx, {
            lastUserText: 'OOC 질문이야'
        });
        assert.strictEqual(outOocPlain[outOocPlain.length - 1].role, 'user', 'OOC (no markers) ends with user');
        assert.ok(outOocPlain[outOocPlain.length - 1].content.startsWith('# 4. Chat Format'), 'OOC (no markers) # 4. Chat Format stays last');
        const c3OocP = outOocPlain.findIndex(m => m.content === 'OOC 질문이야');
        const liveOocP = outOocPlain.findIndex(m => String(m.content).startsWith('[LIBRA Live Context'));
        assert.strictEqual(liveOocP + 1, c3OocP, 'OOC (no markers) Live context placed before OOC 질문이야');

        // 4) Greeting-only chat: assistant(a0, chatId) with no real user chat yet, followed by post-chat assistant and closing user(<compiler>)
        const greetingMsgs = [
            { role: 'system', content: '<charter>rules</charter>' },
            { role: 'assistant', memo: 'a0', chatId: 'a0', removable: true, content: '첫 인사입니다.' },
            { role: 'system', content: '<collections>로어북 내용</collections>' },
            { role: 'assistant', content: '비망록 프리필 [2] 내용' },
            { role: 'user', content: '<compiler>형식</compiler>' }
        ];
        const outGreeting = RP.injectTwoTierBlocks(greetingMsgs, staticCtx, liveCtx, {
            chatIdSet: new Set(['a0']),
            lastUserText: ''
        });
        assert.strictEqual(outGreeting[outGreeting.length - 1].role, 'user', 'greeting-only chat ends with user');
        assert.strictEqual(outGreeting[outGreeting.length - 1].content, '<compiler>형식</compiler>');

        // 5) Intentional trailing assistant prefill (user(c3) -> assistant("{{prefill}}") with no trailing user) stays last
        const prefillOnlyMsgs = [
            { role: 'system', content: '<charter>rules</charter>' },
            { role: 'user', memo: 'c1', chatId: 'c1', removable: true, content: '앞선 질문' },
            { role: 'assistant', memo: 'c2', chatId: 'c2', removable: true, content: '앞선 답' },
            { role: 'user', memo: 'c3', chatId: 'c3', removable: true, content: '종탑 열쇠는 어디 있지?' },
            { role: 'assistant', content: '{{prefill}}' }
        ];
        const outPrefillOnly = RP.injectTwoTierBlocks(prefillOnlyMsgs, staticCtx, liveCtx, {
            chatIdSet: new Set(['c1', 'c2', 'c3']),
            lastUserText: '종탑 열쇠는 어디 있지?'
        });
        assert.strictEqual(outPrefillOnly[outPrefillOnly.length - 1].role, 'assistant', 'intentional trailing prefill stays assistant');
        assert.strictEqual(outPrefillOnly[outPrefillOnly.length - 1].content, '{{prefill}}');
        const c3P = outPrefillOnly.findIndex(m => m.content === '종탑 열쇠는 어디 있지?');
        const liveP = outPrefillOnly.findIndex(m => String(m.content).startsWith('[LIBRA Live Context'));
        assert.strictEqual(liveP + 1, c3P, 'Live context placed immediately before real user turn even with trailing prefill');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('134. HypaV3 Linker: imports modal summaries, incremental sync, LIBRA archive/split/live injection, memory slot warning & unload', async () => {
        const host = configuredHost();
        host.dbState.promptTemplate = [
            { type: 'plain', role: 'system', name: '메인 프롬프트', text: 'Core rules' },
            { type: 'memory', role: 'system', name: '💾3-1. 장기 기억 💾', text: '' },
            { type: 'chat', role: 'system', name: '대화 기록' }
        ];
        host.mockChar.chats[0].hypaV3Data = {
            categories: [{ id: 'cat-loc', name: '장소' }],
            summaries: [
                {
                    text: '에리스와 서지훈이 종탑 광장에서 처음 만나 열쇠를 찾기로 약속했다.',
                    chatMemos: ['msg-u-1', 'msg-a-1'],
                    isImportant: true,
                    categoryId: 'cat-loc',
                    tags: ['종탑', '약속']
                },
                {
                    text: '녹슨 톱니바퀴 옆에서 열쇠 홈을 발견했다.',
                    chatMemos: ['msg-u-2', 'msg-a-2'],
                    isImportant: false,
                    tags: ['단서']
                }
            ]
        };

        const L = await bootCore(host);
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(HYPAV3);
        await waitFor(() => linkedIds(host).includes('libra.hypav3.linker'), 6000, 'hypav3 linker linked');
        const api = host.sandboxOf('libra_hypav3_linker').LIBRA_HypaV3LinkerAPI;

        // 1) Initial import from HypaV3 modal
        const s1 = plain(await api.syncFromHypaV3({ scopeId: 'chat-main-01', force: true }));
        assert.strictEqual(s1.ok, true);
        assert.strictEqual(s1.added, 2);
        assert.strictEqual(s1.total, 2);

        let st = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.strictEqual(st.items[0].categoryName, '장소');
        assert.strictEqual(st.items[0].isImportant, true);
        assert.deepStrictEqual(st.items[0].tags, ['종탑', '약속']);

        // User edits item #2 and mutes nothing yet; incremental sync must preserve user overrides
        await api.updateItem(st.items[1].id, { editedText: '사용자 편집: 열쇠 홈이 톱니바퀴 옆에 있었다.' }, { scopeId: 'chat-main-01' });

        // 2) Incremental sync: update item #1 text & push new summary #3 into HypaV3 modal
        host.mockChar.chats[0].hypaV3Data.summaries[0].text = '에리스와 서지훈이 종탑 광장에서 자정 전 열쇠를 찾기로 약속했다.';
        host.mockChar.chats[0].hypaV3Data.summaries.push({
            text: '자정이 가까워지자 시계추가 울리기 시작했다.',
            chatMemos: ['msg-u-3', 'msg-a-3'],
            isImportant: false,
            tags: ['자정']
        });
        const s2 = plain(await api.syncFromHypaV3({ scopeId: 'chat-main-01' }));
        assert.strictEqual(s2.added, 1, 'newly accumulated HypaV3 summary imported');
        assert.strictEqual(s2.updated, 1, 'modified existing summary updated');
        assert.strictEqual(s2.total, 3, 'no duplicates created');
        st = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.strictEqual(st.items[1].editedText, '사용자 편집: 열쇠 홈이 톱니바퀴 옆에 있었다.', 'user editedText preserved across resync');

        // 3) Auto-sync on beforeRequest + LIBRA core archive injection
        host.mockChar.chats[0].hypaV3Data.summaries.push({
            text: '육중한 종소리가 울리며 비밀 서고 문이 열렸다.',
            chatMemos: ['msg-u-4', 'msg-a-4'],
            isImportant: false
        });
        const reqOut = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'user', content: '서고 안으로 들어간다.' }
        ], 'model');
        const archiveMsg = reqOut.find(m => String(m.content).includes('[HypaV3 Memory Archive]'));
        assert.ok(archiveMsg, 'LIBRA injects [HypaV3 Memory Archive]');
        assert.ok(archiveMsg.content.includes('비밀 서고 문이 열렸다.'), 'autoSync picks up newly added HypaV3 summary before prompt build');
        assert.ok(archiveMsg.content.includes('사용자 편집: 열쇠 홈이 톱니바퀴 옆에 있었다.'), 'edited archive item injected');
        assert.ok(archiveMsg.content.includes('[★ · 장소 | 종탑, 약속]'), 'important/category/tags metadata formatted');

        // 4) onlyImportant & split injection modes
        await kernelOf(host).updateSettings('libra.hypav3.linker', { onlyImportant: true });
        const impOnly = plain(await api.buildPromptContributions({ scopeId: 'chat-main-01' }));
        assert.strictEqual(impOnly.length, 1);
        assert.ok(impOnly[0].text.includes('자정 전 열쇠를 찾기로 약속했다') && !impOnly[0].text.includes('비밀 서고 문이 열렸다'));

        await kernelOf(host).updateSettings('libra.hypav3.linker', { onlyImportant: false, injectMode: 'split' });
        const splitOut = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'user', content: '주변을 살핀다.' }
        ], 'model');
        assert.ok(splitOut.some(m => String(m.content).includes('[HypaV3 Memory Archive]')), 'split mode injects archive tier');
        assert.ok(splitOut.some(m => String(m.content).includes('[HypaV3 Recent Memories]')), 'split mode injects live tier for recent summaries');

        // 5) Real RisuAI v3 sandbox behavior (getDatabase returns {} for promptTemplate): zero-IPC modal open + hostPrompt duplicate detection
        const hvSandboxApi = host.sandboxOf('libra_hypav3_linker').risuai;
        const origGetChar = hvSandboxApi.getCharacter;
        const origGetDb = hvSandboxApi.getDatabase;
        let modalGetCharCalls = 0;
        let modalGetDbCalls = 0;
        hvSandboxApi.getCharacter = async (...a) => { modalGetCharCalls += 1; return origGetChar(...a); };
        hvSandboxApi.getDatabase = async (keys, ...a) => {
            modalGetDbCalls += 1;
            const res = await origGetDb(keys, ...a);
            if (Array.isArray(keys) && keys.includes('promptTemplate')) return {};
            return res;
        };

        // Reset promptAudit via reload-free check on a fresh open (note: step 3/4 already ran clean requests, so first test duplicate then clean)
        // 5a) Simulate unremoved memory slot: outgoing RisuAI request already contains a HypaV3 summary
        await kernelOf(host).updateSettings('libra.hypav3.linker', { injectMode: 'archive', skipWhenDuplicateDetected: true });
        const dupReqOut = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'system', content: '<Past Events Summary>\n에리스와 서지훈이 종탑 광장에서 자정 전 열쇠를 찾기로 약속했다.\n</Past Events Summary>' },
            { role: 'user', content: '문을 연다.' }
        ], 'model');
        assert.ok(!dupReqOut.some(m => String(m.content).includes('[HypaV3 Memory Archive]')), 'skipWhenDuplicateDetected skips duplicate LIBRA injection');
        st = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.strictEqual(st.promptAudit.status, 'duplicate');
        assert.ok(st.promptAudit.matchedCount >= 1);
        const chkDupFallback = plain(await api.checkPromptMemorySlot({ scopeId: 'chat-main-01' }));
        assert.strictEqual(chkDupFallback.status, 'present');
        assert.strictEqual(chkDupFallback.source, 'hostPrompt');

        // Modal open makes zero getCharacter and zero getDatabase calls and shows duplicate alert
        modalGetCharCalls = 0;
        modalGetDbCalls = 0;
        const uiDup = await kernelOf(host).openUiApp('libra.hypav3.linker', { scopeId: 'chat-main-01' });
        assert.strictEqual(uiDup.ok, true);
        assert.strictEqual(modalGetCharCalls, 0, 'opening modal must not call getCharacter');
        assert.strictEqual(modalGetDbCalls, 0, 'opening modal must not block on getDatabase');
        const overlay = host.plugins.get('libra_hypav3_linker').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay && overlay.innerHTML.includes('실제 요청에서 HypaV3 중복 주입 감지됨') && !overlay.innerHTML.includes('읽지 못했습니다'), 'UI shows hostPrompt duplicate warning');

        // 5b) Once memory slot is removed, next request cleans promptAudit and UI shows verified-clean banner
        await kernelOf(host).updateSettings('libra.hypav3.linker', { skipWhenDuplicateDetected: false });
        const cleanReqOut = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'user', content: '안으로 들어간다.' }
        ], 'model');
        assert.ok(cleanReqOut.some(m => String(m.content).includes('[HypaV3 Memory Archive]')), 'resumes injection cleanly');
        st = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.strictEqual(st.promptAudit.status, 'clean');
        const uiClean = await kernelOf(host).openUiApp('libra.hypav3.linker', { scopeId: 'chat-main-01' });
        assert.strictEqual(uiClean.ok, true);
        assert.deepStrictEqual(plain(uiClean.tabs).map(t => t.id), ['archive', 'preview'], 'manual import moved out of main tabs');
        const overlayClean = host.plugins.get('libra_hypav3_linker').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlayClean && overlayClean.innerHTML.includes('중복 주입 없음 검증됨') && !overlayClean.innerHTML.includes('hv3-confirm-removed'), 'UI shows verified-clean banner only after real check and has no self-confirm button');

        // 5c) Direct DB check fallback when host allows promptTemplate
        hvSandboxApi.getDatabase = origGetDb;
        const chkDbPresent = plain(await api.checkPromptMemorySlot({ scopeId: 'chat-main-01', force: true }));
        assert.strictEqual(chkDbPresent.status, 'present');
        assert.strictEqual(chkDbPresent.source, 'database');
        assert.strictEqual(chkDbPresent.slots[0].name, '💾3-1. 장기 기억 💾');
        host.dbState.promptTemplate = host.dbState.promptTemplate.filter(b => b.type !== 'memory');
        const chkDbClean = plain(await api.checkPromptMemorySlot({ scopeId: 'chat-main-01', force: true }));
        assert.strictEqual(chkDbClean.status, 'clean');

        // 6) Settings page JSON file upload (incl. nested RisuAI chat hypaV3Data export) & manual fallback + unload cleanup
        const uiSettings = await kernelOf(host).openUiApp('libra.hypav3.linker', { scopeId: 'chat-main-01', tab: '@settings' });
        assert.strictEqual(uiSettings.ok, true);
        const overlaySettings = host.plugins.get('libra_hypav3_linker').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlaySettings && overlaySettings.innerHTML.includes('data-ext-change="hv3-upload-json"') && overlaySettings.innerHTML.includes('JSON 파일 업로드'), 'JSON file upload UI renders inside Settings');

        const makeFileTarget = (file) => {
            const node = {
                type: 'file',
                files: [file],
                value: file ? `C:\\fakepath\\${file.name}` : '',
                dataset: {},
                getAttribute: k => (k === 'data-ext-change' ? 'hv3-upload-json' : null),
                closest: sel => (sel === '[data-ext-change]' ? node : null),
            };
            return node;
        };
        const countBeforeUpload = plain(await api.getState({ scopeId: 'chat-main-01' })).items.length;
        await overlaySettings.dispatch('change', {
            target: makeFileTarget({
                name: 'hypa.json',
                size: 120,
                text: async () => JSON.stringify({ data: { hypaV3Data: { summaries: [{ text: '파일 업로드 기억', isImportant: true }] } } }),
            }),
        });
        st = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.strictEqual(st.items.length, countBeforeUpload + 1, 'JSON file upload adds summary');
        assert.ok(st.items.some(it => it.rawText === '파일 업로드 기억' && it.isImportant), 'nested hypaV3Data JSON parsed cleanly');

        // Invalid JSON file does not add garbage entries
        await overlaySettings.dispatch('change', {
            target: makeFileTarget({
                name: 'bad.json',
                size: 12,
                text: async () => 'not valid json',
            }),
        });
        assert.strictEqual(plain(await api.getState({ scopeId: 'chat-main-01' })).items.length, countBeforeUpload + 1, 'invalid JSON rejected without adding entries');

        const manJson = plain(await api.importManual(JSON.stringify({ summaries: [{ text: '수동 JSON 기억', isImportant: true }] }), { scopeId: 'chat-main-01' }));
        assert.strictEqual(manJson.added, 1);
        const manText = plain(await api.importManual('첫 번째 수동 메모\n\n두 번째 수동 메모', { scopeId: 'chat-main-01' }));
        assert.strictEqual(manText.added, 2);

        // 7) LIBRA embedding connection: status, vector indexing, idempotency, semantic search, UI & recall in beforeRequest
        const embStatus = plain(await api.getEmbeddingStatus());
        assert.strictEqual(embStatus.configured, true);
        assert.strictEqual(embStatus.provider, 'openai');
        assert.strictEqual(embStatus.model, 'text-embedding-3-small');

        const emb1 = plain(await api.embedMissingItems({ scopeId: 'chat-main-01', force: true }));
        assert.strictEqual(emb1.ok, true);
        assert.strictEqual(emb1.indexed, emb1.total);
        assert.ok(emb1.embedded > 0, 'all archive items embedded');

        const emb2 = plain(await api.embedMissingItems({ scopeId: 'chat-main-01' }));
        assert.strictEqual(emb2.ok, true);
        assert.strictEqual(emb2.embedded, 0, 'already-embedded items are skipped');

        await api.importManual('종탑과 서지훈의 오래된 비망록 단서', { scopeId: 'chat-main-01' });
        await api.importManual('평범한 오늘의 날씨 메모', { scopeId: 'chat-main-01' });
        await api.embedMissingItems({ scopeId: 'chat-main-01' });

        const searchRes = plain(await api.searchMemories('종탑 서지훈', { scopeId: 'chat-main-01', minSimilarity: 0.2 }));
        assert.strictEqual(searchRes.ok, true);
        assert.ok(searchRes.matches.length >= 2 && searchRes.matches[0].score > 0.2, 'semantic search returns scored matches');
        assert.ok(searchRes.matches.some(m => m.item.rawText.includes('종탑과 서지훈의 오래된 비망록 단서')), 'semantic match includes matching non-important note');

        const uiEmb = await kernelOf(host).openUiApp('libra.hypav3.linker', { scopeId: 'chat-main-01' });
        assert.strictEqual(uiEmb.ok, true);
        const overlayEmb = host.plugins.get('libra_hypav3_linker').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlayEmb && overlayEmb.innerHTML.includes('hv3-embed-sync') && overlayEmb.innerHTML.includes('🧲 임베딩'), 'UI displays embedding sync button and item badge');

        // With maxSummaries=4 (3 important items + 1 semantic slot), embedding recall pulls the older matching non-important note instead of the newer unrelated note
        await kernelOf(host).updateSettings('libra.hypav3.linker', { injectMode: 'archive', onlyImportant: false, maxSummaries: 4, useEmbedding: true, minSimilarity: 0.2 });
        const embReqOut = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'user', content: '종탑 서지훈 단서를 확인한다.' }
        ], 'model');
        const embArchiveMsg = embReqOut.find(m => String(m.content).includes('[HypaV3 Memory Archive]'));
        assert.ok(embArchiveMsg && embArchiveMsg.content.includes('종탑과 서지훈의 오래된 비망록 단서'), 'semantic recall prioritizes matching memory within maxSummaries cap');
        assert.ok(!embArchiveMsg.content.includes('평범한 오늘의 날씨 메모'), 'unrelated newer note excluded when cap=4');

        host.unload('libra_hypav3_linker');
        assert.strictEqual(host.sandboxOf('libra_hypav3_linker')?.LIBRA_HypaV3LinkerAPI, undefined, 'global API cleaned up on unload');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('135. Ollama local embedding auto-populates http://localhost:11434/api/embed and normalizes chat/v1 URLs', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        const origNativeFetch = host.sandboxOf(CORE_NAME).risuai.nativeFetch;
        const ollamaEmbedCalls = [];
        host.sandboxOf(CORE_NAME).risuai.nativeFetch = async (url, init = {}) => {
            if (String(url).includes('/api/embed')) {
                ollamaEmbedCalls.push({ url: String(url), init });
                return {
                    ok: true,
                    status: 200,
                    headers: { get: () => 'application/json' },
                    json: async () => ({ embeddings: [[0.11, 0.22, 0.33, 0.44]] }),
                    text: async () => JSON.stringify({ embeddings: [[0.11, 0.22, 0.33, 0.44]] })
                };
            }
            return origNativeFetch(url, init);
        };

        // 1) normalizeCoreConfig auto-fills http://localhost:11434/api/embed when provider is ollama and url is empty
        await L.Config.update({ embed: { provider: 'ollama', url: '', model: 'qwen3-embedding:8b', key: '' } });
        assert.strictEqual(L.Config.get().embed.url, 'http://localhost:11434/api/embed', 'empty ollama embed url defaults to http://localhost:11434/api/embed');

        // Custom ollama embed url is preserved
        await L.Config.update({ embed: { provider: 'ollama', url: 'http://192.168.0.5:11434/api/embed', model: 'qwen3-embedding:8b', key: '' } });
        assert.strictEqual(L.Config.get().embed.url, 'http://192.168.0.5:11434/api/embed', 'custom ollama embed url preserved');

        // 2) LibraGUI embed tab auto-fills http://localhost:11434/api/embed when switching to ollama and clears it when switching away
        await L.Config.update({ embed: { provider: 'openai', url: 'http://localhost:11434/v1/chat/completions', model: 'qwen3-embedding:8b', key: '' } });
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'embed' });
        const root = gui._root();
        const bindSet = async (bind, value, type = 'text', rerender = '1') => {
            const el = {
                getAttribute: (k) => (k === 'data-bind' ? bind : (k === 'data-rerender' ? rerender : null)),
                value,
                checked: Boolean(value),
                type,
                parentNode: root
            };
            await root.dispatch('change', { target: el });
        };

        await bindSet('embed.provider', 'ollama');
        await tick(5);
        assert.ok(root.innerHTML.includes('value="http://localhost:11434/api/embed"'), 'GUI input auto-fills http://localhost:11434/api/embed when Ollama is selected');
        assert.ok(root.innerHTML.includes('placeholder="nomic-embed-text"'), 'GUI model placeholder switches to nomic-embed-text');

        await gui._act('save', { section: 'embed' });
        assert.strictEqual(L.Config.get().embed.provider, 'ollama');
        assert.strictEqual(L.Config.get().embed.url, 'http://localhost:11434/api/embed');

        // Connection test with auto-filled URL hits http://localhost:11434/api/embed
        await gui._act('test-embed', { profile: 'embed' });
        assert.ok(root.innerHTML.includes('연결 성공') && root.innerHTML.includes('4차원'), 'GUI test-embed succeeds with 4-dim vector');
        assert.strictEqual(ollamaEmbedCalls[0]?.url, 'http://localhost:11434/api/embed');

        // Switching away from ollama clears the auto-filled localhost ollama endpoint
        await bindSet('embed.provider', 'openai');
        await tick(5);
        assert.ok(!root.innerHTML.includes('value="http://localhost:11434/api/embed"'), 'switching provider away from ollama clears auto-filled ollama embed URL');
        gui.close();

        // 3) Defensive URL normalization in OllamaCloudProvider.getEmbedding strips /v1/chat/completions and /v1
        const countBefore = ollamaEmbedCalls.length;
        await L.Config.update({ embed: { provider: 'ollama', url: 'http://localhost:11434/v1/chat/completions', model: 'qwen3-embedding:8b', key: '' } });
        const testRes = plain(await L.Embedding.test());
        assert.strictEqual(testRes.ok, true);
        assert.strictEqual(testRes.dims, 4);
        assert.strictEqual(ollamaEmbedCalls[countBefore]?.url, 'http://localhost:11434/api/embed', 'chat/completions suffix normalized to /api/embed');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('136. 손요약 Hand Summary: own prompt → plain-prose draft, review/edit, turn-range rewrite, always-active chat lorebook', async () => {
        const HAND = 'extensions/libra_hand_summary.js';
        const host = configuredHost();
        const story = [
            ['종탑 광장 앞에서 서지훈과 에리스가 만났다.', '에리스가 촛불을 들어 보이며 "자정 전까지 종탑 문을 열어야 해"라고 말했다.'],
            ['서지훈이 녹슨 열쇠를 꺼낸다.', '에리스는 열쇠 홈의 문양을 보고 숨을 삼켰다. "이건 종지기 조합의 표식이야."'],
            ['둘은 종탑 계단을 오른다.', '계단 중턱에서 종소리가 울리고, 벽의 그림자가 움직였다.'],
            ['서지훈이 에리스의 손을 잡는다.', '에리스는 손을 빼지 않고 작게 고맙다고 말했다.'],
            ['꼭대기 문을 연다.', '문 너머에는 오래된 서고가 있었고, 먼지 쌓인 일지가 펼쳐져 있었다.'],
            ['일지를 읽는다.', '일지에는 마지막 종지기가 자정에 사라졌다는 기록이 남아 있었다.']
        ];
        host.mockChar.chats[0].message = story.flatMap(([u, a], i) => [
            { role: 'user', name: 'User', chatId: `hs-u-${i + 1}`, data: u },
            { role: 'char', name: '에리스', chatId: `hs-a-${i + 1}`, data: a }
        ]);
        host.mockChar.chats[0].localLore = [{ key: '종탑', secondkey: '', comment: '사용자 로어', content: '종탑은 자정에 봉인된다.', mode: 'normal', insertorder: 50, alwaysActive: false, selective: false, id: 'user-lore-1' }];
        const L = await bootCore(host);
        await L.Config.update({ memory: { excludeRecentTurns: 0 } });
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        host.install(HAND);
        await waitFor(() => linkedIds(host).includes('libra.hand.summary'), 6000, 'hand summary linked');
        const S = { scopeId: 'chat-main-01' };
        const api = host.sandboxOf('libra_hand_summary').LIBRA_HandSummaryAPI;
        assert.ok(api, 'LIBRA_HandSummaryAPI exposed');
        assert.deepStrictEqual(host.permissionRequests.filter(r => r.by === 'libra_hand_summary').map(r => r.permission), ['db', 'dbWrite'], 'declares DB read + write (chat lorebook)');
        const ours = () => plain(host.mockChar.chats[0].localLore).filter(e => String(e.id).startsWith('libra-hand-summary:'));
        const setHs = async (patch, check) => {
            await kernelOf(host).updateSettings('libra.hand.summary', patch);
            await waitFor(check, 3000, `hand summary settings ${JSON.stringify(patch)}`);
        };

        // 1) Turns are read from LIBRA memory, with LIBRA's turn numbers
        const turns = plain(await api.loadTurns(S));
        assert.strictEqual(turns.source, 'libra');
        assert.deepStrictEqual(turns.turns.map(t => t.turnIdx), [1, 2, 3, 4, 5, 6]);

        // 2) The built-in prompt asks for prose; the request itself demands no format
        const prompts = plain(await api.getPrompts());
        assert.strictEqual(prompts.activeId, 'default');
        assert.ok(prompts.presets[0].text.includes('평서문'), 'default prompt asks for plain prose');
        const calls = [];
        host.llmReply = (sys, body) => {
            const usr = (body?.messages || []).filter(m => m?.role !== 'system').map(m => String(m?.content || '')).join('\n');
            if (!usr.includes('[대화 원문 ·')) return null;
            calls.push({ sys, usr });
            if (usr.includes('[고칠 요청]')) return '에리스와 서지훈은 종탑 광장에서 만나 자정 전에 종탑 문을 열기로 했다. 서지훈이 꺼낸 열쇠에는 종지기 조합의 표식이 있었다.';
            if (sys.includes('세 문장으로')) return '짧은 기억이다.';
            return '<thinking>구간을 훑어본다</thinking>\n에리스와 서지훈은 종탑 광장에서 만나 자정 전에 종탑 문을 열기로 했다.\n\n서지훈이 녹슨 열쇠를 꺼냈다.';
        };

        // 3) AI draft for turns 1~3: reasoning dropped, prose kept, nothing written yet
        assert.strictEqual(plain(await api.generate({ ...S, start: 3, end: 1 })).reason, 'bad_range');
        assert.strictEqual(plain(await api.generate({ ...S, start: 40, end: 60 })).reason, 'no_turns');
        const g1 = plain(await api.generate({ ...S, start: 1, end: 3 }));
        assert.strictEqual(g1.ok, true, JSON.stringify(g1));
        assert.strictEqual(g1.draft.text, '에리스와 서지훈은 종탑 광장에서 만나 자정 전에 종탑 문을 열기로 했다.\n\n서지훈이 녹슨 열쇠를 꺼냈다.');
        assert.ok(calls[0].sys.includes('평서문') && calls[0].sys.includes('1~3턴'), '{{start}}~{{end}} filled into the user prompt');
        assert.ok(calls[0].usr.includes('[1턴]') && calls[0].usr.includes('[3턴]') && !calls[0].usr.includes('[4턴]'), 'only the chosen turns are sent');
        assert.ok(calls[0].usr.includes('에리스: 에리스가 촛불을 들어 보이며'), 'speaker names label the source');
        assert.ok(!/json|yaml|markdown|마크다운/i.test(calls[0].usr), 'the request body asks for no structured format');
        assert.strictEqual(ours().length, 0, 'a draft is not written to the lorebook');
        assert.strictEqual(host.mockChar.chats[0].localLore.length, 1);

        // 4) Edited by hand and saved → memory + always-active entry; the user's own lore is kept as is
        const sv1 = plain(await api.saveDraft({ ...S, text: `${g1.draft.text} 에리스는 그 표식을 알아보았다.` }));
        assert.strictEqual(sv1.ok, true, JSON.stringify(sv1));
        assert.strictEqual(sv1.memory.edited, true, 'hand edit recorded');
        assert.strictEqual(sv1.lore.ok, true, JSON.stringify(sv1.lore));
        let lore = plain(host.mockChar.chats[0].localLore);
        assert.deepStrictEqual(lore[0], { key: '종탑', secondkey: '', comment: '사용자 로어', content: '종탑은 자정에 봉인된다.', mode: 'normal', insertorder: 50, alwaysActive: false, selective: false, id: 'user-lore-1' });
        assert.strictEqual(lore.length, 2);
        assert.ok(lore[1].id.startsWith('libra-hand-summary:'));
        assert.strictEqual(lore[1].alwaysActive, true);
        assert.strictEqual(lore[1].mode, 'normal');
        assert.strictEqual(lore[1].comment, '📝 손요약 · 1~3턴');
        assert.strictEqual(lore[1].content, '[지난 이야기 · 1~3턴]\n에리스와 서지훈은 종탑 광장에서 만나 자정 전에 종탑 문을 열기로 했다.\n\n서지훈이 녹슨 열쇠를 꺼냈다. 에리스는 그 표식을 알아보았다.');
        assert.strictEqual(host.mockChar.chats[0].message.length, 12, 'messages untouched by the lore write');

        // 5) Turn range changed (1~3 → 1~4) and rewritten: fresh with a request, then revised per instruction
        let st = plain(await api.getState(S));
        const memA = st.memories[0].id;
        const g2 = plain(await api.generate({ ...S, start: 1, end: 4, targetId: memA, extra: '손을 잡은 장면도 넣어 줘' }));
        assert.ok(g2.ok && g2.draft.targetId === memA, JSON.stringify(g2));
        assert.ok(calls[1].usr.includes('[4턴]') && calls[1].usr.includes('[추가 요청]\n손을 잡은 장면도 넣어 줘'));
        const g3 = plain(await api.generate({ ...S, start: 1, end: 4, targetId: memA, mode: 'revise', baseText: g2.draft.text, extra: '열쇠의 표식을 꼭 넣어 줘' }));
        assert.ok(g3.ok, JSON.stringify(g3));
        assert.ok(calls[2].usr.includes(`[지금 기억]\n${g2.draft.text}`) && calls[2].usr.includes('[고칠 요청]\n열쇠의 표식을 꼭 넣어 줘'));
        assert.ok(g3.draft.text.includes('종지기 조합의 표식'));
        const sv2 = plain(await api.saveDraft(S));
        assert.ok(sv2.ok && sv2.rewrote, JSON.stringify(sv2));
        st = plain(await api.getState(S));
        assert.deepStrictEqual(st.memories.map(m => [m.id, m.start, m.end, m.edited]), [[memA, 1, 4, false]], 'the same memory now covers 1~4');
        assert.ok(ours()[0].content.startsWith('[지난 이야기 · 1~4턴]\n'));

        // 6) Next stretch gets the previous memory; an overlapping hand-written draft replaces it on request
        const g4 = plain(await api.generate({ ...S, start: 5, end: 6 }));
        assert.ok(g4.ok);
        assert.ok(calls[3].usr.includes('[바로 앞 기억 · 1~4턴]'), 'previous memory sent for continuity');
        assert.ok(plain(await api.saveDraft(S)).ok);
        const blank = plain(await api.createBlankDraft({ ...S, start: 5, end: 6 }));
        assert.ok(blank.ok && blank.draft.text === '' && blank.draft.source === 'manual');
        assert.strictEqual(plain(await api.saveDraft(S)).reason, 'empty', 'an empty memory is refused');
        await api.updateDraft({ text: '서고에서 마지막 종지기가 자정에 사라졌다는 일지를 찾았다.' }, S);
        const sv3 = plain(await api.saveDraft({ ...S, replaceOverlaps: true }));
        assert.strictEqual(sv3.replaced, 1);
        st = plain(await api.getState(S));
        assert.deepStrictEqual(st.memories.map(m => [m.start, m.end, m.source]), [[1, 4, 'ai'], [5, 6, 'manual']]);
        assert.deepStrictEqual(ours().map(e => [e.comment, e.insertorder, e.alwaysActive]), [['📝 손요약 · 1~4턴', 100, true], ['📝 손요약 · 5~6턴', 101, true]]);
        const memB = st.memories[1].id;

        // 7) Direct edits and the per-memory switch follow into the lorebook
        const up = plain(await api.updateMemory(memB, { text: '서고의 일지에는 마지막 종지기가 자정에 사라졌다고 적혀 있었다.' }, S));
        assert.ok(up.ok && up.changed && up.lore.ok, JSON.stringify(up));
        assert.ok(ours()[1].content.endsWith('사라졌다고 적혀 있었다.'));
        assert.ok(plain(await api.setMemoryEnabled(memB, false, S)).lore.ok);
        assert.strictEqual(ours().length, 1, 'switched-off memory leaves the lorebook');
        await api.setMemoryEnabled(memB, true, S);
        assert.strictEqual(ours().length, 2);

        // 8) Edited by hand in RisuAI's lorebook: noticed, taken back, always-active restored
        const liveLore = host.mockChar.chats[0].localLore;
        const li = liveLore.findIndex(e => e.id === `libra-hand-summary:${memA}`);
        liveLore[li] = { ...liveLore[li], content: '[지난 이야기 · 1~4턴]\n로어북에서 직접 고친 기억이다.', alwaysActive: false };
        const ins = plain(await api.inspectLore(S));
        assert.deepStrictEqual([ins.edited.length, ins.alwaysOff, ins.inSync], [1, 1, false]);
        const imp = plain(await api.importLoreEdits(S));
        assert.strictEqual(imp.imported, 1, JSON.stringify(imp));
        assert.strictEqual(plain(await api.getState(S)).memories[0].text, '로어북에서 직접 고친 기억이다.');
        assert.ok(ours().every(e => e.alwaysActive === true), 'sync turns always-active back on');
        assert.strictEqual(plain(await api.inspectLore(S)).inSync, true);

        // 9) One combined entry, without the label line
        await setHs({ loreLayout: 'combined', loreLabel: '' }, async () => plain(await api.buildLoreEntries(S)).length === 1);
        assert.ok(plain(await api.syncLore(S)).ok);
        st = plain(await api.getState(S));
        assert.deepStrictEqual(ours().map(e => [e.id, e.content, e.alwaysActive]), [['libra-hand-summary:all', `${st.memories[0].text}\n\n${st.memories[1].text}`, true]]);
        assert.strictEqual(host.mockChar.chats[0].localLore[0].id, 'user-lore-1');
        await setHs({ loreLayout: 'each', loreLabel: '지난 이야기' }, async () => plain(await api.buildLoreEntries(S)).length === 2);

        // 10) Write guards: denied DB write is reported, a streaming reply and another open chat are never written into
        host.permissions.dbWrite = false;
        const denied = plain(await api.updateMemory(memB, { text: '권한 없이 고친 기억이다.' }, S));
        assert.ok(denied.ok && denied.lore.ok === false && denied.lore.reason === 'not_saved', JSON.stringify(denied));
        assert.ok(!ours().some(e => e.content.includes('권한 없이')));
        assert.ok(plain(await api.getState(S)).lore.lastError.includes('DB 쓰기 권한'));
        host.permissions.dbWrite = true;
        host.mockChar.chats[0].isStreaming = true;
        assert.strictEqual(plain(await api.syncLore(S)).reason, 'streaming');
        host.mockChar.chats[0].isStreaming = false;
        assert.strictEqual(plain(await api.syncLore({ scopeId: 'chat-other' })).reason, 'chat_changed');
        const resync = plain(await api.syncLore(S));
        assert.ok(resync.ok && resync.count === 2, JSON.stringify(resync));
        assert.ok(ours()[1].content.includes('권한 없이 고친 기억이다.'));
        assert.strictEqual(plain(await api.getState(S)).lore.lastError, '');

        // 11) Saved prompt presets with placeholders
        const np = plain(await api.savePrompt({ name: '짧게', text: '{{char}}의 {{range}} 이야기를 세 문장으로 써라.' }));
        assert.ok(np.ok && np.created);
        await api.setActivePrompt(np.preset.id);
        assert.strictEqual(plain(await api.getPrompts()).activeId, np.preset.id);
        const g5 = plain(await api.generate({ ...S, start: 2, end: 2, promptId: np.preset.id }));
        assert.ok(g5.ok && g5.draft.promptName === '짧게');
        assert.strictEqual(calls[calls.length - 1].sys, '에리스의 2턴 이야기를 세 문장으로 써라.');
        assert.strictEqual(plain(await api.deletePrompt('default')).ok, false, 'the built-in prompt stays');
        await api.discardDraft(S);

        // 12) Raw chat messages as the source, numbered like LIBRA
        await setHs({ turnSource: 'chat' }, async () => plain(await api.loadTurns(S)).source === 'chat');
        const ct = plain(await api.loadTurns(S));
        assert.deepStrictEqual(ct.turns.map(t => t.turnIdx), [1, 2, 3, 4, 5, 6]);
        assert.strictEqual(ct.turns[1].a, turns.turns[1].a);
        await setHs({ turnSource: 'auto' }, async () => plain(await api.loadTurns(S)).source === 'libra');

        // 13) The app: write a draft from a range, save it over the overlapping memory, check the lorebook tab
        const opened = await kernelOf(host).openUiApp('libra.hand.summary', S);
        assert.strictEqual(opened.ok, true, JSON.stringify(opened));
        const overlay = host.plugins.get('libra_hand_summary').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const html = () => overlay.innerHTML;
        assert.ok(html().includes('턴 구간을 골라 기억 쓰기') && html().includes('data-ext-action="hs-generate"') && html().includes('⚙ 설정'));
        const fake = (attr, action, data = {}, fields = null) => {
            const form = fields ? { querySelectorAll: () => Object.entries(fields).map(([name, value]) => ({ type: typeof value === 'boolean' ? 'checkbox' : 'text', value, checked: value === true, getAttribute: k => (k === 'name' ? name : null) })) } : null;
            const node = { dataset: { ...data }, getAttribute: k => (k === attr ? action : null), closest: sel => (sel === '[data-ext-form]' ? form : null) };
            return { type: 'button', value: '', closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        const click = (action, data, fields) => overlay.dispatch('click', { target: fake('data-ext-action', action, data, fields) });
        await click('hs-generate', {}, { f_start: '5', f_end: '6', f_prompt: 'default', f_extra: '' });
        st = plain(await api.getState(S));
        assert.ok(st.draft && st.draft.start === 5 && st.draft.end === 6 && st.draft.promptId === 'default', JSON.stringify(st.draft));
        assert.ok(html().includes('📝 초안 · 5~6턴') && html().includes('겹치는 기억 대신 저장') && html().includes('원문과 맞춰 보기 (2턴)'));
        await click('hs-draft-save', { replace: '1' }, { f_text: 'UI에서 고친 5~6턴 기억이다.', f_dstart: '5', f_dend: '6', f_extra: '', f_dprompt: 'default' });
        st = plain(await api.getState(S));
        assert.ok(!st.draft);
        assert.deepStrictEqual(st.memories.map(m => [m.start, m.end, m.text.slice(0, 10)]), [[1, 4, '로어북에서 직접 고'], [5, 6, 'UI에서 고친 5~']]);
        assert.ok(ours()[1].content.endsWith('UI에서 고친 5~6턴 기억이다.'));
        await overlay.dispatch('click', { target: fake('data-ext-tab', 'lore') });
        assert.ok(html().includes('이 채팅의 로어북') && html().includes('채팅 로어북이 저장한 기억과 같습니다'), 'lore tab reports the lorebook in sync');

        // 14) Clearing removes only our entries
        const ca = plain(await api.clearAll(S));
        assert.ok(ca.ok && ca.lore.ok, JSON.stringify(ca));
        assert.deepStrictEqual(plain(host.mockChar.chats[0].localLore).map(e => e.id), ['user-lore-1']);
        assert.strictEqual(plain(await api.getState(S)).memories.length, 0);

        host.llmReply = null;
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('137. HypaV3 Linker auto-strips RisuAI fallback wrapper, skips active memory slot by default & guides {{// disabled}}', async () => {
        const host = configuredHost();
        const s1 = '---\nmessage_index: 4∮\ntitle: 푸딩의 납치와 세 모녀의 비극\n---\n# Core Event\n푸딩은 카페에서 세연에게 노골적인 성적 발언을 하며 접근한 후 밤중에 세희의 집에 침입했다.';
        const s2 = '---\nmessage_index: 9∮\ntitle: 세아와 세연의 구속 및 협박\n---\n# Core Event\n푸딩은 세아를 산속 밀실에 감금하여 약물을 투여하고 협조를 받아냈다.';
        host.mockChar.chats[0].hypaV3Data = {
            summaries: [
                { text: s1, chatMemos: ['m1'], isImportant: true, categoryId: '', tags: [] },
                { text: s2, chatMemos: ['m2'], isImportant: false, categoryId: '', tags: [] }
            ],
            categories: []
        };
        const L = await bootCore(host);
        host.install(HYPAV3);
        await waitFor(() => linkedIds(host).includes('libra.hypav3.linker'), 4000, 'hypav3 linked');
        const api = host.sandboxOf('libra_hypav3_linker').LIBRA_HypaV3LinkerAPI;

        // Defaults: both stripFallbackBlock and skipWhenDuplicateDetected default to true
        const defCfg = plain(kernelOf(host).getSettings('libra.hypav3.linker'));
        assert.strictEqual(defCfg.stripFallbackBlock, true, 'stripFallbackBlock defaults to true');
        assert.strictEqual(defCfg.skipWhenDuplicateDetected, true, 'skipWhenDuplicateDetected defaults to true');

        // Pending modal displays updated {{// disabled}} & fallback auto-strip guide
        const uiPending = await kernelOf(host).openUiApp('libra.hypav3.linker', { scopeId: 'chat-main-01' });
        assert.strictEqual(uiPending.ok, true);
        const overlayPending = host.plugins.get('libra_hypav3_linker').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlayPending.innerHTML.includes('{{// disabled}}') && overlayPending.innerHTML.includes('RisuAI 폴백 블록 자동 제거'), 'pending banner shows {{// disabled}} and auto-strip guidance');

        const fallbackBlock = `<Previous Conversation><Past Events Summary>\n${s1}\n\n${s2}\n</Past Events Summary></Previous Conversation>`;

        // A) RisuAI fallback block merged inside messages[0] after </binder> (exact {.txt failure mode)
        const outMerged = await host.runBeforeRequest([
            { role: 'system', content: `<charter>Rules</charter>\n\n<binder>Character</binder>\n\n${fallbackBlock}` },
            { role: 'user', content: '카페 문을 연다.' }
        ], 'model');
        const joinedMerged = outMerged.map(m => String(m.content || '')).join('\n');
        assert.ok(joinedMerged.includes('</binder>'), 'preserves preset charter/binder');
        assert.ok(joinedMerged.includes('[HypaV3 Memory Archive]') && joinedMerged.includes('푸딩의 납치와 세 모녀의 비극'), 'injects LIBRA HypaV3 archive once');
        assert.ok(!joinedMerged.includes('<Previous Conversation>') && !joinedMerged.includes('<Past Events Summary>'), 'strips RisuAI fallback wrapper inside messages[0]');
        let st = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.strictEqual(st.promptAudit.status, 'clean');
        assert.strictEqual(st.promptAudit.fallbackStripped, true);
        const uiStripped = await kernelOf(host).openUiApp('libra.hypav3.linker', { scopeId: 'chat-main-01' });
        assert.strictEqual(uiStripped.ok, true);
        const overlayStripped = host.plugins.get('libra_hypav3_linker').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlayStripped.innerHTML.includes('✅ 폴백 자동 제거'), 'badge confirms fallback auto-strip');
        assert.ok(overlayStripped.innerHTML.includes('중복 주입 차단됨') && overlayStripped.innerHTML.includes('RisuAI 폴백 자동 제거'), 'banner reports fallback stripped');

        // B) Standalone system message fallback block is removed cleanly with no empty system shell
        L._internal.RequestPipeline.resetStaticPrefixLock();
        const outStandalone = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'system', content: fallbackBlock },
            { role: 'user', content: '밖을 살핀다.' }
        ], 'model');
        assert.ok(!outStandalone.some(m => !String(m.content || '').trim()), 'no empty standalone fallback message left behind');
        assert.ok(!outStandalone.some(m => String(m.content || '').includes('<Previous Conversation>')), 'standalone fallback removed');
        assert.ok(outStandalone.some(m => String(m.content || '').includes('[HypaV3 Memory Archive]')), 'LIBRA archive injected');

        // C) Active custom memory slot (without <Previous Conversation> wrapper) triggers default skipWhenDuplicateDetected
        L._internal.RequestPipeline.resetStaticPrefixLock();
        const outCustomSlot = await host.runBeforeRequest([
            { role: 'system', content: 'S' },
            { role: 'system', content: `## Earlier Episode Synopsis\n\n${s1}` },
            { role: 'user', content: '안으로 들어간다.' }
        ], 'model');
        assert.ok(outCustomSlot.some(m => String(m.content || '').includes('## Earlier Episode Synopsis')), 'custom memory slot content is not stripped');
        assert.ok(!outCustomSlot.some(m => String(m.content || '').includes('[HypaV3 Memory Archive]')), 'default skipWhenDuplicateDetected avoids double injection');
        st = plain(await api.getState({ scopeId: 'chat-main-01' }));
        assert.strictEqual(st.promptAudit.status, 'duplicate');
        assert.strictEqual(st.promptAudit.fallbackStripped, false);
        const uiDup = await kernelOf(host).openUiApp('libra.hypav3.linker', { scopeId: 'chat-main-01' });
        const overlayDup = host.plugins.get('libra_hypav3_linker').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlayDup.innerHTML.includes('실제 요청에서 HypaV3 중복 주입 감지됨') && overlayDup.innerHTML.includes('{{// disabled}}'), 'duplicate banner instructs {{// disabled}}');

        // D) Turning stripFallbackBlock off leaves RisuAI fallback block untouched and triggers default skipWhenDuplicateDetected
        L._internal.RequestPipeline.resetStaticPrefixLock();
        await kernelOf(host).updateSettings('libra.hypav3.linker', { stripFallbackBlock: false });
        const outNoStrip = await host.runBeforeRequest([
            { role: 'system', content: `<binder>B</binder>\n\n${fallbackBlock}` },
            { role: 'user', content: '창문을 본다.' }
        ], 'model');
        assert.ok(outNoStrip.some(m => String(m.content || '').includes('<Previous Conversation>')), 'stripFallbackBlock: false keeps fallback block');
        assert.ok(!outNoStrip.some(m => String(m.content || '').includes('[HypaV3 Memory Archive]')), 'skipWhenDuplicateDetected avoids double injection when strip is off');

        // E) Safety: if HypaV3 Linker is disabled, fallback block must never be stripped
        L._internal.RequestPipeline.resetStaticPrefixLock();
        await kernelOf(host).updateSettings('libra.hypav3.linker', { stripFallbackBlock: true, enabled: false });
        const outDisabled = await host.runBeforeRequest([
            { role: 'system', content: `<binder>B</binder>\n\n${fallbackBlock}` },
            { role: 'user', content: '불을 켠다.' }
        ], 'model');
        assert.ok(outDisabled.some(m => String(m.content || '').includes('<Previous Conversation>')), 'disabled linker never strips RisuAI fallback memory');

        // F) DB slot check treats memory block with non-slot innerFormat ({{// disabled}}) as clean
        host.dbState.promptTemplate = [
            { type: 'plain', name: 'main', text: 'S' },
            { type: 'memory', name: '💾3-1. 장기 기억 💾', innerFormat: '{{// disabled}}' }
        ];
        const chkMuted = plain(await api.checkPromptMemorySlot({ scopeId: 'chat-main-01', force: true }));
        assert.strictEqual(chkMuted.status, 'clean', 'memory block muted by innerFormat without {{slot}} passes DB check');
        host.dbState.promptTemplate = [
            { type: 'memory', name: '💾3-1. 장기 기억 💾', innerFormat: '## Synopsis\n{{slot}}' }
        ];
        const chkActive = plain(await api.checkPromptMemorySlot({ scopeId: 'chat-main-01', force: true }));
        assert.strictEqual(chkActive.status, 'present', 'memory block containing {{slot}} is flagged as present');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('138. Entity Core sex-history & intimacy isolation: no cross-character propagation to same-gender bystander NPC', async () => {
        const host = configuredHost();
        host.mockChar.lorebook = [
            { comment: '세아 설정', key: '세아', content: '성별: 여성.' },
            { comment: '세연 설정', key: '세연', content: '성별: 여성.' }
        ];
        await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;

        // Case 1: Exact reported bug — 2 encounters, persona 푸딩 in 1st person so targets = ['세아', '세연']
        const S = 'chat-ec-138';
        await api.setPersona(S, '푸딩');
        await api.setGauge(S, 'body', '세연', { gender: 'female', cycleDay: 13 });
        const step = (turnIdx, cleanU, cleanA, loc, time) => api.analyzeTurnNow({
            scopeId: S,
            turn: {
                id: `ec138-t${turnIdx}`, turnIdx, cleanU, cleanA,
                packet: { s: cleanA.slice(0, 60), loc, time, cast: ['세아', '세연'], axes: { E: [] } }
            }
        });

        await step(1,
            '세아를 눕히고 정상위로 삽입했다.',
            '세아는 내 아래에서 신음을 흘렸다. 피임 없이 세아의 안에 쌌다. 세연은 창고 밖에서 상처를 감싸고 있었다. 세연의 입술이 창백했다.',
            '방 안', '2025-06-07 밤'
        );
        await step(5,
            '세아와 다시 관계를 가졌다.',
            '세연에게 들킬까 봐 숨을 죽이며 세아와 관계를 맺었다. 정상위로 세아를 안았고 그녀의 질내에 사정했다.',
            '외딴집 옆 낡은 창고', '2025-06-07 밤'
        );

        let st = plain(await api.getState(S));
        let seaHist = st.reader.gauges.sexHistory['세아'];
        assert.ok(seaHist, '세아 sexHistory must exist');
        assert.strictEqual(seaHist.events.length, 2, `세아 must have 2 encounters, got ${seaHist.events.length}`);
        assert.strictEqual(seaHist.events.reduce((n, ev) => n + ev.ejacs.filter(e => e.type === 'internal').length, 0), 2, '세아 must have 2 internal ejaculations');
        assert.strictEqual(seaHist.events[0].partner, '푸딩', '세아 partner must be 푸딩');
        assert.ok(seaHist.events.reduce((s, ev) => s + ev.ejacs.reduce((m, e) => m + Number(e.ml || 0), 0), 0) > 0, '세아 received ml > 0');

        assert.strictEqual(st.reader.gauges.sexHistory['세연'], undefined, `bystander 세연 must NOT get sexHistory: ${JSON.stringify(st.reader.gauges.sexHistory['세연'])}`);
        assert.strictEqual(st.reader.gauges.intimacy['세연']?.excitement || 0, 0, 'bystander 세연 excitement stays 0');
        assert.strictEqual(st.reader.gauges.intimacy['세연']?.lubrication || 0, 0, 'bystander 세연 lubrication stays 0');
        assert.ok(!st.reader.gauges.intimacy['세연']?.contraceptionReaction, 'bystander 세연 must NOT get contraceptionReaction');
        assert.strictEqual((st.reader.gauges.body['세연']?.cycle?.unprotectedEvents || []).length, 0, 'bystander 세연 must NOT get unprotectedEvents');

        // Case 2: Skinship with bystander + sex with active partner in the same turn
        await step(10,
            '세연의 손을 잠시 잡아주고 창고로 갔다.',
            '세연의 손을 잠시 잡아준 뒤 창고로 가서 세아와 정상위로 삽입하고 안에 쌌다.',
            '외딴집 옆 낡은 창고', '2025-06-08 밤'
        );
        st = plain(await api.getState(S));
        seaHist = st.reader.gauges.sexHistory['세아'];
        assert.strictEqual(seaHist.events.length, 3, `세아 increments to 3 encounters, got ${seaHist.events.length}`);
        assert.strictEqual(st.reader.gauges.sexHistory['세연'], undefined, '세연 still has no sexHistory after mild hand-holding + 세아 sex');
        assert.ok(!st.reader.gauges.intimacy['세연']?.contraceptionReaction, '세연 still has no contraceptionReaction');

        // Case 3: Pronoun "그녀의 질내" after non-sexual mention of 세연 followed by 세아를
        await step(15,
            '세연에게 약을 건네주고 세아와 밤을 보냈다.',
            '세연에게 약을 건네주었다. 그 뒤 세아를 침대에 눕혔다. 그녀의 질내에 정상위로 삽입하고 안에 쌌다.',
            '외딴집 침실', '2025-06-09 밤'
        );
        st = plain(await api.getState(S));
        seaHist = st.reader.gauges.sexHistory['세아'];
        assert.strictEqual(seaHist.events.length, 4, `세아 increments to 4 encounters via pronoun resolution, got ${seaHist.events.length}`);
        assert.strictEqual(st.reader.gauges.sexHistory['세연'], undefined, '세연 must NOT inherit pronoun-attributed sexHistory');

        // Case 4: Legitimate threesome where only 세아 receives internal ejaculation
        const SG = 'chat-ec-138-group';
        await api.setPersona(SG, '푸딩');
        await api.analyzeTurnNow({
            scopeId: SG,
            turn: {
                id: 'ec138-g1', turnIdx: 1,
                cleanU: '세아와 세연에게 번갈아 정상위로 삽입했다.',
                cleanA: '세아와 세연은 함께 신음을 흘렸다. 마지막엔 세아의 안에 쌌다.',
                packet: { s: '함께 정사', loc: '침실', time: '2025-06-10 밤', cast: ['세아', '세연'], axes: { E: [] } }
            }
        });
        const stG = plain(await api.getState(SG));
        const gSea = stG.reader.gauges.sexHistory['세아'];
        const gSeyeon = stG.reader.gauges.sexHistory['세연'];
        assert.ok(gSea && gSea.events.length === 1, 'threesome records 세아 encounter');
        assert.deepStrictEqual(gSea.events[0].ejacs.map(e => e.type), ['internal'], '세아 receives internal ejaculation');
        assert.ok(gSea.events[0].ejacs[0].ml > 0, '세아 receives ml > 0');
        assert.ok(gSeyeon && gSeyeon.events.length === 1, 'threesome records 세연 encounter');
        assert.strictEqual(gSeyeon.events[0].ejacs.length, 0, `세연 must NOT copy 세아's internal ejaculation: ${JSON.stringify(gSeyeon.events[0].ejacs)}`);

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('139. Output Guard v1.3.0: excessive ellipsis trimming & Korean-output English-leak prevention', async () => {
        const host = configuredHost();
        host.mockChar.chats[0].message = [
            { role: 'user', chatId: 'og139-u1', data: '문을 열고 안을 살핀다.' },
            { role: 'char', chatId: 'og139-a1', data: '세연이 잠시 뒤를 돌아보았다.' },
        ];
        await bootCore(host);
        host.install(GUARD);
        await waitFor(() => linkedIds(host).includes('libra.output.guard'), 6000, 'output guard linked');
        const api = host.sandboxOf('libra_output_guard').LIBRA_OutputGuardAPI;

        // 1) Excessive ellipses trimming on realistic multi-line stutter dialogue
        const spamDialogue = [
            '"......여기."',
            '',
            '그가 말했다. 일어나지 않고, 쪼그려 앉은 채로.',
            '',
            '"판자가...... 두 겹이에요. 이 안쪽이...... 예전에...... 연통 놓던 자리예요. 지금은...... 막혀 있고."',
            '',
            '"......거짓말."',
            '',
            '세희가 말했다. 목소리가 갈라져 나왔다.',
            '',
            '"거짓말이겠지. 우리가...... 뜯을까 봐."',
            '',
            '푸딩이 고개를 돌렸다.',
            '',
            '"......그럴 수도 있죠."',
            '',
            '그가 말했다. 그리고 일어섰다.',
            '',
            '"뜯어보세요. 어차피...... 제가...... 뭐라고 해도...... 안 믿으실 거잖아요."',
            '',
            '푸딩이 몸을 돌려 세연을 보았다.',
            '',
            '"......그런데, 세연 씨."',
            '',
            '"아침에...... 제가...... 뭐라고 했죠."',
            '',
            '"저녁까지...... 생각하라고...... 했어요. 아직...... 저녁은...... 아니지만."',
            '',
            '"벽을...... 뜯고 계실 줄은...... 생각 못 했네요. 그럴 힘이...... 남아 있을 줄은...... 더더욱."',
            '',
            '"대답...... 들려줄래요?"',
        ].join('\n');

        const spamStats = plain(api.detectExcessiveEllipses(spamDialogue));
        assert.strictEqual(spamStats.excessive, true, `detects excessive ellipsis spam: ${JSON.stringify(spamStats)}`);
        const trimmed = api.trimExcessiveEllipses(spamDialogue);
        assert.ok(!/\.{4,}|…{2,}/.test(trimmed), `no 4+ dot or 2+ … runs remain:\n${trimmed}`);
        const trimmedStats = plain(api.detectExcessiveEllipses(trimmed));
        assert.ok(trimmedStats.total <= 3, `total ellipses reduced from ${spamStats.total} to <=3, got ${trimmedStats.total}:\n${trimmed}`);
        assert.ok(trimmed.includes('"어차피 제가 뭐라고 해도 안 믿으실 거잖아요."') || trimmed.includes('어차피 제가 뭐라고 해도 안 믿으실 거잖아요.'), `mid-sentence stutter cleanly removed:\n${trimmed}`);
        assert.ok(!trimmed.includes('" ') && !trimmed.includes('“ '), `leading quote spacing stays clean:\n${trimmed}`);

        // Normal restrained ellipses untouched
        const normalProse = '"음... 그럴지도."\n"알았어..."';
        assert.strictEqual(api.trimExcessiveEllipses(normalProse), normalProse, 'normal occasional ellipses preserved');

        // Standalone silence preserved (never emptied to "")
        assert.strictEqual(api.trimExcessiveEllipses('"..."'), '"..."', 'standalone "..." preserved');
        assert.strictEqual(api.trimExcessiveEllipses('"......"'), '"..."', 'standalone "......" normalized to "..."');

        // Protected blocks & URLs untouched
        const protectedSample = [
            '<thinking>생각...... 중......</thinking>',
            '<statusdata>note="......"</statusdata>',
            '```js\nconst a = "......";\n```',
            '참고 링크 https://example.com/a......b 그리고 본문......입니다.',
        ].join('\n');
        const protectedOut = api.trimExcessiveEllipses(protectedSample);
        assert.ok(protectedOut.includes('<thinking>생각...... 중......</thinking>'), 'thinking block untouched');
        assert.ok(protectedOut.includes('<statusdata>note="......"</statusdata>'), 'statusdata untouched');
        assert.ok(protectedOut.includes('const a = "......";'), 'code block untouched');
        assert.ok(protectedOut.includes('https://example.com/a......b'), 'URL untouched');
        assert.ok(protectedOut.includes('본문...입니다.'), 'narrative outside protected blocks normalized');

        // 2) Korean-output English-leak prevention
        const glossInput = '그녀는 깊은 체념(resignation)과 어색한 침묵(awkward silence)을 삼켰다. 에리스(Eris)는 인공지능(AI)으로 거리(cm)를 쟀다.<statusdata>state(ok)</statusdata>';
        const glossOut = api.stripEnglishParentheticalGlosses(glossInput, { allowedTerms: ['Eris'] });
        assert.strictEqual(
            glossOut,
            '그녀는 깊은 체념과 어색한 침묵을 삼켰다. 에리스(Eris)는 인공지능(AI)으로 거리(cm)를 쟀다.<statusdata>state(ok)</statusdata>',
            `strips English glosses while keeping proper nouns/acronyms/units/tags: ${glossOut}`,
        );

        const sentenceLeakHits = plain(api.detectForeignLanguageLeaks('세연이 잠시 멈춰 섰다. Suddenly he turned away without a word. 그녀는 숨을 삼켰다.'));
        assert.ok(sentenceLeakHits.length >= 1, `catches full leaked English sentence in short Korean prose: ${JSON.stringify(sentenceLeakHits)}`);

        const fusedLeakHits = plain(api.detectForeignLanguageLeaks('그의 표정은 Calm했다. 그녀도 Deliberate하게 움직였다. 세연은 창밖을 바라보며 조용히 숨을 내쉬었다.'));
        assert.ok(fusedLeakHits.includes('Calm') && fusedLeakHits.includes('Deliberate'), `catches Korean-suffixed capitalized English: ${JSON.stringify(fusedLeakHits)}`);

        const pureEnglishHits = plain(api.detectForeignLanguageLeaks('She opened the door slowly and stepped into the hallway.'));
        assert.strictEqual(pureEnglishHits.length, 0, `pure English RP is not flagged: ${JSON.stringify(pureEnglishHits)}`);

        // 3) Pattern Guard flags excessive ellipsis habit
        const pgEllipsis = plain(api.buildPatternGuard([{ role: 'char', data: spamDialogue }]));
        assert.ok(pgEllipsis.flaggedCliches.includes('excessive ellipsis habit') && pgEllipsis.score >= 4 && pgEllipsis.prompt.includes('[Pattern Guard]'), `Pattern Guard flags excessive ellipsis habit: ${JSON.stringify(pgEllipsis)}`);

        // 4) afterRequest logs ellipsis fix and arms [Style Caution] on next turn + proactive [Output Guard]
        const sanitizedSpam = await host.runAfterRequest(spamDialogue, 'model');
        assert.ok(!/\.{4,}|…{2,}/.test(sanitizedSpam), 'afterRequest trims excessive ellipses');
        const log139 = plain(await api.getAuditLog({ scopeId: 'chat-main-01' }));
        assert.ok(log139.some(entry => (entry.fixes || []).some(f => f.kind === 'ellipsis')), 'ellipsis fix logged in audit-log');

        const koContribs = plain(await kernelOf(host).collectPromptContributions({
            scopeId: 'chat-main-01',
            userText: '문을 연다',
            recentAssistantTexts: ['세연이 창문을 바라보았다.'],
        }));
        const koOg = koContribs.find(c => c.label === 'outputGuard')?.text || '';
        assert.ok(koOg.includes('[Output Guard]') && koOg.includes('자연스러운 한국어로만') && koOg.includes('말줄임표'), `proactive Korean [Output Guard] injected:\n${koOg}`);
        assert.ok(koOg.includes('[Style Caution]') && koOg.includes('말줄임표'), `ellipsis [Style Caution] injected after spam turn:\n${koOg}`);

        // English-only turn must NOT receive Korean-only rule
        const enContribs = plain(await kernelOf(host).collectPromptContributions({
            scopeId: 'chat-en-139',
            userText: 'Open the door slowly and look inside.',
            recentAssistantTexts: ['He stepped into the quiet room and closed the door behind him.'],
        }));
        const enOg = enContribs.find(c => c.label === 'outputGuard')?.text || '';
        assert.ok(enOg.includes('[Output Guard]') && !enOg.includes('한국어로만'), `English-only turn skips Korean-only rule:\n${enOg}`);

        // English leak in afterRequest triggers English-specific [Style Caution] on next turn
        await host.runAfterRequest('세연이 멈췄다. Suddenly he stepped back without a word. 그녀는 숨을 삼켰다.', 'model');
        const enLeakContribs = plain(await kernelOf(host).collectPromptContributions({
            scopeId: 'chat-main-01',
            userText: '계속 말해 봐',
            recentAssistantTexts: ['세연이 고개를 끄덕였다.'],
        }));
        const enLeakOg = enLeakContribs.find(c => c.label === 'outputGuard')?.text || '';
        assert.ok(enLeakOg.includes('[Style Caution]') && enLeakOg.includes('불필요한 영어'), `English leak [Style Caution] injected:\n${enLeakOg}`);

        // 5) UI renders new quick-guard chips
        await kernelOf(host).openUiApp('libra.output.guard', { scopeId: 'chat-main-01' });
        const overlay = host.plugins.get('libra_output_guard').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        assert.ok(overlay && overlay.innerHTML.includes('말줄임표 정리') && overlay.innerHTML.includes('영어 섞임 방지'), 'UI renders new quick-guard chips');

        host.unload('libra_output_guard');
        await waitFor(() => !host.replacers.some(r => r.plugin === 'libra_output_guard'), 2000, 'afterRequest replacer unregistered');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('140. Yumi Translator compatibility mode: hot/cold(gzip/u:) model-text resolution, gradual auto-reanalysis, race wait, marker preservation & Compatibility UI', async () => {
        const host = configuredHost({ quiet: true });
        await bootCore(host);
        const L = libraOf(host);
        await L.Config.update({ setup: { completed: true }, memory: { maxTurnsPerSync: 2, yumiCompatMode: false } });

        const gzipBase64 = async (jsonObj) => {
            const raw = JSON.stringify(jsonObj);
            const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'));
            const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
            return Buffer.from(bytes).toString('base64');
        };
        const wrapYumi = (id, text) => `<!-- yumi-tr:v1:${id}:start -->\n${text}\n<!-- yumi-tr:v1:${id}:end -->`;

        const t1U = wrapYumi('yu-1', '한국어 유저1');
        const t1A = wrapYumi('ya-1', '한국어 어시1') + '\n<statusdata>HP: 100</statusdata>';
        const t2U = wrapYumi('yu-2', '한국어 유저2');
        const t2A = wrapYumi('ya-2', '한국어 어시2');
        const t3U = wrapYumi('yu-3', '한국어 유저3');
        const t3A = wrapYumi('ya-3', '한국어 어시3');
        const t4U = wrapYumi('yu-4', '한국어 유저4');
        const t4A = wrapYumi('ya-4', '한국어 어시4 (삭제된 콜드)');

        const chat = host.mockChar.chats[0];
        chat.message = [
            { role: 'user', chatId: 'ym-u1', data: t1U, __yumi_tr: 'yu-1' },
            { role: 'char', chatId: 'ym-a1', data: t1A, __yumi_tr: 'ya-1' },
            { role: 'user', chatId: 'ym-u2', data: t2U, __yumi_tr: 'yu-2' },
            { role: 'char', chatId: 'ym-a2', data: t2A, __yumi_tr: 'ya-2' },
            { role: 'user', chatId: 'ym-u3', data: t3U, __yumi_tr: 'yu-3' },
            { role: 'char', chatId: 'ym-a3', data: t3A, __yumi_tr: 'ya-3' },
            { role: 'user', chatId: 'ym-u4', data: t4U, __yumi_tr: 'yu-4' },
            { role: 'char', chatId: 'ym-a4', data: t4A }
        ];
        chat.scriptstate = {
            '$__yumi_tr.yu-1': 'z:' + await gzipBase64({ v: 1, model: 'English cold-gzip user turn one.', status: 'done', translatedAt: 1001 }),
            '$__yumi_tr.ya-1': 'z:' + await gzipBase64({ v: 1, model: 'English cold-gzip assistant turn one.', status: 'done', translatedAt: 1002 }),
            '$__yumi_tr.yu-2': 'u:' + JSON.stringify({ v: 1, model: 'English uncompressed-u user turn two.', status: 'done', translatedAt: 1003 }),
            '$__yumi_tr.ya-2': 'u:' + JSON.stringify({ v: 1, model: 'English uncompressed-u assistant turn two.', status: 'done', translatedAt: 1004 }),
            '$__yumi_tr.yu-3': JSON.stringify({ v: 1, model: 'English hot user turn three.', status: 'done', translatedAt: 1005 }),
            '$__yumi_tr.ya-3': JSON.stringify({ v: 1, model: 'English hot assistant turn three.', status: 'done', translatedAt: 1006 }),
            '$__yumi_tr.yu-4': JSON.stringify({ v: 1, model: 'English hot user turn four.', status: 'done', translatedAt: 1007 })
            // ya-4 intentionally omitted (simulates coldPolicy: "delete")
        };

        // 1) Normal mode isolation: analyzes displayed Korean text, ignores scriptstate
        const llmPrompts = [];
        host.llmReply = (sys, body) => {
            if (sys.includes('4-axis packet') || sys.includes('narrative memory archivist')) {
                const userMsg = (body?.messages || []).filter(m => m?.role !== 'system').map(m => String(m?.content || '')).join('\n');
                llmPrompts.push(userMsg);
            }
            return null;
        };

        const normalSync = plain(await L.Memory.syncNow());
        assert.strictEqual(normalSync.summarizedL0, 4, 'normal mode summarizes all 4 turns');
        assert.ok(llmPrompts.some(p => p.includes('한국어 어시1')), 'normal mode uses displayed Korean text');
        assert.ok(!llmPrompts.some(p => p.includes('English cold-gzip assistant turn one.')), 'normal mode does NOT read Yumi scriptstate');

        const scope0 = await L.Memory.resolveScope(false);
        const store0 = await L.DbMemoryEngine.loadChatStore(scope0.chatKey, scope0.rawScopeId);
        const idsBefore = L.DbMemoryEngine.getActiveRecords(store0).map(r => r.id);
        assert.strictEqual(idsBefore.length, 4);

        // Verify resolveYumiChatPayload directly for tag preservation & missing cold record fallback
        const resolvedDirect = await L.DbMemoryEngine.resolveYumiChatPayload(chat);
        assert.strictEqual(resolvedDirect.byIndex.get(0).text, 'English cold-gzip user turn one.');
        assert.strictEqual(resolvedDirect.byIndex.get(1).text, 'English cold-gzip assistant turn one.\n<statusdata>HP: 100</statusdata>');
        assert.strictEqual(resolvedDirect.byIndex.get(3).text, 'English uncompressed-u assistant turn two.');
        assert.strictEqual(resolvedDirect.byIndex.get(5).text, 'English hot assistant turn three.');
        assert.strictEqual(resolvedDirect.byIndex.get(7).text, '한국어 어시4 (삭제된 콜드)');

        // 2) Enable yumiCompatMode: gradual auto-reanalysis (maxTurnsPerSync: 2)
        await L.Config.update({ memory: { yumiCompatMode: true, maxTurnsPerSync: 2 } });
        llmPrompts.length = 0;

        const pass1 = plain(await L._internal.MemorySync.run({ reason: 'yumi-compat-enabled' }));
        assert.strictEqual(pass1.reanalyzedYumi, 2, 'first incremental pass upgrades 2 turns');
        assert.strictEqual(pass1.yumiReanalyzePending, 2, '2 turns remain pending');
        assert.strictEqual(llmPrompts.length, 2, 'exactly 2 LLM calls on first pass');
        assert.ok(llmPrompts[0].includes('English cold-gzip user turn one.') && llmPrompts[0].includes('English cold-gzip assistant turn one.'), 'Turn 1 prompt uses English model text for both user and assistant');
        assert.ok(!llmPrompts[0].includes('한국어 어시1') && !llmPrompts[0].includes('HP: 100'), 'Turn 1 prompt excludes Korean translation & <statusdata>');
        assert.ok(llmPrompts[1].includes('English uncompressed-u user turn two.') && llmPrompts[1].includes('English uncompressed-u assistant turn two.'), 'Turn 2 prompt uses uncompressed u: English model text');

        const statusMid = plain(await L.Memory.getStatus());
        assert.strictEqual(statusMid.yumiCompatMode, true);
        assert.strictEqual(statusMid.yumiReanalyzePending, 2);

        const idsMid = L.DbMemoryEngine.getActiveRecords(store0).map(r => r.id);
        assert.deepStrictEqual(idsMid, idsBefore, 'record IDs stay intact across gradual Yumi upgrade');

        // Second incremental pass upgrades remaining 2 turns (Turn 3 + Turn 4)
        llmPrompts.length = 0;
        const pass2 = plain(await L._internal.MemorySync.run({ reason: 'sync' }));
        assert.strictEqual(pass2.reanalyzedYumi, 2, 'second pass upgrades remaining 2 turns');
        assert.strictEqual(pass2.yumiReanalyzePending, 0, 'all pending turns converged');
        assert.ok(llmPrompts[0].includes('English hot user turn three.') && llmPrompts[0].includes('English hot assistant turn three.'));
        assert.ok(llmPrompts[1].includes('English hot user turn four.') && llmPrompts[1].includes('한국어 어시4 (삭제된 콜드)'), 'Turn 4 uses English user model text and falls back to marker-stripped display for deleted cold record');

        // Third pass should perform 0 LLM calls
        llmPrompts.length = 0;
        const pass3 = plain(await L._internal.MemorySync.run({ reason: 'sync' }));
        assert.strictEqual(pass3.reanalyzedYumi, 0);
        assert.strictEqual(pass3.summarizedL0, 0);
        assert.strictEqual(llmPrompts.length, 0, 'converged chat issues zero LLM calls');

        // 3) Metadata race condition: afterRequest waits for delayed scriptstate commit
        chat.message.push(
            { role: 'user', chatId: 'ym-u5', data: wrapYumi('yu-5', '한국어 유저5') },
            { role: 'char', chatId: 'ym-a5', data: wrapYumi('ya-5', '한국어 대기 응답5') }
        );
        chat.scriptstate['$__yumi_tr.yu-5'] = JSON.stringify({ v: 1, model: 'English user turn five.', status: 'done', translatedAt: 1008 });
        // ya-5 arrives asynchronously 60ms later
        setTimeout(() => {
            chat.scriptstate['$__yumi_tr.ya-5'] = JSON.stringify({ v: 1, model: 'English delayed model output for turn five.', status: 'done', translatedAt: 1009 });
        }, 60);

        llmPrompts.length = 0;
        const waitedSync = plain(await L._internal.MemorySync.run({ reason: 'afterRequest', yumiWaitAttempts: 6, yumiWaitIntervalMs: 30 }));
        assert.strictEqual(waitedSync.summarizedL0, 1, 'waited and summarized Turn 5');
        assert.ok(llmPrompts[0].includes('English delayed model output for turn five.'), 'Turn 5 analyzed delayed English original');
        assert.ok(!llmPrompts[0].includes('한국어 대기 응답5'), 'Turn 5 did NOT analyze Korean translation');

        // If metadata never arrives in time on afterRequest, it skips & retries rather than analyzing translated text
        chat.message.push(
            { role: 'user', chatId: 'ym-u6', data: '한국어 유저6' },
            { role: 'char', chatId: 'ym-a6', data: wrapYumi('ya-6', '아직 미커밋 번역문6') }
        );
        llmPrompts.length = 0;
        const pendingSync = plain(await L._internal.MemorySync.run({ reason: 'afterRequest', yumiWaitAttempts: 1, yumiWaitIntervalMs: 10, yumiRetryDelayMs: 5000 }));
        assert.strictEqual(pendingSync.skipped, true);
        assert.strictEqual(pendingSync.reason, 'yumi_metadata_pending');
        assert.strictEqual(llmPrompts.length, 0, 'does not analyze uncommitted Yumi tail prematurely');
        L._internal.MemorySync.cancelAll();

        // 4) beforeRequest preserves Yumi markers in outgoing messages untouched while lastInjection.userText & previewInjection strip/resolve markers
        const outgoing = await host.runBeforeRequest([
            { role: 'system', content: 'System prompt' },
            { role: 'user', content: t1U, memo: 'ym-u1' },
            { role: 'assistant', content: wrapYumi('ya-1', '한국어 어시1'), memo: 'ym-a1' },
            { role: 'user', content: wrapYumi('yu-5', '한국어 유저5'), memo: 'ym-u5' }
        ], 'model');
        const outMsgs = Array.isArray(outgoing) ? outgoing : (outgoing?.messages || []);
        assert.ok(outMsgs.some(m => String(m?.content || '').includes('<!-- yumi-tr:v1:yu-1:start -->')), 'beforeRequest preserves user Yumi start marker');
        assert.ok(outMsgs.some(m => String(m?.content || '').includes('<!-- yumi-tr:v1:ya-1:end -->')), 'beforeRequest preserves assistant Yumi end marker');
        assert.ok(!String(L._internal.MemoryState.lastInjection?.userText || '').includes('yumi-tr:v1:'), 'lastInjection.userText has no Yumi markers');

        chat.message.push({ role: 'user', chatId: 'ym-u7', data: '<!-- yumi-tr:v1:input-xyz:start --> 업무 인수인계 요청 <!-- yumi-tr:v1:input-xyz:end -->' });
        const previewMissing = plain(await L._internal.RequestPipeline.previewInjection());
        assert.strictEqual(previewMissing.userText, '업무 인수인계 요청', 'previewInjection strips Yumi markers cleanly when scriptstate is absent');

        chat.scriptstate['$__yumi_tr.input-xyz'] = JSON.stringify({ v: 1, model: 'English handover request.', status: 'done', translatedAt: 1010 });
        const previewResolved = plain(await L._internal.RequestPipeline.previewInjection());
        assert.strictEqual(previewResolved.userText, 'English handover request.', 'previewInjection resolves Yumi model text when scriptstate exists');
        assert.ok(!previewResolved.userText.includes('yumi-tr:v1:'), 'resolved previewInjection userText has no Yumi markers');

        // 5) Hub UI: new "호환성" category with immediate-save yumiCompatMode toggle, diagnostics & leaveCompatMode select
        await L.Config.update({ memory: { yumiCompatMode: false } });
        await L.GUI.open('memory');
        await L._internal.LibraGUI._act('mem-settings-toggle');
        const root = L._internal.LibraGUI._root();
        assert.ok(root.innerHTML.includes('<h2>호환성</h2>'), 'Settings renders new 호환성 category heading');
        assert.ok(root.innerHTML.includes('data-action-change="toggle-yumi-compat"'), 'Settings renders immediate-save yumiCompatMode toggle');
        assert.ok(root.innerHTML.includes('data-bind="memory.leaveCompatMode"'), 'Settings renders leaveCompatMode inside 호환성');

        const styleEl = host.plugins.get(CORE_NAME).doc.getElementById('libra-root-style');
        assert.ok(styleEl && styleEl.textContent.includes('.lb-switch{position:relative;'), 'CSS sets position:relative on .lb-switch');
        assert.ok(styleEl.textContent.includes('.lb-main{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%;overflow:hidden;overflow:clip;'), 'CSS sets overflow:clip on .lb-main to prevent focus scroll');

        const origQS = root.querySelector.bind(root);
        const focusArgs = [];
        const mockMain = { scrollTop: 999, scrollLeft: 50 };
        const mockFocusedInput = {
            getAttribute: (k) => (k === 'data-action-change' ? 'toggle-yumi-compat' : null),
            focus: (opts) => focusArgs.push(opts)
        };
        root.querySelector = (sel) => {
            if (sel === ':focus') return mockFocusedInput;
            if (sel === '[data-action-change="toggle-yumi-compat"]') return mockFocusedInput;
            if (sel === '.lb-main') return mockMain;
            return origQS(sel);
        };

        const yumiTarget = {
            getAttribute: (k) => (k === 'data-action-change' ? 'toggle-yumi-compat' : null),
            checked: true,
            value: 'on',
            type: 'checkbox',
            parentNode: root
        };
        await root.dispatch('change', { target: yumiTarget });
        await tick(20);
        L._internal.MemorySync.cancelAll();
        root.querySelector = origQS;
        assert.strictEqual(mockMain.scrollTop, 0, 'render resets .lb-main scrollTop to 0');
        assert.strictEqual(focusArgs[0]?.preventScroll, true, 'render restores focus with preventScroll: true');
        assert.ok(root.innerHTML.includes('유미 원문 모드'), 'Compatibility header pill updates immediately when yumiCompatMode is toggled on');
        assert.strictEqual(L.Config.get().memory.yumiCompatMode, true, 'toggle-yumi-compat immediately saves yumiCompatMode without clicking Save');
        await waitFor(() => root.innerHTML.includes('현재 채팅 유미 원문'), 2000, 'Compatibility card shows live Yumi scriptstate diagnostic');

        // 6) Edge cases: stripped scriptstate in getChatFromIndex -> getDatabase enrichment, bare __yumi_tr key, unpaired :start, and reanalyzeSingleTurn
        const strippedHost = configuredHost({ quiet: true });
        await bootCore(strippedHost);
        const S = libraOf(strippedHost);
        await S.Config.update({ setup: { completed: true }, memory: { yumiCompatMode: true } });
        const dbChat = strippedHost.mockChar.chats[0];
        dbChat.message = [
            { role: 'user', chatId: 'su1', data: '<!-- yumi-tr:v1:su1:start -->\n한국어 유저S1\n<!-- yumi-tr:v1:su1:end -->', __yumi_tr: 'su1' },
            { role: 'char', chatId: 'sa1', data: '<!-- yumi-tr:v1:sa1:start -->\n한국어 어시S1' } // unpaired :start, no __yumi_tr
        ];
        dbChat.scriptstate = {
            '$__yumi_tr.su1': JSON.stringify({ v: 1, model: 'English enriched user S1.', status: 'done', translatedAt: 2001 }),
            '__yumi_tr.sa1': JSON.stringify({ v: 1, model: 'English bare-key assistant S1.', status: 'done', translatedAt: 2002 })
        };
        const apiStub = strippedHost.plugins.get(CORE_NAME).api;
        const origGetChat = apiStub.getChatFromIndex;
        const origGetChar = apiStub.getCharacterFromIndex;
        apiStub.getCharacterFromIndex = async (ci) => {
            const c = await origGetChar(ci);
            return c ? { ...c, chats: (c.chats || []).map(ch => ({ ...ch, scriptstate: {} })) } : c;
        };
        apiStub.getChatFromIndex = async (ci, chi) => {
            const ch = await origGetChat(ci, chi);
            return ch ? { ...ch, scriptstate: {} } : ch;
        };
        // First analyze in normal mode so record starts with stale Korean cleanA
        await S.Config.update({ memory: { yumiCompatMode: false } });
        const sPrompts = [];
        strippedHost.llmReply = (sys, body) => {
            if (sys.includes('4-axis packet') || sys.includes('narrative memory archivist')) {
                sPrompts.push((body?.messages || []).filter(m => m?.role !== 'system').map(m => String(m?.content || '')).join('\n'));
            }
            return null;
        };
        await S.Memory.syncNow();
        assert.ok(sPrompts.some(p => p.includes('한국어 어시S1')), 'baseline analyzes Korean before yumiCompatMode');

        // Enable yumiCompatMode, test reanalyzeTurn directly refreshes stale cleanA via enriched scriptstate!
        await S.Config.update({ memory: { yumiCompatMode: true } });
        const snapBefore = plain(await S.Memory.getViewerData({ fresh: true, syncLive: false }));
        const targetTurnId = snapBefore.records[0].id;
        sPrompts.length = 0;
        await S.Memory.reanalyzeTurn(snapBefore.chatKey, targetTurnId, '');
        assert.ok(sPrompts.some(p => p.includes('English bare-key assistant S1.')), 'reanalyzeTurn refreshes from getDatabase scriptstate & bare key before calling LLM');
        const snapAfter = plain(await S.Memory.getViewerData({ fresh: true, syncLive: true }));
        assert.strictEqual(snapAfter.records[0].cleanU, 'English enriched user S1.');
        assert.strictEqual(snapAfter.records[0].cleanA, 'English bare-key assistant S1.');
        assert.strictEqual(snapAfter.records[0].sourceMode, 'yumi');
        assert.strictEqual(snapAfter.yumiDiag?.resolvedMessages, 2);

        // 7) Modularity check: CompatibilityLayer facade and adapter delegation
        const compat = L._internal.CompatibilityLayer;
        assert.ok(compat && compat.yumi && compat.leaveWm, 'CompatibilityLayer exposes yumi and leaveWm adapters');
        const compatCheck = plain(compat.selfCheck());
        assert.strictEqual(compatCheck.ok, true);
        assert.deepStrictEqual(compatCheck.adapters, ['yumi', 'leaveWm']);
        assert.strictEqual(compat.yumi.resolveChat, L.DbMemoryEngine.resolveYumiChatPayload, 'DbMemoryEngine delegates Yumi chat resolution to CompatibilityLayer');
        assert.strictEqual(compat.leaveWm.detect, L.DbMemoryEngine.detectLeavePromptCompat, 'DbMemoryEngine delegates Leave WM detection to CompatibilityLayer');

        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
        assert.strictEqual(strippedHost.errors.length, 0, JSON.stringify(strippedHost.errors.slice(0, 3)));
    });

    await test('141. 데이터 마이그레이션 · HypaV3 고아 기억 변환: Hypa Manager split chat → canonical inherited memory, packets, episodes, extensions & linker hand-off', async () => {
        const host = configuredHost();
        const chat = host.mockChar.chats[0];
        // A Hypa Manager "비요약" chat: the summarized messages are gone except the last one it keeps (h-a8).
        const memos = (...ns) => ns.flatMap(n => [`h-u${n}`, `h-a${n}`]);
        chat.hypaV3Data = {
            summaries: [
                { text: '원문마커1 에리스와 카이가 옛 도서관에서 처음 만나 금서 목록을 나눴다.', chatMemos: memos(1, 2), isImportant: true },
                { text: '원문마커2 카이가 금서 목록의 세 번째 책이 사라졌다고 털어놓았다.', chatMemos: memos(3, 4) },
                { text: '원문마커3 두 사람은 사서 회의 전에 지하 서고를 뒤지기로 했다.', chatMemos: memos(5, 6) },
                { text: '원문마커4 지하 서고에서 봉인된 상자를 찾았지만 열쇠가 없었다.', chatMemos: memos(7, 8) },
                { text: '원문마커5 상자 앞에서 카이가 열쇠의 행방을 떠올렸다.', chatMemos: ['n-u9', 'n-a9'] }
            ]
        };
        chat.message = [
            { role: 'char', chatId: 'h-a8', data: '지하 서고의 상자 앞에서 에리스가 숨을 골랐다.' },
            { role: 'user', chatId: 'n-u9', data: '상자를 다시 살펴본다.' },
            { role: 'char', chatId: 'n-a9', data: '카이가 "열쇠는 종지기에게 있어"라고 말했다.' },
            { role: 'user', chatId: 'n-u10', data: '종지기를 찾아간다.' },
            { role: 'char', chatId: 'n-a10', data: '에리스가 종탑으로 가는 길을 앞장섰다.' }
        ];
        const hypaPrompts = [];
        let failMarker = '';
        host.llmReply = (sys, body) => {
            const raw = JSON.stringify(body);
            if (sys.includes('macro narrative archivist') && raw.includes('하이파')) {
                return ['S: 금서 사건 에피소드 · 도서관에서 사라진 금서를 추적했다.', 'LOC: 옛 도서관 | TIME: 밤 | CAST: 에리스, 카이', 'N: 금서 추적 | 사라진 세 번째 금서를 찾는 중'].join('\n');
            }
            if (!sys.includes('earlier long-term memory summary')) return null;
            hypaPrompts.push(raw);
            const n = (raw.slice(raw.lastIndexOf('[MEMORY SUMMARY]')).match(/원문마커(\d)/) || [])[1] || '0';
            if (n === failMarker) return '';
            return [`S: 하이파${n} 정본 요약`, 'LOC: 옛 도서관 | TIME: 밤 | CAST: 에리스, 카이', 'E: 카이.태도 | 금서의 비밀을 털어놓음', `N: 금서 사건.${n} | 하이파${n} 사건 진행`].join('\n');
        };

        const L = await bootCore(host);
        for (const f of [ENTITY, WORLD, STORY, HYPAV3]) host.install(f);
        await waitFor(() => ['libra.entity.core', 'libra.world.core', 'libra.story.author', 'libra.hypav3.linker'].every(id => linkedIds(host).includes(id)), 8000, 'extensions linked');
        const E = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const W = host.sandboxOf('libra_world_core').LIBRA_WorldCoreAPI;
        const HV = host.sandboxOf('libra_hypav3_linker').LIBRA_HypaV3LinkerAPI;
        const idle = async () => { await E.whenIdle(8000); await W.whenIdle(8000); };
        const S = 'chat-main-01';
        const loadStore = async () => {
            const sc = plain(await L.Memory.resolveScope(false));
            return L.DbMemoryEngine.loadChatStore(sc.chatKey, sc.rawScopeId);
        };
        const hypaRecsOf = (store) => [...store.manifest.inheritedIds].map(id => store.recordsById.get(id)).filter(r => r?.importedFrom === 'hypav3');
        const hypaEpsOf = (store) => [...store.episodesById.values()].filter(ep => ep.importedFrom === 'hypav3').sort((a, b) => a.seq - b.seq);

        // LIBRA was already running in the split chat: its own two turns are analyzed first.
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        await idle();
        let store = await loadStore();
        const liveIds = plain(store.manifest.activeChain);
        assert.deepStrictEqual(liveIds.map(id => store.recordsById.get(id).turnIdx), [1, 2], 'the kept summarized message (opening position) is not a turn');

        const st0 = plain(await L.Memory.getHypaStatus());
        assert.strictEqual(st0.summaryCount, 5);
        assert.strictEqual(st0.orphanCount, 4, 'only summaries whose messages left the chat are converted');
        assert.strictEqual(st0.remainingCount, 4);
        assert.strictEqual(st0.convertedCount, 0);

        // 데이터 마이그레이션 groups ARAYA 기억 인계 and HypaV3 고아 기억 변환 side by side.
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'memory', memSettings: true });
        await waitFor(() => gui._root().innerHTML.includes('data-action="hypa-convert"'), 3000, 'hypa card status');
        const html = gui._root().innerHTML;
        const migIdx = html.indexOf('<h2>데이터 마이그레이션</h2>');
        const arayaIdx = html.indexOf('<h3>ARAYA 기억 인계</h3>');
        const hypaIdx = html.indexOf('<h3>HypaV3 고아 기억 변환</h3>');
        assert.ok(migIdx > html.indexOf('<h2>백업 · 다시 만들기 · 이전</h2>') && arayaIdx > migIdx && hypaIdx > arayaIdx, 'both cards live under 데이터 마이그레이션');
        assert.ok(html.includes('고아 기억 4개'), 'card shows what will be converted');
        gui.close();

        // Before conversion the linker injects every HypaV3 summary.
        await HV.syncFromHypaV3({ scopeId: S, force: true });
        const archiveOf = (out) => String(out.find(m => String(m.content).includes('[HypaV3 Memory Archive]'))?.content || '');
        const ask = () => host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종지기를 찾는다.' }], 'model');
        let arch = archiveOf(await ask());
        assert.ok(arch.includes('원문마커1') && arch.includes('원문마커5'), 'linker archive before conversion');

        // First run: summary 3 fails to analyze and keeps a plain packet, pending.
        failMarker = '3';
        const r1 = plain(await L.Memory.convertHypaMemory());
        assert.strictEqual(r1.ok, true, JSON.stringify(r1));
        assert.strictEqual(r1.converted, 4);
        assert.strictEqual(r1.created, 4);
        assert.strictEqual(r1.analyzed, 3);
        assert.strictEqual(r1.pending, 1);
        assert.strictEqual(r1.liveTurnBase, 8, 'four summaries of two turns each come first');
        assert.ok(r1.extensionsNotified >= 3, `extensions told to rebuild: ${r1.extensionsNotified}`);
        store = await loadStore();
        let hypaRecs = hypaRecsOf(store);
        assert.deepStrictEqual(hypaRecs.map(r => r.turnIdx), [2, 4, 6, 8]);
        assert.ok(hypaRecs.every(r => r.origin === 'inherited' && r.msgChatIds.length === 0), 'inherited, not tied to messages of this chat');
        assert.strictEqual(hypaRecs[0].favorite, true, 'HypaV3 ★ becomes a favorite');
        assert.strictEqual(hypaRecs[0].packet.s, '하이파1 정본 요약');
        assert.strictEqual(hypaRecs[2].hypaPacketPending, true);
        assert.strictEqual(hypaRecs[2].packet.source, 'hypav3_import');
        assert.ok(hypaRecs[2].packet.s.includes('원문마커3'), 'a plain packet keeps the summary text');
        assert.deepStrictEqual(plain(store.manifest.activeChain), liveIds, 'the chat’s own turns keep their records');
        assert.deepStrictEqual(liveIds.map(id => store.recordsById.get(id).turnIdx), [9, 10], 'and continue after the converted memory');
        const p2 = hypaPrompts.find(p => p.includes('원문마커2'));
        assert.ok(p2 && p2.includes('[PREVIOUS SCENE ANCHOR]') && p2.includes('하이파1 정본 요약'), 'each summary is analyzed with the previous one as anchor');
        assert.strictEqual(hypaEpsOf(store).length, 1, 'the analyzed run before the pending summary forms an episode');

        const st1 = plain(await L.Memory.getHypaStatus());
        assert.deepStrictEqual([st1.convertedCount, st1.pendingCount, st1.remainingCount], [3, 1, 0]);

        // Second run analyzes only the pending summary; a third run changes nothing.
        failMarker = '';
        const calls = hypaPrompts.length;
        const r2 = plain(await L.Memory.convertHypaMemory());
        assert.deepStrictEqual([r2.created, r2.analyzed, r2.pending, r2.episodes], [0, 1, 0, 1], JSON.stringify(r2));
        assert.strictEqual(hypaPrompts.length - calls, 1, 'only the pending summary is analyzed again');
        const r3 = plain(await L.Memory.convertHypaMemory());
        assert.strictEqual(r3.changed, false, JSON.stringify(r3));
        assert.strictEqual(hypaPrompts.length - calls, 1);
        store = await loadStore();
        const eps = hypaEpsOf(store);
        assert.deepStrictEqual(eps.map(ep => ep.seq), [1, 2]);
        assert.ok(eps.every(ep => ep.origin === 'inherited'), 'converted episodes are carried-in memory');
        assert.ok(eps[0].packet.s.includes('금서 사건'), 'episode built from the converted packets');

        // The three core extensions rebuild from the canonical store: 카이 only exists in the converted memory.
        await idle();
        const es = plain(await E.getState(S));
        assert.ok(es.entities['카이'], `Entity Core sees converted memory: ${Object.keys(es.entities).join(',')}`);
        assert.ok(JSON.stringify(plain(await W.getState(S))).includes('옛 도서관'), 'World Core sees converted locations');

        // The linker hands converted summaries over to LIBRA and keeps only the one whose messages remain.
        arch = archiveOf(await ask());
        assert.ok(!/원문마커[1-4]/.test(arch), `converted summaries are no longer injected by the linker: ${arch}`);
        assert.ok(arch.includes('원문마커5'), 'a summary with its messages still in the chat stays with the linker');
        const pv = plain(await L._internal.RequestPipeline.previewInjection({ userText: '금서를 찾는다' }));
        assert.ok(pv.ok && /하이파\d 정본|금서 사건/.test(pv.combinedPrompt), 'LIBRA injects the converted memory itself');

        // A summary edited in the HypaV3 modal replaces its record in place.
        const oldId = hypaRecs[1].id;
        chat.hypaV3Data.summaries[1].text = '원문마커2 (수정) 카이가 세 번째 금서가 불타 사라졌다고 털어놓았다.';
        assert.strictEqual(plain(await L.Memory.getHypaStatus()).editedCount, 1);
        const r4 = plain(await L.Memory.convertHypaMemory());
        assert.deepStrictEqual([r4.replaced, r4.created, r4.analyzed], [1, 1, 1], JSON.stringify(r4));
        store = await loadStore();
        hypaRecs = hypaRecsOf(store);
        assert.strictEqual(hypaRecs.length, 4);
        assert.ok(hypaRecs[1].id !== oldId && !store.recordsById.has(oldId), 'old record replaced');
        assert.ok(hypaRecs[1].cleanA.includes('(수정)'));
        assert.deepStrictEqual(hypaRecs.map(r => r.turnIdx), [2, 4, 6, 8], 'replacement keeps its place');

        // Converted memory belongs to LIBRA: a record deleted in LIBRA stays deleted ...
        const view = plain(await L.Memory.getViewerData({ fresh: false, syncLive: false }));
        await L.Memory.deleteItem(view.chatKey, hypaRecs[3].id, false, view.label);
        assert.strictEqual(plain(await L.Memory.getHypaStatus()).deletedCount, 1);
        const r5 = plain(await L.Memory.convertHypaMemory());
        assert.deepStrictEqual([r5.created, r5.skippedDeleted, r5.converted], [0, 1, 3], JSON.stringify(r5));
        // ... and clearing the HypaV3 modal afterwards does not take it away.
        chat.hypaV3Data = { summaries: [] };
        const st6 = plain(await L.Memory.getHypaStatus());
        assert.deepStrictEqual([st6.summaryCount, st6.detachedCount], [0, 3]);
        const r6 = plain(await L.Memory.convertHypaMemory());
        assert.strictEqual(r6.ok, true, JSON.stringify(r6));
        store = await loadStore();
        assert.strictEqual(hypaRecsOf(store).length, 3, 'converted memory survives a cleared HypaV3 modal');
        assert.deepStrictEqual(liveIds.map(id => store.recordsById.get(id).turnIdx), [9, 10]);

        // The 고아 기억 변환 button asks first, converts, and reports; a summary added later goes after the rest.
        chat.hypaV3Data = { summaries: [{ text: '원문마커6 종지기가 열쇠를 건네며 금서의 행방을 일러 주었다.', chatMemos: memos(11) }] };
        const doc = host.plugins.get(CORE_NAME).doc;
        await gui.open({ page: 'memory', memSettings: true });
        await waitFor(() => gui._root().innerHTML.includes('남음 1개'), 3000, 'hypa card refreshed');
        const acting = gui._act('hypa-convert');
        await waitFor(() => doc.getElementById('libra-dialog'), 3000, 'confirm dialog');
        assert.ok(doc.getElementById('libra-dialog').innerHTML.includes('HypaV3 고아 기억 1개'), 'confirm names what will be converted');
        await doc.getElementById('libra-dialog').dispatch('keydown', { key: 'Enter' });
        await acting;
        await waitFor(() => gui._root().innerHTML.includes('정본 기억 4건 (새로 1 · 교체 0)'), 3000, 'conversion result shown');
        gui.close();
        store = await loadStore();
        const finalRecs = hypaRecsOf(store);
        assert.deepStrictEqual(finalRecs.map(r => (r.cleanA.match(/원문마커(\d)/) || [])[1]), ['1', '2', '3', '6'], 'kept order: earlier memory first');
        assert.deepStrictEqual(liveIds.map(id => store.recordsById.get(id).turnIdx), [9, 10]);

        // The only error is the empty reply staged above for summary 3.
        const errs = host.errors.filter(e => !JSON.stringify(e).includes('returned no text content'));
        assert.strictEqual(errs.length, 0, JSON.stringify(errs.slice(0, 3)));
    });

    await test('142. Entity Core 주인공 흡수: a character that was really {{user}} becomes a protagonist alias across turns, rebuild, revert, AI and prompt', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const S = 'chat-ec-142';
        await api.setPersona(S, '푸딩');

        // Long-term memory tracked "수상한 남자" as someone else; the protagonist 푸딩 has no card of its own yet.
        const db = L.DbMemoryEngine;
        const store = await db.loadChatStore(db.makeChatKey(null, null, 0, 0, S), S);
        const T1 = { id: 'ec142-1', turnIdx: 1, cleanU: '골목 어귀에서 "미안해, 놀랐지?" 하고 사과했다.', cleanA: '수상한 남자가 모자를 눌러쓰고 강태오를 지켜보았다. 강태오가 고개를 돌렸다.', packet: { s: '골목 조우', loc: '골목', time: '2026-12-08 밤', cast: ['수상한 남자', '강태오'], axes: { E: [{ key: '수상한 남자.기분', text: '경계함' }, { key: '수상한 남자 -> 강태오 (trust)', text: '거리를 둔다' }, { key: '강태오 -> 수상한 남자 (trust)', text: '의심한다' }] } } };
        const T2 = { id: 'ec142-2', turnIdx: 2, cleanU: '이름을 물었다.', cleanA: '강태오가 명함을 내밀었다.', packet: { s: '정체 확인', loc: '카페', time: '2026-12-08 밤', cast: ['강태오'], axes: { E: [{ key: '강태오.기분', text: '차분함' }] } } };
        const T3 = { id: 'ec142-3', turnIdx: 3, cleanU: '"내가 누군지 알아?"', cleanA: '수상한 남자가 강태오에게 다가갔다. 강태오가 눈을 가늘게 떴다.', packet: { s: '재회', loc: '카페', time: '2026-12-09 낮', cast: ['수상한 남자', '강태오'], axes: { E: [{ key: '수상한 남자.기분', text: '여유로움' }, { key: '수상한 남자 -> 강태오 (trust)', text: '시험해 본다' }] } } };
        const seed = (list) => {
            for (const t of list) store.recordsById.set(t.id, { ...t, origin: 'live', rawU: t.cleanU, rawA: t.cleanA });
            store.manifest.activeChain = list.map(t => t.id);
        };
        seed([T1, T2]);
        await api.rebuild(S);
        let st = plain(await api.getState(S));
        assert.ok(st.entities['수상한 남자'] && st.entities['강태오'] && !st.entities['푸딩'], `before: separate 수상한 남자, no protagonist card: ${Object.keys(st.entities).join(',')}`);
        assert.ok(st.reader.gauges.relsim.pairs['@persona::수상한 남자'], 'before: 수상한 남자 has an NPC relationship pair with the protagonist');

        // App: on the protagonist's card, absorb 수상한 남자.
        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S, entity: '푸딩' });
        const overlay = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const html = () => overlay.innerHTML;
        const fake = (attr, action, data = {}, fields = null) => {
            const form = fields ? { querySelectorAll: () => Object.entries(fields).map(([name, value]) => ({ type: 'text', value, checked: false, getAttribute: k => (k === 'name' ? name : null) })) } : null;
            const node = { dataset: { ...data }, getAttribute: k => (k === attr ? action : null), closest: sel => (sel === '[data-ext-form]' ? form : null) };
            return { type: 'button', value: '', closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        const click = (action, data, fields) => overlay.dispatch('click', { target: fake('data-ext-action', action, data, fields) });
        assert.ok(html().includes('★ 주인공 (페르소나)') && html().includes('data-target="merge:푸딩"') && html().includes('🔗 흡수'), 'protagonist card offers 🔗 흡수');
        assert.ok(html().includes('인물<b>2</b>'), 'two NPCs listed before absorbing');
        await click('ec-edit', { target: 'merge:푸딩' });
        assert.ok(html().includes('다른 인물을 주인공 푸딩에 흡수하기') && html().includes('<option value="수상한 남자">') && !html().includes('<option value="푸딩">'), 'absorb form names the protagonist as the keeper and lists NPCs only');
        await click('ec-merge-entity', { key: '푸딩' }, { f_absorb_source: '수상한 남자' });
        assert.ok(html().includes('인물<b>1</b>') && html().includes('별칭 수상한 남자'), 'absorbed name leaves the NPC list and shows as the protagonist alias');

        const pairsTo = (s, re) => Object.keys(s.reader.gauges.relsim.pairs).filter(pk => re.test(pk));
        const checkFolded = (s, mentions, label) => {
            assert.ok(s.entities['푸딩'] && !s.entities['수상한 남자'], `${label}: folded into 푸딩: ${Object.keys(s.entities).join(',')}`);
            assert.strictEqual(s.entities['푸딩'].name, '푸딩', `${label}: protagonist keeps its name`);
            assert.ok(s.entities['푸딩'].aliases.includes('수상한 남자'), `${label}: alias kept`);
            assert.strictEqual(s.entities['푸딩'].mentions, mentions, `${label}: mentions`);
            assert.deepStrictEqual(pairsTo(s, /::(수상한 남자|푸딩)$/), [], `${label}: no relationship pair of the protagonist with itself`);
            assert.ok(!Object.values(s.relations).some(r => ['수상한 남자', '푸딩'].includes(r.from) && ['수상한 남자', '푸딩'].includes(r.to)), `${label}: no self relation`);
            assert.ok(!Object.keys(s.reader.gauges.body || {}).includes('수상한 남자') && !Object.keys(s.reader.gauges.intimacy || {}).includes('수상한 남자'), `${label}: no NPC gauges under the alias`);
        };
        st = plain(await api.getState(S));
        checkFolded(st, 1, 'absorbed');
        assert.ok(Object.values(st.relations).some(r => r.from === '푸딩' && r.to === '강태오'), 'the absorbed character\'s relation now belongs to the protagonist');
        assert.ok(st.reader.gauges.relsim.pairs['@persona::강태오'], 'the protagonist keeps its pair with 강태오');
        const ed = plain(await api.getEdits(S));
        assert.strictEqual(ed.aliases['수상한 남자']?.targetKey, '푸딩');
        assert.strictEqual(ed.aliases['수상한 남자']?.persona, true, 'alias is marked as a protagonist alias');
        const persona = plain(await api.getPersona(S));
        assert.deepStrictEqual([persona.key, persona.aliasKeys], ['푸딩', ['수상한 남자']], JSON.stringify(persona));

        // The next turn: the absorbed name keeps meaning the protagonist.
        seed([T1, T2, T3]);
        await api.analyzeTurnNow({ scopeId: S, turn: T3 });
        st = plain(await api.getState(S));
        checkFolded(st, 2, 'next turn');

        // Rebuild from long-term memory, then a revert (reroll) of turn 3: still the protagonist.
        await api.rebuild(S);
        checkFolded(plain(await api.getState(S)), 2, 'rebuild');
        seed([T1, T2]);
        await kernelOf(host).broadcastLifecycle('turn-reverted', { scopeId: S, revertedIds: ['ec142-3'], prevLength: 3, nextLength: 2 });
        await waitFor(async () => Number(plain(await api.getState(S)).entities['푸딩']?.mentions) === 1, 4000, 'revert rebuild');
        checkFolded(plain(await api.getState(S)), 1, 'revert');
        seed([T1, T2, T3]);
        await api.rebuild(S);

        // AI analysis profiles NPCs only, even if the reply names the protagonist alias.
        let profiled = '';
        host.llmReply = (sys, body) => {
            if (!sys.includes('You are LIBRA Entity Core')) return null;
            profiled = String(body?.messages?.[1]?.content || '');
            return JSON.stringify({ entities: [{ name: '강태오', gender: 'male', coreMind: '정체를 캐낸다' }, { name: '수상한 남자', coreMind: '정체를 숨긴다' }] });
        };
        const ai = plain(await api.analyze(S));
        host.llmReply = null;
        assert.deepStrictEqual(ai.entities, ['강태오'], JSON.stringify(ai));
        assert.ok(profiled.includes('Characters to profile: 강태오') && !/Characters to profile:[^\n]*(수상한 남자|푸딩)/.test(profiled), 'protagonist alias not sent for NPC profiling');
        st = plain(await api.getState(S));
        assert.strictEqual(st.entities['강태오'].profile?.coreMind, '정체를 캐낸다');
        assert.ok(st.entities['푸딩'].profile?.coreMind !== '정체를 숨긴다' && !st.entities['수상한 남자'], 'alias profile not applied to anyone');

        // Prompt: the protagonist block names the alias; no NPC row for it.
        const pv = plain(await api.previewPrompt(S, '강태오에게 다가간다.'));
        assert.ok(pv.live.includes('[Entity Core User Persona | role="user_reference"]') && pv.live.includes('Also Referred To As: 수상한 남자'), pv.live.slice(0, 1200));
        assert.ok(!pv.archive.includes('Name: 수상한 남자') && !pv.live.includes('Name: 수상한 남자') && !pv.cardsArchive.includes('수상한 남자'), 'no NPC entry for the alias');

        // An NPC can't absorb the protagonist; releasing the alias in settings makes 수상한 남자 separate again on rebuild.
        assert.strictEqual(plain(await api.mergeEntities(S, '푸딩', '강태오')).reason, 'persona_source');
        await click('ec-view', { view: 'settings' });
        assert.ok(html().includes('수상한 남자</span><span class="v">→ 푸딩 ★ 주인공'), 'settings list the protagonist alias');
        await click('ec-unmerge-alias', { key: '수상한 남자' });
        assert.deepStrictEqual(plain(await api.getPersona(S)).aliasKeys, []);
        await api.rebuild(S);
        st = plain(await api.getState(S));
        assert.ok(st.entities['수상한 남자'] && st.reader.gauges.relsim.pairs['@persona::수상한 남자'], 'released alias is tracked as its own character again');

        // API: '@persona' keeps the protagonist.
        const again = plain(await api.mergeEntities(S, '수상한 남자', '@persona'));
        assert.ok(again.ok && again.persona && again.targetKey === '푸딩', JSON.stringify(again));
        checkFolded(plain(await api.getState(S)), 2, 'api');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('143. Hub file buttons (이어받기·복원·설정 복원·정규식 JSON): the picker survives hub re-renders, imports report progress, wrong files are explained', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 6000, 'entity core linked');
        const E = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        await E.whenIdle(5000);
        await E.addEntity('chat-main-01', { name: '아린', mood: '차분', coreMind: '푸딩을 지킨다' });
        await L.Memory.syncNow({ excludeRecentTurns: 0 });
        const backup = plain(await L.Memory.exportBackup({}));
        const gBackup = plain(await L.Memory.exportGlobalBackup({}));
        assert.ok(backup.records.length > 0 && backup.extensions?.['libra.entity.core']?.scoped, 'source backup carries turns and extension data');
        const fileOf = (name, value) => ({ name, text: async () => (typeof value === 'string' ? value : JSON.stringify(value)) });

        // Updated bot: a new chat holding only its greeting
        const v2 = { id: 'char-v2', chaId: 'char-v2', name: '아린', chatPage: 0, chats: [{ id: 'chat-v2', name: 'v2', isStreaming: false, localLore: [], message: [{ role: 'char', chatId: 'v2g', data: 'v2 인사말' }] }], lorebook: [], globalLore: [] };
        host.mockChar = v2;
        host.dbState.characters = [v2];

        const doc = host.plugins.get(CORE_NAME).doc;
        const gui = L._internal.LibraGUI;
        await gui.open({ page: 'memory', memSettings: true });
        const root = gui._root();
        assert.ok(root.innerHTML.includes('data-action="mem-import"') && root.innerHTML.includes('data-action="cfg-import"'), 'backup buttons rendered');
        assert.ok(!root.innerHTML.includes('type="file"'), 'no file input lives inside the re-rendered hub');
        const frames = [];
        const desc = Object.getOwnPropertyDescriptor(root, 'innerHTML');
        Object.defineProperty(root, 'innerHTML', { configurable: true, get: desc.get, set: (v) => { frames.push(String(v)); desc.set(v); } });
        const picker = () => doc.getElementById('libra-file-picker');

        // 이어받기: the picker sits outside the hub and still receives the file after re-renders
        await gui._act('mem-import');
        const p1 = picker();
        assert.ok(p1 && p1.type === 'file', 'file picker opened');
        assert.ok(!root.contains(p1), 'picker is outside the hub root');
        await gui.open({ page: 'memory', memSettings: true });
        assert.strictEqual(picker(), p1, 'a hub re-render while the picker is open keeps the same picker');
        p1.files = [fileOf('libra-memory-2026-12-10.json', backup)];
        await p1.dispatch('change', {});
        await waitFor(() => root.innerHTML.includes('이어받기 완료'), 8000, 'migrate result shown');
        assert.ok(!picker(), 'picker removed after use');
        const res = root.innerHTML;
        assert.ok(res.includes(`턴 ${backup.records.length}개`) && res.includes('확장 1개') && res.includes(`T${backup.records.length + 1}부터 이어집니다`), res.slice(res.indexOf('lb-result'), res.indexOf('lb-result') + 200));
        for (const s of ['파일 읽는 중', '이어받기 시작', '턴 기억 반영 중', '현재 채팅과 맞추는 중', '확장 데이터 반영 중 1/1']) {
            assert.ok(frames.some(f => f.includes(s)), `progress stage shown: ${s}`);
        }
        assert.ok(frames.some(f => /data-action="mem-import" disabled><span class="lb-spin">/.test(f)), 'button shows a spinner while importing');
        assert.ok(plain(await E.getState('chat-v2')).entities['아린'], 'extension data landed in the new chat');
        const sc = plain(await L.Memory.resolveScope(false));
        const st = await L.DbMemoryEngine.loadChatStore(sc.chatKey, sc.rawScopeId);
        assert.strictEqual(L.DbMemoryEngine.getActiveRecords(st).length, backup.records.length, 'carried turns are active in the new chat');

        // 이어받기 with a settings backup or junk: explained, nothing written
        await gui._act('mem-import');
        picker().files = [fileOf('settings.json', gBackup)];
        await picker().dispatch('change', {});
        await waitFor(() => root.innerHTML.includes('전역 설정 백업 파일입니다'), 3000, 'settings file explained');
        await gui._act('mem-import');
        picker().files = [fileOf('broken.json', '{not json')];
        await picker().dispatch('change', {});
        await waitFor(() => root.innerHTML.includes('JSON 파일을 읽지 못했습니다'), 3000, 'broken file explained');

        // 복원: confirm, then the same picker path
        const acting = gui._act('mem-restore');
        await waitFor(() => doc.getElementById('libra-dialog'), 3000, 'restore confirm');
        await doc.getElementById('libra-dialog').dispatch('keydown', { key: 'Enter' });
        await acting;
        picker().files = [fileOf('libra-memory.json', backup)];
        await picker().dispatch('change', {});
        await waitFor(() => /(복원 완료|이어받기로 가져왔습니다)/.test(root.innerHTML) && !root.innerHTML.includes('⏳'), 8000, 'restore result shown');

        // 설정 복원: a chat memory backup is explained; the real settings backup restores
        await kernelOf(host).updateSettings('libra.entity.core', { aiInterval: 7 });
        const gAct = gui._act('cfg-import');
        await waitFor(() => doc.getElementById('libra-dialog'), 3000, 'settings confirm');
        await doc.getElementById('libra-dialog').dispatch('keydown', { key: 'Enter' });
        await gAct;
        picker().files = [fileOf('libra-memory.json', backup)];
        await picker().dispatch('change', {});
        await waitFor(() => root.innerHTML.includes('채팅 기억 백업 파일입니다'), 3000, 'memory file explained on settings restore');
        const gAct2 = gui._act('cfg-import');
        await waitFor(() => doc.getElementById('libra-dialog'), 3000, 'settings confirm 2');
        await doc.getElementById('libra-dialog').dispatch('keydown', { key: 'Enter' });
        await gAct2;
        await gui.open({ page: 'memory', memSettings: true });
        picker().files = [fileOf('settings.json', gBackup)];
        await picker().dispatch('change', {});
        await waitFor(() => root.innerHTML.includes('설정 복원 완료'), 5000, 'settings restored');
        assert.notStrictEqual(kernelOf(host).getSettings('libra.entity.core').aiInterval, 7, 'extension settings came back from the backup');

        // 정규식 JSON 올리기
        await gui._act('rx-upload');
        picker().files = [fileOf('regex.json', [{ comment: 'mask', type: 'editprocess', in: '시계탑', out: '종탑', ableFlag: true, flag: 'g' }])];
        await picker().dispatch('change', {});
        await waitFor(async () => plain(await L.Memory.getRegexState({ force: true }))?.chatUpload, 3000, 'regex uploaded');
        assert.ok(!picker(), 'picker removed after regex upload');
        // A file of display-only scripts has nothing for memory analysis: it is explained and changes nothing.
        await gui._act('rx-upload');
        picker().files = [fileOf('display.json', [{ comment: 'hide', type: 'editdisplay', in: '<img>', out: '', ableFlag: false }])];
        await picker().dispatch('change', {});
        await waitFor(() => !picker(), 3000, 'display-only upload handled');
        await tick(10);
        const rxAfter = plain(await L.Memory.getRegexState({ force: true }));
        assert.ok(rxAfter.chatUpload && rxAfter.charList.some(e => e.in === '시계탑'), 'the earlier editprocess upload stays in place');
        const mixed = await L.Memory.setChatRegex([{ type: 'editdisplay', in: 'a', out: 'b' }, { type: 'editprocess', in: '종탑', out: '탑' }]);
        assert.deepStrictEqual([mixed.count, mixed.skipped], [1, 1], 'only editprocess scripts are stored; the rest are counted as skipped');
        gui.close();
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    await test('144. Entity Core 관계 판정 균형 · 몸 상태 만료 · 무작위 상태 이상: companions stay friendly through fights, real hostility still counts, symptoms fade, status effects roll, cure, replay and edit', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(ENTITY);
        await waitFor(() => linkedIds(host).includes('libra.entity.core'), 4000, 'entity core linked');
        const api = host.sandboxOf('libra_entity_core').LIBRA_EntityCoreAPI;
        const pairOf = async (S, name) => plain(await api.getState(S)).reader.gauges.relsim.pairs[`@persona::${name}`] || null;

        // 1) A companion fighting enemies beside the protagonist: anger at goblins is not anger at 푸딩.
        const S1 = 'chat-ec-144-ally';
        await api.setPersona(S1, '푸딩');
        for (let i = 1; i <= 4; i += 1) {
            await api.analyzeTurnNow({ scopeId: S1, turn: {
                id: `ec144-a${i}`, turnIdx: i,
                cleanU: '푸딩은 세령과 함께 고블린들에게 맞섰다.',
                cleanA: '세령이 검을 뽑아 고블린들을 제압했다. 적들이 저항하며 비명을 질렀다. 세령은 푸딩의 등을 맡고 함께 싸웠다.',
                packet: { s: '고블린 습격', loc: '숲길', cast: ['세령'], axes: { E: [{ key: '세령 -> 고블린 (hostility)', text: '증오' }, { key: '세령.감정', text: '분노와 긴장' }] } }
            } });
        }
        const ally = await pairOf(S1, '세령');
        assert.ok(ally && ally.affinity >= 50 && ally.trust >= 50, `companion stays friendly after 4 battle turns: ${JSON.stringify(ally)}`);
        assert.ok(!['conflict', 'coercion'].includes(ally.lastAct), `no conflict recorded against the protagonist: ${ally.lastAct}`);

        // 2) Hostility aimed at the protagonist still lowers the relationship.
        const S2 = 'chat-ec-144-foe';
        await api.setPersona(S2, '푸딩');
        for (let i = 1; i <= 2; i += 1) {
            await api.analyzeTurnNow({ scopeId: S2, turn: {
                id: `ec144-h${i}`, turnIdx: i,
                cleanU: '세령에게 다가갔다.',
                cleanA: '세령이 푸딩을 노려보며 "용서 못 해. 가만두지 않겠어."라고 말했다.',
                packet: { s: '대치', loc: '골목', cast: ['세령'], axes: { E: [] } }
            } });
        }
        const foe = await pairOf(S2, '세령');
        assert.ok(foe && foe.affinity < 45 && foe.lastAct === 'conflict', `real hostility toward 푸딩 lowers affinity: ${JSON.stringify(foe)}`);

        // 3) A passing symptom fades once the story stops mentioning it.
        const S3 = 'chat-ec-144-body';
        await api.setPersona(S3, '푸딩');
        const walk = (i, extra = '') => ({
            id: `ec144-w${i}`, turnIdx: i,
            cleanU: '세령과 시장을 걸었다.',
            cleanA: `세령이 노점의 사과를 집어 들었다.${extra}`,
            packet: { s: '시장 산책', loc: '시장', cast: ['세령'], axes: { E: [] } }
        });
        await api.analyzeTurnNow({ scopeId: S3, turn: walk(1, ' 세령은 피곤했다.') });
        let body = plain(await api.getState(S3)).reader.gauges.body['세령'];
        assert.ok(body?.symptoms?.includes('피로'), `fatigue picked up: ${JSON.stringify(body?.symptoms)}`);
        for (let i = 2; i <= 7; i += 1) await api.analyzeTurnNow({ scopeId: S3, turn: walk(i) });
        body = plain(await api.getState(S3)).reader.gauges.body['세령'];
        assert.ok(!body?.symptoms?.includes('피로'), `fatigue fades after turns without a mention: ${JSON.stringify(body?.symptoms)}`);

        // 4) Random status effects: off by default, seeded when on, cured in the story, replayed identically.
        const S4 = 'chat-ec-144-status';
        await api.setPersona(S4, '푸딩');
        const catalog = api.getStatusCatalog();
        assert.ok(catalog.length >= 15 && catalog.some(c => c.kind === 'fantasy') && catalog.every(c => c.label && c.directive), 'catalog exposed');
        const kindOf = Object.fromEntries(catalog.map(c => [c.id, c.kind]));
        const db = L.DbMemoryEngine;
        const store = await db.loadChatStore(db.makeChatKey(null, null, 0, 0, S4), S4);
        const turns = Array.from({ length: 40 }, (_, k) => walk(k + 1)).map(t => ({ ...t, id: t.id.replace('w', 's') }));
        for (const t of turns.slice(0, 10)) await api.analyzeTurnNow({ scopeId: S4, turn: t });
        assert.deepStrictEqual(plain(await api.getStatusEffects(S4)), [], 'no random effects while the setting is off (default)');

        await kernelOf(host).updateSettings('libra.entity.core', { statusEffects: 'high' });
        const fresh = [];
        for (const t of turns.slice(10)) {
            const r = plain(await api.analyzeTurnNow({ scopeId: S4, turn: t }));
            (r?.state || []).filter(x => /새로 걸림/.test(x.title)).forEach(x => fresh.push(x.title));
        }
        assert.ok(fresh.length >= 1, `at 15% per turn something happens within 30 turns: ${fresh.length}`);
        assert.ok(fresh.every(t => t.startsWith('세령 · ')), `only the NPC on stage, never the protagonist: ${fresh.join(' / ')}`);
        const freshIds = fresh.map(t => catalog.find(c => t.includes(`상태 이상: ${c.label}`))?.id);
        assert.ok(freshIds.every(id => id && kindOf[id] !== 'fantasy'), `a modern market scene draws no fantasy effects: ${fresh.join(' / ')}`);
        const live = plain(await api.getStatusEffects(S4));

        // Replay: a rebuild from the same turns reaches the same effects.
        for (const t of turns) store.recordsById.set(t.id, { ...t, origin: 'live', rawU: t.cleanU, rawA: t.cleanA });
        store.manifest.activeChain = turns.map(t => t.id);
        await api.rebuild(S4);
        assert.deepStrictEqual(plain(await api.getStatusEffects(S4)).map(r => r.effects.map(e => `${e.id}@${e.untilTurn}`)), live.map(r => r.effects.map(e => `${e.id}@${e.untilTurn}`)), 'rebuild replays the same seeded effects');

        // Manual: apply a cold, see it in the prompt, cure it in the story.
        await kernelOf(host).updateSettings('libra.entity.core', { statusEffects: 'off' });
        await api.clearStatusEffect(S4, '세령');
        const applied = plain(await api.applyStatusEffect(S4, '세령', 'cold', 6));
        assert.strictEqual(applied.ok, true);
        let pv = plain(await api.previewPrompt(S4, '세령을 본다'));
        assert.ok(pv.live.includes('Status Effect [TEMPORARY]: 감기 기운') && pv.live.includes('재채기'), `live prompt carries the effect:\n${pv.live}`);
        await api.analyzeTurnNow({ scopeId: S4, turn: { ...walk(41), id: 'ec144-s41', cleanA: '세령은 감기약을 먹고 일찍 잠들었다.' } });
        await api.analyzeTurnNow({ scopeId: S4, turn: { ...walk(42), id: 'ec144-s42' } });
        assert.deepStrictEqual(plain(await api.getStatusEffects(S4, '세령')), [], 'the cold is cured once she takes medicine');
        pv = plain(await api.previewPrompt(S4, '세령을 본다'));
        assert.ok(!pv.live.includes('Status Effect [TEMPORARY]'), 'cured effect leaves the prompt');

        // App: the body card lists effects and applies / clears them.
        await kernelOf(host).openUiApp('libra.entity.core', { scopeId: S4, entity: '세령' });
        const overlay = host.plugins.get('libra_entity_core').doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
        const fake = (attr, action, data = {}, fields = null) => {
            const form = fields ? { querySelectorAll: () => Object.entries(fields).map(([name, value]) => ({ type: 'text', value, checked: false, getAttribute: k => (k === 'name' ? name : null) })) } : null;
            const node = { dataset: { ...data }, getAttribute: k => (k === attr ? action : null), closest: sel => (sel === '[data-ext-form]' ? form : null) };
            return { type: 'button', value: '', closest: sel => (sel === `[${attr}]` ? node : null) };
        };
        const click = (action, data, fields) => overlay.dispatch('click', { target: fake('data-ext-action', action, data, fields) });
        await click('ec-section', { section: 'gauges' });
        assert.ok(overlay.innerHTML.includes('🎲 상태 이상') && overlay.innerHTML.includes('걸린 상태 이상이 없습니다'), 'body card shows the status box');
        await click('ec-status-add', { key: '세령' }, { f_effect: 'hiccups' });
        assert.ok(overlay.innerHTML.includes('딸꾹질 · '), 'hiccups applied from the app');
        assert.deepStrictEqual(plain(await api.getStatusEffects(S4, '세령'))[0].effects.map(e => e.id), ['hiccups']);
        await click('ec-status-clear', { key: '세령', effect: 'hiccups' });
        assert.deepStrictEqual(plain(await api.getStatusEffects(S4, '세령')), [], 'cleared from the app');
        assert.strictEqual(host.errors.length, 0, JSON.stringify(host.errors.slice(0, 3)));
    });

    const failed = results.filter(r => !r.ok);
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    process.exit(failed.length ? 1 : 0);
})().catch((err) => {
    console.error(err);
    process.exit(1);
});
