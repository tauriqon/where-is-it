# 📘 '아 찾았다 · 내 물건 찾기' 공식 기술 명세 및 개발 요약서
> **부제**: 토스(Apps in Toss) 공식 미니앱 아키텍처 백서 & 차세대 기획/설계 참조 가이드  
> **공식 서비스명**: 아 찾았다 · 내 물건 찾기 (영문 프로젝트명: `where-is-it` / 토스 등록명: `family-inventory`)  
> **현재 버전**: `v1.3.0-b00393` (`v1.2.2` 토스 라이브 운영 중 / `v1.3.0` 토스 심사 검토 요청 완료)  
> **차기 로드맵**: Phase 5 (`v2.0.0`) — 동일 Supabase 백엔드 100% 공유 iOS·Android 독립 앱(React Native Expo) 확장  
> **최종 갱신일**: 2026-12-26

---

## Executive Summary (경영 및 제품 요약)

**'아 찾았다 · 내 물건 찾기'**는 대한민국 1등 금융 슈퍼앱 **토스(Toss)**의 공식 미니앱 생태계(**Apps in Toss / Granite**)에 탑재된 모바일 퍼스트 AI 사물 위치·소비기한·가족 공유 관리 서비스입니다.

복잡한 회원가입 없이 토스 인앱에서 즉시 구동되며, **"공간 ➔ 수납처 ➔ 세부위치 ➔ 물건"**으로 이어지는 4단계 물리 계층 탐색, **Google Gemini 기반 1컷 다중 AI 비전 인식 및 `box_2d` 개별 크롭**, **30일 스마트 휴지통**, **`[보관 중 / 꺼냄]` 원탭 상태 토글**, **기기별 `📌 핀` 고정**, **소유자 전용 CSV/JSON 백업 내보내기**, 그리고 **토스 `User.getAnonymousKey()` 영구 서버 바인딩 + 네이티브 `Storage` 세션 영속화**를 제공합니다.

본 문서는 `v1.2.2-b00390` 프로덕션 코드베이스 기준의 공식 기술 명세서로서, 시스템 아키텍처, 데이터 모델, 핵심 비즈니스 로직, 모바일 웹뷰 최적화 노하우, 수익화 정책, 그리고 Phase 4 확장 계획을 총망라합니다.

---

## 1. 프로젝트 기본 정보 및 플랫폼 환경

| 항목 | 상세 내용 |
| :--- | :--- |
| **서비스 명칭** | **아 찾았다 · 내 물건 찾기** |
| **프로젝트 코드명** | `where-is-it` (내부 저장소 식별자) |
| **토스 콘솔 앱 식별자** | `family-inventory` |
| **타깃 플랫폼** | 토스 인앱 웹뷰 (Apps in Toss / Granite Framework), 모바일 웹 |
| **현재 라이브 / 심사 버전** | 라이브 `v1.2.2 (b00390)` / 심사 검토 중 **`v1.3.0 (b00393)`** |
| **브랜드 컬러** | Primary: `#3182f6` (토스 블루), Background: 토스 라이트/다크 HSL 시스템 |
| **권한(Permissions)** | 카메라(`camera: access`), 사진 앨범(`photos: read`) |
| **네비게이션 바 정책** | `withTitle: false`, `withBackButton: false` + 앱 상단 헤더 타이틀 콘솔명(`아 찾았다 · 내 물건 찾기`) 100% 일치 (토스 심사 가이드 준수) |

---

## 2. 기술 스택 (Technology Stack)

```mermaid
flowchart TD
    subgraph Client["Frontend & Client Layer"]
        React["React 19.2 (Vite 8)"]
        TS["TypeScript 6.0"]
        AIT["@apps-in-toss/web-framework"]
        CSS["Custom HSL Vanilla CSS (토스 TDS 모티브)"]
        Icons["lucide-react & Custom Emoji"]
    end

    subgraph NativeBridge["Toss Bridge & Persistent Identity"]
        UserKey["User.getAnonymousKey() (영구 해시 신원)"]
        NativeStore["Storage & Migration.getOriginStorage()"]
        Ads["GoogleAdMob (전면/보상형 광고 프리로드)"]
        Analytics["Toss Analytics & In-App Review"]
    end

    subgraph AI["AI Vision Intelligence (Serverless Proxy)"]
        EdgeProxy["Supabase Edge Function ('recognize-item')"]
        Gemini["Google Gemini API (단건 · 1컷 다중 · box_2d 크롭 · 동의어 태그)"]
        Compressor["Client-side Canvas 512px/1024px 압축 + Rate Limit"]
    end

    subgraph Backend["Backend & Cloud Infrastructure"]
        SupaAuth["Supabase Anonymous Auth + Toss Storage Adapter"]
        SupaDB["Supabase PostgreSQL 15 (RLS + Security Definer RPC)"]
        SupaStorage["Supabase Storage ('item-images' Bucket)"]
        LocalCache["LocalStorage / Native Storage 이중 폴백"]
    end

    Client --> NativeBridge
    Client --> AI
    Client --> Backend
```

