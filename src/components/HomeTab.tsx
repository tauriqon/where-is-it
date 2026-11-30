import React, { useState, useEffect, useMemo } from 'react';
import { useData } from '../contexts/DataContext';
import { Search, Archive, ChevronRight, Plus, Clock } from 'lucide-react';
import EmojiIcon from './EmojiIcon';
import BottomSheet from './BottomSheet';
import ItemDetailBottomSheet from './ItemDetailBottomSheet';
import { getDDay, getExpirationBadgeInfo } from '../utils/expiration';
import { trackExpiryViewed } from '../services/analytics';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';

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
  const { spaces, storages, sections, items, loading } = useData();

  // 유통기한 도래 물건 전체보기 바텀시트 열림 상태
  const [isExpirationSheetOpen, setIsExpirationSheetOpen] = useState(false);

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

  // 최근 활동(등록 또는 수정) 물건 찾기 (최신 활동순 최대 4개)
  const recentActivityItems = [...items]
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
    .sort((a, b) => b.latestTime - a.latestTime)
    .slice(0, 4);

  // 유통기한 도래 및 만료 물건 필터링 및 시급성 기반 스마트 정렬
  const notifyDays = (() => {
    const saved = localStorage.getItem('wii_expiration_notify_days');
    return saved ? parseInt(saved, 10) : 7;
  })();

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

  // 총 물건 수량 합계 및 공간별 물건 수 집계
  const totalQuantity = useMemo(
    () => items.reduce((sum, it) => sum + (it.quantity || 1), 0),
    [items]
  );

  const spaceItemCounts = useMemo(() => {
    const storageToSpace = new Map<string, string>();
    storages.forEach(st => storageToSpace.set(st.id, st.space_id));
    const sectionToSpace = new Map<string, string>();
    sections.forEach(sec => {
      const spId = storageToSpace.get(sec.storage_id);
      if (spId) sectionToSpace.set(sec.id, spId);
    });

    const counts = new Map<string, number>();
    items.forEach(it => {
      const spId = sectionToSpace.get(it.section_id);
      if (spId) counts.set(spId, (counts.get(spId) || 0) + 1);
    });
    return counts;
  }, [items, storages, sections]);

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
      {/* 1. 보관 현황 Hero 카드 (터치 시 해당 탭 이동) */}
      <div
        style={{
          background: 'linear-gradient(135deg, #f4f8ff 0%, #ffffff 55%, #f7faff 100%)',
          border: '1px solid rgba(49, 130, 246, 0.18)',
          borderRadius: '18px',
          padding: '14px 14px 12px 14px',
          marginBottom: '12px',
          boxShadow: '0 6px 20px rgba(49, 130, 246, 0.06)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', padding: '0 2px' }}>
          <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-secondary)', letterSpacing: '-0.2px' }}>
            우리 집 보관 현황
          </span>
          <span
            style={{
              fontSize: '11.5px',
              fontWeight: '700',
              color: 'var(--toss-blue)',
              background: 'rgba(49, 130, 246, 0.1)',
              padding: '2px 8px',
              borderRadius: '10px'
            }}
          >
            {items.length}종 등록됨
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tickWeak');
              onNavigateTab('search');
            }}
            style={{
              background: 'rgba(255, 255, 255, 0.85)',
              border: '1px solid rgba(49, 130, 246, 0.1)',
              borderRadius: '12px',
              padding: '10px 6px',
              textAlign: 'center',
              cursor: 'pointer'
            }}
          >
            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '3px', fontWeight: '600' }}>총 물건 수량</div>
            <div style={{ fontSize: '19px', fontWeight: '800', color: 'var(--toss-blue)', letterSpacing: '-0.3px' }}>{totalQuantity}개</div>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tickWeak');
              onNavigateTab('explore');
            }}
            style={{
              background: 'rgba(255, 255, 255, 0.85)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '10px 6px',
              textAlign: 'center',
              cursor: 'pointer'
            }}
          >
            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '3px', fontWeight: '600' }}>보관 공간</div>
            <div style={{ fontSize: '19px', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>{spaces.length}곳</div>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tickWeak');
              onNavigateTab('explore');
            }}
            style={{
              background: 'rgba(255, 255, 255, 0.85)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '12px',
              padding: '10px 6px',
              textAlign: 'center',
              cursor: 'pointer'
            }}
          >
            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '3px', fontWeight: '600' }}>등록된 수납처</div>
            <div style={{ fontSize: '19px', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>{storages.length}개</div>
          </button>
        </div>
      </div>

      {/* 2. 퀵 서치 + 빠른 등록 바 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: spaces.length > 0 ? '14px' : '20px' }}>
        <div 
          onClick={() => {
            triggerHaptic('tickWeak');
            onNavigateTab('search');
          }}
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: '#ffffff',
            padding: '12px 16px',
            borderRadius: '18px',
            border: '1.5px solid rgba(49, 130, 246, 0.22)',
            boxShadow: '0 4px 14px rgba(49, 130, 246, 0.07)',
            cursor: 'pointer'
          }}
        >
          <div className="animate-icon-pulse" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Search size={18} color="var(--toss-blue)" strokeWidth={2.5} style={{ flexShrink: 0 }} />
          </div>
          <span style={{ color: 'var(--text-secondary)', fontSize: '14.5px', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            어떤 물건을 찾고 계신가요?
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            onNavigateTab('add');
          }}
          style={{
            height: '46px',
            padding: '0 14px',
            borderRadius: '18px',
            border: 'none',
            background: 'var(--toss-blue)',
            color: '#fff',
            fontSize: '14px',
            fontWeight: '700',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            cursor: 'pointer',
            flexShrink: 0,
            boxShadow: '0 4px 12px rgba(49, 130, 246, 0.28)'
          }}
        >
          <Plus size={17} strokeWidth={2.6} />
          <span>등록</span>
        </button>
      </div>

      {/* 3. 우리 집 공간 바로가기 가로 스트립 */}
      {spaces.length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <div
            className="no-scrollbar"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              overflowX: 'auto',
              whiteSpace: 'nowrap',
              paddingBottom: '2px',
              WebkitOverflowScrolling: 'touch'
            }}
          >
            {spaces.map(sp => {
              const count = spaceItemCounts.get(sp.id) || 0;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    onNavigateTab('explore', { spaceId: sp.id });
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 12px',
                    borderRadius: '16px',
                    background: '#fff',
                    border: '1px solid var(--border-medium)',
                    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.02)',
                    cursor: 'pointer',
                    flexShrink: 0
                  }}
                >
                  <EmojiIcon icon={sp.icon} size={15} />
                  <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)' }}>{sp.name}</span>
                  <span style={{ fontSize: '12px', fontWeight: '700', color: count > 0 ? 'var(--toss-blue)' : 'var(--text-tertiary)' }}>{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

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

      {/* 5. 최근 활동 물건 (컴팩트 카드 + 상대 시간 + 전체 보기) */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h2 className="h2-title" style={{ fontSize: '18px', fontWeight: '700', margin: 0 }}>최근 활동 물건</h2>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tickWeak');
                onNavigateTab('search');
              }}
              style={{
                border: 'none',
                background: 'none',
                color: 'var(--text-tertiary)',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '2px',
                padding: '2px 0'
              }}
            >
              <span>전체</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>

        {recentActivityItems.length === 0 ? (
          <div 
            style={{
              background: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '40px 20px',
              textAlign: 'center',
              color: 'var(--text-tertiary)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Archive size={32} strokeWidth={1.5} />
            <span style={{ fontSize: '15px' }}>등록된 물건이 아직 없습니다.</span>
          </div>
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

      {/* 물건 상세 바텀시트 (홈 화면 유지 + 보관 위치 카드 클릭 시 탐색 이동) */}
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
    </div>
  );
};
export default HomeTab;
