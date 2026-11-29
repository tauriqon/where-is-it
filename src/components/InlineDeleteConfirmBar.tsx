import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';

const triggerHaptic = (type: 'tickWeak' | 'tap' | 'basicMedium' | 'error' = 'tickWeak') => {
  try {
    generateHapticFeedback({ type });
  } catch {
    // 일반 브라우저 대응용 예외 처리
  }
};

interface InlineDeleteConfirmBarProps {
  itemName?: string;
  durationSec?: number;
  onConfirmDelete: () => Promise<void> | void;
  onCancel: () => void;
}

/**
 * 바텀시트 하단 인라인 삭제 유예 바 (기본 5초)
 * - 카운트다운 종료 또는 [바로 삭제] 클릭 시 실제 삭제 실행
 * - [취소] 클릭 또는 컴포넌트 언마운트 시 안전하게 삭제 취소
 */
export const InlineDeleteConfirmBar: React.FC<InlineDeleteConfirmBarProps> = ({
  durationSec = 5,
  onConfirmDelete,
  onCancel,
}) => {
  const [remainingSec, setRemainingSec] = useState(durationSec);
  const [isDeleting, setIsDeleting] = useState(false);
  const [progressStarted, setProgressStarted] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const committedRef = useRef(false);
  const mountedRef = useRef(true);
  const onConfirmRef = useRef(onConfirmDelete);
  onConfirmRef.current = onConfirmDelete;

  const executeDelete = async () => {
    if (committedRef.current) return;
    committedRef.current = true;
    setIsDeleting(true);
    try {
      await onConfirmRef.current();
    } catch (err) {
      if (mountedRef.current) {
        committedRef.current = false;
        setIsDeleting(false);
      }
      throw err;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    committedRef.current = false;
    setRemainingSec(durationSec);
    setProgressStarted(false);

    const rafId = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!mountedRef.current) return;
        setProgressStarted(true);
        // 스크롤 영역 내부에 렌더링된 경우에도 즉시 가시 영역으로 자동 스크롤
        if (containerRef.current) {
          const scrollParent = containerRef.current.closest('.bottom-sheet-body');
          if (scrollParent) {
            scrollParent.scrollTo({ top: scrollParent.scrollHeight, behavior: 'smooth' });
          } else {
            containerRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
          }
        }
      });
    });

    const intervalId = setInterval(() => {
      if (!mountedRef.current || committedRef.current) return;
      setRemainingSec(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const timeoutId = setTimeout(() => {
      if (!mountedRef.current || committedRef.current) return;
      executeDelete().catch(() => {});
    }, durationSec * 1000);

    return () => {
      mountedRef.current = false;
      cancelAnimationFrame(rafId);
      clearInterval(intervalId);
      clearTimeout(timeoutId);
    };
  }, [durationSec]);

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        padding: '12px',
        borderRadius: '12px',
        background: '#fff5f5',
        border: '1px solid #ffd1d1',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--accent-red)' }}>
          {isDeleting ? '삭제하는 중...' : `${remainingSec}초 후 영구 삭제됩니다`}
        </span>
        <span style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', fontWeight: '600' }}>
          취소하면 그대로 유지돼요
        </span>
      </div>

      {/* 부드러운 카운트다운 진행 바 */}
      <div style={{ width: '100%', height: '3px', borderRadius: '2px', background: 'rgba(240, 68, 82, 0.16)', overflow: 'hidden' }}>
        <div
          style={{
            height: '100%',
            background: 'var(--accent-red)',
            width: isDeleting ? '0%' : (progressStarted ? '0%' : '100%'),
            transition: isDeleting ? 'width 0.15s ease' : `width ${durationSec * 1000}ms linear`,
          }}
        />
      </div>

      {/* [바로 삭제] / [취소] 버튼 */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          type="button"
          disabled={isDeleting}
          onClick={() => {
            triggerHaptic('basicMedium');
            executeDelete().catch(() => {});
          }}
          style={{
            flex: 1.4,
            minHeight: '42px',
            borderRadius: '10px',
            border: 'none',
            background: 'var(--accent-red)',
            color: '#fff',
            fontSize: '14px',
            fontWeight: '700',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            cursor: isDeleting ? 'default' : 'pointer',
            opacity: isDeleting ? 0.75 : 1,
          }}
        >
          {isDeleting ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              삭제 중...
            </>
          ) : (
            <>
              <Trash2 size={14} />
              바로 삭제
            </>
          )}
        </button>
        <button
          type="button"
          disabled={isDeleting}
          onClick={() => {
            triggerHaptic('tickWeak');
            committedRef.current = true;
            onCancel();
          }}
          style={{
            flex: 1,
            minHeight: '42px',
            borderRadius: '10px',
            border: '1px solid var(--border-medium)',
            background: '#fff',
            color: 'var(--text-primary)',
            fontSize: '14px',
            fontWeight: '700',
            cursor: isDeleting ? 'default' : 'pointer',
            opacity: isDeleting ? 0.5 : 1,
          }}
        >
          취소
        </button>
      </div>
    </div>
  );
};

export default InlineDeleteConfirmBar;
