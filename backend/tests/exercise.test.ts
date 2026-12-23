import { describe, it, expect } from 'vitest';
import { estimateActiveKcal, heartRateZone } from '../src/utils/exercise';

const woman = { gender: 'female' as const, age: 35, weightKg: 60, bmrKcal: 1300 };

describe('estimateActiveKcal', () => {
  it('uses MET when there is no heart rate', () => {
    // (4.8 - 1) * 60 kg * 0.5 h = 114
    expect(estimateActiveKcal({ activityType: 'brisk_walk', durationMin: 30 }, woman)).toEqual({
      kcal: 114,
      source: 'met',
    });
  });

  it('uses heart rate (Keytel) minus resting energy when avg HR is given', () => {
    const out = estimateActiveKcal({ activityType: 'brisk_walk', durationMin: 30, avgHr: 130 }, woman);
    expect(out?.source).toBe('heart_rate');
    // gross = (-20.4022 + 0.4472*130 - 0.1263*60 + 0.074*35) / 4.184 ≈ 7.83 kcal/min,
    // resting = 1300 / 1440 ≈ 0.90 kcal/min → (7.83 - 0.90) * 30 ≈ 208
    expect(out!.kcal).toBe(208);
  });

  it('falls back to MET when heart rate is too low to be exercise', () => {
    expect(
      estimateActiveKcal({ activityType: 'walk', durationMin: 60, avgHr: 70 }, woman)?.source
    ).toBe('met');
  });

  it('returns null without a profile', () => {
    expect(estimateActiveKcal({ activityType: 'run', durationMin: 30 }, null)).toBeNull();
  });
});

describe('heartRateZone', () => {
  it('maps average HR to a zone from max HR (208 - 0.7 x age)', () => {
    // max HR at 35 = 183.5; 130 / 183.5 = 71% → zone 3
    expect(heartRateZone(130, 35)).toMatchObject({ zone: 3, pct: 71 });
    expect(heartRateZone(115, 35).zone).toBe(2);
    expect(heartRateZone(170, 35).zone).toBe(5);
  });
});
