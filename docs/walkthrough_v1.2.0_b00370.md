# Walkthrough — `v1.2.0-b00370`

## 개요
- **버전**: `v1.2.0-b00370`
- **목적**: 물건 위치 이동 바텀시트의 기본값을 **물건의 현재 위치**로 개선하고, 선택 정리 삭제 탭 문구 통일 및 모든 위치 선택기의 컴팩트 사이즈 조정

## 수정 내역
1. **`src/components/QuickMoveItemSheet.tsx`** & **`src/components/ExploreTab.tsx`**
   - 물건 개별 이동 및 일괄 이동 시 `옮길 위치 선택`의 기본값을 **물건의 현재 위치(`공간 > 수납처 > 세부 위치`)**로 세팅하여, 같은 공간/수납처 내 인접 칸으로 옮길 때의 조작 단계를 단축.
   - 세부 위치 드롭다운에 `(현재 위치)` 라벨을 표시하고, 현재 위치와 동일할 때는 이동 버튼을 비활성화 + `"현재 위치와 다른 위치를 선택해 주세요."` 안내 표시.
2. **`src/components/ExploreTab.tsx`**
   - 물건 선택 정리 바텀시트의 삭제 탭 문구를 `🗑️ 30일 휴지통 삭제` → **`🗑️ 삭제(→30일 휴지통)`**으로 변경.
3. **`src/components/QuickMoveItemSheet.tsx`**, **`src/components/ExploreTab.tsx`**, **`src/components/SettingsTab.tsx`**
   - 공통적으로 바텀시트 내 `📍 옮길 위치 선택` 영역의 패딩(`10px 11px`), 간격(`6px`), 드롭다운 높이(`34px`) 및 폰트(`12.5px`)를 컴팩트하게 슬림화하여 다른 UI 요소들과 시각적 균형 맞춤.
4. **버전 업데이트**
   - `src/version.ts`: `b00369` → `b00370`
   - `.env`: `v1.2.0-b00369` → `v1.2.0-b00370`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
