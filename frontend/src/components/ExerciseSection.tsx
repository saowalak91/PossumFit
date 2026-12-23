import React, { useEffect, useState } from 'react';
import { Dumbbell, HeartPulse, Pencil, Plus, Trash2, Watch } from 'lucide-react';
import { apiRequest } from '../api/client';

interface Exercise {
  id: string;
  log_date: string;
  activity_type: string;
  activity_label: string;
  duration_min: number;
  distance_km: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  active_kcal: number;
  kcal_source: 'device' | 'heart_rate' | 'met';
  note: string;
  hr_zone: { zone: number; label: string; pct: number } | null;
}

interface ExerciseResponse {
  exercises: Exercise[];
  totals: { activeKcal: number; durationMin: number };
  activityTypes: Array<{ id: string; label: string }>;
}

const SOURCE_LABEL: Record<Exercise['kcal_source'], string> = {
  device: 'จากนาฬิกา',
  heart_rate: 'ประมาณจากชีพจร',
  met: 'ประมาณจากประเภทกิจกรรม',
};

const ZONE_STYLE = [
  '',
  'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100',
  'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  'bg-emerald-200 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  'bg-butter-200 text-butter-900 dark:bg-butter-900/60 dark:text-butter-100',
  'bg-rose-200 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
];

const emptyForm = {
  activityType: 'brisk_walk',
  durationMin: '',
  distanceKm: '',
  avgHr: '',
  maxHr: '',
  activeKcal: '',
  note: '',
};

const inputCls =
  'w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm';

