# Walkthrough — v1.3.0 (b00393)

## 개요
트랙 B(iOS·Android 독립 앱) 착수에 앞서 토스 미니앱의 체감 성능과 공유 DB 기반을 선제 완성하는 **트랙 A 초압축(`v1.3.0`)** 업데이트를 완료했습니다.
1. **Vite 8 Rolldown 코드 스플리팅 & `React.lazy` 지연 로딩** (메인 엔트리 번들 `1,066.17 kB → 216.19 kB`, **79.7% 절감**, 500 kB 초과 경고 0건)
2. **이미지 WebP 우선 압축(품질 0.8) & JPEG/DataURL 자동 폴백**
3. **공유 DB 컬럼 `items.checked_out_at` 추가 & 홈 `[N일째 미반납]` 강조 배지** (트랙 B OS 푸시 알림과 100% 공유)

---

## 주요 변경 사항

### 1. Vite 번들 코드 스플리팅 & 지연 로딩
- **[vite.config.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/vite.config.ts)**
  - `build.rolldownOptions.output.codeSplitting.groups` 구성: `vendor-react`, `vendor-supabase`, `vendor-toss`, `vendor-icons` 벤더 청크 분리.
- **[src/App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx)**
  - `ExploreTab`, `AddTab`, `SearchTab`, `SettingsTab`, `WelcomeModal`을 `React.lazy` + `Suspense`로 동적 분할 (`HomeTab`은 즉시 렌더링 유지).
- **[src/components/HomeTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/HomeTab.tsx)**
  - `ItemDetailBottomSheet`를 `React.lazy`로 분리하고 최초 열림(`hasLoadedItemDetailRef`) 시점에만 로드하도록 최적화(닫힘 애니메이션 유지).

### 2. 이미지 WebP 우선 압축 & JPEG 자동 폴백
- **[src/utils/imageCompressor.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/utils/imageCompressor.ts)**
  - `supportsWebPEncoding()` 캐싱 감지 함수 추가.
  - WebP 지원 기기에서는 `image/webp`(품질 0.8)로 우선 압축하여 JPEG 대비 추가 25~35% 용량 절감.
  - 미지원 기기나 구형 웹뷰에서 `toBlob`이 `null` 또는 비-WebP MIME을 반환하면 자동으로 `image/jpeg`로 안전 폴백(안드로이드 웹뷰 DataURL 2중 폴백 유지).
- **[src/services/db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts)**
  - `items.uploadImage()`에서 고정 `'image/jpeg'` 대신 압축된 파일의 실제 `contentType`(`image/webp` / `image/jpeg` / `image/png`)과 확장자를 동적 적용.

### 3. `items.checked_out_at` 공유 컬럼 & 홈 7일+ 장기 미반납 강조 배지
- **[supabase/schema.sql](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/schema.sql)** (Section 15)
  - `public.items.checked_out_at timestamptz default null` 컬럼 추가.
  - 부분 인덱스 `idx_items_checked_out_at` (`where is_checked_out = true and deleted_at is null`) 추가.
  - 기존 꺼냄 상태 물건의 `checked_out_at` 안전 백필 쿼리 포함 (`updated_at` 조건부 트리거와 충돌 없음).
- **[src/types/index.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/types/index.ts)** · **[src/contexts/DataContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/DataContext.tsx)** · **[src/services/db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts)**
  - `toggleItemCheckOut()` 시 꺼냄이면 `new Date().toISOString()`, 반납이면 `null` 기록.
  - DB 마이그레이션 전에도 장애 없이 동작하도록 `db.ts` 스키마 캐시 폴백에 `checked_out_at` 안전 제거 분기 추가.
- **[src/components/HomeTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/HomeTab.tsx)**
  - 7일 이상 꺼내 둔 물건을 `지금 꺼내 둔 물건` 목록 최상단에 우선 정렬하고, 홈 카드 및 전체보기 바텀시트에 **`[N일째 미반납]`** 강조 배지 표시.

---

## 검증 결과
- `npx tsc --noEmit`: 통과 (0 errors)
- `npm run build` (`vite build && ait build`): 통과 (`family-inventory.ait` 생성 완료, `deploymentId: 01a2b29a-b9a7-79c7-a6fd-42d37948bc81`)
  - 메인 엔트리 청크: `1,066.17 kB` (gzip `278.30 kB`) → **`216.19 kB` (gzip `70.76 kB`)**
  - 500 kB 초과 청크 경고: **0건**
