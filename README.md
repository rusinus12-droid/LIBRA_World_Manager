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
│   ├─ AI 연결       주 모델 / 보조 모델 1·2… (23개 공급자)            │
│   ├─ 임베딩 연결    벡터 회상                                       │
│   └─ 처음 시작하기 · 허브 GUI · GitHub 설치 관리자                  │
│              ▲  LibraLink (libra-link 채널, 플러그인 IPC)            │
│   ┌──────────┴──────────────┬─────────────────┐                     │
│   Entity Core (인물·판독 통합)   Story Author · World Core          │
│   독립 플러그인                   독립 플러그인 (서사 · 세계관 계층)      │
└────────────────────────────────────────────────────────┘
```

**JEV (Judgment & Encounter Verdict)** 는 본체에 내장된 **실시간 판정 LLM 에이전트**입니다. 메인 서사 모델·임베딩과 역할이 분리되어 있으며, LLM이 미리 설계한 NPC 행동·규칙을 바탕으로 매 턴 실제 행동과 대사를 고르고, 응답이 없거나 느리면 안전한 규칙 기반으로 폴백합니다. 확장은 `jev` 권한과 `sdk.jev`(`arbitrate`, `next`, `judge` 등)로 사용합니다. Game Weaver의 실시간 ADV 모드가 이 판정 LLM 위에서 동작합니다.

**Game Weaver** 는 이 JEV 판정 LLM을 실제 인터랙티브 장면에 연결한 상위 확장입니다. LLM이 NPC 행동·규칙을 미리 설계하면 JEV가 매 턴 `actionId`·대사·감정·모션을 고르고, Entity Core·World Core·Story Author·Expanded Universe·본체 장기기억에서 읽은 성격·관계·기분·말투·세계 상황을 프롬프트와 판정에 주입합니다. 캐릭터의 몸/표정/의상/소품/홍조·땀 에셋을 한 화면에 합성하고, 적의 수를 읽는 **관찰**, 전술 상성, **콤보**, 자유 입력, QTE로 선택지 이상의 게임 감각을 냅니다. 상대 이름은 카드 제목이 아니라 Entity Core·로어북·최근 캐스트의 실제 인물명을 우선하고, 장면에 등장한 인물을 최대 3명까지 각자 슬롯에 세우며 유저 페르소나는 무대에서 제외합니다. 불투명 배경 에셋은 얼굴 파츠로 겹치지 않으며, LLM이 늦으면 로컬 규칙 반응을 먼저 보여준 뒤 도착한 판정으로 다듬습니다. 배경은 보케 처리되고, 턴마다 느림/보통/빠름 호흡이 바뀌며, 생성된 지문·대사는 로그에 저장됩니다. 매 턴 확정된 행동·판정 기록은 다음 턴 JEV 판정과 연출 프롬프트에 고정 주입되어, 실패한 체위·결합·옷 벗기기·수면·이동이 다음 턴에 성공한 것처럼 이어지지 않습니다. 동석자 대사는 중심 인물이나 사용자에게 말하는 형태로 연결하고, 중심 인물이 그 말에 반응하지 않으면 다시 작성해 다인 대화가 끊기지 않게 합니다. 전술 탭에서 전체 행동을 검색하고 실행 전에 선택을 확인할 수 있습니다. 결과 화면에서 **이야기 미리보기**를 열면 직전 장면과 초안을 비교하고 본문을 직접 수정할 수 있습니다. 미리보기는 취소해도 유지되며 **재생성**을 누르기 전까지 같은 결과를 다시 엽니다. 재생성한 뒤에는 이전 글로 돌아갈 수 있습니다. 초안은 직전 장소에서 새 장소로 이동하는 과정과 정사 장면을 생략하지 않고, 무대에 표시된 에셋을 장면 중간의 삽화 태그로 넣습니다. **확인 · 채팅에 반영**을 눌러야 편집한 본문이 캐릭터 메시지로 추가됩니다. 마지막 메시지가 사용자 입력이면 그대로 이어 쓰고, 그 외에는 이어가기 요청을 먼저 추가합니다. 취소하면 채팅을 변경하지 않습니다.

## 저장소 구성

| 경로 | 내용 |
|---|---|
| `LIBRA_World_Manager.js` | 본체 플러그인 (`//@name libra_world_manager`) |
| `extensions/*.js` | LibraLink 확장 플러그인 (설치 가능) |
| `registry.json` | "처음 시작하기"와 허브가 읽는 확장 카탈로그 |
| `sdk/libra-link.js` | LibraLink SDK 원본 (확장 파일에 그대로 내장됨) |
| `tools/sync-sdk.cjs` | SDK를 확장 파일들에 동기화하는 도구 |
| `tests/` | 격리 실행 하네스와 검증 스위트 |
| `docs/EXTENSION_DEV_GUIDE.md` | 확장 개발 · 배포 가이드 |
| `docs/world-manager-desk.md` | World Manager 통합 검색·설정 바로가기와 인라인 토글·기억 이전·로어 로그·설정 이력 안내 |
| `docs/theme-studio.md` | Theme Studio 1.5.0 테마 라이브러리·공유 코드·미리보기·토큰·진단 안내 |
| `docs/game-weaver-development-process.md` | Game Weaver 3단계 회고와 4·5단계 개발·검증 절차 |
| `LICENSE.txt` | LIBRA 라이선스 1.0 (적용 고지와 전문) |

