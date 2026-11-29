# Walkthrough — v1.1.0-b00308

## 변경 요약
**물건 정보 수정 바텀시트**에서 보관 위치 드롭다운(1·2·3단계)을 열었을 때 목록이 고정 푸터 아래로 잘리고 스크롤이 막히던 문제를 완전히 해결했습니다.

1. **`position: absolute` + 투명 `fixed` 백드롭 제거 → 자연스러운 인라인 펼침 목록 전환**
   - [EditLocationPicker.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/EditLocationPicker.tsx)의 1·2·3단계 드롭다운을 문서 흐름 안에 자연스럽게 펼쳐지는 인라인 목록(`maxHeight: 210px`, `overflowY: auto`, `-webkit-overflow-scrolling: touch`)으로 변경했습니다.
   - 이제 드롭다운을 열면 바텀시트 본문 높이가 함께 늘어나고, 투명 백드롭이 터치 스크롤을 가로막던 현상이 완전히 사라집니다.
2. **드롭다운 오픈 시 자동 스크롤 (`scrollIntoView`) 추가**
   - 드롭다운을 열면 펼쳐진 목록과 맨 아래 `+ 새 ○○ 추가하기` 버튼까지 고정 푸터 위로 자동 스크롤되어 즉시 선택할 수 있습니다.

## 수정 파일
- `src/components/EditLocationPicker.tsx`
- `src/version.ts` (`b00307` → `b00308`)
- `.env` (`v1.1.0-b00307` → `v1.1.0-b00308`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
