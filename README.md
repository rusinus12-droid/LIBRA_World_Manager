# LIBRA World Manager

RisuAI `@api 3.0`용 **장기기억 플랫폼**입니다.
본체(LIBRA World Manager)는 장기기억과 AI·임베딩 연결만 책임지고, 그 위의 기능은 각각 **독립 플러그인으로 설치되는 확장**이 맡습니다.
확장은 LibraLink 프로토콜로 본체의 장기기록과 AI 연결을 넘겨받아 자기 기능을 만듭니다.

```
┌──────────────────────── RisuAI ────────────────────────┐
│                                                        │
│  LIBRA World Manager (본체, libra_world_manager)        │
│   ├─ 장기기억      DB-Direct 동기화 · L0 턴 요약 · L1 에피소드 · 벡터 │
│   ├─ 확장 계층      Extension Kernel v3 · 권한 · 채팅별 저장소       │
│   ├─ AI 연결       주 모델 / 보조 모델 (23개 공급자)                │
│   ├─ 임베딩 연결    벡터 회상                                       │
│   └─ 처음 시작하기 · 허브 GUI · GitHub 설치 관리자                  │
│              ▲  LibraLink (libra-link 채널, 플러그인 IPC)            │
│   ┌──────────┼──────────────┬─────────────────┐                     │
│   Gradia Reader    Story Author · Entity Core · World Core    Template │
│   독립 플러그인       독립 플러그인 (서사 · 인물 · 세계관 계층)          │
└────────────────────────────────────────────────────────┘
```

## 저장소 구성

| 경로 | 내용 |
|---|---|
| `LIBRA_World_Manager.js` | 본체 플러그인 (`//@name libra_world_manager`) |
| `extensions/*.js` | LibraLink 확장 플러그인 (설치 가능) |
| `extensions/migrating/*.js` | v3 서브 플러그인 원본 (참고용 보관). 설치 목록에는 `extensions/`의 LibraLink 이식본이 올라감 |
| `registry.json` | "처음 시작하기"와 허브가 읽는 확장 카탈로그 |
| `sdk/libra-link.js` | LibraLink SDK 원본 (확장 파일에 그대로 내장됨) |
| `tools/sync-sdk.cjs` | SDK를 확장 파일들에 동기화하는 도구 |
| `tests/` | 격리 실행 하네스와 검증 스위트 |

## 설치

1. RisuAI의 플러그인 설정에서 [`LIBRA_World_Manager.js`](LIBRA_World_Manager.js)를 추가합니다.
2. 처음 실행하면 **처음 시작하기** 화면이 한 번 자동으로 열립니다.
   1. **AI 연결**: 공급자, 키, 모델을 넣고 연결을 시험합니다. 보조 모델은 선택 사항입니다.
   2. **임베딩 연결**: 벡터 회상용입니다. 건너뛸 수 있습니다.
   3. **확장 고르기**: GitHub의 `registry.json`에서 받은 목록 가운데 먼저 쓸 확장을 고릅니다.
   4. **설치하고 시작하기**: 고른 확장을 GitHub에서 내려받아 RisuAI 플러그인으로 등록합니다.
      RisuAI가 플러그인마다 승인을 묻습니다. 등록이 끝나면 플러그인이 다시 로드되고, 확장이 본체에 자동으로 연결됩니다.
3. 이후에는 RisuAI 설정 메뉴의 **LIBRA World Manager**나 채팅 버튼으로 허브를 엽니다.
   허브는 홈 · 장기기억 · 확장 · AI 연결 · 임베딩 다섯 화면으로 구성됩니다.

- **설치가 거부될 때**: RisuAI가 DB 쓰기 권한을 거부하면 설치 관리자가 파일 다운로드로 전환합니다. 받은 파일을 플러그인 설정에서 직접 추가하면 됩니다.
- **업데이트**: 모든 파일에 `//@update-url`이 있어 RisuAI의 업데이트 확인으로 갱신됩니다. 허브의 확장 화면에서도 새 버전을 알려 줍니다.
- **오프라인일 때**: 카탈로그는 GitHub → 마지막으로 받은 캐시 → 본체에 내장된 목록 순서로 불러옵니다.

### v3에서 올라올 때

