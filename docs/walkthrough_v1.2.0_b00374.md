# Walkthrough — `v1.2.0-b00374`

## 개요
- **버전**: `v1.2.0-b00374`
- **목적**: 삭제(휴지통 이동)된 물건의 로컬 핀(📌) 정보를 즉시 정리하고, 다른 기기에서 삭제된 물건도 동기화 시 자동 청소(Prune)하여 복원 후 예전 핀이 의도치 않게 되살아나지 않도록 개선

## 수정 내역
1. **`src/contexts/DataContext.tsx`**
   - `unpinItems(idsToRemove)` 헬퍼 추가: 개별 삭제(`deleteItem`), 일괄 삭제(`softDeleteItems`), 위치 삭제 후 휴지통 이동(`deleteLocationWithGuard`) 시 해당 물건의 로컬 핀을 즉시 제거.
   - 동기화 자동 청소(`useEffect`): `!loading && !dbError && activeGroup?.id` 상태에서 활성 `items`에 존재하지 않는 ID를 `pinnedItemIds`와 `localStorage`에서 자동으로 정리하여, 소유자가 삭제한 물건을 가족 기기가 동기화한 뒤 복원해도 핀이 되살아나지 않도록 방지.
2. **버전 업데이트**
   - `src/version.ts`: `b00373` → `b00374`
   - `.env`: `v1.2.0-b00373` → `v1.2.0-b00374`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
