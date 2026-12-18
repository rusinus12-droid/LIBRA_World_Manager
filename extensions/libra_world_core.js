//@name libra_world_core
//@display-name LIBRA World Core
//@author rusinus12-droid
//@api 3.0
//@version 2.7.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_world_core.js
//@allowed-ipc libra_world_manager

// Copyright (c) 2026 rusinus12-droid · LIBRA 라이선스 1.0
// 원작자의 명시적 허가 없는 리버스 엔지니어링 · 분석 · 개조 · 재배포를 금지합니다.
// 전문: https://github.com/rusinus12-droid/LIBRA_World_Manager/blob/main/LICENSE.txt

(() => {
  'use strict';

  // <libra-link-sdk version="1.6.0">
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
      const SDK_CONFIG = Object.freeze({
          CORE_PLUGIN: 'libra_world_manager',
          CHANNEL: 'libra-link',
          PROTOCOL: 1,
          STORAGE_PREFIX: 'libra:ext:v2:',
          HOOK_NAMES: Object.freeze(['contributePrompt', 'onTurnAnalyzed', 'onEpisodeConsolidated', 'onChatCopied', 'onChatBranched', 'onColdStart', 'onReanalyze', 'onTurnReverted', 'onSelfCheck', 'onSettingsChanged', 'selfCheck']),
          LIFECYCLE_HOOKS: Object.freeze({
              'chat-copied': 'onChatCopied',
              'chat-branched': 'onChatBranched',
              'cold-start': 'onColdStart',
              reanalyze: 'onReanalyze',
              'turn-reverted': 'onTurnReverted',
              'self-check': 'onSelfCheck'
          }),
          PERM_DENY_TTL_MS: Math.floor(2.9 * 24 * 60 * 60 * 1000),
          DEFAULT_REQUEST_TIMEOUT_MS: 8000,
          QUEUE_WAIT_TIMEOUT_MS: 20000,
          LLM_TIMEOUT_MIN_MS: 30000,
          LLM_TIMEOUT_MAX_MS: 180000,
          MEMORY_READ_TIMEOUT_MS: 15000,
          MEMORY_SEARCH_TIMEOUT_MS: 20000,
          EMBED_TIMEOUT_MS: 60000,
          EMBED_MANY_TIMEOUT_MS: 120000,
          DOCK_REQUEST_TIMEOUT_MS: 4000,
          LOG_REQUEST_TIMEOUT_MS: 3000,
          TOAST_DURATION_MS: 2600,
          Z_LAYERS: Object.freeze({ appOverlay: 10020, confirmDialog: 4 }),
          REPO: Object.freeze({
              owner: 'rusinus12-droid',
              name: 'LIBRA_World_Manager',
              branch: 'main',
              url: 'https://github.com/rusinus12-droid/LIBRA_World_Manager'
          })
      });
      const CORE_PLUGIN = SDK_CONFIG.CORE_PLUGIN;
      const CHANNEL = SDK_CONFIG.CHANNEL;
      const PROTOCOL = SDK_CONFIG.PROTOCOL;
      const STORAGE_PREFIX = SDK_CONFIG.STORAGE_PREFIX;
      const HOOK_NAMES = SDK_CONFIG.HOOK_NAMES;
      const LIFECYCLE_HOOKS = SDK_CONFIG.LIFECYCLE_HOOKS;
      const PERM_DENY_TTL_MS = SDK_CONFIG.PERM_DENY_TTL_MS;
      const PERM_META = Object.freeze({
          db: Object.freeze({ label: 'DB 읽기', reason: '채팅·캐릭터·페르소나 정보 조회' }),
          dbWrite: Object.freeze({ label: 'DB 쓰기', reason: '채팅·캐릭터 복구 및 데이터 저장' }),
          mainDom: Object.freeze({ label: '호스트 화면(DOM)', reason: 'RisuAI 화면 테마·UI 적용' }),
          replacer: Object.freeze({ label: '요청/응답 훅', reason: '응답 감시·자동 스냅샷 처리' }),
          sendChat: Object.freeze({ label: '채팅 전송', reason: '작성한 입력을 채팅창으로 바로 전송' }),
          inlay: Object.freeze({ label: '인레이 읽기', reason: '채팅 내 이미지·인레이 렌더링' }),
          fetchLogs: Object.freeze({ label: 'fetch 로그', reason: 'LLM 호출 로그 조회' })
      });
      const normalizePermissions = (raw) => {
          const list = Array.isArray(raw) ? raw : [];
          const seen = new Set();
          const out = [];
          for (const item of list) {
              const id = String(typeof item === 'string' ? item : (item?.id || '')).trim();
              if (!id || seen.has(id)) continue;
              seen.add(id);
              const fallback = PERM_META[id] || { label: id, reason: '' };
              out.push(Object.freeze({
                  id,
                  label: String((typeof item === 'object' ? item?.label : '') || fallback.label || id).trim(),
                  reason: String((typeof item === 'object' ? item?.reason : '') || fallback.reason || '').trim()
              }));
          }
          return Object.freeze(out);
      };
      /*<app-shell-css>*/const APP_SHELL_CSS = `@import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css');
  @import url('https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600;700&display=swap');
  :root,.libra-ext-app-overlay{--lb-bg:#0a0c11;--lb-panel:#11141b;--lb-panel2:#161a23;--lb-raise:#1b202b;--lb-field:#0c0f15;--lb-line:#232836;--lb-line2:#2e3545;--lb-line3:#3b4356;
  --lb-text:#e8eaf0;--lb-muted:#9aa2b3;--lb-dim:#7c859a;
  --lb-gold:#d9b26a;--lb-gold2:#c3974a;--lb-gold3:#f0d397;--lb-ink:#1b1408;--lb-gold-grad:linear-gradient(180deg,#e6c27e,#c99c4f);
  --lb-blue:#86a3ff;--lb-ok:#49d29b;--lb-warn:#f1c25b;--lb-bad:#f37c7c;
  --lb-leather:#1c1410;--lb-vellum:#f5eedc;--lb-sepia:#2b2118;--lb-oxblood:#a82b33;
  --lb-font:'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,system-ui,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR','Segoe UI',Roboto,sans-serif;
  --lb-serif:'Noto Serif KR','Nanum Myeongjo',AppleMyungjo,Batang,Georgia,serif;
  --lb-mono:ui-monospace,'SF Mono','Cascadia Code',D2Coding,Menlo,Consolas,monospace;
  --lb-fs-cap:11px;--lb-fs-xs:12px;--lb-fs-sm:13px;--lb-fs-md:14px;--lb-fs-lg:15px;--lb-fs-xl:18px;--lb-fs-2xl:20px;--lb-fs-3xl:24px;--lb-fs-4xl:28px;
  --lb-lh:1.6;--lb-lh-tight:1.3;--lb-track-title:-.02em;
  --lb-r-sm:8px;--lb-r-md:10px;--lb-r:14px;--lb-r-xl:18px;--lb-shadow:0 24px 70px rgba(0,0,0,.55);}
  .libra-ext-app-overlay{position:fixed;inset:0;z-index:10020;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,12,.80);contain:layout style;font:var(--lb-fs-md)/var(--lb-lh) var(--lb-font);word-break:keep-all;overflow-wrap:break-word;color:var(--lb-text);-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;text-size-adjust:100%}
  .libra-ext-app-overlay *{box-sizing:border-box}
  .libra-ext-app-overlay :is(button,a,summary,[tabindex]):focus-visible{outline:2px solid var(--ext-accent,var(--lb-gold));outline-offset:2px}
  .ext-app-win{--ext-accent:var(--lb-gold);width:min(1080px,100%);height:min(860px,100%);display:flex;flex-direction:column;background:var(--lb-panel);border:1px solid var(--lb-line2);border-radius:var(--lb-r-xl);overflow:hidden;contain:layout style;box-shadow:var(--lb-shadow)}
  .ext-app-hdr{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;padding:14px 18px;border-bottom:1px solid var(--lb-line);background:linear-gradient(90deg,color-mix(in srgb,var(--ext-accent) 14%,transparent),transparent 60%)}
  .ext-app-titlewrap{display:flex;align-items:center;gap:12px;min-width:0}
  .ext-app-icon{flex:none;width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-size:var(--lb-fs-2xl);background:var(--lb-panel2);border:1px solid var(--lb-line2)}
  .ext-app-title{font-family:var(--lb-serif);font-weight:700;font-size:var(--lb-fs-xl);line-height:var(--lb-lh-tight);letter-spacing:var(--lb-track-title)}.ext-app-sub{font-size:var(--lb-fs-xs);color:var(--lb-muted)}
  .ext-app-hdr-actions{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
  .ext-app-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 11px;border-radius:var(--lb-r-sm);line-height:1.35;border:1px solid var(--lb-line2);background:var(--lb-panel2);color:var(--lb-text);font:inherit;font-size:var(--lb-fs-sm);cursor:pointer}
  .ext-app-btn:hover{background:var(--lb-raise)}.ext-app-btn.primary{background:var(--ext-accent);border-color:transparent;color:var(--lb-ink);font-weight:700}
  .ext-app-btn.is-active{border-color:var(--ext-accent);color:var(--ext-accent);background:color-mix(in srgb,var(--ext-accent) 12%,var(--lb-panel2))}
  .ext-app-badges{display:flex;flex-wrap:wrap;gap:6px;padding:10px 18px 0}
  .ext-app-badge{padding:2px 9px;border-radius:999px;font-size:var(--lb-fs-xs);border:1px solid var(--lb-line2);color:var(--lb-muted)}
  .ext-app-tabs{display:flex;gap:4px;flex:none;padding:10px 14px 0;border-bottom:1px solid var(--lb-line);overflow-x:auto;scrollbar-width:none}.ext-app-tabs::-webkit-scrollbar{display:none}
  .ext-app-tab{appearance:none;padding:8px 13px;border:0;border-radius:9px 9px 0 0;background:transparent;color:var(--lb-muted);font:inherit;font-size:var(--lb-fs-sm);cursor:pointer;white-space:nowrap}
  .ext-app-tab.is-active{color:var(--lb-text);box-shadow:inset 0 -2px 0 var(--ext-accent)}
  .ext-app-body{flex:1;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:18px;min-height:0}
  .ext-app-body.is-flush{padding:0;overflow:hidden;display:flex}
  .ext-app-footer{padding:10px 18px;border-top:1px solid var(--lb-line);font-size:var(--lb-fs-xs);color:var(--lb-muted)}
  .ext-app-card{background:var(--lb-panel2);border:1px solid var(--lb-line);border-radius:13px;padding:14px;margin-bottom:12px}
  .ext-app-card h4{margin:0 0 10px;font-size:var(--lb-fs-md);font-weight:600}
  .ext-app-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px}
  .ext-app-kpi{background:var(--lb-panel2);border:1px solid var(--lb-line);border-radius:12px;padding:12px}
  .ext-app-kpi-label{font-size:var(--lb-fs-xs);color:var(--lb-dim)}.ext-app-kpi-val{font-size:var(--lb-fs-2xl);font-weight:700;margin-top:2px;letter-spacing:var(--lb-track-title);font-variant-numeric:tabular-nums}
  .ext-app-row{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px dashed var(--lb-line);font-size:var(--lb-fs-sm)}.ext-app-row:last-child{border-bottom:0}.ext-app-row>span:last-child{color:var(--lb-muted);text-align:right}
  .ext-app-input,.ext-app-select{width:100%;min-width:0;padding:8px 11px;border-radius:var(--lb-r-sm);border:1px solid var(--lb-line2);background:var(--lb-field);color:var(--lb-text);font:inherit;font-size:var(--lb-fs-sm);outline:none}
  .ext-app-input:focus,.ext-app-select:focus{border-color:var(--ext-accent)}
  .ext-app-btn-primary{background:var(--ext-accent);border-color:transparent;color:var(--lb-ink);font-weight:700}
  .ext-app-body .ext-app-sub{font-size:var(--lb-fs-sm);color:var(--lb-muted)}
  .ext-gauge{--pct:0%;--tone:var(--ext-accent);margin:10px 0}
  .ext-gauge-top{display:flex;align-items:center;gap:7px;margin-bottom:6px;font-size:var(--lb-fs-sm);min-height:20px}
  .ext-gauge-name{color:#aab2c3;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ext-gauge-spacer{flex:1}
  .ext-gauge-state{flex:none;padding:1px 8px;border-radius:999px;font-weight:700;font-size:var(--lb-fs-xs);color:var(--tone);background:color-mix(in srgb,var(--tone) 15%,transparent);border:1px solid color-mix(in srgb,var(--tone) 42%,transparent)}
  .ext-gauge-num{flex:none;font-variant-numeric:tabular-nums;font-weight:600;color:var(--lb-text);min-width:34px;text-align:right}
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
  .ext-gauge-ends{display:flex;justify-content:space-between;margin-top:4px;font-size:var(--lb-fs-cap);color:var(--lb-dim)}
  .ext-gauge-sub{margin-top:4px;font-size:var(--lb-fs-xs);color:var(--lb-dim)}
  .ext-app-live{margin:10px 18px 0;padding:9px 12px 10px;border:1px solid #2a3142;border-radius:12px;background:#0e1219;font-size:var(--lb-fs-sm)}
  .ext-app-live:empty{display:none}
  .ext-app-live.is-run{border-color:color-mix(in srgb,var(--ext-accent) 55%,#2a3142);background:color-mix(in srgb,var(--ext-accent) 7%,#0e1219)}
  .ext-live-hd{display:flex;align-items:center;gap:8px;margin-bottom:4px}
  .ext-live-label{font-weight:700;color:#d5dae4}
  .ext-live-count{padding:0 8px;border-radius:999px;font-size:var(--lb-fs-cap);color:var(--lb-muted);border:1px solid var(--lb-line2)}
  .ext-live-count.is-run{color:var(--ext-accent);border-color:color-mix(in srgb,var(--ext-accent) 55%,transparent)}
  .ext-live-apply{margin-left:auto;padding:3px 10px;font-size:var(--lb-fs-xs)}
  .ext-live-row{display:grid;grid-template-columns:16px minmax(0,auto) minmax(0,1fr) auto;align-items:center;gap:8px;padding:3px 0}
  .ext-live-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ext-live-state{color:#8a93a6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ext-live-time{color:#8a93a6;font-variant-numeric:tabular-nums;white-space:nowrap}
  .ext-live-row.is-ok .ext-live-ico{color:#4ade80}.ext-live-row.is-err .ext-live-ico{color:#f87171}.ext-live-row.is-err .ext-live-state{color:#fca5a5}
  .ext-live-row.is-ok,.ext-live-row.is-err{opacity:.85}
  .ext-live-dot{width:9px;height:9px;margin-left:3px;border-radius:50%;background:var(--ext-accent);animation:ext-live-pulse 1.2s ease-in-out infinite}
  .ext-live-bar{position:relative;height:3px;margin:2px 0 5px 24px;border-radius:3px;background:#1d2230;overflow:hidden}
  .ext-live-bar i{position:absolute;top:0;bottom:0;left:0;width:34%;border-radius:3px;background:var(--ext-accent);will-change:transform;animation:ext-live-slide 1.4s ease-in-out infinite}
  @keyframes ext-live-pulse{0%,100%{opacity:.35;transform:scale(.8)}50%{opacity:1;transform:scale(1)}}
  @keyframes ext-live-slide{0%{transform:translateX(-110%)}100%{transform:translateX(300%)}}
  @media (prefers-reduced-motion:reduce){.ext-live-dot,.ext-live-bar i{animation:none}.ext-live-bar i{transform:none;width:100%;opacity:.5}}
  .ext-app-toast{position:absolute;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));max-width:calc(100% - 32px);transform:translateX(-50%);padding:8px 14px;border-radius:10px;background:#1d2230;border:1px solid var(--lb-line2);font-size:var(--lb-fs-sm);opacity:0;transition:opacity .2s;pointer-events:none}
  .ext-app-toast.is-on{opacity:1}
  .ext-app-btn.danger{color:#f3a7a7;border-color:#5b2d35}.ext-app-btn.danger:hover{background:#26161b}
  .ext-app-btn.danger-solid{background:#d4555b;border-color:transparent;color:#fff;font-weight:700}.ext-app-btn.danger-solid:hover{background:#c2474d}
  .ext-app-btn.is-busy{opacity:.55;cursor:progress}.ext-app-btn:disabled{opacity:.55;cursor:not-allowed}
  .ext-app-confirm{position:absolute;inset:0;z-index:4;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,12,.62)}
  .ext-app-confirm.is-on{display:flex}
  .ext-app-confirm-card{display:flex;flex-direction:column;width:min(400px,100%);max-height:100%;background:#151922;border:1px solid #3b2e36;border-radius:var(--lb-r);padding:18px;box-shadow:0 18px 44px rgba(0,0,0,.5)}
  .ext-app-confirm-msg{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;margin:0 0 16px;font-size:var(--lb-fs-md);line-height:var(--lb-lh);white-space:pre-line}
  .ext-app-confirm-acts{flex:none;display:flex;justify-content:flex-end;gap:8px}
  .ext-win-ico{display:none}
  .ext-app-live.is-idle{padding:6px 12px}
  .ext-live-row.is-idle{display:flex;align-items:center;gap:8px;padding:0}
  .ext-live-row.is-idle .ext-live-title{flex:0 1 auto;min-width:0}
  .ext-live-row.is-idle .ext-live-state{flex:0 1 auto;min-width:0}
  .ext-live-row.is-idle .ext-live-apply{margin-left:auto;flex:none}
  .ext-set{max-width:760px;margin:0 auto}
  .ext-set-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px}.ext-set-top strong{font-size:var(--lb-fs-lg)}
  .ext-set-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(150px,240px);gap:14px;align-items:center;padding:10px 0;border-top:1px dashed var(--lb-line)}
  .ext-app-card h4+.ext-set-row{border-top:0;padding-top:2px}
  .ext-set-row.is-wide{grid-template-columns:1fr;gap:8px}
  .ext-set-label{font-size:var(--lb-fs-sm);font-weight:600}.ext-set-desc{font-size:var(--lb-fs-xs);color:var(--lb-dim);margin-top:3px;line-height:1.5}
  .ext-set-ctl{display:flex;justify-content:flex-end;min-width:0}.ext-set-row.is-wide .ext-set-ctl{justify-content:stretch}
  .ext-set-ctl textarea.ext-app-input{min-height:64px;resize:vertical}
  .ext-switch{position:relative;display:inline-block;width:40px;height:22px;flex:none}
  .ext-switch input{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}
  .ext-switch span{position:absolute;inset:0;border-radius:999px;background:#2a3040;transition:background .15s;pointer-events:none}
  .ext-switch span::after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:var(--lb-text);transition:transform .15s}
  .ext-switch input:checked+span{background:var(--ext-accent)}.ext-switch input:checked+span::after{transform:translateX(18px)}
  .ext-switch input:focus-visible+span{box-shadow:0 0 0 3px color-mix(in srgb,var(--ext-accent) 45%,transparent)}
  .ext-set-foot{margin:4px 2px 0}
  @media (max-width:1000px){.ext-win-ico{display:inline}.ext-win-txt{display:none}}
  @media (max-width:720px),(max-height:520px){.libra-ext-app-overlay{padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);background:var(--lb-panel)}.ext-app-win{border-radius:0;border:0;width:100%;height:100%;box-shadow:none}.ext-app-hdr{padding:9px 10px 9px 12px;gap:8px}.ext-app-icon{display:none}.ext-app-titlewrap{flex:1 1 80px;min-width:80px}.ext-app-titlewrap>div{min-width:0}.ext-app-title{font-size:var(--lb-fs-lg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ext-app-confirm{padding:14px}.ext-app-hdr .ext-app-sub{display:none}.ext-app-hdr-actions{flex:0 1 auto;min-width:0;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.ext-app-hdr-actions::-webkit-scrollbar{display:none}.ext-app-hdr-actions .ext-app-btn{flex:none;white-space:nowrap;padding:6px 9px}.ext-win-ico{display:inline}.ext-win-txt{display:none}.ext-app-badges{padding:8px 12px 0}.ext-app-live{margin:8px 12px 0}.ext-app-tabs{padding:6px 8px 0}.ext-app-body{padding:12px}.ext-set-row{grid-template-columns:1fr;gap:8px}.ext-set-ctl{justify-content:flex-start}}
  @media (max-width:480px){.ext-app-confirm-acts .ext-app-btn{flex:1 1 0}}
  @media (pointer:coarse){.ext-app-btn{min-height:36px}.ext-app-tab{min-height:40px}.ext-live-apply{min-height:30px}.ext-switch{width:44px;height:26px}.ext-switch span::after{width:20px;height:20px}}
  @media (pointer:coarse),(max-width:720px){.ext-app-input,.ext-app-select,.libra-ext-app-overlay textarea{font-size:16px}}
  `;/*</app-shell-css>*/

      // ── Shared SDK Utilities (modularized by domain; exposed via LibraLink.utils & sdk.utils) ──
      const Utils = (() => {
          const getHostApi = () => {
              try { if (typeof risuai !== 'undefined' && risuai) return risuai; } catch (_) {}
              try { if (typeof Risuai !== 'undefined' && Risuai) return Risuai; } catch (_) {}
              return (typeof globalThis !== 'undefined' && (globalThis.risuai || globalThis.Risuai)) || null;
          };
          const getDoc = () => {
              try {
                  if (typeof document !== 'undefined' && document && typeof document.createElement === 'function' && document.body && typeof document.then !== 'function') return document;
              } catch (_) {}
              return null;
          };
          const toTransferable = (value) => {
              if (value === undefined) return null;
              try { return JSON.parse(JSON.stringify(value)); } catch (_) { return null; }
          };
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

          const now = () => Date.now();
          const sleep = (ms) => new Promise(r => setTimeout(r, ms));
          const escHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
          const escapeRegExp = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
          const clamp = (n, min = 0, max = 1, fallback = min) => {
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
          const simpleHash = (value = '') => {
              const text = String(value || '');
              let hash = 2166136261;
              for (let i = 0; i < text.length; i += 1) {
                  hash ^= text.charCodeAt(i);
                  hash = Math.imul(hash, 16777619);
              }
              return (hash >>> 0).toString(36);
          };
          const koJosa = (word = '', pair = '이/가') => {
              const text = String(word || '').trim();
              const [withBatchim, withoutBatchim] = String(pair || '이/가').split('/');
              if (!text) return withBatchim || '';
              const last = text.charCodeAt(text.length - 1);
              let hasBatchim = false;
              if (last >= 0xac00 && last <= 0xd7a3) hasBatchim = ((last - 0xac00) % 28) !== 0;
              else if (/[013678lmnpqr]/i.test(text[text.length - 1])) hasBatchim = true;
              if (pair === '으로/로' && hasBatchim && last >= 0xac00 && last <= 0xd7a3 && ((last - 0xac00) % 28) === 8) hasBatchim = false;
              return `${text}${hasBatchim ? (withBatchim || '') : (withoutBatchim || '')}`;
          };

          const AUX_STATUS_TAG_INNER = '(?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar)';
          const AUX_STATUS_PAIR_RE = new RegExp(`<(${AUX_STATUS_TAG_INNER})\\b[^>]*>[\\s\\S]*?<\\/\\1>`, 'gi');
          const AUX_STATUS_SELF_RE = new RegExp(`<${AUX_STATUS_TAG_INNER}\\b[^>]*\\/?>`, 'gi');
          const AUX_STATUS_DANGLING_RE = new RegExp(`<${AUX_STATUS_TAG_INNER}(?:\\s+[^<>]*)?$`, 'gi');
          const AUX_THINK_PAIR_RE = /<(?:thoughts?|thinking|think|reasoning|analysis)\b[^>]*>[\s\S]*?<\/(?:thoughts?|thinking|think|reasoning|analysis)>/gi;
          const AUX_THINK_OPEN_TAIL_RE = /<(?:thoughts?|thinking|think|reasoning|analysis)\b[^>]*>[\s\S]*$/gi;

          const stripThinkingAndFences = (raw = '') => String(raw || '')
              .replace(AUX_THINK_PAIR_RE, '')
              .replace(AUX_THINK_OPEN_TAIL_RE, '')
              .replace(/```(?:json)?/gi, '')
              .trim();

          const stripAuxMarkup = (text = '', opts = {}) => {
              let out = String(text || '');
              if (opts.thinking !== false) {
                  out = out.replace(AUX_THINK_PAIR_RE, ' ');
                  if (opts.openThinkingTail) out = out.replace(AUX_THINK_OPEN_TAIL_RE, ' ');
              }
              if (opts.statusTags !== false) {
                  out = out.replace(AUX_STATUS_PAIR_RE, ' ').replace(AUX_STATUS_SELF_RE, ' ').replace(AUX_STATUS_DANGLING_RE, ' ');
              }
              if (opts.ooc !== false) out = out.replace(/<ooc\b[^>]*>[\s\S]*?<\/ooc>/gi, ' ');
              if (opts.xnai !== false) out = out.replace(/<lb-xnai\b[^>]*>[\s\S]*?<\/lb-xnai>/gi, ' ');
              return opts.collapseWhitespace ? out.replace(/\s+/g, ' ').trim() : out.trim();
          };

          const parseLooseJson = (raw = '') => {
              const text = stripThinkingAndFences(raw);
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

          const repairTruncatedJsonObject = (raw = '') => {
              const cleaned = stripThinkingAndFences(raw);
              const start = cleaned.indexOf('{');
              if (start < 0) return null;
              const src = cleaned.slice(start);
              const closeFor = (snippet) => {
                  let inStr = false;
                  let escCh = false;
                  const stack = [];
                  for (let i = 0; i < snippet.length; i += 1) {
                      const c = snippet[i];
                      if (inStr) {
                          if (escCh) escCh = false;
                          else if (c === '\\') escCh = true;
                          else if (c === '"') inStr = false;
                      } else if (c === '"') {
                          inStr = true;
                      } else if (c === '{') {
                          stack.push('}');
                      } else if (c === '[') {
                          stack.push(']');
                      } else if ((c === '}' || c === ']') && stack.length && stack[stack.length - 1] === c) {
                          stack.pop();
                      }
                  }
                  let out = snippet;
                  if (inStr) {
                      if (escCh) out = out.replace(/\\$/, '');
                      out += '"';
                  }
                  out = out.replace(/,\s*$/, '');
                  return out + stack.reverse().join('');
              };
              const commaSpots = [];
              let inStr = false;
              let escCh = false;
              for (let i = 0; i < src.length; i += 1) {
                  const c = src[i];
                  if (inStr) {
                      if (escCh) escCh = false;
                      else if (c === '\\') escCh = true;
                      else if (c === '"') inStr = false;
                  } else if (c === '"') {
                      inStr = true;
                  } else if (c === ',') {
                      commaSpots.push(i);
                  }
              }
              const candidates = [src, ...commaSpots.slice(-16).reverse().map(idx => src.slice(0, idx))];
              for (const part of candidates) {
                  try {
                      const parsed = JSON.parse(closeFor(part));
                      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
                  } catch (_) {}
              }
              return null;
          };
          const parseSalvageJson = (raw = '') => parseLooseJson(raw) || repairTruncatedJsonObject(raw);

          const UNNAMED_EXTRA_RE = /\(\s*(?:단역|엑스트라|행인|무명|extra|passerby|unnamed)\s*\)|\b(?:단역|엑스트라)\b|^\d+층\s*(?:여성|남성|주민|이웃|사람)$|(?:정체\s*불명|의문|알\s*수\s*없는|미지|무명|낯선|지나가는)(?:의)?\s*(?:인물|사람|남성|여성|남자|여자|목소리|존재|그림자|방문자|손님|상대|행인|누군가)|(?:문\s*밖|방\s*밖|복도)(?:의)?\s*(?:인물|사람|목소리|누군가|정체\s*불명)|\b(?:unknown|unidentified|mysterious|unnamed|anonymous)\s+(?:person|figure|stranger|man|woman|voice|caller|entity|individual|visitor|guest)\b/i;
          const ENTITY_QUALIFIER_TAIL_RE = /\s*[\(（]([^()（）]{1,36})[\)）]\s*$/;
          const COMPANION_CHANNEL_NOTE_RE = /[\(（]\s*(?:통화\s*상대|전화\s*상대|연락\s*상대|call\s*with|calling|talking\s*to)\s*[:：][^()（）]*[\)）]\s*$/i;
          const OFF_SCENE_QUALIFIER_INNER_RE = /^(?:카톡|카카오톡|전화|통화|문자|메신저|연락|영상\s*통화|보이스톡|디엠|원격|오프씬|오프신|문\s*밖|방\s*밖|창\s*밖|현관\s*밖|밖|바깥|외부|복도|옆\s*방|건너편|부재|미등장|언급|언급됨|회상|기억|상상|꿈|사진|영상|녹음|목소리|목소리만|전화\s*너머|문\s*너머|phone|call|text|chat|dm|sns|remote|off-?scene|outside(?:\s+the\s+door)?|hallway|corridor|next\s+room|adjacent|absent|mentioned|flashback|memory|voice(?:\s+only)?)(?:[\s·,:/-].*)?$/i;

          const stripEntityQualifier = (raw = '') => {
              let s = textOf(raw);
              while (ENTITY_QUALIFIER_TAIL_RE.test(s)) {
                  const next = s.replace(ENTITY_QUALIFIER_TAIL_RE, '').trim();
                  if (!next || next === s) break;
                  s = next;
              }
              return s;
          };
          const isOffSceneQualifiedCast = (raw = '') => {
              const s = textOf(raw);
              if (!s || COMPANION_CHANNEL_NOTE_RE.test(s)) return false;
              const m = s.match(ENTITY_QUALIFIER_TAIL_RE);
              return Boolean(m && OFF_SCENE_QUALIFIER_INNER_RE.test(textOf(m[1])));
          };
          const sanitizeCastList = (items = [], limit = 12) => {
              const seen = new Set();
              const out = [];
              for (const item of ensureArray(items)) {
                  const s = textOf(item);
                  if (!s || UNNAMED_EXTRA_RE.test(s) || isOffSceneQualifiedCast(s)) continue;
                  const base = stripEntityQualifier(s);
                  const key = normalizeKey(base);
                  if (!base || !key || UNNAMED_EXTRA_RE.test(base) || seen.has(key)) continue;
                  seen.add(key);
                  out.push(base);
                  if (out.length >= limit) break;
              }
              return out;
          };

          // Part-of-day words carry an approximate clock. Resolving them matters for the
          // "how long ago" label: a late-night event a few hours before an early-morning
          // clock is not "yesterday" just because the calendar date rolled over.
          // [pattern, defaultHour, defaultMinute, clockMode] — clockMode adjusts an explicit
          // hour written after the word ("밤 10시" -> 22:00, "오전 9시" -> 09:00).
          const STORY_PART_OF_DAY = Object.freeze([
              [/(?:\uC790\uC815|\bmidnight\b)/i, 0, 0, 'night'],
              [/(?:\uC2EC\uC57C|\blate\s*night\b)/i, 1, 0, 'night'],
              [/(?:\uC0C8\uBCBD|\bdawn\b)/i, 3, 0, ''],
              [/(?:\uC544\uCE68|\bmorning\b)/i, 7, 0, ''],
              [/(?:\uC624\uC804|\bam\b)/i, 9, 0, 'am'],
              [/(?:\uC810\uC2EC|\uC815\uC624|\bnoon\b)/i, 12, 0, ''],
              [/(?:\uC624\uD6C4|\bpm\b)/i, 14, 0, 'pm'],
              [/(?:\uC800\uB141|\bevening\b|\bdusk\b|\bsunset\b)/i, 18, 0, 'pm'],
              [/(?:\uBC24|\bnight\b)/i, 21, 0, 'night']
          ]);
          // An explicit clock written after the date or the part-of-day word ("밤 10:30", "오전 9시 30분").
          const storyTailClock = (tail = '') => {
              const m = String(tail || '').match(/(?:^|[\s,.])?(\d{1,2})\s*(?::\s*(\d{2})|\uC2DC(?!\uAC04)(?:\s*(\d{1,2})\s*\uBD84)?)/);
              if (!m) return null;
              const hour = Number(m[1]);
              const minute = Number(m[2] ?? m[3] ?? 0);
              if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour > 23 || minute > 59) return null;
              return { hour, minute };
          };
          const applyStoryClockMode = (hour, minute, mode = '') => {
              let h = Number(hour);
              const mi = Number(minute);
              if (!Number.isFinite(h) || !Number.isFinite(mi) || h > 23 || mi > 59) return null;
              if (mode === 'am') { if (h === 12) h = 0; }
              else if (mode === 'pm') { if (h >= 1 && h <= 11) h += 12; }
              else if (mode === 'night') { if (h === 12) h = 0; else if (h >= 6 && h <= 11) h += 12; }
              return { hour: h, minute: mi };
          };
          const parseStoryDate = (text) => {
              const s = String(text || '');
              const re = /(\d{4})[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,2})일?(?:[\sT]+(\d{1,2}):(\d{2}))?/g;
              let last = null;
              let m;
              while ((m = re.exec(s))) last = m;
              if (!last) return null;
              const hasMainTime = last[4] !== undefined;
              const tail = s.slice(last.index + last[0].length, last.index + last[0].length + 24);
              const part = hasMainTime ? null : (STORY_PART_OF_DAY.find(([re]) => re.test(tail)) || null);
              const tailClock = hasMainTime ? null : storyTailClock(tail);
              let hour = 0;
              let minute = 0;
              let hasTime = false;
              let approx = false;
              if (hasMainTime) {
                  hour = +last[4];
                  minute = +last[5];
                  hasTime = true;
              } else if (part) {
                  const resolved = tailClock
                      ? applyStoryClockMode(tailClock.hour, tailClock.minute, part[3])
                      : applyStoryClockMode(part[1], part[2], '');
                  if (resolved) {
                      hour = resolved.hour;
                      minute = resolved.minute;
                      hasTime = true;
                      approx = !tailClock;
                  }
              } else if (tailClock) {
                  hour = tailClock.hour;
                  minute = tailClock.minute;
                  hasTime = true;
              }
              const ms = Date.UTC(+last[1], +last[2] - 1, +last[3], hour, minute);
              if (!Number.isFinite(ms)) return null;
              return { ms, hasTime, approx, day: Math.floor(Date.UTC(+last[1], +last[2] - 1, +last[3]) / 86400000) };
          };
          // Prefer the newer story timestamp. An explicit clock beats a coarse part-of-day label
          // on the same date ("밤" 21:00 packet clock vs 23:40 continuity clock), while a later
          // calendar day always wins so a cross-midnight part-of-day still reads as hours ago.
          const pickNewerStoryTime = (a = '', b = '') => {
              const ta = String(a || '').trim();
              const tb = String(b || '').trim();
              if (!ta) return tb;
              if (!tb) return ta;
              const pa = parseStoryDate(ta);
              const pb = parseStoryDate(tb);
              if (!pa) return pb ? tb : ta;
              if (!pb) return ta;
              if (pa.day === pb.day) {
                  if (!pa.hasTime && pb.hasTime) return tb;
                  if (pa.hasTime && !pb.hasTime) return ta;
                  if (pa.approx !== pb.approx) return pa.approx ? tb : ta;
                  return pb.ms > pa.ms ? tb : ta;
              }
              return pb.ms > pa.ms ? tb : ta;
          };
          // Calendar-aware "how long ago" label between two in-story timestamps ('' when either has no full date).
          const describeElapsed = (pastText, nowText) => {
              const p = parseStoryDate(pastText);
              const n = parseStoryDate(nowText);
              if (!p || !n) return '';
              const days = n.day - p.day;
              if (days < 0) return '';
              if (p.hasTime && n.hasTime) {
                  const min = Math.round((n.ms - p.ms) / 60000);
                  if (min >= 0) {
                      if (min < 2) return '\uBC29\uAE08';
                      if (min < 60) return min + '\uBD84 \uC804';
                      if (min < 360) return Math.floor(min / 60) + '\uC2DC\uAC04 \uC804';
                  } else if (p.approx && days === 0) {
                      return '\uC624\uB298';
                  }
              }
              if (days === 0) return '\uC624\uB298';
              if (days === 1) return '\uC5B4\uC81C';
              if (days === 2) return '\uADF8\uC800\uAED8';
              if (days < 7) return days + '\uC77C \uC804';
              if (days < 30) return '\uC57D ' + Math.round(days / 7) + '\uC8FC \uC804 (' + days + '\uC77C \uC804)';
              if (days < 365) return '\uC57D ' + Math.floor(days / 30) + '\uAC1C\uC6D4 \uC804 (' + days + '\uC77C \uC804)';
              const yrs = Math.floor(days / 365);
              const rest = Math.floor((days % 365) / 30);
              return '\uC57D ' + yrs + '\uB144' + (rest ? ' ' + rest + '\uAC1C\uC6D4' : '') + ' \uC804 (' + days + '\uC77C \uC804)';
          };


          const createScopeLock = () => {
              const locks = new Map();
              return (scopeId, fn) => {
                  const key = String(scopeId || 'global');
                  const prev = locks.get(key) || Promise.resolve();
                  const run = prev.catch(() => undefined).then(() => fn());
                  const wrapped = run.finally(() => { if (locks.get(key) === wrapped) locks.delete(key); });
                  locks.set(key, wrapped);
                  return run;
              };
          };
          const anchoredTail = (items = [], minKeep = 8, step = 4) => {
              const arr = Array.isArray(items) ? items : [];
              if (arr.length <= minKeep + step - 1) return arr;
              const start = Math.floor((arr.length - minKeep) / step) * step;
              return arr.slice(start);
          };
          const fetchAllTurns = async (memoryApi, scopeId, opts = {}) => {
              const pageSize = Math.max(1, Number(opts.pageSize || 200));
              const maxPages = Math.max(1, Number(opts.maxPages || 25));
              const all = [];
              let sinceTurnIdx = -1;
              for (let p = 0; p < maxPages; p += 1) {
                  const batch = await memoryApi?.getTurns?.({ scopeId, sinceTurnIdx, limit: pageSize, order: 'asc' }).catch(() => []);
                  const rows = ensureArray(batch);
                  if (!rows.length) break;
                  all.push(...rows);
                  const lastTurn = Number(rows[rows.length - 1]?.turnIdx || 0);
                  if (rows.length < pageSize || lastTurn <= sinceTurnIdx) break;
                  sinceTurnIdx = lastTurn;
              }
              return all;
          };
          const fetchAllEpisodes = async (memoryApi, scopeId, opts = {}) => {
              const pageSize = Math.max(1, Number(opts.pageSize || 64));
              const maxPages = Math.max(1, Number(opts.maxPages || 16));
              const all = [];
              let sinceSeq = -1;
              for (let p = 0; p < maxPages; p += 1) {
                  const batch = await memoryApi?.getEpisodes?.({ scopeId, sinceSeq, limit: pageSize, order: 'asc' }).catch(() => []);
                  const rows = ensureArray(batch);
                  if (!rows.length) break;
                  all.push(...rows);
                  const lastSeq = Number(rows[rows.length - 1]?.seq || 0);
                  if (rows.length < pageSize || lastSeq <= sinceSeq) break;
                  sinceSeq = lastSeq;
              }
              return all;
          };

          const resolveScope = async (sdk, ctx = {}, fallback = 'global') => {
              const direct = textOf(ctx?.scope?.rawScopeId || ctx?.scope?.scopeId || ctx?.scopeId || ctx?.chat?.id || '');
              if (direct) return direct;
              if (typeof sdk?.memory?.getScope === 'function') {
                  const sc = await sdk.memory.getScope().catch(() => null);
                  const resolved = textOf(sc?.rawScopeId || sc?.scopeId || '');
                  if (resolved) return resolved;
              }
              return fallback;
          };
          const scopeOf = (ctx = {}, fallback = 'global') => textOf(ctx?.scope?.rawScopeId || ctx?.scope?.scopeId || ctx?.scopeId || ctx?.chat?.id || '') || fallback;

          const settingControlHtml = (f, value, opts = {}) => {
              const changeAction = opts.changeAction || 'ext-setting';
              const switchClass = opts.switchClass || 'ext-switch';
              const data = `data-ext-change="${escHtml(changeAction)}" data-key="${escHtml(f.key)}"`;
              if (f.type === 'boolean') return `<span class="${escHtml(switchClass)}"><input type="checkbox" ${data}${value !== false ? ' checked' : ''} aria-label="${escHtml(f.label)}"></span>`;
              if (f.type === 'select') return `<select class="ext-app-select" ${data}>${ensureArray(f.options).map(o => `<option value="${escHtml(o.value)}"${String(value) === String(o.value) ? ' selected' : ''}>${escHtml(o.label)}</option>`).join('')}</select>`;
              if (f.type === 'number') return `<input class="ext-app-input" type="number" ${data} value="${escHtml(value)}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${f.step != null ? ` step="${f.step}"` : ''}>`;
              return `<input class="ext-app-input" type="text" ${data} value="${escHtml(value ?? '')}">`;
          };
          const settingFromPayload = (manifestSettings, payload = {}) => {
              const f = ensureArray(manifestSettings).find(x => x.key === payload.key);
              if (!f) return { ok: false };
              let v = payload.value;
              if (f.type === 'boolean') v = v === true || v === 'true';
              else if (f.type === 'number') {
                  const n = Number(v);
                  if (!Number.isFinite(n)) return { ok: false, field: f };
                  v = clamp(n, f.min ?? -Infinity, f.max ?? Infinity, f.defaultValue ?? 0);
              } else if (f.type === 'select') {
                  if (!ensureArray(f.options).some(o => String(o.value) === String(v))) return { ok: false, field: f };
              } else v = String(v ?? '');
              return { ok: true, field: f, value: v };
          };
          const makeDirective = (spec = {}) => ({
              kind: ['hard', 'gravity', 'style'].includes(spec.kind) ? spec.kind : 'gravity',
              priority: Number.isFinite(Number(spec.priority)) ? Number(spec.priority) : (spec.kind === 'hard' ? 80 : (spec.kind === 'style' ? 50 : 60)),
              conflictGroup: String(spec.conflictGroup || '').trim(),
              directiveKey: String(spec.directiveKey || spec.code || '').trim(),
              actor: String(spec.actor || '').trim(),
              actorStatus: ['gone', 'asleep'].includes(String(spec.actorStatus || '')) ? String(spec.actorStatus) : '',
              code: String(spec.code || '').trim(),
              params: (spec.params && typeof spec.params === 'object' && !Array.isArray(spec.params)) ? spec.params : null,
              text: String(spec.text || '').trim(),
              bypassCooldown: Boolean(spec.bypassCooldown) || spec.kind === 'hard',
              allowWhenInactive: Boolean(spec.allowWhenInactive),
              source: String(spec.source || '').trim()
          });
          const makeFact = (spec = {}) => ({
              key: String(spec.key || '').trim(),
              category: String(spec.category || 'scene').trim(),
              priority: Number.isFinite(Number(spec.priority)) ? Number(spec.priority) : 50,
              text: String(spec.text || '').trim()
          });

          return Object.freeze({
              text: Object.freeze({
                  escHtml, escapeRegExp, textOf, compactText, normalizeKey, ensureArray, uniqueTexts,
                  cloneValue, clamp, fnv1a32, simpleHash, koJosa,
                  stripThinkingAndFences, stripAuxMarkup, parseLooseJson, repairTruncatedJsonObject, parseSalvageJson,
                  AUX_STATUS_TAG_INNER
              }),
              cast: Object.freeze({
                  UNNAMED_EXTRA_RE, ENTITY_QUALIFIER_TAIL_RE, COMPANION_CHANNEL_NOTE_RE, OFF_SCENE_QUALIFIER_INNER_RE,
                  stripEntityQualifier, isOffSceneQualifiedCast, sanitizeCastList
              }),
              time: Object.freeze({ parseStoryDate, describeElapsed, pickNewer: pickNewerStoryTime }),
              async: Object.freeze({
                  now, sleep, createScopeLock, anchoredTail, fetchAllTurns, fetchAllEpisodes
              }),
              host: Object.freeze({
                  getHostApi, getDoc, resolveScope, scopeOf, cosine, toTransferable, makeError
              }),
              directives: Object.freeze({
                  makeDirective, makeFact
              }),
              ui: Object.freeze({
                  settingControlHtml, settingFromPayload
              })
          });
      })();

      const { getHostApi: api, getDoc, toTransferable, makeError, cosine } = Utils.host;
      const { sleep } = Utils.async;
      const { escHtml: esc } = Utils.text;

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
          const requiredPerms = normalizePermissions(manifest.permissions);
          const PERMS_STORAGE_KEY = `libra:ext:startup-perms:v1:${pluginName}`;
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
          let reRegisterWanted = false;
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
          const rawRequest = (method, args = [], timeoutMs = SDK_CONFIG.DEFAULT_REQUEST_TIMEOUT_MS) => new Promise((resolve, reject) => {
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
          const request = (method, args = [], timeoutMs = SDK_CONFIG.DEFAULT_REQUEST_TIMEOUT_MS) => {
              if (stopped) return Promise.reject(makeError('LibraLink stopped', 'LINK_STOPPED'));
              if (connected) return rawRequest(method, args, timeoutMs);
              return new Promise((resolve, reject) => {
                  const entry = { method, args, timeoutMs, resolve, reject };
                  entry.timer = setTimeout(() => {
                      const idx = queued.indexOf(entry);
                      if (idx >= 0) queued.splice(idx, 1);
                      reject(makeError('LIBRA World Manager is not connected', 'LINK_NOT_CONNECTED'));
                  }, SDK_CONFIG.QUEUE_WAIT_TIMEOUT_MS);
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
              const safeExtSlug = extId.replace(/[^a-zA-Z0-9_-]+/g, '-');
              const OVERLAY_ID = `libra-link-app-${safeExtSlug}`;
              const APP_STYLE_ID = 'libra-app-shell-style';
              const EXT_STYLE_ID = `libra-ext-style-${safeExtSlug}`;
              const ensureAppShellStyle = (doc) => {
                  if (!doc?.createElement) return null;
                  const host = doc.head || doc.body;
                  if (!host?.appendChild) return null;
                  let st = doc.getElementById?.(APP_STYLE_ID) || null;
                  if (!st) {
                      st = doc.createElement('style');
                      st.id = APP_STYLE_ID;
                      st.textContent = APP_SHELL_CSS;
                      host.appendChild(st);
                  } else if (st.textContent !== APP_SHELL_CSS) {
                      st.textContent = APP_SHELL_CSS;
                  }
                  return st;
              };
              const hoistExtStyles = (doc, html) => {
                  const src = String(html || '');
                  if (!doc?.createElement || !/<style\b/i.test(src)) return src;
                  const host = doc.head || doc.body;
                  if (!host?.appendChild) return src;
                  const cssParts = [];
                  const stripped = src.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_m, css) => {
                      if (css && css.trim()) cssParts.push(css);
                      return '';
                  });
                  const nextCss = cssParts.join('\n');
                  if (nextCss) {
                      let st = doc.getElementById?.(EXT_STYLE_ID) || null;
                      if (!st) {
                          st = doc.createElement('style');
                          st.id = EXT_STYLE_ID;
                          st.textContent = nextCss;
                          host.appendChild(st);
                      } else if (st.textContent !== nextCss) {
                          st.textContent = nextCss;
                      }
                  }
                  return stripped;
              };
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
              const close = async (opts = {}) => {
                  const doc = getDoc();
                  doc?.getElementById?.(OVERLAY_ID)?.remove?.();
                  if (appState?.escHandler) { try { doc?.removeEventListener?.('keydown', appState.escHandler, true); } catch (_) {} }
                  try { appState?.unbindLive?.(); } catch (_) {}
                  appState = null;
                  if (opts?.keepContainer !== true) {
                      try { await api()?.hideContainer?.(); } catch (_) {}
                  }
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
                  const rawPageBody = settingsOpen
                      ? `${settingsPageHtml(settingsSchema(), resolvedSettings(), esc)}${view.settingsFooterHtml ? String(view.settingsFooterHtml) : ''}`
                      : body;
                  const doc = el.ownerDocument || getDoc();
                  ensureAppShellStyle(doc);
                  const pageBody = hoistExtStyles(doc, rawPageBody);
                  el.innerHTML = `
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
                  setTimeout(() => node.classList.remove('is-on'), SDK_CONFIG.TOAST_DURATION_MS);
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
                  if (t?.type === 'file') {
                      const file = t.files?.[0] || null;
                      if (!file) return;
                      payload.fileName = String(file.name || '');
                      payload.fileSize = Number(file.size || 0);
                      try {
                          if (typeof file.text === 'function') {
                              payload.fileText = await file.text();
                          } else if (typeof FileReader === 'function') {
                              payload.fileText = await new Promise((resolve, reject) => {
                                  const reader = new FileReader();
                                  reader.onload = () => resolve(String(reader.result ?? ''));
                                  reader.onerror = () => reject(reader.error || new Error('파일을 읽지 못했습니다.'));
                                  reader.readAsText(file);
                              });
                          } else {
                              throw new Error('이 환경에서는 파일 읽기를 지원하지 않습니다.');
                          }
                      } catch (err) {
                          toast(`오류: ${err?.message || err}`);
                          try { t.value = ''; } catch (_) {}
                          return;
                      }
                      try { t.value = ''; } catch (_) {}
                  } else {
                      payload.value = t?.type === 'checkbox' ? Boolean(t.checked) : t?.value;
                  }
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
                  if (appState) await close({ keepContainer: true });
                  else doc.getElementById(OVERLAY_ID)?.remove?.();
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
                  ensureAppShellStyle(doc);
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

          const permissionsApi = (() => {
              const permSig = requiredPerms.map(p => p.id).join(',');
              const permVersion = String(manifest.version || '');
              const results = Object.create(null);
              let requestedAt = 0;
              let localStorageReady = false;
              let inFlight = null;

              const readSaved = async () => {
                  try {
                      const raw = await api()?.pluginStorage?.getItem?.(PERMS_STORAGE_KEY);
                      if (raw == null || raw === '') return null;
                      return typeof raw === 'string' ? JSON.parse(raw) : raw;
                  } catch (_) {
                      return null;
                  }
              };
              const writeSaved = async (data) => {
                  try {
                      await api()?.pluginStorage?.setItem?.(PERMS_STORAGE_KEY, JSON.stringify(data));
                      return true;
                  } catch (_) {
                      return false;
                  }
              };
              const requestOne = async (permId) => {
                  const id = String(permId || '').trim();
                  if (!id) return false;
                  const host = api();
                  let granted = false;
                  try {
                      if (typeof host?.requestPluginPermission === 'function') {
                          granted = Boolean(await Promise.resolve(host.requestPluginPermission(id)));
                      }
                  } catch (_) {
                      granted = false;
                  }
                  results[id] = granted;
                  return granted;
              };
              const getState = () => ({
                  required: requiredPerms.map(p => ({
                      ...p,
                      granted: Object.prototype.hasOwnProperty.call(results, p.id) ? results[p.id] : null
                  })),
                  results: Object.fromEntries(requiredPerms.map(p => [
                      p.id,
                      Object.prototype.hasOwnProperty.call(results, p.id) ? results[p.id] : null
                  ])),
                  allGranted: requiredPerms.every(p => results[p.id] === true),
                  denied: requiredPerms.filter(p => results[p.id] === false).map(p => p.id),
                  localStorageReady,
                  requestedAt
              });
              const requestAll = async (opts = {}) => {
                  const force = Boolean(opts?.force);
                  if (inFlight && !force) return inFlight;
                  if (inFlight && force) await inFlight.catch(() => undefined);
                  const run = (async () => {
                      const host = api();
                      const saved = !force && requiredPerms.length ? await readSaved() : null;
                      const canSkipDenied = Boolean(
                          !force
                          && saved
                          && saved.version === permVersion
                          && saved.sig === permSig
                          && Number.isFinite(Number(saved.ts))
                          && (Date.now() - Number(saved.ts)) < PERM_DENY_TTL_MS
                      );
                      for (const item of requiredPerms) {
                          if (stopped) break;
                          if (canSkipDenied && saved.results?.[item.id] === false) {
                              results[item.id] = false;
                              continue;
                          }
                          if (typeof host?.requestPluginPermission === 'function') {
                              await requestOne(item.id);
                          } else if (item.id === 'db') {
                              const probe = typeof host?.getDatabase === 'function'
                                  ? host.getDatabase(['enabledModules'])
                                  : host?.getCharacter?.();
                              results.db = await Promise.resolve(probe).then(Boolean).catch(() => false);
                          } else if (item.id === 'mainDom') {
                              results.mainDom = await Promise.resolve(host?.getRootDocument?.()).then(Boolean).catch(() => false);
                          } else {
                              results[item.id] = null;
                          }
                      }
                      if (!stopped && typeof host?.getLocalPluginStorage === 'function') {
                          await Promise.resolve(host.getLocalPluginStorage())
                              .then((st) => { localStorageReady = Boolean(st); })
                              .catch(() => { localStorageReady = false; });
                      }
                      requestedAt = Date.now();
                      await writeSaved({
                          version: permVersion,
                          sig: permSig,
                          ts: requestedAt,
                          results: getState().results,
                          localStorageReady
                      });
                      return getState();
                  })();
                  inFlight = run;
                  try {
                      return await run;
                  } finally {
                      if (inFlight === run) inFlight = null;
                  }
              };
              return Object.freeze({ list: () => requiredPerms, getState, requestOne, requestAll });
          })();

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
                  getSnapshot: (o = {}) => request('memory.getSnapshot', [o], SDK_CONFIG.MEMORY_READ_TIMEOUT_MS),
                  getTurns: (o = {}) => request('memory.getTurns', [o], SDK_CONFIG.MEMORY_READ_TIMEOUT_MS),
                  getEpisodes: (o = {}) => request('memory.getEpisodes', [o], SDK_CONFIG.MEMORY_READ_TIMEOUT_MS),
                  search: (o = {}) => request('memory.search', [o], SDK_CONFIG.MEMORY_SEARCH_TIMEOUT_MS),
                  setTurnTag: (turnId, data, o = {}) => request('memory.setTurnTag', [turnId, data, o]),
                  getTurnTags: (turnId, o = {}) => request('memory.getTurnTags', [turnId, o])
              }),
              llm: Object.freeze({
                  call: (system, user, o = {}) => aiActivity.track(o, () => request('llm.call', [system, user, o], Math.max(SDK_CONFIG.LLM_TIMEOUT_MIN_MS, Number(o?.timeoutMs || 0) + 5000, SDK_CONFIG.LLM_TIMEOUT_MAX_MS))),
                  // { active: [{ title, startedAt }], recent: [{ title, ok, ms, endedAt, error }] } for this plugin's AI calls
                  activity: () => aiActivity.snapshot(),
                  getStatus: () => request('llm.getStatus', [])
              }),
              embedding: Object.freeze({
                  embed: (text) => request('embedding.embed', [text], SDK_CONFIG.EMBED_TIMEOUT_MS),
                  embedMany: (texts) => request('embedding.embedMany', [texts], SDK_CONFIG.EMBED_MANY_TIMEOUT_MS),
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
              onStatus: (fn) => { statusListeners.add(fn); return () => statusListeners.delete(fn); },
              permissions: permissionsApi,
              utils: Utils
          });

          const startupPermsPromise = Promise.resolve()
              .then(() => permissionsApi.requestAll({ force: false }))
              .catch((err) => {
                  console.warn(`[LibraLink:${pluginName}] startup permission request failed:`, err?.message || err);
                  return permissionsApi.getState();
              });

          const factoryPromise = startupPermsPromise
              .then(() => (stopped ? {} : (typeof factory === 'function' ? factory(sdk) : factory)))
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
              return toTransferable({ ...manifest, pluginName, hooks: hookList, app, permissions: permissionsApi.getState(), dockButtons: serializeDockButtons(), dockWidgets: serializeDockWidgets() });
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
                              factoryPromise.then(() => {
                                  if (stopped) return;
                                  return rawRequest('register', [buildManifest()], 4000).then(applyRegistration).catch(() => {});
                              });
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
                  if (reRegisterWanted && !stopped) {
                      reRegisterWanted = false;
                      void register();
                  }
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
                  const base = typeof fn === 'function' ? await fn.call(h) : { ok: true, id: extId, transport: 'link' };
                  if (base && typeof base === 'object' && !Array.isArray(base) && !base.permissions) {
                      return { ...base, permissions: permissionsApi.getState() };
                  }
                  return base;
              },
              'permissions.getState': async () => permissionsApi.getState(),
              'permissions.requestAll': async ([opts]) => permissionsApi.requestAll(opts || {}),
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
                  else {
                      const errCode = message.e?.code || 'LINK_REMOTE_ERROR';
                      if (errCode === 'LINK_NOT_REGISTERED' && !stopped) {
                          setStatus(false);
                          if (registering) reRegisterWanted = true;
                          else void register();
                      }
                      p.reject(makeError(message.e?.message || 'remote error', errCode));
                  }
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
                  if (ev === 'core.ready') {
                      setStatus(false);
                      if (registering) reRegisterWanted = true;
                      else void register();
                  }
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
              // Detach channel listener immediately before any await so rapid unload+reload does not clear the new instance's listener.
              const activeListener = listener;
              listener = null;
              if (activeListener) {
                  try { Promise.resolve(api()?.removePluginChannelListener?.(CHANNEL, activeListener)).catch(() => {}); } catch (_) {}
              }
              pending.forEach(p => { clearTimeout(p.timer); p.reject(makeError('LibraLink stopped', 'LINK_STOPPED')); });
              pending.clear();
              queued.splice(0).forEach(e => { clearTimeout(e.timer); e.reject(makeError('LibraLink stopped', 'LINK_STOPPED')); });
              for (const fn of unloads.slice().reverse()) { try { await fn({ reason }); } catch (_) {} }
              if (typeof hooks?.cleanup === 'function' && !unloads.includes(hooks.cleanup)) {
                  try { await hooks.cleanup(); } catch (_) {}
              }
              try { await appShell.close(); } catch (_) {}
              dockButtons.clear();
              dockWidgets.clear();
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
              await startupPermsPromise;
              if (stopped) return false;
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

          return Object.freeze({ mode: 'link', ready, sdk, stop, isConnected: () => connected, permissions: permissionsApi, openApp: (ctx) => sdk.ui.openApp(extId, ctx), _onMessage: onMessage });
      };

      return Object.freeze({ define, version: '1.6.0', CORE_PLUGIN, CHANNEL, PROTOCOL, CONFIG: SDK_CONFIG, utils: Utils });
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
   *   6) Genre weights     decayed keyword scores over summaries and world facts.
   *   7) AI codex          optional pass through the core's AI connection (sdk.llm, llm:aux):
   *                        laws, institutions, faction goals, forecast and warnings.
   *
   * Prompt routing: the stable codex (rules, factions, regions, genre) goes to the archive
   * tier, current world pressure (conditions, clocks, forecast) to the live tier.
   * All settings live in this manifest. State is per chat (sdk.storage, auto-cloned on copy).
   */

  const PLUGIN_ID = 'libra.world.core';
  const PLUGIN_NAME = 'LIBRA World Core';
  const PLUGIN_VERSION = '2.7.0';
  const STATE_KEY = 'state';
  const TURN_ID_MEMORY = 240;
  const LIMITS = Object.freeze({ regions: 40, rules: 48, environment: 24, factions: 24, clocks: 24, marks: 16, conditions: 4, notes: 4, events: 16 });

  const manifest = Object.freeze({
    id: PLUGIN_ID,
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '세계관 연속성 계층. 턴 패킷으로 지역·세계 규칙·세력·기한 압력을 추적하고, 선택하면 AI 연결로 세계 코덱스를 정리합니다.',
    author: LibraLink.CONFIG.REPO.owner,
    homepage: LibraLink.CONFIG.REPO.url,
    order: { bucket: 'normal', priority: 40 },
    capabilities: ['memory:read', 'prompt:archive', 'prompt:live', 'llm:aux', 'storage:scoped', 'ui:slot'],
    permissions: [],
    allowedIpc: [],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'World Core 사용', section: '일반' },
      { key: 'promptMode', type: 'select', defaultValue: 'balanced', options: [{ value: 'light', label: '가볍게 (핵심 신호만)' }, { value: 'balanced', label: '균형 (기본)' }, { value: 'heavy', label: '강하게 (세계 압력 우선)' }], label: '세계 압력 주입 강도', section: '프롬프트' },
      { key: 'trackFactions', type: 'boolean', defaultValue: true, label: '세력 추적', section: '추적' },
      { key: 'trackGenre', type: 'boolean', defaultValue: true, label: '장르·톤 가중치 추적', section: '추적' },
      { key: 'trackRipples', type: 'boolean', defaultValue: true, label: '사건 여파 추적 (회복 단계 자동 감쇠)', section: '추적' },
      { key: 'aiAnalysis', type: 'boolean', defaultValue: false, label: 'AI 연결로 세계 코덱스 정리', description: '본체의 AI 연결(보조 모델 우선)로 법칙·기관·세력 목표·전망을 정리합니다.', section: 'AI 분석' },
      { key: 'aiInterval', type: 'number', defaultValue: 6, min: 1, max: 40, step: 1, label: '분석 간격 (턴)', section: 'AI 분석' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 24 }
  });

  const RULE_RE = /(규칙|법칙|(?:법률|법규|규정|불문율|(?<![가-힣])법(?=[을를이가은는의에\s.,!?]|$))|금지|불가|허용|반드시|항상|절대|제한|계엄|통행금지|제도|규율|원칙|관습|전통|의무|처벌|벌금|허가|면허|자격|대가|제약|한계|부작용|체계|계급|신분|시스템|마법|마나|능력|저주|계약|금기|[가-힣]+야만\s|(?<![가-힣])수\s*없(?:다|음|는|어|고|으)|\b(?:cannot|can't|must|forbidden|banned|allowed|requires?|laws?|rules?|only|never|always|everyone|nobody|no\s+one|curfew|restricted|magic|system|taboo|contract|custom|tradition|penalt\w*|permit|licen[cs]e)\b)/i;
  // A subject that names a rule makes its line a rule even when the wording does not.
  const RULE_SUBJECT_RE = /(규칙|법칙|법률|금기|제도|체계|시스템|마법|세계관|관습|규정|\brules?\b|\blaws?\b|\bmagic\b|\bsystem\b|\bcustoms?\b)/i;
  // Kinds of environment change. A newer condition of the same kind at the same place replaces the older one.
  const COND_ASPECTS = Object.freeze([
    ['sky', '🌤', '하늘·날씨', /(?:날씨|하늘|구름|별빛|별이|별은|별들|달빛|햇빛|햇살|노을|안개|빗방울|빗줄기|빗소리|비가|폭우|소나기|눈발|함박눈|눈보라|바람|폭풍|천둥|번개|창밖|\b(?:weather|sky|clouds?|stars|moon(?:light)?|sunlight|fog|mist|rain|snow|wind|storm|thunder)\b)/i],
    ['light', '💡', '빛', /(?:조명|불빛|형광등|전등|촛불|등불|(?:욕실|천장|실내|방)\s*등|깜빡|어둠|어둡|어두|밝|그림자|\b(?:light|dark(?:ness)?|shadows?|lamps?|candles?)\b)/i],
    ['temp', '🌡', '온도', /(?:온도|기온|차갑|차가|싸늘|서늘|뜨겁|뜨거|따뜻|따스|후끈|추위|춥|더위|덥|한기|냉기|열기|습기|습하|건조|\b(?:cold|warm|hot|chill(?:y)?|heat|humid)\b)/i],
    ['sound', '🔊', '소리', /(?:소리|소음|진동|울림|울리|울려|정적|고요|조용|적막|음악|노크|\b(?:noise|sounds?|silence|quiet|music|vibrat\w*|ring(?:ing|s)?)\b)/i],
    ['smell', '👃', '냄새', /(?:냄새|향기|악취|비린내|\b(?:smell|scent|odou?r|stench)\b)/i],
    ['access', '🚪', '출입', /(?:잠금|잠겨|잠긴|잠겼|열림|열려|열린|열었|닫힘|닫혀|닫힌|닫혔|문[을이가은는]\s*(?:열|닫|잠)|문을?\s*(?:열고|열어|열며|열었|열렸|닫고|닫아|닫았|닫혔|닫힘|잠그|잠갔|잠겼)|봉쇄|폐쇄|출입|통제|차단|경비|순찰|검문|\b(?:locked|unlocked|opened|sealed|closed|guards?|patrol|checkpoint)\b)/i],
    ['crowd', '👥', '인파', /(?:인파|군중|손님|사람들|붐비|한산|북적|\b(?:crowd(?:ed)?|busy)\b)/i]
  ]);
  const PASSING_ASPECTS = new Set(['sky', 'light', 'temp', 'sound', 'smell']);
  const NON_SETTLING_ASPECTS = new Set([...PASSING_ASPECTS, 'access', 'crowd']);
  const TRANSIENT_TIMER_LIMIT_RE = /(?:\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|십|몇)\s*(?:초|분)\s*(?:의\s*)?(?:시간\s*)?제한|시간\s*제한(?:이\s*생|을\s*받|을\s*둠|으로)|\b\d+\s*(?:sec(?:ond)?s?|min(?:ute)?s?)\s+time\s+limit\b/gi;
  const EPHEMERAL_DOOR_EVENT_RE = /(?:(?:화장실|방|출입|현관|칸막이|상담실)?\s*문[은이가을]\s*[^.;]{0,28}(?:열렸|열림|열려|열리고|닫혔|닫힘|닫혀|닫히고|잠겼|잠김|잠겨|잠기고|잠금쇠가\s*걸|반쯤)|잠금쇠가\s*걸(?:려|린|렸)|(?:나간|들어온|떠난)\s*뒤\s*(?:닫힘|닫혔|열림|열렸)|카운터\s*옆에서\s*대기\s*중|문\s*밖에서\s*(?:대기|기다)|(?:\bdoor\s+(?:closed|opened|shut|swung\s+shut|locked)\s+(?:after|from)\b))/i;
  const isTransientSceneCondition = (subject = '', text = '') => {
    const subj = textOf(subject);
    const val = textOf(text);
    if (!val || RULE_SUBJECT_RE.test(subj)) return false;
    if (EPHEMERAL_DOOR_EVENT_RE.test(val)) return true;
    const stripped = val.replace(TRANSIENT_TIMER_LIMIT_RE, ' ');
    if (RULE_RE.test(stripped)) return false;
    return stripped !== val;
  };
  const CLOCK_QUIET_TURNS = 12;
  const CONDITIONS_PER_PLACE = 5;
  const FACTION_SUFFIX_RE = /(기사단|용병단|교단|상단|협회|연합|길드|가문|왕국|제국|공화국|정부|경찰청|경찰|군단|조직|교회|학회|상회|결사|위원회|평의회|의회|수도회|guild|order|clan|house|church|empire|kingdom|council|army|company|syndicate|cult|faction|corporation|corp)$/i;
  const FACTION_SCAN_RE = /([\p{L}\p{N}]{2,12}(?:기사단|용병단|교단|상단|협회|연합|길드|가문|왕국|제국|공화국|정부|경찰청|군단|조직|교회|학회|상회|결사|위원회|평의회|의회|수도회))/gu;
  const FACTION_KO_STOP_RE = /^(?:우리|모든|그|이|저|새|한|두|어느|어떤|각|전|타|본|해당|다른|같은|많은|여러)(?:기사단|용병단|교단|상단|협회|연합|길드|가문|왕국|제국|공화국|정부|경찰청|경찰|군단|조직|교회|학회|상회|결사|위원회|평의회|의회|수도회)$/u;
  const FACTION_SCAN_EN_RE = /\b([A-Z][A-Za-z'’-]{1,20}(?:\s+(?:of|the|and|[A-Z][A-Za-z'’-]{1,20})){0,2}\s+(?:Guild|Order|Clan|House|Church|Empire|Kingdom|Council|Army|Company|Syndicate|Cult|Faction|Corporation|League|Brotherhood|Academy|Republic))\b/g;
  const FACTION_SCAN_EN_OF_RE = /\b((?:Order|House|Guild|Council|Church|Empire|Kingdom|League|Brotherhood|Academy|Republic)\s+of\s+(?:the\s+)?[A-Z][A-Za-z'’-]{1,20}(?:\s+[A-Z][A-Za-z'’-]{1,20})?)\b/g;
  const FACTION_EN_STOP_RE = /^(?:the|a|an|our|all|every|some|any|no|this|that|new|old)\s+/i;
  const NON_DEADLINE_KKAJI_RE = /(?:지금|여태|여태껏|아직|어제|여기|거기|저기|어디|끝|얼마|얼마나|어느\s*선|어느\s*정도)까지/;
  const DEADLINE_PAST_STRIP_RE = /(?:\b\d+\s*(?:days?|hours?|minutes?|seconds?|weeks?|months?|years?)\s+(?:ago|earlier|back)\b|\d+\s*(?:일|시간|분|초|주|달|년)\s*전(?![가-힣])|\b(?:met|seen|heard|known|been|done|happened|worked|lived|visited|came|went)\s+(?:(?:him|her|them|it|me|us|you|here|there)\s+)?before\b|(?:지금|여태|여태껏|아직|어제|여기|거기|저기|어디|끝|얼마|얼마나|어느\s*선|어느\s*정도)까지)/gi;
  const DEADLINE_RE = /(?:마감|기한|시한|제한\s*시간|남은\s*시간|카운트다운|내일까지|오늘\s*밤까지|자정(?:\s*전|까지)|새벽(?:\s*전|까지)|동트기\s*전|해\s*뜨기\s*전|해\s*지기\s*전|\d+\s*(?:일|시간|분)\s*(?:이내|안에|내에|남았|남음|뒤|후)|(?:이내|까지|전까지)(?=\s|[.,!?]|$)|\b(?:deadline|countdown|time\s+limit|running\s+out\s+of\s+time|before\s+(?:dawn|dusk|midnight|noon|nightfall|sunrise|sunset|tomorrow|tonight|\d|the\s+\w+)|by\s+(?:dawn|dusk|midnight|noon|tomorrow|tonight|\d{1,2}:\d{2})|within\s+\d+\s*(?:days?|hours?|minutes?)|\d+\s*(?:days?|hours?|minutes?)\s*(?:left|remaining))\b)/i;
  const hasDeadlineSignal = (text = '') => DEADLINE_RE.test(String(text || '').replace(DEADLINE_PAST_STRIP_RE, ' '));
  const GENRE_KEYWORDS = Object.freeze({
    fantasy: ['마법', '마나', '마력', '드래곤', '용족', '마법사', '엘프', '왕국', '기사단', '성기사', '마왕', '정령', '검술', '마법 주문', '주문 영창', '주문을 외', '던전', 'magic', 'dragon', 'elf', 'kingdom', 'knight', 'spell'],
    scifi: ['우주', '함선', '안드로이드', '사이버', '행성', '레이저', '로봇', '임플란트', 'spaceship', 'android', 'cyber', 'planet', 'robot', 'starship'],
    horror: ['괴물', '시체', '저주', '유령', '악령', '좀비', '귀신', '피투성이', '공포영화', 'monster', 'corpse', 'curse', 'ghost', 'zombie', 'haunted'],
    mystery: ['단서', '범인', '사건', '수사', '탐정', '증거', '알리바이', '수수께끼', 'clue', 'culprit', 'case', 'detective', 'evidence', 'mystery'],
    romance: ['사랑', '고백', '키스', '설렘', '데이트', '연인', '포옹', 'love', 'confess', 'kiss', 'date', 'lover', 'embrace'],
    action: ['전투', '권총', '소총', '총성', '총알', '총기', '폭발', '추격', '격투', '칼날', '총격', 'battle', 'gun', 'explosion', 'chase', 'fight', 'blade'],
    slice_of_life: ['학교', '카페', '일상', '수업', '동아리', '아르바이트', '퇴근', 'school', 'cafe', 'class', 'club', 'daily'],
    political: ['왕좌', '의회', '정치', '음모', '반역', '협상', '외교', '세력', 'throne', 'parliament', 'politics', 'conspiracy', 'treason', 'diplomacy']
  });
  const GENRE_DECAY = 0.9;
  const GENRE_MODEL_VERSION = 2;
  const GENRE_KW_VERSION = 3;
  const GENRE_HORROR_KW_VERSION = 2;
  const MODE_LIMITS = Object.freeze({ light: 3, balanced: 6, heavy: 10 });

  const WORLD_ANALYSIS_SYSTEM = [
    'You are LIBRA World Core, the world continuity analyst of LIBRA World Manager.',
    'You read world evidence from long-term roleplay memory (scene locations, world facts, factions, deadlines, turn summaries) and condense it into a stable world codex.',
    'Ground every entry in the evidence. Do not invent places, factions or rules that the evidence does not support.',
    'Reserve "laws" strictly for durable setting rules, institutions, or physical laws — never transient per-scene door states, temporary character waiting, or short-term scene timers (e.g., a 10-minute wait).',
    'When Previous Codex is provided, preserve still-valid enduring laws, institutions, factions, and regions from earlier acts unless explicitly superseded or contradicted by newer evidence.',
    'Return JSON only, no prose and no markdown, using this schema:',
    '{"summary":"one-line world focus","laws":["structural rule or limit"],"institutions":[{"name":"","summary":""}],"factions":[{"name":"","goal":"","stance":""}],"regions":[{"name":"","summary":""}],"tone":"genre and tone in a few words","forecast":"likely world-level development if nothing intervenes","warnings":["continuity risk to avoid"]}',
    'Leave a field empty when the evidence is silent. Keep each string under 220 characters and each list under 8 entries.'
  ].join('\n');

  // ── Utilities ──
  const now = () => Date.now();
  // Shared helpers come from the inlined LibraLink SDK (single source of truth: sdk/libra-link.js).
  const { textOf, compactText, normalizeKey, ensureArray, uniqueTexts, cloneValue, escHtml, stripThinkingAndFences, parseLooseJson, repairTruncatedJsonObject, parseSalvageJson } = LibraLink.utils.text;
  const { UNNAMED_EXTRA_RE, ENTITY_QUALIFIER_TAIL_RE, COMPANION_CHANNEL_NOTE_RE, OFF_SCENE_QUALIFIER_INNER_RE, stripEntityQualifier, isOffSceneQualifiedCast, sanitizeCastList } = LibraLink.utils.cast;
  const { sleep, anchoredTail } = LibraLink.utils.async;
  const scopeOf = (ctx = {}) => textOf(ctx?.scope?.rawScopeId || ctx?.scope?.scopeId || ctx?.scopeId || ctx?.chat?.id || '') || 'global';

  // ── Packet line repair ──
  // A packet line without "|" or an early ":" reaches us whole, keyed by its first 24 characters
  // ("1302호 거실 — 탁자 위 휴" + the whole line). Split it at its own dash or colon instead;
  // a line no longer than its key is all text with no subject.
  const SPLIT_MARK_RE = /\s+[—–-]{1,2}\s+|\s*[:：]\s+|\s*→\s*/;
  const splitLine = (key = '', text = '') => {
    const k = textOf(key);
    const t = textOf(text);
    if (!t) return { key: k, text: '' };
    if (!k || normalizeKey(k) === normalizeKey(t)) return { key: '', text: t };
    if (!t.startsWith(k)) return { key: k, text: t };
    const head = t.slice(0, 64);
    const m = SPLIT_MARK_RE.exec(head);
    if (m && m.index >= 2) return { key: t.slice(0, m.index).trim(), text: t.slice(m.index + m[0].length).trim() };
    return k.length >= 20 ? { key: '', text: t } : { key: k, text: t };
  };
  // A short title for a line that came without one: up to its first clause, else a word boundary.
  const shortLabel = (text = '', max = 48) => {
    const t = textOf(text);
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const mark = cut.search(/\s*[,，(（;·]|\s[—–-]\s/);
    if (mark >= 8) return cut.slice(0, mark).trim();
    const sp = cut.lastIndexOf(' ');
    return `${(sp >= 8 ? cut.slice(0, sp) : cut).trim()}…`;
  };

  // ── Likeness of two short texts ──
  // Words without Korean particles, times and filler; then either most words of the shorter text
  // recur in the other, or the spelling is nearly the same.
  const PARTICLE_RE = /(으로서|으로써|에게서|으로|에서|에게|한테|까지|부터|처럼|보다|이랑|이나|의|이|가|은|는|을|를|에|로|과|와|도|만)$/;
  const LIKE_STOP = new Set(['또는', '그리고', '및', '혹은', '가능성', '여부', '예정', '상황', '상태', '문제', '계속', '다시', '이번', '직접', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'by', 'before', 'until', 'possible', 'possibly']);
  const TIME_WORD_RE = /^(?:\d+(?:[.:]\d+)?(?:일|시간|시|분|초|주|달|개월|년|days?|hours?|minutes?|h|m)?|자정|새벽|아침|정오|오전|오후|저녁|밤|내일|모레|오늘|지금|곧|midnight|dawn|dusk|noon|tonight|tomorrow)$/;
  const likeTokens = (text = '') => {
    const out = new Set();
    (String(text || '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).forEach((w) => {
      let t = w;
      const m = /[가-힣]$/.test(t) ? t.match(PARTICLE_RE) : null;
      if (m && t.length - m[0].length >= 2) t = t.slice(0, -m[0].length);
      if (t.length < 2 || LIKE_STOP.has(t) || TIME_WORD_RE.test(t)) return;
      out.add(t);
    });
    return out;
  };
  const bigramsOf = (text = '') => {
    const s = normalizeKey(text).replace(/\s+/g, '');
    const out = new Set();
    for (let i = 0; i < s.length - 1; i += 1) out.add(s.slice(i, i + 2));
    return out;
  };
  const dice = (a, b) => {
    if (!a.size || !b.size) return 0;
    let n = 0;
    a.forEach((x) => { if (b.has(x)) n += 1; });
    return (2 * n) / (a.size + b.size);
  };
  const sameThing = (a = '', b = '') => {
    const ka = normalizeKey(a);
    const kb = normalizeKey(b);
    if (!ka || !kb) return false;
    if (ka === kb) return true;
    if (ka.length >= 8 && kb.length >= 8 && (ka.startsWith(`${kb} `) || kb.startsWith(`${ka} `))) return true;
    const ta = likeTokens(a);
    const tb = likeTokens(b);
    let shared = 0;
    ta.forEach((x) => { if (tb.has(x)) shared += 1; });
    const small = Math.min(ta.size, tb.size);
    if (small && shared >= 2 && shared / small >= 0.6) return true;
    return dice(bigramsOf(a), bigramsOf(b)) >= 0.75;
  };
  const nearText = (a = '', b = '') => normalizeKey(a) === normalizeKey(b) || dice(bigramsOf(a), bigramsOf(b)) >= 0.6;
  // The kind of environment change a text describes: the kind named earliest in it.
  const aspectOf = (text = '') => {
    const s = String(text || '');
    let best = null;
    COND_ASPECTS.forEach(([id, , , re]) => {
      const m = re.exec(s);
      if (m && (!best || m.index < best.index)) best = { id, index: m.index };
    });
    return best ? best.id : '';
  };
  const aspectMeta = (id = '') => COND_ASPECTS.find(a => a[0] === id) || null;

  // ── Clauses of one condition line ──
  // "가게 문이 열린 채이고, 발소리가 넘어옴; 응답 없음" holds three facts. Split at ";" and at ", "
  // (never inside brackets) and keep each mark, so a line can lose a clause and still read whole.
  const clausePartsOf = (text = '') => {
    const s = String(text || '');
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < s.length; i += 1) {
      const ch = s[i];
      if (ch === '(' || ch === '（' || ch === '[') depth += 1;
      else if (ch === ')' || ch === '）' || ch === ']') depth = Math.max(0, depth - 1);
      else if (depth === 0 && (ch === ';' || ch === '；' || ch === '，' || (ch === ',' && /\s/.test(s[i + 1] || '')))) {
        let j = i + 1;
        while (j < s.length && /\s/.test(s[j])) j += 1;
        parts.push({ text: s.slice(start, i).trim(), sep: s.slice(i, j) });
        start = j;
        i = j - 1;
      }
    }
    parts.push({ text: s.slice(start).trim(), sep: '' });
    return parts.filter(p => p.text);
  };
  // A clause that lost the clause after it ends as a note, not mid-sentence:
  // "열린 채이고" → "열린 채", "잠겼고" → "잠겼음", "차갑고" → "차가움", "울리며" → "울림".
  const CLAUSE_TAIL_RE = /(?:으면서|면서|으며|며|는데|은데|지만|고)$/;
  const NOUN_GO_RE = /(?:창고|광고|최고|금고|경고|원고|재고|공고|냉장고|격납고)$/;
  const IRREGULAR_B_RE = /[갑겁껍둡럽롭볍깝답덥춥쉽겹곱]$/;
  const jongOf = ch => ((ch || '').charCodeAt(0) - 0xAC00) % 28;
  const withJong = (ch, jong) => String.fromCharCode(ch.charCodeAt(0) - jongOf(ch) + jong);
  const closeClause = (text = '') => {
    const s = String(text || '').trim().replace(/[\s,，;；]+$/, '');
    if (/채(?:이고|이며|이면서|로)$/.test(s)) return s.replace(/(채)(?:이고|이며|이면서|로)$/, '$1');
    const m = CLAUSE_TAIL_RE.exec(s);
    if (!m || NOUN_GO_RE.test(s)) return s;
    const stem = s.slice(0, m.index);
    const last = stem.slice(-1);
    if (!/[가-힣]/.test(last)) return s;
    const head = stem.slice(0, -1);
    const jong = jongOf(last);
    if (jong === 0) return `${head}${withJong(last, 16)}`;
    if (jong === 8) return `${head}${withJong(last, 10)}`;
    if (jong === 17 && IRREGULAR_B_RE.test(last)) return `${head}${withJong(last, 0)}움`;
    return `${stem}음`;
  };
  const classifyWorldLine = (subject = '', text = '') => {
    if (RULE_SUBJECT_RE.test(subject)) return 'rule';
    const stripped = String(text || '').replace(TRANSIENT_TIMER_LIMIT_RE, ' ');
    return RULE_RE.test(stripped) ? 'rule' : 'condition';
  };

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
        cast: sanitizeCastList(packet?.cast || [], 12),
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
    ripples: [],
    timeline: { current: '', calendar: '', marks: [] },
    genre: { v: GENRE_MODEL_VERSION, kwV: GENRE_KW_VERSION, horrorV: GENRE_HORROR_KW_VERSION, weights: {}, updatedTurn: 0 },
    codex: null,
    meta: { lastTurnIdx: 0, turnIds: {}, lastLoc: '', aiRuns: 0, lastAiTurn: 0, lastAiAt: 0, lastError: '' }
  });
  const normalizeState = (raw = {}, scopeId = 'global') => {
    const base = emptyState(scopeId);
    const src = raw && typeof raw === 'object' ? raw : {};
    const { offscreen: _dropOffscreen, ...rest } = src;
    const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    const { lastCast: _dropLastCast, ...metaRest } = obj(src.meta);
    const rawGenre = obj(src.genre);
    const needsGenreMigration = Number(rawGenre.v || 0) < GENRE_MODEL_VERSION;
    const needsGenreKwCleanup = Number(rawGenre.kwV || 0) < GENRE_KW_VERSION;
    const needsHorrorKwCleanup = Number(rawGenre.horrorV || 0) < GENRE_HORROR_KW_VERSION;
    const migratedWeights = needsGenreMigration ? {} : { ...obj(rawGenre.weights) };
    if (!needsGenreMigration && needsGenreKwCleanup && migratedWeights.fantasy) {
      delete migratedWeights.fantasy;
    }
    if (!needsGenreMigration && needsHorrorKwCleanup && migratedWeights.horror) {
      delete migratedWeights.horror;
    }
    const st = tidyWorld({
      ...base,
      ...rest,
      scopeId,
      regions: obj(src.regions),
      rules: ensureArray(src.rules),
      factions: obj(src.factions),
      clocks: ensureArray(src.clocks),
      events: ensureArray(src.events),
      ripples: ensureArray(src.ripples)
        .filter(r => r && typeof r === 'object' && textOf(r.text || r.subject))
        .slice(-12)
        .map(r => ({
          id: String(r.id || normalizeKey(`${r.subject || ''}|${r.category || ''}`)),
          subject: compactText(r.subject || 'World', 60),
          category: String(r.category || 'mood'),
          text: compactText(r.text || '', 160),
          startTurn: Math.max(0, Number(r.startTurn || 0)),
          durationTurns: Math.max(2, Number(r.durationTurns || 10)),
          mended: Boolean(r.mended),
          mendedAtTurn: Math.max(0, Number(r.mendedAtTurn || 0)),
        })),
      timeline: { ...base.timeline, ...obj(src.timeline), marks: ensureArray(src.timeline?.marks) },
      genre: { v: GENRE_MODEL_VERSION, kwV: GENRE_KW_VERSION, horrorV: GENRE_HORROR_KW_VERSION, weights: migratedWeights, updatedTurn: Number(rawGenre.updatedTurn || 0) },
      codex: src.codex && typeof src.codex === 'object' ? src.codex : null,
      meta: { ...base.meta, ...metaRest, turnIds: { ...obj(src.meta?.turnIds) } }
    });
    if (needsGenreMigration && (st.rules.length || st.events.length || st.clocks.length)) {
      const evidence = [
        ...st.rules.map(r => r.text),
        ...st.events.map(e => e.text),
        ...st.clocks.map(c => `${c.label} ${c.text}`)
      ].join(' ');
      if (textOf(evidence)) scoreGenre(st, evidence, Number(st.meta?.lastTurnIdx || 0));
    }
    return st;
  };

  const TRANSIENT_REGION_PAREN_RE = /\s*\((?:문\s*(?:열림|닫힘|반쯤)|불\s*(?:꺼짐|켜짐)|비|바람|밤|낮|흐림|맑음|어둠|조용)[^)]*\)\s*$/i;
  const MOVEMENT_VERB_RE = /(?:귀가|이동|출발|도착|퇴장|진입|향함|나감|들어감|떠남|복귀|방문)\s*$/;
  const repairParenFragment = (raw = '') => {
    let s = textOf(raw);
    if (!s) return '';
    s = s.replace(TRANSIENT_REGION_PAREN_RE, '').trim();
    const opens = (s.match(/\(/g) || []).length;
    const closes = (s.match(/\)/g) || []).length;
    if (opens > closes) s = s.replace(/\s*\([^)]*$/, '').trim();
    else if (closes > opens) s = s.replace(/^[^(]*\)\s*/, '').replace(/\)$/, '').trim();
    return textOf(s);
  };
  const sanitizeRegionName = (raw = '') => {
    let s = repairParenFragment(raw);
    if (!s) return '';
    if (/(?:→|->|=>)/.test(s)) {
      const segs = s.split(/\s*(?:→|->|=>)\s*/).map(x => repairParenFragment(x)).filter(Boolean);
      const last = segs[segs.length - 1] || '';
      if (last && !MOVEMENT_VERB_RE.test(last) && last.length <= 28) {
        s = last;
      } else {
        s = [...segs].reverse().find(seg => seg && !MOVEMENT_VERB_RE.test(seg) && seg.length <= 28)
          || segs.find(seg => seg && !MOVEMENT_VERB_RE.test(seg))
          || '';
      }
      s = repairParenFragment(s);
    }
    if (!s || MOVEMENT_VERB_RE.test(s)) return '';
    return s;
  };
  // "종탑 광장 > 동쪽 계단" or "왕도/성문" → leaf "동쪽 계단", parent "종탑 광장" (never splits inside parens).
  const splitLocation = (loc = '') => {
    const raw = String(loc || '');
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const ch = raw[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0 && (ch === '>' || ch === '/' || ch === '›' || ch === '»' || ch === ',' || ch === '·')) {
        const seg = sanitizeRegionName(raw.slice(start, i));
        if (seg) parts.push(seg);
        start = i + 1;
      }
    }
    const tail = sanitizeRegionName(raw.slice(start));
    if (tail) parts.push(tail);
    if (!parts.length) return { name: '', parent: '' };
    return { name: compactText(parts[parts.length - 1], 60), parent: parts.length > 1 ? compactText(parts[parts.length - 2], 60) : '' };
  };
  const ensureRegion = (state, name, turnIdx, parent = '') => {
    const cleanName = sanitizeRegionName(name);
    const key = normalizeKey(cleanName);
    if (!key) return null;
    if (!state.regions[key]) state.regions[key] = { key, name: cleanName, parent: '', firstSeen: turnIdx, lastSeen: turnIdx, visits: 0, conditions: [], cast: [] };
    const r = state.regions[key];
    r.lastSeen = Math.max(Number(r.lastSeen || 0), turnIdx);
    const cleanParent = sanitizeRegionName(parent);
    if (cleanParent && normalizeKey(cleanParent) !== key && !r.parent) r.parent = cleanParent;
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
  // The region a subject names: an exact name, else the longest region name inside it, else the shortest one containing it.
  const regionFor = (state, subject = '') => {
    const key = normalizeKey(subject);
    if (!key) return null;
    if (state.regions[key]) return state.regions[key];
    const all = Object.values(state.regions).filter(r => r.key.length >= 2);
    // On a tie the later name wins: in "시계탑 기계실" the room is more specific than the tower.
    const inside = all.filter(r => key.includes(r.key)).sort((a, b) => (b.key.length - a.key.length) || (key.lastIndexOf(b.key) - key.lastIndexOf(a.key)))[0];
    return inside || all.filter(r => r.key.includes(key)).sort((a, b) => a.key.length - b.key.length)[0] || null;
  };
  // "1302호" and "1302호 거실 바닥" are the same place; so are two subjects inside one known region.
  const unitRootOf = (s = '') => {
    const m = /^(\d+호|[가-힣A-Za-z0-9]{1,8}(?:호|동|관|층))\s+/.exec(textOf(s));
    return m ? normalizeKey(m[1]) : '';
  };
  const samePlace = (state, a = '', b = '') => {
    const ka = normalizeKey(a);
    const kb = normalizeKey(b);
    if (!ka || !kb) return ka === kb;
    if (ka === kb || ka.startsWith(`${kb} `) || kb.startsWith(`${ka} `)) return true;
    const ra = regionFor(state, a);
    const rb = regionFor(state, b);
    return Boolean(ra && rb && ra.key === rb.key);
  };
  // "배추밭" is "마을 가게 뒤편 배추밭" without its qualifiers: the same last word, the rest in front.
  // "다빈의 집 마루" is a part of "다빈의 집", not another name for it; a one-letter word ("집", "방")
  // is too common to name one place.
  const sameNameOf = (a = '', b = '') => {
    const ka = normalizeKey(a);
    const kb = normalizeKey(b);
    if (!ka || !kb) return false;
    if (ka === kb) return true;
    const [long, short] = ka.length >= kb.length ? [ka, kb] : [kb, ka];
    return short.replace(/\s+/g, '').length >= 2 && long.endsWith(` ${short}`);
  };
  // Conditions take one name per place: a region's (from LOC), else the name the place's
  // conditions already go by, so one field does not show up as "배추밭" and as its full name.
  const placeNameFor = (state, subject = '') => {
    const name = compactText(subject, 60);
    const key = normalizeKey(name);
    if (!key || key === 'world' || state.regions[key]) return name;
    const region = Object.values(state.regions)
      .filter(r => r && r.name && normalizeKey(r.name) !== key && sameNameOf(r.name, name))
      .sort((a, b) => Number(b.lastSeen || 0) - Number(a.lastSeen || 0))[0];
    if (region) return compactText(region.name, 60);
    if (state.rules.some(r => r.kind === 'condition' && normalizeKey(r.subject) === key)) return name;
    const known = state.rules
      .filter(r => r.kind === 'condition' && normalizeKey(r.subject) !== key && sameNameOf(r.subject, name))
      .sort((a, b) => Number(b.turnIdx || 0) - Number(a.turnIdx || 0))[0];
    return known ? known.subject : name;
  };
  const upsertRule =(state, subject, text, kind, turnIdx) => {
    if (kind === 'condition') return upsertCondition(state, subject, text, turnIdx);
    const value = compactText(text, 180);
    const key = normalizeKey(`${subject}|${value}`);
    if (!normalizeKey(value)) return null;
    // The same rule written again (or nearly so) counts as another sighting.
    const existing = state.rules.find(r => r.key === key)
      || state.rules.find(r => r.kind === 'rule' && nearText(r.text, value));
    if (existing) {
      existing.hits += 1;
      existing.turnIdx = Math.max(existing.turnIdx, turnIdx);
      if (existing.kind !== 'rule') { existing.kind = 'rule'; delete existing.aspect; }
      return existing;
    }
    const row = { key, subject: compactText(subject, 60), text: value, kind: 'rule', turnIdx, firstSeen: turnIdx, hits: 1 };
    state.rules.push(row);
    return row;
  };
  // The older line without the clauses a newer line at the same place tells again: the same kind
  // of change, or nearly the same words. Between rooms of one unit only passing weather, light,
  // sound or smell counts as the same kind. Returns '' when nothing is left, the line itself when
  // nothing is told again.
  const withoutRestated = (oldText = '', fresh = [], { ambientOnly = false } = {}) => {
    const parts = clausePartsOf(oldText);
    if (!parts.length || !fresh.length) return oldText;
    const keep = parts.filter((p) => {
      const a = aspectOf(p.text);
      if (a && (!ambientOnly || PASSING_ASPECTS.has(a)) && fresh.some(f => f.aspect === a)) return false;
      return !fresh.some(f => sameClause(p.text, f.text));
    });
    if (keep.length === parts.length) return oldText;
    if (!keep.length) return '';
    return keep.map((p, i) => (i < keep.length - 1 ? `${p.text}${p.sep}` : (p.sep ? closeClause(p.text) : p.text))).join('');
  };
  // A newer condition replaces older ones at the same place that describe the same kind of change
  // (sky, light, sound…) or nearly the same thing, clause by clause: "문은 닫혀 있음" told again
  // leaves the older "벌레 소리만 남은 정적, 문은 닫혀 있음" its sound. A place goes by one name,
  // and one line told twice in a turn is one row. A fact seen three times that is not passing
  // weather, light, sound or smell becomes a rule.
  const upsertCondition = (state, rawSubject, text, turnIdx) => {
    const value = compactText(text, 180);
    if (!normalizeKey(value)) return null;
    const subject = placeNameFor(state, rawSubject);
    const key = normalizeKey(`${subject}|${value}`);
    const existing = state.rules.find(r => r.key === key);
    if (existing) {
      existing.hits += 1;
      existing.turnIdx = Math.max(existing.turnIdx, turnIdx);
      settleCondition(existing);
      return existing;
    }
    const twin = state.rules.find(r => r.kind === 'condition' && Number(r.turnIdx || 0) === turnIdx
      && samePlace(state, r.subject, subject) && nearText(r.text, value));
    if (twin) return twin;
    const aspect = aspectOf(value);
    const subj = normalizeKey(subject);
    const subjRoot = unitRootOf(subject);
    const isAmbient = PASSING_ASPECTS.has(aspect);
    const fresh = clausePartsOf(value).map(p => ({ text: p.text, aspect: aspectOf(p.text) }));
    const rows = state.rules;
    state.rules = rows.filter((r) => {
      // Only older lines are replaced; two lines of one turn describe two different things.
      if (r.kind !== 'condition' || Number(r.turnIdx || 0) >= turnIdx) return true;
      const rAspect = r.aspect ?? aspectOf(r.text);
      if (normalizeKey(r.subject) === subj && (!aspect || !rAspect || rAspect === aspect)) return false;
      const sameUnit = Boolean(subjRoot && subjRoot === unitRootOf(r.subject));
      if (isAmbient && rAspect === aspect && sameUnit) return false;
      const near = samePlace(state, r.subject, subject);
      if (!near && !sameUnit) return true;
      if (near && aspect && rAspect === aspect) return false;
      if (near && nearText(r.text, value)) return false;
      const rest = withoutRestated(r.text, fresh, { ambientOnly: !near });
      if (rest === r.text) return true;
      const restText = compactText(rest, 180);
      const restKey = normalizeKey(`${r.subject}|${restText}`);
      if (!normalizeKey(restText) || rows.some(x => x !== r && x.key === restKey)) return false;
      Object.assign(r, { text: restText, aspect: aspectOf(restText), key: restKey });
      return true;
    });
    const row = { key, subject: compactText(subject, 60), text: value, kind: 'condition', aspect, turnIdx, firstSeen: turnIdx, hits: 1 };
    state.rules.push(row);
    const here = state.rules.filter(r => r.kind === 'condition' && samePlace(state, r.subject, subject))
      .sort((a, b) => Number(b.turnIdx || 0) - Number(a.turnIdx || 0));
    if (here.length > CONDITIONS_PER_PLACE) {
      const drop = new Set(here.slice(CONDITIONS_PER_PLACE));
      state.rules = state.rules.filter(r => !drop.has(r));
    }
    return row;
  };
  const settleCondition = (row) => {
    if (row && row.kind === 'condition' && row.hits >= 3 && !NON_SETTLING_ASPECTS.has(row.aspect || aspectOf(row.text)) && !isTransientSceneCondition(row.subject, row.text)) {
      row.kind = 'rule';
      delete row.aspect;
    }
    return row;
  };
  // Region condition lists follow the same rule: one entry per kind of change.
  const pushCondition = (list, text, turnIdx, limit) => {
    const value = compactText(text, 160);
    if (!normalizeKey(value)) return ensureArray(list);
    const aspect = aspectOf(value);
    const next = ensureArray(list).filter(item => !nearText(item?.text, value) && !(aspect && aspectOf(item?.text) === aspect));
    next.push({ text: value, turnIdx });
    return next.sort((a, b) => Number(a.turnIdx || 0) - Number(b.turnIdx || 0)).slice(-limit);
  };

  // ── Pressure clocks ──
  // The model rewords the same pending pressure from turn to turn ("A의 재전화 또는 방문",
  // "A의 방문 가능성"). An open clock that names the same thing takes the new wording instead
  // of a second clock opening; the words it went by stay as aliases for RESOLVED keys.
  const clockNames = c => [c.label, c.key, ...ensureArray(c.aliases)].filter(Boolean);
  const clockMatches = (c, label) => clockNames(c).some(n => sameThing(n, label));
  const addAlias = (c, name) => {
    const k = normalizeKey(name);
    if (!k || k === c.key) return;
    c.aliases = [...new Set([...ensureArray(c.aliases), k])].slice(-8);
  };
  const raiseClock = (state, label, body, region, t) => {
    const ck = normalizeKey(label);
    if (!ck) return null;
    const c = state.clocks.find(x => x.key === ck || ensureArray(x.aliases).includes(ck))
      || state.clocks.filter(x => x.status === 'open').sort((a, b) => b.lastSeen - a.lastSeen).find(x => clockMatches(x, label));
    if (!c) {
      const row = { key: ck, label, text: compactText(body, 160), region, openedAt: t, lastSeen: t, ticks: 1, status: 'open', resolvedAt: 0, aliases: [] };
      state.clocks.push(row);
      return row;
    }
    if (normalizeKey(c.label) !== ck) { addAlias(c, c.label); addAlias(c, label); }
    c.label = label;
    if (body) c.text = compactText(body, 160);
    if (region) c.region = region;
    if (c.status === 'resolved') { c.status = 'open'; c.resolvedAt = 0; }
    if (c.lastSeen !== t) c.ticks += 1;
    c.lastSeen = Math.max(Number(c.lastSeen || 0), t);
    return c;
  };
  const resolveClocks = (state, resolvedKey, t) => {
    const ck = normalizeKey(resolvedKey);
    if (!ck) return;
    state.clocks.forEach((c) => {
      if (c.status !== 'open') return;
      const names = clockNames(c).map(normalizeKey).filter(Boolean);
      const hit = names.some(n => n === ck || (ck.length >= 2 && (n.includes(ck) || ck.includes(n)))) || clockMatches(c, resolvedKey);
      if (hit) { c.status = 'resolved'; c.resolvedAt = t; }
    });
  };
  const quietClock = (c, last) => c.status === 'open' && (Number(last || 0) - Number(c.lastSeen || 0)) >= CLOCK_QUIET_TURNS;

  // Saved state from older versions: whole lines keyed by their first 24 characters, a new clock
  // for every rewording, conditions that pile up per subject, and rules pushed out by conditions.
  // Repair it in place on every load; a second pass only finds what the first one left.
  const tidyWorld = (state) => {
    const resplit = (subject, text) => {
      const { key, text: rest } = splitLine(subject, text);
      if (key === textOf(subject) && rest === textOf(text)) return { subject, text };
      return { subject: key || regionFor(state, rest)?.name || 'World', text: rest };
    };
    const rows = ensureArray(state.rules).filter(r => r && typeof r === 'object' && normalizeKey(r.text)).map((r) => {
      const { subject, text } = resplit(textOf(r.subject), textOf(r.text));
      const transient = isTransientSceneCondition(subject, text);
      const kind = !transient && (r.kind === 'rule' || classifyWorldLine(subject, text) === 'rule') ? 'rule' : 'condition';
      return { ...r, subject: compactText(subject, 60), text: compactText(text, 180), kind, key: normalizeKey(`${subject}|${compactText(text, 180)}`), turnIdx: Number(r.turnIdx || 0), firstSeen: Number(r.firstSeen ?? r.turnIdx ?? 0), hits: Math.max(1, Number(r.hits || 1)) };
    });
    state.rules = [];
    rows.filter(r => r.kind === 'rule').forEach((r) => {
      const prev = state.rules.find(x => x.key === r.key || nearText(x.text, r.text));
      if (prev) {
        prev.hits += r.hits;
        prev.turnIdx = Math.max(prev.turnIdx, r.turnIdx);
        prev.firstSeen = Math.min(prev.firstSeen, r.firstSeen);
      } else {
        const { aspect: _a, ...rest } = r;
        state.rules.push(rest);
      }
    });
    rows.filter(r => r.kind === 'condition').sort((a, b) => a.turnIdx - b.turnIdx).forEach((r) => {
      const row = upsertCondition(state, r.subject, r.text, r.turnIdx);
      if (row && row.kind === 'condition') {
        row.firstSeen = Math.min(row.firstSeen, r.firstSeen);
        row.hits = Math.max(row.hits, r.hits);
        settleCondition(row);
      }
    });
    const cleanRegions = {};
    Object.values(state.regions).forEach((region) => {
      if (!region || typeof region !== 'object') return;
      const cleanName = sanitizeRegionName(region.name || '');
      let cleanParent = sanitizeRegionName(region.parent || '');
      const ck = normalizeKey(cleanName);
      if (!ck) return;
      if (normalizeKey(cleanParent) === ck) cleanParent = '';
      const conds = ensureArray(region.conditions).slice().sort((a, b) => Number(a?.turnIdx || 0) - Number(b?.turnIdx || 0))
        .reduce((list, c) => pushCondition(list, c?.text, Number(c?.turnIdx || 0), LIMITS.conditions), []);
      const existing = cleanRegions[ck];
      if (!existing) {
        cleanRegions[ck] = {
          ...region,
          key: ck,
          name: cleanName,
          parent: cleanParent,
          conditions: conds
        };
      } else {
        existing.visits = Number(existing.visits || 0) + Number(region.visits || 0);
        existing.firstSeen = Math.min(Number(existing.firstSeen || 0), Number(region.firstSeen || 0));
        existing.lastSeen = Math.max(Number(existing.lastSeen || 0), Number(region.lastSeen || 0));
        if (!existing.parent && cleanParent) existing.parent = cleanParent;
        conds.forEach((c) => { existing.conditions = pushCondition(existing.conditions, c.text, Number(c.turnIdx || 0), LIMITS.conditions); });
      }
    });
    state.regions = cleanRegions;

    // Merge until nothing changes: a later wording can bridge two that did not match each other.
    let clocks = ensureArray(state.clocks).filter(c => c && typeof c === 'object' && normalizeKey(c.label || c.key))
      .filter((c) => {
        if (c.status === 'open') {
          const combined = `${c.label || ''} ${c.text || ''}`;
          if (NON_DEADLINE_KKAJI_RE.test(combined) && !hasDeadlineSignal(combined)) return false;
        }
        return true;
      })
      .map((c) => {
        const { key, text } = splitLine(textOf(c.label), textOf(c.text));
        const label = compactText(key || shortLabel(text || c.label), 80);
        const body = key ? text : (normalizeKey(text) !== normalizeKey(label) ? text : '');
        const out = { ...c, label, text: compactText(body, 160), aliases: ensureArray(c.aliases), ticks: Math.max(1, Number(c.ticks || 1)), openedAt: Number(c.openedAt || 0), lastSeen: Number(c.lastSeen || 0), resolvedAt: Number(c.resolvedAt || 0) };
        if (!out.key) out.key = normalizeKey(label);
        if (normalizeKey(label) !== out.key) addAlias(out, label);
        return out;
      })
      .sort((a, b) => a.openedAt - b.openedAt || a.lastSeen - b.lastSeen);
    for (let changed = true; changed;) {
      changed = false;
      const merged = [];
      clocks.forEach((c) => {
        const into = merged.find(m => m.status === c.status && clockNames(c).some(n => clockMatches(m, n)));
        if (!into) { merged.push(c); return; }
        changed = true;
        const newer = c.lastSeen >= into.lastSeen ? c : into;
        [into.label, into.key, c.label, c.key, ...ensureArray(c.aliases)].forEach(n => addAlias(into, n));
        into.label = newer.label;
        into.text = newer.text || into.text;
        into.region = newer.region || into.region;
        into.openedAt = Math.min(into.openedAt, c.openedAt);
        into.lastSeen = Math.max(into.lastSeen, c.lastSeen);
        into.resolvedAt = Math.max(into.resolvedAt, c.resolvedAt);
        into.ticks += c.ticks;
        into.aliases = into.aliases.filter(x => x !== into.key);
      });
      clocks = merged;
    }
    state.clocks = clocks;
    return state;
  };
  const scanFactions = (text = '') => {
    const src = String(text || '');
    const out = [];
    let m;
    FACTION_SCAN_RE.lastIndex = 0;
    while ((m = FACTION_SCAN_RE.exec(src))) {
      const name = textOf(m[1]);
      if (name && !FACTION_KO_STOP_RE.test(name)) out.push(name);
    }
    FACTION_SCAN_EN_RE.lastIndex = 0;
    while ((m = FACTION_SCAN_EN_RE.exec(src))) {
      const name = textOf(m[1]).replace(/^(?:The|A|An)\s+/i, '');
      if (name && !FACTION_EN_STOP_RE.test(m[1]) && /\s/.test(name)) out.push(name);
    }
    FACTION_SCAN_EN_OF_RE.lastIndex = 0;
    while ((m = FACTION_SCAN_EN_OF_RE.exec(src))) {
      const name = textOf(m[1]);
      if (name) out.push(name);
    }
    return uniqueTexts(out, 6);
  };
  const matchesGenreKw = (lowerText, kw) => {
    if (kw === '마법') return /마법(?!\s*(?:처럼|같이|같은|같았|같다|같아))/.test(lowerText);
    if (kw === 'magic') {
      const stripped = lowerText.replace(/\b(?:like|as\s+if\s+by)\s+magic\b/g, ' ');
      return /(?:^|[^a-z0-9_])magic(?:$|[^a-z0-9_])/.test(stripped);
    }
    if (/^[a-z0-9_ ]+$/.test(kw)) {
      const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9_])${esc}(?:$|[^a-z0-9_])`).test(lowerText);
    }
    return lowerText.includes(kw);
  };
  const scoreGenre = (state, text, turnIdx) => {
    const lower = String(text || '').toLowerCase();
    if (!lower) return;
    const weights = state.genre.weights;
    Object.keys(weights).forEach((g) => { weights[g] = Number((Number(weights[g] || 0) * GENRE_DECAY).toFixed(4)); });
    Object.entries(GENRE_KEYWORDS).forEach(([genre, kws]) => {
      const hits = kws.reduce((n, kw) => n + (matchesGenreKw(lower, kw) ? 1 : 0), 0);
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
  const stableGenreLineOf = (state, limit = 3) => {
    const entries = Object.entries(state.genre.weights || {}).filter(([, w]) => Number(w) > 0).sort((a, b) => b[1] - a[1]);
    if (!entries.length) return '';
    const topW = Number(entries[0][1] || 0);
    const filtered = entries.filter(([, w], idx) => idx === 0 || (Number(w) >= 0.8 && Number(w) >= topW * 0.15));
    return filtered.slice(0, limit).map(([g]) => g.replace(/_/g, ' ')).join(', ');
  };

  // Deterministic ingestion of one analyzed turn.
  // ── World Ripples / Aftershocks (Dusk ripple.js concept: code-driven recovery stages, 0 LLM calls) ──
  const RIPPLE_CATEGORIES = Object.freeze([
    { category: 'damage', duration: 14, re: /화재|불타|붕괴|파괴|폭발|폐허|침수|무너|\b(?:fire|destroy(?:ed)?|collapse[ds]?|ruin(?:ed|s)?)\b/i },
    { category: 'supply', duration: 10, re: /부족|고갈|봉쇄|단절|기근|품귀|배급|\b(?:shortage|blockade|famine|ration(?:s|ed)?)\b/i },
    { category: 'rule', duration: 16, re: /계엄|통금|금지|폐쇄|수배|검문|추방|\b(?:curfew|martial|ban(?:ned)?|lockdown|wanted)\b/i },
    { category: 'gone', duration: 20, re: /사망|전사했|전사함|전사한|전사자|실종|암살|처형|몰락|해체|\b(?:death|assassinated|missing|fallen)\b/i },
    { category: 'mood', duration: 6, re: /공황|폭동|소란|불안|공포|흉흉|시위|\b(?:panic|riot(?:s|ed)?|unrest|fear)\b/i },
  ]);
  const RIPPLE_MEND_RE = /(?:복구|재건|해제|정상화|수습|진압|종식|해결|안정화|rebuilt|restored|lifted|resolved|stabilized)/i;
  const RIPPLE_GONE_MEND_RE = /(?:귀환|생존|부활|발견|돌아|\b(?:returned|found|alive|revived)\b)/i;
  const rippleStageOf = (r, curTurn) => {
    if (!r || r.mended) return '';
    const elapsed = Math.max(0, Number(curTurn || 0) - Number(r.startTurn || 0));
    const ratio = elapsed / Math.max(2, Number(r.durationTurns || 10));
    if (ratio >= 1.0) return '';
    if (ratio < 0.35) return 'fresh';
    if (ratio < 0.75) return 'lingering';
    return 'fading';
  };
  // Where a ripple sits relative to the current scene. 'here': the scene's place, a room inside it or
  // a region containing it; 'away': another known place; 'global': a person gone, or a subject that is
  // not a known place (a faction, "the city"), which can weigh on any scene.
  const regionChainKeys = (state, region) => {
    const keys = [];
    let cur = region;
    for (let depth = 0; cur && depth < 6; depth += 1) {
      if (keys.includes(cur.key)) break;
      keys.push(cur.key);
      cur = cur.parent ? regionFor(state, cur.parent) : null;
    }
    return keys;
  };
  const rippleLocality = (state, r) => {
    if (!r || r.category === 'gone') return 'global';
    const here = textOf(state?.meta?.lastLoc || '');
    const subject = textOf(r.subject || '');
    if (!here || !subject) return 'global';
    if (samePlace(state, subject, here)) return 'here';
    const subjRegion = regionFor(state, subject);
    if (!subjRegion) return 'global';
    const hereRegion = regionFor(state, here);
    if (!hereRegion) return 'global';
    if (regionChainKeys(state, hereRegion).includes(subjRegion.key)) return 'here';
    if (regionChainKeys(state, subjRegion).includes(hereRegion.key)) return 'here';
    return 'away';
  };
  const ingestRipplesFromTurn = (state, p, locName, turnIdx) => {
    const list = ensureArray(state.ripples).slice();
    const lines = [
      ...ensureArray(p.W).map(i => splitLine(i.key, i.text)),
      ...ensureArray(p.N).map(i => splitLine(i.key, i.text)),
    ];
    for (const { key, text } of lines) {
      const subject = compactText(key || locName || 'World', 60);
      const combined = `${subject} ${text}`;
      if (!textOf(text)) continue;
      if (RIPPLE_MEND_RE.test(combined)) {
        const subKey = normalizeKey(subject);
        const allowMendGone = RIPPLE_GONE_MEND_RE.test(combined);
        for (const r of list) {
          if (r.mended) continue;
          if (r.category === 'gone' && !allowMendGone) continue;
          const rKey = normalizeKey(r.subject);
          if ((subKey && rKey && (subKey.includes(rKey) || rKey.includes(subKey))) || normalizeKey(text).includes(rKey)) {
            r.mended = true;
            r.mendedAtTurn = turnIdx;
          }
        }
        continue;
      }
      const cat = RIPPLE_CATEGORIES.find(c => c.re.test(combined));
      if (!cat) continue;
      const id = `${normalizeKey(subject)}:${cat.category}`;
      const prev = list.find(r => r.id === id && !r.mended);
      if (prev) {
        prev.text = compactText(text, 160);
        prev.startTurn = turnIdx;
        prev.durationTurns = cat.duration;
      } else {
        list.push({
          id,
          subject,
          category: cat.category,
          text: compactText(text, 160),
          startTurn: turnIdx,
          durationTurns: cat.duration,
          mended: false,
        });
      }
    }
    for (const resKey of ensureArray(p.resolved)) {
      const rk = normalizeKey(resKey);
      if (!rk) continue;
      for (const r of list) {
        if (!r.mended && (normalizeKey(r.subject).includes(rk) || normalizeKey(r.text).includes(rk))) {
          r.mended = true;
          r.mendedAtTurn = turnIdx;
        }
      }
    }
    state.ripples = list.filter(r => !r.mended || (turnIdx - Number(r.mendedAtTurn || r.startTurn || 0)) <= 4).slice(-12);
  };

  const ingestTurn = (state, turn, cfg = {}) => {
    const t = turn.turnIdx;
    const p = turn.packet;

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
    p.W.forEach((item) => {
      const { key, text: value } = splitLine(item.key, item.text);
      const subject = key || locName || 'World';
      if (!value) return;
      const kind = classifyWorldLine(subject, value);
      const row = upsertRule(state, subject, value, kind, t);
      const target = regionFor(state, subject);
      if (target && kind === 'condition' && row?.kind === 'condition') target.conditions = pushCondition(target.conditions, value, t, LIMITS.conditions);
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
    p.P.forEach((item) => {
      const { key, text } = splitLine(item.key, item.text);
      const label = compactText(key || shortLabel(text), 80);
      const body = text && normalizeKey(text) !== normalizeKey(label) ? text : '';
      if (!hasDeadlineSignal(`${label} ${body}`)) return;
      raiseClock(state, label, body, locName, t);
    });
    p.resolved.forEach(key => resolveClocks(state, key, t));
    if (cfg.trackRipples !== false) ingestRipplesFromTurn(state, p, locName, t);

    // Timeline
    const time = p.time;
    if (time) state.timeline.current = compactText(time, 60);
    if (p.cal) state.timeline.calendar = compactText(p.cal, 60);
    const lastMark = state.timeline.marks[state.timeline.marks.length - 1];
    if ((time || locName) && (!lastMark || lastMark.time !== time || normalizeKey(lastMark.loc) !== normalizeKey(locName))) {
      state.timeline.marks = [...state.timeline.marks.filter(m => m.turnIdx !== t), { turnIdx: t, time: compactText(time, 60), loc: locName }].slice(-LIMITS.marks);
    }

    if (cfg.trackGenre !== false) scoreGenre(state, [p.s, ...p.W.map(i => i.text), ...p.N.map(i => i.text)].join(' '), t);

    trimState(state, cfg);
    state.meta.lastTurnIdx = Math.max(Number(state.meta.lastTurnIdx || 0), t);
    if (locName) state.meta.lastLoc = locName;
    rememberTurnId(state.meta, t, turn.id);
  };
  // L1 episodes condense several turns; their structural W facts are the durable world rules.
  // Episode conditions are history (older than the live turns), so only rules are taken.
  const ingestEpisode = (state, episode = {}, cfg = {}) => {
    const packet = episode?.packet && typeof episode.packet === 'object' ? episode.packet : {};
    const t = Math.max(0, Math.floor(Number(episode?.endTurnIdx ?? state.meta.lastTurnIdx ?? 0)) || 0);
    let added = 0;
    // An episode's W lines are its persistent setting facts; only passing weather, light, sound
    // or smell is left out.
    axisItems(packet, 'W').forEach((item) => {
      const { key, text: value } = splitLine(item.key, item.text);
      if (!value) return;
      if (isTransientSceneCondition(key, value)) return;
      if (classifyWorldLine(key, value) !== 'rule' && NON_SETTLING_ASPECTS.has(aspectOf(value))) return;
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
    // Rules and conditions have their own room, so a run of weather lines cannot push rules out.
    const ruleRows = state.rules.filter(r => r.kind === 'rule');
    const envRows = state.rules.filter(r => r.kind !== 'rule');
    if (ruleRows.length > LIMITS.rules || envRows.length > LIMITS.environment) {
      state.rules = [
        ...ruleRows.sort((a, b) => (b.turnIdx + b.hits) - (a.turnIdx + a.hits)).slice(0, LIMITS.rules),
        ...envRows.sort((a, b) => b.turnIdx - a.turnIdx).slice(0, LIMITS.environment)
      ];
    }
    if (state.clocks.length > LIMITS.clocks) {
      state.clocks = state.clocks.sort((a, b) => (a.status === b.status ? b.lastSeen - a.lastSeen : (a.status === 'open' ? -1 : 1))).slice(0, LIMITS.clocks);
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
  const allAspectsOf = (text = '') => {
    const s = String(text || '');
    const out = new Set();
    COND_ASPECTS.forEach(([id, , , re]) => { if (re.test(s)) out.add(id); });
    return out;
  };
  const stemTokensOf = (text = '') => {
    const out = new Set();
    for (const w of (String(text || '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])) {
      let s = w;
      const isHangul = /[가-힣]/.test(s);
      const m = isHangul && /[가-힣]$/.test(s) ? s.match(PARTICLE_RE) : null;
      if (m && s.length - m[0].length >= 2) s = s.slice(0, -m[0].length);
      if (isHangul) {
        if (s.length >= 2) out.add(s.slice(0, 2));
      } else {
        if (/^[a-z]{4,}$/.test(s)) s = s.replace(/(?:ing|ed|es|s)$/, '');
        if (s.length >= 3) out.add(s);
      }
    }
    return out;
  };
  // Two clauses that tell the same fact: nearly the same spelling, or most word stems shared
  // ("복도 쪽 문은 그대로 닫혀 있음" / "복도 문은 루아가 잠근 채 닫혀 있음").
  const sameClause = (x = '', y = '') => {
    if (nearText(x, y) || dice(bigramsOf(x), bigramsOf(y)) >= 0.45) return true;
    const sx = stemTokensOf(x);
    const sy = stemTokensOf(y);
    let shared = 0;
    sx.forEach((k) => { if (sy.has(k)) shared += 1; });
    const minT = Math.min(sx.size, sy.size);
    return minT >= 2 && ((shared >= 2 && shared / minT >= 0.5) || (shared >= 3 && shared / minT >= 0.35));
  };
  const overlapsCondition = (existingText = '', candidateText = '') => {
    if (nearText(existingText, candidateText)) return true;
    const ca = String(existingText || '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean);
    const cb = String(candidateText || '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean);
    return ca.some(x => cb.some(y => sameClause(x, y)));
  };
  // Conditions around the scene now: the current place's own list first, then lines from the last
  // few turns; one line per kind of change at a place, avoiding repeated or overlapping clauses.
  const currentConditions = (state, turnsBack = 3) => {
    const last = Number(state.meta.lastTurnIdx || 0);
    const here = state.regions[normalizeKey(state.meta.lastLoc)] || null;
    const picked = [];
    const add = (text, subject, turnIdx) => {
      if (!normalizeKey(text)) return;
      const aspect = aspectOf(text);
      const aspects = allAspectsOf(text);
      const place = subject || state.meta.lastLoc || '';
      if (picked.some((p) => {
        if (overlapsCondition(p.text, text)) return true;
        if (samePlace(state, p.place, place)) {
          if (aspects.size === 1 && [...aspects].every(a => p.aspects.has(a))) return true;
          if (aspect && p.aspect === aspect && aspects.size <= 1 && p.aspects.size <= 1) return true;
        }
        return false;
      })) return;
      picked.push({ text, subject, place, aspect, aspects, turnIdx });
    };
    ensureArray(here?.conditions).slice().reverse().forEach(c => add(c?.text, '', Number(c?.turnIdx || 0)));
    state.rules.filter(r => r.kind === 'condition' && last - r.turnIdx <= turnsBack).sort((a, b) => b.turnIdx - a.turnIdx)
      .forEach((r) => {
        if (state.meta.lastLoc && r.subject && !samePlace(state, r.subject, state.meta.lastLoc) && (last - Number(r.turnIdx || 0)) > 1) return;
        add(r.text, r.subject, r.turnIdx);
      });
    return picked;
  };
  const fitLinesInfo = (header, lines, maxChars) => {
    const picked = [];
    let used = header.length;
    let clipped = false;
    for (const line of lines) {
      if (!line) continue;
      if (used + line.length + 1 > maxChars) {
        clipped = true;
        break;
      }
      picked.push(line);
      used += line.length + 1;
    }
    return { text: picked.length ? `${header}\n${picked.join('\n')}` : '', clipped };
  };
  const pickNewerIsoTime = (a = '', b = '') => {
    const ta = textOf(a);
    const tb = textOf(b);
    const pick = LibraLink?.utils?.time?.pickNewer;
    if (typeof pick === 'function') return pick(ta, tb);
    const parseIso = (s) => {
      const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[\sT]+(\d{1,2}):(\d{2})/);
      return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])) : null;
    };
    const ma = parseIso(ta);
    const mb = parseIso(tb);
    if (ma !== null && mb !== null) return mb > ma ? tb : ta;
    return ta || tb;
  };
  const buildPromptBlocks = (state, cfg = {}, ctx = {}) => {
    const n = MODE_LIMITS[cfg.promptMode] || MODE_LIMITS.balanced;
    const budget = Math.max(300, Number(ctx?.budgetChars > 0 ? ctx.budgetChars : (cfg.promptBudgetChars || 5500)));
    const codex = state.codex || {};
    const last = Number(state.meta.lastTurnIdx || 0);

    const rules = state.rules
      .filter(r => r.kind === 'rule')
      .sort((a, b) => (Number(a.firstSeen || a.turnIdx || 0) - Number(b.firstSeen || b.turnIdx || 0)) || String(a.key || '').localeCompare(String(b.key || '')));
    const lawLines = uniqueTexts([
      ...ensureArray(codex.laws).filter(l => !isTransientSceneCondition('', l)),
      ...rules
        .filter(r => !isTransientSceneCondition(r.subject, r.text))
        .map(r => (normalizeKey(r.subject) && !normalizeKey(r.text).includes(normalizeKey(r.subject)) ? `${r.subject}: ${r.text}` : r.text))
    ], n + 1).map(l => `- Law: ${compactText(l, 160)}`);
    const institutionLines = ensureArray(codex.institutions).slice(0, 4).map(i => (i?.name ? `- Institution (${compactText(i.name, 40)}): ${compactText(i.summary, 140)}` : '')).filter(Boolean);
    const codexFactions = new Map(ensureArray(codex.factions).filter(f => f?.name).map(f => [normalizeKey(f.name), f]));
    const factionLines = cfg.trackFactions === false ? [] : Object.values(state.factions)
      .sort((a, b) => (Number(a.firstSeen || 0) - Number(b.firstSeen || 0)) || String(a.key || '').localeCompare(String(b.key || '')))
      .slice(0, n)
      .map((f) => {
        const c = codexFactions.get(f.key) || {};
        const bits = [c.goal ? `goal ${compactText(c.goal, 80)}` : '', c.stance ? `stance ${compactText(c.stance, 60)}` : '', !c.goal && !c.stance && f.notes.length ? compactText(f.notes[0].text, 90) : ''].filter(Boolean);
        return `- Faction: ${f.name}${bits.length ? ` — ${bits.join('; ')}` : ''}`;
      });
    const codexRegions = new Map(ensureArray(codex.regions).filter(r => r?.name).map(r => [normalizeKey(r.name), r]));
    const regionLines = Object.values(state.regions)
      .filter(r => codexRegions.has(r.key) || r.visits >= 3 || (r.parent && r.visits >= 2))
      .sort((a, b) => (Number(a.firstSeen || 0) - Number(b.firstSeen || 0)) || String(a.key || '').localeCompare(String(b.key || '')))
      .slice(0, n)
      .map((r) => {
        const c = codexRegions.get(r.key);
        return `- Region: ${r.name}${r.parent ? ` (in ${r.parent})` : ''}${c?.summary ? ` — ${compactText(c.summary, 110)}` : ''}`;
      });
    const tone = textOf(codex.tone || '') || (cfg.trackGenre !== false ? stableGenreLineOf(state) : '');
    const archiveLines = [...lawLines, ...institutionLines, ...factionLines, ...regionLines];
    const archiveRes = archiveLines.length
      ? fitLinesInfo('[World Core Codex]\nStable setting ontology. Treat as established world canon unless the user changes it.', [codex.summary ? `- World Focus: ${compactText(codex.summary, 160)}` : '', ...archiveLines, tone ? `- Genre/Tone: ${tone}` : ''], Math.floor(budget * 0.45))
      : { text: '', clipped: false };
    const archive = archiveRes.text;

    const sceneTime = pickNewerIsoTime(state.timeline.current, ctx?.continuityState?.narrative?.sceneTime);
    const conditions = currentConditions(state).slice(0, n).map(c => `- Condition: ${compactText(c.text, 150)}${c.subject && normalizeKey(c.subject) !== normalizeKey(state.meta.lastLoc) ? ` (${c.subject})` : ''}`);
    const clockLines = state.clocks.filter(c => c.status === 'open' && !quietClock(c, last)).sort((a, b) => b.lastSeen - a.lastSeen).slice(0, n)
      .map(c => `- Pressure Clock: ${c.label}${c.text ? ` — ${compactText(c.text, 120)}` : ''} (open since T${c.openedAt}${c.ticks > 1 ? `, raised ${c.ticks}×` : ''})`);
    const eventLines = state.events.filter(e => last - e.turnIdx <= 6).slice(-Math.max(1, n - 1)).reverse().map((e) => {
      const subNorm = normalizeKey(e.subject || '');
      const txtNorm = normalizeKey(e.text || '');
      const prefix = e.subject && (!subNorm || (!txtNorm.startsWith(subNorm) && !txtNorm.includes(subNorm))) ? `${e.subject} — ` : '';
      return `- World Event: ${prefix}${e.text} (T${e.turnIdx})`;
    });
    const lastLocKey = normalizeKey(state.meta.lastLoc || '');
    // A ripple at another place stays out of the scene's pressure; while fresh it is still news.
    const rippleLines = cfg.trackRipples === false ? [] : ensureArray(state.ripples)
      .map(r => ({ r, stage: rippleStageOf(r, last), where: rippleLocality(state, r) }))
      .filter(x => x.stage && (x.where !== 'away' || x.stage === 'fresh'))
      .sort((a, b) => {
        const aLocal = lastLocKey && normalizeKey(a.r.subject).includes(lastLocKey) ? 1 : 0;
        const bLocal = lastLocKey && normalizeKey(b.r.subject).includes(lastLocKey) ? 1 : 0;
        return (Number(b.where !== 'away') - Number(a.where !== 'away')) || (bLocal - aLocal) || (b.r.startTurn - a.r.startTurn);
      })
      .slice(0, 3)
      .map(({ r, stage, where }) => `- Aftershock${where === 'away' ? ' elsewhere' : ''} [${stage}]: ${r.subject} — ${compactText(r.text, 120)}`);
    const liveLines = [
      state.meta.lastLoc || sceneTime ? `- Scene: ${[state.meta.lastLoc, sceneTime, state.timeline.calendar].filter(Boolean).join(' | ')} (T${last})` : '',
      ...conditions,
      ...clockLines,
      ...eventLines,
      ...rippleLines,
      codex.forecast ? `- World Motion: ${compactText(codex.forecast, 160)}` : '',
      ...ensureArray(codex.warnings).slice(0, 4).map(w => `- Watch: ${compactText(w, 140)}`)
    ].filter(Boolean);
    const hasPressure = liveLines.length > 1 || (liveLines.length === 1 && !liveLines[0].startsWith('- Scene:'));
    const liveBudget = Math.max(Math.floor(budget * 0.55), budget - archive.length);
    const liveRes = hasPressure
      ? fitLinesInfo('[World Core Live]\nCurrent world pressure around the scene. Current user input outranks this block.', liveLines, liveBudget)
      : { text: '', clipped: false };
    const live = liveRes.text;
    return {
      archive,
      live,
      archiveClipped: Boolean(archiveRes.clipped),
      liveClipped: Boolean(liveRes.clipped),
      clipped: Boolean(archiveRes.clipped || liveRes.clipped)
    };
  };

  const buildWorldSignals = (state, cfg = {}, ctx = {}) => {
    const { makeDirective, makeFact } = LibraLink.utils.directives;
    const codex = state.codex || {};
    const last = Number(state.meta.lastTurnIdx || 0);
    const storyLang = ['ko', 'ja', 'en'].includes(ctx?.storyLang) ? ctx.storyLang : 'ko';
    const sceneTime = pickNewerIsoTime(state.timeline.current, ctx?.continuityState?.narrative?.sceneTime);
    const directives = [];
    const facts = [];

    // 1) Neutral scene facts (always kept lossless)
    const sceneBits = [state.meta.lastLoc, sceneTime, state.timeline.calendar].filter(Boolean).join(' | ');
    if (sceneBits) {
      const sceneText = storyLang === 'ja'
        ? `場面状況: ${sceneBits} (T${last})`
        : (storyLang === 'en' ? `Scene: ${sceneBits} (T${last})` : `장면 현황: ${sceneBits} (T${last})`);
      facts.push(makeFact({ key: 'world:scene', category: 'world', priority: 82, text: sceneText }));
    }
    currentConditions(state).slice(0, 3).forEach((c, idx) => {
      const cText = `${compactText(c.text, 140)}${c.subject && normalizeKey(c.subject) !== normalizeKey(state.meta.lastLoc) ? ` (${c.subject})` : ''}`;
      if (cText) facts.push(makeFact({ key: `world:cond:${idx}`, category: 'world', priority: 72, text: cText }));
    });
    state.events.filter(e => last - e.turnIdx <= 6).slice(-2).reverse().forEach((e, idx) => {
      const subNorm = normalizeKey(e.subject || '');
      const txtNorm = normalizeKey(e.text || '');
      const prefix = e.subject && (!subNorm || (!txtNorm.startsWith(subNorm) && !txtNorm.includes(subNorm))) ? `${e.subject} — ` : '';
      const eText = `${prefix}${e.text} (T${e.turnIdx})`;
      facts.push(makeFact({ key: `world:evt:${e.turnIdx}:${idx}`, category: 'world', priority: 64, text: eText }));
    });

    // 2) Directives (rules, clocks, ripples, forecast)
    ensureArray(codex.warnings).slice(0, 2).forEach((w, idx) => {
      const rule = compactText(w, 140);
      if (rule) {
        directives.push(makeDirective({
          kind: 'hard',
          priority: 82,
          bypassCooldown: true,
          code: 'world.rule',
          directiveKey: `wc:warn:${idx}`,
          conflictGroup: `wc:warn:${normalizeKey(rule).slice(0, 24)}`,
          params: { rule },
          text: rule,
          source: PLUGIN_ID,
        }));
      }
    });
    state.clocks.filter(c => c.status === 'open' && !quietClock(c, last)).sort((a, b) => b.lastSeen - a.lastSeen).slice(0, 2).forEach((c, idx) => {
      const label = `${c.label}${c.text ? ` — ${compactText(c.text, 90)}` : ''}`;
      directives.push(makeDirective({
        kind: 'gravity',
        priority: idx === 0 ? 68 : 60,
        code: 'world.clock',
        directiveKey: `wc:clock:${c.key || idx}`,
        params: { label },
        text: label,
        source: PLUGIN_ID,
      }));
    });
    const lastLocKey = normalizeKey(state.meta.lastLoc || '');
    // Only ripples that can reach this scene become scene pressure ("직전 사건의 여파가 장면에 남아
    // 있다"); a fresh one somewhere else is passed on as a plain fact about that place.
    const rippleRows = cfg.trackRipples === false ? [] : ensureArray(state.ripples)
      .map(r => ({ r, stage: rippleStageOf(r, last), where: rippleLocality(state, r) }))
      .filter(x => x.stage);
    rippleRows.filter(x => x.where === 'away' && x.stage === 'fresh').slice(0, 1).forEach(({ r }) => {
      const body = `${r.subject} — ${compactText(r.text, 100)} (T${r.startTurn})`;
      const text = storyLang === 'ja' ? `場面外の出来事: ${body}` : (storyLang === 'en' ? `Elsewhere: ${body}` : `장면 밖 소식: ${body}`);
      facts.push(makeFact({ key: `world:away:${r.id || normalizeKey(r.subject)}`, category: 'world', priority: 58, text }));
    });
    if (cfg.trackRipples !== false) rippleRows
      .filter(x => x.where !== 'away')
      .sort((a, b) => {
        const aLocal = lastLocKey && normalizeKey(a.r.subject).includes(lastLocKey) ? 1 : 0;
        const bLocal = lastLocKey && normalizeKey(b.r.subject).includes(lastLocKey) ? 1 : 0;
        return (bLocal - aLocal) || (b.r.startTurn - a.r.startTurn);
      })
      .slice(0, 2)
      .forEach(({ r }, idx) => {
        const label = `${r.subject} — ${compactText(r.text, 100)}`;
        directives.push(makeDirective({
          kind: 'gravity',
          priority: 66,
          code: 'world.ripple',
          directiveKey: `wc:ripple:${r.id || idx}`,
          params: { label },
          text: label,
          source: PLUGIN_ID,
        }));
      });
    if (codex.forecast) {
      const fc = compactText(codex.forecast, 140);
      if (fc) {
        directives.push(makeDirective({
          kind: 'gravity',
          priority: 52,
          directiveKey: 'wc:forecast',
          text: fc,
          source: PLUGIN_ID,
        }));
      }
    }
    return { directives, facts };
  };

  // ══════════════════════════════════════════════════════════════════════════
  // AI codex pass
  // ══════════════════════════════════════════════════════════════════════════
  const evidenceText = (state, turns = [], episodes = []) => {
    // Prompt-cache order: oldest-first stable codex evidence & anchored histories first, volatile per-turn lines last.
    const allEps = ensureArray(episodes);
    const anchoredEps = anchoredTail(allEps, 8, 4);
    const earlierEps = allEps.slice(0, Math.max(0, allEps.length - anchoredEps.length))
      .slice(-12)
      .map(e => compactText(e, 110))
      .filter(Boolean);
    const rules = state.rules
      .slice()
      .sort((a, b) => (Number(a.firstSeen || a.turnIdx || 0) - Number(b.firstSeen || b.turnIdx || 0)) || String(a.key || '').localeCompare(String(b.key || '')))
      .slice(0, 32)
      .map(r => `[${r.kind}] ${r.subject}: ${r.text} (T${r.turnIdx})`);
    const regions = Object.values(state.regions)
      .sort((a, b) => (Number(a.firstSeen || 0) - Number(b.firstSeen || 0)) || String(a.name || '').localeCompare(String(b.name || '')))
      .slice(0, 16)
      .map(r => `${r.name}${r.parent ? ` in ${r.parent}` : ''}${r.conditions.length ? `: ${r.conditions.map(c => c.text).join(' / ')}` : ''}`);
    const factions = Object.values(state.factions)
      .sort((a, b) => (Number(a.firstSeen || 0) - Number(b.firstSeen || 0)) || String(a.name || '').localeCompare(String(b.name || '')))
      .slice(0, 12)
      .map(f => `${f.name}${f.notes.length ? `: ${f.notes.map(x => x.text).join(' / ')}` : ''}`);
    const anchoredTurns = anchoredTail(turns, 16, 8);
    const clocks = state.clocks.slice(0, 12).map(c => `${c.label} [${c.status}]${c.text ? `: ${c.text}` : ''}`);
    const prevCodex = state.codex;
    const prevCodexLines = prevCodex ? [
      `Previous Codex (T${prevCodex.turnIdx}): ${compactText(prevCodex.summary, 220)}`,
      ensureArray(prevCodex.laws).length ? `- Laws: ${ensureArray(prevCodex.laws).slice(0, 8).join(' | ')}` : '',
      ensureArray(prevCodex.institutions).length ? `- Institutions: ${ensureArray(prevCodex.institutions).slice(0, 8).map(i => `${i.name}: ${compactText(i.summary, 90)}`).join(' | ')}` : '',
      ensureArray(prevCodex.factions).length ? `- Factions: ${ensureArray(prevCodex.factions).slice(0, 8).map(f => `${f.name}: ${compactText([f.goal, f.stance].filter(Boolean).join(' / '), 90)}`).join(' | ')}` : '',
      ensureArray(prevCodex.regions).length ? `- Regions: ${ensureArray(prevCodex.regions).slice(0, 10).map(r => `${r.name}: ${compactText(r.summary, 80)}`).join(' | ')}` : '',
      prevCodex.tone ? `- Tone: ${compactText(prevCodex.tone, 80)}` : ''
    ].filter(Boolean).join('\n') : '';
    return [
      earlierEps.length ? `Earlier Arcs (compressed):\n- ${earlierEps.join('\n- ')}` : '',
      anchoredEps.length ? `Episodes:\n- ${anchoredEps.join('\n- ')}` : '',
      rules.length ? `World Facts:\n- ${rules.join('\n- ')}` : '',
      regions.length ? `Regions:\n- ${regions.join('\n- ')}` : '',
      factions.length ? `Factions:\n- ${factions.join('\n- ')}` : '',
      anchoredTurns.length ? `Recent Turns:\n- ${anchoredTurns.join('\n- ')}` : '',
      clocks.length ? `Deadlines:\n- ${clocks.join('\n- ')}` : '',
      genreLineOf(state) ? `Genre Signals: ${genreLineOf(state)}` : '',
      prevCodexLines,
      `Turn: ${state.meta.lastTurnIdx}`,
      state.meta.lastLoc ? `Current Scene: ${state.meta.lastLoc}${state.timeline.current ? ` | ${state.timeline.current}` : ''}` : ''
    ].filter(Boolean).join('\n\n');
  };
  const mergeNamedCodexList = (nextList = [], prevList = [], limit = 8) => {
    const out = [];
    const seen = new Set();
    for (const item of [...ensureArray(nextList), ...ensureArray(prevList)]) {
      const k = normalizeKey(item?.name || '');
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(item);
      if (out.length >= limit) break;
    }
    return out;
  };
  const mergeCodex = (prev = {}, next = {}) => {
    const p = prev && typeof prev === 'object' ? prev : {};
    const n = next && typeof next === 'object' ? next : {};
    return {
      summary: n.summary || p.summary || '',
      laws: uniqueTexts([...ensureArray(n.laws), ...ensureArray(p.laws)], 8).filter(l => !isTransientSceneCondition('', l)),
      institutions: mergeNamedCodexList(n.institutions, p.institutions, 8),
      factions: mergeNamedCodexList(n.factions, p.factions, 8),
      regions: mergeNamedCodexList(n.regions, p.regions, 10),
      tone: n.tone || p.tone || '',
      forecast: n.forecast || p.forecast || '',
      warnings: ensureArray(n.warnings).length ? n.warnings : ensureArray(p.warnings).slice(0, 6),
      turnIdx: Number(n.turnIdx || p.turnIdx || 0),
      at: Number(n.at || now()),
      source: 'ai'
    };
  };
  const normalizeCodex = (parsed = {}, turnIdx = 0) => ({
    summary: compactText(parsed?.summary || '', 240),
    laws: uniqueTexts(ensureArray(parsed?.laws).map(l => compactText(l, 220)).filter(l => !isTransientSceneCondition('', l)), 8),
    institutions: ensureArray(parsed?.institutions).filter(i => i && typeof i === 'object' && i.name).slice(0, 8).map(i => ({ name: compactText(i.name, 60), summary: compactText(i.summary, 200) })),
    factions: ensureArray(parsed?.factions).filter(f => f && typeof f === 'object' && f.name).slice(0, 8).map(f => ({ name: compactText(f.name, 60), goal: compactText(f.goal, 160), stance: compactText(f.stance, 120) })),
    regions: ensureArray(parsed?.regions).filter(r => r && typeof r === 'object' && r.name).slice(0, 10).map(r => ({ name: compactText(r.name, 70), summary: compactText(r.summary, 180) })),
    tone: compactText(parsed?.tone || '', 120),
    forecast: compactText(parsed?.forecast || '', 240),
    warnings: uniqueTexts(ensureArray(parsed?.warnings).map(w => compactText(w, 180)), 6),
    turnIdx,
    at: now(),
    source: 'ai'
  });

  // ══════════════════════════════════════════════════════════════════════════
  // Extension factory
  // ══════════════════════════════════════════════════════════════════════════
  // ══════════════════════════════════════════════════════════════════════════
  // App look: a status window, region cards and a one-screen world dashboard
  // ══════════════════════════════════════════════════════════════════════════
  const WC_CSS = `
.wc{display:flex;flex-direction:column;gap:12px}
.wc>.ext-app-card{margin:0}
.wc-k{display:block;font-size:11px;color:#7d8597;margin-bottom:3px}
.wc-hud{border:1px solid #2a3142;border-radius:14px;padding:14px 16px;background:linear-gradient(135deg,color-mix(in srgb,var(--ext-accent) 12%,#11151d),#11151d 62%)}
.wc-hud-top{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap}
.wc-place{font-size:19px;font-weight:750;line-height:1.3}
.wc-path{font-size:12px;color:#8a93a6;margin-top:2px}
.wc-clock{text-align:right}
.wc-time{font-size:17px;font-weight:700}
.wc-cal{font-size:12px;color:#8a93a6;margin-top:2px}
.wc-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px}
.wc-stat{background:rgba(13,16,22,.55);border:1px solid #232836;border-radius:10px;padding:9px 11px;min-width:0}
.wc-stat-v{font-size:13px;line-height:1.5;color:#e2e6ee;overflow-wrap:anywhere}
.wc-stat-v.is-empty{color:#5f677a}
.wc-stat-sub{font-size:11px;color:#7d8597;margin-top:3px}
.wc-lines{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin-top:12px;font-size:12.5px;line-height:1.55}
.wc-lines>span:nth-child(odd){color:#7d8597;white-space:nowrap}
.wc-trail{display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-top:12px;font-size:11.5px;color:#8a93a6}
.wc-trail .wc-k{display:inline;margin:0 6px 0 0}
.wc-step{padding:2px 8px;border-radius:999px;background:#151a24;border:1px solid #262c3a;white-space:nowrap}
.wc-step b{font-weight:650;color:#a9b1c2;margin-right:4px}
.wc-step.is-now{border-color:color-mix(in srgb,var(--ext-accent) 60%,transparent);color:#e8eaf0}
.wc-arrow{color:#4b5263}
.wc-chip{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;border:1px solid #2e3545;color:#9aa2b3;background:#121620;white-space:nowrap;margin:0 3px 3px 0}
.wc-chip.is-now{color:#0d1016;background:var(--ext-accent);border-color:transparent;font-weight:700}
.wc-chip.is-ai{color:#a78bfa;border-color:rgba(167,139,250,.45)}
.wc-chip.is-hot{color:#fdba74;border-color:rgba(251,146,60,.45)}
.wc-h{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:14px;font-weight:700}
.wc-h small{font-weight:400;font-size:11.5px;color:#7d8597}
.wc-h .wc-act{margin-left:auto;display:flex;gap:6px;align-items:center}
.wc-regions{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
.wc-region{display:flex;flex-direction:column;gap:6px;padding:12px 13px;border:1px solid #232836;border-radius:12px;background:#141821;min-width:0}
.wc-region.is-now{border-color:color-mix(in srgb,var(--ext-accent) 65%,transparent);background:linear-gradient(160deg,color-mix(in srgb,var(--ext-accent) 10%,#141821),#141821 70%)}
.wc-region-top{display:flex;align-items:flex-start;gap:6px}
.wc-region-name{flex:1;min-width:0;font-size:14px;font-weight:700;line-height:1.35;overflow-wrap:anywhere}
.wc-region-parent{font-size:11.5px;color:#7d8597;margin-top:-3px}
.wc-region-desc{font-size:12.5px;color:#c9cfdb;line-height:1.5;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.wc-region-cond{font-size:12px;color:#a5b4fc;line-height:1.5}
.wc-region-foot{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:#6b7386;padding-top:7px;border-top:1px dashed #232836}
.wc-pips{display:flex;gap:2px}.wc-pips i{width:5px;height:10px;border-radius:2px;background:#1f2431}.wc-pips i.is-on{background:var(--ext-accent)}
.wc-genre{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:16px;align-items:center}
.wc-genre .wc-h{margin:0}
.wc-genre-bar{display:flex;height:10px;border-radius:6px;overflow:hidden;background:#1d2230}
.wc-genre-bar i{display:block;height:100%}
.wc-legend{display:flex;flex-wrap:wrap;gap:3px 12px;margin-top:6px;font-size:11.5px;color:#a9b1c2}
.wc-legend span::before{content:"";display:inline-block;width:8px;height:8px;border-radius:2px;background:var(--c);margin-right:5px}
.wc-tone{font-size:12.5px;color:#c9cfdb;text-align:right;max-width:280px;line-height:1.5}
.wc-dash{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;align-items:start}
.wc-dash>.ext-app-card{margin:0}
.wc-row{display:flex;align-items:flex-start;gap:8px;padding:6px 0;border-top:1px dashed #232836;font-size:13px;line-height:1.5}
.wc-row:first-of-type{border-top:0;padding-top:0}
.wc-row-main{flex:1;min-width:0;overflow-wrap:anywhere}
.wc-row-meta{flex:none;font-size:11px;color:#6b7386;padding-top:2px;white-space:nowrap}
.wc-subj{display:inline-block;font-size:11px;color:#9aa2b3;background:#1a1f2b;border:1px solid #262c3a;border-radius:6px;padding:0 6px;margin-right:6px;vertical-align:1px}
.wc-ck{display:flex;align-items:flex-start;gap:10px;padding:8px 0;border-top:1px dashed #232836}
.wc-ck:first-of-type{border-top:0;padding-top:0}
.wc-dial{flex:none;width:30px;height:30px;border-radius:50%;background:conic-gradient(var(--tone) calc(var(--pct) * 1%),#1f2431 0);display:grid;place-items:center}
.wc-dial::after{content:"";width:18px;height:18px;border-radius:50%;background:#161a23}
.wc-ck-label{font-size:13px;font-weight:650;line-height:1.45}
.wc-ck-text{font-size:12px;color:#a9b1c2;line-height:1.45;margin-top:1px}
.wc-ck-meta{font-size:11px;color:#7d8597;margin-top:3px}
.wc-facs{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.wc-fac{padding:11px 12px;border:1px solid #232836;border-radius:11px;background:#141821;display:flex;flex-direction:column;gap:5px;min-width:0}
.wc-fac-top{display:flex;align-items:center;gap:6px}
.wc-fac-name{flex:1;min-width:0;font-size:13.5px;font-weight:700;overflow-wrap:anywhere}
.wc-fac-line{font-size:12px;color:#c9cfdb;line-height:1.5;overflow-wrap:anywhere}
.wc-fac-line em{font-style:normal;color:#7d8597;margin-right:4px}
.wc-meter{height:4px;border-radius:3px;background:#1d2230;overflow:hidden}
.wc-meter i{display:block;height:100%;width:var(--pct);background:var(--ext-accent)}
details.wc-more{margin-top:8px;border-top:1px dashed #232836;padding-top:6px}
details.wc-more summary{cursor:pointer;font-size:12px;color:#8a93a6;list-style:none}
details.wc-more summary::-webkit-details-marker{display:none}
details.wc-more summary::before{content:"▸ ";color:#5f677a}
details.wc-more[open] summary::before{content:"▾ "}
details.wc-more[open]>.wc-regions,details.wc-more[open]>.wc-facs{margin-top:10px}
.wc-empty{padding:14px 4px;text-align:center;color:#7d8597;font-size:12.5px;line-height:1.6}
.wc-empty-act{display:flex;flex-direction:column;align-items:center;gap:6px;margin:-4px 0 4px;text-align:center}
.wc-asp{display:inline-block;width:1.4em;margin-right:2px;text-align:center}
.wc-muted{font-size:12px;color:#6b7386}
.wc-settings{max-width:820px;margin:0 auto}
.wc-settings>.ext-app-card{margin-bottom:12px}
.wc-set-row{display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:14px;align-items:center;padding:9px 0;border-top:1px dashed #232836}
.wc-set-row:first-of-type{border-top:0}
.wc-set-label{font-size:13px}.wc-set-desc{font-size:11.5px;color:#6b7386;margin-top:2px}
.wc-switch{display:flex;justify-content:flex-end}
.wc-switch input{appearance:none;-webkit-appearance:none;width:38px;height:22px;border-radius:999px;background:#2a3040;position:relative;cursor:pointer;transition:background .15s;margin:0}
.wc-switch input::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#e8eaf0;transition:left .15s}
.wc-switch input:checked{background:var(--ext-accent)}.wc-switch input:checked::after{left:19px}
.wc-pre{white-space:pre-wrap;font-size:11.5px;line-height:1.5;margin:0;color:#c9cfdb;font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
.wc-pre-h{font-size:11.5px;font-weight:650;color:#9aa2b3;margin:10px 0 4px}
.wc-pre-h:first-of-type{margin-top:0}
.wc-danger{border-color:rgba(239,68,68,.5)!important;color:#fca5a5!important}
@media (max-width:900px){.wc-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.wc-dash{grid-template-columns:1fr}.wc-genre{grid-template-columns:1fr;gap:8px}.wc-tone{text-align:left;max-width:none}.wc-set-row{grid-template-columns:1fr}}
`;
  const WC_GENRES = Object.freeze({
    fantasy: ['판타지', '#a78bfa'], scifi: ['SF', '#38bdf8'], horror: ['호러', '#f87171'], mystery: ['미스터리', '#fbbf24'],
    romance: ['로맨스', '#f472b6'], action: ['액션', '#fb923c'], slice_of_life: ['일상', '#4ade80'], political: ['정치', '#94a3b8']
  });
  const WC_MODE_KO = Object.freeze({ light: '가볍게', balanced: '균형', heavy: '강하게' });
  // Genre weights as shares of 100, strongest first.
  const genreShares = (state) => {
    const entries = Object.entries(state?.genre?.weights || {}).filter(([, w]) => Number(w) > 0).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((n, [, w]) => n + Number(w), 0);
    if (!total) return [];
    return entries.map(([g, w]) => {
      const [label, color] = WC_GENRES[g] || [g.replace(/_/g, ' '), '#64748b'];
      return { id: g, label, color, pct: Math.round((Number(w) / total) * 100) };
    });
  };

  const factory = async (sdk) => {
    const settings = () => sdk.settings.getAll();
    const cache = new Map();
    const locks = new Map();
    let stopped = false;

    const withLock = (scopeId, fn) => {
      const sid = String(scopeId || '');
      const prev = locks.get(sid) || Promise.resolve();
      const run = prev.catch(() => undefined).then(fn);
      const tail = run.catch(() => undefined).finally(() => {
        if (locks.get(sid) === tail) locks.delete(sid);
      });
      locks.set(sid, tail);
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

    const fetchAllTurns = (scopeId, pageSize = 200, maxPages = 25) => LibraLink.utils.async.fetchAllTurns(sdk.memory, scopeId, { pageSize, maxPages });
    const fetchAllEpisodes = (scopeId, pageSize = 64, maxPages = 16) => LibraLink.utils.async.fetchAllEpisodes(sdk.memory, scopeId, { pageSize, maxPages });

    // Re-derive tracked state from the core's active turns; the AI codex survives unless invalidated by a revert.
    const rebuild = async (scopeId, opts = {}) => {
      const [turns, episodes] = await Promise.all([
        fetchAllTurns(scopeId).catch(() => []),
        fetchAllEpisodes(scopeId).catch(() => [])
      ]);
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
        if (opts?.isRevert && Number(meta.lastAiTurn || 0) > Number(state.meta.lastTurnIdx || 0)) {
          state.codex = emptyState(scopeId).codex;
          state.meta.lastAiTurn = 0;
          state.meta.lastAiAt = 0;
        }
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
      const [rawTurns, rawEpisodes] = await Promise.all([
        sdk.memory.getTurns({ scopeId, limit: 30 }).catch(() => []),
        sdk.memory.getEpisodes({ scopeId, limit: 36 }).catch(() => [])
      ]);
      const turns = ensureArray(rawTurns).map(turnViewOf).filter(t => t.summary).map(t => `T${t.turnIdx}${t.packet.loc ? ` @ ${t.packet.loc}` : ''}: ${compactText(t.summary, 240)}`);
      const episodes = ensureArray(rawEpisodes).map(e => `EP${e?.seq ?? '?'}: ${compactText(e?.packet?.s || e?.summary || '', 260)}`).filter(line => !/:\s*$/.test(line));
      const userPrompt = evidenceText(before, turns, episodes);
      const invoke = (maxTokens, suffix = '') => sdk.llm.call(WORLD_ANALYSIS_SYSTEM, userPrompt, {
        maxTokens,
        stripThinkingTags: true,
        label: `world-core:codex${suffix}`,
        domain: 'worldCore',
        cacheKey: 'libra:world-codex',
        title: '세계 코덱스 정리'
      });
      const res = await invoke(4096);
      if (res && typeof res === 'object' && res.skipped) {
        const reason = /not configured/i.test(String(res.reason || '')) ? '본체 AI 연결이 설정되지 않았습니다' : `AI 호출이 건너뛰어졌습니다 (${textOf(res.reason) || '이유 없음'})`;
        await mutate(scopeId, (st) => { st.meta.lastError = `코덱스 정리: ${reason}`; });
        return { ok: false, skipped: 'no-ai', reason };
      }
      const firstContent = typeof res === 'string' ? res : (res?.content ?? res?.text ?? '');
      let parsed = parseLooseJson(firstContent);
      if (!parsed) {
        const retryRes = await invoke(8192, ':retry');
        if (retryRes && typeof retryRes === 'object' && retryRes.skipped) {
          parsed = parseSalvageJson(firstContent);
          if (!parsed) {
            const reason = textOf(retryRes.reason) || 'AI skipped';
            await mutate(scopeId, (st) => { st.meta.lastError = `코덱스 정리: ${reason}`; });
            return { ok: false, skipped: 'no-ai', reason };
          }
        } else {
          const retryContent = typeof retryRes === 'string' ? retryRes : (retryRes?.content ?? retryRes?.text ?? '');
          parsed = parseLooseJson(retryContent) || parseSalvageJson(retryContent) || parseSalvageJson(firstContent);
        }
      }
      if (!parsed) throw new Error('codex: model did not return JSON');
      return mutate(scopeId, (st) => {
        const nextCodex = normalizeCodex(parsed, st.meta.lastTurnIdx);
        st.codex = st.codex?.source === 'ai' ? mergeCodex(st.codex, nextCodex) : nextCodex;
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
      const outcome = await withLock(scopeId, async () => {
        const st = await load(scopeId);
        const knownId = st.meta.turnIds[String(view.turnIdx)];
        if (knownId && view.id && knownId !== view.id) return 'rebuild';
        if (knownId && knownId === view.id) return 'dup';
        ingestTurn(st, view, cfg);
        await persist(scopeId, st);
        return 'ingested';
      });
      if (outcome === 'rebuild') {
        // Same turn index, different record: the turn was rerolled or edited. Re-derive outside lock.
        await rebuild(scopeId);
      }
      if (outcome !== 'dup' && cfg.aiAnalysis === true) aiQueue.schedule(scopeId);
      return { ok: true, scopeId, turnIdx: view.turnIdx };
    };

    const clearScope = (scopeId) => withLock(scopeId, async () => {
      cache.delete(scopeId);
      await sdk.storage.removeItem(STATE_KEY, scopeId);
      return { ok: true, scopeId };
    });

    const selfCheck = async () => {
      const probe = emptyState('__selfcheck__');
      const cfg = settings();
      ingestTurn(probe, turnViewOf({ id: 'p1', turnIdx: 1, packet: { s: 'The guild sealed the gate.', loc: 'Old Town > Bell Square', cast: ['Eris', 'Jihun'], axes: { W: [{ key: 'Bell Square', text: 'curfew after midnight' }], P: [{ key: 'Open the gate', text: 'before midnight' }] } } }), cfg);
      ingestTurn(probe, turnViewOf({ id: 'p2', turnIdx: 2, packet: { s: 'Eris climbs alone.', loc: 'Old Town > Bell Tower', cast: ['Eris'], axes: { W: [{ key: 'Bell Tower', text: 'thick fog' }] } } }), cfg);
      const blocks = buildPromptBlocks(probe, { promptMode: 'balanced', promptBudgetChars: 1400 }, {});
      const checks = {
        regions: Boolean(probe.regions['bell square']) && probe.regions['bell square'].parent === 'Old Town',
        rules: probe.rules.some(r => r.kind === 'rule') && probe.rules.some(r => r.kind === 'condition'),
        clocks: probe.clocks.length === 1 && probe.clocks[0].status === 'open',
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
      // Feed one analyzed turn ({ scopeId, turn }) as the core's turn hook would.
      analyzeTurnNow: (payload = {}) => handleTurn({ scope: { scopeId: scopeOf(payload) }, turn: payload?.turn || {} }),
      rebuild: (scopeId = 'global') => rebuild(scopeId),
      clearScope: (scopeId = 'global') => clearScope(scopeId),
      whenIdle: (timeoutMs) => aiQueue.whenIdle(timeoutMs),
      selfCheck
    });
    sdk.services.provide('worldCore', api);
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_WorldCoreAPI = api;

    // ══════════════════════════════════════════════════════════════════════
    // App (rendered in this plugin's own container)
    // ══════════════════════════════════════════════════════════════════════
    const ui = { view: 'main', confirm: '', lastCheck: null };
    const resolveAppScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      const scope = await sdk.memory.getScope().catch(() => null);
      return textOf(scope?.scopeId || '') || 'global';
    };
    const applyOpenCtx = (ctx) => {
      if (!ctx || typeof ctx !== 'object' || ctx.__wcApplied) return;
      ctx.__wcApplied = true;
      if (!ctx.tab) return;
      ui.view = ['settings', 'controls'].includes(String(ctx.tab)) ? 'settings' : 'main';
      ui.confirm = '';
    };
    // Open clocks still being raised; one not mentioned for CLOCK_QUIET_TURNS turns has gone quiet.
    const openClocksOf = (st) => st.clocks.filter(c => c.status === 'open' && !quietClock(c, st.meta.lastTurnIdx))
      .sort((a, b) => (b.lastSeen - a.lastSeen) || (b.ticks - a.ticks) || (a.openedAt - b.openedAt));
    const quietClocksOf = (st) => st.clocks.filter(c => quietClock(c, st.meta.lastTurnIdx)).sort((a, b) => b.lastSeen - a.lastSeen);
    const currentRegionOf = (st) => st.regions[normalizeKey(st.meta.lastLoc)] || null;
    const codexRegionsOf = (st) => new Map(ensureArray(st.codex?.regions).filter(r => r?.name).map(r => [normalizeKey(r.name), r]));
    const empty = (text) => `<div class="wc-empty">${text}</div>`;
    const more = (items, render, label, wrap = '') => (items.length
      ? `<details class="wc-more"><summary>${label}</summary>${wrap ? `<div class="${wrap}">` : ''}${items.map(render).join('')}${wrap ? '</div>' : ''}</details>`
      : '');

    // ── 현황: the scene right now, as a status window ──
    const hudHtml = (st) => {
      const last = Number(st.meta.lastTurnIdx || 0);
      const here = currentRegionOf(st);
      const codex = st.codex || {};
      const clocks = openClocksOf(st);
      // Conditions of the current place first, then recent ones nearby (named).
      const condList = currentConditions(st).slice(0, 2)
        .map(c => ({ text: c.text, where: !c.subject || (here && regionFor(st, c.subject)?.key === here.key) ? '' : c.subject }));
      const shares = genreShares(st);
      const tone = textOf(codex.tone || '') || shares.slice(0, 2).map(g => g.label).join(' · ');
      const stat = (label, value, sub = '') => `<div class="wc-stat"><span class="wc-k">${label}</span><div class="wc-stat-v${value ? '' : ' is-empty'}">${value || '—'}</div>${sub ? `<div class="wc-stat-sub">${sub}</div>` : ''}</div>`;
      const top = clocks[0];
      const lines = [
        codex.summary ? ['🧭 세계 초점', escHtml(codex.summary)] : null,
        ...st.events.filter(e => last - e.turnIdx <= 6).slice(-2).reverse().map(e => ['🌐 세계 사건', `${escHtml(e.subject)} — ${escHtml(e.text)} <span class="wc-muted">T${e.turnIdx}</span>`]),
        codex.forecast ? ['🔮 전망', escHtml(codex.forecast)] : null,
        ensureArray(codex.warnings).length ? ['⚠ 주의', escHtml(codex.warnings.slice(0, 2).join(' · '))] : null
      ].filter(Boolean);
      const marks = st.timeline.marks.slice(-5);
      const trail = marks.length > 1
        ? `<div class="wc-trail"><span class="wc-k">최근 흐름</span>${marks.map((m, i) => `<span class="wc-step${i === marks.length - 1 ? ' is-now' : ''}"><b>T${m.turnIdx}</b>${escHtml([m.time, m.loc].filter(Boolean).join(' · ') || '—')}</span>`).join('<span class="wc-arrow">→</span>')}</div>`
        : '';
      return `<div class="wc-hud">
        <div class="wc-hud-top">
          <div><span class="wc-k">📍 지금 있는 곳</span><div class="wc-place">${escHtml(st.meta.lastLoc || '아직 기록된 장소가 없습니다')}</div>${here?.parent ? `<div class="wc-path">${escHtml(here.parent)} › ${escHtml(here.name)}</div>` : ''}</div>
          <div class="wc-clock"><span class="wc-k">🕰 장면 시간 · T${last}</span><div class="wc-time">${escHtml(st.timeline.current || '—')}</div>${st.timeline.calendar ? `<div class="wc-cal">📅 ${escHtml(st.timeline.calendar)}</div>` : ''}</div>
        </div>
        <div class="wc-stats">
          ${stat('👥 함께 있는 인물', ensureArray(here?.cast).length ? here.cast.slice(0, 6).map(n => `<span class="wc-chip">${escHtml(n)}</span>`).join('') : '')}
          ${stat('🌫 지금 환경', condList.map(c => `${escHtml(c.text)}${c.where && normalizeKey(c.where) !== 'world' ? ` <span class="wc-muted">· ${escHtml(c.where)}</span>` : ''}`).join('<br>'))}
          ${stat('⏳ 가장 급한 기한', top ? escHtml(top.label) : '', top ? `${top.lastSeen === last ? '<span class="wc-chip is-hot">이번 턴 압박</span>' : ''}T${top.openedAt}부터${clocks.length > 1 ? ` · 외 ${clocks.length - 1}개 진행 중` : ''}` : '')}
          ${stat('🎭 장르 · 톤', escHtml(tone), shares.length ? shares.slice(0, 3).map(g => `${escHtml(g.label)} ${g.pct}%`).join(' · ') : '')}
        </div>
        ${lines.length ? `<div class="wc-lines">${lines.map(([k, v]) => `<span>${k}</span><span>${v}</span>`).join('')}</div>` : ''}
        ${trail}
      </div>`;
    };

    // ── 지역: one card per place ──
    const regionCard = (st, r, codexRegions) => {
      const isNow = normalizeKey(st.meta.lastLoc) === r.key;
      const c = codexRegions.get(r.key);
      const cond = r.conditions[r.conditions.length - 1];
      const children = Object.values(st.regions).filter(x => normalizeKey(x.parent) === r.key).map(x => x.name);
      const visits = Math.max(0, Number(r.visits || 0));
      return `<div class="wc-region${isNow ? ' is-now' : ''}">
        <div class="wc-region-top"><span class="wc-region-name">${escHtml(r.name)}</span>${isNow ? '<span class="wc-chip is-now">📍 지금</span>' : ''}</div>
        ${r.parent ? `<div class="wc-region-parent">› ${escHtml(r.parent)}</div>` : ''}
        ${c?.summary ? `<div class="wc-region-desc">${escHtml(c.summary)}</div>` : ''}
        ${cond ? `<div class="wc-region-cond">🌫 ${escHtml(cond.text)}</div>` : ''}
        ${children.length ? `<div>${children.slice(0, 4).map(n => `<span class="wc-chip">${escHtml(n)}</span>`).join('')}${children.length > 4 ? `<span class="wc-chip">+${children.length - 4}</span>` : ''}</div>` : ''}
        ${!isNow && ensureArray(r.cast).length ? `<div class="wc-muted">👥 ${escHtml(r.cast.slice(0, 4).join(', '))}</div>` : ''}
        <div class="wc-region-foot"><span>${visits ? `방문 ${visits}회` : '언급만 됨'} · T${r.firstSeen}${r.lastSeen !== r.firstSeen ? `–T${r.lastSeen}` : ''}</span><span class="wc-pips" title="방문 ${visits}회">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= visits ? 'is-on' : ''}"></i>`).join('')}</span></div>
      </div>`;
    };
    const regionsHtml = (st) => {
      const codexRegions = codexRegionsOf(st);
      const here = normalizeKey(st.meta.lastLoc);
      const list = Object.values(st.regions).sort((a, b) => ((b.key === here) - (a.key === here)) || (b.lastSeen - a.lastSeen) || (b.visits - a.visits));
      const card = r => regionCard(st, r, codexRegions);
      return `<section class="ext-app-card">
        <div class="wc-h">🗺 지역 <small>최근에 머문 곳부터</small><span class="wc-act"><span class="wc-chip">${list.length}곳</span></span></div>
        ${list.length ? `<div class="wc-regions">${list.slice(0, 12).map(card).join('')}</div>${more(list.slice(12), card, `${list.length - 12}곳 더`, 'wc-regions')}` : empty('아직 기록된 장소가 없습니다. 턴에 장소(LOC)가 나오면 카드가 생깁니다.')}
      </section>`;
    };

    // ── 세계 질서: genre strip, three tiles, faction cards ──
    const genreHtml = (st, cfg) => {
      const shares = genreShares(st);
      const tone = textOf(st.codex?.tone || '');
      if (cfg.trackGenre === false && !tone) return '';
      return `<section class="ext-app-card wc-genre">
        <div class="wc-h">🎭 장르 · 톤</div>
        <div>${shares.length ? `<div class="wc-genre-bar">${shares.map(g => `<i style="width:${g.pct}%;background:${g.color}" title="${escHtml(g.label)} ${g.pct}%"></i>`).join('')}</div><div class="wc-legend">${shares.slice(0, 5).map(g => `<span style="--c:${g.color}">${escHtml(g.label)} ${g.pct}%</span>`).join('')}</div>` : `<span class="wc-muted">${cfg.trackGenre === false ? '장르 추적이 꺼져 있습니다.' : '아직 장르 신호가 없습니다.'}</span>`}</div>
        <div class="wc-tone">${tone ? `<span class="wc-chip is-ai">AI</span>${escHtml(tone)}` : ''}</div>
      </section>`;
    };
    const clocksHtml = (st) => {
      const last = Number(st.meta.lastTurnIdx || 0);
      const open = openClocksOf(st);
      const quiet = quietClocksOf(st);
      const done = st.clocks.filter(c => c.status !== 'open').sort((a, b) => b.resolvedAt - a.resolvedAt);
      const item = (c) => {
        const gap = last - Number(c.lastSeen || 0);
        const tone = gap <= 0 ? '#fb923c' : (gap <= 2 ? '#facc15' : '#64748b');
        const pct = Math.round((Math.min(4, Math.max(1, Number(c.ticks || 1))) / 4) * 100);
        return `<div class="wc-ck"><span class="wc-dial" style="--tone:${tone};--pct:${pct}" title="압박 ${c.ticks}회"></span><div style="flex:1;min-width:0">
          <div class="wc-ck-label">${escHtml(c.label)}</div>${c.text ? `<div class="wc-ck-text">${escHtml(c.text)}</div>` : ''}
          <div class="wc-ck-meta">${gap <= 0 ? '<span class="wc-chip is-hot">이번 턴</span>' : ''}T${c.openedAt}부터 · 압박 ${c.ticks}회${ensureArray(c.aliases).length ? ` · 다른 표현 ${ensureArray(c.aliases).length}` : ''}${c.region ? ` · ${escHtml(c.region)}` : ''}</div></div></div>`;
      };
      return `<section class="ext-app-card">
        <div class="wc-h">⏳ 기한 압력 <small>시간이 걸린 일</small><span class="wc-act"><span class="wc-chip">진행 ${open.length}</span></span></div>
        ${open.length ? open.slice(0, 4).map(item).join('') : empty('지금 걸린 기한이 없습니다.')}
        ${more(open.slice(4), item, `진행 중 ${open.length - 4}개 더`)}
        ${more(quiet, c => `<div class="wc-row"><span class="wc-row-main">${escHtml(c.label)}</span><span class="wc-row-meta">마지막 T${c.lastSeen}</span></div>`, `${CLOCK_QUIET_TURNS}턴 넘게 언급 없음 ${quiet.length}`)}
        ${more(done, c => `<div class="wc-row"><span class="wc-row-main">${escHtml(c.label)}</span><span class="wc-row-meta">해결 T${c.resolvedAt}</span></div>`, `해결됨 ${done.length}`)}
      </section>`;
    };
    const rulesHtml = (st, cfg) => {
      const laws = ensureArray(st.codex?.laws).map(text => ({ ai: true, text }));
      const lawKeys = new Set(laws.map(l => normalizeKey(l.text)));
      const tracked = st.rules.filter(r => r.kind === 'rule' && !lawKeys.has(normalizeKey(r.text))).sort((a, b) => (b.hits - a.hits) || (b.turnIdx - a.turnIdx));
      const rows = [...laws, ...tracked];
      const row = r => (r.ai
        ? `<div class="wc-row"><span class="wc-row-main"><span class="wc-chip is-ai">AI</span>${escHtml(r.text)}</span></div>`
        : `<div class="wc-row"><span class="wc-row-main">${normalizeKey(r.subject) && normalizeKey(r.subject) !== 'world' && !normalizeKey(r.text).includes(normalizeKey(r.subject)) ? `<span class="wc-subj">${escHtml(r.subject)}</span>` : ''}${escHtml(r.text)}</span><span class="wc-row-meta">${r.hits > 1 ? `×${r.hits} · ` : ''}T${r.turnIdx}</span></div>`);
      return `<section class="ext-app-card">
        <div class="wc-h">📜 세계 규칙 <small>바뀌지 않는 것</small><span class="wc-act"><span class="wc-chip">${rows.length}</span></span></div>
        ${rows.length ? rows.slice(0, 6).map(row).join('') : `${empty('아직 규칙이 없습니다. 턴 기록에 법칙·제한·제도 같은 사실이 나오거나, 같은 사실이 세 번 이상 반복되거나, 에피소드 정리에 지속되는 설정이 나오면 생깁니다.')}<div class="wc-empty-act"><button type="button" class="ext-app-btn" data-ext-action="analyze">🤖 AI로 법칙 정리</button>${cfg?.aiAnalysis === true ? '' : '<div class="wc-muted">AI 코덱스 정리를 켜면 몇 턴마다 자동으로 정리합니다 (설정).</div>'}</div>`}
        ${more(rows.slice(6), row, `${rows.length - 6}개 더`)}
      </section>`;
    };
    const conditionsHtml = (st) => {
      const last = Number(st.meta.lastTurnIdx || 0);
      const here = normalizeKey(st.meta.lastLoc);
      const conds = st.rules.filter(r => r.kind === 'condition').sort((a, b) => b.turnIdx - a.turnIdx);
      const row = (r) => {
        const isHere = here && (normalizeKey(r.subject) === here || regionFor(st, r.subject)?.key === here);
        const asp = aspectMeta(r.aspect ?? aspectOf(r.text));
        return `<div class="wc-row"><span class="wc-row-main">${asp ? `<span class="wc-asp" title="${asp[2]}">${asp[1]}</span>` : ''}${normalizeKey(r.subject) && normalizeKey(r.subject) !== 'world' ? `<span class="wc-subj">${escHtml(r.subject)}</span>` : ''}${escHtml(r.text)}</span><span class="wc-row-meta">${isHere ? '<span class="wc-chip is-now">지금 여기</span>' : (last - r.turnIdx <= 0 ? '이번 턴' : `T${r.turnIdx}`)}</span></div>`;
      };
      return `<section class="ext-app-card">
        <div class="wc-h">🌫 환경 상태 <small>지금 변하는 것</small><span class="wc-act"><span class="wc-chip">${conds.length}</span></span></div>
        ${conds.length ? conds.slice(0, 6).map(row).join('') : empty('기록된 환경 상태가 없습니다.')}
        ${more(conds.slice(6), row, `${conds.length - 6}개 더`)}
      </section>`;
    };
    const factionsHtml = (st, cfg) => {
      const codexFactions = new Map(ensureArray(st.codex?.factions).filter(f => f?.name).map(f => [normalizeKey(f.name), f]));
      const tracked = Object.values(st.factions).sort((a, b) => (b.mentions - a.mentions) || (b.lastSeen - a.lastSeen));
      const trackedKeys = new Set(tracked.map(f => f.key));
      const aiOnly = [...codexFactions.values()].filter(f => !trackedKeys.has(normalizeKey(f.name)));
      const institutions = ensureArray(st.codex?.institutions).filter(i => i?.name && !trackedKeys.has(normalizeKey(i.name)));
      const top = Math.max(1, ...tracked.map(f => Number(f.mentions || 0)));
      const line = (k, v) => (v ? `<div class="wc-fac-line"><em>${k}</em>${escHtml(v)}</div>` : '');
      const facCard = (f) => {
        const c = codexFactions.get(f.key) || {};
        const note = f.notes[f.notes.length - 1];
        return `<div class="wc-fac"><div class="wc-fac-top"><span class="wc-fac-name">${escHtml(f.name)}</span><span class="wc-chip">${f.mentions}회</span></div>
          <div class="wc-meter" style="--pct:${Math.round((Number(f.mentions || 0) / top) * 100)}%"><i></i></div>
          ${line('목표', c.goal)}${line('입장', c.stance)}${note ? line('최근', note.text) : ''}
          ${f.regions.length ? `<div>${f.regions.slice(-3).map(n => `<span class="wc-chip">${escHtml(n)}</span>`).join('')}</div>` : ''}
          <div class="wc-muted">T${f.firstSeen}${f.lastSeen !== f.firstSeen ? `–T${f.lastSeen}` : ''}</div></div>`;
      };
      const aiCard = (f, kind) => `<div class="wc-fac"><div class="wc-fac-top"><span class="wc-fac-name">${escHtml(f.name)}</span><span class="wc-chip is-ai">${kind}</span></div>${kind === '기관' ? line('', f.summary) : `${line('목표', f.goal)}${line('입장', f.stance)}`}</div>`;
      const cards = [...tracked.map(facCard), ...aiOnly.map(f => aiCard(f, 'AI 세력')), ...institutions.map(i => aiCard(i, '기관'))];
      return `<section class="ext-app-card">
        <div class="wc-h">🏛 세력 · 기관 <small>누가 세계를 움직이나</small><span class="wc-act"><span class="wc-chip">${cards.length}</span></span></div>
        ${cards.length ? `<div class="wc-facs">${cards.slice(0, 8).join('')}</div>${more(cards.slice(8), x => x, `${cards.length - 8}개 더`, 'wc-facs')}` : empty(cfg.trackFactions === false ? '세력 추적이 꺼져 있습니다 (설정).' : '감지된 세력이 없습니다.')}
      </section>`;
    };

    // ── 설정 ──
    const settingControlHtml = (f, value) => {
      const data = `data-ext-change="wc-setting" data-key="${escHtml(f.key)}"`;
      if (f.type === 'boolean') return `<span class="wc-switch"><input type="checkbox" ${data}${value !== false ? ' checked' : ''} aria-label="${escHtml(f.label)}"></span>`;
      if (f.type === 'select') return `<select class="ext-app-select" ${data}>${ensureArray(f.options).map(o => `<option value="${escHtml(o.value)}"${String(value) === String(o.value) ? ' selected' : ''}>${escHtml(o.label)}</option>`).join('')}</select>`;
      if (f.type === 'number') return `<input class="ext-app-input" type="number" ${data} value="${escHtml(value)}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${f.step != null ? ` step="${f.step}"` : ''}>`;
      return `<input class="ext-app-input" type="text" ${data} value="${escHtml(value ?? '')}">`;
    };
    const settingFromPayload = (payload) => {
      const f = ensureArray(manifest.settings).find(x => x.key === payload.key);
      if (!f) return { ok: false };
      let v = payload.value;
      if (f.type === 'boolean') v = v === true || v === 'true';
      else if (f.type === 'number') {
        const n = Number(v);
        if (!Number.isFinite(n)) return { ok: false, field: f };
        v = Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, n));
      } else if (f.type === 'select') {
        if (!ensureArray(f.options).some(o => String(o.value) === String(v))) return { ok: false, field: f };
      } else v = String(v ?? '');
      return { ok: true, field: f, value: v };
    };
    const settingsHtml = (scopeId, st, cfg) => {
      const sections = [];
      ensureArray(manifest.settings).forEach((f) => {
        const name = f.section || '일반';
        let sec = sections.find(s => s.name === name);
        if (!sec) { sec = { name, fields: [] }; sections.push(sec); }
        sec.fields.push(f);
      });
      const preview = buildPromptBlocks(st, cfg, {});
      const sc = ui.lastCheck;
      const confirm = ui.confirm === 'clear'
        ? '<button type="button" class="ext-app-btn wc-danger" data-ext-action="clear-scope">정말 초기화</button><button type="button" class="ext-app-btn" data-ext-action="wc-cancel">취소</button>'
        : '<button type="button" class="ext-app-btn" data-ext-action="wc-confirm" data-target="clear">🗑 이 채팅 세계 기록 초기화</button>';
      return `<div class="wc-settings">
        <div class="ext-app-card"><div class="wc-h">🛠 동작<span class="wc-act"><button type="button" class="ext-app-btn" data-ext-action="wc-view" data-view="main">← 세계로 돌아가기</button></span></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="analyze">🤖 지금 AI 코덱스 정리</button>
            <button type="button" class="ext-app-btn" data-ext-action="rebuild">🔄 장기기억으로 재구축</button>
            <button type="button" class="ext-app-btn" data-ext-action="self-check">🔍 자가 진단</button>
            ${confirm}
          </div>
          <div class="wc-muted" style="margin-top:8px">채팅 ${escHtml(scopeId)} · 마지막 턴 T${st.meta.lastTurnIdx} · AI 정리 ${st.meta.aiRuns}회${st.meta.lastAiTurn ? ` (마지막 T${st.meta.lastAiTurn})` : ''}</div>
          <div class="wc-muted" style="margin-top:4px">재구축은 장기기억의 턴으로 지역·규칙·기한을 다시 만들고, AI 코덱스는 그대로 둡니다. AI 정리는 본체의 AI 연결(보조 모델 우선)을 씁니다.</div>
          ${st.meta.lastError ? `<div class="wc-muted" style="margin-top:4px;color:#fca5a5">최근 오류: ${escHtml(st.meta.lastError)}</div>` : ''}
          ${sc ? `<div style="margin-top:8px">${[sc.ok ? '✅ 정상' : '⚠️ 이상', ...Object.entries(sc.checks || {}).map(([k, v]) => `${v ? '✓' : '✕'} ${k}`)].map(x => `<span class="wc-chip">${escHtml(x)}</span>`).join('')}</div>` : ''}
        </div>
        ${sections.map(sec => `<div class="ext-app-card"><div class="wc-h">⚙ ${escHtml(sec.name)}</div>${sec.fields.map(f => `<div class="wc-set-row"><div><div class="wc-set-label">${escHtml(f.label || f.key)}</div>${f.description ? `<div class="wc-set-desc">${escHtml(f.description)}</div>` : ''}</div><div>${settingControlHtml(f, cfg[f.key])}</div></div>`).join('')}</div>`).join('')}
        <div class="ext-app-card"><div class="wc-h">📎 주입 미리보기 <small>다음 응답에 들어갈 세계 블록</small></div>
          ${preview.archive || preview.live
            ? `${preview.archive ? `<div class="wc-pre-h">보관 · 세계 정전</div><pre class="wc-pre">${escHtml(preview.archive)}</pre>` : ''}${preview.live ? `<div class="wc-pre-h">실시간 · 장면 주변 압력</div><pre class="wc-pre">${escHtml(preview.live)}</pre>` : ''}`
            : '<div class="wc-muted">지금 주입할 내용이 없습니다.</div>'}
        </div>
      </div>`;
    };

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA World Core',
      subtitle: '현황 · 지역 · 세계 질서',
      icon: '🌍',
      accent: '#34d399',
      order: 30,
      getBadge: async (ctx = {}) => {
        const st = await load(await resolveAppScope(ctx));
        return `지역 ${Object.keys(st.regions).length} · 규칙 ${st.rules.filter(r => r.kind === 'rule').length} · 기한 ${openClocksOf(st).length}`;
      },
      render: async (ctx = {}) => {
        applyOpenCtx(ctx);
        const scopeId = await resolveAppScope(ctx);
        const st = await load(scopeId);
        const cfg = settings();
        const headerBadges = [`채팅 ${scopeId}`, `T${st.meta.lastTurnIdx}`, `지역 ${Object.keys(st.regions).length}`, `진행 중 기한 ${openClocksOf(st).length}`, `주입 ${WC_MODE_KO[cfg.promptMode] || WC_MODE_KO.balanced}`, cfg.aiAnalysis === true ? 'AI 코덱스' : '자동 추적'];
        const headerActions = [{ action: 'wc-view', label: '⚙ 설정', active: ui.view === 'settings', data: { view: ui.view === 'settings' ? 'main' : 'settings' }, title: '설정 · 동작 · 주입 미리보기' }];
        if (ui.view === 'settings') return { headerBadges, headerActions, bodyHtml: `<style>${WC_CSS}</style>${settingsHtml(scopeId, st, cfg)}` };
        return {
          headerBadges,
          headerActions,
          tabs: [
            { id: 'map', label: '🧭 현황 · 지역', html: `<style>${WC_CSS}</style><div class="wc">${hudHtml(st)}${regionsHtml(st)}</div>` },
            { id: 'rules', label: '📜 세계 질서', html: `<style>${WC_CSS}</style><div class="wc">${genreHtml(st, cfg)}<div class="wc-dash">${clocksHtml(st)}${rulesHtml(st, cfg)}${conditionsHtml(st)}</div>${factionsHtml(st, cfg)}</div>` }
          ]
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveAppScope(ctx);
        switch (action) {
          case 'wc-view': ui.view = payload.view === 'settings' ? 'settings' : 'main'; ui.confirm = ''; return { ok: true };
          case 'wc-confirm': ui.confirm = String(payload.target || ''); return { ok: true };
          case 'wc-cancel': ui.confirm = ''; return { ok: true };
          case 'wc-setting': {
            const res = settingFromPayload(payload);
            if (!res.ok) return { ok: false, toast: `⚠️ ${res.field?.label || '설정'} 값을 확인하세요.` };
            await sdk.settings.set(res.field.key, res.value);
            return { ok: true, toast: `⚙ ${res.field.label}: 저장됨` };
          }
          case 'analyze': {
            try {
              const res = await runAnalysis(scopeId, { force: true });
              return { ok: res?.ok !== false, toast: res?.skipped ? `정리 건너뜀: ${res.skipped === 'no-evidence' ? '아직 세계 기록이 없습니다' : res.skipped}` : `🤖 코덱스 정리 (법칙 ${Number(res?.laws || 0)} · 세력 ${Number(res?.factions || 0)})` };
            } catch (err) {
              await mutate(scopeId, (st) => { st.meta.lastError = String(err?.message || err); }).catch(() => undefined);
              return { ok: false, toast: `정리 실패: ${String(err?.message || err)}` };
            }
          }
          case 'rebuild': {
            const res = await rebuild(scopeId);
            return { ok: true, toast: `🔄 재구축 완료 (${Number(res?.turns || 0)}턴 · 지역 ${Number(res?.regions || 0)})` };
          }
          case 'clear-scope': {
            await clearScope(scopeId);
            ui.confirm = '';
            return { ok: true, toast: '🗑 이 채팅의 World Core 기록을 지웠습니다.' };
          }
          case 'self-check': {
            ui.lastCheck = await selfCheck();
            return { ok: ui.lastCheck.ok, toast: ui.lastCheck.ok ? '✅ World Core 정상' : '⚠️ 진단 이상 감지' };
          }
          default:
            return { ok: false, refresh: false, toast: `알 수 없는 동작: ${action}` };
        }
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
        if (blocks.archive) out.push({ id: `${PLUGIN_ID}:archive`, tier: 'archive', label: 'worldCoreArchive', priority: heavy ? 'conditional' : 'optional', relevance: 0.6, clipped: Boolean(blocks.archiveClipped), text: blocks.archive });
        if (turnContext?.directiveCompiler === true) {
          const sig = buildWorldSignals(st, cfg, turnContext);
          if (sig.directives.length || sig.facts.length) {
            out.push({
              id: `${PLUGIN_ID}:live`,
              tier: 'live',
              label: 'worldCoreLive',
              priority: cfg.promptMode === 'light' ? 'optional' : 'conditional',
              relevance: heavy ? 0.72 : 0.64,
              clipped: false,
              text: '',
              directives: sig.directives,
              facts: sig.facts,
            });
          }
        } else if (blocks.live) {
          out.push({ id: `${PLUGIN_ID}:live`, tier: 'live', label: 'worldCoreLive', priority: cfg.promptMode === 'light' ? 'optional' : 'conditional', relevance: heavy ? 0.72 : 0.64, clipped: Boolean(blocks.clipped), text: blocks.live });
        }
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
      onColdStart: async (payload = {}) => {
        const sid = scopeOf(payload);
        const res = await rebuild(sid);
        if (payload?.reason === 'bulk-catchup' && settings().aiAnalysis === true) aiQueue.schedule(sid);
        return res;
      },
      onReanalyze: (payload = {}) => rebuild(scopeOf(payload)),
      onTurnReverted: (payload = {}) => rebuild(scopeOf(payload), { isRevert: true }),
      onChatBranched: ({ scopeId } = {}) => { if (scopeId) cache.delete(String(scopeId)); },
      onChatCopied: ({ scopeId } = {}) => { if (scopeId) cache.delete(String(scopeId)); },
      selfCheck,
      cleanup
    };
  };

  // Independent RisuAI v3 plugin: connect to LIBRA World Manager over LibraLink IPC.
  LibraLink.define(manifest, factory, { pluginName: 'libra_world_core' });
})();