## 설치

1. RisuAI의 플러그인 설정에서 [`LIBRA_World_Manager.js`](LIBRA_World_Manager.js)를 추가합니다.
2. 처음 실행하면 **처음 시작하기** 화면이 한 번 자동으로 열립니다.
   1. **AI 연결**: 공급자, 키, 모델을 넣고 연결을 시험합니다. **보조 모델 1·2…** 를 여러 개 추가해 작업별·확장별로 골라 쓸 수 있고, 보조 모델은 선택 사항입니다.
      - 별도 API 키 없이 **RisuAI 보조 모델 (`risuai_aux`)**을 선택해 RisuAI 설정의 모델(`otherAx`, `translate`, `memory`, `emotion`, `model`, `custom`, `staticModel`, `allowPlugins`, 타임아웃)을 그대로 사용할 수도 있습니다.
      - **Ollama 판단 전용(System One) 모델**(`clef`, `nimble`, `tev` 계열)은 자유 대화·작성 모델이 아닙니다. 이 모델은 `/v1/systemone`의 선택·예/아니오·점수 질문에만 답하므로 **Game Weaver의 JEV 판정 모델** 같은 판단/분류 작업에 지정하세요. 모델 목록에서 `판단 전용`으로 표시되며, 연결 테스트도 System One으로 수행합니다. 일반 대화·작성에 지정하면 명확한 안내와 함께 차단됩니다.
   2. **임베딩 연결**: 벡터 회상용입니다. 건너뛸 수 있습니다.
   3. **호환성**: 플러그인 프로바이더(다른 플러그인이 추가한 모델)를 쓰면 **플러그인 훅**(`allowPlugins`, RisuAI 보조 모델 연결에 적용)을, 유미 번역기를 쓰면 **유미 번역기 호환 모드**를 켭니다. 둘 다 선택 사항이며 설치를 마칠 때 저장됩니다.
   4. **확장 고르기**: GitHub의 `registry.json`에서 받은 목록을 고릅니다. **3대 확장 코어(Entity Core · Story Author · World Core)**가 **권장 설치**로 기본 선택되어 있으며, 나머지 선택 확장도 필요에 따라 추가하거나 해제할 수 있습니다.
   5. **설치하고 시작하기**: 고른 확장을 GitHub에서 내려받아 RisuAI 플러그인으로 등록합니다.
      RisuAI가 플러그인마다 승인을 묻습니다. 등록이 끝나면 플러그인이 다시 로드되고, 확장이 본체에 자동으로 연결됩니다.
3. 이후에는 RisuAI 설정 메뉴의 **LIBRA World Manager**나 채팅 버튼으로 허브를 엽니다.
   허브는 홈 · 장기기억 · 확장 · AI 연결 · 임베딩 다섯 화면으로 구성됩니다.

- **설치가 거부될 때**: RisuAI가 DB 쓰기 권한을 거부하면 설치 관리자가 파일 다운로드로 전환합니다. 받은 파일을 플러그인 설정에서 직접 추가하면 됩니다.
- **업데이트**: 모든 파일에 `//@update-url`이 있어 RisuAI의 업데이트 확인으로 갱신됩니다. 허브의 확장 화면에서도 새 버전을 알려 줍니다.
- **오프라인일 때**: 카탈로그는 GitHub → 마지막으로 받은 캐시 → 본체에 내장된 목록 순서로 불러옵니다.

### v3에서 올라올 때

