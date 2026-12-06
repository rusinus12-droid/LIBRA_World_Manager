//@name libra_theme_studio
//@display-name LIBRA Theme Studio
//@author rusinus12-droid
//@api 3.0
//@version 1.0.2
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_theme_studio.js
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

  const PLUGIN_ID = 'libra.theme.studio';
  const PLUGIN_VERSION = '1.0.2';
  const STORAGE_KEY = 'libra_theme_studio_v1';
  const LEGACY_STORAGE_KEYS = Object.freeze(['risustand_v1', 'risu_ultra_custom_shell_v2']);
  const STYLE_ATTR = 'x-libra-theme-style';
  const SHELL_BAR_ATTR = 'x-libra-theme-topbar';
  const TOPBAR_ROOT_ID = 'libra-theme-topbar-root';
  const STYLE_ID_PREFIX = 'libra-theme-style-';

  const FONT_STACKS = Object.freeze({
    inherit: {
      label: '테마 기본값 (RisuAI 원본)',
      css: 'inherit',
    },
    'epub-serif': {
      label: '전자책 명조 (리디바탕 / 본명조 계열)',
      css: '"RIDIBatang", "KoPub Batang", "AppleMyungjo", "Batang", "바탕", "NanumMyungjo", "Noto Serif KR", Georgia, serif',
    },
    'epub-sans': {
      label: '깔끔한 산세리프 (프리텐다드 / 맑은 고딕)',
      css: '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "맑은 고딕", "Noto Sans KR", system-ui, sans-serif',
    },
    'epub-clean': {
      label: '모던 시스템 UI (공홈 스타일)',
      css: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Malgun Gothic", "맑은 고딕", Roboto, sans-serif',
    },
  });

  const DEFAULT_CONFIG = Object.freeze({
    antiFlicker: {
      enabled: true,
      lockMs: 850,
      preserveScrollAnchor: false,
      smoothFade: true,
    },
    stealth: {
      mode: 'soft', // 'off' | 'soft'
      hideSidebarAvatars: true,
    },
    layout: {
      showFloatingTopBar: true,
      autoMinimizeSec: 5,
      topBarPos: null, // { x, y } | null
      floatingCapsuleInput: true,
      zenMode: false,
      sidebarRight: false,
      hoverActionsOnly: true,
      compactHeaders: true,
      customScrollbar: true,
    },
    theme: {
      preset: 'ai-gemini',
      bubbleStyle: 'chatbot', // 'default' | 'card' | 'glass' | 'flat' | 'epub' | 'chatbot'
      fontFamily: 'epub-clean',
      justifyText: false,
      bubbleRadius: 24,
      chatMaxWidth: 780,
      fontSize: 15,
      lineHeight: 1.75,
      accentColor: '#8ab4f8',
      quoteColor: '#a8c7fa',
      surfaceAlpha: 0,
      customCSS: '',
    },
  });

  const PRESETS = Object.freeze({
    original: {
      label: '기본값 (원본)',
      brandTitle: 'RisuAI',
      brandModel: '',
      shortIcon: '✦',
      desc: '커스텀 레이아웃·테마를 끄고 RisuAI 원본으로 복원합니다.',
      useNativeDefault: true,
      scheme: null,
      textTheme: null,
      defaults: {
        bubbleStyle: 'default',
        fontFamily: 'inherit',
        justifyText: false,
        bubbleRadius: 8,
        chatMaxWidth: 860,
        fontSize: 15,
        lineHeight: 1.6,
        accentColor: '#5c7cfa',
        quoteColor: '#8be9fd',
        surfaceAlpha: 0,
      },
      stealthDefaults: { mode: 'off', hideSidebarAvatars: false },
      layoutDefaults: { floatingCapsuleInput: false, hoverActionsOnly: false, compactHeaders: false },
      bgGradient: '',
      cardBgRgb: '',
      borderColor: '',
    },
    'ai-gemini': {
      label: '✦ Gemini 공홈 (외출용)',
      brandTitle: 'Gemini',
      brandModel: '2.5 Pro',
      shortIcon: '✦',
      desc: '구글 Gemini 공식 다크 UI · 캡슐 입력창 · 에셋 자동 숨김',
      isChatbot: true,
      badgeBg: 'linear-gradient(135deg, #4285f4 0%, #9b72cb 60%, #d96570 100%)',
      inputBg: '#1e1f20',
      inputBorder: '#3c4043',
      topBarBg: 'rgba(19, 19, 20, 0.90)',
      topBarText: '#e3e3e3',
      userBubbleBg: '#282a2c',
      scheme: {
        bgcolor: '#131314',
        darkbg: '#1e1f20',
        borderc: '#2e2f31',
        selected: '#282a2c',
        draculared: '#f28b82',
        textcolor: '#e3e3e3',
        textcolor2: '#9aa0a6',
        darkBorderc: '#2d2e30',
        darkbutton: '#1e1f20',
        type: 'dark',
      },
      textTheme: {
        FontColorStandard: '#e3e3e3',
        FontColorBold: '#ffffff',
        FontColorItalic: '#c4c7c5',
        FontColorItalicBold: '#e3e3e3',
        FontColorQuote1: '#a8c7fa',
        FontColorQuote2: '#c2e7ff',
      },
      defaults: {
        bubbleStyle: 'chatbot',
        fontFamily: 'epub-clean',
        justifyText: false,
        bubbleRadius: 24,
        chatMaxWidth: 780,
        fontSize: 15,
        lineHeight: 1.75,
        accentColor: '#8ab4f8',
        quoteColor: '#a8c7fa',
        surfaceAlpha: 0,
      },
      stealthDefaults: { mode: 'soft', hideSidebarAvatars: true },
      layoutDefaults: { floatingCapsuleInput: true, hoverActionsOnly: true, compactHeaders: true },
      bgGradient: '#131314',
      cardBgRgb: '30, 31, 32',
      borderColor: 'rgba(255, 255, 255, 0.08)',
      dividerColor: 'rgba(255, 255, 255, 0.06)',
    },
    'ai-claude': {
      label: '✴ Claude 공홈 (외출용)',
      brandTitle: 'Claude',
      brandModel: 'Sonnet',
      shortIcon: '✴',
      desc: 'Anthropic Claude 웜 페이퍼 UI · 캡슐 입력창 · 에셋 자동 숨김',
      isChatbot: true,
      badgeBg: '#d97757',
      inputBg: '#ffffff',
      inputBorder: '#dcd8cc',
      topBarBg: 'rgba(250, 249, 245, 0.94)',
      topBarText: '#1a1918',
      userBubbleBg: '#f0eee6',
      scheme: {
        bgcolor: '#faf9f5',
        darkbg: '#f0eee6',
        borderc: '#e2dfd5',
        selected: '#e8e5db',
        draculared: '#c84b31',
        textcolor: '#1a1918',
        textcolor2: '#6b6860',
        darkBorderc: '#dcd8cc',
        darkbutton: '#ece9df',
        type: 'light',
      },
      textTheme: {
        FontColorStandard: '#1a1918',
        FontColorBold: '#0f0e0d',
        FontColorItalic: '#57544d',
        FontColorItalicBold: '#2b2926',
        FontColorQuote1: '#9e4a2f',
        FontColorQuote2: '#3f5f58',
      },
      defaults: {
        bubbleStyle: 'chatbot',
        fontFamily: 'epub-serif',
        justifyText: false,
        bubbleRadius: 18,
        chatMaxWidth: 740,
        fontSize: 16,
        lineHeight: 1.82,
        accentColor: '#d97757',
        quoteColor: '#9e4a2f',
        surfaceAlpha: 0,
      },
      stealthDefaults: { mode: 'soft', hideSidebarAvatars: true },
      layoutDefaults: { floatingCapsuleInput: true, hoverActionsOnly: true, compactHeaders: true },
      bgGradient: '#faf9f5',
      cardBgRgb: '240, 238, 230',
      borderColor: 'rgba(26, 25, 24, 0.10)',
      dividerColor: 'rgba(26, 25, 24, 0.07)',
    },
    'ai-chatgpt': {
      label: '● ChatGPT 공홈 (외출용)',
      brandTitle: 'ChatGPT',
      brandModel: '5',
      shortIcon: '●',
      desc: 'OpenAI ChatGPT 다크 UI · 캡슐 입력창 · 에셋 자동 숨김',
      isChatbot: true,
      badgeBg: '#10a37f',
      inputBg: '#2f2f2f',
      inputBorder: '#424242',
      topBarBg: 'rgba(33, 33, 33, 0.92)',
      topBarText: '#ececec',
      userBubbleBg: '#2f2f2f',
      scheme: {
        bgcolor: '#212121',
        darkbg: '#171717',
        borderc: '#343434',
        selected: '#2f2f2f',
        draculared: '#ef4444',
        textcolor: '#ececec',
        textcolor2: '#9b9b9b',
        darkBorderc: '#2f2f2f',
        darkbutton: '#2a2a2a',
        type: 'dark',
      },
      textTheme: {
        FontColorStandard: '#ececec',
        FontColorBold: '#ffffff',
        FontColorItalic: '#bdbdbd',
        FontColorItalicBold: '#e0e0e0',
        FontColorQuote1: '#ececec',
        FontColorQuote2: '#d4d4d4',
      },
      defaults: {
        bubbleStyle: 'chatbot',
        fontFamily: 'epub-clean',
        justifyText: false,
        bubbleRadius: 24,
        chatMaxWidth: 768,
        fontSize: 15,
        lineHeight: 1.75,
        accentColor: '#10a37f',
        quoteColor: '#ececec',
        surfaceAlpha: 0,
      },
      stealthDefaults: { mode: 'soft', hideSidebarAvatars: true },
      layoutDefaults: { floatingCapsuleInput: true, hoverActionsOnly: true, compactHeaders: true },
      bgGradient: '#212121',
      cardBgRgb: '47, 47, 47',
      borderColor: 'rgba(255, 255, 255, 0.08)',
      dividerColor: 'rgba(255, 255, 255, 0.06)',
    },
    'epub-sepia': {
      label: '📖 EPUB 세피아',
      brandTitle: 'EPUB',
      brandModel: '세피아',
      shortIcon: '📖',
      desc: '눈이 편안한 종이책 세피아 톤과 전자책 명조 스타일',
      isEpub: true,
      badgeBg: '#9c5a34',
      inputBg: '#f6efe0',
      inputBorder: '#cfc1a3',
      topBarBg: 'rgba(232, 222, 198, 0.94)',
      topBarText: '#2c241b',
      userBubbleBg: '#efe5ce',
      pageBg: '#f7f0e1',
      scheme: {
        bgcolor: '#e8dec6',
        darkbg: '#dfd3b8',
        borderc: '#cfc1a3',
        selected: '#d9ccb0',
        draculared: '#b8432e',
        textcolor: '#2c241b',
        textcolor2: '#6d5e4c',
        darkBorderc: '#c7b897',
        darkbutton: '#dfd4bb',
        type: 'light',
      },
      textTheme: {
        FontColorStandard: '#2c241b',
        FontColorBold: '#17120c',
        FontColorItalic: '#665746',
        FontColorItalicBold: '#493c2e',
        FontColorQuote1: '#7c3626',
        FontColorQuote2: '#2b5954',
      },
      defaults: {
        bubbleStyle: 'epub',
        fontFamily: 'epub-serif',
        justifyText: true,
        bubbleRadius: 0,
        chatMaxWidth: 700,
        fontSize: 16,
        lineHeight: 1.95,
        accentColor: '#9c5a34',
        quoteColor: '#7c3626',
        surfaceAlpha: 1,
      },
      stealthDefaults: { mode: 'off', hideSidebarAvatars: false },
      layoutDefaults: { floatingCapsuleInput: true, hoverActionsOnly: true, compactHeaders: true },
      bgGradient: '#e8dec6',
      cardBgRgb: '246, 239, 224',
      borderColor: 'rgba(130, 108, 76, 0.22)',
      dividerColor: 'rgba(130, 108, 76, 0.14)',
    },
    'epub-night': {
      label: '🌙 EPUB 다크',
      brandTitle: 'EPUB',
      brandModel: '다크',
      shortIcon: '🌙',
      desc: '야간 장시간 독서를 위한 저자극 다크 전자책 스타일',
      isEpub: true,
      badgeBg: '#c49b66',
      inputBg: '#1d1d22',
      inputBorder: '#32323a',
      topBarBg: 'rgba(18, 18, 21, 0.92)',
      topBarText: '#d6d2c9',
      userBubbleBg: '#232329',
      pageBg: '#1b1b20',
      scheme: {
        bgcolor: '#121215',
        darkbg: '#0d0d10',
        borderc: '#2a2a30',
        selected: '#202026',
        draculared: '#e06c75',
        textcolor: '#d6d2c9',
        textcolor2: '#8d8980',
        darkBorderc: '#232329',
        darkbutton: '#18181c',
        type: 'dark',
      },
      textTheme: {
        FontColorStandard: '#d6d2c9',
        FontColorBold: '#f0ece3',
        FontColorItalic: '#a8a399',
        FontColorItalicBold: '#c7c2b8',
        FontColorQuote1: '#e3bf88',
        FontColorQuote2: '#9ac4c2',
      },
      defaults: {
        bubbleStyle: 'epub',
        fontFamily: 'epub-serif',
        justifyText: true,
        bubbleRadius: 0,
        chatMaxWidth: 700,
        fontSize: 16,
        lineHeight: 1.95,
        accentColor: '#c49b66',
        quoteColor: '#e3bf88',
        surfaceAlpha: 1,
      },
      stealthDefaults: { mode: 'off', hideSidebarAvatars: false },
      layoutDefaults: { floatingCapsuleInput: true, hoverActionsOnly: true, compactHeaders: true },
      bgGradient: '#121215',
      cardBgRgb: '26, 26, 30',
      borderColor: 'rgba(255, 255, 255, 0.08)',
      dividerColor: 'rgba(255, 255, 255, 0.06)',
    },
    'midnight-glass': {
      label: '미드나잇 글래스',
      brandTitle: 'Midnight',
      brandModel: 'Studio',
      shortIcon: '✨',
      desc: '깊은 밤하늘 톤과 은은한 광택의 다크 채팅 카드',
      badgeBg: '#7c8cff',
      inputBg: '#161e31',
      inputBorder: '#2a3759',
      topBarBg: 'rgba(15, 20, 34, 0.90)',
      topBarText: '#e6ecf8',
      userBubbleBg: '#1c2640',
      scheme: {
        bgcolor: '#0f1422',
        darkbg: '#0a0e19',
        borderc: '#26314d',
        selected: '#1e2a45',
        draculared: '#ff6b81',
        textcolor: '#e6ecf8',
        textcolor2: '#94a3c4',
        darkBorderc: '#1d263d',
        darkbutton: '#161e31',
        type: 'dark',
      },
      textTheme: {
        FontColorStandard: '#e6ecf8',
        FontColorBold: '#ffffff',
        FontColorItalic: '#a8b7d9',
        FontColorItalicBold: '#c7d4f4',
        FontColorQuote1: '#ffd480',
        FontColorQuote2: '#9be7ff',
      },
      defaults: {
        bubbleStyle: 'glass',
        fontFamily: 'epub-sans',
        justifyText: false,
        bubbleRadius: 16,
        chatMaxWidth: 820,
        fontSize: 15,
        lineHeight: 1.75,
        accentColor: '#7c8cff',
        quoteColor: '#ffd480',
        surfaceAlpha: 0.78,
      },
      stealthDefaults: { mode: 'off', hideSidebarAvatars: false },
      layoutDefaults: { floatingCapsuleInput: true, hoverActionsOnly: true, compactHeaders: false },
      bgGradient: 'radial-gradient(circle at 20% 10%, rgba(124, 140, 255, 0.14), transparent 45%), radial-gradient(circle at 85% 85%, rgba(56, 189, 248, 0.10), transparent 45%), #0f1422',
      cardBgRgb: '20, 27, 46',
      borderColor: 'rgba(124, 140, 255, 0.24)',
    },
    'sakura-dream': {
      label: '사쿠라 파스텔',
      brandTitle: 'Sakura',
      brandModel: 'Pastel',
      shortIcon: '🌸',
      desc: '부드러운 로즈 플럼 다크 톤과 은은한 핑크 포인트',
      badgeBg: '#f48fb1',
      inputBg: '#261a28',
      inputBorder: '#47304a',
      topBarBg: 'rgba(27, 20, 28, 0.90)',
      topBarText: '#f6eaf4',
      userBubbleBg: '#322035',
      scheme: {
        bgcolor: '#1b141c',
        darkbg: '#140e15',
        borderc: '#3d2a3f',
        selected: '#322035',
        draculared: '#ff7597',
        textcolor: '#f6eaf4',
        textcolor2: '#bfa4bc',
        darkBorderc: '#312133',
        darkbutton: '#261a28',
        type: 'dark',
      },
      textTheme: {
        FontColorStandard: '#f6eaf4',
        FontColorBold: '#ffffff',
        FontColorItalic: '#d1b3ce',
        FontColorItalicBold: '#e6cce3',
        FontColorQuote1: '#ffb3c9',
        FontColorQuote2: '#ffd6a5',
      },
      defaults: {
        bubbleStyle: 'glass',
        fontFamily: 'epub-sans',
        justifyText: false,
        bubbleRadius: 20,
        chatMaxWidth: 800,
        fontSize: 15,
        lineHeight: 1.78,
        accentColor: '#f48fb1',
        quoteColor: '#ffb3c9',
        surfaceAlpha: 0.8,
      },
      stealthDefaults: { mode: 'off', hideSidebarAvatars: false },
      layoutDefaults: { floatingCapsuleInput: true, hoverActionsOnly: true, compactHeaders: false },
      bgGradient: 'radial-gradient(circle at 15% 15%, rgba(244, 143, 177, 0.14), transparent 45%), radial-gradient(circle at 80% 80%, rgba(186, 104, 200, 0.12), transparent 50%), #1b141c',
      cardBgRgb: '39, 27, 41',
      borderColor: 'rgba(244, 143, 177, 0.25)',
    },
    'forest-moss': {
      label: '포레스트 모스',
      brandTitle: 'Forest',
      brandModel: 'Moss',
      shortIcon: '🌿',
      desc: '차분한 딥 에메랄드와 세이지 톤의 장시간 독서용 테마',
      badgeBg: '#68b892',
      inputBg: '#16231e',
      inputBorder: '#2a4037',
      topBarBg: 'rgba(17, 25, 22, 0.90)',
      topBarText: '#e4efe9',
      userBubbleBg: '#1c2e27',
      scheme: {
        bgcolor: '#111916',
        darkbg: '#0c1210',
        borderc: '#24372f',
        selected: '#1c2e27',
        draculared: '#e06c75',
        textcolor: '#e4efe9',
        textcolor2: '#95afa2',
        darkBorderc: '#1d2d26',
        darkbutton: '#16231e',
        type: 'dark',
      },
      textTheme: {
        FontColorStandard: '#e4efe9',
        FontColorBold: '#f7fcf9',
        FontColorItalic: '#9cb7a9',
        FontColorItalicBold: '#bdd6c9',
        FontColorQuote1: '#f0c674',
        FontColorQuote2: '#8abeb7',
      },
      defaults: {
        bubbleStyle: 'card',
        fontFamily: 'epub-sans',
        justifyText: false,
        bubbleRadius: 14,
        chatMaxWidth: 800,
        fontSize: 15,
        lineHeight: 1.8,
        accentColor: '#68b892',
        quoteColor: '#f0c674',
        surfaceAlpha: 0.82,
      },
      stealthDefaults: { mode: 'off', hideSidebarAvatars: false },
      layoutDefaults: { floatingCapsuleInput: true, hoverActionsOnly: true, compactHeaders: false },
      bgGradient: 'radial-gradient(circle at 25% 10%, rgba(104, 184, 146, 0.12), transparent 45%), #111916',
      cardBgRgb: '22, 34, 29',
      borderColor: 'rgba(104, 184, 146, 0.22)',
    },
    'minimal-amoled': {
      label: '미니멀 리얼블랙',
      brandTitle: 'Minimal',
      brandModel: 'AMOLED',
      shortIcon: '◼',
      desc: '순수 블랙 배경과 미니멀한 타이포그래피 중심 테마',
      badgeBg: '#a1a1aa',
      inputBg: '#0e0e11',
      inputBorder: '#27272c',
      topBarBg: 'rgba(0, 0, 0, 0.92)',
      topBarText: '#ececef',
      userBubbleBg: '#141417',
      scheme: {
        bgcolor: '#000000',
        darkbg: '#000000',
        borderc: '#242428',
        selected: '#141417',
        draculared: '#ff5555',
        textcolor: '#ececef',
        textcolor2: '#8a8a94',
        darkBorderc: '#1c1c20',
        darkbutton: '#0e0e11',
        type: 'dark',
      },
      textTheme: {
        FontColorStandard: '#ececef',
        FontColorBold: '#ffffff',
        FontColorItalic: '#9d9da8',
        FontColorItalicBold: '#c7c7d1',
        FontColorQuote1: '#f5d08a',
        FontColorQuote2: '#9ecbff',
      },
      defaults: {
        bubbleStyle: 'flat',
        fontFamily: 'epub-sans',
        justifyText: false,
        bubbleRadius: 10,
        chatMaxWidth: 780,
        fontSize: 15,
        lineHeight: 1.8,
        accentColor: '#a1a1aa',
        quoteColor: '#f5d08a',
        surfaceAlpha: 0.9,
      },
      stealthDefaults: { mode: 'off', hideSidebarAvatars: false },
      layoutDefaults: { floatingCapsuleInput: true, hoverActionsOnly: true, compactHeaders: false },
      bgGradient: '#000000',
      cardBgRgb: '14, 14, 17',
      borderColor: 'rgba(255, 255, 255, 0.10)',
    },
  });

  const presetOptions = Object.entries(PRESETS).map(([value, p]) => ({ value, label: p.label }));

  const manifest = {
    id: PLUGIN_ID,
    name: 'Theme Studio',
    version: PLUGIN_VERSION,
    description: 'RisuStand 기반 테마·레이아웃·스텔스 스튜디오. 10종 프리셋(공홈 위장·EPUB·다크), 캡슐 입력창, 외출용 에셋 가리기, 플로팅 미니 바, 깜빡임 완화를 제공합니다.',
    capabilities: ['ui:slot'],
    settings: [
      { key: 'preset', type: 'select', defaultValue: 'ai-gemini', label: '테마 프리셋', options: presetOptions, section: '테마 스킨' },
      { key: 'stealthEnabled', type: 'boolean', defaultValue: true, label: '외출용 에셋 가리기 (스텔스)', section: '스텔스 · 편의' },
      { key: 'showFloatingTopBar', type: 'boolean', defaultValue: true, label: '상단 드래그·자동 최소화 미니 바', section: '스텔스 · 편의' },
      { key: 'zenMode', type: 'boolean', defaultValue: false, label: '젠(Zen) 집중 모드 (사이드바 숨김)', section: '레이아웃' },
      { key: 'antiFlickerEnabled', type: 'boolean', defaultValue: true, label: '다시 그릴 때 높이 고정 (깜빡임 완화)', section: '스텔스 · 편의' },
    ],
  };

  const TS_CSS = `
    .ts-wrap{display:flex;flex-direction:column;gap:14px}
    .ts-banner{padding:10px 13px;border-radius:11px;font-size:12.5px;line-height:1.5;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .ts-banner.ok{background:rgba(73,210,155,.10);border:1px solid rgba(73,210,155,.28);color:#bbf7d0}
    .ts-banner.warn{background:rgba(241,194,91,.10);border:1px solid rgba(241,194,91,.34);color:#fde68a}
    .ts-presets{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
    .ts-card{position:relative;text-align:left;background:#0c0f15;border:1px solid #2e3545;border-radius:13px;padding:8px 8px 11px;color:#e8eaf0;cursor:pointer;display:flex;flex-direction:column;font:inherit;transition:transform 140ms ease,border-color 140ms ease,box-shadow 140ms ease}
    .ts-card:hover{transform:translateY(-2px);border-color:#4b556b}
    .ts-card.is-active{border-color:var(--ext-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--ext-accent) 28%,transparent)}
    .ts-pv{position:relative;height:72px;border-radius:8px;overflow:hidden;margin-bottom:9px;border:1px solid rgba(255,255,255,.10);display:flex;flex-direction:column;gap:5px;padding:9px 10px}
    .ts-pv-user{align-self:flex-end;height:12px;width:46%;border-radius:6px}
    .ts-pv-row{display:flex;align-items:center;gap:6px}
    .ts-pv-av{width:10px;height:10px;border-radius:50%;flex-shrink:0}
    .ts-pv-line{height:5px;border-radius:3px;opacity:.62}
    .ts-pv-input{position:absolute;left:9px;right:9px;bottom:6px;height:10px;border-radius:999px;border:1px solid;display:flex;justify-content:flex-end;padding:1px 2px}
    .ts-pv-input i{width:6px;height:6px;border-radius:50%;display:block}
    .ts-check{position:absolute;top:13px;right:13px;width:18px;height:18px;border-radius:50%;background:var(--ext-accent);color:#151008;font-size:11px;font-weight:900;display:none;align-items:center;justify-content:center;z-index:1}
    .ts-card.is-active .ts-check{display:flex}
    .ts-pill{position:absolute;top:6px;left:7px;z-index:1;font-size:10px;font-weight:800;padding:2px 6px;border-radius:999px;background:rgba(74,222,128,.16);color:#86efac;border:1px solid rgba(74,222,128,.3)}
    .ts-pill.is-epub{background:rgba(245,158,11,.16);color:#fcd34d;border-color:rgba(245,158,11,.34)}
    .ts-title{font-size:13px;font-weight:700;padding:0 3px;margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ts-desc{font-size:11.5px;color:#9aa2b3;line-height:1.45;padding:0 3px}
    .ts-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
    .ts-field{display:flex;flex-direction:column;gap:6px;font-size:12.5px;color:#9aa2b3}
    .ts-field-lbl{display:flex;justify-content:space-between;gap:8px;font-weight:600}
    .ts-field-lbl strong{color:#e8eaf0;font-variant-numeric:tabular-nums}
    .ts-switch-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px dashed #232836;font-size:13px}
    .ts-switch-row:last-child{border-bottom:0}
    .ts-switch-row small{display:block;color:#9aa2b3;font-size:11.5px;margin-top:2px}
    .ts-area{width:100%;min-height:84px;padding:8px 10px;border-radius:9px;border:1px solid #2e3545;background:#0c0f15;color:#e8eaf0;font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;resize:vertical}
    .ts-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
    .ts-range{width:100%;accent-color:var(--ext-accent);cursor:pointer}
  `;

  const cloneObj = (v) => {
    try {
      if (typeof structuredClone === 'function') return structuredClone(v);
    } catch (_) {}
    return JSON.parse(JSON.stringify(v));
  };
  const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getHostApi = () => (typeof risuai !== 'undefined' && risuai) || (typeof Risuai !== 'undefined' && Risuai) || null;
  const unwrapArray = async (safeArr) => {
    if (!safeArr) return [];
    if (Array.isArray(safeArr)) return safeArr;
    try {
      if (typeof safeArr.length === 'function') {
        const len = await safeArr.length();
        const out = [];
        for (let i = 0; i < len; i += 1) {
          if (typeof safeArr.at === 'function') out.push(await safeArr.at(i));
          else if (typeof safeArr.get === 'function') out.push(await safeArr.get(i));
        }
        return out;
      }
      return Array.from(safeArr);
    } catch (_) {
      return [];
    }
  };
  const getContrastText = (hex) => {
    if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return '#ffffff';
    const clean = hex.replace('#', '');
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#ffffff';
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.62 ? '#111318' : '#ffffff';
  };

  const factory = (sdk) => {
    let stopped = false;
    let config = cloneObj(DEFAULT_CONFIG);
    let rootDoc = null;
    let domPermissionGranted = false;
    let pointerListenerId = null;
    let docMoveListenerId = null;
    let docUpListenerId = null;
    let mutationObserver = null;
    let lockReleaseTimer = null;
    let reapplyDebounceTimer = null;
    let autoMinimizeTimer = null;
    let lastSnapshotAt = 0;
    let isLockActive = false;
    let lastKnownHeights = [];
    let lastAnchorIndex = -1;
    let topBarMinimized = false;
    let dragState = null;
    let syncingSettings = false;
    const styleElCache = new Map();
    let mountedTopBarEl = null;

    const mergeConfig = (saved) => {
      if (!saved || typeof saved !== 'object') return cloneObj(DEFAULT_CONFIG);
      const merged = {
        antiFlicker: { ...DEFAULT_CONFIG.antiFlicker, ...(saved.antiFlicker || {}) },
        stealth: { ...DEFAULT_CONFIG.stealth, ...(saved.stealth || {}) },
        layout: { ...DEFAULT_CONFIG.layout, ...(saved.layout || {}) },
        theme: { ...DEFAULT_CONFIG.theme, ...(saved.theme || {}) },
      };
      if (saved.stealth && typeof saved.stealth.hideChatAssets === 'boolean' && !saved.stealth.mode) {
        merged.stealth.mode = saved.stealth.hideChatAssets ? 'soft' : 'off';
      }
      if (merged.stealth.mode === 'full') merged.stealth.mode = 'soft';
      if (merged.theme.preset === 'epub-sepia-scroll') merged.theme.preset = 'epub-sepia';
      if (merged.theme.preset === 'epub-night-scroll') merged.theme.preset = 'epub-night';
      if (!PRESETS[merged.theme.preset]) merged.theme.preset = 'ai-gemini';
      return merged;
    };

    const loadConfig = async () => {
      const api = getHostApi();
      try {
        let raw = null;
        if (api?.pluginStorage?.getItem) {
          raw = await api.pluginStorage.getItem(STORAGE_KEY);
          if (!raw) {
            for (const legacyKey of LEGACY_STORAGE_KEYS) {
              raw = await api.pluginStorage.getItem(legacyKey);
              if (raw) break;
            }
          }
        }
        if (raw) {
          const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
          config = mergeConfig(parsed);
        }
      } catch (err) {
        sdk.log(`설정 불러오기 실패: ${err?.message || err}`, 'warn');
      }
      return config;
    };

    const saveConfig = async () => {
      const api = getHostApi();
      try {
        if (api?.pluginStorage?.setItem) {
          await api.pluginStorage.setItem(STORAGE_KEY, JSON.stringify(config));
        }
      } catch (err) {
        sdk.log(`설정 저장 실패: ${err?.message || err}`, 'warn');
      }
    };

    const syncQuickSettingsToCore = async () => {
      if (syncingSettings) return;
      syncingSettings = true;
      try {
        await sdk.settings.setMany({
          preset: config.theme.preset,
          stealthEnabled: config.stealth.mode !== 'off',
          showFloatingTopBar: Boolean(config.layout.showFloatingTopBar),
          zenMode: Boolean(config.layout.zenMode),
          antiFlickerEnabled: Boolean(config.antiFlicker.enabled),
        });
      } catch (_) {
      } finally {
        syncingSettings = false;
      }
    };

    const ensureRootDocument = async () => {
      if (rootDoc) return rootDoc;
      const api = getHostApi();
      try {
        rootDoc = api?.getRootDocument ? await api.getRootDocument() : null;
        domPermissionGranted = Boolean(rootDoc);
      } catch (_) {
        domPermissionGranted = false;
        rootDoc = null;
      }
      return rootDoc;
    };

    // Dual-compatible DOM helpers (RisuAI SafeDocument async API + sync DOM mock)
    const setElText = async (el, txt) => {
      if (!el) return;
      const str = String(txt ?? '');
      if (typeof el.setTextContent === 'function') await el.setTextContent(str);
      else el.textContent = str;
    };
    const setElStyleAttr = async (el, css) => {
      if (!el) return;
      const str = String(css ?? '');
      if (typeof el.setStyleAttribute === 'function') await el.setStyleAttribute(str);
      else if (typeof el.setAttribute === 'function') await el.setAttribute('style', str);
    };
    const setElStyle = async (el, prop, val) => {
      if (!el) return;
      if (typeof el.setStyle === 'function') await el.setStyle(prop, val);
      else if (el.style) el.style[prop] = val;
    };
    const getElHeight = async (el) => {
      if (!el) return 0;
      if (typeof el.clientHeight === 'function') return Number(await el.clientHeight()) || 0;
      return Number(el.clientHeight || 0);
    };
    const getElRect = async (el) => {
      if (!el) return { left: 16, top: 10, bottom: 50 };
      if (typeof el.getBoundingClientRect === 'function') {
        const r = await el.getBoundingClientRect();
        return r || { left: 16, top: 10, bottom: 50 };
      }
      return { left: 16, top: 10, bottom: 50 };
    };

    const findStyleEl = async (doc, styleKey) => {
      const styleId = `${STYLE_ID_PREFIX}${styleKey}`;
      let found = null;
      try { found = await doc.querySelector?.(`style[${STYLE_ATTR}="${styleKey}"]`); } catch (_) {}
      if (!found) {
        try { found = await doc.getElementById?.(styleId); } catch (_) {}
      }
      if (!found) found = styleElCache.get(styleKey) || null;
      return found;
    };

    const upsertStyleTag = async (styleKey, cssText) => {
      const doc = await ensureRootDocument();
      if (!doc) return false;
      const hasCss = Boolean(cssText && String(cssText).trim());
      if (stopped && hasCss) return false;
      const styleId = `${STYLE_ID_PREFIX}${styleKey}`;
      let styleEl = await findStyleEl(doc, styleKey);
      if (!hasCss) {
        if (styleEl) {
          try { await styleEl.remove?.(); } catch (_) {}
        }
        styleElCache.delete(styleKey);
        return true;
      }
      if (!styleEl) {
        styleEl = await doc.createElement('style');
        if (!styleEl) return false;
        await styleEl.setAttribute?.(STYLE_ATTR, styleKey);
        await styleEl.setAttribute?.('id', styleId);
        const head = (await doc.querySelector?.('head')) || doc.head || (await doc.querySelector?.('body')) || doc.body || doc;
        if (head?.appendChild) await head.appendChild(styleEl);
        else if (doc.appendChild) await doc.appendChild(styleEl);
      }
      styleElCache.set(styleKey, styleEl);
      await setElText(styleEl, cssText);
      return true;
    };

    // ── 1. Draggable, Auto-Minimizing Floating Top Bar ──
    const clearAutoMinimize = () => {
      if (autoMinimizeTimer) {
        clearTimeout(autoMinimizeTimer);
        autoMinimizeTimer = null;
      }
    };

    const scheduleAutoMinimize = () => {
      clearAutoMinimize();
      if (stopped) return;
      const sec = Math.max(2, Math.min(30, Number(config.layout.autoMinimizeSec) || 5));
      autoMinimizeTimer = setTimeout(async () => {
        if (!stopped && !dragState && !topBarMinimized) {
          topBarMinimized = true;
          await syncTopBar();
        }
      }, sec * 1000);
    };

    const removeTopBar = async () => {
      if (!rootDoc) return;
      try {
        let existing = null;
        try { existing = await rootDoc.querySelector?.(`[${SHELL_BAR_ATTR}="root"]`); } catch (_) {}
        if (!existing) {
          try { existing = await rootDoc.getElementById?.(TOPBAR_ROOT_ID); } catch (_) {}
        }
        if (!existing) existing = mountedTopBarEl;
        if (existing) await existing.remove?.();
      } catch (_) {}
      mountedTopBarEl = null;
    };

    const setupDragDocumentListeners = async () => {
      if (!rootDoc || typeof rootDoc.addEventListener !== 'function') return;
      if (docMoveListenerId && typeof rootDoc.removeEventListener === 'function') {
        try { await rootDoc.removeEventListener('pointermove', docMoveListenerId); } catch (_) {}
        docMoveListenerId = null;
      }
      if (docUpListenerId && typeof rootDoc.removeEventListener === 'function') {
        try { await rootDoc.removeEventListener('pointerup', docUpListenerId); } catch (_) {}
        docUpListenerId = null;
      }

      docMoveListenerId = await rootDoc.addEventListener('pointermove', async (ev) => {
        const st = dragState;
        if (!st || !st.barEl) return;
        const dx = Number(ev?.clientX || 0) - st.startX;
        const dy = Number(ev?.clientY || 0) - st.startY;
        if (!st.moved && Math.hypot(dx, dy) > 5) {
          st.moved = true;
          clearAutoMinimize();
        }
        if (st.moved) {
          const newLeft = Math.max(8, Math.round(st.origLeft + dx));
          const newTop = Math.max(8, Math.round(st.origTop + dy));
          st.lastLeft = newLeft;
          st.lastTop = newTop;
          const now = Date.now();
          if (st.updating || (st.lastMoveAt && now - st.lastMoveAt < 16)) return;
          st.lastMoveAt = now;
          st.updating = true;
          try {
            if (!st.primed) {
              st.primed = true;
              await setElStyleAttr(st.barEl, `${st.baseStyle} left:0; top:0; transform:translate3d(${newLeft}px,${newTop}px,0);`);
            } else {
              await setElStyle(st.barEl, 'transform', `translate3d(${newLeft}px,${newTop}px,0)`);
            }
          } catch (_) {
          } finally {
            st.updating = false;
          }
        }
      });

      docUpListenerId = await rootDoc.addEventListener('pointerup', async () => {
        if (!dragState) return;
        const st = dragState;
        dragState = null;
        if (st.moved && typeof st.lastLeft === 'number') {
          config.layout.topBarPos = { x: st.lastLeft, y: st.lastTop };
          await saveConfig();
          if (!topBarMinimized) scheduleAutoMinimize();
        } else if (st.onTap) {
          await st.onTap();
        }
      });
    };

    const openStudio = async () => {
      try { await sdk.ui.openApp(PLUGIN_ID); } catch (_) {}
    };

    const syncTopBar = async () => {
      if (stopped) return;
      const doc = await ensureRootDocument();
      if (!doc) return;

      const preset = PRESETS[config.theme.preset] || PRESETS['ai-gemini'];
      if (!config.layout.showFloatingTopBar || preset.useNativeDefault) {
        clearAutoMinimize();
        await removeTopBar();
        return;
      }

      await removeTopBar();
      const bar = await doc.createElement('div');
      if (!bar) return;
      const body = (await doc.querySelector?.('body')) || doc.body || doc;

      const isLight = preset.scheme && preset.scheme.type === 'light';
      const pillBg = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)';
      const pillBorder = isLight ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.14)';
      const textCol = preset.topBarText || '#e3e3e3';
      const barBg = preset.topBarBg || 'rgba(19, 19, 20, 0.90)';

      const pos = config.layout.topBarPos;
      const posStyle = pos
        ? `left:0; top:0; transform:translate3d(${pos.x}px,${pos.y}px,0);`
        : 'left:50%; top:10px; transform:translateX(-50%);';

      if (topBarMinimized) {
        const minBaseStyle =
          `position:fixed; z-index:46; display:flex; align-items:center; gap:5px; ` +
          `padding:4px 9px; border-radius:999px; background:${barBg}; color:${textCol}; ` +
          `border:1px solid ${pillBorder}; box-shadow:0 3px 10px rgba(0,0,0,0.20); ` +
          `font-size:11.5px; font-weight:700; cursor:grab; user-select:none; opacity:0.74; ` +
          `will-change:transform; font-family:system-ui,-apple-system,"Malgun Gothic",sans-serif;`;
        const stealthDot = config.stealth.mode !== 'off' ? ' 🕶️' : '';

        await bar.setAttribute?.(SHELL_BAR_ATTR, 'root');
        await bar.setAttribute?.('id', TOPBAR_ROOT_ID);
        await setElStyleAttr(bar, `${minBaseStyle} ${posStyle}`);
        await setElText(bar, `${preset.shortIcon || '✦'}${stealthDot}`);
        await bar.addEventListener?.('pointerdown', async (ev) => {
          const rect = await getElRect(bar);
          dragState = {
            startX: Number(ev?.clientX || 0),
            startY: Number(ev?.clientY || 0),
            origLeft: rect.left,
            origTop: rect.top,
            moved: false,
            primed: false,
            baseStyle: minBaseStyle,
            barEl: bar,
            onTap: async () => {
              topBarMinimized = false;
              await syncTopBar();
              scheduleAutoMinimize();
            },
          };
        });

        mountedTopBarEl = bar;
        if (body?.appendChild) await body.appendChild(bar);
        return;
      }

      const expBaseStyle =
        `position:fixed; z-index:46; display:flex; align-items:center; gap:6px; ` +
        `padding:5px 10px; border-radius:999px; background:${barBg}; color:${textCol}; ` +
        `border:1px solid ${pillBorder}; box-shadow:0 4px 14px rgba(0,0,0,0.24); ` +
        `font-size:12px; font-weight:600; user-select:none; will-change:transform; ` +
        `font-family:system-ui,-apple-system,"Malgun Gothic",sans-serif; max-width:calc(100vw - 16px); overflow-x:auto; scrollbar-width:none;`;

      const makePill = async (label, active, onClick) => {
        const btn = await doc.createElement('button');
        const bg = active ? (config.theme.accentColor || '#6366f1') : pillBg;
        const fg = active ? getContrastText(config.theme.accentColor || '#6366f1') : textCol;
        await setElStyleAttr(
          btn,
          `border:1px solid ${pillBorder}; background:${bg}; color:${fg}; border-radius:999px; ` +
          `padding:4px 9px; font-size:11.5px; font-weight:600; cursor:pointer; white-space:nowrap;`
        );
        await setElText(btn, label);
        await btn.addEventListener?.('click', async () => {
          scheduleAutoMinimize();
          await onClick();
        });
        return btn;
      };

      const dh = await doc.createElement('span');
      await setElStyleAttr(dh, 'display:flex; align-items:center; gap:5px; padding:2px 6px; cursor:grab; white-space:nowrap; opacity:0.9;');
      await setElText(dh, `⠿ ${preset.brandTitle || 'AI'} ${preset.brandModel || ''}`.trim());
      await dh.addEventListener?.('pointerdown', async (ev) => {
        const rect = await getElRect(bar);
        dragState = {
          startX: Number(ev?.clientX || 0),
          startY: Number(ev?.clientY || 0),
          origLeft: rect.left,
          origTop: rect.top,
          moved: false,
          primed: false,
          baseStyle: expBaseStyle,
          barEl: bar,
          onTap: null,
        };
      });

      const eyeLabel = config.stealth.mode !== 'off' ? '🕶️ 가리기 ON' : '👁️ 가리기 OFF';
      const [btnBottom, eyeBtn, btnZen, btnStudio, btnMin] = await Promise.all([
        makePill('⬇', false, async () => {
          try {
            const latestMsg = await doc.querySelector?.('.default-chat-screen .chat-message-container');
            if (latestMsg?.scrollIntoView) await latestMsg.scrollIntoView({ behavior: 'smooth', block: 'end' });
          } catch (_) {}
        }),
        makePill(eyeLabel, config.stealth.mode !== 'off', async () => {
          const next = config.stealth.mode === 'off' ? 'soft' : 'off';
          config.stealth.mode = next;
          config.stealth.hideSidebarAvatars = next !== 'off';
          await saveConfig();
          await syncQuickSettingsToCore();
          await Promise.all([
            upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS()),
            syncTopBar(),
          ]);
          scheduleAutoMinimize();
        }),
        makePill(config.layout.zenMode ? '🧘 집중 ON' : '🧘 집중', config.layout.zenMode, async () => {
          config.layout.zenMode = !config.layout.zenMode;
          await saveConfig();
          await syncQuickSettingsToCore();
          await Promise.all([
            upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS()),
            syncTopBar(),
          ]);
        }),
        makePill('🎨 테마', false, async () => {
          topBarMinimized = true;
          await syncTopBar();
          await openStudio();
        }),
        makePill('—', false, async () => {
          clearAutoMinimize();
          topBarMinimized = true;
          await syncTopBar();
        }),
      ]);

      await bar.setAttribute?.(SHELL_BAR_ATTR, 'root');
      await bar.setAttribute?.('id', TOPBAR_ROOT_ID);
      await setElStyleAttr(bar, `${expBaseStyle} ${posStyle}`);
      for (const child of [dh, btnBottom, eyeBtn, btnZen, btnStudio, btnMin]) {
        if (child && bar.appendChild) await bar.appendChild(child);
      }

      mountedTopBarEl = bar;
      if (body?.appendChild) await body.appendChild(bar);
    };

    // ── 2. Anti-Flicker Engine ──
    const buildStabilityCSS = () => {
      if (!config.antiFlicker.enabled) return '';
      const fadeRule = config.antiFlicker.smoothFade
        ? '.default-chat-screen .chat-message-container .chattext { transition: opacity 140ms ease-out; }'
        : '';
      return `
        .default-chat-screen { overflow-anchor: auto !important; scroll-behavior: auto; }
        .default-chat-screen .chat-message-container { overflow-anchor: auto; }
        ${fadeRule}
      `;
    };

    const releaseMessageHeightLocks = async () => {
      isLockActive = false;
      lockReleaseTimer = null;
      if (reapplyDebounceTimer) {
        clearTimeout(reapplyDebounceTimer);
        reapplyDebounceTimer = null;
      }
      if (!rootDoc) return;
      try {
        const containersSafe = await rootDoc.querySelectorAll?.('.default-chat-screen .chat-message-container');
        const containers = await unwrapArray(containersSafe);
        await Promise.all(containers.map(el => setElStyle(el, 'minHeight', '')));
        if (config.antiFlicker.preserveScrollAnchor && lastAnchorIndex >= 0 && lastAnchorIndex < containers.length) {
          const screenEl = await rootDoc.querySelector?.('.default-chat-screen');
          if (screenEl) {
            const screenRect = await getElRect(screenEl);
            const anchorRect = await getElRect(containers[lastAnchorIndex]);
            if (anchorRect.bottom < screenRect.top + 20 || anchorRect.top > screenRect.bottom - 20) {
              await containers[lastAnchorIndex].scrollIntoView?.({ behavior: 'instant', block: 'nearest' });
            }
          }
        }
      } catch (_) {}
    };

    const reapplyLocksToNewNodes = async () => {
      if (!isLockActive || !config.antiFlicker.enabled || !rootDoc || !lastKnownHeights.length) return;
      try {
        const containersSafe = await rootDoc.querySelectorAll?.('.default-chat-screen .chat-message-container');
        const containers = await unwrapArray(containersSafe);
        const jobs = [];
        for (let i = 0; i < containers.length && i < lastKnownHeights.length; i += 1) {
          if (lastKnownHeights[i] >= 48) {
            jobs.push(setElStyle(containers[i], 'minHeight', `${lastKnownHeights[i]}px`));
          }
        }
        if (jobs.length) await Promise.all(jobs);
      } catch (_) {}
    };

    const scheduleReapplyLocks = () => {
      if (!isLockActive || reapplyDebounceTimer || stopped) return;
      reapplyDebounceTimer = setTimeout(async () => {
        reapplyDebounceTimer = null;
        await reapplyLocksToNewNodes();
      }, 120);
    };

    const snapshotAndLockMessageHeights = async () => {
      if (!config.antiFlicker.enabled || !rootDoc || stopped) return;
      const now = Date.now();
      if (now - lastSnapshotAt < 250) return;
      lastSnapshotAt = now;

      try {
        const containersSafe = await rootDoc.querySelectorAll?.('.default-chat-screen .chat-message-container');
        const containers = await unwrapArray(containersSafe);
        if (!containers.length) return;

        const measured = await Promise.all(containers.map(el => getElHeight(el)));
        const heights = measured.map((h, i) => (h >= 48 ? h : (lastKnownHeights[i] || 0)));

        const writeJobs = [];
        for (let i = 0; i < containers.length; i += 1) {
          if (heights[i] >= 48) {
            writeJobs.push(setElStyle(containers[i], 'minHeight', `${heights[i]}px`));
          }
        }
        if (writeJobs.length) await Promise.all(writeJobs);

        if (config.antiFlicker.preserveScrollAnchor) {
          const screenEl = await rootDoc.querySelector?.('.default-chat-screen');
          if (screenEl) {
            const screenRect = await getElRect(screenEl);
            const rects = await Promise.all(containers.map(el => getElRect(el)));
            let bestIdx = -1;
            let bestScore = Infinity;
            for (let i = 0; i < rects.length; i += 1) {
              if (measured[i] < 48) continue;
              const rect = rects[i];
              if (rect.bottom > screenRect.top && rect.top < screenRect.bottom) {
                const dist = Math.abs(screenRect.bottom - rect.bottom);
                if (dist < bestScore) {
                  bestScore = dist;
                  bestIdx = i;
                }
              }
            }
            if (bestIdx !== -1) lastAnchorIndex = bestIdx;
          }
        }

        if (heights.some(v => v >= 48)) lastKnownHeights = heights;
        isLockActive = true;
        if (lockReleaseTimer) clearTimeout(lockReleaseTimer);
        const lockDuration = Math.max(300, Math.min(3000, Number(config.antiFlicker.lockMs) || 850));
        lockReleaseTimer = setTimeout(() => { void releaseMessageHeightLocks(); }, lockDuration);
      } catch (_) {}
    };

    const setupAntiFlickerEngine = async () => {
      if (stopped) return;
      await upsertStyleTag('anti-flicker', buildStabilityCSS());
      if (!rootDoc) return;

      if (pointerListenerId && typeof rootDoc.removeEventListener === 'function') {
        try { await rootDoc.removeEventListener('pointerdown', pointerListenerId); } catch (_) {}
        pointerListenerId = null;
      }
      if (mutationObserver && typeof mutationObserver.disconnect === 'function') {
        try { await mutationObserver.disconnect(); } catch (_) {}
        mutationObserver = null;
      }
      if (!config.antiFlicker.enabled) return;

      if (typeof rootDoc.addEventListener === 'function') {
        pointerListenerId = await rootDoc.addEventListener('pointerdown', async () => {
          await snapshotAndLockMessageHeights();
        }, { capture: true });
      }

      const api = getHostApi();
      if (typeof api?.createMutationObserver === 'function') {
        try {
          mutationObserver = await api.createMutationObserver(() => {
            if (isLockActive) scheduleReapplyLocks();
          });
          const targetEl = (await rootDoc.querySelector?.('.default-chat-screen')) || (await rootDoc.querySelector?.('body'));
          if (targetEl && mutationObserver?.observe) {
            await mutationObserver.observe(targetEl, { childList: true, subtree: false });
          }
        } catch (_) {}
      }
    };

    // ── 3. Layout + Stealth + Theme CSS Engine ──
    const buildLayoutAndThemeCSS = () => {
      const t = config.theme;
      const l = config.layout;
      const s = config.stealth;
      const preset = PRESETS[t.preset] || PRESETS['ai-gemini'];
      if (preset.useNativeDefault && !String(t.customCSS || '').trim() && !l.zenMode && !l.sidebarRight && s.mode === 'off') {
        return '';
      }

      const rgb = preset.cardBgRgb || '20, 27, 46';
      const alpha = Math.max(0, Math.min(1, Number(t.surfaceAlpha)));
      const radius = Math.max(0, Math.min(28, Number(t.bubbleRadius)));
      const maxWidth = Math.max(560, Math.min(1200, Number(t.chatMaxWidth) || 780));
      const fontSize = Math.max(12, Math.min(22, Number(t.fontSize) || 15));
      const lineHeight = Math.max(1.2, Math.min(2.4, Number(t.lineHeight) || 1.75));
      const accent = t.accentColor || '#8ab4f8';
      const borderCol = preset.borderColor || 'rgba(255, 255, 255, 0.10)';
      const dividerCol = preset.dividerColor || 'rgba(128, 128, 128, 0.12)';
      const fontStack = (FONT_STACKS[t.fontFamily] || FONT_STACKS.inherit).css;
      const badgeBg = preset.badgeBg || accent;
      const isEpub = t.bubbleStyle === 'epub';
      const isChatbot = t.bubbleStyle === 'chatbot';

      let css = '';

      if (l.zenMode) {
        css += '.rs-sidebar { display: none !important; }\n';
      }
      if (l.sidebarRight) {
        css += 'main > div.w-full.h-full.flex, main.flex { flex-direction: row-reverse !important; }\n';
      }

      if (l.floatingCapsuleInput && !preset.useNativeDefault) {
        const inBg = preset.inputBg || `rgba(${rgb}, 0.92)`;
        const inBorder = preset.inputBorder || borderCol;
        css += `
          .default-chat-screen > div:first-child {
            max-width: ${maxWidth}px !important;
            width: calc(100% - 28px) !important;
            margin: 10px auto 16px auto !important;
            padding: 6px 8px !important;
            background: ${inBg} !important;
            border: 1px solid ${inBorder} !important;
            border-radius: ${Math.max(radius, 22)}px !important;
            box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18) !important;
            align-items: center !important;
          }
          .default-chat-screen > div:first-child .text-input-area {
            border: none !important;
            background: transparent !important;
            margin-left: 6px !important;
            padding: 8px 10px !important;
            font-size: 15px !important;
            box-shadow: none !important;
          }
        `;
      }

      if (l.hoverActionsOnly) {
        css += `
          .default-chat-screen .risu-chat .button-icon-tray,
          .default-chat-screen .risu-chat button.text-textcolor2 {
            opacity: 0.12;
            transition: opacity 160ms ease;
          }
          .default-chat-screen .risu-chat:hover .button-icon-tray,
          .default-chat-screen .risu-chat:hover button.text-textcolor2 {
            opacity: 1;
          }
        `;
      }

      if (l.customScrollbar) {
        css += `
          .default-chat-screen::-webkit-scrollbar { width: 7px; }
          .default-chat-screen::-webkit-scrollbar-track { background: transparent; }
          .default-chat-screen::-webkit-scrollbar-thumb { background: ${borderCol}; border-radius: 999px; }
          .default-chat-screen ::selection { background: ${accent}44; }
        `;
      }

      if (preset.bgGradient) {
        css += `.default-chat-screen { background: ${preset.bgGradient} !important; background-attachment: fixed !important; }\n`;
      }

      if (isChatbot) {
        css += `
          .default-chat-screen .risu-chat {
            background: transparent !important;
            border: none !important;
            border-bottom: 1px solid ${dividerCol} !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            margin: 0 auto !important;
            padding: 18px 20px !important;
            max-width: ${maxWidth}px !important;
            width: 100% !important;
          }
        `;
      } else if (isEpub) {
        css += `
          .default-chat-screen .risu-chat {
            background: rgba(${rgb}, ${Math.max(alpha, 0.94)}) !important;
            border-left: 1px solid ${borderCol} !important;
            border-right: 1px solid ${borderCol} !important;
            border-bottom: 1px solid ${dividerCol} !important;
            border-radius: 0 !important;
            box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
            margin: 0 auto !important;
            padding: 22px 40px !important;
            max-width: ${maxWidth}px !important;
            width: calc(100% - 24px) !important;
          }
          @media (max-width: 640px) {
            .default-chat-screen .risu-chat { padding: 18px 20px !important; width: 100% !important; }
          }
        `;
      } else if (t.bubbleStyle === 'glass') {
        css += `
          .default-chat-screen .risu-chat {
            background: linear-gradient(145deg, rgba(${rgb}, ${Math.min(0.95, alpha + 0.08)}), rgba(${rgb}, ${alpha})) !important;
            border: 1px solid ${borderCol} !important;
            border-radius: ${radius}px !important;
            box-shadow: inset 0 1px 0 rgba(255,255,255,0.07), 0 4px 14px rgba(0,0,0,0.18);
            margin: 10px auto !important;
            padding: 18px 22px !important;
            max-width: ${maxWidth}px !important;
            width: calc(100% - 24px) !important;
          }
        `;
      } else if (t.bubbleStyle === 'card') {
        css += `
          .default-chat-screen .risu-chat {
            background: rgba(${rgb}, ${Math.max(alpha, 0.85)}) !important;
            border: 1px solid ${borderCol} !important;
            border-radius: ${radius}px !important;
            box-shadow: 0 4px 16px rgba(0,0,0,0.14);
            margin: 10px auto !important;
            padding: 18px 22px !important;
            max-width: ${maxWidth}px !important;
            width: calc(100% - 24px) !important;
          }
        `;
      } else if (t.bubbleStyle === 'flat') {
        css += `
          .default-chat-screen .risu-chat {
            background: rgba(${rgb}, ${alpha}) !important;
            border-left: 3px solid ${accent} !important;
            border-radius: ${radius}px !important;
            margin: 8px auto !important;
            padding: 14px 20px !important;
            max-width: ${maxWidth}px !important;
            width: calc(100% - 24px) !important;
          }
        `;
      }

      if (l.compactHeaders) {
        css += `
          .default-chat-screen .risu-chat .chat-width.text-xl {
            font-size: 0.86rem !important;
            font-weight: 600 !important;
            opacity: 0.72;
            margin-bottom: 4px !important;
          }
        `;
      }

      if (!preset.useNativeDefault) {
        const fontRule = fontStack !== 'inherit' ? `font-family: ${fontStack} !important;` : '';
        const justifyRule = t.justifyText ? 'text-align: justify; text-justify: inter-word;' : '';
        const pGap = isEpub ? '0.9em' : isChatbot ? '0.72em' : '0.55em';

        css += `
          .default-chat-screen .chattext {
            ${fontRule}
            font-size: ${fontSize}px !important;
            line-height: ${lineHeight} !important;
            letter-spacing: ${isEpub ? '-0.015em' : '-0.01em'};
            word-break: keep-all;
            overflow-wrap: break-word;
            -webkit-font-smoothing: antialiased;
          }
          .default-chat-screen .chattext p {
            margin-top: ${pGap};
            margin-bottom: ${pGap};
            ${justifyRule}
          }
        `;
      }

      if (s.mode !== 'off') {
        css += `
          .default-chat-screen .chattext img,
          .default-chat-screen .chattext video,
          .default-chat-screen .chattext picture,
          .default-chat-screen .chattext canvas,
          .default-chat-screen .chattext figure,
          .default-chat-screen .root-loaded-image,
          .default-chat-screen .chattext div:has(> img:only-child) {
            display: none !important;
          }
          .default-chat-screen .chattext [style*="background-image"] {
            background-image: none !important;
          }
          .default-chat-screen + div img,
          .default-chat-screen + div video,
          .default-chat-screen + div [style*="background-image"] {
            display: none !important;
            background-image: none !important;
          }
          .default-chat-screen .risu-chat > div > .shadow-lg.bg-textcolor2 {
            background-image: none !important;
            background: ${badgeBg} !important;
            width: 28px !important;
            height: 28px !important;
            min-width: 28px !important;
            min-height: 28px !important;
            border-radius: 9999px !important;
            box-shadow: none !important;
            margin-top: 2px !important;
            opacity: 0.92 !important;
          }
        `;
      }

      if (s.hideSidebarAvatars || s.mode !== 'off') {
        css += `
          .avatar img,
          .avatar [style*="background-image"] {
            opacity: 0 !important;
            background-image: none !important;
          }
          .avatar {
            background: ${badgeBg} !important;
            border-radius: 9999px !important;
          }
        `;
      }

      if (preset.scheme && preset.scheme.type === 'light') {
        css += `
          .bg-darkbg .text-gray-100,
          .bg-darkbg .text-gray-200,
          .bg-darkbg .text-gray-300,
          .bg-bgcolor .text-gray-100,
          .bg-bgcolor .text-gray-200,
          .bg-bgcolor .text-gray-300,
          .bg-selected .text-gray-100,
          .bg-selected .text-gray-200,
          .bg-selected .text-gray-300,
          .bg-darkbg .text-white,
          .bg-bgcolor .text-white {
            color: ${preset.scheme.textcolor} !important;
          }
          .bg-darkbg .text-gray-400,
          .bg-darkbg .text-gray-500,
          .bg-bgcolor .text-gray-400,
          .bg-bgcolor .text-gray-500,
          .bg-selected .text-gray-400,
          .bg-selected .text-gray-500 {
            color: ${preset.scheme.textcolor2} !important;
          }
          .bg-blue-500, .bg-blue-600, .bg-red-500, .bg-red-600,
          .bg-green-500, .bg-green-600, .bg-indigo-500, .bg-indigo-600,
          .bg-blue-500 *, .bg-blue-600 *, .bg-red-500 *, .bg-red-600 *,
          .bg-green-500 *, .bg-green-600 *, .bg-indigo-500 *, .bg-indigo-600 * {
            color: #ffffff !important;
          }
          .z-1100 > .bg-darkbg {
            border: 1px solid ${preset.scheme.borderc} !important;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25) !important;
          }
          .default-chat-screen .chattext {
            color: ${preset.scheme.textcolor};
          }
        `;
      } else if (preset.scheme && preset.scheme.type === 'dark') {
        css += `
          .z-1100 > .bg-darkbg {
            border: 1px solid ${preset.scheme.borderc} !important;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55) !important;
          }
          .z-1100 > .bg-darkbg .text-gray-300,
          .z-1100 > .bg-darkbg .text-gray-200 {
            color: ${preset.scheme.textcolor} !important;
          }
          .z-1100 > .bg-darkbg .text-gray-500,
          .z-1100 > .bg-darkbg .text-gray-400 {
            color: ${preset.scheme.textcolor2} !important;
          }
          .default-chat-screen .chattext {
            color: ${preset.scheme.textcolor};
          }
        `;
      }

      if (t.customCSS) css += `\n${t.customCSS}`;
      return css;
    };

    const applyAll = async () => {
      if (stopped) return;
      const api = getHostApi();
      const t = config.theme;
      const preset = PRESETS[t.preset] || PRESETS['ai-gemini'];

      try {
        if (preset.useNativeDefault) {
          if (typeof api?.changeColorScheme === 'function') await api.changeColorScheme('default');
          if (typeof api?.changeTextTheme === 'function') await api.changeTextTheme('standard');
        } else {
          if (preset.scheme && typeof api?.setColorScheme === 'function') await api.setColorScheme(preset.scheme);
          if (preset.textTheme && typeof api?.setCustomTextTheme === 'function') {
            await api.setCustomTextTheme({
              ...preset.textTheme,
              FontColorQuote1: t.quoteColor || preset.textTheme.FontColorQuote1,
            });
          }
        }
      } catch (err) {
        sdk.log(`네이티브 테마 적용 오류: ${err?.message || err}`, 'warn');
      }

      await upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS());
      await syncTopBar();
    };

    const applyPresetByKey = async (key) => {
      const p = PRESETS[key];
      if (!p) return false;
      const wasNative = Boolean(PRESETS[config.theme.preset]?.useNativeDefault);
      config.theme = { ...config.theme, preset: key, ...p.defaults };
      if (p.stealthDefaults) config.stealth = { ...config.stealth, ...p.stealthDefaults };
      if (p.layoutDefaults) config.layout = { ...config.layout, ...p.layoutDefaults };
      if (p.useNativeDefault) {
        config.layout.showFloatingTopBar = false;
        config.layout.zenMode = false;
        config.layout.sidebarRight = false;
      } else if (wasNative) {
        config.layout.showFloatingTopBar = true;
      }
      await saveConfig();
      await syncQuickSettingsToCore();
      await applyAll();
      return true;
    };

    const resetToOriginal = async () => {
      config = cloneObj(DEFAULT_CONFIG);
      config.theme = { ...config.theme, preset: 'original', ...PRESETS.original.defaults, customCSS: '' };
      config.stealth = { ...PRESETS.original.stealthDefaults };
      config.layout = {
        ...config.layout,
        showFloatingTopBar: false,
        floatingCapsuleInput: false,
        zenMode: false,
        sidebarRight: false,
        hoverActionsOnly: false,
        compactHeaders: false,
      };
      await saveConfig();
      await syncQuickSettingsToCore();
      await setupAntiFlickerEngine();
      await applyAll();
      return config;
    };

    // ── 4. LibraLink Studio UI Rendering ──
    const renderPresetCardsHtml = () => Object.entries(PRESETS).map(([key, p]) => {
      const active = config.theme.preset === key;
      const pvBg = p.pageBg || (p.scheme ? p.scheme.bgcolor : '#1e1f26');
      const pvText = p.scheme ? p.scheme.textcolor : '#d4d4d8';
      const pvSub = p.scheme ? p.scheme.textcolor2 : '#71717a';
      const pvAccent = p.defaults.accentColor;
      const pvUser = p.userBubbleBg || (p.scheme ? p.scheme.selected : '#2a2a30');
      const pvAvatar = p.badgeBg || pvAccent;
      const pvInputBg = p.inputBg || pvUser;
      const pvInputBorder = p.inputBorder || pvSub;
      const tag = p.isChatbot
        ? '<span class="ts-pill">에셋 숨김</span>'
        : (p.isEpub ? '<span class="ts-pill is-epub">EPUB</span>' : '');
      return `<button type="button" class="ts-card${active ? ' is-active' : ''}" data-ext-action="ts-preset" data-preset="${escHtml(key)}" aria-pressed="${active ? 'true' : 'false'}">
        <span class="ts-check">✓</span>
        <div class="ts-pv" style="background:${escHtml(pvBg)}">
          ${tag}
          <div class="ts-pv-user" style="background:${escHtml(pvUser)}"></div>
          <div class="ts-pv-row"><span class="ts-pv-av" style="background:${escHtml(pvAvatar)}"></span><span class="ts-pv-line" style="background:${escHtml(pvText)};width:62%"></span></div>
          <div class="ts-pv-row"><span class="ts-pv-av" style="background:transparent"></span><span class="ts-pv-line" style="background:${escHtml(pvSub)};width:44%"></span></div>
          <div class="ts-pv-input" style="background:${escHtml(pvInputBg)};border-color:${escHtml(pvInputBorder)}"><i style="background:${escHtml(pvAccent)}"></i></div>
        </div>
        <div class="ts-title">${escHtml(p.label)}</div>
        <div class="ts-desc">${escHtml(p.desc)}</div>
      </button>`;
    }).join('');

    const rangeGaugeHtml = ({ label, action, path, min, max, step, value, unit = '' }) => `
      <div class="ts-field ext-gauge" data-ext-gauge-box="1">
        <div class="ts-field-lbl"><span>${escHtml(label)}</span><strong><span data-ext-gauge-num="1">${escHtml(value)}</span>${escHtml(unit)}</strong></div>
        <input class="ts-range" type="range" min="${min}" max="${max}" step="${step}" value="${escHtml(value)}" data-ext-change="${escHtml(action)}" data-path="${escHtml(path)}">
      </div>
    `;

    const switchRowHtml = (title, caption, action, path, checked) => `
      <label class="ts-switch-row">
        <span>${escHtml(title)}${caption ? `<small>${escHtml(caption)}</small>` : ''}</span>
        <input type="checkbox" data-ext-change="${escHtml(action)}" data-path="${escHtml(path)}"${checked ? ' checked' : ''}>
      </label>
    `;

    const presetsTabHtml = () => {
      const permBanner = domPermissionGranted
        ? '<div class="ts-banner ok">RisuAI 화면 접근이 허용되어 테마·스텔스·미니 바가 바로 적용되고 있습니다.</div>'
        : `<div class="ts-banner warn"><span>RisuAI 화면 접근이 허용되지 않아 기본 색상만 적용됩니다. 버튼을 눌러 허용해 주세요.</span><button type="button" class="ext-app-btn" data-ext-action="ts-req-perm">화면 접근 허용</button></div>`;
      return `<div class="ts-wrap">
        ${permBanner}
        <div class="ext-app-card">
          <h4>🎨 RisuAI 메인 화면 테마 프리셋 (10종)</h4>
          <p class="ext-app-sub" style="margin:0 0 12px">원래 RisuAI 채팅창과 봇 메뉴를 유지한 채 공홈 위장·EPUB 종이책·감성 다크 스킨을 적용합니다.</p>
          <div class="ts-presets">${renderPresetCardsHtml()}</div>
        </div>
      </div>`;
    };

    const styleTabHtml = () => {
      const t = config.theme;
      const l = config.layout;
      const bubbles = [
        ['chatbot', '🤖 AI 챗봇 공홈'],
        ['epub', '📖 EPUB 전자책'],
        ['glass', '글래스 톤 카드'],
        ['card', '솔리드 카드'],
        ['flat', '플랫 액센트 바'],
        ['default', '기본 레이아웃'],
      ];
      return `<div class="ts-wrap">
        <div class="ext-app-card">
          <h4>📐 타이포그래피 · 말풍선 스타일</h4>
          <div class="ts-grid">
            <div class="ts-field">
              <div class="ts-field-lbl"><span>메시지 레이아웃</span></div>
              <select class="ext-app-select" data-ext-change="ts-field" data-path="theme.bubbleStyle">
                ${bubbles.map(([v, lbl]) => `<option value="${v}"${t.bubbleStyle === v ? ' selected' : ''}>${escHtml(lbl)}</option>`).join('')}
              </select>
            </div>
            <div class="ts-field">
              <div class="ts-field-lbl"><span>기본 시스템 글꼴</span></div>
              <select class="ext-app-select" data-ext-change="ts-field" data-path="theme.fontFamily">
                ${Object.entries(FONT_STACKS).map(([k, f]) => `<option value="${k}"${t.fontFamily === k ? ' selected' : ''}>${escHtml(f.label)}</option>`).join('')}
              </select>
            </div>
            ${rangeGaugeHtml({ label: '본문 최대 너비', action: 'ts-field', path: 'theme.chatMaxWidth', min: 580, max: 1160, step: 20, value: t.chatMaxWidth, unit: 'px' })}
            ${rangeGaugeHtml({ label: '글자 크기', action: 'ts-field', path: 'theme.fontSize', min: 13, max: 21, step: 1, value: t.fontSize, unit: 'px' })}
            ${rangeGaugeHtml({ label: '줄 간격', action: 'ts-field', path: 'theme.lineHeight', min: 1.3, max: 2.3, step: 0.05, value: t.lineHeight })}
            ${rangeGaugeHtml({ label: '말풍선 둥글기', action: 'ts-field', path: 'theme.bubbleRadius', min: 0, max: 28, step: 1, value: t.bubbleRadius, unit: 'px' })}
          </div>
        </div>
        <div class="ext-app-card">
          <h4>🎛️ 화면 배치 옵션</h4>
          ${switchRowHtml('문단 양쪽 정렬', '서술 문단을 책처럼 좌우 균등 정렬합니다.', 'ts-field', 'theme.justifyText', t.justifyText)}
          ${switchRowHtml('입력창을 중앙 캡슐 도크 형태로 변환', '공홈 AI 챗봇처럼 둥근 플로팅 입력창을 적용합니다.', 'ts-field', 'layout.floatingCapsuleInput', l.floatingCapsuleInput)}
          ${switchRowHtml('젠(Zen) 집중 모드 — 사이드바 숨김', '사이드바를 감추고 본문에만 집중합니다.', 'ts-field', 'layout.zenMode', l.zenMode)}
          ${switchRowHtml('사이드바 좌↔우 반전 배치', '채팅 목록 사이드바를 오른쪽으로 옮깁니다.', 'ts-field', 'layout.sidebarRight', l.sidebarRight)}
          ${switchRowHtml('메시지 수정/삭제 버튼 호버 시에만 표시', '평소엔 버튼을 흐리게 숨겨 읽기 몰입감을 높입니다.', 'ts-field', 'layout.hoverActionsOnly', l.hoverActionsOnly)}
          ${switchRowHtml('화자 이름 작게', '메시지 위 이름을 작게 줄여 본문을 더 보여 줍니다.', 'ts-field', 'layout.compactHeaders', l.compactHeaders)}
        </div>
        <div class="ext-app-card" data-ext-form="css">
          <h4>✨ 추가 커스텀 CSS</h4>
          <textarea class="ts-area" name="customCSS" data-ext-change="ts-field" data-path="theme.customCSS" placeholder="/* 원하는 CSS 규칙을 직접 추가하세요 */">${escHtml(t.customCSS || '')}</textarea>
          <div class="ts-actions">
            <button type="button" class="ext-app-btn primary" data-ext-action="ts-save-css">커스텀 CSS 적용</button>
          </div>
        </div>
      </div>`;
    };

    const uxTabHtml = () => {
      const s = config.stealth;
      const l = config.layout;
      const a = config.antiFlicker;
      return `<div class="ts-wrap">
        <div class="ext-app-card">
          <h4>🕶️ 스텔스 · 플로팅 바 · 깜빡임 완화</h4>
          ${switchRowHtml('외출용 에셋 가리기 (스텔스)', '채팅 본문 이미지/비디오를 숨기고 아바타를 깔끔한 AI 원형 배지로 치환합니다.', 'ts-field', 'stealth.enabled', s.mode !== 'off')}
          ${switchRowHtml('상단 드래그·자동 최소화 미니 바 표시', '화면 상단에 빠른 스텔스/집중/테마 전환 미니 바를 띄웁니다.', 'ts-field', 'layout.showFloatingTopBar', l.showFloatingTopBar)}
          ${switchRowHtml('다시 그릴 때 높이 고정', 'RisuAI가 메시지를 다시 그리는 동안 높이를 잠시 고정해 스크롤 튐과 깜빡임을 줄입니다.', 'ts-field', 'antiFlicker.enabled', a.enabled)}
          <div class="ts-grid" style="margin-top:12px">
            ${rangeGaugeHtml({ label: '미니 바 자동 최소화 대기 (초)', action: 'ts-field', path: 'layout.autoMinimizeSec', min: 2, max: 15, step: 1, value: l.autoMinimizeSec, unit: '초' })}
            ${rangeGaugeHtml({ label: '높이 고정 시간 (밀리초)', action: 'ts-field', path: 'antiFlicker.lockMs', min: 350, max: 2400, step: 50, value: a.lockMs, unit: 'ms' })}
          </div>
        </div>
        <div class="ext-app-card">
          <h4>🛠️ 초기화 및 권한</h4>
          <div class="ts-actions" style="margin-top:0">
            <button type="button" class="ext-app-btn" data-ext-action="ts-reset-pos">상단 바 위치 초기화</button>
            <button type="button" class="ext-app-btn danger" data-ext-action="ts-reset" data-ext-confirm="테마 프리셋, 레이아웃·글꼴, 스텔스 설정을 모두 RisuAI 원본 상태로 되돌립니다. 지금 설정은 남지 않습니다." data-ext-confirm-label="원본으로 되돌리기">기본값(원본) 복원</button>
            ${!domPermissionGranted ? '<button type="button" class="ext-app-btn primary" data-ext-action="ts-req-perm">화면 접근 허용</button>' : ''}
          </div>
        </div>
      </div>`;
    };

    const setByFieldPath = (pathStr, rawValue) => {
      const bool = rawValue === true || rawValue === 'true';
      const num = Number(rawValue);
      switch (pathStr) {
        case 'theme.bubbleStyle': config.theme.bubbleStyle = String(rawValue || 'chatbot'); break;
        case 'theme.fontFamily': config.theme.fontFamily = FONT_STACKS[rawValue] ? String(rawValue) : 'inherit'; break;
        case 'theme.justifyText': config.theme.justifyText = bool; break;
        case 'theme.chatMaxWidth': if (Number.isFinite(num)) config.theme.chatMaxWidth = Math.max(560, Math.min(1200, num)); break;
        case 'theme.fontSize': if (Number.isFinite(num)) config.theme.fontSize = Math.max(12, Math.min(22, num)); break;
        case 'theme.lineHeight': if (Number.isFinite(num)) config.theme.lineHeight = Math.max(1.2, Math.min(2.4, num)); break;
        case 'theme.bubbleRadius': if (Number.isFinite(num)) config.theme.bubbleRadius = Math.max(0, Math.min(28, num)); break;
        case 'theme.customCSS': config.theme.customCSS = String(rawValue ?? ''); break;
        case 'layout.floatingCapsuleInput': config.layout.floatingCapsuleInput = bool; break;
        case 'layout.zenMode': config.layout.zenMode = bool; break;
        case 'layout.sidebarRight': config.layout.sidebarRight = bool; break;
        case 'layout.hoverActionsOnly': config.layout.hoverActionsOnly = bool; break;
        case 'layout.compactHeaders': config.layout.compactHeaders = bool; break;
        case 'layout.showFloatingTopBar': config.layout.showFloatingTopBar = bool; break;
        case 'layout.autoMinimizeSec': if (Number.isFinite(num)) config.layout.autoMinimizeSec = Math.max(2, Math.min(30, num)); break;
        case 'stealth.enabled':
          config.stealth.mode = bool ? 'soft' : 'off';
          config.stealth.hideSidebarAvatars = bool;
          break;
        case 'antiFlicker.enabled': config.antiFlicker.enabled = bool; break;
        case 'antiFlicker.lockMs': if (Number.isFinite(num)) config.antiFlicker.lockMs = Math.max(300, Math.min(3000, num)); break;
        default: return false;
      }
      return true;
    };

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Theme Studio',
      subtitle: 'RisuStand 기반 테마 · 스텔스 · 레이아웃',
      icon: '🎨',
      accent: '#8ab4f8',
      order: 40,
      getBadge: () => PRESETS[config.theme.preset]?.label || 'Theme',
      render: async () => {
        const curPreset = PRESETS[config.theme.preset] || PRESETS['ai-gemini'];
        // Stealth state is shown once, on its toggle; the full reset sits in the 스텔스 · 편의 tab.
        const headerBadges = [
          curPreset.label,
          config.layout.zenMode ? '🧘 집중 모드' : '',
        ].filter(Boolean);
        const headerActions = [
          { action: 'ts-toggle-stealth', label: config.stealth.mode !== 'off' ? '🕶️ 스텔스 켜짐' : '👁️ 스텔스 꺼짐', active: config.stealth.mode !== 'off', title: '외출용 에셋 가리기 켜기·끄기' },
        ];
        return {
          headerBadges,
          headerActions,
          tabs: [
            { id: 'presets', label: '🎨 테마 프리셋', html: `<style>${TS_CSS}</style>${presetsTabHtml()}` },
            { id: 'style', label: '🎛️ 레이아웃 · 글꼴', html: `<style>${TS_CSS}</style>${styleTabHtml()}` },
            { id: 'ux', label: '🕶️ 스텔스 · 편의', html: `<style>${TS_CSS}</style>${uxTabHtml()}` },
          ],
        };
      },
      onAction: async (action, payload = {}) => {
        if (action === 'ts-preset') {
          const ok = await applyPresetByKey(String(payload.preset || ''));
          return ok
            ? { ok: true, toast: `🎨 프리셋 적용: ${PRESETS[config.theme.preset].label}` }
            : { ok: false, refresh: false, toast: '알 수 없는 프리셋입니다.' };
        }
        if (action === 'ts-field') {
          const pathStr = String(payload.path || '');
          const ok = setByFieldPath(pathStr, payload.value);
          if (!ok) return { ok: false, refresh: false, toast: '지원하지 않는 설정 항목입니다.' };
          await saveConfig();
          await syncQuickSettingsToCore();
          if (pathStr.startsWith('antiFlicker.')) await setupAntiFlickerEngine();
          await applyAll();
          return { ok: true };
        }
        if (action === 'ts-save-css') {
          config.theme.customCSS = String(payload.customCSS ?? '');
          await saveConfig();
          await applyAll();
          return { ok: true, toast: '✨ 커스텀 CSS를 적용했습니다.' };
        }
        if (action === 'ts-toggle-stealth') {
          const on = config.stealth.mode === 'off';
          config.stealth.mode = on ? 'soft' : 'off';
          config.stealth.hideSidebarAvatars = on;
          await saveConfig();
          await syncQuickSettingsToCore();
          await applyAll();
          return { ok: true, toast: on ? '🕶️ 스텔스 모드 ON' : '👁️ 스텔스 모드 OFF' };
        }
        if (action === 'ts-reset-pos') {
          config.layout.topBarPos = null;
          await saveConfig();
          await syncTopBar();
          return { ok: true, toast: '📍 상단 미니 바 위치를 초기화했습니다.' };
        }
        if (action === 'ts-reset') {
          await resetToOriginal();
          return { ok: true, toast: '🔄 RisuAI 원본 기본값으로 복원했습니다.' };
        }
        if (action === 'ts-req-perm') {
          rootDoc = null;
          await ensureRootDocument();
          await setupDragDocumentListeners();
          await setupAntiFlickerEngine();
          await applyAll();
          return { ok: true, toast: domPermissionGranted ? '✅ RisuAI 화면 접근이 허용되었습니다.' : '⚠️ RisuAI 화면 접근이 허용되지 않았습니다.' };
        }
        return { ok: false, refresh: false, toast: `알 수 없는 동작: ${action}` };
      },
    });

    const selfCheck = async () => ({
      ok: true,
      pluginId: PLUGIN_ID,
      version: PLUGIN_VERSION,
      checks: {
        domAccess: domPermissionGranted,
        presetValid: Boolean(PRESETS[config.theme.preset]),
        cssBuilt: config.theme.preset === 'original' || buildLayoutAndThemeCSS().length > 0,
        topBarActive: Boolean(!config.layout.showFloatingTopBar || PRESETS[config.theme.preset]?.useNativeDefault || mountedTopBarEl),
      },
    });

    const apiPublic = Object.freeze({
      getConfig: () => cloneObj(config),
      listPresets: () => Object.keys(PRESETS),
      setPreset: applyPresetByKey,
      updateConfig: async (patch = {}) => {
        config = mergeConfig({
          antiFlicker: { ...config.antiFlicker, ...(patch.antiFlicker || {}) },
          stealth: { ...config.stealth, ...(patch.stealth || {}) },
          layout: { ...config.layout, ...(patch.layout || {}) },
          theme: { ...config.theme, ...(patch.theme || {}) },
        });
        await saveConfig();
        await syncQuickSettingsToCore();
        await setupAntiFlickerEngine();
        await applyAll();
        return cloneObj(config);
      },
      reset: resetToOriginal,
      applyAll,
      buildCSS: buildLayoutAndThemeCSS,
      selfCheck,
    });
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_ThemeStudioAPI = apiPublic;

    const cleanup = async () => {
      stopped = true;
      clearAutoMinimize();
      if (lockReleaseTimer) {
        clearTimeout(lockReleaseTimer);
        lockReleaseTimer = null;
      }
      if (reapplyDebounceTimer) {
        clearTimeout(reapplyDebounceTimer);
        reapplyDebounceTimer = null;
      }
      await Promise.all([
        removeTopBar(),
        upsertStyleTag('anti-flicker', ''),
        upsertStyleTag('theme-layout-stealth', ''),
        releaseMessageHeightLocks(),
      ]);
      if (rootDoc) {
        if (pointerListenerId && typeof rootDoc.removeEventListener === 'function') {
          try { await rootDoc.removeEventListener('pointerdown', pointerListenerId); } catch (_) {}
          pointerListenerId = null;
        }
        if (docMoveListenerId && typeof rootDoc.removeEventListener === 'function') {
          try { await rootDoc.removeEventListener('pointermove', docMoveListenerId); } catch (_) {}
          docMoveListenerId = null;
        }
        if (docUpListenerId && typeof rootDoc.removeEventListener === 'function') {
          try { await rootDoc.removeEventListener('pointerup', docUpListenerId); } catch (_) {}
          docUpListenerId = null;
        }
      }
      if (mutationObserver && typeof mutationObserver.disconnect === 'function') {
        try { await mutationObserver.disconnect(); } catch (_) {}
        mutationObserver = null;
      }
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_ThemeStudioAPI === apiPublic) {
        try { delete globalThis.LIBRA_ThemeStudioAPI; } catch (_) {}
      }
      try { unregisterStealthDock?.(); unregisterThemeDock?.(); } catch (_) {}
    };
    sdk.onUnload(cleanup);

    let unregisterStealthDock = null;
    let unregisterThemeDock = null;
    const syncThemeDockButtons = () => {
      sdk.ui.updateDockButton?.('toggle-stealth', {
        icon: config.stealth.mode !== 'off' ? '🕶️' : '👁️',
        label: config.stealth.mode !== 'off' ? '스텔스 가리기 ON' : '스텔스 모드 전환',
        active: config.stealth.mode !== 'off'
      });
    };

    unregisterStealthDock = sdk.ui.registerDockButton?.({
      id: 'toggle-stealth',
      placement: 'launchpad',
      icon: '🕶️',
      label: '스텔스 모드 전환',
      shortLabel: '가리기',
      category: '테마',
      order: 40,
      onClick: async () => {
        const next = config.stealth.mode === 'off' ? 'soft' : 'off';
        config.stealth.mode = next;
        config.stealth.hideSidebarAvatars = next !== 'off';
        await saveConfig();
        await syncQuickSettingsToCore();
        await Promise.all([upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS()), syncTopBar()]);
        syncThemeDockButtons();
        return { ok: true, stealth: next };
      }
    });
    unregisterThemeDock = sdk.ui.registerDockButton?.({
      id: 'open-theme',
      placement: 'launchpad',
      icon: '🎨',
      label: '테마 스튜디오',
      category: '테마',
      order: 41,
      onClick: openStudio
    });

    // Boot initialization
    const bootReady = (async () => {
      await loadConfig();
      syncThemeDockButtons();
      const api = getHostApi();
      if (typeof api?.requestPluginPermission === 'function') {
        try { await api.requestPluginPermission('mainDom'); } catch (_) {}
      }
      await ensureRootDocument();
      await setupDragDocumentListeners();
      await setupAntiFlickerEngine();
      await applyAll();
      await syncQuickSettingsToCore();
      if (typeof api?.registerButton === 'function') {
        try {
          await api.registerButton({
            name: 'LIBRA 테마',
            icon: '🎨',
            iconType: 'html',
            location: 'hamburger',
            id: 'libra-theme-studio-btn',
          }, openStudio);
        } catch (_) {}
      }
    })();

    return {
      async onSettingsChanged({ values } = {}) {
        await bootReady.catch(() => {});
        if (stopped || syncingSettings || !values || typeof values !== 'object') return;
        let changed = false;
        if (values.preset && PRESETS[values.preset] && values.preset !== config.theme.preset) {
          await applyPresetByKey(String(values.preset));
          return;
        }
        if (typeof values.stealthEnabled === 'boolean') {
          config.stealth.mode = values.stealthEnabled ? 'soft' : 'off';
          config.stealth.hideSidebarAvatars = values.stealthEnabled;
          changed = true;
        }
        if (typeof values.showFloatingTopBar === 'boolean') {
          config.layout.showFloatingTopBar = values.showFloatingTopBar;
          changed = true;
        }
        if (typeof values.zenMode === 'boolean') {
          config.layout.zenMode = values.zenMode;
          changed = true;
        }
        if (typeof values.antiFlickerEnabled === 'boolean') {
          config.antiFlicker.enabled = values.antiFlickerEnabled;
          changed = true;
        }
        if (changed) {
          await saveConfig();
          await setupAntiFlickerEngine();
          await applyAll();
        }
      },
      selfCheck: async () => {
        await bootReady.catch(() => {});
        return selfCheck();
      },
      cleanup,
    };
  };

  LibraLink.define(manifest, factory, { pluginName: 'libra_theme_studio' });
})();
