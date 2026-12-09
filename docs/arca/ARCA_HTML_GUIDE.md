# 아카라이브용 HTML 작성 가이드

아카라이브(arca.live) 게시글 편집기의 소스 보기(`<>`)에 붙여넣을 HTML을 만드는 규칙입니다.
이 문서만 보고 바로 쓸 수 있도록, 규칙과 그대로 복사해 쓸 수 있는 코드 조각, 마지막 점검표를 함께 담았습니다.

- **실제 예시:** [libra_arca_post.html](libra_arca_post.html)이 이 가이드대로 만든 완성본입니다.
- **업로드 이미지 만드는 법:** [render.html](render.html)과 [render-images.ps1](render-images.ps1)을 참고하세요.

---

## 0. 한눈에 보는 핵심 규칙

1. **본문 조각만 출력합니다.** `<!DOCTYPE>`, `<html>`, `<head>`, `<body>`, `<title>`, `<meta>`, `<link>`는 쓰지 않습니다. 최상위는 바깥 상자 `<div>` 하나입니다.
2. **꾸밈은 전부 태그 안의 `style="..."`로 넣습니다.** `<style>` 블록, `class`, 선택자, `:hover` 같은 가상 클래스, `@media`, `@keyframes`는 모두 지워지거나 동작하지 않습니다.
3. **`<script>`, `<svg>`, `<input>`, `<button>`, `<form>`은 쓰지 않습니다.** 스크립트는 실행되지 않고, SVG는 지워지며, 입력 요소는 저장하면 글자만 남습니다.
4. **그림은 이미지 파일로 따로 만들고 아카에 직접 업로드합니다.** 본문 HTML에는 업로드할 자리를 표시하는 상자만 넣습니다.
5. **바깥 상자에 배경색을 직접 지정하고, 글자마다 색을 지정합니다.** 아카의 라이트·다크 모드 어느 쪽에서도 같게 보이게 하려는 것입니다.
6. **화면 폭 조건(`@media`)을 쓸 수 없으므로, 레이아웃은 스스로 줄바꿈되게 만듭니다.** `flex-wrap`과 `flex-basis`를 쓰고, 이 속성이 지워져도 세로로 쌓이도록 설계합니다.

---

## 1. 아카라이브 편집기가 하는 일

편집기는 Froala 기반이고, 본문은 `div.fr-view.article-content` 안에 그려집니다.
아래 표에서 **확인**은 실제 게시글이나 붙여넣기 결과로 확인한 것이고, **미확인**은 확인하지 못한 것입니다.

| 항목 | 결과 | 근거 |
|---|---|---|
| 인라인 `style` 속성 | 남음 | 확인. 실제 게시글에 `background-color`, `color`, `font-size`, `font-weight`, `line-height`, `font-family`, `text-align`, `display:table-cell`, `text-shadow`가 남아 있음 |
| `border`, `border-radius`, `padding`, `box-sizing`, `max-width`, `background-image:url(...)` | 남음 | 확인. 꾸밈 강좌 게시글의 예시 코드 |
| `<style>` 블록, `class`, 선택자, 가상 클래스 | 동작하지 않음 | 확인 |
| `@keyframes`, `animation` | 동작하지 않음 | 확인 |
| `<script>`, 인라인 이벤트(`onclick` 등) | 동작하지 않음 | 확인 |
| `<svg>` | 지워짐 | 확인. 붙여넣기 결과 그림이 사라짐 |
| `<input>`, 체크박스, 라디오, 범위 막대 | 저장하면 글자만 남음 | 확인 |
| `<head>`, `<title>` 안의 글자 | 본문 글자로 찍힘 | 확인. 전체 문서를 붙여넣으면 제목이 본문 맨 위에 나옴 |
| `-webkit-` 접두 속성 | 동작하지 않음 | 이용자 보고 |
| `background-color:transparent` | 다크 모드에서 검게 보임 | 이용자 보고 |
| 이미지 | 아카 서버(`ac.arca.live`)에 업로드한 것만 표시 | 확인. 게시글의 모든 이미지가 업로드 주소 |
| `iframe` | 동작한다는 보고가 있음 | 미확인. 쓰지 않습니다 |
| `display:flex`, `flex-wrap`, `gap` | 미확인 | 지워져도 깨지지 않게 대비책을 둡니다 (4장) |
| `linear-gradient`, `box-shadow`, `position`, `transform` | 미확인 | 꾸밈 효과로만 쓰고, 없어도 읽히게 만듭니다 |
| 내용 없는 빈 태그 (`<div></div>`, `<span></span>`) | 지워질 수 있음 | 미확인. Froala 기본 동작. 빈 태그로 장식하지 않습니다 |

