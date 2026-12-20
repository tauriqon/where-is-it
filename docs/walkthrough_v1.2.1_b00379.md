# Walkthrough — `v1.2.1-b00379`

## 개요
- **버전**: `v1.2.1-b00379`
- **목적**: 마스터 복구 키로 보관소를 복구할 때 소유자 호칭이 가장 최근에 참여한 가족 멤버의 호칭(예: `AppTotal`)으로 덮어씌워지던 버그 수정

## 원인 및 수정 내역
1. **`src/services/db.ts`** (`recoverByCode`)
   - **원인**: 복구 대상 보관소의 기존 소유자 호칭을 조회하는 쿼리에서 `role = 'owner'` 조건이 빠져 있어, `group_id` 내 모든 멤버 중 `created_at` 내림차순 첫 번째 레코드(가장 최근에 가입한 가족 멤버의 `user_name`)를 소유자 호칭으로 가져와 `upsert`하는 문제가 발생.
   - **수정**: `.or(\`role.eq.owner,user_id.eq.${groupData.owner_id}\`)` 필터를 추가하여 **오직 소유자(`owner`)의 호칭만** 조회하도록 수정, 가족 멤버 호칭 오염을 원천 차단.
2. **버전 업데이트**
   - `src/version.ts`: `b00378` → `b00379`
   - `.env`: `v1.2.1-b00378` → `v1.2.1-b00379`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
