# Walkthrough — `v1.2.2-b00386`

## 개요
- **버전**: `v1.2.2-b00386`
- **목적**: 가족 기기에서 정상 호칭(예: `AppTotal`)이 `'가족'`으로 강제 덮어씌워지던 구 자가치유(Self-Healing) 로직 제거

## 원인 및 수정 내역
1. **`src/contexts/AuthContext.tsx`** (`refreshActiveGroupMembers`)
   - **원인**: 소유자 호칭이 일시적으로 가족 호칭(`AppTotal`)과 같아진 상태에서 가족 기기가 접속하면, 과거 호칭 오염 방지용 자가치유 코드(`myMem.user_name === ownerMem.user_name`)가 오작동해 가족 멤버의 호칭을 `'가족'`으로 강제 덮어쓰는 현상 발생.
   - **수정**: 이미 `recoverByCode`와 네이티브 `Storage` 백업으로 근본 원인이 제거되었으므로, 정상 가족 호칭을 망가뜨릴 수 있는 구 자가치유 블록을 완전히 제거.
2. **버전 업데이트**
   - `src/version.ts`: `b00385` → `b00386`
   - `.env`: `v1.2.2-b00385` → `v1.2.2-b00386`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
