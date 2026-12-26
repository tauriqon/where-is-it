import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useData } from '../contexts/DataContext';
import { Search, Archive, ChevronRight, Clock, Pin, Sparkles, KeyRound, ShieldCheck, X } from 'lucide-react';
import { nativeStorage, NATIVE_STORAGE_KEYS } from '../services/nativeStorage';
import EmojiIcon from './EmojiIcon';
import BottomSheet from './BottomSheet';
import { getDDay, getExpirationBadgeInfo } from '../utils/expiration';
import { trackExpiryViewed } from '../services/analytics';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';

const ItemDetailBottomSheet = React.lazy(() => import('./ItemDetailBottomSheet'));

const getCheckedOutElapsedDays = (checkedOutAt?: string | null): number | null => {
  if (!checkedOutAt) return null;
  const ts = new Date(checkedOutAt).getTime();
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.floor((Date.now() - ts) / (24 * 60 * 60 * 1000)));
};

const triggerHaptic = (type: 'tickWeak' | 'tap' = 'tickWeak') => {
  try {
    generateHapticFeedback({ type });
  } catch {}
};

const formatRelativeTime = (timestamp: number): string => {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return '방금';
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return '어제';
  if (diffDay < 7) return `${diffDay}일 전`;
  const d = new Date(timestamp);
  return `${d.getMonth() + 1}.${d.getDate()}`;
};

interface HomeTabProps {
  onNavigateTab: (tab: 'home' | 'explore' | 'add' | 'search' | 'settings', params?: any) => void;
  onZoomImage?: (url: string | null) => void;
  registerBackHandler?: (handler: () => boolean) => () => void;
}