- 기존 설정(`LMAI_Config`/플러그인 인자)은 새 설정(`LIBRA_Core_Config_v4`)으로 자동 이전됩니다. 이 경우 처음 시작하기는 열리지 않습니다.
- 장기기억 데이터(DB-Direct 저장소)와 ARAYA 저장소 인계 기능은 그대로 유지됩니다.
- 서사·인물·세계관 계층은 본체에서 빠지고 확장(Story Author · Entity Core · World Core)으로 다시 제공됩니다.
  플러그인 이름(`//@name`)이 같으므로 기존 v3 서브 플러그인 자리에 새 파일을 덮어쓰면 됩니다.
  - **Story Author**: 처음 열 때 v3 스토리 원장(`LIBRA_STORY_LEDGER_X_V1::*`)을 한 번 가져옵니다.
  - **Entity Core · World Core**: v3 저장 형식을 가져오지 않습니다. 장기기억의 턴 요약으로 상태를 다시 만듭니다 (전용 화면의 "장기기억으로 재구축").
  - **v3에만 있던 기능은 빠졌습니다**: 로어북 직접 쓰기, Hypa/DMA 연동, 확장별 분석 공급자 키, 구 허브 패널.
    AI 분석은 본체의 AI 연결(`llm:aux`)을 씁니다.

## 확장 목록

### 3대 확장 코어 (권장 설치)

LIBRA 본체의 장기기억(L0/L1/벡터) 위에서 **인물 · 서사 · 세계관** 연속성을 완성하는 핵심 확장 계층입니다. 처음 시작하기 마법사에서 **권장 설치**로 기본 선택됩니다.

| 3대 확장 코어 | 플러그인 이름 | 버전 | 상태 |
|---|---|---|---|
| 👥 Entity Core | `libra_entity_core` | 2.18.4 | **3대 확장 코어 (권장 설치)**. 인물 상태·동기·말투·관계 + 6대 도메인 채팅 판독·게이지·카드 통합 |
| ✍️ Story Author | `libra_story_author_core` | 3.0.3 | **3대 확장 코어 (권장 설치)**. 방향성·가드레일(자율 설계 지원) · 단·중·장기 서사 로드맵 · 빈 입력 자율 연재 · 작가 · 감독 · 갈등 · 떡밥 |
| 🌍 World Core | `libra_world_core` | 2.8.1 | **3대 확장 코어 (권장 설치)**. 지역 · 세계 규칙 · 환경 · 세력 · 기한 압력 · 장르 |

### 선택 확장

