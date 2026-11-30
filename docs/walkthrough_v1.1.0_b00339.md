# Walkthrough — v1.1.0 (b00339)

## 변경 요약
마스터 복구 키로 복구한 보관소에서 가족 동기화 참여 신청(`승인 대기`)이 소유자 화면에 표시되지 않아 서로 연결되지 않던 버그를 수정했습니다.

---

## 원인 및 수정 내용

### 1. `joinRequests.listForOwner()`에 복구된 소유 보관소(`role = 'owner'`) 포함 ([db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts))
- **원인**: `listForOwner()`가 `groups.owner_id === userId`인 그룹의 참여 신청만 조회하고 있어서, 마스터 복구 키로 복구한 보관소(`owner_id`는 이전 기기 ID이고 현재 기기는 `group_members.role = 'owner'`)로 들어온 가족 참여 신청을 조회하지 못했습니다.
- **수정**: `groups.owner_id = userId`와 `group_members(user_id = userId, role = 'owner')`를 함께 조회해 병합하도록 수정했습니다. 이제 복구된 보관소에서도 가족의 참여 신청이 즉시 표시되고 승인/연결할 수 있습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `db.ts` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
