import React, { useEffect, useMemo, useState } from 'react';
import { CalendarHeart, ChevronLeft, ChevronRight, Droplet, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';

type Flow = 'light' | 'medium' | 'heavy';

export interface PeriodLog {
  id: string;
  start_date: string;
  end_date: string | null;
  flow: Flow;
  symptoms: string[];
  note: string;
}

interface Prediction {
  hasData: boolean;
  avgCycleLength: number;
  avgPeriodLength: number;
  cycleLengths: number[];
  usingDefault: boolean;
  isIrregular: boolean;
  lastStart: string | null;
  currentCycleDay: number | null;
  nextPeriodStart: string | null;
  nextPeriodEnd: string | null;
  daysUntilNextPeriod: number | null;
  ovulationDate: string | null;
  fertileStart: string | null;
  fertileEnd: string | null;
  isLate: boolean;
  daysLate: number;
}

const FLOW_LABEL: Record<Flow, string> = { light: 'น้อย', medium: 'ปานกลาง', heavy: 'มาก' };

const SYMPTOM_LABEL: Record<string, string> = {
  cramps: 'ปวดท้อง',
  headache: 'ปวดหัว',
  bloating: 'ท้องอืด',
  acne: 'สิวขึ้น',
  fatigue: 'อ่อนเพลีย',
  mood: 'อารมณ์แปรปรวน',
  breast_tenderness: 'คัดตึงเต้านม',
  cravings: 'อยากของหวาน',
  back_pain: 'ปวดหลัง',
};

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const pad = (n: number) => String(n).padStart(2, '0');
export const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const toUtc = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const addDays = (s: string, n: number) => new Date(toUtc(s) + n * 86_400_000).toISOString().slice(0, 10);
const diffDays = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
const fmt = (s: string, withYear = false) =>
  new Date(`${s}T00:00:00`).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: '2-digit' } : {}),
  });

const emptyForm = (start: string) => ({
  startDate: start,
  endDate: '',
  flow: 'medium' as Flow,
  symptoms: [] as string[],
  note: '',
});

/** Countdown text for the next period, shared with the dashboard banner. */
export function nextPeriodStatus(
  p: Prediction,
  today: string,
  ongoingStart: string | null
): string {
  if (ongoingStart) return `ตอนนี้กำลังมีประจำเดือน วันที่ ${diffDays(ongoingStart, today) + 1}`;
  if (p.isLate) return `เลยกำหนดมา ${p.daysLate} วัน`;
  if (p.daysUntilNextPeriod === 0) return 'คาดว่ามาวันนี้';
  if (p.daysUntilNextPeriod === 1) return 'คาดว่ามาพรุ่งนี้';
  return `อีก ${p.daysUntilNextPeriod} วัน`;
}

