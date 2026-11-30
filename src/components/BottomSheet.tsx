import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onBeforeClose?: () => boolean | Promise<boolean>;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  autoHeight?: boolean;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({ 
  isOpen, 
  onClose, 
  onBeforeClose,
  title, 
  subtitle, 
  footer,
  children,
  className = '',
  style,
  autoHeight = false
}) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const dragStartRef = useRef<{ y: number; time: number } | null>(null);
  const dragMovedRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [hasDraggedOnce, setHasDraggedOnce] = useState(false);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      setDragY(0);
      setIsDragging(false);
      setIsClosing(false);
      setHasDraggedOnce(false);
      dragStartRef.current = null;
      dragMovedRef.current = false;
      // 바텀시트가 새로 열릴 때(false -> true) 1회만 스크롤 최상단으로 초기화
      if (!wasOpenRef.current && bodyRef.current) {
        bodyRef.current.scrollTop = 0;
      }
      wasOpenRef.current = true;
    } else {
      document.body.style.overflow = '';
      wasOpenRef.current = false;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    }
    return () => {
      document.body.style.overflow = '';
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isClosing) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;

    dragStartRef.current = { y: e.clientY, time: performance.now() };
    dragMovedRef.current = false;
    setHasDraggedOnce(true);
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || isClosing) return;
    const deltaY = e.clientY - dragStartRef.current.y;
    if (Math.abs(deltaY) > 4) {
      dragMovedRef.current = true;
    }
    setDragY(Math.max(0, deltaY));
  };

  const closeGuardPendingRef = useRef(false);

  const requestClose = async (withSlideOut: boolean) => {
    if (isClosing || closeGuardPendingRef.current) return;
    if (onBeforeClose) {
      closeGuardPendingRef.current = true;
      try {
        const allowed = await onBeforeClose();
        if (!allowed) {
          setDragY(0);
          return;
        }
      } finally {
        closeGuardPendingRef.current = false;
      }
    }

    if (withSlideOut) {
      setIsClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onClose();
      }, 200);
    } else {
      onClose();
    }
  };

  const handleHeaderPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const elapsed = Math.max(1, performance.now() - dragStartRef.current.time);
    const deltaY = Math.max(0, e.clientY - dragStartRef.current.y);
    const velocityY = deltaY / elapsed; // px/ms

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    dragStartRef.current = null;
    setIsDragging(false);

    // 200px 이상 드래그하거나, 아래로 빠르게 던지는 플릭 제스처(50px 이상 이동) 시 닫기
    if (deltaY >= 200 || (velocityY >= 0.45 && deltaY >= 50)) {
      void requestClose(true);
    } else {
      setDragY(0);
    }
  };

  if (!isOpen) return null;

  // Stacking Context 탈출을 위해 모바일 폰 래퍼(.app-wrapper) 하단에 포털로 강제 주입
  const targetContainer = document.querySelector('.app-wrapper') || document.body;

  const backdropOpacity = isClosing
    ? 0
    : dragY > 0
      ? Math.max(0.15, 1 - dragY / 380)
      : undefined;

  const hasGestureTransform = isClosing || isDragging || dragY > 0 || hasDraggedOnce;

  const sheetTransformStyle: React.CSSProperties = isClosing
    ? {
        animation: 'none',
        transform: 'translateY(100%)',
        transition: 'transform 200ms cubic-bezier(0.32, 0.72, 0, 1)',
      }
    : isDragging
      ? {
          animation: 'none',
          transform: `translateY(${dragY}px)`,
          transition: 'none',
        }
      : hasGestureTransform
        ? {
            animation: 'none',
            transform: `translateY(${dragY}px)`,
            transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }
        : {};

  return createPortal(
    <div
      className="bottom-sheet-backdrop"
      style={
        hasGestureTransform
          ? {
              animation: 'none',
              opacity: backdropOpacity ?? 1,
              transition: isDragging ? 'none' : 'opacity 200ms ease-out',
            }
          : undefined
      }
      onClick={() => void requestClose(false)}
    >
      <div 
        className={`bottom-sheet ${autoHeight ? 'bottom-sheet--auto-height' : ''} ${className}`.trim()} 
        style={{ ...style, ...sheetTransformStyle }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 고정 상단 헤더 영역 (스크롤되지 않음, 아래로 당기거나 던져서 닫기 지원) */}
        <div
          className="bottom-sheet-header"
          style={{ touchAction: 'none', userSelect: 'none' }}
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerEnd}
          onPointerCancel={handleHeaderPointerEnd}
        >
          <div
            className="bottom-sheet-drag-handle"
            onClick={() => {
              if (dragMovedRef.current) {
                dragMovedRef.current = false;
                return;
              }
              void requestClose(false);
            }}
          />
          {title && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                {typeof title === 'string' ? (
                  <h3 className="h2-title" style={{ margin: 0, fontSize: '20px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {title}
                  </h3>
                ) : (
                  title
                )}
              </div>
              <button 
                type="button"
                onClick={() => void requestClose(false)} 
                className="bottom-sheet-close-btn"
                aria-label="닫기"
              >
                <X size={18} strokeWidth={2.2} />
              </button>
            </div>
          )}
          {subtitle && (
            <div style={{ fontSize: '13px', color: 'var(--text-tertiary)', marginTop: '8px' }}>
              {subtitle}
            </div>
          )}
        </div>

        {/* 스크롤 가능한 본문 영역 */}
        <div
          ref={bodyRef}
          className="bottom-sheet-body"
          style={footer ? { paddingBottom: '16px' } : undefined}
        >
          {children}
        </div>

        {/* 고정 하단 액션 푸터 영역 (스크롤되지 않음) */}
        {footer && (
          <div
            style={{
              flexShrink: 0,
              padding: '12px 24px max(20px, env(safe-area-inset-bottom)) 24px',
              background: 'rgba(255, 255, 255, 0.98)',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    targetContainer
  );
};
export default BottomSheet;
