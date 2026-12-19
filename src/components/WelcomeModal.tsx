import React from 'react';
import { Sparkles, Camera, Search, Users, ArrowRight } from 'lucide-react';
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
 * - 최초 방문 시 30초 안에 앱의 핵심 가치를 전달하고 '1컷 다중 등록'으로 직행 유도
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
        background: 'linear-gradient(180deg, #f3f8ff 0%, #ffffff 38%, #ffffff 100%)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 'max(28px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom))',
        overflowY: 'auto',
      }}
    >
      {/* 상단 브랜드 & 핵심 헤드라인 */}
      <div style={{ maxWidth: '420px', width: '100%', margin: '0 auto', paddingTop: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              background: 'var(--toss-blue)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '17px',
              boxShadow: '0 3px 8px rgba(49, 130, 246, 0.25)',
            }}
          >
            🏠
          </div>
          <span style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
            아 찾았다 · 내 물건 찾기
          </span>
        </div>

        <h1
          style={{
            fontSize: '25px',
            fontWeight: '800',
            color: 'var(--text-primary)',
            lineHeight: 1.32,
            letterSpacing: '-0.6px',
            margin: '0 0 10px',
          }}
        >
          서랍 사진 1장만 찍으세요.
          <br />
          <span style={{ color: 'var(--toss-blue)' }}>AI가 알아서 정리</span>해 드려요
        </h1>

        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 22px' }}>
          "어디 뒀더라?" 헤매는 시간을 5초로 줄여주는
          <br />
          우리 집 초간단 AI 물건 보관함이에요.
        </p>

        {/* 핵심 가치 3줄 카드 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '13px 14px',
              borderRadius: '16px',
              background: '#ffffff',
              border: '1px solid rgba(49, 130, 246, 0.16)',
              boxShadow: '0 4px 12px rgba(49, 130, 246, 0.05)',
            }}
          >
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'var(--toss-blue-light)', color: 'var(--toss-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Camera size={20} />
            </div>
            <div>
              <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                서랍 1컷 AI 다중 등록
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.4 }}>
                서랍·선반 사진 1장으로 여러 물건과 사진·태그를 한 번에 등록해요
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '13px 14px',
              borderRadius: '16px',
              background: '#ffffff',
              border: '1px solid var(--border-light)',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)',
            }}
          >
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Search size={20} />
            </div>
            <div>
              <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                정확한 이름 몰라도 바로 검색
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.4 }}>
                AI가 붙여준 동의어·상황 태그로 생각나는 말만 쳐도 바로 찾아요
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '13px 14px',
              borderRadius: '16px',
              background: '#ffffff',
              border: '1px solid var(--border-light)',
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)',
            }}
          >
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: '#fff7ed', color: '#ea580c', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Users size={20} />
            </div>
            <div>
              <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                가족 실시간 공유 &amp; 꺼냄 표시
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.4 }}>
                초대 코드로 온 가족이 함께 쓰고, 누가 꺼내 갔는지도 한눈에 확인해요
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 하단 CTA 버튼 */}
      <div style={{ maxWidth: '420px', width: '100%', margin: '24px auto 0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            onStartMultiScan();
          }}
          style={{
            width: '100%',
            padding: '15px 16px',
            borderRadius: '14px',
            border: 'none',
            background: 'var(--toss-blue)',
            color: '#ffffff',
            fontSize: '15.5px',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px',
            boxShadow: '0 6px 16px rgba(49, 130, 246, 0.25)',
          }}
        >
          <Sparkles size={17} />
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
            padding: '12px',
            borderRadius: '12px',
            border: 'none',
            background: 'transparent',
            color: 'var(--text-secondary)',
            fontSize: '14px',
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
