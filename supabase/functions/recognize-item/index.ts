// Supabase Edge Function: recognize-item
// 클라이언트 번들에 Gemini API 키를 노출하지 않고 서버리스 프록시로 안전하게 물건 이름/태그를 인식합니다.
//
// 배포 및 환경 변수(Secrets) 설정 방법:
// 1. Supabase Dashboard -> Edge Functions -> Secrets:
//    - GEMINI_API_KEY (필수): Google AI Studio API 키
//    - AI_DAILY_LIMIT (선택, 기본값 50): 유저당 일일 AI 인식 허용 횟수 (앱 재배포 없이 즉시 변경 가능)
// 2. 배포:
//    supabase functions deploy recognize-item

import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 1_500_000; // 약 1.1MB 바이너리 상한 (512px JPEG는 보통 40~80KB)
const CANDIDATE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
];

// Supabase Secrets('AI_DAILY_LIMIT') 기반 중앙 일일 한도 (미설정 시 기본 50회 / 3초 버스트 쿨다운)
const DEFAULT_DAILY_LIMIT = 50;
const SERVER_COOLDOWN_MS = 3_000;
const rateLimitStore = new Map<string, { date: string; count: number; lastAt: number }>();

const getDailyLimit = (): number => {
  const raw = Deno.env.get('AI_DAILY_LIMIT');
  const parsed = raw ? parseInt(raw.trim(), 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_DAILY_LIMIT;
};

const getTodayKey = () => new Date().toISOString().slice(0, 10);

const checkServerRateLimit = (
  userId: string
): { allowed: boolean; reason?: string; limit?: number } => {
  const now = Date.now();
  const today = getTodayKey();
  const dailyLimit = getDailyLimit();
  const entry = rateLimitStore.get(userId);

  if (!entry || entry.date !== today) {
    rateLimitStore.set(userId, { date: today, count: 1, lastAt: now });
    return { allowed: true, limit: dailyLimit };
  }

  if (now - entry.lastAt < SERVER_COOLDOWN_MS) {
    return { allowed: false, reason: 'COOLDOWN', limit: dailyLimit };
  }

  if (entry.count >= dailyLimit) {
    return { allowed: false, reason: 'DAILY_LIMIT', limit: dailyLimit };
  }

  entry.count += 1;
  entry.lastAt = now;
  return { allowed: true, limit: dailyLimit };
};

const parseAndSanitizeGeminiResponse = (rawText: string): { name: string | null; tags: string[] } | null => {
  let parsed: Record<string, unknown> | null = null;

  // 1) 기본 JSON 파싱 (마크다운 코드블록 제거 후 시도)
  try {
    const cleaned = rawText.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    const start = rawText.indexOf('{');
    const end = rawText.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        parsed = JSON.parse(rawText.slice(start, end + 1));
      } catch {
        // fallback below
      }
    }
  }

  // 2) 정규식 기반 정밀 추출 폴백
  if (!parsed || typeof parsed !== 'object') {
    const nameMatch =
      rawText.match(/"?name"?\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/i) ||
      rawText.match(/"?name"?\s*:\s*([^,}\]\r\n]+)/i);
    const extractedName = nameMatch ? nameMatch[1].replace(/["'}]/g, '').trim() : null;

    const tagsMatch = rawText.match(/"?tags"?\s*:\s*\[([\s\S]*?)(\]|$)/i);
    let extractedTags: string[] = [];
    if (tagsMatch && tagsMatch[1]) {
      extractedTags = tagsMatch[1]
        .split(',')
        .map((t) => t.replace(/["'[\]{}]/g, '').trim())
        .filter((t) => t.length > 0 && t !== '없음');
    }

    if (extractedName || extractedTags.length > 0) {
      parsed = { name: extractedName, tags: extractedTags };
    }
  }

  if (!parsed) {
    const cleanFallback = rawText.replace(/["'`.\n\r]/g, '').trim();
    if (!cleanFallback.includes('{') && !cleanFallback.includes(':') && !cleanFallback.includes('[')) {
      return { name: cleanFallback || null, tags: [] };
    }
    return null;
  }

  // 3) 이름 정제
  let cleanName = typeof parsed.name === 'string' ? parsed.name : null;
  if (cleanName) {
    cleanName = cleanName.replace(/["'`.\n\r]/g, '').trim();
    if (cleanName.includes(':')) {
      cleanName = cleanName.split(':')[1].trim();
    }
    cleanName = cleanName.replace(/[{}[\]]/g, '').trim();
    if (cleanName.endsWith('입니다')) {
      cleanName = cleanName.replace(/입니다$/, '').trim();
    }
    if (cleanName === '없음' || cleanName === '알 수 없음') {
      cleanName = null;
    }
  }

  // 4) 태그 정제
  let cleanTags: string[] = [];
  if (Array.isArray(parsed.tags)) {
    cleanTags = parsed.tags
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .map((t) => t.replace(/["'`#\n\r{}[\]]/g, '').trim())
      .filter((t) => t.length > 0 && t !== '없음')
      .slice(0, 5);
  }

  return {
    name: cleanName || null,
    tags: cleanTags,
  };
};

const parseAndSanitizeMultiResponse = (
  rawText: string
): { items: Array<{ name: string; quantity: number; tags: string[]; box_2d: [number, number, number, number] | null }> } => {
  let parsed: Record<string, unknown> | unknown[] | null = null;

  try {
    const cleaned = rawText.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    const start = rawText.indexOf('{');
    const end = rawText.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        parsed = JSON.parse(rawText.slice(start, end + 1));
      } catch {
        // ignore
      }
    }
  }

  const rawList: unknown[] = Array.isArray(parsed)
    ? parsed
    : (parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).items)
        ? ((parsed as Record<string, unknown>).items as unknown[])
        : []);

  // JSON이 출력 토큰 한도 등으로 중간에 잘린 경우, 완성된 개별 { ... } 객체만 부분 복구
  if (rawList.length === 0) {
    const objectMatches = rawText.match(/\{[^{}]*"name"\s*:[^{}]*\}/g);
    if (objectMatches && objectMatches.length > 0) {
      for (const chunk of objectMatches) {
        try {
          rawList.push(JSON.parse(chunk));
        } catch {
          // ignore malformed fragment
        }
      }
    }
  }

  const seenNames = new Set<string>();
  const sanitized: Array<{ name: string; quantity: number; tags: string[]; box_2d: [number, number, number, number] | null }> = [];

  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    let cleanName = typeof obj.name === 'string' ? obj.name : '';
    cleanName = cleanName
      .replace(/["'`.\n\r{}[\]]/g, '')
      .replace(/입니다$/, '')
      .trim()
      .slice(0, 30);

    if (!cleanName || cleanName === '없음' || cleanName === '알 수 없음') continue;

    const normKey = cleanName.replace(/\s+/g, '').toLowerCase();
    if (seenNames.has(normKey)) continue;
    seenNames.add(normKey);

    const rawQty = typeof obj.quantity === 'number' ? obj.quantity : parseInt(String(obj.quantity ?? '1'), 10);
    const cleanQty = Number.isFinite(rawQty) ? Math.min(99, Math.max(1, Math.round(rawQty))) : 1;

    const cleanTags = Array.isArray(obj.tags)
      ? Array.from(
          new Set(
            obj.tags
              .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
              .map((t) => t.replace(/["'`#\n\r{}[\]]/g, '').trim().slice(0, 15))
              .filter((t) => t.length > 0 && t !== '없음')
          )
        ).slice(0, 4)
      : [];

    let cleanBox: [number, number, number, number] | null = null;
    if (Array.isArray(obj.box_2d) && obj.box_2d.length === 4) {
      const nums = obj.box_2d.map((n) => Math.round(Number(n)));
      if (nums.every((n) => Number.isFinite(n))) {
        const ymin = Math.max(0, Math.min(1000, nums[0]));
        const xmin = Math.max(0, Math.min(1000, nums[1]));
        const ymax = Math.max(0, Math.min(1000, nums[2]));
        const xmax = Math.max(0, Math.min(1000, nums[3]));
        // 최소 크기(가로·세로 3% 이상) 검증
        if (ymax - ymin >= 30 && xmax - xmin >= 30) {
          cleanBox = [ymin, xmin, ymax, xmax];
        }
      }
    }

    sanitized.push({
      name: cleanName,
      quantity: cleanQty,
      tags: cleanTags,
      box_2d: cleanBox,
    });

    if (sanitized.length >= 12) break;
  }

  return { items: sanitized };
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    // 1. Supabase 세션 JWT 검증 (미인증 외부 호출 차단)
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'INVALID_SESSION' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 2. 서버측 중앙 Rate Limit 검사 (AI_DAILY_LIMIT Secret 기반)
    const limitCheck = checkServerRateLimit(user.id);
    if (!limitCheck.allowed) {
      return new Response(
        JSON.stringify({
          error: limitCheck.reason || 'RATE_LIMITED',
          limit: limitCheck.limit,
        }),
        {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // 3. 비공개 GEMINI_API_KEY 확인
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
    if (!geminiApiKey) {
      console.error('[recognize-item] GEMINI_API_KEY secret is not configured.');
      return new Response(JSON.stringify({ error: 'GEMINI_API_KEY_NOT_CONFIGURED' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 4. 요청 페이로드 검증
    const body = await req.json();
    const mode: 'item' | 'storage' | 'multi' =
      body?.mode === 'storage' ? 'storage' : body?.mode === 'multi' ? 'multi' : 'item';
    const base64Data = typeof body?.base64Data === 'string' ? body.base64Data : '';
    const mimeType = typeof body?.mimeType === 'string' ? body.mimeType : 'image/jpeg';
    const rawExistingTags: unknown[] = Array.isArray(body?.existingTags) ? body.existingTags : [];
    const existingTags = rawExistingTags
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .map((t) => t.trim().slice(0, 20))
      .slice(0, 30);

    if (!base64Data || base64Data.length > MAX_BASE64_LENGTH) {
      return new Response(JSON.stringify({ error: 'INVALID_IMAGE_PAYLOAD' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return new Response(JSON.stringify({ error: 'UNSUPPORTED_MIME_TYPE' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 5. Gemini 공식 고속 모델 호출 (x-goog-api-key 헤더 사용)
    // [Phase 3 Step 5] 동의어·상황 기반 시맨틱 태그 자동 확장
    const existingTagsHint =
      existingTags.length > 0
        ? `사용자의 기존 태그 목록: [${existingTags.join(', ')}]. 기존 태그 중 어울리는 것이 있다면 우선 활용하고, 여기에 더해 사용자가 물건의 정확한 이름을 잊었을 때도 찾을 수 있도록 실생활 동의어·용도·상황 키워드 태그를 포함해 총 3~5개를 추천해줘. (예: 여권 -> ["해외여행", "비행기", "신분증"], C타입 케이블 -> ["충전기", "충전선", "전자기기"], 밴드 -> ["상비약", "상처", "구급함"])`
        : '물건의 카테고리뿐 아니라 사용자가 정확한 이름을 몰라도 상황이나 동의어로 찾을 수 있도록 실생활 동의어·용도·상황 키워드 태그 3~5개를 추천해줘. (예: 여권 -> ["해외여행", "비행기", "신분증"], C타입 케이블 -> ["충전기", "충전선", "전자기기"], 밴드 -> ["상비약", "상처", "구급함"])';

    const promptText =
      mode === 'storage'
        ? `이 사진 속 수납 가구나 보관함(수납처)의 대표 명칭을 분석하여 다음 JSON 형식으로만 정확히 답변해줘:
{
  "name": "간결한 한국어 수납처 명칭 (1~3단어 내외, 예: 5단 서랍장, 붙박이장, 책꽂이, 신발장, 냉장고, 주방 상부장, 팬트리 선반, 리빙박스)",
  "tags": []
}
마크다운 코드블록(\`\`\`json) 없이 오직 유효한 순수 JSON만 출력해.`
        : mode === 'multi'
        ? `이 사진은 집안 서랍, 선반, 냉장고, 보관함 등 여러 물건이 함께 놓인 모습이다.
사진 속에 보이는 보관 대상 물건들을 최대한 빠짐없이(최대 12개) 개별 항목으로 분해하여 다음 JSON 형식으로만 정확히 답변해줘:
{
  "items": [
    {
      "name": "간결한 한국어 물건 이름 (1~3단어 내외, 예: AA 건전지, 손톱깎이, C타입 케이블)",
      "quantity": 1,
      "tags": ["카테고리", "동의어", "상황키워드"],
      "box_2d": [120, 200, 480, 560]
    }
  ]
}
규칙:
- 배경 가구(서랍 자체, 바닥, 벽)는 제외하고 안에 보관된 물건만 추출해줘.
- 같은 종류의 물건이 여러 개 보이면 하나로 묶고 quantity에 대략적 개수(정수)를 적어줘.
- box_2d는 이미지 전체를 0~1000으로 정규화한 해당 물건의 바운딩 박스 [ymin, xmin, ymax, xmax] 정수 4개로 정확히 적어줘.
- 각 물건의 tags는 2~4개로, 사용자가 정확한 이름을 몰라도 찾을 수 있는 동의어·용도·상황 키워드를 포함해줘.
${existingTags.length > 0 ? `- 사용자의 기존 태그 목록: [${existingTags.join(', ')}] 중 어울리는 것이 있으면 우선 활용해줘.` : ''}
- 물건이 전혀 보이지 않으면 {"items": []}로 응답해줘.
마크다운 코드블록(\`\`\`json) 없이 오직 유효한 순수 JSON만 출력해.`
        : `이 사진 속 가장 중심이 되는 단일 물건을 분석하여 다음 JSON 형식으로만 정확히 답변해줘:
{
  "name": "간결한 한국어 대표 명사 (1~3단어 내외, 예: 무선 이어폰, 여권 지갑, 소화제, 손톱깎이)",
  "tags": ["태그1", "태그2", "태그3", "태그4"]
}
${existingTagsHint}
마크다운 코드블록(\`\`\`json) 없이 오직 유효한 순수 JSON만 출력해.`;

    const requestBody = {
      contents: [
        {
          parts: [
            {
              text: promptText,
            },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Data,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: mode === 'multi' ? 2048 : 400,
        responseMimeType: 'application/json',
      },
    };

    let geminiData: Record<string, unknown> | null = null;
    let usedModel: string | null = null;

    for (const modelName of CANDIDATE_MODELS) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': geminiApiKey,
            },
            body: JSON.stringify(requestBody),
          }
        );

        if (response.ok) {
          geminiData = await response.json();
          usedModel = modelName;
          break;
        } else {
          console.warn(`[recognize-item] ${modelName} returned status:`, response.status);
        }
      } catch (err) {
        console.warn(`[recognize-item] ${modelName} request failed:`, err);
      }
    }

    if (!geminiData) {
      return new Response(JSON.stringify({ error: 'UPSTREAM_GEMINI_FAILED' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const candidates = geminiData.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
    const rawText = candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      if (mode === 'multi') {
        return new Response(JSON.stringify({ items: [], model: usedModel }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ name: null, tags: [], model: usedModel }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (mode === 'multi') {
      const multiResult = parseAndSanitizeMultiResponse(rawText);
      return new Response(JSON.stringify({ ...multiResult, model: usedModel }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const result = parseAndSanitizeGeminiResponse(rawText) ?? { name: null, tags: [] };
    return new Response(JSON.stringify({ ...result, model: usedModel }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[recognize-item] Unhandled error:', err);
    return new Response(JSON.stringify({ error: 'INTERNAL_SERVER_ERROR' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
