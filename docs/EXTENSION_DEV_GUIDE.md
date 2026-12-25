# LIBRA V4 서브 플러그인 설계 · 개발 안내서

> [!NOTE]
> 이 문서는 **LIBRA V4** (`LIBRA_World_Manager.js`, `@api 3.0` + `LibraLink SDK v1.7.1`) 위에서 동작하는 **독립 서브 플러그인(확장)**을 설계·구현·테스트·배포하기 위한 공식 설계 안내서입니다.

---

## 1. 설계 철학 & 아키텍처 개요

LIBRA V4는 **단일 거대 플러그인**이 아니라 **본체 커널 + 독립 RisuAI `@api 3.0` 서브 플러그인** 구조로 동작합니다.

### 1.1 역할 분담 (본체 vs 서브 플러그인)

| 계층 | 담당 파일 / 주체 | 핵심 책임 |
|---|---|---|
| **LIBRA 본체 (커널)** | `LIBRA_World_Manager.js` (`//@name libra_world_manager`) | DB-Direct 장기기억 동기화, L0 턴 요약 / L1 에피소드 / 벡터 검색, AI 연결(`llm:aux`), 임베딩(`embedding`), 2-Tier 프롬프트 예산 관리, 권한 검사, `LibraLink` IPC 서버, 확장 허브 & 설치 관리자 |
| **서브 플러그인 (확장)** | 독립 `.js` 파일 (`//@api 3.0`, 내장 `LibraLink` SDK) | **단일 책임(Single Responsibility)** 도메인 기능(인물/서사/세계관/로어/가드/테마/음성/복구 등), 전용 App UI(`sdk.ui.registerApp`), 프롬프트 기여(`contributePrompt`), 후처리·시각화 |

```mermaid
flowchart LR
    Host["RisuAI Host (@api 3.0 Sandbox)"]
    Core["LIBRA Core (libra_world_manager)"]
    Kernel["ExtensionKernel + Capability Guard"]
    IPC["LibraLink Channel (libra-link)"]
    Ext["Sub-Plugin (.js + LibraLink SDK)"]
    UI["App Shell Overlay (ui:slot)"]
    Store["pluginStorage (libra:ext:v2:...)"]

    Host <-->|"DB / Prompt Pipeline / LLM"| Core
    Core <--> Kernel
    Kernel <-->|"Bidirectional //@allowed-ipc"| IPC
    IPC <-->|"sdk.memory / llm / storage / hooks"| Ext
    Ext --> UI
    Ext <--> Store
```

### 1.2 4대 설계 원칙

1. **무과금 결정론(Zero-LLM) 우선**
   규칙·휴리스틱·로컬 데이터·BM25/정규식만으로 해결 가능한 기능은 LLM 호출을 사용하지 마세요. 응답 지연과 토큰 비용이 사라집니다.
   *(참고 구현: `libra_output_guard.js`, `libra_theme_studio.js`, `libra_chat_journal.js`)*
2. **비차단(Non-blocking) LLM & 우아한 폴백(Fallback)**
   `llm:aux`가 꼭 필요하다면 **절대 응답 생성 경로(`contributePrompt`)에서 호출하지 마세요.** 대신 `onTurnAnalyzed`, `onEpisodeConsolidated`, 또는 사용자의 전용 화면 버튼 클릭(`onAction`)에서 비동기로 실행하세요. 본체 AI 연결이 꺼져 있거나 실패해도 기능이 멈추지 않도록 규칙 기반 폴백을 두는 것이 권장됩니다.
   *(참고 구현: `libra_entity_core.js`, `libra_world_core.js`, `libra_story_author_core.js`, `libra_input_writer.js`)*
3. **API 키 중복 요구 금지**
   서브 플러그인 설정에서 사용자로부터 별도 OpenAI/Gemini/Claude API 키를 받지 마세요. `capabilities`에 `llm:aux` 또는 `embedding`을 선언하고 본체의 `sdk.llm.call` / `sdk.embedding.embed`를 위임받아 사용합니다.
4. **저작권 & SDK 내장 규칙 (`LICENSE.txt`)**
   * `sdk/libra-link.js`의 상단 저작권 표시와 고지를 지우지 않고 **수정하지 않은 그대로** 내장하면 누구나 독립 확장을 제작·배포할 수 있습니다.
   * 제작자가 만든 확장 본체는 제작자의 저작물이며 LIBRA 라이선스가 적용되지 않습니다(저작권과 배포 조건은 100% 제작자 소유).
   * 단, 본체나 타인의 확장을 무단 역분석·개조하지 말고 SDK 및 본 문서에 공개된 인터페이스만 사용하세요.

---

## 2. 플러그인 유형별 설계 패턴 (실전 레퍼런스 맵)

새 확장을 구상할 때 아래 4가지 패턴 중 목적에 가장 가까운 유형과 실제 코드를 먼저 참고하면 구조를 깔끔하게 잡을 수 있습니다.

| 유형 | 핵심 훅 / API | 설계 요령 | 저장소 내 레퍼런스 |
|---|---|---|---|
| **① 프롬프트 기여형**<br>(Context Injector) | `contributePrompt`, `memory:read`, `prompt:archive` / `prompt:live` | 정적 정보는 `archive`, 매 턴 변하는 정보는 `live`로 분리. 타임아웃(`3500ms`)을 넘기지 않게 사전 계산 결과만 반환 | `libra_hypav3_linker.js` (HypaV3 기억 동기화)<br>`libra_ooc_assistant.js` (`@기억` · OOC 지시어)<br>`libra_persona_linker.js` (유저 페르소나 연동) |
| **② 턴 · 기억 분석형**<br>(Memory Analyzer) | `onTurnAnalyzed`, `onEpisodeConsolidated`, `storage:scoped`, `llm:aux` | 본체 워터마크로 턴당 1회만 호출되므로 직전 턴과 diff만 증분 분석해 채팅별 저장소에 구조화 저장. 사용자 수동 편집 보호(`재구축` 시 유지) | `libra_entity_core.js` (인물·관계·6대 도메인)<br>`libra_story_author_core.js` (비트·갈등·떡밥)<br>`libra_world_core.js` (지역·세력·기한) |
| **③ 출력 감시 · 생명주기 보호형**<br>(Output / Lifecycle Guard) | `onTurnAnalyzed`, `addRisuReplacer`, `onChatCopied`, `onChatBranched`, `onTurnReverted` | AI 호출 없이 패턴·반복·조사·유실 여부를 즉시 탐지. 파괴적 복구 전 `data-ext-confirm`으로 안전장치 제공 | `libra_output_guard.js` (반복·조사·번역투 가드)<br>`libra_chat_journal.js` (스냅샷·유실 복구) |
| **④ UI · 테마 · 미디어 도구형**<br>(Studio / Helper Tool) | `sdk.ui.registerApp`, `getRootDocument`, `sdk.llm.call`, `sdk.onUnload` | RisuAI Host DOM(`SafeDocument`)은 비동기/동기 이중 호환 래퍼로 접근. `onUnload`에서 스타일·리스너·타이머 완전 정리 | `libra_theme_studio.js` (테마 10종·미니바)<br>`libra_input_writer.js` (입력 초안 확장)<br>`libra_voice_director.js` (대사/서술 분리 TTS) |
| **⑤ 장면 게임화형**<br>(Scene Decider) | `onTurnAnalyzed`, `storage:scoped`, `contributePrompt` (`tier: 'live'`), `ui:slot`, 선택적 `llm:aux`, 선택적 `jev` | 채팅의 미해결 순간을 읽어 모드·난이도·목표·실패 대가를 결정론적 게임 엔진에 매핑. 결과는 다음 턴의 `live` 블록으로 한 번만 주입하고 "이야기를 끝내지 말 것"을 명시. 엔진은 일반화하고 장면 데이터만 매번 생성. v3는 JEV 판정 LLM·코어 데이터·다중 에셋 합성·전술 상성/관찰/콤보를 추가 | `libra_game_weaver.js` (전투·미로·잠입·쌓기·담판·봉인·JEV LLM 실시간 ADV)<br>`libra_game_weaver_v3.js` (JEV LLM + Entity/World/EU/장기기억 + 다중 에셋 합성) |

