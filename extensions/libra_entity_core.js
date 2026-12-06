//@name libra_entity_core
//@display-name LIBRA Entity Core
//@author rusinus12-droid
//@api 3.0
//@version 2.2.2
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_entity_core.js
//@allowed-ipc libra_world_manager

// Copyright (c) 2026 rusinus12-droid · LIBRA 라이선스 1.0
// 원작자의 명시적 허가 없는 리버스 엔지니어링 · 분석 · 개조 · 재배포를 금지합니다.
// 전문: https://github.com/rusinus12-droid/LIBRA_World_Manager/blob/main/LICENSE.txt

(() => {
  'use strict';

  // <libra-link-sdk version="1.4.0">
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
              return toTransferable({ ...manifest, pluginName, hooks: hookList, app, dockButtons: serializeDockButtons() });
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
   * Unified Character Continuity & Deterministic Chat Reader layer for LIBRA World Manager v4.
   * Combines:
   *   1) Entity tracker   per-character state from L0 turn packets (CAST, E-axis attributes &
   *                       relations, 6 mind branches, body signals, dialogue voice signature,
   *                       optional AI continuity profile).
   *   2) 6-Domain Reader  integrated deterministic GRADIA chat reader (zero LLM calls):
   *                       previous & scene variance, body state & sleep depth gauge, world
   *                       off-screen dynamics, intimacy & barrier gauges, seeded relsim,
   *                       dialogue cadence scan, and per-chat body/bond/intimacy cards.
   *
   * Prompt routing:
   *   - archive tier : [Entity Core Archive] (required) + [Entity Core Cards] (optional)
   *   - live tier    : [Entity Core Live] (required) + [Entity Core Readings] (optional)
   */

  const PLUGIN_ID = 'libra.entity.core';
  const PLUGIN_NAME = 'LIBRA Entity Core';
  const PLUGIN_VERSION = '2.2.2';
  const STATE_KEY = 'state';
  const CARDS_KEY = 'cards';
  const TURN_ID_MEMORY = 240;
  const LIMITS = Object.freeze({ entities: 60, relations: 120, copresence: 120, branchItems: 5, goals: 5, body: 4, attributes: 16, history: 6, voiceSamples: 6, locks: 6, timeline: 300 });

  const manifest = Object.freeze({
    id: PLUGIN_ID,
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '인물 연속성·채팅 판독 통합 계층. 인물 상태·동기·말투·관계와 6대 판독 도메인(기억·몸/수면·세계·정사·연애·화술)·게이지·카드를 추적하고, 선택하면 AI 연결로 인물 프로필을 분석합니다.',
    author: 'rusinus12-droid',
    homepage: 'https://github.com/rusinus12-droid/LIBRA_World_Manager',
    order: { bucket: 'normal', priority: 20 },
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
      { key: 'aiMaxEntities', type: 'number', defaultValue: 3, min: 1, max: 6, step: 1, label: '한 번에 분석할 인물 수', section: 'AI 분석' },
      { key: 'readerEnabled', type: 'boolean', defaultValue: true, label: '6대 도메인 채팅 판독 사용', description: 'AI 호출 없이 결정론적 규칙으로 기억·몸/수면·세계·정사·연애·화술을 판독합니다.', section: '채팅 판독 (6대 도메인)' },
      { key: 'enablePrevious', type: 'boolean', defaultValue: true, label: '기억 · PREVIOUS 가드레일', section: '채팅 판독 (6대 도메인)' },
      { key: 'enableBodyState', type: 'boolean', defaultValue: true, label: '몸 상태 · 수면 게이지', section: '채팅 판독 (6대 도메인)' },
      { key: 'enableWorldDynamics', type: 'boolean', defaultValue: true, label: '세계 · 장면 밖 움직임', section: '채팅 판독 (6대 도메인)' },
      { key: 'enableIntimacy', type: 'boolean', defaultValue: true, label: '정사 · 게이지', section: '채팅 판독 (6대 도메인)' },
      { key: 'enableRelSim', type: 'boolean', defaultValue: true, label: '연애 · 억결 · 관계 시뮬레이터', section: '채팅 판독 (6대 도메인)' },
      { key: 'enableDialogue', type: 'boolean', defaultValue: true, label: '화술 · 대화 스캔', section: '채팅 판독 (6대 도메인)' },
      {
        key: 'sceneVariance',
        type: 'select',
        defaultValue: 'low',
        options: [
          { value: 'off', label: '끄기' },
          { value: 'low', label: '약하게 (기본)' },
          { value: 'medium', label: '보통' },
          { value: 'high', label: '강하게' }
        ],
        label: '장면 변수 강도',
        section: '채팅 판독 (6대 도메인)'
      }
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
  const DEFAULT_CARDS = () => ({
    bodyCards: [],
    bondCards: [],
    intimacyCards: [],
    relsimProfiles: [],
    npcDispositions: []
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
  const DEFAULT_READER_STATE = () => ({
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
  const normalizeReaderState = (raw = {}) => {
    const def = DEFAULT_READER_STATE();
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
  const emptyState = (scopeId = 'global') => ({
    version: 2,
    scopeId,
    updatedAt: 0,
    entities: {},
    relations: {},
    copresence: {},
    reader: DEFAULT_READER_STATE(),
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
      version: 2,
      scopeId,
      entities,
      relations: src.relations && typeof src.relations === 'object' ? src.relations : {},
      copresence: src.copresence && typeof src.copresence === 'object' ? src.copresence : {},
      reader: normalizeReaderState(src.reader),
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
  // Integrated 6-Domain Chat Reader (ported from GRADIA Reader)
  // ══════════════════════════════════════════════════════════════════════════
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

  const collectKnownCharacters = (combinedText = '', cards = {}, continuityState = null, entities = null) => {
    const names = [];
    const pushName = (raw) => {
      const clean = compactText(raw || '', 60);
      if (!clean || clean === '@persona') return;
      if (!names.some(existing => existing.toLowerCase() === clean.toLowerCase())) names.push(clean);
    };
    const tracked = Object.values(entities && typeof entities === 'object' ? entities : {})
      .sort((a, b) => Number(b?.lastSeen || 0) - Number(a?.lastSeen || 0));
    for (const e of tracked) {
      const n = compactText(e?.name || '', 60);
      if (n && combinedText.includes(n)) pushName(n);
    }
    const contChars = Array.isArray(continuityState?.characters) ? continuityState.characters : [];
    for (const c of contChars) {
      const n = compactText(c?.name || c?.canonicalName || '', 60);
      if (n && combinedText.includes(n)) pushName(n);
    }
    for (const card of (cards?.bodyCards || [])) {
      const n = compactText(card?.name || '', 60);
      if (n && combinedText.includes(n)) pushName(n);
    }
    for (const card of (cards?.intimacyCards || [])) {
      const n = compactText(card?.name || '', 60);
      if (n && combinedText.includes(n)) pushName(n);
    }
    for (const card of (cards?.bondCards || [])) {
      const toName = compactText(card?.to || '', 60);
      if (toName && combinedText.includes(toName)) pushName(toName);
    }
    if (!names.length && tracked.length) pushName(tracked[0]?.name || '');
    if (!names.length && contChars.length) pushName(contChars[0]?.name || contChars[0]?.canonicalName || '');
    return names;
  };

  // Reading lines built from a gauge; the reader and user edits both use them, so a corrected gauge reads the same.
  const illnessFindingOf = (name, ill) => ({ person: name, title: `${name} · 질환 (${ill.label})`, body: `회복 예상 ${ensureArray(ill.days)[0]}~${ensureArray(ill.days)[1]}일 · 징후: ${ill.signs}` });
  const injuryFindingOf = (name, inj) => ({ person: name, title: `${name} · 외상/부상 (${inj.text})`, body: `치유 범위 ${inj.healDays} · 무리한 동작 주의` });
  const periodFindingOf = (name, period, card = null) => ({ person: name, title: `${name} · 월경 ${period.day}일차`, body: `생리 진행 중${card?.cycleLengthDays ? ` (설정 주기 ${card.cycleLengthDays}일)` : ''}` });
  const sleepFindingOf = (name, sl) => ({ person: name, title: `${name} · 수면 게이지 (${sl.tier})`, body: `깊이 ${sl.depth}/${BODY_STATE_SLEEP_MAX_DEPTH} · 각성도 ${sl.wakefulness}%${sl.asleep ? ' (수면 중)' : ' (막 기상함)'}` });
  const intimacyFindingOf = (name, g) => ({
    person: name,
    title: `${name} · 정사 게이지${g.position ? ` (${g.position})` : ''}`,
    body: [`흥분 ${g.excitement}`, `윤활 ${g.lubrication}%`, `절정 ${g.climax}%${g.climaxTriggered ? '(달성)' : ''}`, g.barrier?.state ? `피임: ${g.barrier.label || g.barrier.state}` : ''].filter(Boolean).join(' · ')
  });
  const relsimHoldFindingOf = (pairKey, pair) => ({
    pair: pairKey, act: pair.lastAct, success: pair.lastOutcome?.success, percent: pair.lastOutcome?.percent, roll: pair.lastOutcome?.roll,
    title: `주인공 ↔ ${pair.to} · 관계 유지 (${RELSIM_STAGE_KO[pair.stage] || pair.stage})`,
    body: `호감 ${pair.affinity} · 신뢰 ${pair.trust} · 긴장 ${pair.tension}`
  });
  const worldReadingsOf = (list = []) => ensureArray(list).filter(entry => entry.status !== 'ended').slice(-6).map(entry => ({
    kind: entry.kind,
    status: entry.status,
    title: `${entry.kindKo || entry.kind} · ${WORLD_DYNAMICS_STATUS_LABELS[entry.status] || entry.status}`,
    body: `${entry.summary}${entry.dueInDays ? ` (예정 ${entry.dueInDays}일 기준)` : ''}`
  }));
  const sleepTierOf = (depth, asleep) => (!asleep ? '각성' : (depth >= 120 ? '깊은 수면' : depth >= 60 ? '안정 수면' : '얕은 잠'));

  const analyzePreviousAndVariance = (turn, snapshot, readerState, varianceLevel = 'low', explicitCont = null) => {
    const out = [];
    const snapCont = snapshot?.continuityState || {};
    const passCont = explicitCont || turn?.continuityState || {};
    const mergedChars = [
      ...(Array.isArray(passCont?.characters) ? passCont.characters : []),
      ...(Array.isArray(snapCont?.characters) ? snapCont.characters : [])
    ];
    const seenChars = new Set();
    for (const ch of mergedChars) {
      const name = compactText(ch?.name || ch?.canonicalName || '', 40);
      const summary = compactText(ch?.status || ch?.summary || ch?.activeGoal || '', 120);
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
      const label = compactText(ev?.title || ev?.summary || ev?.text || '', 120);
      if (label) out.push({ title: '장면 직전 세계선', body: label });
    }
    const head = compactText(snapshot?.lastSceneHead || turn?.summary || '', 160);
    if (head) out.push({ title: '직전 장면 연결점', body: head });

    let variance = null;
    const level = ['off', 'low', 'medium', 'high'].includes(String(varianceLevel || 'low').toLowerCase())
      ? String(varianceLevel || 'low').toLowerCase()
      : 'low';
    if (level !== 'off') {
      const hist = readerState.gauges.sceneVarianceHistory || { lastCategory: '', lastIndex: -1, consecutiveCount: 0 };
      const cats = Object.keys(SCENE_VARIANCE_POOLS).filter(c => c !== hist.lastCategory);
      const seed = `${turn?.id || turn?.turnIdx || 0}|${turn?.userText || ''}|${turn?.assistantText || ''}`;
      const cat = cats[fnv1a32(`${seed}:cat`) % cats.length] || 'inner';
      const pool = SCENE_VARIANCE_POOLS[cat];
      const idx = fnv1a32(`${seed}:idx`) % pool.length;
      readerState.gauges.sceneVarianceHistory = {
        lastCategory: cat,
        lastIndex: idx,
        consecutiveCount: cat === hist.lastCategory ? (hist.consecutiveCount + 1) : 1
      };
      variance = { level, category: cat, categoryLabel: SCENE_VARIANCE_LABELS[cat] || cat, text: pool[idx] };
    }
    return { items: out.slice(0, 6), variance };
  };

  const analyzeBodyAndSleep = (turn, cards, readerState, continuityState, entities) => {
    const combined = `${String(turn?.userText || '')}\n${String(turn?.assistantText || '')}`;
    const turnIdx = Math.max(0, Number(turn?.turnIdx || 0));
    const names = collectKnownCharacters(combined, cards, continuityState, entities);
    const primaryTarget = names[0] || '주인공';
    const findings = [];
    const key = primaryTarget.toLowerCase();
    const prevBody = readerState.gauges.body[key] && typeof readerState.gauges.body[key] === 'object'
      ? { ...readerState.gauges.body[key] }
      : { name: primaryTarget, illnesses: [], injuries: [], symptoms: [], period: { active: false, day: 0, startedTurn: 0 }, contraception: '', recovered: [], lastUpdatedTurn: turnIdx };
    const card = (cards?.bodyCards || []).find(c => String(c?.name || '').trim().toLowerCase() === key);

    for (const [illKey, spec] of Object.entries(BODY_STATE_ILLNESS)) {
      if (spec.pattern.test(combined) && !prevBody.illnesses.find(i => i.key === illKey)) {
        prevBody.illnesses.push({ key: illKey, label: spec.label, days: spec.days, signs: spec.signs, startedTurn: turnIdx });
      }
    }
    if (BODY_STATE_INJURY_RE.test(combined)) {
      const m = combined.match(BODY_STATE_INJURY_RE);
      prevBody.injuries = [...prevBody.injuries.slice(-3), { text: compactText(m?.[0] || '부상', 40), healDays: '3~7일(경상)/10~21일(중등)', startedTurn: turnIdx }];
    }
    if (BODY_STATE_SYMPTOM_RE.test(combined)) {
      const m = combined.match(BODY_STATE_SYMPTOM_RE);
      if (m?.[0] && !prevBody.symptoms.includes(m[0])) prevBody.symptoms = [...prevBody.symptoms.slice(-4), m[0]];
    }
    if (BODY_STATE_MEDICATION_RE.test(combined)) {
      const m = combined.match(BODY_STATE_MEDICATION_RE);
      findings.push({ person: primaryTarget, title: `${primaryTarget} · 투약/처치`, body: `약물·치료 반영됨 (${compactText(m?.[0] || '처치', 30)})` });
    }
    if (BODY_STATE_RECOVERY_RE.test(combined) && (prevBody.illnesses.length || prevBody.injuries.length)) {
      prevBody.recovered.push(...prevBody.illnesses.map(i => i.label), ...prevBody.injuries.map(i => i.text));
      prevBody.illnesses = [];
      prevBody.injuries = [];
      prevBody.symptoms = [];
    }
    const statedDay = (() => {
      const m = combined.match(/(?:생리|월경|period)\s*(?:day\s*)?([1-7])\s*(?:일\s*(?:째|차))?/i);
      return m ? Number(m[1]) : null;
    })();
    if (BODY_STATE_PERIOD_ENDED_RE.test(combined)) {
      prevBody.period = { active: false, day: 0, startedTurn: prevBody.period?.startedTurn || turnIdx };
    } else if (BODY_STATE_PERIOD_START_RE.test(combined)) {
      prevBody.period = { active: true, day: statedDay || 1, startedTurn: turnIdx };
    } else if (BODY_STATE_PERIOD_ONGOING_RE.test(combined)) {
      prevBody.period = { active: true, day: statedDay || Math.min(7, Math.max(1, (prevBody.period?.day || 0) + 1)), startedTurn: prevBody.period?.startedTurn || turnIdx };
    } else if (prevBody.period?.active) {
      const nextDay = (prevBody.period.day || 1) + 1;
      const cycleLen = Math.max(3, Math.min(8, Number(card?.periodDurationDays || 5)));
      prevBody.period = nextDay > cycleLen
        ? { active: false, day: 0, startedTurn: prevBody.period.startedTurn }
        : { active: true, day: nextDay, startedTurn: prevBody.period.startedTurn };
    }
    prevBody.lastUpdatedTurn = turnIdx;
    readerState.gauges.body[key] = prevBody;

    for (const ill of prevBody.illnesses) findings.push(illnessFindingOf(primaryTarget, ill));
    for (const inj of prevBody.injuries) findings.push(injuryFindingOf(primaryTarget, inj));
    if (prevBody.period?.active) findings.push(periodFindingOf(primaryTarget, prevBody.period, card));
    if (card?.constitution) findings.push({ person: primaryTarget, title: `${primaryTarget} · 체질 카드`, body: compactText(card.constitution, 100) });

    const prevSleep = readerState.gauges.sleep[key] && typeof readerState.gauges.sleep[key] === 'object'
      ? { ...readerState.gauges.sleep[key] }
      : { name: primaryTarget, depth: 0, wakefulness: 100, asleep: false, tier: '각성', lastUpdatedTurn: turnIdx };
    let depth = clamp(prevSleep.depth, 0, BODY_STATE_SLEEP_MAX_DEPTH, 0);
    let asleep = Boolean(prevSleep.asleep);
    if (BODY_STATE_SLEEP_WAKE_RE.test(combined)) { depth = 0; asleep = false; }
    else if (BODY_STATE_SLEEP_ONSET_RE.test(combined)) { depth = Math.min(BODY_STATE_SLEEP_MAX_DEPTH, Math.max(45, depth + 45)); asleep = true; }
    else if (asleep) { depth = Math.min(BODY_STATE_SLEEP_MAX_DEPTH, depth + 20); }
    const wakefulness = Math.round(100 - (depth / BODY_STATE_SLEEP_MAX_DEPTH) * 92);
    const tier = sleepTierOf(depth, asleep);
    readerState.gauges.sleep[key] = { name: primaryTarget, depth, wakefulness, asleep, tier, lastUpdatedTurn: turnIdx };
    if (asleep || BODY_STATE_SLEEP_WAKE_RE.test(combined)) findings.push(sleepFindingOf(primaryTarget, readerState.gauges.sleep[key]));
    return findings.slice(0, 8);
  };

  const analyzeWorldDynamics = (turn, readerState) => {
    const combined = `${String(turn?.userText || '')}\n${String(turn?.assistantText || '')}`;
    const turnIdx = Math.max(0, Number(turn?.turnIdx || 0));
    const list = Array.isArray(readerState.gauges.worldDynamics) ? readerState.gauges.worldDynamics.slice() : [];
    for (const item of list) {
      if (item.status === 'ended') continue;
      if (WORLD_DYNAMICS_ENDED_RE.test(combined) && combined.includes(item.keyword || '')) { item.status = 'ended'; continue; }
      const elapsed = Math.max(0, turnIdx - Number(item.startedTurn || 0));
      if (item.dueInDays > 0 && elapsed >= item.dueInDays) item.status = 'surfaced';
      else if (item.dueInDays > 0) item.status = 'not_due';
    }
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
      const snippet = compactText(combined.slice(Math.max(0, (match.index || 0) - 24), (match.index || 0) + 68), 96);
      const alreadyEnded = WORLD_DYNAMICS_ENDED_RE.test(combined);
      const existing = list.find(entry => entry.kind === kind && entry.status !== 'ended');
      if (existing) {
        existing.summary = snippet;
        if (dueInDays > 0 && !existing.dueInDays) existing.dueInDays = dueInDays;
        if (alreadyEnded) existing.status = 'ended';
      } else {
        list.push({ id: `${kind}:${fnv1a32(snippet).toString(36)}`, kind, kindKo: labelKo, keyword: compactText(match[0], 24), summary: snippet, dueInDays, startedTurn: turnIdx, status: alreadyEnded ? 'ended' : (dueInDays > 1 ? 'not_due' : 'surfaced') });
      }
    }
    readerState.gauges.worldDynamics = list.slice(-16);
    return worldReadingsOf(readerState.gauges.worldDynamics);
  };

  const analyzeIntimacy = (turn, cards, readerState, continuityState, entities) => {
    const combined = `${String(turn?.userText || '')}\n${String(turn?.assistantText || '')}`;
    const turnIdx = Math.max(0, Number(turn?.turnIdx || 0));
    const names = collectKnownCharacters(combined, cards, continuityState, entities);
    const target = names[0] || '상대';
    const key = target.toLowerCase();
    const isIntimate = BODY_STATE_SEX_RE.test(combined) || INTIMACY_POSITIONS.some(([, re]) => re.test(combined));
    const prev = readerState.gauges.intimacy[key] && typeof readerState.gauges.intimacy[key] === 'object'
      ? { ...readerState.gauges.intimacy[key] }
      : { name: target, gender: '', climax: 0, ejaculation: 0, lubrication: 0, excitement: 0, climaxTriggered: false, ejaculationTriggered: false, interruptedBrink: false, haltedByNpc: false, barrier: { state: '', rewornAfterSlip: false }, position: '', stimulatedParts: [], lastUpdatedTurn: turnIdx };
    if (!isIntimate && prev.excitement <= 0 && prev.climax <= 0) return [];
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
      for (const [posLabel, posRe] of INTIMACY_POSITIONS) { if (posRe.test(combined)) { prev.position = posLabel; break; } }
      for (const bKey of ['condom_failed', 'condom_slip_risk', 'withdrawal', 'pill', 'none', 'condom']) {
        if (BODY_STATE_CONTRACEPTION[bKey].pattern.test(combined)) {
          prev.barrier = { state: bKey, label: BODY_STATE_CONTRACEPTION[bKey].label, rewornAfterSlip: bKey === 'condom' && prev.barrier?.state === 'condom_slip_risk' };
          break;
        }
      }
      prev.lastUpdatedTurn = turnIdx;
      readerState.gauges.intimacy[key] = prev;
    } else {
      prev.excitement = Math.max(0, prev.excitement - 35);
      prev.climax = Math.max(0, prev.climax - 45);
      prev.ejaculation = Math.max(0, prev.ejaculation - 45);
      prev.lubrication = Math.max(0, prev.lubrication - 30);
      prev.climaxTriggered = false;
      prev.ejaculationTriggered = false;
      prev.lastUpdatedTurn = turnIdx;
      readerState.gauges.intimacy[key] = prev;
      if (prev.excitement === 0 && prev.climax === 0) return [];
    }
    return [intimacyFindingOf(target, prev)];
  };

  const analyzeRelSim = (turn, cards, readerState, continuityState, entities) => {
    const userText = String(turn?.userText || '');
    const combined = `${userText}\n${String(turn?.assistantText || '')}`;
    const turnIdx = Math.max(0, Number(turn?.turnIdx || 0));
    const names = collectKnownCharacters(combined, cards, continuityState, entities);
    const responder = names[0] || '상대';
    const actor = '주인공';
    const pairKey = `@persona::${responder.toLowerCase()}`;
    const pairs = readerState.gauges.relsim.pairs;
    const bondCard = (cards?.bondCards || []).find(c => String(c?.to || '').trim().toLowerCase() === responder.toLowerCase());
    const prevPair = pairs[pairKey] && typeof pairs[pairKey] === 'object'
      ? { ...pairs[pairKey] }
      : { from: '@persona', to: responder, stage: RELSIM_STAGES.includes(bondCard?.stage) ? bondCard.stage : 'stranger', affinity: 45, trust: 45, tension: 20, activeSession: '', lastAct: '', lastOutcome: null, lastUpdatedTurn: turnIdx };
    const readings = [];
    let matchedAct = null;
    for (const [actKey, pattern, actKo, basePct] of RELSIM_ACT_PATTERNS) {
      if (pattern.test(combined)) { matchedAct = { actKey, actKo, basePct }; break; }
    }
    if (matchedAct) {
      const { actKey, actKo, basePct } = matchedAct;
      const stageIdx = Math.max(0, RELSIM_STAGES.indexOf(prevPair.stage));
      const stageBonus = stageIdx * 6;
      const toneBonus = bondCard?.tone === 'warm' ? 8 : (bondCard?.tone === 'cold' ? -10 : 0);
      const percent = clamp(basePct + stageBonus + toneBonus + Math.round((prevPair.affinity - 45) * 0.35), 10, 95, basePct);
      const roll = seededRoll(`${turn?.id || turnIdx}|${pairKey}|${actKey}|${userText.slice(0, 80)}`);
      const success = roll < percent;
      if (success) {
        prevPair.affinity = clamp(prevPair.affinity + 8, 0, 100, prevPair.affinity);
        prevPair.trust = clamp(prevPair.trust + 6, 0, 100, prevPair.trust);
        if (stageIdx < RELSIM_STAGES.length - 1 && (actKey === 'confession' || actKey === 'reunion' || prevPair.affinity >= 65)) prevPair.stage = RELSIM_STAGES[stageIdx + 1];
      } else {
        prevPair.tension = clamp(prevPair.tension + 10, 0, 100, prevPair.tension);
      }
      if (['date', 'care_hospital', 'intimate'].includes(actKey)) prevPair.activeSession = actKey;
      const intentFn = RELSIM_ACT_INTENT_KO[actKey] || ((a, b) => `${koJosa(a, '이/가')} ${b}에게 관계 행동을 한다`);
      const outcomeFn = RELSIM_OUTCOME_TEXT_KO[actKey]?.[success ? 0 : 1];
      const beat = outcomeFn ? outcomeFn(responder) : `${responder}의 반응이 장면에 남는다`;
      prevPair.lastAct = actKey;
      prevPair.lastOutcome = { act: actKey, success, percent, roll, turnIdx };
      prevPair.lastUpdatedTurn = turnIdx;
      pairs[pairKey] = prevPair;
      readings.push({ pair: pairKey, act: actKey, success, percent, roll, title: `${actor} → ${responder} · ${actKo} (${RELSIM_STAGE_KO[prevPair.stage] || prevPair.stage})`, body: `시도: ${intentFn(actor, responder)} · ${success ? '성공' : '실패'} (${percent}%, 굴림 ${roll}) · ${beat}` });
    } else if (prevPair.lastOutcome) {
      readings.push(relsimHoldFindingOf(pairKey, { ...prevPair, to: responder }));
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
      const line = compactText(m[1], 160);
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
        if (/[가-힣]/.test(tail1)) ending1Counts.set(tail1, (ending1Counts.get(tail1) || 0) + 1);
      }
    }
    const repeatedEndings2 = Array.from(ending2Counts.entries()).filter(([, cnt]) => cnt >= 3).sort((a, b) => b[1] - a[1]);
    const repeatedEndings1 = sentences.length >= 3 ? Array.from(ending1Counts.entries()).filter(([, cnt]) => cnt >= 3).sort((a, b) => b[1] - a[1]) : [];
    if (repeatedEndings2.length || repeatedEndings1.length) {
      const desc = (repeatedEndings2.length ? repeatedEndings2 : repeatedEndings1).map(([end, cnt]) => `'~${end}' (${cnt}회)`).join(', ');
      notes.push({ speaker: '화자', title: '대사 어미 반복 감지', body: `${desc} — 어미 변화 권장` });
    }
    if (ellipsisCount >= 3) {
      notes.push({ speaker: '화자', title: '말줄임표 과다 사용', body: `대사 ${quotes.length}줄 중 ${ellipsisCount}줄에 말줄임표(…/...) 포함` });
    }
    if (!notes.length) {
      notes.push({ speaker: '화자', title: '화술 스캔 정상', body: `대사 ${quotes.length}줄 점검 완료 (반복 어미 특이사항 없음)` });
    }
    return notes.slice(0, 4);
  };

  const runReaderDomains = (state, turn, cards = DEFAULT_CARDS(), snapshot = null, continuityState = null, cfg = {}) => {
    const rState = state.reader || (state.reader = DEFAULT_READER_STATE());
    const turnIdx = Math.max(0, Number(turn?.turnIdx || turn?.turn || 0));
    const cont = continuityState || snapshot?.continuityState || null;
    const prevOut = cfg.enablePrevious !== false
      ? analyzePreviousAndVariance(turn, snapshot, rState, cfg.sceneVariance || 'low', cont)
      : { items: [], variance: null };
    const stateItems = cfg.enableBodyState !== false ? analyzeBodyAndSleep(turn, cards, rState, cont, state.entities) : [];
    const worldItems = cfg.enableWorldDynamics !== false ? analyzeWorldDynamics(turn, rState) : [];
    const intimacyItems = cfg.enableIntimacy !== false ? analyzeIntimacy(turn, cards, rState, cont, state.entities) : [];
    const relsimItems = cfg.enableRelSim !== false ? analyzeRelSim(turn, cards, rState, cont, state.entities) : [];
    const dialogueItems = cfg.enableDialogue !== false ? analyzeDialogue(turn) : [];

    rState.lastTurnIdx = Math.max(rState.lastTurnIdx, turnIdx);
    rState.turnsAnalyzed += 1;
    rState.readings = {
      banner: {
        turnIdx,
        arcReading: compactText(turn?.summary || snapshot?.lastSceneHead || '', 120),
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
    return rState.readings;
  };

  const buildCardsArchivePromptText = (cards = {}) => {
    const lines = [];
    for (const c of (cards.bodyCards || []).slice(0, 6)) {
      lines.push(`- Body Card (${c.name}): ${[c.constitution, c.cycleLengthDays ? `주기 ${c.cycleLengthDays}일` : '', c.baselineNotes].filter(Boolean).join(' · ')}`);
    }
    for (const c of (cards.bondCards || []).slice(0, 6)) {
      lines.push(`- Bond Card (${c.from || '@persona'} -> ${c.to}): stage=${c.stage || 'aware'}${c.tone ? `, tone=${c.tone}` : ''}${c.notes ? ` · ${compactText(c.notes, 80)}` : ''}`);
    }
    for (const c of (cards.intimacyCards || []).slice(0, 4)) {
      lines.push(`- Intimacy Card (${c.name}): ${[c.gender, c.preferences, c.boundaries].filter(Boolean).join(' · ')}`);
    }
    return lines.length ? ['[Entity Core Cards]', ...lines].join('\n') : '';
  };

  const buildReadingsLivePromptText = (readings = {}, lastTurnIdx = 0) => {
    const lines = [];
    if (readings?.banner?.variance?.text) lines.push(`- Scene Variance (${readings.banner.variance.categoryLabel}): ${readings.banner.variance.text}`);
    for (const item of (readings?.previous || []).slice(0, 2)) lines.push(`- [기억] ${item.title}: ${item.body}`);
    for (const item of (readings?.state || []).slice(0, 3)) lines.push(`- [몸/수면] ${item.title}: ${item.body}`);
    for (const item of (readings?.world || []).slice(0, 2)) lines.push(`- [세계] ${item.title}: ${item.body}`);
    for (const item of (readings?.intimacy || []).slice(0, 2)) lines.push(`- [정사] ${item.title}: ${item.body}`);
    for (const item of (readings?.relsim || []).slice(0, 2)) lines.push(`- [연애] ${item.title}: ${item.body}`);
    for (const item of (readings?.dialogue || []).slice(0, 1)) lines.push(`- [화술] ${item.title}: ${item.body}`);
    return lines.length ? [`[Entity Core Readings | T${lastTurnIdx}]`, ...lines].join('\n') : '';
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
    const custom = Object.entries(e.custom && typeof e.custom === 'object' ? e.custom : {}).slice(0, 6);
    const lines = [
      `Name: ${e.name}`,
      p.coreMind ? `Core Mind: ${compactText(p.coreMind, 160)}` : '',
      branchLineOf(e) ? `Desire/Fear/Wound/Mask/Bond/Fixation: ${branchLineOf(e)}` : '',
      p.selfNarrative ? `Self Narrative: ${compactText(p.selfNarrative, 160)}` : '',
      voice ? `Voice Signature: ${voice}` : '',
      locks.length ? `Continuity Locks: ${locks.map(l => compactText(l, 100)).join('; ')}` : '',
      custom.length ? `Fields: ${custom.map(([k, v]) => `${k}=${compactText(v, 80)}`).join('; ')}` : ''
    ].filter(Boolean);
    return lines.length > 1 ? lines.join('\n') : '';
  };
  const liveRowOf = (state, e, edits = null, ignored = new Set(DEFAULT_IGNORED)) => {
    const p = e.profile || {};
    const stateBits = [
      e.location ? `location=${e.location}` : '',
      e.mood ? `mood=${e.mood}` : '',
      e.health ? `condition=${e.health}` : ''
    ].filter(Boolean);
    const goals = uniqueTexts([...ensureArray(e.goals).slice().reverse().map(g => g.text), ...ensureArray(p.goals)], 3);
    const rels = relationFocusOf(state, edits, e, ignored, 3);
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
  // `state` is the effective state (tracked + user edits); `edits` adds the relation gauge offsets.
  const buildPromptBlocks = (state, cfg = {}, userText = '', edits = null) => {
    const focus = selectFocusEntities(state, cfg, userText);
    if (!focus.length) return { archive: '', live: '', focus: [] };
    const budget = Math.max(400, Number(cfg.promptBudgetChars || 1700));
    const ignored = ignoredSetOf(cfg);
    const archive = fitBlocks('[Entity Core Archive]\nUse as stable identity and locked continuity traits.', focus.map(e => archiveRowOf(state, e)), Math.floor(budget * 0.45));
    const live = fitBlocks('[Entity Core Live]\nDynamic emotional, goal, relation, and scene state. Current user input outranks this block.', focus.map(e => liveRowOf(state, e, edits, ignored)), Math.floor(budget * 0.55));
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
  // Gauges: one scale per meter, entries are [lowest value, state label, tone]
  // ══════════════════════════════════════════════════════════════════════════
  const SCALES = Object.freeze({
    relation: [[-100, '증오', '#ef4444'], [-70, '적대', '#f97316'], [-40, '경계', '#f59e0b'], [-15, '평이', '#94a3b8'], [16, '호감', '#a3e635'], [41, '친밀', '#22c55e'], [71, '애정', '#f472b6']],
    trust: [[0, '불신', '#ef4444'], [20, '의심', '#f59e0b'], [40, '보통', '#94a3b8'], [60, '신뢰', '#22c55e'], [80, '깊은 신뢰', '#38bdf8']],
    tension: [[0, '편안', '#22c55e'], [25, '약간 긴장', '#a3e635'], [50, '긴장', '#f59e0b'], [75, '갈등 직전', '#ef4444']],
    sleep: [[0, '각성', '#facc15'], [1, '얕은 잠', '#a5b4fc'], [60, '안정 수면', '#818cf8'], [120, '깊은 수면', '#6366f1']],
    condition: [[0, '위중', '#ef4444'], [20, '나쁨', '#f97316'], [40, '불편', '#f59e0b'], [65, '경미한 불편', '#a3e635'], [85, '양호', '#22c55e']],
    period: [[0, '해당 없음', '#94a3b8'], ...[1, 2, 3, 4, 5, 6, 7].map(d => [d, `${d}일차`, '#f472b6'])],
    excitement: [[0, '평온', '#94a3b8'], [1, '은근한 긴장', '#f9a8d4'], [30, '고조', '#f472b6'], [60, '강한 흥분', '#ec4899'], [85, '절정 직전', '#db2777']],
    lubrication: [[0, '없음', '#94a3b8'], [1, '약간', '#a5f3fc'], [30, '보통', '#67e8f9'], [60, '충분', '#22d3ee'], [85, '매우 높음', '#06b6d4']],
    climax: [[0, '여유', '#94a3b8'], [40, '고조', '#f472b6'], [80, '임박', '#ec4899'], [100, '도달', '#db2777']],
    formality: [[-100, '반말 위주', '#f59e0b'], [-35, '반말·존댓말 혼용', '#94a3b8'], [36, '존댓말 위주', '#38bdf8']],
    lineLength: [[0, '짧게 끊어 말함', '#a5b4fc'], [16, '보통 길이', '#94a3b8'], [45, '길게 말함', '#38bdf8']]
  });
  const scaleHit = (scale, v) => {
    let hit = scale[0];
    for (const s of scale) if (Number(s[0]) <= v) hit = s;
    return hit;
  };
  const scaleLabel = (name, v) => scaleHit(SCALES[name], Number(v) || 0)[1];
  const signedNum = (n) => `${n > 0 ? '+' : ''}${n}`;

  // ══════════════════════════════════════════════════════════════════════════
  // User edits (corrections made in the app)
  // ══════════════════════════════════════════════════════════════════════════
  // Three kinds, so each correction behaves the way a reader expects:
  //  • pins       identity text (core mind, psyche, self narrative, persona, voice, the six drives),
  //               continuity locks, user fields, hidden and hand-made characters. A read-time
  //               overlay that wins over packets and AI passes until the user resets it.
  //  • timeline   state the story keeps moving (location, mood, condition, goals, sleep, body,
  //               intimacy, relsim, world dynamics). Written into the tracked state at the current
  //               turn and replayed at that turn on rebuild, so later turns continue from the fix.
  //  • relations  offsets on the derived relation gauge between two characters.
  const EDITS_KEY = 'edits';
  const PERSONA_KEY = '@persona';
  const PERSONA_LABEL = '주인공';
  const PIN_TEXT_FIELDS = Object.freeze(['coreMind', 'psyche', 'selfNarrative', 'persona', 'voice', ...BRANCH_ORDER]);
  const STATE_TEXT_FIELDS = Object.freeze(['location', 'mood', 'health']);
  const DEFAULT_EDITS = () => ({ version: 1, seq: 0, pins: {}, relations: {}, timeline: [] });
  const normalizeEdits = (raw = {}) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    return {
      version: 1,
      seq: Math.max(0, Number(src.seq || 0)),
      pins: { ...obj(src.pins) },
      relations: { ...obj(src.relations) },
      timeline: ensureArray(src.timeline).filter(e => e && typeof e === 'object' && e.kind && e.key).slice(-LIMITS.timeline)
    };
  };
  const linesOf = (value = '') => String(value ?? '').split(/\n+/).map(textOf).filter(Boolean);
  const listOf = (value = '') => String(value ?? '').split(/[\n,]+/).map(textOf).filter(Boolean);

  // Reader gauges are keyed by the lower-cased name the reader saw.
  const readerKeyOf = (map, name) => {
    const lower = String(name || '').trim().toLowerCase();
    if (map && map[lower]) return lower;
    const want = entityKey(name);
    return Object.keys(map || {}).find(k => entityKey(map[k]?.name || k) === want) || lower;
  };
  const readerGaugeOf = (state, kind, name) => {
    const map = state?.reader?.gauges?.[kind] || {};
    return map[readerKeyOf(map, name)] || null;
  };
  const relsimPairOf = (state, key) => {
    const pairs = state?.reader?.gauges?.relsim?.pairs || {};
    const pk = Object.keys(pairs).find(k => entityKey(pairs[k]?.to || String(k).split('::')[1] || '') === key);
    return pk ? { pairKey: pk, pair: pairs[pk] } : null;
  };
  const isUserHeld = (g) => Boolean(g) && g.userTurn != null && Number(g.userTurn) >= Number(g.lastUpdatedTurn || 0);

  const applyTimelineEdit = (state, edit = {}) => {
    const p = edit.patch && typeof edit.patch === 'object' ? edit.patch : {};
    const t = Math.max(0, Number(edit.turnIdx || 0));
    const name = textOf(edit.name || edit.key);
    const rs = state.reader || (state.reader = DEFAULT_READER_STATE());
    const g = rs.gauges;
    if (edit.kind === 'entity') {
      let e = state.entities[edit.key];
      if (!e && edit.create && name) {
        e = emptyEntity(name, t);
        e.manual = true;
        state.entities[e.key] = e;
      }
      if (!e) return false;
      STATE_TEXT_FIELDS.forEach((f) => { if (typeof p[f] === 'string') e[f] = compactText(p[f], 80); });
      if (Array.isArray(p.goals)) {
        e.goals = uniqueTexts(p.goals, LIMITS.goals).map(text => ({ text, turnIdx: t, user: true }));
        if (e.profile) e.profile = { ...e.profile, goals: [] };
      }
      return true;
    }
    if (edit.kind === 'sleep') {
      const key = readerKeyOf(g.sleep, name);
      const prev = g.sleep[key] || { name, depth: 0, wakefulness: 100, asleep: false, tier: '각성', lastUpdatedTurn: t };
      const depth = Math.round(clamp(p.depth ?? prev.depth, 0, BODY_STATE_SLEEP_MAX_DEPTH, 0));
      const asleep = depth > 0;
      g.sleep[key] = { ...prev, name: prev.name || name, depth, asleep, wakefulness: Math.round(100 - (depth / BODY_STATE_SLEEP_MAX_DEPTH) * 92), tier: sleepTierOf(depth, asleep), userTurn: t, lastUpdatedTurn: Math.max(Number(prev.lastUpdatedTurn || 0), t) };
      return true;
    }
    if (edit.kind === 'body') {
      const key = readerKeyOf(g.body, name);
      const prev = g.body[key] || { name, illnesses: [], injuries: [], symptoms: [], period: { active: false, day: 0, startedTurn: 0 }, contraception: '', recovered: [], lastUpdatedTurn: t };
      const next = { ...prev, name: prev.name || name };
      if (Array.isArray(p.illnesses)) {
        next.illnesses = p.illnesses.map((k) => {
          const spec = BODY_STATE_ILLNESS[k];
          if (!spec) return null;
          return ensureArray(prev.illnesses).find(i => i.key === k) || { key: k, label: spec.label, days: spec.days, signs: spec.signs, startedTurn: t };
        }).filter(Boolean);
      }
      if (Array.isArray(p.injuries)) {
        next.injuries = uniqueTexts(p.injuries, 4).map(text => ensureArray(prev.injuries).find(i => i.text === text) || { text: compactText(text, 40), healDays: '3~7일(경상)/10~21일(중등)', startedTurn: t });
      }
      if (Array.isArray(p.symptoms)) next.symptoms = uniqueTexts(p.symptoms, 5);
      if (p.periodDay != null) {
        const day = Math.round(clamp(p.periodDay, 0, 7, 0));
        next.period = day > 0
          ? { active: true, day, startedTurn: prev.period?.active ? prev.period.startedTurn : Math.max(0, t - day + 1) }
          : { active: false, day: 0, startedTurn: prev.period?.startedTurn || 0 };
      }
      if (typeof p.contraception === 'string') next.contraception = compactText(p.contraception, 40);
      next.userTurn = t;
      next.lastUpdatedTurn = Math.max(Number(prev.lastUpdatedTurn || 0), t);
      g.body[key] = next;
      return true;
    }
    if (edit.kind === 'intimacy') {
      const key = readerKeyOf(g.intimacy, name);
      const prev = g.intimacy[key] || { name, gender: '', climax: 0, ejaculation: 0, lubrication: 0, excitement: 0, climaxTriggered: false, ejaculationTriggered: false, interruptedBrink: false, haltedByNpc: false, barrier: { state: '', rewornAfterSlip: false }, position: '', stimulatedParts: [], lastUpdatedTurn: t };
      const next = { ...prev, name: prev.name || name };
      ['excitement', 'lubrication', 'climax', 'ejaculation'].forEach((f) => { if (p[f] != null && Number.isFinite(Number(p[f]))) next[f] = Math.round(clamp(p[f], 0, 100, 0)); });
      if (p.climax != null) next.climaxTriggered = next.climax >= 100;
      if (p.ejaculation != null) next.ejaculationTriggered = next.ejaculation >= 100;
      if (typeof p.position === 'string') next.position = compactText(p.position, 40);
      if (typeof p.barrier === 'string') {
        next.barrier = p.barrier && BODY_STATE_CONTRACEPTION[p.barrier]
          ? { state: p.barrier, label: BODY_STATE_CONTRACEPTION[p.barrier].label, rewornAfterSlip: false }
          : { state: '', rewornAfterSlip: false };
      }
      next.userTurn = t;
      next.lastUpdatedTurn = Math.max(Number(prev.lastUpdatedTurn || 0), t);
      g.intimacy[key] = next;
      return true;
    }
    if (edit.kind === 'relsim') {
      const pairs = g.relsim.pairs;
      const found = relsimPairOf(state, edit.key);
      const pk = found?.pairKey || `@persona::${name.toLowerCase()}`;
      const prev = pairs[pk] || { from: '@persona', to: name, stage: 'stranger', affinity: 45, trust: 45, tension: 20, activeSession: '', lastAct: '', lastOutcome: null, lastUpdatedTurn: t };
      const next = { ...prev };
      ['affinity', 'trust', 'tension'].forEach((f) => { if (p[f] != null && Number.isFinite(Number(p[f]))) next[f] = Math.round(clamp(p[f], 0, 100, prev[f])); });
      if (RELSIM_STAGES.includes(p.stage)) next.stage = p.stage;
      next.userTurn = t;
      next.lastUpdatedTurn = Math.max(Number(prev.lastUpdatedTurn || 0), t);
      pairs[pk] = next;
      return true;
    }
    if (edit.kind === 'world') {
      const item = ensureArray(g.worldDynamics).find(x => x.id === edit.key);
      if (!item) return false;
      if (WORLD_DYNAMICS_STATUS_LABELS[p.status]) item.status = p.status;
      if (p.dueInDays != null && Number.isFinite(Number(p.dueInDays))) item.dueInDays = Math.round(clamp(p.dueInDays, 0, 60, 0));
      return true;
    }
    return false;
  };

  // After an edit, rewrite the current reading lines that came from the corrected gauge.
  const refreshReadingsFor = (state, kind, name, key) => {
    const rs = state.reader;
    if (!rs?.readings) return;
    const r = rs.readings;
    const mine = (it) => entityKey(it?.person || '') === entityKey(name);
    if (kind === 'sleep' || kind === 'body') {
      const body = readerGaugeOf(state, 'body', name);
      const sl = readerGaugeOf(state, 'sleep', name);
      const keep = ensureArray(r.state).filter(it => !mine(it) || /투약|체질 카드/.test(String(it.title || '')));
      const fresh = [
        ...(body ? [...ensureArray(body.illnesses).map(i => illnessFindingOf(name, i)), ...ensureArray(body.injuries).map(i => injuryFindingOf(name, i)), ...(body.period?.active ? [periodFindingOf(name, body.period)] : [])] : []),
        ...(sl?.asleep ? [sleepFindingOf(name, sl)] : [])
      ];
      r.state = [...keep, ...fresh].slice(0, 8);
    } else if (kind === 'intimacy') {
      const ig = readerGaugeOf(state, 'intimacy', name);
      r.intimacy = [...ensureArray(r.intimacy).filter(it => !mine(it)), ...(ig && (ig.excitement > 0 || ig.climax > 0) ? [intimacyFindingOf(name, ig)] : [])];
    } else if (kind === 'relsim') {
      const found = relsimPairOf(state, key);
      if (found) r.relsim = ensureArray(r.relsim).map(it => (it.pair === found.pairKey && String(it.title || '').includes('관계 유지') ? relsimHoldFindingOf(found.pairKey, found.pair) : it));
    } else if (kind === 'world') {
      r.world = worldReadingsOf(rs.gauges.worldDynamics);
    }
  };

  // The state everyone reads (prompt, app, other extensions): tracked state + user pins.
  const effectiveState = (raw, edits) => {
    const st = cloneValue(raw, emptyState(raw?.scopeId || 'global'));
    const ed = edits || DEFAULT_EDITS();
    Object.entries(ed.pins || {}).forEach(([key, pin]) => {
      if (!pin || typeof pin !== 'object') return;
      if (pin.hidden) { delete st.entities[key]; return; }
      let e = st.entities[key];
      if (!e && pin.manual && pin.name) {
        e = emptyEntity(pin.name, Number(pin.createdTurn || 0));
        st.entities[key] = e;
      }
      if (!e) return;
      if (pin.manual) e.manual = true;
      const pinned = [];
      const fields = pin.fields && typeof pin.fields === 'object' ? pin.fields : {};
      const keys = Object.keys(fields).filter(f => PIN_TEXT_FIELDS.includes(f));
      if (keys.length) {
        e.profile = { ...(e.profile || { source: 'user', turnIdx: Number(pin.createdTurn || st.meta.lastTurnIdx || 0), goals: [], continuityLocks: [] }) };
        keys.forEach((f) => {
          e.profile[f] = String(fields[f] ?? '');
          if (BRANCH_ORDER.includes(f) && !e.profile[f]) e.branches[f] = [];
          pinned.push(f);
        });
      }
      if (Array.isArray(pin.locks)) {
        e.locks = uniqueTexts(pin.locks, LIMITS.locks);
        if (e.profile) e.profile = { ...e.profile, continuityLocks: e.locks.slice() };
        pinned.push('locks');
      }
      e.custom = {};
      Object.entries(pin.custom && typeof pin.custom === 'object' ? pin.custom : {}).forEach(([k, v]) => {
        if (v === null) { delete e.attributes[k]; return; }
        e.custom[k] = String(v);
        pinned.push(`custom:${k}`);
      });
      e.pinned = pinned;
    });
    return st;
  };

  const timelineOp = (state, edits, edit, turnIdx) => {
    const entry = { ...edit, patch: { ...(edit.patch || {}) }, turnIdx: Math.max(0, Number(turnIdx) || 0), at: now(), seq: (edits.seq = Number(edits.seq || 0) + 1) };
    const same = edits.timeline.find(x => x.kind === entry.kind && x.key === entry.key && Number(x.turnIdx) === entry.turnIdx);
    if (same) {
      same.patch = { ...(same.patch || {}), ...entry.patch };
      same.at = entry.at;
      same.seq = entry.seq;
      if (entry.create) same.create = true;
      if (entry.name) same.name = entry.name;
    } else {
      edits.timeline.push(entry);
      if (edits.timeline.length > LIMITS.timeline) edits.timeline = edits.timeline.slice(-LIMITS.timeline);
    }
    const applied = applyTimelineEdit(state, entry);
    refreshReadingsFor(state, entry.kind, entry.name || entry.key, entry.key);
    return applied;
  };

  const editEntityOp = (state, edits, key, patch = {}, turnIdx = 0) => {
    const raw = state.entities[key];
    const pin = edits.pins[key] || {};
    if (!raw && !pin.manual) return { ok: false, reason: 'not_found' };
    let changed = 0;
    const fields = { ...(pin.fields || {}) };
    PIN_TEXT_FIELDS.forEach((f) => {
      if (typeof patch[f] !== 'string') return;
      fields[f] = compactText(patch[f], 240);
      changed += 1;
    });
    const next = { ...pin };
    if (Object.keys(fields).length) next.fields = fields;
    if (Array.isArray(patch.locks)) {
      next.locks = uniqueTexts(patch.locks.map(x => compactText(x, 160)), LIMITS.locks);
      changed += 1;
    }
    if (patch.custom && typeof patch.custom === 'object') {
      const custom = { ...(pin.custom || {}) };
      Object.entries(patch.custom).forEach(([k, v]) => {
        const kk = compactText(k, 40);
        if (!kk) return;
        if (v === null || v === '') {
          if (raw?.attributes?.[kk]) custom[kk] = null;
          else delete custom[kk];
        } else {
          custom[kk] = compactText(v, 160);
        }
        changed += 1;
      });
      next.custom = custom;
    }
    if (Object.keys(next).length) edits.pins[key] = next;
    const statePatch = {};
    STATE_TEXT_FIELDS.forEach((f) => { if (typeof patch[f] === 'string') statePatch[f] = compactText(patch[f], 80); });
    if (Array.isArray(patch.goals)) statePatch.goals = uniqueTexts(patch.goals.map(g => compactText(g, 140)), LIMITS.goals);
    if (Object.keys(statePatch).length) {
      timelineOp(state, edits, { kind: 'entity', key, name: raw?.name || pin.name, create: Boolean(pin.manual), patch: statePatch }, turnIdx);
      changed += Object.keys(statePatch).length;
    }
    return { ok: true, key, changed };
  };

  const resetPinOp = (edits, key, field) => {
    const pin = edits.pins[key];
    if (!pin) return false;
    if (field === 'locks') delete pin.locks;
    else if (String(field).startsWith('custom:')) { if (pin.custom) delete pin.custom[String(field).slice(7)]; }
    else if (pin.fields) delete pin.fields[field];
    if (pin.fields && !Object.keys(pin.fields).length) delete pin.fields;
    if (pin.custom && !Object.keys(pin.custom).length) delete pin.custom;
    if (!Object.keys(pin).length) delete edits.pins[key];
    return true;
  };

  // ── Relation gauges ──
  // Packet relations carry a dimension and free text; the gauge reads them as -100 (증오) … +100 (애정).
  const REL_DIM_POLARITY = Object.freeze({ affection: 0.8, attraction: 0.6, trust: 0.55, cooperation: 0.4, dependency: 0.3, obligation: 0.1, authority: 0, knowledge: 0, other: 0, distance: -0.4, fear: -0.5, hostility: -0.85 });
  const REL_POS_RE = /(신뢰|믿|애정|사랑|좋아|호감|고마|감사|의지|친밀|아끼|다정|지키|보호|설레|끌리|끌림|존경|우정|든든|안심|trust|love|like|care|protect|fond|grateful|respect|friend|ally|warm|relies)/gi;
  const REL_NEG_RE = /(증오|혐오|미워|미움|싫어|적대|분노|원망|배신|불신|의심|경계|두려|무서|공포|냉담|무시|흔들|깨지|깨졌|실망|질투|경멸|복수|위협|협박|hate|distrust|suspic|wary|anger|angry|betray|fear|cold|resent|threat|contempt|jealous)/gi;
  const relPolarity = (dimension, text) => {
    const t = String(text || '');
    const pos = (t.match(REL_POS_RE) || []).length;
    const neg = (t.match(REL_NEG_RE) || []).length;
    const lex = clamp((pos - neg * 1.3) * 0.4, -1, 1, 0);
    return clamp((REL_DIM_POLARITY[dimension] ?? 0) * 0.6 + lex * 0.7, -1, 1, 0);
  };
  const sideKeyOf = (name, ignored) => (String(name || '') === PERSONA_KEY || ignored.has(normalizeKey(name)) ? PERSONA_KEY : entityKey(name));
  const relationBase = (state, aKey, bKey, ignored) => {
    const records = Object.values(state.relations || {})
      .filter(r => sideKeyOf(r.from, ignored) === aKey && sideKeyOf(r.to, ignored) === bKey)
      .sort((x, y) => Number(y.turnIdx || 0) - Number(x.turnIdx || 0));
    if (aKey === PERSONA_KEY) {
      const found = relsimPairOf(state, bKey);
      if (found) {
        const pr = found.pair;
        return { score: Math.round((Number(pr.affinity ?? 45) - 50) * 2), trust: Number(pr.trust ?? 45), tension: Number(pr.tension ?? 20), stage: pr.stage || 'stranger', source: 'relsim', records, pair: pr, pairKey: found.pairKey };
      }
    }
    if (records.length) {
      const last = Number(state.meta?.lastTurnIdx || 0);
      let sw = 0;
      let ss = 0;
      let trust = null;
      let tension = null;
      records.forEach((r) => {
        const pol = relPolarity(r.dimension, r.value);
        const w = Math.max(0.25, Math.pow(0.85, Math.max(0, last - Number(r.turnIdx || 0))));
        sw += w;
        ss += w * pol;
        if (r.dimension === 'trust' && trust == null) trust = Math.round(50 + 50 * pol);
        if (['hostility', 'fear', 'distance'].includes(r.dimension)) tension = Math.max(tension ?? 0, Math.round(Math.max(0, -pol) * 100));
      });
      return { score: Math.round((ss / sw) * 100), trust, tension, stage: '', source: 'packet', records };
    }
    return { score: 0, trust: null, tension: null, stage: '', source: 'none', records };
  };
  const relationGauge = (state, edits, aKey, bKey, ignored) => {
    const base = relationBase(state, aKey, bKey, ignored);
    const off = edits?.relations?.[`${aKey}->${bKey}`] || null;
    const score = Math.round(clamp(base.score + Number(off?.offset || 0), -100, 100, 0));
    const trust = base.trust == null && off?.trustOffset == null ? null : Math.round(clamp((base.trust ?? 50) + Number(off?.trustOffset || 0), 0, 100, 50));
    const tension = base.tension == null && off?.tensionOffset == null ? null : Math.round(clamp((base.tension ?? 20) + Number(off?.tensionOffset || 0), 0, 100, 20));
    const offsetEdited = Boolean(off && (off.offset || off.trustOffset != null || off.tensionOffset != null));
    return { ...base, score, trust, tension, label: scaleLabel('relation', score), offsetEdited, edited: offsetEdited || isUserHeld(base.pair), hasData: base.source !== 'none' || Boolean(off) };
  };
  const setRelationOp = (state, edits, aKey, bKey, metric, value, ignored, turnIdx) => {
    if (!aKey || !bKey || aKey === bKey) return { ok: false, reason: 'pair' };
    const eff = effectiveState(state, edits);
    const nameOf = (k) => (k === PERSONA_KEY ? PERSONA_LABEL : (eff.entities[k]?.name || edits.pins[k]?.name || k));
    if (aKey === PERSONA_KEY) {
      const patch = metric === 'score'
        ? { affinity: Math.round(clamp(value, -100, 100, 0) / 2 + 50) }
        : (metric === 'stage' ? { stage: String(value) } : { [metric === 'tension' ? 'tension' : 'trust']: clamp(value, 0, 100, 50) });
      timelineOp(state, edits, { kind: 'relsim', key: bKey, name: nameOf(bKey), patch }, turnIdx);
      return { ok: true };
    }
    if (metric === 'stage') return { ok: false, reason: 'stage_is_persona_only' };
    const base = relationBase(eff, aKey, bKey, ignored);
    const k = `${aKey}->${bKey}`;
    const cur = { ...(edits.relations[k] || {}), from: nameOf(aKey), to: nameOf(bKey), at: now() };
    if (metric === 'score') cur.offset = Math.round(clamp(value, -100, 100, 0) - base.score);
    else if (metric === 'trust') cur.trustOffset = Math.round(clamp(value, 0, 100, 50) - (base.trust ?? 50));
    else if (metric === 'tension') cur.tensionOffset = Math.round(clamp(value, 0, 100, 20) - (base.tension ?? 20));
    edits.relations[k] = cur;
    return { ok: true };
  };

  // Who the character relates to: packet relations, shared scenes, the relsim pair, bond cards and user-added gauges.
  const counterpartsOf = (state, edits, e, ignored, cards = null) => {
    const map = new Map();
    const touch = (k, t = 0) => {
      if (!k || k === e.key) return null;
      const cur = map.get(k) || { key: k, last: 0, together: 0, lastTogether: 0 };
      cur.last = Math.max(cur.last, Number(t || 0));
      map.set(k, cur);
      return cur;
    };
    Object.values(state.relations || {}).forEach((r) => {
      const a = sideKeyOf(r.from, ignored);
      const b = sideKeyOf(r.to, ignored);
      if (a === e.key) touch(b, r.turnIdx);
      else if (b === e.key) touch(a, r.turnIdx);
    });
    Object.values(state.copresence || {}).forEach((c) => {
      if (c.a !== e.key && c.b !== e.key) return;
      const cur = touch(c.a === e.key ? c.b : c.a, c.lastTurn);
      if (cur) { cur.together = Number(c.count || 0); cur.lastTogether = Number(c.lastTurn || 0); }
    });
    const rp = relsimPairOf(state, e.key);
    if (rp) touch(PERSONA_KEY, rp.pair.lastUpdatedTurn);
    if (ensureArray(cards?.bondCards).some(c => entityKey(c?.to) === e.key)) touch(PERSONA_KEY, 0);
    Object.keys(edits?.relations || {}).forEach((rk) => {
      const [a, b] = rk.split('->');
      if (a === e.key) touch(b, state.meta?.lastTurnIdx);
      else if (b === e.key) touch(a, state.meta?.lastTurnIdx);
    });
    return [...map.values()]
      .filter(c => c.key === PERSONA_KEY || state.entities[c.key])
      .map(c => ({ ...c, name: c.key === PERSONA_KEY ? PERSONA_LABEL : state.entities[c.key].name }))
      .sort((a, b) => ((a.key === PERSONA_KEY ? 0 : 1) - (b.key === PERSONA_KEY ? 0 : 1)) || (b.last - a.last) || (b.together - a.together));
  };
  const relationFocusOf = (state, edits, e, ignored, limit = 3) => {
    const lines = [];
    counterpartsOf(state, edits, e, ignored).forEach((c) => {
      if (lines.length >= limit) return;
      const g = relationGauge(state, edits, e.key, c.key, ignored);
      if (g.hasData) {
        const ev = g.records[0];
        lines.push(`${e.name} -> ${c.name}: ${g.label} (${signedNum(g.score)})${g.trust != null ? `, trust ${g.trust}` : ''}${g.tension != null && g.tension >= 50 ? `, tension ${g.tension}` : ''}${ev ? ` — ${ev.dimension}: ${compactText(ev.value, 70)}` : ''}`);
      }
      if (c.key === PERSONA_KEY && lines.length < limit) {
        const pg = relationGauge(state, edits, PERSONA_KEY, e.key, ignored);
        if (pg.source === 'relsim' || pg.offsetEdited) lines.push(`${PERSONA_LABEL} -> ${e.name}: ${pg.label} (${signedNum(pg.score)})${pg.stage ? `, stage ${RELSIM_STAGE_KO[pg.stage] || pg.stage}` : ''}`);
      }
    });
    return lines;
  };

  // Derived meters shown next to the reader's own gauges.
  const conditionOf = (body) => {
    if (!body) return 100;
    return Math.round(clamp(100 - ensureArray(body.illnesses).length * 22 - ensureArray(body.injuries).length * 16 - ensureArray(body.symptoms).length * 7 - (body.period?.active ? 6 : 0), 0, 100, 100));
  };
  const voiceMetersOf = (e) => {
    const v = e?.voice || {};
    const n = Number(v.formal || 0) + Number(v.casual || 0);
    return {
      formality: n ? Math.round(((Number(v.formal || 0) - Number(v.casual || 0)) / n) * 100) : null,
      avgLength: Number(v.count || 0) ? Math.round(Number(v.chars || 0) / Number(v.count)) : null,
      lines: Number(v.count || 0)
    };
  };

  // ══════════════════════════════════════════════════════════════════════════
  // App look (character list on the left, the selected character on the right)
  // ══════════════════════════════════════════════════════════════════════════
  const EC_CSS = `
.ec{display:grid;grid-template-columns:248px minmax(0,1fr);flex:1;min-height:0;width:100%}
.ec-side{display:flex;flex-direction:column;min-height:0;border-right:1px solid #232836;background:#0e1117}
.ec-side-hd{display:flex;align-items:center;gap:8px;padding:12px 12px 10px 16px;border-bottom:1px solid #1b202a}
.ec-side-title{font-size:12.5px;font-weight:700;color:#c9cfdb}.ec-side-title b{margin-left:6px;color:var(--ext-accent)}
.ec-side-hd .ext-app-btn{margin-left:auto;padding:5px 10px}
.ec-list{flex:1;overflow:auto;padding:8px}
.ec-item{display:flex;align-items:center;gap:10px;width:100%;padding:8px 9px;margin-bottom:2px;border:1px solid transparent;border-radius:11px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ec-item:hover{background:#151923}
.ec-item.is-on{background:color-mix(in srgb,var(--ext-accent) 11%,#151923);border-color:color-mix(in srgb,var(--ext-accent) 42%,transparent)}
.ec-item-main{display:block;min-width:0;flex:1}
.ec-item-name{display:block;font-size:13.5px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ec-item-sub{display:block;font-size:11.5px;color:#7d8597;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ec-av{flex:none;width:32px;height:32px;border-radius:10px;display:grid;place-items:center;font-weight:750;font-size:13.5px;color:#0d1016;background:var(--av,#94a3b8)}
.ec-av.is-lg{width:48px;height:48px;border-radius:14px;font-size:20px}.ec-av.is-sm{width:24px;height:24px;border-radius:8px;font-size:11.5px}
.ec-dot{flex:none;width:7px;height:7px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.16)}
.ec-sep{height:1px;background:#1b202a;margin:6px 4px 8px}
.ec-main{min-width:0;min-height:0;overflow:auto;padding:18px 20px 28px}
.ec-hero{display:flex;align-items:flex-start;gap:14px;margin-bottom:14px}
.ec-hero-main{min-width:0;flex:1}
.ec-hero-name{font-size:19px;font-weight:750;line-height:1.3}
.ec-hero-sub{font-size:12.5px;color:#9aa2b3;margin-top:2px}
.ec-hero-act{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.ec-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}
.ec-chip{padding:1px 9px;border-radius:999px;font-size:11.5px;border:1px solid #2e3545;color:#9aa2b3;background:#121620}
.ec-chip.is-live{color:#4ade80;border-color:rgba(74,222,128,.38)}.ec-chip.is-edit{color:#facc15;border-color:rgba(250,204,21,.38)}.ec-chip.is-manual{color:#38bdf8;border-color:rgba(56,189,248,.4)}.ec-chip.is-warn{color:#fb923c;border-color:rgba(251,146,60,.4)}
.ec-seg{display:flex;gap:4px;padding:4px;margin-bottom:14px;background:#0e1117;border:1px solid #232836;border-radius:12px;overflow-x:auto}
.ec-seg button{flex:1;appearance:none;border:0;background:transparent;color:#9aa2b3;font:inherit;font-size:12.5px;padding:7px 10px;border-radius:9px;cursor:pointer;white-space:nowrap}
.ec-seg button:hover{color:#e8eaf0}.ec-seg button.is-on{background:#1b2130;color:#e8eaf0;box-shadow:inset 0 -2px 0 var(--ext-accent)}
.ec-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.ec-toolbar .ec-hint{flex:1;min-width:200px;margin:0}
.ec-inline{display:flex;gap:6px;align-items:center}.ec-inline .ext-app-select{width:auto;min-width:130px}
.ec-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ec-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.ec-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
.ec-cards>.ext-app-card{margin:0}
.ec-box{background:#11151d;border:1px solid #232836;border-radius:11px;padding:9px 12px;min-width:0}
.ec-box-label{display:flex;align-items:center;gap:6px;font-size:11.5px;color:#7d8597;margin-bottom:3px}
.ec-box-hint{color:#525a6b}.ec-spacer{flex:1}
.ec-box-val{font-size:13px;line-height:1.55;overflow-wrap:anywhere;white-space:pre-wrap}
.ec-box-val.is-empty{color:#4b5263}
.ec-mark{flex:none;font-size:10.5px;color:#facc15}
.ec-x{appearance:none;border:0;background:transparent;color:#7d8597;cursor:pointer;font:inherit;font-size:12px;padding:0 3px;border-radius:5px}.ec-x:hover{color:#e8eaf0;background:#1d2230}
.ec-h{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:14px;font-weight:650}
.ec-h .ec-h-act{margin-left:auto;display:flex;gap:6px;align-items:center}
.ec-h .ec-muted{font-weight:400}
.ec-sub-h{display:flex;align-items:center;gap:8px;margin:14px 0 8px;font-size:12.5px;font-weight:650;color:#c9cfdb}
.ec-hint{font-size:11.5px;color:#6b7386;line-height:1.55;margin-top:6px}
.ec-hint-inline{font-weight:400;font-size:11.5px;color:#6b7386}
.ec-muted{font-size:12px;color:#6b7386}
.ec-ul{margin:0;padding-left:18px;font-size:13px;line-height:1.65}
.ec-kv{display:grid;grid-template-columns:minmax(80px,30%) 1fr auto;gap:4px 10px;font-size:13px;align-items:baseline}
.ec-kv>.k{color:#9aa2b3;overflow-wrap:anywhere}.ec-kv>.v{overflow-wrap:anywhere}.ec-kv>.m{font-size:11px;color:#525a6b;white-space:nowrap}
.ec-read{display:flex;flex-direction:column;gap:2px;padding:7px 0;border-top:1px dashed #232836;font-size:12.5px}
.ec-read b{font-weight:600;color:#d5dae4}.ec-read span{color:#9aa2b3}
.ec-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
.ec-tag{padding:1px 8px;border-radius:7px;font-size:11.5px;background:#1a1f2b;color:#c9cfdb;border:1px solid #262c3a}
.ec-rel-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.ec-mini{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ec-mini .ext-gauge{margin:4px 0}
.ec-mini .ext-gauge-top{font-size:11.5px}
.ec-ev{margin-top:10px;padding-top:8px;border-top:1px dashed #232836;font-size:11.5px;color:#7d8597;line-height:1.6}
.ec-stage-wrap{margin-top:12px}
.ec-stage{display:flex;align-items:center;gap:4px}
.ec-stage button{flex:1;appearance:none;padding:5px 4px;border-radius:8px;border:1px solid #262c3a;background:#10141c;color:#7d8597;font:inherit;font-size:12px;cursor:pointer}
.ec-stage button.is-past{color:#c9cfdb;border-color:#33405a}
.ec-stage button.is-on{color:#0d1016;background:#f472b6;border-color:transparent;font-weight:700}
.ec-stage i{color:#3b4357;font-style:normal}
.ec-form .ec-field{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#9aa2b3;min-width:0}
.ec-form .ec-field em{font-style:normal;color:#5f677a}
.ec-form textarea.ext-app-input{resize:vertical;min-height:54px;line-height:1.5;font-family:inherit}
.ec-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ec-form-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
.ec-kv-edit{display:grid;grid-template-columns:minmax(90px,30%) 1fr;gap:6px}
.ec-checks{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12.5px}
.ec-checks label{display:flex;align-items:center;gap:5px;cursor:pointer}
.ec-empty{padding:26px 14px;text-align:center;color:#7d8597;font-size:13px;line-height:1.6}
.ec-danger{border-color:rgba(239,68,68,.5)!important;color:#fca5a5!important}
.ec-set-row{display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:14px;align-items:center;padding:9px 0;border-top:1px dashed #232836}
.ec-set-row:first-of-type{border-top:0}
.ec-set-label{font-size:13px}.ec-set-desc{font-size:11.5px;color:#6b7386;margin-top:2px}
.ec-switch{display:flex;justify-content:flex-end}
.ec-switch input{appearance:none;-webkit-appearance:none;width:38px;height:22px;border-radius:999px;background:#2a3040;position:relative;cursor:pointer;transition:background .15s;margin:0}
.ec-switch input::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#e8eaf0;transition:left .15s}
.ec-switch input:checked{background:var(--ext-accent)}.ec-switch input:checked::after{left:19px}
.ec-settings{max-width:820px;margin:0 auto}
.ec-pre{white-space:pre-wrap;font-size:11.5px;line-height:1.5;margin:0;color:#c9cfdb;font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
@media (max-width:760px){.ec{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.ec-side{border-right:0;border-bottom:1px solid #232836;max-height:32vh}.ec-grid-2,.ec-grid-3,.ec-cards,.ec-rel-grid,.ec-form-grid{grid-template-columns:1fr}.ec-set-row{grid-template-columns:1fr}}
`;

  // A gauge: state label + name on top, a bar (draggable when `action` or `inputName` is set).
  // labelPos 'right' puts the state label at the top right (relations), 'left' at the top left (domains).
  const gaugeHtml = (g = {}) => {
    const min = Number(g.min ?? 0);
    const max = Number(g.max ?? 100);
    const v = Math.round(clamp(g.value, min, max, min));
    const pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
    const scale = g.scale ? SCALES[g.scale] : null;
    const hit = scale ? scaleHit(scale, v) : [min, g.state || '', g.tone || ''];
    const tone = g.tone || hit[2] || 'var(--ext-accent)';
    const fmt = g.fmt || '';
    const num = g.numText || (fmt === 'signed' ? signedNum(v) : (fmt === 'of' ? `${v}/${max}` : (fmt === 'pct' ? `${v}%` : String(v))));
    const chip = hit[1] ? `<span class="ext-gauge-state" data-ext-gauge-label>${escHtml(hit[1])}</span>` : '';
    const name = `<span class="ext-gauge-name">${escHtml(g.name || '')}</span>`;
    const mark = g.mark ? `<span class="ec-mark" title="${escHtml(g.markTitle || '직접 수정한 값')}">✎</span>` : '';
    const numEl = `<span class="ext-gauge-num" data-ext-gauge-num>${escHtml(num)}</span>`;
    const top = g.labelPos === 'right'
      ? `${name}${mark}<span class="ext-gauge-spacer"></span>${chip}${numEl}`
      : `${chip}${name}${mark}<span class="ext-gauge-spacer"></span>${numEl}`;
    const data = Object.entries(g.data || {}).map(([k, val]) => ` data-${k}="${escHtml(val)}"`).join('');
    const input = (g.action || g.inputName)
      ? `<input type="range" min="${min}" max="${max}" step="${Number(g.step || 1)}" value="${v}" aria-label="${escHtml(g.name || '')}"${g.action ? ` data-ext-change="${escHtml(g.action)}"${data}` : ''}${g.inputName ? ` name="${escHtml(g.inputName)}"` : ''}>`
      : '';
    const ends = Array.isArray(g.ends) ? `<div class="ext-gauge-ends">${g.ends.map(x => `<span>${escHtml(x)}</span>`).join('')}</div>` : '';
    return `<div class="ext-gauge${g.bipolar ? ' is-bipolar' : ''}${input ? ' is-editable' : ''}" data-ext-gauge-box data-ext-gauge-fmt="${escHtml(fmt)}"${scale ? ` data-ext-scale="${escHtml(JSON.stringify(scale))}"` : ''} style="--pct:${pct.toFixed(1)}%;--tone:${escHtml(tone)}"><div class="ext-gauge-top">${top}</div>${g.noBar ? '' : `<div class="ext-gauge-track"><div class="ext-gauge-fill"></div>${input}</div>`}${ends}${g.sub ? `<div class="ext-gauge-sub">${g.sub}</div>` : ''}</div>`;
  };

  const FIELD_LABELS = Object.freeze({ location: '위치', mood: '기분', health: '컨디션', coreMind: '핵심 심리', psyche: '현재 심리', selfNarrative: '자기 서사', persona: '겉모습 · 페르소나', voice: '말투', desire: '욕망', fear: '두려움', wound: '상처', mask: '가면', bond: '유대', fixation: '집착', goals: '목표', locks: '연속성 고정점' });
  const BRANCH_HINTS = Object.freeze({ desire: '무엇을 원하나', fear: '무엇을 피하나', wound: '무엇에 다쳤나', mask: '무엇을 숨기나', bond: '누구에게 묶였나', fixation: '무엇을 놓지 못하나' });
  const CARD_TYPES = Object.freeze({
    bodyCards: { icon: '🩺', label: '체질 카드', nameField: 'name', hint: '체질·주기 같은 몸의 기준값', fields: [['constitution', '체질', 'text'], ['cycleLengthDays', '주기 (일)', 'number'], ['periodDurationDays', '월경 기간 (일)', 'number'], ['baselineNotes', '기본 메모', 'area']] },
    bondCards: { icon: '💞', label: '유대 카드', nameField: 'to', hint: '주인공과의 관계 단계·톤의 기준값', fields: [['stage', '관계 단계', 'stage'], ['tone', '톤', 'tone'], ['notes', '메모', 'area']] },
    intimacyCards: { icon: '💕', label: '친밀 카드', nameField: 'name', hint: '친밀 장면의 선호와 경계', fields: [['gender', '성별', 'text'], ['preferences', '선호', 'area'], ['boundaries', '경계', 'area']] }
  });
  const TONE_OPTIONS = Object.freeze([['', '보통'], ['warm', '따뜻함'], ['cold', '차가움']]);
  const SECTIONS = Object.freeze([['profile', '🧠 인물 정보'], ['relations', '🤝 관계'], ['domains', '🔎 6대 도메인 판독'], ['gauges', '📊 게이지'], ['cards', '🗂 카드']]);
  const TAB_ALIASES = Object.freeze({ entities: 'profile', profile: 'profile', relations: 'relations', readings: 'domains', domains: 'domains', gauges: 'gauges', cards: 'cards' });
  const SCENE_KEY = '__scene__';
  const avColor = (name) => `hsl(${fnv1a32(String(name || '')) % 360} 62% 70%)`;
  const avHtml = (name, cls = '') => `<span class="ec-av${cls}" style="--av:${avColor(name)}">${escHtml(Array.from(String(name || '?').trim())[0] || '?')}</span>`;
  const relsimActKo = (act) => (RELSIM_ACT_PATTERNS.find(([k]) => k === act) || [])[2] || act || '';

  const stateMarksOf = (edits, e) => {
    const marks = {};
    ensureArray(edits?.timeline).filter(x => x.kind === 'entity' && x.key === e.key).sort((a, b) => Number(a.seq || 0) - Number(b.seq || 0)).forEach((x) => {
      STATE_TEXT_FIELDS.forEach((f) => { if (typeof x.patch?.[f] === 'string') marks[f] = { t: Number(x.turnIdx || 0), v: compactText(x.patch[f], 80) }; });
      if (Array.isArray(x.patch?.goals)) marks.goals = { t: Number(x.turnIdx || 0) };
    });
    Object.keys(marks).forEach((f) => {
      if (f === 'goals') { if (!ensureArray(e.goals).some(g => g.user)) delete marks.goals; } else if (textOf(e[f]) !== marks[f].v) delete marks[f];
    });
    return marks;
  };
  const fieldsOf = (e) => {
    const custom = e.custom && typeof e.custom === 'object' ? e.custom : {};
    const auto = Object.entries(e.attributes || {})
      .filter(([k]) => !Object.prototype.hasOwnProperty.call(custom, k))
      .sort((a, b) => Number(b[1]?.turnIdx || 0) - Number(a[1]?.turnIdx || 0))
      .map(([k, v]) => ({ key: k, value: textOf(v?.value || ''), source: 'auto', turnIdx: Number(v?.turnIdx || 0) }));
    return [...Object.entries(custom).map(([k, v]) => ({ key: k, value: String(v), source: 'user' })), ...auto];
  };
  const fieldValuesOf = (e) => {
    const p = e.profile || {};
    return {
      location: textOf(e.location), mood: textOf(e.mood), health: textOf(e.health),
      coreMind: textOf(p.coreMind), psyche: textOf(p.psyche), selfNarrative: textOf(p.selfNarrative), persona: textOf(p.persona),
      voice: textOf(p.voice), voiceAuto: voiceSummaryOf(e),
      ...Object.fromEntries(BRANCH_ORDER.map(b => [b, textOf(p[b] || '') || textOf(latestOf(e.branches[b])?.text || '')])),
      goals: uniqueTexts([...ensureArray(e.goals).slice().reverse().map(g => g.text), ...ensureArray(p.goals)], LIMITS.goals),
      locks: uniqueTexts([...ensureArray(p.continuityLocks), ...ensureArray(e.locks)], LIMITS.locks),
      fields: fieldsOf(e)
    };
  };

  // ══════════════════════════════════════════════════════════════════════════
  // Extension factory
  // ══════════════════════════════════════════════════════════════════════════
  const factory = async (sdk) => {
    const settings = () => sdk.settings.getAll();
    const cache = new Map();
    const editsCache = new Map();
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
    const loadEdits = async (scopeId) => {
      if (editsCache.has(scopeId)) return editsCache.get(scopeId);
      const saved = await sdk.storage.getItem(EDITS_KEY, scopeId).catch(() => null);
      const edits = normalizeEdits(saved);
      if (editsCache.has(scopeId)) return editsCache.get(scopeId);
      editsCache.set(scopeId, edits);
      return edits;
    };
    // Tracked state and user edits change together under the scope lock.
    const mutateEdits = (scopeId, fn) => withLock(scopeId, async () => {
      const [state, edits] = await Promise.all([load(scopeId), loadEdits(scopeId)]);
      const out = await fn(state, edits);
      await persist(scopeId, state);
      editsCache.set(scopeId, edits);
      await sdk.storage.setItem(EDITS_KEY, edits, scopeId);
      return out;
    });
    const viewOf = async (scopeId) => {
      const [raw, edits] = await Promise.all([load(scopeId), loadEdits(scopeId)]);
      return { raw, edits, st: effectiveState(raw, edits) };
    };

    const loadCards = async (scopeId) => {
      const raw = await sdk.storage.getItem(CARDS_KEY, scopeId).catch(() => null);
      return normalizeCards(raw || DEFAULT_CARDS());
    };
    const saveCards = async (scopeId, patch = {}) => {
      const cur = await loadCards(scopeId);
      const next = normalizeCards({ ...cur, ...(patch && typeof patch === 'object' ? patch : {}) });
      await sdk.storage.setItem(CARDS_KEY, next, scopeId, { immediate: true });
      return next;
    };

    // Re-derive tracked state & 6-domain readings from the core's active turns.
    // AI profiles, locks and cards survive; user timeline edits are replayed at the turn they were made.
    const rebuild = async (scopeId) => {
      const [turns, cards] = await Promise.all([
        sdk.memory.getTurns({ scopeId, limit: 400 }).catch(() => []),
        loadCards(scopeId)
      ]);
      const cfg = settings();
      return mutateEdits(scopeId, (state, edits) => {
        const keep = new Map(Object.values(state.entities).map(e => [e.key, { profile: e.profile, locks: e.locks }]));
        const meta = state.meta;
        const fresh = emptyState(scopeId);
        fresh.meta = { ...fresh.meta, aiRuns: meta.aiRuns, lastAiTurn: meta.lastAiTurn, lastAiAt: meta.lastAiAt };
        Object.assign(state, fresh);
        const timeline = edits.timeline.slice().sort((a, b) => (Number(a.turnIdx || 0) - Number(b.turnIdx || 0)) || (Number(a.seq || 0) - Number(b.seq || 0)));
        let ti = 0;
        const replayUpTo = (t) => {
          while (ti < timeline.length && Number(timeline[ti].turnIdx || 0) <= t) {
            const edit = timeline[ti];
            applyTimelineEdit(state, edit);
            refreshReadingsFor(state, edit.kind, edit.name || edit.key, edit.key);
            ti += 1;
          }
        };
        ensureArray(turns).map(turnViewOf).sort((a, b) => a.turnIdx - b.turnIdx).forEach((t) => {
          ingestTurn(state, t, cfg);
          if (cfg.readerEnabled !== false) runReaderDomains(state, t, cards, null, null, cfg);
          replayUpTo(t.turnIdx);
        });
        replayUpTo(Infinity);
        Object.values(state.entities).forEach((e) => {
          const prev = keep.get(e.key);
          if (prev) { e.profile = prev.profile || null; e.locks = uniqueTexts(prev.locks, LIMITS.locks); }
        });
        return { ok: true, scopeId, turns: ensureArray(turns).length, entities: Object.keys(state.entities).length, replayedEdits: ti };
      });
    };

    const runAnalysis = async (scopeId, opts = {}) => {
      const cfg = settings();
      if (stopped || cfg.enabled === false) return { ok: false, reason: 'disabled' };
      if (!opts.force && cfg.aiAnalysis !== true) return { ok: true, skipped: 'ai-off' };
      const { raw: before, st: eff } = await viewOf(scopeId);
      const interval = Math.max(1, Number(cfg.aiInterval || 4));
      if (!opts.force && before.meta.lastAiAt && (before.meta.lastTurnIdx - before.meta.lastAiTurn) < interval) return { ok: true, skipped: 'interval' };
      const focus = selectFocusEntities(eff, { ...cfg, maxPromptEntities: cfg.aiMaxEntities || 3 }, '');
      if (!focus.length) return { ok: true, skipped: 'no-entities' };
      const turns = (await sdk.memory.getTurns({ scopeId, limit: 24 }).catch(() => [])).map(turnViewOf);
      const user = [
        `Turn: ${before.meta.lastTurnIdx}`,
        before.meta.lastLoc ? `Current Scene: ${before.meta.lastLoc}` : '',
        `Characters to profile: ${focus.map(e => e.name).join(', ')}`,
        focus.map(e => evidenceOf(eff, e, turns)).join('\n\n')
      ].filter(Boolean).join('\n\n');
      const res = await sdk.llm.call(ENTITY_ANALYSIS_SYSTEM, user, { maxTokens: 1400, label: 'entity-core:profile', domain: 'entityCore', title: `인물 프로필 분석 · ${focus.map(e => e.name).join(', ')}` });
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

    const handleTurn = async ({ scope, turn, continuityState } = {}) => {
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
        const [cards, snapshot] = await Promise.all([
          loadCards(scopeId),
          cfg.readerEnabled !== false ? sdk.memory.getSnapshot({ scopeId }).catch(() => null) : Promise.resolve(null)
        ]);
        await mutate(scopeId, (st) => {
          ingestTurn(st, view, cfg);
          if (cfg.readerEnabled !== false) runReaderDomains(st, view, cards, snapshot, continuityState, cfg);
        });
      }
      if (cfg.aiAnalysis === true) aiQueue.schedule(scopeId);
      return { ok: true, scopeId, turnIdx: view.turnIdx };
    };

    const clearScope = (scopeId) => withLock(scopeId, async () => {
      cache.delete(scopeId);
      editsCache.delete(scopeId);
      await sdk.storage.removeItem(STATE_KEY, scopeId);
      await sdk.storage.removeItem(CARDS_KEY, scopeId).catch(() => false);
      await sdk.storage.removeItem(EDITS_KEY, scopeId).catch(() => false);
      return { ok: true, scopeId };
    });

    // ── Edit operations (shared by the app and the API) ──
    const keyOfName = (name, ignored = ignoredSetOf(settings())) => sideKeyOf(name, ignored);
    const addEntityOp = (state, edits, spec = {}, turnIdx = 0) => {
      const name = compactText(spec.name, 40);
      const key = entityKey(name);
      if (!key || name.length < 1) return { ok: false, reason: 'name' };
      const { hidden: wasHidden, ...pin } = edits.pins[key] || {};
      const exists = Boolean(state.entities[key]) || Boolean(pin.manual);
      if (exists && !wasHidden) return { ok: false, reason: 'exists', key };
      edits.pins[key] = { ...pin, name };
      if (!state.entities[key]) {
        edits.pins[key].manual = true;
        edits.pins[key].createdTurn = turnIdx;
        timelineOp(state, edits, { kind: 'entity', key, name, create: true, patch: {} }, turnIdx);
      }
      const patch = {};
      [...STATE_TEXT_FIELDS, ...PIN_TEXT_FIELDS].forEach((f) => { if (textOf(spec[f])) patch[f] = textOf(spec[f]); });
      if (ensureArray(spec.goals).length) patch.goals = ensureArray(spec.goals);
      if (ensureArray(spec.locks).length) patch.locks = ensureArray(spec.locks);
      if (spec.custom && Object.keys(spec.custom).length) patch.custom = spec.custom;
      editEntityOp(state, edits, key, patch, turnIdx);
      return { ok: true, key, name, restored: Boolean(wasHidden) };
    };
    const setHiddenOp = (state, edits, key, hidden) => {
      const pin = { ...(edits.pins[key] || {}) };
      if (hidden) {
        pin.hidden = true;
        pin.name = pin.name || state.entities[key]?.name || key;
        edits.pins[key] = pin;
      } else {
        delete pin.hidden;
        if (Object.keys(pin).filter(k => k !== 'name').length) edits.pins[key] = pin;
        else delete edits.pins[key];
      }
      return { ok: true };
    };
    const deleteManualOp = (state, edits, key) => {
      delete edits.pins[key];
      edits.timeline = edits.timeline.filter(x => !(x.kind === 'entity' && x.key === key));
      Object.keys(edits.relations).forEach((rk) => {
        const [a, b] = rk.split('->');
        if (a === key || b === key) delete edits.relations[rk];
      });
      if (state.entities[key] && !Number(state.entities[key].mentions || 0)) delete state.entities[key];
      return { ok: true };
    };
    const saveProfileOp = (state, edits, key, payload = {}, turnIdx = 0) => {
      const e = effectiveState(state, edits).entities[key];
      if (!e) return { ok: false, reason: 'not_found' };
      const f = fieldValuesOf(e);
      const patch = {};
      STATE_TEXT_FIELDS.forEach((k) => {
        if (payload[`f_${k}`] === undefined) return;
        const v = textOf(payload[`f_${k}`]);
        if (v !== f[k]) patch[k] = v;
      });
      if (payload.f_goals !== undefined) {
        const goals = linesOf(payload.f_goals);
        if (goals.join('\n') !== f.goals.join('\n')) patch.goals = goals;
      }
      PIN_TEXT_FIELDS.forEach((k) => {
        if (payload[`f_${k}`] === undefined) return;
        const shown = k === 'voice' ? (f.voice || f.voiceAuto) : f[k];
        const v = textOf(payload[`f_${k}`]);
        if (v !== textOf(shown)) patch[k] = v;
      });
      if (payload.f_locks !== undefined) {
        const lockList = linesOf(payload.f_locks);
        if (lockList.join('\n') !== f.locks.join('\n')) patch.locks = lockList;
      }
      const custom = {};
      for (let i = 0; payload[`f_fk_${i}`] !== undefined || payload[`f_fo_${i}`] !== undefined; i += 1) {
        const k = compactText(payload[`f_fk_${i}`] || '', 40);
        const v = compactText(payload[`f_fv_${i}`] || '', 160);
        const o = textOf(payload[`f_fo_${i}`] || '');
        const prev = f.fields.find(x => x.key === o);
        if (o && k !== o) custom[o] = null;
        if (k && !v) custom[k] = null;
        else if (k && v && (!prev || k !== o || v !== prev.value)) custom[k] = v;
      }
      if (Object.keys(custom).length) patch.custom = custom;
      if (!Object.keys(patch).length) return { ok: true, changed: 0 };
      return editEntityOp(state, edits, key, patch, turnIdx);
    };

    const selfCheck = async () => {
      const probe = emptyState('__selfcheck__');
      const cfg = settings();
      const sampleTurn = turnViewOf({
        id: 'probe', turnIdx: 1,
        cleanU: '자정 전까지 종탑으로 간다.',
        cleanA: '에리스가 촛불을 들어 보이며 "자정 전까지 종탑 문을 열어야 해"라고 말했다.',
        packet: { s: 'probe', loc: 'Bell Square', cast: ['에리스'], axes: { E: [{ key: '에리스.mood', text: 'determined' }, { key: '에리스 -> 서지훈 (trust)', text: 'relies on him' }] } }
      });
      ingestTurn(probe, sampleTurn, cfg);
      const readings = runReaderDomains(probe, sampleTurn, DEFAULT_CARDS(), null, null, cfg);
      const blocks = buildPromptBlocks(probe, { maxPromptEntities: 2, promptBudgetChars: 1200, recentSceneTurns: 4 }, '');
      const liveReadings = buildReadingsLivePromptText(readings, 1);
      const ingested = Boolean(probe.entities['에리스']) && probe.entities['에리스'].mood === 'determined';
      // User edits: a pinned core mind, a corrected mood and a hand-set relation reach the prompt.
      const ed = DEFAULT_EDITS();
      const ignored = ignoredSetOf(cfg);
      editEntityOp(probe, ed, '에리스', { coreMind: '종탑을 연다', mood: '초조함' }, 1);
      setRelationOp(probe, ed, '에리스', '서지훈', 'score', -80, ignored, 1);
      const eb = buildPromptBlocks(effectiveState(probe, ed), { maxPromptEntities: 2, promptBudgetChars: 1600, recentSceneTurns: 4 }, '', ed);
      const checks = {
        ingest: ingested,
        relations: Object.keys(probe.relations).length === 1,
        prompt: blocks.archive.includes('[Entity Core Archive]') && blocks.live.includes('[Entity Core Live]'),
        reader: Array.isArray(readings.world) && Array.isArray(readings.dialogue) && liveReadings.includes('[Entity Core Readings'),
        edits: eb.archive.includes('Core Mind: 종탑을 연다') && eb.live.includes('mood=초조함') && eb.live.includes(`${scaleLabel('relation', -80)} (-80)`),
        connected: sdk.transport === 'link' ? sdk.isConnected() === true : true
      };
      let llm = null;
      try { llm = await sdk.llm.getStatus(); } catch (_) {}
      return {
        ok: Object.values(checks).every(Boolean),
        id: PLUGIN_ID,
        version: PLUGIN_VERSION,
        transport: sdk.transport === 'link' ? 'link' : 'local',
        domains: ['previous', 'state', 'world', 'intimacy', 'relsim', 'dialogue'],
        checks,
        llm
      };
    };

    const api = Object.freeze({
      id: PLUGIN_ID,
      version: PLUGIN_VERSION,
      // The state as the app and the prompt see it (tracked + user edits). getRawState skips the edits.
      getState: async (scopeId = 'global') => cloneValue((await viewOf(scopeId)).st, null),
      getRawState: async (scopeId = 'global') => cloneValue(await load(scopeId), null),
      getEdits: async (scopeId = 'global') => cloneValue(await loadEdits(scopeId), null),
      getEntity: async (scopeId = 'global', name = '') => cloneValue((await viewOf(scopeId)).st.entities[entityKey(name)] || null, null),
      getReadings: async (scopeId = 'global') => cloneValue((await load(scopeId)).reader.readings, null),
      getCards: async (scopeId = 'global') => loadCards(scopeId),
      setCards: async (patch = {}, scopeId = 'global') => saveCards(scopeId, patch),
      // patch: location/mood/health/goals follow the story from here; coreMind, psyche, selfNarrative,
      // persona, voice, the six drives, locks and custom {field: value|null} stay pinned.
      editEntity: (scopeId = 'global', name = '', patch = {}) => mutateEdits(scopeId, (st, ed) => editEntityOp(st, ed, entityKey(name), patch, st.meta.lastTurnIdx)),
      addEntity: (scopeId = 'global', spec = {}) => mutateEdits(scopeId, (st, ed) => addEntityOp(st, ed, spec, st.meta.lastTurnIdx)),
      hideEntity: (scopeId = 'global', name = '', hidden = true) => mutateEdits(scopeId, (st, ed) => setHiddenOp(st, ed, entityKey(name), hidden !== false)),
      // values: { score -100..100, trust 0..100, tension 0..100, stage (주인공 → 인물 only) }
      setRelation: (scopeId = 'global', from = '', to = '', values = {}) => mutateEdits(scopeId, (st, ed) => {
        const ignored = ignoredSetOf(settings());
        const a = keyOfName(from, ignored);
        const b = keyOfName(to, ignored);
        const out = Object.entries(values || {}).map(([metric, v]) => setRelationOp(st, ed, a, b, metric, metric === 'stage' ? v : Number(v), ignored, st.meta.lastTurnIdx));
        return { ok: out.length > 0 && out.every(r => r.ok), gauge: relationGauge(effectiveState(st, ed), ed, a, b, ignored) };
      }),
      getRelation: async (scopeId = 'global', from = '', to = '') => {
        const { st, edits } = await viewOf(scopeId);
        const ignored = ignoredSetOf(settings());
        const g = relationGauge(st, edits, keyOfName(from, ignored), keyOfName(to, ignored), ignored);
        return { score: g.score, label: g.label, trust: g.trust, tension: g.tension, stage: g.stage, source: g.source, edited: g.edited };
      },
      // kind: sleep {depth} · body {illnesses, injuries, symptoms, periodDay, contraception} · intimacy {excitement, …} · relsim {affinity, trust, tension, stage}
      setGauge: (scopeId = 'global', kind = '', name = '', patch = {}) => mutateEdits(scopeId, (st, ed) => {
        if (!['sleep', 'body', 'intimacy', 'relsim'].includes(kind)) return { ok: false, reason: 'kind' };
        const key = entityKey(name);
        timelineOp(st, ed, { kind, key, name: effectiveState(st, ed).entities[key]?.name || textOf(name), patch }, st.meta.lastTurnIdx);
        return { ok: true };
      }),
      analyzeTurnNow: async (payload = {}) => {
        const cfg = settings();
        const scopeId = scopeOf(payload);
        const view = turnViewOf(payload?.turn || payload || {});
        const [cards, snapshot] = await Promise.all([
          loadCards(scopeId),
          sdk.memory.getSnapshot({ scopeId }).catch(() => null)
        ]);
        return mutate(scopeId, (st) => runReaderDomains(st, view, cards, snapshot, payload?.continuityState || null, cfg));
      },
      resetReader: async (scopeId = 'global') => mutate(scopeId, (st) => { st.reader = DEFAULT_READER_STATE(); return true; }),
      previewPrompt: async (scopeId = 'global', userText = '') => {
        const [{ st, edits }, cards] = await Promise.all([viewOf(scopeId), loadCards(scopeId)]);
        return {
          ...buildPromptBlocks(st, settings(), userText, edits),
          cardsArchive: buildCardsArchivePromptText(cards),
          readingsLive: buildReadingsLivePromptText(st.reader?.readings, st.reader?.lastTurnIdx || 0)
        };
      },
      analyze: (scopeId = 'global') => runAnalysis(scopeId, { force: true }),
      rebuild: (scopeId = 'global') => rebuild(scopeId),
      clearScope: (scopeId = 'global') => clearScope(scopeId),
      whenIdle: (timeoutMs) => aiQueue.whenIdle(timeoutMs),
      selfCheck
    });
    sdk.services.provide('entityCore', api);
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_EntityCoreAPI = api;

    // ══════════════════════════════════════════════════════════════════════
    // App (rendered in this plugin's own container)
    // ══════════════════════════════════════════════════════════════════════
    const ui = { selected: '', section: 'profile', view: 'main', editing: '', confirm: '', lastCheck: null };
    const resolveAppScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      const scope = await sdk.memory.getScope().catch(() => null);
      return textOf(scope?.scopeId || '') || 'global';
    };
    // An open request may carry { tab, entity }; apply it once per open.
    const applyOpenCtx = (ctx) => {
      if (!ctx || typeof ctx !== 'object' || ctx.__ecApplied) return;
      ctx.__ecApplied = true;
      const tab = String(ctx.tab || '');
      if (!tab && !ctx.entity) return;
      ui.editing = '';
      ui.confirm = '';
      if (ctx.entity) { ui.selected = entityKey(ctx.entity); ui.view = 'main'; }
      if (tab === 'settings' || tab === 'controls') ui.view = 'settings';
      else if (tab === 'add') ui.view = 'add';
      else if (tab === 'scene') { ui.selected = SCENE_KEY; ui.view = 'main'; }
      else if (TAB_ALIASES[tab]) { ui.section = TAB_ALIASES[tab]; ui.view = 'main'; }
    };
    const readingCount = (st) => ['previous', 'state', 'world', 'intimacy', 'relsim', 'dialogue'].reduce((n, k) => n + ensureArray(st.reader?.readings?.[k]).length, 0);
    const sortedEntities = (st) => Object.values(st.entities).sort((a, b) => (Number(b.lastSeen || 0) - Number(a.lastSeen || 0)) || (Number(b.mentions || 0) - Number(a.mentions || 0)) || a.name.localeCompare(b.name));

    const boxHtml = (label, value, o = {}) => {
      const markHtml = o.pinned
        ? `<span class="ec-mark" title="직접 수정해 고정한 값">✎ 고정</span><button type="button" class="ec-x" title="자동값으로 되돌리기" data-ext-action="ec-reset-field" data-key="${escHtml(o.key)}" data-field="${escHtml(o.field)}">↺</button>`
        : (o.stateMark ? `<span class="ec-mark" title="직접 수정한 값 · 이야기에서 새 값이 나오면 그 값으로 이어집니다">✎ T${o.stateMark.t}</span>` : '');
      return `<div class="ec-box"><div class="ec-box-label"><span>${escHtml(label)}</span>${o.hint ? `<span class="ec-box-hint">${escHtml(o.hint)}</span>` : ''}<span class="ec-spacer"></span>${markHtml}</div><div class="ec-box-val${value ? '' : ' is-empty'}">${value ? escHtml(value) : '—'}</div></div>`;
    };
    const confirmButtons = (target, action, label, data = {}) => {
      const attrs = Object.entries(data).map(([k, v]) => ` data-${k}="${escHtml(v)}"`).join('');
      return ui.confirm === target
        ? `<button type="button" class="ext-app-btn ec-danger" data-ext-action="${action}"${attrs}>정말 ${escHtml(label)}</button><button type="button" class="ext-app-btn" data-ext-action="ec-cancel">취소</button>`
        : `<button type="button" class="ext-app-btn" data-ext-action="ec-confirm" data-target="${escHtml(target)}">${escHtml(label)}</button>`;
    };

    // ── Left: character list ──
    const sideHtml = (st, ents, focus) => {
      const item = (key, name, sub, extra = '', av = avHtml(name)) => `<button type="button" class="ec-item${ui.selected === key && ui.view === 'main' ? ' is-on' : ''}" data-ext-action="ec-select" data-key="${escHtml(key)}">${av}<span class="ec-item-main"><span class="ec-item-name">${escHtml(name)}</span><span class="ec-item-sub">${escHtml(sub)}</span></span>${extra}</button>`;
      const scene = item(SCENE_KEY, '장면 · 세계', `T${st.meta.lastTurnIdx}${st.meta.lastLoc ? ` · ${st.meta.lastLoc}` : ''}`, '', '<span class="ec-av" style="--av:#334155;color:#e2e8f0">🌐</span>');
      const rows = ents.map((e) => {
        const sub = [e.manual && !e.mentions ? '직접 추가' : `T${e.lastSeen} · ${e.mentions}회`, e.mood].filter(Boolean).join(' · ');
        return item(e.key, e.name, sub, focus.has(e.key) ? '<span class="ec-dot" title="현재 장면"></span>' : '');
      }).join('');
      return `<aside class="ec-side">
        <div class="ec-side-hd"><span class="ec-side-title">인물<b>${ents.length}</b></span><button type="button" class="ext-app-btn${ui.view === 'add' ? ' is-active' : ' ext-app-btn-primary'}" data-ext-action="ec-view" data-view="add">＋ 추가</button></div>
        <div class="ec-list" data-ext-scroll="ec-list">${scene}<div class="ec-sep"></div>${rows || '<div class="ec-empty">아직 인물이 없습니다.<br>턴이 요약되면 자동으로 채워지고,<br>＋ 추가로 직접 만들 수도 있습니다.</div>'}</div>
      </aside>`;
    };

    // ── Right: one character ──
    const heroHtml = (st, edits, e, focus) => {
      const pinCount = ensureArray(e.pinned).length + Object.keys(stateMarksOf(edits, e)).length;
      const isPureManual = e.manual && !Number(e.mentions || 0);
      return `<div class="ec-hero">${avHtml(e.name, ' is-lg')}
        <div class="ec-hero-main"><div class="ec-hero-name">${escHtml(e.name)}</div>
          <div class="ec-hero-sub">${isPureManual ? `T${e.firstSeen}에 직접 추가` : `T${e.firstSeen}–T${e.lastSeen} · ${e.mentions}회 등장`}${e.profile?.source === 'ai' ? ` · AI 프로필 T${e.profile.turnIdx}` : ''}</div>
          <div class="ec-chips">${focus.has(e.key) ? '<span class="ec-chip is-live">● 현재 장면</span>' : ''}${e.manual ? '<span class="ec-chip is-manual">직접 추가</span>' : ''}${pinCount ? `<span class="ec-chip is-edit">✎ 수정 ${pinCount}</span>` : ''}${e.location ? `<span class="ec-chip">📍 ${escHtml(compactText(e.location, 34))}</span>` : ''}</div>
        </div>
        <div class="ec-hero-act">${isPureManual ? confirmButtons(`delete:${e.key}`, 'ec-delete', '삭제', { key: e.key }) : `<button type="button" class="ext-app-btn" data-ext-action="ec-hide" data-key="${escHtml(e.key)}" title="목록과 프롬프트에서 뺍니다. 설정에서 되살릴 수 있습니다.">🙈 숨기기</button>`}</div>
      </div>`;
    };
    const segHtml = () => `<div class="ec-seg">${SECTIONS.map(([id, label]) => `<button type="button" class="${ui.section === id ? 'is-on' : ''}" data-ext-action="ec-section" data-section="${id}">${label}</button>`).join('')}</div>`;

    const profileView = (st, edits, e) => {
      const f = fieldValuesOf(e);
      const pins = edits.pins[e.key]?.fields || {};
      const marks = stateMarksOf(edits, e);
      const box = (field, value, o = {}) => boxHtml(FIELD_LABELS[field], value, { key: e.key, field, pinned: Object.prototype.hasOwnProperty.call(pins, field), stateMark: marks[field], ...o });
      const locksPinned = Array.isArray(edits.pins[e.key]?.locks);
      return `
        <div class="ec-toolbar"><span class="ec-hint">AI와 판독이 틀렸다면 고쳐 주세요. 고친 값은 프롬프트에도 그대로 들어갑니다.</span><button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="ec-edit" data-target="profile:${escHtml(e.key)}">✎ 정보 편집</button></div>
        <div class="ext-app-card"><div class="ec-h">📍 지금 상태</div>
          <div class="ec-grid-3">${box('location', f.location)}${box('mood', f.mood)}${box('health', f.health)}</div>
          <div class="ec-sub-h">🎯 목표${marks.goals ? `<span class="ec-mark">✎ T${marks.goals.t}</span>` : ''}</div>
          ${f.goals.length ? `<ul class="ec-ul">${f.goals.map(g => `<li>${escHtml(g)}</li>`).join('')}</ul>` : '<div class="ec-muted">기록된 목표가 없습니다.</div>'}
        </div>
        <div class="ext-app-card"><div class="ec-h">🧠 심리 · 말투</div>
          <div class="ec-grid-2">${box('coreMind', f.coreMind)}${box('psyche', f.psyche)}${box('selfNarrative', f.selfNarrative)}${box('persona', f.persona)}</div>
          <div style="margin-top:10px">${box('voice', f.voice || f.voiceAuto, { hint: f.voice ? '' : '대사에서 자동 요약' })}</div>
        </div>
        <div class="ext-app-card"><div class="ec-h">🧭 동기 6가지</div>
          <div class="ec-grid-3">${BRANCH_ORDER.map(b => box(b, f[b], { hint: BRANCH_HINTS[b] })).join('')}</div>
        </div>
        <div class="ec-cards">
          <div class="ext-app-card"><div class="ec-h">🔒 연속성 고정점${locksPinned ? `<span class="ec-h-act"><span class="ec-mark">✎ 고정</span><button type="button" class="ec-x" title="자동값으로 되돌리기" data-ext-action="ec-reset-field" data-key="${escHtml(e.key)}" data-field="locks">↺</button></span>` : ''}</div>
            ${f.locks.length ? `<ul class="ec-ul">${f.locks.map(l => `<li>${escHtml(l)}</li>`).join('')}</ul>` : '<div class="ec-muted">바뀌면 안 되는 사실이 아직 없습니다.</div>'}</div>
          <div class="ext-app-card"><div class="ec-h">🏷 필드</div>
            ${f.fields.length ? `<div class="ec-kv">${f.fields.map(x => `<span class="k">${escHtml(x.key)}</span><span class="v">${escHtml(x.value)}</span><span class="m">${x.source === 'user' ? `<span class="ec-mark">✎</span><button type="button" class="ec-x" title="자동값으로 되돌리기" data-ext-action="ec-reset-field" data-key="${escHtml(e.key)}" data-field="custom:${escHtml(x.key)}">↺</button>` : `T${x.turnIdx}`}</span>`).join('')}</div>` : '<div class="ec-muted">관찰된 필드가 없습니다. 편집에서 직접 추가할 수 있습니다.</div>'}</div>
        </div>`;
    };

    const formField = (label, control, hint = '') => `<label class="ec-field"><span>${escHtml(label)}${hint ? ` <em>${escHtml(hint)}</em>` : ''}</span>${control}</label>`;
    const inputCtl = (name, value = '', ph = '', type = 'text') => `<input class="ext-app-input" type="${type}" name="${name}" value="${escHtml(value)}" placeholder="${escHtml(ph)}">`;
    const areaCtl = (name, value = '', ph = '', rows = 2) => `<textarea class="ext-app-input" name="${name}" rows="${rows}" placeholder="${escHtml(ph)}">${escHtml(value)}</textarea>`;
    const kvEditRows = (fields, extra = 2) => [...fields.map((x, i) => [i, x.key, x.value, x.key]), ...Array.from({ length: extra }, (_, j) => [fields.length + j, '', '', ''])]
      .map(([i, k, v, o]) => `${inputCtl(`f_fk_${i}`, k, '필드 이름')}${inputCtl(`f_fv_${i}`, v, '값')}<input type="hidden" name="f_fo_${i}" value="${escHtml(o)}">`).join('');
    const identityFormHtml = (f) => `
      <div class="ec-sub-h">심리 · 말투 <span class="ec-hint-inline">고친 값은 고정되고, ↺로 자동값에 되돌립니다</span></div>
      <div class="ec-form-grid">${formField('핵심 심리', areaCtl('f_coreMind', f.coreMind, '이 인물을 움직이는 한 줄'))}${formField('현재 심리', areaCtl('f_psyche', f.psyche))}${formField('자기 서사', areaCtl('f_selfNarrative', f.selfNarrative, '스스로를 어떻게 보는가'))}${formField('겉모습 · 페르소나', areaCtl('f_persona', f.persona))}</div>
      <div style="margin-top:10px">${formField('말투', areaCtl('f_voice', f.voice || f.voiceAuto || '', '예: 짧게 끊는 존댓말, 상대를 "세령 씨"라고 부름'))}</div>
      <div class="ec-sub-h">동기 6가지</div>
      <div class="ec-grid-3">${BRANCH_ORDER.map(b => formField(`${FIELD_LABELS[b]} · ${BRANCH_HINTS[b]}`, areaCtl(`f_${b}`, f[b] || ''))).join('')}</div>
      <div style="margin-top:10px">${formField('연속성 고정점', areaCtl('f_locks', ensureArray(f.locks).join('\n'), '바뀌면 안 되는 사실', 3), '한 줄에 하나')}</div>`;
    const profileForm = (st, edits, e) => {
      const f = fieldValuesOf(e);
      return `<div class="ext-app-card ec-form" data-ext-form="profile">
        <div class="ec-h">✎ ${escHtml(e.name)} 정보 편집</div>
        <div class="ec-sub-h">지금 상태 <span class="ec-hint-inline">이야기에서 새 값이 나오면 그 값으로 이어집니다</span></div>
        <div class="ec-grid-3">${formField('위치', inputCtl('f_location', f.location))}${formField('기분', inputCtl('f_mood', f.mood))}${formField('컨디션', inputCtl('f_health', f.health))}</div>
        <div style="margin-top:10px">${formField('목표', areaCtl('f_goals', f.goals.join('\n'), '', 3), '한 줄에 하나')}</div>
        ${identityFormHtml(f)}
        <div class="ec-sub-h">필드 <span class="ec-hint-inline">이름을 비우면 그 필드를 지웁니다</span></div>
        <div class="ec-kv-edit">${kvEditRows(f.fields)}</div>
        <div class="ec-form-actions"><button type="button" class="ext-app-btn" data-ext-action="ec-cancel">취소</button><button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="ec-save-profile" data-key="${escHtml(e.key)}">저장</button></div>
      </div>`;
    };

    const relGaugeHtml = (from, fromName, to, toName, g, compactSecondary = true) => {
      const data = { from, to };
      const secondary = (g.trust != null || g.tension != null)
        ? `<div class="ec-mini">${g.trust != null ? gaugeHtml({ name: '신뢰', value: g.trust, scale: 'trust', labelPos: 'right', action: 'ec-rel-set', data: { ...data, metric: 'trust' } }) : '<span></span>'}${g.tension != null ? gaugeHtml({ name: '긴장', value: g.tension, scale: 'tension', labelPos: 'right', action: 'ec-rel-set', data: { ...data, metric: 'tension' } }) : ''}</div>`
        : '';
      return `<div>${gaugeHtml({ name: `${fromName} → ${toName}`, value: g.score, min: -100, max: 100, scale: 'relation', fmt: 'signed', bipolar: true, labelPos: 'right', action: 'ec-rel-set', data: { ...data, metric: 'score' }, mark: g.edited, ends: ['증오', '평이', '애정'], sub: g.source === 'none' && !g.edited ? '기록 없음 · 끌어서 정할 수 있습니다' : '' })}${compactSecondary ? secondary : ''}</div>`;
    };
    const stageHtml = (e, g) => {
      const cur = g.source === 'relsim' ? Math.max(0, RELSIM_STAGES.indexOf(g.stage || 'stranger')) : -1;
      return `<div class="ec-stage-wrap"><div class="ec-box-label"><span>관계 단계 · ${PERSONA_LABEL} → ${escHtml(e.name)}</span></div><div class="ec-stage">${RELSIM_STAGES.map((s, i) => `<button type="button" class="${i === cur ? 'is-on' : (i < cur ? 'is-past' : '')}" data-ext-action="ec-rel-stage" data-key="${escHtml(e.key)}" data-stage="${s}">${RELSIM_STAGE_KO[s]}</button>`).join('<i>›</i>')}</div></div>`;
    };
    const relCardHtml = (st, edits, e, c, ignored) => {
      const ab = relationGauge(st, edits, e.key, c.key, ignored);
      const ba = relationGauge(st, edits, c.key, e.key, ignored);
      const isPersona = c.key === PERSONA_KEY;
      const ev = [...ab.records.slice(0, 2), ...ba.records.slice(0, 2)].sort((x, y) => Number(y.turnIdx || 0) - Number(x.turnIdx || 0)).slice(0, 3)
        .map(r => `${escHtml(r.from)} → ${escHtml(r.to)} · ${escHtml(r.dimension)}: ${escHtml(compactText(r.value, 90))} (T${r.turnIdx})`);
      const outcome = ba.pair?.lastOutcome;
      if (isPersona && outcome) ev.unshift(`최근 판정: ${escHtml(relsimActKo(outcome.act))} ${outcome.success ? '성공' : '실패'} (${outcome.percent}%, 굴림 ${outcome.roll}) · T${outcome.turnIdx}`);
      const canReset = ab.offsetEdited || ba.offsetEdited;
      return `<div class="ext-app-card">
        <div class="ec-h">${isPersona ? '<span class="ec-av is-sm" style="--av:#38bdf8">★</span>' : avHtml(c.name, ' is-sm')}<span>${escHtml(c.name)}</span><span class="ec-muted">${c.together ? `함께 ${c.together}장면 · 마지막 T${c.lastTogether}` : ''}</span>
          <span class="ec-h-act">${canReset ? `<button type="button" class="ec-x" data-ext-action="ec-rel-reset" data-from="${escHtml(e.key)}" data-to="${escHtml(c.key)}" title="직접 조정한 값을 지우고 자동값으로">↺ 자동값</button>` : ''}${isPersona ? '' : `<button type="button" class="ec-x" data-ext-action="ec-select" data-key="${escHtml(c.key)}" title="이 인물로 이동">→</button>`}</span></div>
        <div class="ec-rel-grid">${relGaugeHtml(e.key, e.name, c.key, c.name, ab)}${relGaugeHtml(c.key, c.name, e.key, e.name, ba)}</div>
        ${isPersona ? stageHtml(e, ba) : ''}
        ${ev.length ? `<div class="ec-ev">${ev.join('<br>')}</div>` : ''}
      </div>`;
    };
    const relationsView = (st, edits, e, ignored, cards) => {
      const cps = counterpartsOf(st, edits, e, ignored, cards);
      const listed = new Set(cps.map(c => c.key));
      const options = [
        ...(listed.has(PERSONA_KEY) ? [] : [[PERSONA_KEY, `★ ${PERSONA_LABEL}`]]),
        ...sortedEntities(st).filter(o => o.key !== e.key && !listed.has(o.key)).map(o => [o.key, o.name])
      ];
      return `<div class="ec-toolbar"><span class="ec-hint">게이지를 끌어서 조정합니다. 오른쪽 위 꼬리표가 관계의 정의입니다 (증오 · 적대 · 경계 · 평이 · 호감 · 친밀 · 애정).</span>
          ${options.length ? `<span class="ec-inline" data-ext-form="rel-add"><select class="ext-app-select" name="f_rel_target">${options.map(([k, n]) => `<option value="${escHtml(k)}">${escHtml(n)}</option>`).join('')}</select><button type="button" class="ext-app-btn" data-ext-action="ec-rel-add" data-key="${escHtml(e.key)}">＋ 관계 추가</button></span>` : ''}</div>
        ${cps.length ? cps.map(c => relCardHtml(st, edits, e, c, ignored)).join('') : '<div class="ext-app-card ec-empty">아직 기록된 관계가 없습니다.<br>＋ 관계 추가로 직접 만들 수 있습니다.</div>'}`;
    };

    const readRows = (items) => items.map(it => `<div class="ec-read"><b>${escHtml(it.title || '')}</b><span>${escHtml(it.body || '')}</span></div>`).join('');
    const worldGaugeHtml = (it, lastTurn) => {
      const due = Number(it.dueInDays || 0);
      const elapsed = Math.max(0, lastTurn - Number(it.startedTurn || 0));
      const pct = due > 0 ? Math.round(clamp((elapsed / due) * 100, 0, 100, 0)) : 0;
      const tone = { surfaced: '#ef4444', not_due: '#f59e0b', held: '#94a3b8', ended: '#475569' }[it.status] || '#94a3b8';
      // Only a deadline has progress to show; other movements are a status line.
      return gaugeHtml({ name: `${it.kindKo || it.kind}${it.keyword ? ` · ${it.keyword}` : ''}`, value: pct, state: WORLD_DYNAMICS_STATUS_LABELS[it.status] || it.status, tone, labelPos: 'left', noBar: due <= 0, numText: due > 0 ? `${Math.min(elapsed, due)}/${due}턴` : `T${it.startedTurn}부터`, sub: escHtml(compactText(it.summary, 160)) });
    };
    const sleepGaugeOf = (st, e) => readerGaugeOf(st, 'sleep', e.name) || { depth: 0, wakefulness: 100, asleep: false, tier: '각성' };
    const domainsView = (st, edits, e, ignored) => {
      const rs = st.reader || DEFAULT_READER_STATE();
      const r = rs.readings || {};
      const mine = list => ensureArray(list).filter(it => entityKey(it.person || '') === e.key || String(it.title || '').startsWith(`${e.name} `));
      const card = (title, inner, empty) => `<div class="ext-app-card"><div class="ec-h">${title}</div>${inner || `<div class="ec-muted">${escHtml(empty)}</div>`}</div>`;
      const trail = ensureArray(e.history).slice(-4).map(h => `<span class="ec-tag">T${h.turnIdx}${h.location ? ` · ${escHtml(compactText(h.location, 24))}` : ''}${h.mood ? ` · ${escHtml(compactText(h.mood, 24))}` : ''}</span>`).join('');
      const memory = `${readRows(mine(r.previous))}${trail ? `<div class="ec-box-label" style="margin-top:8px"><span>최근 상태 흐름</span></div><div class="ec-tags">${trail}</div>` : ''}`;
      const sl = sleepGaugeOf(st, e);
      const body = readerGaugeOf(st, 'body', e.name);
      const bodyHtml = `${gaugeHtml({ name: '수면', value: sl.depth, max: BODY_STATE_SLEEP_MAX_DEPTH, scale: 'sleep', fmt: 'of', labelPos: 'left' })}${gaugeHtml({ name: '컨디션', value: conditionOf(body), scale: 'condition', labelPos: 'left' })}${readRows(mine(r.state))}`;
      const world = ensureArray(rs.gauges?.worldDynamics).filter(it => String(it.summary || '').includes(e.name));
      const ig = readerGaugeOf(st, 'intimacy', e.name);
      const intimacy = ig ? `${gaugeHtml({ name: '흥분', value: ig.excitement, scale: 'excitement', labelPos: 'left' })}${gaugeHtml({ name: '절정', value: ig.climax, scale: 'climax', labelPos: 'left', fmt: 'pct' })}${ig.position || ig.barrier?.label ? `<div class="ec-tags">${ig.position ? `<span class="ec-tag">${escHtml(ig.position)}</span>` : ''}${ig.barrier?.label ? `<span class="ec-tag">피임: ${escHtml(ig.barrier.label)}</span>` : ''}</div>` : ''}${readRows(mine(r.intimacy))}` : readRows(mine(r.intimacy));
      const pg = relationGauge(st, edits, PERSONA_KEY, e.key, ignored);
      const relItems = ensureArray(r.relsim).filter(it => pg.pairKey && it.pair === pg.pairKey);
      const relsim = pg.source === 'relsim' ? `${gaugeHtml({ name: `${PERSONA_LABEL} → ${e.name} · ${RELSIM_STAGE_KO[pg.stage] || pg.stage}`, value: pg.score, min: -100, max: 100, scale: 'relation', fmt: 'signed', bipolar: true, labelPos: 'left' })}${readRows(relItems)}` : readRows(relItems);
      const vm = voiceMetersOf(e);
      const addr = Object.keys(e.voice?.addressing || {}).slice(0, 5);
      const samples = ensureArray(e.voice?.samples).slice(-2).map(x => `<div class="ec-read"><span>“${escHtml(compactText(x.text, 120))}” · T${x.turnIdx}</span></div>`).join('');
      const dialogue = vm.lines ? `${vm.formality != null ? gaugeHtml({ name: '말씨', value: vm.formality, min: -100, max: 100, scale: 'formality', bipolar: true, labelPos: 'left', numText: `존댓말 ${e.voice.formal} · 반말 ${e.voice.casual}` }) : ''}${vm.avgLength != null ? gaugeHtml({ name: '대사 길이', value: Math.min(80, vm.avgLength), max: 80, scale: 'lineLength', labelPos: 'left', numText: `평균 ${vm.avgLength}자` }) : ''}${addr.length ? `<div class="ec-tags">${addr.map(a => `<span class="ec-tag">호칭 ${escHtml(a)}</span>`).join('')}</div>` : ''}${samples}` : '';
      return `<div class="ec-toolbar"><span class="ec-hint">이 인물에 해당하는 판독만 모았습니다. 왼쪽 위 꼬리표가 지금 상태의 정의입니다. 값은 📊 게이지에서 조정합니다.</span></div>
        <div class="ec-cards">
          ${card('🕰 기억 · 장면 변수', memory, '이 인물의 기억 판독이 없습니다.')}
          ${card('🩺 몸 · 컨디션 · 수면', bodyHtml, '')}
          ${card('🌐 세계 오프신 동태', world.map(it => worldGaugeHtml(it, Number(st.meta.lastTurnIdx || 0))).join(''), '이 인물과 직접 얽힌 동태가 없습니다. 전체는 🌐 장면 · 세계에서 봅니다.')}
          ${card('💕 친밀 · 정사', intimacy, '친밀 장면 기록이 없습니다.')}
          ${card('💞 연애 · 호감 판정', relsim, '주인공과의 연애 판정 기록이 없습니다.')}
          ${card('💬 대사 · 종결어미', dialogue, '이 인물의 대사가 아직 없습니다.')}
        </div>`;
    };

    const bodyFormHtml = (e, body) => {
      const ills = new Set(ensureArray(body?.illnesses).map(i => i.key));
      return `<div class="ec-form" data-ext-form="body" style="margin-top:10px">
        <div class="ec-sub-h">질환</div>
        <div class="ec-checks">${Object.entries(BODY_STATE_ILLNESS).map(([k, spec]) => `<label><input type="checkbox" name="f_ill_${k}"${ills.has(k) ? ' checked' : ''}> ${escHtml(spec.label)}</label>`).join('')}</div>
        <div class="ec-form-grid" style="margin-top:10px">${formField('부상', areaCtl('f_injuries', ensureArray(body?.injuries).map(i => i.text).join('\n'), '한 줄에 하나'))}${formField('증상', areaCtl('f_symptoms', ensureArray(body?.symptoms).join('\n'), '한 줄에 하나'))}</div>
        <div style="margin-top:10px">${formField('피임', inputCtl('f_contra', body?.contraception || ''))}</div>
        <div class="ec-form-actions"><button type="button" class="ext-app-btn" data-ext-action="ec-cancel">취소</button><button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="ec-body-save" data-key="${escHtml(e.key)}">저장</button></div>
      </div>`;
    };
    const gaugesView = (st, edits, e, ignored, cards) => {
      const name = e.name;
      const sl = sleepGaugeOf(st, e);
      const slFound = readerGaugeOf(st, 'sleep', name);
      const body = readerGaugeOf(st, 'body', name);
      const ig = readerGaugeOf(st, 'intimacy', name);
      const pg = relationGauge(st, edits, PERSONA_KEY, e.key, ignored);
      const vm = voiceMetersOf(e);
      const set = (kind, field) => ({ kind, key: e.key, field });
      const sleepCard = `<div class="ext-app-card"><div class="ec-h">😴 수면</div>
        ${gaugeHtml({ name: '수면 깊이', value: sl.depth, max: BODY_STATE_SLEEP_MAX_DEPTH, scale: 'sleep', fmt: 'of', labelPos: 'left', action: 'ec-gauge-set', data: set('sleep', 'depth'), mark: isUserHeld(slFound), sub: `각성도 ${sl.wakefulness}% · ${sl.asleep ? '자는 중' : '깨어 있음'}` })}
        <div class="ec-hint">0이면 깨어 있습니다. 잠든 동안 턴마다 깊어집니다.</div></div>`;
      const listTags = (label, list) => (list.length ? `<div class="ec-box-label" style="margin-top:8px"><span>${label}</span></div><div class="ec-tags">${list.map(x => `<span class="ec-tag">${escHtml(x)}</span>`).join('')}</div>` : '');
      const bodyCard = `<div class="ext-app-card"><div class="ec-h">🩺 몸 상태<span class="ec-h-act">${ui.editing === `body:${e.key}` ? '' : `<button type="button" class="ext-app-btn" data-ext-action="ec-edit" data-target="body:${escHtml(e.key)}">✎ 편집</button>`}</span></div>
        ${gaugeHtml({ name: '컨디션', value: conditionOf(body), scale: 'condition', labelPos: 'left', mark: isUserHeld(body), sub: '질환·부상·증상으로 계산합니다' })}
        ${gaugeHtml({ name: '월경', value: Number(body?.period?.active ? body.period.day : 0), max: 7, scale: 'period', labelPos: 'left', action: 'ec-gauge-set', data: set('body', 'periodDay'), numText: body?.period?.active ? `${body.period.day}/7` : '—' })}
        ${listTags('질환', ensureArray(body?.illnesses).map(i => i.label))}${listTags('부상', ensureArray(body?.injuries).map(i => i.text))}${listTags('증상', ensureArray(body?.symptoms))}${body?.contraception ? listTags('피임', [body.contraception]) : ''}
        ${ui.editing === `body:${e.key}` ? bodyFormHtml(e, body) : ''}</div>`;
      const intimacyCard = ig
        ? `<div class="ext-app-card"><div class="ec-h">💕 친밀</div>
          ${gaugeHtml({ name: '흥분', value: ig.excitement, scale: 'excitement', labelPos: 'left', action: 'ec-gauge-set', data: set('intimacy', 'excitement'), mark: isUserHeld(ig) })}
          ${gaugeHtml({ name: '윤활', value: ig.lubrication, scale: 'lubrication', labelPos: 'left', fmt: 'pct', action: 'ec-gauge-set', data: set('intimacy', 'lubrication') })}
          ${gaugeHtml({ name: '절정', value: ig.climax, scale: 'climax', labelPos: 'left', fmt: 'pct', action: 'ec-gauge-set', data: set('intimacy', 'climax') })}
          ${gaugeHtml({ name: '사정', value: ig.ejaculation, scale: 'climax', labelPos: 'left', fmt: 'pct', action: 'ec-gauge-set', data: set('intimacy', 'ejaculation') })}
          <div class="ec-form-grid" style="margin-top:8px">
            <label class="ec-field ec-form"><span class="ec-muted">체위</span><select class="ext-app-select" data-ext-change="ec-gauge-set" data-kind="intimacy" data-key="${escHtml(e.key)}" data-field="position"><option value="">—</option>${INTIMACY_POSITIONS.map(([lbl]) => `<option value="${escHtml(lbl)}"${ig.position === lbl ? ' selected' : ''}>${escHtml(lbl)}</option>`).join('')}</select></label>
            <label class="ec-field ec-form"><span class="ec-muted">피임</span><select class="ext-app-select" data-ext-change="ec-gauge-set" data-kind="intimacy" data-key="${escHtml(e.key)}" data-field="barrier"><option value="">—</option>${Object.entries(BODY_STATE_CONTRACEPTION).map(([k, spec]) => `<option value="${k}"${ig.barrier?.state === k ? ' selected' : ''}>${escHtml(spec.label)}</option>`).join('')}</select></label>
          </div></div>`
        : `<div class="ext-app-card"><div class="ec-h">💕 친밀</div><div class="ec-muted">친밀 장면 기록이 없습니다.</div><div class="ec-form-actions"><button type="button" class="ext-app-btn" data-ext-action="ec-gauge-create" data-kind="intimacy" data-key="${escHtml(e.key)}">게이지 만들기</button></div></div>`;
      const relsimCard = pg.source === 'relsim'
        ? `<div class="ext-app-card"><div class="ec-h">💞 주인공과의 관계</div>${relGaugeHtml(PERSONA_KEY, PERSONA_LABEL, e.key, name, pg)}${stageHtml(e, pg)}</div>`
        : `<div class="ext-app-card"><div class="ec-h">💞 주인공과의 관계</div><div class="ec-muted">연애·호감 판정 기록이 없습니다.</div><div class="ec-form-actions"><button type="button" class="ext-app-btn" data-ext-action="ec-gauge-create" data-kind="relsim" data-key="${escHtml(e.key)}">게이지 만들기</button></div></div>`;
      const voiceCard = `<div class="ext-app-card"><div class="ec-h">💬 말투</div>${vm.lines ? `${vm.formality != null ? gaugeHtml({ name: '말씨', value: vm.formality, min: -100, max: 100, scale: 'formality', bipolar: true, labelPos: 'left', numText: `대사 ${vm.lines}줄` }) : ''}${vm.avgLength != null ? gaugeHtml({ name: '대사 길이', value: Math.min(80, vm.avgLength), max: 80, scale: 'lineLength', labelPos: 'left', numText: `평균 ${vm.avgLength}자` }) : ''}<div class="ec-hint">대사에서 자동으로 계산합니다. 말투 설명은 🧠 인물 정보에서 고칩니다.</div>` : '<div class="ec-muted">이 인물의 대사가 아직 없습니다.</div>'}</div>`;
      const cps = counterpartsOf(st, edits, e, ignored, cards).filter(c => c.key !== PERSONA_KEY).slice(0, 4);
      const relSummary = `<div class="ext-app-card"><div class="ec-h">🤝 관계 요약<span class="ec-h-act"><button type="button" class="ec-x" data-ext-action="ec-section" data-section="relations">관계에서 조정 →</button></span></div>${cps.length ? cps.map((c) => {
        const g = relationGauge(st, edits, e.key, c.key, ignored);
        return gaugeHtml({ name: `→ ${c.name}`, value: g.score, min: -100, max: 100, scale: 'relation', fmt: 'signed', bipolar: true, labelPos: 'right' });
      }).join('') : '<div class="ec-muted">다른 인물과의 관계 기록이 없습니다.</div>'}</div>`;
      return `<div class="ec-toolbar"><span class="ec-hint">게이지를 끌면 바로 저장되고, 다음 턴은 고친 값에서 이어서 판독합니다. ✎ 표시는 지금 직접 고친 값이 유지되는 중이라는 뜻입니다.</span></div>
        <div class="ec-cards">${sleepCard}${bodyCard}${relsimCard}${intimacyCard}${voiceCard}${relSummary}</div>`;
    };

    const cardFormHtml = (cat, idx, c) => {
      const spec = CARD_TYPES[cat];
      const ctl = ([field, label, type]) => {
        const v = c?.[field] ?? '';
        if (type === 'area') return formField(label, areaCtl(`f_card_${field}`, v));
        if (type === 'number') return formField(label, inputCtl(`f_card_${field}`, v, '', 'number'));
        if (type === 'stage') return formField(label, `<select class="ext-app-select" name="f_card_${field}">${RELSIM_STAGES.map(s => `<option value="${s}"${(v || 'aware') === s ? ' selected' : ''}>${RELSIM_STAGE_KO[s]}</option>`).join('')}</select>`);
        if (type === 'tone') return formField(label, `<select class="ext-app-select" name="f_card_${field}">${TONE_OPTIONS.map(([val, lbl]) => `<option value="${val}"${String(v) === val ? ' selected' : ''}>${lbl}</option>`).join('')}</select>`);
        return formField(label, inputCtl(`f_card_${field}`, v));
      };
      return `<div class="ec-form" data-ext-form="card"><div class="ec-form-grid">${spec.fields.map(ctl).join('')}</div>
        <div class="ec-form-actions"><button type="button" class="ext-app-btn" data-ext-action="ec-cancel">취소</button><button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="ec-card-save" data-cat="${cat}" data-idx="${idx}">저장</button></div></div>`;
    };
    const cardsView = (st, e, cards) => {
      const mineOf = cat => ensureArray(cards[cat]).map((c, idx) => ({ c, idx })).filter(({ c }) => entityKey(c?.[CARD_TYPES[cat].nameField]) === e.key);
      const missing = Object.keys(CARD_TYPES).filter(cat => !mineOf(cat).length);
      const blocks = Object.keys(CARD_TYPES).flatMap(cat => mineOf(cat).map(({ c, idx }) => {
        const spec = CARD_TYPES[cat];
        const editing = ui.editing === `card:${cat}:${idx}`;
        const rows = spec.fields.map(([field, label, type]) => {
          let v = c?.[field];
          if (type === 'stage') v = RELSIM_STAGE_KO[v] || v;
          if (type === 'tone') v = (TONE_OPTIONS.find(([val]) => val === String(v || '')) || [])[1] || v;
          return v !== undefined && v !== null && String(v) !== '' ? `<span class="k">${escHtml(label)}</span><span class="v">${escHtml(v)}</span><span class="m"></span>` : '';
        }).join('');
        return `<div class="ext-app-card"><div class="ec-h">${spec.icon} ${spec.label}<span class="ec-h-act">${editing ? '' : `<button type="button" class="ext-app-btn" data-ext-action="ec-edit" data-target="card:${cat}:${idx}">✎ 편집</button>${confirmButtons(`card:${cat}:${idx}`, 'ec-card-delete', '삭제', { cat, idx })}`}</span></div>
          ${editing ? cardFormHtml(cat, idx, c) : (rows ? `<div class="ec-kv">${rows}</div>` : '<div class="ec-muted">비어 있습니다. ✎ 편집으로 채워 주세요.</div>')}</div>`;
      }));
      return `<div class="ec-toolbar"><span class="ec-hint">카드는 판독의 기준값입니다. 프롬프트에도 [Entity Core Cards]로 들어갑니다.</span>${missing.map(cat => `<button type="button" class="ext-app-btn" data-ext-action="ec-card-new" data-cat="${cat}" data-key="${escHtml(e.key)}" title="${escHtml(CARD_TYPES[cat].hint)}">＋ ${CARD_TYPES[cat].label}</button>`).join('')}</div>
        ${blocks.length ? `<div class="ec-cards">${blocks.join('')}</div>` : '<div class="ext-app-card ec-empty">이 인물의 카드가 없습니다.<br>위의 ＋ 버튼으로 체질·유대·친밀 카드를 만들 수 있습니다.</div>'}`;
    };

    const sceneView = (st, edits) => {
      const rs = st.reader || DEFAULT_READER_STATE();
      const r = rs.readings || {};
      const names = Object.values(st.entities).map(e => e.name).filter(Boolean);
      const general = ensureArray(r.previous).filter(it => !names.some(n => String(it.title || '').startsWith(`${n} `)));
      const banner = r.banner;
      const last = Number(st.meta.lastTurnIdx || 0);
      const world = ensureArray(rs.gauges?.worldDynamics).slice().reverse();
      const co = Object.values(st.copresence).sort((a, b) => b.count - a.count).slice(0, 10);
      return `<div class="ec-main" data-ext-scroll="ec-main:${SCENE_KEY}">
        <div class="ec-hero"><span class="ec-av is-lg" style="--av:#334155;color:#e2e8f0">🌐</span><div class="ec-hero-main"><div class="ec-hero-name">장면 · 세계</div><div class="ec-hero-sub">T${last}${st.meta.lastLoc ? ` · ${escHtml(st.meta.lastLoc)}` : ''} · 인물 하나에 묶이지 않는 판독</div></div></div>
        <div class="ec-cards">
          <div class="ext-app-card"><div class="ec-h">🎬 지금 장면</div>${banner ? `${banner.arcReading ? `<div class="ec-box-val">${escHtml(banner.arcReading)}</div>` : ''}${banner.variance ? `<div class="ec-tags"><span class="ec-tag">장면 변수 · ${escHtml(banner.variance.categoryLabel)}</span></div><div class="ec-hint">${escHtml(banner.variance.text)}</div>` : ''}` : '<div class="ec-muted">아직 판독한 턴이 없습니다.</div>'}</div>
          <div class="ext-app-card"><div class="ec-h">🕰 기억 · 장면 변수</div>${general.length ? readRows(general) : '<div class="ec-muted">장면 전체에 걸친 기억 판독이 없습니다.</div>'}</div>
          <div class="ext-app-card" style="grid-column:1/-1"><div class="ec-h">🌐 세계 오프신 동태<span class="ec-h-act ec-muted">${world.filter(w => w.status !== 'ended').length}건 진행</span></div>
            ${world.length ? world.map(it => `<div>${worldGaugeHtml(it, last)}<div class="ec-form-actions" style="margin-top:2px">${it.status === 'ended' ? `<button type="button" class="ec-x" data-ext-action="ec-world-status" data-id="${escHtml(it.id)}" data-status="surfaced">다시 열기</button>` : `${it.status !== 'held' ? `<button type="button" class="ec-x" data-ext-action="ec-world-status" data-id="${escHtml(it.id)}" data-status="held">보류</button>` : `<button type="button" class="ec-x" data-ext-action="ec-world-status" data-id="${escHtml(it.id)}" data-status="surfaced">보류 풀기</button>`}<button type="button" class="ec-x" data-ext-action="ec-world-status" data-id="${escHtml(it.id)}" data-status="ended">종료 처리</button>`}</div></div>`).join('') : '<div class="ec-muted">장면 밖에서 움직이는 일이 없습니다.</div>'}</div>
          <div class="ext-app-card"><div class="ec-h">💬 대사 · 종결어미</div>${ensureArray(r.dialogue).length ? readRows(r.dialogue) : '<div class="ec-muted">대사 판독이 없습니다.</div>'}</div>
          <div class="ext-app-card"><div class="ec-h">👥 함께 등장</div>${co.length ? `<div class="ec-kv">${co.map(c => `<span class="k">${escHtml(st.entities[c.a]?.name || c.a)} · ${escHtml(st.entities[c.b]?.name || c.b)}</span><span class="v">${c.count}장면</span><span class="m">T${c.lastTurn}</span>`).join('')}</div>` : '<div class="ec-muted">아직 없습니다.</div>'}</div>
        </div></div>`;
    };

    const addView = () => {
      const blank = { coreMind: '', psyche: '', selfNarrative: '', persona: '', voice: '', voiceAuto: '', locks: [], ...Object.fromEntries(BRANCH_ORDER.map(b => [b, ''])) };
      return `<div class="ec-main" data-ext-scroll="ec-main:add">
        <div class="ec-hero"><span class="ec-av is-lg" style="--av:var(--ext-accent)">＋</span><div class="ec-hero-main"><div class="ec-hero-name">인물 추가</div><div class="ec-hero-sub">직접 만든 인물도 자동으로 찾은 인물처럼 관계·게이지·카드를 갖고 프롬프트에 들어갑니다. 이야기에 등장하면 그때부터 함께 추적합니다.</div></div></div>
        <div class="ext-app-card ec-form" data-ext-form="add">
          <div class="ec-h">기본</div>
          <div class="ec-form-grid">${formField('이름', inputCtl('f_name', '', '필수'), '필수')}${formField('위치', inputCtl('f_location', ''))}${formField('기분', inputCtl('f_mood', ''))}${formField('컨디션', inputCtl('f_health', ''))}</div>
          <div style="margin-top:10px">${formField('목표', areaCtl('f_goals', '', '한 줄에 하나', 2), '한 줄에 하나')}</div>
          ${identityFormHtml(blank)}
          <div class="ec-sub-h">필드</div>
          <div class="ec-kv-edit">${kvEditRows([], 3)}</div>
          <div class="ec-sub-h">주인공과의 관계</div>
          ${gaugeHtml({ name: `${PERSONA_LABEL} → 새 인물`, value: 0, min: -100, max: 100, scale: 'relation', fmt: 'signed', bipolar: true, labelPos: 'right', inputName: 'f_rel_persona', ends: ['증오', '평이', '애정'] })}
          <div class="ec-form-grid" style="margin-top:8px">${formField('관계 단계', `<select class="ext-app-select" name="f_stage"><option value="">기록하지 않음</option>${RELSIM_STAGES.map(s => `<option value="${s}">${RELSIM_STAGE_KO[s]}</option>`).join('')}</select>`)}</div>
          <div class="ec-sub-h">카드 <span class="ec-hint-inline">비워 두면 만들지 않습니다</span></div>
          <div class="ec-form-grid">${formField('체질 카드 · 기본 메모', areaCtl('f_body_notes', ''))}${formField('친밀 카드 · 경계', areaCtl('f_boundaries', ''))}</div>
          <div class="ec-form-actions"><button type="button" class="ext-app-btn" data-ext-action="ec-view" data-view="main">취소</button><button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="ec-add-entity">＋ 인물 추가</button></div>
        </div></div>`;
    };

    const settingControlHtml = (f, value) => {
      const data = `data-ext-change="ec-setting" data-key="${escHtml(f.key)}"`;
      if (f.type === 'boolean') return `<span class="ec-switch"><input type="checkbox" ${data}${value !== false ? ' checked' : ''} aria-label="${escHtml(f.label)}"></span>`;
      if (f.type === 'select') return `<select class="ext-app-select" ${data}>${ensureArray(f.options).map(o => `<option value="${escHtml(o.value)}"${String(value) === String(o.value) ? ' selected' : ''}>${escHtml(o.label)}</option>`).join('')}</select>`;
      if (f.type === 'number') return `<input class="ext-app-input" type="number" ${data} value="${escHtml(value)}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${f.step != null ? ` step="${f.step}"` : ''}>`;
      return `<input class="ext-app-input" type="text" ${data} value="${escHtml(value ?? '')}">`;
    };
    const settingsView = async (scopeId, raw, st, edits, cards, cfg) => {
      const sections = [];
      ensureArray(manifest.settings).forEach((f) => {
        const name = f.section || '일반';
        let sec = sections.find(s => s.name === name);
        if (!sec) { sec = { name, fields: [] }; sections.push(sec); }
        sec.fields.push(f);
      });
      const hidden = Object.entries(edits.pins).filter(([, p]) => p?.hidden);
      const preview = buildPromptBlocks(st, cfg, '', edits);
      const previewText = [preview.archive, buildCardsArchivePromptText(cards), preview.live, buildReadingsLivePromptText(st.reader?.readings, st.reader?.lastTurnIdx || 0)].filter(Boolean).join('\n\n');
      const sc = ui.lastCheck;
      return `<div class="ec-settings">
        <div class="ext-app-card"><div class="ec-h">🛠 동작<span class="ec-h-act"><button type="button" class="ext-app-btn" data-ext-action="ec-view" data-view="main">← 인물로 돌아가기</button></span></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="analyze">🧠 지금 AI 분석</button>
            <button type="button" class="ext-app-btn" data-ext-action="rebuild">🔄 장기기억으로 재구축</button>
            <button type="button" class="ext-app-btn" data-ext-action="self-check">🔍 자가 진단</button>
            ${confirmButtons('clear', 'clear-scope', '🗑 이 채팅 기록 초기화')}
          </div>
          <div class="ec-hint">채팅 ${escHtml(scopeId)} · 마지막 턴 T${raw.meta.lastTurnIdx} · 판독 ${readingCount(raw)}건 · AI 분석 ${raw.meta.aiRuns}회${raw.meta.lastAiTurn ? ` (마지막 T${raw.meta.lastAiTurn})` : ''} · 직접 수정 ${edits.timeline.length + Object.keys(edits.pins).length + Object.keys(edits.relations).length}건</div>
          <div class="ec-hint">재구축은 장기기억의 턴을 다시 읽어 인물과 판독을 만듭니다. AI 프로필, 카드, 직접 수정한 값은 그대로 남습니다. 초기화는 이 채팅의 인물·판독·카드·수정 기록을 모두 지웁니다.</div>
          ${raw.meta.lastError ? `<div class="ec-hint" style="color:#fca5a5">최근 오류: ${escHtml(raw.meta.lastError)}</div>` : ''}
          ${sc ? `<div class="ec-tags" style="margin-top:8px"><span class="ec-tag">${sc.ok ? '✅ 정상' : '⚠️ 이상'}</span>${Object.entries(sc.checks || {}).map(([k, v]) => `<span class="ec-tag">${v ? '✓' : '✕'} ${escHtml(k)}</span>`).join('')}</div>` : ''}
        </div>
        ${sections.map(sec => `<div class="ext-app-card"><div class="ec-h">⚙ ${escHtml(sec.name)}</div>${sec.fields.map(f => `<div class="ec-set-row"><div><div class="ec-set-label">${escHtml(f.label || f.key)}</div>${f.description ? `<div class="ec-set-desc">${escHtml(f.description)}</div>` : ''}</div><div>${settingControlHtml(f, cfg[f.key])}</div></div>`).join('')}</div>`).join('')}
        <div class="ext-app-card"><div class="ec-h">🙈 숨긴 인물</div>${hidden.length ? `<div class="ec-kv">${hidden.map(([k, p]) => `<span class="k">${escHtml(p.name || k)}</span><span class="v"></span><span class="m"><button type="button" class="ec-x" data-ext-action="ec-unhide" data-key="${escHtml(k)}">되살리기</button></span>`).join('')}</div>` : '<div class="ec-muted">숨긴 인물이 없습니다.</div>'}</div>
        <div class="ext-app-card"><div class="ec-h">📎 주입 미리보기</div>${previewText ? `<pre class="ec-pre">${escHtml(previewText)}</pre>` : '<div class="ec-muted">지금 주입할 내용이 없습니다.</div>'}</div>
      </div>`;
    };

    const renderApp = async (ctx = {}) => {
      applyOpenCtx(ctx);
      const scopeId = await resolveAppScope(ctx);
      const [{ raw, edits, st }, cards] = await Promise.all([viewOf(scopeId), loadCards(scopeId)]);
      const cfg = settings();
      const ignored = ignoredSetOf(cfg);
      const ents = sortedEntities(st);
      const focus = new Set(selectFocusEntities(st, cfg, '').map(e => e.key));
      if (ui.selected !== SCENE_KEY && !st.entities[ui.selected]) ui.selected = ents[0]?.key || SCENE_KEY;
      const headerBadges = [`채팅 ${scopeId}`, `T${raw.meta.lastTurnIdx}`, `인물 ${ents.length}`, `판독 ${readingCount(raw)}건`, cfg.aiAnalysis === true ? 'AI 분석 켜짐' : '결정론'];
      const headerActions = [{ action: 'ec-view', label: '⚙ 설정', active: ui.view === 'settings', data: { view: ui.view === 'settings' ? 'main' : 'settings' }, title: '설정 · 동작 · 진단' }];
      if (ui.view === 'settings') {
        return { headerBadges, headerActions, bodyHtml: `<style>${EC_CSS}</style>${await settingsView(scopeId, raw, st, edits, cards, cfg)}` };
      }
      let main;
      if (ui.view === 'add') main = addView();
      else if (ui.selected === SCENE_KEY) main = sceneView(st, edits);
      else {
        const e = st.entities[ui.selected];
        const section = ui.section;
        const body = section === 'relations' ? relationsView(st, edits, e, ignored, cards)
          : section === 'domains' ? domainsView(st, edits, e, ignored)
            : section === 'gauges' ? gaugesView(st, edits, e, ignored, cards)
              : section === 'cards' ? cardsView(st, e, cards)
                : (ui.editing === `profile:${e.key}` ? profileForm(st, edits, e) : profileView(st, edits, e));
        main = `<div class="ec-main" data-ext-scroll="ec-main:${escHtml(e.key)}:${section}">${heroHtml(st, edits, e, focus)}${segHtml()}${body}</div>`;
      }
      return { headerBadges, headerActions, flush: true, bodyHtml: `<style>${EC_CSS}</style><div class="ec">${sideHtml(st, ents, focus)}${main}</div>` };
    };

    const settingFromPayload = (payload) => {
      const f = ensureArray(manifest.settings).find(x => x.key === payload.key);
      if (!f) return { ok: false };
      let v = payload.value;
      if (f.type === 'boolean') v = v === true || v === 'true';
      else if (f.type === 'number') {
        const n = Number(v);
        if (!Number.isFinite(n)) return { ok: false, field: f };
        v = clamp(n, f.min ?? -Infinity, f.max ?? Infinity, f.defaultValue);
      } else if (f.type === 'select') {
        if (!ensureArray(f.options).some(o => String(o.value) === String(v))) return { ok: false, field: f };
      } else v = String(v ?? '');
      return { ok: true, field: f, value: v };
    };

    const onAppAction = async (action, payload = {}, ctx = {}) => {
      const scopeId = await resolveAppScope(ctx);
      const cfg = settings();
      const ignored = ignoredSetOf(cfg);
      const key = String(payload.key || '');
      const nameIn = async (k) => (k === PERSONA_KEY ? PERSONA_LABEL : ((await viewOf(scopeId)).st.entities[k]?.name || k));
      switch (action) {
        case 'ec-select': ui.selected = key; ui.view = 'main'; ui.editing = ''; ui.confirm = ''; return { ok: true };
        case 'ec-section': ui.section = SECTIONS.some(([id]) => id === payload.section) ? payload.section : 'profile'; ui.editing = ''; ui.confirm = ''; return { ok: true };
        case 'ec-view': ui.view = ['main', 'settings', 'add'].includes(payload.view) ? payload.view : 'main'; ui.editing = ''; ui.confirm = ''; return { ok: true };
        case 'ec-edit': ui.editing = String(payload.target || ''); ui.confirm = ''; return { ok: true };
        case 'ec-cancel': ui.editing = ''; ui.confirm = ''; return { ok: true };
        case 'ec-confirm': ui.confirm = String(payload.target || ''); return { ok: true };
        case 'ec-save-profile': {
          const res = await mutateEdits(scopeId, (st, ed) => saveProfileOp(st, ed, key, payload, st.meta.lastTurnIdx));
          if (res?.ok !== false) ui.editing = '';
          return { ok: res?.ok !== false, toast: res?.ok === false ? '⚠️ 저장하지 못했습니다.' : (res.changed ? `✎ ${res.changed}개 항목을 저장했습니다.` : '바뀐 내용이 없습니다.') };
        }
        case 'ec-reset-field': {
          await mutateEdits(scopeId, (st, ed) => resetPinOp(ed, key, String(payload.field || '')));
          return { ok: true, toast: '↺ 자동값으로 되돌렸습니다.' };
        }
        case 'ec-hide': {
          const name = await nameIn(key);
          await mutateEdits(scopeId, (st, ed) => setHiddenOp(st, ed, key, true));
          ui.selected = '';
          return { ok: true, toast: `🙈 ${name} 숨김 · 설정에서 되살릴 수 있습니다.` };
        }
        case 'ec-unhide': {
          await mutateEdits(scopeId, (st, ed) => setHiddenOp(st, ed, key, false));
          return { ok: true, toast: '되살렸습니다.' };
        }
        case 'ec-delete': {
          const name = await nameIn(key);
          await mutateEdits(scopeId, (st, ed) => deleteManualOp(st, ed, key));
          ui.selected = '';
          ui.confirm = '';
          return { ok: true, toast: `🗑 ${name} 삭제됨` };
        }
        case 'ec-add-entity': {
          const name = compactText(payload.f_name || '', 40);
          if (!name) return { ok: false, refresh: false, toast: '⚠️ 이름을 입력하세요.' };
          const custom = {};
          for (let i = 0; payload[`f_fk_${i}`] !== undefined; i += 1) {
            const k = compactText(payload[`f_fk_${i}`] || '', 40);
            const v = compactText(payload[`f_fv_${i}`] || '', 160);
            if (k && v) custom[k] = v;
          }
          const spec = { name, goals: linesOf(payload.f_goals), locks: linesOf(payload.f_locks), custom };
          [...STATE_TEXT_FIELDS, ...PIN_TEXT_FIELDS].forEach((f) => { if (payload[`f_${f}`] !== undefined) spec[f] = payload[`f_${f}`]; });
          const res = await mutateEdits(scopeId, (st, ed) => {
            const added = addEntityOp(st, ed, spec, st.meta.lastTurnIdx);
            if (!added.ok) return added;
            const score = Number(payload.f_rel_persona || 0);
            if (score) setRelationOp(st, ed, PERSONA_KEY, added.key, 'score', score, ignored, st.meta.lastTurnIdx);
            if (RELSIM_STAGES.includes(payload.f_stage)) setRelationOp(st, ed, PERSONA_KEY, added.key, 'stage', payload.f_stage, ignored, st.meta.lastTurnIdx);
            return added;
          });
          if (!res.ok) {
            if (res.reason === 'exists') { ui.selected = res.key; ui.view = 'main'; return { ok: false, toast: `⚠️ ${name}은(는) 이미 목록에 있습니다.` }; }
            return { ok: false, refresh: false, toast: '⚠️ 이름을 확인하세요.' };
          }
          const cardPatch = {};
          const cur = await loadCards(scopeId);
          if (textOf(payload.f_body_notes)) cardPatch.bodyCards = [...cur.bodyCards, { name, baselineNotes: textOf(payload.f_body_notes) }];
          if (textOf(payload.f_boundaries)) cardPatch.intimacyCards = [...cur.intimacyCards, { name, boundaries: textOf(payload.f_boundaries) }];
          if (Object.keys(cardPatch).length) await saveCards(scopeId, cardPatch);
          ui.selected = res.key;
          ui.view = 'main';
          ui.section = 'profile';
          return { ok: true, toast: res.restored ? `${name}을(를) 되살렸습니다.` : `＋ ${name} 추가됨` };
        }
        case 'ec-rel-set': {
          const metric = ['score', 'trust', 'tension'].includes(payload.metric) ? payload.metric : 'score';
          const value = Number(payload.value);
          if (!Number.isFinite(value)) return { ok: false, refresh: false };
          await mutateEdits(scopeId, (st, ed) => setRelationOp(st, ed, String(payload.from || ''), String(payload.to || ''), metric, value, ignored, st.meta.lastTurnIdx));
          const [a, b] = await Promise.all([nameIn(String(payload.from || '')), nameIn(String(payload.to || ''))]);
          const label = metric === 'score' ? `${scaleLabel('relation', value)} (${signedNum(value)})` : `${metric === 'trust' ? '신뢰' : '긴장'} ${scaleLabel(metric, value)} (${value})`;
          return { ok: true, toast: `${a} → ${b}: ${label}` };
        }
        case 'ec-rel-stage': {
          await mutateEdits(scopeId, (st, ed) => setRelationOp(st, ed, PERSONA_KEY, key, 'stage', String(payload.stage || ''), ignored, st.meta.lastTurnIdx));
          return { ok: true, toast: `관계 단계: ${RELSIM_STAGE_KO[payload.stage] || payload.stage}` };
        }
        case 'ec-rel-add': {
          const target = String(payload.f_rel_target || '');
          if (!target || target === key) return { ok: false, refresh: false, toast: '⚠️ 대상을 고르세요.' };
          await mutateEdits(scopeId, (st, ed) => {
            if (target === PERSONA_KEY) {
              if (!relsimPairOf(st, key)) timelineOp(st, ed, { kind: 'relsim', key, name: effectiveState(st, ed).entities[key]?.name || key, patch: {} }, st.meta.lastTurnIdx);
              return;
            }
            const k = `${key}->${target}`;
            ed.relations[k] = { ...(ed.relations[k] || {}), added: true, at: now() };
          });
          return { ok: true, toast: `＋ 관계 추가: ${await nameIn(target)}` };
        }
        case 'ec-rel-reset': {
          const from = String(payload.from || '');
          const to = String(payload.to || '');
          await mutateEdits(scopeId, (st, ed) => { delete ed.relations[`${from}->${to}`]; delete ed.relations[`${to}->${from}`]; });
          return { ok: true, toast: '↺ 관계를 자동값으로 되돌렸습니다.' };
        }
        case 'ec-gauge-set': {
          const kind = String(payload.kind || '');
          const field = String(payload.field || '');
          const allowed = { sleep: ['depth'], body: ['periodDay'], intimacy: ['excitement', 'lubrication', 'climax', 'ejaculation', 'position', 'barrier'] };
          if (!allowed[kind]?.includes(field)) return { ok: false, refresh: false };
          const value = ['position', 'barrier'].includes(field) ? String(payload.value || '') : Number(payload.value);
          if (typeof value === 'number' && !Number.isFinite(value)) return { ok: false, refresh: false };
          await mutateEdits(scopeId, (st, ed) => timelineOp(st, ed, { kind, key, name: effectiveState(st, ed).entities[key]?.name || key, patch: { [field]: value } }, st.meta.lastTurnIdx));
          return { ok: true };
        }
        case 'ec-gauge-create': {
          const kind = payload.kind === 'relsim' ? 'relsim' : 'intimacy';
          await mutateEdits(scopeId, (st, ed) => timelineOp(st, ed, { kind, key, name: effectiveState(st, ed).entities[key]?.name || key, patch: {} }, st.meta.lastTurnIdx));
          return { ok: true, toast: '게이지를 만들었습니다.' };
        }
        case 'ec-body-save': {
          const illnesses = Object.keys(BODY_STATE_ILLNESS).filter(k => payload[`f_ill_${k}`] === true || payload[`f_ill_${k}`] === 'true');
          const patch = { illnesses, injuries: linesOf(payload.f_injuries), symptoms: listOf(payload.f_symptoms), contraception: textOf(payload.f_contra || '') };
          await mutateEdits(scopeId, (st, ed) => timelineOp(st, ed, { kind: 'body', key, name: effectiveState(st, ed).entities[key]?.name || key, patch }, st.meta.lastTurnIdx));
          ui.editing = '';
          return { ok: true, toast: '🩺 몸 상태를 저장했습니다.' };
        }
        case 'ec-world-status': {
          const status = String(payload.status || '');
          if (!WORLD_DYNAMICS_STATUS_LABELS[status]) return { ok: false, refresh: false };
          await mutateEdits(scopeId, (st, ed) => timelineOp(st, ed, { kind: 'world', key: String(payload.id || ''), patch: { status } }, st.meta.lastTurnIdx));
          return { ok: true, toast: `세계 동태: ${WORLD_DYNAMICS_STATUS_LABELS[status]}` };
        }
        case 'ec-card-new': {
          const cat = CARD_TYPES[payload.cat] ? payload.cat : 'bodyCards';
          const name = await nameIn(key);
          const cur = await loadCards(scopeId);
          const list = ensureArray(cur[cat]).slice();
          if (list.length >= 24) return { ok: false, refresh: false, toast: '⚠️ 카드가 너무 많습니다 (최대 24장).' };
          list.push(cat === 'bondCards' ? { from: '@persona', to: name, stage: 'aware', tone: '', notes: '' } : { name });
          await saveCards(scopeId, { [cat]: list });
          ui.editing = `card:${cat}:${list.length - 1}`;
          return { ok: true };
        }
        case 'ec-card-save': {
          const cat = CARD_TYPES[payload.cat] ? payload.cat : '';
          const idx = Number(payload.idx);
          const cur = await loadCards(scopeId);
          const list = ensureArray(cur[cat]).slice();
          if (!cat || !list[idx]) return { ok: false, toast: '⚠️ 카드를 찾지 못했습니다.' };
          const next = { ...list[idx] };
          CARD_TYPES[cat].fields.forEach(([field, , type]) => {
            if (payload[`f_card_${field}`] === undefined) return;
            const v = textOf(payload[`f_card_${field}`]);
            if (type === 'number') { if (v === '') delete next[field]; else if (Number.isFinite(Number(v))) next[field] = Number(v); } else next[field] = v;
          });
          list[idx] = next;
          await saveCards(scopeId, { [cat]: list });
          ui.editing = '';
          return { ok: true, toast: `🗂 ${CARD_TYPES[cat].label} 저장` };
        }
        case 'ec-card-delete': {
          const cat = CARD_TYPES[payload.cat] ? payload.cat : '';
          const idx = Number(payload.idx);
          const cur = await loadCards(scopeId);
          const list = ensureArray(cur[cat]).slice();
          if (!cat || !list[idx]) return { ok: false, toast: '⚠️ 카드를 찾지 못했습니다.' };
          list.splice(idx, 1);
          await saveCards(scopeId, { [cat]: list });
          ui.confirm = '';
          ui.editing = '';
          return { ok: true, toast: `🗑 ${CARD_TYPES[cat].label} 삭제` };
        }
        case 'ec-setting': {
          const res = settingFromPayload(payload);
          if (!res.ok) return { ok: false, toast: `⚠️ ${res.field?.label || '설정'} 값을 확인하세요.` };
          await sdk.settings.set(res.field.key, res.value);
          return { ok: true, toast: `⚙ ${res.field.label}: 저장됨` };
        }
        case 'analyze': {
          try {
            const res = await runAnalysis(scopeId, { force: true });
            return { ok: res?.ok !== false, toast: res?.skipped ? `분석 건너뜀: ${res.skipped}` : `🧠 인물 ${Number(res?.applied || 0)}명 분석` };
          } catch (err) {
            await mutate(scopeId, (st) => { st.meta.lastError = String(err?.message || err); }).catch(() => undefined);
            return { ok: false, toast: `분석 실패: ${String(err?.message || err)}` };
          }
        }
        case 'rebuild': {
          const res = await rebuild(scopeId);
          return { ok: true, toast: `🔄 재구축 완료 (${Number(res?.turns || 0)}턴 · 인물 ${Number(res?.entities || 0)})` };
        }
        case 'toggle-reader': {
          const next = !(settings().readerEnabled !== false);
          await sdk.settings.set('readerEnabled', next);
          return { ok: true, toast: `🔎 6대 도메인 판독 ${next ? '켜짐' : '꺼짐'}` };
        }
        case 'clear-scope': {
          await clearScope(scopeId);
          ui.selected = '';
          ui.confirm = '';
          return { ok: true, toast: '🗑 이 채팅의 Entity Core 기록을 지웠습니다.' };
        }
        case 'self-check': {
          ui.lastCheck = await selfCheck();
          return { ok: ui.lastCheck.ok, toast: ui.lastCheck.ok ? '✅ Entity Core 정상' : '⚠️ 진단 이상 감지' };
        }
        default:
          return { ok: false, refresh: false, toast: `알 수 없는 동작: ${action}` };
      }
    };

    sdk.ui.registerSlot({
      slot: 'quick-control',
      id: 'entity-core-status',
      title: 'Entity Core (인물 · 6대 도메인 판독)',
      render: async (ctx = {}) => {
        const { raw, st } = await viewOf(await resolveAppScope(ctx));
        return `<div class="entity-core-slot">인물 <b>${Object.keys(st.entities).length}</b> · 관계 <b>${Object.keys(raw.relations).length}</b> · 판독 <b>${readingCount(raw)}</b>건</div>`;
      }
    });

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Entity Core',
      subtitle: '인물 · 관계 · 6대 도메인 판독 · 게이지 · 카드',
      icon: '👥',
      accent: '#38bdf8',
      order: 20,
      getBadge: async (ctx = {}) => {
        const { raw, st } = await viewOf(await resolveAppScope(ctx));
        return `인물 ${Object.keys(st.entities).length} · 관계 ${Object.keys(raw.relations).length} · 판독 ${readingCount(raw)}건`;
      },
      render: renderApp,
      onAction: onAppAction
    });

    const cleanup = () => {
      stopped = true;
      aiQueue.cancel();
      cache.clear();
      editsCache.clear();
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_EntityCoreAPI === api) {
        try { delete globalThis.LIBRA_EntityCoreAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async contributePrompt(turnContext = {}) {
        const cfg = settings();
        if (cfg.enabled === false) return [];
        const scopeId = scopeOf(turnContext);
        const [{ st, edits }, cards] = await Promise.all([viewOf(scopeId), loadCards(scopeId)]);
        const out = [];
        if (cfg.promptInjection !== false) {
          const blocks = buildPromptBlocks(st, cfg, turnContext?.userText || '', edits);
          if (blocks.archive) out.push({ id: `${PLUGIN_ID}:archive`, tier: 'archive', label: 'entityCoreArchive', priority: 'required', relevance: 0.9, weightBoost: 0.1, text: blocks.archive });
          if (blocks.live) out.push({ id: `${PLUGIN_ID}:live`, tier: 'live', label: 'entityCoreLive', priority: 'required', relevance: 0.86, weightBoost: 0.08, text: blocks.live });
        }
        if (cfg.readerEnabled !== false) {
          const cardsText = buildCardsArchivePromptText(cards);
          if (cardsText) out.push({ id: `${PLUGIN_ID}:cards`, tier: 'archive', label: 'entityCoreCards', priority: 'optional', relevance: 0.62, text: cardsText });
          const readingsText = buildReadingsLivePromptText(st.reader?.readings, st.reader?.lastTurnIdx || 0);
          if (readingsText) out.push({ id: `${PLUGIN_ID}:readings`, tier: 'live', label: 'entityCoreReadings', priority: 'optional', relevance: 0.78, text: readingsText });
        }
        return out;
      },
      onTurnAnalyzed: (payload = {}) => handleTurn(payload),
      onEpisodeConsolidated({ scope } = {}) {
        if (settings().aiAnalysis === true) aiQueue.schedule(scopeOf({ scope }));
      },
      onColdStart: (payload = {}) => rebuild(scopeOf(payload)),
      onReanalyze: (payload = {}) => rebuild(scopeOf(payload)),
      onTurnReverted: (payload = {}) => rebuild(scopeOf(payload)),
      onChatBranched: ({ scopeId } = {}) => { if (scopeId) { cache.delete(String(scopeId)); editsCache.delete(String(scopeId)); } },
      onChatCopied: ({ scopeId } = {}) => { if (scopeId) { cache.delete(String(scopeId)); editsCache.delete(String(scopeId)); } },
      selfCheck,
      cleanup
    };
  };

  // Independent RisuAI v3 plugin: connect to LIBRA World Manager over LibraLink IPC.
  LibraLink.define(manifest, factory, { pluginName: 'libra_entity_core' });
})();
