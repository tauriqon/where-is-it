# Walkthrough — v1.1.0-b00307

## 변경 요약
**물건 정보 수정 바텀시트**(홈 · 위치 탐색 · 검색 3곳)의 보관위치 변경·추가 UI를 공통 컴포넌트 **`EditLocationPicker`**로 통합하여 `새 물건 등록`과 동일한 사용 경험으로 업그레이드했습니다.

1. **공통 `EditLocationPicker` 컴포넌트 신규 구현** ([EditLocationPicker.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/EditLocationPicker.tsx))
   - **중복 버튼 제거**: 각 단계 라벨 우측의 `+ 새 공간/수납처/위치` 버튼을 제거하고, `새 물건 등록`과 동일하게 **드롭다운 맨 아래 `+ 새 공간/수납처/세부위치 추가하기` 1곳으로 통일**했습니다.
   - **추천 칩 토글(`추천 공간 ▾` / `추천 수납처 ▾` / `추천 세부 위치 ▾`) 추가**: 기본 접힘 토글 칩을 통해 타이핑 없이 원터치로 새 위치를 추가할 수 있습니다.
   - **수납처 사진 AI 이름 자동 입력 연동**: 수정 바텀시트에서 새 수납처를 추가할 때도 사진을 첨부하면 AI가 수납처 이름을 자동으로 채워줍니다.
   - **3단계 선택/추가 완료 시 자동 접힘**: 3단계 세부위치를 선택하거나 새로 생성하면 자동으로 1줄 요약 카드로 접혀 화면이 깔끔하게 정리됩니다.
2. **홈 · 위치 탐색 · 검색 3곳 일괄 교체 및 중복 코드 대폭 축소**
   - [ExploreTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExploreTab.tsx), [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx), [ItemDetailBottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ItemDetailBottomSheet.tsx)에 중복되어 있던 약 2,500줄의 위치 선택·추가 UI를 `<EditLocationPicker />`로 통합했습니다.

## 수정 파일
- `src/components/EditLocationPicker.tsx` (신규)
- `src/components/ExploreTab.tsx`
- `src/components/SearchTab.tsx`
- `src/components/ItemDetailBottomSheet.tsx`
- `src/version.ts` (`b00306` → `b00307`)
- `.env` (`v1.1.0-b00306` → `v1.1.0-b00307`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