---

## 3. 파일 구조 & RisuAI `@api 3.0` 헤더 · IPC 연결 규약

### 3.1 필수 상단 헤더 (첫 500바이트 규칙)

RisuAI의 `@api 3.0` 플러그인 파서는 파일 앞부분에서 메타데이터 헤더를 읽으므로, 주석 헤더는 반드시 **파일 최상단(첫 500바이트 이내)**에 배치하세요.

```js
//@name my_custom_extension
//@display-name My Custom Extension
//@author YourHandle
//@api 3.0
//@version 1.0.0
//@update-url https://raw.githubusercontent.com/your-id/your-repo/main/my_custom_extension.js
//@allowed-ipc libra_world_manager
```

| 헤더 지시어 | 필수 | 규칙 및 주의사항 |
|---|---|---|
| `//@name` | 필수 | 영문 소문자·숫자·밑줄(`snake_case`) 권장. 아래 `LibraLink.define(..., { pluginName })` 값과 **정확히 일치**해야 합니다. |
| `//@display-name` | 필수 | RisuAI 플러그인 목록과 설정 메뉴에 노출되는 사람이 읽는 이름. |
| `//@api 3.0` | 필수 | RisuAI v3 샌드박스 API 선언. |
| `//@version` | 권장 | SemVer (`1.0.0`) 형식. 업데이트 비교에 사용됩니다. |
| `//@update-url` | 권장 | Raw `.js` URL. RisuAI 업데이트 확인 및 허브 버전 비교에 사용됩니다. |
| `//@allowed-ipc` | 필수 | **`libra_world_manager`**를 반드시 포함해야 본체와 통신할 수 있습니다. |

### 3.2 양방향 IPC 규칙 (중요)

RisuAI `@api 3.0` 플러그인 채널 IPC에는 와일드카드(`*`)가 없으며, **통신하는 양쪽 헤더 모두 서로의 정확한 `//@name`**이 들어 있어야 합니다.

1. **서브 플러그인 측**: 파일 상단에 `//@allowed-ipc libra_world_manager` 선언
2. **LIBRA 본체 측**:
   * **공식 카탈로그 확장**: 본체(`LIBRA_World_Manager.js`) 기본 `//@allowed-ipc` 목록에 포함됨
   * **외부(서드파티) 제작자 확장**: 본체 코드를 직접 PR하지 않아도 사용자가 아래 두 방법 중 하나로 즉시 연결 가능
     * **LIBRA 허브 → `확장` → `커스텀 레지스트리`**에 `registry.json` URL 등록 후 **[설치]** (설치 시 본체 `//@allowed-ipc` 자동 패치)
     * RisuAI에 `.js`를 수동 추가한 뒤 **LIBRA 허브 → `확장` → `외부 확장 연결 (서드파티 IPC 허용)`**에서 **[연결 허용]** 1클릭
     * LIBRA 본체가 업데이트되어 헤더가 초기화되면 부팅 시 누락을 자동 감지해 허브 홈/확장 화면에 **`본체 헤더 지금 복원`** 경고 배너를 띄워 1클릭으로 복원할 수 있습니다.

### 3.3 `LibraLink` SDK 내장 영역 & 이중 실행 모드

* **내장 마커**: `// <libra-link-sdk version="1.7.1">` ~ `// </libra-link-sdk>` 사이에 `sdk/libra-link.js` 전체 코드를 수정 없이 넣습니다.
* **이중 실행 모드**: `LibraLink.define(manifest, factory, { pluginName })`는 실행 환경을 자동 판별합니다.
  * **로컬 모드 (`local`)**: 테스트 하네스 등 동일 JS realm에서 `globalThis.LIBRA_ExtensionKernel`이 보이면 직접 커널에 등록 (`options.forceLink: true`로 IPC 모드 강제 테스트 가능).
  * **링크 모드 (`link`)**: 실제 RisuAI `@api 3.0` 환경에서는 `libra-link` IPC 채널로 본체(`libra_world_manager`)에 자동 등록되며, 본체가 나중에 로드되거나 재시작되어도 `core.ready` 신호를 받아 자동 재연결합니다.

---

## 4. `manifest`, 최소 권한(`VALID_CAPABILITIES`), 설정 스키마 설계

### 4.1 `manifest` 객체 구조

```js
const manifest = {
  id: 'community.yourname.feature', // 고유 ID (공식은 'libra.*', 외부는 역도메인 권장)
  name: 'My Custom Extension',      // 허브 카드에 표시될 이름
  version: '1.0.0',
  apiVersion: '3.0',
  description: '한 줄 기능 요약',
  order: { bucket: 'normal', priority: 100 }, // 'early' | 'normal' | 'late', 숫자 작을수록 먼저
  capabilities: ['memory:read', 'prompt:live', 'storage:scoped', 'ui:slot'],
  settings: [
    // 아래 4.3 참고
  ],
  storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone', maxChats: 24 }
};
```

> [!IMPORTANT]
> `id` 충돌 시 나중 등록이 `LINK_ID_CONFLICT` 오류로 거부될 수 있으므로, 외부 제작자는 `libra.*` 대신 **`community.<제작자>.<기능>`** 또는 **`<핸들>.<기능>`** 형태를 사용하세요.

### 4.2 사용 가능한 권한 (`VALID_CAPABILITIES`)

본체 커널은 아래 **14개 권한**만 허용하며, 선언하지 않은 권한의 SDK API를 호출하면 즉시 `CAPABILITY_DENIED` 오류가 발생합니다. 꼭 필요한 최소 권한만 선언하세요(최소 권한 원칙).

