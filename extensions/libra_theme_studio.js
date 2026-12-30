//@name libra_theme_studio
//@display-name LIBRA Theme Studio
//@author rusinus12-droid
//@api 3.0
//@version 1.5.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_theme_studio.js
//@allowed-ipc libra_world_manager

// Copyright (c) 2026 rusinus12-droid · LIBRA 라이선스 1.0
// 원작자의 명시적 허가 없는 리버스 엔지니어링 · 분석 · 개조 · 재배포를 금지합니다.
// 전문: https://github.com/rusinus12-droid/LIBRA_World_Manager/blob/main/LICENSE.txt

(() => {
  'use strict';

  // <libra-link-sdk version="1.7.2">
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
                  // Some RisuAI builds forbid `change`/`input` listeners on host DOM elements.
                  // Bind defensively so the app still opens; click-driven UI keeps working.
                  const bindEl = (type, fn) => {
                      try {
                          const ret = el.addEventListener(type, fn);
                          // Some hosts reject input/change asynchronously instead of throwing.
                          if (ret && typeof ret.catch === 'function') {
                              ret.catch((err) => {
                                  try { console.warn(`[LibraLink] ${type} listener unavailable on this host: ${err?.message || err}`); } catch (_) {}
                              });
                              return false;
                          }
                          return true;
                      } catch (err) {
                          try { console.warn(`[LibraLink] ${type} listener unavailable on this host: ${err?.message || err}`); } catch (_) {}
                          return false;
                      }
                  };
                  bindEl('click', onClick);
                  const changeBound = bindEl('change', onChange);
                  const inputBound = bindEl('input', onInput);
                  if (!changeBound || !inputBound) {
                      // Delegated replacement so settings/selects/ranges still work when the host blocks input/change.
                      const onFallback = (ev) => {
                          const t = ev?.target;
                          if (!t || !el.contains?.(t)) return;
                          const tag = String(t.tagName || '').toLowerCase();
                          const type = String(t.type || '').toLowerCase();
                          if (!['input', 'select', 'textarea'].includes(tag)) return;
                          if (ev.type === 'click' && !['checkbox', 'radio'].includes(type)) return;
                          if (ev.type === 'pointerup' && type !== 'range') return;
                          if (ev.type === 'keyup' && !['input', 'textarea', 'select'].includes(tag)) return;
                          if (ev.type !== 'keyup' || tag === 'select') void onChange({ target: t });
                          onInput({ target: t });
                      };
                      bindEl('keyup', onFallback);
                      bindEl('focusout', onFallback);
                      bindEl('pointerup', onFallback);
                      bindEl('click', onFallback);
                  }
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
                  const settingKey = String(ctx?.setting || '');
                  if (settingKey) {
                      // A settings deep link from the core can carry an exact field key.
                      // The app owns this document, so scroll/focus here instead of reaching in
                      // from the World Manager realm (which cannot query another plugin's DOM).
                      try {
                          const nodes = el.querySelectorAll?.('[data-ext-setting], [data-ext-change="ec-setting"][data-key]') || [];
                          for (const node of nodes) {
                              const key = node.getAttribute?.('data-ext-setting') || node.getAttribute?.('data-key');
                              if (key !== settingKey) continue;
                              node.scrollIntoView?.({ block: 'center' });
                              node.focus?.();
                              break;
                          }
                      } catch (_) {}
                  }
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
                  group: String(spec.group || '').trim(),
                  groupLabel: String(spec.groupLabel || '').trim(),
                  accent: String(spec.accent || '').trim(),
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
              core: Object.freeze({
                  snapshot: (scopeId = 'global', o = {}) => request('core.snapshot', [{ ...(o || {}), scopeId }], Math.max(3000, Number(o?.timeoutMs || 0) + 2000))
              }),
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
              // JEV: real-time judging LLM for pre-authored NPC behavior (separate role from the narrator & embedding).
              jev: Object.freeze({
                  compile: (plan, opts = {}) => request('jev.compile', [plan, opts], 8000),
                  validate: (plan) => request('jev.validate', [plan], 8000),
                  create: (plan, opts = {}) => request('jev.create', [plan, opts], 8000),
                  next: (runtime, opts = {}) => request('jev.next', [runtime, opts], 8000),
                  arbitrate: (runtime, opts = {}) => request('jev.arbitrate', [runtime, opts], Math.max(15000, Number(opts?.timeoutMs || 0) + 5000)),
                  resolve: (runtime, result = {}) => request('jev.resolve', [runtime, result], 8000),
                  judge: (runtime, opts = {}) => request('jev.judge', [runtime, opts], 8000),
                  decide: (plan, state = {}, opts = {}) => request('jev.decide', [plan, state, opts], 8000),
                  snapshot: (runtime) => request('jev.snapshot', [runtime], 8000),
                  restore: (plan, snapshot = {}) => request('jev.restore', [plan, snapshot], 8000),
                  evaluate: (expr, state = {}) => request('jev.evaluate', [expr, state], 4000),
                  getStatus: () => request('jev.getStatus', [], 4000)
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

      return Object.freeze({ define, version: '1.7.2', CORE_PLUGIN, CHANNEL, PROTOCOL, CONFIG: SDK_CONFIG, utils: Utils });
  })();
  // </libra-link-sdk>

  const PLUGIN_ID = 'libra.theme.studio';
  const PLUGIN_VERSION = '1.5.0';
  const STORAGE_KEY = 'libra_theme_studio_v1';
  const LIBRARY_STORAGE_KEY = 'libra_theme_studio_library_v1';
  const THEME_DOC_SCHEMA = 'libra-theme';
  const THEME_DOC_VERSION = 1;
  const LEGACY_STORAGE_KEYS = Object.freeze(['risustand_v1', 'risu_ultra_custom_shell_v2']);
  const STYLE_ATTR = 'x-libra-theme-style';
  const STYLE_ID_PREFIX = 'libra-theme-style-';
  const PLUGIN_WEBFONT_STYLE_ID = 'libra-theme-webfonts';

  const FONT_STACKS = Object.freeze({
    inherit: {
      label: '테마 기본값 (RisuAI 원본)',
      shortLabel: '원본',
      css: 'inherit',
    },
    'epub-serif': {
      label: '전자책 명조 (리디바탕 / 본명조 계열)',
      shortLabel: '전자책 명조',
      css: '"RIDIBatang", "KoPub Batang", "Noto Serif KR", "AppleMyungjo", "Batang", "바탕", "NanumMyungjo", Georgia, serif',
      fontFace: "@font-face{font-family:'RIDIBatang';src:url('https://cdn.jsdelivr.net/gh/projectnoonnu/noonfonts_twelve@1.0/RIDIBatang.woff') format('woff');font-weight:normal;font-style:normal;font-display:swap;}",
      singleWeight: true,
    },
    'book-noto-serif': {
      label: '본명조 · 정통 출판 명조 (멀티 굵기)',
      shortLabel: '본명조',
      css: '"Noto Serif KR", "Source Han Serif KR", "KoPub Batang", "RIDIBatang", "AppleMyungjo", Georgia, serif',
      importUrl: 'https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;500;600;700&display=swap',
    },
    'book-gowun': {
      label: '고운바탕 · 감성 명조',
      shortLabel: '고운바탕',
      css: '"Gowun Batang", "KoPub Batang", "AppleMyungjo", "Batang", "바탕", "NanumMyungjo", Georgia, serif',
      importUrl: 'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&display=swap',
    },
    'book-maru': {
      label: '마루부리 · 현대 명조',
      shortLabel: '마루부리',
      css: '"MaruBuri", "RIDIBatang", "Noto Serif KR", "Batang", "바탕", serif',
      importUrl: 'https://hangeul.pstatic.net/hangeul_static/css/maru-buri.css',
    },
    'epub-sans': {
      label: '깔끔한 산세리프 (프리텐다드 가변 / 맑은 고딕)',
      shortLabel: '프리텐다드',
      css: '"Pretendard Variable", "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "맑은 고딕", "Noto Sans KR", system-ui, sans-serif',
      importUrl: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css',
    },
    'book-suit': {
      label: '수트(SUIT) · 단정한 모던 고딕',
      shortLabel: '수트 고딕',
      css: '"SUIT Variable", "SUIT", "Pretendard Variable", "Pretendard", "Noto Sans KR", system-ui, sans-serif',
      importUrl: 'https://cdn.jsdelivr.net/gh/sun-typeface/SUIT@2/fonts/variable/woff2/SUIT-Variable.css',
    },
    'book-gothic': {
      label: '나눔스퀘어 · 부드러운 고딕',
      shortLabel: '부드러운 고딕',
      css: '"NanumSquareNeo", "Noto Sans KR", "Pretendard Variable", "Pretendard", "Malgun Gothic", "맑은 고딕", sans-serif',
      importUrl: 'https://hangeul.pstatic.net/hangeul_static/css/nanum-square-neo.css',
    },
    'epub-clean': {
      label: '모던 시스템 UI (공홈 스타일)',
      shortLabel: '시스템 UI',
      css: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Pretendard Variable", "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "맑은 고딕", Roboto, sans-serif',
    },
  });

  const DEFAULT_CONFIG = Object.freeze({
    antiFlicker: {
      enabled: true,
      lockMs: 850,
      scrollMode: 'anchor', // 'anchor' | 'latest-start' | 'off'
      preserveScrollAnchor: true,
      offscreenVirtualization: false,
      bottomThresholdPx: 120,
      smoothFade: true,
    },
    stealth: {
      mode: 'hide', // 'off' | 'blur' | 'hide' (legacy 'soft'/'full' migrated to 'hide')
      hideSidebarAvatars: true,
      hoverReveal: true,
      scanBotStyles: true,
      customSelectors: '',
    },
    layout: {
      showFloatingTopBar: true,
      floatingCapsuleInput: true,
      distinctUserBubble: true,
      keepTypographyOnPreset: false,
      keepTypographyOnTheme: false,
      enableHotkeys: true,
      rememberBookPage: true,
      zenMode: false,
      sidebarRight: false,
      hoverActionsOnly: true,
      compactHeaders: true,
      customScrollbar: true,
      assetFit: 'original', // 'original' | 'compact'
      assetScale: 100, // 50..150 (%)
      bookPaper: 'auto', // 'auto' | 'sepia' | 'night' | 'theme'
      bookFont: 'auto', // 'auto' | key in FONT_STACKS
    },
    theme: {
      preset: 'ai-gemini',
      bubbleStyle: 'chatbot', // 'default' | 'card' | 'glass' | 'flat' | 'epub' | 'chatbot'
      fontFamily: 'epub-clean',
      fontWeight: 400,
      letterSpacingEm: -0.01,
      paragraphGapEm: 0, // 0 = auto per bubbleStyle
      paragraphIndent: false,
      cleanKoreanItalic: true,
      dialogueEmphasis: true,
      justifyText: false,
      bubbleRadius: 24,
      chatMaxWidth: 780,
      fontSize: 15,
      lineHeight: 1.75,
      accentColor: '#8ab4f8',
      quoteColor: '#a8c7fa',
      quote2Color: '',
      italicColor: '',
      bgColor: '',
      panelColor: '',
      borderColor: '',
      textColor: '',
      subColor: '',
      userBubbleColor: '',
      inputBgColor: '',
      inputBorderColor: '',
      dividerColor: '',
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
      stealthDefaults: { mode: 'hide', hideSidebarAvatars: true },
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
      stealthDefaults: { mode: 'hide', hideSidebarAvatars: true },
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
        FontColorItalic: '#c2c7cf',
        FontColorItalicBold: '#e4e7ec',
        FontColorQuote1: '#9fe6d1',
        FontColorQuote2: '#bfd6f6',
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
        quoteColor: '#9fe6d1',
        surfaceAlpha: 0,
      },
      stealthDefaults: { mode: 'hide', hideSidebarAvatars: true },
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
        FontColorItalic: '#b2b2c0',
        FontColorItalicBold: '#d2d2dc',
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

  const STEALTH_MODE_OPTIONS = Object.freeze([
    { value: 'off', label: '🖼️ 표시 (꺼짐)' },
    { value: 'blur', label: '🌫️ 가리기 (흐림 · 호버 확인)' },
    { value: 'hide', label: '🙈 감추기 (완전 숨김)' },
  ]);

  const SCROLL_MODE_OPTIONS = Object.freeze([
    { value: 'anchor', label: '📌 스마트 턴 고정 (보고 있던 턴 유지)' },
    { value: 'latest-start', label: '📖 새 응답 시 최신 턴 첫 줄로 맞춤 (그 외 현재 턴 고정)' },
    { value: 'off', label: '⏸️ 스크롤 보정 끔 (RisuAI 기본 동작)' },
  ]);

  const normalizeScrollMode = (mode, legacyPreserve = true) => {
    const m = String(mode || '').trim().toLowerCase();
    if (m === 'latest-start' || m === 'turn-start' || m === 'top') return 'latest-start';
    if (m === 'off' || m === 'none' || m === 'disabled') return 'off';
    if (m === 'anchor' || m === 'preserve' || m === 'smart' || m === 'always-bottom' || m === 'bottom' || m === 'follow') return 'anchor';
    return legacyPreserve === false ? 'off' : 'anchor';
  };

  const manifest = {
    id: PLUGIN_ID,
    name: 'Theme Studio',
    version: PLUGIN_VERSION,
    description: 'RisuStand 기반 테마·가독성·스텔스·스크롤 보호 스튜디오. 10종 프리셋, 내 테마 라이브러리·공유 코드·격리 미리보기, 전체 테마 토큰 편집·대비 검사, CSS lint·셀렉터 진단, 한국어 가독성 조판·대사 튜닝, 스크롤 보호, 3단계 스텔스, 두 쪽 보기 뷰어를 제공합니다.',
    capabilities: ['ui:slot'],
    permissions: [
      { id: 'db', label: 'DB 읽기', reason: '캐릭터·채팅·모듈 설정 조회' },
      { id: 'mainDom', label: '호스트 화면(DOM)', reason: '테마·스텔스·미니바·두 쪽 뷰어 적용' },
      { id: 'sendChat', label: '채팅 전송', reason: '두 쪽 뷰어에서 채팅 바로 보내기' },
      { id: 'inlay', label: '인레이 읽기', reason: '두 쪽 뷰어 내 이미지·인레이 표시' }
    ],
    settings: [
      { key: 'preset', type: 'select', defaultValue: 'ai-gemini', label: '테마 프리셋', options: presetOptions, section: '테마 스킨' },
      { key: 'scrollMode', type: 'select', defaultValue: 'anchor', label: '새로고침 시 스크롤 동작', options: SCROLL_MODE_OPTIONS, section: '스텔스 · 편의' },
      { key: 'stealthMode', type: 'select', defaultValue: 'hide', label: '외출용 에셋 스텔스 모드', options: STEALTH_MODE_OPTIONS, section: '스텔스 · 편의' },
      { key: 'stealthEnabled', type: 'boolean', defaultValue: true, label: '외출용 에셋 가리기 (스텔스)', section: '스텔스 · 편의' },
      { key: 'showFloatingTopBar', type: 'boolean', defaultValue: true, label: 'LIBRA 플로팅바 테마 위젯 표시', section: '스텔스 · 편의' },
      { key: 'zenMode', type: 'boolean', defaultValue: false, label: '젠(Zen) 집중 모드 (사이드바 숨김)', section: '레이아웃' },
      { key: 'antiFlickerEnabled', type: 'boolean', defaultValue: true, label: '다시 그릴 때 높이 고정 (깜빡임·스크롤 튐 방지)', section: '스텔스 · 편의' },
    ],
  };

  const TS_CSS = `
    .ts-wrap{display:flex;flex-direction:column;gap:14px}
    .ts-banner{padding:10px 13px;border-radius:var(--lb-r-md,11px);font-size:12.5px;line-height:1.5;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .ts-banner.ok{background:rgba(73,210,155,.10);border:1px solid rgba(73,210,155,.28);color:#bbf7d0}
    .ts-banner.warn{background:rgba(241,194,91,.10);border:1px solid rgba(241,194,91,.34);color:#fde68a}
    .ts-presets-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;padding:9px 12px;border-radius:var(--lb-r-md,10px);background:var(--lb-panel2,#161a23);border:1px solid var(--lb-line2,#262c3a)}
    .ts-presets{display:grid;grid-template-columns:repeat(auto-fill,minmax(192px,1fr));gap:10px}
    .ts-card{position:relative;text-align:left;background:var(--lb-field,#0c0f15);border:1px solid var(--lb-line2,#2e3545);border-radius:var(--lb-r,13px);padding:8px 8px 11px;color:var(--lb-text,#e8eaf0);cursor:pointer;display:flex;flex-direction:column;font:inherit;transition:transform 140ms ease,border-color 140ms ease,box-shadow 140ms ease}
    .ts-card:hover{transform:translateY(-2px);border-color:var(--lb-line3,#4b556b)}
    .ts-card.is-active{border-color:var(--ext-accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--ext-accent) 28%,transparent)}
    .ts-pv{position:relative;height:76px;border-radius:9px;overflow:hidden;margin-bottom:9px;border:1px solid rgba(255,255,255,.10);display:flex;flex-direction:column;gap:5px;padding:9px 10px}
    .ts-pv-user{align-self:flex-end;height:12px;width:48%;border-radius:999px;border:1px solid rgba(128,128,128,.2)}
    .ts-pv-row{display:flex;align-items:center;gap:6px}
    .ts-pv-av{width:10px;height:10px;border-radius:50%;flex-shrink:0}
    .ts-pv-line{height:5px;border-radius:3px;opacity:.68}
    .ts-pv-quote{height:5px;border-radius:3px;opacity:.92}
    .ts-pv-input{position:absolute;left:9px;right:9px;bottom:6px;height:11px;border-radius:999px;border:1px solid;display:flex;align-items:center;justify-content:flex-end;padding:1px 3px}
    .ts-pv-input i{width:6px;height:6px;border-radius:50%;display:block}
    .ts-check{position:absolute;top:13px;right:13px;width:18px;height:18px;border-radius:50%;background:var(--ext-accent);color:#151008;font-size:11px;font-weight:900;display:none;align-items:center;justify-content:center;z-index:1}
    .ts-card.is-active .ts-check{display:flex}
    .ts-pill{position:absolute;top:6px;left:7px;z-index:1;font-size:10px;font-weight:800;padding:2px 6px;border-radius:999px;background:rgba(74,222,128,.16);color:#86efac;border:1px solid rgba(74,222,128,.3)}
    .ts-pill.is-epub{background:rgba(245,158,11,.16);color:#fcd34d;border-color:rgba(245,158,11,.34)}
    .ts-title{font-size:13px;font-weight:700;padding:0 3px;margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ts-desc{font-size:11.5px;color:var(--lb-muted,#9aa2b3);line-height:1.45;padding:0 3px}
    .ts-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
    .ts-field{display:flex;flex-direction:column;gap:6px;font-size:12.5px;color:var(--lb-muted,#9aa2b3)}
    .ts-field-lbl{display:flex;justify-content:space-between;gap:8px;font-weight:600}
    .ts-field-lbl strong{color:var(--lb-text,#e8eaf0);font-variant-numeric:tabular-nums}
    .ts-font-preview{margin-top:2px;padding:9px 11px;border-radius:9px;border:1px solid var(--lb-line2,#232836);background:var(--lb-field,#0c0f15);color:var(--lb-text,#d6dce8);font-size:14px;line-height:1.65;word-break:keep-all}
    .ts-color-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-top:6px}
    .ts-color-box{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:9px;background:var(--lb-field,#0c0f15);border:1px solid var(--lb-line2,#262c3a);font-size:12.5px;color:var(--lb-text,#e8eaf0)}
    .ts-color-box small{display:block;font-size:11px;color:var(--lb-muted,#9aa2b3);font-family:var(--lb-mono,monospace)}
    .ts-color-inp{width:34px;height:28px;padding:0;border:1px solid rgba(255,255,255,.22);border-radius:7px;background:transparent;cursor:pointer;flex-shrink:0}
    .ts-mode-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:8px;margin:8px 0 10px}
    .ts-mode-btn{text-align:left;padding:10px 11px;border-radius:11px;border:1px solid var(--lb-line2,#2e3545);background:var(--lb-field,#0c0f15);color:var(--lb-text,#e8eaf0);cursor:pointer;font:inherit;display:flex;flex-direction:column;gap:4px;transition:border-color 140ms ease,background-color 140ms ease}
    .ts-mode-btn:hover{border-color:var(--lb-line3,#4b556b)}
    .ts-mode-btn.is-active{border-color:var(--ext-accent);background:color-mix(in srgb,var(--ext-accent) 12%,var(--lb-field,#0c0f15))}
    .ts-mode-btn strong{font-size:12.5px;font-weight:700;display:flex;align-items:center;gap:5px}
    .ts-mode-btn span{font-size:11.5px;color:var(--lb-muted,#9aa2b3);line-height:1.42;word-break:keep-all}
    .ts-kbd{display:inline-block;padding:1px 6px;border-radius:5px;border:1px solid var(--lb-line3,#3c4459);background:var(--lb-panel2,#161a23);color:var(--lb-text,#e8eaf0);font:11px/1.4 var(--lb-mono,monospace)}
    .ts-switch-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px dashed var(--lb-line,#232836);font-size:13px;color:var(--lb-text,#e8eaf0)}
    .ts-switch-row:last-child{border-bottom:0}
    .ts-switch-row small{display:block;color:var(--lb-muted,#9aa2b3);font-size:11.5px;margin-top:2px;line-height:1.42;word-break:keep-all}
    .ts-area{width:100%;min-height:84px;padding:8px 10px;border-radius:9px;border:1px solid var(--lb-line2,#2e3545);background:var(--lb-field,#0c0f15);color:var(--lb-text,#e8eaf0);font:12.5px/1.5 var(--lb-mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);resize:vertical}
    .ts-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
    .ts-range{width:100%;accent-color:var(--ext-accent);cursor:pointer}
    .libra-ext-app-overlay.is-ts-peek{background:transparent !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important}
    .libra-ext-app-overlay.is-ts-peek .ext-app-win,.libra-ext-app-overlay.is-ts-peek .ext-app-card{background:transparent !important;border-color:transparent !important;box-shadow:none !important}
    .libra-ext-app-overlay.is-ts-peek .ext-app-hdr,.libra-ext-app-overlay.is-ts-peek .ext-app-badges,.libra-ext-app-overlay.is-ts-peek .ext-app-live,.libra-ext-app-overlay.is-ts-peek .ext-app-tabs,.libra-ext-app-overlay.is-ts-peek .ext-app-footer,.libra-ext-app-overlay.is-ts-peek .ext-app-card > h4,.libra-ext-app-overlay.is-ts-peek [data-ts-live-hide="1"],.libra-ext-app-overlay.is-ts-peek [data-ts-live-item="1"]:not(.is-ts-peek-active){opacity:0 !important;pointer-events:none !important;transition:opacity 140ms ease}
    .libra-ext-app-overlay.is-ts-peek [data-ts-live-item="1"].is-ts-peek-active{opacity:1 !important;pointer-events:auto !important;position:relative;z-index:20;background:rgba(15,19,28,.88) !important;border:1px solid color-mix(in srgb,var(--ext-accent,#8ab4f8) 60%,rgba(255,255,255,.2)) !important;border-radius:12px !important;padding:10px 14px !important;box-shadow:0 12px 32px rgba(0,0,0,.48) !important}
    .ts-lib-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0 10px;font-size:13px;color:var(--lb-muted,#9aa2b3)}
    .ts-lib-status b{color:var(--lb-text,#e8eaf0)}
    .ts-lib-save{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    .ts-lib-save .ext-app-input{flex:1 1 220px;min-width:180px}
    .ts-lib-list{display:flex;flex-direction:column;gap:8px;margin-top:10px}
    .ts-lib-item{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--lb-line2,#2e3545);border-radius:10px;background:var(--lb-panel2,#161a23)}
    .ts-lib-item.is-active{border-color:color-mix(in srgb,var(--ext-accent,#8ab4f8) 55%,var(--lb-line2,#2e3545));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ext-accent,#8ab4f8) 22%,transparent)}
    .ts-lib-swatch{width:30px;height:30px;flex:none;border-radius:9px;border:1px solid var(--lb-line2,#2e3545);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
    .ts-lib-main{min-width:0;flex:1 1 200px;display:flex;flex-direction:column;gap:2px}
    .ts-lib-name{font-size:13.5px;font-weight:700;color:var(--lb-text,#e8eaf0);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ts-lib-meta{font-size:11px;color:var(--lb-muted,#9aa2b3)}
    .ts-lib-btns{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
    .ts-lib-btns .ext-app-btn{padding:4px 8px;font-size:11.5px}
    .ts-preview-shell{display:flex;justify-content:center;padding:10px;border:1px solid var(--lb-line2,#2e3545);border-radius:12px;background:repeating-conic-gradient(var(--lb-panel2,#161a23) 0 25%,transparent 0 50%) 0 0/18px 18px;min-height:300px}
    .ts-preview-frame{width:100%;height:430px;border:0;border-radius:9px;background:#0b0d12;box-shadow:0 10px 30px rgba(0,0,0,.28)}
    .ts-preview-shell.is-mobile .ts-preview-frame{width:390px;max-width:100%}
    .ts-preview-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}
    .ts-token-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:10px}
    .ts-contrast-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed var(--lb-line,#232836);font-size:12.5px}
    .ts-contrast-row:last-child{border-bottom:0}
    .ts-contrast-row b{font-variant-numeric:tabular-nums}
    .ts-contrast-row .ok{color:#86efac}.ts-contrast-row .warn{color:#fcd34d}.ts-contrast-row .bad{color:#fca5a5}
    .ts-lint{margin-top:8px;padding:8px 10px;border-radius:9px;border:1px solid var(--lb-line2,#2e3545);font-size:12px;line-height:1.5}
    .ts-lint.ok{border-color:rgba(73,210,155,.3);background:rgba(73,210,155,.08);color:#bbf7d0}
    .ts-lint.warn{border-color:rgba(241,194,91,.32);background:rgba(241,194,91,.08);color:#fde68a}
    .ts-lint.bad{border-color:rgba(238,121,121,.35);background:rgba(238,121,121,.08);color:#fecaca}
    .ts-probe-list{display:flex;flex-direction:column;gap:4px;margin-top:8px;font-size:12px}
    .ts-probe-row{display:grid;grid-template-columns:minmax(90px,1fr) minmax(120px,1.6fr) auto;gap:8px;align-items:center;padding:4px 0;border-bottom:1px dashed var(--lb-line,#232836)}
    .ts-probe-row:last-child{border-bottom:0}
    .ts-probe-row code{font:11px/1.4 var(--lb-mono,ui-monospace,Consolas,monospace);color:var(--lb-muted,#9aa2b3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ts-probe-row .ok{color:#86efac}.ts-probe-row .bad{color:#fca5a5}
  `;

  const cloneObj = (v) => {
    try {
      if (typeof structuredClone === 'function') return structuredClone(v);
    } catch (_) {}
    return JSON.parse(JSON.stringify(v));
  };
  // Shared helpers come from the inlined LibraLink SDK (single source of truth: sdk/libra-link.js).
  const { escHtml } = LibraLink.utils.text;
  const { getHostApi } = LibraLink.utils.host;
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

  const normalizeStealthMode = (mode) => {
    const m = String(mode || '').trim().toLowerCase();
    if (m === 'blur') return 'blur';
    if (m === 'hide' || m === 'soft' || m === 'full' || m === 'on' || m === 'true') return 'hide';
    return 'off';
  };

  const splitSelectorList = (raw) => {
    const out = [];
    const s = String(raw || '');
    let cur = '';
    let paren = 0;
    let bracket = 0;
    let quote = '';
    for (let i = 0; i < s.length; i += 1) {
      const ch = s[i];
      if (quote) {
        cur += ch;
        if (ch === '\\' && i + 1 < s.length) { cur += s[i + 1]; i += 1; continue; }
        if (ch === quote) quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
      if (ch === '(') paren += 1;
      else if (ch === ')' && paren > 0) paren -= 1;
      else if (ch === '[') bracket += 1;
      else if (ch === ']' && bracket > 0) bracket -= 1;
      else if ((ch === ',' || ch === '\n') && paren === 0 && bracket === 0) {
        const trimmed = cur.replace(/\s+/g, ' ').trim();
        if (trimmed) out.push(trimmed);
        cur = '';
        continue;
      }
      cur += ch;
    }
    const last = cur.replace(/\s+/g, ' ').trim();
    if (last) out.push(last);
    return out;
  };

  const isSafeCssSelector = (sel) => {
    if (!sel || sel.length > 220) return false;
    if (/[{}<>]/.test(sel)) return false;
    if (/^(?:\*|html|body|:root|from|to|\d+%)$/i.test(sel)) return false;
    if (/libra-|x-libra-|x-lbd-/i.test(sel)) return false;
    return true;
  };

  const parseCustomStealthSelectors = (raw) => {
    const seen = new Set();
    const out = [];
    for (const part of splitSelectorList(raw)) {
      if (!isSafeCssSelector(part) || seen.has(part)) continue;
      seen.add(part);
      out.push(part);
      if (out.length >= 40) break;
    }
    return out;
  };

  const hasAssetBgUrl = (decls) => {
    const text = String(decls || '');
    if (!text) return false;
    let hasNonFont = false;
    let matchedUrl = false;
    const urlRe = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
    let m;
    while ((m = urlRe.exec(text)) !== null) {
      matchedUrl = true;
      const target = String(m[2] || '').trim();
      if (!target) continue;
      if (/^(?:data:font\/|font\/)/i.test(target)) continue;
      if (/\.(?:woff2?|ttf|otf|eot)(?:[?#].*)?$/i.test(target)) continue;
      hasNonFont = true;
      break;
    }
    return matchedUrl && hasNonFont;
  };

  // Extracts CSS selectors whose declarations paint non-font background URLs (bot <style> walls, overlays, CG layers).
  const extractAssetSelectorsFromCss = (cssText) => {
    const cleaned = String(cssText || '').replace(/\/\*[\s\S]*?\*\//g, '');
    if (!cleaned || !/url\s*\(/i.test(cleaned)) return [];
    const seen = new Set();
    const out = [];
    const walk = (chunk) => {
      let i = 0;
      const n = chunk.length;
      while (i < n && out.length < 160) {
        while (i < n && /[\s;]/.test(chunk[i])) i += 1;
        if (i >= n) break;
        const brace = chunk.indexOf('{', i);
        const semi = chunk.indexOf(';', i);
        if (brace < 0) break;
        if (semi >= 0 && semi < brace) { i = semi + 1; continue; }
        const header = chunk.slice(i, brace).replace(/\s+/g, ' ').trim();
        let depth = 1;
        let j = brace + 1;
        let q = '';
        while (j < n && depth > 0) {
          const c = chunk[j];
          if (q) {
            if (c === '\\') { j += 2; continue; }
            if (c === q) q = '';
          } else {
            if (c === '"' || c === "'") q = c;
            else if (c === '{') depth += 1;
            else if (c === '}') depth -= 1;
          }
          j += 1;
        }
        const inner = chunk.slice(brace + 1, Math.max(brace + 1, j - 1));
        i = j;
        if (!header) continue;
        if (header.startsWith('@')) {
          if (/^@(?:media|supports|container|layer)\b/i.test(header)) walk(inner);
          continue;
        }
        if (hasAssetBgUrl(inner)) {
          for (const sel of splitSelectorList(header)) {
            if (!isSafeCssSelector(sel) || seen.has(sel)) continue;
            seen.add(sel);
            out.push(sel);
            if (out.length >= 160) break;
          }
        }
      }
    };
    walk(cleaned);
    return out;
  };

  const factory = (sdk) => {
    let stopped = false;
    let config = cloneObj(DEFAULT_CONFIG);
    let rootDoc = null;
    let themeLibrary = { v: 1, activeId: '', items: [] };
    let libraryExportBuf = '';
    let libraryImportBuf = '';
    let previewDevice = 'desktop';
    let previewPaintTimer = null;
    let probeState = null;
    let domPermissionGranted = false;
    let boundDomEvents = [];
    let hotkeyEventRec = null;
    let mutationObserver = null;
    let lockReleaseTimer = null;
    let refreshDebounceTimer = null;
    let scrollCaptureTimer = null;
    let lastSnapshotAt = 0;
    let isLockActive = false;
    let isApplyingScrollRestore = false;
    let lockedEls = [];
    const turnHeightMap = new Map();
    const hashMetaCache = new Map();
    let anchorState = null;
    let lastObservedTopHash = '';
    let lastObservedTotalMsgs = 0;
    let lastObservedContainerCount = 0;
    let lastObservedRoomKey = '';
    let cachedChatSnap = { at: 0, roomKey: 'dom', messages: [] };
    const bookSpreadMemory = new Map();
    let configExportBuf = '';
    let syncingSettings = false;
    const styleElCache = new Map();
    const styleTextCache = new Map();
    let lastRootWebFontCss = '';
    const THEME_WIDGET_ID = 'theme-bar';
    let unregisterThemeWidget = null;
    let stealthObserver = null;
    let stealthScanTimer = null;
    let lastDynamicStealthCss = '';
    let configLoaded = false;
    let bookState = null;
    let syncBookReaderAppearance = () => {};
    const bookAssetUrlCache = new Map();
    const bookCreatedObjectUrls = new Set();
    const revokeBookObjectUrls = () => {
      for (const u of bookCreatedObjectUrls) {
        try { URL?.revokeObjectURL?.(u); } catch (_) {}
      }
      bookCreatedObjectUrls.clear();
    };

    const normalizeHexColor = (val, fallback = '') => {
      const s = String(val || '').trim();
      return /^#[0-9a-f]{3,8}$/i.test(s) ? s : fallback;
    };

    const hexToRgbCsv = (hex, fallback = '20, 27, 46') => {
      const rgb = colorToRgb(hex);
      return rgb ? `${rgb.r}, ${rgb.g}, ${rgb.b}` : fallback;
    };

    const colorToRgb = (value) => {
      const s = String(value || '').trim();
      let hex = normalizeHexColor(s, '');
      if (hex) {
        let h = hex.slice(1);
        if (h.length === 3) h = h.split('').map(c => c + c).join('');
        if (h.length === 8) h = h.slice(0, 6);
        if (h.length !== 6) return null;
        return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
      }
      const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(s);
      if (!m) return null;
      const r = Math.max(0, Math.min(255, Number(m[1])));
      const g = Math.max(0, Math.min(255, Number(m[2])));
      const b = Math.max(0, Math.min(255, Number(m[3])));
      const a = m[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(m[4])));
      return Number.isFinite(r + g + b + a) ? { r, g, b, a } : null;
    };

    const rgbToHex = ({ r, g, b }) => `#${[r, g, b].map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')}`;

    const blendRgb = (fg, bg) => {
      if (!fg) return bg;
      if (!bg || fg.a >= 1) return fg;
      const a = fg.a;
      return {
        r: Math.round(fg.r * a + bg.r * (1 - a)),
        g: Math.round(fg.g * a + bg.g * (1 - a)),
        b: Math.round(fg.b * a + bg.b * (1 - a)),
        a: 1,
      };
    };

    const relativeLuminance = (rgb) => {
      if (!rgb) return 0;
      const f = (v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(rgb.r) + 0.7152 * f(rgb.g) + 0.0722 * f(rgb.b);
    };

    const contrastRatio = (fg, bg) => {
      const fgRgb = colorToRgb(fg);
      const bgRgb = colorToRgb(bg);
      if (!fgRgb || !bgRgb) return null;
      const fgSolid = blendRgb(fgRgb, bgRgb);
      const l1 = relativeLuminance(fgSolid);
      const l2 = relativeLuminance(bgRgb);
      const hi = Math.max(l1, l2);
      const lo = Math.min(l1, l2);
      return (hi + 0.05) / (lo + 0.05);
    };

    const lintThemeCss = (raw) => {
      const css = String(raw || '');
      const out = [];
      if (!css.trim()) return out;
      let depth = 0;
      let line = 1;
      let quote = null;
      for (let i = 0; i < css.length; i += 1) {
        const c = css[i];
        if (c === '\n') line += 1;
        if (quote) {
          if (c === quote && css[i - 1] !== '\\') quote = null;
          continue;
        }
        if (c === '/' && css[i + 1] === '*') {
          const end = css.indexOf('*/', i + 2);
          if (end < 0) {
            out.push({ level: 'error', line, msg: '주석이 닫히지 않았습니다 (*/)' });
            break;
          }
          line += css.slice(i, end).split('\n').length - 1;
          i = end + 1;
          continue;
        }
        if (c === '"' || c === "'") quote = c;
        else if (c === '{') depth += 1;
        else if (c === '}') {
          depth -= 1;
          if (depth < 0) {
            out.push({ level: 'error', line, msg: '여는 괄호 없이 }가 있습니다' });
            depth = 0;
          }
        }
      }
      if (quote) out.push({ level: 'error', line, msg: '따옴표가 닫히지 않았습니다' });
      if (depth > 0) out.push({ level: 'error', line, msg: `{가 ${depth}개 닫히지 않았습니다` });
      if (/@import\b/i.test(css)) out.push({ level: 'warn', line: 1, msg: '@import는 외부 리소스를 불러옵니다. 배포용 테마에서는 피하는 편이 안전합니다.' });
      if (/url\s*\(/i.test(css)) out.push({ level: 'warn', line: 1, msg: 'url()은 외부 이미지·폰트를 불러올 수 있습니다. 신뢰하는 주소만 사용하세요.' });
      if (css.length > 50000) out.push({ level: 'warn', line: 1, msg: `커스텀 CSS가 ${css.length.toLocaleString()}자입니다. 50,000자 이하를 권장합니다.` });
      return out;
    };

    const utf8ToBase64 = (text) => {
      try {
        if (typeof btoa !== 'function') return '';
        const src = String(text ?? '');
        if (typeof TextEncoder !== 'undefined') {
          const bytes = new TextEncoder().encode(src);
          let bin = '';
          const chunk = 0x8000;
          for (let i = 0; i < bytes.length; i += chunk) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
          }
          return btoa(bin);
        }
        return btoa(unescape(encodeURIComponent(src)));
      } catch (_) {
        return '';
      }
    };

    const base64ToUtf8 = (b64) => {
      try {
        if (typeof atob !== 'function') return '';
        const bin = atob(String(b64 || ''));
        if (typeof TextDecoder !== 'undefined') {
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
          return new TextDecoder().decode(bytes);
        }
        return decodeURIComponent(escape(bin));
      } catch (_) {
        return '';
      }
    };

    const mergeConfig = (saved) => {
      if (!saved || typeof saved !== 'object') return cloneObj(DEFAULT_CONFIG);
      const merged = {
        antiFlicker: { ...DEFAULT_CONFIG.antiFlicker, ...(saved.antiFlicker || {}) },
        stealth: { ...DEFAULT_CONFIG.stealth, ...(saved.stealth || {}) },
        layout: { ...DEFAULT_CONFIG.layout, ...(saved.layout || {}) },
        theme: { ...DEFAULT_CONFIG.theme, ...(saved.theme || {}) },
      };
      const hasExplicitScrollMode = Boolean(saved.antiFlicker && saved.antiFlicker.scrollMode);
      const legacyPreserve = saved.antiFlicker && typeof saved.antiFlicker.preserveScrollAnchor === 'boolean'
        ? saved.antiFlicker.preserveScrollAnchor
        : true;
      merged.antiFlicker.scrollMode = hasExplicitScrollMode
        ? normalizeScrollMode(saved.antiFlicker.scrollMode, legacyPreserve)
        : 'anchor';
      merged.antiFlicker.preserveScrollAnchor = merged.antiFlicker.scrollMode === 'anchor' || merged.antiFlicker.scrollMode === 'latest-start';
      merged.antiFlicker.offscreenVirtualization = Boolean(merged.antiFlicker.offscreenVirtualization);
      const bth = Number(merged.antiFlicker.bottomThresholdPx);
      merged.antiFlicker.bottomThresholdPx = Number.isFinite(bth) ? Math.max(40, Math.min(360, Math.round(bth))) : 120;

      if (saved.stealth && typeof saved.stealth.hideChatAssets === 'boolean' && !saved.stealth.mode) {
        merged.stealth.mode = saved.stealth.hideChatAssets ? 'hide' : 'off';
      }
      merged.stealth.mode = normalizeStealthMode(merged.stealth.mode);
      merged.stealth.hoverReveal = merged.stealth.hoverReveal !== false;
      merged.stealth.scanBotStyles = merged.stealth.scanBotStyles !== false;
      merged.stealth.customSelectors = String(merged.stealth.customSelectors ?? '');

      merged.layout.distinctUserBubble = merged.layout.distinctUserBubble !== false;
      merged.layout.keepTypographyOnPreset = Boolean(merged.layout.keepTypographyOnPreset);
      merged.layout.keepTypographyOnTheme = Boolean(merged.layout.keepTypographyOnTheme);
      merged.layout.enableHotkeys = merged.layout.enableHotkeys !== false;
      merged.layout.rememberBookPage = merged.layout.rememberBookPage !== false;
      merged.layout.assetFit = merged.layout.assetFit === 'compact' ? 'compact' : 'original';
      const sc = Number(merged.layout.assetScale);
      merged.layout.assetScale = Number.isFinite(sc) ? Math.max(50, Math.min(150, Math.round(sc))) : 100;
      merged.layout.bookPaper = ['auto', 'sepia', 'night', 'theme'].includes(merged.layout.bookPaper) ? merged.layout.bookPaper : 'auto';
      merged.layout.bookFont = (merged.layout.bookFont === 'auto' || FONT_STACKS[merged.layout.bookFont]) ? merged.layout.bookFont : 'auto';

      if (merged.theme.preset === 'epub-sepia-scroll' || merged.theme.preset === 'epub-2p-day') merged.theme.preset = 'epub-sepia';
      if (merged.theme.preset === 'epub-night-scroll' || merged.theme.preset === 'epub-2p-night') merged.theme.preset = 'epub-night';
      if (!PRESETS[merged.theme.preset]) merged.theme.preset = 'ai-gemini';
      if (!FONT_STACKS[merged.theme.fontFamily]) merged.theme.fontFamily = 'inherit';
      const fw = Number(merged.theme.fontWeight);
      merged.theme.fontWeight = [400, 450, 500, 600].includes(fw) ? fw : 400;
      const ls = Number(merged.theme.letterSpacingEm);
      merged.theme.letterSpacingEm = Number.isFinite(ls) ? Math.max(-0.04, Math.min(0.08, Math.round(ls * 1000) / 1000)) : -0.01;
      const pg = Number(merged.theme.paragraphGapEm);
      merged.theme.paragraphGapEm = Number.isFinite(pg) ? Math.max(0, Math.min(1.6, Math.round(pg * 100) / 100)) : 0;
      merged.theme.paragraphIndent = Boolean(merged.theme.paragraphIndent);
      merged.theme.cleanKoreanItalic = merged.theme.cleanKoreanItalic !== false;
      merged.theme.dialogueEmphasis = merged.theme.dialogueEmphasis !== false;
      merged.theme.accentColor = normalizeHexColor(merged.theme.accentColor, PRESETS[merged.theme.preset]?.defaults?.accentColor || '#8ab4f8');
      merged.theme.quoteColor = normalizeHexColor(merged.theme.quoteColor, PRESETS[merged.theme.preset]?.defaults?.quoteColor || '#a8c7fa');
      merged.theme.quote2Color = normalizeHexColor(merged.theme.quote2Color, '');
      merged.theme.italicColor = normalizeHexColor(merged.theme.italicColor, '');
      for (const tokenKey of ['bgColor', 'panelColor', 'borderColor', 'textColor', 'subColor', 'userBubbleColor', 'inputBgColor', 'inputBorderColor', 'dividerColor']) {
        merged.theme[tokenKey] = normalizeHexColor(merged.theme[tokenKey], '');
      }
      const sa = Number(merged.theme.surfaceAlpha);
      merged.theme.surfaceAlpha = Number.isFinite(sa) ? Math.max(0, Math.min(1, Math.round(sa * 100) / 100)) : 0;
      return merged;
    };

    const normalizeThemeDoc = (theme) => mergeConfig({ theme: { ...DEFAULT_CONFIG.theme, ...(theme && typeof theme === 'object' ? theme : {}) } }).theme;

    const makeThemeId = () => `th_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    const themeSignatureForLibrary = (theme) => {
      const normalized = normalizeThemeDoc(theme);
      if (config.layout.keepTypographyOnTheme) {
        for (const key of READING_TYPOGRAPHY_KEYS) normalized[key] = '';
      }
      return JSON.stringify(normalized);
    };

    const THEME_COLOR_TOKEN_KEYS = Object.freeze([
      'bgColor', 'panelColor', 'borderColor', 'textColor', 'subColor',
      'userBubbleColor', 'inputBgColor', 'inputBorderColor', 'dividerColor',
    ]);

    const READING_TYPOGRAPHY_KEYS = Object.freeze([
      'fontFamily', 'fontWeight', 'letterSpacingEm', 'paragraphGapEm', 'paragraphIndent',
      'cleanKoreanItalic', 'dialogueEmphasis', 'justifyText', 'chatMaxWidth', 'fontSize', 'lineHeight',
    ]);

    const blankThemeTokenOverrides = () => {
      for (const key of THEME_COLOR_TOKEN_KEYS) config.theme[key] = '';
    };

    const loadThemeLibrary = async () => {
      const api = getHostApi();
      try {
        const raw = await api?.pluginStorage?.getItem?.(LIBRARY_STORAGE_KEY);
        if (!raw) return;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!parsed || typeof parsed !== 'object') return;
        const seen = new Set();
        const items = (Array.isArray(parsed.items) ? parsed.items : []).map((item) => {
          if (!item || typeof item !== 'object' || !item.theme || typeof item.theme !== 'object') return null;
          const id = String(item.id || makeThemeId()).trim() || makeThemeId();
          if (seen.has(id)) return null;
          seen.add(id);
          const now = Date.now();
          return {
            id,
            v: THEME_DOC_VERSION,
            name: String(item.name || '내 테마').trim().slice(0, 60) || '내 테마',
            theme: normalizeThemeDoc(item.theme),
            createdAt: Number(item.createdAt) || now,
            updatedAt: Number(item.updatedAt) || now,
          };
        }).filter(Boolean);
        themeLibrary = {
          v: 1,
          activeId: items.some(item => item.id === String(parsed.activeId || '')) ? String(parsed.activeId) : '',
          items,
        };
      } catch (err) {
        sdk.log(`테마 라이브러리 불러오기 실패: ${err?.message || err}`, 'warn');
      }
    };

    const saveThemeLibrary = async () => {
      const api = getHostApi();
      try {
        await api?.pluginStorage?.setItem?.(LIBRARY_STORAGE_KEY, JSON.stringify(themeLibrary));
      } catch (err) {
        sdk.log(`테마 라이브러리 저장 실패: ${err?.message || err}`, 'warn');
      }
    };

    const clearActiveTheme = async () => {
      if (!themeLibrary.activeId) return;
      themeLibrary.activeId = '';
      await saveThemeLibrary();
    };

    const exportThemeDocument = (doc) => {
      if (!doc) return '';
      return JSON.stringify({
        schema: THEME_DOC_SCHEMA,
        v: THEME_DOC_VERSION,
        name: String(doc.name || '내 테마'),
        theme: normalizeThemeDoc(doc.theme),
        updatedAt: Number(doc.updatedAt) || Date.now(),
      }, null, 2);
    };

    const encodeThemeShare = (doc) => {
      if (!doc) return '';
      try {
        const payload = {
          v: THEME_DOC_VERSION,
          n: String(doc.name || '내 테마').slice(0, 60),
          t: normalizeThemeDoc(doc.theme),
        };
        const b64 = utf8ToBase64(JSON.stringify(payload));
        return b64 ? `LTB1:${b64}` : '';
      } catch (_) {
        return '';
      }
    };

    const parseThemeDocument = (raw) => {
      let text = String(raw || '').trim();
      if (!text) return { ok: false, error: '빈 테마 데이터입니다.' };
      if (/^LTB1:/i.test(text)) {
        const body = text.slice(5).trim();
        let decoded = base64ToUtf8(body);
        if (!decoded && body.includes('%')) {
          try { decoded = decodeURIComponent(body); } catch (_) {}
        }
        if (!decoded) return { ok: false, error: '공유 코드를 읽지 못했습니다.' };
        text = decoded;
      }
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch (_) {
        return { ok: false, error: '테마 JSON을 읽지 못했습니다.' };
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: '테마 객체가 아닙니다.' };
      }
      let theme = null;
      let name = '가져온 테마';
      if (parsed.theme && typeof parsed.theme === 'object') {
        theme = parsed.theme;
        name = String(parsed.name || parsed.n || name);
      } else if (parsed.t && typeof parsed.t === 'object') {
        theme = parsed.t;
        name = String(parsed.n || parsed.name || name);
      } else if (parsed.preset || parsed.bubbleStyle || parsed.customCSS || parsed.bgColor) {
        theme = parsed;
        name = String(parsed.name || name);
      }
      if (!theme) return { ok: false, error: 'LIBRA 테마 형식이 아닙니다.' };
      return {
        ok: true,
        name: String(name || '가져온 테마').trim().slice(0, 60) || '가져온 테마',
        theme: normalizeThemeDoc(theme),
      };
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
          scrollMode: normalizeScrollMode(config.antiFlicker.scrollMode),
          stealthMode: config.stealth.mode,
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
    const getElText = async (el) => {
      if (!el) return '';
      try {
        if (typeof el.getTextContent === 'function') return String((await el.getTextContent()) ?? '');
        if (typeof el.textContent === 'function') return String((await el.textContent()) ?? '');
        return String((await el.textContent) ?? '');
      } catch (_) {
        return '';
      }
    };
    const setElText = async (el, txt) => {
      if (!el) return;
      const str = String(txt ?? '');
      if (typeof el.setTextContent === 'function') await el.setTextContent(str);
      else el.textContent = str;
    };
    const setElStyle = async (el, prop, val) => {
      if (!el) return;
      try {
        if (typeof el.setStyle === 'function') await el.setStyle(prop, val);
        else if (el.style) el.style[prop] = val;
      } catch (_) {}
    };
    const setElStyleAttr = async (el, cssText) => {
      if (!el) return;
      const s = String(cssText ?? '');
      try {
        if (typeof el.setStyleAttribute === 'function') await el.setStyleAttribute(s);
        else if (typeof el.setAttribute === 'function') await el.setAttribute('style', s);
      } catch (_) {}
    };
    const safeGetXAttr = async (el, attrName) => {
      if (!el || !String(attrName || '').startsWith('x-') || typeof el.getAttribute !== 'function') return '';
      try {
        return String((await el.getAttribute(attrName)) || '');
      } catch (_) {
        return '';
      }
    };
    const safeSetXAttr = async (el, attrName, val) => {
      if (!el || !String(attrName || '').startsWith('x-') || typeof el.setAttribute !== 'function') return;
      try {
        await el.setAttribute(attrName, String(val ?? ''));
      } catch (_) {}
    };
    const bindDomEvent = async (target, type, fn, opts) => {
      if (!target || typeof target.addEventListener !== 'function') return null;
      try {
        const id = await target.addEventListener(type, fn, opts);
        return { target, type, fn, id, opts };
      } catch (_) {
        return null;
      }
    };
    const unbindDomEvent = async (rec) => {
      if (!rec?.target || typeof rec.target.removeEventListener !== 'function') return;
      try {
        await rec.target.removeEventListener(rec.type, rec.id !== undefined && rec.id !== null ? rec.id : rec.fn, rec.opts);
      } catch (_) {}
    };
    const getElHeight = async (el) => {
      if (!el) return 0;
      try {
        if (typeof el.clientHeight === 'function') return Number(await el.clientHeight()) || 0;
        const ch = Number(el.clientHeight || 0);
        if (ch > 0) return ch;
        if (typeof el.getBoundingClientRect === 'function') {
          const r = await el.getBoundingClientRect();
          if (r && Number.isFinite(Number(r.height))) return Number(r.height) || 0;
          if (r && Number.isFinite(Number(r.bottom)) && Number.isFinite(Number(r.top))) return Math.max(0, Number(r.bottom) - Number(r.top));
        }
      } catch (_) {}
      return 0;
    };
    const getElRect = async (el) => {
      if (!el) return { left: 16, top: 0, bottom: 600, width: 800, height: 600 };
      try {
        if (typeof el.getBoundingClientRect === 'function') {
          const r = await el.getBoundingClientRect();
          if (r) {
            const top = Number.isFinite(Number(r.top)) ? Number(r.top) : 0;
            const bottom = Number.isFinite(Number(r.bottom)) ? Number(r.bottom) : (top + (Number(r.height) || 0));
            const left = Number.isFinite(Number(r.left)) ? Number(r.left) : 0;
            const height = Number.isFinite(Number(r.height)) ? Number(r.height) : Math.max(0, bottom - top);
            const width = Number.isFinite(Number(r.width)) ? Number(r.width) : 800;
            return { left, top, bottom, width, height };
          }
        }
      } catch (_) {}
      return { left: 16, top: 0, bottom: 600, width: 800, height: 600 };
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
      let styleEl = await findStyleEl(doc, styleKey);
      if (!hasCss) {
        if (styleEl) {
          try { await styleEl.remove?.(); } catch (_) {}
        }
        styleElCache.delete(styleKey);
        styleTextCache.delete(styleKey);
        return true;
      }
      const nextCss = String(cssText);
      let created = false;
      if (!styleEl) {
        styleEl = await doc.createElement('style');
        if (!styleEl) return false;
        created = true;
        // RisuAI's SafeElement only takes attributes that start with "x-" (no id, no data-*);
        // the style tag and the top bar are found again by their x- attribute.
        await styleEl.setAttribute?.(STYLE_ATTR, styleKey);
        const head = (await doc.querySelector?.('head')) || doc.head || (await doc.querySelector?.('body')) || doc.body || doc;
        if (head?.appendChild) await head.appendChild(styleEl);
        else if (doc.appendChild) await doc.appendChild(styleEl);
      }
      styleElCache.set(styleKey, styleEl);
      if (!created && styleTextCache.get(styleKey) === nextCss) return true;
      await setElText(styleEl, nextCss);
      styleTextCache.set(styleKey, nextCss);
      return true;
    };

    const buildWebFontCSS = (extraKeys = []) => {
      const keys = [];
      const addKey = (k) => {
        const key = String(k || '');
        if (key && key !== 'inherit' && FONT_STACKS[key] && !keys.includes(key)) keys.push(key);
      };
      addKey(config.theme.fontFamily);
      if (bookState?.el || (config.layout.bookFont && config.layout.bookFont !== 'auto')) {
        const bf = String(config.layout.bookFont || 'auto');
        const bookKey = bf === 'auto' ? String(config.theme.fontFamily || 'epub-serif') : bf;
        addKey((FONT_STACKS[bookKey] && FONT_STACKS[bookKey].css !== 'inherit') ? bookKey : 'epub-serif');
      }
      if (Array.isArray(extraKeys)) extraKeys.forEach(addKey);

      const imports = [];
      const faces = [];
      for (const k of keys) {
        const spec = FONT_STACKS[k];
        if (!spec) continue;
        if (spec.importUrl && !imports.includes(spec.importUrl)) imports.push(spec.importUrl);
        if (spec.fontFace && !faces.includes(spec.fontFace)) faces.push(spec.fontFace);
      }
      // CSS requires @import rules to precede @font-face and selector rules.
      return [
        ...imports.map(u => `@import url('${u}');`),
        ...faces,
      ].join('\n');
    };

    const syncWebFonts = async (extraKeys = []) => {
      if (stopped) return;
      const css = buildWebFontCSS(extraKeys);
      const rdoc = await ensureRootDocument();
      if (rdoc) {
        const existingRoot = css ? await findStyleEl(rdoc, 'webfonts') : null;
        if (css !== lastRootWebFontCss || (css && !existingRoot)) {
          await upsertStyleTag('webfonts', css);
          lastRootWebFontCss = css;
        }
      }
      const pdoc = pluginDoc();
      if (pdoc?.createElement) {
        try {
          let el = pdoc.getElementById?.(PLUGIN_WEBFONT_STYLE_ID) || null;
          if (!css) {
            if (el) el.remove?.();
          } else {
            if (!el) {
              el = pdoc.createElement('style');
              if (el) {
                el.id = PLUGIN_WEBFONT_STYLE_ID;
                const target = pdoc.head || pdoc.body;
                target?.appendChild?.(el);
              }
            }
            if (el && el.textContent !== css) el.textContent = css;
          }
        } catch (_) {}
      }
    };

    // ── 1. LIBRA Floating Bar Widget & Scroll Helpers ──
    const openStudio = async () => {
      try { await sdk.ui.openApp(PLUGIN_ID); } catch (_) {}
    };

    const removeThemeWidget = () => {
      try { unregisterThemeWidget?.(); } catch (_) {}
      unregisterThemeWidget = null;
    };

    let readerTick=null, readerGeneration=0, readerSpeed=4;
    const pauseReading=()=>{readerGeneration++;clearTimeout(readerTick);readerTick=null;};
    const readParagraphs=async seconds=>{
      pauseReading();
      const token=readerGeneration;
      if(!seconds)return false;
      readerSpeed=seconds;
      const doc=rootDoc||await ensureRootDocument().catch(()=>null);
      const nodes=await doc?.querySelectorAll?.('.default-chat-screen .chat-message-container');
      const last=Array.from(nodes||[]).filter(Boolean).at(-1);
      const msg=last||await doc?.querySelector?.('.default-chat-screen .chat-message-container');
      const blocks=Array.from(await msg?.querySelectorAll?.('p,blockquote,li')||[]);
      if(!blocks.length || token!==readerGeneration)return false;
      let index=0;
      const advance=async()=>{
        if(stopped||token!==readerGeneration)return;
        try{await blocks[index++].scrollIntoView({behavior:'smooth',block:'center'});}
        catch{pauseReading();return;}
        if(token===readerGeneration)readerTick=index<blocks.length?setTimeout(advance,seconds*1000):null;
      };
      await advance();
      return true;
    };
    const scrollToLatestTurnStart = async () => {
      const doc = rootDoc || await ensureRootDocument().catch(() => null);
      if (!doc || stopped) return false;
      isApplyingScrollRestore = true;
      try {
        const latestMsg = await doc.querySelector?.('.default-chat-screen .chat-message-container');
        if (latestMsg?.scrollIntoView) {
          await latestMsg.scrollIntoView({ behavior: 'instant', block: 'start' });
          setTimeout(() => { void captureScrollAnchor(); }, 80);
          return true;
        }
      } catch (_) {
      } finally {
        setTimeout(() => { isApplyingScrollRestore = false; }, 60);
      }
      return false;
    };

    const setScrollRefreshMode = async (mode) => {
      const next = normalizeScrollMode(mode);
      config.antiFlicker.scrollMode = next;
      config.antiFlicker.preserveScrollAnchor = next === 'anchor' || next === 'latest-start';
      await saveConfig();
      await syncQuickSettingsToCore();
      await upsertStyleTag('anti-flicker', buildStabilityCSS());
      await syncTopBar();
      if (next === 'anchor' || next === 'latest-start') {
        await captureScrollAnchor();
      }
      return { ok: true, scrollMode: next };
    };

    const cycleScrollRefreshMode = async () => {
      const order = ['anchor', 'latest-start', 'off'];
      const cur = normalizeScrollMode(config.antiFlicker.scrollMode);
      const next = order[(order.indexOf(cur) + 1) % order.length];
      return setScrollRefreshMode(next);
    };

    const setStealthMode = async (mode) => {
      const next = normalizeStealthMode(mode);
      config.stealth.mode = next;
      config.stealth.hideSidebarAvatars = next !== 'off';
      await saveConfig();
      await syncQuickSettingsToCore();
      await applyAll();
      if (typeof syncBookReaderAppearance === 'function') await syncBookReaderAppearance(true);
      return { ok: true, stealth: next };
    };

    const cycleStealthMode = async () => {
      const order = ['off', 'blur', 'hide'];
      const cur = normalizeStealthMode(config.stealth.mode);
      const next = order[(order.indexOf(cur) + 1) % order.length];
      return setStealthMode(next);
    };

    const toggleStealthMode = () => cycleStealthMode();

    const toggleZenMode = async () => {
      config.layout.zenMode = !config.layout.zenMode;
      await saveConfig();
      await syncQuickSettingsToCore();
      await Promise.all([upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS()), syncTopBar()]);
      return { ok: true, zenMode: config.layout.zenMode };
    };

    const scrollModeShortLabel = (m) => {
      if (m === 'latest-start') return '최신 첫줄';
      if (m === 'off') return '스크롤 끔';
      return '턴 고정';
    };
    const scrollModeIcon = (m) => {
      if (m === 'latest-start') return '📖';
      if (m === 'off') return '⏸️';
      return '📌';
    };

    const buildThemeWidgetSpec = () => {
      const preset = PRESETS[config.theme.preset] || PRESETS['ai-gemini'];
      if (stopped || !config.layout.showFloatingTopBar || preset.useNativeDefault) return null;
      const sMode = normalizeStealthMode(config.stealth.mode);
      const stealthOn = sMode !== 'off';
      const stealthText = sMode === 'blur' ? '흐림' : (sMode === 'hide' ? '감춤' : '표시');
      const stealthIcon = sMode === 'blur' ? '🌫️' : (sMode === 'hide' ? '🙈' : '👁️');
      const zenOn = Boolean(config.layout.zenMode);
      const scMode = normalizeScrollMode(config.antiFlicker.scrollMode);
      const scLabel = scrollModeShortLabel(scMode);
      const detailParts = [
        `스텔스 ${stealthText}`,
        `스크롤 ${scLabel}`,
        zenOn ? '집중 ON' : '',
        config.layout.floatingCapsuleInput ? '캡슐 입력창' : '',
      ].filter(Boolean);
      const accent = /^#[0-9a-f]{3,8}$/i.test(String(config.theme.accentColor || '')) ? config.theme.accentColor : '#8ab4f8';
      return {
        id: THEME_WIDGET_ID,
        icon: '🎨',
        title: '테마 스튜디오',
        status: preset.label || config.theme.preset,
        detail: detailParts.join(' · '),
        progress: null,
        accent,
        live: false,
        busy: false,
        order: 30,
        controls: [
          { id: 'stealth', icon: stealthIcon, label: stealthText, active: stealthOn },
          { id: 'scroll-mode', icon: scrollModeIcon(scMode), label: scLabel, active: scMode !== 'off' },
          { id: 'zen', icon: '🧘', label: zenOn ? '집중 ON' : '집중', active: zenOn },
          { id: 'book', icon: '📖', label: '두 쪽 보기' },
          { id: 'studio', icon: '🎨', label: '테마 설정' },
        ],
        onControl: async (controlId) => {
          if (controlId === 'stealth') return toggleStealthMode();
          if (controlId === 'scroll-mode') return cycleScrollRefreshMode();
          if (controlId === 'zen') return toggleZenMode();
          if (controlId === 'book') { await openBookReader(); return { ok: true, closeMenu: true }; }
          if (controlId === 'studio') { await openStudio(); return { ok: true, closeMenu: true }; }
          return { ok: false, reason: 'unknown_control' };
        },
      };
    };

    const syncTopBar = async () => {
      if (stopped || !sdk.isConnected?.()) return;
      const spec = buildThemeWidgetSpec();
      if (!spec) {
        removeThemeWidget();
      } else if (!unregisterThemeWidget) {
        unregisterThemeWidget = sdk.ui.registerDockWidget?.(spec) || null;
      } else {
        sdk.ui.updateDockWidget?.(THEME_WIDGET_ID, spec);
      }
      syncThemeDockButtons();
    };

    // ── 2. Scroll Guard, Keyed Anti-Flicker & Role Stamping Engine ──
    const buildStabilityCSS = () => {
      if (!config.antiFlicker.enabled) return '';
      const fadeRule = config.antiFlicker.smoothFade
        ? '.default-chat-screen .chat-message-container .chattext { transition: opacity 140ms ease-out; }'
        : '';
      const virtRule = config.antiFlicker.offscreenVirtualization
        ? 'content-visibility: auto; contain-intrinsic-size: auto 260px;'
        : '';
      const anchorRule = `
        .default-chat-screen { overflow-anchor: auto; scroll-behavior: auto; }
        .default-chat-screen.risu-chat-pinned { overflow-anchor: none !important; }
      `;
      return `
        ${anchorRule}
        .default-chat-screen .chat-message-container { position: relative; overflow-anchor: auto; contain: layout style; ${virtRule} }
        ${fadeRule}
      `;
    };

    const readActiveChatLight = async (force = false) => {
      const now = Date.now();
      if (!force && now - cachedChatSnap.at < 150) return cachedChatSnap;
      const api = getHostApi();
      try {
        const ci = typeof api?.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex() : 0;
        const chi = typeof api?.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex() : 0;
        if (Number(ci) < 0) {
          cachedChatSnap = { at: now, roomKey: 'none', messages: [] };
          return cachedChatSnap;
        }
        let chatObj = null;
        if (typeof api?.getChatFromIndex === 'function') {
          chatObj = await api.getChatFromIndex(ci, chi);
        } else if (typeof api?.getCharacterFromIndex === 'function') {
          const c = await api.getCharacterFromIndex(ci);
          chatObj = c?.chats?.[Number(chi) || 0] || null;
        } else if (typeof api?.getCharacter === 'function') {
          const c = await api.getCharacter();
          chatObj = c?.chats?.[Number(chi) || 0] || null;
        }
        const messages = Array.isArray(chatObj?.message) ? chatObj.message : [];
        const roomKey = `${ci}:${chi}:${String(chatObj?.id || chatObj?.name || '')}`;
        cachedChatSnap = { at: now, roomKey, messages };
        return cachedChatSnap;
      } catch (_) {
        cachedChatSnap = { at: now, roomKey: 'dom', messages: [] };
        return cachedChatSnap;
      }
    };

    const rememberTurnHeight = (turnKey, h) => {
      if (!turnKey || !(h >= 44)) return;
      if (turnHeightMap.size >= 320 && !turnHeightMap.has(turnKey)) {
        const oldest = turnHeightMap.keys().next().value;
        if (oldest !== undefined) turnHeightMap.delete(oldest);
      }
      turnHeightMap.set(turnKey, Math.round(h));
    };

    // Maps reversed RisuAI `.chat-message-container` elements (containers[0] = newest) to DB turns,
    // and stamps SafeElement-compliant `x-libra-role`, `x-libra-turn`, `x-libra-idx`.
    const syncChatDomMetadata = async (providedContainers = null, forceChatRead = false) => {
      const doc = rootDoc || await ensureRootDocument().catch(() => null);
      if (!doc || stopped) return { containers: [], metas: [], roomKey: 'dom', totalMsgs: 0 };
      const containers = providedContainers || await unwrapArray(await doc.querySelectorAll?.('.default-chat-screen .chat-message-container'));
      const chatSnap = await readActiveChatLight(forceChatRead);
      const messages = chatSnap.messages || [];
      if (!containers.length) {
        return { containers: [], metas: [], roomKey: chatSnap.roomKey, totalMsgs: messages.length };
      }

      const hashes = await Promise.all(containers.map(el => safeGetXAttr(el, 'x-hashed')));
      let loadStart = messages.length - 1;
      if (messages.length > 0 && typeof containers[0]?.querySelector === 'function') {
        let matched = false;
        try {
          matched = Boolean(await containers[0].querySelector(`[data-chat-index="${loadStart}"]`));
        } catch (_) {}
        if (!matched) {
          const upper = messages.length - 1;
          const lower = Math.max(0, upper - 24);
          for (let probe = upper - 1; probe >= lower; probe -= 1) {
            try {
              if (await containers[0].querySelector(`[data-chat-index="${probe}"]`)) {
                loadStart = probe;
                matched = true;
                break;
              }
            } catch (_) { break; }
          }
        }
      }

      const metas = [];
      const stampJobs = [];
      for (let j = 0; j < containers.length; j += 1) {
        const el = containers[j];
        const hash = hashes[j] || '';
        const cached = hash ? hashMetaCache.get(hash) : null;
        const msgIdx = messages.length > 0 ? (loadStart - j) : (containers.length - 1 - j);
        const msg = (msgIdx >= 0 && msgIdx < messages.length) ? messages[msgIdx] : null;
        let role = msg
          ? (String(msg.role || '').toLowerCase() === 'user' ? 'user' : 'char')
          : (cached?.role || '');
        if (!role && typeof el?.querySelector === 'function') {
          try {
            if (await el.querySelector('.risu-aurora-user')) role = 'user';
            else if (await el.querySelector('.risu-aurora-char')) role = 'char';
          } catch (_) {}
        }
        const turnKey = msg?.chatId
          ? `id:${msg.chatId}`
          : (cached?.turnKey || `idx:${msgIdx}`);
        const meta = { turnKey, msgIdx, role: role || 'char', hash };
        metas.push(meta);

        if (!cached || !el._libraStampedHash || el._libraStampedHash !== (hash || turnKey)) {
          el._libraStampedHash = hash || turnKey;
          if (hash) {
            if (hashMetaCache.size >= 400 && !hashMetaCache.has(hash)) {
              const first = hashMetaCache.keys().next().value;
              if (first !== undefined) hashMetaCache.delete(first);
            }
            hashMetaCache.set(hash, meta);
          }
          stampJobs.push(
            safeSetXAttr(el, 'x-libra-turn', turnKey),
            safeSetXAttr(el, 'x-libra-idx', String(msgIdx)),
            safeSetXAttr(el, 'x-libra-role', meta.role)
          );
        }
      }
      // Stamp greeting message (idx = -1, direct child .risu-chat outside .chat-message-container)
      try {
        const greetingEl = await doc.querySelector?.('.default-chat-screen > .risu-chat[data-chat-index="-1"]');
        if (greetingEl && !greetingEl._libraGreetingStamped) {
          greetingEl._libraGreetingStamped = true;
          stampJobs.push(safeSetXAttr(greetingEl, 'x-libra-role', 'char'), safeSetXAttr(greetingEl, 'x-libra-idx', '-1'));
        }
      } catch (_) {}
      if (stampJobs.length) await Promise.all(stampJobs);
      return { containers, metas, roomKey: chatSnap.roomKey, totalMsgs: messages.length || containers.length };
    };

    const detectChatAtBottom = async (screenEl, latestContainer, screenRect = null) => {
      if (!screenEl) return true;
      try {
        if (typeof screenEl.hasClass === 'function' && await screenEl.hasClass('risu-chat-pinned')) {
          return true;
        }
      } catch (_) {}
      if (!latestContainer) return true;
      const sRect = screenRect || await getElRect(screenEl);
      const lRect = await getElRect(latestContainer);
      const threshold = Math.max(40, Number(config.antiFlicker.bottomThresholdPx) || 120);
      return lRect.bottom <= sRect.bottom + threshold;
    };

    const restoreElementAtOffset = async (targetEl, desiredOffsetTop, knownHeight = 0) => {
      if (!targetEl || typeof targetEl.scrollIntoView !== 'function') return false;
      isApplyingScrollRestore = true;
      try {
        let px = Math.round(Number(desiredOffsetTop) || 0);
        if (px < 0) {
          const h = knownHeight > 0 ? knownHeight : await getElHeight(targetEl);
          if (h > 32) px = Math.max(-(h - 24), px);
        }
        await setElStyle(targetEl, 'scrollMarginTop', `${px}px`);
        await targetEl.scrollIntoView({ behavior: 'instant', block: 'start' });
        await setElStyle(targetEl, 'scrollMarginTop', '');
        return true;
      } catch (_) {
        return false;
      } finally {
        setTimeout(() => { isApplyingScrollRestore = false; }, 60);
      }
    };

    const findAnchorContainer = async (doc, containers, metas, targetAnchor) => {
      if (!targetAnchor || !containers.length) return { el: null, idx: -1, meta: null };
      for (let i = 0; i < metas.length; i += 1) {
        if (metas[i].turnKey === targetAnchor.turnKey) return { el: containers[i], idx: i, meta: metas[i] };
      }
      if (targetAnchor.hash) {
        for (let i = 0; i < metas.length; i += 1) {
          if (metas[i].hash && metas[i].hash === targetAnchor.hash) return { el: containers[i], idx: i, meta: metas[i] };
        }
      }
      if (Number.isInteger(targetAnchor.msgIdx)) {
        for (let i = 0; i < metas.length; i += 1) {
          if (metas[i].msgIdx === targetAnchor.msgIdx) return { el: containers[i], idx: i, meta: metas[i] };
        }
      }
      try {
        const direct = await doc.querySelector?.(`.default-chat-screen .chat-message-container[x-libra-turn="${targetAnchor.turnKey}"]`);
        if (direct) return { el: direct, idx: -1, meta: { turnKey: targetAnchor.turnKey, msgIdx: targetAnchor.msgIdx } };
      } catch (_) {}
      return { el: null, idx: -1, meta: null };
    };

    const captureScrollAnchor = async () => {
      if (stopped || isApplyingScrollRestore) return anchorState;
      const doc = rootDoc || await ensureRootDocument().catch(() => null);
      if (!doc) return anchorState;
      try {
        const screenEl = await doc.querySelector?.('.default-chat-screen');
        if (!screenEl) {
          return anchorState;
        }
        const { containers, metas, roomKey, totalMsgs } = await syncChatDomMetadata(null, false);
        if (!containers.length) {
          anchorState = { roomKey, atBottom: true, turnKey: '', msgIdx: -1, hash: '', offsetTop: 0, totalMsgs: 0, capturedAt: Date.now() };
          return anchorState;
        }

        const screenRect = await getElRect(screenEl);
        const rects = await Promise.all(containers.map(el => getElRect(el)));
        for (let i = 0; i < containers.length; i += 1) {
          const h = rects[i].height || (rects[i].bottom - rects[i].top);
          if (h >= 44) rememberTurnHeight(metas[i].turnKey, h);
        }

        const latestRect = rects[0];
        let pinned = false;
        try {
          if (typeof screenEl.hasClass === 'function') pinned = Boolean(await screenEl.hasClass('risu-chat-pinned'));
        } catch (_) {}
        const threshold = Math.max(40, Number(config.antiFlicker.bottomThresholdPx) || 120);
        const atBottom = pinned || (latestRect.bottom <= screenRect.bottom + threshold);

        const readingLineY = screenRect.top + 36;
        let bestIdx = 0;
        let bestScore = Infinity;
        for (let i = 0; i < rects.length; i += 1) {
          const r = rects[i];
          const h = r.height || (r.bottom - r.top);
          if (h < 24 && containers.length > 1) continue;
          if (r.bottom <= screenRect.top + 8 || r.top >= screenRect.bottom - 8) continue;
          const spansReadingLine = r.top <= readingLineY && r.bottom > readingLineY;
          const score = spansReadingLine ? -10000 + Math.abs(readingLineY - r.top) * 0.01 : Math.abs(r.top - readingLineY);
          if (score < bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }

        const chosenMeta = metas[bestIdx] || metas[0];
        const chosenRect = rects[bestIdx] || rects[0];
        anchorState = {
          roomKey,
          atBottom,
          turnKey: chosenMeta.turnKey,
          msgIdx: chosenMeta.msgIdx,
          hash: chosenMeta.hash,
          offsetTop: Math.round(chosenRect.top - screenRect.top),
          totalMsgs,
          capturedAt: Date.now(),
        };
        lastObservedRoomKey = roomKey;
        lastObservedTotalMsgs = totalMsgs;
        lastObservedContainerCount = containers.length;
        lastObservedTopHash = metas[0]?.hash || metas[0]?.turnKey || '';
        return anchorState;
      } catch (_) {
        return anchorState;
      }
    };

    const releaseMessageHeightLocks = async () => {
      isLockActive = false;
      lockReleaseTimer = null;
      const toUnlock = lockedEls.splice(0);
      const doc = rootDoc;
      if (!doc) return;
      try {
        if (toUnlock.length) {
          await Promise.all(toUnlock.map(el => setElStyle(el, 'minHeight', '')));
        }
        const scMode = normalizeScrollMode(config.antiFlicker.scrollMode);
        if (scMode === 'off' || !anchorState) return;
        const screenEl = await doc.querySelector?.('.default-chat-screen');
        if (!screenEl) return;
        if (!anchorState.atBottom && anchorState.turnKey) {
          const { containers, metas, roomKey } = await syncChatDomMetadata(null, false);
          if (roomKey !== anchorState.roomKey) return;
          const found = await findAnchorContainer(doc, containers, metas, anchorState);
          if (found.el) {
            const screenRect = await getElRect(screenEl);
            const curRect = await getElRect(found.el);
            if (Math.abs((curRect.top - screenRect.top) - anchorState.offsetTop) > 6) {
              await restoreElementAtOffset(found.el, anchorState.offsetTop);
            }
          }
        }
      } catch (_) {}
    };

    const armLockReleaseTimer = () => {
      isLockActive = true;
      if (lockReleaseTimer) clearTimeout(lockReleaseTimer);
      const lockDuration = Math.max(300, Math.min(3000, Number(config.antiFlicker.lockMs) || 850));
      lockReleaseTimer = setTimeout(() => { void releaseMessageHeightLocks(); }, lockDuration);
    };

    const snapshotAndLockMessageHeights = async () => {
      if (!config.antiFlicker.enabled || !rootDoc || stopped) return;
      const now = Date.now();
      if (now - lastSnapshotAt < 280) return;
      lastSnapshotAt = now;
      try {
        await captureScrollAnchor();
        const { containers, metas } = await syncChatDomMetadata(null, false);
        if (!containers.length) return;
        const sampleCount = Math.min(containers.length, 14);
        const sliceEls = containers.slice(0, sampleCount);
        const measured = await Promise.all(sliceEls.map(el => getElHeight(el)));
        const writeJobs = [];
        for (let i = 0; i < sliceEls.length; i += 1) {
          const turnKey = metas[i].turnKey;
          const h = measured[i] >= 44 ? measured[i] : (turnHeightMap.get(turnKey) || 0);
          if (h >= 48) {
            rememberTurnHeight(turnKey, h);
            writeJobs.push(setElStyle(sliceEls[i], 'minHeight', `${h}px`));
            if (!lockedEls.includes(sliceEls[i])) lockedEls.push(sliceEls[i]);
          }
        }
        if (writeJobs.length) {
          await Promise.all(writeJobs);
          armLockReleaseTimer();
        }
      } catch (_) {}
    };

    const handleChatDomRefresh = async () => {
      if (stopped || !rootDoc) return { ok: false, reason: 'no_dom' };
      try {
        const screenEl = await rootDoc.querySelector?.('.default-chat-screen');
        if (!screenEl) return { ok: false, reason: 'no_chat_screen' };
        const { containers, metas, roomKey, totalMsgs } = await syncChatDomMetadata(null, true);
        if (!containers.length) return { ok: true, action: 'empty' };

        const roomChanged = Boolean(lastObservedRoomKey && roomKey !== lastObservedRoomKey);
        const prevTotal = lastObservedTotalMsgs;
        const prevContainerCount = lastObservedContainerCount;
        const prevTopHash = lastObservedTopHash;
        const curTopHash = metas[0]?.hash || metas[0]?.turnKey || '';
        const newTurnAdded = !roomChanged && prevTotal > 0 && totalMsgs > prevTotal;
        const onlyHistoryLoadedAbove = !roomChanged
          && !newTurnAdded
          && prevContainerCount > 0
          && containers.length > prevContainerCount
          && Boolean(prevTopHash)
          && curTopHash === prevTopHash
          && !(anchorState && anchorState.atBottom);

        lastObservedRoomKey = roomKey;
        lastObservedTotalMsgs = totalMsgs;
        lastObservedContainerCount = containers.length;
        lastObservedTopHash = curTopHash;

        if (roomChanged) {
          anchorState = null;
          await captureScrollAnchor();
          return { ok: true, action: 'room-reset' };
        }

        // 1) Re-apply keyed height locks to newly recreated turn containers whose async markdown hasn't expanded yet
        if (config.antiFlicker.enabled) {
          const checkSlice = containers.slice(0, Math.min(containers.length, 16));
          const curHeights = await Promise.all(checkSlice.map(el => getElHeight(el)));
          const lockJobs = [];
          for (let i = 0; i < checkSlice.length; i += 1) {
            const tk = metas[i].turnKey;
            const curH = curHeights[i];
            if (curH >= 48) {
              rememberTurnHeight(tk, curH);
            } else {
              const savedH = turnHeightMap.get(tk) || 0;
              if (savedH >= 48) {
                lockJobs.push(setElStyle(checkSlice[i], 'minHeight', `${savedH}px`));
                if (!lockedEls.includes(checkSlice[i])) lockedEls.push(checkSlice[i]);
              }
            }
          }
          if (lockJobs.length) {
            await Promise.all(lockJobs);
            armLockReleaseTimer();
          }
        }

        // 2) Enforce configured scroll mode so refresh never jumps to an unrelated turn
        const scMode = normalizeScrollMode(config.antiFlicker.scrollMode);
        if (scMode === 'off') return { ok: true, action: 'off' };

        if (scMode === 'latest-start' && newTurnAdded) {
          await scrollToLatestTurnStart();
          return { ok: true, action: 'latest-start' };
        }

        if (!anchorState || anchorState.roomKey !== roomKey) {
          await captureScrollAnchor();
          return { ok: true, action: 'captured-initial' };
        }

        if (anchorState.turnKey) {
          const found = await findAnchorContainer(rootDoc, containers, metas, anchorState);
          if (found.el) {
            const savedH = turnHeightMap.get(found.meta?.turnKey || anchorState.turnKey) || 0;
            if (config.antiFlicker.enabled && savedH >= 48) {
              const curAnchorH = await getElHeight(found.el);
              if (curAnchorH < 48) {
                await setElStyle(found.el, 'minHeight', `${savedH}px`);
                if (!lockedEls.includes(found.el)) lockedEls.push(found.el);
                armLockReleaseTimer();
              }
            }
            const screenRect = await getElRect(screenEl);
            const curRect = await getElRect(found.el);
            const drift = (curRect.top - screenRect.top) - anchorState.offsetTop;
            if (Math.abs(drift) > 6) {
              await restoreElementAtOffset(found.el, anchorState.offsetTop, savedH);
              return { ok: true, action: 'restored-anchor', turnKey: anchorState.turnKey, offsetTop: anchorState.offsetTop };
            }
            return { ok: true, action: 'anchor-stable', turnKey: anchorState.turnKey };
          }
        }
        return { ok: true, action: 'noop' };
      } catch (_) {
        return { ok: false, reason: 'refresh_error' };
      }
    };

    const scheduleChatDomRefresh = () => {
      if (stopped || refreshDebounceTimer) return;
      refreshDebounceTimer = setTimeout(() => {
        refreshDebounceTimer = null;
        void handleChatDomRefresh();
      }, 32);
    };

    const scheduleCaptureScrollAnchor = () => {
      if (stopped || isApplyingScrollRestore) return;
      if (scrollCaptureTimer) clearTimeout(scrollCaptureTimer);
      scrollCaptureTimer = setTimeout(() => {
        scrollCaptureTimer = null;
        if (!isLockActive && !isApplyingScrollRestore) void captureScrollAnchor();
      }, 95);
    };

    const collectHostStyleTextList = async (doc) => {
      let styleEls = await unwrapArray(await doc.querySelectorAll?.('style'));
      if (!styleEls.length) {
        const [headEl, bodyEl] = await Promise.all([
          doc.querySelector?.('head') || Promise.resolve(doc.head),
          doc.querySelector?.('body') || Promise.resolve(doc.body),
        ]);
        const kids = [
          ...(await unwrapArray(headEl?.children)),
          ...(await unwrapArray(bodyEl?.children)),
        ];
        styleEls = kids.filter(el => String(el?.tagName || '').toUpperCase() === 'STYLE');
      }
      const texts = [];
      for (const el of styleEls) {
        try {
          const ownAttr = await safeGetXAttr(el, STYLE_ATTR);
          const dockAttr = await safeGetXAttr(el, 'x-libra-book-dock');
          if (ownAttr || dockAttr) continue;
          const raw = await getElText(el);
          if (raw && String(raw).trim()) texts.push(String(raw));
        } catch (_) {}
      }
      return texts;
    };

    const scanAndSyncDynamicStealthCSS = async () => {
      if (stopped) return '';
      const mode = normalizeStealthMode(config.stealth.mode);
      const doc = rootDoc || await ensureRootDocument().catch(() => null);
      if (!doc || mode === 'off') {
        lastDynamicStealthCss = '';
        await upsertStyleTag('stealth-dynamic', '');
        return '';
      }
      const scannedSelectors = [];
      const seen = new Set();
      if (config.stealth.scanBotStyles !== false) {
        const sheets = await collectHostStyleTextList(doc);
        for (const cssText of sheets) {
          for (const sel of extractAssetSelectorsFromCss(cssText)) {
            if (!seen.has(sel)) { seen.add(sel); scannedSelectors.push(sel); }
            if (scannedSelectors.length >= 160) break;
          }
          if (scannedSelectors.length >= 160) break;
        }
      }
      const customSelectors = parseCustomStealthSelectors(config.stealth.customSelectors);
      if (!scannedSelectors.length && !customSelectors.length) {
        lastDynamicStealthCss = '';
        await upsertStyleTag('stealth-dynamic', '');
        return '';
      }
      let dynCss = '';
      if (mode === 'hide') {
        const nonPseudo = scannedSelectors.filter(s => !/::?(?:before|after|backdrop)$/i.test(s));
        const pseudoOnly = scannedSelectors.filter(s => /::?(?:before|after|backdrop)$/i.test(s));
        if (scannedSelectors.length) {
          dynCss += `${scannedSelectors.join(',\n')} { background-image: none !important; }\n`;
        }
        if (pseudoOnly.length) {
          dynCss += `${pseudoOnly.join(',\n')} { display: none !important; background-image: none !important; }\n`;
        }
        if (nonPseudo.length) {
          dynCss += `${nonPseudo.map(s => `${s}:empty`).join(',\n')} { display: none !important; min-height: 0 !important; height: 0 !important; padding: 0 !important; margin: 0 !important; }\n`;
        }
        if (customSelectors.length) {
          dynCss += `${customSelectors.join(',\n')} { display: none !important; background-image: none !important; }\n`;
        }
      } else if (mode === 'blur') {
        const allTargets = [...new Set([...scannedSelectors, ...customSelectors].map(s => s.replace(/::?(?:before|after|backdrop)$/i, '').trim()).filter(Boolean))];
        if (allTargets.length) {
          dynCss += `${allTargets.join(',\n')} { filter: blur(22px) brightness(0.72) !important; -webkit-filter: blur(22px) brightness(0.72) !important; }\n`;
          if (config.stealth.hoverReveal !== false) {
            dynCss += `${allTargets.map(s => `${s}:hover`).join(',\n')} { filter: none !important; -webkit-filter: none !important; }\n`;
          }
        }
      }
      if (dynCss === lastDynamicStealthCss && Boolean(dynCss) === styleElCache.has('stealth-dynamic')) {
        return dynCss;
      }
      lastDynamicStealthCss = dynCss;
      await upsertStyleTag('stealth-dynamic', dynCss);
      return dynCss;
    };

    const scheduleStealthScan = () => {
      if (stopped || normalizeStealthMode(config.stealth.mode) === 'off') return;
      if (stealthScanTimer) clearTimeout(stealthScanTimer);
      stealthScanTimer = setTimeout(() => {
        stealthScanTimer = null;
        void scanAndSyncDynamicStealthCSS();
      }, 450);
    };

    const syncHostHotkeys = async () => {
      if (hotkeyEventRec) {
        await unbindDomEvent(hotkeyEventRec);
        hotkeyEventRec = null;
      }
      if (stopped || !rootDoc || !config.layout.enableHotkeys) return;
      hotkeyEventRec = await bindDomEvent(rootDoc, 'keydown', (ev) => {
        if (stopped || !config.layout.enableHotkeys) return;
        if (!ev?.altKey || !ev?.shiftKey || ev?.ctrlKey || ev?.metaKey || ev?.repeat) return;
        const code = String(ev?.code || '').toLowerCase();
        const key = String(ev?.key || '').toLowerCase();
        if (code === 'keys' || key === 's') {
          void cycleStealthMode();
        } else if (code === 'keyb' || key === 'b') {
          void scrollToLatestTurnStart();
        } else if (code === 'keyz' || key === 'z') {
          void toggleZenMode();
        }
      });
    };

    const setupAntiFlickerEngine = async () => {
      if (stopped) return;
      await upsertStyleTag('anti-flicker', buildStabilityCSS());
      if (!rootDoc) return;

      while (boundDomEvents.length) {
        await unbindDomEvent(boundDomEvents.pop());
      }
      if (mutationObserver && typeof mutationObserver.disconnect === 'function') {
        try { await mutationObserver.disconnect(); } catch (_) {}
        mutationObserver = null;
      }
      if (stealthObserver && typeof stealthObserver.disconnect === 'function') {
        try { await stealthObserver.disconnect(); } catch (_) {}
        stealthObserver = null;
      }
      await syncHostHotkeys();

      const api = getHostApi();
      if (normalizeStealthMode(config.stealth.mode) !== 'off' && config.stealth.scanBotStyles !== false && typeof api?.createMutationObserver === 'function') {
        try {
          stealthObserver = await api.createMutationObserver(() => {
            scheduleStealthScan();
          });
          const headEl = (await rootDoc.querySelector?.('head')) || rootDoc.head;
          if (headEl && stealthObserver?.observe) {
            await stealthObserver.observe(headEl, { childList: true, subtree: false });
          }
        } catch (_) {}
      }

      const scMode = normalizeScrollMode(config.antiFlicker.scrollMode);
      const needScrollTracking = config.antiFlicker.enabled || scMode !== 'off' || config.layout.distinctUserBubble;
      if (!needScrollTracking) return;

      // Capture scroll anchor on scroll / scrollend (capture:true catches inner .default-chat-screen scroll on Document)
      const sRec = await bindDomEvent(rootDoc, 'scroll', () => {
        scheduleCaptureScrollAnchor();
      }, { capture: true, passive: true });
      if (sRec) boundDomEvents.push(sRec);
      const seRec = await bindDomEvent(rootDoc, 'scrollend', () => {
        if (!isLockActive && !isApplyingScrollRestore) void captureScrollAnchor();
      }, { capture: true, passive: true });
      if (seRec) boundDomEvents.push(seRec);

      if (typeof api?.createMutationObserver === 'function') {
        try {
          mutationObserver = await api.createMutationObserver(() => {
            scheduleChatDomRefresh();
            if (normalizeStealthMode(config.stealth.mode) !== 'off') scheduleStealthScan();
          });
          // Observe with subtree:true so Chats.svelte's nested <div class="flex flex-col-reverse"> swaps are caught!
          const targetEl = (await rootDoc.querySelector?.('.default-chat-screen')) || (await rootDoc.querySelector?.('body')) || rootDoc.body;
          if (targetEl && mutationObserver?.observe) {
            await mutationObserver.observe(targetEl, { childList: true, subtree: true });
          }
        } catch (_) {}
      }

      void captureScrollAnchor();
    };

    // ── 3. Layout + Stealth + Theme CSS Engine ──
    const buildLayoutAndThemeCSS = () => {
      const t = config.theme;
      const l = config.layout;
      const s = config.stealth;
      const preset = PRESETS[t.preset] || PRESETS['ai-gemini'];
      const stealthMode = normalizeStealthMode(s.mode);
      const fontSpec = FONT_STACKS[t.fontFamily] || FONT_STACKS.inherit;
      const fontStack = fontSpec.css;
      if (preset.useNativeDefault && fontStack === 'inherit' && !String(t.customCSS || '').trim() && !l.zenMode && !l.sidebarRight && stealthMode === 'off' && l.assetFit !== 'compact'
        && !normalizeHexColor(t.bgColor, '') && !normalizeHexColor(t.panelColor, '') && !normalizeHexColor(t.borderColor, '')
        && !normalizeHexColor(t.textColor, '') && !normalizeHexColor(t.subColor, '') && !normalizeHexColor(t.userBubbleColor, '')
        && !normalizeHexColor(t.inputBgColor, '') && !normalizeHexColor(t.inputBorderColor, '') && !normalizeHexColor(t.dividerColor, '')
        && !(Number(t.surfaceAlpha) > 0)) {
        return '';
      }

      const isLight = preset.scheme?.type === 'light';
      const bgOverride = normalizeHexColor(t.bgColor, '');
      const panelOverride = normalizeHexColor(t.panelColor, '');
      const borderOverride = normalizeHexColor(t.borderColor, '');
      const textOverride = normalizeHexColor(t.textColor, '');
      const subOverride = normalizeHexColor(t.subColor, '');
      const userBubbleOverride = normalizeHexColor(t.userBubbleColor, '');
      const inputBgOverride = normalizeHexColor(t.inputBgColor, '');
      const inputBorderOverride = normalizeHexColor(t.inputBorderColor, '');
      const dividerOverride = normalizeHexColor(t.dividerColor, '');
      const rgb = panelOverride ? hexToRgbCsv(panelOverride, preset.cardBgRgb || '20, 27, 46') : (preset.cardBgRgb || '20, 27, 46');
      const alpha = Math.max(0, Math.min(1, Number(t.surfaceAlpha)));
      const radius = Math.max(0, Math.min(28, Number(t.bubbleRadius)));
      const maxWidth = Math.max(560, Math.min(1200, Number(t.chatMaxWidth) || 780));
      const fontSize = Math.max(12, Math.min(22, Number(t.fontSize) || 15));
      const lineHeight = Math.max(1.2, Math.min(2.4, Number(t.lineHeight) || 1.75));
      const rawWeight = [400, 450, 500, 600].includes(Number(t.fontWeight)) ? Number(t.fontWeight) : 400;
      const fontWeight = fontSpec.singleWeight ? 400 : rawWeight;
      const accent = normalizeHexColor(t.accentColor, preset.defaults?.accentColor || '#8ab4f8');
      const quote1Col = normalizeHexColor(t.quoteColor, preset.textTheme?.FontColorQuote1 || '#a8c7fa');
      const quote2Col = normalizeHexColor(t.quote2Color, preset.textTheme?.FontColorQuote2 || quote1Col);
      const italicCol = normalizeHexColor(t.italicColor, preset.textTheme?.FontColorItalic || (isLight ? '#57544d' : '#b8c0cf'));
      const boldCol = preset.textTheme?.FontColorBold || (isLight ? '#0f0e0d' : '#ffffff');
      const stdCol = textOverride || preset.textTheme?.FontColorStandard || preset.scheme?.textcolor || (isLight ? '#1a1918' : '#e3e3e3');
      const subCol = subOverride || preset.scheme?.textcolor2 || (isLight ? '#6b6860' : '#9aa0a6');
      const borderCol = borderOverride || preset.borderColor || (isLight ? 'rgba(26, 25, 24, 0.12)' : 'rgba(255, 255, 255, 0.10)');
      const dividerCol = dividerOverride || preset.dividerColor || (isLight ? 'rgba(26, 25, 24, 0.08)' : 'rgba(255, 255, 255, 0.06)');
      const userBubbleBg = userBubbleOverride || preset.userBubbleBg || preset.scheme?.selected || `rgba(${rgb}, 0.94)`;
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
        const inBg = inputBgOverride || preset.inputBg || `rgba(${rgb}, 0.94)`;
        const inBorder = inputBorderOverride || preset.inputBorder || borderCol;
        const capsuleRadius = Math.max(radius, 22);
        const sendFg = isLight ? '#ffffff' : '#111318';
        css += `
          .default-chat-screen > .risu-chat-input-bar,
          .default-chat-screen > div:first-child {
            max-width: ${maxWidth}px !important;
            width: calc(100% - 28px) !important;
            margin: 10px auto 16px auto !important;
            padding: 6px 8px !important;
            background-color: ${inBg} !important;
            border: 1px solid ${inBorder} !important;
            border-radius: ${capsuleRadius}px !important;
            align-items: center !important;
            gap: 4px !important;
            box-shadow: ${isLight ? '0 8px 24px rgba(20, 18, 14, 0.08)' : '0 10px 28px rgba(0, 0, 0, 0.34)'} !important;
          }
          .default-chat-screen > .risu-chat-input-bar.sticky {
            bottom: 10px !important;
          }
          .default-chat-screen > .risu-chat-input-bar:focus-within,
          .default-chat-screen > div:first-child:focus-within {
            border-color: ${accent} !important;
          }
          .default-chat-screen > .risu-chat-input-bar .text-input-area,
          .default-chat-screen > div:first-child .text-input-area {
            border: none !important;
            background: transparent !important;
            margin-left: 6px !important;
            padding: 8px 10px !important;
            font-size: 15px !important;
            line-height: 1.55 !important;
            box-shadow: none !important;
          }
          .default-chat-screen > .risu-chat-input-bar > button,
          .default-chat-screen > .risu-chat-input-bar > div:not(.risu-chat-menu) {
            border: none !important;
            border-radius: 999px !important;
            margin-right: 0 !important;
            background-color: transparent !important;
          }
          .default-chat-screen > .risu-chat-input-bar > button:hover,
          .default-chat-screen > .risu-chat-input-bar > div:not(.risu-chat-menu):hover {
            background-color: ${accent}22 !important;
            color: ${stdCol} !important;
          }
          .default-chat-screen > .risu-chat-input-bar > .button-icon-send {
            background-color: ${accent} !important;
            color: ${sendFg} !important;
          }
          .default-chat-screen > .risu-chat-input-bar > .button-icon-send:hover {
            opacity: 0.9 !important;
          }
        `;
      }

      if (l.hoverActionsOnly) {
        css += `
          @media (hover: hover) {
            .default-chat-screen .risu-chat .chat-width > .grow.flex.items-center.justify-end,
            .default-chat-screen .risu-chat .risu-aurora-tools,
            .default-chat-screen .risu-chat .button-icon-tray,
            .default-chat-screen .risu-chat button.text-textcolor2 {
              opacity: 0.14;
            }
            .default-chat-screen .chat-message-container:first-of-type .risu-chat .chat-width > .grow.flex.items-center.justify-end,
            .default-chat-screen .chat-message-container:first-of-type .risu-chat .risu-aurora-tools {
              opacity: 0.46;
            }
            .default-chat-screen .risu-chat:hover .chat-width > .grow.flex.items-center.justify-end,
            .default-chat-screen .risu-chat:focus-within .chat-width > .grow.flex.items-center.justify-end,
            .default-chat-screen .risu-chat:hover .risu-aurora-tools,
            .default-chat-screen .risu-chat:hover .button-icon-tray,
            .default-chat-screen .risu-chat:hover button.text-textcolor2 {
              opacity: 1;
            }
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

      const scrollBg = bgOverride || ((preset.bgGradient && !/gradient\(/i.test(preset.bgGradient))
        ? preset.bgGradient
        : (preset.scheme?.bgcolor || preset.bgGradient || ''));
      if (scrollBg) {
        css += `.default-chat-screen { background-color: ${scrollBg} !important; background-image: none !important; }\n`;
      }
      if (!preset.useNativeDefault) {
        const virtCss = config.antiFlicker.offscreenVirtualization
          ? ' content-visibility: auto; contain-intrinsic-size: auto 260px;'
          : '';
        css += `.default-chat-screen .chat-message-container { position: relative; contain: layout style;${virtCss} }\n`;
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
            padding: 18px 22px !important;
            max-width: ${maxWidth}px !important;
            width: 100% !important;
          }
        `;
        if (l.distinctUserBubble) {
          css += `
            .default-chat-screen .chat-message-container[x-libra-role="user"] .risu-chat {
              background-color: ${userBubbleBg} !important;
              border: 1px solid ${borderCol} !important;
              border-radius: ${Math.max(16, radius)}px !important;
              margin: 10px auto !important;
              padding: 14px 20px !important;
              width: calc(100% - 24px) !important;
            }
            html.risu-aurora .default-chat-screen .risu-aurora-user .risu-aurora-bubble {
              background-color: ${userBubbleBg} !important;
              border: 1px solid ${borderCol} !important;
            }
          `;
        }
      } else if (isEpub) {
        const epubBg = alpha >= 0.94 ? `rgb(${rgb})` : `rgba(${rgb}, ${Math.max(alpha, 0.94)})`;
        css += `
          .default-chat-screen .risu-chat {
            background: ${epubBg} !important;
            border-left: 1px solid ${borderCol} !important;
            border-right: 1px solid ${borderCol} !important;
            border-bottom: 1px solid ${dividerCol} !important;
            border-radius: 0 !important;
            margin: 0 auto !important;
            padding: 22px 42px !important;
            max-width: ${maxWidth}px !important;
            width: calc(100% - 24px) !important;
          }
          @media (max-width: 640px) {
            .default-chat-screen .risu-chat { padding: 18px 20px !important; width: 100% !important; }
          }
        `;
        if (l.distinctUserBubble) {
          css += `
            .default-chat-screen .chat-message-container[x-libra-role="user"] .risu-chat {
              background-color: ${userBubbleBg} !important;
              border-left: 3px solid ${accent} !important;
            }
          `;
        }
      } else if (t.bubbleStyle === 'glass') {
        const glassAlpha = alpha > 0 ? Math.max(0.72, Math.min(0.95, alpha)) : 0.86;
        const topEdge = isLight ? 'rgba(255, 255, 255, 0.65)' : `${accent}52`;
        css += `
          .default-chat-screen .risu-chat {
            background-color: rgba(${rgb}, ${glassAlpha}) !important;
            border: 1px solid ${borderCol} !important;
            border-top-color: ${topEdge} !important;
            border-radius: ${radius}px !important;
            margin: 11px auto !important;
            padding: 18px 24px !important;
            max-width: ${maxWidth}px !important;
            width: calc(100% - 24px) !important;
          }
        `;
        if (l.distinctUserBubble) {
          css += `
            .default-chat-screen .chat-message-container[x-libra-role="user"] .risu-chat {
              background-color: ${userBubbleBg} !important;
              border-color: ${accent}48 !important;
            }
          `;
        }
      } else if (t.bubbleStyle === 'card') {
        const cardAlpha = alpha > 0 ? Math.max(0.88, alpha) : 0.96;
        css += `
          .default-chat-screen .risu-chat {
            background-color: rgba(${rgb}, ${cardAlpha}) !important;
            border: 1px solid ${borderCol} !important;
            border-radius: ${radius}px !important;
            margin: 12px auto !important;
            padding: 19px 24px !important;
            max-width: ${maxWidth}px !important;
            width: calc(100% - 24px) !important;
          }
        `;
        if (l.distinctUserBubble) {
          css += `
            .default-chat-screen .chat-message-container[x-libra-role="user"] .risu-chat {
              background-color: ${userBubbleBg} !important;
              border-left: 3px solid ${accent} !important;
            }
          `;
        }
      } else if (t.bubbleStyle === 'flat') {
        const flatAlpha = alpha > 0.05 ? alpha : 0.72;
        css += `
          .default-chat-screen .risu-chat {
            background-color: rgba(${rgb}, ${flatAlpha}) !important;
            border: 1px solid ${dividerCol} !important;
            border-left: 3px solid ${accent} !important;
            border-radius: ${radius}px !important;
            margin: 8px auto !important;
            padding: 15px 22px !important;
            max-width: ${maxWidth}px !important;
            width: calc(100% - 24px) !important;
          }
        `;
        if (l.distinctUserBubble) {
          css += `
            .default-chat-screen .chat-message-container[x-libra-role="user"] .risu-chat {
              background-color: ${userBubbleBg} !important;
              border-left-color: ${quote1Col} !important;
            }
          `;
        }
      }

      if (l.compactHeaders) {
        css += `
          .default-chat-screen .risu-chat .chat-width.text-xl,
          .default-chat-screen .risu-chat .risu-aurora-name {
            font-size: 0.85rem !important;
            font-weight: 600 !important;
            letter-spacing: -0.01em;
            opacity: 0.78;
            margin-bottom: 4px !important;
          }
        `;
      }

      if (fontStack !== 'inherit') {
        css += `
          .default-chat-screen,
          .risu-chat,
          .chat-message-container {
            --risu-font-family: ${fontStack};
          }
          body .default-chat-screen .chattext,
          body .risu-chat .chattext,
          body .chat-message-container .chattext,
          body .chattext {
            font-family: ${fontStack} !important;
          }
          body .chattext :where(p, div, span, blockquote, li, em, strong, b, a, h1, h2, h3, h4, h5, h6, td, th, label, mark):not(.material-icons) {
            font-family: inherit !important;
          }
        `;
      }

      if (!preset.useNativeDefault) {
        const fontRule = fontStack !== 'inherit' ? `font-family: ${fontStack} !important;` : '';
        const synthRule = fontSpec.singleWeight ? 'font-synthesis-weight: none;' : '';
        const justifyRule = t.justifyText ? 'text-align: justify; text-justify: inter-word;' : '';
        const customLs = Number.isFinite(Number(t.letterSpacingEm)) ? Number(t.letterSpacingEm) : (isEpub ? -0.015 : -0.01);
        const autoPGap = isEpub ? 0.92 : isChatbot ? 0.74 : 0.6;
        const pGapVal = Number(t.paragraphGapEm) > 0 ? Number(t.paragraphGapEm) : autoPGap;
        const codeBg = isLight ? 'rgba(26, 25, 24, 0.06)' : 'rgba(255, 255, 255, 0.07)';
        const italicStyleRule = t.cleanKoreanItalic
          ? `font-style: normal !important; color: ${italicCol} !important;`
          : `color: ${italicCol} !important;`;
        const quoteWeightRule = (t.dialogueEmphasis && !fontSpec.singleWeight)
          ? `font-weight: ${Math.min(600, fontWeight >= 500 ? 600 : 500)};`
          : '';
        const strongWeight = fontSpec.singleWeight ? 600 : 700;

        css += `
          .default-chat-screen {
            --FontColorStandard: ${stdCol};
            --FontColorBold: ${boldCol};
            --FontColorItalic: ${italicCol};
            --FontColorQuote1: ${quote1Col};
            --FontColorQuote2: ${quote2Col};
          }
          .default-chat-screen .chattext {
            ${fontRule}
            ${synthRule}
            font-size: ${fontSize}px !important;
            font-weight: ${fontWeight};
            line-height: ${lineHeight} !important;
            letter-spacing: ${customLs}em;
            word-break: keep-all;
            line-break: strict;
            text-wrap: pretty;
            font-kerning: normal;
            overflow-wrap: break-word;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            color: ${stdCol};
            --tw-prose-body: ${stdCol};
            --tw-prose-headings: ${boldCol};
            --tw-prose-bold: ${boldCol};
            --tw-prose-quotes: ${italicCol};
            --tw-prose-quote-borders: ${accent};
            --tw-prose-bullets: ${subCol};
            --tw-prose-counters: ${subCol};
            --tw-prose-hr: ${dividerCol};
            --tw-prose-th-borders: ${borderCol};
            --tw-prose-td-borders: ${dividerCol};
            --tw-prose-code: ${quote1Col};
            --tw-prose-pre-bg: ${codeBg};
            --tw-prose-pre-code: ${stdCol};
          }
          .default-chat-screen .chattext p {
            margin-top: ${pGapVal}em;
            margin-bottom: ${pGapVal}em;
            color: ${stdCol};
            ${justifyRule}
          }
          .default-chat-screen .chattext p:first-child {
            margin-top: 0.2em;
          }
          .default-chat-screen .chattext p:last-child {
            margin-bottom: 0.2em;
          }
          .default-chat-screen .chattext :is(li, td, th) {
            color: ${stdCol};
            line-height: ${lineHeight};
          }
          .default-chat-screen .chattext :is(strong, b) {
            color: ${boldCol};
            font-weight: ${strongWeight};
          }
          .default-chat-screen .chattext :is(em, i) {
            ${italicStyleRule}
          }
          .default-chat-screen .chattext mark[risu-mark="quote1"] {
            background-color: transparent;
            color: ${quote1Col} !important;
            ${quoteWeightRule}
          }
          .default-chat-screen .chattext mark[risu-mark="quote2"] {
            background-color: transparent;
            color: ${quote2Col} !important;
          }
          .default-chat-screen .chattext blockquote {
            border-left: 3px solid ${accent} !important;
            background-color: ${codeBg};
            padding: 0.55em 1em;
            margin: ${pGapVal}em 0;
            border-radius: 0 8px 8px 0;
            color: ${italicCol};
            font-style: normal;
          }
          .default-chat-screen .chattext hr {
            border: 0;
            border-top: 1px solid ${dividerCol};
            margin: 1.15em 0;
          }
          .default-chat-screen .chattext :not(pre) > code {
            background-color: ${codeBg};
            color: ${quote1Col};
            padding: 0.14em 0.42em;
            border-radius: 6px;
            font-size: 0.9em;
          }
          .default-chat-screen .chattext pre {
            background-color: ${codeBg};
            border: 1px solid ${borderCol};
            border-radius: 10px;
            padding: 0.85em 1.05em;
          }
        `;
        if (t.paragraphIndent) {
          css += `
            .default-chat-screen .chattext p + p {
              text-indent: 1em;
            }
          `;
        }
        if (t.justifyText) {
          css += `
            @media (max-width: 540px) {
              .default-chat-screen .chattext p { text-align: left; }
            }
          `;
        }
      }

      if (stealthMode !== 'off') {
        const ownEx = ':not([x-libra-book-dock]):not([x-libra-book-dock] *)';
        const mediaSel = [
          '.default-chat-screen .risu-chat :is(img, video, picture, canvas, figure, object, embed, iframe, svg:has(image))',
          '.default-chat-screen .chattext :is(img, video, picture, canvas, figure, object, embed, iframe)',
          '.default-chat-screen .root-loaded-image',
          '.default-chat-screen :is(.image-container, .x-risu-image-container, .x-risu-img, .x-risu-image, .x-risu-cg, .x-risu-illust, .x-risu-portrait, .x-risu-sprite, .x-risu-standing, .inlay-img, .risu-inlay, .am-illustration-projection, .x-risu-am-illustration-projection, .x-risu-am-illustration-slot, .am-generated-image, .x-risu-am-generated-image, .am-image, .x-risu-am-image, [class*="image-container" i])',
        ].join(',\n          ');
        const inlineBgSel = '.default-chat-screen :is([style*="background-image"], [style*="url("], [style*="data:image"], [style*="blob:"], [style*="/api/asset"])';
        const wallSel = [
          `.default-chat-screen ~ div${ownEx} :is(img, video, picture, canvas, [style*="background-image"], [style*="url("])`,
          `.default-chat-screen + div${ownEx} :is(img, video, picture, canvas, [style*="background-image"], [style*="url("])`,
          `main > div > .bg-cover[style*="url("]${ownEx}`,
          `main > div > [style*="background-image"]${ownEx}`,
          `main > div > [style*="url("]${ownEx}`,
        ].join(',\n          ');

        if (stealthMode === 'blur') {
          css += `
            ${mediaSel},
            ${inlineBgSel},
            ${wallSel},
            .rs-sidebar :is(img, [style*="background-image"], [style*="url("]) {
              filter: blur(22px) brightness(0.72) !important;
              -webkit-filter: blur(22px) brightness(0.72) !important;
            }
          `;
          if (s.hoverReveal !== false) {
            css += `
              .default-chat-screen .risu-chat :is(img, video, picture, canvas, figure, .image-container, .x-risu-image-container, [style*="background-image"], [style*="url("]):hover,
              ${wallSel.split(',\n          ').map(x => `${x}:hover`).join(',\n              ')},
              .rs-sidebar :is(img, [style*="background-image"], [style*="url("]):hover {
                filter: none !important;
                -webkit-filter: none !important;
              }
            `;
          }
        } else {
          css += `
            ${mediaSel} {
              display: none !important;
            }
            ${inlineBgSel} {
              background-image: none !important;
            }
            .default-chat-screen .chattext [style*="url("]:empty,
            .default-chat-screen .chattext [style*="background-image"]:empty {
              display: none !important;
              min-height: 0 !important;
              height: 0 !important;
              padding: 0 !important;
              margin: 0 !important;
            }
            ${wallSel} {
              display: none !important;
              background-image: none !important;
            }
          `;
        }
        css += `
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

      if (s.hideSidebarAvatars || stealthMode !== 'off') {
        if (stealthMode === 'blur') {
          css += `
            .avatar img,
            .avatar [style*="background-image"],
            .avatar [style*="url("] {
              filter: blur(14px) brightness(0.76) !important;
              -webkit-filter: blur(14px) brightness(0.76) !important;
            }
          `;
        } else {
          css += `
            .avatar img,
            .avatar [style*="background-image"],
            .avatar [style*="url("],
            .rs-sidebar img,
            .rs-sidebar [style*="background-image"],
            .rs-sidebar [style*="url("] {
              opacity: 0 !important;
              background-image: none !important;
            }
            .avatar {
              background: ${badgeBg} !important;
              border-radius: 9999px !important;
            }
          `;
        }
      }

      if (l.assetFit === 'compact' && stealthMode !== 'hide') {
        const fitScale = Math.max(0.5, Math.min(1.5, Number(l.assetScale || 100) / 100));
        const fitMaxH = Math.round(360 * fitScale);
        css += `
          .default-chat-screen .chattext img,
          .default-chat-screen .chattext .image-container,
          .default-chat-screen .chattext .x-risu-image-container {
            max-height: ${fitMaxH}px !important;
            width: auto !important;
            max-width: 100% !important;
            object-fit: contain !important;
            margin: 8px auto !important;
            border-radius: 12px;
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
            color: ${stdCol} !important;
          }
          .bg-darkbg .text-gray-400,
          .bg-darkbg .text-gray-500,
          .bg-bgcolor .text-gray-400,
          .bg-bgcolor .text-gray-500,
          .bg-selected .text-gray-400,
          .bg-selected .text-gray-500 {
            color: ${subCol} !important;
          }
          .bg-blue-500, .bg-blue-600, .bg-red-500, .bg-red-600,
          .bg-green-500, .bg-green-600, .bg-indigo-500, .bg-indigo-600,
          :is(.bg-blue-500, .bg-blue-600, .bg-red-500, .bg-red-600, .bg-green-500, .bg-green-600, .bg-indigo-500, .bg-indigo-600) :where(span, svg, p, a, strong, b) {
            color: #ffffff !important;
          }
          .z-1100 > .bg-darkbg {
            border: 1px solid ${borderCol} !important;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25) !important;
          }
          .default-chat-screen .chattext {
            color: ${stdCol};
          }
        `;
      } else if (preset.scheme && preset.scheme.type === 'dark') {
        css += `
          .z-1100 > .bg-darkbg {
            border: 1px solid ${borderCol} !important;
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55) !important;
          }
          .z-1100 > .bg-darkbg .text-gray-300,
          .z-1100 > .bg-darkbg .text-gray-200 {
            color: ${stdCol} !important;
          }
          .z-1100 > .bg-darkbg .text-gray-500,
          .z-1100 > .bg-darkbg .text-gray-400 {
            color: ${subCol} !important;
          }
          .default-chat-screen .chattext {
            color: ${stdCol};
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
      const bgOverride = normalizeHexColor(t.bgColor, '');
      const panelOverride = normalizeHexColor(t.panelColor, '');
      const borderOverride = normalizeHexColor(t.borderColor, '');
      const textOverride = normalizeHexColor(t.textColor, '');
      const subOverride = normalizeHexColor(t.subColor, '');
      const userBubbleOverride = normalizeHexColor(t.userBubbleColor, '');
      const effectiveScheme = preset.scheme ? {
        ...preset.scheme,
        bgcolor: bgOverride || preset.scheme.bgcolor,
        darkbg: panelOverride || preset.scheme.darkbg,
        borderc: borderOverride || preset.scheme.borderc,
        textcolor: textOverride || preset.scheme.textcolor,
        textcolor2: subOverride || preset.scheme.textcolor2,
        selected: userBubbleOverride || preset.scheme.selected,
      } : null;

      try {
        if (preset.useNativeDefault && !bgOverride && !panelOverride && !borderOverride && !textOverride && !subOverride && !userBubbleOverride) {
          if (typeof api?.changeColorScheme === 'function') await api.changeColorScheme('default');
          if (typeof api?.changeTextTheme === 'function') await api.changeTextTheme('standard');
        } else if (effectiveScheme) {
          if (typeof api?.setColorScheme === 'function') await api.setColorScheme(effectiveScheme);
          if (preset.textTheme && typeof api?.setCustomTextTheme === 'function') {
            await api.setCustomTextTheme({
              ...preset.textTheme,
              FontColorStandard: textOverride || preset.textTheme.FontColorStandard,
              FontColorItalic: normalizeHexColor(t.italicColor, preset.textTheme.FontColorItalic),
              FontColorQuote1: normalizeHexColor(t.quoteColor, preset.textTheme.FontColorQuote1),
              FontColorQuote2: normalizeHexColor(t.quote2Color, preset.textTheme.FontColorQuote2),
            });
          }
        }
      } catch (err) {
        sdk.log(`네이티브 테마 적용 오류: ${err?.message || err}`, 'warn');
      }

      await syncWebFonts();
      await upsertStyleTag('anti-flicker', buildStabilityCSS());
      await upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS());
      await scanAndSyncDynamicStealthCSS();
      void syncChatDomMetadata(null, false);
      await syncTopBar();
      schedulePreviewPaint();
    };

    const applyPresetByKey = async (key) => {
      const p = PRESETS[key];
      if (!p) return false;
      const wasNative = Boolean(PRESETS[config.theme.preset]?.useNativeDefault);
      const keepTypo = Boolean(config.layout.keepTypographyOnPreset && !p.useNativeDefault);
      if (keepTypo) {
        config.theme = {
          ...config.theme,
          preset: key,
          bubbleStyle: p.defaults.bubbleStyle,
          bubbleRadius: p.defaults.bubbleRadius,
          accentColor: p.defaults.accentColor,
          quoteColor: p.defaults.quoteColor,
          quote2Color: '',
          italicColor: '',
          surfaceAlpha: p.defaults.surfaceAlpha,
        };
      } else {
        config.theme = {
          ...config.theme,
          preset: key,
          ...p.defaults,
          quote2Color: '',
          italicColor: '',
          letterSpacingEm: p.isEpub ? -0.015 : -0.01,
        };
        if (p.stealthDefaults) {
          const nextStealthMode = normalizeStealthMode(p.stealthDefaults.mode);
          config.stealth = { ...config.stealth, ...p.stealthDefaults, mode: nextStealthMode };
        }
        if (p.layoutDefaults) config.layout = { ...config.layout, ...p.layoutDefaults };
      }
      blankThemeTokenOverrides();
      await clearActiveTheme();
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

    const resetPresetColors = async () => {
      const p = PRESETS[config.theme.preset] || PRESETS['ai-gemini'];
      config.theme.accentColor = p.defaults?.accentColor || '#8ab4f8';
      config.theme.quoteColor = p.defaults?.quoteColor || p.textTheme?.FontColorQuote1 || '#a8c7fa';
      config.theme.quote2Color = '';
      config.theme.italicColor = '';
      blankThemeTokenOverrides();
      await clearActiveTheme();
      await saveConfig();
      await applyAll();
      return true;
    };

    const resetToOriginal = async () => {
      config = cloneObj(DEFAULT_CONFIG);
      config.theme = { ...config.theme, preset: 'original', ...PRESETS.original.defaults, customCSS: '', quote2Color: '', italicColor: '' };
      config.stealth = { ...DEFAULT_CONFIG.stealth, ...PRESETS.original.stealthDefaults, customSelectors: '' };
      config.layout = {
        ...config.layout,
        showFloatingTopBar: false,
        floatingCapsuleInput: false,
        zenMode: false,
        sidebarRight: false,
        hoverActionsOnly: false,
        compactHeaders: false,
      };
      blankThemeTokenOverrides();
      await clearActiveTheme();
      await saveConfig();
      await syncQuickSettingsToCore();
      await setupAntiFlickerEngine();
      await applyAll();
      return config;
    };

    // ── Theme library / share / preview / diagnostics ──

    const findLibraryTheme = (id) => themeLibrary.items.find(item => item.id === String(id || '')) || null;

    const saveThemeFromConfig = async (name, overwriteId = '') => {
      const now = Date.now();
      const existing = overwriteId ? findLibraryTheme(overwriteId) : null;
      const doc = {
        id: existing?.id || makeThemeId(),
        v: THEME_DOC_VERSION,
        name: String(name || '').trim().slice(0, 60) || existing?.name || '내 테마',
        theme: normalizeThemeDoc(config.theme),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      if (existing) Object.assign(existing, doc);
      else themeLibrary.items.unshift(doc);
      themeLibrary.activeId = doc.id;
      await saveThemeLibrary();
      return doc;
    };

    const updateLibraryThemeFromConfig = async (id) => {
      const existing = findLibraryTheme(id);
      if (!existing) return null;
      if (!config.layout.keepTypographyOnTheme) return saveThemeFromConfig(existing.name, existing.id);
      const nextTheme = normalizeThemeDoc(config.theme);
      for (const key of READING_TYPOGRAPHY_KEYS) nextTheme[key] = existing.theme[key];
      const updated = { ...existing, theme: nextTheme, updatedAt: Date.now() };
      const idx = themeLibrary.items.findIndex(item => item.id === existing.id);
      if (idx >= 0) themeLibrary.items[idx] = updated;
      themeLibrary.activeId = updated.id;
      await saveThemeLibrary();
      return updated;
    };

    const resolveThemeForApply = (theme) => {
      const next = normalizeThemeDoc(theme);
      if (config.layout.keepTypographyOnTheme) {
        for (const key of READING_TYPOGRAPHY_KEYS) next[key] = config.theme[key];
      }
      return next;
    };

    const applyLibraryTheme = async (id) => {
      const doc = findLibraryTheme(id);
      if (!doc) return false;
      config.theme = resolveThemeForApply(doc.theme);
      themeLibrary.activeId = doc.id;
      await saveThemeLibrary();
      await saveConfig();
      await syncQuickSettingsToCore();
      await applyAll();
      if (typeof syncBookReaderAppearance === 'function') await syncBookReaderAppearance(false);
      return true;
    };

    const deleteLibraryTheme = async (id) => {
      const doc = findLibraryTheme(id);
      if (!doc) return false;
      themeLibrary.items = themeLibrary.items.filter(item => item.id !== doc.id);
      if (themeLibrary.activeId === doc.id) themeLibrary.activeId = '';
      await saveThemeLibrary();
      return true;
    };

    const duplicateLibraryTheme = async (id) => {
      const doc = findLibraryTheme(id);
      if (!doc) return null;
      const copy = {
        id: makeThemeId(),
        v: THEME_DOC_VERSION,
        name: `${doc.name} 사본`.slice(0, 60),
        theme: normalizeThemeDoc(doc.theme),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      themeLibrary.items.unshift(copy);
      await saveThemeLibrary();
      return copy;
    };

    const importThemeText = async (raw) => {
      const parsed = parseThemeDocument(raw);
      if (!parsed.ok) return parsed;
      const doc = {
        id: makeThemeId(),
        v: THEME_DOC_VERSION,
        name: parsed.name,
        theme: parsed.theme,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      themeLibrary.items.unshift(doc);
      themeLibrary.activeId = doc.id;
      await saveThemeLibrary();
      config.theme = resolveThemeForApply(parsed.theme);
      await saveConfig();
      await syncQuickSettingsToCore();
      await applyAll();
      if (typeof syncBookReaderAppearance === 'function') await syncBookReaderAppearance(false);
      return { ok: true, doc };
    };

    const exportThemeById = (id) => {
      const doc = findLibraryTheme(id);
      return doc ? exportThemeDocument(doc) : '';
    };

    const shareThemeById = (id) => {
      const doc = findLibraryTheme(id);
      return doc ? encodeThemeShare(doc) : '';
    };

    const copyTextSafe = async (text) => {
      try {
        if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(String(text || ''));
          return true;
        }
      } catch (_) {}
      return false;
    };

    const safeThemeFileName = (name) => {
      const base = String(name || 'LIBRA-theme').replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 60) || 'LIBRA-theme';
      return `${base}.libra-theme.json`;
    };

    const downloadTextFile = (fileName, text, mime = 'application/json;charset=utf-8') => {
      const d = pluginDoc();
      const BlobCtor = d?.defaultView?.Blob || (typeof Blob !== 'undefined' ? Blob : null);
      const URL_ = d?.defaultView?.URL || (typeof URL !== 'undefined' ? URL : null);
      if (!d?.createElement || !d?.body?.appendChild || !BlobCtor || !URL_?.createObjectURL) return false;
      try {
        const blob = new BlobCtor([String(text || '')], { type: mime });
        const href = URL_.createObjectURL(blob);
        const a = d.createElement('a');
        a.href = href;
        a.download = fileName;
        d.body.appendChild(a);
        a.click();
        a.remove?.();
        setTimeout(() => { try { URL_.revokeObjectURL?.(href); } catch (_) {} }, 4000);
        return true;
      } catch (_) {
        return false;
      }
    };

    const downloadThemeDoc = (doc) => {
      if (!doc) return { ok: false, text: '' };
      const text = exportThemeDocument(doc);
      const ok = downloadTextFile(safeThemeFileName(doc.name), text);
      return { ok, text };
    };

    const colorForPicker = (value, fallback = '#000000') => {
      const rgb = colorToRgb(value);
      return rgb ? rgbToHex(rgb) : fallback;
    };

    const effectiveThemeColors = (themeLike) => {
      const t = normalizeThemeDoc(themeLike || config.theme);
      const preset = PRESETS[t.preset] || PRESETS['ai-gemini'];
      const isLight = preset.scheme?.type === 'light';
      const panelFallback = preset.cardBgRgb ? `rgb(${preset.cardBgRgb})` : (preset.scheme?.darkbg || (isLight ? '#f0eee6' : '#1e1f20'));
      const bg = normalizeHexColor(t.bgColor, '') || preset.pageBg || preset.scheme?.bgcolor || (isLight ? '#faf9f5' : '#131314');
      const panel = normalizeHexColor(t.panelColor, '') || panelFallback;
      const border = normalizeHexColor(t.borderColor, '') || preset.borderColor || (isLight ? 'rgba(26, 25, 24, 0.12)' : 'rgba(255, 255, 255, 0.10)');
      const text = normalizeHexColor(t.textColor, '') || preset.textTheme?.FontColorStandard || preset.scheme?.textcolor || (isLight ? '#1a1918' : '#e3e3e3');
      const sub = normalizeHexColor(t.subColor, '') || preset.scheme?.textcolor2 || (isLight ? '#6b6860' : '#9aa0a6');
      const divider = normalizeHexColor(t.dividerColor, '') || preset.dividerColor || border;
      const userBubble = normalizeHexColor(t.userBubbleColor, '') || preset.userBubbleBg || preset.scheme?.selected || panel;
      const inputBg = normalizeHexColor(t.inputBgColor, '') || preset.inputBg || panel;
      const inputBorder = normalizeHexColor(t.inputBorderColor, '') || preset.inputBorder || border;
      const accent = normalizeHexColor(t.accentColor, preset.defaults?.accentColor || '#8ab4f8');
      const quote = normalizeHexColor(t.quoteColor, preset.textTheme?.FontColorQuote1 || '#a8c7fa');
      const quote2 = normalizeHexColor(t.quote2Color, preset.textTheme?.FontColorQuote2 || quote);
      const italic = normalizeHexColor(t.italicColor, preset.textTheme?.FontColorItalic || (isLight ? '#57544d' : '#b8c0cf'));
      const fontSpec = FONT_STACKS[t.fontFamily] || FONT_STACKS.inherit;
      const font = fontSpec.css === 'inherit' ? 'system-ui, -apple-system, "Segoe UI", sans-serif' : fontSpec.css;
      const panelRgb = colorToRgb(panel);
      const panelAlpha = panelRgb ? `rgba(${panelRgb.r}, ${panelRgb.g}, ${panelRgb.b}, 0.72)` : panel;
      return {
        t, preset, isLight, bg, panel, panelAlpha, border, divider, text, sub, userBubble, inputBg, inputBorder, accent, quote, quote2, italic, font,
        fontSize: Math.max(12, Math.min(22, Number(t.fontSize) || 15)),
        lineHeight: Math.max(1.2, Math.min(2.4, Number(t.lineHeight) || 1.75)),
        radius: Math.max(0, Math.min(28, Number(t.bubbleRadius) || 24)),
        width: Math.max(560, Math.min(1200, Number(t.chatMaxWidth) || 780)),
        bubbleStyle: String(t.bubbleStyle || 'chatbot'),
      };
    };

    const buildThemePreviewDoc = (themeLike) => {
      const c = effectiveThemeColors(themeLike);
      const style = c.bubbleStyle;
      const isEpub = style === 'epub';
      const isChatbot = style === 'chatbot';
      const isGlass = style === 'glass';
      const isCard = style === 'card';
      const isFlat = style === 'flat';
      const bubbleCss = isChatbot
        ? `.ltp-row{max-width:${c.width}px;margin:0 auto;width:100%;display:flex;gap:10px;padding:12px 16px;border-bottom:1px solid ${c.divider}} .ltp-row.user{background:${c.userBubble};border:1px solid ${c.border};border-radius:${Math.max(16, c.radius)}px;margin-top:8px;margin-bottom:8px;width:calc(100% - 24px)} .ltp-bubble{background:transparent;border:0;border-radius:0;padding:0}`
        : isEpub
          ? `body{background:${c.bg};color:${c.text}} .ltp-row{max-width:${c.width}px;margin:0 auto;width:100%;display:flex;gap:12px;padding:14px 18px;border-bottom:1px solid ${c.divider}} .ltp-bubble{background:transparent;border-left:3px solid ${c.accent};border-radius:0;padding:10px 0 10px 14px;font-family:${c.font};line-height:${Math.max(1.8, c.lineHeight)}} .ltp-row.user .ltp-bubble{background:${c.userBubble};border-left:3px solid ${c.accent};border-radius:6px;padding:10px 14px}`
          : isGlass
            ? `.ltp-row{max-width:${c.width}px;margin:8px auto;width:calc(100% - 28px);display:flex;gap:10px;padding:12px 16px} .ltp-bubble{background:${c.panelAlpha};border:1px solid ${c.border};border-radius:${c.radius}px;padding:12px 15px;backdrop-filter:blur(12px);box-shadow:0 10px 28px rgba(0,0,0,.22)} .ltp-row.user .ltp-bubble{background:${c.userBubble};border-color:${c.border}}`
            : isCard
              ? `.ltp-row{max-width:${c.width}px;margin:10px auto;width:calc(100% - 28px);display:flex;gap:10px;padding:0} .ltp-bubble{background:${c.panel};border:1px solid ${c.border};border-radius:${c.radius}px;padding:14px 16px;box-shadow:0 8px 22px rgba(0,0,0,.18)} .ltp-row.user .ltp-bubble{background:${c.userBubble};border-color:${c.border}}`
              : isFlat
                ? `.ltp-row{max-width:${c.width}px;margin:0 auto;width:100%;display:flex;gap:10px;padding:12px 16px;border-bottom:1px solid ${c.divider}} .ltp-bubble{background:transparent;border:0;border-radius:0;padding:0} .ltp-row.user .ltp-bubble{background:${c.userBubble};border:1px solid ${c.border};border-radius:${Math.max(8, c.radius)}px;padding:10px 14px}`
                : `.ltp-row{max-width:${c.width}px;margin:8px auto;width:calc(100% - 28px);display:flex;gap:10px;padding:10px 14px} .ltp-bubble{background:${c.panel};border:1px solid ${c.border};border-radius:${c.radius}px;padding:12px 15px} .ltp-row.user .ltp-bubble{background:${c.userBubble};border-color:${c.border}}`;
      const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
        *{box-sizing:border-box}
        html,body{margin:0;height:100%;background:${c.bg};color:${c.text};font-family:${c.font};font-size:${c.fontSize}px;line-height:${c.lineHeight};word-break:keep-all;overflow-wrap:break-word}
        .ltp{height:100%;display:flex;flex-direction:column;background:${c.bg};color:${c.text}}
        .ltp-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-bottom:1px solid ${c.divider};font-family:system-ui,sans-serif;font-size:12px;color:${c.sub}}
        .ltp-title{font-weight:800;color:${c.text}}
        .ltp-pill{padding:2px 7px;border:1px solid ${c.border};border-radius:999px;font-size:10.5px}
        .ltp-list{flex:1;overflow:hidden;padding:8px 0}
        .ltp-row{display:flex;gap:10px;color:${c.text}}
        .ltp-avatar{width:34px;height:34px;flex:none;border-radius:10px;background:linear-gradient(135deg,${c.accent},${c.quote});display:grid;place-items:center;color:#0b0d12;font-weight:800;font-family:system-ui,sans-serif;font-size:13px}
        .ltp-row.user .ltp-avatar{background:${c.userBubble};color:${c.text}}
        .ltp-body{min-width:0;flex:1}
        .ltp-name{font-family:system-ui,sans-serif;font-size:11.5px;font-weight:800;color:${c.sub};margin-bottom:3px}
        .ltp-text{font-size:${c.fontSize}px;line-height:${c.lineHeight};color:${c.text}}
        .ltp-text em{color:${c.italic};font-style:${c.t.cleanKoreanItalic ? 'normal' : 'italic'}}
        .ltp-text strong{color:${c.text};font-weight:700}
        .ltp-text .q{color:${c.quote};font-weight:${c.t.dialogueEmphasis ? 600 : 400}}
        .ltp-text .q2{color:${c.quote2}}
        .ltp-bubble{min-width:0;flex:1;color:${c.text};font-size:${c.fontSize}px;line-height:${c.lineHeight}}
        .ltp-row.user .ltp-bubble{color:${c.text}}
        .ltp-input{margin:10px 14px 14px;padding:9px 12px;border:1px solid ${c.inputBorder};border-radius:${Math.max(18, c.radius)}px;background:${c.inputBg};color:${c.sub};font-family:system-ui,sans-serif;font-size:12px;display:flex;align-items:center;justify-content:space-between;gap:8px}
        .ltp-send{width:24px;height:24px;border-radius:999px;background:${c.accent};color:#071018;display:grid;place-items:center;font-weight:800}
        ${bubbleCss}
        ${String(c.t.customCSS || '').replace(/<\/style/gi, '<\\/style')}
      </style></head><body><div class="ltp">
        <div class="ltp-head"><span class="ltp-title">아리아</span><span class="ltp-pill">테마 미리보기</span></div>
        <div class="ltp-list">
          <div class="ltp-row"><div class="ltp-avatar">A</div><div class="ltp-body"><div class="ltp-name">아리아</div><div class="ltp-bubble ltp-text">어서 와. <em>창밖을 보며 찻잔을 내려놓는다.</em> <strong>오늘은</strong> 조금 늦었네? <span class="q">"기다렸어."</span></div></div></div>
          <div class="ltp-row user"><div class="ltp-avatar">나</div><div class="ltp-body"><div class="ltp-name">나</div><div class="ltp-bubble ltp-text">미안, 길이 좀 막혔어.</div></div></div>
          <div class="ltp-row"><div class="ltp-avatar">A</div><div class="ltp-body"><div class="ltp-name">아리아</div><div class="ltp-bubble ltp-text"><em>고개를 끄덕인다.</em> 앉아. 차가 식기 전에. <span class="q2">"오늘 얘기는 천천히 들을게."</span></div></div></div>
        </div>
        <div class="ltp-input"><span>메시지를 입력하세요…</span><span class="ltp-send">↑</span></div>
      </div></body></html>`;
      return html;
    };

    const schedulePreviewPaint = () => {
      const paint = () => {
        const doc = pluginDoc();
        const frame = doc?.querySelector?.('[data-ts-preview-frame="1"]');
        if (!frame) return;
        const html = buildThemePreviewDoc(config.theme);
        try { frame.srcdoc = html; } catch (_) {
          try { frame.setAttribute?.('srcdoc', html); } catch (_) {}
        }
      };
      if (typeof queueMicrotask === 'function') queueMicrotask(paint);
      else setTimeout(paint, 0);
      if (previewPaintTimer) clearTimeout(previewPaintTimer);
      previewPaintTimer = setTimeout(() => { previewPaintTimer = null; paint(); }, 80);
    };

    const readFileAsText = (file) => {
      if (!file) return Promise.resolve('');
      if (typeof file.text === 'function') return file.text();
      const d = pluginDoc();
      const Reader = d?.defaultView?.FileReader || (typeof FileReader !== 'undefined' ? FileReader : null);
      if (!Reader) return Promise.reject(new Error('FileReader를 사용할 수 없습니다.'));
      return new Promise((resolve, reject) => {
        const reader = new Reader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error || new Error('파일을 읽지 못했습니다.'));
        reader.readAsText(file);
      });
    };

    const bindThemeFilePicker = () => {
      const doc = pluginDoc();
      const input = doc?.querySelector?.('[data-ts-theme-file-input="1"]');
      if (!input || input._tsThemeFileBound) return;
      input._tsThemeFileBound = true;
      const onChange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        let text = '';
        try {
          text = await readFileAsText(file);
        } catch (err) {
          sdk.log(`테마 파일 읽기 실패: ${err?.message || err}`, 'warn');
        }
        try { input.value = ''; } catch (_) {}
        if (!text) return;
        const hiddenText = doc.querySelector?.('[data-ts-theme-file-text="1"]');
        const submit = doc.querySelector?.('[data-ts-theme-file-submit="1"]');
        if (hiddenText && submit?.click) {
          try { hiddenText.value = text; } catch (_) {}
          submit.click();
          return;
        }
        const res = await importThemeText(text);
        if (res.ok) {
          try { await sdk.ui.openApp?.(null, { tab: 'library' }); } catch (_) {}
        }
      };
      try {
        const ret = input.addEventListener('change', onChange);
        if (ret && typeof ret.then === 'function') {
          ret.catch(() => { try { input.onchange = onChange; } catch (_) {} });
        }
      } catch (_) {
        try { input.onchange = onChange; } catch (_) {}
      }
    };

    const scheduleThemeFilePicker = () => {
      if (typeof queueMicrotask === 'function') queueMicrotask(bindThemeFilePicker);
      else setTimeout(bindThemeFilePicker, 0);
      setTimeout(bindThemeFilePicker, 80);
    };

    const probeThemeSelectors = async () => {
      const doc = rootDoc || await ensureRootDocument().catch(() => null);
      if (!doc) return { ok: false, reason: 'no_dom', rows: [] };
      const defs = [
        ['screen', '채팅 화면', '.default-chat-screen'],
        ['message', '메시지 컨테이너', '.default-chat-screen .chat-message-container'],
        ['chat', '메시지 본문', '.default-chat-screen .risu-chat'],
        ['text', '글 영역', '.default-chat-screen .chattext'],
        ['input', '입력창', '.default-chat-screen .risu-chat-input-bar, .default-chat-screen textarea'],
        ['sidebar', '사이드바', '.rs-sidebar, .sidebar-layout-slot'],
        ['avatar', '프로필 이미지', '.default-chat-screen .avatar, .default-chat-screen img'],
        ['aurora', 'Aurora 말풍선', '.risu-aurora-bubble'],
      ];
      const rows = [];
      for (const [id, label, selector] of defs) {
        let count = 0;
        let error = false;
        try {
          const list = await doc.querySelectorAll?.(selector);
          count = (await unwrapArray(list)).length;
        } catch (_) {
          error = true;
        }
        rows.push({ id, label, selector, count, error });
      }
      return { ok: true, at: Date.now(), rows };
    };

    const themeContrastRows = (themeLike) => {
      const c = effectiveThemeColors(themeLike);
      const fg = colorToRgb(c.text);
      const sub = colorToRgb(c.sub);
      const bg = colorToRgb(c.bg);
      if (!fg || !bg) return [];
      const rows = [
        { label: '본문 / 배경', ratio: contrastRatio(c.text, c.bg) },
        { label: '보조 글자 / 배경', ratio: contrastRatio(c.sub, c.bg) },
      ];
      if (sub) rows.push({ label: '내 말풍선 글자 / 배경', ratio: contrastRatio(c.text, c.userBubble) });
      return rows.filter(row => Number.isFinite(row.ratio));
    };


    // ── 3b. Interactive 2-Page EPUB Book Spread Viewer ──
    const BOOK_OVERLAY_ID = 'libra-theme-book-reader';
    const BOOK_READER_CSS = `
      #${BOOK_OVERLAY_ID}{position:fixed;inset:0;z-index:10025;display:flex;flex-direction:column;background:var(--ltb-bg);color:var(--ltb-text);font-family:var(--ltb-ui-font);--ltb-bg:#f4efe6;--ltb-paper:#f8f3e9;--ltb-elev:#faf6ee;--ltb-text:#2a241e;--ltb-sub:#75685a;--ltb-border:#ddd2bf;--ltb-accent:#8c5a2b;--ltb-accent-soft:rgba(140,90,43,.14);--ltb-quote:#8c5a2b;--ltb-user-bg:#ebe2cf;--ltb-user-text:#2a241e;--ltb-spine:rgba(90,65,40,.14);--ltb-leaf-bg:linear-gradient(90deg,#e7decb 0%,#faf6ee 50%,#dfd3bc 100%);--ltb-shadow:0 14px 34px -14px rgba(74,52,28,.32),0 4px 10px -6px rgba(74,52,28,.16);--ltb-font:"RIDIBatang","KoPub Batang","AppleMyungjo","Batang","Noto Serif KR",Georgia,serif;--ltb-ui-font:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;--ltb-fsize:16px;--ltb-lh:1.9;--ltb-img-max-h:min(44vh,420px)}
      #${BOOK_OVERLAY_ID} *{box-sizing:border-box}
      #${BOOK_OVERLAY_ID}[data-paper="night"]{--ltb-bg:#141518;--ltb-paper:#1a1b20;--ltb-elev:#1c1e23;--ltb-text:#e4e1da;--ltb-sub:#9a968c;--ltb-border:#2b2d34;--ltb-accent:#d2a86e;--ltb-accent-soft:rgba(210,168,110,.16);--ltb-quote:#d2a86e;--ltb-user-bg:#24262d;--ltb-user-text:#f0e9dc;--ltb-spine:rgba(0,0,0,.6);--ltb-leaf-bg:linear-gradient(90deg,#1b1e25 0%,#2a2c33 50%,#14161b 100%);--ltb-shadow:0 16px 40px -16px rgba(0,0,0,.7),0 4px 12px -6px rgba(0,0,0,.45)}
      #${BOOK_OVERLAY_ID} .ltb-hdr{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 16px;border-bottom:1px solid var(--ltb-border);background:var(--ltb-paper);flex-shrink:0}
      #${BOOK_OVERLAY_ID} .ltb-titlewrap{display:flex;align-items:center;gap:10px;min-width:0}
      #${BOOK_OVERLAY_ID} .ltb-title{font-weight:800;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #${BOOK_OVERLAY_ID} .ltb-sub{font-size:11.5px;color:var(--ltb-sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #${BOOK_OVERLAY_ID} .ltb-ctrls{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
      #${BOOK_OVERLAY_ID} .ltb-btn{appearance:none;min-height:30px;padding:4px 10px;border-radius:999px;border:1px solid var(--ltb-border);background:var(--ltb-bg);color:var(--ltb-text);font:inherit;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
      #${BOOK_OVERLAY_ID} .ltb-btn:hover:not(:disabled){border-color:var(--ltb-accent)}
      #${BOOK_OVERLAY_ID} .ltb-btn.is-active{background:var(--ltb-accent-soft);border-color:var(--ltb-accent);color:var(--ltb-accent)}
      #${BOOK_OVERLAY_ID} .ltb-btn.primary{background:var(--ltb-accent);border-color:transparent;color:#fff}
      #${BOOK_OVERLAY_ID}[data-paper="night"] .ltb-btn.primary{color:#17130c}
      #${BOOK_OVERLAY_ID} .ltb-btn:disabled{opacity:.38;cursor:not-allowed}
      #${BOOK_OVERLAY_ID} .ltb-select{min-height:30px;max-width:142px;padding:3px 10px;border-radius:999px;border:1px solid var(--ltb-border);background:var(--ltb-bg);color:var(--ltb-text);font:inherit;font-size:12px;font-weight:600;cursor:pointer;outline:none}
      #${BOOK_OVERLAY_ID} .ltb-select:hover,#${BOOK_OVERLAY_ID} .ltb-select:focus{border-color:var(--ltb-accent)}
      #${BOOK_OVERLAY_ID} .ltb-shell{flex:1;min-height:0;width:min(1260px,100%);margin:0 auto;padding:14px 18px 10px;display:flex;flex-direction:column;position:relative}
      #${BOOK_OVERLAY_ID} .ltb-frame{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--ltb-paper);border:1px solid var(--ltb-border);border-radius:12px;box-shadow:var(--ltb-shadow);overflow:hidden;position:relative;touch-action:pan-y}
      #${BOOK_OVERLAY_ID} .ltb-frame:not(.is-single)::before{content:'';position:absolute;top:0;bottom:0;left:50%;width:1px;background:var(--ltb-border);pointer-events:none;z-index:3}
      #${BOOK_OVERLAY_ID} .ltb-frame:not(.is-single)::after{content:'';position:absolute;top:0;bottom:0;left:50%;width:48px;transform:translateX(-50%);pointer-events:none;z-index:2;background:linear-gradient(90deg,transparent,var(--ltb-spine) 50%,transparent)}
      #${BOOK_OVERLAY_ID} .ltb-tap{position:absolute;top:0;bottom:0;width:11%;min-width:40px;max-width:96px;z-index:6;cursor:pointer;background:transparent}
      #${BOOK_OVERLAY_ID} .ltb-tap-left{left:0}
      #${BOOK_OVERLAY_ID} .ltb-tap-right{right:0}
      #${BOOK_OVERLAY_ID} .ltb-viewport{flex:1;min-height:0;width:100%;overflow:hidden;margin:clamp(8px,1.8vw,20px) auto;padding:12px 0;position:relative}
      #${BOOK_OVERLAY_ID} .ltb-columns{height:100%;column-count:2;column-gap:76px;column-fill:auto;font-family:var(--ltb-font);font-size:var(--ltb-fsize);line-height:var(--ltb-lh);word-break:keep-all;overflow-wrap:anywhere;text-align:justify;orphans:2;widows:2}
      #${BOOK_OVERLAY_ID} .ltb-char-block :not(code):not(pre):not(kbd):not(samp):not(svg):not(svg *),#${BOOK_OVERLAY_ID} .ltb-user-block :not(code):not(pre):not(kbd):not(samp):not(svg):not(svg *){font-family:inherit !important}
      #${BOOK_OVERLAY_ID} .ltb-frame.is-single .ltb-columns{column-count:1;column-gap:32px;text-align:left}
      #${BOOK_OVERLAY_ID} .ltb-columns p{margin:0 0 0.72em}
      #${BOOK_OVERLAY_ID} .ltb-columns h1,#${BOOK_OVERLAY_ID} .ltb-columns h2,#${BOOK_OVERLAY_ID} .ltb-columns h3{break-after:avoid;margin:0.6em 0 0.35em;font-size:1.08em}
      #${BOOK_OVERLAY_ID} .ltb-quote{color:var(--ltb-quote);font-weight:500}
      #${BOOK_OVERLAY_ID} .ltb-quote2{color:var(--ltb-quote2,var(--ltb-sub))}
      #${BOOK_OVERLAY_ID}[data-clean-italic="1"] .ltb-columns em{font-style:normal;color:var(--ltb-sub)}
      #${BOOK_OVERLAY_ID} .ltb-turn-tag{font-family:var(--ltb-ui-font);font-size:11px;color:var(--ltb-accent);margin-bottom:6px;font-weight:700;letter-spacing:.04em;break-after:avoid}
      #${BOOK_OVERLAY_ID} .ltb-user-block{background:var(--ltb-user-bg);color:var(--ltb-user-text);padding:10px 14px;border-radius:8px;border-left:3px solid var(--ltb-accent);margin:8px 0 14px;text-align:left;break-inside:avoid}
      #${BOOK_OVERLAY_ID} .ltb-char-block{margin:4px 0 18px}
      #${BOOK_OVERLAY_ID} .ltb-img-wrap{position:relative;display:block;width:fit-content;max-width:100%;margin:10px auto;border-radius:12px;overflow:hidden;break-inside:avoid;page-break-inside:avoid}
      #${BOOK_OVERLAY_ID} .ltb-img-wrap.ltb-img-layered{position:relative;display:inline-flex;align-items:flex-end;justify-content:center;min-width:220px;min-height:220px;background:rgba(0,0,0,.18)}
      #${BOOK_OVERLAY_ID} .ltb-img-wrap.ltb-img-layered .ltb-img-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:12px;transition:filter .24s ease}
      #${BOOK_OVERLAY_ID} .ltb-img-wrap.ltb-img-layered .ltb-img-fg{position:relative;z-index:1;margin:0 auto}
      #${BOOK_OVERLAY_ID} .ltb-img-wrap.is-loading{min-width:180px;min-height:110px;background:rgba(128,128,128,.12);border:1px dashed var(--ltb-border);display:flex;align-items:center;justify-content:center}
      #${BOOK_OVERLAY_ID} .ltb-img-wrap.is-loading::after{content:'이미지 불러오는 중...';position:absolute;font-family:var(--ltb-ui-font);font-size:11.5px;color:var(--ltb-sub);pointer-events:none;z-index:2}
      #${BOOK_OVERLAY_ID} .ltb-img{display:block;max-width:100%;max-height:var(--ltb-img-max-h,min(44vh,420px));width:auto;height:auto;border-radius:12px;object-fit:contain;transition:filter .24s ease}
      #${BOOK_OVERLAY_ID} .ltb-img:not([src]),#${BOOK_OVERLAY_ID} .ltb-img[src=""]{opacity:0;min-width:180px;min-height:110px}
      #${BOOK_OVERLAY_ID}[data-stealth="blur"] .ltb-img-wrap[data-ltb-reveal]:not(.is-revealed){cursor:pointer}
      #${BOOK_OVERLAY_ID}[data-stealth="blur"] .ltb-img-wrap[data-ltb-reveal]:not(.is-revealed) .ltb-img,#${BOOK_OVERLAY_ID}[data-stealth="blur"] .ltb-img-wrap[data-ltb-reveal]:not(.is-revealed) .ltb-img-bg{filter:blur(22px) brightness(.72);-webkit-filter:blur(22px) brightness(.72);transform:scale(1.05)}
      #${BOOK_OVERLAY_ID} .ltb-img-veil{display:none;position:absolute;inset:0;align-items:center;justify-content:center;background:rgba(0,0,0,.24);color:#fff;font-size:12px;font-weight:700;text-shadow:0 1px 4px rgba(0,0,0,.75);padding:8px;text-align:center;z-index:2}
      #${BOOK_OVERLAY_ID}[data-stealth="blur"] .ltb-img-wrap[data-ltb-reveal]:not(.is-revealed) .ltb-img-veil{display:flex}
      #${BOOK_OVERLAY_ID}[data-stealth="hide"] .ltb-img-wrap{display:none !important}
      #${BOOK_OVERLAY_ID} .ltb-flip-leaf{position:absolute;top:0;bottom:0;width:50%;pointer-events:none;opacity:0;background:var(--ltb-leaf-bg);z-index:15;backface-visibility:hidden;box-shadow:0 0 20px rgba(0,0,0,.18)}
      #${BOOK_OVERLAY_ID} .ltb-frame.is-single .ltb-flip-leaf{width:100%}
      #${BOOK_OVERLAY_ID} .ltb-flip-leaf.flip-next{right:0;transform-origin:left center;animation:ltbFlipNext 180ms cubic-bezier(.22,1,.36,1) forwards}
      #${BOOK_OVERLAY_ID} .ltb-flip-leaf.flip-prev{left:0;transform-origin:right center;animation:ltbFlipPrev 180ms cubic-bezier(.22,1,.36,1) forwards}
      @keyframes ltbFlipNext{0%{opacity:.34;transform:translate3d(0,0,0) scaleX(1)}100%{opacity:0;transform:translate3d(-16%,0,0) scaleX(.35)}}
      @keyframes ltbFlipPrev{0%{opacity:.34;transform:translate3d(0,0,0) scaleX(1)}100%{opacity:0;transform:translate3d(16%,0,0) scaleX(.35)}}
      #${BOOK_OVERLAY_ID} .ltb-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 2px 2px;flex-shrink:0;font-size:12.5px;color:var(--ltb-sub);font-variant-numeric:tabular-nums}
      #${BOOK_OVERLAY_ID} .ltb-jump-bar{position:absolute;left:50%;bottom:108px;transform:translateX(-50%);z-index:28;width:min(360px,calc(100% - 24px));padding:12px 14px;border-radius:14px;background:var(--ltb-elev);border:1px solid var(--ltb-border);box-shadow:var(--ltb-shadow);display:flex;flex-direction:column;gap:10px}
      #${BOOK_OVERLAY_ID} .ltb-jump-head{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:700;color:var(--ltb-sub)}
      #${BOOK_OVERLAY_ID} .ltb-jump-row{display:flex;align-items:center;gap:6px}
      #${BOOK_OVERLAY_ID} .ltb-inp{flex:1;min-width:0;padding:6px 10px;border-radius:9px;border:1px solid var(--ltb-border);background:var(--ltb-bg);color:var(--ltb-text);font:inherit;font-size:12.5px}
      #${BOOK_OVERLAY_ID} .ltb-ruler{display:flex;align-items:center;justify-content:center;gap:5px;padding:6px 8px 2px;overflow:hidden;flex-shrink:0}
      #${BOOK_OVERLAY_ID} .ltb-tick{width:3px;height:10px;border-radius:2px;background:var(--ltb-border);cursor:pointer;transition:background-color .15s,height .15s}
      #${BOOK_OVERLAY_ID} .ltb-tick:hover{background:var(--ltb-sub)}
      #${BOOK_OVERLAY_ID} .ltb-tick.is-active{height:16px;width:4px;background:var(--ltb-accent)}
      #${BOOK_OVERLAY_ID} .ltb-reply{display:flex;gap:8px;align-items:center;padding:8px 10px;margin-top:8px;border-radius:12px;background:var(--ltb-paper);border:1px solid var(--ltb-border)}
      #${BOOK_OVERLAY_ID} .ltb-empty{color:var(--ltb-sub);text-align:center;margin:40px auto;font-size:13.5px}
    `;

    const pluginDoc = () => (typeof document !== 'undefined' && document?.body ? document : null);

    const resolveEffectiveBookPaper = () => {
      const pref = config.layout.bookPaper || 'auto';
      if (pref === 'sepia' || pref === 'night' || pref === 'theme') return pref;
      const preset = PRESETS[config.theme.preset] || PRESETS['ai-gemini'];
      if (preset.scheme?.type === 'dark' || config.theme.preset.includes('night')) return 'night';
      return 'sepia';
    };

    const resolveEffectiveBookFont = () => {
      const pref = String(config.layout.bookFont || 'auto');
      const key = pref === 'auto' ? String(config.theme.fontFamily || 'epub-serif') : pref;
      return (FONT_STACKS[key] && FONT_STACKS[key].css !== 'inherit') ? key : 'epub-serif';
    };
    const resolveEffectiveBookFontStack = () => (FONT_STACKS[resolveEffectiveBookFont()] || FONT_STACKS['epub-serif']).css;

    const detectBookImageMime = (bytes, assetPath) => {
      if (bytes && bytes.length >= 12) {
        if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'image/png';
        if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'image/jpeg';
        if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
        if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
          bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
        if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return 'image/avif';
      }
      if (bytes && bytes.length >= 5) {
        let head = '';
        const lim = Math.min(bytes.length, 64);
        for (let i = 0; i < lim; i += 1) head += String.fromCharCode(bytes[i]);
        if (/^\s*(?:<\?xml[\s\S]{0,40})?<svg\b/i.test(head)) return 'image/svg+xml';
      }
      const lower = String(assetPath || '').toLowerCase();
      if (lower.endsWith('.png')) return 'image/png';
      if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
      if (lower.endsWith('.gif')) return 'image/gif';
      if (lower.endsWith('.avif')) return 'image/avif';
      if (lower.endsWith('.svg')) return 'image/svg+xml';
      return 'image/webp';
    };

    const bytesToBookUint8 = (raw) => {
      if (!raw) return null;
      if (raw instanceof Uint8Array) return raw;
      if (ArrayBuffer.isView(raw)) return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
      if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
      if (Array.isArray(raw)) return new Uint8Array(raw);
      if (typeof raw === 'object') {
        const vals = Object.values(raw);
        if (vals.length && typeof vals[0] === 'number') return new Uint8Array(vals);
      }
      return null;
    };

    const uint8ToBookBase64 = (bytes) => {
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    };

    const cacheBookAssetUrl = (cacheKey, url) => {
      if (!cacheKey || !url) return;
      if (bookAssetUrlCache.size >= 128) {
        const first = bookAssetUrlCache.keys().next().value;
        if (first !== undefined) bookAssetUrlCache.delete(first);
      }
      bookAssetUrlCache.set(cacheKey, url);
    };

    const loadBookAssetUrl = async (assetPath, api = getHostApi()) => {
      const key = String(assetPath || '').trim();
      if (!key) return null;
      const cacheKey = `asset:${key}`;
      if (bookAssetUrlCache.has(cacheKey)) return bookAssetUrlCache.get(cacheKey);
      if (typeof api?.readImage !== 'function') return null;
      const candidates = [key];
      const noLead = key.replace(/^\.?\//, '');
      if (noLead && !candidates.includes(noLead)) candidates.push(noLead);
      if (noLead.startsWith('assets/')) {
        const bare = noLead.slice(7);
        if (bare && !bare.includes('/') && !bare.includes('\\') && !candidates.includes(bare)) {
          candidates.push(bare);
        }
      } else if (noLead && !noLead.includes('/') && !noLead.includes('\\')) {
        candidates.push(`assets/${noLead}`);
      }
      for (const cand of candidates) {
        try {
          const raw = await api.readImage(cand);
          if (typeof raw === 'string' && isSafeBookImgUrl(raw)) {
            cacheBookAssetUrl(cacheKey, raw);
            return raw;
          }
          const bytes = bytesToBookUint8(raw);
          if (bytes && bytes.length) {
            const mime = detectBookImageMime(bytes, cand);
            let url = '';
            if (bytes.length > 262144 && typeof Blob === 'function' && typeof URL?.createObjectURL === 'function') {
              url = URL.createObjectURL(new Blob([bytes], { type: mime }));
              bookCreatedObjectUrls.add(url);
            } else {
              url = `data:${mime};base64,${uint8ToBookBase64(bytes)}`;
            }
            cacheBookAssetUrl(cacheKey, url);
            return url;
          }
        } catch (_) {}
      }
      return null;
    };

    const loadBookInlayUrl = async (inlayId, api = getHostApi()) => {
      const id = String(inlayId || '').trim();
      if (!id) return null;
      const cacheKey = `inlay:${id}`;
      if (bookAssetUrlCache.has(cacheKey)) return bookAssetUrlCache.get(cacheKey);
      if (typeof api?.readInlay !== 'function') return null;
      try {
        const res = await api.readInlay(id);
        const data = typeof res === 'string' ? res : res?.data;
        if (typeof data === 'string' && isSafeBookImgUrl(data)) {
          cacheBookAssetUrl(cacheKey, data);
          return data;
        }
        const bytes = bytesToBookUint8(data);
        if (bytes && bytes.length) {
          const mime = detectBookImageMime(bytes, res?.ext ? `inlay.${res.ext}` : '');
          const url = `data:${mime};base64,${uint8ToBookBase64(bytes)}`;
          cacheBookAssetUrl(cacheKey, url);
          return url;
        }
      } catch (_) {}
      return null;
    };

    const BOOK_MEDIA_EXTS = ['webp', 'png', 'jpg', 'jpeg', 'gif', 'avif', 'svg', 'mp4', 'webm', 'avi', 'm4p', 'm4v', 'mp3', 'wav', 'ogg'];
    const stripBookMediaExt = (s) => String(s || '').replace(/\.(?:webp|png|jpe?g|gif|avif|svg|mp4|webm|avi|m4p|m4v|mp3|wav|ogg)$/i, '');
    const trimBookAssetKey = (s) => {
      let out = String(s || '');
      for (const ext of BOOK_MEDIA_EXTS) {
        const dotExt = `.${ext}`;
        if (out.endsWith(dotExt)) { out = out.slice(0, -dotExt.length); break; }
      }
      return out.trim().toLowerCase().replace(/[\s_-]/g, '');
    };
    const bookAssetEditDist = (a, b, limit = 5) => {
      const la = a.length;
      const lb = b.length;
      if (Math.abs(la - lb) > limit) return limit + 1;
      let prev = new Array(lb + 1);
      let cur = new Array(lb + 1);
      for (let j = 0; j <= lb; j += 1) prev[j] = j;
      for (let i = 1; i <= la; i += 1) {
        cur[0] = i;
        let rowMin = cur[0];
        for (let j = 1; j <= lb; j += 1) {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
          cur[j] = v;
          if (v < rowMin) rowMin = v;
        }
        if (rowMin > limit) return limit + 1;
        [prev, cur] = [cur, prev];
      }
      return prev[lb];
    };

    const buildBookAssetLookup = (charObj, enabledModules = []) => {
      const exact = new Map();
      const noExt = new Map();
      const fuzzy = [];
      const catalog = [];
      const seenCat = new Set();
      const tokenizeName = (str) => String(str || '').toLowerCase().split(/[^a-z0-9가-힣]+/).filter(Boolean);
      const pushEntry = (toFuzzy, rawName, rawPath, ext) => {
        if (!rawName || !rawPath) return;
        const n = String(rawName).trim().toLowerCase();
        const p = String(rawPath).trim();
        if (!n || !p) return;
        if (!exact.has(n)) exact.set(n, p);
        const bare = stripBookMediaExt(n);
        if (bare && !noExt.has(bare)) noExt.set(bare, p);
        if (ext && !n.includes('.')) {
          const withExt = `${n}.${String(ext).trim().toLowerCase()}`;
          if (!exact.has(withExt)) exact.set(withExt, p);
        }
        if (toFuzzy) fuzzy.push({ t: trimBookAssetKey(n), p });
        const catKey = `${bare || n}|${p}`;
        if (!seenCat.has(catKey)) {
          seenCat.add(catKey);
          const toks = tokenizeName(bare || n);
          catalog.push({
            rawName: String(rawName).trim(),
            bareName: bare || n,
            cleanNoSep: (bare || n).replace(/[^a-z0-9가-힣]+/g, ''),
            tokens: toks,
            tokenSet: new Set(toks),
            path: p,
          });
        }
      };
      const pushList = (list, toFuzzy) => {
        for (const item of list || []) {
          if (Array.isArray(item)) pushEntry(toFuzzy, item[0], item[1], item[2]);
          else if (item && typeof item === 'object') pushEntry(toFuzzy, item.name || item.key || '', item.path || item.key || '', item.ext || '');
        }
      };
      const addList = charObj?.additionalAssets;
      const emoList = charObj?.emotionImages;
      const modFuzzy = [];
      const pushModList = (list) => {
        for (const item of list || []) {
          const rawName = Array.isArray(item) ? item[0] : (item?.name || item?.key || '');
          const rawPath = Array.isArray(item) ? item[1] : (item?.path || item?.key || '');
          const ext = Array.isArray(item) ? item[2] : (item?.ext || '');
          if (!rawName || !rawPath) continue;
          pushEntry(false, rawName, rawPath, ext);
          modFuzzy.push({ t: trimBookAssetKey(String(rawName).trim().toLowerCase()), p: String(rawPath).trim() });
        }
      };
      pushList(addList, true);
      pushList(emoList, !(Array.isArray(addList) && addList.length));
      for (const mod of enabledModules || []) {
        if (mod && Array.isArray(mod.assets)) pushModList(mod.assets);
      }
      const cache = new Map();
      const lookup = (rawName) => {
        let decoded = String(rawName || '').trim();
        if (!decoded) return null;
        if (decoded.includes('%')) {
          try { decoded = decodeURIComponent(decoded); } catch (_) {}
        }
        const key = decoded.toLowerCase();
        if (cache.has(key)) return cache.get(key);
        let found = exact.get(key) || noExt.get(stripBookMediaExt(key)) || null;
        if (!found && (fuzzy.length || modFuzzy.length)) {
          const target = trimBookAssetKey(key);
          const scanFuzzy = (arr) => {
            let best = null;
            let bestDist = Infinity;
            for (const it of arr) {
              const d = bookAssetEditDist(target, it.t, Math.min(bestDist, 5));
              if (d < bestDist) {
                bestDist = d;
                best = it.p;
                if (d === 0) break;
              }
            }
            return (best && bestDist <= 4) ? best : null;
          };
          found = scanFuzzy(fuzzy) || scanFuzzy(modFuzzy);
        }
        cache.set(key, found);
        return found;
      };
      const normTokenList = (arr) => {
        const out = [];
        const seen = new Set();
        for (const raw of arr || []) {
          for (const tok of tokenizeName(raw)) {
            if (!seen.has(tok)) { seen.add(tok); out.push(tok); }
          }
        }
        return out;
      };
      lookup.catalog = catalog;
      lookup.findByTokens = (required = [], optional = [], avoid = []) => {
        const req = normTokenList(required);
        if (!req.length) return null;
        const opt = normTokenList(optional);
        const avd = normTokenList(avoid);
        const directParts = required.map(r => String(r || '').trim().toLowerCase()).filter(Boolean);
        const candidates = [
          directParts.join('_'),
          directParts.join('-'),
          directParts.join(''),
          req.join('_'),
          req.join(''),
          ...(directParts.length === 2 ? [`${directParts[1]}_${directParts[0]}`, `${directParts[1]}-${directParts[0]}`] : []),
        ];
        for (const c of candidates) {
          if (!c) continue;
          const direct = exact.get(c) || noExt.get(stripBookMediaExt(c));
          if (direct) return direct;
        }
        let bestPath = null;
        let bestScore = -Infinity;
        for (const item of catalog) {
          let allMatch = true;
          for (const rt of req) {
            if (!item.tokenSet.has(rt) && !(rt.length >= 3 && item.cleanNoSep.includes(rt))) {
              allMatch = false;
              break;
            }
          }
          if (!allMatch) continue;
          let score = 100;
          for (const ot of opt) {
            if (item.tokenSet.has(ot) || (ot.length >= 3 && item.cleanNoSep.includes(ot))) score += 20;
          }
          for (const at of avd) {
            if (item.tokenSet.has(at) || (at.length >= 3 && item.cleanNoSep.includes(at))) score -= 12;
          }
          const unmatchedExtra = Math.max(0, item.tokens.length - req.length);
          score -= unmatchedExtra * 2;
          if (score > bestScore) {
            bestScore = score;
            bestPath = item.path;
          }
        }
        return bestPath;
      };
      return lookup;
    };

    const resolveBookPersonaName = (db, chatObj) => {
      const personas = Array.isArray(db?.personas) ? db.personas : [];
      const bindKey = String(chatObj?.bindedPersona || '').trim();
      if (bindKey && personas.length) {
        const bound = personas.find(p => p && String(p.id || '') === bindKey);
        if (bound?.name) return String(bound.name).trim();
      }
      if (personas.length) {
        const selIdx = Number(db?.selectedPersona);
        if (Number.isInteger(selIdx) && selIdx >= 0 && personas[selIdx]?.name) {
          return String(personas[selIdx].name).trim();
        }
      }
      if (db?.username) return String(db.username).trim();
      return 'User';
    };

    const collectBookDisplayScripts = (db, enabledModules, charObj) => {
      const list = [];
      const pushScripts = (arr) => {
        if (!Array.isArray(arr)) return;
        for (const sc of arr) {
          if (sc && sc.in && sc.type === 'editdisplay') list.push(sc);
        }
      };
      pushScripts(db?.customscript);
      for (const m of enabledModules || []) pushScripts(m?.regex || m?.customScripts);
      pushScripts(charObj?.customscript || charObj?.customScripts);
      const metaOf = (sc) => {
        const f = sc?.ableFlag && sc?.flag ? String(sc.flag) : '';
        const bucket = f.includes('<move_top>') ? 0 : (f.includes('<move_bottom>') ? 2 : 1);
        const ordM = /<order\s+(-?\d+)>/i.exec(f);
        return { bucket, order: ordM ? Number(ordM[1]) : 0 };
      };
      return list
        .map((sc, idx) => ({ sc, idx, meta: metaOf(sc) }))
        .sort((a, b) => (a.meta.bucket - b.meta.bucket) || (b.meta.order - a.meta.order) || (a.idx - b.idx))
        .map(x => x.sc);
    };

    const normalizeBookScriptVars = (rawVars = null) => {
      const out = Object.create(null);
      if (!rawVars || typeof rawVars !== 'object') return out;
      for (const [rawK, rawV] of Object.entries(rawVars)) {
        if (!rawK) continue;
        const val = rawV === undefined || rawV === null ? '' : String(rawV);
        out[rawK] = val;
        if (rawK.startsWith('$') && rawK.length > 1) {
          const bare = rawK.slice(1);
          if (!Object.prototype.hasOwnProperty.call(rawVars, bare)) out[bare] = val;
        }
      }
      return out;
    };

    const lookupBookGlobalVar = (globalVars = null, key = '') => {
      const k = String(key || '').trim();
      if (!k || !globalVars || typeof globalVars !== 'object') return undefined;
      if (Object.prototype.hasOwnProperty.call(globalVars, k)) return globalVars[k];
      if (!k.startsWith('toggle_') && Object.prototype.hasOwnProperty.call(globalVars, `toggle_${k}`)) return globalVars[`toggle_${k}`];
      if (k.startsWith('toggle_') && Object.prototype.hasOwnProperty.call(globalVars, k.slice(7))) return globalVars[k.slice(7)];
      return undefined;
    };

    const findBookCbsClose = (str, openPos) => {
      let bd = 1;
      let p = openPos + 2;
      while (p < str.length) {
        if (str[p] === '{' && str[p + 1] === '{') { bd += 1; p += 2; continue; }
        if (str[p] === '}' && str[p + 1] === '}') {
          bd -= 1;
          if (bd === 0) return p;
          p += 2;
          continue;
        }
        p += 1;
      }
      return -1;
    };

    const splitBookCbsTopLevelArgs = (raw = '') => {
      const out = [];
      const s = String(raw || '');
      let depth = 0;
      let start = 0;
      for (let i = 0; i < s.length;) {
        if (s[i] === '{' && s[i + 1] === '{') { depth += 1; i += 2; continue; }
        if (s[i] === '}' && s[i + 1] === '}') { depth = Math.max(0, depth - 1); i += 2; continue; }
        if (depth === 0 && s[i] === ':' && s[i + 1] === ':') {
          out.push(s.slice(start, i));
          i += 2;
          start = i;
          continue;
        }
        i += 1;
      }
      out.push(s.slice(start));
      return out;
    };

    const isBookCbsTruthy = (val) => {
      const t = String(val ?? '').trim().toLowerCase();
      return Boolean(t && t !== '0' && t !== 'false' && t !== 'null' && t !== 'undefined' && t !== 'nan');
    };

    const parseBookCbsNum = (s) => {
      const t = String(s ?? '').trim();
      if (!t) return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    };

    const formatBookCbsNum = (n) => {
      if (Number.isNaN(n)) return 'NaN';
      if (n === 0) return '0';
      if (!Number.isFinite(n)) return n > 0 ? 'Infinity' : '-Infinity';
      return String(n);
    };

    const evalBookMathExpr = (expr) => {
      const src = String(expr || '').trim();
      if (!src) return '0';
      let pos = 0;
      const skipWs = () => { while (pos < src.length && /\s/.test(src[pos])) pos += 1; };
      const peekWord = (kw) => {
        skipWs();
        if (src.slice(pos, pos + kw.length).toLowerCase() !== kw) return false;
        const tail = src[pos + kw.length];
        return !tail || !/[a-zA-Z0-9_]/.test(tail);
      };
      const isNumRepr = v => (typeof v === 'number' ? Number.isFinite(v) : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v.trim()))));
      const toNum = v => (typeof v === 'number' ? v : (String(v).trim() === '' ? 0 : Number(String(v).trim())));
      const toNumZero = v => { const n = toNum(v); return Number.isFinite(n) ? n : 0; };
      const toStr = v => (typeof v === 'number' ? formatBookCbsNum(v) : String(v));
      const valTruthy = v => (typeof v === 'number' ? (v !== 0 && !Number.isNaN(v)) : isBookCbsTruthy(v));

      const parsePrimary = () => {
        skipWs();
        if (pos >= src.length) return 0;
        if (src[pos] === '(') {
          pos += 1;
          const v = parseOr();
          skipWs();
          if (src[pos] === ')') pos += 1;
          return v;
        }
        if (src[pos] === '"' || src[pos] === "'") {
          const q = src[pos];
          pos += 1;
          let out = '';
          while (pos < src.length) {
            const ch = src[pos];
            if (ch === q) { pos += 1; break; }
            if (ch === '\\' && pos + 1 < src.length) { pos += 1; out += src[pos]; pos += 1; continue; }
            out += ch;
            pos += 1;
          }
          return out;
        }
        const numM = /^-?\d+(?:\.\d+)?/.exec(src.slice(pos));
        if (numM) { pos += numM[0].length; return Number(numM[0]); }
        const idM = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(src.slice(pos));
        if (idM) {
          pos += idM[0].length;
          if (idM[0] === 'true') return 1;
          if (idM[0] === 'false' || idM[0] === 'null' || idM[0] === 'undefined') return 0;
          return idM[0];
        }
        pos += 1;
        return 0;
      };
      const parseUnary = () => {
        skipWs();
        if (src[pos] === '!') { pos += 1; return valTruthy(parseUnary()) ? 0 : 1; }
        if (peekWord('not')) { pos += 3; return valTruthy(parseUnary()) ? 0 : 1; }
        if (src[pos] === '-' && !/\d/.test(src[pos + 1] || '')) { pos += 1; return -toNumZero(parseUnary()); }
        if (src[pos] === '+' && !/\d/.test(src[pos + 1] || '')) { pos += 1; return toNumZero(parseUnary()); }
        return parsePrimary();
      };
      const parseMul = () => {
        let left = parseUnary();
        for (;;) {
          skipWs();
          const op = src[pos];
          if (op !== '*' && op !== '/' && op !== '%') break;
          pos += 1;
          const r = toNumZero(parseUnary());
          const l = toNumZero(left);
          left = op === '*' ? (l * r) : (r === 0 ? 0 : (op === '/' ? l / r : l % r));
        }
        return left;
      };
      const parseAdd = () => {
        let left = parseMul();
        for (;;) {
          skipWs();
          const op = src[pos];
          if (op !== '+' && op !== '-') break;
          pos += 1;
          const right = parseMul();
          if (op === '+' && (typeof left === 'string' || typeof right === 'string')) left = `${toStr(left)}${toStr(right)}`;
          else if (op === '+') left = toNumZero(left) + toNumZero(right);
          else left = toNumZero(left) - toNumZero(right);
        }
        return left;
      };
      const parseCmp = () => {
        let left = parseAdd();
        const ops = ['===', '!==', '==', '!=', '>=', '<=', '=', '>', '<'];
        for (;;) {
          skipWs();
          const op = ops.find(o => src.startsWith(o, pos));
          if (!op) break;
          pos += op.length;
          const right = parseAdd();
          const bothNum = isNumRepr(left) && isNumRepr(right);
          let res = false;
          if (op === '=' || op === '==' || op === '===') res = toStr(left) === toStr(right) || (bothNum && toNum(left) === toNum(right));
          else if (op === '!=' || op === '!==') res = toStr(left) !== toStr(right) && !(bothNum && toNum(left) === toNum(right));
          else if (op === '>') res = toNum(left) > toNum(right);
          else if (op === '<') res = toNum(left) < toNum(right);
          else if (op === '>=') res = toNum(left) >= toNum(right);
          else if (op === '<=') res = toNum(left) <= toNum(right);
          left = res ? 1 : 0;
        }
        return left;
      };
      const parseAnd = () => {
        let left = parseCmp();
        for (;;) {
          skipWs();
          if (src.startsWith('&&', pos)) pos += 2;
          else if (peekWord('and')) pos += 3;
          else break;
          const right = parseCmp();
          left = (valTruthy(left) && valTruthy(right)) ? 1 : 0;
        }
        return left;
      };
      function parseOr() {
        let left = parseAnd();
        for (;;) {
          skipWs();
          if (src.startsWith('||', pos) || peekWord('or')) pos += 2;
          else break;
          const right = parseAnd();
          left = (valTruthy(left) || valTruthy(right)) ? 1 : 0;
        }
        return left;
      }
      const res = parseOr();
      if (typeof res === 'number' && !Number.isFinite(res)) return '0';
      return toStr(res);
    };

    const lookupBookVarStrict = (name, ctx) => {
      const k = String(name || '').trim();
      if (!k) return '';
      const chatVars = ctx.vars || {};
      if (Object.prototype.hasOwnProperty.call(chatVars, k)) return String(chatVars[k] ?? '');
      if (Object.prototype.hasOwnProperty.call(chatVars, `$${k}`)) return String(chatVars[`$${k}`] ?? '');
      const gv = lookupBookGlobalVar(ctx.globalVars, k);
      return gv !== undefined && gv !== null ? String(gv) : '';
    };

    const evalBookWhenAtomic = (slice, ctx, depth) => {
      if (!slice.length) return false;
      let idx = 0;
      let negate = false;
      while (idx < slice.length && slice[idx].trim().toLowerCase() === 'not') {
        negate = !negate;
        idx += 1;
      }
      const rem = slice.slice(idx);
      let res = false;
      if (rem.length === 1) {
        const evaluated = evalBookCBS(rem[0], ctx, depth + 1).trim();
        const lv = !rem[0].includes('{{') ? lookupBookVarStrict(evaluated, ctx) : '';
        res = isBookCbsTruthy(lv !== '' ? lv : evaluated);
      } else if (rem.length === 2) {
        const op = rem[0].trim().toLowerCase();
        const arg = evalBookCBS(rem[1], ctx, depth + 1).trim();
        if (op === 'var' || op === 'toggle' || op === 'vis') {
          const lv = lookupBookVarStrict(arg, ctx);
          res = isBookCbsTruthy(lv !== '' ? lv : (op === 'vis' ? arg : ''));
        } else if (op === 'visnot') {
          const lv = lookupBookVarStrict(arg, ctx);
          res = !isBookCbsTruthy(lv !== '' ? lv : arg);
        } else {
          res = isBookCbsTruthy(evalBookCBS(rem.join('::'), ctx, depth + 1));
        }
      } else if (rem.length >= 3) {
        const secondOp = rem[1].trim().toLowerCase();
        if (secondOp === 'vis' || secondOp === 'visnot') {
          const k = evalBookCBS(rem[0], ctx, depth + 1).trim();
          const chatVars = ctx.vars || {};
          const lhs = String(chatVars[k] ?? chatVars[`$${k}`] ?? '');
          const rhs = evalBookCBS(rem.slice(2).join('::'), ctx, depth + 1).trim();
          res = secondOp === 'vis' ? (lhs === rhs) : (lhs !== rhs);
        } else if (secondOp === 'tis' || secondOp === 'tisnot') {
          const tk = evalBookCBS(rem[0], ctx, depth + 1).trim();
          const gv = lookupBookGlobalVar(ctx.globalVars, tk);
          const lhs = gv !== undefined && gv !== null ? String(gv) : '';
          const rhs = evalBookCBS(rem.slice(2).join('::'), ctx, depth + 1).trim();
          res = secondOp === 'tis' ? (lhs === rhs) : (lhs !== rhs);
        } else {
          const headOp = rem[0].trim().toLowerCase();
          let lhs = '';
          let opIdx = 1;
          if ((headOp === 'var' || headOp === 'toggle') && rem.length >= 4) {
            lhs = lookupBookVarStrict(evalBookCBS(rem[1], ctx, depth + 1).trim(), ctx);
            opIdx = 2;
          } else {
            const evalLhs = evalBookCBS(rem[0], ctx, depth + 1);
            const lv = !rem[0].includes('{{') ? lookupBookVarStrict(evalLhs, ctx) : '';
            lhs = lv !== '' ? lv : evalLhs;
          }
          const op = String(rem[opIdx] || '').trim().toLowerCase();
          const rhs = opIdx + 1 < rem.length ? evalBookCBS(rem.slice(opIdx + 1).join('::'), ctx, depth + 1) : '';
          const ln = parseBookCbsNum(lhs);
          const rn = parseBookCbsNum(rhs);
          const both = ln !== null && rn !== null;
          if (op === 'is' || op === 'equal') res = lhs === rhs;
          else if (op === '==' || op === '===' || op === 'eq') res = lhs === rhs || (both && ln === rn);
          else if (op === 'isnot' || op === 'notequal' || op === 'not_equal') res = lhs !== rhs;
          else if (op === '!=' || op === '!==' || op === 'neq') res = lhs !== rhs && !(both && ln === rn);
          else if (op === 'contains' || op === 'includes') res = lhs.includes(rhs);
          else if (op === '>' || op === 'gt' || op === 'greater' || op === 'greaterthan' || op === 'greater_than') res = both ? ln > rn : false;
          else if (op === '<' || op === 'lt' || op === 'less' || op === 'lessthan' || op === 'less_than') res = both ? ln < rn : false;
          else if (op === '>=' || op === 'gte' || op === 'greater_equal' || op === 'greaterequal' || op === 'greater_than_equal' || op === 'greaterthanequal') res = both ? ln >= rn : false;
          else if (op === '<=' || op === 'lte' || op === 'less_equal' || op === 'lessequal' || op === 'less_than_equal' || op === 'lessthanequal') res = both ? ln <= rn : false;
          else res = isBookCbsTruthy(lhs);
        }
      }
      return negate ? !res : res;
    };

    const evalBookWhenDetail = (condStr, ctx, depth) => {
      const raw = String(condStr || '').trim();
      if (!raw) return { matched: false, keep: false };
      if (!raw.includes('::')) {
        const evaluated = evalBookCBS(raw, ctx, depth + 1).trim();
        const lower = evaluated.toLowerCase();
        if (!evaluated || ['0', '1', 'true', 'false', 'null', 'undefined', 'nan'].includes(lower)) {
          return { matched: isBookCbsTruthy(evaluated), keep: false };
        }
        const v = lookupBookVarStrict(evaluated, ctx);
        return { matched: isBookCbsTruthy(v !== '' ? v : evaluated), keep: false };
      }
      const tokens = splitBookCbsTopLevelArgs(raw);
      let keep = false;
      while (tokens.length && (tokens[0].trim().toLowerCase() === 'keep' || tokens[0].trim().toLowerCase() === 'legacy')) {
        if (tokens[0].trim().toLowerCase() === 'keep') keep = true;
        tokens.shift();
      }
      if (!tokens.length) return { matched: false, keep };
      const orGroups = [[]];
      for (const tok of tokens) {
        if (tok.trim().toLowerCase() === 'or') orGroups.push([]);
        else orGroups[orGroups.length - 1].push(tok);
      }
      const matched = orGroups.some((grp) => {
        const andParts = [[]];
        for (const tok of grp) {
          if (tok.trim().toLowerCase() === 'and') andParts.push([]);
          else andParts[andParts.length - 1].push(tok);
        }
        return andParts.every(slice => evalBookWhenAtomic(slice, ctx, depth));
      });
      return { matched, keep };
    };

    const parseBookBlockBranches = (str, bodyStart, rawOnly = false) => {
      let bd = 1;
      let i = bodyStart;
      const branches = [];
      let curCond = '';
      let curStart = bodyStart;
      while (i < str.length) {
        const openIdx = str.indexOf('{{', i);
        if (openIdx < 0) break;
        const close = findBookCbsClose(str, openIdx);
        if (close < 0) break;
        const inner = str.slice(openIdx + 2, close).trim();
        if (/^#(?:when|if_pure|if|each|func|escape|pure_display|puredisplay|pure)(?:::|\s|$)/i.test(inner)) {
          bd += 1;
        } else if (inner.startsWith('/') && !inner.startsWith('//')) {
          bd -= 1;
          if (bd === 0) {
            branches.push({ cond: curCond, body: str.slice(curStart, openIdx) });
            return { branches, endPos: close + 2 };
          }
        } else if (!rawOnly && bd === 1 && /^:else(?:\s|$)/i.test(inner)) {
          branches.push({ cond: curCond, body: str.slice(curStart, openIdx) });
          curCond = '__ELSE__';
          curStart = close + 2;
        } else if (!rawOnly && bd === 1 && /^:elseif(?:::|\s+)([\s\S]+)$/i.test(inner)) {
          branches.push({ cond: curCond, body: str.slice(curStart, openIdx) });
          curCond = inner.replace(/^:elseif(?:::|\s+)/i, '');
          curStart = close + 2;
        }
        i = close + 2;
      }
      return null;
    };

    const evalBookCBS = (input, ctx = {}, depth = 0) => {
      let str = String(input ?? '');
      if (!str || depth > 24 || !str.includes('{{')) return str;
      if (!ctx.vars) ctx.vars = Object.create(null);
      else if (!ctx._varsNormalized) {
        for (const [rk, rv] of Object.entries(ctx.vars)) {
          if (rk.startsWith('$') && rk.length > 1) {
            const bare = rk.slice(1);
            if (!Object.prototype.hasOwnProperty.call(ctx.vars, bare)) ctx.vars[bare] = rv;
          }
        }
        ctx._varsNormalized = true;
      }
      const chatVars = ctx.vars;
      const tempVars = ctx.tempVars || (ctx.tempVars = Object.create(null));
      const globalVars = ctx.globalVars || {};
      const slots = ctx.slots || (ctx.slots = Object.create(null));
      const functions = ctx.functions || (ctx.functions = Object.create(null));
      const preservedMacros = [];

      const evalSimple = (innerRaw) => {
        const inner = String(innerRaw || '').trim();
        if (!inner || inner.startsWith('//')) return '';
        const assetM = /^(img|image|asset|emotion|raw|path|inlay|inlayed|inlayeddata)::([\s\S]+)$/i.exec(inner);
        if (assetM) {
          const macroName = assetM[1].toLowerCase();
          const argVal = evalBookCBS(assetM[2], ctx, depth + 1);
          if (ctx.evalAssetsForCond && (macroName === 'raw' || macroName === 'path')) {
            return String(ctx.findAssetPath?.(argVal) || '');
          }
          const tok = `\uE000LTMACRO_${preservedMacros.length}\uE001`;
          preservedMacros.push(`{{${assetM[1]}::${argVal}}}`);
          return tok;
        }
        if (inner.startsWith('?')) return evalBookMathExpr(evalBookCBS(inner.slice(1), ctx, depth + 1));
        const parts = splitBookCbsTopLevelArgs(inner);
        let cmd = evalBookCBS(parts[0] || '', ctx, depth + 1).trim().toLowerCase();
        let args = parts.slice(1).map(p => evalBookCBS(p, ctx, depth + 1));
        if (parts.length === 1) {
          const colonIdx = cmd.indexOf(':');
          if (colonIdx > 0) {
            args = [evalBookCBS(parts[0].slice(parts[0].indexOf(':') + 1), ctx, depth + 1)];
            cmd = cmd.slice(0, colonIdx).trim();
          }
        }
        const a0 = args[0] ?? '';
        const a1 = args[1] ?? '';
        const a2 = args[2] ?? '';
        if (cmd === 'user' || cmd === 'persona') return String(ctx.userName || 'User');
        if (cmd === 'char') return String(ctx.charName || 'Character');
        if (cmd === 'br' || cmd === 'newline') return '\n';
        if (cmd === 'blank' || cmd === 'comment' || cmd === 'hidden_key' || cmd === 'hiddenkey') return '';
        if (cmd === 'chat_index' || cmd === 'chatindex' || cmd === 'chat_id') return String(ctx.chatIndex ?? 0);
        if (cmd === 'lastmessageid' || cmd === 'last_message_id') return String(ctx.lastMessageId ?? 0);
        if (cmd === 'is_first_msg' || cmd === 'isfirstmsg') return (ctx.chatIndex === -1 || ctx.chatIndex === 0) ? '1' : '0';
        if (cmd === 'is_last_msg' || cmd === 'islastmsg') return (ctx.chatIndex === ctx.lastMessageId) ? '1' : '0';
        if (cmd === 'getvar' || cmd === 'getchatvar' || cmd === 'var') {
          const k = a0.trim();
          if (Object.prototype.hasOwnProperty.call(chatVars, k)) return String(chatVars[k] ?? 'null');
          if (Object.prototype.hasOwnProperty.call(chatVars, `$${k}`)) return String(chatVars[`$${k}`] ?? 'null');
          const gv = lookupBookGlobalVar(globalVars, k);
          return gv !== undefined && gv !== null ? String(gv) : 'null';
        }
        if (cmd === 'getglobalvar' || cmd === 'globalvar' || cmd === 'toggle') {
          const gv = lookupBookGlobalVar(globalVars, a0.trim());
          return gv !== undefined && gv !== null ? String(gv) : 'null';
        }
        if (cmd === 'setvar') {
          const k = a0.trim();
          if (k) {
            const val = args.slice(1).join('::');
            chatVars[k] = val;
            if (!k.startsWith('$')) chatVars[`$${k}`] = val;
          }
          return '';
        }
        if (cmd === 'gettempvar' || cmd === 'tempvar') return String(tempVars[a0.trim()] ?? '');
        if (cmd === 'settempvar') { if (a0.trim()) tempVars[a0.trim()] = args.slice(1).join('::'); return ''; }
        if (cmd === 'slot') {
          const k = a0.trim();
          if (k) return String(slots[k] ?? '');
          const firstK = Object.keys(slots)[0];
          return firstK ? String(slots[firstK] ?? '') : '';
        }
        if (cmd === 'arg') {
          const idx = parseInt(a0.trim(), 10);
          return (Number.isInteger(idx) && Array.isArray(ctx.callArgs) && idx >= 0 && idx < ctx.callArgs.length) ? String(ctx.callArgs[idx]) : '';
        }
        if (cmd === 'call') {
          const fn = functions[a0.trim()];
          if (!fn) return '';
          const prevArgs = ctx.callArgs;
          ctx.callArgs = args.slice(1);
          const rendered = evalBookCBS(fn.data, ctx, depth + 1);
          ctx.callArgs = prevArgs;
          return rendered;
        }
        if (cmd === 'calc') return evalBookMathExpr(args.join('::'));
        if (cmd === 'assetlist' || cmd === 'char_assetlist') return JSON.stringify(Array.isArray(ctx.charAssetNames) ? ctx.charAssetNames : []);
        if (cmd === 'emotionlist') return JSON.stringify(Array.isArray(ctx.emotionNames) ? ctx.emotionNames : []);
        if (cmd === 'module_assetlist' || cmd === 'moduleassetlist') {
          const ns = args.join('::').trim().toLowerCase();
          const mods = Array.isArray(ctx.enabledModules) ? ctx.enabledModules : [];
          const outList = [];
          for (const m of mods) {
            if (ns && String(m?.namespace || m?.id || m?.name || '').trim().toLowerCase() !== ns) continue;
            for (const a of m?.assets || []) {
              if (Array.isArray(a) && a[0]) outList.push(String(a[0]));
              else if (a && typeof a === 'object' && (a.name || a.key)) outList.push(String(a.name || a.key));
            }
          }
          return JSON.stringify(outList);
        }
        if (cmd === 'makearray' || cmd === 'array' || cmd === 'a') {
          return JSON.stringify(args.map(v => String(v ?? '').replace(/::/g, '\\u003A\\u003A')));
        }
        if (cmd === 'filter') {
          let arr = [];
          const rawArr = a0.trim();
          try { const parsed = JSON.parse(rawArr); arr = Array.isArray(parsed) ? parsed.map(x => String(x ?? '')) : rawArr.split('§'); }
          catch (_) { arr = rawArr ? rawArr.split('§') : []; }
          const mode = a1.trim().toLowerCase();
          if (mode === 'nonempty') arr = arr.filter(v => v !== '');
          else if (mode === 'unique') arr = arr.filter((v, idx) => idx === arr.indexOf(v));
          else arr = arr.filter((v, idx) => v !== '' && idx === arr.indexOf(v));
          return JSON.stringify(arr);
        }
        if (cmd === 'includes' || cmd === 'contains') {
          if (cmd === 'includes' && a0.trim().startsWith('[')) {
            try {
              const a = JSON.parse(a0.trim());
              if (Array.isArray(a)) {
                const target = a1.trim();
                const targetBare = stripBookMediaExt(target).toLowerCase();
                return a.some(x => {
                  const sx = String(x ?? '').replace(/\\u003A\\u003A/gi, '::');
                  return sx === a1 || sx.toLowerCase() === target.toLowerCase() || (targetBare && stripBookMediaExt(sx).toLowerCase() === targetBare);
                }) ? '1' : '0';
              }
            } catch (_) {}
          }
          return a0.includes(a1) ? '1' : '0';
        }
        if (cmd === 'startswith') return a0.startsWith(a1) ? '1' : '0';
        if (cmd === 'endswith') return a0.endsWith(a1) ? '1' : '0';
        if (cmd === 'replace') return a0.split(a1).join(a2);
        if (cmd === 'index_of' || cmd === 'indexof') {
          if (a0.trim().startsWith('[')) {
            try { const a = JSON.parse(a0.trim()); if (Array.isArray(a)) return String(a.findIndex(x => String(x) === a1)); } catch (_) {}
          }
          return String(a0.indexOf(a1));
        }
        if (cmd === 'substr' || cmd === 'substring' || cmd === 'slice') {
          const chars = Array.from(a0);
          const s = Math.trunc(parseBookCbsNum(a1) ?? 0);
          const e = args.length > 2 ? Math.trunc(parseBookCbsNum(a2) ?? chars.length) : chars.length;
          return (cmd === 'slice' ? chars.slice(s, args.length > 2 ? e : undefined) : (cmd === 'substring' ? chars.slice(Math.min(Math.max(0, s), Math.max(0, e)), Math.max(Math.max(0, s), Math.max(0, e))) : chars.slice(Math.max(0, s), args.length > 2 ? Math.max(0, e) : undefined))).join('');
        }
        if (cmd === 'split') return JSON.stringify(a0.split(args.length > 1 ? a1 : ','));
        if (cmd === 'join') {
          const rawArr = a0.trim();
          const sep = args.length > 1 ? a1 : ',';
          try { const a = JSON.parse(rawArr); if (Array.isArray(a)) return a.map(String).join(sep); } catch (_) {}
          return rawArr ? rawArr.split('§').join(sep) : '';
        }
        if (cmd === 'array_element' || cmd === 'arrayelement') {
          try {
            const arr = JSON.parse(a0.trim());
            if (Array.isArray(arr)) {
              const idx = Math.trunc(parseBookCbsNum(a1) ?? 0);
              const ri = idx < 0 ? arr.length + idx : idx;
              return (ri >= 0 && ri < arr.length && arr[ri] !== undefined && arr[ri] !== null) ? String(arr[ri]) : '';
            }
          } catch (_) {}
          return '';
        }
        if (cmd === 'array_length' || cmd === 'arraylength' || cmd === 'length') {
          try { const arr = JSON.parse(a0.trim()); if (Array.isArray(arr)) return String(arr.length); } catch (_) {}
          return cmd === 'length' ? String(Array.from(a0).length) : '0';
        }
        if (cmd === 'dictelement' || cmd === 'dict_element' || cmd === 'object_element' || cmd === 'objectelement') {
          try {
            const obj = JSON.parse(a0.trim());
            if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
              const v = obj[a1];
              return v !== undefined && v !== null ? String(v) : '';
            }
          } catch (_) {}
          return '';
        }
        if (cmd === 'equal' || cmd === 'eq' || cmd === '==') {
          const n0 = parseBookCbsNum(a0); const n1 = parseBookCbsNum(a1);
          return (a0 === a1 || (cmd !== 'equal' && n0 !== null && n1 !== null && n0 === n1)) ? '1' : '0';
        }
        if (cmd === 'notequal' || cmd === 'not_equal' || cmd === 'neq' || cmd === '!=') {
          const n0 = parseBookCbsNum(a0); const n1 = parseBookCbsNum(a1);
          return (a0 !== a1 && !(cmd !== 'notequal' && cmd !== 'not_equal' && n0 !== null && n1 !== null && n0 === n1)) ? '1' : '0';
        }
        if (cmd === 'greater' || cmd === 'gt' || cmd === 'greaterthan' || cmd === 'greater_than' || cmd === '>') {
          const n0 = parseBookCbsNum(a0); const n1 = parseBookCbsNum(a1);
          return (n0 !== null && n1 !== null && n0 > n1) ? '1' : '0';
        }
        if (cmd === 'less' || cmd === 'lt' || cmd === 'lessthan' || cmd === 'less_than' || cmd === '<') {
          const n0 = parseBookCbsNum(a0); const n1 = parseBookCbsNum(a1);
          return (n0 !== null && n1 !== null && n0 < n1) ? '1' : '0';
        }
        if (cmd === 'greater_equal' || cmd === 'greaterequal' || cmd === 'gte' || cmd === 'greaterthanequal' || cmd === 'greater_than_equal' || cmd === '>=') {
          const n0 = parseBookCbsNum(a0); const n1 = parseBookCbsNum(a1);
          return (n0 !== null && n1 !== null && n0 >= n1) ? '1' : '0';
        }
        if (cmd === 'less_equal' || cmd === 'lessequal' || cmd === 'lte' || cmd === 'lessthanequal' || cmd === 'less_than_equal' || cmd === '<=') {
          const n0 = parseBookCbsNum(a0); const n1 = parseBookCbsNum(a1);
          return (n0 !== null && n1 !== null && n0 <= n1) ? '1' : '0';
        }
        if (cmd === 'any' || cmd === 'or') return args.some(isBookCbsTruthy) ? '1' : '0';
        if (cmd === 'all' || cmd === 'and') return (args.length > 0 && args.every(isBookCbsTruthy)) ? '1' : '0';
        if (cmd === 'not') return isBookCbsTruthy(a0) ? '0' : '1';
        if (cmd === 'trim') return args.join('::').trim();
        if (cmd === 'lower' || cmd === 'lowercase') return args.join('::').toLowerCase();
        if (cmd === 'upper' || cmd === 'uppercase') return args.join('::').toUpperCase();
        if (cmd === 'capitalize') { const s = args.join('::'); return s ? s[0].toUpperCase() + s.slice(1) : ''; }
        if (cmd === 'abs') return formatBookCbsNum(Math.abs(parseBookCbsNum(a0) ?? 0));
        if (cmd === 'round') return formatBookCbsNum(Math.round(parseBookCbsNum(a0) ?? 0));
        if (cmd === 'floor') return formatBookCbsNum(Math.floor(parseBookCbsNum(a0) ?? 0));
        if (cmd === 'ceil') return formatBookCbsNum(Math.ceil(parseBookCbsNum(a0) ?? 0));
        if (cmd === 'rem' || cmd === 'mod') { const l = parseBookCbsNum(a0) ?? 0; const r = parseBookCbsNum(a1) ?? 0; return r === 0 ? '0' : formatBookCbsNum(l % r); }
        if (cmd === 'min') { const nums = args.map(parseBookCbsNum).filter(n => n !== null); return nums.length ? formatBookCbsNum(Math.min(...nums)) : '0'; }
        if (cmd === 'max') { const nums = args.map(parseBookCbsNum).filter(n => n !== null); return nums.length ? formatBookCbsNum(Math.max(...nums)) : '0'; }
        if (cmd === 'sum') return formatBookCbsNum(args.reduce((acc, x) => acc + (parseBookCbsNum(x) ?? 0), 0));
        return `{{${inner}}}`;
      };

      let out = '';
      for (let i = 0; i < str.length;) {
        const openAt = str.indexOf('{{', i);
        if (openAt < 0) {
          out += str.slice(i);
          break;
        }
        out += str.slice(i, openAt);
        const p = findBookCbsClose(str, openAt);
        if (p < 0) {
          out += str.slice(openAt);
          break;
        }
        const rawInner = str.slice(openAt + 2, p);
        const trimmed = rawInner.trim();

        if (trimmed.startsWith('//')) {
          i = p + 2;
          continue;
        }

        if (/^#escape(?:::|\s|$)/i.test(trimmed)) {
          const parsed = parseBookBlockBranches(str, p + 2, true);
          if (parsed) {
            out += parsed.branches[0]?.body || '';
            i = parsed.endPos;
            continue;
          }
        }
        if (/^#(?:pure_display|puredisplay|pure)(?:::|\s|$)/i.test(trimmed)) {
          const parsed = parseBookBlockBranches(str, p + 2, true);
          if (parsed) {
            out += evalBookCBS(parsed.branches[0]?.body || '', ctx, depth + 1);
            i = parsed.endPos;
            continue;
          }
        }
        const funcM = /^#func(?:::|\s+)([\s\S]+)$/i.exec(trimmed);
        if (funcM) {
          const parsed = parseBookBlockBranches(str, p + 2, true);
          if (parsed) {
            const toks = funcM[1].split('::').flatMap(c => c.trim().split(/\s+/)).filter(Boolean);
            if (toks[0]) functions[toks[0]] = { data: (parsed.branches[0]?.body || '').trim(), params: toks.slice(1) };
            i = parsed.endPos;
            continue;
          }
        }
        const eachM = /^#each(?:::|\s+)([\s\S]+)$/i.exec(trimmed);
        if (eachM) {
          const parsed = parseBookBlockBranches(str, p + 2, true);
          if (parsed) {
            const eachArg = eachM[1].trim();
            const topParts = splitBookCbsTopLevelArgs(eachArg);
            let iterExpr = eachArg;
            let slotName = '';
            if (topParts.length >= 2) {
              iterExpr = topParts.slice(0, -1).join('::').trim();
              slotName = topParts[topParts.length - 1].trim();
            } else {
              let bd = 0; let wsStart = -1; let wsEnd = 0;
              for (let k = 0; k < eachArg.length;) {
                if (eachArg[k] === '{' && eachArg[k + 1] === '{') { bd += 1; k += 2; continue; }
                if (eachArg[k] === '}' && eachArg[k + 1] === '}') { bd = Math.max(0, bd - 1); k += 2; continue; }
                if (bd === 0 && /\s/.test(eachArg[k])) {
                  const s = k;
                  while (k < eachArg.length && /\s/.test(eachArg[k])) k += 1;
                  if (k < eachArg.length) { wsStart = s; wsEnd = k; }
                  continue;
                }
                k += 1;
              }
              if (wsStart >= 0) {
                iterExpr = eachArg.slice(0, wsStart).trim();
                slotName = eachArg.slice(wsEnd).trim();
              }
            }
            const rawList = evalBookCBS(iterExpr, ctx, depth + 1).trim();
            let items = [];
            if (rawList.startsWith('[')) {
              try { const a = JSON.parse(rawList); if (Array.isArray(a)) items = a.map(x => String(x ?? '')); } catch (_) {}
            } else if (/^-?\d+$/.test(rawList)) {
              const n = Number(rawList);
              if (n >= 0 && n <= 5000) items = Array.from({ length: n + 1 }, (_, idx) => String(idx));
            } else if (rawList) {
              items = rawList.split('::').filter(Boolean);
            }
            const tpl = (parsed.branches[0]?.body || '').replace(/^\r?\n/, '');
            const prevSlot = slotName ? slots[slotName] : undefined;
            let chunk = '';
            for (const item of items.slice(0, 2000)) {
              if (slotName) slots[slotName] = item;
              const rendered = evalBookCBS(tpl, ctx, depth + 1);
              if (rendered.trim()) chunk += rendered;
            }
            if (slotName) {
              if (prevSlot === undefined) delete slots[slotName];
              else slots[slotName] = prevSlot;
            }
            out += chunk;
            i = parsed.endPos;
            continue;
          }
        }
        const bm = /^\s*#(if_pure|if|when)(?:::|\s*)([\s\S]*)$/i.exec(rawInner);
        if (bm) {
          const parsed = parseBookBlockBranches(str, p + 2, false);
          if (parsed) {
            const tagType = bm[1].toLowerCase();
            const firstCond = bm[2];
            let chosen = '';
            let keepNl = false;
            for (let bi = 0; bi < parsed.branches.length; bi += 1) {
              const br = parsed.branches[bi];
              const condExpr = bi === 0 ? firstCond : br.cond;
              if (condExpr === '__ELSE__') {
                chosen = br.body;
                break;
              }
              const prevCondFlag = ctx.evalAssetsForCond;
              ctx.evalAssetsForCond = true;
              try {
                if (tagType === 'when') {
                  const wr = evalBookWhenDetail(condExpr, ctx, depth);
                  if (wr.matched) { chosen = br.body; keepNl = wr.keep; break; }
                } else if (isBookCbsTruthy(evalBookCBS(condExpr, ctx, depth + 1))) {
                  chosen = br.body;
                  break;
                }
              } finally {
                ctx.evalAssetsForCond = prevCondFlag;
              }
            }
            if (chosen) {
              const rendered = evalBookCBS(chosen, ctx, depth + 1);
              out += keepNl ? rendered : rendered.replace(/^\r?\n|\r?\n$/g, '');
            }
            i = parsed.endPos;
            continue;
          }
        }
        out += evalSimple(rawInner);
        i = p + 2;
      }

      if (preservedMacros.length) {
        out = out.replace(/\uE000LTMACRO_(\d+)\uE001/g, (_, idx) => preservedMacros[Number(idx)] || '');
      }
      return out;
    };

    const applyBookDisplayRegex = (text, ctx) => {
      let out = String(text ?? '').replace(/\r\n/g, '\n');
      const scripts = ctx?.displayScripts || [];
      if (!scripts.length) return out;
      for (const sc of scripts) {
        if (!sc || !sc.in || String(sc.out ?? '').startsWith('@@')) continue;
        const rawFlag = sc.ableFlag && sc.flag ? String(sc.flag) : '';
        const hasCbs = rawFlag.includes('<cbs>');
        const noEndNl = rawFlag.includes('<no_end_nl>');
        let rawOut = String(sc.out || '').replace(/\\n/g, '\n');
        if (noEndNl && rawOut.endsWith('\n')) rawOut = rawOut.slice(0, -1);
        let jsFlags = 'g';
        if (sc.ableFlag) {
          const added = (rawFlag.includes('<ignore_case>') ? 'i' : '')
            + (rawFlag.includes('<multiline>') ? 'm' : '')
            + (rawFlag.includes('<dotall>') ? 's' : '')
            + (rawFlag.includes('<global>') ? 'g' : '');
          const rawJs = rawFlag.replace(/<[^>]+>/g, '').replace(/[^dgimsuvy]/g, '');
          jsFlags = Array.from(new Set((rawJs + added).split(''))).join('');
          if (!jsFlags && !rawFlag.includes('<no_g>')) jsFlags = 'g';
          else if (!jsFlags.includes('g') && !rawFlag.includes('<no_g>')) jsFlags += 'g';
        }
        const pat = hasCbs ? evalBookCBS(sc.in, ctx) : String(sc.in);
        if (!pat) continue;
        try {
          const rx = new RegExp(pat, jsFlags);
          out = out.replace(rx, (...args) => {
            const full = args[0];
            const last = args[args.length - 1];
            const hasGroups = args.length >= 4 && typeof last === 'object' && last !== null && typeof args[args.length - 2] === 'string';
            const groups = hasGroups ? last : null;
            const inputStr = hasGroups ? args[args.length - 2] : last;
            const offset = hasGroups ? args[args.length - 3] : args[args.length - 2];
            const caps = hasGroups ? args.slice(1, -3) : args.slice(1, -2);
            const replaced = rawOut.replace(/\$(?:\$|&|`|'|<([^>]+)>|(\d{1,2}))/g, (tok, gName, numStr) => {
              if (tok === '$$') return '$';
              if (tok === '$&') return full;
              if (tok === '$`') return typeof inputStr === 'string' && typeof offset === 'number' ? inputStr.slice(0, offset) : '';
              if (tok === "$'") return typeof inputStr === 'string' && typeof offset === 'number' ? inputStr.slice(offset + full.length) : '';
              if (gName !== undefined) return groups && groups[gName] !== undefined ? String(groups[gName]) : '';
              const n = parseInt(numStr, 10);
              if (n === 0) return full;
              if (n >= 1 && n <= caps.length) return caps[n - 1] ?? '';
              return '';
            });
            return replaced.includes('{{') ? evalBookCBS(replaced, ctx) : replaced;
          });
        } catch (_) {}
      }
      return out;
    };

    const readActiveChatForBook = async () => {
      const api = getHostApi();
      let charName = 'Character';
      let chatName = '현재 대화';
      let rawMsgs = [];
      let charObj = null;
      let chatObj = null;
      let db = null;
      try {
        const ci = typeof api?.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex() : 0;
        const chi = typeof api?.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex() : 0;
        charObj = typeof api?.getCharacterFromIndex === 'function'
          ? await api.getCharacterFromIndex(ci)
          : await api?.getCharacter?.();
        chatObj = typeof api?.getChatFromIndex === 'function'
          ? await api.getChatFromIndex(ci, chi)
          : charObj?.chats?.[Number(chi) || 0];
        if (charObj?.name) charName = String(charObj.name);
        if (chatObj?.name) chatName = String(chatObj.name);
        if (Array.isArray(chatObj?.message)) rawMsgs = chatObj.message;
      } catch (_) {}
      if (typeof api?.getDatabase === 'function') {
        try {
          db = await api.getDatabase(['username', 'personas', 'selectedPersona', 'modules', 'enabledModules', 'moduleIntergration', 'customscript', 'globalChatVariables']);
        } catch (_) {
          db = null;
        }
      }
      const userName = resolveBookPersonaName(db, chatObj);
      const personas = Array.isArray(db?.personas) ? db.personas : [];
      const bindKey = String(chatObj?.bindedPersona || '').trim();
      const boundPersona = bindKey ? personas.find(p => p && String(p.id || '') === bindKey) : null;
      const selIdx = Number(db?.selectedPersona);
      const activePersona = boundPersona || (Number.isInteger(selIdx) && selIdx >= 0 ? personas[selIdx] : null);
      const allMods = Array.isArray(db?.modules) ? db.modules : [];
      const integrationIds = typeof db?.moduleIntergration === 'string'
        ? db.moduleIntergration.split(',').map(s => s.trim()).filter(Boolean)
        : [];
      const enabledSet = new Set([
        ...(Array.isArray(db?.enabledModules) ? db.enabledModules : []),
        ...(Array.isArray(chatObj?.modules) ? chatObj.modules : []),
        ...(Array.isArray(charObj?.modules) ? charObj.modules : []),
        ...(activePersona?.embeddedModule?.id ? [activePersona.embeddedModule.id] : []),
        ...integrationIds,
      ].filter(Boolean));
      const seenModIds = new Set();
      const enabledModules = [];
      for (const m of allMods) {
        if (!m) continue;
        const matched = enabledSet.has(m.id) || (m.namespace && enabledSet.has(m.namespace)) || (m.name && enabledSet.has(m.name));
        if (matched && !seenModIds.has(m.id)) {
          seenModIds.add(m.id);
          enabledModules.push(m);
        }
      }
      if (activePersona?.embeddedModule && !seenModIds.has(activePersona.embeddedModule.id)) {
        enabledModules.push(activePersona.embeddedModule);
      }
      const displayScripts = collectBookDisplayScripts(db, enabledModules, charObj);
      const findAssetPath = buildBookAssetLookup(charObj, enabledModules);
      const charAssetNames = (Array.isArray(charObj?.additionalAssets) ? charObj.additionalAssets : [])
        .map(a => (Array.isArray(a) ? a[0] : (a?.name || a?.key || '')))
        .filter(Boolean);
      const emotionNames = (Array.isArray(charObj?.emotionImages) ? charObj.emotionImages : [])
        .map(a => (Array.isArray(a) ? a[0] : (a?.name || a?.key || '')))
        .filter(Boolean);
      const baseVars = normalizeBookScriptVars(chatObj?.scriptstate);
      const globalVars = (db?.globalChatVariables && typeof db.globalChatVariables === 'object') ? db.globalChatVariables : {};
      const messages = rawMsgs
        .map((m, idx) => ({
          index: idx,
          role: String(m?.role || '').toLowerCase() === 'user' ? 'user' : 'char',
          name: String(m?.name || (String(m?.role || '').toLowerCase() === 'user' ? userName : charName)),
          text: String(m?.data ?? m?.content ?? ''),
          chatId: String(m?.chatId || `msg-${idx}`),
        }))
        .filter(m => m.text.trim());
      return {
        charName,
        chatName,
        userName,
        messages,
        displayScripts,
        findAssetPath,
        enabledModules,
        charAssetNames,
        emotionNames,
        baseVars,
        globalVars,
      };
    };

    const stripBookAuxNoise = (raw) => String(raw || '')
      .replace(/<!--[\s\S]*?-->/gi, '')
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '')
      .replace(/<(?:sr-status|statusdata|thought|thinking|think|thoughts|ooc)\b[^>]*>[\s\S]*?<\/(?:sr-status|statusdata|thought|thinking|think|thoughts|ooc)>/gi, '')
      .replace(/<(?:sr-status|statusdata)\b[^>]*$/gim, '')
      .replace(/<(?:sr-status|statusdata)\b[^>\n]*\/?>/gi, '');

    const isSafeBookImgUrl = (url) => {
      const u = String(url || '').trim();
      if (!u) return false;
      if (/^(?:javascript|vbscript):/i.test(u)) return false;
      return /^(?:https?:\/\/|\/|\.\/|\.\.\/|blob:|data:image\/)/i.test(u);
    };

    // Parses markdown ![alt](url) while preserving balanced parentheses (e.g., data:image/svg+xml or Wiki URLs).
    const replaceMarkdownImages = (input, onMatch) => {
      let out = '';
      let i = 0;
      const n = input.length;
      while (i < n) {
        if (input[i] === '!' && input[i + 1] === '[') {
          const closeBracket = input.indexOf(']', i + 2);
          if (closeBracket >= 0 && input[closeBracket + 1] === '(') {
            let depth = 1;
            let k = closeBracket + 2;
            while (k < n && depth > 0) {
              const ch = input[k];
              if (ch === '\\') { k += 2; continue; }
              if (ch === '\n') break;
              if (ch === '(') depth += 1;
              else if (ch === ')') depth -= 1;
              k += 1;
            }
            if (depth === 0) {
              const alt = input.slice(i + 2, closeBracket);
              let rawSrc = input.slice(closeBracket + 2, k - 1).trim();
              if (rawSrc.startsWith('<') && rawSrc.endsWith('>')) rawSrc = rawSrc.slice(1, -1).trim();
              out += onMatch(alt, rawSrc);
              i = k;
              continue;
            }
          }
        }
        out += input[i];
        i += 1;
      }
      return out;
    };

    const collectClassBgUrlsFromHtmlStyle = (htmlText) => {
      const map = new Map();
      const styleRx = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
      let sm;
      while ((sm = styleRx.exec(String(htmlText || ''))) !== null) {
        const css = String(sm[1] || '').replace(/\/\*[\s\S]*?\*\//g, '');
        const ruleRx = /([^{}]+)\{([^{}]*)\}/g;
        let rm;
        while ((rm = ruleRx.exec(css)) !== null) {
          const body = rm[2] || '';
          if (!/url\s*\(/i.test(body)) continue;
          const urls = [];
          const urlRx = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^)'"\s][^)'"]*?))\s*\)/gi;
          let um;
          while ((um = urlRx.exec(body)) !== null) {
            const target = String(um[1] ?? um[2] ?? um[3] ?? '').trim();
            if (!target || /\.(?:woff2?|ttf|otf|eot)(?:[?#].*)?$/i.test(target) || /^data:font\//i.test(target)) continue;
            urls.push(target);
          }
          if (!urls.length) continue;
          for (const sel of splitSelectorList(rm[1] || '')) {
            const clsRx = /\.([a-zA-Z0-9_-]+)/g;
            let cm;
            while ((cm = clsRx.exec(sel)) !== null) {
              const cls = cm[1];
              if (!map.has(cls)) map.set(cls, []);
              for (const u of urls) {
                if (!map.get(cls).includes(u)) map.get(cls).push(u);
              }
            }
          }
        }
      }
      return map;
    };

    const prepareBookTurn = (rawText, bookCtx = null, msgIdx = 0) => {
      let txt = String(rawText || '');
      if (bookCtx) {
        const cCtx = {
          userName: bookCtx.userName || 'User',
          charName: bookCtx.charName || 'Character',
          chatIndex: msgIdx,
          lastMessageId: Math.max(0, (bookCtx.messages?.length || 1) - 1),
          vars: bookCtx.vars || (bookCtx.vars = Object.create(null)),
          tempVars: Object.create(null),
          globalVars: bookCtx.globalVars || {},
          displayScripts: bookCtx.displayScripts || [],
          enabledModules: bookCtx.enabledModules || [],
          charAssetNames: bookCtx.charAssetNames || [],
          emotionNames: bookCtx.emotionNames || [],
          findAssetPath: bookCtx.findAssetPath || null,
        };
        if (txt.includes('{{')) txt = evalBookCBS(txt, cCtx);
        if (cCtx.displayScripts.length) txt = applyBookDisplayRegex(txt, cCtx);
        if (txt.includes('{{')) txt = evalBookCBS(txt, cCtx);
      }

      const classBgMap = collectClassBgUrlsFromHtmlStyle(txt);
      const imgs = [];
      const resolveRefDescriptor = (rawRef, alt = '', forcedKind = '') => {
        const clean = String(rawRef || '').trim();
        if (!clean || /^__LTB_EMPTY__$/.test(clean)) return null;
        if (forcedKind === 'inlay') return { kind: 'inlay', ref: clean, assetPath: '', alt };
        if (isSafeBookImgUrl(clean)) return { kind: 'url', ref: clean, assetPath: '', alt };
        let decoded = clean;
        if (decoded.includes('%')) {
          try { decoded = decodeURIComponent(decoded); } catch (_) {}
        }
        if (/^assets\/[^\s"'<>]+$/i.test(decoded) && !decoded.includes('..')) {
          return { kind: 'asset', ref: decoded, assetPath: decoded, alt };
        }
        const matchedPath = bookCtx?.findAssetPath?.(decoded) || (decoded !== clean ? bookCtx?.findAssetPath?.(clean) : null) || null;
        if (matchedPath) return { kind: 'asset', ref: clean, assetPath: matchedPath, alt };
        return null;
      };
      const registerImgDesc = (desc) => {
        if (!desc) return '';
        const tok = `\uE000LTBIMG_${imgs.length}\uE001`;
        imgs.push(desc);
        return tok;
      };
      const isInsideAttrOrCss = (s, idx) => {
        const before = s.slice(Math.max(0, idx - 320), idx);
        return /(?:src|href|background|poster)\s*=\s*["']?[^"'>]*$/i.test(before) || /url\(\s*["']?[^"')]*$/i.test(before);
      };

      // Pass 1: RisuAI asset & inlay macros (`<img=name>`, `{{img::...}}`, `{{inlay::...}}`, etc.)
      const macroRe = /<img\s*=\s*(?:"([^"]+)"|'([^']+)'|([^"'\s>]+))\s*\/?>|\{\{(?:(inlay|inlayed|inlayeddata)|(img|raw|path|asset|image|emotion))::([^}]+)\}\}/gi;
      let macroOut = '';
      let cursor = 0;
      let mm;
      while ((mm = macroRe.exec(txt)) !== null) {
        macroOut += txt.slice(cursor, mm.index);
        cursor = macroRe.lastIndex;
        const eqName = mm[1] || mm[2] || mm[3] || '';
        const inlayKind = mm[4] || '';
        const assetKind = mm[5] || '';
        const rawArg = (eqName || mm[6] || '').trim();
        const inAttr = !eqName && isInsideAttrOrCss(txt, mm.index);
        const kind = inlayKind ? 'inlay' : 'asset';
        const isUrlMacro = !inlayKind && /^(?:raw|path)$/i.test(assetKind);
        if (inAttr || isUrlMacro) {
          macroOut += `\uE002LTBREF_${kind}:${encodeURIComponent(rawArg)}\uE003`;
        } else {
          const desc = resolveRefDescriptor(rawArg, rawArg, inlayKind ? 'inlay' : '');
          macroOut += desc ? registerImgDesc(desc) : '';
        }
      }
      txt = macroOut + txt.slice(cursor);

      // Decode any \uE002LTBREF_ marker inside an extracted string
      const parseMaybeRef = (rawVal, alt = '') => {
        const val = String(rawVal || '').trim();
        const rm = /^\uE002LTBREF_(inlay|asset):([^\uE003]+)\uE003$/.exec(val);
        if (rm) {
          let inner = rm[2];
          try { inner = decodeURIComponent(inner); } catch (_) {}
          return resolveRefDescriptor(inner, alt, rm[1] === 'inlay' ? 'inlay' : '');
        }
        return resolveRefDescriptor(val, alt, '');
      };

      // Pass 2: Markdown ![alt](url)
      txt = replaceMarkdownImages(txt, (alt, src) => {
        const desc = parseMaybeRef(src, alt);
        return desc ? registerImgDesc(desc) : '';
      });

      // Pass 3: <img ... src="...">
      txt = txt.replace(/<img\b([^>]*)>/gi, (_, attrs) => {
        const srcM = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
        const altM = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
        const rawSrc = srcM ? (srcM[1] || srcM[2] || srcM[3] || '') : '';
        const rawAlt = altM ? (altM[1] || altM[2] || altM[3] || '') : '';
        const desc = parseMaybeRef(rawSrc, rawAlt);
        return desc ? registerImgDesc(desc) : '';
      });

      // Pass 3.5: Custom asset tags (e.g., <sr-img outfit="nude" emotion="crying" place="home_living"/>, <sr-img key="bed_close"/>)
      const parseTagAttrs = (attrStr) => {
        const attrs = {};
        const attrRx = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s/>]+))/g;
        let am;
        while ((am = attrRx.exec(String(attrStr || ''))) !== null) {
          attrs[am[1].toLowerCase()] = String(am[2] ?? am[3] ?? am[4] ?? '').trim();
        }
        return attrs;
      };
      const cleanVal = (v) => {
        const s = String(v || '').trim();
        return (!s || /^(?:none|null|undefined)$/i.test(s)) ? '' : s;
      };
      txt = txt.replace(/<([a-z][a-z0-9]*-(?:img|image|cg|pic|illust|portrait|sprite))\b([^>]*?)(?:\/>|>(?:\s*<\/\1>)?)/gi, (_, _tag, rawAttrs) => {
        const a = parseTagAttrs(rawAttrs);
        const direct = cleanVal(a.src || a.key || a.name || a.file || a.img);
        if (direct) {
          const directDesc = resolveRefDescriptor(direct, direct, '');
          if (directDesc) return registerImgDesc(directDesc);
          const tokMatch = bookCtx?.findAssetPath?.findByTokens?.([direct]);
          if (tokMatch) return registerImgDesc({ kind: 'asset', ref: direct, assetPath: tokMatch, alt: direct });
          return '';
        }
        const outfit = cleanVal(a.outfit || a.clothes || a.costume);
        const emotion = cleanVal(a.emotion || a.expr || a.expression || a.mood || a.face || a.pose);
        const place = cleanVal(a.place || a.bg || a.background || a.location || a.loc || a.scene);
        const findTok = bookCtx?.findAssetPath?.findByTokens;
        if (typeof findTok !== 'function' || (!outfit && !emotion && !place)) return '';
        const alt = [outfit, emotion, place].filter(Boolean).join('_');
        if (place && (outfit || emotion)) {
          const combined = findTok([outfit, emotion, place].filter(Boolean));
          if (combined) return registerImgDesc({ kind: 'asset', ref: combined, assetPath: combined, alt });
          const fgPath = (outfit && emotion ? findTok([outfit, emotion]) : null)
            || (emotion ? findTok([emotion], outfit ? [outfit] : []) : null)
            || (outfit ? findTok([outfit], ['default']) : null);
          const bgPath = findTok([place], ['bg', 'place', 'room', 'background'], [outfit, emotion].filter(Boolean));
          if (fgPath && bgPath && fgPath !== bgPath) {
            return registerImgDesc({ kind: 'asset', assetPath: fgPath, bgAssetPath: bgPath, ref: fgPath, alt });
          }
          if (fgPath) return registerImgDesc({ kind: 'asset', ref: fgPath, assetPath: fgPath, alt });
          if (bgPath) return registerImgDesc({ kind: 'asset', ref: bgPath, assetPath: bgPath, alt });
          return '';
        }
        const fgOnly = (outfit && emotion ? findTok([outfit, emotion]) : null)
          || (emotion ? findTok([emotion], outfit ? [outfit] : []) : null)
          || (outfit ? findTok([outfit], ['default']) : null)
          || (place ? findTok([place], ['bg', 'place', 'room', 'background']) : null);
        return fgOnly ? registerImgDesc({ kind: 'asset', ref: fgOnly, assetPath: fgOnly, alt }) : '';
      });

      // Pass 4: Inline style="...url(...)..." and bot <style> class background URLs
      const extractUrlsFromStyleText = (styleStr) => {
        const found = [];
        const urlRx = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^)'"\s][^)'"]*?))\s*\)/gi;
        let um;
        while ((um = urlRx.exec(String(styleStr || ''))) !== null) {
          const rawUrl = String(um[1] ?? um[2] ?? um[3] ?? '').trim();
          if (!rawUrl || /^data:font\//i.test(rawUrl) || /\.(?:woff2?|ttf|otf|eot)(?:[?#].*)?$/i.test(rawUrl)) continue;
          const desc = parseMaybeRef(rawUrl, '');
          if (desc) found.push(desc);
        }
        return found;
      };

      txt = txt.replace(/<([a-zA-Z0-9-]+)\b([^>]*)>/gi, (fullTag, tagName, attrs) => {
        const lower = String(tagName || '').toLowerCase();
        if (lower === 'style' || lower === 'script' || lower === 'img') return fullTag;
        const addedDescs = [];
        const seenKeys = new Set();
        const pushDesc = (d) => {
          const dk = `${d.kind}:${d.assetPath || d.ref}`;
          if (!seenKeys.has(dk)) { seenKeys.add(dk); addedDescs.push(d); }
        };
        const styleAttrM = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs || '');
        if (styleAttrM) {
          for (const d of extractUrlsFromStyleText(styleAttrM[1] ?? styleAttrM[2] ?? '')) pushDesc(d);
        }
        if (classBgMap.size) {
          const clsM = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs || '');
          if (clsM) {
            const clsTokens = String(clsM[1] ?? clsM[2] ?? '').trim().split(/\s+/);
            for (const ct of clsTokens) {
              const bare = ct.replace(/^x-risu-/, '');
              const urls = classBgMap.get(ct) || classBgMap.get(bare);
              if (!urls) continue;
              for (const u of urls) {
                const d = parseMaybeRef(u, '');
                if (d) pushDesc(d);
              }
            }
          }
        }
        if (!addedDescs.length) return fullTag;
        return `${fullTag}${addedDescs.map(registerImgDesc).join('')}`;
      });

      // Pass 5: Strip auxiliary blocks & remaining HTML tags cleanly
      txt = stripBookAuxNoise(txt)
        .replace(/\uE002LTBREF_(?:inlay|asset):[^\uE003]+\uE003/g, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?(?:div|p|section|article|aside|figure|blockquote|li|tr|h[1-6])\b[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '');

      return { cleanText: txt, imgs };
    };

    const collectBookPendingRefs = (preparedList) => {
      const refs = [];
      const seen = new Set();
      for (const prep of preparedList || []) {
        for (const item of prep?.imgs || []) {
          if (!item || item.kind === 'url') continue;
          if (item.assetPath) {
            const refKey = item.kind === 'inlay' ? `inlay:${item.ref}` : `asset:${item.assetPath}`;
            if (!bookAssetUrlCache.has(refKey) && !seen.has(refKey)) {
              seen.add(refKey);
              refs.push({ kind: item.kind, ref: item.kind === 'inlay' ? item.ref : item.assetPath, cacheKey: refKey });
            }
          }
          if (item.bgAssetPath) {
            const bgKey = `asset:${item.bgAssetPath}`;
            if (!bookAssetUrlCache.has(bgKey) && !seen.has(bgKey)) {
              seen.add(bgKey);
              refs.push({ kind: 'asset', ref: item.bgAssetPath, cacheKey: bgKey });
            }
          }
        }
      }
      return refs;
    };

    const preloadBookAssetsForTurnData = async (preparedList, maxInline = 24, timeoutMs = 260) => {
      const api = getHostApi();
      const pending = collectBookPendingRefs(preparedList).slice(0, maxInline);
      if (!pending.length) return;
      const runBatch = async () => {
        let idx = 0;
        const worker = async () => {
          while (idx < pending.length) {
            const cur = pending[idx++];
            if (cur.kind === 'inlay') await loadBookInlayUrl(cur.ref, api);
            else await loadBookAssetUrl(cur.ref, api);
          }
        };
        const pool = [];
        for (let w = 0; w < Math.min(4, pending.length); w += 1) pool.push(worker());
        await Promise.all(pool);
      };
      await Promise.race([
        runBatch(),
        new Promise(resolve => setTimeout(resolve, timeoutMs)),
      ]);
    };

    const renderPreparedBookTurnHtml = (prep, stealthMode) => {
      const formatSpan = (line) => {
        let s = escHtml(line);
        s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
        s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
        s = s.replace(/(&quot;[^&\n]{1,240}?&quot;|“[^”\n]{1,240}?”)/g, '<span class="ltb-quote">$1</span>');
        s = s.replace(/(‘[^’\n]{1,240}?’)/g, '<span class="ltb-quote2">$1</span>');
        s = s.replace(/(^|[\s(])(&#39;[^&\n]{1,200}?&#39;)(?=$|[\s.,!?…)])/g, '$1<span class="ltb-quote2">$2</span>');
        return s;
      };

      const blocks = String(prep?.cleanText || '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
      const rendered = blocks.map((blk) => {
        if (/^---+$/.test(blk)) return '<hr style="border:0;border-top:1px solid var(--ltb-border);margin:10px 0">';
        const lines = blk.split(/\n/).map(formatSpan).join('<br>');
        return `<p>${lines}</p>`;
      }).join('');

      const imgs = prep?.imgs || [];
      return rendered.replace(/\uE000LTBIMG_(\d+)\uE001/g, (_, idxStr) => {
        const item = imgs[Number(idxStr)];
        if (!item || stealthMode === 'hide') return '';
        const safeAlt = escHtml(item.alt || '');
        const blur = stealthMode === 'blur';
        const veil = blur ? '<span class="ltb-img-veil">🌫️ 클릭하여 보기</span>' : '';
        if (item.bgAssetPath && item.assetPath) {
          const fgSrc = bookAssetUrlCache.get(`asset:${item.assetPath}`) || '';
          const bgSrc = bookAssetUrlCache.get(`asset:${item.bgAssetPath}`) || '';
          const loadingCls = (!fgSrc || !bgSrc) ? ' is-loading' : '';
          const bgTag = bgSrc
            ? `<img class="ltb-img-bg" src="${escHtml(bgSrc)}" alt="" loading="eager">`
            : `<img class="ltb-img-bg" data-ltb-pending-kind="asset" data-ltb-pending-ref="${escHtml(item.bgAssetPath)}" alt="">`;
          const fgTag = fgSrc
            ? `<img class="ltb-img ltb-img-fg" src="${escHtml(fgSrc)}" alt="${safeAlt}" loading="eager">`
            : `<img class="ltb-img ltb-img-fg" data-ltb-pending-kind="asset" data-ltb-pending-ref="${escHtml(item.assetPath)}" alt="${safeAlt}">`;
          return `<div class="ltb-img-wrap ltb-img-layered${loadingCls}"${blur ? ' data-ltb-reveal="1"' : ''}>${bgTag}${fgTag}${veil}</div>`;
        }
        let resolvedSrc = '';
        if (item.kind === 'url') {
          resolvedSrc = item.ref;
        } else {
          const cacheKey = item.kind === 'inlay' ? `inlay:${item.ref}` : `asset:${item.assetPath}`;
          resolvedSrc = bookAssetUrlCache.get(cacheKey) || '';
        }
        if (resolvedSrc) {
          return `<div class="ltb-img-wrap"${blur ? ' data-ltb-reveal="1"' : ''}><img class="ltb-img" src="${escHtml(resolvedSrc)}" alt="${safeAlt}" loading="eager">${veil}</div>`;
        }
        const pendingRef = item.kind === 'inlay' ? item.ref : item.assetPath;
        if (!pendingRef) return '';
        return `<div class="ltb-img-wrap is-loading" data-ltb-pending-kind="${escHtml(item.kind)}" data-ltb-pending-ref="${escHtml(pendingRef)}"${blur ? ' data-ltb-reveal="1"' : ''}><img class="ltb-img" alt="${safeAlt}">${veil}</div>`;
      });
    };

    const buildBookPreparedTurns = (messages, bookCtx = null) => {
      if (bookCtx && bookCtx.baseVars) {
        bookCtx.vars = { ...bookCtx.baseVars };
      }
      return (messages || []).map((m, idx) => prepareBookTurn(m.text, bookCtx, m.index ?? idx));
    };

    const buildBookColumnsHtml = (messages, charName, stealthMode, preparedList = null, bookCtx = null) => {
      if (!messages.length) return '<div class="ltb-empty">아직 읽을 대화가 없습니다.</div>';
      const prepArr = preparedList || buildBookPreparedTurns(messages, bookCtx);
      let userTurn = 0;
      return messages.map((m, i) => {
        if (m.role === 'user') userTurn += 1;
        const turnTag = m.role === 'user'
          ? `나${userTurn > 0 ? ` · Turn ${userTurn}` : ''}`
          : `${m.name || charName}${userTurn > 0 ? ` · Turn ${userTurn}` : ' · 프롤로그'}`;
        const bodyHtml = renderPreparedBookTurnHtml(prepArr[i], stealthMode) || '<p></p>';
        return `<div class="${m.role === 'user' ? 'ltb-user-block' : 'ltb-char-block'}" data-msg-idx="${m.index}"><div class="ltb-turn-tag">${escHtml(turnTag)}</div>${bodyHtml}</div>`;
      }).join('');
    };

    const updateBookNavUI = () => {
      if (!bookState?.el) return;
      const root = bookState.el;
      const prevBtn = root.querySelector('[data-ltb-act="prev"]');
      const nextBtn = root.querySelector('[data-ltb-act="next"]');
      const labelEl = root.querySelector('[data-ltb-part="page-label"]');
      const rulerEl = root.querySelector('[data-ltb-part="ruler"]');
      const rangeEl = root.querySelector('[data-ltb-part="jump-range"]');
      const previewEl = root.querySelector('[data-ltb-part="jump-preview"]');
      const cur = bookState.spreadIdx;
      const totalSp = Math.max(1, bookState.totalSpreads);
      const totalPg = Math.max(1, bookState.totalPages);
      if (prevBtn) prevBtn.disabled = cur <= 0;
      if (nextBtn) nextBtn.disabled = cur >= totalSp - 1;
      if (labelEl) {
        if (bookState.singlePage) {
          labelEl.textContent = `${cur + 1} / ${totalSp}쪽`;
        } else {
          const leftP = cur * 2 + 1;
          const rightP = Math.min(totalPg, leftP + 1);
          labelEl.textContent = `${leftP === rightP ? leftP : `${leftP}-${rightP}`}쪽 (${cur + 1} / ${totalSp} 펼침)`;
        }
      }
      if (rangeEl) {
        rangeEl.max = String(totalSp);
        rangeEl.value = String(cur + 1);
      }
      if (previewEl) previewEl.textContent = `${cur + 1} / ${totalSp} 펼침`;
      if (rulerEl) {
        const maxTicks = 40;
        const count = Math.min(totalSp, maxTicks);
        const activeTick = totalSp <= maxTicks
          ? cur
          : Math.round((cur / Math.max(1, totalSp - 1)) * (maxTicks - 1));
        if (rulerEl._ltbTotal !== totalSp || (rulerEl.children?.length || 0) !== count) {
          let html = '';
          for (let t = 0; t < count; t += 1) {
            const sp = totalSp <= maxTicks ? t : Math.round((t / Math.max(1, count - 1)) * (totalSp - 1));
            html += `<div class="ltb-tick${t === activeTick ? ' is-active' : ''}" data-ltb-spread="${sp}"></div>`;
          }
          rulerEl.innerHTML = html;
          rulerEl._ltbTotal = totalSp;
          rulerEl._ltbActive = activeTick;
        } else if (rulerEl._ltbActive !== activeTick) {
          rulerEl.children[rulerEl._ltbActive]?.classList?.remove('is-active');
          rulerEl.children[activeTick]?.classList?.add('is-active');
          rulerEl._ltbActive = activeTick;
        }
      }
    };

    const goToBookSpread = (nextIdx, animate = false) => {
      if (!bookState?.el) return null;
      const totalSp = Math.max(1, bookState.totalSpreads);
      const prev = bookState.spreadIdx;
      const clamped = Math.max(0, Math.min(totalSp - 1, Math.trunc(Number(nextIdx) || 0)));
      bookState.spreadIdx = clamped;
      const vp = bookState.el.querySelector('[data-ltb-part="viewport"]');
      if (vp) {
        const colsPer = bookState.singlePage ? 1 : 2;
        const measuredOff = Array.isArray(bookState.colOffsets) ? bookState.colOffsets[clamped * colsPer] : undefined;
        const targetLeft = measuredOff !== undefined ? measuredOff : Math.round(clamped * (bookState.spreadStride || 0));
        try { vp.scrollLeft = targetLeft; } catch (_) {}
      }
      const leaf = bookState.el.querySelector('[data-ltb-part="flip-leaf"]');
      if (animate && leaf && clamped !== prev) {
        if (bookState.flipTimer) { clearTimeout(bookState.flipTimer); bookState.flipTimer = null; }
        leaf.classList?.remove?.('flip-next', 'flip-prev');
        leaf.classList?.add?.(clamped > prev ? 'flip-next' : 'flip-prev');
        bookState.flipTimer = setTimeout(() => {
          if (bookState) bookState.flipTimer = null;
          leaf.classList?.remove?.('flip-next', 'flip-prev');
        }, 200);
      }
      updateBookNavUI();
      return { ok: true, spreadIdx: bookState.spreadIdx, totalSpreads: totalSp, totalPages: bookState.totalPages };
    };

    const flipBookPage = (delta = 1) => {
      if (!bookState) return { ok: false, reason: 'book_not_open' };
      return goToBookSpread(bookState.spreadIdx + (Number(delta) < 0 ? -1 : 1), true);
    };

    const layoutBookSpreads = (jumpEnd = false) => {
      if (!bookState?.el) return;
      const root = bookState.el;
      const frame = root.querySelector('[data-ltb-part="frame"]');
      const vp = root.querySelector('[data-ltb-part="viewport"]');
      const cols = root.querySelector('[data-ltb-part="columns"]');

      const frameW = Number(frame?.clientWidth || 0);
      const vpH = Number(vp?.clientHeight || 0);
      if (frame && vp && cols && frameW >= 120 && vpH >= 120) {
        const oldPad = cols.querySelector?.('#ltb-end-pad') || root.querySelector?.('#ltb-end-pad');
        try { oldPad?.remove?.(); } catch (_) {}

        const single = frameW < 700;
        const colsPer = single ? 1 : 2;
        const gap = single ? 32 : 76;
        const margin = single ? 32 : 80;
        const colW = Math.floor(Math.max(180, (frameW - margin - gap * (colsPer - 1)) / colsPer) / 4) * 4;
        const evenW = colW * colsPer + gap * (colsPer - 1);
        const vpCs = typeof getComputedStyle === 'function' ? getComputedStyle(vp) : null;
        const vpPadY = vpCs ? ((parseFloat(vpCs.paddingTop) || 0) + (parseFloat(vpCs.paddingBottom) || 0)) : 24;
        const colH = Math.max(160, Math.floor(vpH - (Number.isFinite(vpPadY) && vpPadY > 0 ? vpPadY : 24)));

        bookState.singlePage = single;
        frame.classList?.toggle?.('is-single', single);
        if (vp.style) vp.style.width = `${evenW}px`;
        if (cols.style) {
          cols.style.width = `${evenW}px`;
          cols.style.height = `${colH}px`;
          cols.style.columnWidth = `${colW}px`;
          cols.style.columnCount = String(colsPer);
          cols.style.columnGap = `${gap}px`;
          cols.style.columnFill = 'auto';
        }

        const theoStep = colW + gap;
        const vpRect = typeof vp.getBoundingClientRect === 'function' ? vp.getBoundingClientRect() : null;
        const measured = [];
        const stepSamples = [];
        const fullWidthSamples = [];
        let maxContentCol = 0;
        if (vpRect && typeof cols.querySelectorAll === 'function') {
          cols.querySelectorAll('.ltb-char-block, .ltb-user-block').forEach((el) => {
            const rects = el.getClientRects ? el.getClientRects() : (el.getBoundingClientRect ? [el.getBoundingClientRect()] : []);
            for (let i = 0; i < rects.length; i += 1) {
              const r = rects[i];
              if (!r || r.width < 2 || r.height < 2) continue;
              const absLeft = (r.left - vpRect.left) + (vp.scrollLeft || 0);
              if (absLeft < -8) continue;
              const cIdx = Math.round(absLeft / theoStep);
              if (cIdx < 0) continue;
              if (cIdx > maxContentCol) maxContentCol = cIdx;
              if (Math.abs(r.width - colW) > 4) continue;
              if (Math.abs(absLeft - cIdx * theoStep) > Math.max(4, cIdx * 0.15)) continue;
              fullWidthSamples.push([cIdx, Math.max(0, Math.floor(absLeft))]);
              if (cIdx >= 2) stepSamples.push(absLeft / cIdx);
            }
          });
        }
        let actualStep = theoStep;
        if (stepSamples.length > 0) {
          stepSamples.sort((a, b) => a - b);
          const med = stepSamples[Math.floor(stepSamples.length / 2)];
          if (Math.abs(med - theoStep) <= 0.75) actualStep = med;
        }
        for (let i = 0; i < fullWidthSamples.length; i += 1) {
          const [cIdx, floored] = fullWidthSamples[i];
          if (Math.abs(floored - cIdx * actualStep) <= 4) {
            if (measured[cIdx] === undefined || floored < measured[cIdx]) measured[cIdx] = floored;
          }
        }
        bookState.colOffsets = measured;
        bookState.colStep = actualStep;
        bookState.spreadStride = actualStep * colsPer;

        const estFromWidth = Math.max(1, Math.ceil((Number(cols.scrollWidth || evenW) - 4) / actualStep));
        const totalPages = Math.max(1, maxContentCol + 1, estFromWidth);
        const totalSpreads = Math.max(1, Math.ceil(totalPages / colsPer));
        bookState.totalPages = totalPages;
        bookState.totalSpreads = totalSpreads;

        const ownerDoc = root.ownerDocument || pluginDoc();
        if (ownerDoc?.createElement && typeof cols.appendChild === 'function') {
          if (!single && (totalPages % 2 === 1)) {
            const pad = ownerDoc.createElement('div');
            pad.id = 'ltb-end-pad';
            pad.style.cssText = 'break-before:column;-webkit-column-break-before:always;height:1px;width:100%;pointer-events:none;';
            cols.appendChild(pad);
          } else if (Number(cols.scrollWidth || 0) < (totalSpreads - 1) * bookState.spreadStride + evenW - 2) {
            const pad = ownerDoc.createElement('div');
            pad.id = 'ltb-end-pad';
            pad.style.cssText = 'width:100%;height:1px;pointer-events:none;';
            cols.appendChild(pad);
          }
        }
        bookState.hasMeasuredLayout = true;

        let target = bookState.spreadIdx;
        if (bookState.pendingJump !== null && bookState.pendingJump !== undefined) {
          target = bookState.pendingJump === 'end' ? (totalSpreads - 1) : Number(bookState.pendingJump);
          bookState.pendingJump = null;
        } else if (jumpEnd) {
          target = totalSpreads - 1;
        }
        goToBookSpread(target, false);
        return;
      }

      // Headless / hidden-container fallback where clientWidth/scrollWidth are not measured yet.
      bookState.singlePage = false;
      bookState.colOffsets = [];
      bookState.colStep = 420;
      bookState.spreadStride = 840;
      bookState.totalPages = Math.max(2, bookState.messageCount * 2);
      bookState.totalSpreads = Math.max(1, Math.ceil(bookState.totalPages / 2));
      const target = jumpEnd ? (bookState.totalSpreads - 1) : (
        bookState.pendingJump === 'end' ? (bookState.totalSpreads - 1)
          : (bookState.pendingJump !== null && bookState.pendingJump !== undefined ? Number(bookState.pendingJump) : bookState.spreadIdx)
      );
      goToBookSpread(target, false);
    };

    const scheduleBookLayout = (delayMs = 30) => {
      if (!bookState || bookState.layoutTimer) return;
      bookState.layoutTimer = setTimeout(() => {
        if (!bookState) return;
        bookState.layoutTimer = null;
        layoutBookSpreads(false);
      }, delayMs);
    };

    const collectLiveDomChatImages = async () => {
      const doc = rootDoc || await ensureRootDocument().catch(() => null);
      if (!doc) return [];
      const readText = (el) => getElText(el);
      const readAttr = async (el, k) => {
        if (!el) return '';
        if (k === 'style' && typeof el.getStyleAttribute === 'function') {
          try { return String((await el.getStyleAttribute()) || ''); } catch (_) {}
        }
        try {
          if (typeof el.getAttribute === 'function') return String((await el.getAttribute(k)) || '');
        } catch (_) {}
        return '';
      };
      const extractStyleImgUrls = (styleStr) => {
        const urls = [];
        const rx = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^)'"\s][^)'"]*?))\s*\)/gi;
        let m;
        while ((m = rx.exec(String(styleStr || ''))) !== null) {
          const u = String(m[1] ?? m[2] ?? m[3] ?? '').trim();
          if (!u || /\.(?:woff2?|ttf|otf|eot)(?:[?#].*)?$/i.test(u) || /^data:font\//i.test(u)) continue;
          if (isSafeBookImgUrl(u)) urls.push(u);
        }
        return urls;
      };
      const extractHtmlImgUrls = (htmlStr) => {
        const found = [];
        const s = String(htmlStr || '');
        const imgRx = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
        let m;
        while ((m = imgRx.exec(s)) !== null) {
          const u = String(m[1] ?? m[2] ?? m[3] ?? '').trim();
          if (u && isSafeBookImgUrl(u)) found.push(u);
        }
        return found;
      };
      let chatEls = await unwrapArray(await doc.querySelectorAll?.('.default-chat-screen .risu-chat'));
      if (!chatEls.length) {
        chatEls = await unwrapArray(await doc.querySelectorAll?.('.default-chat-screen .chat-message-container'));
      }
      const out = [];
      for (const el of chatEls) {
        try {
          const textNode = (await el.querySelector?.('.chattext')) || el;
          const norm = (await readText(textNode)).replace(/\s+/g, '');
          const urls = [];
          const seenUrl = new Set();
          const pushUrl = (u) => {
            if (u && isSafeBookImgUrl(u) && !seenUrl.has(u)) { seenUrl.add(u); urls.push(u); }
          };
          // RisuAI SafeElement blocks getAttribute('src'), so prefer getInnerHTML() first.
          if (typeof textNode.getInnerHTML === 'function') {
            try {
              const rawHtml = String((await textNode.getInnerHTML()) || '');
              if (rawHtml) {
                for (const u of extractHtmlImgUrls(rawHtml)) pushUrl(u);
                for (const u of extractStyleImgUrls(rawHtml)) pushUrl(u);
              }
            } catch (_) {}
          }
          if (!urls.length) {
            const imgNodes = await unwrapArray(await textNode.querySelectorAll?.('img'));
            for (const im of imgNodes) {
              pushUrl(await readAttr(im, 'src') || String(im.src || ''));
            }
            const styledNodes = await unwrapArray(await textNode.querySelectorAll?.('[style*="url("], [style*="background-image"]'));
            for (const sn of styledNodes) {
              const stAttr = await readAttr(sn, 'style');
              for (const u of extractStyleImgUrls(stAttr)) pushUrl(u);
            }
          }
          if (norm.length >= 8 && urls.length) {
            out.push({ norm, head: norm.slice(0, 32), tail: norm.slice(-28), urls });
          }
        } catch (_) {}
      }
      return out;
    };

    const hydrateBookPendingAssets = async () => {
      const st = bookState;
      if (!st || !st.el || normalizeStealthMode(config.stealth.mode) === 'hide') return;
      const cols = st.el.querySelector?.('[data-ltb-part="columns"]');
      if (!cols || typeof cols.querySelectorAll !== 'function') return;
      const pendingNodes = Array.from(cols.querySelectorAll('[data-ltb-pending-ref]') || []);
      if (!pendingNodes.length) return;
      const mySeq = ++st.hydrateSeq;
      const api = getHostApi();
      let idx = 0;
      let resolvedCount = 0;
      const worker = async () => {
        while (idx < pendingNodes.length) {
          if (stopped || !bookState || bookState.hydrateSeq !== mySeq) return;
          const node = pendingNodes[idx++];
          const kind = node.getAttribute?.('data-ltb-pending-kind') || 'asset';
          const ref = node.getAttribute?.('data-ltb-pending-ref') || '';
          if (!ref) continue;
          const url = kind === 'inlay'
            ? await loadBookInlayUrl(ref, api)
            : await loadBookAssetUrl(ref, api);
          if (stopped || !bookState || bookState.hydrateSeq !== mySeq) return;
          node.removeAttribute?.('data-ltb-pending-ref');
          node.removeAttribute?.('data-ltb-pending-kind');
          const isImgNode = String(node.tagName || '').toLowerCase() === 'img';
          const wrapEl = isImgNode ? (node.closest?.('.ltb-img-wrap') || node.parentNode) : node;
          const imgEl = isImgNode ? node : (node.querySelector?.('img.ltb-img') || node.querySelector?.('img'));
          if (url && imgEl) {
            imgEl.src = url;
            resolvedCount += 1;
            if (resolvedCount % 4 === 0) scheduleBookLayout(40);
          } else if (isImgNode) {
            try { node.style.display = 'none'; } catch (_) {}
          } else if (wrapEl) {
            try { wrapEl.style.display = 'none'; } catch (_) {}
          }
          if (wrapEl && !wrapEl.querySelector?.('[data-ltb-pending-ref]')) {
            wrapEl.classList?.remove?.('is-loading');
          }
        }
      };
      const workers = [];
      for (let w = 0; w < Math.min(4, pendingNodes.length); w += 1) workers.push(worker());
      await Promise.all(workers);
      if (!stopped && bookState && bookState.hydrateSeq === mySeq) {
        layoutBookSpreads(false);
      }
    };

    const closeBookReader = async () => {
      if (!bookState) return true;
      const st = bookState;
      if (st.memKey && Number.isFinite(st.spreadIdx)) {
        bookSpreadMemory.set(st.memKey, { spreadIdx: st.spreadIdx, messageCount: st.messageCount });
      }
      bookState = null;
      st.hydrateSeq += 1;
      if (st.flipTimer) clearTimeout(st.flipTimer);
      if (st.layoutTimer) clearTimeout(st.layoutTimer);
      for (const tid of st.layoutTimers || []) clearTimeout(tid);
      if (st.resizeObserver) { try { st.resizeObserver.disconnect?.(); } catch (_) {} }
      const doc = pluginDoc();
      if (st.keyHandler) { try { doc?.removeEventListener?.('keydown', st.keyHandler, true); } catch (_) {} }
      if (st.resizeHandler && typeof window !== 'undefined') { try { window.removeEventListener?.('resize', st.resizeHandler); } catch (_) {} }
      if (st.imgLoadHandler && st.colsEl) { try { st.colsEl.removeEventListener?.('load', st.imgLoadHandler, true); } catch (_) {} }
      try { st.el?.remove?.(); } catch (_) {}
      if (doc && !doc.querySelector?.('.libra-ext-app-overlay')) {
        try { await getHostApi()?.hideContainer?.(); } catch (_) {}
      }
      return true;
    };

    syncBookReaderAppearance = async (rebuildColumns = true) => {
      if (!bookState?.el) return;
      await syncWebFonts();
      const root = bookState.el;
      const paper = resolveEffectiveBookPaper();
      bookState.paper = paper;
      const sMode = normalizeStealthMode(config.stealth.mode);
      root.setAttribute?.('data-paper', paper);
      root.setAttribute?.('data-stealth', sMode);
      root.setAttribute?.('data-clean-italic', config.theme.cleanKoreanItalic ? '1' : '0');
      const setCssVar = (k, v) => {
        if (root.style?.setProperty) root.style.setProperty(k, v);
        else if (root.style) root.style[k] = v;
      };
      if (paper === 'theme') {
        const preset = PRESETS[config.theme.preset] || PRESETS['ai-gemini'];
        const sch = preset.scheme;
        if (sch) {
          setCssVar('--ltb-bg', sch.bgcolor || '#1e1f26');
          setCssVar('--ltb-paper', preset.pageBg || sch.darkbg || sch.bgcolor || '#1e1f26');
          setCssVar('--ltb-text', sch.textcolor || '#e8eaf0');
          setCssVar('--ltb-sub', sch.textcolor2 || '#9aa2b3');
          setCssVar('--ltb-border', sch.borderc || 'rgba(255,255,255,.15)');
          setCssVar('--ltb-accent', config.theme.accentColor || '#8ab4f8');
          setCssVar('--ltb-quote', config.theme.quoteColor || config.theme.accentColor || '#8ab4f8');
        }
      } else if (root.style?.removeProperty) {
        ['--ltb-bg', '--ltb-paper', '--ltb-text', '--ltb-sub', '--ltb-border', '--ltb-accent', '--ltb-quote'].forEach(p => root.style.removeProperty(p));
      } else if (root.style) {
        ['--ltb-bg', '--ltb-paper', '--ltb-text', '--ltb-sub', '--ltb-border', '--ltb-accent', '--ltb-quote'].forEach(p => { delete root.style[p]; });
      }
      if (root.style) {
        setCssVar('--ltb-fsize', `${config.theme.fontSize || 16}px`);
        setCssVar('--ltb-lh', String(config.theme.lineHeight || 1.9));
        setCssVar('--ltb-font', resolveEffectiveBookFontStack());
        const maxH = config.layout.assetFit === 'compact'
          ? `${Math.max(160, Math.round((360 * (Number(config.layout.assetScale) || 100)) / 100))}px`
          : 'min(44vh,420px)';
        setCssVar('--ltb-img-max-h', maxH);
      }
      const fontSel = root.querySelector('[data-ltb-part="font-select"]');
      if (fontSel) fontSel.value = config.layout.bookFont || 'auto';
      const stealthBtn = root.querySelector('[data-ltb-act="stealth"]');
      if (stealthBtn) {
        stealthBtn.textContent = sMode === 'blur' ? '🌫️ 흐림' : (sMode === 'hide' ? '🙈 감춤' : '🖼️ 표시');
        stealthBtn.classList?.toggle?.('is-active', sMode !== 'off');
      }
      const paperBtn = root.querySelector('[data-ltb-act="paper"]');
      if (paperBtn) {
        paperBtn.textContent = paper === 'night' ? '🌙 다크' : (paper === 'theme' ? '🎨 테마' : '📄 세피아');
      }
      const fsizeEl = root.querySelector('[data-ltb-part="fsize"]');
      if (fsizeEl) fsizeEl.textContent = `${config.theme.fontSize}px`;
      const cols = root.querySelector('[data-ltb-part="columns"]');
      if (rebuildColumns && Array.isArray(bookState.messages)) {
        if (sMode !== 'hide' && Array.isArray(bookState.preparedTurns)) {
          await preloadBookAssetsForTurnData(bookState.preparedTurns, 24, 240);
        }
        if (!bookState || bookState.el !== root) return;
        const nextColsHtml = buildBookColumnsHtml(bookState.messages, bookState.charName, sMode, bookState.preparedTurns, bookState.bookCtx);
        if (cols) {
          cols.innerHTML = nextColsHtml;
        } else if (typeof bookState.renderShellHtml === 'function') {
          root.innerHTML = bookState.renderShellHtml(nextColsHtml, sMode, paper);
        }
        layoutBookSpreads(false);
        if (sMode !== 'hide') void hydrateBookPendingAssets();
      } else if (!rebuildColumns) {
        layoutBookSpreads(false);
      }
    };

    const renderBookOverlayHtml = ({ charName, chatName, messageCount, paper, sMode, fontSize, bookFont, columnsHtml }) => {
      const paperLabel = paper === 'night' ? '🌙 다크' : (paper === 'theme' ? '🎨 테마' : '📄 세피아');
      const stealthLabel = sMode === 'blur' ? '🌫️ 흐림' : (sMode === 'hide' ? '🙈 감춤' : '🖼️ 표시');
      const curBookFont = bookFont || 'auto';
      const fontOptionsHtml = [
        `<option value="auto"${curBookFont === 'auto' ? ' selected' : ''}>글꼴: 테마 따름</option>`,
        ...Object.entries(FONT_STACKS)
          .filter(([k]) => k !== 'inherit')
          .map(([k, f]) => `<option value="${escHtml(k)}"${curBookFont === k ? ' selected' : ''}>${escHtml(f.shortLabel || f.label)}</option>`),
      ].join('');
      return `<style>${BOOK_READER_CSS}</style>
        <div class="ltb-hdr">
          <div class="ltb-titlewrap">
            <span>📖</span>
            <div style="min-width:0">
              <div class="ltb-title">${escHtml(charName)} · 두 쪽 종이책 뷰어</div>
              <div class="ltb-sub">${escHtml(chatName)} · ${messageCount}개 메시지</div>
            </div>
          </div>
          <div class="ltb-ctrls">
            <button type="button" class="ltb-btn" data-ltb-act="paper" title="종이 톤 전환 (세피아/다크/현재 테마)">${paperLabel}</button>
            <button type="button" class="ltb-btn${sMode !== 'off' ? ' is-active' : ''}" data-ltb-act="stealth" title="에셋 표시 / 흐림 / 감춤 전환">${stealthLabel}</button>
            <select class="ltb-select" data-ltb-part="font-select" aria-label="두 쪽 보기 글꼴" title="두 쪽 보기 글꼴">${fontOptionsHtml}</select>
            <button type="button" class="ltb-btn" data-ltb-act="fs-dec" aria-label="글자 작게">A-</button>
            <span data-ltb-part="fsize" style="font-size:11.5px;color:var(--ltb-sub);min-width:34px;text-align:center">${fontSize}px</span>
            <button type="button" class="ltb-btn" data-ltb-act="fs-inc" aria-label="글자 크게">A+</button>
            <button type="button" class="ltb-btn" data-ltb-act="studio" title="테마 스튜디오 설정">⚙️</button>
            <button type="button" class="ltb-btn" data-ltb-act="close" title="닫기 (Esc)">✕ 닫기</button>
          </div>
        </div>
        <div class="ltb-shell">
          <div class="ltb-frame" data-ltb-part="frame">
            <div class="ltb-tap ltb-tap-left" data-ltb-act="prev" title="이전 쪽"></div>
            <div class="ltb-tap ltb-tap-right" data-ltb-act="next" title="다음 쪽"></div>
            <div class="ltb-viewport" data-ltb-part="viewport">
              <div class="ltb-columns" data-ltb-part="columns">${columnsHtml}</div>
            </div>
            <div class="ltb-flip-leaf" data-ltb-part="flip-leaf"></div>
          </div>
          <div class="ltb-jump-bar" data-ltb-part="jump-bar" style="display:none">
            <div class="ltb-jump-head"><span>쪽수 이동</span><span data-ltb-part="jump-preview">1 / 1 펼침</span></div>
            <input type="range" data-ltb-part="jump-range" min="1" max="1" value="1" style="width:100%;accent-color:var(--ltb-accent);cursor:pointer">
            <div class="ltb-jump-row">
              <button type="button" class="ltb-btn" data-ltb-act="jump-first">처음</button>
              <input type="number" class="ltb-inp" data-ltb-part="jump-inp" min="1" placeholder="쪽수">
              <button type="button" class="ltb-btn primary" data-ltb-act="jump-go">이동</button>
              <button type="button" class="ltb-btn" data-ltb-act="jump-last">끝</button>
            </div>
          </div>
          <div class="ltb-reply" data-ltb-part="reply-bar">
            <textarea class="ltb-inp" rows="1" data-ltb-part="reply-input" placeholder="장면을 이어갈 입력을 적어 전송하세요..." style="resize:none"></textarea>
            <button type="button" class="ltb-btn primary" data-ltb-act="send-reply">전송</button>
          </div>
          <div class="ltb-nav">
            <button type="button" class="ltb-btn" data-ltb-act="prev">◀ 이전</button>
            <button type="button" class="ltb-btn" data-ltb-act="toggle-jump" title="쪽수 이동"><span data-ltb-part="page-label">1 / 1쪽</span> ▾</button>
            <button type="button" class="ltb-btn" data-ltb-act="next">다음 ▶</button>
          </div>
          <div class="ltb-ruler" data-ltb-part="ruler"></div>
        </div>`;
    };

    const openBookReader = async (opts = {}) => {
      if (stopped) return { ok: false, reason: 'stopped' };
      try { await sdk.ui.closeApp?.(); } catch (_) {}
      await closeBookReader();
      const bookCtx = await readActiveChatForBook();
      const { charName, chatName, messages } = bookCtx;
      const preparedTurns = buildBookPreparedTurns(messages, bookCtx);
      const hasAssetErr = (s) => /에셋\s*오류|찾을\s*수\s*없습니다/.test(String(s || ''));
      if (preparedTurns.some(p => !p.imgs.length || hasAssetErr(p.cleanText))) {
        const domImgs = await collectLiveDomChatImages().catch(() => []);
        if (domImgs.length) {
          for (let ti = 0; ti < preparedTurns.length; ti += 1) {
            const prep = preparedTurns[ti];
            const errTurn = hasAssetErr(prep.cleanText);
            if (prep.imgs.length && !errTurn) continue;
            const normTurn = String(prep.cleanText || '').replace(/\s+/g, '');
            if (normTurn.length < 12) continue;
            const hit = domImgs.find((d) => {
              const kh = normTurn.slice(0, 24);
              const kt = normTurn.slice(-24);
              return (kh.length >= 12 && d.norm.includes(kh))
                || (kt.length >= 12 && d.norm.includes(kt))
                || (d.head.length >= 12 && normTurn.includes(d.head));
            });
            if (hit && hit.urls.length) {
              const tokens = hit.urls.map((u) => {
                const idx = prep.imgs.length;
                prep.imgs.push({ kind: 'url', ref: u, assetPath: '', alt: '' });
                return `\uE000LTBIMG_${idx}\uE001`;
              });
              const cleaned = errTurn
                ? prep.cleanText.replace(/⚠️?\s*에셋\s*오류[^\n]*/g, '').trim()
                : prep.cleanText;
              prep.cleanText = `${cleaned ? `${cleaned}\n\n` : ''}${tokens.join('\n')}`;
            }
          }
        }
      }
      const paper = opts.paper || resolveEffectiveBookPaper();
      if (opts.paper && ['auto', 'sepia', 'night', 'theme'].includes(opts.paper)) {
        config.layout.bookPaper = opts.paper;
      }
      const sMode = normalizeStealthMode(config.stealth.mode);
      if (sMode !== 'hide') {
        await preloadBookAssetsForTurnData(preparedTurns, 24, 260);
      }
      const columnsHtml = buildBookColumnsHtml(messages, charName, sMode, preparedTurns, bookCtx);
      const doc = pluginDoc();
      if (!doc) {
        return {
          ok: true,
          headless: true,
          charName,
          chatName,
          messageCount: messages.length,
          paper,
          stealthMode: sMode,
          columnsHtml,
        };
      }

      await syncWebFonts([resolveEffectiveBookFont()]);
      const wrap = doc.createElement('div');
      wrap.id = BOOK_OVERLAY_ID;
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-label', 'LIBRA 두 쪽 종이책 뷰어');
      wrap.setAttribute('data-paper', paper);
      wrap.setAttribute('data-stealth', sMode);
      const renderShellHtml = (colsHtml, curStealth = sMode, curPaper = paper) => renderBookOverlayHtml({
        charName,
        chatName,
        messageCount: messages.length,
        paper: curPaper,
        sMode: curStealth,
        fontSize: config.theme.fontSize,
        bookFont: config.layout.bookFont,
        columnsHtml: colsHtml,
      });
      wrap.innerHTML = renderShellHtml(columnsHtml, sMode, paper);

      const memKey = `${charName}::${chatName}`;
      const remembered = (opts.spread === undefined && config.layout.rememberBookPage)
        ? bookSpreadMemory.get(memKey)
        : null;
      const initialPendingJump = opts.spread !== undefined
        ? Number(opts.spread)
        : (remembered && remembered.messageCount === messages.length ? remembered.spreadIdx : 'end');

      bookState = {
        el: wrap,
        memKey,
        renderShellHtml,
        paper,
        spreadIdx: 0,
        pendingJump: initialPendingJump,
        hasMeasuredLayout: false,
        colOffsets: [],
        totalPages: 1,
        totalSpreads: 1,
        singlePage: false,
        colStep: 420,
        spreadStride: 840,
        charName,
        chatName,
        messages,
        preparedTurns,
        bookCtx,
        messageCount: messages.length,
        hydrateSeq: 0,
        flipTimer: null,
        layoutTimer: null,
        layoutTimers: [],
        resizeObserver: null,
        keyHandler: null,
        resizeHandler: null,
        colsEl: null,
        imgLoadHandler: null,
      };

      wrap.addEventListener('click', async (ev) => {
        const t = ev?.target;
        const reveal = t?.closest?.('[data-ltb-reveal]');
        if (reveal && normalizeStealthMode(config.stealth.mode) === 'blur') {
          reveal.classList?.toggle?.('is-revealed');
          return;
        }
        const tick = t?.closest?.('[data-ltb-spread]');
        if (tick) {
          goToBookSpread(Number(tick.getAttribute('data-ltb-spread')), true);
          return;
        }
        const actEl = t?.closest?.('[data-ltb-act]');
        const act = actEl?.getAttribute?.('data-ltb-act') || '';
        if (!act) return;
        if (act === 'close') { await closeBookReader(); return; }
        if (act === 'prev') { flipBookPage(-1); return; }
        if (act === 'next') { flipBookPage(1); return; }
        if (act === 'paper') {
          const order = ['sepia', 'night', 'theme'];
          const curP = resolveEffectiveBookPaper();
          const nextP = order[(order.indexOf(curP) + 1) % order.length];
          config.layout.bookPaper = nextP;
          await saveConfig();
          await syncBookReaderAppearance(false);
          return;
        }
        if (act === 'stealth') { await cycleStealthMode(); return; }
        if (act === 'fs-dec' || act === 'fs-inc') {
          const delta = act === 'fs-inc' ? 1 : -1;
          config.theme.fontSize = Math.max(12, Math.min(22, Number(config.theme.fontSize || 16) + delta));
          await saveConfig();
          await upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS());
          await syncBookReaderAppearance(false);
          return;
        }
        if (act === 'studio') {
          await closeBookReader();
          await openStudio();
          return;
        }
        if (act === 'toggle-jump') {
          const jb = wrap.querySelector('[data-ltb-part="jump-bar"]');
          if (jb) jb.style.display = jb.style.display === 'none' ? 'flex' : 'none';
          return;
        }
        if (act === 'jump-first') { goToBookSpread(0, false); return; }
        if (act === 'jump-last') { goToBookSpread(bookState.totalSpreads - 1, false); return; }
        if (act === 'jump-go') {
          const inp = wrap.querySelector('[data-ltb-part="jump-inp"]');
          const page = Math.max(1, Math.min(bookState.totalPages, Math.trunc(Number(actEl?.getAttribute?.('data-page') || inp?.value || 1) || 1)));
          const sp = bookState.singlePage ? page - 1 : Math.floor((page - 1) / 2);
          goToBookSpread(sp, false);
          const jb = wrap.querySelector('[data-ltb-part="jump-bar"]');
          if (jb) jb.style.display = 'none';
          return;
        }
        if (act === 'send-reply') {
          const rInp = wrap.querySelector('[data-ltb-part="reply-input"]');
          const rawAttr = actEl?.getAttribute?.('data-text');
          const text = String(rawAttr !== null && rawAttr !== undefined ? rawAttr : (rInp?.value ?? '')).trim();
          const api = getHostApi();
          if (typeof api?.sendChat === 'function') {
            await api.sendChat(text);
            if (rInp) rInp.value = '';
          }
        }
      });

      const sendBookReply = async (overrideText = '') => {
        const rInp = wrap.querySelector('[data-ltb-part="reply-input"]');
        const text = String(overrideText || (rInp?.value ?? '')).trim();
        const api = getHostApi();
        if (typeof api?.sendChat === 'function') {
          await api.sendChat(text);
          if (rInp) rInp.value = '';
        }
      };

      // Sandbox/iframe hosts may refuse 'input'/'change' listeners (or return a rejected Promise).
      const safeAdd = (target, type, fn, opts) => {
        try {
          const ret = target?.addEventListener?.(type, fn, opts);
          if (ret && typeof ret.catch === 'function') ret.catch(() => {});
        } catch (_) {}
      };
      wrap.addEventListener('keydown', (ev) => {
        const part = ev?.target?.getAttribute?.('data-ltb-part') || ev?.target?.dataset?.ltbPart || '';
        if (part !== 'reply-input') return;
        if (ev?.key === 'Enter' && !ev?.shiftKey && !ev?.isComposing) {
          ev?.preventDefault?.();
          void sendBookReply(ev?.target?.value ?? '');
        }
      });

      safeAdd(wrap, 'change', async (ev) => {
        const part = ev?.target?.getAttribute?.('data-ltb-part') || ev?.target?.dataset?.ltbPart || '';
        if (part !== 'font-select') return;
        const val = String(ev?.target?.value || 'auto');
        config.layout.bookFont = (val === 'auto' || FONT_STACKS[val]) ? val : 'auto';
        await saveConfig();
        await syncBookReaderAppearance(false);
      });

      const rangeEl = wrap.querySelector('[data-ltb-part="jump-range"]');
      if (rangeEl) {
        safeAdd(rangeEl, 'input', (ev) => {
          const sp = Math.max(0, Math.min((bookState?.totalSpreads || 1) - 1, Number(ev?.target?.value || 1) - 1));
          goToBookSpread(sp, false);
        });
      }

      let swipeStartX = null;
      let swipeStartY = null;
      const frameEl = wrap.querySelector('[data-ltb-part="frame"]');
      if (frameEl) {
        frameEl.addEventListener('pointerdown', (ev) => {
          swipeStartX = Number(ev?.clientX ?? 0);
          swipeStartY = Number(ev?.clientY ?? 0);
        });
        frameEl.addEventListener('pointerup', (ev) => {
          if (swipeStartX === null) return;
          const dx = Number(ev?.clientX ?? 0) - swipeStartX;
          const dy = Number(ev?.clientY ?? 0) - swipeStartY;
          swipeStartX = null;
          swipeStartY = null;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            flipBookPage(dx < 0 ? 1 : -1);
          }
        });
      }

      const keyHandler = (ev) => {
        if (!bookState) return;
        const tag = String(ev?.target?.tagName || '').toLowerCase();
        if (ev?.key === 'Escape') { void closeBookReader(); return; }
        if (tag === 'textarea' || tag === 'input') return;
        if (ev?.key === 'ArrowRight' || ev?.key === 'PageDown' || ev?.key === ' ') { flipBookPage(1); }
        else if (ev?.key === 'ArrowLeft' || ev?.key === 'PageUp') { flipBookPage(-1); }
        else if (ev?.key === 'Home') { goToBookSpread(0, false); }
        else if (ev?.key === 'End') { goToBookSpread(bookState.totalSpreads - 1, false); }
      };
      bookState.keyHandler = keyHandler;
      try { doc.addEventListener('keydown', keyHandler, true); } catch (_) {}
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        bookState.resizeHandler = () => layoutBookSpreads(false);
        try { window.addEventListener('resize', bookState.resizeHandler); } catch (_) {}
      }
      const colsEl = wrap.querySelector?.('[data-ltb-part="columns"]') || null;
      bookState.colsEl = colsEl;
      if (colsEl && typeof colsEl.addEventListener === 'function') {
        bookState.imgLoadHandler = (ev) => {
          if (String(ev?.target?.tagName || '').toLowerCase() === 'img') scheduleBookLayout(30);
        };
        try { colsEl.addEventListener('load', bookState.imgLoadHandler, true); } catch (_) {}
      }
      if (frameEl && typeof ResizeObserver === 'function') {
        try {
          bookState.resizeObserver = new ResizeObserver(() => scheduleBookLayout(20));
          bookState.resizeObserver.observe(frameEl);
        } catch (_) {}
      }

      doc.body.appendChild(wrap);
      await syncBookReaderAppearance(false);
      // Reveal the fullscreen container BEFORE measuring columns so clientWidth/clientHeight are non-zero.
      try { await getHostApi()?.showContainer?.('fullscreen'); } catch (_) {}
      if (!bookState || bookState.el !== wrap) return { ok: false, reason: 'closed' };

      layoutBookSpreads(initialPendingJump === 'end');
      if (opts.spread !== undefined) goToBookSpread(Number(opts.spread), false);
      else if (typeof initialPendingJump === 'number') goToBookSpread(initialPendingJump, false);
      if (sMode !== 'hide') void hydrateBookPendingAssets();

      const settlePass = () => {
        if (!bookState || bookState.el !== wrap) return;
        layoutBookSpreads(false);
      };
      if (typeof requestAnimationFrame === 'function') {
        try { requestAnimationFrame(() => requestAnimationFrame(settlePass)); } catch (_) {}
      }
      bookState.layoutTimers.push(setTimeout(settlePass, 60));
      bookState.layoutTimers.push(setTimeout(settlePass, 220));
      return {
        ok: true,
        charName,
        chatName,
        messageCount: messages.length,
        spreadIdx: bookState.spreadIdx,
        totalSpreads: bookState.totalSpreads,
        totalPages: bookState.totalPages,
        paper: bookState.paper,
      };
    };

    // ── 4. LibraLink Studio UI Rendering ──
    const renderPresetCardsHtml = () => Object.entries(PRESETS).map(([key, p]) => {
      const active = config.theme.preset === key;
      const pvBg = p.pageBg || (p.scheme ? p.scheme.bgcolor : '#1e1f26');
      const pvText = p.scheme ? p.scheme.textcolor : '#d4d4d8';
      const pvSub = p.scheme ? p.scheme.textcolor2 : '#71717a';
      const pvAccent = p.defaults.accentColor;
      const pvQuote = p.textTheme?.FontColorQuote1 || pvAccent;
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
          <div class="ts-pv-row"><span class="ts-pv-av" style="background:${escHtml(pvAvatar)}"></span><span class="ts-pv-line" style="background:${escHtml(pvText)};width:60%"></span></div>
          <div class="ts-pv-row"><span class="ts-pv-av" style="background:transparent"></span><span class="ts-pv-quote" style="background:${escHtml(pvQuote)};width:48%"></span></div>
          <div class="ts-pv-input" style="background:${escHtml(pvInputBg)};border-color:${escHtml(pvInputBorder)}"><i style="background:${escHtml(pvAccent)}"></i></div>
        </div>
        <div class="ts-title">${escHtml(p.label)}</div>
        <div class="ts-desc">${escHtml(p.desc)}</div>
      </button>`;
    }).join('');

    const rangeGaugeHtml = ({ label, action, path, min, max, step, value, unit = '', liveItem = false }) => `
      <div class="ts-field ext-gauge" data-ext-gauge-box="1"${liveItem ? ' data-ts-live-item="1"' : ''}>
        <div class="ts-field-lbl"><span>${escHtml(label)}</span><strong><span data-ext-gauge-num="1">${escHtml(value)}</span>${escHtml(unit)}</strong></div>
        <input class="ts-range" type="range" min="${min}" max="${max}" step="${step}" value="${escHtml(value)}" data-ext-change="${escHtml(action)}" data-path="${escHtml(path)}">
      </div>
    `;

    const switchRowHtml = (title, caption, action, path, checked, liveItem = false) => `
      <label class="ts-switch-row"${liveItem ? ' data-ts-live-item="1"' : ''}>
        <span>${escHtml(title)}${caption ? `<small>${escHtml(caption)}</small>` : ''}</span>
        <input type="checkbox" data-ext-change="${escHtml(action)}" data-path="${escHtml(path)}"${checked ? ' checked' : ''}>
      </label>
    `;

    const colorBoxHtml = (title, pathStr, hexVal) => `
      <label class="ts-color-box" data-ts-live-item="1">
        <span>${escHtml(title)}<small>${escHtml(hexVal)}</small></span>
        <input class="ts-color-inp" type="color" value="${escHtml(hexVal.slice(0, 7))}" data-ext-change="ts-field" data-path="${escHtml(pathStr)}">
      </label>
    `;

    const presetsTabHtml = () => {
      const permBanner = domPermissionGranted
        ? '<div class="ts-banner ok">RisuAI 화면 접근이 허용되어 테마·가독성·스텔스·스크롤 보호가 바로 적용되고 있습니다.</div>'
        : `<div class="ts-banner warn"><span>RisuAI 화면 접근이 허용되지 않아 기본 색상만 적용됩니다. 버튼을 눌러 허용해 주세요.</span><button type="button" class="ext-app-btn" data-ext-action="ts-req-perm">화면 접근 허용</button></div>`;
      const keepOn = Boolean(config.layout.keepTypographyOnPreset);
      return `<div class="ts-wrap">
        ${permBanner}
        <div class="ext-app-card">
          <h4>🎨 RisuAI 메인 화면 테마 프리셋 (${Object.keys(PRESETS).length}종)</h4>
          <p class="ext-app-sub" style="margin:0 0 10px">원래 RisuAI 채팅창과 봇 메뉴를 유지한 채 공홈 위장·EPUB 전자책·감성 다크 스킨을 적용합니다.</p>
          <label class="ts-presets-top">
            <span style="font-size:12.5px;color:var(--lb-text,#e8eaf0)"><strong>🔒 내 글꼴·크기·스텔스 설정 유지하고 테마만 바꾸기</strong><span style="display:block;font-size:11.5px;color:var(--lb-muted,#9aa2b3);margin-top:2px">켜 두면 프리셋 카드를 눌러도 맞춰 놓은 글꼴, 글자 크기, 줄 간격, 본문 너비, 스텔스 모드가 초기화되지 않습니다.</span></span>
            <input type="checkbox" data-ext-change="ts-field" data-path="layout.keepTypographyOnPreset"${keepOn ? ' checked' : ''}>
          </label>
          <div class="ts-presets">${renderPresetCardsHtml()}</div>
        </div>
      </div>`;
    };

    const libraryTabHtml = () => {
      const items = [...themeLibrary.items].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const active = findLibraryTheme(themeLibrary.activeId);
      const dirty = active ? themeSignatureForLibrary(active.theme) !== themeSignatureForLibrary(config.theme) : false;
      const currentName = active?.name || '저장되지 않은 사용자 설정';
      const itemHtml = items.map((doc) => {
        const isActive = themeLibrary.activeId === doc.id;
        const dc = effectiveThemeColors(doc.theme);
        const date = new Date(doc.updatedAt || Date.now()).toLocaleDateString('ko-KR');
        return `<div class="ts-lib-item${isActive ? ' is-active' : ''}">
          <span class="ts-lib-swatch" style="background:linear-gradient(135deg,${escHtml(dc.accent)},${escHtml(dc.quote)})" aria-hidden="true"></span>
          <div class="ts-lib-main">
            <div class="ts-lib-name">${escHtml(doc.name)}${isActive ? ' <span class="ts-pill">적용 중</span>' : ''}</div>
            <div class="ts-lib-meta">${escHtml(dc.preset.label || '')} · ${escHtml(date)}${isActive && dirty ? ' · 현재 설정 수정됨' : ''}</div>
          </div>
          <div class="ts-lib-btns">
            <button type="button" class="ext-app-btn${isActive ? ' is-active' : ''}" data-ext-action="ts-apply-theme" data-id="${escHtml(doc.id)}">적용</button>
            ${isActive ? `<button type="button" class="ext-app-btn" data-ext-action="ts-update-theme" data-id="${escHtml(doc.id)}">현재 설정으로 업데이트</button>` : ''}
            <button type="button" class="ext-app-btn" data-ext-action="ts-download-theme" data-id="${escHtml(doc.id)}" title="JSON 파일로 내보내기">JSON 파일</button>
            <button type="button" class="ext-app-btn" data-ext-action="ts-share-theme" data-id="${escHtml(doc.id)}" title="공유 코드 만들기">공유 코드</button>
            <button type="button" class="ext-app-btn" data-ext-action="ts-duplicate-theme" data-id="${escHtml(doc.id)}">복제</button>
            <button type="button" class="ext-app-btn danger" data-ext-action="ts-delete-theme" data-id="${escHtml(doc.id)}" data-ext-confirm="'${escHtml(doc.name)}' 테마를 라이브러리에서 삭제합니다. 현재 적용 중이면 적용 표시만 해제됩니다." data-ext-confirm-label="삭제">삭제</button>
          </div>
        </div>`;
      }).join('');
      return `<div class="ts-wrap">
        <div class="ext-app-card">
          <h4>🗂️ 내 테마 라이브러리</h4>
          <p class="ext-app-sub">현재 테마(색·글꼴·말풍선·커스텀 CSS)를 이름으로 저장하고, 여러 테마를 전환·공유할 수 있습니다. 레이아웃·스텔스·읽기 설정은 테마에 포함되지 않습니다.</p>
          <div class="ts-lib-status">현재 적용: <b>${escHtml(currentName)}</b>${active && dirty ? ' <span class="ts-pill">수정됨</span>' : ''}${items.length ? ` <span class="ts-pill">${items.length}개 저장됨</span>` : ''}</div>
          <div class="ts-lib-save" data-ext-form="theme-save">
            <input class="ext-app-input" type="text" name="themeName" maxlength="60" placeholder="새 테마 이름 (예: 비 오는 밤)" value="${escHtml(active?.name || '')}">
            <button type="button" class="ext-app-btn primary" data-ext-action="ts-save-theme">현재 테마 저장</button>
          </div>
          ${switchRowHtml('테마 적용 시 내 읽기 설정 유지', '글꼴·글자 크기·줄 간격·문단·본문 너비를 현재 값으로 유지하고 색·말풍선·분위기만 바꿉니다.', 'ts-field', 'layout.keepTypographyOnTheme', Boolean(config.layout.keepTypographyOnTheme))}
        </div>
        <div class="ext-app-card">
          <h4>가져오기 · 내보내기</h4>
          <p class="ext-app-sub">테마를 <code>.libra-theme.json</code> 파일로 저장하거나, 파일·공유 코드로 가져올 수 있습니다. 공유 코드는 <code>LTB1:</code>로 시작합니다.</p>
          <div class="ts-actions" style="margin-top:0">
            <button type="button" class="ext-app-btn primary" data-ext-action="ts-pick-theme-file">📂 JSON 파일 선택</button>
            <button type="button" class="ext-app-btn" data-ext-action="ts-download-current-theme">⬇ 현재 테마 파일로 저장</button>
          </div>
          <input type="file" data-ts-theme-file-input="1" accept=".json,.txt,application/json,text/plain" style="position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none">
          <div data-ext-form="theme-file-import" style="display:none" aria-hidden="true">
            <textarea name="f_themeImportFile" data-ts-theme-file-text="1"></textarea>
            <button type="button" data-ext-action="ts-import-theme-file" data-ts-theme-file-submit="1"></button>
          </div>
          <div class="ts-field-lbl" style="margin-top:12px"><span>붙여넣기 가져오기</span></div>
          <div data-ext-form="theme-import">
            <textarea class="ts-area" name="f_themeImport" data-ext-change="ts-theme-import-draft" placeholder="테마 JSON 또는 LTB1: 공유 코드">${escHtml(libraryImportBuf)}</textarea>
            <div class="ts-actions">
              <button type="button" class="ext-app-btn primary" data-ext-action="ts-import-theme">가져와서 적용</button>
            </div>
          </div>
          <div class="ts-field-lbl" style="margin-top:12px"><span>내보내기 결과 (JSON / 공유 코드)</span></div>
          <textarea class="ts-area" name="f_themeExport" readonly placeholder="테마를 선택해 JSON 파일이나 공유 코드를 만들면 여기에 표시됩니다.">${escHtml(libraryExportBuf)}</textarea>
          <div class="ts-actions">
            <button type="button" class="ext-app-btn" data-ext-action="ts-copy-theme-export">클립보드에 복사</button>
            <button type="button" class="ext-app-btn" data-ext-action="ts-clear-theme-export">결과 비우기</button>
          </div>
        </div>
        <div class="ext-app-card">
          <h4>👁️ 테마 미리보기</h4>
          <div class="ts-preview-bar">
            <span class="ext-app-sub" style="margin:0">현재 설정 기준 · 실제 채팅을 건드리지 않는 격리 미리보기</span>
            <span class="ts-actions" style="margin:0">
              <button type="button" class="ext-app-btn${previewDevice === 'desktop' ? ' is-active' : ''}" data-ext-action="ts-preview-device" data-device="desktop">PC</button>
              <button type="button" class="ext-app-btn${previewDevice === 'mobile' ? ' is-active' : ''}" data-ext-action="ts-preview-device" data-device="mobile">모바일</button>
            </span>
          </div>
          <div class="ts-preview-shell${previewDevice === 'mobile' ? ' is-mobile' : ''}">
            <iframe class="ts-preview-frame" data-ts-preview-frame="1" title="LIBRA 테마 미리보기" sandbox=""></iframe>
          </div>
          <div class="ext-app-sub" style="margin-top:6px">커스텀 CSS는 미리보기 안에서만 적용되며 sandbox로 격리됩니다. <code>.default-chat-screen</code>처럼 실제 호스트에만 있는 셀렉터는 미리보기에 재현되지 않으므로 최종 확인은 live peek를 사용하세요.</div>
        </div>
        <div class="ext-app-card">
          <h4>저장된 테마 (${items.length})</h4>
          ${items.length ? `<div class="ts-lib-list">${itemHtml}</div>` : '<div class="ts-banner warn">아직 저장된 테마가 없습니다. 위에서 현재 설정을 이름으로 저장해 보세요.</div>'}
        </div>
      </div>`;
    };

    const styleTabHtml = () => {
      const t = config.theme;
      const l = config.layout;
      const preset = PRESETS[t.preset] || PRESETS['ai-gemini'];
      const isLight = preset.scheme?.type === 'light';
      const eff = effectiveThemeColors(t);
      const effAccent = eff.accent;
      const effQuote1 = eff.quote;
      const effQuote2 = eff.quote2;
      const effItalic = eff.italic;
      const effStd = eff.text;
      const effBg = eff.bg;
      const contrastRows = themeContrastRows(t);
      const contrastClass = (ratio) => ratio >= 4.5 ? 'ok' : (ratio >= 3 ? 'warn' : 'bad');
      const contrastLabel = (ratio) => ratio >= 4.5 ? 'AA' : (ratio >= 3 ? 'AA Large' : '낮음');
      const cssIssues = lintThemeCss(t.customCSS);
      const cssErrors = cssIssues.filter(issue => issue.level === 'error').length;
      const cssWarnings = cssIssues.filter(issue => issue.level === 'warn').length;
      const bubbles = [
        ['chatbot', '🤖 AI 챗봇 공홈 (유저 캡슐 · AI 오픈 캔버스)'],
        ['epub', '📖 EPUB 전자책 (종이 지면)'],
        ['glass', '✨ 글래스 톤 카드 (상단 하이라이트)'],
        ['card', '🗂️ 솔리드 카드'],
        ['flat', '▍ 플랫 액센트 바'],
        ['default', '기본 레이아웃'],
      ];
      const weights = [
        [400, '400 · 기본 (가벼움)'],
        [450, '450 · 선명함 (가변 글꼴 권장)'],
        [500, '500 · 또렷함 (장시간 가독성)'],
        [600, '600 · 굵직함'],
      ];
      return `<div class="ts-wrap">
        <div class="ext-app-card">
          <h4>📐 타이포그래피 · 말풍선 스타일</h4>
          <div class="ts-grid">
            <div class="ts-field" data-ts-live-item="1">
              <div class="ts-field-lbl"><span>메시지 레이아웃</span></div>
              <select class="ext-app-select" data-ext-change="ts-field" data-path="theme.bubbleStyle">
                ${bubbles.map(([v, lbl]) => `<option value="${v}"${t.bubbleStyle === v ? ' selected' : ''}>${escHtml(lbl)}</option>`).join('')}
              </select>
            </div>
            <div class="ts-field" data-ts-live-item="1">
              <div class="ts-field-lbl"><span>본문 글자 굵기</span></div>
              <select class="ext-app-select" data-ext-change="ts-field" data-path="theme.fontWeight">
                ${weights.map(([w, lbl]) => `<option value="${w}"${Number(t.fontWeight || 400) === w ? ' selected' : ''}>${escHtml(lbl)}</option>`).join('')}
              </select>
            </div>
            <div class="ts-field" data-ts-live-item="1" style="grid-column:1 / -1">
              <div class="ts-field-lbl"><span>본문 글꼴 (웹폰트 자동 적용)</span></div>
              <select class="ext-app-select" data-ext-change="ts-field" data-path="theme.fontFamily">
                ${Object.entries(FONT_STACKS).map(([k, f]) => `<option value="${k}"${t.fontFamily === k ? ' selected' : ''}>${escHtml(f.label)}</option>`).join('')}
              </select>
              <div class="ts-font-preview" data-ts-font-preview="1" style="background:${escHtml(effBg)};color:${escHtml(effStd)};font-family:${escHtml((FONT_STACKS[t.fontFamily] || FONT_STACKS.inherit).css)};font-weight:${Number(t.fontWeight || 400)};line-height:${Number(t.lineHeight || 1.75)};letter-spacing:${Number(t.letterSpacingEm ?? -0.01)}em">
                차분한 밤공기 사이로 목소리가 스며들었다. <span style="color:${escHtml(effQuote1)};font-weight:${t.dialogueEmphasis ? 500 : 'inherit'}">“가독성이 좋아야 긴 서사도 눈이 편안하니까.”</span> <span style="color:${escHtml(effItalic)};font-style:${t.cleanKoreanItalic ? 'normal' : 'italic'}">‘속마음과 대사가 한눈에 구분된다.’</span>
              </div>
            </div>
            ${rangeGaugeHtml({ label: '본문 최대 너비', action: 'ts-field', path: 'theme.chatMaxWidth', min: 580, max: 1160, step: 20, value: t.chatMaxWidth, unit: 'px', liveItem: true })}
            ${rangeGaugeHtml({ label: '글자 크기', action: 'ts-field', path: 'theme.fontSize', min: 13, max: 22, step: 1, value: t.fontSize, unit: 'px', liveItem: true })}
            ${rangeGaugeHtml({ label: '줄 간격', action: 'ts-field', path: 'theme.lineHeight', min: 1.3, max: 2.3, step: 0.05, value: t.lineHeight, liveItem: true })}
            ${rangeGaugeHtml({ label: '자간 (글자 간격)', action: 'ts-field', path: 'theme.letterSpacingEm', min: -0.03, max: 0.06, step: 0.005, value: t.letterSpacingEm ?? -0.01, unit: 'em', liveItem: true })}
            ${rangeGaugeHtml({ label: '문단 간격 (0=자동)', action: 'ts-field', path: 'theme.paragraphGapEm', min: 0, max: 1.4, step: 0.05, value: t.paragraphGapEm ?? 0, unit: 'em', liveItem: true })}
            ${rangeGaugeHtml({ label: '말풍선 둥글기', action: 'ts-field', path: 'theme.bubbleRadius', min: 0, max: 28, step: 1, value: t.bubbleRadius, unit: 'px', liveItem: true })}
          </div>
        </div>
        <div class="ext-app-card">
          <h4>🎨 대사 · 속마음 색상 & 한국어 가독성 보정</h4>
          <div class="ts-color-grid">
            ${colorBoxHtml('포인트 강조색', 'theme.accentColor', effAccent)}
            ${colorBoxHtml('큰따옴표 대사 (“…”)', 'theme.quoteColor', effQuote1)}
            ${colorBoxHtml('작은따옴표 (‘…’)', 'theme.quote2Color', effQuote2)}
            ${colorBoxHtml('기울임 · 속마음 (*…*)', 'theme.italicColor', effItalic)}
          </div>
          <div class="ts-actions" style="margin:8px 0 6px" data-ts-live-hide="1">
            <button type="button" class="ext-app-btn" data-ext-action="ts-reset-colors">↺ 현재 프리셋 기본 색상으로 복원</button>
          </div>
          ${switchRowHtml('유저 메시지와 AI 메시지 시각 분리', '프리셋별 유저 전용 배경(캡슐/북마크 틴트)을 적용해 내 입력과 AI 응답이 섞여 보이지 않게 합니다.', 'ts-field', 'layout.distinctUserBubble', l.distinctUserBubble !== false, true)}
          ${switchRowHtml('대사 가독성 강조', '큰따옴표 대사에 미세한 중량감과 선명한 색 대비를 주어 긴 지문 속에서도 대사가 또렷이 읽힙니다.', 'ts-field', 'theme.dialogueEmphasis', t.dialogueEmphasis !== false, true)}
          ${switchRowHtml('한글 기울임 번짐 방지 (정체 보정)', '한글 폰트에 브라우저 강제 기울임(합성 이탤릭)이 걸려 획이 자글거리는 현상을 막고 전용 색상으로 깔끔히 구분합니다.', 'ts-field', 'theme.cleanKoreanItalic', t.cleanKoreanItalic !== false, true)}
          ${switchRowHtml('전자책 문단 첫 줄 들여쓰기 (1em)', '연속된 서술 문단의 첫머리를 한 글자 들여써 종이 소설책 호흡을 만듭니다.', 'ts-field', 'theme.paragraphIndent', Boolean(t.paragraphIndent), true)}
        </div>
        <div class="ext-app-card">
          <h4>🧱 테마 토큰</h4>
          <p class="ext-app-sub" style="margin:0 0 4px">프리셋 위에 덮어쓸 색을 직접 고릅니다. 초기화하면 현재 프리셋의 색을 그대로 사용합니다.</p>
          <div class="ts-token-grid">
            ${colorBoxHtml('배경', 'theme.bgColor', colorForPicker(eff.bg, '#131314'))}
            ${colorBoxHtml('패널 · 카드', 'theme.panelColor', colorForPicker(eff.panel, '#1e1f20'))}
            ${colorBoxHtml('테두리', 'theme.borderColor', colorForPicker(eff.border, isLight ? '#e2dfd5' : '#2e2f31'))}
            ${colorBoxHtml('본문 글자', 'theme.textColor', colorForPicker(eff.text, isLight ? '#1a1918' : '#e3e3e3'))}
            ${colorBoxHtml('보조 글자', 'theme.subColor', colorForPicker(eff.sub, isLight ? '#6b6860' : '#9aa0a6'))}
            ${colorBoxHtml('내 말풍선', 'theme.userBubbleColor', colorForPicker(eff.userBubble, '#282a2c'))}
            ${colorBoxHtml('입력창 배경', 'theme.inputBgColor', colorForPicker(eff.inputBg, '#1e1f20'))}
            ${colorBoxHtml('입력창 테두리', 'theme.inputBorderColor', colorForPicker(eff.inputBorder, '#3c4043'))}
            ${colorBoxHtml('구분선', 'theme.dividerColor', colorForPicker(eff.divider, isLight ? '#e3e6ec' : '#2d2e30'))}
          </div>
          <div class="ts-actions">
            <button type="button" class="ext-app-btn" data-ext-action="ts-reset-tokens">↺ 프리셋 색으로 초기화</button>
          </div>
          ${rangeGaugeHtml({ label: '카드 표면 투명도 (0=불투명 · 1=투명)', action: 'ts-field', path: 'theme.surfaceAlpha', min: 0, max: 1, step: 0.02, value: t.surfaceAlpha ?? 0, unit: '', liveItem: true })}
          <div style="margin-top:12px">
            <h4 style="margin:0 0 4px">🔎 가독성 대비</h4>
            <div class="ext-app-sub" style="margin:0 0 6px">WCAG AA는 본문 4.5:1 이상을 권장합니다. 낮은 항목은 색을 조정해 보세요.</div>
            ${contrastRows.length ? contrastRows.map(row => `<div class="ts-contrast-row"><span>${escHtml(row.label)}</span><b class="${contrastClass(row.ratio)}">${row.ratio.toFixed(2)}:1 · ${contrastLabel(row.ratio)}</b></div>`).join('') : '<div class="ts-lint warn">대비를 계산할 수 없는 색 형식입니다.</div>'}
          </div>
        </div>
        <div class="ext-app-card">
          <h4>🎛️ 화면 배치 옵션</h4>
          ${switchRowHtml('문단 양쪽 정렬', '서술 문단을 책처럼 좌우 균등 정렬합니다 (좁은 모바일 폭에서는 공백 벌어짐을 자동 완화).', 'ts-field', 'theme.justifyText', t.justifyText, true)}
          ${switchRowHtml('입력창을 중앙 캡슐 도크 형태로 변환', '공홈 AI 챗봇처럼 전송·메뉴 버튼까지 일체화된 둥근 플로팅 입력창을 적용합니다.', 'ts-field', 'layout.floatingCapsuleInput', l.floatingCapsuleInput, true)}
          ${switchRowHtml('젠(Zen) 집중 모드 — 사이드바 숨김', '사이드바를 감추고 본문에만 집중합니다.', 'ts-field', 'layout.zenMode', l.zenMode, true)}
          ${switchRowHtml('사이드바 좌↔우 반전 배치', '채팅 목록 사이드바를 오른쪽으로 옮깁니다.', 'ts-field', 'layout.sidebarRight', l.sidebarRight, true)}
          ${switchRowHtml('메시지 수정/삭제 버튼 호버 시에만 표시', '평소엔 상단 도구 아이콘을 은은히 숨겨 읽기 몰입감을 높입니다 (터치 화면 자동 예외).', 'ts-field', 'layout.hoverActionsOnly', l.hoverActionsOnly, true)}
          ${switchRowHtml('화자 이름 작게', '메시지 위 이름을 단정하게 줄여 본문에 시선을 모아 줍니다.', 'ts-field', 'layout.compactHeaders', l.compactHeaders, true)}
          <div class="ts-grid" style="margin-top:12px">
            <div class="ts-field" data-ts-live-item="1">
              <div class="ts-field-lbl"><span>에셋(삽화) 크기 맞춤</span></div>
              <select class="ext-app-select" data-ext-change="ts-field" data-path="layout.assetFit">
                <option value="original"${l.assetFit !== 'compact' ? ' selected' : ''}>✂️ 봇 원본 크기</option>
                <option value="compact"${l.assetFit === 'compact' ? ' selected' : ''}>📐 화면에 맞게 축소</option>
              </select>
            </div>
            ${rangeGaugeHtml({ label: '에셋 최대 크기 비율', action: 'ts-field', path: 'layout.assetScale', min: 50, max: 150, step: 10, value: l.assetScale ?? 100, unit: '%', liveItem: true })}
          </div>
        </div>
        <div class="ext-app-card" data-ext-form="css" data-ts-live-hide="1">
          <h4>✨ 추가 커스텀 CSS</h4>
          <textarea class="ts-area" name="customCSS" data-ext-change="ts-field" data-path="theme.customCSS" placeholder="/* 원하는 CSS 규칙을 직접 추가하세요 */">${escHtml(t.customCSS || '')}</textarea>
          <div class="ts-lint ${cssErrors ? 'bad' : (cssWarnings ? 'warn' : 'ok')}">
            ${cssErrors ? `⚠ CSS 오류 ${cssErrors}개 · 적용하려면 먼저 고쳐 주세요.` : (cssWarnings ? `· CSS 경고 ${cssWarnings}개 · 대부분 적용되지만 확인을 권장합니다.` : '✓ CSS 기본 검사 통과')}
            ${cssIssues.slice(0, 6).map(issue => `<div>${issue.level === 'error' ? '⚠' : '·'} ${issue.line}줄: ${escHtml(issue.msg)}</div>`).join('')}
          </div>
          <div class="ts-actions">
            <button type="button" class="ext-app-btn primary" data-ext-action="ts-save-css">커스텀 CSS 적용</button>
          </div>
        </div>
      </div>`;
    };

    const uxTabHtml = () => {
      const s = config.stealth;
      const sMode = normalizeStealthMode(s.mode);
      const l = config.layout;
      const a = config.antiFlicker;
      const scMode = normalizeScrollMode(a.scrollMode);
      const cssIssues = lintThemeCss(config.theme.customCSS);
      const cssErrors = cssIssues.filter(issue => issue.level === 'error').length;
      const cssWarnings = cssIssues.filter(issue => issue.level === 'warn').length;
      const scrollCards = [
        ['anchor', '📌 스마트 턴 고정 (권장)', '위쪽 턴을 읽거나 상태창·수정·리롤을 누를 때 보고 있던 바로 그 턴·문단 위치에 고정합니다.'],
        ['latest-start', '📖 새 응답 시 최신 턴 첫 줄로', '새 응답이 도착하면 해당 턴 첫 문단으로 맞춰 주고, 일반 새로고침에서는 읽던 턴 위치를 지킵니다.'],
        ['off', '⏸️ 스크롤 보정 끔', '플러그인이 스크롤 위치에 개입하지 않고 RisuAI 순정 스크롤 동작만 사용합니다.'],
      ];
      return `<div class="ts-wrap">
        <div class="ext-app-card">
          <h4>📌 채팅 새로고침 스크롤 보호 · 최신 턴 이동</h4>
          <div>최신 응답 문단 자동 이동 <button type="button" class="ext-app-btn" data-ext-action="ts-read" data-seconds="2">2초</button><button type="button" class="ext-app-btn" data-ext-action="ts-read" data-seconds="4">4초</button><button type="button" class="ext-app-btn" data-ext-action="ts-read" data-seconds="8">8초</button><button type="button" class="ext-app-btn" data-ext-action="ts-read" data-seconds="0">중지</button></div>
          <p class="ext-app-sub" style="margin:0 0 6px">스트리밍 완료·번역·리롤·봇 상태창 클릭 등으로 DOM이 다시 그려질 때 스크롤이 엉뚱한 턴으로 튀는 현상을 막습니다.</p>
          <div class="ts-mode-cards">
            ${scrollCards.map(([val, title, desc]) => `
              <button type="button" class="ts-mode-btn${scMode === val ? ' is-active' : ''}" data-ext-action="ts-scroll-mode" data-mode="${escHtml(val)}" aria-pressed="${scMode === val ? 'true' : 'false'}">
                <strong>${escHtml(title)}</strong>
                <span>${escHtml(desc)}</span>
              </button>
            `).join('')}
          </div>
          <div class="ts-actions" style="margin:0 0 8px">
            <button type="button" class="ext-app-btn primary" data-ext-action="ts-jump-turn-start">⬆ 최신 턴 첫 줄로 이동</button>
          </div>
          ${switchRowHtml('다시 그릴 때 턴별 높이 고정 (깜빡임·붕괴 방지)', '메시지 DOM이 교체되는 짧은 순간 이전 턴 높이를 유지해 화면이 0px로 접혔다 펴지며 튀는 현상을 막습니다.', 'ts-field', 'antiFlicker.enabled', a.enabled)}
          <div class="ts-grid" style="margin-top:10px">
            ${rangeGaugeHtml({ label: '높이 고정 유지 시간', action: 'ts-field', path: 'antiFlicker.lockMs', min: 350, max: 2400, step: 50, value: a.lockMs, unit: 'ms' })}
            ${rangeGaugeHtml({ label: '하단 밀착 판정 범위', action: 'ts-field', path: 'antiFlicker.bottomThresholdPx', min: 60, max: 320, step: 20, value: a.bottomThresholdPx ?? 120, unit: 'px' })}
          </div>
          ${switchRowHtml('고급: 화면 밖 메시지 가상화 (content-visibility)', '초장문 로그에서 렌더링 부하를 줄이지만, 역순 채팅창에서 장문 턴 스크롤 튐을 유발할 수 있어 기본 해제를 권장합니다.', 'ts-field', 'antiFlicker.offscreenVirtualization', Boolean(a.offscreenVirtualization))}
        </div>
        <div class="ext-app-card" data-ext-form="stealth-cfg">
          <h4>🕶️ 3단계 외출용 에셋 스텔스 & 빠른 편의</h4>
          <p class="ext-app-sub" style="margin:0 0 10px">이미지 태그뿐 아니라 인라인 <code>background: url(...)</code>·봇 <code>&lt;style&gt;</code> 배경·아바타까지 함께 제어합니다.</p>
          <div class="ts-actions" style="margin:0 0 10px">
            <button type="button" class="ext-app-btn${sMode === 'off' ? ' is-active' : ''}" data-ext-action="ts-stealth-mode" data-mode="off">🖼️ 표시 (꺼짐)</button>
            <button type="button" class="ext-app-btn${sMode === 'blur' ? ' is-active' : ''}" data-ext-action="ts-stealth-mode" data-mode="blur">🌫️ 가리기 (흐림)</button>
            <button type="button" class="ext-app-btn${sMode === 'hide' ? ' is-active' : ''}" data-ext-action="ts-stealth-mode" data-mode="hide">🙈 감추기 (완전 숨김)</button>
          </div>
          ${switchRowHtml('흐림 모드에서 마우스 올리면 원본 보기', '가리기(흐림) 상태일 때 이미지에 마우스를 올리면 일시적으로 선명하게 보여 줍니다.', 'ts-field', 'stealth.hoverReveal', s.hoverReveal !== false)}
          ${switchRowHtml('봇 스타일(<style>) 배경 이미지 자동 감지·차단', '봇이 CSS 클래스 background-image / url()로 띄우는 배경·CG·스탠딩도 자동으로 찾아 숨깁니다.', 'ts-field', 'stealth.scanBotStyles', s.scanBotStyles !== false)}
          ${switchRowHtml('빠른 단축키 사용 (스텔스 · 최신 턴 · 집중 모드)', '채팅 화면에서 Alt+Shift+S(스텔스 전환) · Alt+Shift+B(최신 턴) · Alt+Shift+Z(집중 모드) 단축키를 사용합니다.', 'ts-field', 'layout.enableHotkeys', l.enableHotkeys !== false)}
          ${switchRowHtml('두 쪽 종이책 뷰어 읽던 쪽수 기억', '새 메시지가 추가되지 않았다면 두 쪽 뷰어를 다시 열 때 이전에 읽던 펼침 쪽수로 바로 이어서 엽니다.', 'ts-field', 'layout.rememberBookPage', l.rememberBookPage !== false)}
          ${switchRowHtml('LIBRA 플로팅바 테마 위젯 표시', 'LIBRA 본체 플로팅바 대시보드(🎛)에 빠른 스텔스·스크롤 모드·집중·두 쪽 보기 위젯을 표시합니다.', 'ts-field', 'layout.showFloatingTopBar', l.showFloatingTopBar)}
          <div style="margin-top:10px">
            <div class="ts-field-lbl" style="margin-bottom:6px"><span>추가로 숨길 CSS 선택자 (쉼표/줄바꿈 구분)</span></div>
            <textarea class="ts-area" name="customSelectors" style="min-height:56px" data-ext-change="ts-field" data-path="stealth.customSelectors" placeholder=".my-custom-cg, #special-banner">${escHtml(s.customSelectors || '')}</textarea>
            <div class="ts-actions">
              <button type="button" class="ext-app-btn primary" data-ext-action="ts-save-stealth-selectors">선택자 적용</button>
            </div>
          </div>
        </div>
        <div class="ext-app-card">
          <h4>🧪 테마 진단</h4>
          <p class="ext-app-sub" style="margin:0 0 8px">RisuAI 화면 구조가 바뀌었거나 커스텀 CSS가 테마를 방해할 때 확인합니다. 실제 채팅 DOM은 수정하지 않습니다.</p>
          <div class="ts-actions" style="margin-top:0">
            <button type="button" class="ext-app-btn primary" data-ext-action="ts-probe-selectors">지금 화면 셀렉터 진단</button>
          </div>
          <div class="ts-lint ${cssErrors ? 'bad' : (cssWarnings ? 'warn' : 'ok')}" style="margin-top:8px">
            ${cssErrors ? `⚠ 커스텀 CSS 오류 ${cssErrors}개` : (cssWarnings ? `· 커스텀 CSS 경고 ${cssWarnings}개` : '✓ 커스텀 CSS 기본 검사 통과')}
            ${cssIssues.slice(0, 4).map(issue => `<div>${issue.level === 'error' ? '⚠' : '·'} ${issue.line}줄: ${escHtml(issue.msg)}</div>`).join('')}
          </div>
          ${probeState ? `<div class="ts-probe-list">${probeState.ok ? probeState.rows.map(row => `
            <div class="ts-probe-row">
              <span>${escHtml(row.label)}</span>
              <code title="${escHtml(row.selector)}">${escHtml(row.selector)}</code>
              <b class="${row.error ? 'bad' : (row.count > 0 ? 'ok' : 'bad')}">${row.error ? '오류' : `${row.count}개`}</b>
            </div>`).join('') : `<div class="ts-lint bad">${escHtml(probeState.reason === 'no_dom' ? 'RisuAI 화면을 읽을 수 없습니다. 화면 접근을 허용해 주세요.' : '진단하지 못했습니다.')}</div>`}</div>
            <div class="ext-app-sub" style="margin-top:6px">진단 시각: ${escHtml(new Date(probeState.at || Date.now()).toLocaleTimeString('ko-KR'))}</div>` : '<div class="ext-app-sub" style="margin-top:6px">아직 진단하지 않았습니다. 채팅 화면을 연 상태에서 눌러 주세요.</div>'}
        </div>
        <div class="ext-app-card" data-ext-form="backup-cfg">
          <h4>💾 테마 설정 백업 · 복원 및 초기화</h4>
          <p class="ext-app-sub" style="margin:0 0 8px">맞춰 놓은 프리셋·색상·가독성 조판·스크롤 보호·스텔스 설정을 JSON으로 내보내거나 붙여넣어 복원할 수 있습니다.</p>
          <textarea class="ts-area" name="f_configJson" style="min-height:72px" placeholder="‘설정 JSON 내보내기’를 누르면 여기에 현재 설정이 표시됩니다. 복원할 JSON을 붙여넣고 ‘불러와 적용’을 누르세요.">${escHtml(configExportBuf || '')}</textarea>
          <div class="ts-actions">
            <button type="button" class="ext-app-btn" data-ext-action="ts-export-cfg">📋 설정 JSON 내보내기</button>
            <button type="button" class="ext-app-btn primary" data-ext-action="ts-import-cfg">📥 JSON 불러와 적용</button>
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
        case 'theme.fontWeight': if ([400, 450, 500, 600].includes(num)) config.theme.fontWeight = num; break;
        case 'theme.letterSpacingEm': if (Number.isFinite(num)) config.theme.letterSpacingEm = Math.max(-0.04, Math.min(0.08, Math.round(num * 1000) / 1000)); break;
        case 'theme.paragraphGapEm': if (Number.isFinite(num)) config.theme.paragraphGapEm = Math.max(0, Math.min(1.6, Math.round(num * 100) / 100)); break;
        case 'theme.paragraphIndent': config.theme.paragraphIndent = bool; break;
        case 'theme.cleanKoreanItalic': config.theme.cleanKoreanItalic = bool; break;
        case 'theme.dialogueEmphasis': config.theme.dialogueEmphasis = bool; break;
        case 'theme.justifyText': config.theme.justifyText = bool; break;
        case 'theme.chatMaxWidth': if (Number.isFinite(num)) config.theme.chatMaxWidth = Math.max(560, Math.min(1200, num)); break;
        case 'theme.fontSize': if (Number.isFinite(num)) config.theme.fontSize = Math.max(12, Math.min(22, num)); break;
        case 'theme.lineHeight': if (Number.isFinite(num)) config.theme.lineHeight = Math.max(1.2, Math.min(2.4, num)); break;
        case 'theme.bubbleRadius': if (Number.isFinite(num)) config.theme.bubbleRadius = Math.max(0, Math.min(28, num)); break;
        case 'theme.accentColor': {
          const c = normalizeHexColor(rawValue, '');
          if (c) config.theme.accentColor = c;
          break;
        }
        case 'theme.quoteColor': {
          const c = normalizeHexColor(rawValue, '');
          if (c) config.theme.quoteColor = c;
          break;
        }
        case 'theme.quote2Color': config.theme.quote2Color = normalizeHexColor(rawValue, ''); break;
        case 'theme.italicColor': config.theme.italicColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.bgColor': config.theme.bgColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.panelColor': config.theme.panelColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.borderColor': config.theme.borderColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.textColor': config.theme.textColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.subColor': config.theme.subColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.userBubbleColor': config.theme.userBubbleColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.inputBgColor': config.theme.inputBgColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.inputBorderColor': config.theme.inputBorderColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.dividerColor': config.theme.dividerColor = normalizeHexColor(rawValue, ''); break;
        case 'theme.surfaceAlpha': if (Number.isFinite(num)) config.theme.surfaceAlpha = Math.max(0, Math.min(1, Math.round(num * 100) / 100)); break;
        case 'theme.customCSS': config.theme.customCSS = String(rawValue ?? ''); break;
        case 'layout.floatingCapsuleInput': config.layout.floatingCapsuleInput = bool; break;
        case 'layout.distinctUserBubble': config.layout.distinctUserBubble = bool; break;
        case 'layout.keepTypographyOnPreset': config.layout.keepTypographyOnPreset = bool; break;
        case 'layout.keepTypographyOnTheme': config.layout.keepTypographyOnTheme = bool; break;
        case 'layout.enableHotkeys': config.layout.enableHotkeys = bool; break;
        case 'layout.rememberBookPage': config.layout.rememberBookPage = bool; break;
        case 'layout.zenMode': config.layout.zenMode = bool; break;
        case 'layout.sidebarRight': config.layout.sidebarRight = bool; break;
        case 'layout.hoverActionsOnly': config.layout.hoverActionsOnly = bool; break;
        case 'layout.compactHeaders': config.layout.compactHeaders = bool; break;
        case 'layout.assetFit': config.layout.assetFit = rawValue === 'compact' ? 'compact' : 'original'; break;
        case 'layout.assetScale': if (Number.isFinite(num)) config.layout.assetScale = Math.max(50, Math.min(150, Math.round(num))); break;
        case 'layout.bookPaper': if (['auto', 'sepia', 'night', 'theme'].includes(String(rawValue))) config.layout.bookPaper = String(rawValue); break;
        case 'layout.bookFont': if (rawValue === 'auto' || FONT_STACKS[rawValue]) config.layout.bookFont = String(rawValue); break;
        case 'layout.showFloatingTopBar': config.layout.showFloatingTopBar = bool; break;
        case 'stealth.enabled':
          config.stealth.mode = bool ? 'hide' : 'off';
          config.stealth.hideSidebarAvatars = bool;
          break;
        case 'stealth.hoverReveal': config.stealth.hoverReveal = bool; break;
        case 'stealth.scanBotStyles': config.stealth.scanBotStyles = bool; break;
        case 'stealth.customSelectors': config.stealth.customSelectors = String(rawValue ?? ''); break;
        case 'antiFlicker.enabled': config.antiFlicker.enabled = bool; break;
        case 'antiFlicker.lockMs': if (Number.isFinite(num)) config.antiFlicker.lockMs = Math.max(300, Math.min(3000, num)); break;
        case 'antiFlicker.scrollMode': {
          const sm = normalizeScrollMode(rawValue);
          config.antiFlicker.scrollMode = sm;
          config.antiFlicker.preserveScrollAnchor = sm === 'anchor' || sm === 'latest-start';
          break;
        }
        case 'antiFlicker.bottomThresholdPx': if (Number.isFinite(num)) config.antiFlicker.bottomThresholdPx = Math.max(40, Math.min(360, Math.round(num))); break;
        case 'antiFlicker.offscreenVirtualization': config.antiFlicker.offscreenVirtualization = bool; break;
        default: return false;
      }
      return true;
    };

    const importConfigFromJson = async (rawJson) => {
      const txt = String(rawJson || '').trim();
      if (!txt) return { ok: false, reason: 'empty_json' };
      let parsed = null;
      try {
        parsed = JSON.parse(txt);
      } catch (err) {
        return { ok: false, reason: 'invalid_json', message: err?.message || String(err) };
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, reason: 'not_object' };
      }
      config = mergeConfig(parsed);
      configExportBuf = JSON.stringify(config, null, 2);
      await saveConfig();
      await syncQuickSettingsToCore();
      await setupAntiFlickerEngine();
      await applyAll();
      if (typeof syncBookReaderAppearance === 'function') await syncBookReaderAppearance(false);
      return { ok: true, config: cloneObj(config) };
    };

    const LIVE_PEEK_PATHS = new Set([
      'theme.bubbleStyle',
      'theme.fontFamily',
      'theme.fontWeight',
      'theme.letterSpacingEm',
      'theme.paragraphGapEm',
      'theme.paragraphIndent',
      'theme.cleanKoreanItalic',
      'theme.dialogueEmphasis',
      'theme.justifyText',
      'theme.chatMaxWidth',
      'theme.fontSize',
      'theme.lineHeight',
      'theme.bubbleRadius',
      'theme.accentColor',
      'theme.quoteColor',
      'theme.quote2Color',
      'theme.italicColor',
      'theme.bgColor',
      'theme.panelColor',
      'theme.borderColor',
      'theme.textColor',
      'theme.subColor',
      'theme.userBubbleColor',
      'theme.inputBgColor',
      'theme.inputBorderColor',
      'theme.dividerColor',
      'theme.surfaceAlpha',
      'layout.floatingCapsuleInput',
      'layout.distinctUserBubble',
      'layout.zenMode',
      'layout.sidebarRight',
      'layout.hoverActionsOnly',
      'layout.compactHeaders',
      'layout.assetFit',
      'layout.assetScale',
    ]);
    const peekState = {
      overlay: null,
      activeItem: null,
      dragging: false,
      timer: null,
      flushTimer: null,
      docUpHandler: null,
      docCancelHandler: null,
    };
    const exitLivePeek = () => {
      if (peekState.timer) { clearTimeout(peekState.timer); peekState.timer = null; }
      peekState.dragging = false;
      peekState.overlay?.classList?.remove?.('is-ts-peek');
      peekState.activeItem?.classList?.remove?.('is-ts-peek-active');
      peekState.activeItem = null;
    };
    const enterLivePeek = (overlay, itemEl, holdMs = 0) => {
      if (!overlay || !itemEl) return;
      if (peekState.timer) { clearTimeout(peekState.timer); peekState.timer = null; }
      if (peekState.activeItem && peekState.activeItem !== itemEl) {
        peekState.activeItem.classList?.remove?.('is-ts-peek-active');
      }
      peekState.overlay = overlay;
      peekState.activeItem = itemEl;
      overlay.classList?.add?.('is-ts-peek');
      itemEl.classList?.add?.('is-ts-peek-active');
      if (holdMs > 0) {
        peekState.timer = setTimeout(exitLivePeek, holdMs);
      }
    };
    const flushLiveThemeCss = () => {
      if (peekState.flushTimer) return;
      const run = () => {
        peekState.flushTimer = null;
        if (!stopped) void upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS());
      };
      // Run promptly so range dragging feels instant without flooding storage writes.
      peekState.flushTimer = setTimeout(run, 16);
      void upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS());
    };
    const bindStyleLivePeek = (overlay) => {
      if (!overlay || overlay._tsPeekBound) return;
      overlay._tsPeekBound = true;
      peekState.overlay = overlay;
      const doc = overlay.ownerDocument || pluginDoc();
      const resolveLiveItem = (t) => t?.closest?.('[data-ts-live-item]') || t?.closest?.('[data-ext-gauge-box]') || null;
      const safeBind = (type, fn) => {
        if (typeof overlay.addEventListener !== 'function') return false;
        try {
          const ret = overlay.addEventListener(type, fn);
          if (ret && typeof ret.catch === 'function') { ret.catch(() => {}); return false; }
          return true;
        } catch (_) { return false; }
      };
      overlay.addEventListener?.('pointerdown', (ev) => {
        const t = ev?.target;
        const tp = String(t?.type || '');
        if (tp !== 'range' && tp !== 'color') return;
        const item = resolveLiveItem(t);
        if (!item) return;
        peekState.dragging = true;
        enterLivePeek(overlay, item, 0);
      });
      const liveInputHandler = (ev) => {
        const t = ev?.target;
        const tp = String(t?.type || '');
        if (tp !== 'range' && tp !== 'color') return;
        const pathStr = String(t?.dataset?.path || t?.getAttribute?.('data-path') || '');
        if (!LIVE_PEEK_PATHS.has(pathStr)) return;
        const item = resolveLiveItem(t);
        if (!item) return;
        setByFieldPath(pathStr, t.value);
        enterLivePeek(overlay, item, tp === 'color' ? 1100 : 0);
        flushLiveThemeCss();
      };
      const liveChangeHandler = (ev) => {
        const t = ev?.target;
        const pathStr = String(t?.dataset?.path || t?.getAttribute?.('data-path') || '');
        if (!LIVE_PEEK_PATHS.has(pathStr)) return;
        const tp = String(t?.type || '');
        const isToggleSelectOrColor = tp === 'checkbox' || tp === 'color' || String(t?.tagName || '').toLowerCase() === 'select';
        if (!isToggleSelectOrColor) return;
        const item = resolveLiveItem(t);
        if (item) enterLivePeek(overlay, item, 1300);
      };
      const inputBound = safeBind('input', liveInputHandler);
      const changeBound = safeBind('change', liveChangeHandler);
      if (!inputBound || !changeBound) {
        // Hosts that block input/change still get a delegated fallback.
        const onFallback = (ev) => {
          const t = ev?.target;
          const tag = String(t?.tagName || '').toLowerCase();
          const tp = String(t?.type || '');
          if (ev.type === 'pointerup' && tp !== 'range') return;
          if (ev.type === 'keyup' && !['input', 'select', 'textarea'].includes(tag)) return;
          if (ev.type === 'click' && !['checkbox', 'radio'].includes(tp)) return;
          liveInputHandler(ev);
          liveChangeHandler(ev);
        };
        safeBind('pointerup', onFallback);
        safeBind('keyup', onFallback);
        safeBind('click', onFallback);
      }
      overlay.addEventListener?.('focusin', (ev) => {
        const t = ev?.target;
        if (String(t?.tagName || '').toLowerCase() !== 'select') return;
        const pathStr = String(t?.dataset?.path || t?.getAttribute?.('data-path') || '');
        if (!LIVE_PEEK_PATHS.has(pathStr)) return;
        const item = resolveLiveItem(t);
        if (item) enterLivePeek(overlay, item, 0);
      });
      overlay.addEventListener?.('focusout', (ev) => {
        const t = ev?.target;
        if (String(t?.tagName || '').toLowerCase() !== 'select') return;
        if (!peekState.dragging) {
          if (peekState.timer) clearTimeout(peekState.timer);
          peekState.timer = setTimeout(exitLivePeek, 350);
        }
      });
      overlay.addEventListener?.('click', (ev) => {
        if (!overlay.classList?.contains?.('is-ts-peek')) return;
        const t = ev?.target;
        if (t?.closest?.('.is-ts-peek-active') || resolveLiveItem(t)) return;
        exitLivePeek();
      });
      if (doc?.addEventListener && !peekState.docUpHandler) {
        peekState.docUpHandler = () => {
          if (!peekState.dragging) return;
          peekState.dragging = false;
          if (peekState.timer) clearTimeout(peekState.timer);
          peekState.timer = setTimeout(exitLivePeek, 350);
        };
        peekState.docCancelHandler = peekState.docUpHandler;
        try {
          doc.addEventListener('pointerup', peekState.docUpHandler, true);
          doc.addEventListener('pointercancel', peekState.docCancelHandler, true);
        } catch (_) {}
      }
    };
    const scheduleBindStyleLivePeek = () => {
      const attach = () => {
        if (stopped) return;
        const doc = pluginDoc();
        const ov = doc?.getElementById?.(`libra-link-app-${PLUGIN_ID.replace(/[^a-zA-Z0-9_-]+/g, '-')}`);
        if (ov) bindStyleLivePeek(ov);
      };
      if (typeof queueMicrotask === 'function') queueMicrotask(attach);
      setTimeout(attach, 0);
    };

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Theme Studio',
      subtitle: '테마 · 한국어 가독성 · 스텔스 · 스크롤 보호',
      icon: '🎨',
      accent: '#8ab4f8',
      order: 40,
      getBadge: () => {
        const active = findLibraryTheme(themeLibrary.activeId);
        return String(active?.name || PRESETS[config.theme.preset]?.label || 'Theme').slice(0, 24);
      },
      render: async () => {
        scheduleBindStyleLivePeek();
        schedulePreviewPaint();
        scheduleThemeFilePicker();
        void syncWebFonts();
        const curPreset = PRESETS[config.theme.preset] || PRESETS['ai-gemini'];
        const scMode = normalizeScrollMode(config.antiFlicker.scrollMode);
        const headerBadges = [
          curPreset.label,
          `${scrollModeIcon(scMode)} ${scrollModeShortLabel(scMode)}`,
          config.layout.zenMode ? '🧘 집중 모드' : '',
        ].filter(Boolean);
        const sMode = normalizeStealthMode(config.stealth.mode);
        const headerActions = [
          { action: 'ts-open-book', label: '📖 두 쪽 보기', primary: true, title: '현재 채팅을 두 쪽 종이책 뷰어로 열기' },
          { action: 'ts-toggle-stealth', label: sMode === 'blur' ? '🌫️ 스텔스: 흐림' : (sMode === 'hide' ? '🙈 스텔스: 감춤' : '🖼️ 스텔스: 꺼짐'), active: sMode !== 'off', title: '표시 / 흐림 / 감춤 순환 전환' },
        ];
        return {
          headerBadges,
          headerActions,
          tabs: [
            { id: 'presets', label: '🎨 테마 프리셋', html: `<style>${TS_CSS}</style>${presetsTabHtml()}` },
            { id: 'library', label: '🗂️ 내 테마', html: `<style>${TS_CSS}</style>${libraryTabHtml()}` },
            { id: 'style', label: '🎛️ 레이아웃 · 글꼴', html: `<style>${TS_CSS}</style>${styleTabHtml()}` },
            { id: 'ux', label: '🕶️ 스텔스 · 편의', html: `<style>${TS_CSS}</style>${uxTabHtml()}` },
          ],
        };
      },
      onAction: async (action, payload = {}) => {
        if (action === 'ts-preset') {
          const ok = await applyPresetByKey(String(payload.preset || ''));
          return ok
            ? { ok: true, toast: `🎨 프리셋 적용: ${PRESETS[config.theme.preset].label}${config.layout.keepTypographyOnPreset ? ' (내 글꼴·스텔스 유지)' : ''}` }
            : { ok: false, refresh: false, toast: '알 수 없는 프리셋입니다.' };
        }
        if (action === 'ts-field') {
          const pathStr = String(payload.path || '');
          const ok = setByFieldPath(pathStr, payload.value);
          if (!ok) return { ok: false, refresh: false, toast: '지원하지 않는 설정 항목입니다.' };
          await saveConfig();
          schedulePreviewPaint();
          await syncQuickSettingsToCore();
          if (
            pathStr.startsWith('antiFlicker.')
            || pathStr === 'stealth.scanBotStyles'
            || pathStr === 'layout.enableHotkeys'
            || pathStr === 'layout.distinctUserBubble'
          ) {
            await setupAntiFlickerEngine();
          }
          if (LIVE_PEEK_PATHS.has(pathStr)) {
            if (pathStr === 'theme.fontFamily') {
              await syncWebFonts();
              try {
                const prevEl = pluginDoc()?.querySelector?.('[data-ts-font-preview="1"]');
                if (prevEl?.style) prevEl.style.fontFamily = (FONT_STACKS[config.theme.fontFamily] || FONT_STACKS.inherit).css;
              } catch (_) {}
            }
            if (pathStr === 'theme.quoteColor' || pathStr === 'theme.quote2Color' || pathStr === 'theme.italicColor') {
              await applyAll();
              return { ok: true, refresh: false };
            }
            await upsertStyleTag('theme-layout-stealth', buildLayoutAndThemeCSS());
            await syncTopBar();
            await syncBookReaderAppearance(false);
            return { ok: true, refresh: false };
          }
          await applyAll();
          return { ok: true };
        }
        if (action === 'ts-reset-colors') {
          await resetPresetColors();
          return { ok: true, toast: '🎨 현재 프리셋의 기본 색상으로 복원했습니다.' };
        }
        if (action === 'ts-scroll-mode') {
          const res = await setScrollRefreshMode(payload.mode);
          const msgMap = {
            anchor: '📌 스마트 턴 고정: 읽던 턴·문단 위치를 지킵니다.',
            'latest-start': '📖 새 응답 시 최신 턴 첫 줄로 이동합니다.',
            off: '⏸️ 스크롤 보정을 껐습니다.',
          };
          return { ok: true, toast: msgMap[res.scrollMode] || '스크롤 모드를 변경했습니다.' };
        }
        if(action==='ts-read'){
          const n=Number(payload.seconds);
          const ok=await readParagraphs([2,4,8].includes(n)?n:0);
          return {ok:true,toast:ok?'문단 자동 이동 시작':n?'읽을 문단이 없습니다':'자동 이동 중지',refresh:false};
        }
        if (action === 'ts-jump-turn-start') {
          await scrollToLatestTurnStart();
          return { ok: true, refresh: false, toast: '⬆ 최신 턴 시작 위치로 이동했습니다.' };
        }
        if (action === 'ts-export-cfg') {
          configExportBuf = JSON.stringify(config, null, 2);
          try {
            if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
              await navigator.clipboard.writeText(configExportBuf);
            }
          } catch (_) {}
          return { ok: true, toast: '📋 현재 테마 설정 JSON을 내보냈습니다.' };
        }
        if (action === 'ts-import-cfg') {
          const res = await importConfigFromJson(payload.f_configJson);
          if (!res.ok) return { ok: false, refresh: false, toast: '⚠️ 올바른 설정 JSON을 붙여넣어 주세요.' };
          return { ok: true, toast: '📥 설정 JSON을 불러와 적용했습니다.' };
        }
        if (action === 'ts-save-css') {
          const css = String(payload.customCSS ?? '');
          const issues = lintThemeCss(css);
          const errors = issues.filter(issue => issue.level === 'error');
          if (errors.length) {
            return { ok: false, refresh: false, toast: `⚠ CSS 오류 ${errors.length}개를 먼저 고쳐 주세요. (${errors[0].line}줄: ${errors[0].msg})` };
          }
          config.theme.customCSS = css;
          await saveConfig();
          await applyAll();
          return { ok: true, toast: issues.length ? `✨ 커스텀 CSS를 적용했습니다. 경고 ${issues.length}개가 있습니다.` : '✨ 커스텀 CSS를 적용했습니다.' };
        }
        if (action === 'ts-save-theme') {
          const active = findLibraryTheme(themeLibrary.activeId);
          const name = String(payload.themeName || '').trim() || active?.name || '내 테마';
          const doc = active && name === active.name
            ? await updateLibraryThemeFromConfig(active.id)
            : await saveThemeFromConfig(name);
          return { ok: true, toast: `🗂️ '${doc.name}' 테마를 저장했습니다.` };
        }
        if (action === 'ts-update-theme') {
          const doc = await updateLibraryThemeFromConfig(String(payload.id || ''));
          return doc
            ? { ok: true, toast: `🗂️ '${doc.name}' 테마를 현재 설정으로 업데이트했습니다.` }
            : { ok: false, refresh: false, toast: '테마를 찾지 못했습니다.' };
        }
        if (action === 'ts-apply-theme') {
          const ok = await applyLibraryTheme(String(payload.id || ''));
          return ok
            ? { ok: true, toast: `🎨 테마를 적용했습니다.` }
            : { ok: false, refresh: false, toast: '테마를 찾지 못했습니다.' };
        }
        if (action === 'ts-delete-theme') {
          const doc = findLibraryTheme(String(payload.id || ''));
          if (!doc) return { ok: false, refresh: false, toast: '테마를 찾지 못했습니다.' };
          await deleteLibraryTheme(doc.id);
          return { ok: true, toast: `🗑️ '${doc.name}' 테마를 삭제했습니다.` };
        }
        if (action === 'ts-duplicate-theme') {
          const copy = await duplicateLibraryTheme(String(payload.id || ''));
          return copy
            ? { ok: true, toast: `🗂️ '${copy.name}' 테마를 만들었습니다.` }
            : { ok: false, refresh: false, toast: '테마를 찾지 못했습니다.' };
        }
        if (action === 'ts-download-theme') {
          const doc = findLibraryTheme(String(payload.id || ''));
          if (!doc) return { ok: false, refresh: false, toast: '테마를 찾지 못했습니다.' };
          const { text, ok } = downloadThemeDoc(doc);
          libraryExportBuf = text;
          return { ok: true, toast: ok ? `⬇ '${doc.name}' 테마를 파일로 저장했습니다.` : '⬇ 파일 저장을 지원하지 않는 환경입니다. JSON을 아래에 표시했습니다.' };
        }
        if (action === 'ts-download-current-theme') {
          const active = findLibraryTheme(themeLibrary.activeId);
          const doc = {
            id: active?.id || 'current',
            name: active?.name || '현재 테마',
            theme: normalizeThemeDoc(config.theme),
            updatedAt: Date.now(),
          };
          const { text, ok } = downloadThemeDoc(doc);
          libraryExportBuf = text;
          return { ok: true, toast: ok ? '⬇ 현재 테마를 파일로 저장했습니다.' : '⬇ 파일 저장을 지원하지 않는 환경입니다. JSON을 아래에 표시했습니다.' };
        }
        if (action === 'ts-pick-theme-file') {
          const input = pluginDoc()?.querySelector?.('[data-ts-theme-file-input="1"]');
          if (!input?.click) return { ok: false, refresh: false, toast: '파일 선택을 열 수 없습니다. 아래 붙여넣기 가져오기를 사용해 주세요.' };
          bindThemeFilePicker();
          input.click();
          return { ok: true, refresh: false };
        }
        if (action === 'ts-import-theme-file') {
          const res = await importThemeText(payload.f_themeImportFile);
          if (!res.ok) return { ok: false, refresh: false, toast: `⚠ ${res.error}` };
          libraryImportBuf = '';
          return { ok: true, toast: `📥 '${res.doc.name}' 테마를 파일에서 가져와 적용했습니다.` };
        }
        if (action === 'ts-export-theme') {
          const text = exportThemeById(String(payload.id || ''));
          if (!text) return { ok: false, refresh: false, toast: '테마를 찾지 못했습니다.' };
          libraryExportBuf = text;
          const copied = await copyTextSafe(text);
          return { ok: true, toast: copied ? '📋 테마 JSON을 복사하고 아래에 표시했습니다.' : '📄 테마 JSON을 아래에 표시했습니다.' };
        }
        if (action === 'ts-share-theme') {
          const text = shareThemeById(String(payload.id || ''));
          if (!text) return { ok: false, refresh: false, toast: '테마를 찾지 못했습니다.' };
          libraryExportBuf = text;
          const copied = await copyTextSafe(text);
          return { ok: true, toast: copied ? '🔗 공유 코드를 복사하고 아래에 표시했습니다.' : '🔗 공유 코드를 아래에 표시했습니다.' };
        }
        if (action === 'ts-theme-import-draft') {
          libraryImportBuf = String(payload.value ?? '');
          return { ok: true, refresh: false };
        }
        if (action === 'ts-import-theme') {
          const res = await importThemeText(payload.f_themeImport);
          if (!res.ok) return { ok: false, refresh: false, toast: `⚠ ${res.error}` };
          libraryImportBuf = '';
          return { ok: true, toast: `📥 '${res.doc.name}' 테마를 가져와 적용했습니다.` };
        }
        if (action === 'ts-copy-theme-export') {
          if (!libraryExportBuf) return { ok: false, refresh: false, toast: '먼저 테마 JSON이나 공유 코드를 만들어 주세요.' };
          const copied = await copyTextSafe(libraryExportBuf);
          return { ok: true, refresh: false, toast: copied ? '📋 클립보드에 복사했습니다.' : '클립보드에 복사하지 못했습니다.' };
        }
        if (action === 'ts-clear-theme-export') {
          libraryExportBuf = '';
          return { ok: true, toast: '내보내기 내용을 비웠습니다.' };
        }
        if (action === 'ts-preview-device') {
          previewDevice = String(payload.device || '') === 'mobile' ? 'mobile' : 'desktop';
          return { ok: true };
        }
        if (action === 'ts-reset-tokens') {
          blankThemeTokenOverrides();
          await saveConfig();
          await applyAll();
          return { ok: true, toast: '↺ 테마 토큰을 프리셋 기본값으로 되돌렸습니다.' };
        }
        if (action === 'ts-probe-selectors') {
          probeState = await probeThemeSelectors();
          return probeState.ok
            ? { ok: true, toast: '🧪 화면 셀렉터 진단을 완료했습니다.' }
            : { ok: true, refresh: true, toast: '⚠ RisuAI 화면을 읽지 못했습니다. 화면 접근을 확인해 주세요.' };
        }
        if (action === 'ts-save-stealth-selectors') {
          config.stealth.customSelectors = String(payload.customSelectors ?? '');
          await saveConfig();
          await applyAll();
          return { ok: true, toast: '🕶️ 추가 숨김 선택자를 적용했습니다.' };
        }
        if (action === 'ts-stealth-mode') {
          const res = await setStealthMode(payload.mode);
          const msg = res.stealth === 'blur' ? '🌫️ 흐림 가리기 ON' : (res.stealth === 'hide' ? '🙈 완전 감춤 ON' : '🖼️ 에셋 표시 (스텔스 OFF)');
          return { ok: true, toast: msg };
        }
        if (action === 'ts-toggle-stealth') {
          const res = await toggleStealthMode();
          const msg = res.stealth === 'blur' ? '🌫️ 흐림 가리기 ON' : (res.stealth === 'hide' ? '🙈 완전 감춤 ON' : '🖼️ 에셋 표시 (스텔스 OFF)');
          return { ok: true, toast: msg };
        }
        if (action === 'ts-open-book') {
          const r = await openBookReader();
          return r?.ok ? { ok: true, refresh: false } : { ok: false, refresh: false, toast: '두 쪽 보기 뷰어를 열지 못했습니다.' };
        }
        if (action === 'ts-reset') {
          await resetToOriginal();
          return { ok: true, toast: '🔄 RisuAI 원본 기본값으로 복원했습니다.' };
        }
        if (action === 'ts-req-perm') {
          rootDoc = null;
          await sdk.permissions?.requestAll?.({ force: true }).catch(() => null);
          await ensureRootDocument();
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
        scrollMode: normalizeScrollMode(config.antiFlicker.scrollMode),
        topBarActive: Boolean(!config.layout.showFloatingTopBar || PRESETS[config.theme.preset]?.useNativeDefault || Boolean(unregisterThemeWidget)),
        themeLibrary: themeLibrary.items.length,
        activeTheme: findLibraryTheme(themeLibrary.activeId)?.name || '',
        cssErrors: lintThemeCss(config.theme.customCSS).filter(issue => issue.level === 'error').length,
      },
    });

    const apiPublic = Object.freeze({
      getConfig: () => cloneObj(config),
      listPresets: () => Object.keys(PRESETS),
      setPreset: applyPresetByKey,
      resetPresetColors,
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
        if (typeof syncBookReaderAppearance === 'function') await syncBookReaderAppearance(false);
        return cloneObj(config);
      },
      exportConfigJson: () => JSON.stringify(config, null, 2),
      importConfigJson: importConfigFromJson,
      getThemeLibrary: () => cloneObj(themeLibrary),
      listThemes: () => cloneObj(themeLibrary.items),
      saveCurrentTheme: saveThemeFromConfig,
      updateThemeFromCurrent: updateLibraryThemeFromConfig,
      applyThemeById: applyLibraryTheme,
      deleteThemeById: deleteLibraryTheme,
      duplicateThemeById: duplicateLibraryTheme,
      exportThemeById,
      shareThemeById,
      parseThemeShare: parseThemeDocument,
      importThemeText,
      getPreviewHtml: () => buildThemePreviewDoc(config.theme),
      getPreviewDevice: () => previewDevice,
      setPreviewDevice: (device) => {
        previewDevice = String(device || '') === 'mobile' ? 'mobile' : 'desktop';
        schedulePreviewPaint();
        return previewDevice;
      },
      lintCss: lintThemeCss,
      getContrastRows: () => themeContrastRows(config.theme),
      probeSelectors: probeThemeSelectors,
      reset: resetToOriginal,
      applyAll,
      buildCSS: buildLayoutAndThemeCSS,
      extractAssetSelectorsFromCss,
      scanStealthStyles: scanAndSyncDynamicStealthCSS,
      setStealthMode,
      cycleStealthMode,
      getScrollState: () => ({
        scrollMode: normalizeScrollMode(config.antiFlicker.scrollMode),
        anchor: anchorState ? cloneObj(anchorState) : null,
        isLockActive,
        trackedTurns: turnHeightMap.size,
      }),
      setScrollMode: setScrollRefreshMode,
      cycleScrollMode: cycleScrollRefreshMode,
      captureScrollAnchor,
      handleChatRefresh: handleChatDomRefresh,
      scrollToLatestTurnStart,
      syncChatRoles: () => syncChatDomMetadata(null, true),
      openBookReader,
      closeBookReader,
      flipBookPage,
      goToBookSpread,
      getBookReaderState: () => (bookState ? {
        open: true,
        paper: bookState.paper,
        font: resolveEffectiveBookFont(),
        bookFont: config.layout.bookFont || 'auto',
        spreadIdx: bookState.spreadIdx,
        totalSpreads: bookState.totalSpreads,
        totalPages: bookState.totalPages,
        singlePage: bookState.singlePage,
        charName: bookState.charName,
        chatName: bookState.chatName,
        messageCount: bookState.messageCount,
      } : { open: false }),
      evalBookCBS,
      normalizeBookScriptVars,
      collectBookDisplayScripts,
      applyBookDisplayRegex,
      selfCheck,
    });
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_ThemeStudioAPI = apiPublic;

    const cleanup = async () => {
      pauseReading();
      unregisterRead?.();
      stopped = true;
      exitLivePeek();
      if (previewPaintTimer) { clearTimeout(previewPaintTimer); previewPaintTimer = null; }
      if (peekState.flushTimer) { clearTimeout(peekState.flushTimer); peekState.flushTimer = null; }
      if (peekState.docUpHandler) {
        const pDoc = pluginDoc();
        try {
          pDoc?.removeEventListener?.('pointerup', peekState.docUpHandler, true);
          pDoc?.removeEventListener?.('pointercancel', peekState.docCancelHandler, true);
        } catch (_) {}
        peekState.docUpHandler = null;
        peekState.docCancelHandler = null;
      }
      await closeBookReader();
      if (stealthScanTimer) {
        clearTimeout(stealthScanTimer);
        stealthScanTimer = null;
      }
      if (lockReleaseTimer) {
        clearTimeout(lockReleaseTimer);
        lockReleaseTimer = null;
      }
      if (refreshDebounceTimer) {
        clearTimeout(refreshDebounceTimer);
        refreshDebounceTimer = null;
      }
      if (scrollCaptureTimer) {
        clearTimeout(scrollCaptureTimer);
        scrollCaptureTimer = null;
      }
      await Promise.all([
        upsertStyleTag('anti-flicker', ''),
        upsertStyleTag('theme-layout-stealth', ''),
        upsertStyleTag('webfonts', ''),
        upsertStyleTag('stealth-dynamic', ''),
        releaseMessageHeightLocks(),
      ]);
      lastRootWebFontCss = '';
      lastDynamicStealthCss = '';
      styleTextCache.clear();
      turnHeightMap.clear();
      hashMetaCache.clear();
      bookSpreadMemory.clear();
      try { pluginDoc()?.getElementById?.(PLUGIN_WEBFONT_STYLE_ID)?.remove?.(); } catch (_) {}
      while (boundDomEvents.length) {
        await unbindDomEvent(boundDomEvents.pop());
      }
      if (hotkeyEventRec) {
        await unbindDomEvent(hotkeyEventRec);
        hotkeyEventRec = null;
      }
      if (mutationObserver && typeof mutationObserver.disconnect === 'function') {
        try { await mutationObserver.disconnect(); } catch (_) {}
        mutationObserver = null;
      }
      if (stealthObserver && typeof stealthObserver.disconnect === 'function') {
        try { await stealthObserver.disconnect(); } catch (_) {}
        stealthObserver = null;
      }
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_ThemeStudioAPI === apiPublic) {
        try { delete globalThis.LIBRA_ThemeStudioAPI; } catch (_) {}
      }
      try { unsubStatus?.(); } catch (_) {}
      removeThemeWidget();
      try { unregisterStealthDock?.(); unregisterThemeDock?.(); unregisterBookDock?.(); unregisterLatestTurnDock?.(); unregisterHamburgerBtn?.(); } catch (_) {}
      unregisterHamburgerBtn = null;
      const hostApi = getHostApi();
      if (hostApi) {
        try { await hostApi.unregisterButton?.('libra-theme-studio-btn'); } catch (_) {}
        try { await hostApi.removeButton?.('libra-theme-studio-btn'); } catch (_) {}
      }
      await closeBookReader();
      bookAssetUrlCache.clear();
      revokeBookObjectUrls();
    };
    sdk.onUnload(cleanup);

    let unregisterStealthDock = null;
    let unregisterThemeDock = null;
    let unregisterBookDock = null;
    let unregisterLatestTurnDock = null;
    let unregisterHamburgerBtn = null;
    function syncThemeDockButtons() {
      const sMode = normalizeStealthMode(config.stealth.mode);
      sdk.ui.updateDockButton?.('toggle-stealth', {
        icon: sMode === 'blur' ? '🌫️' : (sMode === 'hide' ? '🙈' : '👁️'),
        label: sMode === 'blur' ? '스텔스 흐림 ON' : (sMode === 'hide' ? '스텔스 가리기 ON' : '스텔스 모드 전환'),
        active: sMode !== 'off'
      });
    }

    const unsubStatus = sdk.onStatus?.((st) => {
      if (!configLoaded || stopped) return;
      if (st?.connected) void syncTopBar();
    });

    unregisterStealthDock = sdk.ui.registerDockButton?.({
      id: 'toggle-stealth',
      placement: 'launchpad',
      icon: '🕶️',
      label: '스텔스 모드 전환',
      shortLabel: '가리기',
      category: '테마',
      order: 40,
      onClick: toggleStealthMode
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
    unregisterBookDock = sdk.ui.registerDockButton?.({
      id: 'open-book-reader',
      placement: 'launchpad',
      icon: '📖',
      label: '두 쪽 보기 뷰어',
      shortLabel: '두 쪽',
      category: '테마',
      order: 42,
      onClick: openBookReader
    });
    const unregisterRead=sdk.ui.registerDockButton?.({id:'read-paragraphs',placement:'menu',icon:'📖',label:'자동 읽기 시작·중지',category:'테마',
      onClick:async()=>{await readParagraphs(readerTick?0:readerSpeed);return {ok:true};}});
    unregisterLatestTurnDock = sdk.ui.registerDockButton?.({
      id: 'latest-turn',
      placement: 'bar',
      icon: '⬆',
      label: '최신 턴',
      shortLabel: '최신 턴',
      category: '테마',
      order: 25,
      title: '최신 턴 첫 줄로 이동 (Alt+Shift+B)',
      onClick: async () => {
        await scrollToLatestTurnStart();
        return { ok: true };
      }
    });

    // Boot initialization
    const bootReady = (async () => {
      await loadConfig();
      await loadThemeLibrary();
      if (stopped) return;
      configLoaded = true;
      syncThemeDockButtons();
      const api = getHostApi();
      if (!(sdk.permissions?.getState?.()?.requestedAt > 0) && typeof api?.requestPluginPermission === 'function') {
        try { await api.requestPluginPermission('mainDom'); } catch (_) {}
      }
      if (stopped) return;
      await ensureRootDocument();
      if (stopped) return;
      await setupAntiFlickerEngine();
      if (stopped) return;
      await applyAll();
      await syncQuickSettingsToCore();
      if (!stopped && typeof api?.registerButton === 'function') {
        try {
          const btnRet = await api.registerButton({
            name: 'LIBRA 테마',
            icon: '🎨',
            iconType: 'html',
            location: 'hamburger',
            id: 'libra-theme-studio-btn',
          }, openStudio);
          if (typeof btnRet === 'function') unregisterHamburgerBtn = btnRet;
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
        if (values.scrollMode && ['anchor', 'latest-start', 'off'].includes(String(values.scrollMode))) {
          const nextSc = normalizeScrollMode(values.scrollMode);
          if (nextSc !== config.antiFlicker.scrollMode) {
            config.antiFlicker.scrollMode = nextSc;
            config.antiFlicker.preserveScrollAnchor = nextSc === 'anchor' || nextSc === 'latest-start';
            changed = true;
          }
        }
        if (values.stealthMode && ['off', 'blur', 'hide'].includes(String(values.stealthMode))) {
          const nextMode = normalizeStealthMode(values.stealthMode);
          if (nextMode !== config.stealth.mode) {
            config.stealth.mode = nextMode;
            config.stealth.hideSidebarAvatars = nextMode !== 'off';
            changed = true;
          }
        } else if (typeof values.stealthEnabled === 'boolean') {
          const nextMode = values.stealthEnabled ? (config.stealth.mode === 'blur' ? 'blur' : 'hide') : 'off';
          if (nextMode !== config.stealth.mode) {
            config.stealth.mode = nextMode;
            config.stealth.hideSidebarAvatars = values.stealthEnabled;
            changed = true;
          }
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
