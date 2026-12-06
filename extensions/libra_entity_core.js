//@name libra_entity_core
//@display-name LIBRA Entity Core
//@author rusinus12-droid
//@api 3.0
//@version 2.0.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_entity_core.js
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
   * LIBRA Entity Core (LibraLink extension plugin)
   *
   * Port of the v3 "Libra Entity core" (Entity Core X) sub-plugin onto LIBRA World Manager v4.
   * v3 hooked into the old core runtime (EntityManager, CharacterStateTracker, DMA evidence,
   * Hypa/QnA archives) and kept its own analysis provider keys. Those layers are gone in v4,
   * so this extension rebuilds the character continuity layer on the LibraLink SDK:
   *
   *   1) Entity tracker   per-character state built from the core's L0 turn packets:
   *                       CAST presence, `Name.aspect | value` facts (mood, goals, health ...),
   *                       `A -> B (dimension) | value` relation facts, scene location.
   *   2) Mind branches    v3 desire / fear / wound / mask / bond / fixation keyword registry,
   *                       applied to packet facts and to single-character narration sentences.
   *   3) Voice signature  dialogue quotes attributed to the nearest named speaker
   *                       (register, sentence length, forms of address, samples).
   *   4) AI profile       optional pass through the core's AI connection (sdk.llm, llm:aux):
   *                       core mind, self narrative, psyche, persona mode and continuity locks.
   *                       Runs in the background every `aiInterval` turns, off by default.
   *
   * Prompt routing: stable identity (drives, voice, locks) goes to the archive tier, the live
   * emotional / goal / relation state to the live tier. All settings live in this manifest
   * and are edited in the LIBRA hub. State is per chat (sdk.storage, auto-cloned on chat copy).
   */

  const PLUGIN_ID = 'libra.entity.core';
  const PLUGIN_NAME = 'LIBRA Entity Core';
  const PLUGIN_VERSION = '2.0.0';
  const STATE_KEY = 'state';
  const TURN_ID_MEMORY = 240;
  const LIMITS = Object.freeze({ entities: 60, relations: 120, copresence: 120, branchItems: 5, goals: 5, body: 4, attributes: 16, history: 6, voiceSamples: 6, locks: 6 });

  const manifest = Object.freeze({
    id: PLUGIN_ID,
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '인물 연속성 계층. 턴 패킷으로 인물의 상태·동기·말투·관계를 추적하고, 선택하면 AI 연결로 인물 프로필을 분석합니다.',
    author: 'rusinus12-droid',
    homepage: 'https://github.com/rusinus12-droid/LIBRA_World_Manager',
    order: { bucket: 'normal', priority: 20 },
    capabilities: ['memory:read', 'prompt:archive', 'prompt:live', 'llm:aux', 'storage:scoped', 'ui:slot'],
    allowedIpc: [],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'Entity Core 사용', section: '일반' },
      { key: 'ignoreNames', type: 'string', defaultValue: '', label: '추적하지 않을 이름', description: '쉼표로 구분합니다. 유저 페르소나 이름을 넣으면 인물 목록에서 빠집니다.', section: '일반' },
      { key: 'trackVoice', type: 'boolean', defaultValue: true, label: '대사로 말투 추적', section: '일반' },
      { key: 'promptInjection', type: 'boolean', defaultValue: true, label: '프롬프트에 인물 상태 주입', section: '프롬프트' },
      { key: 'maxPromptEntities', type: 'number', defaultValue: 3, min: 1, max: 8, step: 1, label: '주입할 최대 인물 수', section: '프롬프트' },
      { key: 'promptBudgetChars', type: 'number', defaultValue: 1700, min: 400, max: 5000, step: 50, label: '주입 최대 글자 수', section: '프롬프트' },
      { key: 'recentSceneTurns', type: 'number', defaultValue: 4, min: 1, max: 20, step: 1, label: '장면 인물 판정 범위 (턴)', description: '최근 이 턴 수 안에 등장한 인물을 현재 장면 인물로 봅니다.', section: '프롬프트' },
      { key: 'aiAnalysis', type: 'boolean', defaultValue: false, label: 'AI 연결로 인물 프로필 분석', description: '본체의 AI 연결(보조 모델 우선)로 핵심 심리·자기 서사·연속성 고정점을 분석합니다.', section: 'AI 분석' },
      { key: 'aiInterval', type: 'number', defaultValue: 4, min: 1, max: 30, step: 1, label: '분석 간격 (턴)', section: 'AI 분석' },
      { key: 'aiMaxEntities', type: 'number', defaultValue: 3, min: 1, max: 6, step: 1, label: '한 번에 분석할 인물 수', section: 'AI 분석' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 24 }
  });

  // v3 Entity Core X branch registry (unchanged keywords).
  const BRANCH_REGISTRY = Object.freeze({
    desire: ['want', 'need', 'wish', 'goal', 'desire', '갈망', '원해', '원한다', '원하', '바라', '갖고 싶', '목표', '열망'],
    fear: ['fear', 'afraid', 'avoid', 'worry', 'anxious', '두려', '무서', '불안', '걱정', '피하', '겁', '공포'],
    wound: ['hurt', 'scar', 'trauma', 'loss', 'betray', '상처', '트라우마', '배신', '잃', '후회', '원망'],
    mask: ['mask', 'pretend', 'hide', 'conceal', 'act like', '숨기', '감추', '척', '태연', '연기', '아닌 척'],
    bond: ['bond', 'trust', 'love', 'protect', 'care', 'attach', '신뢰', '믿', '애정', '사랑', '지키', '의지', '질투'],
    fixation: ['obsess', 'cling', 'fixate', 'compulsion', '집착', '매달', '놓지 못', '강박', '미련']
  });
  const BRANCH_ORDER = Object.freeze(['desire', 'fear', 'wound', 'mask', 'bond', 'fixation']);
  // v3 BODY_SIGNATURE_HINTS, narrowed to forms that rarely appear outside body language.
  const BODY_SIGNATURE_HINTS = Object.freeze([
    '숨을', '숨결', '호흡', '한숨', '시선', '눈빛', '눈을', '입술', '턱을', '어깨', '손끝', '손가락', '손을', '주먹', '자세', '발걸음', '미간', '목소리',
    'breath', 'gaze', 'glance', 'lips', 'jaw', 'shoulders', 'fingers', 'fist', 'posture', 'footsteps'
  ]);
  const MOOD_ASPECT_RE = /(감정|기분|정서|심리|태도|표정|mood|emotion|feeling|attitude)/i;
  const GOAL_ASPECT_RE = /(목표|목적|의도|계획|결심|다짐|goal|intent|plan|aim|objective)/i;
  const LOCATION_ASPECT_RE = /(위치|장소|location|place|position)/i;
  const HEALTH_ASPECT_RE = /(부상|상처|건강|체력|컨디션|health|injury|wound|condition)/i;
  const DEFAULT_IGNORED = Object.freeze(['user', 'users', '유저', '사용자', 'system', 'narrator', '내레이터', '나레이터', '모두', '전원', 'everyone', 'all', 'npc']);
  const REL_DIMENSIONS = new Set(['trust', 'affection', 'attraction', 'fear', 'obligation', 'hostility', 'distance', 'cooperation', 'authority', 'dependency', 'knowledge', 'other']);

  const ENTITY_ANALYSIS_SYSTEM = [
    'You are LIBRA Entity Core, the character continuity analyst of LIBRA World Manager.',
    'You read tracked character evidence from long-term roleplay memory and condense each character into a stable continuity profile.',
    'Ground every field in the evidence. Do not invent backstory, secrets or relationships that the evidence does not support.',
    'Never write actions or decisions for the user persona.',
    'Return JSON only, no prose and no markdown, using this schema:',
    '{"entities":[{"name":"exact character name","coreMind":"one-line core motivation","selfNarrative":"how the character sees themself","psyche":"current emotional/psychological state","persona":"current outward mode or mask","desire":"","fear":"","wound":"","mask":"","bond":"","fixation":"","goals":["active goal"],"continuityLocks":["stable fact that must not drift"],"voice":"speech style in one line"}]}',
    'Leave a field as an empty string or empty array when the evidence is silent. Keep each string under 160 characters.'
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
  const axisItems = (packet = {}, axis = 'E') => ensureArray(packet?.axes?.[axis])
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
      assistantText: String(raw?.assistantText ?? raw?.cleanA ?? raw?.rawA ?? ''),
      summary: textOf(raw?.summary ?? packet?.s ?? ''),
      packet: {
        s: textOf(packet?.s || ''),
        loc: textOf(packet?.loc || ''),
        time: textOf(raw?.computedTime?.display || packet?.time || ''),
        cast: uniqueTexts(packet?.cast || [], 12),
        E: axisItems(packet, 'E')
      }
    };
  };

  // ══════════════════════════════════════════════════════════════════════════
  // Entity model
  // ══════════════════════════════════════════════════════════════════════════
  const entityKey = (name) => normalizeKey(name);
  const emptyEntity = (name, turnIdx = 0) => ({
    key: entityKey(name),
    name: textOf(name),
    firstSeen: turnIdx,
    lastSeen: turnIdx,
    mentions: 0,
    location: '',
    mood: '',
    health: '',
    attributes: {},
    goals: [],
    branches: Object.fromEntries(BRANCH_ORDER.map(b => [b, []])),
    body: [],
    voice: { samples: [], formal: 0, casual: 0, chars: 0, count: 0, addressing: {} },
    history: [],
    profile: null,
    locks: []
  });
  const normalizeEntity = (raw = {}) => {
    const base = emptyEntity(raw?.name || '', Number(raw?.firstSeen || 0));
    const out = { ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
    out.key = entityKey(out.name);
    out.attributes = out.attributes && typeof out.attributes === 'object' ? out.attributes : {};
    out.goals = ensureArray(out.goals);
    out.body = ensureArray(out.body);
    out.history = ensureArray(out.history);
    out.locks = uniqueTexts(out.locks, LIMITS.locks);
    out.branches = Object.fromEntries(BRANCH_ORDER.map(b => [b, ensureArray(out.branches?.[b])]));
    const v = out.voice && typeof out.voice === 'object' ? out.voice : {};
    out.voice = { samples: ensureArray(v.samples), formal: Number(v.formal || 0), casual: Number(v.casual || 0), chars: Number(v.chars || 0), count: Number(v.count || 0), addressing: v.addressing && typeof v.addressing === 'object' ? v.addressing : {} };
    out.profile = out.profile && typeof out.profile === 'object' ? out.profile : null;
    return out;
  };
  const emptyState = (scopeId = 'global') => ({
    version: 1,
    scopeId,
    updatedAt: 0,
    entities: {},
    relations: {},
    copresence: {},
    meta: { lastTurnIdx: 0, turnIds: {}, lastCast: [], lastLoc: '', aiRuns: 0, lastAiTurn: 0, lastAiAt: 0, lastError: '' }
  });
  const normalizeState = (raw = {}, scopeId = 'global') => {
    const base = emptyState(scopeId);
    const src = raw && typeof raw === 'object' ? raw : {};
    const entities = {};
    Object.values(src.entities && typeof src.entities === 'object' ? src.entities : {}).forEach((e) => {
      const n = normalizeEntity(e);
      if (n.key) entities[n.key] = n;
    });
    return {
      ...base,
      ...src,
      scopeId,
      entities,
      relations: src.relations && typeof src.relations === 'object' ? src.relations : {},
      copresence: src.copresence && typeof src.copresence === 'object' ? src.copresence : {},
      meta: { ...base.meta, ...(src.meta && typeof src.meta === 'object' ? src.meta : {}), turnIds: { ...(src.meta?.turnIds || {}) }, lastCast: ensureArray(src.meta?.lastCast) }
    };
  };

  const ignoredSetOf = (cfg = {}) => new Set([
    ...DEFAULT_IGNORED,
    ...String(cfg.ignoreNames || '').split(/[,\n]/).map(s => normalizeKey(s)).filter(Boolean)
  ]);
  const isTrackableName = (name, ignored) => {
    const text = textOf(name);
    if (!text || text.length > 40 || /[{}<>]/.test(text)) return false;
    const key = normalizeKey(text);
    return Boolean(key) && !ignored.has(key);
  };
  const ensureEntity = (state, name, turnIdx) => {
    const key = entityKey(name);
    if (!key) return null;
    if (!state.entities[key]) state.entities[key] = emptyEntity(textOf(name), turnIdx);
    const e = state.entities[key];
    e.lastSeen = Math.max(Number(e.lastSeen || 0), turnIdx);
    return e;
  };

  const classifyBranches = (text = '') => {
    const lower = String(text || '').toLowerCase();
    return BRANCH_ORDER.filter(branch => BRANCH_REGISTRY[branch].some(kw => lower.includes(kw)));
  };
  const hasBodySignal = (text = '') => {
    const lower = String(text || '').toLowerCase();
    return BODY_SIGNATURE_HINTS.some(h => lower.includes(h));
  };
  const pushTimed = (list, text, turnIdx, limit, extra = {}) => {
    const value = compactText(text, 160);
    const key = normalizeKey(value);
    if (!key) return list;
    const next = ensureArray(list).filter(item => normalizeKey(item?.text) !== key);
    next.push({ text: value, turnIdx, ...extra });
    next.sort((a, b) => Number(a.turnIdx || 0) - Number(b.turnIdx || 0));
    return next.slice(-limit);
  };
  const addBranchEvidence = (entity, text, turnIdx, weight = 1) => {
    classifyBranches(text).forEach((branch) => {
      entity.branches[branch] = pushTimed(entity.branches[branch], text, turnIdx, LIMITS.branchItems, { weight });
    });
  };

  const parseRelationKey = (key = '') => {
    const m = String(key || '').match(/^([^\n(]+?)\s*(?:->|→)\s*([^(\n]+?)\s*(?:\(([^)]+)\))?\s*$/);
    if (!m) return null;
    const from = textOf(m[1]);
    const to = textOf(m[2]);
    if (!from || !to || from.includes('>') || to.includes('>')) return null;
    const rawDim = textOf(m[3] || 'other').toLowerCase();
    return { from, to, dimension: REL_DIMENSIONS.has(rawDim) ? rawDim : (rawDim ? compactText(rawDim, 24) : 'other') };
  };
  const relationKeyOf = (from, to, dimension) => `${entityKey(from)}->${entityKey(to)}:${dimension}`;
  const upsertRelation = (state, rel, value, turnIdx) => {
    const key = relationKeyOf(rel.from, rel.to, rel.dimension);
    const prev = state.relations[key];
    const text = compactText(value || 'active', 140);
    if (!prev) {
      state.relations[key] = { key, from: rel.from, to: rel.to, dimension: rel.dimension, value: text, turnIdx, history: [{ turnIdx, value: text }] };
      return;
    }
    if (normalizeKey(prev.value) !== normalizeKey(text)) {
      prev.history = [...ensureArray(prev.history), { turnIdx, value: text }].slice(-LIMITS.history);
    }
    prev.value = text;
    prev.turnIdx = Math.max(Number(prev.turnIdx || 0), turnIdx);
  };

  // Splits narration into sentences; Korean narration rarely ends with punctuation inside quotes.
  const sentencesOf = (text = '') => String(text || '')
    .replace(/["“”][^"“”]*["“”]/g, ' ')
    .replace(/([.!?。…])\s+/g, '$1\n')
    .split(/\n+/)
    .map(s => textOf(s))
    .filter(s => s.length >= 4 && s.length <= 260);

  const FORMAL_END_RE = /(요|니다|니까|세요|시죠|십시오)[.!?~…\s]*$/;
  const CASUAL_END_RE = /(해|야|지|어|아|냐|니|래|게|자|군|네|다|라)[.!?~…\s]*$/;
  const ADDRESS_RE = /([\p{L}]{1,8}?)(씨|님|선배|오빠|언니|형|누나|군|양)(?=[\s,.!?~…]|$)/gu;
  const PRONOUN_ADDRESS = ['당신', '자네', '그대', '너'];
  const extractQuotes = (text = '') => {
    const out = [];
    const re = /["“]([^"“”]{2,220})["”]/g;
    let m;
    while ((m = re.exec(String(text || '')))) out.push({ quote: textOf(m[1]), index: m.index });
    return out;
  };
  const speakerFor = (text, index, names = []) => {
    const before = String(text || '').slice(Math.max(0, index - 60), index);
    let best = null;
    let bestPos = -1;
    names.forEach((name) => {
      const pos = before.lastIndexOf(name);
      if (pos > bestPos) { bestPos = pos; best = name; }
    });
    return best;
  };
  const addVoiceSample = (entity, quote, turnIdx) => {
    const v = entity.voice;
    v.count += 1;
    v.chars += quote.length;
    if (FORMAL_END_RE.test(quote)) v.formal += 1;
    else if (CASUAL_END_RE.test(quote)) v.casual += 1;
    let m;
    ADDRESS_RE.lastIndex = 0;
    while ((m = ADDRESS_RE.exec(quote))) {
      const token = `${m[1]}${m[2]}`;
      v.addressing[token] = Number(v.addressing[token] || 0) + 1;
    }
    PRONOUN_ADDRESS.forEach((p) => {
      if (new RegExp(`(^|\\s)${p}(?=[은는이가을를의도에]|\\s|$)`).test(quote)) v.addressing[p] = Number(v.addressing[p] || 0) + 1;
    });
    const addrEntries = Object.entries(v.addressing).sort((a, b) => b[1] - a[1]).slice(0, 8);
    v.addressing = Object.fromEntries(addrEntries);
    v.samples = pushTimed(v.samples, quote, turnIdx, LIMITS.voiceSamples);
  };
  const voiceSummaryOf = (entity) => {
    const v = entity?.voice || {};
    if (!Number(v.count || 0)) return '';
    const avg = v.chars / Math.max(1, v.count);
    const length = avg < 16 ? 'short' : (avg > 44 ? 'long' : 'medium');
    const register = v.formal > v.casual * 1.5 ? 'polite/formal (존댓말)' : (v.casual > v.formal * 1.5 ? 'casual (반말)' : 'mixed register');
    const address = Object.keys(v.addressing || {}).slice(0, 3);
    const sample = ensureArray(v.samples).slice(-1)[0]?.text || '';
    return [`${register}, ${length} lines`, address.length ? `addresses others as ${address.join('/')}` : '', sample ? `e.g. "${compactText(sample, 70)}"` : ''].filter(Boolean).join('; ');
  };

  // Deterministic ingestion of one analyzed turn.
  const ingestTurn = (state, turn, cfg = {}) => {
    const ignored = ignoredSetOf(cfg);
    const t = turn.turnIdx;
    const loc = turn.packet.loc;
    const cast = turn.packet.cast.filter(n => isTrackableName(n, ignored));
    const touched = new Set();

    cast.forEach((name) => {
      const e = ensureEntity(state, name, t);
      if (!e) return;
      e.mentions += 1;
      if (loc) e.location = compactText(loc, 80);
      touched.add(e.key);
    });

    turn.packet.E.forEach(({ key, text }) => {
      const rel = parseRelationKey(key);
      if (rel) {
        const fromOk = isTrackableName(rel.from, ignored);
        const toOk = isTrackableName(rel.to, ignored);
        if (!fromOk && !toOk) return;
        if (fromOk) touched.add(ensureEntity(state, rel.from, t).key);
        if (toOk) touched.add(ensureEntity(state, rel.to, t).key);
        upsertRelation(state, rel, text, t);
        if (fromOk) addBranchEvidence(state.entities[entityKey(rel.from)], `${rel.dimension} ${text}`, t, 0.8);
        return;
      }
      const dot = key.indexOf('.');
      const name = dot > 0 ? key.slice(0, dot).trim() : key.trim();
      const aspect = dot > 0 ? key.slice(dot + 1).trim() : 'status';
      if (!isTrackableName(name, ignored)) return;
      const e = ensureEntity(state, name, t);
      if (!e) return;
      touched.add(e.key);
      const value = text && normalizeKey(text) !== normalizeKey(key) ? text : '';
      if (!value) return;
      e.attributes[aspect] = { value: compactText(value, 160), turnIdx: t };
      if (MOOD_ASPECT_RE.test(aspect)) e.mood = compactText(value, 80);
      if (GOAL_ASPECT_RE.test(aspect)) e.goals = pushTimed(e.goals, value, t, LIMITS.goals);
      if (LOCATION_ASPECT_RE.test(aspect)) e.location = compactText(value, 80);
      if (HEALTH_ASPECT_RE.test(aspect)) e.health = compactText(value, 80);
      addBranchEvidence(e, `${aspect}: ${value}`, t, 1);
      if (hasBodySignal(value)) e.body = pushTimed(e.body, value, t, LIMITS.body);
    });

    // Narration sentences that name exactly one tracked character are that character's evidence.
    const names = Object.values(state.entities).map(e => e.name).filter(Boolean);
    if (names.length) {
      const perEntity = new Map();
      sentencesOf(turn.assistantText).slice(0, 60).forEach((sentence) => {
        const hits = names.filter(n => sentence.includes(n));
        if (hits.length !== 1) return;
        const e = state.entities[entityKey(hits[0])];
        const used = perEntity.get(e.key) || 0;
        if (used >= 3) return;
        const branches = classifyBranches(sentence);
        const body = hasBodySignal(sentence);
        if (!branches.length && !body) return;
        perEntity.set(e.key, used + 1);
        if (branches.length) addBranchEvidence(e, sentence, t, 0.5);
        if (body) e.body = pushTimed(e.body, sentence, t, LIMITS.body);
        touched.add(e.key);
      });
      if (cfg.trackVoice !== false) {
        extractQuotes(turn.assistantText).forEach(({ quote, index }) => {
          let speaker = speakerFor(turn.assistantText, index, names);
          if (!speaker && cast.length === 1) speaker = cast[0];
          const e = speaker ? state.entities[entityKey(speaker)] : null;
          if (e) addVoiceSample(e, quote, t);
        });
      }
    }

    touched.forEach((key) => {
      const e = state.entities[key];
      if (!e) return;
      const entry = { turnIdx: t, location: e.location || '', mood: e.mood || '' };
      e.history = [...ensureArray(e.history).filter(h => Number(h.turnIdx) !== t), entry].sort((a, b) => a.turnIdx - b.turnIdx).slice(-LIMITS.history);
      const attrs = Object.entries(e.attributes).sort((a, b) => Number(b[1]?.turnIdx || 0) - Number(a[1]?.turnIdx || 0));
      if (attrs.length > LIMITS.attributes) e.attributes = Object.fromEntries(attrs.slice(0, LIMITS.attributes));
    });

    const castKeys = cast.map(entityKey).filter(Boolean).slice(0, 6);
    for (let i = 0; i < castKeys.length; i += 1) {
      for (let j = i + 1; j < castKeys.length; j += 1) {
        const [a, b] = [castKeys[i], castKeys[j]].sort();
        const key = `${a}|${b}`;
        const row = state.copresence[key] || { a, b, count: 0, lastTurn: 0 };
        row.count += 1;
        row.lastTurn = t;
        state.copresence[key] = row;
      }
    }

    trimState(state);
    state.meta.lastTurnIdx = Math.max(Number(state.meta.lastTurnIdx || 0), t);
    if (cast.length) state.meta.lastCast = cast.slice(0, 8);
    if (loc) state.meta.lastLoc = compactText(loc, 80);
    rememberTurnId(state.meta, t, turn.id);
    return touched.size;
  };
  const trimState = (state) => {
    const ents = Object.values(state.entities);
    if (ents.length > LIMITS.entities) {
      ents.sort((a, b) => (Number(b.lastSeen || 0) - Number(a.lastSeen || 0)) || (Number(b.mentions || 0) - Number(a.mentions || 0)));
      state.entities = Object.fromEntries(ents.slice(0, LIMITS.entities).map(e => [e.key, e]));
    }
    const rels = Object.values(state.relations);
    if (rels.length > LIMITS.relations) {
      rels.sort((a, b) => Number(b.turnIdx || 0) - Number(a.turnIdx || 0));
      state.relations = Object.fromEntries(rels.slice(0, LIMITS.relations).map(r => [r.key, r]));
    }
    const co = Object.entries(state.copresence);
    if (co.length > LIMITS.copresence) {
      co.sort((a, b) => Number(b[1].lastTurn || 0) - Number(a[1].lastTurn || 0));
      state.copresence = Object.fromEntries(co.slice(0, LIMITS.copresence));
    }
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
  const latestOf = (list = []) => ensureArray(list).slice().sort((a, b) => Number(b.turnIdx || 0) - Number(a.turnIdx || 0))[0] || null;
  const branchLineOf = (entity) => {
    const p = entity.profile || {};
    const parts = BRANCH_ORDER.map((b) => {
      const text = textOf(p[b] || '') || textOf(latestOf(entity.branches[b])?.text || '');
      return text ? `${b}=${compactText(text, 90)}` : '';
    }).filter(Boolean);
    return parts.join('; ');
  };
  const relationsFrom = (state, entity, limit = 3) => Object.values(state.relations)
    .filter(r => entityKey(r.from) === entity.key || entityKey(r.to) === entity.key)
    .sort((a, b) => Number(b.turnIdx || 0) - Number(a.turnIdx || 0))
    .slice(0, limit);
  const copresenceOf = (state, entity, limit = 2) => Object.values(state.copresence)
    .filter(r => r.a === entity.key || r.b === entity.key)
    .sort((a, b) => (b.count - a.count) || (b.lastTurn - a.lastTurn))
    .slice(0, limit)
    .map((r) => {
      const other = state.entities[r.a === entity.key ? r.b : r.a];
      return other ? `${other.name} (${r.count} scenes together)` : '';
    })
    .filter(Boolean);

  const selectFocusEntities = (state, cfg = {}, userText = '') => {
    const ents = Object.values(state.entities);
    if (!ents.length) return [];
    const last = Number(state.meta.lastTurnIdx || 0);
    const window = Math.max(1, Number(cfg.recentSceneTurns || 4));
    const lastCast = new Set(ensureArray(state.meta.lastCast).map(entityKey));
    const input = String(userText || '');
    const scored = ents.map((e) => {
      const inScene = Number(e.lastSeen || 0) >= last - window + 1;
      const mentioned = Boolean(e.name) && input.includes(e.name);
      const score = (mentioned ? 4 : 0) + (lastCast.has(e.key) ? 2 : 0) + (inScene ? 3 : 0) + Math.log2(1 + Number(e.mentions || 0)) * 0.5 + (e.profile ? 0.5 : 0);
      return { e, score, relevant: inScene || mentioned };
    });
    const relevant = scored.filter(s => s.relevant);
    const pool = relevant.length ? relevant : scored;
    return pool.sort((a, b) => (b.score - a.score) || (Number(b.e.lastSeen || 0) - Number(a.e.lastSeen || 0)))
      .slice(0, Math.max(1, Number(cfg.maxPromptEntities || 3)))
      .map(s => s.e);
  };

  const archiveRowOf = (state, e) => {
    const p = e.profile || {};
    const voice = textOf(p.voice || '') || voiceSummaryOf(e);
    const locks = uniqueTexts([...ensureArray(p.continuityLocks), ...e.locks], 4);
    const lines = [
      `Name: ${e.name}`,
      p.coreMind ? `Core Mind: ${compactText(p.coreMind, 160)}` : '',
      branchLineOf(e) ? `Desire/Fear/Wound/Mask/Bond/Fixation: ${branchLineOf(e)}` : '',
      p.selfNarrative ? `Self Narrative: ${compactText(p.selfNarrative, 160)}` : '',
      voice ? `Voice Signature: ${voice}` : '',
      locks.length ? `Continuity Locks: ${locks.map(l => compactText(l, 100)).join('; ')}` : ''
    ].filter(Boolean);
    return lines.length > 1 ? lines.join('\n') : '';
  };
  const liveRowOf = (state, e) => {
    const p = e.profile || {};
    const stateBits = [
      e.location ? `location=${e.location}` : '',
      e.mood ? `mood=${e.mood}` : '',
      e.health ? `condition=${e.health}` : ''
    ].filter(Boolean);
    const goals = uniqueTexts([...ensureArray(e.goals).slice().reverse().map(g => g.text), ...ensureArray(p.goals)], 3);
    const rels = relationsFrom(state, e).map(r => `${r.from} -> ${r.to} (${r.dimension}): ${r.value}`);
    const co = rels.length ? [] : copresenceOf(state, e);
    const body = latestOf(e.body)?.text || '';
    // Only state changes are worth a trail: collapse consecutive identical location/mood entries.
    const recent = ensureArray(e.history)
      .map(h => ({ t: h.turnIdx, s: [h.location, h.mood].filter(Boolean).join(', ') || '-' }))
      .filter((h, i, arr) => i === 0 || h.s !== arr[i - 1].s)
      .slice(-3)
      .map(h => `T${h.t}: ${h.s}`);
    const lines = [
      `Name: ${e.name}`,
      stateBits.length ? `Current State: ${stateBits.join('; ')}` : '',
      p.psyche ? `Current Psyche: ${compactText(p.psyche, 140)}` : '',
      goals.length ? `Goal Layers: ${goals.map(g => compactText(g, 90)).join('; ')}` : '',
      rels.length ? `Relation Focus: ${rels.join('; ')}` : (co.length ? `Often With: ${co.join('; ')}` : ''),
      body ? `Active Body Signal: ${compactText(body, 120)}` : '',
      p.persona ? `Current Persona Mode: ${compactText(p.persona, 100)}` : '',
      recent.length > 1 ? `Recent States: ${recent.join(' → ')}` : ''
    ].filter(Boolean);
    return lines.length > 1 ? lines.join('\n') : '';
  };
  const fitBlocks = (header, rows, maxChars) => {
    const picked = [];
    let used = header.length;
    for (const row of rows) {
      if (!row) continue;
      if (used + row.length + 2 > maxChars) {
        if (!picked.length) picked.push(compactText(row, Math.max(80, maxChars - used - 2)));
        break;
      }
      picked.push(row);
      used += row.length + 2;
    }
    return picked.length ? `${header}\n\n${picked.join('\n\n')}` : '';
  };
  const buildPromptBlocks = (state, cfg = {}, userText = '') => {
    const focus = selectFocusEntities(state, cfg, userText);
    if (!focus.length) return { archive: '', live: '', focus: [] };
    const budget = Math.max(400, Number(cfg.promptBudgetChars || 1700));
    const archive = fitBlocks('[Entity Core Archive]\nUse as stable identity and locked continuity traits.', focus.map(e => archiveRowOf(state, e)), Math.floor(budget * 0.45));
    const live = fitBlocks('[Entity Core Live]\nDynamic emotional, goal, relation, and scene state. Current user input outranks this block.', focus.map(e => liveRowOf(state, e)), Math.floor(budget * 0.55));
    return { archive, live, focus: focus.map(e => e.name) };
  };

  // ══════════════════════════════════════════════════════════════════════════
  // AI profile pass
  // ══════════════════════════════════════════════════════════════════════════
  const evidenceOf = (state, e, turns = []) => {
    const mentions = ensureArray(turns)
      .filter(t => t.summary && (t.packet.cast.includes(e.name) || t.summary.includes(e.name)))
      .slice(-8)
      .map(t => `T${t.turnIdx}: ${compactText(t.summary, 180)}`);
    const attrs = Object.entries(e.attributes).slice(0, 10).map(([k, v]) => `${k}: ${compactText(v?.value, 120)}`);
    const branches = BRANCH_ORDER.map(b => ensureArray(e.branches[b]).length ? `${b}: ${ensureArray(e.branches[b]).slice(-2).map(x => compactText(x.text, 90)).join(' / ')}` : '').filter(Boolean);
    const rels = relationsFrom(state, e, 5).map(r => `${r.from} -> ${r.to} (${r.dimension}): ${r.value}`);
    return [
      `## ${e.name}`,
      `Seen: T${e.firstSeen}–T${e.lastSeen}, ${e.mentions} scene(s)${e.location ? `, last at ${e.location}` : ''}`,
      attrs.length ? `Facts:\n- ${attrs.join('\n- ')}` : '',
      branches.length ? `Drive evidence:\n- ${branches.join('\n- ')}` : '',
      rels.length ? `Relations:\n- ${rels.join('\n- ')}` : '',
      ensureArray(e.voice.samples).length ? `Dialogue samples:\n- ${ensureArray(e.voice.samples).slice(-3).map(s => `"${compactText(s.text, 100)}"`).join('\n- ')}` : '',
      mentions.length ? `Memory:\n- ${mentions.join('\n- ')}` : '',
      e.profile ? `Previous profile (T${e.profile.turnIdx}): core=${compactText(e.profile.coreMind, 100)}; psyche=${compactText(e.profile.psyche, 100)}` : ''
    ].filter(Boolean).join('\n');
  };
  const PROFILE_FIELDS = ['coreMind', 'selfNarrative', 'psyche', 'persona', 'voice', ...BRANCH_ORDER];
  const applyProfiles = (state, parsed, turnIdx) => {
    const list = ensureArray(parsed?.entities || parsed?.characters);
    let applied = 0;
    list.forEach((raw) => {
      const e = state.entities[entityKey(raw?.name)];
      if (!e) return;
      const profile = { turnIdx, at: now(), source: 'ai' };
      PROFILE_FIELDS.forEach((f) => { profile[f] = compactText(raw?.[f] || '', 180); });
      profile.goals = uniqueTexts(ensureArray(raw?.goals).map(g => compactText(g, 140)), 4);
      profile.continuityLocks = uniqueTexts(ensureArray(raw?.continuityLocks).map(g => compactText(g, 140)), LIMITS.locks);
      e.profile = profile;
      e.locks = uniqueTexts([...profile.continuityLocks, ...e.locks], LIMITS.locks);
      applied += 1;
    });
    return applied;
  };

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

    // Re-derive tracked state from the core's active turns; AI profiles and locks survive.
    const rebuild = async (scopeId) => {
      const turns = await sdk.memory.getTurns({ scopeId, limit: 400 }).catch(() => []);
      const cfg = settings();
      return mutate(scopeId, (state) => {
        const keep = new Map(Object.values(state.entities).map(e => [e.key, { profile: e.profile, locks: e.locks }]));
        const meta = state.meta;
        const fresh = emptyState(scopeId);
        fresh.meta = { ...fresh.meta, aiRuns: meta.aiRuns, lastAiTurn: meta.lastAiTurn, lastAiAt: meta.lastAiAt };
        Object.assign(state, fresh);
        ensureArray(turns).map(turnViewOf).sort((a, b) => a.turnIdx - b.turnIdx).forEach(t => ingestTurn(state, t, cfg));
        Object.values(state.entities).forEach((e) => {
          const prev = keep.get(e.key);
          if (prev) { e.profile = prev.profile || null; e.locks = uniqueTexts(prev.locks, LIMITS.locks); }
        });
        return { ok: true, scopeId, turns: ensureArray(turns).length, entities: Object.keys(state.entities).length };
      });
    };

    const runAnalysis = async (scopeId, opts = {}) => {
      const cfg = settings();
      if (stopped || cfg.enabled === false) return { ok: false, reason: 'disabled' };
      if (!opts.force && cfg.aiAnalysis !== true) return { ok: true, skipped: 'ai-off' };
      const before = await load(scopeId);
      const interval = Math.max(1, Number(cfg.aiInterval || 4));
      if (!opts.force && before.meta.lastAiAt && (before.meta.lastTurnIdx - before.meta.lastAiTurn) < interval) return { ok: true, skipped: 'interval' };
      const focus = selectFocusEntities(before, { ...cfg, maxPromptEntities: cfg.aiMaxEntities || 3 }, '');
      if (!focus.length) return { ok: true, skipped: 'no-entities' };
      const turns = (await sdk.memory.getTurns({ scopeId, limit: 24 }).catch(() => [])).map(turnViewOf);
      const user = [
        `Turn: ${before.meta.lastTurnIdx}`,
        before.meta.lastLoc ? `Current Scene: ${before.meta.lastLoc}` : '',
        `Characters to profile: ${focus.map(e => e.name).join(', ')}`,
        focus.map(e => evidenceOf(before, e, turns)).join('\n\n')
      ].filter(Boolean).join('\n\n');
      const res = await sdk.llm.call(ENTITY_ANALYSIS_SYSTEM, user, { maxTokens: 1400, label: 'entity-core:profile', domain: 'entityCore' });
      const parsed = parseLooseJson(res?.content ?? res?.text ?? res);
      if (!parsed) throw new Error('profile: model did not return JSON');
      return mutate(scopeId, (st) => {
        const applied = applyProfiles(st, parsed, st.meta.lastTurnIdx);
        st.meta.aiRuns += 1;
        st.meta.lastAiTurn = st.meta.lastTurnIdx;
        st.meta.lastAiAt = now();
        st.meta.lastError = applied ? '' : 'profile: no tracked character matched the model output';
        return { ok: true, applied, entities: focus.map(e => e.name) };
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
      ingestTurn(probe, turnViewOf({
        id: 'probe', turnIdx: 1,
        cleanA: 'Eris raised the candle. "We open the gate before midnight," she said, fear in her eyes.',
        packet: { s: 'probe', loc: 'Bell Square', cast: ['Eris'], axes: { E: [{ key: 'Eris.mood', text: 'determined' }, { key: 'Eris -> Jihun (trust)', text: 'relies on him' }] } }
      }), settings());
      const blocks = buildPromptBlocks(probe, { maxPromptEntities: 2, promptBudgetChars: 1200, recentSceneTurns: 4 }, '');
      const checks = {
        ingest: Boolean(probe.entities.eris) && probe.entities.eris.mood === 'determined',
        relations: Object.keys(probe.relations).length === 1,
        prompt: blocks.archive.includes('[Entity Core Archive]') && blocks.live.includes('[Entity Core Live]'),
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
      getEntity: async (scopeId = 'global', name = '') => cloneValue((await load(scopeId)).entities[entityKey(name)] || null, null),
      previewPrompt: async (scopeId = 'global', userText = '') => buildPromptBlocks(await load(scopeId), settings(), userText),
      analyze: (scopeId = 'global') => runAnalysis(scopeId, { force: true }),
      rebuild: (scopeId = 'global') => rebuild(scopeId),
      clearScope: (scopeId = 'global') => clearScope(scopeId),
      whenIdle: (timeoutMs) => aiQueue.whenIdle(timeoutMs),
      selfCheck
    });
    sdk.services.provide('entityCore', api);
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_EntityCoreAPI = api;

    // ── App (rendered in this plugin's own container) ──
    const resolveAppScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      const scope = await sdk.memory.getScope().catch(() => null);
      return textOf(scope?.scopeId || '') || 'global';
    };
    const row = (left, right = '') => `<div class="ext-app-row"><span>${left}</span><span>${right}</span></div>`;
    const entityCard = (state, e) => {
      const p = e.profile || {};
      const rels = relationsFrom(state, e, 4);
      return `<div class="ext-app-card">
        <h4>🧠 ${escHtml(e.name)} <span class="ext-app-sub">T${e.firstSeen}–T${e.lastSeen} · ${e.mentions}회 등장${p.source === 'ai' ? ` · AI 프로필 T${p.turnIdx}` : ''}</span></h4>
        ${row('위치 · 기분', escHtml([e.location, e.mood, e.health].filter(Boolean).join(' · ') || '-'))}
        ${p.coreMind ? row('핵심 심리', escHtml(p.coreMind)) : ''}
        ${branchLineOf(e) ? row('동기 가지', escHtml(branchLineOf(e))) : ''}
        ${ensureArray(e.goals).length ? row('목표', escHtml(ensureArray(e.goals).map(g => g.text).join(' / '))) : ''}
        ${voiceSummaryOf(e) || p.voice ? row('말투', escHtml(p.voice || voiceSummaryOf(e))) : ''}
        ${rels.length ? row('관계', escHtml(rels.map(r => `${r.from}→${r.to} (${r.dimension}): ${r.value}`).join(' / '))) : ''}
        ${e.locks.length ? row('연속성 고정점', escHtml(e.locks.join(' / '))) : ''}
      </div>`;
    };
    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Entity Core',
      subtitle: '인물 상태 · 동기 · 말투 · 관계',
      icon: '👥',
      accent: '#38bdf8',
      order: 20,
      getBadge: async (ctx = {}) => {
        const st = await load(await resolveAppScope(ctx));
        return `인물 ${Object.keys(st.entities).length} · 관계 ${Object.keys(st.relations).length}`;
      },
      render: async (ctx = {}) => {
        const scopeId = await resolveAppScope(ctx);
        const st = await load(scopeId);
        const cfg = settings();
        const ents = Object.values(st.entities).sort((a, b) => (b.lastSeen - a.lastSeen) || (b.mentions - a.mentions));
        const focus = new Set(selectFocusEntities(st, cfg, '').map(e => e.key));
        const preview = buildPromptBlocks(st, cfg, '');
        const entitiesHtml = `
          <div class="ext-app-kpis">
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">추적 인물</div><div class="ext-app-kpi-val">${ents.length}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">현재 장면</div><div class="ext-app-kpi-val">${focus.size}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">AI 프로필</div><div class="ext-app-kpi-val">${ents.filter(e => e.profile).length}</div></div>
          </div>
          ${ents.length ? ents.slice(0, 12).map(e => entityCard(st, e)).join('') : '<div class="ext-app-card"><div class="ext-app-sub">아직 추적한 인물이 없습니다. 장기기억이 턴을 요약하면 자동으로 채워집니다.</div></div>'}`;
        const rels = Object.values(st.relations).sort((a, b) => b.turnIdx - a.turnIdx);
        const co = Object.values(st.copresence).sort((a, b) => b.count - a.count);
        const relationsHtml = `
          <div class="ext-app-card"><h4>🤝 관계 (턴 패킷)</h4>
            ${rels.length ? rels.slice(0, 24).map(r => row(`${escHtml(r.from)} → ${escHtml(r.to)} <span class="ext-app-sub">(${escHtml(r.dimension)})</span>`, `${escHtml(r.value)} · T${r.turnIdx}`)).join('') : '<div class="ext-app-sub">기록된 관계가 없습니다.</div>'}
          </div>
          <div class="ext-app-card"><h4>👥 함께 등장</h4>
            ${co.length ? co.slice(0, 16).map(r => row(`${escHtml(st.entities[r.a]?.name || r.a)} · ${escHtml(st.entities[r.b]?.name || r.b)}`, `${r.count}장면 · 마지막 T${r.lastTurn}`)).join('') : '<div class="ext-app-sub">아직 없습니다.</div>'}
          </div>
          ${preview.archive || preview.live ? `<div class="ext-app-card"><h4>📎 주입 미리보기</h4><pre style="white-space:pre-wrap;font-size:11.5px;margin:0">${escHtml([preview.archive, preview.live].filter(Boolean).join('\n\n'))}</pre></div>` : ''}`;
        const controlsHtml = `
          <div class="ext-app-card">
            <h4>⚙ 제어 · 진단</h4>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
              <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="analyze">🧠 지금 AI 분석</button>
              <button type="button" class="ext-app-btn" data-ext-action="rebuild">🔄 장기기억으로 재구축</button>
              <button type="button" class="ext-app-btn" data-ext-action="self-check">🔍 자가 진단</button>
              <button type="button" class="ext-app-btn" data-ext-action="clear-scope">🗑 이 채팅 인물 기록 초기화</button>
            </div>
            <div class="ext-app-sub" style="margin-top:8px">채팅 범위: ${escHtml(scopeId)} · 마지막 턴 T${st.meta.lastTurnIdx} · AI 분석 ${st.meta.aiRuns}회${st.meta.lastAiTurn ? ` (마지막 T${st.meta.lastAiTurn})` : ''}</div>
            ${st.meta.lastError ? `<div class="ext-app-sub" style="margin-top:6px">최근 오류: ${escHtml(st.meta.lastError)}</div>` : ''}
            <div class="ext-app-sub" style="margin-top:6px">설정은 LIBRA 허브의 확장 화면에서 바꿉니다. AI 분석은 본체의 AI 연결(보조 모델 우선)을 사용하며 기본으로 꺼져 있습니다.</div>
          </div>`;
        return {
          headerBadges: [`채팅 ${scopeId}`, `T${st.meta.lastTurnIdx}`, cfg.aiAnalysis === true ? 'AI 분석 켜짐' : '결정론'],
          tabs: [
            { id: 'entities', label: '🧠 인물', html: entitiesHtml },
            { id: 'relations', label: '🤝 관계', html: relationsHtml },
            { id: 'controls', label: '⚙ 제어 · 진단', html: controlsHtml }
          ]
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveAppScope(ctx);
        if (action === 'analyze') {
          try {
            const res = await runAnalysis(scopeId, { force: true });
            return { ok: res?.ok !== false, toast: res?.skipped ? `분석 건너뜀: ${res.skipped}` : `🧠 인물 ${Number(res?.applied || 0)}명 분석` };
          } catch (err) {
            await mutate(scopeId, (st) => { st.meta.lastError = String(err?.message || err); }).catch(() => undefined);
            return { ok: false, toast: `분석 실패: ${String(err?.message || err)}` };
          }
        }
        if (action === 'rebuild') {
          const res = await rebuild(scopeId);
          return { ok: true, toast: `🔄 재구축 완료 (${Number(res?.turns || 0)}턴 · 인물 ${Number(res?.entities || 0)})` };
        }
        if (action === 'clear-scope') {
          await clearScope(scopeId);
          return { ok: true, toast: '🗑 이 채팅의 Entity Core 기록을 지웠습니다.' };
        }
        if (action === 'self-check') {
          const sc = await selfCheck();
          return { ok: sc.ok, refresh: false, toast: sc.ok ? '✅ Entity Core 정상' : '⚠️ 진단 이상 감지' };
        }
        return { ok: false, refresh: false, toast: `알 수 없는 동작: ${action}` };
      }
    });

    const cleanup = () => {
      stopped = true;
      aiQueue.cancel();
      cache.clear();
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_EntityCoreAPI === api) {
        try { delete globalThis.LIBRA_EntityCoreAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async contributePrompt(turnContext = {}) {
        const cfg = settings();
        if (cfg.enabled === false || cfg.promptInjection === false) return [];
        const st = await load(scopeOf(turnContext));
        const blocks = buildPromptBlocks(st, cfg, turnContext?.userText || '');
        const out = [];
        if (blocks.archive) out.push({ id: `${PLUGIN_ID}:archive`, tier: 'archive', label: 'entityCoreArchive', priority: 'required', relevance: 0.9, weightBoost: 0.1, text: blocks.archive });
        if (blocks.live) out.push({ id: `${PLUGIN_ID}:live`, tier: 'live', label: 'entityCoreLive', priority: 'required', relevance: 0.86, weightBoost: 0.08, text: blocks.live });
        return out;
      },
      onTurnAnalyzed: (payload = {}) => handleTurn(payload),
      onEpisodeConsolidated({ scope } = {}) {
        if (settings().aiAnalysis === true) aiQueue.schedule(scopeOf({ scope }));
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
  LibraLink.define(manifest, factory, { pluginName: 'libra_entity_core' });
})();