| 권한 | 분류 | 허용되는 SDK 기능 |
|---|---|---|
| `memory:read` | 기억 | `sdk.memory.getScope`, `getSnapshot`, `getTurns`, `getEpisodes`, `getTurnTags`, `getCorrections` |
| `memory:query` | 기억 | `sdk.memory.search` (키워드/벡터/태그 검색) |
| `memory:annotate` | 기억 | `sdk.memory.setTurnTag` (특정 턴에 메타데이터 태깅) |
| `memory:write` | 기억 | `sdk.memory.patchPacket`, `setRecordFlag`, `deleteRecord`, `addCorrection`, `revokeCorrection`, `lockContinuityField`, `reanalyzeTurn`, `resummarizeEpisode`, `syncNow` (오버시어 기억 감사·교정) |
| `prompt:archive` | 프롬프트 | `tier: 'archive'` 및 `'live'` 블록 주입 (`contributePrompt`) |
| `prompt:live` | 프롬프트 | `tier: 'live'` 블록 주입 (`contributePrompt`) |
| `prompt:read` | 프롬프트 | `contributePrompt(turnContext)`의 `turnContext.hostPrompt`로 RisuAI가 보내려는 프롬프트 원문(로어북 포함, LIBRA 블록 제외)을 읽기. 중복 주입을 피할 때만 쓰고 저장하지 마세요 |
| `llm:aux` | AI 모델 | `sdk.llm.call`, `activity`, `getStatus` (본체 주/보조 모델 위임) |
| `embedding` | 임베딩 | `sdk.embedding.embed`, `embedMany`, `similarity`, `getStatus` |
| `jev` | 실시간 LLM 판정 | `sdk.jev.arbitrate`, `compile`, `create`, `next`, `resolve`, `judge`, `decide`, `snapshot`, `restore`, `validate`, `evaluate` (LLM이 미리 짠 NPC 행동·규칙을 바탕으로 본체 AI 연결의 판정 LLM이 실제 행동·대사를 고르고, 실패 시 규칙 기반으로 폴백하는 JEV) |
| `storage:scoped` | 저장소 | `sdk.storage.getItem`, `setItem`, `removeItem`, `cloneScope`, `flush` |
| `ui:slot` | 화면 | `sdk.ui.registerApp`, `registerDockButton`, `updateDockButton`, `dockWidgetsSupported`, `registerDockWidget`, `updateDockWidget`, `openApp`, `closeApp`, `openHub` |
| `ipc:send` | 통신 | `sdk.ipc.post` (다른 확장에 메시지 전송) |
| `ipc:receive` | 통신 | `sdk.ipc.on` (다른 확장의 메시지 수신) |

### 4.3 `settings` 스키마 (허브 설정 UI 자동 생성)

`manifest.settings`(구 `argsSchema`도 호환)에 필드를 정의하면 LIBRA 허브 → 확장 관리 카드에 설정 폼이 자동 렌더링되고, 변경 시 `onSettingsChanged({ values })` 훅이 호출됩니다.

| `type` | 지원 추가 속성 | 기본값 폴백 | 용도 |
|---|---|---|---|
| `boolean` | `defaultValue`, `label`, `description`, `section` | `false` | 기능 On/Off, 옵션 토글 |
| `number` | `defaultValue`, `min`, `max`, `step`, `label`, `description`, `section` | `0` | 임계치, 최대 주입 길이, 턴 간격 |
| `string` | `defaultValue`, `label`, `description`, `section` | `''` | 짧은 키워드, 접두어 |
| `textarea` | `defaultValue`, `label`, `description`, `section` | `''` | 사용자 커스텀 규칙/프롬프트 템플릿 |
| `select` | `defaultValue`, `options: [{ value, label }]` (문자열 배열도 허용) | `''` | 프리셋, 모드 선택 |

---

## 5. 2-Tier 프롬프트 주입 설계 & RP 프롬프트 공존 수칙

### 5.1 Static(`archive`) vs Live(`live`) 배치 전략

LIBRA 프롬프트 파이프라인은 확장이 반환한 블록을 성격에 따라 두 영역에 배치하고, 전체 토큰 예산(`promptBudgetTokens`, 기본 `20000`)과 훅 타임아웃(`hookTimeoutMs`, 기본 `3500ms`) 안에서 조합합니다.

* **공유 예산 및 `mustInclude` 독점 방지 가드**: 모든 확장(공식 + 서드파티)이 하나의 `promptBudgetTokens` 풀을 공정하게 공유합니다. `mustInclude: true` 항목도 전체 `promptBudgetTokens` 상한을 넘을 수 없으며, 2개 이상의 확장이 함께 기여하는 턴에는 단일 확장의 `mustInclude` 점유 상한이 전체 예산의 **45%**로 제한되어 초과 시 안전하게 축약(`trimmed`) 또는 생략됩니다.

| `tier` | 배치 위치 | 적합한 데이터 | KV-Cache 영향 |
|---|---|---|---|
| `'archive'` | 시스템/개발자 메시지 **직후** (Static Context) | 인물 프로필, 세계관 규칙, 유저 페르소나 등 자주 바뀌지 않는 구조화 자료 | **높음(유리)** — 앞부분 변경이 적어 캐시 히트율 유지 |
| `'live'` | 마지막 유저 메시지 **직전** (Live Context) | 로어북 재정렬, OOC 감독 지시, 반복/문체 가드 등 매 턴 달라지는 지시 | 동적 영역이므로 꼭 필요한 분량만 간결히 유지 |

### 5.2 `contributePrompt(turnContext)` 반환 포맷

배열(또는 단일 객체)을 반환하며, 각 항목은 다음 필드를 갖습니다.

```js
return [{
  id: `${PLUGIN_ID}:live`,          // 블록 고유 키 (중복 병합 기준)
  tier: 'live',                      // 'archive' | 'live' (생략 시 'live')
  label: 'Scene Constraint',         // 허브 미리보기/디버그에 보일 이름
  priority: 'conditional',           // 'required' | 'conditional' | 'optional'
  relevance: 0.85,                   // 0 ~ 1 우선순위 가중치 (예산 초과 시 선별 기준)
  mustInclude: false,                // true면 우선 유지하되 다중 확장 시 예산의 최대 45%까지만 허용 (남용 금지!)
  text: '[Rule]\nKeep dialogue concise.'
}];
```

* **`contributePrompt` 내부 금기**: `3500ms` 안에 끝나야 하므로 LLM 호출이나 무거운 전체 DB 재스캔을 넣지 마세요. 미리 `onTurnAnalyzed`나 `onAction`에서 계산해 `storage`·메모리 캐시에 둔 문자열을 읽어 조합만 해야 합니다.

### 5.3 OOC 자동 침묵 & 외부 RP 프롬프트(Leave r2 등) 공존 수칙

1. **OOC 모드 존중**: LIBRA 본체는 OOC 턴(`oocAutoSilence`, `(ooc:)`, `<ooc>`, `[[비밀]]` 등)에서 확장 `contributePrompt` 호출을 자동 억제하고 기억 추출 대상 태그(`lb-xnai`, `statusdata`)도 걸러 줍니다. 확장 자체 리스너나 턴 분석을 구현할 때도 OOC/메타 태그를 스토리 사실로 오인하지 않도록 주의하세요.
2. **읽기 전용 참조 마킹**: 유저 페르소나·세계관 참고 자료를 주입할 때는 AI가 지시문과 혼동하거나 설정을 덮어쓰지 않도록 역할 태그(`role="user_reference"` 등)나 명확한 경계를 두세요.
3. **기존 RP 프롬프트 기능과 중복 회피**: 예를 들어 Leave r2 같은 프리셋에는 자체 출력 후처리 정규식(17종 등)이나 내레이션 스타일 규칙이 이미 들어 있을 수 있습니다. 문체 가드·조언 계열 확장은 **기본값을 과도하게 강제하지 말고 기능별 On/Off 토글**을 제공해 사용자가 자기 프리셋에 맞게 조합할 수 있게 설계하세요.

