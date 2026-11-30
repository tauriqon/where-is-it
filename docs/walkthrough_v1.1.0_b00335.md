# Walkthrough — v1.1.0 (b00335)

## 변경 요약
설정의 `[보관위치 관리]`([SettingsTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx))에서 `새 보관위치 추가` · `수납처 추가` · `세부위치 추가`를 누를 때, 별도 페이지로 이동하지 않고 **물건 등록·수정과 100% 동일한 [EditLocationPicker.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/EditLocationPicker.tsx) 바텀시트**로 바로 추가할 수 있도록 완전 통일했습니다.

---

## 주요 변경 사항

### 1. `EditLocationPicker` 확장 (`initialAddingType`, `alwaysExpanded`)
- `initialAddingType`: 바텀시트를 열자마자 `새 수납처 추가` 또는 `새 세부위치 추가` 인라인 카드가 바로 열린 상태로 시작할 수 있도록 지원합니다.
- `alwaysExpanded`: 보관위치 관리 바텀시트 내에서는 3단계 선택 박스가 접히지 않고 계속 펼쳐진 상태로 여러 위치를 연속 추가할 수 있습니다.

### 2. 설정 `[보관위치 관리]` → 통합 바텀시트 전환
- **상단 `+ 새 보관위치 추가`**: 통합 바텀시트가 열려 공간 → 수납처 → 세부위치를 단계별로 바로 추가합니다.
- **공간 행 `+ 수납처 추가` / 수납처 행 `+ 세부위치 추가`**: 해당 상위 위치가 미리 선택되고 인라인 추가 카드가 바로 열린 바텀시트가 열립니다.
- 새 위치를 추가하면 아래 계층 트리의 해당 공간/수납처가 자동으로 펼쳐져 결과를 즉시 확인할 수 있습니다.
- 토스/안드로이드 뒤로가기(`registerBackHandler`)로 바텀시트 닫기까지 연동했습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `EditLocationPicker.tsx`, `SettingsTab.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
