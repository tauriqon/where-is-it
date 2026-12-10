# Walkthrough — v1.2.0 (b00356)

## 변경 요약
`✨ 1컷 다중 등록`([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))에서도 **단건 등록의 모든 입력 옵션(유통기한 · 태그 편집 · 메모 · 나만 보기 · 수량 · 이름)을 항목별로 개별 설정·수정**할 수 있도록 **`상세 옵션` 바텀시트**를 추가했습니다.

---

## 주요 변경 사항 ([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))
- **체크리스트 기본 UI는 컴팩트 유지 + 상세 버튼(`SlidersHorizontal`) 추가**:
  - 각 항목 카드 우측의 상세 옵션 버튼을 탭하면 **`{물건 이름} 상세 옵션`** 바텀시트가 열립니다.
  - 유통기한(`ExpirationDateField`), 태그(`TagEditorField`), 나만 보기(소유자 전용), 설명 및 메모, 수량, 이름을 단건 등록과 동일한 컴포넌트로 입력·수정 가능합니다.
- **요약 배지 표시 & 일괄 저장 반영**:
  - 상세 옵션이 설정된 항목은 카드 하단에 `📅 날짜`, `🔒 나만 보기`, `📝 메모` 배지와 강조 아이콘으로 한눈에 구분되며, `[N개 한 번에 저장]` 시 각 항목의 모든 옵션이 `createItem`으로 그대로 저장됩니다.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
