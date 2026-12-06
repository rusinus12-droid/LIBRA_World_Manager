# LIBRA_World_Manager

RisuAI `@api 3.0`용 모듈형 장기 기억·서사·인물·세계관·채팅 판독 확장 플랫폼입니다.

## 아키텍처 구성

- **본체 커널**: [LIBRA World Manager v4 Narrative Core X patch.js](LIBRA%20World%20Manager%20v4%20Narrative%20Core%20X%20patch.js)
  - DB-Direct Sync 장기기억 엔진 (`LibraDbMemoryEngine`, `DbSyncCatchupOrchestrator`)
  - 결정론적 연속성 상태 엔진 (`LibraContinuityStateEngine` v2)
  - 28개 프로바이더 통합 AI 연결 레이어 (`LIBRA.AIConnection`)
  - 권한·스코프 저장소·2계층 프롬프트·UI 슬롯 확장 커널 (`LIBRA_ExtensionKernel` v2)
- **코어 및 도메인 서브 플러그인** (`sub plugin/`):
  - `LIBRA_SubPlugin - Libra Story Author core.js`: 서사 추적·스토리 작가·감독·스토리 원장
  - `LIBRA_SubPlugin - Libra Entity core.js`: 인물 인식·엔티티·관계·캐릭터 상태 추적
  - `LIBRA_SubPlugin - Libra World core.js`: 계층적 세계관 그래프·상태 추적·동역학
  - `LIBRA_SubPlugin - Libra Gradia Reader.js`: GRADIA 「이 채팅 판독」 기반 6대 도메인 결정론적 판독기
  - `LIBRA_Extension_Template.js`: 신규 v2 확장 개발용 SDK 보일러플레이트 템플릿

## 검증

```powershell
node tests/verify_libra_v4.cjs
```
