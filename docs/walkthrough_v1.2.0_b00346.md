# Walkthrough — v1.2.0 (b00346)

## 변경 요약
일반 사용자에게 노출되면 안 되는 **개발자 전용 Supabase SQL 안내 UI**(`갱신 SQL` 버튼, `Supabase RLS 보안 정책 갱신` 바텀시트, `Supabase 1회용 초대 테이블 생성` 바텀시트)를 [SettingsTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx)에서 모두 제거하고, 예외 발생 시 일반 사용자용 안내 토스트만 표시하도록 정리했습니다.

---

## 주요 변경 사항
- `가족 동기화` 멤버 목록 상단의 **`[갱신 SQL]`** 버튼 제거 및 안내 문구를 `"💡 소유자 권한: 멤버 권한 변경 및 내보내기 가능"`으로 정리.
- 개발자 전용 상태 및 바텀시트(`isRlsHelpOpen`, `copiedSql`, `isInviteSqlHelpOpen`, `copiedInviteSql`) 전체 제거.
- 멤버 권한 변경 / 멤버 내보내기 / 초대 코드 발급 예외 발생 시 개발자용 SQL 창 대신 친절한 사용자용 토스트(`"잠시 후 다시 시도해 주세요."`)로 안내.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
