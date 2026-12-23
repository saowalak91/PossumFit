import { describe, it, expect } from 'vitest';
import { ReportDay, dayStatus, summarizeReport } from '../src/utils/report';

const targets = { calories: 1500, tdee: 2000, proteinG: 113, carbPct: 40, proteinPct: 30, fatPct: 30 };

const day = (date: string, calories: number | null, extra: Partial<ReportDay> = {}): ReportDay => ({
  date,
  calories,
  proteinG: 100,
  carbsG: 150,
  fatG: 50,
  steps: 0,
  exerciseMin: 0,
  exerciseKcal: 0,
  waterMl: 0,
  status: calories === null ? null : dayStatus(calories, targets.calories),
  ...extra,
});

describe('dayStatus', () => {
  it('uses 85%-110% of the goal as on target', () => {
    expect(dayStatus(1500, 1500)).toBe('on');
    expect(dayStatus(1660, 1500)).toBe('over');
    expect(dayStatus(1270, 1500)).toBe('under');
  });
});

describe('summarizeReport', () => {
  it('handles a period with no logs', () => {
    const s = summarizeReport([day('2026-12-01', null)], targets, { start: null, latest: null });
    expect(s.headline).toBe('ยังไม่มีการบันทึกอาหารในช่วงนี้');
    expect(s.grades.eating).toBe('none');
    expect(s.energy.projectedKgPerMonth).toBeNull();
  });

  it('grades a good week and projects weight from the energy balance', () => {
    const days = [1500, 1450, 1550, 1500, 1480, 1520, 1500].map((k, i) =>
      day(`2026-12-0${i + 1}`, k, { steps: 9000, proteinG: 110 })
    );
    const s = summarizeReport(days, targets, { start: 60, latest: 59.4 });
    expect(s.adherence.daysOnTarget).toBe(7);
    expect(s.headline).toContain('ทำได้ดีมาก');
    expect(s.grades).toEqual({ eating: 'good', protein: 'good', movement: 'good' });
    expect(s.energy.dailyBalance).toBe(500);
    expect(s.energy.projectedKgPerMonth).toBe(-1.9); // -500 * 30 / 7700
    expect(s.weight.change).toBe(-0.6);
    expect(s.improvements).toHaveLength(0);
  });

  it('points out overeating, low protein and little movement', () => {
    const days = [2000, 1900, 1500, null, null, null, null].map((k, i) =>
      day(`2026-12-0${i + 1}`, k, { proteinG: 60, steps: k ? 3000 : 0 })
    );
    const s = summarizeReport(days, targets, { start: null, latest: null });
    expect(s.headline).toBe('กินเกินเป้า 2 จาก 3 วันที่บันทึก');
    expect(s.grades.protein).toBe('poor');
    expect(s.grades.movement).toBe('poor');
    expect(s.improvements.length).toBeGreaterThanOrEqual(3);
  });

  it('counts exercise days toward movement', () => {
    const days = Array.from({ length: 7 }, (_, i) =>
      day(`2026-12-0${i + 1}`, 1500, i % 2 === 0 ? { exerciseMin: 40, exerciseKcal: 200 } : {})
    );
    const s = summarizeReport(days, targets, { start: null, latest: null });
    expect(s.activity.exerciseDays).toBe(4);
    expect(s.activity.exerciseMinutes).toBe(160);
    expect(s.grades.movement).toBe('good');
  });
});
