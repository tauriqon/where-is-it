# 🗺️ '아 찾았다 · 내 물건 찾기' 마스터 종합 개발 로드맵 (Dual-Track Edition)
> **부제**: 토스 미니앱 `v1.3.0` 성능·리텐션 최적화(트랙 A) + 단일 Supabase 공유 iOS·Android 독립 앱 확장(트랙 B) 통합 실행 플랜  
> **최종 갱신일**: 2026-12-26 (`v1.3.0-b00393` — **트랙 A 초압축 완료 & 토스 심사 검토 요청** / 트랙 B Expo 독립 앱 착수 준비)

---

## 📌 1. 현재까지의 개발 및 출시 현황 (As-Is)

현재 **`아 찾았다 · 내 물건 찾기`**는 **`Phase 1 (v1.0.0)`**, **`Phase 2 & 2.5 (v1.1.0)`**, **`Phase 3 (v1.2.0~v1.2.1)`**, **`Phase 3.5 (v1.2.2-b00390)`**까지 모두 **토스 공식 심사 승인 및 라이브 출시**를 완료했습니다.  
이어 **`v1.2.3 (b00391~b00392)`**에서 **동시 익명 로그인 Race Condition 차단·원자적 그룹 생성 RPC·운영 DB 보안/인덱스 보강·12/26 토스 인앱 광고 운영 정책(`1005`/`1003`) 대응**을 완료했고, **트랙 A 초압축(`v1.3.0-b00393`)**으로 **Vite 코드 스플리팅(`1,066 kB → 216 kB`), WebP 우선 압축, `items.checked_out_at` 공유 컬럼 운영 DB 반영 및 홈 `[N일째 미반납]` 강조 배지**까지 완결하여 **토스 공식 심사 검토 요청 완료** 상태입니다.

> **핵심 전략 전환**: 트랙 A의 핵심 성능·공유 DB 작업(`v1.3.0-b00393`)을 초압축 완료했으므로, 나머지 웹뷰 전용/후순위 과제(Day-0 광고 유예·`.ics`·JSON 복원)는 보류하고 **트랙 B: 동일 Supabase 백엔드를 100% 공유하는 iOS·Android 독립 앱(React Native Expo, `v2.0.0`)** 구축으로 바로 진입합니다.

```mermaid
flowchart LR
    A["Phase 1~3.5\nv1.0.0 ~ v1.2.2\n✅ 승인 & 출시"] --> B["Hotfix & Policy\nv1.2.3-b00391~392\nDB안정화·광고1005대응\n✅ 완료"]
    B --> C["Track A · Phase 4\nv1.3.0-b00393\n번들·WebP·checked_out_at\n⏳ 토스 심사 검토 중"]
    C --> D["🔥 Track B · Phase 5\niOS·Android 독립 앱\nExpo·위젯·OS푸시·구독\n🔜 바로 착수"]
```

---

## 💡 2. Phase 1 ~ Phase 3.5 (`v1.0.0` ~ `v1.2.2`) 전체 완료 내역