---

## 6. `sdk` API & 라이프사이클 훅 완전 레퍼런스

`factory(sdk)`에 전달되는 `sdk` 표면과 반환 가능한 훅 목록입니다 (`sdk/libra-link.js` v1.7.1 기준).

### 6.1 `sdk` API 요약

| 네임스페이스 | 메서드 / 프로퍼티 | 설명 및 주의사항 |
|---|---|---|
| **상태·로그** | `sdk.apiVersion`, `sdk.transport`, `sdk.coreVersion`, `sdk.manifest`<br>`sdk.isConnected()`, `sdk.isEnabled()`, `sdk.onStatus(fn)`<br>`sdk.log(message, level)` | 연결 상태 변화(`{ connected, coreInfo }`) 구독 및 본체 활동 로그 기록(`info` / `warn` / `error`). |
| **설정** | `sdk.settings.getAll()`, `get(key)`, `set(key, val)`, `setMany(patch)`, `schema()`<br>`sdk.args` (`getAll`, `get`, `set`) | `manifest.settings` 기본값과 사용자가 저장한 값을 병합해 반환. |
| **장기기억** | `sdk.memory.getScope()`<br>`sdk.memory.getSnapshot(opts)`<br>`sdk.memory.getTurns(opts)`<br>`sdk.memory.getEpisodes(opts)`<br>`sdk.memory.search(opts)`<br>`sdk.memory.setTurnTag(turnId, data, opts)`<br>`sdk.memory.getTurnTags(turnId, opts)` | `getScope()`는 `{ scopeId, rawScopeId, chatKey, characterName }` 등을 반환합니다. 채팅별로 저장을 나눌 때 `scope.rawScopeId || scope.scopeId`를 키로 사용하세요. |
| **AI 호출** | `sdk.llm.call(system, user, options)`<br>`sdk.llm.activity()`<br>`sdk.llm.getStatus()` | `options.title` (예: `'인물 프로필 분석'`)을 넘기면 전용 앱 상단 **실시간 AI 분석 패널**에 작업명과 경과 시간이 자동 표시됩니다! `maxTokens` 기본 **`3000`**(호출별 상향 가능), `stripThinkingTags: true` 기본 적용, `timeoutMs` 기본 30초~180초. 기본은 보조 모델(`options.profile: 'primary'`로 주 모델 요청)입니다. `llm:aux`를 선언한 확장은 허브 **AI 연결 → 작업별 담당 모델**에 manifest의 `name`(과 `description`)으로 한 줄씩 자동 표시되며, 사용자가 거기서 주/보조 모델로 고정하면 그 설정이 `profile`보다 우선합니다(설정은 manifest `id` 기준으로 저장되어 확장을 지웠다 다시 설치해도 유지됩니다). 보조 모델이 꺼져 있거나 설정이 덜 됐으면 주 모델로 대체되며, 현재 배정은 `sdk.llm.getStatus().route`(`{ task: 'ext:<id>', mode, profile }`)로 확인할 수 있습니다. |
| **임베딩** | `sdk.embedding.embed(text)`<br>`sdk.embedding.embedMany(texts)`<br>`sdk.embedding.similarity(a, b)`<br>`sdk.embedding.getStatus()` | 코사인 유사도 계산 헬퍼(`similarity`)는 로컬에서 즉시 실행됩니다. |
| **JEV 판정** | `sdk.jev.arbitrate(runtime, opts)`<br>`sdk.jev.compile(plan, opts)`<br>`sdk.jev.validate(plan)`<br>`sdk.jev.create(plan, opts)`<br>`sdk.jev.next(runtime, opts)`<br>`sdk.jev.resolve(runtime, result)`<br>`sdk.jev.judge(runtime, opts)`<br>`sdk.jev.decide(plan, state, opts)`<br>`sdk.jev.snapshot(runtime)`<br>`sdk.jev.restore(plan, snapshot)`<br>`sdk.jev.evaluate(expr, state)` | 메인 서사 모델·임베딩과 역할이 분리된 **실시간 판정 LLM**. LLM이 미리 설계한 NPC `actions`/`rules`를 받아 `arbitrate`가 보조/주 모델로 실제 행동·대사를 고르고, 지연·실패 시 규칙 기반으로 폴백합니다. `next`/`resolve`/`judge`는 QTE·연타·타이밍·주사위·선택의 결과를 확정하며, 조건 DSL은 `npcHp`, `npcHpRatio`, `playerHp`, `playerHpRatio`, `turn`, `playerLastWin`, `flag("x")`, `stat("x")`, `has("x")`, 비교/`&&`/`||`/`!`만 지원하고 `eval`을 쓰지 않습니다. |
| **격리 저장소** | `sdk.storage.getItem(key, scope)`<br>`sdk.storage.setItem(key, value, scope)`<br>`sdk.storage.removeItem(key, scope)`<br>`sdk.storage.cloneScope(src, dst)`<br>`sdk.storage.exportScope(scope)`<br>`sdk.storage.importScope(scope, entries, mode)`<br>`sdk.storage.flush()` | 키 형식: `libra:ext:v2:<extId>:<scope>:<key>`.<br>본체 JSON 백업/복원 시 `exportScope`/`importScope`와 설정이 자동으로 통합 백업·복원됩니다(복원 후 `onChatCopied`로 캐시 무효화).<br>다른 채팅·새 봇으로 **이어받기**한 채팅은 가져온 기억의 턴 번호 뒤에서 이어 셉니다(예: 14턴을 가져오면 새 채팅의 첫 턴이 `turn.turnIdx = 15`). 저장해 둔 턴 번호를 그대로 비교해도 됩니다.<br>**주의**: `get`/`set`이 아니라 반드시 **`getItem` / `setItem` / `removeItem`**을 호출하세요! |
| **화면(UI)** | `sdk.ui.registerApp(spec)`<br>`sdk.ui.registerDockButton(spec)`<br>`sdk.ui.updateDockButton(id, patch)`<br>`sdk.ui.dockWidgetsSupported()`<br>`sdk.ui.registerDockWidget(spec)`<br>`sdk.ui.updateDockWidget(id, patch)`<br>`sdk.ui.openApp(target, ctx)`<br>`sdk.ui.closeApp()`<br>`sdk.ui.openHub(page)` | `registerApp`은 전용 화면과 설정 메뉴 항목을 자동 생성합니다.<br>`registerDockButton`은 LIBRA 본체·모든 확장이 함께 쓰는 **통합 플로팅바**(`placement: 'bar'`) 및 **책장 런치패드**(`placement: 'launchpad'`)에 퀵 버튼을 등록합니다.<br>`registerDockWidget`은 `🎛 LIBRA 대시보드`에 실시간 상태·진행률·제어 위젯을 올립니다(`ui:slot` 권한 필요). |
| **확장 간 IPC** | `sdk.ipc.post(targetExtId, channel, payload)`<br>`sdk.ipc.on(channel, handler)`<br>`sdk.services.provide/get/has` | JSON 직렬화 가능한 payload만 전송하세요(`toTransferable`). `services`는 로컬 모드/동일 플러그인 내부 서비스용입니다. |
| **정리(Cleanup)** | `sdk.onUnload(fn)` | 플러그인 재등록/해제 시 역순 실행됩니다. 타이머, `MutationObserver`, `removeRisuReplacer`, 삽입 DOM, 전역 변수를 반드시 해제하세요. |

