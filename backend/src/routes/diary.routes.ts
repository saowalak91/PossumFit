import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { calculateNutritionPlan, evaluateDailyQuality } from '../utils/nutrition';

const router = Router();
router.use(requireAuth);

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const foodLogSchema = z.object({
  foodId: z.string().uuid().optional().nullable(),
  logDate: z.string().regex(dateRegex, 'รูปแบบวันที่ต้องเป็น YYYY-MM-DD'),
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'beverage']),
  foodName: z.string().min(1, 'กรุณากรอกชื่ออาหาร').max(255),
  portionSize: z.string().max(100).default('1 หน่วยบริโภค'),
  servings: z.coerce.number().positive().max(100).default(1),
  weightG: z.coerce.number().min(0).max(10000).default(100),
  calories: z.coerce.number().min(0).max(20000),
  carbsG: z.coerce.number().min(0).max(5000).default(0),
  proteinG: z.coerce.number().min(0).max(5000).default(0),
  fatG: z.coerce.number().min(0).max(5000).default(0),
  fiberG: z.coerce.number().min(0).max(1000).default(0),
  sugarG: z.coerce.number().min(0).max(1000).default(0),
  sodiumMg: z.coerce.number().min(0).max(50000).default(0),
  dataSource: z.enum(['database', 'user', 'ai']).default('user'),
  confidenceLevel: z.enum(['high', 'medium', 'low']).default('high'),
  aiMetadata: z.record(z.unknown()).optional().nullable(),
});

const dailyMetricsSchema = z.object({
  logDate: z.string().regex(dateRegex),
  waterMl: z.coerce.number().int().min(0).max(20000).optional(),
  activityCaloriesBurned: z.coerce.number().int().min(0).max(10000).optional(),
  steps: z.coerce.number().int().min(0).max(200000).optional(),
});

const copyDiarySchema = z.object({
  fromDate: z.string().regex(dateRegex),
  toDate: z.string().regex(dateRegex),
});

router.get('/', async (req: Request, res: Response) => {
  const date = String(req.query.date ?? new Date().toISOString().slice(0, 10));
  if (!dateRegex.test(date)) {
    res.status(400).json({ error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' });
    return;
  }

  const db = getDb();
  const [logsRes, metricsRes, profileRes] = await Promise.all([
    db.query(
      'SELECT * FROM food_logs WHERE user_id = $1 AND log_date = $2 ORDER BY created_at ASC',
      [req.user!.userId, date]
    ),
    db.query(
      'SELECT water_ml, activity_calories_burned, steps FROM daily_metrics WHERE user_id = $1 AND log_date = $2',
      [req.user!.userId, date]
    ),
    db.query('SELECT * FROM user_profiles WHERE user_id = $1', [req.user!.userId]),
  ]);

  const totals = logsRes.rows.reduce(
    (acc, row) => ({
      calories: acc.calories + Number(row.calories),
      carbsG: acc.carbsG + Number(row.carbs_g),
      proteinG: acc.proteinG + Number(row.protein_g),
      fatG: acc.fatG + Number(row.fat_g),
      fiberG: acc.fiberG + Number(row.fiber_g),
      sugarG: acc.sugarG + Number(row.sugar_g),
      sodiumMg: acc.sodiumMg + Number(row.sodium_mg),
    }),
    { calories: 0, carbsG: 0, proteinG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0 }
  );

  const metrics = metricsRes.rows[0] ?? { water_ml: 0, activity_calories_burned: 0, steps: 0 };
  let targets = {
    tdee: 2000,
    targetCalories: 1500,
    carbsG: 150,
    proteinG: 113,
    fatG: 50,
  };

  if (profileRes.rows.length > 0) {
    const p = profileRes.rows[0];
    const plan = calculateNutritionPlan({
      gender: p.gender,
      age: Number(p.age),
      heightCm: Number(p.height_cm),
      weightKg: Number(p.current_weight_kg),
      targetWeightKg: Number(p.target_weight_kg),
      activityLevel: p.activity_level,
      deficitPreset: p.deficit_preset,
      dailyDeficitKcal: Number(p.daily_deficit_kcal),
      macroPreset: p.macro_preset,
      carbPct: Number(p.carb_pct),
      proteinPct: Number(p.protein_pct),
      fatPct: Number(p.fat_pct),
    });
    targets = {
      tdee: Math.round(plan.tdee),
      targetCalories: plan.targetCalories,
      carbsG: plan.macros.carbsG,
      proteinG: plan.macros.proteinG,
      fatG: plan.macros.fatG,
    };
  }

  const quality = evaluateDailyQuality(totals, targets.targetCalories, targets.proteinG);

  res.json({
    date,
    logs: logsRes.rows,
    totals: {
      calories: Math.round(totals.calories),
      carbsG: Math.round(totals.carbsG * 10) / 10,
      proteinG: Math.round(totals.proteinG * 10) / 10,
      fatG: Math.round(totals.fatG * 10) / 10,
      fiberG: Math.round(totals.fiberG * 10) / 10,
      sugarG: Math.round(totals.sugarG * 10) / 10,
      sodiumMg: Math.round(totals.sodiumMg),
    },
    metrics: {
      waterMl: Number(metrics.water_ml),
      activityCaloriesBurned: Number(metrics.activity_calories_burned),
      steps: Number(metrics.steps ?? 0),
    },
    targets,
    actualDeficit: Math.round(targets.tdee - totals.calories),
    quality,
  });
});

router.post('/', async (req: Request, res: Response) => {
  const parsed = foodLogSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
    return;
  }

  const d = parsed.data;
  const db = getDb();
  const result = await db.query(
    `INSERT INTO food_logs (
      user_id, food_id, log_date, meal_type, food_name, portion_size,
      servings, weight_g, calories, carbs_g, protein_g, fat_g,
      fiber_g, sugar_g, sodium_mg, data_source, confidence_level, ai_metadata
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
    RETURNING *`,
    [
      req.user!.userId,
      d.foodId ?? null,
      d.logDate,
      d.mealType,
      d.foodName,
      d.portionSize,
      d.servings,
      d.weightG,
      d.calories,
      d.carbsG,
      d.proteinG,
      d.fatG,
      d.fiberG,
      d.sugarG,
      d.sodiumMg,
      d.dataSource,
      d.confidenceLevel,
      d.aiMetadata ? JSON.stringify(d.aiMetadata) : null,
    ]
  );

  res.status(201).json({ log: result.rows[0] });
});

router.put('/daily-metrics', async (req: Request, res: Response) => {
  const parsed = dailyMetricsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' });
    return;
  }

  const { logDate, waterMl, activityCaloriesBurned, steps } = parsed.data;
  const db = getDb();
  const existing = await db.query(
    'SELECT water_ml, activity_calories_burned, steps FROM daily_metrics WHERE user_id = $1 AND log_date = $2',
    [req.user!.userId, logDate]
  );

  const nextWater = waterMl ?? Number(existing.rows[0]?.water_ml ?? 0);
  const nextActivity =
    activityCaloriesBurned ?? Number(existing.rows[0]?.activity_calories_burned ?? 0);
  const nextSteps = steps ?? Number(existing.rows[0]?.steps ?? 0);

  await db.query(
    `INSERT INTO daily_metrics (user_id, log_date, water_ml, activity_calories_burned, steps, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (user_id, log_date) DO UPDATE SET
       water_ml = EXCLUDED.water_ml,
       activity_calories_burned = EXCLUDED.activity_calories_burned,
       steps = EXCLUDED.steps,
       updated_at = NOW()`,
    [req.user!.userId, logDate, nextWater, nextActivity, nextSteps]
  );

  res.json({ logDate, waterMl: nextWater, activityCaloriesBurned: nextActivity, steps: nextSteps });
});

