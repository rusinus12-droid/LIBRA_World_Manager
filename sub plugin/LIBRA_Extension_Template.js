//@name libra_extension_template
//@display-name LIBRA Extension Template (v2 SDK)
//@author rusinus12-droid
//@api 3.0
//@version 1.0.0

(() => {
  'use strict';

  /**
   * LIBRA Extension v2 SDK Boilerplate Template
   *
   * Fork this file to build custom domain extensions on top of LIBRA's
   * Long-Term Memory Kernel & ExtensionKernel v2 (e.g., Affinity Tracker,
   * Quest/Inventory Ledger, Faction Reputation, Madness/Sanity Meter).
   *
   * Key guarantees provided by LIBRA_ExtensionKernel v2:
   * - Capability isolation (`memory:read`, `prompt:archive/live`, `llm:aux`, `storage:scoped`, `ipc`, `ui:slot`)
   * - Idempotent per-turn processing (`extWatermarks` prevents double-run on catchup)
   * - Automatic per-chat storage isolation & copy inheritance (`copyStrategy: 'auto-clone'`)
   * - 2-Tier prompt routing (`tier: 'archive'` into Static Context, `tier: 'live'` into Live Context)
   * - LIFO unload cleanup & HookDepthGuard recursion protection
   */

  const PLUGIN_ID = 'libra.ext.template';
  const PLUGIN_NAME = 'LIBRA Extension Template';
  const PLUGIN_VERSION = '1.0.0';

  const manifest = Object.freeze({
    id: PLUGIN_ID,
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    apiVersion: '2.0',
    order: { bucket: 'normal', priority: 100 },
    capabilities: [
      'memory:read',
      'memory:query',
      'prompt:archive',
      'prompt:live',
      'llm:aux',
      'storage:scoped',
      'ipc:send',
      'ipc:receive',
      'ui:slot'
    ],
    allowedIpc: [],
    argsSchema: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'Enable Extension' },
      { key: 'maxItems', type: 'number', defaultValue: 5, label: 'Max Prompt Items' }
    ],
    storage: {
      scopeMode: 'per-chat',
      copyStrategy: 'auto-clone',
      maxChats: 24
    }
  });

  const DEFAULT_STATE = () => ({
    turnsObserved: 0,
    lastTurnIdx: 0,
    lastSummary: '',
    episodesSeen: 0,
    tags: []
  });

  const factory = async (sdk) => {
    const normalizeState = (raw = {}) => ({
      turnsObserved: Math.max(0, Number(raw?.turnsObserved || 0)),
      lastTurnIdx: Math.max(0, Number(raw?.lastTurnIdx || 0)),
      lastSummary: String(raw?.lastSummary || '').trim(),
      episodesSeen: Math.max(0, Number(raw?.episodesSeen || 0)),
      tags: Array.isArray(raw?.tags) ? raw.tags.slice(-Math.max(1, Number(sdk.args.get('maxItems') || 5))) : []
    });

    const loadChatState = async (scopeId = null) => {
      const saved = await sdk.storage.getItem('state', scopeId).catch(() => null);
      return normalizeState(saved || DEFAULT_STATE());
    };

    const api = {
      id: PLUGIN_ID,
      version: PLUGIN_VERSION,
      getManifest: () => manifest,
      getState: (scopeId = null) => loadChatState(scopeId),
      async setTag(tag, scopeId = null) {
        const clean = String(tag || '').trim();
        if (!clean) return false;
        const st = await loadChatState(scopeId);
        if (!st.tags.includes(clean)) st.tags.push(clean);
        return sdk.storage.setItem('state', normalizeState(st), scopeId, { immediate: true });
      },
      async openGui(ctx = {}) {
        return sdk.ui.openApp(PLUGIN_ID, ctx);
      },
      async selfCheck() {
        return { ok: true, id: PLUGIN_ID, version: PLUGIN_VERSION };
      }
    };

    sdk.services.provide('extensionTemplate', api);
    if (typeof globalThis !== 'undefined') {
      globalThis.LIBRA_ExtensionTemplateAPI = api;
    }

    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    let cachedRenderHtml = '<div data-template-slot="idle">Template Idle (turns: 0)</div>';
    const refreshSlotCache = async (scopeId = null) => {
      const st = await loadChatState(scopeId);
      cachedRenderHtml = `<div data-template-slot="active">Turns: ${st.turnsObserved} | Last: T${st.lastTurnIdx} | Tags: ${st.tags.join(', ') || 'none'}</div>`;
      return cachedRenderHtml;
    };

    sdk.ui.registerSlot({
      slot: 'quick-control',
      id: 'template-status',
      title: 'Extension Template',
      render: async (ctx = {}) => {
        const scopeId = ctx?.scopeId || ctx?.chat?.id || null;
        return refreshSlotCache(scopeId);
      }
    });

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Extension Template',
      subtitle: 'v2 확장 SDK 레퍼런스 전용 GUI',
      icon: '🧪',
      domain: 'template',
      accent: '#6366f1',
      order: 90,
      getBadge: async (ctx = {}) => {
        const st = await loadChatState(ctx?.scopeId || ctx?.chat?.id || null);
        return `T${st.lastTurnIdx} · 태그 ${st.tags.length}`;
      },
      render: async (ctx = {}) => {
        const scopeId = ctx?.scopeId || ctx?.chat?.id || null;
        const st = await loadChatState(scopeId);
        const overviewHtml = `
          <div class="ext-app-kpis">
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">관측 턴</div><div class="ext-app-kpi-val">${st.turnsObserved}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">마지막 턴</div><div class="ext-app-kpi-val">T${st.lastTurnIdx}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">에피소드</div><div class="ext-app-kpi-val">${st.episodesSeen}</div></div>
          </div>
          <div class="ext-app-card" data-ext-form="tag">
            <h4>🏷 태그 목록 (${st.tags.length})</h4>
            <div class="ext-app-sub" style="margin-bottom:8px">${st.tags.length ? st.tags.map(t => esc(t)).join(', ') : '등록된 태그가 없습니다.'}</div>
            <div style="display:flex;gap:6px">
              <input class="ext-app-input" name="tag" placeholder="새 태그 입력...">
              <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="add-tag">추가</button>
              <button type="button" class="ext-app-btn" data-ext-action="self-check">✅ 진단</button>
            </div>
          </div>
        `;
        return {
          headerBadges: [`턴 ${st.turnsObserved}`, `태그 ${st.tags.length}`],
          tabs: [{ id: 'overview', label: '🧪 템플릿 상태', html: overviewHtml }]
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = ctx?.scopeId || ctx?.chat?.id || null;
        if (action === 'add-tag') {
          const tag = String(payload.tag || '').trim();
          if (!tag) return { ok: false, refresh: false, toast: '⚠️ 태그를 입력하세요.' };
          await api.setTag(tag, scopeId);
          return { ok: true, toast: `🏷 태그 추가됨: ${tag}` };
        }
        if (action === 'self-check') {
          return { ok: true, refresh: false, data: await api.selfCheck(), toast: '✅ Extension Template 정상' };
        }
        return { ok: false, toast: `알 수 없는 동작: ${action}` };
      }
    });

    sdk.onUnload(() => {
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_ExtensionTemplateAPI === api) {
        try { delete globalThis.LIBRA_ExtensionTemplateAPI; } catch (_) {}
      }
    });

    return {
      async contributePrompt(turnContext = {}) {
        if (!sdk.args.get('enabled')) return [];
        const scopeId = turnContext?.scopeId || turnContext?.chat?.id || null;
        const st = await loadChatState(scopeId);
        const sections = [
          {
            id: `${PLUGIN_ID}:archive`,
            tier: 'archive',
            label: 'extensionTemplateArchive',
            priority: 'optional',
            relevance: 0.45,
            text: `[Extension Template Rules]\nTrack per-chat progression monotonically and keep tags consistent across copies.`
          }
        ];
        if (st.turnsObserved > 0 || st.tags.length > 0 || st.lastSummary) {
          sections.push({
            id: `${PLUGIN_ID}:live`,
            tier: 'live',
            label: 'extensionTemplateLive',
            priority: 'optional',
            relevance: 0.65,
            text: `[Extension Template Live | T${st.lastTurnIdx}]\nObserved turns: ${st.turnsObserved}\nTags: ${st.tags.join(', ') || 'none'}${st.lastSummary ? `\nSummary: ${st.lastSummary}` : ''}`
          });
        }
        return sections;
      },

      async onTurnAnalyzed({ scope, turn } = {}) {
        if (!sdk.args.get('enabled')) return;
        const scopeId = scope?.rawScopeId || scope?.scopeId || null;
        const st = await loadChatState(scopeId);
        const snapshot = await sdk.memory.getSnapshot({ scopeId }).catch(() => null);
        st.turnsObserved += 1;
        st.lastTurnIdx = Math.max(st.lastTurnIdx, Number(turn?.turnIdx || 0));
        st.lastSummary = String(turn?.summary || turn?.assistantText || snapshot?.lastSceneHead || '').trim().slice(0, 140);
        await sdk.storage.setItem('state', normalizeState(st), scopeId, { immediate: true });
        await refreshSlotCache(scopeId);
      },

      async onEpisodeConsolidated({ scope } = {}) {
        const scopeId = scope?.rawScopeId || scope?.scopeId || null;
        const st = await loadChatState(scopeId);
        st.episodesSeen += 1;
        await sdk.storage.setItem('state', normalizeState(st), scopeId, { immediate: true });
      },

      async cleanup() {
        if (typeof globalThis !== 'undefined' && globalThis.LIBRA_ExtensionTemplateAPI === api) {
          try { delete globalThis.LIBRA_ExtensionTemplateAPI; } catch (_) {}
        }
      }
    };
  };

  // Supports both pre-Main and post-Main script evaluation order
  const register = () => {
    const kernel = typeof globalThis !== 'undefined'
      ? (globalThis.LIBRA_ExtensionKernel || globalThis.LIBRA?.Extensions || null)
      : null;
    if (kernel?.define) {
      void kernel.define(manifest, factory);
      return;
    }
    if (typeof globalThis !== 'undefined') {
      globalThis.LIBRA_ExtensionQueue = Array.isArray(globalThis.LIBRA_ExtensionQueue)
        ? globalThis.LIBRA_ExtensionQueue
        : [];
      globalThis.LIBRA_ExtensionQueue = globalThis.LIBRA_ExtensionQueue.filter(
        (item) => String(item?.manifest?.id || item?.[0]?.id || '') !== PLUGIN_ID
      );
      globalThis.LIBRA_ExtensionQueue.push({ manifest, factory });
    }
  };

  register();
})();