### 6.2 라이프사이클 훅 (Factory 반환 객체)

| 훅 이름 | 호출 시점 | 주요 인자 | 비고 |
|---|---|---|---|
| `contributePrompt` | LLM 요청 조립 직전 | `turnContext` (`userText`, `scopeId` 등) | 타임아웃 `3500ms`. OOC 턴에서는 본체가 호출 생략. |
| `onTurnAnalyzed` | 본체 L0 턴 요약 저장 직후 | `{ scope, turn }` | **확장별 워터마크로 한 턴당 1회만 호출 보장.** 증분 분석 시작점. |
| `onEpisodeConsolidated` | L1 에피소드 묶음 생성 시 | `{ scope, episode }` | 중장기 사건 정리, 연표 기록에 적합. |
| `onChatCopied` | 사용자가 채팅을 복사할 때 | `{ fromScope, toScope, ... }` | `sdk.storage.cloneScope(fromScope, toScope)` 연계 지점. |
| `onChatBranched` | 사용자가 채팅을 분기할 때 | `{ fromScope, toScope, ... }` | 분기 시점까지의 상태 복제. |
| `onColdStart` | 장기기억 첫 초기화 / 미분석 대화 진입 시 | `{ scope }` | 초기 캐시 워밍업. |
| `onReanalyze` | 사용자가 기억 재분석 실행 시 | `{ scope }` | 파생 캐시 동기화 또는 재구축 알림. |
| `onTurnReverted` | 마지막 턴 삭제 / 스와이프 / 되돌리기 시 | `{ scope, ... }` | 되돌린 턴 이후로 기록된 확장 상태 롤백에 활용. |
| `onSettingsChanged` | 허브에서 확장 설정을 바꿀 때 | `{ values }` | 호스트 DOM 스타일이나 내부 캐시 즉시 갱신. |
| `selfCheck` (`onSelfCheck`) | 허브 자가 진단 / 상태 점검 시 | `{}` | `{ ok: true, pluginId, version, ... }` 반환 권장. |

---

## 7. 전용 앱 GUI 설계 (`sdk.ui.registerApp` & App Shell)

`sdk.ui.registerApp(spec)`을 사용하면 별도 CSS 프레임워크 없이도 LIBRA 허브와 통일된 반응형 모달 앱과 RisuAI 설정 메뉴 진입점이 자동 생성됩니다.

### 7.1 `registerApp(spec)`과 `render(ctx)` 구조

```js
sdk.ui.registerApp({
  id: `${PLUGIN_ID}:app`,
  title: 'My Extension',
  subtitle: '한 줄 부제목',
  icon: '🧩',
  accent: '#86a3ff',
  order: 80, // 허브 내 정렬 순서
  render: async (ctx) => {
    // ctx에는 { scopeId, chatKey, characterName, tab } 등이 포함
    return {
      title: 'My Extension',
      headerBadges: ['연결됨', '턴 12'],
      headerActions: [
        { action: 'sync', label: '↻ 동기화', primary: true },
        { action: 'resetAll', label: '초기화', danger: true, confirm: '현재 채팅의 확장 데이터를 모두 지울까요?', confirmLabel: '지우기' }
      ],
      tabs: [
        { id: 'overview', label: '개요', html: '<div class="ext-app-card">...</div>' },
        { id: 'settings', label: '도구', html: '...' }
      ],
      footerHtml: '<span>팁: 값은 채팅별로 자동 저장됩니다.</span>',
      flush: false // true면 본문 패딩 제거 (2단 레이아웃 등 직접 구성 시)
    };
  },
  onAction: async (action, payload, ctx) => {
    if (action === 'sync') {
      // ... 작업 수행
      return { toast: '동기화를 마쳤습니다.', refresh: true };
    }
    return { ok: true, refresh: false };
  }
});
```

### 7.2 선언적 HTML 데이터 속성 & 내장 UX 안전장치

`sdk/libra-link.js`의 `appShell`은 아래 `data-ext-*` 속성을 자동 바인딩합니다.

| 속성 / 클래스 | 동작 방식 | 비고 |
|---|---|---|
| `data-ext-action="myAct"` | 클릭 시 `onAction('myAct', payload, ctx)` 호출 | 버튼의 `data-*` 속성과 폼 값이 `payload`에 합쳐집니다. |
| `data-ext-change="myChg"` | `<input>`, `<select>` 값 변경 시 호출 | `payload.value`(체크박스는 boolean)가 자동 첨부됩니다. |
| `data-ext-form="group"` | 이 컨테이너 안의 `input[name]`, `select[name]`, `textarea[name]` 값을 `payload`로 수집 | 버튼의 `data-*`와 키 이름이 겹치지 않게 **폼 필드 `name`에는 `f_` 접두어**(예: `f_query`) 사용을 권장합니다. |
| `data-ext-scroll="key"` | 리렌더링(`refresh: true`) 전후 스크롤 위치 자동 유지 | 본문은 `@body:<activeTab>` 키로 이미 자동 보존됩니다. |
| `data-ext-confirm="문구"`<br>`data-ext-confirm-label="확인"` | 실행 전 인앱 확인 모달(`ext-app-confirm`) 표시 | 상단바 버튼은 `headerActions`의 `{ confirm, confirmLabel, danger: true }`로 동일하게 동작하며, 모달을 띄우는 동안 입력 중인 폼 값이 사라지지 않습니다. |
| **자동 중복 클릭 잠금** | 액션 실행 중 동일 `action + data-*` 버튼 자동 비활성화(`is-busy`, `disabled`) | AI 호출이나 긴 작업을 연타해도 중복 호출이 막힙니다. |
| `[data-ext-live="ai"]` | `sdk.llm.call(..., { title: '작업명' })` 실행 중 자동 표시 | 앱 헤더 바로 아래에 진행 중인 AI 분석 이름과 경과 시간이 자동 갱신됩니다. |
| `.ext-gauge[data-ext-gauge-box]` | `input[type=range]` 드래그 시 리렌더 없이 CSS `--pct` / `--tone` / `[data-ext-gauge-num]` / `[data-ext-gauge-label]` 즉시 페인트 | `data-ext-scale='[[0,"낮음","#f87171"],[50,"보통","#d9b26a"]]'`, `data-ext-gauge-fmt="signed\|of\|pct"` 지원 (`sdk/libra-link.js` CSS 내장). |

### 7.3 호스트 DOM(`getRootDocument`) & XSS 방어 수칙

1. **HTML 이스케이프 필수**: 기억 텍스트, 캐릭터 이름, 사용자 입력을 HTML 문자열에 넣을 때는 반드시 이스케이프 함수(`esc()`)를 거쳐 XSS와 마크업 깨짐을 막으세요.
2. **RisuAI v3 `SafeDocument` 이중 호환**: 테마/UI 오버레이처럼 호스트 DOM(`risuai.getRootDocument()`)을 직접 다룰 때는 RisuAI v3의 비동기 `SafeDocument` 프록시(`setTextContent`, `setStyleAttribute`, `setStyle`, `clientHeight()`)와 일반 동기 DOM/테스트 목 양쪽을 모두 처리하는 래퍼를 두는 것이 안전합니다.