- 기존 설정(`LMAI_Config`/플러그인 인자)은 새 설정(`LIBRA_Core_Config_v4`)으로 자동 이전됩니다. 이 경우 처음 시작하기는 열리지 않습니다.
- 장기기억 데이터(DB-Direct 저장소)와 ARAYA 저장소 인계 기능은 그대로 유지됩니다.
- 서사·인물·세계관 계층은 본체에서 빠지고 확장(Story Author · Entity Core · World Core 2.0)으로 다시 제공됩니다.
  플러그인 이름(`//@name`)이 같으므로 기존 v3 서브 플러그인 자리에 새 파일을 덮어쓰면 됩니다.
  - **Story Author**: 처음 열 때 v3 스토리 원장(`LIBRA_STORY_LEDGER_X_V1::*`)을 한 번 가져옵니다.
  - **Entity Core · World Core**: v3 저장 형식을 가져오지 않습니다. 장기기억의 턴 요약으로 상태를 다시 만듭니다 (전용 화면의 "장기기억으로 재구축").
  - **v3에만 있던 기능은 빠졌습니다**: 로어북 직접 쓰기, Hypa/DMA 연동, 확장별 분석 공급자 키, 구 허브 패널.
    AI 분석은 본체의 AI 연결(`llm:aux`)을 씁니다.

## 확장 목록

| 확장 | 플러그인 이름 | 상태 |
|---|---|---|
| 📖 Gradia Reader | `libra_gradia_reader` | 사용 가능 (추천) |
| 🧩 Extension Template | `libra_extension_template` | 사용 가능 (개발자용 예제) |
| ✍️ Story Author | `libra_story_author_core` | 사용 가능. 서사 원장 · 스토리 작가 · 감독 |
| 👥 Entity Core | `libra_entity_core` | 사용 가능. 인물 상태 · 동기 · 말투 · 관계 |
| 🌍 World Core | `libra_world_core` | 사용 가능. 지역 · 세계 규칙 · 세력 · 기한 압력 · 장면 밖 인물 |

세 계층 확장은 본체의 턴 요약(L0 패킷)을 결정론적으로 읽어 상태를 만듭니다.
AI 연결은 다음처럼 씁니다.
- **Story Author**: 계획과 연출에 AI 연결을 씁니다 (기본 켜짐, 실패하면 휴리스틱으로 대체).
- **Entity Core · World Core**: AI 분석이 선택 사항이며 기본으로 꺼져 있습니다.
- AI 작업은 모두 턴 처리가 끝난 뒤 백그라운드에서 돌므로 장기기억 동기화를 막지 않습니다.

## 확장 만들기

가장 빠른 방법은 [`extensions/libra_extension_template.js`](extensions/libra_extension_template.js)를 복사하는 것입니다.

### 1. 헤더

```js
//@name my_extension
//@display-name My Extension
//@api 3.0
//@version 1.0.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/extensions/my_extension.js
//@allowed-ipc libra_world_manager
```

> **중요:** RisuAI 플러그인 IPC는 양쪽이 서로의 `//@name`을 `//@allowed-ipc`에 적어야 통합니다.
> 따라서 새 확장은 본체 헤더의 `//@allowed-ipc`에도 이름이 추가된 본체 릴리스가 있어야 연결됩니다.
> 이름이 없는 확장은 본체에 메시지를 보내도 RisuAI가 차단합니다.

### 2. 매니페스트와 팩토리

```js
(() => {
  // <libra-link-sdk> … 이 블록은 tools/sync-sdk.cjs가 채웁니다 … // </libra-link-sdk>

  const manifest = {
    id: 'my.extension',
    name: 'My Extension',
    version: '1.0.0',
    apiVersion: '3.0',
    capabilities: ['memory:read', 'prompt:live', 'storage:scoped'],
    settings: [{ key: 'enabled', type: 'boolean', defaultValue: true, label: '사용' }],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone' }
  };

  LibraLink.define(manifest, async (sdk) => {
    return {
      async contributePrompt(turnContext) {
        return [{ id: 'my.extension:live', tier: 'live', text: '[My Extension]\n…' }];
      },
      async onTurnAnalyzed({ scope, turn }) {
        await sdk.storage.setItem('last', turn.id, scope.rawScopeId);
      }
    };
  }, { pluginName: 'my_extension' });
})();
```

- `tier: 'archive'` 블록은 시스템 메시지 바로 뒤의 **Static Context**에 들어갑니다.
- `tier: 'live'` 블록은 마지막 사용자 메시지 바로 앞의 **Live Context**에 들어갑니다.
- 본체가 예산 안에서 중복을 걸러 배치합니다.

### 3. 권한 (capabilities)

