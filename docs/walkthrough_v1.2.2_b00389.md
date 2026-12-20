# Walkthrough — v1.2.2 (b00389)

## 개요
가족 기기에서 내 호칭이 반복적으로 `'가족'`으로 표시·덮어쓰기되던 **근본 원인 3가지**를 전수 추적하여 수정했습니다.

---

## 근본 원인 분석
1. **[AuthContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/AuthContext.tsx) 자동 호칭 동기화 버그**:
   - 앱 시작 시 본인의 `group_members` 행이 2개 이상(개인 보관소 + 공유 보관소)일 때 `m.user_name !== '소유자'`인 행을 찾아 모든 보관소에 동기화했는데, **`'가족'`을 기본값에서 제외하지 않아** 공유 보관소에 `'가족'`이 들어있는 경우 DB 반환 순서에 따라 본인의 실제 호칭까지 `'가족'`으로 덮어씌워지는 치명적 결함이 있었습니다.
   - 또한 DB에 임시 기본값(`'소유자'`/`'가족'`)만 남아 있을 때 네이티브 `Storage`에 백업된 실제 호칭을 DB로 자동 복원하는 경로가 없었습니다.
2. **[SettingsTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx) 공유 보관소 참여 신청 시 호칭 입력 부재**:
   - 초대 코드로 참여 신청할 때 호칭 입력란이 없고, 기존 호칭이 `'소유자'`이거나 비어 있으면 무조건 `'가족'`으로 신청이 전송되어 승인 시 `'가족'`이 DB에 박제되었습니다.
3. **[App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx) 딥링크 초대 수락 시 `'가족'` 하드코딩**:
   - 초대 링크(`?code=...`)로 참여 신청할 때 저장된 내 호칭을 무시하고 `submitJoinRequest(incomingSyncCode, '가족')`을 고정 호출하고 있었습니다.

---

## 주요 변경 사항
- **[src/contexts/AuthContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/AuthContext.tsx)**
  - `'소유자'`와 `'가족'`을 모두 임시 기본값(`isPlaceholderName`)으로 분류하여 절대 실제 호칭을 덮어쓰지 못하도록 원천 차단.
  - DB에 실제 호칭이 있으면 모든 내 보관소 행과 네이티브 `Storage`에 일관 동기화하고, DB에 임시 기본값만 있을 때 네이티브/로컬에 저장된 실제 호칭이 있다면 DB로 자동 복원.
- **[src/components/SettingsTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx)**
  - `새로운 공유 보관소 참여 신청하기` 영역에 **가족에게 보일 내 호칭** 입력란 추가.
  - 실제 호칭이 입력된 경우 신청 직전 `updateMyNickname()`까지 함께 동기화하여 승인 전후 호칭 불일치 차단.
- **[src/App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx)**
  - 딥링크 `가족 보관소 초대` 모달에 호칭 입력란 추가 및 저장된 네이티브/로컬 호칭 자동 프리필 적용.

---

## 검증 결과
- `npx tsc --noEmit`: 통과 (0 errors)
- `npm run build` (`vite build && ait build`): 통과 (`family-inventory.ait` 생성 완료, `deploymentId: 01a291e1-7b1b-7506-ab64-c85e85149e23`)
