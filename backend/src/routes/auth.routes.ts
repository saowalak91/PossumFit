import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb } from '../db/pool';
import { requireAuth, signToken } from '../middleware/auth';

const router = Router();

const registerSchema = z.object({
  email: z.string().email('รูปแบบอีเมลไม่ถูกต้อง').max(255),
  password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร').max(100),
  displayName: z.string().min(1, 'กรุณากรอกชื่อแสดงผล').max(120),
});

const loginSchema = z.object({
  email: z.string().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(1, 'กรุณากรอกรหัสผ่าน'),
});

router.post('/register', async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
    return;
  }

  const { email, password, displayName } = parsed.data;
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await db.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing.rows.length > 0) {
    res.status(409).json({ error: 'อีเมลนี้ถูกใช้งานแล้ว' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await db.query<{ id: string; email: string; display_name: string }>(
    'INSERT INTO users (email, password_hash, display_name) VALUES ($1, $2, $3) RETURNING id, email, display_name',
    [normalizedEmail, passwordHash, displayName.trim()]
  );

  const user = result.rows[0];
  const token = signToken({ userId: user.id, email: user.email });
  res.status(201).json({
    token,
    user: { id: user.id, email: user.email, displayName: user.display_name },
  });
});

router.post('/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
    return;
  }

  const { email, password } = parsed.data;
  const db = getDb();
  const result = await db.query<{
    id: string;
    email: string;
    password_hash: string;
    display_name: string;
  }>('SELECT id, email, password_hash, display_name FROM users WHERE email = $1', [
    email.trim().toLowerCase(),
  ]);

  if (result.rows.length === 0) {
    res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
    return;
  }

  const user = result.rows[0];
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
    return;
  }

  const token = signToken({ userId: user.id, email: user.email });
  res.json({
    token,
    user: { id: user.id, email: user.email, displayName: user.display_name },
  });
});

router.get('/me', requireAuth, async (req: Request, res: Response) => {
  const db = getDb();
  const result = await db.query<{
    id: string;
    email: string;
    display_name: string;
    gemini_model: string;
    gender: 'male' | 'female' | null;
  }>(
    `SELECT u.id, u.email, u.display_name, u.gemini_model, p.gender
     FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
     WHERE u.id = $1`,
    [req.user!.userId]
  );

  if (result.rows.length === 0) {
    res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    return;
  }

  const u = result.rows[0];
  res.json({
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    geminiModel: u.gemini_model,
    gender: u.gender ?? null,
  });
});

const accountSchema = z.object({
  displayName: z.string().trim().min(1, 'กรุณากรอกชื่อแสดงผล').max(120),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(255),
  currentPassword: z.string().optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'กรุณากรอกรหัสผ่านปัจจุบัน'),
  newPassword: z.string().min(6, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร').max(100),
});

async function loadUserForUpdate(userId: string) {
  const db = getDb();
  const result = await db.query<{ id: string; email: string; password_hash: string }>(
    'SELECT id, email, password_hash FROM users WHERE id = $1',
    [userId]
  );
  return result.rows[0];
}

// Update display name and/or login email. Changing the email requires the current password.
router.put('/account', requireAuth, async (req: Request, res: Response) => {
  const parsed = accountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
    return;
  }

  const user = await loadUserForUpdate(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    return;
  }

  const db = getDb();
  const newEmail = parsed.data.email.toLowerCase();
  const displayName = parsed.data.displayName;

  if (newEmail !== user.email) {
    const valid =
      !!parsed.data.currentPassword &&
      (await bcrypt.compare(parsed.data.currentPassword, user.password_hash));
    if (!valid) {
      res.status(401).json({ error: 'กรุณากรอกรหัสผ่านปัจจุบันให้ถูกต้องเพื่อยืนยันการเปลี่ยนอีเมล' });
      return;
    }
    const taken = await db.query('SELECT id FROM users WHERE email = $1 AND id <> $2', [
      newEmail,
      user.id,
    ]);
    if (taken.rows.length > 0) {
      res.status(409).json({ error: 'อีเมลนี้ถูกใช้งานแล้ว' });
      return;
    }
  }

  let updated;
  try {
    updated = await db.query<{ id: string; email: string; display_name: string }>(
      `UPDATE users SET display_name = $1, email = $2, updated_at = NOW()
       WHERE id = $3 RETURNING id, email, display_name`,
      [displayName, newEmail, user.id]
    );
  } catch (err: any) {
    if (err?.code === '23505') {
      res.status(409).json({ error: 'อีเมลนี้ถูกใช้งานแล้ว' });
      return;
    }
    console.error('Failed to update account:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในระบบ' });
    return;
  }

  const u = updated.rows[0];
  // The JWT carries the email, so issue a fresh token after an update.
  const token = signToken({ userId: u.id, email: u.email });
  res.json({
    token,
    user: { id: u.id, email: u.email, displayName: u.display_name },
    message: 'บันทึกข้อมูลบัญชีเรียบร้อยแล้ว',
  });
});

router.put('/password', requireAuth, async (req: Request, res: Response) => {
  const parsed = passwordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' });
    return;
  }

  const user = await loadUserForUpdate(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.currentPassword, user.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await getDb().query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
    passwordHash,
    user.id,
  ]);
  res.json({ message: 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว' });
});

export default router;
