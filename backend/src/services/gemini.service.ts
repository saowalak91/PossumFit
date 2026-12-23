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

export interface ImageFoodItem extends TextFoodAnalysis {
  /** Amount on the plate before eating (nutrition values above are for the eaten part). */
  servedWeightG: number;
  servedCalories: number;
  /** 0-100: share of the served amount that was eaten. 100 when there is no after-photo. */
  eatenPercent: number;
}

export interface ImageFoodAnalysis extends MultiFoodAnalysis {
  items: ImageFoodItem[];
  hasAfterPhoto: boolean;
  uncertainty: string;
  clarificationQuestion: string | null;
  calorieRange: { min: number; max: number };
}

export interface ImageInput {
  buffer: Buffer;
  mimeType: string;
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
  options?: { responseMimeType?: string; systemInstruction?: string; temperature?: number }
): Promise<string> {
  const requested = model || env.GEMINI_DEFAULT_MODEL;
  const candidates = Array.from(
    new Set([requested, 'gemini-3.5-flash-lite', 'gemini-3.8-flash'])
  );

  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: options?.temperature ?? 0.2,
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

export interface ReferenceFood {
  name: string;
  portion: string;
  weightG: number;
  calories: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
}

/** kcal implied by macros (Atwater: carbs 4, protein 4, fat 9). */
export function macroCalories(i: { carbsG: number; proteinG: number; fatG: number }): number {
  return i.carbsG * 4 + i.proteinG * 4 + i.fatG * 9;
}

/**
 * Make calories agree with the macros. LLMs often return a calorie number that does not
 * match their own carbs/protein/fat; the macros come from the per-ingredient breakdown and
 * are usually the more reliable of the two, so a large mismatch is resolved toward them.
 */
export function reconcileCalories<T extends TextFoodAnalysis>(item: T): T {
  const fromMacros = Math.round(macroCalories(item));
  if (fromMacros <= 0) return item;
  if (item.calories <= 0) {
    return { ...item, calories: fromMacros };
  }
  const diff = Math.abs(item.calories - fromMacros) / fromMacros;
  if (diff <= 0.15) return item;
  return {
    ...item,
    calories: fromMacros,
    assumptions: [
      ...item.assumptions,
      `ปรับแคลอรี่จาก ${Math.round(item.calories)} เป็น ${fromMacros} kcal ให้ตรงกับสารอาหารหลัก (คาร์บ×4 + โปรตีน×4 + ไขมัน×9)`,
    ].slice(0, 10),
  };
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

const THAI_PORTION_GUIDE = `แนวทางปริมาณและพลังงานอ้างอิง (ใช้เมื่อผู้ใช้ไม่ระบุปริมาณ):
- ข้าวสวย 1 ทัพพี ≈ 55-60 g ≈ 80 kcal; ข้าว 1 จาน (ราดแกง/กับข้าว) ≈ 2.5-3 ทัพพี ≈ 160 g ≈ 210 kcal; ข้าวเหนียว 1 ห่อ ≈ 100 g ≈ 230 kcal
- น้ำมันพืช 1 ช้อนชา = 5 g = 45 kcal; 1 ช้อนโต๊ะ = 14 g = 120 kcal
- อาหารผัดจานเดียว (กะเพรา ผัดซีอิ๊ว ข้าวผัด) ใช้น้ำมันประมาณ 1-1.5 ช้อนโต๊ะ ต่อจาน; ไข่ดาวทอด 1 ฟอง ≈ 120-140 kcal (ไข่ต้ม ≈ 75 kcal)
- ของทอดดูดซับน้ำมันประมาณ 10-15% ของน้ำหนัก; แกงกะทิใช้กะทิ ≈ 100-150 ml ต่อถ้วย (กะทิ 100 ml ≈ 190-230 kcal)
- ก๋วยเตี๋ยวน้ำ 1 ชาม ≈ 300-400 kcal; น้ำซุปขาตั้งหรือน้ำข้นเพิ่มไขมัน; เส้นลวกสุก ≈ 120-150 g ต่อชาม
- เนื้อสัตว์ปรุงสุกในจานอาหารตามสั่ง ≈ 60-90 g; หมูกรอบ/หมูสามชั้นมีไขมันสูงมาก (≈ 450-550 kcal ต่อ 100 g)
- เครื่องดื่มหวานร้านทั่วไป: น้ำตาล 1 ช้อนชา = 4 g = 16 kcal; นมข้นหวาน 1 ช้อนโต๊ะ ≈ 60 kcal; ชาไทย/กาแฟเย็นหวานปกติ 1 แก้ว 16-22 oz ≈ 250-400 kcal
- ผลไม้ 1 ส่วน ≈ 60-80 kcal; ขนมปังขาว 1 แผ่น ≈ 70-80 kcal`;

function formatReferenceFoods(foods: ReferenceFood[]): string {
  if (!foods.length) return '';
  const lines = foods
    .slice(0, 150)
    .map(
      (f) =>
        `- ${f.name} | ${f.portion} (${f.weightG} g) | ${f.calories} kcal | C ${f.carbsG} P ${f.proteinG} F ${f.fatG}`
    )
    .join('\n');
  return `\nฐานข้อมูลอาหารของระบบ (ค่าต่อ 1 หน่วยที่ระบุ) ถ้ารายการใดตรงหรือใกล้เคียง ให้ใช้ค่านี้เป็นหลักแล้วคูณตามปริมาณที่ผู้ใช้กิน และตั้ง confidenceLevel เป็น high:\n${lines}\n`;
}

export async function analyzeFoodFromText(
  apiKey: string,
  model: string,
  text: string,
  referenceFoods: ReferenceFood[] = []
): Promise<MultiFoodAnalysis> {
  const systemInstruction = `คุณคือนักกำหนดอาหาร (dietitian) ผู้เชี่ยวชาญด้านอาหารไทยและอาหารสากล ใช้ข้อมูลจากตารางคุณค่าทางโภชนาการอาหารไทย (กรมอนามัย/INMUCAL) และ USDA เป็นหลัก
หน้าที่: แยกข้อความของผู้ใช้ออกเป็นรายการอาหาร/เครื่องดื่มทีละรายการ แล้วประเมินคุณค่าทางโภชนาการของแต่ละรายการให้แม่นยำที่สุด

วิธีคำนวณ (ทำทุกรายการ):
1. ระบุปริมาณที่กินจริง: ถ้าผู้ใช้ระบุจำนวน/น้ำหนัก/ขนาด (เช่น 2 จาน, 3 ฟอง, 200 g, แก้วใหญ่, ครึ่งจาน) ต้องใช้ตามนั้นเสมอและคูณให้ถูก
2. แยกส่วนประกอบหลักพร้อมน้ำหนักกรัม รวมน้ำมันที่ใช้ปรุง น้ำตาล กะทิ น้ำจิ้ม/ซอส ซึ่งเป็นแหล่งพลังงานที่มักถูกประเมินต่ำ ใส่ไว้ใน ingredients เช่น "ข้าวสวย 160 g", "น้ำมัน 10 g"
3. รวม carbsG, proteinG, fatG จากส่วนประกอบ แล้วคำนวณ calories = carbsG×4 + proteinG×4 + fatG×9 (คลาดเคลื่อนได้ไม่เกิน 5%)
4. ประเมินแบบอาหารร้านทั่วไปในไทย ไม่ใช่สูตรคลีน เว้นแต่ผู้ใช้บอกว่าคลีน/ไม่ใส่น้ำมัน/ไม่หวาน

${THAI_PORTION_GUIDE}

กฎ:
- ข้อความอาจยาว มีหลายมื้อ หลายรายการ คั่นด้วยบรรทัดใหม่ จุลภาค หรือคำว่า "กับ" "และ" ให้แยกเป็นรายการย่อยทั้งหมด (สูงสุด 30 รายการ) แต่อาหารจานเดียวที่เป็นเมนูเดียวกัน (เช่น ข้าวกะเพราไก่ไข่ดาว) ให้นับเป็นรายการเดียว
- ระบุสมมติฐานที่สำคัญ (ขนาด ปริมาณน้ำมัน ความหวาน) ใน assumptions
- confidenceLevel: high = ระบุปริมาณชัดหรือตรงกับฐานข้อมูล, medium = เมนูมาตรฐานแต่ไม่ระบุปริมาณ, low = ข้อมูลไม่พอ
- ตัวเลขทั้งหมดต้องเป็น number (ไม่มีหน่วย) และไม่ติดลบ
- ตอบเป็น JSON ล้วนเท่านั้น ห้ามมีข้อความอื่น`;

  const prompt = `${formatReferenceFoods(referenceFoods)}
ข้อความของผู้ใช้:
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
      "ingredients": ["ส่วนประกอบ น้ำหนัก g"],
      "carbsG": 0,
      "proteinG": 0,
      "fatG": 0,
      "calories": 0,
      "fiberG": 0,
      "sugarG": 0,
      "sodiumMg": 0,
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
    { responseMimeType: 'application/json', systemInstruction, temperature: 0.1 }
  );

  const parsed = safeParseJson<any>(raw);
  const rawItems: any[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.items)
    ? parsed.items
    : parsed?.foodName
    ? [parsed]
    : [];

  const items = rawItems
    .map(normalizeItem)
    .filter((i) => i.foodName)
    .map(reconcileCalories)
    .slice(0, 30);
  if (items.length === 0) {
    throw new Error('AI ไม่พบรายการอาหารในข้อความ กรุณาระบุชื่ออาหารให้ชัดเจนขึ้น');
  }

  return {
    items,
    totals: sumTotals(items),
    summary: String(parsed?.summary || ''),
  };
}

function sumTotals(items: TextFoodAnalysis[]): MultiFoodAnalysis['totals'] {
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
  return totals;
}

/**
 * Turn the served-portion estimate into what was actually eaten. The model only judges the
 * share eaten; the arithmetic is done here so the numbers stay consistent.
 */
export function scaleToEaten(served: TextFoodAnalysis, eatenPercentRaw: unknown): ImageFoodItem {
  const pct = Math.min(100, Math.max(0, Math.round(num(eatenPercentRaw ?? 100))));
  const f = pct / 100;
  const r1 = (v: number) => Math.round(v * f * 10) / 10;
  return {
    ...served,
    portionSize: pct < 100 ? `${served.portionSize} (กิน ${pct}%)`.slice(0, 100) : served.portionSize,
    servedWeightG: served.estimatedWeightG,
    servedCalories: served.calories,
    eatenPercent: pct,
    estimatedWeightG: Math.round(served.estimatedWeightG * f),
    calories: Math.round(served.calories * f),
    carbsG: r1(served.carbsG),
    proteinG: r1(served.proteinG),
    fatG: r1(served.fatG),
    fiberG: r1(served.fiberG),
    sugarG: r1(served.sugarG),
    sodiumMg: Math.round(served.sodiumMg * f),
  };
}

export async function analyzeFoodFromImage(
  apiKey: string,
  model: string,
  before: ImageInput,
  after?: ImageInput,
  note?: string,
  referenceFoods: ReferenceFood[] = []
): Promise<ImageFoodAnalysis> {
  const hasAfter = Boolean(after);

  const systemInstruction = `คุณคือนักกำหนดอาหาร (dietitian) ผู้เชี่ยวชาญการประเมินปริมาณอาหารไทยจากภาพถ่าย ใช้ข้อมูลตารางคุณค่าทางโภชนาการอาหารไทย (กรมอนามัย/INMUCAL) และ USDA

วิธีประเมินจากภาพ (ทำทุกรายการ):
1. ระบุทุกจาน/ทุกรายการในภาพ "ก่อนกิน" รวมเครื่องดื่ม ของทานเล่น น้ำจิ้ม ถ้ามีหลายจานให้แยกเป็นหลายรายการ
2. ประเมินขนาดโดยเทียบกับวัตถุอ้างอิงในภาพ: จานข้าวทั่วไปเส้นผ่านศูนย์กลาง ≈ 22-25 cm, ชามก๋วยเตี๋ยว ≈ 16-18 cm, ช้อนกินข้าวยาว ≈ 15-18 cm, แก้วน้ำ ≈ 250-500 ml, กล่องโฟม/กล่องข้าวมาตรฐาน ≈ 600-750 ml, มือผู้ใหญ่กว้าง ≈ 8-9 cm ดูความสูง/ความหนาของกองอาหารด้วย ไม่ใช่แค่พื้นที่
3. แยกส่วนประกอบพร้อมน้ำหนักกรัม รวมน้ำมันที่เห็นเงา/ซึมในอาหาร กะทิ น้ำตาล ซอส ใส่ไว้ใน ingredients เช่น "ข้าวสวย 180 g", "น้ำมัน 12 g"
4. รวม carbsG, proteinG, fatG แล้วคำนวณ calories = carbsG×4 + proteinG×4 + fatG×9 (คลาดเคลื่อนไม่เกิน 5%)
5. ประเมินแบบอาหารร้านทั่วไปในไทย เว้นแต่ภาพหรือหมายเหตุบอกว่าเป็นสูตรคลีน
${
  hasAfter
    ? `
มีภาพ 2 ภาพ: ภาพแรกคือ "ก่อนกิน" ภาพที่สองคือ "หลังกิน" (จาน/ภาชนะเดียวกัน)
6. ค่าโภชนาการทั้งหมดในแต่ละรายการให้เป็นของปริมาณ "ก่อนกิน" (เต็มจาน)
7. เปรียบเทียบสองภาพแล้วประเมิน eatenPercent (0-100) = สัดส่วนที่กินไปจริงของรายการนั้น ดูจากปริมาณที่เหลือในภาพหลังกิน (ถ้ารายการไม่ปรากฏในภาพหลังกินเลยหรือภาชนะว่าง = 100)
8. ถ้าส่วนประกอบในจานเดียวกันเหลือไม่เท่ากัน (เช่น กินกับข้าวหมดแต่เหลือข้าว หรือเหลือน้ำซุป) ให้แยกส่วนประกอบนั้นเป็นรายการของตัวเอง เพื่อให้ eatenPercent ของแต่ละรายการถูกต้อง เช่น "ข้าวสวย" กับ "หมูผัดกะเพรา" แยกกัน
9. น้ำซุป/น้ำแกงที่เหลือ ให้นับไขมันและโซเดียมส่วนที่เหลือออกด้วย; กระดูก เปลือก ก้าง ที่เหลือไม่ใช่ส่วนที่ไม่ได้กิน
10. ระบุสิ่งที่เห็นว่าเหลือใน assumptions เช่น "เหลือข้าวประมาณ 1/3"`
    : `
6. ค่าโภชนาการเป็นของปริมาณในภาพทั้งหมด และตั้ง eatenPercent = 100 เว้นแต่หมายเหตุของผู้ใช้บอกสัดส่วนที่กิน (เช่น "กินไปครึ่งจาน" = 50)`
}

${THAI_PORTION_GUIDE}

กฎ:
- หมายเหตุจากผู้ใช้ (ถ้ามี) เชื่อถือได้มากกว่าการเดาจากภาพ เช่น ชื่อเมนู ปริมาณ ไม่ใส่น้ำตาล
- confidenceLevel: high = เห็นชัดและมีวัตถุอ้างอิงขนาด, medium = เมนูชัดแต่กะขนาดยาก, low = มองไม่ชัดหรือมีส่วนที่ซ่อนอยู่ (เช่น ใต้ข้าว ในน้ำแกงทึบ)
- ถ้าไม่แน่ใจในสิ่งที่สำคัญต่อแคลอรี่ (เช่น เครื่องดื่มหวานหรือไม่ มีข้าวใต้กับข้าวหรือไม่) ให้ใส่ clarificationQuestion ภาษาไทยหนึ่งคำถาม ไม่เช่นนั้นเป็น null
- ตัวเลขทั้งหมดต้องเป็น number ไม่มีหน่วย และไม่ติดลบ
- ตอบเป็น JSON ล้วนเท่านั้น`;

  const prompt = `${formatReferenceFoods(referenceFoods)}${
    note ? `\nหมายเหตุจากผู้ใช้: """${note}"""\n` : ''
  }
ส่งกลับ JSON ตามโครงสร้างนี้:
{
  "items": [
    {
      "foodName": "ชื่ออาหารภาษาไทย",
      "portionSize": "เช่น 1 จาน",
      "estimatedWeightG": 0,
      "ingredients": ["ส่วนประกอบ น้ำหนัก g"],
      "carbsG": 0,
      "proteinG": 0,
      "fatG": 0,
      "calories": 0,
      "fiberG": 0,
      "sugarG": 0,
      "sodiumMg": 0,
      "eatenPercent": 100,
      "marginOfError": "±20%",
      "assumptions": ["..."],
      "confidenceLevel": "high | medium | low"
    }
  ],
  "summary": "สรุปสั้นๆ ภาษาไทย 1-2 ประโยค${hasAfter ? ' รวมว่ากินไปประมาณเท่าไร' : ''}",
  "uncertainty": "อธิบายสั้นๆ ว่าส่วนไหนประเมินยาก",
  "clarificationQuestion": null
}`;

  const parts: Array<Record<string, unknown>> = [
    { text: hasAfter ? 'ภาพที่ 1: ก่อนกิน' : 'ภาพอาหาร' },
    { inlineData: { mimeType: before.mimeType, data: before.buffer.toString('base64') } },
  ];
  if (after) {
    parts.push(
      { text: 'ภาพที่ 2: หลังกิน (ส่วนที่เหลือ)' },
      { inlineData: { mimeType: after.mimeType, data: after.buffer.toString('base64') } }
    );
  }
  parts.push({ text: prompt });

  const raw = await callGeminiAPI(apiKey, model, [{ role: 'user', parts }], {
    responseMimeType: 'application/json',
    systemInstruction,
    temperature: 0.1,
  });

  const parsed = safeParseJson<any>(raw);
  const rawItems: any[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.items)
    ? parsed.items
    : parsed?.foodName
    ? [parsed]
    : [];

  const items = rawItems
    .slice(0, 20)
    .map((r) => scaleToEaten(reconcileCalories(normalizeItem(r)), r?.eatenPercent))
    .filter((i) => i.foodName);
  if (items.length === 0) {
    throw new Error('AI ไม่พบอาหารในรูป กรุณาถ่ายให้เห็นอาหารชัดเจนขึ้น');
  }

  const totals = sumTotals(items);
  const q = parsed?.clarificationQuestion;
  return {
    items,
    totals,
    summary: String(parsed?.summary || ''),
    hasAfterPhoto: hasAfter,
    uncertainty: String(parsed?.uncertainty || ''),
    clarificationQuestion: q && String(q).trim() && String(q) !== 'null' ? String(q) : null,
    calorieRange: {
      min: Math.round(totals.calories * 0.8),
      max: Math.round(totals.calories * 1.2),
    },
  };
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
