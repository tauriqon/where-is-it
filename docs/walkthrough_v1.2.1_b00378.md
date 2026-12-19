# Walkthrough — `v1.2.1-b00378`

## 개요
- **버전**: `v1.2.1-b00378`
- **목적**: `v1.2.0-b00377` 토스 심사 승인 완료에 이어, **Phase 3 마지막 단계(Step 10)**인 **내 데이터 CSV / JSON 백업 내보내기** 구현 및 전체 로드맵 상세 최신화

## 구현 내역
1. **`src/utils/backupExport.ts`** (신규 유틸)
   - `buildBackupCsv(dataset)`: 엑셀·구글시트 한글 깨짐을 방지하는 **UTF-8 BOM (`\uFEFF`)** 포함 CSV 생성 (`공간, 수납처, 세부위치, 물건명, 수량, 보관상태, 꺼낸사람, 소비기한, 태그, 메모, 비공개, 등록일, 수정일`).
   - `buildBackupJson(dataset)`: 보관소 메타데이터·통계 및 전체 `spaces`, `storages`, `sections`, `items`, `trashedItems` 원본 JSON 생성.
   - `exportBackupFile`: 모바일(토스 WebView)과 데스크톱 모두 호환되도록 **1순위 Web Share API 파일 공유 → 2순위 Blob 다운로드 → 3순위 클립보드 복사** 3중 안전 내보내기 구현.
2. **`src/components/SettingsTab.tsx`**
   - 설정 메인 메뉴(`휴지통` 아래)에 **`데이터 백업 내보내기`** 항목 추가.
   - **「데이터 백업 내보내기」 바텀시트**: 현재 보관소 요약 배지(공간/수납처/세부위치/물건 수) + **`📊 엑셀 · 스프레드시트용 (CSV)`** / **`🗂️ 전체 구조 원본 (JSON)`** 내보내기 버튼 및 각각의 **`[복사]`** 버튼 제공 (안드로이드/토스 뒤로가기 연동).
3. **`docs/roadmap_and_summary.md`**
   - `Phase 1` ~ `Phase 3 (v1.2.0 토스 승인 완료 + v1.2.1 Step 10 완료)` 전체 마일스톤과 빌드 이력을 상세 반영하고, `Phase 4 (v1.3.0)` 예정 항목 정리.
4. **버전 업데이트**
   - `src/version.ts`: `v1.2.0-b00377` → `v1.2.1-b00378`
   - `.env`: `v1.2.0-b00377` → `v1.2.1-b00378`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
