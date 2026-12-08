# Walkthrough — v1.2.0 (b00347)

## 변경 요약
마스터 복구 키로 복구한 내 소유 보관소(`my_role === 'owner'`)가 `가족 동기화 > 보관소 목록`에서 타인의 공유 보관소로 오인되어 **퇴장(`🗑️`) 버튼이 노출되고 이름이 `'OOO님의 보관소'`로 표시되던 버그**를 수정했습니다.

---

## 주요 변경 사항 ([SettingsTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx))
- `보관소 목록 (사용 보관소 전환)`의 `isOwner` 판별에 `g.my_role === 'owner'` 조건 추가 → 복구된 내 소유 보관소가 **`내 개인 보관소`**로 정상 표시되며 퇴장(`🗑️`) 버튼 미노출.
- `myOwnGroup` 탐색 및 초대 코드 자기 보관소 중복 참여 검증(`isMyOwnGroup`)에도 `my_role === 'owner'` 조건을 일관되게 반영.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
