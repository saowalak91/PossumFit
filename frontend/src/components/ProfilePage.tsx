import React, { useEffect, useState } from 'react';
import { AlertTriangle, Calculator, Save } from 'lucide-react';
import { apiRequest } from '../api/client';
import { ProfileCalculation, UserProfile } from '../types';

const DEFAULT_PROFILE: UserProfile = {
  gender: 'male',
  age: 28,
  heightCm: 172,
  currentWeightKg: 75,
  targetWeightKg: 68,
  activityLevel: 'moderately_active',
  workType: 'นั่งทำงานเป็นหลัก',
  exerciseDaysPerWeek: 3,
  exerciseType: 'เดินเร็ว / เวทเทรนนิ่ง',
  deficitPreset: 'moderate',
  dailyDeficitKcal: 500,
  macroPreset: 'balanced',
  carbPct: 40,
  proteinPct: 30,
  fatPct: 30,
  dietaryRestrictions: '',
  healthGoals: 'ลดไขมันอย่างปลอดภัยและรักษามวลกล้ามเนื้อ',
};

export const ProfilePage: React.FC<{ onSaved?: (profile: UserProfile) => void }> = ({ onSaved }) => {
  const [form, setForm] = useState<UserProfile>(DEFAULT_PROFILE);
  const [calc, setCalc] = useState<ProfileCalculation | null>(null);
  const [bmi, setBmi] = useState<{ bmi: number; category: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{
      profile: UserProfile | null;
      calculation: ProfileCalculation | null;
      bmi?: { bmi: number; category: string };
    }>('/profile')
      .then((res) => {
        if (res.profile) setForm(res.profile);
        if (res.calculation) setCalc(res.calculation);
        if (res.bmi) setBmi(res.bmi);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleMacroPresetChange = (preset: UserProfile['macroPreset']) => {
    if (preset === 'balanced') {
      setForm({ ...form, macroPreset: preset, carbPct: 40, proteinPct: 30, fatPct: 30 });
    } else if (preset === 'high_protein') {
      setForm({ ...form, macroPreset: preset, carbPct: 35, proteinPct: 40, fatPct: 25 });
    } else if (preset === 'low_fat') {
      setForm({ ...form, macroPreset: preset, carbPct: 50, proteinPct: 30, fatPct: 20 });
    } else {
      setForm({ ...form, macroPreset: preset });
    }
  };

  const handleDeficitPresetChange = (preset: UserProfile['deficitPreset']) => {
    const kcal = preset === 'gradual' ? 250 : preset === 'moderate' ? 500 : form.dailyDeficitKcal;
    setForm({ ...form, deficitPreset: preset, dailyDeficitKcal: kcal });
  };

  const macroSum = Number(form.carbPct) + Number(form.proteinPct) + Number(form.fatPct);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (macroSum !== 100) {
      setError('สัดส่วนคาร์บ + โปรตีน + ไขมัน ต้องรวมกันได้ 100%');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{
        message: string;
        calculation: ProfileCalculation;
        bmi: { bmi: number; category: string };
      }>('/profile', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setCalc(res.calculation);
      setBmi(res.bmi);
      setMessage(res.message);
      onSaved?.(form);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-slate-500">กำลังโหลดข้อมูลส่วนตัว...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">ข้อมูลส่วนตัวและเป้าหมาย TDEE</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          คำนวณ BMR ด้วยสูตร Mifflin-St Jeor และปรับ Calorie Deficit ตามข้อมูลส่วนบุคคล
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">เพศ</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as 'male' | 'female' })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="male">ชาย</option>
                <option value="female">หญิง</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">อายุ (ปี)</label>
              <input
                type="number"
                min={13}
                max={120}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">ส่วนสูง (cm)</label>
              <input
                type="number"
                step="0.1"
                value={form.heightCm}
                onChange={(e) => setForm({ ...form, heightCm: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">น้ำหนักปัจจุบัน (kg)</label>
              <input
                type="number"
                step="0.1"
                value={form.currentWeightKg}
                onChange={(e) => setForm({ ...form, currentWeightKg: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">น้ำหนักเป้าหมาย (kg)</label>
              <input
                type="number"
                step="0.1"
                value={form.targetWeightKg}
                onChange={(e) => setForm({ ...form, targetWeightKg: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">ระดับกิจกรรม (Activity Factor)</label>
              <select
                value={form.activityLevel}
                onChange={(e) =>
                  setForm({ ...form, activityLevel: e.target.value as UserProfile['activityLevel'] })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="sedentary">Sedentary — นั่งทำงานเป็นหลัก (1.2)</option>
                <option value="lightly_active">Lightly Active — ออกกำลัง 1-3 วัน/สัปดาห์ (1.375)</option>
                <option value="moderately_active">Moderately Active — ออกกำลัง 3-5 วัน/สัปดาห์ (1.55)</option>
                <option value="very_active">Very Active — ออกกำลังหนัก 6-7 วัน/สัปดาห์ (1.725)</option>
                <option value="extra_active">Extra Active — นักกีฬา/ใช้แรงมาก (1.9)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">ลักษณะการทำงาน</label>
              <input
                type="text"
                value={form.workType}
                onChange={(e) => setForm({ ...form, workType: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">จำนวนวันออกกำลังกาย/สัปดาห์</label>
              <input
                type="number"
                min={0}
                max={7}
                value={form.exerciseDaysPerWeek}
                onChange={(e) => setForm({ ...form, exerciseDaysPerWeek: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">รูปแบบการออกกำลังกาย</label>
              <input
                type="text"
                value={form.exerciseType}
                onChange={(e) => setForm({ ...form, exerciseType: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          {/* Calorie Deficit */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <label className="block text-sm font-semibold">เป้าหมายการลดน้ำหนัก (Calorie Deficit)</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'gradual', title: 'ค่อยเป็นค่อยไป', sub: '-250 kcal/วัน (~0.23 kg/wk)' },
                { id: 'moderate', title: 'ระดับปานกลาง', sub: '-500 kcal/วัน (~0.45 kg/wk)' },
                { id: 'custom', title: 'กำหนดเอง', sub: 'ระบุ kcal ที่ขาดดุลต่อวัน' },
              ].map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => handleDeficitPresetChange(opt.id as UserProfile['deficitPreset'])}
                  className={`p-3 rounded-xl border text-left transition ${
                    form.deficitPreset === opt.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="text-sm font-semibold">{opt.title}</div>
                  <div className="text-xs text-slate-500">{opt.sub}</div>
                </button>
              ))}
            </div>
            {form.deficitPreset === 'custom' && (
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  แคลอรี่ที่ขาดดุลต่อวัน (kcal)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1500}
                  value={form.dailyDeficitKcal}
                  onChange={(e) => setForm({ ...form, dailyDeficitKcal: Number(e.target.value) })}
                  className="w-48 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
            )}
          </div>

          {/* Macro Ratio */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-semibold">สัดส่วนสารอาหาร (Macronutrients)</label>
              <span
                className={`text-xs font-semibold ${
                  macroSum === 100 ? 'text-emerald-600' : 'text-rose-500'
                }`}
              >
                รวม: {macroSum}%
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'balanced', label: 'Balanced (40/30/30)' },
                { id: 'high_protein', label: 'High Protein (35/40/25)' },
                { id: 'low_fat', label: 'Low Fat (50/30/20)' },
                { id: 'custom', label: 'กำหนดเอง' },
              ].map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => handleMacroPresetChange(m.id as UserProfile['macroPreset'])}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium ${
                    form.macroPreset === m.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Carbs (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={form.macroPreset !== 'custom'}
                  value={form.carbPct}
                  onChange={(e) => setForm({ ...form, carbPct: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Protein (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={form.macroPreset !== 'custom'}
                  value={form.proteinPct}
                  onChange={(e) => setForm({ ...form, proteinPct: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Fat (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={form.macroPreset !== 'custom'}
                  value={form.fatPct}
                  onChange={(e) => setForm({ ...form, fatPct: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-60"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">ข้อจำกัดด้านอาหาร / แพ้อาหาร</label>
              <input
                type="text"
                value={form.dietaryRestrictions}
                onChange={(e) => setForm({ ...form, dietaryRestrictions: e.target.value })}
                placeholder="เช่น ไม่ทานเนื้อวัว, แพ้นมวัว"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">เป้าหมายด้านสุขภาพ</label>
              <input
                type="text"
                value={form.healthGoals}
                onChange={(e) => setForm({ ...form, healthGoals: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center gap-2 transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'กำลังบันทึก...' : 'บันทึกและคำนวณ TDEE อัตโนมัติ'}
          </button>
        </form>

        {/* Calculation Result Panel */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 h-fit">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <Calculator className="w-5 h-5 text-emerald-500" />
            ผลการคำนวณพลังงาน
          </h3>

          {calc ? (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">BMR (อัตราเผาผลาญพื้นฐาน)</span>
                <span className="font-bold">{Math.round(calc.bmr).toLocaleString()} kcal</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">TDEE (พลังงานที่ใช้ต่อวัน)</span>
                <span className="font-bold">{Math.round(calc.tdee).toLocaleString()} kcal</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Calorie Deficit ต่อวัน</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  -{calc.dailyDeficitKcal} kcal
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">เป้าหมายแคลอรี่รายวัน</span>
                <span className="font-bold text-lg text-emerald-600 dark:text-emerald-400">
                  {calc.targetCalories.toLocaleString()} kcal
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">ประมาณการลดน้ำหนัก</span>
                <span className="font-semibold">~{calc.estimatedWeeklyLossKg} kg/สัปดาห์</span>
              </div>

              {bmi && (
                <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">ดัชนีมวลกาย (BMI)</span>
                  <span className="font-semibold">
                    {bmi.bmi} ({bmi.category})
                  </span>
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
                <div className="font-semibold text-xs text-slate-600 dark:text-slate-300">
                  เป้าหมายสารอาหารรายวัน:
                </div>
                <div>• คาร์โบไฮเดรต: {calc.macros.carbsG} g ({calc.macros.carbPct}%)</div>
                <div>
                  • โปรตีน: {calc.macros.proteinG} g ({calc.macros.proteinPct}% | {calc.macros.proteinPerKg} g/kg)
                </div>
                <div>• ไขมัน: {calc.macros.fatG} g ({calc.macros.fatPct}%)</div>
              </div>

              {calc.warnings.map((w, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}

              <p className="text-[11px] text-slate-400 leading-relaxed">{calc.disclaimer}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              กรอกข้อมูลด้านซ้ายและกดบันทึกเพื่อคำนวณ BMR, TDEE และเป้าหมายสารอาหารของคุณ
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
