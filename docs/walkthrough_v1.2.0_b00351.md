# Walkthrough — v1.2.0 (b00351)

## 변경 요약
`물건 등록 > ✨ 1컷 다중` 모드([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx)) 하단 고정 푸터의 오른쪽 버튼을 **`취소` / `닫기`** 출구 버튼으로 수정해, 다중 등록 완료 후 또는 작업 취소 시 즉시 홈 화면으로 빠져나갈 수 있도록 개선했습니다.

---

## 주요 변경 사항
- **하단 고정 푸터 출구 버튼 복원 (`handleMultiCancelOrClose`)**:
  - 저장 직후 등 비어 있는 상태에서는 **`닫기`** 표시 → 탭 시 확인 없이 즉시 홈으로 이동.
  - 사진이나 인식된 목록이 남아 있는 상태에서는 **`취소`** 표시 → `showCustomConfirm` 확인 후 목록 초기화 및 홈 이동.
- **`초기화` 버튼 분리**: 사진/목록이 있을 때만 `인식된 물건` 카드 상단 우측에 보조 버튼으로 표시.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
