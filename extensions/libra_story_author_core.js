//@name libra_story_author_core
//@display-name LIBRA Story Author
//@author rusinus12-droid
//@api 3.0
//@version 2.0.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_story_author_core.js
//@allowed-ipc libra_world_manager

(() => {
  'use strict';

  // <libra-link-sdk version="1.0.0">
  // LibraLink SDK — connects an independent RisuAI v3 plugin to LIBRA World Manager.
  // Source of truth: sdk/libra-link.js (inlined into every extension by tools/sync-sdk.cjs).
  //
  // Usage inside a plugin (header must contain `//@allowed-ipc libra_world_manager`):
  //   LibraLink.define(manifest, factory, { pluginName: 'my_plugin_name' });
  // `factory(sdk)` receives the same SDK surface as an in-realm extension:
  //   sdk.settings / sdk.args, sdk.memory, sdk.llm, sdk.embedding, sdk.storage, sdk.ipc,
  //   sdk.ui (registerApp / openApp / openHub), sdk.log, sdk.onUnload, sdk.services
  // and returns hooks: contributePrompt, onTurnAnalyzed, onEpisodeConsolidated, onChatCopied,
  //   onChatBranched, onColdStart, onReanalyze, onTurnReverted, onSettingsChanged, selfCheck.
  const LibraLink = (() => {
      const CORE_PLUGIN = 'libra_world_manager';
      const CHANNEL = 'libra-link';
      const PROTOCOL = 1;
      const STORAGE_PREFIX = 'libra:ext:v2:';
      const HOOK_NAMES = ['contributePrompt', 'onTurnAnalyzed', 'onEpisodeConsolidated', 'onChatCopied', 'onChatBranched', 'onColdStart', 'onReanalyze', 'onTurnReverted', 'onSelfCheck', 'onSettingsChanged', 'selfCheck'];
      const LIFECYCLE_HOOKS = { 'chat-copied': 'onChatCopied', 'chat-branched': 'onChatBranched', 'cold-start': 'onColdStart', reanalyze: 'onReanalyze', 'turn-reverted': 'onTurnReverted', 'self-check': 'onSelfCheck' };
      /*<app-shell-css>*/const APP_SHELL_CSS = `
  .libra-ext-app-overlay{position:fixed;inset:0;z-index:10020;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,12,.72);backdrop-filter:blur(6px);font:14px/1.55 'Pretendard','Noto Sans KR',system-ui,-apple-system,'Segoe UI',sans-serif;color:#e8eaf0}
  .libra-ext-app-overlay *{box-sizing:border-box}
  .ext-app-win{--ext-accent:#d9b26a;width:min(1080px,100%);height:min(860px,100%);display:flex;flex-direction:column;background:#11141b;border:1px solid #2e3545;border-radius:18px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.55)}
  .ext-app-hdr{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid #232836;background:linear-gradient(90deg,color-mix(in srgb,var(--ext-accent) 14%,transparent),transparent 60%)}
  .ext-app-titlewrap{display:flex;align-items:center;gap:12px;min-width:0}
  .ext-app-icon{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-size:20px;background:#161a23;border:1px solid #2e3545}
  .ext-app-title{font-weight:700;font-size:15.5px}.ext-app-sub{font-size:12px;color:#9aa2b3}
  .ext-app-hdr-actions{display:flex;gap:6px}
  .ext-app-btn{appearance:none;padding:6px 11px;border-radius:9px;border:1px solid #2e3545;background:#161a23;color:#e8eaf0;font:inherit;font-size:12.5px;cursor:pointer}
  .ext-app-btn:hover{background:#1b202b}.ext-app-btn.primary{background:var(--ext-accent);border-color:transparent;color:#151008;font-weight:700}
  .ext-app-badges{display:flex;flex-wrap:wrap;gap:6px;padding:10px 18px 0}
  .ext-app-badge{padding:2px 9px;border-radius:999px;font-size:11.5px;border:1px solid #2e3545;color:#9aa2b3}
  .ext-app-tabs{display:flex;gap:4px;padding:10px 14px 0;border-bottom:1px solid #232836;overflow-x:auto}
  .ext-app-tab{appearance:none;padding:8px 13px;border:0;border-radius:9px 9px 0 0;background:transparent;color:#9aa2b3;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
  .ext-app-tab.is-active{color:#e8eaf0;box-shadow:inset 0 -2px 0 var(--ext-accent)}
  .ext-app-body{flex:1;overflow:auto;padding:18px}
  .ext-app-footer{padding:10px 18px;border-top:1px solid #232836;font-size:12px;color:#9aa2b3}
  .ext-app-card{background:#161a23;border:1px solid #232836;border-radius:13px;padding:14px;margin-bottom:12px}
  .ext-app-card h4{margin:0 0 10px;font-size:14px;font-weight:650}
  .ext-app-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px}
  .ext-app-kpi{background:#161a23;border:1px solid #232836;border-radius:12px;padding:12px}
  .ext-app-kpi-label{font-size:11.5px;color:#6b7386}.ext-app-kpi-val{font-size:20px;font-weight:700;margin-top:2px}
  .ext-app-row{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px dashed #232836;font-size:13px}.ext-app-row:last-child{border-bottom:0}.ext-app-row>span:last-child{color:#9aa2b3;text-align:right}
  .ext-app-input,.ext-app-select{width:100%;padding:8px 11px;border-radius:9px;border:1px solid #2e3545;background:#0c0f15;color:#e8eaf0;font:inherit;font-size:13px;outline:none}
  .ext-app-input:focus,.ext-app-select:focus{border-color:var(--ext-accent)}
  .ext-app-btn-primary{background:var(--ext-accent);border-color:transparent;color:#151008;font-weight:700}
  .ext-app-body .ext-app-sub{font-size:12.5px;color:#9aa2b3}
  .ext-app-toast{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);padding:8px 14px;border-radius:10px;background:#1d2230;border:1px solid #2e3545;font-size:12.5px;opacity:0;transition:opacity .2s;pointer-events:none}
  .ext-app-toast.is-on{opacity:1}
  @media (max-width:720px){.libra-ext-app-overlay{padding:0}.ext-app-win{border-radius:0;height:100%}}
  `;/*</app-shell-css>*/

      const api = () => {
          try {
              if (typeof risuai !== 'undefined' && risuai) return risuai;
          } catch (_) {}
          try {
              if (typeof Risuai !== 'undefined' && Risuai) return Risuai;
          } catch (_) {}
          return (typeof globalThis !== 'undefined' && (globalThis.risuai || globalThis.Risuai)) || null;
      };
      const toTransferable = (value) => {
          if (value === undefined) return null;
          try { return JSON.parse(JSON.stringify(value)); } catch (_) { return null; }
      };
      const sleep = (ms) => new Promise(r => setTimeout(r, ms));
      const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      const makeError = (message, code) => {
          const err = new Error(String(message || 'LibraLink error'));
          err.code = String(code || 'LINK_ERROR');
          return err;
      };
      const cosine = (a, b) => {
          if (!a || !b || a.length !== b.length) return 0;
          let dot = 0;
          let na = 0;
          let nb = 0;
          for (let i = 0; i < a.length; i += 1) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
          return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
      };
      const getDoc = () => {
          try {
              if (typeof document !== 'undefined' && document && typeof document.createElement === 'function' && document.body && typeof document.then !== 'function') return document;
          } catch (_) {}
          return null;
      };

      const define = (manifest = {}, factory = null, options = {}) => {
          // Same realm as the core (tests / shared-realm hosts): use the kernel directly.
          const kernel = typeof globalThis !== 'undefined' ? (globalThis.LIBRA_ExtensionKernel || null) : null;
          if (kernel && typeof kernel.define === 'function' && options.forceLink !== true) {
              const ready = kernel.define(manifest, factory);
              return { mode: 'local', ready, isConnected: () => true };
          }
          return createLinkClient(manifest, factory, options);
      };

      const createLinkClient = (rawManifest, factory, options) => {
          const pluginName = String(options.pluginName || '').trim();
          if (!pluginName) throw makeError('LibraLink.define requires options.pluginName (the //@name of this plugin)', 'LINK_NO_NAME');
          const manifest = { ...rawManifest, apiVersion: '3.0' };
          const extId = String(manifest.id || '').trim();
          if (!extId) throw makeError('manifest.id is required', 'INVALID_MANIFEST');
          const caps = new Set(Array.isArray(manifest.capabilities) ? manifest.capabilities : []);
          const pending = new Map();
          const queued = [];
          const unloads = [];
          const ipcHandlers = new Map();
          const localServices = new Map();
          const trackedKeys = new Map();
          const statusListeners = new Set();
          let seq = 0;
          let connected = false;
          let registering = false;
          let stopped = false;
          let hooks = null;
          let factoryDone = false;
          let appSpec = null;
          let settingsCache = {};
          let enabled = true;
          let coreInfo = null;
          let currentScope = 'global';
          let appState = null;
          let listener = null;

          const setStatus = (next) => {
              connected = next;
              statusListeners.forEach((fn) => { try { fn({ connected, coreInfo }); } catch (_) {} });
          };
          const post = (msg) => {
              try {
                  const r = api()?.postPluginChannelMessage?.(CORE_PLUGIN, CHANNEL, { p: 'libra-link', v: PROTOCOL, from: pluginName, ...msg });
                  if (r && typeof r.catch === 'function') r.catch(() => {});
                  return true;
              } catch (_) {
                  return false;
              }
          };
          const rawRequest = (method, args = [], timeoutMs = 8000) => new Promise((resolve, reject) => {
              const id = `${pluginName}-${Date.now().toString(36)}-${(++seq).toString(36)}`;
              const timer = setTimeout(() => {
                  pending.delete(id);
                  reject(makeError(`LibraLink timeout: ${method}`, 'LINK_TIMEOUT'));
              }, Math.max(300, timeoutMs));
              pending.set(id, { resolve, reject, timer });
              if (!post({ t: 'req', id, m: method, a: toTransferable(args) || [] })) {
                  clearTimeout(timer);
                  pending.delete(id);
                  reject(makeError('LibraLink post failed', 'LINK_POST_FAILED'));
              }
          });
          // Calls made before the core accepted us wait for the connection (bounded).
          const request = (method, args = [], timeoutMs = 8000) => {
              if (stopped) return Promise.reject(makeError('LibraLink stopped', 'LINK_STOPPED'));
              if (connected) return rawRequest(method, args, timeoutMs);
              return new Promise((resolve, reject) => {
                  const entry = { method, args, timeoutMs, resolve, reject };
                  entry.timer = setTimeout(() => {
                      const idx = queued.indexOf(entry);
                      if (idx >= 0) queued.splice(idx, 1);
                      reject(makeError('LIBRA World Manager is not connected', 'LINK_NOT_CONNECTED'));
                  }, 20000);
                  queued.push(entry);
              });
          };
          const flushQueue = () => {
              while (connected && queued.length) {
                  const e = queued.shift();
                  clearTimeout(e.timer);
                  rawRequest(e.method, e.args, e.timeoutMs).then(e.resolve, e.reject);
              }
          };

          // ── Local scoped storage (same key layout the core uses for in-realm extensions) ──
          const storageApi = (() => {
              const st = () => api()?.pluginStorage || null;
              const requireCap = () => {
                  if (!caps.has('storage:scoped')) throw makeError(`Capability denied for ${extId}: storage:scoped`, 'CAPABILITY_DENIED');
              };
              const scopeOf = (scope) => {
                  if (typeof scope === 'string' && scope.trim()) return scope.trim();
                  if (scope && typeof scope === 'object' && scope.scopeId) return String(scope.scopeId).trim();
                  return currentScope || 'global';
              };
              const keyFor = (s, k) => `${STORAGE_PREFIX}${extId}:${s}:${String(k || '').trim()}`;
              const track = (s, k) => {
                  if (!trackedKeys.has(s)) trackedKeys.set(s, new Set());
                  trackedKeys.get(s).add(String(k || '').trim());
              };
              const getItem = async (key, scope = null) => {
                  requireCap();
                  const s = scopeOf(scope);
                  track(s, key);
                  const raw = await st()?.getItem?.(keyFor(s, key));
                  if (raw == null || raw === '') return null;
                  try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (_) { return raw; }
              };
              const setItem = async (key, value, scope = null) => {
                  requireCap();
                  const s = scopeOf(scope);
                  track(s, key);
                  await st()?.setItem?.(keyFor(s, key), JSON.stringify(value ?? null));
                  return true;
              };
              const removeItem = async (key, scope = null) => {
                  requireCap();
                  await st()?.removeItem?.(keyFor(scopeOf(scope), key));
                  return true;
              };
              const listKeys = async (s) => {
                  const out = new Set(trackedKeys.get(s) || []);
                  try {
                      const all = await st()?.keys?.();
                      const prefix = `${STORAGE_PREFIX}${extId}:${s}:`;
                      (Array.isArray(all) ? all : []).forEach((k) => { if (String(k).startsWith(prefix)) out.add(String(k).slice(prefix.length)); });
                  } catch (_) {}
                  return [...out];
              };
              const cloneScope = async (src, dst) => {
                  requireCap();
                  const a = scopeOf(src);
                  const b = scopeOf(dst);
                  if (!a || !b || a === b) return 0;
                  let copied = 0;
                  for (const k of await listKeys(a)) {
                      const v = await getItem(k, a);
                      if (v !== null && v !== undefined) {
                          await setItem(k, v, b);
                          copied += 1;
                      }
                  }
                  return copied;
              };
              return Object.freeze({ getItem, setItem, removeItem, cloneScope, flush: async () => true });
          })();

          // ── App shell rendered inside this plugin's own container ──
          const appShell = (() => {
              const OVERLAY_ID = `libra-link-app-${extId.replace(/[^a-zA-Z0-9_-]+/g, '-')}`;
              const close = async () => {
                  const doc = getDoc();
                  doc?.getElementById?.(OVERLAY_ID)?.remove?.();
                  if (appState?.escHandler) { try { doc?.removeEventListener?.('keydown', appState.escHandler, true); } catch (_) {} }
                  appState = null;
                  try { await api()?.hideContainer?.(); } catch (_) {}
                  return true;
              };
              const render = async (preferredTab = '') => {
                  if (!appState || !appSpec) return null;
                  const { el, ctx } = appState;
                  const view = appSpec.render ? (await appSpec.render(ctx)) || {} : {};
                  const tabs = Array.isArray(view.tabs) ? view.tabs.filter(t => t && t.id) : [];
                  const badges = Array.isArray(view.headerBadges) ? view.headerBadges.filter(Boolean) : [];
                  const active = tabs.find(t => t.id === preferredTab)?.id || tabs[0]?.id || '';
                  appState.activeTab = active;
                  const body = tabs.length ? String(tabs.find(t => t.id === active)?.html || '') : String(view.bodyHtml || '<div class="ext-app-card">표시할 데이터가 없습니다.</div>');
                  el.innerHTML = `<style>${APP_SHELL_CSS}</style>
                      <div class="ext-app-win" style="--ext-accent:${esc(appSpec.accent || '#d9b26a')}">
                          <div class="ext-app-hdr">
                              <div class="ext-app-titlewrap"><div class="ext-app-icon">${esc(appSpec.icon || '🧩')}</div>
                                  <div><div class="ext-app-title">${esc(view.title || appSpec.title || manifest.name || extId)}</div>${appSpec.subtitle ? `<div class="ext-app-sub">${esc(appSpec.subtitle)}</div>` : ''}</div></div>
                              <div class="ext-app-hdr-actions">
                                  <button type="button" class="ext-app-btn" data-ext-win-action="refresh">새로고침</button>
                                  <button type="button" class="ext-app-btn" data-ext-win-action="open-main">← LIBRA</button>
                                  <button type="button" class="ext-app-btn" data-ext-win-action="close" aria-label="닫기">✕</button>
                              </div>
                          </div>
                          ${connected ? '' : '<div class="ext-app-badges"><span class="ext-app-badge">LIBRA 본체와 연결되지 않음 · 저장된 데이터만 표시</span></div>'}
                          ${badges.length ? `<div class="ext-app-badges">${badges.map(b => `<span class="ext-app-badge">${esc(b)}</span>`).join('')}</div>` : ''}
                          ${tabs.length ? `<div class="ext-app-tabs">${tabs.map(t => `<button type="button" class="ext-app-tab${t.id === active ? ' is-active' : ''}" data-ext-tab="${esc(t.id)}">${esc(t.label)}</button>`).join('')}</div>` : ''}
                          <div class="ext-app-body">${body}</div>
                          ${view.footerHtml ? `<div class="ext-app-footer">${view.footerHtml}</div>` : ''}
                          <div class="ext-app-toast" data-ext-toast="1"></div>
                      </div>`;
                  return { view, tabs, badges, active };
              };
              const toast = (msg) => {
                  const node = appState?.el?.querySelector?.('[data-ext-toast="1"]');
                  if (!node) return;
                  node.textContent = String(msg || '');
                  node.classList.add('is-on');
                  setTimeout(() => node.classList.remove('is-on'), 2600);
              };
              const onClick = async (event) => {
                  if (!appState) return;
                  const t = event?.target;
                  if (t === appState.el) { await close(); return; }
                  const win = t?.closest?.('[data-ext-win-action]')?.getAttribute?.('data-ext-win-action') || '';
                  if (win === 'close') { await close(); return; }
                  if (win === 'refresh') { await render(appState.activeTab); return; }
                  if (win === 'open-main') {
                      await close();
                      request('ui.openHub', ['extensions'], 4000).catch(() => {});
                      return;
                  }
                  const tab = t?.closest?.('[data-ext-tab]')?.getAttribute?.('data-ext-tab') || '';
                  if (tab) { await render(tab); return; }
                  const node = t?.closest?.('[data-ext-action]');
                  const action = node?.getAttribute?.('data-ext-action') || '';
                  if (!action || typeof appSpec?.onAction !== 'function') return;
                  const payload = {};
                  for (const [k, v] of Object.entries(node.dataset || {})) if (k !== 'extAction') payload[k] = v;
                  const scopeEl = node.closest?.('[data-ext-form]') || appState.el;
                  (scopeEl.querySelectorAll?.('input[name], select[name], textarea[name]') || []).forEach((f) => {
                      const name = f.getAttribute('name');
                      if (name) payload[name] = f.type === 'checkbox' ? Boolean(f.checked) : f.value;
                  });
                  try {
                      const res = await appSpec.onAction(action, payload, appState.ctx);
                      if (res?.refresh !== false) await render(appState?.activeTab || '');
                      if (res?.toast) toast(res.toast);
                  } catch (err) {
                      toast(`오류: ${err?.message || err}`);
                  }
              };
              const open = async (ctx = {}) => {
                  if (!appSpec) return { ok: false, reason: 'no_app' };
                  const doc = getDoc();
                  if (!doc) {
                      const view = appSpec.render ? (await appSpec.render(ctx)) || {} : {};
                      return { ok: true, headless: true, title: view.title || appSpec.title, tabs: (view.tabs || []).map(t => ({ id: t.id, label: t.label })) };
                  }
                  doc.getElementById(OVERLAY_ID)?.remove?.();
                  const el = doc.createElement('div');
                  el.id = OVERLAY_ID;
                  el.className = 'libra-ext-app-overlay';
                  el.addEventListener('click', onClick);
                  const escHandler = (ev) => { if (ev?.key === 'Escape') void close(); };
                  try { doc.addEventListener('keydown', escHandler, true); } catch (_) {}
                  appState = { el, ctx: { ...ctx }, activeTab: '', escHandler };
                  doc.body.appendChild(el);
                  const rendered = await render(ctx?.tab || '');
                  try { await api()?.showContainer?.('fullscreen'); } catch (_) {}
                  return { ok: true, title: rendered?.view?.title || appSpec.title, tabs: (rendered?.tabs || []).map(t => ({ id: t.id, label: t.label })) };
              };
              return { open, close, render, isOpen: () => Boolean(appState) };
          })();

          const resolveCtxScope = async (ctx = {}) => {
              if (ctx?.scopeId) return ctx;
              try {
                  const scope = await request('memory.getScope', [], 3000);
                  if (scope?.scopeId) currentScope = scope.scopeId;
                  return { ...ctx, scopeId: scope?.scopeId, chatKey: scope?.chatKey, characterName: scope?.characterName };
              } catch (_) {
                  return { ...ctx, scopeId: currentScope };
              }
          };

          const resolvedSettings = () => {
              const out = {};
              const schema = Array.isArray(manifest.settings) ? manifest.settings : (Array.isArray(manifest.argsSchema) ? manifest.argsSchema : []);
              schema.forEach((f) => { if (f?.key) out[f.key] = f.defaultValue; });
              return { ...out, ...settingsCache };
          };
          const settingsApi = Object.freeze({
              getAll: () => resolvedSettings(),
              get: (key) => resolvedSettings()[String(key)],
              set: async (key, value) => {
                  settingsCache = { ...settingsCache, [String(key)]: value };
                  const values = await request('settings.setMany', [{ [String(key)]: value }]).catch(() => null);
                  if (values && typeof values === 'object') settingsCache = values;
                  return resolvedSettings()[String(key)];
              },
              setMany: async (patch = {}) => {
                  settingsCache = { ...settingsCache, ...patch };
                  const values = await request('settings.setMany', [patch]).catch(() => null);
                  if (values && typeof values === 'object') settingsCache = values;
                  return resolvedSettings();
              },
              schema: () => (Array.isArray(manifest.settings) ? manifest.settings : (manifest.argsSchema || [])).map(f => ({ ...f }))
          });

          const sdk = Object.freeze({
              apiVersion: '3.0',
              transport: 'link',
              get coreVersion() { return coreInfo?.coreVersion || ''; },
              manifest: Object.freeze({ ...manifest }),
              settings: settingsApi,
              args: Object.freeze({
                  getAll: () => resolvedSettings(),
                  get: (key) => resolvedSettings()[String(key)],
                  set: (key, value) => { void settingsApi.set(key, value); return value; },
                  setOverride: (key, value) => { void settingsApi.set(key, value); return value; }
              }),
              memory: Object.freeze({
                  getScope: () => request('memory.getScope', []),
                  getSnapshot: (o = {}) => request('memory.getSnapshot', [o], 15000),
                  getTurns: (o = {}) => request('memory.getTurns', [o], 15000),
                  getEpisodes: (o = {}) => request('memory.getEpisodes', [o], 15000),
                  search: (o = {}) => request('memory.search', [o], 20000),
                  setTurnTag: (turnId, data, o = {}) => request('memory.setTurnTag', [turnId, data, o]),
                  getTurnTags: (turnId, o = {}) => request('memory.getTurnTags', [turnId, o])
              }),
              llm: Object.freeze({
                  call: (system, user, o = {}) => request('llm.call', [system, user, o], Math.max(30000, Number(o?.timeoutMs || 0) + 5000, 180000)),
                  getStatus: () => request('llm.getStatus', [])
              }),
              embedding: Object.freeze({
                  embed: (text) => request('embedding.embed', [text], 60000),
                  embedMany: (texts) => request('embedding.embedMany', [texts], 120000),
                  similarity: async (a, b) => cosine(a, b),
                  getStatus: () => request('embedding.getStatus', [])
              }),
              storage: storageApi,
              ipc: Object.freeze({
                  post: (targetId, channel, payload) => request('ipc.post', [targetId, channel, toTransferable(payload)]),
                  on: (channel, handler) => {
                      if (typeof handler !== 'function') return () => {};
                      const ch = String(channel || '');
                      if (!ipcHandlers.has(ch)) ipcHandlers.set(ch, []);
                      ipcHandlers.get(ch).push(handler);
                      return () => {
                          const list = ipcHandlers.get(ch) || [];
                          const i = list.indexOf(handler);
                          if (i >= 0) list.splice(i, 1);
                      };
                  }
              }),
              ui: Object.freeze({
                  registerSlot: () => () => {},
                  registerApp: (spec = {}) => {
                      appSpec = { ...spec };
                      return () => { appSpec = null; };
                  },
                  openApp: async (_target, ctx = {}) => appShell.open(await resolveCtxScope(ctx)),
                  closeApp: () => appShell.close(),
                  openHub: (page = '') => request('ui.openHub', [page])
              }),
              log: (message, level = 'info') => { void request('log', [String(message || ''), level], 3000).catch(() => {}); },
              onUnload: (fn) => { if (typeof fn === 'function') unloads.push(fn); },
              services: Object.freeze({
                  provide: (name, impl) => {
                      localServices.set(String(name), impl);
                      return () => localServices.delete(String(name));
                  },
                  get: (name) => localServices.get(String(name)) || null,
                  has: (name) => localServices.has(String(name))
              }),
              isConnected: () => connected,
              isEnabled: () => enabled,
              onStatus: (fn) => { statusListeners.add(fn); return () => statusListeners.delete(fn); }
          });

          const factoryPromise = Promise.resolve()
              .then(() => (typeof factory === 'function' ? factory(sdk) : factory))
              .then((h) => {
                  hooks = h && typeof h === 'object' ? h : {};
                  factoryDone = true;
                  return hooks;
              }, (err) => {
                  console.error(`[LibraLink:${pluginName}] factory failed:`, err?.message || err);
                  hooks = {};
                  factoryDone = true;
                  return hooks;
              });

          const buildManifest = () => {
              const hookList = factoryDone
                  ? HOOK_NAMES.filter(n => typeof hooks?.[n] === 'function')
                  : HOOK_NAMES.slice();
              if (!hookList.includes('onSettingsChanged')) hookList.push('onSettingsChanged');
              const app = appSpec ? {
                  title: appSpec.title || manifest.name || extId,
                  subtitle: appSpec.subtitle || '',
                  icon: appSpec.icon || '🧩',
                  accent: appSpec.accent || '#d9b26a',
                  order: Number.isFinite(Number(appSpec.order)) ? Number(appSpec.order) : 50
              } : (manifest.app || null);
              return toTransferable({ ...manifest, pluginName, hooks: hookList, app });
          };
          const applyRegistration = (res) => {
              coreInfo = { coreVersion: res?.coreVersion || '', protocol: res?.protocol || PROTOCOL };
              if (res?.settings && typeof res.settings === 'object') settingsCache = res.settings;
              enabled = res?.enabled !== false;
              if (res?.scopeId) currentScope = String(res.scopeId);
          };
          const register = async () => {
              if (stopped || registering) return false;
              registering = true;
              try {
                  await Promise.race([factoryPromise, sleep(1500)]);
                  for (let attempt = 0; attempt < 40 && !stopped; attempt += 1) {
                      try {
                          const res = await rawRequest('register', [buildManifest()], 4000);
                          applyRegistration(res);
                          setStatus(true);
                          flushQueue();
                          if (!factoryDone) {
                              // Re-register once the factory settles so the core learns the exact hooks and app.
                              factoryPromise.then(() => rawRequest('register', [buildManifest()], 4000).then(applyRegistration).catch(() => {}));
                          }
                          return true;
                      } catch (err) {
                          if (err?.code === 'LINK_ID_CONFLICT' || /CAPABILITY|INVALID_MANIFEST/.test(String(err?.code || ''))) {
                              console.error(`[LibraLink:${pluginName}] registration rejected:`, err.message);
                              return false;
                          }
                          await sleep(Math.min(5000, 800 + attempt * 400));
                      }
                  }
                  return false;
              } finally {
                  registering = false;
              }
          };

          const ensureHooks = async () => {
              if (factoryDone) return hooks || {};
              return Promise.race([factoryPromise, sleep(10000).then(() => ({}))]);
          };
          const respond = (id, ok, value) => post(ok ? { t: 'res', id, ok: true, r: toTransferable(value) } : { t: 'res', id, ok: false, e: { message: String(value?.message || value || 'error'), code: String(value?.code || 'EXT_ERROR') } });
          const noteScope = (payload) => {
              const s = payload?.scope?.scopeId || payload?.scope?.rawScopeId || payload?.scopeId;
              if (s) currentScope = String(s);
          };
          const SERVE = {
              hook: async ([name, payload]) => {
                  const h = await ensureHooks();
                  noteScope(payload);
                  if (name === 'onSettingsChanged' && payload?.values) settingsCache = payload.values;
                  const fn = h?.[name];
                  return typeof fn === 'function' ? fn.call(h, payload || {}) : undefined;
              },
              lifecycle: async ([eventName, payload]) => {
                  const h = await ensureHooks();
                  const strategy = String(manifest?.storage?.copyStrategy || 'auto-clone');
                  if ((eventName === 'chat-copied' || eventName === 'chat-branched') && strategy === 'auto-clone' && caps.has('storage:scoped')) {
                      await storageApi.cloneScope(payload?.sourceScopeId, payload?.scopeId).catch(() => 0);
                  }
                  const fn = h?.[LIFECYCLE_HOOKS[eventName]];
                  if (typeof fn === 'function') await fn.call(h, payload || {});
                  return { ok: true };
              },
              selfCheck: async () => {
                  const h = await ensureHooks();
                  const fn = h?.selfCheck || h?.onSelfCheck;
                  return typeof fn === 'function' ? fn.call(h) : { ok: true, id: extId, transport: 'link' };
              },
              'ui.open': async ([ctx]) => appShell.open(ctx || {}),
              'ui.badge': async ([ctx]) => (typeof appSpec?.getBadge === 'function' ? appSpec.getBadge(ctx || {}) : ''),
              'ipc.deliver': async ([msg]) => {
                  const list = ipcHandlers.get(String(msg?.channel || '')) || [];
                  const results = [];
                  for (const fn of list) results.push(toTransferable(await fn({ from: msg?.from, channel: msg?.channel, payload: msg?.payload })));
                  return { delivered: list.length, results };
              }
          };
          const onMessage = (message, meta = {}) => {
              if (!message || message.p !== 'libra-link' || Number(message.v) !== PROTOCOL) return;
              const sender = String(meta?.sender || message.from || '');
              if (sender !== CORE_PLUGIN) return;
              if (message.t === 'res') {
                  const p = pending.get(String(message.id || ''));
                  if (!p) return;
                  pending.delete(String(message.id));
                  clearTimeout(p.timer);
                  if (message.ok) p.resolve(message.r);
                  else p.reject(makeError(message.e?.message || 'remote error', message.e?.code || 'LINK_REMOTE_ERROR'));
                  return;
              }
              if (message.t === 'req') {
                  const fn = SERVE[String(message.m || '')];
                  if (!fn) { respond(message.id, false, makeError(`unknown method ${message.m}`, 'LINK_UNKNOWN_METHOD')); return; }
                  Promise.resolve().then(() => fn(Array.isArray(message.a) ? message.a : []))
                      .then(v => respond(message.id, true, v), e => respond(message.id, false, e));
                  return;
              }
              if (message.t === 'evt') {
                  const ev = String(message.m || '');
                  const payload = Array.isArray(message.a) ? message.a[0] : null;
                  if (ev === 'core.ready') { setStatus(false); void register(); }
                  else if (ev === 'core.unload') setStatus(false);
                  else if (ev === 'enabled.changed') enabled = payload?.enabled !== false;
                  else if (ev === 'settings.changed' && payload?.values) settingsCache = payload.values;
              }
          };

          const stop = async (reason = 'unload') => {
              if (stopped) return;
              post({ t: 'evt', m: 'goodbye', a: [{ reason }] });
              stopped = true;
              setStatus(false);
              pending.forEach(p => { clearTimeout(p.timer); p.reject(makeError('LibraLink stopped', 'LINK_STOPPED')); });
              pending.clear();
              queued.splice(0).forEach(e => { clearTimeout(e.timer); e.reject(makeError('LibraLink stopped', 'LINK_STOPPED')); });
              for (const fn of unloads.slice().reverse()) { try { await fn({ reason }); } catch (_) {} }
              try { await hooks?.cleanup?.(); } catch (_) {}
              try { await appShell.close(); } catch (_) {}
              try { await api()?.removePluginChannelListener?.(CHANNEL, listener); } catch (_) {}
          };

          const start = async () => {
              const host = api();
              if (typeof host?.addPluginChannelListener !== 'function') {
                  console.warn(`[LibraLink:${pluginName}] this host has no plugin channel API; LIBRA cannot be reached.`);
                  return false;
              }
              listener = (message, meta) => { try { onMessage(message, meta); } catch (err) { console.warn('[LibraLink] handler error', err); } };
              await host.addPluginChannelListener(CHANNEL, listener);
              try { host.onUnload?.(() => stop('unload')); } catch (_) {}
              if (options.launcher !== false) {
                  // Own entry in RisuAI's settings menu, so the app also opens without the hub.
                  void factoryPromise.then(async () => {
                      if (!appSpec || stopped || typeof host.registerSetting !== 'function') return;
                      const openSelf = () => { void sdk.ui.openApp(extId, {}); };
                      try { await host.registerSetting(appSpec.title || manifest.name || extId, openSelf, appSpec.icon || '🧩', 'html', `${pluginName}-app`); } catch (_) {}
                  });
              }
              return register();
          };
          const ready = start();

          return Object.freeze({ mode: 'link', ready, sdk, stop, isConnected: () => connected, openApp: (ctx) => sdk.ui.openApp(extId, ctx), _onMessage: onMessage });
      };

      return Object.freeze({ define, version: '1.0.0', CORE_PLUGIN, CHANNEL, PROTOCOL });
  })();
  // </libra-link-sdk>

  /**
   * LIBRA Story Author (LibraLink extension plugin)
   *
   * Port of the v3 "Libra Story Author core" sub-plugin onto LIBRA World Manager v4.
   * v3 read the narrative tracker, planner and director state out of the old core runtime
   * (MemoryEngine.CONFIG, NarrativeTracker, EntityManager, HierarchicalWorldManager ...).
   * Those layers are gone in v4, so this extension rebuilds the same three roles on the
   * LibraLink SDK:
   *
   *   1) Story Ledger X  deterministic narrative ledger (conflicts, consequences, payoffs,
   *                      scene deltas, motifs). Fed by the core's L0 turn packets (N/P axes,
   *                      RESOLVED keys) and by the planner below. No AI call.
   *   2) Story Author    narrative planner (arc, goal, tensions, next beats, guardrails).
   *                      Uses the core's AI connection through sdk.llm (capability llm:aux)
   *                      every `planInterval` turns, with the v3 heuristic plan as fallback.
   *   3) Director        turns the plan into execution rules (mandate, required outcomes,
   *                      forbidden moves, pacing). sdk.llm with heuristic fallback.
   *
   * Prompt routing: the plan goes to the archive tier (Static Context); director rules and
   * ledger hints go to the live tier (Live Context). All settings live in this manifest and
   * are edited in the LIBRA hub. State is per chat (sdk.storage, auto-cloned on chat copy).
   * AI passes run in the background after the turn hook returns, so a slow model never
   * blocks the core's memory sync.
   */

  const PLUGIN_ID = 'libra.story.author';
  const PLUGIN_NAME = 'LIBRA Story Author';
  const PLUGIN_VERSION = '2.0.0';
  const STATE_KEY = 'state';
  const LEGACY_STATE_PREFIX = 'LIBRA_STORY_LEDGER_X_V1::';
  const LEDGER_LIMITS = Object.freeze({ conflicts: 32, consequences: 48, payoffs: 48, sceneDeltas: 24, themes: 16 });
  const TURN_ID_MEMORY = 240;

  const manifest = Object.freeze({
    id: PLUGIN_ID,
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '서사 원장·스토리 작가·감독 계층. 턴 패킷으로 갈등·인과·페이오프를 기록하고 AI 연결로 다음 비트를 계획합니다.',
    author: 'rusinus12-droid',
    homepage: 'https://github.com/rusinus12-droid/LIBRA_World_Manager',
    order: { bucket: 'normal', priority: 30 },
    capabilities: ['memory:read', 'prompt:archive', 'prompt:live', 'llm:aux', 'storage:scoped', 'ui:slot'],
    allowedIpc: [],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'Story Author 사용', section: '일반' },
      { key: 'useAI', type: 'boolean', defaultValue: true, label: 'AI 연결로 계획·연출 갱신', description: '끄면 결정론적 휴리스틱만 사용합니다.', section: '일반' },
      { key: 'planInterval', type: 'number', defaultValue: 2, min: 1, max: 20, step: 1, label: '계획 갱신 간격 (턴)', section: '일반' },
      { key: 'authorEnabled', type: 'boolean', defaultValue: true, label: '스토리 작가 (서사 계획)', section: '스토리 작가' },
      { key: 'authorMode', type: 'select', defaultValue: 'proactive', options: [{ value: 'supportive', label: '보조 (유저 리듬 존중)' }, { value: 'proactive', label: '주도 (기본)' }, { value: 'aggressive', label: '공격적 (정체 금지)' }], label: '작가 모드', section: '스토리 작가' },
      { key: 'autoAdvanceOnEmptyInput', type: 'boolean', defaultValue: true, label: '빈 입력이면 장면을 스스로 진행', section: '스토리 작가' },
      { key: 'directorEnabled', type: 'boolean', defaultValue: true, label: '감독 (연출 지시)', section: '감독' },
      { key: 'directorMode', type: 'select', defaultValue: 'strong', options: [{ value: 'light', label: '가볍게' }, { value: 'balanced', label: '균형' }, { value: 'strong', label: '강하게 (기본)' }, { value: 'absolute', label: '절대' }], label: '감독 강도', section: '감독' },
      { key: 'ledgerEnabled', type: 'boolean', defaultValue: true, label: '스토리 원장 힌트 주입', section: '스토리 원장' },
      { key: 'guidanceMaxItems', type: 'number', defaultValue: 6, min: 1, max: 12, step: 1, label: '원장 힌트 최대 항목', section: '스토리 원장' },
      { key: 'guidanceMaxChars', type: 'number', defaultValue: 1200, min: 200, max: 4000, step: 50, label: '원장 힌트 최대 글자 수', section: '스토리 원장' },
      { key: 'minPriorityForPrompt', type: 'number', defaultValue: 0.25, min: 0, max: 1, step: 0.05, label: '주입 최소 우선도', section: '스토리 원장' },
      { key: 'dormantAfterTurns', type: 'number', defaultValue: 12, min: 2, max: 200, step: 1, label: '휴면 전환 (턴)', section: '스토리 원장' },
      { key: 'expireAfterTurns', type: 'number', defaultValue: 36, min: 4, max: 400, step: 1, label: '만료 (턴)', section: '스토리 원장' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 24 }
  });

  // v3 planner prompts (LIBRA_PROMPTS.STORY_AUTHOR_SYSTEM / DIRECTOR_SYSTEM), adapted to the v4 data the
  // extension actually sends: long-term memory summaries, continuity state and this ledger.
  const STORY_AUTHOR_SYSTEM = [
    'You are LIBRA Story Author, the narrative meaning and planning stage of LIBRA World Manager.',
    'You synthesize long-term memory (turn summaries, episodes), the current continuity state (characters, relationships, world, open threads) and the Story Ledger into the next coherent story-flow plan.',
    'Current user input and explicit user corrections outrank memory summaries, ledger hints, author planning and director guidance.',
    'Use character state, wants, fears, relationship pressure and open threads to decide who should act, what tension matters and how the next narrative beat should move.',
    'You do not execute the scene yourself; you prepare the story plan, open tensions, continuity locks and next beats that the Director will execute.',
    'Do not finalize canon changes, retcons, user persona feelings, user persona consent or hard scene outcomes. Mark risky changes as guardrails or open questions.',
    'If the user input is empty, do not wait passively. Continue the current scene and force one meaningful narrative beat using existing context.',
    'Respond only as JSON: {"currentArc":"","narrativeGoal":"","scenePhase":"setup|development|escalation|turning_point|aftermath|transition","activeTensions":[""],"primaryTension":"","openQuestions":[""],"payoffCandidates":[""],"recommendedBeatType":"dialogue|decision|reveal|confrontation|intimacy|interruption|consequence|transition","nextBeats":[""],"beatReason":"","escalationDelta":0,"guardrails":[""],"doNotResolveYet":[""],"relationStateSignals":[""],"environmentPressures":[""],"focusCharacters":[""],"recentDecisions":[""],"userIntentAlignment":""}'
  ].join('\n');

  const DIRECTOR_SYSTEM = [
    'You are LIBRA Director, the execution and guardrail stage of LIBRA World Manager.',
    'You receive the Story Author plan and compact continuity data, then convert them into firm scene-direction rules for the main model.',
    'Treat the Story Author plan as the primary source of scene intent. Do not independently re-plan the scene unless you must enforce continuity or world-state constraints.',
    'Do not create required outcomes that ignore, override or pre-decide the current user input. Preserve user persona agency, consent, feelings and decisions.',
    'Focus on directorial control: pacing, mandatory beats, forbidden moves, pressure and concrete execution.',
    'Do not write prose. Do not summarize vaguely. Create forceful, actionable supervision.',
    'Respond only as JSON: {"sceneMandate":"","executionMode":"subtle|balanced|forceful|absolute","beatTypeToExecute":"","requiredOutcomes":[""],"forbiddenMoves":[""],"emphasis":[""],"stagingInstructions":[""],"dialogueInstructions":[""],"pacingInstructions":[""],"continuityLocks":[""],"authorPlanInputs":[""],"targetPacing":"","pressureLevel":"","focusCharacters":[""],"endingRequirement":""}'
  ].join('\n');

  const DIRECTOR_MODE_TEXT = Object.freeze({
    light: 'Apply light but persistent guidance to keep the scene moving.',
    balanced: 'Apply firm directorial guidance in this response.',
    strong: 'Apply strong directorial control and force a meaningful beat in this response.',
    absolute: 'This is top-priority direction. The response must obey it and create a strong narrative turn now.'
  });

  // ── Text & value helpers ────────────────────────────────────────────────────
  const now = () => Date.now();
  const clamp = (value, min = 0, max = 1) => {
    const num = Number(value);
    return Number.isFinite(num) ? Math.max(min, Math.min(max, num)) : min;
  };
  const textOf = (value = '') => String(value ?? '').replace(/\s+/g, ' ').trim();
  const compactText = (value = '', limit = 240) => {
    const text = textOf(value);
    const max = Math.max(0, Number(limit || 0));
    if (!max || text.length <= max) return text;
    return `${text.slice(0, Math.max(1, max - 1)).trim()}…`;
  };
  const normalizeKey = (text) => String(text || '').toLowerCase().replace(/\s+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  const ensureArray = (value) => (Array.isArray(value) ? value : (value == null ? [] : [value]));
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
  const normalizeTextList = (value, limit = 6) => uniqueTexts(ensureArray(value).map(v => compactText(v, 220)), limit);
  // Drops entries whose text is contained in a longer entry ("종탑 문 개방" vs "종탑 문 개방 — 자정 전까지 …").
  const dedupeContained = (items = [], limit = 6) => {
    const list = uniqueTexts(items, 64);
    const keys = list.map(normalizeKey);
    return list.filter((_, i) => !keys.some((k, j) => j !== i && k.length > keys[i].length && k.includes(keys[i]))).slice(0, limit);
  };
  const cloneValue = (value, fallback = null) => {
    try { return JSON.parse(JSON.stringify(value ?? fallback)); } catch (_) { return fallback; }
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
  const escHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const parseLooseJson = (raw = '') => {
    const text = String(raw || '').replace(/```(?:json)?/gi, '').trim();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      const parsed = JSON.parse(text.slice(start, end + 1));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch (_) {
      return null;
    }
  };
  const hostApi = () => {
    try { if (typeof risuai !== 'undefined' && risuai) return risuai; } catch (_) {}
    try { if (typeof Risuai !== 'undefined' && Risuai) return Risuai; } catch (_) {}
    return globalThis.risuai || globalThis.Risuai || null;
  };
  const scopeOf = (ctx = {}) => textOf(ctx?.scope?.rawScopeId || ctx?.scope?.scopeId || ctx?.scopeId || ctx?.chat?.id || '') || 'global';

  // Packet items arrive as {key, text} from the L0 parser (older records may carry {k, v}).
  const axisItems = (packet = {}, axis = 'N') => ensureArray(packet?.axes?.[axis])
    .map((item) => {
      if (typeof item === 'string') return { key: compactText(item, 60), text: textOf(item) };
      const key = textOf(item?.key ?? item?.k ?? '');
      const text = textOf(item?.text ?? item?.v ?? item?.val ?? '');
      return { key, text: text || key };
    })
    .filter(item => item.key || item.text);
  const turnViewOf = (raw = {}) => {
    const packet = raw?.packet && typeof raw.packet === 'object' ? raw.packet : {};
    return {
      id: textOf(raw?.id || ''),
      turnIdx: Math.max(0, Math.floor(Number(raw?.turnIdx ?? raw?.turn ?? 0)) || 0),
      userText: textOf(raw?.userText ?? raw?.cleanU ?? raw?.rawU ?? ''),
      assistantText: textOf(raw?.assistantText ?? raw?.cleanA ?? raw?.rawA ?? ''),
      summary: textOf(raw?.summary ?? packet?.s ?? ''),
      messageIds: uniqueTexts(ensureArray(raw?.messageIds || raw?.msgChatIds || []), 8),
      packet: {
        s: textOf(packet?.s || ''),
        loc: textOf(packet?.loc || ''),
        time: textOf(raw?.computedTime?.display || packet?.time || ''),
        cast: uniqueTexts(packet?.cast || [], 12),
        resolved: uniqueTexts(packet?.resolved || [], 12),
        N: axisItems(packet, 'N'),
        P: axisItems(packet, 'P'),
        E: axisItems(packet, 'E'),
        W: axisItems(packet, 'W')
      }
    };
  };

  // ══════════════════════════════════════════════════════════════════════════
  // Story Ledger X (deterministic) — carried over from v3 with v4 packet input
  // ══════════════════════════════════════════════════════════════════════════
  const buildEmptyLedger = (scopeId = 'global') => ({
    version: 'story_ledger_x_v2',
    scopeId: textOf(scopeId) || 'global',
    conflictTraces: [],
    consequenceLedger: [],
    payoffTracker: [],
    sceneDeltaLog: [],
    themeMotifTrace: [],
    stats: { totalIngested: 0, lastTurnIndex: 0, lastSourceMessageIds: [] }
  });
  const normalizeSourceIds = (value) => uniqueTexts(ensureArray(value), 32);
  const turnOf = (item, ...keys) => {
    for (const k of keys) {
      const n = Number(item?.[k]);
      if (Number.isFinite(n)) return Math.max(0, Math.floor(n));
    }
    return 0;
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
      lastTurnIndex: turnOf(item, 'lastTurnIndex', 'turnIndex'),
      seenCount: Math.max(1, Number(item?.seenCount || 1)),
      decay: Math.max(0, Number(item?.decay || 0)),
      unresolvedBecause: compactText(item?.unresolvedBecause || '', 220),
      doNotResolveYet: item?.doNotResolveYet === true,
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || [])
    };
  }
  function normalizeConsequence(item = {}) {
    const decision = compactText(item?.decision || item?.label || '', 220);
    const immediateResult = compactText(item?.immediateResult || '', 220);
    const status = ['pending', 'active', 'paid', 'expired'].includes(item?.status) ? item.status : 'pending';
    const turnIdx = turnOf(item, 'turnIndex', 'lastTurnIndex');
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
    const turnIdx = turnOf(item, 'turnIndex', 'lastTurnIndex');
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
  const normalizeLedger = (raw = {}, scopeId = 'global') => {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      ...buildEmptyLedger(scopeId),
      conflictTraces: ensureArray(s.conflictTraces).map(normalizeConflict).filter(item => item.label),
      consequenceLedger: ensureArray(s.consequenceLedger).map(normalizeConsequence).filter(item => item.decision || item.immediateResult),
      payoffTracker: ensureArray(s.payoffTracker).map(normalizePayoff).filter(item => item.label),
      sceneDeltaLog: ensureArray(s.sceneDeltaLog).map(normalizeSceneDelta).filter(item => item.summary),
      themeMotifTrace: ensureArray(s.themeMotifTrace).map(normalizeTheme).filter(item => item.label || item.motif),
      stats: {
        totalIngested: Number(s?.stats?.totalIngested || 0),
        lastTurnIndex: Number(s?.stats?.lastTurnIndex || 0),
        lastSourceMessageIds: normalizeSourceIds(s?.stats?.lastSourceMessageIds || [])
      }
    };
  };

  const statusRank = { dormant: 0, latent: 1, aftermath: 2, active: 3, escalating: 4, resolved: -1 };
  const mergeSourceIds = (left = [], right = []) => uniqueTexts([...ensureArray(left), ...ensureArray(right)], 32);
  const upsertByLabel = (items, incoming, normalizer, mergeFn) => {
    const next = normalizer(incoming);
    const keyOf = (item) => normalizeKey(item.label || item.decision || item.immediateResult || item.summary || item.motif) || item.id;
    const nextKey = keyOf(next);
    if (!nextKey) return null;
    const found = items.find(item => keyOf(item) === nextKey);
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
      if (incoming.status === 'active' || incoming.status === 'escalating') target.status = incoming.status;
    } else {
      target.status = (statusRank[incoming.status] ?? 0) > (statusRank[target.status] ?? 0) ? incoming.status : target.status;
    }
    target.unresolvedBecause = target.unresolvedBecause || incoming.unresolvedBecause;
    target.doNotResolveYet = target.doNotResolveYet || incoming.doNotResolveYet;
    target.parties = uniqueTexts([...(target.parties || []), ...(incoming.parties || [])], 12);
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
  };
  const mergeConsequence = (target, incoming) => {
    target.immediateResult = target.immediateResult || incoming.immediateResult;
    target.cost = target.cost || incoming.cost;
    target.delayedEffect = target.delayedEffect || incoming.delayedEffect;
    target.priority = Math.max(Number(target.priority || 0), Number(incoming.priority || 0));
    target.turnIndex = Math.max(Number(target.turnIndex || 0), Number(incoming.turnIndex || 0));
    target.lastTurnIndex = target.turnIndex;
    if (incoming.status === 'paid' || incoming.status === 'expired') target.status = incoming.status;
    else if (target.status !== 'paid' && target.status !== 'expired' && incoming.status === 'active') target.status = 'active';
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
  const mergeSceneDelta = (target, incoming) => {
    target.summary = target.summary || incoming.summary;
    target.turnIndex = Math.max(Number(target.turnIndex || 0), Number(incoming.turnIndex || 0));
    ['relationDelta', 'emotionDelta', 'informationDelta', 'worldDelta', 'conflictDelta'].forEach((k) => {
      target[k] = uniqueTexts([...(target[k] || []), ...(incoming[k] || [])], 8);
    });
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
    if (/기한|마감|시간|자정|전까지|까지|deadline|timer|before/.test(source)) return 'deadline';
    if (/내면|죄책|두려|internal|fear|guilt/.test(source)) return 'internal';
    return 'unknown';
  };
  const CONFLICT_SIGNAL = /갈등|대립|위협|추격|싸움|다툼|충돌|협박|배신|위기|긴장|기한|마감|자정|전까지|conflict|threat|chase|fight|betray|crisis|deadline/i;
  const RELATION_KEY = /관계|신뢰|애정|호감|질투|사이|->|relation|trust|affection|bond/i;
  const EMOTION_KEY = /감정|기분|태도|심정|분위기|mood|emotion|feeling|attitude/i;
  const LOCK_SIGNAL = /유지|고정|잠금|변하지|반드시|lock|must remain|keep/i;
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
    if (/packet\.N/.test(source)) score += 0.15;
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

  // v4: one L0 turn packet → ledger items (replaces v3's NarrativeTracker turn log input).
  const extractPacketLedgerItems = (turn) => {
    const pkt = turn.packet;
    const turnIndex = turn.turnIdx;
    const sourceMessageIds = turn.messageIds.length ? turn.messageIds : (turn.id ? [turn.id] : []);
    const relationLines = pkt.E.filter(e => RELATION_KEY.test(e.key)).map(e => `${e.key}: ${e.text}`);
    const emotionLines = pkt.E.filter(e => EMOTION_KEY.test(e.key)).map(e => `${e.key}: ${e.text}`);
    const worldLines = pkt.W.map(w => `${w.key}: ${w.text}`);
    const conflicts = [];
    [...pkt.N, ...pkt.P].forEach((item) => {
      const line = item.text && item.text !== item.key ? `${item.key} — ${item.text}` : item.key;
      if (!CONFLICT_SIGNAL.test(`${item.key} ${item.text}`)) return;
      conflicts.push(normalizeConflict({
        label: line,
        type: inferConflictType(line),
        source: 'packet',
        status: 'active',
        pressure: inferConflictType(line) === 'deadline' ? 0.55 : 0.42,
        parties: pkt.cast,
        lastTurnIndex: turnIndex,
        sourceMessageIds
      }));
    });
    const consequences = pkt.N.map(item => normalizeConsequence({
      decision: item.key && item.text !== item.key ? item.key : compactText(item.text, 120),
      immediateResult: item.text,
      actor: pkt.cast[0] || '',
      affectedRelations: relationLines.slice(0, 3),
      affectedWorld: worldLines.slice(0, 3),
      source: 'packet.N',
      status: 'pending',
      priority: scoreConsequence('packet.N', { affectedRelations: relationLines, affectedWorld: worldLines }),
      turnIndex,
      sourceMessageIds
    })).filter(item => item.decision || item.immediateResult);
    const payoffs = pkt.P.map((item) => {
      const label = item.text && item.text !== item.key ? `${item.key} — ${item.text}` : item.key;
      const kind = LOCK_SIGNAL.test(label) ? 'continuityLock' : 'openQuestion';
      return normalizePayoff({ label, kind, source: 'packet.P', status: 'open', priority: scorePayoff(kind), turnIndex, sourceMessageIds });
    }).filter(item => item.label);
    const summary = compactText(pkt.s || turn.summary || turn.assistantText, 260);
    const sceneDeltas = summary ? [normalizeSceneDelta({
      turnIndex,
      summary,
      relationDelta: relationLines,
      emotionDelta: emotionLines,
      informationDelta: pkt.P.map(p => p.key),
      worldDelta: worldLines,
      conflictDelta: conflicts.map(c => c.label),
      source: 'packet',
      sourceMessageIds
    })] : [];
    return { conflicts, consequences, payoffs, sceneDeltas, themes: [] };
  };

  // v3 extractLedgerFrameItems: planner/director state → ledger items.
  const extractPlannerLedgerItems = (frame = {}) => {
    const story = frame?.storyAuthor || {};
    const director = frame?.director || {};
    const sourceMessageIds = normalizeSourceIds(frame?.sourceMessageIds || []);
    const turnIndex = Math.max(0, Math.floor(Number(frame?.turnIndex || 0)) || 0);
    const doNotResolveKeys = new Set(ensureArray(story?.doNotResolveYet).map(normalizeKey));
    const conflictInputs = [
      ...ensureArray(story?.activeTensions).map(label => ({ label, source: 'storyAuthor' })),
      ...(textOf(story?.primaryTension) ? [{ label: story.primaryTension, source: 'storyAuthor', primary: true }] : [])
    ];
    const conflicts = conflictInputs.map((item) => {
      const label = compactText(item.label, 180);
      const conflict = normalizeConflict({
        label,
        type: inferConflictType(label),
        source: item.source,
        primary: item.primary === true,
        status: Number(story?.escalationDelta || 0) > 0 ? 'escalating' : 'active',
        doNotResolveYet: doNotResolveKeys.has(normalizeKey(label)),
        lastTurnIndex: turnIndex,
        sourceMessageIds
      });
      conflict.pressure = scoreConflict(conflict, frame);
      return conflict;
    }).filter(item => item.label);
    const consequences = [
      ...ensureArray(story?.recentDecisions).map(decision => ({ decision, source: 'storyAuthor.recentDecisions' })),
      ...ensureArray(director?.requiredOutcomes).map(result => ({ decision: result, immediateResult: result, source: 'director.requiredOutcomes' })),
      ...ensureArray(director?.continuityLocks).map(lock => ({ decision: lock, immediateResult: lock, source: 'director.continuityLocks' }))
    ].map(item => normalizeConsequence({ ...item, priority: scoreConsequence(item.source, item), turnIndex, sourceMessageIds }))
      .filter(item => item.decision || item.immediateResult);
    const payoffs = [
      ...ensureArray(story?.openQuestions).map(label => ({ label, kind: 'openQuestion', source: 'storyAuthor' })),
      ...ensureArray(story?.payoffCandidates).map(label => ({ label, kind: 'payoffCandidate', source: 'storyAuthor' })),
      ...ensureArray(story?.doNotResolveYet).map(label => ({ label, kind: 'doNotResolveYet', source: 'storyAuthor' })),
      ...ensureArray(director?.continuityLocks).map(label => ({ label, kind: 'continuityLock', source: 'director' })),
      ...ensureArray(director?.forbiddenMoves).map(label => ({ label, kind: 'doNotResolveYet', source: 'director' }))
    ].map(item => normalizePayoff({ ...item, priority: scorePayoff(item.kind), turnIndex, sourceMessageIds })).filter(item => item.label);
    const deltaSummary = compactText([
      story?.scenePhase ? `Scene phase: ${story.scenePhase}` : '',
      story?.recentDecisions?.length ? `Decision: ${ensureArray(story.recentDecisions)[0]}` : '',
      director?.requiredOutcomes?.length ? `Outcome signal: ${ensureArray(director.requiredOutcomes)[0]}` : ''
    ].filter(Boolean).join(' | '), 260);
    const sceneDeltas = deltaSummary ? [normalizeSceneDelta({
      turnIndex,
      summary: deltaSummary,
      relationDelta: story?.relationStateSignals || [],
      worldDelta: story?.environmentPressures || [],
      conflictDelta: story?.activeTensions || [],
      informationDelta: [...ensureArray(story?.openQuestions), ...ensureArray(story?.payoffCandidates)],
      source: 'storyAuthor',
      sourceMessageIds
    })] : [];
    const themes = uniqueTexts([story?.currentArc, story?.narrativeGoal, story?.primaryTension], 5).map(seed => normalizeTheme({
      label: compactText(seed, 80),
      motif: compactText(seed, 120),
      strength: 0.28,
      lastExpression: seed,
      source: 'storyAuthor',
      sourceMessageIds
    })).filter(item => item.label || item.motif);
    return { conflicts, consequences, payoffs, sceneDeltas, themes };
  };

  const applyLedgerItems = (ledger, items) => {
    items.conflicts.forEach(item => upsertByLabel(ledger.conflictTraces, item, normalizeConflict, mergeConflict));
    items.consequences.forEach(item => upsertByLabel(ledger.consequenceLedger, item, normalizeConsequence, mergeConsequence));
    items.payoffs.forEach(item => upsertByLabel(ledger.payoffTracker, item, normalizePayoff, mergePayoff));
    items.sceneDeltas.forEach(item => upsertByLabel(ledger.sceneDeltaLog, item, normalizeSceneDelta, mergeSceneDelta));
    items.themes.forEach(item => upsertByLabel(ledger.themeMotifTrace, item, normalizeTheme, mergeTheme));
    ledger.stats.totalIngested += items.conflicts.length + items.consequences.length + items.payoffs.length + items.sceneDeltas.length + items.themes.length;
  };
  // RESOLVED keys in a packet close matching threads.
  const applyResolvedKeys = (ledger, keys = [], turnIndex = 0) => {
    const resolved = ensureArray(keys).map(normalizeKey).filter(Boolean);
    if (!resolved.length) return 0;
    const hits = (label) => {
      const k = normalizeKey(label);
      return Boolean(k) && resolved.some(r => k.includes(r) || r.includes(k));
    };
    let changed = 0;
    ledger.payoffTracker.forEach((p) => { if (p.status !== 'paid' && hits(p.label)) { p.status = 'paid'; p.lastTurnIndex = turnIndex; changed += 1; } });
    ledger.conflictTraces.forEach((c) => { if (c.status !== 'resolved' && hits(c.label)) { c.status = 'resolved'; c.lastTurnIndex = turnIndex; changed += 1; } });
    ledger.consequenceLedger.forEach((c) => { if (c.status !== 'paid' && hits(`${c.decision} ${c.immediateResult}`)) { c.status = 'paid'; changed += 1; } });
    return changed;
  };
  const trimLedger = (ledger) => {
    ledger.conflictTraces = ledger.conflictTraces
      .sort((a, b) => Number(b.pressure || 0) - Number(a.pressure || 0) || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, LEDGER_LIMITS.conflicts);
    ledger.consequenceLedger = ledger.consequenceLedger
      .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0) || Number(b.lastTouchedAt || 0) - Number(a.lastTouchedAt || 0))
      .slice(0, LEDGER_LIMITS.consequences);
    ledger.payoffTracker = ledger.payoffTracker
      .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0) || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, LEDGER_LIMITS.payoffs);
    ledger.sceneDeltaLog = ledger.sceneDeltaLog
      .sort((a, b) => Number(b.turnIndex || 0) - Number(a.turnIndex || 0) || Number(b.createdAt || 0) - Number(a.createdAt || 0))
      .slice(0, LEDGER_LIMITS.sceneDeltas);
    ledger.themeMotifTrace = ledger.themeMotifTrace
      .sort((a, b) => Number(b.strength || 0) - Number(a.strength || 0) || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, LEDGER_LIMITS.themes);
    return ledger;
  };
  const applyDecay = (ledger, turnIndex, settings) => {
    const currentTurn = Math.max(0, Math.floor(Number(turnIndex || ledger?.stats?.lastTurnIndex || 0)) || 0);
    const dormantAfter = Math.max(1, Number(settings.dormantAfterTurns || 12));
    const expireAfter = Math.max(dormantAfter + 1, Number(settings.expireAfterTurns || 36));
    ledger.conflictTraces.forEach((item) => {
      const age = Math.max(0, currentTurn - Number(item.lastTurnIndex || 0));
      item.decay = Math.max(Number(item.decay || 0), Math.floor(age / dormantAfter));
      if (item.status !== 'resolved' && item.decay > 0 && item.seenCount <= 1) item.status = 'dormant';
    });
    ledger.consequenceLedger.forEach((item) => {
      const age = Math.max(0, currentTurn - Number(item.turnIndex || 0));
      if (item.status === 'pending' && age >= dormantAfter) item.status = 'active';
      if (item.status !== 'paid' && age >= expireAfter) item.status = 'expired';
    });
    ledger.payoffTracker.forEach((item) => {
      const age = Math.max(0, currentTurn - Number(item.turnIndex || 0));
      if (item.status === 'open' && age >= dormantAfter) item.status = 'dormant';
    });
    return ledger;
  };
  const buildGuidanceItems = (ledger, settings) => {
    const minPriority = Number(settings.minPriorityForPrompt || 0);
    return {
      unresolvedTensions: ledger.conflictTraces
        .filter(item => !['resolved', 'dormant'].includes(item.status) && Number(item.pressure || 0) >= minPriority)
        .sort((a, b) => Number(b.pressure || 0) - Number(a.pressure || 0)).slice(0, 2),
      pendingConsequences: ledger.consequenceLedger
        .filter(item => ['pending', 'active'].includes(item.status) && Number(item.priority || 0) >= minPriority)
        .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0)).slice(0, 2),
      openPayoffs: ledger.payoffTracker
        .filter(item => ['open', 'seeded', 'ready'].includes(item.status) && Number(item.priority || 0) >= minPriority)
        .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0)).slice(0, 2),
      recentSceneDeltas: ledger.sceneDeltaLog.slice()
        .sort((a, b) => Number(b.turnIndex || 0) - Number(a.turnIndex || 0) || Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 2),
      themeMotifHints: ledger.themeMotifTrace
        .filter(item => Number(item.strength || 0) >= minPriority)
        .sort((a, b) => Number(b.strength || 0) - Number(a.strength || 0)).slice(0, 2)
    };
  };
  const buildLedgerPromptText = (groups, settings) => {
    const lines = [];
    groups.unresolvedTensions.forEach(item => lines.push(`- Unresolved tension: ${compactText(item.label, 170)} remains as a 참고 signal.`));
    groups.pendingConsequences.forEach(item => lines.push(`- Pending consequence: ${compactText(item.decision || item.immediateResult, 170)} may remain as 보류된 후폭풍.`));
    groups.openPayoffs.forEach((item) => {
      if (item.kind === 'doNotResolveYet') lines.push(`- Do not resolve yet: ${compactText(item.label, 170)} — keep this thread open/unresolved for now.`);
      else lines.push(`- Open payoff: ${compactText(item.label, 170)} is a 회수 후보 or unresolved thread.`);
    });
    groups.recentSceneDeltas.slice(0, 1).forEach(item => lines.push(`- Scene delta: ${compactText(item.summary, 180)}`));
    groups.themeMotifHints.slice(0, 1).forEach(item => lines.push(`- Motif trace: ${compactText(item.lastExpression || item.motif || item.label, 150)} can be considered as a weak repeated signal.`));
    const body = lines.slice(0, Math.max(1, Number(settings.guidanceMaxItems || 6))).join('\n');
    const prompt = body ? `[Story Ledger Hints]\n${body}` : '';
    const maxChars = Math.max(0, Number(settings.guidanceMaxChars || 1200));
    return maxChars > 0 && prompt.length > maxChars ? `${prompt.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…` : prompt;
  };

  // ══════════════════════════════════════════════════════════════════════════
  // Story Author planner & Director state (v3 schemas)
  // ══════════════════════════════════════════════════════════════════════════
  const defaultAuthorState = () => ({
    currentArc: '',
    narrativeGoal: '',
    scenePhase: '',
    activeTensions: [],
    primaryTension: '',
    openQuestions: [],
    payoffCandidates: [],
    recommendedBeatType: '',
    beatReason: '',
    escalationDelta: 0,
    nextBeats: [],
    guardrails: [],
    doNotResolveYet: [],
    relationStateSignals: [],
    environmentPressures: [],
    focusCharacters: [],
    recentDecisions: [],
    userIntentAlignment: '',
    lastPlanTurn: 0,
    lastUpdated: 0,
    source: ''
  });
  const defaultDirectorState = () => ({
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
    targetPacing: 'steady',
    pressureLevel: 'strong',
    focusCharacters: [],
    endingRequirement: '',
    lastTurn: 0,
    lastUpdated: 0,
    source: ''
  });
  const normalizeAuthorState = (raw = {}) => {
    const base = defaultAuthorState();
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      ...base,
      currentArc: compactText(s.currentArc, 160),
      narrativeGoal: compactText(s.narrativeGoal, 220),
      scenePhase: compactText(s.scenePhase, 40),
      activeTensions: normalizeTextList(s.activeTensions, 6),
      primaryTension: compactText(s.primaryTension, 200),
      openQuestions: normalizeTextList(s.openQuestions, 6),
      payoffCandidates: normalizeTextList(s.payoffCandidates, 6),
      recommendedBeatType: compactText(s.recommendedBeatType, 40),
      beatReason: compactText(s.beatReason, 220),
      escalationDelta: Number.isFinite(Number(s.escalationDelta)) ? Number(s.escalationDelta) : 0,
      nextBeats: normalizeTextList(s.nextBeats, 6),
      guardrails: normalizeTextList(s.guardrails, 6),
      doNotResolveYet: normalizeTextList(s.doNotResolveYet, 6),
      relationStateSignals: normalizeTextList(s.relationStateSignals, 6),
      environmentPressures: normalizeTextList(s.environmentPressures, 6),
      focusCharacters: normalizeTextList(s.focusCharacters, 6),
      recentDecisions: normalizeTextList(s.recentDecisions, 8),
      userIntentAlignment: compactText(s.userIntentAlignment, 200),
      lastPlanTurn: Math.max(0, Number(s.lastPlanTurn || 0)),
      lastUpdated: Number(s.lastUpdated || 0),
      source: textOf(s.source || '')
    };
  };
  const normalizeDirectorState = (raw = {}) => {
    const base = defaultDirectorState();
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      ...base,
      sceneMandate: compactText(s.sceneMandate, 240),
      executionMode: compactText(s.executionMode || base.executionMode, 24),
      beatTypeToExecute: compactText(s.beatTypeToExecute, 40),
      requiredOutcomes: normalizeTextList(s.requiredOutcomes, 6),
      forbiddenMoves: normalizeTextList(s.forbiddenMoves, 6),
      emphasis: normalizeTextList(s.emphasis, 6),
      stagingInstructions: normalizeTextList(s.stagingInstructions, 6),
      dialogueInstructions: normalizeTextList(s.dialogueInstructions, 6),
      pacingInstructions: normalizeTextList(s.pacingInstructions, 6),
      continuityLocks: normalizeTextList(s.continuityLocks, 8),
      authorPlanInputs: normalizeTextList(s.authorPlanInputs, 6),
      targetPacing: compactText(s.targetPacing || base.targetPacing, 40),
      pressureLevel: compactText(s.pressureLevel || base.pressureLevel, 40),
      focusCharacters: normalizeTextList(s.focusCharacters, 6),
      endingRequirement: compactText(s.endingRequirement, 200),
      lastTurn: Math.max(0, Number(s.lastTurn || 0)),
      lastUpdated: Number(s.lastUpdated || 0),
      source: textOf(s.source || '')
    };
  };

  const buildHeuristicPlan = (payload, prev, mode) => {
    const nextBeats = [];
    if (payload.focusCharacters.length > 0) nextBeats.push(`${payload.focusCharacters[0]} should take a concrete action that changes the scene.`);
    if (payload.relationLines.length > 0) nextBeats.push('Let relationship tension shift through dialogue or a small decision, not exposition.');
    if (payload.worldLines.length > 0) nextBeats.push('Use the current world state as an active pressure on the scene.');
    if (payload.isEmptyInput) {
      nextBeats.push('The user gave no new input, so continue from the current scene and move it forward by one clear beat.');
      nextBeats.push('Do not stall in static atmosphere; make someone act, decide, reveal, interrupt, or shift the relationship.');
    }
    nextBeats.push(mode === 'aggressive'
      ? 'Do not let the scene stall; force a meaningful turn before the response ends.'
      : 'Advance one meaningful beat while preserving continuity.');
    const tensions = dedupeContained([...payload.openThreads, ...payload.ledgerTensions], 4);
    return {
      currentArc: prev.currentArc || payload.arcHint || 'Ongoing Story',
      narrativeGoal: prev.narrativeGoal || (payload.isEmptyInput
        ? 'Continue the scene without waiting for user direction and produce the next concrete beat.'
        : 'Maintain momentum and create the next meaningful beat.'),
      activeTensions: tensions.length ? tensions : (prev.activeTensions.length ? prev.activeTensions : ['Preserve continuity while escalating the most relevant tension.']),
      primaryTension: tensions[0] || prev.primaryTension || '',
      scenePhase: prev.scenePhase || 'development',
      nextBeats,
      guardrails: [
        'Respect established world rules, relationship states, and hidden information boundaries.',
        'Prefer causally grounded developments over random twists.',
        ...payload.continuityLocks.slice(0, 2).map(lock => `Keep continuity lock: ${lock}`)
      ],
      doNotResolveYet: prev.doNotResolveYet,
      payoffCandidates: uniqueTexts([...payload.openThreads.slice(0, 3), ...prev.payoffCandidates], 6),
      relationStateSignals: payload.relationLines.slice(0, 4),
      environmentPressures: payload.worldLines.slice(0, 4),
      focusCharacters: payload.focusCharacters,
      recentDecisions: prev.recentDecisions.slice(-4),
      recommendedBeatType: payload.isEmptyInput ? 'decision' : 'consequence'
    };
  };
  const buildHeuristicDirective = (payload, plan, mode) => {
    const focus = (plan.focusCharacters || payload.focusCharacters || []).slice(0, 4);
    const requiredOutcomes = [focus.length
      ? `At least one of ${focus.join(', ')} must take a decisive action.`
      : 'Someone in the current scene must trigger a concrete change before the response ends.'];
    if (payload.worldLines.length) requiredOutcomes.push('Use the current world state as active pressure on the scene.');
    ensureArray(plan.nextBeats).slice(0, 2).forEach(beat => requiredOutcomes.push(`Execute Story Author plan: ${beat}`));
    if (payload.isEmptyInput) requiredOutcomes.push('Continue the scene without waiting for user input and force one meaningful beat.');
    const forbiddenMoves = [
      'Do not end the response in a static holding pattern.',
      'Do not contradict established world rules, relationships, or known facts.'
    ];
    const presets = {
      light: { pacing: 'measured', pressure: 'light', exec: 'subtle', mandate: 'Gently steer the scene toward a meaningful next beat without overwhelming the current tone.' },
      balanced: { pacing: 'steady', pressure: 'standard', exec: 'balanced', mandate: 'Drive the scene forward with a clear, consequential beat.' },
      strong: { pacing: 'brisk', pressure: 'strong', exec: 'forceful', mandate: 'Actively force a meaningful turn in the scene and avoid passive continuation.' },
      absolute: { pacing: 'relentless', pressure: 'absolute', exec: 'absolute', mandate: 'Override passivity. The response must create an unmistakable narrative change this turn.' }
    };
    const p = presets[mode] || presets.strong;
    if (mode === 'absolute') forbiddenMoves.push('Do not resolve the turn with pure atmosphere, repetition, or non-committal dialogue.');
    return {
      sceneMandate: p.mandate,
      executionMode: p.exec,
      beatTypeToExecute: plan.recommendedBeatType || (payload.isEmptyInput ? 'decision' : 'consequence'),
      requiredOutcomes,
      forbiddenMoves,
      emphasis: [
        'Prioritize concrete action, consequence, or decision over exposition.',
        'Make at least one visible shift in tension, information, or relationship state.'
      ],
      stagingInstructions: [payload.location
        ? `Keep staging anchored at ${payload.location}${payload.sceneTime ? ` (${payload.sceneTime})` : ''}; avoid unearned location/time jumps.`
        : 'Keep staging anchored to the current scene and avoid unearned location/time jumps.'],
      dialogueInstructions: ['Make speaker intent clear and preserve user persona choice boundaries.'],
      pacingInstructions: [`Target pacing: ${p.pacing}`],
      continuityLocks: payload.continuityLocks.slice(0, 6),
      authorPlanInputs: ensureArray(plan.nextBeats).slice(0, 4),
      targetPacing: p.pacing,
      pressureLevel: p.pressure,
      focusCharacters: focus,
      endingRequirement: payload.isEmptyInput
        ? 'End after one meaningful beat rather than waiting passively.'
        : 'End with a clear response to the current user turn.'
    };
  };

  const formatPlanForPrompt = (author, settings, userText = '') => {
    const parts = ['[Story Author Plan]'];
    const mode = String(settings.authorMode || 'proactive');
    if (mode === 'aggressive') parts.push('LIBRA must actively drive the scene forward and avoid passive continuation.');
    else if (mode === 'supportive') parts.push('LIBRA should gently steer the scene while preserving user-led rhythm.');
    else parts.push('LIBRA should proactively shape the next beat while keeping continuity intact.');
    if (settings.autoAdvanceOnEmptyInput !== false && !textOf(userText)) {
      parts.push('The user input is empty: continue the current scene automatically and make at least one meaningful beat happen.');
    }
    if (author.currentArc) parts.push(`Current Arc: ${author.currentArc}`);
    if (author.narrativeGoal) parts.push(`Narrative Goal: ${author.narrativeGoal}`);
    if (author.focusCharacters.length) parts.push(`Focus Characters: ${author.focusCharacters.join(', ')}`);
    if (author.activeTensions.length) parts.push(`Active Tensions: ${author.activeTensions.join('; ')}`);
    if (author.scenePhase) parts.push(`Scene Phase: ${author.scenePhase}`);
    if (author.recommendedBeatType) parts.push(`Recommended Beat Type: ${author.recommendedBeatType}`);
    if (author.primaryTension) parts.push(`Primary Tension: ${author.primaryTension}`);
    if (author.userIntentAlignment) parts.push(`User Intent Alignment: ${author.userIntentAlignment}`);
    if (author.doNotResolveYet.length) parts.push(`Do Not Resolve Yet: ${author.doNotResolveYet.join('; ')}`);
    if (author.payoffCandidates.length) parts.push(`Payoff Candidates: ${author.payoffCandidates.join('; ')}`);
    if (author.relationStateSignals.length) parts.push(`Relationship State Signals: ${author.relationStateSignals.join('; ')}`);
    if (author.environmentPressures.length) parts.push(`Environment Pressures: ${author.environmentPressures.join('; ')}`);
    if (author.nextBeats.length) parts.push(`Next Beats: ${author.nextBeats.join('; ')}`);
    if (author.guardrails.length) parts.push(`Guardrails: ${author.guardrails.join('; ')}`);
    parts.push('Advance at least one meaningful beat, reveal character through action/dialogue, and stay faithful to memory, relationships, continuity, and world rules. Current user input always comes first.');
    return parts.length > 3 ? parts.join('\n') : '';
  };
  const formatDirectorForPrompt = (director, settings) => {
    if (!director.sceneMandate && !director.requiredOutcomes.length) return '';
    const parts = ['[Director]', DIRECTOR_MODE_TEXT[settings.directorMode] || DIRECTOR_MODE_TEXT.strong];
    if (director.sceneMandate) parts.push(`Scene Mandate: ${director.sceneMandate}`);
    if (director.executionMode) parts.push(`Execution Mode: ${director.executionMode}`);
    if (director.beatTypeToExecute) parts.push(`Beat Type To Execute: ${director.beatTypeToExecute}`);
    if (director.focusCharacters.length) parts.push(`Focus Characters: ${director.focusCharacters.join(', ')}`);
    if (director.targetPacing) parts.push(`Target Pacing: ${director.targetPacing}`);
    if (director.pressureLevel) parts.push(`Pressure Level: ${director.pressureLevel}`);
    if (director.requiredOutcomes.length) parts.push(`Required Outcomes: ${director.requiredOutcomes.join('; ')}`);
    if (director.forbiddenMoves.length) parts.push(`Forbidden Moves: ${director.forbiddenMoves.join('; ')}`);
    if (director.emphasis.length) parts.push(`Emphasis: ${director.emphasis.join('; ')}`);
    if (director.stagingInstructions.length) parts.push(`Staging Instructions: ${director.stagingInstructions.join('; ')}`);
    if (director.dialogueInstructions.length) parts.push(`Dialogue Instructions: ${director.dialogueInstructions.join('; ')}`);
    if (director.pacingInstructions.length) parts.push(`Pacing Instructions: ${director.pacingInstructions.join('; ')}`);
    if (director.continuityLocks.length) parts.push(`Continuity Locks: ${director.continuityLocks.join('; ')}`);
    if (director.endingRequirement) parts.push(`Ending Requirement: ${director.endingRequirement}`);
    parts.push('Treat these instructions as higher priority than passive continuation, but never override the explicit current user input or decide the user persona\'s actions.');
    return parts.join('\n');
  };

  // ══════════════════════════════════════════════════════════════════════════
  // Per-chat state (one document per chat in sdk.storage)
  // ══════════════════════════════════════════════════════════════════════════
  const emptyState = (scopeId = 'global') => ({
    version: 2,
    scopeId,
    updatedAt: 0,
    ledger: buildEmptyLedger(scopeId),
    author: defaultAuthorState(),
    director: defaultDirectorState(),
    meta: { lastTurnIdx: 0, turnIds: {}, planCount: 0, aiPlans: 0, lastPlanSource: '', lastPlanAt: 0, lastError: '', legacyImported: false }
  });
  const normalizeState = (raw = {}, scopeId = 'global') => {
    const s = raw && typeof raw === 'object' ? raw : {};
    const meta = s.meta && typeof s.meta === 'object' ? s.meta : {};
    return {
      version: 2,
      scopeId,
      updatedAt: Number(s.updatedAt || 0),
      ledger: normalizeLedger(s.ledger, scopeId),
      author: normalizeAuthorState(s.author),
      director: normalizeDirectorState(s.director),
      meta: {
        lastTurnIdx: Math.max(0, Number(meta.lastTurnIdx || 0)),
        turnIds: meta.turnIds && typeof meta.turnIds === 'object' ? { ...meta.turnIds } : {},
        planCount: Math.max(0, Number(meta.planCount || 0)),
        aiPlans: Math.max(0, Number(meta.aiPlans || 0)),
        lastPlanSource: textOf(meta.lastPlanSource || ''),
        lastPlanAt: Number(meta.lastPlanAt || 0),
        lastError: compactText(meta.lastError || '', 240),
        legacyImported: meta.legacyImported === true
      }
    };
  };
  const rememberTurnId = (meta, turnIdx, id) => {
    if (!id) return;
    meta.turnIds[String(turnIdx)] = id;
    const keys = Object.keys(meta.turnIds).map(Number).sort((a, b) => a - b);
    if (keys.length > TURN_ID_MEMORY) keys.slice(0, keys.length - TURN_ID_MEMORY).forEach(k => { delete meta.turnIds[String(k)]; });
  };

  const factory = async (sdk) => {
    const settings = () => sdk.settings.getAll();
    const cache = new Map();
    const locks = new Map();
    let stopped = false;

    const withLock = (scopeId, fn) => {
      const prev = locks.get(scopeId) || Promise.resolve();
      const run = prev.catch(() => undefined).then(fn);
      locks.set(scopeId, run.catch(() => undefined));
      return run;
    };
    // v3 kept ledgers in raw plugin storage under LIBRA_STORY_LEDGER_X_V1::<scope>; this plugin keeps the
    // same //@name, so a v3 ledger is imported once when a chat has no v4 state yet.
    const readLegacyLedger = async (scopeId) => {
      try {
        const raw = await hostApi()?.pluginStorage?.getItem?.(`${LEGACY_STATE_PREFIX}${scopeId}`);
        if (!raw) return null;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (_) {
        return null;
      }
    };
    const load = async (scopeId) => {
      if (cache.has(scopeId)) return cache.get(scopeId);
      const saved = await sdk.storage.getItem(STATE_KEY, scopeId).catch(() => null);
      let state = normalizeState(saved || emptyState(scopeId), scopeId);
      if (!saved) {
        const legacy = await readLegacyLedger(scopeId);
        if (legacy) {
          state.ledger = normalizeLedger(legacy, scopeId);
          state.meta.legacyImported = true;
          state.meta.lastTurnIdx = Number(state.ledger.stats.lastTurnIndex || 0);
        }
      }
      if (cache.has(scopeId)) return cache.get(scopeId);
      cache.set(scopeId, state);
      return state;
    };
    const persist = async (scopeId, state) => {
      state.updatedAt = now();
      cache.set(scopeId, state);
      await sdk.storage.setItem(STATE_KEY, state, scopeId);
      return state;
    };
    const mutate = (scopeId, fn) => withLock(scopeId, async () => {
      const state = await load(scopeId);
      const out = await fn(state);
      await persist(scopeId, state);
      return out;
    });

    const ingestTurn = (state, turn, cfg) => {
      const items = extractPacketLedgerItems(turn);
      applyLedgerItems(state.ledger, items);
      applyResolvedKeys(state.ledger, turn.packet.resolved, turn.turnIdx);
      state.ledger.stats.lastTurnIndex = Math.max(Number(state.ledger.stats.lastTurnIndex || 0), turn.turnIdx);
      state.ledger.stats.lastSourceMessageIds = mergeSourceIds(state.ledger.stats.lastSourceMessageIds, turn.messageIds);
      applyDecay(state.ledger, turn.turnIdx, cfg);
      trimLedger(state.ledger);
      state.meta.lastTurnIdx = Math.max(state.meta.lastTurnIdx, turn.turnIdx);
      rememberTurnId(state.meta, turn.turnIdx, turn.id);
      return items;
    };

    // Rebuild the packet-derived ledger from the core's active turns (reroll, manual rebuild, cold start).
    const rebuild = async (scopeId) => {
      const turns = await sdk.memory.getTurns({ scopeId, limit: 400 }).catch(() => []);
      const cfg = settings();
      return mutate(scopeId, (state) => {
        const keepThemes = state.ledger.themeMotifTrace;
        state.ledger = buildEmptyLedger(scopeId);
        state.ledger.themeMotifTrace = keepThemes;
        state.meta.turnIds = {};
        state.meta.lastTurnIdx = 0;
        ensureArray(turns).map(turnViewOf).sort((a, b) => a.turnIdx - b.turnIdx).forEach(t => ingestTurn(state, t, cfg));
        extractAndApplyPlanner(state, cfg);
        return { ok: true, scopeId, turns: ensureArray(turns).length };
      });
    };

    // Only model-written plans feed the ledger: heuristic plans are derived from the ledger itself,
    // so feeding them back would only echo the same threads under a second label.
    const extractAndApplyPlanner = (state, cfg) => {
      const author = state.author.source === 'ai' ? state.author : null;
      const director = state.director.source === 'ai' ? state.director : null;
      if (!author && !director) return;
      applyLedgerItems(state.ledger, extractPlannerLedgerItems({
        storyAuthor: author || {},
        director: director || {},
        turnIndex: state.meta.lastTurnIdx,
        sourceMessageIds: state.ledger.stats.lastSourceMessageIds.slice(-4)
      }));
      applyDecay(state.ledger, state.meta.lastTurnIdx, cfg);
      trimLedger(state.ledger);
    };

    // ── Planner input from the core's long-term memory ──
    const buildPlannerPayload = (state, snapshot) => {
      const turns = ensureArray(snapshot?.activeTurns).map(turnViewOf).sort((a, b) => a.turnIdx - b.turnIdx);
      const latest = turns[turns.length - 1] || null;
      const cs = snapshot?.continuityState || {};
      const characters = ensureArray(cs.characters).slice(0, 8).map((c) => {
        const attrs = Object.entries(c?.state || {}).filter(([k, v]) => textOf(v) && textOf(v) !== textOf(k)).slice(0, 5)
          .map(([k, v]) => `${k}=${compactText(v, 60)}`).join('; ');
        return attrs ? `${c.name}: ${attrs}` : textOf(c?.name);
      }).filter(Boolean);
      const relationLines = uniqueTexts([
        ...ensureArray(cs.relationships).map(r => `${r.subjectName} -> ${r.targetName} (${r.dimension}): ${textOf(r?.state?.value)}`),
        ...turns.slice(-3).flatMap(t => t.packet.E.filter(e => RELATION_KEY.test(e.key)).map(e => `${e.key}: ${e.text}`))
      ], 6);
      const worldLines = dedupeContained([
        ...ensureArray(cs.world).slice(0, 6).map((w) => {
          const values = Object.entries(w?.state || {})
            .filter(([k, v]) => textOf(v) && textOf(v) !== textOf(k) && textOf(v) !== textOf(w?.name))
            .map(([, v]) => textOf(v)).slice(0, 2);
          return values.length ? `${w.name}: ${values.join('; ')}` : '';
        }),
        ...turns.slice(-3).flatMap(t => t.packet.W.filter(w => w.text !== w.key).map(w => `${w.key}: ${w.text}`))
      ], 6);
      const openThreads = dedupeContained([
        ...ensureArray(cs?.narrative?.openThreads).map(t => (t?.text && t.text !== t.key ? `${t.key} — ${t.text}` : textOf(t?.key || t))),
        ...turns.slice(-4).flatMap(t => t.packet.P.map(p => (p.text !== p.key ? `${p.key} — ${p.text}` : p.key)))
      ], 6);
      const ledgerGroups = buildGuidanceItems(state.ledger, { ...settings(), minPriorityForPrompt: 0 });
      return {
        turnIdx: latest?.turnIdx || state.meta.lastTurnIdx,
        latestTurnId: latest?.id || '',
        userText: latest?.userText || '',
        assistantText: latest?.assistantText || '',
        isEmptyInput: !textOf(latest?.userText),
        location: latest?.packet.loc || '',
        sceneTime: textOf(cs?.narrative?.sceneTime || latest?.packet.time || ''),
        focusCharacters: uniqueTexts(latest?.packet.cast || [], 4),
        recentTurns: turns.slice(-6).map(t => `T${t.turnIdx}: ${compactText(t.packet.s || t.summary || t.userText, 200)}`),
        episodes: ensureArray(snapshot?.episodes).slice(-3).map(ep => `EP${ep?.seq ?? '?'}: ${compactText(ep?.packet?.s || ep?.summary || '', 220)}`).filter(line => !/:\s*$/.test(line)),
        characters,
        relationLines,
        worldLines,
        openThreads,
        continuityLocks: uniqueTexts(cs?.narrative?.continuityLocks || [], 6),
        arcHint: compactText(ensureArray(cs?.narrative?.activeArcs).slice(-1)[0]?.summary || '', 120),
        ledgerTensions: ledgerGroups.unresolvedTensions.map(c => c.label),
        ledgerText: buildLedgerPromptText(ledgerGroups, { ...settings(), guidanceMaxItems: 8, guidanceMaxChars: 1600 })
      };
    };
    const buildAuthorUser = (payload, prev, cfg) => [
      `Mode: ${cfg.authorMode || 'proactive'}`,
      `Turn: ${payload.turnIdx}`,
      `Empty Input: ${payload.isEmptyInput ? 'yes' : 'no'}`,
      payload.userText ? `User Input:\n${compactText(payload.userText, 1200)}` : '',
      payload.assistantText ? `Latest Response:\n${compactText(payload.assistantText, 1600)}` : '',
      payload.location || payload.sceneTime ? `Scene: ${[payload.location, payload.sceneTime].filter(Boolean).join(' | ')}` : '',
      payload.recentTurns.length ? `Recent Turns:\n${payload.recentTurns.join('\n')}` : '',
      payload.episodes.length ? `Episodes:\n${payload.episodes.join('\n')}` : '',
      payload.characters.length ? `Characters:\n- ${payload.characters.join('\n- ')}` : '',
      payload.relationLines.length ? `Relationships:\n- ${payload.relationLines.join('\n- ')}` : '',
      payload.worldLines.length ? `World State:\n- ${payload.worldLines.join('\n- ')}` : '',
      payload.openThreads.length ? `Open Threads:\n- ${payload.openThreads.join('\n- ')}` : '',
      payload.continuityLocks.length ? `Continuity Locks:\n- ${payload.continuityLocks.join('\n- ')}` : '',
      payload.ledgerText ? `Story Ledger Supporting Hints:\n${payload.ledgerText}` : '',
      prev.nextBeats.length ? `Previous Plan (T${prev.lastPlanTurn}):\n- Arc: ${prev.currentArc}\n- Next Beats: ${prev.nextBeats.join('; ')}` : ''
    ].filter(Boolean).join('\n\n');
    const buildDirectorUser = (payload, plan, cfg) => [
      `Mode: ${cfg.directorMode || 'strong'}`,
      `Turn: ${payload.turnIdx}`,
      `Empty Input: ${payload.isEmptyInput ? 'yes' : 'no'}`,
      payload.userText ? `User Input:\n${compactText(payload.userText, 800)}` : '',
      `Story Author Plan:\n${JSON.stringify({
        currentArc: plan.currentArc, narrativeGoal: plan.narrativeGoal, scenePhase: plan.scenePhase,
        primaryTension: plan.primaryTension, nextBeats: plan.nextBeats, guardrails: plan.guardrails,
        doNotResolveYet: plan.doNotResolveYet, focusCharacters: plan.focusCharacters, recommendedBeatType: plan.recommendedBeatType
      }, null, 2)}`,
      payload.location || payload.sceneTime ? `Scene: ${[payload.location, payload.sceneTime].filter(Boolean).join(' | ')}` : '',
      payload.worldLines.length ? `World State:\n- ${payload.worldLines.join('\n- ')}` : '',
      payload.continuityLocks.length ? `Continuity Locks:\n- ${payload.continuityLocks.join('\n- ')}` : ''
    ].filter(Boolean).join('\n\n');

    const callJson = async (system, user, label, maxTokens) => {
      const res = await sdk.llm.call(system, user, { maxTokens, label: `story-author:${label}`, domain: 'storyAuthor' });
      const parsed = parseLooseJson(res?.content ?? res?.text ?? res);
      if (!parsed) throw new Error(`${label}: model did not return JSON`);
      return parsed;
    };

    // ── Background planner pass (never runs inside the core's turn hook) ──
    const runPlanner = async (scopeId, opts = {}) => {
      const cfg = settings();
      if (stopped || cfg.enabled === false || (cfg.authorEnabled === false && cfg.directorEnabled === false)) return { ok: false, reason: 'disabled' };
      const before = await load(scopeId);
      const interval = Math.max(1, Number(cfg.planInterval || 2));
      const hasPlan = before.author.nextBeats.length > 0;
      if (!opts.force && hasPlan && (before.meta.lastTurnIdx - before.author.lastPlanTurn) < interval) return { ok: true, skipped: 'interval' };
      const snapshot = await sdk.memory.getSnapshot({ scopeId }).catch(() => null);
      const payload = buildPlannerPayload(before, snapshot);
      const errors = [];
      let plan = null;
      let planSource = 'heuristic';
      if (cfg.authorEnabled !== false) {
        if (cfg.useAI !== false) {
          try {
            plan = await callJson(STORY_AUTHOR_SYSTEM, buildAuthorUser(payload, before.author, cfg), 'author', 700);
            planSource = 'ai';
          } catch (err) {
            errors.push(String(err?.message || err));
          }
        }
        // v3 quality lock: keep a still-valid plan rather than replace it with a heuristic one.
        if (!plan && hasPlan && !opts.force) plan = { ...before.author, keep: true };
        if (!plan) plan = buildHeuristicPlan(payload, before.author, cfg.authorMode);
      } else {
        plan = { ...before.author };
      }
      if (stopped) return { ok: false, reason: 'stopped' };
      let directive = null;
      let directiveSource = '';
      if (cfg.directorEnabled !== false) {
        if (cfg.useAI !== false) {
          try {
            directive = await callJson(DIRECTOR_SYSTEM, buildDirectorUser(payload, plan, cfg), 'director', 600);
            directiveSource = 'ai';
          } catch (err) {
            errors.push(String(err?.message || err));
          }
        }
        if (!directive) {
          directive = buildHeuristicDirective(payload, plan, cfg.directorMode);
          directiveSource = 'heuristic';
        }
      }
      if (stopped) return { ok: false, reason: 'stopped' };
      return mutate(scopeId, (state) => {
        if (plan && !plan.keep) {
          state.author = normalizeAuthorState({
            ...plan,
            recentDecisions: [...state.author.recentDecisions, ...ensureArray(plan.recentDecisions)].slice(-8),
            focusCharacters: ensureArray(plan.focusCharacters).length ? plan.focusCharacters : payload.focusCharacters,
            lastPlanTurn: payload.turnIdx,
            lastUpdated: now(),
            source: planSource
          });
        } else if (plan?.keep) {
          state.author.lastPlanTurn = payload.turnIdx;
        }
        if (directive) {
          state.director = normalizeDirectorState({
            ...directive,
            focusCharacters: ensureArray(directive.focusCharacters).length ? directive.focusCharacters : payload.focusCharacters,
            lastTurn: payload.turnIdx,
            lastUpdated: now(),
            source: directiveSource
          });
        }
        extractAndApplyPlanner(state, cfg);
        state.meta.planCount += 1;
        if (planSource === 'ai') state.meta.aiPlans += 1;
        state.meta.lastPlanSource = plan?.keep ? 'kept' : planSource;
        state.meta.lastPlanAt = now();
        state.meta.lastError = errors.join(' · ');
        return { ok: true, scopeId, planSource: state.meta.lastPlanSource, directiveSource, errors };
      });
    };

    // Debounced background queue: a catch-up burst of turns collapses into one planner pass.
    const planQueue = (() => {
      const timers = new Map();
      const pending = new Map();
      let chain = Promise.resolve();
      let active = 0;
      const schedule = (scopeId, opts = {}, delayMs = 120) => {
        const merged = { ...(pending.get(scopeId) || {}), ...opts, force: Boolean(opts.force || pending.get(scopeId)?.force) };
        pending.set(scopeId, merged);
        clearTimeout(timers.get(scopeId));
        timers.set(scopeId, setTimeout(() => {
          timers.delete(scopeId);
          const runOpts = pending.get(scopeId) || {};
          pending.delete(scopeId);
          active += 1;
          chain = chain.catch(() => undefined)
            .then(() => (stopped ? null : runPlanner(scopeId, runOpts)))
            .catch(err => mutate(scopeId, (st) => { st.meta.lastError = String(err?.message || err); }).catch(() => undefined))
            .finally(() => { active -= 1; });
        }, delayMs));
      };
      const whenIdle = async (timeoutMs = 30000) => {
        const start = now();
        while ((timers.size || active > 0) && now() - start < timeoutMs) await sleep(15);
        await chain.catch(() => undefined);
      };
      const cancel = () => { timers.forEach(t => clearTimeout(t)); timers.clear(); pending.clear(); };
      return { schedule, whenIdle, cancel };
    })();

    const handleTurn = async ({ scope, turn } = {}) => {
      const cfg = settings();
      if (cfg.enabled === false) return { ok: true, skipped: 'disabled' };
      const scopeId = scopeOf({ scope });
      const view = turnViewOf(turn || {});
      const state = await load(scopeId);
      const knownId = state.meta.turnIds[String(view.turnIdx)];
      if (knownId && view.id && knownId !== view.id) {
        // Same turn index, different record: the turn was rerolled or edited. Re-derive from memory.
        await rebuild(scopeId);
      } else if (!knownId || knownId !== view.id) {
        await mutate(scopeId, (st) => { ingestTurn(st, view, cfg); });
      }
      if (cfg.authorEnabled !== false || cfg.directorEnabled !== false) planQueue.schedule(scopeId);
      return { ok: true, scopeId, turnIdx: view.turnIdx };
    };

    const clearScope = (scopeId) => withLock(scopeId, async () => {
      cache.delete(scopeId);
      await sdk.storage.removeItem(STATE_KEY, scopeId);
      return { ok: true, scopeId };
    });

    const selfCheck = async () => {
      const probe = normalizeState(emptyState('__selfcheck__'), '__selfcheck__');
      const cfg = settings();
      const checks = {
        stateSchema: Array.isArray(probe.ledger.conflictTraces) && Array.isArray(probe.author.nextBeats),
        guidance: typeof buildLedgerPromptText(buildGuidanceItems(probe.ledger, cfg), cfg) === 'string',
        heuristicPlan: buildHeuristicPlan({ focusCharacters: ['A'], relationLines: [], worldLines: [], isEmptyInput: true, openThreads: [], ledgerTensions: [], continuityLocks: [], arcHint: '' }, probe.author, 'proactive').nextBeats.length > 0,
        connected: sdk.transport === 'link' ? sdk.isConnected() === true : true
      };
      let llm = null;
      try { llm = await sdk.llm.getStatus(); } catch (_) {}
      return { ok: Object.values(checks).every(Boolean), id: PLUGIN_ID, version: PLUGIN_VERSION, transport: sdk.transport === 'link' ? 'link' : 'local', checks, llm };
    };

    const api = Object.freeze({
      id: PLUGIN_ID,
      version: PLUGIN_VERSION,
      getState: async (scopeId = 'global') => cloneValue(await load(scopeId), null),
      replan: (scopeId = 'global') => runPlanner(scopeId, { force: true }),
      rebuild: (scopeId = 'global') => rebuild(scopeId),
      clearScope: (scopeId = 'global') => clearScope(scopeId),
      whenIdle: (timeoutMs) => planQueue.whenIdle(timeoutMs),
      selfCheck
    });
    sdk.services.provide('storyAuthor', api);
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_StoryAuthorAPI = api;

    // ── App (rendered in this plugin's own container) ──
    const resolveAppScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      const scope = await sdk.memory.getScope().catch(() => null);
      return textOf(scope?.scopeId || '') || 'global';
    };
    const row = (left, right = '') => `<div class="ext-app-row"><span>${left}</span><span>${right}</span></div>`;
    const listCard = (title, items, render, empty) => `<div class="ext-app-card"><h4>${title}</h4>${items.length ? items.map(render).join('') : `<div class="ext-app-sub">${empty}</div>`}</div>`;
    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Story Author',
      subtitle: '서사 원장 · 스토리 작가 · 감독',
      icon: '✍️',
      accent: '#a78bfa',
      order: 10,
      getBadge: async (ctx = {}) => {
        const st = await load(await resolveAppScope(ctx));
        const open = st.ledger.payoffTracker.filter(p => ['open', 'seeded', 'ready'].includes(p.status)).length;
        return `원장 ${st.ledger.consequenceLedger.length + st.ledger.payoffTracker.length}건 · 열린 떡밥 ${open}`;
      },
      render: async (ctx = {}) => {
        const scopeId = await resolveAppScope(ctx);
        const st = await load(scopeId);
        const cfg = settings();
        const L = st.ledger;
        const ledgerText = buildLedgerPromptText(buildGuidanceItems(L, cfg), cfg);
        const ledgerHtml = `
          <div class="ext-app-kpis">
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">갈등 추적</div><div class="ext-app-kpi-val">${L.conflictTraces.length}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">인과 원장</div><div class="ext-app-kpi-val">${L.consequenceLedger.length}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">페이오프 후보</div><div class="ext-app-kpi-val">${L.payoffTracker.length}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">장면 델타</div><div class="ext-app-kpi-val">${L.sceneDeltaLog.length}</div></div>
          </div>
          ${listCard('⚔️ 갈등', L.conflictTraces.slice(0, 8), c => row(`<strong>[${escHtml(c.type)}]</strong> ${escHtml(c.label)}`, `${escHtml(c.status)} · P ${Number(c.pressure).toFixed(2)}`), '기록된 갈등이 없습니다.')}
          ${listCard('📜 인과 원장', L.consequenceLedger.slice(0, 8), c => row(escHtml(c.decision || c.immediateResult), `${escHtml(c.status)} · T${c.turnIndex}`), '기록된 인과가 없습니다.')}
          ${listCard('🎯 페이오프 · 떡밥', L.payoffTracker.slice(0, 8), p => row(escHtml(p.label), `${escHtml(p.kind)} · ${escHtml(p.status)}`), '열린 떡밥이 없습니다.')}
          ${ledgerText ? `<div class="ext-app-card"><h4>📎 원장 힌트 미리보기</h4><pre style="white-space:pre-wrap;font-size:11.5px;margin:0">${escHtml(ledgerText)}</pre></div>` : ''}`;
        const A = st.author;
        const D = st.director;
        const studioHtml = `
          <div class="ext-app-card">
            <h4>✍️ 스토리 작가 계획 (T${A.lastPlanTurn} · ${escHtml(A.source || '없음')})</h4>
            ${A.lastUpdated ? [
              row('현재 아크', escHtml(A.currentArc || '-')),
              row('서사 목표', escHtml(A.narrativeGoal || '-')),
              row('장면 단계', escHtml(A.scenePhase || '-')),
              row('핵심 긴장', escHtml(A.primaryTension || '-')),
              row('다음 비트', escHtml(A.nextBeats.join(' / ') || '-')),
              row('가드레일', escHtml(A.guardrails.join(' / ') || '-'))
            ].join('') : '<div class="ext-app-sub">아직 계획이 없습니다. 턴이 쌓이거나 “지금 계획”을 누르면 생성됩니다.</div>'}
          </div>
          <div class="ext-app-card">
            <h4>🎬 감독 지시 (T${D.lastTurn} · ${escHtml(D.source || '없음')})</h4>
            ${D.lastUpdated ? [
              row('장면 지시', escHtml(D.sceneMandate || '-')),
              row('실행 모드', `${escHtml(D.executionMode)} · ${escHtml(D.targetPacing)} · ${escHtml(D.pressureLevel)}`),
              row('필수 결과', escHtml(D.requiredOutcomes.join(' / ') || '-')),
              row('금지 수', escHtml(D.forbiddenMoves.join(' / ') || '-'))
            ].join('') : '<div class="ext-app-sub">아직 감독 지시가 없습니다.</div>'}
          </div>`;
        const controlsHtml = `
          <div class="ext-app-card">
            <h4>⚙ 제어 · 진단</h4>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
              <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="replan">✍️ 지금 계획</button>
              <button type="button" class="ext-app-btn" data-ext-action="rebuild">🔄 장기기억으로 원장 재구축</button>
              <button type="button" class="ext-app-btn" data-ext-action="self-check">🔍 자가 진단</button>
              <button type="button" class="ext-app-btn" data-ext-action="clear-scope">🗑 이 채팅 원장 초기화</button>
            </div>
            <div class="ext-app-sub" style="margin-top:8px">채팅 범위: ${escHtml(scopeId)} · 마지막 턴 T${st.meta.lastTurnIdx} · 계획 ${st.meta.planCount}회 (AI ${st.meta.aiPlans})${st.meta.legacyImported ? ' · v3 원장 가져옴' : ''}</div>
            ${st.meta.lastError ? `<div class="ext-app-sub" style="margin-top:6px">최근 오류: ${escHtml(st.meta.lastError)}</div>` : ''}
            <div class="ext-app-sub" style="margin-top:6px">설정은 LIBRA 허브의 확장 화면에서 바꿉니다. AI 호출은 본체의 AI 연결(보조 모델 우선)을 사용합니다.</div>
          </div>`;
        return {
          headerBadges: [`채팅 ${scopeId}`, `T${st.meta.lastTurnIdx}`, cfg.useAI !== false ? 'AI 계획' : '휴리스틱'],
          tabs: [
            { id: 'ledger', label: '📜 서사 원장', html: ledgerHtml },
            { id: 'studio', label: '🎬 작가 · 감독', html: studioHtml },
            { id: 'controls', label: '⚙ 제어 · 진단', html: controlsHtml }
          ]
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveAppScope(ctx);
        if (action === 'replan') {
          const res = await runPlanner(scopeId, { force: true });
          return { ok: res?.ok !== false, toast: res?.ok === false ? `계획 건너뜀: ${res?.reason || ''}` : `✍️ 계획 갱신 (${res?.planSource || '-'})` };
        }
        if (action === 'rebuild') {
          const res = await rebuild(scopeId);
          return { ok: true, toast: `🔄 원장 재구축 완료 (${Number(res?.turns || 0)}턴)` };
        }
        if (action === 'clear-scope') {
          await clearScope(scopeId);
          return { ok: true, toast: '🗑 이 채팅의 Story Author 상태를 지웠습니다.' };
        }
        if (action === 'self-check') {
          const sc = await selfCheck();
          return { ok: sc.ok, refresh: false, toast: sc.ok ? '✅ Story Author 정상' : '⚠️ 진단 이상 감지' };
        }
        return { ok: false, refresh: false, toast: `알 수 없는 동작: ${action}` };
      }
    });

    const cleanup = () => {
      stopped = true;
      planQueue.cancel();
      cache.clear();
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_StoryAuthorAPI === api) {
        try { delete globalThis.LIBRA_StoryAuthorAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async contributePrompt(turnContext = {}) {
        const cfg = settings();
        if (cfg.enabled === false) return [];
        const scopeId = scopeOf(turnContext);
        const st = await load(scopeId);
        const out = [];
        if (cfg.authorEnabled !== false && st.author.lastUpdated) {
          const text = formatPlanForPrompt(st.author, cfg, turnContext?.userText);
          if (text) out.push({ id: `${PLUGIN_ID}:plan`, tier: 'archive', label: 'storyAuthorPlan', priority: 'conditional', relevance: 0.74, text });
        }
        if (cfg.directorEnabled !== false && st.director.lastUpdated) {
          const text = formatDirectorForPrompt(st.director, cfg);
          if (text) out.push({ id: `${PLUGIN_ID}:director`, tier: 'live', label: 'storyDirector', priority: 'conditional', relevance: 0.7, text });
        }
        if (cfg.ledgerEnabled !== false) {
          const text = buildLedgerPromptText(buildGuidanceItems(st.ledger, cfg), cfg);
          if (text) out.push({ id: `${PLUGIN_ID}:ledger`, tier: 'live', label: 'storyLedger', priority: 'optional', relevance: 0.46, weightBoost: -0.04, text });
        }
        return out;
      },
      onTurnAnalyzed: (payload = {}) => handleTurn(payload),
      async onEpisodeConsolidated({ scope, episode } = {}) {
        // A new L1 episode is a natural arc boundary: refresh the plan on the next pass.
        const scopeId = scopeOf({ scope });
        const summary = compactText(episode?.packet?.s || episode?.summary || '', 120);
        if (summary) {
          await mutate(scopeId, (st) => {
            upsertByLabel(st.ledger.themeMotifTrace, normalizeTheme({ label: compactText(summary, 80), motif: summary, strength: 0.24, source: 'episode' }), normalizeTheme, mergeTheme);
            trimLedger(st.ledger);
          });
        }
        planQueue.schedule(scopeId, { force: true });
      },
      onColdStart: (payload = {}) => rebuild(scopeOf(payload)),
      onReanalyze: (payload = {}) => rebuild(scopeOf(payload)),
      onTurnReverted: (payload = {}) => rebuild(scopeOf(payload)),
      onChatBranched: ({ scopeId } = {}) => { if (scopeId) cache.delete(String(scopeId)); },
      onChatCopied: ({ scopeId } = {}) => { if (scopeId) cache.delete(String(scopeId)); },
      selfCheck,
      cleanup
    };
  };

  // Independent RisuAI v3 plugin: connect to LIBRA World Manager over LibraLink IPC.
  LibraLink.define(manifest, factory, { pluginName: 'libra_story_author_core' });
})();