### 2.1 프론트엔드 (Frontend)
- **Framework & Runtime**: React 19.2, TypeScript 6.0, Vite 8
- **Toss Integration**: `@apps-in-toss/web-framework`, `@apps-in-toss/cli` (Granite)
- **UI 표준 아키텍처**:
  - **바텀시트 (BottomSheet)**: 토스 스타일 슬라이딩 업 시트 (물건 상세, 이동, 보관위치 관리 `⋯`, 기간 필터 등)
  - **하단 고정 시트 (Bottom Fixed Sheet)**: 하단 네비게이션 탭 바를 숨기고 `[저장/확인]`·`[취소]` 버튼을 하단 고정하는 집중 폼 레이아웃
  - **단일 위치 선택기 (`EditLocationPicker`)**: `maxLevel` (`'space' | 'storage' | 'section'`) 지원으로 등록·수정·개별 이동·일괄 이동·위치 통째 이동·위치 삭제 분배 전 화면 100% 통일

### 2.2 백엔드 및 인프라 (Backend & Storage)
- **Database**: Supabase (PostgreSQL 15 + RLS + `Security Definer` 원자적 RPC + 조건부 `updated_at` 트리거)
- **Authentication & Identity Persistence (`v1.2.2`)**:
  - Supabase 익명 인증(`persistSession: true`) + 커스텀 `tossSupabaseStorageAdapter` (`localStorage` → 토스 네이티브 `Storage` → `Migration.getOriginStorage()` 3단계 폴백)
  - 토스 공식 `User.getAnonymousKey()` 영구 해시를 `group_members.toss_anonymous_key`에 서버 바인딩하여 앱 업데이트·캐시 삭제·재설치·기기 변경 시에도 소유자·가족 공유 보관소 및 호칭 100% 자동 복원
- **Storage**: Supabase Storage (`item-images` Public Bucket), 클라이언트 사전 압축(1024px **WebP 우선 / JPEG 자동 폴백**) 및 `box_2d` 개별 크롭 썸네일 업로드
- **초기 번들 최적화 (`v1.3.0`)**: Vite 8 Rolldown 벤더 청크 분리 + 4개 탭/`WelcomeModal`/`ItemDetailBottomSheet` `React.lazy` 지연 로딩 (메인 엔트리 `1,066 kB → 216 kB`, 500 kB 초과 경고 0건)

### 2.3 AI 비전 엔진 (AI Vision Engine — 보안 프록시 아키텍처)
- **Proxy Architecture**: `supabase/functions/recognize-item/index.ts` Deno Edge Function을 통해 `GEMINI_API_KEY` Secret으로 중계 호출 (클라이언트 번들 API 키 노출 0건, JWT 검증 필수).
- **지원 모드**:
  - **단건 인식 (`single`)**: 사진 1장 → 물건 대표 명칭 + 실생활 동의어·용도·상황 태그 자동 추출 (사진 교체 시 자동 재인식).
  - **1컷 다중 인식 (`multi`)**: 서랍·냉장고 사진 1장 → 최대 12개 물건 동시 추출 + `box_2d` 정규화 좌표 기반 클라이언트 Canvas 개별 크롭 사진 생성 + 동의어 태그 일괄 생성.
  - **수납처 인식 (`storage`)**: 수납처 사진으로 수납처 이름 자동 제안.
- **Rate Limiting**: 클라이언트 5초 연타 방지 쿨다운 + Supabase Secrets(`AI_DAILY_LIMIT`) 중앙 일일 한도 제어.

---

