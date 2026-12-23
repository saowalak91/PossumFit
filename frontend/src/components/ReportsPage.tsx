import React, { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  BarController,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { AlertCircle, CalendarCheck, CheckCircle, Flame, Scale } from 'lucide-react';
import { apiRequest } from '../api/client';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  BarController,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
);

type DayStatus = 'on' | 'over' | 'under';

const STATUS: Record<DayStatus, { label: string; color: string; dot: string; text: string }> = {
  on: { label: 'อยู่ในเป้า', color: '#6f9134', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' },
  over: { label: 'กินเกินเป้า', color: '#dc2626', dot: 'bg-red-600', text: 'text-red-600 dark:text-red-400' },
  under: { label: 'กินน้อยกว่าเป้า', color: '#d9a441', dot: 'bg-[#d9a441]', text: 'text-amber-700 dark:text-amber-300' },
};

// Same thresholds as the backend's adherence calculation.
const statusOf = (kcal: number, target: number): DayStatus =>
  kcal > target * 1.1 ? 'over' : kcal < target * 0.85 ? 'under' : 'on';

const thaiDate = (iso: string, withYear = false) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  });

/** Every date from start to end (inclusive), so days without logs show as gaps. */
const dateRange = (start: string, end: string) => {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  while (d <= last) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    d.setDate(d.getDate() + 1);
  }
  return out;
};

const card = 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm';

