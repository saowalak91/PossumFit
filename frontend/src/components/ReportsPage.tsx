import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Beef,
  CheckCircle,
  Dumbbell,
  Footprints,
  Scale,
  Utensils,
} from 'lucide-react';
import { apiRequest } from '../api/client';

type DayStatus = 'on' | 'over' | 'under';
type Grade = 'good' | 'ok' | 'poor' | 'none';

interface ReportDay {
  date: string;
  calories: number | null;
  proteinG: number;
  steps: number;
  exerciseMin: number;
  exerciseKcal: number;
  status: DayStatus | null;
}

interface Report {
  startDate: string;
  endDate: string;
  daysTotal: number;
  stepGoal: number;
  targets: { calories: number; tdee: number; proteinG: number; carbPct: number; proteinPct: number; fatPct: number };
  headline: string;
  daysLogged: number;
  consistencyPct: number;
  averages: { calories: number; proteinG: number; carbsG: number; fatG: number };
  adherence: { daysOnTarget: number; daysOver: number; daysUnder: number };
  activity: {
    avgSteps: number;
    daysWithSteps: number;
    stepGoalDays: number;
    exerciseDays: number;
    exerciseMinutes: number;
    exerciseKcal: number;
    avgWaterMl: number;
  };
  energy: { dailyBalance: number; projectedKgPerMonth: number | null };
  weight: { start: number | null; latest: number | null; change: number | null };
  grades: { eating: Grade; protein: Grade; movement: Grade };
  strengths: string[];
  improvements: string[];
  days: ReportDay[];
}

const STATUS: Record<DayStatus, { label: string; tile: string; dot: string }> = {
  on: {
    label: 'อยู่ในเป้า',
    tile: 'bg-emerald-200 text-emerald-950 dark:bg-emerald-900/70 dark:text-emerald-50',
    dot: 'bg-emerald-600',
  },
  over: {
    label: 'กินเกินเป้า',
    tile: 'bg-rose-200 text-rose-950 dark:bg-rose-900/60 dark:text-rose-50',
    dot: 'bg-rose-500',
  },
  under: {
    label: 'กินน้อยกว่าเป้า',
    tile: 'bg-butter-200 text-butter-900 dark:bg-butter-900/60 dark:text-butter-100',
    dot: 'bg-[#d9a441]',
  },
};

const GRADE: Record<Grade, { label: string; cls: string }> = {
  good: { label: 'ดี', cls: 'bg-emerald-900 text-emerald-50 dark:bg-emerald-200 dark:text-emerald-950' },
  ok: { label: 'พอใช้', cls: 'bg-butter-800 text-white dark:bg-butter-200 dark:text-butter-900' },
  poor: { label: 'ควรปรับ', cls: 'bg-rose-600 text-white dark:bg-rose-300 dark:text-rose-950' },
  none: { label: 'ไม่มีข้อมูล', cls: 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300' },
};

const pad = (n: number) => String(n).padStart(2, '0');
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const thaiDate = (iso: string, withYear = false) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  });

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const tile = 'p-5 rounded-[1.75rem] bg-white dark:bg-slate-900';

