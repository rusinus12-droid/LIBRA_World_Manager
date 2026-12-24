# LIBRA Retired Extensions (`retire/`)

기능이 다른 확장(예: `Overseer`)으로 통합되거나 역할 중복으로 퇴역(`deprecated`)된 구버전 확장을 보관하는 디렉토리입니다.

| 파일 | 구 플러그인 ID | 퇴역 사유 / 대체 확장 |
| :--- | :--- | :--- |
| `libra_output_guard.js` | `libra.output.guard` | 핵심 `afterRequest` 무과금 후처리 5종(이름 조사·비밀 마크업·말줄임표·대사 메아리·띄어쓰기)이 `extensions/libra_ooc_assistant.js` (`Overseer 2.3.0+`)로 통합됨 |
| `libra_chat_journal.js` | `libra.chat.journal` | 장편 채팅 전체 스냅샷 누적 용량 및 번역 브릿지 표시 전환 시 `diverged` 충돌 이슈로 퇴역 처리됨 |