export const HomeTab: React.FC<HomeTabProps> = ({ 
  onNavigateTab, 
  onZoomImage, 
  registerBackHandler
}) => {
  const { spaces, storages, sections, items, loading, pinnedItemIds, togglePinItem } = useData();

  // 유통기한 도래 물건 전체보기 바텀시트 열림 상태
  const [isExpirationSheetOpen, setIsExpirationSheetOpen] = useState(false);

  // 현재 꺼내 둔 물건 전체보기 바텀시트 열림 상태
  const [isCheckedOutSheetOpen, setIsCheckedOutSheetOpen] = useState(false);

  // 최근 정리한 물건 더보기 바텀시트 열림 상태 & 기간 필터 / 페이징
  const [isRecentSheetOpen, setIsRecentSheetOpen] = useState(false);
  const [recentPeriodFilter, setRecentPeriodFilter] = useState<'7d' | '30d' | 'all'>('30d');
  const [recentSheetVisibleCount, setRecentSheetVisibleCount] = useState(30);

  // [Phase 3 Step 9] 자주 찾는 물건(핀) 전체보기 바텀시트 열림 상태
  const [isPinnedSheetOpen, setIsPinnedSheetOpen] = useState(false);

  // [v1.2.2] 기존 유저 대상 1회성 데이터 보호 강화 안심 배너 (네이티브 Storage에 닫힘 영구 저장)
  const [showSafetyBanner, setShowSafetyBanner] = useState(false);

  useEffect(() => {
    if (loading || items.length === 0) {
      setShowSafetyBanner(false);
      return;
    }
    let cancelled = false;
    const checkSafetyBanner = async () => {
      try {
        if (localStorage.getItem(NATIVE_STORAGE_KEYS.SAFETY_BANNER_V122_SEEN) === '1') {
          if (!cancelled) setShowSafetyBanner(false);
          return;
        }
        const nativeDismissed = await nativeStorage.getItem(NATIVE_STORAGE_KEYS.SAFETY_BANNER_V122_SEEN);
        if (!cancelled) {
          if (nativeDismissed === '1') {
            try {
              localStorage.setItem(NATIVE_STORAGE_KEYS.SAFETY_BANNER_V122_SEEN, '1');
            } catch {}
            setShowSafetyBanner(false);
          } else {
            setShowSafetyBanner(true);
          }
        }
      } catch {
        // ignore storage errors
      }
    };
    void checkSafetyBanner();
    return () => {
      cancelled = true;
    };
  }, [loading, items.length]);

  const handleDismissSafetyBanner = () => {
    triggerHaptic('tickWeak');
    setShowSafetyBanner(false);
    void nativeStorage.setItem(NATIVE_STORAGE_KEYS.SAFETY_BANNER_V122_SEEN, '1');
  };

  // 물건 상세 바텀시트 열림 상태 (홈 화면 위에서 오버레이 팝업)
  const [viewItemId, setViewItemId] = useState<string | null>(null);
  const [isItemDetailOpen, setIsItemDetailOpen] = useState(false);

  // 안드로이드/토스 뒤로가기 시 바텀시트 우선 닫기 등록
  useEffect(() => {
    if (!registerBackHandler || !isExpirationSheetOpen) return;
    const unregister = registerBackHandler(() => {
      setIsExpirationSheetOpen(false);
      return true;
    });
    return unregister;
  }, [registerBackHandler, isExpirationSheetOpen]);

  useEffect(() => {
    if (!registerBackHandler || !isCheckedOutSheetOpen) return;
    const unregister = registerBackHandler(() => {
      setIsCheckedOutSheetOpen(false);
      return true;
    });
    return unregister;
  }, [registerBackHandler, isCheckedOutSheetOpen]);

  useEffect(() => {
    if (!registerBackHandler || !isRecentSheetOpen) return;
    const unregister = registerBackHandler(() => {
      setIsRecentSheetOpen(false);
      return true;
    });
    return unregister;
  }, [registerBackHandler, isRecentSheetOpen]);

  useEffect(() => {
    if (!registerBackHandler || !isPinnedSheetOpen) return;
    const unregister = registerBackHandler(() => {
      setIsPinnedSheetOpen(false);
      return true;
    });
    return unregister;
  }, [registerBackHandler, isPinnedSheetOpen]);

  // 최근 정리한 물건 노출 개수 (기본 6개, 1컷 다중 등록 직후에는 등록된 개수만큼 유동 확장)
  const recentDisplayLimit = (() => {
    try {
      const raw = localStorage.getItem('wii_home_recent_limit');
      const parsed = raw ? parseInt(raw, 10) : NaN;
      return Number.isFinite(parsed) && parsed > 6 ? parsed : 6;
    } catch {
      return 6;
    }
  })();

  // 최근 정리한(등록 또는 수정) 물건 전체 정렬 (최신순)
  // 지금 꺼내 둔 물건은 상단 브리핑 섹션에 별도 노출되므로 중복 제외
  const allRecentActivityItems = [...items]
    .filter((item) => !item.is_checked_out)
    .map((item) => {
      const createdTime = new Date(item.created_at).getTime();
      const updatedTime = item.updated_at ? new Date(item.updated_at).getTime() : 0;
      // 등록 직후 트리거에 의한 동시 업데이트(2초 이내)가 아닌, 실제 이후 수정된 경우 판별
      const isUpdated = updatedTime > createdTime + 2000;
      const latestTime = isUpdated ? updatedTime : createdTime;
      return {
        ...item,
        latestTime,
        isUpdated,
      };
    })
    .sort((a, b) => b.latestTime - a.latestTime);

  // 홈 화면 노출 개수 (기본 6개 / 다중 등록 시 유동 확장)
  const recentActivityItems = allRecentActivityItems.slice(0, recentDisplayLimit);

  // 바텀시트 기간 필터 계산 (최근 7일 / 최근 30일 / 전체)
  const nowTs = Date.now();
  const DAY_MS = 24 * 60 * 60 * 1000;
  const recent7dItems = allRecentActivityItems.filter((it) => nowTs - it.latestTime <= 7 * DAY_MS);
  const recent30dItems = allRecentActivityItems.filter((it) => nowTs - it.latestTime <= 30 * DAY_MS);
  const filteredRecentSheetItems =
    recentPeriodFilter === '7d'
      ? recent7dItems
      : recentPeriodFilter === '30d'
        ? recent30dItems
        : allRecentActivityItems;

  // 유통기한 도래 및 만료 물건 필터링 및 시급성 기반 스마트 정렬
  const notifyDays = (() => {
    const saved = localStorage.getItem('wii_expiration_notify_days');
    return saved ? parseInt(saved, 10) : 7;
  })();

  // [Phase 3 Step 6 + Phase 4] 지금 꺼내 둔 물건 목록 (7일+ 장기 미반납 우선 정렬)
  const checkedOutItems = [...items]
    .filter(it => Boolean(it.is_checked_out))
    .sort((a, b) => {
      const aDays = getCheckedOutElapsedDays(a.checked_out_at) ?? 0;
      const bDays = getCheckedOutElapsedDays(b.checked_out_at) ?? 0;
      const aOverdue = aDays >= 7;
      const bOverdue = bDays >= 7;
      if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
      const aTime = new Date(a.checked_out_at || a.updated_at || a.created_at).getTime();
      const bTime = new Date(b.checked_out_at || b.updated_at || b.created_at).getTime();
      return bTime - aTime;
    });

  // ItemDetailBottomSheet 1회 이상 열림 추적 (초기 번들 제외 + 닫힘 애니메이션 유지)
  const hasLoadedItemDetailRef = useRef(false);
  if (isItemDetailOpen) {
    hasLoadedItemDetailRef.current = true;
  }

  // [Phase 3 Step 9] 자주 찾는 물건 (기기별 핀 고정 순서 유지 + 삭제된 물건 자동 제외)
  const pinnedItems = pinnedItemIds
    .map((id) => items.find((it) => it.id === id))
    .filter((it): it is NonNullable<typeof it> => Boolean(it));

  const expirationImminentItems = [...items]
    .filter(it => it.expiration_date && getDDay(it.expiration_date) <= notifyDays)
    .sort((a, b) => {
      const ddayA = getDDay(a.expiration_date!);
      const ddayB = getDDay(b.expiration_date!);
      
      // 1순위: 만료(dday < 0) vs 만료 전(dday >= 0)
      const isExpiredA = ddayA < 0;
      const isExpiredB = ddayB < 0;
      if (isExpiredA && !isExpiredB) return -1;
      if (!isExpiredA && isExpiredB) return 1;

      // 2순위: D-Day 오름차순 (만료 그룹 내에서는 가장 오래된 것 우선, 임박 그룹 내에서는 D-Day 당일 우선)
      if (ddayA !== ddayB) {
        return ddayA - ddayB;
      }
      return a.name.localeCompare(b.name);
    });

  // 홈 화면에는 가장 시급한 상위 3개만 기본 노출
  const displayedExpirationItems = expirationImminentItems.slice(0, 3);

  // 소비기한 확인 지표 이벤트 (홈 탭 진입 시 임박 물건이 있는 경우)
  useEffect(() => {
    if (expirationImminentItems.length > 0) {
      trackExpiryViewed(expirationImminentItems.length).catch(e => console.warn(e));
    }
  }, [expirationImminentItems.length]);

  // 총 물건 수량 합계
  const totalQuantity = useMemo(
    () => items.reduce((sum, it) => sum + (it.quantity || 1), 0),
    [items]
  );

  // 물건의 전체 경로 구하기 (예: "안방 > 옷장 > 첫째 서랍")
  const getItemPath = (sectionId: string) => {
    const section = sections.find((s) => s.id === sectionId);
    if (!section) return '알 수 없는 세부위치';

    const storage = storages.find((st) => st.id === section.storage_id);
    if (!storage) return section.name;

    const space = spaces.find((sp) => sp.id === storage.space_id);
    if (!space) return `${storage.name} > ${section.name}`;

    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', verticalAlign: 'middle', flexWrap: 'wrap' }}>
        <EmojiIcon icon={space.icon} size={12} style={{ marginRight: '2px' }} />
        <span>{space.name}</span>
        <span style={{ color: 'var(--text-tertiary)', opacity: 0.7 }}>&gt;</span>
        <span>{storage.name}</span>
        <span style={{ color: 'var(--text-tertiary)', opacity: 0.7 }}>&gt;</span>
        <span>{section.name}</span>
      </span>
    );
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '320px', height: 'auto', gap: '12px' }}>
        <div style={{ width: '40px', height: '40px', border: '3px solid var(--toss-blue-light)', borderTopColor: 'var(--toss-blue)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
        <span style={{ fontSize: '15px', color: 'var(--text-secondary)' }}>데이터 불러오는 중...</span>
        <style>{`
          @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        `}</style>
      </div>
    );
  }

  return (
    <div className="page-transition">
      {/* 0. [v1.2.2] 기존 유저 1회성 데이터 보호 강화 안심 배너 */}
      {showSafetyBanner && (
        <div
          style={{
            background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)',
            border: '1px solid rgba(49, 130, 246, 0.22)',
            borderRadius: '16px',
            padding: '12px 13px',
            marginBottom: '12px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            boxShadow: '0 4px 12px rgba(49, 130, 246, 0.06)',
          }}
        >
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              background: '#ffffff',
              border: '1px solid rgba(49, 130, 246, 0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              marginTop: '1px',
            }}
          >
            <ShieldCheck size={18} color="var(--toss-blue)" strokeWidth={2.3} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.2px' }}>
                데이터 보호 기능이 강화되었어요
              </span>
              <button
                type="button"
                aria-label="안내 닫기"
                onClick={handleDismissSafetyBanner}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: '2px',
                  cursor: 'pointer',
                  color: 'var(--text-tertiary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '3px 0 8px 0', lineHeight: 1.45, wordBreak: 'keep-all' }}>
              이제 앱 업데이트 후에도 내 물건이 안전하게 유지돼요. 기기 변경을 대비해 영구 복구 코드도 한 번 확인해 두세요!
            </p>
            <button
              type="button"
              onClick={() => {
                handleDismissSafetyBanner();
                onNavigateTab('settings', { subPage: 'recovery' });
              }}
              style={{
                border: '1px solid rgba(49, 130, 246, 0.28)',
                background: '#ffffff',
                color: 'var(--toss-blue)',
                fontSize: '12px',
                fontWeight: '700',
                padding: '5px 10px',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <KeyRound size={13} />
              <span>영구 복구 코드 확인</span>
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}

      {/* 1. 보관 현황 Hero 카드 */}
      <div
        style={{
          background: 'linear-gradient(135deg, #f4f8ff 0%, #ffffff 55%, #f7faff 100%)',
          border: '1px solid rgba(49, 130, 246, 0.18)',
          borderRadius: '18px',
          padding: '14px 14px 12px 14px',
          marginBottom: '14px',
          boxShadow: '0 6px 20px rgba(49, 130, 246, 0.06)'
        }}
      >
        <div style={{ marginBottom: '10px', padding: '0 2px' }}>
          <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-secondary)', letterSpacing: '-0.2px' }}>
            우리 집 보관 현황
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.85)',
              border: '1px solid rgba(49, 130, 246, 0.1)',
              borderRadius: '12px',
              padding: '10px 6px',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '3px', fontWeight: '600' }}>총 물건 수량</div>
            <div style={{ fontSize: '19px', fontWeight: '800', color: 'var(--toss-blue)', letterSpacing: '-0.3px' }}>{totalQuantity}개</div>
          </div>

          <div
            style={{
              background: 'rgba(255, 255, 255, 0.85)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '10px 6px',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '3px', fontWeight: '600' }}>보관 공간</div>
            <div style={{ fontSize: '19px', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>{spaces.length}곳</div>
          </div>

          <div
            style={{
              background: 'rgba(255, 255, 255, 0.85)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '10px 6px',
              textAlign: 'center'
            }}
          >
            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '3px', fontWeight: '600' }}>등록된 수납처</div>
            <div style={{ fontSize: '19px', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>{storages.length}개</div>
          </div>
        </div>
      </div>

      {/* 2. 퀵 서치 바 */}
      <div 
        onClick={() => {
          triggerHaptic('tickWeak');
          onNavigateTab('search');
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          background: '#ffffff',
          padding: '13px 18px',
          borderRadius: '20px',
          border: '1.5px solid rgba(49, 130, 246, 0.22)',
          boxShadow: '0 4px 14px rgba(49, 130, 246, 0.07)',
          cursor: 'pointer',
          marginBottom: '20px'
        }}
      >
        <div className="animate-icon-pulse" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Search size={19} color="var(--toss-blue)" strokeWidth={2.5} style={{ flexShrink: 0 }} />
        </div>
        <span style={{ color: 'var(--text-secondary)', fontSize: '15px', fontWeight: '600', flex: 1 }}>
          어떤 물건을 찾고 계신가요?
        </span>
      </div>

      {/* 4. 유통기한 도래 물건 (컴팩트 카드 + 헤더 전체 보기) */}
      {expirationImminentItems.length > 0 && (
        <div style={{ marginBottom: '22px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <h2 className="h2-title" style={{ fontSize: '18px', fontWeight: '700', margin: 0 }}>유통기한 도래 물건</h2>
              <span style={{ 
                background: 'var(--accent-red)', 
                color: '#fff', 
                fontSize: '11.5px', 
                fontWeight: '700', 
                borderRadius: '10px', 
                padding: '1px 7px',
                display: 'inline-flex', 
                alignItems: 'center', 
                justifyContent: 'center' 
              }}>
                {expirationImminentItems.length}
              </span>
            </div>
            {expirationImminentItems.length > 3 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tickWeak');
                  setIsExpirationSheetOpen(true);
                }}
                style={{
                  border: 'none',
                  background: 'none',
                  color: 'var(--toss-blue)',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '2px',
                  padding: '2px 0'
                }}
              >
                <span>전체 보기</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            {displayedExpirationItems.map((item) => {
              const badge = getExpirationBadgeInfo(item.expiration_date!);
              
              return (
                <div 
                  key={item.id}
                  className="toss-card toss-card-interactive"
                  style={{ 
                    margin: 0, 
                    padding: '9px 12px', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    gap: '10px',
                    borderColor: badge.isExpired ? 'rgba(240, 68, 85, 0.25)' : 'var(--border-medium)'
                  }}
                  onClick={() => {
                    setViewItemId(item.id);
                    setIsItemDetailOpen(true);
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                    {item.image_url ? (
                      <img 
                        src={item.image_url} 
                        alt={item.name} 
                        style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} 
                      />
                    ) : (
                      <div style={{ width: '44px', height: '44px', borderRadius: '8px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '21px', flexShrink: 0 }}>
                        📦
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '2px' }}>
                        <h4 style={{ fontSize: '15.5px', fontWeight: '600', margin: 0, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                          {item.name}
                        </h4>
                        {item.is_private && (
                          <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', border: '1px solid rgba(49, 130, 246, 0.2)', padding: '1px 5px', borderRadius: '4px', flexShrink: 0 }}>
                            🔒 개인
                          </span>
                        )}
                        {item.quantity > 1 && (
                          <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)', background: 'var(--bg-input)', padding: '1px 5px', borderRadius: '4px', fontWeight: '700', flexShrink: 0 }}>
                            x{item.quantity}
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p style={{ 
                          fontSize: '12.5px', 
                          color: 'var(--text-secondary)', 
                          textOverflow: 'ellipsis', 
                          overflow: 'hidden', 
                          whiteSpace: 'nowrap',
                          margin: '1px 0 2px 0' 
                        }}>
                          {item.description}
                        </p>
                      )}
                      <p style={{ fontSize: '12.5px', color: 'var(--text-tertiary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', margin: 0 }}>
                        {getItemPath(item.section_id)}
                      </p>
                    </div>
                  </div>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px', flexShrink: 0 }}>
                    <span style={{ 
                      fontSize: '11px', 
                      fontWeight: '700', 
                      color: badge.color, 
                      background: badge.bg, 
                      border: badge.border,
                      padding: '2px 7px', 
                      borderRadius: '6px'
                    }}>
                      {badge.label}
                    </span>
                    <span style={{ fontSize: '10.5px', color: 'var(--text-tertiary)' }}>
                      {item.expiration_date}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4-2. 현재 꺼내 둔 물건 브리핑 (1개 이상일 때만 기본 3개 노출 + 4개 이상 시 더보기 바텀시트) */}
      {checkedOutItems.length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <h2 className="h2-title" style={{ fontSize: '18px', fontWeight: '700', margin: 0 }}>현재 꺼내 둔 물건</h2>
              <span style={{
                fontSize: '11.5px',
                fontWeight: '700',
                color: '#ea580c',
                background: '#ffedd5',
                padding: '2px 8px',
                borderRadius: '999px',
              }}>
                {checkedOutItems.length}
              </span>
            </div>
            {checkedOutItems.length > 3 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tickWeak');
                  setIsCheckedOutSheetOpen(true);
                }}
                style={{
                  border: 'none',
                  background: 'none',
                  color: '#ea580c',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '2px',
                  padding: '2px 0',
                }}
              >
                <span>더보기</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {checkedOutItems.slice(0, 3).map((item) => (
              <div
                key={`checkedout-${item.id}`}
                onClick={() => {
                  triggerHaptic('tap');
                  setViewItemId(item.id);
                  setIsItemDetailOpen(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '11px 14px',
                  borderRadius: '14px',
                  background: '#fff7ed',
                  border: '1px solid #fed7aa',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      style={{ width: '36px', height: '36px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0, background: '#fff' }}
                    />
                  ) : (
                    <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: '#ffedd5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                      📤
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span style={{ fontSize: '14px', fontWeight: '700', color: '#9a3412', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.name}
                      </span>
                      {item.checked_out_by && (
                        <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#c2410c', background: '#ffedd5', padding: '1px 6px', borderRadius: '5px', flexShrink: 0 }}>
                          {item.checked_out_by}
                        </span>
                      )}
                      {(() => {
                        const elapsedDays = getCheckedOutElapsedDays(item.checked_out_at);
                        if (elapsedDays === null || elapsedDays < 7) return null;
                        return (
                          <span style={{ fontSize: '10.5px', fontWeight: '800', color: '#dc2626', background: '#fee2e2', padding: '1px 6px', borderRadius: '5px', flexShrink: 0 }}>
                            {elapsedDays}일째 미반납
                          </span>
                        );
                      })()}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#c2410c', opacity: 0.85, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '1px' }}>
                      원래 위치: {getItemPath(item.section_id)}
                    </div>
                  </div>
                </div>
                <ChevronRight size={16} color="#ea580c" style={{ flexShrink: 0 }} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4-3. [Phase 3 Step 9] 자주 찾는 물건 📌 핀 고정 (가로 스크롤 컴팩트 카드, 1개 이상일 때만 노출) */}
      {pinnedItems.length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <h2 className="h2-title" style={{ fontSize: '18px', fontWeight: '700', margin: 0 }}>자주 찾는 물건</h2>
              <span style={{
                fontSize: '11.5px',
                fontWeight: '700',
                color: 'var(--toss-blue)',
                background: 'var(--toss-blue-light)',
                padding: '2px 8px',
                borderRadius: '999px',
              }}>
                {pinnedItems.length}
              </span>
            </div>
            {pinnedItems.length > 3 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tickWeak');
                  setIsPinnedSheetOpen(true);
                }}
                style={{
                  border: 'none',
                  background: 'none',
                  color: 'var(--toss-blue)',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '2px',
                  padding: '2px 0',
                }}
              >
                <span>더보기</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              gap: '8px',
              overflowX: 'auto',
              paddingBottom: '4px',
              WebkitOverflowScrolling: 'touch',
              scrollbarWidth: 'none',
            }}
          >
            {pinnedItems.map((item) => (
              <div
                key={`pinned-${item.id}`}
                onClick={() => {
                  triggerHaptic('tap');
                  setViewItemId(item.id);
                  setIsItemDetailOpen(true);
                }}
                style={{
                  minWidth: '146px',
                  maxWidth: '158px',
                  flexShrink: 0,
                  padding: '10px 11px',
                  borderRadius: '14px',
                  background: '#ffffff',
                  border: '1px solid rgba(49, 130, 246, 0.22)',
                  boxShadow: '0 2px 8px rgba(49, 130, 246, 0.05)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px' }}>
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      style={{ width: '38px', height: '38px', borderRadius: '8px', objectFit: 'cover', background: '#f8fafc', flexShrink: 0 }}
                    />
                  ) : (
                    <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                      📦
                    </div>
                  )}
                  {item.is_checked_out ? (
                    <span style={{ fontSize: '10px', fontWeight: '700', color: '#c2410c', background: '#ffedd5', border: '1px solid #fed7aa', padding: '1px 5px', borderRadius: '5px', flexShrink: 0 }}>
                      📤 꺼냄
                    </span>
                  ) : (
                    <Pin size={13} color="var(--toss-blue)" fill="var(--toss-blue)" style={{ flexShrink: 0, marginTop: '2px' }} />
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.name}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }}>
                    {getItemPath(item.section_id)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. 최근 정리한 물건 (컴팩트 카드 + 상대 시간 + 더보기 바텀시트) */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h2 className="h2-title" style={{ fontSize: '18px', fontWeight: '700', margin: 0 }}>최근 정리한 물건</h2>
          {allRecentActivityItems.length > recentDisplayLimit && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tickWeak');
                setRecentPeriodFilter(recent30dItems.length > 0 ? '30d' : 'all');
                setRecentSheetVisibleCount(30);
                setIsRecentSheetOpen(true);
              }}
              style={{
                border: 'none',
                background: 'none',
                color: 'var(--toss-blue)',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '2px',
                padding: '2px 0'
              }}
            >
              <span>더보기</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>

        {recentActivityItems.length === 0 ? (
          items.length === 0 ? (
            <div>
            <div
              style={{
                background: 'linear-gradient(180deg, #f4f8ff 0%, #ffffff 100%)',
                border: '1px solid rgba(49, 130, 246, 0.2)',
                borderRadius: '18px',
                padding: '22px 16px 18px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                30초 만에 첫 물건을 기록해 보세요!
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>
                서랍 사진 1장만 찍으면 AI가 여러 물건을 한 번에 정리해 드려요.
              </p>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onNavigateTab('add', { initialMode: 'multi' });
                }}
                style={{
                  width: '100%',
                  padding: '13px 14px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'var(--toss-blue)',
                  color: '#ffffff',
                  fontSize: '14.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 12px rgba(49, 130, 246, 0.22)',
                }}
              >
                <Sparkles size={16} />
                <span>서랍 사진 1장으로 AI 다중 등록</span>
              </button>

              <div style={{ width: '100%', marginTop: '2px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: '600', color: 'var(--text-tertiary)', marginBottom: '7px' }}>
                  또는 자주 잃어버리는 물건부터 바로 등록해 보세요
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px' }}>
                  {[
                    {
                      icon: '🛂',
                      label: '여권',
                      presetLocation: { spaceName: '서재', spaceIcon: '📚', storageName: '책상 서랍', storageIcon: '🗄️', sectionName: '1단' },
                    },
                    {
                      icon: '💊',
                      label: '상비약',
                      presetLocation: { spaceName: '거실', spaceIcon: '🛋️', storageName: '거실 수납장', storageIcon: '🗄️', sectionName: '구급함 · 상비약' },
                    },
                    {
                      icon: '🔌',
                      label: '충전기 · 건전지',
                      presetLocation: { spaceName: '서재', spaceIcon: '📚', storageName: '책상 서랍', storageIcon: '🗄️', sectionName: '2단' },
                    },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tickWeak');
                        onNavigateTab('add', { presetName: preset.label, presetLocation: preset.presetLocation });
                      }}
                      style={{
                        padding: '7px 11px',
                        borderRadius: '999px',
                        border: '1px solid var(--border-medium)',
                        background: '#ffffff',
                        color: 'var(--text-primary)',
                        fontSize: '12.5px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span>{preset.icon}</span>
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* [v1.2.2] 빈 보관소 복구 바로가기 안전장치 카드 */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onNavigateTab('settings', { subPage: 'recovery' });
              }}
              style={{
                width: '100%',
                marginTop: '10px',
                padding: '13px 14px',
                borderRadius: '16px',
                border: '1px solid var(--border-subtle)',
                background: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '10px',
                    background: 'var(--toss-blue-light)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <KeyRound size={17} color="var(--toss-blue)" strokeWidth={2.2} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)', letterSpacing: '-0.2px' }}>
                    이미 사용하던 보관소가 있으신가요?
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.4, wordBreak: 'keep-all' }}>
                    업데이트나 기기 변경으로 초기화되었다면 영구 복구 코드로 3초 만에 불러올 수 있어요.
                  </div>
                </div>
              </div>
              <ChevronRight size={16} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
            </button>
            </div>
          ) : (
            <div 
              style={{
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '32px 20px',
                textAlign: 'center',
                color: 'var(--text-tertiary)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <Archive size={28} strokeWidth={1.5} />
              <span style={{ fontSize: '14px' }}>현재 모든 물건이 꺼내 둔 상태예요.</span>
            </div>
          )
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            {recentActivityItems.map((item) => (
              <div 
                key={item.id}
                className="toss-card toss-card-interactive"
                style={{ 
                  margin: 0, 
                  padding: '9px 12px', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between',
                  gap: '10px' 
                }}
                onClick={() => {
                  setViewItemId(item.id);
                  setIsItemDetailOpen(true);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                  {item.image_url ? (
                    <img 
                      src={item.image_url} 
                      alt={item.name} 
                      style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} 
                    />
                  ) : (
                    <div style={{ width: '44px', height: '44px', borderRadius: '8px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '21px', flexShrink: 0 }}>
                      📦
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '2px' }}>
                      <h4 style={{ fontSize: '15.5px', fontWeight: '600', margin: 0, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                        {item.name}
                      </h4>
                      {item.is_private && (
                        <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', border: '1px solid rgba(49, 130, 246, 0.2)', padding: '1px 5px', borderRadius: '4px', flexShrink: 0 }}>
                          🔒 개인
                        </span>
                      )}
                      {item.is_checked_out && (
                        <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#c2410c', background: '#ffedd5', border: '1px solid #fed7aa', padding: '1px 5px', borderRadius: '4px', flexShrink: 0 }}>
                          📤 꺼냄
                        </span>
                      )}
                      {item.quantity > 1 && (
                        <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)', background: 'var(--bg-input)', padding: '1px 5px', borderRadius: '4px', fontWeight: '700', flexShrink: 0 }}>
                          x{item.quantity}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p style={{ 
                        fontSize: '12.5px', 
                        color: 'var(--text-secondary)', 
                        textOverflow: 'ellipsis', 
                        overflow: 'hidden', 
                        whiteSpace: 'nowrap',
                        margin: '1px 0 2px 0' 
                      }}>
                        {item.description}
                      </p>
                    )}
                    <p style={{ fontSize: '12.5px', color: 'var(--text-tertiary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', margin: 0 }}>
                      {getItemPath(item.section_id)}
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px' }}>
                    <span style={{ 
                      fontSize: '10.5px', 
                      fontWeight: '700', 
                      color: item.isUpdated ? 'var(--text-secondary)' : 'var(--toss-blue)', 
                      background: item.isUpdated ? 'var(--bg-input)' : 'var(--toss-blue-light)', 
                      padding: '1px 6px', 
                      borderRadius: '4px' 
                    }}>
                      {item.isUpdated ? '수정됨' : '신규'}
                    </span>
                    <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                      <Clock size={10} />
                      {formatRelativeTime(item.latestTime)}
                    </span>
                  </div>
                  <ChevronRight size={15} color="var(--text-tertiary)" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 유통기한 도래 물건 전체보기 바텀시트 */}
      <BottomSheet 
        isOpen={isExpirationSheetOpen} 
        onClose={() => setIsExpirationSheetOpen(false)}
        title={`유통기한 도래 물건 (${expirationImminentItems.length})`}
        subtitle="기한이 지났거나 임박한 순서대로 정렬되어 있습니다."
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {expirationImminentItems.map((item) => {
            const badge = getExpirationBadgeInfo(item.expiration_date!);
            
            return (
              <div 
                key={item.id}
                className="toss-card toss-card-interactive"
                style={{ 
                  margin: 0, 
                  padding: '12px 16px', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between',
                  gap: '12px',
                  borderColor: badge.isExpired ? 'rgba(240, 68, 85, 0.25)' : 'var(--border-medium)'
                }}
                onClick={() => {
                  setIsExpirationSheetOpen(false);
                  setViewItemId(item.id);
                  setIsItemDetailOpen(true);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                  {item.image_url ? (
                    <img 
                      src={item.image_url} 
                      alt={item.name} 
                      style={{ width: '48px', height: '48px', borderRadius: '10px', objectFit: 'contain', background: '#f8f9fa' }} 
                    />
                  ) : (
                    <div style={{ width: '48px', height: '48px', borderRadius: '10px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>
                      📦
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                      <h4 style={{ fontSize: '17px', fontWeight: '600', color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                        {item.name}
                      </h4>
                      {item.is_private && (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', border: '1px solid rgba(49, 130, 246, 0.2)', padding: '2px 5px', borderRadius: '4px', flexShrink: 0 }}>
                          🔒 개인
                        </span>
                      )}
                      {item.quantity > 1 && (
                        <span style={{ fontSize: '12px', color: 'var(--text-secondary)', background: 'var(--bg-input)', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                          x{item.quantity}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p style={{ 
                        fontSize: '13px', 
                        color: 'var(--text-secondary)', 
                        textOverflow: 'ellipsis', 
                        overflow: 'hidden', 
                        whiteSpace: 'nowrap',
                        margin: '2px 0 3px 0' 
                      }}>
                        {item.description}
                      </p>
                    )}
                    <p style={{ fontSize: '14px', color: 'var(--text-tertiary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                      {getItemPath(item.section_id)}
                    </p>
                  </div>
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0 }}>
                  <span style={{ 
                    fontSize: '11px', 
                    fontWeight: 'bold', 
                    color: badge.color, 
                    background: badge.bg, 
                    border: badge.border, 
                    padding: '3px 8px', 
                    borderRadius: '6px'
                  }}>
                    {badge.label}
                  </span>
                  <span style={{ fontSize: '10px', color: 'var(--text-tertiary)' }}>
                    기한: {item.expiration_date}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </BottomSheet>

      {/* 현재 꺼내 둔 물건 전체보기 바텀시트 */}
      <BottomSheet
        isOpen={isCheckedOutSheetOpen}
        onClose={() => setIsCheckedOutSheetOpen(false)}
        title={`현재 꺼내 둔 물건 (${checkedOutItems.length})`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {checkedOutItems.map((item) => (
            <div
              key={`checkedout-sheet-${item.id}`}
              onClick={() => {
                triggerHaptic('tap');
                setIsCheckedOutSheetOpen(false);
                setViewItemId(item.id);
                setIsItemDetailOpen(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '12px 14px',
                borderRadius: '14px',
                background: '#fff7ed',
                border: '1px solid #fed7aa',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0, background: '#fff' }}
                  />
                ) : (
                  <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: '#ffedd5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                    📤
                  </div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ fontSize: '15px', fontWeight: '700', color: '#9a3412', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name}
                    </span>
                    {item.checked_out_by && (
                      <span style={{ fontSize: '11px', fontWeight: '700', color: '#c2410c', background: '#ffedd5', padding: '1px 6px', borderRadius: '5px', flexShrink: 0 }}>
                        {item.checked_out_by}
                      </span>
                    )}
                    {(() => {
                      const elapsedDays = getCheckedOutElapsedDays(item.checked_out_at);
                      if (elapsedDays === null || elapsedDays < 7) return null;
                      return (
                        <span style={{ fontSize: '11px', fontWeight: '800', color: '#dc2626', background: '#fee2e2', padding: '1px 6px', borderRadius: '5px', flexShrink: 0 }}>
                          {elapsedDays}일째 미반납
                        </span>
                      );
                    })()}
                  </div>
                  <div style={{ fontSize: '12px', color: '#c2410c', opacity: 0.85, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }}>
                    원래 위치: {getItemPath(item.section_id)}
                  </div>
                </div>
              </div>
              <ChevronRight size={16} color="#ea580c" style={{ flexShrink: 0 }} />
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* 최근 정리한 물건 더보기 바텀시트 (기간 필터 + 30개 단위 페이징) */}
      <BottomSheet
        isOpen={isRecentSheetOpen}
        onClose={() => setIsRecentSheetOpen(false)}
        title={`최근 정리한 물건 (${filteredRecentSheetItems.length})`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* 기간 필터 칩 */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {([
              { key: '7d', label: '최근 7일', count: recent7dItems.length },
              { key: '30d', label: '최근 30일', count: recent30dItems.length },
              { key: 'all', label: '전체', count: allRecentActivityItems.length },
            ] as const).map((chip) => {
              const active = recentPeriodFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setRecentPeriodFilter(chip.key);
                    setRecentSheetVisibleCount(30);
                  }}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '999px',
                    border: active ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-light)',
                    background: active ? 'var(--toss-blue-light)' : '#f8fafc',
                    color: active ? 'var(--toss-blue)' : 'var(--text-secondary)',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  {chip.label} ({chip.count})
                </button>
              );
            })}
          </div>

          {filteredRecentSheetItems.length === 0 ? (
            <div style={{
              padding: '32px 16px',
              textAlign: 'center',
              color: 'var(--text-tertiary)',
              fontSize: '14px',
              background: '#f8fafc',
              borderRadius: '14px',
            }}>
              {recentPeriodFilter === '7d'
                ? '최근 7일 내 정리한 물건이 없어요.'
                : recentPeriodFilter === '30d'
                  ? '최근 30일 내 정리한 물건이 없어요.'
                  : '등록된 물건이 없어요.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {filteredRecentSheetItems.slice(0, recentSheetVisibleCount).map((item) => (
                <div
                  key={`recent-sheet-${item.id}`}
                  className="toss-card toss-card-interactive"
                  style={{
                    margin: 0,
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                  onClick={() => {
                    triggerHaptic('tap');
                    setIsRecentSheetOpen(false);
                    setViewItemId(item.id);
                    setIsItemDetailOpen(true);
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        style={{ width: '42px', height: '42px', borderRadius: '8px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }}
                      />
                    ) : (
                      <div style={{ width: '42px', height: '42px', borderRadius: '8px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', flexShrink: 0 }}>
                        📦
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '2px' }}>
                        <h4 style={{ fontSize: '15px', fontWeight: '600', margin: 0, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                          {item.name}
                        </h4>
                        {item.is_private && (
                          <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', border: '1px solid rgba(49, 130, 246, 0.2)', padding: '1px 5px', borderRadius: '4px', flexShrink: 0 }}>
                            🔒 개인
                          </span>
                        )}
                        {item.quantity > 1 && (
                          <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)', background: 'var(--bg-input)', padding: '1px 5px', borderRadius: '4px', fontWeight: '700', flexShrink: 0 }}>
                            x{item.quantity}
                          </span>
                        )}
                      </div>
                      <p style={{ fontSize: '12.5px', color: 'var(--text-tertiary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', margin: 0 }}>
                        {getItemPath(item.section_id)}
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                      <span style={{
                        fontSize: '10.5px',
                        fontWeight: '700',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: item.isUpdated ? 'var(--bg-input)' : 'var(--toss-blue-light)',
                        color: item.isUpdated ? 'var(--text-secondary)' : 'var(--toss-blue)',
                      }}>
                        {item.isUpdated ? '수정됨' : '신규'}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                        <Clock size={10} />
                        {formatRelativeTime(item.latestTime)}
                      </span>
                    </div>
                    <ChevronRight size={15} color="var(--text-tertiary)" />
                  </div>
                </div>
              ))}

              {filteredRecentSheetItems.length > recentSheetVisibleCount && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setRecentSheetVisibleCount((prev) => prev + 30);
                  }}
                  style={{
                    width: '100%',
                    padding: '11px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-medium)',
                    background: '#f8fafc',
                    color: 'var(--text-secondary)',
                    fontSize: '13.5px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    marginTop: '4px',
                  }}
                >
                  +30개 더 보기 (남은 {filteredRecentSheetItems.length - recentSheetVisibleCount}개)
                </button>
              )}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* [Phase 3 Step 9] 자주 찾는 물건 전체보기 바텀시트 */}
      <BottomSheet
        isOpen={isPinnedSheetOpen}
        onClose={() => setIsPinnedSheetOpen(false)}
        title={`자주 찾는 물건 (${pinnedItems.length})`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {pinnedItems.map((item) => (
            <div
              key={`pinned-sheet-${item.id}`}
              className="toss-card toss-card-interactive"
              style={{
                margin: 0,
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
              }}
              onClick={() => {
                triggerHaptic('tap');
                setIsPinnedSheetOpen(false);
                setViewItemId(item.id);
                setIsItemDetailOpen(true);
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                {item.image_url ? (
                  <img
                    src={item.image_url}
                    alt={item.name}
                    style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }}
                  />
                ) : (
                  <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                    📦
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '2px' }}>
                    <h4 style={{ fontSize: '15px', fontWeight: '600', margin: 0, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name}
                    </h4>
                    {item.is_checked_out && (
                      <span style={{ fontSize: '10px', fontWeight: '700', color: '#c2410c', background: '#ffedd5', border: '1px solid #fed7aa', padding: '1px 5px', borderRadius: '4px', flexShrink: 0 }}>
                        📤 꺼냄
                      </span>
                    )}
                  </div>
                  <p style={{ fontSize: '12px', color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
                    {getItemPath(item.section_id)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('tickWeak');
                  togglePinItem(item.id);
                }}
                style={{
                  border: '1px solid var(--border-medium)',
                  background: '#f8fafc',
                  color: 'var(--text-secondary)',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  padding: '5px 9px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                해제
              </button>
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* 물건 상세 바텀시트 (홈 화면 유지 + 최초 열기 시 지연 로딩) */}
      {(isItemDetailOpen || hasLoadedItemDetailRef.current) && (
        <Suspense fallback={null}>
          <ItemDetailBottomSheet
            isOpen={isItemDetailOpen}
            itemId={viewItemId}
            onClose={() => {
              setIsItemDetailOpen(false);
              setViewItemId(null);
            }}
            onZoomImage={onZoomImage}
            onNavigateToLocation={(sectionId) => {
              setIsItemDetailOpen(false);
              setViewItemId(null);
              onNavigateTab('explore', { sectionId });
            }}
            registerBackHandler={registerBackHandler}
          />
        </Suspense>
      )}
    </div>
  );
};
export default HomeTab;
