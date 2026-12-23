/** Workout calorie estimates and heart-rate zones. */

export const ACTIVITY_TYPES = {
  walk: { label: 'เดิน', met: 3.5 },
  brisk_walk: { label: 'เดินเร็ว', met: 4.8 },
  run: { label: 'วิ่ง', met: 9.0 },
  cycle: { label: 'ปั่นจักรยาน', met: 7.0 },
  swim: { label: 'ว่ายน้ำ', met: 7.0 },
  weights: { label: 'เวทเทรนนิ่ง', met: 5.0 },
  hiit: { label: 'HIIT / คาร์ดิโอหนัก', met: 8.0 },
  yoga: { label: 'โยคะ / พิลาทิส', met: 3.0 },
  dance: { label: 'เต้น / แอโรบิก', met: 6.5 },
  sport: { label: 'กีฬา (แบด ฟุตบอล ฯลฯ)', met: 7.0 },
  other: { label: 'อื่นๆ', met: 4.0 },
} as const;

export type ActivityType = keyof typeof ACTIVITY_TYPES;

export interface ExerciseInput {
  activityType: ActivityType;
  durationMin: number;
  avgHr?: number | null;
}

export interface BodyInfo {
  gender: 'male' | 'female';
  age: number;
  weightKg: number;
  /** Resting energy per day; used to subtract what the body burns anyway. */
  bmrKcal: number;
}

/**
 * Active kcal (above resting) for a workout without a device reading.
 * With average heart rate and a profile: Keytel et al. (2005) gross kcal minus BMR for the time.
 * Otherwise MET: (MET - 1) x kg x hours. Returns null when there is no weight to work from.
 */
export function estimateActiveKcal(
  ex: ExerciseInput,
  body: BodyInfo | null
): { kcal: number; source: 'heart_rate' | 'met' } | null {
  const weight = body?.weightKg ?? 0;
  if (!weight) return null;
  const minutes = ex.durationMin;

  if (body && ex.avgHr && ex.avgHr >= 80) {
    const { gender, age } = body;
    const perMin =
      gender === 'male'
        ? (-55.0969 + 0.6309 * ex.avgHr + 0.1988 * weight + 0.2017 * age) / 4.184
        : (-20.4022 + 0.4472 * ex.avgHr - 0.1263 * weight + 0.074 * age) / 4.184;
    const resting = (body.bmrKcal || 22 * weight) / 1440;
    const active = (perMin - resting) * minutes;
    if (active > 0) return { kcal: Math.round(active), source: 'heart_rate' };
  }

  const met = ACTIVITY_TYPES[ex.activityType]?.met ?? 4;
  return { kcal: Math.round((met - 1) * weight * (minutes / 60)), source: 'met' };
}

/** Max HR by Tanaka (208 - 0.7 x age); zone from average HR as % of max. */
export function heartRateZone(avgHr: number, age: number): { zone: number; label: string; pct: number } {
  const maxHr = 208 - 0.7 * age;
  const pct = Math.round((avgHr / maxHr) * 100);
  const zones = [
    { min: 90, zone: 5, label: 'โซน 5 สูงสุด' },
    { min: 80, zone: 4, label: 'โซน 4 หนัก' },
    { min: 70, zone: 3, label: 'โซน 3 แอโรบิก' },
    { min: 60, zone: 2, label: 'โซน 2 เผาผลาญไขมัน' },
    { min: 0, zone: 1, label: 'โซน 1 เบามาก' },
  ];
  const z = zones.find((x) => pct >= x.min)!;
  return { zone: z.zone, label: z.label, pct };
}
