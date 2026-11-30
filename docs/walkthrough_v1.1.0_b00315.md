# Walkthrough — v1.1.0-b00315

## 변경 요약
1. **유통기한 입력박스 정리 및 빠른 기간 버튼 1열(1줄) 맞춤** ([ExpirationDateField.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExpirationDateField.tsx))
   - 날짜 입력박스 우측의 불필요한 `"선택"` 텍스트를 제거해 달력 아이콘과 날짜만 깔끔하게 보이도록 다듬었습니다.
   - 빠른 기간 버튼(`+1주`, `+1개월`, `+3개월`, `+6개월`, `+1년`)을 5열 균등 그리드(`repeat(5, minmax(0, 1fr))`, `gap: 4px`)로 조정하여 모바일에서도 항상 깔끔한 **1줄**로 정렬되도록 개선했습니다.
2. **태그 입력 통합 그룹 박스 + 기존 태그 선택 자동 스크롤** ([TagEditorField.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/TagEditorField.tsx))
   - 태그 입력창 · 지우기(`✕`) · `[추가]` 버튼을 하나의 흰색 둥근 그룹 박스로 통합해 시각적으로 깔끔하게 구분했습니다.
   - `기존 태그 선택 (N) ▾`을 열 때 펼쳐진 태그 목록이 하단 고정 버튼 위로 즉시 보이도록 부드러운 자동 스크롤(`scrollIntoView`)을 추가했습니다.

## 수정 파일
- `src/components/ExpirationDateField.tsx`
- `src/components/TagEditorField.tsx`
- `src/version.ts` (`b00314` → `b00315`)
- `.env` (`v1.1.0-b00314` → `v1.1.0-b00315`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
