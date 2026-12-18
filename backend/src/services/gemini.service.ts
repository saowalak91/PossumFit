import { env } from '../config/env';

export interface TextFoodAnalysis {
  foodName: string;
  portionSize: string;
  estimatedWeightG: number;
  calories: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  ingredients: string[];
  marginOfError: string;
  assumptions: string[];
  confidenceLevel: 'high' | 'medium' | 'low';
}

export interface MultiFoodAnalysis {
  items: TextFoodAnalysis[];
  totals: {
    calories: number;
    carbsG: number;
    proteinG: number;
    fatG: number;
    fiberG: number;
    sugarG: number;
    sodiumMg: number;
  };
  summary: string;
}

export interface ImageFoodAnalysis extends TextFoodAnalysis {
  foodType: string;
  uncertainty: string;
  needsClarification: boolean;
  clarificationQuestion: string | null;
  calorieRange: { min: number; max: number };
}

export interface NutritionAssistantContext {
  profile: Record<string, unknown> | null;
  todaySummary: Record<string, unknown>;
  recent7DaysSummary: Record<string, unknown>;
  monthlySummary: Record<string, unknown>;
  weightTrend: Record<string, unknown>;
}

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

async function callGeminiAPI(
  apiKey: string,
  model: string,
  contents: Array<{ role?: string; parts: Array<Record<string, unknown>> }>,
  options?: { responseMimeType?: string; systemInstruction?: string }
): Promise<string> {
  const requested = model || env.GEMINI_DEFAULT_MODEL;
  const candidates = Array.from(
    new Set([requested, 'gemini-3.5-flash-lite', 'gemini-3.8-flash'])
  );

  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 8192,
      ...(options?.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
    },
  };

  if (options?.systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: options.systemInstruction }],
    };
  }

  let lastStatus = 500;
  let lastErrText = '';
  const RETRYABLE = new Set([404, 429, 500, 502, 503, 504]);

  for (const candidateModel of candidates) {
    const url = `${GEMINI_BASE_URL}/${encodeURIComponent(candidateModel)}:generateContent`;

    // Up to 2 attempts per model for transient errors (rate limit / overload)
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60_000);
      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (err: any) {
        clearTimeout(timer);
        lastStatus = 504;
        lastErrText = err?.name === 'AbortError' ? 'timeout' : String(err?.message || err);
        continue;
      }
      clearTimeout(timer);

      if (response.ok) {
        const data = (await response.json()) as {
          candidates?: Array<{
            finishReason?: string;
            content?: { parts?: Array<{ text?: string; thought?: boolean }> };
          }>;
          promptFeedback?: { blockReason?: string };
        };
        if (data.promptFeedback?.blockReason) {
          throw new Error('ข้อความถูกระบบความปลอดภัยของ Gemini ปฏิเสธ กรุณาปรับข้อความแล้วลองใหม่');
        }
        const parts = data.candidates?.[0]?.content?.parts ?? [];
        const text = parts
          .filter((p) => !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('');
        if (text.trim()) return text;
        lastStatus = 502;
        lastErrText = 'empty response';
        continue;
      }

      lastStatus = response.status;
      lastErrText = await response.text();
      if (response.status === 401 || response.status === 403) {
        throw new Error('Google Gemini API Key ไม่ถูกต้องหรือไม่มีสิทธิ์ใช้งาน กรุณาตรวจสอบในหน้า Settings');
      }
      if (response.status === 404) break; // try next model
      if (!RETRYABLE.has(response.status)) break;
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    }

    if (!RETRYABLE.has(lastStatus)) break;
  }

  if (lastStatus === 429) {
    throw new Error('ใช้งาน Gemini เกินโควตาชั่วคราว กรุณารอสักครู่แล้วลองใหม่');
  }
  if (lastStatus === 503 || lastStatus === 504 || lastStatus === 502) {
    throw new Error('Gemini ตอบช้าหรือมีผู้ใช้งานมาก กรุณาลองใหม่อีกครั้ง');
  }
  throw new Error(`Gemini API error (${lastStatus}): ${lastErrText.slice(0, 200)}`);
}

