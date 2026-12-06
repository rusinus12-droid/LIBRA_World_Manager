//@name libra_world_core
//@display-name LIBRA World Core
//@author rusinus12-droid
//@api 3.0
//@version 2.0.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_world_core.js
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
   * LIBRA World Core (LibraLink extension plugin)
   *
   * Port of the v3 "Libra World core" (World Core X) sub-plugin onto LIBRA World Manager v4.
   * v3 read HierarchicalWorldManager / WorldStateTracker out of the old core runtime, owned
   * the DyList background-character panel and kept its own analysis provider keys. Those
   * layers are gone in v4, so this extension rebuilds the world continuity layer on the
   * LibraLink SDK:
   *
   *   1) Region map        scene locations from LOC, visit counts, per-region conditions.
   *   2) World rules       W-axis facts split into structural rules (laws, limits, systems)
   *                        and environment conditions (weather, visibility, access).
   *   3) Factions          organisation names detected by institutional suffixes.
   *   4) Pressure clocks   P-axis hooks with deadline language, closed by RESOLVED keys.
   *   5) Timeline          in-story time marks from TIME / computed story clock.
   *   6) Off-screen cast   characters who just left the scene (v3 BG "recently exited").
   *   7) Genre weights     decayed keyword scores over summaries and world facts.
   *   8) AI codex          optional pass through the core's AI connection (sdk.llm, llm:aux):
   *                        laws, institutions, faction goals, forecast and warnings.
   *
   * Prompt routing: the stable codex (rules, factions, regions, genre) goes to the archive
   * tier, current world pressure (conditions, clocks, off-screen, forecast) to the live tier.
   * All settings live in this manifest. State is per chat (sdk.storage, auto-cloned on copy).
   */

  const PLUGIN_ID = 'libra.world.core';
  const PLUGIN_NAME = 'LIBRA World Core';
  const PLUGIN_VERSION = '2.0.0';
  const STATE_KEY = 'state';
  const TURN_ID_MEMORY = 240;
  const LIMITS = Object.freeze({ regions: 40, rules: 48, factions: 24, clocks: 24, marks: 16, offscreen: 10, conditions: 4, notes: 4, events: 16 });

  const manifest = Object.freeze({
    id: PLUGIN_ID,
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '세계관 연속성 계층. 턴 패킷으로 지역·세계 규칙·세력·기한 압력·장면 밖 인물을 추적하고, 선택하면 AI 연결로 세계 코덱스를 정리합니다.',
    author: 'rusinus12-droid',
    homepage: 'https://github.com/rusinus12-droid/LIBRA_World_Manager',
    order: { bucket: 'normal', priority: 40 },
    capabilities: ['memory:read', 'prompt:archive', 'prompt:live', 'llm:aux', 'storage:scoped', 'ui:slot'],
    allowedIpc: [],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'World Core 사용', section: '일반' },
      { key: 'promptMode', type: 'select', defaultValue: 'balanced', options: [{ value: 'light', label: '가볍게 (핵심 신호만)' }, { value: 'balanced', label: '균형 (기본)' }, { value: 'heavy', label: '강하게 (세계 압력 우선)' }], label: '세계 압력 주입 강도', section: '프롬프트' },
      { key: 'promptBudgetChars', type: 'number', defaultValue: 1400, min: 300, max: 4000, step: 50, label: '주입 최대 글자 수', section: '프롬프트' },
      { key: 'trackFactions', type: 'boolean', defaultValue: true, label: '세력 추적', section: '추적' },
      { key: 'trackGenre', type: 'boolean', defaultValue: true, label: '장르·톤 가중치 추적', section: '추적' },
      { key: 'offscreenMode', type: 'select', defaultValue: 'recently_exited', options: [{ value: 'off', label: '끄기' }, { value: 'recently_exited', label: '직전 장면 퇴장 (기본)' }, { value: 'all', label: '장면 밖 전원' }], label: '장면 밖 인물 추적', section: '추적' },
      { key: 'ignoreNames', type: 'string', defaultValue: '', label: '장면 밖 추적에서 뺄 이름', description: '쉼표로 구분합니다. 유저 페르소나 이름을 넣으세요.', section: '추적' },
      { key: 'aiAnalysis', type: 'boolean', defaultValue: false, label: 'AI 연결로 세계 코덱스 정리', description: '본체의 AI 연결(보조 모델 우선)로 법칙·기관·세력 목표·전망을 정리합니다.', section: 'AI 분석' },
      { key: 'aiInterval', type: 'number', defaultValue: 6, min: 1, max: 40, step: 1, label: '분석 간격 (턴)', section: 'AI 분석' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 24 }
  });

  const RULE_RE = /(규칙|법칙|법|금지|불가|허용|반드시|항상|절대|제한|통제|봉쇄|계엄|통행금지|출입|제도|규율|시스템|마법|마나|능력|저주|계약|금기|cannot|can't|must|forbidden|banned|law|rule|only|never|always|curfew|restricted|magic|system|taboo|contract)/i;
  const FACTION_SUFFIX_RE = /(기사단|용병단|교단|상단|협회|연합|길드|가문|왕국|제국|공화국|정부|경찰청|경찰|군단|조직|교회|학회|상회|결사|위원회|평의회|의회|수도회|guild|order|clan|house|church|empire|kingdom|council|army|company|syndicate|cult|faction|corporation|corp)$/i;
  const FACTION_SCAN_RE = /([\p{L}\p{N}]{1,12}(?:기사단|용병단|교단|상단|협회|연합|길드|가문|왕국|제국|공화국|정부|경찰청|군단|교회|학회|상회|결사|위원회|평의회|의회|수도회))/gu;
  const DEADLINE_RE = /(자정|새벽|해질|해뜨|동틀|기한|마감|전까지|까지|이내|남았|남은 시간|카운트|deadline|before|until|by (?:dawn|dusk|midnight|noon|nightfall)|within|\d+\s*(?:일|시간|분|초|days?|hours?|minutes?))/i;
  const OFFSCREEN_KEEP_TURNS = 8;
  const GENRE_KEYWORDS = Object.freeze({
    fantasy: ['마법', '마나', '마력', '용', '엘프', '왕국', '기사', '마왕', '정령', '검술', 'magic', 'dragon', 'elf', 'kingdom', 'knight', 'spell'],
    scifi: ['우주', '함선', '안드로이드', '사이버', '행성', '레이저', '로봇', '임플란트', 'spaceship', 'android', 'cyber', 'planet', 'robot', 'starship'],
    horror: ['괴물', '시체', '저주', '유령', '악령', '비명', '공포', '피투성이', 'monster', 'corpse', 'curse', 'ghost', 'scream', 'haunted'],
    mystery: ['단서', '범인', '사건', '수사', '탐정', '증거', '알리바이', '수수께끼', 'clue', 'culprit', 'case', 'detective', 'evidence', 'mystery'],
    romance: ['사랑', '고백', '키스', '설렘', '데이트', '연인', '포옹', 'love', 'confess', 'kiss', 'date', 'lover', 'embrace'],
    action: ['전투', '총', '폭발', '추격', '격투', '칼날', '총격', 'battle', 'gun', 'explosion', 'chase', 'fight', 'blade'],
    slice_of_life: ['학교', '카페', '일상', '수업', '동아리', '아르바이트', '퇴근', 'school', 'cafe', 'class', 'club', 'daily'],
    political: ['왕좌', '의회', '정치', '음모', '반역', '협상', '외교', '세력', 'throne', 'parliament', 'politics', 'conspiracy', 'treason', 'diplomacy']
  });
  const GENRE_DECAY = 0.9;
  const DEFAULT_IGNORED = Object.freeze(['user', 'users', '유저', '사용자', 'system', 'narrator', '내레이터', '나레이터', '모두', '전원', 'everyone', 'all', 'npc']);
  const MODE_LIMITS = Object.freeze({ light: 2, balanced: 3, heavy: 4 });

  const WORLD_ANALYSIS_SYSTEM = [
    'You are LIBRA World Core, the world continuity analyst of LIBRA World Manager.',
    'You read world evidence from long-term roleplay memory (scene locations, world facts, factions, deadlines, turn summaries) and condense it into a stable world codex.',
    'Ground every entry in the evidence. Do not invent places, factions or rules that the evidence does not support.',
    'Return JSON only, no prose and no markdown, using this schema:',
    '{"summary":"one-line world focus","laws":["structural rule or limit"],"institutions":[{"name":"","summary":""}],"factions":[{"name":"","goal":"","stance":""}],"regions":[{"name":"","summary":""}],"tone":"genre and tone in a few words","forecast":"likely world-level development if nothing intervenes","warnings":["continuity risk to avoid"]}',
    'Leave a field empty when the evidence is silent. Keep each string under 160 characters and each list under 5 entries.'
  ].join('\n');

  // ── Utilities ──
  const now = () => Date.now();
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
  const cloneValue = (value, fallback = null) => {
    try { return JSON.parse(JSON.stringify(value ?? fallback)); } catch (_) { return fallback; }
  };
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
  const scopeOf = (ctx = {}) => textOf(ctx?.scope?.rawScopeId || ctx?.scope?.scopeId || ctx?.scopeId || ctx?.chat?.id || '') || 'global';

  // Packet items arrive as {key, text} from the L0 parser (older records may carry {k, v}).
  const axisItems = (packet = {}, axis = 'W') => ensureArray(packet?.axes?.[axis])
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
      summary: textOf(raw?.summary ?? packet?.s ?? ''),
      packet: {
        s: textOf(packet?.s || ''),
        loc: textOf(packet?.loc || ''),
        time: textOf(raw?.computedTime?.display || packet?.time || ''),
        cal: textOf(packet?.cal || ''),
        cast: uniqueTexts(packet?.cast || [], 12),
        resolved: uniqueTexts(packet?.resolved || [], 12),
        W: axisItems(packet, 'W'),
        N: axisItems(packet, 'N'),
        P: axisItems(packet, 'P'),
        E: axisItems(packet, 'E')
      }
    };
  };

  // ══════════════════════════════════════════════════════════════════════════
  // World model
  // ══════════════════════════════════════════════════════════════════════════
  const emptyState = (scopeId = 'global') => ({
    version: 1,
    scopeId,
    updatedAt: 0,
    regions: {},
    rules: [],
    factions: {},
    clocks: [],
    events: [],
    timeline: { current: '', calendar: '', marks: [] },
    offscreen: {},
    genre: { weights: {}, updatedTurn: 0 },
    codex: null,
    meta: { lastTurnIdx: 0, turnIds: {}, lastCast: [], lastLoc: '', aiRuns: 0, lastAiTurn: 0, lastAiAt: 0, lastError: '' }
  });
  const normalizeState = (raw = {}, scopeId = 'global') => {
    const base = emptyState(scopeId);
    const src = raw && typeof raw === 'object' ? raw : {};
    const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    return {
      ...base,
      ...src,
      scopeId,
      regions: obj(src.regions),
      rules: ensureArray(src.rules),
      factions: obj(src.factions),
      clocks: ensureArray(src.clocks),
      events: ensureArray(src.events),
      timeline: { ...base.timeline, ...obj(src.timeline), marks: ensureArray(src.timeline?.marks) },
      offscreen: obj(src.offscreen),
      genre: { weights: obj(src.genre?.weights), updatedTurn: Number(src.genre?.updatedTurn || 0) },
      codex: src.codex && typeof src.codex === 'object' ? src.codex : null,
      meta: { ...base.meta, ...obj(src.meta), turnIds: { ...obj(src.meta?.turnIds) }, lastCast: ensureArray(src.meta?.lastCast) }
    };
  };

  const ignoredSetOf = (cfg = {}) => new Set([
    ...DEFAULT_IGNORED,
    ...String(cfg.ignoreNames || '').split(/[,\n]/).map(s => normalizeKey(s)).filter(Boolean)
  ]);
  // "종탑 광장 > 동쪽 계단" or "왕도/성문" → leaf "동쪽 계단", parent "종탑 광장".
  const splitLocation = (loc = '') => {
    const parts = String(loc || '').split(/\s*(?:>|\/|›|»|,|·)\s*/).map(textOf).filter(Boolean);
    if (!parts.length) return { name: '', parent: '' };
    return { name: compactText(parts[parts.length - 1], 60), parent: parts.length > 1 ? compactText(parts[parts.length - 2], 60) : '' };
  };
  const ensureRegion = (state, name, turnIdx, parent = '') => {
    const key = normalizeKey(name);
    if (!key) return null;
    if (!state.regions[key]) state.regions[key] = { key, name: textOf(name), parent: '', firstSeen: turnIdx, lastSeen: turnIdx, visits: 0, conditions: [], cast: [] };
    const r = state.regions[key];
    r.lastSeen = Math.max(Number(r.lastSeen || 0), turnIdx);
    if (parent && !r.parent) r.parent = parent;
    return r;
  };
  const ensureFaction = (state, name, turnIdx) => {
    const clean = compactText(name, 40);
    const key = normalizeKey(clean);
    if (!key) return null;
    if (!state.factions[key]) state.factions[key] = { key, name: clean, firstSeen: turnIdx, lastSeen: turnIdx, mentions: 0, notes: [], regions: [] };
    const f = state.factions[key];
    f.lastSeen = Math.max(Number(f.lastSeen || 0), turnIdx);
    return f;
  };
  const pushTimed = (list, text, turnIdx, limit) => {
    const value = compactText(text, 160);
    const key = normalizeKey(value);
    if (!key) return ensureArray(list);
    const next = ensureArray(list).filter(item => normalizeKey(item?.text) !== key);
    next.push({ text: value, turnIdx });
    return next.sort((a, b) => Number(a.turnIdx || 0) - Number(b.turnIdx || 0)).slice(-limit);
  };
  const regionFor = (state, subject = '') => {
    const key = normalizeKey(subject);
    if (!key) return null;
    if (state.regions[key]) return state.regions[key];
    return Object.values(state.regions).find(r => r.key.length >= 2 && (key.includes(r.key) || r.key.includes(key))) || null;
  };
  const upsertRule = (state, subject, text, kind, turnIdx) => {
    const value = compactText(text, 180);
    const key = normalizeKey(`${subject}|${value}`);
    if (!normalizeKey(value)) return;
    const existing = state.rules.find(r => r.key === key);
    if (existing) {
      existing.hits += 1;
      existing.turnIdx = Math.max(existing.turnIdx, turnIdx);
      return;
    }
    // Newer wording for the same subject + kind replaces older conditions (weather changes), rules accumulate.
    if (kind === 'condition') state.rules = state.rules.filter(r => !(r.kind === 'condition' && normalizeKey(r.subject) === normalizeKey(subject)));
    state.rules.push({ key, subject: compactText(subject, 60), text: value, kind, turnIdx, firstSeen: turnIdx, hits: 1 });
  };
  const scanFactions = (text = '') => {
    const out = [];
    let m;
    FACTION_SCAN_RE.lastIndex = 0;
    while ((m = FACTION_SCAN_RE.exec(String(text || '')))) out.push(m[1]);
    return uniqueTexts(out, 6);
  };
  const scoreGenre = (state, text, turnIdx) => {
    const lower = String(text || '').toLowerCase();
    if (!lower) return;
    const weights = state.genre.weights;
    Object.keys(weights).forEach((g) => { weights[g] = Number((Number(weights[g] || 0) * GENRE_DECAY).toFixed(4)); });
    Object.entries(GENRE_KEYWORDS).forEach(([genre, kws]) => {
      const hits = kws.reduce((n, kw) => n + (lower.includes(kw) ? 1 : 0), 0);
      if (hits) weights[genre] = Number((Number(weights[genre] || 0) + Math.min(3, hits)).toFixed(4));
    });
    Object.keys(weights).forEach((g) => { if (weights[g] < 0.05) delete weights[g]; });
    state.genre.updatedTurn = turnIdx;
  };
  const genreLineOf = (state, limit = 3) => {
    const entries = Object.entries(state.genre.weights || {}).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((n, [, w]) => n + w, 0);
    if (!total) return '';
    return entries.slice(0, limit).map(([g, w]) => `${g.replace(/_/g, ' ')} ${Math.round((w / total) * 100)}%`).join(', ');
  };

  // Deterministic ingestion of one analyzed turn.
  const ingestTurn = (state, turn, cfg = {}) => {
    const t = turn.turnIdx;
    const p = turn.packet;
    const ignored = ignoredSetOf(cfg);

    // Region map
    const { name: locName, parent } = splitLocation(p.loc);
    let region = null;
    if (locName) {
      if (parent) ensureRegion(state, parent, t);
      region = ensureRegion(state, locName, t, parent);
      if (normalizeKey(state.meta.lastLoc) !== normalizeKey(locName) || !region.visits) region.visits += 1;
      region.cast = p.cast.slice(0, 8);
    }

    // World rules / conditions
    p.W.forEach(({ key, text }) => {
      const subject = key || locName || 'World';
      const value = text && normalizeKey(text) !== normalizeKey(key) ? text : '';
      if (!value) return;
      const kind = RULE_RE.test(value) ? 'rule' : 'condition';
      upsertRule(state, subject, value, kind, t);
      const target = regionFor(state, subject);
      if (target && kind === 'condition') target.conditions = pushTimed(target.conditions, value, t, LIMITS.conditions);
      if (cfg.trackFactions !== false && FACTION_SUFFIX_RE.test(subject)) {
        const f = ensureFaction(state, subject, t);
        f.mentions += 1;
        f.notes = pushTimed(f.notes, value, t, LIMITS.notes);
        if (locName && !f.regions.includes(locName)) f.regions = [...f.regions, locName].slice(-4);
      }
    });

    // Factions named anywhere in the turn's world-facing text
    if (cfg.trackFactions !== false) {
      const factionText = [p.s, ...p.N.map(i => `${i.key} ${i.text}`), ...p.P.map(i => `${i.key} ${i.text}`), ...p.E.map(i => i.key)].join(' \n ');
      scanFactions(factionText).forEach((name) => {
        const f = ensureFaction(state, name, t);
        f.mentions += 1;
        if (locName && !f.regions.includes(locName)) f.regions = [...f.regions, locName].slice(-4);
      });
      p.N.forEach(({ key, text }) => {
        if (FACTION_SUFFIX_RE.test(key)) {
          const f = ensureFaction(state, key, t);
          f.mentions += 1;
          f.notes = pushTimed(f.notes, text, t, LIMITS.notes);
        }
      });
    }

    // World-scale events: N items whose subject is a known region or faction
    p.N.forEach(({ key, text }) => {
      const k = normalizeKey(key);
      if (!k || !(state.factions[k] || regionFor(state, key))) return;
      state.events = [...state.events.filter(e => normalizeKey(`${e.subject}|${e.text}`) !== normalizeKey(`${key}|${text}`)), { subject: compactText(key, 60), text: compactText(text, 160), turnIdx: t }].slice(-LIMITS.events);
    });

    // Pressure clocks from deadline-bearing P hooks
    p.P.forEach(({ key, text }) => {
      const label = compactText(key || text, 80);
      const body = text && normalizeKey(text) !== normalizeKey(key) ? text : '';
      if (!DEADLINE_RE.test(`${label} ${body}`)) return;
      const ck = normalizeKey(label);
      const existing = state.clocks.find(c => c.key === ck);
      if (existing) {
        if (body) existing.text = compactText(body, 160);
        existing.lastSeen = t;
        if (existing.status === 'resolved') { existing.status = 'open'; existing.resolvedAt = 0; }
        existing.ticks += 1;
      } else {
        state.clocks.push({ key: ck, label, text: compactText(body, 160), region: locName, openedAt: t, lastSeen: t, ticks: 1, status: 'open', resolvedAt: 0 });
      }
    });
    p.resolved.forEach((key) => {
      const ck = normalizeKey(key);
      state.clocks.forEach((c) => {
        if (c.status === 'open' && (c.key === ck || (ck.length >= 2 && (c.key.includes(ck) || ck.includes(c.key))))) { c.status = 'resolved'; c.resolvedAt = t; }
      });
    });

    // Timeline
    const time = p.time;
    if (time) state.timeline.current = compactText(time, 60);
    if (p.cal) state.timeline.calendar = compactText(p.cal, 60);
    const lastMark = state.timeline.marks[state.timeline.marks.length - 1];
    if ((time || locName) && (!lastMark || lastMark.time !== time || normalizeKey(lastMark.loc) !== normalizeKey(locName))) {
      state.timeline.marks = [...state.timeline.marks.filter(m => m.turnIdx !== t), { turnIdx: t, time: compactText(time, 60), loc: locName }].slice(-LIMITS.marks);
    }

    // Off-screen cast (v3 BG list: recently exited)
    const castKeys = new Set(p.cast.map(normalizeKey));
    if (cfg.offscreenMode !== 'off') {
      ensureArray(state.meta.lastCast).forEach((name) => {
        const key = normalizeKey(name);
        if (!key || castKeys.has(key) || ignored.has(key)) return;
        state.offscreen[key] = { name, lastLoc: state.meta.lastLoc || '', exitedAt: t, lastSeen: Math.max(0, t - 1) };
      });
    }
    castKeys.forEach((key) => { delete state.offscreen[key]; });

    if (cfg.trackGenre !== false) scoreGenre(state, [p.s, ...p.W.map(i => i.text), ...p.N.map(i => i.text)].join(' '), t);

    trimState(state, cfg);
    state.meta.lastTurnIdx = Math.max(Number(state.meta.lastTurnIdx || 0), t);
    if (p.cast.length) state.meta.lastCast = p.cast.slice(0, 10);
    if (locName) state.meta.lastLoc = locName;
    rememberTurnId(state.meta, t, turn.id);
  };
  // L1 episodes condense several turns; their structural W facts are the durable world rules.
  // Episode conditions are history (older than the live turns), so only rules are taken.
  const ingestEpisode = (state, episode = {}, cfg = {}) => {
    const packet = episode?.packet && typeof episode.packet === 'object' ? episode.packet : {};
    const t = Math.max(0, Math.floor(Number(episode?.endTurnIdx ?? state.meta.lastTurnIdx ?? 0)) || 0);
    let added = 0;
    axisItems(packet, 'W').forEach(({ key, text }) => {
      const value = text && normalizeKey(text) !== normalizeKey(key) ? text : '';
      if (!value || !RULE_RE.test(value)) return;
      upsertRule(state, key || 'World', value, 'rule', t);
      added += 1;
    });
    if (cfg.trackFactions !== false) {
      scanFactions(`${textOf(packet.s)} ${axisItems(packet, 'N').map(i => `${i.key} ${i.text}`).join(' ')}`).forEach((name) => {
        ensureFaction(state, name, t).mentions += 1;
        added += 1;
      });
    }
    trimState(state, cfg);
    return added;
  };
  const trimState = (state, cfg = {}) => {
    const trimMap = (map, limit, scoreFn) => {
      const rows = Object.values(map);
      if (rows.length <= limit) return map;
      return Object.fromEntries(rows.sort((a, b) => scoreFn(b) - scoreFn(a)).slice(0, limit).map(r => [r.key, r]));
    };
    state.regions = trimMap(state.regions, LIMITS.regions, r => Number(r.lastSeen || 0) + Number(r.visits || 0));
    state.factions = trimMap(state.factions, LIMITS.factions, f => Number(f.lastSeen || 0) + Number(f.mentions || 0));
    if (state.rules.length > LIMITS.rules) state.rules = state.rules.sort((a, b) => (b.turnIdx + b.hits) - (a.turnIdx + a.hits)).slice(0, LIMITS.rules);
    if (state.clocks.length > LIMITS.clocks) {
      state.clocks = state.clocks.sort((a, b) => (a.status === b.status ? b.lastSeen - a.lastSeen : (a.status === 'open' ? -1 : 1))).slice(0, LIMITS.clocks);
    }
    const last = Number(state.meta.lastTurnIdx || 0);
    const keepTurns = cfg.offscreenMode === 'all' ? Infinity : OFFSCREEN_KEEP_TURNS;
    const off = Object.entries(state.offscreen).filter(([, o]) => last - Number(o.exitedAt || 0) <= keepTurns)
      .sort((a, b) => Number(b[1].exitedAt || 0) - Number(a[1].exitedAt || 0)).slice(0, LIMITS.offscreen);
    state.offscreen = Object.fromEntries(off);
  };
  const rememberTurnId = (meta, turnIdx, id) => {
    if (!id) return;
    meta.turnIds[String(turnIdx)] = id;
    const keys = Object.keys(meta.turnIds).map(Number).sort((a, b) => a - b);
    while (keys.length > TURN_ID_MEMORY) delete meta.turnIds[String(keys.shift())];
  };

  // ══════════════════════════════════════════════════════════════════════════
  // Prompt rendering
  // ══════════════════════════════════════════════════════════════════════════
  const fitLines = (header, lines, maxChars) => {
    const picked = [];
    let used = header.length;
    for (const line of lines) {
      if (!line) continue;
      if (used + line.length + 1 > maxChars) break;
      picked.push(line);
      used += line.length + 1;
    }
    return picked.length ? `${header}\n${picked.join('\n')}` : '';
  };
  const buildPromptBlocks = (state, cfg = {}, ctx = {}) => {
    const n = MODE_LIMITS[cfg.promptMode] || MODE_LIMITS.balanced;
    const budget = Math.max(300, Number(cfg.promptBudgetChars || 1400));
    const codex = state.codex || {};
    const last = Number(state.meta.lastTurnIdx || 0);

    const rules = state.rules.filter(r => r.kind === 'rule').sort((a, b) => (b.hits - a.hits) || (b.turnIdx - a.turnIdx));
    const lawLines = uniqueTexts([
      ...ensureArray(codex.laws),
      ...rules.map(r => (normalizeKey(r.subject) && !normalizeKey(r.text).includes(normalizeKey(r.subject)) ? `${r.subject}: ${r.text}` : r.text))
    ], n + 1).map(l => `- Law: ${compactText(l, 160)}`);
    const institutionLines = ensureArray(codex.institutions).slice(0, 2).map(i => (i?.name ? `- Institution (${compactText(i.name, 40)}): ${compactText(i.summary, 140)}` : '')).filter(Boolean);
    const codexFactions = new Map(ensureArray(codex.factions).filter(f => f?.name).map(f => [normalizeKey(f.name), f]));
    const factionLines = cfg.trackFactions === false ? [] : Object.values(state.factions)
      .sort((a, b) => (b.mentions - a.mentions) || (b.lastSeen - a.lastSeen))
      .slice(0, n)
      .map((f) => {
        const c = codexFactions.get(f.key) || {};
        const bits = [c.goal ? `goal ${compactText(c.goal, 80)}` : '', c.stance ? `stance ${compactText(c.stance, 60)}` : '', f.regions.length ? `seen at ${f.regions.slice(-2).join(', ')}` : '', f.notes.length ? compactText(f.notes[f.notes.length - 1].text, 90) : ''].filter(Boolean);
        return `- Faction: ${f.name}${bits.length ? ` — ${bits.join('; ')}` : ''}`;
      });
    const codexRegions = new Map(ensureArray(codex.regions).filter(r => r?.name).map(r => [normalizeKey(r.name), r]));
    const regionLines = Object.values(state.regions)
      .filter(r => r.visits >= 2 || codexRegions.has(r.key) || r.parent)
      .sort((a, b) => (b.visits - a.visits) || (b.lastSeen - a.lastSeen))
      .slice(0, n)
      .map((r) => {
        const c = codexRegions.get(r.key);
        return `- Region: ${r.name}${r.parent ? ` (in ${r.parent})` : ''}${c?.summary ? ` — ${compactText(c.summary, 110)}` : ` — visited ${r.visits}×`}`;
      });
    const tone = textOf(codex.tone || '') || (cfg.trackGenre !== false ? genreLineOf(state) : '');
    const archiveLines = [...lawLines, ...institutionLines, ...factionLines, ...regionLines];
    const archive = archiveLines.length
      ? fitLines('[World Core Codex]\nStable setting ontology. Treat as established world canon unless the user changes it.', [codex.summary ? `- World Focus: ${compactText(codex.summary, 160)}` : '', ...archiveLines, tone ? `- Genre/Tone: ${tone}` : ''], Math.floor(budget * 0.45))
      : '';

    const sceneTime = textOf(state.timeline.current || ctx?.continuityState?.narrative?.sceneTime || '');
    const currentRegion = state.regions[normalizeKey(state.meta.lastLoc)] || null;
    const seenConditions = new Set();
    const conditions = [
      ...ensureArray(currentRegion?.conditions).slice().reverse().map(c => ({ text: c.text, subject: '' })),
      ...state.rules.filter(r => r.kind === 'condition' && last - r.turnIdx <= 3).sort((a, b) => b.turnIdx - a.turnIdx).map(r => ({ text: r.text, subject: r.subject }))
    ].filter((c) => {
      const k = normalizeKey(c.text);
      if (!k || seenConditions.has(k)) return false;
      seenConditions.add(k);
      return true;
    }).slice(0, n).map(c => `- Condition: ${compactText(c.text, 150)}${c.subject && normalizeKey(c.subject) !== normalizeKey(state.meta.lastLoc) ? ` (${c.subject})` : ''}`);
    const clockLines = state.clocks.filter(c => c.status === 'open').sort((a, b) => b.lastSeen - a.lastSeen).slice(0, n)
      .map(c => `- Pressure Clock: ${c.label}${c.text ? ` — ${compactText(c.text, 120)}` : ''} (open since T${c.openedAt}${c.ticks > 1 ? `, raised ${c.ticks}×` : ''})`);
    const offLines = Object.values(state.offscreen).sort((a, b) => b.exitedAt - a.exitedAt).slice(0, Math.max(1, n - 1))
      .map(o => `- Off-screen: ${o.name} left${o.lastLoc ? ` ${o.lastLoc}` : ' the scene'} at T${o.exitedAt}; their thread continues out of view`);
    const eventLines = state.events.filter(e => last - e.turnIdx <= 6).slice(-Math.max(1, n - 1)).reverse().map(e => `- World Event: ${e.subject} — ${e.text} (T${e.turnIdx})`);
    const liveLines = [
      state.meta.lastLoc || sceneTime ? `- Scene: ${[state.meta.lastLoc, sceneTime, state.timeline.calendar].filter(Boolean).join(' | ')} (T${last})` : '',
      ...conditions,
      ...clockLines,
      ...eventLines,
      ...offLines,
      codex.forecast ? `- World Motion: ${compactText(codex.forecast, 160)}` : '',
      ...ensureArray(codex.warnings).slice(0, 2).map(w => `- Watch: ${compactText(w, 140)}`)
    ].filter(Boolean);
    const hasPressure = liveLines.length > 1 || (liveLines.length === 1 && !liveLines[0].startsWith('- Scene:'));
    const live = hasPressure
      ? fitLines('[World Core Live]\nCurrent world pressure around the scene. Current user input outranks this block.', liveLines, Math.floor(budget * 0.55))
      : '';
    return { archive, live };
  };

  // ══════════════════════════════════════════════════════════════════════════
  // AI codex pass
  // ══════════════════════════════════════════════════════════════════════════
  const evidenceText = (state, turns = [], episodes = []) => {
    const rules = state.rules.slice().sort((a, b) => b.turnIdx - a.turnIdx).slice(0, 14).map(r => `[${r.kind}] ${r.subject}: ${r.text} (T${r.turnIdx}, ×${r.hits})`);
    const regions = Object.values(state.regions).sort((a, b) => b.lastSeen - a.lastSeen).slice(0, 8).map(r => `${r.name}${r.parent ? ` in ${r.parent}` : ''}: visited ${r.visits}×${r.conditions.length ? `, ${r.conditions.map(c => c.text).join(' / ')}` : ''}`);
    const factions = Object.values(state.factions).sort((a, b) => b.mentions - a.mentions).slice(0, 6).map(f => `${f.name}: ${f.mentions} mention(s)${f.notes.length ? `, ${f.notes.map(x => x.text).join(' / ')}` : ''}`);
    const clocks = state.clocks.slice(0, 6).map(c => `${c.label} [${c.status}]${c.text ? `: ${c.text}` : ''}`);
    return [
      `Turn: ${state.meta.lastTurnIdx}`,
      state.meta.lastLoc ? `Current Scene: ${state.meta.lastLoc}${state.timeline.current ? ` | ${state.timeline.current}` : ''}` : '',
      rules.length ? `World Facts:\n- ${rules.join('\n- ')}` : '',
      regions.length ? `Regions:\n- ${regions.join('\n- ')}` : '',
      factions.length ? `Factions:\n- ${factions.join('\n- ')}` : '',
      clocks.length ? `Deadlines:\n- ${clocks.join('\n- ')}` : '',
      genreLineOf(state) ? `Genre Signals: ${genreLineOf(state)}` : '',
      episodes.length ? `Episodes:\n- ${episodes.join('\n- ')}` : '',
      turns.length ? `Recent Turns:\n- ${turns.join('\n- ')}` : '',
      state.codex ? `Previous Codex (T${state.codex.turnIdx}): ${compactText(state.codex.summary, 160)}` : ''
    ].filter(Boolean).join('\n\n');
  };
  const normalizeCodex = (parsed = {}, turnIdx = 0) => ({
    summary: compactText(parsed?.summary || '', 180),
    laws: uniqueTexts(ensureArray(parsed?.laws).map(l => compactText(l, 160)), 5),
    institutions: ensureArray(parsed?.institutions).filter(i => i && typeof i === 'object' && i.name).slice(0, 5).map(i => ({ name: compactText(i.name, 40), summary: compactText(i.summary, 160) })),
    factions: ensureArray(parsed?.factions).filter(f => f && typeof f === 'object' && f.name).slice(0, 5).map(f => ({ name: compactText(f.name, 40), goal: compactText(f.goal, 120), stance: compactText(f.stance, 80) })),
    regions: ensureArray(parsed?.regions).filter(r => r && typeof r === 'object' && r.name).slice(0, 6).map(r => ({ name: compactText(r.name, 60), summary: compactText(r.summary, 140) })),
    tone: compactText(parsed?.tone || '', 80),
    forecast: compactText(parsed?.forecast || '', 180),
    warnings: uniqueTexts(ensureArray(parsed?.warnings).map(w => compactText(w, 140)), 4),
    turnIdx,
    at: now(),
    source: 'ai'
  });

  // ══════════════════════════════════════════════════════════════════════════
  // Extension factory
  // ══════════════════════════════════════════════════════════════════════════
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
    const load = async (scopeId) => {
      if (cache.has(scopeId)) return cache.get(scopeId);
      const saved = await sdk.storage.getItem(STATE_KEY, scopeId).catch(() => null);
      const state = normalizeState(saved || emptyState(scopeId), scopeId);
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

    // Re-derive tracked state from the core's active turns; the AI codex survives.
    const rebuild = async (scopeId) => {
      const turns = await sdk.memory.getTurns({ scopeId, limit: 400 }).catch(() => []);
      const episodes = await sdk.memory.getEpisodes({ scopeId, limit: 64 }).catch(() => []);
      const cfg = settings();
      return mutate(scopeId, (state) => {
        const codex = state.codex;
        const meta = state.meta;
        const fresh = emptyState(scopeId);
        fresh.meta = { ...fresh.meta, aiRuns: meta.aiRuns, lastAiTurn: meta.lastAiTurn, lastAiAt: meta.lastAiAt };
        Object.assign(state, fresh);
        state.codex = codex;
        ensureArray(turns).map(turnViewOf).sort((a, b) => a.turnIdx - b.turnIdx).forEach(t => ingestTurn(state, t, cfg));
        ensureArray(episodes).forEach(ep => ingestEpisode(state, ep, cfg));
        return { ok: true, scopeId, turns: ensureArray(turns).length, regions: Object.keys(state.regions).length };
      });
    };

    const runAnalysis = async (scopeId, opts = {}) => {
      const cfg = settings();
      if (stopped || cfg.enabled === false) return { ok: false, reason: 'disabled' };
      if (!opts.force && cfg.aiAnalysis !== true) return { ok: true, skipped: 'ai-off' };
      const before = await load(scopeId);
      const interval = Math.max(1, Number(cfg.aiInterval || 6));
      if (!opts.force && before.meta.lastAiAt && (before.meta.lastTurnIdx - before.meta.lastAiTurn) < interval) return { ok: true, skipped: 'interval' };
      if (!before.rules.length && !Object.keys(before.regions).length) return { ok: true, skipped: 'no-evidence' };
      const turns = (await sdk.memory.getTurns({ scopeId, limit: 12 }).catch(() => [])).map(turnViewOf).filter(t => t.summary).map(t => `T${t.turnIdx}${t.packet.loc ? ` @ ${t.packet.loc}` : ''}: ${compactText(t.summary, 160)}`);
      const episodes = (await sdk.memory.getEpisodes({ scopeId, limit: 6 }).catch(() => [])).map(e => compactText(e?.packet?.s || e?.summary || '', 160)).filter(Boolean);
      const res = await sdk.llm.call(WORLD_ANALYSIS_SYSTEM, evidenceText(before, turns, episodes), { maxTokens: 1200, label: 'world-core:codex', domain: 'worldCore' });
      const parsed = parseLooseJson(res?.content ?? res?.text ?? res);
      if (!parsed) throw new Error('codex: model did not return JSON');
      return mutate(scopeId, (st) => {
        st.codex = normalizeCodex(parsed, st.meta.lastTurnIdx);
        st.meta.aiRuns += 1;
        st.meta.lastAiTurn = st.meta.lastTurnIdx;
        st.meta.lastAiAt = now();
        st.meta.lastError = '';
        return { ok: true, laws: st.codex.laws.length, factions: st.codex.factions.length };
      });
    };

    // Background queue: AI passes never run inside the core's turn hook.
    const aiQueue = (() => {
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
            .then(() => (stopped ? null : runAnalysis(scopeId, runOpts)))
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
      if (cfg.aiAnalysis === true) aiQueue.schedule(scopeId);
      return { ok: true, scopeId, turnIdx: view.turnIdx };
    };

    const clearScope = (scopeId) => withLock(scopeId, async () => {
      cache.delete(scopeId);
      await sdk.storage.removeItem(STATE_KEY, scopeId);
      return { ok: true, scopeId };
    });

    const selfCheck = async () => {
      const probe = emptyState('__selfcheck__');
      const cfg = { ...settings(), offscreenMode: 'recently_exited' };
      ingestTurn(probe, turnViewOf({ id: 'p1', turnIdx: 1, packet: { s: 'The guild sealed the gate.', loc: 'Old Town > Bell Square', cast: ['Eris', 'Jihun'], axes: { W: [{ key: 'Bell Square', text: 'curfew after midnight' }], P: [{ key: 'Open the gate', text: 'before midnight' }] } } }), cfg);
      ingestTurn(probe, turnViewOf({ id: 'p2', turnIdx: 2, packet: { s: 'Eris climbs alone.', loc: 'Old Town > Bell Tower', cast: ['Eris'], axes: { W: [{ key: 'Bell Tower', text: 'thick fog' }] } } }), cfg);
      const blocks = buildPromptBlocks(probe, { promptMode: 'balanced', promptBudgetChars: 1400 }, {});
      const checks = {
        regions: Boolean(probe.regions['bell square']) && probe.regions['bell square'].parent === 'Old Town',
        rules: probe.rules.some(r => r.kind === 'rule') && probe.rules.some(r => r.kind === 'condition'),
        clocks: probe.clocks.length === 1 && probe.clocks[0].status === 'open',
        offscreen: Boolean(probe.offscreen.jihun),
        prompt: blocks.live.includes('[World Core Live]'),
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
      previewPrompt: async (scopeId = 'global') => buildPromptBlocks(await load(scopeId), settings(), {}),
      analyze: (scopeId = 'global') => runAnalysis(scopeId, { force: true }),
      rebuild: (scopeId = 'global') => rebuild(scopeId),
      clearScope: (scopeId = 'global') => clearScope(scopeId),
      whenIdle: (timeoutMs) => aiQueue.whenIdle(timeoutMs),
      selfCheck
    });
    sdk.services.provide('worldCore', api);
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_WorldCoreAPI = api;

    // ── App (rendered in this plugin's own container) ──
    const resolveAppScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      const scope = await sdk.memory.getScope().catch(() => null);
      return textOf(scope?.scopeId || '') || 'global';
    };
    const row = (left, right = '') => `<div class="ext-app-row"><span>${left}</span><span>${right}</span></div>`;
    const card = (title, items, render, empty) => `<div class="ext-app-card"><h4>${title}</h4>${items.length ? items.map(render).join('') : `<div class="ext-app-sub">${empty}</div>`}</div>`;
    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA World Core',
      subtitle: '지역 · 세계 규칙 · 세력 · 기한 압력',
      icon: '🌍',
      accent: '#34d399',
      order: 30,
      getBadge: async (ctx = {}) => {
        const st = await load(await resolveAppScope(ctx));
        const open = st.clocks.filter(c => c.status === 'open').length;
        return `지역 ${Object.keys(st.regions).length} · 규칙 ${st.rules.filter(r => r.kind === 'rule').length} · 기한 ${open}`;
      },
      render: async (ctx = {}) => {
        const scopeId = await resolveAppScope(ctx);
        const st = await load(scopeId);
        const cfg = settings();
        const regions = Object.values(st.regions).sort((a, b) => b.lastSeen - a.lastSeen);
        const off = Object.values(st.offscreen).sort((a, b) => b.exitedAt - a.exitedAt);
        const mapHtml = `
          <div class="ext-app-kpis">
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">현재 장소</div><div class="ext-app-kpi-val" style="font-size:14px">${escHtml(st.meta.lastLoc || '-')}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">장면 시간</div><div class="ext-app-kpi-val" style="font-size:14px">${escHtml(st.timeline.current || '-')}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">지역</div><div class="ext-app-kpi-val">${regions.length}</div></div>
          </div>
          ${card('🗺 지역', regions.slice(0, 14), r => row(`<strong>${escHtml(r.name)}</strong>${r.parent ? ` <span class="ext-app-sub">(${escHtml(r.parent)})</span>` : ''}`, `${r.visits}회 방문 · T${r.lastSeen}${r.conditions.length ? ` · ${escHtml(r.conditions[r.conditions.length - 1].text)}` : ''}`), '아직 기록된 장소가 없습니다.')}
          ${card('🕰 타임라인', st.timeline.marks.slice().reverse().slice(0, 10), m => row(`T${m.turnIdx}`, escHtml([m.time, m.loc].filter(Boolean).join(' @ '))), '시간 표시가 없습니다.')}
          ${card('🚪 장면 밖 인물', off, o => row(escHtml(o.name), `T${o.exitedAt} 퇴장${o.lastLoc ? ` · ${escHtml(o.lastLoc)}` : ''}`), cfg.offscreenMode === 'off' ? '장면 밖 추적이 꺼져 있습니다.' : '최근 퇴장한 인물이 없습니다.')}`;
        const rules = st.rules.filter(r => r.kind === 'rule').sort((a, b) => b.turnIdx - a.turnIdx);
        const conds = st.rules.filter(r => r.kind === 'condition').sort((a, b) => b.turnIdx - a.turnIdx);
        const facs = Object.values(st.factions).sort((a, b) => b.mentions - a.mentions);
        const preview = buildPromptBlocks(st, cfg, {});
        const rulesHtml = `
          ${card('📜 세계 규칙', rules.slice(0, 12), r => row(`<strong>${escHtml(r.subject)}</strong> ${escHtml(r.text)}`, `T${r.turnIdx} · ×${r.hits}`), '기록된 규칙이 없습니다.')}
          ${card('🌫 환경 상태', conds.slice(0, 10), r => row(`<strong>${escHtml(r.subject)}</strong> ${escHtml(r.text)}`, `T${r.turnIdx}`), '기록된 환경 상태가 없습니다.')}
          ${card('⏳ 기한 압력', st.clocks, c => row(`${escHtml(c.label)}${c.text ? ` — ${escHtml(c.text)}` : ''}`, c.status === 'open' ? `진행 중 · T${c.openedAt}부터` : `해결 T${c.resolvedAt}`), '기한이 걸린 떡밥이 없습니다.')}
          ${card('🏛 세력', facs.slice(0, 10), f => row(`<strong>${escHtml(f.name)}</strong>${f.notes.length ? ` ${escHtml(f.notes[f.notes.length - 1].text)}` : ''}`, `${f.mentions}회 · T${f.lastSeen}`), cfg.trackFactions === false ? '세력 추적이 꺼져 있습니다.' : '감지된 세력이 없습니다.')}
          ${genreLineOf(st) ? `<div class="ext-app-card"><h4>🎭 장르 · 톤</h4><div class="ext-app-sub">${escHtml(genreLineOf(st, 5))}</div></div>` : ''}
          ${st.codex ? `<div class="ext-app-card"><h4>🤖 AI 세계 코덱스 (T${st.codex.turnIdx})</h4>${[st.codex.summary ? row('요약', escHtml(st.codex.summary)) : '', st.codex.laws.length ? row('법칙', escHtml(st.codex.laws.join(' / '))) : '', st.codex.forecast ? row('전망', escHtml(st.codex.forecast)) : '', st.codex.warnings.length ? row('주의', escHtml(st.codex.warnings.join(' / '))) : ''].join('')}</div>` : ''}
          ${preview.archive || preview.live ? `<div class="ext-app-card"><h4>📎 주입 미리보기</h4><pre style="white-space:pre-wrap;font-size:11.5px;margin:0">${escHtml([preview.archive, preview.live].filter(Boolean).join('\n\n'))}</pre></div>` : ''}`;
        const controlsHtml = `
          <div class="ext-app-card">
            <h4>⚙ 제어 · 진단</h4>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
              <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="analyze">🤖 지금 AI 코덱스 정리</button>
              <button type="button" class="ext-app-btn" data-ext-action="rebuild">🔄 장기기억으로 재구축</button>
              <button type="button" class="ext-app-btn" data-ext-action="self-check">🔍 자가 진단</button>
              <button type="button" class="ext-app-btn" data-ext-action="clear-scope">🗑 이 채팅 세계 기록 초기화</button>
            </div>
            <div class="ext-app-sub" style="margin-top:8px">채팅 범위: ${escHtml(scopeId)} · 마지막 턴 T${st.meta.lastTurnIdx} · AI 정리 ${st.meta.aiRuns}회${st.meta.lastAiTurn ? ` (마지막 T${st.meta.lastAiTurn})` : ''}</div>
            ${st.meta.lastError ? `<div class="ext-app-sub" style="margin-top:6px">최근 오류: ${escHtml(st.meta.lastError)}</div>` : ''}
            <div class="ext-app-sub" style="margin-top:6px">설정은 LIBRA 허브의 확장 화면에서 바꿉니다. AI 정리는 본체의 AI 연결(보조 모델 우선)을 사용하며 기본으로 꺼져 있습니다.</div>
          </div>`;
        return {
          headerBadges: [`채팅 ${scopeId}`, `T${st.meta.lastTurnIdx}`, `압력 ${cfg.promptMode || 'balanced'}`],
          tabs: [
            { id: 'map', label: '🗺 지도 · 타임라인', html: mapHtml },
            { id: 'rules', label: '📜 규칙 · 세력 · 기한', html: rulesHtml },
            { id: 'controls', label: '⚙ 제어 · 진단', html: controlsHtml }
          ]
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveAppScope(ctx);
        if (action === 'analyze') {
          try {
            const res = await runAnalysis(scopeId, { force: true });
            return { ok: res?.ok !== false, toast: res?.skipped ? `정리 건너뜀: ${res.skipped}` : `🤖 코덱스 정리 (법칙 ${Number(res?.laws || 0)} · 세력 ${Number(res?.factions || 0)})` };
          } catch (err) {
            await mutate(scopeId, (st) => { st.meta.lastError = String(err?.message || err); }).catch(() => undefined);
            return { ok: false, toast: `정리 실패: ${String(err?.message || err)}` };
          }
        }
        if (action === 'rebuild') {
          const res = await rebuild(scopeId);
          return { ok: true, toast: `🔄 재구축 완료 (${Number(res?.turns || 0)}턴 · 지역 ${Number(res?.regions || 0)})` };
        }
        if (action === 'clear-scope') {
          await clearScope(scopeId);
          return { ok: true, toast: '🗑 이 채팅의 World Core 기록을 지웠습니다.' };
        }
        if (action === 'self-check') {
          const sc = await selfCheck();
          return { ok: sc.ok, refresh: false, toast: sc.ok ? '✅ World Core 정상' : '⚠️ 진단 이상 감지' };
        }
        return { ok: false, refresh: false, toast: `알 수 없는 동작: ${action}` };
      }
    });

    const cleanup = () => {
      stopped = true;
      aiQueue.cancel();
      cache.clear();
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_WorldCoreAPI === api) {
        try { delete globalThis.LIBRA_WorldCoreAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async contributePrompt(turnContext = {}) {
        const cfg = settings();
        if (cfg.enabled === false) return [];
        const st = await load(scopeOf(turnContext));
        const blocks = buildPromptBlocks(st, cfg, turnContext);
        const heavy = cfg.promptMode === 'heavy';
        const out = [];
        if (blocks.archive) out.push({ id: `${PLUGIN_ID}:archive`, tier: 'archive', label: 'worldCoreArchive', priority: heavy ? 'conditional' : 'optional', relevance: 0.6, text: blocks.archive });
        if (blocks.live) out.push({ id: `${PLUGIN_ID}:live`, tier: 'live', label: 'worldCoreLive', priority: cfg.promptMode === 'light' ? 'optional' : 'conditional', relevance: heavy ? 0.72 : 0.64, text: blocks.live });
        return out;
      },
      onTurnAnalyzed: (payload = {}) => handleTurn(payload),
      async onEpisodeConsolidated({ scope, episode } = {}) {
        const cfg = settings();
        if (cfg.enabled === false) return;
        const scopeId = scopeOf({ scope });
        if (episode) await mutate(scopeId, (st) => { ingestEpisode(st, episode, cfg); });
        if (cfg.aiAnalysis === true) aiQueue.schedule(scopeId);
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
  LibraLink.define(manifest, factory, { pluginName: 'libra_world_core' });
})();
