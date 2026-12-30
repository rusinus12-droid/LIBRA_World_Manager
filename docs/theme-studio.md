# LIBRA Theme Studio 1.5.0

Theme Studio는 RisuAI 채팅 화면의 테마·한국어 가독성·스텔스·스크롤 보호를 한곳에서 관리하는 LIBRA 확장입니다. 1.5.0은 기존 프리셋 중심 UI에 **내 테마 라이브러리, 격리 미리보기, 전체 토큰 편집, 공유 코드, CSS·셀렉터 진단**을 더했습니다.

## 탭 구성

| 탭 | 역할 |
|---|---|
| 🎨 테마 프리셋 | 내장 프리셋 10종. Gemini/Claude/ChatGPT 공홈 스타일, EPUB 세피아/다크, 글래스·사쿠라·포레스트·AMOLED |
| 🗂️ 내 테마 | 현재 테마 저장, 테마 전환, 복제·삭제, JSON/공유 코드, sandbox 미리보기 |
| 🎛️ 레이아웃 · 글꼴 | 타이포그래피, 말풍선, 색상 토큰, 대비 검사, 커스텀 CSS |
| 🕶️ 스텔스 · 편의 | 스텔스, 스크롤 보호, 최신 턴 이동, 북마크, 화면 진단, 설정 백업 |

## 내 테마 라이브러리

- 현재 테마(색·글꼴·말풍선·커스텀 CSS)를 이름으로 저장합니다.
- 레이아웃·스텔스·읽기(책) 설정은 테마 문서에 포함되지 않으므로, 테마를 바꿔도 해당 설정은 유지됩니다.
- **테마 적용 시 내 읽기 설정 유지**를 켜면 글꼴·글자 크기·줄 간격·문단·본문 너비는 현재 값을 유지하고 색·말풍선·분위기만 바꿉니다.
- 같은 이름으로 다시 저장하면 활성 테마를 업데이트하고, 새 이름이면 새 테마를 만듭니다.
- 저장된 테마는 **적용 / 현재 설정으로 업데이트 / 복제 / JSON / 공유 코드 / 삭제**를 지원합니다.
- 활성 테마를 적용한 뒤 설정을 바꾸면 라이브러리 탭에 `수정됨`으로 표시됩니다.
- 라이브러리는 `libra_theme_studio_library_v1` 키에 별도로 저장됩니다. 기존 `libra_theme_studio_v1` 설정은 그대로 유지됩니다.

### 공유 코드

- `LTB1:`로 시작하는 압축 코드입니다.
- 테마 이름과 테마 문서를 base64로 담습니다.
- 받는 사람은 `가져오기 · 내보내기`에 붙여 넣고 **가져와서 적용**을 누르면 됩니다.
- JSON 형식(`schema: "libra-theme"`)도 같은 곳에서 가져올 수 있습니다.

### JSON 파일

- **JSON 파일 선택**으로 `.json`/`.libra-theme.json` 파일을 가져와 바로 적용합니다.
- 저장된 테마의 **JSON 파일** 버튼 또는 **현재 테마 파일로 저장**으로 `.libra-theme.json` 파일을 내려받습니다.
- 파일 저장이 막히는 환경에서는 같은 JSON을 아래 결과 상자에 표시하므로 복사해 붙여넣을 수 있습니다.
- 파일 선택이 막히는 환경에서는 **붙여넣기 가져오기**에 JSON 또는 공유 코드를 붙여넣으면 됩니다.
- 붙여넣기 초안은 탭을 오가도 유지됩니다.

## 격리 미리보기

- 실제 채팅 DOM을 건드리지 않는 sandbox iframe에서 현재 테마를 미리 봅니다.
- PC/모바일 폭을 전환할 수 있습니다.
- 커스텀 CSS는 미리보기 iframe 안에서만 적용됩니다. `.default-chat-screen`처럼 실제 호스트에만 있는 셀렉터는 미리보기에 재현되지 않으므로 최종 확인은 live peek를 사용합니다.
- 실제 화면 확인은 기존 **live peek**를 그대로 사용합니다. 슬라이더를 잡으면 스튜디오가 투명해지고 채팅 화면이 바로 갱신됩니다.

## 테마 토큰

프리셋 위에 덮어쓸 수 있는 색상 토큰입니다. 비워 두면 현재 프리셋의 색을 사용합니다.

- 배경 `bgColor`
- 패널·카드 `panelColor`
- 테두리 `borderColor`
- 본문 글자 `textColor`
- 보조 글자 `subColor`
- 내 말풍선 `userBubbleColor`
- 입력창 배경 `inputBgColor`
- 입력창 테두리 `inputBorderColor`
- 구분선 `dividerColor`
- 카드 표면 투명도 `surfaceAlpha`

`프리셋 토큰으로 초기화`를 누르면 모든 토큰 덮어쓰기를 지우고 프리셋 색으로 돌아갑니다.

## 가독성 대비

- 본문/배경, 보조 글자/배경, 내 말풍선 글자/배경의 WCAG 대비를 계산합니다.
- 4.5:1 이상은 `AA`, 3:1 이상은 `AA Large`, 그 아래는 `낮음`으로 표시합니다.
- 색상 형식이 rgba인 경우 배경 위에 합성해 계산합니다.

## CSS · 화면 진단

- 커스텀 CSS의 괄호·따옴표 닫힘을 검사합니다.
- `@import`, `url()`, 50,000자 초과는 경고합니다.
- 오류가 있으면 **커스텀 CSS 적용** 버튼이 저장을 막습니다.
- `지금 화면 셀렉터 진단`은 채팅 화면, 메시지, 본문, 입력창, 사이드바, 아바타, Aurora 말풍선 셀렉터가 실제로 몇 개 잡히는지 보여 줍니다. RisuAI 업데이트 후 테마가 안 먹을 때 사용합니다.

## 공개 API

`LIBRA_ThemeStudioAPI`에서 다음을 사용할 수 있습니다.

- `getThemeLibrary()`, `listThemes()`
- `saveCurrentTheme(name)`, `updateThemeFromCurrent(id)`
- `applyThemeById(id)`, `deleteThemeById(id)`, `duplicateThemeById(id)`
- `exportThemeById(id)`, `shareThemeById(id)`, `parseThemeShare(text)`, `importThemeText(text)`
- `getPreviewHtml()`, `getPreviewDevice()`, `setPreviewDevice(device)`
- `lintCss(css)`, `getContrastRows()`, `probeSelectors()`
- 기존 `getConfig`, `updateConfig`, `setPreset`, `buildCSS`, `openBookReader` 등

## 현재 범위와 다음 단계

1.5.0은 **전역 테마 라이브러리**입니다. 채팅별·캐릭터별 자동 전환은 아직 지원하지 않습니다. RisuAI DOM 셀렉터에 의존하며 PocketRisu/RisuBard 전용 어댑터도 아직 없습니다. HTML 메시지 템플릿·전체 화면 스킨·RisuAI 커스텀 CSS DB 저장은 다음 단계 후보입니다.

권장 다음 단계:

1. 채팅별/캐릭터별 테마 기억
2. PocketRisu/RisuBard 셀렉터 어댑터와 드리프트 감지
3. 가이드형 테마 빌더 + AI 테마 보조
4. RisuAI 커스텀 CSS 저장과 백업/되돌리기
5. 메시지 HTML 템플릿과 LIBRA 데이터 연동 스킨