export const ExerciseSection: React.FC<{
  date: string;
  onTotalChange?: (activeKcal: number) => void;
}> = ({ date, onTotalChange }) => {
  const [data, setData] = useState<ExerciseResponse | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await apiRequest<ExerciseResponse>(`/exercise?date=${date}`);
      setData(res);
      return res;
    } catch (err: any) {
      setError(err.message);
      return null;
    }
  };

  useEffect(() => {
    setFormOpen(false);
    load();
  }, [date]);

  const openNew = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setFormOpen(true);
  };

  const openEdit = (e: Exercise) => {
    setEditingId(e.id);
    setForm({
      activityType: e.activity_type,
      durationMin: String(e.duration_min),
      distanceKm: e.distance_km === null ? '' : String(e.distance_km),
      avgHr: e.avg_hr ? String(e.avg_hr) : '',
      maxHr: e.max_hr ? String(e.max_hr) : '',
      // Re-estimate on save unless the number came from the watch.
      activeKcal: e.kcal_source === 'device' ? String(e.active_kcal) : '',
      note: e.note,
    });
    setError('');
    setFormOpen(true);
  };

  const afterChange = async () => {
    const res = await load();
    if (res) onTotalChange?.(res.totals.activeKcal);
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest(editingId ? `/exercise/${editingId}` : '/exercise', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify({ logDate: date, ...form }),
      });
      setFormOpen(false);
      setEditingId(null);
      await afterChange();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('ลบรายการออกกำลังกายนี้?')) return;
    try {
      await apiRequest(`/exercise/${id}`, { method: 'DELETE' });
      await afterChange();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const exercises = data?.exercises ?? [];

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-[1.75rem] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Dumbbell className="w-5 h-5 text-peach-600 dark:text-peach-300" /> ออกกำลังกายวันนี้
          </h2>
          {exercises.length > 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              รวม {data!.totals.durationMin} นาที · เผาผลาญ{' '}
              <strong className="text-slate-900 dark:text-white">
                {data!.totals.activeKcal.toLocaleString()} kcal
              </strong>
            </p>
          )}
        </div>
        {!formOpen && (
          <button
            onClick={openNew}
            className="px-4 py-2 rounded-full bg-emerald-900 text-emerald-50 dark:bg-emerald-200 dark:text-emerald-950 text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> เพิ่มการออกกำลังกาย
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-sm">{error}</div>
      )}

      {formOpen && (
        <form onSubmit={submit} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 space-y-4">
          <div className="space-y-1.5">
            <span className="text-sm font-medium">ประเภท</span>
            <div className="flex flex-wrap gap-2">
              {(data?.activityTypes ?? []).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={form.activityType === t.id}
                  onClick={() => setForm({ ...form, activityType: t.id })}
                  className={`px-3 py-1.5 rounded-full text-sm border transition ${
                    form.activityType === t.id
                      ? 'bg-emerald-900 border-emerald-900 text-emerald-50 font-semibold dark:bg-emerald-200 dark:border-emerald-200 dark:text-emerald-950'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="text-sm space-y-1">
              <span className="font-medium">
                เวลา (นาที) <span className="text-rose-600">*</span>
              </span>
              <input
                type="number"
                inputMode="numeric"
                required
                min={1}
                max={1440}
                value={form.durationMin}
                onChange={(e) => setForm({ ...form, durationMin: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="text-sm space-y-1">
              <span className="font-medium">ระยะทาง (km)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                value={form.distanceKm}
                onChange={(e) => setForm({ ...form, distanceKm: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="text-sm space-y-1">
              <span className="font-medium">ชีพจรเฉลี่ย (bpm)</span>
              <input
                type="number"
                inputMode="numeric"
                min={30}
                max={250}
                value={form.avgHr}
                onChange={(e) => setForm({ ...form, avgHr: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="text-sm space-y-1">
              <span className="font-medium">ชีพจรสูงสุด (bpm)</span>
              <input
                type="number"
                inputMode="numeric"
                min={30}
                max={250}
                value={form.maxHr}
                onChange={(e) => setForm({ ...form, maxHr: e.target.value })}
                className={inputCls}
              />
            </label>
          </div>

          <label className="text-sm space-y-1 block">
            <span className="font-medium">Active Calories จากนาฬิกา (kcal)</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={10000}
              value={form.activeKcal}
              onChange={(e) => setForm({ ...form, activeKcal: e.target.value })}
              placeholder="เว้นว่างได้ ระบบจะประมาณจากชีพจรหรือประเภทกิจกรรม"
              className={inputCls}
            />
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              ใส่ค่า "Active / แคลอรี่จากกิจกรรม" ไม่ใช่ "Total" เพราะ Total รวมพลังงานตอนพักที่ TDEE คิดไว้แล้ว
            </span>
          </label>

          <input
            type="text"
            maxLength={300}
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            placeholder="หมายเหตุ (ไม่บังคับ) เช่น เดินรอบสวน"
            className={inputCls}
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
              className="px-5 py-2 rounded-full border border-slate-300 dark:border-slate-600 text-sm"
            >
              ยกเลิก
            </button>
          </div>
        </form>
      )}

      {exercises.length === 0 && !formOpen && (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          ยังไม่มีบันทึก แคลอรี่ที่บันทึกจะรวมเป็นค่ากิจกรรมของวันนี้ให้อัตโนมัติ
        </p>
      )}

      {exercises.length > 0 && (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {exercises.map((e) => (
            <li key={e.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {e.activity_label}{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      · {e.duration_min} นาที{e.distance_km ? ` · ${e.distance_km} km` : ''}
                    </span>
                  </p>
                  <p className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-serif text-2xl font-bold">{e.active_kcal.toLocaleString()}</span>
                    <span className="text-slate-500 dark:text-slate-400">kcal</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      {e.kcal_source === 'device' && <Watch className="w-3.5 h-3.5" />}
                      {SOURCE_LABEL[e.kcal_source]}
                    </span>
                  </p>
                  {(e.avg_hr || e.max_hr) && (
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                      <HeartPulse className="w-4 h-4 text-rose-500" />
                      {e.avg_hr && <span>เฉลี่ย {e.avg_hr}</span>}
                      {e.max_hr && <span>· สูงสุด {e.max_hr} bpm</span>}
                      {e.hr_zone && (
                        <span className={`px-2 py-0.5 rounded-full font-semibold ${ZONE_STYLE[e.hr_zone.zone]}`}>
                          {e.hr_zone.label} ({e.hr_zone.pct}%)
                        </span>
                      )}
                    </p>
                  )}
                  {e.note && <p className="text-xs text-slate-500 mt-1">{e.note}</p>}
                </div>
                <div className="flex shrink-0">
                  <button
                    onClick={() => openEdit(e)}
                    className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"
                    aria-label="แก้ไข"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => remove(e.id)}
                    className="p-1.5 rounded-full hover:bg-rose-100 dark:hover:bg-rose-950 text-rose-600"
                    aria-label="ลบ"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
