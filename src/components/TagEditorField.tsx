import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';

const triggerHaptic = (type: 'tickWeak' | 'tap' = 'tickWeak') => {
  try {
    generateHapticFeedback({ type });
  } catch {
    // 일반 브라우저 대응용 예외 처리
  }
};

interface TagEditorFieldProps {
  tags: string[];
  tagInput: string;
  allTags: string[];
  onChangeTags: (tags: string[]) => void;
  onChangeTagInput: (val: string) => void;
}

export const TagEditorField: React.FC<TagEditorFieldProps> = ({
  tags,
  tagInput,
  allTags,
  onChangeTags,
  onChangeTagInput,
}) => {
  const [isExistingOpen, setIsExistingOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const commitInput = () => {
    const clean = tagInput.replace(/^#/, '').trim();
    if (!clean) return;
    if (!tags.includes(clean)) {
      onChangeTags([...tags, clean]);
    }
    onChangeTagInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      triggerHaptic('tickWeak');
      commitInput();
    }
  };

  const handleRemoveTag = (target: string) => {
    triggerHaptic('tickWeak');
    onChangeTags(tags.filter(t => t !== target));
  };

  // 이미 선택된 태그는 제외하여 위·아래 중복 노출 방지
  const unselectedTags = useMemo(() => {
    return allTags.filter(t => !tags.includes(t));
  }, [allTags, tags]);

  const query = tagInput.replace(/^#/, '').trim().toLowerCase();
  const matchedTags = useMemo(() => {
    if (!query) return unselectedTags;
    return unselectedTags.filter(t => t.toLowerCase().includes(query));
  }, [unselectedTags, query]);

  return (
    <div
      style={{
        padding: '12px 14px',
        background: 'var(--bg-subtle)',
        borderRadius: '10px',
        border: '1px solid var(--border-medium)',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      {/* 심플 헤더 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <label className="form-label" style={{ margin: 0, fontSize: '14px' }}>
          태그
        </label>
        {tags.length > 0 && (
          <span
            style={{
              fontSize: '11.5px',
              fontWeight: '700',
              color: 'var(--toss-blue)',
              background: 'var(--toss-blue-light)',
              padding: '1px 7px',
              borderRadius: '10px',
            }}
          >
            {tags.length}
          </span>
        )}
      </div>

      {/* 선택된 태그 칩 (#태그 ×) */}
      {tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {tags.map(t => (
            <span
              key={t}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 9px',
                borderRadius: '14px',
                fontSize: '12.5px',
                fontWeight: '600',
                background: 'var(--toss-blue-light)',
                color: 'var(--toss-blue)',
              }}
            >
              <span>#{t}</span>
              <button
                type="button"
                onClick={() => handleRemoveTag(t)}
                aria-label={`${t} 태그 삭제`}
                style={{
                  border: 'none',
                  background: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  padding: 0,
                  color: 'var(--toss-blue)',
                }}
              >
                <X size={12} strokeWidth={2.4} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* 1줄 입력창 + 추가 버튼 */}
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <input
            ref={inputRef}
            type="text"
            className="input-text"
            placeholder="태그 입력 또는 기존 태그 검색"
            enterKeyHint="done"
            value={tagInput}
            onChange={(e) => onChangeTagInput(e.target.value)}
            onKeyDown={handleKeyDown}
            style={{
              width: '100%',
              minHeight: '40px',
              height: '40px',
              paddingLeft: '12px',
              paddingRight: tagInput ? '34px' : '12px',
              fontSize: '14px',
              background: '#fff',
              boxSizing: 'border-box',
            }}
          />
          {tagInput && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tickWeak');
                onChangeTagInput('');
                inputRef.current?.focus();
              }}
              aria-label="입력 지우기"
              style={{
                position: 'absolute',
                right: '9px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'var(--text-tertiary)',
                border: 'none',
                borderRadius: '50%',
                width: '18px',
                height: '18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0,
                color: '#fff',
              }}
            >
              <X size={11} strokeWidth={2.8} />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tickWeak');
            commitInput();
          }}
          disabled={!tagInput.replace(/^#/, '').trim()}
          className="btn-secondary"
          style={{
            width: 'auto',
            minWidth: '58px',
            minHeight: '40px',
            height: '40px',
            padding: '0 12px',
            flexShrink: 0,
            fontWeight: '700',
            fontSize: '13.5px',
            borderRadius: 'var(--radius-xs)',
            margin: 0,
            opacity: !tagInput.replace(/^#/, '').trim() ? 0.45 : 1,
          }}
        >
          추가
        </button>
      </div>

      {/* 스마트 기존 태그 제안: 검색 중이면 자동 1줄 제안, 평소에는 기본 접힘 토글 */}
      {unselectedTags.length > 0 && (
        <div>
          {query ? (
            matchedTags.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '5px',
                  maxHeight: '96px',
                  overflowY: 'auto',
                  padding: '2px 0',
                  WebkitOverflowScrolling: 'touch',
                }}
              >
                {matchedTags.map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tickWeak');
                      onChangeTags([...tags, tag]);
                      onChangeTagInput('');
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      padding: '4px 9px',
                      borderRadius: '14px',
                      fontSize: '12px',
                      fontWeight: '600',
                      border: '1px solid var(--border-medium)',
                      background: '#fff',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={11} color="var(--toss-blue)" />
                    <span>{tag}</span>
                  </button>
                ))}
              </div>
            )
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tickWeak');
                  setIsExistingOpen(prev => !prev);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '14px',
                  border: '1px solid var(--border-medium)',
                  background: isExistingOpen ? 'var(--toss-blue-light)' : '#fff',
                  color: isExistingOpen ? 'var(--toss-blue)' : 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                <span>기존 태그 선택 ({unselectedTags.length})</span>
                <ChevronDown
                  size={13}
                  style={{
                    transform: isExistingOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </button>

              {isExistingOpen && (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px',
                    marginTop: '7px',
                    maxHeight: '140px',
                    overflowY: 'auto',
                    padding: '8px',
                    background: '#fff',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '10px',
                    WebkitOverflowScrolling: 'touch',
                  }}
                >
                  {unselectedTags.map(tag => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tickWeak');
                        onChangeTags([...tags, tag]);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                        padding: '4px 9px',
                        borderRadius: '14px',
                        fontSize: '12px',
                        fontWeight: '600',
                        border: '1px solid var(--border-medium)',
                        background: '#fff',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                      }}
                    >
                      <Plus size={11} color="var(--toss-blue)" />
                      <span>{tag}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default TagEditorField;
