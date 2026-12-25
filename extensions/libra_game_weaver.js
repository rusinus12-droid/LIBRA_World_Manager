//@name libra_game_weaver
//@display-name Game Weaver (장면 결정 게임)
//@author rusinus12-droid
//@api 3.0
//@version 1.1.1
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_game_weaver.js
//@allowed-ipc libra_world_manager

// Copyright (c) 2026 rusinus12-droid · LIBRA Game Weaver 확장
// 이 확장은 LIBRA 라이선스 1.0의 추가 허가에 따라 LibraLink SDK를 수정하지 않고 포함합니다.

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
                      try { el.addEventListener(type, fn); } catch (err) {
                          try { console.warn(`[LibraLink] ${type} listener unavailable on this host: ${err?.message || err}`); } catch (_) {}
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

  const PLUGIN_ID = 'libra.game.weaver';
  const PLUGIN_VERSION = '1.1.1';
  const STATE_KEY = 'gw_state_v1';
  const MODE_ORDER = Object.freeze(['duel', 'maze', 'stealth', 'stack', 'parley', 'lock', 'adv']);
  const MODE_ALIASES = Object.freeze({
    combat: 'duel', battle: 'duel', fight: 'duel', brawl: 'duel',
    escape: 'maze', labyrinth: 'maze', dungeon: 'maze',
    sneak: 'stealth', infiltration: 'stealth', hide: 'stealth',
    build: 'stack', construction: 'stack', tower: 'stack', tetris: 'stack',
    negotiation: 'parley', dialogue: 'parley', social: 'parley', talk: 'parley',
    puzzle: 'lock', seal: 'lock', code: 'lock', riddle: 'lock',
    realtime: 'adv', 'real-time': 'adv', interactive: 'adv', qte: 'adv', adv: 'adv'
  });
  const OUTCOME_LABEL = Object.freeze({ success: '성공', partial: '부분 성공', failure: '실패' });

  const { escHtml: esc, textOf, clamp, parseSalvageJson, koJosa, ensureArray, uniqueTexts } = LibraLink.utils.text;
  const { getHostApi, getDoc } = LibraLink.utils.host;
  const { sanitizeCastList } = LibraLink.utils.cast;

  const MODE_META = Object.freeze({
    duel: {
      icon: '⚔️', label: '전투 · 결투', short: '전투',
      blurb: '직접 맞붙는 장면. 적의 예고를 읽고 공격·방어·집중·교란으로 승부를 가른다.',
      when: '싸움, 추격, 대치, 마법 대결처럼 몸과 힘이 부딪히는 순간',
      keywords: ['전투', '결투', '싸움', '싸운', '싸우', '공격', '반격', '주먹', '발차기', '칼', '검을', '검으로', '검술', '장검', '총', '창을', '창으로', '장창', '도끼', '마법', '주문', '폭발', '피가', '피를', '피투성이', '상처', '부상', '죽이', '쓰러', 'fight', 'attack', 'strike', 'battle', 'duel', 'combat', 'sword', 'blade', 'gun', 'shoot', 'punch', 'kick', 'slash', 'spell', 'kill', 'wound', 'clash', 'defend']
    },
    maze: {
      icon: '🧭', label: '미로 탈출', short: '미로',
      blurb: '막힌 길을 뚫고 목표에 닿는 장면. 안개에 가린 미로를 탐색하며 열쇠와 문을 찾는다.',
      when: '지하 통로, 동굴, 낯선 건물, 봉쇄된 공간에서 길을 찾아야 하는 순간',
      keywords: ['미로', '탈출', '출구', '통로', '막다른', '복도', '지하', '동굴', '문을', '열쇠', '길을', '지도', 'labyrinth', 'maze', 'escape', 'exit', 'corridor', 'tunnel', 'cave', 'passage', 'key', 'door', 'lost', 'path']
    },
    stealth: {
      icon: '🕵️', label: '잠입 · 회피', short: '잠입',
      blurb: '들키면 끝나는 장면. 경비의 시야와 붉은 레이저 벽을 피해 목표를 손에 넣는다.',
      when: '몰래 훔치기, 감시 피하기, 소리 없이 이동하기, NPC를 피해야 하는 순간',
      keywords: ['몰래', '잠입', '숨', '들키', '발각', '경비', '경계', '순찰', '감시', '그림자', '소리 없이', '훔', '침투', '잠행', '레이저', '함정', 'sneak', 'stealth', 'hide', 'hidden', 'guard', 'patrol', 'infiltrate', 'steal', 'silent', 'shadow', 'caught', 'alarm', 'laser', 'trap']
    },
    stack: {
      icon: '🧱', label: '쌓기 · 건설', short: '쌓기',
      blurb: '무너지기 전에 완성해야 하는 장면. 떨어지는 블록을 쌓아 층을 완성한다.',
      when: '집·탑·다리를 짓거나, 벽을 보수하거나, 구조물을 세우는 순간',
      keywords: ['짓기', '지어', '짓는다', '건설', '쌓아', '쌓는다', '쌓기', '블록', '벽을', '벽돌', '집을', '집이', '탑을', '탑이', '성벽', '성문', '다리를 놓', '다리 공사', '보수 공사', '보수하', '수리', '공사', '구조물', '기초', 'build', 'construct', 'stack', 'block', 'tower', 'wall', 'house', 'bridge', 'repair', 'foundation', 'brick']
    },
    parley: {
      icon: '🗣️', label: '담판 · 설득', short: '담판',
      blurb: '말로 끝내는 장면. 상대의 태도를 읽고 설득·공감·압박·관찰로 마음을 연다.',
      when: '설득, 협상, 사과, 고백, 심문, 거래처럼 대화가 승부를 가르는 순간',
      keywords: ['설득', '협상', '대화', '말로', '부탁', '사과', '고백', '진정', '타일러', '의논', '거래', '제안', '거절', '약속', '심문', 'persuade', 'convince', 'negotiate', 'talk', 'speak', 'apologize', 'confess', 'plead', 'deal', 'bargain', 'promise', 'refuse', 'explain', 'interrogate']
    },
    lock: {
      icon: '🔮', label: '봉인 · 수수께끼', short: '봉인',
      blurb: '규칙을 알아내는 장면. 단서를 조합해 숨은 문양의 순서를 맞힌다.',
      when: '자물쇠, 암호, 마법진, 의식, 수수께끼, 단서 맞추기 같은 순간',
      keywords: ['수수께끼', '봉인', '자물쇠', '암호', '문양', '룬', '마법진', '의식을', '의식이 시작', '의식용', '단서', '퍼즐', '장치', '해제', '비밀번호', 'puzzle', 'lock', 'seal', 'rune', 'cipher', 'code', 'riddle', 'ritual', 'clue', 'mechanism', 'unlock', 'glyph']
    },
    adv: {
      icon: '🎬', label: '실시간 대치 (ADV)', short: 'ADV',
      blurb: 'NPC의 예고를 읽고 QTE·연타·타이밍·주사위로 즉석 대응하는 실시간 장면. NPC 행동은 LLM이 미리 설계하고, 실제 행동·대사 선택은 JEV LLM이 실시간으로 판정한다.',
      when: '결투·추격·대치처럼 한순간의 반응이 승부를 가르는 장면',
      keywords: []
    }
  });

  const GW_CSS = `
.gw-wrap{display:flex;flex-direction:column;gap:12px}
.gw-card{background:var(--lb-panel2);border:1px solid var(--lb-line);border-radius:13px;padding:14px}
.gw-card h4{margin:0 0 9px;font-size:var(--lb-fs-md);font-weight:600}
.gw-card.gw-warn{border-color:rgba(241,194,91,.55);background:linear-gradient(160deg,rgba(241,194,91,.1),var(--lb-panel2) 55%)}
.gw-preview{margin-top:9px}
.gw-preview summary{cursor:pointer;font-size:var(--lb-fs-xs);color:var(--lb-muted)}
.gw-preview pre{margin:7px 0 0;padding:9px 10px;border-radius:8px;background:#0b0e14;border:1px solid var(--lb-line);color:#d7dbe5;font:var(--lb-fs-xs)/1.55 var(--lb-mono);white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto}
.gw-muted{color:var(--lb-muted);font-size:var(--lb-fs-sm)}
.gw-quote{margin:0;padding:12px 13px;border-left:3px solid var(--ext-accent);border-radius:0 10px 10px 0;background:#0d1119;color:#d7dbe5;font-size:var(--lb-fs-sm);line-height:1.65;white-space:pre-wrap}
.gw-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.gw-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;border:1px solid var(--lb-line2);color:var(--lb-muted);font-size:var(--lb-fs-xs);background:#0f131b}
.gw-chip.hot{border-color:color-mix(in srgb,var(--ext-accent) 55%,transparent);color:var(--ext-accent);background:color-mix(in srgb,var(--ext-accent) 9%,#0f131b)}
.gw-heroline{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.gw-title-mode{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.gw-modepill{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;font-size:var(--lb-fs-xs);font-weight:700;color:var(--lb-ink);background:var(--ext-accent)}
.gw-people{display:flex;flex-wrap:wrap;gap:10px}
.gw-person{display:flex;align-items:center;gap:8px;padding:6px 9px 6px 6px;border:1px solid var(--lb-line);border-radius:999px;background:#0f131b;min-width:0}
.gw-av{display:block;border-radius:50%;object-fit:cover;border:2px solid var(--lb-line3);background:#0b0e14;flex:none}
.gw-av-fallback{display:grid;place-items:center;border-radius:50%;border:2px solid var(--lb-line3);font-weight:700;color:var(--lb-ink);flex:none;font-size:var(--lb-fs-lg)}
.gw-person-name{font-size:var(--lb-fs-sm);font-weight:600;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gw-person-role{font-size:var(--lb-fs-cap);color:var(--lb-dim);max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gw-modes{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:9px;margin:10px 0}
.gw-mode{appearance:none;text-align:left;padding:11px 12px;border-radius:11px;border:1px solid var(--lb-line);background:#0f131b;color:var(--lb-text);font:inherit;cursor:pointer;transition:border-color .12s,background .12s}
.gw-mode:hover{border-color:var(--lb-line3);background:#131924}
.gw-mode.is-on{border-color:var(--ext-accent);background:color-mix(in srgb,var(--ext-accent) 10%,#0f131b);box-shadow:0 0 0 1px color-mix(in srgb,var(--ext-accent) 35%,transparent) inset}
.gw-mode-top{display:flex;align-items:center;gap:7px;font-weight:700;font-size:var(--lb-fs-sm);margin-bottom:4px}
.gw-mode-desc{font-size:var(--lb-fs-xs);color:var(--lb-muted);line-height:1.55}
.gw-mode-when{font-size:var(--lb-fs-cap);color:var(--lb-dim);margin-top:5px;line-height:1.5}
.gw-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:11px}
.gw-bar{position:relative;height:10px;border-radius:999px;background:#0b0e14;border:1px solid #262c3a;overflow:hidden;margin:6px 0}
.gw-bar>i{display:block;height:100%;border-radius:999px;background:var(--ext-accent);transition:width .18s}
.gw-bar.foe>i{background:var(--lb-bad)}
.gw-bar.resolve>i{background:linear-gradient(90deg,var(--lb-warn),var(--ext-accent))}
.gw-statrow{display:flex;justify-content:space-between;gap:10px;font-size:var(--lb-fs-xs);color:var(--lb-muted);margin-top:4px}
.gw-statrow b{color:var(--lb-text);font-variant-numeric:tabular-nums}
.gw-boardwrap{display:flex;justify-content:center;margin:10px 0}
.gw-maze{display:grid;grid-template-columns:repeat(var(--gw-cols),28px);gap:0;background:#0a0d13;border:1px solid var(--lb-line2);border-radius:12px;padding:9px;box-shadow:inset 0 0 30px rgba(0,0,0,.5)}
.gw-mcell{position:relative;width:28px;height:28px;box-sizing:border-box;background:#151b27;border:1px solid transparent}
.gw-mcell.w-n{border-top-color:#3c4560}.gw-mcell.w-e{border-right-color:#3c4560}.gw-mcell.w-s{border-bottom-color:#3c4560}.gw-mcell.w-w{border-left-color:#3c4560}
.gw-mcell.fog{background:#0a0d13;border-color:transparent}
.gw-mcell.visited{background:#1b2433}
.gw-mcell.laser{background:#3a1016;box-shadow:inset 0 0 0 2px #c94b55}
.gw-mcell.vision{background:#2e2716;box-shadow:inset 0 0 0 1px #b99548}
.gw-mcell.goal{background:#12301f;box-shadow:inset 0 0 0 2px #49d29b}
.gw-mcell.key{background:#2a2412}
.gw-token{position:absolute;inset:2px;display:grid;place-items:center;border-radius:50%;overflow:hidden;z-index:2}
.gw-token img{width:100%;height:100%;object-fit:cover;border-radius:50%}
.gw-token b{font-size:11px;color:var(--lb-ink);background:var(--ext-accent);width:100%;height:100%;display:grid;place-items:center;border-radius:50%}
.gw-memo{position:absolute;inset:0;display:grid;place-items:center;font-size:14px;line-height:1;z-index:1}
.gw-guard{position:absolute;inset:2px;display:grid;place-items:center;font-size:15px;z-index:3;filter:drop-shadow(0 1px 2px #000)}
.gw-pad{display:grid;grid-template-columns:repeat(3,52px);grid-template-rows:repeat(2,44px);gap:6px;justify-content:center;margin-top:6px}
.gw-pad .ext-app-btn{width:100%;height:100%;padding:0;font-size:17px}
.gw-pad .up{grid-column:2}.gw-pad .left{grid-column:1;grid-row:2}.gw-pad .down{grid-column:2;grid-row:2}.gw-pad .right{grid-column:3;grid-row:2}
.gw-stackboard{display:flex;gap:14px;flex-wrap:wrap;justify-content:center;align-items:flex-start}
.gw-tetris{display:grid;grid-template-columns:repeat(8,24px);gap:1px;background:#080b10;padding:6px;border:1px solid var(--lb-line2);border-radius:10px}
.gw-tcell{width:24px;height:24px;border-radius:3px;background:#10151f}
.gw-tcell.I{background:#4fa3d1}.gw-tcell.O{background:#d9b26a}.gw-tcell.T{background:#a77bd6}.gw-tcell.S{background:#49d29b}.gw-tcell.Z{background:#e06c75}.gw-tcell.J{background:#6f8fe8}.gw-tcell.L{background:#e2a45a}
.gw-tcell.ghost{background:transparent;box-shadow:inset 0 0 0 1px rgba(217,178,106,.55)}
.gw-tcell.piece{box-shadow:inset 0 0 0 2px rgba(255,255,255,.18)}
.gw-side{min-width:128px}
.gw-nextgrid{display:grid;grid-template-columns:repeat(4,18px);gap:1px;margin-top:4px}
.gw-nextgrid .gw-tcell{width:18px;height:18px}
.gw-intent{display:flex;align-items:center;gap:8px;padding:9px 11px;border-radius:10px;border:1px dashed var(--lb-line3);background:#0d1119;font-size:var(--lb-fs-sm);margin:8px 0}
.gw-intent b{color:var(--lb-warn)}
.gw-log{margin-top:11px;border-top:1px dashed var(--lb-line);padding-top:9px;display:flex;flex-direction:column;gap:4px;max-height:132px;overflow:auto}
.gw-log p{margin:0;font-size:var(--lb-fs-xs);color:var(--lb-muted);line-height:1.55}
.gw-log p:first-child{color:#d7dbe5}
.gw-result{border-width:1px;border-style:solid}
.gw-result.success{border-color:rgba(73,210,155,.55);background:linear-gradient(160deg,rgba(73,210,155,.11),var(--lb-panel2) 45%)}
.gw-result.partial{border-color:rgba(241,194,91,.55);background:linear-gradient(160deg,rgba(241,194,91,.11),var(--lb-panel2) 45%)}
.gw-result.failure{border-color:rgba(243,124,124,.55);background:linear-gradient(160deg,rgba(243,124,124,.11),var(--lb-panel2) 45%)}
.gw-result-top{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}
.gw-outcome{font-size:var(--lb-fs-xl);font-weight:700;letter-spacing:var(--lb-track-title)}
.gw-result.success .gw-outcome{color:var(--lb-ok)}.gw-result.partial .gw-outcome{color:var(--lb-warn)}.gw-result.failure .gw-outcome{color:var(--lb-bad)}
.gw-score{font-size:var(--lb-fs-3xl);font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:var(--lb-track-title)}
.gw-score small{font-size:var(--lb-fs-xs);color:var(--lb-dim);font-weight:500;margin-left:2px}
.gw-slots{display:flex;gap:7px;justify-content:center;margin:8px 0}
.gw-slot{width:46px;height:46px;border-radius:10px;border:1px solid var(--lb-line2);background:#0c1017;display:grid;place-items:center;font-size:22px}
.gw-slot.filled{border-color:var(--ext-accent);background:color-mix(in srgb,var(--ext-accent) 10%,#0c1017)}
.gw-palette{display:flex;gap:7px;flex-wrap:wrap;justify-content:center;margin:10px 0}
.gw-palette .ext-app-btn{width:46px;height:44px;padding:0;font-size:20px}
.gw-lockhist{margin-top:10px;display:flex;flex-direction:column;gap:5px}
.gw-lockrow{display:flex;align-items:center;gap:7px;font-size:var(--lb-fs-sm);padding:5px 8px;border-radius:8px;background:#0d1119;border:1px solid var(--lb-line)}
.gw-lockrow .gw-peg{width:16px;height:16px;border-radius:50%;display:inline-block}
.gw-peg.exact{background:var(--lb-ok)}.gw-peg.partial{background:var(--lb-warn)}.gw-peg.none{background:#2a3142}
.gw-history{display:flex;flex-direction:column;gap:7px}
.gw-hrow{display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid var(--lb-line);border-radius:10px;background:#0f131b;flex-wrap:wrap}
.gw-hrow .gw-grow{flex:1;min-width:150px}
.gw-hrow b{font-size:var(--lb-fs-sm)}
.gw-hmeta{font-size:var(--lb-fs-cap);color:var(--lb-dim)}
@media (max-width:720px){
  .gw-maze{grid-template-columns:repeat(var(--gw-cols),24px)}
  .gw-mcell{width:24px;height:24px}
  .gw-tetris{grid-template-columns:repeat(8,21px)}
  .gw-tcell{width:21px;height:21px}
  .gw-modes{grid-template-columns:1fr}
  .gw-pad{grid-template-columns:repeat(3,48px)}
}
@media (prefers-reduced-motion:reduce){.gw-bar>i{transition:none}}
`;

  const ADV_CSS = `
.gwadv-overlay{position:fixed;inset:0;z-index:10030;display:flex;flex-direction:column;background:rgba(8,10,15,.97);color:var(--lb-text,#e8eaf0);font:var(--lb-fs-md,14px)/1.6 var(--lb-font,Pretendard,system-ui,sans-serif);overflow:hidden;word-break:keep-all}
.gwadv-overlay *{box-sizing:border-box}
.gwadv-stage{position:relative;flex:1;min-height:0;display:flex;align-items:flex-end;justify-content:center;background:radial-gradient(circle at 50% 30%,#182033,#0a0d13 70%)}
.gwadv-hud{position:absolute;top:16px;left:16px;right:16px;display:flex;justify-content:space-between;gap:14px;z-index:5}
.gwadv-bar-box{width:min(300px,44%);background:rgba(8,11,17,.82);border:1px solid var(--lb-line2,#2e3545);border-radius:12px;padding:9px 12px}
.gwadv-bar-label{display:flex;justify-content:space-between;gap:8px;font-size:12px;font-weight:700;margin-bottom:5px}
.gwadv-bar-label span:last-child{font-variant-numeric:tabular-nums;color:var(--lb-muted,#9aa2b3)}
.gwadv-bar-bg{height:10px;background:#0b0e14;border:1px solid #262c3a;border-radius:999px;overflow:hidden}
.gwadv-bar-fill{height:100%;border-radius:999px;transition:width .18s}
.gwadv-bar-fill.player{background:linear-gradient(90deg,#22c55e,#4ade80)}
.gwadv-bar-fill.npc{background:linear-gradient(90deg,#ef4444,#f87171)}
.gwadv-char-wrap{position:relative;width:min(360px,72vw);height:min(430px,60vh);display:flex;align-items:center;justify-content:center;transition:transform .25s ease,filter .2s}
.gwadv-char-wrap img{max-width:100%;max-height:100%;object-fit:contain;filter:drop-shadow(0 14px 26px rgba(0,0,0,.7))}
.gwadv-char-fallback{width:180px;height:180px;border-radius:50%;display:grid;place-items:center;font-size:54px;font-weight:800;color:#1b1408;background:linear-gradient(180deg,#e6c27e,#c99c4f);border:2px solid #3b4356}
.gwadv-emo{position:absolute;top:8px;right:8px;padding:3px 10px;border-radius:999px;background:rgba(8,11,17,.8);border:1px solid var(--lb-line2,#2e3545);font-size:12px}
.gwadv-act-lunge{animation:gwadv-lunge .35s ease forwards}
.gwadv-act-knockback{animation:gwadv-knockback .45s ease}
.gwadv-act-dodge_left{animation:gwadv-dodge-left .4s ease}
.gwadv-act-close_up{transform:scale(1.2) translateY(14px)}
.gwadv-act-shake{animation:gwadv-shake .35s ease}
@keyframes gwadv-lunge{0%{transform:scale(1)}50%{transform:scale(1.24) translateY(16px)}100%{transform:scale(1.12) translateY(8px)}}
@keyframes gwadv-knockback{0%{transform:translateX(0) scale(1);filter:brightness(2)}25%{transform:translateX(-24px) scale(.92)}55%{transform:translateX(18px) scale(.92)}100%{transform:translateX(0) scale(1);filter:brightness(1)}}
@keyframes gwadv-dodge-left{0%{transform:translateX(0)}45%{transform:translateX(-90px) skewX(-8deg)}100%{transform:translateX(0)}}
@keyframes gwadv-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-10px)}40%{transform:translateX(9px)}60%{transform:translateX(-6px)}80%{transform:translateX(4px)}}
.gwadv-minigame{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:8;width:min(420px,92vw);background:rgba(15,18,28,.96);border:2px solid var(--ext-accent,#8fd0a0);border-radius:16px;padding:18px 20px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.8)}
.gwadv-minigame h4{margin:0 0 8px;font-size:18px;font-weight:800;color:var(--lb-gold3,#f0d397)}
.gwadv-minigame p{margin:0 0 10px;font-size:13px;color:var(--lb-muted,#9aa2b3)}
.gwadv-timer{height:6px;background:#334155;border-radius:3px;overflow:hidden;margin:10px 0}
.gwadv-timer i{display:block;height:100%;background:#facc15;transition:width .05s linear}
.gwadv-gauge{height:20px;background:#0b0e14;border:1px solid #334155;border-radius:6px;overflow:hidden;margin:10px 0}
.gwadv-gauge i{display:block;height:100%;background:#38bdf8;transition:width .05s linear}
.gwadv-btn{appearance:none;padding:10px 16px;border-radius:9px;border:1px solid var(--lb-line2,#2e3545);background:#334155;color:#fff;font:inherit;font-weight:700;cursor:pointer;margin:4px}
.gwadv-btn:hover{background:#475569}
.gwadv-btn.primary{background:var(--ext-accent,#8fd0a0);border-color:transparent;color:#1b1408}
.gwadv-btn.danger{color:#f3a7a7;border-color:#5b2d35;background:#26161b}
.gwadv-arrows{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin:12px 0}
.gwadv-arrow{width:46px;height:46px;display:grid;place-items:center;background:#1e293b;border:2px solid #475569;border-radius:9px;font-size:22px;font-weight:800}
.gwadv-arrow.done{background:#22c55e;border-color:#4ade80;color:#052e16}
.gwadv-arrow.current{border-color:#facc15;box-shadow:0 0 12px rgba(250,204,21,.5)}
.gwadv-track{position:relative;height:34px;background:#0b0e14;border:1px solid #334155;border-radius:8px;overflow:hidden;margin:12px 0}
.gwadv-zone{position:absolute;top:0;bottom:0;background:rgba(74,222,128,.28);border-left:1px solid #4ade80;border-right:1px solid #4ade80}
.gwadv-marker{position:absolute;top:-4px;bottom:-4px;width:4px;background:#facc15;border-radius:2px;box-shadow:0 0 10px #facc15}
.gwadv-dialogue{flex:none;background:linear-gradient(180deg,rgba(15,18,28,.92),rgba(8,11,17,.99));border-top:1px solid var(--lb-line2,#2e3545);padding:16px 20px 18px}
.gwadv-speaker{font-size:15px;font-weight:800;color:#fbbf24;margin-bottom:5px}
.gwadv-text{font-size:16px;line-height:1.55;color:#f1f5f9;min-height:48px;white-space:pre-wrap}
.gwadv-controls{display:flex;justify-content:flex-end;gap:8px;margin-top:10px;flex-wrap:wrap}
.gwadv-log{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.gwadv-log span{font-size:11px;color:var(--lb-muted,#9aa2b3);border:1px solid var(--lb-line2,#2e3545);border-radius:999px;padding:2px 8px}
.gwadv-result{position:absolute;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,12,.78)}
.gwadv-result-card{width:min(520px,100%);max-height:100%;overflow:auto;background:var(--lb-panel2,#161a23);border:1px solid var(--lb-line2,#2e3545);border-radius:16px;padding:20px;box-shadow:0 24px 70px rgba(0,0,0,.6)}
.gwadv-result-card h3{margin:0 0 6px;font-size:24px}
.gwadv-result-card .score{font-size:34px;font-weight:800;font-variant-numeric:tabular-nums}
.gwadv-result-card.success{border-color:rgba(73,210,155,.6)}
.gwadv-result-card.partial{border-color:rgba(241,194,91,.6)}
.gwadv-result-card.failure{border-color:rgba(243,124,124,.6)}
.gwadv-result-card p{white-space:pre-wrap}
.gwadv-hint{font-size:12px;color:var(--lb-muted,#9aa2b3);margin-top:8px}
@media (max-width:720px){.gwadv-hud{top:8px;left:8px;right:8px}.gwadv-bar-box{width:48%;padding:7px 9px}.gwadv-char-wrap{height:46vh}.gwadv-dialogue{padding:12px}.gwadv-text{font-size:15px}.gwadv-minigame{padding:14px}}
`;

  // ─────────────────────────────────────────────────────────────
  // Small pure helpers
  // ─────────────────────────────────────────────────────────────
  const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const cloneJson = (v, fallback = null) => {
    try { return JSON.parse(JSON.stringify(v)); } catch (_) { return fallback; }
  };
  const numOr = (v, fallback, min, max) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  const strOr = (v, max = 400) => textOf(v).slice(0, max);
  const hash32 = (input = '') => {
    const s = String(input || '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  };
  const makeRng = (seed) => {
    let a = (Number(seed) >>> 0) || 0x9e3779b9;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const nextRand = (g) => {
    let x = (Number(g.rng) >>> 0) || 0x9e3779b9;
    x ^= (x << 13); x >>>= 0;
    x ^= (x >>> 17);
    x ^= (x << 5); x >>>= 0;
    g.rng = x >>> 0;
    return (g.rng >>> 0) / 4294967296;
  };
  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];
  const shuffle = (arr, rng) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };
  const detectLang = (text = '') => {
    const s = String(text || '');
    const ko = (s.match(/[\uac00-\ud7a3]/g) || []).length;
    const ja = (s.match(/[\u3040-\u30ff]/g) || []).length;
    const zh = (s.match(/[\u4e00-\u9fff]/g) || []).length;
    if (ko >= 4 && ko >= ja && ko >= zh) return 'ko';
    if (ja >= 4 && ja >= zh) return 'ja';
    if (zh >= 6) return 'zh';
    return 'en';
  };
  const L = (lang, ko, en) => (lang === 'ko' ? ko : en);
  const koName = (name, pair) => koJosa(name || '상대', pair || '이/가');
  const pad2 = (n) => String(n).padStart(2, '0');
  const countMatches = (text, re) => {
    const m = String(text || '').match(re);
    return m ? m.length : 0;
  };

  // ─────────────────────────────────────────────────────────────
  // Scene → mode detection (zero-cost, content driven)
  // ─────────────────────────────────────────────────────────────
  const analyzeSceneText = (text = '', opts = {}) => {
    const raw = String(text || '');
    const low = raw.toLowerCase();
    const rawOverride = String(opts.override || opts.modePreference || '').trim().toLowerCase();
    const override = MODE_ORDER.includes(rawOverride) ? rawOverride : (MODE_ALIASES[rawOverride] || '');
    const scores = {};
    const matched = {};
    MODE_ORDER.forEach((mode) => {
      // ADV is a manual presentation choice; auto-detection must not replace a turn-based mode.
      if (mode === 'adv') { scores.adv = 0; matched.adv = []; return; }
      let score = 0;
      const hits = [];
      MODE_META[mode].keywords.forEach((word) => {
        const w = String(word || '').toLowerCase();
        if (!w) return;
        const count = low.split(w).length - 1;
        if (count <= 0) return;
        const weight = w.length >= 4 ? 2 : 1;
        score += Math.min(3, count) * weight;
        if (hits.length < 5) hits.push(word);
      });
      scores[mode] = score;
      matched[mode] = hits;
    });
    // Dialogue-heavy moments lean to a parley; structural clues lean elsewhere.
    const quoteCount = countMatches(raw, /["“”'‘’「」『』]/g);
    if (quoteCount >= 3) scores.parley += Math.min(4, quoteCount - 2);
    if (/[?？]/.test(raw)) scores.parley += 1;
    if (/(?:벽|블록|벽돌|층|기둥|자재|나무|돌)/.test(raw)) scores.stack += 1;
    if (/(?:열쇠|잠긴|문이|출구|탈출구)/.test(raw)) scores.maze += 2;
    if (/(?:경비|순찰|감시|시야|들키|발각)/.test(raw)) scores.stealth += 2;
    if (/(?:칼|검을|검으로|검술|총|주먹|마법|공격|피가|피를|상처|부상)/.test(raw)) scores.duel += 2;
    if (/(?:룬|문양|마법진|암호|수수께끼|단서|의식)/.test(raw)) scores.lock += 2;
    let best = MODE_ORDER[0];
    let bestScore = -1;
    MODE_ORDER.forEach((mode) => {
      if (scores[mode] > bestScore) { bestScore = scores[mode]; best = mode; }
    });
    if (bestScore <= 0) best = quoteCount >= 2 ? 'parley' : 'duel';
    if (override && MODE_ORDER.includes(override)) best = override;
    const words = matched[best] || [];
    const reason = override && MODE_ORDER.includes(override)
      ? L(detectLang(raw), `선택한 모드(${MODE_META[best].label})로 설계합니다.`, `Designing in the chosen mode (${MODE_META[best].label}).`)
      : words.length
        ? L(detectLang(raw), `‘${words.slice(0, 3).join(' · ')}’ 신호가 감지되어 ${MODE_META[best].label} 게임을 고릅니다.`, `Detected “${words.slice(0, 3).join(' · ')}” — choosing the ${MODE_META[best].label} game.`)
        : L(detectLang(raw), `아직 뚜렷한 신호가 없어 ${MODE_META[best].label} 게임을 기본으로 제안합니다.`, `No strong signal yet — suggesting the ${MODE_META[best].label} game.`);
    return { mode: best, scores, matched: words, reason };
  };

  const estimateDifficulty = (text = '') => {
    const raw = String(text || '');
    const danger = countMatches(raw, /죽|치명|급박|위험|폭발|피가|피를|절벽|추격|위협|dead|danger|critical|blood|explosion|chase|threat/gi);
    const exclam = countMatches(raw, /!/g);
    return clamp(2 + Math.floor(danger / 2) + (exclam >= 3 ? 1 : 0), 1, 5);
  };

  // ─────────────────────────────────────────────────────────────
  // Fallback scene game design (works without an AI connection)
  // ─────────────────────────────────────────────────────────────
  const fallbackCopy = (lang, mode, names, text) => {
    const snippet = strOr(String(text || '').replace(/\s+/g, ' ').slice(-220), 220);
    const hero = names.hero?.displayName || names.hero?.name || L(lang, '주인공', 'the protagonist');
    const foe = names.foe?.displayName || names.foe?.name || L(lang, '상대', 'the opponent');
    const npc = names.npc?.displayName || names.npc?.name || foe;
    const scene = snippet || L(lang, '지금 이어지고 있는 장면', 'the scene in progress');
    const make = (title, stakes, goal, risk, success, partial, failure) => ({ title, stakes, goal, risk, success, partial, failure });
    switch (mode) {
      case 'duel': return make(
        L(lang, `${foe}와의 결투`, `Duel with ${foe}`),
        L(lang, `${foe}와의 대치가 이 한 번의 공방으로 갈린다.`, `The standoff with ${foe} turns on this exchange.`),
        L(lang, `${foe}의 공세를 꺾고 주도권을 잡는다.`, `Break ${foe}'s pressure and seize the initiative.`),
        L(lang, '밀리면 부상을 입고 다음 수를 상대가 먼저 둔다.', `Lose and you take a wound — ${foe} moves first next.`),
        L(lang, `${hero}는 ${foe}의 공세를 받아넘기고 결정적인 한 수를 꽂아 주도권을 잡는다.`, `${hero} weathers ${foe}'s assault and lands a decisive blow, taking the initiative.`),
        L(lang, `치열한 공방 끝에 ${hero}는 물러서지 않지만, ${foe}도 완전히 물러나지 않는다.`, `After a brutal exchange ${hero} holds ground, but ${foe} does not fully break.`),
        L(lang, `${hero}는 ${foe}의 압박에 밀려 자세가 무너지고, 다음 판을 상대가 쥔다.`, `${hero} buckles under ${foe}'s pressure, and ${foe} owns the next move.`)
      );
      case 'maze': return make(
        L(lang, '막힌 길을 뚫고', 'Through the broken path'),
        L(lang, '길을 잃으면 추격과 어둠이 따라붙는다.', `Lose the path and the pursuit — and the dark — close in.`),
        L(lang, '안개에 가린 미로를 지나 출구에 닿는다.', 'Cross the fog-covered maze and reach the exit.'),
        L(lang, '걸음을 다 쓰면 출구를 눈앞에 두고 멈춰 선다.', 'Run out of steps and stop just short of the exit.'),
        L(lang, `${hero}는 막다른 길을 되짚어 출구를 찾아낸다.`, `${hero} backtracks out of a dead end and finds the exit.`),
        L(lang, `${hero}는 출구가 코앞인 곳까지 도달하지만, 문이 닫히기 직전이다.`, `${hero} reaches the threshold, but the door is already closing.`),
        L(lang, `${hero}는 같은 자리를 맴돌다 길을 잃고, 어둠이 더 짙어진다.`, `${hero} circles the same turns, loses the way, and the dark deepens.`)
      );
      case 'stealth': return make(
        L(lang, '들키지 않는 침입', 'Unseen intrusion'),
        L(lang, '조금이라도 들키면 모든 것이 끝난다.', 'One wrong step and everything is over.'),
        L(lang, '경비의 시야와 붉은 레이저 벽을 피해 목표에 닿는다.', 'Slip past the guards and the red laser walls to reach the objective.'),
        L(lang, '레이저 벽에 닿거나 시야에 들어오면 즉시 발각된다.', 'Touch a laser wall or enter a guard sightline and you are caught instantly.'),
        L(lang, `${hero}는 경비의 시야가 비는 순간을 골라 목표를 손에 넣는다.`, `${hero} waits for the gap in the patrol and takes the objective.`),
        L(lang, `${hero}는 목표 바로 앞까지 갔지만, 경비의 발소리가 등 뒤에서 멈춘다.`, `${hero} gets to the objective's edge — then a guard's footsteps stop behind them.`),
        L(lang, `붉은 빛이 ${hero}의 발밑을 스치고, 경보가 울린다.`, `Red light sweeps ${hero}'s feet, and the alarm screams.`)
      );
      case 'stack': return make(
        L(lang, '무너지기 전에', 'Before it falls'),
        L(lang, '완성하지 못하면 구조물과 함께 시간도 무너진다.', 'Fail to finish and the structure — and the moment — collapses.'),
        L(lang, '떨어지는 블록을 쌓아 목표 층을 완성한다.', 'Stack the falling blocks and finish the target floors.'),
        L(lang, '조각을 다 쓰면 공사는 미완성으로 멈춘다.', 'Run out of pieces and the work stops unfinished.'),
        L(lang, `${hero}는 마지막 블록을 맞춰 층을 완성하고, 구조물이 무게를 견딘다.`, `${hero} slots the last block into place; the structure holds.`),
        L(lang, `${hero}는 거의 다 쌓았지만 마지막 층이 어긋난 채 멈춘다.`, `${hero} gets most of the way up, but the last floor sits crooked.`),
        L(lang, `${hero}의 손에서 블록이 미끄러지고, 쌓아 올린 층이 삐걱인다.`, `A block slips from ${hero}'s hands and the finished floors groan.`)
      );
      case 'parley': return make(
        L(lang, `${koName(npc, '을/를')} 설득하라`, `Convince ${npc}`),
        L(lang, `${npc}의 마음이 이 대화의 향방을 가른다.`, `${npc}'s resolve decides where this conversation goes.`),
        L(lang, `${npc}의 경계를 풀고 원하는 합의를 얻어낸다.`, `Lower ${npc}'s guard and win the agreement you need.`),
        L(lang, '말을 잘못 고르면 경계가 굳고 대화가 닫힌다.', 'Choose the wrong words and the guard hardens — the conversation closes.'),
        L(lang, `${npc}는 한숨을 쉬고 ${hero}의 말을 받아들인다.`, `${npc} exhales and accepts what ${hero} is asking.`),
        L(lang, `${npc}는 완전히 열리지 않았지만, 더는 등을 돌리지 않는다.`, `${npc} does not fully open up, but no longer turns away.`),
        L(lang, `${npc}의 표정이 닫히고, 더 이상의 대화를 거부한다.`, `${npc}'s expression shuts and the conversation is refused.`)
      );
      case 'lock': return make(
        L(lang, '봉인을 푸는 열쇠', 'The key to the seal'),
        L(lang, '문양의 순서를 틀리면 봉인이 다시 조여든다.', 'Get the glyph order wrong and the seal tightens again.'),
        L(lang, '단서를 조합해 숨은 문양의 순서를 맞힌다.', 'Combine the clues and match the hidden sequence of glyphs.'),
        L(lang, '시도가 끝나면 장치는 스스로를 다시 잠근다.', 'When the attempts run out, the mechanism locks itself again.'),
        L(lang, `${hero}는 마지막 문양을 밀어 넣고, 봉인이 조용히 풀린다.`, `${hero} presses the final glyph and the seal releases.`),
        L(lang, `${hero}는 거의 맞혔지만 마지막 한 칸이 어긋난 채 장치가 멈춘다.`, `${hero} is one slot off when the mechanism freezes.`),
        L(lang, `문양이 잘못 맞물리며 장치가 잠기고, 빛이 꺼진다.`, `The glyphs grind out of alignment; the mechanism locks and the light dies.`)
      );
      case 'adv': return make(
        L(lang, `${foe}와의 실시간 대치`, `Real-time showdown with ${foe}`),
        L(lang, '한순간의 반응이 이 장면의 향방을 가른다.', 'A split-second reaction decides where this scene goes.'),
        L(lang, `${foe}의 예고를 읽고 QTE·연타·타이밍으로 대응한다.`, `Read ${foe}'s telegraph and answer with QTE, mashing, or timing.`),
        L(lang, '대응이 늦으면 상대의 다음 수가 먼저 들어온다.', 'React late and the opponent lands the next move first.'),
        L(lang, `${hero}는 ${foe}의 마지막 예고를 간파하고 결정적인 한 수를 넣는다.`, `${hero} reads ${foe}'s final telegraph and lands the decisive answer.`),
        L(lang, `치열한 공방 끝에 ${hero}는 버티지만, ${foe}도 완전히 무너지지 않는다.`, `${hero} holds after a brutal exchange, but ${foe} does not fully break.`),
        L(lang, `${hero}는 결정적인 순간에 반응하지 못하고 주도권을 내준다.`, `${hero} misses the decisive beat and loses the initiative.`)
      );
      default: return make(
        L(lang, '지금의 순간', 'This moment'),
        scene, scene,
        L(lang, '이 순간을 결정한다.', 'This decides the moment.'),
        L(lang, `${hero}가 이 순간을 장악한다.`, `${hero} seizes the moment.`),
        L(lang, `아슬아슬하게 균형이 유지된다.`, `The balance barely holds.`),
        L(lang, `주도권을 상대에게 내준다.`, `The initiative slips away.`)
      );
    }
  };

  const buildFallbackJev = (mode, cast, difficulty, lang, copy = {}) => {
    const hero = cast.find(c => c.side === 'hero') || cast[0] || { name: '{{user}}' };
    const foe = cast.find(c => c.side === 'foe') || cast.find(c => c.side === 'npc') || cast.find(c => c !== hero) || { name: L(lang, '상대', 'the opponent') };
    const heroName = hero.displayName || hero.name || L(lang, '나', 'you');
    const foeName = foe.displayName || foe.name || L(lang, '상대', 'the opponent');
    const maxTurns = Math.max(5, Math.min(12, 5 + Number(difficulty || 3)));
    const npcHp = 55 + Number(difficulty || 3) * 12;
    return {
      kind: 'adv',
      npc: { name: foeName, hp: npcHp, tags: ['encounter'] },
      player: { name: heroName, hp: 100 },
      intro: {
        speaker: foeName,
        text: L(lang, '숨을 죽여라. 다음 한 수가 전부를 가른다.', 'Breathe. The next move decides everything.')
      },
      actions: {
        strike: {
          label: L(lang, '파고들기', 'Strike'),
          telegraph: L(lang, `${foeName}가 정면으로 파고든다!`, `${foeName} lunges straight in!`),
          motion: 'lunge', emotion: 'angry',
          game: { type: 'arrow', keys: 3, timeMs: 2800 },
          win: { damage: 25, text: L(lang, '예고를 흘리고 반격한다.', 'You slip the telegraph and counter.') },
          lose: { damage: 18, text: L(lang, '대응이 늦어 밀린다.', 'You react late and get pushed back.') }
        },
        guard: {
          label: L(lang, '버티기', 'Hold'),
          telegraph: L(lang, `${foeName}가 힘을 모아 밀어붙인다!`, `${foeName} gathers force and pushes!`),
          motion: 'close_up', emotion: 'grit',
          game: { type: 'mash', target: 65, timeMs: 3000 },
          win: { damage: 20, text: L(lang, '힘을 받아넘기고 자세를 지킨다.', 'You absorb the force and hold your ground.') },
          lose: { damage: 15, text: L(lang, '밀려나지만 버틴다.', 'You are pushed back, but you hold.') }
        },
        feint: {
          label: L(lang, '흘리기', 'Feint'),
          telegraph: L(lang, `${foeName}가 허를 찌른다!`, `${foeName} feints!`),
          motion: 'dodge_left', emotion: 'smirk',
          game: { type: 'timing', window: 0.2, timeMs: 2600 },
          win: { damage: 22, text: L(lang, '타이밍을 맞춰 흘리고 반격한다.', 'You time the slip and counter.') },
          lose: { damage: 16, text: L(lang, '타이밍이 어긋나 흔들린다.', 'Your timing slips and you stagger.') }
        }
      },
      rules: [
        { if: 'npcHpRatio <= 0.3', next: 'guard', line: L(lang, '이걸로 끝내겠어!', 'This ends now!') },
        { if: 'playerLastWin == true', next: 'feint', line: L(lang, '꽤 하네? 이건 어때?', 'Not bad. Try this.') },
        { default: 'random', pool: ['strike', 'guard', 'feint'] }
      ],
      maxTurns,
      outcomes: {
        success: copy.success || '',
        partial: copy.partial || '',
        failure: copy.failure || ''
      }
    };
  };

  const buildFallbackSpec = (ctx = {}) => {
    const text = String(ctx.text || '');
    const lang = detectLang(text);
    const detected = analyzeSceneText(text, { cast: ctx.cast, override: ctx.modePreference });
    const cast = normalizeCast(null, ctx.cast, lang);
    const hero = cast.find(c => c.side === 'hero') || cast[0];
    const foe = cast.find(c => c.side === 'foe') || cast.find(c => c.side === 'npc') || cast.find(c => c !== hero);
    const npc = cast.find(c => c.side === 'npc') || foe;
    const copy = fallbackCopy(lang, detected.mode, { hero, foe, npc }, text);
    const difficulty = estimateDifficulty(text);
    return {
      v: 1,
      id: `gw_${(hash32(`${detected.mode}|${text.slice(0, 320)}|${Date.now()}`) >>> 0).toString(36)}`,
      mode: detected.mode,
      lang,
      difficulty,
      source: 'heuristic',
      title: copy.title,
      scene: copy.scene,
      stakes: copy.stakes,
      goal: copy.goal,
      risk: copy.risk,
      reason: detected.reason,
      charName: strOr(ctx.charName, 40),
      cast,
      params: normalizeParams(detected.mode, null, difficulty, lang),
      jev: detected.mode === 'adv' ? buildFallbackJev(detected.mode, cast, difficulty, lang, copy) : null,
      outcomes: { success: copy.success, partial: copy.partial, failure: copy.failure }
    };
  };

  const normalizeCast = (raw, ctxCast, lang = 'ko') => {
    const list = [];
    const seen = new Set();
    const push = (name, side, role) => {
      const n = strOr(name, 40);
      if (!n) return;
      const key = n.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const s = ['hero', 'ally', 'foe', 'npc'].includes(String(side)) ? String(side) : 'npc';
      const displayName = (n === '{{user}}' || /^user$/i.test(n)) ? '나' : n;
      list.push({ name: n, displayName, side: s, role: strOr(role, 80) });
    };
    ensureArray(raw).forEach((item, idx) => {
      if (typeof item === 'string') push(item, idx === 0 ? 'hero' : 'npc', '');
      else if (isObj(item)) push(item.name, item.side, item.role);
    });
    if (!list.length) {
      const names = sanitizeCastList(ensureArray(ctxCast).map(n => (isObj(n) ? n.name : n)), 8);
      names.forEach((n, idx) => push(n, idx === 0 ? 'hero' : 'npc', idx === 0 ? L(lang, '주인공', 'protagonist') : ''));
    }
    if (!list.length) push('{{user}}', 'hero', L(lang, '주인공', 'protagonist'));
    if (!list.some(c => c.side === 'hero')) list[0].side = 'hero';
    if (!list.some(c => c.side === 'foe' || c.side === 'npc')) {
      push(L(lang, '상대', 'the opponent'), 'foe', '');
    }
    return list.slice(0, 8);
  };

  const normalizeParams = (mode, raw, difficulty, lang) => {
    const p = isObj(raw) ? raw : {};
    const d = clamp(Number(difficulty) || 3, 1, 5);
    switch (mode) {
      case 'duel': {
        const playerHp = Math.round(numOr(p.playerHp, 8 + d * 3, 8, 32));
        const playerAtk = Math.round(numOr(p.playerAtk, 2 + d * 1.1, 2, 9));
        const rounds = Math.round(numOr(p.rounds, 5 + d * 1.5, 5, 14));
        let foeHp = Math.round(numOr(p.foeHp, 10 + d * 5, 10, 48));
        // Keep the duel winnable even if a model returns an absurd HP value.
        const burst = rounds * (playerAtk + 3);
        if (foeHp > burst) foeHp = Math.max(10, Math.round(burst * 0.85));
        return {
          playerHp, playerAtk, foeHp, rounds,
          foeAtk: Math.round(numOr(p.foeAtk, 1 + d * 1.1, 1, 9)),
          talkable: p.talkable !== false
        };
      }
      case 'maze': {
        const cols = Math.round(numOr(p.cols, d >= 4 ? 9 : 7, 7, 11));
        const rows = Math.round(numOr(p.rows, d >= 4 ? 9 : 7, 7, 11));
        return {
          cols, rows,
          keys: Math.round(numOr(p.keys, d >= 4 ? 2 : (d >= 2 ? 1 : 0), 0, 3)),
          // A maze can never be shorter than one step per row+column; keep a small buffer.
          moves: Math.max(Math.round(numOr(p.moves, 18 + (6 - d) * 4, 14, 48)), cols + rows)
        };
      }
      case 'stealth': {
        const cols = Math.round(numOr(p.cols, d >= 4 ? 11 : 9, 7, 11));
        const rows = Math.round(numOr(p.rows, d >= 4 ? 9 : 7, 6, 9));
        return {
          cols, rows,
          turns: Math.max(Math.round(numOr(p.turns, 14 + (6 - d) * 5, 12, 40)), Math.ceil((cols + rows) * 1.05)),
          guards: Math.round(numOr(p.guards, d >= 4 ? 3 : 2, 1, 3)),
          lasers: Math.round(numOr(p.lasers, 2 + d, 1, 10)),
          distract: Math.round(numOr(p.distract, 1, 0, 2))
        };
      }
      case 'stack':
        return {
          cols: 8,
          rows: 14,
          pieces: Math.round(numOr(p.pieces, 28 - d * 2, 16, 42)),
          targetLines: Math.round(numOr(p.targetLines, 1 + d, 2, 7))
        };
      case 'parley': {
        const rounds = Math.round(numOr(p.rounds, 4 + d, 5, 10));
        const effect = Math.round(numOr(p.effect, 12 + d * 2, 10, 26));
        let resolve = Math.round(numOr(p.resolve, 70 + d * 12, 60, 150));
        // Enough productive turns must exist to break the NPC's resistance.
        const potential = rounds * effect * 1.25;
        if (resolve > potential) resolve = Math.max(60, Math.round(potential * 0.9));
        return { resolve, rounds, effect };
      }
      case 'lock':
        return {
          symbols: Math.round(numOr(p.symbols, 3 + d, 4, 6)),
          length: Math.round(numOr(p.length, 2 + Math.round(d / 2), 3, 5)),
          attempts: Math.round(numOr(p.attempts, 6 + d, 7, 11))
        };
      case 'adv':
        return {
          maxTurns: Math.round(numOr(p.maxTurns, 5 + d, 5, 12))
        };
      default:
        return {};
    }
  };

  const trimJevPlan = (raw) => {
    if (!isObj(raw)) return null;
    const out = cloneJson(raw);
    if (Array.isArray(out.actions)) out.actions = out.actions.slice(0, 8);
    else if (isObj(out.actions)) out.actions = Object.fromEntries(Object.entries(out.actions).slice(0, 8));
    if (Array.isArray(out.rules)) out.rules = out.rules.slice(0, 12);
    if (Array.isArray(out.npc?.tags)) out.npc.tags = out.npc.tags.slice(0, 12);
    return out;
  };

  const normalizeSpec = (raw, ctx = {}) => {
    const src = isObj(raw) ? raw : {};
    const text = String(ctx.text || '');
    const lang = detectLang(text);
    const rawMode = String(src.mode || '').trim().toLowerCase();
    let mode = MODE_ORDER.includes(rawMode) ? rawMode : (MODE_ALIASES[rawMode] || '');
    const pref = String(ctx.modePreference || '').trim().toLowerCase();
    const prefMode = MODE_ORDER.includes(pref) ? pref : (MODE_ALIASES[pref] || '');
    if (prefMode) mode = prefMode;
    if (!mode) mode = analyzeSceneText(text, { cast: ctx.cast }).mode;
    const base = buildFallbackSpec({ ...ctx, modePreference: mode });
    const bias = String(ctx.difficultyBias || 'auto');
    const biasDelta = bias === 'easy' ? -1 : (bias === 'hard' ? 1 : 0);
    const difficulty = clamp(Math.round(numOr(src.difficulty, base.difficulty, 1, 5)) + biasDelta, 1, 5);
    const cast = normalizeCast(src.cast, ctx.cast, lang);
    const hero = cast.find(c => c.side === 'hero') || cast[0];
    const foe = cast.find(c => c.side === 'foe') || cast.find(c => c.side === 'npc') || cast.find(c => c !== hero);
    const npc = cast.find(c => c.side === 'npc') || foe;
    const copy = fallbackCopy(lang, mode, { hero, foe, npc }, text);
    const out = isObj(src.outcomes) ? src.outcomes : {};
    const params = normalizeParams(mode, src.params, difficulty, lang);
    let jev = trimJevPlan(src.jev);
    if (mode === 'adv' && !jev) jev = buildFallbackJev(mode, cast, difficulty, lang, copy);
    if (jev && mode === 'adv' && !Number.isFinite(Number(jev.maxTurns))) jev.maxTurns = params.maxTurns;
    return {
      v: 1,
      id: strOr(src.id, 60) || `gw_${(hash32(`${mode}|${text.slice(0, 320)}|${Date.now()}|${Math.random()}`) >>> 0).toString(36)}`,
      mode,
      lang,
      difficulty,
      source: String(ctx.source || (isObj(raw) ? 'ai' : 'heuristic')),
      title: strOr(src.title, 120) || copy.title,
      scene: strOr(src.scene, 320) || copy.scene,
      stakes: strOr(src.stakes, 260) || copy.stakes,
      goal: strOr(src.goal, 260) || copy.goal,
      risk: strOr(src.risk, 260) || copy.risk,
      reason: strOr(src.reason || ctx.reason, 300),
      charName: strOr(src.charName || ctx.charName, 40),
      cast,
      params,
      jev,
      outcomes: {
        success: strOr(out.success, 340) || copy.success,
        partial: strOr(out.partial, 340) || copy.partial,
        failure: strOr(out.failure, 340) || copy.failure
      }
    };
  };

  // ─────────────────────────────────────────────────────────────
  // Game engines (pure; deterministic from a saved seed)
  // ─────────────────────────────────────────────────────────────
  const addLog = (g, line) => {
    if (!line) return;
    g.log = Array.isArray(g.log) ? g.log : [];
    g.log.push(String(line));
    if (g.log.length > 14) g.log = g.log.slice(-14);
  };
  const logLines = (g, lines) => ensureArray(lines).forEach(l => addLog(g, l));
  const summary = (g, lines) => {
    g.summary = ensureArray(lines).filter(Boolean).slice(0, 6);
  };
  const baseGame = (spec, seedInput) => {
    const seed = (Number(seedInput) >>> 0) || (hash32(`${spec.id}|${Date.now()}|${Math.random()}`) >>> 0) || 1;
    return {
      v: 1,
      id: `g_${(hash32(`${spec.id}|${seed}|${Date.now()}`) >>> 0).toString(36)}`,
      specId: spec.id,
      mode: spec.mode,
      lang: spec.lang,
      seed,
      rng: seed,
      turn: 0,
      status: 'playing',
      score: 0,
      log: [],
      summary: [],
      createdAt: Date.now()
    };
  };

  // ── Duel ──
  const nextFoeIntent = (g) => {
    const r = nextRand(g);
    if (r < 0.38) return 'strike';
    if (r < 0.60) return 'heavy';
    if (r < 0.80) return 'guard';
    return 'feint';
  };
  const startDuel = (g, spec) => {
    const hero = spec.cast.find(c => c.side === 'hero') || spec.cast[0];
    const foe = spec.cast.find(c => c.side === 'foe') || spec.cast.find(c => c.side === 'npc') || spec.cast.find(c => c !== hero) || { name: '상대' };
    const heroName = hero.displayName || hero.name;
    const foeName = foe.displayName || foe.name;
    const p = spec.params;
    g.player = { name: heroName, hp: p.playerHp, maxHp: p.playerHp, atk: p.playerAtk, focus: 0 };
    g.foe = { name: foeName, hp: p.foeHp, maxHp: p.foeHp, atk: p.foeAtk, intent: '' };
    g.round = 1;
    g.maxRounds = p.rounds;
    g.talkable = p.talkable !== false;
    g.damageDealt = 0;
    g.damageTaken = 0;
    g.foe.intent = nextFoeIntent(g);
    logLines(g, [
      L(spec.lang, `${heroName}와 ${foeName}의 결투가 시작된다.`, `${heroName} and ${foeName} collide.`),
      L(spec.lang, `상대의 다음 움직임: ${intentLabel(g.foe.intent, spec.lang)}`, `Opponent's next move: ${intentLabel(g.foe.intent, spec.lang)}`)
    ]);
  };
  const intentLabel = (intent, lang) => {
    const map = {
      strike: L(lang, '빠른 공격', 'quick strike'),
      heavy: L(lang, '강한 일격', 'heavy blow'),
      guard: L(lang, '방어·회복', 'guard / recover'),
      feint: L(lang, '교란', 'feint')
    };
    return map[intent] || intent;
  };
  const duelAct = (g, spec, action) => {
    if (!['strike', 'guard', 'focus', 'feint', 'talk'].includes(action)) return false;
    if (action === 'talk' && !g.talkable) action = 'feint';
    const p = g.player;
    const f = g.foe;
    let guardMult = 0.85;
    let line = '';
    if (action === 'guard') {
      guardMult = 0.4;
      p.focus = Math.min(3, p.focus + 1);
      line = L(spec.lang, `${p.name}는 숨을 고르며 방어 자세를 잡는다.`, `${p.name} sets their guard and breathes.`);
    } else if (action === 'focus') {
      guardMult = 0.75;
      p.focus = Math.min(3, p.focus + 2);
      line = L(spec.lang, `${p.name}는 상대의 움직임을 읽으며 결정타를 준비한다.`, `${p.name} reads the opponent and loads a decisive strike.`);
    } else if (action === 'feint') {
      if (f.intent === 'heavy' || f.intent === 'strike') {
        const dmg = Math.max(1, Math.round(p.atk * 0.65));
        f.hp = Math.max(0, f.hp - dmg);
        g.damageDealt += dmg;
        guardMult = 0.12;
        line = L(spec.lang, `${p.name}가 간발의 차이로 흘리며 반격한다. (${dmg})`, `${p.name} slips aside by a hair and counters. (${dmg})`);
      } else {
        guardMult = 0.9;
        line = L(spec.lang, `${p.name}가 허를 찌르지만 상대가 받아낸다.`, `${p.name} feints, but the opponent reads it.`);
      }
    } else if (action === 'talk') {
      f.atk = Math.max(1, f.atk - 1);
      p.focus = Math.min(3, p.focus + 1);
      guardMult = 0.88;
      line = L(spec.lang, `${p.name}의 말이 ${f.name}의 손끝을 흔든다. 공격 기세가 약해진다.`, `${p.name}'s words rattle ${f.name}; the attack loses force.`);
    } else {
      let dmg = p.atk + Math.floor(nextRand(g) * 2) + p.focus * 2;
      if (f.intent === 'guard') dmg = Math.max(1, Math.round(dmg * 0.35));
      f.hp = Math.max(0, f.hp - dmg);
      g.damageDealt += dmg;
      p.focus = 0;
      line = L(spec.lang, `${p.name}의 일격이 ${f.name}에게 ${dmg}의 피해를 준다.`, `${p.name} strikes ${f.name} for ${dmg}.`);
    }
    logLines(g, [line]);
    if (f.hp <= 0) {
      g.status = 'won';
      logLines(g, [L(spec.lang, `${f.name}가 무릎을 꿇는다.`, `${f.name} drops to one knee.`)]);
      finishGame(g, spec);
      return true;
    }
    if (g.status === 'playing') {
      if (f.intent === 'guard') {
        f.hp = Math.min(f.maxHp, f.hp + 2);
        logLines(g, [L(spec.lang, `${f.name}가 호흡을 가다듬으며 상처를 다독인다.`, `${f.name} catches their breath and recovers.`)]);
      } else {
        let dmg = f.intent === 'heavy' ? f.atk + 2 : f.atk;
        if (f.intent === 'feint') dmg = 1;
        dmg = Math.max(0, Math.round(dmg * guardMult));
        p.hp = Math.max(0, p.hp - dmg);
        g.damageTaken += dmg;
        if (dmg > 0) logLines(g, [L(spec.lang, `${f.name}의 공격이 ${dmg}의 피해를 준다.`, `${f.name} hits back for ${dmg}.`)]);
        if (f.intent === 'feint' && p.focus > 0) p.focus -= 1;
      }
    }
    if (p.hp <= 0) {
      g.status = 'lost';
      logLines(g, [L(spec.lang, `${p.name}의 시야가 흐려진다.`, `${p.name}'s vision blurs.`)]);
      finishGame(g, spec);
      return true;
    }
    g.round += 1;
    if (g.round > g.maxRounds) {
      const foeRatio = f.hp / Math.max(1, f.maxHp);
      g.status = (foeRatio <= 0.3 && p.hp > 0) ? 'partial' : 'lost';
      logLines(g, [L(spec.lang, '더 버틸 수 없는 지점에서 두 사람이 떨어진다.', 'The exchange breaks before either can finish it.')]);
      finishGame(g, spec);
      return true;
    }
    f.intent = nextFoeIntent(g);
    logLines(g, [L(spec.lang, `${g.round}번째 합. 상대의 다음 움직임: ${intentLabel(f.intent, spec.lang)}`, `Exchange ${g.round}. Next: ${intentLabel(f.intent, spec.lang)}`)]);
    g.turn += 1;
    return true;
  };

  // ── Maze ──
  const popcount4 = (v) => [1, 2, 4, 8].filter(bit => (v & bit) !== 0).length;
  const genMaze = (cols, rows, rng) => {
    const total = cols * rows;
    const cells = new Array(total).fill(15);
    const visited = new Uint8Array(total);
    const stack = [{ x: 0, y: 0 }];
    visited[0] = 1;
    const dirs = [
      { dx: 0, dy: -1, bit: 1, back: 4 },
      { dx: 1, dy: 0, bit: 2, back: 8 },
      { dx: 0, dy: 1, bit: 4, back: 1 },
      { dx: -1, dy: 0, bit: 8, back: 2 }
    ];
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const options = [];
      dirs.forEach((d) => {
        const nx = cur.x + d.dx;
        const ny = cur.y + d.dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return;
        const ni = ny * cols + nx;
        if (!visited[ni]) options.push(d);
      });
      if (!options.length) { stack.pop(); continue; }
      const d = pick(options, rng);
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      const ni = ny * cols + nx;
      const ci = cur.y * cols + cur.x;
      cells[ci] &= ~d.bit;
      cells[ni] &= ~d.back;
      visited[ni] = 1;
      stack.push({ x: nx, y: ny });
    }
    return cells;
  };
  const startMaze = (g, spec) => {
    const p = spec.params;
    const rng = makeRng(g.seed);
    const cells = genMaze(p.cols, p.rows, rng);
    const exit = { x: p.cols - 1, y: p.rows - 1 };
    const deadEnds = [];
    for (let y = 0; y < p.rows; y += 1) {
      for (let x = 0; x < p.cols; x += 1) {
        if (x === 0 && y === 0) continue;
        if (x === exit.x && y === exit.y) continue;
        const i = y * p.cols + x;
        if (popcount4(cells[i]) === 3) deadEnds.push({ x, y });
      }
    }
    const shuffled = shuffle(deadEnds, rng);
    const keyCells = [];
    const usedKeys = new Set(['0,0', `${exit.x},${exit.y}`]);
    const addKey = (x, y) => {
      const k = `${x},${y}`;
      if (usedKeys.has(k)) return false;
      usedKeys.add(k);
      keyCells.push({ x, y, taken: false });
      return true;
    };
    for (let i = 0; i < p.keys; i += 1) {
      if (shuffled[i] && addKey(shuffled[i].x, shuffled[i].y)) continue;
      for (let tries = 0; tries < 80; tries += 1) {
        const x = Math.floor(rng() * p.cols);
        const y = Math.floor(rng() * p.rows);
        if (addKey(x, y)) break;
      }
    }
    g.maze = { cols: p.cols, rows: p.rows, cells, exit, keyCells };
    g.player = { x: 0, y: 0 };
    g.visited = ['0,0'];
    g.trail = ['0,0'];
    g.keysHeld = 0;
    g.keysTotal = keyCells.length;
    g.movesLeft = p.moves;
    g.maxMoves = p.moves;
    logLines(g, [
      L(spec.lang, '안개가 걷히자 낯선 미로가 드러난다.', 'The fog lifts on an unfamiliar maze.'),
      keyCells.length > 0
        ? L(spec.lang, `출구는 잠겨 있다. 열쇠 ${keyCells.length}개를 찾아야 한다.`, `The exit is locked. Find ${keyCells.length} key(s).`)
        : L(spec.lang, '출구를 찾아라.', 'Find the exit.')
    ]);
  };
  const mazeMove = (g, spec, dir) => {
    const map = { up: 1, right: 2, down: 4, left: 8 };
    const delta = { up: { dx: 0, dy: -1 }, right: { dx: 1, dy: 0 }, down: { dx: 0, dy: 1 }, left: { dx: -1, dy: 0 } };
    if (!map[dir]) return false;
    const m = g.maze;
    const cx = g.player.x;
    const cy = g.player.y;
    const idx = cy * m.cols + cx;
    if (m.cells[idx] & map[dir]) {
      logLines(g, [L(spec.lang, '단단한 벽에 막힌다.', 'A solid wall blocks the way.')]);
      return true;
    }
    const nx = cx + delta[dir].dx;
    const ny = cy + delta[dir].dy;
    g.player = { x: nx, y: ny };
    g.movesLeft -= 1;
    const key = `${nx},${ny}`;
    if (!g.visited.includes(key)) g.visited.push(key);
    g.trail.push(key);
    if (g.trail.length > 60) g.trail = g.trail.slice(-60);
    const keyCell = m.keyCells.find(k => !k.taken && k.x === nx && k.y === ny);
    if (keyCell) {
      keyCell.taken = true;
      g.keysHeld += 1;
      logLines(g, [L(spec.lang, `열쇠를 손에 넣었다. (${g.keysHeld}/${g.keysTotal})`, `Picked up a key. (${g.keysHeld}/${g.keysTotal})`)]);
    }
    const atExit = nx === m.exit.x && ny === m.exit.y;
    if (atExit && g.keysHeld >= g.keysTotal) {
      g.status = 'won';
      logLines(g, [L(spec.lang, '출구가 열리고, 차가운 바람이 밀려온다.', 'The exit opens and cold air rushes in.')]);
      finishGame(g, spec);
      return true;
    }
    if (atExit) {
      logLines(g, [L(spec.lang, '출구는 잠겨 있다. 열쇠가 부족하다.', 'The exit is locked. Not enough keys.')]);
    }
    if (g.movesLeft <= 0) {
      const dist = Math.abs(nx - m.exit.x) + Math.abs(ny - m.exit.y);
      g.status = dist <= 2 ? 'partial' : 'lost';
      logLines(g, [L(spec.lang, '더 걸을 힘이 남아 있지 않다.', 'There are no steps left to take.')]);
      finishGame(g, spec);
      return true;
    }
    g.turn += 1;
    logLines(g, [L(spec.lang, `한 걸음 내디뎠다. 남은 걸음 ${g.movesLeft}.`, `One step taken. ${g.movesLeft} steps left.`)]);
    return true;
  };

  // ── Stealth ──
  const inBounds = (x, y, cols, rows) => x >= 0 && y >= 0 && x < cols && y < rows;
  const cellKey = (x, y) => `${x},${y}`;
  const bfsReach = (start, goal, cols, rows, blocked) => {
    const q = [start];
    const seen = new Set([cellKey(start.x, start.y)]);
    while (q.length) {
      const c = q.shift();
      if (c.x === goal.x && c.y === goal.y) return true;
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy]) => {
        const nx = c.x + dx;
        const ny = c.y + dy;
        if (!inBounds(nx, ny, cols, rows)) return;
        const k = cellKey(nx, ny);
        if (seen.has(k) || blocked.has(k)) return;
        seen.add(k);
        q.push({ x: nx, y: ny });
      });
    }
    return false;
  };
  const makeGuard = (rng, cols, rows, walls, lasers, start, goal) => {
    for (let tries = 0; tries < 24; tries += 1) {
      const horizontal = rng() < 0.5;
      if (horizontal) {
        const y = 1 + Math.floor(rng() * Math.max(1, rows - 2));
        const minX = 1;
        const maxX = cols - 2;
        if (maxX - minX < 2) continue;
        let ok = true;
        for (let x = minX; x <= maxX; x += 1) {
          const k = cellKey(x, y);
          if (walls.has(k) || lasers.has(k)) { ok = false; break; }
        }
        if (!ok) continue;
        const x = minX + Math.floor(rng() * (maxX - minX + 1));
        const dir = rng() < 0.5 ? -1 : 1;
        if ((x === start.x && y === start.y) || (x === goal.x && y === goal.y)) continue;
        return { x, y, dx: dir, dy: 0, minX, maxX, minY: y, maxY: y };
      }
      const x = 1 + Math.floor(rng() * Math.max(1, cols - 2));
      const minY = 1;
      const maxY = rows - 2;
      if (maxY - minY < 2) continue;
      let ok = true;
      for (let y = minY; y <= maxY; y += 1) {
        const k = cellKey(x, y);
        if (walls.has(k) || lasers.has(k)) { ok = false; break; }
      }
      if (!ok) continue;
      const y = minY + Math.floor(rng() * (maxY - minY + 1));
      const dir = rng() < 0.5 ? -1 : 1;
      if ((x === start.x && y === start.y) || (x === goal.x && y === goal.y)) continue;
      return { x, y, dx: 0, dy: dir, minX: x, maxX: x, minY, maxY };
    }
    return null;
  };
  const guardVision = (guard) => {
    const cells = [{ x: guard.x, y: guard.y }];
    cells.push({ x: guard.x + guard.dx, y: guard.y + guard.dy });
    return cells;
  };
  const moveGuards = (g) => {
    ensureArray(g.room.guards).forEach((guard) => {
      guard.x += guard.dx;
      guard.y += guard.dy;
      if (guard.x < guard.minX) { guard.dx = 1; guard.x = guard.minX + 1; }
      if (guard.x > guard.maxX) { guard.dx = -1; guard.x = guard.maxX - 1; }
      if (guard.y < guard.minY) { guard.dy = 1; guard.y = guard.minY + 1; }
      if (guard.y > guard.maxY) { guard.dy = -1; guard.y = guard.maxY - 1; }
    });
  };
  const startStealth = (g, spec) => {
    const p = spec.params;
    const rng = makeRng(g.seed);
    const start = { x: 0, y: 0 };
    const goal = { x: p.cols - 1, y: p.rows - 1 };
    let room = null;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const walls = new Set();
      for (let y = 0; y < p.rows; y += 1) {
        for (let x = 0; x < p.cols; x += 1) {
          if ((x === start.x && y === start.y) || (x === goal.x && y === goal.y)) continue;
          if (x === 0 || y === 0 || x === p.cols - 1 || y === p.rows - 1) continue;
          if (rng() < 0.14) walls.add(cellKey(x, y));
        }
      }
      const lasers = new Set();
      for (let i = 0; i < p.lasers; i += 1) {
        for (let tries = 0; tries < 20; tries += 1) {
          const x = Math.floor(rng() * p.cols);
          const y = Math.floor(rng() * p.rows);
          const k = cellKey(x, y);
          if ((x === start.x && y === start.y) || (x === goal.x && y === goal.y)) continue;
          if (walls.has(k) || lasers.has(k)) continue;
          lasers.add(k);
          break;
        }
      }
      if (!bfsReach(start, goal, p.cols, p.rows, new Set([...walls, ...lasers]))) continue;
      const guards = [];
      let ok = true;
      for (let i = 0; i < p.guards; i += 1) {
        const guard = makeGuard(rng, p.cols, p.rows, walls, lasers, start, goal);
        if (!guard) { ok = false; break; }
        if (guardVision(guard).some(c => c.x === start.x && c.y === start.y)) { ok = false; break; }
        guards.push(guard);
      }
      if (!ok) continue;
      room = { cols: p.cols, rows: p.rows, walls: [...walls], lasers: [...lasers], guards, goal };
      break;
    }
    if (!room) {
      room = {
        cols: p.cols, rows: p.rows, walls: [], lasers: [], goal,
        guards: [{ x: Math.max(1, p.cols - 3), y: Math.max(1, p.rows - 3), dx: 1, dy: 0, minX: 1, maxX: p.cols - 2, minY: 1, maxY: p.rows - 2 }]
      };
    }
    g.room = room;
    g.player = { x: start.x, y: start.y };
    g.turnsLeft = p.turns;
    g.maxTurns = p.turns;
    g.distractLeft = p.distract;
    g.alerted = false;
    logLines(g, [
      L(spec.lang, '붉은 레이저 벽이 복도를 가로지른다. 경비의 시야가 천천히 움직인다.', 'Red laser walls crisscross the corridor. Guards sweep the room.'),
      p.distract > 0
        ? L(spec.lang, '한 번뿐인 교란으로 경비의 방향을 돌릴 수 있다.', 'You have one distraction to turn the guards around.')
        : L(spec.lang, '들키면 끝이다.', 'If you are seen, it is over.')
    ]);
  };
  const stealthAct = (g, spec, action, dir) => {
    const room = g.room;
    const dirs = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
    if (action === 'move' || action === 'wait' || action === 'distract') {
      const move = action === 'move';
      const target = move ? dirs[dir || ''] : null;
      if (move && !target) return false;
      if (move) {
        const nx = g.player.x + target[0];
        const ny = g.player.y + target[1];
        if (!inBounds(nx, ny, room.cols, room.rows) || room.walls.includes(cellKey(nx, ny))) {
          logLines(g, [L(spec.lang, '벽이 막고 있다. 다른 길을 찾아야 한다.', 'A wall blocks the way.')]);
          return true;
        }
        g.player = { x: nx, y: ny };
        if (room.lasers.includes(cellKey(nx, ny))) {
          g.status = 'lost';
          logLines(g, [L(spec.lang, '붉은 레이저 벽에 닿았다. 시야가 하얗게 탄다.', 'You touch a red laser wall. Your vision burns white.')]);
          finishGame(g, spec);
          return true;
        }
      }
      let px = g.player.x;
      let py = g.player.y;
      const spotted = () => room.guards.some((guard) => guardVision(guard).some(c => c.x === px && c.y === py));
      const busted = () => {
        g.status = 'lost';
        logLines(g, [L(spec.lang, '경비의 시야에 들어왔다. 경보가 울린다.', 'You enter a guard sightline. The alarm blares.')]);
        finishGame(g, spec);
      };
      // Check before and after the guards move, so stepping through a guard is never safe.
      if (spotted()) { busted(); return true; }
      if (action === 'distract' && g.distractLeft > 0) {
        g.distractLeft -= 1;
        room.guards.forEach((guard) => { guard.dx *= -1; guard.dy *= -1; });
        logLines(g, [L(spec.lang, '돌을 던져 경비들의 고개를 돌린다.', 'You throw a stone and turn the guards around.')]);
      } else {
        if (action === 'distract') logLines(g, [L(spec.lang, '더는 교란할 물건이 없다.', 'Nothing left to throw.')]);
        moveGuards(g);
      }
      px = g.player.x;
      py = g.player.y;
      if (spotted()) { busted(); return true; }
      if (px === room.goal.x && py === room.goal.y) {
        g.status = 'won';
        logLines(g, [L(spec.lang, '목표에 손이 닿는다. 아무도 보지 못했다.', 'Your hand closes on the objective. No one saw a thing.')]);
        finishGame(g, spec);
        return true;
      }
      g.turnsLeft -= 1;
      if (g.turnsLeft <= 0) {
        const dist = Math.abs(px - room.goal.x) + Math.abs(py - room.goal.y);
        g.status = dist <= 2 ? 'partial' : 'lost';
        logLines(g, [L(spec.lang, '시간이 다됐다. 더는 움직일 수 없다.', 'Time is up. You cannot move another step.')]);
        finishGame(g, spec);
        return true;
      }
      g.turn += 1;
      logLines(g, [L(spec.lang, `남은 시간 ${g.turnsLeft}. 경비가 다시 움직인다.`, `${g.turnsLeft} turns left. The guards move again.`)]);
      return true;
    }
    return false;
  };

  // ── Stack ──
  const TETROMINO = Object.freeze({
    I: [[1, 1, 1, 1]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1]],
    S: [[0, 1, 1], [1, 1, 0]],
    Z: [[1, 1, 0], [0, 1, 1]],
    J: [[1, 0, 0], [1, 1, 1]],
    L: [[0, 0, 1], [1, 1, 1]]
  });
  const rotateShape = (shape) => shape[0].map((_, i) => shape.map(row => row[i]).reverse());
  const shapeOf = (type, rot) => {
    let shape = TETROMINO[type] || TETROMINO.O;
    for (let i = 0; i < (rot % 4 + 4) % 4; i += 1) shape = rotateShape(shape);
    return shape;
  };
  const stackCell = (g, x, y) => {
    if (x < 0 || y < 0 || x >= g.stack.cols || y >= g.stack.rows) return '';
    return g.stack.grid[y * g.stack.cols + x] || '';
  };
  const stackCan = (g, type, rot, x, y) => {
    const shape = shapeOf(type, rot);
    for (let yy = 0; yy < shape.length; yy += 1) {
      for (let xx = 0; xx < shape[yy].length; xx += 1) {
        if (!shape[yy][xx]) continue;
        const gx = x + xx;
        const gy = y + yy;
        if (gx < 0 || gx >= g.stack.cols || gy >= g.stack.rows) return false;
        if (gy < 0) continue;
        if (stackCell(g, gx, gy)) return false;
      }
    }
    return true;
  };
  const stackDropY = (g, type, rot, x) => {
    let y = 0;
    while (stackCan(g, type, rot, x, y + 1)) y += 1;
    return y;
  };
  const startStack = (g, spec) => {
    const p = spec.params;
    const rng = makeRng(g.seed);
    const bag = [];
    while (bag.length < p.pieces + 2) {
      shuffle(Object.keys(TETROMINO), rng).forEach(t => bag.push(t));
    }
    g.stack = {
      cols: p.cols, rows: p.rows,
      grid: new Array(p.cols * p.rows).fill(''),
      bag,
      index: 0,
      lines: 0,
      targetLines: p.targetLines,
      piecesLeft: p.pieces
    };
    const type = bag[0];
    g.stack.current = { type, rot: 0, x: Math.max(0, Math.floor((p.cols - shapeOf(type, 0)[0].length) / 2)) };
    g.stack.next = bag[1];
    logLines(g, [L(spec.lang, `블록을 쌓아 ${p.targetLines}층을 완성하라.`, `Stack the blocks and complete ${p.targetLines} floors.`)]);
  };
  const stackSpawn = (g, spec) => {
    const s = g.stack;
    s.index += 1;
    const type = s.bag[s.index];
    if (!type) { finishStack(g, spec, 'lost'); return false; }
    s.current = { type, rot: 0, x: Math.max(0, Math.floor((s.cols - shapeOf(type, 0)[0].length) / 2)) };
    s.next = s.bag[s.index + 1] || '';
    if (!stackCan(g, type, 0, s.current.x, 0)) {
      finishStack(g, spec, 'lost');
      return false;
    }
    return true;
  };
  const clearStackLines = (g) => {
    const s = g.stack;
    const kept = [];
    let cleared = 0;
    for (let y = 0; y < s.rows; y += 1) {
      const row = s.grid.slice(y * s.cols, (y + 1) * s.cols);
      if (row.every(v => Boolean(v))) { cleared += 1; continue; }
      kept.push(row);
    }
    while (kept.length < s.rows) kept.unshift(new Array(s.cols).fill(''));
    s.grid = kept.flat();
    s.lines += cleared;
    return cleared;
  };
  const finishStack = (g, spec, forced) => {
    const s = g.stack;
    if (s.lines >= s.targetLines) {
      g.status = 'won';
      logLines(g, [L(spec.lang, `${s.lines}층이 완성됐다. 구조물이 무게를 견딘다.`, `${s.lines} floors complete. The structure holds.`)]);
    } else if (forced === 'lost' || s.lines < Math.ceil(s.targetLines * 0.6)) {
      g.status = 'lost';
      logLines(g, [L(spec.lang, '블록이 더 이상 놓이지 않는다. 공사가 멈춘다.', 'No more blocks can be placed. The work stops.')]);
    } else {
      g.status = 'partial';
      logLines(g, [L(spec.lang, '거의 다 쌓았지만 마지막 층이 비어 있다.', 'Almost there, but the last floor is missing.')]);
    }
    finishGame(g, spec);
  };
  const stackAct = (g, spec, action) => {
    const s = g.stack;
    if (!s || !s.current) return false;
    if (action === 'left') {
      if (stackCan(g, s.current.type, s.current.rot, s.current.x - 1, 0)) s.current.x -= 1;
      return true;
    }
    if (action === 'right') {
      if (stackCan(g, s.current.type, s.current.rot, s.current.x + 1, 0)) s.current.x += 1;
      return true;
    }
    if (action === 'rotate') {
      const nextRot = (s.current.rot + 1) % 4;
      if (stackCan(g, s.current.type, nextRot, s.current.x, 0)) s.current.rot = nextRot;
      return true;
    }
    if (action === 'drop') {
      const y = stackDropY(g, s.current.type, s.current.rot, s.current.x);
      if (!stackCan(g, s.current.type, s.current.rot, s.current.x, y)) {
        finishStack(g, spec, 'lost');
        return true;
      }
      const shape = shapeOf(s.current.type, s.current.rot);
      for (let yy = 0; yy < shape.length; yy += 1) {
        for (let xx = 0; xx < shape[yy].length; xx += 1) {
          if (!shape[yy][xx]) continue;
          const gx = s.current.x + xx;
          const gy = y + yy;
          if (gy >= 0 && gy < s.rows && gx >= 0 && gx < s.cols) s.grid[gy * s.cols + gx] = s.current.type;
        }
      }
      const cleared = clearStackLines(g);
      s.piecesLeft -= 1;
      g.turn += 1;
      if (cleared > 0) logLines(g, [L(spec.lang, `${cleared}층이 완성됐다.`, `${cleared} floor(s) completed.`)]);
      if (s.lines >= s.targetLines) { finishStack(g, spec, 'won'); return true; }
      if (s.piecesLeft <= 0) { finishStack(g, spec, 'lost'); return true; }
      stackSpawn(g, spec);
      if (g.status === 'playing' && cleared === 0) logLines(g, [L(spec.lang, `남은 조각 ${s.piecesLeft}. 다음 조각: ${s.current.type}`, `${s.piecesLeft} pieces left. Next: ${s.current.type}`)]);
      return true;
    }
    return false;
  };

  // ── Parley ──
  const PARLEY_STANCE = Object.freeze({
    guarded: { icon: '🛡️', ko: '경계', en: 'guarded' },
    wary: { icon: '👀', ko: '눈치', en: 'wary' },
    angry: { icon: '🔥', ko: '격앙', en: 'angry' },
    curious: { icon: '💭', ko: '호기심', en: 'curious' }
  });
  const PARLEY_EFFECT = Object.freeze({
    guarded: { observe: 18, empathy: 6, logic: 4, pressure: -10 },
    wary: { empathy: 16, logic: 10, observe: 6, pressure: -6 },
    angry: { empathy: 20, observe: 8, logic: -4, pressure: -14 },
    curious: { logic: 18, empathy: 8, pressure: 4, observe: 4 }
  });
  const startParley = (g, spec) => {
    const p = spec.params;
    const hero = spec.cast.find(c => c.side === 'hero') || spec.cast[0];
    const npc = spec.cast.find(c => c.side === 'npc') || spec.cast.find(c => c.side === 'foe') || spec.cast.find(c => c !== hero);
    g.player = { name: hero.displayName || hero.name };
    g.npc = { name: npc?.displayName || npc?.name || L(spec.lang, '상대', 'the opponent'), resolve: p.resolve, maxResolve: p.resolve, stance: 'guarded' };
    g.patience = p.rounds;
    g.maxPatience = p.rounds;
    g.effect = p.effect;
    g.round = 1;
    g.lastAction = '';
    g.repeat = 0;
    logLines(g, [
      L(spec.lang, `${g.npc.name}와의 대화가 시작된다. 상대는 ${PARLEY_STANCE.guarded.ko} 상태다.`, `The conversation with ${g.npc.name} begins. They are ${PARLEY_STANCE.guarded.en}.`)
    ]);
  };
  const parleyAct = (g, spec, action) => {
    if (!['logic', 'empathy', 'pressure', 'observe'].includes(action)) return false;
    const npc = g.npc;
    const table = PARLEY_EFFECT[npc.stance] || PARLEY_EFFECT.guarded;
    let effect = Number(table[action] || 0);
    if (g.lastAction === action) {
      g.repeat += 1;
      effect = Math.round(effect * (g.repeat >= 2 ? 0.45 : 0.65));
    } else {
      g.repeat = 0;
    }
    let delta = effect >= 0 ? Math.round(effect * (g.effect / 16)) : effect;
    if (delta === 0) delta = 1;
    npc.resolve = clamp(npc.resolve - delta, 0, npc.maxResolve);
    const actionLabel = {
      logic: L(spec.lang, '설득', 'logic'),
      empathy: L(spec.lang, '공감', 'empathy'),
      pressure: L(spec.lang, '압박', 'pressure'),
      observe: L(spec.lang, '관찰', 'observe')
    }[action];
    if (delta > 0) {
      logLines(g, [L(spec.lang, `${actionLabel}이 통했다. ${npc.name}의 경계가 ${delta}만큼 풀린다.`, `${actionLabel} lands. ${npc.name}'s guard loosens by ${delta}.`)]);
    } else {
      logLines(g, [L(spec.lang, `${actionLabel}은 역효과다. ${npc.name}의 경계가 더 굳는다.`, `${actionLabel} backfires. ${npc.name} hardens.`)]);
    }
    // Stance shifts with the approach taken.
    const r = nextRand(g);
    if (action === 'empathy') npc.stance = r < 0.55 ? 'wary' : 'curious';
    else if (action === 'logic') npc.stance = r < 0.65 ? 'curious' : 'angry';
    else if (action === 'pressure') npc.stance = 'angry';
    else npc.stance = r < 0.5 ? 'guarded' : 'wary';
    g.lastAction = action;
    g.patience -= 1;
    if (npc.resolve <= 0) {
      g.status = 'won';
      logLines(g, [L(spec.lang, `${npc.name}가 마침내 고개를 끄덕인다.`, `${npc.name} finally nods.`)]);
      finishGame(g, spec);
      return true;
    }
    if (g.patience <= 0) {
      g.status = npc.resolve <= npc.maxResolve * 0.25 ? 'partial' : 'lost';
      logLines(g, [L(spec.lang, '대화의 여지가 닫힌다.', 'The conversation closes.')]);
      finishGame(g, spec);
      return true;
    }
    g.round += 1;
    g.turn += 1;
    logLines(g, [L(spec.lang, `${g.round}번째 말. ${npc.name}는 ${PARLEY_STANCE[npc.stance][spec.lang === 'ko' ? 'ko' : 'en']} 상태다.`, `Turn ${g.round}. ${npc.name} is ${PARLEY_STANCE[npc.stance].en}.`)]);
    return true;
  };

  // ── Lock ──
  const LOCK_GLYPHS = Object.freeze(['◆', '●', '▲', '■', '★', '✦']);
  const startLock = (g, spec) => {
    const p = spec.params;
    const rng = makeRng(g.seed);
    const pool = LOCK_GLYPHS.slice(0, p.symbols);
    const code = [];
    for (let i = 0; i < p.length; i += 1) code.push(Math.floor(rng() * pool.length));
    g.lock = {
      pool,
      length: p.length,
      attemptsLeft: p.attempts,
      attempts: p.attempts,
      code,
      guess: [],
      history: []
    };
    logLines(g, [L(spec.lang, `${p.length}개의 문양을 ${p.attempts}번 안에 맞춰라.`, `Match ${p.length} glyphs within ${p.attempts} attempts.`)]);
  };
  const lockAct = (g, spec, action, sym) => {
    const l = g.lock;
    if (!l) return false;
    if (action === 'pick') {
      const idx = Number(sym);
      if (!Number.isInteger(idx) || idx < 0 || idx >= l.pool.length) return false;
      if (l.guess.length >= l.length) l.guess[l.guess.length - 1] = idx;
      else l.guess.push(idx);
      return true;
    }
    if (action === 'back') { l.guess.pop(); return true; }
    if (action === 'clear') { l.guess = []; return true; }
    if (action === 'submit') {
      if (l.guess.length !== l.length) {
        logLines(g, [L(spec.lang, `${l.length}개의 문양을 모두 채워야 한다.`, `Fill all ${l.length} glyphs first.`)]);
        return true;
      }
      let exact = 0;
      let partial = 0;
      const used = new Array(l.length).fill(false);
      l.guess.forEach((v, i) => {
        if (v === l.code[i]) { exact += 1; used[i] = true; }
      });
      l.guess.forEach((v, i) => {
        if (v === l.code[i]) return;
        for (let j = 0; j < l.code.length; j += 1) {
          if (used[j] || l.code[j] !== v) continue;
          used[j] = true; partial += 1; break;
        }
      });
      l.history.push({ guess: l.guess.slice(), exact, partial });
      l.attemptsLeft -= 1;
      g.turn += 1;
      logLines(g, [L(spec.lang, `정확 ${exact} · 부분 ${partial}. 남은 시도 ${l.attemptsLeft}.`, `Exact ${exact} · partial ${partial}. ${l.attemptsLeft} attempts left.`)]);
      if (exact === l.length) {
        g.status = 'won';
        logLines(g, [L(spec.lang, '마지막 문양이 제자리에 들어가고, 봉인이 조용히 풀린다.', 'The final glyph clicks into place; the seal releases.')]);
        finishGame(g, spec);
        return true;
      }
      if (l.attemptsLeft <= 0) {
        const near = l.history.some(h => h.exact >= l.length - 1);
        g.status = near ? 'partial' : 'lost';
        logLines(g, [L(spec.lang, '장치가 잠기고, 문양의 빛이 꺼진다.', 'The mechanism locks and the glyphs go dark.')]);
        finishGame(g, spec);
        return true;
      }
      l.guess = [];
      return true;
    }
    return false;
  };

  // ── Shared finish ──
  const finishGame = (g, spec) => {
    const lang = spec.lang;
    g.finishedAt = Date.now();
    if (g.mode === 'duel') {
      const p = g.player;
      const f = g.foe;
      const hpRatio = p.hp / Math.max(1, p.maxHp);
      if (g.status === 'won') g.score = Math.round(60 + hpRatio * 30 + Math.max(0, 10 - (g.round - 1)));
      else if (g.status === 'partial') g.score = 38;
      else g.score = Math.round(Math.max(0, (1 - f.hp / Math.max(1, f.maxHp)) * 34));
      summary(g, [
        L(lang, `남은 체력 ${p.hp}/${p.maxHp}`, `HP ${p.hp}/${p.maxHp}`),
        L(lang, `${Math.max(1, g.round - 1)}번째 합에서 승부`, `Decided on exchange ${Math.max(1, g.round - 1)}`),
        L(lang, `상대 체력 ${f.hp}/${f.maxHp}`, `Opponent HP ${f.hp}/${f.maxHp}`)
      ]);
    } else if (g.mode === 'maze') {
      const used = g.maxMoves - g.movesLeft;
      const left = Math.max(0, g.movesLeft);
      if (g.status === 'won') g.score = Math.round(55 + (left / Math.max(1, g.maxMoves)) * 45);
      else if (g.status === 'partial') g.score = 36;
      else g.score = Math.round(Math.max(0, (g.visited.length / Math.max(1, g.maze.cols * g.maze.rows)) * 32));
      summary(g, [
        L(lang, `걸음 ${used}/${g.maxMoves}`, `Steps ${used}/${g.maxMoves}`),
        L(lang, `열쇠 ${g.keysHeld}/${g.keysTotal}`, `Keys ${g.keysHeld}/${g.keysTotal}`),
        L(lang, `출구까지 ${Math.abs(g.player.x - g.maze.exit.x) + Math.abs(g.player.y - g.maze.exit.y)}칸`, `${Math.abs(g.player.x - g.maze.exit.x) + Math.abs(g.player.y - g.maze.exit.y)} cells from the exit`)
      ]);
    } else if (g.mode === 'stealth') {
      const used = g.maxTurns - g.turnsLeft;
      if (g.status === 'won') g.score = Math.round(55 + (Math.max(0, g.turnsLeft) / Math.max(1, g.maxTurns)) * 45);
      else if (g.status === 'partial') g.score = 37;
      else g.score = Math.round(Math.max(0, 30 - used));
      summary(g, [
        L(lang, `사용한 시간 ${used}/${g.maxTurns}`, `Turns ${used}/${g.maxTurns}`),
        L(lang, `남은 교란 ${g.distractLeft}`, `Distractions left ${g.distractLeft}`),
        L(lang, `목표까지 ${Math.abs(g.player.x - g.room.goal.x) + Math.abs(g.player.y - g.room.goal.y)}칸`, `${Math.abs(g.player.x - g.room.goal.x) + Math.abs(g.player.y - g.room.goal.y)} cells from the goal`)
      ]);
    } else if (g.mode === 'stack') {
      const s = g.stack;
      if (g.status === 'won') g.score = Math.round(55 + Math.min(45, (s.lines / Math.max(1, s.targetLines)) * 45));
      else if (g.status === 'partial') g.score = 36;
      else g.score = Math.round(Math.min(55, (s.lines / Math.max(1, s.targetLines)) * 55));
      summary(g, [
        L(lang, `완성한 층 ${s.lines}/${s.targetLines}`, `Floors ${s.lines}/${s.targetLines}`),
        L(lang, `남은 조각 ${Math.max(0, s.piecesLeft)}`, `Pieces left ${Math.max(0, s.piecesLeft)}`)
      ]);
    } else if (g.mode === 'parley') {
      const done = g.npc.maxResolve - g.npc.resolve;
      const ratio = done / Math.max(1, g.npc.maxResolve);
      if (g.status === 'won') g.score = Math.round(55 + (g.patience / Math.max(1, g.maxPatience)) * 45);
      else if (g.status === 'partial') g.score = 38;
      else g.score = Math.round(Math.max(0, ratio * 35));
      summary(g, [
        L(lang, `설득 ${Math.round(ratio * 100)}%`, `Persuaded ${Math.round(ratio * 100)}%`),
        L(lang, `남은 여지 ${Math.max(0, g.patience)}/${g.maxPatience}`, `Patience ${Math.max(0, g.patience)}/${g.maxPatience}`)
      ]);
    } else if (g.mode === 'lock') {
      const l = g.lock;
      const best = l.history.reduce((m, h) => Math.max(m, h.exact), 0);
      if (g.status === 'won') g.score = Math.round(50 + (l.attemptsLeft / Math.max(1, l.attempts)) * 50);
      else if (g.status === 'partial') g.score = 39;
      else g.score = Math.round(Math.max(0, (best / Math.max(1, l.length)) * 38));
      summary(g, [
        L(lang, `남은 시도 ${Math.max(0, l.attemptsLeft)}/${l.attempts}`, `Attempts ${Math.max(0, l.attemptsLeft)}/${l.attempts}`),
        L(lang, `최고 일치 ${best}/${l.length}`, `Best match ${best}/${l.length}`)
      ]);
    }
    g.score = clamp(Math.round(g.score || 0), 0, 100);
    if (!g.summary.length) summary(g, [L(lang, '장면의 결과가 정해졌다.', 'The moment is decided.')]);
    g.turn = Math.max(0, Number(g.turn) || 0);
  };

  const createGame = (spec, seedInput) => {
    const g = baseGame(spec, seedInput);
    if (spec.mode === 'duel') startDuel(g, spec);
    else if (spec.mode === 'maze') startMaze(g, spec);
    else if (spec.mode === 'stealth') startStealth(g, spec);
    else if (spec.mode === 'stack') startStack(g, spec);
    else if (spec.mode === 'parley') startParley(g, spec);
    else if (spec.mode === 'lock') startLock(g, spec);
    else { g.status = 'lost'; finishGame(g, spec); }
    return g;
  };

  const applyAction = (game, spec, action, payload = {}) => {
    const g = cloneJson(game);
    if (!g || g.status !== 'playing') return { ok: false, game: g, reason: 'not_playing' };
    let ok = false;
    if (g.mode === 'duel') ok = duelAct(g, spec, String(action || ''));
    else if (g.mode === 'maze') ok = mazeMove(g, spec, String(payload.dir || action || ''));
    else if (g.mode === 'stealth') ok = stealthAct(g, spec, String(action || ''), String(payload.dir || ''));
    else if (g.mode === 'stack') ok = stackAct(g, spec, String(action || ''));
    else if (g.mode === 'parley') ok = parleyAct(g, spec, String(action || ''));
    else if (g.mode === 'lock') ok = lockAct(g, spec, String(action || ''), payload.sym);
    return { ok, game: g };
  };

  const verdictFrom = (game, spec, turnIdx = 0) => {
    if (!game || !spec) return null;
    const outcome = game.status === 'won' ? 'success' : (game.status === 'partial' ? 'partial' : 'failure');
    return {
      id: `v_${(hash32(`${game.id}|${game.status}|${game.score}|${Date.now()}`) >>> 0).toString(36)}`,
      gameId: game.id,
      specId: spec.id,
      at: Date.now(),
      mode: spec.mode,
      title: spec.title,
      scene: spec.scene,
      stakes: spec.stakes,
      goal: spec.goal,
      lang: spec.lang,
      outcome,
      score: clamp(Math.round(Number(game.score) || 0), 0, 100),
      outcomeText: spec.outcomes?.[outcome] || '',
      stats: ensureArray(game.summary).slice(0, 6),
      cast: ensureArray(spec.cast).map(c => c.name).slice(0, 6),
      turnIdx: Math.max(0, Number(turnIdx) || 0),
      consumed: false,
      approved: true,
      sent: false
    };
  };

  const verdictText = (v) => {
    if (!v) return '';
    const meta = MODE_META[v.mode] || MODE_META.duel;
    return [
      `[장면 결과] ${meta.label} · ${OUTCOME_LABEL[v.outcome] || v.outcome} (${v.score}/100)`,
      v.title || '',
      v.outcomeText || '',
      ensureArray(v.stats).length ? `- ${v.stats.join(' · ')}` : '',
      '',
      v.lang === 'ko'
        ? '이 결과를 반영해 이야기를 이어가되, 장면을 끝내지 말고 다음 행동을 기다리는 순간에서 멈춰 주세요.'
        : 'Continue from this result, but do not end the scene — stop on a live moment that waits for the player\'s next move.'
    ].filter(Boolean).join('\n');
  };

  const buildPromptBlock = (v) => {
    if (!v) return '';
    const result = String(v.outcome || '').toUpperCase();
    const stats = ensureArray(v.stats).join(' · ');
    return [
      '[Game Weaver — Scene Outcome Decided]',
      'A mini-game already decided the immediate, unresolved challenge of this scene. Treat the result below as canon.',
      `- Challenge: ${v.goal || v.title || ''}`,
      `- Stakes: ${v.stakes || ''}`,
      `- Result: ${result} (${v.score}/100)`,
      `- Concrete outcome: ${v.outcomeText || ''}`,
      stats ? `- Game details: ${stats}` : '',
      v.scene ? `- Scene reference: ${v.scene}` : '',
      '',
      'Write the immediate consequences of this result in the next response.',
      'Rules:',
      '1. Do NOT end the chat, write an epilogue, skip time, or close the scene. It must stay open for the player\'s next move.',
      '2. Do NOT decide the next major conflict or choose the player\'s next action for them.',
      '3. Never mention a mini-game, game mode, score, HP, turns, UI, or rules. Translate everything into in-world events.',
      '4. Do not contradict or soften the result. Failure is failure; success is success; partial success keeps a cost.',
      '5. If a failure would kill or permanently remove the player character, turn it into a severe but survivable setback instead. The story must continue.',
      '6. Keep the existing narration style, point of view, and language.'
    ].filter(line => line !== '').join('\n');
  };

  const paramSummary = (spec) => {
    if (!spec) return [];
    const p = spec.params || {};
    const lang = spec.lang || 'ko';
    switch (spec.mode) {
      case 'duel': return [
        L(lang, `체력 ${p.playerHp}`, `HP ${p.playerHp}`),
        L(lang, `공격 ${p.playerAtk}`, `ATK ${p.playerAtk}`),
        L(lang, `${p.rounds}합`, `${p.rounds} exchanges`)
      ];
      case 'maze': return [
        `${p.cols}×${p.rows}`,
        L(lang, `${p.moves}걸음`, `${p.moves} steps`),
        L(lang, `열쇠 ${p.keys}`, `${p.keys} key(s)`)
      ];
      case 'stealth': return [
        `${p.cols}×${p.rows}`,
        L(lang, `${p.turns}턴`, `${p.turns} turns`),
        L(lang, `경비 ${p.guards}`, `${p.guards} guard(s)`),
        L(lang, `레이저 ${p.lasers}`, `${p.lasers} laser(s)`)
      ];
      case 'stack': return [
        `${p.cols}×${p.rows}`,
        L(lang, `${p.pieces}조각`, `${p.pieces} pieces`),
        L(lang, `목표 ${p.targetLines}층`, `target ${p.targetLines} floors`)
      ];
      case 'parley': return [
        L(lang, `의지 ${p.resolve}`, `resolve ${p.resolve}`),
        L(lang, `${p.rounds}턴`, `${p.rounds} turns`)
      ];
      case 'lock': return [
        L(lang, `${p.length}칸`, `${p.length} slots`),
        L(lang, `${p.symbols}문양`, `${p.symbols} glyphs`),
        L(lang, `${p.attempts}회`, `${p.attempts} tries`)
      ];
      case 'adv': return [
        L(lang, '실시간 JEV 판정', 'real-time JEV'),
        L(lang, `${Object.keys(spec.jev?.actions || {}).length || 3}개 행동`, `${Object.keys(spec.jev?.actions || {}).length || 3} actions`),
        L(lang, `${p.maxTurns}턴`, `${p.maxTurns} turns`)
      ];
      default: return [];
    }
  };

  // ─────────────────────────────────────────────────────────────
  // Manifest & factory
  // ─────────────────────────────────────────────────────────────
  const manifest = {
    id: PLUGIN_ID,
    name: 'Game Weaver',
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '채팅의 현재 장면을 읽고, 그 장면에 맞는 미니게임과 실시간 ADV 대치를 즉석에서 설계합니다. LLM이 NPC 행동을 미리 짜고 JEV 판정 LLM이 실제 행동·대사를 실시간으로 고르며, 결과는 다음 응답의 장면 결과로 확정되지만 이야기는 끝나지 않습니다.',
    capabilities: ['memory:read', 'prompt:live', 'llm:aux', 'jev', 'storage:scoped', 'ui:slot'],
    permissions: [
      { id: 'db', label: 'DB 읽기', reason: '캐릭터·채팅·캐릭터 에셋 조회' },
      { id: 'sendChat', label: '채팅 전송', reason: '게임 결과를 반영한 다음 턴을 채팅으로 보내기' }
    ],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: '결과를 프롬프트에 반영', description: '게임 결과를 다음 응답의 장면 결과로 주입합니다.', section: '결과 연결' },
      { key: 'autoApply', type: 'boolean', defaultValue: true, label: '결과 자동 적용', description: '끄면 결과 카드에서 [결과 적용]을 눌러야 반영됩니다.', section: '결과 연결' },
      {
        key: 'difficultyBias', type: 'select', defaultValue: 'auto', label: '난이도', section: '게임',
        options: [
          { value: 'auto', label: '장면에 맞춤' },
          { value: 'easy', label: '쉽게' },
          { value: 'normal', label: '보통' },
          { value: 'hard', label: '어렵게' }
        ]
      },
      { key: 'showAssets', type: 'boolean', defaultValue: true, label: '캐릭터 에셋 사용', description: 'RisuAI의 기존 캐릭터 이미지·감정 이미지를 게임 말과 초상화로 사용합니다.', section: '게임' },
      { key: 'jevLlm', type: 'boolean', defaultValue: true, label: 'JEV 실시간 LLM 판정', description: 'LLM이 미리 짠 NPC 행동/규칙을 바탕으로, JEV LLM이 매 턴 실제 행동과 대사를 판정합니다. 끄면 규칙 기반으로만 진행합니다.', section: 'JEV' },
      {
        key: 'jevProfile', type: 'select', defaultValue: 'aux', label: 'JEV 판정 모델', section: 'JEV',
        options: [
          { value: 'aux', label: '보조 모델 (권장)' },
          { value: 'primary', label: '주 모델' }
        ]
      },
      { key: 'jevTimeoutMs', type: 'number', defaultValue: 9000, min: 4000, max: 20000, step: 1000, label: 'JEV 판정 제한 시간 (ms)', description: '시간 안에 LLM 판정이 오지 않으면 규칙 기반으로 자동 폴백합니다.', section: 'JEV' },
      { key: 'maxHistory', type: 'number', defaultValue: 12, min: 4, max: 40, step: 1, label: '기록 보관 수', section: '기록' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 32 }
  };

  const factory = (sdk) => {
    let stopped = false;
    let aiBusy = false;
    let advSession = null;
    let dockDispose = null;
    let keysInstalled = false;
    let catalogCache = null;
    let catalogAt = 0;
    const thumbCache = new Map();
    const thumbPending = new Map();
    const sceneCache = new Map();

    const settings = () => sdk.settings.getAll();
    const getDocSafe = () => {
      try { return getDoc(); } catch (_) { return null; }
    };

    const scopeKeyOf = async (ctx = {}) => {
      const unwrap = (value) => {
        if (value && typeof value === 'object') return value.scopeId || value.rawScopeId || value.scope?.scopeId || value.scope?.rawScopeId || '';
        return value;
      };
      const direct = typeof ctx === 'string'
        ? textOf(ctx)
        : textOf(unwrap(ctx?.scopeId) || unwrap(ctx?.scope) || unwrap(ctx));
      if (direct) return direct;
      try {
        const sc = await sdk.memory.getScope();
        return textOf(sc?.rawScopeId || sc?.scopeId) || 'global';
      } catch (_) {
        return 'global';
      }
    };

    const defaultState = () => ({
      v: 1,
      spec: null,
      game: null,
      verdict: null,
      history: [],
      selectedMode: 'auto',
      anchorTurnIdx: 0,
      lastSeenTurnIdx: 0,
      updatedAt: 0
    });

    const normalizeState = (raw) => {
      const st = isObj(raw) ? cloneJson(raw, defaultState()) : defaultState();
      const base = defaultState();
      const out = {
        ...base,
        ...st,
        history: ensureArray(st.history).filter(isObj).slice(0, 40),
        selectedMode: MODE_ORDER.includes(String(st.selectedMode)) ? String(st.selectedMode) : (String(st.selectedMode) === 'auto' ? 'auto' : 'auto')
      };
      if (!isObj(out.spec)) out.spec = null;
      if (!isObj(out.game)) out.game = null;
      if (!isObj(out.verdict)) out.verdict = null;
      return out;
    };

    const loadState = async (scopeId) => {
      const raw = await sdk.storage.getItem(STATE_KEY, scopeId).catch(() => null);
      return normalizeState(raw);
    };
    const saveState = async (scopeId, st) => {
      const next = { ...normalizeState(st), updatedAt: Date.now() };
      await sdk.storage.setItem(STATE_KEY, next, scopeId).catch(() => null);
      return next;
    };

    // ── Assets ──
    const IMAGE_EXT_RE = /^(?:png|jpe?g|webp|gif|avif)$/i;
    const normalizeAsset = (raw, sourceType) => {
      if (!raw) return null;
      const arr = Array.isArray(raw) ? raw : null;
      const obj = (!arr && typeof raw === 'object') ? raw : null;
      const name = textOf(obj ? (obj.name ?? obj.assetName ?? '') : (arr ? arr[0] : ''));
      const key = textOf(obj ? (obj.key ?? obj.path ?? '') : (arr ? arr[1] : (typeof raw === 'string' ? raw : '')));
      if (!key) return null;
      const displayName = name || (key.split(/[\\/]/).pop() || key);
      const extMatch = /\.([a-z0-9]{2,5})$/i.exec(displayName) || /\.([a-z0-9]{2,5})$/i.exec(key);
      const extension = (extMatch ? extMatch[1] : 'png').toLowerCase();
      if (!IMAGE_EXT_RE.test(extension)) return null;
      return {
        name: displayName,
        key,
        extension,
        sourceType: textOf(obj?.sourceType || sourceType || 'character')
      };
    };
    const collectAssets = async () => {
      const api = getHostApi();
      if (!api) return [];
      const out = [];
      const seen = new Set();
      const push = (raw, sourceType) => {
        const a = normalizeAsset(raw, sourceType);
        if (!a || seen.has(a.key)) return;
        seen.add(a.key);
        out.push(a);
      };
      try {
        const ci = typeof api.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex().catch(() => 0) : 0;
        const chi = typeof api.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex().catch(() => 0) : 0;
        const ch = typeof api.getCharacterFromIndex === 'function'
          ? await api.getCharacterFromIndex(ci).catch(() => null)
          : (typeof api.getCharacter === 'function' ? await api.getCharacter().catch(() => null) : null);
        const chatObj = typeof api.getChatFromIndex === 'function'
          ? await api.getChatFromIndex(ci, chi).catch(() => null)
          : (ch?.chats?.[chi] || null);
        if (ch) {
          ensureArray(ch.additionalAssets).forEach(a => push(a, 'character'));
          ensureArray(ch.emotionImages).forEach(a => push(a, 'character-emotion'));
          if (ch.image) push({ name: `${textOf(ch.name || 'portrait')}.png`, key: ch.image, sourceType: 'character-portrait' }, 'character-portrait');
        }
        const db = typeof api.getDatabase === 'function'
          ? await api.getDatabase(['personas', 'selectedPersona']).catch(() => null)
          : null;
        if (db && Array.isArray(db.personas)) {
          const bindId = textOf(chatObj?.bindedPersona || '');
          let active = bindId ? db.personas.find(p => p && textOf(p.id) === bindId) : null;
          if (!active) {
            const sel = Number(db.selectedPersona);
            if (Number.isInteger(sel) && sel >= 0) active = db.personas[sel] || null;
          }
          if (active?.icon) push({ name: `${textOf(active.name || 'persona')}.png`, key: active.icon, sourceType: 'risu-persona' }, 'risu-persona');
        }
      } catch (_) {}
      return out;
    };
    const getCatalog = async (force = false) => {
      const now = Date.now();
      if (!force && catalogCache && (now - catalogAt) < 15000) return catalogCache;
      catalogCache = await collectAssets();
      catalogAt = now;
      return catalogCache;
    };
    const normText = (s) => String(s || '').toLowerCase().replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const matchAsset = (name, catalog) => {
      const key = normText(name);
      if (!key) return null;
      const tokens = key.split(' ').filter(t => t.length >= 2);
      let best = null;
      let bestScore = 0;
      ensureArray(catalog).forEach((a) => {
        const hay = normText(a.name || a.key);
        let score = 0;
        if (hay.includes(key)) score += 6;
        tokens.forEach((t) => { if (hay.includes(t)) score += 2; });
        if (score > bestScore) { bestScore = score; best = a; }
      });
      return bestScore >= 2 ? best : null;
    };
    const bytesToBase64 = (u8) => {
      try {
        if (typeof btoa === 'function') {
          let s = '';
          for (let i = 0; i < u8.length; i += 1) s += String.fromCharCode(u8[i]);
          return btoa(s);
        }
        if (typeof Buffer !== 'undefined') return Buffer.from(u8).toString('base64');
      } catch (_) {}
      return '';
    };
    const shrinkDataUrl = async (dataUrl) => {
      if (!dataUrl || dataUrl.length < 140000) return dataUrl;
      try {
        const doc = getDocSafe();
        if (!doc || typeof Image !== 'function' || typeof doc.createElement !== 'function') return dataUrl.length > 700000 ? '' : dataUrl;
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('img'));
          el.src = dataUrl;
        });
        const scale = Math.min(1, 96 / Math.max(img.naturalWidth || 96, img.naturalHeight || 96));
        const w = Math.max(1, Math.round((img.naturalWidth || 96) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 96) * scale));
        const canvas = doc.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx2d = canvas.getContext?.('2d');
        if (!ctx2d) return dataUrl;
        ctx2d.drawImage(img, 0, 0, w, h);
        return canvas.toDataURL('image/webp', 0.82) || dataUrl;
      } catch (_) {
        return dataUrl.length > 700000 ? '' : dataUrl;
      }
    };
    const toImageDataUrl = async (raw, extension) => {
      const ext = String(extension || 'png').toLowerCase();
      const mime = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
      if (typeof raw === 'string') {
        const s = raw.trim();
        if (!s) return '';
        if (/^data:/i.test(s)) return shrinkDataUrl(s);
        return `data:${mime};base64,${s}`;
      }
      let u8 = null;
      try {
        if (raw instanceof Uint8Array) u8 = raw;
        else if (raw instanceof ArrayBuffer) u8 = new Uint8Array(raw);
        else if (ArrayBuffer.isView(raw)) u8 = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
        else if (Array.isArray(raw)) u8 = new Uint8Array(raw);
        else if (raw && raw.type === 'Buffer' && Array.isArray(raw.data)) u8 = new Uint8Array(raw.data);
      } catch (_) {}
      if (!u8 || !u8.length) return '';
      const b64 = bytesToBase64(u8);
      return b64 ? `data:${mime};base64,${b64}` : '';
    };
    const loadThumb = (asset) => {
      const key = textOf(asset?.key);
      if (!key || stopped) return Promise.resolve('');
      if (thumbCache.has(key)) return Promise.resolve(thumbCache.get(key));
      if (thumbPending.has(key)) return thumbPending.get(key);
      const job = (async () => {
        try {
          if (stopped) return '';
          if (/^data:/i.test(key)) {
            const direct = await toImageDataUrl(key, asset.extension || 'png');
            if (direct) thumbCache.set(key, direct);
            return direct;
          }
          const api = getHostApi();
          if (!api || typeof api.readImage !== 'function') return '';
          const stripped = key.replace(/^assets[\\/]/i, '');
          const base = key.split(/[\\/]/).pop() || '';
          const candidates = uniqueTexts([key, stripped, base], 4);
          for (const candidate of candidates) {
            const raw = await api.readImage(candidate).catch(() => null);
            if (!raw) continue;
            const url = await toImageDataUrl(raw, asset.extension || 'png');
            if (url) {
              if (thumbCache.size > 40) thumbCache.clear();
              thumbCache.set(key, url);
              return url;
            }
          }
        } catch (_) {}
        return '';
      })().finally(() => thumbPending.delete(key));
      thumbPending.set(key, job);
      return job;
    };
    const preloadThumbs = async (spec) => {
      const map = new Map();
      if (!spec || settings().showAssets === false) return map;
      const cast = ensureArray(spec.cast).filter(c => c.assetKey).slice(0, 4);
      if (!cast.length) return map;
      // Never let image decoding hold the game UI hostage; initials show first, portraits fill in on the next render.
      const work = (async () => {
        await Promise.all(cast.map(async (c) => {
          const url = await loadThumb({ key: c.assetKey, extension: c.assetExt || 'png', name: c.assetName || c.name });
          if (url) map.set(c.assetKey, url);
        }));
        return map;
      })();
      const timed = await Promise.race([
        work,
        new Promise(resolve => setTimeout(() => resolve(null), 450))
      ]);
      return timed || new Map();
    };
    const decorateSpecAssets = async (spec) => {
      if (!spec) return null;
      const out = cloneJson(spec);
      let catalog = [];
      try { catalog = await getCatalog(); } catch (_) {}
      const personaAsset = catalog.find(a => a.sourceType === 'risu-persona') || null;
      const portrait = catalog.find(a => a.sourceType === 'character-portrait') || null;
      out.cast = ensureArray(out.cast).map((c) => {
        let asset = matchAsset(c.name, catalog);
        if (c.side === 'hero') asset = asset || personaAsset || null;
        if (!asset && out.charName && normText(c.name) === normText(out.charName)) asset = portrait;
        // Never persist an inline data URL as a cast key; it would bloat per-chat storage.
        const key = asset?.key && String(asset.key).length <= 400 ? String(asset.key) : '';
        return {
          ...c,
          assetKey: key,
          assetName: asset?.name || '',
          assetExt: asset?.extension || 'png'
        };
      });
      return out;
    };

    // ── Chat / scene reading ──
    const plainChatText = (s) => String(s || '')
      .replace(/<((?:[a-z0-9_-]+[-_])?(?:thinking|think|statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar))\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/<[a-zA-Z][a-zA-Z0-9:_-]*(?:\s+[^<>]*)?$/g, ' ')
      .replace(/\{\{[^}]{0,80}\}\}/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();

    const readScene = async (scopeId, opts = {}) => {
      const cached = sceneCache.get(scopeId);
      if (!opts.force && cached && (Date.now() - cached.at) < 5000) return cached.data;
      const out = { text: '', recent: [], lastAssistant: '', cast: [], charName: '', personaName: '', lastTurnIdx: 0 };
      const names = [];
      try {
        const api = getHostApi();
        if (api) {
          const ci = typeof api.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex().catch(() => 0) : 0;
          const chi = typeof api.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex().catch(() => 0) : 0;
          const ch = typeof api.getCharacterFromIndex === 'function'
            ? await api.getCharacterFromIndex(ci).catch(() => null)
            : (typeof api.getCharacter === 'function' ? await api.getCharacter().catch(() => null) : null);
          const chat = typeof api.getChatFromIndex === 'function'
            ? await api.getChatFromIndex(ci, chi).catch(() => null)
            : (ch?.chats?.[chi] || null);
          out.charName = textOf(ch?.name || '');
          if (out.charName) names.push(out.charName);
          const msgs = ensureArray(chat?.message).slice(-10);
          msgs.forEach((m, i) => {
            const role = String(m?.role || 'char') === 'user' ? 'user' : 'char';
            const full = plainChatText(m?.data ?? m?.content ?? '');
            if (!full) return;
            const name = textOf(m?.name || (role === 'user' ? '{{user}}' : out.charName));
            if (name && !/^(user|assistant|system|\{\{user\}\})$/i.test(name)) names.push(name);
            const clipped = i === msgs.length - 1 ? full.slice(-1600) : full.slice(0, 320);
            out.recent.push({ role, name, text: clipped });
            if (role === 'char') out.lastAssistant = full;
          });
          if (out.recent.length) {
            out.text = out.recent.map(r => `[${r.name || r.role}] ${r.text}`).join('\n');
          }
          const db = typeof api.getDatabase === 'function'
            ? await api.getDatabase(['personas', 'selectedPersona']).catch(() => null)
            : null;
          if (db && Array.isArray(db.personas)) {
            const bindId = textOf(chat?.bindedPersona || '');
            let active = bindId ? db.personas.find(p => p && textOf(p.id) === bindId) : null;
            if (!active) {
              const sel = Number(db.selectedPersona);
              if (Number.isInteger(sel) && sel >= 0) active = db.personas[sel] || null;
            }
            out.personaName = textOf(active?.name || '');
            if (out.personaName) names.push(out.personaName);
          }
        }
      } catch (_) {}
      try {
        const snap = await sdk.memory.getSnapshot({ scopeId, turnLimit: 2, episodeLimit: 1 }).catch(() => null);
        const turns = ensureArray(snap?.activeTurns);
        if (turns.length) {
          out.lastTurnIdx = Math.max(...turns.map(t => Number(t.turnIdx || 0)));
          const lines = turns.map(t => textOf(t?.packet?.s || t?.summary || '')).filter(Boolean);
          if (lines.length) out.text = `${out.text}\n[기억] ${lines.join(' / ')}`;
        }
        if (snap?.lastSceneHead?.s) out.text = `${out.text}\n[장면] ${textOf(snap.lastSceneHead.s)}`;
      } catch (_) {}
      // Hero first (persona / {{user}}), then the chat character, then other speakers.
      const ordered = [];
      ordered.push(out.personaName || '{{user}}');
      if (out.charName) ordered.push(out.charName);
      names.forEach((n) => {
        const name = textOf(n);
        if (!name || name === out.charName || name === out.personaName) return;
        ordered.push(name);
      });
      out.cast = sanitizeCastList(uniqueTexts(ordered, 12), 12);
      sceneCache.set(scopeId, { at: Date.now(), data: out });
      if (sceneCache.size > 12) {
        const first = sceneCache.keys().next().value;
        if (first !== undefined) sceneCache.delete(first);
      }
      return out;
    };

    const currentTurnIdx = async (scopeId) => {
      try {
        const snap = await sdk.memory.getSnapshot({ scopeId, turnLimit: 1, includeEpisodes: false }).catch(() => null);
        const t = ensureArray(snap?.activeTurns)[0];
        return Math.max(0, Number(t?.turnIdx || 0));
      } catch (_) {
        return 0;
      }
    };

    // ── AI design ──
    const buildSpecWithAI = async (scopeId, modePref) => {
      const scene = await readScene(scopeId, { force: true });
      const lang = detectLang(scene.text);
      const castLines = scene.cast.slice(0, 8).map(n => `- ${n}`).join('\n') || '- {{user}}';
      const sys = [
        'You are LIBRA Game Weaver, a scene-to-mini-game designer for interactive fiction.',
        'Read the recent story and design ONE deterministic, playable mini-game that decides the immediate unresolved challenge of the current scene.',
        'Choose the mode that best matches what the player is about to attempt, not the whole plot.',
        'Modes:',
        '- duel: direct physical, weapon, or magical confrontation decided blow by blow.',
        '- maze: navigating a labyrinth, escape route, collapsed building, or sealed space.',
        '- stealth: infiltration, theft, tailing, or moving past guards without being seen. Touching a laser wall or entering a sightline fails instantly.',
        '- stack: building, repairing, or stacking a structure under pressure.',
        '- parley: persuasion, negotiation, interrogation, apology, confession, or a battle of words.',
        '- lock: deciphering a seal, code, mechanism, riddle, or ritual.',
        '- adv: a real-time ADV face-off where the player reads NPC telegraphs and answers with QTE, mashing, timing, or dice. This mode REQUIRES a complete JEV plan.',
        'Return STRICT JSON only. No markdown, no commentary.',
        'Schema:',
        '{"mode":"duel|maze|stealth|stack|parley|lock|adv","title":"short title in the story language","scene":"one-line summary of the immediate moment","stakes":"what this decides","goal":"what the player must do","risk":"what failure costs","difficulty":1,"cast":[{"name":"exact name from the story","side":"hero|ally|foe|npc","role":"one-line role"}],"params":{},"jev":null,"outcomes":{"success":"concrete success in 1-2 sentences","partial":"concrete partial success with a cost","failure":"concrete failure"}}',
        'Use exact character names from the story whenever possible. Write title, scene, stakes, goal, risk, roles, and outcomes in the language of the story.',
        'params is optional; when present use only the listed fields: duel{playerHp,playerAtk,foeHp,foeAtk,rounds,talkable}; maze{cols,rows,keys,moves}; stealth{cols,rows,turns,guards,lasers,distract}; stack{pieces,targetLines}; parley{resolve,rounds,effect}; lock{symbols,length,attempts}; adv{maxTurns}.',
        'JEV plan (required when mode="adv"; optional otherwise). The LLM only pre-authors NPC behavior; the deterministic JEV engine selects actions and resolves outcomes in real time.',
        '{"jev":{"npc":{"name":"exact NPC name","hp":80,"tags":["duelist"]},"player":{"name":"exact hero name","hp":100},"intro":{"speaker":"NPC","text":"opening line"},"actions":{"slash":{"label":"short action name","telegraph":"what the player sees just before it lands","motion":"lunge","emotion":"angry","game":{"type":"arrow","keys":3,"timeMs":2800},"win":{"damage":30,"text":"what happens on success"},"lose":{"damage":20,"text":"what happens on failure"}}},"rules":[{"if":"npcHpRatio <= 0.3","next":"slash","line":"line shown on this action"},{"if":"playerLastWin == true","next":"slash"},{"default":"random","pool":["slash"]}],"maxTurns":8}}',
        'Write 3-5 JEV actions and 3-6 rules. Rules are first-match from specific to general, with a final default. Conditions may use npcHp, npcHpRatio, playerHp, playerHpRatio, turn, playerLastWin, lastPlayerAction, stance, flag("name"), stat("name"), has("tag"), &&, ||, !, and comparisons. Game types: mash{target,timeMs}, arrow{keys,timeMs}, timing{window,timeMs}, dice{dc,modifier}, choice{options}. Motions: still,lunge,knockback,dodge_left,dodge_right,close_up,shake,guard,strike,retreat. Emotions: normal,calm,angry,smirk,grit,surprised,hurt,worried,confident.',
        'The NPC actions must fit the scene and the NPC. The player must be able to win through real interaction, but failure must cost something concrete. Do not write the final outcome as already decided; JEV decides it during play.',
        'The game must decide only this immediate moment. The story must remain open for the player\'s next action.'
      ].join('\n');
      const user = [
        `[Story language] ${lang}`,
        `[Mode preference] ${modePref && modePref !== 'auto' ? modePref : 'auto (choose the best fit)'}`,
        `[Cast candidates]\n${castLines}`,
        `[Recent scene]\n${scene.text.slice(-6000) || '(no chat text yet)'}`,
        scene.lastAssistant ? `[Latest reply ending]\n${scene.lastAssistant.slice(-1200)}` : ''
      ].filter(Boolean).join('\n\n');
      let raw = '';
      try {
        const res = await sdk.llm.call(sys, user, {
          title: '장면 게임 설계',
          label: 'game-weaver:spec',
          preferAux: true,
          maxTokens: 3600,
          timeoutMs: 30000,
          stripThinkingTags: true
        });
        raw = typeof res === 'string' ? res : String(res?.text || res?.content || '');
      } catch (_) {}
      const parsed = raw ? parseSalvageJson(raw) : null;
      const cfg = settings();
      const spec = normalizeSpec(parsed, {
        text: scene.text,
        cast: scene.cast,
        charName: scene.charName,
        modePreference: modePref,
        difficultyBias: cfg.difficultyBias,
        source: parsed ? 'ai' : 'heuristic',
        reason: parsed ? '' : 'AI 설계를 쓰지 못해 장면 신호로 게임을 만들었습니다.'
      });
      spec.aiAttempted = true;
      spec.aiUsed = Boolean(parsed);
      return { spec, scene };
    };

    const heuristicSpec = async (scopeId, modePref) => {
      const scene = await readScene(scopeId, { force: true });
      const cfg = settings();
      const spec = normalizeSpec(null, {
        text: scene.text,
        cast: scene.cast,
        charName: scene.charName,
        modePreference: modePref,
        difficultyBias: cfg.difficultyBias,
        source: 'heuristic'
      });
      return { spec, scene };
    };

    // ── Chat delivery ──
    const deliverVerdict = async (st, scopeId) => {
      const host = getHostApi();
      if (!host || typeof host.sendChat !== 'function') return { ok: false, reason: 'unsupported' };
      let granted = true;
      try {
        if (typeof host.requestPluginPermission === 'function') granted = await host.requestPluginPermission('sendChat');
      } catch (_) { granted = false; }
      if (!granted) return { ok: false, reason: 'denied' };
      const v = st.verdict;
      if (!v) return { ok: false, reason: 'no_verdict' };
      // Always leave a visible result in the chat. This also keeps the game meaningful when LIBRA is not connected.
      const text = verdictText(v);
      const wasApproved = v.approved;
      // Approve before sending so the live prompt block is ready when the message reaches the model.
      v.approved = true;
      v.consumed = false;
      await saveState(scopeId, st);
      try {
        await host.sendChat(text);
        v.sent = true;
        await saveState(scopeId, st);
        try { await sdk.ui.closeApp(); } catch (_) {}
        return { ok: true };
      } catch (err) {
        v.approved = wasApproved;
        await saveState(scopeId, st);
        return { ok: false, reason: 'error', error: String(err?.message || err) };
      }
    };

    const copyText = async (text) => {
      try {
        const cb = globalThis?.navigator?.clipboard;
        if (cb && typeof cb.writeText === 'function') {
          await cb.writeText(String(text || ''));
          return true;
        }
      } catch (_) {}
      return false;
    };

    // ── Rendering helpers ──
    const uiName = (person) => textOf(person?.displayName || person?.name || '?');
    const avatarHtml = (person, thumbs, size = 40) => {
      const name = uiName(person);
      const url = person?.assetKey ? thumbs.get(person.assetKey) : '';
      if (url) {
        return `<img class="gw-av" style="width:${size}px;height:${size}px" src="${esc(url)}" alt="${esc(name)}">`;
      }
      const hue = hash32(person?.name || name) % 360;
      const initial = (person?.name === '{{user}}' || /^user$/i.test(person?.name || '')) ? '나' : (name.slice(0, 1) || '?');
      return `<span class="gw-av-fallback" style="width:${size}px;height:${size}px;background:hsl(${hue} 45% 62%)">${esc(initial)}</span>`;
    };
    const personChip = (person, thumbs) => {
      const role = person.role ? `<span class="gw-person-role">${esc(person.role)}</span>` : '';
      return `<div class="gw-person" title="${esc(uiName(person))}">${avatarHtml(person, thumbs, 34)}<span style="min-width:0"><span class="gw-person-name">${esc(uiName(person))}</span>${role ? `<br>${role}` : ''}</span></div>`;
    };
    const modeButton = (mode, st, det) => {
      const meta = MODE_META[mode];
      const active = st.selectedMode === mode;
      const rec = det?.mode === mode ? '<span class="gw-chip hot">추천</span>' : '';
      return `<button type="button" class="gw-mode${active ? ' is-on' : ''}" data-ext-action="gw-pick-mode" data-mode="${esc(mode)}">
        <span class="gw-mode-top">${meta.icon} ${esc(meta.label)} ${rec}</span>
        <span class="gw-mode-desc">${esc(meta.blurb)}</span>
        <span class="gw-mode-when">${esc(meta.when)}</span>
      </button>`;
    };
    const chipsHtml = (items) => ensureArray(items).filter(Boolean).length
      ? `<div class="gw-chips">${items.filter(Boolean).map(x => `<span class="gw-chip">${esc(x)}</span>`).join('')}</div>`
      : '';
    const companionsHtml = (spec, thumbs) => {
      const list = ensureArray(spec.cast).filter(c => c.side !== 'hero' && c.assetKey).slice(0, 4);
      if (!list.length) return '';
      return `<div class="gw-chips" style="justify-content:center;margin-top:9px">${list.map(c => `<span class="gw-chip">${avatarHtml(c, thumbs, 20)} ${esc(c.name)}</span>`).join('')}</div>`;
    };

    const renderSetup = (st, scene, det) => {
      const snippet = strOr(scene.lastAssistant || scene.recent.map(r => r.text).join(' '), 280);
      const cast = scene.cast.map(n => ({ name: n, displayName: n === '{{user}}' ? '나' : n, side: 'npc', role: '' }));
      const castChips = cast.length ? `<div class="gw-chips">${cast.slice(0, 8).map(n => `<span class="gw-chip">${esc(uiName(n))}</span>`).join('')}</div>` : '';
      return `
        <div class="gw-wrap">
          <div class="gw-card">
            <h4>지금 장면</h4>
            ${snippet ? `<p class="gw-quote">${esc(snippet)}</p>` : '<p class="gw-muted">아직 읽을 대화가 없습니다. 채팅을 몇 턴 진행하면 장면에 맞는 게임을 만들 수 있습니다.</p>'}
            ${castChips}
          </div>
          <div class="gw-card">
            <h4>이 장면에 맞는 게임</h4>
            <p class="gw-muted">${esc(det.reason)}</p>
            <div class="gw-modes">
              <button type="button" class="gw-mode${st.selectedMode === 'auto' ? ' is-on' : ''}" data-ext-action="gw-pick-mode" data-mode="auto">
                <span class="gw-mode-top">✦ 자동 선택</span>
                <span class="gw-mode-desc">장면의 신호를 읽어 가장 맞는 모드를 고릅니다.</span>
                <span class="gw-mode-when">추천: ${MODE_META[det.mode].icon} ${esc(MODE_META[det.mode].label)}</span>
              </button>
              ${MODE_ORDER.map(m => modeButton(m, st, det)).join('')}
            </div>
            <div class="gw-btns">
              <button type="button" class="ext-app-btn primary" data-ext-action="gw-build">이 장면으로 게임 만들기</button>
              <button type="button" class="ext-app-btn" data-ext-action="gw-ai-build">✦ AI 설계 (시간 걸림)</button>
            </div>
            <p class="gw-muted" style="margin:9px 0 0">빠르게 시작하려면 <b>이 장면으로 게임 만들기</b>를 누르세요. AI 설계는 모델 응답을 기다리므로 수십 초 걸릴 수 있습니다. AI 연결이 없어도 장면 신호만으로 게임을 만듭니다.</p>
          </div>
        </div>`;
    };

    const renderBriefing = (st, thumbs) => {
      const spec = st.spec;
      const meta = MODE_META[spec.mode] || MODE_META.duel;
      const people = ensureArray(spec.cast).map(c => personChip(c, thumbs)).join('');
      return `
        <div class="gw-wrap">
          <div class="gw-card">
            <div class="gw-title-mode">
              <span class="gw-modepill">${meta.icon} ${esc(meta.label)}</span>
              <span class="gw-chip">${spec.source === 'ai' ? 'AI 설계' : '장면 신호 설계'}</span>
              <span class="gw-chip">난이도 ${spec.difficulty}/5</span>
            </div>
            <h3 style="margin:9px 0 6px;font-size:var(--lb-fs-xl)">${esc(spec.title)}</h3>
            <p class="gw-muted" style="margin:0">${esc(spec.scene)}</p>
            <div class="gw-chips">${paramSummary(spec).map(x => `<span class="gw-chip hot">${esc(x)}</span>`).join('')}</div>
          </div>
          <div class="gw-card">
            <h4>판돈</h4>
            <p class="gw-muted">${esc(spec.stakes)}</p>
            <h4 style="margin-top:10px">목표</h4>
            <p class="gw-quote">${esc(spec.goal)}</p>
            <h4 style="margin-top:10px">실패하면</h4>
            <p class="gw-muted">${esc(spec.risk)}</p>
            ${people ? `<h4 style="margin-top:12px">등장인물</h4><div class="gw-people">${people}</div>` : ''}
          </div>
          ${spec.mode === 'adv' ? '<p class="gw-muted">NPC의 행동은 LLM이 미리 설계하고, 실제 선택·판정은 LIBRA <b>JEV</b>가 실시간으로 처리합니다. 시작하려면 LIBRA 본체 연결이 필요합니다.</p>' : ''}
          <div class="gw-btns">
            <button type="button" class="ext-app-btn primary" data-ext-action="gw-start">${spec.mode === 'adv' ? '실시간 대치 시작' : '게임 시작'}</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-ai-build">✦ AI로 다시 설계</button>
            <button type="button" class="ext-app-btn danger" data-ext-action="gw-discard" data-ext-confirm="이 설계를 버리고 장면 선택으로 돌아갈까요?" data-ext-confirm-label="버리기">설계 버리기</button>
          </div>
        </div>`;
    };

    const hpBar = (cur, max, cls = '') => {
      const pct = Math.round(clamp((Number(cur) || 0) / Math.max(1, Number(max) || 1), 0, 1) * 100);
      return `<div class="gw-bar ${cls}"><i style="width:${pct}%"></i></div>`;
    };

    const renderDuel = (g, spec, thumbs, st) => {
      const hero = ensureArray(spec.cast).find(c => c.side === 'hero') || spec.cast[0] || { name: g.player.name };
      const foe = ensureArray(spec.cast).find(c => c.name === g.foe.name) || { name: g.foe.name };
      return `
        <div class="gw-card">
          <div class="gw-heroline" style="justify-content:space-between">
            <div class="gw-person" style="border:0;background:transparent;padding:0">${avatarHtml(hero, thumbs, 48)}<span><span class="gw-person-name">${esc(g.player.name)}</span><br><span class="gw-person-role">${g.player.hp}/${g.player.maxHp} · 집중 ${g.player.focus}</span></span></div>
            <span class="gw-chip">${g.round}/${g.maxRounds} 합</span>
            <div class="gw-person" style="border:0;background:transparent;padding:0">${avatarHtml(foe, thumbs, 48)}<span><span class="gw-person-name">${esc(g.foe.name)}</span><br><span class="gw-person-role">${g.foe.hp}/${g.foe.maxHp}</span></span></div>
          </div>
          ${hpBar(g.player.hp, g.player.maxHp)}
          ${hpBar(g.foe.hp, g.foe.maxHp, 'foe')}
          <div class="gw-intent">${MODE_META.duel.icon} 상대의 다음 움직임: <b>${esc(intentLabel(g.foe.intent, spec.lang))}</b></div>
          <div class="gw-btns">
            <button type="button" class="ext-app-btn primary" data-ext-action="gw-act" data-do="strike">공격</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="guard">방어</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="focus">집중</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="feint">교란</button>
            ${g.talkable ? '<button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="talk">말로 흔들기</button>' : ''}
          </div>
        </div>`;
    };

    const renderMazeBoard = (g, spec, thumbs) => {
      const m = g.maze;
      const hero = ensureArray(spec.cast).find(c => c.side === 'hero') || spec.cast[0] || { name: g.player.name };
      const heroUrl = hero.assetKey ? thumbs.get(hero.assetKey) : '';
      const heroToken = heroUrl ? `<span class="gw-token"><img src="${esc(heroUrl)}" alt=""></span>` : `<span class="gw-token"><b>${esc((uiName(hero) || '?').slice(0, 1))}</b></span>`;
      const visited = new Set(g.visited);
      const keySet = new Set(m.keyCells.filter(k => !k.taken).map(k => cellKey(k.x, k.y)));
      let cellsHtml = '';
      for (let y = 0; y < m.rows; y += 1) {
        for (let x = 0; x < m.cols; x += 1) {
          const i = y * m.cols + x;
          const walls = m.cells[i];
          const cls = ['gw-mcell'];
          if (walls & 1) cls.push('w-n');
          if (walls & 2) cls.push('w-e');
          if (walls & 4) cls.push('w-s');
          if (walls & 8) cls.push('w-w');
          const k = cellKey(x, y);
          const isVisible = visited.has(k) || (Math.abs(x - g.player.x) + Math.abs(y - g.player.y) <= 1) || (x === m.exit.x && y === m.exit.y);
          if (!isVisible) cls.push('fog');
          if (visited.has(k)) cls.push('visited');
          if (x === m.exit.x && y === m.exit.y) cls.push('goal');
          if (keySet.has(k)) cls.push('key');
          let inner = '';
          if (x === g.player.x && y === g.player.y) inner = heroToken;
          else if (x === m.exit.x && y === m.exit.y) inner = '<span class="gw-memo">' + (g.keysHeld >= g.keysTotal ? '🚪' : '🔒') + '</span>';
          else if (keySet.has(k)) inner = '<span class="gw-memo">🔑</span>';
          cellsHtml += `<div class="${cls.join(' ')}">${inner}</div>`;
        }
      }
      return `
        <div class="gw-card">
          <div class="gw-statrow"><span>미로 ${m.cols}×${m.rows}</span><span>열쇠 <b>${g.keysHeld}/${g.keysTotal}</b></span><span>남은 걸음 <b>${g.movesLeft}</b></span></div>
          <div class="gw-boardwrap"><div class="gw-maze" style="--gw-cols:${m.cols}">${cellsHtml}</div></div>
          <div class="gw-pad">
            <button type="button" class="ext-app-btn up" data-ext-action="gw-act" data-move="up" title="위 (↑)">↑</button>
            <button type="button" class="ext-app-btn left" data-ext-action="gw-act" data-move="left" title="왼쪽 (←)">←</button>
            <button type="button" class="ext-app-btn down" data-ext-action="gw-act" data-move="down" title="아래 (↓)">↓</button>
            <button type="button" class="ext-app-btn right" data-ext-action="gw-act" data-move="right" title="오른쪽 (→)">→</button>
          </div>
          <p class="gw-muted" style="text-align:center;margin:7px 0 0">방향키 또는 WASD로도 움직일 수 있습니다.</p>
          ${companionsHtml(spec, thumbs)}
        </div>`;
    };

    const renderStealthBoard = (g, spec, thumbs) => {
      const room = g.room;
      const hero = ensureArray(spec.cast).find(c => c.side === 'hero') || spec.cast[0] || { name: g.player.name };
      const heroUrl = hero.assetKey ? thumbs.get(hero.assetKey) : '';
      const heroToken = heroUrl ? `<span class="gw-token"><img src="${esc(heroUrl)}" alt=""></span>` : `<span class="gw-token"><b>${esc((uiName(hero) || '?').slice(0, 1))}</b></span>`;
      const walls = new Set(room.walls);
      const lasers = new Set(room.lasers);
      const vision = new Set();
      ensureArray(room.guards).forEach((guard) => guardVision(guard).forEach(c => vision.add(cellKey(c.x, c.y))));
      let cellsHtml = '';
      for (let y = 0; y < room.rows; y += 1) {
        for (let x = 0; x < room.cols; x += 1) {
          const k = cellKey(x, y);
          const cls = ['gw-mcell'];
          if (walls.has(k)) cls.push('visited');
          if (lasers.has(k)) cls.push('laser');
          if (vision.has(k)) cls.push('vision');
          if (x === room.goal.x && y === room.goal.y) cls.push('goal');
          let inner = '';
          if (walls.has(k)) inner = '<span class="gw-memo" style="color:#3c4560">▦</span>';
          else if (lasers.has(k)) inner = '<span class="gw-memo">⚡</span>';
          else if (x === room.goal.x && y === room.goal.y) inner = '<span class="gw-memo">💎</span>';
          const guard = room.guards.find(gd => gd.x === x && gd.y === y);
          if (guard) {
            const arrow = guard.dx > 0 ? '→' : guard.dx < 0 ? '←' : guard.dy > 0 ? '↓' : '↑';
            inner += `<span class="gw-guard" title="경비">🛡️${arrow}</span>`;
          }
          if (x === g.player.x && y === g.player.y) inner += heroToken;
          cellsHtml += `<div class="${cls.join(' ')}">${inner}</div>`;
        }
      }
      return `
        <div class="gw-card">
          <div class="gw-statrow"><span>경비 ${room.guards.length}</span><span>남은 시간 <b>${g.turnsLeft}</b></span><span>교란 <b>${g.distractLeft}</b></span></div>
          <div class="gw-boardwrap"><div class="gw-maze" style="--gw-cols:${room.cols}">${cellsHtml}</div></div>
          <div class="gw-pad">
            <button type="button" class="ext-app-btn up" data-ext-action="gw-act" data-move="up">↑</button>
            <button type="button" class="ext-app-btn left" data-ext-action="gw-act" data-move="left">←</button>
            <button type="button" class="ext-app-btn down" data-ext-action="gw-act" data-move="down">↓</button>
            <button type="button" class="ext-app-btn right" data-ext-action="gw-act" data-move="right">→</button>
          </div>
          <div class="gw-btns" style="justify-content:center">
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="wait">기다리기</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="distract" ${g.distractLeft <= 0 ? 'disabled' : ''}>교란 (${g.distractLeft})</button>
          </div>
          <p class="gw-muted" style="text-align:center;margin:7px 0 0">붉은 ⚡ 레이저 벽에 닿으면 즉시 실패합니다. 경비의 시야(노란 칸)도 피하세요.</p>
          ${companionsHtml(spec, thumbs)}
        </div>`;
    };

    const renderStackBoard = (g, spec, thumbs) => {
      const s = g.stack;
      const shown = new Set();
      const ghostY = s.current ? stackDropY(g, s.current.type, s.current.rot, s.current.x) : 0;
      const ghostCells = new Set();
      if (s.current) {
        const shape = shapeOf(s.current.type, s.current.rot);
        for (let yy = 0; yy < shape.length; yy += 1) {
          for (let xx = 0; xx < shape[yy].length; xx += 1) {
            if (shape[yy][xx]) ghostCells.add(cellKey(s.current.x + xx, ghostY + yy));
          }
        }
      }
      let board = '';
      for (let y = 0; y < s.rows; y += 1) {
        for (let x = 0; x < s.cols; x += 1) {
          const v = s.grid[y * s.cols + x];
          const cls = ['gw-tcell'];
          if (v) cls.push(v);
          else if (ghostCells.has(cellKey(x, y))) cls.push('ghost');
          board += `<div class="${cls.join(' ')}"></div>`;
        }
      }
      void shown;
      const nextShape = s.next ? shapeOf(s.next, 0) : null;
      let nextHtml = '';
      if (nextShape) {
        for (let y = 0; y < 2; y += 1) {
          for (let x = 0; x < 4; x += 1) {
            const on = nextShape[y]?.[x];
            nextHtml += `<div class="gw-tcell ${on ? s.next : ''}"></div>`;
          }
        }
      }
      return `
        <div class="gw-card">
          <div class="gw-stackboard">
            <div class="gw-tetris">${board}</div>
            <div class="gw-side">
              <div class="gw-statrow"><span>완성한 층</span><span><b>${s.lines}/${s.targetLines}</b></span></div>
              ${hpBar(s.lines, s.targetLines)}
              <div class="gw-statrow"><span>남은 조각</span><span><b>${Math.max(0, s.piecesLeft)}</b></span></div>
              <div class="gw-muted" style="margin-top:10px">지금 조각: ${esc(s.current?.type || '-')}</div>
              <div class="gw-muted" style="margin-top:3px">다음 조각: ${esc(s.next || '-')}</div>
              <div class="gw-nextgrid">${nextHtml}</div>
            </div>
          </div>
          <div class="gw-btns" style="justify-content:center">
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="left">←</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="rotate">↻ 회전</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="right">→</button>
            <button type="button" class="ext-app-btn primary" data-ext-action="gw-act" data-do="drop">⤓ 놓기</button>
          </div>
          <p class="gw-muted" style="text-align:center;margin:7px 0 0">방향키로 이동·회전, Space로 놓기. 고스트 위치를 보고 쌓으세요.</p>
          ${companionsHtml(spec, thumbs)}
        </div>`;
    };

    const renderParley = (g, spec, thumbs) => {
      const hero = ensureArray(spec.cast).find(c => c.side === 'hero') || spec.cast[0] || { name: g.player.name };
      const npcCast = ensureArray(spec.cast).find(c => c.name === g.npc.name) || { name: g.npc.name };
      const stance = PARLEY_STANCE[g.npc.stance] || PARLEY_STANCE.guarded;
      const pct = Math.round((g.npc.resolve / Math.max(1, g.npc.maxResolve)) * 100);
      return `
        <div class="gw-card">
          <div class="gw-heroline" style="justify-content:space-between">
            <div class="gw-person" style="border:0;background:transparent;padding:0">${avatarHtml(hero, thumbs, 48)}<span><span class="gw-person-name">${esc(g.player.name)}</span><br><span class="gw-person-role">설득하는 쪽</span></span></div>
            <span class="gw-chip">${g.round}/${g.maxPatience} 말</span>
            <div class="gw-person" style="border:0;background:transparent;padding:0">${avatarHtml(npcCast, thumbs, 48)}<span><span class="gw-person-name">${esc(g.npc.name)}</span><br><span class="gw-person-role">${stance.icon} ${esc(spec.lang === 'ko' ? stance.ko : stance.en)}</span></span></div>
          </div>
          <div class="gw-statrow"><span>남은 경계</span><span><b>${g.npc.resolve}/${g.npc.maxResolve}</b></span></div>
          ${hpBar(g.npc.resolve, g.npc.maxResolve, 'resolve')}
          <div class="gw-statrow"><span>대화의 여지</span><span><b>${Math.max(0, g.patience)}</b></span></div>
          <div class="gw-btns">
            <button type="button" class="ext-app-btn primary" data-ext-action="gw-act" data-do="logic">설득</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="empathy">공감</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="pressure">압박</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="observe">관찰</button>
          </div>
          <p class="gw-muted" style="margin:8px 0 0">상대의 태도에 맞는 말이 크게 통합니다. 같은 말을 반복하면 효과가 줄어듭니다. (${pct}%)</p>
        </div>`;
    };

    const renderLock = (g, spec) => {
      const l = g.lock;
      const slots = [];
      for (let i = 0; i < l.length; i += 1) {
        const v = l.guess[i];
        slots.push(`<div class="gw-slot${v !== undefined ? ' filled' : ''}">${v !== undefined ? esc(l.pool[v]) : '·'}</div>`);
      }
      const palette = l.pool.map((sym, i) => `<button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="pick" data-sym="${i}" title="문양 ${i + 1}">${esc(sym)}</button>`).join('');
      const history = l.history.slice(-6).reverse().map((h) => {
        const pegs = [];
        for (let i = 0; i < h.exact; i += 1) pegs.push('<span class="gw-peg exact"></span>');
        for (let i = 0; i < h.partial; i += 1) pegs.push('<span class="gw-peg partial"></span>');
        for (let i = 0; i < l.length - h.exact - h.partial; i += 1) pegs.push('<span class="gw-peg none"></span>');
        return `<div class="gw-lockrow"><span>${h.guess.map(i => esc(l.pool[i])).join(' ')}</span><span style="flex:1"></span>${pegs.join('')}</div>`;
      }).join('');
      return `
        <div class="gw-card">
          <div class="gw-statrow"><span>${l.length}칸 · ${l.pool.length}문양</span><span>남은 시도 <b>${l.attemptsLeft}/${l.attempts}</b></span></div>
          <div class="gw-slots">${slots.join('')}</div>
          <div class="gw-palette">${palette}</div>
          <div class="gw-btns" style="justify-content:center">
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="back">⌫ 지우기</button>
            <button type="button" class="ext-app-btn" data-ext-action="gw-act" data-do="clear">전체 비우기</button>
            <button type="button" class="ext-app-btn primary" data-ext-action="gw-act" data-do="submit">확인</button>
          </div>
          ${history ? `<div class="gw-lockhist">${history}</div>` : ''}
          <p class="gw-muted" style="margin:8px 0 0">초록 = 자리와 문양 모두 맞음 · 노랑 = 문양만 맞음</p>
        </div>`;
    };

    const renderGame = (st, thumbs) => {
      const g = st.game;
      const spec = st.spec;
      const meta = MODE_META[g.mode] || MODE_META.duel;
      let board = '';
      if (g.mode === 'duel') board = renderDuel(g, spec, thumbs, st);
      else if (g.mode === 'maze') board = renderMazeBoard(g, spec, thumbs);
      else if (g.mode === 'stealth') board = renderStealthBoard(g, spec, thumbs);
      else if (g.mode === 'stack') board = renderStackBoard(g, spec, thumbs);
      else if (g.mode === 'parley') board = renderParley(g, spec, thumbs);
      else if (g.mode === 'lock') board = renderLock(g, spec);
      const logHtml = ensureArray(g.log).slice(-8).reverse().map(l => `<p>${esc(l)}</p>`).join('');
      return `
        <div class="gw-wrap">
          <div class="gw-title-mode">
            <span class="gw-modepill">${meta.icon} ${esc(meta.label)}</span>
            <span class="gw-chip">${esc(spec.title)}</span>
          </div>
          <p class="gw-muted" style="margin:0 2px 2px">목표: ${esc(spec.goal)}</p>
          ${spec.risk ? `<p class="gw-muted" style="margin:0 2px 8px">실패하면: ${esc(spec.risk)}</p>` : ''}
          ${board}
          ${logHtml ? `<div class="gw-card"><h4>진행 기록</h4><div class="gw-log">${logHtml}</div></div>` : ''}
          <div class="gw-btns">
            <button type="button" class="ext-app-btn danger" data-ext-action="gw-abandon" data-ext-confirm="이 게임을 포기하고 패배로 처리할까요? 이야기는 계속됩니다." data-ext-confirm-label="포기">포기</button>
          </div>
        </div>`;
    };

    const renderConnectionNotice = (connected) => connected ? '' : `
      <div class="gw-card gw-warn">
        <h4>LIBRA 본체와 연결되지 않았습니다</h4>
        <p class="gw-muted">게임은 로컬로 플레이할 수 있지만, <b>결과 자동 주입 · AI 설계 · 장기기억 연결</b>은 LIBRA 본체 연결이 필요합니다.</p>
        <p class="gw-muted">RisuAI 설정 메뉴에서 <b>LIBRA World Manager</b>를 열고, <b>확장 → 외부 확장 연결(서드파티 IPC 허용)</b>에서 <b>libra_game_weaver</b>를 허용하거나, 코어를 최신 로컬 파일로 교체하세요. 연결 후 앱 상단의 <b>새로고침</b>을 누르면 이 배지가 사라집니다.</p>
        <p class="gw-muted">미연결 상태에서도 아래 <b>채팅에 결과 남기고 이어가기</b>를 누르면 결과가 채팅에 눈에 보이게 남고, AI가 그 내용을 바탕으로 이어서 씁니다.</p>
      </div>`;

    const renderResult = (st, connected) => {
      const v = st.verdict;
      if (!v) return '';
      const meta = MODE_META[v.mode] || MODE_META.duel;
      const canSend = typeof getHostApi()?.sendChat === 'function';
      const injectionOn = connected && settings().enabled !== false;
      const statusText = !connected
        ? 'LIBRA 미연결: [채팅에 결과 남기고 이어가기]를 누르면 결과가 채팅에 남고, AI가 그 내용을 바탕으로 이어서 씁니다.'
        : (!injectionOn
          ? '프롬프트 반영이 꺼져 있습니다. ⚙ 설정에서 [결과를 프롬프트에 반영]을 켜야 다음 응답에 적용됩니다.'
          : (v.consumed ? '이 결과는 이미 다음 응답에 반영되었습니다.' : (v.approved ? '이 결과는 다음 응답에 자동으로 반영됩니다. 채팅으로 돌아가 이어서 행동해도 됩니다.' : '결과를 적용하면 다음 응답에 반영됩니다.')));
      return `
        <div class="gw-wrap">
          <div class="gw-card gw-result ${esc(v.outcome)}">
            <div class="gw-result-top">
              <span class="gw-outcome">${meta.icon} ${esc(OUTCOME_LABEL[v.outcome] || v.outcome)}</span>
              <span class="gw-score">${v.score}<small>/100</small></span>
            </div>
            <h3 style="margin:8px 0 5px;font-size:var(--lb-fs-lg)">${esc(v.title)}</h3>
            <p class="gw-quote">${esc(v.outcomeText || '')}</p>
            <div class="gw-chips">${ensureArray(v.stats).map(x => `<span class="gw-chip">${esc(x)}</span>`).join('')}</div>
            <p class="gw-muted" style="margin:10px 0 0">${statusText}</p>
            <details class="gw-preview">
              <summary>채팅에 남길 결과 문구 미리 보기</summary>
              <pre>${esc(verdictText(v))}</pre>
            </details>
            <div class="gw-btns">
              ${connected && !v.approved ? '<button type="button" class="ext-app-btn primary" data-ext-action="gw-approve">결과 적용</button>' : ''}
              ${canSend ? `<button type="button" class="ext-app-btn primary" data-ext-action="gw-send">${connected ? '채팅으로 이어가기' : '채팅에 결과 남기고 이어가기'}</button>` : ''}
              <button type="button" class="ext-app-btn" data-ext-action="gw-copy">결과 복사</button>
              ${st.spec ? '<button type="button" class="ext-app-btn" data-ext-action="gw-again">같은 설계로 다시</button>' : ''}
              <button type="button" class="ext-app-btn danger" data-ext-action="gw-reset" data-ext-confirm="이 결과를 버리고 새 장면으로 돌아갈까요? 기록에는 남습니다." data-ext-confirm-label="새 장면">새 장면</button>
            </div>
          </div>
          <div class="gw-card">
            <h4>이야기는 계속됩니다</h4>
            <p class="gw-muted">게임은 지금 장면의 향방만 정했습니다. 이야기를 끝내거나 다음 사건을 미리 정하지 않습니다. [채팅으로 이어가기] 또는 다음 행동 입력으로 AI가 이 결과를 전제로 이어서 씁니다.</p>
          </div>
        </div>`;
    };

    const renderPlayTab = (st, scene, det, thumbs, connected) => {
      const notice = renderConnectionNotice(connected);
      if (st.verdict && (!st.game || st.game.status !== 'playing')) return `<style>${GW_CSS}</style>${notice}${renderResult(st, connected)}`;
      if (st.game && st.game.status === 'playing') return `<style>${GW_CSS}</style>${notice}${renderGame(st, thumbs)}`;
      if (st.spec) return `<style>${GW_CSS}</style>${notice}${renderBriefing(st, thumbs)}`;
      return `<style>${GW_CSS}</style>${notice}${renderSetup(st, scene, det)}`;
    };

    const renderModesTab = (st, det) => `
      <style>${GW_CSS}</style>
      <div class="gw-wrap">
        <div class="gw-card">
          <h4>장면에 맞는 게임을 고르세요</h4>
          <p class="gw-muted">자동 선택은 최근 대화의 행동·위험·대화 신호를 읽습니다. 모드를 직접 고르면 그 형식으로 장면을 설계합니다.</p>
        </div>
        <div class="gw-modes">
          <button type="button" class="gw-mode${st.selectedMode === 'auto' ? ' is-on' : ''}" data-ext-action="gw-pick-mode" data-mode="auto">
            <span class="gw-mode-top">✦ 자동 선택</span>
            <span class="gw-mode-desc">지금 장면에 가장 맞는 모드를 고릅니다.</span>
            <span class="gw-mode-when">현재 추천: ${MODE_META[det.mode].icon} ${esc(MODE_META[det.mode].label)}</span>
          </button>
          ${MODE_ORDER.map(m => modeButton(m, st, det)).join('')}
        </div>
        <div class="gw-btns">
          <button type="button" class="ext-app-btn primary" data-ext-action="gw-build">선택한 모드로 게임 만들기</button>
          <button type="button" class="ext-app-btn" data-ext-action="gw-ai-build">✦ AI로 장면에 맞춰 설계</button>
        </div>
      </div>`;

    const renderHistoryTab = (st) => {
      const rows = st.history.slice(0, 40).map((h, idx) => {
        const meta = MODE_META[h.mode] || MODE_META.duel;
        const when = h.at ? new Date(h.at) : null;
        const stamp = when ? `${when.getMonth() + 1}/${when.getDate()} ${pad2(when.getHours())}:${pad2(when.getMinutes())}` : '';
        return `<div class="gw-hrow">
          <span class="gw-modepill" style="background:var(--lb-line2);color:var(--lb-text)">${meta.icon} ${esc(OUTCOME_LABEL[h.outcome] || h.outcome)}</span>
          <span class="gw-grow"><b>${esc(h.title || meta.label)}</b><br><span class="gw-hmeta">${esc(meta.label)} · ${h.score}/100 · ${esc(stamp)}${h.turnIdx ? ` · ${h.turnIdx}턴` : ''}</span></span>
          <button type="button" class="ext-app-btn" data-ext-action="gw-copy-history" data-idx="${idx}">복사</button>
          <button type="button" class="ext-app-btn" data-ext-action="gw-reapply" data-idx="${idx}">다시 적용</button>
        </div>`;
      }).join('');
      return `
        <style>${GW_CSS}</style>
        <div class="gw-wrap">
          <div class="gw-card">
            <h4>장면 결과 기록</h4>
            <p class="gw-muted">게임이 정한 결과만 남습니다. [다시 적용]하면 그 결과를 지금 응답에 다시 연결합니다.</p>
            ${rows ? `<div class="gw-history" style="margin-top:10px">${rows}</div>` : '<p class="gw-muted" style="margin-top:10px">아직 기록이 없습니다.</p>'}
          </div>
          ${st.history.length ? '<div class="gw-btns"><button type="button" class="ext-app-btn danger" data-ext-action="gw-clear-history" data-ext-confirm="장면 결과 기록을 모두 지울까요?" data-ext-confirm-label="모두 지우기">기록 모두 지우기</button></div>' : ''}
        </div>`;
    };

    // ── Keyboard shortcuts ──
    const onKeyDown = (ev) => {
      try {
        if (!ev || ev.defaultPrevented || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const t = ev.target;
        const tag = String(t?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || t?.isContentEditable) return;
        const doc = getDocSafe();
        if (!doc?.querySelector) return;
        if (doc.querySelector('.libra-ext-app-overlay .ext-app-confirm.is-on')) return;
        const act = (sel) => {
          const btn = doc.querySelector(sel);
          if (!btn) return false;
          ev.preventDefault();
          btn.click();
          return true;
        };
        const key = String(ev.key || '');
        const moveMap = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', w: 'up', d: 'right', s: 'down', a: 'left', W: 'up', D: 'right', S: 'down', A: 'left' };
        if (moveMap[key] && doc.querySelector('[data-ext-action="gw-act"][data-move="' + moveMap[key] + '"]')) {
          act('[data-ext-action="gw-act"][data-move="' + moveMap[key] + '"]');
          return;
        }
        if (doc.querySelector('[data-ext-action="gw-act"][data-do="strike"]')) {
          const duelMap = { '1': 'strike', '2': 'guard', '3': 'focus', '4': 'feint', '5': 'talk' };
          if (duelMap[key]) { act('[data-ext-action="gw-act"][data-do="' + duelMap[key] + '"]'); return; }
        }
        if (doc.querySelector('[data-ext-action="gw-act"][data-do="drop"]')) {
          if (key === ' ' || key === 'Enter') { act('[data-ext-action="gw-act"][data-do="drop"]'); return; }
          if (key === 'ArrowUp' || key === 'x' || key === 'X') { act('[data-ext-action="gw-act"][data-do="rotate"]'); return; }
          if (key === 'ArrowLeft' || key === 'a' || key === 'A') { act('[data-ext-action="gw-act"][data-do="left"]'); return; }
          if (key === 'ArrowRight' || key === 'd' || key === 'D') { act('[data-ext-action="gw-act"][data-do="right"]'); return; }
        }
      } catch (_) {}
    };
    const installKeys = () => {
      if (keysInstalled) return;
      const doc = getDocSafe();
      if (!doc?.addEventListener) return;
      keysInstalled = true;
      try { doc.addEventListener('keydown', onKeyDown, false); } catch (_) { keysInstalled = false; }
    };
    const removeKeys = () => {
      if (!keysInstalled) return;
      const doc = getDocSafe();
      try { doc?.removeEventListener?.('keydown', onKeyDown, false); } catch (_) {}
      keysInstalled = false;
    };

    // ── App ──
    const appRender = async (ctx = {}) => {
      installKeys();
      const scopeId = await scopeKeyOf(ctx);
      const st = await loadState(scopeId);
      const hasRun = Boolean(st.spec || st.game || st.verdict);
      // Once a game exists, the play/result/briefing views do not need a chat snapshot on every action.
      const scene = hasRun
        ? { text: '', recent: [], lastAssistant: '', cast: ensureArray(st.spec?.cast).map(c => c.name), charName: st.spec?.charName || '', lastTurnIdx: 0 }
        : await readScene(scopeId);
      const det = hasRun
        ? { mode: (st.verdict && st.verdict.mode) || (st.spec && st.spec.mode) || 'duel', reason: '', scores: {}, matched: [] }
        : analyzeSceneText(scene.text, { cast: scene.cast, override: st.selectedMode });
      const thumbs = await preloadThumbs(st.spec);
      const cfg = settings();
      const connected = sdk.isConnected();
      const meta = (st.verdict && MODE_META[st.verdict.mode]) || (st.spec && MODE_META[st.spec.mode]) || MODE_META[det.mode];
      const badges = [
        st.verdict
          ? `${meta.icon} ${OUTCOME_LABEL[st.verdict.outcome] || '결과'} ${Number(st.verdict.score) || 0}/100`
          : (st.game && st.game.status === 'playing'
            ? `${meta.icon} ${meta.short} 진행 중`
            : (st.spec ? `${meta.icon} ${meta.short} 설계됨` : `${meta.icon} 추천: ${meta.short}`)),
        connected
          ? (cfg.enabled === false ? '결과 주입 꺼짐' : '결과 주입 켜짐')
          : 'LIBRA 미연결 · 자동 주입 불가',
        scene.charName || st.spec?.charName || ''
      ].filter(Boolean);
      const headerActions = [
        { action: 'gw-ai-build', label: connected ? '✦ AI 설계' : '✦ AI 설계 (연결 필요)', title: connected ? '최근 장면을 읽고 AI로 게임을 설계합니다.' : 'LIBRA 본체에 연결한 뒤 사용할 수 있습니다.', confirm: (st.spec || st.verdict || (st.game && st.game.status === 'playing')) ? '현재 설계·결과를 버리고 새로 설계할까요?' : '', confirmLabel: '새로 설계' },
        { action: 'gw-reset', label: '초기화', danger: true, confirm: '이 채팅의 현재 게임·설계·결과를 지울까요? 기록은 남습니다.', confirmLabel: '지우기' }
      ];
      return {
        title: 'Game Weaver',
        headerBadges: badges,
        headerActions,
        tabs: [
          { id: 'play', label: '장면 게임', html: renderPlayTab(st, scene, det, thumbs, connected) },
          { id: 'modes', label: '모드', html: renderModesTab(st, det) },
          { id: 'history', label: st.history.length ? `기록 (${st.history.length})` : '기록', html: renderHistoryTab(st) }
        ],
        footerHtml: '<span>게임 결과는 다음 응답에 <b>한 번</b> 반영되고, 이야기를 끝내지 않습니다.</span>'
      };
    };

    const buildAndStore = async (scopeId, mode, useAI) => {
      const cfg = settings();
      const pref = MODE_ORDER.includes(mode) ? mode : 'auto';
      let built;
      if (useAI) {
        built = await buildSpecWithAI(scopeId, pref);
      } else {
        built = await heuristicSpec(scopeId, pref);
      }
      const st = await loadState(scopeId);
      st.spec = await decorateSpecAssets(built.spec);
      st.game = null;
      st.verdict = null;
      st.anchorTurnIdx = built.scene.lastTurnIdx || st.lastSeenTurnIdx || await currentTurnIdx(scopeId);
      await saveState(scopeId, st);
      return { st, scene: built.scene, spec: built.spec };
    };

    const startStoredGame = async (scopeId) => {
      const st = await loadState(scopeId);
      if (!st.spec) return { ok: false, reason: 'no_spec' };
      if (st.spec.mode === 'adv') return { ok: false, reason: 'adv_requires_overlay' };
      st.anchorTurnIdx = st.anchorTurnIdx || st.lastSeenTurnIdx || await currentTurnIdx(scopeId);
      st.game = createGame(st.spec);
      st.verdict = null;
      await saveState(scopeId, st);
      return { ok: true, game: st.game };
    };

    const actStoredGame = async (scopeId, action, payload) => {
      const st = await loadState(scopeId);
      if (!st.game || !st.spec) return { ok: false, reason: 'no_game' };
      if (st.game.status !== 'playing') return { ok: false, reason: 'finished' };
      const res = applyAction(st.game, st.spec, action, payload);
      if (!res.ok) return { ok: false, reason: 'bad_action' };
      st.game = res.game;
      if (st.game.status !== 'playing') {
        const verdict = verdictFrom(st.game, st.spec, st.anchorTurnIdx);
        const cfg = settings();
        verdict.approved = cfg.autoApply !== false;
        st.verdict = verdict;
        const maxHistory = Math.max(4, Number(cfg.maxHistory) || 12);
        st.history = [verdict, ...ensureArray(st.history)].slice(0, maxHistory);
        sceneCache.delete(scopeId);
      }
      await saveState(scopeId, st);
      return { ok: true, game: st.game, verdict: st.verdict };
    };

    // ── JEV real-time ADV scene ──────────────────────────────────
    const advStats = (result, lang) => {
      const s = result?.stats || {};
      const fmt = (n, d = 0) => (Number.isFinite(Number(n)) ? Math.round(Number(n)) : d);
      return [
        L(lang, `남은 체력 ${fmt(s.playerHp, 0)}/${fmt(s.playerMaxHp, 100)}`, `HP ${fmt(s.playerHp, 0)}/${fmt(s.playerMaxHp, 100)}`),
        L(lang, `상대 체력 ${fmt(s.npcHp, 0)}/${fmt(s.npcMaxHp, 100)}`, `Opponent HP ${fmt(s.npcHp, 0)}/${fmt(s.npcMaxHp, 100)}`),
        L(lang, `${fmt(s.wins, 0)}승 ${fmt(s.losses, 0)}패`, `${fmt(s.wins, 0)} wins / ${fmt(s.losses, 0)} losses`),
        L(lang, `${fmt(s.turn, 0)}/${fmt(s.maxTurns, 8)}턴`, `${fmt(s.turn, 0)}/${fmt(s.maxTurns, 8)} turns`)
      ];
    };
    const advClearTimers = (s) => {
      if (!s) return;
      if (s.gameTimer) { clearInterval(s.gameTimer); s.gameTimer = null; }
      for (const id of s.timers) clearTimeout(id);
      s.timers.clear();
    };
    const advLater = (s, ms, fn) => {
      if (!s?.active) return null;
      const id = setTimeout(() => {
        s.timers.delete(id);
        if (s.active) { try { fn(); } catch (err) { advFail(s, String(err?.message || err)); } }
      }, Math.max(0, ms));
      s.timers.add(id);
      return id;
    };
    const advHpPct = (cur, max) => Math.max(0, Math.min(100, (Number(cur) || 0) / Math.max(1, Number(max) || 1) * 100));
    const advIcon = (dir) => ({ up: '↑', right: '→', down: '↓', left: '←' }[dir] || '·');
    const advMiniHtml = (s) => {
      const game = s.game || {};
      const phase = s.gamePhase;
      if (phase === 'judging') {
        return `<h4>🧠 JEV 판정</h4><p>NPC의 다음 수를 실시간 LLM으로 고르는 중…</p><p class="gwadv-hint">잠시만 기다려 주세요.</p>`;
      }
      if (phase === 'telegraph') {
        return `<h4>${esc(s.action?.label || '')}</h4><p>${esc(s.telegraph || '')}</p><p class="gwadv-hint">예고를 읽으세요…</p>`;
      }
      if (phase === 'mash') {
        const left = Math.max(0, Math.min(100, (s.timeLeft / Math.max(1, game.timeMs)) * 100));
        return `<h4>🔥 연타</h4><p>게이지가 목표(${Math.round(game.target || 65)})를 넘도록 클릭·스페이스</p>
          <div class="gwadv-timer"><i data-gwadv-timer style="width:${left}%"></i></div>
          <div class="gwadv-gauge"><i data-gwadv-gauge style="width:${Math.max(0, Math.min(100, s.gauge || 0))}%"></i></div>
          <button type="button" class="gwadv-btn primary" data-gwadv-action="mash">연타!</button>`;
      }
      if (phase === 'arrow') {
        const seq = ensureArray(s.arrowSeq);
        return `<h4>⚡ 방향키</h4><p>순서대로 입력하세요. 틀리면 즉시 실패합니다.</p>
          <div class="gwadv-timer"><i data-gwadv-timer style="width:${Math.max(0, Math.min(100, (s.timeLeft / Math.max(1, game.timeMs)) * 100))}%"></i></div>
          <div class="gwadv-arrows">${seq.map((dir, i) => `<div class="gwadv-arrow${i < s.arrowIdx ? ' done' : i === s.arrowIdx ? ' current' : ''}">${advIcon(dir)}</div>`).join('')}</div>`;
      }
      if (phase === 'timing') {
        const win = Math.max(0.06, Math.min(0.5, Number(game.window) || 0.2));
        const width = win * 100;
        const left = 50 - width / 2;
        return `<h4>🎯 타이밍</h4><p>노란 표시가 초록 구간에 들어올 때 멈추세요.</p>
          <div class="gwadv-timer"><i data-gwadv-timer style="width:${Math.max(0, Math.min(100, (s.timeLeft / Math.max(1, game.timeMs)) * 100))}%"></i></div>
          <div class="gwadv-track"><div class="gwadv-zone" style="left:${left}%;width:${width}%"></div><div class="gwadv-marker" data-gwadv-marker style="left:${Math.max(0, Math.min(99.5, s.marker || 0))}%"></div></div>
          <button type="button" class="gwadv-btn primary" data-gwadv-action="stop">멈추기</button>`;
      }
      if (phase === 'dice') {
        return `<h4>🎲 판정</h4><p>D20 + 수정치 vs DC ${Math.round(game.dc || 12)}</p>
          <button type="button" class="gwadv-btn primary" data-gwadv-action="roll">D20 굴리기</button>`;
      }
      if (phase === 'choice') {
        return `<h4>선택</h4><p>지금 할 행동을 고르세요.</p>
          <div>${ensureArray(game.options).map((o, i) => `<button type="button" class="gwadv-btn" data-gwadv-action="choice" data-gwadv-index="${i}">${esc(o.label || `선택 ${i + 1}`)}</button>`).join('')}</div>`;
      }
      if (phase === 'result') return `<h4>${s.lastSuccess ? '성공' : '실패'}</h4><p>${esc(s.text || '')}</p>${s.rollText ? `<p class="gwadv-hint">${esc(s.rollText)}</p>` : ''}`;
      return '';
    };
    const advRenderMini = (s) => {
      if (!s?.refs?.mini) return;
      const show = !s.finished && s.gamePhase && s.gamePhase !== 'none' && s.gamePhase !== 'idle';
      s.refs.mini.style.display = show ? 'block' : 'none';
      if (show) s.refs.mini.innerHTML = advMiniHtml(s);
    };
    const advTickMini = (s) => {
      const mini = s?.refs?.mini;
      if (!mini || !s.active) return;
      const game = s.game || {};
      const pct = Math.max(0, Math.min(100, (Number(s.timeLeft) / Math.max(1, Number(game.timeMs) || 1)) * 100));
      const timer = mini.querySelector?.('[data-gwadv-timer]');
      if (timer?.style) timer.style.width = `${pct}%`;
      if (s.gamePhase === 'mash') {
        const gauge = mini.querySelector?.('[data-gwadv-gauge]');
        if (gauge?.style) gauge.style.width = `${Math.max(0, Math.min(100, Number(s.gauge) || 0))}%`;
      } else if (s.gamePhase === 'timing') {
        const marker = mini.querySelector?.('[data-gwadv-marker]');
        if (marker?.style) marker.style.left = `${Math.max(0, Math.min(99.5, Number(s.marker) || 0))}%`;
      }
    };
    const advRenderHud = (s) => {
      if (!s?.refs?.hud) return;
      const st = s.runtime?.state || {};
      const pPct = advHpPct(st.playerHp, st.playerMaxHp);
      const nPct = advHpPct(st.npcHp, st.npcMaxHp);
      s.refs.hud.innerHTML = `
        <div class="gwadv-bar-box"><div class="gwadv-bar-label"><span>${esc(s.heroName || '나')}</span><span>${Math.max(0, Math.round(st.playerHp || 0))}/${Math.round(st.playerMaxHp || 100)}</span></div><div class="gwadv-bar-bg"><div class="gwadv-bar-fill player" style="width:${pPct}%"></div></div></div>
        <div class="gwadv-bar-box"><div class="gwadv-bar-label"><span>${esc(s.npcName || 'NPC')}</span><span>${Math.max(0, Math.round(st.npcHp || 0))}/${Math.round(st.npcMaxHp || 100)}</span></div><div class="gwadv-bar-bg"><div class="gwadv-bar-fill npc" style="width:${nPct}%"></div></div></div>`;
    };
    const advRenderChar = (s) => {
      if (!s?.refs?.charWrap) return;
      const motion = s.motion && s.motion !== 'still' ? ` gwadv-act-${s.motion}` : '';
      s.refs.charWrap.className = `gwadv-char-wrap${motion}`;
      const initial = (s.npcName || '?').slice(0, 1);
      s.refs.charWrap.innerHTML = `${s.npcUrl ? `<img src="${esc(s.npcUrl)}" alt="${esc(s.npcName)}">` : `<div class="gwadv-char-fallback">${esc(initial)}</div>`}<div class="gwadv-emo">${esc(s.emotion || 'normal')}</div>`;
    };
    const advRenderDialogue = (s) => {
      if (!s?.refs?.dialogue) return;
      const logs = ensureArray(s.logs).slice(-4).map(x => `<span>${esc(x)}</span>`).join('');
      s.refs.dialogue.innerHTML = `<div class="gwadv-speaker">${esc(s.speaker || s.npcName || 'System')}</div><div class="gwadv-text">${esc(s.text || '')}</div><div class="gwadv-controls"><button type="button" class="gwadv-btn danger" data-gwadv-action="close">씬 닫기</button></div>${logs ? `<div class="gwadv-log">${logs}</div>` : ''}`;
    };
    const advRenderResult = (s) => {
      if (!s?.refs?.result) return;
      if (!s.finished || !s.verdict) { s.refs.result.style.display = 'none'; s.refs.result.innerHTML = ''; return; }
      const v = s.verdict;
      const meta = MODE_META.adv || MODE_META.duel;
      s.refs.result.style.display = 'flex';
      s.refs.result.innerHTML = `<div class="gwadv-result-card ${esc(v.outcome)}">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline"><h3>${esc(OUTCOME_LABEL[v.outcome] || v.outcome)}</h3><span class="score">${Number(v.score) || 0}<small style="font-size:12px;color:var(--lb-muted,#9aa2b3)">/100</small></span></div>
        <p>${esc(v.outcomeText || '')}</p>
        <div class="gwadv-log">${ensureArray(v.stats).map(x => `<span>${esc(x)}</span>`).join('')}</div>
        <div class="gwadv-controls" style="justify-content:flex-start">
          <button type="button" class="gwadv-btn primary" data-gwadv-action="send">채팅에 결과 남기고 이어가기</button>
          <button type="button" class="gwadv-btn" data-gwadv-action="app">결과 화면으로</button>
          <button type="button" class="gwadv-btn danger" data-gwadv-action="close">닫기</button>
        </div>
        <p class="gwadv-hint">이 결과는 다음 응답에 한 번 반영됩니다. 이야기를 끝내지 않고, 다음 행동을 기다리는 순간에서 멈춥니다.</p>
      </div>`;
    };
    const advRender = (s) => {
      if (!s?.active) return;
      advRenderHud(s);
      advRenderChar(s);
      advRenderMini(s);
      advRenderDialogue(s);
      advRenderResult(s);
    };
    const advFail = (s, message) => {
      if (!s) return;
      s.phase = 'error';
      s.gamePhase = 'none';
      s.resolving = false;
      s.text = String(message || 'JEV 오류');
      advClearTimers(s);
      advRender(s);
    };
    const advFinish = async (s, outcome, result) => {
      if (!s || s.finished) return;
      s.finished = true;
      s.phase = 'finished';
      s.gamePhase = 'none';
      s.resolving = false;
      s.outcome = ['success', 'partial', 'failure'].includes(String(outcome)) ? String(outcome) : 'failure';
      s.result = result || s.runtime?.result || { outcome: s.outcome, score: 0, stats: {} };
      advClearTimers(s);
      const spec = s.spec;
      const st = await loadState(s.scopeId).catch(() => null);
      if (st) {
        const verdict = {
          id: `v_${(hash32(`${spec.id}|adv|${s.outcome}|${Date.now()}`) >>> 0).toString(36)}`,
          gameId: `adv_${(hash32(`${spec.id}|${s.runtime?.seed || 0}|${Date.now()}`) >>> 0).toString(36)}`,
          specId: spec.id,
          at: Date.now(),
          mode: 'adv',
          title: spec.title,
          scene: spec.scene,
          stakes: spec.stakes,
          goal: spec.goal,
          lang: spec.lang,
          outcome: s.outcome,
          score: Math.max(0, Math.min(100, Math.round(Number(s.result?.score) || 0))),
          outcomeText: spec.outcomes?.[s.outcome] || '',
          stats: advStats(s.result, spec.lang),
          cast: ensureArray(spec.cast).map(c => c.name).slice(0, 6),
          turnIdx: st.anchorTurnIdx || st.lastSeenTurnIdx || 0,
          consumed: false,
          approved: settings().autoApply !== false,
          sent: false
        };
        st.game = null;
        st.spec = spec;
        st.verdict = verdict;
        st.adv = null;
        st.history = [verdict, ...ensureArray(st.history)].slice(0, Math.max(4, Number(settings().maxHistory) || 12));
        await saveState(s.scopeId, st).catch(() => null);
        s.verdict = verdict;
        sceneCache.delete(s.scopeId);
      }
      advRender(s);
    };
    const advFinishMinigame = (s, success, extra = {}) => {
      if (!s || s.resolving || s.finished) return;
      s.resolving = true;
      if (s.gameTimer) { clearInterval(s.gameTimer); s.gameTimer = null; }
      s.lastSuccess = Boolean(success);
      s.lastRoll = Number(extra.roll) || 0;
      s.lastTotal = Number(extra.total) || 0;
      s.lastMargin = Number(extra.margin) || 0;
      s.gamePhase = 'result';
      s.phase = 'resolve';
      s.text = success ? (s.action?.winText || '성공!') : (s.action?.loseText || '실패!');
      advRender(s);
      advLater(s, 750, async () => {
        if (!s.active) return;
        const res = await sdk.jev.resolve(s.runtime, { actionId: s.actionId, success: Boolean(success), ...extra }).catch(() => null);
        if (!s.active) return;
        if (!res || !res.ok) { advFail(s, 'JEV가 결과를 확정하지 못했습니다. LIBRA 연결을 확인하세요.'); return; }
        if (res.runtime) s.runtime = res.runtime;
        s.logs.push(`${s.turn}: ${s.action?.label || ''} · ${success ? '성공' : '실패'}`);
        if (res.branch?.text) s.text = res.branch.text;
        if (s.rollText) s.text = `${s.text}\n${s.rollText}`;
        s.resolving = false;
        advRender(s);
        if (res.done) { await advFinish(s, res.outcome, res.result); return; }
        advLater(s, 900, () => advNext(s));
      });
    };
    const advNext = async (s) => {
      if (!s?.active || s.finished) return;
      const cfg = settings();
      const useLlm = cfg.jevLlm !== false;
      const playerInput = s.lastSuccess === null
        ? null
        : { actionId: s.actionId, success: s.lastSuccess, roll: s.lastRoll, total: s.lastTotal, margin: s.lastMargin };
      let res = null;
      if (useLlm) {
        s.phase = 'judging';
        s.gamePhase = 'judging';
        s.speaker = 'JEV';
        s.text = 'NPC의 다음 수를 실시간으로 판정하는 중…';
        advRender(s);
        res = await sdk.jev.arbitrate(s.runtime, {
          profile: cfg.jevProfile === 'primary' ? 'primary' : 'aux',
          timeoutMs: Math.max(4000, Math.min(20000, Number(cfg.jevTimeoutMs) || 9000)),
          playerInput
        }).catch(() => null);
      }
      if (!res || !res.ok) res = await sdk.jev.next(s.runtime).catch(() => null);
      if (!s.active) return;
      if (!res) { advFail(s, 'JEV 판정을 받지 못했습니다. LIBRA 연결을 확인하세요.'); return; }
      if (res.runtime) s.runtime = res.runtime;
      if (res.done) { await advFinish(s, res.outcome, res.result); return; }
      s.actionId = res.actionId;
      s.action = res.action || null;
      s.game = res.game || { type: 'none' };
      s.turn = res.runtime?.state?.turn || (Number(s.runtime?.state?.turn) || 0);
      s.speaker = s.npcName;
      s.text = res.line || res.telegraph || '';
      s.telegraph = res.telegraph || '';
      s.motion = res.motion || 'still';
      s.emotion = res.emotion || 'normal';
      s.jevSource = res.source || '';
      s.rollText = '';
      s.lastSuccess = null;
      s.lastRoll = 0;
      s.lastTotal = 0;
      s.lastMargin = 0;
      s.gamePhase = 'telegraph';
      s.phase = 'telegraph';
      s.resolving = false;
      if (s.jevSource === 'llm') s.logs.push(`JEV LLM → ${s.action?.label || s.actionId}`);
      advRender(s);
      advLater(s, 850, () => advStartGame(s));
    };
    const advStartGame = (s) => {
      if (!s?.active || s.finished) return;
      const game = s.game || { type: 'none' };
      s.phase = 'game';
      s.resolving = false;
      s.rollText = '';
      const type = String(game.type || 'none');
      if (type === 'none') { advFinishMinigame(s, true, { playerAction: 'none' }); return; }
      if (type === 'mash') {
        s.gamePhase = 'mash';
        s.gauge = 30;
        s.timeLeft = Number(game.timeMs) || 3000;
        advRender(s);
        const started = Date.now();
        s.gameTimer = setInterval(() => {
          if (!s.active || s.gamePhase !== 'mash' || s.resolving) { clearInterval(s.gameTimer); s.gameTimer = null; return; }
          s.timeLeft = Math.max(0, (Number(game.timeMs) || 3000) - (Date.now() - started));
          s.gauge = Math.max(0, Number(s.gauge || 0) - 1.4);
          advTickMini(s);
          if (s.timeLeft <= 0) {
            clearInterval(s.gameTimer); s.gameTimer = null;
            advFinishMinigame(s, Number(s.gauge) >= Number(game.target || 65), { playerAction: 'mash' });
          }
        }, 50);
        return;
      }
      if (type === 'arrow') {
        s.gamePhase = 'arrow';
        s.timeLeft = Number(game.timeMs) || 2800;
        const count = Math.max(2, Math.min(8, Number(game.keys) || 3));
        const dirs = ['up', 'right', 'down', 'left'];
        s.arrowSeq = Array.from({ length: count }, () => dirs[Math.floor(Math.random() * dirs.length)]);
        s.arrowIdx = 0;
        advRender(s);
        const started = Date.now();
        s.gameTimer = setInterval(() => {
          if (!s.active || s.gamePhase !== 'arrow' || s.resolving) { clearInterval(s.gameTimer); s.gameTimer = null; return; }
          s.timeLeft = Math.max(0, (Number(game.timeMs) || 2800) - (Date.now() - started));
          advTickMini(s);
          if (s.timeLeft <= 0) {
            clearInterval(s.gameTimer); s.gameTimer = null;
            advFinishMinigame(s, false, { playerAction: 'arrow' });
          }
        }, 50);
        return;
      }
      if (type === 'timing') {
        s.gamePhase = 'timing';
        s.timeLeft = Number(game.timeMs) || 2800;
        s.marker = 0;
        s.dir = 1;
        advRender(s);
        const started = Date.now();
        s.gameTimer = setInterval(() => {
          if (!s.active || s.gamePhase !== 'timing' || s.resolving) { clearInterval(s.gameTimer); s.gameTimer = null; return; }
          s.timeLeft = Math.max(0, (Number(game.timeMs) || 2800) - (Date.now() - started));
          s.marker = Number(s.marker || 0) + Number(s.dir || 1) * 3.2;
          if (s.marker >= 100) { s.marker = 100; s.dir = -1; }
          if (s.marker <= 0) { s.marker = 0; s.dir = 1; }
          advTickMini(s);
          if (s.timeLeft <= 0) {
            clearInterval(s.gameTimer); s.gameTimer = null;
            advFinishMinigame(s, false, { playerAction: 'timing' });
          }
        }, 50);
        return;
      }
      if (type === 'choice') {
        s.gamePhase = 'choice';
        s.timeLeft = Number(game.timeMs) || 0;
        advRender(s);
        return;
      }
      s.gamePhase = 'dice';
      s.timeLeft = Number(game.timeMs) || 0;
      advRender(s);
    };
    const advMash = (s) => {
      if (!s?.active || s.gamePhase !== 'mash' || s.resolving) return;
      s.gauge = Math.min(100, Number(s.gauge || 0) + 7.5);
      if (s.gauge >= 100) advFinishMinigame(s, true, { playerAction: 'mash' });
      else advTickMini(s);
    };
    const advTimingStop = (s) => {
      if (!s?.active || s.gamePhase !== 'timing' || s.resolving) return;
      const win = Math.max(0.06, Math.min(0.5, Number(s.game?.window) || 0.2));
      const success = Math.abs(Number(s.marker || 0) - 50) <= (win * 100) / 2;
      advFinishMinigame(s, success, { playerAction: 'timing', marker: Math.round(Number(s.marker || 0)) });
    };
    const advArrow = (s, dir) => {
      if (!s?.active || s.gamePhase !== 'arrow' || s.resolving) return;
      const expected = ensureArray(s.arrowSeq)[s.arrowIdx];
      if (dir !== expected) { advFinishMinigame(s, false, { playerAction: 'arrow' }); return; }
      s.arrowIdx = Number(s.arrowIdx || 0) + 1;
      if (s.arrowIdx >= ensureArray(s.arrowSeq).length) advFinishMinigame(s, true, { playerAction: 'arrow' });
      else advRenderMini(s);
    };
    const advDice = async (s) => {
      if (!s?.active || s.gamePhase !== 'dice' || s.resolving) return;
      const game = s.game || {};
      const roll = 1 + Math.floor(Math.random() * 20);
      const check = await sdk.jev.judge(s.runtime, { dc: game.dc, modifier: game.modifier, roll }).catch(() => null);
      if (!s.active) return;
      if (!check) { advFail(s, 'JEV 판정을 받지 못했습니다.'); return; }
      s.rollText = `D20 ${check.roll}${check.modifier ? ` ${check.modifier > 0 ? '+' : ''}${check.modifier}` : ''} = ${check.total} · DC ${check.dc}`;
      advFinishMinigame(s, check.success, { playerAction: 'dice', roll: check.roll, total: check.total, margin: check.margin });
    };
    const advChoice = async (s, index) => {
      if (!s?.active || s.gamePhase !== 'choice' || s.resolving) return;
      const option = ensureArray(s.game?.options)[Number(index)];
      if (!option) return;
      const roll = 1 + Math.floor(Math.random() * 20);
      const check = await sdk.jev.judge(s.runtime, { dc: option.dc, modifier: option.modifier, roll }).catch(() => null);
      if (!s.active) return;
      if (!check) { advFail(s, 'JEV 판정을 받지 못했습니다.'); return; }
      s.rollText = `${option.label}: D20 ${check.roll} = ${check.total} · DC ${check.dc}`;
      advFinishMinigame(s, check.success, { playerAction: option.id, roll: check.roll, total: check.total, margin: check.margin });
    };
    const advClose = (s) => {
      if (!s) return;
      s.active = false;
      advClearTimers(s);
      try { s.doc?.removeEventListener?.('keydown', s.onKey, true); } catch (_) {}
      try { s.refs?.overlay?.removeEventListener?.('click', s.onClick); } catch (_) {}
      try { s.refs?.overlay?.remove?.(); } catch (_) {}
      try { s.refs?.style?.remove?.(); } catch (_) {}
      if (advSession === s) advSession = null;
    };
    const advSend = async (s) => {
      if (!s?.verdict) return;
      const st = await loadState(s.scopeId).catch(() => null);
      if (!st) return;
      st.verdict = s.verdict;
      const res = await deliverVerdict(st, s.scopeId).catch(err => ({ ok: false, error: String(err?.message || err) }));
      if (res.ok) { advClose(s); return; }
      s.text = res.reason === 'denied'
        ? 'RisuAI가 채팅 전송을 허용하지 않았습니다. 앱의 [결과 복사]로 붙여 넣어 주세요.'
        : `채팅으로 보내지 못했습니다: ${res.error || res.reason || ''}`;
      advRender(s);
    };
    const advOpenApp = async (s) => {
      const scope = s.scopeId;
      advClose(s);
      try { await sdk.ui.openApp(PLUGIN_ID, { scopeId: scope }); } catch (_) {}
    };
    const startAdvScene = async (scopeId, st, ctx = {}) => {
      if (!sdk.isConnected()) return { ok: false, reason: 'LIBRA 본체와 연결되지 않았습니다. 허브 → 확장 → 외부 확장 연결에서 libra_game_weaver를 허용하세요.' };
      let status = null;
      try { status = await sdk.jev.getStatus(); } catch (_) {}
      if (!status?.ready) return { ok: false, reason: 'JEV를 사용할 수 없습니다. LIBRA 코어를 최신 로컬 파일로 교체하세요.' };
      const spec = st?.spec;
      if (!spec || spec.mode !== 'adv') return { ok: false, reason: '실시간 대치 설계가 없습니다.' };
      const doc = getDocSafe();
      if (!doc?.body) return { ok: false, reason: '화면 DOM을 찾지 못했습니다.' };
      if (advSession) advClose(advSession);
      const plan = spec.jev || buildFallbackJev('adv', spec.cast, spec.difficulty, spec.lang, spec.outcomes || {});
      let runtime = null;
      try { runtime = await sdk.jev.create(plan, { seed: hash32(`${scopeId}|${spec.id}|${Date.now()}`) }); } catch (err) {
        return { ok: false, reason: `JEV를 시작하지 못했습니다: ${err?.message || err}` };
      }
      if (!runtime) return { ok: false, reason: 'JEV 런타임을 만들지 못했습니다.' };
      const thumbs = await preloadThumbs(spec);
      const cast = ensureArray(spec.cast);
      const hero = cast.find(c => c.side === 'hero') || cast[0] || { name: '{{user}}' };
      const npc = cast.find(c => c.name === plan?.npc?.name || c.displayName === plan?.npc?.name)
        || cast.find(c => c.side === 'foe')
        || cast.find(c => c.side === 'npc')
        || cast.find(c => c !== hero)
        || { name: plan?.npc?.name || 'NPC' };
      const npcUrl = npc?.assetKey ? thumbs.get(npc.assetKey) || '' : '';
      const overlay = doc.createElement('div');
      overlay.id = 'libra-game-weaver-adv';
      overlay.className = 'gwadv-overlay';
      const stage = doc.createElement('div');
      stage.className = 'gwadv-stage';
      const hud = doc.createElement('div');
      hud.className = 'gwadv-hud';
      const charWrap = doc.createElement('div');
      charWrap.className = 'gwadv-char-wrap';
      const mini = doc.createElement('div');
      mini.id = 'gwadv-mini';
      mini.className = 'gwadv-minigame';
      mini.style.display = 'none';
      const dialogue = doc.createElement('div');
      dialogue.className = 'gwadv-dialogue';
      const result = doc.createElement('div');
      result.id = 'gwadv-result';
      result.className = 'gwadv-result';
      result.style.display = 'none';
      stage.appendChild(hud);
      stage.appendChild(charWrap);
      stage.appendChild(mini);
      overlay.appendChild(stage);
      overlay.appendChild(dialogue);
      overlay.appendChild(result);
      const style = doc.createElement('style');
      style.id = 'libra-game-weaver-adv-style';
      style.textContent = ADV_CSS;
      (doc.head || doc.body).appendChild(style);
      doc.body.appendChild(overlay);
      try { await getHostApi()?.showContainer?.('fullscreen'); } catch (_) {}
      const s = {
        active: true,
        scopeId,
        spec,
        plan,
        runtime,
        doc,
        refs: { overlay, stage, hud, charWrap, mini, dialogue, result, style },
        npcName: plan?.npc?.name || npc?.displayName || npc?.name || 'NPC',
        heroName: plan?.player?.name || hero?.displayName || hero?.name || '나',
        npcUrl,
        speaker: plan?.intro?.speaker || plan?.npc?.name || npc?.name || 'NPC',
        text: plan?.intro?.text || '',
        motion: 'still',
        emotion: 'normal',
        game: null,
        gamePhase: 'idle',
        phase: 'intro',
        gauge: 0,
        marker: 0,
        timeLeft: 0,
        arrowSeq: [],
        arrowIdx: 0,
        turn: 0,
        logs: [],
        timers: new Set(),
        gameTimer: null,
        resolving: false,
        finished: false,
        verdict: null,
        outcome: null,
        result: null,
        actionId: '',
        action: null,
        telegraph: '',
        rollText: '',
        lastSuccess: null,
        lastRoll: 0,
        lastTotal: 0,
        lastMargin: 0,
        jevSource: ''
      };
      const onClick = (ev) => {
        const t = ev?.target;
        const node = t?.closest?.('[data-gwadv-action]') || (t?.getAttribute?.('data-gwadv-action') ? t : null);
        const action = node?.getAttribute?.('data-gwadv-action') || '';
        if (!action) return;
        if (action === 'close') { advClose(s); return; }
        if (action === 'mash') { advMash(s); return; }
        if (action === 'stop') { advTimingStop(s); return; }
        if (action === 'roll') { void advDice(s); return; }
        if (action === 'choice') { void advChoice(s, node.getAttribute('data-gwadv-index')); return; }
        if (action === 'send') { void advSend(s); return; }
        if (action === 'app') { void advOpenApp(s); return; }
      };
      const onKey = (ev) => {
        if (!s.active) return;
        const key = String(ev?.key || '');
        if (key === 'Escape') { ev?.preventDefault?.(); advClose(s); return; }
        if (s.gamePhase === 'mash' && (key === ' ' || key === 'Spacebar' || key === 'Enter')) {
          ev?.preventDefault?.(); advMash(s); return;
        }
        if (s.gamePhase === 'timing' && (key === ' ' || key === 'Spacebar' || key === 'Enter')) {
          ev?.preventDefault?.(); advTimingStop(s); return;
        }
        if (s.gamePhase === 'dice' && (key === ' ' || key === 'Enter')) {
          ev?.preventDefault?.(); void advDice(s); return;
        }
        if (s.gamePhase === 'arrow') {
          const map = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', w: 'up', d: 'right', s: 'down', a: 'left', W: 'up', D: 'right', S: 'down', A: 'left' };
          if (map[key]) { ev?.preventDefault?.(); advArrow(s, map[key]); }
        }
      };
      s.onClick = onClick;
      s.onKey = onKey;
      try { overlay.addEventListener?.('click', onClick); } catch (_) {}
      try { doc.addEventListener?.('keydown', onKey, true); } catch (_) {}
      advSession = s;
      advRender(s);
      if (!s.npcUrl && npc?.assetKey) {
        void loadThumb({ key: npc.assetKey, extension: npc.assetExt || 'png', name: npc.assetName || npc.name })
          .then((url) => { if (url && s.active) { s.npcUrl = url; advRenderChar(s); } })
          .catch(() => {});
      }
      advLater(s, 900, () => advNext(s));
      return { ok: true };
    };

    const apiPublic = {
      version: PLUGIN_VERSION,
      modes: MODE_ORDER,
      analyzeScene: (text, opts) => analyzeSceneText(text, opts || {}),
      normalizeSpec,
      normalizeParams,
      createGame,
      applyAction,
      verdictOf: verdictFrom,
      buildPromptBlock,
      paramSummary,
      readScene,
      getState: async (scopeId) => loadState(await scopeKeyOf(scopeId)),
      buildGame: async (opts = {}) => {
        const scopeId = await scopeKeyOf(opts);
        const out = await buildAndStore(scopeId, opts.mode || 'auto', Boolean(opts.ai));
        return { ok: true, spec: out.st.spec, anchorTurnIdx: out.st.anchorTurnIdx };
      },
      startGame: async (scopeId) => startStoredGame(await scopeKeyOf(scopeId)),
      startAdv: async (scopeId) => {
        const sid = await scopeKeyOf(scopeId);
        const st = await loadState(sid);
        return startAdvScene(sid, st, { scopeId: sid });
      },
      act: async (scopeId, action, payload) => actStoredGame(await scopeKeyOf(scopeId), action, payload || {}),
      generateSpec: async (opts = {}) => {
        const scopeId = await scopeKeyOf(opts);
        const out = await buildSpecWithAI(scopeId, opts.mode || 'auto');
        return decorateSpecAssets(out.spec);
      },
      promptBlock: async (scopeId) => buildPromptBlock((await loadState(await scopeKeyOf(scopeId))).verdict),
      consume: async (scopeId) => {
        const sid = await scopeKeyOf(scopeId);
        const st = await loadState(sid);
        if (st.verdict) st.verdict.consumed = true;
        await saveState(sid, st);
        return true;
      },
      setApproved: async (scopeId, approved) => {
        const sid = await scopeKeyOf(scopeId);
        const st = await loadState(sid);
        if (st.verdict) {
          st.verdict.approved = approved !== false;
          if (st.verdict.approved) {
            st.verdict.consumed = false;
            st.verdict.turnIdx = st.lastSeenTurnIdx || (await currentTurnIdx(sid)) || Number(st.verdict.turnIdx || 0);
          }
        }
        await saveState(sid, st);
        return st.verdict;
      },
      history: async (scopeId) => (await loadState(await scopeKeyOf(scopeId))).history,
      reset: async (scopeId) => {
        const sid = await scopeKeyOf(scopeId);
        const st = await loadState(sid);
        st.spec = null;
        st.game = null;
        st.verdict = null;
        st.anchorTurnIdx = 0;
        await saveState(sid, st);
        return true;
      },
      selfCheck: () => ({ ok: true, pluginId: PLUGIN_ID, version: PLUGIN_VERSION })
    };

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'Game Weaver',
      subtitle: '채팅의 장면을 결정하는 미니게임',
      icon: '🎲',
      accent: '#8fd0a0',
      order: 86,
      settingsPage: true,
      render: appRender,
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await scopeKeyOf(ctx);
        let st = await loadState(scopeId);
        if (action === 'gw-pick-mode') {
          const mode = String(payload.mode || 'auto');
          st.selectedMode = MODE_ORDER.includes(mode) ? mode : 'auto';
          await saveState(scopeId, st);
          return { refresh: true };
        }
        if (action === 'gw-build' || action === 'gw-ai-build') {
          if (action === 'gw-ai-build' && !sdk.isConnected()) {
            return { refresh: true, toast: 'LIBRA 본체와 연결되지 않았습니다. 허브 → 확장 → 외부 확장 연결에서 libra_game_weaver를 허용하세요.' };
          }
          if (action === 'gw-ai-build' && aiBusy) return { toast: '이미 설계 중입니다.', refresh: false };
          const useAI = action === 'gw-ai-build';
          if (useAI) aiBusy = true;
          try {
            const mode = st.selectedMode === 'auto' ? 'auto' : st.selectedMode;
            const out = await buildAndStore(scopeId, mode, useAI);
            const usedAI = out.spec.source === 'ai';
            return {
              refresh: true,
              toast: useAI
                ? (usedAI ? '장면에 맞는 게임을 AI로 설계했습니다.' : 'AI를 쓰지 못해 장면 신호로 설계했습니다.')
                : '장면 신호로 게임을 설계했습니다.'
            };
          } catch (err) {
            return { refresh: true, toast: `설계하지 못했습니다: ${err?.message || err}` };
          } finally {
            if (useAI) aiBusy = false;
          }
        }
        if (action === 'gw-start') {
          if (st.spec?.mode === 'adv') {
            const res = await startAdvScene(scopeId, st, ctx);
            return res.ok ? { refresh: false } : { refresh: true, toast: res.reason || '실시간 대치를 시작하지 못했습니다.' };
          }
          const res = await startStoredGame(scopeId);
          return res.ok ? { refresh: true, toast: '게임을 시작합니다.' } : { refresh: false, toast: '먼저 장면을 설계하세요.' };
        }
        if (action === 'gw-act') {
          const doAction = String(payload.do || '');
          const move = String(payload.move || '');
          let modeAction = doAction || 'move';
          let extra = { dir: move };
          if (st.game && st.game.mode === 'maze') modeAction = 'move';
          if (st.game && st.game.mode === 'lock' && doAction === 'pick') extra = { sym: payload.sym };
          const res = await actStoredGame(scopeId, modeAction, extra);
          if (!res.ok) return { refresh: false, toast: res.reason === 'bad_action' ? '지금 할 수 없는 행동입니다.' : '진행 중인 게임이 없습니다.' };
          if (res.verdict) {
            const label = OUTCOME_LABEL[res.verdict.outcome];
            return { refresh: true, toast: `장면 결과: ${label} (${res.verdict.score}/100)` };
          }
          return { refresh: true };
        }
        if (action === 'gw-abandon') {
          if (!st.game || !st.spec || st.game.status !== 'playing') return { refresh: false };
          const g = { ...cloneJson(st.game), status: 'lost', score: 0, summary: [st.spec.lang === 'ko' ? '스스로 물러났다.' : 'You withdrew.'], finishedAt: Date.now() };
          st.game = g;
          const verdict = verdictFrom(g, st.spec, st.anchorTurnIdx);
          verdict.approved = settings().autoApply !== false;
          st.verdict = verdict;
          st.history = [verdict, ...ensureArray(st.history)].slice(0, Math.max(4, Number(settings().maxHistory) || 12));
          await saveState(scopeId, st);
          return { refresh: true, toast: '포기했습니다. 결과는 실패로 기록됩니다.' };
        }
        if (action === 'gw-approve') {
          if (!st.verdict) return { refresh: false };
          st.verdict.approved = true;
          st.verdict.consumed = false;
          st.verdict.turnIdx = st.lastSeenTurnIdx || (await currentTurnIdx(scopeId)) || Number(st.verdict.turnIdx || 0);
          await saveState(scopeId, st);
          return { refresh: true, toast: '결과를 다음 응답에 적용합니다.' };
        }
        if (action === 'gw-send') {
          if (!st.verdict) return { refresh: false };
          const res = await deliverVerdict(st, scopeId);
          if (res.ok) return { refresh: false };
          if (res.reason === 'denied') return { refresh: true, toast: 'RisuAI가 채팅 전송을 허용하지 않았습니다. [결과 복사]로 붙여 넣어 주세요.' };
          if (res.reason === 'unsupported') {
            const copied = await copyText(verdictText(st.verdict));
            return { refresh: true, toast: copied ? '이 RisuAI에서는 바로 보낼 수 없어 결과를 클립보드에 복사했습니다.' : '이 RisuAI에서는 바로 보낼 수 없습니다. [결과 복사]를 사용하세요.' };
          }
          return { refresh: true, toast: `보내지 못했습니다: ${res.error || res.reason}` };
        }
        if (action === 'gw-copy' || action === 'gw-copy-history') {
          let verdict = st.verdict;
          if (action === 'gw-copy-history') {
            const idx = Number(payload.idx);
            verdict = ensureArray(st.history)[idx] || null;
          }
          if (!verdict) return { refresh: false, toast: '복사할 결과가 없습니다.' };
          const copied = await copyText(verdictText(verdict));
          return { refresh: true, toast: copied ? '결과 문구를 클립보드에 복사했습니다.' : '클립보드를 쓸 수 없습니다.' };
        }
        if (action === 'gw-again') {
          if (!st.spec) return { refresh: false };
          st.anchorTurnIdx = st.lastSeenTurnIdx || await currentTurnIdx(scopeId);
          st.verdict = null;
          if (st.spec.mode === 'adv') {
            st.game = null;
            await saveState(scopeId, st);
            const adv = await startAdvScene(scopeId, st, ctx);
            return adv.ok ? { refresh: false } : { refresh: true, toast: adv.reason || '실시간 대치를 다시 시작하지 못했습니다.' };
          }
          st.game = createGame(st.spec);
          await saveState(scopeId, st);
          return { refresh: true, toast: '같은 설계로 다시 시작합니다.' };
        }
        if (action === 'gw-reapply') {
          const idx = Number(payload.idx);
          const item = ensureArray(st.history)[idx];
          if (!item) return { refresh: false };
          st.game = null;
          st.spec = null;
          st.verdict = { ...cloneJson(item), scene: '', id: `v_${(hash32(`${item.id}|${Date.now()}`) >>> 0).toString(36)}`, consumed: false, approved: true, sent: false, at: Date.now(), turnIdx: st.lastSeenTurnIdx || await currentTurnIdx(scopeId) };
          await saveState(scopeId, st);
          return { refresh: true, toast: '그 결과를 지금 응답에 다시 연결했습니다.' };
        }
        if (action === 'gw-clear-history') {
          st.history = [];
          await saveState(scopeId, st);
          return { refresh: true, toast: '기록을 지웠습니다.' };
        }
        if (action === 'gw-reset' || action === 'gw-discard') {
          st.spec = null;
          st.game = null;
          st.verdict = null;
          st.anchorTurnIdx = 0;
          await saveState(scopeId, st);
          return { refresh: true, toast: action === 'gw-discard' ? '설계를 버렸습니다.' : '새 장면을 준비했습니다.' };
        }
        return { ok: true, refresh: false };
      }
    });

    // ── Prompt contribution & lifecycle ──
    const contributePrompt = async (turnContext = {}) => {
      if (settings().enabled === false) return [];
      const scopeId = textOf(turnContext?.scopeId || turnContext?.scope?.rawScopeId || turnContext?.scope?.scopeId);
      if (!scopeId) return [];
      const st = await loadState(scopeId);
      const v = st.verdict;
      if (!v || v.consumed || v.approved === false) return [];
      const currentTurn = Number(turnContext?.turn || 0);
      if (v.turnIdx > 0 && currentTurn > 0 && currentTurn > v.turnIdx + 1) {
        v.consumed = true;
        await saveState(scopeId, st);
        return [];
      }
      return [{
        id: `${PLUGIN_ID}:live`,
        tier: 'live',
        label: 'Game Weaver Outcome',
        priority: 'required',
        relevance: 0.94,
        mustInclude: true,
        text: buildPromptBlock(v)
      }];
    };

    const hooks = {
      contributePrompt,
      async onTurnAnalyzed({ scope, turn } = {}) {
        const scopeId = textOf(scope?.rawScopeId || scope?.scopeId || 'global');
        const st = await loadState(scopeId);
        const idx = Number(turn?.turnIdx || 0);
        if (idx > st.lastSeenTurnIdx) {
          st.lastSeenTurnIdx = idx;
          sceneCache.delete(scopeId);
        }
        // Only an approved result can be consumed by a turn; a pending manual approval must survive.
        if (st.verdict && settings().enabled !== false && !st.verdict.consumed && st.verdict.approved !== false) {
          const anchor = Number(st.verdict.turnIdx || 0);
          if (idx > anchor) {
            st.verdict.consumed = true;
            st.verdict.consumedAtTurnIdx = idx;
            st.verdict.consumedAt = Date.now();
          }
        }
        await saveState(scopeId, st);
      },
      async onChatCopied() {
        sceneCache.clear();
      },
      async onChatBranched() {
        sceneCache.clear();
      },
      async onTurnReverted({ scope, scopeId: directScopeId } = {}) {
        const scopeId = textOf(scope?.rawScopeId || scope?.scopeId || directScopeId || 'global');
        sceneCache.delete(scopeId);
        const st = await loadState(scopeId);
        if (st.verdict && st.verdict.consumed) {
          st.verdict.consumed = false;
          st.verdict.consumedAtTurnIdx = 0;
          st.verdict.consumedAt = 0;
          await saveState(scopeId, st);
        }
      },
      async onColdStart() {
        sceneCache.clear();
      },
      async onReanalyze() {
        sceneCache.clear();
      },
      async onSettingsChanged() {
        // Re-render is handled by the app shell; nothing heavy here.
      },
      selfCheck: () => ({ ok: true, pluginId: PLUGIN_ID, version: PLUGIN_VERSION })
    };

    try {
      if (typeof sdk.ui.registerDockButton === 'function') {
        dockDispose = sdk.ui.registerDockButton({
          id: `${PLUGIN_ID}:dock`,
          label: '장면 게임',
          shortLabel: '게임',
          icon: '🎲',
          placement: 'both',
          category: 'narrative',
          order: 72,
          title: '지금 장면을 결정하는 미니게임 열기',
          onClick: () => ({ openApp: PLUGIN_ID })
        });
      }
    } catch (_) {}

    sdk.onUnload(() => {
      stopped = true;
      removeKeys();
      try { if (advSession) advClose(advSession); } catch (_) {}
      try { dockDispose?.(); } catch (_) {}
      thumbCache.clear();
      thumbPending.clear();
      sceneCache.clear();
      catalogCache = null;
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_GameWeaverAPI === apiPublic) {
        try { delete globalThis.LIBRA_GameWeaverAPI; } catch (_) {}
      }
    });

    if (typeof globalThis !== 'undefined') globalThis.LIBRA_GameWeaverAPI = apiPublic;
    void stopped;

    return hooks;
  };

  LibraLink.define(manifest, factory, { pluginName: 'libra_game_weaver' });
})();