function safeParseJson<T>(raw: string): T {
  const cleaned = raw.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.search(/[\[{]/);
    const endObj = cleaned.lastIndexOf('}');
    const endArr = cleaned.lastIndexOf(']');
    const end = Math.max(endObj, endArr);
    if (start === -1 || end <= start) {
      throw new Error('AI ตอบกลับในรูปแบบที่อ่านไม่ได้ กรุณาลองใหม่อีกครั้ง');
    }
    const slice = cleaned.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(slice) as T;
    } catch {
      throw new Error('AI ตอบกลับในรูปแบบที่อ่านไม่ได้ กรุณาลองใหม่อีกครั้ง');
    }
  }
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
}

function normalizeItem(raw: any): TextFoodAnalysis {
  const conf = String(raw?.confidenceLevel || 'medium').toLowerCase();
  return {
    foodName: String(raw?.foodName || raw?.name || 'อาหารไม่ระบุชื่อ').slice(0, 255),
    portionSize: String(raw?.portionSize || '1 หน่วยบริโภค').slice(0, 100),
    estimatedWeightG: num(raw?.estimatedWeightG) || 100,
    calories: num(raw?.calories),
    carbsG: num(raw?.carbsG),
    proteinG: num(raw?.proteinG),
    fatG: num(raw?.fatG),
    fiberG: num(raw?.fiberG),
    sugarG: num(raw?.sugarG),
    sodiumMg: num(raw?.sodiumMg),
    ingredients: Array.isArray(raw?.ingredients) ? raw.ingredients.map(String).slice(0, 20) : [],
    marginOfError: String(raw?.marginOfError || '±20%'),
    assumptions: Array.isArray(raw?.assumptions) ? raw.assumptions.map(String).slice(0, 10) : [],
    confidenceLevel: (['high', 'medium', 'low'].includes(conf) ? conf : 'medium') as
      | 'high'
      | 'medium'
      | 'low',
  };
}

export async function analyzeFoodFromText(
  apiKey: string,
  model: string,
  text: string
): Promise<MultiFoodAnalysis> {
  const systemInstruction = `คุณคือนักโภชนาการผู้เชี่ยวชาญด้านอาหารไทยและอาหารสากล
หน้าที่: แยกข้อความของผู้ใช้ออกเป็นรายการอาหาร/เครื่องดื่มทีละรายการ แล้วประเมินคุณค่าทางโภชนาการของแต่ละรายการ
กฎ:
- ข้อความอาจยาว มีหลายมื้อ หลายรายการ คั่นด้วยบรรทัดใหม่ จุลภาค หรือคำว่า "กับ" "และ" ให้แยกเป็นรายการย่อยทั้งหมด (สูงสุด 30 รายการ)
- หากไม่ระบุปริมาณ ให้ใช้ขนาดหน่วยบริโภคมาตรฐานของไทย และระบุในสมมติฐาน
- ตัวเลขทั้งหมดต้องเป็น number (ไม่มีหน่วย) และไม่ติดลบ
- ตอบเป็น JSON ล้วนเท่านั้น ห้ามมีข้อความอื่น`;

  const prompt = `ข้อความของผู้ใช้:
"""
${text}
"""

ส่งกลับ JSON ตามโครงสร้างนี้:
{
  "items": [
    {
      "foodName": "ชื่ออาหารภาษาไทย",
      "portionSize": "เช่น 1 จาน",
      "estimatedWeightG": 0,
      "calories": 0,
      "carbsG": 0,
      "proteinG": 0,
      "fatG": 0,
      "fiberG": 0,
      "sugarG": 0,
      "sodiumMg": 0,
      "ingredients": ["..."],
      "marginOfError": "±15%",
      "assumptions": ["..."],
      "confidenceLevel": "high | medium | low"
    }
  ],
  "summary": "สรุปสั้นๆ ภาษาไทย 1-2 ประโยค"
}`;

  const raw = await callGeminiAPI(
    apiKey,
    model,
    [{ role: 'user', parts: [{ text: prompt }] }],
    { responseMimeType: 'application/json', systemInstruction }
  );

  const parsed = safeParseJson<any>(raw);
  const rawItems: any[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.items)
    ? parsed.items
    : parsed?.foodName
    ? [parsed]
    : [];

  const items = rawItems.map(normalizeItem).filter((i) => i.foodName).slice(0, 30);
  if (items.length === 0) {
    throw new Error('AI ไม่พบรายการอาหารในข้อความ กรุณาระบุชื่ออาหารให้ชัดเจนขึ้น');
  }

  const totals = items.reduce(
    (acc, i) => ({
      calories: acc.calories + i.calories,
      carbsG: acc.carbsG + i.carbsG,
      proteinG: acc.proteinG + i.proteinG,
      fatG: acc.fatG + i.fatG,
      fiberG: acc.fiberG + i.fiberG,
      sugarG: acc.sugarG + i.sugarG,
      sodiumMg: acc.sodiumMg + i.sodiumMg,
    }),
    { calories: 0, carbsG: 0, proteinG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0 }
  );
  Object.keys(totals).forEach((k) => {
    (totals as any)[k] = Math.round((totals as any)[k] * 10) / 10;
  });

  return {
    items,
    totals,
    summary: String(parsed?.summary || ''),
  };
}

