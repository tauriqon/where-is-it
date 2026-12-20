# Walkthrough — `v1.2.1-b00382`

## 개요
- **버전**: `v1.2.1-b00382`
- **목적**: iOS에서 데이터 백업 내보내기(`파일에 저장`) 실행 시 실제 백업 파일 외에 불필요한 `'텍스트'` 파일이 1개 추가로 저장되던 현상 수정

## 원인 및 수정 내역
1. **`src/utils/backupExport.ts`** (`exportBackupFile`)
   - **원인**: iOS Web Share API(`navigator.share`)에 `files`와 `title`을 함께 전달하면, iOS '파일에 저장'이 `title` 문자열을 별도의 `'텍스트'` 파일로 추가 저장하는 플랫폼 고유 동작 발생.
   - **수정**: `navigator.share({ files: [file] })`로 `title` 속성을 제거하고 `files`만 단독 전달하여 정확히 백업 파일 1개만 저장되도록 수정.
2. **버전 업데이트**
   - `src/version.ts`: `b00381` → `b00382`
   - `.env`: `v1.2.1-b00381` → `v1.2.1-b00382`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
