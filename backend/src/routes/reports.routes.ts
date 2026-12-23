import { Router, Request, Response } from 'express';
import { getDb } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { analyzeWeightTrend } from '../utils/nutrition';
import { ReportDay, STEP_GOAL, dayStatus, summarizeReport } from '../utils/report';

const router = Router();
router.use(requireAuth);

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const addDays = (d: string, n: number) => {
  const t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
};

router.get('/', async (req: Request, res: Response) => {
  const period = req.query.period === 'monthly' ? 'monthly' : 'weekly';
  const days = period === 'monthly' ? 30 : 7;
  // The client sends its local date; the server clock is UTC.
  const endDate = dateRegex.test(String(req.query.endDate ?? ''))
    ? String(req.query.endDate)
    : new Date().toISOString().slice(0, 10);
  const startDate = addDays(endDate, -(days - 1));
  const userId = req.user!.userId;
  const range = [userId, startDate, endDate];

  try {
    const db = getDb();
    const [foodRes, metricsRes, exerciseRes, weightRes, profileRes] = await Promise.all([
      db.query(
        `SELECT TO_CHAR(log_date, 'YYYY-MM-DD') AS day, SUM(calories) AS calories,
           SUM(carbs_g) AS carbs_g, SUM(protein_g) AS protein_g, SUM(fat_g) AS fat_g
         FROM food_logs WHERE user_id = $1 AND log_date BETWEEN $2 AND $3
         GROUP BY log_date`,
        range
      ),
      db.query(
        `SELECT TO_CHAR(log_date, 'YYYY-MM-DD') AS day, steps, water_ml
         FROM daily_metrics WHERE user_id = $1 AND log_date BETWEEN $2 AND $3`,
        range
      ),
      db.query(
        `SELECT TO_CHAR(log_date, 'YYYY-MM-DD') AS day, SUM(duration_min) AS minutes,
           SUM(active_kcal) AS kcal
         FROM exercise_logs WHERE user_id = $1 AND log_date BETWEEN $2 AND $3
         GROUP BY log_date`,
        range
      ),
      db.query(
        `SELECT TO_CHAR(log_date, 'YYYY-MM-DD') AS day, weight_kg
         FROM weight_logs WHERE user_id = $1 AND log_date BETWEEN $2 AND $3
         ORDER BY log_date ASC`,
        range
      ),
      db.query(
        `SELECT tdee_kcal, target_calories_kcal, carb_pct, protein_pct, fat_pct
         FROM user_profiles WHERE user_id = $1`,
        [userId]
      ),
    ]);

    const p = profileRes.rows[0];
    const targetCalories = Math.round(Number(p?.target_calories_kcal ?? 1500)) || 1500;
    const targets = {
      calories: targetCalories,
      tdee: Math.round(Number(p?.tdee_kcal ?? 2000)) || 2000,
      carbPct: Number(p?.carb_pct ?? 40),
      proteinPct: Number(p?.protein_pct ?? 30),
      fatPct: Number(p?.fat_pct ?? 30),
      proteinG: Math.round((targetCalories * Number(p?.protein_pct ?? 30)) / 100 / 4),
    };

    const food = new Map(foodRes.rows.map((r) => [r.day, r]));
    const metrics = new Map(metricsRes.rows.map((r) => [r.day, r]));
    const exercise = new Map(exerciseRes.rows.map((r) => [r.day, r]));

    const series: ReportDay[] = [];
    for (let i = 0; i < days; i++) {
      const date = addDays(startDate, i);
      const f = food.get(date);
      const m = metrics.get(date);
      const e = exercise.get(date);
      const calories = f ? Math.round(Number(f.calories)) : null;
      series.push({
        date,
        calories,
        proteinG: f ? Math.round(Number(f.protein_g) * 10) / 10 : 0,
        carbsG: f ? Math.round(Number(f.carbs_g) * 10) / 10 : 0,
        fatG: f ? Math.round(Number(f.fat_g) * 10) / 10 : 0,
        steps: Number(m?.steps ?? 0),
        waterMl: Number(m?.water_ml ?? 0),
        exerciseMin: Number(e?.minutes ?? 0),
        exerciseKcal: Number(e?.kcal ?? 0),
        status: calories === null ? null : dayStatus(calories, targetCalories),
      });
    }

    const weightPoints = weightRes.rows.map((w) => ({
      logDate: w.day as string,
      weightKg: Number(w.weight_kg),
    }));
    const summary = summarizeReport(series, targets, {
      start: weightPoints[0]?.weightKg ?? null,
      latest: weightPoints[weightPoints.length - 1]?.weightKg ?? null,
    });

    res.json({
      period,
      startDate,
      endDate,
      daysTotal: days,
      stepGoal: STEP_GOAL,
      targets,
      ...summary,
      weightTrend: analyzeWeightTrend(weightPoints),
      days: series,
    });
  } catch {
    res.status(500).json({ error: 'สรุปรายงานไม่สำเร็จ กรุณาลองใหม่' });
  }
});

export default router;
