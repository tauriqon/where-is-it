# Walkthrough — v1.2.0 (b00354)

## 변경 요약
`✨ 1컷 다중 등록` 체크리스트에서 **인식된 물건의 썸네일을 클릭하면 사진을 크게 확인할 수 있는 미리보기 바텀시트**를 추가하고, 카드 헤더 버튼 줄바꿈을 1줄로 깔끔하게 정리했습니다.

---

## 주요 변경 사항 ([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))
- **사진 크게 보기 바텀시트 (`previewMultiCandidateId`)**:
  - 체크리스트 각 항목의 `38×38` 썸네일을 탭하면 원본 비율로 크게(`maxHeight: 360px`) 확인 가능.
  - 특정 항목만 크롭이 어긋난 경우 바텀시트 안에서 **`[전체 사진으로 변경]` / `[크롭 사진 다시 사용]`**을 개별 오버라이드(`useSharedOverride`) 가능.
- **인식된 물건 헤더 1줄 정리**: `초기화` / `전체 해제` / `+ 추가` 버튼에 `whiteSpace: 'nowrap'`을 적용해 모바일 화면에서도 2줄 꺾임 없이 깔끔하게 정렬.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