| 확장 | 플러그인 이름 | 버전 | 상태 |
|---|---|---|---|
| 🎨 Theme Studio | `libra_theme_studio` | 1.5.0 | 사용 가능. 테마 프리셋 10종 · 내 테마 라이브러리/JSON 파일·공유 코드 · 격리 미리보기 · 전체 테마 토큰 편집·대비 검사 · CSS lint/셀렉터 진단 · 한국어 가독성 조판/대사 튜닝 · 새로고침 스크롤 튐 방지/하단 자동 추적 · 통합 캡슐 입력창 · 에셋 가리기(스텔스) · 두 쪽 보기 뷰어 |
| 👁️ Overseer (오버시어) | `libra_ooc_assistant` | 2.6.0 | **실험판 (Experimental)**. 사용 가능. **오토 오버시어 (Zero-LLM 실시간 3자 일관성 검토·유지: 봇 설정 × 실제 대화 × LIBRA 4대 기록)** · 응답 직후 무과금 후처리(이름 조사·비밀 마크업·말줄임표·대사 메아리·띄어쓰기) · 플로팅 대시보드 감사 리포트 내보내기 · RisuAI 통합 워크스페이스 · 대화형 보조 에이전트 & Undo · OOC & @기억 |
| ✏️ Input Writer | `libra_input_writer` | 1.3.0 | **퇴역 후보 (Deprecation Candidate)**. 사용 가능. 최근 대화와 내 말투로 다음 입력 예측 · 짧은 메모를 장면 문체와 장기기억에 맞게 늘려 쓰기 · 응답 후 다음 입력 미리 생성(선택) |
| 🪪 Persona Linker | `libra_persona_linker` | 1.3.0 | **퇴역 후보 (Deprecation Candidate)**. 로어와 기억으로 생성 · RisuAI 기본 목록 등록 · 채팅별 활성화 · 단독 백업 및 복원. 이전 버전의 연결은 ‘RisuAI에 연결’을 한 번 눌러 전환합니다. LIBRA는 별도 페르소나 프롬프트를 주입하지 않습니다. |
| 🎙️ Voice Director TTS | `libra_voice_director` | 1.3.3 | **퇴역 후보 (Deprecation Candidate)**. 사용 가능. 대사 · 속마음 · 서술 분리 · 화자 · 감정 정하기 · 인물별 목소리 TTS · 한 줄씩 듣기 |
| 📝 손요약 | `libra_hand_summary` | 1.0.0 | 사용 가능. 고른 턴 구간을 내 프롬프트로 평서문 기억으로 쓰기 · 초안 확인 · 고치기 · 범위 바꿔 다시 쓰기 · 채팅 로어북에 항상 활성으로 넣기 |
| 🌐 Translation Bridge | `libra_translation_bridge` | 1.2.3 | **실험판 (Experimental)**. 사용 가능. 주석 마커 없는 원문·번역 격리 원장 · 본체 장기기억 영문 원문 직결 · Entity/World 용어집·인물 말투 잠금 양방향 번역 · 원문/번역/병기 전환 · 유미 원문 인계 |
| 🧠 HypaV3 Linker | `libra_hypav3_linker` | 1.2.0 | 사용 가능. 기존 세션의 RisuAI HypaV3 모달 기억을 LIBRA 아카이브로 동기화·주입 · 임베딩 연동 · RisuAI 폴백 자동 제거 및 중복 방지 · 본체가 정본으로 변환한 고아 기억은 다시 주입하지 않음 |
| 🌌 Expanded Universe (EU) | `libra_expanded_universe` | 2.4.0 | **실험판 (Experimental)**. 사용 가능. 4대 코어 연계 추가 설정집(인물·관계·장소·세계) & 1회성 사건·이벤트 스튜디오 · **사용자 직접 작성 로어북(작성 가이드라인·초안 점검·자동 보정·AI 다듬기)** · 사용자 지정 턴 주기 자동 제안·자동 반영 · 원클릭 컨텍스트 제안 · 키워드 자동 보정 · 정사 승격 코어 반영 · 채팅방 간 백업/복원 |
| 🎭 Game Weaver | `libra_game_weaver_v3` | 0.2.2 | **실험판 (Experimental)** · 정식 배포판. LLM이 미리 설계한 NPC 행동·규칙을 JEV 판정 LLM이 매 턴 실제 행동·대사로 고릅니다. LIBRA AI 연결은 주 모델 + 여러 보조 모델(보조 모델 1·2…)을 지원하며, 게임 위버는 **판정 모델(JEV)** 과 **작성 모델**을 각각 골라 씁니다. 판정 모델은 RisuAI 보조 모델 대신 LIBRA 내부 AI 프로필을 사용합니다. 판정 모델에 Ollama 판단 전용(System One) 모델(`clef`·`nimble`·`tev`)을 지정하면 NPC 행동을 `/v1/systemone` 선택 질문으로 고르고, 대사는 작성 모델이 이어서 씁니다. Entity Core·World Core·EU·장기기억을 읽어 성격·관계·기분·말투를 반영하고, 몸/표정/의상/소품 에셋을 합성하며, 전술 상성·관찰·콤보로 선택지 이상의 게임 감각을 냅니다. 선택지에는 예상 성공률·쿨다운·시너지와 게이지 변화 방향/강도(▲▲/▲)를 미리 표시하고, 5턴부터 매 턴 강해지는 턴 압박으로 6~8턴 안에 승부가 나도록 설계했습니다. 하나의 통합 장면에서 목표를 정하고 잠입·대화·전투 등의 행동을 상황에 따라 선택합니다. **정사/비친밀도**는 감정적 친밀감 없이 열기와 거리감(비친밀도)을 다루는 정사 모드입니다. 정사 계열에서는 가슴·머리·배·엉덩이·사타구니·다리·발·팔·손 접촉, 겉옷/속옷의 들추기·반쯤 벗기기·완전히 벗기기·모두 벗기기, 콘돔 장착·질내사정·질외사정을 지원하고, 접촉한 부위를 모노크롬 만화 스크린톤 범용 신체 모델 HUD로 표시합니다. 현재 차림(겉옷/속옷/전라)은 챗의 묘사에서 판독해 HUD에 반영합니다. 상단 인물 절정 게이지와 하단 내 절정 게이지가 가득 차면 남성은 사정, 여성은 오르가즘으로 처리됩니다. Entity Core의 호감도·신뢰를 반영해 적대적이거나 저호감인 인물이 갑자기 호의적으로 반응하지 않으며, 성공 판정 후에도 남은 턴 동안 대성공/실패 재판정이 가능합니다. 정사/비친밀도 종료 후에는 깊은 정사 또는 깊은 정사/비친밀로 이어갈 수 있습니다. 모든 모드에서 정사/비친밀도/깊은 정사/깊은 정사/비친밀로 전환할 수 있고, 장면의 심각도를 자동 판정해 난이도와 최대 턴을 늘립니다. 플로팅바에서 통합 장면을 시작하고 게임 중 장면 조정으로 목표와 턴 한도, 발각 여부를 바꿀 수 있습니다. 장면에 붙은 `<hy-img outfit emotion place key/>` 지시문과 Entity Core의 장면 복장 해석을 읽어 장면에 맞는 에셋을 고르고, 깊은 정사에서는 친밀/탈의 복장을 우선합니다. 플레이어가 지목한 NPC로 반응·대사를 넘기고 다른 동석자는 짧은 관찰자 반응만 하며, 흰 배경 자동 제거를 설정에서 끌 수 있고 로그/데이터 모달은 드래그 선택·복사가 됩니다. `delta`/`<gw_delta>`로 HP·MP·Gold·시간·소지품·NPC 호감도·퀘스트 변화를 검증·클램핑해 채팅방별로 영속화하고, 사전 주사위(d20/d100)와 데이터 모달 RPG 카드를 제공합니다. 확정한 이야기는 현재 채팅에 캐릭터 메시지로 직접 저장됩니다. |