export const longDate = (s: string) =>
  new Date(`${s}T00:00:00`).toLocaleDateString('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export type { Prediction as CyclePrediction };

/** A period still running: the latest entry has no end date and started within 10 days. */
export const findOngoing = (periods: PeriodLog[], today: string): PeriodLog | null =>
  periods[0] && !periods[0].end_date && diffDays(periods[0].start_date, today) <= 10
    ? periods[0]
    : null;

const NextPeriodHero: React.FC<{
  prediction: Prediction | null;
  ongoing: PeriodLog | null;
  today: string;
}> = ({ prediction: p, ongoing, today }) => {
  if (!p?.hasData || !p.nextPeriodStart || !p.nextPeriodEnd) {
    return (
      <div className="bg-rose-100 text-rose-950 dark:bg-rose-950/60 dark:text-rose-50 p-6 rounded-[1.75rem]">
        <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">ประจำเดือนรอบถัดไป</p>
        <p className="mt-2">บันทึกรอบแรกเพื่อเริ่มคาดการณ์วันที่</p>
      </div>
    );
  }
  const soon = !ongoing && !p.isLate && (p.daysUntilNextPeriod ?? 99) <= 3;
  return (
    <div className="bg-rose-100 text-rose-950 dark:bg-rose-950/60 dark:text-rose-50 p-6 sm:p-7 rounded-[1.75rem] flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
          <CalendarHeart className="w-4 h-4" /> ประจำเดือนรอบถัดไป
        </p>
        <p className="font-serif text-3xl sm:text-4xl font-bold mt-2 leading-tight">
          {longDate(p.nextPeriodStart)}
        </p>
        <p className="text-sm text-rose-900 dark:text-rose-200 mt-1.5">
          คาดว่ามาประมาณ {p.avgPeriodLength} วัน ถึง {fmt(p.nextPeriodEnd, true)}
          {p.isIrregular || p.usingDefault ? ' · อาจคลาดเคลื่อนได้ 2–3 วัน' : ''}
        </p>
        {soon && (
          <p className="text-sm font-semibold mt-2">ใกล้ถึงแล้ว เตรียมผ้าอนามัยและยาแก้ปวดให้พร้อม</p>
        )}
      </div>
      <div
        className={`shrink-0 self-start sm:self-center px-5 py-3 rounded-2xl text-center font-bold ${
          p.isLate && !ongoing
            ? 'bg-amber-200 text-amber-950 dark:bg-amber-300'
            : 'bg-rose-600 text-white dark:bg-rose-300 dark:text-rose-950'
        }`}
      >
        <span className="text-lg">{nextPeriodStatus(p, today, ongoing?.start_date ?? null)}</span>
      </div>
    </div>
  );
};

export const CyclePage: React.FC = () => {
  const today = localToday();
  const [periods, setPeriods] = useState<PeriodLog[]>([]);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm(today));
  const [saving, setSaving] = useState(false);
  const [month, setMonth] = useState(today.slice(0, 7));

  const load = async () => {
    try {
      const res = await apiRequest<{ periods: PeriodLog[]; prediction: Prediction }>(
        `/cycle?today=${today}`
      );
      setPeriods(res.periods);
      setPrediction(res.prediction);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const ongoing = findOngoing(periods, today);

  const submit = async (body: Record<string, unknown>, id?: string | null) => {
    setSaving(true);
    setError('');
    try {
      await apiRequest(id ? `/cycle/${id}` : '/cycle', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      setFormOpen(false);
      setEditingId(null);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toBody = (f: typeof form) => ({
    startDate: f.startDate,
    endDate: f.endDate || null,
    flow: f.flow,
    symptoms: f.symptoms,
    note: f.note,
  });

  const quickStart = () => submit({ ...toBody(emptyForm(today)) });
  const quickEnd = () =>
    ongoing &&
    submit(
      {
        startDate: ongoing.start_date,
        endDate: today,
        flow: ongoing.flow,
        symptoms: ongoing.symptoms,
        note: ongoing.note,
      },
      ongoing.id
    );

  const openNew = () => {
    setEditingId(null);
    setForm(emptyForm(today));
    setFormOpen(true);
  };

  const openEdit = (p: PeriodLog) => {
    setEditingId(p.id);
    setForm({
      startDate: p.start_date,
      endDate: p.end_date ?? '',
      flow: p.flow,
      symptoms: p.symptoms ?? [],
      note: p.note ?? '',
    });
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (id: string) => {
    if (!window.confirm('ลบรายการนี้?')) return;
    try {
      await apiRequest(`/cycle/${id}`, { method: 'DELETE' });
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Day markers for the calendar: logged period days, predicted period days, fertile window.
  const marks = useMemo(() => {
    const m = new Map<string, 'period' | 'predicted' | 'fertile' | 'ovulation'>();
    if (prediction?.hasData && prediction.nextPeriodStart) {
      for (let k = 0; k < 3; k++) {
        const start = addDays(prediction.nextPeriodStart, k * prediction.avgCycleLength);
        const ov = addDays(start, -14);
        for (let i = -5; i <= 1; i++) m.set(addDays(ov, i), 'fertile');
        m.set(ov, 'ovulation');
        for (let i = 0; i < prediction.avgPeriodLength; i++) m.set(addDays(start, i), 'predicted');
      }
    }
    for (const p of periods) {
      const end =
        p.end_date ??
        (p === ongoing ? today : addDays(p.start_date, (prediction?.avgPeriodLength ?? 5) - 1));
      for (let d = p.start_date; d <= end; d = addDays(d, 1)) m.set(d, 'period');
    }
    return m;
  }, [periods, prediction, ongoing, today]);

  const calendarDays = useMemo(() => {
    const first = `${month}-01`;
    const startWeekday = new Date(`${first}T00:00:00`).getDay();
    const y = +month.slice(0, 4);
    const mo = +month.slice(5, 7);
    const count = new Date(y, mo, 0).getDate();
    return [
      ...Array.from({ length: startWeekday }, () => null),
      ...Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`),
    ];
  }, [month]);

  const shiftMonth = (n: number) => {
    const d = new Date(+month.slice(0, 4), +month.slice(5, 7) - 1 + n, 1);
    setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">กำลังโหลดข้อมูลรอบเดือน...</div>;
  }

  const p = prediction;
  const inFertile =
    p?.fertileStart && p.fertileEnd && today >= p.fertileStart && today <= p.fertileEnd;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <CalendarHeart className="w-7 h-7 text-rose-500" /> รอบเดือน
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            บันทึกวันที่มีประจำเดือน ระบบจะคำนวณรอบเฉลี่ยและคาดการณ์ครั้งถัดไป
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {ongoing ? (
            <button
              onClick={quickEnd}
              disabled={saving}
              className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              ประจำเดือนหมดวันนี้
            </button>
          ) : (
            <button
              onClick={quickStart}
              disabled={saving || periods.some((x) => x.start_date === today)}
              className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5"
            >
              <Droplet className="w-4 h-4" /> ประจำเดือนมาวันนี้
            </button>
          )}
          <button
            onClick={openNew}
            className="px-5 py-2.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> บันทึกย้อนหลัง
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-sm">{error}</div>
      )}

      {formOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(toBody(form), editingId);
          }}
          className="bg-white dark:bg-slate-900 p-5 rounded-[1.75rem] space-y-4"
        >
          <h2 className="font-bold">{editingId ? 'แก้ไขรอบเดือน' : 'บันทึกรอบเดือน'}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-sm space-y-1">
              <span className="font-medium">วันที่เริ่ม</span>
              <input
                type="date"
                required
                max={today}
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 dark:[color-scheme:dark]"
              />
            </label>
            <label className="text-sm space-y-1">
              <span className="font-medium">
                วันที่หมด <span className="font-normal text-slate-500">(ว่างไว้ถ้ายังไม่หมด)</span>
              </span>
              <input
                type="date"
                min={form.startDate}
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 dark:[color-scheme:dark]"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-sm font-medium">ปริมาณ</span>
            <div className="flex gap-2">
              {(Object.keys(FLOW_LABEL) as Flow[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setForm({ ...form, flow: f })}
                  aria-pressed={form.flow === f}
                  className={`px-4 py-1.5 rounded-full text-sm border transition ${
                    form.flow === f
                      ? 'bg-rose-600 border-rose-600 text-white font-semibold'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {FLOW_LABEL[f]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-sm font-medium">อาการ</span>
            <div className="flex flex-wrap gap-2">
              {Object.entries(SYMPTOM_LABEL).map(([key, label]) => {
                const on = form.symptoms.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setForm({
                        ...form,
                        symptoms: on
                          ? form.symptoms.filter((s) => s !== key)
                          : [...form.symptoms, key],
                      })
                    }
                    className={`px-3 py-1 rounded-full text-xs border transition ${
                      on
                        ? 'bg-indigo-100 border-indigo-400 text-indigo-900 dark:bg-indigo-900/60 dark:text-indigo-100 font-semibold'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <input
            type="text"
            maxLength={300}
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            placeholder="หมายเหตุ (ไม่บังคับ)"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-full bg-emerald-900 text-emerald-50 dark:bg-emerald-200 dark:text-emerald-950 text-sm font-semibold disabled:opacity-50"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-5 py-2 rounded-full border border-slate-300 dark:border-slate-700 text-sm"
            >
              ยกเลิก
            </button>
          </div>
        </form>
      )}

      {/* Next period: the date people plan around, shown large */}
      <NextPeriodHero prediction={p} ongoing={ongoing} today={today} />

      {/* Summary tiles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

        <div className="bg-butter-200 text-butter-900 dark:bg-butter-900/60 dark:text-butter-100 p-6 rounded-[1.75rem] flex flex-col gap-2">
          <p className="text-sm font-semibold text-butter-800 dark:text-butter-200">รอบนี้</p>
          {p?.hasData && p.currentCycleDay ? (
            <>
              <p className="font-serif text-3xl font-bold">วันที่ {p.currentCycleDay}</p>
              <p className="text-xs text-butter-800 dark:text-butter-200">
                รอบเฉลี่ย {p.avgCycleLength} วัน · มีประจำเดือนเฉลี่ย {p.avgPeriodLength} วัน
                {p.usingDefault && ' (ยังใช้ค่ามาตรฐาน 28 วัน บันทึกเพิ่มอีก 1-2 รอบจะแม่นขึ้น)'}
              </p>
            </>
          ) : (
            <p className="text-sm">ยังไม่มีข้อมูล</p>
          )}
        </div>

        <div className="bg-indigo-100 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-50 p-6 rounded-[1.75rem] flex flex-col gap-2">
          <p className="text-sm font-semibold text-indigo-900 dark:text-indigo-200">ช่วงไข่ตก (โดยประมาณ)</p>
          {p?.hasData && p.fertileStart && p.ovulationDate ? (
            <>
              <p className="font-serif text-3xl font-bold">
                {inFertile ? 'ช่วงนี้' : `${fmt(p.fertileStart)} – ${fmt(p.fertileEnd!)}`}
              </p>
              <p className="text-xs text-indigo-900 dark:text-indigo-200">
                วันไข่ตกคาดว่า {fmt(p.ovulationDate)} (ประมาณ 14 วันก่อนรอบถัดไป)
              </p>
            </>
          ) : (
            <p className="text-sm">ยังไม่มีข้อมูล</p>
          )}
        </div>
      </div>

      {p?.isIrregular && (
        <p className="text-xs p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
          รอบเดือนของคุณห่างกันไม่สม่ำเสมอ ({p.cycleLengths.join(', ')} วัน) การคาดการณ์อาจคลาดเคลื่อน
          ถ้าไม่สม่ำเสมอต่อเนื่องหรือช้าเกินปกติมาก ควรปรึกษาแพทย์
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Calendar */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 p-5 rounded-[1.75rem]">
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() => shiftMonth(-1)}
              className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
              aria-label="เดือนก่อน"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="font-bold">
              {new Date(`${month}-01T00:00:00`).toLocaleDateString('th-TH', {
                month: 'long',
                year: 'numeric',
              })}
            </h2>
            <button
              onClick={() => shiftMonth(1)}
              className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
              aria-label="เดือนถัดไป"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1 font-semibold text-slate-500">
                {w}
              </div>
            ))}
            {calendarDays.map((d, i) => {
              if (!d) return <div key={`b${i}`} />;
              const mark = marks.get(d);
              const cls =
                mark === 'period'
                  ? 'bg-rose-500 text-white font-semibold'
                  : mark === 'predicted'
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-dashed border-rose-300 dark:border-rose-700'
                    : mark === 'ovulation'
                      ? 'bg-indigo-400 text-white font-semibold'
                      : mark === 'fertile'
                        ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200'
                        : '';
              return (
                <div
                  key={d}
                  className={`aspect-square flex items-center justify-center rounded-full text-sm ${cls} ${
                    d === today ? 'ring-2 ring-emerald-700 dark:ring-emerald-300' : ''
                  }`}
                >
                  {+d.slice(8)}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-rose-500" /> มีประจำเดือน
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full border border-dashed border-rose-400" /> คาดการณ์
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-indigo-100 dark:bg-indigo-900" /> ช่วงไข่ตก
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-indigo-400" /> วันไข่ตก
            </span>
          </div>
        </div>

        {/* History */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-[1.75rem] space-y-3">
          <h2 className="font-bold">ประวัติ</h2>
          {periods.length === 0 && (
            <p className="text-sm text-slate-500">ยังไม่มีบันทึก กด "ประจำเดือนมาวันนี้" หรือ "บันทึกย้อนหลัง"</p>
          )}
          <ul className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
            {periods.map((x, i) => {
              const prev = periods[i + 1];
              const cycle = prev ? diffDays(prev.start_date, x.start_date) : null;
              const len = x.end_date ? diffDays(x.start_date, x.end_date) + 1 : null;
              return (
                <li key={x.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {fmt(x.start_date, true)} – {x.end_date ? fmt(x.end_date, true) : 'ยังไม่หมด'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {len ? `${len} วัน` : ''}
                        {len && cycle ? ' · ' : ''}
                        {cycle ? `รอบ ${cycle} วัน` : ''}
                        {(len || cycle) && ' · '}ปริมาณ{FLOW_LABEL[x.flow]}
                      </p>
                      {x.symptoms?.length > 0 && (
                        <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-0.5">
                          {x.symptoms.map((s) => SYMPTOM_LABEL[s] ?? s).join(', ')}
                        </p>
                      )}
                      {x.note && <p className="text-xs text-slate-500 mt-0.5">{x.note}</p>}
                    </div>
                    <div className="flex shrink-0">
                      <button
                        onClick={() => openEdit(x)}
                        className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"
                        aria-label="แก้ไข"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => remove(x.id)}
                        className="p-1.5 rounded-full hover:bg-rose-100 dark:hover:bg-rose-950 text-rose-600"
                        aria-label="ลบ"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        การคาดการณ์คำนวณจากรอบที่บันทึกไว้ เป็นค่าประมาณ ไม่ควรใช้เป็นวิธีคุมกำเนิดหรือวินิจฉัยโรค
      </p>
    </div>
  );
};
