export interface User {
  id: string;
  email: string;
  displayName: string;
  geminiModel?: string;
  /** From the profile; null until the profile is filled in. Only /auth/me returns it. */
  gender?: 'male' | 'female' | null;
}

export interface MacroTargets {
  carbPct: number;
  proteinPct: number;
  fatPct: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  totalMacroCalories: number;
  proteinPerKg: number;
  recommendedProteinMinG: number;
  recommendedProteinMaxG: number;
}

export interface ProfileCalculation {
  bmr: number;
  activityFactor: number;
  tdee: number;
  dailyDeficitKcal: number;
  targetCalories: number;
  estimatedWeeklyLossKg: number;
  macros: MacroTargets;
  warnings: string[];
  disclaimer: string;
}

export interface UserProfile {
  gender: 'male' | 'female';
  age: number;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  activityLevel: 'sedentary' | 'lightly_active' | 'moderately_active' | 'very_active' | 'extra_active';
  workType: string;
  exerciseDaysPerWeek: number;
  exerciseType: string;
  deficitPreset: 'gradual' | 'moderate' | 'custom';
  dailyDeficitKcal: number;
  macroPreset: 'balanced' | 'high_protein' | 'low_fat' | 'custom';
  carbPct: number;
  proteinPct: number;
  fatPct: number;
  dietaryRestrictions: string;
  healthGoals: string;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'beverage';
export type DataSource = 'database' | 'user' | 'ai';
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface FoodLogItem {
  id: string;
  food_id: string | null;
  log_date: string;
  meal_type: MealType;
  food_name: string;
  portion_size: string;
  servings: number;
  weight_g: number;
  calories: number;
  carbs_g: number;
  protein_g: number;
  fat_g: number;
  fiber_g: number;
  sugar_g: number;
  sodium_mg: number;
  data_source: DataSource;
  confidence_level: ConfidenceLevel;
  ai_metadata?: Record<string, unknown> | null;
}

export interface DiaryResponse {
  date: string;
  logs: FoodLogItem[];
  totals: {
    calories: number;
    carbsG: number;
    proteinG: number;
    fatG: number;
    fiberG: number;
    sugarG: number;
    sodiumMg: number;
  };
  metrics: {
    waterMl: number;
    activityCaloriesBurned: number;
    steps: number;
  };
  targets: {
    tdee: number;
    targetCalories: number;
    carbsG: number;
    proteinG: number;
    fatG: number;
  };
  actualDeficit: number;
  quality: {
    balanceScore: number;
    qualityLabel: string;
    alerts: Array<{ type: 'warning' | 'info' | 'success'; message: string }>;
  };
}