```js
const setElText = async (el, txt) => {
  if (!el) return;
  const str = String(txt ?? '');
  if (typeof el.setTextContent === 'function') await el.setTextContent(str);
  else el.textContent = str;
};

const setElStyleAttr = async (el, css) => {
  if (!el) return;
  const str = String(css ?? '');
  if (typeof el.setStyleAttribute === 'function') await el.setStyleAttribute(str);
  else if (typeof el.setAttribute === 'function') await el.setAttribute('style', str);
};
```

### 7.4 통합 플로팅바 · 대시보드 위젯 (`registerDockButton` / `registerDockWidget`)

LIBRA 4.2+ 통합 플로팅바는 위·왼쪽·오른쪽 가장자리에 도킹되며(`top`: 가로 정렬, `left`/`right`: 세로 정렬), `🎛` 버튼을 누르면 **LIBRA 대시보드**가 펼쳐집니다(`top`에서는 아래로, `left`에서는 오른쪽으로, `right`에서는 왼쪽으로 열림). **외부(서드파티) 서브 플러그인도** `ui:slot` 권한을 선언하면 공식 확장과 동일하게 플로팅바 퀵 버튼, 책장 런치패드 타일, 대시보드 위젯을 등록할 수 있으며, `sdk.ui.dockWidgetsSupported()`를 확인해 자체 미니바를 띄우는 대신 대시보드 위젯으로 통합할 수 있습니다.

1. **퀵 버튼 (`registerDockButton` / `updateDockButton`)**:
   - **스키마**: `id`, `label`, `shortLabel`, `icon`, `placement` (`'bar'` | `'both'` | `'launchpad'`, 기본값 `'launchpad'`), `category`, `order`, `badge`, `active`, `title`, `onClick(ctx)`
   - **해제 및 클릭 반환값**: `registerDockButton`은 해제용 `dispose()` 함수를 반환하므로 `sdk.onUnload`에서 정리하는 것을 권장합니다. `onClick(ctx)`가 `{ closeMenu: true }` 또는 `{ openApp: PLUGIN_ID }`를 반환하면 대시보드를 닫거나 해당 전용 앱을 열어 줍니다.
   - **바 슬롯 상한**: 플로팅바에 직접 노출되는 버튼은 가로(`top`) 최대 **4개** / 세로(`left`/`right`) 최대 **5개**로 제한됩니다(사용자가 📌 고정한 버튼 우선 → `placement: 'bar' | 'both'`). 나머지 버튼은 대시보드와 책장 런치패드에 표시되며 사용자가 직접 고정할 수 있습니다.
2. **구버전 본체 호환 (`sdk.onStatus`)**: `sdk.ui.dockWidgetsSupported()`는 `features`에 `'dockWidgets'`를 포함한 LIBRA 본체와 핸드셰이크를 마친 뒤에만 `true`를 반환합니다. `sdk.onStatus()`를 구독해 연결 직후 단독 미니바를 내리고 위젯을 등록하며, 미지원 구버전 본체에서는 기존 단독 미니바 폴백을 유지하세요.
3. **위젯 스키마 (`registerDockWidget` / `updateDockWidget`)**:
   - `id`, `icon`, `title`, `status`, `detail` (2줄 요약), `progress` (`0..1 | null`), `accent` (`#hex`), `live` (`boolean`), `busy` (`boolean`), `order` (`number`)
   - `controls`: 최대 **8개** 버튼(`{ id, icon, label, active, primary, danger, bar }`)
   - `onControl(controlId, ctx)`: 버튼 클릭 시 호출. `{ closeMenu: true }` 또는 `{ openApp: PLUGIN_ID }`를 반환하면 대시보드를 닫거나 해당 전용 앱을 엽니다.
   - **등록 제한 및 해제**: 초기 핸드셰이크 등록 시 확장당 최대 **6개**까지 등록되며, `registerDockWidget` 역시 해제용 `dispose()` 함수를 반환합니다.
4. **바 위 실시간 칩 (`live: true`)**: `live: true`인 위젯(전체 확장 통틀어 최대 **2개**)은 플로팅바 위에도 작은 실시간 칩으로 표시되며 `controls` 중 `bar: true`인 최대 **3개** 버튼이 함께 노출됩니다. `busy: true`이면 최소화 원형 아이콘(32×32)에도 해당 위젯 아이콘과 강조 테두리가 표시됩니다.
5. **비공개 범위**: 플로팅바 자체의 위치 이동·열기/닫기·접기(`BookDock.setDock`, `openMenu`, `openLaunchpad`, `toggleMinimize` 등)는 본체 전용 내부 API이며 `sdk.ui`에는 노출되지 않습니다.

### 7.5 LIBRA CI · 타이포그래피 토큰 ("Midnight Archive")

LIBRA의 모든 화면(허브 · 처음 시작하기 · 확인 대화상자 · 책장 런치패드 · 확장 App Shell)은 한 벌의 브랜드 토큰을 씁니다. 원본은 본체의 `LIBRA_BRAND_TOKENS` · `LIBRA_WEBFONT_IMPORTS`이며, `tools/sync-sdk.cjs`가 그 값을 SDK의 App Shell CSS에 그대로 옮겨 적습니다. App Shell CSS가 토큰을 `:root`와 `.libra-ext-app-overlay`에 선언하므로, 확장의 자체 CSS에서도 hex 값 대신 `var(--lb-*)`를 쓰면 됩니다.

| 역할 | 토큰 | 값 / 용도 |
|---|---|---|
| 바탕 · 면 | `--lb-bg` · `--lb-panel` · `--lb-panel2` · `--lb-raise` · `--lb-field` | Midnight Ink `#0a0c11` → 카드 `#11141b` → 보조 면 `#161a23` → 올림 `#1b202b`, 입력란 `#0c0f15` |
| 선 | `--lb-line` · `--lb-line2` · `--lb-line3` | 구분선 → 테두리 → 호버 테두리 |
| 글자 | `--lb-text` · `--lb-muted` · `--lb-dim` | 본문 / 보조 / 약한 글자 (`--lb-dim`도 카드 면 위에서 대비 4.5:1 이상) |
| 브랜드 | `--lb-gold` · `--lb-gold2` · `--lb-gold3` · `--lb-gold-grad` · `--lb-ink` | **Libra Gold `#d9b26a`가 유일한 강조색**입니다. 주 버튼은 `--lb-gold-grad` 위에 `--lb-ink` 글자 |
| 정보 · 상태 | `--lb-blue` · `--lb-ok` · `--lb-warn` · `--lb-bad` | 링크·정보 Lapis, 정상 · 주의 · 오류 |
| 책 은유 | `--lb-leather` · `--lb-vellum` · `--lb-sepia` · `--lb-oxblood` | 플로팅바 · 런치패드 전용(가죽 표지 · 양피지 · 먹 · 책갈피 끈). 활성 표시는 금박 또는 Oxblood |
| 글꼴 | `--lb-font` · `--lb-serif` · `--lb-mono` | **Pretendard Variable**(UI·본문) · **Noto Serif KR**(화면당 제목 한 번: 워드마크, 페이지/앱 제목, 런치패드 제목) · 시스템 고정폭(원문·프롬프트) |
| 크기 | `--lb-fs-cap` … `--lb-fs-4xl` | 11 · 12 · 13 · 14(본문) · 15 · 18 · 20 · 24 · 28px. 굵기는 400 · 500 · 600 · 700만 씁니다 |
| 행간 · 자간 | `--lb-lh` · `--lb-lh-tight` · `--lb-track-title` | 본문 1.6, 제목 1.3, 제목 자간 -0.02em. 한글은 `word-break:keep-all`로 어절 단위 줄바꿈 |
| 모서리 · 그림자 | `--lb-r-sm` · `--lb-r-md` · `--lb-r` · `--lb-r-xl` · `--lb-shadow` | 8 · 10 · 14(카드) · 18px(모달 창) |

