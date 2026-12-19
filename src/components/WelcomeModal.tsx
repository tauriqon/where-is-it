import React from 'react';
import { Sparkles, Camera, Search, Users, CalendarClock, ArrowRight } from 'lucide-react';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';

interface WelcomeModalProps {
  isOpen: boolean;
  onStartMultiScan: () => void;
  onBrowse: () => void;
}

const triggerHaptic = (type: 'tap' | 'tickWeak') => {
  try {
    generateHapticFeedback({ type });
  } catch {
    // ignore outside Toss webview
  }
};

/**
 * [v1.2.0 신규 사용자 활성화] 1페이지 웰컴 오버레이
 * - 공식 앱 아이콘, 개발자 진심 메시지(상단 배치), 핵심 기능 4가지, 1컷 다중 등록 직행 CTA
 */
export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  isOpen,
  onStartMultiScan,
  onBrowse,
}) => {
  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 11000,
        background: 'linear-gradient(180deg, #f3f8ff 0%, #ffffff 34%, #ffffff 100%)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 'max(22px, env(safe-area-inset-top)) 18px max(20px, env(safe-area-inset-bottom))',
        overflowY: 'auto',
        wordBreak: 'keep-all',
      }}
    >
      {/* 상단 브랜드 & 핵심 헤드라인 */}
      <div style={{ maxWidth: '420px', width: '100%', margin: '0 auto', paddingTop: '4px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
          <img
            src="/app-icon.png"
            alt="아 찾았다 · 내 물건 찾기"
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              objectFit: 'contain',
              flexShrink: 0,
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.08)',
            }}
          />
          <span style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
            아 찾았다 · 내 물건 찾기
          </span>
        </div>

        <h1
          style={{
            fontSize: '23px',
            fontWeight: '800',
            color: 'var(--text-primary)',
            lineHeight: 1.32,
            letterSpacing: '-0.6px',
            margin: '0 0 8px',
          }}
        >
          서랍 사진 1장만 찍으세요.
          <br />
          <span style={{ color: 'var(--toss-blue)' }}>AI가 알아서 정리</span>해 드려요
        </h1>

        <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 12px' }}>
          "어디 뒀더라?" 헤매는 시간을 5초로 줄여주는 우리 집 AI 물건 보관함이에요.
        </p>

        {/* 개발자 진정성 메시지 (기능 카드 상단 배치) */}
        <div
          style={{
            marginBottom: '14px',
            padding: '11px 13px',
            borderRadius: '13px',
            background: '#f4f8ff',
            border: '1px solid rgba(49, 130, 246, 0.16)',
            fontSize: '12px',
            color: 'var(--text-secondary)',
            lineHeight: 1.5,
          }}
        >
          <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>
            💬 실생활에서 꼭 필요해서 직접 만들기 시작했어요.
          </span>
          <br />
          직접 쓰면서 느낀 불편함을 하나씩 다듬고 있으며, 앞으로도 더 편하고 유용한 기능을 계속 추가해 나갈 예정이에요!
        </div>

        {/* 핵심 가치 4가지 카드 (통일된 테두리 & keep-all 줄바꿈) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '11px',
              padding: '11px 13px',
              borderRadius: '14px',
              background: '#ffffff',
              border: '1px solid rgba(49, 130, 246, 0.24)',
              boxShadow: '0 3px 10px rgba(49, 130, 246, 0.05)',
            }}
          >
            <div style={{ width: '36px', height: '36px', borderRadius: '11px', background: 'var(--toss-blue-light)', color: 'var(--toss-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Camera size={18} />
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                서랍 1컷 AI 다중 등록
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '1px', lineHeight: 1.4 }}>
                사진 1장으로 여러 물건과 개별 사진·태그를 한 번에 등록해요
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '11px',
              padding: '11px 13px',
              borderRadius: '14px',
              background: '#ffffff',
              border: '1px solid #e6edf5',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.02)',
            }}
          >
            <div style={{ width: '36px', height: '36px', borderRadius: '11px', background: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Search size={18} />
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                정확한 이름 몰라도 바로 검색
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '1px', lineHeight: 1.4 }}>
                AI 동의어·상황 태그로 생각나는 말만 쳐도 바로 찾아요
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '11px',
              padding: '11px 13px',
              borderRadius: '14px',
              background: '#ffffff',
              border: '1px solid #e6edf5',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.02)',
            }}
          >
            <div style={{ width: '36px', height: '36px', borderRadius: '11px', background: '#fef2f2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <CalendarClock size={18} />
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                소비기한 D-Day 임박 관리
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '1px', lineHeight: 1.4 }}>
                상비약·식품·소모품의 기한을 홈에서 놓치지 않고 미리 챙겨요
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '11px',
              padding: '11px 13px',
              borderRadius: '14px',
              background: '#ffffff',
              border: '1px solid #e6edf5',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.02)',
            }}
          >
            <div style={{ width: '36px', height: '36px', borderRadius: '11px', background: '#fff7ed', color: '#ea580c', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Users size={18} />
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                가족 실시간 공유 &amp; 꺼냄 표시
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '1px', lineHeight: 1.4 }}>
                온 가족이 함께 쓰고, 누가 꺼내 갔는지도 홈에서 바로 확인해요
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 하단 CTA 버튼 */}
      <div style={{ maxWidth: '420px', width: '100%', margin: '18px auto 0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            onStartMultiScan();
          }}
          style={{
            width: '100%',
            padding: '14px 16px',
            borderRadius: '14px',
            border: 'none',
            background: 'var(--toss-blue)',
            color: '#ffffff',
            fontSize: '15px',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px',
            boxShadow: '0 6px 16px rgba(49, 130, 246, 0.25)',
          }}
        >
          <Sparkles size={16} />
          <span>지금 서랍 1장 찍어보기</span>
          <ArrowRight size={16} />
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('tickWeak');
            onBrowse();
          }}
          style={{
            width: '100%',
            padding: '10px',
            borderRadius: '12px',
            border: 'none',
            background: 'transparent',
            color: 'var(--text-secondary)',
            fontSize: '13.5px',
            fontWeight: '600',
            cursor: 'pointer',
          }}
        >
          먼저 홈 화면 둘러보기
        </button>
      </div>
    </div>
  );
};

export default WelcomeModal;