## 3. 시스템 아키텍처 및 데이터 흐름

```mermaid
graph TD
    User([사용자 / 토스 앱]) --> App[App.tsx : 전역 라우터 · 웰컴 모달 · 딥링크 · 뒤로가기 LIFO]
    
    subgraph StateManagement["상태 관리 및 비즈니스 계층"]
        AuthCtx[AuthContext.tsx\n- 토스 User.getAnonymousKey 자동 재연결/바인딩\n- 네이티브 Storage 영구 복원 · 호칭 보호\n- 워크스페이스 전환 · 멤버 권한 · 1회용 초대]
        DataCtx[DataContext.tsx\n- 공간/수납처/세부위치/물건 통합 CRUD\n- 30일 휴지통 Soft Delete & 복원\n- 선택 분배 이동 · 위치 통째 이동 · 기기별 핀 고정]
    end

    subgraph Services["핵심 서비스 레이어"]
        NativeStore[nativeStorage.ts : Storage · Migration · getAnonymousKey]
        DBService[db.ts : Supabase & Local DB 추상화]
        AIService[aiVision.ts : 단건 · 1컷 다중 · 수납처 AI 인식]
        AdService[ads.ts : 5개 이상 전면 광고 프리로드/쿨다운 엔진]
        AnalyticsService[analytics.ts : 토스 지표 & 인앱 리뷰]
        BackupUtil[backupExport.ts : UTF-8 BOM CSV & JSON 내보내기]
    end

    subgraph UIComponents["핵심 UI 컴포넌트"]
        HomeTab[HomeTab : 안심 배너 · Hero · D-Day · 꺼냄 · 핀 · 최근 · 퀵스타트]
        ExploreTab[ExploreTab : 4단계 탐색 · 선택 정리 · 그리드/리스트]
        SearchTab[SearchTab : 무한 스크롤 · 공간 칩 · 하이라이트 · 최근검색]
        AddTab[AddTab : 단건 & 1컷 다중 AI · 중복 감지 · 크롭 미리보기]
        SettingsTab[SettingsTab : 보관위치 ⋯ 관리 · 가족권한 · 휴지통 · 백업 · 가이드]
        SharedSheets[공용 시트 : ItemDetail · QuickMove · EditLocationPicker · CheckOutBar · PinButton · WelcomeModal]
    end

    App --> StateManagement
    StateManagement --> Services
    StateManagement --> UIComponents
```

---

## 4. 데이터 모델 및 데이터베이스 스키마 (ERD)

### 4.1 계층 구조 및 엔티티 관계도 (ERD)

```mermaid
erDiagram
    GROUPS ||--o{ GROUP_MEMBERS : contains
    GROUPS ||--o{ GROUP_INVITATIONS : issues
    GROUPS ||--o{ GROUP_JOIN_REQUESTS : receives
    GROUPS ||--o{ SPACES : owns
    
    SPACES ||--o{ STORAGES : contains
    STORAGES ||--o{ SECTIONS : divides
    SECTIONS ||--o{ ITEMS : stores

    USER_PROFILES ||--|| USERS : binds

    GROUPS {
        uuid id PK
        string code "6자리 마스터 복구 코드 (wii-xxxxxx)"
        uuid owner_id "보관소 소유자 auth.uid()"
        timestamp created_at
    }

    GROUP_MEMBERS {
        uuid id PK
        uuid group_id FK
        uuid user_id FK
        string role "owner | editor | viewer | member"
        string user_name "멤버 호칭"
        string toss_anonymous_key "토스 영구 해시 (v1.2.2 인덱스)"
        timestamp created_at
    }

    GROUP_INVITATIONS {
        uuid id PK
        uuid group_id FK
        string code "1회용 초대 코드 (inv-xxxxxx)"
        uuid created_by FK
        string status "active | used | expired"
        timestamp expires_at "24시간 TTL"
        uuid used_by FK
        timestamp created_at
    }

    GROUP_JOIN_REQUESTS {
        uuid id PK
        uuid group_id FK
        uuid requester_id FK
        string requester_name "신청자 호칭"
        string status "pending | approved | rejected"
        timestamp created_at
    }

    SPACES {
        uuid id PK
        uuid group_id FK
        uuid user_id FK
        string name "공간명"
        string icon "이모지/커스텀 아이콘"
        timestamp created_at
    }

    STORAGES {
        uuid id PK
        uuid space_id FK
        uuid group_id FK
        uuid user_id FK
        string name "수납처명"
        string icon
        string image_url "수납처 대표 사진"
        timestamp created_at
    }

    SECTIONS {
        uuid id PK
        uuid storage_id FK
        uuid group_id FK
        uuid user_id FK
        string name "세부위치"
        string image_url
        timestamp created_at
    }

    ITEMS {
        uuid id PK
        uuid section_id FK
        uuid group_id FK
        uuid user_id FK
        string name "물건명"
        string description "한 줄 메모"
        string image_url "물건/크롭 사진 URL"
        integer quantity "수량 (기본 1)"
        string_array tags "AI 동의어·상황·카테고리 태그"
        text expiration_date "소비기한/유통기한"
        boolean is_private "비공개 여부"
        boolean is_checked_out "꺼냄 상태 토글 (v1.2.0)"
        text checked_out_by "꺼낸 멤버 호칭 (v1.2.0)"
        timestamp checked_out_at "꺼낸 시각 · 7일+ 미반납 추적 (v1.3.0)"
        timestamp deleted_at "30일 휴지통 Soft Delete (v1.2.0)"
        timestamp created_at
        timestamp updated_at "조건부 트리거 (꺼냄 토글 제외)"
    }

    USER_PROFILES {
        uuid id PK
        uuid user_id FK
        timestamp family_share_unlocked_until
        timestamp created_at
    }
```

