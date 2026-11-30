# Walkthrough — v1.1.0 (b00323)

## 변경 요약
바텀시트([BottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/BottomSheet.tsx)) 상단을 잡고 아래로 당기거나 던질 때 시트가 실시간으로 따라 내려오지 않고 갑자기 닫히던 현상을 수정했습니다.

---

## 원인 및 수정 내용

### 1. CSS `animation: ... forwards` 우선순위 충돌 해결
- **원인**: `index.css`의 `.bottom-sheet`와 `.bottom-sheet-backdrop`에 각각 `animation: slideUp ... forwards` 및 `animation: fadeIn ... forwards`가 적용되어 있어, CSS 캐스케이드 우선순위상 인라인 `transform: translateY(...)` 및 `opacity` 스타일을 덮어쓰고 있었습니다. 그 결과 드래그 중이나 닫기 애니메이션 동안 시트가 전혀 움직이지 않다가 타이머 종료 시점에 갑자기 사라지는 현상이 발생했습니다.
- **수정**: 드래그 중이거나 닫히는 중(`isClosing || isDragging || dragY > 0`)일 때 바텀시트와 배경 모두에 `animation: 'none'`을 적용해 `transform`과 `opacity`가 실시간 1:1 및 슬라이드 아웃(`200ms cubic-bezier(0.32, 0.72, 0, 1)`)으로 정확히 그려지도록 수정했습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `BottomSheet.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
