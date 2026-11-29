# 아 찾았다! (Where is it?) - v1.1.0 (b00295) 변경 내역 및 Walkthrough

**문서 생성일시**: 2026-11-29  
**대상 버전**: `v1.1.0 (b00295)`  
**작업 요약**: 물건 등록 중 사진 입력 후 새 공간·수납처 추가 화면에 다녀오면 사진이 사라지던 버그 해결 (모듈 메모리 캐시 + sessionStorage 2중 사진 드래프트 보존)

---

## 1. 원인 분석
- 물건 등록 화면(`AddTab.tsx`)에서 새 공간·수납처 추가 화면(`SettingsTab.tsx`, `subPage: 'add'`)으로 이동할 때 `AddTab` 컴포넌트가 언마운트됩니다.
- 기존 `wii_add_item_draft`는 텍스트 필드(`name`, `tags`, `description` 등)만 저장하고 사진(`imageFile`, `imagePreview`)은 저장하지 않아, 보관위치를 새로 만들고 돌아왔을 때 사진이 사라지는 문제가 발생했습니다.

---

## 2. 수정 사항 (`src/components/AddTab.tsx`)
1. **1순위 모듈 메모리 캐시(`pendingDraftImageCache`)**: 탭 언마운트·재마운트 시 `File` 객체, `imagePreview`, AI 분석 시간(`aiAnalysisMeta`)을 0ms 무손실로 즉시 복원합니다.
2. **2순위 `sessionStorage` 백업(`wii_add_item_draft_image`)**: 1024px 경량 압축 Data URL을 백업해 웹뷰 재로딩 상황에서도 `File` 객체로 자동 복원합니다.
3. **깔끔한 소거 처리**: 등록 완료, 취소, 사진 삭제(`X`), 탭 이탈 확정 시 메모리 캐시와 `sessionStorage`를 즉시 함께 비워 이전 사진이 남지 않도록 보장합니다.
4. **버전 업데이트**: `src/version.ts` 및 `.env` ➔ `v1.1.0-b00295`.

---

## 3. 검증 결과
- `npm run build` 성공 (`family-inventory.ait` 생성 완료).
- Google Drive 자동 동기화 및 GitHub `main` 푸시 완료.
