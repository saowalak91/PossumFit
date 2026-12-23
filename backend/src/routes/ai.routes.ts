import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { aiApiLimiter } from '../middleware/rateLimit';
import { imageUpload } from '../middleware/upload';
import { decryptSecret } from '../utils/crypto';
import { env } from '../config/env';
import {
  analyzeFoodFromText,
  analyzeFoodFromImage,
  askNutritionAssistant,
  ReferenceFood,
} from '../services/gemini.service';
import { analyzeWeightTrend } from '../utils/nutrition';

const router = Router();
router.use(requireAuth);

async function resolveUserGeminiConfig(userId: string): Promise<{ apiKey: string; model: string }> {
  const db = getDb();
  const res = await db.query<{
    gemini_api_key_encrypted: string | null;
    gemini_model: string;
  }>('SELECT gemini_api_key_encrypted, gemini_model FROM users WHERE id = $1', [userId]);

  const row = res.rows[0];
  let apiKey = env.GEMINI_SYSTEM_API_KEY;
  if (row?.gemini_api_key_encrypted) {
    apiKey = decryptSecret(row.gemini_api_key_encrypted);
  }

  if (!apiKey) {
    throw new Error('ยังไม่ได้ตั้งค่า Google Gemini API Key กรุณาไปที่หน้า Settings เพื่อเพิ่ม Key ของคุณ');
  }

  return {
    apiKey,
    model: row?.gemini_model || env.GEMINI_DEFAULT_MODEL,
  };
}

/** Public foods plus the user's own saved foods, given to the AI as reference values. */
async function loadReferenceFoods(userId: string): Promise<ReferenceFood[]> {
  try {
    const res = await getDb().query(
      `SELECT name, default_portion_size, default_weight_g, calories, carbs_g, protein_g, fat_g
       FROM foods
       WHERE (is_public = TRUE OR user_id = $1) AND data_source <> 'ai' AND calories > 0
       ORDER BY (user_id = $1) DESC NULLS LAST, created_at DESC
       LIMIT 150`,
      [userId]
    );
    return res.rows.map((r) => ({
      name: r.name,
      portion: r.default_portion_size,
      weightG: Number(r.default_weight_g),
      calories: Number(r.calories),
      carbsG: Number(r.carbs_g),
      proteinG: Number(r.protein_g),
      fatG: Number(r.fat_g),
    }));
  } catch {
    return [];
  }
}

const textSchema = z.object({
  text: z
    .string()
    .trim()
    .min(2, 'กรุณากรอกรายละเอียดอาหาร')
    .max(4000, 'ข้อความยาวเกินไป (สูงสุด 4,000 ตัวอักษร)'),
});

const chatSchema = z.object({
  question: z.string().min(1, 'กรุณากรอกคำถาม').max(1000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

router.post('/analyze-text', aiApiLimiter, async (req: Request, res: Response) => {
  const parsed = textSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
    return;
  }

  try {
    const { apiKey, model } = await resolveUserGeminiConfig(req.user!.userId);
    const referenceFoods = await loadReferenceFoods(req.user!.userId);
    const analysis = await analyzeFoodFromText(apiKey, model, parsed.data.text, referenceFoods);
    res.json({ analysis, dataSource: 'ai' });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'ไม่สามารถวิเคราะห์อาหารได้' });
  }
});

router.post(
  '/analyze-image',
  aiApiLimiter,
  // `image` = before eating (required), `after` = leftovers after eating (optional).
  imageUpload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'after', maxCount: 1 },
  ]),
  async (req: Request, res: Response) => {
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const before = files.image?.[0];
    const after = files.after?.[0];
    if (!before) {
      res.status(400).json({ error: 'กรุณาอัปโหลดรูปอาหารก่อนกิน (JPEG, PNG, WebP, HEIC ไม่เกิน 10MB)' });
      return;
    }

    try {
      const { apiKey, model } = await resolveUserGeminiConfig(req.user!.userId);
      const referenceFoods = await loadReferenceFoods(req.user!.userId);
      const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 300) : undefined;
      const analysis = await analyzeFoodFromImage(
        apiKey,
        model,
        { buffer: before.buffer, mimeType: before.mimetype },
        after ? { buffer: after.buffer, mimeType: after.mimetype } : undefined,
        note,
        referenceFoods
      );
      res.json({ analysis, dataSource: 'ai' });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'ไม่สามารถวิเคราะห์รูปภาพได้' });
    }
  }
);

