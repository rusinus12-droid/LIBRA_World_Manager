# LIBRA V4 서브 플러그인 개발 · 배포 가이드

LIBRA V4는 본체(`LIBRA_World_Manager.js`)가 **장기기억 · AI 연결 · 임베딩 · 확장 커널**을 담당하고, 나머지 기능은 **독립된 RisuAI `@api 3.0` 플러그인**이 **`LibraLink` IPC**로 연결되는 구조입니다.

---

## 1. 연결 원리 (중요)

RisuAI `@api 3.0` 플러그인 채널 IPC는 와일드카드(`*`)가 없으며, **양쪽 플러그인 헤더에 서로의 정확한 `//@name`이 명시**되어 있어야 통신할 수 있습니다.

1. **서브 플러그인 측**: 상단 헤더에 `//@allowed-ipc libra_world_manager` 추가
2. **LIBRA 본체 측**:
   - **공식 카탈로그 확장**: 본체 기본 `//@allowed-ipc`에 포함됨
   - **외부(서드파티) 제작자 확장**: 사용자가 **LIBRA 허브 → 확장 → `외부 확장 연결 (서드파티 IPC 허용)`** 에서 1클릭 허용하거나, **`커스텀 레지스트리`**로 설치하면 본체가 스스로의 `//@allowed-ipc`를 자동 갱신합니다.

---

## 2. 최소 1파일 서브 플러그인 템플릿

아래 템플릿을 복사해 `my_libra_extension.js`로 저장한 뒤, `sdk/libra-link.js` 내용을 `// <libra-link-sdk>` ~ `// </libra-link-sdk>` 사이에 넣으세요. *(이 저장소 안에서는 `node tools/sync-sdk.cjs`로 자동 인라인됩니다.)*

```js
//@name my_libra_extension
//@display-name My LIBRA Extension
//@author YourName
//@api 3.0
//@version 1.0.0
//@update-url https://raw.githubusercontent.com/your-id/your-repo/main/my_libra_extension.js
//@allowed-ipc libra_world_manager

(() => {
  'use strict';

  // <libra-link-sdk version="1.2.0">
  // (여기에 sdk/libra-link.js 전체 코드를 붙여넣으세요)
  // </libra-link-sdk>

  const PLUGIN_ID = 'community.my.extension';

  const manifest = {
    id: PLUGIN_ID,
    name: 'My Extension',
    version: '1.0.0',
    description: '장기기억과 보조 LLM을 활용하는 커스텀 확장',
    capabilities: ['memory:read', 'prompt:live', 'llm:aux', 'storage:scoped', 'ui:slot'],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: '확장 활성화', section: '일반' }
    ]
  };

  const factory = (sdk) => {
    // 전용 앱 화면 등록 (LIBRA 허브 '열기' 버튼 및 RisuAI 설정 메뉴)
    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'My Extension',
      subtitle: '커스텀 LIBRA 확장',
      icon: '🧩',
      accent: '#86a3ff',
      order: 80,
      render: async () => {
        const snap = await sdk.memory.getSnapshot({});
        return {
          tabs: [{
            id: 'main',
            label: '개요',
            html: `<div class="ext-app-card"><h4>최근 장면</h4><p>${snap?.lastSceneHead?.s || '아직 기억이 없습니다.'}</p></div>`
          }]
        };
      },
      onAction: async () => ({ ok: true })
    });

    return {
      // 응답 생성 직전 LIBRA 프롬프트에 컨텍스트 주입 (tier: 'archive' | 'live')
      async contributePrompt(turnContext = {}) {
        if (sdk.settings.get('enabled') === false) return [];
        return [{
          id: `${PLUGIN_ID}:live`,
          tier: 'live',
          label: 'myExtensionHint',
          priority: 'optional',
          relevance: 0.6,
          text: `[My Extension]\nCurrent user turn: ${String(turnContext.userText || '').slice(0, 120)}`
        }];
      },
      async onTurnAnalyzed({ turn }) {
        // L0 턴 요약 완료 시 자동 호출
      },
      selfCheck: () => ({ ok: true, pluginId: PLUGIN_ID, version: '1.0.0' })
    };
  };

  LibraLink.define(manifest, factory, { pluginName: 'my_libra_extension' });
})();
```

---

## 3. 사용할 수 있는 `capabilities` & SDK 요약

* **권한 목록 (`VALID_CAPABILITIES`)**:
  * 기억: `memory:read` (스냅샷·턴·에피소드 조회), `memory:query` (`sdk.memory.search`), `memory:annotate` (`setTurnTag`/`getTurnTags`)
  * 프롬프트: `prompt:archive` (KV-cache 상단 고정 블록), `prompt:live` (최근 유저 입력 직전 동적 블록)
  * 모델·임베딩: `llm:aux` (`sdk.llm.call` — 본체 주/보조 모델 공유), `embedding` (`sdk.embedding.embed`)
  * 저장·화면·통신: `storage:scoped` (`sdk.storage.getItem`/`setItem`/`removeItem`, 채팅/분기별 격리), `ui:slot` (`sdk.ui.registerApp`), `ipc:send`, `ipc:receive`

> **주의**: 채팅별 저장소는 `sdk.storage.getItem(key, scopeId)` / `sdk.storage.setItem(key, value, scopeId)`를 사용하세요.

---

## 4. 외부(서드파티) 배포 방법 2가지

### 방법 A. 본체 PR 없이 단독 배포 (가장 빠름)
1. 본인의 GitHub 저장소 등에 플러그인 `.js` 파일과 선택적으로 아래와 같은 **`registry.json`**을 올립니다.
   ```json
   {
     "schema": 1,
     "updatedAt": "2026-12-07",
     "extensions": [
       {
         "id": "community.my.extension",
         "pluginName": "my_libra_extension",
         "name": "My Extension",
         "version": "1.0.0",
         "url": "https://raw.githubusercontent.com/your-id/your-repo/main/my_libra_extension.js",
         "icon": "🧩",
         "category": "utility",
         "status": "stable",
         "description": "설명",
         "capabilities": ["memory:read", "prompt:live", "ui:slot"]
       }
     ]
   }
   ```
   *(같은 저장소 상대 경로일 때는 `"url"` 대신 `"path": "my_libra_extension.js"`만 적어도 `registry.json` 기준으로 자동 해석됩니다.)*
2. 사용자는 다음 중 하나만 하면 됩니다.
   * **커스텀 레지스트리**: LIBRA 허브 → `확장` → `커스텀 레지스트리`에 `registry.json` URL 추가 후 **[설치]** (설치 시 본체 IPC 허용 목록도 자동 추가)
   * **수동 `.js` 설치 후 연결**: RisuAI에 직접 `.js` 임포트 후 LIBRA 허브 → `확장` → `외부 확장 연결 (서드파티 IPC 허용)`에서 **[연결 허용]** 클릭

### 방법 B. 공식 카탈로그(이 저장소)에 PR 등록
1. `extensions/` 폴더에 파일 추가 후 `node tools/sync-sdk.cjs` 실행
2. `registry.json`과 `LIBRA_World_Manager.js`(`//@allowed-ipc`, `LIBRA_IPC_ALLOWED_PLUGINS`, `BUILTIN_REGISTRY`)에 항목 추가
3. `tests/verify_world_manager.cjs`에 테스트 추가 후 `node tests/verify_world_manager.cjs` 통과 확인 후 PR 제출
