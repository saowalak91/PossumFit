import React, { useEffect, useState } from 'react';
import { Doughnut } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import {
  Activity,
  CalendarHeart,
  ChevronRight,
  Footprints,
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Info,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { DiaryResponse, MealType, User } from '../types';
import {
  CyclePrediction,
  PeriodLog,
  findOngoing,
  localToday,
  longDate,
  nextPeriodStatus,
} from './CyclePage';

ChartJS.register(ArcElement, Tooltip, Legend);

interface DashboardPageProps {
  user: User;
  showCycle?: boolean;
  onNavigate: (tab: string) => void;
}

const MEAL_STYLE: Record<MealType, { label: string; chip: string }> = {
  breakfast: { label: 'มื้อเช้า', chip: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200' },
  lunch: { label: 'มื้อกลางวัน', chip: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' },
  dinner: { label: 'มื้อเย็น', chip: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200' },
  snack: { label: 'ของว่าง', chip: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200' },
  beverage: { label: 'เครื่องดื่ม', chip: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200' },
};

const STEP_GOAL = 8000;

export const DashboardPage: React.FC<DashboardPageProps> = ({ user, showCycle = false, onNavigate }) => {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<DiaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activityInput, setActivityInput] = useState('');
  const [stepsInput, setStepsInput] = useState('');
  const [cycle, setCycle] = useState<{ periods: PeriodLog[]; prediction: CyclePrediction } | null>(
    null
  );

  useEffect(() => {
    if (!showCycle) {
      setCycle(null);
      return;
    }
    apiRequest<{ periods: PeriodLog[]; prediction: CyclePrediction }>(`/cycle?today=${localToday()}`)
      .then(setCycle)
      .catch(() => setCycle(null));
  }, [showCycle]);

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DiaryResponse>(`/diary?date=${date}`);
      setData(res);
      setActivityInput(String(res.metrics.activityCaloriesBurned));
      setStepsInput(res.metrics.steps ? String(res.metrics.steps) : '');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [date]);

  const updateMetrics = async (change: {
    waterMl?: number;
    activityCaloriesBurned?: number;
    steps?: number;
  }) => {
    if (!data) return;
    try {
      const res = await apiRequest<DiaryResponse['metrics']>('/diary/daily-metrics', {
        method: 'PUT',
        body: JSON.stringify({ logDate: date, ...change }),
      });
      setData({
        ...data,
        metrics: {
          waterMl: res.waterMl,
          activityCaloriesBurned: res.activityCaloriesBurned,
          steps: res.steps,
        },
      });
      if (change.steps !== undefined) setStepsInput(res.steps ? String(res.steps) : '');
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading && !data) {
    return <div className="p-8 text-center text-slate-500">กำลังโหลดข้อมูลแดชบอร์ด...</div>;
  }

  if (error && !data) {
    return (
      <div className="p-4 rounded-xl bg-rose-50 text-rose-700 border border-rose-200">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const remainingCalories = Math.round(data.targets.targetCalories - data.totals.calories);
  const isOver = remainingCalories < 0;
  const calPct = Math.min(
    100,
    Math.round((data.totals.calories / Math.max(1, data.targets.targetCalories)) * 100)
  );

  const macroChartData = {
    labels: ['คาร์โบไฮเดรต (g)', 'โปรตีน (g)', 'ไขมัน (g)'],
    datasets: [
      {
        data: [
          Math.max(0.1, data.totals.carbsG * 4),
          Math.max(0.1, data.totals.proteinG * 4),
          Math.max(0.1, data.totals.fatG * 9),
        ],
        backgroundColor: ['#d9a441', '#4f6e24', '#9a88da'],
        borderWidth: 0,
      },
    ],
  };

  const renderMacroBar = (
    label: string,
    consumed: number,
    target: number,
    colorClass: string
  ) => {
    const rem = Math.round((target - consumed) * 10) / 10;
    const pct = Math.min(100, Math.round((consumed / Math.max(1, target)) * 100));
    return (
      <div className="space-y-1.5">
        <div className="flex justify-between text-sm">
          <span className="font-medium">{label}</span>
          <span className="text-slate-500 dark:text-slate-400">
            <strong className="text-slate-900 dark:text-white">{consumed} g</strong> / {target} g{' '}
            <span className={rem < 0 ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}>
              ({rem >= 0 ? `เหลือ ${rem} g` : `เกิน ${Math.abs(rem)} g`})
            </span>
          </span>
        </div>
        <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${colorClass}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  };

  const firstName = user.displayName.split(' ')[0];
  const waterTargetMl = 2000;
  const waterPct = Math.min(100, Math.round((data.metrics.waterMl / waterTargetMl) * 100));
  const glassesLeft = Math.max(0, Math.ceil((waterTargetMl - data.metrics.waterMl) / 250));
  const steps = data.metrics.steps || 0;
  const stepsPct = Math.min(100, Math.round((steps / STEP_GOAL) * 100));
  // Rough averages: ~0.04 kcal and ~0.7 m per step for an adult walking.
  const stepsKcal = Math.round(steps * 0.04);
  const stepsKm = (steps * 0.0007).toFixed(1);
  const saveSteps = () => {
    const n = Math.round(Number(stepsInput.replace(/,/g, '')));
    if (Number.isFinite(n) && n >= 0 && n <= 200000) updateMetrics({ steps: n });
  };
  const dateLabel = new Date(`${date}T00:00:00`).toLocaleDateString('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const mealOrder: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'beverage'];
  const meals = mealOrder
    .map((type) => {
      const items = data.logs.filter((l) => l.meal_type === type);
      return {
        type,
        names: items.map((l) => l.food_name),
        calories: Math.round(items.reduce((s, l) => s + Number(l.calories), 0)),
        protein: Math.round(items.reduce((s, l) => s + Number(l.protein_g), 0)),
      };
    })
    .filter((m) => m.names.length > 0);
  const hasDinner = meals.some((m) => m.type === 'dinner');

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {dateLabel} · สวัสดี {firstName}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold leading-snug mt-1">
            {isOver ? (
              <>
                วันนี้เกินเป้ามา{' '}
                <span className="text-rose-600 dark:text-rose-400">
                  {Math.abs(remainingCalories).toLocaleString()} kcal
                </span>
              </>
            ) : (
              <>
                กินดี มีพลัง วันนี้เหลืออีก{' '}
                <span className="text-indigo-600 dark:text-indigo-400">
                  {remainingCalories.toLocaleString()} kcal
                </span>
              </>
            )}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="เลือกวันที่"
            className="px-4 py-2.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm dark:[color-scheme:dark]"
          />
          <button
            onClick={() => onNavigate('diary')}
            className="px-5 py-2.5 rounded-full bg-emerald-900 hover:bg-emerald-800 text-emerald-50 dark:bg-emerald-200 dark:text-emerald-950 dark:hover:bg-emerald-300 text-sm font-semibold transition"
          >
            + เพิ่มมื้ออาหาร
          </button>
        </div>
      </div>

      {cycle?.prediction.hasData && cycle.prediction.nextPeriodStart && (() => {
        const today = localToday();
        const ongoing = findOngoing(cycle.periods, today);
        const pr = cycle.prediction;
        return (
          <button
            onClick={() => onNavigate('cycle')}
            className="w-full flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-rose-100 text-rose-950 dark:bg-rose-950/60 dark:text-rose-50 text-left hover:bg-rose-200/70 dark:hover:bg-rose-950 transition"
          >
            <CalendarHeart className="w-5 h-5 shrink-0 text-rose-600 dark:text-rose-300" />
            <span className="flex-1 min-w-0 text-sm">
              <span className="text-rose-900 dark:text-rose-200">ประจำเดือนรอบถัดไป </span>
              <strong className="text-base">{longDate(pr.nextPeriodStart!)}</strong>
            </span>
            <span
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold ${
                pr.isLate && !ongoing
                  ? 'bg-amber-200 text-amber-950'
                  : 'bg-rose-600 text-white dark:bg-rose-300 dark:text-rose-950'
              }`}
            >
              {nextPeriodStatus(pr, today, ongoing?.start_date ?? null)}
            </span>
            <ChevronRight className="w-4 h-4 shrink-0 opacity-60" />
          </button>
        );
      })()}

      {/* Energy / Weight-style summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-emerald-200 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-50 p-6 rounded-[1.75rem] flex flex-col gap-3">
          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">พลังงานวันนี้</p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-serif text-4xl font-bold">{data.totals.calories.toLocaleString()}</span>
            <span className="text-emerald-900 dark:text-emerald-200">
              / {data.targets.targetCalories.toLocaleString()} kcal
            </span>
          </p>
          <div className="h-3.5 bg-white/60 dark:bg-black/30 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${isOver ? 'bg-rose-500' : 'bg-emerald-800 dark:bg-emerald-300'}`}
              style={{ width: `${calPct}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-emerald-900 dark:text-emerald-200">
            <span>TDEE {data.targets.tdee.toLocaleString()}</span>
            <span>
              Deficit จริง{' '}
              {data.actualDeficit > 0 ? `−${data.actualDeficit.toLocaleString()}` : `+${Math.abs(data.actualDeficit).toLocaleString()}`}
            </span>
          </div>
        </div>

        <div className="bg-butter-200 text-butter-900 dark:bg-butter-900/60 dark:text-butter-100 p-6 rounded-[1.75rem] flex flex-col gap-3">
          <p className="text-sm font-semibold text-butter-800 dark:text-butter-200">คะแนนสมดุลอาหาร</p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-serif text-4xl font-bold">{data.quality.balanceScore}</span>
            <span className="text-butter-800 dark:text-butter-200">/ 100 · {data.quality.qualityLabel}</span>
          </p>
          <div className="h-3.5 bg-white/60 dark:bg-black/30 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-butter-800 dark:bg-butter-200 transition-all duration-500"
              style={{ width: `${data.quality.balanceScore}%` }}
            />
          </div>
          <p className="text-xs text-butter-800 dark:text-butter-200">
            ใยอาหาร {data.totals.fiberG} g · น้ำตาล {data.totals.sugarG} g · โซเดียม{' '}
            {data.totals.sodiumMg.toLocaleString()} mg
          </p>
        </div>

        <div className="bg-sky-100 text-sky-950 dark:bg-sky-950/60 dark:text-sky-50 p-6 rounded-[1.75rem] flex flex-col gap-3">
          <p className="text-sm font-semibold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
            <Droplets className="w-4 h-4" /> ดื่มน้ำ
          </p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-serif text-4xl font-bold">{(data.metrics.waterMl / 1000).toFixed(1)}</span>
            <span className="text-sky-900 dark:text-sky-200">/ {(waterTargetMl / 1000).toFixed(1)} ลิตร</span>
          </p>
          <div className="h-3.5 bg-white/60 dark:bg-black/30 rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-sky-600 dark:bg-sky-300 transition-all duration-500" style={{ width: `${waterPct}%` }} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-sky-900 dark:text-sky-200">
              {glassesLeft > 0 ? `อีก ${glassesLeft} แก้วก็ถึงเป้า` : 'ถึงเป้าแล้ว เยี่ยมมาก!'}
            </span>
            <div className="flex gap-1.5">
              <button
                onClick={() => updateMetrics({ waterMl: Math.max(0, data.metrics.waterMl - 250) })}
                className="w-8 h-8 rounded-full bg-white/60 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 flex items-center justify-center"
                aria-label="ลด 250 ml"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                onClick={() => updateMetrics({ waterMl: data.metrics.waterMl + 250 })}
                className="px-3 h-8 rounded-full bg-sky-900 text-white dark:bg-sky-200 dark:text-sky-950 text-xs font-bold flex items-center gap-1"
                aria-label="เพิ่ม 250 ml"
              >
                <Plus className="w-3.5 h-3.5" /> 250 ml
              </button>
            </div>
          </div>
        </div>

        <div className="bg-peach-100 text-peach-900 dark:bg-peach-900/50 dark:text-peach-50 p-6 rounded-[1.75rem] flex flex-col gap-3">
          <p className="text-sm font-semibold text-peach-800 dark:text-peach-200 flex items-center gap-1.5">
            <Footprints className="w-4 h-4" /> ก้าวเดิน
          </p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-serif text-4xl font-bold">{steps.toLocaleString()}</span>
            <span className="text-peach-800 dark:text-peach-200">/ {STEP_GOAL.toLocaleString()} ก้าว</span>
          </p>
          <div className="h-3.5 bg-white/60 dark:bg-black/30 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-peach-600 dark:bg-peach-300 transition-all duration-500"
              style={{ width: `${stepsPct}%` }}
            />
          </div>
          <p className="text-xs text-peach-800 dark:text-peach-200">
            ≈ {stepsKm} km · เผาผลาญ ≈ {stepsKcal.toLocaleString()} kcal
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveSteps();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={200000}
              value={stepsInput}
              onChange={(e) => setStepsInput(e.target.value)}
              placeholder="จำนวนก้าว"
              aria-label="จำนวนก้าววันนี้"
              className="flex-1 min-w-0 h-8 px-3 rounded-full bg-white/70 dark:bg-white/10 text-sm placeholder:text-peach-800/60 dark:placeholder:text-peach-200/60"
            />
            <button
              type="submit"
              className="px-3 h-8 rounded-full bg-peach-800 text-white dark:bg-peach-200 dark:text-peach-900 text-xs font-bold"
            >
              บันทึก
            </button>
          </form>
        </div>
      </div>

      {/* Today's meals */}
      <div className="space-y-3">
        <h2 className="text-xl font-bold">มื้ออาหารวันนี้</h2>
        <div className="grid grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4">
          {meals.map((m) => (
            <div
              key={m.type}
              className="bg-white dark:bg-slate-900 p-4 rounded-2xl flex flex-col gap-2"
            >
              <span className={`self-start text-xs font-semibold px-2.5 py-0.5 rounded-full ${MEAL_STYLE[m.type].chip}`}>
                {MEAL_STYLE[m.type].label}
              </span>
              <p className="font-semibold leading-snug line-clamp-2">{m.names.join(', ')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {m.calories.toLocaleString()} kcal · โปรตีน {m.protein} g
              </p>
            </div>
          ))}
          {!hasDinner && (
            <button
              onClick={() => onNavigate('diary')}
              className="min-h-[7rem] rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-400 hover:text-indigo-600 transition flex flex-col items-center justify-center gap-1 text-sm"
            >
              <Plus className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
              {meals.length === 0 ? 'บันทึกมื้อแรกของวัน' : 'เพิ่มมื้อเย็น'}
            </button>
          )}
        </div>
      </div>

      {/* Macros + Donut Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-[1.75rem] space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">สารอาหารหลัก</h2>
            <span className="text-xs text-slate-500">เป้าหมาย / กินแล้ว / เหลือ</span>
          </div>

          <div className="space-y-4">
            {renderMacroBar('คาร์โบไฮเดรต (Carbs)', data.totals.carbsG, data.targets.carbsG, 'bg-[#d9a441]')}
            {renderMacroBar('โปรตีน (Protein)', data.totals.proteinG, data.targets.proteinG, 'bg-emerald-600')}
            {renderMacroBar('ไขมัน (Fat)', data.totals.fatG, data.targets.fatG, 'bg-indigo-400')}
          </div>

          {/* Activity Burned (Separate from TDEE) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 text-sm">
              <Activity className="w-4 h-4 text-orange-500" />
              <span>พลังงานที่เผาผลาญจากกิจกรรมเสริม (แสดงแยก ไม่บวกซ้ำกับ TDEE):</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                value={activityInput}
                onChange={(e) => setActivityInput(e.target.value)}
                className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <span className="text-xs text-slate-500">kcal</span>
              <button
                onClick={() => updateMetrics({ activityCaloriesBurned: Number(activityInput) || 0 })}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-medium"
              >
                บันทึก
              </button>
            </div>
          </div>
        </div>

        {/* Donut Chart + Quality Score */}
        <div className="bg-indigo-100 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-50 p-6 rounded-[1.75rem] flex flex-col justify-between">
          <div>
            <h2 className="text-xl font-bold mb-3">สัดส่วนพลังงานวันนี้</h2>
            <div className="w-48 h-48 mx-auto">
              <Doughnut
                data={macroChartData}
                options={{
                  plugins: {
                    legend: {
                      position: 'bottom',
                      labels: {
                        color: document.documentElement.classList.contains('dark') ? '#e2dbf6' : '#2a2050',
                      },
                    },
                  },
                  cutout: '65%',
                }}
              />
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-indigo-200 dark:border-indigo-900">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold">คำแนะนำวันนี้</span>
            </div>
            <div className="space-y-1.5">
              {data.quality.alerts.map((a, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-2 text-xs p-2 rounded-lg ${
                    a.type === 'warning'
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                      : a.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                      : 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300'
                  }`}
                >
                  {a.type === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : a.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{a.message}</span>
                </div>
              ))}
            </div>
            <button
              onClick={() => onNavigate('ai')}
              className="mt-3 w-full min-h-11 py-2 rounded-full bg-indigo-900 text-white dark:bg-indigo-200 dark:text-indigo-950 text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-indigo-800 dark:hover:bg-indigo-100 transition"
            >
              <Sparkles className="w-4 h-4" />
              ขอคำแนะนำจาก AI Nutrition Assistant
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
