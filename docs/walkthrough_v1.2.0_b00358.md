# Walkthrough — v1.2.0 (b00358)

## 변경 요약
`✨ 1컷 다중 등록`([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))에서 항목 카드의 `[×]` 버튼을 눌렀을 때 경고 팝업 없이 즉시 제거되면서도, 실수 삭제 시 **`[실행 취소]` 토스트로 4초 이내 원래 위치에 그대로 복원**할 수 있도록 개선했습니다.

---

## 주요 변경 사항 ([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))
- `handleRemoveMultiCandidate` 추가:
  - `[×]` 탭 시 확인 모달 없이 즉시 목록에서 제거.
  - 하단에 4초간 `showUndoToast` 노출 → `[실행 취소]` 클릭 시 개별 크롭 사진·태그·유통기한·메모가 담긴 원래 카드를 원래 순서(`idx`)에 그대로 복원.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
