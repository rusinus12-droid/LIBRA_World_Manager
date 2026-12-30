//@name libra_hypav3_linker
//@display-name LIBRA HypaV3 Linker
//@author rusinus12-droid
//@api 3.0
//@version 1.2.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_hypav3_linker.js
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

  const PLUGIN_ID = 'libra.hypav3.linker';
  const PLUGIN_VERSION = '1.2.0';

  const HV3_CSS = `
    .hv3-wrap{display:flex;flex-direction:column;gap:12px}
    .hv3-warn{background:rgba(241,194,91,.10);border:1px solid rgba(241,194,91,.42);border-radius:11px;padding:12px 14px;color:#fde68a}
    .hv3-danger{background:rgba(243,124,124,.12);border:1px solid rgba(243,124,124,.45);border-radius:11px;padding:12px 14px;color:#fecaca}
    .hv3-ok{background:rgba(73,210,155,.10);border:1px solid rgba(73,210,155,.35);border-radius:11px;padding:11px 14px;color:#bbf7d0}
    .hv3-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .hv3-between{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
    .hv3-item{background:#0c0f15;border:1px solid #232836;border-radius:11px;padding:11px 13px}
    .hv3-item.is-muted{opacity:.6;border-style:dashed}
    .hv3-item.is-important{border-color:rgba(217,178,106,.55)}
    .hv3-text{margin-top:6px;white-space:pre-wrap;font-size:13px;line-height:1.55;color:#e8eaf0}
    .hv3-tag{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11px;background:#161a23;border:1px solid #2e3545;color:#cfd5e3}
    .hv3-tag.is-star{border-color:rgba(217,178,106,.6);color:#f0d397;background:rgba(217,178,106,.12)}
    .hv3-pre{margin:0;background:#0c0f15;border:1px solid #232836;border-radius:10px;padding:10px;font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;color:#cfd5e3;max-height:420px;overflow:auto}
    .hv3-area{width:100%;min-height:96px;padding:8px 10px;border-radius:9px;border:1px solid #2e3545;background:#0c0f15;color:#e8eaf0;font:inherit;font-size:13px;resize:vertical}
    .hv3-steps{margin:6px 0 0 18px;padding:0;font-size:12px;line-height:1.55}
  `;

  // Shared helpers come from the inlined LibraLink SDK (single source of truth: sdk/libra-link.js).
  const { escHtml } = LibraLink.utils.text;
  const { getHostApi } = LibraLink.utils.host;

  const hashText32 = (str = '') => {
    const s = String(str ?? '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  };

  const fmtDate = (ts) => {
    const n = Number(ts) || 0;
    if (!n) return '';
    const d = new Date(n);
    const p = v => String(v).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  const normStringList = (arr) => {
    if (!Array.isArray(arr)) return [];
    const out = [];
    const seen = new Set();
    for (const v of arr) {
      const s = String(v ?? '').trim();
      if (!s || seen.has(s)) continue;
      seen.add(s);
      out.push(s);
    }
    return out;
  };

  const buildSourceKey = (chatMemos, rawText) => {
    if (chatMemos.length > 0) {
      return `memos:${[...new Set(chatMemos)].sort().join('|')}`;
    }
    return `text:${hashText32(rawText)}`;
  };

  const parseHypaV3Data = (raw) => {
    let data = raw;
    if (typeof data === 'string') {
      const trimmed = data.trim();
      if (!trimmed) return [];
      try { data = JSON.parse(trimmed); } catch (_) { return []; }
    }
    if (!data || typeof data !== 'object') return [];
    if (!Array.isArray(data) && !Array.isArray(data.summaries)) {
      if (data.hypaV3Data && typeof data.hypaV3Data === 'object') data = data.hypaV3Data;
      else if (data.data?.hypaV3Data && typeof data.data.hypaV3Data === 'object') data = data.data.hypaV3Data;
    }

    const rawCategories = Array.isArray(data) ? [] : (Array.isArray(data.categories) ? data.categories : []);
    const catMap = new Map();
    for (const c of rawCategories) {
      if (!c || typeof c !== 'object') continue;
      const cid = String(c.id ?? '').trim();
      const cname = String(c.name ?? '').trim();
      if (cid && cname) catMap.set(cid, cname);
    }

    const list = Array.isArray(data)
      ? data
      : (Array.isArray(data.summaries) ? data.summaries : []);

    const out = [];
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      if (item == null) continue;
      const isObj = typeof item === 'object';
      const rawText = String(isObj ? (item.text ?? item.content ?? '') : item).trim();
      if (!rawText) continue;
      const chatMemos = isObj ? normStringList(item.chatMemos) : [];
      const isImportant = isObj ? Boolean(item.isImportant) : false;
      const categoryId = isObj ? String(item.categoryId ?? '').trim() : '';
      const categoryName = (categoryId && catMap.get(categoryId))
        || (isObj ? String(item.categoryName ?? '').trim() : '');
      const tags = isObj ? normStringList(item.tags) : [];
      const sourceKey = buildSourceKey(chatMemos, rawText);
      out.push({
        sourceKey,
        sourceIndex: i,
        rawText,
        chatMemos,
        isImportant,
        categoryId,
        categoryName,
        tags,
      });
    }
    return out;
  };

  const computeSummariesDigest = (parsed = []) => {
    if (!parsed.length) return '0:';
    const sig = parsed.map(p => (
      `${p.sourceIndex}|${p.sourceKey}|${p.isImportant ? 1 : 0}|${p.categoryId}|${p.categoryName}|${p.tags.join(',')}|${p.rawText}`
    )).join('\n');
    return `${parsed.length}:${hashText32(sig)}`;
  };

  const manifest = {
    id: PLUGIN_ID,
    name: 'HypaV3 Linker',
    version: PLUGIN_VERSION,
    description: '기존 세션의 RisuAI HypaV3 모달 기억을 아카이브로 가져와 LIBRA 본체가 주입합니다. 추가로 쌓이는 HypaV3 기억도 이어서 동기화하며, 중복 주입 방지를 위해 프롬프트 템플릿의 장기기억(memory) 블록 제거가 필요합니다.',
    capabilities: ['memory:read', 'prompt:read', 'prompt:archive', 'prompt:live', 'embedding', 'storage:scoped', 'ui:slot'],
    permissions: [
      { id: 'db', label: 'DB 읽기', reason: '현재 채팅의 HypaV3 기억 모달 데이터 조회' }
    ],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'HypaV3 Linker 사용', section: '일반' },
      {
        key: 'autoSync',
        type: 'boolean',
        defaultValue: true,
        label: '새 HypaV3 기억 자동 가져오기',
        description: 'HypaV3 모달에 요약이 추가되거나 수정되면 턴 처리 및 주입 시 자동으로 아카이브에 반영합니다.',
        section: '동기화'
      },
      {
        key: 'injectMode',
        type: 'select',
        defaultValue: 'archive',
        options: [
          { value: 'archive', label: '아카이브 정적 주입 (KV 캐시 권장)' },
          { value: 'split', label: '분리 주입 (중요·기존=아카이브 / 최근=라이브)' },
          { value: 'live', label: '라이브 주입 (직전 컨텍스트)' }
        ],
        label: 'LIBRA 본체 주입 방식',
        description: 'RisuAI 중복 주입을 막기 위해 장기기억(memory) 블록의 내부 형식을 {{// disabled}}로 비우거나, RisuAI 폴백 블록 자동 제거 옵션을 켜 두세요.',
        section: '주입'
      },
      { key: 'onlyImportant', type: 'boolean', defaultValue: false, label: '중요(★) 기억만 주입', section: '주입' },
      {
        key: 'maxSummaries',
        type: 'number',
        defaultValue: 40,
        min: 1,
        max: 200,
        label: '최대 주입 기억 개수',
        description: '예산 안에서 중요 기억과 최근 기억을 우선 선별하고 시간순으로 정렬해 주입합니다.',
        section: '주입'
      },
      { key: 'includeTags', type: 'boolean', defaultValue: true, label: '카테고리·태그 함께 표시', section: '주입' },
      {
        key: 'useEmbedding',
        type: 'boolean',
        defaultValue: true,
        label: 'LIBRA 임베딩 연동 (관련 기억 검색)',
        description: 'LIBRA 본체의 임베딩 연결을 사용해 현재 대화와 의미적으로 관련 높은 HypaV3 기억을 선별합니다.',
        section: '임베딩'
      },
      {
        key: 'semanticTopK',
        type: 'number',
        defaultValue: 6,
        min: 1,
        max: 30,
        label: '임베딩 관련 기억 최대 건수',
        section: '임베딩'
      },
      {
        key: 'minSimilarity',
        type: 'number',
        defaultValue: 0.25,
        min: 0,
        max: 0.95,
        label: '임베딩 최소 유사도',
        description: '0~0.95 사이 값. 이 값 이상인 기억만 의미 검색 결과로 채택합니다.',
        section: '임베딩'
      },
      {
        key: 'stripFallbackBlock',
        type: 'boolean',
        defaultValue: true,
        label: 'RisuAI 폴백 블록 자동 제거',
        description: '프롬프트 템플릿에서 장기기억(memory) 블록을 삭제했을 때 RisuAI가 채팅 앞에 강제 삽입하는 <Previous Conversation><Past Events Summary> 폴백 블록을 LIBRA가 자동으로 제거합니다.',
        section: '안내'
      },
      {
        key: 'warnOnDuplicateSlot',
        type: 'boolean',
        defaultValue: true,
        label: '장기기억(memory) 블록 잔존 경고',
        description: '실제 요청에서 RisuAI가 이미 HypaV3 기억을 중복 주입한 것이 감지되면 경고를 표시합니다.',
        section: '안내'
      },
      {
        key: 'skipWhenDuplicateDetected',
        type: 'boolean',
        defaultValue: true,
        label: '메모리 슬롯 중복 감지 시 이번 턴 LIBRA 주입 생략',
        description: '프롬프트 템플릿에 장기기억(memory) 블록이 그대로 남아 RisuAI가 HypaV3 기억을 직접 넣고 있을 때, 이중 주입과 토큰 낭비를 막기 위해 이번 턴 LIBRA 주입을 생략하고 경고를 기록합니다.',
        section: '안내'
      }
    ],
  };

  const factory = (sdk) => {
    let stopped = false;
    let editingId = '';
    let cachedSlotCheck = null;
    let cachedSlotCheckAt = 0;
    const SLOT_CHECK_TTL_MS = 30000;
    const settings = () => sdk.settings.getAll();

    const withTimeout = (promise, ms, fallback = null) => {
      let timer = null;
      return Promise.race([
        Promise.resolve(promise).catch(() => fallback),
        new Promise((resolve) => {
          timer = setTimeout(() => resolve(fallback), ms);
        }),
      ]).finally(() => {
        if (timer !== null) clearTimeout(timer);
      });
    };

    const resolveScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      try {
        const s = await sdk.memory.getScope();
        if (s?.scopeId) return String(s.scopeId);
      } catch (_) {}
      return 'global';
    };

    const normalizePromptAudit = (raw) => ({
      status: raw?.status === 'duplicate' || raw?.status === 'clean' ? raw.status : 'pending',
      matchedCount: Math.max(0, Number(raw?.matchedCount) || 0),
      checkedItems: Math.max(0, Number(raw?.checkedItems) || 0),
      checkedAt: Number(raw?.checkedAt) || 0,
      fallbackStripped: raw?.fallbackStripped === true,
    });

    const normalizeEmbedMeta = (raw) => ({
      configured: typeof raw?.configured === 'boolean' ? raw.configured : null,
      provider: String(raw?.provider || ''),
      model: String(raw?.model || ''),
      indexedCount: Math.max(0, Number(raw?.indexedCount) || 0),
      updatedAt: Number(raw?.updatedAt) || 0,
    });

    const stateCache = new Map();
    const vectorCache = new Map();

    // HypaV3 summaries that LIBRA converted into this chat's canonical memory (데이터 마이그레이션 · HypaV3 고아 기억 변환).
    // LIBRA injects those itself, so the linker leaves them out instead of feeding the same memory twice.
    const CONVERTED_TTL_MS = 30000;
    const convertedCache = new Map();
    const loadConvertedKeys = async (scopeId) => {
      const key = String(scopeId || 'global');
      const hit = convertedCache.get(key);
      if (hit && Date.now() - hit.at < CONVERTED_TTL_MS) return hit.keys;
      const snap = await withTimeout(sdk.memory.getSnapshot({ scopeId: key, includeTurns: false, includeEpisodes: false }), 1500, null);
      if (!snap || typeof snap !== 'object') return hit?.keys || new Set();
      const keys = new Set(Array.isArray(snap.hypaMigration?.sourceKeys) ? snap.hypaMigration.sourceKeys.map(String) : []);
      convertedCache.set(key, { at: Date.now(), keys });
      return keys;
    };
    const isConvertedItem = (it, convertedKeys) => Boolean(convertedKeys && convertedKeys.size && convertedKeys.has(it?.sourceKey));
    const normalizeArchiveState = (raw) => ({
      items: Array.isArray(raw?.items) ? raw.items.map(it => ({
        id: String(it?.id || `hv3-${hashText32(String(it?.sourceKey || it?.rawText || Math.random()))}`),
        sourceKey: String(it?.sourceKey || ''),
        sourceIndex: Number.isFinite(Number(it?.sourceIndex)) ? Number(it.sourceIndex) : 0,
        origin: it?.origin === 'manual' ? 'manual' : 'hypav3',
        rawText: String(it?.rawText || ''),
        editedText: String(it?.editedText || ''),
        chatMemos: normStringList(it?.chatMemos),
        isImportant: Boolean(it?.isImportant),
        importantOverride: Boolean(it?.importantOverride),
        categoryId: String(it?.categoryId || ''),
        categoryName: String(it?.categoryName || ''),
        tags: normStringList(it?.tags),
        muted: Boolean(it?.muted),
        importedAt: Number(it?.importedAt) || 0,
        updatedAt: Number(it?.updatedAt) || 0,
      })) : [],
      lastSyncAt: Number(raw?.lastSyncAt) || 0,
      lastSourceCount: Number(raw?.lastSourceCount) || 0,
      lastSourceDigest: String(raw?.lastSourceDigest || ''),
      lastAdded: Number(raw?.lastAdded) || 0,
      lastUpdated: Number(raw?.lastUpdated) || 0,
      promptAudit: normalizePromptAudit(raw?.promptAudit),
      embedMeta: normalizeEmbedMeta(raw?.embedMeta),
      indexedIds: normStringList(raw?.indexedIds),
    });

    const loadState = async (scopeId) => {
      if (stateCache.has(scopeId)) return stateCache.get(scopeId);
      const raw = await sdk.storage.getItem('hypav3-archive', scopeId).catch(() => null);
      const st = normalizeArchiveState(raw);
      stateCache.set(scopeId, st);
      return st;
    };

    const saveState = async (scopeId, st) => {
      const next = normalizeArchiveState(st);
      stateCache.set(scopeId, next);
      await sdk.storage.setItem('hypav3-archive', next, scopeId);
      return next;
    };

    const loadVectors = async (scopeId) => {
      if (vectorCache.has(scopeId)) return vectorCache.get(scopeId);
      const raw = await sdk.storage.getItem('hypav3-vectors', scopeId).catch(() => null);
      const clean = {};
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        for (const [k, v] of Object.entries(raw)) {
          if (v && typeof v === 'object' && Array.isArray(v.vec) && v.vec.length) {
            clean[k] = {
              hash: String(v.hash || ''),
              model: String(v.model || ''),
              vec: v.vec,
            };
          }
        }
      }
      vectorCache.set(scopeId, clean);
      return clean;
    };

    const saveVectors = async (scopeId, vecs) => {
      const next = vecs && typeof vecs === 'object' ? vecs : {};
      vectorCache.set(scopeId, next);
      await sdk.storage.setItem('hypav3-vectors', next, scopeId);
      return next;
    };

    const compactVec = (vec) => (
      Array.isArray(vec) && vec.length ? vec.map(n => Math.round((Number(n) || 0) * 10000) / 10000) : null
    );

    const getEmbeddingStatus = async () => withTimeout(
      sdk.embedding.getStatus(),
      1500,
      { configured: false, provider: '', model: '' }
    );

    const embedMissingItems = async (options = {}) => {
      const scopeId = await resolveScope(options);
      const force = options.force === true;
      const st = await loadState(scopeId);
      const status = await getEmbeddingStatus();
      const validIds = new Set(st.items.map(it => it.id));
      const vecs = await loadVectors(scopeId);
      let vecDirty = false;
      for (const k of Object.keys(vecs)) {
        if (!validIds.has(k)) {
          delete vecs[k];
          vecDirty = true;
        }
      }

      if (!status?.configured) {
        if (vecDirty) await saveVectors(scopeId, vecs);
        const indexedIds = st.items.filter(it => Boolean(vecs[it.id]?.vec?.length)).map(it => it.id);
        st.indexedIds = indexedIds;
        st.embedMeta = {
          configured: false,
          provider: String(status?.provider || ''),
          model: String(status?.model || ''),
          indexedCount: indexedIds.length,
          updatedAt: Date.now(),
        };
        await saveState(scopeId, st);
        return {
          ok: false,
          reason: 'not_configured',
          configured: false,
          provider: st.embedMeta.provider,
          model: st.embedMeta.model,
          embedded: 0,
          indexed: indexedIds.length,
          total: st.items.length,
        };
      }

      const modelName = String(status.model || '');
      const pending = [];
      for (const it of st.items) {
        const text = String(it.editedText || it.rawText || '').trim();
        if (!text) continue;
        const hash = hashText32(text);
        const cur = vecs[it.id];
        if (!force && cur && cur.hash === hash && (!modelName || cur.model === modelName) && Array.isArray(cur.vec) && cur.vec.length) {
          continue;
        }
        pending.push({ id: it.id, text, hash });
      }

      let embedded = 0;
      for (let i = 0; i < pending.length; i += 32) {
        const batch = pending.slice(i, i + 32);
        const out = await sdk.embedding.embedMany(batch.map(b => b.text)).catch(() => null);
        if (!Array.isArray(out)) continue;
        for (let j = 0; j < batch.length; j += 1) {
          const vec = compactVec(out[j]);
          if (!vec) continue;
          vecs[batch[j].id] = { hash: batch[j].hash, model: modelName, vec };
          vecDirty = true;
          embedded += 1;
        }
      }

      if (vecDirty) await saveVectors(scopeId, vecs);
      const indexedIds = st.items.filter(it => Boolean(vecs[it.id]?.vec?.length)).map(it => it.id);
      st.indexedIds = indexedIds;
      st.embedMeta = {
        configured: true,
        provider: String(status.provider || ''),
        model: modelName,
        indexedCount: indexedIds.length,
        updatedAt: Date.now(),
      };
      await saveState(scopeId, st);
      if (embedded > 0) {
        sdk.log(`HypaV3 임베딩 색인 완료: ${embedded}건 (총 ${indexedIds.length}/${st.items.length}건 · ${modelName || status.provider})`);
      }
      return {
        ok: true,
        configured: true,
        provider: st.embedMeta.provider,
        model: modelName,
        embedded,
        indexed: indexedIds.length,
        total: st.items.length,
      };
    };

    const searchMemories = async (queryText, options = {}) => {
      const cfg = settings();
      const scopeId = await resolveScope(options);
      const q = String(queryText || '').trim();
      const topK = Math.max(1, Math.min(30, Number(options.topK ?? cfg.semanticTopK) || 6));
      const minSim = Number.isFinite(Number(options.minSimilarity ?? cfg.minSimilarity))
        ? Math.max(0, Math.min(0.95, Number(options.minSimilarity ?? cfg.minSimilarity)))
        : 0.25;
      if (!q) return { ok: true, configured: Boolean(stEmbedConfigured(await loadState(scopeId))), matches: [] };

      const status = await getEmbeddingStatus();
      if (!status?.configured) return { ok: false, configured: false, matches: [] };

      const [st, vecs, qVec] = await Promise.all([
        loadState(scopeId),
        loadVectors(scopeId),
        withTimeout(sdk.embedding.embed(q), 1500, null),
      ]);
      if (!Array.isArray(qVec) || !qVec.length) {
        return { ok: false, configured: true, matches: [] };
      }

      const scored = [];
      const excludeKeys = options.excludeKeys instanceof Set ? options.excludeKeys : null;
      for (const it of st.items) {
        if (it.muted || isConvertedItem(it, excludeKeys)) continue;
        const entry = vecs[it.id];
        if (!entry || !Array.isArray(entry.vec) || !entry.vec.length) continue;
        const score = Number(await sdk.embedding.similarity(qVec, entry.vec).catch(() => 0)) || 0;
        if (score >= minSim) scored.push({ item: it, score });
      }
      scored.sort((a, b) => b.score - a.score);
      return { ok: true, configured: true, matches: scored.slice(0, topK) };
    };

    const stEmbedConfigured = (st) => st?.embedMeta?.configured === true;

    const readLiveChat = async () => {
      const api = getHostApi();
      try {
        if (typeof api?.getChatFromIndex === 'function') {
          const [ciRaw, chiRaw] = await Promise.all([
            typeof api.getCurrentCharacterIndex === 'function' ? api.getCurrentCharacterIndex().catch(() => 0) : 0,
            typeof api.getCurrentChatIndex === 'function' ? api.getCurrentChatIndex().catch(() => 0) : 0,
          ]);
          const ci = Number(ciRaw) || 0;
          const chi = Number(chiRaw) || 0;
          const chatObj = await api.getChatFromIndex(ci, chi).catch(() => null);
          if (chatObj) return { api, ch: null, ci, chi, chatObj };
        }
        const ch = typeof api?.getCharacter === 'function' ? await api.getCharacter() : null;
        const ci = typeof api?.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex() : 0;
        const chi = typeof api?.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex() : Number(ch?.chatPage || 0);
        const chatObj = typeof api?.getChatFromIndex === 'function'
          ? await api.getChatFromIndex(ci, chi)
          : ch?.chats?.[chi];
        return { api, ch, ci, chi, chatObj };
      } catch (_) {
        return { api, ch: null, ci: 0, chi: 0, chatObj: null };
      }
    };

    const mergeParsedSummaries = (st, parsed, { origin = 'hypav3', markSync = true } = {}) => {
      const now = Date.now();
      const bySourceKey = new Map();
      const byText = new Map();
      for (const item of st.items) {
        if (item.sourceKey) bySourceKey.set(item.sourceKey, item);
        const t = String(item.rawText || '').trim();
        if (t && !byText.has(t)) byText.set(t, item);
      }

      let added = 0;
      let updated = 0;
      let unchanged = 0;

      for (let i = 0; i < parsed.length; i += 1) {
        const p = parsed[i];
        let existing = bySourceKey.get(p.sourceKey) || null;
        if (!existing && p.rawText) {
          const textMatch = byText.get(p.rawText);
          if (textMatch && (textMatch.origin === 'manual' || !textMatch.chatMemos.length || !p.chatMemos.length)) {
            existing = textMatch;
          }
        }
        if (existing) {
          const nextMemos = p.chatMemos.length ? p.chatMemos : existing.chatMemos;
          const nextCatId = p.categoryId || existing.categoryId;
          const nextCatName = p.categoryName || existing.categoryName;
          const nextTags = p.tags.length ? p.tags : existing.tags;
          const nextImportant = existing.importantOverride ? existing.isImportant : p.isImportant;
          const changed = (
            existing.rawText !== p.rawText ||
            existing.sourceKey !== p.sourceKey ||
            existing.sourceIndex !== p.sourceIndex ||
            existing.isImportant !== nextImportant ||
            existing.categoryId !== nextCatId ||
            existing.categoryName !== nextCatName ||
            JSON.stringify(existing.chatMemos) !== JSON.stringify(nextMemos) ||
            JSON.stringify(existing.tags) !== JSON.stringify(nextTags)
          );
          if (changed) {
            if (existing.sourceKey && existing.sourceKey !== p.sourceKey) bySourceKey.delete(existing.sourceKey);
            existing.sourceKey = p.sourceKey;
            existing.sourceIndex = p.sourceIndex;
            existing.rawText = p.rawText;
            existing.chatMemos = nextMemos;
            existing.isImportant = nextImportant;
            existing.categoryId = nextCatId;
            existing.categoryName = nextCatName;
            existing.tags = nextTags;
            existing.updatedAt = now;
            if (origin === 'hypav3') existing.origin = 'hypav3';
            bySourceKey.set(existing.sourceKey, existing);
            updated += 1;
          } else {
            unchanged += 1;
          }
        } else {
          const entry = {
            id: `hv3-${hashText32(p.sourceKey)}-${st.items.length + 1}`,
            sourceKey: p.sourceKey,
            sourceIndex: origin === 'manual' ? st.items.length : p.sourceIndex,
            origin,
            rawText: p.rawText,
            editedText: '',
            chatMemos: p.chatMemos,
            isImportant: p.isImportant,
            importantOverride: false,
            categoryId: p.categoryId,
            categoryName: p.categoryName,
            tags: p.tags,
            muted: false,
            importedAt: now,
            updatedAt: now,
          };
          st.items.push(entry);
          bySourceKey.set(entry.sourceKey, entry);
          if (entry.rawText && !byText.has(entry.rawText)) byText.set(entry.rawText, entry);
          added += 1;
        }
      }

      if (markSync) {
        st.lastSyncAt = now;
        st.lastSourceCount = parsed.length;
        st.lastSourceDigest = computeSummariesDigest(parsed);
        st.lastAdded = added;
        st.lastUpdated = updated;
      }
      return { added, updated, unchanged, total: st.items.length, sourceCount: parsed.length };
    };

    const syncFromHypaV3 = async (options = {}) => {
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      let rawHypa = options.hypaV3Data;
      if (rawHypa === undefined) {
        const live = await readLiveChat();
        rawHypa = live.chatObj?.hypaV3Data;
      }
      const parsed = parseHypaV3Data(rawHypa);
      const digest = computeSummariesDigest(parsed);
      if (!options.force && digest === st.lastSourceDigest && (st.items.length > 0 || parsed.length === 0)) {
        return {
          ok: true,
          added: 0,
          updated: 0,
          unchanged: parsed.length,
          total: st.items.length,
          sourceCount: parsed.length,
          skipped: true,
        };
      }
      const res = mergeParsedSummaries(st, parsed, { origin: 'hypav3', markSync: true });
      await saveState(scopeId, st);
      if (res.added > 0 || res.updated > 0) {
        sdk.log(`HypaV3 기억 동기화: 신규 ${res.added}건, 갱신 ${res.updated}건 (총 ${res.total}건)`);
        if (settings().useEmbedding !== false) void embedMissingItems({ scopeId }).catch(() => {});
      }
      return { ok: true, ...res, skipped: false };
    };

    const runTurnSync = async (scopeId) => {
      const cfg = settings();
      if (cfg.enabled === false) return;
      const sid = scopeId ? String(scopeId) : (await resolveScope({}));
      if (cfg.autoSync !== false) {
        await syncFromHypaV3({ scopeId: sid }).catch(() => {});
      }
      if (cfg.useEmbedding !== false) {
        await embedMissingItems({ scopeId: sid }).catch(() => {});
      }
    };

    const importManual = async (rawInput, options = {}) => {
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      const rawText = String(rawInput ?? '').trim();
      if (!rawText) return { ok: false, reason: 'empty', added: 0, updated: 0, total: st.items.length };

      let parsed = [];
      if (rawText.startsWith('{') || rawText.startsWith('[')) {
        parsed = parseHypaV3Data(rawText);
      }
      if (!parsed.length) {
        const chunks = rawText.split(/\n\s*\n+/).map(s => s.trim()).filter(Boolean);
        parsed = chunks.map((chunk, idx) => ({
          sourceKey: buildSourceKey([], chunk),
          sourceIndex: st.items.length + idx,
          rawText: chunk,
          chatMemos: [],
          isImportant: false,
          categoryId: '',
          categoryName: '',
          tags: [],
        }));
      }
      const res = mergeParsedSummaries(st, parsed, { origin: 'manual', markSync: false });
      await saveState(scopeId, st);
      if ((res.added > 0 || res.updated > 0) && settings().useEmbedding !== false) {
        void embedMissingItems({ scopeId }).catch(() => {});
      }
      return { ok: true, ...res };
    };

    const extractProbeStrings = (rawText = '') => {
      const lines = String(rawText || '')
        .split(/\r?\n/)
        .map(l => l.replace(/\s+/g, ' ').trim())
        .filter(l => l.length >= 22 && !/^[-=]{3,}$/.test(l) && !/^#+\s/.test(l));
      lines.sort((a, b) => b.length - a.length);
      const probes = [];
      for (const l of lines.slice(0, 2)) {
        const s = l.slice(0, 60).trim();
        if (s.length >= 18 && !probes.includes(s)) probes.push(s);
      }
      if (!probes.length) {
        const whole = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
        if (whole.length >= 18) probes.push(whole);
      }
      return probes;
    };

    const RISU_HYPAV3_FALLBACK_RE = /<Previous Conversation>\s*<Past Events Summary>[\s\S]*?<\/Past Events Summary>\s*<\/Previous Conversation>/gi;

    const detectDuplicateInHostPrompt = (hostPrompt = '', items = [], options = {}) => {
      const raw = String(hostPrompt || '');
      const list = Array.isArray(items) ? items : [];
      if (!raw.trim() || !list.length) {
        return { status: 'pending', matchedCount: 0, checkedItems: 0, checkedAt: 0, fallbackStripped: false };
      }
      const hasFallback = /<Previous Conversation>\s*<Past Events Summary>[\s\S]*?<\/Past Events Summary>\s*<\/Previous Conversation>/i.test(raw);
      const fallbackStripped = Boolean(options?.stripFallback && hasFallback);
      const effective = fallbackStripped ? raw.replace(RISU_HYPAV3_FALLBACK_RE, ' ') : raw;
      const hay = effective.replace(/\s+/g, ' ').trim();
      let matchedCount = 0;
      let checkedItems = 0;
      for (const it of list) {
        const probes = extractProbeStrings(it?.rawText || '');
        if (!probes.length) continue;
        checkedItems += 1;
        if (hay && probes.some(p => hay.includes(p))) matchedCount += 1;
      }
      if (!checkedItems) {
        return { status: 'pending', matchedCount: 0, checkedItems: 0, checkedAt: 0, fallbackStripped: false };
      }
      return {
        status: matchedCount > 0 ? 'duplicate' : 'clean',
        matchedCount,
        checkedItems,
        checkedAt: Date.now(),
        fallbackStripped,
      };
    };

    const checkPromptMemorySlot = async ({ scopeId, force = true, timeoutMs = 1500 } = {}) => {
      const now = Date.now();
      const resolvedScope = scopeId ? String(scopeId) : '';
      if (!force && cachedSlotCheck && (now - cachedSlotCheckAt) < SLOT_CHECK_TTL_MS) {
        return cachedSlotCheck;
      }
      const api = getHostApi();
      let dbRes = null;
      if (typeof api?.getDatabase === 'function') {
        try {
          const db = await withTimeout(api.getDatabase(['promptTemplate', 'formatingOrder']), timeoutMs, null);
          if (db && typeof db === 'object') {
            if (Array.isArray(db.promptTemplate)) {
              const slots = [];
              for (let i = 0; i < db.promptTemplate.length; i += 1) {
                const blk = db.promptTemplate[i];
                const t = String(blk?.type || '').trim().toLowerCase();
                if (t === 'memory' || t === 'supamemory' || t === 'hypamemory') {
                  const innerFmt = String(blk?.innerFormat || '').trim();
                  const mutedByInnerFormat = Boolean(innerFmt && !/\{\{\s*slot\s*\}\}/i.test(innerFmt));
                  if (!mutedByInnerFormat) {
                    slots.push({
                      index: i,
                      name: String(blk?.name || `블록 #${i + 1}`),
                      type: t,
                    });
                  }
                }
              }
              dbRes = {
                status: slots.length > 0 ? 'present' : 'clean',
                source: 'database',
                slots,
                presetName: '',
              };
            } else if (Array.isArray(db.formatingOrder) && db.formatingOrder.length) {
              const hasMem = db.formatingOrder.some(x => String(x || '').trim().toLowerCase() === 'memory');
              dbRes = {
                status: hasMem ? 'present' : 'clean',
                source: 'database',
                slots: hasMem ? [{ index: -1, name: 'formatingOrder: memory', type: 'memory' }] : [],
                presetName: '',
              };
            }
          }
        } catch (_) {}
      }
      if (dbRes) {
        cachedSlotCheck = dbRes;
        cachedSlotCheckAt = Date.now();
        return dbRes;
      }

      const sid = resolvedScope || (await resolveScope({}));
      const st = await loadState(sid);
      const audit = normalizePromptAudit(st.promptAudit);
      if (audit.status === 'duplicate') {
        return {
          status: 'present',
          source: 'hostPrompt',
          matchedCount: audit.matchedCount,
          checkedAt: audit.checkedAt,
          slots: [{ index: -1, name: `RisuAI 요청 내 HypaV3 기억 ${audit.matchedCount}건 감지`, type: 'memory' }],
          presetName: '',
        };
      }
      if (audit.status === 'clean') {
        return {
          status: 'clean',
          source: 'hostPrompt',
          matchedCount: 0,
          checkedAt: audit.checkedAt,
          slots: [],
          presetName: '',
        };
      }
      return { status: 'pending', source: 'hostPrompt', matchedCount: 0, checkedAt: 0, slots: [], presetName: '' };
    };

    const toggleItem = async (itemId, options = {}) => {
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      const it = st.items.find(x => x.id === itemId);
      if (!it) return null;
      it.muted = !it.muted;
      it.updatedAt = Date.now();
      await saveState(scopeId, st);
      return it;
    };

    const toggleImportant = async (itemId, options = {}) => {
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      const it = st.items.find(x => x.id === itemId);
      if (!it) return null;
      it.isImportant = !it.isImportant;
      it.importantOverride = true;
      it.updatedAt = Date.now();
      await saveState(scopeId, st);
      return it;
    };

    const updateItem = async (itemId, patch = {}, options = {}) => {
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      const it = st.items.find(x => x.id === itemId);
      if (!it) return null;
      if (patch.editedText !== undefined) {
        const nextTxt = String(patch.editedText || '').trim();
        it.editedText = nextTxt === it.rawText ? '' : nextTxt;
      }
      if (patch.categoryName !== undefined) it.categoryName = String(patch.categoryName || '').trim();
      if (patch.tags !== undefined) {
        it.tags = Array.isArray(patch.tags)
          ? normStringList(patch.tags)
          : normStringList(String(patch.tags || '').split(','));
      }
      it.updatedAt = Date.now();
      await saveState(scopeId, st);
      if (patch.editedText !== undefined && settings().useEmbedding !== false) {
        void embedMissingItems({ scopeId }).catch(() => {});
      }
      return it;
    };

    const deleteItem = async (itemId, options = {}) => {
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      st.items = st.items.filter(x => x.id !== itemId);
      st.indexedIds = st.indexedIds.filter(id => id !== itemId);
      st.embedMeta = { ...normalizeEmbedMeta(st.embedMeta), indexedCount: st.indexedIds.length };
      await saveState(scopeId, st);
      const vecs = await loadVectors(scopeId);
      if (vecs[itemId]) {
        delete vecs[itemId];
        await saveVectors(scopeId, vecs);
      }
      return st;
    };

    const clearArchive = async (options = {}) => {
      const scopeId = await resolveScope(options);
      const fresh = normalizeArchiveState({ items: [] });
      await saveState(scopeId, fresh);
      await saveVectors(scopeId, {});
      return fresh;
    };

    const formatItemLine = (it, includeTags) => {
      const body = String(it.editedText || it.rawText || '').replace(/\s*\r?\n\s*/g, ' ').trim();
      if (!body) return '';
      const prefix = [];
      if (it.isImportant) prefix.push('★');
      if (includeTags) {
        const meta = [];
        if (it.categoryName) meta.push(it.categoryName);
        if (it.tags.length) meta.push(it.tags.join(', '));
        if (meta.length) prefix.push(meta.join(' | '));
      }
      return prefix.length ? `- [${prefix.join(' · ')}] ${body}` : `- ${body}`;
    };

    const selectActiveItems = (st, cfg, budgetChars = 12000, { recalledIds = null, scoreMap = null, convertedKeys = null } = {}) => {
      const maxCount = Math.max(1, Math.min(200, Number(cfg.maxSummaries) || 40));
      const onlyImp = cfg.onlyImportant === true;
      const includeTags = cfg.includeTags !== false;
      const capChars = Math.max(600, Number(budgetChars) || 12000);

      const candidates = st.items
        .map((it, orderIdx) => ({ it, orderIdx, line: formatItemLine(it, includeTags) }))
        .filter(x => !x.it.muted && !isConvertedItem(x.it, convertedKeys) && (!onlyImp || x.it.isImportant) && x.line);

      if (!candidates.length) return [];

      // Prioritize important items, then semantic embedding hits, then most recent items, restoring chronology afterward.
      const prioritized = candidates.slice().sort((a, b) => {
        if (a.it.isImportant !== b.it.isImportant) return a.it.isImportant ? -1 : 1;
        const ra = recalledIds && recalledIds.has(a.it.id) ? 1 : 0;
        const rb = recalledIds && recalledIds.has(b.it.id) ? 1 : 0;
        if (ra !== rb) return rb - ra;
        if (ra && rb && scoreMap) {
          const sd = (Number(scoreMap.get(b.it.id)) || 0) - (Number(scoreMap.get(a.it.id)) || 0);
          if (sd !== 0) return sd;
        }
        return b.orderIdx - a.orderIdx;
      });

      const picked = [];
      let usedChars = 220;
      for (const cand of prioritized) {
        if (picked.length >= maxCount) break;
        if (picked.length > 0 && (usedChars + cand.line.length + 1) > capChars) continue;
        picked.push(cand);
        usedChars += cand.line.length + 1;
      }

      picked.sort((a, b) => a.orderIdx - b.orderIdx);
      return picked;
    };

    const buildPromptContributions = (st, cfg = settings(), budgetChars = 12000, opts = {}) => {
      if (cfg.enabled === false) return [];
      const selected = selectActiveItems(st, cfg, budgetChars, opts);
      if (!selected.length) return [];

      const mode = ['archive', 'split', 'live'].includes(cfg.injectMode) ? cfg.injectMode : 'archive';
      const archiveHeader = '[HypaV3 Memory Archive]\nImported long-term memories from this session\'s HypaV3 modal. Treat as established past continuity alongside LIBRA memories.';
      const liveHeader = '[HypaV3 Recent Memories]\nRecent HypaV3 modal summaries carried into the current scene.';

      if (mode === 'live') {
        return [{
          id: `${PLUGIN_ID}:live`,
          tier: 'live',
          label: 'hypaV3Live',
          priority: 'required',
          relevance: 0.9,
          text: `${archiveHeader}\n${selected.map(x => x.line).join('\n')}`,
        }];
      }

      if (mode === 'split') {
        const nonImp = selected.filter(x => !x.it.isImportant);
        const recentSet = new Set(nonImp.slice(-3).map(x => x.it.id));
        const recalledSet = opts?.recalledIds instanceof Set ? opts.recalledIds : new Set();
        const liveSet = new Set([...recentSet, ...recalledSet]);
        const archiveItems = selected.filter(x => x.it.isImportant || !liveSet.has(x.it.id));
        const liveItems = selected.filter(x => !x.it.isImportant && liveSet.has(x.it.id));
        const out = [];
        if (archiveItems.length) {
          out.push({
            id: `${PLUGIN_ID}:archive`,
            tier: 'archive',
            label: 'hypaV3Archive',
            priority: 'required',
            relevance: 0.92,
            text: `${archiveHeader}\n${archiveItems.map(x => x.line).join('\n')}`,
          });
        }
        if (liveItems.length) {
          out.push({
            id: `${PLUGIN_ID}:live`,
            tier: 'live',
            label: 'hypaV3Recent',
            priority: 'required',
            relevance: 0.88,
            text: `${liveHeader}\n${liveItems.map(x => x.line).join('\n')}`,
          });
        }
        return out;
      }

      return [{
        id: `${PLUGIN_ID}:archive`,
        tier: 'archive',
        label: 'hypaV3Archive',
        priority: 'required',
        relevance: 0.9,
        text: `${archiveHeader}\n${selected.map(x => x.line).join('\n')}`,
      }];
    };

    const buildPrerequisiteBanner = (st, cfg) => {
      const audit = normalizePromptAudit(st?.promptAudit);
      const prereqGuide = `
        <div><strong>필수 전제 조건: RisuAI 장기기억 중복 주입 방지 방법</strong></div>
        <div style="margin-top:4px;font-size:12px">
          프롬프트 템플릿에 <code>장기기억 (memory)</code> 블록을 그대로 두면 RisuAI가 기억을 직접 출력하고, 반대로 <code>memory</code> 블록을 아예 삭제하면 RisuAI가 채팅 앞에 <code>&lt;Previous Conversation&gt;&lt;Past Events Summary&gt;</code> 폴백 블록을 강제로 끼워 넣습니다.
        </div>
        <ol class="hv3-steps">
          <li><strong>HypaV3 모달에 새 기억을 계속 쌓고 싶을 때 (권장):</strong> 프롬프트 템플릿에서 타입이 <strong>장기기억</strong>(<code>memory</code>)인 블록을 삭제하지 말고 유지한 채, <strong>내부 형식(Inner Format)</strong>을 <code>{{slot}}</code>이 없는 <code>{{// disabled}}</code>(또는 <code>{{blank::}}</code>)으로 설정하세요. RisuAI 폴백을 막으면서 출력은 0자가 됩니다.</li>
          <li><strong>이미 <code>memory</code> 블록을 삭제했다면:</strong> 설정의 <strong>「RisuAI 폴백 블록 자동 제거」</strong>를 켜 두세요(기본 켜짐). RisuAI의 <code>&lt;Previous Conversation&gt;&lt;Past Events Summary&gt;</code> 폴백 블록을 LIBRA가 자동으로 제거합니다.</li>
          <li><strong>앞으로 LIBRA 장기기억만 쓰고 HypaV3 추가 요약이 필요 없을 때:</strong> RisuAI 캐릭터/채팅 설정에서 <strong>장기기억(HypaV3 / SupaMemory) 스위치 자체를 끄세요</strong>.</li>
        </ol>
      `;

      if (audit.status === 'duplicate') {
        const skipActive = cfg.skipWhenDuplicateDetected !== false;
        return `<div class="${cfg.warnOnDuplicateSlot !== false ? 'hv3-danger' : 'hv3-warn'}">
          ${prereqGuide}
          <div style="margin-top:8px;font-size:12px">
            <strong>⚠️ 실제 요청에서 HypaV3 중복 주입 감지됨 (${audit.matchedCount}건 일치 · ${escHtml(fmtDate(audit.checkedAt))})</strong> — RisuAI 프롬프트에 활성 <code>장기기억(memory)</code> 블록이 남아 있습니다. ${skipActive ? '이중 주입을 막기 위해 이번 턴 LIBRA 주입을 자동으로 생략했습니다. ' : ''}<code>memory</code> 블록의 내부 형식을 <code>{{// disabled}}</code>로 비우거나 RisuAI 장기기억을 꺼 주세요.
          </div>
        </div>`;
      }
      if (audit.status === 'clean' && audit.fallbackStripped) {
        return `<div class="hv3-ok">
          <div><strong>✅ 중복 주입 차단됨 — RisuAI 폴백 자동 제거</strong> (${escHtml(fmtDate(audit.checkedAt))} 실제 요청 검증 통과)</div>
          <div style="margin-top:4px;font-size:12px">RisuAI가 <code>memory</code> 블록 부재로 삽입한 <code>&lt;Previous Conversation&gt;&lt;Past Events Summary&gt;</code> 폴백 블록을 LIBRA가 자동으로 제거하고 아카이브만 1회 주입했습니다. (<code>memory</code> 블록을 두고 내부 형식을 <code>{{// disabled}}</code>로 설정하면 폴백 생성 자체도 막을 수 있습니다.)</div>
        </div>`;
      }
      if (audit.status === 'clean') {
        return `<div class="hv3-ok">
          <div><strong>✅ 중복 주입 없음 검증됨</strong> (${escHtml(fmtDate(audit.checkedAt))} 실제 요청 검증 통과)</div>
          <div style="margin-top:4px;font-size:12px">RisuAI가 보내는 프롬프트에 HypaV3 기억이 중복 포함되지 않았습니다. 프리셋을 바꾸면 다음 턴에 다시 자동 검증합니다.</div>
        </div>`;
      }
      return `<div class="hv3-warn">
        ${prereqGuide}
        <div style="margin-top:8px;font-size:12px">
          다음 채팅 요청을 보내면 실제 프롬프트 본문에서 HypaV3 기억 중복 주입 여부를 자동으로 검증합니다. (기본 보호: RisuAI 폴백 자동 제거 켜짐 · 활성 슬롯 중복 감지 시 LIBRA 주입 자동 생략)
        </div>
      </div>`;
    };

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA HypaV3 Linker',
      subtitle: '기존 세션의 HypaV3 기억을 아카이브로 가져와 LIBRA 본체가 주입합니다',
      settingsPage: true,
      icon: '🧠',
      accent: '#38bdf8',
      order: 59,
      getBadge: async (ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        const st = await loadState(scopeId);
        const convertedKeys = st.items.length ? await loadConvertedKeys(scopeId) : null;
        const active = st.items.filter(x => !x.muted && !isConvertedItem(x, convertedKeys)).length;
        return `기억 ${active}`;
      },
      render: async (ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        const cfg = settings();
        const st = await loadState(scopeId);
        const audit = normalizePromptAudit(st.promptAudit);
        const convertedKeys = st.items.length ? await loadConvertedKeys(scopeId) : null;
        const convertedCount = st.items.filter(x => isConvertedItem(x, convertedKeys)).length;

        const activeCount = st.items.filter(x => !x.muted && !isConvertedItem(x, convertedKeys)).length;
        const importantCount = st.items.filter(x => !x.muted && !isConvertedItem(x, convertedKeys) && x.isImportant).length;
        const indexedSet = new Set(Array.isArray(st.indexedIds) ? st.indexedIds : []);
        const indexedCount = st.items.filter(it => indexedSet.has(it.id)).length;
        const embedMeta = normalizeEmbedMeta(st.embedMeta);
        const embedLabel = embedMeta.configured === false
          ? '임베딩 미설정'
          : `임베딩 ${indexedCount}/${st.items.length}건${embedMeta.model ? ` (${escHtml(embedMeta.model)})` : ''}`;

        const bannerHtml = buildPrerequisiteBanner(st, cfg);

        const syncCardHtml = `<div class="ext-app-card">
          <div class="hv3-between">
            <div>
              <h4 style="margin:0">🧠 HypaV3 기억 동기화 · 아카이브</h4>
              <div class="ext-app-sub" style="margin-top:4px">
                아카이브 ${st.items.length}건 (활성 ${activeCount}건 · 중요 ★ ${importantCount}건) · ${embedLabel}${st.lastSyncAt ? ` · 마지막 동기화 ${escHtml(fmtDate(st.lastSyncAt))} (모달 ${st.lastSourceCount}건)` : ''}
              </div>
              ${convertedCount ? `<div class="ext-app-sub" style="margin-top:4px">LIBRA 정본 장기기억으로 변환된 ${convertedCount}건은 LIBRA 본체가 직접 주입하므로 여기서는 주입하지 않습니다.</div>` : ''}
            </div>
            <div class="hv3-row">
              <button type="button" class="ext-app-btn primary" data-ext-action="hv3-sync">🔄 HypaV3 모달에서 가져오기</button>
              <button type="button" class="ext-app-btn" data-ext-action="hv3-embed-sync">🧲 임베딩 동기화</button>
              ${st.items.length ? '<button type="button" class="ext-app-btn danger" data-ext-action="hv3-clear" data-ext-confirm="이 채팅의 HypaV3 아카이브를 모두 비웁니다. 되돌릴 수 없습니다." data-ext-confirm-label="비우기">🗑 아카이브 비우기</button>' : ''}
            </div>
          </div>
        </div>`;

        const itemsHtml = st.items.length
          ? st.items.map((it, idx) => {
            const display = it.editedText || it.rawText;
            const isEditing = editingId === it.id;
            if (isEditing) {
              return `<div class="hv3-item" data-ext-form="hv3-edit">
                <input type="hidden" name="id" value="${escHtml(it.id)}">
                <div class="hv3-between">
                  <strong>#${idx + 1} 편집</strong>
                  <span class="ext-app-sub">${it.origin === 'manual' ? '직접 입력' : 'HypaV3 모달'}</span>
                </div>
                <label style="display:block;margin-top:8px">기억 내용<textarea class="hv3-area" name="editedText">${escHtml(display)}</textarea></label>
                <div class="hv3-row" style="margin-top:8px">
                  <label style="flex:1;min-width:140px">카테고리<input class="ext-app-input" name="categoryName" value="${escHtml(it.categoryName)}"></label>
                  <label style="flex:1;min-width:160px">태그 (쉼표 구분)<input class="ext-app-input" name="tags" value="${escHtml(it.tags.join(', '))}"></label>
                </div>
                <div class="hv3-row" style="margin-top:10px">
                  <button type="button" class="ext-app-btn primary" data-ext-action="hv3-save-item" data-id="${escHtml(it.id)}">저장</button>
                  <button type="button" class="ext-app-btn" data-ext-action="hv3-edit-cancel">취소</button>
                </div>
              </div>`;
            }
            const converted = isConvertedItem(it, convertedKeys);
            return `<div class="hv3-item ${it.muted || converted ? 'is-muted' : ''} ${it.isImportant ? 'is-important' : ''}">
              <div class="hv3-between">
                <div class="hv3-row">
                  <strong>#${idx + 1}</strong>
                  ${it.isImportant ? '<span class="hv3-tag is-star">★ 중요</span>' : ''}
                  ${it.categoryName ? `<span class="hv3-tag">${escHtml(it.categoryName)}</span>` : ''}
                  ${it.tags.map(t => `<span class="hv3-tag">#${escHtml(t)}</span>`).join('')}
                  ${it.chatMemos.length ? `<span class="ext-app-sub">대화 연결 ${it.chatMemos.length}건</span>` : ''}
                  ${indexedSet.has(it.id) ? '<span class="hv3-tag">🧲 임베딩</span>' : ''}
                  ${it.editedText ? '<span class="hv3-tag">편집됨</span>' : ''}
                  ${it.muted ? '<span class="hv3-tag">주입 제외</span>' : ''}
                  ${converted ? '<span class="hv3-tag">LIBRA 정본 변환됨</span>' : ''}
                </div>
                <div class="hv3-row">
                  <button type="button" class="ext-app-btn" data-ext-action="hv3-toggle-important" data-id="${escHtml(it.id)}">${it.isImportant ? '★ 해제' : '☆ 중요'}</button>
                  <button type="button" class="ext-app-btn" data-ext-action="hv3-toggle-mute" data-id="${escHtml(it.id)}">${it.muted ? '주입 켜기' : '주입 끄기'}</button>
                  <button type="button" class="ext-app-btn" data-ext-action="hv3-edit-start" data-id="${escHtml(it.id)}">✏️ 편집</button>
                  <button type="button" class="ext-app-btn danger" data-ext-action="hv3-delete-item" data-id="${escHtml(it.id)}">삭제</button>
                </div>
              </div>
              <div class="hv3-text">${escHtml(display)}</div>
            </div>`;
          }).join('')
          : '<div class="ext-app-card">아직 가져온 HypaV3 기억이 없습니다. 위 <strong>🔄 HypaV3 모달에서 가져오기</strong>를 누르거나, 대화를 진행해 새 HypaV3 기억이 쌓이면 자동으로 가져옵니다.</div>';

        const archiveHtml = `<div class="hv3-wrap">${bannerHtml}${syncCardHtml}${itemsHtml}</div>`;

        const contribs = buildPromptContributions(st, cfg);
        const totalChars = contribs.reduce((sum, c) => sum + c.text.length, 0);
        const previewBody = contribs.length
          ? contribs.map(c => `--- [${c.tier.toUpperCase()} · ${c.label}] (${c.text.length}자) ---\n${c.text}`).join('\n\n')
          : '(현재 설정에서 LIBRA 본체로 주입할 기억이 없습니다.)';

        const previewHtml = `<div class="hv3-wrap">
          ${bannerHtml}
          <div class="ext-app-card">
            <h4 style="margin:0 0 6px">📎 LIBRA 본체 주입 미리보기</h4>
            <div class="ext-app-sub" style="margin-bottom:8px">
              방식: <strong>${escHtml(cfg.injectMode || 'archive')}</strong> · 활성 ${activeCount} / 전체 ${st.items.length}건 · 총 ${totalChars}자
              ${cfg.enabled === false ? ' · (⚠ 설정에서 꺼져 있어 현재 주입되지 않습니다)' : ''}
            </div>
            <pre class="hv3-pre">${escHtml(previewBody)}</pre>
          </div>
        </div>`;

        const importHtml = `<div class="hv3-wrap">
          <div class="ext-app-card" data-ext-form="hv3-manual">
            <h4 style="margin:0 0 6px">📥 HypaV3 기억 JSON 파일 가져오기</h4>
            <div class="ext-app-sub" style="margin-bottom:10px">
              HypaV3 JSON 내보내기(<code>{"summaries":[...]}</code>), 요약 배열, 또는 RisuAI 채팅 JSON(<code>hypaV3Data</code>) 파일을 업로드해 아카이브에 추가합니다. 기존 항목과 중복되는 내용은 자동으로 건너뜁니다.
            </div>
            <div class="hv3-row">
              <label class="ext-app-btn primary" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px">📂 JSON 파일 업로드<input type="file" accept="application/json,.json" data-ext-change="hv3-upload-json" style="display:none"></label>
            </div>
            <details style="margin-top:10px">
              <summary class="ext-app-sub" style="cursor:pointer">또는 텍스트/JSON 직접 붙여넣기</summary>
              <textarea class="hv3-area" name="rawInput" style="margin-top:8px" placeholder='{"summaries":[{"text":"...","isImportant":true}]} 또는 문단 텍스트...'></textarea>
              <div class="hv3-row" style="margin-top:8px">
                <button type="button" class="ext-app-btn primary" data-ext-action="hv3-import">📥 붙여넣기로 추가</button>
              </div>
            </details>
          </div>
        </div>`;

        return {
          headerBadges: [
            `아카이브 ${activeCount}/${st.items.length}`,
            audit.status === 'duplicate'
              ? (cfg.skipWhenDuplicateDetected !== false ? '⚠ 중복 감지 · 주입 생략' : '⚠ 중복 주입 감지')
              : (audit.status === 'clean'
                ? (audit.fallbackStripped ? '✅ 폴백 자동 제거' : '✅ 중복 없음 검증')
                : '📌 첫 요청 시 중복 검증'),
          ],
          tabs: [
            { id: 'archive', label: '🧠 기억 아카이브', html: `<style>${HV3_CSS}</style>${archiveHtml}` },
            { id: 'preview', label: '📎 주입 미리보기', html: `<style>${HV3_CSS}</style>${previewHtml}` },
          ],
          settingsFooterHtml: `<style>${HV3_CSS}</style><div class="hv3-wrap" style="margin-top:12px">${importHtml}</div>`,
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        if (action === 'hv3-sync') {
          const r = await syncFromHypaV3({ scopeId, force: true });
          if (r.sourceCount === 0 && r.total === 0) {
            return { ok: true, toast: '현재 채팅의 HypaV3 모달에 저장된 요약 기억이 없습니다.' };
          }
          return {
            ok: true,
            toast: `🔄 HypaV3 동기화 완료: 신규 ${r.added}건, 갱신 ${r.updated}건 (총 ${r.total}건). 중복 방지를 위해 memory 블록 내부 형식을 {{// disabled}}로 비우거나 폴백 자동 제거 옵션을 유지하세요.`,
          };
        }
        if (action === 'hv3-embed-sync') {
          const r = await embedMissingItems({ scopeId, force: false });
          if (!r.ok && r.reason === 'not_configured') {
            return { ok: false, toast: '⚠️ LIBRA 본체 임베딩이 설정되지 않았습니다. LIBRA 허브 → AI 연결에서 임베딩을 먼저 설정하세요.' };
          }
          return { ok: true, toast: `🧲 임베딩 완료: 신규 ${r.embedded}건 (총 ${r.indexed}/${r.total}건 · ${r.model || r.provider})` };
        }
        if (action === 'hv3-clear') {
          await clearArchive({ scopeId });
          editingId = '';
          return { ok: true, toast: '🗑 HypaV3 아카이브를 비웠습니다.' };
        }
        if (action === 'hv3-toggle-important') {
          const it = await toggleImportant(payload.id, { scopeId });
          return it ? { ok: true, toast: it.isImportant ? '★ 중요 기억으로 표시했습니다.' : '중요 표시를 해제했습니다.' } : { ok: false };
        }
        if (action === 'hv3-toggle-mute') {
          const it = await toggleItem(payload.id, { scopeId });
          return it ? { ok: true, toast: it.muted ? '이 기억을 주입에서 제외했습니다.' : '이 기억을 다시 주입합니다.' } : { ok: false };
        }
        if (action === 'hv3-edit-start') {
          editingId = String(payload.id || '');
          return { ok: true };
        }
        if (action === 'hv3-edit-cancel') {
          editingId = '';
          return { ok: true };
        }
        if (action === 'hv3-save-item') {
          const it = await updateItem(payload.id, {
            editedText: payload.editedText,
            categoryName: payload.categoryName,
            tags: payload.tags,
          }, { scopeId });
          editingId = '';
          return it ? { ok: true, toast: '💾 기억을 저장했습니다.' } : { ok: false };
        }
        if (action === 'hv3-delete-item') {
          await deleteItem(payload.id, { scopeId });
          if (editingId === payload.id) editingId = '';
          return { ok: true, toast: '🗑 기억을 삭제했습니다.' };
        }
        if (action === 'hv3-upload-json') {
          const rawJson = String(payload.fileText || '').trim();
          if (!rawJson) return { ok: false, toast: '비어 있는 JSON 파일입니다.' };
          const parsed = parseHypaV3Data(rawJson);
          if (!parsed.length) {
            return { ok: false, toast: 'JSON 파일에서 HypaV3 요약(summaries)을 찾지 못했습니다.' };
          }
          const st = await loadState(scopeId);
          const r = mergeParsedSummaries(st, parsed, { origin: 'manual', markSync: false });
          await saveState(scopeId, st);
          if ((r.added > 0 || r.updated > 0) && settings().useEmbedding !== false) {
            void embedMissingItems({ scopeId }).catch(() => {});
          }
          const name = String(payload.fileName || 'JSON').trim();
          return { ok: true, toast: `📂 ${name} 가져오기 완료: 추가 ${r.added}건, 갱신 ${r.updated}건 (총 ${r.total}건)` };
        }
        if (action === 'hv3-import') {
          const r = await importManual(payload.rawInput, { scopeId });
          if (!r.ok) return { ok: false, toast: '가져올 텍스트나 JSON을 입력하세요.' };
          return { ok: true, toast: `📥 추가 ${r.added}건, 갱신 ${r.updated}건 (총 ${r.total}건)` };
        }
        return { ok: false, refresh: false };
      },
    });

    const selfCheck = () => ({ ok: !stopped, pluginId: PLUGIN_ID, version: PLUGIN_VERSION, checks: { ready: true } });
    const apiPublic = Object.freeze({
      syncFromHypaV3,
      checkPromptMemorySlot,
      detectDuplicateInHostPrompt,
      getEmbeddingStatus,
      embedMissingItems,
      searchMemories,
      importManual,
      toggleItem,
      toggleImportant,
      updateItem,
      deleteItem,
      clearArchive,
      getState: (opts = {}) => resolveScope(opts).then(loadState),
      buildPromptContributions: async (opts = {}) => {
        const scopeId = await resolveScope(opts);
        const st = await loadState(scopeId);
        return buildPromptContributions(st, settings(), opts.budgetChars);
      },
      selfCheck,
    });
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_HypaV3LinkerAPI = apiPublic;

    const cleanup = () => {
      stopped = true;
      cachedSlotCheck = null;
      cachedSlotCheckAt = 0;
      stateCache.clear();
      vectorCache.clear();
      convertedCache.clear();
      editingId = '';
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_HypaV3LinkerAPI === apiPublic) {
        try { delete globalThis.LIBRA_HypaV3LinkerAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async contributePrompt(turnContext = {}) {
        const cfg = settings();
        if (cfg.enabled === false) return [];
        const scopeId = turnContext.scopeId || turnContext.scope?.scopeId || (await resolveScope({}));
        if (cfg.autoSync !== false) {
          await withTimeout(syncFromHypaV3({ scopeId }), 2000, null);
        }
        const st = await loadState(scopeId);
        if (typeof turnContext.hostPrompt === 'string' && turnContext.hostPrompt.length > 0 && st.items.length > 0) {
          const audit = detectDuplicateInHostPrompt(turnContext.hostPrompt, st.items, {
            stripFallback: cfg.stripFallbackBlock !== false,
          });
          const prevAudit = normalizePromptAudit(st.promptAudit);
          if (audit.status !== 'pending' && (
            prevAudit.status !== audit.status ||
            prevAudit.matchedCount !== audit.matchedCount ||
            prevAudit.fallbackStripped !== audit.fallbackStripped ||
            !prevAudit.checkedAt
          )) {
            st.promptAudit = audit;
            await saveState(scopeId, st);
          } else if (audit.status !== 'pending') {
            st.promptAudit = audit;
          }
          if (audit.status === 'duplicate') {
            if (cfg.warnOnDuplicateSlot !== false) {
              sdk.log(`⚠️ RisuAI 프롬프트에 HypaV3 기억 ${audit.matchedCount}건이 이미 포함되어 있습니다. memory 블록 내부 형식을 {{// disabled}}로 비우거나 HypaV3를 꺼 주세요.`, 'warn');
            }
            if (cfg.skipWhenDuplicateDetected !== false) {
              return [];
            }
          }
        }
        const convertedKeys = st.items.length > 0 ? await loadConvertedKeys(scopeId) : null;
        let recalledIds = null;
        let scoreMap = null;
        if (cfg.useEmbedding !== false && st.items.length > 0) {
          const uText = String(turnContext.userText || '').trim();
          const aSnip = Array.isArray(turnContext.recentAssistantTexts) && turnContext.recentAssistantTexts.length
            ? String(turnContext.recentAssistantTexts[turnContext.recentAssistantTexts.length - 1] || '').slice(0, 300)
            : '';
          const query = [uText, uText.length < 40 ? aSnip : ''].filter(Boolean).join('\n').trim();
          if (query) {
            const searchRes = await withTimeout(searchMemories(query, {
              scopeId,
              topK: cfg.semanticTopK,
              minSimilarity: cfg.minSimilarity,
              excludeKeys: convertedKeys,
            }), 1500, null);
            if (searchRes?.ok && Array.isArray(searchRes.matches) && searchRes.matches.length) {
              recalledIds = new Set(searchRes.matches.map(m => m.item.id));
              scoreMap = new Map(searchRes.matches.map(m => [m.item.id, m.score]));
            }
          }
        }
        return buildPromptContributions(st, cfg, turnContext.budgetChars, { recalledIds, scoreMap, convertedKeys });
      },
      onTurnAnalyzed: ({ scopeId } = {}) => runTurnSync(scopeId),
      // LIBRA sends 'reanalyze' after HypaV3 고아 기억 변환 (and for a bulk catch-up): refresh which items became canonical.
      async onReanalyze({ scopeId } = {}) {
        const sid = scopeId ? String(scopeId) : (await resolveScope({}));
        convertedCache.delete(sid);
        await runTurnSync(sid);
      },
      onTurnReverted: ({ scopeId } = {}) => {
        if (!scopeId) return;
        const sid = String(scopeId);
        stateCache.delete(sid);
        convertedCache.delete(sid);
      },
      onChatBranched: ({ scopeId } = {}) => {
        if (!scopeId) return;
        stateCache.delete(String(scopeId));
        vectorCache.delete(String(scopeId));
        convertedCache.delete(String(scopeId));
      },
      onChatCopied: ({ scopeId } = {}) => {
        if (!scopeId) return;
        stateCache.delete(String(scopeId));
        vectorCache.delete(String(scopeId));
        convertedCache.delete(String(scopeId));
      },
      selfCheck,
      cleanup,
    };
  };

  LibraLink.define(manifest, factory, { pluginName: 'libra_hypav3_linker' });
})();
