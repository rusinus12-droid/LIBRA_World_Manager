//@name libra_expanded_universe
//@display-name LIBRA Expanded Universe (EU)
//@author rusinus12-droid
//@api 3.0
//@version 2.4.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_expanded_universe.js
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
  // <libra-context>
  // Generated from sdk/libra-context.js by tools/sync-context.cjs
  const LibraContext = (() => {
    const rows = x => Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : [];
    const sensitive=/미공개|비밀|숨겨진|secret|hidden/i;
    const str = (v,n=96) => typeof v==='string' && !sensitive.test(v) ? v.replace(/\s+/g,' ').trim().slice(0,n) : '';
    const safe = v => !!v && !v.hidden && !v.private && !v.secret && v.visibility!=='미공개' && ![v.label,v.text,v.title,v.name,v.content,v.summary,typeof v==='string'?v:''].some(x=>typeof x==='string'&&sensitive.test(x));
    const state = snap => snap?.state || snap || {};
    const list = (xs,n=3) => rows(xs).filter(safe).map(x=>str(x.label||x.text||x.title||x.summary||x.name||x,72)).filter(Boolean).slice(0,n);
    const story = snap => {
      const s=state(snap), r=snap?.roadmapInfo?.roadmap||s.roadmap||snap?.roadmapInfo||{}, l=s.ledger||{};
      const protectedLabels=new Set(rows(s.weave?.threads).filter(x=>x&&(x.secret||x.hold)).map(x=>x.label));
      const active=x=>x&&!protectedLabels.has(x.label||x)&&!['paid','resolved','dropped','expired','dormant','hidden','closed'].includes(x.status);
      const beat=str(s.author?.nextBeats?.[0]||s.author?.nextBeat||s.nextBeat||s.currentBeat);
      return {beat,director:str(s.director?.sceneMandate||s.director?.note||s.directorNote),direction:str(s.steering?.direction||s.direction),
        short:str(r.shortTerm?.beats?.[0]||r.shortTerm?.objective||r.shortTerm||r.short)||beat,
        mid:str(r.midTerm?.objective||r.midTerm?.title||r.midTerm||r.mid),
        long:str(r.longTerm?.arc||r.longTerm?.title||r.longTerm||r.long),
        conflicts:list(rows(l.conflictTraces||s.conflicts).filter(active),4),
        threads:list(rows(l.payoffTracker||s.threads||s.foreshadowing||s.openHooks||l.openThreads).filter(x=>active(x)&&!['doNotResolveYet','continuityLock'].includes(x.kind)&&x.source!=='director'),4)};
    };
    const world = (snap,validation=snap?.validation) => {
      const s=state(snap), loc=str(s.meta?.lastLoc), b=s.book||{};
      const local=x=>!loc||x.name===loc||x.region===loc||x.location===loc||x.subject===loc||rows(x.regions).includes(loc);
      return {loc,clocks:list(rows(s.clocks).filter(x=>x&&!x.done&&(!x.status||x.status==='open'))),
        events:list(rows(s.events).filter(x=>x&&!x.closed).slice(-3).reverse()),
        ripples:list(rows(s.ripples).filter(x=>x&&!x.mended&&local(x)&&(validation?.activeRipples?.includes(x.id)??(x.permanent||x.category==='rule'||Number(s.meta?.lastTurnIdx||0)-Number(x.startTurn||0)<Number(x.durationTurns||10))))),
        items:rows(b.items).filter(safe).filter(local).slice(-4).map(x=>str([x.name,x.owner,x.status,x.location].filter(Boolean).join(' · '))),
        weather:str(rows(b.sky).find(x=>safe(x)&&x.name===loc&&x.time===s.timeline?.current)?.text,60),
        groups:rows(s.factions).filter(safe).filter(local).slice(0,3).map(x=>str(x.name)+(Number.isFinite(x.disposition)?' '+x.disposition:''))};
    };
    const validate=(snap,kind,scope)=>{
      const s=state(snap);
      if(!snap||snap.ok===false||scope&&[snap.scopeId,s.scopeId].some(x=>x&&x!==scope))return false;
      return !!({story:s.ledger||s.author,entity:s.entities,world:s.regions||s.rules||s.ripples}[kind])&&
        (!s.version||Number(s.version)<=({story:3,entity:2,world:2}[kind]));
    };
    const revision=snap=>{const v=state(snap);return [v.scopeId,v.version,v.updatedAt,v.meta?.lastTurnIdx,snap?.validation?.revision].join('|');};
    const join=parts=>[...new Set(parts.filter(Boolean))].join(' / ');
    const flight=()=>{const active=new Map();return (key,fn)=>{
      if(active.has(key))return active.get(key);
      const job=Promise.resolve().then(fn).finally(()=>active.delete(key));
      active.set(key,job);return job;
    };};
    return Object.freeze({schema:1,story,world,validate,revision,rows,str,safe,join,flight});
  })();
  // </libra-context>

  // LIBRA Expanded Universe (EU) v2.4.0
  // Proposes layered character & world lore entries by reading Entity Core, World Core,
  // Story Author, Overseer, long-term memory, and existing RisuAI canon/lorebook context.
  // Users can also write their own entries with built-in authoring guidelines, draft lint,
  // local auto-fix and an optional AI polish pass.
  // Approved entries are written ONLY into this chat's RisuAI lorebook (chat.localLore)
  // with keyword activation (alwaysActive: false), so RisuAI injects them only when triggered.
  // This plugin declares no prompt:* capability.

  const PLUGIN_ID = 'libra.expanded.universe';
  const PLUGIN_NAME = 'libra_expanded_universe';
  const PLUGIN_VERSION = '2.4.0';
  const STORAGE_KEY = 'state_v1';
  const LORE_ID_PREFIX = 'libra-eu:';
  const EVENT_LORE_PREFIX = 'libra-eu:ev:';
  const LORE_CACHE_MS = 8000;
  const BUDGET_CACHE_MS = 60000;
  const SIMILARITY_THRESHOLD = 0.46;

  const CATEGORIES = Object.freeze([
    { id: 'character', label: '인물 심층·과거사', icon: '🎭', desc: '인물의 내면·습관·약점·역린과 그 원인이 된 개인 과거사·사연 있는 소품' },
    { id: 'relation', label: '관계·접촉 역학', icon: '🧲', desc: '{{user}}의 특성·인연에 반응하는 감정(호감·애정·경멸·실망·경계)과 접촉·거리감 원리, 호칭·마찰선' },
    { id: 'place', label: '장소·지명 디테일', icon: '🗺️', desc: '지명 개요, 유명한 명물·특색, 내부 세부 스팟, AI 장면 활용 인사이트' },
    { id: 'world', label: '세력·세계 규칙', icon: '🏛️', desc: '세력·조직 이해관계, 생활 규칙, 비공식 금기, 소문, 사연 있는 오브젝트' }
  ]);
  const LEGACY_CAT_ALIAS = Object.freeze({ past: 'character', hook: 'relation', plot: 'world' });
  const CAT_MAP = Object.freeze(Object.fromEntries(CATEGORIES.map(c => [c.id, c])));

  const LIFECYCLE_META = Object.freeze({
    dormant: { label: '미발동', chipClass: '' },
    triggered: { label: '대화 감지됨', chipClass: 'is-warn' },
    canonized: { label: '정사 승격됨', chipClass: 'is-ok' }
  });

  const EVENT_LIFECYCLE_META = Object.freeze({
    draft: { label: '초안(대기)', chipClass: '' },
    armed: { label: '장전됨(로어북 활성)', chipClass: 'is-accent' },
    triggered: { label: '대화 감지됨', chipClass: 'is-warn' },
    resolved: { label: '종료됨(소진)', chipClass: 'is-ok' }
  });

  const EVENT_TRIGGER_MODES = Object.freeze([
    { id: 'conditional', label: '키워드·CBS 조건 발동', icon: '🎯', desc: '대화 키워드(및 선택 CBS 조건)가 맞을 때 발동' },
    { id: 'random', label: '돌발 확률 발동', icon: '🎲', desc: '키워드 일치 시 지정 확률(%)로 돌발 발생' },
    { id: 'armed', label: '다음 턴 즉시 투입', icon: '⚡', desc: '장전하면 다음 응답에 바로 사건이 전개되도록 주입 (1회 소진)' }
  ]);
  const EVENT_MODE_MAP = Object.freeze(Object.fromEntries(EVENT_TRIGGER_MODES.map(m => [m.id, m])));

  // User-facing authoring guidelines for manually written lorebook entries.
  // The same rules are used by draft linting and the AI polish prompt.
  const AUTHORING_GUIDE = Object.freeze({
    intro: 'AI 제안을 기다리지 않고 내가 원하는 설정을 직접 쓸 수 있습니다. 아래 기준을 지키면 EU가 채팅 로어북에 넣어도 장면마다 안정적으로 발동합니다.',
    principles: Object.freeze([
      '1항목 = 1가지 지속 설정. 이번 장면의 사건 요약이 아니라, 앞으로 여러 장면에서 반복 적용되는 사실·성향·규칙을 씁니다.',
      '{{user}}의 행동·대사·감정을 고정하지 않습니다. {{user}}는 성향·평판·관계의 대상으로만 언급하고, 실제 행동의 주체는 {{char}}와 주변 인물로 둡니다.',
      '기존 정사·로어북과 충돌·중복 금지. 캐릭터 카드 설명·시나리오·기존 로어북에 없는 새로운 이면과 디테일만 더합니다.',
      '키워드로만 켜지는 설정입니다. 대화에 주키(또는 주키+보조키)가 등장할 때만 주입되며, 항상 켜지는 설명서가 아닙니다.',
      '2~5문장, 200~600자 권장. 추상적 미사여구보다 장면에서 바로 쓸 수 있는 구체적 사실·인과·행동 경향을 씁니다.'
    ]),
    categories: Object.freeze({
      character: Object.freeze({
        write: Object.freeze(['과거의 원인 → 현재의 성향·습관·약점·역린', '사연 있는 소품·말버릇·특정 상황에서 드러나는 반응', '인물이 스스로를 어떻게 여기는지(자기서사)']),
        avoid: Object.freeze(['오늘 이 장면에서만 일어난 감정·행동', '{{user}}가 ~한다는 식의 행동 고정', '카드에 이미 있는 성격을 말만 바꾼 반복']),
        example: '비 오는 날이면 왼쪽 손목의 옛 흉터를 감추려 소매를 당긴다. 과거의 실패를 인정하지 않으려는 자존심 때문이며, 타인이 흉터를 알아보면 화제를 돌린다.'
      }),
      relation: Object.freeze({
        write: Object.freeze(['{{user}}의 어떤 면모·입장·인연 때문에 → 어떤 감정·가치관이 생겼고 → 어떻게 접촉하거나 거리를 두는가', '호칭·말투·마찰선·질투/경계의 조건', '관계가 깊어질 때와 끊길 때의 행동 원리']),
        avoid: Object.freeze(['{{user}}가 먼저 고백한다는 식의 사건 고정', '호감 수치만 있고 행동 근거가 없는 서술', '조연 한 명에게만 종속된 설정(범용이면 {{char}} 사용)']),
        example: '{{user}}가 약속을 가볍게 넘기지 않는 태도 때문에 {{char}}는 {{user}}를 믿을 수 있는 몇 안 되는 사람으로 여긴다. 그래서 사소한 용건을 핑계로 먼저 말을 걸지만, 실망할 일이 생기면 평소보다 짧고 딱딱한 말투로 거리를 둔다.'
      }),
      place: Object.freeze({
        write: Object.freeze(['지명의 기본 성격·분위기·시간대', '유명한 명물·먹거리·소문·금기', '내부 세부 스팟 2~3곳과 장면 활용 포인트']),
        avoid: Object.freeze(['한 장면에서만 쓰는 동선·사건', "지명 없이 '어떤 장소'로만 서술", '기존 로어북의 장소 설명을 그대로 반복']),
        example: '종탑 광장은 해 질 녘 종소리와 노점 등불로 유명하다. 광장 북쪽 계단은 전망이 트여 데이트 장소로, 남쪽 뒤뜰 벤치는 인적이 드물어 은밀한 대화에 쓰인다. 자정 이후에는 암묵적으로 불을 켜지 않는다.'
      }),
      world: Object.freeze({
        write: Object.freeze(['세력·조직의 목표·내부 구조·이해관계', '생활 규칙·비공식 금기·처벌·소문', '사연 있는 오브젝트·의식·거래 관행']),
        avoid: Object.freeze(['세계관 전체를 한 항목에 몰아넣기', '1회성 전쟁·재난 사건의 대본', '기존 규칙과 모순되는 예외']),
        example: '종지기 조합은 종탑 열쇠를 관리하며, 열쇠를 빌리려면 조합원 한 명의 보증이 필요하다. 자정 이후 종탑 출입은 금기로 여겨지고, 이를 어긴 사람은 다음 날 광장 노점에서 물건을 팔 수 없다는 소문이 돈다.'
      })
    }),
    keywordRules: Object.freeze([
      '주키는 대화에 실제로 등장할 2글자 이상의 고유명사·호칭·상황어로 2~4개.',
      '인물 이름처럼 흔한 주키는 보조키(AND)에 감정·상황·관계 단어 2~4개를 넣어 매 턴 오발동을 막습니다.',
      '지명은 보조키 없이(selective 끄기) 단독 발동을 권장합니다. 흔한 지명은 보조키를 붙이세요.',
      '1글자 단어(비, 밤, 눈, 손, 문)와 흔한 단어(시선, 기억, 생각, 사람)는 주키로 쓰지 않습니다.',
      '키에는 {{...}} CBS를 넣지 않습니다. 정규식은 정말 필요할 때만 사용합니다.'
    ]),
    mistakes: Object.freeze([
      Object.freeze({ bad: "'세라는 오늘 {{user}}를 보고 웃었다.'", good: "'세라는 긴장하거나 호감을 느낄 때 웃는 대신 손끝으로 옷깃을 만진다.'" }),
      Object.freeze({ bad: "'이번 장면에서 둘은 키스한다.'", good: "'{{char}}는 {{user}}와의 거리가 가까워지면 먼저 물러서지만, {{user}}가 한 걸음 더 다가오면 망설이다 받아들인다.'" }),
      Object.freeze({ bad: "'비', '밤', '눈'을 주키로 사용", good: "'빗소리', '자정', '눈보라'처럼 구체적으로" }),
      Object.freeze({ bad: '기존 카드의 성격을 길게 반복', good: '카드에 없는 과거사·습관·관계 원리를 추가' })
    ])
  });

  // High-frequency Korean/English words that cause excessive substring false positives as standalone primary keys.
  const COMMON_SUBSTRING_RISKS = new Set([
    '비', '밤', '눈', '손', '말', '길', '집', '문', '방', '물', '불', '빛', '앞', '뒤', '안', '밖',
    '속', '위', '아래', '옆', '끝', '전', '후', '때', '곳', '것', '수', '일', '점', '편',
    '시선', '기억', '생각', '마음', '사람', '시간', '오늘', '지금', '그냥', '정말', '소리', '얼굴',
    '표정', '느낌', '순간', '이유', '얘기', '대화', '질문', '대답', '목소리', '분위기', '상황',
    'the', 'and', 'for', 'but', 'not', 'you', 'all', 'can', 'her', 'his', 'she', 'him', 'one', 'day', 'night', 'eye', 'hand', 'time'
  ]);

  const EU_CSS = `
    .eu-wrap{display:flex;flex-direction:column;gap:12px}
    .eu-wrap>.ext-app-card{margin-bottom:0}
    .eu-cores{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:4px}
    .eu-core-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:var(--lb-fs-xs);border:1px solid var(--lb-line2);background:var(--lb-field);color:var(--lb-muted)}
    .eu-core-chip.is-on{border-color:color-mix(in srgb,var(--lb-ok) 45%,transparent);color:var(--lb-ok)}
    .eu-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
    .eu-kpi{display:flex;flex-direction:column;gap:2px;background:var(--lb-field);border:1px solid var(--lb-line);border-radius:var(--lb-r-md);padding:9px 11px;min-width:0}
    .eu-kpi b{font-size:var(--lb-fs-lg);font-weight:600;color:var(--lb-text);font-variant-numeric:tabular-nums}
    .eu-kpi span{font-size:var(--lb-fs-xs);color:var(--lb-muted)}
    .eu-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .eu-gap{margin-top:10px}
    .eu-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    .eu-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
    .eu-field{display:flex;flex-direction:column;gap:4px;margin-top:8px;font-size:var(--lb-fs-xs);color:var(--lb-muted)}
    .eu-area{width:100%;min-height:84px;padding:9px 11px;border-radius:var(--lb-r-sm);border:1px solid var(--lb-line2);background:var(--lb-field);color:var(--lb-text);font:inherit;font-size:var(--lb-fs-sm);line-height:var(--lb-lh);resize:vertical;outline:none}
    .eu-area:focus{border-color:var(--ext-accent)}
    .eu-card{border:1px solid var(--lb-line2);border-radius:12px;padding:12px;background:var(--lb-panel);margin-top:10px}
    .eu-card.is-off{opacity:.66}
    .eu-card.is-canon{border-color:color-mix(in srgb,var(--lb-ok) 40%,var(--lb-line2))}
    .eu-card-hd{display:flex;justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap;margin-bottom:6px}
    .eu-card-title{font-weight:600;font-size:var(--lb-fs-md);color:var(--lb-text)}
    .eu-chip{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;font-size:var(--lb-fs-cap);border:1px solid var(--lb-line2);color:var(--lb-muted);white-space:nowrap}
    .eu-chip.is-accent{border-color:var(--ext-accent);color:var(--ext-accent)}
    .eu-chip.is-key{border-color:color-mix(in srgb,var(--lb-blue) 45%,transparent);color:var(--lb-blue);background:color-mix(in srgb,var(--lb-blue) 8%,transparent)}
    .eu-chip.is-ok{border-color:color-mix(in srgb,var(--lb-ok) 45%,transparent);color:var(--lb-ok)}
    .eu-chip.is-warn{border-color:color-mix(in srgb,var(--lb-warn) 45%,transparent);color:var(--lb-warn)}
    .eu-chip.is-bad{border-color:color-mix(in srgb,var(--lb-bad) 50%,transparent);color:var(--lb-bad)}
    .eu-meta{font-size:var(--lb-fs-xs);color:var(--lb-muted)}
    .eu-body{font-size:var(--lb-fs-sm);color:var(--lb-text);white-space:pre-wrap;margin:6px 0}
    .eu-insight{margin:6px 0;padding:7px 10px;border-radius:var(--lb-r-sm);font-size:var(--lb-fs-xs);border:1px solid color-mix(in srgb,var(--lb-gold) 42%,transparent);background:color-mix(in srgb,var(--lb-gold) 8%,transparent);color:var(--lb-text)}
    .eu-insight b{color:var(--lb-gold)}
    .eu-note{font-size:var(--lb-fs-sm);color:var(--lb-muted);margin:6px 0 0}
    .eu-warn{border:1px solid color-mix(in srgb,var(--lb-warn) 45%,transparent);background:color-mix(in srgb,var(--lb-warn) 8%,transparent);border-radius:var(--lb-r-md);padding:9px 12px;font-size:var(--lb-fs-sm);margin:8px 0}
    .eu-warn.is-bad{border-color:color-mix(in srgb,var(--lb-bad) 50%,transparent);background:color-mix(in srgb,var(--lb-bad) 8%,transparent)}
    .eu-warn.is-ok{border-color:color-mix(in srgb,var(--lb-ok) 45%,transparent);background:color-mix(in srgb,var(--lb-ok) 7%,transparent)}
    .eu-lint{margin:6px 0;padding:7px 10px;border-radius:var(--lb-r-sm);font-size:var(--lb-fs-xs);border:1px solid color-mix(in srgb,var(--lb-warn) 40%,transparent);background:color-mix(in srgb,var(--lb-warn) 7%,transparent);color:var(--lb-text)}
    .eu-lint.is-bad{border-color:color-mix(in srgb,var(--lb-bad) 45%,transparent);background:color-mix(in srgb,var(--lb-bad) 8%,transparent)}
    .eu-sim{margin:8px 0 0;padding:8px 10px;border-radius:var(--lb-r-sm);font-size:var(--lb-fs-xs);border:1px solid color-mix(in srgb,var(--lb-blue) 40%,transparent);background:color-mix(in srgb,var(--lb-blue) 7%,transparent)}
    .eu-keys{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:6px 0}
    .eu-toggle{display:inline-flex;gap:6px;align-items:center;font-size:var(--lb-fs-xs);color:var(--lb-muted);cursor:pointer}
    .eu-edit{margin-top:8px;padding-top:8px;border-top:1px dashed var(--lb-line)}
    .eu-filterbar{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr);gap:8px;margin:10px 0}
    .eu-file-btn{position:relative;overflow:hidden;display:inline-flex;align-items:center}
    .eu-file-btn input[type=file]{position:absolute;inset:0;opacity:0;cursor:pointer}
    .eu-details summary{cursor:pointer;font-size:var(--lb-fs-xs);color:var(--lb-muted);margin-top:6px}
    .eu-pre{margin:6px 0 0;white-space:pre-wrap;background:var(--lb-field);border:1px solid var(--lb-line);border-radius:var(--lb-r-sm);padding:10px 12px;font:var(--lb-fs-xs)/1.55 var(--lb-font);color:var(--lb-text);max-height:240px;overflow:auto}
    .eu-quick-bar{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
    .eu-quick-chip{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:999px;font-size:var(--lb-fs-xs);border:1px solid color-mix(in srgb,var(--ext-accent) 45%,var(--lb-line2));background:color-mix(in srgb,var(--ext-accent) 10%,var(--lb-field));color:var(--lb-text);cursor:pointer}
    .eu-quick-chip:hover{border-color:var(--ext-accent);background:color-mix(in srgb,var(--ext-accent) 20%,var(--lb-field))}
    .eu-quick-chip.is-active{border-color:var(--ext-accent);background:var(--ext-accent);color:#0d1016;font-weight:600}
    .eu-auto-box{margin-top:10px;padding:10px 12px;border-radius:var(--lb-r-md);border:1px solid var(--lb-line2);background:var(--lb-field);display:flex;flex-direction:column;gap:8px}
    .eu-auto-box.is-on{border-color:color-mix(in srgb,var(--ext-accent) 50%,var(--lb-line2));background:color-mix(in srgb,var(--ext-accent) 7%,var(--lb-field))}
    .eu-guide{margin-top:10px;padding:11px 13px;border-radius:var(--lb-r-md);border:1px solid color-mix(in srgb,var(--ext-accent) 35%,var(--lb-line));background:color-mix(in srgb,var(--ext-accent) 6%,var(--lb-field))}
    .eu-guide summary{cursor:pointer;font-weight:600;font-size:var(--lb-fs-sm);color:var(--lb-text)}
    .eu-guide h5{margin:10px 0 4px;font-size:var(--lb-fs-xs);color:var(--ext-accent);letter-spacing:.02em}
    .eu-guide p{margin:4px 0;font-size:var(--lb-fs-xs);color:var(--lb-muted);line-height:1.6}
    .eu-guide ul{margin:4px 0 0 16px;padding:0;font-size:var(--lb-fs-xs);color:var(--lb-text);line-height:1.6}
    .eu-guide li{margin:3px 0}
    .eu-guide-cat{margin-top:8px;padding:8px 10px;border-radius:var(--lb-r-sm);border:1px solid var(--lb-line);background:var(--lb-panel)}
    .eu-guide-cat b{font-size:var(--lb-fs-xs);color:var(--lb-text)}
    .eu-guide-cat .eu-good{color:var(--lb-ok)}
    .eu-guide-cat .eu-bad{color:var(--lb-bad)}
    .eu-guide-example{margin-top:5px;padding:6px 8px;border-left:2px solid var(--ext-accent);background:var(--lb-field);border-radius:0 var(--lb-r-sm) var(--lb-r-sm) 0;font-size:var(--lb-fs-xs);color:var(--lb-text);line-height:1.55}
    .eu-check{margin-top:10px;padding:10px 12px;border-radius:var(--lb-r-md);border:1px solid var(--lb-line2);background:var(--lb-field)}
    .eu-check.is-ok{border-color:color-mix(in srgb,var(--lb-ok) 45%,transparent);background:color-mix(in srgb,var(--lb-ok) 7%,var(--lb-field))}
    .eu-check.is-warn{border-color:color-mix(in srgb,var(--lb-warn) 45%,transparent);background:color-mix(in srgb,var(--lb-warn) 7%,var(--lb-field))}
    .eu-check.is-bad{border-color:color-mix(in srgb,var(--lb-bad) 50%,transparent);background:color-mix(in srgb,var(--lb-bad) 8%,var(--lb-field))}
    .eu-check-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .eu-score{font-size:var(--lb-fs-sm);font-weight:600;color:var(--lb-text)}
    .eu-score.is-ok{color:var(--lb-ok)}
    .eu-score.is-warn{color:var(--lb-warn)}
    .eu-score.is-bad{color:var(--lb-bad)}
    .eu-score-bar{height:6px;border-radius:999px;background:var(--lb-line);overflow:hidden;margin:6px 0 8px}
    .eu-score-bar i{display:block;height:100%;border-radius:999px;background:var(--ext-accent)}
    .eu-check-issues{display:flex;flex-direction:column;gap:4px;font-size:var(--lb-fs-xs);line-height:1.55}
    .eu-check-issue.is-error{color:var(--lb-bad)}
    .eu-check-issue.is-warn{color:var(--lb-warn)}
    .eu-check-issue.is-tip{color:var(--lb-muted)}
    .eu-strengths{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
    .eu-draft-note{margin-top:8px;font-size:var(--lb-fs-xs);color:var(--lb-warn)}
    .eu-textarea-meta{margin-top:3px;font-size:var(--lb-fs-xs);color:var(--lb-muted)}
    @media (max-width:640px){.eu-grid2,.eu-grid3,.eu-filterbar{grid-template-columns:1fr}}
  `;

  const { escHtml: esc, clamp, fnv1a32, cloneValue, parseSalvageJson, stripThinkingAndFences } = LibraLink.utils.text;
  const { getHostApi, getDoc } = LibraLink.utils.host;
  const { createScopeLock } = LibraLink.utils.async;

  const now = () => Date.now();
  const toInt = (v, fallback = 0) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) ? n : fallback;
  };
  const normText = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim();
  const compact = (v, limit = 180) => {
    const s = normText(v).replace(/\s+/g, ' ');
    return s.length <= limit ? s : `${s.slice(0, Math.max(1, limit - 1)).trim()}…`;
  };
  const deepCopy = (v) => cloneValue(v, v);
  const estTokens = (text) => {
    const s = String(text || '');
    if (!s) return 0;
    const ko = (s.match(/[\uac00-\ud7af\u3130-\u318f\u3040-\u30ff\u4e00-\u9fff]/g) || []).length;
    return Math.ceil(ko * 0.9 + (s.length - ko) * 0.28);
  };
  const normalizeKeys = (raw) => {
    const parts = Array.isArray(raw) ? raw : String(raw ?? '').split(/[,\n;|/]+/);
    const seen = new Set();
    const out = [];
    for (const p of parts) {
      const k = String(p ?? '').trim();
      if (!k) continue;
      const sig = k.toLowerCase();
      if (seen.has(sig)) continue;
      seen.add(sig);
      out.push(k);
    }
    return out.slice(0, 12).join(',');
  };
  const splitKeys = (raw) => normalizeKeys(raw).split(',').map(s => s.trim()).filter(Boolean);
  const itemSig = (title, subject = '') => fnv1a32(`${String(subject || '').trim().toLowerCase()}|${String(title || '').trim().toLowerCase()}`).toString(36);
  const makeId = (prefix = 'eu') => `${prefix}_${now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const fmtDate = (ts) => {
    const d = new Date(Number(ts) || now());
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const validCat = (c) => {
    const mapped = LEGACY_CAT_ALIAS[c] || c;
    return CAT_MAP[mapped] ? mapped : 'character';
  };
  const catMeta = (c) => CAT_MAP[validCat(c)] || CATEGORIES[0];
  const validLifecycle = (v) => (LIFECYCLE_META[v] ? v : 'dormant');
  const validEventLifecycle = (v) => (EVENT_LIFECYCLE_META[v] ? v : 'draft');
  const validEventMode = (v) => (EVENT_MODE_MAP[v] ? v : 'conditional');
  const eventModeMeta = (v) => EVENT_MODE_MAP[validEventMode(v)] || EVENT_TRIGGER_MODES[0];

  // Character bi-gram Jaccard similarity for near-duplicate detection
  const toBigrams = (text) => {
    const s = String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    const set = new Set();
    if (s.length < 2) {
      if (s) set.add(s);
      return set;
    }
    for (let i = 0; i < s.length - 1; i += 1) set.add(s.slice(i, i + 2));
    return set;
  };
  const jaccardBigrams = (a, b) => {
    const sa = toBigrams(a);
    const sb = toBigrams(b);
    if (!sa.size || !sb.size) return 0;
    let inter = 0;
    for (const gram of sa) if (sb.has(gram)) inter += 1;
    const union = sa.size + sb.size - inter;
    return union ? inter / union : 0;
  };
  const bigramContainment = (a, b) => {
    const sa = toBigrams(a);
    const sb = toBigrams(b);
    const denom = Math.min(sa.size, sb.size);
    if (!denom) return 0;
    let inter = 0;
    for (const gram of sa) if (sb.has(gram)) inter += 1;
    return inter / denom;
  };
  const toContentTokens = (text) => {
    const raw = String(text || '').toLowerCase().replace(/\{\{[^}]+\}\}/g, ' ').match(/[\p{L}\p{N}]{2,}/gu) || [];
    const set = new Set();
    for (const w of raw) {
      if (COMMON_SUBSTRING_RISKS.has(w)) continue;
      set.add(w);
    }
    return set;
  };
  const tokenContainment = (a, b) => {
    const sa = toContentTokens(a);
    const sb = toContentTokens(b);
    const denom = Math.min(sa.size, sb.size);
    if (denom < 3) return 0;
    let inter = 0;
    for (const tok of sa) if (sb.has(tok)) inter += 1;
    return inter / denom;
  };
  const sharesKeyOrSubject = (aKeys, aSubj, bKeys, bSubj) => {
    const sa = String(aSubj || '').trim().toLowerCase();
    const sb = String(bSubj || '').trim().toLowerCase();
    if (sa && sb && sa.length >= 2 && (sa === sb || sa.includes(sb) || sb.includes(sa))) return true;
    const ka = splitKeys(aKeys).map(k => k.toLowerCase()).filter(k => k.length >= 2);
    const kb = new Set(splitKeys(bKeys).map(k => k.toLowerCase()).filter(k => k.length >= 2));
    if (ka.some(k => kb.has(k))) return true;
    if (sa && sa.length >= 2 && kb.has(sa)) return true;
    if (sb && sb.length >= 2 && ka.includes(sb)) return true;
    return false;
  };
  const findLorebookOverlap = (item, loreList = []) => {
    if (!item || !Array.isArray(loreList) || !loreList.length) return null;
    const candBody = String(item.content || item.premise || '');
    const candFull = `${item.subject || ''} ${item.title || ''} ${candBody}`;
    const candKeys = `${item.key || ''},${item.secondkey || ''}`;
    for (const l of loreList) {
      const loreBody = String(l.content || l.summary || '');
      const loreTitle = String(l.comment || '');
      const loreFull = `${loreTitle} ${loreBody}`;
      const loreKeys = `${l.key || ''},${l.secondkey || ''}`;
      if (!loreFull.trim()) continue;
      const sameScope = sharesKeyOrSubject(candKeys, item.subject || item.title, loreKeys, loreTitle);
      const jac = jaccardBigrams(candFull, loreFull);
      const bCont = bigramContainment(candBody, loreBody);
      const tCont = tokenContainment(candBody, loreBody);
      const titleJac = (item.title && loreTitle) ? jaccardBigrams(item.title, loreTitle) : 0;
      if (jac >= 0.44 || bCont >= 0.54 || (sameScope && (bCont >= 0.36 || tCont >= 0.36 || titleJac >= 0.48))) {
        return { comment: loreTitle || splitKeys(l.key)[0] || '기존 로어북', jac, bCont, tCont };
      }
    }
    return null;
  };

  // Keyword matching engine (mirrors RisuAI substring / regex / selective AND semantics)
  const testKeyList = (keysRaw, haystack, opts = {}) => {
    const keys = splitKeys(keysRaw);
    if (!keys.length) return { matched: false, hits: [] };
    const caseSensitive = Boolean(opts.caseSensitive);
    const useRegex = Boolean(opts.useRegex);
    const text = String(haystack || '');
    const lowerText = caseSensitive ? text : text.toLowerCase();
    const hits = [];
    for (const k of keys) {
      if (useRegex) {
        try {
          const re = new RegExp(k, caseSensitive ? '' : 'i');
          const m = text.match(re);
          if (m) hits.push(m[0] || k);
        } catch (_) {}
      } else {
        const needle = caseSensitive ? k : k.toLowerCase();
        if (needle && lowerText.includes(needle)) hits.push(k);
      }
    }
    return { matched: hits.length > 0, hits };
  };

  const matchEntryAgainstText = (item, haystack, opts = {}) => {
    const primary = testKeyList(item?.key, haystack, { caseSensitive: opts.caseSensitive, useRegex: item?.useRegex });
    if (!primary.matched) return { matched: false, primaryHits: [], secondaryHits: [] };
    if (item?.selective && splitKeys(item?.secondkey).length) {
      const secondary = testKeyList(item.secondkey, haystack, { caseSensitive: opts.caseSensitive, useRegex: item?.useRegex });
      return {
        matched: secondary.matched,
        primaryHits: primary.hits,
        secondaryHits: secondary.hits
      };
    }
    return { matched: true, primaryHits: primary.hits, secondaryHits: [] };
  };

  const lintEntryKeys = (item, worldCtx = null) => {
    const issues = [];
    const primary = splitKeys(item?.key);
    const secondary = item?.selective ? splitKeys(item?.secondkey) : [];
    const useRegex = Boolean(item?.useRegex);
    if (!primary.length) {
      issues.push({ level: 'error', msg: '주 활성화 키(key)가 비어 있습니다.' });
      return issues;
    }
    if (useRegex) {
      for (const k of [...primary, ...secondary]) {
        try { new RegExp(k); } catch (err) {
          issues.push({ level: 'error', msg: `정규식 오류 ("${k}"): ${err?.message || '구문 오류'}` });
        }
      }
    } else {
      const risky = [];
      for (const k of primary) {
        const low = k.toLowerCase();
        if (k.length <= 1 || COMMON_SUBSTRING_RISKS.has(low)) risky.push(k);
      }
      if (risky.length) {
        issues.push({
          level: 'warn',
          msg: `부분문자열 오발동 위험 키워드(${risky.slice(0, 3).join(', ')}): 다른 단어 일부에 겹쳐 과다 발동할 수 있습니다. 구체적 어휘로 늘리거나 보조키(AND)를 추가하세요.`
        });
      }
    }
    if (!secondary.length && worldCtx?.entities?.length) {
      const entityNames = new Set(worldCtx.entities.map(e => String(e.name || '').trim().toLowerCase()).filter(Boolean));
      const bareNames = primary.filter(k => entityNames.has(k.toLowerCase()));
      if (bareNames.length) {
        issues.push({
          level: 'warn',
          msg: `인물명(${bareNames.join(', ')}) 단독 발동: 해당 인물이 등장할 때마다 매 턴 주입됩니다. 상황/감정 보조키(AND)를 켜는 것을 권장합니다.`
        });
      }
    }
    if (item?.selective && !secondary.length) {
      issues.push({ level: 'warn', msg: '보조키(AND) 옵션이 켜져 있지만 보조키가 비어 있어 단일 키로 동작합니다.' });
    }
    if ([...primary, ...secondary].some(k => /\{\{[^}]+\}\}/.test(k))) {
      issues.push({ level: 'warn', msg: '활성화 키에 CBS({{...}})가 포함되어 있습니다. 키워드에는 실제 대화에 등장하는 평문 단어를 넣으세요.' });
    }
    const body = String(item?.content || '');
    if (body.includes('{{') || body.includes('}}')) {
      const openCnt = (body.match(/\{\{/g) || []).length;
      const closeCnt = (body.match(/\}\}/g) || []).length;
      if (openCnt !== closeCnt) {
        issues.push({ level: 'error', msg: `본문 CBS 중괄호 짝이 맞지 않습니다 ({{ ${openCnt}개 / }} ${closeCnt}개).` });
      }
      const blockOpens = (body.match(/\{\{#(?:if(?:-pure)?|each|func|pure_display)\b/gi) || []).length;
      const blockCloses = (body.match(/\{\{\/(?:if(?:-pure)?|each|func|pure_display)?\s*\}\}/gi) || []).length;
      if (blockOpens !== blockCloses) {
        issues.push({ level: 'error', msg: `본문 CBS 블록({{#if}} 등 ${blockOpens}개)과 닫는 태그({{/if}} 등 ${blockCloses}개)의 개수가 다릅니다.` });
      }
      if (/\{\{\s*(?:setvar|addvar|setdefaultvar)\s*::/i.test(body)) {
        issues.push({ level: 'warn', msg: '로어북 본문에 변수 변경 CBS({{setvar}}/{{addvar}})가 있습니다. 설정집에서는 읽기·분기 전용으로만 쓰는 것을 권장합니다.' });
      }
      if (worldCtx?.canon?.chatVarsChecked) {
        const knownVars = new Set((worldCtx.canon.chatVars || []).map(v => String(v.name || '').toLowerCase()));
        const usedVars = new Set();
        const gvRe = /\{\{\s*getvar\s*::\s*([^}:]+?)\s*\}\}/gi;
        let m;
        while ((m = gvRe.exec(body)) !== null) {
          const vn = String(m[1] || '').trim();
          if (vn) usedVars.add(vn);
        }
        const missingVars = [...usedVars].filter(vn => !knownVars.has(vn.toLowerCase()));
        if (missingVars.length) {
          issues.push({ level: 'warn', msg: `현재 채팅 변수(scriptstate)에 없는 CBS 변수(${missingVars.slice(0, 4).join(', ')})를 참조하고 있습니다.` });
        }
      }
    }
    const personaName = String(worldCtx?.canon?.userName || '').trim();
    if (personaName && personaName.length >= 2) {
      const pLow = personaName.toLowerCase();
      if (String(item?.subject || '').trim().toLowerCase() === pLow) {
        issues.push({ level: 'error', msg: `대상(subject)이 사용자 페르소나(${personaName})입니다. 페르소나는 {{user}}로 치환되므로 페르소나 자체를 NPC처럼 설정하지 마세요.` });
      }
      if (body.toLowerCase().includes(pLow)) {
        issues.push({ level: 'warn', msg: `본문에 사용자 페르소나 이름(${personaName})이 직접 적혀 있습니다. 범용 적용을 위해 {{user}} CBS로 표기하세요.` });
      }
    }
    const existingLore = worldCtx?.canon?.allNonEuLore || worldCtx?.canon?.nonEuLore || [];
    if (existingLore.length && body.length >= 20) {
      const overlap = findLorebookOverlap(item, existingLore);
      if (overlap) {
        issues.push({ level: 'warn', msg: `기존 RisuAI 로어북 "${compact(overlap.comment, 32)}" 항목과 내용이 유사합니다. 중복 설정인지 확인하세요.` });
      }
    }
    return issues;
  };

  const DEFAULT_SAFE_SECONDKEYS = Object.freeze({
    character: '과거,비밀,버릇,약속,진심',
    relation: '태도,신뢰,거리감,호감,경계',
    world: '규칙,관습,소문,거래,금기'
  });

  const autoFixEntrySpec = (item, worldCtx = null) => {
    const changes = [];
    const useRegex = Boolean(item?.useRegex);
    let primary = splitKeys(item?.key);
    let secondary = item?.selective ? splitKeys(item?.secondkey) : [];
    const stripCbsKey = (list) => list.map(k => k.replace(/\{\{[^}]+\}\}/g, '').trim()).filter(Boolean);
    const cleanedPrimary = stripCbsKey(primary);
    const cleanedSecondary = stripCbsKey(secondary);
    if (cleanedPrimary.length !== primary.length || cleanedSecondary.length !== secondary.length) {
      primary = cleanedPrimary;
      secondary = cleanedSecondary;
      changes.push('키워드 내 CBS 제거');
    }
    if (!useRegex && primary.length) {
      const safePrimary = primary.filter(k => k.length > 1 && !COMMON_SUBSTRING_RISKS.has(k.toLowerCase()));
      if (safePrimary.length !== primary.length) {
        if (safePrimary.length) {
          primary = safePrimary;
          changes.push('오발동 위험 주키 제거');
        } else if (item?.subject && String(item.subject).trim().length >= 2) {
          primary = [String(item.subject).trim()];
          changes.push('위험 주키를 대상 이름으로 대체');
        }
      }
    }
    let selective = Boolean(item?.selective);
    if (!secondary.length && worldCtx?.entities?.length) {
      const entityNames = new Set(worldCtx.entities.map(e => String(e.name || '').trim().toLowerCase()).filter(Boolean));
      const hasBareEntity = primary.some(k => entityNames.has(k.toLowerCase()));
      const cat = validCat(item?.category);
      if (hasBareEntity && cat !== 'place') {
        secondary = splitKeys(DEFAULT_SAFE_SECONDKEYS[cat] || DEFAULT_SAFE_SECONDKEYS.character);
        selective = true;
        changes.push('인물 단독 발동 방지 보조키(AND) 추가');
      }
    }
    if (selective && !secondary.length) {
      selective = false;
      changes.push('빈 보조키(AND) 옵션 해제');
    }
    let content = String(item?.content || '');
    let sceneInsight = String(item?.sceneInsight || '');
    const personaName = String(worldCtx?.canon?.userName || '').trim();
    if (personaName && personaName.length >= 2) {
      const escRe = personaName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const reTest = new RegExp(escRe, 'i');
      const reReplace = new RegExp(escRe, 'gi');
      if (reTest.test(content)) {
        content = content.replace(reReplace, '{{user}}');
        changes.push('본문 페르소나 실명 → {{user}} 치환');
      }
      if (sceneInsight && reTest.test(sceneInsight)) {
        sceneInsight = sceneInsight.replace(reReplace, '{{user}}');
      }
    }
    const patch = {
      key: normalizeKeys(primary),
      secondkey: selective ? normalizeKeys(secondary) : '',
      selective: Boolean(selective && secondary.length),
      content,
      sceneInsight
    };
    return { patch, changes };
  };

  const manifest = {
    id: PLUGIN_ID,
    name: 'Expanded Universe (EU)',
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '오버시어·엔티티·월드·스토리 작가 코어 및 기존 정사 로어북을 연계해 확장 설정을 제안하고, 사용자가 직접 쓴 로어북을 작성 가이드라인·초안 점검·자동 보정·AI 다듬기로 완성하며, 키워드 자동 보정·발동 시뮬레이션·정사 승격(Lifecycle)까지 지원하는 채팅 로어북 확장 관리자입니다.',
    order: { bucket: 'late', priority: 140 },
    capabilities: ['memory:read', 'memory:query', 'llm:aux', 'storage:scoped', 'ipc:send', 'ipc:receive', 'ui:slot'],
    allowedIpc: ['libra.entity.core', 'libra.world.core', 'libra.story.author', 'libra.ooc.assistant', 'libra.game.weaver.v3'],
    permissions: [
      { id: 'db', label: 'DB 읽기', reason: '채팅 로어북, 캐릭터 기본 설정 및 토큰 예산 확인' },
      { id: 'dbWrite', label: 'DB 쓰기', reason: '승인·직접 작성한 EU 설정을 채팅 로어북(키워드 발동)에 저장' }
    ],
    settings: [
      { key: 'autoSuggest', type: 'boolean', defaultValue: false, label: '주기 자동 제안 사용', description: '켜 두면 지정한 턴 주기마다 백그라운드에서 새 확장 설정을 자동으로 제안합니다.', section: '자동화' },
      { key: 'autoApply', type: 'boolean', defaultValue: false, label: '자동 제안 시 로어북 자동 반영', description: '켜 두면 주기 자동 제안(AI 생성) 중 안전 검증을 통과한 항목을 대기열을 거치지 않고 즉시 채팅 로어북(alwaysActive: false)에 반영합니다. 오류가 있는 항목은 대기열에 남습니다.', section: '자동화' },
      { key: 'suggestInterval', type: 'number', defaultValue: 6, min: 1, max: 50, step: 1, label: '자동화 실행 주기 (턴)', description: '몇 턴마다 자동 제안(및 자동 반영)을 실행할지 정합니다 (1~50턴).', section: '자동화' },
      { key: 'maxProposalsPerRun', type: 'number', defaultValue: 4, min: 1, max: 8, step: 1, label: '회당 최대 제안 수', section: '제안' },
      { key: 'maxPendingProposals', type: 'number', defaultValue: 12, min: 3, max: 40, step: 1, label: '대기열 최대 보관 수', section: '제안' },
      { key: 'defaultSelective', type: 'boolean', defaultValue: true, label: '보조 키(selective) 우선 제안', description: '흔한 이름만으로 매 턴 발동되는 것을 막기 위해 인물명 + 상황 키워드 조합을 우선 제안합니다.', section: '활성화 키' },
      { key: 'caseSensitive', type: 'boolean', defaultValue: false, label: '키워드 대소문자 구분', section: '활성화 키' },
      { key: 'trackLifecycle', type: 'boolean', defaultValue: true, label: '턴 분석 시 EU 발동 자동 감지', description: '대화에서 EU 항목의 키워드가 실제로 발동된 횟수와 턴을 기록해 정사 승격 판단을 돕습니다.', section: '생명주기' },
      { key: 'canonTagEnabled', type: 'boolean', defaultValue: true, label: '본문에 정사 우선 표기 추가', description: '기존 봇 설정(정사)과 충돌 시 정사를 우선하도록 본문 첫 줄에 표시합니다.', section: '로어북' },
      { key: 'canonTagText', type: 'string', defaultValue: '[EU 확장설정 · 기존 정사와 충돌 시 정사 우선]', label: '정사 우선 표기 문구', section: '로어북' },
      { key: 'loreFolderName', type: 'string', defaultValue: '', label: '로어북 폴더명 (선택)', description: '값을 넣으면 RisuAI 채팅 로어북 항목에 folder 태그를 부여합니다(비우면 기본 위치).', section: '로어북' },
      { key: 'loreInsertOrder', type: 'number', defaultValue: 80, min: -10000, max: 10000, step: 1, label: '로어북 삽입 순서 기준', description: '채팅 로어북 insertorder 시작 값입니다.', section: '로어북' },
      { key: 'autoSyncLore', type: 'boolean', defaultValue: true, label: '승인·수정 시 즉시 로어북 반영', section: '로어북' },
      { key: 'customGuideline', type: 'textarea', defaultValue: '', label: '추가 제안·AI 다듬기 가이드라인', description: 'AI 확장 설정 제안과 직접 작성한 초안의 AI 다듬기에 함께 적용됩니다.', placeholder: '예: 개그 요소보다는 심리적 긴장감과 과거 인연 위주로 제안해 줘. 능력치/전투 설정은 피하기.', wide: true, section: '제안' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 24 }
  };

  const defaultState = () => ({
    proposals: [],
    entries: [],
    events: [],
    dismissed: [],
    lastTurnIdx: 0,
    lastAutoTurnIdx: 0,
    lastAutoRun: { at: 0, turnIdx: 0, added: 0, autoApplied: 0, queued: 0, skippedDup: 0, source: '' },
    lore: { syncedAt: 0, sig: '', count: 0, written: {}, lastError: '', lastErrorAt: 0 }
  });

  const categoryFor=(r,ctx={})=>{
    const subject=String(r.subject||'').trim();
    if(CAT_MAP[r.category]||LEGACY_CAT_ALIAS[r.category])return validCat(r.category);
    if(subject&&ctx.places?.some(x=>(x?.name||x)===subject))return 'place';
    if(subject&&ctx.entities?.some(x=>x.name===subject))return /{{user}}|관계|약속/i.test(r.content)?'relation':'character';
    if(/길드|기사단|왕국|세력|유물|규칙|조직|법칙|관습|전설/.test(subject+' '+r.title))return 'world';
    if(/마을|도시|광장|항구|거리|골목|숲|시장|역$/.test(subject))return 'place';
    return /{{user}}|둘의 관계/i.test(r.content)?'relation':'character';
  };
  const normalizeEntry = (raw, isEntry = false) => {
    const r = raw && typeof raw === 'object' ? raw : {};
    const title = compact(r.title || '', 80);
    const subject = compact(r.subject || '', 48);
    const content = normText(r.content || '');
    const sceneInsight = compact(r.sceneInsight || r.insight || r.aiInsight || '', 260);
    const key = normalizeKeys(r.key || r.keys || '');
    const secondkey = normalizeKeys(r.secondkey || r.secondKey || r.secondaryKeys || '');
    const selective = Boolean(secondkey) && (r.selective !== false);
    const useRegex = Boolean(r.useRegex);
    const activationPercent = clamp(toInt(r.activationPercent ?? 100, 100), 1, 100, 100);
    const base = {
      id: String(r.id || makeId(isEntry ? 'e' : 'p')),
      private:r.private===true, pendingSync:!!r.pendingSync,
      requires:String(r.requires||'').slice(0,100),from:String(r.from||'').slice(0,20),until:String(r.until||'').slice(0,20),era:compact(r.era||'',24),
      category: categoryFor(r),
      subject,
      title,
      content,
      sceneInsight,
      key,
      secondkey,
      selective,
      useRegex,
      activationPercent,
      reason: compact(r.reason || '', 180),
      source: r.source === 'ai' ? 'ai' : (r.source === 'manual' ? 'manual' : (r.source === 'import' ? 'import' : 'heuristic')),
      parentId: String(r.parentId || ''),
      createdAt: Number(r.createdAt) || now(),
      updatedAt: Number(r.updatedAt) || now()
    };
    if (isEntry) {
      base.enabled = r.enabled !== false;
      base.edited = Boolean(r.edited);
      base.autoApplied = Boolean(r.autoApplied);
      base.lifecycle = validLifecycle(r.lifecycle);
      base.triggerCount = Math.max(0, toInt(r.triggerCount, 0));
      base.lastTriggeredTurn = Math.max(0, toInt(r.lastTriggeredTurn, 0));
      base.canonizedAt = Number(r.canonizedAt) || 0;
    } else {
      base.status = r.status === 'held' ? 'held' : 'pending';
    }
    return base;
  };

  const normalizeEvent = (raw) => {
    const r = raw && typeof raw === 'object' ? raw : {};
    const triggerMode = validEventMode(r.triggerMode);
    const key = normalizeKeys(r.key || r.keys || '');
    const secondkey = normalizeKeys(r.secondkey || r.secondKey || '');
    const defaultPct = triggerMode === 'random' ? 35 : 100;
    return {
      id: String(r.id || makeId('ev')),
      title: compact(r.title || '', 80),
      subject: compact(r.subject || '', 48),
      triggerMode,
      lifecycle: validEventLifecycle(r.lifecycle),
      premise: normText(r.premise || r.content || ''),
      branches: normText(r.branches || ''),
      aftermath: normText(r.aftermath || ''),
      key,
      secondkey,
      selective: Boolean(secondkey) && (r.selective !== false),
      useRegex: Boolean(r.useRegex),
      activationPercent: clamp(toInt(r.activationPercent ?? defaultPct, defaultPct), 1, 100, defaultPct),
      cbsCondition: compact(r.cbsCondition || '', 180),
      autoResolve: r.autoResolve !== false,
      source: r.source === 'ai' ? 'ai' : (r.source === 'manual' ? 'manual' : (r.source === 'import' ? 'import' : 'heuristic')),
      triggerCount: Math.max(0, toInt(r.triggerCount, 0)),
      lastTriggeredTurn: Math.max(0, toInt(r.lastTriggeredTurn, 0)),
      resolvedAt: Number(r.resolvedAt) || 0,
      createdAt: Number(r.createdAt) || now(),
      updatedAt: Number(r.updatedAt) || now()
    };
  };

  const normalizeState = (raw) => {
    const s = raw && typeof raw === 'object' ? raw : {};
    const l = s.lore && typeof s.lore === 'object' ? s.lore : {};
    return {
      versions:(Array.isArray(s.versions)?s.versions:[]).slice(-12),
      storyDate:String(s.storyDate||'').slice(0,60),
      dates:(Array.isArray(s.dates)?s.dates:[]).slice(-32),
      proposals: (Array.isArray(s.proposals) ? s.proposals : []).map(x => normalizeEntry(x, false)).filter(x => x.title && x.content),
      entries: (Array.isArray(s.entries) ? s.entries : []).map(x => normalizeEntry(x, true)).filter(x => x.title && x.content),
      events: (Array.isArray(s.events) ? s.events : []).map(normalizeEvent).filter(x => x.title && x.premise),
      dismissed: (Array.isArray(s.dismissed) ? s.dismissed : []).map(x => ({
        id: String(x?.id || makeId('d')),
        category: validCat(x?.category),
        subject: compact(x?.subject || '', 48),
        title: compact(x?.title || '', 80),
        content: normText(x?.content || ''),
        key: normalizeKeys(x?.key || ''),
        secondkey: normalizeKeys(x?.secondkey || ''),
        selective: Boolean(x?.selective),
        useRegex: Boolean(x?.useRegex),
        activationPercent: clamp(toInt(x?.activationPercent ?? 100, 100), 1, 100, 100),
        reason: compact(x?.reason || '', 180),
        sig: String(x?.sig || itemSig(x?.title || '', x?.subject || '')),
        dismissedAt: Number(x?.dismissedAt) || now()
      })).filter(x => x.title),
      lastTurnIdx: toInt(s.lastTurnIdx, 0),
      triggerUndo: Array.isArray(s.triggerUndo) ? s.triggerUndo.slice(-512) : [],
      lastAutoTurnIdx: toInt(s.lastAutoTurnIdx, 0),
      lastAutoRun: {
        at: Number(s.lastAutoRun?.at) || 0,
        turnIdx: toInt(s.lastAutoRun?.turnIdx, 0),
        added: toInt(s.lastAutoRun?.added, 0),
        autoApplied: toInt(s.lastAutoRun?.autoApplied, 0),
        queued: toInt(s.lastAutoRun?.queued, 0),
        skippedDup: toInt(s.lastAutoRun?.skippedDup, 0),
        source: String(s.lastAutoRun?.source || '')
      },
      lore: {
        syncedAt: Number(l.syncedAt) || 0,
        sig: String(l.sig || ''),
        count: toInt(l.count, 0),
        written: l.written && typeof l.written === 'object' ? { ...l.written } : {},
        lastError: String(l.lastError || ''),
        lastErrorAt: Number(l.lastErrorAt) || 0
      }
    };
  };

  // Uses LibraLink SDK's thinking-strip & truncated-JSON salvage parser, plus top-level array fallback
  const parseJsonPayload = (raw) => {
    const salvaged = parseSalvageJson(raw);
    if (salvaged) return salvaged;
    const cleaned = stripThinkingAndFences(raw);
    if (!cleaned) return null;
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart >= 0 && arrEnd > arrStart) {
      try {
        const parsed = JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
        if (Array.isArray(parsed)) return parsed;
      } catch (_) {}
    }
    return null;
  };

  const factory = (sdk) => {
    const withLock = createScopeLock();
    const stateCache = new Map();
    const loreCache = new Map();
    const budgetCache = { at: 0, key: '', value: null };
    const ctxCache = new Map();
    const editingProposal = new Set();
    const editingEntry = new Set();
    const editingEvent = new Set();
    const formMemo = new Map();
    const manualDraftMemo = new Map();
    const eventFormMemo = new Map();
    const filterMemo = new Map();
    const simResults = new Map();
    const inFlightGen = new Set();
    const inFlightEventGen = new Set();
    let exportPreview = '';
    let lastNotice = '';
    let stopped = false;
    const DOCK_BTN_ID = `${PLUGIN_ID}:dock`;
    const WIDGET_ID = `${PLUGIN_ID}:widget`;
    let disposeWidget = null;
    let widgetIndex = 0;
    let widgetFeedback = '';
    let widgetSyncTimer = null;
    let lastWidgetScope = '';

    const settings = () => sdk.settings.getAll();

    const withTimeout = (promise, ms, fallback = null) => {
      let timer = null;
      return Promise.race([
        Promise.resolve(promise).catch(() => fallback),
        new Promise(resolve => { timer = setTimeout(() => resolve(fallback), ms); })
      ]).finally(() => { if (timer) clearTimeout(timer); });
    };

    const readLiveChat = async () => {
      const api = getHostApi();
      if (!api) return { api: null, ci: 0, chi: 0, chat: null, character: null };
      try {
        const ci = typeof api.getCurrentCharacterIndex === 'function' ? Number(await api.getCurrentCharacterIndex()) || 0 : 0;
        const chi = typeof api.getCurrentChatIndex === 'function' ? Number(await api.getCurrentChatIndex()) || 0 : 0;
        let character = null;
        if (typeof api.getCharacterFromIndex === 'function') {
          character = await api.getCharacterFromIndex(ci).catch(() => null);
        }
        if (!character && typeof api.getCharacter === 'function') {
          character = await api.getCharacter().catch(() => null);
        }
        let chat = typeof api.getChatFromIndex === 'function' ? await api.getChatFromIndex(ci, chi) : null;
        if (!chat && character) chat = character?.chats?.[chi] || null;
        return { api, ci, chi, chat: chat || null, character: character || null };
      } catch (err) {
        return { api, ci: 0, chi: 0, chat: null, character: null, error: String(err?.message || err) };
      }
    };

    const readActivePersona = async (live) => {
      const api = live?.api;
      const chat = live?.chat;
      if (!api || typeof api.getDatabase !== 'function') return { userName: '', userDesc: '' };
      try {
        const db = await api.getDatabase(['username', 'personas', 'selectedPersona', 'userNote', 'personaPrompt']).catch(() => null);
        if (!db) return { userName: '', userDesc: '' };
        const personas = Array.isArray(db.personas) ? db.personas : [];
        const bindKey = String(chat?.bindedPersona || '').trim();
        let activeP = bindKey && personas.length ? personas.find(p => p && String(p.id || '') === bindKey) : null;
        const selIdx = Number(db.selectedPersona);
        if (!activeP && Number.isInteger(selIdx) && selIdx >= 0) activeP = personas[selIdx] || null;
        const userName = compact(activeP?.name || db.username || '', 48);
        const userDesc = compact(activeP?.personaPrompt || activeP?.note || activeP?.description || db.personaPrompt || db.userNote || '', 220);
        return { userName, userDesc };
      } catch (_) {
        return { userName: '', userDesc: '' };
      }
    };

    const resolveScope = async (ctx = {}) => {
      const direct = String(ctx?.scopeId || ctx?.scope?.rawScopeId || ctx?.scope?.scopeId || '').trim();
      if (direct) return direct;
      if (sdk.isConnected()) {
        try {
          const s = await withTimeout(sdk.memory.getScope(), 1200, null);
          if (s?.rawScopeId || s?.scopeId) return String(s.rawScopeId || s.scopeId);
        } catch (_) {}
      }
      const live = await withTimeout(readLiveChat(), 800, null);
      if (live?.chat?.id) return String(live.chat.id);
      return 'global';
    };

    const loadState = async (scopeId) => {
      if (stateCache.has(scopeId)) return deepCopy(stateCache.get(scopeId));
      const saved = await sdk.storage.getItem(STORAGE_KEY, scopeId).catch(() => null);
      const st = normalizeState(saved || defaultState());
      stateCache.set(scopeId, deepCopy(st));
      return st;
    };

    const saveState = async (scopeId, st) => {
      const norm = normalizeState(st);
      await sdk.storage.setItem(STORAGE_KEY, norm, scopeId);
      stateCache.set(scopeId, deepCopy(norm));
      ctxCache.delete(scopeId);
      scheduleDockWidgetSync(scopeId);
      return norm;
    };

    // Strict chat-to-scope match: prevents writing into a different chat when scopeId is global or composite
    const chatMatches = (chat, scopeId) => {
      if (!chat) return false;
      const cid = String(chat.id || '').trim();
      const sid = String(scopeId || '').trim();
      if (!sid || sid === 'global') return !cid;
      if (!cid) return true;
      if (cid === sid) return true;
      return sid.endsWith(`:${cid}`) || sid.endsWith(`/${cid}`);
    };

    // ── 4-Core IPC + Existing Canon/Lorebook Context Collector ──
    const safeIpc = async (extId, channel, payload, timeoutMs = 2200) => {
      const res = await withTimeout(
        sdk.ipc.post(extId, channel, payload, { timeoutMs }),
        timeoutMs + 250,
        null
      );
      if (!res || typeof res !== 'object') return null;
      if (Array.isArray(res.results)) return res.results[0]||null;
      return res;
    };

    const isPersonaEntity = (e, userName = '') => {
      if (!e || typeof e !== 'object') return false;
      if (e.isUser === true || e.isPersona === true || e.isPlayer === true) return true;
      const idLow = String(e.id || '').trim().toLowerCase();
      if (idLow === 'user' || idLow === '{{user}}' || idLow === 'persona') return true;
      const roleLow = String(e.role || e.archetype || '').trim().toLowerCase();
      if (/^(?:user|player|persona|페르소나|유저|플레이어)$/.test(roleLow)) return true;
      const uLow = String(userName || '').trim().toLowerCase();
      const nLow = String(e.name || '').trim().toLowerCase();
      if (uLow && nLow && (nLow === uLow || idLow === uLow)) return true;
      return false;
    };

    const summarizeEntities = (snap, userName = '') => {
      const st = snap?.state || snap?.rawState || {};
      const list = Array.isArray(st?.entities)
        ? st.entities
        : (st?.entities && typeof st.entities === 'object' ? Object.values(st.entities) : []);
      return list
        .filter(e => e && !e.hidden && (e.name || e.id) && !isPersonaEntity(e, userName))
        .slice(0, 12)
        .map(e => ({
          name: compact(e.name || e.id || '', 40),
          role: compact(e.role || e.archetype || '', 40),
          summary: LibraContext.str(e.summary||e.profile?.coreMind||e.profile?.selfNarrative||e.traits||e.status,120),
          speech: LibraContext.str(e.profile?.voice||e.speech||e.tone,60),
          motive: LibraContext.str(e.profile?.agenda||e.motive||e.goal,80)
        }));
    };

    const summarizeWorld = (snap) => {
      const st = snap?.state || {};
      const asList = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []));
      let tone = '';
      if (typeof st?.codex?.tone === 'string' && st.codex.tone.trim()) tone = compact(st.codex.tone, 48);
      else if (typeof st?.tone === 'string' && st.tone.trim()) tone = compact(st.tone, 48);
      else if (typeof st?.genre === 'string' && st.genre.trim()) tone = compact(st.genre, 48);
      else if (st?.genre?.weights && typeof st.genre.weights === 'object') {
        const topGenres = Object.entries(st.genre.weights)
          .filter(([, w]) => Number(w) > 0)
          .sort((a, b) => Number(b[1]) - Number(a[1]))
          .slice(0, 2)
          .map(([g]) => g.replace(/_/g, ' '));
        tone = compact(topGenres.join(', '), 48);
      }
      const factionRows = asList(st?.factions).slice(0, 6);
      const factions = factionRows.map(f => {
        const name = compact(f?.name || f?.label || (typeof f === 'string' ? f : ''), 42);
        if (!name) return '';
        const disp = Number(f?.disposition || 0);
        if (Math.abs(disp) >= 18) return `${name} (${disp > 0 ? `+${disp}` : disp})`;
        return name;
      }).filter(Boolean);
      const ripples = asList(st?.ripples)
        .filter(r => r && !r.mended && (r.text || r.subject))
        .slice(0, 4)
        .map(r => compact(`${r.subject ? `${r.subject}: ` : ''}${r.text || ''}`, 70))
        .filter(Boolean);
      return {
        location: compact(String(st?.meta?.lastLoc || st?.location || st?.currentLocation || st?.scene?.location || '').split(/\s*>\s*/).filter(Boolean).pop() || '', 60),
        time: compact(st?.timeline?.current || st?.meta?.lastTime || st?.time || st?.scene?.time || '', 40),
        tone,
        regions: asList(st?.regions).slice(0, 6).map(r => compact(r?.name || r?.label || (typeof r === 'string' ? r : ''), 40)).filter(Boolean),
        factions,
        rules: asList(st?.rules).filter(r => !r?.hidden && r?.kind !== 'condition').slice(0, 6).map(r => compact(r?.text || r?.rule || r?.name || (typeof r === 'string' ? r : ''), 70)).filter(Boolean),
        clocks: asList(st?.clocks).filter(c => c?.status !== 'resolved').slice(0, 4).map(c => compact(c?.label || c?.name || (typeof c === 'string' ? c : ''), 60)).filter(Boolean),
        ripples
      };
    };

    const summarizeStory = snap => LibraContext.story(snap);

    const summarizeOverseer = (res) => {
      if (!res?.ok) return null;
      const rawFindings = Array.isArray(res.findings)
        ? res.findings
        : (Array.isArray(res.openIssues) ? res.openIssues : (Array.isArray(res.items) ? res.items : []));
      const findings = rawFindings
        .filter(f => f && f.status !== 'resolved' && f.status !== 'dismissed')
        .slice(0, 5)
        .map(f => compact(typeof f === 'string' ? f : (f.summary || f.title || f.message || f.text || ''), 100))
        .filter(Boolean);
      return {
        healthScore: res.healthScore,
        openFindings: toInt(res.openFindings, findings.length),
        pendingProposals: toInt(res.pendingProposals, 0),
        findings
      };
    };

    const readCanonContext = (live, persona = null) => {
      const ch = live?.character || null;
      const chat = live?.chat || null;
      const charName = compact(ch?.name || '', 48);
      const charDesc = compact(ch?.desc || ch?.description || '', 260);
      const scenario = compact(ch?.scenario || '', 200);
      const userName = compact(persona?.userName || '', 48);
      const userDesc = compact(persona?.userDesc || '', 220);
      const globalLore = Array.isArray(ch?.globalLore) ? ch.globalLore : [];
      const localLore = Array.isArray(chat?.localLore) ? chat.localLore : [];
      const allNonEuLore = [...localLore, ...globalLore]
        .filter(e => e && !String(e?.id || '').startsWith(LORE_ID_PREFIX) && (e.content || e.comment))
        .slice(0, 200)
        .map(e => ({
          comment: compact(e.comment || '', 60),
          key: normalizeKeys(e.key || ''),
          secondkey: normalizeKeys(e.secondkey || ''),
          summary: compact(e.content || '', 180),
          content: normText(e.content || '').slice(0, 1200)
        }));
      const nonEuLore = allNonEuLore.slice(0, 32);
      const varMap = new Map();
      const addVar = (rawKey, rawVal) => {
        const name = String(rawKey || '').trim().replace(/^\$/, '');
        if (!name || name.startsWith('__') || name.startsWith('libra_') || name.startsWith('risu_')) return;
        const valStr = compact(rawVal ?? '', 40);
        const isNumeric = valStr !== '' && !Number.isNaN(Number(valStr));
        varMap.set(name.toLowerCase(), { name, value: valStr, isNumeric });
      };
      if (typeof ch?.defaultVariables === 'string' && ch.defaultVariables.trim()) {
        for (const ln of ch.defaultVariables.split(/\r?\n/)) {
          const eq = ln.indexOf('=');
          if (eq > 0) addVar(ln.slice(0, eq), ln.slice(eq + 1));
        }
      }
      const rawScriptState = (chat?.scriptstate && typeof chat.scriptstate === 'object') ? chat.scriptstate : null;
      if (rawScriptState) {
        for (const [k, v] of Object.entries(rawScriptState)) addVar(k, v);
      }
      const chatVars = [...varMap.values()].slice(0, 24);
      return { charName, charDesc, scenario, userName, userDesc, nonEuLore, allNonEuLore, chatVars, chatVarsChecked: Boolean(chat || ch) };
    };

    const matchLoreForPlace = (name, nonEuLore = []) => {
      const target = String(name || '').trim().toLowerCase();
      if (!target || target.length < 2) return null;
      return nonEuLore.find(l => {
        const keys = splitKeys(l.key).map(k => k.toLowerCase());
        const cmt = String(l.comment || '').toLowerCase();
        return keys.some(k => k === target || k.includes(target) || target.includes(k)) || cmt.includes(target);
      }) || null;
    };

    const extractKnownPlaces = (world, canon) => {
      const seen = new Set();
      const out = [];
      const nonEu = canon?.nonEuLore || [];
      const addPlace = (rawName, fallbackLore = null) => {
        const name = compact(rawName || '', 48);
        if (!name || name.length < 2) return;
        const low = name.toLowerCase();
        if (seen.has(low)) return;
        seen.add(low);
        const lore = fallbackLore || matchLoreForPlace(name, nonEu);
        out.push({
          name,
          fromLore: Boolean(lore),
          loreComment: lore?.comment || '',
          loreSummary: lore?.summary || ''
        });
      };
      if (world?.location) addPlace(world.location);
      for (const r of (world?.regions || [])) addPlace(r);
      // Also surface place-like entries from existing lorebook so EU can build on them
      const placeCue = /(거리|광장|공원|마을|도시|구역|골목|성|탑|숲|산|바다|강|호수|항구|역|카페|주점|여관|학교|학원|신전|사원|시장|상점|호텔|옥상|정원|도서관|박물관|다리|해변|섬|온천|극장|라운지|아지트|district|street|plaza|park|town|city|tower|forest|cafe|tavern|school|temple|market|harbor|station|bridge|garden|roof)/i;
      for (const l of nonEu) {
        if (placeCue.test(l.comment) || placeCue.test(l.key) || placeCue.test(l.summary)) {
          const primaryName = splitKeys(l.key)[0] || l.comment;
          addPlace(primaryName, l);
        }
      }
      return out.slice(0, 12);
    };

    const emptyWorldContext = (scopeId) => ({
      scopeId,
      cores: { entity: false, world: false, story: false, overseer: false },
      lastScene: '',
      turnCount: 0,
      entities: [],
      world: { location: '', time: '', tone: '', regions: [], factions: [], rules: [], clocks: [], ripples: [] },
      places: [],
      story: { beat: '', director: '', conflicts: [], threads: [] },
      overseer: null,
      canon: { charName: '', charDesc: '', scenario: '', userName: '', userDesc: '', nonEuLore: [], allNonEuLore: [], chatVars: [], chatVarsChecked: false },
      recentTurns: []
    });

    const inFlight=LibraContext.flight();
    const collectWorldContext=(scopeId,opts={})=>inFlight(JSON.stringify([scopeId,!!opts.fast,!!opts.fresh]),()=>readContext(scopeId,opts).then(async ctx=>{
      const st=await loadState(scopeId);
      const approved=st.entries.filter(e=>!e.pendingSync&&e.lifecycle!=='canonized'&&available(e,st.entries,st.storyDate)&&LibraContext.safe(e)&&!e.useRegex&&!e.selective&&Number(e.activationPercent??100)===100)
        .slice(0,24).map(e=>({title:e.title,key:e.key,category:e.category}));
      return {...ctx,approved};
    }));
    const readContext = async (scopeId, opts = {}) => {
      const cached = ctxCache.get(scopeId);
      if (!opts.fresh && cached && now() - cached.at < 10000) return cached.data;
      const livePromise = withTimeout(readLiveChat(), opts.fast ? 700 : 1400, null);
      if (!sdk.isConnected()) {
        const live = await livePromise;
        const persona = await withTimeout(readActivePersona(live), opts.fast ? 500 : 1000, null);
        const base = emptyWorldContext(scopeId);
        base.canon = readCanonContext(live, persona);
        base.places = extractKnownPlaces(base.world, base.canon);
        return base;
      }
      const ipcMs = opts.fast ? 800 : 2200;
      const memMs = opts.fast ? 1000 : 4000;
      const [live, memSnap, turnsRes, entitySnap, worldSnap, storySnap, overseerRes] = await Promise.all([
        livePromise,
        withTimeout(sdk.memory.getSnapshot({ scopeId }), memMs, null),
        withTimeout(sdk.memory.getTurns({ scopeId, limit: 10 }), memMs, null),
        safeIpc('libra.entity.core', 'overseer', { cmd: 'getSnapshot', scopeId }, ipcMs),
        safeIpc('libra.world.core', 'overseer', { cmd: 'getSnapshot', scopeId }, ipcMs),
        safeIpc('libra.story.author', 'overseer', { cmd: 'getSnapshot', scopeId }, ipcMs),
        safeIpc('libra.ooc.assistant', 'overseer:status', { scopeId, includeFindings: true }, ipcMs)
      ]);
      const persona = await withTimeout(readActivePersona(live), opts.fast ? 500 : 1000, null);
      const turnRows = Array.isArray(turnsRes) ? turnsRes : (Array.isArray(turnsRes?.turns) ? turnsRes.turns : (Array.isArray(turnsRes?.items) ? turnsRes.items : []));
      const recentTurns = turnRows.slice(-10).map(t => ({
        turnIdx: toInt(t?.turnIdx ?? t?.seq, 0),
        summary: compact(t?.summary || t?.s || t?.cleanA || t?.assistantText || '', 160),
        text: normText([t?.cleanU || t?.userText || '', t?.cleanA || t?.assistantText || '', t?.summary || t?.s || ''].filter(Boolean).join('\n'))
      })).filter(t => t.summary || t.text);
      const worldSummary = summarizeWorld(worldSnap);
      const ws=worldSnap?.state;
      const view=LibraContext.world(worldSnap);
      worldSummary.clocks=view.clocks;
      worldSummary.ripples=view.ripples;
      worldSummary.objects=LibraContext.rows(ws?.book?.items).filter(LibraContext.safe).slice(-5).map(x=>compact([x.name,x.location,x.status].filter(Boolean).join(' · '),70));
      worldSummary.groups=view.groups;
      worldSummary.links=LibraContext.rows(ws?.regions).filter(LibraContext.safe).flatMap(x=>x.parent===worldSummary.location?[x.name]:x.name===worldSummary.location?[x.parent,...LibraContext.rows(x.neighbors).filter(LibraContext.safe).map(n=>n.name)]:[]).filter(Boolean).slice(0,6);
      const canonSummary = readCanonContext(live, persona);
      const data = {
        scopeId,
        cores: {
          entity: Boolean(entitySnap?.ok),
          world: Boolean(worldSnap?.ok),
          story: Boolean(storySnap?.ok),
          overseer: Boolean(overseerRes?.ok)
        },
        lastScene: compact(memSnap?.lastSceneHead?.s || recentTurns[recentTurns.length - 1]?.summary || '', 180),
        turnCount: toInt(memSnap?.turnCount ?? memSnap?.stats?.turnCount ?? recentTurns[recentTurns.length - 1]?.turnIdx, 0),
        entities: summarizeEntities(entitySnap, canonSummary.userName),
        world: worldSummary,
        places: extractKnownPlaces(worldSummary, canonSummary),
        story: summarizeStory(storySnap),
        overseer: summarizeOverseer(overseerRes),
        canon: canonSummary,
        recentTurns
      };
      ctxCache.set(scopeId, { at: now(), data });
      return data;
    };

    // ── Lorebook (chat.localLore) Writer & Inspector ──
    const isOurLore = (e) => String(e?.id || '').startsWith(LORE_ID_PREFIX);
    const contentHash = (s) => fnv1a32(String(s ?? '')).toString(36);
    const entryBodyForLore = (e, cfg = settings()) => {
      const tag = cfg.canonTagEnabled !== false ? String(cfg.canonTagText || '').trim() : '';
      const insight = String(e.sceneInsight || '').trim();
      const parts = [];
      if (tag) parts.push(tag);
      parts.push(e.content);
      if (insight) parts.push(`[AI 연출 인사이트] ${insight}`);
      return parts.join('\n');
    };
    const parseLoreBodyBack = (raw, cfg = settings()) => {
      const lines = String(raw ?? '').replace(/\r\n?/g, '\n').split('\n');
      const tag = String(cfg.canonTagText || '').trim();
      if (lines[0] && ((tag && lines[0].trim() === tag) || /^\[EU[^\]]*\]\s*$/.test(lines[0].trim()))) {
        lines.shift();
      }
      let sceneInsight = '';
      const bodyLines = [];
      for (const ln of lines) {
        const m = ln.match(/^\[(?:AI\s*)?연출\s*인사이트\]\s*(.+)$/i);
        if (m && !sceneInsight) sceneInsight = compact(m[1], 260);
        else bodyLines.push(ln);
      }
      return { content: normText(bodyLines.join('\n')), sceneInsight };
    };
    const stripCanonTag = (raw, cfg = settings()) => parseLoreBodyBack(raw, cfg).content;
    const eventBodyForLore = (ev) => {
      const parts = [
        '[EU 사건·이벤트 · 1회성 전개 · {{user}}의 대사·행동을 강제하지 말고 외부 상황과 주변 인물 반응만 전개]',
        `제목: ${ev.title}${ev.subject ? ` (관련: ${ev.subject})` : ''}`,
        `발단 상황: ${ev.premise}`
      ];
      if (ev.branches) parts.push(`전개 분기: ${ev.branches}`);
      if (ev.aftermath) parts.push(`사건 여파: ${ev.aftermath}`);
      const inner = parts.join('\n');
      const cond = String(ev.cbsCondition || '').trim();
      return cond ? `{{#if ${cond}}}\n${inner}\n{{/if}}` : inner;
    };
    const dateKey=v=>{
      const m=String(v||'').match(/(\d{1,6})[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,3})/);
      return m?Number(m[1])*100000+Number(m[2])*1000+Number(m[3]):0;
    };
    const available=(e,entries,date,seen=new Set())=>{
      if(!e||e.private||seen.has(e.id)||seen.size>=24||e.enabled===false&&e.lifecycle!=='canonized')return false;
      if(e.era&&!date?.includes(e.era))return false;
      const day=dateKey(date);
      if(e.from&&(!day||day<dateKey(e.from))||e.until&&(!day||day>dateKey(e.until)))return false;
      if(!e.requires)return true;
      seen.add(e.id);
      const found=entries.filter(x=>x.id===e.requires||x.title===e.requires);
      return found.length===1&&available(found[0],entries,date,seen);
    };
    const conflict=(e,ctx)=>{
      const terms=String(e.content).match(/[가-힣A-Za-z]{2,}/g)||[];
      return (ctx?.world?.rules||[]).some(v=>terms.filter(x=>v.includes(x)).length>=2&&
        /금지|불가|금한다|forbidden/i.test(v)!==/금지|불가|금한다|forbidden/i.test(e.content)&&/허용|가능|allowed/i.test(v+' '+e.content));
    };
    const buildLoreEntries = (entries, cfg = settings(), events = [],date='') => {
      const list = (Array.isArray(entries) ? entries : []).filter(e => available(e,entries,date) && e.lifecycle !== 'canonized' && e.title && e.content && e.key);
      const base = clamp(toInt(cfg.loreInsertOrder, 80), -10000, 10000, 80);
      const caseSens = Boolean(cfg.caseSensitive);
      const folder = String(cfg.loreFolderName || '').trim();
      const out = list.map((e, i) => {
        const meta = catMeta(e.category);
        const label = e.subject ? `${e.subject} — ${e.title}` : e.title;
        const secondkey = e.selective ? normalizeKeys(e.secondkey) : '';
        const pct = clamp(toInt(e.activationPercent ?? 100, 100), 1, 100, 100);
        const loreObj = {
          key: normalizeKeys(e.key),
          secondkey,
          comment: `[EU · ${meta.label}] ${label}`,
          content: entryBodyForLore(e, cfg),
          mode: 'normal',
          insertorder: base + i,
          alwaysActive: false,
          selective: Boolean(secondkey),
          useRegex: Boolean(e.useRegex),
          extentions: { risu_case_sensitive: caseSens },
          id: `${LORE_ID_PREFIX}${e.id}`
        };
        if (pct < 100) loreObj.activationPercent = pct;
        if (folder) loreObj.folder = folder;
        return loreObj;
      });
      const armedEvents = (Array.isArray(events) ? events : []).filter(ev => ev && ev.lifecycle === 'armed' && ev.title && ev.premise && (ev.triggerMode === 'armed' || ev.key));
      armedEvents.forEach((ev, idx) => {
        const isImmediate = ev.triggerMode === 'armed';
        const secondkey = !isImmediate && ev.selective ? normalizeKeys(ev.secondkey) : '';
        const pct = isImmediate ? 100 : clamp(toInt(ev.activationPercent ?? 100, 100), 1, 100, 100);
        const loreObj = {
          key: isImmediate ? '' : normalizeKeys(ev.key),
          secondkey,
          comment: `[EU 이벤트 · ${eventModeMeta(ev.triggerMode).label}] ${ev.subject ? `${ev.subject} — ` : ''}${ev.title}`,
          content: eventBodyForLore(ev),
          mode: 'normal',
          insertorder: base + list.length + idx,
          alwaysActive: isImmediate,
          selective: Boolean(secondkey),
          useRegex: !isImmediate && Boolean(ev.useRegex),
          extentions: { risu_case_sensitive: caseSens },
          id: `${EVENT_LORE_PREFIX}${ev.id}`
        };
        if (pct < 100) loreObj.activationPercent = pct;
        if (folder) loreObj.folder = folder;
        out.push(loreObj);
      });
      return out;
    };
    const entriesSig = (list) => fnv1a32(JSON.stringify((list || []).map(e => [
      String(e?.id || ''),
      String(e?.comment || ''),
      String(e?.key || ''),
      String(e?.secondkey || ''),
      e?.selective === true,
      e?.alwaysActive === true,
      e?.useRegex === true,
      Number(e?.activationPercent ?? 100),
      String(e?.folder || ''),
      String(e?.content ?? ''),
      Number(e?.insertorder) || 0
    ]))).toString(36);

    const syncLore = async (scopeId, opts = {}) => withLock(`lore:${scopeId}`, async () => {
      const snapSt = await withLock(scopeId, () => loadState(scopeId));
      const entries = opts.remove ? [] : buildLoreEntries(snapSt.entries, settings(), snapSt.events,snapSt.storyDate);
      const fail = async (reason, message) => {
        await withLock(scopeId, async () => {
          const cur = await loadState(scopeId);
          cur.lore = { ...cur.lore, lastError: message, lastErrorAt: now() };
          await saveState(scopeId, cur);
        });
        return { ok: false, reason, message };
      };
      const live = await readLiveChat();
      if (!live.api || typeof live.api.setChatToIndex !== 'function') {
        return fail('no_api', '이 RisuAI에서는 플러그인이 채팅 로어북을 고칠 수 없습니다(setChatToIndex 없음).');
      }
      if (!live.chat) return fail('no_chat', '지금 열린 채팅을 읽지 못했습니다.');
      if (!chatMatches(live.chat, scopeId)) return fail('chat_changed', '지금 열린 채팅이 이 EU 데이터의 채팅과 다릅니다.');
      if (live.chat.isStreaming) return fail('streaming', 'AI 응답이 진행 중입니다. 끝난 뒤 다시 반영하세요.');
      const lore = Array.isArray(live.chat.localLore) ? live.chat.localLore : [];
      const before = lore.filter(isOurLore);
      if (!opts.remove && !opts.explicit && before.some(e => {
        const prior = snapSt.lore?.written?.[e.id];
        return prior && opts.accepted?.get(e.id) !== contentHash(e.content) && prior !== contentHash(e.content) && !entries.some(n => n.id === e.id && n.content === e.content);
      })) return fail('edited', '외부 수정이 있어 자동 동기화를 보류했습니다. 비교 후 가져오거나 직접 동기화하세요.');
      const changed = entriesSig(before) !== entriesSig(entries);
      if (changed) {
        const next = deepCopy(live.chat);
        const others = lore.filter(e => !isOurLore(e));
        const firstOurs = lore.findIndex(isOurLore);
        const at = firstOurs < 0 ? others.length : lore.slice(0, firstOurs).filter(e => !isOurLore(e)).length;
        next.localLore = [...deepCopy(others.slice(0, at)), ...deepCopy(entries), ...deepCopy(others.slice(at))];
        try {
          await live.api.setChatToIndex(live.ci, live.chi, next);
        } catch (err) {
          return fail('write_failed', `로어북 저장 실패: ${err?.message || err}`);
        }
        const check = await readLiveChat();
        const got = (Array.isArray(check.chat?.localLore) ? check.chat.localLore : []).filter(isOurLore);
        if (entriesSig(got) !== entriesSig(entries)) {
          return fail('not_saved', 'RisuAI가 로어북 저장을 거부했습니다. 플러그인의 DB 쓰기 권한을 허용했는지 확인하세요.');
        }
      }
      await withLock(scopeId, async () => {
        const cur = await loadState(scopeId);
        cur.lore = {
          syncedAt: now(),
          sig: entriesSig(entries),
          count: entries.length,
          written: Object.fromEntries(entries.map(e => [e.id, contentHash(e.content)])),
          lastError: '',
          lastErrorAt: 0
        };
        await saveState(scopeId, cur);
      });
      loreCache.delete(scopeId);
      return { ok: true, count: entries.length, removed: before.length, unchanged: !changed };
    });

    const readLoreBudget = async (live) => {
      const key = String(live?.ci ?? 0);
      if (budgetCache.value && budgetCache.key === key && now() - budgetCache.at < BUDGET_CACHE_MS) return budgetCache.value;
      const api = live?.api;
      let charBudget = 0;
      let dbBudget = 0;
      try {
        if (live?.character) {
          charBudget = Number(live.character?.loreSettings?.tokenBudget) || 0;
        } else if (typeof api?.getCharacterFromIndex === 'function') {
          const ch = await api.getCharacterFromIndex(live.ci);
          charBudget = Number(ch?.loreSettings?.tokenBudget) || 0;
        }
      } catch (_) {}
      try {
        if (!charBudget && typeof api?.getDatabase === 'function') {
          const db = await api.getDatabase(['loreBookToken']);
          dbBudget = Number(db?.loreBookToken) || 0;
        }
      } catch (_) {}
      const value = { tokens: charBudget || dbBudget || 0, from: charBudget ? 'character' : (dbBudget ? 'global' : '') };
      budgetCache.at = now();
      budgetCache.key = key;
      budgetCache.value = value;
      return value;
    };

    const inspectLore = async (scopeId, opts = {}) => {
      const cached = loreCache.get(scopeId);
      if (!opts.fresh && cached && now() - cached.at < LORE_CACHE_MS) return cached.info;
      const st = await loadState(scopeId);
      const expected = buildLoreEntries(st.entries, settings(), st.events,st.storyDate);
      const live = await readLiveChat();
      const info = {
        readable: Boolean(live.chat),
        canWrite: typeof live.api?.setChatToIndex === 'function',
        chatMatches: live.chat ? chatMatches(live.chat, scopeId) : true,
        streaming: Boolean(live.chat?.isStreaming),
        expected: expected.length,
        present: 0,
        inSync: expected.length === 0,
        pending: entriesSig(expected) !== String(st.lore.sig || entriesSig([])),
        alwaysOnDrift: 0,
        edited: [],
        deleted: 0,
        estTokens: estTokens(expected.map(e => e.content).join('\n\n')),
        budget: null
      };
      if (live.chat && info.chatMatches) {
        const ours = (Array.isArray(live.chat.localLore) ? live.chat.localLore : []).filter(isOurLore);
        info.present = ours.length;
        info.alwaysOnDrift = ours.filter(e => !String(e?.id || '').startsWith(EVENT_LORE_PREFIX) && e.alwaysActive === true).length;
        info.inSync = entriesSig(ours) === entriesSig(expected);
        const written = st.lore.written || {};
        const byId = new Map(ours.map(e => [String(e.id), e]));
        for (const [entryId, hash] of Object.entries(written)) {
          const got = byId.get(entryId);
          if (!got) { info.deleted += 1; continue; }
          if (contentHash(got.content) !== hash) {
            const localId = entryId.slice(LORE_ID_PREFIX.length);
            const local = expected.find(e => e.id === entryId);
            info.edited.push({
              localContent: local?.content || '',
              conflict: !!local && contentHash(local.content) !== hash && local.content !== got.content,
              entryId,
              localId: st.entries.some(x => x.id === localId) ? localId : '',
              key: normalizeKeys(got.key),
              secondkey: normalizeKeys(got.secondkey),
              selective: Boolean(got.selective),
              useRegex: Boolean(got.useRegex),
              activationPercent: clamp(toInt(got.activationPercent ?? 100, 100), 1, 100, 100),
              content: String(got.content ?? '')
            });
          }
        }
      }
      if (live.chat && opts.skipBudget !== true) {
        info.budget = await withTimeout(readLoreBudget(live), opts.fast ? 800 : 2500, null);
      }
      loreCache.set(scopeId, { at: now(), info });
      return info;
    };

    const importLoreEdits = async (scopeId) => {
      const info = await inspectLore(scopeId, { fresh: true });
      const usable = info.edited.filter(e => e.localId);
      if (!usable.length) return { ok: false, reason: 'nothing', message: 'RisuAI 로어북에서 직접 고친 EU 항목이 없습니다.' };
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        let n = 0;
        for (const ed of usable) {
          const item = st.entries.find(x => x.id === ed.localId);
          const parsedBody = parseLoreBodyBack(ed.content);
          if (!item || !parsedBody.content) continue;
          item.content = parsedBody.content;
          if (parsedBody.sceneInsight) item.sceneInsight = parsedBody.sceneInsight;
          if (ed.key) item.key = ed.key;
          item.secondkey = ed.selective ? ed.secondkey : '';
          item.selective = Boolean(ed.selective && ed.secondkey);
          item.useRegex = Boolean(ed.useRegex);
          item.activationPercent = ed.activationPercent;
          item.edited = true;
          item.updatedAt = now();
          n += 1;
        }
        await saveState(scopeId, st);
        return { ok: true, imported: n };
      });
      res.lore = await syncLore(scopeId, { accepted: new Map(usable.map(e => [e.entryId,contentHash(e.content)])) });
      return res;
    };

    // ── Trigger Dry-Run Simulator ──
    const simulateEntryMatch = async (scopeId, item) => {
      const worldCtx = await collectWorldContext(scopeId, { fresh: false });
      const turns = worldCtx.recentTurns || [];
      const caseSensitive = Boolean(settings().caseSensitive);
      const matchedTurns = [];
      for (const t of turns) {
        const res = matchEntryAgainstText(item, t.text || t.summary, { caseSensitive });
        if (res.matched) {
          matchedTurns.push({
            turnIdx: t.turnIdx,
            primaryHits: res.primaryHits,
            secondaryHits: res.secondaryHits,
            snippet: compact(t.summary || t.text, 90)
          });
        }
      }
      return {
        checkedTurns: turns.length,
        matchCount: matchedTurns.length,
        matchedTurns,
        lint: lintEntryKeys(item, worldCtx)
      };
    };

    // ── Multi-Signal Near-Duplicate Filter (EU Entries + Existing RisuAI Lorebook) ──
    const isDuplicateCandidate = (candidate, existingList, nonEuLore = []) => {
      const candSig = itemSig(candidate.title, candidate.subject);
      const candBody = String(candidate.content || candidate.premise || '');
      const candText = `${candidate.subject || ''} ${candidate.title || ''} ${candBody}`;
      const candKeys = `${candidate.key || ''},${candidate.secondkey || ''}`;
      for (const ex of existingList) {
        const exSig = ex.sig || itemSig(ex.title, ex.subject);
        if (exSig === candSig) return true;
        const exBody = String(ex.content || ex.premise || '');
        const exText = `${ex.subject || ''} ${ex.title || ''} ${exBody}`;
        const exKeys = `${ex.key || ''},${ex.secondkey || ''}`;
        if (jaccardBigrams(candText, exText) >= SIMILARITY_THRESHOLD) return true;
        if (bigramContainment(candBody, exBody) >= 0.56) return true;
        if (sharesKeyOrSubject(candKeys, candidate.subject, exKeys, ex.subject)) {
          if (tokenContainment(candBody, exBody) >= 0.40 || bigramContainment(candBody, exBody) >= 0.40) return true;
          if (candidate.title && ex.title && jaccardBigrams(candidate.title, ex.title) >= 0.50) return true;
        }
      }
      if (Array.isArray(nonEuLore) && nonEuLore.length && findLorebookOverlap(candidate, nonEuLore)) {
        return true;
      }
      return false;
    };

    // ── User-Authored Lorebook Draft: Guidelines, Lint, Local Fix & AI Polish ──
    const MANUAL_FIELDS = Object.freeze(['category', 'subject', 'title', 'content', 'sceneInsight', 'key', 'secondkey', 'selective', 'useRegex', 'activationPercent']);

    const manualSpecFromPayload = (payload = {}) => ({
      subject: payload.f_subject,
      category: payload.f_category,
      title: payload.f_title,
      key: payload.f_key,
      secondkey: payload.f_secondkey,
      selective: Boolean(payload.f_selective),
      useRegex: Boolean(payload.f_useRegex),
      activationPercent: payload.f_activationPercent,
      content: payload.f_content,
      sceneInsight: payload.f_sceneInsight
    });

    const normalizeManualSpec = (spec = {}) => {
      const secondkey = normalizeKeys(spec.secondkey || '');
      return {
        category: validCat(spec.category),
        subject: compact(spec.subject || '', 48),
        title: compact(spec.title || '', 80),
        content: normText(spec.content || ''),
        sceneInsight: compact(spec.sceneInsight || '', 260),
        key: normalizeKeys(spec.key || ''),
        secondkey,
        selective: Boolean(spec.selective) && Boolean(secondkey),
        useRegex: Boolean(spec.useRegex),
        activationPercent: clamp(toInt(spec.activationPercent ?? 100, 100), 1, 100, 100)
      };
    };

    const manualDraftSig = (spec = {}) => {
      const n = normalizeManualSpec(spec);
      return fnv1a32(JSON.stringify(MANUAL_FIELDS.map(k => n[k]))).toString(36);
    };

    const evaluateManualDraft = (rawSpec = {}, worldCtx = {}, st = {}) => {
      const draft = normalizeManualSpec(rawSpec);
      const issues = [];
      const strengths = [];
      const add = (level, code, msg, hint = '') => {
        if (!msg) return;
        if (issues.some(i => i.level === level && i.msg === msg)) return;
        issues.push({ level, code, msg, hint });
      };
      const hasTitle = Boolean(draft.title);
      const hasContent = Boolean(draft.content);
      const hasKey = Boolean(draft.key);

      if (!hasTitle) add('error', 'title_missing', '제목이 비어 있습니다.', '설정의 핵심을 한 줄로 요약하세요.');
      if (!hasContent) add('error', 'content_missing', '본문이 비어 있습니다.', '2~5문장으로 지속 설정을 적으세요.');

      // Reuse the same keyword/CBS/persona/existing-lore lint used by AI proposals.
      const lintIssues = lintEntryKeys(draft, worldCtx);
      for (const l of lintIssues) add(l.level, 'lint', l.msg);
      if (!hasKey && !lintIssues.some(l => /활성화 키/.test(l.msg))) {
        add('error', 'key_missing', '활성화 키가 비어 있습니다.', '대상 이름이나 대화에 등장할 고유명사를 키로 넣으세요.');
      }

      if (hasTitle && draft.title.length > 50) {
        add('warn', 'title_long', `제목이 ${draft.title.length}자입니다. 40자 안팎으로 줄이면 목록에서 읽기 쉽습니다.`);
      }
      if (hasTitle && draft.subject && draft.title.replace(/\s/g, '') === draft.subject.replace(/\s/g, '')) {
        add('tip', 'title_same_subject', '제목이 대상 이름과 같습니다. 어떤 설정인지 한 줄로 드러내세요.');
      }

      if (hasContent) {
        const chars = draft.content.length;
        if (chars < 40) {
          add('warn', 'content_short', `본문이 ${chars}자로 짧습니다. 여러 장면에서 재사용하려면 최소 2문장(80자 이상)을 권장합니다.`);
        } else if (chars > 900) {
          add('warn', 'content_long', `본문이 ${chars}자로 깁니다. 2~5문장(200~600자)으로 나누거나 줄이세요.`);
        } else {
          strengths.push(`본문 ${chars}자`);
        }
        if (!/[.!?。！？]|다\.|요\./.test(draft.content)) {
          add('tip', 'content_sentence', '문장부호가 없습니다. 완결된 문장으로 적으면 로어북 주입 품질이 좋아집니다.');
        }
        if (/["“”「」『』]/.test(draft.content)) {
          add('warn', 'content_quote', '고정 대사(따옴표 인용)가 들어 있습니다. 특정 대사를 박아 넣기보다 말투·반응 경향으로 쓰세요.');
        }
        if (/\{\{\s*user\s*\}\}[^\n.!?。！？]{0,24}(?:한다|했다|말한다|말했다|대답한다|대답했다|웃는다|웃었다|화낸다|화냈다|간다|갔다|온다|왔다|키스한다|키스했다|안는다|안았다|거절한다|거절했다|고백한다|고백했다)/.test(draft.content)) {
          add('warn', 'content_user_action', '{{user}}의 행동·대사를 고정하는 문장이 있습니다. {{user}}는 성향·평판의 대상으로만 언급하세요.');
        }
        if (/(이번\s*장면|이번\s*에피소드|첫\s*만남|그날\s*밤|데이트\s*때)/.test(draft.content)) {
          add('tip', 'content_episode', '1회성 장면을 가리키는 표현이 있습니다. 여러 장면에 반복 적용되는 설정인지 확인하세요.');
        }
        if (/\{\{\s*(?:setvar|addvar|setdefaultvar)\s*::/i.test(draft.content)) {
          add('warn', 'content_setvar', '본문에서 변수를 변경하는 CBS({{setvar}} 등)는 읽기 전용 설정집에 맞지 않습니다.');
        }
      }

      if (draft.subject && draft.content && draft.category !== 'place') {
        const subjLow = draft.subject.toLowerCase();
        const contentLow = draft.content.toLowerCase();
        if (!contentLow.includes(subjLow) && !draft.content.includes('{{char}}')) {
          add('warn', 'subject_missing', `본문에 대상 "${draft.subject}" 또는 {{char}}가 드러나지 않습니다. 누구·무엇에 대한 설정인지 명확히 하세요.`);
        }
      }
      if (draft.category === 'relation' && !draft.content.includes('{{user}}')) {
        add('warn', 'relation_user_missing', '관계 항목은 {{user}}와의 접점(계기·감정·거리감)을 한 문장 이상 포함하세요.');
      }
      if (draft.category === 'place' && draft.selective && draft.secondkey) {
        add('tip', 'place_selective', '지명은 보조키 없이 단독 발동(selective 끄기)하는 편이 자연스럽습니다. 흔한 지명이라면 예외입니다.');
      }
      if (draft.category === 'place' && draft.content && !/(분위기|명물|소문|스팟|계단|벤치|골목|상점|카페|광장|거리|시장|정원|탑|숲|바다|항구)/.test(draft.content)) {
        add('tip', 'place_detail_missing', '장소 항목은 분위기·명물·세부 스팟 중 하나를 구체적으로 담으면 장면 활용도가 높아집니다.');
      }
      if (draft.category === 'world' && draft.content && !/(규칙|금기|관습|소문|세력|조직|거래|의식|처벌|법|이해관계|보증)/.test(draft.content)) {
        add('tip', 'world_rule_missing', '세계·세력 항목은 규칙·금기·소문·이해관계 중 하나를 구체적으로 담으면 좋습니다.');
      }

      if (splitKeys(draft.key).length > 6) {
        add('warn', 'key_many', '주 키가 6개를 넘습니다. 2~4개로 줄이면 발동이 선명해집니다.');
      }

      const existingLists = [
        ...(Array.isArray(st.entries) ? st.entries : []),
        ...(Array.isArray(st.proposals) ? st.proposals : []),
        ...(Array.isArray(st.dismissed) ? st.dismissed : [])
      ];
      const dup = existingLists.find(x => isDuplicateCandidate(draft, [x]));
      if (dup) {
        add('warn', 'duplicate_eu', `기존 EU 항목 "${compact(dup.title || '제목 없음', 30)}"과 내용이 비슷합니다. 중복이라면 기존 항목을 수정하는 편이 좋습니다.`);
      } else if (hasContent) {
        strengths.push('EU 항목과 중복 없음');
      }

      if (hasKey) strengths.push(`주 키 ${splitKeys(draft.key).length}개`);
      if (draft.selective && draft.secondkey) strengths.push(`보조 키(AND) ${splitKeys(draft.secondkey).length}개`);
      if (draft.category === 'place' && !draft.selective) strengths.push('지명 단독 발동');

      const issueRank = { error: 0, warn: 1, tip: 2 };
      issues.sort((a, b) => (issueRank[a.level] ?? 3) - (issueRank[b.level] ?? 3));
      const weight = { error: 22, warn: 7, tip: 2 };
      let score = 100;
      for (const issue of issues) score -= weight[issue.level] || 0;
      if (!hasTitle || !hasContent || !hasKey) score = Math.min(score, 40);
      score = Math.max(0, Math.min(100, score));
      const grade = score >= 85 ? '준비 완료' : (score >= 60 ? '보완 권장' : '수정 필요');
      const ready = Boolean(hasTitle && hasContent && hasKey) && !issues.some(i => i.level === 'error');
      return {
        ok: true,
        ready,
        score,
        grade,
        issues,
        strengths,
        stats: {
          titleChars: draft.title.length,
          contentChars: draft.content.length,
          contentTokens: estTokens(draft.content),
          keyCount: splitKeys(draft.key).length,
          secondkeyCount: draft.selective ? splitKeys(draft.secondkey).length : 0,
          category: draft.category,
          selective: draft.selective
        },
        sig: manualDraftSig(draft)
      };
    };

    const fixManualDraft = (rawSpec = {}, worldCtx = {}) => {
      const base = normalizeManualSpec(rawSpec);
      const changes = [];
      if (!base.key && base.subject) {
        base.key = normalizeKeys(base.subject);
        changes.push('대상 이름을 주 키로 제안');
      }
      const { patch, changes: autoChanges } = autoFixEntrySpec(base, worldCtx);
      const draft = normalizeManualSpec({ ...base, ...patch });
      // User-authored drafts may not have an Entity Core record yet. Treat a key that is
      // exactly the subject name as a bare name and add the safe AND keys anyway.
      const subjectLow = String(draft.subject || '').trim().toLowerCase();
      const keyLow = splitKeys(draft.key).map(k => k.toLowerCase());
      if (draft.category !== 'place' && subjectLow && !draft.secondkey && keyLow.includes(subjectLow)) {
        draft.secondkey = normalizeKeys(DEFAULT_SAFE_SECONDKEYS[draft.category] || DEFAULT_SAFE_SECONDKEYS.character);
        draft.selective = true;
        changes.push('인물 단독 발동 방지 보조키(AND) 추가');
      }
      return { ok: true, draft, changes: [...new Set([...autoChanges, ...changes])] };
    };

    const buildManualPolishPrompt = (worldCtx, st, rawSpec = {}) => {
      const cfg = settings();
      const draft = normalizeManualSpec(rawSpec);
      const cat = catMeta(draft.category);
      const sys = [
        '당신은 "LIBRA Expanded Universe (EU)"의 로어북 작성 코치입니다.',
        '사용자가 직접 쓴 초안을 아래 EU 가이드라인에 맞게 다듬는 것이 임무입니다.',
        '사용자의 의도·사실관계·고유명사는 유지하고, 없는 설정을 크게 발명하지 마세요. 보강이 필요하면 제공된 정사·세계관 맥락과 모순되지 않는 선에서만 디테일을 더하세요.',
        '반드시 JSON 객체 하나만 출력하세요. 코드펜스·설명·인사말 금지.',
        '',
        '작성 대원칙:',
        '- 1항목 = 1가지 지속 설정. 1회성 장면 대본·고정 대사 금지.',
        '- {{user}}의 행동·대사·감정을 고정하지 말 것. {{user}}는 성향·평판·관계의 대상으로만.',
        '- 기존 정사·로어북과 중복·모순 금지. 카드에 없는 새로운 이면·디테일만.',
        '- 본문 2~5문장, 200~600자. 구체적 사실·인과·행동 경향으로.',
        `- 카테고리: ${draft.category} (${cat.label}) — ${cat.desc}`,
        '- 키: 실제 대화에 등장할 2글자 이상 구체어 2~4개. 1글자·흔한 단어 금지. 인물명 단독 키는 보조키(AND)를 붙임. 지명은 selective: false 권장.',
        '- 본문에 사용자 페르소나 실명을 쓰지 말고 {{user}}, 메인 캐릭터는 {{char}} 사용.',
        '- 키(key/secondkey)에는 CBS({{...}}) 금지.',
        cfg.customGuideline ? `- 사용자 추가 가이드라인: ${compact(cfg.customGuideline, 300)}` : '',
        '',
        '응답 스키마:',
        '{ "entry": { "category": "character|relation|place|world", "subject": "대상", "title": "짧은 제목", "content": "다듬은 본문", "sceneInsight": "장면 활용 팁 1~2문장(선택)", "key": "주키1,주키2", "secondkey": "보조키1,보조키2", "selective": true, "activationPercent": 100 }, "notes": "무엇을 왜 고쳤는지 1~2문장" }'
      ].filter(Boolean).join('\n');

      const existingEntries = (st?.entries || []).slice(0, 12).map(e =>
        `- [${e.lifecycle === 'canonized' ? '정사승격' : 'EU'}] ${e.subject ? `${e.subject} — ` : ''}${e.title} (키: ${e.key}): ${compact(e.content, 80)}`
      );
      const allLore = (worldCtx.canon?.allNonEuLore || worldCtx.canon?.nonEuLore || []).slice(0, 24);
      const user = [
        '# 사용자 초안',
        `- 카테고리: ${draft.category} (${cat.label})`,
        `- 대상: ${draft.subject || '(비어 있음)'}`,
        `- 제목: ${draft.title || '(비어 있음)'}`,
        `- 주 키: ${draft.key || '(비어 있음)'}`,
        `- 보조 키: ${draft.secondkey || '(없음)'}`,
        `- 본문: ${draft.content || '(비어 있음)'}`,
        `- 연출 인사이트: ${draft.sceneInsight || '(없음)'}`,
        '',
        '# 참고: 캐릭터 카드 기본 정사 (충돌·중복 금지)',
        worldCtx.canon?.charName ? `- 이름({{char}}): ${worldCtx.canon.charName}` : '- (없음)',
        worldCtx.canon?.charDesc ? `- 설명: ${compact(worldCtx.canon.charDesc, 500)}` : '',
        worldCtx.canon?.scenario ? `- 시나리오: ${compact(worldCtx.canon.scenario, 400)}` : '',
        worldCtx.canon?.userName ? `- 사용자 페르소나: ${worldCtx.canon.userName} (본문에 실명 금지, {{user}} 사용)` : '',
        worldCtx.entities?.length ? `\n# 주요 인물\n${worldCtx.entities.slice(0, 10).map(e => `- ${e.name}${e.role ? ` (${e.role})` : ''}: ${compact(e.summary, 100)}`).join('\n')}` : '',
        worldCtx.places?.length ? `\n# 등장 장소\n${worldCtx.places.slice(0, 10).map(p => `- ${p.name}: ${compact(p.loreSummary || '', 80)}`).join('\n')}` : '',
        (worldCtx.world?.location || worldCtx.world?.tone) ? `\n# 세계관 참고\n- 위치: ${worldCtx.world.location || '미상'} / 톤: ${worldCtx.world.tone || '미상'}` : '',
        existingEntries.length ? `\n# 이미 승인된 EU 로어북 (중복 금지)\n${existingEntries.join('\n')}` : '',
        allLore.length ? `\n# 기존 RisuAI 로어북 (중복·모순 금지)\n${allLore.map(l => `- ${l.comment || '(무제)'} [${l.key || '키없음'}]: ${compact(l.summary || l.content, 90)}`).join('\n')}` : '',
        '',
        '# 요청',
        '위 초안을 EU 가이드라인에 맞게 다듬고, 사용자가 바로 승인할 수 있는 완성된 항목으로 JSON을 출력하세요.'
      ].filter(Boolean).join('\n');
      return { sys, user };
    };

    const inspectManualDraft = async (scopeId, rawSpec = {}) => {
      const [st, worldCtx] = await Promise.all([loadState(scopeId), collectWorldContext(scopeId, { fast: true })]);
      return evaluateManualDraft(rawSpec, worldCtx, st);
    };

    const prepareManualDraft = async (scopeId, rawSpec = {}) => {
      const [st, worldCtx] = await Promise.all([loadState(scopeId), collectWorldContext(scopeId, { fast: true })]);
      const fixed = fixManualDraft(rawSpec, worldCtx);
      return { ...fixed, check: evaluateManualDraft(fixed.draft, worldCtx, st) };
    };

    const polishManualDraft = async (scopeId, rawSpec = {}) => {
      const [st, worldCtx] = await Promise.all([loadState(scopeId), collectWorldContext(scopeId, { fast: true })]);
      const fallback = fixManualDraft(rawSpec, worldCtx);
      const hasAnything = Boolean(String(rawSpec.subject || '').trim() || String(rawSpec.title || '').trim() || String(rawSpec.content || '').trim());
      if (!hasAnything) {
        return {
          ok: false,
          reason: 'empty',
          message: '다듬을 초안을 먼저 입력하세요.',
          draft: fallback.draft,
          changes: fallback.changes,
          check: evaluateManualDraft(fallback.draft, worldCtx, st)
        };
      }
      try {
        const { sys, user } = buildManualPolishPrompt(worldCtx, st, rawSpec);
        const resp = await sdk.llm.call(sys, user, {
          title: `EU 직접 작성 다듬기 (${compact(rawSpec.title || rawSpec.subject || '초안', 18)})`,
          maxTokens: 1600,
          temperature: 0.35
        });
        const rawText = typeof resp === 'string' ? resp : String(resp?.text ?? resp?.content ?? '');
        const parsed = parseJsonPayload(rawText);
        const rawEntry = Array.isArray(parsed)
          ? (parsed[0] && typeof parsed[0] === 'object' ? parsed[0] : null)
          : (parsed?.entry && typeof parsed.entry === 'object'
            ? parsed.entry
            : (parsed && typeof parsed === 'object' ? parsed : null));
        if (!rawEntry) throw new Error('AI 응답에서 JSON 항목을 찾지 못했습니다.');
        const aiPatch = Object.fromEntries(Object.entries(rawEntry).filter(([k, v]) => MANUAL_FIELDS.includes(k) && v !== undefined && v !== null && v !== ''));
        if (!Object.keys(aiPatch).length) throw new Error('AI 응답에서 다듬을 항목을 찾지 못했습니다.');
        const merged = normalizeManualSpec({ ...normalizeManualSpec(rawSpec), ...aiPatch });
        const fixed = fixManualDraft(merged, worldCtx);
        return {
          ok: true,
          source: 'ai',
          draft: fixed.draft,
          changes: fixed.changes,
          notes: compact(parsed?.notes || '', 280),
          check: evaluateManualDraft(fixed.draft, worldCtx, st)
        };
      } catch (err) {
        return {
          ok: false,
          source: 'fallback',
          reason: 'llm',
          message: `AI 다듬기에 실패해 로컬 자동 보정만 적용했습니다. (${compact(err?.message || err, 120)})`,
          draft: fallback.draft,
          changes: fallback.changes,
          check: evaluateManualDraft(fallback.draft, worldCtx, st)
        };
      }
    };

    // ── Context-Adaptive Heuristic Proposal Builder ──
    const buildHeuristicProposals = (worldCtx, opts = {}) => {
      const maxN = clamp(toInt(opts.limit ?? settings().maxProposalsPerRun, 4), 1, 8, 4);
      const focus = compact(opts.focus || '', 48);
      const prefCat = opts.category && CAT_MAP[opts.category] ? opts.category : '';
      const useSelective = settings().defaultSelective !== false;
      const tone = worldCtx.world.tone ? ` (${worldCtx.world.tone} 분위기)` : '';
      const out = [];
      const primaryEntity = focus
        ? (worldCtx.entities.find(e => e.name.includes(focus)) || { name: focus })
        : (worldCtx.entities[0] || (worldCtx.canon?.charName ? { name: worldCtx.canon.charName } : null));
      const secondEntity = worldCtx.entities.find(e => e.name && e.name !== primaryEntity?.name) || null;
      const loc = (prefCat === 'place' && focus)
        ? focus
        : (worldCtx.world.location || worldCtx.places?.[0]?.name || worldCtx.world.regions[0] || '');
      const locLore = loc ? matchLoreForPlace(loc, worldCtx.canon?.nonEuLore || []) : null;
      const faction = worldCtx.world.factions[0] || '';
      const conflict = worldCtx.story.conflicts[0] || '';

      if (loc) {
        out.push({
          category: 'place',
          subject: loc,
          title: locLore ? `${loc} — 로어 기반 명물·세부 스팟 확장` : `${loc} — 장소 개요·명물·세부 스팟`,
          content: locLore
            ? `${loc}(기존 설정: ${compact(locLore.summary, 70)})은 현지인들 사이에서 해 질 녘 풍경과 골목 끝 노포·작은 휴식처로 유명하다. 중심가에서 조금만 벗어나면 인적이 드문 뒤뜰 벤치, 좁은 전망 계단, 단골만 아는 작은 가게 등 여러 세부 공간이 이어진다.`
            : `${loc}은 이 일대에서 독특한 분위기와 지역 명물(시그니처 먹거리·풍경·오래된 상점가)로 잘 알려진 장소다. 중심 구역 외에도 사람 눈을 피하기 좋은 뒷골목 쉼터, 전망이 트인 높은 자리, 조용히 머물 수 있는 소규모 카페·상점 같은 세부 스팟이 모여 있다.`,
          sceneInsight: `${loc}은 연인들의 데이트 명소이자, 인적 드문 뒤뜰·전망 구역은 커플들이 남들 눈을 피해 은밀하게 스킨십하거나 비밀 대화를 나누기 좋은 장소로 활용할 수 있다.`,
          key: loc,
          secondkey: '',
          selective: false,
          reason: locLore
            ? `기존 로어북의 "${loc}" 설정을 토대로 명물·하위 공간·AI 연출 인사이트를 보강`
            : `등장 지명 "${loc}"의 기본 성격·유명한 요소·세부 스팟과 장면 활용 인사이트를 정립`,
          source: 'heuristic'
        });
      }

      if (primaryEntity?.name) {
        const isMainChar = !focus && (!worldCtx.canon?.charName || primaryEntity.name.toLowerCase() === worldCtx.canon.charName.toLowerCase());
        const primaryRef = isMainChar ? '{{char}}' : primaryEntity.name;
        const avoidTarget = secondEntity?.name || primaryEntity.name;
        const avoidRef = (!secondEntity?.name && isMainChar) ? '{{char}}' : avoidTarget;
        out.push({
          category: 'relation',
          subject: primaryEntity.name,
          title: '{{user}}의 태도에서 비롯된 호감과 지속적 접촉 성향',
          content: `{{user}}가 사소한 말이나 약속을 허투루 넘기지 않고 일관되게 대하는 면모 때문에, ${primaryRef}는 겉으로 크게 드러내지 않더라도 {{user}}에게 깊은 호감과 애정을 품고 있다. 이 때문에 ${primaryRef}는 별다른 큰일이 없어도 사소한 용건·안부·도움 요청을 명분 삼아 {{user}} 곁에 자주 머물고 먼저 접촉하려는 경향이 강하다.`,
          sceneInsight: `일상이나 갈등 장면에서 빈틈이 생길 때마다 ${primaryRef}가 {{user}}에게 먼저 말을 걸거나 개입하는 지속적 동력으로 활용할 수 있다.`,
          key: primaryEntity.name,
          secondkey: useSelective ? '부탁,안부,연락,도움,호감,애정,곁에' : '',
          selective: useSelective,
          reason: `{{user}}의 특성에 반응해 ${primaryRef}가 끊임없이 접촉하게 만드는 지속적 호감·접근 설정${tone}`,
          source: 'heuristic'
        });
        out.push({
          category: 'relation',
          subject: avoidTarget,
          title: '{{user}}와의 가치관 충돌에서 비롯된 경계심과 거리감 설정',
          content: `{{user}}의 직설적이거나 쉽게 속내를 보이지 않는 면모가 ${avoidRef}의 기존 가치관·경험과 어긋나기 때문에, ${avoidRef}는 {{user}}를 쉽게 신뢰하지 못하고 일정한 거리를 유지한다. 기대와 어긋나는 태도를 볼 때마다 실망이나 경멸이 섞인 냉소로 선을 긋는 편이며, 이해관계가 겹칠수록 불편한 기색을 숨기지 못하고 날 선 태도로 반응한다.`,
          sceneInsight: `{{user}}의 선택이나 태도가 드러나는 여러 장면에서 ${avoidRef}가 쉽게 동조하지 않고 거리를 두거나 마찰을 빚는 지속적 갈등 축으로 활용할 수 있다.`,
          key: avoidTarget,
          secondkey: useSelective ? '실망,경멸,신뢰,경계,거리감,냉소,태도' : '',
          selective: useSelective,
          reason: `{{user}}의 특성과 가치관 충돌로 ${avoidRef}가 거리를 두거나 실망·경멸을 드러내는 지속적 관계 설정${tone}`,
          source: 'heuristic'
        });
        out.push({
          category: 'character',
          subject: primaryEntity.name,
          title: '과거 경험에서 비롯된 숨은 버릇과 역린',
          content: `${primaryRef}는 과거에 신뢰를 잃었던 경험 때문에 감정을 억누르거나 방어적으로 변할 때 손끝으로 소지품이나 옷깃을 매만지는 버릇이 있다. 평소 태도가 무너지지 않도록 통제하지만, 오래된 약속이나 진심을 가볍게 다루는 태도를 접하면 평소보다 훨씬 직설적이고 냉정한 반응이 드러난다.`,
          sceneInsight: `대화 중 민감한 과거 화제나 진심 여부가 도마에 오를 때 ${primaryRef}의 입체적인 내면을 드러내는 설정으로 활용할 수 있다.`,
          key: primaryEntity.name,
          secondkey: useSelective ? '거짓말,침묵,긴장감,과거사,약속,진심,버릇' : '',
          selective: useSelective,
          reason: `${primaryRef}의 과거 원인과 현재 성격 트리거를 하나로 묶은 인물 심층 설정${tone}`,
          source: 'heuristic'
        });
      }
      if (loc) {
        out.push({
          category: 'world',
          subject: loc,
          title: `${loc}의 비공식 관습과 생활 규칙`,
          content: `${loc}에서는 겉으로 드러난 규칙 외에 사람들 사이에서 암묵적으로 지키는 작은 관습과 소문이 자리 잡고 있다. 특정 시간대나 구역에서 그 관습을 무시하면 당장 큰 사고는 나지 않아도 현지인들의 태도가 미묘하게 차가워진다.`,
          key: loc,
          secondkey: useSelective ? '소문,관습,규칙,금기,골목,현지인' : '',
          selective: useSelective,
          reason: `${loc} 배경 장면의 질감과 생활 규칙을 보강하는 세계관 설정`,
          source: 'heuristic'
        });
      }
      if (faction || conflict) {
        const subj = faction || '배후 세력';
        out.push({
          category: 'world',
          subject: subj,
          title: conflict ? `${subj}의 이면 이해관계와 비공식 구조` : `${subj}의 내부 파벌과 운영 방식`,
          content: `${subj} 내부에는 공식 방침과 다른 이해관계를 따르는 실무 파벌이 공존한다. 정식 절차보다 비공식 인맥과 거래가 훨씬 빠르게 통하는 구조라, {{user}}가 어떤 경로를 택하느냐에 따라 조직 내부의 반응과 협조 태도가 확연히 갈린다.`,
          key: faction || (primaryEntity?.name || '거래,비공식 경로'),
          secondkey: useSelective ? '거래,협상,세력,규칙,소문,정보원' : '',
          selective: useSelective,
          reason: '조직·세력의 내부 구조와 이해관계를 정의하는 추가 설정집 항목',
          source: 'heuristic'
        });
      }

      if (prefCat) {
        const filtered = out.filter(x => x.category === prefCat);
        if (!filtered.length && prefCat === 'place') {
          const placeSubj = focus || '주요 거점';
          filtered.push({
            category: 'place',
            subject: placeSubj,
            title: `${placeSubj} — 장소 개요·명물·세부 스팟`,
            content: `${placeSubj}은 지역 특유의 분위기와 명물로 알려진 공간이다. 중심 구역 외에도 인적이 드문 뒤뜰 쉼터, 전망이 트인 자리, 단골만 아는 작은 가게 같은 세부 스팟이 이어져 있다.`,
            sceneInsight: `${placeSubj}의 중심부와 인적 드문 세부 스팟을 대비해 공개 대화와 은밀한 밀회 장면을 자연스럽게 구분할 수 있다.`,
            key: placeSubj,
            secondkey: '',
            selective: false,
            reason: `지정 카테고리(place) 기준 "${placeSubj}" 장소 디테일 기본 설정`,
            source: 'heuristic'
          });
        } else if (!filtered.length && prefCat === 'world') {
          const worldSubj = focus || '지역 사회';
          filtered.push({
            category: 'world',
            subject: worldSubj,
            title: `${worldSubj}의 비공식 관습과 생활 규칙`,
            content: `${worldSubj}에는 공식 규정 외에 암묵적으로 지켜지는 관습과 비공식 거래 질서가 자리 잡고 있다. 이를 알고 따르느냐에 따라 주변 인물들의 태도와 협조 수준이 확연히 달라진다.`,
            key: worldSubj,
            secondkey: useSelective ? '규칙,관습,소문,거래,금기' : '',
            selective: useSelective,
            reason: `지정 카테고리(world) 기준 "${worldSubj}" 세계 규칙 기본 설정`,
            source: 'heuristic'
          });
        }
        return filtered.slice(0, maxN).map(x => normalizeEntry(x, false));
      }
      return out.slice(0, maxN).map(x => normalizeEntry(x, false));
    };

    // ── AI Proposal Generator (with Canon/Lorebook + Overseer Findings + Follow-up Layer) ──
    const buildPrompt = (worldCtx, st, opts = {}) => {
      const cfg = settings();
      const maxN = clamp(toInt(opts.limit ?? cfg.maxProposalsPerRun, 4), 1, 8, 4);
      const focus = compact(opts.focus || '', 60);
      const note = compact(opts.note || '', 260);
      const catId = opts.category && CAT_MAP[opts.category] ? opts.category : '';
      const parentEntry = opts.parentEntry&&LibraContext.safe(opts.parentEntry)&&available(opts.parentEntry,st.entries,st.storyDate)?opts.parentEntry:null;

      const existingEntriesSummary = st.entries.filter(e=>available(e,st.entries,st.storyDate)&&LibraContext.safe(e)).slice(0, 15).map(e =>
        `- [${e.lifecycle === 'canonized' ? '정사승격' : 'EU'}] ${e.subject ? `${e.subject} — ` : ''}${e.title} (키: ${e.key}${e.selective && e.secondkey ? ` + ${e.secondkey}` : ''}): ${compact(e.content, 90)}`
      );
      const existingTitles = [
        ...st.proposals.map(p => p.title),
        ...st.dismissed.map(d => d.title)
      ].filter(Boolean).slice(0, 24);

      const catRoleLines = {
        character: '- character (인물 심층·과거사): 인물의 내면·가치관·약점·역린과 그 원인이 된 개인 과거사·사연 있는 소품을 "과거 원인 → 현재 성향"으로 통합 서술.',
        relation: '- relation (관계·접촉 역학): {{user}}의 특성·입장·인연에 대해 {{char}}/주변 인물이 품는 감정(호감·애정·신뢰·호기심 / 경멸·실망·경계·질투 등)과 지속적 접촉·거리감 행동 원리, 호칭·마찰선.',
        place: '- place (장소·지명 디테일): 고유 지명의 ① 기본 성격·분위기, ② 유명한 명물·특색·소문, ③ 내부 세부 스팟 2~3곳과 장면 활용 인사이트(고유 지명은 selective: false 권장).',
        world: '- world (세력·세계 규칙): 세력·조직의 내부 구조와 이해관계, 생활 규칙, 비공식 금기, 소문, 사연 있는 오브젝트.'
      };
      const schemaCat = catId || 'character|relation|place|world';
      const sys = [
        '당신은 "LIBRA Expanded Universe (EU)" 추가 설정집(Codex) 편찬자입니다.',
        'EU의 역할은 1회성 사건을 하드코딩하는 대본집이 아니라, 기존 캐릭터 카드와 정사(Canon)를 보완·확장하는 "추가 설정집"입니다.',
        '중요: 각 항목은 항상 활성화되지 않고, RisuAI가 활성화 키(key / secondkey)가 대화에 등장할 때만 주입합니다.',
        '반드시 JSON 객체 하나만 출력하세요. 마크다운 코드펜스나 앞뒤 설명을 쓰지 마세요.',
        '',
        catId ? `응답 스키마 (단일 지정 카테고리: ${catId} 전용):` : '응답 스키마 (추가 설정집 4대 축):',
        `{ "proposals": [ { "category": "${schemaCat}", "subject": "대상 이름(인물명 또는 지명·세력명)", "title": "짧은 제목", "content": "RisuAI 추가 설정집 로어북 본문(2~5문장, CBS 활용 가능, 다양한 장면에서 반복 적용되는 지속적 설정·인과 원리)", "sceneInsight": "AI가 이 설정·장소를 여러 장면에서 자연스럽게 반복 활용할 수 있는 범용 연출 팁 1~2문장 (고정 대사·1회성 대본 금지)", "key": "주키워드1,주키워드2", "secondkey": "보조키워드1,보조키워드2", "selective": ${catId === 'place' ? 'false' : 'true'}, "activationPercent": 100, "reason": "이 설정집 항목이 어떤 서사적·감정적 동력을 보강하는지 1줄" } ] }`,
        '',
        catId
          ? `필수 단일 카테고리 제약 (절대 준수 — 타 카테고리 생성 금지):\n- 사용자가 [${catId} (${catMeta(catId).label})] 카테고리만 단독 지정했습니다. proposals 배열의 모든 항목은 반드시 "category": "${catId}"로만 작성하세요. 다른 카테고리 항목은 단 1개도 생성하지 마세요.\n${catRoleLines[catId]}`
          : `추가 설정집 4대 카테고리 역할 (1회성 사건은 별도 이벤트 기능에서 다루므로 여기서는 영구 설정만 작성):\n${Object.values(catRoleLines).join('\n')}`,
        '',
        '추가 설정집 작성 대원칙 (하드코딩된 1회성 사건·대본 절대 금지 — 매우 중요):',
        '- 로어북은 1회성 장면 대본이나 특정 에피소드 요약이 아니라, 앞으로 어떤 장면에서도 반복 적용되는 "지속적 설정"이어야 합니다.',
        '- 금지: 편협한 1회성 시나리오나 고정 대사를 하드코딩하지 마세요 (나쁜 예: "바위 뒤에서 일행에게 목격되면 발이 미끄러져서라고 변명한다", "키스 후 손목을 잡는다").',
        '- 금지: {{user}}의 실시간 행동·대사·감정을 대본처럼 고정하거나 조종하지 마세요. {{user}}는 성향·입장·평판·특징·과거 맥락으로만 참조하고, 실제 태도와 행동 패턴의 주체는 {{char}} 또는 주변 인물로 서술하세요.',
        (!catId || catId === 'relation') ? '- 권장 구조(relation): "[{{user}}의 어떤 면모·특성·입장] 때문에 → [인물이 어떤 인식·가치관·감정을 품고] → [{{user}}에게 어떤 식으로 끊임없이 접촉하거나 거리를 두며 행동하는가]" 형태의 재사용 가능한 설정으로 작성하세요.' : '',
        '',
        'RisuAI CBS (Curly Braced Syntaxes) 정확한 활용 규칙 (매우 중요):',
        '- 페르소나({{user}}) 절대 원칙: 아래 "# 사용자 페르소나"에 표시된 이름은 런타임에 {{user}}로 치환되는 사용자 본인입니다. 페르소나를 NPC처럼 착각해 페르소나 자체의 캐릭터 설정을 만들지 말고, 본문에서 사용자를 가리킬 때는 절대 페르소나 실명을 쓰지 말고 반드시 {{user}}만 사용하세요.',
        '- 범용 설정은 {{char}} · {{user}} CBS 필수: 특정 조연(서브 NPC) 한 명에게만 종속된 설정이 아니라 메인 캐릭터 또는 범용적으로 적용되는 설정이라면, 캐릭터 이름과 페르소나 이름을 하드코딩하지 말고 반드시 {{char}}와 {{user}} CBS를 사용해 어떤 페르소나·상황에서도 범용 적용되게 작성하세요. 특정 조연 전용 설정일 때만 해당 조연의 고유명을 사용하세요.',
        '- 채팅 변수(scriptstate)에 따른 조건 분기가 설정집의 깊이를 높일 때만 {{#if 조건}}...{{/if}} 블록을 정확히 사용하세요. RisuAI의 {{#if A}}는 A가 1일 때만 본문을 출력하며, 반드시 CBS 연산자를 중첩해야 합니다(JS 연산자 단독 사용 금지):',
        '  * 수치 비교: {{#if {{greater_equal::{{getvar::변수명}}::60}}}}...{{/if}}, {{greater::A::B}}, {{less::A::B}}, {{less_equal::A::B}}, 또는 {{? {{getvar::변수명}} >= 60}}',
        '  * 값 일치·포함: {{#if {{equal::{{getvar::변수명}}::값}}}}...{{/if}}, {{not_equal::A::B}}, {{contains::A::B}}',
        '  * 논리 조합: {{and::A::B}}, {{or::A::B}}, {{not::A}}',
        '- 없는 변수 발명 금지(매우 중요): {{getvar::변수명}}은 아래 "# 현재 채팅 CBS 변수"에 실제로 존재하는 변수명만 사용하세요. 등록된 변수가 없거나 적합한 변수가 없으면 억지로 {{getvar}}를 만들지 말고 {{char}}·{{user}} 기반의 깔끔한 설정집 문장으로 작성하세요.',
        '- 변수 변경 금지: 로어북 본문에 {{setvar::...}}, {{addvar::...}} 등 상태를 무단 변경하는 CBS는 넣지 마세요(읽기·분기 전용).',
        '- 유틸리티(선택): {{pick::A::B::C}}(메시지 내 일관된 변주) 등은 장소의 날씨·분위기·소문처럼 자연스러운 변주가 필요할 때만 절제해 사용하세요.',
        '- 키(key / secondkey)에는 CBS({{user}}, {{char}}, {{getvar}} 등)를 넣지 말고 실제 대화에 등장하는 평문 키워드만 넣으세요.',
        '',
        catId
          ? `단일 카테고리 집중 규칙:\n- 오직 "${catId}" 카테고리 영역만 깊이 분석해 서로 다른 각도의 항목을 최대 ${maxN}개 제안하세요.${catId === 'place' ? '\n- 기존 로어북에 이미 등록된 장소라면 해당 로어를 기준으로 모순 없이 세부 스팟과 연출 인사이트를 보강하세요.' : ''}`
          : '균형 제안 규칙:\n- 카테고리 지정이 없으면 character · relation · place(등장 장소가 있을 때) · world를 균형 있게 섞어 제안하세요(특히 relation은 최소 1개 이상 포함 권장).\n- 기존 로어북에 이미 등록된 장소(place)라면 해당 로어를 기준으로 모순 없이 세부 스팟과 연출 인사이트를 보강하세요.',
        '',
        '키워드 품질 규칙 (매우 중요):',
        '- RisuAI는 부분 문자열 매칭을 사용합니다. 한국어 1글자 단어(비, 밤, 눈, 손, 문 등)나 너무 흔한 단어(시선, 기억, 생각, 사람 등)를 주키(key)에 넣지 마세요.',
        cfg.defaultSelective !== false
          ? '- 흔한 인물 이름이 key일 때는 매 턴 오발동되지 않도록 반드시 selective: true와 2글자 이상의 범용적 상황/감정/관계 secondkey를 넣으세요(1회성 사건 단어인 목격·변명 같은 편협한 키 대신 반복 등장하는 맥락 키워드 권장).'
          : '- key는 대화에 실제로 등장할 법한 2글자 이상의 구체적 명사/호칭/상황 단어로 1~4개 작성하세요.',
        '- 중복 절대 금지 (매우 중요): 아래 "# 기존 RisuAI 로어북", "# 캐릭터 카드 기본 정사", "# 이미 승인된 EU 로어북"에 이미 적혀 있는 성격·과거·관계·장소·규칙을 말만 바꿔 비슷하게 재포장하지 마세요. 기존 설정이 다루지 않은 완전히 새로운 이면·미개척 각도만 제안하세요.',
        '- content는 추상적 미사여구나 1회성 장면 대본 대신, 여러 장면에서 일관되게 적용되는 인물의 인식·감정·행동 경향(설정집 문체)으로 쓰세요.',
        `- 최대 ${maxN}개 제안하세요.`,
        cfg.customGuideline ? `- 사용자 가이드라인: ${compact(cfg.customGuideline, 360)}` : ''
      ].filter(Boolean).join('\n');

      const canon = worldCtx.canon || {};
      const allLore = Array.isArray(canon.allNonEuLore) && canon.allNonEuLore.length ? canon.allNonEuLore : (canon.nonEuLore || []);
      const primaryTerms = catId === 'place'
        ? [focus, worldCtx.world.location, ...(worldCtx.places || []).map(p => p.name), ...(worldCtx.world.regions || [])]
        : (catId === 'world'
          ? [focus, ...(worldCtx.world.factions || []).map(f => String(f).replace(/\s*\([+-]?\d+\)$/, '')), ...(worldCtx.world.regions || []), worldCtx.world.location]
          : (catId === 'character' || catId === 'relation'
            ? [focus, canon.charName, ...worldCtx.entities.map(e => e.name)]
            : [focus, ...worldCtx.entities.map(e => e.name), ...(worldCtx.places || []).map(p => p.name)]));
      const cueTerms = primaryTerms.map(x => String(x || '').trim().toLowerCase()).filter(x => x.length >= 2);
      const rankedLore = [...allLore].sort((a, b) => {
        const scoreOf = (l) => {
          const blob = `${l.comment} ${l.key} ${l.summary}`.toLowerCase();
          let s = 0;
          for (const t of cueTerms) if (blob.includes(t)) s += (focus && t === focus.toLowerCase() ? 5 : 2);
          return s;
        };
        return scoreOf(b) - scoreOf(a);
      });
      const detailedLore = rankedLore.slice(0, 32);
      const indexOnlyLore = rankedLore.slice(32, 110);
      const includeEntities = !catId || catId === 'character' || catId === 'relation';
      const includePlaces = !catId || catId === 'place' || catId === 'world';
      const includeWorldDetail = !catId || catId === 'place' || catId === 'world';
      const includeStory = !catId || catId === 'relation' || catId === 'world';
      const lines = [
        '# 현재 장면 요약',
        worldCtx.lastScene || '(요약 없음)',
        (canon.charName || canon.charDesc || canon.scenario)
          ? `\n# 캐릭터 카드 기본 정사 ({{char}} — 충돌·중복 금지)\n- 이름({{char}}): ${canon.charName || '미상'}${canon.charDesc ? `\n- 설명: ${canon.charDesc}` : ''}${canon.scenario ? `\n- 시나리오: ${canon.scenario}` : ''}`
          : '',
        canon.userName
          ? `\n# 사용자 페르소나 ({{user}} — 절대 NPC 취급·독립 캐릭터 설정 생성 금지)\n- 현재 {{user}} 이름: ${canon.userName}${canon.userDesc ? `\n- 페르소나 요약: ${canon.userDesc}` : ''}\n- 주의: "${canon.userName}"은(는) NPC가 아니라 사용자 본인({{user}})입니다. "${canon.userName}"을 subject로 삼아 캐릭터 설정을 만들거나 본문에 "${canon.userName}"을 직접 쓰지 말고, 반드시 {{user}}로 표기하세요.`
          : '',
        canon.chatVars?.length
          ? `\n# 현재 채팅 CBS 변수 (scriptstate — {{getvar::변수명}} 조건 분기에 활용 가능)\n${canon.chatVars.map(v => `- ${v.name} = ${v.value || '(빈값)'}${v.isNumeric ? ' (숫자)' : ''}`).join('\n')}`
          : '\n# 현재 채팅 CBS 변수 (scriptstate)\n- (등록된 채팅 변수 없음 — {{getvar::...}}를 임의로 만들지 말고 {{char}}·{{user}} 등 기본 CBS만 사용)',
        detailedLore.length
          ? `\n# 기존 RisuAI 로어북 (총 ${allLore.length}개 중 주요 ${detailedLore.length}개 — 비슷한 내용 재생성 절대 금지)\n${detailedLore.map(l => `- ${l.comment || '(무제)'} [${l.key || '키없음'}]: ${l.summary}`).join('\n')}`
          : '',
        indexOnlyLore.length
          ? `\n# 기타 기존 RisuAI 로어북 색인 (${indexOnlyLore.length}개 — 이미 등록된 주제이므로 중복 금지)\n${indexOnlyLore.map(l => `${l.comment || '(무제)'}[${l.key || ''}]`).join(', ')}`
          : '',
        (includeEntities && worldCtx.entities.length) ? `\n# 주요 주변 인물 / NPC (Entity Core — {{user}} 제외됨)\n${worldCtx.entities.map(e => `- ${e.name}${e.role ? ` (${e.role})` : ''}: ${e.summary}${e.motive ? ` / 동기: ${e.motive}` : ''}${e.speech ? ` / 말투: ${e.speech}` : ''}`).join('\n')}` : '',
        (includePlaces && worldCtx.places?.length)
          ? `\n# 등장 장소·지명 목록 (로어 기준 확장 대상)\n${worldCtx.places.map(p => `- ${p.name}: ${p.fromLore ? `[기존 로어 있음 · ${p.loreComment || '로어북'}] ${p.loreSummary}` : '[신규 지명 — 기본 성격·유명한 것·세부 스팟·연출 인사이트 구축 가능]'}`).join('\n')}`
          : '',
        (includeWorldDetail && (worldCtx.world.location || worldCtx.world.factions.length || worldCtx.world.rules.length || worldCtx.world.ripples?.length))
          ? `\n# 세계관 상태 (World Core)\n- 위치: ${worldCtx.world.location || '미상'} / 시간: ${worldCtx.world.time || '미상'} / 톤: ${worldCtx.world.tone || '미상'}\n- 세력: ${worldCtx.world.factions.join(', ') || '없음'}\n- 규칙: ${worldCtx.world.rules.join(' | ') || '없음'}\n- 기한: ${worldCtx.world.clocks.join(' | ') || '없음'}${worldCtx.world.ripples?.length ? `\n- 진행 중 여파: ${worldCtx.world.ripples.join(' | ')}` : ''}`
          : (!includeWorldDetail && worldCtx.world.location ? `\n# 현재 배경 참고\n- 위치: ${worldCtx.world.location}${worldCtx.world.tone ? ` / 톤: ${worldCtx.world.tone}` : ''}` : ''),
        includeWorldDetail?'확장 후보만 제안. 현재 지역의 상위·하위·인접 공간, 세력의 목적·구성원·관할, 사물의 기원과 전설을 참고하고 기존 설정을 덮어쓰지 않는다. '+compact([...(worldCtx.world.links||[]),...(worldCtx.world.groups||[]),...(worldCtx.world.objects||[])].join(' / '),260):'',
        includeStory&&worldCtx.story.threads.length?'미회수 단서와 이어지는 설정을 제안하되 결말을 확정하거나 비밀을 노출하지 않는다.':'',
        (includeStory && (worldCtx.story.beat || worldCtx.story.conflicts.length || worldCtx.story.threads.length))
          ? `\n# 서사 흐름 (Story Author)\n- 다음 비트: ${worldCtx.story.beat || '없음'}\n- 갈등: ${worldCtx.story.conflicts.join(' | ') || '없음'}\n- 떡밥: ${worldCtx.story.threads.join(' | ') || '없음'}`
          : '',
        (!catId && worldCtx.overseer)
          ? `\n# 오버시어 상태 및 서사 공백\n- 일관성 점수: ${worldCtx.overseer.healthScore} / 미해결 점검: ${worldCtx.overseer.openFindings}건${worldCtx.overseer.findings?.length ? `\n- 구체적 점검 항목:\n${worldCtx.overseer.findings.map(f => `  * ${f}`).join('\n')}` : ''}`
          : '',
        existingEntriesSummary.length ? `\n# 이미 승인된 EU 로어북 (중복·모순 금지)\n${existingEntriesSummary.join('\n')}` : '',
        existingTitles.length ? `\n# 대기 중이거나 기각된 제목 (중복 금지)\n${existingTitles.map(t => `- ${t}`).join('\n')}` : '',
        parentEntry ? `\n# 심화 후속(2단계) 기준 설정\n아래 설정이 대화에서 이미 드러났거나 확정되었습니다. 이 설정의 여파·숨은 이면·후속 인연으로 이어지는 다음 단계 EU 설정을 제안하세요.\n- 대상: ${parentEntry.subject || '미상'}\n- 제목: ${parentEntry.title}\n- 내용: ${parentEntry.content}` : '',
        focus ? `\n# 집중 대상: ${focus}` : '',
        catId ? `# 필수 생성 카테고리 (단독 지정 — 타 카테고리 생성 금지): ${catId} (${catMeta(catId).label})` : '',
        note ? `# 사용자 요청: ${note}` : ''
      ].filter(Boolean).join('\n');

      return { sys, user: lines };
    };

    // Generates proposals WITHOUT holding the main state lock during slow LLM calls;
    // merges into the latest state atomically inside withLock(scopeId, ...) afterward.
    const generateProposals = async (scopeId, opts = {}) => {
      if (inFlightGen.has(scopeId)) {
        return { ok: false, busy: true, added: 0, proposals: [], message: '이미 확장 설정을 생성 중입니다.' };
      }
      inFlightGen.add(scopeId);
      try {
        const snapSt = await withLock(scopeId, () => loadState(scopeId));
        const worldCtx = await collectWorldContext(scopeId, { fresh: true });
        const cfg = settings();
        const maxN = clamp(toInt(opts.limit ?? cfg.maxProposalsPerRun, 4), 1, 8, 4);
        const maxPending = clamp(toInt(cfg.maxPendingProposals, 12), 3, 40, 12);

        let candidates = [];
        let usedSource = 'heuristic';
        let llmError = '';

        const reqCat = opts.category && CAT_MAP[opts.category] ? opts.category : '';
        if (opts.forceHeuristic !== true) {
          const { sys, user } = buildPrompt(worldCtx, snapSt, opts);
          try {
            const catTag = reqCat ? ` [${catMeta(reqCat).label}]` : '';
            const resp = await sdk.llm.call(sys, user, {
              title: opts.parentEntry
                ? `EU 심화 후속 제안 (${compact(opts.parentEntry.title, 18)})`
                : (opts.focus ? `EU 확장 설정 제안${catTag} (${compact(opts.focus, 18)})` : `EU 확장 설정 제안${catTag}`),
              maxTokens: 2800,
              temperature: 0.75
            });
            const rawText = typeof resp === 'string' ? resp : String(resp?.text ?? resp?.content ?? '');
            const parsed = parseJsonPayload(rawText);
            const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.proposals) ? parsed.proposals : []);
            if (arr.length) {
              const userLow = String(worldCtx.canon?.userName || '').trim().toLowerCase();
              candidates = arr
                .map(x => normalizeEntry({ ...x, category:reqCat&&!x.category?reqCat:categoryFor(x,worldCtx), source: 'ai', parentId: opts.parentEntry?.id || '' }, false))
                .filter(x => x.title && x.content && x.key)
                .filter(x => !reqCat || x.category === reqCat)
                .filter(x => !userLow || String(x.subject || '').trim().toLowerCase() !== userLow);
              if (candidates.length) usedSource = 'ai';
            }
          } catch (err) {
            llmError = String(err?.message || err);
          }
        }

        if (!candidates.length) {
          candidates = buildHeuristicProposals(worldCtx, { ...opts, limit: maxN });
          usedSource = 'heuristic';
        }

        // Atomic merge under the unified scope lock so concurrent UI edits are never overwritten
        const allExistingLore = worldCtx.canon?.allNonEuLore || worldCtx.canon?.nonEuLore || [];
        const shouldAutoApply = Boolean(opts.autoApply) && (usedSource === 'ai' || opts.allowHeuristicAutoApply === true);
        let skippedDup = 0;
        const mergeRes = await withLock(scopeId, async () => {
          const latest = await loadState(scopeId);
          const existingAll = [...latest.entries, ...latest.proposals, ...latest.dismissed];
          const accepted = [];
          const autoAppliedEntries = [];
          const queuedProposals = [];
          for (const c of candidates) {
            if (isDuplicateCandidate(c, [...existingAll, ...accepted], allExistingLore)) {
              skippedDup += 1;
              continue;
            }
            accepted.push(c);
            if (shouldAutoApply) {
              const { patch } = autoFixEntrySpec(c, worldCtx);
              const fixedCand = normalizeEntry({ ...c, ...patch }, false);
              const issues = lintEntryKeys(fixedCand, worldCtx);
              const hasError = issues.some(i => i.level === 'error');
              if (!hasError && LibraContext.safe(fixedCand) && !conflict(fixedCand,worldCtx) && !fixedCand.private && fixedCand.title && fixedCand.content && fixedCand.key) {
                autoAppliedEntries.push(normalizeEntry({
                  ...fixedCand,
                  id: makeId('e'),
                  enabled: true,
                  autoApplied: true,
                  lifecycle: 'dormant',
                  triggerCount: 0,
                  lastTriggeredTurn: 0,
                  createdAt: now(),
                  updatedAt: now()
                }, true));
              } else {
                queuedProposals.push(fixedCand);
              }
            } else {
              queuedProposals.push(c);
            }
            if (accepted.length >= maxN) break;
          }
          let dirty = false;
          if (autoAppliedEntries.length) {
            latest.entries = [...autoAppliedEntries, ...latest.entries];
            dirty = true;
          }
          if (queuedProposals.length) {
            latest.proposals = [...queuedProposals, ...latest.proposals].slice(0, maxPending);
            dirty = true;
          }
          if (opts.isAutoRun) {
            latest.lastAutoRun = {
              at: now(),
              turnIdx: latest.lastTurnIdx,
              added: accepted.length,
              autoApplied: autoAppliedEntries.length,
              queued: queuedProposals.length,
              skippedDup,
              source: usedSource
            };
            dirty = true;
          }
          if (dirty) await saveState(scopeId, latest);
          return { accepted, autoAppliedEntries, queuedProposals };
        });

        let lore = null;
        if (mergeRes.autoAppliedEntries.length) {
          lore = await afterEntryChange(scopeId);
          if (opts.isAutoRun) {
            widgetFeedback = `🤖 자동 반영 ${mergeRes.autoAppliedEntries.length}건 완료${mergeRes.queuedProposals.length ? ` (대기 ${mergeRes.queuedProposals.length}건)` : ''}`;
            scheduleDockWidgetSync(scopeId);
          }
        }

        return {
          ok: true,
          added: mergeRes.accepted.length,
          autoApplied: mergeRes.autoAppliedEntries.length,
          queued: mergeRes.queuedProposals.length,
          skippedDup,
          proposals: mergeRes.queuedProposals,
          entries: mergeRes.autoAppliedEntries,
          source: usedSource,
          llmError,
          lore,
          cores: worldCtx.cores
        };
      } finally {
        inFlightGen.delete(scopeId);
      }
    };

    // ── Queue & Entry Mutations ──
    const afterEntryChange = async (scopeId) => {
      if (settings().autoSyncLore === false) return { ok: true, skipped: true };
      return syncLore(scopeId);
    };

    const updateProposal = async (scopeId, id, patch = {}) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const p = st.proposals.find(x => x.id === id);
      if (!p) return { ok: false, reason: 'missing' };
      if (patch.category !== undefined) p.category = validCat(patch.category);
      if (patch.subject !== undefined) p.subject = compact(patch.subject, 48);
      if (patch.title !== undefined) p.title = compact(patch.title, 80);
      if (patch.content !== undefined) p.content = normText(patch.content);
      if (patch.sceneInsight !== undefined) p.sceneInsight = compact(patch.sceneInsight, 260);
      if (patch.key !== undefined) p.key = normalizeKeys(patch.key);
      if (patch.secondkey !== undefined) p.secondkey = normalizeKeys(patch.secondkey);
      if (patch.selective !== undefined) p.selective = Boolean(patch.selective && p.secondkey);
      if (patch.useRegex !== undefined) p.useRegex = Boolean(patch.useRegex);
      if (patch.activationPercent !== undefined) p.activationPercent = clamp(toInt(patch.activationPercent, 100), 1, 100, 100);
      p.updatedAt = now();
      await saveState(scopeId, st);
      return { ok: true, proposal: { ...p } };
    });

    const approveProposal = async (scopeId, id, override = null) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const idx = st.proposals.findIndex(x => x.id === id);
        if (idx < 0) return { ok: false, reason: 'missing', message: '제안 항목을 찾지 못했습니다.' };
        const p = { ...st.proposals[idx], ...(override && typeof override === 'object' ? override : {}) };
        const entry = normalizeEntry({
          ...p,
          id: makeId('e'),
          enabled: true,
          lifecycle: 'dormant',
          triggerCount: 0,
          lastTriggeredTurn: 0,
          edited: Boolean(override),
          createdAt: now(),
          updatedAt: now()
        }, true);
        if (!entry.title || !entry.content) return { ok: false, reason: 'empty', message: '제목과 내용을 모두 입력하세요.' };
        if (!entry.key) return { ok: false, reason: 'no_key', message: 'RisuAI 활성화 키(key)를 최소 1개 이상 입력하세요.' };
        st.proposals.splice(idx, 1);
        st.entries.unshift(entry);
        await saveState(scopeId, st);
        editingProposal.delete(id);
        return { ok: true, entry };
      });
      if (res.ok) res.lore = await afterEntryChange(scopeId);
      return res;
    };

    const approveAllPending = async (scopeId,selected=null) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const toApprove = [];
        const keep = [];
        for (const p of st.proposals) {
          if ((!selected||selected.includes(p.id))&&p.status !== 'held' && p.title && p.content && p.key) toApprove.push(p);
          else keep.push(p);
        }
        if (!toApprove.length) return { ok: false, count: 0, message: '승인할 대기 제안이 없습니다.' };
        const created = toApprove.map(p => normalizeEntry({
          ...p,
          id: makeId('e'),
          enabled: true,
          lifecycle: 'dormant',
          triggerCount: 0,
          lastTriggeredTurn: 0,
          createdAt: now(),
          updatedAt: now()
        }, true));
        st.proposals = keep;
        st.entries = [...created, ...st.entries];
        await saveState(scopeId, st);
        toApprove.forEach(p => editingProposal.delete(p.id));
        return { ok: true, count: created.length };
      });
      if (res.ok) res.lore = await afterEntryChange(scopeId);
      return res;
    };

    const dismissAllPending = async (scopeId) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const toDismiss = [];
      const keep = [];
      for (const p of st.proposals) {
        if (p.status !== 'held') toDismiss.push(p);
        else keep.push(p);
      }
      if (!toDismiss.length) return { ok: false, count: 0, message: '기각할 대기 제안이 없습니다.' };
      const ts = now();
      const archived = toDismiss.map(p => ({
        id: p.id,
        category: p.category,
        subject: p.subject,
        title: p.title,
        content: p.content,
        key: p.key,
        secondkey: p.secondkey,
        selective: p.selective,
        useRegex: p.useRegex,
        activationPercent: p.activationPercent,
        reason: p.reason,
        sig: itemSig(p.title, p.subject),
        dismissedAt: ts
      }));
      st.proposals = keep;
      st.dismissed = [...archived, ...st.dismissed].slice(0, 80);
      await saveState(scopeId, st);
      toDismiss.forEach(p => editingProposal.delete(p.id));
      return { ok: true, count: archived.length };
    });

    const holdProposal = async (scopeId, id, hold = true) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const p = st.proposals.find(x => x.id === id);
      if (!p) return { ok: false, reason: 'missing' };
      p.status = hold ? 'held' : 'pending';
      p.updatedAt = now();
      await saveState(scopeId, st);
      return { ok: true, status: p.status };
    });

    const dismissProposal = async (scopeId, id) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const idx = st.proposals.findIndex(x => x.id === id);
      if (idx < 0) return { ok: false, reason: 'missing' };
      const [p] = st.proposals.splice(idx, 1);
      st.dismissed.unshift({
        id: p.id,
        category: p.category,
        subject: p.subject,
        title: p.title,
        content: p.content,
        key: p.key,
        secondkey: p.secondkey,
        selective: p.selective,
        useRegex: p.useRegex,
        activationPercent: p.activationPercent,
        reason: p.reason,
        sig: itemSig(p.title, p.subject),
        dismissedAt: now()
      });
      st.dismissed = st.dismissed.slice(0, 80);
      await saveState(scopeId, st);
      editingProposal.delete(id);
      return { ok: true };
    });

    const deleteProposal = async (scopeId, id) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const before = st.proposals.length;
      st.proposals = st.proposals.filter(x => x.id !== id);
      if (st.proposals.length === before) return { ok: false, reason: 'missing' };
      await saveState(scopeId, st);
      editingProposal.delete(id);
      simResults.delete(id);
      return { ok: true };
    });

    const deleteAllProposals = async (scopeId, opts = {}) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const includeHeld = opts.includeHeld !== false;
      const removed = [];
      const keep = [];
      for (const p of st.proposals) {
        if (includeHeld || p.status !== 'held') removed.push(p);
        else keep.push(p);
      }
      if (!removed.length) return { ok: false, count: 0, message: '삭제할 대기열 제안이 없습니다.' };
      st.proposals = keep;
      await saveState(scopeId, st);
      removed.forEach(p => { editingProposal.delete(p.id); simResults.delete(p.id); });
      return { ok: true, count: removed.length };
    });

    const restoreDismissed = async (scopeId, id) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const idx = st.dismissed.findIndex(x => x.id === id);
      if (idx < 0) return { ok: false, reason: 'missing' };
      const [d] = st.dismissed.splice(idx, 1);
      st.proposals.unshift(normalizeEntry({ ...d, id: makeId('p'), status: 'pending', updatedAt: now() }, false));
      await saveState(scopeId, st);
      return { ok: true };
    });

    const deleteDismissed = async (scopeId, id) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const before = st.dismissed.length;
      st.dismissed = st.dismissed.filter(x => x.id !== id);
      if (st.dismissed.length === before) return { ok: false, reason: 'missing' };
      await saveState(scopeId, st);
      return { ok: true };
    });

    const clearDismissed = async (scopeId) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const count = st.dismissed.length;
      if (!count) return { ok: false, count: 0, message: '비울 기각 기록이 없습니다.' };
      st.dismissed = [];
      await saveState(scopeId, st);
      return { ok: true, count };
    });

    const addManualEntry = async (scopeId, spec = {}) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const entry = normalizeEntry({ ...spec, id: makeId('e'), source: 'manual', enabled: true, lifecycle: 'dormant', edited: false }, true);
        if (!entry.title || !entry.content) return { ok: false, reason: 'empty', message: '제목과 내용을 모두 입력하세요.' };
        if (!entry.key && entry.subject) entry.key = normalizeKeys(String(entry.subject).replace(/\{\{[^}]+\}\}/g, '').trim());
        if (!entry.key) return { ok: false, reason: 'no_key', message: '활성화 키(key)를 최소 1개 이상 입력하세요. 대상 이름이 있으면 자동으로 키로 사용합니다.' };
        if (!entry.secondkey) entry.selective = false;
        st.entries.unshift(entry);
        await saveState(scopeId, st);
        return { ok: true, entry };
      });
      if (res.ok) res.lore = await afterEntryChange(scopeId);
      return res;
    };

    const updateEntry = async (scopeId, id, patch = {}) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const e = st.entries.find(x => x.id === id);
        if (!e) return { ok: false, reason: 'missing' };
        const versions=st.versions||[];
        if(patch.restore){
          const prev=versions.slice().reverse().find(x=>x.id===id);
          if(!prev)return {ok:false,reason:'no_version'};
          patch={...prev};
        }
        if((patch.from&&!dateKey(patch.from))||(patch.until&&!dateKey(patch.until))||dateKey(patch.until)&&dateKey(patch.from)>dateKey(patch.until))
          return {ok:false,toast:'작중 날짜 범위를 확인하세요.'};
        const {title,subject,category,key,content,secondkey,selective,useRegex,activationPercent,sceneInsight}=e;
        st.versions=[...versions,{id,title,subject,category,key,content,secondkey,selective,useRegex,activationPercent,sceneInsight,private:e.private,requires:e.requires,from:e.from,until:e.until,era:e.era}].slice(-12);
        for(const k of ['private','requires','era','from','until'])if(patch[k]!==undefined)e[k]=patch[k];
        if(e.requires){
          const seen=new Set([id]);
          for(let next=e.requires;next;){
            const found=st.entries.filter(x=>x.id===next||x.title===next);
            if(found.length!==1||seen.has(found[0].id)||seen.size>=24)return {ok:false,toast:'중복·순환 없는 선행 설정의 제목 또는 ID를 확인하세요.'};
            seen.add(found[0].id);next=found[0].requires;
          }
        }
        if (patch.category !== undefined) e.category = validCat(patch.category);
        if (patch.subject !== undefined) e.subject = compact(patch.subject, 48);
        if (patch.title !== undefined) {
          const t = compact(patch.title, 80);
          if (!t) return { ok: false, reason: 'empty', message: '제목이 비어 있습니다.' };
          e.title = t;
        }
        if (patch.content !== undefined) {
          const c = normText(patch.content);
          if (!c) return { ok: false, reason: 'empty', message: '내용이 비어 있습니다.' };
          e.content = c;
        }
        if (patch.sceneInsight !== undefined) e.sceneInsight = compact(patch.sceneInsight, 260);
        if (patch.key !== undefined) {
          const k = normalizeKeys(patch.key);
          if (!k) return { ok: false, reason: 'no_key', message: '활성화 키를 최소 1개 이상 입력하세요.' };
          e.key = k;
        }
        if (patch.secondkey !== undefined) e.secondkey = normalizeKeys(patch.secondkey);
        if (patch.selective !== undefined) e.selective = Boolean(patch.selective && e.secondkey);
        if (patch.useRegex !== undefined) e.useRegex = Boolean(patch.useRegex);
        if (patch.activationPercent !== undefined) e.activationPercent = clamp(toInt(patch.activationPercent, 100), 1, 100, 100);
        e.edited = true;
        e.updatedAt = now();
        await saveState(scopeId, st);
        editingEntry.delete(id);
        return { ok: true, entry: { ...e } };
      });
      if (res.ok) res.lore = await afterEntryChange(scopeId);
      return res;
    };

    const setEntryEnabled = async (scopeId, id, enabled) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const e = st.entries.find(x => x.id === id);
        if (!e) return { ok: false, reason: 'missing' };
        e.enabled = Boolean(enabled);
        if (e.enabled && e.lifecycle === 'canonized') e.lifecycle = e.triggerCount > 0 ? 'triggered' : 'dormant';
        e.updatedAt = now();
        await saveState(scopeId, st);
        return { ok: true, enabled: e.enabled };
      });
      if (res.ok) res.lore = await afterEntryChange(scopeId);
      return res;
    };

    // Only archive after the owning core confirms the write.
    const promoteToCanon = async (scopeId,id) => {
      const staged=await withLock(scopeId,async()=>{
        const st=await loadState(scopeId), e=st.entries.find(x=>x.id===id);
        if(!e||e.lifecycle==='canonized')return {ok:false,reason:'missing_or_promoted'};
        if(!sdk.isConnected()||!LibraContext.safe(e)||!available(e,st.entries,st.storyDate))return {ok:false,reason:'inactive',message:'연결과 공개 조건을 확인하세요.'};
        const targetCore=['place','world'].includes(e.category)?'libra.world.core':'libra.entity.core';
        const before=deepCopy(e);
        const res=await safeIpc(targetCore,'eu:canonize',{scopeId,entry:{id,category:e.category,subject:e.subject,title:e.title,content:e.content}},5500);
        if(!res?.ok||res.target!==(targetCore==='libra.world.core'?'worldCore':'entityCore')||res.scopeId&&res.scopeId!==scopeId)return {ok:false,coreAck:false,reason:res?.reason||'missing_ack',message:'대상 코어 반영 미확인. 원본을 유지합니다.'};
        e.lifecycle='canonized';e.pendingSync=false;e.enabled=false;e.canonizedAt=e.updatedAt=now();
        await saveState(scopeId,st);
        return {ok:true,entry:{...e},targetCore,coreAck:true,before};
      });
      if(!staged.ok)return staged;
      const {before,...result}=staged;
      const lore=await afterEntryChange(scopeId).catch(()=>({ok:false}));
      if(!lore?.ok){
        await withLock(scopeId,async()=>{
          const st=await loadState(scopeId),e=st.entries.find(x=>x.id===id);
          if(e?.canonizedAt!==result.entry.canonizedAt||e.updatedAt!==result.entry.updatedAt)return;
          st.entries[st.entries.indexOf(e)]={...before,pendingSync:true};
          await saveState(scopeId,st);
        });
        return {...result,ok:false,lore,reason:'sync_pending',message:'코어 등록 완료. 원본을 유지했으니 로어북 동기화 후 다시 승격하세요.'};
      }
      return {...result,lore};
    };

    const deleteEntry = async (scopeId, id) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const before = st.entries.length;
        st.entries = st.entries.filter(x => x.id !== id);
        if (st.entries.length === before) return { ok: false, reason: 'missing' };
        await saveState(scopeId, st);
        editingEntry.delete(id);
        return { ok: true };
      });
      if (res.ok) res.lore = await afterEntryChange(scopeId);
      return res;
    };

    // ── Event Studio (One-Shot / Conditional / Armed Narrative Events) ──
    const buildHeuristicEvents = (worldCtx, opts = {}) => {
      const maxN = clamp(toInt(opts.limit ?? 2, 2), 1, 4, 2);
      const focus = compact(opts.focus || '', 48);
      const explicitMode = opts.triggerMode && EVENT_MODE_MAP[opts.triggerMode] ? opts.triggerMode : '';
      const mode1 = explicitMode || 'conditional';
      const mode2 = explicitMode || 'random';
      const primaryEntity = focus
        ? (worldCtx.entities.find(e => e.name.includes(focus)) || { name: focus })
        : (worldCtx.entities[0] || (worldCtx.canon?.charName ? { name: worldCtx.canon.charName } : null));
      const isMainChar = !focus && (!worldCtx.canon?.charName || primaryEntity?.name?.toLowerCase() === worldCtx.canon.charName.toLowerCase());
      const charRef = primaryEntity?.name ? (isMainChar ? '{{char}}' : primaryEntity.name) : '{{char}}';
      const loc = worldCtx.world.location || worldCtx.places?.[0]?.name || '';
      const out = [];
      out.push({
        title: loc ? `${loc}의 예기치 않은 돌발 변수` : '예기치 않은 오해와 긴급 요청',
        subject: primaryEntity?.name || loc || '현장',
        triggerMode: mode1,
        lifecycle: 'draft',
        premise: `${loc ? `${loc}에서 ` : ''}갑작스러운 외부 변수(예기치 않은 제3자의 등장, 연락 두절, 혹은 잘못 전해진 소문)가 발생해 ${charRef}가 평소보다 당황하거나 급하게 {{user}}의 판단을 구해야 하는 상황에 놓인다.`,
        branches: `① {{user}}가 적극적으로 개입해 수습하면 ${charRef}의 신뢰와 의지가 크게 깊어진다. ② {{user}}가 거리를 두거나 냉정하게 선을 그으면 ${charRef}가 혼자 떠안으려 하며 묘한 실망과 긴장감이 남는다. ③ {{user}}가 제3의 조건을 제시하면 새로운 거래나 비밀 공유로 이어진다.`,
        aftermath: `이 사건의 결말에 따라 ${charRef}가 {{user}}를 대하는 거리감과 신뢰 기준이 뚜렷하게 달라지며, 이후 대화에서도 이 일의 여파가 은근히 언급된다.`,
        key: mode1 === 'armed' ? '' : (primaryEntity?.name || loc || '소문,연락'),
        secondkey: mode1 === 'armed' ? '' : '갑자기,문제,연락,소문,오해,당황',
        selective: mode1 !== 'armed',
        activationPercent: mode1 === 'random' ? 40 : 100,
        cbsCondition: '',
        autoResolve: true,
        source: 'heuristic'
      });
      if (maxN > 1) {
        out.push({
          title: '우연한 단서 발견과 숨겨진 이면',
          subject: primaryEntity?.name || '주변 인물',
          triggerMode: mode2,
          lifecycle: 'draft',
          premise: `${charRef}가 미처 챙기지 못한 작은 물건·메모·또는 제3자의 지나가는 한마디가 {{user}}의 시야에 들어오면서, 그동안 드러나지 않았던 사정이나 숨긴 감정의 실마리가 자연스럽게 노출된다.`,
          branches: `① {{user}}가 직접 물어보면 ${charRef}가 잠시 망설이다 속내의 일부를 털어놓거나 화제를 돌린다. ② {{user}}가 모른 척 넘어가면 ${charRef}가 안도하면서도 {{user}}가 눈치챘는지 계속 의식하게 된다.`,
          aftermath: `드러난 단서와 {{user}}의 태도가 둘 사이의 새로운 비밀 또는 미묘한 긴장 축으로 자리 잡는다.`,
          key: mode2 === 'armed' ? '' : (primaryEntity?.name || '단서,메모'),
          secondkey: mode2 === 'armed' ? '' : '물건,메모,비밀,우연히,발견,숨기',
          selective: mode2 !== 'armed',
          activationPercent: mode2 === 'random' ? 35 : 100,
          cbsCondition: '',
          autoResolve: true,
          source: 'heuristic'
        });
      }
      return out.slice(0, maxN).map(normalizeEvent);
    };

    const buildEventPrompt = (worldCtx, st, opts = {}) => {
      const maxN = clamp(toInt(opts.limit ?? 2, 2), 1, 4, 2);
      const focus = compact(opts.focus || '', 60);
      const note = compact(opts.note || '', 260);
      const mode = opts.triggerMode && EVENT_MODE_MAP[opts.triggerMode] ? opts.triggerMode : '';
      const canon = worldCtx.canon || {};
      const existingEventTitles = (st.events || []).map(e => e.title).filter(Boolean).slice(0, 16);
      const modeGuides = {
        conditional: '- conditional (키워드·CBS 조건 발동): activationPercent는 반드시 100으로 설정하고, 대화에 실제로 등장할 구체적 key/secondkey(및 적합한 채팅 변수가 있을 때만 cbsCondition)를 지정하세요.',
        random: '- random (돌발 확률 발동): activationPercent는 25~50 사이로 설정하고, 일상 대화 중 자연스럽게 돌발할 수 있는 key/secondkey를 지정하세요.',
        armed: '- armed (다음 턴 즉시 투입): 지금 현재 장면에 곧바로 터뜨릴 1회성 사건으로 설계하고, activationPercent는 100, key와 secondkey와 cbsCondition은 빈 문자열("")로 두세요.'
      };
      const schemaMode = mode || 'conditional|random|armed';
      const sys = [
        '당신은 "LIBRA Expanded Universe (EU)" 사건·이벤트 기획자입니다.',
        '영구 설정집(Codex)과 달리, 여기서는 대화 중 특정 조건이나 시점에 1회성으로 터뜨려 서사를 흔드는 "사건·이벤트"를 설계합니다.',
        '반드시 JSON 객체 하나만 출력하세요. 마크다운 코드펜스나 앞뒤 설명을 쓰지 마세요.',
        '',
        mode ? `응답 스키마 (단일 지정 발동 방식: ${mode} 전용):` : '응답 스키마:',
        `{ "events": [ { "title": "짧은 사건 제목", "subject": "관련 인물 또는 장소명", "triggerMode": "${schemaMode}", "premise": "사건의 발단 상황(2~3문장, 외부 변수와 주변 인물 움직임만 서술, {{user}} 행동 강제 절대 금지)", "branches": "{{user}}의 선택에 따른 2~3갈래 전개 분기(① ... ② ...)", "aftermath": "사건 이후 남는 여파·관계 변화 1~2문장", "key": "${mode === 'armed' ? '' : '주키워드1,주키워드2'}", "secondkey": "${mode === 'armed' ? '' : '보조키워드1,보조키워드2'}", "selective": ${mode === 'armed' ? 'false' : 'true'}, "activationPercent": ${mode === 'random' ? 35 : 100}, "cbsCondition": "${mode === 'armed' ? '' : '선택 CBS 조건식(예: {{greater_equal::{{getvar::변수명}}::50}} — 실제 채팅 변수가 없으면 빈 문자열)'}" } ] }`,
        '',
        mode
          ? `필수 발동 방식 제약 (절대 준수 — 타 발동 방식 생성 금지):\n- 사용자가 [${mode} (${eventModeMeta(mode).label})] 발동 방식만 단독 지정했습니다. events 배열의 모든 항목은 반드시 "triggerMode": "${mode}"로만 작성하세요. 다른 발동 방식은 단 1개도 생성하지 마세요.\n${modeGuides[mode]}`
          : `발동 방식 안내:\n${Object.values(modeGuides).join('\n')}`,
        '',
        '사건·이벤트 작성 규칙 (매우 중요):',
        '- {{user}}의 대사·행동·감정을 절대 강제하지 마세요. 오직 외부에서 벌어지는 발단 상황(premise)과 {{user}}의 대응에 따른 주변 인물({{char}}/NPC)의 반응 갈래(branches)만 작성하세요.',
        '- 페르소나 실명을 하드코딩하지 말고 반드시 {{user}}를 사용하세요. 범용 메인 캐릭터는 {{char}}, 특정 조연은 고유명을 사용하세요.',
        mode !== 'armed' ? '- cbsCondition은 아래 "# 현재 채팅 CBS 변수"에 실제로 존재하는 변수명만 사용하세요. 적합한 변수가 없으면 반드시 빈 문자열("")로 두세요.' : '',
        mode !== 'armed' ? '- key/secondkey에는 CBS({{user}} 등)나 한국어 1글자·흔한 단어를 넣지 마세요.' : '',
        `- 최대 ${maxN}개의 사건·이벤트를 제안하세요.`
      ].filter(Boolean).join('\n');
      const lines = [
        '# 현재 장면 요약',
        worldCtx.lastScene || '(요약 없음)',
        (canon.charName || canon.charDesc || canon.scenario)
          ? `\n# 캐릭터 카드 기본 정사 ({{char}})\n- 이름: ${canon.charName || '미상'}${canon.charDesc ? `\n- 설명: ${canon.charDesc}` : ''}${canon.scenario ? `\n- 시나리오: ${canon.scenario}` : ''}`
          : '',
        canon.userName
          ? `\n# 사용자 페르소나 ({{user}})\n- 이름: ${canon.userName} (본문에서는 반드시 {{user}} 사용)`
          : '',
        mode !== 'armed'
          ? (canon.chatVars?.length
            ? `\n# 현재 채팅 CBS 변수 (scriptstate)\n${canon.chatVars.map(v => `- ${v.name} = ${v.value || '(빈값)'}${v.isNumeric ? ' (숫자)' : ''}`).join('\n')}`
            : '\n# 현재 채팅 CBS 변수 (scriptstate)\n- (없음 — cbsCondition은 빈 문자열로 둘 것)')
          : '',
        worldCtx.entities.length ? `\n# 주요 주변 인물 / NPC\n${worldCtx.entities.map(e => `- ${e.name}${e.role ? ` (${e.role})` : ''}: ${e.summary}`).join('\n')}` : '',
        worldCtx.places?.length ? `\n# 등장 장소\n${worldCtx.places.map(p => `- ${p.name}`).join('\n')}` : '',
        (worldCtx.story.beat || worldCtx.story.conflicts.length || worldCtx.story.threads.length)
          ? `\n# 서사 흐름\n- 다음 비트: ${worldCtx.story.beat || '없음'}\n- 갈등: ${worldCtx.story.conflicts.join(' | ') || '없음'}\n- 떡밥: ${worldCtx.story.threads.join(' | ') || '없음'}`
          : '',
        existingEventTitles.length ? `\n# 이미 작성된 이벤트 (중복 금지)\n${existingEventTitles.map(t => `- ${t}`).join('\n')}` : '',
        focus ? `\n# 집중 대상: ${focus}` : '',
        mode ? `# 필수 발동 방식 (단독 지정 — 타 방식 생성 금지): ${mode} (${eventModeMeta(mode).label})` : '',
        note ? `# 사용자 이벤트 아이디어: ${note}` : ''
      ].filter(Boolean).join('\n');
      return { sys, user: lines };
    };

    const generateEvents = async (scopeId, opts = {}) => {
      if (inFlightEventGen.has(scopeId)) {
        return { ok: false, busy: true, added: 0, events: [], message: '이미 사건·이벤트를 기획 중입니다.' };
      }
      inFlightEventGen.add(scopeId);
      try {
        const snapSt = await withLock(scopeId, () => loadState(scopeId));
        const worldCtx = await collectWorldContext(scopeId, { fresh: true });
        const maxN = clamp(toInt(opts.limit ?? 2, 2), 1, 4, 2);
        const reqMode = opts.triggerMode && EVENT_MODE_MAP[opts.triggerMode] ? opts.triggerMode : '';
        let candidates = [];
        let usedSource = 'heuristic';
        let llmError = '';
        if (opts.forceHeuristic !== true) {
          const { sys, user } = buildEventPrompt(worldCtx, snapSt, opts);
          try {
            const modeTag = reqMode ? ` [${eventModeMeta(reqMode).label}]` : '';
            const resp = await sdk.llm.call(sys, user, {
              title: opts.focus ? `EU 사건·이벤트 기획${modeTag} (${compact(opts.focus, 16)})` : `EU 사건·이벤트 기획${modeTag}`,
              maxTokens: 2400,
              temperature: 0.8
            });
            const rawText = typeof resp === 'string' ? resp : String(resp?.text ?? resp?.content ?? '');
            const parsed = parseJsonPayload(rawText);
            const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.events) ? parsed.events : []);
            if (arr.length) {
              candidates = arr
                .map(x => normalizeEvent({ ...x, lifecycle: 'draft', source: 'ai' }))
                .filter(x => x.title && x.premise)
                .filter(x => !reqMode || x.triggerMode === reqMode);
              if (candidates.length) usedSource = 'ai';
            }
          } catch (err) {
            llmError = String(err?.message || err);
          }
        }
        if (!candidates.length) {
          candidates = buildHeuristicEvents(worldCtx, { ...opts, limit: maxN });
          usedSource = 'heuristic';
        }
        const added = await withLock(scopeId, async () => {
          const latest = await loadState(scopeId);
          const existingTitles = new Set((latest.events || []).map(e => itemSig(e.title, e.subject)));
          const accepted = [];
          for (const ev of candidates) {
            const sig = itemSig(ev.title, ev.subject);
            if (existingTitles.has(sig)) continue;
            existingTitles.add(sig);
            accepted.push(ev);
            if (accepted.length >= maxN) break;
          }
          if (accepted.length) {
            latest.events = [...accepted, ...(latest.events || [])].slice(0, 40);
            await saveState(scopeId, latest);
          }
          return accepted;
        });
        return { ok: true, added: added.length, events: added, source: usedSource, llmError };
      } finally {
        inFlightEventGen.delete(scopeId);
      }
    };

    const addManualEvent = async (scopeId, spec = {}) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const ev = normalizeEvent({ ...spec, id: makeId('ev'), source: 'manual', lifecycle: spec.armNow ? 'armed' : 'draft' });
        if (!ev.title || !ev.premise) return { ok: false, reason: 'empty', message: '이벤트 제목과 발단 상황을 모두 입력하세요.' };
        if (ev.triggerMode !== 'armed' && !ev.key) return { ok: false, reason: 'no_key', message: '키워드/확률 발동 이벤트는 주 활성화 키(key)가 필요합니다.' };
        st.events = [ev, ...(st.events || [])].slice(0, 40);
        await saveState(scopeId, st);
        return { ok: true, event: ev };
      });
      if (res.ok && res.event?.lifecycle === 'armed') res.lore = await syncLore(scopeId);
      return res;
    };

    const updateEvent = async (scopeId, id, patch = {}) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const ev = (st.events || []).find(x => x.id === id);
        if (!ev) return { ok: false, reason: 'missing' };
        if (patch.title !== undefined) ev.title = compact(patch.title, 80) || ev.title;
        if (patch.subject !== undefined) ev.subject = compact(patch.subject, 48);
        if (patch.triggerMode !== undefined) ev.triggerMode = validEventMode(patch.triggerMode);
        if (patch.premise !== undefined) ev.premise = normText(patch.premise) || ev.premise;
        if (patch.branches !== undefined) ev.branches = normText(patch.branches);
        if (patch.aftermath !== undefined) ev.aftermath = normText(patch.aftermath);
        if (patch.key !== undefined) ev.key = normalizeKeys(patch.key);
        if (patch.secondkey !== undefined) ev.secondkey = normalizeKeys(patch.secondkey);
        if (patch.selective !== undefined) ev.selective = Boolean(patch.selective && ev.secondkey);
        if (patch.useRegex !== undefined) ev.useRegex = Boolean(patch.useRegex);
        if (patch.activationPercent !== undefined) ev.activationPercent = clamp(toInt(patch.activationPercent, 100), 1, 100, 100);
        if (patch.cbsCondition !== undefined) ev.cbsCondition = compact(patch.cbsCondition, 180);
        if (patch.autoResolve !== undefined) ev.autoResolve = Boolean(patch.autoResolve);
        ev.updatedAt = now();
        await saveState(scopeId, st);
        editingEvent.delete(id);
        return { ok: true, event: { ...ev } };
      });
      if (res.ok && res.event?.lifecycle === 'armed') res.lore = await syncLore(scopeId);
      return res;
    };

    const setEventLifecycle = async (scopeId, id, lifecycle) => {
      const nextState = validEventLifecycle(lifecycle);
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const ev = (st.events || []).find(x => x.id === id);
        if (!ev) return { ok: false, reason: 'missing', message: '이벤트를 찾지 못했습니다.' };
        if (nextState === 'armed' && ev.triggerMode !== 'armed' && !ev.key) {
          return { ok: false, reason: 'no_key', message: '장전하려면 주 활성화 키(key)를 입력하거나 발동 방식을 [다음 턴 즉시 투입]으로 바꾸세요.' };
        }
        ev.lifecycle = nextState;
        if (nextState === 'resolved') ev.resolvedAt = now();
        if (nextState === 'armed') ev.resolvedAt = 0;
        ev.updatedAt = now();
        await saveState(scopeId, st);
        return { ok: true, event: { ...ev } };
      });
      if (res.ok) res.lore = await syncLore(scopeId);
      return res;
    };

    const promoteEventAftermath = async (scopeId, id) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const ev = (st.events || []).find(x => x.id === id);
        if (!ev) return { ok: false, reason: 'missing', message: '이벤트를 찾지 못했습니다.' };
        const body = ev.aftermath || ev.premise;
        const key = ev.key || ev.subject || ev.title;
        const entry = normalizeEntry({
          id: makeId('e'),
          category: 'relation',
          subject: ev.subject || '',
          title: `${ev.title} 이후의 여파`,
          content: body,
          sceneInsight: `이전 사건(${ev.title})의 여파가 이후 대화에서도 자연스럽게 이어지도록 참고한다.`,
          key,
          secondkey: ev.secondkey || '',
          selective: Boolean(ev.secondkey),
          activationPercent: 100,
          source: 'manual',
          enabled: true,
          lifecycle: 'dormant'
        }, true);
        st.entries.unshift(entry);
        await saveState(scopeId, st);
        return { ok: true, entry };
      });
      if (res.ok) res.lore = await afterEntryChange(scopeId);
      return res;
    };

    const deleteEvent = async (scopeId, id) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const before = (st.events || []).length;
        const wasArmed = (st.events || []).some(x => x.id === id && x.lifecycle === 'armed');
        st.events = (st.events || []).filter(x => x.id !== id);
        if (st.events.length === before) return { ok: false, reason: 'missing' };
        await saveState(scopeId, st);
        editingEvent.delete(id);
        return { ok: true, wasArmed };
      });
      if (res.ok && res.wasArmed) res.lore = await syncLore(scopeId);
      return res;
    };

    const triggerJsonDownload = (fileName, jsonText) => {
      try {
        const d = typeof getDoc === 'function' ? getDoc() : (typeof document !== 'undefined' ? document : null);
        const BlobCtor = d?.defaultView?.Blob || (typeof Blob !== 'undefined' ? Blob : null);
        const URL_ = d?.defaultView?.URL || (typeof URL !== 'undefined' ? URL : null);
        if (d?.createElement && d?.body?.appendChild && BlobCtor && URL_?.createObjectURL) {
          const blob = new BlobCtor([String(jsonText || '')], { type: 'application/json;charset=utf-8' });
          const href = URL_.createObjectURL(blob);
          const a = d.createElement('a');
          a.href = href;
          a.download = fileName;
          d.body.appendChild(a);
          a.click?.();
          a.remove?.();
          setTimeout(() => { try { URL_.revokeObjectURL?.(href); } catch (_) {} }, 4000);
          return true;
        }
      } catch (_) {}
      return false;
    };

    const makeBackupFileName = (sourceChar = '') => {
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
      const safeChar = String(sourceChar || '').replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 24);
      return safeChar ? `libra-eu-${safeChar}-${stamp}.json` : `libra-eu-backup-${stamp}.json`;
    };

    // Export / Import EU Pack (JSON Backup & Cross-Chat Restore)
    const exportPack = async (scopeId, opts = {}) => {
      const st = await loadState(scopeId);
      const live = await withTimeout(readLiveChat(), 900, null);
      const sourceChar = compact(live?.character?.name || '', 48);
      const includeProposals = Boolean(opts.includeProposals);
      const pack = {
        schema: 'libra-eu-pack/v2',
        exportedAt: new Date().toISOString(),
        version: PLUGIN_VERSION,
        sourceChar,
        entries: st.entries.map(e => ({
          id:e.id,private:e.private,requires:e.requires,from:e.from,until:e.until,era:e.era,
          category: e.category,
          subject: e.subject,
          title: e.title,
          content: e.content,
          sceneInsight: e.sceneInsight || '',
          key: e.key,
          secondkey: e.secondkey,
          selective: e.selective,
          useRegex: e.useRegex,
          activationPercent: e.activationPercent,
          enabled: e.enabled,
          lifecycle: e.lifecycle,
          reason: e.reason || ''
        }))
      };
      if (includeProposals && st.proposals.length) {
        pack.proposals = st.proposals.map(p => ({
          category: p.category,
          subject: p.subject,
          title: p.title,
          content: p.content,
          sceneInsight: p.sceneInsight || '',
          key: p.key,
          secondkey: p.secondkey,
          selective: p.selective,
          useRegex: p.useRegex,
          activationPercent: p.activationPercent,
          reason: p.reason || '',
          status: p.status || 'pending'
        }));
      }
      if (opts.includeEvents !== false && Array.isArray(st.events) && st.events.length) {
        pack.events = st.events.map(ev => ({
          title: ev.title,
          subject: ev.subject,
          triggerMode: ev.triggerMode,
          lifecycle: ev.lifecycle,
          premise: ev.premise,
          branches: ev.branches,
          aftermath: ev.aftermath,
          key: ev.key,
          secondkey: ev.secondkey,
          selective: ev.selective,
          useRegex: ev.useRegex,
          activationPercent: ev.activationPercent,
          cbsCondition: ev.cbsCondition,
          autoResolve: ev.autoResolve
        }));
      }
      return pack;
    };

    const coerceImportedItem = (raw, cfg = settings()) => {
      if (!raw || typeof raw !== 'object') return null;
      if (raw.title && raw.content) return raw;
      if (raw.content && (raw.comment || raw.key)) {
        const parsedBody = parseLoreBodyBack(raw.content, cfg);
        const rawComment = String(raw.comment || '').replace(/^\[EU[^\]]*\]\s*/i, '').trim();
        let subject = '';
        let title = rawComment || splitKeys(raw.key)[0] || '가져온 설정';
        const sep = rawComment.indexOf('—');
        if (sep > 0) {
          subject = rawComment.slice(0, sep).trim();
          title = rawComment.slice(sep + 1).trim() || title;
        }
        return {
          category: raw.category || 'character',
          subject: raw.subject || subject,
          title,
          content: parsedBody.content,
          sceneInsight: raw.sceneInsight || parsedBody.sceneInsight || '',
          key: raw.key || '',
          secondkey: raw.secondkey || '',
          selective: Boolean(raw.selective && raw.secondkey),
          useRegex: Boolean(raw.useRegex),
          activationPercent: raw.activationPercent ?? 100,
          enabled: raw.enabled !== false,
          lifecycle: raw.lifecycle || 'dormant'
        };
      }
      return null;
    };

    const importPack = async (scopeId, rawJson, opts = {}) => {
      const parsed = typeof rawJson === 'string' ? parseJsonPayload(rawJson) : rawJson;
      const rawEntries = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.entries) ? parsed.entries : []);
      const rawProposals = Array.isArray(parsed?.proposals) ? parsed.proposals : [];
      const rawEvents = Array.isArray(parsed?.events) ? parsed.events : [];
      if (!rawEntries.length && !rawProposals.length && !rawEvents.length) {
        return { ok: false, added: 0, skipped: 0, proposalsAdded: 0, eventsAdded: 0, message: '가져올 EU 로어북·이벤트 항목을 찾지 못했습니다(JSON 형식을 확인하세요).' };
      }
      const mode = opts.mode === 'replace' ? 'replace' : 'merge';
      const resetLifecycle = opts.resetLifecycle !== false;
      const cfg = settings();
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        if (mode === 'replace') {
          st.entries = [];
          editingEntry.clear();
          if (rawProposals.length) {
            st.proposals = [];
            editingProposal.clear();
          }
          if (rawEvents.length) {
            st.events = [];
            editingEvent.clear();
          }
        }
        let added = 0;
        let skipped = 0;
        const importedEntries = [],ids=new Map();
        for(const x of rawEntries)if(x?.id)ids.set(x.id,ids.has(x.id)?null:makeId('e'));
        for (const rawItem of rawEntries) {
          const coerced = coerceImportedItem(rawItem, cfg);
          if (!coerced) { skipped += 1; continue; }
          const wasCanonized = coerced.lifecycle === 'canonized';
          const norm = normalizeEntry({
            ...coerced,
            id: ids.get(coerced.id)||makeId('e'),
            requires:ids.get(coerced.requires)||coerced.requires,
            source: 'import',
            enabled: resetLifecycle ? (wasCanonized ? true : coerced.enabled !== false) : (coerced.enabled !== false),
            lifecycle: resetLifecycle ? 'dormant' : (coerced.lifecycle || 'dormant'),
            triggerCount: resetLifecycle ? 0 : coerced.triggerCount,
            lastTriggeredTurn: resetLifecycle ? 0 : coerced.lastTriggeredTurn,
            canonizedAt: resetLifecycle ? 0 : coerced.canonizedAt
          }, true);
          if (!norm.title || !norm.content || !norm.key) { skipped += 1; continue; }
          if (mode !== 'replace' && isDuplicateCandidate(norm, [...st.entries, ...importedEntries])) {
            skipped += 1;
            continue;
          }
          importedEntries.push(norm);
          added += 1;
        }
        if (importedEntries.length) {
          st.entries = mode === 'replace' ? importedEntries : [...importedEntries, ...st.entries];
        }
        let proposalsAdded = 0;
        if (rawProposals.length) {
          const importedProps = [];
          for (const rawP of rawProposals) {
            const normP = normalizeEntry({ ...rawP, id: makeId('p'), source: 'import' }, false);
            if (!normP.title || !normP.content || !normP.key) continue;
            if (mode !== 'replace' && isDuplicateCandidate(normP, [...st.proposals, ...st.entries, ...importedProps])) continue;
            importedProps.push(normP);
            proposalsAdded += 1;
          }
          if (importedProps.length) {
            st.proposals = mode === 'replace' ? importedProps : [...importedProps, ...st.proposals];
          }
        }
        let eventsAdded = 0;
        if (rawEvents.length) {
          const importedEvents = [];
          const existingEvSigs = new Set((st.events || []).map(ev => itemSig(ev.title, ev.subject)));
          for (const rawEv of rawEvents) {
            const normEv = normalizeEvent({
              ...rawEv,
              id: makeId('ev'),
              source: 'import',
              lifecycle: resetLifecycle ? (rawEv?.lifecycle === 'armed' ? 'armed' : 'draft') : (rawEv?.lifecycle || 'draft'),
              triggerCount: resetLifecycle ? 0 : rawEv?.triggerCount,
              lastTriggeredTurn: resetLifecycle ? 0 : rawEv?.lastTriggeredTurn,
              resolvedAt: resetLifecycle ? 0 : rawEv?.resolvedAt
            });
            if (!normEv.title || !normEv.premise) continue;
            const evSig = itemSig(normEv.title, normEv.subject);
            if (mode !== 'replace' && existingEvSigs.has(evSig)) continue;
            existingEvSigs.add(evSig);
            importedEvents.push(normEv);
            eventsAdded += 1;
          }
          if (importedEvents.length) {
            st.events = mode === 'replace' ? importedEvents : [...importedEvents, ...(st.events || [])];
          }
        }
        if (added > 0 || proposalsAdded > 0 || eventsAdded > 0 || mode === 'replace') {
          await saveState(scopeId, st);
        }
        return { ok: true, mode, added, skipped, proposalsAdded, eventsAdded, totalEntries: st.entries.length };
      });
      if (res.ok && (res.added > 0 || res.eventsAdded > 0 || res.mode === 'replace')) {
        res.lore = await syncLore(scopeId);
      }
      return res;
    };

    const clearAll = async (scopeId) => {
      const lore = await syncLore(scopeId, { remove: true });
      await withLock(scopeId, async () => {
        await saveState(scopeId, defaultState());
      });
      editingProposal.clear();
      editingEntry.clear();
      editingEvent.clear();
      formMemo.delete(scopeId);
      manualDraftMemo.delete(scopeId);
      eventFormMemo.delete(scopeId);
      filterMemo.delete(scopeId);
      simResults.clear();
      exportPreview = '';
      return { ok: true, lore };
    };

    // ── Rendering Helpers ──
    const keyBadgesHtml = (item) => {
      const k1 = splitKeys(item.key);
      const k2 = item.selective ? splitKeys(item.secondkey) : [];
      const pct = clamp(toInt(item.activationPercent ?? 100, 100), 1, 100, 100);
      return `<div class="eu-keys">
        <span class="eu-chip is-accent">${item.useRegex ? '정규식 발동' : '키워드 발동'}</span>
        ${k1.map(k => `<span class="eu-chip is-key">${esc(k)}</span>`).join('')}
        ${k2.length ? `<span class="eu-meta">+ 보조키(AND)</span>${k2.map(k => `<span class="eu-chip is-warn">${esc(k)}</span>`).join('')}` : ''}
        ${pct < 100 ? `<span class="eu-chip">확률 ${pct}%</span>` : ''}
      </div>`;
    };

    const lintHtml = (issues) => {
      if (!issues?.length) return '';
      const hasErr = issues.some(i => i.level === 'error');
      return `<div class="eu-lint${hasErr ? ' is-bad' : ''}">${issues.map(i => `<div>${i.level === 'error' ? '⛔' : '⚠️'} ${esc(i.msg)}</div>`).join('')}</div>`;
    };

    const renderAuthoringGuideHtml = () => {
      const principles = AUTHORING_GUIDE.principles.map((p, i) => `<li><b>${i + 1}.</b> ${esc(p)}</li>`).join('');
      const cats = CATEGORIES.map(c => {
        const g = AUTHORING_GUIDE.categories[c.id];
        if (!g) return '';
        return `<div class="eu-guide-cat">
          <b>${c.icon} ${esc(c.label)}</b>
          <div class="eu-guide-example"><b>좋은 예:</b> ${esc(g.example)}</div>
          <div class="eu-meta eu-gap" style="margin-top:5px"><span class="eu-good">쓸 것</span> · ${g.write.map(x => esc(x)).join(' · ')}</div>
          <div class="eu-meta"><span class="eu-bad">피할 것</span> · ${g.avoid.map(x => esc(x)).join(' · ')}</div>
        </div>`;
      }).join('');
      return `<details class="eu-guide">
        <summary>📘 EU 로어북 작성 가이드라인 — 좋은 설정집을 쓰는 법</summary>
        <p>${esc(AUTHORING_GUIDE.intro)}</p>
        <h5>핵심 원칙</h5>
        <ul>${principles}</ul>
        <h5>카테고리별 작성법</h5>
        ${cats}
        <h5>키워드 규칙</h5>
        <ul>${AUTHORING_GUIDE.keywordRules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
        <h5>자주 하는 실수</h5>
        <ul>${AUTHORING_GUIDE.mistakes.map(m => `<li><span class="eu-bad">❌ ${esc(m.bad)}</span><br><span class="eu-good">✅ ${esc(m.good)}</span></li>`).join('')}</ul>
        <p class="eu-meta">[📘 가이드 점검]은 이 기준으로 초안을 검사하고, [⚡ 자동 보정]은 키워드·페르소나 표기를 안전하게 고칩니다. [🪄 AI 다듬기]는 위 규칙을 프롬프트로 전달해 초안을 다시 씁니다.</p>
      </details>`;
    };

    const draftCheckHtml = (check, stale = false) => {
      if (!check) return '';
      const tone = check.score >= 85 ? 'is-ok' : (check.score >= 60 ? 'is-warn' : 'is-bad');
      const icon = check.score >= 85 ? '✅' : (check.score >= 60 ? '⚠️' : '⛔');
      const barColor = check.score >= 85 ? 'var(--lb-ok)' : (check.score >= 60 ? 'var(--lb-warn)' : 'var(--lb-bad)');
      return `<div class="eu-check ${tone}">
        <div class="eu-check-head">
          <span class="eu-score ${tone}">${icon} 가이드 점검 ${check.score}점 · ${esc(check.grade)}</span>
          <span class="eu-meta">${check.ready ? (check.score >= 85 ? '바로 추가 가능' : '추가 가능 · 보완 권장') : '오류를 먼저 수정하세요'}</span>
        </div>
        <div class="eu-score-bar"><i style="width:${clamp(check.score, 0, 100, 0)}%;background:${barColor}"></i></div>
        <div class="eu-meta">본문 ${check.stats.contentChars}자 · 약 ${check.stats.contentTokens}토큰 · 주 키 ${check.stats.keyCount}개${check.stats.secondkeyCount ? ` · 보조 키 ${check.stats.secondkeyCount}개` : ''}</div>
        ${check.issues.length
          ? `<div class="eu-check-issues">${check.issues.map(i => `<div class="eu-check-issue is-${i.level}">${i.level === 'error' ? '⛔' : (i.level === 'warn' ? '⚠️' : '💡')} ${esc(i.msg)}${i.hint ? `<span class="eu-meta"> — ${esc(i.hint)}</span>` : ''}</div>`).join('')}</div>`
          : '<div class="eu-note">가이드 기준을 모두 충족했습니다. 바로 추가해도 좋습니다.</div>'}
        ${check.strengths.length ? `<div class="eu-strengths">${check.strengths.map(s => `<span class="eu-chip is-ok">✓ ${esc(s)}</span>`).join('')}</div>` : ''}
        ${stale ? '<div class="eu-draft-note">⚠️ 점검 후 입력이 바뀌었습니다. 다시 [📘 가이드 점검]을 눌러 주세요.</div>' : ''}
      </div>`;
    };

    const simResultHtml = (id) => {
      const sim = simResults.get(id);
      if (!sim) return '';
      if (!sim.checkedTurns) return '<div class="eu-sim">최근 턴 기억이 없어 발동 시뮬레이션을 실행할 수 없습니다.</div>';
      if (!sim.matchCount) return `<div class="eu-sim">🔍 최근 ${sim.checkedTurns}턴 중 <b>0회</b> 발동 (현재 장면에서는 비활성 상태)</div>`;
      return `<div class="eu-sim">
        <div>🔍 최근 ${sim.checkedTurns}턴 중 <b>${sim.matchCount}회</b> 발동 감지</div>
        ${sim.matchedTurns.slice(0, 3).map(m => `<div>· #${m.turnIdx}턴 [${esc([...m.primaryHits, ...m.secondaryHits].join(', '))}]: ${esc(m.snippet)}</div>`).join('')}
      </div>`;
    };

    const catOptionsHtml = (selected = '', includeAll = false) => [
      includeAll ? `<option value=""${!selected ? ' selected' : ''}>전체 카테고리</option>` : '',
      ...CATEGORIES.map(c => `<option value="${esc(c.id)}"${selected === c.id ? ' selected' : ''}>${c.icon} ${esc(c.label)}</option>`)
    ].join('');

    const coreStripHtml = (cores = {}, canon = {}) => {
      const list = [
        ['entity', 'Entity Core'],
        ['world', 'World Core'],
        ['story', 'Story Author'],
        ['overseer', 'Overseer']
      ];
      const hasCanon = Boolean(canon?.charDesc || canon?.nonEuLore?.length);
      return `<div class="eu-cores">
        ${list.map(([k, label]) => `<span class="eu-core-chip${cores[k] ? ' is-on' : ''}">${cores[k] ? '●' : '○'} ${label}</span>`).join('')}
        <span class="eu-core-chip${hasCanon ? ' is-on' : ''}">${hasCanon ? '●' : '○'} 정사·기존로어북${canon?.nonEuLore?.length ? ` (${canon.nonEuLore.length})` : ''}</span>
      </div>`;
    };

    const loreStatusBannerHtml = (st, info) => {
      const out = [];
      if (st.lore.lastError) {
        out.push(`<div class="eu-warn is-bad">로어북 반영 오류: ${esc(st.lore.lastError)}</div>`);
      }
      if (!info.readable) {
        out.push('<div class="eu-warn">현재 채팅 로어북을 읽지 못했습니다. RisuAI에서 채팅을 연 뒤 확인하세요.</div>');
      } else if (!info.chatMatches) {
        out.push('<div class="eu-warn">지금 열린 채팅이 이 EU 데이터의 채팅과 다릅니다.</div>');
      } else if (info.alwaysOnDrift > 0) {
        out.push(`<div class="eu-warn">RisuAI에서 EU 항목 ${info.alwaysOnDrift}개가 <b>항상 활성</b>으로 바뀌어 있습니다. ↻ 동기화를 누르면 키워드 발동으로 되돌립니다.</div>`);
      } else if (!info.inSync && info.expected > 0) {
        out.push('<div class="eu-warn">승인된 EU 항목과 RisuAI 채팅 로어북이 아직 맞춰지지 않았습니다. <b>↻ 로어북 동기화</b>를 눌러 반영하세요.</div>');
      }
      if (info.edited.length) {
        const quote = text => String(text || '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
        for (const edit of info.edited) out.push('<details><summary>' + quote(edit.key) +
          (edit.conflict ? ' · 양쪽 변경 (가져오기 시 외부 우선)' : ' · 외부 변경') +
          '</summary>EU<pre>' + quote(edit.localContent) + '</pre>채팅<pre>' + quote(edit.content) + '</pre></details>');
        out.push(`<div class="eu-warn">RisuAI 로어북에서 직접 수정된 EU 항목이 ${info.edited.length}개 있습니다. <button type="button" class="ext-app-btn" data-ext-action="importLore">수정 내용 가져오기</button></div>`);
      }
      if (info.budget?.tokens && info.estTokens > info.budget.tokens * 0.6) {
        out.push(`<div class="eu-warn">활성 EU 항목을 모두 합치면 약 ${info.estTokens}토큰입니다 (로어북 예산 ${info.budget.tokens}토큰). 키워드 발동이라 평상시엔 안 켜지지만, 꼭 필요한 항목만 켜 두는 걸 권합니다.</div>`);
      }
      return out.join('');
    };

    const renderProposalsTab = (scopeId, st, worldCtx, info) => {
      const memo = formMemo.get(scopeId) || { focus: '', category: '', note: '' };
      const suggestionTargets = [
        ...worldCtx.entities.map(e => ({ name: e.name, label: `${e.name} (인물)` })),
        ...(worldCtx.places || []).map(p => ({ name: p.name, label: `${p.name} (장소${p.fromLore ? ' · 로어 있음' : ''})` }))
      ];
      const entityOptions = suggestionTargets.map(t => `<option value="${esc(t.name)}">${esc(t.label)}</option>`).join('');
      const pending = st.proposals.filter(p => p.status !== 'held');
      const held = st.proposals.filter(p => p.status === 'held');
      const triggeredCount = st.entries.filter(e => e.lifecycle === 'triggered').length;

      const renderPropCard = (p) => {
        const meta = catMeta(p.category);
        const isEditing = editingProposal.has(p.id);
        const issues = lintEntryKeys(p, worldCtx);
        return `<div class="eu-card" data-ext-form="prop_${esc(p.id)}">
          <div class="eu-card-hd">
            <div>
              <span class="eu-chip">${meta.icon} ${esc(meta.label)}</span>
              ${p.subject ? `<span class="eu-chip">${esc(p.subject)}</span>` : ''}
              <span class="eu-chip">${p.source === 'ai' ? 'AI 제안' : '기본 제안'}</span>
              ${p.parentId ? '<span class="eu-chip is-accent">2단계 심화</span>' : ''}
              ${p.status === 'held' ? '<span class="eu-chip is-warn">보류됨</span>' : ''}
              <div class="eu-card-title eu-gap">${esc(p.title)}</div>
            </div>
            <div class="eu-row">
              <button type="button" class="ext-app-btn primary" data-ext-action="approveProposal" data-id="${esc(p.id)}">✓ 승인 · 로어북 반영</button>
              ${issues.length ? `<button type="button" class="ext-app-btn" data-ext-action="autoFixProposal" data-id="${esc(p.id)}" title="키워드·페르소나 경고를 자동으로 보정합니다">⚡ 자동 다듬기</button>` : ''}
              <button type="button" class="ext-app-btn" data-ext-action="testTrigger" data-kind="proposal" data-id="${esc(p.id)}">🔍 발동 테스트</button>
              <button type="button" class="ext-app-btn" data-ext-action="toggleEditProposal" data-id="${esc(p.id)}">${isEditing ? '편집 닫기' : '✎ 수정'}</button>
              <button type="button" class="ext-app-btn" data-ext-action="holdProposal" data-id="${esc(p.id)}" data-hold="${p.status === 'held' ? '0' : '1'}">${p.status === 'held' ? '대기열로' : '보류'}</button>
              <button type="button" class="ext-app-btn" data-ext-action="dismissProposal" data-id="${esc(p.id)}" title="기각 기록으로 옮겨 유사 제안의 재등장을 막습니다">기각</button>
              <button type="button" class="ext-app-btn danger" data-ext-action="deleteProposal" data-id="${esc(p.id)}" title="기각 기록에 남기지 않고 대기열에서 완전히 삭제합니다">삭제</button>
            </div>
          </div>
          ${keyBadgesHtml(p)}
          ${lintHtml(issues)}
          ${simResultHtml(p.id)}
          <div class="eu-body">${esc(p.content)}</div>
          ${p.sceneInsight ? `<div class="eu-insight"><b>💡 AI 연출 인사이트:</b> ${esc(p.sceneInsight)}</div>` : ''}
          ${p.reason ? `<div class="eu-meta">제안 이유: ${esc(p.reason)}</div>` : ''}
          ${isEditing ? `<div class="eu-edit">
            <div class="eu-grid2">
              <label class="eu-field">대상 이름<input class="ext-app-input" name="f_subject" value="${esc(p.subject)}" /></label>
              <label class="eu-field">카테고리<select class="ext-app-select" name="f_category">${catOptionsHtml(p.category)}</select></label>
            </div>
            <label class="eu-field">제목<input class="ext-app-input" name="f_title" value="${esc(p.title)}" /></label>
            <div class="eu-grid3">
              <label class="eu-field">주 활성화 키 (쉼표 구분)<input class="ext-app-input" name="f_key" value="${esc(p.key)}" placeholder="예: 세라,Sera 또는 종탑 광장" /></label>
              <label class="eu-field">보조 키 (selective AND)<input class="ext-app-input" name="f_secondkey" value="${esc(p.secondkey)}" placeholder="예: 빗소리,흉터 (지명은 비워도 됨)" /></label>
              <label class="eu-field">발동 확률 (%)<input class="ext-app-input" type="number" min="1" max="100" name="f_activationPercent" value="${esc(p.activationPercent ?? 100)}" /></label>
            </div>
            <label class="eu-field">로어북 본문<textarea class="eu-area" name="f_content">${esc(p.content)}</textarea></label>
            <label class="eu-field">AI 연출 인사이트 (장면 활용 팁 · 선택)<input class="ext-app-input" name="f_sceneInsight" value="${esc(p.sceneInsight || '')}" placeholder="예: 데이트 명소이며 뒤뜰 벤치는 커플들이 숨어서 은밀한 일을 하기 좋은 사각지대" /></label>
            <div class="eu-row eu-gap">
              <label class="eu-toggle"><input type="checkbox" name="f_selective" ${p.selective ? 'checked' : ''} /> 보조 키(AND)</label>
              <label class="eu-toggle"><input type="checkbox" name="f_useRegex" ${p.useRegex ? 'checked' : ''} /> 정규식(Regex)</label>
              <button type="button" class="ext-app-btn" data-ext-action="saveProposal" data-id="${esc(p.id)}">변경 저장</button>
            </div>
          </div>` : ''}
        </div>`;
      };

      const cfg = settings();
      const autoOn = cfg.autoSuggest === true;
      const autoApplyOn = cfg.autoApply === true;
      const interval = clamp(toInt(cfg.suggestInterval, 6), 1, 50, 6);
      const curTurn = Math.max(0, toInt(st.lastTurnIdx, 0));
      const lastAuto = Math.max(0, toInt(st.lastAutoTurnIdx, 0));
      const nextAutoTurn = lastAuto + interval;
      const remainTurns = Math.max(0, nextAutoTurn - curTurn);
      const lastRun = st.lastAutoRun && st.lastAutoRun.at ? st.lastAutoRun : null;
      const intervalPresets = [3, 5, 6, 8, 10, 15];

      return `<div class="eu-wrap">
        <div class="ext-app-card">
          <h4>연결된 코어 & 로어북 상태</h4>
          ${coreStripHtml(worldCtx.cores, worldCtx.canon)}
          <div class="eu-kpis eu-gap">
            <div class="eu-kpi"><b>${pending.length}</b><span>승인 대기 제안</span></div>
            <div class="eu-kpi"><b>${st.entries.filter(e => e.enabled !== false && e.lifecycle !== 'canonized').length}</b><span>활성 EU 로어북</span></div>
            <div class="eu-kpi"><b>${triggeredCount}</b><span>대화 감지됨</span></div>
            <div class="eu-kpi"><b>${info.estTokens}</b><span>최대 예상 토큰${info.budget?.tokens ? ` / ${info.budget.tokens}` : ''}</span></div>
            <div class="eu-kpi"><b>${info.inSync ? '일치' : '대기'}</b><span>RisuAI 동기화</span></div>
          </div>
          <div class="eu-auto-box${autoOn ? ' is-on' : ''}">
            <div class="eu-card-hd" style="margin-bottom:0">
              <div class="eu-row">
                <b style="font-size:var(--lb-fs-sm)">🤖 주기 자동화</b>
                <span class="eu-chip ${autoOn ? 'is-ok' : ''}">${autoOn ? `ON · 매 ${interval}턴${autoApplyOn ? ' · 자동 반영' : ' · 대기열 제안'}` : 'OFF'}</span>
                ${autoOn ? `<span class="eu-chip is-accent">${remainTurns === 0 ? '다음 턴 즉시 실행' : `다음 실행 #${nextAutoTurn}턴 (${remainTurns}턴 남음)`}</span>` : ''}
              </div>
            </div>
            <div class="eu-row">
              <label class="eu-toggle"><input type="checkbox" data-ext-setting="autoSuggest" ${autoOn ? 'checked' : ''} /> 주기 자동 제안 켜기</label>
              <label class="eu-toggle" title="AI가 생성한 제안 중 안전 검증(오류 0건)을 통과한 항목을 즉시 채팅 로어북(alwaysActive: false)에 반영합니다"><input type="checkbox" data-ext-setting="autoApply" ${autoApplyOn ? 'checked' : ''} /> 자동 로어북 반영</label>
              <span class="eu-row" style="gap:5px">
                <span class="eu-meta">주기</span>
                <input class="ext-app-input" type="number" min="1" max="50" step="1" style="width:68px;padding:3px 7px" data-ext-setting="suggestInterval" value="${interval}" />
                <span class="eu-meta">턴마다</span>
              </span>
            </div>
            <div class="eu-quick-bar" style="margin-top:0">
              <span class="eu-meta" style="align-self:center">빠른 주기:</span>
              ${intervalPresets.map(n => `<button type="button" class="eu-quick-chip${interval === n ? ' is-active' : ''}" data-ext-action="setAutoInterval" data-interval="${n}">${n}턴</button>`).join('')}
            </div>
            ${lastRun ? `<div class="eu-meta">최근 자동 실행 (#${lastRun.turnIdx}턴 · ${esc(fmtDate(lastRun.at))}): 자동 반영 ${lastRun.autoApplied}건 · 대기열 ${lastRun.queued}건${lastRun.skippedDup ? ` · 중복 제외 ${lastRun.skippedDup}건` : ''}</div>` : ''}
          </div>
          ${loreStatusBannerHtml(st, info)}
          ${lastNotice ? `<div class="eu-warn is-ok">${esc(lastNotice)}</div>` : ''}
        </div>

        <div class="ext-app-card" data-ext-form="eu-gen">
          <h4>새 확장 설정 제안 받기</h4>
          <p class="eu-meta">LIBRA가 프롬프트에 직접 주입하지 않고, RisuAI가 키워드로만 켜는 <b>alwaysActive: false</b> 채팅 로어북 항목을 제안합니다.</p>
          ${(() => {
            const chips = [];
            const curLoc = worldCtx.world?.location || worldCtx.places?.[0]?.name || '';
            if (curLoc) chips.push({ icon: '🗺️', label: `${compact(curLoc, 16)} 디테일 확장`, focus: curLoc, category: 'place', note: '' });
            (worldCtx.entities || []).slice(0, 2).forEach((ent, idx) => {
              chips.push({ icon: idx === 0 ? '🧲' : '🎭', label: `${compact(ent.name, 14)} ${idx === 0 ? '관계 역학' : '심층·과거사'}`, focus: ent.name, category: idx === 0 ? 'relation' : 'character', note: '' });
            });
            const facRaw = String(worldCtx.world?.factions?.[0] || '').replace(/\s*\([+-]?\d+\)$/, '').trim();
            if (facRaw) chips.push({ icon: '🏛️', label: `${compact(facRaw, 16)} 규칙·세력`, focus: facRaw, category: 'world', note: '' });
            if (worldCtx.overseer?.openFindings > 0) {
              chips.push({ icon: '👁️', label: `오버시어 공백 보완 (${worldCtx.overseer.openFindings})`, focus: '', category: '', note: '오버시어가 지적한 서사 공백과 설정 빈틈을 메우는 추가 설정을 우선 제안해 줘' });
            }
            if (!chips.length) return '';
            return `<div class="eu-quick-bar"><span class="eu-meta" style="align-self:center">원클릭 빠른 제안:</span>${chips.map(ch => `<button type="button" class="eu-quick-chip" data-ext-action="quickGenerate" data-focus="${esc(ch.focus)}" data-category="${esc(ch.category)}" data-note="${esc(ch.note)}">${ch.icon} ${esc(ch.label)}</button>`).join('')}</div>`;
          })()}
          <div class="eu-grid2 eu-gap">
            <label class="eu-field">집중 대상 (선택)
              <input class="ext-app-input" name="f_focus" list="eu-entity-list" value="${esc(memo.focus)}" placeholder="인물·장소·세력 이름 (비우면 자동)" />
              <datalist id="eu-entity-list">${entityOptions}</datalist>
            </label>
            <label class="eu-field">카테고리 (선택)
              <select class="ext-app-select" name="f_category">${catOptionsHtml(memo.category, true)}</select>
            </label>
          </div>
          <label class="eu-field">원하는 방향 한 줄 메모 (선택)
            <input class="ext-app-input" name="f_note" value="${esc(memo.note)}" placeholder="예: 주인공에게 자꾸 엮일 계기나 호감·실망·경멸을 부르는 사건 디테일 위주로 제안해 줘" />
          </label>
          <div class="eu-row eu-gap">
            <button type="button" class="ext-app-btn primary" data-ext-action="generate">✦ 확장 설정 제안받기</button>
            <button type="button" class="ext-app-btn" data-ext-action="generateHeuristic">무료 기본 제안 생성</button>
          </div>
        </div>

        <div class="eu-note">✍️ AI 제안 대신 내가 직접 쓰고 싶다면 <button type="button" class="eu-quick-chip" data-ext-tab="lorebook">확장 로어북 탭 열기</button> — <b>내가 원하는 로어북 직접 추가</b>에서 EU 작성 가이드라인·초안 점검·자동 보정·AI 다듬기를 사용할 수 있습니다.</div>

        <div class="ext-app-card">
          <div class="eu-card-hd">
            <h4 style="margin:0">승인 대기열 (${pending.length}${held.length ? ` · 보류 ${held.length}` : ''})</h4>
            ${(pending.length || held.length) ? `<div class="eu-row">
              ${pending.length > 1 ? `<button type="button" class="ext-app-btn primary" data-ext-action="approveAllPending" data-ext-confirm="대기 중인 제안 ${pending.length}건을 모두 승인하고 로어북에 반영할까요?" data-ext-confirm-label="모두 승인">✓ 일괄 승인</button>
              <button type="button" class="ext-app-btn" data-ext-action="dismissAllPending" data-ext-confirm="대기 중인 제안 ${pending.length}건을 모두 기각 기록으로 옮길까요?" data-ext-confirm-label="모두 기각">✕ 일괄 기각</button>` : ''}
              <button type="button" class="ext-app-btn danger" data-ext-action="deleteAllProposals" data-ext-confirm="대기열의 제안 ${pending.length + held.length}건(보류 포함)을 기각 기록에 남기지 않고 모두 삭제할까요?\n(승인된 로어북 항목은 유지됩니다.)" data-ext-confirm-label="대기열 삭제">🗑 대기열 비우기</button>
            </div>` : ''}
          </div>
          ${pending.length>1?'<details data-ext-form="eu-batch"><summary>선택 승인</summary>'+pending.map((p,i)=>'<label><input type="checkbox" name="choose_'+esc(p.id)+'">'+esc(p.title)+(conflict(p,worldCtx)?' · 규칙 충돌 후보':'')+'</label>').join(' ')+'<button class="ext-app-btn" data-ext-action="eu-batch">선택한 제안 승인</button></details>':''}
          ${pending.length ? pending.map(renderPropCard).join('') : '<p class="eu-note">대기 중인 제안이 없습니다. 위 원클릭 칩으로 바로 제안받거나 [확장 로어북] 탭에서 직접 추가하세요.</p>'}
          ${held.length ? `<details class="eu-details eu-gap"><summary>보류한 제안 ${held.length}개 보기</summary>${held.map(renderPropCard).join('')}</details>` : ''}
          ${st.dismissed.length ? `<details class="eu-details eu-gap"><summary>기각 기록 ${st.dismissed.length}건 보기 (중복 제안 차단 목록)</summary>${renderHistoryTab(st)}</details>` : ''}
        </div>
      </div>`;
    };

    const renderLorebookTab = (scopeId, st, worldCtx, info) => {
      const flt = filterMemo.get(scopeId) || { q: '', category: '', state: 'all' };
      const qLow = flt.q.toLowerCase();
      const filteredEntries = st.entries.filter(e => {
        if (flt.category && e.category !== flt.category) return false;
        if (flt.state === 'active' && (e.enabled === false || e.lifecycle === 'canonized')) return false;
        if (flt.state === 'off' && e.enabled !== false) return false;
        if (flt.state === 'triggered' && e.lifecycle !== 'triggered') return false;
        if (flt.state === 'canonized' && e.lifecycle !== 'canonized') return false;
        if (qLow) {
          const blob = `${e.subject} ${e.title} ${e.key} ${e.secondkey} ${e.content}`.toLowerCase();
          if (!blob.includes(qLow)) return false;
        }
        return true;
      });

      const renderEntryCard = (e) => {
        const meta = catMeta(e.category);
        const lc = LIFECYCLE_META[validLifecycle(e.lifecycle)];
        const isEditing = editingEntry.has(e.id);
        const issues = e.enabled !== false && e.lifecycle !== 'canonized' ? lintEntryKeys(e, worldCtx) : [];
        return `<div class="eu-card${e.enabled === false ? ' is-off' : ''}${e.lifecycle === 'canonized' ? ' is-canon' : ''}" data-ext-form="entry_${esc(e.id)}">
          <div class="eu-card-hd">
            <div>
              <span class="eu-chip">${meta.icon} ${esc(meta.label)}</span>
              ${e.subject ? `<span class="eu-chip">${esc(e.subject)}</span>` : ''}
              <span class="eu-chip ${e.enabled !== false && e.lifecycle !== 'canonized' ? 'is-ok' : ''}">${e.lifecycle === 'canonized' ? '정사 승격(비활성)' : (e.enabled !== false ? '활성(키워드 발동)' : '꺼짐')}</span>
              <span class="eu-chip ${lc.chipClass}">${esc(lc.label)}${e.triggerCount ? ` · ${e.triggerCount}회` : ''}</span>
              ${e.source === 'manual' ? '<span class="eu-chip is-accent">✍️ 직접 작성</span>' : (e.source === 'import' ? '<span class="eu-chip">📥 가져옴</span>' : '')}
              ${e.autoApplied ? '<span class="eu-chip is-accent">🤖 자동 반영</span>' : ''}
              <div class="eu-card-title eu-gap">${esc(e.title)}</div>
            </div>
            <div class="eu-row">
              ${issues.length ? `<button type="button" class="ext-app-btn" data-ext-action="autoFixEntry" data-id="${esc(e.id)}" title="키워드·페르소나 경고를 자동으로 보정하고 로어북에 반영합니다">⚡ 자동 다듬기</button>` : ''}
              <button type="button" class="ext-app-btn" data-ext-action="testTrigger" data-kind="entry" data-id="${esc(e.id)}">🔍 테스트</button>
              ${e.lifecycle !== 'canonized' ? `<button type="button" class="ext-app-btn" data-ext-action="promoteCanon" data-id="${esc(e.id)}" data-ext-confirm="이 설정이 대화에 충분히 드러났나요?\n정사로 승격하면 EU 로어북에서 꺼지고(중복 주입 방지) 코어에 승격 기록을 전달합니다." data-ext-confirm-label="정사 승격">⬆ 정사 승격</button>` : ''}
              <button type="button" class="ext-app-btn" data-ext-action="generateFollowUp" data-id="${esc(e.id)}">✦ 심화 제안</button>
              <button type="button" class="ext-app-btn" data-ext-action="toggleEntry" data-id="${esc(e.id)}" data-enabled="${e.enabled === false ? '1' : '0'}">${e.enabled === false ? '켜기' : '끄기'}</button>
              <button type="button" class="ext-app-btn" data-ext-action="toggleEditEntry" data-id="${esc(e.id)}">${isEditing ? '편집 닫기' : '✎ 수정'}</button>
              <button type="button" class="ext-app-btn danger" data-ext-action="deleteEntry" data-id="${esc(e.id)}" data-ext-confirm="이 EU 로어북 항목을 삭제할까요?" data-ext-confirm-label="삭제">삭제</button>
            </div>
          </div>
          ${keyBadgesHtml(e)}
          ${lintHtml(issues)}
          ${simResultHtml(e.id)}
          <details data-ext-form="eu-policy"><summary>발동 조건 · 약 ${estTokens(e.content)} 토큰/회 · 누적 약 ${estTokens(e.content)*(e.triggerCount||0)} 토큰 ${e.pendingSync?' · 승격 동기화 확인':''}</summary>
          ${conflict(e,worldCtx)?'세계 규칙 충돌 후보 · 확인 필요':''}
          <label><input type="checkbox" name="private" ${e.private?'checked':''}>비공개 · 자동 발동 제외</label>
          ${[['requires','선행 설정 제목 또는 ID'],['era','작중 연호'],['from','시작일 YYYY-MM-DD'],['until','종료일 YYYY-MM-DD']].map(([k,l])=>'<label>'+l+'<input class="ext-app-input" name="'+k+'" value="'+esc(e[k]||'')+'"></label>').join('')}
          <button class="ext-app-btn" data-ext-action="eu-policy" data-id="${esc(e.id)}">조건 저장</button>
          ${(st.versions||[]).filter(x=>x.id===e.id).slice(-1).map(v=>'<div>이전 · '+esc(v.title)+' · '+esc(v.content)+'</div><button class="ext-app-btn" data-ext-action="eu-restore" data-id="'+esc(e.id)+'">이전 버전 복원</button>').join('')}
          </details>
          <div class="eu-body">${esc(e.content)}</div>
          ${e.sceneInsight ? `<div class="eu-insight"><b>💡 AI 연출 인사이트:</b> ${esc(e.sceneInsight)}</div>` : ''}
          <div class="eu-meta">예상 ${estTokens(entryBodyForLore(e))}토큰 · alwaysActive: false${e.lastTriggeredTurn ? ` · 최근 감지 #${e.lastTriggeredTurn}턴` : ''}${e.canonizedAt ? ` · 승격 ${esc(fmtDate(e.canonizedAt))}` : ''} · 수정 ${esc(fmtDate(e.updatedAt))}</div>
          ${isEditing ? `<div class="eu-edit">
            <div class="eu-grid2">
              <label class="eu-field">대상 이름<input class="ext-app-input" name="f_subject" value="${esc(e.subject)}" /></label>
              <label class="eu-field">카테고리<select class="ext-app-select" name="f_category">${catOptionsHtml(e.category)}</select></label>
            </div>
            <label class="eu-field">제목<input class="ext-app-input" name="f_title" value="${esc(e.title)}" /></label>
            <div class="eu-grid3">
              <label class="eu-field">주 활성화 키<input class="ext-app-input" name="f_key" value="${esc(e.key)}" /></label>
              <label class="eu-field">보조 키 (selective AND)<input class="ext-app-input" name="f_secondkey" value="${esc(e.secondkey)}" /></label>
              <label class="eu-field">발동 확률 (%)<input class="ext-app-input" type="number" min="1" max="100" name="f_activationPercent" value="${esc(e.activationPercent ?? 100)}" /></label>
            </div>
            <label class="eu-field">본문<textarea class="eu-area" name="f_content">${esc(e.content)}</textarea></label>
            <label class="eu-field">AI 연출 인사이트 (장면 활용 팁 · 선택)<input class="ext-app-input" name="f_sceneInsight" value="${esc(e.sceneInsight || '')}" placeholder="예: 데이트 명소이며 인적 드문 뒤뜰은 은밀한 밀회 장소로 활용 가능" /></label>
            <div class="eu-row eu-gap">
              <label class="eu-toggle"><input type="checkbox" name="f_selective" ${e.selective ? 'checked' : ''} /> 보조 키(AND)</label>
              <label class="eu-toggle"><input type="checkbox" name="f_useRegex" ${e.useRegex ? 'checked' : ''} /> 정규식(Regex)</label>
              <button type="button" class="ext-app-btn primary" data-ext-action="saveEntry" data-id="${esc(e.id)}">저장 및 반영</button>
            </div>
          </div>` : ''}
        </div>`;
      };

      const built = buildLoreEntries(st.entries,settings(),[],st.storyDate);
      const draft = manualDraftMemo.get(scopeId) || {};
      const draftCategory = validCat(draft.category || 'character');
      const draftSelective = draft.selective === undefined ? true : Boolean(draft.selective);
      const draftUseRegex = Boolean(draft.useRegex);
      const draftPct = clamp(toInt(draft.activationPercent ?? 100, 100), 1, 100, 100);
      const draftContentText = normText(draft.content || '');
      const draftCheck = draft.check && typeof draft.check === 'object' ? draft.check : null;
      const draftNow = {
        category: draftCategory,
        subject: draft.subject || '',
        title: draft.title || '',
        content: draft.content || '',
        sceneInsight: draft.sceneInsight || '',
        key: draft.key || '',
        secondkey: draft.secondkey || '',
        selective: draftSelective,
        useRegex: draftUseRegex,
        activationPercent: draftPct
      };
      const draftCheckStale = Boolean(draftCheck && draftCheck.sig && draftCheck.sig !== manualDraftSig(draftNow));
      const freshCheck = draftCheck && !draftCheckStale ? draftCheck : null;
      const draftErrors = freshCheck ? freshCheck.issues.filter(i => i.level === 'error') : [];
      const addConfirm = draftErrors.length
        ? ` data-ext-confirm="${esc(`가이드 점검에서 오류 ${draftErrors.length}건이 있습니다. ${compact(draftErrors[0].msg, 80)} 그래도 추가할까요?`)}" data-ext-confirm-label="그래도 추가"`
        : '';
      const hasDraftInput = Boolean(String(draft.subject || draft.title || draft.key || draft.content || '').trim());
      const clearConfirm = hasDraftInput ? ' data-ext-confirm="작성 중인 초안을 비울까요?" data-ext-confirm-label="초안 비우기"' : '';
      const draftNotice = draft.notice
        ? `<div class="eu-warn ${draft.noticeTone || 'is-ok'}">${esc(draft.notice)}</div>`
        : '';
      return `<div class="eu-wrap">
        <div class="ext-app-card" data-ext-form="eu-manual">
          <div class="eu-card-hd">
            <div>
              <h4 style="margin:0">✍️ 내가 원하는 로어북 직접 추가</h4>
              <p class="eu-meta" style="margin:4px 0 0">AI 제안을 기다리지 않고 직접 쓴 설정을 EU 로어북에 넣습니다. 추가된 항목은 기존 EU와 똑같이 <b>키워드 발동(alwaysActive: false)</b>으로 동작합니다.</p>
            </div>
            <div class="eu-row">
              <button type="button" class="ext-app-btn" data-ext-action="clearManualDraft"${clearConfirm}>초안 비우기</button>
            </div>
          </div>
          ${renderAuthoringGuideHtml()}
          ${draftNotice}
          <div class="eu-grid2 eu-gap">
            <label class="eu-field">대상 이름<input class="ext-app-input" name="f_subject" value="${esc(draft.subject || '')}" placeholder="예: 세라" /></label>
            <label class="eu-field">카테고리<select class="ext-app-select" name="f_category">${catOptionsHtml(draftCategory)}</select></label>
          </div>
          <label class="eu-field">제목<input class="ext-app-input" name="f_title" value="${esc(draft.title || '')}" placeholder="예: 비 오는 날의 옛 흉터" /></label>
          <div class="eu-grid3">
            <label class="eu-field">주 활성화 키 (쉼표 구분)<input class="ext-app-input" name="f_key" value="${esc(draft.key || '')}" placeholder="예: 세라,Sera" /></label>
            <label class="eu-field">보조 키 (선택 · AND 조건)<input class="ext-app-input" name="f_secondkey" value="${esc(draft.secondkey || '')}" placeholder="예: 빗소리,천둥,흉터" /></label>
            <label class="eu-field">발동 확률 (%)<input class="ext-app-input" type="number" min="1" max="100" name="f_activationPercent" value="${draftPct}" /></label>
          </div>
          <label class="eu-field">본문 <span class="eu-meta">(2~5문장 · 200~600자 권장)</span><textarea class="eu-area" name="f_content" placeholder="RisuAI가 키워드를 감지했을 때 주입할 설정 내용 (장소라면 개요·유명한 것·세부 스팟 포함)">${esc(draft.content || '')}</textarea></label>
          <div class="eu-textarea-meta">${draftContentText.length}자 · 약 ${estTokens(draftContentText)}토큰</div>
          <label class="eu-field">AI 연출 인사이트 (장면 활용 팁 · 선택)<input class="ext-app-input" name="f_sceneInsight" value="${esc(draft.sceneInsight || '')}" placeholder="예: 데이트 명소이며 커플들이 숨어서 은밀한 일을 하기 좋은 사각지대가 있음" /></label>
          <div class="eu-row eu-gap">
            <label class="eu-toggle"><input type="checkbox" name="f_selective" ${draftSelective ? 'checked' : ''} /> 보조 키(AND)</label>
            <label class="eu-toggle"><input type="checkbox" name="f_useRegex" ${draftUseRegex ? 'checked' : ''} /> 정규식(Regex)</label>
            <button type="button" class="ext-app-btn" data-ext-action="checkManual" title="작성 가이드라인으로 키워드·본문·중복을 검사합니다">📘 가이드 점검</button>
            <button type="button" class="ext-app-btn" data-ext-action="autoFixManual" title="위험 키워드·페르소나 실명·보조키를 로컬에서 자동 보정합니다">⚡ 자동 보정</button>
            <button type="button" class="ext-app-btn" data-ext-action="polishManual" title="EU 작성 가이드라인을 프롬프트로 전달해 AI가 초안을 다듬습니다">🪄 EU 가이드로 AI 다듬기</button>
            <button type="button" class="ext-app-btn primary" data-ext-action="addManual"${addConfirm}>+ 추가 및 로어북 반영</button>
          </div>
          ${draftCheckHtml(draftCheck, draftCheckStale)}
        </div>

        <div class="ext-app-card">
          <div class="eu-card-hd">
            <h4 style="margin:0">승인된 EU 확장 로어북 (${filteredEntries.length} / ${st.entries.length}개)</h4>
            <div class="eu-row">
              <button type="button" class="ext-app-btn" data-ext-action="syncLore">↻ 로어북 동기화</button>
              <button type="button" class="ext-app-btn" data-ext-action="exportPackDownload">💾 백업 다운로드</button>
              <label class="ext-app-btn eu-file-btn">📂 백업 복원<input type="file" accept=".json,application/json" data-ext-change="importPackFile" /></label>
              ${info.edited.length ? '<button type="button" class="ext-app-btn" data-ext-action="importLore">외부 수정 가져오기</button>' : ''}
            </div>
          </div>
          ${exportPreview ? `<details class="eu-details" open><summary>백업 JSON 미리보기 (다른 채팅방 [백업 · 복원] 탭에서 복원 가능)</summary><pre class="eu-pre">${esc(exportPreview)}</pre></details>` : ''}
          ${loreStatusBannerHtml(st, info)}
          ${st.entries.length ? `<div class="eu-filterbar">
            <input class="ext-app-input" data-ext-change="filterQ" value="${esc(flt.q)}" placeholder="제목·대상·키워드·본문 검색..." />
            <select class="ext-app-select" data-ext-change="filterCategory">${catOptionsHtml(flt.category, true)}</select>
            <select class="ext-app-select" data-ext-change="filterState">
              <option value="all"${flt.state === 'all' ? ' selected' : ''}>전체 상태</option>
              <option value="active"${flt.state === 'active' ? ' selected' : ''}>활성 로어북</option>
              <option value="triggered"${flt.state === 'triggered' ? ' selected' : ''}>대화 감지됨</option>
              <option value="canonized"${flt.state === 'canonized' ? ' selected' : ''}>정사 승격됨</option>
              <option value="off"${flt.state === 'off' ? ' selected' : ''}>꺼짐</option>
            </select>
          </div>` : ''}
          ${filteredEntries.length ? filteredEntries.map(renderEntryCard).join('') : `<p class="eu-note">${st.entries.length ? '필터 조건에 맞는 EU 항목이 없습니다.' : '아직 승인된 EU 로어북 항목이 없습니다.'}</p>`}
          ${built.length ? `<details class="eu-details eu-gap"><summary>RisuAI 주입 형식 미리보기 (${built.length}개)</summary><pre class="eu-pre">${esc(JSON.stringify(built.map(b => ({ comment: b.comment, key: b.key, secondkey: b.secondkey, selective: b.selective, useRegex: b.useRegex, activationPercent: b.activationPercent ?? 100, folder: b.folder || '', alwaysActive: b.alwaysActive, insertorder: b.insertorder, content: b.content })), null, 2))}</pre></details>` : ''}
        </div>
      </div>`;
    };

    const renderHistoryTab = (st) => `<div class="eu-wrap">
      <div class="ext-app-card">
        <div class="eu-card-hd">
          <h4 style="margin:0">기각한 제안 (${st.dismissed.length}개)</h4>
          ${st.dismissed.length ? `<button type="button" class="ext-app-btn danger" data-ext-action="clearDismissed" data-ext-confirm="기각 기록 ${st.dismissed.length}건을 모두 삭제할까요?\n삭제하면 비슷한 제안이 다시 생성될 수 있습니다." data-ext-confirm-label="모두 삭제">🗑 기각 기록 비우기</button>` : ''}
        </div>
        <p class="eu-meta">기각한 항목은 같은 채팅에서 유사도 필터와 함께 중복 제안이 차단됩니다. 마음이 바뀌면 대기열로 되돌리거나 삭제할 수 있습니다.</p>
        ${st.dismissed.length ? st.dismissed.map(d => {
          const meta = catMeta(d.category);
          return `<div class="eu-card">
            <div class="eu-card-hd">
              <div>
                <span class="eu-chip">${meta.icon} ${esc(meta.label)}</span>
                ${d.subject ? `<span class="eu-chip">${esc(d.subject)}</span>` : ''}
                <div class="eu-card-title eu-gap">${esc(d.title)}</div>
              </div>
              <div class="eu-row">
                <button type="button" class="ext-app-btn" data-ext-action="restoreDismissed" data-id="${esc(d.id)}">↺ 대기열로 복원</button>
                <button type="button" class="ext-app-btn danger" data-ext-action="deleteDismissed" data-id="${esc(d.id)}">삭제</button>
              </div>
            </div>
            <div class="eu-body">${esc(d.content)}</div>
            <div class="eu-meta">기각 시각: ${esc(fmtDate(d.dismissedAt))}</div>
          </div>`;
        }).join('') : '<p class="eu-note">기각한 제안이 없습니다.</p>'}
      </div>
    </div>`;

    const eventModeOptionsHtml = (selected = '', includeAll = false) => [
      includeAll ? `<option value=""${!selected ? ' selected' : ''}>AI 자동 선택</option>` : '',
      ...EVENT_TRIGGER_MODES.map(m => `<option value="${esc(m.id)}"${selected === m.id ? ' selected' : ''}>${m.icon} ${esc(m.label)}</option>`)
    ].join('');

    const renderEventsTab = (scopeId, st, worldCtx, info) => {
      const events = Array.isArray(st.events) ? st.events : [];
      const evMemo = eventFormMemo.get(scopeId) || { focus: '', triggerMode: '', note: '' };
      const armedCount = events.filter(ev => ev.lifecycle === 'armed').length;
      const resolvedCount = events.filter(ev => ev.lifecycle === 'resolved').length;
      const suggestionTargets = [
        ...worldCtx.entities.map(e => ({ name: e.name, label: `${e.name} (인물)` })),
        ...(worldCtx.places || []).map(p => ({ name: p.name, label: `${p.name} (장소)` }))
      ];
      const targetOptions = suggestionTargets.map(t => `<option value="${esc(t.name)}">${esc(t.label)}</option>`).join('');

      const renderEventCard = (ev) => {
        const modeMeta = eventModeMeta(ev.triggerMode);
        const lc = EVENT_LIFECYCLE_META[validEventLifecycle(ev.lifecycle)];
        const isEditing = editingEvent.has(ev.id);
        return `<div class="eu-card${ev.lifecycle === 'resolved' ? ' is-canon' : ''}" data-ext-form="ev_${esc(ev.id)}">
          <div class="eu-card-hd">
            <div>
              <span class="eu-chip">${modeMeta.icon} ${esc(modeMeta.label)}</span>
              ${ev.subject ? `<span class="eu-chip">${esc(ev.subject)}</span>` : ''}
              <span class="eu-chip ${lc.chipClass}">${esc(lc.label)}${ev.triggerCount ? ` · 키워드 ${ev.triggerCount}회` : ''}</span>
              ${ev.lifecycle === 'armed' && ev.triggerCount > 0 && (ev.triggerMode === 'random' || ev.cbsCondition) ? '<span class="eu-chip is-warn">조건·확률 확인 대기</span>' : ''}
              ${ev.autoResolve !== false ? '<span class="eu-chip">1회 자동종료</span>' : ''}
              <div class="eu-card-title eu-gap">${esc(ev.title)}</div>
            </div>
            <div class="eu-row">
              ${ev.lifecycle !== 'armed'
                ? `<button type="button" class="ext-app-btn primary" data-ext-action="armEvent" data-id="${esc(ev.id)}">⚡ 장전 · 로어북 투입</button>`
                : `<button type="button" class="ext-app-btn" data-ext-action="disarmEvent" data-id="${esc(ev.id)}">⏸ 장전 해제</button>`}
              ${ev.lifecycle !== 'resolved' ? `<button type="button" class="ext-app-btn" data-ext-action="resolveEvent" data-id="${esc(ev.id)}">✓ 종료 처리</button>` : ''}
              ${ev.aftermath ? `<button type="button" class="ext-app-btn" data-ext-action="promoteEventAftermath" data-id="${esc(ev.id)}" title="사건 여파를 영구 추가 설정집(확장 로어북) 항목으로 승격합니다">⬆ 여파를 설정집으로</button>` : ''}
              <button type="button" class="ext-app-btn" data-ext-action="toggleEditEvent" data-id="${esc(ev.id)}">${isEditing ? '편집 닫기' : '✎ 수정'}</button>
              <button type="button" class="ext-app-btn danger" data-ext-action="deleteEvent" data-id="${esc(ev.id)}">삭제</button>
            </div>
          </div>
          ${ev.triggerMode === 'armed'
            ? '<div class="eu-keys"><span class="eu-chip is-accent">⚡ 다음 턴 즉시 투입 (장전 시 활성화 · 1회 소진)</span></div>'
            : keyBadgesHtml(ev)}
          ${ev.cbsCondition ? `<div class="eu-meta">CBS 조건: <code>{{#if ${esc(ev.cbsCondition)}}}</code></div>` : ''}
          <div class="eu-body"><b>발단 상황:</b> ${esc(ev.premise)}</div>
          ${ev.branches ? `<div class="eu-insight"><b>🔀 전개 분기:</b> ${esc(ev.branches)}</div>` : ''}
          ${ev.aftermath ? `<div class="eu-meta"><b>여파:</b> ${esc(ev.aftermath)}</div>` : ''}
          ${isEditing ? `<div class="eu-edit">
            <div class="eu-grid2">
              <label class="eu-field">관련 대상(인물/장소)<input class="ext-app-input" name="f_subject" value="${esc(ev.subject)}" /></label>
              <label class="eu-field">발동 방식<select class="ext-app-select" name="f_triggerMode">${eventModeOptionsHtml(ev.triggerMode)}</select></label>
            </div>
            <label class="eu-field">사건 제목<input class="ext-app-input" name="f_title" value="${esc(ev.title)}" /></label>
            <div class="eu-grid3">
              <label class="eu-field">주 활성화 키 (즉시 투입은 비워도 됨)<input class="ext-app-input" name="f_key" value="${esc(ev.key)}" /></label>
              <label class="eu-field">보조 키 (AND)<input class="ext-app-input" name="f_secondkey" value="${esc(ev.secondkey)}" /></label>
              <label class="eu-field">발동 확률 (%)<input class="ext-app-input" type="number" min="1" max="100" name="f_activationPercent" value="${esc(ev.activationPercent ?? 100)}" /></label>
            </div>
            <label class="eu-field">CBS 조건식 (선택 · 예: {{greater_equal::{{getvar::affection}}::50}})<input class="ext-app-input" name="f_cbsCondition" value="${esc(ev.cbsCondition || '')}" /></label>
            <label class="eu-field">발단 상황 ({{user}} 행동 강제 금지)<textarea class="eu-area" name="f_premise">${esc(ev.premise)}</textarea></label>
            <label class="eu-field">전개 분기 ({{user}} 선택에 따른 반응 갈래)<textarea class="eu-area" name="f_branches">${esc(ev.branches || '')}</textarea></label>
            <label class="eu-field">사건 여파 (종료 후 남는 변화)<input class="ext-app-input" name="f_aftermath" value="${esc(ev.aftermath || '')}" /></label>
            <div class="eu-row eu-gap">
              <label class="eu-toggle"><input type="checkbox" name="f_selective" ${ev.selective ? 'checked' : ''} /> 보조 키(AND)</label>
              <label class="eu-toggle"><input type="checkbox" name="f_autoResolve" ${ev.autoResolve !== false ? 'checked' : ''} /> 1회 발동 감지 시 자동 종료</label>
              <button type="button" class="ext-app-btn primary" data-ext-action="saveEvent" data-id="${esc(ev.id)}">변경 저장</button>
            </div>
          </div>` : ''}
        </div>`;
      };

      return `<div class="eu-wrap">
        <div class="ext-app-card" data-ext-form="eu-ev-gen">
          <h4>⚡ AI 사건 · 이벤트 기획</h4>
          <p class="eu-meta">영구 설정집(Codex)과 분리된 <b>1회성 사건·이벤트</b>를 기획합니다. <b>장전</b>하면 RisuAI 채팅 로어북에 투입되고, 대화에서 발동이 감지되면 자동으로 종료(소진)되어 반복 주입을 막습니다.</p>
          ${loreStatusBannerHtml(st, info)}
          ${lastNotice ? `<div class="eu-warn is-ok">${esc(lastNotice)}</div>` : ''}
          <div class="eu-kpis eu-gap">
            <div class="eu-kpi"><b>${events.length}</b><span>전체 이벤트</span></div>
            <div class="eu-kpi"><b>${armedCount}</b><span>장전 중(활성)</span></div>
            <div class="eu-kpi"><b>${resolvedCount}</b><span>종료됨(소진)</span></div>
          </div>
          <div class="eu-grid2 eu-gap">
            <label class="eu-field">집중 대상 (선택)
              <input class="ext-app-input" name="f_ev_focus" list="eu-ev-targets" value="${esc(evMemo.focus)}" placeholder="인물 또는 장소명 (비우면 자동)" />
              <datalist id="eu-ev-targets">${targetOptions}</datalist>
            </label>
            <label class="eu-field">발동 방식 (선택)
              <select class="ext-app-select" name="f_ev_mode">${eventModeOptionsHtml(evMemo.triggerMode, true)}</select>
            </label>
          </div>
          <label class="eu-field">원하는 사건 아이디어 한 줄 메모 (선택)
            <input class="ext-app-input" name="f_ev_note" value="${esc(evMemo.note)}" placeholder="예: 비 오는 날 정전으로 단둘이 갇히는 돌발 사건, 혹은 오해로 인한 갈등 폭발" />
          </label>
          <div class="eu-row eu-gap">
            <button type="button" class="ext-app-btn primary" data-ext-action="generateEvents">✦ 사건 · 이벤트 기획받기</button>
            <button type="button" class="ext-app-btn" data-ext-action="generateHeuristicEvents">무료 기본 이벤트 생성</button>
          </div>
        </div>

        <details class="ext-app-card eu-details" data-ext-form="eu-ev-manual">
          <summary style="font-size:var(--lb-fs-md);font-weight:600;color:var(--lb-text)">+ 사건 · 이벤트 직접 작성하기</summary>
          <div class="eu-grid2 eu-gap">
            <label class="eu-field">관련 대상(인물/장소)<input class="ext-app-input" name="f_subject" placeholder="예: {{char}} 또는 동아리방" /></label>
            <label class="eu-field">발동 방식<select class="ext-app-select" name="f_triggerMode">${eventModeOptionsHtml('conditional')}</select></label>
          </div>
          <label class="eu-field">사건 제목<input class="ext-app-input" name="f_title" placeholder="예: 예기치 않은 정전과 비밀 대화" /></label>
          <div class="eu-grid3">
            <label class="eu-field">주 활성화 키 (즉시 투입은 생략 가능)<input class="ext-app-input" name="f_key" placeholder="예: 동아리방,저녁" /></label>
            <label class="eu-field">보조 키 (선택 · AND)<input class="ext-app-input" name="f_secondkey" placeholder="예: 비,정전,단둘이" /></label>
            <label class="eu-field">발동 확률 (%)<input class="ext-app-input" type="number" min="1" max="100" name="f_activationPercent" value="100" /></label>
          </div>
          <label class="eu-field">CBS 조건식 (선택)<input class="ext-app-input" name="f_cbsCondition" placeholder="예: {{greater_equal::{{getvar::affection}}::50}} (비우면 조건 없음)" /></label>
          <label class="eu-field">발단 상황 ({{user}} 행동 강제 금지)<textarea class="eu-area" name="f_premise" placeholder="외부에서 벌어지는 사건 발단과 주변 인물의 움직임을 적으세요."></textarea></label>
          <label class="eu-field">전개 분기 (선택 · {{user}} 대응별 반응 갈래)<textarea class="eu-area" name="f_branches" placeholder="① {{user}}가 도우면 ... ② 거리를 두면 ..."></textarea></label>
          <label class="eu-field">사건 여파 (선택 · 종료 후 설정집 승격 가능)<input class="ext-app-input" name="f_aftermath" placeholder="사건 이후 남는 관계 변화나 소문" /></label>
          <div class="eu-row eu-gap">
            <label class="eu-toggle"><input type="checkbox" name="f_selective" checked /> 보조 키(AND)</label>
            <label class="eu-toggle"><input type="checkbox" name="f_autoResolve" checked /> 1회 발동 감지 시 자동 종료</label>
            <label class="eu-toggle"><input type="checkbox" name="f_armNow" /> 저장 즉시 장전(로어북 투입)</label>
            <button type="button" class="ext-app-btn primary" data-ext-action="addManualEvent">+ 이벤트 저장</button>
          </div>
        </details>

        <div class="ext-app-card">
          <h4 style="margin:0 0 8px">사건 · 이벤트 덱 (${events.length}건)</h4>
          ${events.length ? events.map(renderEventCard).join('') : '<p class="eu-note">등록된 사건·이벤트가 없습니다. 위에서 AI 기획을 받거나 직접 작성해 원하는 타이밍에 장전하세요.</p>'}
        </div>
      </div>`;
    };

    const renderBackupTab = (st, info) => {
      const activeCount = st.entries.filter(e => e.enabled !== false && e.lifecycle !== 'canonized').length;
      const evCount = Array.isArray(st.events) ? st.events.length : 0;
      return `<div class="eu-wrap">
        <div class="ext-app-card" data-ext-form="eu-backup-export">
          <h4>현재 채팅방 EU 확장 로어북 백업</h4>
          <p class="eu-meta">승인된 EU 확장 로어북과 사건·이벤트를 JSON 파일로 저장하거나 복사해, 다른 채팅방에 그대로 옮겨 반영할 수 있습니다.</p>
          <div class="eu-kpis eu-gap">
            <div class="eu-kpi"><b>${st.entries.length}</b><span>전체 EU 로어북</span></div>
            <div class="eu-kpi"><b>${activeCount}</b><span>활성 항목</span></div>
            <div class="eu-kpi"><b>${evCount}</b><span>사건·이벤트</span></div>
            <div class="eu-kpi"><b>${st.proposals.length}</b><span>대기열 제안</span></div>
          </div>
          <div class="eu-row eu-gap">
            <label class="eu-toggle"><input type="checkbox" name="f_include_events" checked /> 사건·이벤트(${evCount}건) 함께 백업</label>
            <label class="eu-toggle"><input type="checkbox" name="f_include_proposals" /> 대기열 제안(${st.proposals.length}건)도 함께 백업</label>
          </div>
          <div class="eu-row eu-gap">
            <button type="button" class="ext-app-btn primary" data-ext-action="exportPackDownload">💾 백업 파일(.json) 다운로드</button>
            <button type="button" class="ext-app-btn" data-ext-action="exportPackCopy">📋 백업 JSON 복사</button>
          </div>
          ${exportPreview ? `<details class="eu-details eu-gap" open><summary>백업 JSON 미리보기</summary><pre class="eu-pre">${esc(exportPreview)}</pre></details>` : ''}
        </div>

        <div class="ext-app-card" data-ext-form="eu-backup-restore">
          <h4>다른 채팅방에 백업 복원 · 즉시 로어북 반영</h4>
          <p class="eu-meta">백업 파일(.json)을 선택하거나 백업 JSON을 붙여넣으면 현재 열린 채팅방의 RisuAI 채팅 로어북(<code>localLore</code>)에 즉시 반영됩니다.</p>
          ${loreStatusBannerHtml(st, info)}
          ${lastNotice ? `<div class="eu-warn is-ok">${esc(lastNotice)}</div>` : ''}
          <div class="eu-grid2 eu-gap">
            <label class="eu-field">복원 방식
              <select class="ext-app-select" name="f_restore_mode">
                <option value="merge" selected>병합 복원 (기존 EU 유지 + 새 항목 추가)</option>
                <option value="replace">덮어쓰기 복원 (현재 EU 로어북을 백업으로 교체)</option>
              </select>
            </label>
            <label class="eu-field">발동 상태 처리
              <span class="eu-toggle" style="margin-top:8px"><input type="checkbox" name="f_reset_lifecycle" checked /> 새 채팅방에 맞게 발동·승격 상태 초기화(즉시 활성화)</span>
            </label>
          </div>
          <div class="eu-row eu-gap">
            <label class="ext-app-btn primary eu-file-btn">📂 백업 파일(.json) 선택해 바로 복원<input type="file" accept=".json,application/json" data-ext-change="restorePackFile" /></label>
          </div>
          <label class="eu-field eu-gap">또는 백업 JSON 텍스트 붙여넣기
            <textarea class="eu-area" name="f_import_json" placeholder="다른 채팅방에서 복사한 EU 백업 JSON 또는 RisuAI 로어북 JSON을 붙여넣으세요..."></textarea>
          </label>
          <div class="eu-row eu-gap">
            <button type="button" class="ext-app-btn primary" data-ext-action="restorePackText">📥 붙여넣은 JSON 복원 · 로어북 반영</button>
          </div>
        </div>
      </div>`;
    };

    // ── App Shell Registration ──
    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'Expanded Universe (EU)',
      subtitle: '확장 세계관 · 키워드 로어북 제안 & 생명주기',
      icon: '🌌',
      accent: '#86a3ff',
      order: 68,
      settingsPage: true,
      getBadge: async (ctx) => {
        const scopeId = await withTimeout(resolveScope(ctx), 700, 'global');
        const st = await withTimeout(loadState(scopeId), 700, defaultState());
        const pending = st.proposals.filter(p => p.status !== 'held').length;
        return pending > 0 ? `대기 ${pending}` : '';
      },
      render: async (ctx) => {
        const scopeId = await withTimeout(resolveScope(ctx), 1000, 'global');
        const emptyInfo = {
          readable: false, canWrite: false, chatMatches: true, streaming: false,
          expected: 0, present: 0, inSync: true, pending: false, alwaysOnDrift: 0,
          edited: [], deleted: 0, estTokens: 0, budget: null
        };
        const [st, worldCtx, info] = await Promise.all([
          withTimeout(loadState(scopeId), 1500, defaultState()),
          withTimeout(collectWorldContext(scopeId, { fast: true }), 1300, emptyWorldContext(scopeId)),
          withTimeout(inspectLore(scopeId, { fast: true }), 1300, emptyInfo)
        ]);
        const cfg = settings();
        const activeCount = st.entries.filter(e => e.enabled !== false && e.lifecycle !== 'canonized').length;
        const pendingCount = st.proposals.filter(p => p.status !== 'held').length;
        const interval = clamp(toInt(cfg.suggestInterval, 6), 1, 50, 6);
        return {
          title: 'LIBRA Expanded Universe (EU)',
          headerBadges: [
            ctx?.characterName ? `캐릭터: ${ctx.characterName}` : `범위: ${scopeId}`,
            `대기 ${pendingCount}건`,
            `EU 로어북 ${activeCount}개`,
            cfg.autoSuggest === true ? `🤖 자동 ${interval}턴${cfg.autoApply === true ? '·반영' : ''}` : '키워드 발동 전용'
          ],
          headerActions: [
            { action: 'syncLore', label: '↻ 로어북 동기화', primary: !info.inSync && info.expected > 0 }
          ],
          tabs: [
            { id: 'proposals', label: `제안 큐 (${pendingCount})`, html: `<style>${EU_CSS}</style>${renderProposalsTab(scopeId, st, worldCtx, info)}` },
            { id: 'lorebook', label: `확장 로어북 (${st.entries.length})`, html: `<style>${EU_CSS}</style>${renderLorebookTab(scopeId, st, worldCtx, info)}` },
            { id: 'events', label: `사건 · 이벤트 (${(st.events || []).length})`, html: `<style>${EU_CSS}</style>${renderEventsTab(scopeId, st, worldCtx, info)}` }
          ],
          settingsFooterHtml: `<style>${EU_CSS}</style><div class="ext-set" style="margin-top:16px">
            ${renderBackupTab(st, info)}
            <div class="ext-app-card" style="margin-top:12px;border-color:color-mix(in srgb,var(--lb-bad) 40%,var(--lb-line))">
              <h4 style="color:var(--lb-bad)">위험 구역 · 현재 채팅 EU 초기화</h4>
              <p class="ext-app-sub" style="margin:0 0 12px">이 채팅의 EU 제안 대기열, 승인된 EU 로어북 항목, 기각 기록을 모두 지우고 RisuAI 채팅 로어북에서도 EU 항목(<code>libra-eu:</code>)을 제거합니다. 기존 로어북과 다른 채팅의 EU 데이터, 위 설정값은 유지됩니다.</p>
              <button type="button" class="ext-app-btn danger"
                data-ext-action="clearAll"
                data-ext-confirm="이 채팅의 EU 제안 대기열, 로어북 항목, 기각 기록을 모두 지울까요?\n(RisuAI 채팅 로어북에서도 EU 항목이 제거됩니다.)"
                data-ext-confirm-label="모두 비우기">현재 채팅 EU 전체 비우기</button>
            </div>
          </div>`,
          footerHtml: '<span>EU는 프롬프트에 직접 주입하지 않으며, 승인된 항목을 채팅 로어북(alwaysActive: false)에 저장해 RisuAI가 키워드로 발동시킵니다. 백업·복원은 우측 상단 ⚙ 설정에서 이용할 수 있습니다.</span>'
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        lastNotice = '';
        if (action === 'setAutoInterval') {
          const n = clamp(toInt(payload.interval, 6), 1, 50, 6);
          await sdk.settings.set('suggestInterval', n);
          if (settings().autoSuggest !== true) {
            await sdk.settings.set('autoSuggest', true);
            return { toast: `🤖 주기 자동 제안을 켜고 ${n}턴 주기로 설정했습니다.`, refresh: true };
          }
          return { toast: `🤖 자동화 주기를 ${n}턴으로 변경했습니다.`, refresh: true };
        }
        if (action === 'quickGenerate') {
          const focus = String(payload.focus || '').trim();
          const category = String(payload.category || '').trim();
          const note = String(payload.note || '').trim();
          formMemo.set(scopeId, { focus, category, note });
          const res = await generateProposals(scopeId, { focus, category, note });
          if (res.busy) return { toast: res.message, refresh: false };
          const dupNote = res.skippedDup > 0 ? ` (중복 ${res.skippedDup}건 제외)` : '';
          lastNotice = res.added > 0
            ? `원클릭 맞춤 제안 ${res.added}건을 추가했습니다.${dupNote}`
            : (res.skippedDup > 0 ? `생성된 제안 ${res.skippedDup}건이 모두 기존 설정과 겹쳐 제외되었습니다.` : '새로 추가할 중복 없는 제안이 없었습니다.');
          return { toast: lastNotice, refresh: true };
        }
        if (action === 'autoFixProposal' || action === 'autoFixEntry') {
          const id = String(payload.id || '');
          const [st, worldCtx] = await Promise.all([loadState(scopeId), collectWorldContext(scopeId, { fast: true })]);
          const item = action === 'autoFixProposal' ? st.proposals.find(x => x.id === id) : st.entries.find(x => x.id === id);
          if (!item) return { toast: '대상을 찾지 못했습니다.', refresh: false };
          const { patch, changes } = autoFixEntrySpec(item, worldCtx);
          if (!changes.length) return { toast: '자동으로 보정할 경고 항목이 없습니다.', refresh: false };
          const res = action === 'autoFixProposal'
            ? await updateProposal(scopeId, id, patch)
            : await updateEntry(scopeId, id, patch);
          if (!res.ok) return { toast: res.message || '자동 보정에 실패했습니다.', refresh: false };
          return { toast: `⚡ 자동 다듬기 완료: ${changes.join(', ')}`, refresh: true };
        }
        if (action === 'generate' || action === 'generateHeuristic') {
          const focus = String(payload.f_focus || '').trim();
          const category = String(payload.f_category || '').trim();
          const note = String(payload.f_note || '').trim();
          formMemo.set(scopeId, { focus, category, note });
          const res = await generateProposals(scopeId, {
            focus,
            category,
            note,
            forceHeuristic: action === 'generateHeuristic'
          });
          if (res.busy) return { toast: res.message, refresh: false };
          const dupNote = res.skippedDup > 0 ? ` (기존 로어북·EU 중복 ${res.skippedDup}건 자동 제외)` : '';
          if (res.added > 0) {
            lastNotice = res.source === 'ai'
              ? `AI가 확장 설정 ${res.added}건을 제안했습니다.${dupNote}`
              : `기본 제안 ${res.added}건을 추가했습니다.${dupNote}${res.llmError ? ' (AI 연결 실패로 대체됨)' : ''}`;
          } else {
            lastNotice = res.skippedDup > 0
              ? `생성된 제안 ${res.skippedDup}건이 모두 기존 로어북·EU 설정과 겹쳐 자동 제외되었습니다.`
              : '새로 추가할 중복 없는 제안이 없었습니다.';
          }
          return { toast: lastNotice, refresh: true };
        }
        if (action === 'generateFollowUp') {
          const st = await loadState(scopeId);
          const entry = st.entries.find(x => x.id === String(payload.id || ''));
          if (!entry) return { toast: '기준 항목을 찾지 못했습니다.', refresh: false };
          const res = await generateProposals(scopeId, {
            focus: entry.subject,
            category: entry.category,
            limit: 2,
            parentEntry: entry
          });
          if (res.busy) return { toast: res.message, refresh: false };
          lastNotice = res.added > 0
            ? `"${entry.title}"의 2단계 심화 제안 ${res.added}건을 대기열에 추가했습니다.`
            : '추가할 심화 제안이 없었습니다.';
          return { toast: lastNotice, refresh: true };
        }
        if (action === 'testTrigger') {
          const id = String(payload.id || '');
          const kind = String(payload.kind || 'entry');
          const st = await loadState(scopeId);
          const item = kind === 'proposal'
            ? st.proposals.find(x => x.id === id)
            : st.entries.find(x => x.id === id);
          if (!item) return { toast: '대상을 찾지 못했습니다.', refresh: false };
          const sim = await simulateEntryMatch(scopeId, item);
          simResults.set(id, sim);
          return { toast: `최근 ${sim.checkedTurns}턴 중 ${sim.matchCount}회 발동 감지`, refresh: true };
        }
        if (action === 'toggleEditProposal') {
          const id = String(payload.id || '');
          if (editingProposal.has(id)) editingProposal.delete(id);
          else editingProposal.add(id);
          return { refresh: true };
        }
        if (action === 'saveProposal') {
          const res = await updateProposal(scopeId, String(payload.id || ''), {
            subject: payload.f_subject,
            category: payload.f_category,
            title: payload.f_title,
            key: payload.f_key,
            secondkey: payload.f_secondkey,
            selective: Boolean(payload.f_selective),
            useRegex: Boolean(payload.f_useRegex),
            activationPercent: payload.f_activationPercent,
            content: payload.f_content,
            sceneInsight: payload.f_sceneInsight
          });
          return { toast: res.ok ? '제안 내용을 저장했습니다.' : (res.message || '저장에 실패했습니다.'), refresh: true };
        }
        if (action === 'approveProposal') {
          const id = String(payload.id || '');
          const override = editingProposal.has(id) ? {
            subject: payload.f_subject,
            category: payload.f_category,
            title: payload.f_title,
            key: payload.f_key,
            secondkey: payload.f_secondkey,
            selective: Boolean(payload.f_selective),
            useRegex: Boolean(payload.f_useRegex),
            activationPercent: payload.f_activationPercent,
            content: payload.f_content,
            sceneInsight: payload.f_sceneInsight
          } : null;
          const res = await approveProposal(scopeId, id, override);
          if (!res.ok) return { toast: res.message || '승인에 실패했습니다.', refresh: false };
          const msg = res.lore?.ok === false
            ? `승인했지만 로어북 반영 실패: ${res.lore.message}`
            : '승인하고 RisuAI 채팅 로어북에 반영했습니다.';
          return { toast: msg, refresh: true };
        }
        if(action==='eu-batch')return approveAllPending(scopeId,Object.keys(payload).filter(k=>k.startsWith('choose_')&&payload[k]===true).map(k=>k.slice(7)));
        if(action==='eu-policy')return updateEntry(scopeId,String(payload.id),{private:payload.private===true,requires:payload.requires||'',era:payload.era||'',from:payload.from||'',until:payload.until||''});
        if(action==='eu-restore')return updateEntry(scopeId,String(payload.id),{restore:true});
        if (action === 'approveAllPending') {
          const res = await approveAllPending(scopeId);
          if (!res.ok) return { toast: res.message || '일괄 승인 실패', refresh: false };
          return { toast: `${res.count}건을 일괄 승인하고 로어북에 반영했습니다.`, refresh: true };
        }
        if (action === 'dismissAllPending') {
          const res = await dismissAllPending(scopeId);
          if (!res.ok) return { toast: res.message || '일괄 기각 실패', refresh: false };
          return { toast: `${res.count}건을 일괄 기각했습니다.`, refresh: true };
        }
        if (action === 'holdProposal') {
          const hold = payload.hold === '1' || payload.hold === true;
          await holdProposal(scopeId, String(payload.id || ''), hold);
          return { toast: hold ? '보류함으로 옮겼습니다.' : '대기열로 되돌렸습니다.', refresh: true };
        }
        if (action === 'dismissProposal') {
          await dismissProposal(scopeId, String(payload.id || ''));
          return { toast: '제안을 기각했습니다.', refresh: true };
        }
        if (action === 'deleteProposal') {
          const res = await deleteProposal(scopeId, String(payload.id || ''));
          return { toast: res.ok ? '제안을 대기열에서 삭제했습니다.' : '삭제할 제안을 찾지 못했습니다.', refresh: true };
        }
        if (action === 'deleteAllProposals') {
          const res = await deleteAllProposals(scopeId, { includeHeld: true });
          if (!res.ok) return { toast: res.message || '삭제할 대기열 제안이 없습니다.', refresh: false };
          return { toast: `대기열 제안 ${res.count}건을 삭제했습니다.`, refresh: true };
        }
        if (action === 'restoreDismissed') {
          await restoreDismissed(scopeId, String(payload.id || ''));
          return { toast: '대기열로 복원했습니다.', refresh: true };
        }
        if (action === 'deleteDismissed') {
          const res = await deleteDismissed(scopeId, String(payload.id || ''));
          return { toast: res.ok ? '기각 기록을 삭제했습니다.' : '삭제할 기각 기록을 찾지 못했습니다.', refresh: true };
        }
        if (action === 'clearDismissed') {
          const res = await clearDismissed(scopeId);
          if (!res.ok) return { toast: res.message || '비울 기각 기록이 없습니다.', refresh: false };
          return { toast: `기각 기록 ${res.count}건을 삭제했습니다.`, refresh: true };
        }
        if (action === 'clearManualDraft') {
          manualDraftMemo.delete(scopeId);
          return { toast: '작성 중인 초안을 비웠습니다.', refresh: true };
        }
        if (action === 'checkManual') {
          const spec = manualSpecFromPayload(payload);
          const check = await inspectManualDraft(scopeId, spec);
          manualDraftMemo.set(scopeId, { ...spec, check, notice: '', noticeTone: '' });
          const errors = check.issues.filter(i => i.level === 'error').length;
          const warns = check.issues.filter(i => i.level === 'warn').length;
          const toast = errors
            ? `가이드 점검 ${check.score}점 · 오류 ${errors}건을 먼저 고쳐 주세요.`
            : (warns ? `가이드 점검 ${check.score}점 · 경고 ${warns}건은 추가 전에 확인하세요.` : `가이드 점검 ${check.score}점 · 바로 추가해도 좋습니다.`);
          return { toast, refresh: true };
        }
        if (action === 'autoFixManual') {
          const spec = manualSpecFromPayload(payload);
          const res = await prepareManualDraft(scopeId, spec);
          manualDraftMemo.set(scopeId, {
            ...res.draft,
            check: res.check,
            notice: res.changes.length ? `⚡ 자동 보정: ${res.changes.join(', ')}` : '자동으로 보정할 경고 항목이 없습니다.',
            noticeTone: 'is-ok'
          });
          return { toast: res.changes.length ? `자동 보정 완료: ${res.changes.join(', ')}` : '자동으로 보정할 항목이 없습니다.', refresh: true };
        }
        if (action === 'polishManual') {
          const spec = manualSpecFromPayload(payload);
          if (!String(spec.title || '').trim() && !String(spec.content || '').trim() && !String(spec.subject || '').trim()) {
            return { toast: '다듬을 초안을 먼저 입력하세요.', refresh: false };
          }
          const res = await polishManualDraft(scopeId, spec);
          manualDraftMemo.set(scopeId, {
            ...(res.draft || spec),
            check: res.check || null,
            notice: res.ok
              ? `🪄 AI가 가이드라인에 맞춰 다듬었습니다.${res.notes ? ` ${res.notes}` : ''} 내용을 확인한 뒤 추가하세요.`
              : (res.message || 'AI 다듬기에 실패했습니다.'),
            noticeTone: res.ok ? 'is-ok' : 'is-bad'
          });
          return { toast: res.ok ? 'AI가 초안을 다듬었습니다. 내용을 확인하세요.' : (res.message || 'AI 다듬기에 실패했습니다.'), refresh: true };
        }
        if (action === 'addManual') {
          const spec = manualSpecFromPayload(payload);
          const res = await addManualEntry(scopeId, spec);
          if (!res.ok) return { toast: res.message || '추가에 실패했습니다.', refresh: false };
          manualDraftMemo.delete(scopeId);
          return { toast: res.lore?.ok === false ? `추가했지만 로어북 반영 실패: ${res.lore.message}` : 'EU 로어북 항목을 추가했습니다.', refresh: true };
        }
        if (action === 'toggleEditEntry') {
          const id = String(payload.id || '');
          if (editingEntry.has(id)) editingEntry.delete(id);
          else editingEntry.add(id);
          return { refresh: true };
        }
        if (action === 'saveEntry') {
          const res = await updateEntry(scopeId, String(payload.id || ''), manualSpecFromPayload(payload));
          if (!res.ok) return { toast: res.message || '저장에 실패했습니다.', refresh: false };
          return { toast: res.lore?.ok === false ? `저장했지만 로어북 반영 실패: ${res.lore.message}` : '수정하고 로어북에 반영했습니다.', refresh: true };
        }
        if (action === 'toggleEntry') {
          const on = payload.enabled === '1' || payload.enabled === true;
          const res = await setEntryEnabled(scopeId, String(payload.id || ''), on);
          return { toast: res.ok ? (on ? '항목을 켰습니다.' : '항목을 껐습니다.') : '상태 변경 실패', refresh: true };
        }
        if (action === 'promoteCanon') {
          const res = await promoteToCanon(scopeId, String(payload.id || ''));
          if (!res.ok) return { toast: res.message || '정사 승격 실패', refresh: false };
          return {
            toast: res.coreAck
              ? '정사로 승격하고 코어에 반영했습니다(로어북 자동 비활성화).'
              : '정사로 승격해 EU 로어북에서 비활성화했습니다.',
            refresh: true
          };
        }
        if (action === 'deleteEntry') {
          await deleteEntry(scopeId, String(payload.id || ''));
          return { toast: 'EU 항목을 삭제했습니다.', refresh: true };
        }
        if (action === 'syncLore') {
          const res = await syncLore(scopeId, { explicit: true });
          return { toast: res.ok ? `채팅 로어북 동기화 완료 (${res.count}개)` : (res.message || '동기화 실패'), refresh: true };
        }
        if (action === 'importLore') {
          const res = await importLoreEdits(scopeId);
          return { toast: res.ok ? `로어북 수정 내용 ${res.imported}개를 가져왔습니다.` : (res.message || '가져오기 실패'), refresh: true };
        }
        if (action === 'generateEvents' || action === 'generateHeuristicEvents') {
          const focus = String(payload.f_ev_focus || '').trim();
          const triggerMode = String(payload.f_ev_mode || '').trim();
          const note = String(payload.f_ev_note || '').trim();
          eventFormMemo.set(scopeId, { focus, triggerMode, note });
          const res = await generateEvents(scopeId, {
            focus,
            triggerMode,
            note,
            forceHeuristic: action === 'generateHeuristicEvents'
          });
          if (res.busy) return { toast: res.message, refresh: false };
          lastNotice = res.added > 0
            ? (res.source === 'ai' ? `AI가 사건·이벤트 ${res.added}건을 기획했습니다.` : `기본 사건·이벤트 ${res.added}건을 추가했습니다.${res.llmError ? ' (AI 연결 실패로 대체됨)' : ''}`)
            : '새로 추가할 중복 없는 사건·이벤트가 없었습니다.';
          return { toast: lastNotice, refresh: true };
        }
        if (action === 'addManualEvent') {
          const res = await addManualEvent(scopeId, {
            subject: payload.f_subject,
            triggerMode: payload.f_triggerMode,
            title: payload.f_title,
            key: payload.f_key,
            secondkey: payload.f_secondkey,
            selective: Boolean(payload.f_selective),
            activationPercent: payload.f_activationPercent,
            cbsCondition: payload.f_cbsCondition,
            premise: payload.f_premise,
            branches: payload.f_branches,
            aftermath: payload.f_aftermath,
            autoResolve: Boolean(payload.f_autoResolve),
            armNow: Boolean(payload.f_armNow)
          });
          if (!res.ok) return { toast: res.message || '이벤트 추가에 실패했습니다.', refresh: false };
          lastNotice = res.event?.lifecycle === 'armed'
            ? (res.lore?.ok === false ? `이벤트 저장됨 (로어북 반영 실패: ${res.lore.message})` : '이벤트를 저장하고 채팅 로어북에 장전했습니다.')
            : '사건·이벤트를 초안으로 저장했습니다.';
          return { toast: lastNotice, refresh: true };
        }
        if (action === 'toggleEditEvent') {
          const id = String(payload.id || '');
          if (editingEvent.has(id)) editingEvent.delete(id);
          else editingEvent.add(id);
          return { refresh: true };
        }
        if (action === 'saveEvent') {
          const res = await updateEvent(scopeId, String(payload.id || ''), {
            subject: payload.f_subject,
            triggerMode: payload.f_triggerMode,
            title: payload.f_title,
            key: payload.f_key,
            secondkey: payload.f_secondkey,
            selective: Boolean(payload.f_selective),
            activationPercent: payload.f_activationPercent,
            cbsCondition: payload.f_cbsCondition,
            premise: payload.f_premise,
            branches: payload.f_branches,
            aftermath: payload.f_aftermath,
            autoResolve: Boolean(payload.f_autoResolve)
          });
          if (!res.ok) return { toast: res.message || '이벤트 저장 실패', refresh: false };
          return { toast: '사건·이벤트를 저장했습니다.', refresh: true };
        }
        if (action === 'armEvent' || action === 'disarmEvent' || action === 'resolveEvent') {
          const nextState = action === 'armEvent' ? 'armed' : (action === 'resolveEvent' ? 'resolved' : 'draft');
          const res = await setEventLifecycle(scopeId, String(payload.id || ''), nextState);
          if (!res.ok) return { toast: res.message || '상태 변경 실패', refresh: false };
          const label = nextState === 'armed' ? '이벤트를 채팅 로어북에 장전했습니다.' : (nextState === 'resolved' ? '이벤트를 종료 처리하고 로어북에서 내렸습니다.' : '이벤트 장전을 해제했습니다.');
          return { toast: res.lore?.ok === false ? `${label} (로어북 동기화 실패: ${res.lore.message})` : label, refresh: true };
        }
        if (action === 'promoteEventAftermath') {
          const res = await promoteEventAftermath(scopeId, String(payload.id || ''));
          if (!res.ok) return { toast: res.message || '설정집 승격 실패', refresh: false };
          return { toast: '사건 여파를 [확장 로어북] 영구 설정으로 승격했습니다.', refresh: true };
        }
        if (action === 'deleteEvent') {
          await deleteEvent(scopeId, String(payload.id || ''));
          return { toast: '사건·이벤트를 삭제했습니다.', refresh: true };
        }
        if (action === 'exportPack' || action === 'exportPackDownload' || action === 'exportPackCopy') {
          const includeProposals = Boolean(payload.f_include_proposals);
          const includeEvents = payload.f_include_events === undefined ? true : Boolean(payload.f_include_events);
          const pack = await exportPack(scopeId, { includeProposals, includeEvents });
          exportPreview = JSON.stringify(pack, null, 2);
          const downloaded = action === 'exportPackDownload'
            ? triggerJsonDownload(makeBackupFileName(pack.sourceChar), exportPreview)
            : false;
          try { await globalThis?.navigator?.clipboard?.writeText?.(exportPreview); } catch (_) {}
          const extras = [];
          if (pack.events?.length) extras.push(`이벤트 ${pack.events.length}건`);
          if (pack.proposals?.length) extras.push(`대기열 ${pack.proposals.length}건`);
          const extraNote = extras.length ? ` · ${extras.join(' · ')}` : '';
          lastNotice = downloaded
            ? `EU 로어북 ${pack.entries.length}개${extraNote}를 백업 파일(.json)로 저장했습니다.`
            : `EU 로어북 ${pack.entries.length}개${extraNote}를 백업 JSON으로 내보내 클립보드에 복사했습니다.`;
          return { toast: lastNotice, refresh: true };
        }
        if (action === 'importPackFile' || action === 'restorePackFile' || action === 'restorePackText') {
          const rawText = action === 'restorePackText'
            ? String(payload.f_import_json || '').trim()
            : String(payload.fileText || '').trim();
          if (!rawText) return { toast: '복원할 JSON 내용이 비어 있습니다.', refresh: false };
          const mode = payload.f_restore_mode === 'replace' ? 'replace' : 'merge';
          const resetLifecycle = action === 'importPackFile' ? true : Boolean(payload.f_reset_lifecycle);
          const res = await importPack(scopeId, rawText, { mode, resetLifecycle });
          if (!res.ok) return { toast: res.message || '복원에 실패했습니다.', refresh: false };
          const parts = [`로어북 ${res.added}개 ${mode === 'replace' ? '교체 복원' : '추가'}`];
          if (res.skipped > 0) parts.push(`중복·건너뜀 ${res.skipped}개`);
          if (res.eventsAdded > 0) parts.push(`이벤트 ${res.eventsAdded}건 복원`);
          if (res.proposalsAdded > 0) parts.push(`대기열 ${res.proposalsAdded}건 복원`);
          if (res.lore?.ok === false) {
            lastNotice = `${parts.join(' · ')} (단, RisuAI 로어북 동기화 실패: ${res.lore.message})`;
          } else if (res.lore?.ok) {
            lastNotice = `${parts.join(' · ')} — 현재 채팅 로어북(${res.lore.count}개)에 즉시 반영했습니다.`;
          } else {
            lastNotice = `${parts.join(' · ')} 완료.`;
          }
          return { toast: lastNotice, refresh: true };
        }
        if (action === 'filterQ' || action === 'filterCategory' || action === 'filterState') {
          const cur = filterMemo.get(scopeId) || { q: '', category: '', state: 'all' };
          if (action === 'filterQ') cur.q = String(payload.value || '').trim();
          if (action === 'filterCategory') cur.category = String(payload.value || '').trim();
          if (action === 'filterState') cur.state = String(payload.value || 'all').trim();
          filterMemo.set(scopeId, cur);
          return { refresh: true };
        }
        if (action === 'clearAll') {
          await clearAll(scopeId);
          return { toast: '현재 채팅의 EU 데이터를 비웠습니다.', refresh: true };
        }
        return { ok: true, refresh: false };
      }
    });

    const disposeDock = sdk.ui.registerDockButton({
      id: DOCK_BTN_ID,
      label: 'Expanded Universe',
      shortLabel: 'EU',
      icon: '🌌',
      placement: 'launchpad',
      category: 'world',
      order: 68,
      title: 'LIBRA Expanded Universe (EU) 열기',
      onClick: () => ({ openApp: PLUGIN_ID, closeMenu: true })
    });

    // ── LIBRA Floating Dashboard Widget (Quick Proposal Preview & Approve) ──
    const buildWidgetSpec = (scopeId, st) => {
      const pending = (st?.proposals || []).filter(p => p.status !== 'held');
      const activeCount = (st?.entries || []).filter(e => e.enabled !== false && e.lifecycle !== 'canonized').length;
      const triggeredEntries = (st?.entries || []).filter(e => e.enabled !== false && e.lifecycle === 'triggered');
      const armedEvents = (st?.events || []).filter(ev => ev.lifecycle === 'armed');
      const armedSuffix = armedEvents.length ? ` · ⚡장전 ${armedEvents.length}` : '';
      const busy = inFlightGen.size > 0;
      const onControl = async (controlId, ctx = {}) => {
        const sid = await resolveScope(ctx?.scopeId ? ctx : { scopeId: scopeId || lastWidgetScope });
        if (controlId === 'detail') {
          return { openApp: PLUGIN_ID, closeMenu: true };
        }
        if (controlId === 'next') {
          widgetIndex += 1;
          widgetFeedback = '';
          await syncDockWidget(sid);
          return { ok: true };
        }
        if (controlId === 'generate') {
          widgetFeedback = '확장 설정을 제안받는 중…';
          await syncDockWidget(sid);
          const res = await generateProposals(sid, {});
          widgetIndex = 0;
          widgetFeedback = res.added > 0
            ? `새 제안 ${res.added}건이 도착했습니다.`
            : (res.message || '새로 추가할 제안이 없었습니다.');
          await syncDockWidget(sid);
          return { ok: true };
        }
        const curSt = await loadState(sid);
        if (controlId === 'promote_triggered') {
          const trig = curSt.entries.find(e => e.enabled !== false && e.lifecycle === 'triggered');
          if (!trig) { await syncDockWidget(sid); return { ok: false, reason: 'empty' }; }
          const res = await promoteToCanon(sid, trig.id);
          widgetFeedback = res.ok
            ? (res.coreAck ? `⬆ "${compact(trig.title, 22)}" 정사 승격 · 코어 반영` : `⬆ "${compact(trig.title, 22)}" 정사 승격 완료`)
            : (res.message || '정사 승격 실패');
          await syncDockWidget(sid);
          return { ok: Boolean(res.ok) };
        }
        if (controlId === 'resolve_armed') {
          const armed = (curSt.events || []).find(ev => ev.lifecycle === 'armed');
          if (!armed) { await syncDockWidget(sid); return { ok: false, reason: 'empty' }; }
          const res = await setEventLifecycle(sid, armed.id, 'resolved');
          widgetFeedback = res.ok ? `✓ 이벤트 "${compact(armed.title, 22)}" 종료 처리` : (res.message || '종료 실패');
          await syncDockWidget(sid);
          return { ok: Boolean(res.ok) };
        }
        const curPending = curSt.proposals.filter(p => p.status !== 'held');
        if (!curPending.length) {
          await syncDockWidget(sid);
          return { ok: false, reason: 'empty' };
        }
        const idx = ((widgetIndex % curPending.length) + curPending.length) % curPending.length;
        const target = curPending[idx];
        if (controlId === 'approve') {
          const res = await approveProposal(sid, target.id);
          widgetFeedback = res.ok
            ? (res.lore?.ok === false ? `승인됨 (로어북 반영 실패: ${res.lore.message})` : `✓ "${compact(target.title, 24)}" 승인 · 로어북 반영`)
            : (res.message || '승인 실패');
          await syncDockWidget(sid);
          return { ok: Boolean(res.ok) };
        }
        if (controlId === 'dismiss') {
          await dismissProposal(sid, target.id);
          widgetFeedback = `✕ "${compact(target.title, 24)}" 기각됨`;
          await syncDockWidget(sid);
          return { ok: true };
        }
        return { ok: true };
      };

      if (pending.length) {
        const idx = ((widgetIndex % pending.length) + pending.length) % pending.length;
        const p = pending[idx];
        const meta = catMeta(p.category);
        const line1 = `${meta.icon} ${p.subject ? `[${p.subject}] ` : ''}${compact(p.title, 42)}`;
        const line2 = `키: ${compact(p.key, 26)} · ${compact(p.sceneInsight || p.content, 52)}`;
        const controls = [
          { id: 'approve', icon: '✓', label: '승인', primary: true },
          { id: 'dismiss', icon: '✕', label: '기각', danger: true }
        ];
        if (pending.length > 1) {
          controls.push({ id: 'next', icon: '▶', label: `다음 (${idx + 1}/${pending.length})` });
        }
        controls.push({ id: 'detail', icon: '🔎', label: '상세 보기' });
        return {
          id: WIDGET_ID,
          icon: '🌌',
          title: 'Expanded Universe (EU)',
          status: busy ? '제안 생성 중…' : `대기 ${pending.length}건 · EU ${activeCount}개${armedSuffix}`,
          detail: `${line1}\n${line2}`,
          accent: '#86a3ff',
          live: false,
          busy,
          order: 68,
          controls,
          onControl
        };
      }

      if (triggeredEntries.length) {
        const trig = triggeredEntries[0];
        return {
          id: WIDGET_ID,
          icon: '🌌',
          title: 'Expanded Universe (EU)',
          status: busy ? '제안 생성 중…' : `대화 감지 ${triggeredEntries.length}건 · EU ${activeCount}개${armedSuffix}`,
          detail: `✨ 대화 발동됨: ${trig.subject ? `[${trig.subject}] ` : ''}${compact(trig.title, 38)}\n${widgetFeedback || '충분히 드러났다면 정사로 승격해 코어에 반영하세요.'}`,
          accent: '#86a3ff',
          live: false,
          busy,
          order: 68,
          controls: [
            { id: 'promote_triggered', icon: '⬆', label: '정사 승격', primary: true },
            { id: 'generate', icon: '✦', label: '제안받기' },
            { id: 'detail', icon: '🔎', label: '상세 보기' }
          ],
          onControl
        };
      }

      if (armedEvents.length) {
        const armed = armedEvents[0];
        return {
          id: WIDGET_ID,
          icon: '🌌',
          title: 'Expanded Universe (EU)',
          status: busy ? '제안 생성 중…' : `⚡ 이벤트 장전 ${armedEvents.length}건 · EU ${activeCount}개`,
          detail: `⚡ 장전 중: ${compact(armed.title, 40)}\n${widgetFeedback || '발동이 끝났다면 종료 처리로 로어북에서 내릴 수 있습니다.'}`,
          accent: '#86a3ff',
          live: false,
          busy,
          order: 68,
          controls: [
            { id: 'resolve_armed', icon: '✓', label: '이벤트 종료' },
            { id: 'generate', icon: '✦', label: '제안받기', primary: true },
            { id: 'detail', icon: '🔎', label: '상세 보기' }
          ],
          onControl
        };
      }

      return {
        id: WIDGET_ID,
        icon: '🌌',
        title: 'Expanded Universe (EU)',
        status: busy ? '제안 생성 중…' : `제안 없음 · EU ${activeCount}개`,
        detail: widgetFeedback
          ? `${widgetFeedback}\n상세 보기에서 승인된 EU 로어북을 확인할 수 있습니다.`
          : '대기 중인 확장 설정 제안이 없습니다.\n제안받기를 누르거나 상세 보기에서 확인하세요.',
        accent: '#86a3ff',
        live: false,
        busy,
        order: 68,
        controls: [
          { id: 'generate', icon: '✦', label: '제안받기', primary: true },
          { id: 'detail', icon: '🔎', label: '상세 보기' }
        ],
        onControl
      };
    };

    const syncDockWidget = async (scopeId = '') => {
      if (stopped) return false;
      const sid = String(scopeId || lastWidgetScope || '').trim() || await resolveScope({});
      lastWidgetScope = sid;
      const st = await loadState(sid).catch(() => defaultState());
      const pendingCount = st.proposals.filter(p => p.status !== 'held').length;
      try {
        sdk.ui.updateDockButton?.(DOCK_BTN_ID, { badge: pendingCount ? String(pendingCount) : '' });
      } catch (_) {}
      if (typeof sdk.ui.registerDockWidget !== 'function') return false;
      const supported = typeof sdk.ui.dockWidgetsSupported === 'function' ? sdk.ui.dockWidgetsSupported() : true;
      if (!supported && sdk.isConnected()) return false;
      const spec = buildWidgetSpec(sid, st);
      if (!disposeWidget) {
        disposeWidget = sdk.ui.registerDockWidget(spec) || null;
      } else {
        sdk.ui.updateDockWidget?.(WIDGET_ID, spec);
      }
      return true;
    };

    function scheduleDockWidgetSync(scopeId = '') {
      if (stopped) return;
      if (scopeId) lastWidgetScope = String(scopeId);
      if (widgetSyncTimer) clearTimeout(widgetSyncTimer);
      widgetSyncTimer = setTimeout(() => {
        widgetSyncTimer = null;
        void syncDockWidget(lastWidgetScope).catch(() => {});
      }, 60);
    }

    const unsubStatus = typeof sdk.onStatus === 'function'
      ? sdk.onStatus(({ connected }) => {
        if (connected && !stopped) scheduleDockWidgetSync(lastWidgetScope);
      })
      : null;
    if (sdk.isConnected()) scheduleDockWidgetSync();

    // Public API (for regression tests & debugging)
    const api = {
      id: PLUGIN_ID,
      version: PLUGIN_VERSION,
      categories: CATEGORIES,
      getState: loadState,
      collectWorldContext,
      generateProposals,
      approveProposal,
      approveAllPending,
      dismissAllPending,
      updateProposal,
      holdProposal,
      dismissProposal,
      deleteProposal,
      deleteAllProposals,
      restoreDismissed,
      deleteDismissed,
      clearDismissed,
      addManualEntry,
      inspectManualDraft,
      prepareManualDraft,
      polishManualDraft,
      getAuthoringGuide: () => AUTHORING_GUIDE,
      updateEntry,
      setEntryEnabled,
      promoteToCanon,
      deleteEntry,
      generateEvents,
      addManualEvent,
      updateEvent,
      setEventLifecycle,
      promoteEventAftermath,
      deleteEvent,
      syncLore,
      inspectLore,
      importLoreEdits,
      buildLoreEntries,
      lintEntryKeys,
      autoFixEntrySpec,
      matchEntryAgainstText,
      simulateEntryMatch,
      exportPack,
      importPack,
      syncDockWidget,
      clearAll
    };
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_ExpandedUniverseAPI = api;

    sdk.ipc.on('overseer', async ({ payload = {} } = {}) => {
      const cmd = String(payload?.cmd || '').trim();
      const sid = String(payload?.scopeId || 'global').trim() || 'global';
      if (cmd === 'ping') return { ok: true, id: PLUGIN_ID, version: PLUGIN_VERSION };
      if(cmd==='integrationStatus')return {ok:true,issues:(await loadState(sid)).entries.filter(e=>e.pendingSync).map(e=>({id:e.id,reason:'승격 후 로어북 동기화 미완료'}))};
      if (cmd === 'getContext') return { ok: true, scopeId: sid, data: await collectWorldContext(sid, { fast: true }) };
      if (cmd === 'getState') return { ok: true, scopeId: sid, state: await loadState(sid) };
      return { ok: false, reason: `unknown_cmd:${cmd}` };
    });

    sdk.onUnload(() => {
      stopped = true;
      if (widgetSyncTimer) { clearTimeout(widgetSyncTimer); widgetSyncTimer = null; }
      try { if (typeof unsubStatus === 'function') unsubStatus(); } catch (_) {}
      try { if (typeof disposeWidget === 'function') disposeWidget(); } catch (_) {}
      try { if (typeof disposeDock === 'function') disposeDock(); } catch (_) {}
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_ExpandedUniverseAPI === api) {
        delete globalThis.LIBRA_ExpandedUniverseAPI;
      }
    });

    const handleScopeCloneOrRestore = async (payload = {}) => {
      const src = String(payload.sourceScopeId || payload.fromScope || '').trim();
      const dst = String(payload.scopeId || payload.toScope || '').trim();
      const isRestore = payload.reason === 'backup-restore';
      if (!isRestore && src && dst && src !== dst) {
        await sdk.storage.cloneScope(src, dst).catch(() => 0);
      }
      if (dst) {
        stateCache.delete(dst);
        loreCache.delete(dst);
        ctxCache.delete(dst);
        manualDraftMemo.delete(dst);
      }
    };

    return {
      async onTurnAnalyzed({ scope, turn } = {}) {
        if (stopped) return;
        const scopeId = String(scope?.rawScopeId || scope?.scopeId || 'global');
        const turnIdx = toInt(turn?.turnIdx ?? turn?.seq ?? turn?.turnSeq, 0);
        if (!turnIdx) return;
        const cfg = settings();
        const turnText = normText([turn?.cleanU || turn?.userText || '', turn?.cleanA || turn?.assistantText || '', turn?.summary || turn?.s || turn?.text || ''].filter(Boolean).join('\n'));
        const turnAssistantText = normText([turn?.cleanA || turn?.assistantText || '', turn?.summary || turn?.s || ''].filter(Boolean).join('\n'));
        let shouldAutoSuggest = false;
        let shouldSyncLore = false;

        await withLock(scopeId, async () => {
          const st = await loadState(scopeId);
          let dirty = false;
          const date=String(turn?.computedTime?.display||turn?.packet?.time||'').slice(0,60);
          if((dateKey(date)||date&&st.entries.some(x=>x.era&&date.includes(x.era)))&&date!==st.storyDate&&st.entries.some(x=>x.from||x.until||x.era)){
            const active=()=>st.entries.map(e=>available(e,st.entries,st.storyDate)).join();
            const before=active();
            st.storyDate=date;
            st.dates=[...(st.dates||[]).filter(x=>x.turn<turnIdx),{turn:turnIdx,date}].slice(-32);
            shouldSyncLore=before!==active();dirty=true;
          }
          const rememberTrigger = (item, group) => {
            (st.triggerUndo ||= []).push({ group, id: item.id, turnIdx, lifecycle: item.lifecycle,
              lastTriggeredTurn: item.lastTriggeredTurn, triggerCount: item.triggerCount, resolvedAt: item.resolvedAt || 0 });
          };
          if (turnIdx > st.lastTurnIdx) {
            st.lastTurnIdx = turnIdx;
            dirty = true;
          }
          if (cfg.trackLifecycle !== false && turnText) {
            const caseSensitive = Boolean(cfg.caseSensitive);
            for (const e of st.entries) {
              if(!available(e,st.entries,st.storyDate))continue;
              if (e.enabled === false || e.lifecycle === 'canonized') continue;
              if (e.lastTriggeredTurn === turnIdx) continue;
              const hit = matchEntryAgainstText(e, turnText, { caseSensitive });
              if (hit.matched) {
                rememberTrigger(e, 'entries');
                e.triggerCount = Math.max(0, toInt(e.triggerCount, 0)) + 1;
                e.lastTriggeredTurn = turnIdx;
                if (e.lifecycle === 'dormant') e.lifecycle = 'triggered';
                dirty = true;
              }
            }
          }
          const caseSensitive = Boolean(cfg.caseSensitive);
          for (const ev of (st.events || [])) {
            if (ev.lifecycle !== 'armed') continue;
            if (ev.lastTriggeredTurn === turnIdx) continue;
            const isImmediate = ev.triggerMode === 'armed';
            const matched = isImmediate || (turnText && matchEntryAgainstText(ev, turnText, { caseSensitive }).matched);
            if (matched) {
              rememberTrigger(ev, 'events');
                ev.triggerCount = Math.max(0, toInt(ev.triggerCount, 0)) + 1;
              ev.lastTriggeredTurn = turnIdx;
              const uncertainInjection = !isImmediate && (ev.triggerMode === 'random' || Boolean(ev.cbsCondition));
              const confirmedInOutput = !uncertainInjection || Boolean(
                turnAssistantText && ev.premise && (
                  bigramContainment(ev.premise, turnAssistantText) >= 0.24 ||
                  tokenContainment(ev.premise, turnAssistantText) >= 0.26
                )
              );
              if (ev.autoResolve !== false && confirmedInOutput) {
                ev.lifecycle = 'resolved';
                ev.resolvedAt = now();
                shouldSyncLore = true;
              } else if (!uncertainInjection) {
                ev.lifecycle = 'triggered';
              }
              dirty = true;
            }
          }
          if (turnIdx < st.lastAutoTurnIdx) {
            st.lastAutoTurnIdx = Math.max(0, turnIdx - 1);
            dirty = true;
          }
          if (cfg.autoSuggest === true) {
            const interval = clamp(toInt(cfg.suggestInterval, 6), 1, 50, 6);
            if (turnIdx - st.lastAutoTurnIdx >= interval) {
              st.lastAutoTurnIdx = turnIdx;
              dirty = true;
              shouldAutoSuggest = true;
            }
          }
          if (dirty) await saveState(scopeId, st);
        });

        if (shouldSyncLore) {
          syncLore(scopeId).catch(() => {});
        }
        if (shouldAutoSuggest) {
          generateProposals(scopeId, {
            limit: cfg.maxProposalsPerRun,
            autoApply: cfg.autoApply === true,
            isAutoRun: true
          }).catch(() => {});
        }
      },
      async onTurnReverted(payload = {}) {
        const sid = String(payload.scopeId || payload.scope?.rawScopeId || '');
        const end = Number(payload.commonTurn ?? payload.nextTurn);
        if (!sid || !Number.isSafeInteger(end) || end < 0) return;
        const changed = await withLock(sid, async () => {
          const st = await loadState(sid);
          let sync = false;
          for (const undo of [...(st.triggerUndo || [])].reverse()) {
            if (undo.turnIdx <= end || !['entries','events'].includes(undo.group)) continue;
            const item = st[undo.group]?.find(x => x.id === undo.id);
            if (!item || item.lastTriggeredTurn !== undo.turnIdx || item.lifecycle === 'canonized') continue;
            item.lifecycle = undo.lifecycle;
            item.lastTriggeredTurn = undo.lastTriggeredTurn || 0;
            item.triggerCount = undo.triggerCount || 0;
            if (undo.group === 'events') { item.resolvedAt = undo.resolvedAt; sync = true; }
          }
          st.triggerUndo = (st.triggerUndo || []).filter(x => x.turnIdx <= end);
          if(st.dates?.some(x=>x.turn>end)){
            st.dates=st.dates.filter(x=>x.turn<=end);
            st.storyDate=st.dates.at(-1)?.date||'';sync=true;
          }
          st.lastTurnIdx = Math.min(st.lastTurnIdx, end);
          st.lastAutoTurnIdx = Math.min(st.lastAutoTurnIdx, end);
          await saveState(sid, st);
          return sync;
        });
        loreCache.delete(sid);
        if (changed) await syncLore(sid);
      },
      async onChatCopied(payload = {}) {
        await handleScopeCloneOrRestore(payload);
      },
      async onChatBranched(payload = {}) {
        await handleScopeCloneOrRestore(payload);
      },
      async onSettingsChanged() {
        loreCache.clear();
        budgetCache.at = 0;
      },
      async selfCheck() {
        const scopeId = await resolveScope();
        const [st, info, worldCtx] = await Promise.all([
          loadState(scopeId),
          inspectLore(scopeId, { fresh: true }),
          collectWorldContext(scopeId)
        ]);
        return {
          ok: true,
          pluginId: PLUGIN_ID,
          version: PLUGIN_VERSION,
          pendingProposals: st.proposals.length,
          entries: st.entries.length,
          triggeredEntries: st.entries.filter(e => e.lifecycle === 'triggered').length,
          canonizedEntries: st.entries.filter(e => e.lifecycle === 'canonized').length,
          loreInSync: info.inSync,
          canWriteLore: info.canWrite,
          cores: worldCtx.cores
        };
      }
    };
  };

  LibraLink.define(manifest, factory, { pluginName: PLUGIN_NAME });
})();