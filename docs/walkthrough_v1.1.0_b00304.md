# Walkthrough — v1.1.0-b00304

## 변경 요약
물건 상세 바텀시트에서 삭제 시 **완전히 삭제되기 전까지 바텀시트에 머무르는 인라인 5초 삭제 유예 바(방식 A)**를 도입했습니다.

1. **바텀시트 하단 인라인 5초 삭제 유예 바 신규 컴포넌트 (`InlineDeleteConfirmBar`)**
   - [InlineDeleteConfirmBar.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/InlineDeleteConfirmBar.tsx)를 새로 구현했습니다.
   - `[삭제]` 클릭 시 확인 팝업(`window.confirm`) 없이 하단 버튼 영역이 즉시 **`5초 후 영구 삭제됩니다` + 진행 게이지 바 + `[바로 삭제]` / `[취소]`**로 전환됩니다.
   - **`[바로 삭제]`** 클릭 또는 **5초 만료** 시 실제 DB 삭제가 완료된 뒤 바텀시트가 자연스럽게 닫히며 짧은 완료 토스트를 표시합니다.
   - **`[취소]`** 클릭(또는 바텀시트 닫기) 시 카운트다운이 안전하게 취소되어 원래 물건 화면에 그대로 머무릅니다.
2. **홈 · 위치 탐색 · 검색 3곳 바텀시트 전체 적용**
   - [ExploreTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExploreTab.tsx), [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx), [ItemDetailBottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ItemDetailBottomSheet.tsx)에 동일하게 적용했습니다.
3. **공통 5초 플로팅 Undo 토스트에도 `[바로 삭제]` 버튼 추가**
   - [toast.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/utils/toast.ts)의 `showUndoToast`에도 `[바로 삭제]` 버튼을 추가하여 공간·수납처·세부위치 삭제 시에도 5초를 기다리지 않고 즉시 삭제를 확정할 수 있습니다.

## 수정 파일
- `src/components/InlineDeleteConfirmBar.tsx` (신규)
- `src/components/ExploreTab.tsx`
- `src/components/SearchTab.tsx`
- `src/components/ItemDetailBottomSheet.tsx`
- `src/utils/toast.ts`
- `src/version.ts` (`b00303` → `b00304`)
- `.env` (`v1.1.0-b00303` → `v1.1.0-b00304`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
