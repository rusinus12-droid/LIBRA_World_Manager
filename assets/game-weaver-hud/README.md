# Game Weaver HUD body assets

`extensions/libra_game_weaver.js`에 base64로 인라인되는 400×600 그레이스케일 WebP입니다.
Game Weaver는 단일 `.js` 플러그인으로 배포되므로 런타임에 외부 파일을 읽지 않습니다.
이 폴더를 수정한 뒤 아래 명령으로 확장의 상수 블록을 다시 심습니다.

```sh
node tools/embed-game-weaver-hud.cjs
```

## 구성

| tier | 파일 | 사용 조건 |
|---|---|---|
| clothed | `clothed-01.webp` … `clothed-12.webp` | 겉옷 상·하의 모두 `on` |
| partial | `partial-01.webp` … `partial-10.webp` | 들춤·반쯤·오픈 등 일부만 벗은 상태 |
| underwear | `underwear.webp` | 겉옷 모두 `off`, 속옷 착용 |
| nude | `nude.webp` | 네 레이어 모두 `off` |

같은 tier 안에서는 `session.seed`로 변형을 고릅니다(옷 종류와는 무관).

## 생성 규칙

원본 832×1248 PNG를 다음 순서로 변환했습니다.

1. Lanczos로 400×600 리사이즈
2. 그레이스케일 변환 — 다크 모드의 `filter: invert(1)`에서 청바지 등이 색 반전되지 않도록
3. 화이트 포인트 보정 — 좌우 여백의 10퍼센타일 밝기를 255로 매핑해 HUD 흰 프레임과 배경을 일치
4. WebP quality 90

`manifest.json`에 파일별 원본 경로·단계·화이트 포인트·바이트가 기록되어 있습니다.