---

## 2. 허용 태그와 금지 태그

**사용하는 태그:** `div`, `p`, `span`, `b`, `strong`, `i`, `em`, `a`, `br`, `pre`, `code`, `table`, `tr`, `td`, `th`, `ul`, `ol`, `li`, `hr`, `img`

**쓰지 않는 태그와 속성:**

| 쓰지 않는 것 | 이유 | 대신 쓸 것 |
|---|---|---|
| `<!DOCTYPE>`, `<html>`, `<head>`, `<body>`, `<title>`, `<meta>`, `<link>` | 글자가 본문에 새어 나옴 | 바깥 `<div>` 하나로 시작 |
| `<style>`, `class`, `id` 기반 CSS | 지워짐 | 모든 요소에 인라인 `style` |
| `<script>`, `onclick` 같은 이벤트 속성 | 실행 안 됨 | 정적 내용만 사용 |
| `<svg>`, `<canvas>` | 지워짐 / 실행 안 됨 | PNG 이미지로 만들어 업로드 |
| `<input>`, `<button>`, `<form>`, `<select>`, `<details>` | 동작 안 함 | 버튼은 `<a>`에 버튼 모양 스타일 |
| `<h1>`~`<h6>` | 아카 기본 스타일과 섞여 크기가 들쭉날쭉함 | `<p>`에 `font-size`·`font-weight` |
| 웹폰트 (`@import`, `<link>`) | 불러올 수 없음 | 시스템 글꼴 목록 (3장) |

---

## 3. 디자인 토큰

`style` 속성마다 값을 직접 적어야 하므로, 시작하기 전에 색과 크기를 정해 두고 같은 값을 반복해서 씁니다.
아래는 예시 완성본에 쓴 어두운 테마("Midnight Archive")입니다. 다른 글은 표의 값만 바꿔 씁니다.

### 색

| 역할 | 값 | 쓰는 곳 |
|---|---|---|
| 바탕 | `#0a0c11` | 바깥 상자 |
| 카드 면 | `#11141b` | 카드, 단계 상자 |
| 카드 면 (진하게) | `#161a23` | 알약 배지, 표 머리 |
| 강조 카드 면 | `#14110f` | 주요 기능 카드 |
| 선 | `#232836` / `#2e3545` | 카드 테두리 / 구분선 |
| 본문 글자 | `#e8eaf0` | 제목, 굵은 글자 |
| 보조 글자 | `#a3abbb` | 설명 문단 |
| 흐린 글자 | `#8a93a7` | 버전, 주석 (12.5px 이상에서만) |
| 강조색 (금색) | `#d9b26a` / 밝게 `#f0d397` | 버튼, 섹션 제목, 글머리 기호 |
| 버튼 글자 | `#1b1408` | 금색 버튼 위 글자 |
| 정보색 (파랑) | `#86a3ff` | 링크, 정보 배지 |
| 포인트 (적갈색) | `#a82b33` | 주요 카드의 왼쪽 띠 |

**대비 규칙:** 어두운 바탕에는 밝은 글자만 씁니다. 흐린 글자(`#8a93a7`)는 12.5px 이상에서만 씁니다.
**밝은 테마로 바꿀 때:** 바탕 `#ffffff`, 카드 `#f6f7f9`, 선 `#e3e6ec`, 본문 `#14161b`, 보조 `#4a5263`처럼 역할별로 통째로 바꿉니다.

### 글꼴

```text
본문: font-family:'Pretendard Variable',Pretendard,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;
제목: font-family:'Noto Serif KR','Nanum Myeongjo',AppleMyungjo,Batang,serif;
코드: font-family:Consolas,'D2Coding',Menlo,monospace;
```

