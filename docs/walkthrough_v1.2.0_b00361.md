# Walkthrough — `v1.2.0-b00361`

## 개요
- **버전**: `v1.2.0-b00361`
- **목적**: 홈 화면(`HomeTab`)의 **'지금 꺼내 둔 물건'** 브리핑 카드를 탭했을 때 물건 상세 바텀시트가 열리지 않던 클릭 핸들러 버그 수정

## 원인 및 수정 내역
1. **`src/components/HomeTab.tsx`**
   - **원인**: `지금 꺼내 둔 물건` 카드의 `onClick` 핸들러가 존재하지 않는 상태 세터(`setSelectedItem(item)`)를 호출하여 탭 시 런타임 오류가 발생하고 상세 바텀시트가 열리지 않음.
   - **수정**: `최근 정리한 물건` 카드와 동일하게 `setViewItemId(item.id)` 및 `setIsItemDetailOpen(true)`를 호출하도록 변경하여, 탭 즉시 `ItemDetailBottomSheet`가 열리고 `[제자리로]` 원탭 복귀 및 위치 이동을 바로 수행할 수 있도록 수정.

2. **버전 업데이트**
   - `src/version.ts`: `b00360` → `b00361`
   - `.env`: `v1.2.0-b00360` → `v1.2.0-b00361`

## 검증
- `npx tsc --noEmit`: 0 errors (전체 프로젝트 타입 검사 통과)
- `npm run build`: `vite build` 및 `ait build` 성공