### 4.2 주요 DB 트리거 및 Security Definer RPC (`supabase/schema.sql`)
- `update_items_updated_at_column()`: `items` 수정 시 `updated_at`을 갱신하되, `is_checked_out` / `checked_out_by` / `checked_out_at` 단독 변경(꺼냄/반납 토글)은 제외하여 홈 `최근 정리한 물건` 목록이 오염되지 않도록 보호.
- `create_group_with_owner(p_code, p_user_name)` (`v1.2.3`): `groups` + `group_members`를 단일 트랜잭션으로 원자적 생성해 고아 `groups` 발생 원천 차단.
- `is_group_owner(target_group_id, check_user_id)`: RLS 정책 및 멤버 관리에서 소유자 권한 원자적 검증.
- `remove_group_member(p_group_id, p_target_user_id)`: 소유자 전용 멤버 내보내기 RPC.
- `bind_toss_key_to_current_user(p_toss_key)`: 현재 사용자의 모든 소속 `group_members` 행에 토스 영구 해시 기록.
- `relink_memberships_by_toss_key(p_toss_key)`: 새 익명 세션 진입 시 토스 영구 해시로 기존 소유자·가족 공유 멤버십 및 `groups.owner_id`, 실제 호칭을 원자적 재연결(중복 행 자동 병합).
- **보안·성능 일괄 보강 (`v1.2.3`~`v1.3.0`)**: 전 DB 함수 `SET search_path = public, pg_temp` 고정, `SECURITY DEFINER` RPC에서 `anon` 실행 권한 회수(`authenticated, service_role` 전용), 외래키 인덱스 10개 + `idx_items_checked_out_at` 부분 인덱스, 주요 4개 테이블 RLS `(select auth.uid())` 캐싱 최적화.

### 4.3 핵심 TypeScript 인터페이스 명세 (`src/types/index.ts`)

```typescript
export interface Item {
  id: string;
  section_id: string;
  user_id: string;
  group_id?: string;
  name: string;
  description?: string;
  image_url?: string;
  quantity: number;
  tags: string[];
  created_at: string;
  updated_at: string;
  expiration_date?: string | null;
  is_private?: boolean;
  is_checked_out?: boolean;
  checked_out_by?: string | null;
  checked_out_at?: string | null;
  deleted_at?: string | null;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  role: 'owner' | 'editor' | 'viewer' | 'member';
  user_name?: string | null;
  created_at: string;
}
```

---

## 5. 핵심 비즈니스 로직 및 차별화 구현 사례

