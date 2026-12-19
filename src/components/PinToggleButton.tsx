import React from 'react';
import { Pin } from 'lucide-react';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';
import { useData } from '../contexts/DataContext';
import { showToast } from '../utils/toast';
import type { Item } from '../types';

interface PinToggleButtonProps {
  item: Item;
}

const triggerHaptic = (type: 'tap' | 'success') => {
  try {
    generateHapticFeedback({ type });
  } catch {
    // ignore outside Toss webview
  }
};

/**
 * [Phase 3 Step 9] 물건 상세 바텀시트 공용 '자주 찾는 물건 📌 핀' 원탭 토글 바
 * 기기별 로컬 저장(방식 B)이므로 가족 각자 취향대로, 보기 전용 멤버도 자유롭게 고정 가능
 */
export const PinToggleButton: React.FC<PinToggleButtonProps> = ({ item }) => {
  const { isItemPinned, togglePinItem } = useData();
  const pinned = isItemPinned(item.id);

  const handleToggle = () => {
    triggerHaptic('tap');
    const nowPinned = togglePinItem(item.id);
    triggerHaptic('success');
    if (nowPinned) {
      showToast(`📌 "${item.name}"을(를) 내 홈 상단에 고정했어요.`, 2200, 'success');
    } else {
      showToast(`"${item.name}" 홈 고정을 해제했어요.`, 2000, 'info');
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        padding: '9px 14px',
        borderRadius: '14px',
        background: pinned ? '#eff6ff' : '#f8fafc',
        border: `1px solid ${pinned ? '#bfdbfe' : 'var(--border-light)'}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
        <div
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '50%',
            background: pinned ? '#dbeafe' : '#e2e8f0',
            color: pinned ? 'var(--toss-blue)' : 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Pin size={15} fill={pinned ? 'currentColor' : 'none'} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '13px', fontWeight: '700', color: pinned ? '#1d4ed8' : 'var(--text-primary)' }}>
            {pinned ? '내 홈 상단에 고정됨' : '자주 찾는 물건 고정'}
          </div>
          <div style={{ fontSize: '11.5px', color: pinned ? '#1e40af' : 'var(--text-tertiary)', opacity: 0.85, marginTop: '1px' }}>
            {pinned
              ? '홈 화면에서 1탭으로 바로 확인할 수 있어요'
              : '내 기기 홈 화면에 이 물건을 고정해 둘 수 있어요'}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={handleToggle}
        style={{
          flexShrink: 0,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '6px 12px',
          borderRadius: '10px',
          border: pinned ? '1px solid #93c5fd' : 'none',
          background: pinned ? '#ffffff' : 'var(--toss-blue)',
          color: pinned ? 'var(--toss-blue)' : '#ffffff',
          fontSize: '12.5px',
          fontWeight: '700',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <Pin size={12} fill={pinned ? 'currentColor' : 'none'} />
        <span>{pinned ? '고정 해제' : '고정'}</span>
      </button>
    </div>
  );
};

export default PinToggleButton;
