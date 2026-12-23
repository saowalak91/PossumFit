import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { ACTIVITY_TYPES, ActivityType, BodyInfo, estimateActiveKcal, heartRateZone } from '../utils/exercise';

const router = Router();
router.use(requireAuth);

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce.number().int().min(min).max(max).nullable()
  );

const exerciseSchema = z
  .object({
    logDate: z.string().regex(dateRegex, 'รูปแบบวันที่ต้องเป็น YYYY-MM-DD'),
    activityType: z.enum(Object.keys(ACTIVITY_TYPES) as [ActivityType, ...ActivityType[]]),
    durationMin: z.coerce
      .number()
      .int()
      .min(1, 'กรุณาใส่เวลาที่ออกกำลังกาย')
      .max(1440),
    distanceKm: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : v),
      z.coerce.number().min(0).max(500).nullable()
    ),
    avgHr: optionalInt(30, 250),
    maxHr: optionalInt(30, 250),
    /** From the watch. Leave empty to estimate from heart rate or activity type. */
    activeKcal: optionalInt(0, 10000),
    note: z.string().max(300).default(''),
  })
  .refine((d) => !d.avgHr || !d.maxHr || d.maxHr >= d.avgHr, {
    message: 'ชีพจรสูงสุดต้องไม่น้อยกว่าชีพจรเฉลี่ย',
  });

const COLUMNS = `id, TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date, activity_type, duration_min,
  distance_km, avg_hr, max_hr, active_kcal, kcal_source, note`;

async function loadBody(userId: string): Promise<BodyInfo | null> {
  const res = await getDb().query(
    'SELECT gender, age, current_weight_kg, bmr_kcal FROM user_profiles WHERE user_id = $1',
    [userId]
  );
  const p = res.rows[0];
  if (!p) return null;
  return {
    gender: p.gender,
    age: Number(p.age),
    weightKg: Number(p.current_weight_kg),
    bmrKcal: Number(p.bmr_kcal),
  };
}

/** Keep daily_metrics.activity_calories_burned equal to the day's workout total. */
async function syncDailyActivity(userId: string, date: string) {
  await getDb().query(
    `INSERT INTO daily_metrics (user_id, log_date, activity_calories_burned, updated_at)
     VALUES ($1, $2::date, LEAST(10000, (SELECT COALESCE(SUM(active_kcal), 0) FROM exercise_logs
             WHERE user_id = $1 AND log_date = $2::date)), NOW())
     ON CONFLICT (user_id, log_date) DO UPDATE SET
       activity_calories_burned = EXCLUDED.activity_calories_burned,
       updated_at = NOW()`,
    [userId, date]
  );
}

function decorate(row: any, age: number | null) {
  const avgHr = row.avg_hr ? Number(row.avg_hr) : null;
  return {
    ...row,
    distance_km: row.distance_km === null ? null : Number(row.distance_km),
    activity_label: ACTIVITY_TYPES[row.activity_type as ActivityType]?.label ?? row.activity_type,
    hr_zone: avgHr && age ? heartRateZone(avgHr, age) : null,
  };
}

router.get('/', async (req: Request, res: Response) => {
  const date = String(req.query.date ?? '');
  if (!dateRegex.test(date)) {
    res.status(400).json({ error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' });
    return;
  }
  try {
    const [logs, body] = await Promise.all([
      getDb().query(
        `SELECT ${COLUMNS} FROM exercise_logs WHERE user_id = $1 AND log_date = $2 ORDER BY created_at`,
        [req.user!.userId, date]
      ),
      loadBody(req.user!.userId),
    ]);
    const exercises = logs.rows.map((r) => decorate(r, body?.age ?? null));
    res.json({
      exercises,
      totals: {
        activeKcal: exercises.reduce((s, e) => s + Number(e.active_kcal), 0),
        durationMin: exercises.reduce((s, e) => s + Number(e.duration_min), 0),
      },
      activityTypes: Object.entries(ACTIVITY_TYPES).map(([id, v]) => ({ id, label: v.label })),
    });
  } catch {
    res.status(500).json({ error: 'โหลดข้อมูลการออกกำลังกายไม่สำเร็จ' });
  }
});

async function save(req: Request, res: Response, id?: string) {
  const parsed = exerciseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
    return;
  }
  const d = parsed.data;
  const userId = req.user!.userId;
  try {
    const body = await loadBody(userId);
    let kcal = d.activeKcal;
    let source: 'device' | 'heart_rate' | 'met' = 'device';
    if (kcal === null) {
      const est = estimateActiveKcal(d, body);
      if (!est) {
        res.status(400).json({
          error: 'กรุณาใส่แคลอรี่จากนาฬิกา หรือกรอกข้อมูลส่วนตัว (น้ำหนัก) เพื่อให้ระบบประมาณให้',
        });
        return;
      }
      kcal = est.kcal;
      source = est.source;
    }

    const values = [
      userId,
      d.logDate,
      d.activityType,
      d.durationMin,
      d.distanceKm,
      d.avgHr,
      d.maxHr,
      kcal,
      source,
      d.note,
    ];
    let previousDate: string | null = null;
    let result;
    if (id) {
      const prev = await getDb().query(
        "SELECT TO_CHAR(log_date, 'YYYY-MM-DD') AS d FROM exercise_logs WHERE id = $1 AND user_id = $2",
        [id, userId]
      );
      previousDate = prev.rows[0]?.d ?? null;
      result = await getDb().query(
        `UPDATE exercise_logs SET log_date = $2, activity_type = $3, duration_min = $4,
           distance_km = $5, avg_hr = $6, max_hr = $7, active_kcal = $8, kcal_source = $9, note = $10
         WHERE id = $11 AND user_id = $1 RETURNING ${COLUMNS}`,
        [...values, id]
      );
    } else {
      result = await getDb().query(
        `INSERT INTO exercise_logs (user_id, log_date, activity_type, duration_min, distance_km,
           avg_hr, max_hr, active_kcal, kcal_source, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING ${COLUMNS}`,
        values
      );
    }
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'ไม่พบรายการ' });
      return;
    }
    await syncDailyActivity(userId, d.logDate);
    if (previousDate && previousDate !== d.logDate) await syncDailyActivity(userId, previousDate);
    res.status(id ? 200 : 201).json({ exercise: decorate(result.rows[0], body?.age ?? null) });
  } catch {
    res.status(500).json({ error: 'บันทึกไม่สำเร็จ กรุณาลองใหม่' });
  }
}

router.post('/', (req, res) => save(req, res));

router.put('/:id', (req, res) => {
  if (!z.string().uuid().safeParse(req.params.id).success) {
    res.status(404).json({ error: 'ไม่พบรายการ' });
    return;
  }
  return save(req, res, req.params.id);
});

router.delete('/:id', async (req: Request, res: Response) => {
  if (!z.string().uuid().safeParse(req.params.id).success) {
    res.status(404).json({ error: 'ไม่พบรายการ' });
    return;
  }
  try {
    const del = await getDb().query(
      "DELETE FROM exercise_logs WHERE id = $1 AND user_id = $2 RETURNING TO_CHAR(log_date, 'YYYY-MM-DD') AS d",
      [req.params.id, req.user!.userId]
    );
    if (del.rows[0]) await syncDailyActivity(req.user!.userId, del.rows[0].d);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'ลบไม่สำเร็จ' });
  }
});

export default router;