### 5.1 가족 공유: '워크스페이스 전환' + 역할 기반 권한(RBAC)
- **멀티 워크스페이스 전환**: 개인 보관소를 100% 보존한 채 `[내 보관소] ↔ [가족 공유 보관소]`를 즉시 전환.
- **세분화된 멤버 권한 (`v1.2.0`)**:
  - `👑 소유자 (owner)`: 전체 권한 + 위치 삭제/이동 + 휴지통 영구 삭제/비우기 + 멤버 관리 + CSV/JSON 백업 내보내기.
  - `✏️ 공동 편집 (editor)`: 물건 등록·수정·꺼냄·이동·휴지통 삭제 가능, 보관소 뼈대 삭제/백업 제한.
  - `👀 보기 전용 (viewer)`: 조회·검색·기기별 `📌 핀` 고정만 가능.
- **호칭 무결성 보호 (`v1.2.2`)**: `'소유자'`와 `'가족'`을 임시 기본값으로 분류해 실제 호칭 덮어쓰기를 원천 차단하며, 공유 참여 신청·딥링크 수락·보관소 복구 시 내 호칭을 직접 지정 가능.

### 5.2 3중 데이터 영속성 & 영구 복구 아키텍처 (`v1.2.2`)
1. **Layer 1 — 토스 공식 `User.getAnonymousKey()` 서버 영구 바인딩**:
   - 별도 로그인/동의 팝업 없이 토스 계정 단위 영구 해시를 발급받아 `group_members.toss_anonymous_key`에 저장.
   - 앱 업데이트·캐시 삭제·토스 재설치·기기 변경 시에도 `relink_memberships_by_toss_key` RPC가 소유자 보관소 + 가족 공유 보관소 + 실제 호칭을 자동 복원.
2. **Layer 2 — 토스 네이티브 `Storage` + `Migration.getOriginStorage()`**:
   - Supabase Auth 세션(`refresh_token`), 활성 보관소 ID, 내 호칭, 온보딩/배너 확인 여부를 토스 네이티브 `Storage`에 이중 백업.
   - 구버전 업데이트 시 이전 오리진 `localStorage` 자동 이관 폴백 지원.
3. **Layer 3 — 6자리 영구 마스터 복구 코드 (`wii-xxxxxx`) & 1회용 초대 코드 (`inv-xxxxxx`)**:
   - 빈 홈 화면 복구 바로가기 카드 + 기존 유저 1회성 데이터 보호 안심 배너 제공.
   - 외부 공유 시 영구 코드 노출 없이 24시간 TTL 1회용 초대 코드로 안전 승인.

### 5.3 초저마찰 AI 등록 & 스마트 상태 관리 (`v1.2.0` ~ `v1.2.1`)
- **서랍 1컷 다중 AI 인식**: 사진 1장 → 최대 12개 품목 + `box_2d` 개별 사진 크롭 + 동의어/상황 태그 자동 추출 → 체크 선택·개별 상세 편집 후 원탭 일괄 등록 (4초 Undo + 홈 최근 목록 유동 확장).
- **중복 물건 실시간 감지**: 동일/유사 물건 등록 시 `[+N 합치기]` vs 별도 등록 선택 가드.
- **30일 스마트 휴지통**: 삭제 시 `deleted_at` 기록으로 30일 안전 보관, 원클릭 복원 및 자동 만료 정리.
- **`[보관 중 / 꺼냄]` 원탭 토글**: 홈 상단 `현재 꺼내 둔 물건` 브리핑(기본 3개 + `더보기 >`), 타인 꺼냄 반납 시 확인 모달, `최근 정리한 물건`과 중복 제외.
- **기기별 `📌 자주 찾는 물건` 핀 고정**: 보관소별 기기 로컬 저장(`wii_pinned_items_${groupId}`)으로 가족 각자 독립 고정, 삭제 시 자동 해제 및 Prune.
- **소유자 전용 CSV / JSON 백업 내보내기**: UTF-8 BOM 한글 호환 CSV 및 전체 구조 원본 JSON 생성, iOS 중복 파일 방지(`navigator.share({ files })`), 안드로이드 `[내 파일 > 다운로드]` 저장 안내.

### 5.4 신규 사용자 활성화 & 수익화(AdMob) 정책
1. **신규 사용자 활성화 패키지 (`v1.2.0` ~ `v1.2.1`)**:
   - 최초 방문 1페이지 **웰컴 모달**(`WelcomeModal.tsx`: 공식 아이콘, 개발자 진심, 핵심 4기능, 1컷 다중 직행 CTA).
   - 빈 홈 **`30초 첫 등록 가이드`** + 추천 퀵 칩(`🛂 여권` → 서재/책상 서랍, `💊 상비약` → 거실/구급함, `🔌 충전기 · 건전지` → 서재/책상 서랍).
   - `설정 > 30초 핵심 사용 가이드` 아코디언 바텀시트.
