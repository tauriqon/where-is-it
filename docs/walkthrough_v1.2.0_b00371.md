# Walkthrough — `v1.2.0-b00371`

## 개요
- **버전**: `v1.2.0-b00371`
- **목적**: 물건 개별 이동, 물건 선택 정리(일괄 이동), 보관위치 삭제 시 물건 분배 이동, 수납처/세부위치 통째 이동 바텀시트의 모든 위치 선택 UI를 등록·수정 화면과 동일한 **`EditLocationPicker` 및 토스 스타일 칩 UI**로 100% 통일

## 수정 내역
1. **`src/components/QuickMoveItemSheet.tsx`**
   - 네이티브 `<select>` 드롭다운을 전면 제거하고 등록·수정과 동일한 **`EditLocationPicker`**로 교체.
   - 하단 `[취소]` / `[여기로 이동]` 버튼을 바텀시트 `footer`로 고정하고, 현재 위치가 기본 선택된 상태에서는 이동 버튼 비활성화 + 안내 문구 표시.
2. **`src/components/ExploreTab.tsx`**
   - `물건 선택 정리` 바텀시트의 이동 탭 위치 선택기도 **`EditLocationPicker`**로 전면 교체 (이동 중 새 위치 생성까지 바로 지원).
3. **`src/components/SettingsTab.tsx`**
   - `보관위치 삭제 시 물건 옮기기` 바텀시트의 위치 선택기를 **`EditLocationPicker`**로 교체하고, 삭제 대상 위치를 선택하면 빨간 경고 안내 및 버튼 자동 비활성화 처리.
   - `수납처 통째 이동` / `세부 위치 통째 이동` 바텀시트의 `<select>`도 제거하고 `EditLocationPicker`와 동일한 **토스 스타일 칩 버튼 UI**로 통일.
4. **버전 업데이트**
   - `src/version.ts`: `b00370` → `b00371`
   - `.env`: `v1.2.0-b00370` → `v1.2.0-b00371`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