| 단계 | 버전 / 빌드 | 핵심 완료 내역 | 상태 |
| :--- | :---: | :--- | :---: |
| **Phase 1** | `v1.0.0-b00229` | 토스 첫 라이브 출시, 4단계 물리 계층 인벤토리, 전면 광고, 전환 지표(`item_created`) | ✅ 출시 완료 |
| **Phase 2 & 2.5** | `v1.1.0-b00285`~`b00342` | 워크스페이스 전환 가족 공유, 1회용 초대 코드, 6자리 영구 복구 코드, Gemini 보안 프록시 Edge Function, 사진 우선 AI 재인식, 홈/탐색/검색 리뉴얼, `EditLocationPicker` 통일, 광고 프리로드 정상화 | ✅ 출시 완료 |
| **Phase 3 (Main)** | `v1.2.0-b00343`~`b00377` | 중복 감지·수량 합치기, 30일 휴지통(`deleted_at`), 가족 RBAC 권한(`owner/editor/viewer`), **🥇 1컷 다중 AI 인식(최대 12개 + `box_2d` 크롭)**, **🥈 동의어/상황 태그**, **🥉 `[보관 중/꺼냄]` 토글 & 조건부 `updated_at` 트리거**, 위치 삭제 분배 가드, 이동/선택 정리 UI 100% 통일, 기기별 `📌 핀`, 웰컴 모달·빈 홈 퀵스타트·광고 임계값 현실화(`MIN_ITEMS_FOR_ADS: 5`) | ✅ 승인 & 출시 |
| **Phase 3 (Step 10)** | `v1.2.1-b00378`~`b00384` | 소유자 전용 CSV(UTF-8 BOM) / JSON 백업 내보내기, iOS 파일 단독 공유 정제, 안드로이드 `[내 파일 > 다운로드]` 경로 안내, 빈 홈 퀵 칩 현실 위치 매핑 | ✅ 승인 & 출시 |
| **Phase 3.5 (Stability)** | `v1.2.2-b00390` | **토스 `User.getAnonymousKey()` 서버 영구 바인딩(`toss_anonymous_key` + `bind/relink` RPC)**, 토스 네이티브 `Storage` 세션 어댑터, `Migration.getOriginStorage()` 이전 오리진 자동 이관, `'가족'` 임시 호칭 덮어쓰기 근본 해결, 참여/딥링크/복구 호칭 직접 입력, 빈 홈 복구 바로가기 & 1회성 안심 배너 | ✅ 승인 & 출시 |
| **Stability & Policy** | `v1.2.3-b00391`~`b00392` | 동시 익명 로그인 Race Condition 2중 차단(진입 가드 + 싱글톤 Promise 락), 원자적 그룹 생성 RPC(`create_group_with_owner`), DB 보안/성능 어드바이저 일괄 보강(`search_path`·`anon` 권한 회수·외래키 인덱스 10개·RLS 최적화), **12/26 토스 인앱 광고 정책(`1005` 세션 Circuit Breaker · `1003`/실패 3분 백오프) 6/6 테스트 검증** | ✅ 완료 (`v1.3.0` 통합 제출) |
| **Phase 4 (Track A 초압축)** | **`v1.3.0-b00393`** | **Vite 8 Rolldown 코드 스플리팅 & `React.lazy`**(메인 번들 `1,066 kB → 216 kB`, 500 kB 경고 0건), **WebP 우선 압축 + JPEG/DataURL 자동 폴백**, **공유 DB `items.checked_out_at` 컬럼·부분 인덱스 운영 반영 & 홈 `[N일째 미반납]` 강조 배지** | ⏳ **토스 심사 검토 중** |

---

## 🏗️ 3. 단일 Supabase · 듀얼 클라이언트 통합 아키텍처

완결된 `v1.2.2` Supabase 백엔드 코어(PostgreSQL 15 + RLS + RPC, `item-images` Storage, `recognize-item` Edge Function)와 TypeScript 도메인 로직(`src/types/index.ts`, `db.ts`, `aiVision.ts`, `expiration.ts`)을 **100% 공유**하고, 독립 앱 전용 3개 레이어(`DEVICE_TOKENS`, `send-push` Cron, Apple/Google OAuth)만 얇게 덧붙여 **토스 사용자와 비토스 가족(부모님·배우자)을 하나의 실시간 보관소로 연결**합니다.

```mermaid
flowchart TD
    subgraph TossClient["트랙 A: 토스 미니앱 (v1.2.2 → v1.3.0)"]
        T1["역할: 무설치 입구 · 토스 추천 미니앱 유입"]
        T2["신원: User.getAnonymousKey() + Native Storage"]
        T3["수익: 전면 광고(2회차~) + 보상형 AI 스캔"]
    end

    subgraph MobileClient["트랙 B: iOS · Android 독립 앱 (React Native Expo)"]
        M1["역할: 메인 리텐션 · 비토스 가족 · 1초 접근"]
        M2["차별화: 홈 검색/핀 위젯 · 소비기한/꺼냄 OS 푸시"]
        M3["신원: Apple/Google OAuth + wii-코드 1초 교차 연동"]
        M4["수익: RevenueCat Freemium 구독 (월 3,900 / 연 29,000원)"]
    end

    subgraph Core["100% 공유 백엔드 코어 — Supabase (v1.2.2 구축 완료)"]
        DB["PostgreSQL 15 + RLS + RPC\n(4단계 계층 · 휴지통 · 꺼냄 · RBAC · relink RPC)\n+ [신규] DEVICE_TOKENS · checked_out_at"]
        Edge["Edge Functions\n(recognize-item 단건/다중 · box_2d · AI_DAILY_LIMIT)\n+ [신규] send-push Cron"]
        AuthStore["Auth & Storage\n(item-images WebP · 6자리 복구코드 · 1회용 초대)\n+ [신규] Apple / Google OAuth"]
    end

    TossClient <-->|"inv-xxxxxx 실시간 가족 공유"| MobileClient
    TossClient --> Core
    MobileClient --> Core
```

---

## 🚀 4. 트랙 A — 토스 미니앱 Phase 4 (`v1.3.0`, 1~2주차) 상세 구현 계획