웹폰트를 불러올 수 없으므로, 보는 사람 기기에 깔린 글꼴로 표시됩니다. 목록 끝에는 반드시 `sans-serif`나 `serif`를 둡니다.

### 크기

| 용도 | 크기 |
|---|---|
| 표지 제목 | 30~32px, `line-height:1.25` |
| 섹션 제목 | 22~24px, `line-height:1.35` |
| 카드 제목 | 16.5~20px, 굵게 |
| 본문 | 15~16px, `line-height:1.7~1.75` |
| 배지, 주석 | 12.5~13.5px (12.5px 미만 금지) |

---

## 4. 레이아웃 규칙

### 4.1 화면 폭 가정

- **휴대폰:** 본문 폭이 약 300~360px입니다.
- **PC:** 본문 폭이 약 700~900px입니다.

`@media`가 없으므로 한 벌의 코드가 두 폭 모두에서 자연스럽게 보여야 합니다.

### 4.2 고정 폭 금지

- `width:600px` 같은 고정 폭은 휴대폰에서 가로 스크롤을 만듭니다.
- 상자는 `max-width:100%; box-sizing:border-box;`로 둡니다.
- 긴 주소나 코드에는 `word-break:break-all;`을 넣습니다.

### 4.3 여러 열 카드는 flex 줄바꿈

부모와 자식에 아래 스타일을 넣으면, PC에서는 여러 열로, 휴대폰에서는 한 열로 바뀝니다.

```html
<div style="display:flex;flex-wrap:wrap;gap:0 12px;">
  <div style="flex:1 1 260px;min-width:0;box-sizing:border-box;margin:0 0 12px;...">카드</div>
  <div style="flex:1 1 260px;min-width:0;box-sizing:border-box;margin:0 0 12px;...">카드</div>
</div>
```

- **세로 간격은 `gap`이 아니라 자식의 `margin:0 0 12px`로 줍니다.** `display:flex`가 지워져도 카드가 12px 간격으로 세로로 쌓입니다.
- **가로 간격만 `gap:0 12px`로 줍니다.** 이 값이 지워지면 카드 사이가 붙을 뿐 깨지지는 않습니다.
- **`flex:1 1 Npx`의 N은 한 카드의 최소 폭입니다.** 한 줄에 들어가는 개수는 `(본문 폭 + 12) ÷ (N + 12)`의 정수 부분입니다.

### 4.4 개수에 맞는 N 고르기

마지막 줄에 카드 하나만 남으면 그 카드가 줄 전체로 늘어나 어색해집니다. 개수에 맞춰 N을 고릅니다.

| 카드 수 | 방법 | PC 결과 | 휴대폰 결과 |
|---|---|---|---|
| 2 | `flex:1 1 260px` | 2열 | 1열 |
| 3 | `flex:1 1 220px` | 3열 | 1열 |
| 4 | 2개씩 **flex 줄 두 개로 나누고** `flex:1 1 240px` | 2×2 | 1열 |
| 6 | `flex:1 1 260px` | 2열×3 또는 3열×2 | 1열 |
| 홀수 (5, 7) | `flex:1 1 260px` | 마지막 카드가 줄 전체로 늘어남 (허용) | 1열 |

4개를 한 flex 줄에 넣으면 PC 폭에 따라 3+1로 나뉩니다. 그래서 2개씩 나눈 두 줄로 만듭니다.

### 4.5 간격과 리듬

- **섹션 사이:** 섹션 제목의 `margin-top`을 44px로 둡니다.
- **카드 안쪽 여백:** 16~20px입니다.
- **문단 간격:** 문단은 `margin:0 0 Npx`로 직접 정합니다. 빈 문단(`<p><br></p>`)으로 간격을 만들지 않습니다.
- **카드 모서리:** 12~16px이고, 배지는 `999px`로 완전히 둥글게 합니다.

---

## 5. 컴포넌트 코드 조각

아래 조각은 그대로 복사해 쓸 수 있습니다. `...` 자리만 내용으로 바꿉니다.
모든 조각은 [libra_arca_post.html](libra_arca_post.html)에서 PC 폭(860px)과 휴대폰 폭(380px)으로 확인한 것입니다.

