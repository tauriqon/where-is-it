# Walkthrough — `v1.2.2-b00385`

## 개요
- **버전**: `v1.2.2-b00385`
- **목적**: 새 버전(`.ait`) 출시 및 재진입 시 WebView `localStorage` 초기화로 인해 기존 데이터·호칭이 리셋되던 문제를 **토스 공식 네이티브 영구 저장소(`Storage` API) 기반 무인 자동 복원**으로 근본 해결하고, 복구 시 가족 호칭 오염을 완벽히 차단

## 구현 내역
1. **`src/services/nativeStorage.ts`** (신규)
   - `@apps-in-toss/web-framework`의 공식 네이티브 영구 저장소(`Storage.getItem` / `Storage.setItem` / `Storage.removeItem`) 래퍼 구현 (일반 브라우저에서는 `localStorage` 안전 폴백).
   - 영구 백업 키 4종: `wii_native_master_code`, `wii_native_active_group_id`, `wii_native_my_nickname`, `wii_native_onboarding_seen`.
2. **`src/services/db.ts`** (`recoverByCode`)
   - **가족 호칭 오염 완벽 차단**: 복구 시 소유자 호칭 우선순위를 `1순위: 네이티브/로컬 백업된 내 호칭` → `2순위: owner 행 중 일반 멤버(가족) 호칭과 겹치지 않는 진짜 소유자 호칭`으로 강화하여, 과거 오염돼 DB에 남아있던 가족 호칭(`AppTotal` 등)을 자동으로 걸러냄.
3. **`src/contexts/AuthContext.tsx`**
   - **무인 자동 복원**: 앱 진입 시 WebView `localStorage`가 초기화돼 새 익명 세션이 발급되더라도, 새 빈 보관소를 만들기 전에 토스 네이티브 `Storage`의 마스터 복구 코드를 감지해 기존 보관소·호칭·온보딩 확인 상태를 100% 자동으로 복원.
   - **자동 영구 백업**: 보관소 로드·전환·호칭 변경 및 멤버 조회 시 내 소유 보관소의 마스터 복구 코드, 활성 보관소 ID, 내 호칭을 토스 네이티브 `Storage`에 자동 백업.
4. **`src/components/SettingsTab.tsx`**
   - 사용자가 명시적으로 `공장 초기화`를 실행할 때 `nativeStorage.clearAllBackupKeys()`를 함께 호출해 네이티브 백업도 깨끗이 초기화되도록 연동.
5. **버전 업데이트**
   - `src/version.ts`: `v1.2.1-b00384` → `v1.2.2-b00385`
   - `.env`: `v1.2.1-b00384` → `v1.2.2-b00385`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` (`family-inventory.ait`) 성공