| 권한 | 허용되는 것 |
|---|---|
| `memory:read` | 장기기억 스냅샷·턴·에피소드 읽기 |
| `memory:query` | 장기기억 검색 |
| `memory:annotate` | 턴에 태그 기록 |
| `prompt:archive` / `prompt:live` | 고정 / 실시간 컨텍스트 주입 |
| `llm:aux` | 본체의 AI 연결로 모델 호출 |
| `embedding` | 본체의 임베딩 연결 사용 |
| `storage:scoped` | 채팅별 저장소 (채팅 복사·분기 시 자동 복제) |
| `ipc:send` / `ipc:receive` | 다른 확장과 메시지 주고받기 |
| `ui:slot` | 허브에서 여는 전용 화면 |

선언하지 않은 권한을 쓰면 본체가 거부합니다.

### 4. SDK 요약

| 영역 | 기능 |
|---|---|
| `sdk.memory` | `getScope`, `getSnapshot`, `getTurns`, `getEpisodes`, `search`, `setTurnTag`, `getTurnTags` |
| `sdk.llm` | `call(system, user, options)`, `getStatus` |
| `sdk.embedding` | `embed`, `embedMany`, `similarity`, `getStatus` |
| `sdk.storage` | `getItem`, `setItem`, `removeItem` (채팅 범위별) |
| `sdk.settings` / `sdk.args` | 허브에서 편집한 설정 읽기·쓰기 |
| `sdk.ui` | `registerApp`, `openApp`, `closeApp`, `openHub` |
| `sdk.ipc` | `post`, `on` |
| 기타 | `log`, `onUnload`, `services`, `isConnected`, `isEnabled`, `onStatus` |

**훅:** `contributePrompt`, `onTurnAnalyzed`, `onEpisodeConsolidated`, `onChatCopied`, `onChatBranched`, `onColdStart`, `onReanalyze`, `onTurnReverted`, `onSettingsChanged`, `selfCheck`.
`onTurnAnalyzed`는 확장별 워터마크로 한 턴에 한 번만 호출됩니다.

**전용 화면:** `sdk.ui.registerApp({ render, onAction, getBadge })`로 등록합니다.
확장이 자기 플러그인 컨테이너에 직접 그리고, RisuAI 설정 메뉴에도 자기 항목을 따로 만듭니다.

**연결:** 확장이 본체보다 먼저 로드되거나 본체가 다시 로드되어도 `core.ready` 신호를 받아 자동으로 다시 연결합니다.

### 5. SDK 동기화

`sdk/libra-link.js`를 고친 뒤에는 다음 명령을 실행합니다.

```powershell
node tools/sync-sdk.cjs
```

이 명령은 본체의 앱 화면 CSS를 SDK에 반영하고, SDK를 모든 `extensions/*.js`의 `<libra-link-sdk>` 표시 사이에 다시 넣습니다.
`--check`를 붙이면 변경 없이 어긋났는지만 확인합니다.

### 6. 카탈로그에 등록

1. `registry.json`의 `extensions`에 항목을 추가합니다. 필드는 `id`, `pluginName`, `path`, `version`, `status`, `capabilities` 등입니다.
2. 본체의 `BUILTIN_REGISTRY`와 `//@allowed-ipc`도 함께 갱신합니다.
3. 검증 스위트가 세 곳이 서로 맞는지 확인합니다.

## 데이터와 보안

- API 키를 포함한 본체 설정은 이전 버전과 같이 RisuAI `pluginStorage`에 저장되므로 RisuAI 데이터 백업에 포함됩니다. 백업 파일을 공유할 때 주의하세요.
- 허브와 공개 설정 조회(`LIBRA.Config.get()`)에서는 키가 가려져 보입니다.
- 확장은 본체 키를 직접 받지 않습니다. `llm:aux`·`embedding` 권한으로 본체를 거쳐 호출만 합니다.
- 확장 저장소 키 형식: `libra:ext:v2:<확장 id>:<채팅 범위>:<키>`

## 검증

```powershell
node tests/verify_world_manager.cjs
```

[`tests/harness/risu-host.cjs`](tests/harness/risu-host.cjs)는 RisuAI v3처럼 플러그인마다 격리된 실행 환경을 만듭니다.
IPC 허용 목록 검사, 플러그인 DB 쓰기, GitHub 원본 파일 제공을 흉내 냅니다.
스위트는 다음을 확인합니다.

- 헤더와 레지스트리 일치, 처음 시작하기 자동 실행, v3 설정 이전
- 장기기억 동기화(L0·L1·벡터), 2계층 주입, ARAYA 인계
- LibraLink 등록, 권한, 설정 왕복, 채팅 분기 저장소, 재연결
- GitHub 설치 관리자, 처음 시작하기 전체 흐름, 허브 화면
- 이식한 세 코어(Story Author · Entity Core · World Core)의 IPC 연결, 턴 추적, AI 연결 경로, 프롬프트 블록 주입, 전용 화면