세 계층 확장은 본체의 턴 요약(L0 패킷)을 결정론적으로 읽어 상태를 만듭니다.
AI 연결은 다음처럼 씁니다.
- **Story Author**: 계획과 연출에 AI 연결을 씁니다 (기본 켜짐, 실패하면 휴리스틱으로 대체).
- **Entity Core · World Core**: AI 분석이 선택 사항이며 기본으로 꺼져 있습니다.
- AI 작업은 모두 턴 처리가 끝난 뒤 백그라운드에서 돌므로 장기기억 동기화를 막지 않습니다.
- Story Author의 AI 계획과 감독 지시는 들어온 이야기의 언어(한국어 · 일본어 · 중국어 · 영어)로 작성됩니다. AI 없이 쓰는 기본 문구는 한국어 · 일본어 · 영어를 지원하고, 그 밖의 언어는 영어로 씁니다.

각 확장의 전용 화면은 다음과 같습니다.
- **Entity Core**: 왼쪽 인물 목록에서 인물을 고르면 프로필 · 관계 · 6대 도메인 · 게이지 · 카드를 인물별로 봅니다. 게이지 탭은 평소에 상태를 글로 보여 주고, **[조정]**을 누르면 슬라이더와 선택 상자가 나옵니다. 친밀 · 정사 칸은 설정의 [친밀 · 정사 칸 보이기]를 켠 채팅에만 접힌 채로 보입니다. 미성년 인물(18세 미만 · 학생 설정 · 아이 같은 외형)은 나이로 표시만 되고, 친밀 · 정사와 연애 기능의 기록 · 표시 · 주입은 막지 않습니다. 필드 값과 관계 게이지를 직접 고칠 수 있고, 목록 오른쪽 위 ＋ 추가로 인물을 직접 만듭니다. 고친 값은 재구축 뒤에도 남습니다.
- **Story Author**: 한 화면 보드입니다. ✍️ 작가(다음 비트) · 🎬 감독(이번 응답 지시) · ⚔️ 갈등(인과 포함) · 🎯 떡밥을 나란히 보여 주고, 갈등과 떡밥은 ✓ 해결 · ✕ 빼기 · ↺ 다시 열기로 직접 정리합니다.
- **World Core**: 🧭 현황 · 지역 탭은 지금 장면의 상태창(장소 · 시간 · 함께 있는 인물 · 환경 · 가장 급한 기한 · 톤 · 최근 흐름)과 지역 카드를, 📜 세계 질서 탭은 장르 · 톤 막대와 기한 압력 · 세계 규칙 · 환경 상태, 세력 · 기관 카드를 한 화면에 보여 줍니다.
- 세 화면 모두 상단바 오른쪽 **⚙ 설정**에 동작(재구축 · 자가 진단 · 초기화), 확장 설정, 주입 미리보기를 모았습니다.
- AI 분석이 도는 동안에는 화면 위쪽 **AI 분석** 패널이 무엇을 분석 중인지와 경과 시간을 실시간으로 보여 줍니다. 끝난 뒤 화면에 반영되지 않은 결과가 있으면 **↻ 결과 반영** 버튼이 나타납니다.