2. **사용자 친화적 전면 광고 정책 (`src/services/ads.ts`)**:
   - **활성 기준**: 등록 물건 **5개 미만** 면제 (`MIN_ITEMS_FOR_ADS = 5`).
   - **노출 빈도**: 물건 등록/수정 **4회**마다 1회 (`SAVE_EDIT_FREQUENCY = 4`), 검색 상세 조회 **5회**마다 1회 (`SEARCH_VIEW_FREQUENCY = 5`).
   - **쿨다운 & 프리로드**: 최소 **5분(300초)** 쿨다운 강제 + 백그라운드 `load → loaded → show` 프리로드 + 1초 사전 안내 토스트.
   - **12/26 광고 운영 정책 대응 (`v1.2.3-b00392`)**: `1005(광고 제한/회수)` 수신 시 해당 세션 광고 요청 전면 중단(Circuit Breaker), `1003(재고 부족)`·`failedToShow`·기타 오류·타임아웃 시 즉시 로딩 해제 및 **3분 백오프** 적용(자동 시나리오 6/6 검증 완료).
3. **토스 전환 지표 (`src/services/analytics.ts`)**:
   - `item_created`, `item_searched`, `expiry_viewed` 전환 추적 및 1/3/7번째 등록 시 14일 쿨다운 인앱 리뷰 요청.

---

## 6. 소스 코드 디렉토리 및 파일 역할 명세

```
where-is-it/
├── apps-in-toss.config.ts            # 토스 미니앱 공식 빌드 및 권한 설정
├── granite.config.ts                 # Granite 프레임워크 설정
├── package.json                      # React 19, TS 6, AIT SDK 의존성
├── src/
│   ├── App.tsx                       # 메인 오케스트레이터, 탭 라우팅, 웰컴/딥링크/뒤로가기 LIFO
│   ├── main.tsx                      # ReactDOM 진입점
│   ├── version.ts                    # 공식 릴리즈 버전(v1.3.0) 및 빌드 번호(b00393)
│   ├── index.css                     # 전역 스타일, 토스 HSL 디자인 토큰, 모바일 최적화
│   ├── supabase.ts                   # Supabase 클라이언트 + 토스 네이티브 Storage 세션 어댑터
│   ├── constants/
│   │   └── defaultData.ts            # 신규 보관소 현실 기본 공간·수납처(주방·거실·서재)
│   ├── components/
│   │   ├── HomeTab.tsx               # 안심 배너, Hero, D-Day, 꺼냄, 핀, 최근, 빈 홈 퀵스타트/복구
│   │   ├── ExploreTab.tsx            # 4단계 탐색, 선택 정리(일괄 이동/삭제), 그리드/리스트
│   │   ├── SearchTab.tsx             # 무한 스크롤, 공간 칩, 하이라이트, 최근 검색어/태그
│   │   ├── AddTab.tsx                # 단건 & 1컷 다중 AI, 중복 감지, 개별 크롭 미리보기
│   │   ├── SettingsTab.tsx           # 보관위치 ⋯ 관리, 가족 권한/초대, 복구, 휴지통, 백업, 가이드
│   │   ├── ItemDetailBottomSheet.tsx # 물건 상세, 꺼냄 바, 핀 버튼, [이동/수정/삭제] 3버튼
│   │   ├── QuickMoveItemSheet.tsx    # 공용 단건 물건 빠른 위치 이동 바텀시트
│   │   ├── EditLocationPicker.tsx    # 전 화면 공용 3단계 위치 선택기 (maxLevel 지원)
│   │   ├── CheckOutStatusBar.tsx     # [보관 중 / 꺼냄] 원탭 토글 & 타인 반납 확인 모달
│   │   ├── PinToggleButton.tsx       # 공용 기기별 📌 핀 토글 버튼
│   │   ├── WelcomeModal.tsx          # 신규 사용자 1페이지 웰컴 모달
│   │   ├── BottomSheet.tsx           # 공통 슬라이딩 바텀시트 컨테이너
│   │   └── ImagePickerBottomSheet.tsx # 카메라/앨범 분기 및 안드로이드 Base64 안전 디코딩
│   ├── contexts/
│   │   ├── AuthContext.tsx           # 토스 영구키 바인딩/재연결, 호칭 보호, 워크스페이스/권한
│   │   └── DataContext.tsx           # 전체 CRUD, 30일 휴지통, 선택 분배/통째 이동, 핀 관리
│   ├── services/
│   │   ├── nativeStorage.ts          # 토스 Storage, Migration.getOriginStorage, User.getAnonymousKey
│   │   ├── db.ts                     # Supabase & Local DB 통합 서비스
│   │   ├── aiVision.ts               # Gemini 단건 · 1컷 다중 · 수납처 인식 & 크롭
│   │   ├── ads.ts                    # Google AdMob 전면/보상형 광고 프리로드·쿨다운 엔진
│   │   └── analytics.ts              # 토스 Analytics & In-App Review 제어
│   ├── utils/
│   │   ├── backupExport.ts           # 소유자 전용 UTF-8 BOM CSV & JSON 백업 내보내기
│   │   ├── expiration.ts             # 유통기한 D-Day 계산 및 뱃지 유틸
│   │   ├── imageCompressor.ts        # 캔버스 1024px/512px 모바일 이미지 압축 유틸
│   │   ├── toast.ts                  # 커스텀 토스트, Undo 토스트, 확인/알림 모달
│   │   └── iconLoader.ts             # 공간 및 수납처 커스텀 아이콘 매핑
│   └── types/
│       └── index.ts                  # 데이터 모델 TypeScript 타입 정의
├── supabase/
│   ├── schema.sql                    # PostgreSQL DDL, RLS, 트리거, Security Definer RPC
│   └── functions/
│       └── recognize-item/
│           └── index.ts              # Gemini Vision 보안 프록시 Edge Function
└── docs/                             # 로드맵, 기술 명세서, 스토어 설명문, 버전별 Walkthrough
```