export async function analyzeFoodFromImage(
  apiKey: string,
  model: string,
  imageBuffer: Buffer,
  mimeType: string,
  note?: string
): Promise<ImageFoodAnalysis> {
  const prompt = `คุณคือนักโภชนาการผู้เชี่ยวชาญ จงวิเคราะห์อาหารจากรูปภาพนี้${
    note ? ` (ข้อมูลเพิ่มเติมจากผู้ใช้: ${note})` : ''
  }
หากไม่แน่ใจปริมาณที่แท้จริง ให้ตั้งค่า needsClarification = true พร้อมคำถาม clarificationQuestion ภาษาไทย และระบุ calorieRange

ส่งกลับเฉพาะ JSON object ตามโครงสร้างนี้เท่านั้น:
{
  "foodType": "ประเภทอาหาร เช่น อาหารจานเดียว / เครื่องดื่ม / ของหวาน",
  "foodName": "ชื่ออาหารภาษาไทย",
  "portionSize": "ขนาด Portion โดยประมาณ",
  "estimatedWeightG": number,
  "calories": number,
  "carbsG": number,
  "proteinG": number,
  "fatG": number,
  "fiberG": number,
  "sugarG": number,
  "sodiumMg": number,
  "ingredients": ["ส่วนประกอบ 1", "ส่วนประกอบ 2"],
  "marginOfError": "ช่วงความคลาดเคลื่อน เช่น ±20%",
  "assumptions": ["สมมติฐานในการประเมิน"],
  "confidenceLevel": "high" | "medium" | "low",
  "uncertainty": "อธิบายความไม่แน่นอนของการวิเคราะห์จากภาพ",
  "needsClarification": boolean,
  "clarificationQuestion": "คำถามเพิ่มเติมถึงผู้ใช้ หรือ null",
  "calorieRange": { "min": number, "max": number }
}`;

  const base64 = imageBuffer.toString('base64');
  const raw = await callGeminiAPI(
    apiKey,
    model,
    [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType,
              data: base64,
            },
          },
        ],
      },
    ],
    { responseMimeType: 'application/json' }
  );
  return safeParseJson<ImageFoodAnalysis>(raw);
}

export async function askNutritionAssistant(
  apiKey: string,
  model: string,
  question: string,
  context: NutritionAssistantContext
): Promise<string> {
  const systemInstruction = `คุณคือ AI Nutrition Assistant ของระบบ PossumFit
กฎสำคัญ:
1. ตอบเป็นภาษาไทยที่สุภาพ เข้าใจง่าย และอิงหลักโภชนาการที่ปลอดภัย
2. ใช้ข้อมูลจริงของผู้ใช้ที่แนบให้ด้านล่างเท่านั้นในการวิเคราะห์ ห้ามสร้างหรือสมมติข้อมูลการกินย้อนหลังหรือน้ำหนักขึ้นมาเองเด็ดขาด หากไม่มีข้อมูลให้แจ้งผู้ใช้ตามตรง
3. ไม่แนะนำการลดแคลอรี่ที่รุนแรงเกินไป
4. ใช้หน่วย kcal, g, kg, cm อย่างชัดเจน`;

  const contextPrompt = `ข้อมูลจริงของผู้ใช้จากระบบ:
${JSON.stringify(context, null, 2)}

คำถามของผู้ใช้: ${question}`;

  return callGeminiAPI(
    apiKey,
    model,
    [{ role: 'user', parts: [{ text: contextPrompt }] }],
    { systemInstruction }
  );
}