router.post('/copy', async (req: Request, res: Response) => {
  const parsed = copyDiarySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'รูปแบบวันที่ไม่ถูกต้อง' });
    return;
  }

  const { fromDate, toDate } = parsed.data;
  const db = getDb();
  const sourceLogs = await db.query(
    'SELECT * FROM food_logs WHERE user_id = $1 AND log_date = $2',
    [req.user!.userId, fromDate]
  );

  if (sourceLogs.rows.length === 0) {
    res.status(404).json({ error: 'ไม่พบรายการอาหารในวันที่ต้นทาง' });
    return;
  }

  for (const row of sourceLogs.rows) {
    await db.query(
      `INSERT INTO food_logs (
        user_id, food_id, log_date, meal_type, food_name, portion_size,
        servings, weight_g, calories, carbs_g, protein_g, fat_g,
        fiber_g, sugar_g, sodium_mg, data_source, confidence_level, ai_metadata
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        req.user!.userId,
        row.food_id,
        toDate,
        row.meal_type,
        row.food_name,
        row.portion_size,
        row.servings,
        row.weight_g,
        row.calories,
        row.carbs_g,
        row.protein_g,
        row.fat_g,
        row.fiber_g,
        row.sugar_g,
        row.sodium_mg,
        row.data_source,
        row.confidence_level,
        row.ai_metadata ? JSON.stringify(row.ai_metadata) : null,
      ]
    );
  }

  res.json({ copiedCount: sourceLogs.rows.length });
});

router.put('/:id', async (req: Request, res: Response) => {
  const parsed = foodLogSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
    return;
  }

  const db = getDb();
  const existing = await db.query(
    'SELECT * FROM food_logs WHERE id = $1 AND user_id = $2',
    [req.params.id, req.user!.userId]
  );
  if (existing.rows.length === 0) {
    res.status(404).json({ error: 'ไม่พบรายการอาหาร' });
    return;
  }

  const cur = existing.rows[0];
  const d = parsed.data;
  const updated = await db.query(
    `UPDATE food_logs SET
      meal_type = $1, food_name = $2, portion_size = $3, servings = $4,
      weight_g = $5, calories = $6, carbs_g = $7, protein_g = $8, fat_g = $9,
      fiber_g = $10, sugar_g = $11, sodium_mg = $12, updated_at = NOW()
     WHERE id = $13 AND user_id = $14
     RETURNING *`,
    [
      d.mealType ?? cur.meal_type,
      d.foodName ?? cur.food_name,
      d.portionSize ?? cur.portion_size,
      d.servings ?? cur.servings,
      d.weightG ?? cur.weight_g,
      d.calories ?? cur.calories,
      d.carbsG ?? cur.carbs_g,
      d.proteinG ?? cur.protein_g,
      d.fatG ?? cur.fat_g,
      d.fiberG ?? cur.fiber_g,
      d.sugarG ?? cur.sugar_g,
      d.sodiumMg ?? cur.sodium_mg,
      req.params.id,
      req.user!.userId,
    ]
  );

  res.json({ log: updated.rows[0] });
});

router.delete('/:id', async (req: Request, res: Response) => {
  const db = getDb();
  const result = await db.query(
    'DELETE FROM food_logs WHERE id = $1 AND user_id = $2 RETURNING id',
    [req.params.id, req.user!.userId]
  );
  if (result.rows.length === 0) {
    res.status(404).json({ error: 'ไม่พบรายการอาหาร' });
    return;
  }
  res.json({ deleted: true });
});

export default router;
