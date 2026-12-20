import type { Space, StorageUnit, Section, Item } from '../types';
import { APP_VERSION } from '../version';

export interface BackupDataset {
  groupName: string;
  spaces: Space[];
  storages: StorageUnit[];
  sections: Section[];
  items: Item[];
  trashedItems: Item[];
}

const getDateStamp = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
};

const escapeCsvCell = (value: string | number | boolean | null | undefined): string => {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * 엑셀/구글시트 한글 호환 UTF-8 BOM CSV 문자열 생성
 */
export const buildBackupCsv = (dataset: BackupDataset): { filename: string; content: string } => {
  const spaceMap = new Map(dataset.spaces.map((s) => [s.id, s]));
  const storageMap = new Map(dataset.storages.map((st) => [st.id, st]));
  const sectionMap = new Map(dataset.sections.map((se) => [se.id, se]));

  const headers = [
    '공간',
    '수납처',
    '세부위치',
    '물건명',
    '수량',
    '보관상태',
    '꺼낸사람',
    '소비기한',
    '태그',
    '메모',
    '비공개',
    '등록일',
    '수정일',
  ];

  const rows = dataset.items.map((item) => {
    const sec = sectionMap.get(item.section_id);
    const st = sec ? storageMap.get(sec.storage_id) : undefined;
    const sp = st ? spaceMap.get(st.space_id) : undefined;
    return [
      sp?.name || '',
      st?.name || '',
      sec?.name || '',
      item.name,
      item.quantity || 1,
      item.is_checked_out ? '꺼냄' : '보관 중',
      item.checked_out_by || '',
      item.expiration_date || '',
      (item.tags || []).join(', '),
      item.description || '',
      item.is_private ? '예' : '아니오',
      item.created_at ? item.created_at.slice(0, 10) : '',
      item.updated_at ? item.updated_at.slice(0, 10) : '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvBody = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  // UTF-8 BOM 추가 (Excel 한글 깨짐 방지)
  const content = `\uFEFF${csvBody}`;
  const filename = `where-is-it-backup-${getDateStamp()}.csv`;
  return { filename, content };
};

/**
 * 전체 계층 구조 + 물건 + 휴지통 원본 JSON 문자열 생성
 */
export const buildBackupJson = (dataset: BackupDataset): { filename: string; content: string } => {
  const payload = {
    app: '아 찾았다 · 내 물건 찾기',
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    groupName: dataset.groupName,
    summary: {
      spaces: dataset.spaces.length,
      storages: dataset.storages.length,
      sections: dataset.sections.length,
      items: dataset.items.length,
      trashedItems: dataset.trashedItems.length,
    },
    spaces: dataset.spaces,
    storages: dataset.storages,
    sections: dataset.sections,
    items: dataset.items,
    trashedItems: dataset.trashedItems,
  };
  const content = JSON.stringify(payload, null, 2);
  const filename = `where-is-it-backup-${getDateStamp()}.json`;
  return { filename, content };
};

/**
 * 모바일(토스 WebView) + 데스크톱 호환 파일 내보내기
 * 1순위: Web Share API 파일 공유 (모바일 파일 저장·카톡 전송)
 * 2순위: Blob 다운로드 (<a download>)
 * 3순위: 클립보드 복사 폴백
 */
export const exportBackupFile = async (
  filename: string,
  content: string,
  mimeType: string
): Promise<'shared' | 'downloaded' | 'copied'> => {
  const blob = new Blob([content], { type: mimeType });

  // 1. 모바일 파일 공유 시트 시도 (지원 환경)
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      const file = new File([blob], filename, { type: mimeType });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        // iOS '파일에 저장' 시 title/text가 함께 전달되면 별도 '텍스트' 파일이 1개 더 저장되므로 files만 단독 전달
        await navigator.share({
          files: [file],
        });
        return 'shared';
      }
    }
  } catch (err: any) {
    // 사용자가 공유 시트를 취소한 경우는 에러로 처리하지 않고 종료
    if (err?.name === 'AbortError') {
      throw err;
    }
    // 공유 API 미지원/실패 시 다운로드 폴백 진행
  }

  // 2. 표준 Blob 파일 다운로드 시도
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
    return 'downloaded';
  } catch {
    // 3. 클립보드 복사 폴백
    await copyBackupText(content);
    return 'copied';
  }
};

export const copyBackupText = async (content: string): Promise<void> => {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(content);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = content;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
};
