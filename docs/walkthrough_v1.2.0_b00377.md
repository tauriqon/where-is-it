# Walkthrough — `v1.2.0-b00377`

## 개요
- **버전**: `v1.2.0-b00377`
- **목적**: 1페이지 웰컴 화면(`WelcomeModal`)의 스토리텔링 순서 개선(개발자 진정성 메시지를 핵심 기능 카드 위로 이동), 한글 단어 단위 줄바꿈(`word-break: keep-all`) 적용, 4개 기능 카드 테두리 통일

## 수정 내역
1. **`src/components/WelcomeModal.tsx`**
   - 개발자 진정성 메시지 박스를 4개 핵심 기능 카드 상단으로 이동하여 `헤드라인 → 개발자 진심(Why) → 핵심 기능 4가지(What) → 행동(Action)` 흐름으로 정돈.
   - 컨테이너 전체에 `wordBreak: 'keep-all'` 적용하여 한국어 단어 중간 끊김 해소.
   - 2~4번 핵심 기능 카드에도 은은한 공통 테두리(`#e6edf5`)와 그림자를 적용해 4개 카드의 시각적 통일감 강화.
2. **버전 업데이트**
   - `src/version.ts`: `b00376` → `b00377`
   - `.env`: `v1.2.0-b00376` → `v1.2.0-b00377`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