---

## 7. Phase 4 (`v1.3.0~`) 차기 확장 과제

`v1.2.2-b00390`에서 토스 영구 신원 바인딩(`User.getAnonymousKey`)을 선제 완료함에 따라, Phase 4는 **백업 복원 완성 · 앱 경량화 · 리텐션 극대화**에 집중합니다.

| 우선순위 | 차기 과제 | 상세 목표 |
| :---: | :--- | :--- |
| **P0 (복원)** | **JSON 백업 파일 가져오기(Import/복원)** | `v1.2.1`에서 내보낸 JSON 백업 파일을 불러와 현재 보관소에 병합 또는 복원하는 양방향 데이터 이식성 완성 |
| **P1 (성능)** | **이미지 WebP 압축 & 번들 코드 스플리팅** | 현재 단일 메인 청크(`~1,064 kB`)를 탭/시트 단위 동적 임포트로 분할하고, 업로드 이미지 WebP 변환으로 초기 로딩·트래픽 절감 |
| **P1 (리텐션)** | **소비기한·장기 꺼냄 리마인더 고도화** | 캘린더 일정 내보내기(iCal), 장기 꺼냄 물건(예: 7일 이상 미반납) 홈 리마인더, 실사용 지표 기반 온보딩 최적화 |
| **P2 (AI 확장)** | **영수증 OCR & 소비기한 텍스트 자동 추출** | 마트 영수증 장보기 일괄 등록 및 물건 뒷면 소비기한 날짜 OCR 자동 입력 |

---

## 8. 신규 기획 / AI 태스크 활용 가이드

새로운 기획이나 아키텍처 설계를 논의할 때는 본 문서(`v1.2.2-b00390`)를 컨텍스트로 제공하여 일관된 설계를 도출할 수 있습니다:

> **[권장 프롬프트 예시]**  
> "우리는 토스(Apps in Toss) 공식 미니앱 '아 찾았다 · 내 물건 찾기 (v1.2.2-b00390)'를 운영 중입니다. 첨부된 기술 명세서를 기반으로 [주제: 예 — JSON 백업 파일 Import 병합/충돌 해결 UX 및 로직 / Vite 코드 스플리팅 최적화 전략 / 소비기한·장기 꺼냄 리마인더 설계]에 대한 구체적인 구현 설계안을 제안해 주세요."
