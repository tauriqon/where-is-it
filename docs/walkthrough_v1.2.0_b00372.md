# Walkthrough — `v1.2.0-b00372`

## 개요
- **버전**: `v1.2.0-b00372`
- **목적**: `설정 > 보관위치 관리`의 **수납처 / 세부 위치 통째 이동** 바텀시트까지 진짜 **`EditLocationPicker`** 컴포넌트 자체를 그대로 사용하도록 확장(`maxLevel` 지원)하여, 앱 전체의 위치 선택 UI를 100% 픽셀 단위로 통일

## 수정 내역
1. **`src/components/EditLocationPicker.tsx`**
   - `maxLevel?: 'space' | 'storage' | 'section'` prop 추가 (기본값 `'section'`).
   - `maxLevel="space"`일 때는 1단계(공간)만, `maxLevel="storage"`일 때는 1단계(공간) + 2단계(수납처)만 표시되도록 조건 분기 및 미완료 안내 조건 동기화.
2. **`src/components/SettingsTab.tsx`**
   - `수납처 통째 이동` / `세부 위치 통째 이동` 바텀시트의 별도 칩 UI를 제거하고 **`EditLocationPicker`**(`maxLevel={isStorageMove ? 'space' : 'storage'}`)로 완전 교체.
   - 초기 선택값을 현재 소속 공간·수납처로 세팅하고, 현재와 동일한 위치일 때는 안내 문구 표시 및 `[통째로 이동하기]` 버튼 자동 비활성화.
3. **버전 업데이트**
   - `src/version.ts`: `b00371` → `b00372`
   - `.env`: `v1.2.0-b00371` → `v1.2.0-b00372`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
