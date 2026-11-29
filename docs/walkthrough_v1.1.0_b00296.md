# 아 찾았다! (Where is it?) - v1.1.0 (b00296) 변경 내역 및 Walkthrough

**문서 생성일시**: 2026-11-29  
**대상 버전**: `v1.1.0 (b00296)`  
**작업 요약**: 물건 등록 중 새 공간·수납처 추가 후 복귀 시 최상단으로 튀던 현상 해결 (직전 스크롤 위치 자동 복원)

---

## 1. 원인 분석
- `src/App.tsx`의 탭 전환 `useEffect`가 `activeTab` 변경 시 무조건 `mainScrollRef.current.scrollTop = 0`으로 초기화하고 있어, 물건 등록 화면(`AddTab`)에서 새 공간·수납처 추가 화면에 다녀오면 매번 최상단으로 이동되어 다시 스크롤해야 하는 불편함이 있었습니다.

---

## 2. 수정 내역
1. **`src/components/AddTab.tsx`**:
   - `handleRedirectToLocationAdd` 호출 시 현재 스크롤 위치(`main.scrollable.scrollTop`)를 `sessionStorage('wii_add_restore_scroll_top')`에 저장.
   - `AddTab` 재마운트 시 저장된 스크롤 위치가 있으면 사진·레이아웃 렌더링 직후(`requestAnimationFrame` + 지연 보정) 정확히 직전 위치(3단계 위치 지정 영역)로 복원하고 키를 1회성으로 소거.
2. **`src/App.tsx`**:
   - `activeTab === 'add'` 복귀 시 `wii_add_restore_scroll_top` 플래그가 있으면 `scrollTop = 0` 강제 초기화를 건너뛰도록 분기 추가.
3. **버전 업데이트**: `src/version.ts` 및 `.env` ➔ `v1.1.0-b00296`.

---

## 3. 검증 결과
- `npm run build` 성공 (`family-inventory.ait` 생성 완료).
- Google Drive 자동 동기화 및 GitHub `main` 푸시 완료.
