import React, { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import {
  Award,
  Calendar,
  Check,
  Copy,
  Download,
  Flame,
  Plus,
  Scale,
  Share2,
  Target,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import { apiRequest } from '../api/client';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

type RangeId = '1w' | '1m' | '3m' | '6m' | '1y' | 'all';
type ViewId = 'day' | 'week' | 'month';

const RANGES: Array<{ id: RangeId; label: string; days: number | null; view: ViewId }> = [
  { id: '1w', label: '7 วัน', days: 7, view: 'day' },
  { id: '1m', label: '1 เดือน', days: 30, view: 'day' },
  { id: '3m', label: '3 เดือน', days: 90, view: 'week' },
  { id: '6m', label: '6 เดือน', days: 182, view: 'week' },
  { id: '1y', label: '1 ปี', days: 365, view: 'month' },
  { id: 'all', label: 'ทั้งหมด', days: null, view: 'month' },
];

const VIEWS: Array<{ id: ViewId; label: string }> = [
  { id: 'day', label: 'รายวัน' },
  { id: 'week', label: 'รายสัปดาห์' },
  { id: 'month', label: 'รายเดือน' },
];

const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Monday of the week the date falls in. */
const weekStart = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toIso(d);
};

const thaiDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });

export const WeightTrackingPage: React.FC = () => {
  const [data, setData] = useState<any | null>(null);
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [weightKg, setWeightKg] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [range, setRange] = useState<RangeId>('3m');
  const [view, setView] = useState<ViewId>('week');
  const [challengeScope, setChallengeScope] = useState<'all' | 'range'>('all');
  const [challengeTitle, setChallengeTitle] = useState('PossumFit Weight Loss Challenge');
  const [copiedShare, setCopiedShare] = useState(false);

  // Picking a range also picks a sensible grouping; the user can still change it afterwards.
  const changeRange = (id: RangeId) => {
    setRange(id);
    setView(RANGES.find((r) => r.id === id)!.view);
  };

  const loadWeight = async () => {
    try {
      const res = await apiRequest('/weight');
      setData(res);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadWeight();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/weight', {
        method: 'POST',
        body: JSON.stringify({ logDate, weightKg: Number(weightKg), note }),
      });
      setWeightKg('');
      setNote('');
      loadWeight();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/weight/${id}`, { method: 'DELETE' });
    loadWeight();
  };

  const allSeries: Array<{ logDate: string; weightKg: number; movingAvg7d: number }> =
    data?.analysis?.series || [];

  // Keep only the chosen time range, counted back from today.
  const cutoff = (() => {
    const r = RANGES.find((x) => x.id === range)!;
    if (r.days == null) return '';
    const d = new Date();
    d.setDate(d.getDate() - (r.days - 1));
    return toIso(d);
  })();
  const series = allSeries.filter((s) => s.logDate >= cutoff);

  // Group into days, weeks (starting Monday) or months, averaging each group.
  const groups = (() => {
    const map = new Map<string, number[]>();
    for (const s of series) {
      const key = view === 'day' ? s.logDate : view === 'week' ? weekStart(s.logDate) : s.logDate.slice(0, 7);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s.weightKg);
    }
    return [...map.entries()].map(([key, ws]) => ({
      key,
      avg: Math.round((ws.reduce((a, b) => a + b, 0) / ws.length) * 10) / 10,
      min: Math.min(...ws),
      max: Math.max(...ws),
      count: ws.length,
    }));
  })();

  const groupLabel = (key: string) => {
    if (view === 'month') {
      return new Date(`${key}-01T00:00:00`).toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });
    }
    return view === 'week' ? `สัปดาห์ ${thaiDate(key)}` : thaiDate(key);
  };

  const rangeStats = series.length
    ? {
        first: series[0].weightKg,
        last: series[series.length - 1].weightKg,
        min: Math.min(...series.map((s) => s.weightKg)),
        max: Math.max(...series.map((s) => s.weightKg)),
      }
    : null;
  const rangeChange = rangeStats ? Math.round((rangeStats.last - rangeStats.first) * 10) / 10 : 0;

  // Deep analytics across all logged weights
  const deepAnalytics = (() => {
    if (allSeries.length === 0) return null;
    const first = allSeries[0];
    const last = allSeries[allSeries.length - 1];
    const daySpan = Math.max(
      1,
      Math.round(
        (new Date(`${last.logDate}T00:00:00`).getTime() -
          new Date(`${first.logDate}T00:00:00`).getTime()) /
          (1000 * 60 * 60 * 24)
      ) + 1
    );
    const totalChange = Math.round((last.weightKg - first.weightKg) * 10) / 10;
    const minEntry = allSeries.reduce((m, p) => (p.weightKg < m.weightKg ? p : m), first);
    const target = data?.targetWeightKg ? Number(data.targetWeightKg) : null;

    let goalProgressPct: number | null = null;
    let remainingToGoalKg: number | null = null;
    if (target !== null) {
      remainingToGoalKg = Math.round((last.weightKg - target) * 10) / 10;
      const totalToLose = first.weightKg - target;
      if (totalToLose > 0) {
        goalProgressPct = Math.max(
          0,
          Math.min(100, Math.round(((first.weightKg - last.weightKg) / totalToLose) * 100))
        );
      } else if (last.weightKg <= target) {
        goalProgressPct = 100;
      }
    }

    const weeklyRate: number | null = data?.analysis?.weeklyRateKg ?? null;
    let etaText = 'ยังไม่มีข้อมูลเพียงพอ';
    let paceLabel = 'รอข้อมูลเพิ่มเติม';
    let paceColor = 'text-slate-500';

    if (weeklyRate !== null) {
      if (weeklyRate < -1.0) {
        paceLabel = `ลดเร็ว (${Math.abs(weeklyRate)} kg/สัปดาห์) — ระวังสูญเสียกล้ามเนื้อ`;
        paceColor = 'text-amber-600 dark:text-amber-400';
      } else if (weeklyRate <= -0.2) {
        paceLabel = `ลดอย่างเหมาะสม (${Math.abs(weeklyRate)} kg/สัปดาห์)`;
        paceColor = 'text-emerald-600 dark:text-emerald-400';
      } else if (weeklyRate < 0.1) {
        paceLabel = 'น้ำหนักค่อนข้างคงที่';
        paceColor = 'text-sky-600 dark:text-sky-400';
      } else {
        paceLabel = `เพิ่มขึ้น (+${weeklyRate} kg/สัปดาห์)`;
        paceColor = 'text-rose-600 dark:text-rose-400';
      }
    }

    if (target !== null) {
      if (last.weightKg <= target) {
        etaText = 'ถึงเป้าหมายแล้ว! 🎉';
      } else if (weeklyRate !== null && weeklyRate <= -0.05) {
        const weeksLeft = (last.weightKg - target) / Math.abs(weeklyRate);
        const daysLeft = Math.round(weeksLeft * 7);
        const eta = new Date();
        eta.setDate(eta.getDate() + daysLeft);
        const etaStr = eta.toLocaleDateString('th-TH', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
        etaText = `อีกประมาณ ${daysLeft} วัน (${etaStr})`;
      } else {
        etaText = 'ต้องมีแนวโน้มลดลงอย่างต่อเนื่องก่อนจึงจะคาดการณ์ได้';
      }
    }

    const consistencyPct = Math.min(100, Math.round((allSeries.length / daySpan) * 100));

    return {
      first,
      last,
      daySpan,
      totalChange,
      minEntry,
      target,
      goalProgressPct,
      remainingToGoalKg,
      weeklyRate,
      etaText,
      paceLabel,
      paceColor,
      consistencyPct,
      weighInCount: allSeries.length,
    };
  })();

  // Challenge summary based on selected scope ('all' or current 'range')
  const challengeData = (() => {
    const src = challengeScope === 'all' ? allSeries : series;
    if (src.length === 0) return null;
    const first = src[0];
    const last = src[src.length - 1];
    const days = Math.max(
      1,
      Math.round(
        (new Date(`${last.logDate}T00:00:00`).getTime() -
          new Date(`${first.logDate}T00:00:00`).getTime()) /
          (1000 * 60 * 60 * 24)
      ) + 1
    );
    const lostKg = Math.round((first.weightKg - last.weightKg) * 10) / 10;
    const pctLost =
      first.weightKg > 0 ? Math.round((lostKg / first.weightKg) * 1000) / 10 : 0;
    return {
      days,
      lostKg,
      pctLost,
      startWeight: first.weightKg,
      currentWeight: last.weightKg,
      startDate: first.logDate,
      endDate: last.logDate,
      weighIns: src.length,
    };
  })();

  const buildShareText = () => {
    if (!challengeData) return '';
    const outcome =
      challengeData.lostKg > 0
        ? `ลดไปได้ ${challengeData.lostKg} kg (-${challengeData.pctLost}%)`
        : challengeData.lostKg < 0
        ? `เปลี่ยนแปลง +${Math.abs(challengeData.lostKg)} kg`
        : 'รักษาน้ำหนักคงที่';
    return [
      `🏆 ${challengeTitle}`,
      `📅 ชาเลจ ${challengeData.days} วัน (${thaiDate(challengeData.startDate)} – ${thaiDate(challengeData.endDate)})`,
      `⚖️ ${challengeData.startWeight} kg → ${challengeData.currentWeight} kg`,
      `🔥 ผลลัพธ์: ${outcome}`,
      `📊 ชั่งน้ำหนักสม่ำเสมอ ${challengeData.weighIns} ครั้ง`,
      `#PossumFit #ลดน้ำหนัก #CalorieDeficit`,
    ].join('\n');
  };

  const handleCopyShare = async () => {
    const text = buildShareText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      setError('ไม่สามารถคัดลอกข้อความได้');
    }
  };

  const handleDownloadCard = () => {
    if (!challengeData) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Gradient background
    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, '#065f46');
    grad.addColorStop(0.5, '#047857');
    grad.addColorStop(1, '#0f766e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    // Subtle decorative circles
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.arc(920, 160, 260, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(140, 940, 220, 0, Math.PI * 2);
    ctx.fill();

    // Inner glass card
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(70, 90, 940, 900, 44);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 34px "Noto Sans Thai", sans-serif';
    ctx.fillText(challengeTitle.toUpperCase(), 540, 185);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px "Noto Sans Thai", sans-serif';
    ctx.fillText(`ชาเลจ ${challengeData.days} วัน`, 540, 275);

    // Big hero result
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 136px "Noto Sans Thai", sans-serif';
    const heroStr =
      challengeData.lostKg > 0
        ? `-${challengeData.lostKg} kg`
        : challengeData.lostKg < 0
        ? `+${Math.abs(challengeData.lostKg)} kg`
        : '0 kg';
    ctx.fillText(heroStr, 540, 455);

    ctx.fillStyle = '#ecfdf5';
    ctx.font = '36px "Noto Sans Thai", sans-serif';
    ctx.fillText(
      challengeData.lostKg > 0
        ? `ลดลง ${challengeData.pctLost}% ของน้ำหนักเริ่มต้น`
        : 'รักษาน้ำหนักได้สม่ำเสมอ',
      540,
      525
    );

    // Start -> Current boxes
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.roundRect(140, 595, 360, 180, 28);
    ctx.roundRect(580, 595, 360, 180, 28);
    ctx.fill();

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '28px "Noto Sans Thai", sans-serif';
    ctx.fillText('น้ำหนักเริ่มต้น', 320, 655);
    ctx.fillText('น้ำหนักล่าสุด', 760, 655);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px "Noto Sans Thai", sans-serif';
    ctx.fillText(`${challengeData.startWeight} kg`, 320, 730);
    ctx.fillText(`${challengeData.currentWeight} kg`, 760, 730);

    // Footer info
    ctx.fillStyle = '#d1fae5';
    ctx.font = '30px "Noto Sans Thai", sans-serif';
    ctx.fillText(
      `${thaiDate(challengeData.startDate)} – ${thaiDate(challengeData.endDate)} • ชั่ง ${challengeData.weighIns} ครั้ง`,
      540,
      860
    );

    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 28px "Noto Sans Thai", sans-serif';
    ctx.fillText('PossumFit • Personal Nutrition & Calorie Deficit', 540, 935);

    const link = document.createElement('a');
    link.download = `possumfit-challenge-${challengeData.days}d.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const chartData = {
    labels: groups.map((g) => groupLabel(g.key)),
    datasets: [
      {
        label:
          view === 'day' ? 'น้ำหนักจริง (kg)' : view === 'week' ? 'เฉลี่ยรายสัปดาห์ (kg)' : 'เฉลี่ยรายเดือน (kg)',
        data: groups.map((g) => g.avg),
        borderColor: '#637648',
        backgroundColor: '#637648',
        pointRadius: groups.length > 60 ? 0 : 3,
        tension: 0.25,
      },
      // The 7-day moving average only makes sense next to daily points.
      ...(view === 'day'
        ? [
            {
              label: 'ค่าเฉลี่ย 7 วัน (kg)',
              data: series.map((s) => s.movingAvg7d),
              borderColor: '#b4432a',
              backgroundColor: '#b4432a',
              borderDash: [5, 5],
              pointRadius: 0,
              tension: 0.3,
            },
          ]
        : []),
      ...(data?.targetWeightKg
        ? [
            {
              label: 'เป้าหมาย (kg)',
              data: groups.map(() => data.targetWeightKg),
              borderColor: '#d9a441',
              backgroundColor: '#d9a441',
              borderDash: [2, 4],
              pointRadius: 0,
            },
          ]
        : []),
    ],
  };

  const chartOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } },
      tooltip: {
        callbacks: {
          afterBody: (items: any[]) => {
            const g = groups[items[0]?.dataIndex];
            if (!g || view === 'day') return '';
            return `ต่ำสุด ${g.min} – สูงสุด ${g.max} kg (ชั่ง ${g.count} ครั้ง)`;
          },
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
      y: { grid: { color: 'rgba(163,144,128,0.15)' }, ticks: { callback: (v: any) => `${v} kg` } },
    },
  };

  const pill = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-xs font-medium transition ${
      active ? 'bg-white dark:bg-slate-700 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
    }`;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">ติดตามน้ำหนัก (Weight Tracking)</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          วิเคราะห์แนวโน้มด้วยค่าเฉลี่ย 7 วัน (Trend Analysis) ไม่ตัดสินผลจากน้ำหนักวันเดียว
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-sm">
          {error}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-xs text-slate-500">น้ำหนักล่าสุด</p>
          <p className="text-2xl font-bold mt-1">
            {data?.analysis?.latestWeight ? `${data.analysis.latestWeight} kg` : '-'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            เป้าหมาย: {data?.targetWeightKg ? `${data.targetWeightKg} kg` : '-'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-xs text-slate-500">ค่าเฉลี่ย 7 วันล่าสุด</p>
          <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
            {data?.analysis?.latest7dAvg ? `${data.analysis.latest7dAvg} kg` : '-'}
          </p>
          <p className="text-xs text-slate-400 mt-1">ลดความผันผวนของน้ำในร่างกาย</p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-xs text-slate-500">ดัชนีมวลกาย (BMI)</p>
          <p className="text-2xl font-bold mt-1">{data?.bmi ? data.bmi.bmi : '-'}</p>
          <p className="text-xs text-slate-400 mt-1">{data?.bmi?.category || 'กรุณาตั้งค่าส่วนสูงในโปรไฟล์'}</p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-xs text-slate-500">การเปลี่ยนแปลง TDEE ตามน้ำหนัก</p>
          <p className="text-2xl font-bold mt-1">
            {data?.tdeeComparison ? `${data.tdeeComparison.currentTdee} kcal` : '-'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {data?.tdeeComparison
              ? `เปลี่ยน ${data.tdeeComparison.delta >= 0 ? '+' : ''}${data.tdeeComparison.delta} kcal จากวันแรก`
              : 'บันทึกอย่างน้อย 1 วัน'}
          </p>
        </div>
      </div>

      {data?.analysis?.trendSummary && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-center gap-3 text-sm">
          <TrendingDown className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{data.analysis.trendSummary}</span>
        </div>
      )}

      {/* Deep Weight Analysis + Shareable Challenge Card */}
      {deepAnalytics && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Deeper Analysis */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <Target className="w-5 h-5 text-emerald-500" />
                วิเคราะห์ความก้าวหน้าเชิงลึก
              </h3>
              <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                ติดตามมาแล้ว {deepAnalytics.daySpan} วัน ({deepAnalytics.weighInCount} ครั้ง)
              </span>
            </div>

            {/* Goal Progress Bar */}
            {deepAnalytics.target !== null && (
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">
                    เริ่มต้น {deepAnalytics.first.weightKg} kg → เป้าหมาย {deepAnalytics.target} kg
                  </span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {deepAnalytics.goalProgressPct !== null
                      ? `สำเร็จแล้ว ${deepAnalytics.goalProgressPct}%`
                      : ''}
                    {deepAnalytics.remainingToGoalKg !== null && deepAnalytics.remainingToGoalKg > 0
                      ? ` (เหลืออีก ${deepAnalytics.remainingToGoalKg} kg)`
                      : ''}
                  </span>
                </div>
                <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-500"
                    style={{ width: `${deepAnalytics.goalProgressPct ?? 0}%` }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-orange-500" /> อัตราการเปลี่ยนแปลง
                </div>
                <div className={`font-semibold text-sm ${deepAnalytics.paceColor}`}>
                  {deepAnalytics.paceLabel}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-indigo-500" /> คาดการณ์ถึงเป้าหมาย
                </div>
                <div className="font-semibold text-sm">{deepAnalytics.etaText}</div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="text-xs text-slate-500">น้ำหนักต่ำสุดที่เคยทำได้</div>
                <div className="font-semibold text-sm">
                  {deepAnalytics.minEntry.weightKg} kg{' '}
                  <span className="text-xs font-normal text-slate-400">
                    ({thaiDate(deepAnalytics.minEntry.logDate)})
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="text-xs text-slate-500">ความสม่ำเสมอในการชั่ง</div>
                <div className="font-semibold text-sm">
                  {deepAnalytics.consistencyPct}%{' '}
                  <span className="text-xs font-normal text-slate-400">
                    ({deepAnalytics.weighInCount}/{deepAnalytics.daySpan} วัน)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Shareable Challenge Card */}
          {challengeData && (
            <div className="lg:col-span-5 space-y-3">
              <div className="bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 text-white p-6 rounded-2xl shadow-lg shadow-emerald-600/20 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-200">
                    <Award className="w-4 h-4 text-amber-300" /> Share Challenge
                  </span>
                  <div className="flex rounded-full bg-black/20 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setChallengeScope('all')}
                      className={`px-2.5 py-1 rounded-full transition ${
                        challengeScope === 'all' ? 'bg-white text-emerald-800 font-semibold' : 'text-white/80'
                      }`}
                    >
                      ทั้งหมด
                    </button>
                    <button
                      type="button"
                      onClick={() => setChallengeScope('range')}
                      className={`px-2.5 py-1 rounded-full transition ${
                        challengeScope === 'range' ? 'bg-white text-emerald-800 font-semibold' : 'text-white/80'
                      }`}
                    >
                      ช่วงกราฟ
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={challengeTitle}
                  onChange={(e) => setChallengeTitle(e.target.value)}
                  maxLength={50}
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white placeholder-white/60 outline-none focus:bg-white/15"
                  placeholder="ชื่อชาเลจของคุณ..."
                />

                <div className="text-center py-2">
                  <div className="text-sm text-emerald-100">
                    ชาเลจลดน้ำหนัก <strong className="text-white">{challengeData.days} วัน</strong>
                  </div>
                  <div className="text-4xl font-extrabold text-amber-200 mt-1 tracking-tight">
                    {challengeData.lostKg > 0
                      ? `ลดได้ ${challengeData.lostKg} kg`
                      : challengeData.lostKg < 0
                      ? `+${Math.abs(challengeData.lostKg)} kg`
                      : 'คงที่ 0 kg'}
                  </div>
                  <div className="text-xs text-emerald-100/90 mt-1">
                    {challengeData.lostKg > 0
                      ? `ลดลง ${challengeData.pctLost}% ของน้ำหนักเริ่มต้น`
                      : 'บันทึกต่อเนื่องเพื่อดูความเปลี่ยนแปลง'}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="bg-black/20 rounded-xl p-2.5">
                    <div className="text-[11px] text-emerald-200">เริ่มต้น</div>
                    <div className="text-lg font-bold">{challengeData.startWeight} kg</div>
                  </div>
                  <div className="bg-black/20 rounded-xl p-2.5">
                    <div className="text-[11px] text-emerald-200">ล่าสุด</div>
                    <div className="text-lg font-bold">{challengeData.currentWeight} kg</div>
                  </div>
                </div>

                <div className="text-[11px] text-center text-emerald-100/80">
                  {thaiDate(challengeData.startDate)} – {thaiDate(challengeData.endDate)} • ชั่ง{' '}
                  {challengeData.weighIns} ครั้ง
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  {copiedShare ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-500" /> คัดลอกข้อความแล้ว!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" /> คัดลอกข้อความแชร์
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCard}
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-4 h-4" /> ดาวน์โหลดรูปการ์ด
                </button>
              </div>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={() => navigator.share({ title: challengeTitle, text: buildShareText() }).catch(() => {})}
                  className="w-full py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" /> แชร์ผ่านแอปอื่น
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Log Form + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 h-fit"
        >
          <h3 className="font-semibold flex items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-500" /> บันทึกน้ำหนัก
          </h3>
          <div>
            <label className="block text-xs mb-1">วันที่</label>
            <input
              type="date"
              required
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs mb-1">น้ำหนัก (kg)</label>
            <input
              type="number"
              step="0.1"
              required
              placeholder="เช่น 74.5"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs mb-1">บันทึกเพิ่มเติม</label>
            <input
              type="text"
              placeholder="เช่น ชั่งตอนเช้าหลังตื่นนอน"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> บันทึกน้ำหนัก
          </button>
        </form>

        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">กราฟแนวโน้มน้ำหนัก</h3>
            <div className="flex rounded-full bg-slate-100 dark:bg-slate-800 p-1">
              {VIEWS.map((v) => (
                <button key={v.id} onClick={() => setView(v.id)} className={pill(view === v.id)}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1 rounded-2xl bg-slate-100 dark:bg-slate-800 p-1 w-fit">
            {RANGES.map((r) => (
              <button key={r.id} onClick={() => changeRange(r.id)} className={pill(range === r.id)}>
                {r.label}
              </button>
            ))}
          </div>

          {rangeStats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <p className="text-xs text-slate-500">เปลี่ยนไป</p>
                <p className={`font-bold ${rangeChange < 0 ? 'text-emerald-600' : rangeChange > 0 ? 'text-indigo-600' : ''}`}>
                  {rangeChange > 0 ? '+' : ''}
                  {rangeChange} kg
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <p className="text-xs text-slate-500">เริ่ม → ล่าสุด</p>
                <p className="font-bold">
                  {rangeStats.first} → {rangeStats.last}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <p className="text-xs text-slate-500">ต่ำสุด</p>
                <p className="font-bold">{rangeStats.min} kg</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5">
                <p className="text-xs text-slate-500">สูงสุด</p>
                <p className="font-bold">{rangeStats.max} kg</p>
              </div>
            </div>
          )}

          {groups.length > 0 ? (
            <div className="h-72">
              <Line data={chartData as any} options={chartOptions} />
            </div>
          ) : (
            <p className="text-sm text-slate-400 py-12 text-center">
              {allSeries.length > 0
                ? 'ไม่มีข้อมูลน้ำหนักในช่วงเวลานี้ ลองเลือกช่วงที่ยาวขึ้น'
                : 'ยังไม่มีข้อมูลน้ำหนักสำหรับแสดงกราฟ'}
            </p>
          )}
        </div>
      </div>

      {/* History Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 font-semibold text-sm">
          ประวัติน้ำหนักย้อนหลัง
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {(data?.logs || []).slice().reverse().map((l: any) => (
            <div key={l.id} className="px-5 py-3 flex items-center justify-between text-sm">
              <div>
                <span className="font-medium">{l.logDate}</span>
                {l.note && <span className="text-xs text-slate-400 ml-3">{l.note}</span>}
              </div>
              <div className="flex items-center gap-4">
                <span className="font-bold">{l.weightKg} kg</span>
                <button
                  onClick={() => handleDelete(l.id)}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
