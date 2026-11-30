# Walkthrough — v1.1.0 (b00329)

## 변경 요약
바텀시트([BottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/BottomSheet.tsx))를 수정 모드에서 스와이프로 내려 닫을 때 경고창 없이 숨은 채 닫히고 재진입 시 뒤늦게 확인창이 뜨던 버그를 해결했습니다.

---

## 원인 및 수정 내용

### 1. `BottomSheet` 닫기 전 `onBeforeClose` 가드 도입
- **기존 문제**: 스와이프 다운 시 `BottomSheet`가 먼저 `isClosing = true`로 화면 아래에 숨은 뒤 `200ms` 후 `setTimeout` 안에서 `window.confirm`을 호출해, iOS/토스 WebView에서 확인창이 차단되고 시트가 화면 밖에서 숨은 채 열려있는 상태로 남았습니다.
- **수정**:
  - `BottomSheetProps`에 `onBeforeClose?: () => boolean | Promise<boolean>`을 추가해 스와이프 다운, `X` 버튼, 배경 터치, `--` 바 탭 모두 닫기 애니메이션 실행 **전에** 먼저 확인 절차를 거치도록 변경했습니다.
  - 사용자가 취소를 선택하면 `dragY`를 `0`으로 복원해 시트가 제자리로 돌아오고, 나가기를 확정했을 때만 `isClosing = true` 슬라이드 아웃 후 `onClose()`를 실행합니다.

### 2. 물건 상세/수정 바텀시트 3곳 커스텀 확인창(`showCustomConfirm`) 연동
- [ItemDetailBottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ItemDetailBottomSheet.tsx), [ExploreTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExploreTab.tsx), [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx)에 `onBeforeClose`를 연결하고, WebView에서 차단되지 않는 토스 스타일 `showCustomConfirm` 모달(`나가기` / `계속 수정`)을 띄우도록 통일했습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `BottomSheet.tsx`, `ItemDetailBottomSheet.tsx`, `ExploreTab.tsx`, `SearchTab.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