export const ReportsPage: React.FC = () => {
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [report, setReport] = useState<any | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    apiRequest(`/reports?period=${period}`)
      .then(setReport)
      .catch((e) => setError(e?.message || 'โหลดรายงานไม่สำเร็จ'));
  }, [period]);

  const periodToggle = (
    <div className="flex rounded-full bg-slate-100 dark:bg-slate-800 p-1 text-sm font-medium">
      {(['weekly', 'monthly'] as const).map((p) => (
        <button
          key={p}
          onClick={() => setPeriod(p)}
          className={`px-4 py-1.5 rounded-full transition ${
            period === p ? 'bg-white dark:bg-slate-700 shadow-sm' : 'text-slate-500'
          }`}
        >
          {p === 'weekly' ? '7 วัน' : '30 วัน'}
        </button>
      ))}
    </div>
  );

  if (error && !report) return <div className="p-8 text-center text-indigo-600">{error}</div>;
  if (!report) return <div className="p-8 text-center text-slate-500">กำลังสรุปรายงาน...</div>;

  const target = Math.round(report.targetCalories);
  const avg = report.averages.calories;
  const hasData = report.daysLogged > 0;
  const avgStatus = statusOf(avg, target);
  const avgDiff = Math.abs(avg - target);

  // Chart: one bar per day in the range, colored by status, with a dashed target line.
  const byDate = new Map<string, any>(report.dailySeries.map((d: any) => [d.date, d]));
  const days = dateRange(report.startDate, report.endDate);
  const values = days.map((d) => byDate.get(d)?.calories ?? null);
  const overDays = days
    .map((d, i) => ({ date: d, kcal: values[i] }))
    .filter((d): d is { date: string; kcal: number } => d.kcal != null && statusOf(d.kcal, target) === 'over');
  const chartData = {
    labels: days.map((d) => thaiDate(d)),
    datasets: [
      {
        type: 'line' as const,
        label: 'เป้าหมาย',
        data: days.map(() => target),
        borderColor: '#a39080',
        borderDash: [6, 4],
        borderWidth: 1.5,
        pointRadius: 0,
        order: 0,
      },
      {
        type: 'bar' as const,
        label: 'กินไป',
        data: values,
        backgroundColor: values.map((v) => (v == null ? 'transparent' : STATUS[statusOf(v, target)].color)),
        borderRadius: 6,
        maxBarThickness: 36,
        order: 1,
      },
    ],
  };
  const chartOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) =>
            ctx.dataset.type === 'line'
              ? `เป้าหมาย ${target.toLocaleString()} kcal`
              : `กินไป ${Number(ctx.raw).toLocaleString()} kcal`,
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 10 } },
      y: { beginAtZero: true, grid: { color: 'rgba(163,144,128,0.15)' } },
    },
  };

  // Where the average day's energy comes from.
  const macroKcal = [
    { label: 'คาร์บ', g: report.averages.carbsG, kcal: report.averages.carbsG * 4, color: 'bg-[#d9a441]' },
    { label: 'โปรตีน', g: report.averages.proteinG, kcal: report.averages.proteinG * 4, color: 'bg-emerald-600' },
    { label: 'ไขมัน', g: report.averages.fatG, kcal: report.averages.fatG * 9, color: 'bg-indigo-400' },
  ];
  const macroTotal = macroKcal.reduce((s, m) => s + m.kcal, 0);

  const { startWeight, latestWeight } = report.weight;
  const weightChange =
    startWeight != null && latestWeight != null ? Math.round((latestWeight - startWeight) * 10) / 10 : null;
  const deficit = report.estimatedDailyDeficit;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">รายงานของคุณ</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {thaiDate(report.startDate)} – {thaiDate(report.endDate, true)}
          </p>
        </div>
        {periodToggle}
      </div>

      {/* Headline */}
      <div className={`${card} p-6 flex flex-wrap items-center gap-6`}>
        {hasData ? (
          <>
            <div>
              <p className="text-sm text-slate-500">โดยเฉลี่ยคุณกินวันละ</p>
              <p className="font-serif text-5xl font-bold mt-1">
                {avg.toLocaleString()} <span className="text-xl font-normal text-slate-500">kcal</span>
              </p>
            </div>
            <div className="flex-1 min-w-[14rem]">
              <span
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold bg-slate-50 dark:bg-slate-800 ${STATUS[avgStatus].text}`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${STATUS[avgStatus].dot}`} />
                {STATUS[avgStatus].label}
              </span>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                เป้าหมายของคุณคือ {target.toLocaleString()} kcal/วัน
                {avgStatus === 'on'
                  ? ' — ทำได้ดีมาก!'
                  : ` — ${avg > target ? 'สูงกว่า' : 'ต่ำกว่า'}เป้าประมาณ ${avgDiff.toLocaleString()} kcal`}
              </p>
            </div>
          </>
        ) : (
          <p className="text-slate-500">ยังไม่มีการบันทึกอาหารในช่วงนี้ ลองบันทึกมื้ออาหารในไดอารี่ก่อนนะ</p>
        )}
      </div>

      {/* Three plain-language stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`${card} p-5`}>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <CalendarCheck className="w-4 h-4 text-emerald-600" /> บันทึกอาหาร
          </div>
          <p className="text-2xl font-bold mt-2">
            {report.daysLogged} <span className="text-base font-normal text-slate-500">จาก {report.daysTotal} วัน</span>
          </p>
          <div className="h-2 mt-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, report.consistencyPct)}%` }} />
          </div>
        </div>

        <div className={`${card} p-5`}>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Scale className="w-4 h-4 text-emerald-600" /> น้ำหนักเปลี่ยนไป
          </div>
          <p className="text-2xl font-bold mt-2">
            {weightChange == null ? (
              <span className="text-base font-normal text-slate-400">ยังไม่มีข้อมูลน้ำหนัก</span>
            ) : (
              <span className={weightChange < 0 ? 'text-emerald-600' : weightChange > 0 ? 'text-indigo-600' : ''}>
                {weightChange > 0 ? '+' : ''}
                {weightChange} kg
              </span>
            )}
          </p>
          {weightChange != null && (
            <p className="text-xs text-slate-400 mt-2">
              {startWeight} → {latestWeight} kg
            </p>
          )}
        </div>

        <div className={`${card} p-5`}>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Flame className="w-4 h-4 text-indigo-500" /> พลังงานเทียบกับที่ร่างกายใช้
          </div>
          {hasData ? (
            <>
              <p className="text-2xl font-bold mt-2">
                {deficit >= 0 ? 'น้อยกว่า' : 'มากกว่า'} {Math.abs(deficit).toLocaleString()}{' '}
                <span className="text-base font-normal text-slate-500">kcal/วัน</span>
              </p>
              <p className="text-xs text-slate-400 mt-2">
                {deficit >= 0 ? 'น้ำหนักมีแนวโน้มลดลง' : 'น้ำหนักมีแนวโน้มเพิ่มขึ้น'} (ร่างกายใช้ ~
                {Math.round(report.tdee).toLocaleString()} kcal/วัน)
              </p>
            </>
          ) : (
            <p className="text-base text-slate-400 mt-2">ยังไม่มีข้อมูล</p>
          )}
        </div>
      </div>

      {/* Daily chart */}
      <div className={`${card} p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-xl font-bold">แคลอรี่แต่ละวัน</h2>
          <div className="flex flex-wrap gap-3 text-xs">
            {(
              [
                ['on', report.adherence.daysOnTarget],
                ['over', report.adherence.daysOver],
                ['under', report.adherence.daysUnder],
              ] as Array<[DayStatus, number]>
            ).map(([s, n]) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${STATUS[s].dot}`} />
                {STATUS[s].label} <b>{n} วัน</b>
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <span className="w-4 border-t-2 border-dashed border-slate-400" /> เป้าหมาย
            </span>
          </div>
        </div>
        {hasData ? (
          <div className="h-64">
            <Bar data={chartData as any} options={chartOptions} />
          </div>
        ) : (
          <p className="text-sm text-slate-400 py-10 text-center">ยังไม่มีข้อมูลการบันทึกอาหารในช่วงนี้</p>
        )}
        {hasData && (
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-red-600 dark:text-red-400 mb-2">
              วันที่กินเกินเป้า ({overDays.length} วัน)
            </h3>
            {overDays.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {overDays.map((d) => (
                  <span
                    key={d.date}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
                  >
                    <b>{thaiDate(d.date)}</b>
                    {d.kcal.toLocaleString()} kcal (+{(d.kcal - target).toLocaleString()})
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-emerald-700 dark:text-emerald-300">ไม่มีวันที่กินเกินเป้าเลย เยี่ยมมาก!</p>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Macro split */}
        <div className={`${card} p-6 space-y-4`}>
          <h2 className="text-xl font-bold">พลังงานมาจากอะไร</h2>
          {hasData && macroTotal > 0 ? (
            <>
              <div className="flex h-4 rounded-full overflow-hidden">
                {macroKcal.map((m) => (
                  <div key={m.label} className={m.color} style={{ width: `${(m.kcal / macroTotal) * 100}%` }} />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {macroKcal.map((m) => (
                  <div key={m.label}>
                    <div className="flex items-center justify-center gap-1.5 text-sm text-slate-500">
                      <span className={`w-2.5 h-2.5 rounded-full ${m.color}`} />
                      {m.label}
                    </div>
                    <p className="text-xl font-bold">{Math.round((m.kcal / macroTotal) * 100)}%</p>
                    <p className="text-xs text-slate-400">{m.g} g/วัน</p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-400">ยังไม่มีข้อมูล</p>
          )}
        </div>

        {/* Takeaways */}
        <div className={`${card} p-6 space-y-4`}>
          <h2 className="text-xl font-bold">สรุปสั้น ๆ</h2>
          {report.strengths.length === 0 && report.improvements.length === 0 && (
            <p className="text-sm text-slate-400">ยังไม่มีคำแนะนำในช่วงนี้</p>
          )}
          {report.strengths.map((s: string, i: number) => (
            <div key={`s${i}`} className="flex gap-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-sm">
              <CheckCircle className="w-5 h-5 shrink-0 text-emerald-600" />
              <span>{s}</span>
            </div>
          ))}
          {report.improvements.map((s: string, i: number) => (
            <div key={`i${i}`} className="flex gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0 text-amber-600" />
              <span>{s}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
