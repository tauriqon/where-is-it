# Walkthrough — v1.1.0 (b00337)

## 변경 요약
복구 코드가 빈 기본 보관소 코드로 표시되던 버그를 수정하고, 복구 시 남아 있던 빈 중복 기본 보관소를 자동 정리하며, 상단 우측 보관소 버튼을 **`내 보관소`**로 간결하게 다듬었습니다.

---

## 주요 변경 사항

### 1. 현재 사용 중인 내 보관소의 마스터 복구 키 표시 ([SettingsTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx))
- `isOwnerActive && activeGroup?.code`를 최우선으로 사용해, 복구된 내 보관소를 사용 중일 때도 빈 기기 보관소 코드가 아닌 **실제 사용 중인 보관소의 마스터 복구 키**가 표시되도록 수정했습니다.

### 2. 복구 후 남아 있던 텅 빈 중복 기본 보관소 자동 정리 ([db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts))
- `getMyGroups()`에서 마스터 키로 복구한 내 소유 보관소가 존재할 때, 새 기기에서 자동 생성된 비활성 기본 보관소에 **물건 0개 · 공간 0개**인 경우 목록에서 제외하고 DB에서도 백그라운드 영구 정리하도록 개선했습니다.

### 3. 상단 헤더 간결화 (`아 찾았다 · 내 물건 찾기` 유지 + 우측 `내 보관소`) ([App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx))
- 좌측 브랜드 타이틀(`아 찾았다 · 내 물건 찾기`)은 그대로 유지하고, 우측 보관소 버튼은 내 보관소일 때 **`👤 내 보관소 ⌄`**로 간결하게 표시해 타이틀 잘림 없이 깔끔하게 배치했습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `App.tsx`, `SettingsTab.tsx`, `db.ts` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
