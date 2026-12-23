/** Plain-language report summary built from per-day data. */

export type DayStatus = 'on' | 'over' | 'under';
export type Grade = 'good' | 'ok' | 'poor' | 'none';

export const STEP_GOAL = 8000;
const KCAL_PER_KG = 7700;

export interface ReportDay {
  date: string;
  /** null when no food was logged that day */
  calories: number | null;
  proteinG: number;
  carbsG: number;
  fatG: number;
  steps: number;
  exerciseMin: number;
  exerciseKcal: number;
  waterMl: number;
  status: DayStatus | null;
}

export interface ReportTargets {
  calories: number;
  tdee: number;
  proteinG: number;
  carbPct: number;
  proteinPct: number;
  fatPct: number;
}

/** Same thresholds the app has always used: on target = 85%-110% of the calorie goal. */
export function dayStatus(kcal: number, target: number): DayStatus {
  if (kcal > target * 1.1) return 'over';
  if (kcal < target * 0.85) return 'under';
  return 'on';
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;

export function summarizeReport(
  days: ReportDay[],
  targets: ReportTargets,
  weight: { start: number | null; latest: number | null }
) {
  const logged = days.filter((d) => d.calories !== null) as Array<ReportDay & { calories: number }>;
  const n = logged.length;
  const total = days.length;

  const avgCalories = Math.round(avg(logged.map((d) => d.calories)));
  const avgProteinG = r1(avg(logged.map((d) => d.proteinG)));
  const avgCarbsG = r1(avg(logged.map((d) => d.carbsG)));
  const avgFatG = r1(avg(logged.map((d) => d.fatG)));
  const daysOnTarget = logged.filter((d) => d.status === 'on').length;
  const daysOver = logged.filter((d) => d.status === 'over').length;
  const daysUnder = logged.filter((d) => d.status === 'under').length;

  const stepDays = days.filter((d) => d.steps > 0);
  const avgSteps = Math.round(avg(stepDays.map((d) => d.steps)));
  const stepGoalDays = days.filter((d) => d.steps >= STEP_GOAL).length;
  const exerciseDays = days.filter((d) => d.exerciseMin > 0).length;
  const exerciseMinutes = days.reduce((s, d) => s + d.exerciseMin, 0);
  const exerciseKcal = days.reduce((s, d) => s + d.exerciseKcal, 0);
  const waterDays = days.filter((d) => d.waterMl > 0);
  const avgWaterMl = Math.round(avg(waterDays.map((d) => d.waterMl)));

  const dailyBalance = n ? Math.round(targets.tdee - avgCalories) : 0;
  const weightChange =
    weight.start !== null && weight.latest !== null ? r1(weight.latest - weight.start) : null;
  // What a month at this intake would do, from the energy balance alone.
  const projectedKgPerMonth = n >= 3 ? r1((-dailyBalance * 30) / KCAL_PER_KG) : null;

  // Grades
  const eatingGrade: Grade = !n ? 'none' : daysOnTarget / n >= 0.7 ? 'good' : daysOnTarget / n >= 0.4 ? 'ok' : 'poor';
  const proteinRatio = targets.proteinG ? avgProteinG / targets.proteinG : 0;
  const proteinGrade: Grade = !n ? 'none' : proteinRatio >= 0.9 ? 'good' : proteinRatio >= 0.7 ? 'ok' : 'poor';
  const weeks = total / 7;
  const exercisePerWeek = exerciseDays / weeks;
  const movementGrade: Grade =
    !stepDays.length && !exerciseDays
      ? 'none'
      : avgSteps >= STEP_GOAL || exercisePerWeek >= 3
        ? 'good'
        : avgSteps >= 5000 || exercisePerWeek >= 1.5
          ? 'ok'
          : 'poor';
  const loggingPct = Math.round((n / total) * 100);

  // Headline: one sentence that answers "how did I do?"
  let headline: string;
  if (!n) headline = 'ยังไม่มีการบันทึกอาหารในช่วงนี้';
  else if (eatingGrade === 'good') headline = `ทำได้ดีมาก! กินอยู่ในเป้า ${daysOnTarget} จาก ${n} วันที่บันทึก`;
  else if (daysOver >= daysUnder) headline = `กินเกินเป้า ${daysOver} จาก ${n} วันที่บันทึก`;
  else headline = `กินน้อยกว่าเป้า ${daysUnder} จาก ${n} วันที่บันทึก`;

  const strengths: string[] = [];
  const improvements: string[] = [];

  if (loggingPct >= 70) strengths.push(`บันทึกอาหารสม่ำเสมอ ${n} จาก ${total} วัน`);
  else
    improvements.push(
      `บันทึกอาหาร ${n} จาก ${total} วัน ลองบันทึกให้ครบทุกวัน แม้แค่คร่าวๆ ก็ช่วยให้รายงานแม่นขึ้น`
    );

  if (eatingGrade === 'good') strengths.push(`คุมแคลอรี่อยู่ในเป้าได้ ${daysOnTarget} วัน`);
  else if (n && daysOver >= daysUnder && daysOver > 0)
    improvements.push(
      `มี ${daysOver} วันที่กินเกินเป้า ลองดูว่าวันไหนเกิน แล้ววางแผนมื้อนั้นล่วงหน้า หรือลดเครื่องดื่มหวานและของทอด`
    );
  else if (n && daysUnder > 0)
    improvements.push(
      `มี ${daysUnder} วันที่กินน้อยกว่าเป้ามาก การกินน้อยเกินไปทำให้หิวจัดและเสียกล้ามเนื้อ ควรกินให้ใกล้เป้า`
    );

  if (proteinGrade === 'good') strengths.push(`ได้โปรตีนพอ เฉลี่ย ${avgProteinG} g จากเป้า ${targets.proteinG} g`);
  else if (n)
    improvements.push(
      `โปรตีนเฉลี่ย ${avgProteinG} g จากเป้า ${targets.proteinG} g ขาดอีกราว ${Math.max(0, Math.round(targets.proteinG - avgProteinG))} g/วัน เพิ่มไข่ อกไก่ ปลา เต้าหู้ หรือนมได้`
    );

  if (movementGrade === 'good')
    strengths.push(
      avgSteps >= STEP_GOAL
        ? `เดินเฉลี่ย ${avgSteps.toLocaleString()} ก้าว/วัน ถึงเป้า ${STEP_GOAL.toLocaleString()}`
        : `ออกกำลังกาย ${exerciseDays} วัน รวม ${exerciseMinutes} นาที`
    );
  else if (movementGrade === 'none')
    improvements.push('ยังไม่มีข้อมูลก้าวเดินหรือการออกกำลังกาย ลองบันทึกในหน้าภาพรวม');
  else
    improvements.push(
      `เดินเฉลี่ย ${avgSteps.toLocaleString()} ก้าว/วัน ลองเพิ่มทีละ 1,000 ก้าว หรือเดินเร็ว 30 นาที 3 วัน/สัปดาห์`
    );

  return {
    headline,
    daysLogged: n,
    consistencyPct: loggingPct,
    averages: { calories: avgCalories, proteinG: avgProteinG, carbsG: avgCarbsG, fatG: avgFatG },
    adherence: { daysOnTarget, daysOver, daysUnder },
    activity: {
      avgSteps,
      daysWithSteps: stepDays.length,
      stepGoalDays,
      exerciseDays,
      exerciseMinutes,
      exerciseKcal,
      avgWaterMl,
    },
    energy: { dailyBalance, projectedKgPerMonth },
    weight: { start: weight.start, latest: weight.latest, change: weightChange },
    grades: { eating: eatingGrade, protein: proteinGrade, movement: movementGrade },
    strengths: strengths.slice(0, 3),
    improvements: improvements.slice(0, 3),
  };
}
