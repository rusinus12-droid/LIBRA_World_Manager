//@name libra_lore_reranker
//@display-name LIBRA Lore Reranker
//@author rusinus12-droid
//@api 3.0
//@version 1.3.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_lore_reranker.js
//@allowed-ipc libra_world_manager

// Copyright (c) 2026 rusinus12-droid · LIBRA 라이선스 1.0
// 원작자의 명시적 허가 없는 리버스 엔지니어링 · 분석 · 개조 · 재배포를 금지합니다.
// 전문: https://github.com/rusinus12-droid/LIBRA_World_Manager/blob/main/LICENSE.txt

(() => {
  'use strict';

  // <libra-link-sdk version="1.5.0">
  // LibraLink SDK — connects an independent RisuAI v3 plugin to LIBRA World Manager.
  // Source of truth: sdk/libra-link.js (inlined into every extension by tools/sync-sdk.cjs).
  // Copyright (c) 2026 rusinus12-droid · LIBRA 라이선스 1.0 (LIBRA World Manager 적용 고지의 추가 허가):
  // 독립 확장 플러그인에 수정하지 않은 그대로 포함하여 배포할 수 있습니다. 이 고지를 지우지 마세요.
  // 다른 사람이 만든 확장은 그 제작자의 저작물이며, 그 안에 들어 있는 이 SDK만 원작자의 것입니다.
  // 전문: https://github.com/rusinus12-droid/LIBRA_World_Manager/blob/main/LICENSE.txt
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
  .ext-app-hdr-actions{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
  .ext-app-btn{appearance:none;padding:6px 11px;border-radius:9px;border:1px solid #2e3545;background:#161a23;color:#e8eaf0;font:inherit;font-size:12.5px;cursor:pointer}
  .ext-app-btn:hover{background:#1b202b}.ext-app-btn.primary{background:var(--ext-accent);border-color:transparent;color:#151008;font-weight:700}
  .ext-app-btn.is-active{border-color:var(--ext-accent);color:var(--ext-accent);background:color-mix(in srgb,var(--ext-accent) 12%,#161a23)}
  .ext-app-badges{display:flex;flex-wrap:wrap;gap:6px;padding:10px 18px 0}
  .ext-app-badge{padding:2px 9px;border-radius:999px;font-size:11.5px;border:1px solid #2e3545;color:#9aa2b3}
  .ext-app-tabs{display:flex;gap:4px;padding:10px 14px 0;border-bottom:1px solid #232836;overflow-x:auto}
  .ext-app-tab{appearance:none;padding:8px 13px;border:0;border-radius:9px 9px 0 0;background:transparent;color:#9aa2b3;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
  .ext-app-tab.is-active{color:#e8eaf0;box-shadow:inset 0 -2px 0 var(--ext-accent)}
  .ext-app-body{flex:1;overflow:auto;padding:18px;min-height:0}
  .ext-app-body.is-flush{padding:0;overflow:hidden;display:flex}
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
  .ext-gauge{--pct:0%;--tone:var(--ext-accent);margin:10px 0}
  .ext-gauge-top{display:flex;align-items:center;gap:7px;margin-bottom:6px;font-size:12.5px;min-height:20px}
  .ext-gauge-name{color:#aab2c3;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ext-gauge-spacer{flex:1}
  .ext-gauge-state{flex:none;padding:1px 8px;border-radius:999px;font-weight:700;font-size:11.5px;color:var(--tone);background:color-mix(in srgb,var(--tone) 15%,transparent);border:1px solid color-mix(in srgb,var(--tone) 42%,transparent)}
  .ext-gauge-num{flex:none;font-variant-numeric:tabular-nums;font-weight:650;color:#e8eaf0;min-width:34px;text-align:right}
  .ext-gauge-track{position:relative;height:9px;border-radius:999px;background:#0b0e14;border:1px solid #262c3a}
  .ext-gauge-fill{position:absolute;top:0;bottom:0;left:0;width:var(--pct);border-radius:999px;background:var(--tone);transition:width .1s,left .1s,background .15s}
  .ext-gauge.is-bipolar .ext-gauge-fill{left:min(50%,var(--pct));width:calc(max(50%,var(--pct)) - min(50%,var(--pct)))}
  .ext-gauge.is-bipolar .ext-gauge-track::after{content:"";position:absolute;left:50%;top:-4px;bottom:-4px;width:1px;background:#3b4357}
  .ext-gauge-track input[type=range]{-webkit-appearance:none;appearance:none;position:absolute;left:-7px;top:50%;width:calc(100% + 14px);height:24px;margin:-12px 0 0;padding:0;background:transparent;cursor:pointer}
  .ext-gauge-track input[type=range]::-webkit-slider-runnable-track{height:24px;background:transparent}
  .ext-gauge-track input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;margin-top:5px;border-radius:50%;background:#f1f3f8;border:2px solid var(--tone);box-shadow:0 1px 5px rgba(0,0,0,.5)}
  .ext-gauge-track input[type=range]::-moz-range-track{background:transparent}
  .ext-gauge-track input[type=range]::-moz-range-thumb{width:11px;height:11px;border-radius:50%;background:#f1f3f8;border:2px solid var(--tone)}
  .ext-gauge-track input[type=range]:focus-visible{outline:none}
  .ext-gauge-track input[type=range]:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 4px color-mix(in srgb,var(--tone) 40%,transparent)}
  .ext-gauge-ends{display:flex;justify-content:space-between;margin-top:4px;font-size:10.5px;color:#5f677a}
  .ext-gauge-sub{margin-top:4px;font-size:11.5px;color:#7d8597}
  .ext-app-live{margin:10px 18px 0;padding:9px 12px 10px;border:1px solid #2a3142;border-radius:12px;background:#0e1219;font-size:12.5px}
  .ext-app-live:empty{display:none}
  .ext-app-live.is-run{border-color:color-mix(in srgb,var(--ext-accent) 55%,#2a3142);background:color-mix(in srgb,var(--ext-accent) 7%,#0e1219)}
  .ext-live-hd{display:flex;align-items:center;gap:8px;margin-bottom:4px}
  .ext-live-label{font-weight:700;color:#d5dae4}
  .ext-live-count{padding:0 8px;border-radius:999px;font-size:11px;color:#9aa2b3;border:1px solid #2e3545}
  .ext-live-count.is-run{color:var(--ext-accent);border-color:color-mix(in srgb,var(--ext-accent) 55%,transparent)}
  .ext-live-apply{margin-left:auto;padding:3px 10px;font-size:11.5px}
  .ext-live-row{display:grid;grid-template-columns:16px minmax(0,auto) minmax(0,1fr) auto;align-items:center;gap:8px;padding:3px 0}
  .ext-live-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ext-live-state{color:#8a93a6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ext-live-time{color:#8a93a6;font-variant-numeric:tabular-nums;white-space:nowrap}
  .ext-live-row.is-ok .ext-live-ico{color:#4ade80}.ext-live-row.is-err .ext-live-ico{color:#f87171}.ext-live-row.is-err .ext-live-state{color:#fca5a5}
  .ext-live-row.is-ok,.ext-live-row.is-err{opacity:.85}
  .ext-live-dot{width:9px;height:9px;margin-left:3px;border-radius:50%;background:var(--ext-accent);animation:ext-live-pulse 1.2s ease-in-out infinite}
  .ext-live-bar{position:relative;height:3px;margin:2px 0 5px 24px;border-radius:3px;background:#1d2230;overflow:hidden}
  .ext-live-bar i{position:absolute;top:0;bottom:0;width:34%;border-radius:3px;background:var(--ext-accent);animation:ext-live-slide 1.4s ease-in-out infinite}
  @keyframes ext-live-pulse{0%,100%{opacity:.35;transform:scale(.8)}50%{opacity:1;transform:scale(1)}}
  @keyframes ext-live-slide{0%{left:-34%}100%{left:100%}}
  @media (prefers-reduced-motion:reduce){.ext-live-dot,.ext-live-bar i{animation:none}.ext-live-bar i{left:0;width:100%;opacity:.5}}
  .ext-app-toast{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);padding:8px 14px;border-radius:10px;background:#1d2230;border:1px solid #2e3545;font-size:12.5px;opacity:0;transition:opacity .2s;pointer-events:none}
  .ext-app-toast.is-on{opacity:1}
  .ext-app-btn.danger{color:#f3a7a7;border-color:#5b2d35}.ext-app-btn.danger:hover{background:#26161b}
  .ext-app-btn.danger-solid{background:#d4555b;border-color:transparent;color:#fff;font-weight:700}.ext-app-btn.danger-solid:hover{background:#c2474d}
  .ext-app-btn.is-busy{opacity:.55;cursor:progress}.ext-app-btn:disabled{opacity:.55;cursor:not-allowed}
  .ext-app-confirm{position:absolute;inset:0;z-index:4;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,12,.62)}
  .ext-app-confirm.is-on{display:flex}
  .ext-app-confirm-card{width:min(400px,100%);background:#151922;border:1px solid #3b2e36;border-radius:14px;padding:18px;box-shadow:0 18px 44px rgba(0,0,0,.5)}
  .ext-app-confirm-msg{margin:0 0 16px;font-size:13.5px;line-height:1.6;white-space:pre-line}
  .ext-app-confirm-acts{display:flex;justify-content:flex-end;gap:8px}
  .ext-win-ico{display:none}
  .ext-app-live.is-idle{padding:6px 12px}
  .ext-live-row.is-idle{display:flex;align-items:center;gap:8px;padding:0}
  .ext-live-row.is-idle .ext-live-title{flex:0 1 auto;min-width:0}
  .ext-live-row.is-idle .ext-live-state{flex:0 1 auto;min-width:0}
  .ext-live-row.is-idle .ext-live-apply{margin-left:auto;flex:none}
  .ext-set{max-width:760px;margin:0 auto}
  .ext-set-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px}.ext-set-top strong{font-size:14.5px}
  .ext-set-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(150px,240px);gap:14px;align-items:center;padding:10px 0;border-top:1px dashed #232836}
  .ext-app-card h4+.ext-set-row{border-top:0;padding-top:2px}
  .ext-set-row.is-wide{grid-template-columns:1fr;gap:8px}
  .ext-set-label{font-size:13px;font-weight:600}.ext-set-desc{font-size:11.5px;color:#7d8597;margin-top:3px;line-height:1.5}
  .ext-set-ctl{display:flex;justify-content:flex-end;min-width:0}.ext-set-row.is-wide .ext-set-ctl{justify-content:stretch}
  .ext-set-ctl textarea.ext-app-input{min-height:64px;resize:vertical}
  .ext-switch{position:relative;display:inline-block;width:40px;height:22px;flex:none}
  .ext-switch input{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}
  .ext-switch span{position:absolute;inset:0;border-radius:999px;background:#2a3040;transition:background .15s;pointer-events:none}
  .ext-switch span::after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#e8eaf0;transition:transform .15s}
  .ext-switch input:checked+span{background:var(--ext-accent)}.ext-switch input:checked+span::after{transform:translateX(18px)}
  .ext-switch input:focus-visible+span{box-shadow:0 0 0 3px color-mix(in srgb,var(--ext-accent) 45%,transparent)}
  .ext-set-foot{margin:4px 2px 0}
  @media (max-width:1000px){.ext-win-ico{display:inline}.ext-win-txt{display:none}}
  @media (max-width:720px){.libra-ext-app-overlay{padding:0}.ext-app-win{border-radius:0;height:100%}.ext-app-hdr{padding:9px 10px 9px 12px;gap:8px}.ext-app-icon{display:none}.ext-app-titlewrap{flex:1 1 80px;min-width:80px}.ext-app-titlewrap>div{min-width:0}.ext-app-title{font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ext-app-hdr .ext-app-sub{display:none}.ext-app-hdr-actions{flex:0 1 auto;min-width:0;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.ext-app-hdr-actions::-webkit-scrollbar{display:none}.ext-app-hdr-actions .ext-app-btn{flex:none;white-space:nowrap;padding:6px 9px}.ext-win-ico{display:inline}.ext-win-txt{display:none}.ext-app-badges{padding:8px 12px 0}.ext-app-live{margin:8px 12px 0}.ext-app-tabs{padding:6px 8px 0}.ext-app-body{padding:12px}.ext-set-row{grid-template-columns:1fr;gap:8px}.ext-set-ctl{justify-content:flex-start}}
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
          const dockButtons = new Map();
          const dockWidgets = new Map();
          let dockSeq = 0;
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
              const exportScope = async (scope = null) => {
                  if (!caps.has('storage:scoped')) return {};
                  const s = scopeOf(scope);
                  const out = {};
                  for (const k of await listKeys(s)) {
                      const v = await getItem(k, s);
                      if (v !== null && v !== undefined) out[k] = v;
                  }
                  return out;
              };
              const importScope = async (scope = null, entries = {}, mode = 'restore') => {
                  if (!caps.has('storage:scoped')) return 0;
                  const s = scopeOf(scope);
                  const src = entries && typeof entries === 'object' && !Array.isArray(entries) ? entries : {};
                  if (mode === 'restore') {
                      for (const existingKey of await listKeys(s)) {
                          if (!Object.prototype.hasOwnProperty.call(src, existingKey)) {
                              await removeItem(existingKey, s);
                          }
                      }
                  }
                  let written = 0;
                  for (const [k, v] of Object.entries(src)) {
                      if (!k || v === undefined) continue;
                      await setItem(k, v, s);
                      written += 1;
                  }
                  return written;
              };
              return Object.freeze({ getItem, setItem, removeItem, cloneScope, exportScope, importScope, flush: async () => true });
          })();

          // ── Live AI activity: every llm.call is tracked so the app can show what is being analysed ──
          //   opts.title names the analysis (e.g. '인물 프로필 분석'); it falls back to opts.label.
          const createAiActivity = () => {
              const active = new Map();
              const recent = [];
              const listeners = new Set();
              let seq = 0;
              let stale = false;
              const emit = () => listeners.forEach((fn) => { try { fn(); } catch (_) {} });
              const start = (o = {}) => {
                  const id = ++seq;
                  const title = String(o?.title || o?.label || 'AI 분석').slice(0, 80);
                  active.set(id, { id, title, startedAt: Date.now() });
                  emit();
                  return (ok, err) => {
                      const it = active.get(id);
                      if (!it) return;
                      active.delete(id);
                      recent.unshift({ ...it, ok: Boolean(ok), ms: Date.now() - it.startedAt, endedAt: Date.now(), error: ok ? '' : String(err?.message || err || '실패').slice(0, 140) });
                      if (recent.length > 6) recent.length = 6;
                      stale = true;
                      emit();
                  };
              };
              const track = async (o, run) => {
                  const end = start(o);
                  try {
                      const res = await run();
                      end(true);
                      return res;
                  } catch (err) {
                      end(false, err);
                      throw err;
                  }
              };
              return {
                  track,
                  busy: () => active.size > 0,
                  snapshot: () => ({ active: [...active.values()], recent: recent.slice(), stale }),
                  clearStale: () => { stale = false; },
                  subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }
              };
          };
          // The panel under the app header: running analyses with a timer, then the last results.
          const aiLiveHtml = (snap, esc) => {
              const t = Date.now();
              const secs = (ms) => `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}초`;
              const ago = (ms) => (ms < 60000 ? '방금' : (ms < 3600000 ? `${Math.floor(ms / 60000)}분 전` : `${Math.floor(ms / 3600000)}시간 전`));
              const act = snap?.active || [];
              if (act.length) {
                  const running = act.map(a => `<div class="ext-live-row is-run"><span class="ext-live-dot"></span><span class="ext-live-title">${esc(a.title)}</span><span class="ext-live-state">AI 응답 기다리는 중</span><span class="ext-live-time">${secs(t - a.startedAt)}</span></div><div class="ext-live-bar"><i></i></div>`).join('');
                  return `<div class="ext-live-hd"><span class="ext-live-label">🧠 AI 분석</span><span class="ext-live-count is-run">진행 중 ${act.length}건</span></div>${running}`;
              }
              // Idle: one line for the latest result. A success fades after 2 minutes, a failure after 10;
              // results the screen has not shown yet stay until "결과 반영".
              const recent = snap?.recent || [];
              const last = recent[0];
              if (!last) return '';
              const age = t - last.endedAt;
              if (!snap?.stale && age > (last.ok ? 2 : 10) * 60000) return '';
              const more = recent.filter(r => t - r.endedAt < 2 * 60000).length - 1;
              const apply = snap?.stale ? '<button type="button" class="ext-app-btn ext-live-apply" data-ext-win-action="refresh">↻ 결과 반영</button>' : '';
              return `<div class="ext-live-row ${last.ok ? 'is-ok' : 'is-err'} is-idle"><span class="ext-live-ico">${last.ok ? '✓' : '✕'}</span><span class="ext-live-title">🧠 ${esc(last.title)}</span><span class="ext-live-state">${last.ok ? '완료' : esc(last.error)}${more > 0 ? ` · 외 ${more}건` : ''}</span><span class="ext-live-time">${secs(last.ms)} · ${ago(age)}</span>${apply}</div>`;
          };
          // Repaints only the panel, once a second while something runs; the rest of the app is left alone.
          const bindAiLive = (activity, getRoot, esc) => {
              let timer = null;
              const paint = () => {
                  const node = getRoot()?.querySelector?.('[data-ext-live="ai"]');
                  if (node) {
                      const snap = activity.snapshot();
                      node.innerHTML = aiLiveHtml(snap, esc);
                      node.className = `ext-app-live${snap.active.length ? ' is-run' : ' is-idle'}`;
                  }
                  if (activity.busy() && !timer) timer = setInterval(paint, 1000);
                  if (!activity.busy() && timer) { clearInterval(timer); timer = null; }
              };
              const unsub = activity.subscribe(paint);
              paint();
              return () => { unsub(); if (timer) clearInterval(timer); timer = null; };
          };
          const aiActivity = createAiActivity();

          // ── App shell rendered inside this plugin's own container ──
          const appShell = (() => {
              const OVERLAY_ID = `libra-link-app-${extId.replace(/[^a-zA-Z0-9_-]+/g, '-')}`;
              // Shell features (same as the core's in-realm overlay):
              //   view.headerActions: [{ action, label, active, primary, title, data }] → buttons in the top bar
              //   view.flush: body without padding (the app lays out its own scrolling panes)
              //   data-ext-scroll="key": scroll position kept across re-renders while the key stays the same
              //   data-ext-change="action": dispatch on change with { ...dataset, value }
              //   .ext-gauge[data-ext-gauge-box] + input[type=range]: live repaint (data-ext-scale, data-ext-gauge-fmt)
              //   [data-ext-live="ai"]: live AI analysis panel, repainted in place while sdk.llm.call runs
              //   data-ext-confirm="message" (+ data-ext-confirm-label): ask before running the action;
              //     header actions take { confirm, confirmLabel, danger }
              //   while an action runs, the same button (same action and data-*) is busy and ignores clicks
              //   registerApp({ settingsPage: true }): "⚙ 설정" in the top bar opens a page built from manifest.settings
              //     (label, description, section, type, options, min/max); controls carry data-ext-setting="key"
              const confirmHtml = (c) => (c ? `<div class="ext-app-confirm-card" role="alertdialog" aria-modal="true"><p class="ext-app-confirm-msg">${esc(c.message)}</p><div class="ext-app-confirm-acts"><button type="button" class="ext-app-btn" data-ext-confirm-cancel="1">취소</button><button type="button" class="ext-app-btn danger-solid" data-ext-confirm-ok="1">${esc(c.label || '확인')}</button></div></div>` : '');
              const settingsPageHtml = (schema, values, esc) => {
                  const fields = (Array.isArray(schema) ? schema : []).filter(f => f && f.key && !f.hidden);
                  if (!fields.length) return '<div class="ext-app-card">바꿀 수 있는 설정이 없습니다.</div>';
                  const sections = [];
                  for (const f of fields) {
                      const name = String(f.section || '일반');
                      let sec = sections.find(x => x.name === name);
                      if (!sec) { sec = { name, fields: [] }; sections.push(sec); }
                      sec.fields.push(f);
                  }
                  const has = v => v !== undefined && v !== null && v !== '';
                  const control = (f) => {
                      const v = values && Object.prototype.hasOwnProperty.call(values, f.key) ? values[f.key] : f.defaultValue;
                      const type = String(f.type || 'string').toLowerCase();
                      const attr = `data-ext-setting="${esc(f.key)}" aria-label="${esc(f.label || f.key)}"`;
                      if (type === 'boolean') return `<label class="ext-switch"><input type="checkbox" ${attr}${v === true || v === 'true' ? ' checked' : ''}><span></span></label>`;
                      if (type === 'select') {
                          return `<select class="ext-app-select" ${attr}>${(Array.isArray(f.options) ? f.options : []).map((o) => {
                              const ov = o && typeof o === 'object' ? o.value : o;
                              const ol = o && typeof o === 'object' ? (o.label ?? o.value) : o;
                              return `<option value="${esc(ov)}"${String(ov) === String(v) ? ' selected' : ''}>${esc(ol)}</option>`;
                          }).join('')}</select>`;
                      }
                      if (type === 'number') return `<input class="ext-app-input" type="number" ${attr} value="${esc(v)}"${has(f.min) ? ` min="${esc(f.min)}"` : ''}${has(f.max) ? ` max="${esc(f.max)}"` : ''}${has(f.step) ? ` step="${esc(f.step)}"` : ''}>`;
                      if (type === 'textarea') return `<textarea class="ext-app-input" ${attr}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}>${esc(v)}</textarea>`;
                      return `<input class="ext-app-input" type="text" ${attr} value="${esc(v)}"${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}>`;
                  };
                  const wide = f => ['textarea'].includes(String(f.type || '').toLowerCase()) || f.wide === true;
                  return `<div class="ext-set"><div class="ext-set-top"><strong>⚙ 설정</strong><button type="button" class="ext-app-btn" data-ext-win-action="settings">← 돌아가기</button></div>${sections.map(sec => `<div class="ext-app-card"><h4>${esc(sec.name)}</h4>${sec.fields.map(f => `<div class="ext-set-row${wide(f) ? ' is-wide' : ''}"><div class="ext-set-text"><div class="ext-set-label">${esc(f.label || f.key)}</div>${f.description ? `<div class="ext-set-desc">${esc(f.description)}</div>` : ''}</div><div class="ext-set-ctl">${control(f)}</div></div>`).join('')}</div>`).join('')}<p class="ext-app-sub ext-set-foot">바꾸면 바로 저장됩니다. LIBRA 허브의 확장 설정과 같은 값입니다.</p></div>`;
              };
              const settingValueFrom = (field, t) => {
                  const type = String(field?.type || 'string').toLowerCase();
                  if (type === 'boolean') return { ok: true, value: Boolean(t?.checked) };
                  if (type === 'number') {
                      const raw = String(t?.value ?? '').trim();
                      const n = Number(raw);
                      if (!raw || !Number.isFinite(n)) return { ok: false, error: '숫자를 입력하세요.' };
                      const lim = v => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
                      const lo = lim(field.min);
                      const hi = lim(field.max);
                      return { ok: true, value: Math.min(hi ?? Infinity, Math.max(lo ?? -Infinity, n)) };
                  }
                  return { ok: true, value: String(t?.value ?? '') };
              };
              const winButtonsHtml = (hasSettings, settingsOpen) => `${hasSettings ? `<button type="button" class="ext-app-btn${settingsOpen ? ' is-active' : ''}" data-ext-win-action="settings" title="설정" aria-label="설정"><span class="ext-win-ico" aria-hidden="true">⚙</span><span class="ext-win-txt">⚙ 설정</span></button>` : ''}<button type="button" class="ext-app-btn" data-ext-win-action="refresh" title="새로고침" aria-label="새로고침"><span class="ext-win-ico" aria-hidden="true">↻</span><span class="ext-win-txt">새로고침</span></button><button type="button" class="ext-app-btn" data-ext-win-action="open-main" title="LIBRA 허브로" aria-label="LIBRA 허브로"><span class="ext-win-ico" aria-hidden="true">←</span><span class="ext-win-txt">← LIBRA</span></button><button type="button" class="ext-app-btn" data-ext-win-action="close" title="닫기" aria-label="닫기">✕</button>`;
              const settingsSchema = () => (Array.isArray(manifest.settings) ? manifest.settings : (Array.isArray(manifest.argsSchema) ? manifest.argsSchema : [])).filter(f => f && f.key);
              const hasSettingsPage = () => Boolean(appSpec?.settingsPage) && settingsSchema().length > 0;
              const actionKey = (action, node) => `${action}|${Object.entries(node?.dataset || {}).filter(([k]) => !String(k).startsWith('ext')).map(([k, v]) => `${k}=${v}`).sort().join('&')}`;
              const markBusy = (node, on) => {
                  if (!node) return;
                  try {
                      node.disabled = Boolean(on);
                      node.classList?.[on ? 'add' : 'remove']?.('is-busy');
                      if (on) node.setAttribute?.('aria-busy', 'true'); else node.removeAttribute?.('aria-busy');
                  } catch (_) {}
              };
              const headerActionsHtml = (view) => (Array.isArray(view?.headerActions) ? view.headerActions.filter(a => a && a.action) : []).map((a) => {
                  const data = Object.entries(a.data && typeof a.data === 'object' ? a.data : {})
                      .map(([k, v]) => ` data-${esc(String(k).replace(/[^a-z0-9-]/gi, '').toLowerCase())}="${esc(v)}"`).join('');
                  return `<button type="button" class="ext-app-btn${a.active ? ' is-active' : ''}${a.primary ? ' primary' : ''}${a.danger ? ' danger' : ''}" data-ext-action="${esc(a.action)}"${data}${a.confirm ? ` data-ext-confirm="${esc(a.confirm)}"` : ''}${a.confirmLabel ? ` data-ext-confirm-label="${esc(a.confirmLabel)}"` : ''}${a.title ? ` title="${esc(a.title)}"` : ''}>${esc(a.label || a.action)}</button>`;
              }).join('');
              const collectPayload = (node, scopeEl) => {
                  const payload = {};
                  for (const [k, v] of Object.entries(node?.dataset || {})) if (k !== 'extAction' && k !== 'extChange' && !k.startsWith('extConfirm')) payload[k] = v;
                  try {
                      (scopeEl?.querySelectorAll?.('input[name], select[name], textarea[name]') || []).forEach((f) => {
                          const name = f.getAttribute('name');
                          if (name) payload[name] = f.type === 'checkbox' ? Boolean(f.checked) : f.value;
                      });
                  } catch (_) {}
                  return payload;
              };
              const memoScroll = (root) => {
                  const memo = {};
                  try { (root?.querySelectorAll?.('[data-ext-scroll]') || []).forEach((n) => { memo[n.getAttribute('data-ext-scroll')] = Number(n.scrollTop || 0); }); } catch (_) {}
                  return memo;
              };
              const restoreScroll = (root, memo = {}) => {
                  try {
                      (root?.querySelectorAll?.('[data-ext-scroll]') || []).forEach((n) => {
                          const top = memo[n.getAttribute('data-ext-scroll')];
                          if (top) n.scrollTop = top;
                      });
                  } catch (_) {}
              };
              const paintFromInput = (input) => {
                  if (!input || String(input.type || '') !== 'range') return;
                  const box = input.closest?.('[data-ext-gauge-box]');
                  if (!box) return;
                  const min = Number(input.min || 0);
                  const max = Number(input.max || 100);
                  const v = Number(input.value);
                  const pct = max > min ? Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100)) : 0;
                  box.style?.setProperty?.('--pct', `${pct}%`);
                  const fmt = box.getAttribute?.('data-ext-gauge-fmt') || '';
                  const num = box.querySelector?.('[data-ext-gauge-num]');
                  if (num) num.textContent = fmt === 'signed' ? `${v > 0 ? '+' : ''}${v}` : (fmt === 'of' ? `${v}/${max}` : (fmt === 'pct' ? `${v}%` : String(v)));
                  let scale = null;
                  try { scale = JSON.parse(box.getAttribute?.('data-ext-scale') || 'null'); } catch (_) {}
                  if (Array.isArray(scale) && scale.length) {
                      let hit = scale[0];
                      for (const sc of scale) if (Number(sc?.[0]) <= v) hit = sc;
                      const label = box.querySelector?.('[data-ext-gauge-label]');
                      if (label) label.textContent = String(hit?.[1] ?? '');
                      if (hit?.[2]) box.style?.setProperty?.('--tone', String(hit[2]));
                  }
              };
              const close = async () => {
                  const doc = getDoc();
                  doc?.getElementById?.(OVERLAY_ID)?.remove?.();
                  if (appState?.escHandler) { try { doc?.removeEventListener?.('keydown', appState.escHandler, true); } catch (_) {} }
                  try { appState?.unbindLive?.(); } catch (_) {}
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
                  const scrollMemo = memoScroll(el);
                  const liveSnap = aiActivity.snapshot();
                  aiActivity.clearStale();
                  const hasSettings = hasSettingsPage();
                  const settingsOpen = hasSettings && Boolean(appState.settingsOpen);
                  const pageBody = settingsOpen ? settingsPageHtml(settingsSchema(), resolvedSettings(), esc) : body;
                  el.innerHTML = `<style>${APP_SHELL_CSS}</style>
                      <div class="ext-app-win" style="--ext-accent:${esc(appSpec.accent || '#d9b26a')}">
                          <div class="ext-app-hdr">
                              <div class="ext-app-titlewrap"><div class="ext-app-icon">${esc(appSpec.icon || '🧩')}</div>
                                  <div><div class="ext-app-title">${esc(view.title || appSpec.title || manifest.name || extId)}</div>${appSpec.subtitle ? `<div class="ext-app-sub">${esc(appSpec.subtitle)}</div>` : ''}</div></div>
                              <div class="ext-app-hdr-actions">
                                  ${settingsOpen ? '' : headerActionsHtml(view)}
                                  ${winButtonsHtml(hasSettings, settingsOpen)}
                              </div>
                          </div>
                          ${connected ? '' : '<div class="ext-app-badges"><span class="ext-app-badge">LIBRA 본체와 연결되지 않음 · 저장된 데이터만 표시</span></div>'}
                          ${badges.length ? `<div class="ext-app-badges">${badges.map(b => `<span class="ext-app-badge">${esc(b)}</span>`).join('')}</div>` : ''}
                          <div class="ext-app-live${liveSnap.active.length ? ' is-run' : ' is-idle'}" data-ext-live="ai">${aiLiveHtml(liveSnap, esc)}</div>
                          ${tabs.length && !settingsOpen ? `<div class="ext-app-tabs">${tabs.map(t => `<button type="button" class="ext-app-tab${t.id === active ? ' is-active' : ''}" data-ext-tab="${esc(t.id)}">${esc(t.label)}</button>`).join('')}</div>` : ''}
                          <div class="ext-app-body${view.flush && !settingsOpen ? ' is-flush' : ''}" data-ext-scroll="${settingsOpen ? '@settings' : `@body:${esc(active)}`}">${pageBody}</div>
                          ${view.footerHtml ? `<div class="ext-app-footer">${view.footerHtml}</div>` : ''}
                          <div class="ext-app-toast" data-ext-toast="1"></div>
                          <div class="ext-app-confirm${appState.confirm ? ' is-on' : ''}" data-ext-confirm-box="1">${confirmHtml(appState.confirm)}</div>
                      </div>`;
                  restoreScroll(el, scrollMemo);
                  return { view, tabs, badges, active };
              };
              const toast = (msg) => {
                  const node = appState?.el?.querySelector?.('[data-ext-toast="1"]');
                  if (!node) return;
                  node.textContent = String(msg || '');
                  node.classList.add('is-on');
                  setTimeout(() => node.classList.remove('is-on'), 2600);
              };
              // The pending confirmation is painted into its box in place, so values typed into forms survive.
              const paintConfirm = async () => {
                  if (!appState) return;
                  const box = appState.el?.querySelector?.('[data-ext-confirm-box="1"]');
                  if (!box) { await render(appState.activeTab || ''); return; }
                  box.innerHTML = confirmHtml(appState.confirm);
                  box.classList?.toggle?.('is-on', Boolean(appState.confirm));
                  if (appState.confirm) { try { box.querySelector?.('[data-ext-confirm-cancel]')?.focus?.(); } catch (_) {} }
              };
              const onClick = async (event) => {
                  if (!appState) return;
                  const t = event?.target;
                  if (t === appState.el) { await close(); return; }
                  if (t?.closest?.('[data-ext-confirm-ok]')) {
                      const pending = appState.confirm;
                      appState.confirm = null;
                      await paintConfirm();
                      if (pending) await runGuarded(pending.action, pending.payload, pending.key, null);
                      return;
                  }
                  if (t?.closest?.('[data-ext-confirm-cancel]') || (appState.confirm && t?.closest?.('[data-ext-confirm-box]') && !t?.closest?.('.ext-app-confirm-card'))) {
                      appState.confirm = null;
                      await paintConfirm();
                      return;
                  }
                  const win = t?.closest?.('[data-ext-win-action]')?.getAttribute?.('data-ext-win-action') || '';
                  if (win === 'close') { await close(); return; }
                  if (win === 'refresh') { await render(appState.activeTab); return; }
                  if (win === 'settings') {
                      appState.settingsOpen = !appState.settingsOpen;
                      appState.confirm = null;
                      await render(appState.activeTab);
                      return;
                  }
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
                  const payload = collectPayload(node, node.closest?.('[data-ext-form]') || appState.el);
                  const key = actionKey(action, node);
                  const confirmMessage = node?.getAttribute?.('data-ext-confirm') || '';
                  if (confirmMessage) {
                      appState.confirm = { action, payload, key, message: confirmMessage, label: node?.getAttribute?.('data-ext-confirm-label') || '' };
                      await paintConfirm();
                      return;
                  }
                  await runGuarded(action, payload, key, node);
              };
              const runAction = async (action, payload) => {
                  try {
                      const res = await appSpec.onAction(action, payload, appState.ctx);
                      if (res?.refresh !== false && appState) await render(appState.activeTab || '');
                      if (res?.toast) toast(res.toast);
                  } catch (err) {
                      toast(`오류: ${err?.message || err}`);
                  }
              };
              // While an action runs, clicking the same button again does nothing (no second AI call).
              const runGuarded = async (action, payload, key, node) => {
                  const st = appState;
                  if (!st) return;
                  if (st.busy.has(key)) { toast('이미 처리 중입니다. 잠시만 기다려 주세요.'); return; }
                  st.busy.add(key);
                  markBusy(node, true);
                  try { await runAction(action, payload); } finally { st.busy.delete(key); markBusy(node, false); }
              };
              const onChange = async (event) => {
                  if (!appState) return;
                  const t = event?.target;
                  // Controls on the built-in settings page save straight to this extension's settings.
                  const setKey = t?.closest?.('[data-ext-setting]')?.getAttribute?.('data-ext-setting') || '';
                  if (setKey) {
                      const field = settingsSchema().find(f => f.key === setKey);
                      if (!field) return;
                      const res = settingValueFrom(field, t);
                      if (res.ok) await settingsApi.set(setKey, res.value);
                      if (appState) await render(appState.activeTab || '');
                      toast(res.ok ? `⚙ ${field.label || field.key}: 저장했습니다.` : `⚠️ ${field.label || field.key}: ${res.error}`);
                      return;
                  }
                  if (typeof appSpec?.onAction !== 'function') return;
                  const node = t?.closest?.('[data-ext-change]');
                  const action = node?.getAttribute?.('data-ext-change') || '';
                  if (!action) return;
                  const payload = collectPayload(node, node.closest?.('[data-ext-form]') || null);
                  payload.value = t?.type === 'checkbox' ? Boolean(t.checked) : t?.value;
                  await runAction(action, payload);
              };
              const onInput = (event) => paintFromInput(event?.target);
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
                  el.addEventListener('change', onChange);
                  el.addEventListener('input', onInput);
                  const escHandler = (ev) => {
                      if (ev?.key !== 'Escape') return;
                      if (appState?.confirm) { appState.confirm = null; void paintConfirm(); return; }
                      void close();
                  };
                  try { doc.addEventListener('keydown', escHandler, true); } catch (_) {}
                  appState = { el, ctx: { ...ctx }, activeTab: '', escHandler, confirm: null, busy: new Set(), settingsOpen: ctx?.tab === '@settings' && hasSettingsPage() };
                  doc.body.appendChild(el);
                  const rendered = await render(ctx?.tab || '');
                  if (appState) appState.unbindLive = bindAiLive(aiActivity, () => appState?.el, esc);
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

          const normalizeDockSpec = (spec = {}) => {
              const id = String(spec.id || `dock_${++dockSeq}`).trim();
              return {
                  id,
                  label: String(spec.label || id).trim(),
                  shortLabel: String(spec.shortLabel || spec.label || id).trim(),
                  icon: String(spec.icon || '🧩').trim(),
                  placement: spec.placement === 'bar' || spec.placement === 'both' ? spec.placement : 'launchpad',
                  category: String(spec.category || '').trim(),
                  order: Number.isFinite(Number(spec.order)) ? Number(spec.order) : 50,
                  badge: spec.badge !== undefined && spec.badge !== null ? String(spec.badge) : '',
                  active: spec.active === true,
                  title: String(spec.title || spec.label || '').trim()
              };
          };
          const serializeDockButtons = () => [...dockButtons.values()].map(b => ({ ...b.spec }));
          // Widget specs travel without their onControl function; the core trims and checks the rest.
          const widgetPayload = (spec = {}) => {
              const out = {};
              for (const [k, v] of Object.entries(spec || {})) if (typeof v !== 'function') out[k] = v;
              return out;
          };
          const serializeDockWidgets = () => [...dockWidgets.values()].map(w => ({ ...w.spec }));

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
                  call: (system, user, o = {}) => aiActivity.track(o, () => request('llm.call', [system, user, o], Math.max(30000, Number(o?.timeoutMs || 0) + 5000, 180000))),
                  // { active: [{ title, startedAt }], recent: [{ title, ok, ms, endedAt, error }] } for this plugin's AI calls
                  activity: () => aiActivity.snapshot(),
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
                  registerDockButton: (spec = {}) => {
                      if (!caps.has('ui:slot')) throw makeError(`Capability denied for ${extId}: ui:slot`, 'CAPABILITY_DENIED');
                      const meta = normalizeDockSpec(spec);
                      dockButtons.set(meta.id, { spec: meta, onClick: typeof spec.onClick === 'function' ? spec.onClick : null });
                      if (connected) void request('dock.register', [meta], 4000).catch(() => {});
                      return () => {
                          dockButtons.delete(meta.id);
                          if (connected) void request('dock.unregister', [meta.id], 4000).catch(() => {});
                      };
                  },
                  updateDockButton: (id, patch = {}) => {
                      const bid = String(id || '').trim();
                      const cur = dockButtons.get(bid);
                      if (!cur) return false;
                      const merged = normalizeDockSpec({ ...cur.spec, ...patch, id: bid });
                      cur.spec = merged;
                      if (typeof patch.onClick === 'function') cur.onClick = patch.onClick;
                      if (connected) void request('dock.update', [bid, merged], 4000).catch(() => {});
                      return true;
                  },
                  // True once linked to a core that shows widgets in its floating bar (LIBRA 4.1+ with dockWidgets).
                  dockWidgetsSupported: () => Boolean(connected && Array.isArray(coreInfo?.features) && coreInfo.features.includes('dockWidgets')),
                  registerDockWidget: (spec = {}) => {
                      if (!caps.has('ui:slot')) throw makeError(`Capability denied for ${extId}: ui:slot`, 'CAPABILITY_DENIED');
                      const id = String(spec.id || `widget_${++dockSeq}`).trim();
                      const payload = { ...widgetPayload(spec), id };
                      dockWidgets.set(id, { spec: payload, onControl: typeof spec.onControl === 'function' ? spec.onControl : null });
                      if (connected) void request('dockWidget.register', [payload], 4000).catch(() => {});
                      return () => {
                          if (!dockWidgets.delete(id)) return;
                          if (connected) void request('dockWidget.unregister', [id], 4000).catch(() => {});
                      };
                  },
                  updateDockWidget: (id, patch = {}) => {
                      const wid = String(id || '').trim();
                      const cur = dockWidgets.get(wid);
                      if (!cur) return false;
                      cur.spec = { ...cur.spec, ...widgetPayload(patch), id: wid };
                      if (typeof patch.onControl === 'function') cur.onControl = patch.onControl;
                      if (connected) void request('dockWidget.update', [wid, cur.spec], 4000).catch(() => {});
                      return true;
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
              return toTransferable({ ...manifest, pluginName, hooks: hookList, app, dockButtons: serializeDockButtons(), dockWidgets: serializeDockWidgets() });
          };
          const applyRegistration = (res) => {
              coreInfo = { coreVersion: res?.coreVersion || '', protocol: res?.protocol || PROTOCOL, features: Array.isArray(res?.features) ? res.features.map(String) : [] };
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
              },
              'storage.exportScope': async ([scopeId]) => ({
                  ok: true,
                  scopeId: String(scopeId || currentScope || 'global'),
                  entries: await storageApi.exportScope(scopeId)
              }),
              'storage.importScope': async ([scopeId, entries, mode]) => {
                  const targetScope = String(scopeId || currentScope || 'global');
                  const written = await storageApi.importScope(targetScope, entries || {}, mode || 'restore');
                  const h = await ensureHooks();
                  if (typeof h?.onChatCopied === 'function') {
                      try { await h.onChatCopied({ scopeId: targetScope, sourceScopeId: '', reason: 'backup-restore' }); } catch (_) {}
                  }
                  return { ok: true, scopeId: targetScope, written };
              },
              'dock.invoke': async ([buttonId, ctx]) => {
                  const entry = dockButtons.get(String(buttonId || '').trim());
                  if (!entry) return { ok: false, reason: 'dock_button_not_found' };
                  if (typeof entry.onClick === 'function') {
                      const res = await entry.onClick(ctx || {});
                      return res === undefined ? { ok: true } : toTransferable(res);
                  }
                  return { ok: true };
              },
              'dockWidget.invoke': async ([widgetId, controlId, ctx]) => {
                  const entry = dockWidgets.get(String(widgetId || '').trim());
                  if (!entry) return { ok: false, reason: 'dock_widget_not_found' };
                  if (typeof entry.onControl === 'function') {
                      const res = await entry.onControl(String(controlId || ''), ctx || {});
                      return res === undefined ? { ok: true } : toTransferable(res);
                  }
                  return { ok: true };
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
              dockButtons.clear();
              dockWidgets.clear();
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

  const PLUGIN_ID = 'libra.lore.reranker';
  const PLUGIN_VERSION = '1.3.0';
  const LR_CSS = `
    .lr-wrap{display:flex;flex-direction:column;gap:12px}
    .lr-list{display:flex;flex-direction:column;gap:8px}
    .lr-item{background:#0c0f15;border:1px solid #232836;border-radius:11px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}
    .lr-item.is-on{border-color:rgba(73,210,155,.45)}
    .lr-item.is-off{opacity:.62;border-color:rgba(243,124,124,.38)}
    .lr-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .lr-title{font-weight:700;font-size:13px}
    .lr-meta{font-size:11.5px;color:#9aa2b3}
    .lr-pills{display:flex;gap:4px;flex-wrap:wrap}
    .lr-body{font-size:12px;color:#cfd5e3;white-space:pre-wrap;line-height:1.45}
    .lr-pre{background:#0c0f15;border:1px solid #232836;border-radius:10px;padding:10px;font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;color:#cfd5e3;max-height:240px;overflow:auto}
    .lr-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .lr-item.is-in{border-color:rgba(73,210,155,.45)}
    .lr-rank{margin:0;padding-left:22px;display:flex;flex-direction:column;gap:6px;font-size:13px}
    .lr-rank li{line-height:1.45}
    .lr-rank .lr-body{margin-top:2px}
    .lr-why{display:inline-block;font-size:11px;font-weight:700;padding:1px 8px;border-radius:999px;background:#1a2030;color:#9aa2b3;margin-left:6px;white-space:nowrap;vertical-align:1px}
    .lr-why.is-pinned{background:rgba(96,165,250,.16);color:#93c5fd}
    .lr-why.is-hard{background:rgba(73,210,155,.14);color:#6ee7b7}
    .lr-why.is-soft{background:rgba(241,194,91,.14);color:#f1c25b}
    .lr-why.is-out{background:rgba(243,124,124,.14);color:#f3a0a0}
    .lr-why.is-host{background:rgba(167,139,250,.16);color:#c4b5fd}
    .lr-dropped{font-size:12px;color:#9aa2b3;margin-top:8px;line-height:1.5}
    .lr-raw{margin-top:8px;font-size:12px;color:#9aa2b3}.lr-raw summary{cursor:pointer}
    .lr-pin-sel{width:auto;min-width:112px}
  `;
  const SOURCE_LABEL = { char: '캐릭터 로어', global: '공용 로어', local: '채팅 로어', custom: '직접 지정' };
  const PIN_LABEL = { auto: '자동', force_on: '항상 넣기', force_off: '빼기' };
  // Why an entry was picked, in words.
  const whyLabel = (e) => (e.matchType === 'pinned'
    ? (e.pinState === 'force_on' ? '📌 항상 넣기로 고정' : '항상 켜진 로어')
    : (e.matchType === 'hard' ? '🔑 키워드 일치' : (e.matchType === 'soft' ? '≈ 내용이 비슷함' : '')));
  const fmtClock = (ts) => {
    const d = new Date(Number(ts) || 0);
    const p = v => String(v).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  // ── "RisuAI already put this lore in" ──
  // RisuAI drops @@ decorator lines and fills {{…}} macros before inserting an entry, so an entry is compared line by
  // line, around its macros, with markup and spacing ignored.
  const normalizeForMatch = (s = '') => String(s || '')
    .replace(/<[^>]{1,80}>/g, ' ')
    .replace(/[*_`~#>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const loreFragments = (content = '') => {
    const out = [];
    for (const line of String(content || '').split(/\n+/)) {
      if (/^\s*@{1,3}[a-z_]/i.test(line)) continue;
      for (const piece of line.split(/\{\{[^{}]*\}\}/)) {
        const n = normalizeForMatch(piece);
        if (n.length >= 8) out.push(n);
      }
    }
    // The longest pieces say the most; a handful is enough and keeps the check fast on long prompts.
    return out.sort((a, b) => b.length - a.length).slice(0, 8);
  };
  const HOST_MATCH_SHARE = 0.6;
  // Share (0-1) of an entry's text found in the normalized prompt; 0 when the entry is too short to tell.
  const shareInPrompt = (content, hay) => {
    if (!hay) return 0;
    const frags = loreFragments(content);
    const total = frags.reduce((n, f) => n + f.length, 0);
    if (!total) return 0;
    let hit = 0;
    for (const f of frags) if (hay.includes(f)) hit += f.length;
    return hit / total;
  };

  const getHostApi = () => (typeof risuai !== 'undefined' && risuai) || (typeof Risuai !== 'undefined' && Risuai) || null;
  const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cloneObj = (v) => { try { return JSON.parse(JSON.stringify(v)); } catch (_) { return v; } };

  const stripAuxBlocksForLoreScan = (text = '') => String(text || '')
    .replace(/<thinking\b[^>]*>[\s\S]*?<\/thinking>/gi, ' ')
    .replace(/<thoughts?\b[^>]*>[\s\S]*?<\/thoughts?>/gi, ' ')
    .replace(/<reasoning\b[^>]*>[\s\S]*?<\/reasoning>/gi, ' ')
    .replace(/<((?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar))\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar)\b[^>]*\/?>/gi, ' ')
    .replace(/<(?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar)(?:\s+[^<>]*)?$/gi, ' ')
    .replace(/<ooc\b[^>]*>[\s\S]*?<\/ooc>/gi, ' ')
    .replace(/<lb-xnai\b[^>]*>[\s\S]*?<\/lb-xnai>/gi, ' ')
    .replace(/\[\[(?:비밀|secret)(?:[^\]]*)\]\][\s\S]*?\[\[\/\s*(?:비밀|secret)\s*\]\]/gi, ' ')
    .replace(/\[\[(?:공개|reveal)(?:\s+[^\]]*)?\]\]/gi, ' ')
    .replace(/\{\{(?:inlay|img)::[^}]*\}\}/gi, ' ')
    .replace(/<img\b[^>]*\/?>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const isUtilityLoreEntry = (entry = {}) => {
    const key = String(entry?.key || '');
    const title = String(entry?.comment || entry?.title || '');
    const keyTitle = `${key} ${title}`.trim();
    const content = String(entry?.cleanContent !== undefined ? entry.cleanContent : (entry?.content || '')).trim();
    if (/(?:^|[\s,._-])(?:lb-?xnai|xnai|nai-?tags?|image-?tags?|img-?tags?|asset-?tags?|sd-?prompt|comfyui)\b/i.test(keyTitle)) return true;
    if (/\.(?:lb|extra|css|js|json|html)\b/i.test(keyTitle)) return true;
    if (/^(?:css|style|script|macro|regex|cbs|tts|bgm|sfx)\b/i.test(title || key)) {
      if (/(?:<style|<script|\{\{|::|^\s*[.#@]|\b(?:font-|display:|padding:|margin:|background:))/im.test(content)) return true;
    }
    if (/^\s*#{1,4}\s*(?:character\s+image\s+tags?|image\s+tags?|nai\s+tags?|sd\s+tags?|asset\s+tags?)\b/im.test(content)) return true;
    const weightedTags = content.match(/(?:\d+(?:\.\d+)?::[^:\n]{1,60}::)/g);
    if (weightedTags && weightedTags.length >= 3) return true;
    if (/<(?:style|script)\b/i.test(content)) {
      const stripped = content.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '').trim();
      if (stripped.length < 40) return true;
    }
    return false;
  };

  const parseLoreDecorators = (rawContent = '') => {
    const lines = String(rawContent || '').replace(/\r\n?/g, '\n').split('\n');
    const bodyLines = [];
    let forceState = 'none';
    let priority = 0;
    const excludeKeys = [];
    let inHeader = true;
    for (const line of lines) {
      const tr = line.trim();
      if (inHeader && tr.startsWith('@@')) {
        if (/^@@activate\b/i.test(tr)) forceState = 'activate';
        else if (/^@@dont_activate\b/i.test(tr)) forceState = 'deactivate';
        else if (/^@@priority\s+(-?\d+)/i.test(tr)) priority = Number(RegExp.$1) || 0;
        else if (/^@@exclude_keys\s+(.+)/i.test(tr)) {
          RegExp.$1.split(',').map(s => s.trim()).filter(Boolean).forEach(k => excludeKeys.push(k));
        }
        continue;
      }
      if (tr !== '') inHeader = false;
      bodyLines.push(line);
    }
    return {
      content: bodyLines.join('\n').trim(),
      forceState,
      priority,
      excludeKeys,
    };
  };

  const tokenize = (text = '') => {
    const s = String(text || '').normalize('NFKC').toLowerCase();
    const out = [];
    const words = s.match(/[\p{L}\p{N}_]+/gu) || [];
    for (const w of words) {
      out.push(`w:${w}`);
      if (w.length >= 2) {
        for (let i = 0; i < w.length - 1; i += 1) out.push(`g:${w.slice(i, i + 2)}`);
      }
    }
    return out;
  };

  const bm25fScores = (queryText, docs) => {
    const qTokens = tokenize(queryText);
    if (!qTokens.length || !docs.length) return docs.map(() => 0);
    const k1 = 1.2;
    const b = 0.65;
    const fieldCount = docs[0].fields.length;
    const avgLens = Array.from({ length: fieldCount }, (_, fi) => {
      const total = docs.reduce((sum, d) => sum + Math.max(1, d.fields[fi].tokens.length), 0);
      return total / Math.max(1, docs.length);
    });
    const df = new Map();
    const docTFs = docs.map((d) => {
      const union = new Set();
      const fieldMaps = d.fields.map((f) => {
        const tf = new Map();
        for (const tok of f.tokens) {
          tf.set(tok, (tf.get(tok) || 0) + 1);
          union.add(tok);
        }
        return tf;
      });
      for (const tok of union) df.set(tok, (df.get(tok) || 0) + 1);
      return fieldMaps;
    });
    const N = docs.length;
    const uniqueQ = [...new Set(qTokens)];
    return docs.map((d, di) => {
      let score = 0;
      for (const qt of uniqueQ) {
        const n = df.get(qt) || 0;
        if (!n) continue;
        const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
        let tfWeighted = 0;
        for (let fi = 0; fi < fieldCount; fi += 1) {
          const f = d.fields[fi];
          const tf = docTFs[di][fi].get(qt) || 0;
          if (!tf) continue;
          const norm = 1 - b + b * (Math.max(1, f.tokens.length) / Math.max(1, avgLens[fi]));
          tfWeighted += f.weight * (tf / norm);
        }
        if (tfWeighted > 0) score += idf * ((tfWeighted * (k1 + 1)) / (tfWeighted + k1));
      }
      return score;
    });
  };

  const matchCommaKeys = (keysStr, scanTextLower, useRegex = false) => {
    const raw = String(keysStr || '').trim();
    if (!raw || !scanTextLower) return false;
    if (useRegex) {
      try {
        const re = new RegExp(raw, 'i');
        return re.test(scanTextLower);
      } catch (_) {}
    }
    const keys = raw.split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
    return keys.some(k => scanTextLower.includes(k));
  };

  const manifest = {
    id: PLUGIN_ID,
    name: 'Lore Reranker',
    version: PLUGIN_VERSION,
    description: 'AI를 부르지 않고 최근 대화와 맞는 로어만 골라 넣습니다. RisuAI가 이미 넣은 로어는 겹치지 않게 빼고, 상태창·OOC 태그 속 글자는 검색에서 빼며, 채팅마다 항상 넣거나 뺄 로어를 정할 수 있습니다.',
    capabilities: ['memory:read', 'prompt:live', 'prompt:read', 'storage:scoped', 'ui:slot'],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: '로어 골라 넣기 사용', description: '끄면 이 확장이 고른 로어를 AI에게 보내지 않습니다.', section: '일반' },
      { key: 'maxEntries', type: 'number', defaultValue: 12, min: 1, max: 40, label: '한 번에 넣을 로어 수', description: '맞는 정도가 높은 것부터 넣고, 넘치는 것은 뺍니다.', section: '고르는 기준' },
      { key: 'excludeUtilityLore', type: 'boolean', defaultValue: true, label: '이미지 태그·유틸리티 로어 자동 매칭 제외', description: 'lb-xnai, 이미지 태그, CSS·스크립트 등 보조 로어는 자동 검색에서 뺍니다. "항상 넣기"로 직접 고정하면 포함됩니다.', section: '고르는 기준' },
      { key: 'stripAuxBlocks', type: 'boolean', defaultValue: true, label: '상태창·OOC·생각 태그는 검색에서 빼기', description: '<statusdata>·<ooc>·<thinking> 안의 글자로는 로어를 고르지 않습니다.', section: '고르는 기준' },
    ],
  };

  const factory = (sdk) => {
    let stopped = false;
    let lastEvaluation = null;
    let lastTestResult = null;
    let lastTestQuery = '';
    let filterQuery = '';
    let filterMode = 'all'; // 'all' | 'active' | 'pinned'
    let lastLive = null; // what the last reply actually got: { at, count, skipped: [{ uid, title }], sawHost }
    let lastHostHay = ''; // RisuAI's last prompt (normalized), so the studio preview leaves out the same entries
    let lastBudgetMeta = null; // { budgetChars, totalBudgetChars, budgetTokens, budgetSource, budgetAt }

    const settings = () => sdk.settings.getAll();
    const resolveScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      try {
        const s = await sdk.memory.getScope();
        if (s?.scopeId) return String(s.scopeId);
      } catch (_) {}
      return 'global';
    };

    const loadPins = async (scopeId) => {
      const data = await sdk.storage.getItem('pins', scopeId).catch(() => null);
      return data && typeof data === 'object' ? { ...data } : {};
    };
    const savePins = async (scopeId, pins) => {
      await sdk.storage.setItem('pins', pins && typeof pins === 'object' ? pins : {}, scopeId);
    };

    const collectLoreEntries = async (explicitEntries = null) => {
      if (Array.isArray(explicitEntries)) {
        return explicitEntries.map((e, idx) => ({
          uid: String(e?.uid || e?.id || `custom:${idx}:${e?.key || e?.comment || ''}`),
          key: String(e?.key || ''),
          secondkey: String(e?.secondkey || ''),
          comment: String(e?.comment || e?.title || ''),
          content: String(e?.content || ''),
          source: String(e?.source || 'custom'),
          alwaysActive: Boolean(e?.alwaysActive),
          selective: Boolean(e?.selective),
          useRegex: Boolean(e?.useRegex),
          enabled: e?.enabled !== false,
          insertorder: Number(e?.insertorder ?? 100),
        }));
      }
      const api = getHostApi();
      const entries = [];
      const pushList = (list, source) => {
        if (!Array.isArray(list)) return;
        list.forEach((e, idx) => {
          if (!e || typeof e !== 'object') return;
          entries.push({
            uid: String(e.uid || e.id || `${source}:${idx}:${e.key || e.comment || ''}`),
            key: String(e.key || ''),
            secondkey: String(e.secondkey || ''),
            comment: String(e.comment || e.title || ''),
            content: String(e.content || ''),
            source,
            alwaysActive: Boolean(e.alwaysActive),
            selective: Boolean(e.selective),
            useRegex: Boolean(e.useRegex),
            enabled: e.enabled !== false,
            insertorder: Number(e.insertorder ?? 100),
          });
        });
      };
      try {
        const charObj = typeof api?.getCharacter === 'function' ? await api.getCharacter() : null;
        if (charObj) {
          pushList(charObj.globalLore, 'global');
          pushList(charObj.lorebook, 'char');
          const ci = typeof api?.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex() : 0;
          const chi = typeof api?.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex() : Number(charObj.chatPage || 0);
          const chatObj = typeof api?.getChatFromIndex === 'function'
            ? await api.getChatFromIndex(ci, chi)
            : (Array.isArray(charObj.chats) ? charObj.chats[chi] : null);
          if (chatObj?.localLore) pushList(chatObj.localLore, 'local');
        }
      } catch (_) {}
      return entries;
    };

    const readRecentChatText = async () => {
      const api = getHostApi();
      try {
        const ci = typeof api?.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex() : 0;
        const chi = typeof api?.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex() : 0;
        const chatObj = typeof api?.getChatFromIndex === 'function'
          ? await api.getChatFromIndex(ci, chi)
          : (await api?.getCharacter?.())?.chats?.[0];
        const msgs = Array.isArray(chatObj?.message) ? chatObj.message : [];
        return msgs.slice(-4).map(m => String(m?.data ?? m?.content ?? '')).join('\n');
      } catch (_) {
        return '';
      }
    };

    const evaluate = async (options = {}) => {
      const cfg = settings();
      const scopeId = await resolveScope(options);
      const pins = await loadPins(scopeId);
      const rawEntries = await collectLoreEntries(options.entries || null);
      const rawScan = [options.queryText || '', options.recentText || ''].filter(Boolean).join('\n');
      const useStrip = options.stripAuxBlocks !== undefined ? Boolean(options.stripAuxBlocks) : cfg.stripAuxBlocks !== false;
      const excludeUtility = options.excludeUtilityLore !== undefined ? Boolean(options.excludeUtilityLore) : cfg.excludeUtilityLore !== false;
      const scanText = useStrip ? stripAuxBlocksForLoreScan(rawScan) : String(rawScan || '').trim();
      const scanLower = scanText.toLowerCase();
      const maxEntries = Math.max(1, Math.min(40, Number(options.maxEntries || cfg.maxEntries || 12)));
      const explicitBudget = Number(options.maxChars || options.budgetChars || 0);
      const resolvedBudget = explicitBudget > 0 ? explicitBudget : (Number(lastBudgetMeta?.budgetChars || 0) || 20000);
      const maxChars = Math.max(200, Math.min(300000, resolvedBudget));

      const prepared = rawEntries.map((entry) => {
        const dec = parseLoreDecorators(entry.content);
        const pinState = pins[entry.uid] || 'auto';
        const effectiveOff = !entry.enabled || pinState === 'force_off' || (pinState === 'auto' && dec.forceState === 'deactivate')
          || dec.excludeKeys.some(k => scanLower.includes(k.toLowerCase()));
        const utilityExcluded = Boolean(excludeUtility && pinState === 'auto' && isUtilityLoreEntry({ ...entry, cleanContent: dec.content }));
        const hardKeyHit = matchCommaKeys(entry.key, scanLower, entry.useRegex);
        const secondHit = !entry.selective || !entry.secondkey || matchCommaKeys(entry.secondkey, scanLower, entry.useRegex);
        const hardMatched = Boolean(hardKeyHit && secondHit);
        const forcedOn = pinState === 'force_on' || (pinState === 'auto' && (entry.alwaysActive || dec.forceState === 'activate'));
        return {
          ...entry,
          pinState,
          cleanContent: dec.content,
          decoratorPriority: dec.priority,
          effectiveOff,
          utilityExcluded,
          forcedOn,
          hardMatched,
        };
      });

      const utilityExcludedList = prepared.filter(e => !e.effectiveOff && e.utilityExcluded);
      const activePool = prepared.filter(e => !e.effectiveOff && !e.utilityExcluded && e.cleanContent);
      const docs = activePool.map(e => ({
        fields: [
          { weight: 3.0, tokens: tokenize(e.key) },
          { weight: 2.4, tokens: tokenize(e.comment) },
          { weight: 1.0, tokens: tokenize(e.cleanContent) },
        ],
      }));
      const bmScores = bm25fScores(scanText, docs);

      const scored = activePool.map((e, i) => {
        const bm25 = Number(bmScores[i] || 0);
        const matchType = e.forcedOn ? 'pinned' : (e.hardMatched ? 'hard' : (bm25 >= 0.45 ? 'soft' : 'none'));
        const score = (e.forcedOn ? 1000 : 0) + (e.hardMatched ? 100 : 0) + bm25 + (e.decoratorPriority * 0.1) + (e.insertorder * 0.001);
        return { ...e, bm25: Number(bm25.toFixed(3)), matchType, score: Number(score.toFixed(3)) };
      });

      const candidates = scored
        .filter(e => e.matchType !== 'none')
        .sort((a, b) => b.score - a.score);

      // Entries RisuAI already put in its own prompt are left out, and their room goes to the next ones.
      const hay = typeof options.hostHay === 'string' ? options.hostHay : (options.hostPrompt ? normalizeForMatch(options.hostPrompt) : '');
      const inHost = [];
      const fresh = [];
      for (const item of candidates) {
        if (hay && shareInPrompt(item.content, hay) >= HOST_MATCH_SHARE) inHost.push({ ...item, inHostPrompt: true });
        else fresh.push(item);
      }

      const selected = [];
      const dropped = [];
      let usedChars = 0;
      for (const item of fresh) {
        const title = item.comment || item.key || item.uid;
        const line = `- [${title}] (${item.matchType}): ${item.cleanContent}`;
        const overCount = selected.length >= maxEntries;
        const overChars = !overCount && selected.length > 0 && (usedChars + line.length + 2 > maxChars);
        if (overCount || overChars) {
          dropped.push({ ...item, dropReason: overCount ? 'count' : 'chars', entryChars: line.length });
          continue;
        }
        selected.push({ ...item, formattedLine: line, entryChars: line.length });
        usedChars += line.length + 1;
      }

      const promptBlock = selected.length
        ? `[Lore Reranker | active=${selected.length}]\n${selected.map(s => s.formattedLine).join('\n')}`
        : '';
      const usedPromptChars = promptBlock.length;
      const clipped = dropped.some(d => d.dropReason === 'chars');
      const result = {
        scopeId,
        scanText,
        selected,
        dropped,
        inHost,
        utilityExcluded: utilityExcludedList,
        checkedHost: Boolean(hay),
        totalEntries: rawEntries.length,
        promptBlock,
        usedChars: usedPromptChars,
        budgetChars: maxChars,
        maxEntries,
        clipped,
      };
      lastEvaluation = result;
      return result;
    };

    const setPin = async (uid, state = 'auto', options = {}) => {
      const scopeId = await resolveScope(options);
      const pins = await loadPins(scopeId);
      const next = ['auto', 'force_on', 'force_off'].includes(state) ? state : 'auto';
      if (next === 'auto') delete pins[String(uid)];
      else pins[String(uid)] = next;
      await savePins(scopeId, pins);
      return pins;
    };

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Lore Reranker',
      subtitle: '대화에 맞는 로어만 골라 넣고, 채팅마다 항상 넣거나 뺄 로어를 정합니다',
      settingsPage: true,
      icon: '📚',
      accent: '#60a5fa',
      order: 45,
      getBadge: async (ctx = {}) => {
        const pins = await loadPins(await resolveScope(ctx));
        const pinCount = Object.keys(pins).length;
        return pinCount ? `고정 ${pinCount}` : (lastEvaluation ? `로어 ${lastEvaluation.selected.length}` : '대기');
      },
      render: async (ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        const cfg = settings();
        const pins = await loadPins(scopeId);
        const entries = await collectLoreEntries(null);
        const recentText = await readRecentChatText();
        const ctxBudget = Number(ctx?.budgetChars || 0);
        if (ctxBudget > 0 && (!lastBudgetMeta || Number(ctx?.budgetTokens || 0) !== lastBudgetMeta.budgetTokens || Number(ctx?.budgetAt || 0) >= Number(lastBudgetMeta.budgetAt || 0))) {
          lastBudgetMeta = {
            budgetChars: ctxBudget,
            totalBudgetChars: Number(ctx?.totalBudgetChars || 0),
            budgetTokens: Number(ctx?.budgetTokens || 0),
            budgetSource: ctx?.budgetSource === 'dynamic' ? 'dynamic' : 'core',
            budgetAt: Number(ctx?.budgetAt || Date.now()),
          };
        }
        const activeBudgetChars = Number(lastBudgetMeta?.budgetChars || 0) || undefined;
        const activeBudgetSource = lastBudgetMeta?.budgetSource || 'core';
        const ev = await evaluate({ scopeId, queryText: recentText, entries, hostHay: lastHostHay, budgetChars: activeBudgetChars });
        const byUid = new Map(ev.selected.map(s => [s.uid, s]));
        const inHostUids = new Set(ev.inHost.map(e => e.uid));
        const utilityExcludedUids = new Set((ev.utilityExcluded || []).map(e => e.uid));

        const fq = filterQuery.trim().toLowerCase();
        const activeCount = entries.filter(e => byUid.has(e.uid)).length;
        const pinnedCount = entries.filter(e => (pins[e.uid] || 'auto') !== 'auto').length;
        const filteredEntries = entries.filter((e) => {
          const pState = pins[e.uid] || 'auto';
          if (filterMode === 'active' && !byUid.has(e.uid)) return false;
          if (filterMode === 'pinned' && pState === 'auto') return false;
          if (fq) {
            const hay = `${e.comment || ''}\n${e.key || ''}\n${e.content || ''}`.toLowerCase();
            if (!hay.includes(fq)) return false;
          }
          return true;
        });

        const droppedMap = new Map(ev.dropped.map(d => [d.uid, d]));
        const titleOf = e => e.comment || e.key || e.uid;
        const rankHtml = (list, withBody) => `<ol class="lr-rank">${list.map(e => `<li><b>${escHtml(titleOf(e))}</b><span class="lr-why is-${escHtml(e.matchType)}">${escHtml(whyLabel(e))}</span>${withBody ? `<div class="lr-body">${escHtml(String(e.cleanContent || e.content || '').slice(0, 140))}${String(e.cleanContent || e.content || '').length > 140 ? '…' : ''}</div>` : ''}</li>`).join('')}</ol>`;
        const droppedHtml = (list) => {
          if (!list.length) return '';
          const byChars = list.filter(d => d.dropReason === 'chars').length;
          const byCount = list.filter(d => d.dropReason === 'count').length;
          const reasonSummary = byChars && byCount
            ? ` (글자 수 초과 ${byChars}건 · 개수 초과 ${byCount}건)`
            : (byChars ? ` (글자 수 초과 ${byChars}건)` : (byCount ? ` (개수 초과 ${byCount}건)` : ''));
          const hint = byChars && byCount
            ? '(LIBRA 허브 → 확장 계층 설정의 확장 프롬프트 예산(토큰)이나 ⚙ 설정의 로어 수를 늘릴 수 있습니다)'
            : (byChars
              ? '(LIBRA 허브 → 확장 계층 설정에서 확장 프롬프트 예산(토큰)을 늘리면 더 들어갑니다)'
              : '(⚙ 설정에서 \'한 번에 넣을 로어 수\'를 늘릴 수 있습니다)');
          return `<div class="lr-dropped">자리가 모자라 뺀 로어 ${list.length}건${escHtml(reasonSummary)}: ${list.slice(0, 8).map(d => escHtml(titleOf(d))).join(', ')}${list.length > 8 ? ' …' : ''} <span class="ext-app-sub">${escHtml(hint)}</span></div>`;
        };
        const utilityExcludedHtml = (list) => (list && list.length
          ? `<div class="lr-dropped">유틸리티·이미지 로어 ${list.length}건 자동 제외: ${list.slice(0, 8).map(d => escHtml(titleOf(d))).join(', ')}${list.length > 8 ? ' …' : ''} <span class="ext-app-sub">(⚙ 설정에서 끌 수 있고, 개별 로어는 "항상 넣기"로 포함 가능)</span></div>`
          : '');

        const budgetLabel = `사용 ${ev.usedChars.toLocaleString()} / ${ev.budgetChars.toLocaleString()}자 (본체 통합 예산${activeBudgetSource === 'dynamic' ? ' · 동적 재분배' : ''})`;
        const pickedHtml = `<div class="ext-app-card">
          <h4>📥 다음 응답에 넣을 로어 ${ev.selected.length}건 <span class="ext-app-sub">최근 메시지 4개 기준 · ${escHtml(budgetLabel)}</span></h4>
          ${cfg.enabled === false ? '<div class="ext-app-sub">로어 골라 넣기가 꺼져 있어 아무것도 넣지 않습니다. ⚙ 설정에서 켤 수 있습니다.</div>'
            : (ev.selected.length ? rankHtml(ev.selected, false) : '<div class="ext-app-sub">지금 대화와 맞는 로어가 없어 넣지 않습니다.</div>')}
          ${cfg.enabled === false ? '' : droppedHtml(ev.dropped)}
          ${cfg.enabled !== false && !ev.checkedHost ? '<div class="lr-dropped">⏳ RisuAI 중복 제외 대기 중: 아직 이번 세션에서 응답을 보내지 않아 RisuAI가 이미 넣는 로어가 빠지지 않은 미리보기입니다. 한 번 응답을 보내면 겹치는 로어는 제외되고 빈자리가 채워집니다.</div>' : ''}
          ${cfg.enabled !== false && ev.inHost.length ? `<div class="lr-dropped">RisuAI가 이미 넣은 로어 ${ev.inHost.length}건은 겹치지 않게 뺍니다: ${ev.inHost.slice(0, 8).map(d => escHtml(titleOf(d))).join(', ')}${ev.inHost.length > 8 ? ' …' : ''}</div>` : ''}
          ${cfg.enabled === false ? '' : utilityExcludedHtml(ev.utilityExcluded)}
          ${lastLive ? `<div class="ext-app-sub" style="margin-top:6px">지난 응답(${fmtClock(lastLive.at)})에는 ${lastLive.count}건을 넣었습니다.${lastLive.skipped.length ? ` RisuAI가 이미 넣은 ${lastLive.skipped.length}건은 뺐습니다.` : ''}${lastLive.sawHost ? '' : ' (RisuAI 프롬프트를 받지 못해 겹침은 확인하지 못했습니다)'}</div>` : ''}
        </div>`;

        const filterBarHtml = `<div class="ext-app-card">
          <div class="lr-row">
            <input class="ext-app-input" data-ext-change="lr-filter-q" value="${escHtml(filterQuery)}" placeholder="제목·키워드·내용 검색..." style="flex:1;min-width:160px">
            <div class="lr-pills">
              <button type="button" class="ext-app-btn${filterMode === 'all' ? ' is-active' : ''}" data-ext-action="lr-filter-mode" data-mode="all">전체 ${entries.length}</button>
              <button type="button" class="ext-app-btn${filterMode === 'active' ? ' is-active' : ''}" data-ext-action="lr-filter-mode" data-mode="active">들어감 ${activeCount}</button>
              <button type="button" class="ext-app-btn${filterMode === 'pinned' ? ' is-active' : ''}" data-ext-action="lr-filter-mode" data-mode="pinned">직접 정함 ${pinnedCount}</button>
            </div>
          </div>
        </div>`;

        const statusChip = (e, pState, sel) => {
          if (sel) return `<span class="lr-why is-${escHtml(sel.matchType)}">들어감 · ${escHtml(whyLabel(sel))}</span>`;
          if (pState === 'force_off') return '<span class="lr-why is-out">빼 둠</span>';
          if (!e.enabled) return '<span class="lr-why">로어북에서 꺼짐</span>';
          if (utilityExcludedUids.has(e.uid)) return '<span class="lr-why">유틸리티 로어 제외</span>';
          if (inHostUids.has(e.uid)) return '<span class="lr-why is-host">RisuAI가 이미 넣음 · 겹치지 않게 뺌</span>';
          const dropItem = droppedMap.get(e.uid);
          if (dropItem) {
            return dropItem.dropReason === 'count'
              ? '<span class="lr-why is-out">개수 초과로 빠짐</span>'
              : '<span class="lr-why is-out">글자 수 초과로 빠짐</span>';
          }
          return '';
        };

        const listHtml = entries.length
          ? `${pickedHtml}${filterBarHtml}${filteredEntries.length ? `<div class="lr-list">${filteredEntries.map((e) => {
            const pState = pins[e.uid] || 'auto';
            const sel = byUid.get(e.uid);
            const title = titleOf(e);
            return `<div class="lr-item ${pState === 'force_off' ? 'is-off' : (sel ? 'is-in' : '')}">
              <div class="lr-top">
                <div><div class="lr-title">${escHtml(title)}${statusChip(e, pState, sel)}</div><div class="lr-meta">${escHtml(SOURCE_LABEL[e.source] || e.source)}${e.key ? ` · 키워드: ${escHtml(e.key)}` : ''} · ${e.content.length.toLocaleString()}자</div></div>
                <select class="ext-app-select lr-pin-sel" data-ext-change="lr-pin-select" data-uid="${escHtml(e.uid)}" aria-label="${escHtml(title)}: 넣는 방식">
                  ${['auto', 'force_on', 'force_off'].map(v => `<option value="${v}"${pState === v ? ' selected' : ''}>${PIN_LABEL[v]}</option>`).join('')}
                </select>
              </div>
              <div class="lr-body">${escHtml(e.content.slice(0, 180))}${e.content.length > 180 ? '…' : ''}</div>
            </div>`;
          }).join('')}</div>` : '<div class="ext-app-card">검색 조건에 맞는 로어가 없습니다.</div>'}`
          : '<div class="ext-app-card">이 캐릭터와 채팅에 등록된 로어가 없습니다.</div>';

        const tr = lastTestResult;
        const testTabHtml = `<div class="lr-wrap">
          <div class="ext-app-card" data-ext-form="lr-test">
            <h4>🔍 이 문장이면 어떤 로어가 들어갈까?</h4>
            <p class="ext-app-sub" style="margin:0 0 8px">대화 대신 아래 문장만으로 골라 봅니다. 채팅과 설정은 바뀌지 않습니다.</p>
            <div class="lr-row">
              <input class="ext-app-input" name="query" value="${escHtml(lastTestQuery)}" placeholder="예: 종탑의 황금 열쇠를 꺼낸다" style="flex:1">
              <button type="button" class="ext-app-btn primary" data-ext-action="lr-test">골라 보기</button>
            </div>
          </div>
          ${tr ? `<div class="ext-app-card">
            <h4>결과: 넣을 로어 ${tr.selected.length}건${tr.dropped.length ? ` · 자리가 모자라 뺀 로어 ${tr.dropped.length}건` : ''} <span class="ext-app-sub">사용 ${tr.usedChars.toLocaleString()} / ${tr.budgetChars.toLocaleString()}자</span></h4>
            ${tr.selected.length ? rankHtml(tr.selected, true) : '<div class="ext-app-sub">이 문장과 맞는 로어가 없습니다.</div>'}
            ${droppedHtml(tr.dropped)}
            ${utilityExcludedHtml(tr.utilityExcluded)}
            ${tr.promptBlock ? `<details class="lr-raw"><summary>AI에게 보내는 원문 보기</summary><div class="lr-pre">${escHtml(tr.promptBlock)}</div></details>` : ''}
          </div>` : ''}
        </div>`;

        return {
          headerBadges: [
            `로어 ${entries.length}건`,
            `넣을 로어 ${ev.selected.length}건`,
            `사용 ${ev.usedChars.toLocaleString()} / ${ev.budgetChars.toLocaleString()}자`,
            Object.keys(pins).length ? `직접 정함 ${Object.keys(pins).length}개` : '',
          ].filter(Boolean),
          headerActions: Object.keys(pins).length ? [{ action: 'lr-clear-pins', label: '모두 자동으로', danger: true, confirm: `이 채팅에서 "항상 넣기"·"빼기"로 정한 로어 ${Object.keys(pins).length}개를 모두 자동으로 되돌립니다.`, confirmLabel: '자동으로 되돌리기' }] : [],
          tabs: [
            { id: 'entries', label: '📚 로어 목록', html: `<style>${LR_CSS}</style><div class="lr-wrap">${listHtml}</div>` },
            { id: 'test', label: '🔍 시험해 보기', html: `<style>${LR_CSS}</style>${testTabHtml}` },
          ],
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        if (action === 'lr-filter-q') {
          filterQuery = String(payload.value || '');
          return { ok: true };
        }
        if (action === 'lr-filter-mode') {
          filterMode = ['all', 'active', 'pinned'].includes(payload.mode) ? payload.mode : 'all';
          return { ok: true };
        }
        if (action === 'lr-pin' || action === 'lr-pin-select') {
          const state = String(action === 'lr-pin-select' ? payload.value : payload.state);
          await setPin(payload.uid, state, { scopeId });
          const toast = state === 'force_on' ? '📌 이 채팅에서는 항상 넣습니다.' : (state === 'force_off' ? '🚫 이 채팅에서는 넣지 않습니다.' : '↺ 대화에 맞으면 넣도록 되돌렸습니다.');
          return { ok: true, toast };
        }
        if (action === 'lr-clear-pins') {
          await savePins(scopeId, {});
          return { ok: true, toast: '↺ 이 채팅의 로어를 모두 자동으로 되돌렸습니다.' };
        }
        if (action === 'lr-test') {
          lastTestQuery = String(payload.query || '');
          if (!lastTestQuery.trim()) return { ok: false, refresh: false, toast: '시험할 문장을 입력하세요.' };
          lastTestResult = await evaluate({ scopeId, queryText: lastTestQuery });
          return { ok: true, toast: `🔍 ${lastTestResult.selected.length}건을 골랐습니다.` };
        }
        if (action === 'lr-setting') {
          const k = String(payload.key || '');
          if (k === 'stripAuxBlocks' || k === 'excludeUtilityLore') await sdk.settings.set(k, payload.value === true || payload.value === 'true');
          else if (k === 'maxEntries') {
            const n = Number(payload.value);
            if (Number.isFinite(n)) await sdk.settings.set(k, n);
          }
          return { ok: true, toast: '⚙ 설정을 저장했습니다.' };
        }
        return { ok: false, refresh: false };
      },
    });

    const selfCheck = () => ({ ok: !stopped, pluginId: PLUGIN_ID, version: PLUGIN_VERSION, checks: { ready: true } });

    const apiPublic = Object.freeze({
      evaluate,
      setPin,
      getPins: (opts = {}) => resolveScope(opts).then(loadPins),
      stripAuxBlocksForLoreScan,
      isUtilityLoreEntry,
      parseLoreDecorators,
      shareInPrompt: (content, prompt) => shareInPrompt(content, normalizeForMatch(prompt)),
      getLastLive: () => (lastLive ? { ...lastLive, skipped: lastLive.skipped.slice() } : null),
      selfCheck,
    });
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_LoreRerankerAPI = apiPublic;

    const cleanup = () => {
      stopped = true;
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_LoreRerankerAPI === apiPublic) {
        try { delete globalThis.LIBRA_LoreRerankerAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async contributePrompt(turnContext = {}) {
        const cfg = settings();
        if (cfg.enabled === false) return [];
        const scopeId = turnContext.scopeId || turnContext.scope?.scopeId || (await resolveScope({}));
        const recentText = await readRecentChatText();
        const hostPrompt = typeof turnContext.hostPrompt === 'string' ? turnContext.hostPrompt : '';
        lastHostHay = hostPrompt ? normalizeForMatch(hostPrompt) : '';
        const ctxBudget = Number(turnContext?.budgetChars || 0);
        if (ctxBudget > 0) {
          lastBudgetMeta = {
            budgetChars: ctxBudget,
            totalBudgetChars: Number(turnContext?.totalBudgetChars || 0),
            budgetTokens: Number(turnContext?.budgetTokens || 0),
            budgetSource: Number(turnContext?.budgetPass || 1) >= 2 ? 'dynamic' : 'core',
            budgetAt: Date.now(),
          };
        }
        const res = await evaluate({
          scopeId,
          queryText: String(turnContext.userText || ''),
          recentText,
          hostHay: lastHostHay,
          budgetChars: ctxBudget > 0 ? ctxBudget : undefined,
        });
        lastLive = {
          at: Date.now(),
          count: res.selected.length,
          skipped: res.inHost.map(e => ({ uid: e.uid, title: e.comment || e.key || e.uid })),
          sawHost: Boolean(hostPrompt),
        };
        if (!res.promptBlock) return [];
        return [{
          id: `${PLUGIN_ID}:live`,
          tier: 'live',
          label: 'loreReranker',
          priority: 'conditional',
          relevance: 0.72,
          clipped: Boolean(res.clipped),
          text: res.promptBlock,
        }];
      },
      selfCheck,
      cleanup,
    };
  };

  LibraLink.define(manifest, factory, { pluginName: 'libra_lore_reranker' });
})();
