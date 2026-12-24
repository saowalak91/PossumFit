import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { getDb } from './pool';
import { calculateNutritionPlan } from '../utils/nutrition';

export async function runSeeds(): Promise<void> {
  const db = getDb();
  const localDir = path.join(__dirname, 'seeds');
  const fallbackDir = path.join(process.cwd(), 'src', 'db', 'seeds');
  const seedsDir = fs.existsSync(localDir) ? localDir : fallbackDir;
  const files = fs
    .readdirSync(seedsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(seedsDir, file), 'utf-8');
    await db.query(sql);
    console.log(`Applied seed: ${file}`);
  }

  // The demo account's password is in this file, so it is created only when asked for
  // (SEED_DEMO_USER=true, as in .env.example and docker-compose.yml), never on a live site.
  if (process.env.SEED_DEMO_USER !== 'true') return;

  // Create demo test user if not exists
  const demoEmail = 'demo@possumfit.app';
  const existing = await db.query('SELECT id FROM users WHERE email = $1', [demoEmail]);
  if (existing.rows.length === 0) {
    const passwordHash = await bcrypt.hash('Demo1234!', 10);
    const userRes = await db.query<{ id: string }>(
      'INSERT INTO users (email, password_hash, display_name) VALUES ($1, $2, $3) RETURNING id',
      [demoEmail, passwordHash, 'สมชาย (Demo)']
    );
    const userId = userRes.rows[0].id;

    const plan = calculateNutritionPlan({
      gender: 'male',
      age: 29,
      heightCm: 173,
      weightKg: 78,
      targetWeightKg: 70,
      activityLevel: 'moderately_active',
      deficitPreset: 'moderate',
      macroPreset: 'balanced',
    });

    await db.query(
      `INSERT INTO user_profiles (
        user_id, gender, age, height_cm, current_weight_kg, target_weight_kg,
        activity_level, activity_factor, work_type, exercise_days_per_week, exercise_type,
        deficit_preset, daily_deficit_kcal, weekly_goal_kg, macro_preset, carb_pct, protein_pct, fat_pct,
        dietary_restrictions, health_goals, bmr_kcal, tdee_kcal, target_calories_kcal
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`,
      [
        userId,
        'male',
        29,
        173,
        78,
        70,
        'moderately_active',
        plan.activityFactor,
        'นั่งทำงานเป็นหลัก',
        3,
        'เวทเทรนนิ่ง + เดินเร็ว',
        'moderate',
        plan.dailyDeficitKcal,
        plan.estimatedWeeklyLossKg,
        'balanced',
        plan.macros.carbPct,
        plan.macros.proteinPct,
        plan.macros.fatPct,
        'ไม่ทานเนื้อวัว',
        'ลดไขมันสะสมและรักษามวลกล้ามเนื้อ',
        plan.bmr,
        plan.tdee,
        plan.targetCalories,
      ]
    );

    // Seed 7 days of sample weight logs
    const today = new Date();
    const weights = [79.1, 78.9, 78.7, 78.6, 78.4, 78.2, 78.0];
    for (let i = 0; i < weights.length; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const dateStr = d.toISOString().slice(0, 10);
      await db.query(
        'INSERT INTO weight_logs (user_id, log_date, weight_kg, note) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [userId, dateStr, weights[i], i === 6 ? 'ชั่งตอนเช้าหลังตื่นนอน' : '']
      );
    }

    console.log(`Seeded demo user: ${demoEmail} / Demo1234!`);
  }
}

if (require.main === module) {
  runSeeds()
    .then(() => {
      console.log('Seeds completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
