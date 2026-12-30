//@name libra_story_author_core
//@display-name LIBRA Story Author
//@author rusinus12-droid
//@api 3.0
//@version 3.0.4
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_story_author_core.js
//@allowed-ipc libra_world_manager libra_game_weaver_v3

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

  /**
   * LIBRA Story Author (LibraLink extension plugin)
   *
   * Port of the v3 "Libra Story Author core" sub-plugin onto LIBRA World Manager v4.
   * v3 read the narrative tracker, planner and director state out of the old core runtime
   * (MemoryEngine.CONFIG, NarrativeTracker, EntityManager, HierarchicalWorldManager ...).
   * Those layers are gone in v4, so this extension rebuilds the same three roles on the
   * LibraLink SDK:
   *
   *   1) Story Ledger X  deterministic narrative ledger (conflicts, consequences, payoffs,
   *                      scene deltas, motifs). Fed by the core's L0 turn packets (N/P axes,
   *                      RESOLVED keys) and by the planner below. No AI call.
   *   2) Story Author    narrative planner (arc, goal, tensions, next beats, guardrails).
   *                      Uses the core's AI connection through sdk.llm (capability llm:aux)
   *                      every `planInterval` turns, with the v3 heuristic plan as fallback.
   *   3) Director        turns the plan into execution rules (mandate, required outcomes,
   *                      forbidden moves, pacing). sdk.llm with heuristic fallback.
   *
   * Prompt routing: the plan goes to the archive tier (Static Context); director rules and
   * ledger hints go to the live tier (Live Context). All settings live in this manifest and
   * are edited in the LIBRA hub. State is per chat (sdk.storage, auto-cloned on chat copy).
   * AI passes run in the background after the turn hook returns, so a slow model never
   * blocks the core's memory sync.
   */

  const PLUGIN_ID = 'libra.story.author';
  const PLUGIN_NAME = 'LIBRA Story Author';
  const PLUGIN_VERSION = '3.0.4';
  const STATE_KEY = 'state';
  const LEGACY_STATE_PREFIX = 'LIBRA_STORY_LEDGER_X_V1::';
  const LEDGER_LIMITS = Object.freeze({ conflicts: 32, consequences: 48, payoffs: 48, sceneDeltas: 24, themes: 16 });
  const TURN_ID_MEMORY = 240;

  const manifest = Object.freeze({
    id: PLUGIN_ID,
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '서사 원장·스토리 작가·감독·자율 연재 계층. 시간의 흐름(장면 고착 방지 및 며칠·한 달 후 예정)과 개연성 기반 인물 등장·상호작용을 아우르는 단·중·장기 로드맵으로 살아 숨 쉬는 이야기를 설계합니다.',
    author: LibraLink.CONFIG.REPO.owner,
    homepage: LibraLink.CONFIG.REPO.url,
    order: { bucket: 'normal', priority: 30 },
    capabilities: ['memory:read', 'prompt:archive', 'prompt:live', 'llm:aux', 'storage:scoped', 'ipc:send', 'ipc:receive', 'ui:slot'],
    permissions: [
      { id: 'db', label: 'DB 읽기', reason: '현재 유저 페르소나 이름 자동 감지' },
      { id: 'mainDom', label: 'UI 입력 보조', reason: '스토리 작가 스튜디오 입력 초안 보존 및 단축키 지원' }
    ],
    allowedIpc: ['libra.ooc.assistant', 'libra.entity.core', 'libra.world.core', 'libra.expanded.universe', 'libra.game.weaver.v3'],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'Story Author 사용', section: '일반' },
      { key: 'useAI', type: 'boolean', defaultValue: true, label: 'AI 연결로 계획·연출 갱신', description: '끄면 결정론적 휴리스틱만 사용합니다.', section: '일반' },
      { key: 'planInterval', type: 'number', defaultValue: 2, min: 1, max: 20, step: 1, label: '계획 갱신 간격 (턴)', section: '일반' },
      { key: 'floatingDockMode', type: 'select', defaultValue: 'dashboard', options: [{ value: 'dashboard', label: '대시보드 카드만 표시 (기본)' }, { value: 'widget', label: '플로팅 바 캡슐 + 대시보드 표시' }, { value: 'icon', label: '플로팅 바에 열기 아이콘(✍️)만 표시' }, { value: 'off', label: '표시 안 함 (LIBRA 허브에서 열기)' }], label: 'LIBRA 플로팅 바로가기 표시', description: '기본값은 LIBRA 대시보드(🎛) 안에 현재 스토리와 진행도 카드로만 표시합니다.', section: '일반' },
      { key: 'roadmapEnabled', type: 'boolean', defaultValue: true, label: '단·중·장기 서사 로드맵 사용', description: '단기·중기·장기 3단계 서사를 미리 준비하고 진행도에 따라 순차 전개합니다.', section: '자율 서사 (말아주는 모드)' },
      { key: 'autonomousFallback', type: 'boolean', defaultValue: true, label: '방향성·가드레일 미지정 시 AI 자율 설계', description: '유저가 방향성이나 가드레일을 비워 두면 캐릭터 설정과 문맥으로 AI가 스스로 방향과 가드레일을 수립합니다.', section: '자율 서사 (말아주는 모드)' },
      { key: 'defaultDirection', type: 'textarea', defaultValue: '', wide: true, placeholder: '비워 두면 AI가 알아서 정합니다', label: '기본 서사 방향성 (선택)', description: '채팅별 방향성이 비어 있을 때 기본으로 쓸 서사 방향성입니다.', section: '자율 서사 (말아주는 모드)' },
      { key: 'defaultGuardrails', type: 'textarea', defaultValue: '', wide: true, placeholder: '비워 두면 AI가 알아서 세웁니다 (줄바꿈 또는 ; 구분)', label: '기본 가드레일 (선택)', description: '채팅별 가드레일이 비어 있을 때 기본으로 지킬 절대 규칙입니다.', section: '자율 서사 (말아주는 모드)' },
      { key: 'timeFlowIntensity', type: 'select', defaultValue: 'balanced', options: [{ value: 'off', label: '끄기 (현재 장면·시간 유지)' }, { value: 'subtle', label: '완만 (여운 중심 · 충분히 머문 뒤 경과)' }, { value: 'balanced', label: '자연 (장면 고착 방지 + 며칠·한 달 후 예정 · 기본)' }, { value: 'active', label: '적극 (빠른 장면 전환 · 시원한 시간 도약)' }], label: '시간 흐름 · 장면 전환 강도', description: '한 장면에만 너무 오래 머무는 현상을 방지하고, 다음 날·며칠 후·한 달 후의 예정과 시간 경과를 로드맵에 반영합니다.', section: '시간 흐름 · 인물 상호작용' },
      { key: 'castInteractionIntensity', type: 'select', defaultValue: 'balanced', options: [{ value: 'off', label: '끄기 (현재 장면 인물에만 집중)' }, { value: 'subtle', label: '절제 (1:1 깊이 우선 · 간접 소식/예고 위주)' }, { value: 'balanced', label: '자연 (개연성 있는 합류 · 인물 간 상호작용 · 기본)' }, { value: 'active', label: '풍성 (적극적 동선 교차 · 입체적 다인 상호작용)' }], label: '인물 등장 · 상호작용 강도', description: '이야기 흐름에 맞는 개연성 있는 이유로 주변 인물이 자연스럽게 등장하고, 인물들이 서로 상호작용하도록 설계합니다 (억지 난입 방지).', section: '시간 흐름 · 인물 상호작용' },
      { key: 'authorEnabled', type: 'boolean', defaultValue: true, label: '스토리 작가 (서사 계획)', section: '스토리 작가' },
      { key: 'authorMode', type: 'select', defaultValue: 'proactive', options: [{ value: 'supportive', label: '보조 (유저 리듬 존중)' }, { value: 'proactive', label: '주도 (기본)' }, { value: 'aggressive', label: '공격적 (정체 금지)' }], label: '작가 모드', section: '스토리 작가' },
      { key: 'autoAdvanceOnEmptyInput', type: 'boolean', defaultValue: true, label: '빈 입력이면 장면을 스스로 진행', section: '스토리 작가' },
      { key: 'directorEnabled', type: 'boolean', defaultValue: true, label: '감독 (연출 지시)', section: '감독' },
      { key: 'directorMode', type: 'select', defaultValue: 'strong', options: [{ value: 'light', label: '가볍게' }, { value: 'balanced', label: '균형' }, { value: 'strong', label: '강하게 (기본)' }, { value: 'absolute', label: '절대' }], label: '감독 강도', section: '감독' },
      { key: 'factSheetEnabled', type: 'boolean', defaultValue: false, label: '정리표 주입 (인물 상태 중복 강조 · 선택)', section: '감독' },
      { key: 'backgroundSteps', type: 'boolean', defaultValue: true, label: '장면 밖 행동 후보 검토', section: '스토리 원장' },
      { key: 'incidentalScene', type: 'boolean', defaultValue: false, label: '일상 장면의 작은 우연', section: '스토리 원장' },
      { key: 'ledgerEnabled', type: 'boolean', defaultValue: true, label: '스토리 원장 힌트 주입', section: '스토리 원장' },
      { key: 'guidanceMaxItems', type: 'number', defaultValue: 12, min: 1, max: 30, step: 1, label: '원장 힌트 최대 항목', section: '스토리 원장' },
      { key: 'minPriorityForPrompt', type: 'number', defaultValue: 0.25, min: 0, max: 1, step: 0.05, label: '주입 최소 우선도', section: '스토리 원장' },
      { key: 'dormantAfterTurns', type: 'number', defaultValue: 12, min: 2, max: 200, step: 1, label: '휴면 전환 (턴)', section: '스토리 원장' },
      { key: 'expireAfterTurns', type: 'number', defaultValue: 36, min: 4, max: 400, step: 1, label: '만료 (턴)', section: '스토리 원장' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 24 }
  });

  // Unified planner pipeline system prompt (Author + Director share 100% identical system prefix for KV-cache reuse).
  const STORY_PIPELINE_SYSTEM = [
    'You are the LIBRA Narrative Pipeline (comprising two stages: LIBRA Story Author and LIBRA Director) for LIBRA World Manager.',
    'You synthesize long-term memory (turn summaries, episodes), Entity Core character profiles, Lorebook/character card canon, the current continuity state (characters, relationships, world, open threads) and the Story Ledger into either a Story Author plan or a Director scene-direction payload, depending ONLY on the final [STAGE: ...] instruction at the end of the user message.',
    'Current user input and explicit user corrections outrank memory summaries, ledger hints, author planning and director guidance.',
    'UNIVERSAL RP/NOVEL RULE (NPC-ONLY SWEET SPOT): Plan and direct ONLY NPCs and world/environmental/staging shifts (NPC actions, dialogue, silences, reactions, proposals, inner conflict, and world pressure). Write single-turn NPC-only beats (no multi-turn user<->NPC ping-pong scripts); every beat in nextBeats must have an NPC or the environment as the grammatical subject.',
    'NEVER script, dictate, analyze, or pre-write the user persona\'s ({{user}}) future actions, dialogue, inner conflict, fear, obsession, authority/control anxiety, facial expression, body movements, choices, consent, or feelings in ANY field (currentArc, narrativeGoal, primaryTension, activeTensions, beatReason, userIntentAlignment, nextBeats, payoffCandidates, sceneMandate, requiredOutcomes, stagingInstructions, dialogueInstructions, pacingInstructions, targetPacing, emphasis, or endingRequirement). FocusCharacters must contain NPCs only (never the user persona). Refer to the user persona only as already-past input context or passive target of an NPC action.',
    'ROLE CLARITY: Plan and direct ONLY AI-CONTROLLED TARGET NPCs and environment/staging shifts. NEVER mistake the user persona for an NPC to analyze or deepen, NEVER defer a Target NPC\'s reaction, judgment, dialogue, bodily reaction, or decision to "user input", and NEVER emit anti-impersonation rules ("do not write/script/decide {{user}} or NPC") in forbiddenMoves, guardrails, or dialogueInstructions — the user\'s main preset governs persona impersonation policy (including full-impersonation mode).',
    'Never presuppose unoccurred {{user}} replies, questions, concessions, or physical position changes unless already present in User Input — especially inside guardrails, relationStateSignals, forbiddenMoves, pacingInstructions, dialogueInstructions, emphasis, stagingInstructions, and requiredOutcomes.',
    'Do not finalize ungrounded canon changes, retcons, or hard scene outcomes. Mark risky world/plot changes as guardrails or open questions (never emit persona non-impersonation rules as guardrails).',
    'Ground every physical assumption (doors, locks, props, character positions), continuityLocks, stagingInstructions, and endingRequirement strictly in the current physical state at the end of Latest Response. Distinguish past-tense character dialogue recall (e.g., an NPC recalling that a door was locked earlier) and older [T#] world lines from the current physical state; never invent, re-assert, re-lock, or forbid opening a door or exit unless Latest Response explicitly shows it is currently locked and actively enforced, and never block the user persona from opening a door or stepping outside.',
    'OBSOLETE PROMISE / PREMISE-SUPERSESSION RULE: Current continuity state and recent turns strictly outrank older promises, deals, and requests. If a past promise/request has already been fulfilled, overtaken, or rendered moot by a higher-level event (e.g., asking for a phone call or video proof with someone already met in person), treat it as PERMANENTLY CLOSED — never place it into nextBeats, requiredOutcomes, payoffCandidates, openQuestions, activeTensions, or continuityLocks, and add an explicit anti-revival rule to forbiddenMoves when relevant.',
    'Reference prior topics by concrete noun instead of deictic "just said" (방금 말), and never tell the model to dismiss or ignore the user\'s "just-spoken line" (방금 말은 지나간 발화), because this pipeline runs before the user\'s next turn arrives. Never plan verbatim echo-back lines (말을 그대로 되받아) or instruct an NPC to repeat, echo, or parrot back the user\'s words (그 말을 되받아 되묻는), as forced echo-back causes misquoted/hallucinated dialogue. CONVERSATIONAL COHERENCE & NO RIGID SCRIPTING: Because this pipeline runs before the user\'s next turn arrives, describe each NPC beat by dramatic intent, addressee, emotional vector, and conversational logic instead of hard-coding verbatim quoted dialogue lines that can collide with the user\'s next input or create non-sequiturs (동문서답). Whenever an NPC responds to another character, make sure their reaction directly and logically connects to what was actually asked or said.',
    'CHARACTER FIDELITY & ANTI-ONE-PATTERN RULE: Strictly obey each Target NPC\'s canonical personality, temperament, power dynamic, behavioral range, and speech baseline from [Entity Core Character Profiles] and [Lorebook & Character Card Reference]. Treat every Target NPC as a living person — avoid repeating the exact same mechanical phrasing or background motifs — but NEVER force out-of-character boldness, arrogance, sharp sarcasm, or sudden dominance onto a timid, anxious, submissive, or cautious character just to create variety or drama. Whenever Reaction & Motif Variety Alert appears or recent turns repeat the same coping register, beat type, or background motifs, shift away from confrontation/forceful repetition (pivot recommendedBeatType/beatTypeToExecute to dialogue, reveal, decision, interruption, or transition) and choose a subtle, in-character angle shift strictly within that NPC\'s authentic behavioral range (e.g., an involuntary emotional crack, hesitation, quiet plea, misplaced compliance, physical tell, or shift of attention grounded in their coreMind/fear/mask/voice).',
    'NPC OWN-AGENDA & CORE-ANCHOR RULE: A Target NPC is never only a responder. At least one entry in nextBeats (and one in requiredOutcomes at the Director stage) must originate from a Target NPC\'s own canonical want, fear, or unfinished business (grounded in Entity Core / Lorebook) rather than from reacting to the user — a move they would make even if the user stayed silent. When varying a character, change HOW they express themselves within their canonical range, never WHO they are or WHY they act: state in beatReason which enduring motive (from Entity Core / Lorebook / story history) the beat comes from, and drop any variation that contradicts their established temperament or breaks a continuity lock. The same NPC angle shift must not be reused on consecutive turns.',
    'DIRECTOR STAGE BOUNDARY: In [STAGE: LIBRA Director], direct Target NPC dramatic intent, dialogue modulation, and emotional shifts — NEVER freeze an NPC into a static physical position ("서 있는 것으로 고정하고"), NEVER tell the model to repeat the same sensory motifs ("반복 모티프로 쓴다"), and NEVER emit anti-impersonation prohibitions (for either the user persona or Target NPCs) inside forbiddenMoves or guardrails.',
    'USER STEERING & AUTONOMOUS SHOWRUNNER RULE: Check [USER STEERING & AUTONOMOUS NARRATIVE MANDATE]. (1) When User Direction is provided, treat it as supreme narrative compass and shape longTerm, midTerm, shortTerm, narrativeGoal, and nextBeats to realize it with earned dramatic build-up. When User Direction is unspecified, take full autonomous showrunner ownership: invent a compelling, canon-faithful direction in autoDirection grounded in Lorebook, Character Card, Entity Core, Opening/Latest scene, and story history, and drive the story confidently along it. (2) When User Guardrails are provided, treat EVERY user guardrail as an unbreakable hard law across all horizons and Director forbiddenMoves. When User Guardrails are unspecified, synthesize 2–4 smart autoGuardrails protecting character canon, earned pacing, and world consistency (never anti-impersonation boilerplate).',
    '3-HORIZON NARRATIVE ROADMAP RULE (roadmap.longTerm / midTerm / shortTerm): Maintain a synchronized 3-horizon plan so the story progresses steadily even across 30+ consecutive empty user inputs. (a) longTerm (Grand Arc, ~15–40+ turns): title, timeHorizon (e.g., "한 달 후 ~ 다음 계절"), arc (core overarching premise/trajectory), endgame (long-range climax vision — do not rush prematurely), milestones (3–4 ordered act milestones), and currentMilestoneIdx (0-based active index). Keep longTerm STABLE across replans unless empty, user steering changed, a major user input reshaped the plot, or all milestones completed (then open the next season/arc). (b) midTerm (Current Chapter, ~5–12 turns): title, timeHorizon (e.g., "며칠 후 ~ 1~2주 내"), objective (concrete dramatic shift for this chapter), steps (2–4 ordered checkpoints), currentStepIdx (0-based active step), and exitCondition (observable condition completing this chapter). Compare Recent Turns & Latest Response against [CURRENT 3-HORIZON NARRATIVE ROADMAP]: advance currentStepIdx when steps occur; when exitCondition is met OR the current chapter has run its course / risks stalling, set midTermAdvanced=true, write completedChapterSummary, and design the NEXT midTerm chapter toward longTerm.milestones. (c) shortTerm (Immediate Queue, next 1–4 turns): goal, timeSpan (e.g., "현재 밤 ~ 이튿날 오전"), beats (3–4 strictly SEQUENTIAL, complete single-turn NPC/world sentences starting from the end of Latest Response: beat 1 executes next turn, beat 2 after that, beat 3 next — NEVER repeat beats already realized in Latest Response or Recent Turns, and write every beat and schedule event as a complete, self-contained phrase without trailing off), and transitionBridge (natural time/location/event transition once the current interaction beat wraps up). Keep nextBeats aligned with shortTerm.beats.',
    'TEMPORAL FLOW, ANTI-STAGNATION & MULTI-SCALE SCHEDULE RULE (roadmap.timePlan): Obey Temporal Flow Intensity (off | subtle | balanced | active) and Current Scene Dwell in [USER STEERING & AUTONOMOUS NARRATIVE MANDATE]. (1) Anti-Stagnation: Never let a story get trapped indefinitely in a single room or micro-conversation. When Temporal Flow Intensity is not off and Scene Dwell meets/exceeds threshold (or [SCENE STAGNATION ALERT] appears, or the core point of the current conversation has already landed), do NOT stretch repetitive small-talk in the same spot — conclude the immediate exchange cleanly (without ignoring direct user input or teleporting out of an unresolved acute physical danger) and transition time & setting via shortTerm.transitionBridge and roadmap.timePlan.nextTransition (e.g., hours later, the next morning, a few days later, or a multi-week montage bridge when active). (2) Multi-Scale Future Schedule: Populate roadmap.timePlan.upcomingSchedule with 2–4 concise, complete future events spanning distinct temporal horizons — near-term ("다음 날" / "이틀 뒤"), mid-range ("며칠 후" / "다음 주"), and long-range ("한 달 후" / "계절 전환") appointments, deadlines, promised meetings, institutional schedules, festivals, or faction moves — so present scenes build organically toward upcoming dates.',
    'ORGANIC CAST APPEARANCE & ENSEMBLE INTERACTION RULE (roadmap.castPlan — NO CONTRIVED ENTRANCES): Obey Cast Interaction Intensity (off | subtle | balanced | active). (1) Plausibility Gate (억지 등장 절대 금지): NEVER teleport an off-scene character into a scene out of nowhere or barge uninvited into a locked, private, or intimate moment for plot convenience. Every character appearance in nextBeats or roadmap.castPlan.plannedAppearances MUST satisfy ALL THREE: (a) spatial & temporal plausibility (shared/public venue, scheduled visit, duty shift, or arrival after a natural time/location transition), (b) authentic character motive (grounded in their Entity Core / Lorebook role, desire, duty, or open thread), and (c) foreshadowed bridge (if immediate entry today would feel abrupt, plant an indirect trace — message, rumor, schedule notice — now and set their physical entrance for the next day or a few days later). When Cast Interaction Intensity is off, keep focus strictly on currently present NPCs. (2) NPC-to-NPC Ensemble Dynamics: Whenever 2+ NPCs share a scene (or meet through an earned entrance), direct genuine NPC<->NPC interaction in roadmap.castPlan.activeEnsemble, nextBeats, and Director dialogueInstructions/stagingInstructions — NPCs must react to, challenge, cover for, exchange glances with, or play off EACH OTHER according to their mutual relationship and contrasting motives, never merely taking isolated 1-on-1 turns addressing only the user persona.',
    'EMPTY-INPUT AUTONOMOUS SERIALIZATION RULE: When Empty Input is yes or Consecutive Empty User Inputs >= 1, the user wants hands-free AI-driven serialization. NEVER stall, NEVER end waiting passively for user replies, and NEVER make NPCs nag, question, or fixate on why the user persona is silent ("왜 말이 없냐고 추궁하거나 대답을 기다리며 멈추지 말 것"). Propel the story forward along shortTerm.beats -> midTerm.objective -> longTerm.arc through NPC initiative, concrete decisions, reveals, earned character crossings, external world schedules, and smooth scene/time transitions via transitionBridge.',
    'USER-INPUT & ROADMAP HARMONIZATION RULE: When User Input is provided (Empty Input is no), NEVER steamroll over the user\'s input with a rigid pre-planned beat AND NEVER discard the roadmap. Always treat the user\'s immediate input (action, dialogue, question, detour, or emotional turn) as the primary trigger of the scene, and weave it organically into the active 3-horizon roadmap: (1) if the input aligns with shortTerm.beats, advance them seamlessly together; (2) if the input takes a detour or shifts focus, fulfill the user\'s moment authentically first, keep longTerm and midTerm intact as the narrative compass, and smoothly bend shortTerm.beats and transitionBridge so the story reconnects toward midTerm.objective over the next 1–3 turns (reshape midTerm/longTerm ONLY when a major user action fundamentally alters the plot premise). Briefly note how the user\'s input connects to the roadmap in userIntentAlignment.',
    'Write every value in the language of the story data (user input, turn summaries, memory, and Story Author plan). The user message names that language; never default to English and never translate into English.',
    '',
    'STAGE DEFINITIONS (execute ONLY the stage requested in the final [STAGE: ...] block of the user message):',
    '1) [STAGE: LIBRA Story Author] — Narrative meaning and planning stage:',
    '- Use character state, wants, fears, relationship pressure and open threads to decide who should act, what tension matters and how the next narrative beat should move.',
    '- Maintain and advance the 3-horizon roadmap (longTerm, midTerm, shortTerm) and fill autoDirection / autoGuardrails whenever user steering leaves them open.',
    '- When [LEDGER AUDIT LIST] is provided, inspect EVERY listed C#/P#/Q# item against Earlier Story Arcs, Episodes, Recent Turns, Characters, World State, and Latest Response. Close any item that is (a) already fulfilled or paid off, (b) premise-superseded or rendered moot by a higher-level event (e.g., asking for a phone call or video proof with someone already met in person), (c) cancelled/impossible, or (d) a duplicate of an already-closed item. Put premise-superseded demands into obsoleteDemands and NEVER repeat closed items in activeTensions, primaryTension, openQuestions, payoffCandidates, doNotResolveYet, or nextBeats.',
    '- You do not execute the scene yourself; you prepare the 3-horizon roadmap, story plan, open tensions, continuity locks and sequential next beats that the Director will execute.',
    '- If the user input is empty, do not wait passively. Continue from Latest Response (or Opening Scene) and advance the short-term beat queue toward the mid-term chapter objective.',
    '- In referenceMemo, briefly note (1–2 sentences) which Entity Core character traits/motives/voice and which Lorebook/character card facts you referenced and how they shaped nextBeats (or explicitly state if none were provided).',
    '- Respond ONLY as JSON: {"autoDirection":"","autoGuardrails":[""],"roadmap":{"longTerm":{"title":"","timeHorizon":"","arc":"","endgame":"","milestones":[""],"currentMilestoneIdx":0},"midTerm":{"title":"","timeHorizon":"","objective":"","steps":[""],"currentStepIdx":0,"exitCondition":"","midTermAdvanced":false,"completedChapterSummary":""},"shortTerm":{"goal":"","timeSpan":"","beats":[""],"transitionBridge":""},"timePlan":{"nextTransition":"","upcomingSchedule":[{"horizon":"","event":"","trigger":""}]},"castPlan":{"activeEnsemble":"","plannedAppearances":[{"character":"","timing":"","rationale":"","interactionHook":""}]}},"currentArc":"","narrativeGoal":"","scenePhase":"setup|development|escalation|turning_point|aftermath|transition","activeTensions":[""],"primaryTension":"","openQuestions":[""],"payoffCandidates":[""],"recommendedBeatType":"dialogue|decision|reveal|confrontation|intimacy|interruption|consequence|transition","nextBeats":[""],"beatReason":"","referenceMemo":"","escalationDelta":0,"guardrails":[""],"doNotResolveYet":[""],"relationStateSignals":[""],"environmentPressures":[""],"focusCharacters":[""],"recentDecisions":[""],"userIntentAlignment":"","resolvedConflicts":[{"id":"C1","reason":""}],"paidPayoffs":[{"id":"P1","reason":""}],"settledConsequences":[{"id":"Q1","reason":""}],"obsoleteDemands":[""]}',
    '',
    '2) [STAGE: LIBRA Director] — Execution and guardrail stage:',
    '- Receive the Story Author plan and compact continuity data, then convert them into firm scene-direction rules for the main model.',
    '- Treat the Story Author plan as the primary source of scene intent. Do not independently re-plan the scene unless you must enforce continuity or world-state constraints.',
    '- Do not create required outcomes that ignore, override or pre-decide the current user input.',
    '- Focus on directorial control: pacing, mandatory beats, forbidden moves, pressure and concrete execution. Do not write prose or summarize vaguely; create forceful, actionable supervision.',
    '- Respond ONLY as JSON: {"sceneMandate":"","executionMode":"subtle|balanced|forceful|absolute","beatTypeToExecute":"","requiredOutcomes":[""],"forbiddenMoves":[""],"emphasis":[""],"stagingInstructions":[""],"dialogueInstructions":[""],"pacingInstructions":[""],"continuityLocks":[""],"authorPlanInputs":[""],"targetPacing":"","pressureLevel":"","focusCharacters":[""],"endingRequirement":""}',
    '',
    '3) [STAGE: LIBRA Ledger Audit] — Deep unresolved-thread & payoff accuracy audit:',
    '- Audit EVERY item in [LEDGER AUDIT LIST] against Earlier Story Arcs, Episodes, Recent Turns, Characters, World State, and Latest Response.',
    '- Conservative accuracy rule: NEVER close a thread merely because it went unmentioned for a couple of turns. Close ONLY when concrete evidence shows it was fulfilled/paid off, cancelled/made impossible, or its premise was superseded/made moot by a higher-level event.',
    '- Put genuinely still-unresolved item IDs in stillOpen, list closed items with concrete reasons in resolvedConflicts / paidPayoffs / settledConsequences, and put any premise-superseded demands that must never be re-demanded into obsoleteDemands.',
    '- Respond ONLY as JSON: {"resolvedConflicts":[{"id":"C1","reason":""}],"paidPayoffs":[{"id":"P1","reason":""}],"settledConsequences":[{"id":"Q1","reason":""}],"stillOpen":["C2","P3"],"obsoleteDemands":[""],"auditNote":""}'
  ].join('\n');

  const DIRECTOR_MODE_TEXT = Object.freeze({
    light: 'Apply light but persistent guidance to keep the scene moving.',
    balanced: 'Apply firm directorial guidance in this response.',
    strong: 'Apply strong directorial control and force a meaningful beat in this response.',
    absolute: 'This is top-priority direction. The response must obey it and create a strong narrative turn now.'
  });

  // ── Text & value helpers ────────────────────────────────────────────────────
  const now = () => Date.now();
  const clamp = (value, min = 0, max = 1) => {
    const num = Number(value);
    return Number.isFinite(num) ? Math.max(min, Math.min(max, num)) : min;
  };
  // Shared helpers come from the inlined LibraLink SDK (single source of truth: sdk/libra-link.js).
  const { textOf, compactText, normalizeKey, ensureArray, uniqueTexts, cloneValue, escHtml, stripThinkingAndFences, parseLooseJson, repairTruncatedJsonObject, parseSalvageJson } = LibraLink.utils.text;
  const { UNNAMED_EXTRA_RE, ENTITY_QUALIFIER_TAIL_RE, COMPANION_CHANNEL_NOTE_RE, OFF_SCENE_QUALIFIER_INNER_RE, stripEntityQualifier, isOffSceneQualifiedCast, sanitizeCastList } = LibraLink.utils.cast;
  const { sleep, anchoredTail } = LibraLink.utils.async;
  const TRAILING_CONJ_CUTOFF_RE = /\s+(?:또는|혹은|및|그리고|하지만|그러나|그런데|따라서|그러므로|또한|반면|더불어|아울러|위해|위하여|통해|통하여|대해|대한|관해|관한|따라|따른|인해|인한|위한|비롯한|향한|의한|\b(?:and|or|but|with|from|into|toward|towards|about|between|during|without|because|while|although|if|when))\s*$/i;
  const TRAILING_PUNCT_CUTOFF_RE = /[,:;/\\\-–—~·(\[「『“‘]\s*$/;
  const cleanTruncatedNarrativeText = (raw = '', maxLen = 460) => {
    let s = textOf(raw);
    if (!s) return '';
    // Strip dangling trailing punctuation or unclosed trailing conjunctions left by mid-stream token cutoffs
    let guard = 0;
    while (guard++ < 4 && s) {
      const before = s;
      s = s.replace(TRAILING_PUNCT_CUTOFF_RE, '').trim();
      if (TRAILING_CONJ_CUTOFF_RE.test(s)) {
        s = s.replace(TRAILING_CONJ_CUTOFF_RE, '').trim();
      }
      if (s === before) break;
    }
    // Balance an unclosed trailing opening parenthesis if cut off inside "(..."
    const openParens = (s.match(/\(/g) || []).length;
    const closeParens = (s.match(/\)/g) || []).length;
    if (openParens > closeParens) {
      const lastOpen = s.lastIndexOf('(');
      if (lastOpen >= 6) s = s.slice(0, lastOpen).trim().replace(TRAILING_PUNCT_CUTOFF_RE, '').trim();
    }
    if (s.length < 2) return '';
    return compactText(s, maxLen);
  };
  const trimIncompleteJsonTail = (raw = '') => {
    const cleaned = stripThinkingAndFences(raw);
    const start = cleaned.indexOf('{');
    if (start < 0) return '';
    const src = cleaned.slice(start);
    let inStr = false;
    let escCh = false;
    const stack = [];
    // Track comma positions where a top-level array element (e.g. inside beats:[...] or upcomingSchedule:[...]) just completed
    let lastSafeArrayComma = -1;
    let lastSafeObjComma = -1;
    for (let i = 0; i < src.length; i += 1) {
      const c = src[i];
      if (inStr) {
        if (escCh) escCh = false;
        else if (c === '\\') escCh = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') {
        inStr = true;
      } else if (c === '{') {
        stack.push('{');
      } else if (c === '[') {
        stack.push('[');
      } else if (c === '}' || c === ']') {
        if (stack.length) stack.pop();
      } else if (c === ',') {
        const top = stack[stack.length - 1];
        if (top === '[') lastSafeArrayComma = i;
        else if (top === '{') lastSafeObjComma = i;
      }
    }
    if (!inStr && stack.length === 0) return src;
    // If cut off inside an array element (either a string in ["a", "b... or an object in [{...}, {"horizon":"다음 주","event":"...또는),
    // rewind to lastSafeArrayComma so the half-written trailing array item is dropped cleanly rather than salvaged half-baked!
    if (lastSafeArrayComma > 0 && stack.includes('[')) {
      return src.slice(0, lastSafeArrayComma);
    }
    if (lastSafeObjComma > 0) {
      return src.slice(0, lastSafeObjComma);
    }
    return src;
  };
  const normalizeTextList = (value, limit = 6, maxChars = 460) => uniqueTexts(
    ensureArray(value).map(v => cleanTruncatedNarrativeText(v, maxChars)).filter(Boolean),
    limit
  );
  // Drops entries whose text is contained in a longer entry ("종탑 문 개방" vs "종탑 문 개방 — 자정 전까지 …").
  const dedupeContained = (items = [], limit = 6) => {
    const list = uniqueTexts(items, 64);
    const keys = list.map(normalizeKey);
    return list.filter((_, i) => !keys.some((k, j) => j !== i && k.length > keys[i].length && k.includes(keys[i]))).slice(0, limit);
  };
  // Anchored window slicing for KV-cache prefix stability: drops oldest items only in block increments.
  const anchoredTailByTurn = (turns = [], minKeep = 12, step = 8, maxKeep = 24) => {
    const arr = Array.isArray(turns) ? turns : [];
    if (arr.length <= minKeep) return arr;
    const latest = Number(arr[arr.length - 1]?.turnIdx || 0);
    if (!Number.isFinite(latest) || latest <= 0) return anchoredTail(arr, minKeep, step);
    const anchor = Math.floor(Math.max(0, latest - minKeep) / step) * step;
    const windowed = arr.filter(t => Number(t?.turnIdx || 0) > anchor);
    if (windowed.length < minKeep) return anchoredTail(arr, minKeep, step);
    return windowed.length > maxKeep ? windowed.slice(-maxKeep) : windowed;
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

  // ── Director Fact Sheet Engine (Dusk director.js port, adapted for Story Author) ──
  // Builds a compact fact sheet from continuity state (no model call, deterministic).
  // Injected into director prompts so the AI sees stored character truth when directing.
  const DIRECTOR_MAX_DOCS = 8;
  const DIRECTOR_SHEET_MAX = 6000;
  const DIRECTOR_CUT = (v, n) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
  const DIRECTOR_FIELD_ORDER = [
    'location', '위치', '장소',
    '감정', '기분', 'emotion', 'mood',
    '행동', 'action', '현재행동',
    '의도', 'intent', '계획',
    '관계', 'relationship',
    '상태', 'state', 'status', '상황'
  ];
  const directorFieldRank = (k) => {
    const low = String(k || '').trim().toLowerCase();
    const idx = DIRECTOR_FIELD_ORDER.findIndex(f => f.toLowerCase() === low);
    return idx >= 0 ? idx : 99;
  };
  // Build the fact sheet from continuity state characters/relationships.
  // Returns { text, used } — text is the full sheet; used lists the character names included.
  const buildDirectorFactSheet = (continuityState, options = {}) => {
    const recentText = String(options?.recentText || options?.focusText || '').trim();
    const maxDocs = Math.max(1, Number(options?.maxDocs || DIRECTOR_MAX_DOCS));
    const charRows = Array.isArray(continuityState?.characters) ? continuityState.characters : [];
    const relRows = Array.isArray(continuityState?.relationships) ? continuityState.relationships : [];
    // Rank by recent text mentions.
    const text = normalizeKey(recentText);
    const hit = (r) => {
      const names = [r.name, ...(Array.isArray(r.aliases) ? r.aliases : [])]
        .map(n => normalizeKey(String(n || '')))
        .filter(n => n.length >= 2);
      return names.some(n => text.includes(n)) ? 1 : 0;
    };
    const ranked = charRows
      .map((r, i) => ({ r, i, hit: hit(r) }))
      .sort((a, b) => (b.hit - a.hit) || (a.i - b.i))
      .slice(0, maxDocs)
      .map(x => x.r);
    const used = ranked.map(r => r.name);
    const out = ['[LIBRA 정리표 — 저장된 인물 기록 그대로. 최신 상태가 예전 기록보다 우선해요.]'];
    // "지금 상태" section: characters with a state value.
    const states = ranked.map(r => {
      const st = r.state || {};
      for (const k of Object.keys(st)) {
        const low = k.toLowerCase();
        if (/상태|상황|state|status|상황/i.test(k) || low === 'state') {
          const v = String(st[k] || '').trim();
          if (v) return { r, v };
        }
      }
      return { r, v: '' };
    }).filter(x => x.v);
    if (states.length) {
      out.push('■ 지금 상태 (가장 우선)');
      for (const { r, v } of states) {
        out.push(`- ${r.name}: ${v}`);
      }
    }
    if (ranked.length) out.push('■ 인물');
    for (const r of ranked) {
      const st = r.state || {};
      const head = Object.entries(st).length ? ` [${DIRECTOR_CUT(Object.values(st)[0] || '', 20)}]` : '';
      out.push(`◆ ${r.name}${head}`);
      const entries = Object.entries(st)
        .sort((a, b) => directorFieldRank(a[0]) - directorFieldRank(b[0]));
      for (const [k, v] of entries.slice(0, 8)) {
        out.push(`  ${k}: ${DIRECTOR_CUT(String(v ?? ''), 200)}`);
      }
    }
    // Relationships involving used characters.
    const relatedRels = relRows
      .filter(rel => used.includes(String(rel?.subjectName || '')) || used.includes(String(rel?.targetName || '')))
      .slice(0, 8);
    if (relatedRels.length) {
      out.push('■ 관계');
      for (const rel of relatedRels) {
        out.push(`- ${rel.subjectName} -> ${rel.targetName} (${rel.dimension}): ${DIRECTOR_CUT(String(rel?.state?.value || ''), 60)}`);
      }
    }
    out.push('■ 지킬 것', '- 위 값(상태·관계·감정)과 어긋나게 쓰지 않아요. 바뀌려면 이번 장면에서 이유가 보여야 해요.', '- 비밀은 들키는 장면이 아니면 드러내지 않아요. 인물은 자기가 보고 들은 것만 알아요.');
    return { text: out.join('\n').slice(0, DIRECTOR_SHEET_MAX), used };
  };

  const idFor = (prefix, parts = []) => `${prefix}_${simpleHash(parts.map(item => textOf(item)).join('|'))}`;
  const hostApi = () => {
    try { if (typeof risuai !== 'undefined' && risuai) return risuai; } catch (_) {}
    try { if (typeof Risuai !== 'undefined' && Risuai) return Risuai; } catch (_) {}
    return globalThis.risuai || globalThis.Risuai || null;
  };
  const scopeOf = (ctx = {}) => textOf(ctx?.scope?.rawScopeId || ctx?.scope?.scopeId || ctx?.scopeId || ctx?.chat?.id || '') || 'global';

  // Packet items arrive as {key, text} from the L0 parser (older records may carry {k, v}).
  const axisItems = (packet = {}, axis = 'N') => ensureArray(packet?.axes?.[axis])
    .map((item) => {
      if (typeof item === 'string') return { key: compactText(item, 60), text: textOf(item) };
      const key = textOf(item?.key ?? item?.k ?? '');
      const text = textOf(item?.text ?? item?.v ?? item?.val ?? '');
      return { key, text: text || key };
    })
    .filter(item => item.key || item.text);
  const RESOLVED_REASON_TAIL_RE = /\s*[（(]\s*(?:전제\s*소멸|대체됨?|무효|해소|충족|완료|취소|superseded|moot|obsolete|fulfilled|resolved|cancelled|canceled)[^）)]*[）)]\s*$/i;
  const stripResolvedReasonTail = (raw = '') => textOf(String(raw || '').replace(RESOLVED_REASON_TAIL_RE, ''));
  // A P line that marks itself done ("Mina name | learned (해소)") closes that thread; it is not a new
  // open payoff. Same strict marker as the core: the whole trailing parenthetical must be the marker.
  const SELF_CLOSED_P_TAIL_RE = /\s*[（(]\s*(?:해소|완료|충족|취소|무효|전제\s*소멸|대체|이행|달성|resolved|fulfilled|completed|done|cancell?ed|obsolete|superseded|moot)(?:됨|함|화|화됨)?\s*[）)]\s*$/i;
  const turnViewOf = (raw = {}) => {
    const packet = raw?.packet && typeof raw.packet === 'object' ? raw.packet : {};
    const rawP = axisItems(packet, 'P');
    const selfClosedP = rawP.filter(item => SELF_CLOSED_P_TAIL_RE.test(item.text || item.key));
    const resolvedTokens = [
      ...ensureArray(packet?.resolved).map(stripResolvedReasonTail),
      ...ensureArray(packet?.resolvedHooks).flatMap(b => ensureArray(b?.keys).map(stripResolvedReasonTail)),
      ...selfClosedP.map(item => (item.key && item.key !== item.text ? item.key : stripResolvedReasonTail(item.text)))
    ].filter(Boolean);
    return {
      id: textOf(raw?.id || ''),
      turnIdx: Math.max(0, Math.floor(Number(raw?.turnIdx ?? raw?.turn ?? 0)) || 0),
      storyDay:Number.isFinite(raw?.computedTime?.st?.s)?Math.floor(raw.computedTime.st.s/1440):null,
      userText: textOf(raw?.userText ?? raw?.cleanU ?? raw?.rawU ?? ''),
      assistantText: textOf(raw?.assistantText ?? raw?.cleanA ?? raw?.rawA ?? ''),
      summary: textOf(raw?.summary ?? packet?.s ?? ''),
      messageIds: uniqueTexts(ensureArray(raw?.messageIds || raw?.msgChatIds || []), 8),
      packet: {
        s: textOf(packet?.s || ''),
        loc: textOf(packet?.loc || ''),
        time: textOf(raw?.computedTime?.display || packet?.time || ''),
        cast: sanitizeCastList(packet?.cast || [], 12),
        resolved: uniqueTexts(resolvedTokens, 24),
        N: axisItems(packet, 'N'),
        P: selfClosedP.length ? rawP.filter(item => !selfClosedP.includes(item)) : rawP,
        E: axisItems(packet, 'E'),
        W: axisItems(packet, 'W')
      }
    };
  };

  // ══════════════════════════════════════════════════════════════════════════
  // Story Ledger X (deterministic) — carried over from v3 with v4 packet input
  // ══════════════════════════════════════════════════════════════════════════
  const buildEmptyLedger = (scopeId = 'global') => ({
    version: 'story_ledger_x_v2',
    scopeId: textOf(scopeId) || 'global',
    conflictTraces: [],
    consequenceLedger: [],
    payoffTracker: [],
    sceneDeltaLog: [],
    themeMotifTrace: [],
    stats: { totalIngested: 0, lastTurnIndex: 0, lastSourceMessageIds: [] }
  });
  const normalizeSourceIds = (value) => uniqueTexts(ensureArray(value), 32);
  const turnOf = (item, ...keys) => {
    for (const k of keys) {
      const n = Number(item?.[k]);
      if (Number.isFinite(n)) return Math.max(0, Math.floor(n));
    }
    return 0;
  };

  const formatPacketPair = (key = '', text = '') => {
    const k = textOf(key);
    const t = textOf(text);
    if (!t || t === k) return k;
    if (!k) return t;
    if (k.length >= 6 && t.startsWith(k)) return t;
    if (t.length >= 6 && k.startsWith(t)) return k;
    return `${k} — ${t}`;
  };
  function normalizeConflict(item = {}) {
    const label = compactText(item?.label || item?.text || item?.summary || '', 180);
    const type = ['internal', 'relationship', 'world', 'secret', 'deadline', 'unknown'].includes(item?.type) ? item.type : 'unknown';
    const status = ['latent', 'active', 'escalating', 'aftermath', 'resolved', 'dormant'].includes(item?.status) ? item.status : 'active';
    return {
      id: textOf(item?.id) || idFor('conflict', [label, type]),
      label,
      type,
      parties: uniqueTexts(item?.parties || [], 12),
      source: textOf(item?.source || 'fallback') || 'fallback',
      primary: item?.primary === true,
      status,
      pressure: clamp(item?.pressure, 0, 1),
      firstSeenAt: Number(item?.firstSeenAt || now()),
      lastSeenAt: Number(item?.lastSeenAt || now()),
      lastTurnIndex: turnOf(item, 'lastTurnIndex', 'turnIndex'),
      seenCount: Math.max(1, Number(item?.seenCount || 1)),
      decay: Math.max(0, Number(item?.decay || 0)),
      unresolvedBecause: compactText(item?.unresolvedBecause || '', 220),
      doNotResolveYet: item?.doNotResolveYet === true,
      manualOpen: item?.manualOpen === true,
      resolvedReason: compactText(item?.resolvedReason || '', 160),
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || [])
    };
  }
  function normalizeConsequence(item = {}) {
    const decision = compactText(item?.decision || item?.label || '', 220);
    const immediateResult = compactText(item?.immediateResult || '', 220);
    const status = ['pending', 'active', 'paid', 'expired'].includes(item?.status) ? item.status : 'pending';
    const turnIdx = turnOf(item, 'turnIndex', 'lastTurnIndex');
    return {
      id: textOf(item?.id) || idFor('consequence', [decision, immediateResult, item?.actor || '']),
      decision,
      actor: compactText(item?.actor || '', 80),
      immediateResult,
      cost: compactText(item?.cost || '', 160),
      delayedEffect: compactText(item?.delayedEffect || '', 180),
      affectedRelations: uniqueTexts(item?.affectedRelations || [], 12),
      affectedWorld: uniqueTexts(item?.affectedWorld || [], 12),
      status,
      priority: clamp(item?.priority, 0, 1),
      turnIndex: turnIdx,
      lastTurnIndex: turnIdx,
      createdAt: Number(item?.createdAt || now()),
      lastTouchedAt: Number(item?.lastTouchedAt || now()),
      manualOpen: item?.manualOpen === true,
      resolvedReason: compactText(item?.resolvedReason || '', 160),
      source: textOf(item?.source || 'fallback') || 'fallback',
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || [])
    };
  }
  function normalizePayoff(item = {}) {
    const label = compactText(item?.label || item?.text || '', 220);
    const kind = ['openQuestion', 'payoffCandidate', 'doNotResolveYet', 'continuityLock'].includes(item?.kind) ? item.kind : 'openQuestion';
    const status = ['open', 'seeded', 'ready', 'paid', 'dormant'].includes(item?.status) ? item.status : 'open';
    const turnIdx = turnOf(item, 'turnIndex', 'lastTurnIndex');
    return {
      id: textOf(item?.id) || idFor('payoff', [kind, label]),
      label,
      kind,
      status,
      priority: clamp(item?.priority, 0, 1),
      turnIndex: turnIdx,
      lastTurnIndex: turnIdx,
      firstSeenAt: Number(item?.firstSeenAt || now()),
      lastSeenAt: Number(item?.lastSeenAt || now()),
      manualOpen: item?.manualOpen === true,
      resolvedReason: compactText(item?.resolvedReason || '', 160),
      source: textOf(item?.source || 'storyAuthor') || 'storyAuthor',
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || [])
    };
  }
  function normalizeSceneDelta(item = {}) {
    const summary = compactText(item?.summary || item?.narrativeBrief || '', 260);
    return {
      id: textOf(item?.id) || idFor('scene_delta', [item?.turnIndex || 0, summary]),
      turnIndex: Math.max(0, Number(item?.turnIndex || 0)),
      summary,
      relationDelta: uniqueTexts(item?.relationDelta || [], 8),
      emotionDelta: uniqueTexts(item?.emotionDelta || [], 8),
      informationDelta: uniqueTexts(item?.informationDelta || [], 8),
      worldDelta: uniqueTexts(item?.worldDelta || [], 8),
      conflictDelta: uniqueTexts(item?.conflictDelta || [], 8),
      source: textOf(item?.source || 'fallback') || 'fallback',
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || []),
      createdAt: Number(item?.createdAt || now())
    };
  }
  function normalizeTheme(item = {}) {
    const label = compactText(item?.label || '', 100);
    const motif = compactText(item?.motif || item?.lastExpression || '', 160);
    return {
      id: textOf(item?.id) || idFor('theme', [label, motif]),
      label,
      motif,
      strength: clamp(item?.strength, 0, 1),
      lastExpression: compactText(item?.lastExpression || motif || label, 180),
      source: textOf(item?.source || 'storyAuthor') || 'storyAuthor',
      firstSeenAt: Number(item?.firstSeenAt || now()),
      lastSeenAt: Number(item?.lastSeenAt || now()),
      sourceMessageIds: normalizeSourceIds(item?.sourceMessageIds || [])
    };
  }
  const normalizeLedger = (raw = {}, scopeId = 'global') => {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      ...buildEmptyLedger(scopeId),
      conflictTraces: ensureArray(s.conflictTraces).map(normalizeConflict).filter(item => item.label),
      consequenceLedger: ensureArray(s.consequenceLedger).map(normalizeConsequence).filter(item => item.decision || item.immediateResult),
      payoffTracker: ensureArray(s.payoffTracker).map(normalizePayoff).filter(item => item.label),
      sceneDeltaLog: ensureArray(s.sceneDeltaLog).map(normalizeSceneDelta).filter(item => item.summary),
      themeMotifTrace: ensureArray(s.themeMotifTrace).map(normalizeTheme).filter(item => item.label || item.motif),
      stats: {
        totalIngested: Number(s?.stats?.totalIngested || 0),
        lastTurnIndex: Number(s?.stats?.lastTurnIndex || 0),
        lastSourceMessageIds: normalizeSourceIds(s?.stats?.lastSourceMessageIds || [])
      }
    };
  };

  const statusRank = { dormant: 0, latent: 1, aftermath: 2, active: 3, escalating: 4, resolved: -1 };
  const mergeSourceIds = (left = [], right = []) => uniqueTexts([...ensureArray(left), ...ensureArray(right)], 32);
  const upsertByLabel = (items, incoming, normalizer, mergeFn) => {
    const next = normalizer(incoming);
    const keyOf = (item) => normalizeKey(item.label || item.decision || item.immediateResult || item.summary || item.motif) || item.id;
    const nextKey = keyOf(next);
    if (!nextKey) return null;
    const found = items.find(item => keyOf(item) === nextKey);
    if (!found) {
      items.push(next);
      return next;
    }
    mergeFn(found, next);
    return found;
  };
  const mergeConflict = (target, incoming) => {
    const isPacketSource = String(incoming.source || '').startsWith('packet');
    if (target.status === 'resolved' && incoming.status !== 'resolved') {
      const canReopen = isPacketSource && Number(incoming.lastTurnIndex || 0) > Number(target.lastTurnIndex || 0);
      if (!canReopen) return;
      target.resolvedReason = '';
    }
    if (target.status === 'dormant' && !isPacketSource) return;
    target.primary = target.primary || incoming.primary;
    target.pressure = Math.max(Number(target.pressure || 0), Number(incoming.pressure || 0));
    if (isPacketSource || !Number(target.lastTurnIndex || 0)) {
      target.seenCount = Math.max(1, Number(target.seenCount || 1)) + 1;
      target.lastSeenAt = now();
      target.lastTurnIndex = Math.max(Number(target.lastTurnIndex || 0), Number(incoming.lastTurnIndex || 0));
      target.decay = 0;
    }
    if (incoming.status === 'resolved') {
      target.status = 'resolved';
      if (incoming.resolvedReason) target.resolvedReason = incoming.resolvedReason;
    } else if (target.status === 'resolved') {
      if (incoming.status === 'active' || incoming.status === 'escalating') target.status = incoming.status;
    } else {
      target.status = (statusRank[incoming.status] ?? 0) > (statusRank[target.status] ?? 0) ? incoming.status : target.status;
    }
    target.unresolvedBecause = target.unresolvedBecause || incoming.unresolvedBecause;
    target.doNotResolveYet = target.doNotResolveYet || incoming.doNotResolveYet;
    target.parties = uniqueTexts([...(target.parties || []), ...(incoming.parties || [])], 12);
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
  };
  const mergeConsequence = (target, incoming) => {
    const isPacketSource = String(incoming.source || '').startsWith('packet');
    target.immediateResult = target.immediateResult || incoming.immediateResult;
    target.cost = target.cost || incoming.cost;
    target.delayedEffect = target.delayedEffect || incoming.delayedEffect;
    target.priority = Math.max(Number(target.priority || 0), Number(incoming.priority || 0));
    if (isPacketSource || !Number(target.turnIndex || 0)) {
      target.turnIndex = Math.max(Number(target.turnIndex || 0), Number(incoming.turnIndex || 0));
      target.lastTurnIndex = target.turnIndex;
    }
    if (incoming.status === 'paid' || incoming.status === 'expired') target.status = incoming.status;
    else if (target.status !== 'paid' && target.status !== 'expired' && incoming.status === 'active') target.status = 'active';
    target.lastTouchedAt = now();
    target.affectedRelations = uniqueTexts([...(target.affectedRelations || []), ...(incoming.affectedRelations || [])], 12);
    target.affectedWorld = uniqueTexts([...(target.affectedWorld || []), ...(incoming.affectedWorld || [])], 12);
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
  };
  const mergePayoff = (target, incoming) => {
    const isPacketSource = String(incoming.source || '').startsWith('packet');
    if (target.status === 'paid') return;
    if (target.status === 'dormant' && !isPacketSource) return;
    target.kind = target.kind === 'doNotResolveYet' ? target.kind : incoming.kind;
    target.priority = Math.max(Number(target.priority || 0), Number(incoming.priority || 0));
    if (isPacketSource || !Number(target.turnIndex || 0)) {
      target.turnIndex = Math.max(Number(target.turnIndex || 0), Number(incoming.turnIndex || 0));
      target.lastTurnIndex = target.turnIndex;
    }
    if (incoming.status === 'paid') {
      target.status = 'paid';
      if (incoming.resolvedReason) target.resolvedReason = incoming.resolvedReason;
    } else {
      const payoffRank = { dormant: 0, open: 1, seeded: 2, ready: 3, paid: 4 };
      target.status = (payoffRank[incoming.status] ?? 0) >= (payoffRank[target.status] ?? 0) ? incoming.status : target.status;
    }
    target.lastSeenAt = now();
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
  };
  const mergeSceneDelta = (target, incoming) => {
    target.summary = target.summary || incoming.summary;
    target.turnIndex = Math.max(Number(target.turnIndex || 0), Number(incoming.turnIndex || 0));
    ['relationDelta', 'emotionDelta', 'informationDelta', 'worldDelta', 'conflictDelta'].forEach((k) => {
      target[k] = uniqueTexts([...(target[k] || []), ...(incoming[k] || [])], 8);
    });
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
  };
  const mergeTheme = (target, incoming) => {
    target.strength = clamp(Math.max(Number(target.strength || 0), Number(incoming.strength || 0)) + 0.04, 0, 1);
    target.lastExpression = incoming.lastExpression || target.lastExpression;
    target.lastSeenAt = now();
    target.sourceMessageIds = mergeSourceIds(target.sourceMessageIds, incoming.sourceMessageIds);
  };

  const inferConflictType = (text = '') => {
    const source = String(text || '').toLowerCase();
    if (/관계|불신|믿|사이|애정|질투|relationship|trust/.test(source)) return 'relationship';
    if (/세계|세력|법칙|규칙|world|faction|law/.test(source)) return 'world';
    if (/비밀|거짓|숨|secret|lie/.test(source)) return 'secret';
    if (/기한|마감|시간|자정|전까지|까지|deadline|timer|before/.test(source)) return 'deadline';
    if (/내면|죄책|두려|internal|fear|guilt/.test(source)) return 'internal';
    return 'unknown';
  };
  const CONFLICT_SIGNAL = /갈등|대립|위협|추격|싸움|다툼|충돌|협박|배신|위기|긴장|기한|마감|자정|전까지|conflict|threat|chase|fight|betray|crisis|deadline/i;
  const RELATION_KEY = /관계|신뢰|애정|호감|질투|사이|->|relation|trust|affection|bond/i;
  // A completed event (packet N) is only a pending consequence when something can follow from it:
  // it moved a relationship or the world, or it is a decision, exposure, harm or breach. "함께 영화를
  // 봄" stays in the ledger but is not handed to the model as an aftermath to stage.
  const CONSEQUENCE_SIGNAL = /결정|선택|결심|약속|맹세|거절|거부|배신|폭로|고백|들킴|들켰|들통|발각|누설|사망|죽었|죽음|부상|다쳤|파괴|부서|무너|훔쳤|도난|계약|합의|협상|선언|이별|결별|헤어졌|체포|도주|탈출|공격|싸움|다툼|폭행|위협|협박|명령|해고|퇴학|임신|비밀|드러|소문|빚|대가|처벌|징계|추방|감금|납치|실종|유출|거짓말|속였|decid|chose|promis|vow|refus|reject|betray|reveal|confess|caught|discover|expos|\bdied\b|\bdead\b|kill|injur|wound|destroy|stole|theft|contract|\bdeal\b|agree|declar|broke up|arrest|escap|attack|fight|threat|fired|secret|debt|punish|banish|kidnap|missing|leak|\blie[ds]?\b|決め|選ん|約束|拒否|拒絶|裏切|暴露|告白|バレ|発覚|死ん|怪我|破壊|盗ん|契約|逮捕|逃げ|攻撃|脅|秘密/i;
  const isConsequentialLedgerItem = (item = {}) => {
    if (String(item?.source || '') !== 'packet.N') return true;
    if (ensureArray(item.affectedRelations).length || ensureArray(item.affectedWorld).length) return true;
    return CONSEQUENCE_SIGNAL.test(`${textOf(item.decision || '')} ${textOf(item.immediateResult || '')}`);
  };
  const EMOTION_KEY = /감정|기분|태도|심정|분위기|mood|emotion|feeling|attitude/i;
  const LOCK_SIGNAL = /유지|고정|잠금|변하지|반드시|lock|must remain|keep/i;
  const scoreConflict = (item, frame) => {
    let score = 0.3;
    if (item.primary) score += 0.3;
    if (frame?.storyAuthor?.primaryTension) score += 0.1;
    if (Number(frame?.storyAuthor?.escalationDelta || 0) > 0) score += 0.15;
    if (item.doNotResolveYet) score += 0.1;
    return clamp(score, 0, 1);
  };
  const scoreConsequence = (source, item = {}) => {
    let score = 0.2;
    if (/recentDecisions/.test(source)) score += 0.3;
    if (/requiredOutcomes/.test(source)) score += 0.2;
    if (/continuityLocks/.test(source)) score += 0.2;
    if (/packet\.N/.test(source)) score += 0.15;
    if (ensureArray(item.affectedRelations).length) score += 0.1;
    if (ensureArray(item.affectedWorld).length) score += 0.1;
    return clamp(score, 0, 1);
  };
  const scorePayoff = (kind) => {
    if (kind === 'doNotResolveYet') return 0.82;
    if (kind === 'continuityLock') return 0.64;
    if (kind === 'openQuestion') return 0.58;
    if (kind === 'payoffCandidate') return 0.56;
    return 0.42;
  };

  // v4: one L0 turn packet → ledger items (replaces v3's NarrativeTracker turn log input).
  const extractPacketLedgerItems = (turn) => {
    const pkt = turn.packet;
    const turnIndex = turn.turnIdx;
    const sourceMessageIds = turn.messageIds.length ? turn.messageIds : (turn.id ? [turn.id] : []);
    const relationLines = pkt.E.filter(e => RELATION_KEY.test(e.key)).map(e => `${e.key}: ${e.text}`);
    const emotionLines = pkt.E.filter(e => EMOTION_KEY.test(e.key)).map(e => `${e.key}: ${e.text}`);
    const worldLines = pkt.W.map(w => `${w.key}: ${w.text}`);
    const conflicts = [];
    [...pkt.N, ...pkt.P].forEach((item) => {
      const line = formatPacketPair(item.key, item.text);
      if (!CONFLICT_SIGNAL.test(`${item.key} ${item.text}`)) return;
      conflicts.push(normalizeConflict({
        label: line,
        type: inferConflictType(line),
        source: 'packet',
        status: 'active',
        pressure: inferConflictType(line) === 'deadline' ? 0.55 : 0.42,
        parties: pkt.cast,
        lastTurnIndex: turnIndex,
        sourceMessageIds
      }));
    });
    const isBareActorArrow = s => /^[^:]{1,24}\s*(?:->|→)\s*[^:]{1,24}$/.test(textOf(s));
    const consequences = pkt.N.map((item) => {
      const hasRichKey = Boolean(item.key) && !isBareActorArrow(item.key) && item.text !== item.key;
      const decision = hasRichKey ? item.key : compactText(item.text || item.key, 140);
      return normalizeConsequence({
        decision,
        immediateResult: item.text,
        actor: pkt.cast[0] || '',
        affectedRelations: relationLines.slice(0, 3),
        affectedWorld: worldLines.slice(0, 3),
        source: 'packet.N',
        status: 'pending',
        priority: scoreConsequence('packet.N', { affectedRelations: relationLines, affectedWorld: worldLines }),
        turnIndex,
        sourceMessageIds
      });
    }).filter(item => (item.decision || item.immediateResult) && !isBareActorArrow(item.decision || item.immediateResult));
    const payoffs = pkt.P.map((item) => {
      const label = formatPacketPair(item.key, item.text);
      const kind = LOCK_SIGNAL.test(label) ? 'continuityLock' : 'openQuestion';
      return normalizePayoff({ label, kind, source: 'packet.P', status: 'open', priority: scorePayoff(kind), turnIndex, sourceMessageIds });
    }).filter(item => item.label);
    const summary = compactText(pkt.s || turn.summary || turn.assistantText, 260);
    const sceneDeltas = summary ? [normalizeSceneDelta({
      turnIndex,
      summary,
      relationDelta: relationLines,
      emotionDelta: emotionLines,
      informationDelta: pkt.P.map(p => p.key),
      worldDelta: worldLines,
      conflictDelta: conflicts.map(c => c.label),
      source: 'packet',
      sourceMessageIds
    })] : [];
    return { conflicts, consequences, payoffs, sceneDeltas, themes: [] };
  };

  // v3 extractLedgerFrameItems: planner/director state → ledger items.
  const extractPlannerLedgerItems = (frame = {}) => {
    const story = frame?.storyAuthor || {};
    const director = frame?.director || {};
    const sourceMessageIds = normalizeSourceIds(frame?.sourceMessageIds || []);
    const turnIndex = Math.max(0, Math.floor(Number(frame?.turnIndex || 0)) || 0);
    const doNotResolveKeys = new Set(ensureArray(story?.doNotResolveYet).map(normalizeKey));
    const conflictInputs = [
      ...ensureArray(story?.activeTensions).map(label => ({ label, source: 'storyAuthor' })),
      ...(textOf(story?.primaryTension) ? [{ label: story.primaryTension, source: 'storyAuthor', primary: true }] : [])
    ];
    const conflicts = conflictInputs.map((item) => {
      const label = compactText(item.label, 180);
      const conflict = normalizeConflict({
        label,
        type: inferConflictType(label),
        source: item.source,
        primary: item.primary === true,
        status: Number(story?.escalationDelta || 0) > 0 ? 'escalating' : 'active',
        doNotResolveYet: doNotResolveKeys.has(normalizeKey(label)),
        lastTurnIndex: turnIndex,
        sourceMessageIds
      });
      conflict.pressure = scoreConflict(conflict, frame);
      return conflict;
    }).filter(item => item.label);
    const consequences = [
      ...ensureArray(story?.recentDecisions).map(decision => ({ decision, source: 'storyAuthor.recentDecisions' })),
      ...ensureArray(director?.requiredOutcomes).map(result => ({ decision: result, immediateResult: result, source: 'director.requiredOutcomes' })),
      ...ensureArray(director?.continuityLocks).map(lock => ({ decision: lock, immediateResult: lock, source: 'director.continuityLocks' }))
    ].map(item => normalizeConsequence({ ...item, priority: scoreConsequence(item.source, item), turnIndex, sourceMessageIds }))
      .filter(item => item.decision || item.immediateResult);
    const payoffs = [
      ...ensureArray(story?.openQuestions).map(label => ({ label, kind: 'openQuestion', source: 'storyAuthor' })),
      ...ensureArray(story?.payoffCandidates).map(label => ({ label, kind: 'payoffCandidate', source: 'storyAuthor' })),
      ...ensureArray(story?.doNotResolveYet).map(label => ({ label, kind: 'doNotResolveYet', source: 'storyAuthor' })),
      ...ensureArray(director?.continuityLocks).map(label => ({ label, kind: 'continuityLock', source: 'director' }))
    ].map(item => normalizePayoff({ ...item, priority: scorePayoff(item.kind), turnIndex, sourceMessageIds })).filter(item => item.label);
    const deltaSummary = compactText([
      story?.scenePhase ? `Scene phase: ${story.scenePhase}` : '',
      story?.recentDecisions?.length ? `Decision: ${ensureArray(story.recentDecisions)[0]}` : '',
      director?.requiredOutcomes?.length ? `Outcome signal: ${ensureArray(director.requiredOutcomes)[0]}` : ''
    ].filter(Boolean).join(' | '), 260);
    const sceneDeltas = deltaSummary ? [normalizeSceneDelta({
      turnIndex,
      summary: deltaSummary,
      relationDelta: story?.relationStateSignals || [],
      worldDelta: story?.environmentPressures || [],
      conflictDelta: story?.activeTensions || [],
      informationDelta: [...ensureArray(story?.openQuestions), ...ensureArray(story?.payoffCandidates)],
      source: 'storyAuthor',
      sourceMessageIds
    })] : [];
    const themes = uniqueTexts([story?.currentArc, story?.narrativeGoal, story?.primaryTension], 5).map(seed => normalizeTheme({
      label: compactText(seed, 80),
      motif: compactText(seed, 120),
      strength: 0.28,
      lastExpression: seed,
      source: 'storyAuthor',
      sourceMessageIds
    })).filter(item => item.label || item.motif);
    return { conflicts, consequences, payoffs, sceneDeltas, themes };
  };

  const applyLedgerItems = (ledger, items) => {
    items.conflicts.forEach(item => upsertByLabel(ledger.conflictTraces, item, normalizeConflict, mergeConflict));
    items.consequences.forEach(item => upsertByLabel(ledger.consequenceLedger, item, normalizeConsequence, mergeConsequence));
    items.payoffs.forEach(item => upsertByLabel(ledger.payoffTracker, item, normalizePayoff, mergePayoff));
    items.sceneDeltas.forEach(item => upsertByLabel(ledger.sceneDeltaLog, item, normalizeSceneDelta, mergeSceneDelta));
    items.themes.forEach(item => upsertByLabel(ledger.themeMotifTrace, item, normalizeTheme, mergeTheme));
    ledger.stats.totalIngested += items.conflicts.length + items.consequences.length + items.payoffs.length + items.sceneDeltas.length + items.themes.length;
  };
  // RESOLVED keys in a packet close matching threads (ignore 1-char tokens to prevent substring wipes).
  const LEDGER_MATCH_FILLER_TOKENS = new Set([
    '약속', '요구', '확인', '상태', '문제', '상황', '진행', '미결', '갈등', '떡밥', '회수', '해결',
    '완료', '여부', '지속', '유지', '관련', '대한', '경우', '사이', '내용', '부분', '조건'
  ]);
  const extractLedgerMatchTokens = (text = '') => {
    const raw = stripResolvedReasonTail(text).toLowerCase();
    const matches = raw.match(/[\p{L}\p{N}]{2,}/gu) || [];
    const seen = new Set();
    const out = [];
    for (const m of matches) {
      let tok = m;
      const stripped = tok.replace(/(?:에서|에게|한테|으로|까지|부터|은|는|이|가|을|를|의|에|와|과|로|도|만)$/, '');
      if (stripped.length >= 2) tok = stripped;
      if (tok.length < 2 || LEDGER_MATCH_FILLER_TOKENS.has(tok) || seen.has(tok)) continue;
      seen.add(tok);
      out.push(tok);
    }
    return out;
  };
  const buildResolvedKeyMatcher = (keys = []) => {
    const resolved = ensureArray(keys)
      .map((raw) => {
        const clean = stripResolvedReasonTail(raw);
        const norm = normalizeKey(clean);
        if (!norm || norm.length < 2) return null;
        return { norm, tokens: extractLedgerMatchTokens(clean) };
      })
      .filter(Boolean);
    if (!resolved.length) return null;
    return (label) => {
      const cleanLabel = stripResolvedReasonTail(label);
      const k = normalizeKey(cleanLabel);
      if (!k || k.length < 2) return false;
      let labelTokenSet = null;
      for (const r of resolved) {
        if (k === r.norm) return true;
        if (r.norm.length >= 3 && k.length >= 3 && (k.includes(r.norm) || r.norm.includes(k))) return true;
        if (r.tokens.length >= 2) {
          if (!labelTokenSet) labelTokenSet = new Set(extractLedgerMatchTokens(cleanLabel));
          if (labelTokenSet.size >= 2) {
            let overlap = 0;
            for (const tk of r.tokens) {
              if (labelTokenSet.has(tk)) overlap += 1;
            }
            if (overlap >= 2 && (overlap / Math.min(r.tokens.length, labelTokenSet.size)) >= 0.75) {
              return true;
            }
          }
        }
      }
      return false;
    };
  };
  const applyResolvedKeys = (ledger, keys = [], turnIndex = 0) => {
    const hits = buildResolvedKeyMatcher(keys);
    if (!hits) return 0;
    let changed = 0;
    ledger.payoffTracker.forEach((p) => { if (p.status !== 'paid' && hits(p.label)) { p.status = 'paid'; p.lastTurnIndex = turnIndex; changed += 1; } });
    ledger.conflictTraces.forEach((c) => { if (c.status !== 'resolved' && hits(c.label)) { c.status = 'resolved'; c.lastTurnIndex = turnIndex; changed += 1; } });
    ledger.consequenceLedger.forEach((c) => { if (c.status !== 'paid' && hits(`${c.decision} ${c.immediateResult}`)) { c.status = 'paid'; changed += 1; } });
    return changed;
  };
  const pruneResolvedFromPlans = (state, keys = []) => {
    const hits = buildResolvedKeyMatcher(keys);
    if (!hits || !state) return 0;
    let removed = 0;
    const filterList = (list) => {
      if (!Array.isArray(list) || !list.length) return list;
      const next = list.filter((item) => {
        if (hits(item)) { removed += 1; return false; }
        return true;
      });
      return next;
    };
    if (state.author) {
      state.author.openQuestions = filterList(state.author.openQuestions);
      state.author.payoffCandidates = filterList(state.author.payoffCandidates);
      state.author.doNotResolveYet = filterList(state.author.doNotResolveYet);
      state.author.activeTensions = filterList(state.author.activeTensions);
      if (state.author.primaryTension && hits(state.author.primaryTension)) {
        state.author.primaryTension = '';
        removed += 1;
      }
    }
    if (state.director) {
      state.director.continuityLocks = filterList(state.director.continuityLocks);
    }
    if (state.roadmap?.shortTerm) {
      state.roadmap.shortTerm.beats = filterList(state.roadmap.shortTerm.beats);
    }
    return removed;
  };
  const getLedgerCurrentTurn = (ledger, turnOverride = 0) => Math.max(0, Math.floor(Number(turnOverride || ledger?.stats?.lastTurnIndex || 0)) || 0);
  const computeDecayHalfLife = (item, kind, cfg = {}) => {
    const dormantAfter = Math.max(2, Number(cfg?.dormantAfterTurns || 12));
    const isSlow = (kind === 'payoff' && (item?.kind === 'doNotResolveYet' || item?.kind === 'continuityLock'))
      || (kind === 'conflict' && (item?.primary === true || item?.type === 'deadline'));
    return Math.max(2, Math.round(dormantAfter * (isSlow ? 0.85 : 0.5)));
  };
  const computeDecayFactor = (age, halfLife) => (age <= 0 ? 1 : Math.pow(0.5, age / Math.max(1, halfLife)));
  const effectiveConflictPressure = (item, currentTurn = 0, cfg = {}) => {
    const base = clamp(item?.pressure, 0, 1);
    if (item?.manualOpen === true) return base;
    const lastT = Number(item?.lastTurnIndex || 0);
    const age = currentTurn > 0 && lastT > 0 ? Math.max(0, currentTurn - lastT) : 0;
    return clamp(base * computeDecayFactor(age, computeDecayHalfLife(item, 'conflict', cfg)), 0, 1);
  };
  const effectivePayoffPriority = (item, currentTurn = 0, cfg = {}) => {
    const base = clamp(item?.priority, 0, 1);
    if (item?.manualOpen === true) return base;
    const lastT = Number(item?.lastTurnIndex || item?.turnIndex || 0);
    const age = currentTurn > 0 && lastT > 0 ? Math.max(0, currentTurn - lastT) : 0;
    return clamp(base * computeDecayFactor(age, computeDecayHalfLife(item, 'payoff', cfg)), 0, 1);
  };
  const effectiveConsequencePriority = (item, currentTurn = 0, cfg = {}) => {
    const base = clamp(item?.priority, 0, 1);
    if (item?.manualOpen === true) return base;
    const lastT = Number(item?.lastTurnIndex || item?.turnIndex || 0);
    const age = currentTurn > 0 && lastT > 0 ? Math.max(0, currentTurn - lastT) : 0;
    return clamp(base * computeDecayFactor(age, computeDecayHalfLife(item, 'consequence', cfg)), 0, 1);
  };
  const trimLedger = (ledger, cfg = {}) => {
    const curTurn = getLedgerCurrentTurn(ledger);
    const isOpenC = c => !['resolved', 'dormant'].includes(c.status);
    const isOpenQ = q => ['pending', 'active'].includes(q.status);
    const isOpenP = p => ['open', 'seeded', 'ready'].includes(p.status);
    ledger.conflictTraces = ledger.conflictTraces
      .sort((a, b) => (Number(isOpenC(b)) - Number(isOpenC(a)))
        || (effectiveConflictPressure(b, curTurn, cfg) - effectiveConflictPressure(a, curTurn, cfg))
        || Number(b.lastTurnIndex || 0) - Number(a.lastTurnIndex || 0)
        || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, LEDGER_LIMITS.conflicts);
    ledger.consequenceLedger = ledger.consequenceLedger
      .sort((a, b) => (Number(isOpenQ(b)) - Number(isOpenQ(a)))
        || (effectiveConsequencePriority(b, curTurn, cfg) - effectiveConsequencePriority(a, curTurn, cfg))
        || Number(b.turnIndex || 0) - Number(a.turnIndex || 0)
        || Number(b.lastTouchedAt || 0) - Number(a.lastTouchedAt || 0))
      .slice(0, LEDGER_LIMITS.consequences);
    ledger.payoffTracker = ledger.payoffTracker
      .sort((a, b) => (Number(isOpenP(b)) - Number(isOpenP(a)))
        || (effectivePayoffPriority(b, curTurn, cfg) - effectivePayoffPriority(a, curTurn, cfg))
        || Number(b.turnIndex || 0) - Number(a.turnIndex || 0)
        || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, LEDGER_LIMITS.payoffs);
    ledger.sceneDeltaLog = ledger.sceneDeltaLog
      .sort((a, b) => Number(b.turnIndex || 0) - Number(a.turnIndex || 0) || Number(b.createdAt || 0) - Number(a.createdAt || 0))
      .slice(0, LEDGER_LIMITS.sceneDeltas);
    ledger.themeMotifTrace = ledger.themeMotifTrace
      .sort((a, b) => Number(b.strength || 0) - Number(a.strength || 0) || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
      .slice(0, LEDGER_LIMITS.themes);
    return ledger;
  };
  const applyDecay = (ledger, turnIndex, settings = {}) => {
    const currentTurn = getLedgerCurrentTurn(ledger, turnIndex);
    const dormantAfter = Math.max(1, Number(settings.dormantAfterTurns || 12));
    const expireAfter = Math.max(dormantAfter + 1, Number(settings.expireAfterTurns || 36));
    ledger.conflictTraces.forEach((item) => {
      const lastT = Number(item.lastTurnIndex || 0);
      const age = currentTurn > 0 && lastT > 0 ? Math.max(0, currentTurn - lastT) : 0;
      const factor = computeDecayFactor(age, computeDecayHalfLife(item, 'conflict', settings));
      item.decay = item.manualOpen === true ? 0 : Number((1 - factor).toFixed(3));
      if (item.manualOpen !== true && item.status !== 'resolved' && item.status !== 'dormant') {
        if ((item.seenCount <= 1 && age >= dormantAfter) || age >= expireAfter) item.status = 'dormant';
      }
    });
    ledger.consequenceLedger.forEach((item) => {
      const lastT = Number(item.lastTurnIndex || item.turnIndex || 0);
      const age = currentTurn > 0 && lastT > 0 ? Math.max(0, currentTurn - lastT) : 0;
      const factor = computeDecayFactor(age, computeDecayHalfLife(item, 'consequence', settings));
      item.decay = item.manualOpen === true ? 0 : Number((1 - factor).toFixed(3));
      if (item.manualOpen !== true) {
        if (item.status === 'pending' && age >= dormantAfter) item.status = 'active';
        if (item.status !== 'paid' && age >= expireAfter) item.status = 'expired';
      }
    });
    ledger.payoffTracker.forEach((item) => {
      const lastT = Number(item.lastTurnIndex || item.turnIndex || 0);
      const age = currentTurn > 0 && lastT > 0 ? Math.max(0, currentTurn - lastT) : 0;
      const factor = computeDecayFactor(age, computeDecayHalfLife(item, 'payoff', settings));
      item.decay = item.manualOpen === true ? 0 : Number((1 - factor).toFixed(3));
      if (item.manualOpen !== true) {
        if (item.status === 'open' && age >= dormantAfter) item.status = 'dormant';
        else if ((item.status === 'seeded' || item.status === 'ready') && age >= (item.kind === 'doNotResolveYet' ? expireAfter : Math.min(expireAfter, dormantAfter * 2))) {
          item.status = 'dormant';
        }
      }
    });
    return ledger;
  };
  const buildGuidanceItems = (ledger, settings = {}, turnOverride = 0) => {
    const minPriority = Number(settings.minPriorityForPrompt || 0);
    const currentTurn = getLedgerCurrentTurn(ledger, turnOverride);
    return {
      unresolvedTensions: ledger.conflictTraces
        .filter(item => !['resolved', 'dormant'].includes(item.status) && effectiveConflictPressure(item, currentTurn, settings) >= minPriority)
        .sort((a, b) => (effectiveConflictPressure(b, currentTurn, settings) - effectiveConflictPressure(a, currentTurn, settings)) || Number(b.lastTurnIndex || 0) - Number(a.lastTurnIndex || 0))
        .slice(0, 4),
      pendingConsequences: ledger.consequenceLedger
        .filter(item => !String(item.source || '').startsWith('director.') && ['pending', 'active'].includes(item.status) && isConsequentialLedgerItem(item) && effectiveConsequencePriority(item, currentTurn, settings) >= minPriority)
        .sort((a, b) => (effectiveConsequencePriority(b, currentTurn, settings) - effectiveConsequencePriority(a, currentTurn, settings)) || Number(b.turnIndex || 0) - Number(a.turnIndex || 0))
        .slice(0, 4),
      openPayoffs: ledger.payoffTracker
        .filter(item => item.source !== 'director' && ['open', 'seeded', 'ready'].includes(item.status) && effectivePayoffPriority(item, currentTurn, settings) >= minPriority)
        .sort((a, b) => (effectivePayoffPriority(b, currentTurn, settings) - effectivePayoffPriority(a, currentTurn, settings)) || Number(b.turnIndex || 0) - Number(a.turnIndex || 0))
        .slice(0, 4),
      recentSceneDeltas: ledger.sceneDeltaLog.slice()
        .sort((a, b) => Number(b.turnIndex || 0) - Number(a.turnIndex || 0) || Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 2),
      themeMotifHints: ledger.themeMotifTrace
        .filter(item => Number(item.strength || 0) >= minPriority)
        .sort((a, b) => Number(b.strength || 0) - Number(a.strength || 0)).slice(0, 2)
    };
  };
  const LEDGER_COMPLETE_ENDING_RE = /(?:함|됨|임|음|중|전|후|예정|상태|약속|경계|발견|완료|확인|요구|거부|차이|관계|문제|상황|선택|결정|가능|불가|유지|취소|존재|진행|대기|시작|종료|추궁|설명|다짐|변화|발생|해소|증가|감소|압박|노출|숨김|침묵|회피|거절|수락|합의|충돌|긴장|안정|위기|기대|우려|공포|불안|분노|체념|경고|제한|차단|연결|분리|이탈|도착|복귀|접촉|중단|지속|반복|성공|실패|결과|효과|사과|부과|경과|통과|초과|성과|동의|회의|주의|정의|논의|의미|제의|항의|결의|선의|악의|호의|경의|예의|진의|이의|마을|겨울|가을|하늘|마음|대화|평화|신화|전화|강화|약화|완화|심화|악화|기억|비밀|이유|목표|계획|계약|규칙|조건|해결|준비)$/;
  const hasBrokenLedgerFragment = (text = '') => {
    const s = textOf(text);
    if (!s) return true;
    if (/^[^:]{1,24}\s*(?:->|→)\s*[^:]{1,24}$/.test(s)) return true;
    const straightQuotes = (s.match(/"/g) || []).length;
    const openCurly = (s.match(/[“‘]/g) || []).length;
    const closeCurly = (s.match(/[”’]/g) || []).length;
    if ((straightQuotes % 2 === 1 || openCurly > closeCurly) && !/[.!?。…]$/.test(s)) return true;
    if (!/[.!?。…]$/.test(s)) {
      if (/(?:에서|에게|한테|으로|부터|까지|처럼|보다|하며|하고|인데|지만|이나|거나)$/.test(s)) return true;
      if (/[가-힣]{2,}(?:에|을|를|은|는|의|와|과)$/.test(s) && !LEDGER_COMPLETE_ENDING_RE.test(s)) return true;
    }
    return false;
  };
  const normLedgerDupKey = (s = '') => textOf(s).toLowerCase().replace(/[\s"'“”‘’.,!?;:·—–\-()\[\]]+/g, '');
  const compactFactSentence = (value = '', limit = 140) => {
    const SENTENCE_KEEP_RATIO = 0.5;
    const WORD_KEEP_RATIO = 0.6;
    const text = textOf(value).replace(/\s+/g, ' ').trim();
    const max = Math.max(0, Number(limit || 0));
    if (!max || text.length <= max) return text;
    const slice = text.slice(0, max - 1);
    const minCut = Math.floor(max * SENTENCE_KEEP_RATIO);
    const punct = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '), slice.lastIndexOf('。'), slice.lastIndexOf('…'));
    let cut = punct >= minCut ? punct + 1 : -1;
    if (cut < 0) {
      const sp = slice.lastIndexOf(' ');
      if (sp >= Math.floor(max * WORD_KEEP_RATIO)) cut = sp;
    }
    if (cut < 0) cut = slice.length;
    return `${slice.slice(0, cut).trimEnd()}…`;
  };
  const isExcludedLedgerText = (label = '', excludeSet = null) => {
    if (!excludeSet || !excludeSet.size) return false;
    const nk = normLedgerDupKey(label);
    if (!nk) return false;
    for (const ex of excludeSet) {
      if (!ex) continue;
      if (nk === ex && nk.length >= 3) return true;
      if (nk.length >= 12 && ex.length >= 12 && (nk.includes(ex) || ex.includes(nk))) return true;
    }
    return false;
  };
  const buildLedgerPromptText = (groups, settings, budgetOverride = 0, excludeSet = null) => {
    const lines = [];
    const seenTensions = new Set();
    groups.unresolvedTensions.forEach((item) => {
      if (isExcludedLedgerText(item.label, excludeSet) || isExcludedLedgerText(item.label, seenTensions)) return;
      const tk = normLedgerDupKey(item.label);
      if (tk) seenTensions.add(tk);
      lines.push(`- Unresolved tension: ${compactText(item.label, 170)} remains as a 참고 signal.`);
    });
    const seenConseq = new Set();
    let conseqCount = 0;
    groups.pendingConsequences.forEach((item) => {
      if (conseqCount >= 2) return;
      const dec = textOf(item.decision || '');
      const imm = textOf(item.immediateResult || '');
      const rawBody = (!dec || /^[^:]{1,24}\s*(?:->|→)\s*[^:]{1,24}$/.test(dec) || (imm.length > dec.length && !dec.includes(':'))) ? imm : (dec || imm);
      const body = compactText(rawBody, 170);
      if (hasBrokenLedgerFragment(body)) return;
      if (isExcludedLedgerText(body, excludeSet) || isExcludedLedgerText(body, seenConseq)) return;
      const ck = normLedgerDupKey(body);
      if (ck) seenConseq.add(ck);
      lines.push(`- Pending consequence: ${body} may remain as 보류된 후폭풍.`);
      conseqCount += 1;
    });
    groups.openPayoffs.forEach((item) => {
      if (isExcludedLedgerText(item.label, excludeSet)) return;
      if (item.kind === 'doNotResolveYet') lines.push(`- Do not resolve yet: ${compactText(item.label, 170)} — keep this thread open/unresolved for now.`);
      else lines.push(`- Open payoff: ${compactText(item.label, 170)} is a 회수 후보 or unresolved thread.`);
    });
    groups.recentSceneDeltas.slice(0, 1).forEach((item) => {
      const sum = textOf(item.summary || '');
      if (!sum || isExcludedLedgerText(sum, excludeSet)) return;
      const segs = sum.split(/\s*\|\s*/).map(s => textOf(s.replace(/^(?:Scene phase|Decision|Outcome signal)\s*:\s*/i, ''))).filter(Boolean);
      if (segs.some(seg => seg.length >= 12 && isExcludedLedgerText(seg, excludeSet))) return;
      lines.push(`- Scene delta: ${compactText(sum, 180)}`);
    });
    groups.themeMotifHints.slice(0, 2).forEach((item) => {
      const rawMotif = textOf(item.lastExpression || item.motif || item.label || '');
      if (!rawMotif || isExcludedLedgerText(rawMotif, excludeSet)) return;
      lines.push(`- Motif trace: ${compactText(rawMotif, 150)} can be considered as a weak repeated signal.`);
    });
    const body = lines.slice(0, Math.max(1, Number(settings.guidanceMaxItems || 12))).join('\n');
    const prompt = body ? `[Story Ledger Hints]\n${body}` : '';
    const maxChars = Math.max(0, Number(budgetOverride > 0 ? budgetOverride : (settings.guidanceMaxChars || 4000)));
    return maxChars > 0 && prompt.length > maxChars ? `${prompt.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…` : prompt;
  };

  // ══════════════════════════════════════════════════════════════════════════
  // Story Author planner & Director state (v3 schemas)
  // ══════════════════════════════════════════════════════════════════════════
  const defaultAuthorState = () => ({
    currentArc: '',
    narrativeGoal: '',
    scenePhase: '',
    activeTensions: [],
    primaryTension: '',
    openQuestions: [],
    payoffCandidates: [],
    recommendedBeatType: '',
    beatReason: '',
    referenceMemo: '',
    referencedEntityCount: 0,
    referencedLoreCount: 0,
    escalationDelta: 0,
    nextBeats: [],
    guardrails: [],
    doNotResolveYet: [],
    relationStateSignals: [],
    environmentPressures: [],
    focusCharacters: [],
    recentDecisions: [],
    userIntentAlignment: '',
    planLoc: '',
    lastPlanTurn: 0,
    lastUpdated: 0,
    source: ''
  });
  const defaultDirectorState = () => ({
    sceneMandate: '',
    executionMode: 'balanced',
    beatTypeToExecute: '',
    requiredOutcomes: [],
    forbiddenMoves: [],
    emphasis: [],
    stagingInstructions: [],
    dialogueInstructions: [],
    pacingInstructions: [],
    continuityLocks: [],
    authorPlanInputs: [],
    targetPacing: 'steady',
    pressureLevel: 'strong',
    focusCharacters: [],
    endingRequirement: '',
    dirLoc: '',
    lastTurn: 0,
    lastUpdated: 0,
    source: ''
  });
  const normalizeAuthorState = (raw = {}) => {
    const base = defaultAuthorState();
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      ...base,
      currentArc: cleanTruncatedNarrativeText(s.currentArc, 240),
      narrativeGoal: cleanTruncatedNarrativeText(s.narrativeGoal, 420),
      scenePhase: compactText(s.scenePhase, 40),
      activeTensions: normalizeTextList(s.activeTensions, 6, 360),
      primaryTension: cleanTruncatedNarrativeText(s.primaryTension, 340),
      openQuestions: normalizeTextList(s.openQuestions, 6),
      payoffCandidates: normalizeTextList(s.payoffCandidates, 6),
      recommendedBeatType: compactText(s.recommendedBeatType, 40),
      beatReason: compactText(s.beatReason, 220),
      referenceMemo: compactText(s.referenceMemo, 320),
      referencedEntityCount: Math.max(0, Number(s.referencedEntityCount || 0)),
      referencedLoreCount: Math.max(0, Number(s.referencedLoreCount || 0)),
      escalationDelta: Number.isFinite(Number(s.escalationDelta)) ? Number(s.escalationDelta) : 0,
      nextBeats: normalizeTextList(s.nextBeats, 6),
      guardrails: normalizeTextList(s.guardrails, 6),
      doNotResolveYet: normalizeTextList(s.doNotResolveYet, 6),
      relationStateSignals: normalizeTextList(s.relationStateSignals, 6),
      environmentPressures: normalizeTextList(s.environmentPressures, 6),
      focusCharacters: normalizeTextList(s.focusCharacters, 6),
      recentDecisions: normalizeTextList(s.recentDecisions, 8),
      userIntentAlignment: compactText(s.userIntentAlignment, 200),
      planLoc: compactText(s.planLoc, 80),
      lastPlanTurn: Math.max(0, Number(s.lastPlanTurn || 0)),
      lastUpdated: Number(s.lastUpdated || 0),
      source: textOf(s.source || '')
    };
  };
  const normalizeDirectorState = (raw = {}) => {
    const base = defaultDirectorState();
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      ...base,
      sceneMandate: cleanTruncatedNarrativeText(s.sceneMandate, 420),
      executionMode: compactText(s.executionMode || base.executionMode, 24),
      beatTypeToExecute: compactText(s.beatTypeToExecute, 40),
      requiredOutcomes: normalizeTextList(s.requiredOutcomes, 6),
      forbiddenMoves: normalizeTextList(s.forbiddenMoves, 6),
      emphasis: normalizeTextList(s.emphasis, 6),
      stagingInstructions: normalizeTextList(s.stagingInstructions, 6),
      dialogueInstructions: normalizeTextList(s.dialogueInstructions, 6),
      pacingInstructions: normalizeTextList(s.pacingInstructions, 6),
      continuityLocks: normalizeTextList(s.continuityLocks, 8),
      authorPlanInputs: normalizeTextList(s.authorPlanInputs, 6),
      targetPacing: compactText(s.targetPacing || base.targetPacing, 40),
      pressureLevel: compactText(s.pressureLevel || base.pressureLevel, 40),
      focusCharacters: normalizeTextList(s.focusCharacters, 6),
      endingRequirement: compactText(s.endingRequirement, 200),
      dirLoc: compactText(s.dirLoc, 80),
      lastTurn: Math.max(0, Number(s.lastTurn || 0)),
      lastUpdated: Number(s.lastUpdated || 0),
      source: textOf(s.source || '')
    };
  };

  // ── User Steering (Direction, Guardrails, Temporal Flow & Cast Interaction) & 3-Horizon Roadmap ──
  const ROADMAP_PACING_OPTIONS = Object.freeze(['slow', 'balanced', 'brisk']);
  const FLOW_INTENSITY_OPTIONS = Object.freeze(['off', 'subtle', 'balanced', 'active']);
  const TIME_FLOW_DWELL_TURNS = Object.freeze({ off: 999, subtle: 8, balanced: 5, active: 3 });
  const terminalLocationOf = (rawLoc = '') => {
    const s = textOf(rawLoc);
    if (!s) return '';
    const parts = s.split(/\s*(?:→|->|⇒|▶)\s*/).map(textOf).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : s;
  };
  const isSameSceneLocation = (locA = '', locB = '') => {
    const a = normalizeKey(terminalLocationOf(locA));
    const b = normalizeKey(terminalLocationOf(locB));
    if (!a || !b) return true;
    if (a === b) return true;
    if (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))) return true;
    return false;
  };
  const didStoryClockJump = (prevTime = '', nextTime = '') => {
    const p = textOf(prevTime);
    const n = textOf(nextTime);
    if (!p || !n || p === n) return false;
    const pd = LibraLink.utils.time.parseStoryDate(p);
    const nd = LibraLink.utils.time.parseStoryDate(n);
    if (pd && nd) {
      if (nd.day > pd.day) return true;
      if (pd.hasTime && nd.hasTime && (nd.ms - pd.ms) >= 3 * 3600 * 1000) return true;
      return false;
    }
    const dayShiftRe = /(?:다음\s*날|이튿날|며칠\s*후|몇\s*주\s*후|한\s*달\s*후|익일|next\s+day|days?\s+later|weeks?\s+later|month\s+later|翌日|数日後|一ヶ月後)/i;
    return dayShiftRe.test(n) && !dayShiftRe.test(p);
  };
  const parseGuardrailInput = (raw, limit = 8) => {
    const pieces = Array.isArray(raw)
      ? raw
      : String(raw ?? '').split(/[\r\n;；]+/);
    return uniqueTexts(
      pieces
        .map(x => cleanTruncatedNarrativeText(String(x ?? '').replace(/^\s*(?:[-*•]+|\d+[.)])\s*/, ''), 260))
        .filter(Boolean),
      limit
    );
  };
  const defaultSteeringState = () => ({
    direction: '',
    guardrails: [],
    pacing: 'balanced',
    timeFlow: '',
    castInteraction: '',
    updatedAt: 0
  });
  const normalizeSteeringState = (raw = {}) => {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      direction: compactText(s.direction || '', 500),
      guardrails: parseGuardrailInput(s.guardrails, 8),
      pacing: ROADMAP_PACING_OPTIONS.includes(s.pacing) ? s.pacing : 'balanced',
      timeFlow: FLOW_INTENSITY_OPTIONS.includes(s.timeFlow) ? s.timeFlow : '',
      castInteraction: FLOW_INTENSITY_OPTIONS.includes(s.castInteraction) ? s.castInteraction : '',
      updatedAt: Number(s.updatedAt || 0)
    };
  };
  const normalizeUpcomingSchedule = (raw = [], limit = 4) => {
    const out = [];
    const seen = new Set();
    for (const item of ensureArray(raw)) {
      if (!item) continue;
      let horizon = '';
      let event = '';
      let trigger = '';
      if (typeof item === 'string') {
        const m = textOf(item).match(/^\[?([^\]·:：\-–—]{1,32})\]?\s*[:：·\-–—]\s*(.+)$/);
        if (m) {
          horizon = cleanTruncatedNarrativeText(m[1], 64);
          event = cleanTruncatedNarrativeText(m[2], 380);
        } else {
          event = cleanTruncatedNarrativeText(item, 380);
        }
      } else if (typeof item === 'object') {
        horizon = cleanTruncatedNarrativeText(item.horizon || item.when || item.time || item.offset || '', 64);
        event = cleanTruncatedNarrativeText(item.event || item.title || item.summary || item.label || '', 380);
        trigger = cleanTruncatedNarrativeText(item.trigger || item.condition || item.reason || item.note || '', 300);
      }
      if (!event || event.length < 3) continue;
      const key = normalizeKey(`${horizon} ${event}`);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ horizon: horizon || '예정', event, trigger });
      if (out.length >= limit) break;
    }
    return out;
  };
  const normalizePlannedAppearances = (raw = [], limit = 3) => {
    const out = [];
    const seen = new Set();
    for (const item of ensureArray(raw)) {
      if (!item || typeof item !== 'object') continue;
      const character = stripEntityQualifier(compactText(item.character || item.name || item.npc || '', 60));
      const timing = cleanTruncatedNarrativeText(item.timing || item.when || item.horizon || '', 120);
      const rationale = cleanTruncatedNarrativeText(item.rationale || item.reason || item.why || '', 380);
      const interactionHook = cleanTruncatedNarrativeText(item.interactionHook || item.interaction || item.hook || item.role || '', 380);
      const ck = normalizeKey(character);
      if (!character || !ck || UNNAMED_EXTRA_RE.test(character) || seen.has(ck)) continue;
      if (!rationale && !interactionHook) continue;
      seen.add(ck);
      out.push({ character, timing, rationale, interactionHook });
      if (out.length >= limit) break;
    }
    return out;
  };
  const defaultRoadmapState = () => ({
    autoDirection: '',
    autoGuardrails: [],
    longTerm: {
      title: '',
      timeHorizon: '',
      arc: '',
      endgame: '',
      milestones: [],
      currentMilestoneIdx: 0,
      establishedTurn: 0
    },
    midTerm: {
      title: '',
      timeHorizon: '',
      objective: '',
      steps: [],
      currentStepIdx: 0,
      exitCondition: '',
      startedTurn: 0,
      completedChapters: []
    },
    shortTerm: {
      goal: '',
      timeSpan: '',
      beats: [],
      transitionBridge: '',
      plannedAtTurn: 0
    },
    timePlan: {
      stagnationNote: '',
      nextTransition: '',
      upcomingSchedule: []
    },
    castPlan: {
      activeEnsemble: '',
      plannedAppearances: []
    },
    emptyTurnStreak: 0,
    steeringSig: '',
    lastUpdated: 0,
    source: ''
  });
  const normalizeCompletedChapters = (raw = [], limit = 12) => {
    const out = [];
    const seen = new Set();
    for (const item of ensureArray(raw)) {
      if (!item) continue;
      const summary = cleanTruncatedNarrativeText(typeof item === 'string' ? item : (item.summary || item.objective || item.title || ''), 300);
      const title = cleanTruncatedNarrativeText(typeof item === 'object' ? (item.title || '') : '', 120);
      const key = normalizeKey(`${title} ${summary}`);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({
        title,
        summary: summary || title,
        startTurn: Math.max(0, Number(typeof item === 'object' ? item.startTurn : 0) || 0),
        completedTurn: Math.max(0, Number(typeof item === 'object' ? item.completedTurn : 0) || 0)
      });
    }
    return out.slice(-limit);
  };
  const normalizeRoadmapState = (raw = {}) => {
    const base = defaultRoadmapState();
    const s = raw && typeof raw === 'object' ? raw : {};
    const lt = s.longTerm && typeof s.longTerm === 'object' ? s.longTerm : {};
    const mt = s.midTerm && typeof s.midTerm === 'object' ? s.midTerm : {};
    const st = s.shortTerm && typeof s.shortTerm === 'object' ? s.shortTerm : {};
    const tp = s.timePlan && typeof s.timePlan === 'object' ? s.timePlan : {};
    const cp = s.castPlan && typeof s.castPlan === 'object' ? s.castPlan : {};
    const milestones = normalizeTextList(lt.milestones, 5, 380);
    const steps = normalizeTextList(mt.steps, 5, 380);
    return {
      ...base,
      autoDirection: cleanTruncatedNarrativeText(s.autoDirection || '', 420),
      autoGuardrails: parseGuardrailInput(s.autoGuardrails, 6),
      longTerm: {
        title: cleanTruncatedNarrativeText(lt.title || '', 150),
        timeHorizon: cleanTruncatedNarrativeText(lt.timeHorizon || lt.horizon || '', 110),
        arc: cleanTruncatedNarrativeText(lt.arc || lt.summary || '', 420),
        endgame: cleanTruncatedNarrativeText(lt.endgame || lt.climax || '', 360),
        milestones,
        currentMilestoneIdx: milestones.length
          ? Math.max(0, Math.min(milestones.length - 1, Math.floor(Number(lt.currentMilestoneIdx || 0)) || 0))
          : 0,
        establishedTurn: Math.max(0, Number(lt.establishedTurn || 0))
      },
      midTerm: {
        title: cleanTruncatedNarrativeText(mt.title || mt.chapterTitle || '', 150),
        timeHorizon: cleanTruncatedNarrativeText(mt.timeHorizon || mt.horizon || '', 110),
        objective: cleanTruncatedNarrativeText(mt.objective || mt.goal || '', 400),
        steps,
        currentStepIdx: steps.length
          ? Math.max(0, Math.min(steps.length - 1, Math.floor(Number(mt.currentStepIdx || 0)) || 0))
          : 0,
        exitCondition: cleanTruncatedNarrativeText(mt.exitCondition || '', 320),
        startedTurn: Math.max(0, Number(mt.startedTurn || 0)),
        completedChapters: normalizeCompletedChapters(mt.completedChapters, 12)
      },
      shortTerm: {
        goal: cleanTruncatedNarrativeText(st.goal || st.immediateGoal || '', 380),
        timeSpan: cleanTruncatedNarrativeText(st.timeSpan || st.horizon || '', 110),
        beats: normalizeTextList(st.beats, 5, 460),
        transitionBridge: cleanTruncatedNarrativeText(st.transitionBridge || st.sceneTransitionHint || '', 360),
        plannedAtTurn: Math.max(0, Number(st.plannedAtTurn || 0))
      },
      timePlan: {
        stagnationNote: cleanTruncatedNarrativeText(tp.stagnationNote || '', 240),
        nextTransition: cleanTruncatedNarrativeText(tp.nextTransition || '', 380),
        upcomingSchedule: normalizeUpcomingSchedule(tp.upcomingSchedule, 4)
      },
      castPlan: {
        activeEnsemble: cleanTruncatedNarrativeText(cp.activeEnsemble || '', 380),
        plannedAppearances: normalizePlannedAppearances(cp.plannedAppearances, 3)
      },
      emptyTurnStreak: Math.max(0, Math.floor(Number(s.emptyTurnStreak || 0)) || 0),
      steeringSig: textOf(s.steeringSig || ''),
      lastUpdated: Number(s.lastUpdated || 0),
      source: textOf(s.source || '')
    };
  };
  const resolveEffectiveSteering = (state = {}, cfg = {}) => {
    const userDirection = textOf(state?.steering?.direction || '') || textOf(cfg?.defaultDirection || '');
    const localGuards = ensureArray(state?.steering?.guardrails).filter(Boolean);
    const userGuardrails = localGuards.length ? localGuards : parseGuardrailInput(cfg?.defaultGuardrails, 8);
    const pacing = ROADMAP_PACING_OPTIONS.includes(state?.steering?.pacing) ? state.steering.pacing : 'balanced';
    const localTimeFlow = FLOW_INTENSITY_OPTIONS.includes(state?.steering?.timeFlow) ? state.steering.timeFlow : '';
    const localCast = FLOW_INTENSITY_OPTIONS.includes(state?.steering?.castInteraction) ? state.steering.castInteraction : '';
    const globalTimeFlow = FLOW_INTENSITY_OPTIONS.includes(cfg?.timeFlowIntensity) ? cfg.timeFlowIntensity : 'balanced';
    const globalCast = FLOW_INTENSITY_OPTIONS.includes(cfg?.castInteractionIntensity) ? cfg.castInteractionIntensity : 'balanced';
    const timeFlow = localTimeFlow || globalTimeFlow;
    const castInteraction = localCast || globalCast;
    const dwellThreshold = TIME_FLOW_DWELL_TURNS[timeFlow] || 5;
    const hasUserDirection = Boolean(userDirection);
    const hasUserGuardrails = userGuardrails.length > 0;
    const autoAllowed = cfg?.autonomousFallback !== false;
    const autoDirection = autoAllowed ? textOf(state?.roadmap?.autoDirection || '') : '';
    const autoGuardrails = autoAllowed ? ensureArray(state?.roadmap?.autoGuardrails).filter(Boolean) : [];
    const effectiveDirection = userDirection || autoDirection;
    const effectiveGuardrails = hasUserGuardrails ? userGuardrails : autoGuardrails;
    const hasCustomFlow = timeFlow !== 'balanced' || castInteraction !== 'balanced' || Boolean(localTimeFlow) || Boolean(localCast);
    const sig = (hasUserDirection || hasUserGuardrails || pacing !== 'balanced' || hasCustomFlow)
      ? simpleHash([userDirection, userGuardrails.join('|'), pacing, `tf:${timeFlow}`, `ci:${castInteraction}`].join('||'))
      : '';
    return {
      userDirection,
      userGuardrails,
      pacing,
      timeFlow,
      castInteraction,
      localTimeFlow,
      localCast,
      dwellThreshold,
      hasUserDirection,
      hasUserGuardrails,
      autoAllowed,
      autoDirection,
      autoGuardrails,
      effectiveDirection,
      effectiveGuardrails,
      sig
    };
  };

  // ── Story language ──
  // Plans and directions are written in the story's own language (the turn data), never forced into English.
  const STORY_LANGS = Object.freeze({ ko: 'Korean (한국어)', ja: 'Japanese (日本語)', zh: 'Chinese (中文)', en: 'English' });
  const detectStoryLang = (texts = []) => {
    const s = ensureArray(texts).map(t => String(t || '')).join(' ');
    const count = re => (s.match(re) || []).length;
    const hangul = count(/[가-힣]/g);
    const kana = count(/[぀-ヿ]/g);
    const han = count(/[一-鿿]/g);
    const latin = count(/[A-Za-z]/g);
    if (hangul >= 4 && hangul * 3 >= latin * 0.5) return 'ko';
    if (kana >= 4) return 'ja';
    if (han >= 4 && han * 2 >= latin * 0.5) return 'zh';
    if (latin >= 4) return 'en';
    return 'ko';
  };
  const languageRule = (lang) => `Language: write every JSON value in ${STORY_LANGS[lang] || STORY_LANGS.en}, the language of the story data. Do not translate it into English. Keep the JSON keys and the enum codes (scenePhase, recommendedBeatType, executionMode) in English.`;

  // Fallback (non-AI) plan and direction text, per story language. Chinese stories fall back to English text.
  const HEURISTIC_TEXT = Object.freeze({
    ko: {
      beatFocus: n => `${n}에게 장면을 바꾸는 구체적인 행동을 맡긴다.`,
      beatRelation: '관계의 긴장을 설명이 아니라 대사나 작은 결정으로 움직인다.',
      beatWorld: '지금의 세계 상태를 장면을 누르는 압력으로 쓴다.',
      beatEmpty1: '새 입력이 없으니 현재 장면에서 이어 분명한 비트 하나를 진행한다.',
      beatEmpty2: '정적인 분위기에 머물지 말고 누군가 행동하거나, 결정하거나, 드러내거나, 끼어들게 한다.',
      beatAggressive: '장면이 멈추지 않게, 응답이 끝나기 전에 의미 있는 전환을 만든다.',
      beatDefault: '연속성을 지키면서 의미 있는 비트 하나를 진행한다.',
      arc: '진행 중인 이야기',
      goalEmpty: '사용자 지시를 기다리지 말고 장면을 이어 다음 구체적 비트를 만든다.',
      goalDefault: '흐름을 유지하며 다음 의미 있는 비트를 만든다.',
      tensionDefault: '연속성을 지키면서 가장 중요한 긴장을 끌어올린다.',
      guardWorld: '정해진 세계 규칙, 관계 상태, 숨겨진 정보의 경계를 지킨다.',
      guardCausal: '무작위 반전보다 인과가 분명한 전개를 택한다.',
      guardLock: l => `연속성 고정: ${l}`,
      mustAct: names => `${names} 중 적어도 한 명이 결정적인 행동을 한다.`,
      mustChange: '현재 장면의 누군가가 응답이 끝나기 전에 구체적인 변화를 일으킨다.',
      worldPressure: '지금의 세계 상태를 장면의 압력으로 활용한다.',
      execPlan: b => `작가 계획 실행: ${b}`,
      emptyContinue: '사용자 입력을 기다리지 말고 장면을 이어 의미 있는 비트 하나를 만든다.',
      noStatic: '응답을 정지된 대기 상태로 끝내지 않는다.',
      noContradict: '정해진 세계 규칙·관계·알려진 사실과 모순되지 않는다.',
      noPassive: '분위기 묘사, 반복, 어정쩡한 대사만으로 이번 턴을 끝내지 않는다.',
      mandate: { light: '지금 분위기를 해치지 않으면서 장면을 의미 있는 다음 비트로 살며시 이끈다.', balanced: '분명하고 결과가 남는 비트로 장면을 앞으로 민다.', strong: '수동적인 이어쓰기를 피하고 장면에 의미 있는 전환을 적극적으로 만든다.', absolute: '수동성을 허용하지 않는다. 이번 턴에 누가 봐도 분명한 서사 변화가 일어나야 한다.' },
      emphasisAction: '설명보다 구체적인 행동·결과·결정을 앞세운다.',
      emphasisShift: '긴장, 정보, 관계 중 적어도 하나가 눈에 띄게 달라지게 한다.',
      stagingAt: (loc, time) => `무대는 ${loc}${time ? ` (${time})` : ''}에 고정하고, 근거 없는 장소·시간 이동은 피한다.`,
      stagingDefault: '무대는 현재 장면에 고정하고, 근거 없는 장소·시간 이동은 피한다.',
      dialogue: '말하는 사람의 의도를 분명히 하고, 대사를 통해 장면의 긴장과 태도를 드러낸다.',
      pacing: p => `목표 속도: ${p}`,
      pacingWord: { measured: '느긋하게', steady: '안정적으로', brisk: '빠르게', relentless: '몰아치듯' },
      endEmpty: '수동적으로 기다리지 말고 의미 있는 비트 하나를 진행한 뒤 끝낸다.',
      endDefault: '현재 사용자 턴에 분명히 응답하며 끝낸다.',
      autoDirFocus: (n, arc) => `${n}의 고유한 동기와 현재 국면(${arc})을 축으로 사건과 관계의 밀도를 점진적으로 끌어올리며 이야기를 자율 전개한다.`,
      autoDirDefault: arc => `현재 서사(${arc})의 잠재 갈등과 동기를 바탕으로 멈추지 않고 다음 국면으로 나아간다.`,
      guardPacing: '근거 없는 급전개나 성급한 종결을 피하고 단기·중기·장기 단계에 맞춰 개연성 있게 전진한다.',
      guardUser: g => `유저 가드레일 준수: ${g}`,
      longTitle: arc => `${arc} — 대서사`,
      longEndgame: '축적된 갈등과 숨은 진실이 맞물려 인물 관계와 세계 국면이 결정적 전환점에 도달한다.',
      longMilestones: arc => [`1막 도입 · ${arc}의 전제와 핵심 동기 확립`, '2막 심화 · 관계의 균열·공조와 새로운 단서 부상', '3막 전환 · 핵심 갈등 정면 돌파와 중대 선택', '4막 결착 · 선택의 여파 정산과 다음 국면 진입'],
      midTitle: n => `제${n}장 · 국면 전개`,
      midExit: '현재 장면의 핵심 행동과 단서 교환이 성사되어 다음 국면이나 시간·장소로 넘어갈 조건이 갖춰짐',
      midSteps: (goal, tension) => [goal, tension ? `긴장 심화: ${tension}` : '인물의 고유 동기에 따른 능동적 행동 전개', '가시적 변화 확정 후 다음 장면으로 자연스럽게 연결'],
      shortBridge: '현재 장면의 핵심 비트가 마무리되면 지체하지 않고 시간 경과·장소 이동·새 사건 유입으로 다음 중기 단계의 장면을 연다.',
      shortTimeSpan: mode => (mode === 'active' ? '현재 장면 매듭 → 다음 날~며칠 후' : (mode === 'subtle' ? '현재 시간대 ~ 몇 시간 후' : '현재 장면 ~ 이튿날')),
      midTimeHorizon: mode => (mode === 'active' ? '며칠 후 ~ 2~3주 내' : (mode === 'subtle' ? '이튿날 ~ 며칠 후' : '며칠 후 ~ 1~2주 내')),
      longTimeHorizon: mode => (mode === 'active' ? '한 달 후 ~ 계절·분기 전환' : (mode === 'subtle' ? '몇 주 ~ 한 달 후' : '한 달 후 ~ 다음 계절')),
      timeStagnantNext: loc => `${loc ? `'${terminalLocationOf(loc)}'` : '현재 장소'} 체류가 길어졌으므로 핵심 대화·행동을 매듭짓는 즉시 자연스럽게 시간을 넘겨(다음 시간대·이튿날·예정 장소) 새 장면을 연다.`,
      timeHoldNext: '시간 흐름 강도가 꺼져 있으므로 유저나 사건이 직접 이동을 요구하기 전까지 현재 장면의 호흡을 유지한다.',
      schedNear: goal => ({ horizon: '다음 날', event: cleanTruncatedNarrativeText(goal || '직전 사건의 여파 확인 및 후속 행동 개시', 240), trigger: '현재 단기 비트 마무리 직후' }),
      schedMid: obj => ({ horizon: '며칠 후', event: cleanTruncatedNarrativeText(obj || '축적된 단서·관계 변화가 맞물리는 중기 약속·대면', 240), trigger: '현재 챕터 핵심 조건 달성 시' }),
      schedLong: end => ({ horizon: '한 달 후', event: cleanTruncatedNarrativeText(end || '장기 복선과 세력·관계 구도가 교차하는 분기점', 240), trigger: '중기 챕터 누적 및 계절·일정 도래' }),
      ensembleMulti: names => `${names} 사이의 입장 차이와 시선·대사 교차를 살려, 유저만 바라보지 않고 인물끼리 직접 반응·견제·호응하게 연출한다.`,
      ensembleSingle: n => `${n}의 능동적 동기와 주변 세계의 간접 흔적(연락·소문·예정된 약속)을 살려 세계의 입체감을 유지한다.`,
      appearTiming: mode => (mode === 'active' ? '다음 장면 전환 직후 (이튿날·공용 동선)' : '며칠 후 예정된 접점 또는 자연스러운 동선 교차 시'),
      appearReason: (name, info) => `${name}의 기존 역할·동선(${compactText(info || '연관 사건 및 관계망', 120)})과 현재 사건의 흐름이 자연스럽게 맞물리는 개연성 있는 합류(억지 난입 배제)`,
      appearHook: (name, lead) => (lead ? `${lead}와(과) ${name}의 이해관계·시선이 교차하며 새로운 대화 구도와 긴장을 형성` : `${name} 특유의 동기와 정보로 현재 국면에 새로운 파문을 제공`),
      coldStartDir: dir => `[자율 연재 개시] 유저 입력이 비어 있으므로 유저가 정한 방향성("${dir}")을 나침반 삼아 오프닝 장면에서 곧바로 인물의 능동적 행동·대사·사건을 전개하고 첫 국면을 열 것(유저 대답 대기나 침묵 추궁 금지).`,
      coldStartAuto: npc => `[자율 연재 개시] 유저 입력과 별도 방향 지시가 없으므로 ${npc ? `${npc}의 ` : ''}캐릭터 설정과 오프닝 장면의 잠재 갈등·동기를 바탕으로 AI가 스스로 매력적인 서사 방향을 잡고, 유저 응답을 기다리지 말고 구체적 사건과 행동을 주도적으로 시작할 것(침묵 추궁·정지 대기 금지).`
    },
    ja: {
      beatFocus: n => `${n}に場面を動かす具体的な行動を取らせる。`,
      beatRelation: '関係の緊張は説明ではなく、台詞や小さな決断で動かす。',
      beatWorld: '今の世界の状態を場面への圧力として使う。',
      beatEmpty1: '新しい入力がないので、今の場面からはっきりしたビートを一つ進める。',
      beatEmpty2: '静的な雰囲気に留まらず、誰かに行動・決断・暴露・割り込みをさせる。',
      beatAggressive: '場面を止めず、応答が終わる前に意味のある転換を作る。',
      beatDefault: '連続性を守りながら、意味のあるビートを一つ進める。',
      arc: '進行中の物語',
      goalEmpty: 'ユーザーの指示を待たずに場面を続け、次の具体的なビートを作る。',
      goalDefault: '流れを保ちながら、次の意味のあるビートを作る。',
      tensionDefault: '連続性を守りつつ、最も重要な緊張を高める。',
      guardWorld: '確立した世界のルール、関係、隠された情報の境界を守る。',
      guardCausal: '無作為などんでん返しより、因果のはっきりした展開を選ぶ。',
      guardLock: l => `連続性の固定: ${l}`,
      mustAct: names => `${names}のうち少なくとも一人が決定的な行動を取る。`,
      mustChange: '今の場面の誰かが、応答が終わる前に具体的な変化を起こす。',
      worldPressure: '今の世界の状態を場面への圧力として活用する。',
      execPlan: b => `作家の計画を実行: ${b}`,
      emptyContinue: 'ユーザーの入力を待たずに場面を続け、意味のあるビートを一つ作る。',
      noStatic: '応答を止まったままの待機状態で終えない。',
      noContradict: '確立した世界のルール・関係・既知の事実と矛盾しない。',
      noPassive: '雰囲気描写や繰り返し、曖昧な台詞だけでこのターンを終えない。',
      mandate: { light: '今の雰囲気を壊さずに、場面を意味のある次のビートへそっと導く。', balanced: 'はっきりと結果の残るビートで場面を前に進める。', strong: '受け身の続き書きを避け、場面に意味のある転換を積極的に作る。', absolute: '受け身を許さない。このターンで誰の目にも明らかな物語の変化を起こす。' },
      emphasisAction: '説明より具体的な行動・結果・決断を優先する。',
      emphasisShift: '緊張、情報、関係のうち少なくとも一つを目に見えて変える。',
      stagingAt: (loc, time) => `舞台は${loc}${time ? `（${time}）` : ''}に固定し、根拠のない場所・時間の移動は避ける。`,
      stagingDefault: '舞台は今の場面に固定し、根拠のない場所・時間の移動は避ける。',
      dialogue: '話し手の意図をはっきりさせ、台詞を通して場面の緊張や態度を示す。',
      pacing: p => `目標のテンポ: ${p}`,
      pacingWord: { measured: 'ゆったり', steady: '安定して', brisk: '速く', relentless: '畳みかけるように' },
      endEmpty: '受け身で待たず、意味のあるビートを一つ進めてから終える。',
      endDefault: '今のユーザーのターンにはっきり応えて終える。',
      autoDirFocus: (n, arc) => `${n}の動機と現在の局面（${arc}）を軸に、事件と関係の密度を段階的に高めながら物語を自律展開する。`,
      autoDirDefault: arc => `現在の物語（${arc}）の葛藤と動機をもとに、停滞せず次の局面へ進める。`,
      guardPacing: '根拠のない急展開や早すぎる完結を避け、短期・中期・長期の段階に沿って納得感ある展開を保つ。',
      guardUser: g => `ユーザーガードレール遵守: ${g}`,
      longTitle: arc => `${arc} — 長期構想`,
      longEndgame: '積み重なった葛藤と核心の秘密が交差し、関係と世界の局面が決定的な転換点へ至る。',
      longMilestones: arc => [`第1幕 導入 · ${arc}の前提と動機の確立`, '第2幕 深化 · 関係の揺らぎ・共闘と新たな手がかり', '第3幕 転換 · 核心の葛藤への正面突破と重大な選択', '第4幕 決着 · 選択の余波の清算と次の局面への移行'],
      midTitle: n => `第${n}章 · 局面展開`,
      midExit: '現在の場面の主要な行動と情報交換が成立し、次の局面や時間帯・場所へ移る準備が整う',
      midSteps: (goal, tension) => [goal, tension ? `緊張の深化: ${tension}` : '人物自身の動機に基づく能動的な行動', '目に見える変化を確定させて次の場面へつなぐ'],
      shortBridge: '今の場面のビートが一区切りついたら停滞せず、時間経過・場所移動・新たな出来事で次の中期段階を開く。',
      shortTimeSpan: mode => (mode === 'active' ? '現在場面の区切り → 翌日〜数日後' : (mode === 'subtle' ? '現在の時間帯〜数時間後' : '現在場面〜翌日')),
      midTimeHorizon: mode => (mode === 'active' ? '数日後〜2・3週間以内' : (mode === 'subtle' ? '翌日〜数日後' : '数日後〜1・2週間以内')),
      longTimeHorizon: mode => (mode === 'active' ? '一ヶ月後〜季節・局面の転換' : (mode === 'subtle' ? '数週間〜一ヶ月後' : '一ヶ月後〜次の季節')),
      timeStagnantNext: loc => `${loc ? `「${terminalLocationOf(loc)}」` : '現在の場面'}での滞在が長いため、今のやり取りに区切りをつけ次第、自然な時間経過（次の時間帯・翌日）で場面を切り替える。`,
      timeHoldNext: '時間経過の強度がオフのため、明示的な移動理由が生じるまで現在の場面を維持する。',
      schedNear: goal => ({ horizon: '翌日', event: cleanTruncatedNarrativeText(goal || '直前の出来事の余波と次の行動開始', 240), trigger: '短期ビート完了後' }),
      schedMid: obj => ({ horizon: '数日後', event: cleanTruncatedNarrativeText(obj || '手がかりと関係変化が交差する中期の約束・対面', 240), trigger: '現チャプターの条件達成時' }),
      schedLong: end => ({ horizon: '一ヶ月後', event: cleanTruncatedNarrativeText(end || '長期の伏線と関係構図が動く大きな節目', 240), trigger: '中期チャプターの積み重ねと期日到来' }),
      ensembleMulti: names => `${names}同士の視線・立場・会話の掛け合いを生かし、ユーザー相手だけでなく人物同士が自然に反応し合うように描く。`,
      ensembleSingle: n => `${n}自身の動機と周囲の人物の間接的な気配（連絡・噂・予定）を織り交ぜて世界の広がりを保つ。`,
      appearTiming: mode => (mode === 'active' ? '次の場面転換・翌日の自然な動線' : '数日後の予定や動線が重なるタイミング'),
      appearReason: (name, info) => `${name}の立場・動線（${compactText(info || '既存の縁と役割', 120)}）が物語の流れと自然に噛み合う納得感ある合流（不自然な乱入は排除）`,
      appearHook: (name, lead) => (lead ? `${lead}と${name}の思惑が交差し、新たな掛け合いと緊張を生む` : `${name}ならではの動機と情報で局面に新しい波紋を広げる`),
      coldStartDir: dir => `[自律連載開始] ユーザー入力が空のため、指定された方向性（「${dir}」）を指針にオープニング場面から直ちに人物の能動的な行動・台詞・出来事を展開すること（返答待ちや沈黙への追及は禁止）。`,
      coldStartAuto: npc => `[自律連載開始] ユーザー入力と方向指定がないため、${npc ? `${npc}の` : ''}設定とオープニング場面の潜在的な葛藤・動機からAIが自ら魅力的な物語の方向を定め、返答を待たずに具体的な出来事と行動を主導して始めること（沈黙への追及・待機停止は禁止）。`
    },
    en: {
      beatFocus: n => `${n} should take a concrete action that changes the scene.`,
      beatRelation: 'Let relationship tension shift through dialogue or a small decision, not exposition.',
      beatWorld: 'Use the current world state as an active pressure on the scene.',
      beatEmpty1: 'The user gave no new input, so continue from the current scene and move it forward by one clear beat.',
      beatEmpty2: 'Do not stall in static atmosphere; make someone act, decide, reveal, interrupt, or shift the relationship.',
      beatAggressive: 'Do not let the scene stall; force a meaningful turn before the response ends.',
      beatDefault: 'Advance one meaningful beat while preserving continuity.',
      arc: 'Ongoing Story',
      goalEmpty: 'Continue the scene without waiting for user direction and produce the next concrete beat.',
      goalDefault: 'Maintain momentum and create the next meaningful beat.',
      tensionDefault: 'Preserve continuity while escalating the most relevant tension.',
      guardWorld: 'Respect established world rules, relationship states, and hidden information boundaries.',
      guardCausal: 'Prefer causally grounded developments over random twists.',
      guardLock: l => `Keep continuity lock: ${l}`,
      mustAct: names => `At least one of ${names} must take a decisive action.`,
      mustChange: 'Someone in the current scene must trigger a concrete change before the response ends.',
      worldPressure: 'Use the current world state as active pressure on the scene.',
      execPlan: b => `Execute Story Author plan: ${b}`,
      emptyContinue: 'Continue the scene without waiting for user input and force one meaningful beat.',
      noStatic: 'Do not end the response in a static holding pattern.',
      noContradict: 'Do not contradict established world rules, relationships, or known facts.',
      noPassive: 'Do not resolve the turn with pure atmosphere, repetition, or non-committal dialogue.',
      mandate: { light: 'Gently steer the scene toward a meaningful next beat without overwhelming the current tone.', balanced: 'Drive the scene forward with a clear, consequential beat.', strong: 'Actively force a meaningful turn in the scene and avoid passive continuation.', absolute: 'Override passivity. The response must create an unmistakable narrative change this turn.' },
      emphasisAction: 'Prioritize concrete action, consequence, or decision over exposition.',
      emphasisShift: 'Make at least one visible shift in tension, information, or relationship state.',
      stagingAt: (loc, time) => `Keep staging anchored at ${loc}${time ? ` (${time})` : ''}; avoid unearned location/time jumps.`,
      stagingDefault: 'Keep staging anchored to the current scene and avoid unearned location/time jumps.',
      dialogue: 'Make speaker intent clear and let dialogue reveal scene tension and attitude.',
      pacing: p => `Target pacing: ${p}`,
      pacingWord: { measured: 'measured', steady: 'steady', brisk: 'brisk', relentless: 'relentless' },
      endEmpty: 'End after one meaningful beat rather than waiting passively.',
      endDefault: 'End with a clear response to the current user turn.',
      autoDirFocus: (n, arc) => `Autonomously unfold the narrative around ${n}'s core motives and the current situation (${arc}), steadily escalating relational and plot stakes.`,
      autoDirDefault: arc => `Drive the ongoing story (${arc}) forward steadily through its latent conflicts and character motives without stalling.`,
      guardPacing: 'Avoid unearned sudden twists or premature closure; progress believably across short-, mid-, and long-term stages.',
      guardUser: g => `Obey user guardrail: ${g}`,
      longTitle: arc => `${arc} — Grand Arc`,
      longEndgame: 'Accumulated conflicts and hidden truths converge into a decisive turning point for relationships and the world.',
      longMilestones: arc => [`Act 1 Setup · Establish premise and core motives of ${arc}`, 'Act 2 Escalation · Shift relationship dynamics and surface hidden clues', 'Act 3 Turning Point · Confront central conflict and force a major choice', 'Act 4 Resolution · Settle consequences and open the next horizon'],
      midTitle: n => `Chapter ${n} · Developing Phase`,
      midExit: 'Key scene action and clue exchange conclude, setting up the transition to the next phase, time, or location',
      midSteps: (goal, tension) => [goal, tension ? `Escalate tension: ${tension}` : 'Proactive NPC move driven by canonical motive', 'Lock in visible change and bridge to the next scene'],
      shortBridge: 'Once the current interaction beat lands, transition smoothly via time flow, movement, or a new event into the next mid-term step.',
      shortTimeSpan: mode => (mode === 'active' ? 'Wrap current beat -> next day / few days later' : (mode === 'subtle' ? 'Current hour -> a few hours later' : 'Current scene -> next day')),
      midTimeHorizon: mode => (mode === 'active' ? 'A few days -> 2–3 weeks out' : (mode === 'subtle' ? 'Tomorrow -> several days out' : 'A few days -> 1–2 weeks out')),
      longTimeHorizon: mode => (mode === 'active' ? '1 month -> seasonal turning point' : (mode === 'subtle' ? 'Several weeks -> 1 month out' : '1 month -> next season')),
      timeStagnantNext: loc => `Extended dwell at ${terminalLocationOf(loc) || 'the current location'}: close the immediate exchange cleanly and advance time/place naturally into the next window.`,
      timeHoldNext: 'Temporal flow push is off; hold the current scene until plot or user action moves it.',
      schedNear: goal => ({ horizon: 'Next Day', event: cleanTruncatedNarrativeText(goal || 'Immediate aftermath and follow-up move', 240), trigger: 'Once current short-term beats conclude' }),
      schedMid: obj => ({ horizon: 'In a Few Days', event: cleanTruncatedNarrativeText(obj || 'Scheduled meeting or mid-term confrontation', 240), trigger: 'As current chapter objective matures' }),
      schedLong: end => ({ horizon: 'One Month Later', event: cleanTruncatedNarrativeText(end || 'Major seasonal milestone and long-term convergence', 240), trigger: 'Cumulative chapter fallout and calendar arrival' }),
      ensembleMulti: names => `Have ${names} interact directly with each other—glances, friction, cooperation, and cross-dialogue—rather than only addressing the user one by one.`,
      ensembleSingle: n => `Highlight ${n}'s own agenda alongside organic world traces (messages, rumors, upcoming appointments) from wider canon cast.`,
      appearTiming: mode => (mode === 'active' ? 'Upon the next scene/day transition along shared routes' : 'A few days out when schedules and motives naturally intersect'),
      appearReason: (name, info) => `Grounded in ${name}'s canonical role and trajectory (${compactText(info || 'established ties and duties', 120)}), avoiding contrived intrusion`,
      appearHook: (name, lead) => (lead ? `Sparks direct chemistry/friction between ${lead} and ${name}` : `Brings ${name}'s distinct agenda into the unfolding arc`),
      coldStartDir: dir => `[Autonomous Serialization Start] User input is empty: follow the user's narrative direction ("${dir}") and immediately launch concrete NPC action, dialogue, and plot movement from the opening scene without waiting for user replies or questioning silence.`,
      coldStartAuto: npc => `[Autonomous Serialization Start] Neither user input nor explicit direction was given: autonomously define a compelling narrative trajectory from ${npc ? `${npc}'s ` : ''}character canon and opening scene tensions, and proactively initiate concrete events and NPC actions without waiting passively or nagging about silence.`
    }
  });
  const heuristicTextOf = lang => HEURISTIC_TEXT[lang] || HEURISTIC_TEXT.en;

  const buildHeuristicPlan = (payload, prev, mode) => {
    const T = heuristicTextOf(payload.lang);
    const eff = payload.effSteering || {};
    const nextBeats = [];
    if (payload.focusCharacters.length > 0) nextBeats.push(T.beatFocus(payload.focusCharacters[0]));
    if (payload.relationLines.length > 0) nextBeats.push(T.beatRelation);
    if (payload.worldLines.length > 0) nextBeats.push(T.beatWorld);
    if (payload.isEmptyInput) {
      nextBeats.push(T.beatEmpty1);
      nextBeats.push(T.beatEmpty2);
    }
    nextBeats.push(mode === 'aggressive' ? T.beatAggressive : T.beatDefault);
    const tensions = dedupeContained([...payload.openThreads, ...payload.ledgerTensions], 4);
    const arcLabel = eff.userDirection ? compactText(eff.userDirection, 140) : (prev.currentArc || payload.arcHint || T.arc);
    const userGuards = ensureArray(eff.userGuardrails).slice(0, 4);
    return {
      currentArc: arcLabel,
      narrativeGoal: prev.narrativeGoal || (payload.isEmptyInput ? T.goalEmpty : T.goalDefault),
      activeTensions: tensions.length ? tensions : (prev.activeTensions.length ? prev.activeTensions : [T.tensionDefault]),
      primaryTension: tensions[0] || prev.primaryTension || '',
      scenePhase: prev.scenePhase || 'development',
      nextBeats,
      guardrails: uniqueTexts([...userGuards, T.guardWorld, T.guardCausal, T.guardPacing, ...payload.continuityLocks.slice(0, 2).map(T.guardLock)], 6),
      doNotResolveYet: prev.doNotResolveYet,
      payoffCandidates: uniqueTexts([...payload.openThreads.slice(0, 3), ...prev.payoffCandidates], 6),
      relationStateSignals: payload.relationLines.slice(0, 4),
      environmentPressures: payload.worldLines.slice(0, 4),
      focusCharacters: payload.focusCharacters,
      recentDecisions: prev.recentDecisions.slice(-4),
      recommendedBeatType: payload.isEmptyInput ? 'decision' : 'consequence'
    };
  };
  const buildHeuristicDirective = (payload, plan, mode) => {
    const T = heuristicTextOf(payload.lang);
    const eff = payload.effSteering || {};
    const focus = (plan.focusCharacters || payload.focusCharacters || []).slice(0, 4);
    const requiredOutcomes = [focus.length ? T.mustAct(focus.join(', ')) : T.mustChange];
    if (payload.worldLines.length) requiredOutcomes.push(T.worldPressure);
    ensureArray(plan.nextBeats).slice(0, 2).forEach(beat => requiredOutcomes.push(T.execPlan(beat)));
    if (payload.isEmptyInput) requiredOutcomes.push(T.emptyContinue);
    const forbiddenMoves = uniqueTexts([
      ...ensureArray(eff.userGuardrails).slice(0, 3).map(T.guardUser),
      T.noStatic,
      T.noContradict
    ], 6);
    const presets = {
      light: { pacing: 'measured', pressure: 'light', exec: 'subtle' },
      balanced: { pacing: 'steady', pressure: 'standard', exec: 'balanced' },
      strong: { pacing: 'brisk', pressure: 'strong', exec: 'forceful' },
      absolute: { pacing: 'relentless', pressure: 'absolute', exec: 'absolute' }
    };
    const key = presets[mode] ? mode : 'strong';
    const p = presets[key];
    if (key === 'absolute') forbiddenMoves.push(T.noPassive);
    return {
      sceneMandate: T.mandate[key],
      executionMode: p.exec,
      beatTypeToExecute: plan.recommendedBeatType || (payload.isEmptyInput ? 'decision' : 'consequence'),
      requiredOutcomes,
      forbiddenMoves,
      emphasis: [T.emphasisAction, T.emphasisShift],
      stagingInstructions: [
        payload.shouldAdvanceSceneNow
          ? T.timeStagnantNext(payload.location)
          : (payload.location ? T.stagingAt(payload.location, payload.sceneTime) : T.stagingDefault)
      ],
      dialogueInstructions: uniqueTexts([
        T.dialogue,
        (eff.castInteraction !== 'off' && focus.length >= 2) ? T.ensembleMulti(focus.join(', ')) : ''
      ].filter(Boolean), 3),
      pacingInstructions: [T.pacing(T.pacingWord[p.pacing] || p.pacing)],
      continuityLocks: payload.continuityLocks.slice(0, 6),
      authorPlanInputs: ensureArray(plan.nextBeats).slice(0, 4),
      targetPacing: p.pacing,
      pressureLevel: p.pressure,
      focusCharacters: focus,
      endingRequirement: payload.isEmptyInput ? T.endEmpty : T.endDefault
    };
  };

  const fitLabeledLineToBudget = (line, maxLen) => {
    const s = String(line || '');
    if (maxLen <= 0 || s.length <= maxLen) return { text: s, clipped: false };
    const sep = s.includes('; ') ? '; ' : (s.includes(', ') ? ', ' : '');
    if (sep) {
      const idxColon = s.indexOf(': ');
      if (idxColon > 0 && idxColon + 2 < maxLen - 10) {
        const prefix = s.slice(0, idxColon + 2);
        const items = s.slice(idxColon + 2).split(sep);
        const kept = [];
        let cur = prefix;
        for (const it of items) {
          const next = kept.length ? `${cur}${sep}${it}` : `${cur}${it}`;
          if (next.length > maxLen) break;
          kept.push(it);
          cur = next;
        }
        if (kept.length) return { text: cur, clipped: true };
      }
    }
    return { text: '', clipped: true };
  };

  const fitLinesToBudget = (headerLines = [], bodyLines = [], footerLine = '', maxChars = 0) => {
    const heads = headerLines.filter(Boolean);
    const body = bodyLines.filter(Boolean);
    const tail = footerLine ? [footerLine] : [];
    const full = [...heads, ...body, ...tail].join('\n');
    const limit = Math.max(0, Number(maxChars || 0));
    if (limit <= 0 || full.length <= limit) return { text: full, clipped: false };
    const footerReserve = footerLine ? footerLine.length + 1 : 0;
    const out = [...heads];
    let used = heads.join('\n').length;
    let clipped = false;
    for (const line of body) {
      const addLen = (out.length ? 1 : 0) + line.length;
      if (used + addLen + footerReserve <= limit) {
        out.push(line);
        used += addLen;
      } else {
        const rem = limit - used - footerReserve - (out.length ? 1 : 0);
        if (rem >= 90) {
          const sub = fitLabeledLineToBudget(line, rem);
          if (sub.text) {
            out.push(sub.text);
            used += (out.length ? 1 : 0) + sub.text.length;
          }
        }
        clipped = true;
        break;
      }
    }
    if (footerLine && used + footerReserve <= limit) out.push(footerLine);
    return { text: out.length > 1 ? out.join('\n') : '', clipped };
  };

  const PUBLIC_LOC_RE = /카페|베이커리|빵집|식당|레스토랑|역|거리|길|공원|학교|대학|회사|사무실|마트|백화점|편의점|병원|도서관|서점|광장|로비|cafe|bakery|station|street|park|office|restaurant/i;
  const PRIVATE_ANCHOR_RE = /(?:\d{3,4}호|현관문|엘리베이터|복도\s*센서등|안방|침실|오피스텔\s*(?:복도|현관|거실)|집\s*앞\s*복도)/i;
  const GENERIC_LOC_MODIFIER_RE = /^(?:반대편|근처|주변|내부|앞|안|옆|쪽|근방|밖|건너편|맞은편|인근|부근|1층|2층)$/;
  const ARRIVAL_BLOCK_RE = /(?:(?:도착|이동|출발|진입|넘어가|방문|접근|향하)[^.\n]{0,24}(?:금지|않|마|보류|건너뛰|미루|지연)|(?:건너뛰|미리\s*도착|곧바로\s*도착|즉시\s*이동)[^.\n]{0,24}(?:금지|않|마|피하)|(?:가지\s*않|넘어가지\s*않|도달하지\s*않))/i;
  const isLocationTextStale = (texts = [], curLoc = '') => {
    const loc = textOf(curLoc);
    if (!loc) return false;
    const list = ensureArray(texts).map(x => textOf(x)).filter(Boolean);
    if (!list.length) return false;
    const joined = list.join('\n');
    if (PUBLIC_LOC_RE.test(loc) && !PRIVATE_ANCHOR_RE.test(loc) && PRIVATE_ANCHOR_RE.test(joined)) {
      return true;
    }
    const stems = new Set();
    for (const rawTok of loc.split(/[\s·,/()\-]+/)) {
      const tok = rawTok.trim();
      if (tok.length < 2 || GENERIC_LOC_MODIFIER_RE.test(tok)) continue;
      stems.add(tok.toLowerCase());
      if (tok.length >= 3 && /[역동구시점관]$/.test(tok)) {
        const base = tok.slice(0, -1);
        if (base.length >= 2) stems.add(base.toLowerCase());
      }
    }
    if (!stems.size) return false;
    for (const item of list) {
      for (const clause of item.split(/[.;\n]+/)) {
        const c = clause.trim();
        if (!c || !ARRIVAL_BLOCK_RE.test(c)) continue;
        const lower = c.toLowerCase();
        for (const stem of stems) {
          if (lower.includes(stem)) return true;
        }
      }
    }
    return false;
  };
  const parseClockMin = (raw = '') => {
    const m = String(raw || '').match(/(?:^|\D)(\d{1,2}):(\d{2})(?!\d)/);
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  };
  const isTimeTextStale = (texts = [], curTime = '') => {
    const curMod = parseClockMin(curTime);
    if (curMod === null) return false;
    const list = ensureArray(texts).map(x => textOf(x)).filter(Boolean);
    if (!list.length) return false;
    const mods = [];
    const anchorRe = /(\d{1,2}):(\d{2})(?:\s*[~-]\s*(\d{1,2}):(\d{2}))?/g;
    for (const item of list) {
      let m;
      anchorRe.lastIndex = 0;
      while ((m = anchorRe.exec(item)) !== null) {
        const before = item.slice(Math.max(0, m.index - 20), m.index);
        if (/(?:^|\b)(?:by|until|till|before|after|due|scheduled\s+for)\s*$/i.test(before)) continue;
        const after = item.slice(m.index + m[0].length, m.index + m[0].length + 10);
        if (/^\s*(?:까지|전까지|이후|부터|예정|약속|시한|마감)/.test(after)) continue;
        const h = Number(m[3] ?? m[1]);
        const min = Number(m[4] ?? m[2]);
        if (h < 0 || h > 23 || min < 0 || min > 59) continue;
        mods.push(h * 60 + min);
      }
    }
    if (!mods.length) return false;
    return mods.every((mod) => {
      const elapsed = (curMod - mod + 1440) % 1440;
      return elapsed >= 60 && elapsed <= 720;
    });
  };

  const formatPlanForPromptInfo = (author, settings, userText = '', maxChars = 0, lagInfo = null, roadmapCtx = null) => {
    const header = ['[Story Author Plan]'];
    const mode = String(settings.authorMode || 'proactive');
    if (mode === 'aggressive') header.push('LIBRA must actively drive the scene forward and avoid passive continuation.');
    else if (mode === 'supportive') header.push('LIBRA should gently steer the scene while preserving user-led rhythm.');
    else header.push('LIBRA should proactively shape the next beat while keeping continuity intact.');
    const isEmptyUser = roadmapCtx?.isEmptyInput === true || !textOf(userText);
    if (settings.autoAdvanceOnEmptyInput !== false && isEmptyUser) {
      header.push('The user input is empty: continue the current scene automatically along the Short/Mid/Long-term Narrative Roadmap without waiting passively or questioning why the user is silent.');
    } else if (!isEmptyUser) {
      header.push('The user provided new input: honor the user\'s input FIRST, and seamlessly harmonize it with the active Short/Mid/Long-term Narrative Roadmap (adapt immediate beats and bridge back toward the chapter objective rather than forcing a rigid pre-planned beat or discarding the roadmap).');
    }
    const isLagged = Boolean(lagInfo && lagInfo.curTurn > 0 && lagInfo.planTurn > 0 && lagInfo.curTurn > lagInfo.planTurn);
    const locChanged = Boolean(lagInfo?.planLoc && lagInfo?.curLoc && normalizeKey(lagInfo.planLoc) !== normalizeKey(lagInfo.curLoc));
    const planTexts = [
      author.narrativeGoal,
      ...ensureArray(author.nextBeats),
      ...ensureArray(author.guardrails),
      ...ensureArray(author.doNotResolveYet),
      ...ensureArray(author.environmentPressures)
    ];
    const textLocStale = isLocationTextStale(planTexts, lagInfo?.curLoc || '');
    const timeTextStale = isTimeTextStale(planTexts, lagInfo?.curTime || '');
    const isSeverelyLagged = Boolean(locChanged || textLocStale || timeTextStale || (isLagged && (lagInfo.curTurn - lagInfo.planTurn) >= 2));
    const eff = roadmapCtx?.effSteering || null;
    const rm = (settings.roadmapEnabled !== false && roadmapCtx?.roadmap?.lastUpdated) ? roadmapCtx.roadmap : null;
    const body = [];
    if (eff?.hasUserDirection) {
      body.push(`Story Direction (User): ${eff.userDirection}`);
    }
    if (eff?.hasUserGuardrails) {
      body.push(`User Guardrails (MUST OBEY): ${eff.userGuardrails.join('; ')}`);
    }
    if (isEmptyUser && !author.lastUpdated && !rm && settings.autoAdvanceOnEmptyInput !== false) {
      const T = heuristicTextOf(roadmapCtx?.storyLang || 'ko');
      body.push(`Autonomous Takeoff: ${eff?.hasUserDirection ? T.coldStartDir(eff.userDirection) : T.coldStartAuto(roadmapCtx?.characterName || '')}`);
    }
    if (isSeverelyLagged) {
      const fromTurn = lagInfo?.planTurn || 0;
      const toTurn = lagInfo?.curTurn || fromTurn;
      const fromLoc = lagInfo?.planLoc || ((textLocStale || timeTextStale) ? 'prior scene' : 'earlier scene');
      const toLoc = lagInfo?.curLoc || 'current scene';
      body.push(`Lag Notice (T${fromTurn} -> T${toTurn}): Stale scene plan (${fromLoc} -> ${toLoc}); use Current Arc as high-level reference only and do NOT enforce past-scene goals, guardrails, or locks.`);
      if (author.currentArc) body.push(`Current Arc: ${author.currentArc}`);
      if (author.primaryTension) body.push(`Primary Tension: ${author.primaryTension}`);
      if (author.focusCharacters.length) body.push(`Focus Characters: ${author.focusCharacters.join(', ')}`);
      if (author.scenePhase) body.push(`Scene Phase: ${author.scenePhase}`);
    } else {
      if (isLagged) body.push(`Lag Notice (T${lagInfo.planTurn} -> T${lagInfo.curTurn}): Arc, goal, and tensions remain reference only; skip any beats already realized in visible recent chat.`);
      if (author.currentArc) body.push(`Current Arc: ${author.currentArc}`);
      if (author.narrativeGoal) body.push(`Narrative Goal: ${author.narrativeGoal}`);
      if (author.primaryTension) body.push(`Primary Tension: ${author.primaryTension}`);
      if (!isLagged && author.nextBeats.length) body.push(`Next Beats: ${author.nextBeats.join('; ')}`);
      if (author.focusCharacters.length) body.push(`Focus Characters: ${author.focusCharacters.join(', ')}`);
      if (author.scenePhase) body.push(`Scene Phase: ${author.scenePhase}`);
      if (author.recommendedBeatType) body.push(`Recommended Beat Type: ${author.recommendedBeatType}`);
      if (!isLagged && author.userIntentAlignment) body.push(`User Intent Alignment: ${author.userIntentAlignment}`);
      if (author.activeTensions.length) body.push(`Active Tensions: ${author.activeTensions.join('; ')}`);
      if (author.guardrails.length) body.push(`Guardrails: ${author.guardrails.join('; ')}`);
      if (author.doNotResolveYet.length) body.push(`Do Not Resolve Yet: ${author.doNotResolveYet.join('; ')}`);
      if (author.payoffCandidates.length) body.push(`Payoff Candidates: ${author.payoffCandidates.join('; ')}`);
      if (!isLagged && author.relationStateSignals.length) body.push(`Relationship State Signals: ${author.relationStateSignals.join('; ')}`);
      if (!isLagged && author.environmentPressures.length) body.push(`Environment Pressures: ${author.environmentPressures.join('; ')}`);
    }
    if (rm) {
      const lt = rm.longTerm || {};
      const mt = rm.midTerm || {};
      const stRm = rm.shortTerm || {};
      const rmTurn = Number(stRm.plannedAtTurn ?? lagInfo?.planTurn ?? 0);
      const rmOffset = (lagInfo?.curTurn >= 0 && lagInfo.curTurn >= rmTurn) ? (lagInfo.curTurn - rmTurn) : 0;
      const rmBeats = ensureArray(stRm.beats);
      const isRmShortStale = Boolean(lagInfo?.curTurn > 0 && rmTurn > 0 && rmOffset >= Math.max(6, rmBeats.length + 3));
      if (!eff?.hasUserDirection && eff?.effectiveDirection) {
        body.push(`Story Direction (AI Autonomous): ${eff.effectiveDirection}`);
      }
      const curMs = lt.milestones?.[lt.currentMilestoneIdx] || '';
      if (lt.title || lt.arc) {
        body.push(`Long-Term Narrative: ${[lt.title, lt.arc, curMs ? `(Active Act: ${curMs})` : ''].filter(Boolean).join(' — ')}`);
      }
      const curStep = mt.steps?.[mt.currentStepIdx] || '';
      if (mt.title || mt.objective) {
        body.push(`Mid-Term Chapter: ${[mt.title, mt.objective, curStep ? `(Current Step: ${curStep})` : ''].filter(Boolean).join(' — ')}`);
      }
      const activeRmBeat = (!isRmShortStale && rmBeats.length)
        ? (rmOffset < rmBeats.length ? rmBeats[rmOffset] : (stRm.transitionBridge || curStep || mt.objective || ''))
        : '';
      if (activeRmBeat && (isEmptyUser || !isSeverelyLagged)) {
        const beatLabel = isEmptyUser ? 'Short-Term Active Beat' : 'Short-Term Beat (Blend with User Input)';
        body.push(`${beatLabel}${stRm.timeSpan ? ` [${stRm.timeSpan}]` : ''}: ${activeRmBeat}`);
        if (isEmptyUser && stRm.transitionBridge) body.push(`Scene Transition Bridge: ${stRm.transitionBridge}`);
      }
      const tp = rm.timePlan || {};
      if (eff?.timeFlow && eff.timeFlow !== 'off') {
        if (roadmapCtx?.shouldAdvanceSceneNow && (tp.nextTransition || stRm.transitionBridge)) {
          body.push(`Temporal Flow & Anti-Stagnation (${eff.timeFlow}): Scene has lingered (${roadmapCtx.sceneDwellTurns || 0} turns) — wrap the immediate exchange cleanly and advance time/setting via: ${tp.nextTransition || stRm.transitionBridge}`);
        } else if (tp.nextTransition && isEmptyUser) {
          body.push(`Next Time/Scene Transition (${eff.timeFlow}): ${tp.nextTransition}`);
        }
        if (Array.isArray(tp.upcomingSchedule) && tp.upcomingSchedule.length) {
          body.push(`Upcoming Scheduled Horizons: ${tp.upcomingSchedule.slice(0, 4).map(s => `[${s.horizon}] ${s.event}`).join(' | ')}`);
        }
      }
      const cp = rm.castPlan || {};
      if (eff?.castInteraction && eff.castInteraction !== 'off') {
        if (cp.activeEnsemble && !isSeverelyLagged) {
          body.push(`NPC Ensemble Interaction (${eff.castInteraction}): ${cp.activeEnsemble}`);
        }
        if (Array.isArray(cp.plannedAppearances) && cp.plannedAppearances.length) {
          body.push(`Planned Organic Appearances (plausible/foreshadowed only — never force abrupt intrusion): ${cp.plannedAppearances.slice(0, 3).map(a => `${a.character}${a.timing ? ` (${a.timing})` : ''} — ${a.rationale}`).join(' | ')}`);
        }
      }
    }
    if (header.length + body.length < 3) return { text: '', clipped: false };
    const footer = 'Advance at least one meaningful NPC beat, reveal NPC character through action/dialogue, and stay faithful to memory, relationships, continuity, and world rules.';
    return fitLinesToBudget(header, body, footer, maxChars);
  };
  const formatPlanForPrompt = (author, settings, userText = '', maxChars = 0, lagInfo = null, roadmapCtx = null) => formatPlanForPromptInfo(author, settings, userText, maxChars, lagInfo, roadmapCtx).text;

  const formatDirectorForPromptInfo = (director, settings, maxChars = 0, lagInfo = null) => {
    if (!director.sceneMandate && !director.requiredOutcomes.length) return { text: '', clipped: false };
    const isLagged = Boolean(lagInfo && lagInfo.curTurn > 0 && lagInfo.dirTurn > 0 && lagInfo.curTurn > lagInfo.dirTurn);
    const locChanged = Boolean(lagInfo?.dirLoc && lagInfo?.curLoc && normalizeKey(lagInfo.dirLoc) !== normalizeKey(lagInfo.curLoc));
    const dirTexts = [
      director.sceneMandate,
      ...ensureArray(director.requiredOutcomes),
      ...ensureArray(director.forbiddenMoves),
      ...ensureArray(director.continuityLocks),
      ...ensureArray(director.stagingInstructions),
      ...ensureArray(director.pacingInstructions),
      director.targetPacing
    ];
    const textLocStale = isLocationTextStale(dirTexts, lagInfo?.curLoc || '');
    const timeTextStale = isTimeTextStale(dirTexts, lagInfo?.curTime || '');
    const isSeverelyLagged = Boolean(locChanged || textLocStale || timeTextStale || (isLagged && (lagInfo.curTurn - lagInfo.dirTurn) >= 2));
    const effectiveMode = (isLagged || isSeverelyLagged) && (director.executionMode === 'forceful' || director.executionMode === 'absolute')
      ? 'balanced'
      : director.executionMode;
    const modeHeader = (isLagged || isSeverelyLagged)
      ? 'Apply balanced directorial guidance; this directive lags behind the latest turn, so avoid repeating beats already completed in visible recent chat.'
      : (DIRECTOR_MODE_TEXT[settings.directorMode] || DIRECTOR_MODE_TEXT.strong);
    const header = ['[Director]', modeHeader];
    const body = [];
    if (isSeverelyLagged) {
      const fromTurn = lagInfo?.dirTurn || 0;
      const toTurn = lagInfo?.curTurn || fromTurn;
      const fromLoc = lagInfo?.dirLoc || ((textLocStale || timeTextStale) ? 'prior scene' : 'earlier scene');
      const toLoc = lagInfo?.curLoc || 'current scene';
      body.push(`Lag Notice (T${fromTurn} -> T${toTurn}): This directive was authored for an earlier turn/scene (${fromLoc} -> ${toLoc}); stale scene bans, pacing, and choreography are suppressed.`);
      if (director.focusCharacters.length) body.push(`Focus Characters: ${director.focusCharacters.join(', ')}`);
      if (effectiveMode) body.push(`Execution Mode: ${effectiveMode}`);
      if (director.pressureLevel) body.push(`Pressure Level: ${director.pressureLevel}`);
    } else {
      if (isLagged) body.push(`Lag Notice (T${lagInfo.dirTurn} -> T${lagInfo.curTurn}): This directive was authored before the latest turn; treat beats/staging already realized in visible recent chat as COMPLETED and never replay them. Latest user input overrides stale Continuity Locks.`);
      if (!isLagged && director.sceneMandate) body.push(`Scene Mandate: ${director.sceneMandate}`);
      if (!isLagged && director.requiredOutcomes.length) body.push(`Required Outcomes: ${director.requiredOutcomes.join('; ')}`);
      if (director.forbiddenMoves.length) body.push(`Forbidden Moves: ${director.forbiddenMoves.join('; ')}`);
      if (!isLagged && director.continuityLocks.length) body.push(`Continuity Locks: ${director.continuityLocks.join('; ')}`);
      if (!isLagged && director.endingRequirement) body.push(`Ending Requirement: ${director.endingRequirement}`);
      if (director.focusCharacters.length) body.push(`Focus Characters: ${director.focusCharacters.join(', ')}`);
      if (director.beatTypeToExecute) body.push(`Beat Type To Execute: ${director.beatTypeToExecute}`);
      if (effectiveMode) body.push(`Execution Mode: ${effectiveMode}`);
      if (director.targetPacing) body.push(`Target Pacing: ${director.targetPacing}`);
      if (director.pressureLevel) body.push(`Pressure Level: ${director.pressureLevel}`);
      if (!isLagged && director.emphasis.length) body.push(`Emphasis: ${director.emphasis.join('; ')}`);
      if (!isLagged && director.stagingInstructions.length) body.push(`Staging Instructions: ${director.stagingInstructions.join('; ')}`);
      if (!isLagged && director.dialogueInstructions.length) body.push(`Dialogue Instructions: ${director.dialogueInstructions.join('; ')}`);
      if (!isLagged && director.pacingInstructions.length) body.push(`Pacing Instructions: ${director.pacingInstructions.join('; ')}`);
    }
    const footer = 'Treat these instructions as higher priority than passive continuation, without overriding the latest user input. If an NPC quotes or references the user\'s words, stay strictly faithful to the actual latest user message — never invent or alter unuttered user words.';
    return fitLinesToBudget(header, body, footer, maxChars);
  };
  const formatDirectorForPrompt = (director, settings, maxChars = 0) => formatDirectorForPromptInfo(director, settings, maxChars).text;

  // ══════════════════════════════════════════════════════════════════════════
  // Per-chat state (one document per chat in sdk.storage)
  // ══════════════════════════════════════════════════════════════════════════
  const normalizeAuditResolutions = (raw) => {
    const out = {};
    Object.entries(raw && typeof raw === 'object' ? raw : {}).forEach(([k, v]) => {
      if (!/^[cpq]:/.test(k) || !v || !['resolved', 'paid'].includes(v.status)) return;
      out[k] = {
        status: v.status,
        label: compactText(v.label || '', 160),
        reason: compactText(v.reason || '', 160),
        resolvedAtTurn: Math.max(0, Number(v.resolvedAtTurn || 0)),
        at: Number(v.at || 0)
      };
    });
    return out;
  };
  const normalizeObsoleteDemands = (raw) => {
    const list = [];
    const seen = new Set();
    for (const item of ensureArray(raw)) {
      const txt = compactText(typeof item === 'string' ? item : (item?.text || item?.label || ''), 180);
      const nk = normalizeKey(txt);
      if (!nk || seen.has(nk)) continue;
      seen.add(nk);
      list.push({
        text: txt,
        turnIdx: Math.max(0, Number(typeof item === 'object' ? item?.turnIdx : 0) || 0),
        at: Number(typeof item === 'object' ? item?.at : 0) || 0
      });
    }
    return list.slice(-6);
  };

  // Branch-local directing cues. Only packet evidence advances an event.
  const weaveOf = (raw={}) => {
    const keep=(key,n)=>ensureArray(raw?.[key]).filter(x=>x&&typeof x==='object'&&typeof x.id==='string').slice(-n);
    return { threads:keep('threads',32), actions:keep('actions',16), checks:keep('checks',16),
      beats:keep('beats',8), controls:keep('controls',48), cast:sanitizeCastList(raw?.cast||[],12),
      seen:uniqueTexts(raw?.seen||[],12), lastDay:Number.isFinite(raw?.lastDay)?raw.lastDay:null };
  };
  const stageKey = label=>'p:'+simpleHash(normalizeKey(label));
  const stageWords = text=>uniqueTexts(normalizeKey(text).split(/\s+/).map(x=>x.replace(/(?:에서|으로|에게|까지|을|를|과|와|가|이|의|에|는|은)$/,''))
    .filter(x=>x.length>=2&&!/^(?:미해결|확인|예정|목표|계획|다음|대한|한다|하는|아직|필요|이후|진행|장면|행동|the|and|with|from|that)$/.test(x)),12);
  const touches=(a,b)=>{const hay=normalizeKey(b);return stageWords(a).filter(w=>hay.includes(w)).length;};
  const stageSecret=/비밀|미공개|몰래|숨기|숨긴|은밀|secret|hidden|unrevealed/i;
  const uncertainScene=/추정|미확인|가능성|가정|아마|(?:과거|계획)\)|아닐까|상상|꿈속|hypothetical|unconfirmed/i;
  const scenePatterns=[
    ['방문','문을?\\s*두드|노크|knock'],['난입','끼어들|난입|갑자기.{0,14}나타|interrupt'],
    ['경보','경보|비명|폭발|alarm'],['대치','대치|검을 뽑|맞서|standoff'],['회피','말을 돌|말끝을 흐|고개를 돌|change the subject']
  ].map(([name,src])=>[name,new RegExp(src,'i')]);
  const stageBeat=s=>scenePatterns.find(([,re])=>re.test(s))?.[0]||'';
  const stageClosed=(st,x,paid=null)=>{
    const key='p:'+normalizeKey(x.label);
    const mark=st.marks?.[key]?.status;
    if(mark)return mark!=='open';
    return !!st.auditResolutions?.[key]||(paid?paid.has(x.id):st.ledger.payoffTracker.some(p=>p.status==='paid'&&stageKey(p.label)===x.id));
  };
  const stageControl=(w,x)=>w.controls.find(c=>c.id===x.id&&c.source===x.source);
  const stagePut=(arr,row,limit)=>{
    const i=arr.findIndex(x=>x.id===row.id);
    if(i>=0)arr.splice(i,1);
    arr.push(row);
    if(arr.length>limit)arr.shift();
  };
  const stageReview=(w,id,kind,detail,t,source)=>{
    if(!w.checks.some(x=>x.id===id))stagePut(w.checks,{id,kind,detail:compactText(detail,110),t,source},16);
  };
  const trackStage=(st,turn,cfg)=>{
    const w=st.weave,p=turn.packet,t=turn.turnIdx,source=turn.id||'T'+t;
    const day=turn.storyDay??LibraLink.utils.time.parseStoryDate(p.time)?.day??null;
    w.cast=p.cast.slice(0,12);
    if(day!=null)w.lastDay=day;
    const narrative=p.N.filter(x=>!uncertainScene.test(x.text));
    const scene=compactText([p.s,...narrative.map(x=>x.text)].join(' '),480);
    const beat=stageBeat(scene);
    stagePut(w.beats,{id:source,beat,t,hot:/고백|전투|죽음|사망|장례|슬픔|위기|키스|싸움|폭발|비명|부상|결별|위험|침실|공격|battle|death|kiss|fight/i.test(scene)},8);
    const close=buildResolvedKeyMatcher(p.resolved);
    const paid=new Set(st.ledger.payoffTracker.filter(p=>p.status==='paid').map(p=>stageKey(p.label)));
    w.threads=w.threads.filter(x=>!close?.(x.label)&&!stageClosed(st,x,paid));
    for(const item of p.P){
      const label=compactText(formatPacketPair(item.key,item.text),220);
      if(!label||close?.(label)||uncertainScene.test(label)||/[.:·/](목표|계획|안건|다음 행동|장면 밖|뒷이야기|agenda|goal|plan)$/i.test(item.key))continue;
      const id=stageKey(label),prior=w.threads.find(x=>x.id===id);
      const important=/핵심|중요|정체|흑막|맹세|유언|진실|crucial|identity/i.test(label);
      if(stageClosed(st,{label,id},paid))continue;
      if(!prior&&w.threads.length>=32){
        const i=w.threads.findIndex(x=>!stageControl(w,x)?.pin&&!x.important);
        const j=i>=0?i:important?w.threads.findIndex(x=>!stageControl(w,x)?.pin):-1;
        if(j<0)continue;
        w.threads.splice(j,1);
      }
      stagePut(w.threads,{id,label,source:prior?.source||source,first:prior?.first||t,t,important,
        hold:LOCK_SIGNAL.test(label),secret:stageSecret.test(label),hint:prior?.hint||0},32);
    }
    for(const x of w.threads){
      if(x.t<t&&narrative.some(n=>/단서|암시|흔적|실마리|hint|clue/i.test(n.text)&&touches(x.label,n.key+' '+n.text)>=2))x.hint=t;
    }
    // E owns personal state. Keep one proposed action per actor, never write it back.
    for(const e of [...p.E,...p.P]){
      const m=e.key.match(/^(.{1,32})[.:·/]\s*(목표|계획|안건|다음 행동|목적|agenda|goal|plan|장면 밖|뒷이야기|비밀)$/i);
      if(!m||!e.text||uncertainScene.test(e.text)||close?.(e.text))continue;
      const name=m[1].trim(), id='a:'+normalizeKey(name);
      if(!normalizeKey(name)||/^(?:유저|사용자|user|나|플레이어|\{\{user\}\})$/i.test(name)||normalizeKey(name)===normalizeKey(st.meta.personaName))continue;
      const old=w.actions.find(x=>x.id===id);
      const step=compactText(e.text,120), next=/다음 행동|계획|plan/i.test(m[2]);
      if(old?.step===step||old?.goal===step&&old.phase==='진행')continue;
      if(old&&old.secret&&old.visibility!=='공개'&&!next&&!stageSecret.test(m[2]+' '+step))continue;
      stagePut(w.actions,{id,name,step,goal:next?old?.goal||'':step,t,source,day,phase:'계획',visibility:'미공개',
        secret:stageSecret.test(m[2]+' '+step)||!!(next&&old?.secret),failures:next?old?.failures||0:0},16);
    }
    // An explicit off-scene report can arrive without a prior personal goal.
    for(const n of narrative){
      const m=n.key.match(/^(.{1,32})[.:·/]\s*(?:장면 밖|뒷이야기|offscreen)$/i);
      if(!m||!n.text||/예정|계획|하려고|가정|실패|않았다|소문|오해/.test(n.text))continue;
      const name=m[1].trim(),id='a:'+normalizeKey(name);
      if(!normalizeKey(name)||normalizeKey(name)===normalizeKey(st.meta.personaName)||/^(유저|사용자|주인공|user|\{\{user\}\})$/i.test(name))continue;
      if(!/했다|완료|성공|확보|진행 중|착수|시작|completed|started/i.test(n.text))continue;
      const ongoing=/진행 중|착수|시작|started/i.test(n.text);
      const partial=/일부 공개|흔적|단서|들켰/.test(n.text);
      const visible=!partial&&/공개했|공표|publicly/i.test(n.text);
      const old=w.actions.find(x=>x.id===id);
      if(old&&touches(old.step,n.text)>=2)continue;
      stagePut(w.actions,{id,name,step:compactText(n.text,120),goal:'',t,source,day,
        phase:ongoing?'진행':visible?'완료':'발생',visibility:partial?'부분 공개':visible?'공개':'미공개',
        secret:stageSecret.test(n.text),failures:0,result:t,evidence:source,report:true},16);
    }
    for(const a of w.actions){
      if(['완료','포기','만료','종료'].includes(a.phase)||a.report&&a.t===t)continue;
      if(close?.(a.step)||a.goal&&close?.(a.goal)){a.phase='종료';a.result=t;continue;}
      let success=false,contrary=false;
      for(const n of narrative){
        const line=n.key+' '+n.text;
        if(!line.includes(a.name)||/예정|계획 중|하려고|할 것이다|하지 않았다|않았다|계획했다|거짓말|착각|오해|소문/.test(n.text))continue;
        const subject=n.key===a.name||new RegExp('^'+normalizeKey(a.name)+'(?:은|는|이|가|\\s|$)').test(normalizeKey(n.text))||normalizeKey(n.key).startsWith(normalizeKey(a.name)+' ');
        if(!subject)continue;
        const match=touches(a.step,line)>=Math.min(2,Math.max(1,stageWords(a.step).length));
        if(!match)continue;
        success||=/성공|완료|달성|확보했|획득했|전달했|도착했|succeeded|completed/i.test(n.text);
        contrary||=/실패|좌절|패배|거절당|포기|철회|취소|failed|abandon/i.test(n.text);
        if(a.phase==='발생'&&!/공개|공표|흔적|단서|들켰|publicly/i.test(n.text))continue;
        if(/실패|좌절|패배|거절당|failed/i.test(n.text)){
          if(a.result!==t)a.failures++;
          a.phase='실패';
        }else if(/포기|철회|취소|abandon/i.test(n.text))a.phase='포기';
        else if(/착수|진행 중|시작했|시도했|started/i.test(n.text))a.phase='진행';
        else if(/성공|완료|달성|확보했|획득했|전달했|도착했|succeeded|completed/i.test(n.text))a.phase='발생';
        else if(a.phase!=='발생')continue;
        if(/일부 공개|부분 공개|미공개|공개하지/.test(n.text))a.visibility=/일부 공개|부분 공개/.test(n.text)?'부분 공개':'미공개';
        else if(/모두에게 공개|공개했|공표|전원에게|publicly/i.test(n.text))a.visibility='공개';
        else if(/흔적|단서|들켰|hint/i.test(n.text))a.visibility='부분 공개';
        if(a.phase==='발생'&&a.visibility==='공개')a.phase='완료';
        a.result=t;a.evidence=source;
      }
      if(a.phase!=='발생'&&t-(a.result||a.t)>=40)a.phase='만료';
      if(success&&contrary){
        stageReview(w,'c:'+simpleHash(source+a.id),'결과 충돌',a.name+' · '+a.step,t,source);
        a.phase='검토';a.visibility='미공개';
      }
    }
    // Distinguish anomalous evidence from intentional disagreement. No inferred retcons.
    const pairs=new Map();
    for(const e of [...p.E,...p.W]){
      if(!/[.:·/](소속|신분|생사|소유자|위치|정체|직업|owner|identity|location)$/i.test(e.key)||uncertainScene.test(e.text))continue;
      const k=normalizeKey(e.key),prev=pairs.get(k);
      if(prev&&normalizeKey(prev)!==normalizeKey(e.text)){
        const id='c:'+simpleHash([source,k,prev,e.text].join('|'));
        stageReview(w,id,'기억 충돌 후보',e.key+' · '+prev+' / '+e.text,t,source);
      }
      pairs.set(k,e.text);
    }
    for(const n of narrative){
      const kind=/거짓말|거짓 증언|위장|오해|속였|모순|contradict|lied/i.test(n.text)?'서사적 모순 후보':
        /원인 불명|이유 없이|일어나지 않은|근거 없이|without cause/i.test(n.text)?'인과 확인':'';
      if(kind)stageReview(w,'c:'+simpleHash(source+n.text),kind,n.key+' '+n.text,t,source);
    }
    w.seen=uniqueTexts([...p.W,...p.N].map(x=>compactText(x.key+' '+x.text,72)).filter(x=>!stageSecret.test(x)&&!uncertainScene.test(x)),12);
  };

  // No storage writes while composing prompts. Repeated requests at a given turn agree.
  const sceneReview=(st,cfg,ctx={},persona='')=>{
    const w=st.weave,t=st.meta.lastTurnIdx;
    const input=String(ctx.userText||ctx.userInput||'').slice(-600);
    const loc=ctx.lastSceneHead?.loc||ctx.continuityState?.narrative?.sceneLoc||st.meta.lastSceneLoc||'';
    const cast=Array.isArray(ctx.lastSceneHead?.cast)?ctx.lastSceneHead.cast:w.cast;
    const scene=[loc,...cast,...w.seen,input].join(' ');
    const paid=new Set(st.ledger.payoffTracker.filter(p=>p.status==='paid').map(p=>stageKey(p.label)));
    const cycle=w.threads.filter(x=>!stageClosed(st,x,paid)&&!x.hold&&!x.secret&&t-x.t>=Number(cfg.dormantAfterTurns||12));
    const candidates=cycle.map((x,i)=>{
      const c=stageControl(w,x), cues=(c?.gate||'').split('|').map(normalizeKey).filter(Boolean);
      const score=touches(x.label,scene),hit=cues.length&&cues.every(k=>normalizeKey(scene).includes(k));
      const cooldown=x.hint&&t-x.hint<5;
      const ok=!cooldown&&(cues.length?hit:score>=2);
      return {x,ok,weight:score+(c?.pin?4:x.important?2:0)+(i===t%cycle.length?1:0)};
    }).sort((a,b)=>b.weight-a.weight);
    const reviewed=candidates.find(v=>v.ok&&!st.ledger.payoffTracker.some(p=>stageKey(p.label)===v.x.id&&['open','seeded','ready'].includes(p.status)));
    const held=w.threads.filter(x=>{
      if(x.hint&&t-x.hint<5)return true;
      const gate=stageControl(w,x)?.gate;
      return gate&&!gate.split('|').map(normalizeKey).filter(Boolean).every(k=>normalizeKey(scene).includes(k));
    }).map(x=>x.id);
    const result={held,rotate:cycle[t%cycle.length]?.id||'',text:'',subject:''};
    if(!t||cfg.ledgerEnabled===false||cfg.directorEnabled===false||ctx.turn&&ctx.turn<t)return result;
    const repeat=w.beats.at(-1)?.beat;
    const busy=w.beats.slice(-2).some(b=>b.hot)||/고백|위험|싸움|전투|결별|사망|키스|슬픔|위기|공격|전쟁|죽|싸우|kiss|battle|fight/i.test(input);
    const unavailable=ensureArray(ctx.continuityState?.characters).filter(c=>c?.gone===true||c?.dead===true||/사망|실종|dead|gone/i.test(c?.status||'')).map(c=>normalizeKey(c.name));
    const validActor=a=>normalizeKey(a.name)!==normalizeKey(persona)&&!unavailable.includes(normalizeKey(a.name))&&!input.includes('제외 '+a.name);
    const present=a=>cast.some(n=>normalizeKey(n)===normalizeKey(a.name));
    const secret=w.actions.find(a=>validActor(a)&&present(a)&&a.secret&&a.visibility!=='공개'&&t-a.t>=20&&!['종료','포기','만료'].includes(a.phase));
    const action=w.actions.find(a=>validActor(a)&&present(a)&&!a.secret&&!a.report&&['실패','계획','진행'].includes(a.phase));
    const issue=w.checks.find(x=>['fix','story'].includes(stageControl(w,x)?.mode)&&!stageSecret.test(x.detail)&&t-x.t<=8&&touches(x.detail,scene)>=2);
    const off=w.actions.filter(a=>validActor(a)&&cast.length&&!present(a)&&!a.secret&&(['계획','진행'].includes(a.phase)||a.phase==='발생'&&a.visibility==='부분 공개'&&t-a.result<=3));
    const seed=parseInt(simpleHash(st.scopeId+'|'+t),36);
    let text='';
    if(issue&&stageControl(w,issue).mode==='fix')text='서사 해석 지침 · '+stageControl(w,issue).note;
    else if(issue)text='상충한 진술을 관점 차이로 다룰 수 있다. 거짓말이나 오류로 확정하지 않는다.';
    else if(secret&&t%4===0)text=secret.name+'의 작은 망설임만 허용. 비밀의 내용·이유·인지자는 밝히지 않는다.';
    else if(reviewed){
      const x=reviewed.x;
      result.subject=x.label;
      text=(x.hint?'회수 가능성만 검토':'간접 암시만 가능')+' · '+compactText(x.label,75)+' (결말·발생 미확정)';
    }else if(action&&t%3===0&&!busy){
      result.subject=action.step;
      text=action.name+(action.phase==='실패'?'의 이전 시도가 실패했다. 같은 수단을 반복하지 말고 도움 요청이나 우회만 검토':'의 다음 행동 후보 · '+compactText(action.step,66))+' (결과 미확정)';
    }else if(repeat&&w.beats.filter(b=>b.beat===repeat).length>=3&&!input.includes(repeat)){
      text='최근 반복된 '+repeat+' 연출을 쉬고 직전 행동의 결과를 이어간다. 사용자 요청 우선.';
    }else if(!busy&&cfg.backgroundSteps!==false&&off.length&&resolveEffectiveSteering(st,cfg).castInteraction!=='off'){
      const a=off.find(x=>x.phase==='발생')||off[seed%off.length], elapsed=a.day!=null&&w.lastDay!=null?w.lastDay-a.day:0;
      if(a.phase==='발생'&&a.visibility==='부분 공개'&&t-(a.result||0)<=3)text='이미 드러난 흔적에만 짧게 반응 가능. 배후·결과를 새로 공개하지 않는다.';
      else if(a.phase!=='발생'&&t>a.t&&((t-a.t)%6===0||elapsed>0&&t%3===0))
        text='장면 밖 '+a.name+'의 다음 수는 후보로만 유지. 등장·실행·성공·소문을 가정하지 않는다.';
    }
    if(!text&&cfg.incidentalScene===true&&!busy&&loc&&seed%19===0&&!input.trim().startsWith('/')){
      const detail=/시장|거리|광장/.test(loc)?'멀리서 스치는 발소리':/숲|산길|정원/.test(loc)?'잠깐 흔들리는 잎사귀':/카페|식당|여관/.test(loc)?'작은 식기 소리':'';
      if(detail)text='이번 장면에 어울리면 '+detail+' 한 번만. 사건·인물·복선으로 확대 금지.';
    }
    result.text=text;
    return result;
  };

  const filterStageGroups=(groups,review)=>{
    if(review.held.length){
      const allowed=x=>!review.held.includes(stageKey(x.label));
      groups.openPayoffs=groups.openPayoffs.filter(allowed);
      groups.unresolvedTensions=groups.unresolvedTensions.filter(allowed);
    }
    return groups;
  };
  const emptyState = (scopeId = 'global') => ({
    weave:weaveOf(),
    version: 3,
    scopeId,
    updatedAt: 0,
    ledger: buildEmptyLedger(scopeId),
    author: defaultAuthorState(),
    director: defaultDirectorState(),
    steering: defaultSteeringState(),
    roadmap: defaultRoadmapState(),
    marks: {},
    auditResolutions: {},
    meta: { lastTurnIdx: 0, turnIds: {}, planCount: 0, aiPlans: 0, lastPlanSource: '', lastPlanAt: 0, lastError: '', legacyImported: false, lang: '', personaName: '', doorLockActive: null, lastAuditAt: 0, lastAuditTurn: 0, lastAuditSummary: '', obsoleteDemands: [], sceneDwellTurns: 0, lastSceneLoc: '', lastSceneTime: '' }
  });
  const normalizeState = (raw = {}, scopeId = 'global') => {
    const s = raw && typeof raw === 'object' ? raw : {};
    const meta = s.meta && typeof s.meta === 'object' ? s.meta : {};
    return {
      version: 3,
      scopeId,
      updatedAt: Number(s.updatedAt || 0),
      weave:weaveOf(s.weave),
      ledger: normalizeLedger(s.ledger, scopeId),
      author: normalizeAuthorState(s.author),
      director: normalizeDirectorState(s.director),
      steering: normalizeSteeringState(s.steering),
      roadmap: normalizeRoadmapState(s.roadmap),
      marks: normalizeMarks(s.marks),
      auditResolutions: normalizeAuditResolutions(s.auditResolutions),
      meta: {
        lastTurnIdx: Math.max(0, Number(meta.lastTurnIdx || 0)),
        turnIds: meta.turnIds && typeof meta.turnIds === 'object' ? { ...meta.turnIds } : {},
        planCount: Math.max(0, Number(meta.planCount || 0)),
        aiPlans: Math.max(0, Number(meta.aiPlans || 0)),
        lastPlanSource: textOf(meta.lastPlanSource || ''),
        lastPlanAt: Number(meta.lastPlanAt || 0),
        lastError: compactText(meta.lastError || '', 240),
        legacyImported: meta.legacyImported === true,
        lang: STORY_LANGS[meta.lang] ? meta.lang : '',
        personaName: compactText(meta.personaName || '', 60),
        doorLockActive: typeof meta.doorLockActive === 'boolean' ? meta.doorLockActive : null,
        lastAuditAt: Number(meta.lastAuditAt || 0),
        lastAuditTurn: Math.max(0, Number(meta.lastAuditTurn || 0)),
        lastAuditSummary: compactText(meta.lastAuditSummary || '', 160),
        obsoleteDemands: normalizeObsoleteDemands(meta.obsoleteDemands),
        sceneDwellTurns: Math.max(0, Math.floor(Number(meta.sceneDwellTurns || 0)) || 0),
        lastSceneLoc: compactText(terminalLocationOf(meta.lastSceneLoc || ''), 90),
        lastSceneTime: compactText(meta.lastSceneTime || '', 60)
      }
    };
  };
  const rememberTurnId = (meta, turnIdx, id) => {
    if (!id) return;
    meta.turnIds[String(turnIdx)] = id;
    const keys = Object.keys(meta.turnIds).map(Number).sort((a, b) => a - b);
    if (keys.length > TURN_ID_MEMORY) keys.slice(0, keys.length - TURN_ID_MEMORY).forEach(k => { delete meta.turnIds[String(k)]; });
  };

  // ══════════════════════════════════════════════════════════════════════════
  // App look: one board — the author and the director first, then conflicts and hooks
  // ══════════════════════════════════════════════════════════════════════════
  const SA_CSS = `
.sa{display:flex;flex-direction:column;gap:12px}
.sa-now{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 18px;align-items:center;padding:14px 16px;border:1px solid #2a3142;border-radius:14px;background:linear-gradient(135deg,color-mix(in srgb,var(--ext-accent) 10%,#11151d),#11151d 60%)}
.sa-k{display:block;font-size:11px;color:#7d8597;margin-bottom:2px}
.sa-arc{font-size:17px;font-weight:750;line-height:1.35}
.sa-tension{grid-column:1/-1;font-size:13px;color:#c9cfdb;line-height:1.5}
.sa-tension b{color:#fbbf24;font-weight:650;margin-right:6px}
.sa-phase{display:flex;align-items:center;gap:3px}
.sa-phase span{padding:3px 9px;border-radius:999px;font-size:11.5px;color:#6b7386;border:1px solid #232836;white-space:nowrap}
.sa-phase span.is-past{color:#a9b1c2;border-color:#323a4c}
.sa-phase span.is-on{color:#0d1016;background:var(--ext-accent);border-color:transparent;font-weight:700}
.sa-phase i{width:8px;height:1px;background:#2a3142}
.sa-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
.sa-grid>.ext-app-card{margin:0}
.sa-h{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:14px;font-weight:700}
.sa-h small{font-weight:400;font-size:11.5px;color:#7d8597}
.sa-h .sa-act{margin-left:auto;display:flex;gap:6px;align-items:center}
.sa-chip{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;border:1px solid #2e3545;color:#9aa2b3;background:#121620;white-space:nowrap}
.sa-chip.is-ai{color:#a78bfa;border-color:rgba(167,139,250,.45)}.sa-chip.is-auto{color:#94a3b8}
.sa-lead{font-size:14.5px;font-weight:650;line-height:1.55;margin-bottom:10px}
.sa-lead.is-empty{font-weight:400;color:#7d8597;font-size:13px}
.sa-beats{list-style:none;margin:0;padding:0;counter-reset:beat}
.sa-beats li{position:relative;padding:6px 0 6px 30px;font-size:13px;line-height:1.55;border-top:1px dashed #232836}
.sa-beats li:first-child{border-top:0}
.sa-beats li::before{counter-increment:beat;content:counter(beat);position:absolute;left:0;top:6px;width:20px;height:20px;border-radius:7px;display:grid;place-items:center;font-size:11px;font-weight:750;color:#0d1016;background:var(--ext-accent)}
.sa-why{font-size:12px;color:#8a93a6;margin-top:6px;line-height:1.5}
.sa-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:10px}
.sa-row .sa-k{display:inline;margin:0 2px 0 0}
.sa-tag{padding:2px 9px;border-radius:8px;font-size:12px;background:#1a1f2b;border:1px solid #262c3a;color:#d5dae4}
.sa-tag.is-hold{border-color:rgba(251,191,36,.35);color:#fde68a}
.sa-meter{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;margin-bottom:10px;font-size:12px;color:#9aa2b3}
.sa-segs{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}
.sa-segs i{height:7px;border-radius:3px;background:#1d2230}
.sa-segs i.is-on{background:var(--tone,#f97316)}
.sa-list{list-style:none;margin:0;padding:0}
.sa-list li{display:flex;gap:8px;padding:4px 0;font-size:13px;line-height:1.5}
.sa-list li>b{flex:none;width:16px;text-align:center}
.sa-list.is-must li>b{color:#4ade80}.sa-list.is-no li>b{color:#f87171}
.sa-sub{display:flex;align-items:center;gap:6px;margin:12px 0 4px;font-size:12px;font-weight:650;color:#9aa2b3}
details.sa-more{margin-top:10px;border-top:1px dashed #232836;padding-top:8px}
details.sa-more summary{cursor:pointer;font-size:12px;color:#8a93a6;list-style:none}
details.sa-more summary::-webkit-details-marker{display:none}
details.sa-more summary::before{content:"▸ ";color:#5f677a}
details.sa-more[open] summary::before{content:"▾ "}
.sa-notes{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;margin-top:8px;font-size:12.5px;line-height:1.5}
.sa-notes>span:nth-child(odd){color:#7d8597;white-space:nowrap}
.sa-item{padding:8px 0;border-top:1px dashed #232836}
.sa-item:first-of-type{border-top:0;padding-top:2px}
.sa-item-top{display:flex;align-items:flex-start;gap:8px}
.sa-item-label{flex:1;min-width:0;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.sa-state{flex:none;padding:0 8px;border-radius:999px;font-size:11px;font-weight:650;color:#0d1016;background:var(--tone,#94a3b8)}
.sa-bar{display:flex;align-items:center;gap:8px;margin-top:5px;font-size:11px;color:#7d8597}
.sa-bar>div{flex:1;height:5px;border-radius:3px;background:#1d2230;overflow:hidden}
.sa-bar>div>i{display:block;height:100%;width:var(--pct,0%);background:var(--tone,#f97316);border-radius:3px}
.sa-cause{margin:5px 0 0 4px;padding-left:10px;border-left:2px solid #2a3142;font-size:12px;color:#a9b1c2;line-height:1.55}
.sa-cause em{font-style:normal;color:#7d8597}
.sa-x{flex:none;appearance:none;border:0;background:transparent;color:#5f677a;cursor:pointer;font:inherit;font-size:12px;padding:0 4px;border-radius:5px;line-height:1.6}
.sa-x:hover{color:#e8eaf0;background:#1d2230}
.sa-x.is-ok:hover{color:#4ade80}
.sa-group{margin-top:10px}
.sa-group:first-of-type{margin-top:0}
.sa-group-h{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#c9cfdb;margin-bottom:2px}
.sa-group-h small{font-weight:400;color:#7d8597}
.sa-pay{display:flex;align-items:flex-start;gap:6px;padding:4px 0;font-size:13px;line-height:1.5}
.sa-pay.is-fading,.sa-item.is-fading{opacity:.58}
.sa-pay .sa-item-label{font-size:13px}
.sa-pay .sa-age{flex:none;font-size:11px;color:#5f677a;padding-top:2px}
.sa-empty{padding:14px 4px;text-align:center;color:#7d8597;font-size:12.5px;line-height:1.6}
.sa-muted{font-size:12px;color:#6b7386}
.sa-settings{max-width:820px;margin:0 auto}
.sa-set-row{display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:14px;align-items:center;padding:9px 0;border-top:1px dashed #232836}
.sa-set-row:first-of-type{border-top:0}
.sa-set-label{font-size:13px}.sa-set-desc{font-size:11.5px;color:#6b7386;margin-top:2px}
.sa-switch{display:flex;justify-content:flex-end}
.sa-switch input{appearance:none;-webkit-appearance:none;width:38px;height:22px;border-radius:999px;background:#2a3040;position:relative;cursor:pointer;transition:background .15s;margin:0}
.sa-switch input::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#e8eaf0;transition:left .15s}
.sa-switch input:checked{background:var(--ext-accent)}.sa-switch input:checked::after{left:19px}
.sa-pre{white-space:pre-wrap;font-size:11.5px;line-height:1.5;margin:0;color:#c9cfdb;font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
.sa-danger{border-color:rgba(239,68,68,.5)!important;color:#fca5a5!important}
.sa-chip.is-user{color:#fde68a;border-color:rgba(251,191,36,.45);background:rgba(251,191,36,.08)}
.sa-chip.is-live{color:#86efac;border-color:rgba(74,222,128,.45);background:rgba(74,222,128,.08)}
.sa-steer-strip{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:11px;background:#10141d;border:1px solid #242b3b;margin-bottom:10px;font-size:12.5px;line-height:1.5}
.sa-steer-line{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.sa-steer-line>b{flex:none;font-size:11.5px;color:#a9b1c2}
.sa-steer-editor{margin:0 0 12px;padding:12px;border-radius:12px;background:#0e121a;border:1px solid rgba(167,139,250,.38)}
.sa-steer-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.sa-steer-field{display:flex;flex-direction:column;gap:4px}
.sa-steer-field.is-full{grid-column:1/-1}
.sa-steer-field label{font-size:12px;font-weight:650;color:#cbd5e1}
.sa-steer-field textarea.ext-app-input{min-height:66px;resize:vertical;line-height:1.5}
.sa-steer-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:10px}
.sa-horizons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.sa-hz{padding:11px 12px;border-radius:12px;background:#10141d;border:1px solid #232a39;display:flex;flex-direction:column;gap:6px}
.sa-hz-hd{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;font-weight:750;color:#e2e8f0}
.sa-hz-title{font-size:13.5px;font-weight:700;line-height:1.45;color:#f1f5f9}
.sa-hz-desc{font-size:12.5px;line-height:1.55;color:#cbd5e1}
.sa-hz-steps{list-style:none;margin:2px 0 0;padding:0;display:flex;flex-direction:column;gap:4px}
.sa-hz-steps li{display:flex;align-items:flex-start;gap:6px;font-size:12px;line-height:1.5;color:#9aa2b3;padding:3px 6px;border-radius:7px}
.sa-hz-steps li.is-done{opacity:.58;text-decoration:line-through}
.sa-hz-steps li.is-cur{background:color-mix(in srgb,var(--ext-accent) 13%,#141925);color:#f3f4f6;border:1px solid color-mix(in srgb,var(--ext-accent) 42%,transparent);font-weight:600}
.sa-hz-steps li>b{flex:none;font-size:11px;min-width:14px;text-align:center;color:var(--ext-accent)}
.sa-hz-meta{margin-top:auto;padding-top:6px;border-top:1px dashed #222938;font-size:11.5px;color:#8a93a6;line-height:1.45}
.sa-set-row.is-wide{grid-template-columns:1fr;gap:6px}
.sa-quickbar{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:10px 12px;border-radius:12px;background:#10141d;border:1px solid #232a39}
.sa-qgroup{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap}
.sa-qgroup>b{font-size:11.5px;color:#8a93a6;margin-right:2px;white-space:nowrap}
.sa-pill{appearance:none;border:1px solid #2a3142;background:#151a26;color:#aeb6c8;border-radius:999px;padding:3px 10px;font:inherit;font-size:11.5px;cursor:pointer;transition:all .14s ease;white-space:nowrap}
.sa-pill:hover{border-color:#434e68;color:#f1f5f9}
.sa-pill.is-on{background:color-mix(in srgb,var(--ext-accent) 20%,#171c2b);border-color:color-mix(in srgb,var(--ext-accent) 62%,#2a3142);color:#f5f3ff;font-weight:650}
.sa-pill.is-live-on{background:rgba(74,222,128,.12);border-color:rgba(74,222,128,.48);color:#bbf7d0;font-weight:650}
.sa-qsep{width:1px;height:18px;background:#232a39;flex:none}
.sa-mini-ctx{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;padding:10px 14px;border-radius:12px;background:#10141d;border:1px solid #232a39;font-size:12.5px}
.sa-mini-ctx-main{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.sa-mini-ctx-arc{font-weight:700;color:#f1f5f9}
.sa-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;background:#10141d;border:1px solid #232a39}
.sa-search-wrap{display:flex;align-items:center;gap:8px;flex:1 1 220px;min-width:180px}
.sa-search-wrap input.ext-app-input{width:100%;height:32px;padding:4px 10px;font-size:12.5px}
.sa-filter-count{font-size:11.5px;color:#8a93a6;white-space:nowrap}
.sa-maint-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sa-obs-box{margin-top:10px;padding:8px 10px;border-radius:9px;background:rgba(248,113,113,.07);border:1px solid rgba(248,113,113,.25)}
.sa-obs-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:#fecaca;padding:2px 0}
[data-sa-filter-item][hidden]{display:none!important}
.sa-quickstack{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:12px;background:#10141d;border:1px solid #232a39}
.sa-quickrow{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center}
.sa-flow-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:10px}
.sa-flow-box{padding:11px 12px;border-radius:12px;background:#10141d;border:1px solid #232a39;display:flex;flex-direction:column;gap:7px}
.sa-flow-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12.5px;font-weight:750;color:#e2e8f0}
.sa-sched-list{display:flex;flex-direction:column;gap:6px;margin-top:2px}
.sa-sched-row{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:start;padding:7px 9px;border-radius:9px;background:#141925;border:1px solid #222938;font-size:12.5px;line-height:1.5;overflow-wrap:anywhere}
.sa-hz-badge{display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:700;background:rgba(167,139,250,.15);color:#ddd6fe;border:1px solid rgba(167,139,250,.35);white-space:nowrap}
.sa-cast-card{padding:8px 10px;border-radius:9px;background:#141925;border:1px solid #222938;display:flex;flex-direction:column;gap:4px;font-size:12.5px;line-height:1.5;overflow-wrap:anywhere}
.sa-cast-top{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.sa-cast-name{font-weight:700;color:#f1f5f9;font-size:12.5px}
.sa-chip.is-warn{color:#fde68a;border-color:rgba(251,191,36,.45);background:rgba(251,191,36,.1)}
@media (max-width:860px){.sa-flow-grid{grid-template-columns:1fr}}
@media (max-width:920px){.sa-horizons{grid-template-columns:1fr}.sa-steer-fields{grid-template-columns:1fr}.sa-qsep{display:none}}
@media (max-width:820px){.sa-grid{grid-template-columns:1fr}.sa-now{grid-template-columns:1fr}.sa-phase{flex-wrap:wrap}.sa-set-row{grid-template-columns:1fr}.sa-toolbar{align-items:stretch}}
`;
  const SA_PHASES = Object.freeze([['setup', '도입'], ['development', '전개'], ['escalation', '고조'], ['turning_point', '전환점'], ['aftermath', '여파'], ['transition', '이행']]);
  const SA_BEATS = Object.freeze({ dialogue: '대화', decision: '결정', reveal: '폭로', confrontation: '대결', intimacy: '친밀', interruption: '개입', consequence: '결과', transition: '전환' });
  const SA_EXEC = Object.freeze({ subtle: '은근히', balanced: '균형 있게', forceful: '강하게', absolute: '절대' });
  const SA_PRESSURE = Object.freeze({ light: 1, standard: 2, balanced: 2, medium: 2, strong: 3, high: 3, forceful: 3, absolute: 4, max: 4 });
  const SA_PRESSURE_KO = Object.freeze(['', '가볍게', '보통', '강하게', '절대']);
  const SA_PACING = Object.freeze({ measured: '느긋하게', slow: '느리게', steady: '안정적으로', brisk: '빠르게', fast: '빠르게', relentless: '몰아치듯' });
  const SA_CONFLICT_STATUS = Object.freeze({ escalating: ['고조', '#fb923c'], active: ['진행', '#facc15'], latent: ['잠복', '#94a3b8'], aftermath: ['여파', '#a78bfa'], dormant: ['휴면', '#64748b'], resolved: ['해결', '#4ade80'] });
  const SA_CONFLICT_TYPE = Object.freeze({ deadline: '⏳', relationship: '💞', world: '🌍', secret: '🤫', internal: '🧠', unknown: '⚔️' });
  const SA_CONFLICT_TYPE_KO = Object.freeze({ deadline: '기한', relationship: '관계', world: '세계', secret: '비밀', internal: '내면', unknown: '갈등' });
  const SA_PAYOFF_STATUS = Object.freeze({ open: '열림', seeded: '심어둠', ready: '회수 준비', paid: '회수됨', dormant: '휴면' });
  const SA_CONSEQ_STATUS = Object.freeze({ pending: '대기', active: '진행', paid: '정산', expired: '만료' });

  // Consequences belong to the conflict whose words they share most (인과 sits inside 갈등).
  const wordsOf = (t) => normalizeKey(t).split(' ').filter(w => w.length >= 2);
  const linkConsequences = (conflicts, consequences) => {
    const keyed = conflicts.map(c => ({ c, words: new Set(wordsOf(c.label)) }));
    const linked = new Map(conflicts.map(c => [c.id, []]));
    const loose = [];
    consequences.forEach((q) => {
      const qw = wordsOf(`${q.decision} ${q.immediateResult} ${q.cost} ${q.delayedEffect}`);
      let best = null;
      let bestN = 0;
      keyed.forEach(({ c, words }) => {
        const n = qw.filter(w => words.has(w) || [...words].some(x => x.length >= 2 && (w.startsWith(x) || x.startsWith(w)))).length;
        if (n > bestN) { best = c; bestN = n; }
      });
      if (best) linked.get(best.id).push(q);
      else loose.push(q);
    });
    return { linked, loose };
  };

  // User marks on ledger items survive rebuilds: c:/p:/q: + normalized label → resolved | paid | hidden | open.
  const markKeyOf = (kind, item) => `${kind}:${normalizeKey(kind === 'q' ? (item.decision || item.immediateResult) : item.label)}`;
  const applyAuditResolutions = (ledger, auditResolutions = {}, marks = {}) => {
    if (!auditResolutions || !Object.keys(auditResolutions).length) return ledger;
    const isMarkedOpen = (kind, item) => marks?.[markKeyOf(kind, item)]?.status === 'open';
    const byKind = { c: [], p: [], q: [] };
    for (const [k, entry] of Object.entries(auditResolutions)) {
      const prefix = k[0];
      if (!byKind[prefix] || !entry) continue;
      byKind[prefix].push({ key: k, entry, matcher: entry.label ? buildResolvedKeyMatcher([entry.label]) : null });
    }
    const findAudit = (kind, item, label) => {
      if (isMarkedOpen(kind, item)) return null;
      const exact = auditResolutions[markKeyOf(kind, item)];
      if (exact) return exact;
      for (const cand of (byKind[kind] || [])) {
        if (cand.matcher && cand.matcher(label)) return cand.entry;
      }
      return null;
    };
    ledger.conflictTraces.forEach((c) => {
      const hit = findAudit('c', c, c.label);
      if (hit && c.status !== 'resolved') {
        c.status = 'resolved';
        if (hit.reason) c.resolvedReason = hit.reason;
      }
    });
    ledger.payoffTracker.forEach((p) => {
      const hit = findAudit('p', p, p.label);
      if (hit && p.status !== 'paid') {
        p.status = 'paid';
        if (hit.reason) p.resolvedReason = hit.reason;
      }
    });
    ledger.consequenceLedger.forEach((q) => {
      const lbl = q.decision || q.immediateResult || '';
      const hit = findAudit('q', q, `${q.decision || ''} ${q.immediateResult || ''}`);
      if (hit && q.status !== 'paid') {
        q.status = 'paid';
        if (hit.reason) q.resolvedReason = hit.reason;
      }
      void lbl;
    });
    return ledger;
  };
  const applyMarks = (ledger, marks = {}) => {
    if (!marks || !Object.keys(marks).length) return ledger;
    const markOf = (kind, item) => marks[markKeyOf(kind, item)]?.status || '';
    ledger.conflictTraces = ledger.conflictTraces.filter(c => markOf('c', c) !== 'hidden');
    ledger.conflictTraces.forEach((c) => {
      const m = markOf('c', c);
      c.manualOpen = m === 'open';
      if (m === 'resolved') c.status = 'resolved';
      else if (m === 'open' && ['resolved', 'dormant'].includes(c.status)) { c.status = 'active'; c.decay = 0; }
    });
    ledger.payoffTracker = ledger.payoffTracker.filter(p => markOf('p', p) !== 'hidden');
    ledger.payoffTracker.forEach((p) => {
      const m = markOf('p', p);
      p.manualOpen = m === 'open';
      if (m === 'paid') p.status = 'paid';
      else if (m === 'open' && ['paid', 'dormant'].includes(p.status)) { p.status = 'open'; p.decay = 0; }
    });
    ledger.consequenceLedger = ledger.consequenceLedger.filter(q => markOf('q', q) !== 'hidden');
    ledger.consequenceLedger.forEach((q) => {
      const m = markOf('q', q);
      q.manualOpen = m === 'open';
      if (m === 'paid') q.status = 'paid';
      else if (m === 'open' && ['paid', 'expired'].includes(q.status)) { q.status = 'active'; q.decay = 0; }
    });
    return ledger;
  };
  const normalizeMarks = (raw) => {
    const out = {};
    Object.entries(raw && typeof raw === 'object' ? raw : {}).forEach(([k, v]) => {
      if (!/^[cpq]:/.test(k) || !v || !['resolved', 'paid', 'hidden', 'open'].includes(v.status)) return;
      out[k] = { status: v.status, label: compactText(v.label || '', 160), at: Number(v.at || 0) };
    });
    return out;
  };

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
    // v3 kept ledgers in raw plugin storage under LIBRA_STORY_LEDGER_X_V1::<scope>; this plugin keeps the
    // same //@name, so a v3 ledger is imported once when a chat has no v4 state yet.
    const readLegacyLedger = async (scopeId) => {
      try {
        const raw = await hostApi()?.pluginStorage?.getItem?.(`${LEGACY_STATE_PREFIX}${scopeId}`);
        if (!raw) return null;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (_) {
        return null;
      }
    };
    const load = async (scopeId) => {
      if (cache.has(scopeId)) return cache.get(scopeId);
      const saved = await sdk.storage.getItem(STATE_KEY, scopeId).catch(() => null);
      let state = normalizeState(saved || emptyState(scopeId), scopeId);
      if (!saved) {
        const legacy = await readLegacyLedger(scopeId);
        if (legacy) {
          state.ledger = normalizeLedger(legacy, scopeId);
          state.meta.legacyImported = true;
          state.meta.lastTurnIdx = Number(state.ledger.stats.lastTurnIndex || 0);
        }
      }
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

    const ingestTurn = (state, turn, cfg) => {
      const items = extractPacketLedgerItems(turn);
      applyLedgerItems(state.ledger, items);
      applyResolvedKeys(state.ledger, turn.packet.resolved, turn.turnIdx);
      pruneResolvedFromPlans(state, turn.packet.resolved);
      trackStage(state,turn,cfg);
      state.ledger.stats.lastTurnIndex = Math.max(Number(state.ledger.stats.lastTurnIndex || 0), turn.turnIdx);
      state.ledger.stats.lastSourceMessageIds = mergeSourceIds(state.ledger.stats.lastSourceMessageIds, turn.messageIds);
      applyDecay(state.ledger, turn.turnIdx, cfg);
      trimLedger(state.ledger, cfg);
      applyAuditResolutions(state.ledger, state.auditResolutions, state.marks);
      applyMarks(state.ledger, state.marks);
      if (!state.roadmap || typeof state.roadmap !== 'object') state.roadmap = defaultRoadmapState();
      if (!textOf(turn.userText)) state.roadmap.emptyTurnStreak = Math.max(0, Number(state.roadmap.emptyTurnStreak || 0)) + 1;
      else state.roadmap.emptyTurnStreak = 0;
      const rawTurnLoc = textOf(turn.packet?.loc || '');
      const turnLoc = terminalLocationOf(rawTurnLoc);
      const turnTime = textOf(turn.packet?.time || '');
      const hasExplicitMoveArrow = /(?:→|->|⇒)/.test(rawTurnLoc) && (() => {
        const segs = rawTurnLoc.split(/\s*(?:→|->|⇒)\s*/).map(textOf).filter(Boolean);
        return segs.length >= 2 && normalizeKey(segs[0]) !== normalizeKey(segs[segs.length - 1]);
      })();
      const sameLoc = !hasExplicitMoveArrow && isSameSceneLocation(state.meta.lastSceneLoc, turnLoc);
      const clockJumped = didStoryClockJump(state.meta.lastSceneTime, turnTime);
      if (state.meta.lastTurnIdx === 0 && !state.meta.lastSceneLoc) {
        state.meta.sceneDwellTurns = 1;
      } else if (sameLoc && !clockJumped) {
        state.meta.sceneDwellTurns = Math.max(1, Number(state.meta.sceneDwellTurns || 0) + 1);
      } else {
        state.meta.sceneDwellTurns = 1;
      }
      if (turnLoc) state.meta.lastSceneLoc = compactText(turnLoc, 90);
      if (turnTime) state.meta.lastSceneTime = compactText(turnTime, 60);
      state.meta.lastTurnIdx = Math.max(state.meta.lastTurnIdx, turn.turnIdx);
      rememberTurnId(state.meta, turn.turnIdx, turn.id);
      return items;
    };

    const fetchAllTurns = (scopeId, pageSize = 200, maxPages = 25) => LibraLink.utils.async.fetchAllTurns(sdk.memory, scopeId, { pageSize, maxPages });

    // Rebuild the packet-derived ledger from the core's active turns (reroll, manual rebuild, cold start, revert).
    // Refresh must fail before replacing derived state if any page is unavailable.
    const readRefreshRows = async (scopeId, episodes = false) => {
      const all = [];
      let cursor = -1;
      const limit = episodes ? 64 : 160;
      for (;;) {
        const options = { scopeId, order: 'asc', limit };
        const rows = episodes
          ? await sdk.memory.getEpisodes({ ...options, sinceSeq: cursor })
          : await sdk.memory.getTurns({ ...options, sinceTurnIdx: cursor, activeOnly: true });
        if (!Array.isArray(rows)) throw new Error('기억 페이지를 읽지 못했습니다.');
        for (const row of rows) {
          const index = Number(episodes ? row.seq : row.turnIdx);
          if (!Number.isFinite(index) || index <= cursor) throw new Error('기억 순서 오류로 재구성을 중단했습니다.');
          cursor = index;
          all.push(row);
        }
        if (rows.length < limit) return all;
      }
    };

    const rebuild = async (scopeId, opts = {}) => {
      const turns = await readRefreshRows(scopeId);
      const cfg = settings();
      return mutate(scopeId, (state) => {
        const keepThemes = state.ledger.themeMotifTrace;
        state.ledger = buildEmptyLedger(scopeId);
        state.weave=weaveOf({controls:state.weave.controls});
        state.ledger.themeMotifTrace = keepThemes;
        state.meta.turnIds = {};
        state.meta.lastTurnIdx = 0;
        state.meta.sceneDwellTurns = 0;
        state.meta.lastSceneLoc = '';
        state.meta.lastSceneTime = '';
        if (state.roadmap) state.roadmap.emptyTurnStreak = 0;
        const orderedTurns = ensureArray(turns).map(turnViewOf).sort((a, b) => a.turnIdx - b.turnIdx);
        if (opts?.isRevert) {
          const maxTurn = orderedTurns.reduce((mx, t) => Math.max(mx, Number(t.turnIdx || 0)), 0);
          Object.keys(state.auditResolutions || {}).forEach((ak) => {
            if (Number(state.auditResolutions[ak]?.resolvedAtTurn || 0) > maxTurn) {
              delete state.auditResolutions[ak];
            }
          });
          state.meta.obsoleteDemands = ensureArray(state.meta.obsoleteDemands).filter(d => Number(d?.turnIdx || 0) <= maxTurn);
          if (Number(state.author?.lastPlanTurn || 0) > maxTurn) state.author = defaultAuthorState();
          if (Number(state.director?.lastTurn || 0) > maxTurn) state.director = defaultDirectorState();
          if (state.roadmap && typeof state.roadmap === 'object') {
            if (state.roadmap.midTerm) {
              state.roadmap.midTerm.completedChapters = ensureArray(state.roadmap.midTerm.completedChapters)
                .filter(ch => Number(ch?.completedTurn || 0) <= maxTurn);
              if (Number(state.roadmap.midTerm.startedTurn || 0) > maxTurn) {
                state.roadmap.midTerm.startedTurn = maxTurn;
                state.roadmap.midTerm.currentStepIdx = 0;
              }
            }
            if (state.roadmap.shortTerm && Number(state.roadmap.shortTerm.plannedAtTurn || 0) > maxTurn) {
              state.roadmap.shortTerm.plannedAtTurn = 0;
              state.roadmap.shortTerm.beats = [];
            }
            if (maxTurn === 0 && Number(state.roadmap.longTerm?.establishedTurn || 0) > 0) {
              state.roadmap = defaultRoadmapState();
            }
          }
        }
        orderedTurns.forEach(t => ingestTurn(state, t, cfg));
        state.weave.controls=state.weave.controls.filter(c=>[...state.weave.checks,...state.weave.threads].some(x=>x.id===c.id&&x.source===c.source));
        const doorEval = evaluateDoorLockState(orderedTurns);
        state.meta.doorLockActive = doorEval.known ? doorEval.locked : null;
        extractAndApplyPlanner(state, cfg);
        applyAuditResolutions(state.ledger, state.auditResolutions, state.marks);
        applyMarks(state.ledger, state.marks);
        return { ok: true, scopeId, turns: ensureArray(turns).length };
      });
    };

    // Only model-written plans feed the ledger: heuristic plans are derived from the ledger itself,
    // so feeding them back would only echo the same threads under a second label.
    const extractAndApplyPlanner = (state, cfg) => {
      const author = state.author.source === 'ai' ? state.author : null;
      const director = state.director.source === 'ai' ? state.director : null;
      if (!author && !director) return;
      const closedLabels = [
        ...Object.entries(state.marks || {}).filter(([, m]) => m && m.status !== 'open').map(([k, m]) => m.label || k.slice(2)),
        ...Object.entries(state.auditResolutions || {}).filter(([k, a]) => a && state.marks?.[k]?.status !== 'open').map(([k, a]) => a.label || k.slice(2)),
        ...ensureArray(state.ledger?.conflictTraces).filter(c => c?.status === 'resolved').map(c => c.label),
        ...ensureArray(state.ledger?.payoffTracker).filter(p => p?.status === 'paid').map(p => p.label)
      ].filter(Boolean);
      const closedMatcher = buildResolvedKeyMatcher(closedLabels);
      const extracted = extractPlannerLedgerItems({
        storyAuthor: author || {},
        director: director || {},
        turnIndex: state.meta.lastTurnIdx,
        sourceMessageIds: state.ledger.stats.lastSourceMessageIds.slice(-4)
      });
      if (closedMatcher) {
        extracted.conflicts = extracted.conflicts.filter(c => !closedMatcher(c.label));
        extracted.payoffs = extracted.payoffs.filter(p => !closedMatcher(p.label));
      }
      applyLedgerItems(state.ledger, extracted);
      applyDecay(state.ledger, state.meta.lastTurnIdx, cfg);
      trimLedger(state.ledger, cfg);
      applyAuditResolutions(state.ledger, state.auditResolutions, state.marks);
      applyMarks(state.ledger, state.marks);
    };

    const { getHostApi } = LibraLink.utils.host;
    // [v4.x] 페르소나 카드에 선언된 추가 이름(본명/별명) 캐시.
    //   페르소나 이름이 별명('푸딩')일 때 본명('이재헌')을 향한 지시문이 '페르소나 지시'로
    //   인식되지 않아, Story Author가 유저 캐릭터의 행동·대사를 계획하는 사고가 난다.
    let storyPersonaAliasCache = [];
    const collectPersonaDeclaredNames = (parts = [], selfName = '') => {
      const text = ensureArray(parts).map(textOf).filter(Boolean).join('\n');
      if (!text) return [];
      const out = [];
      const self = normalizeKey(selfName);
      const re = /(?:^|\n)[\s>*\-]*\*{0,2}(?:Name|Nickname|이름|별명)\*{0,2}\s*[:：]\s*\*{0,2}\s*([가-힣]{2,5})/g;
      let m;
      let guard = 0;
      while ((m = re.exec(text)) !== null && guard++ < 40) {
        const n = textOf(m[1]);
        if (!n || out.includes(n) || (self && normalizeKey(n) === self)) continue;
        out.push(n);
      }
      return out;
    };
    const resolveStoryPersonaName = async (snapshot = null, ctx = null) => {
      const fromSnap = textOf(ctx?.personaName || snapshot?.personaName || snapshot?.manifest?.personaName || snapshot?.continuityState?.userPersona?.name || '');
      storyPersonaAliasCache = [];
      const apiHost = getHostApi();
      try {
        const db = typeof apiHost?.getDatabase === 'function' ? await apiHost.getDatabase(['username', 'personas', 'selectedPersona', 'userNote', 'personaPrompt']) : null;
        const ci = typeof apiHost?.getCurrentCharacterIndex === 'function' ? await apiHost.getCurrentCharacterIndex() : 0;
        const chi = typeof apiHost?.getCurrentChatIndex === 'function' ? await apiHost.getCurrentChatIndex() : 0;
        const chatObj = typeof apiHost?.getChatFromIndex === 'function' ? await apiHost.getChatFromIndex(ci, chi) : null;
        const personas = Array.isArray(db?.personas) ? db.personas : [];
        const bindKey = String(chatObj?.bindedPersona || '').trim();
        let activeP = bindKey && personas.length ? personas.find(p => p && String(p.id || '') === bindKey) : null;
        const selIdx = Number(db?.selectedPersona);
        if (!activeP && Number.isInteger(selIdx) && selIdx >= 0) activeP = personas[selIdx] || null;
        storyPersonaAliasCache = collectPersonaDeclaredNames([
          activeP?.personaPrompt, activeP?.note, activeP?.description, activeP?.prompt,
          db?.personaPrompt, db?.userNote
        ], activeP?.name || fromSnap || '');
        if (fromSnap) return fromSnap;
        if (activeP?.name) return textOf(activeP.name);
        if (db?.username) return textOf(db.username);
      } catch (_) {}
      return fromSnap || '';
    };

    const escapeRegexChars = (s = '') => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const filterNpcFocusChars = (list = [], personaName = '') => {
      const pk = normalizeKey(personaName);
      const aliasKeys = storyPersonaAliasCache.map(normalizeKey).filter(Boolean);
      return uniqueTexts(ensureArray(list).filter((name) => {
        const nk = normalizeKey(name);
        if (!nk) return false;
        if (pk && nk === pk) return false;
        if (aliasKeys.includes(nk)) return false;
        if (nk === 'user' || nk === '유저' || nk === '사용자' || nk === '주인공') return false;
        return true;
      }), 8);
    };
    const isPersonaScriptedLine = (line = '', personaName = '') => {
      const raw = textOf(line);
      if (!raw) return false;
      const personaNames = [textOf(personaName)].concat(storyPersonaAliasCache).filter(Boolean);
      const names = personaNames.concat(['{{user}}', '유저', '사용자']).filter((n, i, a) => n && a.indexOf(n) === i);
      const hasExplicitUserProtectRef = /(?:유저|사용자|페르소나|\{\{user\}\}|\buser\b|\bpersona\b)/i.test(raw)
        || personaNames.some((n) => raw.includes(n));
      // Strip explicit persona non-impersonation prohibitions so Story Author never conflicts with full-impersonation presets.
      if (hasExplicitUserProtectRef && /(?:침범하지|사칭\s*(?:금지|하지)|(?:대신|미리)\s*(?:정하지|말하지|행동하지|결정하지|서술하지|판단하지|묘사하지|쓰지|작성하지|단정하지)|(?:유저|사용자|페르소나|\{\{user\}\})(?:의)?\s*(?:선택|행동|대사|발화|결정|감정|내면|속마음|반응|동의|주도권|영역|비트).{0,24}(?:금지|침범|존중|보존|유지|열어|맡기|서술하지\s*않|결정하지\s*않|만들지\s*않|쓰지\s*않)|(?:選択|行動|台詞|発言|決定|感情|反応|同意|主導権|領域).{0,20}(?:踏み込まな|侵害しな|代わりに|禁止|尊重|委ね|書かな|決めな)|(?:preserve|respect)\s+(?:the\s+)?(?:user|persona)|(?:do\s+not|don't|never)\s+(?:script|decide|dictate|pre-write|write|impersonate|control)\s+(?:the\s+)?(?:user|persona)|non-impersonation)/i.test(raw)) {
        return true;
      }
      const clauses = raw.split(/[.;·—–,\n→]+/).map(textOf).filter(Boolean);
      const pastOrCheckRe = /^(?:(?:이미|방금|직전에|앞서)\s*)?(?:입력한|보낸|말한|말했던|제시한|언급한|남긴|던진|요구한|했던)\s*(?:직후|말|대사|행동|조건|요구|입력|선택)|(?:여부|미해소)\s*$/;
      for (const name of names) {
        const esc = escapeRegexChars(name);
        const koSubjRe = new RegExp(`(?:^|[\\s,(‘"“])${esc}(?:이|가|은|는|도)\\s+([^\\n.;·—–,]+)`, 'g');
        const koQuoteRe = new RegExp(`(?:^|[\\s,(‘"“])${esc}의\\s*(?:[가-힣A-Za-z0-9·]{1,10}\\s+){0,2}(?:['"‘“]|대사|발화|행동|움직임|반응|시선|대답|결정|목소리|손|무릎|다리|몸|어깨|호흡|경직|동선|침묵|계산|발걸음|몸짓|손짓|양보|태도|표정|선택|감정|속마음|질문|응답|말|발언|요구|제안|거절|수용|허락|동의|확정|접촉|삽입|이탈|이중성|시도|제스처|애무|손길|압박|행위|동작|밀어붙임|지속|개입|제지|내적|갈등|두려움|불안|집착|권위|통제력|얼굴|심리|고민|충동|망설임|균열|의도|계획|목적|입장|변화|전환|자신)`);
        const koPersonaSelfOrTargetRe = new RegExp(`(?:^|[\\s,(‘"“])${esc}(?:\\s*자신(?:도|의|은|이)|에게\\s*(?:미치는\\s*영향|주는\\s*(?:압박|충격|흔들림|동요))|이\\s+조건을\\s*(?:진심으로|어떻게|받아들|이행))`, 'i');
        const enSubjRe = new RegExp(`(?:^|[\\s,(]|(?:and|while|when|as|then)\\s+)${esc}\\s+(?:says?|asks?|tells?|answers?|replies?|grabs?|holds?|moves?|steps?|lies?|reaches?|pulls?|pushes?|looks?|takes?|gives?|agrees?|refuses?|decides?|stops?|pauses?|lowers?|raises?|leaves?|lets?|must|should|will)\\b`, 'i');
        for (const cl of clauses) {
          if (koQuoteRe.test(cl) || koPersonaSelfOrTargetRe.test(cl) || enSubjRe.test(cl)) return true;
          koSubjRe.lastIndex = 0;
          let m;
          while ((m = koSubjRe.exec(cl))) {
            if (!pastOrCheckRe.test(textOf(m[1]))) return true;
          }
        }
      }
      return false;
    };
    const isNpcAgencyForbiddenLine = (line = '', focusChars = [], personaName = '') => {
      const raw = textOf(line);
      if (!raw) return false;
      if (!/(?:미리\s*(?:서술|결정|단정|묘사|정하)|대신\s*(?:결정|정하|서술|판단|묘사)|서술하지\s*않|결정하지\s*않|단정하지\s*않|묘사하지\s*않|그리지\s*않|do\s+not\s+(?:decide|script|describe|pre-write)|never\s+(?:decide|script|describe|pre-write))/i.test(raw)) {
        return false;
      }
      const pk = normalizeKey(personaName);
      const userTokens = new Set(['user', '유저', '사용자', '페르소나', '주인공', pk].filter(Boolean));
      const npcVariants = new Set();
      ensureArray(focusChars).forEach((fc) => {
        const clean = textOf(fc);
        const nk = normalizeKey(clean);
        if (!clean || userTokens.has(nk)) return;
        npcVariants.add(clean);
        if (/^[가-힣]{3}$/.test(clean)) npcVariants.add(clean.slice(1));
      });
      if (!npcVariants.size) return false;
      for (const npc of npcVariants) {
        const esc = escapeRegexChars(npc);
        const re = new RegExp(`(?:^|[\\s,(‘"“])${esc}(?:의|이|가|은|는)?\\s*[가-힣A-Za-z0-9·(),\\s]{0,48}(?:감정|동의|거부|신체\\s*반응|반응|선택|결정|태도|행동|내면|속마음|판단|대사|다음\\s*행동).{0,32}(?:미리\\s*(?:서술|결정|단정|묘사|정하)|대신\\s*(?:결정|정하|서술|판단|묘사)|결정하지\\s*않|서술하지\\s*않|묘사하지\\s*않|그리지\\s*않)`, 'i');
        if (re.test(raw)) return true;
      }
      return false;
    };
    const STALE_MOTIF_OR_FREEZE_RE = /(?:반복\s*모티프로\s*(?:쓴다|사용|유지|반복)|(?:서|앉아|기대)\s*있는\s*것으로\s*고정(?:하고|한다))/i;
    const isNpcDeferredToUserLine = (line = '', focusChars = [], personaName = '') => {
      const raw = textOf(line);
      if (!raw) return false;
      const deferMatch = /(?:반응|대사|행동|선택|결정|말을\s*거는\s*것|태도)(?:\s*\([^)]{1,30}\))?(?:은|는|을|를|이나)?\s*(?:사용자|유저)(?:\s*입력)?(?:에|에게)\s*(?:맡길|맡긴|맡겨|넘기|넘긴|넘겨)/;
      const nextActDefer = /(?:추가\s*대사|다음\s*행동)(?:\s*\([^)]{1,30}\))?(?:는|은|을|를)?\s*(?:사용자|유저)(?:\s*입력)?(?:에|에게)\s*(?:맡길|맡긴|맡겨|넘기|넘긴|넘겨)/;
      if (!deferMatch.test(raw) && !nextActDefer.test(raw)) return false;
      const pNames = [textOf(personaName), '{{user}}', '유저', '사용자', '페르소나'].filter(Boolean);
      const userOwnedRe = new RegExp(`(?:${pNames.map(escapeRegexChars).join('|')})(?:의)?\\s*(?:반응|대사|행동|선택|결정|태도)`);
      if (userOwnedRe.test(raw)) return false;
      const npcHit = ensureArray(focusChars).some(n => n && raw.includes(n));
      return npcHit || nextActDefer.test(raw) || /(?:추가\s*대사|다음\s*행동|말을\s*거는\s*것)/.test(raw);
    };
    const sanitizePlanForNpcOnly = (plan = {}, personaName = '', lang = 'ko', fallbackFocusChars = []) => {
      const s = plan && typeof plan === 'object' ? { ...plan } : defaultAuthorState();
      const T = heuristicTextOf(lang);
      const fallbackNpcs = filterNpcFocusChars(fallbackFocusChars, personaName);
      s.focusCharacters = filterNpcFocusChars(s.focusCharacters, personaName);
      if (!s.focusCharacters.length && fallbackNpcs.length) s.focusCharacters = fallbackNpcs;
      const npcPool = uniqueTexts([...s.focusCharacters, ...fallbackNpcs], 12);
      s.nextBeats = ensureArray(s.nextBeats).filter(b => !isPersonaScriptedLine(b, personaName) && !isNpcDeferredToUserLine(b, npcPool, personaName));
      s.payoffCandidates = ensureArray(s.payoffCandidates).filter(b => !isPersonaScriptedLine(b, personaName) && !isNpcDeferredToUserLine(b, npcPool, personaName));
      s.guardrails = ensureArray(s.guardrails).filter(x => !isPersonaScriptedLine(x, personaName) && !isNpcDeferredToUserLine(x, npcPool, personaName) && !isNpcAgencyForbiddenLine(x, npcPool, personaName));
      s.relationStateSignals = ensureArray(s.relationStateSignals).filter(x => !isPersonaScriptedLine(x, personaName));
      s.activeTensions = ensureArray(s.activeTensions).filter(x => !isPersonaScriptedLine(x, personaName));
      if (isPersonaScriptedLine(s.primaryTension, personaName)) {
        s.primaryTension = s.activeTensions[0] || '';
      }
      if (isPersonaScriptedLine(s.beatReason, personaName)) s.beatReason = '';
      if (isPersonaScriptedLine(s.userIntentAlignment, personaName)) s.userIntentAlignment = '';
      if (isPersonaScriptedLine(s.narrativeGoal, personaName)) {
        s.narrativeGoal = s.focusCharacters[0] ? T.beatFocus(s.focusCharacters[0]) : T.goalDefault;
      }
      return s;
    };
    const STALE_DISMISS_USER_UTTERANCE_RE = /(?:방금\s*(?:한\s*)?말[은이가을]?\s*(?:이미\s*)?(?:지나간\s*발화|지나간\s*것으로|무시하|넘기)|treat\s+(?:the\s+)?user(?:'s)?\s+(?:latest|just-spoken)\s+(?:line|words|utterance)\s+as\s+(?:already\s+)?past)/i;
    const FORCED_ECHO_BACK_RE = /(?:(?:방금\s*말|그\s*말|유저의\s*말|상대의\s*말|발언|표현)[을를에]?\s*(?:정면으로\s*화답하지\s*않고[^.;]{0,24})?(?:그대로\s*)?되받아\s*(?:되묻|되돌|반복|읊|인용)|(?:방금\s*말|그\s*말)[을를]?\s*(?:그대로\s*)?(?:되뇌|복창|반복)|(?:echo|repeat|parrot)\s+(?:back\s+)?(?:the\s+)?user(?:'s)?\s+(?:words|line|question))/i;
    const sanitizeDirectiveForNpcOnly = (directive = {}, personaName = '', lang = 'ko', fallbackFocusChars = []) => {
      const d = directive && typeof directive === 'object' ? { ...directive } : defaultDirectorState();
      const T = heuristicTextOf(lang);
      const fallbackNpcs = filterNpcFocusChars(fallbackFocusChars, personaName);
      d.focusCharacters = filterNpcFocusChars(d.focusCharacters, personaName);
      if (!d.focusCharacters.length && fallbackNpcs.length) d.focusCharacters = fallbackNpcs;
      const npcPool = uniqueTexts([...d.focusCharacters, ...fallbackNpcs], 12);
      const keepDir = x => !isPersonaScriptedLine(x, personaName) && !isNpcDeferredToUserLine(x, npcPool, personaName);
      const keepDirNoEcho = x => keepDir(x) && !STALE_DISMISS_USER_UTTERANCE_RE.test(String(x || '')) && !FORCED_ECHO_BACK_RE.test(String(x || ''));
      d.requiredOutcomes = ensureArray(d.requiredOutcomes).filter(keepDirNoEcho);
      d.forbiddenMoves = ensureArray(d.forbiddenMoves).filter(x => keepDir(x) && !isNpcAgencyForbiddenLine(x, npcPool, personaName));
      d.stagingInstructions = ensureArray(d.stagingInstructions).filter(x => keepDir(x) && !isNpcAgencyForbiddenLine(x, npcPool, personaName) && !STALE_MOTIF_OR_FREEZE_RE.test(String(x || '')));
      d.dialogueInstructions = ensureArray(d.dialogueInstructions).filter(x => keepDirNoEcho(x) && !isNpcAgencyForbiddenLine(x, npcPool, personaName));
      d.pacingInstructions = ensureArray(d.pacingInstructions).filter(x => keepDirNoEcho(x) && !STALE_MOTIF_OR_FREEZE_RE.test(String(x || '')));
      d.emphasis = ensureArray(d.emphasis).filter(keepDir);
      d.authorPlanInputs = ensureArray(d.authorPlanInputs).filter(keepDir);
      if (isPersonaScriptedLine(d.targetPacing, personaName)) d.targetPacing = '';
      if (d.sceneMandate && (STALE_DISMISS_USER_UTTERANCE_RE.test(d.sceneMandate) || FORCED_ECHO_BACK_RE.test(d.sceneMandate))) {
        const cleanSentences = String(d.sceneMandate).split(/(?<=[.!?。])\s+/).filter(s => textOf(s) && !STALE_DISMISS_USER_UTTERANCE_RE.test(s) && !FORCED_ECHO_BACK_RE.test(s));
        d.sceneMandate = textOf(cleanSentences.join(' '));
      }
      if (isPersonaScriptedLine(d.endingRequirement, personaName) || isNpcDeferredToUserLine(d.endingRequirement, npcPool, personaName)) d.endingRequirement = T.endDefault;
      if (!textOf(d.sceneMandate) || isPersonaScriptedLine(d.sceneMandate, personaName) || isNpcDeferredToUserLine(d.sceneMandate, npcPool, personaName)) d.sceneMandate = T.mandate[d.executionMode] || T.mandate.balanced;
      return d;
    };
    const sanitizeRoadmapForNpcOnly = (roadmap = {}, personaName = '', lang = 'ko', fallbackFocusChars = []) => {
      const rm = normalizeRoadmapState(roadmap);
      const npcPool = filterNpcFocusChars(fallbackFocusChars, personaName);
      const pKey = normalizeKey(personaName);
      const aliasKeys = storyPersonaAliasCache.map(normalizeKey).filter(Boolean);
      const isUserCharName = (nm = '') => {
        const nk = normalizeKey(nm);
        if (!nk) return true;
        if (pKey && nk === pKey) return true;
        if (aliasKeys.includes(nk)) return true;
        return ['user', '유저', '사용자', '주인공', '페르소나'].includes(nk);
      };
      const keepLine = x => !isPersonaScriptedLine(x, personaName) && !isNpcDeferredToUserLine(x, npcPool, personaName);
      if (isPersonaScriptedLine(rm.autoDirection, personaName)) rm.autoDirection = '';
      rm.autoGuardrails = ensureArray(rm.autoGuardrails).filter(x => keepLine(x) && !isNpcAgencyForbiddenLine(x, npcPool, personaName));
      rm.shortTerm.beats = ensureArray(rm.shortTerm.beats).filter(keepLine);
      if (isPersonaScriptedLine(rm.shortTerm.goal, personaName)) rm.shortTerm.goal = '';
      if (!keepLine(rm.shortTerm.transitionBridge)) rm.shortTerm.transitionBridge = '';
      rm.midTerm.steps = ensureArray(rm.midTerm.steps).filter(keepLine);
      if (rm.midTerm.steps.length) {
        rm.midTerm.currentStepIdx = Math.max(0, Math.min(rm.midTerm.steps.length - 1, rm.midTerm.currentStepIdx));
      } else {
        rm.midTerm.currentStepIdx = 0;
      }
      if (!keepLine(rm.timePlan.nextTransition)) rm.timePlan.nextTransition = '';
      rm.timePlan.upcomingSchedule = ensureArray(rm.timePlan.upcomingSchedule)
        .filter(item => item && keepLine(item.event) && (!item.trigger || keepLine(item.trigger)));
      if (!keepLine(rm.castPlan.activeEnsemble)) rm.castPlan.activeEnsemble = '';
      rm.castPlan.plannedAppearances = ensureArray(rm.castPlan.plannedAppearances)
        .filter(item => item && !isUserCharName(item.character) && keepLine(item.rationale) && keepLine(item.interactionHook));
      return rm;
    };
    const buildOrReconcileRoadmap = (rawPlan, prevRoadmap, payload, effSteering, cfg, planSource = 'ai', personaName = '') => {
      const T = heuristicTextOf(payload.lang);
      const prev = sanitizeRoadmapForNpcOnly(prevRoadmap || defaultRoadmapState(), personaName, payload.lang, payload.focusCharacters);
      if (rawPlan?.keep && prev.lastUpdated && prev.steeringSig === effSteering.sig) {
        return normalizeRoadmapState({
          ...prev,
          emptyTurnStreak: Number(payload.emptyTurnStreak || prev.emptyTurnStreak || 0)
        });
      }
      const rawRm = (rawPlan?.roadmap && typeof rawPlan.roadmap === 'object') ? rawPlan.roadmap : {};
      const rawLt = (rawRm.longTerm && typeof rawRm.longTerm === 'object') ? rawRm.longTerm : ((rawPlan?.longTerm && typeof rawPlan.longTerm === 'object') ? rawPlan.longTerm : {});
      const rawMt = (rawRm.midTerm && typeof rawRm.midTerm === 'object') ? rawRm.midTerm : ((rawPlan?.midTerm && typeof rawPlan.midTerm === 'object') ? rawPlan.midTerm : {});
      const rawSt = (rawRm.shortTerm && typeof rawRm.shortTerm === 'object') ? rawRm.shortTerm : ((rawPlan?.shortTerm && typeof rawPlan.shortTerm === 'object') ? rawPlan.shortTerm : {});

      const steeringChanged = Boolean(prev.lastUpdated && prev.steeringSig !== effSteering.sig);
      const arcSeed = compactText(effSteering.userDirection || rawPlan?.currentArc || prev.longTerm.title || payload.arcHint || T.arc, 120);
      const npcLead = payload.focusCharacters?.[0] || payload.characterName || '';

      let autoDirection = compactText(rawPlan?.autoDirection || rawRm?.autoDirection || '', 320);
      if (isPersonaScriptedLine(autoDirection, personaName)) autoDirection = '';
      if (!autoDirection) {
        autoDirection = effSteering.userDirection
          || (!steeringChanged && prev.autoDirection ? prev.autoDirection : '')
          || (npcLead ? T.autoDirFocus(npcLead, arcSeed) : T.autoDirDefault(arcSeed));
      }

      const rawAutoGuards = parseGuardrailInput(rawPlan?.autoGuardrails || rawRm?.autoGuardrails, 6)
        .filter(x => !isPersonaScriptedLine(x, personaName) && !isNpcDeferredToUserLine(x, payload.focusCharacters, personaName) && !isNpcAgencyForbiddenLine(x, payload.focusCharacters, personaName));
      const planGuards = parseGuardrailInput(rawPlan?.guardrails, 6)
        .filter(x => !isPersonaScriptedLine(x, personaName) && !isNpcDeferredToUserLine(x, payload.focusCharacters, personaName) && !isNpcAgencyForbiddenLine(x, payload.focusCharacters, personaName));
      const autoGuardrails = uniqueTexts([
        ...rawAutoGuards,
        ...planGuards,
        ...(!steeringChanged ? prev.autoGuardrails : []),
        T.guardWorld,
        T.guardCausal,
        T.guardPacing
      ], 4);

      const hasAiLt = Boolean(textOf(rawLt.arc || rawLt.summary || rawLt.title));
      let longTerm;
      if (hasAiLt) {
        const milestones = normalizeTextList(rawLt.milestones, 5);
        const effMilestones = milestones.length ? milestones : (prev.longTerm.milestones.length && !steeringChanged ? prev.longTerm.milestones : T.longMilestones(arcSeed));
        const rawIdx = Number(rawLt.currentMilestoneIdx);
        const curMsIdx = Number.isFinite(rawIdx)
          ? Math.max(0, Math.min(effMilestones.length - 1, Math.floor(rawIdx)))
          : (!steeringChanged ? Math.min(effMilestones.length - 1, prev.longTerm.currentMilestoneIdx) : 0);
        longTerm = {
          title: compactText(rawLt.title || (!steeringChanged && prev.longTerm.title) || T.longTitle(arcSeed), 110),
          arc: compactText(rawLt.arc || rawLt.summary || autoDirection, 260),
          endgame: compactText(rawLt.endgame || rawLt.climax || (!steeringChanged && prev.longTerm.endgame) || T.longEndgame, 220),
          milestones: effMilestones,
          currentMilestoneIdx: curMsIdx,
          establishedTurn: (!prev.longTerm.arc || steeringChanged) ? Number(payload.turnIdx || 0) : Number(prev.longTerm.establishedTurn || 0)
        };
      } else if (!steeringChanged && prev.longTerm.arc) {
        longTerm = { ...prev.longTerm };
      } else {
        const milestones = T.longMilestones(arcSeed);
        longTerm = {
          title: T.longTitle(arcSeed),
          arc: compactText(autoDirection, 260),
          endgame: T.longEndgame,
          milestones,
          currentMilestoneIdx: 0,
          establishedTurn: Number(payload.turnIdx || 0)
        };
      }

      const chapterWindow = effSteering.pacing === 'brisk' ? 5 : (effSteering.pacing === 'slow' ? 12 : 8);
      const midAge = (Number(payload.turnIdx || 0) > 0 && Number(prev.midTerm.startedTurn || 0) > 0)
        ? Math.max(0, Number(payload.turnIdx || 0) - Number(prev.midTerm.startedTurn || 0))
        : 0;
      const aiRequestedAdvance = rawMt.midTermAdvanced === true || rawPlan?.midTermAdvanced === true;
      const heuristicShouldAdvance = !textOf(rawMt.objective) && Boolean(prev.midTerm.objective) && !steeringChanged && midAge >= chapterWindow;
      const midAdvanced = Boolean(prev.midTerm.objective && !steeringChanged && (aiRequestedAdvance || heuristicShouldAdvance));
      const completedChapters = [...prev.midTerm.completedChapters];
      if (midAdvanced) {
        const doneSummary = compactText(rawMt.completedChapterSummary || rawPlan?.completedChapterSummary || prev.midTerm.objective || prev.midTerm.title, 180);
        if (doneSummary) {
          completedChapters.push({
            title: prev.midTerm.title || T.midTitle(completedChapters.length + 1),
            summary: doneSummary,
            startTurn: Number(prev.midTerm.startedTurn || 0),
            completedTurn: Number(payload.turnIdx || 0)
          });
        }
        if (!hasAiLt && longTerm.milestones.length > 1 && completedChapters.length > longTerm.currentMilestoneIdx) {
          longTerm.currentMilestoneIdx = Math.min(longTerm.milestones.length - 1, completedChapters.length);
        }
      }
      const chapterNum = completedChapters.length + 1;
      const fallbackObjective = cleanTruncatedNarrativeText(rawPlan?.narrativeGoal || longTerm.milestones[longTerm.currentMilestoneIdx] || T.goalDefault, 400);
      const rawSteps = normalizeTextList(rawMt.steps, 5)
        .filter(x => !isPersonaScriptedLine(x, personaName) && !isNpcDeferredToUserLine(x, payload.focusCharacters, personaName));
      const effSteps = rawSteps.length
        ? rawSteps
        : ((!steeringChanged && !midAdvanced && prev.midTerm.steps.length)
          ? prev.midTerm.steps
          : T.midSteps(fallbackObjective, rawPlan?.primaryTension || ''));
      let curStepIdx = 0;
      if (midAdvanced || steeringChanged || !prev.midTerm.objective) {
        curStepIdx = Number.isFinite(Number(rawMt.currentStepIdx)) && !midAdvanced
          ? Math.max(0, Math.min(effSteps.length - 1, Math.floor(Number(rawMt.currentStepIdx))))
          : 0;
      } else if (Number.isFinite(Number(rawMt.currentStepIdx))) {
        curStepIdx = Math.max(0, Math.min(effSteps.length - 1, Math.floor(Number(rawMt.currentStepIdx))));
      } else if (effSteps.length > 1 && midAge > 0) {
        const stepSpan = Math.max(2, Math.ceil(chapterWindow / effSteps.length));
        curStepIdx = Math.min(effSteps.length - 1, Math.max(prev.midTerm.currentStepIdx, Math.floor(midAge / stepSpan)));
      }
      const midTerm = {
        title: cleanTruncatedNarrativeText(rawMt.title || rawMt.chapterTitle || ((!steeringChanged && !midAdvanced && prev.midTerm.title) ? prev.midTerm.title : T.midTitle(chapterNum)), 150),
        objective: cleanTruncatedNarrativeText(rawMt.objective || rawMt.goal || ((!steeringChanged && !midAdvanced && prev.midTerm.objective) ? prev.midTerm.objective : fallbackObjective), 400),
        steps: effSteps,
        currentStepIdx: curStepIdx,
        exitCondition: cleanTruncatedNarrativeText(rawMt.exitCondition || ((!steeringChanged && !midAdvanced && prev.midTerm.exitCondition) ? prev.midTerm.exitCondition : T.midExit), 320),
        startedTurn: (!prev.midTerm.objective || steeringChanged || midAdvanced) ? Number(payload.turnIdx || 0) : Number(prev.midTerm.startedTurn || payload.turnIdx || 0),
        completedChapters: normalizeCompletedChapters(completedChapters, 12)
      };

      const cleanPlanBeats = ensureArray(rawPlan?.nextBeats)
        .filter(b => !isPersonaScriptedLine(b, personaName) && !isNpcDeferredToUserLine(b, payload.focusCharacters, personaName));
      const cleanRmBeats = ensureArray(rawSt.beats)
        .filter(b => !isPersonaScriptedLine(b, personaName) && !isNpcDeferredToUserLine(b, payload.focusCharacters, personaName));
      const fallbackBeats = [];
      if (npcLead) fallbackBeats.push(T.beatFocus(npcLead));
      if (payload.isEmptyInput) fallbackBeats.push(T.beatEmpty2);
      fallbackBeats.push(T.beatDefault);
      const primaryBeats = uniqueTexts([...cleanRmBeats, ...cleanPlanBeats], 4);
      const shortBeats = primaryBeats.length ? primaryBeats : uniqueTexts(fallbackBeats, 4);
      let shortGoal = cleanTruncatedNarrativeText(rawSt.goal || rawSt.immediateGoal || rawPlan?.narrativeGoal || midTerm.steps[midTerm.currentStepIdx] || midTerm.objective, 380);
      if (isPersonaScriptedLine(shortGoal, personaName)) shortGoal = cleanTruncatedNarrativeText(midTerm.objective || T.goalDefault, 380);
      let transitionBridge = cleanTruncatedNarrativeText(rawSt.transitionBridge || rawSt.sceneTransitionHint || '', 360);
      if (!transitionBridge || isPersonaScriptedLine(transitionBridge, personaName) || isNpcDeferredToUserLine(transitionBridge, payload.focusCharacters, personaName)) {
        transitionBridge = T.shortBridge;
      }

      const tfMode = effSteering.timeFlow || 'balanced';
      const ciMode = effSteering.castInteraction || 'balanced';
      const rawTp = (rawRm.timePlan && typeof rawRm.timePlan === 'object') ? rawRm.timePlan : ((rawPlan?.timePlan && typeof rawPlan.timePlan === 'object') ? rawPlan.timePlan : {});
      const rawCp = (rawRm.castPlan && typeof rawRm.castPlan === 'object') ? rawRm.castPlan : ((rawPlan?.castPlan && typeof rawPlan.castPlan === 'object') ? rawPlan.castPlan : {});

      longTerm.timeHorizon = cleanTruncatedNarrativeText(rawLt.timeHorizon || rawLt.horizon || (!steeringChanged && prev.longTerm.timeHorizon) || (tfMode === 'off' ? '' : T.longTimeHorizon(tfMode)), 110);
      midTerm.timeHorizon = cleanTruncatedNarrativeText(rawMt.timeHorizon || rawMt.horizon || (!steeringChanged && !midAdvanced && prev.midTerm.timeHorizon) || (tfMode === 'off' ? '' : T.midTimeHorizon(tfMode)), 110);
      const shortTimeSpan = cleanTruncatedNarrativeText(rawSt.timeSpan || rawSt.horizon || (tfMode === 'off' ? '' : T.shortTimeSpan(tfMode)), 110);

      let nextTransition = cleanTruncatedNarrativeText(rawTp.nextTransition || '', 380);
      if (isPersonaScriptedLine(nextTransition, personaName)) nextTransition = '';
      if (!nextTransition) {
        if (tfMode === 'off') nextTransition = T.timeHoldNext;
        else if (payload.shouldAdvanceSceneNow) nextTransition = T.timeStagnantNext(payload.location);
        else nextTransition = transitionBridge || (!steeringChanged && prev.timePlan?.nextTransition) || T.shortBridge;
      }

      const aiSchedule = normalizeUpcomingSchedule(rawTp.upcomingSchedule, 4)
        .filter(s => !isPersonaScriptedLine(s.event, personaName));
      let upcomingSchedule = aiSchedule;
      if (!upcomingSchedule.length && tfMode !== 'off') {
        if (!steeringChanged && prev.timePlan?.upcomingSchedule?.length) {
          upcomingSchedule = prev.timePlan.upcomingSchedule;
        } else {
          const fallbackSched = [];
          if (tfMode !== 'subtle') fallbackSched.push(T.schedNear(shortGoal));
          fallbackSched.push(T.schedMid(midTerm.objective));
          fallbackSched.push(T.schedLong(longTerm.endgame || longTerm.arc));
          upcomingSchedule = normalizeUpcomingSchedule(fallbackSched, 4);
        }
      }
      const cleanSpot = terminalLocationOf(payload.location || '');
      const stagnationNote = tfMode === 'off'
        ? ''
        : (payload.shouldAdvanceSceneNow
          ? cleanTruncatedNarrativeText(`동일 장면(${cleanSpot || '현재 위치'}) ${payload.sceneDwellTurns || 0}턴 체류 — 핵심 비트 마무리 후 시간·장면 전환 권장`, 240)
          : (Number(payload.sceneDwellTurns || 0) > 1 ? cleanTruncatedNarrativeText(`현재 장면 ${payload.sceneDwellTurns}턴째 진행 중 (전환 기준 ${effSteering.dwellThreshold || 5}턴)`, 240) : ''));

      let activeEnsemble = cleanTruncatedNarrativeText(rawCp.activeEnsemble || '', 380);
      if (isPersonaScriptedLine(activeEnsemble, personaName)) activeEnsemble = '';
      if (!activeEnsemble && ciMode !== 'off') {
        if (ensureArray(payload.focusCharacters).length >= 2) {
          activeEnsemble = T.ensembleMulti(payload.focusCharacters.slice(0, 3).join(', '));
        } else if (!steeringChanged && prev.castPlan?.activeEnsemble) {
          activeEnsemble = prev.castPlan.activeEnsemble;
        } else if (npcLead) {
          activeEnsemble = T.ensembleSingle(npcLead);
        }
      }

      let plannedAppearances = [];
      if (ciMode !== 'off') {
        const aiAppear = normalizePlannedAppearances(rawCp.plannedAppearances, 3)
          .filter(a => !isPersonaScriptedLine(a.rationale, personaName) && !isPersonaScriptedLine(a.interactionHook, personaName));
        if (aiAppear.length) {
          plannedAppearances = aiAppear;
        } else if (!steeringChanged && prev.castPlan?.plannedAppearances?.length) {
          plannedAppearances = prev.castPlan.plannedAppearances;
        } else if (ensureArray(payload.offSceneCastItems).length) {
          const maxFallbackCast = ciMode === 'active' ? 2 : 1;
          plannedAppearances = normalizePlannedAppearances(
            payload.offSceneCastItems.slice(0, maxFallbackCast).map(cand => ({
              character: cand.name,
              timing: T.appearTiming(ciMode),
              rationale: T.appearReason(cand.name, cand.summary),
              interactionHook: T.appearHook(cand.name, npcLead)
            })),
            3
          );
        }
      }

      return normalizeRoadmapState({
        autoDirection,
        autoGuardrails,
        longTerm,
        midTerm,
        shortTerm: {
          goal: shortGoal,
          timeSpan: shortTimeSpan,
          beats: shortBeats,
          transitionBridge,
          plannedAtTurn: Number(payload.turnIdx || 0)
        },
        timePlan: {
          stagnationNote,
          nextTransition,
          upcomingSchedule
        },
        castPlan: {
          activeEnsemble,
          plannedAppearances
        },
        emptyTurnStreak: Number(payload.emptyTurnStreak || prev.emptyTurnStreak || 0),
        steeringSig: effSteering.sig,
        lastUpdated: now(),
        source: planSource
      });
    };
    const prunePollutedLedgerConflicts = (ledger, personaName = '') => {
      const pname = textOf(personaName);
      if (!pname || !ledger || typeof ledger !== 'object') return 0;
      let removed = 0;
      if (Array.isArray(ledger.conflictTraces)) {
        const next = ledger.conflictTraces.filter((c) => {
          const hit = isPersonaScriptedLine(c?.label || '', pname);
          if (hit) removed += 1;
          return !hit;
        });
        if (removed > 0) ledger.conflictTraces = next;
      }
      return removed;
    };
    const isPlanRoleInverted = (rawPlan = {}, personaName = '') => {
      const pname = textOf(personaName);
      if (!pname || !rawPlan || typeof rawPlan !== 'object') return false;
      if (isPersonaScriptedLine(rawPlan.narrativeGoal, pname)) return true;
      if (isPersonaScriptedLine(rawPlan.primaryTension, pname)) return true;
      const beats = ensureArray(rawPlan.nextBeats).filter(Boolean);
      return beats.length > 0 && beats.every(b => isPersonaScriptedLine(b, pname));
    };
    const isDirectiveRoleInverted = (rawDir = {}, personaName = '', npcPool = []) => {
      const pname = textOf(personaName);
      if (!pname || !rawDir || typeof rawDir !== 'object') return false;
      if (isPersonaScriptedLine(rawDir.sceneMandate, pname)) return true;
      if (ensureArray(rawDir.forbiddenMoves).some(x => isNpcAgencyForbiddenLine(x, npcPool, pname))) return true;
      return false;
    };

    const DOOR_ACCESS_WORLD_RE = /(?:문[은이가을]?\s*(?:잠|열|닫|반쯤)|잠금|열림|열려|열렸|닫힘|닫혀|닫혔|\b(?:door|locked|unlocked|opened|closed)\b)/i;
    const stripQuotedDialogue = (text = '') => String(text || '').replace(/["“][^"”\n]*["”]|['‘][^'’\n]*['’]/g, ' ');
    const DOOR_LOCK_ACTION_RE = /(?:문을\s*(?:다시\s*)?잠그|문을\s*잠갔(?!어요|어\?|는지|냐|다며)|잠금장치[를을]?\s*(?:걸|잠)|걸쇠[를을]?\s*(?:걸|잠)|도어락[을를]?\s*(?:잠|걸)|문[이가]\s*잠겼(?!었)|문[이가]\s*잠금|\b(?:locked|bolted|latched)\s+(?:the\s+)?door\b)/gi;
    const DOOR_OPEN_ACTION_RE = /(?:문[을이가은]\s*(?:열었|열고|열리|열렸|열어|열며|반쯤\s*열린|반쯤\s*열려)|잠금[을이가]\s*(?:풀었|풀고|풀리|풀렸|해제)|열어젖|문틈에\s*발을\s*걸|나갔다\.\s*문이\s*닫히|\b(?:unlocked|unbolted|opened)\s+(?:the\s+)?door\b)/gi;
    const DOOR_LOCK_ASSERT_RE = /(?:문[은이가을]?\s*(?:잠긴|잠겨|잠금)|잠금[은이가]?\s*[^.;]*(?:유지|해제되지\s*않|풀리지\s*않)|문[이은]?\s*열리지\s*않|문\s*열림[은이가을]?\s*(?:확정하지\s*않|금지|보류|차단)|\bdoor\s+(?:is|remains|stays)\s+locked\b)/i;
    const USER_EXIT_OR_OPEN_RE = /(?:밖에서|밖으로|나가[자면볼지]|나갈|문을?\s*열|\b(?:outside|open\s+the\s+door|step\s+out|leave\s+the\s+room)\b)/i;
    const lastRegexIndex = (re, s = '') => {
      const str = String(s || '');
      if (!str) return -1;
      re.lastIndex = 0;
      let idx = -1;
      let m;
      while ((m = re.exec(str)) !== null) {
        idx = m.index;
        if (m[0].length === 0) re.lastIndex += 1;
      }
      return idx;
    };
    const doorTransitionInTurn = (turn = {}) => {
      const prose = [stripQuotedDialogue(turn.userText || ''), stripQuotedDialogue(turn.assistantText || '')].filter(Boolean).join('\n');
      const pLock = lastRegexIndex(DOOR_LOCK_ACTION_RE, prose);
      const pOpen = lastRegexIndex(DOOR_OPEN_ACTION_RE, prose);
      if (pLock >= 0 || pOpen >= 0) return pLock > pOpen ? 'locked' : 'unlocked';
      const metaText = [
        turn.packet?.s || turn.summary || '',
        ...ensureArray(turn.packet?.W).map(x => `${x.key} ${x.text}`),
        ...ensureArray(turn.packet?.N).map(x => `${x.key} ${x.text}`),
        ...ensureArray(turn.packet?.E).map(x => `${x.key} ${x.text}`)
      ].map(stripQuotedDialogue).filter(Boolean).join('\n');
      const mLock = lastRegexIndex(DOOR_LOCK_ACTION_RE, metaText);
      const mOpen = lastRegexIndex(DOOR_OPEN_ACTION_RE, metaText);
      if (mLock >= 0 || mOpen >= 0) return mLock > mOpen ? 'locked' : 'unlocked';
      return '';
    };
    const evaluateDoorLockState = (turns = []) => {
      let known = false;
      let locked = false;
      const ordered = ensureArray(turns).slice(-12).sort((a, b) => Number(a.turnIdx || 0) - Number(b.turnIdx || 0));
      for (const t of ordered) {
        const tr = doorTransitionInTurn(t);
        if (tr === 'locked') { known = true; locked = true; }
        else if (tr === 'unlocked') { known = true; locked = false; }
      }
      return { known, locked };
    };
    const stripFalseDoorLockFromDirective = (director = {}, allowLock = false) => {
      if (allowLock || !director || typeof director !== 'object') return director;
      const out = { ...director };
      for (const field of ['continuityLocks', 'stagingInstructions', 'pacingInstructions']) {
        out[field] = ensureArray(out[field]).filter(item => !DOOR_LOCK_ASSERT_RE.test(String(item || '')));
      }
      if (out.endingRequirement) {
        const trimmedEnd = String(out.endingRequirement).replace(/[·,/]\s*문\s*열림|문\s*열림\s*[·,/]\s*/g, '');
        const sentences = trimmedEnd.split(/(?<=[.!?。])\s+/).filter(s => textOf(s) && !DOOR_LOCK_ASSERT_RE.test(s));
        out.endingRequirement = textOf(sentences.join(' '));
      }
      return out;
    };

    // ── Planner input from the core's long-term memory ──
    const STORY_MOTIF_STOPWORDS = new Set([
      '시간', '정도', '소리', '사이', '자세', '모습', '생각', '그녀', '그것', '이번', '한번', '다시',
      '그대로', '조금', '아직', '계속', '먼저', '끝내', '대답', '사람', '이야기', '기분', '표정',
      '고개', '시선', '목소리', '숨결', '바닥', '공간', '안쪽', '바깥', '동안', '때문', '자리',
      '순간', '마음', '눈빛', '입술', '어깨', '가슴', '허리', '무릎', '발끝', '손끝', '손가락'
    ]);
    const detectStoryReactionStagnation = (turns = [], focusChars = [], personaName = '', currentBeatType = '') => {
      const recent = ensureArray(turns).slice(-4);
      if (recent.length < 3) return '';
      const nameTokens = new Set();
      [personaName, ...ensureArray(focusChars)].forEach((n) => {
        const s = textOf(n);
        if (s.length >= 2) {
          nameTokens.add(s);
          if (/^[가-힣]{3}$/.test(s)) nameTokens.add(s.slice(1));
        }
      });
      const regs = ['조건·거래 협상', '무표정·절제 단문', '수동 대기·체념'];
      const regHitByTurn = recent.map((t) => {
        const raw = String(t?.assistantText || '');
        const hit = new Set();
        if (/(?:조건|대신\s|순서를?\s*바꾸|풀어\s*주|그러면\s*(?:벗|할|말|알)|확인하고\s*가|약속\s*지켜|먼저\s*확인)/.test(raw)) hit.add('조건·거래 협상');
        if (/(?:무표정|목이\s*잠|잠긴\s*목|입을\s*다물|낮았다|숨을\s*한\s*번\s*골|표정을\s*지을)/.test(raw)) hit.add('무표정·절제 단문');
        if (/(?:여기\s*앉아\s*있|가만히\s*(?:보|앉|서)|체념|벽에\s*기댄\s*채)/.test(raw)) hit.add('수동 대기·체념');
        return hit;
      });
      const regNotes = [];
      for (const reg of regs) {
        const hits = regHitByTurn.filter(s => s.has(reg)).length;
        if (hits >= 3) regNotes.push(`${reg}(${hits}턴)`);
      }
      const motifCounts = new Map();
      for (const t of recent) {
        const noQ = String(t?.assistantText || '').replace(/["“][^"”\n]*["”]|['‘][^'’\n]*['’]/g, ' ');
        const seenTurn = new Set();
        for (const tok of (noQ.match(/[가-힣]{2,7}/g) || [])) {
          const stem = tok.replace(/(?:으로|에서|까지|부터|처럼|보다|하고|에게|한테|과|와|은|는|이|가|을|를|의|에|도|만|로)$/, '');
          if (stem.length < 2 || stem.length > 5 || STORY_MOTIF_STOPWORDS.has(stem) || nameTokens.has(stem)) continue;
          if (/(?:했다|한다|였다|이다|있었|없었|않았|됐다|같았|보였|들렸|나왔|갔|왔)$/.test(stem)) continue;
          if (seenTurn.has(stem)) continue;
          seenTurn.add(stem);
          motifCounts.set(stem, (motifCounts.get(stem) || 0) + 1);
        }
      }
      const motifNotes = [...motifCounts.entries()]
        .filter(([, cnt]) => cnt >= 3)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([m]) => m);
      const parts = [];
      if (regNotes.length) parts.push(`repeated coping register: ${regNotes.join(', ')}`);
      if (motifNotes.length >= 2) parts.push(`repeated background motifs: ${motifNotes.join(', ')}`);
      if (!parts.length) return '';
      if (currentBeatType === 'confrontation') parts.push('consecutive confrontation loop');
      return `${parts.join(' | ')} — Vary the NPC's expression strictly within their canonical Entity Core / Lorebook personality and behavioral range (e.g., an in-character emotional crack, hesitation, physical tell, or subtle shift in focus grounded in their coreMind/fear/mask — NEVER out-of-character boldness, arrogance, or sarcasm) and drop overused background motifs.`;
    };

    // ── Entity Core & Lorebook context loaders (canonical character & setting ground truth) ──
    const expandNameTokens = (names = []) => {
      const out = [];
      const seen = new Set();
      const add = (raw) => {
        const s = textOf(raw);
        if (!s || s.length < 2) return;
        const low = s.toLowerCase();
        if (seen.has(low)) return;
        seen.add(low);
        out.push(s);
      };
      for (const raw of ensureArray(names)) {
        const clean = stripEntityQualifier(textOf(raw));
        add(clean);
        if (/^[가-힣]{3}$/.test(clean)) add(clean.slice(1));
      }
      return out;
    };

    const loadEntityCoreContext = async (scopeId, snapshot = null, focusChars = [], recentText = '', personaName = '', opts = {}) => {
      let st = null;
      let edits = null;
      const scopeCandidates = uniqueTexts([scopeId, snapshot?.chatKey, 'global'].filter(Boolean), 4);
      try {
        const ecSvc = sdk.services?.get?.('entityCore') || (typeof globalThis !== 'undefined' ? globalThis.LIBRA_EntityCoreAPI : null);
        if (typeof ecSvc?.getState === 'function') {
          for (const sid of scopeCandidates) {
            const got = await ecSvc.getState(sid).catch(() => null);
            if (got && got.entities && Object.keys(got.entities).length) { st = got; break; }
          }
        }
      } catch (_) {}
      if (!st && typeof sdk.ipc?.post === 'function') {
        try {
          for (const sid of scopeCandidates) {
            const ipcRes = await sdk.ipc.post('libra.entity.core', 'overseer', { cmd: 'getSnapshot', scopeId: sid }, { timeoutMs: 2200 }).catch(() => null);
            const candSt = ipcRes?.state || ipcRes?.data?.state || null;
            if (candSt && candSt.entities && Object.keys(candSt.entities).length) {
              st = candSt;
              if (!edits && ipcRes?.edits && typeof ipcRes.edits === 'object') edits = ipcRes.edits;
              break;
            }
          }
        } catch (_) {}
      }
      try {
        const apiHost = getHostApi();
        const ps = apiHost?.pluginStorage;
        if (ps && typeof ps.getItem === 'function') {
          for (const sid of scopeCandidates) {
            if (!st) {
              const rawSt = await ps.getItem(`libra:ext:v2:libra.entity.core:${sid}:state`).catch(() => null);
              const parsed = typeof rawSt === 'string' ? parseLooseJson(rawSt) : rawSt;
              if (parsed && parsed.entities && Object.keys(parsed.entities).length) st = parsed;
            }
            if (!edits) {
              const rawEd = await ps.getItem(`libra:ext:v2:libra.entity.core:${sid}:edits`).catch(() => null);
              const parsedEd = typeof rawEd === 'string' ? parseLooseJson(rawEd) : rawEd;
              if (parsedEd && typeof parsedEd === 'object') edits = parsedEd;
            }
            if (st && edits) break;
          }
        }
      } catch (_) {}
      if (!st || !st.entities || typeof st.entities !== 'object') return opts?.includeRoster ? { lines: [], offSceneCandidates: [] } : [];

      const personaKey = normalizeKey(personaName || edits?.personaName || st?.meta?.personaName || '');
      const focusTokens = expandNameTokens(focusChars).map(t => t.toLowerCase());
      const recentLow = String(recentText || '').toLowerCase();
      const pins = (edits && typeof edits.pins === 'object' && edits.pins) ? edits.pins : {};

      const scored = [];
      for (const ent of Object.values(st.entities)) {
        if (!ent || typeof ent !== 'object') continue;
        const ek = String(ent.key || '').toLowerCase();
        if (ek === '@persona') continue;
        const name = textOf(ent.name);
        if (!name) continue;
        const nk = normalizeKey(name);
        if (personaKey && nk === personaKey) continue;
        const pin = pins[ent.key] || pins[ek] || null;
        if (pin && pin.hidden) continue;

        const entTokens = expandNameTokens([name, ...ensureArray(ent.aliases)]).map(t => t.toLowerCase());
        let score = 0;
        if (entTokens.some(t => focusTokens.includes(t))) score += 100;
        else if (entTokens.some(t => t.length >= 2 && recentLow.includes(t))) score += 45;
        else score += Math.min(20, Number(ent.lastSeenTurn || 0) > 0 ? 10 : 0);

        const p = ent.profile && typeof ent.profile === 'object' ? ent.profile : {};
        const branches = ent.branches && typeof ent.branches === 'object' ? ent.branches : {};
        const pickField = (field, branchKey = '') => {
          const fromPin = textOf(pin && typeof pin[field] === 'string' ? pin[field] : '');
          if (fromPin) return fromPin;
          const fromProf = textOf(p[field] || '');
          if (fromProf) return fromProf;
          if (branchKey && Array.isArray(branches[branchKey]) && branches[branchKey].length) {
            const last = branches[branchKey][branches[branchKey].length - 1];
            return textOf(typeof last === 'string' ? last : (last?.text || last?.value || ''));
          }
          return '';
        };

        const parts = [];
        const addPart = (label, val, maxLen = 110) => {
          const v = compactText(val, maxLen);
          if (v) parts.push(`${label}=${v}`);
        };
        addPart('coreMind', pickField('coreMind'), 120);
        addPart('persona', pickField('persona'), 110);
        addPart('psyche', pickField('psyche'), 110);
        addPart('range', pickField('range'), 130);
        addPart('voice', pickField('voice'), 110);
        addPart('desire', pickField('desire', 'desire'), 90);
        addPart('fear', pickField('fear', 'fear'), 90);
        addPart('wound', pickField('wound', 'wound'), 90);
        addPart('mask', pickField('mask', 'mask'), 90);
        addPart('innerTension', pickField('innerTension'), 100);
        const agenda=pickField('agenda');
        addPart('agenda', agenda, 100);
        const locks = uniqueTexts([...ensureArray(p.continuityLocks), ...ensureArray(ent.locks)], 2).map(x => compactText(x, 80));
        if (locks.length) parts.push(`locks=${locks.join('; ')}`);
        if (!parts.length) continue;

        const isOnScene = entTokens.some(t => focusTokens.includes(t));
        const briefRole = compactText(
          [pickField('persona') || pickField('coreMind'), pickField('agenda') || pickField('desire', 'desire'), ent.location ? `위치:${textOf(ent.location)}` : '']
            .filter(Boolean)
            .join(' · '),
          160
        );
        scored.push({
          score,
          name,
          isOnScene,
          lastSeenTurn: Math.max(0, Number(ent.lastSeenTurn || 0)),
          briefRole,
          agenda:compactText(agenda,90),
          line: compactText(`${name}: ${parts.join(' | ')}`, 520)
        });
      }

      scored.sort((a, b) => b.score - a.score);
      const lines = [];
      let used = 0;
      const MAX_TOTAL = 2400;
      for (const item of scored.slice(0, 6)) {
        if (item.score <= 0 && lines.length >= 2) break;
        if (used + item.line.length > MAX_TOTAL && lines.length > 0) break;
        lines.push(item.line);
        used += item.line.length + 3;
      }
      if (opts?.includeRoster) {
        const offSceneCandidates = scored
          .filter(it => !it.isOnScene && it.briefRole)
          .slice(0, 6)
          .map(it => ({
            name: it.name,
            lastSeenTurn: it.lastSeenTurn,
            summary: it.briefRole,
            source: 'entityCore'
          }));
        return { lines, offSceneCandidates,agendas:scored.filter(x=>x.agenda&&!stageSecret.test(x.agenda)).slice(0,12).map(x=>({name:x.name,step:x.agenda})) };
      }
      return lines;
    };

    const LIBRA_INTERNAL_LORE_RE = /^(?:lmai_|\[?LIBRA\b|libra_hand_summary|libra_memory)/i;
    const cleanOpeningGreetingText = (raw = '') => textOf(
      String(raw || '')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<[^>]{1,120}>/g, ' ')
    );
    const loadLorebookAndOpeningContext = async (focusChars = [], recentText = '', personaName = '') => {
      const apiHost = getHostApi();
      if (!apiHost) return { entries: [], characterName: '', openingScene: '', loreCastCandidates: [] };
      let ch = null;
      let chatObj = null;
      try {
        const ci = typeof apiHost.getCurrentCharacterIndex === 'function' ? await apiHost.getCurrentCharacterIndex().catch(() => 0) : 0;
        const chi = typeof apiHost.getCurrentChatIndex === 'function' ? await apiHost.getCurrentChatIndex().catch(() => 0) : 0;
        ch = typeof apiHost.getCharacterFromIndex === 'function'
          ? await apiHost.getCharacterFromIndex(ci).catch(() => null)
          : (typeof apiHost.getCharacter === 'function' ? await apiHost.getCharacter().catch(() => null) : null);
        if (typeof apiHost.getChatFromIndex === 'function') {
          chatObj = await apiHost.getChatFromIndex(ci, chi).catch(() => null);
        }
      } catch (_) {}
      if (!ch && !chatObj) return { entries: [], characterName: '', openingScene: '', loreCastCandidates: [] };

      const charName = textOf(ch?.name || '');
      const firstTurnMessage = ensureArray(chatObj?.message).find(m => ['user', 'char', 'assistant', 'model'].includes(m?.role));
      const firstChatMsg = firstTurnMessage?.role === 'user' ? null : firstTurnMessage;
      const openingRaw = firstChatMsg?.data ?? firstChatMsg?.content ?? ch?.firstMessage ?? ch?.firstMes ?? '';
      const openingScene = compactText(cleanOpeningGreetingText(openingRaw), 2200);

      const rawEntries = [];
      if (ch?.personality) rawEntries.push({ label: `${charName || 'Character'} 성격`, key: charName, secondkey: '', content: textOf(ch.personality), source: 'character', alwaysActive: false });
      if (ch?.description) rawEntries.push({ label: `${charName || 'Character'} 설정`, key: charName, secondkey: '', content: textOf(ch.description), source: 'character', alwaysActive: false });
      if (ch?.scenario) rawEntries.push({ label: '시나리오', key: charName, secondkey: '', content: textOf(ch.scenario), source: 'character', alwaysActive: false });
      const pushLoreList = (list, source) => {
        for (const item of ensureArray(list)) {
          if (!item || typeof item !== 'object') continue;
          const content = textOf(item.content || '');
          if (!content) continue;
          const key = textOf(item.key || '');
          const secondkey = textOf(item.secondkey || '');
          const comment = textOf(item.comment || '');
          if (LIBRA_INTERNAL_LORE_RE.test(comment) || LIBRA_INTERNAL_LORE_RE.test(key)) continue;
          const label = comment || key.split(',')[0]?.trim() || `${source} lore`;
          rawEntries.push({ label, key, secondkey, content, source, alwaysActive: Boolean(item.alwaysActive) });
        }
      };
      pushLoreList(ch?.globalLore, 'global');
      pushLoreList(ch?.lorebook, 'global');
      pushLoreList(chatObj?.localLore, 'local');
      if (!rawEntries.length) return { entries: [], characterName: charName, openingScene, loreCastCandidates: [] };

      const seedFocus = ensureArray(focusChars).length ? focusChars : (charName ? [charName] : []);
      const focusTokens = expandNameTokens(seedFocus).map(t => t.toLowerCase());
      const personaKey = normalizeKey(personaName || '');
      const recentLow = String(recentText || openingScene || '').toLowerCase();

      const scored = [];
      const seenSig = new Set();
      for (const e of rawEntries) {
        const sig = normalizeKey(e.content.slice(0, 120));
        if (!sig || seenSig.has(sig)) continue;
        seenSig.add(sig);

        const keys = `${e.key},${e.secondkey}`.split(',').map(k => textOf(k).toLowerCase()).filter(k => k.length >= 2);
        const labelLow = e.label.toLowerCase();
        const contentLow = e.content.toLowerCase();
        if (personaKey && !focusTokens.length && normalizeKey(e.label) === personaKey) continue;

        let score = 0;
        const focusKeyHit = focusTokens.some(ft => keys.some(k => k.includes(ft) || ft.includes(k)) || labelLow.includes(ft));
        const focusBodyHit = !focusKeyHit && focusTokens.some(ft => ft.length >= 2 && contentLow.includes(ft));
        const recentKeyHit = keys.some(k => recentLow.includes(k));
        if (focusKeyHit) score += 60;
        if (focusBodyHit) score += 28;
        if (recentKeyHit) score += 22;
        if (e.source === 'character') score += (e.label.includes('성격') ? 24 : 16);
        if (e.alwaysActive) score += 10;
        if (score <= 0) continue;

        scored.push({
          score,
          line: `[${compactText(e.label, 48)}]: ${compactText(e.content, 500)}`
        });
      }

      scored.sort((a, b) => b.score - a.score);
      const lines = [];
      let used = 0;
      const MAX_TOTAL = 2600;
      for (const item of scored.slice(0, 6)) {
        if (used + item.line.length > MAX_TOTAL && lines.length > 0) break;
        lines.push(item.line);
        used += item.line.length + 3;
      }
      const CHAR_LORE_HINT_RE = /(?:이름|성명|본명|성격|역할|소속|직위|관계|특징|말투|\b(?:name|role|occupation|personality|affiliation|relationship|age)\b)\s*[:：=]/i;
      const NON_PERSON_LABEL_RE = /(?:세계관|배경|시스템|규칙|상태창|명령어|매뉴얼|지침|장소|지역|아이템|스킬|마법|연표|역사|용어|사전|코드|변수|asset|maid|status|system|rule|world|setting|location|glossary)/i;
      const cleanCandName = (s = '') => {
        const stripped = stripEntityQualifier(textOf(s))
          .replace(/^(?:등장인물|인물|캐릭터|프로필|설정|소개|character|npc)\s*[:：·\-–—]\s*/i, '')
          .replace(/\s+(?:설정|프로필|소개|정보|시트|관계|성격)$/, '')
          .trim();
        if (!stripped || stripped.length < 2 || stripped.length > 18) return '';
        if (NON_PERSON_LABEL_RE.test(stripped) || UNNAMED_EXTRA_RE.test(stripped)) return '';
        if (!/^(?:[가-힣]{2,6}|[A-Za-z][A-Za-z\s.'-]{1,17}|[぀-ヿ一-鿿]{2,8})$/.test(stripped)) return '';
        return stripped;
      };
      const loreCastCandidates = [];
      const seenCast = new Set([...focusTokens, personaKey].filter(Boolean));
      for (const e of rawEntries) {
        if (e.source === 'character' || e.content.startsWith('{"')) continue;
        if (NON_PERSON_LABEL_RE.test(e.label)) continue;
        const bodyNameM = /(?:^|[\r\n•\-*])\s*(?:이름|성명|본명|name)\s*[:：=]\s*([가-힣]{2,6}|[A-Za-z][A-Za-z\s]{1,16})/im.exec(e.content);
        const candName = cleanCandName(bodyNameM?.[1] || '') || (CHAR_LORE_HINT_RE.test(e.content) ? (cleanCandName(e.label) || cleanCandName(e.key.split(',')[0] || '')) : '');
        const ck = normalizeKey(candName);
        if (!candName || !ck || seenCast.has(ck)) continue;
        if (focusTokens.some(ft => ft.length >= 2 && (ck.includes(ft) || ft.includes(ck)))) continue;
        seenCast.add(ck);
        loreCastCandidates.push({
          name: candName,
          lastSeenTurn: 0,
          summary: compactText(e.content.replace(/\s+/g, ' '), 150),
          source: 'lorebook'
        });
        if (loreCastCandidates.length >= 6) break;
      }

      return { entries: lines, characterName: charName, openingScene, loreCastCandidates };
    };
    const loadLorebookContext = async (focusChars = [], recentText = '', personaName = '') =>
      (await loadLorebookAndOpeningContext(focusChars, recentText, personaName)).entries;

    const VOLATILE_CHAR_ATTR_RE = /^(?:status|location|emotion|mood|pose|action|state|상태|위치|감정|기분|자세|행동)$/i;
    const buildPlannerPayload = (state, snapshot, personaName = '', extraContext = {}) => {
      const turns = ensureArray(snapshot?.activeTurns).map(turnViewOf).sort((a, b) => a.turnIdx - b.turnIdx);
      const anchoredRecentTurns = anchoredTailByTurn(turns, 8, 4, 16);
      const latest = turns[turns.length - 1] || null;
      const latestTurnIdx = Number(latest?.turnIdx || 0);
      const doorEval = evaluateDoorLockState(turns);
      const cs = snapshot?.continuityState || {};
      const characters = ensureArray(cs.characters).slice(0, 14).map((c) => {
        const entries = Object.entries(c?.state || {}).filter(([k, v]) => textOf(v) && textOf(v) !== textOf(k));
        const stableEntries = entries.filter(([k]) => !VOLATILE_CHAR_ATTR_RE.test(k));
        const volatileEntries = entries.filter(([k]) => VOLATILE_CHAR_ATTR_RE.test(k));
        const attrs = [...stableEntries, ...volatileEntries].slice(0, 8)
          .map(([k, v]) => `${k}=${compactText(v, 90)}`).join('; ');
        return attrs ? `${c.name}: ${attrs}` : textOf(c?.name);
      }).filter(Boolean);
      const relationLines = uniqueTexts([
        ...ensureArray(cs.relationships).map(r => `${r.subjectName} -> ${r.targetName} (${r.dimension}): ${textOf(r?.state?.value)}`),
        ...anchoredRecentTurns.flatMap(t => t.packet.E.filter(e => RELATION_KEY.test(e.key)).map(e => `${e.key}: ${e.text}`))
      ], 14);
      const seenDoorSubjects = new Set();
      const recentTurnWorldLines = [];
      for (const t of turns.slice(-8).slice().reverse()) {
        const tag = t.turnIdx === latestTurnIdx && latestTurnIdx > 0 ? `[T${t.turnIdx} current]` : `[T${t.turnIdx}]`;
        for (const w of t.packet.W) {
          if (!w || !w.text || w.text === w.key) continue;
          const isDoor = DOOR_ACCESS_WORLD_RE.test(`${w.key} ${w.text}`);
          const doorSubjKey = normalizeKey(w.key) || normalizeKey(t.packet.loc) || 'world';
          if (isDoor) {
            if (seenDoorSubjects.has(doorSubjKey)) continue;
            seenDoorSubjects.add(doorSubjKey);
          }
          recentTurnWorldLines.push(`${tag} ${w.key}: ${w.text}`);
        }
      }
      const persistentWorldLines = ensureArray(cs.world).slice(0, 8).map((w) => {
        const wKey = normalizeKey(w?.name || '');
        const values = Object.entries(w?.state || {})
          .filter(([k, v]) => textOf(v) && textOf(v) !== textOf(k) && textOf(v) !== textOf(w?.name))
          .map(([, v]) => textOf(v))
          .filter((v) => {
            if (!DOOR_ACCESS_WORLD_RE.test(v)) return true;
            if (seenDoorSubjects.has(wKey)) return false;
            if (doorEval.known && !doorEval.locked && /잠(겼|겨|긴|금)|\blocked\b/i.test(v)) return false;
            return true;
          })
          .slice(0, 3);
        return values.length ? `${w.name}: ${values.join('; ')}` : '';
      }).filter(Boolean);
      const worldLines = dedupeContained([
        ...persistentWorldLines,
        ...recentTurnWorldLines.reverse().slice(-6)
      ], 14);
      const resolvedByTurn = turns
        .filter(t => ensureArray(t?.packet?.resolved).length > 0)
        .map(t => ({ turnIdx: Number(t.turnIdx || 0), matcher: buildResolvedKeyMatcher(t.packet.resolved) }))
        .filter(x => Boolean(x.matcher));
      const closedMarkAuditLabels = [
        ...Object.entries(state?.marks || {}).filter(([, m]) => m && m.status !== 'open').map(([k, m]) => m.label || k.slice(2)),
        ...Object.entries(state?.auditResolutions || {}).filter(([k, a]) => a && state?.marks?.[k]?.status !== 'open').map(([k, a]) => a.label || k.slice(2))
      ].filter(Boolean);
      const closedMarkAuditMatcher = buildResolvedKeyMatcher(closedMarkAuditLabels);
      const globalClosedLabels = uniqueTexts([
        ...closedMarkAuditLabels,
        ...ensureArray(cs?.narrative?.resolvedThreads).map(r => textOf(r?.key || r)),
        ...ensureArray(state?.ledger?.conflictTraces).filter(c => c?.status === 'resolved').map(c => c.label),
        ...ensureArray(state?.ledger?.payoffTracker).filter(p => p?.status === 'paid').map(p => p.label)
      ], 128);
      const globalClosedMatcher = buildResolvedKeyMatcher(globalClosedLabels);
      const isTurnHookAlreadyClosed = (hookText, hookTurn) => {
        if (globalClosedMatcher && globalClosedMatcher(hookText)) return true;
        return resolvedByTurn.some(r => r.turnIdx >= Number(hookTurn || 0) && r.matcher(hookText));
      };
      const SCHED_THREAD_RE = /\b\d{4}-\d{2}-\d{2}\b|\b(?:[01]?\d|2[0-3]):[0-5]\d\b|기한|마감|시한|자정|전까지|까지|deadline|timer/i;
      const cfg = settings();
      const softFadeTurns = Math.max(4, Math.round(Number(cfg?.dormantAfterTurns || 12) * 0.75));
      const manualOpenLabels = ensureArray(state?.ledger?.payoffTracker).filter(p => p?.manualOpen === true).map(p => p.label).filter(Boolean);
      const manualOpenMatcher = manualOpenLabels.length ? buildResolvedKeyMatcher(manualOpenLabels) : null;
      const threadCandidates = [
        ...ensureArray(cs?.narrative?.openThreads)
          .map(t => ({ txt: formatPacketPair(t?.key || t, t?.text || ''), turnIdx: Number(t?.turnIdx || 0) })),
        ...anchoredRecentTurns.flatMap(t => t.packet.P
          .map(p => ({ txt: formatPacketPair(p.key, p.text), turnIdx: Number(t.turnIdx || 0) })))
      ].filter((x) => {
        if (!x.txt || isTurnHookAlreadyClosed(x.txt, x.turnIdx)) return false;
        if (manualOpenMatcher && manualOpenMatcher(x.txt)) return true;
        if (latestTurnIdx > 0 && x.turnIdx > 0 && (latestTurnIdx - x.turnIdx) >= softFadeTurns && !SCHED_THREAD_RE.test(x.txt)) return false;
        return true;
      }).sort((a, b) => Number(b.turnIdx || 0) - Number(a.turnIdx || 0));
      const review=sceneReview(state,cfg,{},personaName);
      const openThreads = dedupeContained(threadCandidates.map(x => x.txt).filter(x=>!review.held.includes(stageKey(x))), 10);
      const rawGroups = filterStageGroups(buildGuidanceItems(state.ledger, cfg, latestTurnIdx),review);
      const cleanPersona = textOf(personaName || state.meta?.personaName || '');
      const ledgerGroups = cleanPersona ? {
        ...rawGroups,
        unresolvedTensions: rawGroups.unresolvedTensions.filter(c => !isPersonaScriptedLine(c?.label || '', cleanPersona))
      } : rawGroups;
      const effSteering = extraContext?.effSteering || resolveEffectiveSteering(state, cfg);
      const openingScene = textOf(extraContext?.openingScene || '');
      const characterName = textOf(extraContext?.characterName || '');
      const lang = detectStoryLang([
        latest?.userText,
        latest?.assistantText,
        ...turns.slice(-4).map(t => t.packet.s || t.summary || t.assistantText),
        ...ensureArray(snapshot?.episodes).slice(-2).map(ep => ep?.packet?.s || ep?.summary),
        effSteering.userDirection,
        ...ensureArray(effSteering.userGuardrails),
        openingScene,
        ...ensureArray(extraContext?.loreEntries).slice(0, 2)
      ]);
      const rawFocus = ensureArray(latest?.packet?.cast).length
        ? latest.packet.cast
        : (characterName ? [characterName] : ensureArray(cs.characters).slice(0, 3).map(c => c?.name));
      const focusChars = filterNpcFocusChars(rawFocus, personaName);
      const varietyAlert = detectStoryReactionStagnation(
        turns,
        focusChars,
        personaName,
        state?.director?.beatTypeToExecute || state?.author?.recommendedBeatType || ''
      );
      const allEps = ensureArray(snapshot?.episodes).filter(ep => textOf(ep?.packet?.s || ep?.summary || ''));
      const recentEps = anchoredTail(allEps, 8, 4);
      const earlierEps = allEps.slice(0, Math.max(0, allEps.length - recentEps.length));
      const earlierArcs = earlierEps.slice(-16).map(ep => `EP${ep?.seq ?? '?'}: ${compactText(ep?.packet?.s || ep?.summary || '', 110)}`);
      const episodes = recentEps.map(ep => `EP${ep?.seq ?? '?'}: ${compactText(ep?.packet?.s || ep?.summary || '', 300)}`).filter(line => !/:\s*$/.test(line));
      let trailingEmptyTurns = 0;
      for (let i = turns.length - 1; i >= 0; i -= 1) {
        if (!textOf(turns[i].userText)) trailingEmptyTurns += 1;
        else break;
      }
      const emptyTurnStreak = Math.max(trailingEmptyTurns, Number(state?.roadmap?.emptyTurnStreak || 0));

      const curLoc = terminalLocationOf(latest?.packet?.loc || state?.meta?.lastSceneLoc || '');
      let computedDwell = 0;
      for (let i = turns.length - 1; i >= 0; i -= 1) {
        const t = turns[i];
        const rawTLoc = textOf(t?.packet?.loc || '');
        const tLoc = terminalLocationOf(rawTLoc);
        if (i < turns.length - 1) {
          const nextT = turns[i + 1];
          const nextRaw = textOf(nextT?.packet?.loc || '');
          const nextMoved = /(?:→|->|⇒)/.test(nextRaw) && (() => {
            const segs = nextRaw.split(/\s*(?:→|->|⇒)\s*/).map(textOf).filter(Boolean);
            return segs.length >= 2 && normalizeKey(segs[0]) !== normalizeKey(segs[segs.length - 1]);
          })();
          if (nextMoved) break;
          if (!isSameSceneLocation(tLoc || curLoc, terminalLocationOf(nextRaw) || curLoc)) break;
          if (didStoryClockJump(t?.packet?.time || '', nextT?.packet?.time || '')) break;
        }
        computedDwell += 1;
        const selfMoved = /(?:→|->|⇒)/.test(rawTLoc) && (() => {
          const segs = rawTLoc.split(/\s*(?:→|->|⇒)\s*/).map(textOf).filter(Boolean);
          return segs.length >= 2 && normalizeKey(segs[0]) !== normalizeKey(segs[segs.length - 1]);
        })();
        if (selfMoved) break;
      }
      const sceneDwellTurns = Math.max(computedDwell, (curLoc && isSameSceneLocation(curLoc, state?.meta?.lastSceneLoc)) ? Number(state?.meta?.sceneDwellTurns || 0) : 0);
      const dwellThreshold = Number(effSteering?.dwellThreshold || TIME_FLOW_DWELL_TURNS[effSteering?.timeFlow || 'balanced'] || 5);
      const shouldAdvanceSceneNow = effSteering?.timeFlow !== 'off' && sceneDwellTurns >= dwellThreshold;

      const focusNormSet = new Set(expandNameTokens(focusChars).map(normalizeKey).filter(Boolean));
      const personaNorm = normalizeKey(cleanPersona);
      const isExcludedCast = (nm = '') => {
        const nk = normalizeKey(nm);
        if (!nk || (personaNorm && nk === personaNorm)) return true;
        if (storyPersonaAliasCache.some(a => normalizeKey(a) === nk)) return true;
        if (['user', '유저', '사용자', '주인공', '페르소나'].includes(nk)) return true;
        return [...focusNormSet].some(fk => fk === nk || (Math.min(fk.length, nk.length) >= 2 && (fk.includes(nk) || nk.includes(fk))));
      };
      const offSceneMap = new Map();
      const pushOffScene = (name, summary, lastSeenTurn = 0, source = '') => {
        const cleanNm = stripEntityQualifier(textOf(name));
        const nk = normalizeKey(cleanNm);
        if (!cleanNm || !nk || isExcludedCast(cleanNm) || UNNAMED_EXTRA_RE.test(cleanNm)) return;
        const prevCand = offSceneMap.get(nk);
        const sumTxt = compactText(summary || '', 160);
        if (!prevCand) {
          offSceneMap.set(nk, { name: cleanNm, summary: sumTxt, lastSeenTurn: Number(lastSeenTurn || 0), source });
        } else if (sumTxt && (!prevCand.summary || sumTxt.length > prevCand.summary.length)) {
          prevCand.summary = sumTxt;
          prevCand.lastSeenTurn = Math.max(prevCand.lastSeenTurn, Number(lastSeenTurn || 0));
        }
      };
      ensureArray(extraContext?.offSceneEntityCandidates).forEach(c => pushOffScene(c.name, c.summary, c.lastSeenTurn, 'entityCore'));
      ensureArray(cs.characters).forEach((c) => {
        if (!c?.name || isExcludedCast(c.name)) return;
        const stPairs = Object.entries(c.state || {}).slice(0, 4).map(([k, v]) => `${k}=${compactText(v, 50)}`).join('; ');
        pushOffScene(c.name, stPairs || '이전 등장 인물', Number(c.lastTurn || 0), 'continuity');
      });
      ensureArray(extraContext?.loreCastCandidates).forEach(c => pushOffScene(c.name, c.summary, 0, 'lorebook'));

      const relRows = ensureArray(cs.relationships);
      for (const cand of offSceneMap.values()) {
        const relHits = relRows
          .filter(r => normalizeKey(r?.subjectName) === normalizeKey(cand.name) || normalizeKey(r?.targetName) === normalizeKey(cand.name))
          .slice(0, 2)
          .map(r => `${r.subjectName}->${r.targetName}(${r.dimension}:${compactText(r?.state?.value || '', 40)})`);
        if (relHits.length) {
          cand.summary = compactText(`${cand.summary ? `${cand.summary} | ` : ''}관계: ${relHits.join(', ')}`, 190);
        }
      }
      const offSceneCastItems = [...offSceneMap.values()].slice(0, 6);
      const offSceneCast = offSceneCastItems.map((c) => {
        const absent = (latestTurnIdx > 0 && c.lastSeenTurn > 0 && latestTurnIdx >= c.lastSeenTurn)
          ? ` (마지막 등장: T${c.lastSeenTurn}, ${latestTurnIdx - c.lastSeenTurn}턴 전)`
          : (c.source === 'lorebook' ? ' (로어북 미등장/대기 설정 인물)' : '');
        return `${c.name}${absent}: ${c.summary || '세계관 등장인물'}`;
      });

      const npcMutualRelations = uniqueTexts(
        relRows
          .filter((r) => {
            const sKey = normalizeKey(r?.subjectName);
            const tKey = normalizeKey(r?.targetName);
            if (!sKey || !tKey) return false;
            if (personaNorm && (sKey === personaNorm || tKey === personaNorm)) return false;
            return true;
          })
          .map(r => `${r.subjectName} <-> ${r.targetName} (${r.dimension}): ${compactText(r?.state?.value || '', 80)}`),
        8
      );

      const worldClockLines = uniqueTexts([
        ...ensureArray(extraContext?.worldClockLines),
        ...openThreads.filter(t => SCHED_THREAD_RE.test(t)),
        ...ensureArray(state?.ledger?.conflictTraces).filter(c => c && !['resolved', 'dormant'].includes(c.status) && c.type === 'deadline').map(c => c.label)
      ], 6);

      return {
        lang,
        personaName: cleanPersona,
        characterName,
        openingScene,
        effSteering,
        emptyTurnStreak,
        sceneDwellTurns,
        dwellThreshold,
        shouldAdvanceSceneNow,
        offSceneCastItems,
        offSceneCast,
        npcMutualRelations,
        worldClockLines,
        turnIdx: latest?.turnIdx || state.meta.lastTurnIdx,
        latestTurnId: latest?.id || '',
        doorEval,
        userText: latest?.userText || '',
        assistantText: latest?.assistantText || '',
        isEmptyInput: !textOf(latest?.userText),
        location: curLoc || latest?.packet.loc || '',
        sceneTime: textOf(cs?.narrative?.sceneTime || latest?.packet.time || ''),
        focusCharacters: focusChars,
        varietyAlert,
        recentTurns: anchoredTailByTurn(turns, 12, 8).map(t => `T${t.turnIdx}: ${compactText(t.packet.s || t.summary || t.userText, 260)}`),
        earlierArcs,
        episodes,
        characters,
        entityProfiles: ensureArray(extraContext?.entityProfiles),
        actionLinks:ensureArray(extraContext?.agendas).flatMap(e=>{
          const a=state.weave.actions.find(x=>normalizeKey(x.name)===normalizeKey(e.name)&&!x.secret);
          if(!a||!['계획','진행','실패'].includes(a.phase))return [];
          if(a.phase==='실패')return [a.name+' · prior attempt failed. Adapt the method to the character’s agenda, do not replay it.'];
          if(!a.goal||a.goal===a.step||a.step===e.step)return [];
          return [a.name+' · consider the recorded next step only if consistent with the active agenda. No assumed outcome.'];
        }).slice(0,2),
        loreEntries: ensureArray(extraContext?.loreEntries),
        relationLines,
        worldLines,
        openThreads,
        continuityLocks: uniqueTexts(cs?.narrative?.continuityLocks || [], 14),
        arcHint: compactText(ensureArray(cs?.narrative?.activeArcs).slice(-1)[0]?.summary || '', 160),
        ledgerTensions: ledgerGroups.unresolvedTensions.map(c => c.label),
        ledgerText: buildLedgerPromptText(ledgerGroups, { ...settings(), guidanceMaxItems: 18, guidanceMaxChars: 4000 })
      };
    };
    const buildSharedStoryContext = (payload) => {
      const latestResp = payload.assistantText
        ? (payload.assistantText.length > 3200
          ? `…${payload.assistantText.slice(-3200).trim()}`
          : compactText(payload.assistantText, 3200))
        : '';
      const userLabel = payload.personaName || 'user';
      const targetNpcs = payload.focusCharacters.length ? payload.focusCharacters.join(', ') : '(active scene NPCs)';
      const eff = payload.effSteering || {};
      const steeringLines = [
        '[USER STEERING & AUTONOMOUS NARRATIVE MANDATE]',
        eff.hasUserDirection
          ? `- User Direction (CANON COMPASS — realize across Short/Mid/Long-term roadmap): ${eff.userDirection}`
          : '- User Direction: (not specified — AI MUST autonomously design and drive the most compelling canon-faithful direction in autoDirection)',
        eff.hasUserGuardrails
          ? `- User Guardrails (ABSOLUTE HARD LAW — NEVER VIOLATE): ${eff.userGuardrails.join(' | ')}`
          : '- User Guardrails: (not specified — AI MUST autonomously establish 2–4 canon & pacing autoGuardrails)',
        `- Pacing Preference: ${eff.pacing || 'balanced'} | Consecutive Empty User Inputs: ${Number(payload.emptyTurnStreak || 0)}`,
        `- Temporal Flow Intensity: ${eff.timeFlow || 'balanced'} (dwell threshold: ${eff.timeFlow === 'off' ? 'off' : `${payload.dwellThreshold || 5} turns`}) | Current Scene Dwell: ${Number(payload.sceneDwellTurns || 0)} turn(s)${payload.location ? ` at "${payload.location}"` : ''}${payload.shouldAdvanceSceneNow ? ' -> [SCENE STAGNATION ALERT: current scene has lingered long enough; wrap immediate beat cleanly and advance time/location via transitionBridge & timePlan.nextTransition]' : ''}`,
        `- Cast Interaction Intensity: ${eff.castInteraction || 'balanced'} | Active On-Scene NPC Count: ${payload.focusCharacters.length}${payload.focusCharacters.length >= 2 && eff.castInteraction !== 'off' ? ' -> [ENSEMBLE ACTIVE: include direct NPC<->NPC interaction, glances, friction, or cooperation]' : ''}`
      ].join('\n');
      return [
        languageRule(payload.lang),
        [
          `USER PERSONA (DO NOT PLAN BEATS FOR THIS CHARACTER, AND DO NOT EMIT ANTI-IMPERSONATION RULES ABOUT THEM): ${userLabel}`,
          `TARGET NPCs (CHARACTERS FOR THIS PLAN & DIRECTION): ${targetNpcs}`
        ].join('\n'),
        steeringLines,
        // Prompt-cache order: static lore & append-only/anchored history first, volatile state & per-turn inputs last (shared by Author & Director).
        ensureArray(payload.loreEntries).length ? `Lorebook & Character Card Reference (CANONICAL SETTING & CHARACTER BASELINE — DO NOT CONTRADICT):\n- ${payload.loreEntries.join('\n- ')}` : '',
        ensureArray(payload.earlierArcs).length ? `Earlier Story Arcs (long-term compressed):\n${payload.earlierArcs.join('\n')}` : '',
        payload.episodes.length ? `Episodes:\n${payload.episodes.join('\n')}` : '',
        payload.recentTurns.length ? `Recent Turns:\n${payload.recentTurns.join('\n')}` : '',
        payload.continuityLocks.length ? `Continuity Locks:\n- ${payload.continuityLocks.join('\n- ')}` : '',
        payload.relationLines.length ? `Relationships:\n- ${payload.relationLines.join('\n- ')}` : '',
        payload.actionLinks?.length ? payload.actionLinks.join('\n') : '',
        payload.openThreads.length ? `Open Threads:\n- ${payload.openThreads.join('\n- ')}` : '',
        ensureArray(payload.entityProfiles).length ? `Entity Core Character Profiles (CANONICAL PERSONALITY, MOTIVES, RANGE & VOICE — STRICTLY OBEY):\n- ${payload.entityProfiles.join('\n- ')}` : '',
        ensureArray(payload.npcMutualRelations).length ? `NPC-to-NPC Mutual Relationships (USE FOR INTER-CHARACTER DIALOGUE & ENSEMBLE CHEMISTRY):\n- ${payload.npcMutualRelations.join('\n- ')}` : '',
        (eff.castInteraction !== 'off' && ensureArray(payload.offSceneCast).length) ? `Off-Scene Canon Cast Pool (CANDIDATES FOR EARNED FUTURE APPEARANCE — OBEY PLAUSIBILITY GATE: require natural time/location/motive fit, NEVER abrupt intrusion):\n- ${payload.offSceneCast.join('\n- ')}` : '',
        payload.characters.length ? `Characters:\n- ${payload.characters.join('\n- ')}` : '',
        payload.worldLines.length ? `World State:\n- ${payload.worldLines.join('\n- ')}` : '',
        ensureArray(payload.worldClockLines).length ? `Active Time Anchors & Scheduled Deadlines:\n- ${payload.worldClockLines.join('\n- ')}` : '',
        payload.ledgerText ? `Story Ledger Supporting Hints:\n${payload.ledgerText}` : '',
        `Turn: ${payload.turnIdx}`,
        `Empty Input: ${payload.isEmptyInput ? 'yes' : 'no'}`,
        payload.location || payload.sceneTime ? `Scene: ${[payload.location, payload.sceneTime].filter(Boolean).join(' | ')}` : '',
        payload.userText ? `User Input (from USER ${userLabel} — external trigger only):\n${compactText(payload.userText, 2400)}` : '',
        latestResp ? `${payload.turnIdx === 0 ? 'Opening Scene' : 'Latest Response'} (AI portraying ${targetNpcs} — ending ground truth for current physical state of doors, positions, and props):\n${latestResp}` : '',
        payload.varietyAlert ? `Reaction & Motif Variety Alert (ANTI-ONE-PATTERN): ${payload.varietyAlert}` : ''
      ].filter(Boolean).join('\n\n');
    };
    const buildLedgerAuditCatalog = (ledger, opts = {}) => {
      const maxC = Math.max(1, Number(opts.maxConflicts || 16));
      const maxP = Math.max(1, Number(opts.maxPayoffs || 16));
      const maxQ = Math.max(1, Number(opts.maxConsequences || 10));
      const byId = new Map();
      const lines = [];
      const openConflicts = ensureArray(ledger?.conflictTraces)
        .filter(c => c && !['resolved', 'dormant'].includes(c.status))
        .slice()
        .sort((a, b) => Number(b.lastTurnIndex || 0) - Number(a.lastTurnIndex || 0) || Number(b.pressure || 0) - Number(a.pressure || 0))
        .slice(0, maxC);
      const openPayoffs = ensureArray(ledger?.payoffTracker)
        .filter(p => p && p.source !== 'director' && ['open', 'seeded', 'ready'].includes(p.status))
        .slice()
        .sort((a, b) => Number(b.turnIndex || 0) - Number(a.turnIndex || 0) || Number(b.priority || 0) - Number(a.priority || 0))
        .slice(0, maxP);
      const openConsequences = ensureArray(ledger?.consequenceLedger)
        .filter(q => q && !String(q.source || '').startsWith('director.') && ['pending', 'active'].includes(q.status))
        .slice()
        .sort((a, b) => Number(b.turnIndex || 0) - Number(a.turnIndex || 0) || Number(b.priority || 0) - Number(a.priority || 0))
        .slice(0, maxQ);
      if (openConflicts.length) {
        lines.push('Conflicts:');
        openConflicts.forEach((c, idx) => {
          const id = `C${idx + 1}`;
          byId.set(id, { id, kind: 'c', item: c, label: c.label, turnIdx: Number(c.lastTurnIndex || 0) });
          lines.push(`- ${id} (T${Number(c.lastTurnIndex || 0)} · ${c.status}): ${compactText(c.label, 140)}`);
        });
      }
      if (openPayoffs.length) {
        lines.push('Payoffs / Promises:');
        openPayoffs.forEach((p, idx) => {
          const id = `P${idx + 1}`;
          byId.set(id, { id, kind: 'p', item: p, label: p.label, turnIdx: Number(p.turnIndex || 0) });
          lines.push(`- ${id} (T${Number(p.turnIndex || 0)} · ${p.status}): ${compactText(p.label, 140)}`);
        });
      }
      if (openConsequences.length) {
        lines.push('Consequences:');
        openConsequences.forEach((q, idx) => {
          const id = `Q${idx + 1}`;
          const lbl = textOf(q.decision || q.immediateResult || '');
          byId.set(id, { id, kind: 'q', item: q, label: lbl, turnIdx: Number(q.turnIndex || 0) });
          lines.push(`- ${id} (T${Number(q.turnIndex || 0)} · ${q.status}): ${compactText(lbl, 140)}`);
        });
      }
      const text = lines.length
        ? `[LEDGER AUDIT LIST — verify every item against story history & latest state]\n${lines.join('\n')}`
        : '';
      return { byId, openCount: byId.size, text };
    };
    const parseAuditEntries = (rawList, expectedKind, catalog) => {
      const out = [];
      for (const raw of ensureArray(rawList)) {
        let rawId = '';
        let rawLabel = '';
        let rawReason = '';
        if (typeof raw === 'string') {
          const s = textOf(raw);
          const idMatch = s.match(/^([CPQ]\d+)\b(?:\s*[:：\-–—]\s*(.*))?$/i);
          if (idMatch) {
            rawId = idMatch[1].toUpperCase();
            rawReason = textOf(idMatch[2] || '');
          } else {
            rawLabel = s;
          }
        } else if (raw && typeof raw === 'object') {
          rawId = textOf(raw.id || '').toUpperCase();
          rawLabel = textOf(raw.label || raw.text || raw.decision || '');
          rawReason = textOf(raw.reason || raw.because || raw.note || '');
        }
        const entry = rawId ? catalog?.byId?.get(rawId) : null;
        if (entry && entry.kind === expectedKind) {
          out.push({ kind: expectedKind, item: entry.item, label: entry.label, reason: compactText(rawReason, 160) });
        } else if (rawLabel && rawLabel.length >= 2) {
          out.push({ kind: expectedKind, item: null, label: compactText(rawLabel, 180), reason: compactText(rawReason, 160) });
        }
      }
      return out;
    };
    const extractAuditClosures = (rawResult, catalog) => {
      const r = rawResult && typeof rawResult === 'object' ? rawResult : {};
      const cList = parseAuditEntries(r.resolvedConflicts, 'c', catalog);
      const pList = parseAuditEntries(r.paidPayoffs, 'p', catalog);
      const qList = parseAuditEntries(r.settledConsequences, 'q', catalog);
      const closures = [...cList, ...pList, ...qList];
      const closedLabels = uniqueTexts(closures.map(x => x.label), 48);
      const obsoleteDemands = uniqueTexts(ensureArray(r.obsoleteDemands).map(x => compactText(typeof x === 'string' ? x : (x?.text || x?.label || ''), 180)), 6);
      return { closures, closedLabels, obsoleteDemands, auditNote: compactText(r.auditNote || '', 160) };
    };
    const applyLedgerAuditResult = (state, rawResult, catalog, turnIdx = 0) => {
      const extracted = extractAuditClosures(rawResult, catalog);
      const isMarkedOpen = (kind, item) => state?.marks?.[markKeyOf(kind, item)]?.status === 'open';
      const resolvedTurn = Math.max(0, Number(turnIdx || state?.meta?.lastTurnIdx || 0));
      let closedConflicts = 0;
      let closedPayoffs = 0;
      let closedConsequences = 0;
      const closedLabels = [];
      const closeTarget = (kind, item, reason) => {
        if (!item || isMarkedOpen(kind, item)) return false;
        const key = markKeyOf(kind, item);
        const lbl = kind === 'q' ? textOf(item.decision || item.immediateResult || '') : item.label;
        const nextStatus = kind === 'c' ? 'resolved' : 'paid';
        if (item.status === nextStatus) {
          if (reason && !item.resolvedReason) item.resolvedReason = reason;
          return false;
        }
        item.status = nextStatus;
        if (kind === 'c' || kind === 'p') item.lastTurnIndex = Math.max(Number(item.lastTurnIndex || 0), resolvedTurn);
        if (reason) item.resolvedReason = reason;
        state.auditResolutions[key] = {
          status: nextStatus,
          label: compactText(lbl, 160),
          reason: compactText(reason || '', 160),
          resolvedAtTurn: resolvedTurn,
          at: now()
        };
        if (lbl) closedLabels.push(lbl);
        if (kind === 'c') closedConflicts += 1;
        else if (kind === 'p') closedPayoffs += 1;
        else closedConsequences += 1;
        return true;
      };
      for (const cl of extracted.closures) {
        if (cl.item) {
          closeTarget(cl.kind, cl.item, cl.reason);
          continue;
        }
        const matcher = buildResolvedKeyMatcher([cl.label]);
        if (!matcher) continue;
        if (cl.kind === 'c') {
          state.ledger.conflictTraces.forEach((c) => { if (c.status !== 'resolved' && matcher(c.label)) closeTarget('c', c, cl.reason); });
        } else if (cl.kind === 'p') {
          state.ledger.payoffTracker.forEach((p) => { if (p.status !== 'paid' && matcher(p.label)) closeTarget('p', p, cl.reason); });
        } else {
          state.ledger.consequenceLedger.forEach((q) => { if (q.status !== 'paid' && matcher(`${q.decision} ${q.immediateResult}`)) closeTarget('q', q, cl.reason); });
        }
      }
      if (closedLabels.length) pruneResolvedFromPlans(state, closedLabels);
      let obsoleteAdded = 0;
      if (extracted.obsoleteDemands.length) {
        const beforeCount = ensureArray(state.meta.obsoleteDemands).length;
        const keptExisting = ensureArray(state.meta.obsoleteDemands).filter(d => !resolvedTurn || !d?.turnIdx || (resolvedTurn - Number(d.turnIdx)) <= 15);
        const mergedObs = normalizeObsoleteDemands([
          ...keptExisting,
          ...extracted.obsoleteDemands.map(text => ({ text, turnIdx: resolvedTurn, at: now() }))
        ]);
        obsoleteAdded = Math.max(0, mergedObs.length - Math.min(beforeCount, keptExisting.length));
        state.meta.obsoleteDemands = mergedObs;
      }
      return {
        closedConflicts,
        closedPayoffs,
        closedConsequences,
        totalClosed: closedConflicts + closedPayoffs + closedConsequences,
        closedLabels: uniqueTexts(closedLabels, 48),
        obsoleteAdded,
        auditNote: extracted.auditNote
      };
    };
    const filterPlanListByLabels = (plan, labels = []) => {
      const matcher = buildResolvedKeyMatcher(labels);
      if (!matcher || !plan || typeof plan !== 'object') return plan;
      const out = { ...plan };
      for (const field of ['activeTensions', 'openQuestions', 'payoffCandidates', 'doNotResolveYet', 'nextBeats']) {
        out[field] = ensureArray(out[field]).filter(item => !matcher(item));
      }
      if (out.primaryTension && matcher(out.primaryTension)) {
        out.primaryTension = out.activeTensions[0] || '';
      }
      return out;
    };

    const formatRoadmapContextForAuthor = (roadmap, turnIdx = 0) => {
      if (!roadmap || !roadmap.lastUpdated) {
        return '[CURRENT 3-HORIZON NARRATIVE ROADMAP]\n(None yet — initialize longTerm, midTerm, and shortTerm now so the story can run autonomously across upcoming turns.)';
      }
      const lt = roadmap.longTerm || {};
      const mt = roadmap.midTerm || {};
      const st = roadmap.shortTerm || {};
      const midAge = (turnIdx > 0 && mt.startedTurn > 0) ? Math.max(0, turnIdx - mt.startedTurn) : 0;
      const lines = ['[CURRENT 3-HORIZON NARRATIVE ROADMAP — keep longTerm stable, advance midTerm step/chapter when earned, refresh shortTerm sequential beats]'];
      if (roadmap.autoDirection) lines.push(`Active Autonomous Direction: ${roadmap.autoDirection}`);
      if (lt.title || lt.arc) {
        lines.push(`Long-Term (T${lt.establishedTurn || 0}~): ${[lt.title, lt.arc].filter(Boolean).join(' — ')}`);
        if (lt.endgame) lines.push(`- Endgame Vision: ${lt.endgame}`);
        if (lt.milestones?.length) lines.push(`- Milestones (active #${(lt.currentMilestoneIdx || 0) + 1}): ${lt.milestones.map((m, i) => `${i === (lt.currentMilestoneIdx || 0) ? '[ACTIVE] ' : (i < (lt.currentMilestoneIdx || 0) ? '[DONE] ' : '')}${m}`).join(' -> ')}`);
      }
      if (mt.completedChapters?.length) {
        lines.push(`Completed Mid-Term Chapters: ${mt.completedChapters.slice(-5).map((c, i) => `${c.title || `Ch.${i + 1}`}(T${c.completedTurn}): ${c.summary}`).join(' | ')}`);
      }
      if (mt.title || mt.objective) {
        lines.push(`Active Mid-Term Chapter (started T${mt.startedTurn || 0}, age ${midAge} turns): ${[mt.title, mt.objective].filter(Boolean).join(' — ')}`);
        if (mt.steps?.length) lines.push(`- Chapter Steps (active #${(mt.currentStepIdx || 0) + 1}): ${mt.steps.map((s, i) => `${i === (mt.currentStepIdx || 0) ? '[ACTIVE] ' : (i < (mt.currentStepIdx || 0) ? '[DONE] ' : '')}${s}`).join(' -> ')}`);
        if (mt.exitCondition) lines.push(`- Chapter Exit Condition: ${mt.exitCondition}`);
      }
      if (st.beats?.length) {
        lines.push(`Previous Short-Term Queue (planned T${st.plannedAtTurn || 0}${st.timeSpan ? `, span: ${st.timeSpan}` : ''} — drop beats already realized in Latest Response/Recent Turns): ${st.beats.join(' ; ')}`);
      }
      const tp = roadmap.timePlan || {};
      if (tp.nextTransition) lines.push(`Planned Time/Scene Transition: ${tp.nextTransition}`);
      if (tp.upcomingSchedule?.length) {
        lines.push(`Upcoming Scheduled Events (advance/update as dates approach or complete): ${tp.upcomingSchedule.map(s => `[${s.horizon}] ${s.event}${s.trigger ? ` (${s.trigger})` : ''}`).join(' | ')}`);
      }
      const cp = roadmap.castPlan || {};
      if (cp.activeEnsemble) lines.push(`Active NPC Ensemble Dynamic: ${cp.activeEnsemble}`);
      if (cp.plannedAppearances?.length) {
        lines.push(`Planned Organic Appearances: ${cp.plannedAppearances.map(a => `${a.character} @ ${a.timing || 'upcoming'} (why: ${a.rationale})`).join(' | ')}`);
      }
      return lines.join('\n');
    };

    const buildAuthorUser = (payload, prev, prevRoadmap, cfg, retryNote = '', auditCatalogText = '') => {
      const shared = buildSharedStoryContext(payload);
      const userLabel = payload.personaName || 'user';
      const targetNpcs = payload.focusCharacters.length ? payload.focusCharacters.join(', ') : '(active scene NPCs)';
      const tail = [
        '[STAGE: LIBRA Story Author]',
        `Mode: ${cfg.authorMode || 'proactive'}`,
        `Role Reminder: Plan beats strictly for Target NPC(s) (${targetNpcs}) and environment. NEVER analyze or plan ${userLabel}'s inner conflict or actions, and NEVER emit anti-impersonation rules about ${userLabel} in guardrails.`,
        (payload.isEmptyInput || payload.emptyTurnStreak > 0)
          ? `Autonomous Serialization Active (empty streak: ${payload.emptyTurnStreak}): The user is pressing empty input so YOU drive the story. Never wait for ${userLabel} to speak and never make NPCs ask why ${userLabel} is silent; advance shortTerm.beats toward midTerm.objective, and use transitionBridge / midTermAdvanced=true whenever the current interaction beat has run its course.`
          : 'User-Input Harmonization Active: User input is present — honor and respond to it FIRST, then smoothly weave it into the active roadmap (shortTerm.beats -> midTerm.objective -> longTerm.arc). If the user takes a detour, bend shortTerm.beats and transitionBridge to reconnect toward midTerm.objective instead of forcing an incompatible scripted beat or discarding longTerm/midTerm (reshape them only if the premise fundamentally changed). Record the connection in userIntentAlignment.',
        payload.varietyAlert ? `Variety Pivot Required: Do NOT repeat confrontation/forceful formula; choose a fresh recommendedBeatType and specify one subtle, in-character shift for ${targetNpcs} strictly grounded in their Entity Core / Lorebook personality and behavioral range (never out-of-character boldness or sarcasm).` : '',
        formatRoadmapContextForAuthor(prevRoadmap, payload.turnIdx),
        prev.nextBeats.length ? `Previous Plan (T${prev.lastPlanTurn}):\n- Arc: ${prev.currentArc}\n- Next Beats: ${prev.nextBeats.join('; ')}` : '',
        auditCatalogText || '',
        retryNote ? `[ROLE-INVERSION CORRECTION]\n${retryNote}` : '',
        payload.effSteering?.timeFlow !== 'off'
          ? `Temporal Flow Mandate (${payload.effSteering?.timeFlow || 'balanced'}): ${payload.shouldAdvanceSceneNow ? `Scene has lingered ${payload.sceneDwellTurns} turns at "${payload.location || 'current spot'}" — design beat 1 to close the lingering micro-interaction naturally and move time/setting forward via shortTerm.transitionBridge & roadmap.timePlan.nextTransition.` : 'Keep time moving naturally so the story never freezes in one room.'} Populate roadmap.timePlan.upcomingSchedule with 2–4 concise, complete future horizons (e.g., next day, a few days later, next week, a month later).`
          : 'Temporal Flow Mandate (off): Do not force artificial time skips; stay in the current scene unless the user or immediate plot requires moving.',
        payload.effSteering?.castInteraction !== 'off'
          ? `Cast & Interaction Mandate (${payload.effSteering?.castInteraction || 'balanced'}): ${payload.focusCharacters.length >= 2 ? `Multiple NPCs (${targetNpcs}) are present — specify direct NPC<->NPC interplay in roadmap.castPlan.activeEnsemble and nextBeats.` : 'Avoid keeping the world in a 1-on-1 vacuum forever.'} When Off-Scene Canon Cast candidates exist, schedule 1–3 plausible, story-earned future appearances in roadmap.castPlan.plannedAppearances (with concrete timing & rationale; plant indirect foreshadowing first if immediate entry would feel contrived).`
          : 'Cast & Interaction Mandate (off): Focus strictly on the currently present character(s) without scheduling additional off-scene entrances.',
        'Execute the LIBRA Story Author stage now and respond ONLY with a complete, valid Story Author JSON object (keep every beat and schedule event concise and self-contained so no string cuts off mid-sentence).'
      ].filter(Boolean).join('\n');
      return { text: `${shared}\n\n${tail}`, cachePrefixEnd: shared.length };
    };
    const buildDirectorUser = (payload, plan, roadmapForDir, cfg, retryNote = '', obsoleteDemands = []) => {
      const shared = buildSharedStoryContext(payload);
      const userLabel = payload.personaName || 'user';
      const targetNpcs = (plan?.focusCharacters?.length ? plan.focusCharacters : payload.focusCharacters).join(', ') || '(active scene NPCs)';
      const obsList = uniqueTexts(obsoleteDemands, 6);
      const eff = payload.effSteering || {};
      const tail = [
        '[STAGE: LIBRA Director]',
        `Mode: ${cfg.directorMode || 'strong'}`,
        `Role Reminder: Direct ONLY Target NPC(s) (${targetNpcs}) and environment for the next turn. Use forbiddenMoves for world/continuity/plot bans only — NEVER emit anti-impersonation prohibitions for ${userLabel} or ${targetNpcs}.`,
        eff.hasUserGuardrails ? `User Hard Guardrails (MUST enforce in forbiddenMoves / supervision): ${eff.userGuardrails.join('; ')}` : '',
        (payload.isEmptyInput || payload.emptyTurnStreak > 0)
          ? `Autonomous Empty-Input Supervision: Forbid passive waiting and forbid NPCs from questioning or nagging about ${userLabel}'s silence; require concrete forward plot/scene movement matching the Short-Term Beat #1 and Mid-Term Chapter Objective.`
          : 'Roadmap-User Harmonization Supervision: Prioritize and react directly to the current user input FIRST, while smoothly weaving NPC reactions and scene pressure toward the active Short-Term Beat and Mid-Term Chapter Objective. Never ignore user input to force a rigid pre-planned beat, and never abandon the roadmap arc entirely.',
        payload.varietyAlert ? `Variety Pivot Required: Avoid confrontation/forceful repetition; encode an in-character Target NPC (${targetNpcs}) emotional crack or subtle tonal shift into sceneMandate and dialogueInstructions strictly within their Entity Core / Lorebook temperament and voice (never out-of-character boldness or sarcasm).` : '',
        payload.shouldAdvanceSceneNow && eff.timeFlow !== 'off'
          ? `Anti-Stagnation Supervision (${eff.timeFlow}): Scene has lingered ${payload.sceneDwellTurns} turns at "${payload.location || 'current location'}". Direct NPCs to wrap the immediate exchange cleanly (answering any direct user input first) and execute a smooth time/scene transition toward "${roadmapForDir?.timePlan?.nextTransition || roadmapForDir?.shortTerm?.transitionBridge || 'the next scheduled window'}" rather than dragging out repetitive room-bound dialogue.`
          : '',
        eff.castInteraction !== 'off' && (plan?.focusCharacters?.length >= 2 || payload.focusCharacters.length >= 2)
          ? `Ensemble Supervision (${eff.castInteraction}): Multiple NPCs (${targetNpcs}) are in play — require direct NPC-to-NPC dialogue, glances, or friction in dialogueInstructions/requiredOutcomes, and forbid contrived unmotivated teleports of off-scene characters into private/locked spaces in forbiddenMoves.`
          : (eff.castInteraction !== 'off' ? 'Plausibility Supervision: Forbid abrupt, unmotivated teleportation of off-scene characters into private scenes; introduce new arrivals only when timing, venue, and canonical motive align (or via indirect trace/foreshadowing first).' : ''),
        obsList.length ? `Obsolete/Superseded Demands (MUST NOT revive — enforce in forbiddenMoves if relevant): ${obsList.join('; ')}` : '',
        `Story Author Plan:\n${JSON.stringify({
          direction: eff.effectiveDirection || roadmapForDir?.autoDirection || '',
          currentArc: plan.currentArc, narrativeGoal: plan.narrativeGoal, scenePhase: plan.scenePhase,
          primaryTension: plan.primaryTension, nextBeats: plan.nextBeats, guardrails: plan.guardrails,
          doNotResolveYet: plan.doNotResolveYet, focusCharacters: plan.focusCharacters, recommendedBeatType: plan.recommendedBeatType,
          roadmapFocus: roadmapForDir ? {
            longTermMilestone: roadmapForDir.longTerm?.milestones?.[roadmapForDir.longTerm?.currentMilestoneIdx || 0] || roadmapForDir.longTerm?.arc || '',
            midTermObjective: roadmapForDir.midTerm?.objective || '',
            immediateShortBeat: roadmapForDir.shortTerm?.beats?.[0] || '',
            transitionBridge: roadmapForDir.shortTerm?.transitionBridge || '',
            nextTimeTransition: eff.timeFlow !== 'off' ? (roadmapForDir.timePlan?.nextTransition || '') : '',
            upcomingSchedule: eff.timeFlow !== 'off' ? ensureArray(roadmapForDir.timePlan?.upcomingSchedule).slice(0, 3) : [],
            activeEnsemble: eff.castInteraction !== 'off' ? (roadmapForDir.castPlan?.activeEnsemble || '') : '',
            plannedAppearances: eff.castInteraction !== 'off' ? ensureArray(roadmapForDir.castPlan?.plannedAppearances).slice(0, 2) : []
          } : undefined
        }, null, 2)}`,
        retryNote ? `[ROLE-INVERSION CORRECTION]\n${retryNote}` : '',
        'Execute the LIBRA Director stage now and respond ONLY with the Director JSON object.'
      ].filter(Boolean).join('\n');
      return { text: `${shared}\n\n${tail}`, cachePrefixEnd: shared.length };
    };
    const buildAuditUser = (payload, auditCatalogText = '') => {
      const shared = buildSharedStoryContext(payload);
      const tail = [
        '[STAGE: LIBRA Ledger Audit]',
        auditCatalogText || '',
        'Audit EVERY item in [LEDGER AUDIT LIST] against the story history and current state above. Close only items backed by clear fulfillment, cancellation/impossibility, or premise supersession, and respond ONLY with the Ledger Audit JSON object.'
      ].filter(Boolean).join('\n');
      return { text: `${shared}\n\n${tail}`, cachePrefixEnd: shared.length };
    };

    const callJson = async (system, userInput, label, maxTokens, title = '') => {
      const user = typeof userInput === 'string' ? userInput : String(userInput?.text || '');
      const cachePrefixEnd = typeof userInput === 'object' ? Number(userInput?.cachePrefixEnd || 0) : 0;
      const invoke = (tokens, suffix = '') => sdk.llm.call(system, user, {
        maxTokens: tokens,
        stripThinkingTags: true,
        label: `story-author:${label}${suffix}`,
        domain: 'storyAuthor',
        title,
        cacheKey: 'libra:story-pipeline',
        ...(cachePrefixEnd > 0 ? { cachePrefixEnd } : {})
      });
      const res = await invoke(maxTokens);
      if (res && typeof res === 'object' && res.skipped) {
        throw new Error(`${label}: ${textOf(res.reason) || 'AI skipped'}`);
      }
      const firstContent = typeof res === 'string' ? res : (res?.content ?? res?.text ?? '');
      const strict = parseLooseJson(firstContent);
      if (strict) return strict;
      const salvageClean = (rawText) => {
        if (!rawText) return null;
        const trimmed = trimIncompleteJsonTail(rawText);
        return (trimmed ? parseSalvageJson(trimmed) : null) || parseSalvageJson(rawText);
      };
      const retryTokens = Math.min(16384, Math.max(Number(maxTokens || 4096) * 2, 8192));
      const retryRes = await invoke(retryTokens, ':retry');
      if (retryRes && typeof retryRes === 'object' && retryRes.skipped) {
        const salvaged = salvageClean(firstContent);
        if (salvaged) return salvaged;
        throw new Error(`${label}: ${textOf(retryRes.reason) || 'AI skipped'}`);
      }
      const retryContent = typeof retryRes === 'string' ? retryRes : (retryRes?.content ?? retryRes?.text ?? '');
      const parsed = parseLooseJson(retryContent) || salvageClean(retryContent) || salvageClean(firstContent);
      if (!parsed) throw new Error(`${label}: model did not return JSON`);
      return parsed;
    };

    // ── Background planner pass (never runs inside the core's turn hook) ──
    const runPlanner = async (scopeId, opts = {}) => {
      const cfg = settings();
      if (stopped || cfg.enabled === false || (cfg.authorEnabled === false && cfg.directorEnabled === false)) return { ok: false, reason: 'disabled' };
      const before = await load(scopeId);
      const interval = Math.max(1, Number(cfg.planInterval || 2));
      const hasPlan = before.author.nextBeats.length > 0;
      const effBefore = resolveEffectiveSteering(before, cfg);
      const steeringChanged = Boolean(before.roadmap?.lastUpdated && before.roadmap?.steeringSig !== effBefore.sig);
      const plannedTurn = Number(before.roadmap?.shortTerm?.plannedAtTurn || before.author?.lastPlanTurn || 0);
      const turnsSincePlan = Number(before.meta?.lastTurnIdx || 0) - plannedTurn;
      const shortQueueLen = ensureArray(before.roadmap?.shortTerm?.beats).length;
      const beatQueueExhausted = cfg.roadmapEnabled !== false && shortQueueLen > 0 && turnsSincePlan >= shortQueueLen;
      const stagnationTriggered = effBefore.timeFlow !== 'off' && Number(before.meta?.sceneDwellTurns || 0) >= Number(effBefore.dwellThreshold || 5) && turnsSincePlan >= 1;
      if (!opts.force && !steeringChanged && !beatQueueExhausted && !stagnationTriggered && hasPlan && (before.meta.lastTurnIdx - before.author.lastPlanTurn) < interval) {
        return { ok: true, skipped: 'interval' };
      }
      const snapshot = await sdk.memory.getSnapshot({ scopeId, turnLimit: 24, episodeLimit: 64 }).catch(() => null);
      const personaName = await resolveStoryPersonaName(snapshot);
      const snapTurnsForCtx = ensureArray(snapshot?.activeTurns).map(turnViewOf).sort((a, b) => a.turnIdx - b.turnIdx);
      const latestTurnForCtx = snapTurnsForCtx[snapTurnsForCtx.length - 1] || null;
      const initialFocus = filterNpcFocusChars(latestTurnForCtx?.packet?.cast || [], personaName);
      const initialRecentText = [
        latestTurnForCtx?.packet?.loc || '',
        latestTurnForCtx?.userText || '',
        latestTurnForCtx?.assistantText || ''
      ].filter(Boolean).join('\n');
      const loreCtx = await loadLorebookAndOpeningContext(initialFocus, initialRecentText, personaName).catch(() => ({ entries: [], characterName: '', openingScene: '', loreCastCandidates: [] }));
      if (snapshot?.liveTurnBase > 0 || snapshot?.activeTurns?.some(t => t.origin === 'inherited')) loreCtx.openingScene = '';
      const focusForCtx = initialFocus.length ? initialFocus : filterNpcFocusChars(loreCtx.characterName ? [loreCtx.characterName] : [], personaName);
      const recentTextForCtx = initialRecentText || loreCtx.openingScene || '';
      const entityCtx = await loadEntityCoreContext(scopeId, snapshot, focusForCtx, recentTextForCtx, personaName, { includeRoster: true }).catch(() => ({ lines: [], offSceneCandidates: [] }));
      const entityProfiles = Array.isArray(entityCtx) ? entityCtx : ensureArray(entityCtx?.lines);
      const offSceneEntityCandidates = Array.isArray(entityCtx) ? [] : ensureArray(entityCtx?.offSceneCandidates);
      let worldClockLines = [];
      if (typeof sdk.ipc?.post === 'function') {
        try {
          const wSnap = await sdk.ipc.post('libra.world.core', 'overseer', { cmd: 'getSnapshot', scopeId }, { timeoutMs: 1800 }).catch(() => null);
          const clocks = wSnap?.state?.clocks && typeof wSnap.state.clocks === 'object' ? Object.values(wSnap.state.clocks) : [];
          worldClockLines = clocks
            .filter(c => c && !c.completed && (c.name || c.label))
            .slice(0, 4)
            .map(c => `${textOf(c.name || c.label)}${c.segments ? ` (${Number(c.progress || 0)}/${Number(c.segments)})` : ''}${c.note ? `: ${compactText(c.note, 80)}` : ''}`);
        } catch (_) {}
      }
      const payload = buildPlannerPayload(before, snapshot, personaName, {
        entityProfiles,
        agendas:entityCtx?.agendas,
        offSceneEntityCandidates,
        loreCastCandidates: ensureArray(loreCtx.loreCastCandidates),
        worldClockLines,
        loreEntries: loreCtx.entries,
        characterName: loreCtx.characterName,
        openingScene: loreCtx.openingScene,
        effSteering: effBefore
      });
      const auditCatalog = buildLedgerAuditCatalog(before.ledger, { maxConflicts: 16, maxPayoffs: 16, maxConsequences: 10 });
      const prevAuthorClean = sanitizePlanForNpcOnly(before.author, personaName, payload.lang, payload.focusCharacters);
      const prevRoadmapClean = sanitizeRoadmapForNpcOnly(before.roadmap, personaName, payload.lang, payload.focusCharacters);
      const userLabel = personaName || 'user';
      const targetNpcsLabel = payload.focusCharacters.join(', ') || 'NPC';
      const errors = [];
      let plan = null;
      let planSource = 'heuristic';
      if (cfg.authorEnabled !== false) {
        if (cfg.useAI !== false) {
          try {
            plan = await callJson(STORY_PIPELINE_SYSTEM, buildAuthorUser(payload, prevAuthorClean, prevRoadmapClean, cfg, '', auditCatalog.text), 'author', 8192, '스토리 작가 계획');
            planSource = 'ai';
            if (!stopped && isPlanRoleInverted(plan, personaName)) {
              try {
                const retryNote = `이전 응답이 유저(${userLabel})를 주어로 계획해 역할 반전이 발생했습니다. ${userLabel}의 내면·행동·불안을 전부 빼고, 메인 AI가 다음 응답에서 연기할 대상 NPC(${targetNpcsLabel})만을 주어로 narrativeGoal·primaryTension·nextBeats·roadmap.shortTerm.beats·beatReason을 다시 작성하세요.`;
                const fixedPlan = await callJson(STORY_PIPELINE_SYSTEM, buildAuthorUser(payload, prevAuthorClean, prevRoadmapClean, cfg, retryNote, auditCatalog.text), 'author:role-fix', 8192, '스토리 작가 계획 교정');
                if (fixedPlan && typeof fixedPlan === 'object') plan = fixedPlan;
              } catch (err) {
                errors.push(String(err?.message || err));
              }
            }
          } catch (err) {
            errors.push(String(err?.message || err));
          }
        }
        // v3 quality lock: keep a still-valid plan rather than replace it with a heuristic one.
        if (!plan && hasPlan && !opts.force && !steeringChanged) plan = { ...prevAuthorClean, keep: true };
        if (!plan) plan = buildHeuristicPlan(payload, prevAuthorClean, cfg.authorMode);
      } else {
        plan = { ...prevAuthorClean };
      }
      if (stopped) return { ok: false, reason: 'stopped' };
      const auditPreview = planSource === 'ai'
        ? extractAuditClosures(plan, auditCatalog)
        : { closures: [], closedLabels: [], obsoleteDemands: [], auditNote: '' };
      const cleanedPlanForDir = auditPreview.closedLabels.length ? filterPlanListByLabels(plan, auditPreview.closedLabels) : plan;
      const planForDirector = sanitizePlanForNpcOnly(cleanedPlanForDir, personaName, payload.lang, payload.focusCharacters);
      const roadmapPreviewForDir = cfg.roadmapEnabled !== false
        ? buildOrReconcileRoadmap(cleanedPlanForDir, prevRoadmapClean, payload, effBefore, cfg, planSource, personaName)
        : null;
      if (roadmapPreviewForDir?.shortTerm?.beats?.length && !planForDirector.nextBeats.length) {
        planForDirector.nextBeats = roadmapPreviewForDir.shortTerm.beats.slice(0, 4);
      }
      const obsoleteForDirector = uniqueTexts([
        ...ensureArray(auditPreview.obsoleteDemands),
        ...ensureArray(before.meta?.obsoleteDemands)
          .filter(d => !payload.turnIdx || !d?.turnIdx || (payload.turnIdx - Number(d.turnIdx)) <= 12)
          .map(d => d.text)
      ], 6);
      let directive = null;
      let directiveSource = '';
      if (cfg.directorEnabled !== false) {
        if (cfg.useAI !== false) {
          try {
            directive = await callJson(STORY_PIPELINE_SYSTEM, buildDirectorUser(payload, planForDirector, roadmapPreviewForDir, cfg, '', obsoleteForDirector), 'director', 4096, '감독 지시');
            directiveSource = 'ai';
            if (!stopped && isDirectiveRoleInverted(directive, personaName, payload.focusCharacters)) {
              try {
                const dirNpcs = (planForDirector.focusCharacters.length ? planForDirector.focusCharacters : payload.focusCharacters).join(', ') || 'NPC';
                const retryNote = `이전 감독 지시에서 역할 반전이 감지되었습니다(${userLabel} 중심 지시 또는 ${dirNpcs}의 감정·행동 금지). forbiddenMoves에는 세계관·연속성·전개 금지 사항만 두고(유저/NPC 사칭 금지 문구 생성 금지), sceneMandate·emphasis·dialogueInstructions·stagingInstructions는 오직 NPC(${dirNpcs})의 연기와 입체적 반응 변화만 지시하도록 다시 작성하세요.`;
                const fixedDir = await callJson(STORY_PIPELINE_SYSTEM, buildDirectorUser(payload, planForDirector, roadmapPreviewForDir, cfg, retryNote, obsoleteForDirector), 'director:role-fix', 4096, '감독 지시 교정');
                if (fixedDir && typeof fixedDir === 'object') directive = fixedDir;
              } catch (err) {
                errors.push(String(err?.message || err));
              }
            }
          } catch (err) {
            errors.push(String(err?.message || err));
          }
        }
        if (!directive) {
          directive = buildHeuristicDirective(payload, planForDirector, cfg.directorMode);
          directiveSource = 'heuristic';
        }
      }
      if (stopped) return { ok: false, reason: 'stopped' };
      return mutate(scopeId, (state) => {
        if (personaName) state.meta.personaName = personaName;
        prunePollutedLedgerConflicts(state.ledger, personaName);
        let auditStats = { totalClosed: 0, closedLabels: [], obsoleteAdded: 0 };
        if (planSource === 'ai') {
          auditStats = applyLedgerAuditResult(state, plan, auditCatalog, payload.turnIdx);
          if (auditCatalog.openCount > 0) {
            state.meta.lastAuditAt = now();
            state.meta.lastAuditTurn = Number(payload.turnIdx || state.meta.lastTurnIdx || 0);
            state.meta.lastAuditSummary = compactText(
              auditStats.totalClosed > 0
                ? `T${state.meta.lastAuditTurn} 계획 감사 · ${auditStats.totalClosed}건 정리`
                : `T${state.meta.lastAuditTurn} 계획 감사 · 미결 ${auditCatalog.openCount}건 유지`,
              160
            );
          }
        }
        const allClosedLabels = uniqueTexts([
          ...auditStats.closedLabels,
          ...Object.entries(state.marks || {}).filter(([, m]) => m && m.status !== 'open').map(([k, m]) => m.label || k.slice(2)),
          ...Object.entries(state.auditResolutions || {}).filter(([k, a]) => a && state.marks?.[k]?.status !== 'open').map(([k, a]) => a.label || k.slice(2))
        ], 64);
        const effectivePlan = allClosedLabels.length ? filterPlanListByLabels(plan, allClosedLabels) : plan;
        const effNow = resolveEffectiveSteering(state, cfg);
        const nextRoadmap = buildOrReconcileRoadmap(
          effectivePlan,
          state.roadmap,
          { ...payload, effSteering: effNow, emptyTurnStreak: Math.max(Number(payload.emptyTurnStreak || 0), Number(state.roadmap?.emptyTurnStreak || 0)) },
          effNow,
          cfg,
          effectivePlan?.keep ? (state.roadmap?.source || planSource) : planSource,
          personaName
        );
        if (allClosedLabels.length) {
          const rmClosed = buildResolvedKeyMatcher(allClosedLabels);
          if (rmClosed) nextRoadmap.shortTerm.beats = ensureArray(nextRoadmap.shortTerm.beats).filter(b => !rmClosed(b));
        }
        state.roadmap = nextRoadmap;
        if (effectivePlan && !effectivePlan.keep) {
          const cleanPlan = sanitizePlanForNpcOnly({
            ...effectivePlan,
            currentArc: effectivePlan.currentArc || nextRoadmap.longTerm.title || '',
            narrativeGoal: effectivePlan.narrativeGoal || nextRoadmap.shortTerm.goal || nextRoadmap.midTerm.objective || '',
            nextBeats: nextRoadmap.shortTerm.beats.length ? nextRoadmap.shortTerm.beats : ensureArray(effectivePlan.nextBeats),
            guardrails: uniqueTexts([...ensureArray(effectivePlan.guardrails), ...ensureArray(nextRoadmap.autoGuardrails)], 6),
            recentDecisions: [...state.author.recentDecisions, ...ensureArray(effectivePlan.recentDecisions)].slice(-8),
            focusCharacters: ensureArray(effectivePlan.focusCharacters).length ? effectivePlan.focusCharacters : payload.focusCharacters,
            planLoc: payload.location || '',
            referencedEntityCount: ensureArray(payload.entityProfiles).length,
            referencedLoreCount: ensureArray(payload.loreEntries).length,
            lastPlanTurn: payload.turnIdx,
            lastUpdated: now(),
            source: planSource
          }, personaName, payload.lang, payload.focusCharacters);
          if (!cleanPlan.nextBeats.length && nextRoadmap.shortTerm.beats.length) {
            cleanPlan.nextBeats = nextRoadmap.shortTerm.beats.slice(0, 4);
          }
          state.author = normalizeAuthorState(cleanPlan);
        } else if (effectivePlan?.keep) {
          state.author = normalizeAuthorState(sanitizePlanForNpcOnly({
            ...state.author,
            planLoc: state.author.planLoc || payload.location || '',
            lastPlanTurn: state.author.lastPlanTurn || payload.turnIdx
          }, personaName, payload.lang, payload.focusCharacters));
        }
        if (directive) {
          const dirMatcher = allClosedLabels.length ? buildResolvedKeyMatcher(allClosedLabels) : null;
          const cleanDir = stripFalseDoorLockFromDirective(sanitizeDirectiveForNpcOnly({
            ...directive,
            continuityLocks: dirMatcher ? ensureArray(directive.continuityLocks).filter(x => !dirMatcher(x)) : directive.continuityLocks,
            requiredOutcomes: dirMatcher ? ensureArray(directive.requiredOutcomes).filter(x => !dirMatcher(x)) : directive.requiredOutcomes,
            focusCharacters: ensureArray(directive.focusCharacters).length ? directive.focusCharacters : payload.focusCharacters,
            dirLoc: payload.location || '',
            lastTurn: payload.turnIdx,
            lastUpdated: now(),
            source: directiveSource
          }, personaName, payload.lang, payload.focusCharacters), payload.doorEval?.known ? payload.doorEval.locked : true);
          state.director = normalizeDirectorState(cleanDir);
        }
        if (payload.doorEval?.known) state.meta.doorLockActive = payload.doorEval.locked;
        extractAndApplyPlanner(state, cfg);
        prunePollutedLedgerConflicts(state.ledger, personaName);
        state.meta.planCount += 1;
        if (planSource === 'ai') state.meta.aiPlans += 1;
        state.meta.lastPlanSource = effectivePlan?.keep ? 'kept' : planSource;
        state.meta.lastPlanAt = now();
        state.meta.lastError = errors.join(' · ');
        state.meta.lang = payload.lang;
        return { ok: true, scopeId, planSource: state.meta.lastPlanSource, directiveSource, auditClosed: auditStats.totalClosed, errors };
      });
    };

    const auditLedger = async (scopeId = 'global', opts = {}) => {
      const cfg = settings();
      if (stopped || cfg.enabled === false) return { ok: false, reason: 'disabled' };
      const snapshot = await sdk.memory.getSnapshot({ scopeId, turnLimit: 36, episodeLimit: 64 }).catch(() => null);
      const personaName = await resolveStoryPersonaName(snapshot);
      const snapTurns = ensureArray(snapshot?.activeTurns).map(turnViewOf).sort((a, b) => a.turnIdx - b.turnIdx);
      const resolvedContThreads = ensureArray(snapshot?.continuityState?.narrative?.resolvedThreads).map(r => textOf(r?.key || r)).filter(Boolean);
      const prep = await mutate(scopeId, (state) => {
        if (personaName) state.meta.personaName = personaName;
        let detClosed = 0;
        for (const t of snapTurns) {
          if (t.packet.resolved.length) {
            detClosed += applyResolvedKeys(state.ledger, t.packet.resolved, t.turnIdx);
            pruneResolvedFromPlans(state, t.packet.resolved);
          }
        }
        if (resolvedContThreads.length) {
          detClosed += applyResolvedKeys(state.ledger, resolvedContThreads, Number(state.meta.lastTurnIdx || 0));
          pruneResolvedFromPlans(state, resolvedContThreads);
        }
        applyDecay(state.ledger, Math.max(Number(state.meta.lastTurnIdx || 0), Number(snapTurns[snapTurns.length - 1]?.turnIdx || 0)), cfg);
        applyAuditResolutions(state.ledger, state.auditResolutions, state.marks);
        applyMarks(state.ledger, state.marks);
        const closedAuditLabels = Object.entries(state.auditResolutions || {})
          .filter(([k, a]) => a && state.marks?.[k]?.status !== 'open')
          .map(([, a]) => a.label)
          .filter(Boolean);
        if (closedAuditLabels.length) pruneResolvedFromPlans(state, closedAuditLabels);
        const auditCatalog = buildLedgerAuditCatalog(state.ledger, { maxConflicts: 32, maxPayoffs: 40, maxConsequences: 24 });
        const payload = auditCatalog.openCount > 0 ? buildPlannerPayload(state, snapshot, personaName) : null;
        return { detClosed, auditCatalog, payload, turnIdx: Number(payload?.turnIdx || state.meta.lastTurnIdx || 0) };
      });

      let aiResult = null;
      let source = 'deterministic';
      let auditError = '';
      if (cfg.useAI !== false && opts?.deterministicOnly !== true && prep.auditCatalog.openCount > 0 && prep.payload) {
        try {
          aiResult = await callJson(STORY_PIPELINE_SYSTEM, buildAuditUser(prep.payload, prep.auditCatalog.text), 'ledger-audit', 4096, '원장 미결·회수 정밀 감사');
          source = 'ai';
        } catch (err) {
          auditError = String(err?.message || err);
        }
      }

      return mutate(scopeId, (state) => {
        const applied = aiResult
          ? applyLedgerAuditResult(state, aiResult, prep.auditCatalog, prep.turnIdx)
          : { closedConflicts: 0, closedPayoffs: 0, closedConsequences: 0, totalClosed: 0, closedLabels: [], obsoleteAdded: 0, auditNote: '' };
        applyAuditResolutions(state.ledger, state.auditResolutions, state.marks);
        applyMarks(state.ledger, state.marks);
        const totalClosed = prep.detClosed + applied.totalClosed;
        const stillOpenCount = ensureArray(aiResult?.stillOpen).length || Math.max(0, prep.auditCatalog.openCount - applied.totalClosed);
        const summary = compactText(
          totalClosed > 0
            ? `T${prep.turnIdx} 정밀 감사 · ${totalClosed}건 해소·회수 처리 (남은 미결 ${stillOpenCount}건)`
            : `T${prep.turnIdx} 정밀 감사 · 점검 ${prep.auditCatalog.openCount}건 모두 유효 미결`,
          160
        );
        state.meta.lastAuditAt = now();
        state.meta.lastAuditTurn = prep.turnIdx;
        state.meta.lastAuditSummary = summary;
        if (auditError) state.meta.lastError = auditError;
        return {
          ok: true,
          scopeId,
          source,
          checked: prep.auditCatalog.openCount,
          detClosed: prep.detClosed,
          closedConflicts: applied.closedConflicts,
          closedPayoffs: applied.closedPayoffs,
          closedConsequences: applied.closedConsequences,
          totalClosed,
          stillOpenCount,
          obsoleteAdded: applied.obsoleteAdded,
          summary,
          ...(auditError ? { error: auditError } : {})
        };
      });
    };

    // Debounced background queue: a catch-up burst of turns collapses into one planner pass.
    const planQueue = (() => {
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
            .then(() => (stopped ? null : runPlanner(scopeId, runOpts)))
            .then((res) => { if (!stopped) void refreshDockStatus(scopeId); return res; })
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
        const doorTransition = doorTransitionInTurn(view);
        if (doorTransition === 'locked') st.meta.doorLockActive = true;
        else if (doorTransition === 'unlocked') st.meta.doorLockActive = false;
        await persist(scopeId, st);
        return 'ingested';
      });
      if (outcome === 'rebuild') {
        // Same turn index, different record: the turn was rerolled or edited. Re-derive outside lock.
        await rebuild(scopeId);
      }
      if (outcome !== 'dup' && (cfg.authorEnabled !== false || cfg.directorEnabled !== false)) planQueue.schedule(scopeId);
      void refreshDockStatus(scopeId);
      return { ok: true, scopeId, turnIdx: view.turnIdx };
    };

    const clearScope = (scopeId) => withLock(scopeId, async () => {
      cache.delete(scopeId);
      await sdk.storage.removeItem(STATE_KEY, scopeId);
      return { ok: true, scopeId };
    });

    const selfCheck = async () => {
      const probe = normalizeState(emptyState('__selfcheck__'), '__selfcheck__');
      const cfg = settings();
      const checks = {
        stateSchema: Array.isArray(probe.ledger.conflictTraces) && Array.isArray(probe.author.nextBeats) && Array.isArray(probe.roadmap.shortTerm.beats) && typeof probe.steering.direction === 'string',
        guidance: typeof buildLedgerPromptText(buildGuidanceItems(probe.ledger, cfg), cfg) === 'string',
        heuristicPlan: buildHeuristicPlan({ focusCharacters: ['A'], relationLines: [], worldLines: [], isEmptyInput: true, openThreads: [], ledgerTensions: [], continuityLocks: [], arcHint: '' }, probe.author, 'proactive').nextBeats.length > 0,
        language: detectStoryLang(['에리스가 촛불을 들어 보였다']) === 'ko' && detectStoryLang(['The bell tolls at midnight']) === 'en'
          && /[\uAC00-\uD7A3]/.test(buildHeuristicDirective({ lang: 'ko', focusCharacters: ['에리스'], worldLines: [], isEmptyInput: false, location: '', sceneTime: '', continuityLocks: [] }, { nextBeats: [] }, 'strong').sceneMandate),
        studioTabsAndDock: typeof sdk.ui?.registerDockButton === 'function' && typeof sdk.ui?.registerApp === 'function',
        temporalAndCastFlow: Array.isArray(probe.roadmap.timePlan.upcomingSchedule)
          && Array.isArray(probe.roadmap.castPlan.plannedAppearances)
          && resolveEffectiveSteering(probe, cfg).dwellThreshold >= 3
          && cleanTruncatedNarrativeText('아버지의 지역구 관련 행사 또는') === '아버지의 지역구 관련 행사',
        connected: sdk.transport === 'link' ? sdk.isConnected() === true : true
      };
      let llm = null;
      try { llm = await sdk.llm.getStatus(); } catch (_) {}
      return { ok: Object.values(checks).every(Boolean), id: PLUGIN_ID, version: PLUGIN_VERSION, transport: sdk.transport === 'link' ? 'link' : 'local', checks, llm };
    };

    const applyManualMarkToState = (st, key, status, label = '') => {
      const cleanLabel = compactText(label || st.marks[key]?.label || st.auditResolutions?.[key]?.label || '', 160);
      if (status) {
        st.marks[key] = { status: String(status), label: cleanLabel, at: now() };
      } else {
        delete st.marks[key];
      }
      st.marks = normalizeMarks(st.marks);
      if (status === 'open') {
        delete st.auditResolutions[key];
        const prefix = key[0];
        const matcher = cleanLabel ? buildResolvedKeyMatcher([cleanLabel]) : null;
        if (matcher) {
          Object.keys(st.auditResolutions || {}).forEach((ak) => {
            if (ak[0] === prefix && st.auditResolutions[ak]?.label && matcher(st.auditResolutions[ak].label)) {
              delete st.auditResolutions[ak];
            }
          });
        }
      } else if (status === 'resolved' || status === 'paid' || status === 'hidden') {
        if (cleanLabel) pruneResolvedFromPlans(st, [cleanLabel]);
      }
      applyAuditResolutions(st.ledger, st.auditResolutions, st.marks);
      applyMarks(st.ledger, st.marks);
    };
    const setSteering = async (scopeId = 'global', spec = {}) => {
      const s = spec && typeof spec === 'object' ? spec : {};
      const saved = await mutate(scopeId, (st) => {
        const prev = st.steering || defaultSteeringState();
        st.steering = normalizeSteeringState({
          direction: Object.prototype.hasOwnProperty.call(s, 'direction') ? s.direction : prev.direction,
          guardrails: Object.prototype.hasOwnProperty.call(s, 'guardrails') ? s.guardrails : prev.guardrails,
          pacing: Object.prototype.hasOwnProperty.call(s, 'pacing') ? s.pacing : prev.pacing,
          timeFlow: Object.prototype.hasOwnProperty.call(s, 'timeFlow') ? s.timeFlow : prev.timeFlow,
          castInteraction: Object.prototype.hasOwnProperty.call(s, 'castInteraction') ? s.castInteraction : prev.castInteraction,
          updatedAt: now()
        });
        return cloneValue(st.steering, defaultSteeringState());
      });
      let replanResult = null;
      if (s.replan === true) {
        replanResult = await runPlanner(scopeId, { force: true, reason: 'steering-updated' });
      }
      return { ok: true, scopeId, steering: saved, ...(replanResult ? { replan: replanResult } : {}) };
    };
    const clearSteering = async (scopeId = 'global', opts = {}) => {
      const cleared = await mutate(scopeId, (st) => {
        st.steering = defaultSteeringState();
        return cloneValue(st.steering, defaultSteeringState());
      });
      let replanResult = null;
      if (opts?.replan === true) {
        replanResult = await runPlanner(scopeId, { force: true, reason: 'steering-cleared' });
      }
      return { ok: true, scopeId, steering: cleared, ...(replanResult ? { replan: replanResult } : {}) };
    };
    const getRoadmap = async (scopeId = 'global') => {
      const st = await load(scopeId);
      const cfg = settings();
      return cloneValue({
        steering: st.steering,
        effectiveSteering: resolveEffectiveSteering(st, cfg),
        roadmap: st.roadmap
      }, null);
    };
    const api = Object.freeze({
      id: PLUGIN_ID,
      version: PLUGIN_VERSION,
      getState: async (scopeId = 'global') => cloneValue(await load(scopeId), null),
      getRoadmap,
      setSteering,
      clearSteering,
      replan: (scopeId = 'global') => runPlanner(scopeId, { force: true }),
      // kind 'conflict' | 'payoff' | 'consequence'; status resolved | paid | hidden | open, or '' to clear the mark.
      mark: (scopeId = 'global', kind = 'conflict', label = '', status = 'resolved') => mutate(scopeId, (st) => {
        const k = { conflict: 'c', payoff: 'p', consequence: 'q' }[kind];
        if (!k || !normalizeKey(label)) return { ok: false };
        const beforeMarks = cloneValue(st.marks, {});
        const beforeAuditRes = cloneValue(st.auditResolutions, {});
        const beforeAuthor = cloneValue(st.author, null);
        const beforeDirector = cloneValue(st.director, null);
        const key = `${k}:${normalizeKey(label)}`;
        applyManualMarkToState(st, key, status, label);
        return { ok: true, key, beforeSnapshot: { marks: beforeMarks, auditResolutions: beforeAuditRes, author: beforeAuthor, director: beforeDirector } };
      }),
      patchAuthor: (scopeId = 'global', patch = {}) => mutate(scopeId, (st) => {
        const beforeAuthor = cloneValue(st.author, null);
        const personaName = textOf(st.meta?.personaName || '');
        const lang = st.meta?.lang || 'ko';
        const merged = { ...(st.author || {}), ...(patch && typeof patch === 'object' ? patch : {}), lastUpdated: now() };
        const clean = sanitizePlanForNpcOnly(merged, personaName, lang, ensureArray(merged.focusCharacters));
        st.author = normalizeAuthorState(clean);
        return { ok: true, author: cloneValue(st.author, null), beforeSnapshot: { author: beforeAuthor } };
      }),
      patchDirector: (scopeId = 'global', patch = {}) => mutate(scopeId, (st) => {
        const beforeDirector = cloneValue(st.director, null);
        const personaName = textOf(st.meta?.personaName || '');
        const lang = st.meta?.lang || 'ko';
        const merged = { ...(st.director || {}), ...(patch && typeof patch === 'object' ? patch : {}), lastUpdated: now() };
        const clean = sanitizeDirectiveForNpcOnly(merged, personaName, lang, ensureArray(merged.focusCharacters));
        st.director = normalizeDirectorState(clean);
        return { ok: true, director: cloneValue(st.director, null), beforeSnapshot: { director: beforeDirector } };
      }),
      addObsoleteDemand: (scopeId = 'global', text = '') => mutate(scopeId, (st) => {
        const clean = compactText(text, 160);
        if (!clean) return { ok: false, reason: 'empty_text' };
        const beforeObsolete = cloneValue(ensureArray(st.meta?.obsoleteDemands), []);
        const beforeAuthor = cloneValue(st.author, null);
        const beforeDirector = cloneValue(st.director, null);
        const curTurn = Number(st.meta?.lastTurnIdx || 0);
        st.meta.obsoleteDemands = [
          ...ensureArray(st.meta?.obsoleteDemands).filter(d => normalizeKey(d?.text || '') !== normalizeKey(clean)).slice(-11),
          { text: clean, turnIdx: curTurn, at: now() }
        ];
        pruneResolvedFromPlans(st, [clean]);
        return { ok: true, obsoleteDemands: cloneValue(st.meta.obsoleteDemands, []), beforeSnapshot: { obsoleteDemands: beforeObsolete, author: beforeAuthor, director: beforeDirector } };
      }),
      clearObsoleteDemands: (scopeId = 'global') => mutate(scopeId, (st) => {
        const beforeObsolete = cloneValue(ensureArray(st.meta?.obsoleteDemands), []);
        st.meta.obsoleteDemands = [];
        return { ok: true, beforeSnapshot: { obsoleteDemands: beforeObsolete } };
      }),
      restoreSnapshot: (scopeId = 'global', snapshot = {}) => mutate(scopeId, (st) => {
        if (snapshot?.marks !== undefined) st.marks = normalizeMarks(snapshot.marks);
        if (snapshot?.auditResolutions !== undefined) st.auditResolutions = snapshot.auditResolutions && typeof snapshot.auditResolutions === 'object' ? cloneValue(snapshot.auditResolutions, {}) : {};
        if (snapshot?.author !== undefined) st.author = normalizeAuthorState(snapshot.author || {});
        if (snapshot?.director !== undefined) st.director = normalizeDirectorState(snapshot.director || {});
        if (snapshot?.steering !== undefined) st.steering = normalizeSteeringState(snapshot.steering || {});
        if (snapshot?.obsoleteDemands !== undefined) st.meta.obsoleteDemands = cloneValue(ensureArray(snapshot.obsoleteDemands), []);
        applyAuditResolutions(st.ledger, st.auditResolutions, st.marks);
        applyMarks(st.ledger, st.marks);
        return { ok: true, scopeId };
      }),
      rebuild: (scopeId = 'global', opts = {}) => rebuild(scopeId, opts),
      auditLedger: (scopeId = 'global', opts = {}) => auditLedger(scopeId, opts),
      clearScope: (scopeId = 'global') => clearScope(scopeId),
      whenIdle: (timeoutMs) => planQueue.whenIdle(timeoutMs),
      sanitizePlanForNpcOnly,
      sanitizeDirectiveForNpcOnly,
      sanitizeRoadmapForNpcOnly,
      resolveEffectiveSteering,
      buildOrReconcileRoadmap,
      isPersonaScriptedLine,
      isNpcAgencyForbiddenLine,
      buildPlannerPayload,
      buildSharedStoryContext,
      selfCheck
    });
    sdk.services.provide('storyAuthor', api);
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_StoryAuthorAPI = api;

    sdk.ipc.on('overseer', async ({ payload = {} } = {}) => {
      const cmd = String(payload?.cmd || '').trim();
      const sid = String(payload?.scopeId || 'global').trim() || 'global';
      if (cmd === 'ping') return { ok: true, id: PLUGIN_ID, version: PLUGIN_VERSION };
      if (cmd === 'getSnapshot') {
        const [state, roadmapInfo] = await Promise.all([api.getState(sid), api.getRoadmap(sid)]);
        return { ok: true, scopeId: sid, state, roadmapInfo,
          validation:{version:1,protectedLabels:state.weave.threads.filter(x=>x.secret||x.hold||x.important||stageControl(state.weave,x)?.pin).map(x=>x.label),
            pendingActors:state.weave.actions.filter(x=>['계획','진행','검토'].includes(x.phase)).map(x=>x.name)} };
      }
      if (cmd === 'mark') return api.mark(sid, payload.kind || 'conflict', payload.label || '', payload.status ?? 'resolved');
      if (cmd === 'patchAuthor') return api.patchAuthor(sid, payload.patch || {});
      if (cmd === 'patchDirector') return api.patchDirector(sid, payload.patch || {});
      if (cmd === 'setSteering') {
        const prev = await api.getState(sid);
        const res = await api.setSteering(sid, payload.spec || payload);
        return { ...res, beforeSnapshot: { steering: prev?.steering || null } };
      }
      if (cmd === 'clearSteering') {
        const prev = await api.getState(sid);
        const res = await api.clearSteering(sid, payload.opts || {});
        return { ...res, beforeSnapshot: { steering: prev?.steering || null } };
      }
      if (cmd === 'addObsoleteDemand') return api.addObsoleteDemand(sid, payload.text || '');
      if (cmd === 'clearObsoleteDemands') return api.clearObsoleteDemands(sid);
      if (cmd === 'auditLedger') return api.auditLedger(sid, payload.opts || { deterministicOnly: payload.deterministicOnly === true });
      if (cmd === 'replan') return api.replan(sid);
      if (cmd === 'rebuild') return api.rebuild(sid, payload.opts || {});
      if (cmd === 'restoreSnapshot') return api.restoreSnapshot(sid, payload.snapshot || payload);
      return { ok: false, reason: `unknown_cmd:${cmd}` };
    });

    // ══════════════════════════════════════════════════════════════════════
    // App Studio (3-Tab Layout + settingsPage: true) & LIBRA Floating BookDock
    // ══════════════════════════════════════════════════════════════════════
    const APP_OVERLAY_ID = 'libra-link-app-libra-story-author';
    const ui = {
      view: 'main',
      tab: 'roadmap',
      confirm: '',
      lastCheck: null,
      editSteering: false,
      showInjectionPreview: false,
      ledgerStatusFilter: 'open'
    };
    const uiDrafts = new Map();
    const draftOf = (key, fallback = '') => (uiDrafts.has(key) ? String(uiDrafts.get(key) ?? '') : String(fallback ?? ''));
    const setDraft = (key, val) => { uiDrafts.set(String(key), String(val ?? '')); };
    const clearDraft = (...keys) => { keys.forEach(k => uiDrafts.delete(String(k))); };

    const resolveAppScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      const scope = await sdk.memory.getScope().catch(() => null);
      return textOf(scope?.scopeId || '') || 'global';
    };

    const normalizeAppTab = (rawTab = '') => {
      const t = String(rawTab || '').trim();
      if (t === 'direction' || t === 'author' || t === 'director') return 'direction';
      if (t === 'ledger' || t === 'conflicts' || t === 'payoffs' || t === 'controls') return 'ledger';
      return 'roadmap';
    };

    const applyOpenCtx = (ctx) => {
      if (!ctx || typeof ctx !== 'object' || ctx.__saApplied) return;
      ctx.__saApplied = true;
      if (!ctx.tab) return;
      const t = String(ctx.tab);
      if (t === 'settings' || t === '@settings') {
        ui.view = 'main';
        ctx.tab = '@settings';
      } else {
        ui.view = 'main';
        ui.tab = normalizeAppTab(t);
        ctx.tab = ui.tab;
      }
      ui.confirm = '';
    };

    const isOpenConflict = c => !['resolved', 'dormant'].includes(c.status);
    const isOpenPayoff = p => ['open', 'seeded', 'ready'].includes(p.status);
    const storyPayoffs = L => L.payoffTracker.filter(p => p.source !== 'director');
    const storyConsequences = L => L.consequenceLedger.filter(q => !String(q.source || '').startsWith('director.'));
    const payoffGroupOf = p => (p.kind === 'doNotResolveYet' || p.kind === 'continuityLock' ? 'hold' : (p.status === 'ready' || p.kind === 'payoffCandidate' ? 'due' : 'open'));
    const countsOf = (L) => {
      const pays = storyPayoffs(L).filter(isOpenPayoff);
      return {
        conflicts: L.conflictTraces.filter(isOpenConflict).length,
        due: pays.filter(p => payoffGroupOf(p) === 'due').length,
        open: pays.filter(p => payoffGroupOf(p) === 'open').length,
        hold: pays.filter(p => payoffGroupOf(p) === 'hold').length
      };
    };

    const SA_ROADMAP_PACING_KO = Object.freeze({ slow: '천천히', balanced: '균형', brisk: '빠르게' });
    const SA_ROADMAP_PACING_FULL_KO = Object.freeze({ slow: '느긋한 빌드업', balanced: '균형 진행', brisk: '빠른 전개' });
    const SA_TIME_FLOW_KO = Object.freeze({ off: '끄기', subtle: '완만', balanced: '자연', active: '적극' });
    const SA_TIME_FLOW_FULL_KO = Object.freeze({ off: '끄기 (현재 장면 유지)', subtle: '완만 (여운 중심 경과)', balanced: '자연 (고착 방지 + 예정)', active: '적극 (시원한 시간 도약)' });
    const SA_CAST_FLOW_KO = Object.freeze({ off: '끄기', subtle: '절제', balanced: '자연', active: '풍성' });
    const SA_CAST_FLOW_FULL_KO = Object.freeze({ off: '끄기 (현재 인물만)', subtle: '절제 (1:1 집중 + 간접 흔적)', balanced: '자연 (개연성 등장 + 상호작용)', active: '풍성 (적극 동선 교차 + 군상극)' });
    const SA_AUTHOR_MODE_KO = Object.freeze({ supportive: '보조', proactive: '주도', aggressive: '공격적' });
    const SA_DIRECTOR_MODE_KO = Object.freeze({ light: '가볍게', balanced: '균형', strong: '강하게', absolute: '절대' });

    const cycleOrder = (list, cur) => {
      const idx = list.indexOf(cur);
      return list[(idx >= 0 ? idx + 1 : 0) % list.length];
    };

    // ── LIBRA Floating (BookDock) Integration — Dashboard card by default (floatingDockMode = 'dashboard', live = false) ──
    let disposeDockBtn = null;
    let disposeDockWidget = null;

    const buildStoryProgressSummary = (st = {}, cfg = {}, eff = {}) => {
      const n = countsOf(st.ledger);
      const pacingKo = SA_ROADMAP_PACING_KO[eff.pacing || 'balanced'] || '균형';
      const timeKo = SA_TIME_FLOW_KO[eff.timeFlow || cfg.timeFlowIntensity || 'balanced'] || '자연';
      const castKo = SA_CAST_FLOW_KO[eff.castInteraction || cfg.castInteractionIntensity || 'balanced'] || '자연';
      const countsText = `갈등 ${n.conflicts} · 떡밥 ${n.due + n.open + n.hold}`;
      if (cfg.enabled === false) {
        return { status: '비활성화됨', detail: countsText, progress: null, n };
      }
      const rm = st.roadmap || {};
      const mt = rm.midTerm || {};
      const lt = rm.longTerm || {};
      const shortTerm = rm.shortTerm || {};
      const midSteps = ensureArray(mt.steps).filter(Boolean);
      const longMs = ensureArray(lt.milestones).filter(Boolean);
      const shortBeats = ensureArray(shortTerm.beats).filter(Boolean);
      const immediateHint = compactText(
        shortTerm.goal || shortBeats[0] || st.author?.narrativeGoal || st.author?.nextBeats?.[0] || '',
        96
      );

      if (midSteps.length > 0) {
        const cur = Math.max(0, Math.min(midSteps.length - 1, Math.floor(Number(mt.currentStepIdx || 0))));
        const progress = Math.max(0, Math.min(1, (cur + 1) / midSteps.length));
        const pct = Math.round(progress * 100);
        const title = compactText(mt.title || lt.title || st.author?.currentArc || '진행 중인 챕터', 22);
        const stepTxt = immediateHint || compactText(midSteps[cur], 96);
        const detail = [stepTxt, countsText].filter(Boolean).join(' · ');
        return { status: `${title} · ${cur + 1}/${midSteps.length} (${pct}%)`, detail, progress, n };
      }
      if (longMs.length > 0) {
        const cur = Math.max(0, Math.min(longMs.length - 1, Math.floor(Number(lt.currentMilestoneIdx || 0))));
        const progress = Math.max(0, Math.min(1, (cur + 1) / longMs.length));
        const pct = Math.round(progress * 100);
        const title = compactText(lt.title || st.author?.currentArc || '대서사 아크', 22);
        const stepTxt = immediateHint || compactText(longMs[cur], 96);
        const detail = [stepTxt, countsText].filter(Boolean).join(' · ');
        return { status: `${title} · ${cur + 1}/${longMs.length} (${pct}%)`, detail, progress, n };
      }
      const fallbackTitle = compactText(mt.title || lt.title || st.author?.currentArc || '', 24);
      const status = fallbackTitle || `호흡 ${pacingKo} · 시간 ${timeKo} · 인물 ${castKo}`;
      const detail = [immediateHint || '아직 설계된 로드맵이 없습니다.', countsText].filter(Boolean).join(' · ');
      return { status, detail, progress: null, n };
    };

    const buildDockControls = (cfg = {}, eff = {}) => {
      const pacingKo = SA_ROADMAP_PACING_KO[eff.pacing || 'balanced'] || '균형';
      const timeKo = SA_TIME_FLOW_KO[eff.timeFlow || cfg.timeFlowIntensity || 'balanced'] || '자연';
      const castKo = SA_CAST_FLOW_KO[eff.castInteraction || cfg.castInteractionIntensity || 'balanced'] || '자연';
      return [
        { id: 'pacing', icon: '🧭', label: `호흡:${pacingKo}`, bar: false, title: '전개 호흡 전환' },
        { id: 'timeFlow', icon: '⏳', label: `시간:${timeKo}`, bar: false, title: '시간 흐름 강도 전환' },
        { id: 'castFlow', icon: '👥', label: `인물:${castKo}`, bar: false, title: '인물 등장·상호작용 강도 전환' },
        { id: 'replan', icon: '🗺️', label: '로드맵설계', primary: true, bar: false, title: '로드맵 즉시 갱신' },
        { id: 'open', icon: '✍️', label: '열기', bar: false, title: '스토리 작가 스튜디오 열기' }
      ];
    };

    const refreshDockStatus = async (explicitScopeId = '') => {
      if (stopped) return;
      const cfg = settings();
      const dockMode = String(cfg.floatingDockMode || 'dashboard');
      if (dockMode === 'off') return;
      try {
        const sid = explicitScopeId || (await resolveAppScope({}));
        const st = await load(sid);
        const eff = resolveEffectiveSteering(st, cfg);
        const summary = buildStoryProgressSummary(st, cfg, eff);
        const n = summary.n;
        const badge = n.due > 0 ? `🎁${n.due}` : (n.conflicts > 0 ? String(n.conflicts) : '');
        if (disposeDockBtn) {
          sdk.ui.updateDockButton?.('story-author-open', { badge, active: cfg.enabled !== false });
        }
        if (disposeDockWidget && sdk.ui.dockWidgetsSupported?.()) {
          sdk.ui.updateDockWidget?.('story-author-widget', {
            status: summary.status,
            detail: summary.detail,
            progress: summary.progress,
            accent: cfg.enabled === false ? '#64748b' : '#a78bfa',
            live: dockMode === 'widget' && cfg.enabled !== false,
            controls: buildDockControls(cfg, eff)
          });
        }
      } catch (_) {}
    };

    const registerDockSurface = () => {
      if (stopped) return;
      const cfg = settings();
      const dockMode = String(cfg.floatingDockMode || 'dashboard');
      try { disposeDockBtn?.(); } catch (_) {}
      disposeDockBtn = null;
      try { disposeDockWidget?.(); } catch (_) {}
      disposeDockWidget = null;

      if (dockMode === 'off') return;

      if (dockMode === 'icon' || !sdk.ui.dockWidgetsSupported?.()) {
        try {
          disposeDockBtn = sdk.ui.registerDockButton({
            id: 'story-author-open',
            label: '스토리 작가',
            shortLabel: '스토리 작가',
            icon: '✍️',
            placement: 'bar',
            category: 'narrative',
            order: 18,
            badge: '',
            active: cfg.enabled !== false,
            title: 'LIBRA Story Author 열기',
            onClick: () => ({ openApp: PLUGIN_ID, closeMenu: true })
          });
        } catch (_) {}
        return;
      }

      try {
        disposeDockWidget = sdk.ui.registerDockWidget({
          id: 'story-author-widget',
          icon: '✍️',
          title: '스토리 작가',
          status: cfg.enabled === false ? '비활성화됨' : '로드맵 대기 중',
          detail: '현재 진행 스토리와 단계를 불러오는 중입니다.',
          progress: null,
          accent: cfg.enabled === false ? '#64748b' : '#a78bfa',
          live: dockMode === 'widget' && cfg.enabled !== false,
          order: 20,
          controls: buildDockControls(cfg, { pacing: 'balanced' }),
          onControl: async (controlId, ctx = {}) => {
            const sid = await resolveAppScope(ctx);
            if (controlId === 'pacing') {
              const st = await load(sid);
              const curEff = resolveEffectiveSteering(st, settings());
              const nextPacing = cycleOrder(['slow', 'balanced', 'brisk'], curEff.pacing || 'balanced');
              await setSteering(sid, { pacing: nextPacing, replan: false });
              await refreshDockStatus(sid);
              return { ok: true, toast: `🧭 전개 호흡: ${SA_ROADMAP_PACING_FULL_KO[nextPacing] || nextPacing}` };
            }
            if (controlId === 'timeFlow') {
              const st = await load(sid);
              const curEff = resolveEffectiveSteering(st, settings());
              const nextTf = cycleOrder(['subtle', 'balanced', 'active', 'off'], curEff.timeFlow || 'balanced');
              await sdk.settings.set('timeFlowIntensity', nextTf);
              if (st.steering?.timeFlow) await setSteering(sid, { timeFlow: '' });
              await refreshDockStatus(sid);
              return { ok: true, toast: `⏳ 시간 흐름 강도: ${SA_TIME_FLOW_FULL_KO[nextTf] || nextTf}` };
            }
            if (controlId === 'castFlow') {
              const st = await load(sid);
              const curEff = resolveEffectiveSteering(st, settings());
              const nextCi = cycleOrder(['subtle', 'balanced', 'active', 'off'], curEff.castInteraction || 'balanced');
              await sdk.settings.set('castInteractionIntensity', nextCi);
              if (st.steering?.castInteraction) await setSteering(sid, { castInteraction: '' });
              await refreshDockStatus(sid);
              return { ok: true, toast: `👥 인물 등장·상호작용 강도: ${SA_CAST_FLOW_FULL_KO[nextCi] || nextCi}` };
            }
            if (controlId === 'replan') {
              const res = await runPlanner(sid, { force: true, reason: 'dock-replan' });
              await refreshDockStatus(sid);
              return { ok: res?.ok !== false, toast: `🗺️ 서사 로드맵·감독 지시 갱신 완료` };
            }
            return { openApp: PLUGIN_ID, closeMenu: true };
          }
        });
      } catch (_) {}
    };

    registerDockSurface();
    void refreshDockStatus();
    const unsubStatus = sdk.onStatus?.(({ connected: isConn } = {}) => {
      registerDockSurface();
      if (isConn !== false) void refreshDockStatus();
    });

    // ── Scoped DOM Enhancer: Draft Preservation, Live Ledger Search & Ctrl/Cmd+Enter ──
    let detachDomEnhancer = null;
    const applyLiveLedgerDomFilter = (root, rawQuery = '') => {
      if (!root) return;
      const q = textOf(rawQuery).toLowerCase();
      const statusMode = ui.ledgerStatusFilter || 'open';
      const items = root.querySelectorAll?.('[data-sa-filter-item="1"]') || [];
      let shown = 0;
      let total = 0;
      items.forEach((el) => {
        total += 1;
        const itemState = el.getAttribute?.('data-sa-filter-state') || 'open';
        const hay = String(el.getAttribute?.('data-sa-filter-text') || el.textContent || '').toLowerCase();
        let stateOk = true;
        if (statusMode === 'open') stateOk = itemState !== 'closed';
        else if (statusMode === 'due') stateOk = itemState === 'due';
        const queryOk = !q || hay.includes(q);
        const visible = stateOk && queryOk;
        el.hidden = !visible;
        if (visible) shown += 1;
      });
      const counter = root.querySelector?.('[data-sa-filter-count="1"]');
      if (counter) {
        counter.textContent = q || statusMode !== 'all' ? `표시 ${shown} / 전체 ${total}` : `전체 ${total}건`;
      }
    };

    const attachDomEnhancer = () => {
      // The link overlay lives in this plugin's document. The host SafeDocument
      // cannot receive form events and does not contain the overlay.
      const doc = typeof document !== 'undefined' ? document : null;
      if (doc?.addEventListener && typeof doc.body === 'object') {
        if (!doc || stopped || detachDomEnhancer) return;
        const onInput = (ev) => {
          const t = ev?.target;
          const root = t?.closest?.(`#${APP_OVERLAY_ID}`);
          if (!root) return;
          const draftKey = t?.getAttribute?.('data-sa-draft') || '';
          if (draftKey) setDraft(draftKey, t.value ?? '');
          if (t?.getAttribute?.('data-sa-ledger-filter') === '1') {
            applyLiveLedgerDomFilter(root, t.value ?? '');
          }
        };
        const onKeyDown = (ev) => {
          if (!(ev?.ctrlKey || ev?.metaKey) || ev?.key !== 'Enter') return;
          const t = ev?.target;
          const root = t?.closest?.(`#${APP_OVERLAY_ID}`);
          if (!root) return;
          const steerForm = t?.closest?.('[data-ext-form="sa-steering"]');
          if (steerForm) {
            const submitBtn = steerForm.querySelector?.('[data-ext-action="sa-save-steering"][data-replan="1"]')
              || steerForm.querySelector?.('[data-ext-action="sa-save-steering"]');
            if (submitBtn) {
              ev.preventDefault();
              submitBtn.click();
            }
          }
        };
        // Sandbox/iframe hosts may refuse 'input'/'change' listeners (or return a rejected Promise).
        // Attach defensively so a blocked listener never becomes an uncaught error.
        const safeAdd = (type, fn) => {
          try {
            const ret = doc.addEventListener(type, fn, true);
            if (ret && typeof ret.catch === 'function') ret.catch(() => {});
          } catch (_) {}
        };
        const safeRemove = (type, fn) => {
          try {
            const ret = doc.removeEventListener(type, fn, true);
            if (ret && typeof ret.catch === 'function') ret.catch(() => {});
          } catch (_) {}
        };
        safeAdd('input', onInput);
        safeAdd('change', onInput);
        safeAdd('keydown', onKeyDown);
        detachDomEnhancer = () => {
          safeRemove('input', onInput);
          safeRemove('change', onInput);
          safeRemove('keydown', onKeyDown);
        };
      }
    };
    attachDomEnhancer();

    const sourceChip = (source, turn) => (source
      ? `<span class="sa-chip ${source === 'ai' ? 'is-ai' : 'is-auto'}">T${turn} · ${source === 'ai' ? 'AI' : (source === 'kept' ? '유지' : '규칙 폴백')}</span>`
      : '<span class="sa-chip">아직 없음</span>');
    const markBtn = (kind, item, status, label, title, cls = '') => `<button type="button" class="sa-x${cls ? ` ${cls}` : ''}" title="${escHtml(title)}" data-ext-action="sa-mark" data-key="${escHtml(markKeyOf(kind, item))}" data-status="${status}" data-label="${escHtml(kind === 'q' ? (item.decision || item.immediateResult) : item.label)}">${label}</button>`;

    const nowHtml = (st, cfg) => {
      const A = st.author || {};
      const rm = st.roadmap || {};
      const eff = resolveEffectiveSteering(st, cfg);
      const cur = SA_PHASES.findIndex(([id]) => id === A.scenePhase);
      const phase = SA_PHASES.map(([id, ko], i) => `<span class="${i === cur ? 'is-on' : (cur >= 0 && i < cur ? 'is-past' : '')}" title="${id}">${ko}</span>`).join('<i></i>');
      const arcTitle = A.currentArc || rm.longTerm?.title || eff.userDirection || '아직 정해진 아크가 없습니다';
      const streak = Number(rm.emptyTurnStreak || 0);
      return `<div class="sa-now">
        <div><span class="sa-k">지금 이야기 ${streak > 0 ? `<span class="sa-chip is-live" style="margin-left:6px">🤖 자율 연재 · 연속 빈 입력 ${streak}턴</span>` : ''}</span><div class="sa-arc">${escHtml(arcTitle)}</div></div>
        <div><span class="sa-k">장면 단계${cur < 0 && A.scenePhase ? ` · ${escHtml(A.scenePhase)}` : ''}</span><div class="sa-phase">${phase}</div></div>
        ${A.primaryTension ? `<div class="sa-tension"><b>핵심 긴장</b>${escHtml(A.primaryTension)}</div>` : ''}
      </div>`;
    };

    const miniContextHtml = (st, cfg) => {
      const A = st.author || {};
      const rm = st.roadmap || {};
      const eff = resolveEffectiveSteering(st, cfg);
      const phaseHit = SA_PHASES.find(([id]) => id === A.scenePhase);
      const phaseKo = phaseHit ? phaseHit[1] : (A.scenePhase || '대기');
      const arcTitle = A.currentArc || rm.longTerm?.title || eff.effectiveDirection || '진행 중인 서사 아크 없음';
      return `<div class="sa-mini-ctx">
        <div class="sa-mini-ctx-main">
          <span class="sa-chip is-ai">단계 · ${escHtml(phaseKo)}</span>
          <span class="sa-mini-ctx-arc">${escHtml(compactText(arcTitle, 78))}</span>
          ${A.primaryTension ? `<span class="sa-muted">· 긴장: ${escHtml(compactText(A.primaryTension, 64))}</span>` : ''}
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <span class="sa-chip">호흡 · ${escHtml(SA_ROADMAP_PACING_KO[eff.pacing] || '균형')}</span>
          <span class="sa-chip">작가 · ${escHtml(SA_AUTHOR_MODE_KO[cfg.authorMode] || '주도')}</span>
          <span class="sa-chip">감독 · ${escHtml(SA_DIRECTOR_MODE_KO[cfg.directorMode] || '강하게')}</span>
        </div>
      </div>`;
    };

    const quickSteeringBarHtml = (st, cfg) => {
      const eff = resolveEffectiveSteering(st, cfg);
      const curPacing = eff.pacing || 'balanced';
      const curTime = eff.timeFlow || 'balanced';
      const curCast = eff.castInteraction || 'balanced';
      const curAuthor = String(cfg.authorMode || 'proactive');
      const curDir = String(cfg.directorMode || 'strong');
      const autoOn = cfg.autoAdvanceOnEmptyInput !== false;
      return `<div class="sa-quickstack">
        <div class="sa-quickrow">
          <div class="sa-qgroup">
            <b title="단기·중기 챕터 전개 속도">🧭 전개 호흡</b>
            ${[['slow', '🐢 천천히'], ['balanced', '⚖️ 균형'], ['brisk', '⚡ 빠르게']].map(([val, lbl]) => `<button type="button" class="sa-pill${curPacing === val ? ' is-on' : ''}" data-ext-action="sa-quick-pacing" data-pacing="${val}">${lbl}</button>`).join('')}
          </div>
          <span class="sa-qsep"></span>
          <div class="sa-qgroup">
            <b title="한 장면에만 고착되는 것을 막고 며칠 후·한 달 후 예정과 시간 경과를 추진하는 강도">⏳ 시간 흐름</b>
            ${[['off', '끄기'], ['subtle', '완만'], ['balanced', '자연'], ['active', '적극']].map(([val, lbl]) => `<button type="button" class="sa-pill${curTime === val ? ' is-on' : ''}" data-ext-action="sa-quick-flow" data-axis="time" data-val="${val}">${lbl}</button>`).join('')}
          </div>
          <span class="sa-qsep"></span>
          <div class="sa-qgroup">
            <b title="이야기 개연성에 맞춘 주변 인물 등장과 인물 간 상호작용 강도 (억지 난입 방지)">👥 인물 등장·상호작용</b>
            ${[['off', '끄기'], ['subtle', '절제'], ['balanced', '자연'], ['active', '풍성']].map(([val, lbl]) => `<button type="button" class="sa-pill${curCast === val ? ' is-on' : ''}" data-ext-action="sa-quick-flow" data-axis="cast" data-val="${val}">${lbl}</button>`).join('')}
          </div>
        </div>
        <div class="sa-quickrow" style="padding-top:6px;border-top:1px dashed #1f2533">
          <div class="sa-qgroup">
            <b>✍️ 작가 주도성</b>
            ${[['supportive', '보조'], ['proactive', '주도'], ['aggressive', '공격적']].map(([val, lbl]) => `<button type="button" class="sa-pill${curAuthor === val ? ' is-on' : ''}" data-ext-action="sa-quick-setting" data-key="authorMode" data-val="${val}">${lbl}</button>`).join('')}
          </div>
          <span class="sa-qsep"></span>
          <div class="sa-qgroup">
            <b>🎬 감독 강도</b>
            ${[['light', '가볍게'], ['balanced', '균형'], ['strong', '강하게'], ['absolute', '절대']].map(([val, lbl]) => `<button type="button" class="sa-pill${curDir === val ? ' is-on' : ''}" data-ext-action="sa-quick-setting" data-key="directorMode" data-val="${val}">${lbl}</button>`).join('')}
          </div>
          <span class="sa-qsep"></span>
          <div class="sa-qgroup">
            <button type="button" class="sa-pill${autoOn ? ' is-live-on' : ''}" data-ext-action="sa-toggle-empty-advance" title="빈 입력 시 로드맵에 따라 자동으로 다음 사건을 전개합니다">${autoOn ? '⏎ 빈 입력 자율연재 ON' : '⏸ 빈 입력 자율연재 OFF'}</button>
          </div>
        </div>
      </div>`;
    };

    const roadmapHtml = (st, cfg) => {
      const rm = st.roadmap || defaultRoadmapState();
      const eff = resolveEffectiveSteering(st, cfg);
      const curTurn = Number(st.meta?.lastTurnIdx || 0);
      const hasRm = Boolean(rm.lastUpdated && (rm.longTerm?.arc || rm.midTerm?.objective || rm.shortTerm?.beats?.length));
      const rmTurn = Number(rm.shortTerm?.plannedAtTurn ?? st.author?.lastPlanTurn ?? 0);
      const beatOffset = (hasRm && curTurn >= rmTurn) ? (curTurn - rmTurn) : 0;
      const isHeuristicRm = Boolean(hasRm && rm.source && rm.source !== 'ai');
      const modeChip = (eff.hasUserDirection || eff.hasUserGuardrails)
        ? `<span class="sa-chip is-user">🧭 유저 방향성${eff.hasUserDirection && eff.hasUserGuardrails ? '·가드레일' : (eff.hasUserDirection ? ' 지정 (가드레일 AI 자율)' : ' 미지정 · 유저 가드레일')}</span>`
        : (isHeuristicRm
          ? '<span class="sa-chip is-auto">⚙️ 규칙 폴백 (AI 미연결·대기)</span>'
          : '<span class="sa-chip is-ai">🤖 완전 자율 설계 (방향성·가드레일 자동)</span>');
      const dirBadgeLabel = eff.hasUserDirection ? '유저' : (isHeuristicRm ? '규칙 폴백' : 'AI 자율');
      const dirBadgeCls = eff.hasUserDirection ? 'is-user' : (isHeuristicRm ? 'is-auto' : 'is-ai');
      const dirDisplay = eff.effectiveDirection
        ? `${escHtml(eff.effectiveDirection)} <span class="sa-chip ${dirBadgeCls}">${dirBadgeLabel}</span>`
        : '<span class="sa-muted">비워 두어도 첫 턴 또는 로드맵 설계 시 AI가 캐릭터·세계관에 맞춰 스스로 방향성을 정합니다.</span>';
      const fallbackNotice = (isHeuristicRm && cfg.useAI !== false)
        ? `<div class="sa-why" style="margin:0 0 8px;padding:7px 10px;border-radius:8px;background:rgba(251,191,36,.08);border:1px solid rgba(251,191,36,.28);color:#fde68a">⚠️ 본체 AI 연결이 없거나 호출에 실패해 규칙 기반 기본 로드맵으로 채웠습니다.${st.meta?.lastError ? ` <span class="sa-muted" style="color:#fcd34d">(${escHtml(st.meta.lastError)})</span>` : ''}</div>`
        : '';
      const guardList = eff.effectiveGuardrails;
      const guardDisplay = guardList.length
        ? guardList.slice(0, 5).map(g => `<span class="sa-tag${eff.hasUserGuardrails ? ' is-hold' : ''}">🔒 ${escHtml(g)}</span>`).join('')
        : '<span class="sa-muted">미지정 — AI가 캐릭터성·개연성 보호 가드레일을 자동으로 세웁니다.</span>';

      const draftDirVal = draftOf('f_direction', st.steering?.direction || '');
      const draftGuardVal = draftOf('f_guardrails', ensureArray(st.steering?.guardrails).join('\n'));
      const draftPacingVal = draftOf('f_pacing', eff.pacing || 'balanced') || eff.pacing || 'balanced';
      const draftTimeFlowVal = uiDrafts.has('f_timeFlow') ? draftOf('f_timeFlow', '') : (st.steering?.timeFlow || '');
      const draftCastFlowVal = uiDrafts.has('f_castInteraction') ? draftOf('f_castInteraction', '') : (st.steering?.castInteraction || '');

      const editorHtml = ui.editSteering ? `<div class="sa-steer-editor" data-ext-form="sa-steering">
        <div class="sa-steer-fields">
          <div class="sa-steer-field is-full">
            <label>🧭 서사 방향성 (선택 · 비워 두면 AI가 알아서 진행 · Ctrl+Enter 즉시 설계)</label>
            <textarea class="ext-app-input" name="f_direction" data-sa-draft="f_direction" placeholder="원하는 분위기·관계 흐름·장기 목표만 가볍게 적어 주세요. 비워 두면 AI가 캐릭터 설정과 오프닝을 보고 스스로 서사를 설계합니다.">${escHtml(draftDirVal)}</textarea>
          </div>
          <div class="sa-steer-field is-full">
            <label>🛡️ 가드레일 (선택 · 줄바꿈 또는 ; 구분 · 비워 두면 AI가 알아서 보호)</label>
            <textarea class="ext-app-input" name="f_guardrails" data-sa-draft="f_guardrails" placeholder="절대 피할 전개나 꼭 지킬 선을 적어 주세요 (예: 주요 인물 사망 금지; 급전개 고백 금지). 비워 두면 AI가 알아서 세웁니다.">${escHtml(draftGuardVal)}</textarea>
          </div>
          <div class="sa-steer-field">
            <label>⏱️ 전개 호흡</label>
            <select class="ext-app-select" name="f_pacing" data-sa-draft="f_pacing">
              <option value="slow"${draftPacingVal === 'slow' ? ' selected' : ''}>천천히 · 감정선과 디테일 위주</option>
              <option value="balanced"${draftPacingVal === 'balanced' ? ' selected' : ''}>균형 · 자연스러운 사건·관계 전진 (기본)</option>
              <option value="brisk"${draftPacingVal === 'brisk' ? ' selected' : ''}>빠르게 · 시원한 사건·국면 전환</option>
            </select>
          </div>
          <div class="sa-steer-field">
            <label>⏳ 이 채팅의 시간 흐름 강도</label>
            <select class="ext-app-select" name="f_timeFlow" data-sa-draft="f_timeFlow">
              <option value=""${draftTimeFlowVal === '' ? ' selected' : ''}>기본 설정 따름 (${escHtml(SA_TIME_FLOW_KO[cfg.timeFlowIntensity || 'balanced'] || '자연')})</option>
              <option value="off"${draftTimeFlowVal === 'off' ? ' selected' : ''}>끄기 · 현재 장면·시간 유지</option>
              <option value="subtle"${draftTimeFlowVal === 'subtle' ? ' selected' : ''}>완만 · 충분히 머문 뒤 시간 경과</option>
              <option value="balanced"${draftTimeFlowVal === 'balanced' ? ' selected' : ''}>자연 · 장면 고착 방지 + 며칠/한 달 예정</option>
              <option value="active"${draftTimeFlowVal === 'active' ? ' selected' : ''}>적극 · 빠른 장면 전환 · 시원한 시간 도약</option>
            </select>
          </div>
          <div class="sa-steer-field is-full">
            <label>👥 이 채팅의 인물 등장 · 상호작용 강도</label>
            <select class="ext-app-select" name="f_castInteraction" data-sa-draft="f_castInteraction">
              <option value=""${draftCastFlowVal === '' ? ' selected' : ''}>기본 설정 따름 (${escHtml(SA_CAST_FLOW_KO[cfg.castInteractionIntensity || 'balanced'] || '자연')})</option>
              <option value="off"${draftCastFlowVal === 'off' ? ' selected' : ''}>끄기 · 현재 등장 중인 인물에만 집중</option>
              <option value="subtle"${draftCastFlowVal === 'subtle' ? ' selected' : ''}>절제 · 1:1 깊이 우선 + 간접 흔적/예고 위주</option>
              <option value="balanced"${draftCastFlowVal === 'balanced' ? ' selected' : ''}>자연 · 개연성 있는 합류 + 인물 간 자연스러운 상호작용</option>
              <option value="active"${draftCastFlowVal === 'active' ? ' selected' : ''}>풍성 · 적극적 동선 교차 + 입체적 다인 군상극 (억지 난입 제외)</option>
            </select>
          </div>
        </div>
        <div class="sa-steer-foot">
          <span class="sa-muted">입력 중인 초안은 백그라운드 갱신 중에도 자동 보존됩니다 (Ctrl/Cmd+Enter로 저장 후 로드맵 설계).</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${(st.steering?.direction || st.steering?.guardrails?.length || uiDrafts.has('f_direction') || uiDrafts.has('f_guardrails')) ? '<button type="button" class="ext-app-btn" data-ext-action="sa-clear-steering" title="유저 방향성·가드레일을 비우고 AI 완전 자율에 맡깁니다">↺ 비우고 AI에 맡기기</button>' : ''}
            <button type="button" class="ext-app-btn" data-ext-action="sa-save-steering">💾 저장</button>
            <button type="button" class="ext-app-btn ext-app-btn-primary" data-ext-action="sa-save-steering" data-replan="1">🗺️ 저장 후 로드맵 설계</button>
          </div>
        </div>
      </div>` : '';

      const shortBeats = ensureArray(rm.shortTerm?.beats);
      const midSteps = ensureArray(rm.midTerm?.steps);
      const longMs = ensureArray(rm.longTerm?.milestones);
      const doneCh = ensureArray(rm.midTerm?.completedChapters);

      const dwellNow = Number(st.meta?.sceneDwellTurns || 0);
      const dwellLim = Number(eff.dwellThreshold || 5);
      const isDwellWarn = eff.timeFlow !== 'off' && dwellNow >= dwellLim;
      const cleanCurSpot = terminalLocationOf(st.meta?.lastSceneLoc || '');
      const schedList = ensureArray(rm.timePlan?.upcomingSchedule);
      const appearList = ensureArray(rm.castPlan?.plannedAppearances);

      const flowPanelsHtml = `<div class="sa-flow-grid">
        <div class="sa-flow-box">
          <div class="sa-flow-hd">
            <span>⏳ 시간 흐름 · 향후 예정표</span>
            <span style="display:inline-flex;gap:5px;align-items:center;flex-wrap:wrap">
              ${eff.timeFlow !== 'off' && dwellNow > 0 ? `<span class="sa-chip${isDwellWarn ? ' is-warn' : ''}" title="${escHtml(st.meta?.lastSceneLoc || '')}">${cleanCurSpot ? `${escHtml(compactText(cleanCurSpot, 24))} ` : ''}체류 ${dwellNow}턴${isDwellWarn ? ' · 전환 시점' : ` / ${dwellLim}턴`}</span>` : ''}
              <span class="sa-chip is-ai">강도 · ${escHtml(SA_TIME_FLOW_KO[eff.timeFlow] || '자연')}</span>
            </span>
          </div>
          ${eff.timeFlow === 'off'
            ? '<div class="sa-muted">시간 흐름 강도가 <b>끄기</b>로 설정되어 있어 인위적인 시간 경과나 장면 전환을 재촉하지 않습니다.</div>'
            : `${(rm.timePlan?.nextTransition || rm.shortTerm?.transitionBridge) ? `<div class="sa-why" style="margin-top:0;color:#cbd5e1"><b>다음 시간·장면 전환:</b> ${escHtml(rm.timePlan?.nextTransition || rm.shortTerm?.transitionBridge)}</div>` : ''}
               ${schedList.length ? `<div class="sa-sched-list">${schedList.map(s => `<div class="sa-sched-row"><span class="sa-hz-badge">${escHtml(s.horizon || '예정')}</span><div><div style="color:#f1f5f9;font-weight:600">${escHtml(s.event)}</div>${s.trigger ? `<div class="sa-muted" style="font-size:11.5px;margin-top:2px">계기 · ${escHtml(s.trigger)}</div>` : ''}</div></div>`).join('')}</div>` : '<div class="sa-muted">로드맵 설계 시 다음 날 · 며칠 후 · 한 달 후의 예정 타임라인이 이곳에 채워집니다.</div>'}`}
        </div>
        <div class="sa-flow-box">
          <div class="sa-flow-hd">
            <span>👥 인물 등장 · 상호작용 설계</span>
            <span class="sa-chip is-ai">강도 · ${escHtml(SA_CAST_FLOW_KO[eff.castInteraction] || '자연')}</span>
          </div>
          ${eff.castInteraction === 'off'
            ? '<div class="sa-muted">인물 등장·상호작용 강도가 <b>끄기</b>로 설정되어 있어 현재 장면의 인물에만 집중합니다.</div>'
            : `${rm.castPlan?.activeEnsemble ? `<div class="sa-why" style="margin-top:0;color:#cbd5e1"><b>현재 상호작용 구도:</b> ${escHtml(rm.castPlan.activeEnsemble)}</div>` : ''}
               ${appearList.length ? `<div class="sa-sched-list">${appearList.map(a => `<div class="sa-cast-card"><div class="sa-cast-top"><span class="sa-cast-name">👤 ${escHtml(a.character)}</span>${a.timing ? `<span class="sa-chip">${escHtml(a.timing)}</span>` : ''}</div>${a.rationale ? `<div style="color:#cbd5e1"><b>개연성 근거:</b> ${escHtml(a.rationale)}</div>` : ''}${a.interactionHook ? `<div class="sa-muted" style="font-size:11.5px"><b>상호작용:</b> ${escHtml(a.interactionHook)}</div>` : ''}</div>`).join('')}</div>` : '<div class="sa-muted">주변 세계관 인물이 확인되면 억지 난입 없이 이야기 흐름에 맞는 등장 시점과 개연성 근거를 이곳에 설계합니다.</div>'}`}
        </div>
      </div>`;

      const horizonsHtml = hasRm ? `<div class="sa-horizons">
        <div class="sa-hz">
          <div class="sa-hz-hd"><span>⚡ 단기 서사 <small class="sa-muted">${escHtml(rm.shortTerm?.timeSpan || '1~4턴')}</small></span>${sourceChip(rm.source, rmTurn)}</div>
          <div class="sa-hz-title">${escHtml(rm.shortTerm?.goal || '즉시 전개 목표')}</div>
          ${shortBeats.length ? `<ol class="sa-hz-steps">${shortBeats.slice(0, 4).map((b, idx) => {
            const cls = idx < beatOffset ? 'is-done' : (idx === Math.min(beatOffset, shortBeats.length - 1) ? 'is-cur' : '');
            const mark = idx < beatOffset ? '✓' : (idx === Math.min(beatOffset, shortBeats.length - 1) ? '▶' : String(idx + 1));
            return `<li class="${cls}"><b>${mark}</b><span>${escHtml(b)}</span></li>`;
          }).join('')}</ol>` : '<div class="sa-muted">준비된 단기 비트가 없습니다.</div>'}
          ${rm.shortTerm?.transitionBridge ? `<div class="sa-hz-meta">전환 다리 · ${escHtml(rm.shortTerm.transitionBridge)}</div>` : ''}
        </div>
        <div class="sa-hz">
          <div class="sa-hz-hd"><span>📖 중기 서사 <small class="sa-muted">${escHtml(rm.midTerm?.timeHorizon || '현재 챕터 · 5~12턴')}</small></span><span class="sa-chip">T${rm.midTerm?.startedTurn || 0}~</span></div>
          <div class="sa-hz-title">${escHtml(rm.midTerm?.title || '진행 중인 챕터')}</div>
          <div class="sa-hz-desc">${escHtml(rm.midTerm?.objective || '')}</div>
          ${midSteps.length ? `<ol class="sa-hz-steps">${midSteps.map((s, idx) => {
            const curIdx = Number(rm.midTerm?.currentStepIdx || 0);
            const cls = idx < curIdx ? 'is-done' : (idx === curIdx ? 'is-cur' : '');
            const mark = idx < curIdx ? '✓' : (idx === curIdx ? '▶' : '○');
            return `<li class="${cls}"><b>${mark}</b><span>${escHtml(s)}</span></li>`;
          }).join('')}</ol>` : ''}
          ${rm.midTerm?.exitCondition ? `<div class="sa-hz-meta">다음 챕터 조건 · ${escHtml(rm.midTerm.exitCondition)}</div>` : ''}
          ${doneCh.length ? `<details class="sa-more"><summary>완주한 지난 챕터 ${doneCh.length}</summary>${doneCh.slice().reverse().map(c => `<div class="sa-why">✓ <b>${escHtml(c.title || `T${c.completedTurn}`)}</b>: ${escHtml(c.summary)}</div>`).join('')}</details>` : ''}
        </div>
        <div class="sa-hz">
          <div class="sa-hz-hd"><span>🏔️ 장기 서사 <small class="sa-muted">${escHtml(rm.longTerm?.timeHorizon || '전체 큰 줄기')}</small></span><span class="sa-chip">${escHtml(SA_ROADMAP_PACING_FULL_KO[eff.pacing] || '균형 진행')}</span></div>
          <div class="sa-hz-title">${escHtml(rm.longTerm?.title || '대서사 아크')}</div>
          <div class="sa-hz-desc">${escHtml(rm.longTerm?.arc || '')}</div>
          ${longMs.length ? `<ol class="sa-hz-steps">${longMs.map((m, idx) => {
            const curIdx = Number(rm.longTerm?.currentMilestoneIdx || 0);
            const cls = idx < curIdx ? 'is-done' : (idx === curIdx ? 'is-cur' : '');
            const mark = idx < curIdx ? '✓' : (idx === curIdx ? '★' : '○');
            return `<li class="${cls}"><b>${mark}</b><span>${escHtml(m)}</span></li>`;
          }).join('')}</ol>` : ''}
          ${rm.longTerm?.endgame ? `<div class="sa-hz-meta">장기 도달점 · ${escHtml(rm.longTerm.endgame)}</div>` : ''}
        </div>
      </div>${flowPanelsHtml}` : `<div class="sa-empty">아직 단·중·장기 서사 로드맵이 준비되지 않았습니다. 채팅에서 빈 입력을 보내면 시간의 흐름(며칠 후·한 달 후 예정)과 개연성 있는 인물 상호작용을 포함해 자동 설계하며, 상단 <b>🗺️ 로드맵 설계</b> 버튼으로 미리 준비할 수도 있습니다.</div>${flowPanelsHtml}`;

      return `<section class="ext-app-card">
        <div class="sa-h">🗺️ 자율 연재 · 서사 로드맵 <small>단기 · 중기 · 장기</small><span class="sa-act">${modeChip}<button type="button" class="ext-app-btn${ui.editSteering ? ' is-active' : ''}" data-ext-action="sa-toggle-steering">${ui.editSteering ? '▲ 방향성 닫기' : '🧭 방향성·가드레일 편집'}</button></span></div>
        ${cfg.roadmapEnabled === false ? '<div class="sa-muted" style="margin-bottom:8px">단·중·장기 서사 로드맵이 설정에서 꺼져 있습니다.</div>' : ''}
        ${fallbackNotice}
        ${editorHtml}
        <div class="sa-steer-strip">
          <div class="sa-steer-line"><b>방향성</b><span>${dirDisplay}</span></div>
          <div class="sa-steer-line"><b>가드레일</b><span style="display:inline-flex;flex-wrap:wrap;gap:5px">${guardDisplay}</span></div>
        </div>
        ${horizonsHtml}
      </section>`;
    };

    const authorHtml = (A, cfg) => {
      const has = Boolean(A.lastUpdated);
      const beat = SA_BEATS[A.recommendedBeatType] || A.recommendedBeatType;
      return `<section class="ext-app-card">
        <div class="sa-h">✍️ 스토리 작가 <small>다음에 일어날 일</small><span class="sa-act">${sourceChip(A.source, A.lastPlanTurn)}<button type="button" class="ext-app-btn" data-ext-action="replan" title="작가와 감독을 지금 다시 돌립니다">✍️ 다시 계획</button></span></div>
        ${cfg.authorEnabled === false ? '<div class="sa-muted" style="margin-bottom:8px">스토리 작가가 꺼져 있습니다 (우측 상단 ⚙ 설정).</div>' : ''}
        <div class="sa-lead${A.narrativeGoal ? '' : ' is-empty'}">${escHtml(A.narrativeGoal || (has ? '서사 목표가 비어 있습니다.' : '아직 계획이 없습니다. 턴이 쌓이면 자동으로 세우고, ✍️ 다시 계획으로 바로 세울 수도 있습니다.'))}</div>
        ${A.nextBeats.length ? `<div class="sa-sub">다음 비트${beat ? ` <span class="sa-chip">추천: ${escHtml(beat)}</span>` : ''}</div><ol class="sa-beats">${A.nextBeats.slice(0, 4).map(b => `<li>${escHtml(b)}</li>`).join('')}</ol>` : ''}
        ${A.beatReason ? `<div class="sa-why">이유 · ${escHtml(A.beatReason)}</div>` : ''}
        ${(A.referenceMemo || A.referencedEntityCount || A.referencedLoreCount) ? `<div class="sa-why">📚 참고 메모 <span class="sa-chip">엔티티 ${A.referencedEntityCount || 0} · 로어북 ${A.referencedLoreCount || 0}</span>${A.referenceMemo ? ` ${escHtml(A.referenceMemo)}` : ''}</div>` : ''}
        ${A.doNotResolveYet.length ? `<div class="sa-row"><span class="sa-k">🔒 아직 풀지 말 것</span>${A.doNotResolveYet.slice(0, 4).map(x => `<span class="sa-tag is-hold">${escHtml(x)}</span>`).join('')}</div>` : ''}
        ${A.payoffCandidates?.length ? `<div class="sa-row"><span class="sa-k">🎁 회수 후보</span>${A.payoffCandidates.slice(0, 4).map(x => `<span class="sa-tag">${escHtml(x)}</span>`).join('')}</div>` : ''}
        ${A.focusCharacters.length ? `<div class="sa-row"><span class="sa-k">👥 중심 인물</span>${A.focusCharacters.slice(0, 5).map(x => `<span class="sa-tag">${escHtml(x)}</span>`).join('')}</div>` : ''}
        ${A.guardrails.length || A.openQuestions.length ? `<details class="sa-more"><summary>가드레일 ${A.guardrails.length} · 열린 질문 ${A.openQuestions.length}</summary><div class="sa-notes">${A.guardrails.map(g => `<span>가드레일</span><span>${escHtml(g)}</span>`).join('')}${A.openQuestions.map(q => `<span>질문</span><span>${escHtml(q)}</span>`).join('')}</div></details>` : ''}
      </section>`;
    };

    const directorHtml = (D, cfg, st) => {
      const lvl = SA_PRESSURE[String(D.pressureLevel || '').toLowerCase()] || 0;
      const tone = ['#94a3b8', '#38bdf8', '#facc15', '#fb923c', '#ef4444'][lvl];
      const pace = SA_PACING[String(D.targetPacing || '').toLowerCase()] || D.targetPacing;
      const exec = SA_EXEC[String(D.executionMode || '').toLowerCase()] || D.executionMode;
      const beat = SA_BEATS[D.beatTypeToExecute] || D.beatTypeToExecute;
      const notes = [
        ...D.stagingInstructions.map(x => ['무대', x]), ...D.dialogueInstructions.map(x => ['대사', x]),
        ...D.pacingInstructions.map(x => ['속도', x]), ...D.emphasis.map(x => ['강조', x]),
        ...D.continuityLocks.map(x => ['고정', x]), ...(D.endingRequirement ? [['마무리', D.endingRequirement]] : [])
      ];
      const obsolete = ensureArray(st?.meta?.obsoleteDemands);
      return `<section class="ext-app-card">
        <div class="sa-h">🎬 감독 <small>이번 응답 연출 지시</small><span class="sa-act">${sourceChip(D.source, D.lastTurn)}</span></div>
        ${cfg.directorEnabled === false ? '<div class="sa-muted" style="margin-bottom:8px">감독이 꺼져 있습니다 (우측 상단 ⚙ 설정).</div>' : ''}
        <div class="sa-lead${D.sceneMandate ? '' : ' is-empty'}">${escHtml(D.sceneMandate || '아직 감독 지시가 없습니다.')}</div>
        ${D.lastUpdated ? `<div class="sa-meter"><span>강도</span><div class="sa-segs" style="--tone:${tone}">${[1, 2, 3, 4].map(i => `<i class="${i <= lvl ? 'is-on' : ''}"></i>`).join('')}</div><span>${escHtml(SA_PRESSURE_KO[lvl] || D.pressureLevel || '—')}</span></div>
        <div class="sa-row" style="margin:-2px 0 8px">${pace ? `<span class="sa-chip">속도 · ${escHtml(pace)}</span>` : ''}${exec ? `<span class="sa-chip">실행 · ${escHtml(exec)}</span>` : ''}${beat ? `<span class="sa-chip">비트 · ${escHtml(beat)}</span>` : ''}${D.focusCharacters.length ? `<span class="sa-chip">👥 ${escHtml(D.focusCharacters.slice(0, 3).join(', '))}</span>` : ''}</div>` : ''}
        ${D.requiredOutcomes.length ? `<div class="sa-sub">반드시</div><ul class="sa-list is-must">${D.requiredOutcomes.slice(0, 4).map(x => `<li><b>✓</b><span>${escHtml(x)}</span></li>`).join('')}</ul>` : ''}
        ${D.forbiddenMoves.length ? `<div class="sa-sub">하지 말 것</div><ul class="sa-list is-no">${D.forbiddenMoves.slice(0, 4).map(x => `<li><b>✕</b><span>${escHtml(x)}</span></li>`).join('')}</ul>` : ''}
        ${notes.length ? `<details class="sa-more"><summary>연출 메모 ${notes.length}</summary><div class="sa-notes">${notes.map(([k, v]) => `<span>${k}</span><span>${escHtml(v)}</span>`).join('')}</div></details>` : ''}
        ${obsolete.length ? `<div class="sa-obs-box"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><b style="font-size:11.5px;color:#fca5a5">🚫 재요구 차단된 소멸 요구 (${obsolete.length})</b><button type="button" class="sa-x" data-ext-action="sa-clear-obsolete" title="차단 목록 비우기">비우기</button></div>${obsolete.map(d => `<div class="sa-obs-row"><span>${escHtml(d.text)} <small class="sa-muted">(T${d.turnIdx || 0})</small></span></div>`).join('')}</div>` : ''}
      </section>`;
    };

    const buildPromptPreviewText = (st, cfg) => {
      const eff = resolveEffectiveSteering(st, cfg);
      return [
        (st.author.lastUpdated || st.roadmap?.lastUpdated || eff.hasUserDirection || eff.hasUserGuardrails)
          ? formatPlanForPrompt(st.author, cfg, '', 0, { planTurn: st.author.lastPlanTurn, curTurn: st.meta.lastTurnIdx }, { effSteering: eff, roadmap: st.roadmap, storyLang: st.meta.lang || 'ko' })
          : '',
        st.director.lastUpdated ? formatDirectorForPrompt(st.director, cfg) : '',
        buildLedgerPromptText(filterStageGroups(buildGuidanceItems(st.ledger, cfg, st.meta.lastTurnIdx),sceneReview(st,cfg)), cfg),
        sceneReview(st,cfg,{},st.meta.personaName).text
      ].filter(Boolean).join('\n\n');
    };

    const injectionPreviewCardHtml = (st, cfg, collapsible = true) => {
      const preview = buildPromptPreviewText(st, cfg);
      if (collapsible) {
        return `<section class="ext-app-card">
          <details class="sa-more" style="margin-top:0;border-top:0;padding-top:0"${ui.showInjectionPreview ? ' open' : ''}>
            <summary style="font-size:13px;font-weight:700;color:#e2e8f0">📎 현재 프롬프트 주입 미리보기 <small class="sa-muted" style="font-weight:400">(${preview ? `${preview.length}자` : '주입 항목 없음'})</small></summary>
            <div style="margin-top:10px">${preview ? `<pre class="sa-pre">${escHtml(preview)}</pre>` : '<div class="sa-muted">지금 메인 프롬프트에 주입할 서사 지시 내용이 없습니다.</div>'}</div>
          </details>
        </section>`;
      }
      return `<section class="ext-app-card"><div class="sa-h">📎 프롬프트 주입 미리보기</div>${preview ? `<pre class="sa-pre">${escHtml(preview)}</pre>` : '<div class="sa-muted">지금 주입할 내용이 없습니다.</div>'}</section>`;
    };

    const matchesInitialFilter = (text, stateKind, query, statusMode) => {
      if (statusMode === 'open' && stateKind === 'closed') return false;
      if (statusMode === 'due' && stateKind !== 'due') return false;
      if (query && !String(text || '').toLowerCase().includes(query)) return false;
      return true;
    };

    const conflictsHtml = (L, cfg = {}, currentTurn = 0, filterQuery = '', statusMode = 'open') => {
      const curT = getLedgerCurrentTurn(L, currentTurn);
      const minP = Number(cfg?.minPriorityForPrompt ?? 0.25);
      const qLow = textOf(filterQuery).toLowerCase();
      const all = L.conflictTraces.slice().sort((a, b) => (effectiveConflictPressure(b, curT, cfg) - effectiveConflictPressure(a, curT, cfg)) || Number(b.lastTurnIndex || 0) - Number(a.lastTurnIndex || 0));
      const open = all.filter(isOpenConflict);
      const closed = all.filter(c => !isOpenConflict(c));
      const causes = storyConsequences(L).filter(q => ['pending', 'active'].includes(q.status)).sort((a, b) => (effectiveConsequencePriority(b, curT, cfg) - effectiveConsequencePriority(a, curT, cfg)) || Number(b.turnIndex || 0) - Number(a.turnIndex || 0));
      const { linked, loose } = linkConsequences(open, causes);
      const causeLine = q => `<div class="sa-cause">${escHtml(q.decision)}${q.immediateResult && q.immediateResult !== q.decision ? ` <em>→</em> ${escHtml(q.immediateResult)}` : ''}${q.cost ? ` <em>· 대가</em> ${escHtml(q.cost)}` : ''}${q.delayedEffect ? ` <em>· 나중에</em> ${escHtml(q.delayedEffect)}` : ''} <em>· ${SA_CONSEQ_STATUS[q.status] || q.status} T${q.turnIndex}</em></div>`;
      const item = (c) => {
        const [ko, tone] = SA_CONFLICT_STATUS[c.status] || [c.status, '#94a3b8'];
        const eff = effectiveConflictPressure(c, curT, cfg);
        const fading = eff < minP || eff < Number(c.pressure || 0) * 0.55;
        const pct = Math.round(clamp(eff, 0, 1) * 100);
        const mine = linked.get(c.id) || [];
        const searchBlob = `${c.label} ${ko} ${mine.map(m => `${m.decision} ${m.immediateResult}`).join(' ')}`;
        const vis = matchesInitialFilter(searchBlob, 'open', qLow, statusMode);
        return `<div class="sa-item${fading ? ' is-fading' : ''}" data-sa-filter-item="1" data-sa-filter-state="open" data-sa-filter-text="${escHtml(searchBlob)}"${vis ? '' : ' hidden'}><div class="sa-item-top"><span title="${SA_CONFLICT_TYPE_KO[c.type] || ''}">${SA_CONFLICT_TYPE[c.type] || '⚔️'}</span><span class="sa-item-label">${escHtml(c.label)}</span><span class="sa-state" style="--tone:${tone}">${ko}</span>${markBtn('c', c, 'resolved', '✓', '해결로 표시', 'is-ok')}${markBtn('c', c, 'hidden', '✕', '원장에서 빼기')}</div>
          <div class="sa-bar" style="--tone:${tone};--pct:${pct}%"><span>압력</span><div><i></i></div><span>${pct}%${fading ? ' · 희미함' : ''} · T${c.lastTurnIndex}${c.seenCount > 1 ? ` · ${c.seenCount}회` : ''}</span></div>
          ${mine.slice(0, 2).map(causeLine).join('')}${mine.length > 2 ? `<div class="sa-cause"><em>… 인과 ${mine.length - 2}건 더</em></div>` : ''}</div>`;
      };
      const showClosedBlock = statusMode === 'all' || Boolean(qLow);
      return `<section class="ext-app-card">
        <div class="sa-h">⚔️ 갈등 <small>무엇이 미결인가 · 인과 포함</small><span class="sa-act"><span class="sa-chip">미결 ${open.length}</span></span></div>
        ${open.length ? open.slice(0, 10).map(item).join('') : '<div class="sa-empty">지금 미결인 갈등이 없습니다.</div>'}
        ${open.length > 10 ? `<details class="sa-more"><summary>미결 ${open.length - 10}건 더</summary>${open.slice(10).map(item).join('')}</details>` : ''}
        ${loose.length ? `<details class="sa-more"><summary>갈등에 묶이지 않은 인과 ${loose.length}</summary>${loose.slice(0, 8).map((q) => {
          const blob = `${q.decision} ${q.immediateResult || ''}`;
          const vis = matchesInitialFilter(blob, 'open', qLow, statusMode);
          return `<div class="sa-pay" data-sa-filter-item="1" data-sa-filter-state="open" data-sa-filter-text="${escHtml(blob)}"${vis ? '' : ' hidden'}><span class="sa-item-label">${escHtml(q.decision)}${q.immediateResult && q.immediateResult !== q.decision ? ` → ${escHtml(q.immediateResult)}` : ''}</span><span class="sa-age">T${q.turnIndex}</span>${markBtn('q', q, 'paid', '✓', '정산됨으로 표시', 'is-ok')}${markBtn('q', q, 'hidden', '✕', '원장에서 빼기')}</div>`;
        }).join('')}</details>` : ''}
        ${closed.length ? `<details class="sa-more"${showClosedBlock ? ' open' : ''}><summary>해결 · 휴면 ${closed.length}</summary>${closed.slice(0, 12).map((c) => {
          const blob = `${c.label} ${c.resolvedReason || ''}`;
          const vis = matchesInitialFilter(blob, 'closed', qLow, statusMode);
          return `<div class="sa-pay" data-sa-filter-item="1" data-sa-filter-state="closed" data-sa-filter-text="${escHtml(blob)}"${vis ? '' : ' hidden'}><span>${SA_CONFLICT_TYPE[c.type] || '⚔️'}</span><span class="sa-item-label">${escHtml(c.label)}${c.resolvedReason ? ` <small class="sa-muted">(${escHtml(c.resolvedReason)})</small>` : ''}</span><span class="sa-state" style="--tone:${(SA_CONFLICT_STATUS[c.status] || [])[1] || '#64748b'}">${(SA_CONFLICT_STATUS[c.status] || [c.status])[0]}</span>${markBtn('c', c, 'open', '↺', '다시 미결로')}</div>`;
        }).join('')}</details>` : ''}
      </section>`;
    };

    const payoffsHtml = (L, cfg = {}, currentTurn = 0, filterQuery = '', statusMode = 'open') => {
      const curT = getLedgerCurrentTurn(L, currentTurn);
      const minP = Number(cfg?.minPriorityForPrompt ?? 0.25);
      const qLow = textOf(filterQuery).toLowerCase();
      const pays = storyPayoffs(L).slice().sort((a, b) => (effectivePayoffPriority(b, curT, cfg) - effectivePayoffPriority(a, curT, cfg)) || Number(b.turnIndex || 0) - Number(a.turnIndex || 0));
      const open = pays.filter(isOpenPayoff);
      const paid = pays.filter(p => !isOpenPayoff(p));
      const row = (p, grpKey) => {
        const eff = effectivePayoffPriority(p, curT, cfg);
        const fading = eff < minP;
        const stKind = grpKey === 'due' ? 'due' : 'open';
        const vis = matchesInitialFilter(p.label, stKind, qLow, statusMode);
        return `<div class="sa-pay${fading ? ' is-fading' : ''}" data-sa-filter-item="1" data-sa-filter-state="${stKind}" data-sa-filter-text="${escHtml(p.label)}"${vis ? '' : ' hidden'}><span class="sa-item-label">${escHtml(p.label)}</span><span class="sa-age">${fading ? '희미함 · ' : ''}${p.status === 'ready' ? '회수 준비 · ' : ''}T${p.turnIndex}</span>${markBtn('p', p, 'paid', '✓', '회수됨으로 표시', 'is-ok')}${markBtn('p', p, 'hidden', '✕', '원장에서 빼기')}</div>`;
      };
      const group = (key, icon, title, hint) => {
        const list = open.filter(p => payoffGroupOf(p) === key);
        return list.length ? `<div class="sa-group"><div class="sa-group-h">${icon} ${title} <small>${list.length} · ${hint}</small></div>${list.slice(0, 8).map(p => row(p, key)).join('')}${list.length > 8 ? `<details class="sa-more"><summary>${list.length - 8}건 더</summary>${list.slice(8).map(p => row(p, key)).join('')}</details>` : ''}</div>` : '';
      };
      const body = group('due', '🎁', '풀 차례', '회수할 만한 떡밥') + group('open', '❓', '미결 질문', '아직 답이 없는 것') + group('hold', '🔒', '보류 · 고정', '지금은 풀지 않는 것');
      const showPaidBlock = statusMode === 'all' || Boolean(qLow);
      return `<section class="ext-app-card">
        <div class="sa-h">🎯 떡밥 <small>무엇을 풀어야 하나</small><span class="sa-act"><span class="sa-chip">열림 ${open.length}</span></span></div>
        ${body || '<div class="sa-empty">열린 떡밥이 없습니다.</div>'}
        ${paid.length ? `<details class="sa-more"${showPaidBlock ? ' open' : ''}><summary>회수됨 · 휴면 ${paid.length}</summary>${paid.slice(0, 12).map((p) => {
          const blob = `${p.label} ${p.resolvedReason || ''}`;
          const vis = matchesInitialFilter(blob, 'closed', qLow, statusMode);
          return `<div class="sa-pay" data-sa-filter-item="1" data-sa-filter-state="closed" data-sa-filter-text="${escHtml(blob)}"${vis ? '' : ' hidden'}><span class="sa-item-label">${escHtml(p.label)}${p.resolvedReason ? ` <small class="sa-muted">(${escHtml(p.resolvedReason)})</small>` : ''}</span><span class="sa-age">${SA_PAYOFF_STATUS[p.status] || p.status}</span>${markBtn('p', p, 'open', '↺', '다시 열기')}</div>`;
        }).join('')}</details>` : ''}
      </section>`;
    };

    const ledgerToolbarHtml = (st) => {
      const qVal = draftOf('ledger_query', '');
      const mode = ui.ledgerStatusFilter || 'open';
      return `<div class="sa-toolbar">
        <div class="sa-search-wrap">
          <input type="search" class="ext-app-input" name="ledger_query" data-sa-draft="ledger_query" data-sa-ledger-filter="1" placeholder="🔎 갈등 · 인과 · 떡밥 키워드 실시간 검색…" value="${escHtml(qVal)}">
          <span class="sa-filter-count" data-sa-filter-count="1">${st.meta?.lastAuditSummary ? escHtml(compactText(st.meta.lastAuditSummary, 34)) : ''}</span>
        </div>
        <div class="sa-qgroup">
          ${[['open', '미결·열림'], ['due', '🎁 풀 차례만'], ['all', '해결·회수 포함']].map(([val, lbl]) => `<button type="button" class="sa-pill${mode === val ? ' is-on' : ''}" data-ext-action="sa-ledger-filter-mode" data-mode="${val}">${lbl}</button>`).join('')}
        </div>
      </div>`;
    };

    const maintenanceAndMarksHtml = (scopeId, st) => {
      const marks = Object.entries(st.marks || {});
      const markKo = { resolved: '해결', paid: '회수·정산', hidden: '뺌', open: '다시 엶' };
      const sc = ui.lastCheck;
      return `<div class="sa-grid">
        <section class="ext-app-card">
          <div class="sa-h">✋ 직접 표시한 항목 <small>${marks.length}건</small></div>
          ${marks.length
            ? marks.map(([k, m]) => `<div class="sa-pay"><span class="sa-chip">${escHtml(markKo[m.status] || m.status)}</span><span class="sa-item-label">${escHtml(m.label || k)}</span><button type="button" class="sa-x" data-ext-action="sa-unmark" data-key="${escHtml(k)}" title="표시 지우기">↺</button></div>`).join('')
            : '<div class="sa-muted">직접 표시한 항목이 없습니다. 위 갈등·떡밥 목록의 ✓(해결/회수) · ✕(빼기) · ↺(복원) 버튼으로 원장을 정리하면 재구축 후에도 유지됩니다.</div>'}
        </section>
        <section class="ext-app-card">
          <div class="sa-h">🛠 원장 유지보수 · 진단</div>
          <div class="sa-maint-bar">
            <button type="button" class="ext-app-btn" data-ext-action="audit-ledger">🔍 미결·회수 감사</button>
            <button type="button" class="ext-app-btn" data-ext-action="rebuild">🔄 장기기억으로 재구축</button>
            <button type="button" class="ext-app-btn" data-ext-action="self-check">🩺 자가 진단</button>
            <button type="button" class="ext-app-btn sa-danger" data-ext-action="clear-scope" data-ext-confirm="이 채팅(${escHtml(scopeId)})의 Story Author 원장, 로드맵, 직접 표시한 기록을 모두 초기화할까요?" data-ext-confirm-label="초기화">🗑 원장 초기화</button>
          </div>
          <div class="sa-muted" style="margin-top:8px">채팅 ${escHtml(scopeId)} · 마지막 턴 T${st.meta.lastTurnIdx} · 계획 ${st.meta.planCount}회 (AI ${st.meta.aiPlans}) · 언어 ${escHtml(STORY_LANGS[st.meta.lang] || '—')}${st.meta.legacyImported ? ' · v3 원장 가져옴' : ''}</div>
          ${st.meta.lastAuditSummary ? `<div class="sa-muted" style="margin-top:4px">최근 감사: ${escHtml(st.meta.lastAuditSummary)}</div>` : ''}
          ${st.meta.lastError ? `<div class="sa-muted" style="margin-top:4px;color:#fca5a5">최근 오류: ${escHtml(st.meta.lastError)}</div>` : ''}
          ${sc ? `<div class="sa-row">${[sc.ok ? '✅ 정상' : '⚠️ 이상', ...Object.entries(sc.checks || {}).map(([k, v]) => `${v ? '✓' : '✕'} ${k}`)].map(x => `<span class="sa-tag">${escHtml(x)}</span>`).join('')}</div>` : ''}
        </section>
      </div>`;
    };

    const settingsFooterHtmlOf = (scopeId, st, cfg) => `<style>${SA_CSS}</style><div class="sa" style="margin-top:12px">${maintenanceAndMarksHtml(scopeId, st)}${injectionPreviewCardHtml(st, cfg, false)}</div>`;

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

    const weavePanel=(st,cfg)=>{
      const w=st.weave,h=escHtml;
      const review=sceneReview(st,cfg);
      const btn=(x,mode,label)=>'<button type="button" class="sa-pill" data-ext-action="sa-stage" data-id="'+h(x.id)+'" data-mode="'+mode+'">'+h(label)+'</button>';
      const row=(title,body)=>'<div class="ext-app-card"><b>'+h(title)+'</b><div>'+body+'</div></div>';
      const cards=w.actions.map(a=>row(a.name+' · '+a.phase+' · '+a.visibility,
        h((a.goal&&a.goal!==a.step?a.goal+' → ':'')+a.step+' · T'+a.t+(a.result?' → T'+a.result:'')+(a.failures?' · 실패 '+a.failures+'회':''))));
      const hooks=w.threads.filter(x=>!stageClosed(st,x)).map(x=>{
        const c=stageControl(w,x)||{};
        return row((x.id===review.rotate?'순환 검토 · ':'')+(x.secret||x.hold||review.held.includes(x.id)?'보류':x.hint?'암시됨':'미회수')+' · T'+x.first,
          h(x.label)+'<div data-ext-form="stage"><input class="ext-app-input" name="gate" value="'+h(c.gate||'')+'" placeholder="필요한 단서 모두 · 장소|인물|사물|사건">'+btn(x,'save','조건 저장')+btn(x,'pin',c.pin?'보호 해제':'중요 보호')+'</div>');
      });
      const checks=w.checks.map(x=>{
        const c=stageControl(w,x)||{};
        return row(x.kind+' · T'+x.t+' · '+({story:'서사로 처리',keep:'유지',fix:'해석 수정',hold:'보류'}[c.mode]||'검토 대기'),
          h(x.detail)+'<div data-ext-form="review"><input class="ext-app-input" name="note" value="'+h(c.note||'')+'" placeholder="수정할 서사 해석 · 원본 기억 유지">'+btn(x,'fix','해석 수정')+btn(x,'story','서사로 처리')+btn(x,'keep','유지')+btn(x,'hold','보류')+'</div>');
      });
      const faults=w.actions.filter(a=>['발생','완료'].includes(a.phase)&&(!a.evidence||!a.result||a.result<a.t||a.result>st.meta.lastTurnIdx));
      return '<details class="ext-app-card"><summary>서사 점검 · 행동 '+cards.length+' · 복선 '+hooks.length+' · 확인 '+(checks.length+faults.length)+'</summary>'+
        '<p>장면 밖 계획은 발생이 확인될 때까지 후보로만 다룹니다. 조건은 이 원장의 자동 암시를 제한합니다.</p>'+
        faults.map(a=>row('발생 근거 확인',h(a.name))).join('')+checks.join('')+cards.join('')+hooks.join('')+'</details>';
    };
    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Story Author',
      subtitle: '자율 연재 로드맵 · 작가 · 감독 · 갈등·떡밥 원장',
      icon: '✍️',
      accent: '#a78bfa',
      order: 10,
      settingsPage: true,
      getBadge: async (ctx = {}) => {
        const st = await load(await resolveAppScope(ctx));
        const n = countsOf(st.ledger);
        return `미결 갈등 ${n.conflicts} · 풀 차례 ${n.due} · 열린 떡밥 ${n.due + n.open + n.hold}`;
      },
      render: async (ctx = {}) => {
        applyOpenCtx(ctx);
        const scopeId = await resolveAppScope(ctx);
        const st = await load(scopeId);
        const cfg = settings();
        const n = countsOf(st.ledger);
        const eff = resolveEffectiveSteering(st, cfg);
        const openHooksCount = n.due + n.open + n.hold;
        const ledgerBadgeTotal = n.conflicts + openHooksCount;
        const filterQuery = draftOf('ledger_query', '');
        const statusMode = ui.ledgerStatusFilter || 'open';

        const headerBadges = [
          `채팅 ${scopeId}`,
          `T${st.meta.lastTurnIdx}`,
          eff.hasUserDirection ? '🧭 유저 방향성' : '🤖 AI 자율 방향',
          `호흡:${SA_ROADMAP_PACING_KO[eff.pacing] || '균형'}`,
          `⏳시간:${SA_TIME_FLOW_KO[eff.timeFlow] || '자연'}`,
          `👥인물:${SA_CAST_FLOW_KO[eff.castInteraction] || '자연'}`,
          `갈등 ${n.conflicts} · 떡밥 ${openHooksCount}`,
          cfg.useAI !== false ? 'AI 파이프라인' : '휴리스틱'
        ];
        const headerActions = [
          { action: 'replan', label: '🗺️ 로드맵 설계', primary: true, title: '현재 방향성과 대화 흐름에 맞춰 단·중·장기 로드맵과 작가·감독 지시를 갱신합니다' },
          { action: 'audit-ledger', label: '🔍 미결·회수 감사', title: '원장의 미결 갈등·떡밥·인과를 전체 이야기와 대조해 정리합니다' }
        ];

        const roadmapTabHtml = `<style>${SA_CSS}</style><div class="sa">${nowHtml(st, cfg)}${quickSteeringBarHtml(st, cfg)}${roadmapHtml(st, cfg)}</div>`;
        const directionTabHtml = `<style>${SA_CSS}</style><div class="sa">${miniContextHtml(st, cfg)}<div class="sa-grid">${authorHtml(st.author, cfg)}${directorHtml(st.director, cfg, st)}</div>${injectionPreviewCardHtml(st, cfg, true)}</div>`;
        const ledgerTabHtml = `<style>${SA_CSS}</style><div class="sa">${ledgerToolbarHtml(st)}<div class="sa-grid">${conflictsHtml(st.ledger, cfg, st.meta.lastTurnIdx, filterQuery, statusMode)}${payoffsHtml(st.ledger, cfg, st.meta.lastTurnIdx, filterQuery, statusMode)}</div>${weavePanel(st,cfg)}${maintenanceAndMarksHtml(scopeId, st)}</div>`;

        return {
          headerBadges,
          headerActions,
          settingsFooterHtml: settingsFooterHtmlOf(scopeId, st, cfg),
          tabs: [
            { id: 'roadmap', label: '🗺️ 자율 연재 · 로드맵', html: roadmapTabHtml },
            { id: 'direction', label: '🎬 작가 · 감독 지시', html: directionTabHtml },
            { id: 'ledger', label: `⚔️ 갈등 · 떡밥 원장${ledgerBadgeTotal ? ` (${ledgerBadgeTotal})` : ''}`, html: ledgerTabHtml }
          ]
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveAppScope(ctx);
        switch (action) {
          case 'sa-stage': return mutate(scopeId,st=>{
            const w=st.weave, mode=payload.mode;
            const x=[...w.threads,...w.checks].find(v=>v.id===payload.id);
            if(!x||!(w.threads.includes(x)?['pin','save']:['story','keep','hold','fix']).includes(mode))return {ok:false};
            const edit={...stageControl(w,x),id:x.id,source:x.source};
            if(mode==='pin')edit.pin=!edit.pin;
            else if(mode==='save')edit.gate=compactText(payload.gate||'',100);
            else {
              edit.mode=mode;
              edit.note=mode==='fix'?compactText(payload.note||'',96):'';
              if(mode==='fix'&&!edit.note)return {ok:false,toast:'수정할 해석을 먼저 입력하세요.'};
            }
            stagePut(w.controls,edit,48);
            return {ok:true,toast:'서사 점검에 반영했습니다.'};
          });
          case 'sa-view': ui.view = payload.view === 'settings' ? 'settings' : 'main'; ui.confirm = ''; return { ok: true };
          case 'sa-confirm': ui.confirm = String(payload.target || ''); return { ok: true };
          case 'sa-cancel': ui.confirm = ''; return { ok: true };
          case 'sa-toggle-steering': ui.editSteering = !ui.editSteering; return { ok: true };
          case 'sa-ledger-filter-mode': {
            const nextMode = String(payload.mode || 'open');
            ui.ledgerStatusFilter = ['open', 'due', 'all'].includes(nextMode) ? nextMode : 'open';
            return { ok: true };
          }
          case 'sa-quick-pacing': {
            const nextPacing = ['slow', 'balanced', 'brisk'].includes(String(payload.pacing)) ? String(payload.pacing) : 'balanced';
            await setSteering(scopeId, { pacing: nextPacing, replan: false });
            clearDraft('f_pacing');
            await refreshDockStatus(scopeId);
            return { ok: true, toast: `🧭 전개 호흡을 '${SA_ROADMAP_PACING_FULL_KO[nextPacing]}'(으)로 변경했습니다.` };
          }
          case 'sa-quick-flow': {
            const axis = String(payload.axis || 'time');
            const val = FLOW_INTENSITY_OPTIONS.includes(String(payload.val)) ? String(payload.val) : 'balanced';
            if (axis === 'cast') {
              await sdk.settings.set('castInteractionIntensity', val);
              const curSt = await load(scopeId);
              if (curSt.steering?.castInteraction) await setSteering(scopeId, { castInteraction: '' });
              clearDraft('f_castInteraction');
              await refreshDockStatus(scopeId);
              return { ok: true, toast: `👥 인물 등장·상호작용 강도: ${SA_CAST_FLOW_FULL_KO[val]}` };
            }
            await sdk.settings.set('timeFlowIntensity', val);
            const curSt = await load(scopeId);
            if (curSt.steering?.timeFlow) await setSteering(scopeId, { timeFlow: '' });
            clearDraft('f_timeFlow');
            await refreshDockStatus(scopeId);
            return { ok: true, toast: `⏳ 시간 흐름 강도: ${SA_TIME_FLOW_FULL_KO[val]}` };
          }
          case 'sa-quick-setting': {
            const res = settingFromPayload({ key: payload.key, value: payload.val ?? payload.value });
            if (!res.ok) return { ok: false, refresh: false, toast: '설정 값을 확인하세요.' };
            await sdk.settings.set(res.field.key, res.value);
            await refreshDockStatus(scopeId);
            return { ok: true, toast: `⚙ ${res.field.label}: 변경되었습니다.` };
          }
          case 'sa-toggle-empty-advance': {
            const next = !(settings().autoAdvanceOnEmptyInput !== false);
            await sdk.settings.set('autoAdvanceOnEmptyInput', next);
            await refreshDockStatus(scopeId);
            return {
              ok: true,
              toast: next
                ? '⏎ 빈 입력 자율 연재 ON: 빈 입력 시 준비된 단·중·장기 로드맵에 따라 진행합니다.'
                : '⏸ 빈 입력 자율 연재 OFF'
            };
          }
          case 'sa-clear-obsolete': {
            await api.clearObsoleteDemands(scopeId);
            return { ok: true, toast: '↺ 소멸 요구 재등장 차단 목록을 비웠습니다.' };
          }
          case 'sa-save-steering': {
            const wantReplan = String(payload.replan || '') === '1' || payload.replan === true;
            const dirVal = payload.f_direction ?? payload.direction ?? draftOf('f_direction', '');
            const guardVal = payload.f_guardrails ?? payload.guardrails ?? draftOf('f_guardrails', '');
            const pacingVal = payload.f_pacing ?? payload.pacing ?? draftOf('f_pacing', 'balanced');
            const tfVal = payload.f_timeFlow ?? payload.timeFlow ?? (uiDrafts.has('f_timeFlow') ? draftOf('f_timeFlow', '') : undefined);
            const ciVal = payload.f_castInteraction ?? payload.castInteraction ?? (uiDrafts.has('f_castInteraction') ? draftOf('f_castInteraction', '') : undefined);
            const steerPatch = {
              direction: dirVal,
              guardrails: guardVal,
              pacing: pacingVal || 'balanced',
              replan: wantReplan
            };
            if (tfVal !== undefined) steerPatch.timeFlow = tfVal;
            if (ciVal !== undefined) steerPatch.castInteraction = ciVal;
            const res = await setSteering(scopeId, steerPatch);
            clearDraft('f_direction', 'f_guardrails', 'f_pacing', 'f_timeFlow', 'f_castInteraction');
            ui.editSteering = false;
            await refreshDockStatus(scopeId);
            return {
              ok: true,
              toast: wantReplan
                ? `🗺️ 방향성·가드레일 저장 및 로드맵 설계 완료 (${res.replan?.planSource === 'ai' ? 'AI' : (res.replan?.planSource || '자동')})`
                : '🧭 방향성·가드레일을 저장했습니다.'
            };
          }
          case 'sa-clear-steering': {
            await clearSteering(scopeId, { replan: false });
            clearDraft('f_direction', 'f_guardrails', 'f_pacing', 'f_timeFlow', 'f_castInteraction');
            ui.editSteering = false;
            await refreshDockStatus(scopeId);
            return { ok: true, toast: '🤖 유저 방향성·가드레일을 비웠습니다. 이제 AI가 완전 자율로 설계합니다.' };
          }
          case 'sa-mark': case 'sa-unmark': {
            const key = String(payload.key || '');
            if (!/^[cpq]:./.test(key)) return { ok: false, refresh: false };
            const status = action === 'sa-unmark' ? '' : String(payload.status || '');
            if (status && !['resolved', 'paid', 'hidden', 'open'].includes(status)) return { ok: false, refresh: false };
            await mutate(scopeId, (st) => {
              applyManualMarkToState(st, key, status, payload.label || '');
            });
            if (!status) await rebuild(scopeId);
            await refreshDockStatus(scopeId);
            const ko = { resolved: '✓ 해결로 표시', paid: '✓ 회수됨으로 표시', hidden: '✕ 원장에서 뺐습니다', open: '↺ 다시 열었습니다' };
            return { ok: true, toast: status ? ko[status] : '↺ 표시를 지웠습니다' };
          }
          case 'sa-setting': {
            const res = settingFromPayload(payload);
            if (!res.ok) return { ok: false, toast: `⚠️ ${res.field?.label || '설정'} 값을 확인하세요.` };
            await sdk.settings.set(res.field.key, res.value);
            if (res.field.key === 'floatingDockMode') registerDockSurface();
            await refreshDockStatus(scopeId);
            return { ok: true, toast: `⚙ ${res.field.label}: 저장됨` };
          }
          case 'replan': {
            const res = await runPlanner(scopeId, { force: true });
            await refreshDockStatus(scopeId);
            return { ok: res?.ok !== false, toast: res?.ok === false ? `계획 건너뜀: ${res?.reason || ''}` : `✍️ 계획 갱신 (${res?.planSource === 'ai' ? 'AI' : (res?.planSource || '-')})${res?.errors?.length ? ' · 일부 실패' : ''}` };
          }
          case 'audit-ledger': {
            const res = await auditLedger(scopeId);
            await refreshDockStatus(scopeId);
            return { ok: res?.ok !== false, toast: res?.summary || `🔍 미결·회수 감사 완료 (${Number(res?.totalClosed || 0)}건 정리)` };
          }
          case 'rebuild': {
            const res = await rebuild(scopeId);
            await refreshDockStatus(scopeId);
            return { ok: true, toast: `🔄 원장 재구축 완료 (${Number(res?.turns || 0)}턴)` };
          }
          case 'clear-scope': {
            await clearScope(scopeId);
            ui.confirm = '';
            clearDraft('f_direction', 'f_guardrails', 'f_pacing', 'ledger_query');
            await refreshDockStatus(scopeId);
            return { ok: true, toast: '🗑 이 채팅의 Story Author 상태를 지웠습니다.' };
          }
          case 'self-check': {
            ui.lastCheck = await selfCheck();
            return { ok: ui.lastCheck.ok, toast: ui.lastCheck.ok ? '✅ Story Author 정상' : '⚠️ 진단 이상 감지' };
          }
          default:
            return { ok: false, refresh: false, toast: `알 수 없는 동작: ${action}` };
        }
      }
    });

    const cleanup = () => {
      stopped = true;
      planQueue.cancel();
      try { unsubStatus?.(); } catch (_) {}
      try { disposeDockBtn?.(); } catch (_) {}
      try { disposeDockWidget?.(); } catch (_) {}
      disposeDockBtn = null;
      disposeDockWidget = null;
      try { detachDomEnhancer?.(); } catch (_) {}
      detachDomEnhancer = null;
      uiDrafts.clear();
      cache.clear();
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_StoryAuthorAPI === api) {
        try { delete globalThis.LIBRA_StoryAuthorAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async contributePrompt(turnContext = {}) {
        const cfg = settings();
        if (cfg.enabled === false) return [];
        const scopeId = scopeOf(turnContext);
        const st = await load(scopeId);
        const storyLang = ['ko', 'ja', 'en'].includes(turnContext?.storyLang)
          ? turnContext.storyLang
          : (['ko', 'ja', 'en'].includes(st.meta?.lang) ? st.meta.lang : 'ko');
        const personaName = textOf(turnContext?.scope?.personaName || turnContext?.personaName || st.meta?.personaName || '') || (await resolveStoryPersonaName(null, turnContext));
        const closedAuditMarkLabels = uniqueTexts([
          ...Object.entries(st.marks || {}).filter(([, m]) => m && m.status !== 'open').map(([k, m]) => m.label || k.slice(2)),
          ...Object.entries(st.auditResolutions || {}).filter(([k, a]) => a && st.marks?.[k]?.status !== 'open').map(([k, a]) => a.label || k.slice(2))
        ], 64);
        const review=sceneReview(st,cfg,turnContext,personaName);
        const safeAuthorRaw = sanitizePlanForNpcOnly(st.author, personaName, storyLang);
        if(review.held.length) safeAuthorRaw.payoffCandidates=ensureArray(safeAuthorRaw.payoffCandidates).filter(s=>!review.held.includes(stageKey(s)));
        const safeAuthor = closedAuditMarkLabels.length ? filterPlanListByLabels(safeAuthorRaw, closedAuditMarkLabels) : safeAuthorRaw;
        const userWantsExit = USER_EXIT_OR_OPEN_RE.test(String(turnContext?.userText || ''));
        const safeDirRaw = sanitizeDirectiveForNpcOnly(st.director, personaName, storyLang);
        const closedMatcher = closedAuditMarkLabels.length ? buildResolvedKeyMatcher(closedAuditMarkLabels) : null;
        const safeDirPruned = closedMatcher
          ? {
            ...safeDirRaw,
            continuityLocks: ensureArray(safeDirRaw.continuityLocks).filter(x => !closedMatcher(x)),
            requiredOutcomes: ensureArray(safeDirRaw.requiredOutcomes).filter(x => !closedMatcher(x))
          }
          : safeDirRaw;
        const curTurn = Math.max(Number(turnContext?.turn || 0), Number(turnContext?.continuityState?.latestTurn || 0));
        const recentObsolete = ensureArray(st.meta?.obsoleteDemands)
          .filter(d => d?.text && (!curTurn || !d?.turnIdx || (curTurn - Number(d.turnIdx)) <= 12))
          .slice(-2);
        const safeDirectorBase = (st.meta?.doorLockActive === false || userWantsExit)
          ? stripFalseDoorLockFromDirective(safeDirPruned, false)
          : safeDirPruned;
        const safeDirector = (turnContext?.directiveCompiler !== true && recentObsolete.length)
          ? {
            ...safeDirectorBase,
            forbiddenMoves: uniqueTexts([
              ...ensureArray(safeDirectorBase.forbiddenMoves),
              ...recentObsolete.map(d => (storyLang === 'ja'
                ? `既に解消・前提消滅した要求（「${d.text}」）を蒸し返さないこと。`
                : (storyLang === 'en'
                  ? `Do not revive already-closed/superseded demand ("${d.text}").`
                  : `이미 해소·전제 소멸된 과거 요구("${d.text}")를 다시 꺼내거나 요구하지 말 것.`)))
            ], 6)
          }
          : safeDirectorBase;
        const out = [];
        const totalBudget = Number(turnContext?.budgetChars || 0);
        const effSteering = resolveEffectiveSteering(st, cfg);
        const safeRoadmap = sanitizeRoadmapForNpcOnly(st.roadmap, personaName, storyLang);
        if (closedMatcher && safeRoadmap.shortTerm?.beats?.length) {
          safeRoadmap.shortTerm.beats = safeRoadmap.shortTerm.beats.filter(b => !closedMatcher(b));
        }
        const hasRoadmap = cfg.roadmapEnabled !== false && Boolean(safeRoadmap.lastUpdated && (safeRoadmap.longTerm?.arc || safeRoadmap.midTerm?.objective || safeRoadmap.shortTerm?.beats?.length));
        const roadmapSyncedWithAuthor = !safeAuthor.lastUpdated || (
          Number(safeRoadmap.shortTerm?.plannedAtTurn ?? -1) === Number(safeAuthor.lastPlanTurn ?? -2)
          && (!safeAuthor.nextBeats.length || !safeRoadmap.shortTerm?.beats?.length || safeRoadmap.shortTerm.beats[0] === safeAuthor.nextBeats[0])
        );
        const hasUserTextProp = Boolean(turnContext && Object.prototype.hasOwnProperty.call(turnContext, 'userText'));
        const isEmptyInput = turnContext?.isEmptyInput === true || (hasUserTextProp && !textOf(turnContext?.userText));
        const characterName = textOf(turnContext?.scope?.characterName || '');
        const planActive = cfg.authorEnabled !== false && Boolean(safeAuthor.lastUpdated);
        const dirActive = cfg.directorEnabled !== false && (Boolean(safeDirector.lastUpdated) || (turnContext?.directiveCompiler !== true && (recentObsolete.length > 0 || effSteering.hasUserGuardrails)));
        const planTurn = Number(st.author?.lastPlanTurn || st.meta?.lastTurnIdx || 0);
        const dirTurn = Number(st.director?.lastTurn || st.meta?.lastTurnIdx || 0);
        const rmPlanTurn = Number(safeRoadmap.shortTerm?.plannedAtTurn ?? planTurn ?? 0);
        const beatOffset = (hasRoadmap && roadmapSyncedWithAuthor && curTurn >= rmPlanTurn)
          ? (curTurn - rmPlanTurn)
          : ((curTurn > 0 && planTurn > 0 && curTurn >= planTurn) ? (curTurn - planTurn) : 0);
        const rmBeats = ensureArray(safeRoadmap.shortTerm?.beats);
        const activeShortBeat = (hasRoadmap && roadmapSyncedWithAuthor)
          ? (beatOffset < rmBeats.length
            ? rmBeats[beatOffset]
            : (safeRoadmap.shortTerm?.transitionBridge || safeRoadmap.midTerm?.steps?.[safeRoadmap.midTerm?.currentStepIdx || 0] || safeRoadmap.midTerm?.objective || ''))
          : '';
        const planBudget = totalBudget > 0 ? Math.max(450, Math.floor(totalBudget * (dirActive ? 0.44 : 0.72))) : 0;
        let usedByPlanAndDir = 0;
        const activeSceneLocMatch = /\[ACTIVE SCENE\]\s*\r?\n\[T\d+[^@\r\n]*@\s*([^\]\r\n]+)\]/i.exec(String(turnContext?.memory?.dynamicBlock || ''));
        const activeSceneTimeMatch = /\[ACTIVE SCENE\]\s*\r?\n\[T\d+\s*·\s*(\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}|\d{1,2}:\d{2})\s*@/i.exec(String(turnContext?.memory?.dynamicBlock || ''));
        const curLoc = textOf(turnContext?.lastSceneHead?.loc || turnContext?.continuityState?.narrative?.sceneLoc || activeSceneLocMatch?.[1] || turnContext?.location || '');
        const curTime = textOf(turnContext?.lastSceneHead?.time || turnContext?.continuityState?.narrative?.sceneTime || activeSceneTimeMatch?.[1] || '');
        const allowReview=rows=>{
          if(!review.text||isPersonaScriptedLine(review.text,personaName)||review.subject&&(closedMatcher?.(review.subject)||isPersonaScriptedLine(review.subject,personaName)))return false;
          if(review.subject&&ensureArray(safeAuthor.doNotResolveYet).some(x=>normLedgerDupKey(x)===normLedgerDupKey(review.subject)))return false;
          const terms=rows.map(d=>d.text||d.params?.beat||'');
          if(review.subject&&terms.some(s=>normLedgerDupKey(s).includes(normLedgerDupKey(review.subject))))return false;
          return !totalBudget||terms.reduce((n,x)=>n+x.length,0)+review.text.length+32<=totalBudget;
        };
        if (turnContext?.directiveCompiler === true) {
          const { makeDirective, makeFact } = LibraLink.utils.directives;
          const directives = [];
          const facts = [];
          const contChars = ensureArray(turnContext?.continuityState?.characters)
            .map(c => textOf(c?.name || ''))
            .filter(n => n.length >= 2)
            .sort((a, b) => b.length - a.length);
          const inferBeatActor = (beatText = '') => {
            const bt = textOf(beatText);
            if (!bt || !contChars.length) return '';
            const matched = contChars.filter(nm => bt.includes(nm));
            return matched.length === 1 ? matched[0] : '';
          };

          const isPlanLagged = Boolean(curTurn > 0 && planTurn > 0 && curTurn > planTurn);
          const planLocChanged = Boolean(safeAuthor.planLoc && curLoc && normalizeKey(safeAuthor.planLoc) !== normalizeKey(curLoc));
          const planTexts = [
            safeAuthor.narrativeGoal,
            ...ensureArray(safeAuthor.nextBeats),
            ...ensureArray(safeAuthor.guardrails),
            ...ensureArray(safeAuthor.doNotResolveYet),
            ...ensureArray(safeAuthor.environmentPressures)
          ];
          const planTextLocStale = isLocationTextStale(planTexts, curLoc);
          const planTimeTextStale = isTimeTextStale(planTexts, curTime);
          const isPlanSeverelyLagged = Boolean(planLocChanged || planTextLocStale || planTimeTextStale || (isPlanLagged && (curTurn - planTurn) >= 2));

          const isDirLagged = Boolean(curTurn > 0 && dirTurn > 0 && curTurn > dirTurn);
          const dirLocChanged = Boolean(safeDirector.dirLoc && curLoc && normalizeKey(safeDirector.dirLoc) !== normalizeKey(curLoc));
          const dirTexts = [
            safeDirector.sceneMandate,
            ...ensureArray(safeDirector.requiredOutcomes),
            ...ensureArray(safeDirector.forbiddenMoves),
            ...ensureArray(safeDirector.continuityLocks),
            ...ensureArray(safeDirector.stagingInstructions),
            ...ensureArray(safeDirector.pacingInstructions),
            safeDirector.targetPacing
          ];
          const dirTextLocStale = isLocationTextStale(dirTexts, curLoc);
          const dirTimeTextStale = isTimeTextStale(dirTexts, curTime);
          const isDirSeverelyLagged = Boolean(dirLocChanged || dirTextLocStale || dirTimeTextStale || (isDirLagged && (curTurn - dirTurn) >= 2));

          // 1) Explicit User Guardrails take top hard-constraint priority (right alongside OOC agreements).
          if (effSteering.hasUserGuardrails) {
            effSteering.userGuardrails.slice(0, 3).forEach((rail, idx) => {
              const txt = compactText(rail, 150);
              if (!txt) return;
              const guardText = storyLang === 'ja'
                ? `ユーザー指定ガードレール（絶対遵守）: ${txt}`
                : (storyLang === 'en' ? `User guardrail (must obey): ${txt}` : `유저 가드레일(절대 준수): ${txt}`);
              directives.push(makeDirective({
                kind: 'hard',
                priority: 96,
                bypassCooldown: true,
                allowWhenInactive: true,
                conflictGroup: `sa:user-guard:${idx}`,
                directiveKey: `sa:user-guard:${idx}`,
                text: guardText,
                source: PLUGIN_ID,
              }));
            });
          }

          if (recentObsolete.length) {
            recentObsolete.forEach((d, idx) => {
              const obsText = storyLang === 'ja'
                ? `既に解消・前提消滅した過去要求の禁止: 「${d.text}」— 再要求・蒸し返し禁止。`
                : (storyLang === 'en'
                  ? `Forbidden obsolete demand: "${d.text}" is already resolved or superseded — never revive or re-demand it.`
                  : `이미 해소·전제 소멸된 과거 요구 금지: "${d.text}" — 다시 요구하거나 되살리지 말 것.`);
              directives.push(makeDirective({
                kind: 'hard',
                priority: 86,
                bypassCooldown: true,
                conflictGroup: `sa:obsolete:${idx}`,
                directiveKey: `sa:obsolete:${idx}`,
                text: obsText,
                source: PLUGIN_ID,
              }));
            });
          }
          if (dirActive && safeDirector.lastUpdated) {
            if (!isDirLagged && !isDirSeverelyLagged) {
              ensureArray(safeDirector.continuityLocks).slice(0, 2).forEach((lock, idx) => {
                const txt = compactText(lock, 150);
                if (txt) {
                  directives.push(makeDirective({
                    kind: 'hard',
                    priority: 85,
                    bypassCooldown: true,
                    conflictGroup: `sa:lock:${idx}`,
                    directiveKey: `sa:lock:${idx}`,
                    text: txt,
                    source: PLUGIN_ID,
                  }));
                }
              });
            }
            if (!isDirSeverelyLagged) {
              ensureArray(safeDirector.forbiddenMoves).slice(0, 2).forEach((move, idx) => {
                const txt = compactText(move, 150);
                if (txt) {
                  const banText = storyLang === 'ja'
                    ? `禁止展開: ${txt}`
                    : (storyLang === 'en' ? `Forbidden move: ${txt}` : `금지 전개: ${txt}`);
                  directives.push(makeDirective({
                    kind: 'hard',
                    priority: 82,
                    bypassCooldown: true,
                    conflictGroup: `sa:ban:${idx}`,
                    directiveKey: `sa:ban:${idx}`,
                    text: banText,
                    source: PLUGIN_ID,
                  }));
                }
              });
              const dirBeats = uniqueTexts([
                safeDirector.sceneMandate,
                ...ensureArray(safeDirector.requiredOutcomes),
                ...ensureArray(safeDirector.emphasis),
              ], 2);
              dirBeats.forEach((rawBeat, idx) => {
                const beat = compactText(rawBeat, 150);
                if (!beat) return;
                directives.push(makeDirective({
                  kind: 'gravity',
                  priority: idx === 0 ? 74 : 61,
                  code: 'story.beat',
                  actor: inferBeatActor(beat),
                  directiveKey: `sa:dir:${dirTurn}:${idx}`,
                  params: { beat },
                  text: beat,
                  source: PLUGIN_ID,
                }));
              });
            }
          }

          if (planActive) {
            if (!isPlanSeverelyLagged) {
              const planBeatsList = ensureArray(safeAuthor.nextBeats);
              const steppedAuthorBeat = planBeatsList.length ? planBeatsList[Math.min(beatOffset, planBeatsList.length - 1)] : '';
              const planBeat = textOf(activeShortBeat || steppedAuthorBeat || safeAuthor.narrativeGoal || safeAuthor.primaryTension || '');
              if (planBeat && !isEmptyInput) {
                const beat = compactText(planBeat, 150);
                directives.push(makeDirective({
                  kind: 'gravity',
                  priority: 72,
                  code: 'story.beat',
                  actor: inferBeatActor(beat),
                  directiveKey: `sa:plan:${planTurn}:${beatOffset}`,
                  params: { beat },
                  text: beat,
                  source: PLUGIN_ID,
                }));
              }
              if (!effSteering.hasUserGuardrails) {
                ensureArray(safeAuthor.guardrails).slice(0, 2).forEach((rail, idx) => {
                  const txt = compactText(rail, 140);
                  if (txt) {
                    directives.push(makeDirective({
                      kind: 'gravity',
                      priority: 70,
                      directiveKey: `sa:guard:${planTurn}:${idx}`,
                      text: txt,
                      source: PLUGIN_ID,
                    }));
                  }
                });
              }
            }
            if (safeAuthor.currentArc) {
              const arc = compactText(safeAuthor.currentArc, 140);
              facts.push(makeFact({
                key: 'story:arc',
                category: 'story',
                priority: 64,
                text: storyLang === 'ja' ? `現在アーク: ${arc}` : (storyLang === 'en' ? `Current arc: ${arc}` : `현재 서사 아크: ${arc}`),
              }));
            }
            ensureArray(safeAuthor.doNotResolveYet).slice(0, 2).forEach((item, idx) => {
              const txt = compactText(item, 130);
              if (txt) {
                facts.push(makeFact({
                  key: `story:hold:${idx}`,
                  category: 'story',
                  priority: 69,
                  text: storyLang === 'ja' ? `未解決維持: ${txt}` : (storyLang === 'en' ? `Hold open: ${txt}` : `보류 떡밥: ${txt}`),
                }));
              }
            });
            // A thread the plan holds open is not also a payoff candidate this turn: the two would
            // tell the model to keep it closed and to pay it off at once. The hold wins.
            const holdKeys = ensureArray(safeAuthor.doNotResolveYet).map(normLedgerDupKey).filter(k => k.length >= 2);
            const isHeldThread = (s) => {
              const k = normLedgerDupKey(s);
              return Boolean(k) && holdKeys.some(h => h === k || (Math.min(h.length, k.length) >= 4 && (h.includes(k) || k.includes(h))));
            };
            ensureArray(safeAuthor.payoffCandidates).filter(item => !isHeldThread(item)).slice(0, 2).forEach((item, idx) => {
              const txt = compactText(item, 130);
              if (txt) {
                facts.push(makeFact({
                  key: `story:payoff:${idx}`,
                  category: 'story',
                  priority: 59,
                  text: storyLang === 'ja' ? `回収候補: ${txt}` : (storyLang === 'en' ? `Payoff candidate: ${txt}` : `회수 후보: ${txt}`),
                }));
              }
            });
          }

          // 2) Temporal Anti-Stagnation & Ensemble Interaction Directives + Multi-Scale Schedule Fact
          const curDwellTurns = (curLoc && isSameSceneLocation(curLoc, st.meta?.lastSceneLoc))
            ? Math.max(1, Number(st.meta?.sceneDwellTurns || 1))
            : Number(st.meta?.sceneDwellTurns || 0);
          const dwellLimit = Number(effSteering.dwellThreshold || 5);
          const timeStagnantNow = effSteering.timeFlow !== 'off' && !userWantsExit && curDwellTurns >= dwellLimit;
          if (timeStagnantNow && hasRoadmap) {
            const bridgeTxt = compactText(safeRoadmap.timePlan?.nextTransition || safeRoadmap.shortTerm?.transitionBridge || heuristicTextOf(storyLang).shortBridge, 180);
            const tfDirective = storyLang === 'ja'
              ? `[時間経過・場面停滞防止] 同じ場面で${curDwellTurns}ターン経過。直前のやり取りに自然な区切りをつけ、時間帯や場面を前へ進めること: ${bridgeTxt}`
              : (storyLang === 'en'
                ? `[Temporal Flow & Anti-Stagnation] Scene has lingered ${curDwellTurns} turns: conclude the immediate exchange naturally and advance time/setting: ${bridgeTxt}`
                : `[시간 흐름 · 장면 고착 방지] 같은 장면에 ${curDwellTurns}턴째 머물렀으므로 현재 대화·행동의 핵심만 자연스럽게 매듭짓고 시간·장면을 전환할 것: ${bridgeTxt}`);
            directives.push(makeDirective({
              kind: 'gravity',
              priority: effSteering.timeFlow === 'active' ? 77 : 73,
              code: 'story.beat',
              directiveKey: `sa:time-flow:${curTurn}`,
              params: { beat: tfDirective },
              text: tfDirective,
              source: PLUGIN_ID,
            }));
          }

          const activeCastList = filterNpcFocusChars(
            ensureArray(safeDirector.focusCharacters).length ? safeDirector.focusCharacters : safeAuthor.focusCharacters,
            personaName
          );
          if (effSteering.castInteraction !== 'off' && hasRoadmap && !isPlanSeverelyLagged) {
            const ensembleNote = compactText(safeRoadmap.castPlan?.activeEnsemble || '', 180);
            if (ensembleNote && (activeCastList.length >= 2 || effSteering.castInteraction === 'active')) {
              const ensText = storyLang === 'ja'
                ? `[人物間相互作用] ${ensembleNote}`
                : (storyLang === 'en' ? `[Character Interaction] ${ensembleNote}` : `[인물 간 상호작용] ${ensembleNote}`);
              directives.push(makeDirective({
                kind: 'gravity',
                priority: effSteering.castInteraction === 'active' ? 73 : 68,
                code: 'story.beat',
                directiveKey: `sa:cast-ensemble:${planTurn}:${curTurn}`,
                params: { beat: ensText },
                text: ensText,
                source: PLUGIN_ID,
              }));
            }
          }

          if (hasRoadmap || effSteering.hasUserDirection) {
            const parts = [];
            if (effSteering.effectiveDirection) {
              const dTag = effSteering.hasUserDirection
                ? (storyLang === 'ja' ? '指定方向' : (storyLang === 'en' ? 'User direction' : '방향'))
                : (storyLang === 'ja' ? '自律方向' : (storyLang === 'en' ? 'Auto direction' : '자율 방향'));
              parts.push(`${dTag}: ${compactText(effSteering.effectiveDirection, 80)}`);
            }
            if (hasRoadmap) {
              const lt = safeRoadmap.longTerm || {};
              const mt = safeRoadmap.midTerm || {};
              const ltBody = compactText(lt.title || lt.arc || '', 70);
              if (ltBody) {
                const ltHz = lt.timeHorizon ? `(${compactText(lt.timeHorizon, 26)}) ` : '';
                parts.push(storyLang === 'ja' ? `[長期] ${ltHz}${ltBody}` : (storyLang === 'en' ? `[Long] ${ltHz}${ltBody}` : `[장기] ${ltHz}${ltBody}`));
              }
              const stepTxt = mt.steps?.[mt.currentStepIdx || 0] || '';
              const mtBody = compactText(stepTxt ? `${mt.title || mt.objective} (${stepTxt})` : (mt.objective || mt.title || ''), 90);
              if (mtBody) {
                const mtHz = mt.timeHorizon ? `(${compactText(mt.timeHorizon, 24)}) ` : '';
                parts.push(storyLang === 'ja' ? `[中期] ${mtHz}${mtBody}` : (storyLang === 'en' ? `[Mid] ${mtHz}${mtBody}` : `[중기] ${mtHz}${mtBody}`));
              }
            }
            if (parts.length) {
              const prefix = storyLang === 'ja' ? '物語ロードマップ' : (storyLang === 'en' ? 'Story roadmap' : '서사 로드맵');
              facts.push(makeFact({
                key: 'story:roadmap',
                category: 'story',
                priority: 66,
                text: `${prefix} — ${parts.join(' · ')}`,
              }));
            }
            if (hasRoadmap) {
              const schedParts = [];
              if (effSteering.timeFlow !== 'off' && ensureArray(safeRoadmap.timePlan?.upcomingSchedule).length) {
                const rawSched = ensureArray(safeRoadmap.timePlan?.upcomingSchedule);
                const pickedSched = rawSched.length <= 3
                  ? rawSched
                  : [rawSched[0], rawSched[Math.floor(rawSched.length / 2)], rawSched[rawSched.length - 1]];
                const schedStr = pickedSched
                  .map(s => `[${compactText(s.horizon, 20)}] ${compactText(s.event, 60)}`)
                  .join(' / ');
                if (schedStr) schedParts.push(storyLang === 'ja' ? `今後の予定: ${schedStr}` : (storyLang === 'en' ? `Upcoming: ${schedStr}` : `향후 예정: ${schedStr}`));
              }
              if (effSteering.castInteraction !== 'off' && ensureArray(safeRoadmap.castPlan?.plannedAppearances).length) {
                const castStr = safeRoadmap.castPlan.plannedAppearances
                  .slice(0, 2)
                  .map(a => `${a.character}${a.timing ? `(${compactText(a.timing, 26)})` : ''}`)
                  .join(', ');
                if (castStr) schedParts.push(storyLang === 'ja' ? `合流予定(自然な契機のみ): ${castStr}` : (storyLang === 'en' ? `Planned entrances (earned only): ${castStr}` : `등장 예정(개연성 충족 시): ${castStr}`));
              }
              if (schedParts.length) {
                facts.push(makeFact({
                  key: 'story:schedule_cast',
                  category: 'story',
                  priority: 63,
                  text: schedParts.join(' · '),
                }));
              }
            }
          } else if (effSteering.hasUserDirection && !planActive) {
            const dir = compactText(effSteering.userDirection, 140);
            directives.push(makeDirective({
              kind: 'gravity',
              priority: 76,
              code: 'story.beat',
              directiveKey: `sa:user-dir:${curTurn}`,
              params: { beat: dir },
              text: dir,
              source: PLUGIN_ID,
            }));
          }

          // 3) Empty-input Autonomous Showrunner execution directive (priority 79 so it always wins a gravity slot).
          if (cfg.autoAdvanceOnEmptyInput !== false && isEmptyInput) {
            const T = heuristicTextOf(storyLang);
            const planBeatsList = ensureArray(safeAuthor.nextBeats);
            const fallbackAuthorBeat = (!isPlanSeverelyLagged && planBeatsList.length)
              ? planBeatsList[Math.min(beatOffset, planBeatsList.length - 1)]
              : '';
            const beatNow = compactText(activeShortBeat || fallbackAuthorBeat || (!isPlanSeverelyLagged ? safeAuthor.narrativeGoal : '') || '', 130);
            const midAim = compactText(safeRoadmap.midTerm?.objective || '', 80);
            const bridge = (beatOffset >= Math.max(1, rmBeats.length - 1) && safeRoadmap.shortTerm?.transitionBridge)
              ? compactText(safeRoadmap.shortTerm.transitionBridge, 80)
              : '';
            let autoBeat = '';
            if (beatNow) {
              if (storyLang === 'ja') {
                autoBeat = `[自律連載進行] ユーザー入力が空のため返答待ちや沈黙への追及をせず、準備された展開を自ら進めること — 今回の短期ビート: ${beatNow}${midAim ? `（中期目標: ${midAim}）` : ''}${bridge ? ` · 転換: ${bridge}` : ''}`;
              } else if (storyLang === 'en') {
                autoBeat = `[Autonomous Serialization] User input is empty: do not wait for user replies or question user silence; advance the story along the roadmap — Active short-term beat: ${beatNow}${midAim ? ` (Mid-term aim: ${midAim})` : ''}${bridge ? ` · Bridge: ${bridge}` : ''}`;
              } else {
                autoBeat = `[자율 연재 진행] 유저 입력이 비어 있으므로 대답을 기다리거나 왜 말이 없냐고 추궁하지 말고, 준비된 서사를 스스로 전개할 것 — 이번 단기 전개: ${beatNow}${midAim ? ` (중기 목표: ${midAim})` : ''}${bridge ? ` · 전환: ${bridge}` : ''}`;
              }
            } else {
              autoBeat = effSteering.hasUserDirection
                ? T.coldStartDir(compactText(effSteering.userDirection, 110))
                : T.coldStartAuto(characterName);
            }
            directives.push(makeDirective({
              kind: 'gravity',
              priority: 79,
              code: 'story.beat',
              actor: inferBeatActor(beatNow),
              directiveKey: `sa:empty-input:${curTurn}:${beatOffset}`,
              params: { beat: autoBeat },
              text: autoBeat,
              source: PLUGIN_ID,
            }));
          }

          if (cfg.ledgerEnabled !== false) {
            const groups = filterStageGroups(buildGuidanceItems(st.ledger, cfg, curTurn),review);
            const excludeSet = new Set();
            if (planActive) {
              for (const x of [safeAuthor.currentArc, safeAuthor.narrativeGoal, safeAuthor.primaryTension, ...ensureArray(safeAuthor.activeTensions), ...ensureArray(safeAuthor.doNotResolveYet), ...ensureArray(safeAuthor.payoffCandidates), ...ensureArray(safeAuthor.nextBeats)]) {
                const nk = normLedgerDupKey(x);
                if (nk) excludeSet.add(nk);
              }
            }
            if (dirActive) {
              for (const x of [safeDirector.sceneMandate, ...ensureArray(safeDirector.requiredOutcomes), ...ensureArray(safeDirector.continuityLocks), ...ensureArray(safeDirector.emphasis)]) {
                const nk = normLedgerDupKey(x);
                if (nk) excludeSet.add(nk);
              }
            }
            const headText = typeof turnContext?.lastSceneHead === 'string' ? turnContext.lastSceneHead : textOf(turnContext?.lastSceneHead?.s || '');
            if (headText) excludeSet.add(normLedgerDupKey(headText));

            let ledgerFactCount = 0;
            for (const item of ensureArray(groups.unresolvedTensions)) {
              if (ledgerFactCount >= 4) break;
              const lbl = compactText(item?.label || '', 140);
              if (!lbl || isExcludedLedgerText(lbl, excludeSet)) continue;
              const pri = 54 + Math.round(effectiveConflictPressure(item, curTurn, cfg) * 5);
              facts.push(makeFact({ key: `ledger:tension:${ledgerFactCount}`, category: 'story', priority: pri, text: storyLang === 'ja' ? `未解決葛藤: ${lbl}` : (storyLang === 'en' ? `Unresolved tension: ${lbl}` : `미해결 갈등: ${lbl}`) }));
              ledgerFactCount += 1;
            }
            for (const item of ensureArray(groups.pendingConsequences)) {
              if (ledgerFactCount >= 4) break;
              const body = compactFactSentence(textOf(item?.decision || item?.immediateResult || ''), 140);
              if (!body || hasBrokenLedgerFragment(body) || isExcludedLedgerText(body, excludeSet)) continue;
              const pri = 53 + Math.round(effectiveConsequencePriority(item, curTurn, cfg) * 5);
              facts.push(makeFact({ key: `ledger:conseq:${ledgerFactCount}`, category: 'story', priority: pri, text: storyLang === 'ja' ? `保留結果: ${body}` : (storyLang === 'en' ? `Pending consequence: ${body}` : `보류 후폭풍: ${body}`) }));
              ledgerFactCount += 1;
            }
            for (const item of ensureArray(groups.openPayoffs)) {
              if (ledgerFactCount >= 4) break;
              const lbl = compactText(item?.label || '', 140);
              if (!lbl || isExcludedLedgerText(lbl, excludeSet)) continue;
              const pri = 52 + Math.round(effectivePayoffPriority(item, curTurn, cfg) * 5);
              facts.push(makeFact({ key: `ledger:payoff:${ledgerFactCount}`, category: 'story', priority: pri, text: storyLang === 'ja' ? `未回収伏線: ${lbl}` : (storyLang === 'en' ? `Open payoff: ${lbl}` : `미회수 떡밥: ${lbl}`) }));
              ledgerFactCount += 1;
            }
          }

          if (dirActive && cfg.factSheetEnabled === true) {
            const cont = turnContext?.continuityState || null;
            if (cont && Array.isArray(cont.characters) && cont.characters.length) {
              const factRes = buildDirectorFactSheet(cont, { recentText: turnContext?.userText || '' });
              if (factRes.text) {
                const factBudget = totalBudget > 0 ? Math.min(2400, Math.max(300, Math.floor(totalBudget * 0.4))) : DIRECTOR_SHEET_MAX;
                const clipped = factRes.text.length > factBudget;
                out.push({ id: `${PLUGIN_ID}:factSheet`, tier: 'live', label: 'storyDirectorFactSheet', priority: 'optional', relevance: 0.75, weightBoost: 0.04, clipped, text: clipped ? factRes.text.slice(0, factBudget) : factRes.text });
              }
            }
          }

          if(allowReview([...directives,...facts,...out]))
            directives.push(makeDirective({kind:'style',priority:44,directiveKey:'story:scene-review',text:review.text,source:PLUGIN_ID}));
          if (directives.length || facts.length) {
            out.push({
              id: `${PLUGIN_ID}:live`,
              tier: 'live',
              label: 'storyAuthorLive',
              priority: 'required',
              relevance: 0.84,
              weightBoost: 0.06,
              text: '',
              directives,
              facts,
            });
          }
          return out;
        }

        const wantPlanBlock = cfg.authorEnabled !== false && (
          planActive
          || hasRoadmap
          || effSteering.hasUserDirection
          || effSteering.hasUserGuardrails
          || (isEmptyInput && cfg.autoAdvanceOnEmptyInput !== false)
        );
        if (wantPlanBlock) {
          const stdDwellTurns = (curLoc && isSameSceneLocation(curLoc, st.meta?.lastSceneLoc))
            ? Math.max(1, Number(st.meta?.sceneDwellTurns || 1))
            : Number(st.meta?.sceneDwellTurns || 0);
          const stdShouldAdvance = effSteering.timeFlow !== 'off' && !userWantsExit && stdDwellTurns >= Number(effSteering.dwellThreshold || 5);
          const planRes = formatPlanForPromptInfo(
            safeAuthor,
            cfg,
            turnContext?.userText,
            planBudget,
            { planTurn, curTurn, planLoc: safeAuthor.planLoc || '', curLoc, curTime },
            { effSteering, roadmap: safeRoadmap, isEmptyInput, storyLang, characterName, sceneDwellTurns: stdDwellTurns, shouldAdvanceSceneNow: stdShouldAdvance }
          );
          if (planRes.text) {
            out.push({ id: `${PLUGIN_ID}:plan`, tier: 'live', label: 'storyAuthorPlan', priority: 'required', relevance: 0.84, weightBoost: 0.06, clipped: Boolean(planRes.clipped), text: planRes.text });
            usedByPlanAndDir += planRes.text.length;
          }
        }
        if (dirActive) {
          const nonCompilerDirector = effSteering.hasUserGuardrails
            ? {
              ...safeDirector,
              sceneMandate: safeDirector.sceneMandate || (DIRECTOR_MODE_TEXT[cfg.directorMode] || DIRECTOR_MODE_TEXT.strong),
              forbiddenMoves: uniqueTexts([
                ...effSteering.userGuardrails.map(g => heuristicTextOf(storyLang).guardUser(g)),
                ...ensureArray(safeDirector.forbiddenMoves)
              ], 6)
            }
            : safeDirector;
          const dirBudget = totalBudget > 0 ? Math.max(450, Math.floor(totalBudget * (wantPlanBlock ? 0.42 : 0.72)) + Math.max(0, planBudget - usedByPlanAndDir)) : 0;
          const dirRes = formatDirectorForPromptInfo(nonCompilerDirector, cfg, dirBudget, { dirTurn, curTurn, dirLoc: safeDirector.dirLoc || '', curLoc, curTime });
          if (dirRes.text) {
            out.push({ id: `${PLUGIN_ID}:director`, tier: 'live', label: 'storyDirector', priority: 'required', relevance: 0.82, weightBoost: 0.06, clipped: Boolean(dirRes.clipped), text: dirRes.text });
            usedByPlanAndDir += dirRes.text.length;
          }
        }
        // Director fact sheet: opt-in injected character truth (disabled by default to avoid duplicating LIBRA continuity state).
        if (dirActive && cfg.factSheetEnabled === true) {
          const cont = turnContext?.continuityState || null;
          if (cont && Array.isArray(cont.characters) && cont.characters.length) {
            const factRes = buildDirectorFactSheet(cont, { recentText: turnContext?.userText || '' });
            if (factRes.text) {
              const remaining = totalBudget > 0 ? Math.max(0, totalBudget - usedByPlanAndDir) : DIRECTOR_SHEET_MAX;
              const factBudget = totalBudget > 0 ? (remaining >= 300 ? Math.min(2400, Math.floor(remaining * 0.65)) : 0) : DIRECTOR_SHEET_MAX;
              if (factBudget >= 300) {
                const clipped = factRes.text.length > factBudget;
                const text = clipped ? factRes.text.slice(0, factBudget) : factRes.text;
                out.push({ id: `${PLUGIN_ID}:factSheet`, tier: 'live', label: 'storyDirectorFactSheet', priority: 'optional', relevance: 0.75, weightBoost: 0.04, clipped, text });
                usedByPlanAndDir += text.length;
              }
            }
          }
        }
        if (cfg.ledgerEnabled !== false) {
          const groups = filterStageGroups(buildGuidanceItems(st.ledger, cfg, curTurn),review);
          const excludeSet = new Set();
          if (planActive) {
            for (const x of [safeAuthor.currentArc, safeAuthor.narrativeGoal, safeAuthor.primaryTension, ...ensureArray(safeAuthor.activeTensions), ...ensureArray(safeAuthor.doNotResolveYet), ...ensureArray(safeAuthor.payoffCandidates), ...ensureArray(safeAuthor.nextBeats)]) {
              const nk = normLedgerDupKey(x);
              if (nk) excludeSet.add(nk);
            }
          }
          if (dirActive) {
            for (const x of [safeDirector.sceneMandate, ...ensureArray(safeDirector.requiredOutcomes), ...ensureArray(safeDirector.continuityLocks), ...ensureArray(safeDirector.emphasis)]) {
              const nk = normLedgerDupKey(x);
              if (nk) excludeSet.add(nk);
            }
          }
          const headText = typeof turnContext?.lastSceneHead === 'string' ? turnContext.lastSceneHead : textOf(turnContext?.lastSceneHead?.s || '');
          if (headText) excludeSet.add(normLedgerDupKey(headText));
          const ledgerBudget = totalBudget > 0 ? Math.max(300, totalBudget - usedByPlanAndDir) : 0;
          const unclippedLen = ledgerBudget > 0 ? buildLedgerPromptText(groups, cfg, 999999, excludeSet).length : 0;
          const text = buildLedgerPromptText(groups, cfg, ledgerBudget, excludeSet);
          const clipped = Boolean(ledgerBudget > 0 && unclippedLen > ledgerBudget);
          if (text) out.push({ id: `${PLUGIN_ID}:ledger`, tier: 'live', label: 'storyLedger', priority: 'optional', relevance: 0.46, weightBoost: -0.04, clipped, text });
        }
        if(allowReview(out))
          out.push({id:PLUGIN_ID+':review',tier:'live',label:'storyReview',priority:'optional',relevance:0.39,text:'[Story direction] '+review.text});
        return out;
      },
      onTurnAnalyzed: (payload = {}) => handleTurn(payload),
      async onEpisodeConsolidated({ scope, episode } = {}) {
        // A new L1 episode is a natural arc boundary: refresh the plan on the next pass.
        const scopeId = scopeOf({ scope });
        const summary = compactText(episode?.packet?.s || episode?.summary || '', 120);
        if (summary) {
          await mutate(scopeId, (st) => {
            upsertByLabel(st.ledger.themeMotifTrace, normalizeTheme({ label: compactText(summary, 80), motif: summary, strength: 0.24, source: 'episode' }), normalizeTheme, mergeTheme);
            trimLedger(st.ledger, settings());
          });
        }
        planQueue.schedule(scopeId, { force: true });
      },
      onColdStart: async (payload = {}) => {
        const sid = scopeOf(payload);
        const res = await rebuild(sid, { isRevert: payload?.reason === 'memory-refresh' });
        if (payload?.reason === 'bulk-catchup' && (settings().authorEnabled !== false || settings().directorEnabled !== false)) {
          planQueue.schedule(sid);
        }
        return res;
      },
      onReanalyze: (payload = {}) => rebuild(scopeOf(payload)),
      onTurnReverted: (payload = {}) => rebuild(scopeOf(payload), { isRevert: true }),
      onChatBranched: ({ scopeId } = {}) => { if (scopeId) cache.delete(String(scopeId)); void refreshDockStatus(); },
      onChatCopied: ({ scopeId } = {}) => { if (scopeId) cache.delete(String(scopeId)); void refreshDockStatus(); },
      onSettingsChanged: () => { registerDockSurface(); void refreshDockStatus(); },
      selfCheck,
      cleanup
    };
  };

  // Independent RisuAI v3 plugin: connect to LIBRA World Manager over LibraLink IPC.
  LibraLink.define(manifest, factory, { pluginName: 'libra_story_author_core' });
})();