나머지 확장도 모두 허브에서 여는 전용 화면이 있습니다.
- **AI 연결을 쓰지 않음**: Theme Studio · HypaV3 Linker (임베딩 연결 선택). 모델을 부르지 않고 바로 동작합니다.
- **AI 연결을 씀** (`llm:aux`): Overseer (오버시어 · 평시 Zero-LLM 실시간 3자 오토 감사/일관성 유지 + 필요 시 OOC 대화형 컴퓨팅 에이전트/선택형 보조 AI 감사) · Input Writer · Persona Linker · Voice Director TTS · 손요약 · Translation Bridge · Game Weaver(장면 설계를 AI로 다듬을 때만 선택적으로 사용).
- **JEV 판정을 씀** (`jev`): Game Weaver의 실시간 ADV 대치. LLM은 NPC 행동/규칙만 미리 쓰고, 실제 행동·대사 선택은 본체 AI 연결을 쓰는 **JEV 판정 LLM**이 실시간으로 담당합니다. 지연/실패 시 규칙 기반으로 폴백합니다.

### Game Weaver 원정 모드

Game Weaver 0.2.2부터 던전·탐색 목표를 **원정 모드**로 진행할 수 있습니다. 통합 장면 시작 카드와 빠른 진입 창의 **던전·탐색 원정 설정**에서 진입 전에 고릅니다.

- **탐색 퀘스트**: 내부에 막다른 길과 올바른 길이 있는 숨은 미로를 만들고, 올바른 길의 체크포인트마다 단서를 얻습니다. 미로 구조·정답 경로·확률은 화면이나 이야기에 직접 노출하지 않고, 단서와 현재 구역만 보여 줍니다.
- **층별 던전**: 층 수를 정하고 층마다 보스를 배치합니다. 보스를 쓰러뜨리면 그 층을 공략한 것으로 처리하고, 경험치·스킬·장비 보상을 줍니다. 레벨이 오르면 힘·민첩·체력·지능·행운이 오르고, 장비 보너스가 전투와 생존 판정에 반영됩니다.
- **랜덤 사건**: 함정·에로트랩·깜짝 인물·히든 보스·절망·코즈믹 호러가 이동 중 확률적으로 등장합니다. 진지한 톤에서는 코믹·패러디 요소를 넣지 않고, 코믹 톤에서는 닌자·순애 기사·금태양 같은 과장된 히든 보스를 허용합니다. 코즈믹 호러 노출 여부는 따로 묻습니다.
- **도주와 죽음**: 사건과 보스전에서 확률적으로 도주할 수 있습니다. 인물 사망을 허용하지 않으면 치명타 순간에 비겁한 인물은 도주하고, 용감하고 친절한 인물은 동료가 끌어내는 식으로 부상·후퇴·구조의 대가를 남기며 살아남습니다. 사망을 허용하면 확정된 치명타에서만 인물이 죽습니다.
- **설정**: 던전 톤(진지/코믹) · 층 수 · 코즈믹 호러 · 인물 사망 · 에로트랩 · 히든 보스를 진입 전에 선택합니다. 원정 상태는 채팅방별 저장·복원과 턴 되돌리기에 함께 보존됩니다.

**손요약**은 기억을 사람이 직접 고르고 확인해서 남기는 도구입니다.
- 턴 구간(예: 21~40턴)과 프롬프트를 고르면 AI가 그 구간을 기억으로 씁니다. JSON · YAML · 마크다운 같은 형식을 요구하지 않으므로, 프롬프트에 쓴 대로 평서문 기억이 나옵니다.
- 답은 바로 저장하지 않고 초안으로 먼저 보여 줍니다. 원문과 맞춰 보며 직접 고치거나, 고칠 점을 적고 **요청대로 고치기**로 AI에게 맡깁니다.
- 저장한 기억은 범위를 바꿔 다시 쓸 수 있고, 겹치는 구간을 새 기억 하나로 바꿀 수도 있습니다. 프롬프트는 여러 벌 저장해 두고 골라 씁니다.
- 저장한 기억은 이 채팅의 로어북에 **항상 활성** 항목으로 들어갑니다(기억마다 한 항목, 또는 모두 한 항목). 로어북의 다른 항목은 건드리지 않습니다. 저장하려면 RisuAI의 플러그인 DB 쓰기 권한이 필요합니다.
- RisuAI 로어북 토큰 예산을 넘는 항목은 항상 활성이어도 빠집니다. 📖 로어북 탭에서 분량과 예산을 확인하세요.