### 5.1 바깥 상자 (모든 글의 시작과 끝)

```html
<div style="box-sizing:border-box;max-width:100%;margin:0 auto;padding:28px 20px;border-radius:18px;border:1px solid #2a2f3c;background-color:#0a0c11;color:#e8eaf0;font-family:'Pretendard Variable',Pretendard,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;font-size:16px;line-height:1.75;word-break:keep-all;overflow-wrap:break-word;">
  ... 모든 내용 ...
</div>
```

`word-break:keep-all`은 한국어를 단어 단위로 줄바꿈합니다. `overflow-wrap:break-word`는 긴 영단어가 상자 밖으로 넘치는 것을 막습니다.

### 5.2 표지 (작은 머리글 + 큰 제목 + 소개 문단)

```html
<p style="margin:0 0 14px;font-family:'Noto Serif KR','Nanum Myeongjo',AppleMyungjo,Batang,serif;font-size:15px;font-weight:700;letter-spacing:0.08em;color:#d9b26a;">⚖ 제품 이름</p>
<p style="margin:0 0 16px;font-family:'Noto Serif KR','Nanum Myeongjo',AppleMyungjo,Batang,serif;font-size:32px;font-weight:700;line-height:1.25;letter-spacing:-0.02em;color:#e8eaf0;">첫 줄 제목<br><span style="color:#f0d397;">둘째 줄 강조</span></p>
<p style="margin:0 0 18px;font-size:16px;color:#b4bccb;">무엇이고 왜 좋은지 두세 문장. <b style="color:#e8eaf0;">핵심어</b>는 굵게.</p>
```

### 5.3 섹션 제목과 부제

```html
<p style="margin:44px 0 6px;font-family:'Noto Serif KR','Nanum Myeongjo',AppleMyungjo,Batang,serif;font-size:24px;font-weight:700;line-height:1.35;letter-spacing:-0.02em;color:#f0d397;">섹션 제목</p>
<p style="margin:0 0 18px;font-size:15px;color:#a3abbb;">이 섹션이 말하는 것을 한두 문장으로.</p>
```

### 5.4 알약 배지 (버전, 숫자, 태그)

```html
<p style="margin:0 0 20px;"><span style="display:inline-block;margin:0 6px 6px 0;padding:2px 11px;border-radius:999px;border:1px solid #3b4356;background-color:#161a23;font-size:13px;color:#b4bccb;">이름 <b style="color:#f0d397;">값</b></span><span style="display:inline-block;margin:0 6px 6px 0;padding:2px 11px;border-radius:999px;border:1px solid #3b4356;background-color:#161a23;font-size:13px;color:#b4bccb;">이름 <b style="color:#f0d397;">값</b></span></p>
```

배지 사이의 간격은 `margin:0 6px 6px 0`으로 줍니다. 줄이 바뀌어도 위아래가 붙지 않습니다.

### 5.5 버튼 모양 링크

```html
<p style="margin:0 0 8px;"><a href="https://..." style="display:inline-block;padding:11px 22px;border-radius:12px;background-color:#d9b26a;color:#1b1408;font-size:15px;font-weight:700;text-decoration:none;">버튼 문구 ›</a></p>
```

### 5.6 카드 묶음 (4.3의 규칙 적용)

```html
<div style="display:flex;flex-wrap:wrap;gap:0 12px;">
<div style="flex:1 1 260px;min-width:0;box-sizing:border-box;margin:0 0 12px;padding:16px 18px;border-radius:14px;border:1px solid #232836;background-color:#11141b;"><p style="margin:0 0 6px;font-size:16.5px;font-weight:700;color:#e8eaf0;">카드 제목</p><p style="margin:0 0 10px;font-size:14.5px;color:#a3abbb;">카드 설명 한두 문장.</p><p style="margin:0;font-size:12.5px;color:#8a93a7;">v1.0.0　<span style="padding:1px 8px;border-radius:999px;border:1px solid #8a6d3b;color:#f0d397;">상태</span></p></div>
<div style="...같은 카드...">...</div>
</div>
```

### 5.7 주요 기능 카드 (왼쪽 띠 + 글머리 목록)

