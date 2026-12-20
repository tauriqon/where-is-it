# Walkthrough — v1.2.2 (b00388)

## 개요
`v1.2.1` → `v1.2.2` 업데이트 시 기존 사용자가 WebView `localStorage` 초기화로 인해 데이터가 리셋된 것처럼 보이는 문제를 원천 차단하고, 예외 상황에서도 3초 만에 복구할 수 있는 **풀 패키지(자동 무중단 이관 + 빈 화면 복구 바로가기 + 기존 유저 1회성 안심 배너)**를 구축했습니다.

---

## 주요 변경 사항

### 1. 이전 오리진 데이터 자동 무중단 이관 (`Migration.getOriginStorage`)
- **[src/services/nativeStorage.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/nativeStorage.ts)**
  - 토스 공식 `@apps-in-toss/web-framework`의 `Migration.getOriginStorage()`를 1회 메모이즈·타임아웃 보호(3.5초) 래퍼로 연동.
  - `getFromPreviousOrigin(key)`: 현재 `localStorage`와 네이티브 `Storage` 모두 비어 있을 때 이전 오리진 `localStorage`에서 값을 읽어 즉시 현재 `localStorage` + 네이티브 `Storage`로 영구 이관.
  - `migratePreviousOriginAppKeys()`: `wii_active_group_id`, `wii_my_nickname`, `wii_onboarding_seen_v1`, `wii_expiration_notify_days`, 기기별 핀 목록(`wii_pinned_items_*`)을 자동 이관.
  - `NATIVE_STORAGE_KEYS.SAFETY_BANNER_V122_SEEN` 추가.
- **[src/supabase.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/supabase.ts)**
  - `tossSupabaseStorageAdapter.getItem(key)`에 3단계 폴백 체인 적용:
    1. 현재 `localStorage` (있으면 네이티브 Storage 미러링)
    2. 토스 네이티브 `Storage`
    3. 이전 오리진 `Migration.getOriginStorage().previous.localStorage` 자동 이관 (`sb-*-auth-token` 포함)
- **[src/contexts/AuthContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/AuthContext.tsx)**
  - `loadUserSession()` 시작 시 `nativeStorage.migratePreviousOriginAppKeys()` 호출로 기존 사용자 설정을 세션 로드 전에 무중단 복원.

### 2. 빈 홈 화면 복구 바로가기 안전장치 카드
- **[src/components/HomeTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/HomeTab.tsx)**
  - `items.length === 0`일 때 `30초 만에 첫 물건을 기록해 보세요!` 카드 하단에 컴팩트 복구 바로가기 카드 추가:
    - *"이미 사용하던 보관소가 있으신가요? 업데이트나 기기 변경으로 초기화되었다면 영구 복구 코드로 3초 만에 불러올 수 있어요."*
    - 탭 시 즉시 `설정 > 보관소 복구` (`subPage: 'recovery'`) 화면으로 이동.

### 3. 기존 유저 대상 1회성 데이터 보호 강화 안심 배너
- **[src/components/HomeTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/HomeTab.tsx)**
  - `items.length > 0`이면서 아직 확인하지 않은 사용자에게 홈 최상단에 닫기 가능한 슬림 안심 배너를 **딱 1회** 노출:
    - *"데이터 보호 기능이 강화되었어요 — 이제 앱 업데이트 후에도 내 물건이 안전하게 유지돼요. 기기 변경을 대비해 영구 복구 코드도 한 번 확인해 두세요!"*
    - `[영구 복구 코드 확인]` 버튼 클릭 시 배너 영구 닫힘 + `설정 > 보관소 복구` 화면 이동.
    - `[X]` 클릭 시 `localStorage` + 토스 네이티브 `Storage`에 영구 기록되어 재노출되지 않음.

---

## 검증 결과
- `npx tsc --noEmit`: 통과 (0 errors)
- `npm run build` (`vite build && ait build`): 통과 (`family-inventory.ait` 생성 완료, `deploymentId: 01a291d1-1d9d-7bd6-961a-105c82fb6e2e`)
