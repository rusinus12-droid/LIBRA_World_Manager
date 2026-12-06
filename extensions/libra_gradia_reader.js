//@name libra_gradia_reader
//@display-name LIBRA Gradia Reader
//@author rusinus12-droid
//@api 3.0
//@version 2.0.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_gradia_reader.js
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
   * LIBRA Gradia Reader (LibraLink extension plugin)
   *
   * Extracted & slimmed from GRADIA's "이 채팅 판독" (6 Reading Domains + Per-Chat
   * Cards/Gauges + Scene Variance). Zero LLM calls: purely deterministic, seeded
   * turn analysis over LIBRA's DB-Direct Memory & ContinuityState.
   *
   * 6 Domains:
   * 1) previous   : 기억 · PREVIOUS 가드레일 (continuity locks, carryover, sceneVariance)
   * 2) state      : 몸 상태 · 수면 게이지 (illness, injury, menstruation, contraception, sleep depth 0..200)
   * 3) world      : 세계 · 장면 밖 움직임 (pursuit, deadlines, inquiries, dispatches, travel, rumors)
   * 4) intimacy   : 정사 · 쾌락/피임 게이지 (climax, ejaculation, lubrication, excitement, barrier, position)
   * 5) relsim     : 연애 · 억결 · 관계 시뮬레이터 (9 acts, seeded roll/verdict, bond stages, active sessions)
   * 6) dialogue   : 화술 · 대화 스캔 (repeated endings, ellipsis crutches, cadence check)
   */

  const PLUGIN_ID = 'libra.gradia.reader';
  const PLUGIN_NAME = 'Libra Gradia Reader';
  const PLUGIN_VERSION = '2.0.0';

  const manifest = Object.freeze({
    id: PLUGIN_ID,
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '장기기억을 6대 도메인으로 판독하는 결정론적 채팅 판독기 (AI 호출 없음).',
    author: 'rusinus12-droid',
    homepage: 'https://github.com/rusinus12-droid/LIBRA_World_Manager',
    order: { bucket: 'normal', priority: 40 },
    capabilities: [
      'memory:read',
      'memory:query',
      'prompt:archive',
      'prompt:live',
      'storage:scoped',
      'ipc:send',
      'ipc:receive',
      'ui:slot'
    ],
    allowedIpc: [],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'Enable Gradia Reader' },
      { key: 'enablePrevious', type: 'boolean', defaultValue: true, label: '기억 · PREVIOUS 가드레일' },
      { key: 'enableBodyState', type: 'boolean', defaultValue: true, label: '몸 상태 · 수면 게이지' },
      { key: 'enableWorldDynamics', type: 'boolean', defaultValue: true, label: '세계 · 장면 밖 움직임' },
      { key: 'enableIntimacy', type: 'boolean', defaultValue: true, label: '정사 · 게이지' },
      { key: 'enableRelSim', type: 'boolean', defaultValue: true, label: '연애 · 억결 · 관계 시뮬레이터' },
      { key: 'enableDialogue', type: 'boolean', defaultValue: true, label: '화술 · 대화 스캔' },
      { key: 'sceneVariance', type: 'string', defaultValue: 'low', label: '장면 변수 강도 (off|low|medium|high)' }
    ],
    storage: {
      scopeMode: 'per-chat',
      copyStrategy: 'auto-clone',
      maxChats: 24
    }
  });

  // ── Shared Text, Korean Postposition & Deterministic Hash Helpers ───────────

  const compact = (value, max = 220) => {
    const cleaned = String(value || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) return '';
    return cleaned.length <= max ? cleaned : `${cleaned.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
  };

  const escHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const clamp = (n, min, max, fallback = min) => {
    const v = Number(n);
    return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  };

  const fnv1a32 = (input = '') => {
    const str = String(input || '');
    let hash = 0x811c9dc5;
    for (let i = 0; i < str.length; i += 1) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
  };

  const seededRoll = (seedStr = '') => fnv1a32(seedStr) % 100;

  const koJosa = (word = '', pair = '이/가') => {
    const text = String(word || '').trim();
    const [withBatchim, withoutBatchim] = String(pair || '이/가').split('/');
    if (!text) return withBatchim || '';
    const last = text.charCodeAt(text.length - 1);
    let hasBatchim = false;
    if (last >= 0xac00 && last <= 0xd7a3) {
      hasBatchim = ((last - 0xac00) % 28) !== 0;
    } else if (/[013678lmnpqr]/i.test(text[text.length - 1])) {
      hasBatchim = true;
    }
    if (pair === '으로/로' && hasBatchim && last >= 0xac00 && last <= 0xd7a3 && ((last - 0xac00) % 28) === 8) {
      hasBatchim = false;
    }
    return `${text}${hasBatchim ? (withBatchim || '') : (withoutBatchim || '')}`;
  };

  const resolveScopeKey = (ctx = null) => {
    if (typeof ctx === 'string' && ctx.trim()) {
      const s = ctx.trim();
      const parts = s.split('::');
      return parts.length > 1 ? (parts[parts.length - 1] || s) : s;
    }
    const cid = String(
      ctx?.canonicalScope?.chatId
      || ctx?.chat?.id
      || ctx?.chatId
      || ctx?.scope?.chatId
      || ''
    ).trim();
    if (cid) return cid;
    const raw = String(
      ctx?.scope?.rawScopeId
      || ctx?.scope?.scopeId
      || ctx?.scopeId
      || ''
    ).trim();
    if (raw) {
      const parts = raw.split('::');
      return parts.length > 1 ? (parts[parts.length - 1] || raw) : raw;
    }
    try {
      const activeChat = String(globalThis?.LIBRA?.MemoryState?._activeChatId || '').trim();
      if (activeChat) return activeChat;
    } catch (_) {}
    return 'global';
  };

  // ── Ported GRADIA Domain Constants ─────────────────────────────────────────

  const SCENE_VARIANCE_POOLS = Object.freeze({
    inner: Object.freeze([
      '말하지 않고 삼킨 본심이 행동의 미세한 망설임으로 드러난다',
      '이전 약속의 무게가 표정과 호흡의 간격에 잠시 스친다',
      '감정을 감추려다 오히려 시선이나 손끝의 긴장이 도드라진다'
    ]),
    initiative: Object.freeze([
      '상대가 대답 대신 예상 밖의 역질문이나 작은 제안으로 주도권을 잡는다',
      '잠깐의 침묵을 깨고 상대가 먼저 거리·화제를 바꾸며 흐름을 연다',
      '설명보다 먼저 구체적인 행동 하나로 의도를 보여준다'
    ]),
    world: Object.freeze([
      '주변 소음·날씨·시각 변화 등 현장 배경이 대화의 긴장을 건드린다',
      '장면 밖에서 이어진 소식이나 제3자의 흔적이 대화 끝에 걸려든다',
      '공간 안의 사물이나 통로가 다음 선택지를 자연스럽게 암시한다'
    ]),
    protagonist: Object.freeze([
      '주인공의 직전 말이나 태도에 대한 상대의 즉각적인 온도 차가 나타난다',
      '유저의 선택 여지를 남기면서도 상대의 기대감이 분명히 전달된다'
    ])
  });
  const SCENE_VARIANCE_LABELS = Object.freeze({
    inner: '내면',
    initiative: '주도',
    world: '세계',
    protagonist: '주인공'
  });

  const BODY_STATE_ILLNESS = Object.freeze({
    cold: Object.freeze({ label: '감기', days: [7, 10], pattern: /감기|콧물|cold\b/i, signs: '콧물·인후통·피로' }),
    flu: Object.freeze({ label: '독감', days: [5, 7], pattern: /독감|인플루엔자|influenza|\bflu\b/i, signs: '고열·몸살·극심한 피로' }),
    fever: Object.freeze({ label: '발열', days: [2, 4], pattern: /열이|발열|고열|미열|fever/i, signs: '열감·오한·무기력' }),
    stomach: Object.freeze({ label: '장염·식중독', days: [1, 3], pattern: /장염|식중독|배탈|구토|설사|food poisoning|stomach bug/i, signs: '메스꺼움·복통·식욕 저하' }),
    migraine: Object.freeze({ label: '편두통', days: [1, 1], pattern: /편두통|migraine/i, signs: '빛·소음 과민, 휴식 필요' }),
    sprain: Object.freeze({ label: '염좌', days: [7, 21], pattern: /삐었|염좌|접질|sprain/i, signs: '부종·체중 부하 기피' }),
    fracture: Object.freeze({ label: '골절', days: [42, 56], pattern: /골절|부러졌|부러진|fracture|broken bone/i, signs: '고정 필요·움직임 시 극심한 통증' })
  });
  const BODY_STATE_INJURY_RE = /다쳤|다친|부상|상처|베였|찰과상|멍이|타박|화상|피가\s*나|injur|wound|bruise|cut\b|burn/i;
  const BODY_STATE_SYMPTOM_RE = /아프|통증|두통|어지러|기침|열이|미열|오한|메스꺼|구토|피곤|피로|몸살|쑤시|저리|pain|ache|dizzy|cough|nausea|fatigue/i;
  const BODY_STATE_RECOVERY_RE = /나았|회복|완치|열이\s*내렸|괜찮아졌|아물|recovered|healed/i;
  const BODY_STATE_MEDICATION_RE = /약을|복용|진통제|해열제|처방|병원|치료|붕대|깁스|medicine|pill\b|bandage|cast\b/i;
  const BODY_STATE_PERIOD_START_RE = /생리(?:를|가|는)?\s*(?:시작|터졌|왔|나왔)|월경(?:을|이)?\s*(?:시작|터졌|왔)|生理(?:が|を)?(?:始ま|きた|来た|なっ)|period\s+(?:started|began)/i;
  const BODY_STATE_PERIOD_ONGOING_RE = /생리\s*중|생리\s*(?:[1-7]|[일이삼사오육칠])\s*일\s*(?:째|차)|생리대|탐폰|생리통|월경\s*중|월경통|menstruat(?:ing|ion)|on\s+(?:her|my|their)\s+period/i;
  const BODY_STATE_PERIOD_ENDED_RE = /생리(?:가|는|도)?\s*(?:끝났|끝나|멈췄|멎었|지났)|월경(?:이|은)?\s*(?:끝났|끝나|멈췄|지났)|period\s+(?:ended|finished|stopped|is\s+over)/i;
  const BODY_STATE_SEX_RE = /성관계|관계를\s*(?:가졌|맺)|잠자리|동침|사정|안에\s*쌌|속에\s*쌌|정액(?:이|을|가)?|애무|삽입|절정|오르가즘|slept together|had sex|intercourse|orgasm|climax/i;
  const BODY_STATE_CONTRACEPTION = Object.freeze({
    none: Object.freeze({ label: '피임 안 함', pattern: /피임\s*(?:안|없이|하지)|콘돔\s*없이|노콘|without (?:a )?condom|no protection/i }),
    condom_failed: Object.freeze({ label: '콘돔 파손', pattern: /콘돔(?:이|가)?\s*(?:찢어|터졌|찢겼|구멍)|condom\s+(?:broke|tore|torn)/i }),
    condom_slip_risk: Object.freeze({ label: '콘돔 이탈 위험', pattern: /콘돔(?:이|가)?\s*(?:빠졌|벗겨|흘러내렸|미끄러)|condom\s+(?:slipped|came off)/i }),
    withdrawal: Object.freeze({ label: '질외사정', pattern: /질외|밖으로\s*뺐|밖에\s*쌌|pulled out|withdrawal/i }),
    pill: Object.freeze({ label: '경구피임약', pattern: /피임약|경구피임|birth control pill/i }),
    condom: Object.freeze({ label: '콘돔', pattern: /콘돔|condom/i })
  });
  const BODY_STATE_SLEEP_ONSET_RE = /잠(?:이|에)?\s*(?:들었|든|들어|들고)|잠들(?:었|어|고)|자고\s*있|잠든\s*(?:채|모습|얼굴)|곯아떨어|수면|fell asleep|sleeping|asleep/i;
  const BODY_STATE_SLEEP_WAKE_RE = /잠에서?\s*(?:깼|깨어났|깨어나)|눈을\s*(?:떴|뜨고)|일어났|기상했|woke up|awakened/i;
  const BODY_STATE_SLEEP_MAX_DEPTH = 200;

  const WORLD_DYNAMICS_KINDS = Object.freeze([
    ['pursuit', /추격|뒤쫓|쫓고|쫓아|쫓기|추적|수배|현상금|pursu|chasing|hunting for|bounty|wanted/i, '추격·수배'],
    ['deadline', /기한|마감|(?:\d+\s*일|내일|모레|글피|주말|월말)\s*까지|(?:하|만나|돌아오|갚|끝내|넘기|전하|가져오|찾아오)기로|약속했|deadline|due (?:in|by)|promised/i, '기한·약속'],
    ['inquiry', /수사|조사\s*(?:중|를|가|에)|심문|재판|감사를|고발|신고했|investigat|inquiry|trial|audit/i, '조사·절차'],
    ['dispatch', /파견|출동|(?:명령|지시|지령)(?:을|를)?\s*(?:내렸|내리|받았|전했)|소집|(?:추격대|병사|병력|군대|군사|부하|전령|사신|첩자|정찰대|지원군)(?:들)?(?:을|를)?\s*보냈|dispatched|ordered/i, '파견·지령'],
    ['travel', /오는\s*중|향하고|향했|출발했|떠났|이동\s*중|돌아오는|진군|on (?:the|his|her|their) way|heading (?:for|to)|en route/i, '이동·접근'],
    ['rumor', /소문|풍문|입소문|rumou?r/i, '소문·여론']
  ]);
  const WORLD_DYNAMICS_ENDED_RE = /취소|철회|무산|끝났|마무리|해결됐|해결되|체포됐|붙잡혔|잡혔|도착했|완료|지켰|갚았|called off|cancel|resolved|arrived|completed/i;
  const WORLD_DYNAMICS_STATUS_LABELS = Object.freeze({
    surfaced: '장면에 드러남',
    held: '보류',
    not_due: '아직 때가 아님',
    ended: '종료'
  });

  const INTIMACY_POSITIONS = Object.freeze([
    ['정상위 (missionary)', /정상위|마주\s*보고\s*누워|missionary/i],
    ['후배위 (rear)', /후배위|뒤에서\s*(?:박|삽입|안)|doggy|from behind/i],
    ['기승위 (cowgirl)', /기승위|올라타|허리를\s*흔들|cowgirl|riding/i],
    ['대면좌위 (seated facing)', /대면\s*좌위|마주\s*앉|무릎\s*위에/i],
    ['측위 (side)', /측위|옆으로\s*누워|spooning/i]
  ]);
  const INTIMACY_CLIMAX_RE = /절정|가버렸|가버리|오르가즘|경련하며\s*절정|climax|orgasm|came\b/i;
  const INTIMACY_EJAC_RE = /사정|안에\s*쌌|속에\s*쌌|정액을\s*쏟|ejaculat|came inside/i;
  const INTIMACY_BRINK_RE = /멈췄|참았|아슬아슬|직전|brink|held back|edged/i;

  const RELSIM_STAGES = Object.freeze(['stranger', 'aware', 'tension', 'expressed', 'settled']);
  const RELSIM_STAGE_KO = Object.freeze({
    stranger: '낯섦',
    aware: '의식',
    tension: '긴장',
    expressed: '표출',
    settled: '결실'
  });
  const RELSIM_ACT_PATTERNS = Object.freeze([
    ['confession', /고백|사랑한다|좋아한다|사귀자|내\s*사람이|confess|love you|be mine/i, '고백', 52],
    ['reunion', /다시\s*시작|재결합|돌아와|get back together/i, '재결합', 48],
    ['proposal', /청혼|결혼해|프로포즈|marry me|propose/i, '청혼', 45],
    ['date', /데이트|식사\s*하자|산책|카페|movie|date\b/i, '데이트', 68],
    ['event', /선물|이벤트|기념일|생일|축하|깜짝|gift|surprise|anniversary/i, '이벤트', 65],
    ['intimate', /키스|입맞춤|껴안|침대|정사|동침|kiss|embrace|bed\b/i, '친밀·정사', 62],
    ['care_hospital', /간병|돌봐|병문안|치료해|약\s*챙|nurse|care for/i, '간병', 76],
    ['conflict_reconcile', /사과|화해|미안해|용서|forgive|sorry|apologize/i, '화해', 58],
    ['confide_secret', /비밀을?\s*(?:털어놓|말하|고백)|사실은\s*나|secret|confide/i, '비밀 고백', 60]
  ]);
  const RELSIM_ACT_INTENT_KO = Object.freeze({
    confession: (a, b) => `${koJosa(a, '이/가')} ${b}에게 마음을 말로 꺼낸다`,
    reunion: (a, b) => `${koJosa(a, '이/가')} ${b}에게 다시 시작하자고 청한다`,
    proposal: (a, b) => `${koJosa(a, '이/가')} ${b}에게 청혼한다`,
    date: (a, b) => `${koJosa(a, '이/가')} ${koJosa(b, '을/를')} 데이트에 데리고 나간다`,
    event: (a, b) => `${koJosa(a, '이/가')} ${koJosa(b, '을/를')} 위한 이벤트를 연다`,
    intimate: (a, b) => `${koJosa(a, '이/가')} ${koJosa(b, '을/를')} 친밀한 거리로 끌어당긴다`,
    care_hospital: (a, b) => `${koJosa(a, '이/가')} ${koJosa(b, '을/를')} 정성껏 간병한다`,
    conflict_reconcile: (a, b) => `${koJosa(a, '이/가')} ${b}에게 먼저 화해를 청한다`,
    confide_secret: (a, b) => `${koJosa(a, '이/가')} ${b}에게 숨긴 비밀을 털어놓는다`
  });
  const RELSIM_OUTCOME_TEXT_KO = Object.freeze({
    confession: [t => `${koJosa(t, '이/가')} 고백을 받아들이며 마음이 열린다`, t => `${koJosa(t, '이/가')} 아직은 아니라며 조심스레 거리를 둔다`],
    reunion: [t => `${koJosa(t, '이/가')} 재결합을 받아들인다`, t => `${koJosa(t, '이/가')} 망설이며 재결합을 유보한다`],
    proposal: [t => `${koJosa(t, '이/가')} 청혼을 승낙한다`, t => `${koJosa(t, '이/가')} 지금은 때가 아니라며 거절한다`],
    date: [t => `${koJosa(t, '이/가')} 데이트를 즐기며 한층 가까워진다`, t => `${t}의 마음이 움직이지 않아 데이트가 겉돈다`],
    event: [t => `${koJosa(t, '이/가')} 진심으로 기뻐하며 감동한다`, t => `${koJosa(t, '이/가')} 시큰둥하거나 부담스러워한다`],
    intimate: [t => `${koJosa(t, '이/가')} 따뜻하게 몸을 맡기며 가까워진다`, t => `${koJosa(t, '이/가')} 밀착 속에서도 경계를 풀지 못한다`],
    care_hospital: [t => `${koJosa(t, '이/가')} 보살핌에 고마워하며 의지한다`, t => `${koJosa(t, '이/가')} 관심을 부담스러워한다`],
    conflict_reconcile: [t => `${t}의 마음이 풀리며 화해를 받아들인다`, t => `${koJosa(t, '이/가')} 경계를 풀지 않아 갈등이 남는다`],
    confide_secret: [t => `${koJosa(t, '이/가')} 신뢰로 비밀을 받아들인다`, t => `${koJosa(t, '이/가')} 충격을 받으며 거리를 둔다`]
  });

  // ── Data Normalization Factories ───────────────────────────────────────────

  const DEFAULT_CARDS = () => ({
    bodyCards: [],
    bondCards: [],
    intimacyCards: [],
    relsimProfiles: [],
    npcDispositions: []
  });

  const DEFAULT_STATE = () => ({
    version: 1,
    lastTurnIdx: 0,
    turnsAnalyzed: 0,
    gauges: {
      sleep: {},
      body: {},
      intimacy: {},
      relsim: { pairs: {} },
      worldDynamics: [],
      sceneVarianceHistory: { lastCategory: '', lastIndex: -1, consecutiveCount: 0 }
    },
    readings: {
      banner: null,
      previous: [],
      state: [],
      world: [],
      intimacy: [],
      relsim: [],
      dialogue: []
    }
  });

  const normalizeCards = (raw = {}) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      bodyCards: Array.isArray(src.bodyCards) ? src.bodyCards.filter(Boolean).slice(0, 24) : [],
      bondCards: Array.isArray(src.bondCards) ? src.bondCards.filter(Boolean).slice(0, 24) : [],
      intimacyCards: Array.isArray(src.intimacyCards) ? src.intimacyCards.filter(Boolean).slice(0, 24) : [],
      relsimProfiles: Array.isArray(src.relsimProfiles) ? src.relsimProfiles.filter(Boolean).slice(0, 24) : [],
      npcDispositions: Array.isArray(src.npcDispositions) ? src.npcDispositions.filter(Boolean).slice(0, 24) : []
    };
  };

  const normalizeState = (raw = {}) => {
    const def = DEFAULT_STATE();
    const src = raw && typeof raw === 'object' ? raw : {};
    const gauges = src.gauges && typeof src.gauges === 'object' ? src.gauges : {};
    const readings = src.readings && typeof src.readings === 'object' ? src.readings : {};
    return {
      version: 1,
      lastTurnIdx: Math.max(0, Number(src.lastTurnIdx || 0)),
      turnsAnalyzed: Math.max(0, Number(src.turnsAnalyzed || 0)),
      gauges: {
        sleep: gauges.sleep && typeof gauges.sleep === 'object' ? { ...gauges.sleep } : {},
        body: gauges.body && typeof gauges.body === 'object' ? { ...gauges.body } : {},
        intimacy: gauges.intimacy && typeof gauges.intimacy === 'object' ? { ...gauges.intimacy } : {},
        relsim: {
          pairs: gauges.relsim?.pairs && typeof gauges.relsim.pairs === 'object' ? { ...gauges.relsim.pairs } : {}
        },
        worldDynamics: Array.isArray(gauges.worldDynamics) ? gauges.worldDynamics.slice(-24) : [],
        sceneVarianceHistory: gauges.sceneVarianceHistory && typeof gauges.sceneVarianceHistory === 'object'
          ? { ...def.gauges.sceneVarianceHistory, ...gauges.sceneVarianceHistory }
          : def.gauges.sceneVarianceHistory
      },
      readings: {
        banner: readings.banner && typeof readings.banner === 'object' ? readings.banner : null,
        previous: Array.isArray(readings.previous) ? readings.previous : [],
        state: Array.isArray(readings.state) ? readings.state : [],
        world: Array.isArray(readings.world) ? readings.world : [],
        intimacy: Array.isArray(readings.intimacy) ? readings.intimacy : [],
        relsim: Array.isArray(readings.relsim) ? readings.relsim : [],
        dialogue: Array.isArray(readings.dialogue) ? readings.dialogue : []
      }
    };
  };

  // ── Character Resolution Helpers ───────────────────────────────────────────

  const collectKnownCharacters = (combinedText = '', cards = {}, continuityState = null) => {
    const names = [];
    const pushName = (raw) => {
      const clean = compact(raw || '', 60);
      if (!clean || clean === '@persona') return;
      if (!names.some(existing => existing.toLowerCase() === clean.toLowerCase())) {
        names.push(clean);
      }
    };
    const contChars = Array.isArray(continuityState?.characters) ? continuityState.characters : [];
    for (const c of contChars) {
      const n = compact(c?.name || c?.canonicalName || '', 60);
      if (n && combinedText.includes(n)) pushName(n);
    }
    for (const card of (cards?.bodyCards || [])) {
      const n = compact(card?.name || '', 60);
      if (n && combinedText.includes(n)) pushName(n);
    }
    for (const card of (cards?.intimacyCards || [])) {
      const n = compact(card?.name || '', 60);
      if (n && combinedText.includes(n)) pushName(n);
    }
    for (const card of (cards?.bondCards || [])) {
      const toName = compact(card?.to || '', 60);
      if (toName && combinedText.includes(toName)) pushName(toName);
    }
    if (!names.length && contChars.length) {
      pushName(contChars[0]?.name || contChars[0]?.canonicalName || '');
    }
    return names;
  };

  // ── 6 Deterministic Reading Domain Analyzers ───────────────────────────────

  const analyzePreviousAndVariance = (turn, snapshot, state, varianceLevel = 'low', explicitCont = null) => {
    const out = [];
    const snapCont = snapshot?.continuityState || {};
    const passCont = explicitCont || turn?.continuityState || {};
    const mergedChars = [
      ...(Array.isArray(passCont?.characters) ? passCont.characters : []),
      ...(Array.isArray(snapCont?.characters) ? snapCont.characters : [])
    ];
    const seenChars = new Set();
    for (const ch of mergedChars) {
      const name = compact(ch?.name || ch?.canonicalName || '', 40);
      const summary = compact(ch?.status || ch?.summary || ch?.activeGoal || '', 120);
      if (name && summary && !seenChars.has(name.toLowerCase())) {
        seenChars.add(name.toLowerCase());
        out.push({ title: `${name} 연속성 고정`, body: summary });
      }
      if (out.length >= 3) break;
    }
    const mergedWorld = [
      ...(Array.isArray(passCont?.worldEvents) ? passCont.worldEvents : []),
      ...(Array.isArray(snapCont?.worldEvents) ? snapCont.worldEvents : [])
    ];
    for (const ev of mergedWorld.slice(-2)) {
      const label = compact(ev?.title || ev?.summary || ev?.text || '', 120);
      if (label) out.push({ title: '장면 직전 세계선', body: label });
    }
    const head = compact(snapshot?.lastSceneHead || turn?.summary || '', 160);
    if (head) out.push({ title: '직전 장면 연결점', body: head });

    let variance = null;
    const level = ['off', 'low', 'medium', 'high'].includes(String(varianceLevel || 'low').toLowerCase())
      ? String(varianceLevel || 'low').toLowerCase()
      : 'low';
    if (level !== 'off') {
      const hist = state.gauges.sceneVarianceHistory || { lastCategory: '', lastIndex: -1, consecutiveCount: 0 };
      const cats = Object.keys(SCENE_VARIANCE_POOLS).filter(c => c !== hist.lastCategory);
      const seed = `${turn?.id || turn?.turnIdx || 0}|${turn?.userText || ''}|${turn?.assistantText || ''}`;
      const cat = cats[fnv1a32(`${seed}:cat`) % cats.length] || 'inner';
      const pool = SCENE_VARIANCE_POOLS[cat];
      const idx = fnv1a32(`${seed}:idx`) % pool.length;
      state.gauges.sceneVarianceHistory = {
        lastCategory: cat,
        lastIndex: idx,
        consecutiveCount: cat === hist.lastCategory ? (hist.consecutiveCount + 1) : 1
      };
      variance = { level, category: cat, categoryLabel: SCENE_VARIANCE_LABELS[cat] || cat, text: pool[idx] };
    }
    return { items: out.slice(0, 6), variance };
  };

  const analyzeBodyAndSleep = (turn, cards, state, continuityState) => {
    const userText = String(turn?.userText || '');
    const aiText = String(turn?.assistantText || '');
    const combined = `${userText}\n${aiText}`;
    const turnIdx = Math.max(0, Number(turn?.turnIdx || 0));
    const names = collectKnownCharacters(combined, cards, continuityState);
    const primaryTarget = names[0] || '주인공';
    const findings = [];

    // 1) Body state (illness, injury, medication, menstruation, recovery)
    const key = primaryTarget.toLowerCase();
    const prevBody = state.gauges.body[key] && typeof state.gauges.body[key] === 'object'
      ? { ...state.gauges.body[key] }
      : {
        name: primaryTarget,
        illnesses: [],
        injuries: [],
        symptoms: [],
        period: { active: false, day: 0, startedTurn: 0 },
        contraception: '',
        recovered: [],
        lastUpdatedTurn: turnIdx
      };

    const card = (cards?.bodyCards || []).find(c => String(c?.name || '').trim().toLowerCase() === key);

    for (const [illKey, spec] of Object.entries(BODY_STATE_ILLNESS)) {
      if (spec.pattern.test(combined)) {
        const exists = prevBody.illnesses.find(i => i.key === illKey);
        if (!exists) {
          prevBody.illnesses.push({
            key: illKey,
            label: spec.label,
            days: spec.days,
            signs: spec.signs,
            startedTurn: turnIdx
          });
        }
      }
    }
    if (BODY_STATE_INJURY_RE.test(combined)) {
      const m = combined.match(BODY_STATE_INJURY_RE);
      prevBody.injuries = prevBody.injuries.slice(-3);
      prevBody.injuries.push({
        text: compact(m?.[0] || '부상', 40),
        healDays: '3~7일(경상)/10~21일(중등)',
        startedTurn: turnIdx
      });
    }
    if (BODY_STATE_SYMPTOM_RE.test(combined)) {
      const m = combined.match(BODY_STATE_SYMPTOM_RE);
      if (m?.[0] && !prevBody.symptoms.includes(m[0])) {
        prevBody.symptoms = [...prevBody.symptoms.slice(-4), m[0]];
      }
    }
    if (BODY_STATE_MEDICATION_RE.test(combined)) {
      const m = combined.match(BODY_STATE_MEDICATION_RE);
      findings.push({
        person: primaryTarget,
        title: `${primaryTarget} · 투약/처치`,
        body: `약물·치료 반영됨 (${compact(m?.[0] || '처치', 30)})`
      });
    }
    if (BODY_STATE_RECOVERY_RE.test(combined)) {
      if (prevBody.illnesses.length || prevBody.injuries.length) {
        prevBody.recovered.push(...prevBody.illnesses.map(i => i.label), ...prevBody.injuries.map(i => i.text));
        prevBody.illnesses = [];
        prevBody.injuries = [];
        prevBody.symptoms = [];
      }
    }
    // Period state
    const statedDay = (() => {
      const m = combined.match(/(?:생리|월경|period)\s*(?:day\s*)?([1-7])\s*(?:일\s*(?:째|차))?/i);
      return m ? Number(m[1]) : null;
    })();
    if (BODY_STATE_PERIOD_ENDED_RE.test(combined)) {
      prevBody.period = { active: false, day: 0, startedTurn: prevBody.period?.startedTurn || turnIdx };
    } else if (BODY_STATE_PERIOD_START_RE.test(combined)) {
      prevBody.period = { active: true, day: statedDay || 1, startedTurn: turnIdx };
    } else if (BODY_STATE_PERIOD_ONGOING_RE.test(combined)) {
      prevBody.period = {
        active: true,
        day: statedDay || Math.min(7, Math.max(1, (prevBody.period?.day || 0) + 1)),
        startedTurn: prevBody.period?.startedTurn || turnIdx
      };
    } else if (prevBody.period?.active) {
      const nextDay = (prevBody.period.day || 1) + 1;
      const cycleLen = Math.max(3, Math.min(8, Number(card?.periodDurationDays || 5)));
      prevBody.period = nextDay > cycleLen
        ? { active: false, day: 0, startedTurn: prevBody.period.startedTurn }
        : { active: true, day: nextDay, startedTurn: prevBody.period.startedTurn };
    }

    prevBody.lastUpdatedTurn = turnIdx;
    state.gauges.body[key] = prevBody;

    for (const ill of prevBody.illnesses) {
      findings.push({
        person: primaryTarget,
        title: `${primaryTarget} · 질환 (${ill.label})`,
        body: `회복 예상 ${ill.days[0]}~${ill.days[1]}일 · 징후: ${ill.signs}`
      });
    }
    for (const inj of prevBody.injuries) {
      findings.push({
        person: primaryTarget,
        title: `${primaryTarget} · 외상/부상 (${inj.text})`,
        body: `치유 범위 ${inj.healDays} · 무리한 동작 주의`
      });
    }
    if (prevBody.period?.active) {
      findings.push({
        person: primaryTarget,
        title: `${primaryTarget} · 월경 ${prevBody.period.day}일차`,
        body: `생리 진행 중${card?.cycleLengthDays ? ` (설정 주기 ${card.cycleLengthDays}일)` : ''}`
      });
    }
    if (card?.constitution) {
      findings.push({
        person: primaryTarget,
        title: `${primaryTarget} · 체질 카드`,
        body: compact(card.constitution, 100)
      });
    }

    // 2) Sleep & Wakefulness gauge (depth 0..200 -> wakefulness 100..8)
    const prevSleep = state.gauges.sleep[key] && typeof state.gauges.sleep[key] === 'object'
      ? { ...state.gauges.sleep[key] }
      : { name: primaryTarget, depth: 0, wakefulness: 100, asleep: false, tier: '각성', lastUpdatedTurn: turnIdx };

    let depth = clamp(prevSleep.depth, 0, BODY_STATE_SLEEP_MAX_DEPTH, 0);
    let asleep = Boolean(prevSleep.asleep);
    if (BODY_STATE_SLEEP_WAKE_RE.test(combined)) {
      depth = 0;
      asleep = false;
    } else if (BODY_STATE_SLEEP_ONSET_RE.test(combined)) {
      depth = Math.min(BODY_STATE_SLEEP_MAX_DEPTH, Math.max(45, depth + 45));
      asleep = true;
    } else if (asleep) {
      depth = Math.min(BODY_STATE_SLEEP_MAX_DEPTH, depth + 20);
    }
    const wakefulness = Math.round(100 - (depth / BODY_STATE_SLEEP_MAX_DEPTH) * 92);
    const tier = !asleep ? '각성' : (depth >= 120 ? '깊은 수면' : depth >= 60 ? '안정 수면' : '얕은 잠');
    state.gauges.sleep[key] = { name: primaryTarget, depth, wakefulness, asleep, tier, lastUpdatedTurn: turnIdx };

    if (asleep || BODY_STATE_SLEEP_WAKE_RE.test(combined)) {
      findings.push({
        person: primaryTarget,
        title: `${primaryTarget} · 수면 게이지 (${tier})`,
        body: `깊이 ${depth}/${BODY_STATE_SLEEP_MAX_DEPTH} · 각성도 ${wakefulness}%${asleep ? ' (수면 중)' : ' (막 기상함)'}`
      });
    }

    return findings.slice(0, 8);
  };

  const analyzeWorldDynamics = (turn, state) => {
    const combined = `${String(turn?.userText || '')}\n${String(turn?.assistantText || '')}`;
    const turnIdx = Math.max(0, Number(turn?.turnIdx || 0));
    const list = Array.isArray(state.gauges.worldDynamics) ? state.gauges.worldDynamics.slice() : [];

    // Update existing pending threads
    for (const item of list) {
      if (item.status === 'ended') continue;
      if (WORLD_DYNAMICS_ENDED_RE.test(combined) && combined.includes(item.keyword || '')) {
        item.status = 'ended';
        continue;
      }
      const elapsed = Math.max(0, turnIdx - Number(item.startedTurn || 0));
      if (item.dueInDays > 0 && elapsed >= item.dueInDays) {
        item.status = 'surfaced';
      } else if (item.dueInDays > 0) {
        item.status = 'not_due';
      }
    }

    // Parse due span (e.g. "3일 뒤", "내일", "모레")
    const parseDueDays = (txt) => {
      const m = txt.match(/(\d+)\s*일\s*(?:뒤|후|안에|이내|내)/);
      if (m) return Math.max(1, Number(m[1]));
      if (/내일|tomorrow/i.test(txt)) return 1;
      if (/모레|day after tomorrow/i.test(txt)) return 2;
      return 0;
    };

    for (const [kind, pattern, labelKo] of WORLD_DYNAMICS_KINDS) {
      const match = combined.match(pattern);
      if (!match) continue;
      const dueInDays = parseDueDays(combined);
      const snippet = compact(combined.slice(Math.max(0, (match.index || 0) - 24), (match.index || 0) + 68), 96);
      const alreadyEnded = WORLD_DYNAMICS_ENDED_RE.test(combined);
      const id = `${kind}:${fnv1a32(snippet).toString(36)}`;
      const existing = list.find(entry => entry.kind === kind && entry.status !== 'ended');
      if (existing) {
        existing.summary = snippet;
        if (dueInDays > 0 && !existing.dueInDays) existing.dueInDays = dueInDays;
        if (alreadyEnded) existing.status = 'ended';
      } else {
        list.push({
          id,
          kind,
          kindKo: labelKo,
          keyword: compact(match[0], 24),
          summary: snippet,
          dueInDays,
          startedTurn: turnIdx,
          status: alreadyEnded ? 'ended' : (dueInDays > 1 ? 'not_due' : 'surfaced')
        });
      }
    }

    state.gauges.worldDynamics = list.slice(-16);
    return state.gauges.worldDynamics
      .filter(entry => entry.status !== 'ended')
      .slice(-6)
      .map(entry => ({
        kind: entry.kind,
        status: entry.status,
        title: `${entry.kindKo || entry.kind} · ${WORLD_DYNAMICS_STATUS_LABELS[entry.status] || entry.status}`,
        body: `${entry.summary}${entry.dueInDays ? ` (예정 ${entry.dueInDays}일 기준)` : ''}`
      }));
  };

  const analyzeIntimacy = (turn, cards, state, continuityState) => {
    const combined = `${String(turn?.userText || '')}\n${String(turn?.assistantText || '')}`;
    const turnIdx = Math.max(0, Number(turn?.turnIdx || 0));
    const names = collectKnownCharacters(combined, cards, continuityState);
    const target = names[0] || '상대';
    const key = target.toLowerCase();

    const isIntimate = BODY_STATE_SEX_RE.test(combined) || INTIMACY_POSITIONS.some(([, re]) => re.test(combined));
    const prev = state.gauges.intimacy[key] && typeof state.gauges.intimacy[key] === 'object'
      ? { ...state.gauges.intimacy[key] }
      : {
        name: target,
        gender: '',
        climax: 0,
        ejaculation: 0,
        lubrication: 0,
        excitement: 0,
        climaxTriggered: false,
        ejaculationTriggered: false,
        interruptedBrink: false,
        haltedByNpc: false,
        barrier: { state: '', rewornAfterSlip: false },
        position: '',
        stimulatedParts: [],
        lastUpdatedTurn: turnIdx
      };

    if (!isIntimate && prev.excitement <= 0 && prev.climax <= 0) {
      return [];
    }

    if (isIntimate) {
      const card = (cards?.intimacyCards || []).find(c => String(c?.name || '').trim().toLowerCase() === key);
      if (card?.gender) prev.gender = card.gender;

      prev.excitement = clamp(prev.excitement + 24, -100, 100, 24);
      prev.lubrication = clamp(prev.lubrication + 22, 0, 100, 22);
      prev.climaxTriggered = INTIMACY_CLIMAX_RE.test(combined);
      prev.ejaculationTriggered = INTIMACY_EJAC_RE.test(combined);
      prev.interruptedBrink = INTIMACY_BRINK_RE.test(combined) && !prev.climaxTriggered;

      prev.climax = prev.climaxTriggered ? 100 : clamp(prev.climax + (prev.interruptedBrink ? 10 : 28), 0, 100);
      prev.ejaculation = prev.ejaculationTriggered ? 100 : clamp(prev.ejaculation + (prev.interruptedBrink ? 8 : 24), 0, 100);

      for (const [posLabel, posRe] of INTIMACY_POSITIONS) {
        if (posRe.test(combined)) {
          prev.position = posLabel;
          break;
        }
      }

      // Contraception / barrier state check in order of specificity
      for (const bKey of ['condom_failed', 'condom_slip_risk', 'withdrawal', 'pill', 'none', 'condom']) {
        if (BODY_STATE_CONTRACEPTION[bKey].pattern.test(combined)) {
          prev.barrier = {
            state: bKey,
            label: BODY_STATE_CONTRACEPTION[bKey].label,
            rewornAfterSlip: bKey === 'condom' && prev.barrier?.state === 'condom_slip_risk'
          };
          break;
        }
      }
      prev.lastUpdatedTurn = turnIdx;
      state.gauges.intimacy[key] = prev;
    } else {
      // Non-intimate turn cools down gauges gradually
      prev.excitement = Math.max(0, prev.excitement - 35);
      prev.climax = Math.max(0, prev.climax - 45);
      prev.ejaculation = Math.max(0, prev.ejaculation - 45);
      prev.lubrication = Math.max(0, prev.lubrication - 30);
      prev.climaxTriggered = false;
      prev.ejaculationTriggered = false;
      prev.lastUpdatedTurn = turnIdx;
      state.gauges.intimacy[key] = prev;
      if (prev.excitement === 0 && prev.climax === 0) return [];
    }

    return [{
      person: target,
      title: `${target} · 정사 게이지${prev.position ? ` (${prev.position})` : ''}`,
      body: [
        `흥분 ${prev.excitement}`,
        `윤활 ${prev.lubrication}%`,
        `절정 ${prev.climax}%${prev.climaxTriggered ? '(달성)' : ''}`,
        prev.barrier?.state ? `피임: ${prev.barrier.label || prev.barrier.state}` : ''
      ].filter(Boolean).join(' · ')
    }];
  };

  const analyzeRelSim = (turn, cards, state, continuityState) => {
    const userText = String(turn?.userText || '');
    const aiText = String(turn?.assistantText || '');
    const combined = `${userText}\n${aiText}`;
    const turnIdx = Math.max(0, Number(turn?.turnIdx || 0));
    const names = collectKnownCharacters(combined, cards, continuityState);
    const responder = names[0] || '상대';
    const actor = '주인공';
    const pairKey = `@persona::${responder.toLowerCase()}`;

    const pairs = state.gauges.relsim.pairs;
    const bondCard = (cards?.bondCards || []).find(c =>
      String(c?.to || '').trim().toLowerCase() === responder.toLowerCase()
    );
    const prevPair = pairs[pairKey] && typeof pairs[pairKey] === 'object'
      ? { ...pairs[pairKey] }
      : {
        from: '@persona',
        to: responder,
        stage: RELSIM_STAGES.includes(bondCard?.stage) ? bondCard.stage : 'stranger',
        affinity: 45,
        trust: 45,
        tension: 20,
        activeSession: '',
        lastAct: '',
        lastOutcome: null,
        lastUpdatedTurn: turnIdx
      };

    const readings = [];
    let matchedAct = null;
    for (const [actKey, pattern, actKo, basePct] of RELSIM_ACT_PATTERNS) {
      if (pattern.test(combined)) {
        matchedAct = { actKey, actKo, basePct };
        break;
      }
    }

    if (matchedAct) {
      const { actKey, actKo, basePct } = matchedAct;
      const stageIdx = Math.max(0, RELSIM_STAGES.indexOf(prevPair.stage));
      const stageBonus = stageIdx * 6;
      const toneBonus = bondCard?.tone === 'warm' ? 8 : (bondCard?.tone === 'cold' ? -10 : 0);
      const percent = clamp(basePct + stageBonus + toneBonus + Math.round((prevPair.affinity - 45) * 0.35), 10, 95, basePct);
      const seed = `${turn?.id || turnIdx}|${pairKey}|${actKey}|${userText.slice(0, 80)}`;
      const roll = seededRoll(seed);
      const success = roll < percent;

      if (success) {
        prevPair.affinity = clamp(prevPair.affinity + 8, 0, 100, prevPair.affinity);
        prevPair.trust = clamp(prevPair.trust + 6, 0, 100, prevPair.trust);
        if (stageIdx < RELSIM_STAGES.length - 1 && (actKey === 'confession' || actKey === 'reunion' || prevPair.affinity >= 65)) {
          prevPair.stage = RELSIM_STAGES[stageIdx + 1];
        }
      } else {
        prevPair.tension = clamp(prevPair.tension + 10, 0, 100, prevPair.tension);
      }

      if (['date', 'care_hospital', 'intimate'].includes(actKey)) {
        prevPair.activeSession = actKey;
      }

      const intentFn = RELSIM_ACT_INTENT_KO[actKey] || ((a, b) => `${koJosa(a, '이/가')} ${b}에게 관계 행동을 한다`);
      const outcomeFn = RELSIM_OUTCOME_TEXT_KO[actKey]?.[success ? 0 : 1];
      const beat = outcomeFn ? outcomeFn(responder) : `${responder}의 반응이 장면에 남는다`;

      prevPair.lastAct = actKey;
      prevPair.lastOutcome = { act: actKey, success, percent, roll, turnIdx };
      prevPair.lastUpdatedTurn = turnIdx;
      pairs[pairKey] = prevPair;

      readings.push({
        pair: pairKey,
        act: actKey,
        success,
        percent,
        roll,
        title: `${actor} → ${responder} · ${actKo} (${RELSIM_STAGE_KO[prevPair.stage] || prevPair.stage})`,
        body: `시도: ${intentFn(actor, responder)} · ${success ? '성공' : '실패'} (${percent}%, 굴림 ${roll}) · ${beat}`
      });
    } else if (prevPair.lastOutcome) {
      readings.push({
        pair: pairKey,
        act: prevPair.lastAct,
        success: prevPair.lastOutcome.success,
        percent: prevPair.lastOutcome.percent,
        roll: prevPair.lastOutcome.roll,
        title: `${actor} ↔ ${responder} · 관계 유지 (${RELSIM_STAGE_KO[prevPair.stage] || prevPair.stage})`,
        body: `호감 ${prevPair.affinity} · 신뢰 ${prevPair.trust} · 긴장 ${prevPair.tension}`
      });
    }

    return readings.slice(0, 6);
  };

  const analyzeDialogue = (turn) => {
    const text = String(turn?.assistantText || '');
    if (!text.trim()) return [];
    const quotes = [];
    const quoteRe = /["「『]([^"」』\n]{4,180})["」』]/g;
    let m;
    while ((m = quoteRe.exec(text)) !== null) {
      const line = compact(m[1], 160);
      if (line) quotes.push(line);
    }
    if (!quotes.length) return [];

    const notes = [];
    const ending2Counts = new Map();
    const ending1Counts = new Map();
    const sentences = [];
    let ellipsisCount = 0;
    for (const q of quotes) {
      if (/\.{3}|…/.test(q)) ellipsisCount += 1;
      const parts = q.split(/[.!?…]+/).map(s => s.trim()).filter(s => s.length >= 2);
      const units = parts.length ? parts : [q.replace(/[.!?…\s]+$/g, '').trim()];
      for (const u of units) {
        if (!u || u.length < 2) continue;
        sentences.push(u);
        const tail2 = u.slice(-2);
        const tail1 = u.slice(-1);
        ending2Counts.set(tail2, (ending2Counts.get(tail2) || 0) + 1);
        if (/[가-힣]/.test(tail1)) {
          ending1Counts.set(tail1, (ending1Counts.get(tail1) || 0) + 1);
        }
      }
    }

    const repeatedEndings2 = Array.from(ending2Counts.entries())
      .filter(([, cnt]) => cnt >= 3)
      .sort((a, b) => b[1] - a[1]);
    const repeatedEndings1 = sentences.length >= 3
      ? Array.from(ending1Counts.entries()).filter(([, cnt]) => cnt >= 3).sort((a, b) => b[1] - a[1])
      : [];

    if (repeatedEndings2.length || repeatedEndings1.length) {
      const desc = (repeatedEndings2.length ? repeatedEndings2 : repeatedEndings1)
        .map(([end, cnt]) => `'~${end}' (${cnt}회)`).join(', ');
      notes.push({
        speaker: '화자',
        title: '대사 어미 반복 감지',
        body: `${desc} — 어미 변화 권장`
      });
    }
    if (ellipsisCount >= 3) {
      notes.push({
        speaker: '화자',
        title: '말줄임표 과다 사용',
        body: `대사 ${quotes.length}줄 중 ${ellipsisCount}줄에 말줄임표(…/...) 포함`
      });
    }
    if (!notes.length) {
      notes.push({
        speaker: '화자',
        title: '화술 스캔 정상',
        body: `대사 ${quotes.length}줄 점검 완료 (반복 어미 특이사항 없음)`
      });
    }
    return notes.slice(0, 4);
  };

  // ── Extension Factory ──────────────────────────────────────────────────────

  const factory = async (sdk) => {
    const loadCards = async (scopeId = null) => {
      const s = resolveScopeKey(scopeId);
      const raw = await sdk.storage.getItem('cards', s).catch(() => null);
      return normalizeCards(raw || DEFAULT_CARDS());
    };

    const loadState = async (scopeId = null) => {
      const s = resolveScopeKey(scopeId);
      const raw = await sdk.storage.getItem('state', s).catch(() => null);
      return normalizeState(raw || DEFAULT_STATE());
    };

    const runTurnAnalysis = async ({ scope, turn, continuityState } = {}) => {
      if (!sdk.args.get('enabled')) return null;
      const scopeId = resolveScopeKey(scope || turn || null);
      const cards = await loadCards(scopeId);
      const state = await loadState(scopeId);
      const snapshot = await sdk.memory.getSnapshot({ scopeId }).catch(() => null);
      const turnIdx = Math.max(0, Number(turn?.turnIdx || turn?.turn || 0));

      const prevOut = sdk.args.get('enablePrevious')
        ? analyzePreviousAndVariance(turn, snapshot, state, sdk.args.get('sceneVariance'), continuityState)
        : { items: [], variance: null };

      const stateItems = sdk.args.get('enableBodyState')
        ? analyzeBodyAndSleep(turn, cards, state, continuityState || snapshot?.continuityState)
        : [];

      const worldItems = sdk.args.get('enableWorldDynamics')
        ? analyzeWorldDynamics(turn, state)
        : [];

      const intimacyItems = sdk.args.get('enableIntimacy')
        ? analyzeIntimacy(turn, cards, state, continuityState || snapshot?.continuityState)
        : [];

      const relsimItems = sdk.args.get('enableRelSim')
        ? analyzeRelSim(turn, cards, state, continuityState || snapshot?.continuityState)
        : [];

      const dialogueItems = sdk.args.get('enableDialogue')
        ? analyzeDialogue(turn)
        : [];

      state.lastTurnIdx = Math.max(state.lastTurnIdx, turnIdx);
      state.turnsAnalyzed += 1;
      state.readings = {
        banner: {
          turnIdx,
          arcReading: compact(turn?.summary || snapshot?.lastSceneHead || '', 120),
          purpose: prevOut.variance ? `장면 변수(${prevOut.variance.categoryLabel}): ${prevOut.variance.text}` : '',
          variance: prevOut.variance
        },
        previous: prevOut.items,
        state: stateItems,
        world: worldItems,
        intimacy: intimacyItems,
        relsim: relsimItems,
        dialogue: dialogueItems
      };

      await sdk.storage.setItem('state', normalizeState(state), scopeId, { immediate: true });
      return state.readings;
    };

    const buildArchivePromptText = (cards = {}) => {
      const lines = [];
      for (const c of (cards.bodyCards || []).slice(0, 6)) {
        lines.push(`- Body Card (${c.name}): ${[c.constitution, c.cycleLengthDays ? `주기 ${c.cycleLengthDays}일` : '', c.baselineNotes].filter(Boolean).join(' · ')}`);
      }
      for (const c of (cards.bondCards || []).slice(0, 6)) {
        lines.push(`- Bond Card (${c.from || '@persona'} -> ${c.to}): stage=${c.stage || 'aware'}${c.tone ? `, tone=${c.tone}` : ''}${c.notes ? ` · ${compact(c.notes, 80)}` : ''}`);
      }
      for (const c of (cards.intimacyCards || []).slice(0, 4)) {
        lines.push(`- Intimacy Card (${c.name}): ${[c.gender, c.preferences, c.boundaries].filter(Boolean).join(' · ')}`);
      }
      if (!lines.length) return '';
      return ['[Gradia Chat Cards]', ...lines].join('\n');
    };

    const buildLivePromptText = (readings = {}, lastTurnIdx = 0) => {
      const lines = [];
      if (readings?.banner?.variance?.text) {
        lines.push(`- Scene Variance (${readings.banner.variance.categoryLabel}): ${readings.banner.variance.text}`);
      }
      for (const item of (readings?.previous || []).slice(0, 2)) {
        lines.push(`- [기억] ${item.title}: ${item.body}`);
      }
      for (const item of (readings?.state || []).slice(0, 3)) {
        lines.push(`- [몸/수면] ${item.title}: ${item.body}`);
      }
      for (const item of (readings?.world || []).slice(0, 2)) {
        lines.push(`- [세계] ${item.title}: ${item.body}`);
      }
      for (const item of (readings?.intimacy || []).slice(0, 2)) {
        lines.push(`- [정사] ${item.title}: ${item.body}`);
      }
      for (const item of (readings?.relsim || []).slice(0, 2)) {
        lines.push(`- [연애] ${item.title}: ${item.body}`);
      }
      for (const item of (readings?.dialogue || []).slice(0, 1)) {
        lines.push(`- [화술] ${item.title}: ${item.body}`);
      }
      if (!lines.length) return '';
      return [`[Gradia Chat Readings | T${lastTurnIdx}]`, ...lines].join('\n');
    };

    const api = {
      id: PLUGIN_ID,
      version: PLUGIN_VERSION,
      getManifest: () => manifest,
      async getReadings(scopeId = null) {
        const state = await loadState(scopeId);
        return state.readings;
      },
      async getState(scopeId = null) {
        return loadState(scopeId);
      },
      async getCards(scopeId = null) {
        return loadCards(scopeId);
      },
      async setCards(patch = {}, scopeId = null) {
        const s = resolveScopeKey(scopeId);
        const cur = await loadCards(s);
        const next = normalizeCards({ ...cur, ...(patch && typeof patch === 'object' ? patch : {}) });
        await sdk.storage.setItem('cards', next, s, { immediate: true });
        return next;
      },
      async analyzeTurnNow(payload = {}) {
        return runTurnAnalysis(payload);
      },
      async resetScope(scopeId = null) {
        const s = resolveScopeKey(scopeId);
        await sdk.storage.setItem('state', DEFAULT_STATE(), s, { immediate: true });
        return true;
      },
      async openGui(ctx = {}) {
        return await sdk.ui.openApp(PLUGIN_ID, ctx);
      },
      async selfCheck() {
        return {
          ok: true,
          id: PLUGIN_ID,
          version: PLUGIN_VERSION,
          domains: ['previous', 'state', 'world', 'intimacy', 'relsim', 'dialogue']
        };
      }
    };

    sdk.services.provide('gradiaReader', api);
    if (typeof globalThis !== 'undefined') {
      globalThis.LIBRA_GradiaReaderAPI = api;
      globalThis.LIBRA = globalThis.LIBRA || {};
      globalThis.LIBRA.GradiaReader = api;
    }

    sdk.ui.registerSlot({
      slot: 'quick-control',
      id: 'gradia-chat-readings',
      title: '이 채팅 판독 (Gradia Reader)',
      render: async (ctx = {}) => {
        const s = resolveScopeKey(ctx);
        const state = await loadState(s);
        const r = state.readings || DEFAULT_STATE().readings;
        const domainCounts = [
          ['기억', (r.previous || []).length],
          ['몸/수면', (r.state || []).length],
          ['세계', (r.world || []).length],
          ['정사', (r.intimacy || []).length],
          ['연애', (r.relsim || []).length],
          ['화술', (r.dialogue || []).length]
        ];
        const total = domainCounts.reduce((acc, [, n]) => acc + n, 0);
        const topLines = [
          ...(r.state || []).slice(0, 1),
          ...(r.world || []).slice(0, 1),
          ...(r.relsim || []).slice(0, 1),
          ...(r.intimacy || []).slice(0, 1),
          ...(r.dialogue || []).slice(0, 1)
        ].map(item => `<li><strong>${escHtml(item.title)}</strong>: ${escHtml(item.body)}</li>`).join('');
        return `
          <div class="gradia-reader-slot" data-gradia-turn="${state.lastTurnIdx}" data-gradia-total="${total}">
            <div class="gradia-reader-kpis">
              ${domainCounts.map(([label, n]) => `<span>${escHtml(label)} <b>${n}</b></span>`).join(' · ')}
            </div>
            ${topLines ? `<ul>${topLines}</ul>` : '<div>아직 이번 턴 판독이 없습니다.</div>'}
          </div>
        `.trim();
      }
    });

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'Libra Gradia Reader',
      subtitle: '이 채팅 판독 · 6대 도메인 · 상태 게이지 · 카드',
      icon: '📖',
      domain: 'reader',
      accent: '#db2777',
      order: 40,
      getBadge: async (ctx = {}) => {
        const s = resolveScopeKey(ctx);
        const state = await loadState(s);
        const r = state.readings || DEFAULT_STATE().readings;
        const total = ['previous', 'state', 'world', 'intimacy', 'relsim', 'dialogue']
          .reduce((acc, k) => acc + ((r[k] || []).length), 0);
        return `T${state.lastTurnIdx} · 판독 ${total}건`;
      },
      render: async (ctx = {}) => {
        const s = resolveScopeKey(ctx);
        const [cards, state] = await Promise.all([loadCards(s), loadState(s)]);
        const r = state.readings || DEFAULT_STATE().readings;
        const sections = [
          ['previous', '🕰 기억 · 장면 변수', r.previous || []],
          ['state', '🩺 몸 · 컨디션 · 수면', r.state || []],
          ['world', '🌐 세계 오프신 동태', r.world || []],
          ['intimacy', '💕 친밀 · 정사', r.intimacy || []],
          ['relsim', '💞 연애 · 호감 판정', r.relsim || []],
          ['dialogue', '💬 대사 · 종결어미', r.dialogue || []]
        ];
        const totalReadings = sections.reduce((acc, [, , list]) => acc + list.length, 0);
        const enabled = sdk.args.get('enabled') !== false;

        const readingsHtml = `
          <div class="ext-app-kpis">
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">마지막 판독 턴</div><div class="ext-app-kpi-val">T${state.lastTurnIdx}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">총 판독 항목</div><div class="ext-app-kpi-val">${totalReadings}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">수면 깊이</div><div class="ext-app-kpi-val">${Number(state.sleepDepth || 0)}</div></div>
            <div class="ext-app-kpi"><div class="ext-app-kpi-label">누적 분석</div><div class="ext-app-kpi-val">${Number(state.turnsAnalyzed || 0)}회</div></div>
          </div>
          ${sections.map(([, label, list]) => `
            <div class="ext-app-card">
              <h4>${escHtml(label)} (${list.length})</h4>
              ${list.length === 0
                ? '<div class="ext-app-sub">판독 항목 없음</div>'
                : list.map(it => `<div class="ext-app-row"><span><strong>${escHtml(it.title || '')}</strong></span><span>${escHtml(it.body || '')}</span></div>`).join('')}
            </div>
          `).join('')}
        `;

        const gaugesObj = state.gauges || {};
        const gaugeKeys = Object.keys(gaugesObj);
        const cardsCount = (cards.bodyCards?.length || 0) + (cards.bondCards?.length || 0) + (cards.intimacyCards?.length || 0);
        const gaugesHtml = `
          <div class="ext-app-card">
            <h4>📊 상태 · 정사 · 관계 게이지</h4>
            ${gaugeKeys.length === 0
              ? '<div class="ext-app-sub">아직 기록된 게이지가 없습니다.</div>'
              : gaugeKeys.map(k => `<div class="ext-app-row"><span><strong>${escHtml(k)}</strong></span><span>${escHtml(JSON.stringify(gaugesObj[k]))}</span></div>`).join('')}
          </div>
          <div class="ext-app-card">
            <h4>🗂 등록된 카드 (${cardsCount}장)</h4>
            ${['bodyCards', 'bondCards', 'intimacyCards'].map(cat => (cards[cat] || []).map(c =>
              `<div class="ext-app-row"><span><strong>[${escHtml(cat)}]</strong> ${escHtml(c.name || c.to || '')}</span><span>${escHtml(c.baselineNotes || c.notes || c.boundaries || '')}</span></div>`
            ).join('')).join('') || '<div class="ext-app-sub">등록된 카드가 없습니다.</div>'}
          </div>
          <div class="ext-app-card" data-ext-form="card">
            <h4>➕ 빠른 카드 추가</h4>
            <div style="display:grid;grid-template-columns:130px 1fr 1fr auto;gap:6px;align-items:center">
              <select class="ext-app-select" name="category">
                <option value="bodyCards">Body Card</option>
                <option value="bondCards">Bond Card</option>
                <option value="intimacyCards">Intimacy Card</option>
              </select>
              <input class="ext-app-input" name="name" placeholder="대상 이름 (예: 에리스)">
              <input class="ext-app-input" name="summary" placeholder="특징 / 메모">
              <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="add-card">추가</button>
            </div>
          </div>
        `;

        const controlsHtml = `
          <div class="ext-app-card">
            <h4>⚙ Gradia Reader 제어</h4>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
              <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="toggle-enabled">${enabled ? '⏸ 판독 비활성화' : '▶ 판독 활성화'}</button>
              <button type="button" class="ext-app-btn" data-ext-action="reset-scope">🗑 현재 채팅 판독/카드 초기화</button>
              <button type="button" class="ext-app-btn" data-ext-action="self-check">✅ 자가 진단</button>
            </div>
            <div class="ext-app-sub" style="margin-top:8px">스코프: ${escHtml(s)}</div>
          </div>
        `;

        return {
          headerBadges: [
            `스코프 ${s}`,
            `T${state.lastTurnIdx}`,
            `판독 ${totalReadings}건`,
            enabled ? '판독 ON' : '판독 OFF'
          ],
          tabs: [
            { id: 'readings', label: '🔎 6대 도메인 판독', html: readingsHtml },
            { id: 'gauges', label: '📊 게이지 · 카드', html: gaugesHtml },
            { id: 'controls', label: '⚙ 제어', html: controlsHtml }
          ]
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const s = resolveScopeKey(ctx);
        if (action === 'toggle-enabled') {
          const next = !(sdk.args.get('enabled') !== false);
          if (sdk.args.set) await sdk.args.set('enabled', next, 'chat', s);
          else if (sdk.args.setOverride) sdk.args.setOverride('enabled', next);
          return { ok: true, enabled: next, toast: `📖 Gradia 판독 ${next ? '켜짐' : '꺼짐'}` };
        }
        if (action === 'add-card') {
          const cat = ['bodyCards', 'bondCards', 'intimacyCards'].includes(payload.category) ? payload.category : 'bodyCards';
          const name = String(payload.name || '').trim();
          const summary = String(payload.summary || '').trim();
          if (!name) return { ok: false, refresh: false, toast: '⚠️ 대상 이름을 입력하세요.' };
          const current = await loadCards(s);
          const list = Array.isArray(current[cat]) ? current[cat].slice() : [];
          if (cat === 'bodyCards') list.push({ name, baselineNotes: summary });
          else if (cat === 'bondCards') list.push({ from: '@persona', to: name, stage: 'aware', notes: summary });
          else list.push({ name, boundaries: summary });
          await api.setCards({ [cat]: list }, s);
          return { ok: true, toast: `🗂 ${cat} 카드 추가됨: ${name}` };
        }
        if (action === 'reset-scope') {
          await api.resetScope(s);
          await sdk.storage.setItem('cards', DEFAULT_CARDS(), s, { immediate: true });
          return { ok: true, toast: '🗑 현재 채팅 Gradia 데이터 초기화됨' };
        }
        if (action === 'self-check') {
          const sc = await api.selfCheck();
          return { ok: sc?.ok !== false, refresh: false, data: sc, toast: '✅ Libra Gradia Reader 정상' };
        }
        return { ok: false, toast: `알 수 없는 동작: ${action}` };
      }
    });

    const cleanupGlobals = () => {
      if (typeof globalThis !== 'undefined') {
        if (globalThis.LIBRA_GradiaReaderAPI === api) {
          try { delete globalThis.LIBRA_GradiaReaderAPI; } catch (_) {}
        }
        if (globalThis.LIBRA?.GradiaReader === api) {
          try { delete globalThis.LIBRA.GradiaReader; } catch (_) {}
        }
      }
    };
    sdk.onUnload(cleanupGlobals);

    return {
      async contributePrompt(turnContext = {}) {
        if (!sdk.args.get('enabled')) return [];
        const scopeId = resolveScopeKey(turnContext);
        const [cards, state] = await Promise.all([loadCards(scopeId), loadState(scopeId)]);
        const out = [];
        const archiveText = buildArchivePromptText(cards);
        if (archiveText) {
          out.push({
            id: `${PLUGIN_ID}:archive`,
            tier: 'archive',
            label: 'gradiaCards',
            priority: 'optional',
            relevance: 0.62,
            text: archiveText
          });
        }
        const liveText = buildLivePromptText(state.readings, state.lastTurnIdx);
        if (liveText) {
          out.push({
            id: `${PLUGIN_ID}:live`,
            tier: 'live',
            label: 'gradiaReadings',
            priority: 'optional',
            relevance: 0.78,
            text: liveText
          });
        }
        return out;
      },

      async onTurnAnalyzed({ scope, turn, continuityState } = {}) {
        return runTurnAnalysis({ scope, turn, continuityState });
      },

      async cleanup() {
        cleanupGlobals();
      }
    };
  };

  // Independent RisuAI v3 plugin: connect to LIBRA World Manager over LibraLink IPC.
  LibraLink.define(manifest, factory, { pluginName: 'libra_gradia_reader' });
})();
