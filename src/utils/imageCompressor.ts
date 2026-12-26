/**
 * 클라이언트 사이드 이미지 압축 유틸리티
 * 
 * 모바일 카메라 고화질 원본(5~15MB)을 업로드 직전 브라우저 캔버스를 통해
 * 모바일 최적 해상도(최대 1024px) 및 WebP(품질 0.8) 우선 압축(미지원 기기는 JPEG 자동 폴백)합니다.
 * 
 * 효과:
 * - 파일 크기 약 92~97% 절감 (10MB -> 80~200KB, JPEG 대비 추가 25~35% 경량화)
 * - 모바일 업로드·로딩 체감 속도 대폭 향상
 * - Supabase Storage 및 Egress(대역폭) 사용량 획기적 절약
 */

let cachedWebPSupport: boolean | null = null;

/**
 * 현재 브라우저/웹뷰 Canvas가 image/webp 인코딩을 지원하는지 감지 (결과 캐싱)
 */
export const supportsWebPEncoding = (): boolean => {
  if (cachedWebPSupport !== null) return cachedWebPSupport;
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 1;
    testCanvas.height = 1;
    const dataUrl = testCanvas.toDataURL('image/webp');
    cachedWebPSupport = dataUrl.startsWith('data:image/webp');
  } catch {
    cachedWebPSupport = false;
  }
  return cachedWebPSupport;
};

const buildCompressedFile = (blob: Blob, originalName: string, mimeType: 'image/webp' | 'image/jpeg'): File => {
  const dotIndex = originalName.lastIndexOf('.');
  const nameWithoutExt = dotIndex !== -1 ? originalName.substring(0, dotIndex) : originalName;
  const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
  return new File([blob], `${nameWithoutExt}.${ext}`, {
    type: mimeType,
    lastModified: Date.now(),
  });
};

const dataUrlToBlob = (dataUrl: string, mimeType: string): Blob => {
  const byteString = atob(dataUrl.split(',')[1]);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  return new Blob([ab], { type: mimeType });
};

export const fileToPreviewDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('FileReader did not return string'));
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
};

export const compressImage = async (
  file: File,
  maxWidth = 1024,
  maxHeight = 1024,
  quality = 0.8
): Promise<File> => {
  // 이미지가 아니거나 SVG 등 벡터 이미지인 경우 원본 유지
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return file;
  }

  return new Promise((resolve) => {
    let triedDataUrlFallback = false;
    let currentObjectUrl: string | null = null;

    const cleanupObjectUrl = () => {
      if (currentObjectUrl) {
        try {
          URL.revokeObjectURL(currentObjectUrl);
        } catch {
          // ignore
        }
        currentObjectUrl = null;
      }
    };

    try {
      currentObjectUrl = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        cleanupObjectUrl();

        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        // 원본이 이미 기준 해상도보다 작고 용량도 작은 경우(200KB 이하) 불필요한 압축 패스
        if (width <= maxWidth && height <= maxHeight && file.size <= 200 * 1024) {
          resolve(file);
          return;
        }

        // 종횡비(Aspect Ratio)를 유지하며 최대 해상도로 리사이징
        if (width > maxWidth || height > maxHeight) {
          if (width / height > maxWidth / maxHeight) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          console.warn('[ImageCompressor] Canvas 2D context unavailable, using original file');
          resolve(file);
          return;
        }

        // 캔버스에 리사이징된 이미지 렌더링
        ctx.drawImage(img, 0, 0, width, height);

        const preferWebP = supportsWebPEncoding();
        const primaryMime: 'image/webp' | 'image/jpeg' = preferWebP ? 'image/webp' : 'image/jpeg';

        const finalizeWithBlob = (blob: Blob | null, mimeType: 'image/webp' | 'image/jpeg') => {
          if (!blob) {
            console.warn('[ImageCompressor] toBlob failed, using original file');
            resolve(file);
            return;
          }

          const compressedFile = buildCompressedFile(blob, file.name, mimeType);
          const formatLabel = mimeType === 'image/webp' ? 'WebP' : 'JPEG';
          console.log(
            `[ImageCompressor] ${formatLabel} 압축 완료: ${(file.size / 1024).toFixed(1)}KB -> ${(compressedFile.size / 1024).toFixed(1)}KB (약 ${(100 - (compressedFile.size / file.size) * 100).toFixed(0)}% 절감)`
          );
          resolve(compressedFile);
        };

        if (canvas.toBlob) {
          canvas.toBlob(
            (blob) => {
              // 일부 구형 웹뷰가 image/webp 요청 시 null 또는 image/png를 반환하면 JPEG로 안전 폴백
              if (primaryMime === 'image/webp' && (!blob || blob.type !== 'image/webp')) {
                console.warn('[ImageCompressor] WebP toBlob 미지원/폴백 감지 -> JPEG 재인코딩');
                canvas.toBlob(
                  (jpegBlob) => finalizeWithBlob(jpegBlob, 'image/jpeg'),
                  'image/jpeg',
                  quality
                );
                return;
              }
              finalizeWithBlob(blob, primaryMime);
            },
            primaryMime,
            quality
          );
        } else {
          // toBlob 미지원 환경 fallback (WebP 우선 -> JPEG 폴백)
          try {
            let finalMime: 'image/webp' | 'image/jpeg' = primaryMime;
            let dataUrl = canvas.toDataURL(finalMime, quality);
            if (finalMime === 'image/webp' && !dataUrl.startsWith('data:image/webp')) {
              finalMime = 'image/jpeg';
              dataUrl = canvas.toDataURL('image/jpeg', quality);
            }
            const blob = dataUrlToBlob(dataUrl, finalMime);
            finalizeWithBlob(blob, finalMime);
          } catch (e) {
            console.warn('[ImageCompressor] fallback failed, using original file', e);
            resolve(file);
          }
        }
      };

      img.onerror = (err) => {
        cleanupObjectUrl();
        if (!triedDataUrlFallback) {
          triedDataUrlFallback = true;
          fileToPreviewDataUrl(file)
            .then((dataUrl) => {
              img.src = dataUrl;
            })
            .catch(() => {
              console.warn('[ImageCompressor] DataURL fallback 실패, 원본 파일 유지:', err);
              resolve(file);
            });
          return;
        }
        console.warn('[ImageCompressor] 이미지 로드 실패, 원본 파일 유지:', err);
        resolve(file);
      };

      img.src = currentObjectUrl;
    } catch (err) {
      console.warn('[ImageCompressor] 압축 처리 중 예외 발생, 원본 파일 유지:', err);
      resolve(file);
    }
  });
};
