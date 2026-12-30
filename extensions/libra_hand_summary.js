//@name libra_hand_summary
//@display-name LIBRA Hand Summary
//@author rusinus12-droid
//@api 3.0
//@version 1.0.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_hand_summary.js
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

  // 손요약: the user picks a turn range and a prompt of their own, the AI writes that stretch of the story
  // down as plain prose (no JSON / YAML / markdown is asked of it), the user checks and edits the draft,
  // and the saved memories go into this chat's lorebook (chat.localLore) as always-active entries.
  const PLUGIN_ID = 'libra.hand.summary';
  const PLUGIN_VERSION = '1.0.0';
  const STATE_KEY = 'hand-summary';
  const PROMPTS_KEY = 'prompt-presets';
  const PROMPTS_SCOPE = 'global';
  const LORE_ID_PREFIX = 'libra-hand-summary:';
  const DEFAULT_PROMPT_ID = 'default';
  const TURN_CACHE_MS = 20000;
  const LORE_CACHE_MS = 8000;
  const BUDGET_CACHE_MS = 60000;

  const DEFAULT_PROMPT_TEXT = [
    '너는 롤플레잉 채팅의 지난 이야기를 기억으로 정리하는 기록자다.',
    '아래에 주어진 {{start}}~{{end}}턴의 대화를 처음부터 끝까지 읽고, 나중에 이야기를 이어 쓸 때 꼭 알아야 할 내용을 기억으로 남겨라.',
    '',
    '사건이 일어난 순서와 그 결과, 누가 무엇을 말하고 결정했는지, 인물 사이의 관계와 감정이 어떻게 달라졌는지, 새로 알게 된 사실과 비밀, 약속과 남은 할 일, 장소와 시간의 변화, 아직 풀리지 않은 갈등과 떡밥을 빠뜨리지 마라.',
    '',
    '과거형 평서문으로 쓰고, 누가 한 일인지 인물 이름을 분명히 밝혀라.',
    '대화에 없는 내용은 지어내지 말고, 짐작한 내용은 짐작이라고 밝혀라.',
    '제목, 목록 기호, 표, JSON, YAML, 마크다운 같은 형식 없이 자연스러운 문단으로만 써라. 꼭 남길 대사는 짧게 따옴표로 옮겨도 된다.',
    '군더더기 없이 핵심 위주로 쓰되, 뒤에 읽는 사람이 앞뒤 맥락을 잃지 않을 만큼은 자세히 써라.',
    '기억 본문만 답하고, 앞뒤에 인사말이나 설명을 붙이지 마라.'
  ].join('\n');

  const HS_CSS = `
    .hs-wrap{display:flex;flex-direction:column;gap:12px}
    .hs-wrap>.ext-app-card{margin-bottom:0}
    .hs-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px}
    .hs-kpi{display:flex;flex-direction:column;gap:2px;background:var(--lb-field);border:1px solid var(--lb-line);border-radius:var(--lb-r-md);padding:9px 11px;min-width:0}
    .hs-kpi b{font-size:var(--lb-fs-lg);font-weight:600;color:var(--lb-text)}
    .hs-kpi span{font-size:var(--lb-fs-xs);color:var(--lb-muted)}
    .hs-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .hs-gap{margin-top:10px}
    .hs-range{display:inline-flex;gap:6px;align-items:center;color:var(--lb-muted);font-size:var(--lb-fs-sm)}
    .hs-range .ext-app-input{width:86px}
    .hs-field{display:flex;flex-direction:column;gap:4px;margin-top:10px;font-size:var(--lb-fs-sm);color:var(--lb-muted)}
    .hs-area{width:100%;min-height:96px;padding:10px 12px;border-radius:var(--lb-r-sm);border:1px solid var(--lb-line2);background:var(--lb-field);color:var(--lb-text);font:inherit;font-size:var(--lb-fs-md);line-height:var(--lb-lh);resize:vertical;outline:none}
    .hs-area:focus{border-color:var(--ext-accent)}
    .hs-area.is-body{min-height:220px}
    .hs-area.is-small{min-height:58px;font-size:var(--lb-fs-sm)}
    .hs-area.is-prompt{min-height:300px;font-size:var(--lb-fs-sm)}
    .hs-meta{font-size:var(--lb-fs-xs);color:var(--lb-muted)}
    .hs-note{font-size:var(--lb-fs-sm);color:var(--lb-muted);margin:10px 0 0}
    .hs-warn{border:1px solid color-mix(in srgb,var(--lb-warn) 45%,transparent);background:color-mix(in srgb,var(--lb-warn) 8%,transparent);border-radius:var(--lb-r-md);padding:9px 12px;font-size:var(--lb-fs-sm);margin:8px 0}
    .hs-warn.is-bad{border-color:color-mix(in srgb,var(--lb-bad) 50%,transparent);background:color-mix(in srgb,var(--lb-bad) 8%,transparent)}
    .hs-warn.is-ok{border-color:color-mix(in srgb,var(--lb-ok) 45%,transparent);background:color-mix(in srgb,var(--lb-ok) 7%,transparent)}
    .hs-draft{border-color:color-mix(in srgb,var(--ext-accent) 55%,var(--lb-line))}
    .hs-mem.is-off{opacity:.62}
    .hs-head{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap;margin-bottom:8px}
    .hs-title{font-weight:600;font-size:var(--lb-fs-lg)}
    .hs-chip{display:inline-flex;align-items:center;padding:1px 8px;border-radius:999px;font-size:var(--lb-fs-cap);border:1px solid var(--lb-line2);color:var(--lb-muted);white-space:nowrap}
    .hs-chip.is-accent{border-color:var(--ext-accent);color:var(--ext-accent)}
    .hs-chip.is-warn{border-color:var(--lb-warn);color:var(--lb-warn)}
    .hs-src{margin-top:10px}
    .hs-src summary{cursor:pointer;font-size:var(--lb-fs-sm);color:var(--lb-muted)}
    .hs-src-body{max-height:380px;overflow:auto;margin-top:8px;padding:10px 12px;background:var(--lb-field);border:1px solid var(--lb-line);border-radius:var(--lb-r-sm);font-size:var(--lb-fs-sm);white-space:pre-wrap}
    .hs-turn{margin:0 0 12px}
    .hs-turn:last-child{margin-bottom:0}
    .hs-turn b{color:var(--ext-accent);font-weight:600}
    .hs-pre{margin:6px 0 0;white-space:pre-wrap;background:var(--lb-field);border:1px solid var(--lb-line);border-radius:var(--lb-r-sm);padding:10px 12px;font:var(--lb-fs-sm)/1.6 var(--lb-font);color:var(--lb-text);max-height:300px;overflow:auto}
    .hs-entry{padding:10px 0;border-top:1px dashed var(--lb-line)}
    .hs-entry:first-of-type{border-top:0;padding-top:0}
    .hs-toggle{display:inline-flex;gap:6px;align-items:center;font-size:var(--lb-fs-sm);color:var(--lb-muted);cursor:pointer}
    @media (max-width:560px){.hs-range .ext-app-input{width:72px}}
  `;

  const { escHtml: esc, clamp, fnv1a32, cloneValue, stripAuxMarkup } = LibraLink.utils.text;
  const { getHostApi } = LibraLink.utils.host;
  const { fetchAllTurns, createScopeLock } = LibraLink.utils.async;

  const now = () => Date.now();
  const toInt = (v, fallback = NaN) => {
    if (v === null || v === undefined || String(v).trim() === '') return fallback;
    const n = Math.floor(Number(v));
    return Number.isFinite(n) ? n : fallback;
  };
  const newId = (prefix) => `${prefix}-${now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const rangeLabel = (a, b) => (Number(a) === Number(b) ? `${a}턴` : `${a}~${b}턴`);
  const normText = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const clipText = (s, max) => (s.length > max ? `${s.slice(0, max)} …(이하 생략)` : s);
  const deepCopy = (v) => {
    try { if (typeof structuredClone === 'function') return structuredClone(v); } catch (_) {}
    return cloneValue(v, null);
  };
  // Rough count for Korean-heavy text; only used to warn about RisuAI's lorebook token budget.
  const estTokens = (text) => {
    const s = String(text || '');
    const hangul = (s.match(/[가-힣]/g) || []).length;
    return Math.ceil(hangul * 0.9 + (s.length - hangul) / 3.6);
  };
  const fmtNum = (n) => Number(n || 0).toLocaleString('ko-KR');
  const fmtDate = (ts) => {
    const n = Number(ts) || 0;
    if (!n) return '';
    const d = new Date(n);
    const p = v => String(v).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const textOfReply = (raw) => (typeof raw === 'string' ? raw : String(raw?.text || raw?.content || ''));
  // The reply is kept as prose: only reasoning blocks and a fence around the whole answer are removed.
  const cleanAiText = (raw) => {
    let s = String(raw ?? '')
      .replace(/<(thoughts?|thinking|think|reasoning|analysis)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<(?:thoughts?|thinking|think|reasoning|analysis)\b[^>]*>[\s\S]*$/gi, '')
      .trim();
    const fence = s.match(/^```[\w-]*[ \t]*\n([\s\S]*?)\n?```$/);
    if (fence) s = fence[1];
    return normText(s);
  };
  const fillPlaceholders = (text, vars) => String(text || '').replace(/\{\{\s*(char|user|start|end|range)\s*\}\}/gi, (m, k) => {
    const v = vars[String(k).toLowerCase()];
    return v === undefined || v === null || v === '' ? m : String(v);
  });

  const manifest = {
    id: PLUGIN_ID,
    name: '손요약',
    version: PLUGIN_VERSION,
    description: '고른 턴 구간을 내 프롬프트대로 AI가 평서문 기억으로 쓰게 하고, 확인·수정한 기억을 채팅 로어북에 항상 활성으로 넣습니다.',
    capabilities: ['memory:read', 'llm:aux', 'storage:scoped', 'ui:slot'],
    permissions: [
      { id: 'db', label: 'DB 읽기', reason: '로어북 토큰 예산 확인' },
      { id: 'dbWrite', label: 'DB 쓰기', reason: '손요약 기억을 채팅 로어북에 항상 활성으로 저장' }
    ],
    settings: [
      { key: 'chunkTurns', type: 'number', defaultValue: 20, min: 1, max: 500, step: 1, label: '기본 구간 크기(턴)', description: '"다음 구간"을 고를 때 한 번에 묶는 턴 수입니다.', section: '작성' },
      {
        key: 'turnSource', type: 'select', defaultValue: 'auto', label: '대화를 읽어 올 곳', section: '작성',
        description: 'LIBRA 장기기억의 턴은 상태창 같은 보조 태그를 걸러 낸 글이고, 턴 번호가 LIBRA 허브와 같습니다.',
        options: [
          { value: 'auto', label: '자동 (LIBRA 장기기억, 없으면 채팅 원문)' },
          { value: 'libra', label: 'LIBRA 장기기억의 턴만' },
          { value: 'chat', label: '채팅 원문 메시지만' }
        ]
      },
      { key: 'includePrevious', type: 'boolean', defaultValue: true, label: '바로 앞 기억을 함께 보내기', description: '고른 구간 바로 앞의 기억을 참고로 붙여, 새 기억이 앞 이야기와 이어지게 합니다.', section: '작성' },
      { key: 'maxSourceChars', type: 'number', defaultValue: 60000, min: 2000, max: 400000, step: 1000, label: '한 번에 보낼 원문 최대 글자 수', description: '고른 구간이 이보다 길면 보내지 않고 구간을 나누라고 알려 줍니다.', section: '작성' },
      { key: 'perTurnChars', type: 'number', defaultValue: 4000, min: 200, max: 40000, step: 100, label: '턴 하나의 최대 글자 수', description: '이보다 긴 턴은 뒷부분을 잘라 보냅니다.', section: '작성' },
      { key: 'maxTokens', type: 'number', defaultValue: 2000, min: 256, max: 16000, step: 64, label: 'AI 답 최대 토큰', section: '작성' },
      { key: 'autoSync', type: 'boolean', defaultValue: true, label: '저장하면 채팅 로어북에 바로 반영', description: '끄면 📤 로어북에 반영을 눌렀을 때만 로어북을 고칩니다.', section: '로어북' },
      {
        key: 'loreLayout', type: 'select', defaultValue: 'each', label: '로어북에 넣는 방식', section: '로어북',
        options: [
          { value: 'each', label: '기억마다 항목 하나' },
          { value: 'combined', label: '모든 기억을 항목 하나로' }
        ]
      },
      { key: 'loreLabel', type: 'string', defaultValue: '지난 이야기', label: '기억 앞에 붙일 이름', description: '로어북 내용 첫 줄에 [지난 이야기 · 1~20턴]처럼 붙습니다. 비우면 붙이지 않습니다.', section: '로어북' },
      { key: 'loreInsertOrder', type: 'number', defaultValue: 100, min: -10000, max: 10000, step: 1, label: '배치 순서(insert order) 시작값', description: '기억 순서대로 1씩 늘려 넣습니다.', section: '로어북' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone' }
  };

  const factory = (sdk) => {
    let stopped = false;
    const settings = () => sdk.settings.getAll() || {};
    const withLock = createScopeLock();
    const stateCache = new Map();
    const turnCache = new Map();
    const loreCache = new Map();
    const budgetCache = { at: 0, key: '', value: null };
    const namesCache = new Map();
    const pendingEdits = new Map();
    const formMemo = new Map();
    const previewRanges = new Map();
    const generating = new Set();
    let promptCache = null;
    let editingPromptId = '';

    const resolveScope = async (ctx = {}) => {
      const direct = String(ctx?.scopeId || ctx?.scope?.rawScopeId || ctx?.scope?.scopeId || '').trim();
      if (direct) return direct;
      try {
        const s = await sdk.memory.getScope();
        if (s?.scopeId) return String(s.scopeId);
      } catch (_) {}
      return 'global';
    };
    const scopeOfPayload = (p = {}) => String(p?.scopeId || p?.scope?.rawScopeId || p?.scope?.scopeId || '').trim();

    // ── State (per chat) ──
    const blankState = () => ({ memories: [], draft: null, lore: { syncedAt: 0, sig: '', count: 0, written: {}, lastError: '', lastErrorAt: 0 } });
    const normMemory = (m) => {
      if (!m || typeof m !== 'object') return null;
      const start = toInt(m.start);
      const end = toInt(m.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return null;
      return {
        id: String(m.id || newId('mem')),
        start,
        end,
        text: normText(m.text),
        source: m.source === 'manual' ? 'manual' : 'ai',
        promptName: String(m.promptName || ''),
        edited: Boolean(m.edited),
        enabled: m.enabled !== false,
        createdAt: Number(m.createdAt) || now(),
        updatedAt: Number(m.updatedAt) || now()
      };
    };
    const normDraft = (d) => {
      if (!d || typeof d !== 'object') return null;
      const start = toInt(d.start);
      const end = toInt(d.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
      return {
        id: String(d.id || newId('draft')),
        start,
        end,
        text: String(d.text ?? ''),
        aiText: String(d.aiText ?? ''),
        targetId: String(d.targetId || ''),
        promptId: String(d.promptId || ''),
        promptName: String(d.promptName || ''),
        source: d.source === 'manual' ? 'manual' : 'ai',
        extra: String(d.extra || ''),
        turnSource: String(d.turnSource || ''),
        createdAt: Number(d.createdAt) || now(),
        updatedAt: Number(d.updatedAt) || now()
      };
    };
    const sortMems = (list) => list.slice().sort((a, b) => a.start - b.start || a.end - b.end || a.createdAt - b.createdAt);
    const loadState = async (scopeId) => {
      if (stateCache.has(scopeId)) return stateCache.get(scopeId);
      const raw = await sdk.storage.getItem(STATE_KEY, scopeId).catch(() => null);
      const st = blankState();
      if (raw && typeof raw === 'object') {
        st.memories = sortMems((Array.isArray(raw.memories) ? raw.memories : []).map(normMemory).filter(Boolean));
        st.draft = normDraft(raw.draft);
        if (raw.lore && typeof raw.lore === 'object') {
          st.lore = { ...st.lore, ...raw.lore, written: raw.lore.written && typeof raw.lore.written === 'object' ? raw.lore.written : {} };
        }
      }
      if (!stateCache.has(scopeId)) stateCache.set(scopeId, st);
      return stateCache.get(scopeId);
    };
    const saveState = async (scopeId, st) => {
      st.memories = sortMems(st.memories);
      stateCache.set(scopeId, st);
      loreCache.delete(scopeId);
      await sdk.storage.setItem(STATE_KEY, { v: 1, memories: st.memories, draft: st.draft, lore: st.lore }, scopeId);
      return st;
    };
    const overlapsFor = (st, start, end, excludeId = '') => st.memories.filter(m => m.id !== excludeId && m.start <= end && m.end >= start);

    // ── Prompt presets (shared by every chat) ──
    const builtinPreset = () => ({ id: DEFAULT_PROMPT_ID, name: '기본 손요약', text: DEFAULT_PROMPT_TEXT, updatedAt: 0 });
    const loadPrompts = async () => {
      if (promptCache) return promptCache;
      const raw = await sdk.storage.getItem(PROMPTS_KEY, PROMPTS_SCOPE).catch(() => null);
      const seen = new Set();
      const presets = [];
      for (const p of (Array.isArray(raw?.presets) ? raw.presets : [])) {
        const id = String(p?.id || '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        presets.push({ id, name: String(p?.name || '').trim() || '이름 없는 프롬프트', text: String(p?.text ?? ''), updatedAt: Number(p?.updatedAt) || 0 });
      }
      if (!seen.has(DEFAULT_PROMPT_ID)) presets.unshift(builtinPreset());
      const activeId = presets.some(p => p.id === raw?.activeId) ? String(raw.activeId) : DEFAULT_PROMPT_ID;
      if (!promptCache) promptCache = { activeId, presets };
      return promptCache;
    };
    const savePrompts = async (data) => {
      promptCache = data;
      await sdk.storage.setItem(PROMPTS_KEY, { activeId: data.activeId, presets: data.presets.map(({ id, name, text, updatedAt }) => ({ id, name, text, updatedAt })) }, PROMPTS_SCOPE);
      return data;
    };
    const pickPreset = (prompts, id) => prompts.presets.find(p => p.id === id)
      || prompts.presets.find(p => p.id === prompts.activeId)
      || prompts.presets[0];
    const savePrompt = async ({ id = '', name, text } = {}) => {
      const prompts = await loadPrompts();
      const cur = prompts.presets.find(p => p.id === id);
      if (cur) {
        if (name !== undefined) cur.name = String(name || '').trim() || cur.name;
        if (text !== undefined) cur.text = String(text ?? '');
        cur.updatedAt = now();
        await savePrompts(prompts);
        return { ok: true, preset: cur, created: false };
      }
      const preset = { id: newId('prompt'), name: String(name || '').trim() || '새 프롬프트', text: String(text ?? DEFAULT_PROMPT_TEXT), updatedAt: now() };
      prompts.presets.push(preset);
      await savePrompts(prompts);
      return { ok: true, preset, created: true };
    };
    const setActivePrompt = async (id) => {
      const prompts = await loadPrompts();
      if (!prompts.presets.some(p => p.id === id)) return { ok: false };
      prompts.activeId = id;
      await savePrompts(prompts);
      return { ok: true };
    };
    const deletePrompt = async (id) => {
      const prompts = await loadPrompts();
      if (id === DEFAULT_PROMPT_ID) return { ok: false, reason: 'builtin' };
      const before = prompts.presets.length;
      prompts.presets = prompts.presets.filter(p => p.id !== id);
      if (prompts.presets.length === before) return { ok: false, reason: 'missing' };
      if (prompts.activeId === id) prompts.activeId = DEFAULT_PROMPT_ID;
      await savePrompts(prompts);
      return { ok: true };
    };
    const resetBuiltinPrompt = async () => {
      const prompts = await loadPrompts();
      const cur = prompts.presets.find(p => p.id === DEFAULT_PROMPT_ID);
      if (cur) { cur.text = DEFAULT_PROMPT_TEXT; cur.name = '기본 손요약'; cur.updatedAt = now(); }
      await savePrompts(prompts);
      return { ok: true };
    };

    // ── Reading the story ──
    const readLiveChat = async () => {
      const api = getHostApi();
      if (!api) return { api: null, ci: 0, chi: 0, chat: null };
      try {
        const ci = typeof api.getCurrentCharacterIndex === 'function' ? Number(await api.getCurrentCharacterIndex()) || 0 : 0;
        const chi = typeof api.getCurrentChatIndex === 'function' ? Number(await api.getCurrentChatIndex()) || 0 : 0;
        let chat = typeof api.getChatFromIndex === 'function' ? await api.getChatFromIndex(ci, chi) : null;
        if (!chat && typeof api.getCharacter === 'function') {
          const ch = await api.getCharacter();
          chat = ch?.chats?.[chi] || null;
        }
        return { api, ci, chi, chat: chat || null };
      } catch (err) {
        return { api, ci: 0, chi: 0, chat: null, error: String(err?.message || err) };
      }
    };
    const chatMatches = (chat, scopeId) => {
      const id = String(chat?.id || '').trim();
      return !id || id === scopeId;
    };
    const turnsFromRecords = (rows) => {
      const byIdx = new Map();
      for (const r of (Array.isArray(rows) ? rows : [])) {
        const turnIdx = toInt(r?.turnIdx, 0);
        const u = normText(r?.cleanU ?? r?.userText ?? r?.rawU ?? '');
        const a = normText(r?.cleanA ?? r?.assistantText ?? r?.rawA ?? '');
        if (turnIdx > 0 && (u || a)) byIdx.set(turnIdx, { turnIdx, u, a });
      }
      return [...byIdx.values()].sort((x, y) => x.turnIdx - y.turnIdx);
    };
    // Same grouping as the LIBRA core: the opening greeting is skipped, a turn is the user's message(s)
    // with the reply that follows, a message still waiting for its reply is left out, OOC turns are dropped.
    const turnsFromChat = (chat) => {
      const msgs = Array.isArray(chat?.message) ? chat.message : [];
      const turns = [];
      let pu = [];
      let pa = [];
      const clean = (raw) => normText(stripAuxMarkup(String(raw ?? ''), { openThinkingTail: true }));
      const flush = () => {
        if (pa.length) {
          const u = pu.filter(Boolean).join('\n');
          const a = pa.filter(Boolean).join('\n');
          const ooc = /^\s*(?:\(\s*ooc\s*[:：]|ooc\s*[:：]|<ooc\b)/i.test(u);
          if ((u || a) && !ooc) turns.push({ turnIdx: turns.length + 1, u, a });
        }
        pu = [];
        pa = [];
      };
      msgs.forEach((m, i) => {
        if (!m || typeof m !== 'object') return;
        const text = clean(m.data ?? m.content ?? '');
        if (String(m.role || '') === 'user') {
          if (pa.length) flush();
          pu.push(text);
        } else {
          if (!pu.length && i === 0) return;
          pa.push(text);
        }
      });
      flush();
      return turns;
    };
    const loadTurns = async (scopeId, opts = {}) => {
      const cached = turnCache.get(scopeId);
      if (!opts.fresh && cached && now() - cached.at < TURN_CACHE_MS) return cached;
      const mode = String(settings().turnSource || 'auto');
      let turns = [];
      let source = '';
      if (mode !== 'chat') {
        const rows = await fetchAllTurns(sdk.memory, scopeId, { pageSize: 200, maxPages: 100 }).catch(() => []);
        turns = turnsFromRecords(rows);
        if (turns.length) source = 'libra';
      }
      if (!turns.length && mode !== 'libra') {
        const live = await readLiveChat();
        if (live.chat && chatMatches(live.chat, scopeId)) {
          turns = turnsFromChat(live.chat);
          if (turns.length) source = 'chat';
        }
      }
      const entry = { at: now(), source, turns };
      turnCache.set(scopeId, entry);
      return entry;
    };
    const namesFor = async (scopeId) => {
      const c = namesCache.get(scopeId);
      if (c && now() - c.at < 60000) return c.names;
      let sc = null;
      try { sc = await sdk.memory.getScope(); } catch (_) {}
      const same = sc && String(sc.scopeId || '') === scopeId;
      const characterName = same ? String(sc.characterName || '').trim() : '';
      const personaName = same ? String(sc.personaName || '').trim() : '';
      const names = { characterName, personaName, charName: characterName || '캐릭터', userName: personaName || '유저' };
      if (same) namesCache.set(scopeId, { at: now(), names });
      return names;
    };
    const turnStats = (turns, memories) => {
      if (!turns.length) return { count: 0, min: 0, max: 0, gaps: [], uncovered: 0 };
      const covered = (idx) => memories.some(m => idx >= m.start && idx <= m.end);
      const gaps = [];
      let run = null;
      for (const t of turns) {
        if (covered(t.turnIdx)) {
          if (run) { gaps.push(run); run = null; }
        } else if (run) {
          run.end = t.turnIdx;
          run.count += 1;
        } else {
          run = { start: t.turnIdx, end: t.turnIdx, count: 1 };
        }
      }
      if (run) gaps.push(run);
      return { count: turns.length, min: turns[0].turnIdx, max: turns[turns.length - 1].turnIdx, gaps, uncovered: gaps.reduce((s, g) => s + g.count, 0) };
    };
    const suggestRange = (stats, memories, chunk) => {
      if (!stats.gaps.length) return null;
      const lastEnd = memories.reduce((m, x) => Math.max(m, x.end), 0);
      const gap = stats.gaps.find(g => g.start > lastEnd) || stats.gaps[0];
      return { start: gap.start, end: Math.min(gap.end, gap.start + Math.max(1, chunk) - 1) };
    };
    const buildSource = (turns, start, end, names, cfg) => {
      const rows = turns.filter(t => t.turnIdx >= start && t.turnIdx <= end);
      const per = clamp(toInt(cfg.perTurnChars, 4000), 200, 40000, 4000);
      const text = rows.map(t => [
        `[${t.turnIdx}턴]`,
        t.u ? `${names.userName}: ${clipText(t.u, per)}` : '',
        t.a ? `${names.charName}: ${clipText(t.a, per)}` : ''
      ].filter(Boolean).join('\n')).join('\n\n');
      return { rows, text, chars: text.length };
    };

    // ── Writing a draft with the AI ──
    const generateDraft = async (scopeId, opts = {}) => {
      if (generating.has(scopeId)) return { ok: false, reason: 'busy', message: '이미 기억을 쓰는 중입니다. 끝날 때까지 기다려 주세요.' };
      const cfg = settings();
      const start = toInt(opts.start);
      const end = toInt(opts.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) {
        return { ok: false, reason: 'bad_range', message: '턴 범위를 확인하세요. 시작 턴은 1 이상이고 끝 턴보다 클 수 없습니다.' };
      }
      const revise = opts.mode === 'revise';
      const extra = normText(opts.extra);
      const baseText = normText(opts.baseText);
      if (revise && !extra) return { ok: false, reason: 'no_request', message: 'AI에게 고쳐 달라고 할 점을 적어 주세요.' };
      if (revise && !baseText) return { ok: false, reason: 'no_text', message: '고칠 기억 내용이 비어 있습니다.' };
      generating.add(scopeId);
      try {
        const [{ turns, source }, names, prompts, st] = await Promise.all([loadTurns(scopeId, { fresh: true }), namesFor(scopeId), loadPrompts(), loadState(scopeId)]);
        const src = buildSource(turns, start, end, names, cfg);
        if (!src.rows.length) return { ok: false, reason: 'no_turns', message: `${rangeLabel(start, end)}에 해당하는 대화가 없습니다.` };
        const maxChars = clamp(toInt(cfg.maxSourceChars, 60000), 2000, 400000, 60000);
        if (src.chars > maxChars) {
          return { ok: false, reason: 'too_long', message: `고른 구간의 원문이 ${fmtNum(src.chars)}자로, 한 번에 보낼 수 있는 ${fmtNum(maxChars)}자를 넘습니다. 구간을 나누거나 ⚙ 설정에서 한도를 올리세요.` };
        }
        const preset = pickPreset(prompts, opts.promptId);
        const targetId = st.memories.some(m => m.id === opts.targetId) ? String(opts.targetId) : '';
        const prev = cfg.includePrevious !== false
          ? st.memories.filter(m => m.id !== targetId && m.enabled !== false && m.text && m.end < start).sort((a, b) => b.end - a.end)[0] || null
          : null;
        const vars = { char: names.characterName, user: names.personaName, start, end, range: rangeLabel(start, end) };
        const system = fillPlaceholders(String(preset?.text || '').trim() ? preset.text : DEFAULT_PROMPT_TEXT, vars);
        const parts = [];
        if (prev) parts.push(`[바로 앞 기억 · ${rangeLabel(prev.start, prev.end)}]\n${clipText(prev.text, 6000)}`);
        parts.push(`[대화 원문 · ${rangeLabel(start, end)}]\n(이름은 메시지를 보낸 쪽입니다. ${names.charName} 쪽 메시지에는 다른 인물의 행동과 대사도 들어 있을 수 있습니다.)\n\n${src.text}`);
        if (revise) {
          parts.push(`[지금 기억]\n${baseText}`);
          parts.push(`[고칠 요청]\n${extra}`);
          parts.push('위 요청대로 [지금 기억]을 고쳐 써라. 요청과 관계없는 부분은 그대로 두고, 고친 기억 본문 전체만 답하라.');
        } else {
          if (extra) parts.push(`[추가 요청]\n${extra}`);
          parts.push(`위 대화 원문으로 ${rangeLabel(start, end)}의 기억을 써라.`);
        }
        let text = '';
        try {
          const raw = await sdk.llm.call(system, parts.join('\n\n'), {
            title: `${revise ? '손요약 고치기' : '손요약 쓰기'} · ${rangeLabel(start, end)}`,
            label: `hand-summary:${revise ? 'revise' : 'write'}`,
            lane: '손요약',
            maxTokens: clamp(toInt(cfg.maxTokens, 2000), 256, 16000, 2000),
            timeoutMs: 170000,
            stripThinkingTags: true
          });
          text = cleanAiText(textOfReply(raw));
        } catch (err) {
          return { ok: false, reason: 'llm_failed', message: `AI 호출에 실패했습니다: ${err?.message || err}` };
        }
        if (!text) return { ok: false, reason: 'empty', message: 'AI가 빈 답을 보냈습니다. 다시 시도하거나 프롬프트를 확인하세요.' };
        const draft = await withLock(scopeId, async () => {
          const cur = await loadState(scopeId);
          cur.draft = normDraft({
            id: newId('draft'), start, end, text, aiText: text,
            targetId: cur.memories.some(m => m.id === targetId) ? targetId : '',
            promptId: preset.id, promptName: preset.name, source: 'ai', extra, turnSource: source,
            createdAt: now(), updatedAt: now()
          });
          await saveState(scopeId, cur);
          return cur.draft;
        });
        return { ok: true, draft, sourceChars: src.chars, turns: src.rows.length };
      } finally {
        generating.delete(scopeId);
      }
    };
    const createBlankDraft = async (scopeId, opts = {}) => {
      const start = toInt(opts.start);
      const end = toInt(opts.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) {
        return { ok: false, reason: 'bad_range', message: '턴 범위를 확인하세요. 시작 턴은 1 이상이고 끝 턴보다 클 수 없습니다.' };
      }
      return withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const target = st.memories.find(m => m.id === opts.targetId) || null;
        st.draft = normDraft({ id: newId('draft'), start, end, text: target ? target.text : '', targetId: target ? target.id : '', source: 'manual', createdAt: now(), updatedAt: now() });
        await saveState(scopeId, st);
        return { ok: true, draft: st.draft };
      });
    };
    const updateDraft = async (scopeId, patch = {}) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      if (!st.draft || (patch.draftId && patch.draftId !== st.draft.id)) return null;
      if (patch.text !== undefined) st.draft.text = String(patch.text ?? '').replace(/\r\n?/g, '\n');
      const s = toInt(patch.start);
      const e = toInt(patch.end);
      if (Number.isFinite(s) && Number.isFinite(e) && s >= 1 && e >= s) { st.draft.start = s; st.draft.end = e; }
      if (patch.extra !== undefined) st.draft.extra = String(patch.extra || '');
      st.draft.updatedAt = now();
      await saveState(scopeId, st);
      return st.draft;
    });
    const discardDraft = async (scopeId) => withLock(scopeId, async () => {
      const st = await loadState(scopeId);
      const had = Boolean(st.draft);
      st.draft = null;
      await saveState(scopeId, st);
      return { ok: true, discarded: had };
    });
    const afterChange = async (scopeId) => {
      if (settings().autoSync === false) return { skipped: true };
      return syncLore(scopeId);
    };
    const saveDraft = async (scopeId, opts = {}) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const d = st.draft;
        if (!d) return { ok: false, reason: 'no_draft', message: '저장할 초안이 없습니다.' };
        const text = normText(opts.text !== undefined ? opts.text : d.text);
        if (!text) return { ok: false, reason: 'empty', message: '기억 내용이 비어 있습니다.' };
        const start = Number.isFinite(toInt(opts.start)) ? toInt(opts.start) : d.start;
        const end = Number.isFinite(toInt(opts.end)) ? toInt(opts.end) : d.end;
        if (start < 1 || end < start) return { ok: false, reason: 'bad_range', message: '턴 범위를 확인하세요. 시작 턴은 1 이상이고 끝 턴보다 클 수 없습니다.' };
        const target = d.targetId ? st.memories.find(m => m.id === d.targetId) || null : null;
        const overlaps = overlapsFor(st, start, end, target?.id || '');
        if (opts.replaceOverlaps && overlaps.length) {
          const drop = new Set(overlaps.map(m => m.id));
          st.memories = st.memories.filter(m => !drop.has(m.id));
          for (const id of drop) pendingOf(scopeId).delete(id);
        }
        const edited = d.source === 'ai' && normText(d.aiText) !== text;
        let memory;
        if (target) {
          Object.assign(target, { start, end, text, source: d.source, promptName: d.source === 'ai' ? d.promptName : target.promptName, edited, updatedAt: now() });
          memory = target;
          pendingOf(scopeId).delete(target.id);
        } else {
          memory = normMemory({ id: newId('mem'), start, end, text, source: d.source, promptName: d.source === 'ai' ? d.promptName : '', edited, enabled: true, createdAt: now(), updatedAt: now() });
          st.memories.push(memory);
        }
        st.draft = null;
        await saveState(scopeId, st);
        return { ok: true, memory: { ...memory }, replaced: opts.replaceOverlaps ? overlaps.length : 0, overlaps: opts.replaceOverlaps ? 0 : overlaps.length, rewrote: Boolean(target) };
      });
      if (res.ok) res.lore = await afterChange(scopeId);
      return res;
    };

    // ── Saved memories ──
    const pendingOf = (scopeId) => {
      if (!pendingEdits.has(scopeId)) pendingEdits.set(scopeId, new Map());
      return pendingEdits.get(scopeId);
    };
    const updateMemory = async (scopeId, id, patch = {}) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const m = st.memories.find(x => x.id === id);
        if (!m) return { ok: false, reason: 'missing', message: '그 기억을 찾지 못했습니다.' };
        const text = patch.text !== undefined ? normText(patch.text) : m.text;
        if (!text) return { ok: false, reason: 'empty', message: '기억 내용이 비어 있습니다. 지우려면 삭제를 누르세요.' };
        const start = Number.isFinite(toInt(patch.start)) ? toInt(patch.start) : m.start;
        const end = Number.isFinite(toInt(patch.end)) ? toInt(patch.end) : m.end;
        if (start < 1 || end < start) return { ok: false, reason: 'bad_range', message: '턴 범위를 확인하세요. 시작 턴은 1 이상이고 끝 턴보다 클 수 없습니다.' };
        const changed = text !== m.text || start !== m.start || end !== m.end;
        if (changed) {
          if (text !== m.text) m.edited = true;
          Object.assign(m, { start, end, text, updatedAt: now() });
          await saveState(scopeId, st);
        }
        pendingOf(scopeId).delete(id);
        return { ok: true, changed, memory: { ...m }, overlaps: overlapsFor(st, start, end, id).length };
      });
      if (res.ok && res.changed) res.lore = await afterChange(scopeId);
      return res;
    };
    const setMemoryEnabled = async (scopeId, id, enabled) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const m = st.memories.find(x => x.id === id);
        if (!m) return { ok: false, reason: 'missing' };
        m.enabled = Boolean(enabled);
        m.updatedAt = now();
        await saveState(scopeId, st);
        return { ok: true, enabled: m.enabled };
      });
      if (res.ok) res.lore = await afterChange(scopeId);
      return res;
    };
    const deleteMemory = async (scopeId, id) => {
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        const before = st.memories.length;
        st.memories = st.memories.filter(m => m.id !== id);
        if (st.memories.length === before) return { ok: false, reason: 'missing' };
        if (st.draft?.targetId === id) st.draft.targetId = '';
        pendingOf(scopeId).delete(id);
        await saveState(scopeId, st);
        return { ok: true };
      });
      if (res.ok) res.lore = await afterChange(scopeId);
      return res;
    };
    const clearAll = async (scopeId) => {
      const lore = await syncLore(scopeId, { remove: true });
      await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        st.memories = [];
        st.draft = null;
        await saveState(scopeId, st);
      });
      pendingEdits.delete(scopeId);
      return { ok: true, lore };
    };

    // ── Chat lorebook (chat.localLore) ──
    const isOurLore = (e) => String(e?.id || '').startsWith(LORE_ID_PREFIX);
    const loreHeader = (cfg, m) => {
      const label = String(cfg.loreLabel ?? '지난 이야기').replace(/[[\]\n]/g, ' ').trim();
      return label ? `[${label} · ${rangeLabel(m.start, m.end)}]` : '';
    };
    const buildLoreEntries = (memories, cfg = settings()) => {
      const list = sortMems(memories).filter(m => m.enabled !== false && m.text);
      if (!list.length) return [];
      const base = clamp(toInt(cfg.loreInsertOrder, 100), -10000, 10000, 100);
      const body = (m) => {
        const h = loreHeader(cfg, m);
        return h ? `${h}\n${m.text}` : m.text;
      };
      const entry = (id, comment, content, order) => ({
        key: '', secondkey: '', comment, content, mode: 'normal', insertorder: order,
        alwaysActive: true, selective: false, useRegex: false, extentions: { risu_case_sensitive: false }, id
      });
      if (String(cfg.loreLayout || 'each') === 'combined') {
        const span = rangeLabel(list[0].start, list.reduce((mx, m) => Math.max(mx, m.end), 0));
        return [entry(`${LORE_ID_PREFIX}all`, `📝 손요약 · ${span} (기억 ${list.length}개)`, list.map(body).join('\n\n'), base)];
      }
      return list.map((m, i) => entry(`${LORE_ID_PREFIX}${m.id}`, `📝 손요약 · ${rangeLabel(m.start, m.end)}`, body(m), base + i));
    };
    const contentHash = (s) => fnv1a32(String(s ?? '')).toString(36);
    const entriesSig = (list) => fnv1a32(JSON.stringify((list || []).map(e => [String(e?.id || ''), String(e?.comment || ''), String(e?.content ?? ''), Number(e?.insertorder) || 0, e?.alwaysActive === true]))).toString(36);
    const stripLoreHeader = (content) => {
      const lines = String(content ?? '').replace(/\r\n?/g, '\n').split('\n');
      if (/^\[[^\]\n]*\d+(?:~\d+)?턴\]\s*$/.test(lines[0] || '')) lines.shift();
      return normText(lines.join('\n'));
    };
    const syncLore = async (scopeId, opts = {}) => withLock(`lore:${scopeId}`, async () => {
      const st = await loadState(scopeId);
      const entries = opts.remove ? [] : buildLoreEntries(st.memories);
      const fail = async (reason, message) => {
        st.lore = { ...st.lore, lastError: message, lastErrorAt: now() };
        await saveState(scopeId, st);
        return { ok: false, reason, message };
      };
      const live = await readLiveChat();
      if (!live.api || typeof live.api.setChatToIndex !== 'function') return fail('no_api', '이 RisuAI에서는 플러그인이 채팅 로어북을 고칠 수 없습니다(setChatToIndex 없음). RisuAI를 최신 버전으로 올려 주세요.');
      if (!live.chat) return fail('no_chat', '지금 열린 채팅을 읽지 못했습니다.');
      if (!chatMatches(live.chat, scopeId)) return fail('chat_changed', '지금 열린 채팅이 이 기억의 채팅과 다릅니다. 그 채팅을 연 뒤 다시 반영하세요.');
      if (!String(live.chat.id || '').trim()) {
        const sc = await sdk.memory.getScope().catch(() => null);
        if (sc?.scopeId && String(sc.scopeId) !== scopeId) return fail('chat_changed', '지금 열린 채팅이 이 기억의 채팅과 다릅니다. 그 채팅을 연 뒤 다시 반영하세요.');
      }
      if (live.chat.isStreaming) return fail('streaming', 'AI가 응답을 쓰는 동안에는 로어북을 고치지 않습니다. 응답이 끝난 뒤 다시 반영하세요.');
      const lore = Array.isArray(live.chat.localLore) ? live.chat.localLore : [];
      const before = lore.filter(isOurLore);
      if (entriesSig(before) !== entriesSig(entries)) {
        // Ours are swapped in place (where the first one sat) and everything else in the lorebook is kept as it is.
        const next = deepCopy(live.chat);
        const others = lore.filter(e => !isOurLore(e));
        const firstOurs = lore.findIndex(isOurLore);
        const at = firstOurs < 0 ? others.length : lore.slice(0, firstOurs).filter(e => !isOurLore(e)).length;
        next.localLore = [...deepCopy(others.slice(0, at)), ...deepCopy(entries), ...deepCopy(others.slice(at))];
        try {
          await live.api.setChatToIndex(live.ci, live.chi, next);
        } catch (err) {
          return fail('write_failed', `로어북 저장에 실패했습니다: ${err?.message || err}`);
        }
        // RisuAI drops the write without an error when DB writes are not allowed, so read it back.
        const check = await readLiveChat();
        const got = (Array.isArray(check.chat?.localLore) ? check.chat.localLore : []).filter(isOurLore);
        if (entriesSig(got) !== entriesSig(entries)) {
          return fail('not_saved', 'RisuAI가 로어북 저장을 받아들이지 않았습니다. 플러그인의 DB 쓰기 권한을 허용했는지 확인하세요.');
        }
      }
      st.lore = {
        syncedAt: now(),
        sig: entriesSig(entries),
        count: entries.length,
        written: Object.fromEntries(entries.map(e => [e.id, contentHash(e.content)])),
        lastError: '',
        lastErrorAt: 0
      };
      await saveState(scopeId, st);
      loreCache.delete(scopeId);
      return { ok: true, count: entries.length, removed: before.length, unchanged: entriesSig(before) === entriesSig(entries) };
    });
    const removeLore = (scopeId) => syncLore(scopeId, { remove: true });
    const readLoreBudget = async (live) => {
      const key = String(live?.ci ?? 0);
      if (budgetCache.value && budgetCache.key === key && now() - budgetCache.at < BUDGET_CACHE_MS) return budgetCache.value;
      const api = live?.api;
      let charBudget = 0;
      let dbBudget = 0;
      try {
        if (typeof api?.getCharacterFromIndex === 'function') {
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
      const expected = buildLoreEntries(st.memories);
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
        alwaysOff: 0,
        edited: [],
        deleted: 0,
        estTokens: estTokens(expected.map(e => e.content).join('\n\n')),
        budget: null
      };
      if (live.chat && info.chatMatches) {
        const ours = (Array.isArray(live.chat.localLore) ? live.chat.localLore : []).filter(isOurLore);
        info.present = ours.length;
        info.alwaysOff = ours.filter(e => e.alwaysActive !== true).length;
        info.inSync = entriesSig(ours) === entriesSig(expected);
        const written = st.lore.written || {};
        const byId = new Map(ours.map(e => [String(e.id), e]));
        for (const [entryId, hash] of Object.entries(written)) {
          const got = byId.get(entryId);
          if (!got) { info.deleted += 1; continue; }
          if (contentHash(got.content) !== hash) {
            const memId = entryId.slice(LORE_ID_PREFIX.length);
            info.edited.push({ entryId, memId: st.memories.some(m => m.id === memId) ? memId : '', content: String(got.content ?? '') });
          }
        }
      }
      if (live.chat) info.budget = await readLoreBudget(live).catch(() => null);
      loreCache.set(scopeId, { at: now(), info });
      return info;
    };
    // Lorebook entries edited by hand in RisuAI are taken back into the memories they came from.
    const importLoreEdits = async (scopeId) => {
      const info = await inspectLore(scopeId, { fresh: true });
      const usable = info.edited.filter(e => e.memId);
      if (!usable.length) return { ok: false, reason: 'nothing', message: info.edited.length ? '모든 기억을 한 항목으로 넣는 방식에서는 가져올 수 없습니다. 기억마다 항목 하나로 바꾼 뒤 다시 반영하세요.' : 'RisuAI 로어북에서 직접 고친 손요약 항목이 없습니다.' };
      const res = await withLock(scopeId, async () => {
        const st = await loadState(scopeId);
        let n = 0;
        for (const e of usable) {
          const m = st.memories.find(x => x.id === e.memId);
          const text = stripLoreHeader(e.content);
          if (!m || !text) continue;
          if (text !== m.text) { m.text = text; m.edited = true; m.updatedAt = now(); }
          pendingOf(scopeId).delete(m.id);
          n += 1;
        }
        await saveState(scopeId, st);
        return { ok: true, imported: n };
      });
      res.lore = await syncLore(scopeId);
      return res;
    };

    // ── App ──
    const sourceLabel = (src) => (src === 'libra' ? 'LIBRA 장기기억' : (src === 'chat' ? '채팅 원문' : '읽은 곳 없음'));
    const rangeInputs = (prefix, start, end, extraAttrs = '') => `<span class="hs-range">
        <input class="ext-app-input" type="number" min="1" step="1" inputmode="numeric" name="${prefix}start" value="${esc(start)}" aria-label="시작 턴"${extraAttrs}>
        ~
        <input class="ext-app-input" type="number" min="1" step="1" inputmode="numeric" name="${prefix}end" value="${esc(end)}" aria-label="끝 턴"${extraAttrs}>
        턴</span>`;
    const promptOptions = (prompts, selectedId) => prompts.presets.map(p => `<option value="${esc(p.id)}"${p.id === selectedId ? ' selected' : ''}>${p.id === prompts.activeId ? '⭐ ' : ''}${esc(p.name)}</option>`).join('');
    const sourceTurnsHtml = (rows, names) => rows.map(t => `<div class="hs-turn"><b>${t.turnIdx}턴</b>\n${t.u ? `${esc(names.userName)}: ${esc(clipText(t.u, 6000))}\n` : ''}${t.a ? `${esc(names.charName)}: ${esc(clipText(t.a, 6000))}` : ''}</div>`).join('');
    const sourceDetails = (rows, names, label) => (rows.length
      ? `<details class="hs-src"><summary>${esc(label)}</summary><div class="hs-src-body">${sourceTurnsHtml(rows, names)}</div></details>`
      : '<p class="hs-note">이 구간에 해당하는 대화를 찾지 못했습니다.</p>');

    const draftCardHtml = (st, d, turns, names, prompts) => {
      const target = d.targetId ? st.memories.find(m => m.id === d.targetId) || null : null;
      const overlaps = overlapsFor(st, d.start, d.end, target?.id || '');
      const rows = turns.filter(t => t.turnIdx >= d.start && t.turnIdx <= d.end);
      const overlapList = overlaps.map(m => rangeLabel(m.start, m.end)).join(', ');
      return `<div class="ext-app-card hs-draft" data-ext-form="hs-draft">
        <div class="hs-head">
          <div>
            <div class="hs-title">📝 초안 · ${esc(rangeLabel(d.start, d.end))}</div>
            <div class="hs-meta">${target ? `${esc(rangeLabel(target.start, target.end))} 기억을 다시 쓴 초안` : '새 기억'} · ${d.source === 'ai' ? `AI 작성 (${esc(d.promptName || '프롬프트')})` : '직접 작성'} · ${esc(fmtDate(d.updatedAt))}</div>
          </div>
          <span class="hs-chip is-accent">저장 전</span>
        </div>
        ${overlaps.length ? `<div class="hs-warn">이 구간은 저장한 기억(${esc(overlapList)})과 겹칩니다. 따로 저장해도 되고, 겹치는 기억을 지우고 이 초안으로 바꿀 수도 있습니다.</div>` : ''}
        <div class="hs-row"><span class="hs-meta">범위</span>${rangeInputs('f_d', d.start, d.end)}</div>
        <label class="hs-field">기억 내용
          <textarea class="hs-area is-body" name="f_text" data-ext-change="hs-draft-edit" data-draft-id="${esc(d.id)}" placeholder="이 구간의 기억을 평서문으로 적으세요.">${esc(d.text)}</textarea>
        </label>
        <div class="hs-meta">${fmtNum(d.text.length)}자 · 약 ${fmtNum(estTokens(d.text))}토큰 · 고친 내용은 칸을 벗어나면 초안에 남습니다.</div>
        <label class="hs-field">AI에게 고쳐 달라고 할 점 (선택)
          <textarea class="hs-area is-small" name="f_extra" placeholder="예: 에리스가 열쇠를 숨긴 이유를 더 자세히 써 줘 / 전투 장면은 한 문장으로 줄여 줘">${esc(d.extra)}</textarea>
        </label>
        <label class="hs-field">프롬프트 <select class="ext-app-select" name="f_dprompt">${promptOptions(prompts, d.promptId || prompts.activeId)}</select></label>
        <div class="hs-row hs-gap">
          <button type="button" class="ext-app-btn primary" data-ext-action="hs-draft-save">💾 ${target ? '이 기억 바꾸기' : '기억으로 저장'}</button>
          ${overlaps.length ? `<button type="button" class="ext-app-btn" data-ext-action="hs-draft-save" data-replace="1" data-ext-confirm="겹치는 기억 ${overlaps.length}개(${esc(overlapList)})를 지우고 이 초안으로 바꿉니다. 지운 기억은 되돌릴 수 없습니다." data-ext-confirm-label="바꾸기">♻ 겹치는 기억 대신 저장</button>` : ''}
          <button type="button" class="ext-app-btn" data-ext-action="hs-draft-revise" title="지금 칸의 내용을 위에 적은 요청대로 AI가 고쳐 씁니다">✏️ 요청대로 고치기</button>
          <button type="button" class="ext-app-btn" data-ext-action="hs-draft-regen" data-ext-confirm="지금 초안을 버리고, 이 구간을 AI가 처음부터 다시 씁니다." data-ext-confirm-label="다시 쓰기">🔄 처음부터 다시 쓰기</button>
          <button type="button" class="ext-app-btn danger" data-ext-action="hs-draft-discard" data-ext-confirm="이 초안을 버립니다. 저장한 기억은 그대로 남습니다." data-ext-confirm-label="버리기">버리기</button>
        </div>
        ${sourceDetails(rows, names, `원문과 맞춰 보기 (${rows.length}턴)`)}
      </div>`;
    };

    const memoryCardHtml = (scopeId, m) => {
      const pend = pendingOf(scopeId).get(m.id) || null;
      const view = pend ? { ...m, ...pend } : m;
      const confirmDelete = `${rangeLabel(m.start, m.end)} 기억을 지웁니다.${settings().autoSync === false ? '' : ' 채팅 로어북에서도 빠집니다.'} 되돌릴 수 없습니다.`;
      return `<div class="ext-app-card hs-mem${m.enabled ? '' : ' is-off'}" data-ext-form="hs-mem">
        <div class="hs-head">
          <div>
            <div class="hs-title">${esc(rangeLabel(m.start, m.end))}</div>
            <div class="hs-meta">${m.source === 'ai' ? `AI 작성${m.promptName ? ` (${esc(m.promptName)})` : ''}` : '직접 작성'}${m.edited ? ' · 손으로 고침' : ''} · ${esc(fmtDate(m.updatedAt))}</div>
          </div>
          <label class="hs-toggle"><input type="checkbox" data-ext-change="hs-mem-toggle" data-id="${esc(m.id)}"${m.enabled ? ' checked' : ''}> 로어북에 넣기</label>
        </div>
        ${pend ? '<div class="hs-warn">저장하지 않은 변경이 있습니다. 💾 저장을 눌러야 기억과 로어북에 들어갑니다.</div>' : ''}
        <div class="hs-row"><span class="hs-meta">범위</span>${rangeInputs('f_', view.start, view.end, ` data-ext-change="hs-mem-pending" data-id="${esc(m.id)}"`)}</div>
        <textarea class="hs-area is-body hs-gap" name="f_text" data-ext-change="hs-mem-pending" data-id="${esc(m.id)}">${esc(view.text)}</textarea>
        <div class="hs-meta">${fmtNum(String(view.text).length)}자 · 약 ${fmtNum(estTokens(view.text))}토큰</div>
        <label class="hs-field">다시 쓸 때 AI에게 덧붙일 요청 (선택)
          <textarea class="hs-area is-small" name="f_extra" placeholder="예: 두 사람의 관계 변화를 중심으로"></textarea>
        </label>
        <div class="hs-row hs-gap">
          <button type="button" class="ext-app-btn primary" data-ext-action="hs-mem-save" data-id="${esc(m.id)}">💾 저장</button>
          ${pend ? `<button type="button" class="ext-app-btn" data-ext-action="hs-mem-revert" data-id="${esc(m.id)}">되돌리기</button>` : ''}
          <button type="button" class="ext-app-btn" data-ext-action="hs-mem-rewrite" data-id="${esc(m.id)}" title="위 범위의 대화를 AI가 다시 읽고 이 기억을 새로 씁니다. 저장하기 전에 초안으로 먼저 보여 줍니다.">🔄 이 범위로 다시 쓰기</button>
          <button type="button" class="ext-app-btn" data-ext-action="hs-mem-edit-draft" data-id="${esc(m.id)}" title="이 기억을 초안으로 옮겨 AI에게 고쳐 달라고 할 수 있습니다">✏️ AI에게 고쳐 달라기</button>
          <button type="button" class="ext-app-btn danger" data-ext-action="hs-mem-delete" data-id="${esc(m.id)}" data-ext-confirm="${esc(confirmDelete)}" data-ext-confirm-label="지우기">삭제</button>
        </div>
      </div>`;
    };

    const loreStatus = (st, lore) => {
      if (!lore) return { text: '확인 못 함', sub: '' };
      if (!st.memories.length && !lore.present) return { text: '비어 있음', sub: '저장한 기억이 없습니다' };
      if (!lore.chatMatches) return { text: '다른 채팅', sub: '지금 열린 채팅이 다릅니다' };
      if (lore.inSync) return { text: `반영됨 ✓`, sub: `항목 ${lore.present}개 · 항상 활성` };
      return { text: '반영 필요', sub: lore.present ? `로어북 항목 ${lore.present}개가 기억과 다릅니다` : '아직 로어북에 넣지 않았습니다' };
    };

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA 손요약',
      subtitle: '고른 턴을 내 프롬프트로 기억해 두고, 채팅 로어북에 항상 활성으로 넣습니다',
      settingsPage: true,
      icon: '📝',
      accent: '#f0a372',
      order: 57,
      getBadge: async (ctx = {}) => {
        const st = await loadState(await resolveScope(ctx));
        if (st.draft) return '초안 있음';
        return st.memories.length ? `기억 ${st.memories.length}` : '대기';
      },
      render: async (ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        const cfg = settings();
        const [st, prompts, turnInfo, names] = await Promise.all([loadState(scopeId), loadPrompts(), loadTurns(scopeId), namesFor(scopeId)]);
        const lore = await inspectLore(scopeId).catch(() => null);
        const turns = turnInfo.turns;
        const stats = turnStats(turns, st.memories);
        const chunk = clamp(toInt(cfg.chunkTurns, 20), 1, 500, 20);
        const sugg = suggestRange(stats, st.memories, chunk);
        const memo = formMemo.get(scopeId) || {};
        const startVal = memo.start ?? sugg?.start ?? (stats.count ? stats.min : 1);
        const endVal = memo.end ?? sugg?.end ?? (stats.count ? Math.min(stats.max, startVal + chunk - 1) : 1);
        const formPrompt = prompts.presets.some(p => p.id === memo.promptId) ? memo.promptId : prompts.activeId;
        const d = st.draft;
        const busy = generating.has(scopeId);
        // Drop "unsaved" marks that already match what is stored.
        for (const [id, p] of pendingOf(scopeId)) {
          const m = st.memories.find(x => x.id === id);
          if (!m || (normText(p.text) === m.text && Number(p.start) === m.start && Number(p.end) === m.end)) pendingOf(scopeId).delete(id);
        }
        const ls = loreStatus(st, lore);
        const coveredLabel = st.memories.length
          ? `${rangeLabel(st.memories[0].start, st.memories.reduce((mx, m) => Math.max(mx, m.end), 0))} 사이`
          : '아직 없음';
        const gapLabel = stats.gaps.slice(0, 3).map(g => rangeLabel(g.start, g.end)).join(', ') + (stats.gaps.length > 3 ? ' …' : '');

        const statusHtml = `<div class="ext-app-card"><div class="hs-kpis">
            <div class="hs-kpi"><span>읽을 수 있는 대화</span><b>${stats.count ? esc(rangeLabel(stats.min, stats.max)) : '없음'}</b><span>${esc(sourceLabel(turnInfo.source))}${stats.count ? ` · ${fmtNum(stats.count)}턴` : ''}</span></div>
            <div class="hs-kpi"><span>저장한 기억</span><b>${st.memories.length}개</b><span>${esc(coveredLabel)}</span></div>
            <div class="hs-kpi"><span>기억이 없는 턴</span><b>${fmtNum(stats.uncovered)}턴</b><span>${esc(gapLabel || '모두 기억했습니다')}</span></div>
            <div class="hs-kpi"><span>채팅 로어북</span><b>${esc(ls.text)}</b><span>${esc(ls.sub)}</span></div>
          </div>
          ${st.lore.lastError ? `<div class="hs-warn is-bad">로어북 반영 실패 (${esc(fmtDate(st.lore.lastErrorAt))}): ${esc(st.lore.lastError)}</div>` : ''}
        </div>`;

        const chips = [];
        if (sugg) chips.push(`<button type="button" class="ext-app-btn" data-ext-action="hs-range-pick" data-start="${sugg.start}" data-end="${sugg.end}">다음 구간 ${esc(rangeLabel(sugg.start, sugg.end))}</button>`);
        if (stats.count) {
          const recentStart = Math.max(stats.min, stats.max - chunk + 1);
          chips.push(`<button type="button" class="ext-app-btn" data-ext-action="hs-range-pick" data-start="${recentStart}" data-end="${stats.max}">최근 ${esc(rangeLabel(recentStart, stats.max))}</button>`);
        }
        const draftConfirm = d ? ` data-ext-confirm="작성 중인 초안(${esc(rangeLabel(d.start, d.end))})을 새 결과로 바꿉니다." data-ext-confirm-label="바꾸기"` : '';
        const rangeHtml = `<div class="ext-app-card" data-ext-form="hs-range">
            <h4>🖐 턴 구간을 골라 기억 쓰기</h4>
            ${stats.count ? '' : '<div class="hs-warn">아직 읽을 대화가 없습니다. LIBRA 장기기억이 켜져 있는지, 채팅이 한 턴 이상 이어졌는지 확인하세요. ⚙ 설정에서 채팅 원문을 읽게 할 수도 있습니다.</div>'}
            <div class="hs-row">${rangeInputs('f_', startVal, endVal)}${chips.join('')}</div>
            <label class="hs-field">프롬프트 <select class="ext-app-select" name="f_prompt">${promptOptions(prompts, formPrompt)}</select></label>
            <label class="hs-field">이번에만 덧붙일 요청 (선택)
              <textarea class="hs-area is-small" name="f_extra" placeholder="예: 대화로 드러난 비밀은 빠짐없이, 전투는 짧게">${esc(memo.extra || '')}</textarea>
            </label>
            <div class="hs-row hs-gap">
              <button type="button" class="ext-app-btn primary" data-ext-action="hs-generate"${draftConfirm}>${busy ? '✍️ 쓰는 중…' : '🤖 AI로 기억 쓰기'}</button>
              <button type="button" class="ext-app-btn" data-ext-action="hs-blank"${draftConfirm}>✋ 직접 쓰기</button>
              <button type="button" class="ext-app-btn" data-ext-action="hs-preview">👁 원문 보기</button>
            </div>
            <p class="hs-note">고른 구간의 대화와 프롬프트를 LIBRA AI 연결로 보냅니다(허브 → AI 연결 → 작업별 담당 모델의 '손요약'). 답은 바로 저장하지 않고 초안으로 먼저 보여 줍니다.</p>
          </div>`;

        const pv = previewRanges.get(scopeId);
        let previewHtml = '';
        if (pv) {
          const src = buildSource(turns, pv.start, pv.end, names, cfg);
          previewHtml = `<div class="ext-app-card">
              <div class="hs-head"><h4 style="margin:0">👁 원문 · ${esc(rangeLabel(pv.start, pv.end))} <span class="ext-app-sub">${src.rows.length}턴 · AI에게 보낼 분량 ${fmtNum(src.chars)}자</span></h4>
                <button type="button" class="ext-app-btn" data-ext-action="hs-preview-close">닫기</button></div>
              ${src.rows.length ? `<div class="hs-src-body" data-ext-scroll="hs-preview">${sourceTurnsHtml(src.rows, names)}</div>` : '<p class="hs-note">이 구간에 해당하는 대화가 없습니다.</p>'}
            </div>`;
        }
        const writeHtml = `<style>${HS_CSS}</style><div class="hs-wrap">${statusHtml}${rangeHtml}${d && !d.targetId ? draftCardHtml(st, d, turns, names, prompts) : ''}${previewHtml}</div>`;

        const loreNeedsSync = lore && lore.chatMatches && !lore.inSync && (st.memories.length || lore.present);
        const memHtml = `<style>${HS_CSS}</style><div class="hs-wrap">
            ${loreNeedsSync ? '<div class="hs-warn">채팅 로어북이 저장한 기억과 다릅니다. 위쪽 📤 로어북에 반영을 누르면 맞춥니다.</div>' : ''}
            ${st.memories.length ? '' : '<div class="ext-app-card">아직 저장한 기억이 없습니다. ✍️ 쓰기 탭에서 턴 구간을 골라 만들어 보세요.</div>'}
            ${d && d.targetId && !st.memories.some(m => m.id === d.targetId) ? draftCardHtml(st, d, turns, names, prompts) : ''}
            ${st.memories.map(m => `${d && d.targetId === m.id ? draftCardHtml(st, d, turns, names, prompts) : ''}${memoryCardHtml(scopeId, m)}`).join('')}
          </div>`;

        const expected = buildLoreEntries(st.memories, cfg);
        const layoutLabel = String(cfg.loreLayout || 'each') === 'combined' ? '모든 기억을 항목 하나로' : '기억마다 항목 하나';
        const budget = lore?.budget;
        const budgetLine = budget?.tokens
          ? `${fmtNum(budget.tokens)}토큰 (${budget.from === 'character' ? '이 캐릭터 설정' : 'RisuAI 전체 설정'})`
          : '확인하지 못했습니다';
        const loreWarns = [];
        if (lore && !lore.canWrite) loreWarns.push('<div class="hs-warn is-bad">이 RisuAI에서는 플러그인이 채팅 로어북을 고칠 수 없습니다. RisuAI를 최신 버전으로 올려 주세요.</div>');
        if (lore && !lore.chatMatches) loreWarns.push('<div class="hs-warn is-bad">지금 RisuAI에 열린 채팅이 이 기억의 채팅과 다릅니다. 이 기억의 채팅을 연 뒤 반영하세요.</div>');
        if (lore?.streaming) loreWarns.push('<div class="hs-warn">AI가 응답을 쓰는 중입니다. 끝난 뒤 반영하세요.</div>');
        if (lore?.edited.length) loreWarns.push(`<div class="hs-warn">RisuAI 로어북에서 직접 고친 손요약 항목이 ${lore.edited.length}개 있습니다. 반영하면 여기 기억으로 덮어씁니다. 고친 내용을 살리려면 먼저 ⤵ 가져오기를 누르세요.</div>`);
        if (lore?.deleted && st.memories.length) loreWarns.push(`<div class="hs-warn">RisuAI 로어북에서 지운 손요약 항목이 ${lore.deleted}개 있습니다. 반영하면 다시 넣습니다. 빼 두려면 기억의 '로어북에 넣기'를 끄세요.</div>`);
        if (lore?.alwaysOff) loreWarns.push(`<div class="hs-warn">항상 활성이 꺼진 손요약 항목이 ${lore.alwaysOff}개 있습니다. 반영하면 다시 켭니다.</div>`);
        if (budget?.tokens && lore?.estTokens > budget.tokens) loreWarns.push(`<div class="hs-warn is-bad">손요약 분량(약 ${fmtNum(lore.estTokens)}토큰)이 RisuAI 로어북 토큰 예산(${fmtNum(budget.tokens)}토큰)보다 큽니다. 예산을 넘는 항목은 항상 활성이어도 빠집니다. RisuAI 로어북 설정에서 토큰 예산을 올리세요.</div>`);
        if (lore?.inSync && st.memories.length && !loreWarns.length) loreWarns.push('<div class="hs-warn is-ok">채팅 로어북이 저장한 기억과 같습니다. 모든 항목이 항상 활성입니다.</div>');
        const loreHtml = `<style>${HS_CSS}</style><div class="hs-wrap">
            <div class="ext-app-card">
              <h4>📖 이 채팅의 로어북</h4>
              <div class="ext-app-row"><span>넣는 방식</span><span>${esc(layoutLabel)} · 항상 활성</span></div>
              <div class="ext-app-row"><span>넣을 항목</span><span>${expected.length}개 (기억 ${st.memories.filter(m => m.enabled).length}/${st.memories.length}개)</span></div>
              <div class="ext-app-row"><span>지금 로어북에 있는 손요약 항목</span><span>${lore ? `${lore.present}개` : '읽지 못함'}</span></div>
              <div class="ext-app-row"><span>마지막 반영</span><span>${st.lore.syncedAt ? esc(fmtDate(st.lore.syncedAt)) : '아직 없음'}</span></div>
              <div class="ext-app-row"><span>예상 분량</span><span>약 ${fmtNum(lore?.estTokens || 0)}토큰</span></div>
              <div class="ext-app-row"><span>RisuAI 로어북 토큰 예산</span><span>${esc(budgetLine)}</span></div>
              ${loreWarns.join('')}
              <div class="hs-row hs-gap">
                <button type="button" class="ext-app-btn primary" data-ext-action="hs-lore-sync">📤 지금 반영</button>
                ${lore?.edited.length ? '<button type="button" class="ext-app-btn" data-ext-action="hs-lore-import">⤵ 로어북에서 고친 내용 가져오기</button>' : ''}
                ${lore?.present ? '<button type="button" class="ext-app-btn" data-ext-action="hs-lore-remove" data-ext-confirm="채팅 로어북에서 손요약 항목을 모두 뺍니다. 저장한 기억은 그대로 남고, 다시 반영하면 돌아옵니다." data-ext-confirm-label="빼기">🧹 로어북에서 빼기</button>' : ''}
              </div>
              <p class="hs-note">손요약 항목은 이 확장이 관리합니다. 내용은 📚 기억 탭에서 고치세요. 로어북의 다른 항목은 건드리지 않습니다.</p>
            </div>
            <div class="ext-app-card">
              <h4>넣을 내용 미리보기</h4>
              ${expected.length ? expected.map(e => `<div class="hs-entry"><div class="hs-meta">${esc(e.comment)} · 배치 순서 ${e.insertorder} · 항상 활성</div><pre class="hs-pre">${esc(e.content)}</pre></div>`).join('') : '<p class="hs-note">로어북에 넣을 기억이 없습니다.</p>'}
            </div>
            <div class="ext-app-card">
              <h4>정리</h4>
              <div class="hs-row">
                <button type="button" class="ext-app-btn danger" data-ext-action="hs-clear-all" data-ext-confirm="이 채팅의 손요약 기억과 초안을 모두 지우고, 채팅 로어북의 손요약 항목도 뺍니다. 되돌릴 수 없습니다." data-ext-confirm-label="모두 지우기">🗑 이 채팅의 손요약 모두 지우기</button>
              </div>
            </div>
          </div>`;

        const editId = prompts.presets.some(p => p.id === editingPromptId) ? editingPromptId : prompts.activeId;
        const ep = pickPreset(prompts, editId);
        const promptHtml = `<style>${HS_CSS}</style><div class="hs-wrap">
            <div class="ext-app-card" data-ext-form="hs-prompt">
              <h4>🧾 손요약 프롬프트</h4>
              <div class="hs-row">
                <select class="ext-app-select" name="f_pid" data-ext-change="hs-prompt-pick" style="max-width:320px" aria-label="고칠 프롬프트">${promptOptions(prompts, ep.id)}</select>
                <button type="button" class="ext-app-btn" data-ext-action="hs-prompt-new">＋ 새 프롬프트</button>
                <button type="button" class="ext-app-btn" data-ext-action="hs-prompt-dup" data-pid="${esc(ep.id)}">📄 복제</button>
              </div>
              <label class="hs-field">이름 <input class="ext-app-input" name="f_pname" value="${esc(ep.name)}"></label>
              <label class="hs-field">AI에게 보낼 지시
                <textarea class="hs-area is-prompt" name="f_ptext">${esc(ep.text)}</textarea>
              </label>
              <p class="hs-note">이 지시 뒤에 고른 구간의 대화 원문(턴 번호와 보낸 쪽 이름)이 붙고, 켜 두었다면 바로 앞 기억도 함께 갑니다. 답의 형식은 정하지 않습니다. 지시대로 쓴 글이 그대로 초안이 됩니다.<br>
              쓸 수 있는 자리 표시: <code>{{char}}</code> 캐릭터 이름 · <code>{{user}}</code> 내 페르소나 이름 · <code>{{start}}</code> <code>{{end}}</code> 시작·끝 턴 · <code>{{range}}</code> "21~40턴"</p>
              <div class="hs-row hs-gap">
                <button type="button" class="ext-app-btn primary" data-ext-action="hs-prompt-save" data-pid="${esc(ep.id)}">💾 저장</button>
                ${ep.id === prompts.activeId ? '<span class="hs-chip is-accent">⭐ 기본으로 쓰는 중</span>' : `<button type="button" class="ext-app-btn" data-ext-action="hs-prompt-activate" data-pid="${esc(ep.id)}">⭐ 기본으로 쓰기</button>`}
                ${ep.id === DEFAULT_PROMPT_ID
                  ? '<button type="button" class="ext-app-btn" data-ext-action="hs-prompt-reset" data-ext-confirm="기본 손요약 프롬프트를 처음 문구로 되돌립니다." data-ext-confirm-label="되돌리기">↺ 처음 문구로 되돌리기</button>'
                  : `<button type="button" class="ext-app-btn danger" data-ext-action="hs-prompt-delete" data-pid="${esc(ep.id)}" data-ext-confirm="프롬프트 '${esc(ep.name)}'을(를) 지웁니다." data-ext-confirm-label="지우기">삭제</button>`}
              </div>
            </div>
          </div>`;

        return {
          headerBadges: [
            names.characterName,
            `기억 ${st.memories.length}개`,
            stats.count ? `턴 ${rangeLabel(stats.min, stats.max)}` : '읽을 대화 없음',
            busy ? '✍️ 쓰는 중…' : ''
          ].filter(Boolean),
          headerActions: (st.memories.length || lore?.present)
            ? [{ action: 'hs-lore-sync', label: '📤 로어북에 반영', primary: Boolean(loreNeedsSync) }]
            : [],
          tabs: [
            { id: 'write', label: d && !d.targetId ? '✍️ 쓰기 · 초안' : '✍️ 쓰기', html: writeHtml },
            { id: 'memories', label: `📚 기억 ${st.memories.length}`, html: memHtml },
            { id: 'lore', label: '📖 로어북', html: loreHtml },
            { id: 'prompt', label: '🧾 프롬프트', html: promptHtml }
          ]
        };
      },
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await resolveScope(ctx);
        const loreToast = (lore) => {
          if (!lore || lore.skipped) return '';
          if (lore.ok) return lore.count ? ' · 로어북 반영 ✓' : ' · 로어북에서 뺐습니다';
          return ` · ⚠️ 로어북 반영 실패: ${lore.message}`;
        };
        const memoFrom = () => {
          const prev = formMemo.get(scopeId) || {};
          formMemo.set(scopeId, {
            ...prev,
            start: Number.isFinite(toInt(payload.f_start)) ? toInt(payload.f_start) : prev.start,
            end: Number.isFinite(toInt(payload.f_end)) ? toInt(payload.f_end) : prev.end,
            promptId: payload.f_prompt !== undefined ? String(payload.f_prompt) : prev.promptId,
            extra: payload.f_extra !== undefined ? String(payload.f_extra) : prev.extra
          });
          return formMemo.get(scopeId);
        };

        if (action === 'hs-range-pick') {
          memoFrom();
          const m = formMemo.get(scopeId);
          m.start = toInt(payload.start, m.start);
          m.end = toInt(payload.end, m.end);
          return { ok: true };
        }
        if (action === 'hs-generate') {
          const m = memoFrom();
          const res = await generateDraft(scopeId, { start: m.start, end: m.end, promptId: m.promptId, extra: m.extra });
          if (!res.ok) return { ok: false, toast: `⚠️ ${res.message}` };
          m.extra = '';
          return { ok: true, toast: `📝 ${rangeLabel(res.draft.start, res.draft.end)} 초안을 썼습니다. 읽어 보고 고친 뒤 저장하세요.` };
        }
        if (action === 'hs-blank') {
          const m = memoFrom();
          const res = await createBlankDraft(scopeId, { start: m.start, end: m.end });
          return res.ok ? { ok: true, toast: '✋ 빈 초안을 만들었습니다. 직접 적은 뒤 저장하세요.' } : { ok: false, toast: `⚠️ ${res.message}` };
        }
        if (action === 'hs-preview') {
          const m = memoFrom();
          if (!Number.isFinite(m.start) || !Number.isFinite(m.end) || m.end < m.start) return { ok: false, toast: '⚠️ 턴 범위를 확인하세요.', refresh: false };
          previewRanges.set(scopeId, { start: m.start, end: m.end });
          return { ok: true };
        }
        if (action === 'hs-preview-close') {
          previewRanges.delete(scopeId);
          return { ok: true };
        }
        if (action === 'hs-draft-edit') {
          await updateDraft(scopeId, { draftId: payload.draftId, text: payload.value ?? payload.f_text });
          return { ok: true, refresh: false };
        }
        if (action === 'hs-draft-save') {
          const res = await saveDraft(scopeId, { text: payload.f_text, start: payload.f_dstart, end: payload.f_dend, replaceOverlaps: String(payload.replace || '') === '1' });
          if (!res.ok) return { ok: false, toast: `⚠️ ${res.message}` };
          const what = res.rewrote ? '기억을 바꿨습니다' : '기억으로 저장했습니다';
          const extraNote = res.replaced ? ` (겹치던 기억 ${res.replaced}개를 지움)` : '';
          return { ok: true, toast: `💾 ${rangeLabel(res.memory.start, res.memory.end)} ${what}${extraNote}${loreToast(res.lore)}` };
        }
        if (action === 'hs-draft-regen' || action === 'hs-draft-revise') {
          const st = await loadState(scopeId);
          const d = st.draft;
          if (!d) return { ok: false, toast: '⚠️ 초안이 없습니다.' };
          await updateDraft(scopeId, { draftId: d.id, text: payload.f_text, start: payload.f_dstart, end: payload.f_dend, extra: payload.f_extra });
          const cur = (await loadState(scopeId)).draft || d;
          const res = await generateDraft(scopeId, {
            start: cur.start, end: cur.end, targetId: cur.targetId,
            promptId: payload.f_dprompt || cur.promptId,
            extra: payload.f_extra,
            mode: action === 'hs-draft-revise' ? 'revise' : 'fresh',
            baseText: payload.f_text !== undefined ? payload.f_text : cur.text
          });
          if (!res.ok) return { ok: false, toast: `⚠️ ${res.message}` };
          return { ok: true, toast: action === 'hs-draft-revise' ? '✏️ 요청대로 고친 초안입니다. 확인한 뒤 저장하세요.' : '🔄 처음부터 다시 썼습니다.' };
        }
        if (action === 'hs-draft-discard') {
          await discardDraft(scopeId);
          return { ok: true, toast: '초안을 버렸습니다.' };
        }
        if (action === 'hs-mem-pending') {
          const id = String(payload.id || '');
          if (!id) return { ok: true, refresh: false };
          pendingOf(scopeId).set(id, { text: String(payload.f_text ?? ''), start: toInt(payload.f_start), end: toInt(payload.f_end) });
          return { ok: true, refresh: false };
        }
        if (action === 'hs-mem-revert') {
          pendingOf(scopeId).delete(String(payload.id || ''));
          return { ok: true };
        }
        if (action === 'hs-mem-save') {
          const res = await updateMemory(scopeId, String(payload.id || ''), { text: payload.f_text, start: payload.f_start, end: payload.f_end });
          if (!res.ok) return { ok: false, toast: `⚠️ ${res.message}` };
          if (!res.changed) return { ok: true, toast: '바뀐 내용이 없습니다.' };
          return { ok: true, toast: `💾 ${rangeLabel(res.memory.start, res.memory.end)} 기억을 저장했습니다${res.overlaps ? ` (다른 기억 ${res.overlaps}개와 범위가 겹침)` : ''}${loreToast(res.lore)}` };
        }
        if (action === 'hs-mem-toggle') {
          const res = await setMemoryEnabled(scopeId, String(payload.id || ''), payload.value === true || payload.value === 'true');
          if (!res.ok) return { ok: false, toast: '⚠️ 그 기억을 찾지 못했습니다.' };
          return { ok: true, toast: `${res.enabled ? '로어북에 넣습니다' : '로어북에서 뺍니다'}${loreToast(res.lore)}` };
        }
        if (action === 'hs-mem-rewrite' || action === 'hs-mem-edit-draft') {
          const id = String(payload.id || '');
          const st = await loadState(scopeId);
          const m = st.memories.find(x => x.id === id);
          if (!m) return { ok: false, toast: '⚠️ 그 기억을 찾지 못했습니다.' };
          const start = Number.isFinite(toInt(payload.f_start)) ? toInt(payload.f_start) : m.start;
          const end = Number.isFinite(toInt(payload.f_end)) ? toInt(payload.f_end) : m.end;
          if (action === 'hs-mem-edit-draft') {
            const res = await createBlankDraft(scopeId, { start, end, targetId: id });
            if (!res.ok) return { ok: false, toast: `⚠️ ${res.message}` };
            if (payload.f_text !== undefined && normText(payload.f_text) !== m.text) await updateDraft(scopeId, { draftId: res.draft.id, text: payload.f_text });
            return { ok: true, toast: '✏️ 이 기억을 초안으로 옮겼습니다. 고칠 점을 적고 "요청대로 고치기"를 누르세요.' };
          }
          const prompts = await loadPrompts();
          const res = await generateDraft(scopeId, { start, end, targetId: id, promptId: prompts.activeId, extra: payload.f_extra });
          if (!res.ok) return { ok: false, toast: `⚠️ ${res.message}` };
          return { ok: true, toast: `🔄 ${rangeLabel(start, end)}을(를) 다시 쓴 초안입니다. 기억 바로 위에 있습니다.` };
        }
        if (action === 'hs-mem-delete') {
          const res = await deleteMemory(scopeId, String(payload.id || ''));
          return res.ok ? { ok: true, toast: `🗑 지웠습니다${loreToast(res.lore)}` } : { ok: false, toast: '⚠️ 그 기억을 찾지 못했습니다.' };
        }
        if (action === 'hs-lore-sync') {
          const res = await syncLore(scopeId);
          if (!res.ok) return { ok: false, toast: `⚠️ ${res.message}` };
          if (!res.count) return { ok: true, toast: res.removed ? '🧹 넣을 기억이 없어 로어북에서 손요약 항목을 뺐습니다.' : '넣을 기억이 없습니다.' };
          return { ok: true, toast: res.unchanged ? '📖 로어북이 이미 기억과 같습니다.' : `📤 채팅 로어북에 손요약 ${res.count}개를 항상 활성으로 넣었습니다.` };
        }
        if (action === 'hs-lore-remove') {
          const res = await removeLore(scopeId);
          return res.ok ? { ok: true, toast: `🧹 로어북에서 손요약 항목 ${res.removed}개를 뺐습니다.` } : { ok: false, toast: `⚠️ ${res.message}` };
        }
        if (action === 'hs-lore-import') {
          const res = await importLoreEdits(scopeId);
          if (!res.ok) return { ok: false, toast: `⚠️ ${res.message}` };
          return { ok: true, toast: `⤵ 로어북에서 고친 기억 ${res.imported}개를 가져왔습니다${loreToast(res.lore)}` };
        }
        if (action === 'hs-clear-all') {
          const res = await clearAll(scopeId);
          return { ok: true, toast: `🗑 이 채팅의 손요약을 모두 지웠습니다${res.lore?.ok ? '' : ` · ⚠️ 로어북 정리 실패: ${res.lore?.message || ''}`}` };
        }
        if (action === 'hs-prompt-pick') {
          editingPromptId = String(payload.value || payload.f_pid || '');
          return { ok: true };
        }
        if (action === 'hs-prompt-save') {
          const res = await savePrompt({ id: String(payload.pid || ''), name: payload.f_pname, text: payload.f_ptext });
          editingPromptId = res.preset.id;
          return { ok: true, toast: `💾 프롬프트 '${res.preset.name}'을(를) 저장했습니다.` };
        }
        if (action === 'hs-prompt-new' || action === 'hs-prompt-dup') {
          const prompts = await loadPrompts();
          const base = action === 'hs-prompt-dup' ? pickPreset(prompts, String(payload.pid || '')) : null;
          const res = await savePrompt({ name: base ? `${base.name} 사본` : '새 프롬프트', text: base ? base.text : DEFAULT_PROMPT_TEXT });
          editingPromptId = res.preset.id;
          return { ok: true, toast: base ? '📄 복제했습니다. 이름과 지시를 고친 뒤 저장하세요.' : '＋ 새 프롬프트를 만들었습니다. 기본 문구에서 시작합니다.' };
        }
        if (action === 'hs-prompt-activate') {
          const res = await setActivePrompt(String(payload.pid || ''));
          return res.ok ? { ok: true, toast: '⭐ 이 프롬프트를 기본으로 씁니다.' } : { ok: false, toast: '⚠️ 그 프롬프트를 찾지 못했습니다.' };
        }
        if (action === 'hs-prompt-delete') {
          const res = await deletePrompt(String(payload.pid || ''));
          editingPromptId = '';
          return res.ok ? { ok: true, toast: '🗑 프롬프트를 지웠습니다.' } : { ok: false, toast: '⚠️ 기본 프롬프트는 지울 수 없습니다.' };
        }
        if (action === 'hs-prompt-reset') {
          await resetBuiltinPrompt();
          editingPromptId = DEFAULT_PROMPT_ID;
          return { ok: true, toast: '↺ 기본 프롬프트를 처음 문구로 되돌렸습니다.' };
        }
        return { ok: false, refresh: false };
      }
    });

    const selfCheck = () => {
      const api = getHostApi();
      return {
        ok: !stopped,
        pluginId: PLUGIN_ID,
        version: PLUGIN_VERSION,
        checks: { ready: true, chatLoreWrite: typeof api?.setChatToIndex === 'function', chatRead: typeof api?.getChatFromIndex === 'function' }
      };
    };
    const forScope = (fn) => async (opts = {}, ...rest) => fn(await resolveScope(opts), ...rest);
    const apiPublic = Object.freeze({
      getState: forScope(async (scopeId) => cloneValue(await loadState(scopeId), null)),
      loadTurns: forScope((scopeId) => loadTurns(scopeId, { fresh: true })),
      generate: (opts = {}) => resolveScope(opts).then(scopeId => generateDraft(scopeId, opts)),
      createBlankDraft: (opts = {}) => resolveScope(opts).then(scopeId => createBlankDraft(scopeId, opts)),
      updateDraft: (patch = {}, opts = {}) => resolveScope(opts).then(scopeId => updateDraft(scopeId, patch)),
      saveDraft: (opts = {}) => resolveScope(opts).then(scopeId => saveDraft(scopeId, opts)),
      discardDraft: forScope(discardDraft),
      updateMemory: (id, patch = {}, opts = {}) => resolveScope(opts).then(scopeId => updateMemory(scopeId, id, patch)),
      setMemoryEnabled: (id, enabled, opts = {}) => resolveScope(opts).then(scopeId => setMemoryEnabled(scopeId, id, enabled)),
      deleteMemory: (id, opts = {}) => resolveScope(opts).then(scopeId => deleteMemory(scopeId, id)),
      clearAll: forScope(clearAll),
      syncLore: forScope((scopeId) => syncLore(scopeId)),
      removeLore: forScope(removeLore),
      inspectLore: forScope((scopeId) => inspectLore(scopeId, { fresh: true })),
      importLoreEdits: forScope(importLoreEdits),
      buildLoreEntries: forScope(async (scopeId) => buildLoreEntries((await loadState(scopeId)).memories)),
      getPrompts: async () => cloneValue(await loadPrompts(), null),
      savePrompt,
      setActivePrompt,
      deletePrompt,
      resetBuiltinPrompt,
      DEFAULT_PROMPT_TEXT,
      selfCheck
    });
    if (typeof globalThis !== 'undefined') globalThis.LIBRA_HandSummaryAPI = apiPublic;

    const forget = (scopeId) => {
      if (!scopeId) return;
      stateCache.delete(scopeId);
      turnCache.delete(scopeId);
      loreCache.delete(scopeId);
      pendingEdits.delete(scopeId);
      previewRanges.delete(scopeId);
    };
    sdk.onUnload(() => {
      stopped = true;
      stateCache.clear();
      turnCache.clear();
      loreCache.clear();
      pendingEdits.clear();
      formMemo.clear();
      previewRanges.clear();
      promptCache = null;
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_HandSummaryAPI === apiPublic) {
        try { delete globalThis.LIBRA_HandSummaryAPI; } catch (_) {}
      }
    });

    return {
      onTurnAnalyzed: ({ scope } = {}) => { turnCache.delete(scopeOfPayload({ scope })); },
      onTurnReverted: (p = {}) => { turnCache.delete(scopeOfPayload(p)); loreCache.delete(scopeOfPayload(p)); },
      onReanalyze: (p = {}) => { turnCache.delete(scopeOfPayload(p)); },
      onChatCopied: (p = {}) => { forget(scopeOfPayload(p)); },
      onChatBranched: (p = {}) => { forget(scopeOfPayload(p)); },
      onSettingsChanged: () => { turnCache.clear(); loreCache.clear(); },
      selfCheck
    };
  };

  LibraLink.define(manifest, factory, { pluginName: 'libra_hand_summary' });
})();
