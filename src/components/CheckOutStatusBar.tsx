import React, { useState } from 'react';
import { PackageCheck, ArrowUpRight, RotateCcw } from 'lucide-react';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { showToast } from '../utils/toast';
import type { Item } from '../types';

interface CheckOutStatusBarProps {
  item: Item;
}

const triggerHaptic = (type: 'tap' | 'success' | 'warning') => {
  try {
    generateHapticFeedback({ type: type === 'warning' ? 'wiggle' : type });
  } catch {
    // ignore outside Toss webview
  }
};

/**
 * [Phase 3 Step 6] 물건 상세 바텀시트 공통 '[보관 중 / 꺼냄]' 원탭 상태 토글 바
 */
export const CheckOutStatusBar: React.FC<CheckOutStatusBarProps> = ({ item }) => {
  const { toggleItemCheckOut } = useData();
  const { user, activeGroupMembers, canEditItems } = useAuth();
  const [isToggling, setIsToggling] = useState(false);

  const isCheckedOut = Boolean(item.is_checked_out);
  const actorName =
    activeGroupMembers.find(m => m.user_id === user?.id)?.user_name?.trim() || null;

  const handleToggle = async () => {
    if (!canEditItems || isToggling) return;
    triggerHaptic('tap');
    try {
      setIsToggling(true);
      const updated = await toggleItemCheckOut(item.id, actorName);
      triggerHaptic('success');
      if (updated.is_checked_out) {
        showToast(`📤 "${item.name}"을(를) 꺼내 사용 중으로 표시했어요.`, 2400, 'info');
      } else {
        showToast(`📦 "${item.name}"을(를) 제자리로 돌려놓았어요!`, 2400, 'success');
      }
    } catch (err: any) {
      console.warn('[CheckOut] Toggle failed:', err);
      triggerHaptic('warning');
      showToast(err?.message || '상태 변경에 실패했어요. 잠시 후 다시 시도해 주세요.', 2800, 'warning');
    } finally {
      setIsToggling(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        padding: '10px 14px',
        borderRadius: '14px',
        background: isCheckedOut ? '#fff7ed' : '#f0fdf4',
        border: `1px solid ${isCheckedOut ? '#fed7aa' : '#bbf7d0'}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: isCheckedOut ? '#ffedd5' : '#dcfce7',
            color: isCheckedOut ? '#ea580c' : '#16a34a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {isCheckedOut ? <ArrowUpRight size={17} /> : <PackageCheck size={17} />}
        </div>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '13.5px',
              fontWeight: '700',
              color: isCheckedOut ? '#c2410c' : '#15803d',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              flexWrap: 'wrap',
            }}
          >
            <span>{isCheckedOut ? '꺼내 사용 중' : '제자리에 보관 중'}</span>
            {isCheckedOut && item.checked_out_by && (
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: '700',
                  background: '#ffedd5',
                  color: '#9a3412',
                  padding: '1px 6px',
                  borderRadius: '6px',
                }}
              >
                {item.checked_out_by}
              </span>
            )}
          </div>
          <div style={{ fontSize: '11.5px', color: isCheckedOut ? '#9a3412' : '#166534', opacity: 0.85, marginTop: '1px' }}>
            {isCheckedOut
              ? '다 쓰셨다면 제자리로 돌려놓아 주세요'
              : '지금 꺼내 쓰실 거라면 1탭으로 표시해 보세요'}
          </div>
        </div>
      </div>

      {canEditItems && (
        <button
          type="button"
          disabled={isToggling}
          onClick={handleToggle}
          style={{
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '7px 12px',
            borderRadius: '10px',
            border: 'none',
            background: isCheckedOut ? '#ea580c' : '#16a34a',
            color: '#ffffff',
            fontSize: '12.5px',
            fontWeight: '700',
            cursor: isToggling ? 'not-allowed' : 'pointer',
            opacity: isToggling ? 0.65 : 1,
            whiteSpace: 'nowrap',
          }}
        >
          {isCheckedOut ? (
            <>
              <RotateCcw size={13} />
              <span>제자리로</span>
            </>
          ) : (
            <>
              <ArrowUpRight size={13} />
              <span>꺼내기</span>
            </>
          )}
        </button>
      )}
    </div>
  );
};

export default CheckOutStatusBar;
