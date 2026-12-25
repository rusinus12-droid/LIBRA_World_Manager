//@name libra_game_weaver_v3
//@display-name Game Weaver v3 (실시간 판정 LLM · 다중 에셋 · 코어 연동)
//@author rusinus12-droid
//@api 3.0
//@version 3.12.3
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_game_weaver_v3.js
//@allowed-ipc libra_world_manager libra_entity_core libra_world_core libra_story_author_core libra_expanded_universe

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

  const PLUGIN_ID = 'libra.game.weaver.v3';
  const PLUGIN_VERSION = '3.12.3';
  const STATE_KEY = 'gw_state_v3';

  const { escHtml: esc, textOf, clamp, parseSalvageJson, ensureArray, uniqueTexts } = LibraLink.utils.text;
  const { getHostApi, getDoc } = LibraLink.utils.host;
  const { sanitizeCastList } = LibraLink.utils.cast;

  const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const strOr = (v, max = 400) => textOf(v).slice(0, max);
  const llmText = (res) => (typeof res === 'string' ? res : String(res?.text || res?.content || ''));
  const withTimeout = (promise, ms, fallback = null) => Promise.race([
    Promise.resolve(promise).catch(() => fallback),
    new Promise((resolve) => setTimeout(() => resolve(fallback), Math.max(250, Number(ms) || 1200)))
  ]);
  const isLikelyNpcTitle = (name) => {
    const s = textOf(name);
    if (!s) return true;
    if (s.length > 24 || s.split(/\s+/).length >= 4) return true;
    if (/[.!?]$/.test(s) || /[:：]/.test(s)) return true;
    if (/\{\{|\}\}/.test(s)) return true;
    return /(?:되었다|합니다|했습니다|해요|이야기|매니저|용사|악녀|공작|황녀|비서|학원|엔터|스토리|academy|manager|story|novel|boss|reincarnat|동아리|클럽|학회|길드|기사단|상단|여행|모험|전설|일지|기록|세계|던전|학교|카페|저택|가문|왕국|제국|연대기|클로젯|파티|연합)/i.test(s);
  };
  const escapeRe = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const NAME_STOP = new Set([
    '그는', '그녀는', '나는', '너는', '우리는', '지금은', '여기는', '거기는', '장면은', '공기는',
    '창밖은', '햇살은', '바람은', '목소리는', '표정은', '시선은', '손은', '눈은', '입술은', '숨은',
    '심장은', '가슴은', '어깨는', '머리는', '다리는', '그때는', '이때는', '다음은', '마지막은',
    '찻잔', '잔잔', '컵', '테이블', '창문', '바다', '노을', '햇살', '가디건', '머리카락', '목소리',
    '표정', '시선', '입술', '심장', '가슴', '어깨', '의자', '소파', '카페', '창밖', '공기', '바람',
    '햇빛', '물결', '파도', '하늘', '구름', '거리', '바닥', '문', '벽', '방'
  ]);
  const canonicalizeNpcName = (name, entities = []) => {
    const raw = textOf(name);
    if (!raw) return '';
    const list = ensureArray(entities).filter(e => e && textOf(e.name));
    const suffix = list
      .filter(e => textOf(e.name).length > raw.length && textOf(e.name).endsWith(raw) && raw.length >= 2)
      .sort((a, b) => textOf(a.name).length - textOf(b.name).length)[0];
    if (suffix) return textOf(suffix.name);
    const exact = list.find(e => textOf(e.name) === raw || ensureArray(e.aliases).some(a => textOf(a) === raw));
    if (exact) return textOf(exact.name);
    return raw;
  };
  const entityMentionedInText = (entity, text = '') => {
    const raw = textOf(text);
    if (!entity || !raw) return false;
    const name = textOf(entity.name);
    if (name && raw.includes(name)) return true;
    if (ensureArray(entity.aliases).some(a => textOf(a) && raw.includes(textOf(a)))) return true;
    if (name.length >= 3) {
      for (let len = Math.min(3, name.length - 1); len >= 2; len -= 1) {
        const suffix = name.slice(-len);
        if (suffix && raw.includes(suffix)) return true;
      }
    }
    return false;
  };
  const detectActionTarget = (text = '', session = {}) => {
    const raw = textOf(text);
    if (!raw) return '';
    const candidates = ensureArray(session.context?.npcCandidates);
    const personaName = textOf(session.context?.personaName || '');
    const cast = uniqueTexts([
      ...ensureArray(session.cast),
      ...ensureArray(session.context?.presentCast).map(c => textOf(c?.name))
    ], 10).filter(n => n && !isLikelyNpcTitle(n) && n !== personaName);
    if (!cast.length) return '';
    let best = null;
    cast.forEach((name) => {
      const meta = candidates.find(c => c.name === name);
      const tokens = uniqueTexts([name, ...ensureArray(meta?.aliases)], 12)
        .filter(t => t && t.length >= 2)
        .sort((a, b) => b.length - a.length);
      tokens.forEach((token) => {
        const idx = raw.indexOf(token);
        if (idx < 0) return;
        const after = raw.slice(idx + token.length, idx + token.length + 4);
        const objectBoost = /^(?:을|를|에게|한테|의|쪽|에게로|한테로|께)/.test(after) ? 30 : 0;
        const score = objectBoost + Math.min(9, token.length) - idx / 100;
        if (!best || score > best.score) best = { name, score };
      });
    });
    return best?.name || '';
  };

  const extractSceneNames = (text = '') => {
    const raw = textOf(text);
    if (!raw) return [];
    const out = [];
    const seen = new Set();
    const re = /(?:^|[^가-힣])([가-힣]{2,4})(?=은|는|이|가|을|를|의|에게|한테|와|과|도|만|랑|이랑)/g;
    let m;
    while ((m = re.exec(raw)) && out.length < 8) {
      const name = m[1];
      if (!name || NAME_STOP.has(name) || seen.has(name)) continue;
      if (/(?:하다|되다|있다|없다|같다|보다|주다|받다|가다|오다|말하|생각|느끼|보이|들리|남다)$/.test(name)) continue;
      seen.add(name);
      out.push(name);
    }
    return out;
  };
  const parseSceneImageTags = (text = '') => {
    const raw = String(text || '');
    const out = [];
    const re = /<(?:sr|hy)-img\b([^>]*)\/?>/gi;
    let m;
    while ((m = re.exec(raw)) && out.length < 8) {
      const attrs = {};
      const attrRe = /([a-zA-Z0-9_-]+)\s*=\s*["']([^"']*)["']/g;
      let a;
      while ((a = attrRe.exec(m[1]))) attrs[a[1].toLowerCase()] = a[2];
      if (Object.keys(attrs).length) out.push(attrs);
    }
    return out;
  };

  const pickNpcNameFromEntities = (estate, sceneText, personaName = '', preferred = '') => {
    const preferredClean = textOf(preferred);
    if (preferredClean && !isLikelyNpcTitle(preferredClean)) return preferredClean;
    const entities = Object.values(estate?.entities && typeof estate.entities === 'object' ? estate.entities : {});
    const candidates = entities.filter(e => {
      const name = textOf(e?.name || '');
      return name && !isLikelyNpcTitle(name) && name !== textOf(personaName);
    });
    if (!candidates.length) return '';
    const scene = textOf(sceneText);
    const mentioned = candidates.filter(e => {
      const name = textOf(e?.name || '');
      if (name && scene.includes(name)) return true;
      return ensureArray(e?.aliases).some(a => textOf(a) && scene.includes(textOf(a)));
    });
    if (mentioned.length) {
      mentioned.sort((a, b) => Number(b?.mentions || 0) - Number(a?.mentions || 0) || Number(b?.lastSeen || 0) - Number(a?.lastSeen || 0));
      return textOf(mentioned[0]?.name || '');
    }
    const lastCast = ensureArray(estate?.meta?.lastCast)
      .map(n => textOf(n))
      .filter(n => n && !isLikelyNpcTitle(n) && n !== textOf(personaName));
    if (lastCast.length) return lastCast[0];
    const scoreOf = (e) => {
      const name = textOf(e?.name || '');
      let score = 0;
      if (scene && name) {
        try { score += (scene.match(new RegExp(escapeRe(name), 'g')) || []).length * 8; } catch (_) {}
      }
      score += Math.min(30, Number(e?.mentions || 0)) * 0.6;
      score += Math.min(80, Number(e?.lastSeen || 0)) * 0.12;
      if (ensureArray(e?.voice?.samples).length) score += 3;
      if (textOf(e?.location) && scene.includes(textOf(e.location))) score += 2;
      return score;
    };
    candidates.sort((a, b) => scoreOf(b) - scoreOf(a));
    return textOf(candidates[0]?.name || '') || '';
  };
  const serviceOf = (sdk, name = '', globalKey = '') => {
    try {
      const svc = typeof sdk?.services?.get === 'function' ? sdk.services.get(name) : null;
      if (svc) return svc;
    } catch (_) {}
    try {
      if (globalKey && typeof globalThis !== 'undefined' && globalThis[globalKey]) return globalThis[globalKey];
    } catch (_) {}
    return null;
  };
  const callLlmText = async (sdk, sys, user, opts = {}) => {
    if (!sdk?.llm?.call) return '';
    const res = await withTimeout(sdk.llm.call(sys, user, opts), Math.max(5000, Number(opts.timeoutMs || 0) + 2500), null);
    return llmText(res).trim();
  };
  const callLlmJson = async (sdk, sys, user, opts = {}) => {
    const raw = await callLlmText(sdk, sys, user, opts);
    return raw ? parseSalvageJson(raw) : null;
  };
  const setCssVar = (el, key, value) => {
    if (!el || !el.style) return;
    try {
      if (typeof el.style.setProperty === 'function') el.style.setProperty(key, value);
      else el.style[key] = value;
    } catch (_) {}
  };
  const raf = (cb) => {
    try { if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb); } catch (_) {}
    return setTimeout(() => cb(nowMs()), 16);
  };
  const caf = (id) => {
    try { if (typeof cancelAnimationFrame === 'function') return cancelAnimationFrame(id); } catch (_) {}
    return clearTimeout(id);
  };
  const nowMs = () => {
    try { if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now(); } catch (_) {}
    return Date.now();
  };
  const hash32 = (input = '') => {
    const s = String(input || '');
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  };
  const detRoll = (seed, turn, salt = '') => (hash32(`${seed}|t:${turn}|${salt}`) % 10000) / 10000;

  const OUTCOME_LABEL = Object.freeze({
    success: '성공',
    partial: '부분 성공',
    failure: '실패'
  });

  // ─────────────────────────────────────────────────────────────
  // 1. 7종 장르 카트리지 + 연쇄 전환 정의
  // ─────────────────────────────────────────────────────────────
  const CARTRIDGE_ORDER = Object.freeze([
    'combat', 'adventure', 'stealth', 'undercover', 'parley', 'date', 'intimacy', 'deep_intimacy'
  ]);
  const AUTO_CARTRIDGE_ORDER = Object.freeze(CARTRIDGE_ORDER.filter(id => id !== 'deep_intimacy'));

  const CARTRIDGES = Object.freeze({
    combat: {
      id: 'combat', label: '전투', icon: '⚔️', accent: '#f37c7c',
      rimColor: [0.95, 0.45, 0.42],
      desc: '검·총·격투·대치. 상대 의도를 읽고 타이밍 QTE와 전술로 승부를 가릅니다.',
      gauges: [
        { key: 'playerHp', label: '내 체력', min: 0, max: 100, init: 100, tone: '#49d29b' },
        { key: 'enemyHp',  label: '상대 체력', min: 0, max: 100, init: 100, tone: '#f37c7c' },
        { key: 'poise',    label: '주도권/자세', min: 0, max: 100, init: 50, tone: '#f1c25b' }
      ],
      phases: ['교전 시작', '압박', '결정적 국면', '결말'],
      tactics: ['strike', 'guard', 'feint', 'evade', 'parry', 'intimidate'],
      tacticLabels: { strike: '강공', guard: '방어/버티기', feint: '페인트', evade: '회피', parry: '받아치기', intimidate: '위압' },
      hasQte: true, hasTempoSlider: false,
      chainTo: ['parley', 'stealth', 'adventure'],
      backdrop: 'radial-gradient(circle at 50% 30%, #3a1720 0%, #120b12 65%, #07080d 100%)',
      winCheck: (g) => g.enemyHp <= 0,
      loseCheck: (g) => g.playerHp <= 0,
      keywords: /검|총|공격|베|쏘|방어|회피|전투|싸움|피가|상처|적|결투|무기|attack|fight|blade|blood|duel|combat/gi
    },
    adventure: {
      id: 'adventure', label: '모험', icon: '🧭', accent: '#62c4a8',
      rimColor: [0.42, 0.82, 0.72],
      desc: '탐사·유적·돌발 함정·여정. 소지품과 지형을 활용해 길을 뚫습니다.',
      gauges: [
        { key: 'progress', label: '탐사 진행', min: 0, max: 100, init: 15, tone: '#62c4a8' },
        { key: 'stamina',  label: '체력/보급', min: 0, max: 100, init: 85, tone: '#86a3ff' },
        { key: 'hazard',   label: '환경 위험', min: 0, max: 100, init: 20, tone: '#f1c25b' }
      ],
      phases: ['정찰', '난관 돌파', '발견', '귀환'],
      tactics: ['inspect', 'advance', 'cautious', 'tool', 'assist', 'camp'],
      tacticLabels: { inspect: '지형 살피기', advance: '돌파', cautious: '우회/신중', tool: '도구 활용', assist: '동행 호흡', camp: '정비' },
      hasQte: true, hasTempoSlider: false,
      chainTo: ['combat', 'stealth', 'parley'],
      backdrop: 'radial-gradient(circle at 50% 28%, #153430 0%, #0c171b 65%, #070a0f 100%)',
      winCheck: (g) => g.progress >= 100,
      loseCheck: (g) => g.stamina <= 0 || g.hazard >= 100,
      keywords: /탐험|유적|던전|숲|동굴|지도|단서|함정|야영|여정|절벽|explore|ruin|cave|trap|trail|adventure/gi
    },
    stealth: {
      id: 'stealth', label: '잠입', icon: '🕶️', accent: '#86a3ff',
      rimColor: [0.48, 0.62, 0.98],
      desc: '은밀 침투·경비 회피·잠금 해제. 소음과 발각 경계를 관리하며 돌파합니다.',
      gauges: [
        { key: 'progress', label: '침투 진행', min: 0, max: 100, init: 10, tone: '#49d29b' },
        { key: 'alert',    label: '발각 경계', min: 0, max: 100, init: 15, tone: '#f37c7c' },
        { key: 'noise',    label: '소음/노출', min: 0, max: 100, init: 10, tone: '#f1c25b' }
      ],
      phases: ['접근', '순찰 돌파', '목표 확보', '이탈'],
      tactics: ['sneak', 'hide', 'distract', 'lockpick', 'takedown', 'hold_breath'],
      tacticLabels: { sneak: '은밀 이동', hide: '은폐', distract: '시선 돌리기', lockpick: '잠금 해제', takedown: '제압', hold_breath: '숨죽이기' },
      hasQte: true, hasTempoSlider: false,
      chainTo: ['combat', 'undercover', 'parley'],
      backdrop: 'radial-gradient(circle at 50% 25%, #16203c 0%, #0b0f1b 65%, #06080e 100%)',
      winCheck: (g) => g.progress >= 100,
      loseCheck: (g) => g.alert >= 100,
      keywords: /잠입|몰래|숨|경비|감시|자물쇠|침투|어둠|기척|발소리|stealth|sneak|guard|hide|infiltrate/gi
    },
    undercover: {
      id: 'undercover', label: '암행', icon: '🎭', accent: '#b794f4',
      rimColor: [0.72, 0.56, 0.96],
      desc: '신분 위장·미행·탐문·첩보. 의심을 피하며 기밀과 단서를 캐냅니다.',
      gauges: [
        { key: 'intel',     label: '확보 기밀', min: 0, max: 100, init: 10, tone: '#b794f4' },
        { key: 'cover',     label: '위장 유지', min: 0, max: 100, init: 85, tone: '#49d29b' },
        { key: 'suspicion', label: '대상 의심', min: 0, max: 100, init: 15, tone: '#f37c7c' }
      ],
      phases: ['잠복/위장', '떠보기', '추궁 대응', '기밀 확보'],
      tactics: ['bluff', 'probe', 'flatter', 'observe', 'deflect', 'bribe'],
      tacticLabels: { bluff: '연기/위장', probe: '떠보기', flatter: '비위 맞추기', observe: '눈치/관찰', deflect: '화제 전환', bribe: '거래/뇌물' },
      hasQte: false, hasTempoSlider: false,
      chainTo: ['parley', 'stealth', 'combat'],
      backdrop: 'radial-gradient(circle at 50% 30%, #271a3e 0%, #110d1b 65%, #07080d 100%)',
      winCheck: (g) => g.intel >= 100,
      loseCheck: (g) => g.cover <= 0 || g.suspicion >= 100,
      keywords: /암행|위장|첩보|미행|탐문|정체|가면|거짓|단서|의심|신분|검문|undercover|spy|disguise|tail|intel/gi
    },
    parley: {
      id: 'parley', label: '설득', icon: '🗣️', accent: '#d9b26a',
      rimColor: [0.88, 0.72, 0.44],
      desc: '협상·담판·진심 설득. 상대가 수용할지 무시·거절할지 JEV가 엄격히 가릅니다.',
      gauges: [
        { key: 'conviction', label: '납득도', min: 0, max: 100, init: 20, tone: '#49d29b' },
        { key: 'patience',   label: '상대 인내심', min: 0, max: 100, init: 80, tone: '#d9b26a' },
        { key: 'guard',      label: '경계심', min: 0, max: 100, init: 45, tone: '#f37c7c' }
      ],
      phases: ['탐색전', '반박', '변곡점', '담판'],
      tactics: ['logic', 'empathy', 'bargain', 'pressure', 'honesty', 'observe'],
      tacticLabels: { logic: '논리', empathy: '공감', bargain: '조건 거래', pressure: '압박', honesty: '진심', observe: '경청/관찰' },
      hasQte: false, hasTempoSlider: false,
      chainTo: ['combat', 'date', 'undercover'],
      backdrop: 'radial-gradient(circle at 50% 30%, #342816 0%, #14110c 65%, #08090e 100%)',
      winCheck: (g) => g.conviction >= 100,
      loseCheck: (g) => g.patience <= 0,
      keywords: /설득|협상|부탁|조건|거래|약속|거절|진심|논리|담판|persuade|negotiate|deal|convince|parley/gi
    },
    date: {
      id: 'date', label: '데이트', icon: '💘', accent: '#f48fb1',
      rimColor: [0.96, 0.62, 0.74],
      desc: '대화·설렘·거리 좁히기. 분위기가 무르익으면 정사 카트리지로 바로 이어집니다.',
      gauges: [
        { key: 'vibe',    label: '설렘/분위기', min: 0, max: 100, init: 30, tone: '#f48fb1' },
        { key: 'trust',   label: '호감/편안함', min: 0, max: 100, init: 55, tone: '#49d29b' },
        { key: 'awkward', label: '어색함/식음', min: 0, max: 100, init: 15, tone: '#86a3ff' }
      ],
      phases: ['만남', '대화', '설렘 고조', '여운'],
      tactics: ['compliment', 'tease', 'listen', 'sincere', 'touch_light', 'gift'],
      tacticLabels: { compliment: '칭찬', tease: '가벼운 장난', listen: '경청', sincere: '진솔한 고백', touch_light: '가벼운 스킨십', gift: '작은 배려' },
      hasQte: true, hasTempoSlider: false,
      chainTo: ['intimacy', 'parley'],
      backdrop: 'radial-gradient(circle at 50% 30%, #3a1a2b 0%, #160e16 65%, #08080e 100%)',
      winCheck: (g) => g.vibe >= 100 || (g.vibe >= 82 && g.trust >= 85),
      loseCheck: (g) => g.awkward >= 100 || g.trust <= 0,
      keywords: /데이트|카페|산책|저녁|손을|미소|설레|고백|둘이서|약속|분위기|date|romantic|blush|walk/gi
    },
    intimacy: {
      id: 'intimacy', label: '정사/친밀', icon: '🌹', accent: '#e06684',
      rimColor: [0.96, 0.44, 0.58],
      desc: '4페이즈(도입→고조→절정→여운) + 완급 조절. 호흡·홍조·리듬 반동이 Live2D에 실시간 반영됩니다.',
      gauges: [
        { key: 'arousal',   label: '고조/흥분', min: 0, max: 100, init: 20, tone: '#e06684' },
        { key: 'sync',      label: '교감/몰입', min: 0, max: 100, init: 45, tone: '#f48fb1' },
        { key: 'composure', label: '이성/긴장', min: 0, max: 100, init: 75, tone: '#86a3ff' },
        { key: 'stamina',   label: '호흡/체력', min: 0, max: 100, init: 100, tone: '#d9b26a' }
      ],
      phases: ['도입 (Tension)', '고조 (Escalation)', '절정 (Peak)', '여운 (Afterglow)'],
      tactics: ['gentle', 'passionate', 'whisper', 'tease_slow', 'yield', 'gaze'],
      tacticLabels: { gentle: '부드럽게', passionate: '강하게 이끌기', whisper: '속삭임', tease_slow: '느린 애태우기', yield: '주도권 맡기기', gaze: '시선 맞추기' },
      hasQte: false, hasTempoSlider: true,
      chainTo: ['deep_intimacy', 'date', 'parley'],
      backdrop: 'radial-gradient(circle at 50% 32%, #441628 0%, #1a0b14 65%, #09060b 100%)',
      winCheck: (g) => g.arousal >= 100 && g.sync >= 65,
      loseCheck: (g) => g.sync <= 0 || g.stamina <= 0,
      keywords: /키스|입맞춤|침대|숨결|안아|살결|열기|속삭|밀착|정사|입술|뜨겁|kiss|bed|breath|embrace|intimacy/gi
    },
    deep_intimacy: {
      id: 'deep_intimacy', label: '깊은 정사', icon: '🫦', accent: '#ff5c8a',
      rimColor: [0.98, 0.38, 0.55],
      desc: '합의된 관계에서 깊은 신체 접촉과 성교로 이어지는 단계형 정사. 접촉→고조→결합→여운을 거치며, 관계·교감·주도권에 따라 전환됩니다.',
      gauges: [
        { key: 'heat',    label: '열기/흥분', min: 0, max: 100, init: 18, tone: '#ff5c8a' },
        { key: 'sync',    label: '교감/합의', min: 0, max: 100, init: 48, tone: '#f48fb1' },
        { key: 'control', label: '주도/이성', min: 0, max: 100, init: 70, tone: '#86a3ff' },
        { key: 'stamina', label: '호흡/체력', min: 0, max: 100, init: 100, tone: '#d9b26a' }
      ],
      phases: ['접촉 (Touch)', '고조 (Arousal)', '결합 (Union)', '여운 (Afterglow)'],
      tactics: ['caress', 'undress', 'kiss_deep', 'foreplay', 'join', 'pace_slow', 'pace_fast', 'aftercare'],
      tacticLabels: {
        caress: '살며시 어루만지기', undress: '옷을 벗기기', kiss_deep: '깊게 키스하기',
        foreplay: '애무로 고조시키기', join: '결합하기', pace_slow: '천천히 이어가기',
        pace_fast: '빠르게 몰아가기', aftercare: '여운을 달래기'
      },
      hasQte: false, hasTempoSlider: true,
      chainTo: ['intimacy', 'date', 'parley'],
      backdrop: 'radial-gradient(circle at 50% 30%, #4a1728 0%, #1c0b14 65%, #09060b 100%)',
      winCheck: (g) => g.heat >= 100 && g.sync >= 70,
      loseCheck: (g) => g.sync <= 0 || g.stamina <= 0,
      keywords: /성교|섹스|삽입|결합|깊은\s*신체|나체|벗|애무|전희|후희|오르가즘|사정|신체\s*접촉|sex|intercourse|penetrat|undress|foreplay|orgasm/gi
    }
  });

  const detectCartridge = (recentText = '') => {
    let best = 'parley';
    let bestScore = 0;
    const raw = String(recentText || '');
    for (const id of AUTO_CARTRIDGE_ORDER) {
      const m = raw.match(CARTRIDGES[id].keywords);
      const score = m ? m.length : 0;
      if (score > bestScore) { bestScore = score; best = id; }
    }
    return { cartridgeId: best, confidence: bestScore };
  };

  // ─────────────────────────────────────────────────────────────
  // 2. 결정론적 JEV 선판정 코어
  // ─────────────────────────────────────────────────────────────
  const STANCE_RULES = Object.freeze({
    accept:      { label: '수용',        emotion: 'happy',     motion: 'lean_in',   mustDo: '유저의 행동이나 제안을 긍정적으로 받아들이고 국면이 진전된 반응을 보인다.', mustNotDo: '이유 없이 갑자기 거절하거나 냉담하게 돌변하지 않는다.' },
    warm:        { label: '호의',        emotion: 'happy',     motion: 'nod',       mustDo: '표정이 누그러지며 마음을 조금 더 연 태도를 보인다.', mustNotDo: '차가운 거부나 무시로 흐르지 않는다.' },
    flustered:   { label: '동요/홍조',    emotion: 'shy',       motion: 'fluster',   mustDo: '호흡이나 시선이 흔들리며 당황·설렘·수치심을 숨기지 못한다.', mustNotDo: '아무 일 없듯 냉정하게 넘기지 않는다.' },
    hesitate:    { label: '망설임',      emotion: 'neutral',   motion: 'step_back', mustDo: '즉답을 피하고 갈등하거나 조건을 되묻는다.', mustNotDo: '성급하게 승낙하거나 완전히 끝내지 않는다.' },
    deflect:     { label: '회피',        emotion: 'cold',      motion: 'turn_away', mustDo: '핵심을 비껴가거나 차갑게 화제를 돌린다.', mustNotDo: '순순히 속내를 내어주지 않는다.' },
    ignore:      { label: '무시',        emotion: 'cold',      motion: 'ignore',    mustDo: '유저의 말을 의도적으로 묵살하거나 짧게 침묵하며 시선을 외면한다.', mustNotDo: '친절하게 대꾸하거나 여지를 주지 않는다.' },
    refuse:      { label: '단호한 거절',  emotion: 'angry',     motion: 'recoil',    mustDo: '분명히 선을 긋고 거절한다. 타협이나 미화는 없다.', mustNotDo: '속으로는 흔들렸다거나 기뻐했다는 식의 순화를 절대 쓰지 않는다.' },
    hostile:     { label: '적대/반격',    emotion: 'angry',     motion: 'lunge',     mustDo: '노골적인 분노·위협 또는 즉각적인 반격·제지를 보인다.', mustNotDo: '분위기를 가볍게 무마하지 않는다.' },
    alert:       { label: '경계 상승',    emotion: 'surprised', motion: 'snap',      mustDo: '이상 기척이나 모순을 눈치채고 날카롭게 주시·추궁한다.', mustNotDo: '쉽게 넘어가 주지 않는다.' },
    overwhelmed: { label: '압도/흐트러짐', emotion: 'shy',       motion: 'tremble',   mustDo: '호흡이 흐트러지고 자세나 이성이 흔들리며 주도권을 내어준다.', mustNotDo: '평온한 어조를 유지하지 않는다.' },
    peak:        { label: '절정/결정타',  emotion: 'shy',       motion: 'climax',    mustDo: '감정과 감각이 임계점에 도달한 결정적 반응을 묘사한다.', mustNotDo: '어정쩡하게 흐름을 끊지 않는다.' }
  });

  const TACTIC_BASE = Object.freeze({
    combat:     { strike: 14, guard: 9, feint: 13, evade: 10, parry: 16, intimidate: 8 },
    adventure:  { inspect: 14, advance: 13, cautious: 10, tool: 16, assist: 12, camp: 7 },
    stealth:    { sneak: 14, hide: 10, distract: 15, lockpick: 16, takedown: 12, hold_breath: 9 },
    undercover: { bluff: 14, probe: 15, flatter: 10, observe: 13, deflect: 11, bribe: 12 },
    parley:     { logic: 13, empathy: 14, bargain: 15, pressure: 11, honesty: 16, observe: 9 },
    date:       { compliment: 12, tease: 11, listen: 15, sincere: 16, touch_light: 13, gift: 14 },
    intimacy:   { gentle: 13, passionate: 14, whisper: 15, tease_slow: 14, yield: 12, gaze: 13 },
    deep_intimacy: { caress: 13, undress: 12, kiss_deep: 14, foreplay: 15, join: 16, pace_slow: 12, pace_fast: 11, aftercare: 10 }
  });

  // NPC의 이번 수를 읽고 받아치는 상성. JEV가 고른 NPC 행동이 플레이어 전술의 성패에 직접 영향을 준다.
  const COUNTER_TABLE = Object.freeze({
    combat: {
      strike: { parry: 9, evade: 6, guard: -4 },
      guard: { feint: 8, intimidate: 5, strike: -7 },
      feint: { guard: -3, evade: 7, parry: 5 },
      evade: { strike: -5, intimidate: 6, guard: 4 },
      parry: { feint: 7, guard: 4, strike: -6 },
      intimidate: { strike: 6, parry: 4, evade: -3 }
    },
    adventure: {
      inspect: { advance: 8, tool: 5 },
      advance: { cautious: 7, tool: 4 },
      cautious: { inspect: 8, assist: 4 },
      tool: { assist: 6, advance: 5 },
      assist: { camp: 5, inspect: 4 },
      camp: { advance: 6, cautious: 4 }
    },
    stealth: {
      sneak: { hide: 7, hold_breath: 5 },
      hide: { distract: 7, lockpick: 4 },
      distract: { sneak: 8, takedown: 5 },
      lockpick: { distract: 6, hide: 4 },
      takedown: { hide: 5, lockpick: 5 },
      hold_breath: { sneak: 6, distract: 4 }
    },
    undercover: {
      bluff: { observe: 8, deflect: 4 },
      probe: { deflect: 7, bluff: 4 },
      flatter: { probe: 7, observe: 4 },
      observe: { bluff: 6, bribe: 4 },
      deflect: { probe: 7, flatter: 4 },
      bribe: { flatter: 6, observe: 4 }
    },
    parley: {
      logic: { empathy: 7, observe: 4 },
      empathy: { logic: 7, honesty: 4 },
      bargain: { pressure: 6, logic: 4 },
      pressure: { honesty: 8, empathy: 4 },
      honesty: { bargain: 7, listen: 4 },
      observe: { logic: 6, empathy: 5 }
    },
    date: {
      compliment: { tease: 7, sincere: 4 },
      tease: { sincere: 7, listen: 4 },
      listen: { sincere: 8, gift: 4 },
      sincere: { listen: 7, compliment: 4 },
      touch_light: { compliment: 6, tease: 4 },
      gift: { tease: 6, listen: 4 }
    },
    intimacy: {
      gentle: { passionate: 6, whisper: 4 },
      passionate: { gentle: 7, gaze: 4 },
      whisper: { gaze: 7, gentle: 4 },
      tease_slow: { yield: 7, whisper: 4 },
      yield: { gentle: 7, gaze: 4 },
      gaze: { whisper: 6, passionate: 5 }
    },
    deep_intimacy: {
      caress: { kiss_deep: 6, undress: 4 },
      undress: { caress: 6, foreplay: 5 },
      kiss_deep: { foreplay: 6, caress: 4 },
      foreplay: { join: 8, pace_slow: 5 },
      join: { pace_slow: 6, pace_fast: 4 },
      pace_slow: { join: 6, aftercare: 4 },
      pace_fast: { pace_slow: 5, aftercare: 5 },
      aftercare: { caress: 6, kiss_deep: 4 }
    }
  });


  // JEV 판정 LLM이 고른 감정/모션을 스테이지 렌더러 어휘로 변환한다.
  const JEV_EMOTION_TO_STAGE = Object.freeze({
    normal: 'neutral', calm: 'neutral', angry: 'angry', smirk: 'happy', grit: 'angry',
    surprised: 'surprised', hurt: 'sad', worried: 'sad', confident: 'happy', shy: 'shy', cold: 'cold'
  });
  const JEV_MOTION_TO_STAGE = Object.freeze({
    still: 'nod', lunge: 'lunge', knockback: 'step_back', dodge_left: 'turn_away', dodge_right: 'turn_away',
    close_up: 'lean_in', shake: 'tremble', guard: 'guard', strike: 'lunge', retreat: 'step_back'
  });

  const createJevDirector = (sdk) => {
    const evaluateTurn = async (session, action) => {
      const cart = CARTRIDGES[session.cartridgeId] || CARTRIDGES.parley;
      const g = { ...session.gauges };
      const turn = session.turn + 1;
      const tactic = cart.tactics.includes(action.tactic) ? action.tactic : cart.tactics[0];
      const npcTactic = cart.tactics.includes(action.npcTactic) ? action.npcTactic : '';
      const tempo = clamp(Number(action.tempo || 3), 1, 5);
      const qteBonus = action.qteResult === 'perfect' ? 14 : (action.qteResult === 'ok' ? 6 : (action.qteResult === 'fail' ? -14 : 0));
      const isGodmod = Boolean(action.godmod);
      const repeatCount = session.recentTactics.slice(-2).filter(t => t === tactic).length;
      const diffBias = Number(session.difficultyBias || 0);
      const bias = session.contextBias || {};
      const relationMod = Math.round(Number(bias.trustBias || 0) + Number(bias.patienceBias || 0) * 0.5);
      const counter = npcTactic ? Number(COUNTER_TABLE[cart.id]?.[npcTactic]?.[tactic] || 0) : 0;
      const readBonus = action.observed ? 7 : 0;
      const comboBonus = clamp(Number(session.combo || 0), 0, 5) * 2;

      let hostDecision = null;
      if (sdk?.jev?.decide && session.jevPlan) {
        hostDecision = await sdk.jev.decide(session.jevPlan, {
          ...g, turn, tactic, npcTactic, tempo, qteBonus, repeatCount,
          godmod: isGodmod ? 1 : 0,
          risk: clamp(Number(action.risk ?? 0.35), 0.05, 0.95),
          sincerity: clamp(Number(action.sincerity ?? 0.6), 0.05, 0.95)
        }, { seed: (session.seed + turn) >>> 0 }).catch(() => null);
      }

      const base = TACTIC_BASE[cart.id]?.[tactic] ?? 11;
      const roll = detRoll(session.seed, turn, `${tactic}|${action.rawText || ''}`);
      const risk = clamp(Number(action.risk ?? 0.35), 0.05, 0.95);
      const sincerity = clamp(Number(action.sincerity ?? 0.58), 0.05, 0.95);
      const repeatPenalty = repeatCount * 9;

      let pacingMod = 0;
      if (cart.id === 'intimacy') {
        if (session.phaseIdx === 0 && tempo >= 4 && g.composure > 45) pacingMod = -18;
        else if (session.phaseIdx >= 1 && tempo >= 3 && g.sync >= 50) pacingMod = +8;
        else if (tempo <= 2 && g.composure > 50) pacingMod = +9;
      }

      let score = Math.round(
        base + qteBonus + pacingMod - repeatPenalty - diffBias
        + counter + readBonus + comboBonus + relationMod
        + (roll - risk) * 26
        + (sincerity - 0.5) * 14
      );
      if (isGodmod) score = -35;
      if (Number.isFinite(Number(hostDecision?.score))) score = Number(hostDecision.score);

      const delta = {};
      const apply = (k, d) => {
        if (!(k in g)) return;
        const spec = cart.gauges.find(x => x.key === k);
        if (!spec) return;
        const next = clamp(Math.round(g[k] + d), spec.min, spec.max);
        delta[k] = next - g[k];
        g[k] = next;
      };

      let stance = 'hesitate';
      if (cart.id === 'combat') {
        if (score >= 16) { apply('enemyHp', -(16 + Math.floor(score / 3))); apply('poise', +12); stance = 'overwhelmed'; }
        else if (score >= 4) { apply('enemyHp', -11); apply('playerHp', -6); apply('poise', +4); stance = 'hostile'; }
        else { apply('playerHp', -(14 + Math.floor(Math.abs(Math.min(0, score)) / 2))); apply('poise', -12); stance = 'hostile'; }
      } else if (cart.id === 'adventure') {
        if (score >= 14) { apply('progress', +24); apply('stamina', -5); apply('hazard', -6); stance = 'accept'; }
        else if (score >= 2) { apply('progress', +14); apply('stamina', -10); apply('hazard', +8); stance = 'hesitate'; }
        else { apply('progress', +4); apply('stamina', -16); apply('hazard', +20); stance = 'alert'; }
      } else if (cart.id === 'stealth') {
        if (score >= 14) { apply('progress', +24); apply('noise', -6); apply('alert', -5); stance = 'accept'; }
        else if (score >= 2) { apply('progress', +14); apply('noise', +10); apply('alert', +12); stance = 'alert'; }
        else { apply('noise', +20); apply('alert', +28); stance = g.alert >= 75 ? 'hostile' : 'alert'; }
      } else if (cart.id === 'undercover') {
        if (score >= 14) { apply('intel', +24); apply('cover', +4); apply('suspicion', -6); stance = 'warm'; }
        else if (score >= 2) { apply('intel', +12); apply('cover', -8); apply('suspicion', +14); stance = 'deflect'; }
        else { apply('cover', -22); apply('suspicion', +26); stance = isGodmod ? 'ignore' : 'alert'; }
      } else if (cart.id === 'parley') {
        if (score >= 16) { apply('conviction', +24); apply('guard', -14); apply('patience', +4); stance = 'accept'; }
        else if (score >= 6) { apply('conviction', +13); apply('guard', -6); apply('patience', -4); stance = 'hesitate'; }
        else if (score >= -6) { apply('conviction', +2); apply('patience', -14); apply('guard', +8); stance = 'deflect'; }
        else if (isGodmod || repeatCount >= 2) { apply('patience', -24); apply('guard', +16); stance = 'ignore'; }
        else { apply('conviction', -6); apply('patience', -22); apply('guard', +16); stance = 'refuse'; }
      } else if (cart.id === 'date') {
        if (score >= 16) { apply('vibe', +22); apply('trust', +14); apply('awkward', -10); stance = score >= 24 ? 'flustered' : 'warm'; }
        else if (score >= 5) { apply('vibe', +11); apply('trust', +6); apply('awkward', -2); stance = 'warm'; }
        else if (score >= -5) { apply('vibe', -4); apply('awkward', +16); stance = 'deflect'; }
        else { apply('vibe', -14); apply('trust', -18); apply('awkward', +26); stance = isGodmod ? 'ignore' : 'refuse'; }
      } else if (cart.id === 'intimacy') {
        if (score >= 15) {
          apply('arousal', 14 + tempo * 3);
          apply('sync', +14);
          apply('composure', -(12 + tempo * 2));
          apply('stamina', -(5 + tempo * 2));
          stance = g.arousal >= 88 ? 'peak' : (g.composure <= 32 ? 'overwhelmed' : 'flustered');
        } else if (score >= 3) {
          apply('arousal', 8 + tempo * 2);
          apply('sync', +6);
          apply('composure', -8);
          apply('stamina', -(6 + tempo * 2));
          stance = 'flustered';
        } else {
          apply('sync', -18);
          apply('composure', +12);
          apply('stamina', -10);
          stance = (pacingMod < 0 || isGodmod) ? 'refuse' : 'hesitate';
        }
      } else if (cart.id === 'deep_intimacy') {
        const tooEarly = ['join', 'pace_fast'].includes(tactic) && (g.heat < 35 || g.sync < 50);
        if (tactic === 'aftercare') {
          apply('control', +10);
          apply('sync', +8);
          apply('stamina', +6);
          apply('heat', -10);
          stance = 'warm';
        } else if (tooEarly) {
          apply('sync', -16);
          apply('control', +8);
          apply('heat', +4);
          stance = 'hesitate';
          score -= 24;
        } else if (score >= 16) {
          apply('heat', 14 + tempo * 3);
          apply('sync', +12);
          apply('control', -(10 + tempo * 2));
          apply('stamina', -(5 + tempo * 2));
          stance = g.heat >= 88 ? 'peak' : (g.control <= 30 ? 'overwhelmed' : 'flustered');
        } else if (score >= 3) {
          apply('heat', 8 + tempo * 2);
          apply('sync', +6);
          apply('control', -7);
          apply('stamina', -(6 + tempo * 2));
          stance = 'flustered';
        } else {
          apply('sync', -18);
          apply('control', +12);
          apply('stamina', -10);
          stance = (pacingMod < 0 || isGodmod) ? 'refuse' : 'hesitate';
        }
        if (g.heat >= 92 && g.sync >= 70 && stance !== 'refuse' && stance !== 'hesitate') stance = 'peak';
      }

      if (hostDecision?.stance && STANCE_RULES[hostDecision.stance]) {
        stance = hostDecision.stance;
      }

      let phaseIdx = Math.min(cart.phases.length - 1, Math.floor((turn / Math.max(4, session.maxTurns)) * cart.phases.length));
      if (cart.id === 'intimacy') {
        phaseIdx = g.arousal >= 92 ? 2 : (g.arousal >= 46 ? 1 : 0);
      } else if (cart.id === 'deep_intimacy') {
        phaseIdx = g.heat >= 90 ? 3 : (g.heat >= 62 ? 2 : (g.heat >= 32 ? 1 : 0));
      }

      let status = 'playing';
      let outcome = null;
      if (cart.winCheck(g)) {
        status = 'finished';
        outcome = 'success';
        phaseIdx = cart.phases.length - 1;
      } else if (cart.loseCheck(g)) {
        status = 'finished';
        outcome = 'failure';
      } else if (turn >= session.maxTurns) {
        status = 'finished';
        const primaryKey = cart.id === 'combat' ? 'enemyHp' : cart.gauges[0].key;
        const primaryScore = cart.id === 'combat' ? (100 - g[primaryKey]) : g[primaryKey];
        outcome = primaryScore >= 60 ? 'partial' : 'failure';
      }

      const stanceMeta = STANCE_RULES[stance] || STANCE_RULES.hesitate;
      const intensityNorm = (g.arousal || g.vibe || g.heat || g.alert || (100 - (g.enemyHp ?? 100)) || 0) / 100;
      let pace = 'normal';
      if (cart.id === 'intimacy' || cart.id === 'deep_intimacy') pace = stance === 'peak' ? 'fast' : 'slow';
      else if (cart.id === 'combat' && (stance === 'hostile' || stance === 'overwhelmed')) pace = 'fast';
      else if (['hesitate', 'flustered', 'overwhelmed', 'alert', 'refuse'].includes(stance)) pace = 'slow';
      else if (turn % 4 === 0) pace = 'slow';
      else if (turn % 3 === 0) pace = 'fast';
      const visual = {
        emotion: stanceMeta.emotion,
        motion: stanceMeta.motion,
        pace,
        breathRate: 1.0 + intensityNorm * 1.15 + (cart.id === 'combat' ? 0.55 : 0),
        breathAmp: 1.0 + intensityNorm * 0.9,
        blush: (cart.id === 'intimacy' || cart.id === 'deep_intimacy')
          ? clamp((g.arousal || g.heat || 0) / 82, 0, 1)
          : (stance === 'flustered' ? 0.68 : (cart.id === 'date' ? clamp((g.vibe || 0) / 135, 0, 0.7) : 0)),
        sweat: (cart.id === 'intimacy' || cart.id === 'deep_intimacy')
          ? clamp(((g.arousal || g.heat || 0) - 38) / 60, 0, 1)
          : (cart.id === 'stealth' ? clamp((g.alert || 0) / 110, 0, 1) : 0),
        zoom: (cart.id === 'intimacy' || cart.id === 'deep_intimacy')
          ? 1.04 + intensityNorm * 0.14
          : ((stance === 'accept' || stance === 'warm') ? 1.05 : ((stance === 'refuse' || stance === 'ignore') ? 0.94 : 1.0)),
        shake: (stance === 'hostile' || stance === 'refuse' || (cart.id === 'combat' && score < 0)) ? 1.0 : (stance === 'peak' ? 0.55 : 0),
        tempoPulse: (cart.id === 'intimacy' || cart.id === 'deep_intimacy') ? tempo / 5 : 0
      };
      const jevEmo = JEV_EMOTION_TO_STAGE[String(action.npcEmotion || '').toLowerCase()];
      const jevMotion = JEV_MOTION_TO_STAGE[String(action.npcMotion || '').toLowerCase()];
      if (jevEmo) visual.emotion = jevEmo;
      if (jevMotion) visual.motion = jevMotion;

      const actName = cart.tacticLabels[tactic] || tactic;
      const npcLabel = npcTactic ? (cart.tacticLabels[npcTactic] || npcTactic) : '';
      return {
        turn, score, stance, stanceMeta, phaseIdx, phase: cart.phases[phaseIdx],
        gauges: g, delta, status, outcome, visual, pace, godmodBlocked: isGodmod,
        npcTactic, npcLabel, counter, readBonus, comboBonus,
        npcLine: strOr(action.npcLine || '', 220),
        npcSource: textOf(action.npcSource || 'local'),
        summaryBeat: `[T${turn}] ${action.label || actName} → ${stanceMeta.label}(${score >= 0 ? '+' : ''}${score})${npcLabel ? ` · NPC:${npcLabel}` : ''}`
      };
    };

    return { evaluateTurn };
  };

  // ─────────────────────────────────────────────────────────────
  // 2-a. JEV 실시간 판정 LLM용 플랜
  //      LLM이 미리 설계한 NPC 행동/규칙을 JEV 플랜으로 컴파일하고,
  //      매 턴 현재 게이지를 JEV 상태에 동기화한다.
  // ─────────────────────────────────────────────────────────────
  const buildJevPlan = (session, context = {}) => {
    const cart = CARTRIDGES[session.cartridgeId] || CARTRIDGES.parley;
    const npcName = textOf(context.npcName || session.npcName || '상대');
    const defensive = {
      combat: 'guard', adventure: 'cautious', stealth: 'hide', undercover: 'deflect',
      parley: 'honesty', date: 'listen', intimacy: 'gentle', deep_intimacy: 'pace_slow'
    }[cart.id] || cart.tactics[0];
    const counter = {
      combat: 'parry', adventure: 'inspect', stealth: 'distract', undercover: 'observe',
      parley: 'empathy', date: 'sincere', intimacy: 'whisper', deep_intimacy: 'caress'
    }[cart.id] || cart.tactics[1];
    const aggressive = {
      combat: 'strike', adventure: 'advance', stealth: 'takedown', undercover: 'probe',
      parley: 'pressure', date: 'tease', intimacy: 'passionate', deep_intimacy: 'join'
    }[cart.id] || cart.tactics[2];
    const lines = {
      combat: { strike: '…정면으로 온다. 피할 생각은 없어.', guard: '…왔군. 그 정도로는 못 뚫어.', feint: '…빈틈을 보여줄게.', evade: '…그렇게 덤비면 놓쳐.', parry: '…그 수, 읽혔어.', intimidate: '…여기서 물러나면 살아.' },
      adventure: { inspect: '…이 근처에 뭔가 있어.', advance: '…지금이야. 간다.', cautious: '…먼저 확인해.', tool: '…이걸 쓰면 되겠어.', assist: '…내 손을 잡아.', camp: '…잠깐, 숨을 고르자.' },
      stealth: { sneak: '…조용히. 발소리 죽여.', hide: '…들켰어? 아니야.', distract: '…저쪽을 봐.', lockpick: '…손이 떨리네.', takedown: '…소리 내면 끝이야.', hold_breath: '…숨을 참아.' },
      undercover: { bluff: '…나야. 아무 일 없었어.', probe: '…그런데, 그건 어떻게 알았지?', flatter: '…역시 대단하시네요.', observe: '…방금, 눈이 흔들렸어.', deflect: '…그보다 다른 얘기부터 하자.', bribe: '…이 정도면 말해 줄 수 있겠지.' },
      parley: { logic: '…그 말은 앞뒤가 안 맞아.', empathy: '…그 마음, 이해해.', bargain: '…서로 손해는 아니잖아.', pressure: '…더는 못 기다려.', honesty: '…좋아, 솔직하게 말할게.', observe: '…계속 말해 봐.' },
      date: { compliment: '…그런 말, 듣기 좋네.', tease: '…뭐야, 그 표정은.', listen: '…응, 듣고 있어.', sincere: '…나도 그렇게 생각해.', touch_light: '…손, 차갑네.', gift: '…이거, 나한테?' },
      intimacy: { gentle: '…천천히, 그래.', passionate: '…더 가까이.', whisper: '…이대로, 조금만.', tease_slow: '…서두르지 마.', yield: '…맡길게.', gaze: '…눈을 피하지 마.' },
      deep_intimacy: { caress: '…손끝이 떨려.', undress: '…이건, 조금 부끄러운데.', kiss_deep: '…숨이, 아까워.', foreplay: '…거기, 예민해.', join: '…지금, 와.', pace_slow: '…천천히, 이대로.', pace_fast: '…더, 빨리.', aftercare: '…괜찮아. 숨을 골라.' }
    }[cart.id] || {};
    const actions = {};
    cart.tactics.forEach((tactic, idx) => {
      const label = cart.tacticLabels[tactic] || tactic;
      actions[tactic] = {
        id: tactic,
        label,
        telegraph: `${npcName}이(가) ${label} 쪽으로 움직인다.`,
        line: lines[tactic] || `…${label}.`,
        motion: idx % 3 === 0 ? 'close_up' : (idx % 3 === 1 ? 'guard' : 'shake'),
        emotion: idx % 4 === 0 ? 'confident' : (idx % 4 === 1 ? 'calm' : (idx % 4 === 2 ? 'worried' : 'smirk')),
        game: { type: 'none' },
        win: { damage: 0, text: '' },
        lose: { damage: 0, text: '' },
        weight: 1
      };
    });
    const rules = [];
    if (context.bias?.hostile) {
      rules.push({ if: 'npcHpRatio < 0.55', next: aggressive, line: '…더는 물러서지 않아.' });
    }
    rules.push({ if: 'npcHpRatio < 0.3', next: defensive, line: '…아직 끝나지 않았어.' });
    rules.push({ if: 'playerLastWin == true', next: counter, line: '…좋아, 그럼 이쪽도.' });
    rules.push({ if: 'playerLastWin == false', next: aggressive, line: '…기회는 한 번뿐이야.' });
    if (context.bias?.warm) {
      rules.push({ if: 'npcHpRatio < 0.6', next: defensive, line: '…조금만 더, 같이 가자.' });
    }
    rules.push({ default: 'random', pool: cart.tactics });
    return {
      kind: 'adv',
      npc: {
        name: npcName,
        hp: 100,
        tags: [
          cart.id,
          context.bias?.hostile ? 'hostile' : '',
          context.bias?.warm ? 'warm' : '',
          context.bias?.stage || '',
          ...(context.tags || [])
        ].filter(Boolean).slice(0, 10)
      },
      player: { name: context.personaName || '플레이어', hp: 100 },
      actions,
      rules,
      maxTurns: 99,
      initialState: {
        stance: context.bias?.hostile ? 'hostile' : (context.bias?.warm ? 'warm' : 'neutral'),
        npcHp: 100,
        playerHp: 100,
        stats: {
          affinity: Number(context.bias?.affinity || 50),
          trust: Number(context.bias?.trust || 50),
          tension: Number(context.bias?.tension || 20)
        },
        tags: [
          cart.id,
          context.bias?.hostile ? 'hostile' : '',
          context.bias?.warm ? 'warm' : '',
          context.bias?.stage || ''
        ].filter(Boolean).slice(0, 10)
      },
      meta: {
        title: `JEV · ${cart.label}`,
        scene: strOr([session.sceneSummary || '', context.contextText || ''].filter(Boolean).join('\n'), 1600),
        stakes: '이번 장면의 향방을 가른다.',
        goal: `${npcName}의 반응을 읽고 국면을 움직인다.`
      }
    };
  };

  const syncJevState = (runtime, session) => {
    if (!runtime?.state) return runtime;
    const cart = CARTRIDGES[session.cartridgeId] || CARTRIDGES.parley;
    const g = session.gauges || {};
    let npcHp = 100;
    let playerHp = 100;
    if (cart.id === 'combat') {
      npcHp = Number(g.enemyHp ?? 100);
      playerHp = Number(g.playerHp ?? 100);
    } else if (cart.id === 'adventure') {
      npcHp = 100 - Number(g.progress ?? 0);
      playerHp = Number(g.stamina ?? 100);
    } else if (cart.id === 'stealth') {
      npcHp = 100 - Number(g.progress ?? 0);
      playerHp = 100 - Number(g.alert ?? 0);
    } else if (cart.id === 'undercover') {
      npcHp = 100 - Number(g.intel ?? 0);
      playerHp = Number(g.cover ?? 100);
    } else if (cart.id === 'parley') {
      npcHp = 100 - Number(g.conviction ?? 0);
      playerHp = Number(g.patience ?? 100);
    } else if (cart.id === 'date') {
      npcHp = 100 - Number(g.vibe ?? 0);
      playerHp = Number(g.trust ?? 100);
    } else if (cart.id === 'intimacy') {
      npcHp = 100 - Number(g.arousal ?? 0);
      playerHp = Number(g.stamina ?? 100);
    } else if (cart.id === 'deep_intimacy') {
      npcHp = 100 - Number(g.heat ?? 0);
      playerHp = Number(g.stamina ?? 100);
    }
    runtime.state.npcHp = clamp(npcHp, 0, 100);
    runtime.state.npcMaxHp = 100;
    runtime.state.playerHp = clamp(playerHp, 0, 100);
    runtime.state.playerMaxHp = 100;
    runtime.state.stats = { ...(runtime.state.stats || {}), ...g };
    runtime.state.turn = Number(session.turn || 0);
    return runtime;
  };

  // ─────────────────────────────────────────────────────────────
  // 2-b. LIBRA 코어·장기기억 컨텍스트 브리지
  //      Entity Core / World Core / Expanded Universe / Memory를 읽어
  //      NPC의 실제 성격·관계·상태·세계 상황을 판정과 대사에 주입한다.
  // ─────────────────────────────────────────────────────────────
  const createContextBridge = (sdk) => {
    const cache = new Map();
    const ipcFetch = async (target, payload = {}, ms = 1800) => {
      try {
        if (!sdk?.ipc?.post) return null;
        const res = await withTimeout(
          sdk.ipc.post(target, 'overseer', { ...payload }, { timeoutMs: ms }),
          ms + 500,
          null
        );
        if (!res) return null;
        if (Array.isArray(res.results) && res.results.length) return res.results[0];
        return res;
      } catch (_) {
        return null;
      }
    };
    const attrValue = (v) => {
      if (v == null) return '';
      if (typeof v === 'string' || typeof v === 'number') return textOf(v);
      if (Array.isArray(v)) return v.map(x => attrValue(x?.value ?? x?.text ?? x)).filter(Boolean).join(', ');
      return textOf(v.value ?? v.text ?? v.label ?? v.summary ?? '');
    };
    const attrPairs = (attrs, limit = 10) => Object.entries(attrs && typeof attrs === 'object' ? attrs : {})
      .map(([k, v]) => [textOf(k), attrValue(v)])
      .filter(([, v]) => v)
      .slice(0, limit);
    const goalText = (goals, limit = 4) => ensureArray(goals)
      .map(g => textOf(g?.text || g?.goal || g))
      .filter(Boolean)
      .slice(0, limit);
    const memoryRows = (res) => {
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.turns)) return res.turns;
      if (Array.isArray(res?.items)) return res.items;
      if (Array.isArray(res?.results)) return res.results;
      return [];
    };
    const summarizeRelation = (r, label) => {
      if (!r || typeof r !== 'object') return '';
      const bits = [
        `${label} ${textOf(r.label || r.stage || '관계')}`,
        Number.isFinite(Number(r.score)) ? `호감도 ${Math.round(Number(r.score))}` : '',
        Number.isFinite(Number(r.trust)) ? `신뢰 ${Math.round(Number(r.trust))}` : '',
        Number.isFinite(Number(r.tension)) ? `긴장 ${Math.round(Number(r.tension))}` : '',
        textOf(r.calling) ? `호칭 "${textOf(r.calling)}"` : '',
        textOf(r.lastAct) ? `최근 행동 ${textOf(r.lastAct)}` : ''
      ].filter(Boolean);
      return bits.join(' · ');
    };
    const summarizeEntity = (e) => {
      if (!e || typeof e !== 'object') return '';
      const attrs = attrPairs(e.attributes, 10).map(([k, v]) => `${k}=${v}`).join(', ');
      const goals = goalText(e.goals, 4).join(' / ');
      const memories = ensureArray(e.pivotalMemories).slice(-3).map(m => textOf(m?.summary || m)).filter(Boolean).join(' / ');
      const worn = ensureArray(e.wardrobe?.worn).slice(0, 4).map(x => textOf(x)).filter(Boolean).join(', ');
      const samples = ensureArray(e.voice?.samples).slice(-2).map(s => textOf(s?.text || s)).filter(Boolean).map(s => `"${s}"`).join(' / ');
      return [
        `이름: ${textOf(e.name || '')}${e.gender ? ` (${textOf(e.gender)})` : ''}`,
        textOf(e.location) ? `위치: ${textOf(e.location)}` : '',
        textOf(e.mood) ? `기분: ${textOf(e.mood)}` : '',
        textOf(e.health) ? `건강: ${textOf(e.health)}` : '',
        attrs ? `속성: ${attrs}` : '',
        goals ? `목표: ${goals}` : '',
        worn ? `복장: ${worn}` : '',
        memories ? `핵심 기억: ${memories}` : '',
        samples ? `말투 예시: ${samples}` : ''
      ].filter(Boolean).join('\n');
    };
    const summarizeWorld = (st) => {
      if (!st || typeof st !== 'object') return '';
      const codex = st.codex && typeof st.codex === 'object' ? st.codex : {};
      const regions = Object.values(st.regions && typeof st.regions === 'object' ? st.regions : {}).slice(0, 4)
        .map(r => textOf(r?.name || r?.summary || r)).filter(Boolean);
      const factions = Object.values(st.factions && typeof st.factions === 'object' ? st.factions : {}).slice(0, 4)
        .map(f => textOf(f?.name || f?.goal || f)).filter(Boolean);
      const rules = ensureArray(st.rules).slice(0, 3).map(r => textOf(r?.text || r)).filter(Boolean);
      const clocks = ensureArray(st.clocks).filter(c => c && !c.done).slice(0, 3)
        .map(c => `${textOf(c.name || c.label || '사건')} ${Number(c.value || 0)}/${Number(c.max || 10)}`).filter(Boolean);
      const events = ensureArray(st.events).slice(-3).map(e => textOf(e?.title || e?.summary || e)).filter(Boolean);
      return [
        textOf(st.meta?.lastLoc) ? `현재 장소: ${textOf(st.meta.lastLoc)}` : '',
        textOf(st.meta?.lastTime || st.timeline?.current) ? `시간: ${textOf(st.meta?.lastTime || st.timeline?.current)}` : '',
        codex.summary ? `세계 요약: ${textOf(codex.summary)}` : '',
        textOf(codex.tone) ? `분위기: ${textOf(codex.tone)}` : '',
        regions.length ? `지역: ${regions.join(', ')}` : '',
        factions.length ? `세력: ${factions.join(', ')}` : '',
        rules.length ? `규칙: ${rules.join(' / ')}` : '',
        clocks.length ? `진행 중 사건: ${clocks.join(', ')}` : '',
        events.length ? `최근 사건: ${events.join(' / ')}` : ''
      ].filter(Boolean).join('\n');
    };
    const summarizeMemory = (snap, turns, hits) => {
      const last = textOf(snap?.lastSceneHead?.s || snap?.lastSceneHead || '');
      const rows = memoryRows(turns).slice(-6).map(t => textOf(t?.summary || t?.s || t?.cleanA || t?.assistantText || '')).filter(Boolean);
      const hitRows = memoryRows(hits).slice(0, 5).map(h => textOf(h?.summary || h?.text || h?.s || h?.content || '')).filter(Boolean);
      return [
        last ? `최근 장면: ${strOr(last, 180)}` : '',
        rows.length ? `최근 기억: ${rows.map(r => strOr(r, 120)).join(' / ')}` : '',
        hitRows.length ? `관련 기억: ${hitRows.map(r => strOr(r, 120)).join(' / ')}` : ''
      ].filter(Boolean).join('\n');
    };
    const summarizeEu = (eu) => {
      if (!eu || typeof eu !== 'object') return '';
      const places = ensureArray(eu.places).slice(0, 4).map(p => textOf(p?.name || p)).filter(Boolean);
      return [
        textOf(eu.canon?.userName) ? `유저: ${textOf(eu.canon.userName)}` : '',
        textOf(eu.canon?.charName) ? `캐릭터: ${textOf(eu.canon.charName)}` : '',
        textOf(eu.lastScene) ? `최근 장면: ${strOr(eu.lastScene, 140)}` : '',
        textOf(eu.story?.summary) ? `스토리: ${strOr(eu.story.summary, 160)}` : '',
        places.length ? `장소: ${places.join(', ')}` : ''
      ].filter(Boolean).join(' / ');
    };
    const summarizeStory = (snap) => {
      if (!snap) return '';
      const st = snap.state && typeof snap.state === 'object' ? snap.state : snap;
      const roadmap = snap.roadmapInfo || st.roadmapInfo || st.roadmap || {};
      const steering = st.steering && typeof st.steering === 'object' ? st.steering : {};
      const direction = textOf(steering.direction || steering.note || st.direction || '');
      const short = textOf(roadmap.shortTerm || roadmap.short || roadmap.current || '');
      const mid = textOf(roadmap.midTerm || roadmap.mid || '');
      const long = textOf(roadmap.longTerm || roadmap.long || '');
      const hooks = ensureArray(st.openHooks || st.ledger?.openThreads || st.hooks)
        .slice(0, 3)
        .map(h => textOf(h?.summary || h?.text || h?.title || h))
        .filter(Boolean);
      return [
        direction ? `방향: ${strOr(direction, 120)}` : '',
        short ? `단기: ${strOr(short, 100)}` : '',
        mid ? `중기: ${strOr(mid, 100)}` : '',
        long ? `장기: ${strOr(long, 100)}` : '',
        hooks.length ? `열린 실마리: ${hooks.map(h => strOr(h, 70)).join(' / ')}` : ''
      ].filter(Boolean).join(' / ');
    };

    const read = async (scopeId, npcName = '', sceneText = '') => {
      const key = `${scopeId}|${textOf(npcName)}`;
      const hit = cache.get(key);
      if (hit && (Date.now() - hit.at) < 6000) return hit.data;

      const entitySvc = serviceOf(sdk, 'entityCore', 'LIBRA_EntityCoreAPI');
      const worldSvc = serviceOf(sdk, 'worldCore', 'LIBRA_WorldCoreAPI');
      const euSvc = serviceOf(sdk, 'expandedUniverse', 'LIBRA_ExpandedUniverseAPI');
      const persona = await withTimeout(entitySvc?.getPersona?.(scopeId), 1200, null).catch(() => null);
      const personaName = textOf(persona?.name || '');
      let memScopeId = scopeId;
      try {
        const sc = await withTimeout(sdk?.memory?.getScope?.(), 1400, null);
        memScopeId = textOf(sc?.rawScopeId || sc?.scopeId) || scopeId;
      } catch (_) {}
      const [estate, edits, wstate, memSnap, turns, hits, eu] = await Promise.all([
        withTimeout(entitySvc?.getState?.(scopeId), 1800, null),
        withTimeout(entitySvc?.getEdits?.(scopeId), 1800, null),
        withTimeout(worldSvc?.getState?.(scopeId), 1800, null),
        withTimeout(sdk?.memory?.getSnapshot?.({ scopeId: memScopeId }), 5200, null),
        withTimeout(sdk?.memory?.getTurns?.({ scopeId: memScopeId, limit: 8 }), 5200, null),
        withTimeout(sdk?.memory?.search?.({ scopeId: memScopeId, query: npcName || sceneText.slice(0, 60), limit: 6 }), 5200, null),
        withTimeout(euSvc?.collectWorldContext?.(scopeId, { fast: true }), 2600, null)
      ]);
      const [entitySnap, entityAssetsSnap, worldSnap, storySnap, euSnap] = await Promise.all([
        estate ? null : ipcFetch('libra.entity.core', { cmd: 'getSnapshot', scopeId }, 2200),
        ipcFetch('libra.entity.core', { cmd: 'classifyAssets', scopeId }, 3000),
        wstate ? null : ipcFetch('libra.world.core', { cmd: 'getSnapshot', scopeId }, 2200),
        ipcFetch('libra.story.author', { cmd: 'getSnapshot', scopeId }, 2600),
        eu ? null : ipcFetch('libra.expanded.universe', { cmd: 'getContext', scopeId }, 2600)
      ]);
      let coreSnap = null;
      if (!estate || !entityAssetsSnap || !wstate || !eu || !storySnap) {
        coreSnap = await withTimeout(sdk?.core?.snapshot?.(scopeId, { timeoutMs: 3200 }), 5200, null).catch(() => null);
      }
      const coreData = coreSnap?.data || null;
      const entityAssetsData = entityAssetsSnap?.byEntity ? entityAssetsSnap : (coreData?.entityAssets?.byEntity ? coreData.entityAssets : null);
      const estateData = estate || entitySnap?.state || coreData?.entity?.state || null;
      const editsData = edits || entitySnap?.edits || coreData?.entity?.edits || null;
      const worldData = wstate || worldSnap?.state || coreData?.world?.state || null;
      const storyData = storySnap || coreData?.story || null;
      const euData = eu || euSnap?.data || euSnap || coreData?.eu?.data || coreData?.eu || null;
      let resolvedName = pickNpcNameFromEntities(estateData, sceneText, personaName || textOf(estateData?.meta?.personaName || ''), npcName) || '';
      const [entity, relNpc, relUser, effects] = await Promise.all([
        withTimeout(entitySvc?.getEntity?.(scopeId, resolvedName), 1800, null),
        withTimeout(entitySvc?.getRelation?.(scopeId, resolvedName, personaName), 1400, null),
        withTimeout(entitySvc?.getRelation?.(scopeId, personaName, resolvedName), 1400, null),
        withTimeout(entitySvc?.getStatusEffects?.(scopeId, resolvedName), 1200, null)
      ]);
      const effectList = ensureArray(effects).map(e => textOf(e?.label || e?.name || e?.id || e)).filter(Boolean).slice(0, 6);
      const entityObj = (entity && !isLikelyNpcTitle(entity.name) ? entity : null) || Object.values(estateData?.entities && typeof estateData.entities === 'object' ? estateData.entities : {})
        .find(e => !isLikelyNpcTitle(e?.name) && (textOf(e?.name || '').toLowerCase() === resolvedName.toLowerCase()
          || textOf(e?.name || '').includes(resolvedName)
          || ensureArray(e?.aliases).some(a => textOf(a).toLowerCase() === resolvedName.toLowerCase()))) || null;
      const entityName = textOf(entityObj?.name || '');
      let npcDisplayName = (entityName && !isLikelyNpcTitle(entityName) ? entityName : '')
        || (resolvedName && !isLikelyNpcTitle(resolvedName) ? resolvedName : '')
        || (isLikelyNpcTitle(npcName) ? '상대' : textOf(npcName || '상대'));
      const validEntities = Object.values(estateData?.entities && typeof estateData.entities === 'object' ? estateData.entities : {})
        .filter(e => {
          const name = textOf(e?.name || '');
          return name && !isLikelyNpcTitle(name) && name !== (personaName || textOf(estateData?.meta?.personaName || ''));
        });
      const assetEntities = ensureArray(entityAssetsData?.entities)
        .filter(e => e && textOf(e.name) && !isLikelyNpcTitle(e.name));
      const mergedEntities = [...validEntities];
      assetEntities.forEach((e) => {
        if (!mergedEntities.some(v => (textOf(v.key) && textOf(v.key) === textOf(e.key)) || textOf(v.name) === textOf(e.name))) {
          mergedEntities.push(e);
        }
      });
      const canonicalEntities = [];
      const seenCanonical = new Map();
      mergedEntities.forEach((e) => {
        const canonical = canonicalizeNpcName(e.name, mergedEntities);
        if (!canonical) return;
        const existing = seenCanonical.get(canonical);
        if (!existing || textOf(e.name).length > textOf(existing.name).length) {
          seenCanonical.set(canonical, { ...e, name: canonical });
        }
      });
      seenCanonical.forEach((e) => canonicalEntities.push(e));
      if (resolvedName) resolvedName = canonicalizeNpcName(resolvedName, mergedEntities);
      if (npcDisplayName) npcDisplayName = canonicalizeNpcName(npcDisplayName, mergedEntities);
      const mentioned = canonicalEntities.filter(e => entityMentionedInText(e, sceneText));
      const mentionOrdered = mentioned.slice().sort((a, b) => {
        const ia = sceneText.indexOf(textOf(a.name));
        const ib = sceneText.indexOf(textOf(b.name));
        return (ia < 0 ? Infinity : ia) - (ib < 0 ? Infinity : ib);
      });
      const activeMention = textOf(mentionOrdered[0]?.name || '');
      if (activeMention && !isLikelyNpcTitle(activeMention)) {
        resolvedName = activeMention;
        npcDisplayName = activeMention;
      }
      const lastCast = ensureArray(estateData?.meta?.lastCast)
        .map(n => canonicalizeNpcName(n, canonicalEntities))
        .filter(n => n && !isLikelyNpcTitle(n) && n !== (personaName || textOf(estateData?.meta?.personaName || '')));
      const presentNames = uniqueTexts(mentioned.map(e => textOf(e.name)), 3);
      const candidateEntities = canonicalEntities;
      const wardrobeOf = (key) => (editsData?.wardrobe && typeof editsData.wardrobe === 'object' ? editsData.wardrobe[key] : null);
      const npcCandidates = candidateEntities
        .map((e) => {
          const w = wardrobeOf(e.key);
          const classified = ensureArray(entityAssetsData?.byEntity?.[e.key]).map(a => ({
            name: textOf(a?.name || a?.key || ''),
            key: textOf(a?.key || ''),
            sourceType: textOf(a?.sourceType || 'character')
          })).filter(a => a.key);
          const portraitLike = classified.find(a => /portrait|standing|neutral|default|casual|bust|face|전신|반신|초상|기본/i.test(a.name));
          const thumbRef = w?.thumbnail?.key
            ? { name: textOf(w.thumbnail.name || ''), key: textOf(w.thumbnail.key) }
            : (w?.defaultOutfit?.assetKey
              ? { name: textOf(w.defaultOutfit.assetName || w.defaultOutfit.name || ''), key: textOf(w.defaultOutfit.assetKey) }
              : (portraitLike ? { name: portraitLike.name, key: portraitLike.key } : null));
          const prefixes = ensureArray(entityAssetsData?.prefixesByEntity?.[e.key]).map(p => textOf(p).toLowerCase()).filter(Boolean);
          const trusted = classified.filter(a => {
            if (thumbRef?.key && a.key === thumbRef.key) return true;
            const n = a.name.toLowerCase();
            if (prefixes.some(p => p && n.includes(p))) return true;
            return /neutral|normal|default|smile|happy|sad|angry|shy|cold|surprised|blink|talk|portrait|standing|bust|face|casual|uniform|outfit|dress|coat|jacket|전신|반신|초상|표정/i.test(a.name);
          }).slice(0, 16);
          const assets = thumbRef
            ? [{ name: thumbRef.name, key: thumbRef.key, sourceType: 'character' }, ...trusted.filter(a => a.key !== thumbRef.key)]
            : trusted;
          const assetKeys = uniqueTexts([
            ...assets.map(a => a.key),
            w?.thumbnail?.key,
            w?.defaultOutfit?.assetKey,
            ...ensureArray(w?.situationalOutfits).map(o => o.assetKey)
          ], 12).filter(Boolean);
          return {
            name: textOf(e.name),
            key: textOf(e.key || ''),
            aliases: ensureArray(e.aliases).map(a => textOf(a)).filter(Boolean),
            mentions: Number(e.mentions || 0),
            lastSeen: Number(e.lastSeen || 0),
            location: textOf(e.location || ''),
            present: e.virtual === true || presentNames.includes(textOf(e.name)),
            assetKeys,
            assets,
            thumbnail: thumbRef,
            outfitName: textOf(w?.defaultOutfit?.name || '')
          };
        })
        .sort((a, b) => Number(b.present) - Number(a.present) || b.mentions - a.mentions || b.lastSeen - a.lastSeen)
        .slice(0, 12);
      const presentCast = npcCandidates.filter(c => c.present).slice(0, 3);
      const entityText = summarizeEntity(entityObj);
      const relationText = summarizeRelation(relNpc || relUser, '관계');
      const reverseRelation = summarizeRelation(relUser, '상대가 보는 나');
      const worldText = summarizeWorld(worldData || estateData);
      const euMemoryText = ensureArray(euData?.recentTurns).slice(-6)
        .map(t => textOf(t?.summary || t?.text || ''))
        .filter(Boolean)
        .map(t => strOr(t, 120))
        .join(' / ');
      const memoryText = summarizeMemory(memSnap, turns, hits) || (euMemoryText ? `최근 기억: ${euMemoryText}` : '');
      const euText = summarizeEu(euData);
      const storyText = summarizeStory(storyData);
      const affinity = Number(relNpc?.score ?? relUser?.score ?? 50);
      const trust = Number(relNpc?.trust ?? relUser?.trust ?? 50);
      const tension = Number(relNpc?.tension ?? relUser?.tension ?? 20);
      const stage = textOf(relNpc?.stage || relUser?.stage || '');
      const mood = textOf(entityObj?.mood || entityObj?.health || '');
      const hostile = /hostile|broken|적대|경계|위험|분노/i.test(`${stage} ${mood}`) || affinity < 28;
      const warm = /warm|close|trust|호의|친밀|연인|애정/i.test(stage) || affinity >= 68;
      const sources = {
        entity: Boolean(entity || estateData),
        world: Boolean(worldData),
        memory: Boolean(memSnap || memoryRows(turns).length || euMemoryText),
        story: Boolean(storyData),
        eu: Boolean(euData)
      };
      const contextText = [
        '[LIBRA 실제 데이터 — 코어·장기기억에서 읽은 사실. 임의로 바꾸거나 무시하지 말 것]',
        entityText ? `[NPC]\n${entityText}` : `[NPC]\n이름: ${npcDisplayName}`,
        relationText ? `[관계]\n${relationText}${reverseRelation ? `\n${reverseRelation}` : ''}` : '',
        effectList.length ? `[상태 효과]\n${effectList.join(', ')}` : '',
        worldText ? `[세계]\n${worldText}` : '',
        storyText ? `[스토리 작가]\n${storyText}` : '',
        memoryText ? `[장기기억]\n${memoryText}` : '',
        euText ? `[확장 세계]\n${euText}` : ''
      ].filter(Boolean).join('\n');
      const data = {
        scopeId,
        npcName: npcDisplayName,
        npcCandidates,
        presentCast,
        wardrobe: editsData?.wardrobe || null,
        personaName,
        entity: entityObj,
        estate: estateData || null,
        world: worldData || null,
        story: storyData || null,
        relation: relNpc || relUser || null,
        reverseRelation: relUser || null,
        effects: effectList,
        memory: { snapshot: memSnap || null, turns: memoryRows(turns), hits: memoryRows(hits) },
        eu: euData || null,
        contextText: contextText.slice(0, 3600),
        sources,
        bias: {
          affinity: Number.isFinite(affinity) ? affinity : 50,
          trust: Number.isFinite(trust) ? trust : 50,
          tension: Number.isFinite(tension) ? tension : 20,
          stage,
          hostile,
          warm,
          guardBias: Math.round((50 - (Number.isFinite(affinity) ? affinity : 50)) / 6),
          patienceBias: Math.round(((Number.isFinite(affinity) ? affinity : 50) - 50) / 6),
          trustBias: Math.round(((Number.isFinite(trust) ? trust : 50) - 50) / 6)
        }
      };
      cache.set(key, { at: Date.now(), data });
      if (cache.size > 24) {
        const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (oldest) cache.delete(oldest[0]);
      }
      return data;
    };
    const clear = () => cache.clear();
    // Entity Core의 장면 복장 해석기를 그대로 호출한다. 정사/탈의 신호가 있으면
    // 친밀·노출 복장을 우선하고, 장소만으로 노출 복장을 고르는 오탐은 코어가 막는다.
    const resolveSceneOutfit = async (scopeId, name = '', userText = '') => {
      try {
        const svc = serviceOf(sdk, 'entityCore', 'LIBRA_EntityCoreAPI');
        if (typeof svc?.resolveSceneOutfit !== 'function') return null;
        const res = await withTimeout(svc.resolveSceneOutfit(scopeId, name, userText), 2600, null);
        return res && typeof res === 'object' ? res : null;
      } catch (_) {
        return null;
      }
    };
    return { read, clear, resolveSceneOutfit };
  };

  // ─────────────────────────────────────────────────────────────
  // 3. LIBRA 보조 모델 연출기 (자유 입력 분류 + JEV 판결 종속 서술)
  // ─────────────────────────────────────────────────────────────
  const FALLBACK_LINES = Object.freeze({
    accept: ['…좋아. 그렇게 하자.', '…그 말, 믿어볼게.', '…네가 거기까지 말했으니.'],
    warm: ['…그래, 조금 더 말해 봐.', '…오늘은 유난히 솔직하네.', '…그렇게 보니, 나도 마음이 놓인다.'],
    flustered: ['…잠깐, 그런 말을 갑자기 하면…', '…표정, 관리해야 하는데.', '…자꾸 그렇게 보면, 나도…'],
    hesitate: ['…쉽게 대답할 수 있는 말이 아니야.', '…잠깐, 생각할 시간을 줘.', '…그렇게 물으면, 나는…'],
    deflect: ['…그보다 다른 얘기부터 하자.', '…지금 그게 중요한가?', '…흘려듣기엔 너무 무거운 말이네.'],
    ignore: ['…….', '…말할 가치도 없네.', '…됐어.'],
    refuse: ['…싫어. 그 이상은 안 돼.', '…선을 넘지 마.', '…내 답은 정해져 있어.'],
    hostile: ['…그만해. 더는 못 참아.', '…한 번 더 그러면, 각오해.', '…지금 물러나.'],
    alert: ['…방금, 뭔가 이상했어.', '…숨기지 마. 티가 났어.', '…누구한테 들었지?'],
    overwhelmed: ['…하아… 잠깐만.', '…이건, 예상 밖이야.', '…그렇게까지 하면, 나는…'],
    peak: ['…더는, 참을 수 없어.', '…지금, 아무 말도 하지 마.', '…이대로, 조금만.']
  });
  const fallbackDialogueFor = (jev = {}, session = {}) => {
    const stance = textOf(jev.stance || 'hesitate');
    const voice = ensureArray(session.context?.entity?.voice?.samples)
      .map(s => textOf(s?.text || s))
      .filter(Boolean)
      .slice(-4);
    const pool = [...ensureArray(FALLBACK_LINES[stance]), ...voice];
    if (!pool.length) return '…….';
    const base = Number(session.turn || 0) + textOf(session.npcName || '').length + stance.length;
    for (let i = 0; i < pool.length; i += 1) {
      const line = pool[(base + i) % pool.length];
      if (line && line !== session.lastDialogue) {
        session.lastDialogue = line;
        return line;
      }
    }
    return pool[0];
  };

  const sameSpeaker = (a, b) => {
    const x = textOf(a).toLowerCase();
    const y = textOf(b).toLowerCase();
    if (!x || !y) return false;
    return x === y || x.includes(y) || y.includes(x);
  };
  const looksLikeUserLine = (line, session = {}) => {
    const s = textOf(line);
    if (!s) return false;
    const persona = textOf(session.context?.personaName || '');
    if (persona && new RegExp(`^(?:${escapeRe(persona)}|\\{\\{user\\}\\}|유저|플레이어)\\s*[:：]`, 'i').test(s)) return true;
    if (/^\{\{user\}\}/i.test(s)) return true;
    if (persona && new RegExp(`^${escapeRe(persona)}\\s*(?:은|는|이|가|에게|한테)`, 'i').test(s) && /(?:나는|내가|제가|나를|내게)/.test(s)) return true;
    return false;
  };
  const createAuxNarrator = (sdk) => {
    const bestCounter = (cart, npcTactic = '') => {
      const table = COUNTER_TABLE[cart.id]?.[npcTactic] || {};
      const entries = Object.entries(table)
        .filter(([t]) => cart.tactics.includes(t))
        .sort((a, b) => b[1] - a[1]);
      return entries[0]?.[0] || '';
    };
    const fallbackChoices = (cart, npcTactic = '') => {
      const picks = [];
      const add = (t) => {
        if (t && cart.tactics.includes(t) && !picks.includes(t)) picks.push(t);
      };
      add(bestCounter(cart, npcTactic));
      add(cart.tactics.includes('observe') ? 'observe' : cart.tactics.find(t => /inspect|listen|gaze|guard|hide/.test(t)));
      cart.tactics.forEach(add);
      return picks.slice(0, 3).map((t, i) => ({
        text: `${cart.tacticLabels[t] || t} 쪽으로 움직인다`,
        tactic: t,
        risk: Number((0.25 + i * 0.18).toFixed(2)),
        sincerity: 0.65
      }));
    };

    const classifyFreeInput = async (session, rawText) => {
      const cart = CARTRIDGES[session.cartridgeId];
      const clean = strOr(rawText, 320);
      const godmodRe = /(갑자기\s*굴복|강제로\s*사랑|무조건\s*승낙|세뇌|즉사시킨다|방어력을\s*0|마음을\s*바꾸게\s*한다|무력화시켜\s*버린다|auto\s*win|falls?\s+in\s+love\s+instantly)/i;
      const localGodmod = godmodRe.test(clean);

      if (!sdk.isConnected()) {
        return { tactic: cart.tactics[0], risk: 0.42, sincerity: 0.62, godmod: localGodmod, label: clean.slice(0, 14), rawText: clean };
      }

      const sys = [
        '너는 RP 인터랙티브 게임 입력 분류기다. 절대 성공/실패를 판정하지 마라.',
        `현재 장르: ${cart.label}, 허용 전술: ${cart.tactics.join(', ')}`,
        '유저 입력이 NPC의 의사·감정·생사를 임의로 강제 조작(신적 개입)하려 하면 godmod=true로 표기하라.',
        'JSON 객체만 출력: {"tactic":"...","risk":0.1~0.9,"sincerity":0.1~0.9,"godmod":false,"label":"12자이내요약"}'
      ].join('\n');
      const user = [
        session.contextText ? `[LIBRA 데이터]\n${session.contextText}` : '',
        `상황: ${session.sceneSummary}`,
        `유저 입력: ${clean}`
      ].filter(Boolean).join('\n\n');
      const parsed = await callLlmJson(sdk, sys, user, { title: '입력 의도 분석', label: 'game-weaver:input', maxTokens: 180, temperature: 0.2, timeoutMs: 6000 });
      const tactic = cart.tactics.includes(parsed?.tactic) ? parsed.tactic : cart.tactics[0];
      return {
        tactic,
        risk: Number.isFinite(Number(parsed?.risk)) ? clamp(Number(parsed.risk), 0.1, 0.9) : 0.42,
        sincerity: Number.isFinite(Number(parsed?.sincerity)) ? clamp(Number(parsed.sincerity), 0.1, 0.9) : 0.62,
        godmod: Boolean(parsed?.godmod) || localGodmod,
        label: strOr(parsed?.label || clean, 16),
        rawText: clean
      };
    };

    const narrateOpening = async (session) => {
      const cart = CARTRIDGES[session.cartridgeId];
      const contextText = session.contextText || '';
      const voice = ensureArray(session.context?.entity?.voice?.samples).slice(-2).map(s => textOf(s?.text || s)).filter(Boolean);
      if (!sdk.isConnected()) {
        return {
          narration: `${session.npcName}과의 ${cart.label} 국면이 열렸다. 공기가 팽팽하게 가라앉는다.`,
          dialogue: voice[0] || (cart.id === 'intimacy' ? '…가까이 와. 서두르진 마.' : (cart.id === 'combat' ? '준비됐어? 봐주지 않을 거야.' : '자, 어디 말해 봐.')),
          choices: fallbackChoices(cart)
        };
      }
      const sys = [
        `너는 비주얼 노벨 스타일 인터랙티브 장면 연출가다. 상대 NPC는 "${session.npcName}"이다.`,
        `장르: ${cart.label} (${cart.desc})`,
        ensureArray(session.cast).length > 1 ? `[등장 인물] ${session.cast.join(', ')}. 화자는 ${session.activeNpc || session.npcName}이다. 다른 인물은 지문이나 짧은 반응으로만 등장시키고, 유저 페르소나는 등장인물로 쓰지 마라.` : '',
        '[상호작용 우선] 이 장면의 상호작용 대상은 유저(페르소나)다. NPC는 유저에게 말하고 반응한다. NPC끼리 직접 대화하거나 신체 접촉·관계를 진행하지 마라. 다른 NPC는 배경·짧은 반응만 한다.',
        cart.id === 'deep_intimacy' ? '합의된 성인 장면의 도입부다. 아직 성교로 바로 뛰지 말고, 접촉·시선·호흡·긴장을 단계적으로 쌓는다. 상대의 반응을 확인하며 시작한다.' : '',
        '직전 본챗 맥락과 아래 LIBRA 실제 데이터를 반영해, 이 인물이 지금 이 장면에서 할 법한 오프닝 지문(1~2문장)과 첫 대사(1~3문장)를 쓴다.',
        '[화자 분리 — 절대 규칙]',
        `- "dialogue"는 반드시 NPC(${session.activeNpc || session.npcName})가 실제로 말하는 대사만 쓴다.`,
        `- 유저(페르소나: ${textOf(session.context?.personaName || '나')})의 대사·속마음·질문·대답을 "dialogue"에 넣지 마라. 유저의 첫 행동/대사는 "choices"로만 제시한다.`,
        '- "narration"은 3인칭 지문이며, 유저의 대사를 직접 인용하지 않는다.',
        '대사는 설명이 아니라 실제로 소리 내어 하는 말이어야 한다. 성격·관계·기분·말투 예시를 반영하고, 뻔한 템플릿 대사를 쓰지 마라.',
        '이야기를 끝내지 말고 다음 행동을 기다리는 여지를 남긴다.',
        `반드시 JSON만 출력: {"speaker":"${session.activeNpc || session.npcName}","narration":"...","dialogue":"NPC가 실제로 하는 말","choices":[{"text":"유저가 고를 행동/대사","target":"${session.activeNpc || session.npcName}","tactic":"${cart.tactics.join('|')}","risk":0.25~0.75,"sincerity":0.4~0.85}]}`
      ].join('\n');
      const user = [
        contextText ? `[LIBRA 실제 데이터]\n${contextText}` : '',
        `직전 본챗 맥락:\n${session.sceneSummary || '둘이 마주 서 있다.'}`
      ].filter(Boolean).join('\n\n');
      const parsed = await callLlmJson(sdk, sys, user, { title: `${cart.label} 장면 오프닝`, label: 'game-weaver:opening', maxTokens: 480, temperature: 0.78, timeoutMs: 15000 });
      if (parsed && (parsed.narration || parsed.dialogue)) {
        const speakerOk = sameSpeaker(parsed.speaker, session.activeNpc || session.npcName);
        const safeDialogue = speakerOk && !looksLikeUserLine(parsed.dialogue, session)
          ? strOr(parsed.dialogue, 320)
          : '';
        const choices = ensureArray(parsed.choices).slice(0, 3).map((c, idx) => ({
          text: strOr(c?.text, 90),
          target: textOf(c?.target || ''),
          tactic: cart.tactics.includes(c?.tactic) ? c.tactic : cart.tactics[idx % cart.tactics.length],
          risk: Number.isFinite(Number(c?.risk)) ? clamp(Number(c.risk), 0.15, 0.85) : 0.35,
          sincerity: Number.isFinite(Number(c?.sincerity)) ? clamp(Number(c.sincerity), 0.2, 0.9) : 0.65
        })).filter(c => c.text);
        return {
          narration: strOr(parsed.narration, 280),
          dialogue: safeDialogue || voice[0] || fallbackDialogueFor({ stance: 'hesitate' }, session),
          choices: choices.length ? choices : fallbackChoices(cart)
        };
      }
      return {
        narration: `${session.npcName}의 시선이 이쪽을 향한다. 이제 선택에 따라 장면의 결과가 갈린다.`,
        dialogue: voice[0] || fallbackDialogueFor({ stance: 'hesitate' }, session),
        choices: fallbackChoices(cart)
      };
    };

    const narrateTurn = async (session, action, jev) => {
      const cart = CARTRIDGES[session.cartridgeId];
      const jevLine = strOr(jev.npcLine || '', 220);
      const npcLabel = jev.npcLabel || '';
      const contextText = session.contextText || '';
      const recent = session.transcript.slice(-4).map(t => `${t.speaker}: ${t.text}`).join('\n');
      const gaugeLine = cart.gauges.map(g => `${g.label}=${jev.gauges[g.key]}`).join(', ');
      const toneGuide = session.tone === 'mature'
        ? '감각적이고 농밀한 성인 드라마/로맨스 톤으로 호흡·시선·온도와 감정선을 생생히 묘사하되 메타 설명은 쓰지 않는다.'
        : '몰입감 있는 비주얼 노벨 톤으로 표정·호흡·공기감을 짧고 선명하게 묘사한다.';
      const fallbackDialogue = jevLine || fallbackDialogueFor(jev, session);
      const fallback = {
        narration: `${session.npcName}의 표정이 변하며 ${jev.stanceMeta.label} 기색이 분명해진다.`,
        dialogue: fallbackDialogue,
        choices: fallbackChoices(cart, jev.npcTactic)
      };
      if (!sdk.isConnected()) return fallback;

      const targetName = session.actionTarget || session.activeNpc || session.npcName;
      const observers = ensureArray(session.observers).filter(n => n && n !== targetName);
      const sys = [
        `너는 풀스크린 ADV 인터랙티브 게임 연출 작가다. 이번 턴의 대상 NPC는 "${targetName}"이다.`,
        '[LOCKED JEV VERDICT — 절대 번복·순화·임의 변경 금지]',
        `- 확정 반응 스탠스: ${jev.stance} (${jev.stanceMeta.label})`,
        `- MUST DO: ${jev.stanceMeta.mustDo}`,
        `- MUST NOT DO: ${jev.stanceMeta.mustNotDo}`,
        `- 장르/페이즈: ${cart.label} / ${jev.phase} (${gaugeLine})`,
        ensureArray(session.cast).length > 1 ? `- 등장 인물: ${session.cast.join(', ')} / 이번 대상·화자: ${targetName}. 유저 페르소나는 등장인물로 쓰지 마라.` : '',
        `- 이번 유저 행동이 향한 대상: ${targetName}`,
        observers.length
          ? `- 관찰자: ${observers.join(', ')}. 먼저 관찰자의 반응을 지문 한 문장으로만 짧게 서술한 뒤, 곧바로 대상(${targetName})의 반응과 대사로 넘어간다. 관찰자에게 dialogue를 주거나, 관찰자가 키스·접촉을 받은 것처럼 쓰지 마라. 관찰자가 대상의 반응을 대신하지 않는다.`
          : '',
        `- 이번 턴의 주 반응과 대사는 오직 ${targetName}의 것이다. ${observers.length ? `관찰자(${observers.join(', ')})는 지문 한 문장 이하로만. ` : ''}대상이 아닌 인물의 이름으로 dialogue를 쓰지 마라.`,
        '- 상호작용 우선: 이 장면의 대상은 유저(페르소나)다. NPC는 유저에게 말하고 반응한다. NPC끼리 직접 대화하거나 신체 접촉·관계를 진행하지 마라. 다른 NPC는 배경·짧은 반응만 한다.',
        jev.npcSource === 'llm' ? `- JEV 판정 LLM이 고른 NPC 행동: ${npcLabel || jev.npcTactic}` : '',
        jevLine ? `- JEV가 확정한 NPC 대사: "${jevLine}"` : '',
        jev.godmodBlocked ? '- 유저가 비현실적 강제 개입을 시도했다. NPC는 이를 차갑게 무시하거나 단호히 일축한다.' : '',
        jev.status === 'finished' ? `- 이번 턴으로 장면 종료 확정: ${OUTCOME_LABEL[jev.outcome] || jev.outcome}` : '',
        `- 이번 턴 호흡: ${jev.pace === 'slow' ? '느리게. 감각·침묵·시선·호흡을 충분히 남긴다.' : (jev.pace === 'fast' ? '짧고 빠르게. 대사와 반응을 끊어친다.' : '자연스럽게. 지문과 대사의 리듬을 섞는다.')} 모든 턴을 같은 속도로 쓰지 마라.`,
        cart.id === 'deep_intimacy' ? '합의된 성인 장면이다. 접촉→고조→결합→여운의 단계와 속도를 지킨다. 상대의 호흡·떨림·시선·감정 변화를 중심으로 묘사하고, 망설임·거절 신호가 나오면 즉시 속도를 낮추거나 멈춘다. 노골적인 저속 표현보다 감각과 감정의 밀도를 우선한다.' : '',
        toneGuide,
        '아래 [LIBRA 실제 데이터]의 성격·관계·기분·말투·최근 기억을 반영해 이 인물만의 반응을 쓴다.',
        'JEV가 확정한 대사가 있으면 그 의미와 말투를 유지한다. 필요하면 자연스럽게 다듬되 다른 대사로 갈아치우지 마라.',
        '[화자 분리 — 절대 규칙]',
        `- "speaker"와 "dialogue"는 반드시 이번 대상 NPC(${targetName})의 것이어야 한다.`,
        `- 유저(페르소나: ${textOf(session.context?.personaName || '나')})의 대사·속마음·질문·대답을 "dialogue"에 넣지 마라. 유저의 말은 입력창/선택지로만 들어간다.`,
        '- "narration"은 3인칭 지문이며, 유저의 대사를 직접 인용하지 않는다.',
        '직전 대사와 같은 문장을 반복하지 마라. 이번 유저 입력에 직접 반응하라.',
        '장면을 전부 해결하지 말고, 다음 선택을 기다리는 긴장을 남긴다.',
        `반드시 JSON만 출력: {"speaker":"${targetName}","narration":"1~2문장 지문","dialogue":"NPC가 실제로 하는 말 1~3문장","emotion":"neutral|happy|shy|angry|surprised|cold|sad","motion":"lean_in|nod|fluster|step_back|turn_away|ignore|recoil|lunge|snap|tremble|climax|guard","choices":[{"text":"유저가 고를 다음 행동/대사","target":"${targetName}","tactic":"${cart.tactics.join('|')}","risk":0.2~0.8,"sincerity":0.3~0.9}]}`
      ].filter(Boolean).join('\n');

      const user = [
        contextText ? `[LIBRA 실제 데이터]\n${contextText}` : '',
        `장면 배경: ${session.sceneSummary}`,
        recent ? `직전 대화:\n${recent}` : '',
        `이번 유저 입력: ${action.rawText || action.label} (전술:${cart.tacticLabels[action.tactic] || action.tactic}, 템포:${action.tempo || 3})`,
        `행동 대상: ${session.actionTarget || session.activeNpc || session.npcName}${ensureArray(session.observers).length ? ` / 관찰자: ${session.observers.join(', ')}` : ''}`,
        `JEV 판정: ${jev.stanceMeta.label} / NPC 행동: ${npcLabel || '없음'} / 판정 출처: ${jev.npcSource || 'local'}`,
        jevLine ? `JEV 확정 대사: "${jevLine}"` : '',
        `위 판정 그대로 연기하고, 이 인물다운 실제 대사와 다음 선택지 3개를 작성하라.`
      ].filter(Boolean).join('\n\n');

      const parsed = await callLlmJson(sdk, sys, user, { title: `${cart.label} 장면 연출`, label: 'game-weaver:turn', maxTokens: 520, temperature: 0.78, timeoutMs: 15000 });
      if (parsed && (parsed.narration || parsed.dialogue)) {
        const choices = ensureArray(parsed.choices).slice(0, 3).map((c, idx) => ({
          text: strOr(c?.text, 90),
          target: textOf(c?.target || ''),
          tactic: cart.tactics.includes(c?.tactic) ? c.tactic : cart.tactics[idx % cart.tactics.length],
          risk: Number.isFinite(Number(c?.risk)) ? clamp(Number(c.risk), 0.15, 0.85) : 0.35,
          sincerity: Number.isFinite(Number(c?.sincerity)) ? clamp(Number(c.sincerity), 0.2, 0.9) : 0.65
        })).filter(c => c.text);
        const speakerOk = sameSpeaker(parsed.speaker, targetName);
        const parsedDialogue = strOr(parsed.dialogue, 340);
        const safeParsed = speakerOk && !looksLikeUserLine(parsedDialogue, session) ? parsedDialogue : '';
        const dialogue = jevLine
          ? (safeParsed && safeParsed.includes(jevLine) ? safeParsed : jevLine)
          : (safeParsed || fallbackDialogueFor(jev, session));
        return {
          narration: strOr(parsed.narration, 300),
          dialogue,
          emotion: textOf(parsed.emotion || ''),
          motion: textOf(parsed.motion || ''),
          choices: choices.length ? choices : fallbackChoices(cart, jev.npcTactic)
        };
      }
      return fallback;
    };

    return { classifyFreeInput, narrateOpening, narrateTurn, fallbackChoices, bestCounter };
  };

  // ─────────────────────────────────────────────────────────────
  // 4. 유사 Live2D WebGL 스테이지 (16x24 메쉬 + 픽셀 차분 깜빡임/립싱크 + 스프링 물리)
  // ─────────────────────────────────────────────────────────────
  class PseudoLive2DRenderer {
    constructor(canvas, fallbackImgEl, doc) {
      this.canvas = canvas;
      this.fallbackImg = fallbackImgEl;
      this.doc = doc;
      this.gl = null;
      try {
        this.gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
      } catch (_) {}
      this.useWebGL = Boolean(this.gl);
      this.textures = new Map();
      this.blinkTex = null;
      this.talkTex = null;
      this.currentEmotion = 'neutral';
      this.prevEmotion = 'neutral';
      this.crossfade = 1.0;

      this.spring = { x: 0, vx: 0, y: 0, vy: 0, rot: 0, vrot: 0, zoom: 1, vzoom: 0 };
      this.target = { x: 0, y: 0, rot: 0, zoom: 1 };

      this.params = {
        breathRate: 1.0, breathAmp: 1.0,
        blush: 0, sweat: 0, shake: 0,
        tempoPulse: 0, talking: false,
        pointerX: 0, pointerY: 0,
        rimColor: [0.85, 0.72, 0.48]
      };

      this.time = 0;
      this.nextBlinkAt = 3.0;
      this.blinkAlpha = 0;
      this.talkAlpha = 0;
      this.rafId = 0;
      this.destroyed = false;

      if (this.useWebGL) this._initGL();
    }

    _initGL() {
      const gl = this.gl;
      const vs = `
        attribute vec2 a_pos;
        attribute vec2 a_uv;
        uniform float u_time;
        uniform float u_breathRate;
        uniform float u_breathAmp;
        uniform vec2  u_offset;
        uniform float u_rot;
        uniform float u_zoom;
        uniform vec2  u_pointer;
        uniform float u_velX;
        varying vec2 v_uv;

        void main() {
          vec2 p = a_pos;
          float yNorm = a_uv.y;
          float anchor = smoothstep(0.96, 0.42, yNorm);
          float chestMask = exp(-pow((yNorm - 0.52) / 0.18, 2.0));
          float headMask = smoothstep(0.46, 0.08, yNorm);
          float edgeMask = abs(a_uv.x - 0.5) * 2.0 * anchor;

          float bChest = sin(u_time * 2.1 * u_breathRate) * 0.011 * u_breathAmp;
          float bHead  = sin(u_time * 2.1 * u_breathRate - 0.65) * 0.008 * u_breathAmp;

          p.y += (bChest * chestMask + bHead * headMask);
          p.x += p.x * (bChest * 0.85 * chestMask);

          float sway = sin(u_time * 0.85) * 0.011 * headMask;
          p.x += sway + u_pointer.x * 0.024 * headMask - u_velX * 0.11 * edgeMask;
          p.y += u_pointer.y * 0.014 * headMask;

          float c = cos(u_rot), s = sin(u_rot);
          vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
          rp = rp * u_zoom + u_offset;

          gl_Position = vec4(rp, 0.0, 1.0);
          v_uv = a_uv;
        }
      `;
      const fs = `
        precision mediump float;
        varying vec2 v_uv;
        uniform sampler2D u_texCur;
        uniform sampler2D u_texPrev;
        uniform sampler2D u_texPatch;
        uniform float u_mix;
        uniform float u_patchAlpha;
        uniform float u_blush;
        uniform float u_sweat;
        uniform vec3  u_rimColor;

        void main() {
          vec4 cCur  = texture2D(u_texCur, v_uv);
          vec4 cPrev = texture2D(u_texPrev, v_uv);
          vec4 col = mix(cPrev, cCur, u_mix);

          if (u_patchAlpha > 0.01) {
            vec4 patchCol = texture2D(u_texPatch, v_uv);
            float pa = patchCol.a * u_patchAlpha;
            col.rgb = mix(col.rgb, patchCol.rgb, pa);
            col.a = max(col.a, pa);
          }

          if (u_blush > 0.01 && col.a > 0.05) {
            float dL = length((v_uv - vec2(0.43, 0.27)) * vec2(1.4, 2.2));
            float dR = length((v_uv - vec2(0.57, 0.27)) * vec2(1.4, 2.2));
            float mask = (smoothstep(0.16, 0.0, dL) + smoothstep(0.16, 0.0, dR)) * u_blush * 0.34;
            col.rgb = mix(col.rgb, vec3(0.98, 0.34, 0.46), clamp(mask, 0.0, 0.45));
          }

          if (u_sweat > 0.05 && col.a > 0.1) {
            float sheen = smoothstep(0.42, 0.16, length((v_uv - vec2(0.5, 0.48)) * vec2(1.4, 1.0)));
            col.rgb += vec3(0.14, 0.12, 0.13) * sheen * u_sweat * 0.35;
          }

          float edge = smoothstep(0.12, 0.92, col.a) * (1.0 - smoothstep(0.84, 1.0, col.a));
          col.rgb += u_rimColor * edge * 0.34;
          gl_FragColor = col;
        }
      `;
      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(prog);
      this.prog = prog;

      const cols = 16, rows = 24;
      const verts = [];
      const indices = [];
      for (let y = 0; y <= rows; y += 1) {
        for (let x = 0; x <= cols; x += 1) {
          const u = x / cols;
          const v = y / rows;
          verts.push(u * 2 - 1, (1 - v) * 2 - 1, u, v);
        }
      }
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
          const i = y * (cols + 1) + x;
          indices.push(i, i + 1, i + cols + 1, i + 1, i + cols + 2, i + cols + 1);
        }
      }
      this.indexCount = indices.length;
      this.vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      this.ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    }

    _makeTexture(source) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      return tex;
    }

    _syncCanvasAspect(img) {
      if (!img || !this.canvas) return;
      const nw = img.naturalWidth || img.width || 640;
      const nh = img.naturalHeight || img.height || 900;
      if (!nw || !nh) return;
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(nw, nh));
      const cw = Math.max(256, Math.round(nw * scale));
      const ch = Math.max(256, Math.round(nh * scale));
      if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw;
        this.canvas.height = ch;
      }
    }

    _extractDiffPatch(baseImg, altImg, yMinRatio, yMaxRatio) {
      if (!this.doc || !baseImg || !altImg) return null;
      const bw = baseImg.naturalWidth || baseImg.width;
      const bh = baseImg.naturalHeight || baseImg.height;
      const aw = altImg.naturalWidth || altImg.width;
      const ah = altImg.naturalHeight || altImg.height;
      if (!bw || !bh || Math.abs(bw / bh - aw / ah) > 0.08) return null;

      try {
        const w = Math.min(512, bw);
        const h = Math.max(1, Math.round((bh / bw) * w));
        const c1 = this.doc.createElement('canvas');
        const c2 = this.doc.createElement('canvas');
        c1.width = c2.width = w;
        c1.height = c2.height = h;
        const ctx1 = c1.getContext('2d');
        const ctx2 = c2.getContext('2d');
        ctx1.drawImage(baseImg, 0, 0, w, h);
        ctx2.drawImage(altImg, 0, 0, w, h);
        const d1 = ctx1.getImageData(0, 0, w, h).data;
        const d2 = ctx2.getImageData(0, 0, w, h).data;
        const out = ctx2.createImageData(w, h);
        const od = out.data;

        let changed = 0;
        let total = 0;
        const yMin = Math.floor(h * yMinRatio);
        const yMax = Math.ceil(h * yMaxRatio);

        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const idx = (y * w + x) * 4;
            const diff = Math.abs(d1[idx] - d2[idx]) + Math.abs(d1[idx + 1] - d2[idx + 1]) + Math.abs(d1[idx + 2] - d2[idx + 2]);
            if (d1[idx + 3] > 20 || d2[idx + 3] > 20) {
              total += 1;
              if (diff > 55) changed += 1;
            }
            if (y >= yMin && y <= yMax && diff > 42 && d2[idx + 3] > 20) {
              od[idx] = d2[idx];
              od[idx + 1] = d2[idx + 1];
              od[idx + 2] = d2[idx + 2];
              od[idx + 3] = Math.min(255, Math.round((diff - 35) * 3.5));
            }
          }
        }
        if (!total || changed / total > 0.26 || changed < 18) return null;
        ctx2.putImageData(out, 0, 0);
        return this._makeTexture(c2);
      } catch (_) {
        return null;
      }
    }

    async loadEmotions(emotionUrlMap = {}) {
      const entries = Object.entries(emotionUrlMap).filter(([, url]) => Boolean(url));
      for (const [emo, url] of entries) {
        const img = await new Promise((resolve) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = () => resolve(null);
          el.src = url;
        });
        if (!img) continue;
        if (this.useWebGL) {
          try {
            const tex = this._makeTexture(img);
            this.textures.set(emo, { tex, img, url });
          } catch (_) {
            this.useWebGL = false;
            this.textures.set(emo, { tex: null, img, url });
          }
        } else {
          this.textures.set(emo, { tex: null, img, url });
        }
      }
      if (!this.textures.has('neutral') && this.textures.size) {
        this.currentEmotion = this.textures.keys().next().value;
        this.prevEmotion = this.currentEmotion;
      }
      const primary = this.textures.get(this.currentEmotion);
      if (primary?.img) this._syncCanvasAspect(primary.img);

      if (this.useWebGL) {
        const base = this.textures.get('neutral') || this.textures.values().next().value;
        const blinkCand = this.textures.get('blink') || this.textures.get('shy') || this.textures.get('happy');
        const talkCand = this.textures.get('talk') || this.textures.get('surprised') || this.textures.get('happy');
        if (base?.img && blinkCand?.img && blinkCand !== base) {
          this.blinkTex = this._extractDiffPatch(base.img, blinkCand.img, 0.14, 0.36);
        }
        if (base?.img && talkCand?.img && talkCand !== base) {
          this.talkTex = this._extractDiffPatch(base.img, talkCand.img, 0.25, 0.45);
        }
      }
      this._syncFallbackImg();
    }

    applyJevVisual(visual = {}) {
      const nextEmo = this.textures.has(visual.emotion) ? visual.emotion : this.currentEmotion;
      if (nextEmo !== this.currentEmotion) {
        this.prevEmotion = this.currentEmotion;
        this.currentEmotion = nextEmo;
        this.crossfade = 0.0;
        const nextItem = this.textures.get(nextEmo);
        if (nextItem?.img) this._syncCanvasAspect(nextItem.img);
        this._syncFallbackImg();
      }
      this.params.breathRate = visual.breathRate ?? 1.0;
      this.params.breathAmp = visual.breathAmp ?? 1.0;
      this.params.blush = visual.blush ?? 0;
      this.params.sweat = visual.sweat ?? 0;
      this.params.shake = visual.shake ?? 0;
      this.params.tempoPulse = visual.tempoPulse ?? 0;
      this.target.zoom = visual.zoom ?? 1.0;
      this.target.x = 0; this.target.y = 0; this.target.rot = 0;

      switch (visual.motion) {
        case 'lean_in':   this.target.y = -0.02; this.spring.vzoom += 0.34; break;
        case 'nod':       this.spring.vy -= 0.42; break;
        case 'fluster':   this.spring.vx += 0.52; this.spring.vrot += 0.26; break;
        case 'step_back': this.target.y = 0.02; this.spring.vzoom -= 0.24; break;
        case 'turn_away': this.target.x = 0.07; this.target.rot = 0.03; break;
        case 'ignore':    this.target.x = 0.11; this.target.rot = 0.04; this.target.zoom = 0.94; break;
        case 'recoil':    this.spring.vx -= 0.82; this.spring.vzoom -= 0.32; break;
        case 'lunge':     this.spring.vzoom += 0.62; this.spring.vy += 0.32; break;
        case 'snap':      this.spring.vx += 0.36; this.spring.vzoom += 0.22; break;
        case 'tremble':   this.spring.vx += 0.40; this.spring.vy -= 0.28; break;
        case 'climax':    this.spring.vy += 0.52; this.spring.vzoom += 0.44; break;
        default: break;
      }
    }

    setTalking(on) { this.params.talking = Boolean(on); }
    setPointer(nx, ny) { this.params.pointerX = nx; this.params.pointerY = ny; }
    setRimColor(rgb) { if (Array.isArray(rgb) && rgb.length === 3) this.params.rimColor = rgb; }

    _syncFallbackImg() {
      if (!this.fallbackImg) return;
      const item = this.textures.get(this.currentEmotion);
      if (item?.url) this.fallbackImg.src = item.url;
      const hasImg = Boolean(item?.url);
      this.fallbackImg.style.display = (!this.useWebGL && hasImg) ? 'block' : 'none';
      this.canvas.style.display = (this.useWebGL && hasImg) ? 'block' : 'none';
    }

    start() {
      let last = nowMs();
      const tick = (now) => {
        if (this.destroyed) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        this.time += dt;
        this._stepPhysics(dt);
        this._draw();
        this.rafId = raf(tick);
      };
      this.rafId = raf(tick);
    }

    _stepPhysics(dt) {
      const k = 38, d = 7.5;
      const step = (val, vel, tgt) => {
        const a = (tgt - val) * k - vel * d;
        const nv = vel + a * dt;
        return [val + nv * dt, nv];
      };
      [this.spring.x, this.spring.vx] = step(this.spring.x, this.spring.vx, this.target.x);
      [this.spring.y, this.spring.vy] = step(this.spring.y, this.spring.vy, this.target.y);
      [this.spring.rot, this.spring.vrot] = step(this.spring.rot, this.spring.vrot, this.target.rot);
      [this.spring.zoom, this.spring.vzoom] = step(this.spring.zoom, this.spring.vzoom, this.target.zoom);

      if (this.crossfade < 1) this.crossfade = Math.min(1, this.crossfade + dt * 5.2);
      if (this.params.shake > 0) this.params.shake = Math.max(0, this.params.shake - dt * 2.4);

      if (this.time >= this.nextBlinkAt) {
        const elapsed = this.time - this.nextBlinkAt;
        if (elapsed < 0.07) this.blinkAlpha = elapsed / 0.07;
        else if (elapsed < 0.15) this.blinkAlpha = 1 - (elapsed - 0.07) / 0.08;
        else { this.blinkAlpha = 0; this.nextBlinkAt = this.time + 2.8 + Math.random() * 3.2; }
      }

      if (this.params.talking) {
        this.talkAlpha = 0.45 + 0.55 * Math.abs(Math.sin(this.time * 18));
        this.spring.y += Math.sin(this.time * 24) * 0.0016;
      } else {
        this.talkAlpha = Math.max(0, this.talkAlpha - dt * 8);
      }

      if (this.params.tempoPulse > 0) {
        this.spring.y += Math.sin(this.time * (3.5 + this.params.tempoPulse * 4.5)) * (0.002 + this.params.tempoPulse * 0.0028);
      }
    }

    _draw() {
      const sx = (Math.random() - 0.5) * 0.03 * this.params.shake;
      const sy = (Math.random() - 0.5) * 0.03 * this.params.shake;

      if (!this.useWebGL) {
        if (!this.fallbackImg) return;
        const b = 1 + Math.sin(this.time * 2.1 * this.params.breathRate) * 0.012 * this.params.breathAmp;
        this.fallbackImg.style.transform =
          `translate(${(this.spring.x + sx) * 140}px, ${(this.spring.y + sy) * 140}px) ` +
          `rotate(${this.spring.rot * 28}deg) scale(${this.spring.zoom}, ${this.spring.zoom * b})`;
        return;
      }

      const gl = this.gl;
      const cur = this.textures.get(this.currentEmotion);
      const prev = this.textures.get(this.prevEmotion) || cur;
      if (!cur?.tex) return;

      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.prog);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      const aPos = gl.getAttribLocation(this.prog, 'a_pos');
      const aUv = gl.getAttribLocation(this.prog, 'a_uv');
      gl.enableVertexAttribArray(aPos);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, cur.tex);
      gl.uniform1i(gl.getUniformLocation(this.prog, 'u_texCur'), 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, prev.tex);
      gl.uniform1i(gl.getUniformLocation(this.prog, 'u_texPrev'), 1);

      const useTalk = this.talkTex && this.talkAlpha > 0.05 && this.currentEmotion === 'neutral';
      const useBlink = !useTalk && this.blinkTex && this.blinkAlpha > 0.02 && this.currentEmotion === 'neutral';
      const patchTex = useTalk ? this.talkTex : (useBlink ? this.blinkTex : cur.tex);
      const patchAlpha = useTalk ? this.talkAlpha : (useBlink ? this.blinkAlpha : 0.0);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, patchTex);
      gl.uniform1i(gl.getUniformLocation(this.prog, 'u_texPatch'), 2);
      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_patchAlpha'), patchAlpha);

      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_time'), this.time);
      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_breathRate'), this.params.breathRate);
      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_breathAmp'), this.params.breathAmp);
      gl.uniform2f(gl.getUniformLocation(this.prog, 'u_offset'), this.spring.x + sx, this.spring.y + sy);
      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_rot'), this.spring.rot);
      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_zoom'), this.spring.zoom);
      gl.uniform2f(gl.getUniformLocation(this.prog, 'u_pointer'), this.params.pointerX, this.params.pointerY);
      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_velX'), this.spring.vx);
      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_mix'), this.crossfade);
      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_blush'), this.params.blush);
      gl.uniform1f(gl.getUniformLocation(this.prog, 'u_sweat'), this.params.sweat);
      gl.uniform3fv(gl.getUniformLocation(this.prog, 'u_rimColor'), this.params.rimColor);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    destroy() {
      this.destroyed = true;
      if (this.rafId) caf(this.rafId);
      if (this.gl) {
        try {
          this.textures.forEach((v) => { if (v?.tex) this.gl.deleteTexture(v.tex); });
          if (this.blinkTex) this.gl.deleteTexture(this.blinkTex);
          if (this.talkTex) this.gl.deleteTexture(this.talkTex);
          if (this.vbo) this.gl.deleteBuffer(this.vbo);
          if (this.ibo) this.gl.deleteBuffer(this.ibo);
          if (this.prog) this.gl.deleteProgram(this.prog);
        } catch (_) {}
      }
      this.textures.clear();
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 4-b. 다중 에셋 합성 스테이지
  //      base(몸/초상) + 표정(face/eyes/mouth) + 의상/소품 + 홍조/땀/눈물을
  //      한 화면에 겹쳐 합성한다. 단일 Live2D 에셋이 아니라 여러 에셋을 조합한다.
  // ─────────────────────────────────────────────────────────────
  class CompositeStage {
    constructor(containerEl, doc) {
      this.container = containerEl;
      this.doc = doc;
      this.cam = null;
      this.faceEls = new Map();
      this.extraEls = [];
      this.currentEmotion = 'neutral';
      this.time = 0;
      this.rafId = 0;
      this.destroyed = false;
      this.params = { blush: 0, sweat: 0, shake: 0, zoom: 1, x: 0, y: 0, rot: 0, breath: 1 };
    }
    _img(role, url, extra = '') {
      const img = this.doc.createElement('img');
      img.className = `gw3-layer gw3-${role} ${extra}`.trim();
      img.alt = '';
      img.draggable = false;
      img.src = url;
      return img;
    }
    async load(plan = {}) {
      if (!this.container) return;
      this.container.innerHTML = '';
      const cam = this.doc.createElement('div');
      cam.className = 'gw3-cam gw3-actor is-breathing';
      this.cam = cam;
      const baseUrl = textOf(plan.baseUrl);
      this.baseEmotions = plan.baseEmotions && typeof plan.baseEmotions === 'object' ? plan.baseEmotions : {};
      if (baseUrl) {
        this.baseEl = this._img('base', baseUrl);
        cam.appendChild(this.baseEl);
      }
      const faces = plan.faceUrls && typeof plan.faceUrls === 'object' ? plan.faceUrls : {};
      Object.entries(faces).forEach(([emo, url]) => {
        if (!url) return;
        const el = this._img('face', url, emo === 'neutral' ? '' : 'is-hidden');
        el.style.display = (emo === this.currentEmotion || emo === 'eyes' || emo === 'mouth') ? '' : 'none';
        this.faceEls.set(emo, el);
        cam.appendChild(el);
      });
      ensureArray(plan.outfitUrls).slice(0, 3).forEach((url) => {
        if (!url) return;
        const el = this._img('outfit', url);
        this.extraEls.push(el);
        cam.appendChild(el);
      });
      ensureArray(plan.propUrls).slice(0, 4).forEach((url, idx) => {
        if (!url) return;
        const el = this._img('prop', url);
        el.style.right = `${6 + idx * 3}%`;
        el.style.bottom = `${7 + idx * 2}%`;
        this.extraEls.push(el);
        cam.appendChild(el);
      });
      const effects = plan.effectUrls && typeof plan.effectUrls === 'object' ? plan.effectUrls : {};
      ['blush', 'sweat', 'tears'].forEach((role) => {
        const url = effects[role];
        if (!url) return;
        const el = this._img(role, url);
        el.dataset.role = role;
        this.extraEls.push(el);
        cam.appendChild(el);
      });
      this.container.appendChild(cam);
      this.start();
    }
    _setEmotion(emo) {
      if (!emo) return;
      const partKeys = new Set([...this.faceEls.keys()].filter(k => k === 'eyes' || k === 'mouth'));
      if (partKeys.size) {
        this.currentEmotion = emo;
        this.faceEls.forEach((el, key) => {
          const on = partKeys.has(key) || key === emo;
          el.style.opacity = on ? '1' : '0';
          el.style.display = on ? '' : 'none';
        });
        return;
      }
      if (this.faceEls.size && this.faceEls.has(emo)) {
        this.currentEmotion = emo;
        this.faceEls.forEach((el, key) => {
          const on = key === emo;
          el.style.opacity = on ? '1' : '0';
          el.style.display = on ? '' : 'none';
        });
        return;
      }
      if (this.baseEl && this.baseEmotions && this.baseEmotions[emo]) {
        this.currentEmotion = emo;
        this.baseEl.src = this.baseEmotions[emo];
        return;
      }
      if (this.faceEls.size && !this.faceEls.has(this.currentEmotion)) {
        const first = this.faceEls.keys().next().value;
        if (first) this._setEmotion(first);
      }
    }
    applyJevVisual(visual = {}) {
      this._setEmotion(visual.emotion);
      this.params.blush = clamp(Number(visual.blush || 0), 0, 1);
      this.params.sweat = clamp(Number(visual.sweat || 0), 0, 1);
      this.params.shake = clamp(Number(visual.shake || 0), 0, 1);
      this.params.zoom = Number.isFinite(Number(visual.zoom)) ? Number(visual.zoom) : 1;
      const motion = String(visual.motion || '');
      this.params.x = 0;
      this.params.y = 0;
      this.params.rot = 0;
      if (motion === 'lean_in') { this.params.zoom += 0.06; this.params.y = -0.02; }
      else if (motion === 'step_back') { this.params.zoom -= 0.05; this.params.y = 0.02; }
      else if (motion === 'turn_away' || motion === 'ignore') { this.params.x = 0.06; this.params.rot = 0.03; }
      else if (motion === 'lunge') { this.params.zoom += 0.1; this.params.y = -0.03; }
      else if (motion === 'recoil') { this.params.x = -0.05; this.params.zoom -= 0.06; }
      if (this.cam) this.cam.classList.toggle('is-shaking', this.params.shake > 0.3);
      this.extraEls.forEach((el) => {
        const role = el.dataset.role;
        if (role === 'blush') el.style.opacity = String(this.params.blush * 0.95);
        else if (role === 'sweat') el.style.opacity = String(this.params.sweat * 0.9);
        else if (role === 'tears') el.style.opacity = String(clamp((this.params.sweat - 0.55) * 2, 0, 0.9));
      });
    }
    setTalking(on) {
      if (this.cam) this.cam.classList.toggle('is-talking', Boolean(on));
    }
    setPointer(nx, ny) {
      if (!this.cam) return;
      this.params.x = clamp(Number(nx || 0) * 0.012, -0.02, 0.02);
      this.params.y = clamp(Number(ny || 0) * 0.008, -0.015, 0.015);
    }
    setRimColor(rgb) {
      if (this.cam && Array.isArray(rgb) && rgb.length === 3) {
        setCssVar(this.cam, '--gw3-rim', `rgb(${rgb.map(v => Math.round(clamp(v, 0, 1) * 255)).join(',')})`);
      }
    }
    start() {
      const tick = () => {
        if (this.destroyed) return;
        this.time += 0.016;
        if (this.cam) {
          const b = 1 + Math.sin(this.time * 1.7) * 0.004 * this.params.breath;
          this.cam.style.transform = `translate(${this.params.x * 100}%, ${this.params.y * 100}%) rotate(${this.params.rot}rad) scale(${this.params.zoom * b})`;
        }
        this.rafId = raf(tick);
      };
      this.rafId = raf(tick);
    }
    destroy() {
      this.destroyed = true;
      if (this.rafId) caf(this.rafId);
      if (this.container) this.container.innerHTML = '';
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 4-c. 다중 인물 무대
  //      장면에 실제로 등장한 인물을 각자 슬롯에 세우고, 발화자만 활성화한다.
  // ─────────────────────────────────────────────────────────────
  class MultiStage {
    constructor(containerEl, doc) {
      this.container = containerEl;
      this.doc = doc;
      this.actors = new Map();
      this.activeName = '';
      this.destroyed = false;
    }
    async _mount(actor) {
      if (!this.container || !actor || !actor.name || this.actors.has(actor.name)) return null;
      const slot = this.doc.createElement('div');
      slot.className = 'gw3-actor-slot';
      slot.dataset.actor = actor.name;
      let renderer = null;
      if (actor.layers && actor.layers.baseUrl) {
        const layers = this.doc.createElement('div');
        layers.className = 'gw3-layers is-on';
        slot.appendChild(layers);
        renderer = new CompositeStage(layers, this.doc);
        await renderer.load(actor.layers);
      } else {
        const initial = this.doc.createElement('div');
        initial.className = 'gw3-actor-initial';
        initial.textContent = textOf(actor.name).slice(0, 1);
        slot.appendChild(initial);
      }
      const label = this.doc.createElement('div');
      label.className = 'gw3-actor-name';
      label.textContent = actor.name;
      slot.appendChild(label);
      this.container.appendChild(slot);
      const entry = { slot, renderer, name: actor.name };
      this.actors.set(actor.name, entry);
      return entry;
    }
    async load(actors = []) {
      if (!this.container) return;
      this.container.innerHTML = '';
      this.container.classList.add('is-on');
      const list = ensureArray(actors).filter(a => a && a.name).slice(0, 3);
      if (!list.length) return;
      for (const actor of list) await this._mount(actor);
      this.setActive(list[0].name);
    }
    async addActor(actor) {
      if (!this.container || !actor || !actor.name || this.actors.has(actor.name)) return false;
      this.container.classList.add('is-on');
      const entry = await this._mount(actor);
      return Boolean(entry);
    }
    setActive(name) {
      const target = this.actors.has(name) ? name : (this.actors.keys().next().value || '');
      this.activeName = target;
      this.actors.forEach((actor, key) => {
        actor.slot.classList.toggle('is-active', key === target);
      });
    }
    applyJevVisual(visual = {}, name = '') {
      const actor = this.actors.get(name || this.activeName);
      if (actor?.renderer) actor.renderer.applyJevVisual(visual);
    }
    setTalking(on, name = '') {
      const target = name || this.activeName;
      this.actors.forEach((actor, key) => {
        if (actor.renderer) actor.renderer.setTalking(Boolean(on) && key === target);
      });
    }
    setPointer(nx, ny) {
      this.actors.forEach((actor) => { if (actor.renderer) actor.renderer.setPointer(nx, ny); });
    }
    setRimColor(rgb) {
      this.actors.forEach((actor) => { if (actor.renderer) actor.renderer.setRimColor(rgb); });
    }
    start() {}
    destroy() {
      this.destroyed = true;
      this.actors.forEach((actor) => { try { actor.renderer?.destroy?.(); } catch (_) {} });
      this.actors.clear();
      if (this.container) this.container.innerHTML = '';
    }
  }

  // ─────────────────────────────────────────────────────────────
  // 5. 풀스크린 "챗 안에 챗" 통합 무대 스타일
  // ─────────────────────────────────────────────────────────────
  const STAGE_CSS = `
  .gw2-overlay{position:fixed;inset:0;z-index:10060;background:#07090f;color:#eef0f6;font-family:var(--lb-font,sans-serif);display:flex;flex-direction:column;overflow:hidden;user-select:none}
  /* 로그·데이터 모달은 드래그 선택/복사가 가능해야 한다. */
  .gw2-overlay .gw2-modal-card,.gw2-overlay .gw2-modal-card *,.gw2-overlay .gw3-log-entry,.gw2-overlay .gw3-data-body{user-select:text;-webkit-user-select:text;cursor:auto}
  .gw2-overlay .gw2-modal-card ::selection{background:rgba(217,178,106,.4);color:#fff}
  .gw2-bg{position:absolute;inset:-32px;background-size:cover;background-position:center;filter:blur(9px) brightness(.56) saturate(1.12);transform:scale(1.06);transition:filter .6s,transform .6s;overflow:hidden}
  .gw2-bg::after{content:'';position:absolute;inset:0;pointer-events:none;background:
    radial-gradient(circle at 18% 24%, rgba(255,214,150,.22) 0 6px, transparent 18px),
    radial-gradient(circle at 82% 32%, rgba(255,190,120,.18) 0 8px, transparent 22px),
    radial-gradient(circle at 32% 76%, rgba(160,210,255,.14) 0 5px, transparent 16px),
    radial-gradient(circle at 70% 68%, rgba(255,150,180,.16) 0 7px, transparent 20px),
    radial-gradient(circle at 50% 18%, rgba(255,255,255,.12) 0 4px, transparent 14px);
    filter:blur(6px);animation:gw3-bokeh 14s ease-in-out infinite alternate}
  @keyframes gw3-bokeh{0%{transform:translate3d(0,0,0) scale(1)}100%{transform:translate3d(-12px,8px,0) scale(1.04)}}
  .gw2-vignette{position:absolute;inset:0;pointer-events:none;transition:background .5s}
  .gw2-hud{position:relative;z-index:4;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 18px;background:linear-gradient(180deg,rgba(7,9,15,.90),transparent)}
  .gw2-badge{padding:5px 11px;border-radius:999px;font-weight:700;font-size:12px;border:1px solid rgba(255,255,255,.18);background:rgba(15,18,28,.82)}
  .gw2-gauges{display:flex;flex:1;gap:10px;flex-wrap:wrap;min-width:220px}
  .gw2-g{min-width:110px;flex:1;max-width:200px}
  .gw2-g-top{display:flex;justify-content:space-between;font-size:11px;color:#cdd4e4;margin-bottom:3px}
  .gw2-g-bar{height:7px;border-radius:999px;background:rgba(255,255,255,.13);overflow:hidden}
  .gw2-g-fill{height:100%;transition:width .35s cubic-bezier(.22,1,.36,1)}
  .gw2-stage{position:relative;z-index:2;flex:1;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;min-height:0}
  .gw2-canvas,.gw2-fallback{max-height:min(74vh,700px);max-width:92vw;width:auto;height:auto;object-fit:contain;pointer-events:none}
  .gw2-initial{width:148px;height:148px;border-radius:50%;display:grid;place-items:center;font-size:56px;font-weight:700;margin:auto;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.22)}
  .gw2-stance-pill{position:absolute;top:14px;left:50%;transform:translateX(-50%);z-index:5;padding:6px 15px;border-radius:999px;background:rgba(10,13,22,.88);border:1px solid var(--gw2-accent,#d9b26a);font-size:12px;font-weight:700;opacity:0;transition:opacity .25s,transform .25s;pointer-events:none}
  .gw2-stance-pill.is-on{opacity:1;transform:translateX(-50%) translateY(4px)}
  .gw2-modal{position:fixed;inset:0;z-index:10070;display:none;align-items:center;justify-content:center;background:rgba(5,7,12,.72);padding:16px}
  .gw2-modal.is-on{display:flex}
  .gw2-modal-card{width:min(720px,94vw);max-height:min(86vh,calc(100vh - 32px));overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:20px 20px calc(20px + env(safe-area-inset-bottom,0px));border-radius:16px;background:#121622;border:1px solid #353d54}
  .gw2-modal[data-el="qte"] .gw2-modal-card{width:min(460px,94vw)}
  .gw2-modal[data-el="data-modal"] .gw2-modal-card>div:first-child,
  .gw2-modal[data-el="log-modal"] .gw2-modal-card>div:first-child{position:sticky;top:-20px;z-index:2;margin:-20px -20px 10px;padding:14px 20px;background:#121622;border-bottom:1px solid #2a3142}
  .gw2-qte-track{position:relative;height:18px;border-radius:999px;background:#090c14;border:1px solid #2b3246;margin:14px 0}
  .gw2-qte-zone{position:absolute;top:0;bottom:0;left:38%;width:24%;background:rgba(73,210,155,.45);border-radius:999px}
  .gw2-qte-marker{position:absolute;top:-3px;bottom:-3px;width:6px;background:#fff;border-radius:4px;box-shadow:0 0 10px #fff}
  .gw2-dock{position:relative;z-index:6;padding:10px 18px 16px;background:linear-gradient(0deg,rgba(7,9,15,.97) 68%,transparent)}
  .gw2-vn-box{max-width:960px;margin:0 auto 10px;padding:14px 18px;border-radius:14px;background:rgba(13,17,27,.88);border:1px solid rgba(255,255,255,.15);backdrop-filter:blur(10px);min-height:102px;cursor:pointer}
  .gw2-speaker{font-weight:700;font-size:14px;margin-bottom:4px;display:flex;justify-content:space-between;align-items:center}
  .gw2-narration{font-size:13px;color:#aeb7cc;font-style:italic;margin-bottom:6px;line-height:1.55}
  .gw2-dialogue{font-size:15px;color:#f4f6fb;line-height:1.65;min-height:24px}
  .gw2-controls{max-width:960px;margin:0 auto;display:flex;flex-direction:column;gap:8px}
  .gw2-choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px}
  .gw2-choice{text-align:left;padding:10px 13px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(21,26,40,.92);color:#eef0f6;cursor:pointer;font-size:13px;transition:transform .12s,border-color .15s}
  .gw2-choice:hover:not(:disabled){transform:translateY(-1px);border-color:var(--gw2-accent,#d9b26a)}
  .gw2-choice:disabled{opacity:.45;cursor:not-allowed}
  .gw2-input-row{display:flex;gap:8px;align-items:center}
  .gw2-input{flex:1;padding:10px 13px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(9,12,20,.92);color:#fff;font-size:13px;outline:none}
  .gw2-input:focus{border-color:var(--gw2-accent,#d9b26a)}
  .gw2-btn{padding:8px 13px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:#1b2132;color:#fff;font-size:13px;cursor:pointer}
  .gw2-btn.primary{background:var(--gw2-accent,#d9b26a);color:#141008;border-color:transparent;font-weight:700}
  .gw2-tempo{display:flex;align-items:center;gap:10px;font-size:12px;color:#f4b6c8}
  .gw2-log-item{padding:7px 0;border-bottom:1px dashed #2a3142;font-size:13px;line-height:1.5}
  .gw3-layers{position:absolute;inset:0;display:none;align-items:flex-end;justify-content:center;overflow:hidden;pointer-events:none}
  .gw3-layers.is-on{display:flex}
  .gw3-cast{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;pointer-events:none}
  .gw3-actor-slot{position:relative;flex:1 1 0;height:100%;display:flex;align-items:flex-end;justify-content:center;min-width:0;transition:opacity .3s,filter .3s,transform .3s}
  .gw3-actor-slot.is-active{filter:drop-shadow(0 0 14px rgba(217,178,106,.25))}
  .gw3-actor-slot:not(.is-active){opacity:.68;filter:brightness(.82) saturate(.9);transform:scale(.96);transform-origin:50% 100%}
  .gw3-actor-slot .gw3-layers{position:absolute;inset:0}
  .gw3-actor-slot .gw3-cam{height:min(64vh,620px);max-width:100%;aspect-ratio:3/4}
  .gw3-actor-slot:nth-child(3) .gw3-cam{height:min(56vh,540px)}
  .gw3-actor-name{position:absolute;bottom:6px;left:50%;transform:translateX(-50%);z-index:5;padding:3px 10px;border-radius:999px;background:rgba(8,12,20,.78);border:1px solid rgba(255,255,255,.18);font-size:11px;color:#dfe5f2;white-space:nowrap;max-width:90%;overflow:hidden;text-overflow:ellipsis}
  .gw3-actor-slot.is-active .gw3-actor-name{border-color:var(--gw2-accent,#d9b26a);color:#fff}
  .gw3-actor-initial{width:96px;height:96px;border-radius:50%;display:grid;place-items:center;font-size:36px;font-weight:700;margin:auto;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.22)}
  .gw3-cam{position:relative;height:min(72vh,680px);aspect-ratio:3/4;max-width:92vw;transform-origin:50% 85%;transition:filter .35s}
  .gw3-layer{position:absolute;left:50%;bottom:0;transform:translateX(-50%);max-height:100%;max-width:100%;object-fit:contain;transition:opacity .35s,filter .35s,transform .35s;will-change:transform,opacity}
  .gw3-base{height:100%;width:auto}
  .gw3-face{top:6%;bottom:auto;width:42%;height:auto}
  .gw3-eyes{top:16%;bottom:auto;width:28%;height:auto}
  .gw3-mouth{top:25%;bottom:auto;width:20%;height:auto}
  .gw3-outfit{inset:0;width:100%;height:100%;object-fit:contain}
  .gw3-prop{right:6%;bottom:7%;left:auto;width:24%;transform:none}
  .gw3-blush,.gw3-sweat,.gw3-tears{top:20%;bottom:auto;width:26%;height:auto;mix-blend-mode:soft-light;opacity:0}
  .gw3-actor.is-talking .gw3-face{animation:gw3-talk .16s infinite alternate}
  .gw3-actor.is-talking .gw3-mouth{animation:gw3-mouth .12s infinite alternate}
  .gw3-actor.is-shaking .gw3-cam{animation:gw3-shake .10s infinite}
  .gw3-actor.is-breathing .gw3-cam{animation:gw3-breath 3.4s ease-in-out infinite}
  @keyframes gw3-talk{from{transform:translateX(-50%) translateY(0)}to{transform:translateX(-50%) translateY(-2px)}}
  @keyframes gw3-mouth{from{transform:translateX(-50%) scaleY(.82)}to{transform:translateX(-50%) scaleY(1.08)}}
  @keyframes gw3-shake{0%{transform:translateX(-1px)}50%{transform:translateX(2px)}100%{transform:translateX(-1px)}}
  @keyframes gw3-breath{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-4px) scale(1.008)}}
  .gw3-timer-wrap{max-width:960px;margin:0 auto 6px;height:4px;background:rgba(255,255,255,.08);border-radius:999px;overflow:hidden;opacity:0;transition:opacity .2s}
  .gw3-timer-wrap.is-on{opacity:1}
  .gw3-timer-fill{height:100%;width:100%;background:linear-gradient(90deg,#49d29b,#f1c25b,#f37c7c);transition:width .1s linear}
  .gw3-wheel{display:flex;gap:6px;flex-wrap:wrap}
  .gw3-wheel-btn{padding:7px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(18,23,35,.9);color:#dfe5f2;font-size:12px;cursor:pointer}
  .gw3-wheel-btn:hover:not(:disabled){border-color:var(--gw2-accent,#d9b26a)}
  .gw3-wheel-btn.is-hot{border-color:var(--gw2-accent,#d9b26a);box-shadow:0 0 0 1px var(--gw2-accent,#d9b26a) inset;color:#fff}
  .gw3-wheel-btn.is-observe{color:#9fd7ff;border-color:rgba(126,200,255,.45)}
  .gw3-wheel-btn:disabled{opacity:.45;cursor:not-allowed}
  .gw3-intent{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:6;padding:6px 12px;border-radius:999px;background:rgba(8,12,20,.82);border:1px solid rgba(159,215,255,.45);color:#cfe9ff;font-size:12px;opacity:0;transition:opacity .25s;pointer-events:none;max-width:80vw;text-align:center}
  .gw3-intent.is-on{opacity:1}
  .gw3-targets{display:flex;gap:4px;flex-wrap:wrap;align-items:center}
  .gw3-target-btn{padding:5px 9px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(18,23,35,.9);color:#c9d2e3;font-size:11px;cursor:pointer}
  .gw3-target-btn.is-on{border-color:var(--gw2-accent,#d9b26a);color:#fff;box-shadow:0 0 0 1px var(--gw2-accent,#d9b26a) inset}
  .gw3-data-body{font-size:12.5px;line-height:1.65;color:#c9d2e3;white-space:pre-wrap;word-break:break-word}
  .gw3-data-assets{margin:0 0 12px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);font-size:12px;line-height:1.6;white-space:normal}
  .gw3-data-assets>b{display:block;margin-bottom:4px;color:#eef0f6}
  .gw3-data-src{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
  .gw3-data-src span{padding:3px 8px;border-radius:999px;border:1px solid #2a3142;font-size:11px;color:#8f9ab0}
  .gw3-data-src span.on{border-color:#49d29b;color:#7fe0b8}
  .gw3-log-entry{padding:10px 0;border-bottom:1px dashed #2a3142}
  .gw3-log-meta{font-size:11px;color:#8f9ab0;margin-bottom:4px}
  .gw3-log-player{font-size:12.5px;color:#9fd7ff;margin-bottom:4px}
  .gw3-log-narration{font-size:13px;color:#b8c2d6;font-style:italic;line-height:1.55;margin-bottom:4px}
  .gw3-log-dialogue{font-size:13.5px;color:#f4f6fb;line-height:1.55}
  .gw3-tactic-hint{font-size:11px;color:#8f9ab0;margin:2px 0 0}
  `;

  const APP_CSS = `
  .gw-wrap{display:flex;flex-direction:column;gap:12px}
  .gw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
  .gw-cart{text-align:left;padding:12px;border-radius:12px;border:1px solid var(--lb-line2);background:var(--lb-panel2);color:var(--lb-text);cursor:pointer;display:flex;flex-direction:column;gap:5px}
  .gw-cart.is-on{border-color:var(--gw-c,var(--lb-gold));box-shadow:0 0 0 1px var(--gw-c,var(--lb-gold)) inset}
  .gw-cart-top{display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:14px}
  .gw-cart-desc{font-size:12px;color:var(--lb-muted);line-height:1.45}
  .gw-pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;border:1px solid var(--lb-line2);color:var(--lb-muted)}
  .gw-pill.hot{border-color:var(--lb-gold);color:var(--lb-gold)}
  .gw-quote{margin:0;padding:10px 12px;border-radius:10px;background:var(--lb-field);border-left:3px solid var(--lb-gold);font-size:13px;color:var(--lb-muted)}
  .gw-canon{padding:11px 13px;border-radius:11px;border:1px solid var(--lb-line2);background:var(--lb-field);margin-bottom:8px;font-size:13px}
  .gw-bar-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  `;

  // ─────────────────────────────────────────────────────────────
  // 6. 본챗 영속 정사 고정 (CanonBridge)
  // ─────────────────────────────────────────────────────────────
  const buildCanonSummaryText = (entry) => {
    const cart = CARTRIDGES[entry.cartridgeId] || CARTRIDGES.parley;
    const label = OUTCOME_LABEL[entry.outcome] || entry.outcome;
    return [
      `[${cart.icon} ${cart.label} 장면 확정 · ${label}]`,
      `상대: ${entry.npcName}`,
      entry.cast?.length > 1 ? `등장 인물: ${entry.cast.join(', ')}` : '',
      entry.keyBeats?.length ? `경위: ${entry.keyBeats.slice(-3).join(' → ')}` : '',
      entry.closingLine ? `결말: ${entry.closingLine}` : '',
      entry.jevSource ? `판정: JEV ${entry.jevSource === 'llm' ? 'LLM' : '규칙 폴백'}` : '',
      entry.dataSummary ? `데이터: ${strOr(entry.dataSummary, 260)}` : ''
    ].filter(Boolean).join('\n');
  };

  const buildCanonPromptBlocks = (st, currentTurn) => {
    const active = ensureArray(st.activeConsequences).filter(c => c && !c.dismissed && (currentTurn <= 0 || currentTurn <= Number(c.expiresTurn || 0)));
    if (!active.length) return [];
    const latest = active[0];
    const isImmediate = currentTurn <= 0 || currentTurn <= Number(latest.createdTurn || 0) + 1;

    const text = [
      '[GAME WEAVER CANON LOCK — 확정된 인터랙티브 장면 정사]',
      '아래 결과는 결정론적 JEV 판정과 유저 플레이로 확정된 사실이다. AI는 이 결과를 임의로 번복·순화·취소할 수 없다.',
      ...active.map((c, idx) => [
        `${idx + 1}. [${c.cartridgeLabel} · ${OUTCOME_LABEL[c.outcome] || c.outcome}] 상대: ${c.npcName}`,
        `   - 플레이 경위: ${ensureArray(c.keyBeats).slice(-5).join(' → ')}`,
        `   - 결말 장면: ${c.closingLine}`,
        c.outcome === 'failure'
          ? '   - 불변 규칙: 명백한 실패다. 거절·발각·피해·식어버린 분위기를 그대로 유지하며 다음 이야기를 이어가라.'
          : (c.outcome === 'success'
              ? '   - 불변 규칙: 명백한 성공이다. 확보한 약속·호감·기밀·친밀 여운을 다음 서사에 분명히 반영하라.'
              : '   - 불변 규칙: 대가가 따른 부분 성공이다. 얻은 성과와 남은 리스크를 함께 유지하라.')
      ].join('\n'))
    ].join('\n');

    return [{
      id: `${PLUGIN_ID}:canon`,
      tier: isImmediate ? 'live' : 'world',
      label: 'Game Weaver Canon Lock',
      priority: isImmediate ? 'required' : 'high',
      relevance: isImmediate ? 0.96 : 0.82,
      mustInclude: isImmediate,
      text
    }];
  };

  // ─────────────────────────────────────────────────────────────
  // 7. Manifest & Factory
  // ─────────────────────────────────────────────────────────────
  const manifest = {
    id: PLUGIN_ID,
    name: 'Game Weaver v3',
    version: PLUGIN_VERSION,
    apiVersion: '3.0',
    description: '전투·모험·잠입·암행·설득·데이트·정사·깊은 정사를 풀스크린 무대에서 플레이합니다. LLM이 NPC 행동을 미리 설계하고 JEV 판정 LLM이 매 턴 실제 행동·대사를 고르며, Entity Core·World Core·Expanded Universe·장기기억을 읽어 인물이 실제 데이터에 맞게 반응합니다. 몸/표정/의상/소품 에셋을 합성하고 결과를 본챗 정사로 고정합니다.',
    capabilities: ['memory:read', 'prompt:live', 'llm:aux', 'jev', 'storage:scoped', 'ipc:send', 'ui:slot'],
    allowedIpc: ['libra.entity.core', 'libra.world.core', 'libra.story.author', 'libra.expanded.universe'],
    permissions: [
      { id: 'db', label: 'DB 읽기', reason: '캐릭터·채팅·캐릭터 에셋(표정팩·의상·소품·배경) 조회' },
      { id: 'sendChat', label: '채팅 전송', reason: '확정된 장면 결과를 본챗으로 전송' }
    ],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: '정사 결과 프롬프트 고정', description: '확정된 게임 결과를 본챗 프롬프트에 지속 주입해 AI 번복을 막습니다.', section: '본챗 연동' },
      { key: 'canonTurns', type: 'number', defaultValue: 5, min: 1, max: 15, step: 1, label: '정사 유지 턴 수', description: '게임 종료 후 본챗에서 몇 턴 동안 확정 사실을 유지할지 설정합니다.', section: '본챗 연동' },
      { key: 'canonLock', type: 'boolean', defaultValue: true, label: '단판 잠금 (리롤 방지)', description: '같은 본챗 턴에서 결과를 다시 굴리지 못하도록 잠급니다.', section: '본챗 연동' },
      { key: 'tone', type: 'select', defaultValue: 'dramatic', label: '연출 문체/수위', section: '연출', options: [
        { value: 'dramatic', label: '감성 비주얼 노벨' },
        { value: 'mature', label: '농밀/성인 로맨스 톤' }
      ]},
      { key: 'difficultyBias', type: 'select', defaultValue: 'normal', label: 'JEV 판정 난이도', section: '연출', options: [
        { value: 'easy', label: '관대함' },
        { value: 'normal', label: '균형 (추천)' },
        { value: 'hard', label: '냉정함 (거절/실패 엄격)' }
      ]},
      { key: 'showAssets', type: 'boolean', defaultValue: true, label: '캐릭터 에셋 사용', description: 'RisuAI 캐릭터 이미지·표정팩·추가 에셋으로 무대를 구성합니다.', section: '시각 연출' },
      { key: 'compositeAssets', type: 'boolean', defaultValue: true, label: '다중 에셋 합성', description: '몸/표정/의상/소품/홍조·땀 파츠를 겹쳐 합성합니다. 끄면 단일 에셋 유사 Live2D로 표시합니다.', section: '시각 연출' },
      { key: 'removeWhiteBackground', type: 'boolean', defaultValue: true, label: '흰 배경 자동 제거', description: '캐릭터 에셋의 흰 배경을 투명하게 지웁니다. 원본 이미지를 그대로 보고 싶으면 끄세요.', section: '시각 연출' },
      { key: 'dataContext', type: 'boolean', defaultValue: true, label: 'LIBRA 코어 데이터 사용', description: 'Entity Core·World Core·Expanded Universe·장기기억을 읽어 NPC의 성격·관계·상태·세계 상황을 반영합니다.', section: '데이터 연동' },
      { key: 'jevLlm', type: 'boolean', defaultValue: true, label: 'JEV 실시간 LLM 판정', description: 'LLM이 미리 짠 NPC 행동 중 실제 행동과 대사를 JEV LLM이 매 턴 고릅니다. 끄면 규칙 기반으로만 판정합니다.', section: 'JEV' },
      { key: 'jevProfile', type: 'select', defaultValue: 'aux', label: 'JEV 판정 모델', description: 'JEV 판정에 쓸 LIBRA AI 연결 프로필입니다.', section: 'JEV', options: [
        { value: 'aux', label: '보조 모델 (추천)' },
        { value: 'primary', label: '주 모델' }
      ]},
      { key: 'jevTimeoutMs', type: 'number', defaultValue: 9000, min: 4000, max: 20000, step: 1000, label: 'JEV 판정 제한 시간 (ms)', description: '시간 안에 LLM 판정이 오지 않으면 규칙 기반으로 자동 폴백합니다.', section: 'JEV' },
      { key: 'turnTimer', type: 'boolean', defaultValue: false, label: '턴 제한 시간 사용', description: '선택지가 뜬 뒤 제한 시간이 지나면 자동으로 행동합니다. 긴장감을 높입니다.', section: '게임' },
      { key: 'turnTimerMs', type: 'number', defaultValue: 12000, min: 5000, max: 30000, step: 1000, label: '턴 제한 시간 (ms)', section: '게임' },
      { key: 'maxTurns', type: 'number', defaultValue: 8, min: 4, max: 16, step: 1, label: '장면 최대 턴 수', section: '연출' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 32 }
  };

  const factory = (sdk) => {
    let stopped = false;
    let activeStageClose = null;
    let dockDispose = null;
    let catalogCache = null;
    let catalogAt = 0;
    const fullAssetCache = new Map();
    const sceneCache = new Map();

    const jevDirector = createJevDirector(sdk);
    const narrator = createAuxNarrator(sdk);
    const contextBridge = createContextBridge(sdk);

    const settings = () => sdk.settings.getAll();
    const getDocSafe = () => { try { return getDoc(); } catch (_) { return null; } };

    const scopeKeyOf = async (ctx = {}) => {
      const unwrap = (v) => (v && typeof v === 'object' ? (v.scopeId || v.rawScopeId || v.scope?.scopeId || v.scope?.rawScopeId || '') : v);
      const direct = typeof ctx === 'string' ? textOf(ctx) : textOf(unwrap(ctx?.scopeId) || unwrap(ctx?.scope) || unwrap(ctx));
      if (direct) return direct;
      try {
        const sc = await sdk.memory.getScope();
        return textOf(sc?.rawScopeId || sc?.scopeId) || 'global';
      } catch (_) {
        return 'global';
      }
    };

    const defaultState = () => ({
      v: 2,
      selectedCartridge: 'auto',
      selectedNpc: '',
      selectedCast: [],
      activeConsequences: [],
      history: [],
      lockedTurnIdx: -1,
      lastSeenTurnIdx: 0,
      updatedAt: 0
    });

    const loadState = async (scopeId) => {
      const raw = await sdk.storage.getItem(STATE_KEY, scopeId).catch(() => null);
      const base = defaultState();
      if (!isObj(raw)) return base;
      return {
        ...base,
        ...raw,
        selectedCartridge: (raw.selectedCartridge === 'auto' || CARTRIDGE_ORDER.includes(raw.selectedCartridge)) ? raw.selectedCartridge : 'auto',
        selectedCast: ensureArray(raw.selectedCast).map(n => textOf(n)).filter(Boolean).slice(0, 3),
        activeConsequences: ensureArray(raw.activeConsequences).filter(isObj).slice(0, 8),
        history: ensureArray(raw.history).filter(isObj).slice(0, 40)
      };
    };

    const saveState = async (scopeId, st) => {
      const next = { ...defaultState(), ...st, updatedAt: Date.now() };
      await sdk.storage.setItem(STATE_KEY, next, scopeId).catch(() => null);
      return next;
    };

    // ── 고해상도 캐릭터 표정/배경 에셋 로더 ──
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
      return { name: displayName, key, extension, sourceType: textOf(obj?.sourceType || sourceType || 'character') };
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
        const ch = typeof api.getCharacterFromIndex === 'function'
          ? await api.getCharacterFromIndex(ci).catch(() => null)
          : (typeof api.getCharacter === 'function' ? await api.getCharacter().catch(() => null) : null);
        if (ch) {
          ensureArray(ch.emotionImages).forEach(a => push(a, 'character-emotion'));
          ensureArray(ch.additionalAssets).forEach(a => push(a, 'character'));
          if (ch.image) push({ name: `${textOf(ch.name || 'portrait')}.png`, key: ch.image, sourceType: 'character-portrait' }, 'character-portrait');
        }
      } catch (_) {}
      return out;
    };

    const getCatalog = async (force = false) => {
      if (!force && catalogCache && (Date.now() - catalogAt) < 15000) return catalogCache;
      catalogCache = await collectAssets();
      catalogAt = Date.now();
      return catalogCache;
    };

    const bytesToBase64 = (u8) => {
      try {
        if (typeof btoa === 'function') {
          let s = '';
          const chunk = 0x8000;
          for (let i = 0; i < u8.length; i += chunk) {
            s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
          }
          return btoa(s);
        }
        if (typeof Buffer !== 'undefined') return Buffer.from(u8).toString('base64');
      } catch (_) {}
      return '';
    };

    const loadFullAsset = async (asset) => {
      const key = textOf(asset?.key);
      if (!key || stopped) return '';
      if (fullAssetCache.has(key)) return fullAssetCache.get(key);
      const ext = String(asset?.extension || (/\.([a-z0-9]{2,5})$/i.exec(key)?.[1] || 'png')).toLowerCase();
      const mime = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
      if (/^data:/i.test(key)) { fullAssetCache.set(key, key); return key; }

      const api = getHostApi();
      if (!api || typeof api.readImage !== 'function') return '';
      const stripped = key.replace(/^assets[\\/]/i, '');
      const base = key.split(/[\\/]/).pop() || '';
      const candidates = uniqueTexts([key, stripped, base], 4);
      for (const candidate of candidates) {
        const raw = await api.readImage(candidate).catch(() => null);
        if (!raw) continue;
        let url = '';
        if (typeof raw === 'string') {
          url = /^data:/i.test(raw.trim()) ? raw.trim() : `data:${mime};base64,${raw.trim()}`;
        } else {
          let u8 = null;
          if (raw instanceof Uint8Array) u8 = raw;
          else if (raw instanceof ArrayBuffer) u8 = new Uint8Array(raw);
          else if (ArrayBuffer.isView(raw)) u8 = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
          else if (Array.isArray(raw)) u8 = new Uint8Array(raw);
          else if (raw?.type === 'Buffer' && Array.isArray(raw.data)) u8 = new Uint8Array(raw.data);
          if (u8?.length) {
            const b64 = bytesToBase64(u8);
            if (b64) url = `data:${mime};base64,${b64}`;
          }
        }
        if (url) {
          if (fullAssetCache.size > 24) fullAssetCache.clear();
          fullAssetCache.set(key, url);
          return url;
        }
      }
      return '';
    };

    const imageSizeOf = (url) => new Promise((resolve) => {
      try {
        if (typeof Image === 'undefined' || !url) return resolve(null);
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || img.width || 0, h: img.naturalHeight || img.height || 0 });
        img.onerror = () => resolve(null);
        img.src = url;
      } catch (_) {
        resolve(null);
      }
    });

    const overlayInfoOf = (url) => new Promise((resolve) => {
      try {
        const doc = getDocSafe();
        if (!doc || typeof Image === 'undefined' || !url) return resolve(null);
        const img = new Image();
        img.onload = () => {
          try {
            const w = 64;
            const h = 64;
            const canvas = doc.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext && canvas.getContext('2d');
            if (!ctx) return resolve(null);
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const px = ctx.getImageData(0, 0, w, h).data;
            let transparent = 0;
            let white = 0;
            for (let i = 0; i < px.length; i += 4) {
              const a = px[i + 3];
              if (a < 250) transparent += 1;
              else if (px[i] > 244 && px[i + 1] > 244 && px[i + 2] > 244) white += 1;
            }
            const total = w * h;
            resolve({
              w: img.naturalWidth || img.width || 0,
              h: img.naturalHeight || img.height || 0,
              transparentRatio: transparent / total,
              whiteRatio: white / total
            });
          } catch (_) {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = url;
      } catch (_) {
        resolve(null);
      }
    });

    const backdropCache = new Map();
    const removeWhiteBackdrop = async (url) => {
      const key = textOf(url);
      if (!key) return url;
      if (backdropCache.has(key)) return backdropCache.get(key);
      const info = await overlayInfoOf(url);
      if (!info || info.whiteRatio < 0.16 || info.transparentRatio > 0.25) {
        backdropCache.set(key, url);
        return url;
      }
      try {
        const doc = getDocSafe();
        if (!doc || typeof Image === 'undefined') return url;
        const img = await new Promise((resolve) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => resolve(null);
          el.src = url;
        });
        if (!img) return url;
        const w = Math.min(512, img.naturalWidth || img.width || 512);
        const h = Math.max(1, Math.round(w * ((img.naturalHeight || img.height || 1) / (img.naturalWidth || img.width || 1))));
        const canvas = doc.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext && canvas.getContext('2d');
        if (!ctx) return url;
        ctx.drawImage(img, 0, 0, w, h);
        const image = ctx.getImageData(0, 0, w, h);
        const px = image.data;
        const nearWhite = (i) => px[i] > 232 && px[i + 1] > 232 && px[i + 2] > 232 && px[i + 3] > 0;
        const seen = new Uint8Array(w * h);
        const queue = [];
        const push = (x, y) => {
          if (x < 0 || y < 0 || x >= w || y >= h) return;
          const idx = y * w + x;
          if (seen[idx]) return;
          seen[idx] = 1;
          if (nearWhite(idx * 4)) queue.push(idx);
        };
        for (let x = 0; x < w; x += 1) { push(x, 0); push(x, h - 1); }
        for (let y = 0; y < h; y += 1) { push(0, y); push(w - 1, y); }
        for (let qi = 0; qi < queue.length; qi += 1) {
          const idx = queue[qi];
          const x = idx % w;
          const y = Math.floor(idx / w);
          px[idx * 4 + 3] = 0;
          push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
        }
        ctx.putImageData(image, 0, 0);
        const out = canvas.toDataURL('image/png');
        backdropCache.set(key, out);
        return out;
      } catch (_) {
        backdropCache.set(key, url);
        return url;
      }
    };

    const resolveCharacterAssets = async (npcName = '', opts = {}) => {
      const emotionUrls = {};
      const layers = { baseUrl: '', baseEmotions: {}, faceUrls: {}, outfitUrls: [], propUrls: [], effectUrls: {} };
      let bgUrl = '';
      if (settings().showAssets === false) return { emotionUrls, bgUrl, layers, composite: false };
      const catalog = await getCatalog();
      const noWhiteBg = settings().removeWhiteBackground === false;
      const maybeRemoveWhite = async (url) => (url && !noWhiteBg ? removeWhiteBackdrop(url) : url);
      const suppliedAssets = ensureArray(opts.assets).map(a => ({
        name: textOf(a?.name || a?.key || ''),
        key: textOf(a?.key || ''),
        sourceType: textOf(a?.sourceType || 'character')
      })).filter(a => a.key);
      if (!catalog.length && !suppliedAssets.length) return { emotionUrls, bgUrl, layers, composite: false };

      // ── 장면 적합 에셋 선택 ──
      // 리브 프롬(Leave)의 <hy-img>/<sr-img> 인라인 지시문과 Entity Core 복장 해석을 반영한다.
      // REGISTERED ASSET NAME FIDELITY: 공급된 에셋의 이름·키를 그대로 쓰며 새 이름을 창작하지 않는다.
      const cartridgeId = textOf(opts.cartridgeId || '');
      const deepIntimacy = cartridgeId === 'deep_intimacy';
      const intimacyScene = deepIntimacy || cartridgeId === 'intimacy';
      const normAssetKey = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[_\-\s.()]+/g, '');
      const sceneOutfitKey = textOf(opts.sceneOutfit?.assetKey || '');
      const sceneOutfitName = textOf(opts.sceneOutfit?.name || opts.sceneOutfitName || '');
      const sceneTagKey = textOf(opts.sceneAssetKey || '');
      const sceneTagOutfit = textOf(opts.sceneTagOutfit || '');
      const INTIMATE_ASSET_RE = /(?:누드|나체|전라|알몸|맨몸|탈의|반탈의|속옷|란제리|브래지어|팬티|정사|성관계|스킨십|애무|잠옷|파자마|슬립|nude|naked|topless|bottomless|lingerie|underwear|undress|sleepwear|pajama|nightgown|nsfw)/i;
      const isIntimateAsset = (a) => INTIMATE_ASSET_RE.test(`${a?.name || ''} ${a?.key || ''}`);
      const wardrobeEntry = opts.wardrobeEntry && typeof opts.wardrobeEntry === 'object' ? opts.wardrobeEntry : null;
      const assetKeyExt = (k) => (/\.([a-z0-9]{2,5})$/i.exec(textOf(k))?.[1] || 'png').toLowerCase();

      const BG_RE = /(?:^|[_\-\s])(bg|background|room|street|forest|night|bed|cafe|배경)(?:[_\-\s.]|$)/i;
      const EMO_PATTERNS = [
        ['neutral',   /neutral|normal|default|idle|기본|평온|무표정/i],
        ['happy',     /happy|smile|joy|laugh|warm|미소|기쁨|웃/i],
        ['shy',       /shy|blush|embarrass|fluster|love|arous|홍조|부끄|수줍|당황|흥분/i],
        ['angry',     /angry|mad|furious|annoy|hostile|화|분노|짜증|노려/i],
        ['surprised', /surprise|shock|panic|alert|놀람|경악|당혹/i],
        ['cold',      /cold|serious|stern|glare|bored|차가|냉정|정색|무시/i],
        ['sad',       /sad|cry|tear|hurt|슬픔|눈물|우울/i],
        ['blink',     /blink|closed|wink|눈감|감은/i],
        ['talk',      /talk|open|speak|mouth|말하|입벌/i]
      ];
      const ROLE_PATTERNS = {
        body: /(?:^|[_\-\s])(body|base|full|portrait|bust|전신|반신|초상)(?:[_\-\s.]|$)/i,
        face: /(?:^|[_\-\s])(face|expression|표정|얼굴)(?:[_\-\s.]|$)/i,
        eyes: /(?:^|[_\-\s])(eyes?|눈|눈동자)(?:[_\-\s.]|$)/i,
        mouth: /(?:^|[_\-\s])(mouth|lip|입)(?:[_\-\s.]|$)/i,
        outfit: /(?:^|[_\-\s])(outfit|costume|clothes|dress|armor|uniform|의상|복장|옷|갑옷)(?:[_\-\s.]|$)/i,
        prop: /(?:^|[_\-\s])(prop|weapon|sword|gun|item|무기|소품|도구|검|총)(?:[_\-\s.]|$)/i,
        blush: /(?:^|[_\-\s])(blush|홍조)(?:[_\-\s.]|$)/i,
        sweat: /(?:^|[_\-\s])(sweat|땀)(?:[_\-\s.]|$)/i,
        tears: /(?:^|[_\-\s])(tears?|cry|눈물)(?:[_\-\s.]|$)/i
      };
      const roleOf = (a) => Object.entries(ROLE_PATTERNS).find(([, re]) => re.test(a.name))?.[0] || '';
      const emoOf = (a) => EMO_PATTERNS.find(([, re]) => re.test(a.name))?.[0] || '';

      const bgAsset = catalog.find(a => BG_RE.test(a.name));
      if (bgAsset) bgUrl = await loadFullAsset(bgAsset);

      const npcClean = String(npcName || '').toLowerCase().trim();
      const sourceCatalog = suppliedAssets.length ? suppliedAssets : catalog;
      const sorted = sourceCatalog.filter(a => a !== bgAsset).sort((a, b) => {
        const am = npcClean && a.name.toLowerCase().includes(npcClean) ? 1 : 0;
        const bm = npcClean && b.name.toLowerCase().includes(npcClean) ? 1 : 0;
        return bm - am;
      });
      const isEmotionAsset = (a) => !roleOf(a) && (a.sourceType === 'character-emotion' || Boolean(emoOf(a)));
      const actorName = textOf(npcName).toLowerCase();
      const strict = opts.strict === true;
      const pool = suppliedAssets.length
        ? sorted
        : (strict && actorName ? sorted.filter(a => a.name.toLowerCase().includes(actorName)) : sorted);
      const emotionAssets = pool.filter(isEmotionAsset);
      const roleAssets = pool.filter(a => !isEmotionAsset(a) && roleOf(a));

      const picked = new Map();
      for (const [emo, re] of EMO_PATTERNS) {
        const hit = emotionAssets.find(a => re.test(a.name));
        if (hit) picked.set(emo, hit);
      }
      if (!picked.has('neutral')) {
        const portrait = pool.find(a => a.sourceType === 'character-portrait') || pool[0];
        if (portrait) picked.set('neutral', portrait);
      }
      await Promise.all(Array.from(picked.entries()).slice(0, 10).map(async ([emo, asset]) => {
        const url = await loadFullAsset(asset);
        if (url) emotionUrls[emo] = await maybeRemoveWhite(url);
      }));

      // 이름에 역할 키워드가 없어도, 기준 이미지보다 작은 표정 이미지는 얼굴 파츠로 자동 분류한다.
      const sized = {};
      await Promise.all(Object.entries(emotionUrls).map(async ([emo, url]) => {
        const s = await imageSizeOf(url);
        if (s) sized[emo] = s;
      }));
      const neutralSize = sized.neutral || sized[Object.keys(sized)[0]];
      const autoFaceUrls = {};
      if (neutralSize?.w && neutralSize?.h) {
        Object.entries(emotionUrls).forEach(([emo, url]) => {
          if (['neutral', 'blink', 'talk'].includes(emo)) return;
          const s = sized[emo];
          if (s && s.w > 0 && s.h > 0 && s.w <= neutralSize.w * 0.72 && s.h <= neutralSize.h * 0.72) {
            autoFaceUrls[emo] = url;
          }
        });
      }

      // 몸/베이스, 표정 파츠, 의상, 소품, 효과 파츠를 분리한다.
      const bodyAsset = roleAssets.find(a => roleOf(a) === 'body')
        || pool.find(a => a.sourceType === 'character-portrait' && !isEmotionAsset(a));
      const wardrobeKey = textOf(opts.thumbnail?.key) || '';
      const wardrobeUrl = wardrobeKey
        ? await loadFullAsset({ key: wardrobeKey, extension: assetKeyExt(wardrobeKey) })
        : '';

      // 기준 이미지 우선순위: 장면 태그 직접 키 → 장면 태그 복장 → Entity Core 복장 해석 → 친밀/탈의 에셋 → 몸/썸네일.
      let sceneBaseUrl = '';
      let sceneBaseName = '';
      let baseSource = 'default';
      if (sceneTagKey && suppliedAssets.some(a => a.key === sceneTagKey)) {
        sceneBaseUrl = await loadFullAsset({ key: sceneTagKey, extension: assetKeyExt(sceneTagKey) });
        sceneBaseName = textOf(suppliedAssets.find(a => a.key === sceneTagKey)?.name || sceneTagKey);
        if (sceneBaseUrl) baseSource = 'scene-tag';
      }
      if (!sceneBaseUrl && sceneTagOutfit) {
        const n = normAssetKey(sceneTagOutfit);
        const hit = n ? suppliedAssets.find(a => normAssetKey(a.name).includes(n) || normAssetKey(a.key).includes(n)) : null;
        if (hit) {
          sceneBaseUrl = await loadFullAsset(hit);
          sceneBaseName = textOf(hit.name);
          if (sceneBaseUrl) baseSource = 'scene-tag-outfit';
        }
      }
      if (!sceneBaseUrl && (sceneOutfitKey || sceneOutfitName)) {
        const byKey = sceneOutfitKey ? suppliedAssets.find(a => a.key === sceneOutfitKey) : null;
        const byName = !byKey && sceneOutfitName
          ? suppliedAssets.find(a => normAssetKey(a.name).includes(normAssetKey(sceneOutfitName)))
          : null;
        const chosen = byKey || byName || null;
        const keyToLoad = textOf(chosen?.key || sceneOutfitKey);
        if (keyToLoad) {
          sceneBaseUrl = await loadFullAsset({ key: keyToLoad, extension: assetKeyExt(keyToLoad) });
          sceneBaseName = textOf(chosen?.name || sceneOutfitName || keyToLoad);
          if (sceneBaseUrl) baseSource = 'scene-outfit';
        }
      }
      if (!sceneBaseUrl && intimacyScene) {
        // 코어가 장면 복장을 찾지 못한 깊은 정사 장면에서는 복장 목록의 친밀/탈의 복장을 먼저 승격한다.
        // (장면 복장이 이미 잡혔다면 그 장면 적합성을 존중하고 덮어쓰지 않는다.)
        const sitIntimate = deepIntimacy && wardrobeEntry
          ? ensureArray(wardrobeEntry.situationalOutfits)
            .filter(o => o && o.enabled !== false && textOf(o.assetKey)
              && isIntimateAsset({ name: [o.name, o.description, o.assetName].filter(Boolean).join(' ') }))
            .sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0))[0]
          : null;
        const intimateKey = textOf(sitIntimate?.assetKey || '');
        if (intimateKey) {
          sceneBaseUrl = await loadFullAsset({ key: intimateKey, extension: assetKeyExt(intimateKey) });
          sceneBaseName = textOf(sitIntimate.assetName || sitIntimate.name || intimateKey);
          if (sceneBaseUrl) baseSource = 'intimate-wardrobe';
        }
        if (!sceneBaseUrl) {
          // 복장 목록에 없으면 Entity Core가 분류한 에셋 중 친밀/탈의 에셋을 기준 이미지로 승격한다.
          const intimateAsset = suppliedAssets.find(isIntimateAsset) || null;
          if (intimateAsset) {
            sceneBaseUrl = await loadFullAsset(intimateAsset);
            sceneBaseName = textOf(intimateAsset.name || '');
            if (sceneBaseUrl) baseSource = 'intimate-asset';
          }
        }
      }
      const baseUrl = sceneBaseUrl || (bodyAsset ? await loadFullAsset(bodyAsset) : wardrobeUrl);
      if (!sceneBaseUrl) baseSource = bodyAsset ? 'body' : 'wardrobe';
      const faceParts = roleAssets.filter(a => ['face', 'eyes', 'mouth'].includes(roleOf(a)));
      const outfitAssets = roleAssets.filter(a => roleOf(a) === 'outfit');
      const propAssets = roleAssets.filter(a => roleOf(a) === 'prop');
      const effectAssets = roleAssets.filter(a => ['blush', 'sweat', 'tears'].includes(roleOf(a)));

      const faceUrls = {};
      if (faceParts.length) {
        await Promise.all(faceParts.slice(0, 10).map(async (a) => {
          const role = roleOf(a);
          const emo = emoOf(a) || (role === 'eyes' ? 'eyes' : (role === 'mouth' ? 'mouth' : 'neutral'));
          const key = role === 'face' ? (emo || 'neutral') : role;
          const url = await loadFullAsset(a);
          if (url) faceUrls[key] = url;
        }));
      }

      const finalFaceUrls = { ...autoFaceUrls, ...faceUrls };
      layers.baseUrl = baseUrl || emotionUrls.neutral || Object.values(emotionUrls)[0] || wardrobeUrl || '';
      layers.baseUrl = await maybeRemoveWhite(layers.baseUrl);
      if (Object.keys(finalFaceUrls).length) {
        layers.faceUrls = finalFaceUrls;
        layers.baseEmotions = {};
        if (emotionUrls.neutral) layers.baseEmotions.neutral = emotionUrls.neutral;
        if (emotionUrls.blink) layers.baseEmotions.blink = emotionUrls.blink;
        if (emotionUrls.talk) layers.baseEmotions.talk = emotionUrls.talk;
      } else {
        layers.baseEmotions = { ...emotionUrls };
      }
      await Promise.all(outfitAssets.slice(0, 3).map(async (a) => {
        const url = await loadFullAsset(a);
        if (url) layers.outfitUrls.push(url);
      }));
      await Promise.all(propAssets.slice(0, 4).map(async (a) => {
        const url = await loadFullAsset(a);
        if (url) layers.propUrls.push(url);
      }));
      await Promise.all(effectAssets.slice(0, 6).map(async (a) => {
        const role = roleOf(a);
        const url = await loadFullAsset(a);
        if (url && role) layers.effectUrls[role] = url;
      }));

      // 안전 합성: 투명 배경이 확인된 파츠만 겹친다. 흰 배경/불투명 초상이 얼굴 파츠로
      // 잘못 분류되어 큰 이미지 위에 붙는 문제를 막는다. 확인할 수 없으면 단일 에셋 모드로 둔다.
      const baseInfo = await overlayInfoOf(layers.baseUrl);
      const eligibleOverlay = async (url, kind = '') => {
        if (!url) return false;
        const info = await overlayInfoOf(url);
        if (!info) return typeof Image === 'undefined';
        if (info.transparentRatio <= 0.02) return false;
        if (baseInfo?.w && baseInfo?.h && info.w && info.h) {
          const areaRatio = (info.w * info.h) / (baseInfo.w * baseInfo.h);
          if (kind === 'face') {
            if (areaRatio > 0.30) return false;
            // 세로로 긴 전신/반신 초상을 얼굴 파츠로 오인해 위에 붙이는 것을 막는다.
            if (info.h > info.w * 1.5 && areaRatio > 0.14) return false;
          }
          if (kind === 'prop' && areaRatio > 0.5) return false;
        }
        return true;
      };
      const keptFaces = {};
      for (const [emo, url] of Object.entries(layers.faceUrls || {})) {
        const kind = (emo === 'eyes' || emo === 'mouth') ? 'part' : 'face';
        if (await eligibleOverlay(url, kind)) keptFaces[emo] = url;
      }
      layers.faceUrls = keptFaces;
      const keptOutfits = [];
      for (const url of layers.outfitUrls) {
        if (await eligibleOverlay(url, 'outfit')) keptOutfits.push(url);
      }
      layers.outfitUrls = keptOutfits;
      const keptProps = [];
      for (const url of layers.propUrls) {
        if (await eligibleOverlay(url, 'prop')) keptProps.push(url);
      }
      layers.propUrls = keptProps;
      const keptEffects = {};
      for (const [role, url] of Object.entries(layers.effectUrls || {})) {
        if (await eligibleOverlay(url, 'effect')) keptEffects[role] = url;
      }
      layers.effectUrls = keptEffects;
      if (!Object.keys(layers.faceUrls).length) {
        layers.faceUrls = {};
        layers.baseEmotions = { ...emotionUrls };
      }
      if (opts.composite === false) {
        layers.faceUrls = {};
        layers.outfitUrls = [];
        layers.propUrls = [];
        layers.effectUrls = {};
      }

      const composite = Boolean(
        layers.outfitUrls.length || layers.propUrls.length ||
        (Object.keys(layers.faceUrls).length > 0)
      );
      return { emotionUrls, bgUrl, layers, composite, baseSource, baseName: sceneBaseName };
    };

    // ── 본챗 장면 읽기 ──
    const plainChatText = (s) => String(s || '')
      .replace(/<((?:[a-z0-9_-]+[-_])?(?:thinking|think|statusdata|status|statusbar|hud|infobar))\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\{\{[^}]{0,80}\}\}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const readScene = async (scopeId, opts = {}) => {
      const cached = sceneCache.get(scopeId);
      if (!opts.force && cached && (Date.now() - cached.at) < 4000) return cached.data;
      const out = { text: '', lastAssistant: '', cast: [], charName: '', botName: '', lastTurnIdx: 0, sceneTags: [] };
      try {
        const api = getHostApi();
        if (api) {
          const ci = typeof api.getCurrentCharacterIndex === 'function' ? await api.getCurrentCharacterIndex().catch(() => 0) : 0;
          const chi = typeof api.getCurrentChatIndex === 'function' ? await api.getCurrentChatIndex().catch(() => 0) : 0;
          const ch = typeof api.getCharacterFromIndex === 'function'
            ? await api.getCharacterFromIndex(ci).catch(() => null)
            : (typeof api.getCharacter === 'function' ? await api.getCharacter().catch(() => null) : null);
          const chatObj = typeof api.getChatFromIndex === 'function'
            ? await api.getChatFromIndex(ci, chi).catch(() => null)
            : (ch?.chats?.[chi] || null);
          out.charName = textOf(ch?.name || '');
          out.botName = out.charName;
          const msgs = ensureArray(chatObj?.message || chatObj?.messages);
          out.lastTurnIdx = msgs.length;
          const tail = msgs.slice(-6).map(m => plainChatText(m?.data ?? m?.content ?? m?.text ?? '')).filter(Boolean);
          out.text = tail.join('\n').slice(-1800);
          const lastAsst = msgs.slice().reverse().find(m => m?.role === 'char' || m?.role === 'assistant');
          const rawLastAsst = String(lastAsst?.data ?? lastAsst?.content ?? lastAsst?.text ?? '');
          out.lastAssistant = plainChatText(rawLastAsst).slice(-420);
          // 리브 프롬(Leave) 인라인 비주얼 지시문(<hy-img outfit emotion place key/>)을 읽어
          // 무대 기준 에셋을 장면에 맞춘다. 등록된 이름·키를 그대로 쓰고 새 이름을 창작하지 않는다.
          out.sceneTags = parseSceneImageTags(rawLastAsst);
          const names = msgs.slice(-2)
            .filter(m => m?.role === 'char' || m?.role === 'assistant')
            .map(m => textOf(m?.name || ''))
            .filter(Boolean);
          out.cast = sanitizeCastList(names, 6);
        }
      } catch (_) {}
      sceneCache.set(scopeId, { at: Date.now(), data: out });
      return out;
    };

    const sendSummaryToChat = async (entry) => {
      const host = getHostApi();
      const text = buildCanonSummaryText(entry);
      if (host && typeof host.sendChat === 'function') {
        try { await host.sendChat(text); return { ok: true }; } catch (err) { return { ok: false, error: String(err?.message || err) }; }
      }
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return { ok: false, copied: true };
        }
      } catch (_) {}
      return { ok: false };
    };

    // ── 풀스크린 인터랙티브 스테이지 실행 ──
    const launchInteractiveStage = async (scopeId, cartridgeIdInput) => {
      const doc = getDocSafe();
      if (!doc?.body) return { ok: false, toast: '화면 DOM에 접근할 수 없습니다.' };

      const st = await loadState(scopeId);
      const cfg = settings();
      const scene = await readScene(scopeId, { force: true });
      const curTurn = scene.lastTurnIdx || st.lastSeenTurnIdx || 0;

      if (cfg.canonLock !== false && curTurn > 0 && st.lockedTurnIdx === curTurn) {
        return { ok: false, toast: '단판 잠금: 이 본챗 턴의 장면 결과는 이미 확정되었습니다. 다음 턴 진행 후 다시 열 수 있습니다.' };
      }

      const loading = doc.createElement('div');
      loading.className = 'gw2-overlay';
      loading.innerHTML = `<style>${STAGE_CSS}</style><div style="margin:auto;text-align:center;color:#aeb7cc;font-size:14px;line-height:1.7">LIBRA 코어 데이터와 캐릭터 에셋을 불러오는 중…</div>`;
      doc.body.appendChild(loading);

      const detected = detectCartridge(scene.text);
      const cartridgeId = CARTRIDGE_ORDER.includes(cartridgeIdInput)
        ? cartridgeIdInput
        : (st.selectedCartridge !== 'auto' ? st.selectedCartridge : detected.cartridgeId);
      const cart = CARTRIDGES[cartridgeId] || CARTRIDGES.parley;
      const npcSeedName = st.selectedNpc || (isLikelyNpcTitle(scene.charName) ? '' : scene.charName);
      const diffMap = { easy: -6, normal: 0, hard: 6 };
      const context = cfg.dataContext === false
        ? { contextText: '', bias: {}, sources: {} }
        : await contextBridge.read(scopeId, npcSeedName, scene.lastAssistant || scene.text);
      const resolvedNpcName = (textOf(context.npcName) && textOf(context.npcName) !== '상대')
        ? textOf(context.npcName)
        : (scene.cast.find(n => !isLikelyNpcTitle(n)) || (isLikelyNpcTitle(npcSeedName) ? '상대' : npcSeedName));
      const presentNames = ensureArray(context.presentCast).map(c => textOf(c.name)).filter(Boolean);
      const canonCastName = (n) => {
        const raw = textOf(n);
        if (!raw) return '';
        const candidates = ensureArray(context.npcCandidates);
        const exact = candidates.find(c => c.name === raw || c.key === raw);
        if (exact) return textOf(exact.name);
        const suffix = candidates
          .filter(c => c.name.length > raw.length && c.name.endsWith(raw) && raw.length >= 2)
          .sort((a, b) => a.name.length - b.name.length)[0];
        if (suffix) return textOf(suffix.name);
        return candidates.length ? '' : raw;
      };
      const sceneCast = ensureArray(scene.cast).map(canonCastName).filter(n => n && !isLikelyNpcTitle(n)
        && n !== textOf(scene.botName) && n !== textOf(scene.charName)
        && n !== textOf(context.personaName)
        && !/^(user|you|나|플레이어|\{\{user\}\})$/i.test(n));
      // 최근 두 메시지의 화자와 최신 장면에 실제로 언급된 인물을 합쳐, 침묵 중인 동석자도 무대에 남긴다.
      const autoCastNames = uniqueTexts([...sceneCast, ...presentNames], 3);
      const selectedCast = ensureArray(st.selectedCast).map(canonCastName).filter(n => n && autoCastNames.includes(n)).slice(0, 3);
      const castNames = selectedCast.length ? selectedCast : autoCastNames;
      const npcName = castNames.includes(resolvedNpcName) ? resolvedNpcName : (castNames[0] || '상대');
      const actorNames = uniqueTexts(castNames.length ? castNames : [npcName], 3);
      const bias = context.bias || {};
      const baseGauges = Object.fromEntries(cart.gauges.map(g => [g.key, g.init]));
      if (cart.id === 'parley') {
        baseGauges.patience = clamp(baseGauges.patience + Number(bias.patienceBias || 0), 0, 100);
        baseGauges.guard = clamp(baseGauges.guard + Number(bias.guardBias || 0), 0, 100);
      } else if (cart.id === 'date') {
        baseGauges.trust = clamp(baseGauges.trust + Number(bias.trustBias || 0) * 2, 0, 100);
        baseGauges.awkward = clamp(baseGauges.awkward + Number(bias.guardBias || 0), 0, 100);
      } else if (cart.id === 'intimacy') {
        baseGauges.sync = clamp(baseGauges.sync + Number(bias.trustBias || 0) * 2, 0, 100);
      } else if (cart.id === 'deep_intimacy') {
        baseGauges.sync = clamp(baseGauges.sync + Number(bias.trustBias || 0) * 2, 0, 100);
        baseGauges.heat = clamp(baseGauges.heat + Math.max(0, Number(bias.affinity || 50) - 50) * 0.3, 0, 100);
      } else if (cart.id === 'undercover') {
        baseGauges.suspicion = clamp(baseGauges.suspicion + Number(bias.guardBias || 0), 0, 100);
      }

      const activeNpcName = actorNames.includes(npcName) ? npcName : (actorNames[0] || '상대');
      const actorGauges = Object.fromEntries(actorNames.map(name => [name, { ...baseGauges }]));
      const session = {
        id: `sess_${Date.now()}`,
        scopeId,
        cartridgeId: cart.id,
        npcName: activeNpcName,
        cast: actorNames,
        activeNpc: activeNpcName,
        actorGauges,
        sceneSummary: scene.lastAssistant || scene.text.slice(-500) || `${activeNpcName}과(와) 마주한 장면`,
        seed: hash32(`${scopeId}|${curTurn}|${cart.id}|${Date.now()}`),
        turn: 0,
        maxTurns: clamp(Number(cfg.maxTurns || 8), 4, 16),
        phaseIdx: 0,
        phase: cart.phases[0],
        gauges: { ...(actorGauges[activeNpcName] || baseGauges) },
        tone: cart.id === 'deep_intimacy' ? 'mature' : (cfg.tone || 'dramatic'),
        difficultyBias: diffMap[cfg.difficultyBias] ?? 0,
        recentTactics: [],
        keyBeats: [],
        transcript: [],
        sceneLog: [],
        currentPace: 'normal',
        currentChoices: narrator.fallbackChoices(cart),
        finished: false,
        outcome: null,
        context,
        contextText: context.contextText,
        contextBias: bias,
        jevPlan: null,
        jevRuntime: null,
        lastJevSource: '',
        lastJevLatency: 0,
        combo: 0,
        observed: false,
        timerLeft: 0
      };
      session.jevPlan = buildJevPlan(session, context);
      if (sdk?.jev?.create) {
        session.jevRuntime = await sdk.jev.create(session.jevPlan, { seed: session.seed }).catch(() => null);
      }

      if (activeStageClose) { try { activeStageClose(); } catch (_) {} }

      // 장면에 붙은 리브 프롬 인라인 지시문 + Entity Core 복장 해석으로 배우별 기준 에셋을 정한다.
      const sceneTags = ensureArray(scene.sceneTags);
      const lastOutfitTag = sceneTags.slice().reverse().find(t => textOf(t.outfit)) || {};
      const lastKeyTag = sceneTags.slice().reverse().find(t => textOf(t.key)) || {};
      const intimacyHint = cart.id === 'deep_intimacy'
        ? '정사 성관계 친밀한 스킨십 애무 탈의 반탈의'
        : (cart.id === 'intimacy' ? '친밀한 스킨십 애무' : '');
      const sceneOutfitUserText = `${scene.lastAssistant || ''} ${intimacyHint}`.trim();
      const buildActorAsset = async (name) => {
        const cand = ensureArray(context.npcCandidates).find(c => c.name === name)
          || ensureArray(context.presentCast).find(c => c.name === name)
          || null;
        let outfitRes = null;
        try {
          outfitRes = await context.resolveSceneOutfit?.(name, sceneOutfitUserText);
        } catch (_) {}
        const sceneOutfit = outfitRes && outfitRes.kind === 'situational' ? outfitRes.outfit : null;
        const castAfter = ensureArray(session.cast).length + (ensureArray(session.cast).includes(name) ? 0 : 1);
        const resolved = await resolveCharacterAssets(name, {
          strict: castAfter > 1 || Boolean(name && scene.charName && name !== scene.charName),
          thumbnail: cand?.thumbnail || null,
          assetKeys: cand?.assetKeys || [],
          assets: cand?.assets || [],
          composite: cfg.compositeAssets !== false,
          wardrobeEntry: cand?.key ? (context.wardrobe?.[cand.key] || null) : null,
          cartridgeId: cart.id,
          sceneOutfit,
          sceneAssetKey: textOf(lastKeyTag.key || ''),
          sceneTagOutfit: textOf(lastOutfitTag.outfit || '')
        });
        return {
          name,
          ...resolved,
          sceneOutfitName: textOf(sceneOutfit?.name || ''),
          sceneOutfitMatched: ensureArray(outfitRes?.matchedBy).slice(0, 3)
        };
      };
      const actorAssets = await Promise.all(actorNames.map(buildActorAsset));
      session.assetSummary = actorAssets.map(a => ({
        name: a.name,
        baseName: textOf(a.baseName || ''),
        baseSource: textOf(a.baseSource || ''),
        sceneOutfitName: textOf(a.sceneOutfitName || ''),
        matched: ensureArray(a.sceneOutfitMatched).slice(0, 3)
      }));
      const bgUrl = actorAssets[0]?.bgUrl || '';
      const overlay = doc.createElement('div');
      overlay.className = 'gw2-overlay';
      setCssVar(overlay, '--gw2-accent', cart.accent);
      overlay.innerHTML = `
        <style>${STAGE_CSS}</style>
        <div class="gw2-bg" data-el="bg"></div>
        <div class="gw2-vignette" data-el="vignette"></div>
        <header class="gw2-hud">
          <span class="gw2-badge" data-el="badge">${cart.icon} ${esc(cart.label)} · <b data-el="phase">${esc(session.phase)}</b></span>
          <span class="gw2-badge" data-el="jev-badge" title="JEV 실시간 판정 LLM">🧠 JEV · 대기</span>
          <span class="gw2-badge" data-el="data-badge" title="Entity/World/EU/Memory 연동">📚 데이터 ${context.sources.entity || context.sources.world || context.sources.memory || context.sources.eu ? '연동' : '없음'}</span>
          <span class="gw2-badge" data-el="combo-badge" style="display:none">🔥 COMBO 0</span>
          <div class="gw2-gauges" data-el="gauges"></div>
          <div class="gw3-targets" data-el="targets"></div>
          <select class="gw2-btn" data-el="chain" title="장면 연쇄 전환">
            <option value="">장면 전환…</option>
            ${cart.chainTo.map(id => `<option value="${id}">${CARTRIDGES[id].icon} ${esc(CARTRIDGES[id].label)}로 전환</option>`).join('')}
          </select>
          <button type="button" class="gw2-btn" data-act="data">데이터</button>
          <button type="button" class="gw2-btn" data-act="log">로그</button>
          <button type="button" class="gw2-btn" data-act="exit">닫기</button>
        </header>
        <main class="gw2-stage">
          <div class="gw2-stance-pill" data-el="stance"></div>
          <div class="gw3-cast" data-el="cast"></div>
          <div class="gw3-intent" data-el="intent"></div>
          <div class="gw2-modal" data-el="qte">
            <div class="gw2-modal-card" style="text-align:center">
              <div><b>결정적 타이밍!</b> 중앙 녹색 구간에서 멈추세요</div>
              <div class="gw2-qte-track">
                <div class="gw2-qte-zone"></div>
                <div class="gw2-qte-marker" data-el="qte-marker"></div>
              </div>
              <button type="button" class="gw2-btn primary" data-act="qte-stop">지금 멈추기 (Space)</button>
            </div>
          </div>
          <div class="gw2-modal" data-el="log-modal">
            <div class="gw2-modal-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <b>플레이 로그 &amp; JEV 판정 기록</b>
                <div style="display:flex;gap:6px">
                  <button type="button" class="gw2-btn" data-act="log-copy">로그 복사</button>
                  <button type="button" class="gw2-btn" data-act="log-close">닫기</button>
                </div>
              </div>
              <div data-el="log-body"></div>
            </div>
          </div>
          <div class="gw2-modal" data-el="data-modal">
            <div class="gw2-modal-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <b>LIBRA 실제 데이터 · JEV가 보는 것</b>
                <button type="button" class="gw2-btn" data-act="data-close">닫기</button>
              </div>
              <div class="gw3-data-body" data-el="data-body"></div>
            </div>
          </div>
        </main>
        <footer class="gw2-dock">
          <div class="gw3-timer-wrap" data-el="timer-wrap"><div class="gw3-timer-fill" data-el="timer-fill"></div></div>
          <div class="gw2-vn-box" data-el="vnbox" title="클릭하면 대사를 즉시 끝까지 표시합니다">
            <div class="gw2-speaker" data-el="speaker" style="color:${cart.accent}">
              <span data-el="speaker-name">${esc(npcName)}</span>
              <span style="font-size:11px;color:#9aa2b3" data-el="turn-info">턴 0 / ${session.maxTurns}</span>
            </div>
            <div class="gw2-narration" data-el="narration">장면을 불러오는 중…</div>
            <div class="gw2-dialogue" data-el="dialogue">···</div>
          </div>
          <div class="gw2-controls">
            <label class="gw2-tempo" data-el="tempo-wrap" style="${cart.hasTempoSlider ? '' : 'display:none'}">
              <span>완급 조절</span>
              <input type="range" min="1" max="5" value="2" data-el="tempo" style="flex:1">
              <b data-el="tempo-val">2 / 5 (부드럽게)</b>
            </label>
            <div class="gw3-wheel" data-el="wheel"></div>
            <div class="gw2-choices" data-el="choices"></div>
            <div class="gw2-input-row">
              <input class="gw2-input" data-el="free-input" placeholder='직접 대사나 (지시문) 입력 — 예: (시선을 맞추며) "정말 이대로 끝낼 거야?"'>
              <button type="button" class="gw2-btn primary" data-act="send-free">행동/발화</button>
            </div>
          </div>
        </footer>
      `;
      doc.body.appendChild(overlay);
      try { loading.remove(); } catch (_) {}

      const $ = (sel) => {
        const found = overlay.querySelector(`[data-el="${sel}"]`);
        if (found) return found;
        // Some hosts/tests expose a minimal DOM that does not parse innerHTML.
        // Keep the stage logic running with a detached placeholder instead of throwing.
        const stub = doc.createElement('div');
        stub.setAttribute('data-el', sel);
        return stub;
      };
      if (bgUrl) $('bg').style.backgroundImage = `url("${bgUrl}")`;
      else $('bg').style.background = cart.backdrop;

      const stage = new MultiStage($('cast'), doc);
      await stage.load(actorAssets);
      stage.setRimColor(cart.rimColor);
      stage.setActive(session.activeNpc || actorNames[0]);
      stage.start();

      // 플레이어가 장면에 있는 다른 인물의 이름을 명시하면 그 인물을 무대에 즉시 추가한다(최대 3인).
      const ensureActor = async (name) => {
        const clean = textOf(name);
        if (!clean) return false;
        if (ensureArray(session.cast).includes(clean)) return true;
        if (ensureArray(session.cast).length >= 3) return false;
        const asset = await buildActorAsset(clean);
        session.cast = uniqueTexts([...ensureArray(session.cast), clean], 3);
        if (!session.actorGauges[clean]) session.actorGauges[clean] = { ...baseGauges };
        await stage.addActor(asset);
        renderTargets();
        return true;
      };

      let busy = false;
      let typeTimer = 0;
      let fullDialogue = '';
      let canonEntry = null;

      const onPointerMove = (ev) => {
        const w = Math.max(1, window.innerWidth || 1280);
        const h = Math.max(1, window.innerHeight || 720);
        stage.setPointer((ev.clientX / w) * 2 - 1, (ev.clientY / h) * 2 - 1);
      };
      overlay.addEventListener('pointermove', onPointerMove);

      const closeStage = () => {
        clearInterval(typeTimer);
        try { clearDecisionTimer(); } catch (_) {}
        overlay.removeEventListener('pointermove', onPointerMove);
        stage.destroy();
        overlay.remove();
        if (activeStageClose === closeStage) activeStageClose = null;
      };
      activeStageClose = closeStage;

      const renderGauges = () => {
        const curCart = CARTRIDGES[session.cartridgeId];
        $('phase').textContent = session.phase;
        $('turn-info').textContent = `턴 ${session.turn} / ${session.maxTurns}`;
        $('gauges').innerHTML = curCart.gauges.map(g => {
          const val = Math.round(session.gauges[g.key] ?? g.init);
          const pct = clamp(((val - g.min) / (g.max - g.min)) * 100, 0, 100);
          return `
            <div class="gw2-g">
              <div class="gw2-g-top"><span>${esc(g.label)}</span><b>${val}</b></div>
              <div class="gw2-g-bar"><div class="gw2-g-fill" style="width:${pct}%;background:${g.tone}"></div></div>
            </div>`;
        }).join('');
      };

      const renderChoices = (choices) => {
        session.currentChoices = choices;
        $('choices').innerHTML = choices.map((c, i) =>
          `<button type="button" class="gw2-choice" data-choice-idx="${i}" ${busy ? 'disabled' : ''}>${esc(c.text)}</button>`
        ).join('');
      };

      const setJevBadge = (text, on = false) => {
        const el = $('jev-badge');
        if (!el) return;
        el.textContent = `🧠 ${text}`;
        el.style.borderColor = on ? '#49d29b' : 'rgba(255,255,255,.18)';
        el.style.color = on ? '#8df0c2' : '';
      };

      const renderCombo = () => {
        const el = $('combo-badge');
        if (!el) return;
        const combo = Number(session.combo || 0);
        el.style.display = combo >= 2 ? '' : 'none';
        el.textContent = `🔥 COMBO ${combo}`;
        el.style.borderColor = combo >= 4 ? '#f1c25b' : 'rgba(255,255,255,.18)';
      };

      const renderWheel = () => {
        const curCart = CARTRIDGES[session.cartridgeId];
        const hot = session.lastNpcTactic ? narrator.bestCounter(curCart, session.lastNpcTactic) : '';
        $('wheel').innerHTML = curCart.tactics.map((t) => {
          const label = curCart.tacticLabels[t] || t;
          const isHot = hot && t === hot;
          return `<button type="button" class="gw3-wheel-btn${isHot ? ' is-hot' : ''}" data-tactic="${t}" ${busy || session.finished ? 'disabled' : ''}>${esc(label)}</button>`;
        }).join('') + `<button type="button" class="gw3-wheel-btn is-observe" data-act="observe" ${busy || session.finished ? 'disabled' : ''}>👁 관찰</button>`;
      };

      const renderTargets = () => {
        const cast = ensureArray(session.cast).length ? session.cast : [session.activeNpc || session.npcName];
        $('targets').innerHTML = cast.map(name =>
          `<button type="button" class="gw3-target-btn${name === session.activeNpc ? ' is-on' : ''}" data-target="${esc(name)}">${esc(name)}</button>`
        ).join('');
      };

      const activateNpc = (name) => {
        if (!name || !ensureArray(session.cast).includes(name) || name === session.activeNpc) return false;
        const prevName = session.activeNpc;
        if (prevName && session.actorGauges) session.actorGauges[prevName] = { ...session.gauges };
        session.activeNpc = name;
        session.npcName = name;
        session.gauges = { ...(session.actorGauges?.[name] || session.gauges) };
        if (session.jevRuntime?.plan?.npc) session.jevRuntime.plan.npc.name = name;
        if (session.jevPlan?.npc) session.jevPlan.npc.name = name;
        stage.setActive(name);
        $('speaker-name').textContent = name;
        renderGauges();
        renderTargets();
        return true;
      };

      const pushSceneLog = (entry = {}) => {
        session.sceneLog.push({
          turn: Number(entry.turn || session.turn || 0),
          speaker: textOf(entry.speaker || session.activeNpc || session.npcName),
          player: strOr(entry.player || '', 300),
          narration: strOr(entry.narration || '', 500),
          dialogue: strOr(entry.dialogue || '', 400),
          stance: textOf(entry.stance || ''),
          npcSource: textOf(entry.npcSource || ''),
          pace: textOf(entry.pace || 'normal'),
          kind: textOf(entry.kind || 'turn'),
          at: Date.now()
        });
        if (session.sceneLog.length > 60) session.sceneLog.splice(0, session.sceneLog.length - 60);
      };
      const sceneLogText = () => ensureArray(session.sceneLog).map((e) => [
        `[T${e.turn}${e.kind === 'opening' ? ' · 오프닝' : ''}] ${e.speaker}`,
        e.player ? `나: ${e.player}` : '',
        e.narration || '',
        e.dialogue ? `"${e.dialogue}"` : ''
      ].filter(Boolean).join('\n')).join('\n\n');
      const renderSceneLog = () => {
        const entries = ensureArray(session.sceneLog);
        $('log-body').innerHTML = entries.length
          ? entries.map(e => `
            <div class="gw3-log-entry">
              <div class="gw3-log-meta">T${e.turn} · ${esc(e.speaker)}${e.kind === 'opening' ? ' · 오프닝' : ''}${e.npcSource ? ` · ${esc(e.npcSource)}` : ''}${e.pace && e.pace !== 'normal' ? ` · ${esc(e.pace)}` : ''}</div>
              ${e.player ? `<div class="gw3-log-player">나: ${esc(e.player)}</div>` : ''}
              ${e.narration ? `<div class="gw3-log-narration">${esc(e.narration)}</div>` : ''}
              ${e.dialogue ? `<div class="gw3-log-dialogue">"${esc(e.dialogue)}"</div>` : ''}
            </div>`).join('')
          : '<div class="gw2-log-item">아직 생성된 지문/대사가 없습니다.</div>';
      };

      let decisionTimer = 0;
      const clearDecisionTimer = () => {
        if (decisionTimer) clearInterval(decisionTimer);
        decisionTimer = 0;
        $('timer-wrap')?.classList.remove('is-on');
        $('timer-fill') && ($('timer-fill').style.width = '100%');
      };
      const armDecisionTimer = () => {
        clearDecisionTimer();
        if (!settings().turnTimer || busy || session.finished) return;
        const ms = clamp(Number(settings().turnTimerMs || 12000), 5000, 30000);
        const started = Date.now();
        session.timerDeadline = started + ms;
        $('timer-wrap')?.classList.add('is-on');
        decisionTimer = setInterval(() => {
          const left = Math.max(0, session.timerDeadline - Date.now());
          const fill = $('timer-fill');
          if (fill) fill.style.width = `${Math.round((left / ms) * 100)}%`;
          if (left <= 0) {
            clearDecisionTimer();
            if (busy || session.finished) return;
            const curCart = CARTRIDGES[session.cartridgeId];
            const t = curCart.tactics[Math.floor(Math.random() * curCart.tactics.length)] || curCart.tactics[0];
            const label = curCart.tacticLabels[t] || t;
            void executeTurn({ tactic: t, label: `${label} (자동)`, rawText: `망설이다 ${label} 쪽으로 움직인다`, risk: 0.55, sincerity: 0.6 });
          }
        }, 100);
      };

      const finishTypingNow = () => {
        if (!typeTimer) return;
        clearInterval(typeTimer);
        typeTimer = 0;
        $('dialogue').textContent = fullDialogue;
        stage.setTalking(false);
      };

      const typeDialogue = (narration, dialogue, pace = 'normal') => {
        clearInterval(typeTimer);
        session.currentPace = pace === 'slow' || pace === 'fast' ? pace : 'normal';
        $('narration').textContent = narration || '';
        fullDialogue = String(dialogue || '');
        const el = $('dialogue');
        el.textContent = '';
        if (!fullDialogue) { stage.setTalking(false); return; }
        let idx = 0;
        const step = session.currentPace === 'slow' ? 1 : (session.currentPace === 'fast' ? 3 : 2);
        const delay = session.currentPace === 'slow' ? 44 : (session.currentPace === 'fast' ? 12 : 22);
        stage.setTalking(true);
        typeTimer = setInterval(() => {
          idx += step;
          el.textContent = fullDialogue.slice(0, idx);
          if (idx >= fullDialogue.length) finishTypingNow();
        }, delay);
      };

      const runTimingQte = () => new Promise((resolve) => {
        const box = $('qte');
        const marker = $('qte-marker');
        box.classList.add('is-on');
        let pos = 0, dir = 1, done = false;
        const step = () => {
          if (done) return;
          pos += dir * 2.7;
          if (pos >= 98) { pos = 98; dir = -1; }
          if (pos <= 0) { pos = 0; dir = 1; }
          marker.style.left = `${pos}%`;
          raf(step);
        };
        raf(step);

        const stop = () => {
          if (done) return;
          done = true;
          box.classList.remove('is-on');
          overlay.removeEventListener('click', onBtn);
          doc.removeEventListener('keydown', onSpace);
          const dist = Math.abs(pos - 50);
          resolve(dist <= 6 ? 'perfect' : (dist <= 13 ? 'ok' : 'fail'));
        };
        const onBtn = (e) => { if (e.target.closest('[data-act="qte-stop"]')) stop(); };
        const onSpace = (e) => { if (e.code === 'Space') { e.preventDefault(); stop(); } };
        overlay.addEventListener('click', onBtn);
        doc.addEventListener('keydown', onSpace);
      });

      const executeTurn = async (actionInput) => {
        if (busy || session.finished) return;
        clearDecisionTimer();
        busy = true;
        renderChoices(session.currentChoices);
        renderWheel();

        const curCart = CARTRIDGES[session.cartridgeId];
        // 선택지가 대상 정보를 들고 오면 우선 사용하고, 없으면 입력에서 이름/별칭을 찾는다.
        const hintedTarget = textOf(actionInput.target || '');
        const explicitTarget = detectActionTarget(actionInput.rawText || actionInput.label, session)
          || (hintedTarget && ensureArray(session.cast).concat(ensureArray(session.context?.presentCast).map(c => textOf(c?.name))).includes(hintedTarget) ? hintedTarget : '');
        if (explicitTarget && !ensureArray(session.cast).includes(explicitTarget)) {
          await ensureActor(explicitTarget);
        }
        if (explicitTarget && explicitTarget !== session.activeNpc) {
          activateNpc(explicitTarget);
          const targetCtx = await withTimeout(contextBridge.read(scopeId, explicitTarget, session.sceneSummary), 2200, null);
          if (targetCtx) {
            session.context = targetCtx;
            session.contextText = targetCtx.contextText;
            session.contextBias = targetCtx.bias || {};
            const sceneText = strOr([session.sceneSummary || '', targetCtx.contextText || ''].filter(Boolean).join('\n'), 1600);
            if (session.jevRuntime?.plan) session.jevRuntime.plan.meta = { ...(session.jevRuntime.plan.meta || {}), scene: sceneText };
            if (session.jevPlan) session.jevPlan.meta = { ...(session.jevPlan.meta || {}), scene: sceneText };
          }
        }
        const activeNpc = session.activeNpc || npcName;
        const targetInCast = explicitTarget && ensureArray(session.cast).includes(explicitTarget);
        session.actionTarget = targetInCast ? explicitTarget : activeNpc;
        session.observers = ensureArray(session.cast).filter(n => n !== session.actionTarget);
        const tempo = Number($('tempo')?.value || 3);
        let qteResult = null;
        if (curCart.hasQte && Number(actionInput.risk || 0) >= 0.45) {
          qteResult = await runTimingQte();
        }

        // ── JEV 실시간 판정 LLM: 미리 짠 NPC 행동 중 이번 수와 실제 대사를 고른다. ──
        const cfg = settings();
        // JEV LLM 판정을 기다리는 동안 로컬 규칙으로 즉시 반응을 먼저 보여준다.
        if (cfg.jevLlm !== false && session.jevRuntime && sdk?.jev?.arbitrate) {
          const quick = await jevDirector.evaluateTurn(session, { ...actionInput, tempo, qteResult, npcTactic: '', npcSource: 'quick' });
          stage.applyJevVisual(quick.visual);
          typeDialogue(`${activeNpc}이(가) 반응한다.`, fallbackDialogueFor(quick, session), quick.pace || 'normal');
          const quickPill = $('stance');
          quickPill.textContent = 'JEV 판정 중… 즉시 반응';
          quickPill.classList.add('is-on');
          setTimeout(() => quickPill.classList.remove('is-on'), 1200);
        }
        let npcDecision = { actionId: '', line: '', motion: '', emotion: '', source: 'fallback', latencyMs: 0 };
        if (cfg.jevLlm !== false && session.jevRuntime && sdk?.jev?.arbitrate) {
          setJevBadge('판정 중…', false);
          try {
            session.jevRuntime = syncJevState(session.jevRuntime, session);
            const step = await sdk.jev.arbitrate(session.jevRuntime, {
              playerInput: { actionId: actionInput.tactic, success: null, roll: 0, total: 0, margin: 0 },
              timeoutMs: clamp(Number(cfg.jevTimeoutMs || 9000), 4000, 20000),
              profile: cfg.jevProfile === 'primary' ? 'primary' : 'aux',
              enabled: true
            });
            if (step?.ok) {
              session.jevRuntime = step.runtime || session.jevRuntime;
              npcDecision = {
                actionId: textOf(step.actionId || ''),
                line: strOr(step.line || '', 220),
                motion: textOf(step.motion || ''),
                emotion: textOf(step.emotion || ''),
                source: textOf(step.source || 'llm'),
                latencyMs: Number(step.latencyMs || 0)
              };
            }
          } catch (_) {}
        }
        session.lastJevSource = npcDecision.source;
        session.lastJevLatency = npcDecision.latencyMs;
        setJevBadge(npcDecision.source === 'llm' ? `LLM 판정 · ${npcDecision.latencyMs}ms` : (npcDecision.source === 'fallback' ? '규칙 폴백' : '대기'), npcDecision.source === 'llm');
        const jev = await jevDirector.evaluateTurn(session, {
          ...actionInput, tempo, qteResult,
          npcTactic: npcDecision.actionId,
          npcLine: npcDecision.line,
          npcMotion: npcDecision.motion,
          npcEmotion: npcDecision.emotion,
          npcSource: npcDecision.source
        });
        session.turn = jev.turn;
        session.phaseIdx = jev.phaseIdx;
        session.phase = jev.phase;
        session.gauges = jev.gauges;
        session.actorGauges[session.activeNpc || activeNpc] = { ...jev.gauges };
        session.recentTactics.push(actionInput.tactic);
        session.keyBeats.push(jev.summaryBeat);
        session.lastNpcTactic = jev.npcTactic || '';
        if (session.jevRuntime?.state) {
          session.jevRuntime.state.playerLastWin = jev.score >= 4;
          session.jevRuntime.state.lastPlayerAction = actionInput.tactic;
          session.jevRuntime.state.stats = { ...(session.jevRuntime.state.stats || {}), ...session.gauges };
        }
        const gained = jev.score >= 4 || ['accept', 'warm', 'overwhelmed', 'peak'].includes(jev.stance);
        session.combo = gained ? Math.min(9, Number(session.combo || 0) + 1) : 0;
        if (actionInput.observed) session.observed = false;

        renderGauges();
        renderCombo();
        renderWheel();
        stage.applyJevVisual(jev.visual);
        const pill = $('stance');
        pill.textContent = `JEV 판정 · ${jev.stanceMeta.label}${jev.counter ? ` · 상성 ${jev.counter > 0 ? '+' : ''}${jev.counter}` : ''}${qteResult ? ` · QTE:${qteResult.toUpperCase()}` : ''}${jev.godmodBlocked ? ' (강제 개입 차단)' : ''}`;
        pill.classList.add('is-on');
        setTimeout(() => pill.classList.remove('is-on'), 1900);
        if (jev.npcTactic) {
          const intent = $('intent');
          intent.textContent = `상대 기세: ${jev.npcLabel || jev.npcTactic} · ${jev.counter > 0 ? '상성 우위' : (jev.counter < 0 ? '상성 불리' : '팽팽함')}`;
          intent.classList.add('is-on');
          setTimeout(() => intent.classList.remove('is-on'), 2400);
        }

        const vig = $('vignette');
        if (session.cartridgeId === 'intimacy' || session.cartridgeId === 'deep_intimacy' || session.cartridgeId === 'date') {
          const glow = Math.min(0.48, jev.visual.blush * 0.48);
          vig.style.background = `radial-gradient(circle at 50% 42%, transparent 36%, rgba(168,34,74,${glow}) 100%)`;
        } else if (jev.stance === 'hostile' || jev.stance === 'alert') {
          vig.style.background = 'radial-gradient(circle at 50% 45%, transparent 34%, rgba(180,28,36,0.42) 100%)';
        } else {
          vig.style.background = 'radial-gradient(circle at 50% 45%, transparent 45%, rgba(6,8,14,0.65) 100%)';
        }

        $('narration').textContent = `${activeNpc}이(가) 반응하고 있다…`;
        $('dialogue').textContent = '···';

        const sceneOut = await narrator.narrateTurn(session, { ...actionInput, tempo }, jev);
        if (sceneOut.emotion || sceneOut.motion) {
          const merged = { ...jev.visual };
          if (sceneOut.emotion) merged.emotion = sceneOut.emotion;
          if (sceneOut.motion) merged.motion = sceneOut.motion;
          stage.applyJevVisual(merged);
        }
        const pace = jev.pace || jev.visual?.pace || 'normal';
        await new Promise(resolve => setTimeout(resolve, pace === 'slow' ? 550 : (pace === 'fast' ? 70 : 180)));
        session.transcript.push(
          { speaker: '나', text: actionInput.rawText || actionInput.label },
          { speaker: activeNpc, text: `${sceneOut.narration} "${sceneOut.dialogue}"` }
        );
        typeDialogue(sceneOut.narration, sceneOut.dialogue, pace);
        pushSceneLog({
          turn: jev.turn,
          speaker: activeNpc,
          player: actionInput.rawText || actionInput.label,
          narration: sceneOut.narration,
          dialogue: sceneOut.dialogue,
          stance: jev.stanceMeta?.label || jev.stance,
          npcSource: session.lastJevSource || '',
          pace,
          kind: 'turn'
        });

        if (jev.status === 'finished') {
          clearDecisionTimer();
          session.finished = true;
          session.outcome = jev.outcome;
          const latestSt = await loadState(scopeId);
          const holdTurns = clamp(Number(settings().canonTurns || 5), 1, 15);
          canonEntry = {
            id: `canon_${Date.now()}`,
            cartridgeId: curCart.id,
            cartridgeLabel: curCart.label,
            npcName: activeNpc,
            cast: ensureArray(session.cast).slice(0, 3),
            outcome: jev.outcome,
            createdTurn: curTurn,
            expiresTurn: curTurn + holdTurns,
            keyBeats: session.keyBeats.slice(-5),
            sceneLog: ensureArray(session.sceneLog).slice(-40),
            closingLine: `${sceneOut.narration} "${sceneOut.dialogue}"`,
            finalGauges: { ...jev.gauges },
            actorGauges: JSON.parse(JSON.stringify(session.actorGauges || {})),
            jevSource: session.lastJevSource || 'fallback',
            combo: session.combo || 0,
            dataSummary: (session.contextText || '').replace(/\[LIBRA 실제 데이터[^\n]*\]\n?/, '').slice(0, 280),
            at: Date.now()
          };
          latestSt.activeConsequences = [canonEntry, ...latestSt.activeConsequences].slice(0, 6);
          latestSt.history = [canonEntry, ...latestSt.history].slice(0, 40);
          if (curTurn > 0) latestSt.lockedTurnIdx = curTurn;
          await saveState(scopeId, latestSt);

          $('choices').innerHTML = `
            <button type="button" class="gw2-btn primary" data-act="send-and-exit">
              정사 확정 (${OUTCOME_LABEL[jev.outcome]}) · 본챗으로 결과 전송
            </button>
            <button type="button" class="gw2-btn" data-act="exit">
              프롬프트만 고정하고 닫기
            </button>`;
        } else {
          busy = false;
          renderChoices(sceneOut.choices);
          renderWheel();
          armDecisionTimer();
        }
      };

      overlay.addEventListener('click', async (ev) => {
        if (ev.target.closest('[data-el="vnbox"]')) { finishTypingNow(); return; }
        const targetBtn = ev.target.closest('[data-target]');
        if (targetBtn) {
          const name = targetBtn.dataset.target;
          if (!name || (ensureArray(session.cast).length && !session.cast.includes(name))) return;
          activateNpc(name);
          if (session.activeNpc !== name) return;
          void contextBridge.read(scopeId, name, session.sceneSummary).then((ctx) => {
            if (session.activeNpc !== name) return;
            session.context = ctx;
            session.contextText = ctx.contextText;
            session.contextBias = ctx.bias || {};
            const sceneText = strOr([session.sceneSummary || '', ctx.contextText || ''].filter(Boolean).join('\n'), 1600);
            if (session.jevRuntime?.plan) {
              session.jevRuntime.plan.npc.name = name;
              session.jevRuntime.plan.meta = { ...(session.jevRuntime.plan.meta || {}), scene: sceneText };
            }
            if (session.jevPlan) {
              session.jevPlan.npc.name = name;
              session.jevPlan.meta = { ...(session.jevPlan.meta || {}), scene: sceneText };
            }
          }).catch(() => {});
          return;
        }
        const choiceBtn = ev.target.closest('[data-choice-idx]');
        if (choiceBtn) {
          const c = session.currentChoices[Number(choiceBtn.dataset.choiceIdx)];
          if (c) await executeTurn({ ...c, label: c.text, rawText: c.text, observed: session.observed });
          return;
        }
        const wheelBtn = ev.target.closest('[data-tactic]');
        if (wheelBtn) {
          const t = wheelBtn.dataset.tactic;
          const curCart = CARTRIDGES[session.cartridgeId];
          if (!curCart.tactics.includes(t)) return;
          const label = curCart.tacticLabels[t] || t;
          const observed = Boolean(session.observed);
          session.observed = false;
          await executeTurn({ tactic: t, label: `${label} 시도`, rawText: `${label} 쪽으로 움직인다`, risk: 0.48, sincerity: 0.65, observed });
          return;
        }
        if (ev.target.closest('[data-act="observe"]')) {
          if (busy || session.finished) return;
          const curCart = CARTRIDGES[session.cartridgeId];
          const npcT = session.lastNpcTactic;
          const counter = narrator.bestCounter(curCart, npcT);
          session.observed = true;
          const intent = $('intent');
          intent.textContent = npcT
            ? `👁 상대 기세: ${curCart.tacticLabels[npcT] || npcT} · 추천 대응: ${curCart.tacticLabels[counter] || counter || '관찰'} (+7)`
            : '👁 상대의 움직임을 살핀다. 다음 행동에 +7.';
          intent.classList.add('is-on');
          setTimeout(() => intent.classList.remove('is-on'), 2600);
          renderWheel();
          return;
        }
        if (ev.target.closest('[data-act="send-free"]')) {
          const inp = $('free-input');
          const text = inp.value.trim();
          if (!text || busy || session.finished) return;
          inp.value = '';
          const classified = await narrator.classifyFreeInput(session, text);
          await executeTurn(classified);
          return;
        }
        if (ev.target.closest('[data-act="log"]')) {
          renderSceneLog();
          $('log-modal').classList.add('is-on');
          return;
        }
        if (ev.target.closest('[data-act="log-copy"]')) {
          const text = sceneLogText();
          try {
            if (navigator?.clipboard?.writeText) await navigator.clipboard.writeText(text);
            else {
              const ta = doc.createElement('textarea');
              ta.value = text;
              doc.body.appendChild(ta);
              ta.select?.();
              doc.execCommand?.('copy');
              ta.remove?.();
            }
          } catch (_) {}
          return;
        }
        if (ev.target.closest('[data-act="log-close"]')) {
          $('log-modal').classList.remove('is-on');
          return;
        }
        if (ev.target.closest('[data-act="data"]')) {
          const src = session.context?.sources || {};
          $('data-body').innerHTML = `
            <div class="gw3-data-src">
              <span class="${src.entity ? 'on' : ''}">Entity Core</span>
              <span class="${src.world ? 'on' : ''}">World Core</span>
              <span class="${src.story ? 'on' : ''}">Story Author</span>
              <span class="${src.memory ? 'on' : ''}">장기기억</span>
              <span class="${src.eu ? 'on' : ''}">Expanded Universe</span>
              <span class="${session.lastJevSource === 'llm' ? 'on' : ''}">JEV LLM · ${esc(session.lastJevSource || '대기')} ${session.lastJevLatency ? `${session.lastJevLatency}ms` : ''}</span>
            </div>
            ${ensureArray(session.assetSummary).length ? `<div class="gw3-data-assets">
              <b>🎭 장면 에셋</b>
              ${session.assetSummary.map(a => {
                const srcLabel = { 'scene-tag': '장면 태그', 'scene-tag-outfit': '장면 태그 복장', 'scene-outfit': 'Entity Core 복장 해석', 'intimate-wardrobe': '친밀 복장(장면)', 'intimate-asset': '친밀/탈의 에셋', 'body': '몸/초상', 'wardrobe': '썸네일' }[a.baseSource] || a.baseSource || '기본';
                return `<div>· ${esc(a.name)} → ${esc(a.baseName || '기본')} <span style="color:#8b93a7">(${esc(srcLabel)}${a.sceneOutfitName ? ` · ${esc(a.sceneOutfitName)}` : ''})</span></div>`;
              }).join('')}
            </div>` : ''}
            <div>${esc(session.contextText || '연결된 LIBRA 데이터가 없습니다.')}</div>`;
          $('data-modal').classList.add('is-on');
          return;
        }
        if (ev.target.closest('[data-act="data-close"]')) {
          $('data-modal').classList.remove('is-on');
          return;
        }
        if (ev.target.closest('[data-act="send-and-exit"]')) {
          if (canonEntry) await sendSummaryToChat(canonEntry);
          closeStage();
          return;
        }
        if (ev.target.closest('[data-act="exit"]')) {
          closeStage();
        }
      });

      $('free-input')?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey) {
          ev.preventDefault();
          overlay.querySelector('[data-act="send-free"]')?.click();
        }
      });

      $('tempo')?.addEventListener('input', (ev) => {
        const v = Number(ev.target.value);
        const labels = ['', '매우 천천히', '부드럽게', '균형 있게', '거칠게', '격렬하게'];
        $('tempo-val').textContent = `${v} / 5 (${labels[v]})`;
      });

      $('chain')?.addEventListener('change', async (ev) => {
        const nextId = ev.target.value;
        if (!nextId || !CARTRIDGES[nextId] || busy || session.finished) { ev.target.value = ''; return; }
        const nextCart = CARTRIDGES[nextId];
        if (nextId === 'deep_intimacy') {
          const trust = Number(session.contextBias?.trust ?? 50);
          const affinity = Number(session.contextBias?.affinity ?? 50);
          const sync = Number(session.gauges?.sync ?? 0);
          if (trust < 55 || affinity < 55 || sync < 45) {
            ev.target.value = '';
            const intent = $('intent');
            intent.textContent = '아직 깊은 정사로 넘어가기엔 관계·교감·분위기가 부족합니다.';
            intent.classList.add('is-on');
            setTimeout(() => intent.classList.remove('is-on'), 2600);
            return;
          }
        }
        session.cartridgeId = nextCart.id;
        session.tone = nextCart.id === 'deep_intimacy' ? 'mature' : session.tone;
        session.phaseIdx = 0;
        session.phase = nextCart.phases[0];
        session.gauges = Object.fromEntries(nextCart.gauges.map(g => [g.key, g.init]));
        session.actorGauges = Object.fromEntries(ensureArray(session.cast).map(n => [n, { ...session.gauges }]));
        session.keyBeats.push(`[장면 연쇄 전환] → ${nextCart.label}`);
        session.lastNpcTactic = '';
        session.combo = 0;
        session.jevPlan = buildJevPlan(session, session.context || {});
        session.jevRuntime = sdk?.jev?.create ? await sdk.jev.create(session.jevPlan, { seed: session.seed }).catch(() => null) : null;
        setCssVar(overlay, '--gw2-accent', nextCart.accent);
        $('speaker').style.color = nextCart.accent;
        $('badge').innerHTML = `${nextCart.icon} ${esc(nextCart.label)} · <b data-el="phase">${esc(session.phase)}</b>`;
        if (!bgUrl) $('bg').style.background = nextCart.backdrop;
        stage.setRimColor(nextCart.rimColor);
        $('tempo-wrap').style.display = nextCart.hasTempoSlider ? '' : 'none';
        $('chain').innerHTML = `<option value="">장면 전환…</option>` +
          nextCart.chainTo.map(id => `<option value="${id}">${CARTRIDGES[id].icon} ${esc(CARTRIDGES[id].label)}로 전환</option>`).join('');
        renderGauges();
        renderWheel();
        renderCombo();
        renderChoices(narrator.fallbackChoices(nextCart));
        typeDialogue(`국면이 급변하며 ${nextCart.label} 장면으로 전환되었다.`, '');
      });

      renderGauges();
      renderWheel();
      renderTargets();
      renderCombo();
      setJevBadge('대기', false);
      busy = false;
      const localOpening = {
        narration: `${npcName}이(가) 시선을 든다. ${context.entity?.mood ? `${textOf(context.entity.mood)} 기색이 스친다.` : '공기가 팽팽하게 가라앉는다.'}`,
        dialogue: fallbackDialogueFor({ stance: context.bias?.hostile ? 'alert' : 'hesitate' }, session),
        choices: narrator.fallbackChoices(cart)
      };
      typeDialogue(localOpening.narration, localOpening.dialogue, 'slow');
      pushSceneLog({ turn: 0, speaker: session.activeNpc || npcName, narration: localOpening.narration, dialogue: localOpening.dialogue, kind: 'opening', pace: 'slow' });
      renderChoices(localOpening.choices);
      renderWheel();
      armDecisionTimer();
      session.executeTurn = executeTurn;
      session.close = closeStage;
      // LLM 오프닝은 백그라운드로 개선한다. 유저가 먼저 움직였으면 덮어쓰지 않는다.
      void narrator.narrateOpening(session).then((opening) => {
        if (!opening || session.finished || busy || session.turn > 0) return;
        typeDialogue(opening.narration, opening.dialogue);
        const openingLog = ensureArray(session.sceneLog).find(e => e.kind === 'opening');
        if (openingLog) {
          openingLog.narration = strOr(opening.narration, 500);
          openingLog.dialogue = strOr(opening.dialogue, 400);
        } else {
          pushSceneLog({ turn: 0, speaker: session.activeNpc || npcName, narration: opening.narration, dialogue: opening.dialogue, kind: 'opening' });
        }
        renderChoices(opening.choices);
        renderWheel();
      }).catch(() => {});
      return { ok: true, session };
    };

    // ── 앱 UI 등록 ──
    const appRender = async (ctx = {}) => {
      const scopeId = await scopeKeyOf(ctx);
      const st = await loadState(scopeId);
      const scene = await readScene(scopeId);
      const det = detectCartridge(scene.text);
      const cfg = settings();
      const connected = sdk.isConnected();
      const curTurn = scene.lastTurnIdx || st.lastSeenTurnIdx || 0;
      const activeCanons = st.activeConsequences.filter(c => !c.dismissed && (curTurn <= 0 || curTurn <= Number(c.expiresTurn || 0)));
      const npcSeedName = st.selectedNpc || (isLikelyNpcTitle(scene.charName) ? '' : scene.charName);
      const context = cfg.dataContext === false
        ? { contextText: '', sources: {} }
        : await contextBridge.read(scopeId, npcSeedName, scene.lastAssistant || scene.text);
      const resolvedNpcName = (textOf(context.npcName) && textOf(context.npcName) !== '상대')
        ? textOf(context.npcName)
        : (scene.cast.find(n => !isLikelyNpcTitle(n)) || (isLikelyNpcTitle(npcSeedName) ? '상대' : npcSeedName));
      const presentNames = ensureArray(context.presentCast).map(c => textOf(c.name)).filter(Boolean);
      const canonCastName = (n) => {
        const raw = textOf(n);
        if (!raw) return '';
        const candidates = ensureArray(context.npcCandidates);
        const exact = candidates.find(c => c.name === raw || c.key === raw);
        if (exact) return textOf(exact.name);
        const suffix = candidates
          .filter(c => c.name.length > raw.length && c.name.endsWith(raw) && raw.length >= 2)
          .sort((a, b) => a.name.length - b.name.length)[0];
        if (suffix) return textOf(suffix.name);
        return candidates.length ? '' : raw;
      };
      const sceneCast = ensureArray(scene.cast).map(canonCastName).filter(n => n && !isLikelyNpcTitle(n)
        && n !== textOf(scene.botName) && n !== textOf(scene.charName)
        && n !== textOf(context.personaName)
        && !/^(user|you|나|플레이어|\{\{user\}\})$/i.test(n));
      // 최근 두 메시지의 화자와 최신 장면에 실제로 언급된 인물을 합쳐, 침묵 중인 동석자도 무대에 남긴다.
      const autoCastNames = uniqueTexts([...sceneCast, ...presentNames], 3);
      const selectedCast = ensureArray(st.selectedCast).map(canonCastName).filter(n => n && autoCastNames.includes(n)).slice(0, 3);
      const castNames = selectedCast.length ? selectedCast : autoCastNames;
      const npcName = castNames.includes(resolvedNpcName) ? resolvedNpcName : (castNames[0] || '상대');
      const dataCount = Object.values(context.sources || {}).filter(Boolean).length;

      const playHtml = `
        <style>${APP_CSS}</style>
        <div class="gw-wrap">
          <div class="ext-app-card">
            <h4>현재 본챗 맥락 · 자동 추천</h4>
            <p class="gw-quote">${esc(scene.lastAssistant || scene.text.slice(-220) || '최근 대화가 아직 없습니다. 원하는 장르 카트리지를 직접 골라 시작할 수 있습니다.')}</p>
            <div class="gw-bar-row" style="margin-top:10px">
              <span class="gw-pill hot">추천 카트리지: ${CARTRIDGES[det.cartridgeId].icon} ${esc(CARTRIDGES[det.cartridgeId].label)}</span>
              <span class="gw-pill">상대 NPC: ${esc(npcName)}</span>
              ${castNames.length > 1 ? `<span class="gw-pill">등장: ${castNames.map(n => esc(n)).join(' · ')}</span>` : ''}
              <button type="button" class="ext-app-btn primary" data-ext-action="gw2-launch" style="margin-left:auto">
                ▶ 풀스크린 인터랙티브 스테이지 열기
              </button>
            </div>
            ${castNames.length ? `<div class="gw-bar-row" style="margin-top:8px">
              <span class="gw-pill">상대 선택</span>
              ${castNames.slice(0, 6).map(name => `<button type="button" class="ext-app-btn${npcName === name ? ' primary' : ''}" data-ext-action="gw3-pick-npc" data-npc="${esc(name)}">${esc(name)}</button>`).join('')}
            </div>` : '<p class="ext-app-sub" style="margin-top:8px">현재 장면에서 인식된 인물이 없습니다. Entity Core에 인물이 등록되어 있는지 확인하세요.</p>'}
            ${castNames.length ? `<div class="gw-bar-row" style="margin-top:6px">
              <span class="gw-pill">등장 고정 (최대 3명)</span>
              ${castNames.slice(0, 8).map(name => `<button type="button" class="ext-app-btn${ensureArray(st.selectedCast).includes(name) ? ' primary' : ''}" data-ext-action="gw3-toggle-cast" data-npc="${esc(name)}">${esc(name)}</button>`).join('')}
              ${ensureArray(st.selectedCast).length ? `<button type="button" class="ext-app-btn" data-ext-action="gw3-clear-cast">고정 해제</button>` : ''}
            </div>` : ''}
          </div>

          <div class="ext-app-card">
            <h4>장르 카트리지 선택 (자동 추천 또는 수동 진입)</h4>
            <div class="gw-grid">
              <button type="button" class="gw-cart${st.selectedCartridge === 'auto' ? ' is-on' : ''}" data-ext-action="gw2-pick" data-cart="auto">
                <div class="gw-cart-top"><span>✦ 자동 감지</span><span class="gw-pill hot">${CARTRIDGES[det.cartridgeId].icon} ${esc(CARTRIDGES[det.cartridgeId].label)}</span></div>
                <div class="gw-cart-desc">본챗 직전 대화의 분위기와 키워드를 분석해 가장 어울리는 카트리지를 자동으로 엽니다.</div>
              </button>
              ${CARTRIDGE_ORDER.map(id => {
                const c = CARTRIDGES[id];
                const on = st.selectedCartridge === id;
                return `
                  <button type="button" class="gw-cart${on ? ' is-on' : ''}" style="--gw-c:${c.accent}" data-ext-action="gw2-pick" data-cart="${id}">
                    <div class="gw-cart-top"><span>${c.icon} ${esc(c.label)}</span>${det.cartridgeId === id ? '<span class="gw-pill hot">추천</span>' : ''}</div>
                    <div class="gw-cart-desc">${esc(c.desc)}</div>
                  </button>`;
              }).join('')}
            </div>
          </div>

          <div class="ext-app-card">
            <h4>LIBRA 실제 데이터 연동 (${dataCount}/5)</h4>
            <div class="gw-bar-row">
              <span class="gw-pill ${context.sources.entity ? 'hot' : ''}">Entity Core ${context.sources.entity ? '✓' : '—'}</span>
              <span class="gw-pill ${context.sources.world ? 'hot' : ''}">World Core ${context.sources.world ? '✓' : '—'}</span>
              <span class="gw-pill ${context.sources.story ? 'hot' : ''}">Story Author ${context.sources.story ? '✓' : '—'}</span>
              <span class="gw-pill ${context.sources.memory ? 'hot' : ''}">장기기억 ${context.sources.memory ? '✓' : '—'}</span>
              <span class="gw-pill ${context.sources.eu ? 'hot' : ''}">Expanded Universe ${context.sources.eu ? '✓' : '—'}</span>
              <span class="gw-pill">JEV: ${cfg.jevLlm === false ? '규칙만' : `LLM · ${cfg.jevProfile === 'primary' ? '주 모델' : '보조 모델'}`}</span>
            </div>
            <p class="gw-quote" style="margin-top:10px">${esc((context.contextText || '연결된 코어 데이터가 없습니다. 본챗과 캐릭터 카드만으로 진행합니다.').slice(0, 900))}</p>
          </div>

          <div class="ext-app-card">
            <h4>활성 정사 고정 원장 (${activeCanons.length}건 유지 중)</h4>
            ${activeCanons.length ? activeCanons.map((c, idx) => `
              <div class="gw-canon">
                <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px">
                  <b>${CARTRIDGES[c.cartridgeId]?.icon || '🎲'} ${esc(c.cartridgeLabel)} · ${esc(OUTCOME_LABEL[c.outcome] || c.outcome)} (${esc(c.npcName)})</b>
                  <span class="gw-pill">유지 ~T${Number(c.expiresTurn || 0)}</span>
                </div>
                <div style="color:var(--lb-muted);font-size:12px">${esc(c.closingLine || '')}</div>
                <div class="gw-bar-row" style="margin-top:8px">
                  <button type="button" class="ext-app-btn" data-ext-action="gw2-send-canon" data-idx="${idx}">본챗 전송</button>
                  <button type="button" class="ext-app-btn danger" data-ext-action="gw2-dismiss-canon" data-idx="${idx}">고정 해제</button>
                </div>
              </div>`).join('') : '<p class="ext-app-sub">현재 본챗에 고정된 장면 결과가 없습니다. 스테이지를 완료하면 자동으로 이곳에 기록되고 AI의 임의 번복이 차단됩니다.</p>'}
          </div>
        </div>
      `;

      const historyHtml = `
        <style>${APP_CSS}</style>
        <div class="gw-wrap">
          <div class="ext-app-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <h4 style="margin:0">장면 확정 기록 (${st.history.length})</h4>
              <button type="button" class="ext-app-btn danger" data-ext-action="gw2-clear-history">기록 비우기</button>
            </div>
            ${st.history.length ? st.history.map((h) => `
              <div class="gw-canon">
                <b>${CARTRIDGES[h.cartridgeId]?.icon || '🎲'} ${esc(h.cartridgeLabel)} · ${esc(OUTCOME_LABEL[h.outcome] || h.outcome)}</b> (${esc(h.npcName)})
                <div style="font-size:12px;color:var(--lb-muted);margin-top:4px">${esc(ensureArray(h.keyBeats).join(' → '))}</div>
                <div style="font-size:12px;margin-top:4px">${esc(h.closingLine || '')}</div>
                ${ensureArray(h.sceneLog).length ? `<details style="margin-top:6px"><summary style="cursor:pointer;font-size:12px;color:var(--lb-muted)">생성 로그 ${h.sceneLog.length}개</summary><div style="margin-top:6px">${h.sceneLog.slice(-12).map(e => `<div class="gw3-log-entry"><div class="gw3-log-meta">T${e.turn} · ${esc(e.speaker)}</div>${e.narration ? `<div class="gw3-log-narration">${esc(e.narration)}</div>` : ''}${e.dialogue ? `<div class="gw3-log-dialogue">"${esc(e.dialogue)}"</div>` : ''}</div>`).join('')}</div></details>` : ''}
              </div>`).join('') : '<p class="ext-app-sub">아직 완료된 인터랙티브 장면 기록이 없습니다.</p>'}
          </div>
        </div>
      `;

      return {
        title: 'Game Weaver v3',
        headerBadges: [
          connected ? 'LIBRA 연결됨' : '오프라인 폴백 모드',
          cfg.jevLlm === false ? 'JEV 규칙 판정' : 'JEV LLM 판정',
          `데이터 ${dataCount}/5`,
          cfg.enabled === false ? '정사 고정 꺼짐' : `정사 ${cfg.canonTurns || 5}턴 고정`,
          `활성 정사 ${activeCanons.length}건`
        ],
        headerActions: [
          { action: 'gw2-launch', label: '▶ 즉시 스테이지 열기', primary: true },
          { action: 'gw2-unlock', label: '단판 잠금 해제' }
        ],
        tabs: [
          { id: 'stage', label: '인터랙티브 스테이지', html: playHtml },
          { id: 'history', label: `확정 기록 (${st.history.length})`, html: historyHtml }
        ],
        footerHtml: '<span>LIBRA 데이터 → JEV LLM 실시간 판정 → 다중 에셋 합성 반응 → 실제 대사 → 본챗 영속 정사 고정</span>'
      };
    };

    const apiPublic = {
      version: PLUGIN_VERSION,
      cartridges: CARTRIDGE_ORDER,
      detectCartridge,
      readScene,
      readContext: async (scopeId, npcName = '') => {
        const sid = await scopeKeyOf(scopeId);
        return contextBridge.read(sid, npcName);
      },
      resolveAssets: async (npcName = '') => resolveCharacterAssets(npcName),
      coreSnapshot: async (scopeId = 'global') => (sdk?.core?.snapshot ? sdk.core.snapshot(scopeId) : null),
      getState: async (scopeId) => loadState(await scopeKeyOf(scopeId)),
      launchStage: async (opts = {}) => {
        const sid = await scopeKeyOf(opts);
        return launchInteractiveStage(sid, opts.cartridge || opts.mode || '');
      },
      promptBlocks: async (scopeId) => {
        const sid = await scopeKeyOf(scopeId);
        const st = await loadState(sid);
        return buildCanonPromptBlocks(st, st.lastSeenTurnIdx || 0);
      },
      history: async (scopeId) => (await loadState(await scopeKeyOf(scopeId))).history,
      selfCheck: () => ({ ok: true, pluginId: PLUGIN_ID, version: PLUGIN_VERSION, features: ['jev-llm', 'core-data', 'composite-assets', 'counter-play'] })
    };

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'Game Weaver v3',
      subtitle: '실시간 판정 LLM · 다중 에셋 합성 · LIBRA 코어 연동 인터랙티브 장면',
      icon: '🎭',
      accent: '#d9b26a',
      order: 86,
      settingsPage: true,
      render: appRender,
      onAction: async (action, payload = {}, ctx = {}) => {
        const scopeId = await scopeKeyOf(ctx);
        const st = await loadState(scopeId);

        if (action === 'gw3-toggle-cast') {
          const name = textOf(payload.npc || '');
          if (!name) return { refresh: false };
          const set = new Set(ensureArray(st.selectedCast).map(n => textOf(n)).filter(Boolean));
          if (set.has(name)) set.delete(name);
          else if (set.size < 3) set.add(name);
          else return { refresh: false, toast: '등장 인물은 최대 3명까지 고정할 수 있습니다.' };
          st.selectedCast = [...set].slice(0, 3);
          await saveState(scopeId, st);
          return { refresh: true };
        }
        if (action === 'gw3-clear-cast') {
          st.selectedCast = [];
          await saveState(scopeId, st);
          return { refresh: true, toast: '등장 인물 고정을 해제했습니다.' };
        }
        if (action === 'gw3-pick-npc') {
          const name = textOf(payload.npc || '');
          st.selectedNpc = name;
          await saveState(scopeId, st);
          return { refresh: true, toast: name ? `상대를 ${name}(으)로 지정했습니다.` : '상대 지정을 해제했습니다.' };
        }
        if (action === 'gw2-pick') {
          const id = String(payload.cart || 'auto');
          st.selectedCartridge = (id === 'auto' || CARTRIDGE_ORDER.includes(id)) ? id : 'auto';
          await saveState(scopeId, st);
          return { refresh: true };
        }
        if (action === 'gw2-launch') {
          const res = await launchInteractiveStage(scopeId, payload.cart || '');
          return res.ok ? { refresh: false } : { refresh: true, toast: res.toast || '스테이지를 열지 못했습니다.' };
        }
        if (action === 'gw2-unlock') {
          st.lockedTurnIdx = -1;
          await saveState(scopeId, st);
          return { refresh: true, toast: '현재 턴 단판 잠금을 해제했습니다.' };
        }
        if (action === 'gw2-send-canon') {
          const entry = st.activeConsequences[Number(payload.idx)];
          if (!entry) return { refresh: false };
          const res = await sendSummaryToChat(entry);
          return { refresh: false, toast: res.ok ? '본챗으로 결과를 전송했습니다.' : (res.copied ? '결과를 클립보드에 복사했습니다.' : '전송할 수 없습니다.') };
        }
        if (action === 'gw2-dismiss-canon') {
          const idx = Number(payload.idx);
          if (st.activeConsequences[idx]) {
            st.activeConsequences.splice(idx, 1);
            await saveState(scopeId, st);
          }
          return { refresh: true, toast: '정사 고정을 해제했습니다.' };
        }
        if (action === 'gw2-clear-history') {
          st.history = [];
          await saveState(scopeId, st);
          return { refresh: true, toast: '기록을 비웠습니다.' };
        }
        return { ok: true, refresh: false };
      }
    });

    // ── 본챗 프롬프트 주입 & 라이프사이클 훅 ──
    const contributePrompt = async (turnContext = {}) => {
      if (settings().enabled === false) return [];
      const scopeId = textOf(turnContext?.scopeId || turnContext?.scope?.rawScopeId || turnContext?.scope?.scopeId);
      if (!scopeId) return [];
      const st = await loadState(scopeId);
      const currentTurn = Number(turnContext?.turn || 0);
      return buildCanonPromptBlocks(st, currentTurn);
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
          contextBridge.clear();
          st.activeConsequences = st.activeConsequences.filter(c => idx <= Number(c.expiresTurn || 0));
          await saveState(scopeId, st);
        }
      },
      async onTurnReverted({ scope, scopeId: directScopeId } = {}) {
        const scopeId = textOf(scope?.rawScopeId || scope?.scopeId || directScopeId || 'global');
        sceneCache.delete(scopeId);
        contextBridge.clear();
        const st = await loadState(scopeId);
        st.lockedTurnIdx = -1;
        await saveState(scopeId, st);
      },
      async onChatCopied() { sceneCache.clear(); contextBridge.clear(); },
      async onChatBranched() { sceneCache.clear(); contextBridge.clear(); },
      async onColdStart() { sceneCache.clear(); contextBridge.clear(); },
      async onReanalyze() { sceneCache.clear(); contextBridge.clear(); },
      async onSettingsChanged() {},
      selfCheck: () => ({ ok: true, pluginId: PLUGIN_ID, version: PLUGIN_VERSION })
    };

    try {
      if (typeof sdk.ui.registerDockButton === 'function') {
        dockDispose = sdk.ui.registerDockButton({
          id: `${PLUGIN_ID}:dock`,
          label: '장면 스테이지',
          shortLabel: '스테이지',
          icon: '🎭',
          placement: 'both',
          category: 'narrative',
          order: 72,
          title: '풀스크린 인터랙티브 장면 스테이지 열기',
          onClick: () => ({ openApp: PLUGIN_ID })
        });
      }
    } catch (_) {}

    sdk.onUnload(() => {
      stopped = true;
      try { activeStageClose?.(); } catch (_) {}
      try { dockDispose?.(); } catch (_) {}
      fullAssetCache.clear();
      backdropCache.clear();
      sceneCache.clear();
      catalogCache = null;
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_GameWeaverAPI === apiPublic) {
        try { delete globalThis.LIBRA_GameWeaverAPI; } catch (_) {}
      }
    });

    if (typeof globalThis !== 'undefined') globalThis.LIBRA_GameWeaverAPI = apiPublic;
    return hooks;
  };

  LibraLink.define(manifest, factory, { pluginName: 'libra_game_weaver_v3' });
})();