```html
<div style="margin:0 0 16px;padding:20px 18px;border-radius:16px;border:1px solid #232836;border-left:3px solid #a82b33;background-color:#14110f;">
<p style="margin:0 0 2px;font-size:20px;font-weight:700;color:#e8eaf0;">기능 이름 <span style="font-size:13px;font-weight:400;color:#8a93a7;">버전</span></p>
<p style="margin:0 0 12px;font-size:15.5px;color:#b4bccb;">한 문단 요약.</p>
<p style="margin:0 0 6px;font-size:15px;color:#a3abbb;"><span style="color:#d9b26a;">◆</span> <b style="color:#e8eaf0;">항목 이름</b>: 설명.</p>
<p style="margin:0;font-size:15px;color:#a3abbb;"><span style="color:#d9b26a;">◆</span> <b style="color:#e8eaf0;">마지막 항목</b>: 설명.</p>
</div>
```

**글머리 목록은 `<ul>` 대신 `<p>` + 기호로 만듭니다.** `<ul>`의 들여쓰기와 점 모양은 아카 기본 스타일을 따라가서 조절하기 어렵습니다. 마지막 항목만 `margin:0`입니다.

### 5.8 순서가 있는 단계

```html
<div style="padding:6px 18px;border-radius:14px;border:1px solid #232836;background-color:#11141b;">
<p style="margin:0;padding:12px 0;border-bottom:1px solid #232836;font-size:15px;color:#a3abbb;"><span style="display:inline-block;width:26px;height:26px;margin-right:8px;border-radius:50%;border:1px solid #d9b26a;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#f0d397;">1</span><b style="color:#e8eaf0;">단계 이름</b>: 설명.</p>
<p style="margin:0;padding:12px 0;font-size:15px;color:#a3abbb;"><span style="display:inline-block;width:26px;height:26px;margin-right:8px;border-radius:50%;border:1px solid #d9b26a;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#f0d397;">2</span><b style="color:#e8eaf0;">마지막 단계</b>: 설명.</p>
</div>
```

마지막 단계에는 `border-bottom`을 넣지 않습니다.

### 5.9 쌓인 막대 도식 (순서나 계층을 보여 줄 때)

```html
<div style="padding:14px;border-radius:14px;border:1px solid #232836;background-color:#0d1016;">
<p style="margin:0 0 8px;padding:10px 14px;border-radius:10px;border:1px solid #232836;background-color:#161a23;font-size:14.5px;color:#a3abbb;"><b style="color:#8a93a7;">이름</b>　설명</p>
<p style="margin:0 0 8px;padding:10px 14px;border-radius:10px;border:1px solid #8a6d3b;background-color:#231c12;font-size:14.5px;color:#e8eaf0;"><b style="color:#f0d397;">강조</b>　금색으로 강조한 줄</p>
<p style="margin:0;padding:10px 14px;border-radius:10px;border:1px dashed #2e3545;background-color:#0d1016;font-size:14.5px;color:#a3abbb;"><b style="color:#8a93a7;">이름</b>　점선은 '그 밖의 것'</p>
</div>
```

이름과 설명 사이는 전각 공백(`　`)으로 띄웁니다. 일반 공백 여러 개는 하나로 합쳐집니다.

### 5.10 코드 블록

```html
<pre style="margin:0 0 12px;padding:14px 16px;border-radius:12px;border:1px solid #2e3545;background-color:#07090d;color:#cfd5e2;font-family:Consolas,'D2Coding',Menlo,monospace;font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-all;">코드 (&lt; &gt; &amp; 는 반드시 바꿔 씀)</pre>
```

`white-space:pre-wrap`은 휴대폰에서 긴 줄을 접어 가로 스크롤을 없앱니다. 색 강조(구문 강조)는 넣지 않습니다.

### 5.11 이미지 자리 표시

```html
<p style="margin:22px 0;padding:22px 16px;border:2px dashed #c3974a;border-radius:14px;background-color:#17120f;color:#f0d397;text-align:center;font-size:14px;line-height:1.6;">이미지 ① <b>01_파일이름.png</b><br><span style="color:#a3abbb;">이 상자를 지우고 그 자리에 이미지를 올려 주세요</span></p>
```

### 5.12 마무리 상자와 바닥글

