# Walkthrough — `v1.2.0-b00362`

## 개요
- **버전**: `v1.2.0-b00362`
- **목적**: 홈 화면(`HomeTab`)의 **'지금 꺼내 둔 물건'**과 **'최근 정리한 물건'** 간 중복 노출을 제거하고, `[보관 중 / 꺼냄]` 상태 토글은 물건 정보 수정(`updated_at`)으로 간주하지 않도록 DB 트리거와 로컬 저장소 로직을 개선

## 수정 내역
1. **`supabase/schema.sql`**
   - `update_items_updated_at_column()` 전용 트리거 함수 신설 및 `trigger_update_items_updated_at` 교체.
   - `section_id`, `name`, `description`, `image_url`, `quantity`, `tags`, `expiration_date`, `is_private`, `deleted_at` 중 하나라도 변경된 경우에만 `updated_at`을 현재 시각으로 갱신.
   - `is_checked_out` / `checked_out_by`만 변경될 때는 `OLD.updated_at`을 그대로 보존하여 꺼냄·제자리로 토글 시 `수정됨 · 방금`으로 오인되지 않도록 처리.

2. **`src/services/db.ts`**
   - 로컬/모의 저장소 폴백의 `items.update`에서도 `is_checked_out` / `checked_out_by`만 포함된 업데이트일 경우 기존 `updated_at`을 유지하도록 일관화.

3. **`src/components/HomeTab.tsx`**
   - `recentActivityItems` 계산 시 `.filter((item) => !item.is_checked_out)`를 적용해 상단 `지금 꺼내 둔 물건` 브리핑에 이미 노출 중인 물건이 하단 `최근 정리한 물건`에 중복 표시되지 않도록 개선.

4. **버전 업데이트**
   - `src/version.ts`: `b00361` → `b00362`
   - `.env`: `v1.2.0-b00361` → `v1.2.0-b00362`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
