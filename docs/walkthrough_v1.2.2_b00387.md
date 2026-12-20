# Walkthrough — `v1.2.2-b00387`

## 개요
- **버전**: `v1.2.2-b00387`
- **목적**: 새 버전(`.ait`) 출시·업데이트 시 **소유자 기기의 데이터 리셋**과 **가족 기기의 공유 해제**를 아키텍처 레벨에서 근본 차단하기 위해 **Supabase Auth 세션 자체를 토스 네이티브 `Storage`에 영구 저장**하고, 수동 복구 시 호칭 직접 지정 및 자동 복원 함수명 오타 수정 완료

## 구현 내역
1. **`src/supabase.ts`** (핵심 아키텍처 개선)
   - `tossSupabaseStorageAdapter`를 `createClient(..., { auth: { storage } })`에 직접 주입.
   - `localStorage`와 토스 공식 네이티브 영구 저장소(`Storage`)에 Supabase 세션(`access_token` / `refresh_token`)을 이중 저장·복원하여, 앱 업데이트나 WebView 캐시 정리 후에도 **소유자 기기·가족 기기 모두 원래의 `user_id`가 100% 그대로 유지**됨.
2. **`src/contexts/AuthContext.tsx`**
   - 무인 자동 복원 호출부 메서드명 오타 수정 (`dbService.groups.recoverByCode` → `dbService.groups.restoreByCode`).
   - `restoreByRecoveryCode(code, explicitNickname?)` 확장.
3. **`src/services/db.ts`** & **`src/components/SettingsTab.tsx`**
   - `설정 > 보관소 복구 코드`에 **`복구 후 사용할 내 호칭 (선택)`** 입력란 추가.
   - `restoreByCode`에서 사용자가 입력한 호칭을 최우선 적용하고, 복구 직후 토스 네이티브 `Storage`에 마스터 코드·활성 보관소 ID·내 호칭을 즉시 백업.
4. **버전 업데이트**
   - `src/version.ts`: `b00386` → `b00387`
   - `.env`: `v1.2.2-b00386` → `v1.2.2-b00387`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` (`family-inventory.ait`) 성공