```html
<div style="margin:44px 0 0;padding:28px 18px;border-radius:16px;border:1px solid #8a6d3b;background-color:#17120f;text-align:center;">
<p style="margin:0 0 8px;font-family:'Noto Serif KR','Nanum Myeongjo',AppleMyungjo,Batang,serif;font-size:24px;font-weight:700;line-height:1.35;color:#f0d397;">마무리 한 문장</p>
<p style="margin:0 0 18px;font-size:15px;color:#b4bccb;">다음에 할 일 한 문장.</p>
<p style="margin:0;"><a href="https://..." style="display:inline-block;padding:11px 22px;border-radius:12px;background-color:#d9b26a;color:#1b1408;font-size:15px;font-weight:700;text-decoration:none;">버튼 문구 ›</a></p>
</div>
<p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#8a93a7;">버전, 라이선스, 출처 같은 작은 글씨.</p>
```

### 5.13 표 (수치 비교가 꼭 필요할 때만)

```html
<table style="width:100%;border-collapse:collapse;font-size:14px;">
<tr><td style="padding:8px 10px;border-bottom:1px solid #2e3545;background-color:#161a23;color:#8a93a7;font-weight:700;">항목</td><td style="padding:8px 10px;border-bottom:1px solid #2e3545;background-color:#161a23;color:#8a93a7;font-weight:700;text-align:right;">값</td></tr>
<tr><td style="padding:8px 10px;border-bottom:1px solid #232836;color:#e8eaf0;">이름</td><td style="padding:8px 10px;border-bottom:1px solid #232836;color:#e8eaf0;text-align:right;white-space:nowrap;">123</td></tr>
</table>
```

- 표는 휴대폰 폭에서 줄어들기만 하고 줄바꿈되지 않습니다. 그래서 **3열 이하**의 짧은 값만 넣습니다.
- 셀마다 `color`와 `background-color`를 직접 지정합니다.
- 숫자 열은 오른쪽 정렬합니다.

---

## 6. 이미지 다루기

HTML로 그릴 수 없는 그림(도식, 일러스트, 앱 화면 예시)은 PNG로 만들어 업로드합니다.

### 6.1 이미지 규격

| 항목 | 기준 |
|---|---|
| 형식 | PNG (사진은 JPG) |
| 폭 | 설계 폭 760~1000px을 2배로 저장 (1520~2000px) |
| 그림 속 글자 | 설계 폭 기준 18px 이상 (휴대폰에서 1/3 크기로 줄어듦) |
| 바탕 | 본문 바깥 상자와 같은 색 |
| 파일 이름 | `01_이름.png`처럼 본문에 놓이는 순서대로 번호 |

### 6.2 만드는 방법

1. 이미지용 HTML을 따로 만듭니다. 여기서는 `<style>`, SVG, 웹폰트를 마음껏 써도 됩니다.
   - 예: [render.html](render.html). 패널마다 `id`를 주고, `#패널이름`일 때만 보이게 합니다 (`.p{display:none}.p:target{display:block}`).
2. 헤드리스 브라우저로 캡처합니다. Windows의 Edge 예시:
   ```powershell
   & "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=1000,520 --virtual-time-budget=10000 "--screenshot=C:\out\01_archive.png" "file:///C:/path/render.html#archive"
   ```
3. 높이가 내용에 따라 달라지는 이미지는 창을 넉넉히 잡고, 아래쪽 빈 바탕을 잘라 냅니다. [render-images.ps1](render-images.ps1)이 이 과정을 자동으로 합니다.

### 6.3 본문에 넣는 방법

1. 본문 HTML에는 5.11의 자리 표시 상자만 넣습니다.
2. 글쓴이가 편집 화면에서 상자를 지우고, 그 자리에 이미지 버튼으로 업로드합니다.

**이미지 안에만 있는 정보를 만들지 않습니다.** 이미지를 올리지 않아도 글이 읽히도록, 그림 속 핵심 내용은 본문에도 글로 씁니다.

---

## 7. 글쓰기 규칙

