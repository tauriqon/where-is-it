# Walkthrough — v1.1.0 (b00334)

## 변경 요약
공통 보관 위치 선택기([EditLocationPicker.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/EditLocationPicker.tsx))에서 `새 공간 / 수납처 / 세부위치 추가` 폼이 열려 있는 동안 **상위 및 다른 단계의 선택 변경을 잠그고**, 추가 카드 제목에 현재 소속 위치를 함께 표시하도록 개선했습니다.

---

## 주요 변경 사항

### 1. 위치 추가 중 단계 선택 잠금 (`isAddingAny`)
- `addingType !== null`인 동안 1·2·3단계 드롭다운과 상단 접기(`⌃`) 버튼을 일시 비활성화(`opacity: 0.55`, `cursor: not-allowed`, 클릭 차단)해, 추가 폼이 열린 상태에서 상위 단계가 바뀌어 소속이 꼬이는 문제를 원천 방지했습니다.

### 2. 추가 카드 제목에 상위 위치 표시
- `새 수납처 추가 · {공간명}`, `새 세부위치 추가 · {수납처명}` 형식으로 현재 어느 상위 위치 아래에 생성되는지 한눈에 확인할 수 있게 표시했습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `EditLocationPicker.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