- **확장별 강조색**: `registerApp({ accent })`는 `--ext-accent`로 탭 밑줄·주 버튼 등에만 쓰이고, 지정하지 않으면 Libra Gold입니다.
- **웹폰트**: Pretendard(jsDelivr)와 Noto Serif KR(Google Fonts)을 `@import`로 불러옵니다. 네트워크나 보안 정책으로 막히면 `Apple SD Gothic Neo` · `Malgun Gothic` 등 시스템 글꼴로 자연스럽게 대체됩니다.
- **반응형 기준**: App Shell은 너비 720px 이하 또는 높이 520px 이하(가로 휴대폰)에서 전체 화면 창이 되고, 터치 기기(`pointer:coarse`)에서는 버튼 최소 높이를 키우며 입력란을 16px로 올려 iOS의 자동 확대를 막습니다. 확장 자체 CSS도 같은 기준을 따르는 것을 권장합니다.

---

## 8. 바로 복사해 쓰는 완성형 1파일 스타터 템플릿

아래 템플릿을 `my_libra_extension.js`로 저장하고 `// <libra-link-sdk ...>` 블록에 `sdk/libra-link.js` 전체 코드를 그대로 붙여넣으면 즉시 동작하는 스타터 확장이 됩니다.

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

  // <libra-link-sdk version="1.7.1">
  // (여기에 sdk/libra-link.js 파일 전체 내용을 수정 없이 붙여넣으세요)
  // </libra-link-sdk>

  const PLUGIN_ID = 'community.yourname.myext';
  const STORAGE_KEY = 'state_v1';

  const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const manifest = {
    id: PLUGIN_ID,
    name: 'My LIBRA Extension',
    version: '1.0.0',
    apiVersion: '3.0',
    description: '장기기억과 채팅별 메모를 연동하는 스타터 확장',
    capabilities: ['memory:read', 'prompt:live', 'storage:scoped', 'ui:slot'],
    settings: [
      { key: 'enabled', type: 'boolean', defaultValue: true, label: '프롬프트 주입 활성화', section: '일반' },
      { key: 'maxNotes', type: 'number', defaultValue: 5, min: 1, max: 20, step: 1, label: '최대 메모 수', section: '일반' }
    ],
    storage: { scopeMode: 'per-chat', copyStrategy: 'auto-clone' }
  };

  const factory = (sdk) => {
    const scopeKeyOf = async (ctx = {}) => {
      if (ctx?.scopeId) return String(ctx.scopeId);
      const sc = await sdk.memory.getScope().catch(() => null);
      return String(sc?.rawScopeId || sc?.scopeId || 'global');
    };

    const loadState = async (scopeId) => {
      const saved = await sdk.storage.getItem(STORAGE_KEY, scopeId);
      return saved && typeof saved === 'object' ? saved : { notes: [], lastTurnSeq: 0 };
    };

    const saveState = async (scopeId, state) => {
      await sdk.storage.setItem(STORAGE_KEY, state, scopeId);
      return state;
    };

    // 전용 앱 화면 등록
    sdk.ui.registerApp({
      id: `${PLUGIN_ID}:app`,
      title: 'My LIBRA Extension',
      subtitle: '채팅별 규칙 · 메모 관리',
      icon: '🧩',
      accent: '#86a3ff',
      order: 85,
      render: async (ctx) => {
        const scopeId = await scopeKeyOf(ctx);
        const [snap, state] = await Promise.all([
          sdk.memory.getSnapshot({}).catch(() => null),
          loadState(scopeId)
        ]);
        const notes = Array.isArray(state.notes) ? state.notes : [];
        const notesHtml = notes.length
          ? notes.map((n, idx) => `
              <div class="ext-app-row">
                <span>${esc(n)}</span>
                <button type="button" class="ext-app-btn danger"
                  data-ext-action="delNote" data-idx="${idx}"
                  data-ext-confirm="이 메모를 삭제할까요?" data-ext-confirm-label="삭제">삭제</button>
              </div>`).join('')
          : '<p class="ext-app-sub">아직 등록된 메모가 없습니다.</p>';

        return {
          headerBadges: [
            `범위: ${ctx?.characterName || scopeId}`,
            `메모 ${notes.length}개`
          ],
          headerActions: [
            {
              action: 'clearNotes',
              label: '전체 비우기',
              danger: true,
              confirm: '이 채팅의 메모를 모두 삭제할까요?',
              confirmLabel: '모두 삭제'
            }
          ],
          tabs: [{
            id: 'main',
            label: '메모 & 최근 장면',
            html: `
              <div class="ext-app-card">
                <h4>최근 장기기억 장면</h4>
                <p>${esc(snap?.lastSceneHead?.s || '아직 요약된 장면이 없습니다.')}</p>
              </div>
              <div class="ext-app-card" data-ext-form="addForm">
                <h4>새 메모 추가</h4>
                <div style="display:flex;gap:8px;margin-bottom:10px">
                  <input class="ext-app-input" name="f_note" placeholder="프롬프트에 반영할 짧은 규칙이나 메모" />
                  <button type="button" class="ext-app-btn primary" data-ext-action="addNote">추가</button>
                </div>
                ${notesHtml}
              </div>`
          }]
        };
      },
      onAction: async (action, payload, ctx) => {
        const scopeId = await scopeKeyOf(ctx);
        const state = await loadState(scopeId);
        const maxNotes = Math.max(1, Number(sdk.settings.get('maxNotes') || 5));

        if (action === 'addNote') {
          const text = String(payload.f_note || '').trim();
          if (!text) return { toast: '내용을 입력하세요.', refresh: false };
          state.notes = [text, ...(state.notes || [])].slice(0, maxNotes);
          await saveState(scopeId, state);
          return { toast: '메모를 추가했습니다.', refresh: true };
        }
        if (action === 'delNote') {
          const idx = Number(payload.idx);
          state.notes = (state.notes || []).filter((_, i) => i !== idx);
          await saveState(scopeId, state);
          return { toast: '삭제했습니다.', refresh: true };
        }
        if (action === 'clearNotes') {
          await saveState(scopeId, { ...state, notes: [] });
          return { toast: '모든 메모를 비웠습니다.', refresh: true };
        }
        return { ok: true, refresh: false };
      }
    });

    // 리소스 정리 훅 등록
    sdk.onUnload(() => {
      // 등록한 타이머, DOM 스타일, removeRisuReplacer 등이 있다면 여기서 해제
    });

    return {
      async contributePrompt(turnContext = {}) {
        if (sdk.settings.get('enabled') === false) return [];
        const scopeId = await scopeKeyOf(turnContext);
        const state = await loadState(scopeId);
        if (!Array.isArray(state.notes) || !state.notes.length) return [];
        return [{
          id: `${PLUGIN_ID}:live`,
          tier: 'live',
          label: 'Custom Notes',
          priority: 'optional',
          relevance: 0.7,
          text: `[Custom Notes]\n${state.notes.map(n => `- ${n}`).join('\n')}`
        }];
      },
      async onTurnAnalyzed({ scope, turn }) {
        const scopeId = String(scope?.rawScopeId || scope?.scopeId || 'global');
        const state = await loadState(scopeId);
        const seq = Number(turn?.seq || turn?.turnSeq || 0);
        if (seq > (state.lastTurnSeq || 0)) {
          await saveState(scopeId, { ...state, lastTurnSeq: seq });
        }
      },
      async onChatCopied({ fromScope, toScope }) {
        if (fromScope && toScope) await sdk.storage.cloneScope(fromScope, toScope);
      },
      async onChatBranched({ fromScope, toScope }) {
        if (fromScope && toScope) await sdk.storage.cloneScope(fromScope, toScope);
      },
      selfCheck: () => ({ ok: true, pluginId: PLUGIN_ID, version: manifest.version })
    };
  };

  LibraLink.define(manifest, factory, { pluginName: 'my_libra_extension' });
})();
```

---

## 9. 테스트 · 디버깅 · 실전 함정 체크리스트

실제 LIBRA V4 개발 및 테스트 과정에서 자주 겪었던 함정들입니다. 배포 전 아래 항목을 꼭 점검하세요.

1. **`sdk.storage.get` / `set` 오타 주의**
   `sdk.storage`에는 `get`/`set`이 없고 반드시 **`getItem(key, scope)`**, **`setItem(key, value, scope)`**, **`removeItem(key, scope)`**를 사용해야 합니다.
2. **자바스크립트 정규식 `\b`와 한글 매칭 함정**
   JS의 `\b`는 ASCII 영문/숫자 경계에만 반응합니다. `@기억`, `[[비밀]]`처럼 한글이 포함된 명령어·태그를 매칭할 때 `/^@기억\b/`를 쓰면 실패하므로 **`(?=$|[\s,:：-])`** 같은 명시적 전방 탐색을 사용하세요.
3. **Headless / 테스트 환경의 브라우저 API 가드**
   Node VM 테스트 환경에서는 `document`, `navigator.clipboard`, `window.speechSynthesis` 등이 없을 수 있습니다. 접근 전에 `typeof ... !== 'undefined'` 가드와 폴백 응답(예: 복사 텍스트 반환)을 두세요.
4. **상태 전환 시 숨겨둔 UI 플래그 복구 누락**
   "원본 모드/비활성"으로 전환하면서 플로팅 바·리스너·배지를 껐다면, 다시 활성 프리셋으로 돌아올 때 해당 상태가 함께 복구되는지 전이 경로를 모두 점검하세요.
5. **언로드(`sdk.onUnload`) 누수 점검**
   플러그인이 재로드될 때 `removeRisuReplacer`, `clearInterval`, `observer.disconnect()`, 직접 주입한 `<style>` 및 DOM 요소, `globalThis.*` 참조를 모두 정리하지 않으면 중복 이벤트가 실행됩니다.
6. **VM 크로스-렘(`Cross-Realm`) 테스트 비교**
   `tests/verify_world_manager.cjs`에서 격리 VM 컨텍스트가 반환한 배열/객체를 Node의 `assert.deepStrictEqual`로 비교하면 프로토타입 불일치로 실패할 수 있습니다. `plain(v)` (`JSON.parse(JSON.stringify(v))`)로 정규화해 비교하세요.
7. **저장소 내 CLI 검증 명령어**
   * SDK 인라인 동기화 및 검사:
     ```powershell
     node tools/sync-sdk.cjs
     node tools/sync-sdk.cjs --check
     ```
   * 전체 회귀 테스트 실행:
     ```powershell
     node tests/verify_world_manager.cjs
     ```

---

## 10. 배포 방법 2가지 & 공식 PR 체크리스트

### 방법 A. 본체 PR 없이 단독 배포 (서드파티 제작자 권장)

LIBRA 저장소에 PR을 보내지 않아도 본인 GitHub 저장소만으로 배포하고 사용자가 1클릭으로 연결할 수 있습니다.

1. 본인 저장소에 완성된 `.js` 파일과(선택) 아래와 같은 `registry.json`을 업로드합니다.
   ```json
   {
     "schema": 1,
     "updatedAt": "2026-12-07",
     "extensions": [
       {
         "id": "community.yourname.myext",
         "pluginName": "my_libra_extension",
         "name": "My LIBRA Extension",
         "version": "1.0.0",
         "url": "https://raw.githubusercontent.com/your-id/your-repo/main/my_libra_extension.js",
         "icon": "🧩",
         "category": "utility",
         "status": "stable",
         "description": "확장 설명",
         "capabilities": ["memory:read", "prompt:live", "storage:scoped", "ui:slot"]
       }
     ]
   }
   ```
   *(같은 저장소 안이라면 `"url"` 대신 `"path": "my_libra_extension.js"`처럼 상대 경로만 적어도 `registry.json` URL 기준으로 자동 해석됩니다.)*

2. 사용자는 아래 두 경로 중 하나로 즉시 설치·연결합니다.
   * **커스텀 레지스트리(가장 간편)**: **LIBRA 허브 → `확장` → `커스텀 레지스트리`**에 위 `registry.json` Raw URL을 등록하고 **[설치]** 클릭 → 본체 `//@allowed-ipc`가 자동 갱신됩니다.
   * **수동 `.js` 설치 후 연결**: RisuAI 플러그인 설정에 `.js`를 직접 임포트한 뒤, **LIBRA 허브 → `확장` → `외부 확장 연결 (서드파티 IPC 허용)`**에서 해당 플러그인 옆 **[연결 허용]** 클릭. (본체 업데이트로 헤더가 초기화된 경우에도 허브 상단에 **`본체 헤더 지금 복원`** 배너가 자동 표시됩니다.)

### 방법 B. 공식 카탈로그(이 저장소)에 PR 등록

1. `extensions/` 디렉터리에 새 확장 파일 추가 (상단 `@api 3.0` 헤더 + `<libra-link-sdk>` 마커 포함)
2. `node tools/sync-sdk.cjs` 실행으로 최신 `sdk/libra-link.js` 인라인 반영
3. `registry.json`의 `extensions` 배열에 메타데이터 추가
4. `LIBRA_World_Manager.js`의 3곳 반영:
   * 상단 `//@allowed-ipc` 헤더
   * `LIBRA_IPC_ALLOWED_PLUGINS` 배열
   * `BUILTIN_REGISTRY` 배열
5. `tests/verify_world_manager.cjs`에 회귀 테스트 추가 후 `node tests/verify_world_manager.cjs` 및 `node tools/sync-sdk.cjs --check` 통과 확인
