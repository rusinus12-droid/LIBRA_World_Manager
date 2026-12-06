//@name libra_voice_director
//@display-name LIBRA Voice Director TTS
//@author rusinus12-droid
//@api 3.0
//@version 1.1.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_voice_director.js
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

  const PLUGIN_ID = 'libra.voice.director';
  const PLUGIN_VERSION = '1.1.0';
  const VD_CSS = `
    .vd-wrap{display:flex;flex-direction:column;gap:12px}
    .vd-seg{background:#0c0f15;border:1px solid #232836;border-radius:10px;padding:9px 11px;font-size:12.5px}
    .vd-seg.is-dialogue{border-left:3px solid #60a5fa}
    .vd-seg.is-thought{border-left:3px solid #a78bfa}
    .vd-seg.is-narration{border-left:3px solid #6b7386}
    .vd-head{font-size:11.5px;color:#9aa2b3;margin-bottom:4px;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:8px}
    .vd-play1{padding:2px 9px;font-size:11px}
    .vd-engine{font-size:12.5px;color:#9aa2b3}
    .vd-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .vd-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
    .vd-field{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#aab2c3}
    .vd-preset{padding:5px 10px;font-size:11.5px}
    .vd-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11px;border:1px solid #2e3545;color:#cbd5e1;background:#141925}
    .vd-pill.is-tag{border-color:#6366f1;color:#c7d2fe}
    .vd-status{padding:8px 11px;border-radius:9px;border:1px solid #2a3142;background:#101520;font-size:12px;color:#cbd5e1}
    .vd-status.is-err{border-color:#5b2d35;color:#fca5a5;background:#1f1215}
  `;

  const getHostApi = () => (typeof risuai !== 'undefined' && risuai) || (typeof Risuai !== 'undefined' && Risuai) || null;
  const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const hashText = (s = '') => {
    let h = 2166136261;
    const str = String(s || '');
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  };

  // ── RisuStand Voice API Providers, Endpoint Presets, Builtin Voices & Model Specs ──
  const TTS_PROVIDER_META = Object.freeze({
    webspeech: { label: '브라우저 Web Speech (무료 내장)', apiUrl: '', model: '', kind: 'webspeech', isLocal: true },
    fish_local: { label: 'Fish Speech 로컬 (/v1/tts)', apiUrl: 'http://127.0.0.1:8080/v1/tts', model: 's2-pro', kind: 'fish', isLocal: true },
    openai_compat_local: { label: 'OpenAI 호환 로컬 허브 (Qwen3-TTS / LocalAI / vLLM-Omni)', apiUrl: 'http://127.0.0.1:8881/v1/audio/speech', model: 'tts-1', kind: 'openai_compat', isLocal: true },
    fish_cloud: { label: 'Fish Audio Cloud (상용 · api.fish.audio)', apiUrl: 'https://api.fish.audio/v1/tts', model: 's2-pro', kind: 'fish', isLocal: false },
    openai_compat_cloud: { label: 'OpenAI 호환 TTS (gpt-4o-mini-tts 등)', apiUrl: 'https://api.openai.com/v1/audio/speech', model: 'gpt-4o-mini-tts', kind: 'openai_compat', isLocal: false },
  });

  const canonicalProvider = (raw) => {
    const p = String(raw || 'webspeech').trim().toLowerCase();
    if (p === 'openai' || p === 'openai_compat') return 'openai_compat_cloud';
    if (TTS_PROVIDER_META[p]) return p;
    return 'webspeech';
  };

  const ENDPOINT_PRESETS = Object.freeze([
    { id: 'fish_local_8081', label: 'Fish Speech S2-Pro 로컬 (127.0.0.1:8081)', provider: 'fish_local', apiUrl: 'http://127.0.0.1:8081/v1/tts', model: 's2-pro', fishTagStyle: 'brackets' },
    { id: 'fish_local_8080', label: 'Fish Speech 로컬 기본 (127.0.0.1:8080)', provider: 'fish_local', apiUrl: 'http://127.0.0.1:8080/v1/tts', model: 's2-pro', fishTagStyle: 'brackets' },
    { id: 'localai_8080', label: 'LocalAI 로컬 허브 (127.0.0.1:8080)', provider: 'openai_compat_local', apiUrl: 'http://127.0.0.1:8080/v1/audio/speech', model: 'fish-speech-s2-pro', fishTagStyle: 'none' },
    { id: 'qwen3_8881', label: 'Qwen3-TTS FastAPI 로컬 (127.0.0.1:8881)', provider: 'openai_compat_local', apiUrl: 'http://127.0.0.1:8881/v1/audio/speech', model: 'tts-1', fishTagStyle: 'none' },
    { id: 'vllm_8000', label: 'vLLM-Omni / TTS-WebUI 로컬 (127.0.0.1:8000)', provider: 'openai_compat_local', apiUrl: 'http://127.0.0.1:8000/v1/audio/speech', model: 'fishaudio/s2-pro', fishTagStyle: 'none' },
    { id: 'fish_cloud', label: 'Fish Audio Cloud (api.fish.audio)', provider: 'fish_cloud', apiUrl: 'https://api.fish.audio/v1/tts', model: 's2-pro', fishTagStyle: 'brackets' },
    { id: 'openai_cloud', label: 'OpenAI TTS (gpt-4o-mini-tts)', provider: 'openai_compat_cloud', apiUrl: 'https://api.openai.com/v1/audio/speech', model: 'gpt-4o-mini-tts', fishTagStyle: 'none' },
  ]);

  const OPENAI_BUILTIN_VOICES = Object.freeze([
    { id: 'alloy', label: 'Alloy · 중성/균형 (OpenAI)', gender: 'neutral' },
    { id: 'ash', label: 'Ash · 남성/차분 (OpenAI)', gender: 'male' },
    { id: 'ballad', label: 'Ballad · 남성/부드러움 (OpenAI)', gender: 'male' },
    { id: 'coral', label: 'Coral · 여성/따뜻함 (OpenAI)', gender: 'female' },
    { id: 'echo', label: 'Echo · 남성/중저음 (OpenAI)', gender: 'male' },
    { id: 'fable', label: 'Fable · 중성/서사적 (OpenAI)', gender: 'neutral' },
    { id: 'nova', label: 'Nova · 여성/밝고 선명 (OpenAI)', gender: 'female' },
    { id: 'onyx', label: 'Onyx · 남성/낮고 중후 (OpenAI)', gender: 'male' },
    { id: 'sage', label: 'Sage · 여성/지적·차분 (OpenAI)', gender: 'female' },
    { id: 'shimmer', label: 'Shimmer · 여성/맑고 부드러움 (OpenAI)', gender: 'female' },
    { id: 'verse', label: 'Verse · 남성/표현력 (OpenAI)', gender: 'male' },
  ]);

  const QWEN_BUILTIN_VOICES = Object.freeze([
    { id: 'Sohee', label: 'Sohee · 소희 / 한국어 여성 (Qwen3)', gender: 'female' },
    { id: 'Vivian', label: 'Vivian · 여성 (Qwen3)', gender: 'female' },
    { id: 'Serena', label: 'Serena · 여성 (Qwen3)', gender: 'female' },
    { id: 'Ono_Anna', label: 'Ono_Anna · 일본어 여성 (Qwen3)', gender: 'female' },
    { id: 'Ryan', label: 'Ryan · 남성 (Qwen3)', gender: 'male' },
    { id: 'Aiden', label: 'Aiden · 남성 (Qwen3)', gender: 'male' },
    { id: 'Dylan', label: 'Dylan · 남성 (Qwen3)', gender: 'male' },
    { id: 'Uncle_Fu', label: 'Uncle_Fu · 중년 남성 (Qwen3)', gender: 'male' },
    { id: 'Eric', label: 'Eric · 남성 (Qwen3)', gender: 'male' },
  ]);

  const FISH_S1_TAGS = new Set([
    'angry', 'sad', 'disdainful', 'excited', 'surprised', 'satisfied', 'anxious', 'delighted', 'scared', 'worried',
    'indifferent', 'upset', 'impatient', 'nervous', 'guilty', 'scornful', 'frustrated', 'depressed', 'panicked',
    'furious', 'empathetic', 'embarrassed', 'reluctant', 'disgusted', 'moved', 'proud', 'relaxed', 'grateful',
    'confident', 'interested', 'curious', 'confused', 'joyful', 'whispering', 'shouting', 'soft tone', 'sighing',
    'laughing', 'chuckling', 'sobbing', 'panting',
  ]);

  const FISH_S1_ALIASES = Object.freeze({
    happy: 'joyful', cheerful: 'joyful', playful: 'delighted', soft: 'soft tone', gentle: 'soft tone',
    softly: 'soft tone', affectionate: 'empathetic', shy: 'embarrassed', calm: 'relaxed', tired: 'relaxed',
    quiet: 'whispering', fearful: 'scared', hesitant: 'reluctant', sarcastic: 'scornful', cold: 'indifferent',
    crying: 'sobbing', breathless: 'panting', melancholic: 'depressed', serious: 'confident',
  });

  const SPEECH_MODEL_SPECS = Object.freeze({
    fish_s2: {
      id: 'fish_s2',
      label: 'Fish Audio S2 ([대괄호] 감정·발성 태그)',
      deliveryMode: 'inline_tag',
      tagSyntax: 'brackets',
      voiceGroup: 'fish',
      llmGuide: 'Target TTS model is Fish Audio S2 ([tag] bracket cues). Include `"toneTag"` (1-2 short English cues e.g. "playful", "whispering", "sighing", "soft tone") WITHOUT brackets; never embed [tag] in text.'
    },
    fish_s1: {
      id: 'fish_s1',
      label: 'Fish Audio S1 ((소괄호) 감정·발성 태그)',
      deliveryMode: 'inline_tag',
      tagSyntax: 'parens',
      voiceGroup: 'fish',
      llmGuide: 'Target TTS model is Fish Audio S1 ((tag) parenthesis cues). Include `"toneTag"` strictly from Fish S1 vocabulary (e.g. "joyful", "relaxed", "soft tone", "whispering", "sighing") WITHOUT parentheses.'
    },
    fish_plain: {
      id: 'fish_plain',
      label: 'Fish Audio (태그 삽입 비활성)',
      deliveryMode: 'none',
      tagSyntax: 'none',
      voiceGroup: 'fish',
      llmGuide: 'Inline tags are disabled. Do NOT put [tag] or (tag) in text; keep `"toneTag"` simple for metadata.'
    },
    openai_tts: {
      id: 'openai_tts',
      label: 'OpenAI TTS (instructions 발성·연기 지시문)',
      deliveryMode: 'instruction',
      tagSyntax: 'instruction',
      voiceGroup: 'openai',
      llmGuide: 'Target TTS model is OpenAI TTS (uses `instructions`, never bracket tags). Add concise 1-sentence English voice acting direction in `"instruction"` describing tone, emotion, and pace.'
    },
    qwen3_tts: {
      id: 'qwen3_tts',
      label: 'Qwen3-TTS (instructions 감정·말투 지시문)',
      deliveryMode: 'instruction',
      tagSyntax: 'instruction',
      voiceGroup: 'qwen',
      llmGuide: 'Target TTS model is Qwen3-TTS (/v1/audio/speech with `instructions`). Add concise natural-language vocal direction in `"instruction"` (Korean or English); never put [tag] in text.'
    },
    webspeech: {
      id: 'webspeech',
      label: '브라우저 Web Speech',
      deliveryMode: 'none',
      tagSyntax: 'none',
      voiceGroup: 'webspeech',
      llmGuide: 'Assign concise speaker and emotion labels.'
    }
  });

  const resolveSpeechModelSpec = (cfg = {}) => {
    const prov = canonicalProvider(cfg.provider);
    if (prov === 'webspeech') return SPEECH_MODEL_SPECS.webspeech;
    const meta = TTS_PROVIDER_META[prov];
    const model = String(cfg.ttsModel || cfg.model || meta.model || '').trim().toLowerCase();
    const tagStyle = String(cfg.fishTagStyle || 'brackets').trim().toLowerCase();
    if (meta.kind === 'fish') {
      if (tagStyle === 'none') return SPEECH_MODEL_SPECS.fish_plain;
      const isS1 = model === 's1' || model.startsWith('s1 ') || model.startsWith('s1-') || model.includes('speech-1');
      if (tagStyle === 'parens' || isS1) return SPEECH_MODEL_SPECS.fish_s1;
      return SPEECH_MODEL_SPECS.fish_s2;
    }
    return prov === 'openai_compat_cloud' ? SPEECH_MODEL_SPECS.openai_tts : SPEECH_MODEL_SPECS.qwen3_tts;
  };

  const sanitizeModelToneTag = (rawTag, spec) => {
    let s = String(rawTag || '').trim().replace(/^[[(]+|[\])]+$/g, '').trim();
    if (!s) return '';
    if (s.includes(',')) s = s.split(',')[0].trim();
    s = s.slice(0, 40).trim();
    if (!s) return '';
    if (spec?.id === 'fish_s1') {
      const lower = s.toLowerCase();
      if (FISH_S1_ALIASES[lower]) return FISH_S1_ALIASES[lower];
      if (FISH_S1_TAGS.has(lower)) return lower;
      return lower;
    }
    return s;
  };

  const formatFishTaggedText = (text, toneTags = [], fishTagStyle = 'brackets') => {
    const clean = String(text || '').trim();
    if (!clean) return '';
    if (fishTagStyle === 'none' || !Array.isArray(toneTags) || !toneTags.length) return clean;
    if (/^(?:\[[^\]]+\]|\([^)]+\))/.test(clean)) return clean;
    const list = toneTags
      .map(t => String(t || '').trim().replace(/^[[(]+|[\])]+$/g, '').trim())
      .filter(Boolean)
      .slice(0, 3);
    if (!list.length) return clean;
    const prefix = list.map(t => (fishTagStyle === 'parens' ? `(${t})` : `[${t}]`)).join('');
    return `${prefix} ${clean}`;
  };

  const normalizeTtsEndpointUrl = (rawUrl, provider = 'fish_local') => {
    const raw = String(rawUrl || '').trim();
    if (!raw) return '';
    const candidate = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
    try {
      const u = new URL(candidate);
      const prov = canonicalProvider(provider);
      const meta = TTS_PROVIDER_META[prov] || TTS_PROVIDER_META.fish_local;
      const suffix = meta.kind === 'fish' ? '/v1/tts' : '/v1/audio/speech';
      const tail = meta.kind === 'fish' ? '/tts' : '/audio/speech';
      const p = u.pathname.replace(/\/+$/, '');
      u.pathname = !p || p === '/' ? suffix : (p === '/v1' ? `/v1${tail}` : p);
      return u.toString();
    } catch (_) {
      return raw.replace(/\/+$/, '');
    }
  };

  const deriveEndpointRoots = (resolvedEndpoint) => {
    try {
      const u = new URL(resolvedEndpoint);
      const origin = u.origin;
      const p = u.pathname.replace(/\/+$/, '');
      let v1Base = `${origin}/v1`;
      if (p.endsWith('/v1/audio/speech')) v1Base = `${origin}${p.slice(0, -'/audio/speech'.length)}`;
      else if (p.endsWith('/v1/tts')) v1Base = `${origin}${p.slice(0, -'/tts'.length)}`;
      else if (p.endsWith('/audio/speech')) v1Base = `${origin}${p.slice(0, -'/audio/speech'.length)}`;
      else if (p.endsWith('/tts')) v1Base = `${origin}${p.slice(0, -'/tts'.length)}`;
      else if (p && p !== '/') v1Base = `${origin}${p}`;
      return { origin, v1Base };
    } catch (_) {
      const s = String(resolvedEndpoint || '').replace(/\/+$/, '');
      return { origin: s, v1Base: `${s}/v1` };
    }
  };

  const formatToMime = (fmt) => (fmt === 'wav' ? 'audio/wav' : (fmt === 'opus' ? 'audio/ogg' : 'audio/mpeg'));

  const detectAudioMimeFromBytes = (buf, fallbackFormat = 'mp3') => {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf || []);
    if (bytes.length >= 4) {
      if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return 'audio/wav'; // RIFF
      if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return 'audio/ogg'; // OggS
      if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) return 'audio/flac'; // fLaC
      if ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
    }
    return formatToMime(fallbackFormat);
  };

  const isLikelyJsonOrHtmlError = (buf, contentType = '') => {
    const ct = String(contentType || '').toLowerCase();
    if (ct.includes('application/json') || ct.includes('text/html') || ct.startsWith('text/plain')) return true;
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf || []);
    if (!bytes.length) return true;
    let head = '';
    for (let i = 0; i < Math.min(64, bytes.length); i += 1) head += String.fromCharCode(bytes[i]);
    const tr = head.trimStart();
    return tr.startsWith('{') || tr.startsWith('<html') || tr.startsWith('<!DOCTYPE');
  };

  const cleanForSpeech = (raw = '') => String(raw || '')
    .replace(/<thinking\b[^>]*>[\s\S]*?<\/thinking>/gi, ' ')
    .replace(/<thoughts?\b[^>]*>[\s\S]*?<\/thoughts?>/gi, ' ')
    .replace(/<reasoning\b[^>]*>[\s\S]*?<\/reasoning>/gi, ' ')
    .replace(/<statusdata\b[^>]*>[\s\S]*?<\/statusdata>/gi, ' ')
    .replace(/<ooc\b[^>]*>[\s\S]*?<\/ooc>/gi, ' ')
    .replace(/<lb-xnai\b[^>]*>[\s\S]*?<\/lb-xnai>/gi, ' ')
    .replace(/\[\[(?:비밀|secret)(?:[^\]]*)\]\][\s\S]*?\[\[\/\s*(?:비밀|secret)\s*\]\]/gi, ' ')
    .replace(/\[\[(?:공개|reveal)(?:\s+[^\]]*)?\]\]/gi, ' ')
    .replace(/\{\{(?:inlay|img)::[^}]*\}\}/gi, ' ')
    .replace(/<img\b[^>]*\/?>/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<(?!\/?(?:i|em)\b)[^>]+>/gi, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Labels shown in the app; stored values stay as they are.
  const KIND_LABEL = { narration: '서술', dialogue: '대사', thought: '속마음' };
  const SPEAKER_LABEL = { Narrator: '해설', Unknown: '알 수 없음', Character: '캐릭터' };
  const EMOTION_LABEL = {
    neutral: '보통', calm: '차분', conversational: '대화', urgent: '다급', hesitant: '망설임', tense: '긴장', whisper: '속삭임',
    anxious: '불안', angry: '분노', sad: '슬픔', happy: '기쁨', excited: '들뜸', fearful: '두려움', afraid: '두려움', gentle: '다정',
    cold: '냉담', playful: '장난', serious: '진지', worried: '걱정', surprised: '놀람', determined: '결연', soft: '부드러움', shy: '수줍음',
  };
  const EMOTION_TO_TONE = {
    '차분': 'calm', '보통': 'calm', '대화': 'soft tone', '다급': 'urgent', '망설임': 'hesitant', '긴장': 'nervous',
    '속삭임': 'whispering', '불안': 'nervous', '분노': 'angry', '슬픔': 'sad', '기쁨': 'happy', '들뜸': 'excited',
    '두려움': 'fearful', '다정': 'gentle', '냉담': 'cold', '장난': 'playful', '진지': 'serious', '놀람': 'surprised',
    '부드러움': 'soft tone', '수줍음': 'shy',
  };
  const kindLabel = k => KIND_LABEL[k] || String(k || '');
  const speakerLabel = sp => SPEAKER_LABEL[sp] || String(sp || '');
  const emotionLabel = e => EMOTION_LABEL[String(e || '').toLowerCase()] || String(e || '');

  const segmentTurnText = (raw = '') => {
    const cleaned = cleanForSpeech(raw);
    if (!cleaned) return [];
    const tokenRe = /(["“「『][^"”」』\n]+["”」』]|<(?:i|em)\b[^>]*>[\s\S]*?<\/(?:i|em)>|\*[^*\n]{2,300}\*)/gi;
    const segments = [];
    let last = 0;
    let m;
    const pushSeg = (kind, text) => {
      const tr = String(text || '').replace(/<\/?(?:i|em)\b[^>]*>/gi, '').replace(/^\*+|\*+$/g, '').replace(/\s+/g, ' ').trim();
      if (!tr) return;
      segments.push({
        index: segments.length,
        kind,
        text: tr,
        speaker: kind === 'narration' ? 'Narrator' : 'Unknown',
        emotion: '보통',
      });
    };
    while ((m = tokenRe.exec(cleaned)) !== null) {
      if (m.index > last) pushSeg('narration', cleaned.slice(last, m.index));
      const tok = m[0];
      const isDialogue = /^["“「『]/.test(tok);
      const inner = isDialogue ? tok.slice(1, -1) : tok;
      pushSeg(isDialogue ? 'dialogue' : 'thought', inner);
      last = m.index + tok.length;
    }
    if (last < cleaned.length) pushSeg('narration', cleaned.slice(last));
    return segments;
  };

  const tryParseJson = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return null;
    try { return JSON.parse(s); } catch (_) {}
    const m = /\[[\s\S]*\]|\{[\s\S]*\}/.exec(s);
    if (m) {
      try { return JSON.parse(m[0]); } catch (_) {}
    }
    return null;
  };

  const manifest = {
    id: PLUGIN_ID,
    name: 'Voice Director TTS',
    version: PLUGIN_VERSION,
    description: 'LIBRA 대본 분석 + RisuStand 보이스 API(Fish Speech / OpenAI / Qwen3 / Web Speech)와 통합 책장 플로팅바 1클릭 읽기를 제공합니다.',
    capabilities: ['memory:read', 'llm:aux', 'storage:scoped', 'ui:slot'],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'Voice Director 사용', section: '일반' },
      { key: 'useAIDirector', type: 'boolean', defaultValue: true, label: 'AI로 화자·감정·연출 정하기', description: 'LIBRA 본체 AI 연결로 화자·감정·발성 태그를 배정합니다.', section: '일반' },
      {
        key: 'provider', type: 'select', defaultValue: 'webspeech', label: '보이스 TTS 엔진', section: '오디오',
        options: [
          { value: 'webspeech', label: '브라우저 Web Speech (무료 내장)' },
          { value: 'fish_local', label: 'Fish Speech 로컬 (/v1/tts)' },
          { value: 'openai_compat_local', label: 'OpenAI 호환 로컬 허브 (Qwen3 / LocalAI / vLLM-Omni)' },
          { value: 'fish_cloud', label: 'Fish Audio Cloud (상용)' },
          { value: 'openai_compat_cloud', label: 'OpenAI TTS / 호환 상용 API' },
          { value: 'openai', label: 'OpenAI 호환 TTS (구버전 호환)' },
        ],
      },
      { key: 'ttsEndpoint', type: 'text', defaultValue: '', label: '보이스 API 엔드포인트 URL', description: '비워두면 선택한 엔진의 기본 주소를 사용합니다.', placeholder: 'http://127.0.0.1:8080/v1/tts', section: '오디오' },
      { key: 'ttsModel', type: 'text', defaultValue: 's2-pro', label: 'TTS 모델 이름', description: 'Fish (s2-pro, s1), OpenAI (gpt-4o-mini-tts, tts-1) 등', section: '오디오' },
      { key: 'defaultRate', type: 'number', defaultValue: 1.0, min: 0.5, max: 2.0, step: 0.1, label: '기본 읽기 속도', description: '목소리마다 따로 정하지 않았을 때 쓰는 속도입니다. 1이 보통입니다.', section: '오디오' },
    ],
  };

  const factory = (sdk) => {
    const VOICE_API_STORAGE_KEY = 'voice-api-config';
    const MAX_AUDIO_CACHE = 60;
    const MAX_AUDIO_BYTES = 24 * 1024 * 1024;
    let stopped = false;
    let lastScript = null;
    let selectedTurnIdx = -1;
    let unregisterBarBtn = null;
    let unregisterLaunchBtn = null;
    let playbackToken = 0;
    let currentAudioEl = null;
    let currentBlobUrl = '';
    const playbackState = { active: false, index: 0, total: 0, speaker: '', turnKey: '', error: '' };
    const audioCache = new Map();
    const audioOrder = [];
    let audioTotalBytes = 0;
    let voiceCfgCache = null;

    const settings = () => sdk.settings.getAll();
    const resolveScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      try {
        const s = await sdk.memory.getScope();
        if (s?.scopeId) return String(s.scopeId);
      } catch (_) {}
      return 'global';
    };

    const loadVoiceApiConfig = async () => {
      const s = settings();
      const stored = await sdk.storage.getItem(VOICE_API_STORAGE_KEY, 'global').catch(() => null);
      const prov = canonicalProvider(stored?.provider || s.provider || 'webspeech');
      const meta = TTS_PROVIDER_META[prov] || TTS_PROVIDER_META.webspeech;
      const merged = {
        provider: prov,
        apiUrl: String(stored?.apiUrl ?? s.ttsEndpoint ?? '').trim(),
        apiKey: String(stored?.apiKey || ''),
        model: String(stored?.model || s.ttsModel || meta.model || 's2-pro').trim(),
        format: ['mp3', 'wav', 'opus'].includes(String(stored?.format || '').toLowerCase()) ? String(stored.format).toLowerCase() : 'mp3',
        fishTagStyle: ['brackets', 'parens', 'none'].includes(String(stored?.fishTagStyle || '').toLowerCase()) ? String(stored.fishTagStyle).toLowerCase() : 'brackets',
        temperature: Number.isFinite(Number(stored?.temperature)) ? Math.max(0.1, Math.min(1.2, Number(stored.temperature))) : 0.78,
        topP: Number.isFinite(Number(stored?.topP)) ? Math.max(0.1, Math.min(1.0, Number(stored.topP))) : 0.8,
        timeoutMs: Number.isFinite(Number(stored?.timeoutMs)) ? Math.max(5000, Math.min(180000, Number(stored.timeoutMs))) : 45000,
        autoReadOnNewTurn: stored?.autoReadOnNewTurn === true,
        discoveredModels: Array.isArray(stored?.discoveredModels) ? stored.discoveredModels : [],
        discoveredVoices: Array.isArray(stored?.discoveredVoices) ? stored.discoveredVoices : [],
        statusMsg: String(stored?.statusMsg || ''),
        healthy: stored?.healthy === true
      };
      voiceCfgCache = merged;
      return merged;
    };

    const saveVoiceApiConfig = async (patch = {}) => {
      const cur = await loadVoiceApiConfig();
      const prov = canonicalProvider(patch.provider !== undefined ? patch.provider : cur.provider);
      const meta = TTS_PROVIDER_META[prov] || TTS_PROVIDER_META.webspeech;
      const rawUrl = patch.apiUrl !== undefined ? String(patch.apiUrl || '').trim() : cur.apiUrl;
      const normUrl = prov === 'webspeech' ? '' : (rawUrl ? normalizeTtsEndpointUrl(rawUrl, prov) : '');
      const next = {
        ...cur,
        ...patch,
        provider: prov,
        apiUrl: normUrl,
        apiKey: patch.apiKey !== undefined ? String(patch.apiKey || '') : cur.apiKey,
        model: String((patch.model !== undefined ? patch.model : cur.model) || meta.model || '').trim(),
        format: ['mp3', 'wav', 'opus'].includes(String(patch.format || cur.format).toLowerCase()) ? String(patch.format || cur.format).toLowerCase() : 'mp3',
        fishTagStyle: ['brackets', 'parens', 'none'].includes(String(patch.fishTagStyle || cur.fishTagStyle).toLowerCase()) ? String(patch.fishTagStyle || cur.fishTagStyle).toLowerCase() : 'brackets',
        temperature: Number.isFinite(Number(patch.temperature ?? cur.temperature)) ? Math.max(0.1, Math.min(1.2, Number(patch.temperature ?? cur.temperature))) : 0.78,
        topP: Number.isFinite(Number(patch.topP ?? cur.topP)) ? Math.max(0.1, Math.min(1.0, Number(patch.topP ?? cur.topP))) : 0.8,
        timeoutMs: Number.isFinite(Number(patch.timeoutMs ?? cur.timeoutMs)) ? Math.max(5000, Math.min(180000, Number(patch.timeoutMs ?? cur.timeoutMs))) : 45000,
        autoReadOnNewTurn: patch.autoReadOnNewTurn !== undefined ? Boolean(patch.autoReadOnNewTurn) : cur.autoReadOnNewTurn,
      };
      voiceCfgCache = next;
      await sdk.storage.setItem(VOICE_API_STORAGE_KEY, next, 'global');
      await sdk.settings.setMany({
        provider: prov,
        ttsEndpoint: next.apiUrl,
        ttsModel: next.model || 's2-pro'
      }).catch(() => {});
      return next;
    };

    const loadState = async (scopeId) => {
      const raw = await sdk.storage.getItem('voice-state', scopeId).catch(() => null);
      return {
        voices: raw?.voices && typeof raw.voices === 'object' ? raw.voices : {},
        scripts: raw?.scripts && typeof raw.scripts === 'object' ? raw.scripts : {},
        order: Array.isArray(raw?.order) ? raw.order : [],
      };
    };
    const saveState = async (scopeId, st) => {
      await sdk.storage.setItem('voice-state', {
        voices: st?.voices || {},
        scripts: st?.scripts || {},
        order: Array.isArray(st?.order) ? st.order : [],
      }, scopeId);
    };

    const getCast = async (options = {}) => {
      const scopeId = await resolveScope(options);
      const names = new Set(['Narrator']);
      try {
        const api = getHostApi();
        const ch = typeof api?.getCharacter === 'function' ? await api.getCharacter() : null;
        if (ch?.name) names.add(String(ch.name).trim());
      } catch (_) {}
      try {
        const snap = await sdk.memory.getSnapshot({ scopeId });
        for (const c of (snap?.continuityState?.characters || [])) if (c?.name) names.add(String(c.name).trim());
        for (const n of (snap?.lastSceneHead?.cast || [])) if (n) names.add(String(n).trim());
      } catch (_) {}
      return [...names];
    };

    const heuristicAssign = (segments, cast = []) => {
      const primarySpeaker = cast.find(n => n && n !== 'Narrator') || 'Character';
      return segments.map((seg, i) => {
        if (seg.kind === 'narration') return { ...seg, speaker: 'Narrator', emotion: '차분', toneTag: 'calm' };
        let guessed = primarySpeaker;
        const prev = i > 0 ? segments[i - 1] : null;
        if (prev && prev.kind === 'narration') {
          const hit = cast.find(n => n !== 'Narrator' && prev.text.includes(n));
          if (hit) guessed = hit;
        }
        const emo = /[!?]{2,}|!$/.test(seg.text) ? '다급' : (/\.\.\.|…/.test(seg.text) ? '망설임' : '대화');
        const toneTag = seg.kind === 'thought' ? 'whispering' : (EMOTION_TO_TONE[emo] || 'soft tone');
        return { ...seg, speaker: guessed, emotion: emo, toneTag };
      });
    };

    const directTurn = async (options = {}) => {
      const scopeId = await resolveScope(options);
      const rawText = String(options.text || '');
      if (!rawText.trim()) return { ok: false, segments: [] };
      const turnKey = String(options.turnKey || `hash-${hashText(rawText)}`);
      const textHash = hashText(rawText);
      const st = await loadState(scopeId);
      const cached = st.scripts[turnKey];
      if (cached && cached.textHash === textHash && !options.force) {
        lastScript = { ...cached, cached: true };
        return lastScript;
      }

      const vcfg = await loadVoiceApiConfig();
      const spec = resolveSpeechModelSpec(vcfg);
      let segments = segmentTurnText(rawText);
      const cast = await getCast({ scopeId });
      const useAI = options.useAI !== undefined ? Boolean(options.useAI) : settings().useAIDirector !== false;
      let directedBy = 'heuristic';

      if (useAI && segments.length) {
        const sys = [
          'You are LIBRA Voice Director. Assign speaker, emotion, toneTag, and optional voice acting instruction for each segment.',
          `Known cast: ${cast.join(', ')}`,
          spec.llmGuide,
          'Write "emotion" in the story language (e.g. "긴장", "속삭임" for Korean).',
          'Return STRICT JSON array: [{"index":0,"speaker":"...","emotion":"...","toneTag":"...","instruction":"..."}]',
        ].join('\n');
        const user = segments.map(s => `[${s.index}] (${s.kind}) ${s.text}`).join('\n');
        try {
          const res = await sdk.llm.call(sys, user, { title: '음성 대본 화자·연출 배정', preferAux: true });
          const rawOut = typeof res === 'string' ? res : String(res?.text || res?.content || '');
          const parsed = tryParseJson(rawOut);
          const list = Array.isArray(parsed) ? parsed : parsed?.segments;
          if (Array.isArray(list) && list.length) {
            directedBy = 'ai';
            const byIdx = new Map(list.map(x => [Number(x?.index), x]));
            segments = segments.map((seg) => {
              const hit = byIdx.get(seg.index);
              if (!hit) return seg;
              const emo = String(hit.emotion || seg.emotion || '보통');
              const cleanTag = sanitizeModelToneTag(hit.toneTag || EMOTION_TO_TONE[emo] || '', spec);
              return {
                ...seg,
                speaker: String(hit.speaker || seg.speaker || 'Narrator'),
                emotion: emo,
                toneTag: cleanTag,
                instruction: String(hit.instruction || '').trim().slice(0, 220),
              };
            });
          }
        } catch (_) {}
      }

      if (directedBy === 'heuristic') {
        segments = heuristicAssign(segments, cast).map(seg => ({
          ...seg,
          toneTag: sanitizeModelToneTag(seg.toneTag, spec)
        }));
      }

      const script = { turnKey, textHash, directedBy, modelSpecId: spec.id, createdAt: Date.now(), segments, cached: false };
      st.scripts[turnKey] = script;
      st.order = [...st.order.filter(k => k !== turnKey), turnKey].slice(-30);
      for (const oldKey of Object.keys(st.scripts)) {
        if (!st.order.includes(oldKey)) delete st.scripts[oldKey];
      }
      await saveState(scopeId, st);
      lastScript = script;
      return script;
    };

    const setVoiceProfile = async (speaker, profile = {}, options = {}) => {
      const sp = String(speaker || '').trim();
      if (!sp) return null;
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      st.voices[sp] = {
        voiceName: String(profile.voiceName || ''),
        rate: Number.isFinite(Number(profile.rate)) ? Number(profile.rate) : Number(settings().defaultRate || 1.0),
        pitch: Number.isFinite(Number(profile.pitch)) ? Number(profile.pitch) : 1.0,
      };
      await saveState(scopeId, st);
      return st.voices[sp];
    };

    // ── Binary Fetch & Audio Synthesis (ported from RisuStand tts_provider.rs) ──
    const hostFetch = async (url, init = {}) => {
      const api = getHostApi();
      const safeInit = { ...init };
      delete safeInit.signal;
      if (typeof api?.nativeFetch === 'function') return api.nativeFetch(url, safeInit);
      if (typeof api?.risuFetch === 'function') return api.risuFetch(url, safeInit);
      if (typeof fetch === 'function') return fetch(url, safeInit);
      throw new Error('네트워크 fetch API를 사용할 수 없습니다.');
    };

    const readResponseBytes = async (resp) => {
      if (typeof resp.arrayBuffer === 'function') {
        const ab = await resp.arrayBuffer();
        return new Uint8Array(ab);
      }
      if (typeof resp.text === 'function') {
        const txt = await resp.text();
        if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(txt);
      }
      return new Uint8Array(0);
    };

    const cacheGetAudio = (key) => {
      const hit = audioCache.get(key);
      if (!hit) return null;
      const idx = audioOrder.indexOf(key);
      if (idx >= 0) audioOrder.splice(idx, 1);
      audioOrder.push(key);
      return hit;
    };

    const cachePutAudio = (key, entry) => {
      if (!entry?.bytes?.length || entry.bytes.length > MAX_AUDIO_BYTES) return;
      if (audioCache.has(key)) {
        const old = audioCache.get(key);
        audioTotalBytes = Math.max(0, audioTotalBytes - (old?.bytes?.length || 0));
        const idx = audioOrder.indexOf(key);
        if (idx >= 0) audioOrder.splice(idx, 1);
        audioCache.delete(key);
      }
      while ((audioCache.size >= MAX_AUDIO_CACHE || audioTotalBytes + entry.bytes.length > MAX_AUDIO_BYTES) && audioOrder.length) {
        const oldest = audioOrder.shift();
        const removed = audioCache.get(oldest);
        audioCache.delete(oldest);
        if (removed) audioTotalBytes = Math.max(0, audioTotalBytes - removed.bytes.length);
      }
      audioTotalBytes += entry.bytes.length;
      audioOrder.push(key);
      audioCache.set(key, entry);
    };

    const synthesizeSegment = async (seg, opts = {}) => {
      const vcfg = opts.cfg ? { ...(await loadVoiceApiConfig()), ...opts.cfg } : await loadVoiceApiConfig();
      const prov = canonicalProvider(vcfg.provider);
      if (prov === 'webspeech') return { ok: false, reason: 'use_webspeech' };
      const meta = TTS_PROVIDER_META[prov] || TTS_PROVIDER_META.fish_local;
      const spec = resolveSpeechModelSpec(vcfg);
      const endpoint = vcfg.apiUrl ? normalizeTtsEndpointUrl(vcfg.apiUrl, prov) : meta.apiUrl;
      const text = String(seg?.text || '').trim();
      if (!text) return { ok: false, reason: 'empty_text' };
      if (!meta.isLocal && !String(vcfg.apiKey || '').trim()) {
        throw new Error(`${meta.label} 보이스 API 키가 비어 있습니다. [보이스 API 설정] 탭에서 입력하세요.`);
      }

      const st = opts.state || (await loadState(opts.scopeId || 'global'));
      const prof = st.voices[seg?.speaker] || {};
      const voiceId = String(opts.voiceId || prof.voiceName || '').trim();
      const speed = Number(opts.speed || prof.rate || settings().defaultRate || 1.0);
      const rawTag = seg?.toneTag || EMOTION_TO_TONE[seg?.emotion] || (seg?.kind === 'thought' ? 'whispering' : '');
      const cleanTag = sanitizeModelToneTag(rawTag, spec);
      const toneTags = cleanTag ? [cleanTag] : [];
      const instruction = String(seg?.instruction || '').trim() || (seg?.kind === 'thought' ? 'Quiet, intimate inner thought tone.' : '');
      const model = String(vcfg.model || meta.model || '').trim();
      const format = String(vcfg.format || 'mp3');

      const cacheSig = hashText(JSON.stringify([prov, endpoint, model, format, vcfg.fishTagStyle, voiceId, toneTags, meta.kind === 'openai_compat' ? instruction : '', meta.kind === 'openai_compat' ? speed : 1, vcfg.temperature, vcfg.topP, text]));
      const cached = cacheGetAudio(cacheSig);
      if (cached) {
        return { ok: true, ...cached, cacheHit: true };
      }

      const headers = { 'Content-Type': 'application/json' };
      let payload;
      if (meta.kind === 'fish') {
        if (vcfg.apiKey) headers.Authorization = `Bearer ${vcfg.apiKey}`;
        if (model) headers.model = model;
        payload = {
          text: formatFishTaggedText(text, toneTags, vcfg.fishTagStyle),
          format,
          temperature: vcfg.temperature,
          top_p: vcfg.topP,
          ...(voiceId ? { reference_id: voiceId } : {}),
        };
      } else {
        headers.Authorization = `Bearer ${vcfg.apiKey || 'local'}`;
        payload = {
          model: model || meta.model,
          input: text,
          ...(voiceId ? { voice: voiceId } : (prov !== 'openai_compat_local' ? { voice: 'alloy' } : {})),
          response_format: format,
          speed,
          ...(instruction ? { instructions: instruction } : {}),
        };
      }

      const resp = await hostFetch(endpoint, { method: 'POST', headers, body: JSON.stringify(payload) });
      const ct = typeof resp.headers?.get === 'function' ? String(resp.headers.get('content-type') || '') : '';
      if (!resp.ok) {
        const errText = typeof resp.text === 'function' ? await resp.text().catch(() => '') : '';
        throw new Error(`TTS HTTP ${resp.status}: ${String(errText).slice(0, 240)}`);
      }
      const bytes = await readResponseBytes(resp);
      if (!bytes.length || isLikelyJsonOrHtmlError(bytes, ct)) {
        const preview = String.fromCharCode(...bytes.slice(0, 120));
        throw new Error(`TTS 서버가 오디오 대신 오류 응답을 반환했습니다: ${preview}`);
      }
      const mime = ct.toLowerCase().startsWith('audio/')
        ? ct.split(';')[0].trim()
        : detectAudioMimeFromBytes(bytes, format);
      const result = { bytes, mime, voiceId, toneTags, instruction, provider: prov };
      cachePutAudio(cacheSig, result);
      return { ok: true, ...result, cacheHit: false };
    };

    const parseFishRefs = (txt) => {
      const tr = String(txt || '').trim();
      if (!tr) return [];
      try {
        const j = JSON.parse(tr);
        const arr = Array.isArray(j) ? j : (Array.isArray(j?.reference_ids) ? j.reference_ids : []);
        return arr.map(v => String(v || '').trim()).filter(Boolean);
      } catch (_) { return []; }
    };

    const discoverModelsAndVoices = async () => {
      const vcfg = await loadVoiceApiConfig();
      const prov = canonicalProvider(vcfg.provider);
      if (prov === 'webspeech') {
        const sysVoices = (typeof globalThis !== 'undefined' && globalThis.speechSynthesis?.getVoices?.()) || [];
        const vList = sysVoices.map(v => ({ id: v.name, label: `${v.name} (${v.lang || 'sys'})`, group: 'webspeech' }));
        return saveVoiceApiConfig({ discoveredModels: [], discoveredVoices: vList, healthy: true, statusMsg: `Web Speech 브라우저 음성 ${vList.length}개 확인` });
      }
      const meta = TTS_PROVIDER_META[prov] || TTS_PROVIDER_META.fish_local;
      const endpoint = vcfg.apiUrl ? normalizeTtsEndpointUrl(vcfg.apiUrl, prov) : meta.apiUrl;
      const { origin, v1Base } = deriveEndpointRoots(endpoint);
      const hdrs = vcfg.apiKey ? { Authorization: `Bearer ${vcfg.apiKey}` } : {};

      if (prov === 'fish_local') {
        const tryGet = async (u) => { try { const r = await hostFetch(u, { method: 'GET', headers: hdrs }); return r.ok ? r : null; } catch (_) { return null; } };
        const [hRes, dRes, rRes] = await Promise.all([tryGet(`${origin}/v1/health`), tryGet(`${origin}/v1/tts/defaults`), tryGet(`${origin}/v1/references/list`)]);
        let family = '';
        if (dRes) {
          try { const dj = await dRes.json(); family = String(dj?.model_family || '').trim(); } catch (_) {}
        }
        const models = ['s2-pro', 'drama-3', 's1'];
        if (family && !models.includes(family)) models.unshift(family);
        const refs = rRes ? parseFishRefs(await rRes.text().catch(() => '')) : [];
        const voices = refs.map(id => ({ id, label: id, group: 'fish' }));
        const statusMsg = hRes ? `Fish 로컬 연결됨${family ? ` (${family})` : ''} · 보이스 ${voices.length}개` : 'Fish 로컬 응답 없음 · 기본 모델 목록 표시';
        return saveVoiceApiConfig({ discoveredModels: models, discoveredVoices: voices, healthy: Boolean(hRes), statusMsg });
      }
      if (prov === 'fish_cloud') {
        const models = ['s2-pro', 's2.1-pro', 's2.1-pro-free', 'drama-3', 's1'];
        const voices = [];
        if (vcfg.apiKey) {
          try {
            const r = await hostFetch('https://api.fish.audio/model?self=true&page_size=20', { method: 'GET', headers: hdrs });
            if (r.ok) {
              const j = await r.json();
              const arr = Array.isArray(j?.items) ? j.items : (Array.isArray(j) ? j : []);
              for (const x of arr) {
                const id = String(x?._id || x?.id || '').trim();
                if (id) voices.push({ id, label: x?.title ? `${x.title} (${id})` : id, group: 'fish' });
              }
            }
          } catch (_) {}
        }
        return saveVoiceApiConfig({ discoveredModels: models, discoveredVoices: voices, healthy: true, statusMsg: `Fish Cloud 모델 ${models.length}개 · 보이스 ${voices.length}개` });
      }
      // OpenAI compat local / cloud
      const oaHdr = { Authorization: `Bearer ${vcfg.apiKey || 'local'}` };
      const models = prov === 'openai_compat_cloud' ? ['gpt-4o-mini-tts', 'tts-1', 'tts-1-hd'] : ['tts-1'];
      const voices = prov === 'openai_compat_cloud' ? OPENAI_BUILTIN_VOICES.map(v => ({ ...v, group: 'openai' })) : QWEN_BUILTIN_VOICES.map(v => ({ ...v, group: 'qwen' }));
      let healthy = false;
      try {
        const mr = await hostFetch(`${v1Base}/models`, { method: 'GET', headers: oaHdr });
        if (mr.ok) {
          healthy = true;
          const mj = await mr.json().catch(() => null);
          const list = Array.isArray(mj?.data) ? mj.data : (Array.isArray(mj?.models) ? mj.models : []);
          for (const x of list) { const id = String(x?.id || x || '').trim(); if (id && !models.includes(id)) models.push(id); }
        }
      } catch (_) {}
      if (prov === 'openai_compat_local') {
        try {
          const vr = await hostFetch(`${v1Base}/audio/voices`, { method: 'GET', headers: oaHdr });
          if (vr.ok) {
            const vj = await vr.json().catch(() => null);
            const arr = Array.isArray(vj?.voices) ? vj.voices : (Array.isArray(vj) ? vj : []);
            for (const v of arr) { const id = String(v?.id || v?.name || v || '').trim(); if (id && !voices.some(x => x.id === id)) voices.unshift({ id, label: `${id} (서버)`, group: 'qwen' }); }
          }
        } catch (_) {}
      }
      return saveVoiceApiConfig({
        discoveredModels: models,
        discoveredVoices: voices,
        healthy: healthy || prov === 'openai_compat_cloud',
        statusMsg: `${meta.label} · 모델 ${models.length}개 · 보이스 ${voices.length}개`
      });
    };

    const syncDockButtons = () => {
      sdk.ui.updateDockButton?.('read-latest', playbackState.active
        ? {
            icon: '■',
            shortLabel: '정지',
            label: '음성 읽기 정지',
            badge: playbackState.total ? `${playbackState.index}/${playbackState.total}` : '재생 중',
            active: true,
          }
        : {
            icon: '🎙️',
            shortLabel: '읽기',
            label: '최신 응답 읽기',
            badge: '',
            active: false,
          });
    };

    const cleanupAudioPlayer = () => {
      if (currentAudioEl) {
        try { currentAudioEl.pause?.(); currentAudioEl.onended = null; currentAudioEl.onerror = null; } catch (_) {}
        currentAudioEl = null;
      }
      if (currentBlobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(currentBlobUrl); } catch (_) {}
      }
      currentBlobUrl = '';
    };

    const stopPlayback = () => {
      playbackToken += 1;
      try { globalThis?.speechSynthesis?.cancel?.(); } catch (_) {}
      cleanupAudioPlayer();
      playbackState.active = false;
      playbackState.index = 0;
      playbackState.total = 0;
      playbackState.speaker = '';
      syncDockButtons();
      return { ok: true, stopped: true };
    };

    const playAudioBytes = (bytes, mime) => new Promise((resolve) => {
      const AudioCtor = typeof globalThis !== 'undefined' ? globalThis.Audio : null;
      const BlobCtor = typeof globalThis !== 'undefined' ? globalThis.Blob : null;
      if (!AudioCtor || !BlobCtor || typeof URL?.createObjectURL !== 'function') {
        resolve({ played: false, headless: true });
        return;
      }
      cleanupAudioPlayer();
      const blob = new BlobCtor([bytes], { type: mime || 'audio/mpeg' });
      const url = URL.createObjectURL(blob);
      currentBlobUrl = url;
      const audio = new AudioCtor(url);
      currentAudioEl = audio;
      const finish = (played) => {
        if (currentAudioEl === audio) cleanupAudioPlayer();
        resolve({ played });
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      Promise.resolve(audio.play?.()).catch(() => finish(false));
    });

    const speakScript = async (segments = [], scopeId = 'global', turnKey = '') => {
      if (!Array.isArray(segments) || !segments.length) return { ok: false, reason: 'empty_segments' };
      const vcfg = await loadVoiceApiConfig();
      const prov = canonicalProvider(vcfg.provider);
      const token = ++playbackToken;
      playbackState.active = true;
      playbackState.total = segments.length;
      playbackState.turnKey = String(turnKey || '');
      playbackState.error = '';

      if (prov === 'webspeech') {
        const synth = typeof globalThis !== 'undefined' ? globalThis.speechSynthesis : null;
        const Utter = typeof globalThis !== 'undefined' ? globalThis.SpeechSynthesisUtterance : null;
        if (!synth || !Utter) {
          playbackState.active = false;
          syncDockButtons();
          return { ok: false, reason: 'no_tts_runtime' };
        }
        const st = await loadState(scopeId);
        synth.cancel?.();
        let remaining = segments.length;
        syncDockButtons();
        for (let i = 0; i < segments.length; i += 1) {
          const seg = segments[i];
          const u = new Utter(seg.text);
          const prof = st.voices[seg.speaker] || {};
          u.rate = Number(prof.rate || settings().defaultRate || 1.0);
          u.pitch = Number(prof.pitch || 1.0);
          u.onend = () => {
            if (playbackToken !== token) return;
            remaining -= 1;
            playbackState.index = segments.length - remaining;
            if (remaining <= 0) { playbackState.active = false; }
            syncDockButtons();
          };
          synth.speak(u);
        }
        return { ok: true, mode: 'webspeech', queued: segments.length };
      }

      // HTTP TTS sequential queue with lookahead synthesis
      const st = await loadState(scopeId);
      let synthesized = 0;
      let nextPromise = synthesizeSegment(segments[0], { cfg: vcfg, state: st, scopeId });
      for (let i = 0; i < segments.length; i += 1) {
        if (stopped || playbackToken !== token) break;
        playbackState.index = i + 1;
        playbackState.speaker = segments[i].speaker || '';
        syncDockButtons();
        try {
          const curPromise = nextPromise;
          nextPromise = (i + 1 < segments.length)
            ? synthesizeSegment(segments[i + 1], { cfg: vcfg, state: st, scopeId }).catch(() => null)
            : null;
          const res = await curPromise;
          if (!res?.ok || stopped || playbackToken !== token) continue;
          synthesized += 1;
          await playAudioBytes(res.bytes, res.mime);
        } catch (err) {
          playbackState.error = String(err?.message || err);
        }
      }
      if (playbackToken === token) {
        playbackState.active = false;
        syncDockButtons();
      }
      return { ok: synthesized > 0, mode: 'http', provider: prov, synthesized, queued: segments.length, error: playbackState.error };
    };

    const testVoiceApi = async (sampleOpts = {}) => {
      const vcfg = await loadVoiceApiConfig();
      const prov = canonicalProvider(vcfg.provider);
      const text = String(sampleOpts.text || '안녕하세요. LIBRA 보이스 디렉터 음성 연결 테스트입니다.');
      if (prov === 'webspeech') return speakScript([{ speaker: sampleOpts.speaker || 'Character', text }], 'global');
      const res = await synthesizeSegment({ kind: 'dialogue', speaker: sampleOpts.speaker || 'Character', emotion: '보통', text }, { ...sampleOpts, cfg: vcfg });
      if (res?.ok) void playAudioBytes(res.bytes, res.mime);
      return res;
    };

    const listRecentAssistantTurns = async () => {
      const api = getHostApi();
      try {
        const ci = typeof api?.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex() : 0;
        const chi = typeof api?.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex() : 0;
        const chatObj = typeof api?.getChatFromIndex === 'function'
          ? await api.getChatFromIndex(ci, chi)
          : (await api?.getCharacter?.())?.chats?.[0];
        const msgs = Array.isArray(chatObj?.message) ? chatObj.message : [];
        const out = [];
        msgs.forEach((m, idx) => {
          if (String(m?.role || '').toLowerCase() === 'user') return;
          const text = String(m?.data ?? m?.content ?? '');
          if (!text.trim()) return;
          out.push({
            idx,
            turnKey: String(m?.chatId || `msg-${idx}`),
            preview: cleanForSpeech(text).replace(/<\/?(?:i|em)\b[^>]*>/gi, '').replace(/\s+/g, ' ').trim().slice(0, 46),
            text,
          });
        });
        return out.slice(-10);
      } catch (_) {
        return [];
      }
    };

    const readSelectedAssistant = async () => {
      const list = await listRecentAssistantTurns();
      if (!list.length) return null;
      if (selectedTurnIdx >= 0) {
        const hit = list.find(x => x.idx === selectedTurnIdx);
        if (hit) return hit;
      }
      return list[list.length - 1];
    };

    const readLatestTurn = async (opts = {}) => {
      const scopeId = await resolveScope(opts);
      const picked = opts.text
        ? { turnKey: opts.turnKey || `hash-${hashText(opts.text)}`, text: opts.text }
        : await readSelectedAssistant();
      if (!picked || !picked.text) return { ok: false, reason: 'no_assistant_turn' };
      const sc = await directTurn({ scopeId, turnKey: picked.turnKey, text: picked.text, useAI: opts.useAI });
      if (!sc?.segments?.length) return { ok: false, reason: 'empty_script' };
      const playRes = await speakScript(sc.segments, scopeId, sc.turnKey);
      return { ...playRes, turnKey: sc.turnKey, segments: sc.segments.length };
    };

    const resolveShownScript = (st, turns) => {
      if (!turns.length) {
        const fallback = lastScript || (st.order.length ? st.scripts[st.order[st.order.length - 1]] : null);
        return { turn: null, isLatest: false, script: fallback || null, stale: false };
      }
      const turn = (selectedTurnIdx >= 0 && turns.find(t => t.idx === selectedTurnIdx)) || turns[turns.length - 1];
      const isLatest = turn === turns[turns.length - 1];
      const cached = st.scripts[turn.turnKey] || null;
      if (!cached) return { turn, isLatest, script: null, stale: false };
      if (cached.textHash !== hashText(turn.text)) return { turn, isLatest, script: null, stale: true };
      return { turn, isLatest, script: cached, stale: false };
    };

    // Register quick controls onto LIBRA's Unified Book Floating Bar & Launchpad
    unregisterBarBtn = sdk.ui.registerDockButton?.({
      id: 'read-latest',
      placement: 'bar',
      icon: '🎙️',
      shortLabel: '읽기',
      label: '최신 응답 읽기',
      category: '미디어',
      order: 15,
      title: '보이스 디렉터로 최신 AI 응답 읽기/정지',
      onClick: async () => {
        if (playbackState.active) return stopPlayback();
        return readLatestTurn();
      }
    });
    unregisterLaunchBtn = sdk.ui.registerDockButton?.({
      id: 'open-studio',
      placement: 'launchpad',
      icon: '🎭',
      label: '보이스 디렉터 스튜디오',
      category: '미디어',
      order: 16,
      onClick: () => sdk.ui.openApp(PLUGIN_ID, {})
    });

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Voice Director TTS',
      subtitle: '대본 분석(LIBRA AI) + RisuStand 보이스 API(Fish / OpenAI / Qwen3 / Web Speech)',
      settingsPage: true,
      icon: '🎙️',
      accent: '#f472b6',
      order: 65,
      getBadge: async (ctx = {}) => {
        const st = await loadState(await resolveScope(ctx));
        return playbackState.active ? `재생 중 (${playbackState.index}/${playbackState.total})` : `대본 ${Object.keys(st.scripts).length}`;
      },
      render: async (ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        const cfg = settings();
        const vcfg = await loadVoiceApiConfig();
        const spec = resolveSpeechModelSpec(vcfg);
        const provMeta = TTS_PROVIDER_META[vcfg.provider] || TTS_PROVIDER_META.webspeech;
        const st = await loadState(scopeId);
        const cast = await getCast({ scopeId });
        const recentTurns = await listRecentAssistantTurns();
        const shown = resolveShownScript(st, recentTurns);
        const activeTurnIdx = shown.turn ? shown.turn.idx : -1;
        const script = shown.script;
        const turnName = shown.turn ? (shown.isLatest ? '최신 응답' : `응답 #${shown.turn.idx + 1}`) : '';
        const scriptLabel = script
          ? `<div class="ext-app-sub" style="margin:0 2px">${shown.turn ? `${escHtml(turnName)}의 대본` : '최근 분석한 대본'} · ${script.segments.length}줄 · ${script.directedBy === 'ai' ? 'AI가 화자를 정함' : '규칙으로 화자를 정함'}</div>`
          : '';
        const emptyHtml = !shown.turn
          ? '<div class="ext-app-card">아직 분석된 대본이 없습니다. 채팅에 AI 응답이 생기면 여기서 골라 분석할 수 있습니다.</div>'
          : shown.stale
            ? `<div class="ext-app-card">분석한 뒤 내용이 바뀐 응답입니다. '선택 턴 분석'을 눌러 다시 분석하세요.</div>`
            : `<div class="ext-app-card">아직 분석하지 않은 응답입니다. '선택 턴 분석'을 누르면 대사·속마음·서술로 나누고 화자와 감정을 붙입니다.</div>`;

        const scriptHtml = `<div class="vd-wrap">
          <div class="ext-app-card">
            <h4 style="margin:0 0 8px">🎙️ AI 응답 대본 변환 · 재생</h4>
            <div class="vd-row" style="justify-content:space-between">
              <select class="ext-app-select" data-ext-change="vd-select-turn" style="flex:1;min-width:180px">
                ${recentTurns.length
                  ? recentTurns.slice().reverse().map((t, revIdx) => `<option value="${t.idx}"${t.idx === activeTurnIdx ? ' selected' : ''}>${revIdx === 0 ? '[최신] ' : `[#${t.idx + 1}] `}${escHtml(t.preview || t.turnKey)}</option>`).join('')
                  : '<option value="-1">표시할 AI 응답이 없습니다</option>'}
              </select>
              <div class="vd-row">
                <button type="button" class="ext-app-btn primary" data-ext-action="vd-direct-latest">선택 턴 분석</button>
                ${script ? '<button type="button" class="ext-app-btn" data-ext-action="vd-play">▶ 재생</button><button type="button" class="ext-app-btn" data-ext-action="vd-stop">■ 정지</button>' : ''}
              </div>
            </div>
          </div>
          ${scriptLabel}
          ${script ? script.segments.map(seg => `<div class="vd-seg is-${escHtml(seg.kind)}" data-ext-form="vd-seg-${seg.index}">
            <div class="vd-head"><span>${escHtml(speakerLabel(seg.speaker))} · ${escHtml(kindLabel(seg.kind))} · ${escHtml(emotionLabel(seg.emotion))}${seg.toneTag ? ` <span class="vd-pill is-tag">[${escHtml(seg.toneTag)}]</span>` : ''}</span><button type="button" class="ext-app-btn vd-play1" data-ext-action="vd-play-seg" data-turn-key="${escHtml(script.turnKey)}" data-index="${seg.index}" title="이 줄만 듣기" aria-label="이 줄만 듣기">▶</button></div>
            <div style="margin-bottom:6px">${escHtml(seg.text)}</div>
            <div class="vd-row">
              <input class="ext-app-input" name="speaker" value="${escHtml(seg.speaker === 'Narrator' ? '해설' : seg.speaker)}" placeholder="화자" style="width:120px;padding:4px 8px;font-size:12px">
              <input class="ext-app-input" name="emotion" value="${escHtml(emotionLabel(seg.emotion))}" placeholder="감정·톤" style="width:110px;padding:4px 8px;font-size:12px">
              <input class="ext-app-input" name="toneTag" value="${escHtml(seg.toneTag || '')}" placeholder="발성 태그" style="width:110px;padding:4px 8px;font-size:12px">
              <button type="button" class="ext-app-btn" data-ext-action="vd-edit-seg" data-turn-key="${escHtml(script.turnKey)}" data-index="${seg.index}">적용</button>
            </div>
          </div>`).join('') : emptyHtml}
        </div>`;

        const voiceOptions = [
          ...(vcfg.discoveredVoices || []),
          ...(spec.voiceGroup === 'openai' ? OPENAI_BUILTIN_VOICES : []),
          ...(spec.voiceGroup === 'qwen' ? QWEN_BUILTIN_VOICES : []),
        ];
        const voicesHtml = `<div class="vd-wrap">
          <div class="vd-engine">읽기 엔진: ${escHtml(provMeta.label)} · 모델 ${escHtml(vcfg.model || '내장')} · 바꾸려면 <b>🔌 보이스 API 설정</b> 탭이나 ⚙ 설정을 누르세요.</div>
          <datalist id="vd-voice-list">${voiceOptions.map(v => `<option value="${escHtml(v.id)}">${escHtml(v.label || v.id)}</option>`).join('')}</datalist>
          ${cast.map((sp) => {
            const prof = st.voices[sp] || { voiceName: '', rate: 1.0, pitch: 1.0 };
            return `<div class="ext-app-card" data-ext-form="vd-v-${escHtml(sp)}">
              <h4>🎭 ${escHtml(sp === 'Narrator' ? '해설 (Narrator)' : speakerLabel(sp))}</h4>
              <div class="vd-row">
                <input class="ext-app-input" name="voiceName" list="vd-voice-list" value="${escHtml(prof.voiceName)}" placeholder="음성 ID / reference_id / 이름" style="flex:1;min-width:160px">
                <label style="font-size:12px;color:#9aa2b3">속도 <input class="ext-app-input" type="number" name="rate" value="${escHtml(prof.rate)}" step="0.1" min="0.5" max="2.0" style="width:74px"></label>
                <label style="font-size:12px;color:#9aa2b3">피치 <input class="ext-app-input" type="number" name="pitch" value="${escHtml(prof.pitch ?? 1.0)}" step="0.1" min="0.5" max="2.0" style="width:74px"></label>
                <button type="button" class="ext-app-btn" data-ext-action="vd-test-voice" data-speaker="${escHtml(sp)}">🔊 시범 듣기</button>
                <button type="button" class="ext-app-btn primary" data-ext-action="vd-save-voice" data-speaker="${escHtml(sp)}">저장</button>
              </div>
            </div>`;
          }).join('')}
        </div>`;

        const keyMask = vcfg.apiKey ? `설정됨 (••••${vcfg.apiKey.slice(-4)})` : '미설정';
        const apiHtml = `<div class="vd-wrap">
          <div class="ext-app-card">
            <h4>⚡ RisuStand 보이스 프리셋 빠른 적용</h4>
            <div class="vd-row">
              ${ENDPOINT_PRESETS.map(p => `<button type="button" class="ext-app-btn vd-preset${vcfg.provider === p.provider && vcfg.apiUrl === p.apiUrl ? ' primary' : ''}" data-ext-action="vd-apply-preset" data-preset="${escHtml(p.id)}">${escHtml(p.label)}</button>`).join('')}
            </div>
          </div>
          <div class="ext-app-card" data-ext-form="vd-api-form">
            <h4>🔌 보이스 TTS API 설정 <span class="ext-app-sub" style="font-weight:400">(대본 LLM은 LIBRA 본체 연결을 씁니다)</span></h4>
            <div class="vd-grid">
              <label class="vd-field">TTS 제공자
                <select class="ext-app-select" name="f_provider">
                  ${Object.entries(TTS_PROVIDER_META).map(([k, m]) => `<option value="${escHtml(k)}"${vcfg.provider === k ? ' selected' : ''}>${escHtml(m.label)}</option>`).join('')}
                </select>
              </label>
              <label class="vd-field">엔드포인트 URL
                <input class="ext-app-input" name="f_apiUrl" value="${escHtml(vcfg.apiUrl || provMeta.apiUrl)}" placeholder="http://127.0.0.1:8080/v1/tts">
              </label>
              <label class="vd-field">보이스 API 키 (${escHtml(keyMask)})
                <input class="ext-app-input" type="password" name="f_apiKey" value="" placeholder="변경 시에만 입력 (로컬 서버는 비워둠)">
              </label>
              <label class="vd-field">TTS 모델 이름
                <input class="ext-app-input" name="f_model" value="${escHtml(vcfg.model || provMeta.model || '')}" placeholder="s2-pro / tts-1 / gpt-4o-mini-tts">
              </label>
              <label class="vd-field">오디오 포맷
                <select class="ext-app-select" name="f_format">
                  ${['mp3', 'wav', 'opus'].map(f => `<option value="${f}"${vcfg.format === f ? ' selected' : ''}>${f.toUpperCase()}</option>`).join('')}
                </select>
              </label>
              <label class="vd-field">Fish 발성 태그 형식
                <select class="ext-app-select" name="f_fishTagStyle">
                  <option value="brackets"${vcfg.fishTagStyle === 'brackets' ? ' selected' : ''}>[대괄호] Fish S2</option>
                  <option value="parens"${vcfg.fishTagStyle === 'parens' ? ' selected' : ''}>(소괄호) Fish S1</option>
                  <option value="none"${vcfg.fishTagStyle === 'none' ? ' selected' : ''}>태그 삽입 안 함</option>
                </select>
              </label>
              <label class="vd-field">Temperature
                <input class="ext-app-input" type="number" step="0.05" min="0.1" max="1.2" name="f_temperature" value="${escHtml(vcfg.temperature)}">
              </label>
              <label class="vd-field">Top-P
                <input class="ext-app-input" type="number" step="0.05" min="0.1" max="1.0" name="f_topP" value="${escHtml(vcfg.topP)}">
              </label>
            </div>
            <label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12.5px">
              <input type="checkbox" name="f_autoReadOnNewTurn"${vcfg.autoReadOnNewTurn ? ' checked' : ''}> 새 AI 응답이 요약되면 자동으로 읽기 시작
            </label>
            <div class="vd-row" style="margin-top:12px">
              <button type="button" class="ext-app-btn primary" data-ext-action="vd-save-api">💾 보이스 API 저장</button>
              <button type="button" class="ext-app-btn" data-ext-action="vd-discover">🔍 모델·보이스 불러오기</button>
              <button type="button" class="ext-app-btn" data-ext-action="vd-test-api">🔊 연결 테스트</button>
            </div>
            ${vcfg.statusMsg ? `<div class="vd-status" style="margin-top:10px">${escHtml(vcfg.statusMsg)}</div>` : ''}
          </div>
        </div>`;

        return {
          headerBadges: [`엔진 ${provMeta.kind === 'webspeech' ? 'Web Speech' : vcfg.provider}`, `출연진 ${cast.length}명`, `캐시 ${Object.keys(st.scripts).length}건`],
          tabs: [
            { id: 'script', label: '🎙️ 대본 분석 · 재생', html: `<style>${VD_CSS}</style>${scriptHtml}` },
            { id: 'voices', label: '🎭 화자 보이스 배정', html: `<style>${VD_CSS}</style>${voicesHtml}` },
            { id: 'api', label: '🔌 보이스 API 설정', html: `<style>${VD_CSS}</style>${apiHtml}` },
          ],
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        if (action === 'vd-select-turn') {
          const idx = Number(payload.value);
          selectedTurnIdx = Number.isFinite(idx) ? idx : -1;
          return { ok: true };
        }
        if (action === 'vd-direct-latest') {
          const picked = await readSelectedAssistant();
          if (!picked || !picked.text) return { ok: false, refresh: false, toast: '분석할 AI 응답이 없습니다.' };
          const sc = await directTurn({ scopeId, turnKey: picked.turnKey, text: picked.text });
          if (sc.cached) return { ok: true, toast: '이미 분석한 대본을 불러왔습니다.' };
          return { ok: true, toast: `🎙️ 대본 ${sc.segments.length}줄로 나눴습니다 (${sc.directedBy === 'ai' ? 'AI가 화자를 정함' : '규칙으로 화자를 정함'})` };
        }
        if (action === 'vd-edit-seg') {
          const st = await loadState(scopeId);
          const tk = String(payload.turnKey || lastScript?.turnKey || '');
          const sc = st.scripts[tk] || lastScript;
          const idx = Number(payload.index);
          const seg = sc?.segments?.find(s => s.index === idx);
          if (!seg) return { ok: false, refresh: false, toast: '이 줄을 찾지 못했습니다.' };
          if (payload.speaker !== undefined) {
            const sp = String(payload.speaker || seg.speaker).trim() || seg.speaker;
            seg.speaker = sp === '해설' ? 'Narrator' : sp;
          }
          if (payload.emotion !== undefined) seg.emotion = String(payload.emotion || seg.emotion).trim() || seg.emotion;
          if (payload.toneTag !== undefined) seg.toneTag = String(payload.toneTag || '').trim();
          if (st.scripts[tk]) await saveState(scopeId, st);
          if (lastScript && lastScript.turnKey === tk) lastScript = sc;
          return { ok: true, toast: '🎭 이 줄의 화자·감정을 고쳤습니다.' };
        }
        if (action === 'vd-play') {
          const shown = resolveShownScript(await loadState(scopeId), await listRecentAssistantTurns());
          if (!shown.script) return { ok: false, refresh: false, toast: '먼저 선택한 턴을 분석하세요.' };
          const r = await speakScript(shown.script.segments, scopeId, shown.script.turnKey);
          return r.ok ? { ok: true, toast: `▶ ${r.queued}개 재생 (${r.mode === 'http' ? r.provider : 'Web Speech'})` } : { ok: false, refresh: false, toast: r.error || '현재 환경에서 TTS를 재생할 수 없습니다.' };
        }
        if (action === 'vd-play-seg') {
          const st = await loadState(scopeId);
          const sc = st.scripts[String(payload.turnKey || '')];
          const seg = sc?.segments?.find(x => x.index === Number(payload.index));
          if (!seg) return { ok: false, refresh: false, toast: '이 줄을 찾지 못했습니다. 다시 분석해 주세요.' };
          stopPlayback();
          const r = await speakScript([seg], scopeId, sc.turnKey);
          return { ok: r.ok, refresh: false, toast: r.ok ? `▶ ${speakerLabel(seg.speaker)}의 한 줄을 읽습니다.` : '현재 환경에서 TTS를 재생할 수 없습니다.' };
        }
        if (action === 'vd-stop') {
          stopPlayback();
          return { ok: true, toast: '■ 정지했습니다.' };
        }
        if (action === 'vd-test-voice') {
          const sp = String(payload.speaker || 'Character');
          const r = await testVoiceApi({ speaker: sp, text: `안녕하세요, ${sp}의 음성 테스트입니다.` });
          return r.ok ? { ok: true, refresh: false, toast: `🔊 ${sp} 시범 재생` } : { ok: false, refresh: false, toast: r?.reason || '현재 환경에서 TTS를 재생할 수 없습니다.' };
        }
        if (action === 'vd-save-voice') {
          await setVoiceProfile(payload.speaker, { voiceName: payload.voiceName, rate: payload.rate, pitch: payload.pitch }, { scopeId });
          return { ok: true, toast: `🎭 ${payload.speaker} 보이스 저장됨` };
        }
        if (action === 'vd-apply-preset') {
          const preset = ENDPOINT_PRESETS.find(p => p.id === payload.preset);
          if (!preset) return { ok: false, refresh: false };
          await saveVoiceApiConfig({ provider: preset.provider, apiUrl: preset.apiUrl, model: preset.model, fishTagStyle: preset.fishTagStyle, statusMsg: `프리셋 적용됨: ${preset.label}` });
          return { ok: true, toast: `⚡ ${preset.label} 적용됨` };
        }
        if (action === 'vd-save-api') {
          const patch = {
            provider: payload.f_provider,
            apiUrl: payload.f_apiUrl,
            model: payload.f_model,
            format: payload.f_format,
            fishTagStyle: payload.f_fishTagStyle,
            temperature: payload.f_temperature,
            topP: payload.f_topP,
            autoReadOnNewTurn: Boolean(payload.f_autoReadOnNewTurn),
            statusMsg: '보이스 API 설정을 저장했습니다.'
          };
          if (String(payload.f_apiKey || '').trim()) patch.apiKey = String(payload.f_apiKey).trim();
          await saveVoiceApiConfig(patch);
          return { ok: true, toast: '💾 보이스 API 설정 저장됨' };
        }
        if (action === 'vd-discover') {
          const next = await discoverModelsAndVoices();
          return { ok: true, toast: next.statusMsg || '모델·보이스 탐색 완료' };
        }
        if (action === 'vd-test-api') {
          try {
            const res = await testVoiceApi({});
            return res?.ok ? { ok: true, toast: `🔊 연결 성공 (${res.mime || 'audio'})` } : { ok: false, refresh: false, toast: 'TTS 재생/응답 확인 필요' };
          } catch (err) {
            return { ok: false, refresh: false, toast: `오류: ${err?.message || err}` };
          }
        }
        if (action === 'vd-save-tts-cfg') {
          await saveVoiceApiConfig({
            provider: payload.provider === 'openai' ? 'openai_compat_cloud' : payload.provider,
            apiUrl: String(payload.ttsEndpoint || ''),
            model: String(payload.ttsModel || 's2-pro'),
          });
          return { ok: true, toast: '⚙ TTS 엔진 설정 저장됨' };
        }
        return { ok: false, refresh: false };
      },
    });

    const selfCheck = () => ({ ok: !stopped, pluginId: PLUGIN_ID, version: PLUGIN_VERSION, checks: { ready: true, playbackActive: playbackState.active } });
    const apiPublic = Object.freeze({
      cleanForSpeech,
      segmentTurnText,
      normalizeTtsEndpointUrl,
      resolveSpeechModelSpec,
      sanitizeModelToneTag,
      formatFishTaggedText,
      detectAudioMimeFromBytes,
      isLikelyJsonOrHtmlError,
      ENDPOINT_PRESETS,
      OPENAI_BUILTIN_VOICES,
      QWEN_BUILTIN_VOICES,
      directTurn,
      getCast,
      setVoiceProfile,
      getVoiceApiConfig: async () => {
        const c = await loadVoiceApiConfig();
        return { ...c, apiKey: c.apiKey ? `••••${c.apiKey.slice(-4)}` : '', hasApiKey: Boolean(c.apiKey) };
      },
      setVoiceApiConfig: (patch = {}) => saveVoiceApiConfig(patch),
      discoverModelsAndVoices,
      synthesizeSegment,
      testVoiceApi,
      playSegments: (segs, opts = {}) => speakScript(segs, opts.scopeId || 'global', opts.turnKey || ''),
      readLatestTurn,
      stopPlayback,
      getPlaybackState: () => ({ ...playbackState }),
      getCachedScript: async (turnKey, opts = {}) => {
        const st = await loadState(await resolveScope(opts));
        return st.scripts[String(turnKey)] || null;
      },
      getState: (opts = {}) => resolveScope(opts).then(loadState),
      selfCheck,
    });
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_VoiceDirectorAPI = apiPublic;

    const cleanup = () => {
      stopped = true;
      stopPlayback();
      audioCache.clear();
      audioOrder.length = 0;
      audioTotalBytes = 0;
      try { unregisterBarBtn?.(); unregisterLaunchBtn?.(); } catch (_) {}
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_VoiceDirectorAPI === apiPublic) {
        try { delete globalThis.LIBRA_VoiceDirectorAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async onTurnAnalyzed() {
        const vcfg = await loadVoiceApiConfig();
        if (vcfg.autoReadOnNewTurn && settings().enabled !== false && !stopped && !playbackState.active) {
          void readLatestTurn({}).catch(() => {});
        }
      },
      selfCheck,
      cleanup
    };
  };

  LibraLink.define(manifest, factory, { pluginName: 'libra_voice_director' });
})();