- **첫 화면에 답을 둡니다.** 표지에서 "무엇이고, 누구에게, 왜 좋은지"를 세 문장 안에 말합니다.
- **섹션 제목은 요점을 말합니다.** "기능 소개"보다 "필요한 것만 꽂아 쓰는 일곱 가지 확장"이 낫습니다.
- **실제 기능만 씁니다.** 코드·README·변경 기록에서 확인한 사실만 쓰고, 측정하지 않은 수치나 후기는 지어내지 않습니다.
- **예시 내용은 한 번 밝힙니다.** 화면 예시에 지어낸 인물이나 장면을 썼다면 "화면 이미지는 예시입니다" 한 줄을 넣습니다.
- **같은 사실을 두 번 쓰지 않습니다.** 배지에 쓴 숫자를 본문에서 다시 강조하지 않습니다.
- **이모지는 아이콘 대용으로만 씁니다.** 카드 제목 앞에 하나 정도입니다. 기기마다 모양이 다르다는 점을 감안합니다.
- **특수문자를 바꿔 씁니다.** 본문과 코드의 `<`, `>`, `&`는 각각 `&lt;`, `&gt;`, `&amp;`로 씁니다. 그대로 두면 태그로 읽혀 사라집니다.

---

## 8. 출력 형식 (AI가 결과를 낼 때)

1. **본문 HTML을 코드 블록 하나로 냅니다.** 바깥 `<div>`로 시작해서 `</div>`로 끝납니다.
2. **이미지 목록을 냅니다.** 이미지가 있다면 파일 이름, 들어갈 위치, 그림 내용을 표로 정리합니다.
3. **붙여넣는 방법을 안내합니다.** 아래 두 줄이면 충분합니다.
   - 아카 글쓰기 → `<>` 버튼으로 소스 보기 → 붙여넣기
   - 일반 편집 화면에서 점선 상자를 지우고 그 자리에 이미지를 업로드

---

## 9. 점검표

결과를 내기 전에 하나씩 확인합니다.

- [ ] 첫 글자가 `<div style=`이고, 마지막이 `</div>`이다.
- [ ] `<html>`, `<head>`, `<body>`, `<title>`, `<meta>`, `<link>`, `<style>`, `<script>`, `<svg>`, `<input>`, `<button>`이 없다.
- [ ] `class=` 속성이 없다.
- [ ] 바깥 상자에 `background-color`가 있고, `transparent`를 쓴 곳이 없다.
- [ ] 글자가 있는 모든 `p`, `span`, `b`, `a`, `td`에 `color`가 있다.
- [ ] 300px보다 넓은 고정 `width`가 없다. 표는 `width:100%`이다.
- [ ] flex 카드의 자식에 `min-width:0; box-sizing:border-box; margin:0 0 12px`가 있다.
- [ ] 카드 수에 맞는 `flex-basis`를 골랐다 (4.4). 4개는 두 줄로 나눴다.
- [ ] 12.5px보다 작은 글자가 없다.
- [ ] 빈 태그로 만든 장식(빈 `div`, 빈 `span`)이 없다.
- [ ] 텍스트 속 `<`, `>`, `&`를 바꿔 썼다.
- [ ] 이미지 자리마다 파일 이름이 적혀 있고, 이미지 목록과 일치한다.
- [ ] 이미지를 빼도 글만으로 내용이 전달된다.
- [ ] 모든 사실을 원본 자료에서 확인했다.

---

## 10. 미리 확인하는 방법

아카에 올리기 전에 브라우저에서 확인합니다.

1. 본문 조각을 `.html` 파일로 저장해 브라우저로 엽니다.
2. 개발자 도구 콘솔에서 휴대폰 화면 기준을 맞춥니다. 조각에는 viewport 설정이 없기 때문입니다.
   ```js
   const m = document.createElement('meta'); m.name = 'viewport'; m.content = 'width=device-width, initial-scale=1'; document.head.appendChild(m);
   ```
3. 화면 폭 380px과 860px에서 봅니다. `document.documentElement.scrollWidth`가 화면 폭보다 크면 가로로 넘치는 요소가 있는 것입니다.
4. flex가 지워졌을 때도 봅니다. 콘솔에서 아래를 실행해 카드가 세로로 깔끔하게 쌓이는지 확인합니다.
   ```js
   document.querySelectorAll('[style*="display:flex"]').forEach(e => e.style.display = 'block');
   ```
