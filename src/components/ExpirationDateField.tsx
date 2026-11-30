import React from 'react';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';

const triggerHaptic = (type: 'tickWeak' | 'tap' = 'tickWeak') => {
  try {
    generateHapticFeedback({ type });
  } catch {
    // 일반 브라우저 대응용 예외 처리
  }
};

const QUICK_PERIODS = [
  { label: '+1주', days: 7 },
  { label: '+1개월', months: 1 },
  { label: '+3개월', months: 3 },
  { label: '+6개월', months: 6 },
  { label: '+1년', months: 12 },
];

const formatDateYMD = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const computeOffsetDate = (period: { days?: number; months?: number }): string => {
  const d = new Date();
  if (period.days) {
    d.setDate(d.getDate() + period.days);
  }
  if (period.months) {
    d.setMonth(d.getMonth() + period.months);
  }
  return formatDateYMD(d);
};

interface ExpirationDateFieldProps {
  hasExpiration: boolean;
  expirationDate: string;
  onChangeHasExpiration: (has: boolean) => void;
  onChangeExpirationDate: (date: string) => void;
}

export const ExpirationDateField: React.FC<ExpirationDateFieldProps> = ({
  hasExpiration,
  expirationDate,
  onChangeHasExpiration,
  onChangeExpirationDate,
}) => {
  const handleToggle = () => {
    triggerHaptic('tickWeak');
    const next = !hasExpiration;
    onChangeHasExpiration(next);
    if (!next) {
      onChangeExpirationDate('');
    }
  };

  return (
    <div
      style={{
        padding: '12px 14px',
        background: 'var(--bg-subtle)',
        borderRadius: '10px',
        border: '1px solid var(--border-medium)',
        display: 'flex',
        flexDirection: 'column',
        gap: hasExpiration ? '10px' : '0px',
      }}
    >
      {/* 상단 1줄 헤더 + 토스 스타일 ON/OFF 스위치 */}
      <div
        onClick={handleToggle}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          cursor: 'pointer',
          userSelect: 'none',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
            유통기한 설정
          </span>
          {!hasExpiration && (
            <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
              알림을 받으려면 켜주세요
            </span>
          )}
        </div>

        {/* 토글 스위치 */}
        <button
          type="button"
          role="switch"
          aria-checked={hasExpiration}
          aria-label="유통기한 설정 토글"
          onClick={(e) => {
            e.stopPropagation();
            handleToggle();
          }}
          style={{
            width: '44px',
            height: '24px',
            borderRadius: '12px',
            border: 'none',
            background: hasExpiration ? 'var(--toss-blue)' : '#d1d6db',
            position: 'relative',
            cursor: 'pointer',
            padding: 0,
            flexShrink: 0,
            transition: 'background 0.2s ease',
          }}
        >
          <span
            style={{
              position: 'absolute',
              top: '2px',
              left: hasExpiration ? '22px' : '2px',
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              background: '#fff',
              boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
              transition: 'left 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
        </button>
      </div>

      {/* ON 상태: 날짜 선택창 + 원터치 빠른 기간 칩 */}
      {hasExpiration && (
        <>
          <input
            type="date"
            className="input-text"
            value={expirationDate}
            onChange={(e) => onChangeExpirationDate(e.target.value)}
            style={{
              minHeight: '42px',
              height: '42px',
              padding: '0 12px',
              fontSize: '14px',
              background: '#fff',
              boxSizing: 'border-box',
            }}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {QUICK_PERIODS.map((period) => {
              const targetDate = computeOffsetDate(period);
              const isSelected = expirationDate === targetDate;
              return (
                <button
                  key={period.label}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    onChangeExpirationDate(targetDate);
                  }}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '16px',
                    border: '1px solid',
                    borderColor: isSelected ? 'var(--toss-blue)' : 'var(--border-medium)',
                    background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                    color: isSelected ? 'var(--toss-blue)' : 'var(--text-secondary)',
                    fontSize: '12px',
                    fontWeight: isSelected ? '700' : '600',
                    cursor: 'pointer',
                  }}
                >
                  {period.label}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default ExpirationDateField;