**목표**: 토스 추천 미니앱 승격을 위한 초기 로딩 속도 극대화 + 첫날 이탈 방어 + 웹뷰 환경에서의 재방문 리마인더 + 양방향 백업 복원 완성.

| 우선순위 | 단계 | 과제명 | 상세 구현 계획 | 상태 |
| :---: | :---: | :--- | :--- | :---: |
| **P0** | **4-1** | **Vite 번들 코드 스플리팅** (`1,066 kB → 216 kB`) | • `React.lazy` + `Suspense`로 `ExploreTab`, `AddTab`, `SearchTab`, `SettingsTab`, `WelcomeModal`, `ItemDetailBottomSheet` 동적 분할<br>• `vite.config.ts` Rolldown `codeSplitting`으로 `vendor-react/supabase/toss/icons` 분리 (500 kB 초과 경고 0건) | ✅ **완료 (`v1.3.0-b00393`)** |
| **P0** | **4-2** | **이미지 WebP 압축 최적화** | • `imageCompressor.ts`에서 `supportsWebPEncoding()` 감지 후 **WebP(quality 0.8) 우선 압축**, 미지원 기기/구형 웹뷰 JPEG 자동 폴백<br>• `db.ts` `uploadImage()` 동적 `contentType`·확장자 반영 및 안드로이드 DataURL 2중 폴백 유지 | ✅ **완료 (`v1.3.0-b00393`)** |
| **P1** | **4-4 (핵심)** | **장기 꺼냄(7일+) 추적 & 강조 배지** | • `items.checked_out_at timestamptz` 컬럼 + 부분 인덱스 `idx_items_checked_out_at` 운영 DB 무손실 반영 완료<br>• 홈 `지금 꺼내 둔 물건`에서 7일+ 경과 물건 최상단 우선 정렬 및 **`[N일째 미반납]`** 강조 배지 노출 *(트랙 B OS 푸시와 100% 공유)* | ✅ **완료 (`v1.3.0-b00393`)** |
| **보류** | **4-3 / 4-4(`.ics`) / 4-5** | Day-0 광고 유예 · `.ics` 캘린더 · JSON 백업 복원 | • 12/26 광고 회수 상태 및 **옵션 A(트랙 B 직행)** 전략에 따라 보류/후순위 편성 (필요 시 `v1.3.1`로 별도 반영) | ⏸️ **보류 (트랙 B 우선)** |

### 🔎 2주차 말 의사결정 게이트 (Decision Gate)
- `v1.2.2` ~ `v1.3.0` 배포 후 2주간 실사용 지표(**D7 리텐션, 1컷 다중 등록 사용률, 광고 노출/수익, 토스 추천 미니앱 진입 여부**)를 점검한 뒤 트랙 B 착수 범위 확정.

---

## 📱 5. 트랙 B — iOS · Android 독립 앱 Phase 5 (`v2.0.0`, 3~6주차) 상세 구현 계획

**목표**: 토스 웹뷰의 구조적 한계(홈 위젯 불가, OS 네이티브 푸시 불가, 비토스 가족 유입 불가)를 돌파하는 **React Native (Expo + TypeScript)** 독립 앱 구축 (`/where-is-it-mobile`).

### 5.1 주차별 상세 마일스톤

