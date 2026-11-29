# Walkthrough — v1.1.0-b00305

## 변경 요약
바텀시트 본문 내용이 길어도 **하단 액션 버튼(`[수정하기]` / `[삭제]`)과 5초 삭제 유예 바(`[바로 삭제]` / `[취소]`)가 절대 아래로 숨지 않도록 고정 푸터(Fixed Footer)**로 개편했습니다.

1. **`BottomSheet` 컴포넌트에 고정 하단 `footer` 슬롯 추가**
   - [BottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/BottomSheet.tsx)에 스크롤 본문(`.bottom-sheet-body`)과 분리된 고정 하단 `footer` 영역을 추가했습니다.
2. **홈 · 위치 탐색 · 검색 물건 상세 바텀시트 액션 영역 하단 고정**
   - [ExploreTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExploreTab.tsx), [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx), [ItemDetailBottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ItemDetailBottomSheet.tsx)의 `[수정하기]` / `[삭제]` 버튼과 `InlineDeleteConfirmBar`(5초 삭제 유예 바)를 모두 `footer`로 이동했습니다.
   - 이제 내용이 길어 스크롤이 필요한 물건에서도 `[삭제]`를 누르면 5초 유예 바가 즉시 눈앞에 고정되어 5초 안에 스크롤해야 하는 스트레스가 완전히 사라집니다.
3. **자동 스크롤 안전장치 추가**
   - [InlineDeleteConfirmBar.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/InlineDeleteConfirmBar.tsx)에도 마운트 시 자동 가시 영역 스크롤 안전장치를 추가했습니다.

## 수정 파일
- `src/components/BottomSheet.tsx`
- `src/components/InlineDeleteConfirmBar.tsx`
- `src/components/ExploreTab.tsx`
- `src/components/SearchTab.tsx`
- `src/components/ItemDetailBottomSheet.tsx`
- `src/version.ts` (`b00304` → `b00305`)
- `.env` (`v1.1.0-b00304` → `v1.1.0-b00305`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
