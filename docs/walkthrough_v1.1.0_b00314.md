# Walkthrough — v1.1.0-b00314

## 변경 요약
1. **유통기한 날짜 입력박스 우측 넘침 해결 + 달력 아이콘 표시**
   - [ExpirationDateField.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExpirationDateField.tsx)에서 iOS/토스 웹뷰의 기본 `<input type="date">`가 오른쪽 범위를 벗어나던 문제를 `width: 100%; overflow: hidden` 고정 너비 커스텀 박스 + 투명 오버레이 네이티브 피커 구조로 완전히 해결했습니다.
   - 왼쪽에 명확한 달력 아이콘(`Calendar`), 가운데에 선택된 날짜(또는 `날짜를 선택해 주세요`), 오른쪽에 `선택` 안내를 표시하여 박스 어디를 눌러도 기본 달력이 열리도록 개선했습니다.
2. **태그 다량 등록 대응 (빈도순 정렬 + 검색 안내 + 스크롤 박스)**
   - [DataContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/DataContext.tsx)의 `allTags`를 가나다순에서 **실제 사용 빈도순(내림차순)**으로 정렬해 자주 쓰는 태그가 항상 맨 앞에 나오도록 개선했습니다.
   - [TagEditorField.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/TagEditorField.tsx) 입력창 안내를 `태그 입력 또는 기존 태그 검색`으로 명확히 하고, `기존 태그 선택` 펼침 영역을 흰색 둥근 스크롤 박스(`maxHeight: 140px`)로 시각화했습니다.

## 수정 파일
- `src/components/ExpirationDateField.tsx`
- `src/components/TagEditorField.tsx`
- `src/contexts/DataContext.tsx`
- `src/version.ts` (`b00313` → `b00314`)
- `.env` (`v1.1.0-b00313` → `v1.1.0-b00314`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
