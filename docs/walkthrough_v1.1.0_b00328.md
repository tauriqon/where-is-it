# Walkthrough — v1.1.0 (b00328)

## 변경 요약
물건 등록([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))의 보관 위치 선택·추가 UI를 물건 수정 화면과 동일한 [EditLocationPicker.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/EditLocationPicker.tsx)로 완전 통일했습니다.

---

## 주요 변경 사항

### 1. 등록 · 수정 4개 화면 보관 위치 선택/추가 완전 통일
- **공통 컴포넌트 적용**: `AddTab.tsx` 내 약 540줄의 중복 3단계 위치 선택 코드와 설정 탭 리다이렉트(`handleRedirectToLocationAdd`)를 제거하고 `<EditLocationPicker />`로 대체했습니다.
- **화면 이탈 없는 즉시 추가**: 이제 `등록` 탭에서도 `+ 새 공간/수납처/세부위치 추가하기`를 누르면 설정 화면으로 이동하지 않고 **그 자리에서 인라인 폼**(접이식 추천 칩 + AI 수납처 사진 인식 포함)으로 바로 생성됩니다.
- **동명 공간 수납처 통합 매핑 동기화**: `EditLocationPicker.tsx`에 동명 공간(`sameNameSpaceIds`) 수납처 통합 필터링을 반영해 등록과 수정 화면 모두 동일하게 동작하도록 맞췄습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `AddTab.tsx`, `EditLocationPicker.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
