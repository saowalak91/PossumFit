import React, { useEffect, useState } from 'react';
import {
  Camera,
  Copy,
  Database,
  Edit3,
  Heart,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { FoodImagePicker } from './FoodImagePicker';
import { DiaryResponse, FoodLogItem, MealType } from '../types';

const MEALS: Array<{ id: MealType; label: string }> = [
  { id: 'breakfast', label: 'มื้อเช้า (Breakfast)' },
  { id: 'lunch', label: 'มื้อกลางวัน (Lunch)' },
  { id: 'dinner', label: 'มื้อเย็น (Dinner)' },
  { id: 'snack', label: 'ของว่าง (Snack)' },
  { id: 'beverage', label: 'เครื่องดื่ม (Beverage)' },
];

const SOURCE_BADGE: Record<string, { label: string; cls: string }> = {
  database: {
    label: 'ฐานข้อมูล',
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  user: {
    label: 'กรอกเอง',
    cls: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  },
  ai: {
    label: 'AI ประมาณการ',
    cls: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
  },
};

export const FoodDiaryPage: React.FC = () => {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [diary, setDiary] = useState<DiaryResponse | null>(null);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [activeMeal, setActiveMeal] = useState<MealType>('breakfast');
  const [modalTab, setModalTab] = useState<'search' | 'favorites' | 'custom' | 'ai_text' | 'ai_image'>('search');

  // Search & Favorites
  const [searchQuery, setSearchQuery] = useState('');
  const [foods, setFoods] = useState<any[]>([]);
  const [favorites, setFavorites] = useState<any[]>([]);
  const [selectedFood, setSelectedFood] = useState<any | null>(null);
  const [servings, setServings] = useState(1);

  // Custom / Edit form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customForm, setCustomForm] = useState({
    foodName: '',
    portionSize: '1 จาน',
    weightG: 200,
    calories: 0,
    carbsG: 0,
    proteinG: 0,
    fatG: 0,
    fiberG: 0,
    sugarG: 0,
    sodiumMg: 0,
  });

  // AI Text & Image
  const [aiText, setAiText] = useState('');
  const [aiResult, setAiResult] = useState<any | null>(null);
  const [selectedAiIdx, setSelectedAiIdx] = useState<Set<number>>(new Set());
  const [aiSaving, setAiSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [afterImageFile, setAfterImageFile] = useState<File | null>(null);
  const [imageNote, setImageNote] = useState('');

  const loadDiary = async () => {
    try {
      const res = await apiRequest<DiaryResponse>(`/diary?date=${date}`);
      setDiary(res);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadDiary();
  }, [date]);

  const loadFoods = async (q: string) => {
    const res = await apiRequest<{ foods: any[] }>(`/foods?q=${encodeURIComponent(q)}`);
    setFoods(res.foods);
  };

  const loadFavorites = async () => {
    const res = await apiRequest<{ favorites: any[] }>('/foods/favorites');
    setFavorites(res.favorites);
  };

  const openAddModal = (meal: MealType) => {
    setActiveMeal(meal);
    setEditingId(null);
    setModalTab('search');
    setSelectedFood(null);
    setAiResult(null);
    setAiText('');
    setImageFile(null);
    setAfterImageFile(null);
    setImageNote('');
    setError('');
    setModalOpen(true);
    loadFoods('');
    loadFavorites();
  };

  const openEditModal = (item: FoodLogItem) => {
    setEditingId(item.id);
    setActiveMeal(item.meal_type);
    setModalTab('custom');
    setCustomForm({
      foodName: item.food_name,
      portionSize: item.portion_size,
      weightG: Number(item.weight_g),
      calories: Number(item.calories),
      carbsG: Number(item.carbs_g),
      proteinG: Number(item.protein_g),
      fatG: Number(item.fat_g),
      fiberG: Number(item.fiber_g),
      sugarG: Number(item.sugar_g),
      sodiumMg: Number(item.sodium_mg),
    });
    setModalOpen(true);
  };

  const handleLogDatabaseFood = async () => {
    if (!selectedFood) return;
    const mult = servings || 1;
    await apiRequest('/diary', {
      method: 'POST',
      body: JSON.stringify({
        foodId: selectedFood.id,
        logDate: date,
        mealType: activeMeal,
        foodName: selectedFood.name,
        portionSize: `${mult} × ${selectedFood.default_portion_size}`,
        servings: mult,
        weightG: Math.round(Number(selectedFood.default_weight_g) * mult),
        calories: Math.round(Number(selectedFood.calories) * mult),
        carbsG: Math.round(Number(selectedFood.carbs_g) * mult * 10) / 10,
        proteinG: Math.round(Number(selectedFood.protein_g) * mult * 10) / 10,
        fatG: Math.round(Number(selectedFood.fat_g) * mult * 10) / 10,
        fiberG: Math.round(Number(selectedFood.fiber_g) * mult * 10) / 10,
        sugarG: Math.round(Number(selectedFood.sugar_g) * mult * 10) / 10,
        sodiumMg: Math.round(Number(selectedFood.sodium_mg) * mult),
        dataSource: selectedFood.data_source || 'database',
        confidenceLevel: 'high',
      }),
    });
    setModalOpen(false);
    loadDiary();
  };

  const handleLogFavorite = async (fav: any) => {
    await apiRequest('/diary', {
      method: 'POST',
      body: JSON.stringify({
        foodId: fav.food_id,
        logDate: date,
        mealType: activeMeal,
        foodName: fav.food_name,
        portionSize: fav.portion_size,
        servings: 1,
        weightG: Number(fav.weight_g),
        calories: Number(fav.calories),
        carbsG: Number(fav.carbs_g),
        proteinG: Number(fav.protein_g),
        fatG: Number(fav.fat_g),
        fiberG: Number(fav.fiber_g),
        sugarG: Number(fav.sugar_g),
        sodiumMg: Number(fav.sodium_mg),
        dataSource: fav.data_source || 'user',
        confidenceLevel: 'high',
      }),
    });
    setModalOpen(false);
    loadDiary();
  };

  const handleSaveCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      await apiRequest(`/diary/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify({
          mealType: activeMeal,
          ...customForm,
        }),
      });
    } else {
      await apiRequest('/diary', {
        method: 'POST',
        body: JSON.stringify({
          logDate: date,
          mealType: activeMeal,
          ...customForm,
          servings: 1,
          dataSource: 'user',
          confidenceLevel: 'high',
        }),
      });
    }
    setModalOpen(false);
    loadDiary();
  };

  const AI_TEXT_MAX = 4000;

  // Text analysis returns { items: [...] }; image analysis returns a single item.
  const aiItems: any[] = aiResult
    ? Array.isArray(aiResult.items)
      ? aiResult.items
      : [aiResult]
    : [];

  const handleAnalyzeText = async () => {
    const text = aiText.trim();
    if (!text) return;
    if (text.length > AI_TEXT_MAX) {
      setError(`ข้อความยาวเกินไป (สูงสุด ${AI_TEXT_MAX.toLocaleString()} ตัวอักษร)`);
      return;
    }
    setAiLoading(true);
    setError('');
    setAiResult(null);
    try {
      const res = await apiRequest<{ analysis: any }>('/ai/analyze-text', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setAiResult(res.analysis);
      const count = Array.isArray(res.analysis?.items) ? res.analysis.items.length : 1;
      setSelectedAiIdx(new Set(Array.from({ length: count }, (_, i) => i)));
    } catch (err: any) {
      setError(err.message || 'ไม่สามารถวิเคราะห์ข้อความได้ กรุณาลองใหม่');
    } finally {
      setAiLoading(false);
    }
  };

  const compressImageIfPossible = (file: File): Promise<File> =>
    new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(file);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file);
            resolve(new File([blob], 'food.jpg', { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.85
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });

  const handleAnalyzeImage = async () => {
    if (!imageFile) return;
    setAiLoading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('image', await compressImageIfPossible(imageFile));
      if (afterImageFile) fd.append('after', await compressImageIfPossible(afterImageFile));
      if (imageNote) fd.append('note', imageNote);
      const res = await apiRequest<{ analysis: any }>('/ai/analyze-image', {
        method: 'POST',
        body: fd,
      });
      setAiResult(res.analysis);
      const count = Array.isArray(res.analysis?.items) ? res.analysis.items.length : 1;
      setSelectedAiIdx(new Set(Array.from({ length: count }, (_, i) => i)));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveAiResult = async () => {
    const toSave = aiItems.filter((_, i) => selectedAiIdx.has(i));
    if (toSave.length === 0) {
      setError('กรุณาเลือกอย่างน้อย 1 รายการเพื่อบันทึก');
      return;
    }
    setAiSaving(true);
    setError('');
    try {
      for (const item of toSave) {
        await apiRequest('/diary', {
          method: 'POST',
          body: JSON.stringify({
            logDate: date,
            mealType: activeMeal,
            foodName: String(item.foodName || 'อาหารจาก AI').slice(0, 255),
            portionSize: String(item.portionSize || '1 หน่วยบริโภค').slice(0, 100),
            servings: 1,
            weightG: Number(item.estimatedWeightG) || 100,
            calories: Number(item.calories) || 0,
            carbsG: Number(item.carbsG) || 0,
            proteinG: Number(item.proteinG) || 0,
            fatG: Number(item.fatG) || 0,
            fiberG: Number(item.fiberG) || 0,
            sugarG: Number(item.sugarG) || 0,
            sodiumMg: Number(item.sodiumMg) || 0,
            dataSource: 'ai',
            confidenceLevel: ['high', 'medium', 'low'].includes(item.confidenceLevel)
              ? item.confidenceLevel
              : 'medium',
            aiMetadata: item,
          }),
        });
      }
      setModalOpen(false);
      setAiResult(null);
      setAiText('');
      loadDiary();
    } catch (err: any) {
      setError(err.message || 'บันทึกไม่สำเร็จ');
    } finally {
      setAiSaving(false);
    }
  };

  const handleDeleteLog = async (id: string) => {
    await apiRequest(`/diary/${id}`, { method: 'DELETE' });
    loadDiary();
  };

  const handleAddFavorite = async (item: FoodLogItem) => {
    await apiRequest('/foods/favorites', {
      method: 'POST',
      body: JSON.stringify({
        foodId: item.food_id,
        foodName: item.food_name,
        portionSize: item.portion_size,
        weightG: Number(item.weight_g),
        calories: Number(item.calories),
        carbsG: Number(item.carbs_g),
        proteinG: Number(item.protein_g),
        fatG: Number(item.fat_g),
        fiberG: Number(item.fiber_g),
        sugarG: Number(item.sugar_g),
        sodiumMg: Number(item.sodium_mg),
        dataSource: item.data_source,
      }),
    });
    alert(`บันทึก "${item.food_name}" เป็นอาหารโปรดแล้ว`);
  };

  const handleCopyYesterday = async () => {
    const d = new Date(date);
    d.setDate(d.getDate() - 1);
    const yesterday = d.toISOString().slice(0, 10);
    try {
      const res = await apiRequest<{ copiedCount: number }>('/diary/copy', {
        method: 'POST',
        body: JSON.stringify({ fromDate: yesterday, toDate: date }),
      });
      alert(`คัดลอกอาหารจากวันที่ ${yesterday} จำนวน ${res.copiedCount} รายการเรียบร้อยแล้ว`);
      loadDiary();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">บันทึกอาหาร (Food Diary)</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            บันทึกแยกตามมื้อ พร้อมระบุแหล่งที่มาของข้อมูลและระดับความแม่นยำ
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
          <button
            onClick={handleCopyYesterday}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm flex items-center gap-1.5"
          >
            <Copy className="w-4 h-4" />
            คัดลอกจากวันก่อนหน้า
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* Meal Sections */}
      <div className="space-y-4">
        {MEALS.map((meal) => {
          const items = diary?.logs.filter((l) => l.meal_type === meal.id) || [];
          const mealKcal = items.reduce((s, i) => s + Number(i.calories), 0);

          return (
            <div
              key={meal.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-base">{meal.label}</h3>
                  <span className="text-xs text-slate-500">{Math.round(mealKcal)} kcal</span>
                </div>
                <button
                  onClick={() => openAddModal(meal.id)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> เพิ่มรายการ
                </button>
              </div>

              {items.length === 0 ? (
                <div className="p-4 text-xs text-slate-400">ยังไม่มีรายการอาหารในมื้อนี้</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((item) => {
                    const badge = SOURCE_BADGE[item.data_source] || SOURCE_BADGE.user;
                    return (
                      <div
                        key={item.id}
                        className="p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm">{item.food_name}</span>
                            <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              ความเชื่อมั่น: {item.confidence_level}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-1">
                            {item.portion_size} ({item.weight_g} g) • C: {item.carbs_g}g | P:{' '}
                            {item.protein_g}g | F: {item.fat_g}g
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-sm">{Math.round(item.calories)} kcal</span>
                          <button
                            onClick={() => handleAddFavorite(item)}
                            title="บันทึกเป็นอาหารโปรด"
                            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-500"
                          >
                            <Heart className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEditModal(item)}
                            title="แก้ไข"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteLog(item.id)}
                            title="ลบ"
                            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {editingId ? 'แก้ไขรายการอาหาร' : 'เพิ่มรายการอาหาร'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
                {error}
              </div>
            )}

            {!editingId && (
              <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                {[
                  { id: 'search', label: 'ค้นหาฐานข้อมูล', icon: Database },
                  { id: 'favorites', label: 'อาหารโปรด', icon: Heart },
                  { id: 'custom', label: 'กรอกเอง', icon: UserCheck },
                  { id: 'ai_text', label: 'AI ข้อความ', icon: Sparkles },
                  { id: 'ai_image', label: 'AI รูปภาพ', icon: Camera },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => {
                        setModalTab(t.id as any);
                        setAiResult(null);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 ${
                        modalTab === t.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search DB */}
            {modalTab === 'search' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        loadFoods(e.target.value);
                      }}
                      placeholder="ค้นหาชื่ออาหาร เช่น กะเพรา, อกไก่, ข้าวกล้อง..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {foods.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setSelectedFood(f)}
                      className={`w-full text-left p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex justify-between items-center ${
                        selectedFood?.id === f.id ? 'bg-emerald-50 dark:bg-emerald-950/30' : ''
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium">{f.name}</div>
                        <div className="text-xs text-slate-500">
                          {f.default_portion_size} ({f.default_weight_g}g) • P:{f.protein_g}g C:{f.carbs_g}g F:{f.fat_g}g
                        </div>
                      </div>
                      <span className="text-sm font-bold">{f.calories} kcal</span>
                    </button>
                  ))}
                </div>
                {selectedFood && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm">
                      <span>จำนวนหน่วยบริโภค:</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={servings}
                        onChange={(e) => setServings(Number(e.target.value))}
                        className="w-20 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </div>
                    <button
                      onClick={handleLogDatabaseFood}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                    >
                      เพิ่ม ({Math.round(selectedFood.calories * servings)} kcal)
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Favorites */}
            {modalTab === 'favorites' && (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {favorites.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 text-center">ยังไม่มีรายการอาหารโปรด</p>
                ) : (
                  favorites.map((fav) => (
                    <div
                      key={fav.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-sm font-medium">{fav.food_name}</div>
                        <div className="text-xs text-slate-500">
                          {fav.portion_size} • {fav.calories} kcal
                        </div>
                      </div>
                      <button
                        onClick={() => handleLogFavorite(fav)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-medium"
                      >
                        เพิ่มมื้อนี้
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Custom / Edit */}
            {modalTab === 'custom' && (
              <form onSubmit={handleSaveCustom} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs mb-1">ชื่ออาหาร</label>
                    <input
                      required
                      value={customForm.foodName}
                      onChange={(e) => setCustomForm({ ...customForm, foodName: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">ขนาดหน่วยบริโภค</label>
                    <input
                      value={customForm.portionSize}
                      onChange={(e) => setCustomForm({ ...customForm, portionSize: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs mb-1">น้ำหนัก (g)</label>
                    <input
                      type="number"
                      value={customForm.weightG}
                      onChange={(e) => setCustomForm({ ...customForm, weightG: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">แคลอรี่ (kcal)</label>
                    <input
                      type="number"
                      required
                      value={customForm.calories}
                      onChange={(e) => setCustomForm({ ...customForm, calories: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">คาร์บ (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={customForm.carbsG}
                      onChange={(e) => setCustomForm({ ...customForm, carbsG: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">โปรตีน (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={customForm.proteinG}
                      onChange={(e) => setCustomForm({ ...customForm, proteinG: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">ไขมัน (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={customForm.fatG}
                      onChange={(e) => setCustomForm({ ...customForm, fatG: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">ใยอาหาร (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={customForm.fiberG}
                      onChange={(e) => setCustomForm({ ...customForm, fiberG: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">น้ำตาล (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={customForm.sugarG}
                      onChange={(e) => setCustomForm({ ...customForm, sugarG: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs mb-1">โซเดียม (mg)</label>
                    <input
                      type="number"
                      value={customForm.sodiumMg}
                      onChange={(e) => setCustomForm({ ...customForm, sodiumMg: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                >
                  {editingId ? 'บันทึกการแก้ไข' : 'เพิ่มรายการอาหาร'}
                </button>
              </form>
            )}

            {/* AI Text */}
            {modalTab === 'ai_text' && (
              <div className="space-y-3">
                <textarea
                  rows={6}
                  maxLength={AI_TEXT_MAX}
                  value={aiText}
                  onChange={(e) => setAiText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleAnalyzeText();
                  }}
                  placeholder={
                    'พิมพ์ได้หลายรายการพร้อมกัน เช่น\n' +
                    'ข้าวกะเพราไก่ไข่ดาว 1 จาน ข้าวน้อย\n' +
                    'ชาเย็นหวานน้อย 1 แก้ว\n' +
                    'กล้วยหอม 1 ลูก, ไข่ต้ม 2 ฟอง'
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm leading-relaxed resize-y min-h-[120px]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`text-xs ${
                      aiText.length > AI_TEXT_MAX * 0.9 ? 'text-amber-600' : 'text-slate-400'
                    }`}
                  >
                    {aiText.length.toLocaleString()} / {AI_TEXT_MAX.toLocaleString()} ตัวอักษร • Ctrl+Enter เพื่อวิเคราะห์
                  </span>
                  <button
                    onClick={handleAnalyzeText}
                    disabled={aiLoading || !aiText.trim()}
                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold disabled:opacity-50 transition"
                  >
                    {aiLoading ? 'กำลังวิเคราะห์ด้วย Gemini...' : 'วิเคราะห์ด้วย AI'}
                  </button>
                </div>
              </div>
            )}

            {/* AI Image */}
            {modalTab === 'ai_image' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      1. ก่อนกิน <span className="text-rose-600">*</span>
                    </div>
                    <FoodImagePicker
                      file={imageFile}
                      onChange={(f) => {
                        setImageFile(f);
                        setError('');
                      }}
                      onError={setError}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      2. หลังกิน <span className="font-normal text-slate-500">(ไม่บังคับ ถ้ากินไม่หมด)</span>
                    </div>
                    <FoodImagePicker
                      file={afterImageFile}
                      onChange={(f) => {
                        setAfterImageFile(f);
                        setError('');
                      }}
                      onError={setError}
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ถ่ายจากมุมเดียวกันทั้งสองรูป และให้เห็นจานทั้งใบ AI จะเทียบส่วนที่เหลือแล้วคำนวณเฉพาะที่กินจริง
                </p>
                <input
                  type="text"
                  value={imageNote}
                  onChange={(e) => setImageNote(e.target.value)}
                  placeholder="หมายเหตุเพิ่มเติม (ไม่บังคับ) เช่น ชื่อเมนู, ไม่ใส่น้ำตาล, กินไปครึ่งจาน"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <button
                  onClick={handleAnalyzeImage}
                  disabled={aiLoading || !imageFile}
                  className="px-4 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {aiLoading ? 'กำลังวิเคราะห์รูปภาพ...' : 'อัปโหลดและวิเคราะห์ด้วย AI'}
                </button>
              </div>
            )}

            {/* Shared AI Result Preview (supports multiple items) */}
            {aiItems.length > 0 && (
              <div className="p-4 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-purple-800 dark:text-purple-200">
                    AI พบ {aiItems.length} รายการ
                  </span>
                  {aiItems.length > 1 && (
                    <button
                      onClick={() =>
                        setSelectedAiIdx(
                          selectedAiIdx.size === aiItems.length
                            ? new Set()
                            : new Set(aiItems.map((_, i) => i))
                        )
                      }
                      className="text-xs text-purple-700 dark:text-purple-300 underline"
                    >
                      {selectedAiIdx.size === aiItems.length ? 'ยกเลิกทั้งหมด' : 'เลือกทั้งหมด'}
                    </button>
                  )}
                </div>

                {aiResult?.summary && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">{aiResult.summary}</p>
                )}
                {aiResult?.clarificationQuestion && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    AI สอบถามเพิ่มเติม: {aiResult.clarificationQuestion} (ตอบในช่องหมายเหตุแล้ววิเคราะห์ใหม่ได้)
                  </p>
                )}

                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {aiItems.map((item, idx) => {
                    const checked = selectedAiIdx.has(idx);
                    return (
                      <label
                        key={idx}
                        className={`flex gap-3 p-3 rounded-xl border cursor-pointer transition ${
                          checked
                            ? 'bg-white dark:bg-slate-900 border-purple-300 dark:border-purple-700'
                            : 'bg-white/50 dark:bg-slate-900/40 border-transparent opacity-60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = new Set(selectedAiIdx);
                            if (next.has(idx)) next.delete(idx);
                            else next.add(idx);
                            setSelectedAiIdx(next);
                          }}
                          className="mt-1 accent-purple-600"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between gap-2 font-semibold">
                            <span className="truncate">
                              {item.foodName}{' '}
                              <span className="font-normal text-slate-500">({item.portionSize})</span>
                            </span>
                            <span className="shrink-0">{Math.round(item.calories || 0)} kcal</span>
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            ~{item.estimatedWeightG} g • C {item.carbsG}g • P {item.proteinG}g • F {item.fatG}g •
                            Fiber {item.fiberG}g • Na {item.sodiumMg}mg
                          </div>
                          {typeof item.eatenPercent === 'number' && item.eatenPercent < 100 && (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                              กินไป {item.eatenPercent}% จากทั้งจาน {Math.round(item.servedCalories || 0)} kcal
                              (~{item.servedWeightG} g)
                            </div>
                          )}
                          {item.marginOfError && (
                            <div className="text-[11px] text-purple-700 dark:text-purple-300 mt-0.5">
                              ความคลาดเคลื่อน {item.marginOfError} • ความเชื่อมั่น {item.confidenceLevel}
                            </div>
                          )}
                          {item.clarificationQuestion && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                              AI สอบถามเพิ่มเติม: {item.clarificationQuestion}
                            </div>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>

                {aiItems.length > 1 && (
                  <div className="flex justify-between text-xs font-semibold pt-2 border-t border-purple-200 dark:border-purple-800">
                    <span>รวมที่เลือก ({selectedAiIdx.size} รายการ)</span>
                    <span>
                      {Math.round(
                        aiItems
                          .filter((_, i) => selectedAiIdx.has(i))
                          .reduce((s, it) => s + (Number(it.calories) || 0), 0)
                      ).toLocaleString()}{' '}
                      kcal
                    </span>
                  </div>
                )}

                <button
                  onClick={handleSaveAiResult}
                  disabled={aiSaving || selectedAiIdx.size === 0}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 transition"
                >
                  {aiSaving
                    ? 'กำลังบันทึก...'
                    : `บันทึก ${selectedAiIdx.size} รายการลง Food Diary`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
