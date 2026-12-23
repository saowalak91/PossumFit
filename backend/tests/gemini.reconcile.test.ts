import { describe, it, expect } from 'vitest';
import { reconcileCalories, macroCalories, scaleToEaten } from '../src/services/gemini.service';

const base = {
  foodName: 'ข้าวกะเพราไก่ไข่ดาว',
  portionSize: '1 จาน',
  estimatedWeightG: 350,
  calories: 0,
  carbsG: 70,
  proteinG: 30,
  fatG: 25,
  fiberG: 2,
  sugarG: 4,
  sodiumMg: 1100,
  ingredients: [],
  marginOfError: '±15%',
  assumptions: [],
  confidenceLevel: 'medium' as const,
};

describe('reconcileCalories', () => {
  it('computes kcal from macros (4/4/9)', () => {
    expect(macroCalories(base)).toBe(625);
  });

  it('keeps calories within 15% of the macro total', () => {
    const out = reconcileCalories({ ...base, calories: 600 });
    expect(out.calories).toBe(600);
    expect(out.assumptions).toHaveLength(0);
  });

  it('replaces calories that disagree with the macros and notes it', () => {
    const out = reconcileCalories({ ...base, calories: 400 });
    expect(out.calories).toBe(625);
    expect(out.assumptions[0]).toContain('400');
  });

  it('fills missing calories from macros', () => {
    expect(reconcileCalories({ ...base, calories: 0 }).calories).toBe(625);
  });

  it('leaves items with no macros alone', () => {
    const out = reconcileCalories({ ...base, calories: 5, carbsG: 0, proteinG: 0, fatG: 0 });
    expect(out.calories).toBe(5);
  });
});

describe('scaleToEaten', () => {
  const served = { ...base, calories: 625 };

  it('keeps everything when the whole plate was eaten', () => {
    const out = scaleToEaten(served, 100);
    expect(out.calories).toBe(625);
    expect(out.eatenPercent).toBe(100);
    expect(out.portionSize).toBe('1 จาน');
  });

  it('scales nutrition to the eaten share and keeps the served values', () => {
    const out = scaleToEaten(served, 60);
    expect(out.calories).toBe(375);
    expect(out.carbsG).toBe(42);
    expect(out.estimatedWeightG).toBe(210);
    expect(out.servedCalories).toBe(625);
    expect(out.servedWeightG).toBe(350);
    expect(out.portionSize).toBe('1 จาน (กิน 60%)');
  });

  it('clamps bad percentages and defaults to 100', () => {
    expect(scaleToEaten(served, 150).eatenPercent).toBe(100);
    expect(scaleToEaten(served, undefined).eatenPercent).toBe(100);
    expect(scaleToEaten(served, '40%').eatenPercent).toBe(40);
  });
});