## 확장 만들기

[`sdk/libra-link.js`](sdk/libra-link.js)를 수정하지 않은 그대로 내장하여 새 확장을 작성할 수 있습니다 ([LICENSE.txt](LICENSE.txt)의 추가 허가).
이 절과 SDK에 공개된 인터페이스만 씁니다. 본체나 다른 확장의 코드를 분석하거나 고치려면 원작자의 허가가 필요합니다.

직접 만든 확장은 만든 사람의 저작물이며 LIBRA 라이선스가 적용되지 않습니다. 저작권은 온전히 제작자에게 있고, 이용 조건도 제작자가 정합니다.
다만 확장에 넣은 SDK는 LIBRA 원작자의 것이므로 SDK의 저작권 표시와 고지는 지우지 마세요.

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
| `memory:write` | 장기기억 패킷·플래그·상태 교정 및 동기화 |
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
| `sdk.memory` | `getScope`, `getSnapshot`, `getTurns`, `getEpisodes`, `search`, `setTurnTag`, `getTurnTags`, `getCorrections`, `addCorrection`, `revokeCorrection`, `patchPacket`, `setRecordFlag`, `deleteRecord`, `reanalyzeTurn`, `resummarizeEpisode`, `lockContinuityField`, `syncNow` |
| `sdk.llm` | `call(system, user, options)` (`options.title`은 실시간 AI 분석 패널과 활동 기록에 쓰는 이름), `getStatus`, `activity` |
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
- `render`는 `{ headerBadges, headerActions, tabs | bodyHtml, flush }`를 돌려줍니다. `headerActions`(`{ action, label, active, primary, danger, confirm, confirmLabel, data, title }`)는 상단바 오른쪽 버튼이 됩니다.
- `data-ext-action`은 클릭, `data-ext-change`는 값 변경(`payload.value`)으로 `onAction`을 부릅니다. `data-ext-form` 안에서 `name`이 있는 입력값이 함께 전달됩니다 (data 속성과 겹치지 않게 `f_` 접두사를 권장).
- 지우기·되돌리기처럼 되돌릴 수 없는 동작에는 `data-ext-confirm="확인 문구"`를 붙입니다. 화면 안에 확인 카드가 뜨고, 사용자가 확인을 눌러야 `onAction`이 불립니다. 확인 버튼 이름은 `data-ext-confirm-label`로 바꿉니다. 상단바 버튼은 `confirm`·`confirmLabel`로 같은 일을 하고, `danger: true`(본문 버튼은 `class="ext-app-btn danger"`)이면 붉게 표시됩니다.
- 같은 동작(같은 `action`과 `data-*` 값)이 처리 중이면 그 버튼은 잠기고, 다시 눌러도 한 번만 실행됩니다. AI 호출처럼 오래 걸리는 동작을 따로 막지 않아도 됩니다.
- `data-ext-gauge-box`가 붙은 슬라이더 게이지는 끄는 동안 수치와 단계 이름이 바로 바뀝니다.
- `registerApp({ settingsPage: true })`이면 상단바에 **⚙ 설정** 버튼이 생깁니다. 누르면 탭 대신 매니페스트 `settings`로 만든 설정 화면이 뜨고, 값을 바꾸는 즉시 저장됩니다. 항목마다 `description`(설명), `placeholder`, `min`·`max`·`step`, `wide: true`(넓은 입력칸), `hidden: true`(숨김)를 줄 수 있습니다. `openApp`에 `tab: '@settings'`를 주면 설정 화면으로 바로 열립니다.
- 직접 만든 화면에서도 입력에 `data-ext-setting="설정 키"`를 붙이면 같은 방식으로 바로 저장됩니다.
- `sdk.llm.call`이 도는 동안 화면 위 AI 분석 패널이 자동으로 갱신됩니다. 끝나면 한 줄로 줄어들고, 성공은 2분, 실패는 10분 뒤에 사라집니다.
- 휴대폰 폭에서는 제목이 한 줄로 줄고, 창 버튼(설정·새로고침·닫기)은 아이콘만 남습니다. 상단바 동작 버튼이 넘치면 옆으로 밀어서 봅니다.