| 주차 | 단계 | 핵심 구현 내용 | 상세 기술 스펙 |
| :---: | :---: | :--- | :--- |
| **3주차** | **5-1. 모노레포/공유 코어 & 교차 인증** | • Expo(TypeScript) 프로젝트 초기화 및 공유 도메인 이식<br>• Apple / Google OAuth 소셜 로그인 구현<br>• 기존 토스 사용자 6자리 복구 코드(`wii-xxxxxx`) 1초 교차 연동 | • `/where-is-it`의 `types`, `db`, `aiVision`, `expiration` 코어 로직 추상화 공유<br>• `group_members`에 소셜 로그인 `auth.uid()`와 기존 `toss_anonymous_key` 보관소 충돌 방지 병합 RPC 설계<br>• `inv-xxxxxx` 1회용 초대 코드로 토스 ↔ 독립 앱 실시간 가족 공유 검증 |
| **4주차** | **5-2. 핵심 화면 & 네이티브 1컷 다중 AI** | • 홈 · 위치 탐색 · 등록(단건/1컷 다중) · 검색 · 설정 5대 탭 네이티브 구현<br>• 30일 휴지통 · `[보관 중/꺼냄]` · 중복 감지 · RBAC · 기기별 핀 이식 | • 웹 Canvas 크롭을 `expo-image-manipulator` 네이티브 `box_2d` 크롭 + WebP 압축으로 대체<br>• `expo-camera` / `expo-image-picker` 연동 및 `@gorhom/bottom-sheet`로 토스 바텀시트 UX 계승 |
| **5주차** | **5-3. 홈 위젯 · OS 네이티브 푸시 · 구독** | • **1초 홈 위젯**: 검색창 바로가기 & `📌 자주 찾는 물건` 핀 위젯<br>• **OS 네이티브 푸시**: 소비기한 D-7/D-3 & 가족 꺼냄/이동 실시간 알림<br>• **Freemium 구독 & 필수 계정 삭제** | • **위젯**: iOS `WidgetKit` / Android `Glance` (Expo Config Plugin + App Group 공유 저장소)<br>• **푸시**: `DEVICE_TOKENS` 테이블 + Supabase `send-push` Cron Edge Function (FCM / APNs)<br>• **구독**: `RevenueCat` 연동 (무료 30개·일 3회 스캔 / Pro 월 3,900원·연 29,000원)<br>• **스토어 정책**: 설정 내 **계정 및 데이터 즉시 삭제** 원자적 RPC 탑재 |
| **6주차** | **5-4. 양대 스토어 QA & 출시** | • TestFlight / Google Play 내부 테스트<br>• 토스 미니앱 ↔ 독립 앱 실시간 가족 동기화 교차 QA<br>• App Store & Google Play 심사 제출 및 런칭 | • 개인정보처리방침·계정 삭제 심사 체크리스트 통과<br>• 토스 미니앱 설정/가이드에 독립 앱 연동 안내(선택) 검토 |

### 5.2 토스 미니앱 vs 독립 앱 역할 분담표

| 비교 항목 | 트랙 A: 토스 미니앱 (`v1.3.0`) | 트랙 B: iOS · Android 독립 앱 (`v2.0.0`) |
| :--- | :--- | :--- |
| **핵심 포지션** | 무설치 체험 채널 · 토스 검색/추천 유입 | 일상 리텐션 메인 앱 · 비토스 가족 확장 채널 |
| **진입 속도 / 알림** | 토스 인앱 실행 · 홈 브리핑 & `.ics` 캘린더 | **홈 화면 1초 위젯 · OS 네이티브 푸시(FCM/APNs)** |
| **인증 방식** | 무가입 익명 세션 + `User.getAnonymousKey()` 자동 복원 | Apple / Google 소셜 로그인 + `wii-xxxxxx` 교차 연동 |
| **수익 모델** | 전면 광고(2회차 방문부터) + 보상형 AI 스캔 | Freemium 인앱 구독 (RevenueCat: 월 3,900 / 연 29,000원) |

---

## 📊 6. 전체 단계별 버전 및 마일스톤 요약표

| 단계 | 버전 | 핵심 마일스톤 | 현 상태 |
| :--- | :---: | :--- | :---: |
| **Phase 1** | `v1.0.0-b00229` | 토스 실서비스 첫 런칭, 인벤토리 기본기, 전면 광고 수익화 | **✅ 출시 완료** |
| **Phase 2 & 2.5** | `v1.1.0-b00342` | 가족 공유(워크스페이스), 1회용 초대, AI 비전 보안 프록시, 전 화면 UX 통일 | **✅ 출시 완료** |
| **Phase 3** | `v1.2.0` ~ `v1.2.1` | 1컷 다중 AI·크롭, 동의어 태그, 휴지통, 꺼냄, RBAC, 📌 핀, 웰컴/가이드, CSV/JSON 백업 | **✅ 승인 & 출시** |
| **Phase 3.5** | `v1.2.2-b00390` | 토스 `User.getAnonymousKey()` 영구 바인딩, 네이티브 `Storage`, 호칭 덮어쓰기 근본 수정 | **✅ 승인 & 출시** |
| **Stability & Policy** | `v1.2.3-b00391~392` | 익명 가입 Race Condition 차단, 원자적 그룹 RPC, DB 보안/인덱스 보강, 광고 `1005`/`1003` 대응 | **✅ 완료 (`v1.3.0` 통합)** |
| **Phase 4 (Track A)** | **`v1.3.0-b00393`** | **Vite 코드 스플리팅(`216 kB`), WebP 우선 압축, `checked_out_at` 운영 반영 & `[N일째 미반납]` 배지** | **⏳ 토스 심사 검토 중** |
| **Phase 5 (Track B)** | `v2.0.0` | 동일 Supabase 공유 React Native(Expo) 독립 앱, 홈 위젯, FCM/APNs 푸시, RevenueCat 구독 | **🔥 다음 착수 예정** |
