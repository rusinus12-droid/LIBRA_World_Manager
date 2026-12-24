//@name libra_output_guard
//@display-name LIBRA Output Guard
//@author rusinus12-droid
//@api 3.0
//@version 1.5.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_output_guard.js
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
          MEMORY_WRITE_TIMEOUT_MS: 60000,
          MEMORY_SEARCH_TIMEOUT_MS: 20000,
          IPC_POST_TIMEOUT_MS: 35000,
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
                      if (type === 'password') return `<input class="ext-app-input" type="password" autocomplete="off" ${attr} value="${esc(v)}"${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}>`;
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
              if (!connected) return { ...ctx, scopeId: currentScope };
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
                  getTurnTags: (turnId, o = {}) => request('memory.getTurnTags', [turnId, o]),
                  getCorrections: (o = {}) => request('memory.getCorrections', [o], SDK_CONFIG.MEMORY_READ_TIMEOUT_MS),
                  addCorrection: (correction, o = {}) => request('memory.addCorrection', [correction, o], SDK_CONFIG.MEMORY_WRITE_TIMEOUT_MS),
                  revokeCorrection: (correctionId, o = {}) => request('memory.revokeCorrection', [correctionId, o], SDK_CONFIG.MEMORY_WRITE_TIMEOUT_MS),
                  patchPacket: (targetId, patchOrText, o = {}) => request('memory.patchPacket', [targetId, patchOrText, o], SDK_CONFIG.MEMORY_WRITE_TIMEOUT_MS),
                  setRecordFlag: (targetId, flag, value, o = {}) => request('memory.setRecordFlag', [targetId, flag, value, o], SDK_CONFIG.MEMORY_WRITE_TIMEOUT_MS),
                  deleteRecord: (targetId, o = {}) => request('memory.deleteRecord', [targetId, o], SDK_CONFIG.MEMORY_WRITE_TIMEOUT_MS),
                  reanalyzeTurn: (targetId, o = {}) => request('memory.reanalyzeTurn', [targetId, o], SDK_CONFIG.LLM_TIMEOUT_MAX_MS),
                  resummarizeEpisode: (episodeId, o = {}) => request('memory.resummarizeEpisode', [episodeId, o], SDK_CONFIG.LLM_TIMEOUT_MAX_MS),
                  lockContinuityField: (name, field, on = true, o = {}) => request('memory.lockContinuityField', [name, field, on, o], SDK_CONFIG.MEMORY_WRITE_TIMEOUT_MS),
                  syncNow: (o = {}) => request('memory.syncNow', [o], SDK_CONFIG.LLM_TIMEOUT_MAX_MS)
              }),
              llm: Object.freeze({
                  call: (system, user, o = {}) => aiActivity.track(o, () => request('llm.call', [system, user, o], Math.max(SDK_CONFIG.LLM_TIMEOUT_MIN_MS, Number(o?.timeoutMs || 0) + 5000, SDK_CONFIG.LLM_TIMEOUT_MAX_MS))),
                  // { active: [{ title, startedAt }], recent: [{ title, ok, ms, endedAt, error }] } for this plugin's AI calls
                  activity: () => aiActivity.snapshot(),
                  getStatus: () => request('llm.getStatus', []),
                  test: (llmOverride = null) => request('llm.test', [llmOverride], SDK_CONFIG.LLM_TIMEOUT_MIN_MS),
                  listModels: (llmOverride = null, o = {}) => request('llm.listModels', [llmOverride, o], SDK_CONFIG.LLM_TIMEOUT_MIN_MS)
              }),
              embedding: Object.freeze({
                  embed: (text) => request('embedding.embed', [text], SDK_CONFIG.EMBED_TIMEOUT_MS),
                  embedMany: (texts) => request('embedding.embedMany', [texts], SDK_CONFIG.EMBED_MANY_TIMEOUT_MS),
                  similarity: async (a, b) => cosine(a, b),
                  getStatus: () => request('embedding.getStatus', [])
              }),
              storage: storageApi,
              ipc: Object.freeze({
                  post: (targetId, channel, payload, o = {}) => request('ipc.post', [targetId, channel, toTransferable(payload), toTransferable(o)], Math.max(SDK_CONFIG.IPC_POST_TIMEOUT_MS, Math.min(130000, (Number(o?.timeoutMs) || 0) + 5000))),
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

  const PLUGIN_ID = 'libra.output.guard';
  const PLUGIN_VERSION = '1.5.0';
  const OG_CSS = `
    .og-wrap{display:flex;flex-direction:column;gap:12px}
    .og-area{width:100%;min-height:90px;padding:10px 12px;border-radius:11px;border:1px solid #2e3545;background:#0b0e15;color:#e8eaf0;font:inherit;font-size:13px;line-height:1.5;resize:vertical;outline:none}
    .og-area:focus,.og-inp:focus{border-color:#49d29b}
    .og-inp{flex:1;min-width:140px;padding:7px 11px;border-radius:9px;border:1px solid #2e3545;background:#0b0e15;color:#e8eaf0;font:inherit;font-size:12.5px;outline:none}
    .og-pre{background:#0b0e15;border:1px solid #232836;border-radius:10px;padding:10px 12px;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;color:#cfd5e3}
    .og-item{background:#0c1018;border:1px solid #232a38;border-left:3px solid #334155;border-radius:11px;padding:10px 12px;font-size:12.5px}
    .og-item.has-fix{border-left-color:#49d29b}.og-item.has-warn{border-left-color:#f1c25b}
    .og-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:9px}
    .og-kpi{background:linear-gradient(160deg,#121722,#0c1018);border:1px solid #242b3a;border-radius:12px;padding:11px 13px;display:flex;flex-direction:column;gap:3px}
    .og-kpi span{font-size:11.5px;color:#9aa2b3;font-weight:700}
    .og-kpi b{font-size:22px;line-height:1.15;color:#e8eaf0;font-variant-numeric:tabular-nums}.og-kpi b small{font-size:12px;color:#9aa2b3;margin-left:2px;font-weight:600}
    .og-kpi em{font-style:normal;font-size:11px;color:#8a92a3}
    .og-kpi.is-warn{border-color:#6b5a2a;background:linear-gradient(160deg,rgba(241,194,91,.09),#0c1018)}.og-kpi.is-warn b{color:#f1c25b}
    .og-kpi.is-bad{border-color:#6b2f37;background:linear-gradient(160deg,rgba(255,123,134,.11),#0c1018)}.og-kpi.is-bad b{color:#ff7b86}
    .og-kpi.is-ok b{color:#49d29b}
    .og-guards{display:flex;flex-wrap:wrap;gap:6px}
    .og-gbtn{appearance:none;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;border:1px solid #2a3142;background:#101520;color:#8e97aa;font:inherit;font-size:12px;font-weight:650;cursor:pointer;transition:border-color .15s,background .15s,color .15s}
    .og-gbtn i{width:7px;height:7px;border-radius:50%;background:#475569;display:inline-block}
    .og-gbtn.is-on{border-color:rgba(73,210,155,.5);background:rgba(73,210,155,.11);color:#c9f3e2}
    .og-gbtn.is-on i{background:#49d29b}
    .og-card-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px}
    .og-card-hd h4{margin:0!important}
    .og-src{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:700;border:1px solid #2e3545;background:#101520;color:#9aa2b3}
    .og-src.is-ec{border-color:rgba(73,210,155,.55);background:rgba(73,210,155,.12);color:#86efc5}
    .og-src.is-mem{border-color:rgba(134,163,255,.45);background:rgba(134,163,255,.12);color:#b8cbff}
    .og-meter{display:grid;grid-template-columns:repeat(10,1fr);gap:3px;margin:2px 0 10px}
    .og-meter i{height:6px;border-radius:3px;background:#1c2230;display:block}
    .og-meter i.is-on{background:#49d29b}.og-meter.is-warn i.is-on{background:#f1c25b}.og-meter.is-bad i.is-on{background:#ff7b86}
    .og-when{font-size:11.5px;color:#9aa2b3;font-weight:700;margin-bottom:4px}
    .og-fix,.og-warn{font-size:12.5px;line-height:1.55}
    .og-fix b{color:#49d29b;font-weight:700}
    .og-warn{color:#f1c25b}
    .og-log{display:flex;flex-direction:column;gap:8px}
    .og-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
    .og-name-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid #2d3546;background:#101520;color:#e3e8f2}
    .og-name-chip small{font-size:10px;color:#7e8799;font-weight:500}
    .og-add-row{display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap}
    .og-label{font-size:11.5px;color:#9aa2b3;font-weight:700;margin:6px 0 4px}
    .og-raw{margin-top:8px;font-size:12px;color:#9aa2b3}.og-raw summary{cursor:pointer}
  `;
  const CLICHE_LABEL = {
    'same opening cadence': '첫머리가 같음',
    'reused sentence pattern': '같은 문장 되풀이',
    'tight reaction loop': '숨·눈·입술 반응 반복',
    'repetitive counting-habit cliche': '숫자 세기 버릇 반복',
    'excessive ellipsis habit': '말줄임표 과다',
  };
  const COMMON_KO_LOAN_ABBREVS = new Set([
    'cm', 'mm', 'kg', 'km', 'ml', 'cc', 'px', 'ms', 'ok', 'vs', 'am', 'pm', 'no', 'ex', 'id', 'tv',
    'pc', 'dm', 'sns', 'sms', 'ai', 'rp', 'cg', 'hp', 'mp', 'bg', 'bgm', 'ost', 'mv', 'cf', 'url',
    'usb', 'led', 'atm', 'qr', 'pdf', 'gps', 'cctv', 'wifi', 'tmi', 'mbti', 'ptsd', 'adhd', 'asmr',
    'ooc', 'hud', 'npc', 'vip', 'ceo', 'pd', 'mc', 'dj',
    'gb', 'mb', 'kb', 'tb', 'mg', 'hz', 'db', 'fps', 'bpm', 'iq', 'eq', 'dna', 'fbi', 'cia', 'icu',
    'mri', 'ct', 'uv', 'diy', 'otp', 'pin', 'sim', 'vpn', 'lan', 'vr', 'ar', 'nfc', 'lcd', 'oled',
    'sos', 'mvp', 'vvip', 'tpo', 'ocd', 'sfx', 'vfx', 'lv', 'exp', 'sp', 'etc', 'ps', 'ad', 'bc',
  ]);
  const CAPITALIZED_EN_PROSE_LEAKS = new Set([
    'Suddenly', 'Slowly', 'Quietly', 'Softly', 'Finally', 'Really', 'Never', 'Always', 'Still', 'Just',
    'Then', 'When', 'Where', 'What', 'Why', 'How', 'Because', 'Although', 'However', 'Actually',
    'Wait', 'Stop', 'Please', 'Sorry', 'Here', 'There', 'Inside', 'Outside', 'Before', 'After',
    'Again', 'Almost', 'Already', 'Nothing', 'Something', 'Everything', 'Someone', 'Anyone', 'Everyone',
    'He', 'She', 'His', 'Her', 'They', 'Their', 'The', 'This', 'That', 'With', 'From', 'Into', 'Onto',
    'Through', 'Without',
    'Anyway', 'Perhaps', 'Maybe', 'Besides', 'Meanwhile', 'Instead', 'Therefore', 'Otherwise', 'Indeed',
    'Surely', 'Clearly', 'Honestly', 'Frankly', 'Simply', 'Barely', 'Hardly', 'Gently', 'Firmly', 'Quickly',
    'Calmly', 'Coldly', 'Warmly', 'Deeply', 'Tightly', 'Lightly', 'Heavily', 'Carefully', 'Silently',
    'Instantly', 'Immediately', 'Eventually', 'Gradually', 'Silence', 'Darkness', 'Though', 'While',
    'Until', 'Unless', 'Whether', 'During', 'Between', 'Against', 'Toward', 'Towards', 'Around', 'Across',
    'Behind', 'Beneath', 'Beyond', 'Above', 'Below', 'Enough', 'Rather', 'Quite', 'Nearly', 'Even', 'Only',
    'Sometimes', 'Often', 'Seldom', 'Rarely', 'Well', 'Yes', 'No', 'Fine', 'Right', 'Sure', 'True', 'False',
    'Wrong', 'Good', 'Bad', 'Great', 'Nice', 'Thanks', 'Look', 'Listen', 'Come', 'Now', 'Today', 'Tonight',
    'Tomorrow', 'Yesterday', 'Whatever', 'Whenever', 'Wherever', 'Whoever', 'Somehow', 'Somewhere',
    'Nobody', 'Nowhere', 'Everywhere', 'Anything', 'Anywhere', 'Impossible',
  ]);
  const GENERIC_NON_ENTITY_NAMES = new Set([
    '@persona', 'persona', 'user', 'char', 'assistant', 'system', 'narrator', 'world',
    '주인공', '유저', '사용자', '세계', '화자', '상황', '캐릭터', '모름', '없음', '미정',
  ]);
  const fmtTime = (ts) => {
    const n = Number(ts) || 0;
    if (!n) return '';
    const d = new Date(n);
    const p = v => String(v).padStart(2, '0');
    const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
    return d.toDateString() === new Date().toDateString() ? `오늘 ${hm}` : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
  };

  // Shared helpers come from the inlined LibraLink SDK (single source of truth: sdk/libra-link.js).
  const { escHtml } = LibraLink.utils.text;
  const { getHostApi } = LibraLink.utils.host;
  const escapeRegExp = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const isOocText = (text = '') => /^\s*(?:<(?:thinking|thoughts?|think)\b[^>]*>[\s\S]*?<\/(?:thinking|thoughts?|think)>\s*)*<ooc\b[^>]*>[\s\S]*<\/ooc>\s*$/i.test(String(text || ''));

  const stripAuxBlocks = (text = '') => String(text || '')
    .replace(/<thinking\b[^>]*>[\s\S]*?<\/thinking>/gi, ' ')
    .replace(/<thoughts?\b[^>]*>[\s\S]*?<\/thoughts?>/gi, ' ')
    .replace(/<reasoning\b[^>]*>[\s\S]*?<\/reasoning>/gi, ' ')
    .replace(/<((?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar))\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar)\b[^>]*\/?>/gi, ' ')
    .replace(/<(?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar)(?:\s+[^<>]*)?$/gi, ' ')
    .replace(/<ooc\b[^>]*>[\s\S]*?<\/ooc>/gi, ' ')
    .replace(/<lb-xnai\b[^>]*>[\s\S]*?<\/lb-xnai>/gi, ' ')
    .trim();

  // Transforms only plain narrative prose while keeping protected tags/code blocks intact.
  const mapUnprotectedSegments = (text = '', fn) => {
    const protectedRe = /(```[\s\S]*?```|`[^`\n]+`|<((?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar))\b[^>]*>[\s\S]*?<\/\2>|<thinking\b[^>]*>[\s\S]*?<\/thinking>|<thoughts?\b[^>]*>[\s\S]*?<\/thoughts?>|<reasoning\b[^>]*>[\s\S]*?<\/reasoning>|<lb-xnai\b[^>]*>[\s\S]*?<\/lb-xnai>|<ooc\b[^>]*>[\s\S]*?<\/ooc>|<[^>]+>|<[a-zA-Z][a-zA-Z0-9:_-]*(?:\s+[^<>]*)?$|\{\{[^}]+\}\})/gi;
    const src = String(text || '');
    let out = '';
    let last = 0;
    let m;
    while ((m = protectedRe.exec(src)) !== null) {
      if (m.index > last) out += fn(src.slice(last, m.index));
      out += m[0];
      last = m.index + m[0].length;
    }
    if (last < src.length) out += fn(src.slice(last));
    return out;
  };

  const isKoreanContext = (userText = '', recentAssistantTexts = []) => {
    const clean = (raw) => stripAuxBlocks(String(raw || '')).replace(/<[^>]+>/g, ' ');
    const uClean = clean(userText);
    const uKo = (uClean.match(/[가-힣]/g) || []).length;
    const uEn = (uClean.match(/[A-Za-z]/g) || []).length;
    if (uKo >= 2 && uKo >= uEn * 0.4) return true;
    const aJoined = (Array.isArray(recentAssistantTexts) ? recentAssistantTexts : []).slice(-2).map(clean).join(' ');
    const aKo = (aJoined.match(/[가-힣]/g) || []).length;
    const aEn = (aJoined.match(/[A-Za-z]/g) || []).length;
    return aKo >= 15 && aKo >= aEn * 0.4;
  };

  const cleanEntityName = (raw = '') => {
    let s = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (!s || /[:=]/.test(s)) return '';
    for (const sep of [',', '—', '–', '/', '|', '(', '[', ' - ']) {
      const idx = s.indexOf(sep);
      if (idx > 0) s = s.slice(0, idx).trim();
    }
    s = s.replace(/^[【\[(<「『"'“]+|[】\])>」』"'”]+$/g, '').trim();
    if (!s || s.length < 1 || s.length > 24) return '';
    if (GENERIC_NON_ENTITY_NAMES.has(s.toLowerCase())) return '';
    if (/^\d+$/.test(s)) return '';
    return s;
  };

  const splitLeadingClosedReasoningPrefix = (text = '') => {
    const src = String(text || '');
    const m = /^(\s*(?:<(thinking|thoughts?|think|reasoning|analysis)\b[^>]*>[\s\S]*?<\/\2>[ \t]*(?:\r?\n)*)+)/i.exec(src);
    return m ? { prefix: m[1], body: src.slice(m[1].length) } : { prefix: '', body: src };
  };

  const expandEntityNames = (entityNames = []) => {
    const specs = [];
    const seen = new Set();
    for (const raw of entityNames) {
      const tr = cleanEntityName(raw);
      if (!tr || seen.has(tr)) continue;
      const last = tr.charCodeAt(tr.length - 1);
      if (last < 0xAC00 || last > 0xD7A3) continue;
      seen.add(tr);
      specs.push({ name: tr, hasBatchim: (last - 0xAC00) % 28 !== 0 });
    }
    return specs.sort((a, b) => b.name.length - a.name.length);
  };

  const normalizeKoreanEntityParticles = (text = '', entityNames = []) => {
    const src = String(text || '');
    if (!src || !entityNames.length || isOocText(src)) return src;
    const specs = expandEntityNames(entityNames);
    if (!specs.length) return src;
    const compiled = specs.map((sp) => {
      const esc = escapeRegExp(sp.name);
      const wrong = sp.hasBatchim ? '(가|는|를|와|야|랑)' : '(이랑|이|은|을|과|아)';
      return {
        ...sp,
        re: new RegExp(`(^|[^가-힣A-Za-z0-9_])${esc}${wrong}(?=$|[\\s.,!?…~;:'"”’」』)\\]}])`, 'g'),
      };
    });
    const fixWithBatchim = { 가: '이', 는: '은', 를: '을', 와: '과', 야: '아', 랑: '이랑' };
    const fixNoBatchim = { 이랑: '랑', 이: '가', 은: '는', 을: '를', 과: '와', 아: '야' };
    return mapUnprotectedSegments(src, (seg) => {
      if (!/[가-힣]/.test(seg)) return seg;
      let cur = seg;
      for (const item of compiled) {
        if (!cur.includes(item.name)) continue;
        const map = item.hasBatchim ? fixWithBatchim : fixNoBatchim;
        cur = cur.replace(item.re, (_full, pre, p) => `${pre}${item.name}${map[p] || p}`);
      }
      return cur;
    });
  };

  const redactVisibleSecretMarkup = (text = '') => {
    const src = String(text || '');
    if (!src || (!src.includes('[[') && !src.includes(']]')) || isOocText(src)) return src;
    return mapUnprotectedSegments(src, (seg) => {
      if (!seg.includes('[[')) return seg;
      return seg
        .replace(/\[\[(?:비밀|secret)(?:[^\]]*)\]\][\s\S]*?\[\[\/\s*(?:비밀|secret)\s*\]\]/gi, '')
        .replace(/[ \t]*\[\[(?:공개|reveal)(?:\s+[^\]]*)?\]\][ \t]*/gi, '');
    });
  };

  const normalizeDialogueShadowLine = (value = '') => {
    let s = String(value ?? '').replace(/^[>\-*\s"'`“”‘’「」『』]+|[>\-*\s"'`“”‘’「」『』]+$/g, '');
    if (!s) return '';
    s = s.replace(/^(?:user|you|human|사용자|유저|나)\s*[:：]\s*/i, '');
    s = s.replace(/^[>\-*\s"'`“”‘’「」『』]+|[>\-*\s"'`“”‘’「」『』]+$/g, '');
    return s.replace(/\s+/g, ' ').trim().toLowerCase();
  };

  const stripLeadingDialogueShadow = (responseText = '', userText = '') => {
    const resp = String(responseText || '');
    const user = String(userText || '');
    if (!resp.trim() || user.trim().length < 4 || isOocText(resp)) return { text: resp, stripped: false };
    const { prefix, body } = splitLeadingClosedReasoningPrefix(resp);
    if (!body.trim()) return { text: resp, stripped: false };
    const userNorm = normalizeDialogueShadowLine(user);
    if (!userNorm) return { text: resp, stripped: false };
    const userLineNorms = user.split(/\r?\n/).map(normalizeDialogueShadowLine).filter(Boolean);
    const userQuotes = new Set();
    const quoteRe = /["“「『]([^"”」』\n]{2,140})["”」』]/g;
    let qm;
    while ((qm = quoteRe.exec(user)) !== null) {
      const qn = normalizeDialogueShadowLine(qm[1]);
      if (qn) userQuotes.add(qn);
    }

    const lines = body.split('\n');
    let idx = 0;
    let inspected = 0;
    let matchedShadow = false;
    let multiCursor = 0;
    while (idx < lines.length && inspected < 3) {
      const cand = lines[idx].replace(/\r$/, '').trim();
      if (!cand) { idx += 1; inspected += 1; continue; }
      const candNorm = normalizeDialogueShadowLine(cand);
      if (candNorm && (candNorm === userNorm || (cand.length <= 160 && userQuotes.has(candNorm)))) {
        matchedShadow = true;
        idx += 1;
        inspected += 1;
        continue;
      }
      if (userLineNorms.length >= 2 && userLineNorms.length <= 3 && multiCursor < userLineNorms.length && candNorm === userLineNorms[multiCursor]) {
        multiCursor += 1;
        idx += 1;
        inspected += 1;
        if (multiCursor === userLineNorms.length) matchedShadow = true;
        continue;
      }
      break;
    }
    if (!matchedShadow || idx === 0) return { text: resp, stripped: false };
    while (idx < lines.length && !lines[idx].replace(/\r$/, '').trim()) idx += 1;
    const remainingVisible = lines.slice(idx).join('\n').trim();
    if (!remainingVisible || !stripAuxBlocks(remainingVisible)) return { text: resp, stripped: false };
    const rebuilt = prefix ? `${prefix.replace(/[ \t]+$/, '')}${remainingVisible}` : remainingVisible;
    return { text: rebuilt, stripped: rebuilt !== resp };
  };

  const stripVisibleReasoningHeader = (text = '') => {
    const src = String(text || '');
    if (!src || isOocText(src)) return src;
    const { prefix, body } = splitLeadingClosedReasoningPrefix(src);
    if (!body) return src;
    let clean = body;
    // 1) Orphan closing </thinking> / </thoughts> / </think> without matching opener before it
    const orphanClose = /<\/(?:thinking|thoughts?|think)>\s*/i.exec(clean);
    if (orphanClose && orphanClose.index <= 12000 && !/<(?:thinking|thoughts?|think)\b/i.test(clean.slice(0, orphanClose.index))) {
      const afterClose = clean.slice(orphanClose.index + orphanClose[0].length).trimStart();
      if (afterClose && stripAuxBlocks(afterClose)) clean = afterClose;
    }
    // 2) Bare CoT header line at the top of visible output
    const bareHdr = /^\s*(?:\*\*|##+\s*)?(?:Thinking Process|Chain of Thought|Internal Reasoning|생각의\s*사슬)\s*[:：]?\s*(?:\*\*)?\s*(?:\r?\n|$)/i.exec(clean);
    if (bareHdr && bareHdr.index === 0) {
      const afterHdr = clean.slice(bareHdr[0].length);
      if (stripAuxBlocks(afterHdr)) clean = afterHdr;
    }
    // 3) Anchor-bounded English / procedural planning leak
    const anchorMatch = /(?:^|\n)(#\s*(?:Final\s+)?Response\b[^\n]*|##\s*Volume\b|\[\s*(?:Name|Customer Name|Client Name|Customer Age|Client Age)\s*:)/i.exec(clean);
    const leadingSlice = anchorMatch ? clean.slice(0, anchorMatch.index) : clean.slice(0, 2400);
    if (/(?:^|\n)\s*(?:The user wants me to|Let me analyze|Let me plan\s*:|Key requirements\s*:|Structure\s*:|Current state\s*:|I need to\s*:|Since this is Volume|Since the user input\b|Wait,\s+I need to|Wait,\s*the user\b|Let me begin\.?|(?:1\.\s*)?SHADOW\s+(?:PLAN|DRAFT)\b)/i.test(leadingSlice)) {
      if (anchorMatch && anchorMatch.index > 0) {
        let sliced = clean.slice(anchorMatch.index).trimStart();
        const respHdr = /^#\s*(?:Final\s+)?Response\b[^\n]*\r?\n+/i.exec(sliced);
        if (respHdr && stripAuxBlocks(sliced.slice(respHdr[0].length))) sliced = sliced.slice(respHdr[0].length).trimStart();
        if (stripAuxBlocks(sliced)) clean = sliced;
      } else {
        const beginMatch = /(?:^|\n)[ \t]*Let me begin\.?[ \t]*\r?\n+/i.exec(leadingSlice);
        if (beginMatch) {
          const sliced = clean.slice(beginMatch.index + beginMatch[0].length).trimStart();
          if (stripAuxBlocks(sliced)) clean = sliced;
        }
      }
    }
    if (clean === body) return src;
    return prefix ? `${prefix.replace(/[ \t]+$/, '')}${clean}` : clean;
  };

  const fixKoreanCounterSpacing = (text = '') => {
    const src = String(text || '');
    if (!src || isOocText(src)) return src;
    const { prefix, body } = splitLeadingClosedReasoningPrefix(src);
    const pktMatch = /\n*\s*(?:(?:<!--\s*)?HAYAKU_STATE_PACKET_START(?:\s*-->)?|(?:<!--\s*)?LOKI_MEMORY_LEDGER_START|(?:```[a-z0-9_-]*\s*)?<!--\s*ARAYA_PKT\b)[\s\S]*$/i.exec(body);
    const mainBody = pktMatch ? body.slice(0, pktMatch.index) : body;
    const tail = pktMatch ? body.slice(pktMatch.index) : '';
    const counterRe = /(\d+)[ \t]+(번째|번|회차|차례|회|개|명|시|분|초|시간|층|호)(?=$|[\s.,!?…~;:'"”’」』)\]}]|(?:이|가|은|는|을|를|의|에|에서|으로|로|과|와|도|만|부터|까지|마다|씩|쯤|정도|가량|간|동안|뒤|후|전|만에|째|차|뿐|이나|나|이라도|라도|이며|며|이고|고)(?=$|[\s.,!?…~;:'"”’」』)\]}]))/g;
    const ordinalRe = /(^|[^가-힣A-Za-z0-9])(?:제[ \t]+(\d+)[ \t]*(화|장|권|막)|제(\d+)[ \t]+(화|장|권|막))(?=$|[\s.,!?…~;:'"”’」』)\]}]|(?:이|가|은|는|을|를|의|에|에서|으로|로|과|와|도|만|부터|까지|째|차)(?=$|[\s.,!?…~;:'"”’」』)\]}]))/g;
    const fixedBody = mapUnprotectedSegments(mainBody, seg => seg
      .replace(counterRe, '$1$2')
      .replace(ordinalRe, (_m, pre, n1, u1, n2, u2) => `${pre}제${n1 || n2}${u1 || u2}`));
    return `${prefix}${fixedBody}${tail}`;
  };

  const repairKoreanNarrativeSpacing = (text = '', protectedTerms = []) => {
    const src = String(text || '');
    if (!src || isOocText(src) || !/[가-힣]/.test(src)) return src;
    const cleanTerms = [...new Set((Array.isArray(protectedTerms) ? protectedTerms : [])
      .map(t => String(t || '').trim())
      .filter(t => t.length >= 2 && t.length <= 64))].sort((a, b) => b.length - a.length);
    const countOccurrences = (hay, needle) => hay.split(needle).length - 1;
    const preservesTerms = (before, after) => cleanTerms.every((term) => {
      const bc = countOccurrences(before, term);
      return bc === 0 || countOccurrences(after, term) >= bc;
    });
    const limitReplace = (seg, re, fn, state) => {
      if (state.count >= 16) return seg;
      return seg.replace(re, (...args) => {
        if (state.count >= 16) return args[0];
        const rep = fn(...args);
        if (rep !== args[0]) state.count += 1;
        return rep;
      });
    };
    const punctJoinRe = /([가-힣])(\.(?!\.)|[!?。！？]+)([가-힣])/g;
    const termJoinRe = /(했다|말했다|보았다|봤다|들었다|느꼈다|알았다|생각했다|바라보았다|바라봤다|웃었다|울었다|멈췄다|멈추었다|들어갔다|나갔다|돌아섰다|되었다|있었다|없었다|숨겼다|침묵했다|깨달았다|드러냈다)(그리고|그러나|하지만|그런데|그러므로|그래서|그러자|그러면서|한편|결국|마침내|오히려|다만|그는|그녀는|나는|우리는|그가|그녀가|내가|우리가|그를|그녀를|나를)(?=$|[\s.,!?…~;:'"”’」』)\]}]|[가-힣])/g;
    const clausePronounRe = /([가-힣]{2,16}(?:했고|였고|었고|았고|지만|는데|면서))(그는|그녀는|나는|우리는|그가|그녀가|내가|우리가|그를|그녀를|나를)(?=$|[\s.,!?…~;:'"”’」』)\]}])/g;
    const connPronounRe = /(^|[\s.,!?…~"“'‘「『(\[{])(그리고|그러나|하지만|그런데|그러므로|그래서|그러자|그러면서|결국|마침내)(그는|그녀는|나는|우리는|그가|그녀가|내가|우리가|그를|그녀를|나를)(?=$|[\s.,!?…~;:'"”’」』)\]}])/g;
    const negAuxRe = /(멈추지|하지|가지|오지|믿지|보지|듣지|말하지|의심하지|피하지|숨기지|드러내지|움직이지|대답하지)(않았다|않는다|않았고|않았지만|않은|못했다|못한다|못했고|못했지만)(?=$|[\s.,!?…~;:'"”’」』)\]}])/g;
    return mapUnprotectedSegments(src, (seg) => {
      if (!/[가-힣]/.test(seg)) return seg;
      const state = { count: 0 };
      let cur = limitReplace(seg, punctJoinRe, (_m, a, b, c) => `${a}${b} ${c}`, state);
      cur = limitReplace(cur, termJoinRe, (_m, a, b) => `${a} ${b}`, state);
      cur = limitReplace(cur, clausePronounRe, (_m, a, b) => `${a} ${b}`, state);
      cur = limitReplace(cur, connPronounRe, (_m, a, b, c) => `${a}${b} ${c}`, state);
      cur = limitReplace(cur, negAuxRe, (_m, a, b) => `${a} ${b}`, state);
      if (cur === seg) return cur;
      return preservesTerms(seg, cur) ? cur : seg;
    });
  };

  const splitUnprotectedParts = (text = '') => {
    const protectedRe = /(```[\s\S]*?```|`[^`\n]+`|<((?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar))\b[^>]*>[\s\S]*?<\/\2>|<thinking\b[^>]*>[\s\S]*?<\/thinking>|<thoughts?\b[^>]*>[\s\S]*?<\/thoughts?>|<reasoning\b[^>]*>[\s\S]*?<\/reasoning>|<lb-xnai\b[^>]*>[\s\S]*?<\/lb-xnai>|<ooc\b[^>]*>[\s\S]*?<\/ooc>|<[^>]+>|<[a-zA-Z][a-zA-Z0-9:_-]*(?:\s+[^<>]*)?$|\{\{[^}]+\}\}|https?:\/\/[^\s<>"'”’」』)\]}]+)/gi;
    const src = String(text || '');
    const parts = [];
    let last = 0;
    let m;
    while ((m = protectedRe.exec(src)) !== null) {
      if (m.index > last) parts.push({ protected: false, text: src.slice(last, m.index) });
      parts.push({ protected: true, text: m[0] });
      last = m.index + m[0].length;
    }
    if (last < src.length) parts.push({ protected: false, text: src.slice(last) });
    return parts;
  };

  const detectExcessiveEllipses = (text = '') => {
    const visible = stripAuxBlocks(text)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`\n]+`/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\{\{[^}]+\}\}/g, ' ')
      .replace(/https?:\/\/\S+/gi, ' ');
    const longRunRe = /\.{4,}|…{2,}|\.+…+[.…]*|…+\.+[.…]*|(?:…|\.{3})(?:[ \t]+(?:…|\.{3}))+/g;
    const longRuns = (visible.match(longRunRe) || []).length;
    const norm = visible.replace(longRunRe, '…');
    const tokRe = /(?:…|\.{3})/g;
    let total = 0;
    let midClause = 0;
    let m;
    while ((m = tokRe.exec(norm)) !== null) {
      total += 1;
      const lineStart = norm.lastIndexOf('\n', m.index - 1) + 1;
      const nlAfter = norm.indexOf('\n', m.index + m[0].length);
      const lineEnd = nlAfter === -1 ? norm.length : nlAfter;
      const left = norm.slice(lineStart, m.index);
      const right = norm.slice(m.index + m[0].length, lineEnd);
      if (/[가-힣A-Za-z0-9][ \t]*$/.test(left) && /^[ \t]*[가-힣A-Za-z0-9]/.test(right)) {
        midClause += 1;
      }
    }
    const excessive = longRuns >= 2 || total >= 6 || midClause >= 3;
    return { total, longRuns, midClause, excessive };
  };

  const trimExcessiveEllipses = (text = '') => {
    const src = String(text || '');
    if (!src || isOocText(src)) return src;
    const parts = splitUnprotectedParts(src).map((p) => {
      if (p.protected) return p;
      const seg = p.text
        .replace(/\.+…+[.…]*|…+\.+[.…]*|…{2,}/g, '…')
        .replace(/\.{4,}/g, '...')
        .replace(/(…|\.{3})(?:[ \t]+(?:…|\.{3}))+/g, '$1');
      return { protected: false, text: seg };
    });

    const tokens = [];
    let paraId = 0;
    let sentId = 0;
    let hangulLen = 0;
    const sentAdvanceRe = /(?<!\.)\.(?!\.)|[!?。！？]/;
    const countNewlines = (s) => {
      let c = 0;
      for (let i = 0; i < s.length; i += 1) if (s.charCodeAt(i) === 10) c += 1;
      return c;
    };

    for (let partIdx = 0; partIdx < parts.length; partIdx += 1) {
      const part = parts[partIdx];
      if (part.protected) {
        const nl = countNewlines(part.text);
        if (nl > 0) {
          paraId += nl;
          sentId = 0;
        }
        continue;
      }
      const seg = part.text;
      hangulLen += (seg.match(/[가-힣]/g) || []).length;
      const tokRe = /(?:…|\.{3})/g;
      let prevEnd = 0;
      let m;
      while ((m = tokRe.exec(seg)) !== null) {
        const gap = seg.slice(prevEnd, m.index);
        if (gap.includes('\n')) {
          paraId += countNewlines(gap);
          sentId = 0;
          const tail = gap.slice(gap.lastIndexOf('\n') + 1);
          if (sentAdvanceRe.test(tail)) sentId += 1;
        } else if (sentAdvanceRe.test(gap)) {
          sentId += 1;
        }
        const start = m.index;
        const end = start + m[0].length;
        const lineStart = seg.lastIndexOf('\n', start - 1) + 1;
        const nlAfter = seg.indexOf('\n', end);
        const lineEnd = nlAfter === -1 ? seg.length : nlAfter;
        let left = seg.slice(lineStart, start);
        if (lineStart === 0 && partIdx > 0 && !/\n$/.test(parts[partIdx - 1].text)) {
          const prevTxt = parts[partIdx - 1].text;
          if (/^(?:\{\{|`)/.test(prevTxt)) left = `X${left}`;
        }
        const right = seg.slice(end, lineEnd);
        const leftTrim = left.trim();
        const rightTrim = right.trim();
        let kind;
        if ((/(?:["“「『'‘])[ \t]*$/.test(left) && /^[ \t]*[!?~]*["”」』'’]/.test(right))
          || (!/[가-힣A-Za-z0-9]/.test(left) && !/[가-힣A-Za-z0-9]/.test(right))) {
          kind = 'standalone';
        } else if ((leftTrim === '' || /["“「『'‘(\[{.!?。！？]$/.test(leftTrim)) && /^[ \t]*[가-힣A-Za-z0-9]/.test(right)) {
          kind = 'leading';
        } else if (rightTrim === '' || /^[!?~]*["”」』'’)\]}]/.test(rightTrim) || /^[!?]/.test(rightTrim)) {
          kind = 'trailing';
        } else {
          kind = 'mid';
        }
        tokens.push({
          partIdx,
          start,
          end,
          paraId,
          sentKey: `${paraId}:${sentId}`,
          kind,
          stutter: false,
        });
        prevEnd = end;
      }
      const tailGap = seg.slice(prevEnd);
      if (tailGap.includes('\n')) {
        paraId += countNewlines(tailGap);
        sentId = 0;
        const tail = tailGap.slice(tailGap.lastIndexOf('\n') + 1);
        if (sentAdvanceRe.test(tail)) sentId += 1;
      } else if (sentAdvanceRe.test(tailGap)) {
        sentId += 1;
      }
    }

    if (!tokens.length) return parts.map(p => p.text).join('');

    const midBySent = new Map();
    for (const t of tokens) {
      if (t.kind === 'mid') midBySent.set(t.sentKey, (midBySent.get(t.sentKey) || 0) + 1);
    }
    for (const t of tokens) {
      if (t.kind === 'mid' && (midBySent.get(t.sentKey) || 0) >= 2) t.stutter = true;
    }

    const maxEllipses = Math.min(5, Math.max(3, Math.floor(hangulLen / 350) + 2));
    const candidates = tokens.filter(t => !t.stutter);
    const kept = new Set();
    if (candidates.length <= maxEllipses) {
      candidates.forEach(t => kept.add(t));
    } else {
      let used = 0;
      const usedPara = new Set();
      let keptLeading = 0;
      let lastLeadingPara = -10;
      let keptMid = 0;
      for (const t of candidates) {
        if (t.kind === 'standalone') {
          kept.add(t);
          used += 1;
          usedPara.add(t.paraId);
        }
      }
      for (const t of candidates) {
        if (used >= maxEllipses) break;
        if (t.kind === 'trailing' && !usedPara.has(t.paraId)) {
          kept.add(t);
          used += 1;
          usedPara.add(t.paraId);
        }
      }
      for (const t of candidates) {
        if (used >= maxEllipses || keptLeading >= 2) break;
        if (t.kind === 'leading' && !usedPara.has(t.paraId) && (t.paraId - lastLeadingPara) >= 2) {
          kept.add(t);
          used += 1;
          keptLeading += 1;
          lastLeadingPara = t.paraId;
          usedPara.add(t.paraId);
        }
      }
      for (let i = candidates.length - 1; i >= 0; i -= 1) {
        if (used >= maxEllipses || keptMid >= 1) break;
        const t = candidates[i];
        if (t.kind === 'mid' && !usedPara.has(t.paraId)) {
          kept.add(t);
          used += 1;
          keptMid += 1;
          usedPara.add(t.paraId);
        }
      }
    }

    const dropByPart = new Map();
    for (const t of tokens) {
      if (kept.has(t)) continue;
      if (!dropByPart.has(t.partIdx)) dropByPart.set(t.partIdx, []);
      dropByPart.get(t.partIdx).push(t);
    }

    for (const [partIdx, list] of dropByPart.entries()) {
      let seg = parts[partIdx].text;
      list.sort((a, b) => b.start - a.start);
      for (const t of list) {
        let wsL = t.start;
        while (wsL > 0 && (seg[wsL - 1] === ' ' || seg[wsL - 1] === '\t')) wsL -= 1;
        let wsR = t.end;
        while (wsR < seg.length && (seg[wsR] === ' ' || seg[wsR] === '\t')) wsR += 1;
        const chBefore = wsL > 0 ? seg[wsL - 1] : '';
        const chAfter = wsR < seg.length ? seg[wsR] : '';
        if (t.kind === 'leading') {
          const rep = /[.!?。！？]/.test(chBefore) ? ' ' : '';
          seg = seg.slice(0, wsL) + rep + seg.slice(wsR);
        } else if (t.kind === 'mid') {
          const rep = /[,;:]/.test(chAfter) ? '' : ' ';
          seg = seg.slice(0, wsL) + rep + seg.slice(wsR);
        } else {
          let rep = '';
          if (!/^[!?]/.test(chAfter) && /[가-힣A-Za-z0-9]/.test(chBefore) && !/[.!?。！？]/.test(chBefore)) {
            rep = '.';
          }
          seg = seg.slice(0, wsL) + rep + seg.slice(t.end);
        }
      }
      parts[partIdx].text = seg;
    }

    return parts.map(p => p.text).join('');
  };

  const stripEnglishParentheticalGlosses = (text = '', opts = {}) => {
    const src = String(text || '');
    if (!src || isOocText(src) || !/[가-힣]/.test(src)) return src;
    const visibleKo = (stripAuxBlocks(src).replace(/<[^>]+>/g, ' ').match(/[가-힣]/g) || []).length;
    if (visibleKo < 10) return src;
    const allowedWords = new Set(COMMON_KO_LOAN_ABBREVS);
    for (const srcItem of [opts.userText || '', ...(Array.isArray(opts.allowedTerms) ? opts.allowedTerms : [])]) {
      for (const w of String(srcItem).match(/[A-Za-z]{2,}/g) || []) allowedWords.add(w.toLowerCase());
    }
    return mapUnprotectedSegments(src, (seg) => {
      if (!/[가-힣]/.test(seg) || !/[(\uFF08]/.test(seg)) return seg;
      return seg.replace(/([가-힣])[ \t]*[\(（]([a-z][a-z0-9\s,'’\-]{1,42})[\)）]/g, (full, ko, inner) => {
        const words = inner.match(/[a-z]{2,}/g) || [];
        if (!words.length || words.every(w => allowedWords.has(w))) return full;
        return ko;
      });
    });
  };

  const detectForeignLanguageLeaks = (text = '', opts = {}) => {
    const visible = stripAuxBlocks(text)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`\n]+`/g, ' ')
      .replace(/\[LBDATA START\][\s\S]*?\[LBDATA END\]/gi, ' ')
      .replace(/^\s*\[\s*\d{2}\/\d{2}[^\n]*\]\s*$/gm, ' ')
      .replace(/^\s*(?:◈CG|⏱️)[^\n]*$/gm, ' ')
      .replace(/^\s*#{1,4}\s*(?:Chatindex|응답)[^\n]*$/gm, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\{\{[^}]+\}\}/g, ' ')
      .replace(/https?:\/\/\S+/gi, ' ');
    const hangulCount = (visible.match(/[가-힣]/g) || []).length;
    const latinCount = (visible.match(/[A-Za-z]/g) || []).length;
    const userKo = (String(opts.userText || '').match(/[가-힣]/g) || []).length;
    const hasKoreanRatio = hangulCount >= 15 && hangulCount >= latinCount * 0.15;
    const hasUserKoreanCtx = hangulCount >= 8 && userKo >= 4;
    if (!hasKoreanRatio && !hasUserKoreanCtx) return [];
    const hits = [];
    const pushHit = (tok) => {
      if (tok && !hits.includes(tok) && hits.length < 8) hits.push(tok);
    };
    const cjkPlain = visible.replace(/\([^)\n]{1,40}\)/g, ' ');
    const cjkRe = /[\u4E00-\u9FFF]{2,}|(?<=[가-힣])[\u4E00-\u9FFF]|[\u4E00-\u9FFF](?=[가-힣])|(?<=[가-힣\s])[他她它这那们着过为说让把被的了](?=[가-힣\s,.!?…—])|[\u3040-\u309F\u30A0-\u30FF]+/g;
    let m;
    while ((m = cjkRe.exec(cjkPlain)) !== null) pushHit(m[0]);
    const allowedWords = new Set(COMMON_KO_LOAN_ABBREVS);
    for (const src of [opts.userText || '', ...(Array.isArray(opts.allowedTerms) ? opts.allowedTerms : [])]) {
      for (const w of String(src).match(/[A-Za-z]{2,}/g) || []) allowedWords.add(w.toLowerCase());
    }
    const phraseRe = /(?<![A-Za-z0-9_])[A-Z][a-z]*(?:'[a-z]+)?(?:[ \t]+[a-z]{1,20}(?:'[a-z]+)?)+(?![A-Za-z0-9_])/g;
    while ((m = phraseRe.exec(visible)) !== null) {
      const words = m[0].match(/[A-Za-z]{2,}/g) || [];
      if (words.some(w => !allowedWords.has(w.toLowerCase()))) pushHit(m[0].trim().slice(0, 40));
    }
    const fusedCapRe = /(?<![A-Za-z0-9_])([A-Z][a-z]{2,})(?=(?:했다|한다|하다|하게|한|된|되다|됐다|스러운|스럽게|적인|적으로|해졌다|해지다))/g;
    while ((m = fusedCapRe.exec(visible)) !== null) {
      if (!allowedWords.has(m[1].toLowerCase())) pushHit(m[1]);
    }
    const capRe = /(?<![A-Za-z0-9_]|[A-Za-z0-9_]\.)[A-Z][a-z]+(?![A-Za-z0-9_]|\.[A-Za-z0-9_])/g;
    while ((m = capRe.exec(visible)) !== null) {
      if (CAPITALIZED_EN_PROSE_LEAKS.has(m[0]) && !allowedWords.has(m[0].toLowerCase())) pushHit(m[0]);
    }
    const lowerRe = /(?<![A-Za-z0-9_.]\b|[A-Za-z0-9_])[a-z]{2,}(?![A-Za-z0-9_]|\.[A-Za-z0-9_])/g;
    while ((m = lowerRe.exec(visible)) !== null) {
      if (!allowedWords.has(m[0])) pushHit(m[0]);
    }
    return hits;
  };

  const detectNarratorDiagnosticFormula = (text = '') => {
    const visible = stripAuxBlocks(text)
      .replace(/"[^"\n]{1,400}"|“[^”\n]{1,400}”|「[^」\n]{1,400}」|『[^』\n]{1,400}』/g, ' "" ');
    if (!visible.trim()) return [];
    const patterns = [
      /(?:그건|그것은|이건|그\s*행동은|그\s*침묵은)\s+[^\n.!?]{1,44}(?:이라는|라는)\s*(?:뜻|의미|방패|방어벽|방어기제|번역|증거|신호)였/,
      /[가-힣A-Za-z0-9_]{1,20}의\s*언어에서(?:는)?\s+[^\n.!?]{1,48}(?:였|이었|뜻이었|의미였)/,
      /[^\n.!?]{2,36}(?:와|과)\s*같은\s*뜻이었/,
      /(?:그\s*말의\s*진짜\s*뜻|감정을\s*압축한\s*것이었|마음을\s*압축한\s*것이었|방어기제였다|번역이었다)/,
      /\bin\s+[A-Z][A-Za-z'’-]{1,24}(?:'s|’s)\s+language,\s+[^\n.!?]{1,56}\bmeant\b/i,
      /\bthat\s+was\s+(?:his|her|their)\s+(?:defense\s+mechanism|translation|shield|way\s+of\s+saying)\b/i,
    ];
    const hits = [];
    for (const re of patterns) {
      const m = re.exec(visible);
      if (m && !hits.includes(m[0].trim())) hits.push(m[0].trim().slice(0, 48));
      if (hits.length >= 4) break;
    }
    return hits;
  };

  const detectCountingHabitCliches = (text = '') => {
    const src = String(text || '');
    if (!src.trim()) return [];
    const patterns = [
      /(?:숫자|호흡|박자|리듬|걸음|계단|손가락|횟수|순서|촉감|의자|창문|타일|마디|멈춤|(?:^|[^가-힣])(?:초|숨|문|칸))(?:을|를)?\s*(?:세(?:고|었|며|기|려|는|어|다)|셌다|센다)/g,
      /세는\s*(?:습관|버릇|사람|얼굴|모양)|(?:숫자|손가락)\s*세기(?:\s*(?:습관|버릇|실패|중단|포기|고착))?/g,
      /(?:속으로|입속으로|습관처럼|습관적으로|무의식적으로)\s*(?:숫자를?\s*)?(?:세(?:고|었|며|기|려|는|어|다)|셌다|센다)|(?:무엇|무언가|뭔가)를?\s*(?:세(?:고|었|며|는)|셌다|센다)/g,
      /\b(?:silently\s+|habitually\s+|mentally\s+)?(?:counting|counted|tallying)\s+(?:the\s+)?(?:seconds|breaths|beats|steps|tiles|fingers|numbers|repetitions|chairs|doors)\b|\bhabit\s+of\s+counting\b/gi,
      /(?:첫째|둘째|셋째|\d+초\s*동안|\d+번\s*숨)/g,
    ];
    const hits = [];
    for (const re of patterns) {
      let m;
      while ((m = re.exec(src)) !== null) {
        const s = m[0].replace(/\s+/g, ' ').trim();
        if (s && !hits.includes(s)) {
          hits.push(s);
          if (hits.length >= 5) return hits;
        }
      }
    }
    return hits;
  };

  const buildPatternGuard = (messages = []) => {
    const rawAi = (Array.isArray(messages) ? messages : [])
      .filter((m) => {
        if (!m || m.disabled || m.isComment) return false;
        const r = String(m.role || '').toLowerCase();
        return r === 'assistant' || r === 'ai' || r === 'model' || r === 'bot' || r === 'char' || r === 'character';
      })
      .map(m => String(m.data ?? m.content ?? ''))
      .filter(raw => raw && !isOocText(raw))
      .slice(-3);

    let countingTurnHits = 0;
    let latestTurnCountingHits = 0;
    let ellipsisTurnHits = 0;
    let latestEllipsisExcessive = false;
    const allCountingSnippets = [];
    rawAi.forEach((raw, idx) => {
      const hits = detectCountingHabitCliches(raw);
      if (hits.length) {
        countingTurnHits += 1;
        hits.forEach((h) => { if (!allCountingSnippets.includes(h) && allCountingSnippets.length < 2) allCountingSnippets.push(h); });
      }
      if (idx + 1 === rawAi.length) latestTurnCountingHits = hits.length;
      const el = detectExcessiveEllipses(raw);
      if (el.excessive || el.total >= 4) ellipsisTurnHits += 1;
      if (idx + 1 === rawAi.length) latestEllipsisExcessive = el.excessive;
    });
    const countingCarryover = countingTurnHits >= 2 || latestTurnCountingHits >= 2;
    const ellipsisCarryover = ellipsisTurnHits >= 2 || latestEllipsisExcessive;

    const cleaned = rawAi.map(raw => stripAuxBlocks(raw).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (cleaned.length < 2 && !countingCarryover && !ellipsisCarryover) return { score: 0, prompt: '', flaggedCliches: [], bannedPhrases: [] };

    const openings = cleaned.map((t) => {
      const words = t.split(/\s+/);
      if (words.length >= 4) return words.slice(0, Math.min(8, words.length)).join(' ').toLowerCase();
      if (t.length >= 20) {
        const firstClause = t.split(/[。！？、.!?]/)[0].trim();
        if (firstClause.length >= 10) return firstClause.slice(0, 24).toLowerCase();
      }
      return '';
    });
    const repeatedOpenings = [];
    openings.forEach((op, i) => {
      if (op && openings.slice(0, i).includes(op) && !repeatedOpenings.includes(op)) repeatedOpenings.push(op);
    });

    const sentences = [];
    for (const t of cleaned) {
      for (const s of t.split(/(?<=[.!?。！？…])\s+/)) {
        const tr = s.trim().toLowerCase();
        if (tr.length >= 16 && tr.length <= 140) sentences.push(tr);
      }
    }
    const repeatedSentences = [];
    sentences.forEach((s, i) => {
      if (sentences.slice(0, i).includes(s) && !repeatedSentences.includes(s)) repeatedSentences.push(s);
    });

    const reactionLoop = cleaned.length >= 2 && cleaned.every(t => (t.match(/(숨|눈|입술|시선|손끝|어깨|손가락|breath|eyes|lips|gaze|shoulder|fingers|息|目|唇|視線|指先)/gi) || []).length >= 2);
    const flaggedCliches = [];
    if (repeatedOpenings.length) flaggedCliches.push('same opening cadence');
    if (repeatedSentences.length) flaggedCliches.push('reused sentence pattern');
    if (reactionLoop) flaggedCliches.push('tight reaction loop');
    if (countingCarryover) flaggedCliches.push('repetitive counting-habit cliche');
    if (ellipsisCarryover) flaggedCliches.push('excessive ellipsis habit');

    const score = Math.min(10, repeatedOpenings.length * 3 + repeatedSentences.length * 2 + (flaggedCliches.length > 2 ? 1 : 0) + (countingCarryover ? 4 : 0) + (ellipsisCarryover ? 4 : 0));
    if (score < 4) return { score, prompt: '', flaggedCliches, bannedPhrases: [] };

    const bannedPhrases = [...allCountingSnippets, ...repeatedOpenings, ...repeatedSentences].slice(0, 4);
    const variationHint = countingCarryover
      ? 'Break any prior-turn counting-habit carryover immediately: express tension or focus through varied posture, gaze, silence, or surroundings.'
      : (ellipsisCarryover
        ? 'Stop overusing ellipses (... / ……) in dialogue and narration; write complete, clean sentences with at most 1-2 short ellipses only where genuinely needed.'
        : (repeatedOpenings.length
          ? 'Vary sentence openings and let reactions manifest through different sensory channels or actions.'
          : 'Break the current prose loop with a different sentence rhythm, reaction order, or descriptive focus.'));
    const prompt = [
      '[Pattern Guard]',
      `expression_repetition: ${score}/10`,
      `flagged_cliches: ${flaggedCliches.join('; ') || 'none'}`,
      `avoid_repeating: ${bannedPhrases.join(' | ') || 'none'}`,
      `variation_hint: ${variationHint}`,
      'Keep this as style variation guidance only. Do not override current user intent, canon, character voice, or explicit instructions.',
    ].join('\n');
    return { score, prompt, flaggedCliches, bannedPhrases };
  };

  // ── Quirk Guard (Dusk quirks.js concept: detect actual repetition + 4-turn cooldown, never pre-list banned words) ──
  const QUIRK_WINDOW = 6;
  const QUIRK_MIN_HITS = 2;
  const QUIRK_MIN_SPREAD = 2;
  const QUIRK_REST_TURNS = 4;
  const QUIRK_MAX_LINES = 3;
  const QUIRK_ECHO_LEN = 18;
  const QUIRK_ECHO_COVER = 0.35;
  const QUIRK_ORDER_RUN = 3;
  const MODERN_SETTING_RE = /스마트폰|휴대폰|인터넷|SNS|유튜브|편의점|지하철|아파트|컴퓨터|smartphone|internet|modern/i;
  const DEFAULT_QUIRK_RULES = Object.freeze([
    { id: 'glasses', name: '안경 올리기', pattern: '안경을\\s*(?:치켜|밀어|고쳐|추켜)', hint: '지적인 인상은 안경 동작 대신 인물의 관찰이나 말투로 드러내세요.' },
    { id: 'tablet', name: '태블릿·데이터 분석', pattern: '태블릿|데이터를?\\s*분석|분석\\s*결과', hint: '태블릿이나 데이터 분석 표현 대신 자연스러운 대사와 추론으로 풀어내세요.' },
    { id: 'tail', name: '꼬리 과장', pattern: '꼬리.{0,12}?(?:프로펠러|붕붕|살랑|흔들)|꼬리가\\s*있었다면', hint: '흥분이나 기쁨은 꼬리 과장 대신 다른 구체적인 몸짓이나 호흡으로 표현하세요.' },
    { id: 'sofa', name: '옆자리 팡팡', pattern: '(?:소파|옆자리|침대)[를을]?\\s*(?:팡팡|톡톡|두드)', hint: '자리를 두드리는 동작 대신 시선이나 말로 가까워짐을 유도하세요.' },
    { id: 'meme_modern', name: '현대 인터넷 밈', meme: true, pattern: '현기증\\s*(?:난다|나요|이)|킹받|어질어질|뇌정지', hint: '현대 인터넷 밈 표현을 피하고 세계관에 어울리는 문체로 쓰세요.' },
  ]);
  const parseCustomQuirks = (raw = '') => {
    const out = [];
    for (const line0 of String(raw || '').split(/\r?\n/)) {
      const line = line0.trim();
      if (!line) continue;
      const firstIdx = line.indexOf('|');
      const lastIdx = line.lastIndexOf('|');
      if (firstIdx < 0 || lastIdx <= firstIdx) continue;
      const name = line.slice(0, firstIdx).trim();
      const pattern = line.slice(firstIdx + 1, lastIdx).trim();
      const hint = line.slice(lastIdx + 1).trim();
      if (!pattern || !hint) continue;
      try {
        new RegExp(pattern, 'gi');
        out.push({ id: `custom_${out.length + 1}`, name: name.slice(0, 32) || '사용자 버릇', pattern, hint: hint.slice(0, 200) });
      } catch (_) {}
    }
    return out;
  };
  const squashQuirkText = (s = '') => String(s || '').replace(/\s+/g, '').toLowerCase();
  const detectUserEchoQuirk = (userText = '', aiText = '') => {
    const uClean = squashQuirkText(String(userText || '').replace(/"[^"\n]*"|“[^”\n]*”/g, ''));
    const aClean = squashQuirkText(String(aiText || '').replace(/"[^"\n]*"|“[^”\n]*”/g, ''));
    if (uClean.length < 15 || aClean.length < 15) return false;
    for (let i = 0; i <= uClean.length - QUIRK_ECHO_LEN; i += 3) {
      if (aClean.includes(uClean.slice(i, i + QUIRK_ECHO_LEN))) return true;
    }
    const grams = new Set();
    for (let i = 0; i <= uClean.length - 4; i += 1) grams.add(uClean.slice(i, i + 4));
    if (!grams.size) return false;
    let hit = 0;
    for (const g of grams) if (aClean.includes(g)) hit += 1;
    return (hit / grams.size) >= QUIRK_ECHO_COVER;
  };
  const detectOrderLockQuirk = (aiTexts = []) => {
    if (aiTexts.length < QUIRK_ORDER_RUN) return false;
    const sigs = aiTexts.slice(-QUIRK_ORDER_RUN).map((t) => {
      const paras = String(t || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
      if (paras.length < 2) return '';
      return paras.slice(0, 3).map((p) => {
        if (/^["“「『]/.test(p)) return 'Q';
        const m = /^([가-힣A-Za-z0-9_]{1,12})/.exec(p);
        return m ? `N:${m[1]}` : 'N';
      }).join('>');
    });
    return Boolean(sigs[0]) && sigs.every(s => s === sigs[0]);
  };
  const detectQuirks = (messages = [], opts = {}) => {
    const list = Array.isArray(messages) ? messages : [];
    const aiTexts = list
      .filter((m) => {
        if (!m || m.disabled || m.isComment) return false;
        const r = String(m.role || '').toLowerCase();
        return r === 'assistant' || r === 'ai' || r === 'model' || r === 'bot' || r === 'char' || r === 'character';
      })
      .map(m => stripAuxBlocks(String(m.data ?? m.content ?? '')).trim())
      .filter(t => t && !isOocText(t))
      .slice(-QUIRK_WINDOW);
    const cooldowns = opts.cooldowns && typeof opts.cooldowns === 'object' ? { ...opts.cooldowns } : {};
    if (!aiTexts.length) return { triggered: [], lines: [], prompt: '', nextCooldowns: cooldowns };
    const turnIdx = Number(opts.turnIdx || 0);
    const inCooldown = (id) => cooldowns[id] != null && turnIdx >= Number(cooldowns[id]) && (turnIdx - Number(cooldowns[id])) < QUIRK_REST_TURNS;
    const modernCtx = MODERN_SETTING_RE.test(`${opts.loreText || ''}\n${aiTexts.slice(-2).join('\n')}\n${opts.userText || ''}`);
    const rules = [...DEFAULT_QUIRK_RULES, ...parseCustomQuirks(opts.customQuirks || '')];
    const candidates = [];
    for (const rule of rules) {
      if (rule.meme && modernCtx) continue;
      if (inCooldown(rule.id)) continue;
      let re;
      try { re = new RegExp(rule.pattern, 'gi'); } catch (_) { continue; }
      let hits = 0;
      let spread = 0;
      let latestHits = 0;
      aiTexts.forEach((t, idx) => {
        re.lastIndex = 0;
        const m = t.match(re);
        const c = m ? m.length : 0;
        if (c > 0) {
          hits += c;
          spread += 1;
          if (idx + 1 === aiTexts.length) latestHits = c;
        }
      });
      if ((hits >= QUIRK_MIN_HITS && spread >= QUIRK_MIN_SPREAD) || latestHits >= 3) {
        candidates.push({ id: rule.id, name: rule.name, hint: rule.hint, score: hits + spread });
      }
    }
    let lastAiIdx = -1;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const m = list[i];
      if (!m || m.disabled || m.isComment) continue;
      const r = String(m.role || '').toLowerCase();
      if (r === 'assistant' || r === 'ai' || r === 'model' || r === 'bot' || r === 'char' || r === 'character') {
        const txt = stripAuxBlocks(String(m.data ?? m.content ?? '')).trim();
        if (txt && !isOocText(txt)) { lastAiIdx = i; break; }
      }
    }
    let prevUserInList = '';
    if (lastAiIdx > 0) {
      for (let i = lastAiIdx - 1; i >= 0; i -= 1) {
        const m = list[i];
        if (!m || m.disabled || m.isComment) continue;
        if (String(m.role || '').toLowerCase() === 'user') {
          prevUserInList = String(m.data ?? m.content ?? '');
          break;
        }
      }
    }
    const lastUser = opts.prevUserText !== undefined
      ? String(opts.prevUserText || '')
      : (prevUserInList || String(opts.userText || ''));
    const latestAi = aiTexts[aiTexts.length - 1] || '';
    if (!inCooldown('user_echo') && detectUserEchoQuirk(lastUser, latestAi)) {
      candidates.push({ id: 'user_echo', name: '입력 메아리', hint: '사용자가 방금 쓴 지문·대사 문구를 그대로 되풀이하지 말고 인물의 반응으로만 이어가세요.', score: 5 });
    }
    if (!inCooldown('order_lock') && detectOrderLockQuirk(aiTexts)) {
      candidates.push({ id: 'order_lock', name: '문단 순서 고정', hint: '최근 응답마다 문단·발화 순서가 똑같이 고정되었습니다. 장면 시작 방식이나 화자 순서를 바꾸세요.', score: 4 });
    }
    const picked = candidates.sort((a, b) => b.score - a.score).slice(0, QUIRK_MAX_LINES);
    const nextCooldowns = { ...cooldowns };
    for (const p of picked) nextCooldowns[p.id] = turnIdx;
    const lines = picked.map(p => `- ${p.hint}`);
    const prompt = lines.length ? `[Style Quirk Check]\n${lines.join('\n')}` : '';
    return { triggered: picked, lines, prompt, nextCooldowns };
  };

  // ── Zero-LLM Continuity Contradiction Detector (gone-character reappearance + speech register flip) ──
  const CONTR_GONE_RE = /(?:사망|죽었|죽음|숨졌|전사했|전사함|전사한|전사자|처형|살해|소멸|실종|행방불명|떠났|추방|\b(?:dead|died|killed|deceased|missing|gone)\b)/i;
  const CONTR_GONE_CANCEL_RE = /(?:회복|살아|생존|귀환|돌아|부활|되살|\b(?:alive|returned|revived|recovered)\b)/i;
  const CONTR_FLASHBACK_RE = /(?:회상|기억\s*속|꿈\s*속|사진|초상화|과거|예전|생전|유품|유언|flashback|memory|remembered)/i;
  const CONTR_REVIVE_CUE_RE = /(?:되살아|부활|살아\s*돌아|생존해|재등장|revived|returned\s+alive)/i;
  const CONTR_REGISTER_CUE_RE = /(?:말을\s*놓|반말[로을]|존댓말[로을]|말투를?\s*바꾸|말투가\s*바뀌)/i;
  const classifyDialogueRegister = (line = '') => {
    const t = String(line || '').replace(/["“”「」『』.!?…~\s]+$/g, '').trim();
    if (!t || t.length < 3) return '';
    const nidaMatch = /([가-힣])니다$/.exec(t);
    if (nidaMatch && ((nidaMatch[1].charCodeAt(0) - 0xAC00) % 28 === 17)) return 'polite';
    if (/(?:요|습니다|세요|시오|드릴게요|군요|네요|까요|나요|인가요)$/.test(t)) return 'polite';
    if (/(?:야|어|아|지|냐|니|잖아|거든|란다|한다|했다|이다|군|네|라구|라고|춰|줘|봐|와|해|가|서|돼|마|라|자|다)$/.test(t)) return 'casual';
    return '';
  };
  const extractAttributedDialogues = (text = '', names = []) => {
    const out = new Map();
    const clean = stripAuxBlocks(text);
    const list = (Array.isArray(names) ? names : []).filter(n => n && n.length >= 2);
    if (!clean || !list.length) return out;
    for (const para of clean.split(/\r?\n+/)) {
      const quotes = [...para.matchAll(/["“「]([^"”」\n]{3,160})["”」]/g)].map(m => m[1]);
      if (!quotes.length) continue;
      const hits = list.filter(n => para.includes(n));
      if (hits.length !== 1) continue;
      const who = hits[0];
      for (const q of quotes) {
        for (const sub of q.split(/[.!?。\n]+/)) {
          const reg = classifyDialogueRegister(sub);
          if (!reg) continue;
          if (!out.has(who)) out.set(who, []);
          out.get(who).push(reg);
        }
      }
    }
    return out;
  };
  const detectContinuityContradictions = (text = '', opts = {}) => {
    const clean = stripAuxBlocks(text);
    if (!clean.trim()) return { ok: true, issues: [] };
    const issues = [];
    const chars = Array.isArray(opts?.continuityState?.characters) ? opts.continuityState.characters : [];
    const sents = clean.split(/(?<=[.!?。\n])\s+/).map(s => s.trim()).filter(Boolean);
    const activeNames = [];
    for (const c of chars) {
      const name = cleanEntityName(c?.name || '');
      if (!name || name.length < 2) continue;
      activeNames.push(name);
      const vals = Object.values(c?.state || {}).map(v => String(v || '')).join(' ');
      if (!vals || !CONTR_GONE_RE.test(vals) || CONTR_GONE_CANCEL_RE.test(vals)) continue;
      if (CONTR_REVIVE_CUE_RE.test(clean)) continue;
      const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const actorRe = new RegExp(`(?:^|[^가-힣A-Za-z0-9_])${esc}(?:이|가|은|는|의\\s*(?:목소리|손|눈)|[,:\\s]+["“「])`);
      const liveHit = sents.some(s => !CONTR_FLASHBACK_RE.test(s) && actorRe.test(s));
      if (liveHit) {
        issues.push({
          kind: 'gone_character',
          name,
          detail: `${name}: 사망·이탈 상태로 기록된 인물이 현재 장면에 직접 등장함`,
        });
      }
    }
    const prevTexts = Array.isArray(opts?.previousAssistantTexts) ? opts.previousAssistantTexts.slice(-2) : [];
    if (prevTexts.length >= 1 && !CONTR_REGISTER_CUE_RE.test(clean)) {
      const checkNames = [...new Set([...activeNames, ...(Array.isArray(opts?.entityNames) ? opts.entityNames : [])])].filter(n => n && n.length >= 2);
      const curMap = extractAttributedDialogues(clean, checkNames);
      if (curMap.size) {
        const prevMap = new Map();
        for (const pt of prevTexts) {
          for (const [k, regs] of extractAttributedDialogues(pt, checkNames).entries()) {
            if (!prevMap.has(k)) prevMap.set(k, []);
            prevMap.get(k).push(...regs);
          }
        }
        for (const [who, curRegs] of curMap.entries()) {
          const prevRegs = prevMap.get(who) || [];
          if (prevRegs.length < 2 || curRegs.length < 1) continue;
          const prevAllPolite = prevRegs.every(r => r === 'polite');
          const prevAllCasual = prevRegs.every(r => r === 'casual');
          if (!prevAllPolite && !prevAllCasual) continue;
          const prevReg = prevAllPolite ? 'polite' : 'casual';
          const curFlip = curRegs.every(r => r !== prevReg);
          if (curFlip) {
            issues.push({
              kind: 'register_flip',
              name: who,
              detail: `${who}: 직전(${prevReg === 'polite' ? '존댓말' : '반말'})과 반대 말투(${prevReg === 'polite' ? '반말' : '존댓말'})로 급변함`,
            });
          }
        }
      }
    }
    return { ok: issues.length === 0, issues };
  };

  const manifest = {
    id: PLUGIN_ID,
    name: 'Output Guard',
    version: PLUGIN_VERSION,
    description: 'AI를 부르지 않고 응답을 다듬습니다. 이름 뒤 조사, 과도한 말줄임표(.....), 새어 나온 비밀 표시, 첫머리의 대사 되풀이, 영어 괄호 병기를 고치고, 한국어 출력 중 뜬금없는 영어 섞임과 반복·번역투를 막도록 AI에게 알립니다.',
    capabilities: ['memory:read', 'prompt:read', 'prompt:live', 'storage:scoped', 'ui:slot'],
    permissions: [
      { id: 'db', label: 'DB 읽기', reason: '페르소나·최근 채팅 문체 분석 조회' },
      { id: 'replacer', label: '요청/응답 훅', reason: 'AI 응답 직후 반복·조사·어투 자동 감시' }
    ],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'Output Guard 사용', section: '일반' },
      { key: 'fixEntityParticles', type: 'boolean', defaultValue: true, label: '이름 뒤 조사 고치기 (이/가·은/는·을/를)', description: '예: "에리스이" → "에리스가". Entity Core·기억 속 이름과 아래에 적은 이름에 적용합니다.', section: '응답에서 고치는 것' },
      { key: 'extraEntityNames', type: 'text', defaultValue: '', label: '조사를 고칠 이름 추가', description: 'Entity Core·기억에 없는 인물·지명·조직 이름을 쉼표로 나눠 적습니다.', placeholder: '예: 에리스, 서윤, 카엘, 아카데미', wide: true, section: '응답에서 고치는 것' },
      { key: 'stripDialogueShadow', type: 'boolean', defaultValue: true, label: '첫머리에서 되풀이한 내 대사 지우기', description: 'AI가 방금 내가 한 대사를 그대로 따라 적으며 시작하면 그 부분을 지웁니다.', section: '응답에서 고치는 것' },
      { key: 'redactSecretMarkup', type: 'boolean', defaultValue: true, label: '[[비밀]]·[[공개]] 표시 지우기', description: '응답에 새어 나온 표시를 지웁니다. [[비밀]]로 감싼 내용은 통째로 지웁니다.', section: '응답에서 고치는 것' },
      { key: 'trimExcessiveEllipses', type: 'boolean', defaultValue: true, label: '과도한 말줄임표(.....) 줄이기', description: '4개 이상 이어진 점(.....·……)을 줄이고, 한 대사·응답에 너무 많이 반복되는 말줄임표를 자연스럽게 정리합니다. 심하면 다음 응답 때 AI에게도 줄이라고 알립니다.', section: '응답에서 고치는 것' },
      { key: 'repairNarrativeSpacing', type: 'boolean', defaultValue: true, label: '붙어 버린 한국어 띄어쓰기 보정', description: '마침표 뒤나 부정 보조용언("멈추지않았다" → "멈추지 않았다")처럼 붙은 공백을 보호 단어 손상 없이 다듬습니다.', section: '응답에서 고치는 것' },
      { key: 'preventEnglishLeak', type: 'boolean', defaultValue: true, label: '한국어 출력 중 뜬금없는 영어 섞임 방지', description: '한국어 대화에서는 영어 단어·문장이 불쑥 끼어들지 않도록 매 턴 AI에게 알리고, 응답 속 불필요한 영어 괄호 병기("침묵(silence)" → "침묵")를 정리합니다.', section: 'AI에게 알리는 것' },
      { key: 'patternGuard', type: 'boolean', defaultValue: true, label: '같은 표현이 되풀이되면 AI에게 알리기', description: '최근 응답들의 첫머리나 문장이 겹치면 다음 응답 때 피하라고 알려 줍니다. AI를 따로 부르지 않습니다.', section: 'AI에게 알리는 것' },
      { key: 'quirkGuard', type: 'boolean', defaultValue: true, label: '반복 버릇·클리셰 감지 교정 (쿨다운)', description: '최근 응답에서 실제로 반복된 클리셰·현대 밈·문단 순서 고정·입력 메아리만 감지해 다음 턴 대체 지시를 보냅니다(4턴 쿨다운).', section: 'AI에게 알리는 것' },
      { key: 'customQuirks', type: 'text', defaultValue: '', label: '사용자 버릇 사전 (이름|정규식|대체 지시)', description: '한 줄에 하나씩 추가합니다. 예: 턱 괴기|턱을\\s*괴|턱을 괴는 대신 시선이나 호흡으로 생각을 드러내세요', wide: true, section: 'AI에게 알리는 것' },
      { key: 'auditForeignLeaks', type: 'boolean', defaultValue: true, label: '한국어 문장에 섞인 한자·가나·영어 서술어 찾기', description: '한국어 응답에 섞인 영어 단어·문장·한자·가나를 찾아 기록하고, 다음 응답 때 피하도록 알립니다.', section: '기록만 하는 것' },
      { key: 'auditDiagnosticFormula', type: 'boolean', defaultValue: true, label: '심리 진단처럼 쓴 번역투 찾기', description: '예: "그건 두려움을 감추는 방어기제였다". 고치지 않고 기록에만 남깁니다.', section: '기록만 하는 것' },
      { key: 'contradictionGuard', type: 'boolean', defaultValue: true, label: '무호출 모순 감지 (사망·이탈 재등장 / 말투 급변)', description: 'AI 호출 없이 응답이 기억의 사망/이탈 상태나 직전 말투(존댓말/반말)와 어긋나는지 검사해 기록하고 경고합니다.', section: '기록만 하는 것' },
      { key: 'stripReasoningHeader', type: 'boolean', defaultValue: false, label: '응답 앞 추론 머리말 지우기', description: '"Thinking Process:" 같은 머리말 한 줄을 지웁니다. 사용 중인 RP 프리셋에서 이미 같은 후처리를 한다면 꺼 두세요.', section: '프리셋 자체 후처리가 없을 때만' },
      { key: 'fixCounterSpacing', type: 'boolean', defaultValue: false, label: '숫자와 단위 띄어쓰기 고치기', description: '예: "3 명" → "3명". 사용 중인 RP 프리셋에서 이미 같은 후처리를 한다면 꺼 두세요.', section: '프리셋 자체 후처리가 없을 때만' },
    ],
  };

  const factory = (sdk) => {
    let stopped = false;
    let cachedEntityNames = [];
    let lastEntitySource = 'manual';
    let lastEntityMeta = { source: 'manual', count: 0, names: [] };
    const lastAuditByScope = new Map();
    const quirkCooldownsByScope = new Map();
    let lastSandboxInput = '';
    let lastSandboxOutput = null;

    const settings = () => sdk.settings.getAll();
    const resolveScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      try {
        const s = await sdk.memory.getScope();
        if (s?.scopeId) return String(s.scopeId);
      } catch (_) {}
      return 'global';
    };

    const readEntityCoreNames = async (scopeId) => {
      const names = [];
      const seen = new Set();
      const push = (v) => {
        const c = cleanEntityName(v);
        if (!c || seen.has(c)) return;
        seen.add(c);
        names.push(c);
      };
      let st = null;
      let edits = null;
      try {
        const ecSvc = sdk.services?.get?.('entityCore') || (typeof globalThis !== 'undefined' ? globalThis.LIBRA_EntityCoreAPI : null);
        if (typeof ecSvc?.getState === 'function') st = await ecSvc.getState(scopeId).catch(() => null);
      } catch (_) {}
      try {
        const api = getHostApi();
        const ps = api?.pluginStorage;
        if (ps && typeof ps.getItem === 'function') {
          if (!st) {
            const rawSt = await ps.getItem(`libra:ext:v2:libra.entity.core:${scopeId}:state`).catch(() => null);
            st = typeof rawSt === 'string' ? JSON.parse(rawSt) : rawSt;
          }
          const rawEdits = await ps.getItem(`libra:ext:v2:libra.entity.core:${scopeId}:edits`).catch(() => null);
          edits = typeof rawEdits === 'string' ? JSON.parse(rawEdits) : rawEdits;
        }
      } catch (_) {}
      const entList = st?.entities && typeof st.entities === 'object' ? Object.values(st.entities) : [];
      for (const ent of entList) {
        if (!ent || typeof ent !== 'object' || String(ent.key || '').toLowerCase() === '@persona') continue;
        push(ent.name);
        if (Array.isArray(ent.aliases)) {
          for (const a of ent.aliases) {
            const cleaned = cleanEntityName(a);
            if (cleaned && /[가-힣]/.test(cleaned) && cleaned.length >= 2) push(cleaned);
          }
        }
      }
      const personaName = cleanEntityName(edits?.personaName || st?.meta?.personaName || '');
      if (names.length && personaName) push(personaName);
      return { names, personaName, linked: names.length > 0 };
    };

    const hostPersonaCache = { at: 0, name: '' };
    const entityNameCache = { at: 0, scopeId: '', names: [], source: 'manual' };

    const readHostPersonaName = async () => {
      const nowMs = Date.now();
      if (hostPersonaCache.at && (nowMs - hostPersonaCache.at) < 30000) return hostPersonaCache.name;
      try {
        const api = getHostApi();
        const db = typeof api?.getDatabase === 'function' ? await api.getDatabase(['username', 'personas', 'selectedPersona']) : null;
        if (!db || typeof db !== 'object') return '';
        const personas = Array.isArray(db.personas) ? db.personas : [];
        const selIdx = Number(db.selectedPersona);
        const raw = (Number.isInteger(selIdx) && selIdx >= 0 && personas[selIdx]?.name) || db.username || '';
        const clean = cleanEntityName(raw);
        hostPersonaCache.at = nowMs;
        hostPersonaCache.name = clean;
        return clean;
      } catch (_) {
        return '';
      }
    };

    const gatherEntityNames = async (scopeId, extra = [], turnContext = null) => {
      const out = new Set();
      const cfg = settings();
      const addClean = (raw) => {
        const c = cleanEntityName(raw);
        if (c) out.add(c);
      };
      const hasTurnCtx = Boolean(turnContext && typeof turnContext === 'object');
      const nowMs = Date.now();
      if (!hasTurnCtx && !extra.length && entityNameCache.scopeId === scopeId && entityNameCache.at && (nowMs - entityNameCache.at) < 15000) {
        entityNameCache.names.forEach(addClean);
        String(cfg.extraEntityNames || '').split(/[\n,]+/).forEach(addClean);
        cachedEntityNames = [...out];
        lastEntitySource = entityNameCache.source;
        lastEntityMeta = { source: entityNameCache.source, count: cachedEntityNames.length, names: cachedEntityNames.slice() };
        return cachedEntityNames;
      }
      let source = 'manual';
      let primaryCount = 0;
      if (hasTurnCtx) {
        for (const c of (turnContext.continuityState?.characters || [])) addClean(c?.name);
        if (out.size) {
          source = 'memory';
          primaryCount = out.size;
        }
        if (turnContext.scope?.personaName) addClean(turnContext.scope.personaName);
        if (primaryCount === 0 && turnContext.scope?.characterName) {
          addClean(turnContext.scope.characterName);
          if (out.size && source === 'manual') source = 'fallback';
        }
        if (entityNameCache.scopeId === scopeId) {
          entityNameCache.names.forEach(addClean);
          if (entityNameCache.source === 'entityCore') source = 'entityCore';
        }
      } else {
        const ec = await readEntityCoreNames(scopeId);
        if (ec.linked) {
          source = 'entityCore';
          ec.names.forEach(addClean);
          primaryCount = out.size;
        } else {
          try {
            const snap = await sdk.memory.getSnapshot({ scopeId });
            for (const c of (snap?.continuityState?.characters || [])) addClean(c?.name);
            for (const n of (snap?.lastSceneHead?.cast || [])) addClean(n);
            if (out.size) {
              source = 'memory';
              primaryCount = out.size;
            }
          } catch (_) {}
        }
        const hostPersona = await readHostPersonaName();
        if (hostPersona) addClean(hostPersona);
        if (primaryCount === 0) {
          try {
            const api = getHostApi();
            const ch = typeof api?.getCharacter === 'function' ? await api.getCharacter() : null;
            if (ch?.name) {
              addClean(ch.name);
              if (out.size && source === 'manual') source = 'fallback';
            }
          } catch (_) {}
        }
        entityNameCache.at = nowMs;
        entityNameCache.scopeId = scopeId;
        entityNameCache.names = [...out];
        entityNameCache.source = source;
      }
      String(cfg.extraEntityNames || '').split(/[\n,]+/).forEach(addClean);
      extra.forEach(addClean);
      cachedEntityNames = [...out];
      lastEntitySource = source;
      lastEntityMeta = { source, count: cachedEntityNames.length, names: cachedEntityNames.slice() };
      return cachedEntityNames;
    };

    const readLiveChatMessages = async () => {
      const api = getHostApi();
      try {
        const ci = typeof api?.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex() : 0;
        const chi = typeof api?.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex() : 0;
        const chatObj = typeof api?.getChatFromIndex === 'function'
          ? await api.getChatFromIndex(ci, chi)
          : (await api?.getCharacter?.())?.chats?.[0];
        return Array.isArray(chatObj?.message) ? chatObj.message : [];
      } catch (_) {
        return [];
      }
    };

    const wordChanges = (before, after, max = 6) => {
      const a = String(before).split(/\s+/);
      const b = String(after).split(/\s+/);
      if (a.length !== b.length) return [];
      const out = [];
      for (let i = 0; i < a.length && out.length < max; i++) {
        if (a[i] !== b[i]) out.push({ before: a[i].slice(0, 40), after: b[i].slice(0, 40) });
      }
      return out;
    };
    const removedHead = (before, after) => (String(before).endsWith(String(after))
      ? [{ before: String(before).slice(0, String(before).length - String(after).length).trim().slice(0, 60), after: '' }]
      : []);
    const ellipsisChanges = (before, after) => {
      const b = detectExcessiveEllipses(before);
      const a = detectExcessiveEllipses(after);
      if (b.total > a.total) return [{ before: `말줄임표 ${b.total}회`, after: `${a.total}회로 정리` }];
      if (b.longRuns > a.longRuns) return [{ before: `긴 말줄임표 ${b.longRuns}곳`, after: '... 정리' }];
      return [];
    };

    const sanitizeDetailed = (text, options = {}) => {
      const cfg = settings();
      let cur = String(text ?? '');
      const fixes = [];
      if (!cur || cfg.enabled === false || isOocText(cur)) return { text: cur, fixes };
      const baseEntities = Array.isArray(options.entityNames) ? options.entityNames : cachedEntityNames;
      const extraList = String(cfg.extraEntityNames || '').split(/[\n,]+/).map(cleanEntityName).filter(Boolean);
      const entities = [...new Set([...baseEntities, ...extraList].map(cleanEntityName).filter(Boolean))];
      const step = (kind, label, fn, detail) => {
        const prev = cur;
        const next = fn(prev);
        if (typeof next !== 'string' || next === prev) return;
        cur = next;
        fixes.push({ kind, label, changes: detail ? detail(prev, next) : [] });
      };
      if (cfg.stripReasoningHeader) step('reasoning', '응답 앞 추론 머리말을 지움', stripVisibleReasoningHeader, removedHead);
      if (cfg.stripDialogueShadow !== false && options.userText) {
        step('shadow', '첫머리에서 되풀이한 내 대사를 지움', t => stripLeadingDialogueShadow(t, options.userText).text, removedHead);
      }
      // What a [[비밀]] block held is not copied into the log.
      if (cfg.redactSecretMarkup !== false) step('secret', '[[비밀]]·[[공개]] 표시를 지움', redactVisibleSecretMarkup);
      if (cfg.preventEnglishLeak !== false) {
        step('en_gloss', '불필요한 영어 괄호 병기를 지움', t => stripEnglishParentheticalGlosses(t, { userText: options.userText || '', allowedTerms: entities }), wordChanges);
      }
      if (cfg.trimExcessiveEllipses !== false) {
        step('ellipsis', '과도한 말줄임표를 정리함', trimExcessiveEllipses, ellipsisChanges);
      }
      if (cfg.repairNarrativeSpacing !== false) {
        step('spacing', '붙어 버린 띄어쓰기를 보정함', t => repairKoreanNarrativeSpacing(t, entities), wordChanges);
      }
      if (cfg.fixEntityParticles !== false && entities.length) {
        step('particle', '이름 뒤 조사를 고침', t => normalizeKoreanEntityParticles(t, entities), wordChanges);
      }
      if (cfg.fixCounterSpacing) step('counter', '숫자와 단위 사이를 붙임', fixKoreanCounterSpacing);
      return { text: cur, fixes };
    };
    const sanitize = (text, options = {}) => sanitizeDetailed(text, options).text;

    const audit = (text, opts = {}) => {
      const cfg = settings();
      const foreignLeaks = cfg.auditForeignLeaks !== false
        ? detectForeignLanguageLeaks(text, { userText: opts.userText || '', allowedTerms: [...cachedEntityNames, ...(Array.isArray(opts.allowedTerms) ? opts.allowedTerms : [])] })
        : [];
      const diagnosticFormulas = cfg.auditDiagnosticFormula !== false ? detectNarratorDiagnosticFormula(text) : [];
      return {
        at: Date.now(),
        foreignLeaks,
        diagnosticFormulas,
        ok: !foreignLeaks.length && !diagnosticFormulas.length,
      };
    };

    const loadAuditLog = async (scopeId) => {
      const raw = await sdk.storage.getItem('audit-log', scopeId).catch(() => null);
      return Array.isArray(raw) ? raw : [];
    };

    const loadQuirkCooldowns = async (scopeId) => {
      if (quirkCooldownsByScope.has(scopeId)) return quirkCooldownsByScope.get(scopeId);
      const raw = await sdk.storage.getItem('quirk-cooldowns', scopeId).catch(() => null);
      const map = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
      quirkCooldownsByScope.set(scopeId, map);
      return map;
    };
    const saveQuirkCooldowns = async (scopeId, map) => {
      quirkCooldownsByScope.set(scopeId, { ...(map || {}) });
      await sdk.storage.setItem('quirk-cooldowns', quirkCooldownsByScope.get(scopeId), scopeId).catch(() => false);
    };

    const onAfterRequest = async (content, type) => {
      if (stopped || settings().enabled === false) return content;
      const t = String(type || '').toLowerCase();
      if (t && !['model', 'normal', 'continue', 'reroll', 'chat'].includes(t)) return content;
      try {
        const cfg = settings();
        const scopeId = await resolveScope({});
        const msgs = await readLiveChatMessages();
        const lastUser = [...msgs].reverse().find(m => String(m?.role || '').toLowerCase() === 'user');
        const userText = String(lastUser?.data ?? lastUser?.content ?? '');
        const entities = await gatherEntityNames(scopeId);
        const rawEllipsis = detectExcessiveEllipses(content);
        const res = sanitizeDetailed(content, { userText, entityNames: entities });
        const auditRes = audit(res.text, { userText, allowedTerms: entities });
        let contradictions = [];
        if (cfg.contradictionGuard !== false) {
          const snap = await sdk.memory.getSnapshot({ scopeId }).catch(() => null);
          const allAi = msgs
            .filter(m => ['assistant', 'ai', 'model', 'bot', 'char', 'character'].includes(String(m?.role || '').toLowerCase()))
            .map(m => String(m.data ?? m.content ?? ''))
            .filter(Boolean);
          const rawTrim = String(content || '').trim();
          const prevAi = (allAi.length && allAi[allAi.length - 1].trim() === rawTrim)
            ? allAi.slice(0, -1).slice(-2)
            : allAi.slice(-2);
          const contr = detectContinuityContradictions(res.text, {
            continuityState: snap?.continuityState || null,
            previousAssistantTexts: prevAi,
            entityNames: entities,
          });
          contradictions = contr.issues;
        }
        const fullAudit = {
          ...auditRes,
          contradictions,
          ok: auditRes.ok && !contradictions.length,
        };
        lastAuditByScope.set(scopeId, { ...fullAudit, ellipsisOveruse: Boolean(rawEllipsis.excessive) });
        if (lastAuditByScope.size > 24) {
          const oldest = lastAuditByScope.keys().next().value;
          if (oldest !== undefined) lastAuditByScope.delete(oldest);
        }
        if (res.fixes.length || !fullAudit.ok) {
          const log = await loadAuditLog(scopeId);
          log.push({ ...fullAudit, fixes: res.fixes });
          await sdk.storage.setItem('audit-log', log.slice(-30), scopeId);
        }
        return res.text;
      } catch (_) {
        return content;
      }
    };

    const hostApi = getHostApi();
    if (typeof hostApi?.addRisuReplacer === 'function') {
      try { hostApi.addRisuReplacer('afterRequest', onAfterRequest); } catch (_) {}
    }

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Output Guard',
      subtitle: '응답의 이름 조사·과도한 말줄임표·비밀 표시를 고치고 영어 섞임·반복·번역투를 막습니다',
      settingsPage: true,
      icon: '🛡️',
      accent: '#49d29b',
      order: 50,
      getBadge: async (ctx = {}) => {
        const log = await loadAuditLog(await resolveScope(ctx));
        const warns = log.filter(x => (x.foreignLeaks || []).length || (x.diagnosticFormulas || []).length || (x.contradictions || []).length).length;
        const fixes = log.filter(x => (x.fixes || []).length).length;
        return warns ? `경고 ${warns}` : (fixes ? `교정 ${fixes}` : '정상');
      },
      render: async (ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        const cfg = settings();
        const log = await loadAuditLog(scopeId);
        const entities = await gatherEntityNames(scopeId);
        const livePg = buildPatternGuard(await readLiveChatMessages());
        const fixCount = log.filter(x => (x.fixes || []).length).length;
        const warnCount = log.filter(x => (x.foreignLeaks || []).length || (x.diagnosticFormulas || []).length || (x.contradictions || []).length).length;
        const pgOn = cfg.patternGuard !== false && cfg.enabled !== false;
        const pgTone = livePg.score >= 7 ? 'is-bad' : (livePg.score >= 4 ? 'is-warn' : 'is-ok');
        const fixLine = f => `<div class="og-fix">✏️ ${escHtml(f.label)}${(f.changes || []).length
          ? ': ' + f.changes.map(c => (c.after ? `${escHtml(c.before)} → <b>${escHtml(c.after)}</b>` : `"${escHtml(c.before)}"`)).join(', ')
          : ''}</div>`;
        const warnLines = x => [
          (x.foreignLeaks || []).length ? `<div class="og-warn">⚠️ 외국어 섞임: ${escHtml(x.foreignLeaks.join(', '))}</div>` : '',
          (x.diagnosticFormulas || []).length ? `<div class="og-warn">⚠️ 진단형 번역투: ${escHtml(x.diagnosticFormulas.join(' / '))}</div>` : '',
          (x.contradictions || []).length ? `<div class="og-warn">⚠️ 모순 의심: ${escHtml(x.contradictions.map(c => c.detail || c.name).join(' / '))}</div>` : '',
        ].join('');
        const logItem = x => {
          const fixes = Array.isArray(x.fixes) ? x.fixes : [];
          const w = ((x.foreignLeaks || []).length ? 1 : 0) + ((x.diagnosticFormulas || []).length ? 1 : 0) + ((x.contradictions || []).length ? 1 : 0);
          return `<div class="og-item${w ? ' has-warn' : (fixes.length ? ' has-fix' : '')}"><div class="og-when">${escHtml(fmtTime(x.at) || '시간 기록 없음')}${fixes.length ? ` · 교정 ${fixes.length}` : ''}${w ? ` · 경고 ${w}` : ''}</div>${fixes.map(fixLine).join('')}${warnLines(x)}</div>`;
        };

        const quickGuards = [
          ['fixEntityParticles', '조사 교정', cfg.fixEntityParticles !== false],
          ['trimExcessiveEllipses', '말줄임표 정리', cfg.trimExcessiveEllipses !== false],
          ['preventEnglishLeak', '영어 섞임 방지', cfg.preventEnglishLeak !== false],
          ['stripDialogueShadow', '대사 되풀이 제거', cfg.stripDialogueShadow !== false],
          ['redactSecretMarkup', '비밀 표시 정리', cfg.redactSecretMarkup !== false],
          ['repairNarrativeSpacing', '띄어쓰기 보정', cfg.repairNarrativeSpacing !== false],
          ['patternGuard', '반복 줄이기', cfg.patternGuard !== false],
          ['quirkGuard', '버릇 교정', cfg.quirkGuard !== false],
          ['contradictionGuard', '모순 감지', cfg.contradictionGuard !== false],
          ['auditForeignLeaks', '외국어 감시', cfg.auditForeignLeaks !== false],
        ];
        const sourceChip = lastEntitySource === 'entityCore'
          ? '<span class="og-src is-ec">🔗 Entity Core 연동</span>'
          : (lastEntitySource === 'memory'
            ? '<span class="og-src is-mem">🧠 장기기억 폴백</span>'
            : '<span class="og-src">✏️ 기본 · 직접 추가</span>');
        const batchimBadge = (name) => {
          const c = name.charCodeAt(name.length - 1);
          if (c < 0xAC00 || c > 0xD7A3) return '';
          return (c - 0xAC00) % 28 !== 0 ? '<small title="받침 있음 (이/은/을)">받침</small>' : '<small title="받침 없음 (가/는/를)">모음</small>';
        };
        const meterHtml = `<div class="og-meter${pgTone === 'is-bad' ? ' is-bad' : (pgTone === 'is-warn' ? ' is-warn' : '')}">${Array.from({ length: 10 }, (_, i) => `<i${i < livePg.score ? ' class="is-on"' : ''}></i>`).join('')}</div>`;

        const statusHtml = `<div class="og-wrap">
          <div class="og-kpis">
            <div class="og-kpi ${pgTone}"><span>반복도</span><b>${livePg.score}<small>/10</small></b><em>${!pgOn ? '알리기 꺼 둠' : (livePg.prompt ? '다음 응답 때 AI에게 알림' : '4 이상이면 AI에게 알림')}</em></div>
            <div class="og-kpi"><span>고친 응답</span><b>${fixCount}<small>건</small></b><em>최근 기록 ${log.length}건 중</em></div>
            <div class="og-kpi${warnCount ? ' is-warn' : ''}"><span>경고가 나온 응답</span><b>${warnCount}<small>건</small></b><em>외국어 섞임·번역투</em></div>
            <div class="og-kpi"><span>조사 고칠 이름</span><b>${entities.length}<small>개</small></b><em>${lastEntitySource === 'entityCore' ? 'Entity Core 연동' : '기억·직접 추가'}</em></div>
          </div>
          <div class="og-guards">${quickGuards.map(([k, lbl, on]) => `<button type="button" class="og-gbtn${on ? ' is-on' : ''}" data-ext-action="og-setting" data-key="${k}" data-value="${!on}"><i></i>${lbl}</button>`).join('')}</div>
          <div class="ext-app-card">
            <div class="og-card-hd"><h4>📋 최근 고친 것과 경고</h4><span class="ext-app-sub">AI 응답이 올 때마다 남습니다</span></div>
            ${log.length ? `<div class="og-log">${log.slice().reverse().slice(0, 10).map(logItem).join('')}</div>` : '<div class="ext-app-sub">아직 고친 것도 경고도 없습니다.</div>'}
          </div>
          <div class="ext-app-card">
            <div class="og-card-hd"><h4>🔁 반복 줄이기</h4><span class="ext-app-sub">다음 응답 때 AI에게 함께 보내는 안내</span></div>
            ${meterHtml}
            ${livePg.prompt && pgOn ? `<div class="og-chips">${livePg.flaggedCliches.map(c => `<span class="ext-app-badge">${escHtml(CLICHE_LABEL[c] || c)}</span>`).join('')}</div>
              ${livePg.bannedPhrases.length ? `<div class="og-label">피하라고 알릴 표현</div><div class="og-pre">${livePg.bannedPhrases.map(escHtml).join('\n')}</div>` : ''}
              <details class="og-raw"><summary>AI에게 보내는 원문 보기</summary><div class="og-pre">${escHtml(livePg.prompt)}</div></details>`
              : `<div class="ext-app-sub">${!pgOn ? '꺼 두었습니다. 위 가드 칩이나 ⚙ 설정에서 켤 수 있습니다.' : `반복도가 4 이상일 때만 보냅니다. 지금은 ${livePg.score}입니다.`}</div>`}
          </div>
          <div class="ext-app-card" data-ext-form="og-entity-add">
            <div class="og-card-hd"><h4>🏷️ 조사를 고칠 이름 (${entities.length}개)</h4>${sourceChip}</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">${entities.length ? entities.map(n => `<span class="og-name-chip">${escHtml(n)}${batchimBadge(n)}</span>`).join('') : '<span class="ext-app-sub">찾은 이름이 없습니다.</span>'}</div>
            <div class="og-add-row">
              <input class="og-inp" name="newName" placeholder="여기에 직접 추가 (쉼표로 여러 개 가능, 예: 유혜연, 지훈)">
              <button type="button" class="ext-app-btn" data-ext-action="og-add-entity">+ 이름 추가</button>
            </div>
            <div class="ext-app-sub" style="margin-top:6px">Entity Core에서 인물 이름을 우선 가져오고, 없는 이름은 위 입력칸이나 ⚙ 설정에서 더할 수 있습니다.</div>
          </div>
        </div>`;

        const sb = lastSandboxOutput;
        const testHtml = `<div class="og-wrap">
          <div class="ext-app-card" data-ext-form="og-test">
            <h4>🧪 직접 시험해 보기</h4>
            <p class="ext-app-sub" style="margin:0 0 8px">AI 응답을 붙여 넣으면 실제 응답에 하는 것과 똑같이 고치고 검사합니다. 채팅은 바뀌지 않습니다.</p>
            <textarea class="og-area" name="sample" placeholder="시험할 AI 응답을 붙여 넣으세요">${escHtml(lastSandboxInput)}</textarea>
            <div style="margin-top:8px"><button type="button" class="ext-app-btn primary" data-ext-action="og-test">고치고 검사하기</button></div>
          </div>
          ${sb ? `<div class="ext-app-card">
            <h4>결과</h4>
            <div class="og-pre">${escHtml(sb.sanitized)}</div>
            <div style="margin-top:8px">${(sb.fixes || []).map(fixLine).join('')}${warnLines(sb.audit)}${!(sb.fixes || []).length && sb.audit.ok ? '<div class="ext-app-sub">고칠 것도 경고할 것도 없습니다.</div>' : ''}</div>
          </div>` : ''}
        </div>`;

        return {
          headerBadges: [cfg.enabled !== false ? '켜짐' : '꺼짐', `반복도 ${livePg.score}/10`],
          headerActions: [{ action: 'og-clear-log', label: '기록 비우기', danger: true, confirm: `최근 기록 ${log.length}건을 지웁니다. 설정과 이름 목록은 그대로 남습니다.`, confirmLabel: '비우기' }],
          tabs: [
            { id: 'audit', label: '🛡️ 현황 · 기록', html: `<style>${OG_CSS}</style>${statusHtml}` },
            { id: 'test', label: '🧪 직접 시험', html: `<style>${OG_CSS}</style>${testHtml}` },
          ],
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        if (action === 'og-test') {
          lastSandboxInput = String(payload.sample || '');
          const entities = await gatherEntityNames(scopeId);
          const r = sanitizeDetailed(lastSandboxInput, { entityNames: entities });
          lastSandboxOutput = { sanitized: r.text, fixes: r.fixes, audit: audit(r.text, { allowedTerms: entities }) };
          return { ok: true, toast: r.fixes.length ? `✏️ ${r.fixes.length}가지를 고쳤습니다.` : '🛡 고칠 것이 없습니다.' };
        }
        if (action === 'og-add-entity') {
          const added = String(payload.newName || '').split(/[\n,]+/).map(cleanEntityName).filter(Boolean);
          if (!added.length) return { ok: false, refresh: false, toast: '추가할 이름을 입력하세요.' };
          const cur = String(settings().extraEntityNames || '').split(/[\n,]+/).map(cleanEntityName).filter(Boolean);
          const next = [...new Set([...cur, ...added])].join(', ');
          await sdk.settings.set('extraEntityNames', next);
          await gatherEntityNames(scopeId);
          return { ok: true, toast: `🏷️ ${added.join(', ')} 이름을 추가했습니다.` };
        }
        if (action === 'og-setting') {
          await sdk.settings.set(String(payload.key || ''), payload.value === true || payload.value === 'true');
          return { ok: true, toast: '⚙ 저장했습니다.' };
        }
        if (action === 'og-clear-log') {
          await sdk.storage.setItem('audit-log', [], scopeId);
          return { ok: true, toast: '🗑 기록을 비웠습니다.' };
        }
        return { ok: false, refresh: false };
      },
    });

    const selfCheck = () => ({ ok: !stopped, pluginId: PLUGIN_ID, version: PLUGIN_VERSION, checks: { ready: true } });

    const apiPublic = Object.freeze({
      sanitize,
      sanitizeDetailed,
      audit,
      buildPatternGuard,
      detectQuirks,
      parseCustomQuirks,
      detectContinuityContradictions,
      DEFAULT_QUIRK_RULES,
      normalizeKoreanEntityParticles,
      repairKoreanNarrativeSpacing,
      trimExcessiveEllipses,
      detectExcessiveEllipses,
      stripEnglishParentheticalGlosses,
      isKoreanContext,
      detectForeignLanguageLeaks,
      detectNarratorDiagnosticFormula,
      stripLeadingDialogueShadow,
      cleanEntityName,
      gatherEntityNames,
      getEntityMeta: () => ({ ...lastEntityMeta }),
      getAuditLog: (opts = {}) => resolveScope(opts).then(loadAuditLog),
      selfCheck,
    });
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_OutputGuardAPI = apiPublic;

    const cleanup = () => {
      stopped = true;
      hostPersonaCache.at = 0;
      hostPersonaCache.name = '';
      entityNameCache.at = 0;
      entityNameCache.scopeId = '';
      entityNameCache.names = [];
      lastAuditByScope.clear();
      quirkCooldownsByScope.clear();
      const api = getHostApi();
      if (typeof api?.removeRisuReplacer === 'function') {
        try { api.removeRisuReplacer('afterRequest', onAfterRequest); } catch (_) {}
      }
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_OutputGuardAPI === apiPublic) {
        try { delete globalThis.LIBRA_OutputGuardAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async contributePrompt(turnContext = {}) {
        const cfg = settings();
        if (cfg.enabled === false) return [];
        const scopeId = turnContext.scopeId || turnContext.scope?.scopeId || (await resolveScope({}));
        const entities = await gatherEntityNames(scopeId, [], turnContext);
        const recentTexts = Array.isArray(turnContext?.recentAssistantTexts) ? turnContext.recentAssistantTexts : null;
        const tbCfg = (typeof globalThis !== 'undefined' && globalThis.LIBRA_TranslationBridgeAPI?.getLanguageConfig?.()) || null;
        const bridgeForeignOutput = Boolean(
          (turnContext?.translationBridgeActive && turnContext?.bridgeModelLang && turnContext.bridgeModelLang !== 'ko')
          || (tbCfg && tbCfg.autoTranslate && tbCfg.modelLang !== 'ko')
        );
        const koreanCtx = !bridgeForeignOutput && isKoreanContext(turnContext.userText || '', recentTexts || []);
        const useCompiler = turnContext?.directiveCompiler === true;
        const storyLang = ['ko', 'ja', 'en'].includes(turnContext?.storyLang) ? turnContext.storyLang : (koreanCtx ? 'ko' : 'en');

        const needQuirk = cfg.quirkGuard !== false;
        const needPattern = cfg.patternGuard !== false;
        const liveMsgs = ((needQuirk || needPattern) && !recentTexts) ? await readLiveChatMessages() : [];
        const msgsForGuards = (needPattern || needQuirk)
          ? (recentTexts
            ? recentTexts.map(data => ({ role: 'char', data }))
            : liveMsgs)
          : [];
        const pg = needPattern ? buildPatternGuard(msgsForGuards) : { score: 0, prompt: '', flaggedCliches: [], bannedPhrases: [] };
        let qRes = { triggered: [], lines: [], prompt: '', nextCooldowns: null };
        if (needQuirk && msgsForGuards.length) {
          const cooldowns = await loadQuirkCooldowns(scopeId);
          let prevUserForLastAi = '';
          if (liveMsgs.length) {
            let lastAiPos = -1;
            for (let i = liveMsgs.length - 1; i >= 0; i -= 1) {
              const r = String(liveMsgs[i]?.role || '').toLowerCase();
              if (r === 'char' || r === 'assistant' || r === 'ai' || r === 'model' || r === 'bot' || r === 'character') {
                const txt = stripAuxBlocks(String(liveMsgs[i]?.data ?? liveMsgs[i]?.content ?? '')).trim();
                if (txt && !isOocText(txt)) { lastAiPos = i; break; }
              }
            }
            if (lastAiPos > 0) {
              for (let i = lastAiPos - 1; i >= 0; i -= 1) {
                if (String(liveMsgs[i]?.role || '').toLowerCase() === 'user') {
                  prevUserForLastAi = String(liveMsgs[i]?.data ?? liveMsgs[i]?.content ?? '');
                  break;
                }
              }
            }
          }
          qRes = detectQuirks(msgsForGuards, {
            cooldowns,
            turnIdx: Number(turnContext.turn || 0),
            userText: turnContext.userText || '',
            prevUserText: turnContext?.prevUserText !== undefined
              ? String(turnContext.prevUserText || '')
              : (liveMsgs.length ? prevUserForLastAi : ''),
            loreText: turnContext.hostPrompt || '',
            customQuirks: cfg.customQuirks || '',
          });
          if (qRes.prompt && turnContext?.preview !== true && turnContext?.ooc?.readOnly !== true) {
            await saveQuirkCooldowns(scopeId, qRes.nextCooldowns);
          }
        }

        const lastAudit = lastAuditByScope.get(scopeId) || null;
        const latestHist = recentTexts && recentTexts.length ? String(recentTexts[recentTexts.length - 1] || '') : '';
        const historyLeaks = !lastAudit && latestHist && (cfg.auditForeignLeaks !== false || cfg.preventEnglishLeak !== false)
          ? detectForeignLanguageLeaks(latestHist, { userText: turnContext.userText || '', allowedTerms: entities })
          : [];
        const historyEllipsis = !lastAudit && latestHist && cfg.trimExcessiveEllipses !== false
          ? detectExcessiveEllipses(latestHist).excessive
          : false;
        const activeForeignLeaks = lastAudit ? (lastAudit.foreignLeaks || []) : historyLeaks;
        const activeEllipsisOveruse = lastAudit ? Boolean(lastAudit.ellipsisOveruse) : historyEllipsis;
        const activeDiagnostics = lastAudit ? (lastAudit.diagnosticFormulas || []) : [];
        const activeContradictions = lastAudit ? (lastAudit.contradictions || []) : [];

        if (useCompiler) {
          const directives = [];
          const { makeDirective } = LibraLink.utils.directives;
          const actorKeyOf = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();

          // 1) Hard continuity contradictions (language-pure)
          for (const c of activeContradictions) {
            const actor = String(c?.name || '').trim();
            const isGone = c?.kind === 'gone_character';
            let cText = String(c?.detail || '').trim();
            if (storyLang === 'en') {
              cText = isGone
                ? `${actor || 'Character'}: recorded as dead/gone — do not depict them appearing directly in the live scene (mentions or flashbacks only).`
                : (c?.kind === 'register_flip'
                  ? `${actor || 'Character'}: keep dialogue speech register consistent with prior turns unless explicitly prompted.`
                  : cText);
            } else if (storyLang === 'ja') {
              cText = isGone
                ? `${actor || '人物'}: 死亡・不在として記録されているため、現在の場面に直接登場させないでください（回想・言及のみ可）。`
                : (c?.kind === 'register_flip'
                  ? `${actor || '人物'}: 明確な理由なく会話の口調・敬語を急に変えないでください。`
                  : cText);
            }
            if (!cText) continue;
            directives.push(makeDirective({
              kind: 'hard',
              priority: 90,
              bypassCooldown: true,
              code: 'guard.contradiction',
              actor,
              actorStatus: isGone ? 'gone' : '',
              conflictGroup: (isGone && actor) ? `actor:${actorKeyOf(actor)}:gone` : `og:contr:${c?.kind || 'misc'}:${actorKeyOf(actor || cText.slice(0, 16))}`,
              directiveKey: `og:contr:${c?.kind || 'misc'}:${actorKeyOf(actor || cText.slice(0, 16))}`,
              params: { text: cText },
              text: cText,
              source: PLUGIN_ID,
            }));
          }

          // 2) Reactive style cautions (language-pure)
          const enLeaks = activeForeignLeaks.filter(t => /[A-Za-z]/.test(t));
          const cjkLeaks = activeForeignLeaks.filter(t => /[\u4E00-\u9FFF\u3040-\u309F\u30A0-\u30FF]/.test(t));
          if (enLeaks.length && storyLang !== 'en' && !bridgeForeignOutput) {
            const sample = enLeaks.slice(0, 4).join(', ');
            const msg = storyLang === 'ja'
              ? `直前の応答に不要な英語（${sample}）が混入しました。今回の描写・セリフは自然な日本語のみで書いてください。`
              : `직전 응답에 불필요한 영어(${sample})가 섞였습니다. 이번 응답에서는 감정·부사·서술·대사를 예외 없이 자연스러운 한국어로만 쓰세요.`;
            directives.push(makeDirective({ kind: 'style', priority: 74, bypassCooldown: true, directiveKey: 'og:en-leak', text: msg, source: PLUGIN_ID }));
          }
          if (cjkLeaks.length) {
            const msg = storyLang === 'ko'
              ? '뜬금없는 한자·일본어 섞임을 피하고 자연스러운 한국어로만 서술하세요.'
              : (storyLang === 'ja' ? '不自然な外来文字の混入を避けて自然な日本語で記述してください。' : 'Write cleanly in natural prose without stray foreign script leakage.');
            directives.push(makeDirective({ kind: 'style', priority: 73, bypassCooldown: true, directiveKey: 'og:cjk-leak', text: msg, source: PLUGIN_ID }));
          }
          if (activeEllipsisOveruse) {
            const msg = storyLang === 'ko'
              ? '직전 응답에 말줄임표(.....)가 과도했습니다. 대사 중간에 말줄임표를 끊어 넣지 말고 완전한 문장으로 쓰세요.'
              : (storyLang === 'ja' ? '直前の応答で三点リーダーが過多でした。完全な文で表現してください。' : 'The previous reply overused ellipses; write complete, clean sentences.');
            directives.push(makeDirective({ kind: 'style', priority: 72, bypassCooldown: true, directiveKey: 'og:ellipsis-overuse', text: msg, source: PLUGIN_ID }));
          }
          if (activeDiagnostics.length) {
            const msg = storyLang === 'ko'
              ? '감정을 심리 해설 공식으로 설명하지 말고 행동·시선·침묵으로 드러내세요.'
              : (storyLang === 'ja' ? '心理を分析的に説明せず、行動・視線・沈黙で示してください。' : 'Show subtext through action, gaze, and silence instead of diagnostic psycho-translation formulas.');
            directives.push(makeDirective({ kind: 'style', priority: 71, bypassCooldown: true, directiveKey: 'og:diagnostics', text: msg, source: PLUGIN_ID }));
          }

          // 3) Pattern guard
          if (pg.prompt) {
            const banned = (pg.bannedPhrases || []).filter(Boolean).slice(0, 3).join(' / ');
            const koCliches = (pg.flaggedCliches || []).map(c => CLICHE_LABEL[c] || c).filter(Boolean).join(', ');
            const pgText = storyLang === 'ko'
              ? `반복 패턴 회피(${koCliches || '표현 반복'}): 문장 시작과 리듬을 바꾸세요.${banned ? ` 피할 구절: ${banned}` : ''}`
              : (storyLang === 'ja'
                ? `反復パターンの回避: 文頭やリズムを変えて描写してください。${banned ? ` 回避: ${banned}` : ''}`
                : `Avoid prose repetition (${pg.flaggedCliches.join('; ') || 'loop'}): vary sentence openings and rhythm.${banned ? ` Avoid: ${banned}` : ''}`);
            directives.push(makeDirective({ kind: 'style', priority: 66, bypassCooldown: true, directiveKey: 'og:pattern-guard', text: pgText, source: PLUGIN_ID }));
          }

          // 4) Quirk guard (already cooldown-managed inside detectQuirks, language-pure)
          if (qRes.triggered?.length) {
            const pickedQ = qRes.triggered.filter((t) => {
              if (storyLang === 'ko') return true;
              return t.id === 'user_echo' || t.id === 'order_lock' || String(t.id || '').startsWith('custom_');
            });
            const qText = pickedQ.map((t) => {
              if (storyLang === 'ja') {
                if (t.id === 'user_echo') return 'ユーザーの直前の描写・セリフをそのまま繰り返さず、キャラクターの反応として描写を続けてください。';
                if (t.id === 'order_lock') return '直近の応答で段落・発話の順番が固定化しています。場面の入り方や話者の順番を変えてください。';
              } else if (storyLang === 'en') {
                if (t.id === 'user_echo') return 'Do not echo the user\'s phrasing verbatim; continue cleanly through the character\'s reaction.';
                if (t.id === 'order_lock') return 'Paragraph and speaker ordering has locked into a fixed loop; vary scene openings and beat sequence.';
              }
              return String(t.hint || '').trim();
            }).filter(Boolean).join(' ');
            if (qText) {
              directives.push(makeDirective({
                kind: 'style',
                priority: 64,
                bypassCooldown: true,
                directiveKey: `og:quirk:${pickedQ.map(t => t.id).join(',')}`,
                text: qText,
                source: PLUGIN_ID,
              }));
            }
          }

          // 5) Proactive rules (subject to compiler anti-staleness cooldown & silence budget)
          if (cfg.preventEnglishLeak !== false && storyLang === 'ko' && koreanCtx && !bridgeForeignOutput) {
            directives.push(makeDirective({
              kind: 'style',
              priority: 52,
              bypassCooldown: false,
              directiveKey: 'og:proactive-ko',
              text: '본문·대사·속마음은 자연스러운 한국어로만 작성하고 문장 중간에 뜬금없는 영어·괄호 병기를 섞지 마세요(고유명사·태그 제외).',
              source: PLUGIN_ID,
            }));
          }
          if (cfg.trimExcessiveEllipses !== false) {
            const elMsg = storyLang === 'ko'
              ? '말줄임표(... / ……)는 4개 이상 이어 쓰지 말고 응답당 1~2회 이내로 절제하세요.'
              : (storyLang === 'ja'
                ? '三点リーダー（…）を4点以上連ねず、応答全体で1〜2回以内に抑えてください。'
                : 'Avoid excessive ellipses (...); never use 4+ dots or repeat mid-dialogue ellipses.');
            directives.push(makeDirective({ kind: 'style', priority: 50, bypassCooldown: false, directiveKey: 'og:proactive-ellipsis', text: elMsg, source: PLUGIN_ID }));
          }

          if (!directives.length) return [];
          return [{
            id: `${PLUGIN_ID}:live`,
            tier: 'live',
            label: 'outputGuard',
            priority: 'conditional',
            relevance: 0.7,
            text: '',
            directives,
          }];
        }

        // Legacy standalone path
        const parts = [];
        const proactiveLines = [];
        if (cfg.preventEnglishLeak !== false && koreanCtx && !bridgeForeignOutput) {
          proactiveLines.push('- 본문·대사·속마음은 자연스러운 한국어로만 작성하세요. 문장 중간에 뜬금없는 영어 단어·구·문장(부사·형용사·감탄사·괄호 영어 병기 포함)이나 한자·일본어를 섞지 마세요(작품 고유명사·일상 약어·시스템 태그 제외).');
        }
        if (cfg.trimExcessiveEllipses !== false) {
          if (koreanCtx) {
            proactiveLines.push('- 말줄임표(... / ……)는 4개 이상 점을 이어 쓰지 말고, 한 문장·대사 안에 여러 번 반복하지 마세요. 꼭 필요한 여운에만 응답 전체 1~2회 이내로 절제하세요.');
          } else {
            proactiveLines.push('- Avoid excessive ellipses (...); never write 4+ consecutive dots or repeat mid-sentence ellipses inside dialogue.');
          }
        }
        if (proactiveLines.length) parts.push(`[Output Guard]\n${proactiveLines.join('\n')}`);
        if (pg.prompt) parts.push(pg.prompt);
        if (qRes.prompt) parts.push(qRes.prompt);

        if (activeForeignLeaks.length || activeEllipsisOveruse || activeDiagnostics.length) {
          const notes = [];
          const enLeaks = activeForeignLeaks.filter(t => /[A-Za-z]/.test(t));
          const cjkLeaks = activeForeignLeaks.filter(t => /[\u4E00-\u9FFF\u3040-\u309F\u30A0-\u30FF]/.test(t));
          if (enLeaks.length && !bridgeForeignOutput) {
            notes.push(`직전 응답에 불필요한 영어(${enLeaks.slice(0, 4).join(', ')})가 섞였습니다. 이번 응답에서는 감정·부사·서술·대사를 예외 없이 자연스러운 한국어로만 쓰세요.`);
          }
          if (cjkLeaks.length) {
            notes.push('Write strictly in natural Korean prose without stray CJK/Japanese characters.');
          }
          if (activeEllipsisOveruse) {
            notes.push('직전 응답에 말줄임표(.....)가 과도했습니다. 이번 응답에서는 대사 중간에 말줄임표를 끊어 넣지 말고 완전한 문장으로 쓰세요.');
          }
          if (activeDiagnostics.length) {
            notes.push('Show subtext through action, gaze, and silence instead of diagnostic psycho-translation formulas.');
          }
          if (notes.length) parts.push(`[Style Caution]\n${notes.join(' ')}`);
        }
        if (activeContradictions.length) {
          parts.push(`[Continuity Caution]\n${activeContradictions.map(c => `- ${c.detail}`).join('\n')}`);
        }
        if (!parts.length) return [];
        return [{
          id: `${PLUGIN_ID}:live`,
          tier: 'live',
          label: 'outputGuard',
          priority: 'conditional',
          relevance: 0.7,
          text: parts.join('\n\n'),
        }];
      },
      async onTurnReverted(payload = {}) {
        const sid = String(payload?.scopeId || payload?.scope?.scopeId || (await resolveScope(payload)));
        lastAuditByScope.delete(sid);
        const nextTurn = Number(payload?.nextTurn ?? payload?.nextLength);
        const cooldowns = await loadQuirkCooldowns(sid);
        const cleaned = {};
        if (Number.isFinite(nextTurn) && nextTurn >= 0) {
          for (const [k, v] of Object.entries(cooldowns)) {
            if (Number(v) <= nextTurn) cleaned[k] = v;
          }
        }
        await saveQuirkCooldowns(sid, cleaned);
      },
      onChatBranched: ({ scopeId } = {}) => {
        if (!scopeId) return;
        const sid = String(scopeId);
        lastAuditByScope.delete(sid);
        quirkCooldownsByScope.delete(sid);
        if (entityNameCache.scopeId === sid) {
          entityNameCache.at = 0;
          entityNameCache.scopeId = '';
          entityNameCache.names = [];
          cachedEntityNames = [];
        }
      },
      onChatCopied: ({ scopeId } = {}) => {
        if (!scopeId) return;
        const sid = String(scopeId);
        lastAuditByScope.delete(sid);
        quirkCooldownsByScope.delete(sid);
        if (entityNameCache.scopeId === sid) {
          entityNameCache.at = 0;
          entityNameCache.scopeId = '';
          entityNameCache.names = [];
          cachedEntityNames = [];
        }
      },
      selfCheck,
      cleanup,
    };
  };

  LibraLink.define(manifest, factory, { pluginName: 'libra_output_guard' });
})();
