import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { predictCycle } from '../utils/cycle';

const router = Router();
router.use(requireAuth);

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const SYMPTOMS = [
  'cramps',
  'headache',
  'bloating',
  'acne',
  'fatigue',
  'mood',
  'breast_tenderness',
  'cravings',
  'back_pain',
] as const;

const periodSchema = z
  .object({
    startDate: z.string().regex(dateRegex, 'รูปแบบวันที่ต้องเป็น YYYY-MM-DD'),
    endDate: z.string().regex(dateRegex).nullable().optional(),
    flow: z.enum(['light', 'medium', 'heavy']).default('medium'),
    symptoms: z.array(z.enum(SYMPTOMS)).max(SYMPTOMS.length).default([]),
    note: z.string().max(300).default(''),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    message: 'วันที่หมดต้องไม่ก่อนวันที่เริ่ม',
  });

const COLUMNS = `id, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
  TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date, flow, symptoms, note`;

router.get('/', async (req: Request, res: Response) => {
  const today = String(req.query.today ?? new Date().toISOString().slice(0, 10));
  if (!dateRegex.test(today)) {
    res.status(400).json({ error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' });
    return;
  }
  try {
    const result = await getDb().query(
      `SELECT ${COLUMNS} FROM period_logs WHERE user_id = $1 ORDER BY start_date DESC LIMIT 36`,
      [req.user!.userId]
    );
    const prediction = predictCycle(
      result.rows.map((r) => ({
        startDate: r.start_date,
        endDate: r.end_date,
      })),
      today
    );
    res.json({ periods: result.rows, prediction });
  } catch {
    res.status(500).json({ error: 'โหลดข้อมูลรอบเดือนไม่สำเร็จ' });
  }
});

async function save(req: Request, res: Response, id?: string) {
  const parsed = periodSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
    return;
  }
  const d = parsed.data;
  const values = [req.user!.userId, d.startDate, d.endDate ?? null, d.flow, d.symptoms, d.note];
  try {
    const result = id
      ? await getDb().query(
          `UPDATE period_logs SET start_date = $2, end_date = $3, flow = $4, symptoms = $5,
             note = $6, updated_at = NOW()
           WHERE id = $7 AND user_id = $1 RETURNING ${COLUMNS}`,
          [...values, id]
        )
      : await getDb().query(
          `INSERT INTO period_logs (user_id, start_date, end_date, flow, symptoms, note)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
          values
        );
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'ไม่พบรายการ' });
      return;
    }
    res.status(id ? 200 : 201).json({ period: result.rows[0] });
  } catch (err: any) {
    if (err?.code === '23505') {
      res.status(409).json({ error: 'มีรอบเดือนที่เริ่มวันนี้อยู่แล้ว' });
      return;
    }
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
    await getDb().query('DELETE FROM period_logs WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.user!.userId,
    ]);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'ลบไม่สำเร็จ' });
  }
});

export default router;
