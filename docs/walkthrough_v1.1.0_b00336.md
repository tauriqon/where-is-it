# Walkthrough — v1.1.0 (b00336)

## 변경 요약
보관소 전환 창과 상단 헤더 간 표시 불일치, 복구된 보관소에서의 내 호칭(`Ed.Kim`) 미반영, 그리고 비공개 마스터 복구 코드가 `공유 코드`로 노출되던 문제를 모두 수정했습니다.

---

## 주요 변경 사항

### 1. 보관소 전환 창에서 비공개 마스터 코드(`공유 코드: wii-...`) 노출 제거 ([App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx))
- 가족 공유 보관소는 `가족 공유 보관소 · 소유자: {이름}`으로, 복구된 내 보관소는 `복구된 내 보관소 (데이터 안전 보존)`으로 깔끔하게 표시해 마스터 복구 키가 노출되지 않도록 수정했습니다.

### 2. 상단 헤더 ↔ 보관소 전환 창 표시 기준 100% 통일 ([App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx), [db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts), [types/index.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/types/index.ts))
- `Group` 타입에 `my_role` 필드를 추가해 `getMyGroups()`에서 각 보관소별 내 역할(`owner` / `member`)을 함께 반환합니다.
- 현재 기기에서 생성한 개인 보관소(`기본`), 마스터 키로 복구해 소유 권한을 가진 내 보관소(`복구`), 다른 가족의 공유 보관소(`👨‍👩‍👧‍👦`)를 상단 헤더와 전환 창 모두 동일한 기준으로 표시합니다.

### 3. 호칭 변경 시 복구된 보관소 `owner_name` 동기화 보강 ([AuthContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/AuthContext.tsx), [db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts))
- `my_role === 'owner'`인 보관소에서 내 호칭을 변경하면 `owner_name` 집계 시 현재 사용자의 변경된 호칭이 우선 반영되며, `activeGroup`과 `myGroups`가 즉시 최신 호칭으로 갱신됩니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `App.tsx`, `AuthContext.tsx`, `db.ts` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