router.post('/chat', aiApiLimiter, async (req: Request, res: Response) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'คำถามไม่ถูกต้อง' });
    return;
  }

  const today = parsed.data.date ?? new Date().toISOString().slice(0, 10);
  const db = getDb();

  try {
    const { apiKey, model } = await resolveUserGeminiConfig(req.user!.userId);

    const [profileRes, todayLogsRes, last7Res, last30Res, weightRes] = await Promise.all([
      db.query('SELECT * FROM user_profiles WHERE user_id = $1', [req.user!.userId]),
      db.query(
        'SELECT meal_type, food_name, portion_size, calories, carbs_g, protein_g, fat_g FROM food_logs WHERE user_id = $1 AND log_date = $2',
        [req.user!.userId, today]
      ),
      db.query(
        `SELECT COUNT(DISTINCT log_date) AS days, COALESCE(SUM(calories),0) AS calories, COALESCE(SUM(protein_g),0) AS protein
         FROM food_logs WHERE user_id = $1 AND log_date >= ($2::date - INTERVAL '6 days') AND log_date <= $2::date`,
        [req.user!.userId, today]
      ),
      db.query(
        `SELECT COUNT(DISTINCT log_date) AS days, COALESCE(SUM(calories),0) AS calories, COALESCE(SUM(protein_g),0) AS protein
         FROM food_logs WHERE user_id = $1 AND log_date >= ($2::date - INTERVAL '29 days') AND log_date <= $2::date`,
        [req.user!.userId, today]
      ),
      db.query(
        'SELECT TO_CHAR(log_date, \'YYYY-MM-DD\') AS day, weight_kg FROM weight_logs WHERE user_id = $1 ORDER BY log_date ASC LIMIT 30',
        [req.user!.userId]
      ),
    ]);

    const todayTotals = todayLogsRes.rows.reduce(
      (acc, r) => ({
        calories: acc.calories + Number(r.calories),
        carbsG: acc.carbsG + Number(r.carbs_g),
        proteinG: acc.proteinG + Number(r.protein_g),
        fatG: acc.fatG + Number(r.fat_g),
      }),
      { calories: 0, carbsG: 0, proteinG: 0, fatG: 0 }
    );

    const weightTrend = analyzeWeightTrend(
      weightRes.rows.map((w) => ({ logDate: w.day, weightKg: Number(w.weight_kg) }))
    );

    const answer = await askNutritionAssistant(apiKey, model, parsed.data.question, {
      profile: profileRes.rows[0] ?? null,
      todaySummary: {
        date: today,
        totals: todayTotals,
        meals: todayLogsRes.rows,
      },
      recent7DaysSummary: last7Res.rows[0] ?? {},
      monthlySummary: last30Res.rows[0] ?? {},
      weightTrend: {
        latestWeight: weightTrend.latestWeight,
        latest7dAvg: weightTrend.latest7dAvg,
        weeklyRateKg: weightTrend.weeklyRateKg,
        trendSummary: weightTrend.trendSummary,
      },
    });

    await db.query(
      'INSERT INTO ai_messages (user_id, role, content) VALUES ($1, $2, $3), ($1, $4, $5)',
      [req.user!.userId, 'user', parsed.data.question, 'assistant', answer]
    );

    res.json({ answer });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'ไม่สามารถเชื่อมต่อ AI ได้' });
  }
});

router.get('/history', async (req: Request, res: Response) => {
  const db = getDb();
  const result = await db.query(
    'SELECT id, role, content, created_at FROM ai_messages WHERE user_id = $1 ORDER BY created_at ASC LIMIT 50',
    [req.user!.userId]
  );
  res.json({ messages: result.rows });
});

export default router;
