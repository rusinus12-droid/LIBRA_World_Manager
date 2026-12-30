//@name libra_voice_director
//@display-name LIBRA Voice Director TTS
//@author rusinus12-droid
//@api 3.0
//@version 1.3.3
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/libra_voice_director.js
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

  const PLUGIN_ID = 'libra.voice.director';
  const PLUGIN_VERSION = '1.3.3';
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
    .vd-cardhead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 8px}
    .vd-cardhead h4{margin:0}
    .vd-pill-btn{border:0;background:transparent;color:#f9a8d4;font:inherit;font-size:11px;font-weight:700;cursor:pointer;padding:0 0 0 4px}
    .vd-pill-btn:hover{text-decoration:underline}
    .vd-pill-btn:focus-visible{outline:2px solid #f472b6;outline-offset:1px;border-radius:4px}
  `;

  // Shared helpers come from the inlined LibraLink SDK (single source of truth: sdk/libra-link.js).
  const { escHtml } = LibraLink.utils.text;
  const { getHostApi } = LibraLink.utils.host;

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
      return '';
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
    .replace(/<((?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar))\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(?:[a-z0-9_-]+[-_])?(?:statusdata|status|statusbar|status[-_]?bar|status[-_]?window|status[-_]?panel|status[-_]?box|hud|infobar|info[-_]?bar)\b[^>]*\/?>/gi, ' ')
    .replace(/<ooc\b[^>]*>[\s\S]*?<\/ooc>/gi, ' ')
    .replace(/<lb-xnai\b[^>]*>[\s\S]*?<\/lb-xnai>/gi, ' ')
    .replace(/\[\[(?:비밀|secret)(?:[^\]]*)\]\][\s\S]*?\[\[\/\s*(?:비밀|secret)\s*\]\]/gi, ' ')
    .replace(/\[\[(?:공개|reveal)(?:\s+[^\]]*)?\]\]/gi, ' ')
    .replace(/\{\{(?:inlay|img)::[^}]*\}\}/gi, ' ')
    .replace(/<img\b[^>]*\/?>/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<(?!\/?(?:i|em)\b)[^>]+>/gi, ' ')
    .replace(/<[a-zA-Z][a-zA-Z0-9:_-]*(?:\s+[^<>]*)?$/gi, ' ')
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

  const tryParseJson = (raw, { strict = false } = {}) => {
    const s = String(raw || '')
      .replace(/<(?:thoughts?|thinking|think|reasoning|analysis)>[\s\S]*?<\/(?:thoughts?|thinking|think|reasoning|analysis)>/gi, '')
      .replace(/<(?:thoughts?|thinking|think|reasoning|analysis)>[\s\S]*$/gi, '')
      .replace(/```(?:json)?/gi, '')
      .trim();
    if (!s) return null;
    try { return JSON.parse(s); } catch (_) {}
    const m = /\[[\s\S]*\]|\{[\s\S]*\}/.exec(s);
    if (m) {
      try { return JSON.parse(m[0]); } catch (_) {}
    }
    if (strict) return null;
    const arrAt = s.indexOf('[');
    if (arrAt >= 0) {
      const items = [];
      let depth = 0;
      let start = -1;
      let inStr = false;
      for (let i = arrAt + 1; i < s.length; i += 1) {
        const c = s[i];
        if (inStr) {
          if (c === '\\') i += 1;
          else if (c === '"') inStr = false;
        } else if (c === '"') {
          inStr = true;
        } else if (c === '{') {
          if (depth === 0) start = i;
          depth += 1;
        } else if (c === '}') {
          depth -= 1;
          if (depth === 0 && start >= 0) {
            try { items.push(JSON.parse(s.slice(start, i + 1))); } catch (_) {}
            start = -1;
          }
        } else if (c === ']' && depth === 0) {
          break;
        }
      }
      if (items.length) return items;
    }
    return null;
  };

  const manifest = {
    id: PLUGIN_ID,
    name: 'Voice Director TTS',
    version: PLUGIN_VERSION,
    description: 'LIBRA 대본 분석 + RisuStand 보이스 API(Fish Speech / OpenAI / Qwen3 / Web Speech), 채팅 화면 미니 플레이어와 책장 플로팅바 1클릭 읽기를 제공합니다.',
    capabilities: ['memory:read', 'llm:aux', 'storage:scoped', 'ui:slot'],
    permissions: [
      { id: 'db', label: 'DB 읽기', reason: '현재 채팅 대사·화자 정보 조회' }
    ],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: 'Voice Director 사용', section: '일반' },
      { key: 'useAIDirector', type: 'boolean', defaultValue: true, label: 'AI로 화자·감정·연출 정하기', description: 'LIBRA 본체 AI 연결로 화자·감정·발성 태그를 배정합니다.', section: '일반' },
      { key: 'autoReadOnNewTurn', type: 'boolean', defaultValue: false, label: '새 AI 응답 자동 읽기', description: '새 응답이 요약되면 바로 읽기 시작합니다.', section: '일반' },
      {
        key: 'provider', type: 'select', defaultValue: 'webspeech', label: '보이스 TTS 엔진', section: '오디오',
        options: [
          { value: 'webspeech', label: '브라우저 Web Speech (무료 내장)' },
          { value: 'fish_local', label: 'Fish Speech 로컬 (/v1/tts)' },
          { value: 'openai_compat_local', label: 'OpenAI 호환 로컬 허브 (Qwen3 / LocalAI / vLLM-Omni)' },
          { value: 'fish_cloud', label: 'Fish Audio Cloud (상용)' },
          { value: 'openai_compat_cloud', label: 'OpenAI TTS / 호환 상용 API' },
          { value: 'openai', label: 'OpenAI 호환 TTS (예전 저장값)' },
        ],
      },
      { key: 'ttsEndpoint', type: 'text', defaultValue: '', label: '보이스 API 엔드포인트 URL', description: '비워두면 선택한 엔진의 기본 주소를 사용합니다.', placeholder: 'http://127.0.0.1:8080/v1/tts', section: '오디오' },
      { key: 'ttsModel', type: 'text', defaultValue: '', label: 'TTS 모델 이름', description: '비워두면 엔진 기본 모델을 씁니다. Fish (s2-pro, s1), OpenAI (gpt-4o-mini-tts, tts-1) 등', section: '오디오' },
      {
        key: 'ttsFormat', type: 'select', defaultValue: 'mp3', label: '오디오 포맷', section: '오디오',
        options: [{ value: 'mp3', label: 'MP3' }, { value: 'wav', label: 'WAV' }, { value: 'opus', label: 'OPUS' }],
      },
      {
        key: 'fishTagStyle', type: 'select', defaultValue: 'brackets', label: 'Fish 발성 태그 형식', section: '오디오',
        options: [{ value: 'brackets', label: '[대괄호] Fish S2' }, { value: 'parens', label: '(소괄호) Fish S1' }, { value: 'none', label: '태그 넣지 않음' }],
      },
      { key: 'ttsTemperature', type: 'number', defaultValue: 0.78, min: 0.1, max: 1.2, step: 0.05, label: 'Fish Temperature', description: '높을수록 억양이 다양해집니다.', section: '오디오' },
      { key: 'ttsTopP', type: 'number', defaultValue: 0.8, min: 0.1, max: 1.0, step: 0.05, label: 'Fish Top-P', section: '오디오' },
      { key: 'defaultRate', type: 'number', defaultValue: 1.0, min: 0.5, max: 2.0, step: 0.1, label: '기본 읽기 속도', description: '목소리마다 따로 정하지 않았을 때 쓰는 속도입니다. 1이 보통입니다.', section: '오디오' },
      {
        key: 'miniPlayer', type: 'select', defaultValue: 'always', label: 'LIBRA 플로팅바 플레이어 위젯', description: 'LIBRA 본체 플로팅바 대시보드에 읽기·일시정지·이전·다음 위젯을 표시합니다.', section: 'LIBRA 플로팅바',
        options: [{ value: 'always', label: '항상 표시' }, { value: 'playing', label: '읽는 동안만 표시' }, { value: 'off', label: '끄기' }],
      },
    ],
  };

  const factory = (sdk) => {
    const VOICE_API_STORAGE_KEY = 'voice-api-config';
    const MAX_AUDIO_CACHE = 60;
    const MAX_AUDIO_BYTES = 24 * 1024 * 1024;
    let stopped = false;
    let lastScript = null;
    let selectedTurnIdx = -1;
    let settingsView = false;
    let unregisterBarBtn = null;
    let unregisterLaunchBtn = null;
    let playbackToken = 0;
    let playbackSession = null;
    let currentAudioEl = null;
    let currentAudioFinish = null;
    let currentUtterance = null;
    let currentUtterFinish = null;
    let currentBlobUrl = '';
    let pauseWaiters = [];
    const playbackState = { active: false, paused: false, preparing: false, index: 0, total: 0, speaker: '', turnKey: '', error: '' };
    const audioCache = new Map();
    const audioOrder = [];
    let audioTotalBytes = 0;

    const settings = () => sdk.settings.getAll();
    const resolveScope = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      try {
        const s = await sdk.memory.getScope();
        if (s?.scopeId) return String(s.scopeId);
      } catch (_) {}
      return 'global';
    };

    // The engine lives in the extension settings, so the ⚙ 설정 page, the LIBRA hub and the public API change the
    // same values. Storage keeps only what is not a setting: the API key and what the last discovery found.
    const ENGINE_SETTING_KEYS = Object.freeze({
      provider: 'provider', apiUrl: 'ttsEndpoint', model: 'ttsModel', format: 'ttsFormat', fishTagStyle: 'fishTagStyle',
      temperature: 'ttsTemperature', topP: 'ttsTopP', autoReadOnNewTurn: 'autoReadOnNewTurn',
    });
    const STORED_VOICE_KEYS = ['apiKey', 'timeoutMs', 'discoveredModels', 'discoveredVoices', 'statusMsg', 'healthy'];
    const pickOne = (v, allowed, fallback) => (allowed.includes(String(v ?? '').toLowerCase()) ? String(v).toLowerCase() : fallback);
    const clampNum = (v, lo, hi, fallback) => (v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : fallback);

    const readStoredVoice = async () => {
      const raw = await sdk.storage.getItem(VOICE_API_STORAGE_KEY, 'global');
      return raw && typeof raw === 'object' ? raw : {};
    };
    const writeStoredVoice = async (data = {}) => {
      const keep = { engineInSettings: true };
      for (const k of STORED_VOICE_KEYS) if (data[k] !== undefined) keep[k] = data[k];
      await sdk.storage.setItem(VOICE_API_STORAGE_KEY, keep, 'global');
      return keep;
    };

    // Older versions kept the engine in storage, where it silently won over the settings page.
    // Move those values into the settings once; if storage cannot be read yet, try again on the next load.
    let migration = null;
    const migrateStoredEngine = () => {
      if (!migration) {
        migration = (async () => {
          const stored = await readStoredVoice();
          if (stored.engineInSettings) return;
          const patch = {};
          for (const [field, key] of Object.entries(ENGINE_SETTING_KEYS)) {
            if (stored[field] !== undefined && stored[field] !== null && stored[field] !== '') patch[key] = stored[field];
          }
          if (patch.provider !== undefined) patch.provider = canonicalProvider(patch.provider);
          if (Object.keys(patch).length) await sdk.settings.setMany(patch);
          await writeStoredVoice(stored);
        })().catch(() => { migration = null; });
      }
      return migration;
    };

    const loadVoiceApiConfig = async () => {
      await migrateStoredEngine();
      const s = settings();
      const stored = await readStoredVoice().catch(() => ({}));
      const prov = canonicalProvider(s.provider || 'webspeech');
      const meta = TTS_PROVIDER_META[prov] || TTS_PROVIDER_META.webspeech;
      const rawUrl = String(s.ttsEndpoint || '').trim();
      return {
        provider: prov,
        apiUrl: prov === 'webspeech' || !rawUrl ? '' : normalizeTtsEndpointUrl(rawUrl, prov),
        apiKey: String(stored.apiKey || ''),
        model: prov === 'webspeech' ? '' : String(s.ttsModel || meta.model || '').trim(),
        format: pickOne(s.ttsFormat, ['mp3', 'wav', 'opus'], 'mp3'),
        fishTagStyle: pickOne(s.fishTagStyle, ['brackets', 'parens', 'none'], 'brackets'),
        temperature: clampNum(s.ttsTemperature, 0.1, 1.2, 0.78),
        topP: clampNum(s.ttsTopP, 0.1, 1.0, 0.8),
        timeoutMs: clampNum(stored.timeoutMs, 5000, 180000, 45000),
        autoReadOnNewTurn: s.autoReadOnNewTurn === true,
        discoveredModels: Array.isArray(stored.discoveredModels) ? stored.discoveredModels : [],
        discoveredVoices: Array.isArray(stored.discoveredVoices) ? stored.discoveredVoices : [],
        statusMsg: String(stored.statusMsg || ''),
        healthy: stored.healthy === true,
      };
    };

    const saveVoiceApiConfig = async (patch = {}) => {
      await migrateStoredEngine();
      const cur = await loadVoiceApiConfig();
      const prov = canonicalProvider(patch.provider !== undefined ? patch.provider : cur.provider);
      const set = {};
      if (patch.provider !== undefined) {
        set.provider = prov;
        // Another engine without its own address or model starts from that engine's defaults.
        if (prov !== cur.provider) {
          if (patch.apiUrl === undefined) set.ttsEndpoint = '';
          if (patch.model === undefined) set.ttsModel = '';
        }
      }
      if (patch.apiUrl !== undefined) {
        const raw = String(patch.apiUrl || '').trim();
        set.ttsEndpoint = prov === 'webspeech' || !raw ? '' : normalizeTtsEndpointUrl(raw, prov);
      }
      if (patch.model !== undefined) set.ttsModel = String(patch.model || '').trim();
      if (patch.format !== undefined) set.ttsFormat = pickOne(patch.format, ['mp3', 'wav', 'opus'], cur.format);
      if (patch.fishTagStyle !== undefined) set.fishTagStyle = pickOne(patch.fishTagStyle, ['brackets', 'parens', 'none'], cur.fishTagStyle);
      if (patch.temperature !== undefined) set.ttsTemperature = clampNum(patch.temperature, 0.1, 1.2, cur.temperature);
      if (patch.topP !== undefined) set.ttsTopP = clampNum(patch.topP, 0.1, 1.0, cur.topP);
      if (patch.autoReadOnNewTurn !== undefined) set.autoReadOnNewTurn = Boolean(patch.autoReadOnNewTurn);
      if (Object.keys(set).length) await sdk.settings.setMany(set);
      if (STORED_VOICE_KEYS.some(k => patch[k] !== undefined)) {
        const next = { ...(await readStoredVoice()) };
        for (const k of STORED_VOICE_KEYS) {
          if (patch[k] !== undefined) next[k] = k === 'apiKey' ? String(patch[k] || '').trim() : patch[k];
        }
        await writeStoredVoice(next);
      }
      return loadVoiceApiConfig();
    };

    // Script cache (LRU): newest-used last in `order`. Capped by count and by serialized size so a long chat
    // never bloats the stored voice-state; orphans (scripts missing from `order`) are dropped oldest-first.
    const SCRIPT_CACHE_MAX = 30;
    const SCRIPT_CACHE_MAX_CHARS = 400000;
    const pruneScriptCache = (st) => {
      const scripts = st.scripts && typeof st.scripts === 'object' ? st.scripts : {};
      const ordered = (Array.isArray(st.order) ? st.order : []).map(String).filter((k, i, a) => scripts[k] && a.indexOf(k) === i);
      const orphans = Object.keys(scripts)
        .filter(k => !ordered.includes(k))
        .sort((a, b) => Number(scripts[a]?.createdAt || 0) - Number(scripts[b]?.createdAt || 0));
      let keep = [...orphans, ...ordered];
      while (keep.length > SCRIPT_CACHE_MAX) keep.shift();
      const sizeOf = (keys) => keys.reduce((n, k) => n + JSON.stringify(scripts[k] || {}).length, 0);
      while (keep.length > 1 && sizeOf(keep) > SCRIPT_CACHE_MAX_CHARS) keep.shift();
      const next = {};
      keep.forEach(k => { next[k] = scripts[k]; });
      st.scripts = next;
      st.order = keep;
      return st;
    };
    const touchScript = (st, turnKey) => {
      if (!st.scripts[turnKey]) return false;
      if (st.order[st.order.length - 1] === turnKey) return false;
      st.order = [...st.order.filter(k => k !== turnKey), turnKey];
      return true;
    };
    const loadState = async (scopeId) => {
      const raw = await sdk.storage.getItem('voice-state', scopeId).catch(() => null);
      return pruneScriptCache({
        voices: raw?.voices && typeof raw.voices === 'object' ? raw.voices : {},
        scripts: raw?.scripts && typeof raw.scripts === 'object' ? raw.scripts : {},
        order: Array.isArray(raw?.order) ? raw.order : [],
        hidden: Array.isArray(raw?.hidden) ? raw.hidden.map(String) : [],
      });
    };
    const saveState = async (scopeId, st) => {
      pruneScriptCache(st);
      await sdk.storage.setItem('voice-state', {
        voices: st?.voices || {},
        scripts: st?.scripts || {},
        order: Array.isArray(st?.order) ? st.order : [],
        hidden: Array.isArray(st?.hidden) ? st.hidden : [],
      }, scopeId);
    };

    // Entity names often carry notes ("이름, 직업", "이름(본명)"); the speaker is the name in front of them.
    const cleanSpeakerName = (raw) => String(raw || '')
      .replace(/\s*[(（][^()（）]*[)）]/gu, ' ')
      .split(/\s*[,，、]\s*/u)[0]
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
    const normalizeNarratorKey = (raw) => {
      const s = String(raw || '').trim();
      return /^(?:narrator|해설(?:\s*\(narrator\))?|나레이터|내레이터)$/i.test(s) ? 'Narrator' : s;
    };
    const voiceFor = (st, speaker) => {
      const map = st?.voices;
      if (!map || typeof map !== 'object') return {};
      const norm = normalizeNarratorKey(speaker);
      const clean = cleanSpeakerName(norm);
      if (map[speaker]) return map[speaker];
      if (map[norm]) return map[norm];
      if (clean && map[clean]) return map[clean];
      const targetLower = (clean || norm).toLowerCase();
      if (!targetLower) return {};
      for (const [k, v] of Object.entries(map)) {
        const kNorm = normalizeNarratorKey(k);
        const kClean = cleanSpeakerName(kNorm);
        if (kNorm.toLowerCase() === targetLower || (kClean && kClean.toLowerCase() === targetLower)) return v;
      }
      return {};
    };

    const getCast = async (options = {}) => {
      const scopeId = await resolveScope(options);
      const st = options.state || (await loadState(scopeId));
      const hidden = new Set(st.hidden);
      const names = [];
      const add = (raw, clean = true) => {
        const n = raw === 'Narrator' ? 'Narrator' : (clean ? cleanSpeakerName(raw) : String(raw || '').trim());
        if (n && !hidden.has(n) && !names.includes(n)) names.push(n);
      };
      add('Narrator');
      try {
        const api = getHostApi();
        const ch = typeof api?.getCharacter === 'function' ? await api.getCharacter() : null;
        if (ch?.name) add(ch.name);
      } catch (_) {}
      try {
        const snap = await sdk.memory.getSnapshot({ scopeId, includeTurns: false, includeEpisodes: false });
        for (const c of (snap?.continuityState?.characters || [])) if (c?.name) add(c.name);
        for (const n of (snap?.lastSceneHead?.cast || [])) if (n) add(n);
      } catch (_) {}
      // Speakers the recent scripts use, and anyone who already has a voice, so they can be set or deleted here.
      for (const key of st.order.slice(-5)) {
        for (const seg of (st.scripts[key]?.segments || [])) if (seg?.speaker && seg.speaker !== 'Unknown') add(seg.speaker);
      }
      for (const sp of Object.keys(st.voices)) add(sp, false);
      return names;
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
        if (touchScript(st, turnKey)) await saveState(scopeId, st);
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
          'Use a cast name from the Known cast list in the user message for "speaker" (no notes or brackets), and "Narrator" for narration.',
          spec.llmGuide,
          'Write "emotion" in the story language (e.g. "긴장", "속삭임" for Korean).',
          'Return STRICT JSON array: [{"index":0,"speaker":"...","emotion":"...","toneTag":"...","instruction":"..."}]',
        ].join('\n');
        const castHeader = `Known cast: ${cast.join(', ')}`;
        const BATCH_SIZE = 24;
        const byIdx = new Map();
        for (let i = 0; i < segments.length; i += BATCH_SIZE) {
          const batch = segments.slice(i, i + BATCH_SIZE);
          const batchTokens = Math.min(8192, Math.max(2400, batch.length * 140 + 600));
          const user = `${castHeader}\n\n${batch.map(s => `[${s.index}] (${s.kind}) ${s.text}`).join('\n')}`;
          try {
            const res = await sdk.llm.call(sys, user, {
              title: '음성 대본 화자·연출 배정',
              label: 'voice-director:assign',
              preferAux: true,
              maxTokens: batchTokens,
              stripThinkingTags: true
            });
            if (res && typeof res === 'object' && res.skipped) continue;
            const rawOut = typeof res === 'string' ? res : String(res?.text || res?.content || '');
            let parsed = tryParseJson(rawOut, { strict: true });
            let list = Array.isArray(parsed) ? parsed : parsed?.segments;
            if ((!Array.isArray(list) || !list.length) && /[\[{]/.test(rawOut)) {
              const retryRes = await sdk.llm.call(sys, user, {
                title: '음성 대본 화자·연출 재시도',
                label: 'voice-director:assign:retry',
                preferAux: true,
                maxTokens: Math.min(12000, batchTokens * 2),
                stripThinkingTags: true
              });
              if (!(retryRes && typeof retryRes === 'object' && retryRes.skipped)) {
                const retryOut = typeof retryRes === 'string' ? retryRes : String(retryRes?.text || retryRes?.content || '');
                parsed = tryParseJson(retryOut) || tryParseJson(rawOut);
              } else {
                parsed = tryParseJson(rawOut);
              }
              list = Array.isArray(parsed) ? parsed : parsed?.segments;
            }
            if (Array.isArray(list) && list.length) {
              list.forEach((x) => {
                if (x && x.index !== undefined) byIdx.set(Number(x.index), x);
              });
            }
          } catch (_) {}
        }
        if (byIdx.size > 0) {
          directedBy = 'ai';
          segments = segments.map((seg) => {
            const hit = byIdx.get(seg.index);
            if (!hit) return seg;
            const emo = String(hit.emotion || seg.emotion || '보통');
            const cleanTag = sanitizeModelToneTag(hit.toneTag || EMOTION_TO_TONE[emo] || '', spec);
            return {
              ...seg,
              speaker: String(hit.speaker || '').trim() === 'Narrator' ? 'Narrator' : (cleanSpeakerName(hit.speaker) || seg.speaker || 'Narrator'),
              emotion: emo,
              toneTag: cleanTag,
              instruction: String(hit.instruction || '').trim().slice(0, 220),
            };
          });
        }
      }

      if (directedBy === 'heuristic') {
        segments = heuristicAssign(segments, cast).map(seg => ({
          ...seg,
          toneTag: sanitizeModelToneTag(seg.toneTag, spec)
        }));
      }

      const script = { turnKey, textHash, directedBy, modelSpecId: spec.id, createdAt: Date.now(), segments, cached: false };
      st.scripts[turnKey] = script;
      st.order = [...st.order.filter(k => k !== turnKey), turnKey];
      await saveState(scopeId, st);
      lastScript = script;
      return script;
    };

    const clearAudioCache = () => {
      audioCache.clear();
      audioOrder.length = 0;
      audioTotalBytes = 0;
    };

    const setVoiceProfile = async (speaker, profile = {}, options = {}) => {
      const key = normalizeNarratorKey(speaker);
      if (!key) return null;
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      st.voices[key] = {
        voiceName: String(profile.voiceName ?? '').trim(),
        rate: Number.isFinite(Number(profile.rate)) && Number(profile.rate) > 0 ? Number(profile.rate) : Number(settings().defaultRate || 1.0),
        pitch: Number.isFinite(Number(profile.pitch)) && Number(profile.pitch) > 0 ? Number(profile.pitch) : 1.0,
      };
      st.hidden = st.hidden.filter(x => x !== key);
      clearAudioCache();
      await saveState(scopeId, st);
      return st.voices[key];
    };

    // Takes a speaker off the voice list (and drops its voice). It comes back with restoreSpeaker.
    const removeSpeaker = async (speaker, options = {}) => {
      const sp = String(speaker || '').trim();
      if (!sp || sp === 'Narrator') return null;
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      delete st.voices[sp];
      st.hidden = [...st.hidden.filter(x => x !== sp), sp].slice(-200);
      await saveState(scopeId, st);
      return { hidden: st.hidden.slice() };
    };
    const restoreSpeaker = async (speaker, options = {}) => {
      const sp = String(speaker || '').trim();
      const scopeId = await resolveScope(options);
      const st = await loadState(scopeId);
      st.hidden = st.hidden.filter(x => x !== sp);
      await saveState(scopeId, st);
      return { hidden: st.hidden.slice() };
    };

    // ── Binary Fetch & Audio Synthesis (ported from RisuStand tts_provider.rs) ──
    const hostFetch = async (url, init = {}, timeoutMs = 0) => {
      const api = getHostApi();
      const safeInit = { ...init };
      delete safeInit.signal;
      const runFetch = () => {
        if (typeof api?.nativeFetch === 'function') return api.nativeFetch(url, safeInit);
        if (typeof api?.risuFetch === 'function') return api.risuFetch(url, safeInit);
        if (typeof fetch === 'function') return fetch(url, safeInit);
        return Promise.reject(new Error('네트워크 fetch API를 사용할 수 없습니다.'));
      };
      const ms = Math.max(0, Number(timeoutMs || 0));
      if (!ms) return runFetch();
      let timer = null;
      try {
        return await Promise.race([
          runFetch(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(`TTS 요청 시간 초과 (${ms}ms)`)), ms);
          })
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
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
        throw new Error(`${meta.label} 보이스 API 키가 비어 있습니다. ⚙ 설정 › 오디오에서 입력하세요.`);
      }

      const effectiveScope = opts.scopeId ? String(opts.scopeId) : await resolveScope(opts);
      const st = opts.state || (await loadState(effectiveScope));
      const prof = voiceFor(st, seg?.speaker);
      const overrideVoice = String(opts.voiceId ?? opts.voiceName ?? '').trim();
      const voiceId = overrideVoice || String(prof.voiceName || '').trim();
      const overrideSpeed = Number(opts.speed ?? opts.rate);
      const speed = (Number.isFinite(overrideSpeed) && overrideSpeed > 0)
        ? overrideSpeed
        : Number(prof.rate || settings().defaultRate || 1.0);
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

      const resp = await hostFetch(endpoint, { method: 'POST', headers, body: JSON.stringify(payload) }, vcfg.timeoutMs);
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

      const discTimeoutMs = Math.min(15000, Math.max(2000, Number(vcfg.timeoutMs || 15000)));
      if (prov === 'fish_local') {
        const tryGet = async (u) => { try { const r = await hostFetch(u, { method: 'GET', headers: hdrs }, discTimeoutMs); return r.ok ? r : null; } catch (_) { return null; } };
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
            const r = await hostFetch('https://api.fish.audio/model?self=true&page_size=20', { method: 'GET', headers: hdrs }, discTimeoutMs);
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
        const mr = await hostFetch(`${v1Base}/models`, { method: 'GET', headers: oaHdr }, discTimeoutMs);
        if (mr.ok) {
          healthy = true;
          const mj = await mr.json().catch(() => null);
          const list = Array.isArray(mj?.data) ? mj.data : (Array.isArray(mj?.models) ? mj.models : []);
          for (const x of list) { const id = String(x?.id || x || '').trim(); if (id && !models.includes(id)) models.push(id); }
        }
      } catch (_) {}
      if (prov === 'openai_compat_local') {
        try {
          const vr = await hostFetch(`${v1Base}/audio/voices`, { method: 'GET', headers: oaHdr }, discTimeoutMs);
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
      const busy = playbackState.active || playbackState.preparing;
      sdk.ui.updateDockButton?.('read-latest', busy
        ? {
            icon: '■',
            shortLabel: '정지',
            label: '음성 읽기 정지',
            badge: playbackState.preparing ? '준비' : (playbackState.total ? `${playbackState.index}/${playbackState.total}` : '재생 중'),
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
    // Every control that shows playback (Book Dock button, chat-screen mini player) is told here.
    const notifyPlayback = () => {
      syncDockButtons();
      void scheduleMini();
    };

    const cleanupAudioPlayer = () => {
      const finish = currentAudioFinish;
      currentAudioFinish = null;
      if (currentAudioEl) {
        try { currentAudioEl.pause?.(); currentAudioEl.onended = null; currentAudioEl.onerror = null; } catch (_) {}
        currentAudioEl = null;
      }
      if (currentBlobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(currentBlobUrl); } catch (_) {}
      }
      currentBlobUrl = '';
      if (finish) finish(false);
    };

    const releasePauseWaiters = () => {
      const list = pauseWaiters;
      pauseWaiters = [];
      for (const fn of list) { try { fn(); } catch (_) {} }
    };
    // Waits while playback is paused; false when this run was replaced or stopped in the meantime.
    const waitWhilePaused = async (token) => {
      while (playbackState.paused && playbackToken === token && !stopped) {
        await new Promise((resolve) => { pauseWaiters.push(resolve); });
      }
      return playbackToken === token && !stopped;
    };

    // Ends the current run (speech, audio, waits) so a new one can start; the shown state is left to the caller.
    const haltCurrent = () => {
      playbackToken += 1;
      try { globalThis?.speechSynthesis?.cancel?.(); } catch (_) {}
      const utter = currentUtterFinish;
      currentUtterFinish = null;
      currentUtterance = null;
      if (utter) utter(false);
      cleanupAudioPlayer();
      playbackState.paused = false;
      releasePauseWaiters();
    };

    const stopPlayback = () => {
      haltCurrent();
      playbackSession = null;
      playbackState.active = false;
      playbackState.preparing = false;
      playbackState.index = 0;
      playbackState.total = 0;
      playbackState.speaker = '';
      notifyPlayback();
      return { ok: true, stopped: true };
    };

    const pausePlayback = () => {
      if (!playbackState.active || playbackState.paused) return { ok: false, paused: playbackState.paused };
      playbackState.paused = true;
      try { globalThis?.speechSynthesis?.pause?.(); } catch (_) {}
      try { currentAudioEl?.pause?.(); } catch (_) {}
      notifyPlayback();
      return { ok: true, paused: true };
    };

    const resumePlayback = () => {
      if (!playbackState.active || !playbackState.paused) return { ok: false, paused: false };
      playbackState.paused = false;
      try { globalThis?.speechSynthesis?.resume?.(); } catch (_) {}
      try {
        const p = currentAudioEl?.play?.();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (!playbackState.paused) {
              try { currentAudioFinish?.(false); } catch (_) {}
            }
          });
        }
      } catch (_) {}
      releasePauseWaiters();
      notifyPlayback();
      return { ok: true, paused: false };
    };

    // Moves inside the script being read: -1 = previous line, +1 = next line (past the last line stops).
    const skipPlayback = async (delta = 1) => {
      const sess = playbackSession;
      if (!sess || !playbackState.active) return { ok: false, reason: 'not_playing' };
      const step = Number(delta) < 0 ? -1 : 1;
      const cur = Math.max(0, playbackState.index - 1);
      if (step > 0 && cur >= sess.segments.length - 1) return stopPlayback();
      return speakScript(sess.segments, sess.scopeId, sess.turnKey, { startAt: Math.max(0, cur + step) });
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
      let settled = false;
      const finish = (played) => {
        if (settled) return;
        settled = true;
        if (currentAudioFinish === finish) currentAudioFinish = null;
        if (currentAudioEl === audio) cleanupAudioPlayer();
        resolve({ played });
      };
      currentAudioFinish = finish;
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      // A pause right as the line starts rejects play(); resume plays it again instead of skipping the line.
      Promise.resolve(audio.play?.()).catch(() => { if (!playbackState.paused) finish(false); });
    });

    const speakUtterance = (synth, Utter, seg, prof) => new Promise((resolve) => {
      const u = new Utter(seg.text);
      u.rate = Number(prof.rate || settings().defaultRate || 1.0);
      u.pitch = Number(prof.pitch || 1.0);
      try {
        const want = String(prof.voiceName || '').trim();
        const voices = want && typeof synth.getVoices === 'function' ? synth.getVoices() : [];
        const hit = (voices || []).find(v => v.name === want || v.voiceURI === want);
        if (hit) u.voice = hit;
      } catch (_) {}
      let settled = false;
      let guard = null;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        if (guard) clearTimeout(guard);
        if (currentUtterFinish === finish) { currentUtterFinish = null; currentUtterance = null; }
        resolve(ok);
      };
      // Some browsers drop the end event of an utterance; move on after a generous wait (never while paused).
      const limit = Math.max(8000, String(seg.text || '').length * 400);
      const arm = () => { guard = setTimeout(() => { if (playbackState.paused) arm(); else finish(true); }, limit); };
      currentUtterFinish = finish;
      currentUtterance = u;
      u.onend = () => finish(true);
      u.onerror = () => finish(false);
      arm();
      synth.speak(u);
    });

    // Starts reading `segments` from opts.startAt and resolves once the first line is under way (or nothing could
    // play). The rest keeps playing in the background; stop, pause and skip act on it through playbackToken.
    const speakScript = async (segments = [], scopeId = 'global', turnKey = '', opts = {}) => {
      if (!Array.isArray(segments) || !segments.length) return { ok: false, reason: 'empty_segments' };
      const startAt = Math.max(0, Math.min(segments.length - 1, Math.floor(Number(opts.startAt) || 0)));
      const vcfg = await loadVoiceApiConfig();
      const prov = canonicalProvider(vcfg.provider);
      const synth = typeof globalThis !== 'undefined' ? globalThis.speechSynthesis : null;
      const Utter = typeof globalThis !== 'undefined' ? globalThis.SpeechSynthesisUtterance : null;
      if (prov === 'webspeech' && (!synth || !Utter)) return { ok: false, mode: 'webspeech', reason: 'no_tts_runtime' };
      const st = await loadState(scopeId);
      haltCurrent();
      const token = playbackToken;
      playbackSession = { segments, scopeId, turnKey: String(turnKey || '') };
      Object.assign(playbackState, {
        active: true, paused: false, preparing: false, index: startAt + 1, total: segments.length,
        speaker: segments[startAt]?.speaker || '', turnKey: String(turnKey || ''), error: '',
      });
      notifyPlayback();

      let markStarted = () => {};
      const started = new Promise((resolve) => { markStarted = resolve; });
      const at = (i) => {
        playbackState.index = i + 1;
        playbackState.speaker = segments[i]?.speaker || '';
        notifyPlayback();
      };
      const run = async () => {
        let played = 0;
        if (prov === 'webspeech') {
          for (let i = startAt; i < segments.length; i += 1) {
            if (!(await waitWhilePaused(token))) break;
            at(i);
            const baseProf = voiceFor(st, segments[i].speaker);
            const mergedProf = opts.voiceOverride
              ? {
                  ...baseProf,
                  ...(opts.voiceOverride.voiceName ? { voiceName: opts.voiceOverride.voiceName } : {}),
                  ...(opts.voiceOverride.rate ? { rate: opts.voiceOverride.rate } : {}),
                  ...(opts.voiceOverride.pitch ? { pitch: opts.voiceOverride.pitch } : {}),
                }
              : baseProf;
            const spoken = speakUtterance(synth, Utter, segments[i], mergedProf);
            played += 1;
            markStarted({ ok: true });
            await spoken;
          }
        } else {
          const synthAt = i => synthesizeSegment(segments[i], {
            cfg: vcfg,
            state: st,
            scopeId,
            ...(opts.voiceOverride?.voiceName ? { voiceId: opts.voiceOverride.voiceName } : {}),
            ...(opts.voiceOverride?.rate ? { speed: opts.voiceOverride.rate } : {}),
          }).catch(err => ({ ok: false, error: err }));
          let nextPromise = synthAt(startAt);
          for (let i = startAt; i < segments.length; i += 1) {
            if (stopped || playbackToken !== token) break;
            at(i);
            const curPromise = nextPromise;
            nextPromise = i + 1 < segments.length ? synthAt(i + 1) : null;
            const res = await curPromise;
            if (res?.error) playbackState.error = String(res.error?.message || res.error);
            if (!res?.ok || stopped || playbackToken !== token) continue;
            if (!(await waitWhilePaused(token))) break;
            played += 1;
            markStarted({ ok: true });
            await playAudioBytes(res.bytes, res.mime);
          }
        }
        if (playbackToken === token) {
          playbackSession = null;
          Object.assign(playbackState, { active: false, paused: false, index: 0, total: 0, speaker: '' });
          notifyPlayback();
          if (!played && playbackState.error) noteMini(`⚠ ${playbackState.error}`);
        }
        return played;
      };
      run()
        .catch((err) => { playbackState.error = String(err?.message || err); return 0; })
        .then(played => markStarted({ ok: played > 0 }));
      const first = await started;
      return {
        ok: first.ok,
        mode: prov === 'webspeech' ? 'webspeech' : 'http',
        provider: prov,
        startAt,
        queued: segments.length - startAt,
        synthesized: prov === 'webspeech' ? 0 : (first.ok ? 1 : 0),
        error: playbackState.error,
      };
    };

    const testVoiceApi = async (sampleOpts = {}) => {
      const vcfg = await loadVoiceApiConfig();
      const prov = canonicalProvider(vcfg.provider);
      const scopeId = await resolveScope(sampleOpts);
      const speaker = normalizeNarratorKey(sampleOpts.speaker || 'Character') || 'Character';
      const text = String(sampleOpts.text || '안녕하세요. LIBRA 보이스 디렉터 음성 연결 테스트입니다.');
      const rawVoice = String(sampleOpts.voiceId ?? sampleOpts.voiceName ?? '').trim();
      const rawSpeed = Number(sampleOpts.speed ?? sampleOpts.rate);
      const speed = Number.isFinite(rawSpeed) && rawSpeed > 0 ? rawSpeed : undefined;
      const rawPitch = Number(sampleOpts.pitch);
      const pitch = Number.isFinite(rawPitch) && rawPitch > 0 ? rawPitch : undefined;
      if (prov === 'webspeech') {
        const res = await speakScript(
          [{ speaker, text }],
          scopeId,
          '',
          { voiceOverride: { voiceName: rawVoice, rate: speed, pitch } }
        );
        return { ...res, voiceId: rawVoice };
      }
      const res = await synthesizeSegment(
        { kind: 'dialogue', speaker, emotion: '보통', text },
        { ...sampleOpts, scopeId, voiceId: rawVoice, speed, cfg: vcfg }
      );
      if (stopped) return { ok: false, reason: 'stopped' };
      if (res?.ok) {
        if (playbackState.active || playbackState.preparing) stopPlayback();
        void playAudioBytes(res.bytes, res.mime);
      }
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

    const readSelectedAssistant = async (opts = {}) => {
      const list = await listRecentAssistantTurns();
      if (!list.length) return null;
      if (!opts.latest && selectedTurnIdx >= 0) {
        const hit = list.find(x => x.idx === selectedTurnIdx);
        if (hit) return hit;
      }
      return list[list.length - 1];
    };

    const readLatestTurn = async (opts = {}) => {
      const scopeId = await resolveScope(opts);
      const picked = opts.text
        ? { turnKey: opts.turnKey || `hash-${hashText(opts.text)}`, text: opts.text }
        : await readSelectedAssistant({ latest: opts.latest === true });
      if (!picked || !picked.text) {
        noteMini('읽을 AI 응답이 없습니다.');
        return { ok: false, reason: 'no_assistant_turn' };
      }
      // While the script is being made the controls show "준비 중"; stop during that cancels the reading.
      stopPlayback();
      const ticket = playbackToken;
      playbackState.preparing = true;
      notifyPlayback();
      let sc = null;
      try {
        sc = await directTurn({ scopeId, turnKey: picked.turnKey, text: picked.text, useAI: opts.useAI });
      } finally {
        if (playbackToken === ticket) {
          playbackState.preparing = false;
          notifyPlayback();
        }
      }
      if (playbackToken !== ticket) return { ok: false, reason: 'stopped' };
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

    // ── LIBRA Floating Bar Widget ──
    const VOICE_WIDGET_ID = 'player';
    let unregisterVoiceWidget = null;
    let miniRun = null;
    let miniAgain = false;
    let miniNotice = { text: '', until: 0 };
    let miniNoticeTimer = null;

    const removeVoiceWidget = () => {
      try { unregisterVoiceWidget?.(); } catch (_) {}
      unregisterVoiceWidget = null;
    };

    // A short message in the widget (e.g. nothing to read, TTS error); it clears itself.
    const noteMini = (text, ms = 4000) => {
      miniNotice = { text: String(text || ''), until: Date.now() + ms };
      if (miniNoticeTimer) clearTimeout(miniNoticeTimer);
      miniNoticeTimer = setTimeout(() => { miniNoticeTimer = null; void scheduleMini(); }, ms + 50);
      void scheduleMini();
    };

    const handleVoiceWidgetControl = async (controlId) => {
      try {
        if (controlId === 'play') return await readLatestTurn({ latest: true });
        if (controlId === 'pause') return pausePlayback();
        if (controlId === 'resume') return resumePlayback();
        if (controlId === 'prev') return skipPlayback(-1);
        if (controlId === 'next') return skipPlayback(1);
        if (controlId === 'stop') return stopPlayback();
        if (controlId === 'studio') {
          await sdk.ui.openApp(PLUGIN_ID, {});
          return { ok: true, closeMenu: true };
        }
        return { ok: false, reason: 'unknown_control' };
      } catch (err) {
        noteMini(`⚠ ${err?.message || err}`);
        return { ok: false, error: String(err?.message || err) };
      }
    };

    const buildVoiceWidgetSpec = () => {
      const cfg = settings();
      const show = cfg.enabled === false ? 'off' : String(cfg.miniPlayer || 'always');
      if (stopped || show === 'off') return null;
      const busy = Boolean(playbackState.active || playbackState.preparing);
      const noticing = miniNotice.until > Date.now();
      if (show === 'playing' && !busy && !noticing) return null;

      const mode = playbackState.preparing ? 'preparing' : (playbackState.active ? (playbackState.paused ? 'paused' : 'playing') : 'idle');
      const pos = playbackState.total ? `${playbackState.index}/${playbackState.total}` : '';
      let status = '대기 중';
      if (mode === 'preparing') status = '대본 준비 중…';
      else if (mode === 'playing') status = [playbackState.speaker ? speakerLabel(playbackState.speaker) : '재생 중', pos].filter(Boolean).join(' · ');
      else if (mode === 'paused') status = `일시정지 · ${pos}`;
      else if (noticing) status = miniNotice.text;

      const curSeg = playbackState.active ? playbackSession?.segments?.[Math.max(0, playbackState.index - 1)] : null;
      let detail = '최신 AI 응답을 화자별 목소리로 읽어 줍니다.';
      if (curSeg?.text) detail = String(curSeg.text).replace(/\s+/g, ' ').trim().slice(0, 140);
      else if (noticing) detail = miniNotice.text;
      else if (mode === 'preparing') detail = '최신 AI 응답을 화자별 대본으로 나누고 있습니다.';

      const progress = playbackState.active && playbackState.total > 0 ? playbackState.index / playbackState.total : null;
      let controls;
      if (mode === 'preparing') {
        controls = [
          { id: 'stop', icon: '■', label: '정지', danger: true, bar: true },
          { id: 'studio', icon: '🎭', label: '스튜디오' },
        ];
      } else if (mode === 'playing') {
        controls = [
          { id: 'prev', icon: '⏮', label: '이전' },
          { id: 'pause', icon: '⏸', label: '일시정지', active: true, bar: true },
          { id: 'next', icon: '⏭', label: '다음', bar: true },
          { id: 'stop', icon: '■', label: '정지', danger: true, bar: true },
          { id: 'studio', icon: '🎭', label: '스튜디오' },
        ];
      } else if (mode === 'paused') {
        controls = [
          { id: 'prev', icon: '⏮', label: '이전' },
          { id: 'resume', icon: '▶', label: '계속', primary: true, bar: true },
          { id: 'next', icon: '⏭', label: '다음', bar: true },
          { id: 'stop', icon: '■', label: '정지', danger: true, bar: true },
          { id: 'studio', icon: '🎭', label: '스튜디오' },
        ];
      } else {
        controls = [
          { id: 'play', icon: '▶', label: '최신 응답 읽기', primary: true, bar: true },
          { id: 'studio', icon: '🎭', label: '스튜디오' },
        ];
      }

      return {
        id: VOICE_WIDGET_ID,
        icon: '🎙️',
        title: '보이스 디렉터',
        status,
        detail,
        progress,
        accent: '#f472b6',
        live: busy || noticing,
        busy,
        order: 20,
        controls,
        onControl: handleVoiceWidgetControl,
      };
    };

    const syncMiniPlayer = async () => {
      if (stopped) { removeVoiceWidget(); return; }
      if (!sdk.isConnected?.()) return;
      const spec = buildVoiceWidgetSpec();
      if (!spec) {
        removeVoiceWidget();
      } else if (!unregisterVoiceWidget) {
        unregisterVoiceWidget = sdk.ui.registerDockWidget?.(spec) || null;
      } else {
        sdk.ui.updateDockWidget?.(VOICE_WIDGET_ID, spec);
      }
    };

    // Player updates run one at a time; a change that arrives meanwhile is applied right after.
    const scheduleMini = () => {
      if (miniRun) { miniAgain = true; return miniRun; }
      miniRun = (async () => {
        try {
          do { miniAgain = false; await syncMiniPlayer(); } while (miniAgain && !stopped);
        } catch (_) {
        } finally {
          miniRun = null;
        }
      })();
      return miniRun;
    };

    const unsubStatus = sdk.onStatus?.((st) => {
      if (!stopped && st?.connected) void scheduleMini();
    });

    void (async () => {
      // Storage is local; asking the core for the scope waits for the link, so the saved settings are in.
      await resolveScope({});
      if (!stopped) await scheduleMini();
    })();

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
        if (playbackState.active || playbackState.preparing) return stopPlayback();
        return readLatestTurn({ latest: true });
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

    // ⚙ 설정: every Voice Director setting on one page. The engine fields are the extension settings (the LIBRA hub
    // shows the same values); the API key is kept apart in storage and can only be set here.
    const renderSettingsView = async () => {
      const cfg = settings();
      const vcfg = await loadVoiceApiConfig();
      const prov = vcfg.provider;
      const meta = TTS_PROVIDER_META[prov] || TTS_PROVIDER_META.webspeech;
      const isWeb = prov === 'webspeech';
      const isFish = meta.kind === 'fish';
      const field = key => manifest.settings.find(f => f.key === key) || { key, label: key };
      const row = (key, ctl, desc) => {
        const f = field(key);
        const d = desc !== undefined ? desc : (f.description || '');
        return `<div class="ext-set-row"><div class="ext-set-text"><div class="ext-set-label">${escHtml(f.label)}</div>${d ? `<div class="ext-set-desc">${escHtml(d)}</div>` : ''}</div><div class="ext-set-ctl">${ctl}</div></div>`;
      };
      const attrs = key => `data-ext-change="vd-set" data-key="${escHtml(key)}" aria-label="${escHtml(field(key).label)}"`;
      const sw = key => `<label class="ext-switch"><input type="checkbox" ${attrs(key)}${cfg[key] === true ? ' checked' : ''}><span></span></label>`;
      const sel = (key, value, options) => `<select class="ext-app-select" ${attrs(key)}>${options.map(([v, l]) => `<option value="${escHtml(v)}"${String(v) === String(value) ? ' selected' : ''}>${escHtml(l)}</option>`).join('')}</select>`;
      const optsOf = key => (field(key).options || []).map(o => [o.value, o.label]);
      const text = (key, value, placeholder = '') => `<input class="ext-app-input" type="text" ${attrs(key)} value="${escHtml(value)}"${placeholder ? ` placeholder="${escHtml(placeholder)}"` : ''}>`;
      const num = (key, value) => {
        const f = field(key);
        return `<input class="ext-app-input" type="number" ${attrs(key)} value="${escHtml(value)}" min="${escHtml(f.min)}" max="${escHtml(f.max)}" step="${escHtml(f.step)}">`;
      };
      const keyState = vcfg.apiKey ? `저장됨 (••••${vcfg.apiKey.slice(-4)})` : '비어 있음';
      const keyRow = `<div class="ext-set-row"><div class="ext-set-text"><div class="ext-set-label">보이스 API 키 · ${escHtml(keyState)}</div><div class="ext-set-desc">${meta.isLocal ? '로컬 서버는 보통 비워 둡니다.' : '이 엔진은 키가 있어야 읽습니다.'} LIBRA 본체 AI 키와 따로 보관하며 허브 설정에는 나오지 않습니다.</div></div><div class="ext-set-ctl"><div class="vd-row" style="width:100%;flex-wrap:nowrap"><input class="ext-app-input" type="password" data-ext-change="vd-set-key" aria-label="보이스 API 키" value="" placeholder="${vcfg.apiKey ? '바꿀 때만 입력' : '키를 붙여 넣고 Enter'}" autocomplete="off" style="flex:1;min-width:0">${vcfg.apiKey ? '<button type="button" class="ext-app-btn danger" data-ext-action="vd-clear-key" data-ext-confirm="저장된 보이스 API 키를 지웁니다. 클라우드 엔진은 키를 다시 넣을 때까지 읽지 못합니다." data-ext-confirm-label="지우기">지우기</button>' : ''}</div></div></div>`;
      const engineRows = isWeb
        ? '<div class="vd-status" style="margin:6px 0 4px">브라우저에 들어 있는 목소리로 읽습니다. 주소·키·모델은 필요 없고, 화자마다 목소리는 \'🎭 화자 보이스 배정\'에서 고릅니다.</div>'
        : [
            row('ttsEndpoint', text('ttsEndpoint', cfg.ttsEndpoint || '', meta.apiUrl), `비워두면 ${meta.apiUrl}`),
            keyRow,
            row('ttsModel', text('ttsModel', cfg.ttsModel || '', meta.model), `비워두면 ${meta.model || '엔진 기본 모델'}`),
            row('ttsFormat', sel('ttsFormat', vcfg.format, optsOf('ttsFormat'))),
            isFish ? row('fishTagStyle', sel('fishTagStyle', vcfg.fishTagStyle, optsOf('fishTagStyle'))) : '',
            isFish ? row('ttsTemperature', num('ttsTemperature', vcfg.temperature)) : '',
            isFish ? row('ttsTopP', num('ttsTopP', vcfg.topP)) : '',
          ].join('');
      const presetRow = `<div class="ext-set-row is-wide"><div class="ext-set-text"><div class="ext-set-label">빠른 프리셋</div><div class="ext-set-desc">RisuStand에서 쓰던 엔진 주소·모델을 한 번에 채웁니다.</div></div><div class="ext-set-ctl"><div class="vd-row">${ENDPOINT_PRESETS.map(p => `<button type="button" class="ext-app-btn vd-preset${vcfg.provider === p.provider && vcfg.apiUrl === p.apiUrl ? ' primary' : ''}" data-ext-action="vd-apply-preset" data-preset="${escHtml(p.id)}">${escHtml(p.label)}</button>`).join('')}</div></div></div>`;
      const html = `<div class="ext-set">
        <div class="ext-app-card"><h4>일반</h4>${row('enabled', sw('enabled'))}${row('useAIDirector', sw('useAIDirector'))}${row('autoReadOnNewTurn', sw('autoReadOnNewTurn'))}</div>
        <div class="ext-app-card">
          <h4>오디오 <span class="ext-app-sub" style="font-weight:400">대본을 나누는 AI는 LIBRA 본체 연결을 씁니다</span></h4>
          ${presetRow}
          ${row('provider', sel('provider', prov, Object.entries(TTS_PROVIDER_META).map(([k, m]) => [k, m.label])))}
          ${engineRows}
          ${row('defaultRate', num('defaultRate', cfg.defaultRate ?? 1))}
          <div class="vd-row" style="margin-top:10px">
            <button type="button" class="ext-app-btn" data-ext-action="vd-discover">🔍 모델·보이스 불러오기</button>
            <button type="button" class="ext-app-btn" data-ext-action="vd-test-api">🔊 연결 테스트</button>
          </div>
          ${vcfg.statusMsg ? `<div class="vd-status" style="margin-top:10px">${escHtml(vcfg.statusMsg)}</div>` : ''}
        </div>
        <div class="ext-app-card"><h4>LIBRA 플로팅바 플레이어</h4><p class="ext-app-sub" style="margin:0 0 10px">LIBRA 본체 플로팅바 대시보드(🎛)에 통합 위젯으로 등록됩니다.</p>${row('miniPlayer', sel('miniPlayer', cfg.miniPlayer || 'always', optsOf('miniPlayer')))}</div>
        <p class="ext-app-sub ext-set-foot">바꾸면 바로 저장됩니다. LIBRA 허브의 확장 설정과 같은 값입니다.</p>
      </div>`;
      return {
        headerBadges: [`엔진 ${isWeb ? 'Web Speech' : meta.label}`],
        headerActions: [{ action: 'vd-settings', label: '← 돌아가기', active: true }],
        bodyHtml: `<style>${VD_CSS}</style>${html}`,
      };
    };

    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'LIBRA Voice Director TTS',
      subtitle: '대본 분석(LIBRA AI) + RisuStand 보이스 API(Fish / OpenAI / Qwen3 / Web Speech)',
      icon: '🎙️',
      accent: '#f472b6',
      order: 65,
      getBadge: async (ctx = {}) => {
        const st = await loadState(await resolveScope(ctx));
        if (playbackState.preparing) return '대본 준비 중';
        return playbackState.active ? `${playbackState.paused ? '일시정지' : '재생 중'} (${playbackState.index}/${playbackState.total})` : `대본 ${Object.keys(st.scripts).length}`;
      },
      render: async (ctx = {}) => {
        // Each time the studio opens it starts on its tabs (or on ⚙ 설정 when opened with tab '@settings').
        if (!ctx.vdOpened) {
          ctx.vdOpened = true;
          settingsView = ctx.tab === '@settings';
        }
        if (settingsView) return renderSettingsView();
        const scopeId = await resolveScope(ctx);
        const vcfg = await loadVoiceApiConfig();
        const spec = resolveSpeechModelSpec(vcfg);
        const provMeta = TTS_PROVIDER_META[vcfg.provider] || TTS_PROVIDER_META.webspeech;
        const st = await loadState(scopeId);
        const cast = await getCast({ scopeId, state: st });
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
          <div class="vd-engine vd-row" style="justify-content:space-between"><span>읽기 엔진: ${escHtml(provMeta.label)} · 모델 ${escHtml(vcfg.model || '내장')}</span><button type="button" class="ext-app-btn" data-ext-action="vd-settings">⚙ 오디오 설정</button></div>
          <datalist id="vd-voice-list">${voiceOptions.map(v => `<option value="${escHtml(v.id)}">${escHtml(v.label || v.id)}</option>`).join('')}</datalist>
          ${cast.map((sp) => {
            const prof = st.voices[sp] || { voiceName: '', rate: 1.0, pitch: 1.0 };
            const name = sp === 'Narrator' ? '해설 (Narrator)' : speakerLabel(sp);
            const del = sp === 'Narrator' ? '' : `<button type="button" class="ext-app-btn danger" data-ext-action="vd-del-voice" data-speaker="${escHtml(sp)}" data-ext-confirm="${escHtml(`'${name}'을(를) 화자 목록에서 지우고 배정한 목소리도 지웁니다. 아래 '지운 화자'에서 되살릴 수 있습니다.`)}" data-ext-confirm-label="삭제">삭제</button>`;
            return `<div class="ext-app-card" data-ext-form="vd-v-${escHtml(sp)}">
              <div class="vd-cardhead"><h4>🎭 ${escHtml(name)}</h4>${del}</div>
              <div class="vd-row">
                <input class="ext-app-input" name="voiceName" list="vd-voice-list" data-ext-change="vd-save-voice-inline" data-speaker="${escHtml(sp)}" value="${escHtml(prof.voiceName)}" placeholder="음성 ID / reference_id / 이름" style="flex:1;min-width:160px">
                <label style="font-size:12px;color:#9aa2b3">속도 <input class="ext-app-input" type="number" name="rate" data-ext-change="vd-save-voice-inline" data-speaker="${escHtml(sp)}" value="${escHtml(prof.rate)}" step="0.1" min="0.5" max="2.0" style="width:74px"></label>
                <label style="font-size:12px;color:#9aa2b3">피치 <input class="ext-app-input" type="number" name="pitch" data-ext-change="vd-save-voice-inline" data-speaker="${escHtml(sp)}" value="${escHtml(prof.pitch ?? 1.0)}" step="0.1" min="0.5" max="2.0" style="width:74px"></label>
                <button type="button" class="ext-app-btn" data-ext-action="vd-test-voice" data-speaker="${escHtml(sp)}">🔊 시범 듣기</button>
                <button type="button" class="ext-app-btn primary" data-ext-action="vd-save-voice" data-speaker="${escHtml(sp)}">저장</button>
              </div>
            </div>`;
          }).join('')}
          ${st.hidden.length ? `<div class="ext-app-card">
            <h4>🗂 지운 화자 ${st.hidden.length}명</h4>
            <p class="ext-app-sub" style="margin:0 0 8px">목록에서 지운 이름입니다. 되살리면 다시 목소리를 정할 수 있습니다.</p>
            <div class="vd-row">${st.hidden.map(sp => `<span class="vd-pill">${escHtml(sp)}<button type="button" class="vd-pill-btn" data-ext-action="vd-restore-voice" data-speaker="${escHtml(sp)}">되살리기</button></span>`).join('')}</div>
          </div>` : ''}
        </div>`;

        return {
          headerBadges: [`엔진 ${provMeta.kind === 'webspeech' ? 'Web Speech' : vcfg.provider}`, `출연진 ${cast.length}명`, `캐시 ${Object.keys(st.scripts).length}건`],
          headerActions: [{ action: 'vd-settings', label: '⚙ 설정', title: '엔진·API 키·미니 플레이어 설정' }],
          tabs: [
            { id: 'script', label: '🎙️ 대본 분석 · 재생', html: `<style>${VD_CSS}</style>${scriptHtml}` },
            { id: 'voices', label: '🎭 화자 보이스 배정', html: `<style>${VD_CSS}</style>${voicesHtml}` },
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
          const sp = String(payload.speaker || 'Character').trim();
          const typedVoice = String(payload.voiceName || '').trim();
          const typedRate = Number(payload.rate);
          const typedPitch = Number(payload.pitch);
          const r = await testVoiceApi({
            scopeId,
            speaker: sp,
            voiceId: typedVoice,
            speed: Number.isFinite(typedRate) && typedRate > 0 ? typedRate : undefined,
            pitch: Number.isFinite(typedPitch) && typedPitch > 0 ? typedPitch : undefined,
            text: `안녕하세요, ${speakerLabel(sp)}의 음성 테스트입니다.`,
          });
          const usedId = String(r?.voiceId || typedVoice || '').trim();
          return r?.ok
            ? { ok: true, refresh: false, toast: `🔊 ${speakerLabel(sp)} 시범 재생${usedId ? ` (${usedId})` : ' (기본 음성)'}` }
            : { ok: false, refresh: false, toast: r?.reason || '현재 환경에서 TTS를 재생할 수 없습니다.' };
        }
        if (action === 'vd-save-voice' || action === 'vd-save-voice-inline') {
          const saved = await setVoiceProfile(payload.speaker, { voiceName: payload.voiceName, rate: payload.rate, pitch: payload.pitch }, { scopeId });
          const label = speakerLabel(payload.speaker);
          const idNote = saved?.voiceName ? ` (${saved.voiceName})` : '';
          if (action === 'vd-save-voice-inline') {
            return { ok: true, refresh: false, toast: `🎭 ${label} 보이스 자동 저장됨${idNote}` };
          }
          return { ok: true, toast: `🎭 ${label} 보이스 저장됨${idNote}` };
        }
        if (action === 'vd-del-voice') {
          const res = await removeSpeaker(payload.speaker, { scopeId });
          return res ? { ok: true, toast: `🗑 ${payload.speaker}을(를) 화자 목록에서 지웠습니다.` } : { ok: false, refresh: false, toast: '해설은 지울 수 없습니다.' };
        }
        if (action === 'vd-restore-voice') {
          await restoreSpeaker(payload.speaker, { scopeId });
          return { ok: true, toast: `↩ ${payload.speaker}을(를) 되살렸습니다.` };
        }
        if (action === 'vd-settings') {
          settingsView = !settingsView;
          return { ok: true };
        }
        if (action === 'vd-set') {
          const key = String(payload.key || '');
          const f = manifest.settings.find(x => x.key === key);
          if (!f) return { ok: false, refresh: false };
          let value = payload.value;
          if (f.type === 'boolean') value = value === true || value === 'true';
          if (f.type === 'number') {
            const raw = String(value ?? '').trim();
            if (!raw || !Number.isFinite(Number(raw))) return { ok: false, toast: `⚠️ ${f.label}: 숫자를 입력하세요.` };
            value = Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, Number(raw)));
          }
          if (key === 'provider') {
            const cur = await loadVoiceApiConfig();
            const rawStored = String(settings().provider || 'webspeech').trim().toLowerCase();
            const nextVal = String(value || '').trim().toLowerCase();
            if (canonicalProvider(value) !== cur.provider || rawStored !== nextVal) {
              await saveVoiceApiConfig({ provider: value, discoveredModels: [], discoveredVoices: [], healthy: false, statusMsg: '' });
            }
          } else if (key === 'ttsEndpoint') {
            await saveVoiceApiConfig({ apiUrl: value });
          } else {
            await sdk.settings.setMany({ [key]: value });
          }
          void scheduleMini();
          return { ok: true, toast: `⚙ ${f.label}: 저장했습니다.` };
        }
        if (action === 'vd-set-key') {
          const key = String(payload.value || '').trim();
          if (!key) return { ok: false, refresh: false };
          await saveVoiceApiConfig({ apiKey: key });
          return { ok: true, toast: '🔑 보이스 API 키를 저장했습니다.' };
        }
        if (action === 'vd-clear-key') {
          await saveVoiceApiConfig({ apiKey: '' });
          return { ok: true, toast: '🔑 보이스 API 키를 지웠습니다.' };
        }
        if (action === 'vd-apply-preset') {
          const preset = ENDPOINT_PRESETS.find(p => p.id === payload.preset);
          if (!preset) return { ok: false, refresh: false };
          await saveVoiceApiConfig({ provider: preset.provider, apiUrl: preset.apiUrl, model: preset.model, fishTagStyle: preset.fishTagStyle, statusMsg: `프리셋 적용됨: ${preset.label}` });
          return { ok: true, toast: `⚡ ${preset.label} 적용됨` };
        }
        if (action === 'vd-discover') {
          const next = await discoverModelsAndVoices();
          return { ok: true, toast: next.statusMsg || '모델·보이스 탐색 완료' };
        }
        if (action === 'vd-test-api') {
          try {
            const res = await testVoiceApi({ scopeId, speaker: 'Narrator' });
            return res?.ok ? { ok: true, toast: `🔊 연결 성공 (${res.mime || res.mode || 'audio'})` } : { ok: false, refresh: false, toast: res?.reason === 'no_tts_runtime' ? '이 화면에서는 브라우저 음성을 쓸 수 없습니다.' : 'TTS 재생/응답 확인 필요' };
          } catch (err) {
            return { ok: false, refresh: false, toast: `오류: ${err?.message || err}` };
          }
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
      setVoiceApiConfig: async (patch = {}) => {
        const c = await saveVoiceApiConfig(patch);
        return { ...c, apiKey: c.apiKey ? `••••${c.apiKey.slice(-4)}` : '', hasApiKey: Boolean(c.apiKey) };
      },
      discoverModelsAndVoices,
      synthesizeSegment,
      testVoiceApi,
      playSegments: async (segs, opts = {}) => speakScript(segs, opts.scopeId || (await resolveScope(opts)), opts.turnKey || '', { startAt: opts.startAt }),
      readLatestTurn,
      stopPlayback,
      pausePlayback,
      resumePlayback,
      skipPlayback,
      removeSpeaker,
      restoreSpeaker,
      cleanSpeakerName,
      refreshMiniPlayer: () => scheduleMini(),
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
      if (miniNoticeTimer) { clearTimeout(miniNoticeTimer); miniNoticeTimer = null; }
      try { unsubStatus?.(); } catch (_) {}
      removeVoiceWidget();
      clearAudioCache();
      try { unregisterBarBtn?.(); unregisterLaunchBtn?.(); } catch (_) {}
      if (typeof globalThis !== 'undefined' && globalThis.LIBRA_VoiceDirectorAPI === apiPublic) {
        try { delete globalThis.LIBRA_VoiceDirectorAPI; } catch (_) {}
      }
    };
    sdk.onUnload(cleanup);

    return {
      async onTurnAnalyzed() {
        const vcfg = await loadVoiceApiConfig();
        if (vcfg.autoReadOnNewTurn && settings().enabled !== false && !stopped && !playbackState.active && !playbackState.preparing) {
          void readLatestTurn({ latest: true }).catch(() => {});
        }
      },
      onTurnReverted() {
        if (playbackState.active || playbackState.preparing) stopPlayback();
        void scheduleMini();
      },
      onChatBranched() {
        if (playbackState.active || playbackState.preparing) stopPlayback();
        void scheduleMini();
      },
      onChatCopied() {
        if (playbackState.active || playbackState.preparing) stopPlayback();
        void scheduleMini();
      },
      onSettingsChanged() {
        void scheduleMini();
      },
      selfCheck,
      cleanup
    };
  };

  LibraLink.define(manifest, factory, { pluginName: 'libra_voice_director' });
})();
