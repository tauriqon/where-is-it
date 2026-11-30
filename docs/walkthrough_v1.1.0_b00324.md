# Walkthrough — v1.1.0 (b00324)

## 변경 요약
바텀시트([BottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/BottomSheet.tsx)) 상단을 아래로 내렸다가 다시 위로 올려 원위치할 때, 시트가 처음부터 다시 올라오는 것처럼 재실행(깜빡임/재로딩 느낌)되던 현상을 수정했습니다.

---

## 원인 및 수정 내용

### 1. 원위치 복귀 시 `slideUp` / `fadeIn` 진입 애니메이션 재실행 방지
- **원인**: 시트를 다시 위로 올려 `dragY`가 `0`이 된 상태에서 손을 떼면 `hasGestureTransform`이 `false`로 바뀌어 `animation: 'none'`이 해제되었고, 그 순간 CSS의 `.bottom-sheet`(`slideUp`)와 `.bottom-sheet-backdrop`(`fadeIn`) 진입 애니메이션이 처음부터 다시 실행되고 있었습니다.
- **수정**: 시트가 열린 뒤 한 번이라도 헤더 터치/드래그가 시작되면 `hasDraggedOnce` 상태를 유지해 이후 `dragY === 0`으로 돌아와도 `animation: 'none'`과 `translateY(0px)`가 유지되도록 수정했습니다. 덕분에 제자리로 올리면 깜빡임이나 재실행 없이 그 위치에 부드럽게 멈춥니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `BottomSheet.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