**연결:** 확장이 본체보다 먼저 로드되거나 본체가 다시 로드되어도 `core.ready` 신호를 받아 자동으로 다시 연결합니다.

### 5. SDK 동기화

`sdk/libra-link.js`를 고친 뒤에는 다음 명령을 실행합니다.

```powershell
node tools/sync-sdk.cjs
```

이 명령은 본체의 앱 화면 CSS를 SDK에 반영하고, SDK를 모든 `extensions/*.js`의 `<libra-link-sdk>` 표시 사이에 다시 넣습니다.
`--check`를 붙이면 변경 없이 어긋났는지만 확인합니다.

### 6. 카탈로그에 등록

공식 카탈로그(이 저장소)에 넣을 때는 다음을 함께 고칩니다. 본체를 고치는 일이므로 원작자의 허가가 필요합니다.

1. `registry.json`의 `extensions`에 항목을 추가합니다. 필드는 `id`, `pluginName`, `path`, `version`, `status`, `capabilities` 등입니다.
2. 본체의 `BUILTIN_REGISTRY`와 `//@allowed-ipc`도 함께 갱신합니다.
3. 검증 스위트가 세 곳이 서로 맞는지 확인합니다.

다른 사람이 만든 확장은 본체를 고치지 않고 연결합니다.
- **커스텀 레지스트리**: 허브 → 확장 → 커스텀 레지스트리에 확장의 `registry.json` 주소를 추가하고 설치합니다. 설치하면 본체의 IPC 허용 목록에 자동으로 들어갑니다.
- **직접 설치한 확장 연결**: RisuAI에 `.js`를 직접 불러온 뒤 허브 → 확장 → 외부 확장 연결 (서드파티 IPC 허용)에서 연결을 허용합니다.

배포용 `registry.json` 예시와 최소 템플릿은 [docs/EXTENSION_DEV_GUIDE.md](docs/EXTENSION_DEV_GUIDE.md)에 있습니다.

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
- 장기기억 동기화(L0·L1·벡터), 2계층 주입, 데이터 마이그레이션(ARAYA 인계 · HypaV3 고아 기억 변환)
- LibraLink 등록, 권한, 설정 왕복, 채팅 분기 저장소, 재연결
- GitHub 설치 관리자, 처음 시작하기 전체 흐름, 허브 화면
- 이식한 세 코어(Story Author · Entity Core · World Core)의 IPC 연결, 턴 추적, AI 연결 경로, 프롬프트 블록 주입, 전용 화면
- 확장들(Theme Studio · OOC 도우미 · Input Writer · Persona Linker · Voice Director · 손요약 · Translation Bridge · EU · Game Weaver)의 동작
- 외부 확장 연결 허용과 커스텀 레지스트리 설치
- 확장 화면의 확인 단계(취소·Esc·확인)와 실행 중 중복 클릭 방지
- 확장 설정 화면(⚙ 설정), Input Writer 채팅 보내기

## 라이선스

[LIBRA 라이선스 1.0](LICENSE.txt)을 따릅니다. 오픈소스 라이선스가 아닙니다.
공식 원문은 [LIBRA-License](https://github.com/rusinus12-droid/LIBRA-License) 저장소에 있습니다.

- 누구나 무료로 설치하고 이용할 수 있습니다.
- 원작자의 명시적 허가 없이 리버스 엔지니어링, 분석, 개조, 재배포를 할 수 없습니다. 숨긴 지시문을 드러내거나 AI에 넣어 분석시키는 것도 포함됩니다.
- 허가를 받은 사람은 허가 증거를 보관하고, 요구가 있으면 제시해야 합니다. 허가받은 결과물을 공개할 때에도 허가 사실과 그 증거를 밝혀야 합니다.
- 추가 허가: LibraLink SDK에 공개된 인터페이스로 독립 확장을 만들고, 그 확장에 SDK를 수정하지 않은 그대로 넣어 배포할 수 있습니다.
- 다른 사람이 만든 LIBRA용 서브 플러그인과 확장은 그 제작자의 저작물이며 이 라이선스가 적용되지 않습니다. 그 안에 그대로 들어 있는 SDK만 원작자의 것입니다.
- 허가는 [LIBRA-License 저장소의 이슈](https://github.com/rusinus12-droid/LIBRA-License/issues)로 요청합니다.
- 이 라이선스를 게시하기 전에 AGPL-3.0으로 배포된 버전의 사본은, 그 사본을 받은 사람에게 계속 AGPL-3.0이 적용됩니다.
