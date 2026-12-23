import React, { useEffect, useState } from 'react';
import { Doughnut } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import {
  Activity,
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

ChartJS.register(ArcElement, Tooltip, Legend);

interface DashboardPageProps {
  user: User;
  onNavigate: (tab: string) => void;
}

const MEAL_STYLE: Record<MealType, { label: string; chip: string }> = {
  breakfast: { label: 'มื้อเช้า', chip: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200' },
  lunch: { label: 'มื้อกลางวัน', chip: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' },
  dinner: { label: 'มื้อเย็น', chip: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200' },
  snack: { label: 'ของว่าง', chip: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200' },
  beverage: { label: 'เครื่องดื่ม', chip: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200' },
};

export const DashboardPage: React.FC<DashboardPageProps> = ({ user, onNavigate }) => {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<DiaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activityInput, setActivityInput] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DiaryResponse>(`/diary?date=${date}`);
      setData(res);
      setActivityInput(String(res.metrics.activityCaloriesBurned));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [date]);

  const updateMetrics = async (waterMl?: number, activityCaloriesBurned?: number) => {
    if (!data) return;
    try {
      const res = await apiRequest<{ waterMl: number; activityCaloriesBurned: number }>(
        '/diary/daily-metrics',
        {
          method: 'PUT',
          body: JSON.stringify({
            logDate: date,
            waterMl,
            activityCaloriesBurned,
          }),
        }
      );
      setData({
        ...data,
        metrics: {
          waterMl: res.waterMl,
          activityCaloriesBurned: res.activityCaloriesBurned,
        },
      });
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
        backgroundColor: ['#d9a441', '#637648', '#e07a5f'],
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
            className="px-5 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
          >
            + เพิ่มมื้ออาหาร
          </button>
        </div>
      </div>

      {/* Energy / Weight-style summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-[1.75rem] border border-slate-200 dark:border-slate-800 flex flex-col gap-3">
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">พลังงานวันนี้</p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-serif text-4xl font-bold">{data.totals.calories.toLocaleString()}</span>
            <span className="text-slate-500 dark:text-slate-400">
              / {data.targets.targetCalories.toLocaleString()} kcal
            </span>
          </p>
          <div className="h-3.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${isOver ? 'bg-rose-500' : 'bg-indigo-400'}`}
              style={{ width: `${calPct}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>TDEE {data.targets.tdee.toLocaleString()}</span>
            <span>
              Deficit จริง{' '}
              {data.actualDeficit > 0 ? `−${data.actualDeficit.toLocaleString()}` : `+${Math.abs(data.actualDeficit).toLocaleString()}`}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-[1.75rem] border border-slate-200 dark:border-slate-800 flex flex-col gap-3">
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">คะแนนสมดุลอาหาร</p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-serif text-4xl font-bold">{data.quality.balanceScore}</span>
            <span className="text-slate-500 dark:text-slate-400">/ 100 · {data.quality.qualityLabel}</span>
          </p>
          <div className="h-3.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-500"
              style={{ width: `${data.quality.balanceScore}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ใยอาหาร {data.totals.fiberG} g · น้ำตาล {data.totals.sugarG} g · โซเดียม{' '}
            {data.totals.sodiumMg.toLocaleString()} mg
          </p>
        </div>

        <div className="bg-emerald-600 dark:bg-emerald-800 text-white p-6 rounded-[1.75rem] flex flex-col gap-3">
          <p className="text-sm font-semibold text-emerald-100 flex items-center gap-1.5">
            <Droplets className="w-4 h-4" /> ดื่มน้ำ
          </p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-serif text-4xl font-bold">{(data.metrics.waterMl / 1000).toFixed(1)}</span>
            <span className="text-emerald-100">/ {(waterTargetMl / 1000).toFixed(1)} ลิตร</span>
          </p>
          <div className="h-3.5 bg-black/15 rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-indigo-200 transition-all duration-500" style={{ width: `${waterPct}%` }} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-emerald-100">
              {glassesLeft > 0 ? `อีก ${glassesLeft} แก้วก็ถึงเป้า` : 'ถึงเป้าแล้ว เยี่ยมมาก!'}
            </span>
            <div className="flex gap-1.5">
              <button
                onClick={() => updateMetrics(Math.max(0, data.metrics.waterMl - 250), undefined)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
                aria-label="ลด 250 ml"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                onClick={() => updateMetrics(data.metrics.waterMl + 250, undefined)}
                className="px-3 h-8 rounded-full bg-white text-emerald-700 text-xs font-bold flex items-center gap-1"
                aria-label="เพิ่ม 250 ml"
              >
                <Plus className="w-3.5 h-3.5" /> 250 ml
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Today's meals */}
      <div className="space-y-3">
        <h2 className="text-xl font-bold">มื้ออาหารวันนี้</h2>
        <div className="grid grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4">
          {meals.map((m) => (
            <div
              key={m.type}
              className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col gap-2"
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
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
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
                onClick={() => updateMetrics(undefined, Number(activityInput) || 0)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-medium"
              >
                บันทึก
              </button>
            </div>
          </div>
        </div>

        {/* Donut Chart + Quality Score */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-xl font-bold mb-3">สัดส่วนพลังงานวันนี้</h2>
            <div className="w-48 h-48 mx-auto">
              <Doughnut
                data={macroChartData}
                options={{
                  plugins: { legend: { position: 'bottom' } },
                  cutout: '65%',
                }}
              />
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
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
              className="mt-3 w-full py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition"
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