5. 밝은 바탕에서도 봅니다. `document.body.style.background = '#fff'`로 아카 라이트 모드에서 바깥 상자가 어떻게 보이는지 확인합니다.

---

## 11. 자주 하는 실수

| 실수 | 결과 | 고치는 법 |
|---|---|---|
| 전체 HTML 문서를 붙여넣음 | `<title>` 글자가 본문 맨 위에 찍히고 `<style>`이 사라져 꾸밈이 전부 없어짐 | 바깥 `<div>` 조각만 붙여넣기 |
| `class`와 `<style>`로 꾸밈 | 꾸밈이 전부 사라짐 | 모든 요소에 인라인 `style` |
| SVG로 그림을 그림 | 그림이 사라짐 | PNG로 만들어 업로드 |
| `@media`로 휴대폰 대응 | 동작 안 함 | `flex-wrap` + `flex-basis` |
| 바깥 상자 배경을 비워 둠 | 라이트·다크 모드에서 모양이 달라짐 | 바깥 상자에 배경색 지정 |
| `<h2>`로 섹션 제목 | 아카 기본 제목 스타일과 섞임 | `<p>`에 크기·굵기·색 지정 |
| 빈 `<p><br></p>`로 간격 | 편집할 때마다 간격이 달라짐 | `margin`으로 간격 |
| 4개 카드를 한 줄 flex에 넣음 | PC에서 3+1로 어색하게 나뉨 | 2개씩 두 줄로 나누기 |
| 그림 속 글자를 14px로 만듦 | 휴대폰에서 읽을 수 없음 | 설계 폭 기준 18px 이상 |

---

## 부록. 최소 템플릿

이 틀에서 시작해 5장의 조각을 끼워 넣습니다.

```html
<div style="box-sizing:border-box;max-width:100%;margin:0 auto;padding:28px 20px;border-radius:18px;border:1px solid #2a2f3c;background-color:#0a0c11;color:#e8eaf0;font-family:'Pretendard Variable',Pretendard,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;font-size:16px;line-height:1.75;word-break:keep-all;overflow-wrap:break-word;">

<p style="margin:0 0 16px;font-family:'Noto Serif KR','Nanum Myeongjo',AppleMyungjo,Batang,serif;font-size:32px;font-weight:700;line-height:1.25;letter-spacing:-0.02em;color:#e8eaf0;">제목</p>
<p style="margin:0 0 18px;font-size:16px;color:#b4bccb;">소개 문단.</p>

<p style="margin:44px 0 6px;font-family:'Noto Serif KR','Nanum Myeongjo',AppleMyungjo,Batang,serif;font-size:24px;font-weight:700;line-height:1.35;letter-spacing:-0.02em;color:#f0d397;">첫 섹션</p>
<p style="margin:0 0 18px;font-size:15px;color:#a3abbb;">섹션 설명.</p>

<div style="display:flex;flex-wrap:wrap;gap:0 12px;">
<div style="flex:1 1 260px;min-width:0;box-sizing:border-box;margin:0 0 12px;padding:16px 18px;border-radius:14px;border:1px solid #232836;background-color:#11141b;"><p style="margin:0 0 6px;font-size:16.5px;font-weight:700;color:#e8eaf0;">카드 1</p><p style="margin:0;font-size:14.5px;color:#a3abbb;">설명.</p></div>
<div style="flex:1 1 260px;min-width:0;box-sizing:border-box;margin:0 0 12px;padding:16px 18px;border-radius:14px;border:1px solid #232836;background-color:#11141b;"><p style="margin:0 0 6px;font-size:16.5px;font-weight:700;color:#e8eaf0;">카드 2</p><p style="margin:0;font-size:14.5px;color:#a3abbb;">설명.</p></div>
</div>

<p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#8a93a7;">출처와 버전.</p>

</div>
```

---

### 참고한 자료

- [아카라이브 소스코드 편집기가 알아먹는 것들 - CYOA 채널](https://arca.live/b/cyoa/67901677)
- [html 관련정리글 초안 - 작업용 채널](https://arca.live/b/qmffntmzmfls/106064155)
- 이 저장소의 예시 완성본과 붙여넣기 결과 (2026-12-09)
