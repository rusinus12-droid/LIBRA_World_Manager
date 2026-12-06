'use strict';
// LIBRA World Manager v4 verification suite.
// Runs every plugin in its own isolated vm context (RisuAI @api 3.0 semantics) via tests/harness.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRisuHost, parseHeader, waitFor, tick, ROOT } = require('./harness/risu-host.cjs');
const verifyArayaTakeover = require('./araya_takeover.cjs');

const CORE = 'LIBRA_World_Manager.js';
const GRADIA = 'extensions/libra_gradia_reader.js';
const TEMPLATE = 'extensions/libra_extension_template.js';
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
        const sync = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'tools', 'sync-sdk.cjs'), '--check']);
        assert.strictEqual(sync.status, 0, `SDK out of sync: ${sync.stderr}`);
        assert.ok(!/LMAI_Narrative|NarrativeDirector|StoryLedgerX|HierarchicalWorldManager\b|EntityManager\b/.test(coreSource), 'narrative layers must be gone from the core');
    });

    await test('2. Fresh install boots isolated and opens "처음 시작하기" once', async () => {
        const host = createRisuHost();
        const LIBRA = await bootCore(host);
        assert.strictEqual(LIBRA.coreVersion, '4.0.0');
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
    net.install(GRADIA);
    net.install(TEMPLATE);

    await test('8. LibraLink: independent plugins register with the core over IPC', async () => {
        await waitFor(() => linkedIds(net).length === 2, 5000, 'two linked extensions');
        assert.deepStrictEqual(linkedIds(net), ['libra.ext.template', 'libra.gradia.reader']);
        assert.strictEqual(net.ipcDenied.length, 0, JSON.stringify(net.ipcDenied));
        const g = kernelOf(net).get('libra.gradia.reader');
        assert.strictEqual(g.pluginName, 'libra_gradia_reader');
        assert.strictEqual(g.hasApp, true);
        assert.ok(g.settingsSchema.some(f => f.key === 'sceneVariance'));
        // Extension apps get their own RisuAI settings entry.
        await waitFor(() => net.settings.some(s => s.plugin === 'libra_gradia_reader'), 2000, 'gradia launcher');
    });

    await test('9. IPC is refused unless both plugins allow each other', async () => {
        net.load(probeScript({ name: 'libra_unknown_ext', id: 'test.rogue', caps: ['memory:read'] }), { quiet: true });
        net.load(probeScript({ name: 'libra_world_core', id: 'test.noallow', caps: ['memory:read'], allowIpc: false }), { quiet: true });
        await sleep(400);
        assert.ok(net.ipcDenied.some(d => d.from === 'libra_unknown_ext'), 'core does not list libra_unknown_ext');
        assert.ok(net.ipcDenied.some(d => d.from === 'libra_world_core'), 'plugin without //@allowed-ipc cannot reach the core');
        assert.ok(!linkedIds(net).includes('test.rogue') && !linkedIds(net).includes('test.noallow'));
        net.unload('libra_unknown_ext');
        net.unload('libra_world_core');
    });

    await test('10. Extension prompt contributions and turn dispatch run across the IPC boundary', async () => {
        const out = await net.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑으로 가자' }], 'model');
        const staticBlock = out.find(m => String(m.content).startsWith('[LIBRA Static Context'));
        assert.ok(staticBlock && staticBlock.content.includes('[Extension Template Rules]'), 'template archive contribution must be injected');
        const inj = NET._internal.MemoryState.lastInjection;
        assert.ok(inj.extensions.some(e => e.ext === 'libra.ext.template' && e.tier === 'archive'));
        const r1 = await NET.Memory.syncNow();
        assert.ok(r1.dispatched >= 1, `turns must reach extensions, got ${r1.dispatched}`);
        const stateKey = 'libra:ext:v2:libra.ext.template:chat-main-01:state';
        await waitFor(() => net.storageMap.has(stateKey), 3000, 'template state write');
        assert.ok(JSON.parse(net.storageMap.get(stateKey)).turnsObserved >= 1);
        const r2 = await NET.Memory.syncNow();
        assert.strictEqual(r2.dispatched, 0, 'watermarks keep onTurnAnalyzed idempotent');
        await NET.Config.update({});
        await kernelOf(net).setEnabled('libra.ext.template', false);
        const off = await net.runBeforeRequest([{ role: 'user', content: '다시' }], 'model');
        assert.ok(!off.some(m => String(m.content).includes('[Extension Template Rules]')), 'disabled extension contributes nothing');
        await kernelOf(net).setEnabled('libra.ext.template', true);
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
        assert.strictEqual(check.extensions['libra.gradia.reader'].ok, true);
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
        const g = apps.find(a => a.extensionId === 'libra.gradia.reader');
        assert.ok(g && /판독/.test(g.badge), `badge expected, got ${g?.badge}`);
        await NET.GUI.open('extensions');
        assert.strictEqual(net.containers.get(CORE_NAME), 'fullscreen');
        const res = await kernelOf(net).openUiApp('libra.gradia.reader', {});
        assert.strictEqual(res.ok, true, JSON.stringify(res));
        assert.strictEqual(net.containers.get(CORE_NAME), null, 'hub hands the screen over');
        assert.strictEqual(net.containers.get('libra_gradia_reader'), 'fullscreen');
        const doc = net.plugins.get('libra_gradia_reader').doc;
        const overlay = doc.body.children.find(c => c.className === 'libra-ext-app-overlay');
        assert.ok(overlay && overlay.innerHTML.includes('6대 도메인') && overlay.innerHTML.includes('ext-app-kpi'));
    });

    await test('13. Core reload: plugins reconnect on core.ready; extension-first load order works', async () => {
        net.unload(CORE_NAME);
        net.load(coreSource, { quiet: true });
        await waitFor(() => linkedIds(net).length === 2, 6000, 'relink after core reload');
        const host = configuredHost();
        host.install(GRADIA);
        await sleep(300);
        await bootCore(host);
        await waitFor(() => linkedIds(host).includes('libra.gradia.reader'), 6000, 'late core');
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
        const r = await L.Installer.install(['libra_gradia_reader'], { reloadDelayMs: 50 });
        assert.strictEqual(r.ok, true, JSON.stringify(r));
        const rec = host.db.plugins.find(p => p.name === 'libra_gradia_reader');
        assert.ok(rec, 'record written through setDatabase');
        assert.strictEqual(rec.version, '3.0');
        assert.strictEqual(rec.versionOfPlugin, '2.0.0');
        assert.deepStrictEqual(rec.allowedIPC, [CORE_NAME]);
        assert.strictEqual(rec.enabled, true);
        assert.ok(rec.updateURL.endsWith('extensions/libra_gradia_reader.js'));
        for (const k of ['displayName', 'script', 'arguments', 'realArg', 'argMeta', 'customLink']) assert.ok(k in rec, `record field ${k}`);
        assert.ok(host.db.plugins.some(p => p.name === CORE_NAME), 'existing plugins are preserved');
        await waitFor(() => host.loadPluginsCalls === 1 && libraOf(host) && libraOf(host) !== L, 3000, 'plugin reload');
        L = libraOf(host);
        await waitFor(() => linkedIds(host).includes('libra.gradia.reader'), 6000, 'installed plugin connects');
        // Migrating entries are not installable; ported cores install from GitHub like any extension.
        assert.strictEqual((await L.Installer.install([MIGRATING_ENTRY.pluginName], { reload: false })).results[0].reason, 'migrating');
        const wc = await L.Installer.install(['libra_world_core'], { reload: false });
        assert.strictEqual(wc.ok, true, JSON.stringify(wc));
        const wcRec = host.db.plugins.find(p => p.name === 'libra_world_core');
        assert.strictEqual(wcRec.versionOfPlugin, '2.0.0');
        assert.deepStrictEqual(wcRec.allowedIPC, [CORE_NAME]);
        // File whose header does not match the registry entry is refused.
        host.fileOverrides.set('extensions/libra_extension_template.js', fs.readFileSync(path.join(ROOT, TEMPLATE), 'utf8').replace('//@name libra_extension_template', '//@name evil_plugin'));
        assert.match((await L.Installer.install(['libra_extension_template'], { reload: false })).results[0].reason, /불일치/);
        host.fileOverrides.clear();
        // The user declines the host confirmation.
        host.confirmPlugin = () => false;
        assert.strictEqual((await L.Installer.install(['libra_extension_template'], { reload: false })).results[0].reason, 'declined');
        host.confirmPlugin = () => true;
        // Host refuses dbWrite → manual install fallback.
        host.permissions.dbWrite = false;
        const manual = await L.Installer.install(['libra_extension_template'], { reload: false });
        assert.strictEqual(manual.manual, true);
        assert.ok(manual.downloads[0].script.startsWith('//@name libra_extension_template'));
        host.permissions.dbWrite = true;
        // Update detection and offline fallbacks.
        host.db.plugins.find(p => p.name === 'libra_gradia_reader').versionOfPlugin = '1.0.0';
        assert.strictEqual((await L.Installer.listCatalog({ refresh: true })).items.find(i => i.pluginName === 'libra_gradia_reader').updateAvailable, true);
        host.offline = true;
        assert.strictEqual((await L.Installer.getRegistry({ refresh: true })).source, 'cache');
        host.storageMap.delete('libra:core:registry-cache:v1');
        const builtin = await L.Installer.getRegistry({ refresh: true });
        assert.strictEqual(builtin.source, 'builtin');
        assert.deepStrictEqual(plain(builtin.registry.extensions.map(e => [e.id, e.pluginName, e.path, e.status])), registry.extensions.map(e => [e.id, e.pluginName, e.path, e.status]), 'builtin registry must mirror registry.json');
        // Uninstall removes the plugin record and the link.
        host.offline = false;
        const un = await L.Installer.uninstall('libra_gradia_reader');
        assert.strictEqual(un.ok, true);
        assert.ok(!host.db.plugins.some(p => p.name === 'libra_gradia_reader'));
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
        await waitFor(() => root.innerHTML.includes('Gradia Reader'), 3000, 'catalog from GitHub');
        assert.ok(root.innerHTML.includes('이식 중'), 'migrating extensions are shown but locked');
        for (const label of ['Story Author', 'Entity Core', 'World Core']) assert.ok(root.innerHTML.includes(label), `${label} is offered`);
        await gui._act('wiz-pick', { plugin: 'libra_extension_template' });
        await gui._act('wiz-next');
        assert.ok(root.innerHTML.includes('설치하고 시작하기'));
        await gui._act('wiz-finish', { profile: 'wizard' });
        assert.ok(root.innerHTML.includes('준비가 끝났습니다'), root.innerHTML.slice(0, 300));
        const cfg = L._internal.CORE_CONFIG;
        assert.strictEqual(cfg.llm.key, 'sk-wizard');
        assert.strictEqual(cfg.embed.key, 'sk-embed');
        assert.strictEqual(cfg.setup.completed, true);
        assert.ok(host.db.plugins.some(p => p.name === 'libra_gradia_reader') && host.db.plugins.some(p => p.name === 'libra_extension_template'));
        await waitFor(() => host.loadPluginsCalls === 1 && libraOf(host) !== L, 4000, 'reload after install');
        L = libraOf(host);
        await waitFor(() => linkedIds(host).length === 2, 6000, 'both extensions connected after reload');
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
        const expect = { home: '최근 컨텍스트 주입', memory: '기억 설정', extensions: '연결된 확장', ai: '주 모델', embed: '임베딩 모델' };
        for (const [page, marker] of Object.entries(expect)) {
            await gui._act('nav', { page });
            await tick(40);
            assert.ok(root.innerHTML.includes(marker), `${page} page should render ${marker}`);
        }
        await gui._act('nav', { page: 'extensions' });
        await waitFor(() => root.innerHTML.includes('GitHub 카탈로그'), 3000, 'catalog');
        assert.ok(root.innerHTML.includes('Gradia Reader') && root.innerHTML.includes('독립 플러그인'));
        await gui._act('nav', { page: 'memory' });
        await typeInto('memory.recallBudgetChars', 5200, 'number');
        gui.refresh();
        await tick(5);
        assert.ok(root.innerHTML.includes('저장하지 않은 변경 사항'));
        await gui._act('save', { section: 'memory' });
        assert.strictEqual(L._internal.CORE_CONFIG.memory.recallBudgetChars, 5200);
        assert.strictEqual(JSON.parse(net.storageMap.get('LIBRA_Core_Config_v4')).memory.recallBudgetChars, 5200);
        await gui._act('nav', { page: 'extensions' });
        await gui._act('ext-expand', { ext: 'libra.gradia.reader' });
        assert.ok(root.innerHTML.includes('장면 변수 강도'));
        const extEl = { getAttribute: (k) => ({ 'data-ext-bind': 'libra.gradia.reader', 'data-key': 'sceneVariance' }[k] ?? null), value: 'high', type: 'text', parentNode: root };
        await root.dispatch('input', { target: extEl });
        await gui._act('ext-save', { ext: 'libra.gradia.reader' });
        assert.strictEqual(kernelOf(net).getSettings('libra.gradia.reader').sceneVariance, 'high');
        await net.plugins.get(CORE_NAME).doc.dispatchKey('Escape');
        assert.strictEqual(gui.isOpen(), false);
        assert.strictEqual(net.containers.get(CORE_NAME), null);
    });

    await test('17. In-realm fallback: LibraLink.define uses the kernel when it shares the realm', async () => {
        const host = configuredHost();
        await bootCore(host);
        const ctx = host.sandboxOf(CORE_NAME);
        new vm.Script(fs.readFileSync(path.join(ROOT, TEMPLATE), 'utf8')).runInContext(ctx);
        await waitFor(() => kernelOf(host).get('libra.ext.template'), 2000, 'local define');
        assert.strictEqual(kernelOf(host).get('libra.ext.template').transport, 'local');
        const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: 'u' }], 'model');
        assert.ok(out.some(m => String(m.content).includes('[Extension Template Rules]')));
    });

    await test('18. Unload cleans up globals, link bridge and pending work', async () => {
        const host = configuredHost();
        const L = await bootCore(host);
        host.install(GRADIA);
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

        // Prompt contributions cross the IPC boundary: archive → Static Context, live → Live Context.
        const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑으로 가자' }], 'model');
        const staticBlock = String(out.find(m => String(m.content).startsWith('[LIBRA Static Context'))?.content || '');
        const liveBlock = String(out.find(m => String(m.content).startsWith('[LIBRA Live Context'))?.content || '');
        for (const marker of ['[Story Author Plan]', '[Entity Core Archive]', '[World Core Codex]']) assert.ok(staticBlock.includes(marker), `${marker} in Static Context`);
        for (const marker of ['[Director]', '[Story Ledger Hints]', '[Entity Core Live]', '[World Core Live]']) assert.ok(liveBlock.includes(marker), `${marker} in Live Context`);
        assert.ok(staticBlock.includes('Core Mind: 약속한 기한을 지켜 종탑을 연다'), 'entity AI profile is injected');
        assert.ok(staticBlock.includes('Law: 종탑 광장은 야간 출입이 제한된다'), 'world AI codex is injected');
        assert.ok(liveBlock.includes('Pressure Clock: 종탑 문 개방'), 'pressure clock is injected');
        const inj = L._internal.MemoryState.lastInjection;
        for (const c of PORTED_CORES) {
            assert.ok(inj.extensions.some(e => e.ext === c.id && e.tier === 'archive'), `${c.id} archive block injected`);
            assert.ok(inj.extensions.some(e => e.ext === c.id && e.tier === 'live'), `${c.id} live block injected`);
        }
        assert.ok(!plain(inj.skipped || []).some(s => s.reason !== 'duplicate'), `nothing dropped: ${JSON.stringify(inj.skipped)}`);

        // Every tab of each core's own app renders in that plugin's container; badges come from the plugin.
        const appRows = plain(await kernelOf(host).listUiApps({ scopeId: 'chat-main-01' }));
        const TAB_TEXT = {
            'libra.story.author': { ledger: '갈등 추적', studio: '스토리 작가 계획', controls: '자가 진단' },
            'libra.entity.core': { entities: '핵심 심리', relations: '함께 등장', controls: '자가 진단' },
            'libra.world.core': { map: '종탑 광장', rules: '기한 압력', controls: '자가 진단' }
        };
        for (const c of PORTED_CORES) {
            assert.ok(appRows.some(a => a.extensionId === c.id && a.badge), `${c.id} badge`);
            for (const [tab, text] of Object.entries(TAB_TEXT[c.id])) {
                const res = await kernelOf(host).openUiApp(c.id, { scopeId: 'chat-main-01', tab });
                assert.strictEqual(res.ok, true, JSON.stringify(res));
                const overlay = host.plugins.get(c.name).doc.body.children.find(n => n.className === 'libra-ext-app-overlay');
                assert.ok(overlay && overlay.innerHTML.includes(text), `${c.id} tab "${tab}" renders "${text}"`);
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
        host.install(TEMPLATE);
        host.load(probeScript({ caps: ['llm:aux'] }), { quiet: true });
        await waitFor(() => linkedIds(host).length === 2, 5000, 'template + probe linked');
        const probe = host.sandboxOf('libra_story_author_core').__probe;
        let release = null;
        host.llmGate = new Promise((resolve) => { release = resolve; });
        const pending = probe.sdk.llm.call('EXT_SLOW background analysis system', 'EXT_SLOW background analysis input');
        await waitFor(() => host.nativeFetchCalls.some(c => String(c.init?.body || '').includes('EXT_SLOW background analysis input')), 3000, 'extension AI call in flight');
        try {
            // A real chat request while the extension call is pending still gets memory and extension blocks.
            const out = await host.runBeforeRequest([{ role: 'system', content: 'S' }, { role: 'user', content: '종탑으로 가자' }], 'model');
            const staticBlock = String(out.find(m => String(m.content).startsWith('[LIBRA Static Context'))?.content || '');
            assert.ok(staticBlock.includes('[Extension Template Rules]'), 'extension contributions survive a concurrent extension AI call');
            assert.ok(L._internal.MemoryState.lastInjection.extensions.some(e => e.ext === 'libra.ext.template'));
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
        assert.ok(after.some(m => String(m.content).includes('[Extension Template Rules]')));
    });

    const failed = results.filter(r => !r.ok);
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    process.exit(failed.length ? 1 : 0);
})().catch((err) => {
    console.error(err);
    process.exit(1);
});
