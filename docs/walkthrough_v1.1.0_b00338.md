# Walkthrough — v1.1.0 (b00338)

## 변경 요약
보관소 전환 창에서 복구된 내 보관소와 새 기기 기본 보관소가 중복으로 남아 있던 원인을 해결하고, 배지 줄바꿈(`복\n구`)까지 함께 수정했습니다.

---

## 원인 및 수정 내용

### 1. 자동 시드 공간이 있는 빈 중복 기본 보관소 정리 ([db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts))
- **원인**: 새 기기 최초 실행 시 기본 공간(`거실`, `주방` 등)이 자동 시드되기 때문에, 등록된 물건은 0개이지만 `spaces` 개수가 0이 아니어서 기존 `itemCount === 0 && spaceCount === 0` 조건에 걸리지 않고 중복 보관소가 그대로 남아 있었습니다.
- **수정**: 복구된 내 소유 보관소가 이미 존재하고 비활성 기본 보관소에 **등록된 물건이 0개(`itemCount === 0`)**인 경우 목록에서 즉시 제외하고, 하위 시드 데이터(`sections → storages → spaces → group_members → groups`)까지 백그라운드에서 순차 정리하도록 수정했습니다.

### 2. 보관소 배지 줄바꿈 방지 ([App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx))
- `기본` / `복구` 배지에 `whiteSpace: 'nowrap'`, `flexShrink: 0`을 추가해 긴 이름 옆에서도 배지가 2줄로 깨지지 않도록 보완했습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `App.tsx`, `db.ts` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
