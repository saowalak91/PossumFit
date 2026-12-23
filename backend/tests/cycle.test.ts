import { describe, it, expect } from 'vitest';
import { predictCycle, addDays, daysBetween } from '../src/utils/cycle';

describe('date helpers', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-01-01', '2026-01-29')).toBe(28);
  });
});

describe('predictCycle', () => {
  it('returns no prediction without data', () => {
    const p = predictCycle([], '2026-12-23');
    expect(p.hasData).toBe(false);
    expect(p.nextPeriodStart).toBeNull();
  });

  it('uses the 28-day default with a single period', () => {
    const p = predictCycle([{ startDate: '2026-12-01', endDate: '2026-12-05' }], '2026-12-10');
    expect(p.usingDefault).toBe(true);
    expect(p.nextPeriodStart).toBe('2026-12-29');
    expect(p.currentCycleDay).toBe(10);
    expect(p.avgPeriodLength).toBe(5);
    expect(p.ovulationDate).toBe('2026-12-15');
    expect(p.fertileStart).toBe('2026-12-10');
    expect(p.fertileEnd).toBe('2026-12-16');
  });

  it('averages recent cycle lengths and skips implausible gaps', () => {
    const p = predictCycle(
      [
        { startDate: '2026-12-01', endDate: '2026-12-06' },
        { startDate: '2026-11-01', endDate: '2026-11-06' }, // 30
        { startDate: '2026-10-03', endDate: null }, // 29
        { startDate: '2026-06-01', endDate: null }, // 124: missed logs, ignored
      ],
      '2026-12-10'
    );
    expect(p.cycleLengths).toEqual([30, 29]);
    expect(p.avgCycleLength).toBe(30); // round(29.5)
    expect(p.avgPeriodLength).toBe(6);
    expect(p.nextPeriodStart).toBe('2026-12-31');
    expect(p.isIrregular).toBe(false);
  });

  it('flags a late period', () => {
    const p = predictCycle([{ startDate: '2026-11-01', endDate: null }], '2026-12-03');
    expect(p.isLate).toBe(true);
    expect(p.daysLate).toBe(4);
  });

  it('flags irregular cycles', () => {
    const p = predictCycle(
      [
        { startDate: '2026-12-01', endDate: null },
        { startDate: '2026-11-11', endDate: null }, // 20
        { startDate: '2026-10-07', endDate: null }, // 35
      ],
      '2026-12-02'
    );
    expect(p.isIrregular).toBe(true);
  });
});
