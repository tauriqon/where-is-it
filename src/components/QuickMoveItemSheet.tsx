import React, { useState, useEffect } from 'react';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';
import { useData } from '../contexts/DataContext';
import { showToast } from '../utils/toast';
import BottomSheet from './BottomSheet';
import EditLocationPicker from './EditLocationPicker';
import type { Item } from '../types';

interface QuickMoveItemSheetProps {
  item: Item | null;
  onClose: () => void;
  onMoved?: (targetSectionId: string) => void;
}

const triggerHaptic = (type: 'tap' | 'tickWeak' | 'success' | 'warning') => {
  try {
    generateHapticFeedback({ type: type === 'warning' ? 'wiggle' : type });
  } catch {
    // ignore outside Toss webview
  }
};

/**
 * [Phase 3 Step 8 UX 통일] 물건 상세 바텀시트 공용 '빠른 위치 이동' 바텀시트
 * 등록·수정과 동일한 EditLocationPicker를 사용해 100% 일관된 UX 제공
 */
export const QuickMoveItemSheet: React.FC<QuickMoveItemSheetProps> = ({
  item,
  onClose,
  onMoved,
}) => {
  const { spaces, storages, sections, moveItemsToSection } = useData();
  const [targetSpaceId, setTargetSpaceId] = useState('');
  const [targetStorageId, setTargetStorageId] = useState('');
  const [targetSectionId, setTargetSectionId] = useState('');
  const [isMoving, setIsMoving] = useState(false);

  useEffect(() => {
    if (!item) return;
    // 기본값: 물건의 현재 위치(공간 > 수납처 > 세부위치)로 세팅
    const curSec = sections.find((sec) => sec.id === item.section_id);
    const curSt = curSec ? storages.find((st) => st.id === curSec.storage_id) : undefined;
    if (curSec && curSt) {
      setTargetSpaceId(curSt.space_id);
      setTargetStorageId(curSt.id);
      setTargetSectionId(curSec.id);
    } else if (sections.length > 0) {
      const firstSec = sections[0];
      const firstSt = storages.find((st) => st.id === firstSec.storage_id);
      setTargetSpaceId(firstSt?.space_id || '');
      setTargetStorageId(firstSt?.id || '');
      setTargetSectionId(firstSec.id);
    }
  }, [item?.id, item?.section_id]);

  const isSameAsCurrent = Boolean(item && targetSectionId === item.section_id);

  const currentPath = (() => {
    if (!item) return '';
    const sec = sections.find((s) => s.id === item.section_id);
    const st = storages.find((s) => s.id === sec?.storage_id);
    const sp = spaces.find((s) => s.id === st?.space_id);
    return [sp?.name, st?.name, sec?.name].filter(Boolean).join(' > ');
  })();

  const handleConfirmMove = async () => {
    if (!item || !targetSectionId || isSameAsCurrent || isMoving) return;
    triggerHaptic('tap');
    setIsMoving(true);
    try {
      await moveItemsToSection([item.id], targetSectionId);
      const destSec = sections.find((s) => s.id === targetSectionId);
      const destSt = storages.find((s) => s.id === destSec?.storage_id);
      const destSp = spaces.find((s) => s.id === destSt?.space_id);
      const destPath = [destSp?.name, destSt?.name, destSec?.name].filter(Boolean).join(' > ');
      triggerHaptic('success');
      showToast(`📦 "${item.name}"을(를) "${destPath || '선택한 위치'}"로 옮겼어요!`, 2600, 'success');
      onMoved?.(targetSectionId);
      onClose();
    } catch (err: any) {
      triggerHaptic('warning');
      showToast(err?.message || '위치 이동에 실패했어요. 잠시 후 다시 시도해 주세요.', 3000, 'warning');
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <BottomSheet
      isOpen={Boolean(item)}
      onClose={() => {
        if (!isMoving) onClose();
      }}
      title="물건 위치 이동"
      footer={
        item ? (
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              disabled={isMoving}
              onClick={onClose}
              style={{
                flex: 1,
                padding: '12px',
                borderRadius: '12px',
                border: 'none',
                background: '#f1f5f9',
                color: 'var(--text-secondary)',
                fontSize: '14px',
                fontWeight: '700',
                cursor: isMoving ? 'not-allowed' : 'pointer',
              }}
            >
              취소
            </button>
            <button
              type="button"
              disabled={isMoving || !targetSectionId || isSameAsCurrent}
              onClick={handleConfirmMove}
              style={{
                flex: 1.6,
                padding: '12px',
                borderRadius: '12px',
                border: 'none',
                background: 'var(--toss-blue)',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: '700',
                cursor: isMoving || !targetSectionId || isSameAsCurrent ? 'not-allowed' : 'pointer',
                opacity: isMoving || !targetSectionId || isSameAsCurrent ? 0.5 : 1,
              }}
            >
              {isMoving ? '이동 중...' : '여기로 이동'}
            </button>
          </div>
        ) : undefined
      }
    >
      {item && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingBottom: '4px' }}>
          {/* 현재 물건 및 위치 요약 */}
          <div style={{
            padding: '10px 12px',
            borderRadius: '12px',
            background: '#f8fafc',
            border: '1px solid var(--border-light)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}>
            {item.image_url ? (
              <img
                src={item.image_url}
                alt={item.name}
                style={{ width: '36px', height: '36px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0, background: '#fff' }}
              />
            ) : (
              <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', flexShrink: 0 }}>
                📦
              </div>
            )}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.name}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }}>
                현재 위치: {currentPath || '알 수 없음'}
              </div>
            </div>
          </div>

          {/* 등록·수정과 동일한 EditLocationPicker */}
          <EditLocationPicker
            spaceId={targetSpaceId}
            storageId={targetStorageId}
            sectionId={targetSectionId}
            onChangeSpaceId={setTargetSpaceId}
            onChangeStorageId={setTargetStorageId}
            onChangeSectionId={setTargetSectionId}
            isExpanded={true}
            onExpandedChange={() => {}}
            alwaysExpanded={true}
          />

          {isSameAsCurrent && (
            <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', textAlign: 'center', marginTop: '-4px' }}>
              현재 위치와 다른 위치를 선택해 주세요.
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
};

export default QuickMoveItemSheet;