const ScoreTile: React.FC<{
  icon: React.ReactNode;
  title: string;
  grade: Grade;
  value: React.ReactNode;
  note: React.ReactNode;
}> = ({ icon, title, grade, value, note }) => (
  <div className={`${tile} flex flex-col gap-2`}>
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
        {icon}
        {title}
      </span>
      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${GRADE[grade].cls}`}>
        {GRADE[grade].label}
      </span>
    </div>
    <div className="text-2xl font-bold">{value}</div>
    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{note}</p>
  </div>
);

export const ReportsPage: React.FC = () => {
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    apiRequest<Report>(`/reports?period=${period}&endDate=${localToday()}`)
      .then(setReport)
      .catch((e) => setError(e?.message || 'โหลดรายงานไม่สำเร็จ'));
  }, [period]);

  if (error && !report) return <div className="p-8 text-center text-rose-600">{error}</div>;
  if (!report) return <div className="p-8 text-center text-slate-500">กำลังสรุปรายงาน...</div>;

  const r = report;
  const t = r.targets;
  const hasData = r.daysLogged > 0;
  const kcalDiff = r.averages.calories - t.calories;
  const balance = r.energy.dailyBalance;

  // Calendar grid: blank cells so the first day lands under its weekday.
  const leading = new Date(`${r.startDate}T00:00:00`).getDay();

  const macros = [
    { label: 'คาร์บ', g: r.averages.carbsG, kcal: r.averages.carbsG * 4, target: t.carbPct, color: 'bg-[#d9a441]' },
    { label: 'โปรตีน', g: r.averages.proteinG, kcal: r.averages.proteinG * 4, target: t.proteinPct, color: 'bg-emerald-600' },
    { label: 'ไขมัน', g: r.averages.fatG, kcal: r.averages.fatG * 9, target: t.fatPct, color: 'bg-indigo-400' },
  ];
  const macroTotal = macros.reduce((s, m) => s + m.kcal, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">รายงาน {r.daysTotal} วันล่าสุด</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {thaiDate(r.startDate)} – {thaiDate(r.endDate, true)}
          </p>
        </div>
        <div className="flex rounded-full bg-white dark:bg-slate-900 p-1 text-sm font-medium">
          {(['weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              aria-pressed={period === p}
              className={`px-4 py-1.5 rounded-full transition ${
                period === p
                  ? 'bg-emerald-900 text-emerald-50 dark:bg-emerald-200 dark:text-emerald-950 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              {p === 'weekly' ? '7 วัน' : '30 วัน'}
            </button>
          ))}
        </div>
      </div>

      {/* Headline: the one-sentence answer */}
      <div className="bg-emerald-200 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-50 p-6 sm:p-7 rounded-[1.75rem]">
        <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">สรุปช่วงนี้</p>
        <p className="font-serif text-2xl sm:text-3xl font-bold mt-1 leading-snug">{r.headline}</p>
        {hasData ? (
          <p className="text-sm text-emerald-900 dark:text-emerald-200 mt-2">
            เฉลี่ยวันละ <b>{r.averages.calories.toLocaleString()} kcal</b> จากเป้า{' '}
            {t.calories.toLocaleString()} kcal
            {Math.abs(kcalDiff) >= 50 &&
              ` (${kcalDiff > 0 ? 'เกิน' : 'ขาด'} ${Math.abs(kcalDiff).toLocaleString()} kcal)`}
            {' · '}บันทึก {r.daysLogged} จาก {r.daysTotal} วัน
          </p>
        ) : (
          <p className="text-sm mt-2">ลองบันทึกมื้ออาหารในหน้า "บันทึกอาหาร" แล้วกลับมาดูรายงานอีกครั้ง</p>
        )}
      </div>

      {/* Report card */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <ScoreTile
          icon={<Utensils className="w-4 h-4" />}
          title="การกิน"
          grade={r.grades.eating}
          value={
            hasData ? (
              <>
                {r.adherence.daysOnTarget}{' '}
                <span className="text-base font-normal text-slate-500">/ {r.daysLogged} วันอยู่ในเป้า</span>
              </>
            ) : (
              '–'
            )
          }
          note={
            hasData
              ? `เกินเป้า ${r.adherence.daysOver} วัน · น้อยกว่าเป้า ${r.adherence.daysUnder} วัน (อยู่ในเป้า = ${Math.round(t.calories * 0.85).toLocaleString()}–${Math.round(t.calories * 1.1).toLocaleString()} kcal)`
              : 'ยังไม่มีบันทึกอาหาร'
          }
        />
        <ScoreTile
          icon={<Beef className="w-4 h-4" />}
          title="โปรตีน"
          grade={r.grades.protein}
          value={
            hasData ? (
              <>
                {r.averages.proteinG} <span className="text-base font-normal text-slate-500">/ {t.proteinG} g ต่อวัน</span>
              </>
            ) : (
              '–'
            )
          }
          note="โปรตีนพอช่วยให้อิ่มนาน และรักษากล้ามเนื้อตอนลดน้ำหนัก"
        />
        <ScoreTile
          icon={<Footprints className="w-4 h-4" />}
          title="การเคลื่อนไหว"
          grade={r.grades.movement}
          value={
            <>
              {r.activity.avgSteps.toLocaleString()}{' '}
              <span className="text-base font-normal text-slate-500">ก้าว/วัน</span>
            </>
          }
          note={
            <>
              ถึงเป้า {r.stepGoal.toLocaleString()} ก้าว {r.activity.stepGoalDays} วัน · ออกกำลังกาย{' '}
              {r.activity.exerciseDays} วัน
              {r.activity.exerciseMinutes > 0 &&
                ` (${r.activity.exerciseMinutes} นาที, ${r.activity.exerciseKcal.toLocaleString()} kcal)`}
            </>
          }
        />
        <ScoreTile
          icon={<Scale className="w-4 h-4" />}
          title="น้ำหนัก"
          grade="none"
          value={
            r.weight.change === null ? (
              <span className="text-base font-normal text-slate-500">ชั่งน้ำหนักอย่างน้อย 2 ครั้ง</span>
            ) : (
              <span
                className={
                  r.weight.change < 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : r.weight.change > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : ''
                }
              >
                {r.weight.change > 0 ? '+' : ''}
                {r.weight.change} kg
              </span>
            )
          }
          note={
            <>
              {r.weight.change !== null && `${r.weight.start} → ${r.weight.latest} kg. `}
              {r.energy.projectedKgPerMonth !== null &&
                `ถ้ากินแบบนี้ต่อไป น้ำหนักจะ${r.energy.projectedKgPerMonth < 0 ? 'ลด' : 'เพิ่ม'}ประมาณ ${Math.abs(r.energy.projectedKgPerMonth)} kg/เดือน`}
            </>
          }
        />
      </div>

      {/* Day by day */}
      <div className={`${tile} p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-xl font-bold">แต่ละวันเป็นอย่างไร</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            {(Object.keys(STATUS) as DayStatus[]).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${STATUS[s].dot}`} />
                {STATUS[s].label}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border border-dashed border-slate-400" /> ไม่ได้บันทึก
            </span>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {WEEKDAYS.map((w) => (
            <div key={w} className="text-center text-xs font-semibold text-slate-500 pb-1">
              {w}
            </div>
          ))}
          {Array.from({ length: leading }, (_, i) => (
            <div key={`b${i}`} />
          ))}
          {r.days.map((d) => {
            const s = d.status ? STATUS[d.status] : null;
            const diff = d.calories !== null ? d.calories - t.calories : 0;
            return (
              <div
                key={d.date}
                title={
                  d.calories !== null
                    ? `${thaiDate(d.date)}: ${d.calories.toLocaleString()} kcal (${diff >= 0 ? '+' : ''}${diff.toLocaleString()})`
                    : `${thaiDate(d.date)}: ไม่ได้บันทึก`
                }
                className={`min-h-[4.5rem] sm:min-h-[5.5rem] p-1.5 sm:p-2 rounded-xl sm:rounded-2xl flex flex-col ${
                  s ? s.tile : 'border border-dashed border-slate-300 dark:border-slate-700 text-slate-400'
                }`}
              >
                <span className="text-[11px] sm:text-xs font-semibold">{+d.date.slice(8)}</span>
                {d.calories !== null ? (
                  <>
                    <span className="mt-auto text-xs sm:text-sm font-bold leading-tight">
                      {d.calories.toLocaleString()}
                    </span>
                    <span className="hidden sm:block text-[11px] opacity-80">
                      {diff >= 0 ? '+' : ''}
                      {diff.toLocaleString()}
                    </span>
                  </>
                ) : (
                  <span className="mt-auto text-[11px]">–</span>
                )}
                {(d.steps > 0 || d.exerciseMin > 0) && (
                  <span className="hidden sm:flex items-center gap-1 text-[10px] opacity-80 mt-0.5">
                    {d.exerciseMin > 0 && <Dumbbell className="w-3 h-3" />}
                    {d.steps > 0 && (
                      <>
                        <Footprints className="w-3 h-3" />
                        {d.steps >= 1000 ? `${Math.round(d.steps / 100) / 10}k` : d.steps}
                      </>
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
          ตัวเลขในช่องคือแคลอรี่ที่กินวันนั้น และ +/− เทียบกับเป้า {t.calories.toLocaleString()} kcal
          <span className="hidden sm:inline"> · ไอคอนดัมเบลคือวันที่ออกกำลังกาย, รอยเท้าคือจำนวนก้าว</span>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Takeaways */}
        <div className={`${tile} p-6 space-y-3`}>
          <h2 className="text-xl font-bold">ทำได้ดี / ควรปรับ</h2>
          {r.strengths.length === 0 && r.improvements.length === 0 && (
            <p className="text-sm text-slate-400">ยังไม่มีคำแนะนำในช่วงนี้</p>
          )}
          {r.strengths.map((s, i) => (
            <div key={`s${i}`} className="flex gap-3 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-sm">
              <CheckCircle className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-300" />
              <span>{s}</span>
            </div>
          ))}
          {r.improvements.map((s, i) => (
            <div key={`i${i}`} className="flex gap-3 p-3 rounded-2xl bg-butter-100 dark:bg-butter-900/40 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0 text-butter-800 dark:text-butter-200" />
              <span>{s}</span>
            </div>
          ))}
        </div>

        {/* Where energy comes from, against the user's own targets */}
        <div className={`${tile} p-6 space-y-4`}>
          <div>
            <h2 className="text-xl font-bold">พลังงานมาจากอะไร</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">สัดส่วนเฉลี่ยต่อวัน เทียบกับเป้าที่ตั้งไว้</p>
          </div>
          {hasData && macroTotal > 0 ? (
            <>
              <div className="flex h-4 rounded-full overflow-hidden">
                {macros.map((m) => (
                  <div key={m.label} className={m.color} style={{ width: `${(m.kcal / macroTotal) * 100}%` }} />
                ))}
              </div>
              <ul className="space-y-2.5">
                {macros.map((m) => {
                  const pct = Math.round((m.kcal / macroTotal) * 100);
                  const off = pct - m.target;
                  const verdict = Math.abs(off) <= 5 ? 'พอดี' : off > 0 ? 'มากไป' : 'น้อยไป';
                  return (
                    <li key={m.label} className="flex items-center gap-3 text-sm">
                      <span className={`w-3 h-3 rounded-full shrink-0 ${m.color}`} />
                      <span className="w-14 font-medium">{m.label}</span>
                      <span className="flex-1 text-slate-500 dark:text-slate-400">
                        <b className="text-slate-900 dark:text-white">{pct}%</b> (เป้า {m.target}%) · {m.g} g
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          verdict === 'พอดี'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                            : 'bg-butter-200 text-butter-900 dark:bg-butter-900/60 dark:text-butter-100'
                        }`}
                      >
                        {verdict}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                ร่างกายใช้พลังงานประมาณ {t.tdee.toLocaleString()} kcal/วัน คุณกิน
                {balance >= 0 ? 'น้อยกว่า' : 'มากกว่า'}นั้นเฉลี่ย {Math.abs(balance).toLocaleString()} kcal/วัน
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-400">ยังไม่มีข้อมูล</p>
          )}
        </div>
      </div>
    </div>
  );
};
