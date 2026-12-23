/**
 * PossumFit — Google Apps Script Edition
 * Personal Nutrition & Calorie Deficit Tracking System
 * Backend: Google Apps Script + Google Sheets + PropertiesService + Gemini API (UrlFetchApp)
 */

const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  lightly_active: 1.375,
  moderately_active: 1.55,
  very_active: 1.725,
  extra_active: 1.9,
};

const MACRO_PRESETS = {
  balanced: { carbPct: 40, proteinPct: 30, fatPct: 30 },
  high_protein: { carbPct: 35, proteinPct: 40, fatPct: 25 },
  low_fat: { carbPct: 50, proteinPct: 30, fatPct: 20 },
};

const DEFICIT_PRESETS = {
  gradual: 250,
  moderate: 500,
};

function doGet() {
  initDatabase_();
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('PossumFit — ระบบคำนวณ TDEE และติดตามโภชนาการ')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ==========================================
// Database (Google Sheets) Initialization
// ==========================================

function getSpreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  const props = PropertiesService.getUserProperties();
  let ssId = props.getProperty('POSSUMFIT_SHEET_ID');
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (e) {
      ssId = null;
    }
  }
  const ss = SpreadsheetApp.create('PossumFit_Database');
  props.setProperty('POSSUMFIT_SHEET_ID', ss.getId());
  return ss;
}

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function initDatabase_() {
  const ss = getSpreadsheet_();
  getOrCreateSheet_(ss, 'Profile', [
    'gender', 'age', 'height_cm', 'current_weight_kg', 'target_weight_kg',
    'activity_level', 'work_type', 'exercise_days', 'exercise_type',
    'deficit_preset', 'daily_deficit_kcal', 'macro_preset',
    'carb_pct', 'protein_pct', 'fat_pct', 'dietary_restrictions', 'health_goals', 'updated_at'
  ]);
  const foodsSheet = getOrCreateSheet_(ss, 'Foods', [
    'id', 'name', 'category', 'portion_size', 'weight_g',
    'calories', 'carbs_g', 'protein_g', 'fat_g', 'fiber_g', 'sugar_g', 'sodium_mg', 'data_source'
  ]);
  getOrCreateSheet_(ss, 'FoodLogs', [
    'id', 'log_date', 'meal_type', 'food_name', 'portion_size', 'servings', 'weight_g',
    'calories', 'carbs_g', 'protein_g', 'fat_g', 'fiber_g', 'sugar_g', 'sodium_mg',
    'data_source', 'confidence_level', 'created_at'
  ]);
  getOrCreateSheet_(ss, 'Favorites', [
    'id', 'food_name', 'portion_size', 'weight_g',
    'calories', 'carbs_g', 'protein_g', 'fat_g', 'fiber_g', 'sugar_g', 'sodium_mg', 'data_source'
  ]);
  getOrCreateSheet_(ss, 'WeightLogs', ['id', 'log_date', 'weight_kg', 'note']);
  getOrCreateSheet_(ss, 'DailyMetrics', ['log_date', 'water_ml', 'activity_calories_burned']);
  getOrCreateSheet_(ss, 'AIChat', ['role', 'content', 'created_at']);

  if (foodsSheet.getLastRow() <= 1) {
    const seedFoods = [
      ['f1', 'ข้าวกะเพราไก่ไข่ดาว', 'อาหารจานเดียว', '1 จาน', 350, 620, 65, 28, 26, 2.5, 4, 1180, 'database'],
      ['f2', 'อกไก่ย่าง (ไม่ติดหนัง)', 'โปรตีน', '1 ชิ้น (150g)', 150, 248, 0, 46.5, 5.4, 0, 0, 320, 'database'],
      ['f3', 'ข้าวกล้องหุงสุก', 'คาร์โบไฮเดรต', '1 ทัพพี (60g)', 60, 74, 15.4, 1.6, 0.6, 1, 0.1, 2, 'database'],
      ['f4', 'ข้าวขาวสวย', 'คาร์โบไฮเดรต', '1 ทัพพี (60g)', 60, 78, 16.9, 1.6, 0.2, 0.2, 0.1, 1, 'database'],
      ['f5', 'ไข่ต้มสุก', 'โปรตีน', '1 ฟอง (50g)', 50, 78, 0.6, 6.3, 5.3, 0, 0.6, 62, 'database'],
      ['f6', 'ส้มตำไทย', 'อาหารไทย', '1 จาน', 200, 160, 26, 4.5, 4.5, 3.2, 16, 950, 'database'],
      ['f7', 'ต้มยำกุ้งน้ำใส', 'อาหารไทย', '1 ถ้วย', 300, 145, 8.5, 18, 4.2, 1.2, 3, 1250, 'database'],
      ['f8', 'สลัดผักอกไก่ย่าง', 'สลัด', '1 ชาม', 280, 310, 16, 32, 12, 4.5, 5.5, 480, 'database'],
      ['f9', 'ข้าวผัดหมู', 'อาหารจานเดียว', '1 จาน', 320, 580, 70, 20, 23, 2, 3.5, 1050, 'database'],
      ['f10', 'ก๋วยเตี๋ยวเส้นเล็กน้ำใสลูกชิ้นหมู', 'ก๋วยเตี๋ยว', '1 ชาม', 400, 340, 48, 18, 8, 1.5, 3, 1350, 'database'],
      ['f11', 'โจ๊กหมูใส่ไข่', 'อาหารเช้า', '1 ชาม', 350, 285, 38, 17, 7, 1, 1.5, 980, 'database'],
      ['f12', 'ปลาแซลมอนย่าง', 'โปรตีน', '1 ชิ้น (150g)', 150, 312, 0, 30, 20.5, 0, 0, 90, 'database'],
      ['f13', 'กรีกโยเกิร์ตธรรมชาติ', 'ของว่าง', '1 ถ้วย (150g)', 150, 110, 6, 15, 2.5, 0, 5.5, 55, 'database'],
      ['f14', 'กล้วยหอม', 'ผลไม้', '1 ผลกลาง (120g)', 120, 105, 27, 1.3, 0.4, 3.1, 14.4, 1, 'database'],
      ['f15', 'อเมริกาโน่เย็น (ไม่หวาน)', 'เครื่องดื่ม', '1 แก้ว (350ml)', 350, 10, 1.5, 0.3, 0, 0, 0, 10, 'database'],
      ['f16', 'ชาเขียวเย็นไม่หวาน', 'เครื่องดื่ม', '1 แก้ว (350ml)', 350, 5, 1, 0, 0, 0, 0, 10, 'database'],
      ['f17', 'ชานมไข่มุก (หวานปกติ)', 'เครื่องดื่ม', '1 แก้ว (500ml)', 500, 420, 68, 4, 14, 0.5, 45, 120, 'database'],
      ['f18', 'เวย์โปรตีนไอโซเลท', 'โปรตีน', '1 สกู๊ป (30g)', 30, 115, 2, 25, 0.8, 0, 1, 65, 'database']
    ];
    foodsSheet.getRange(2, 1, seedFoods.length, seedFoods[0].length).setValues(seedFoods);
  } else {
    fixRicePortion_(foodsSheet);
  }
}

// Thai standard rice serving: 1 ทัพพี ≈ 60 g (old seed used 100 g). Only rows still on the old weight change.
function fixRicePortion_(foodsSheet) {
  const fixes = {
    f3: ['1 ทัพพี (60g)', 60, 74, 15.4, 1.6, 0.6, 1, 0.1, 2],
    f4: ['1 ทัพพี (60g)', 60, 78, 16.9, 1.6, 0.2, 0.2, 0.1, 1],
  };
  const lastRow = foodsSheet.getLastRow();
  if (lastRow < 2) return;
  const ids = foodsSheet.getRange(2, 1, lastRow - 1, 5).getValues();
  ids.forEach((row, i) => {
    const fix = fixes[row[0]];
    if (fix && Number(row[4]) === 100) {
      foodsSheet.getRange(i + 2, 4, 1, fix.length).setValues([fix]);
    }
  });
}

function sheetToObjects_(sheet) {
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  return data.slice(1).map((row) => {
    const obj = {};
    headers.forEach((h, i) => {
      let val = row[i];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      obj[h] = val;
    });
    return obj;
  });
}

// ==========================================
// Nutrition Calculations (Mifflin-St Jeor)
// ==========================================

function calculatePlan_(p) {
  const w = Number(p.current_weight_kg);
  const h = Number(p.height_cm);
  const age = Number(p.age);
  const base = 10 * w + 6.25 * h - 5 * age;
  const bmr = Math.round((p.gender === 'male' ? base + 5 : base - 161) * 100) / 100;
  const factor = ACTIVITY_FACTORS[p.activity_level] || 1.55;
  const tdee = Math.round(bmr * factor * 100) / 100;

  const deficit =
    p.deficit_preset === 'custom'
      ? Math.max(0, Math.round(Number(p.daily_deficit_kcal || 500)))
      : DEFICIT_PRESETS[p.deficit_preset] || 500;

  const targetCalories = Math.max(0, Math.round(tdee - deficit));
  const estimatedWeeklyLossKg = Math.round(((deficit * 7) / 7700) * 100) / 100;

  let carbPct = Number(p.carb_pct);
  let proteinPct = Number(p.protein_pct);
  let fatPct = Number(p.fat_pct);
  if (p.macro_preset !== 'custom' && MACRO_PRESETS[p.macro_preset]) {
    carbPct = MACRO_PRESETS[p.macro_preset].carbPct;
    proteinPct = MACRO_PRESETS[p.macro_preset].proteinPct;
    fatPct = MACRO_PRESETS[p.macro_preset].fatPct;
  }

  const carbsG = Math.round(((targetCalories * carbPct) / 100) / 4);
  const proteinG = Math.round(((targetCalories * proteinPct) / 100) / 4);
  const fatG = Math.round(((targetCalories * fatPct) / 100) / 9);
  const proteinPerKg = w > 0 ? Math.round((proteinG / w) * 100) / 100 : 0;

  const warnings = [];
  const minSafe = p.gender === 'female' ? 1200 : 1500;
  if (targetCalories < minSafe) {
    warnings.push('เป้าหมายแคลอรี่ (' + targetCalories + ' kcal) ต่ำกว่าเกณฑ์ปลอดภัยขั้นต่ำ (' + minSafe + ' kcal)');
  }
  if (targetCalories < bmr) {
    warnings.push('เป้าหมายแคลอรี่ต่ำกว่าค่า BMR (' + Math.round(bmr) + ' kcal) ไม่แนะนำโดยไม่มีแพทย์ดูแล');
  }
  if (deficit > 1000 || estimatedWeeklyLossKg > 1.0) {
    warnings.push('การขาดดุล ' + deficit + ' kcal/วัน สูงเกินไป แนะนำให้ลดไม่เกิน 0.5–1.0 kg/สัปดาห์');
  }
  if (proteinPerKg < 1.2 && Number(p.target_weight_kg) < w) {
    warnings.push('โปรตีน (' + proteinG + 'g) ค่อนข้างต่ำสำหรับการลดน้ำหนัก แนะนำ 1.4–2.0 g/kg');
  }

  const heightM = h / 100;
  const bmi = heightM > 0 ? Math.round((w / (heightM * heightM)) * 10) / 10 : 0;
  let bmiCategory = 'ปกติ (สมส่วน)';
  if (bmi < 18.5) bmiCategory = 'น้ำหนักน้อย / ผอม';
  else if (bmi < 23.0) bmiCategory = 'ปกติ (สมส่วน)';
  else if (bmi < 25.0) bmiCategory = 'น้ำหนักเกิน (ท้วม)';
  else if (bmi < 30.0) bmiCategory = 'อ้วนระดับ 1';
  else bmiCategory = 'อ้วนระดับ 2';

  return {
    bmr,
    activityFactor: factor,
    tdee,
    dailyDeficitKcal: deficit,
    targetCalories,
    estimatedWeeklyLossKg,
    macros: { carbPct, proteinPct, fatPct, carbsG, proteinG, fatG, proteinPerKg },
    bmi: { bmi, category: bmiCategory },
    warnings,
    disclaimer: 'หมายเหตุ: ค่า BMR, TDEE และเป้าหมายแคลอรี่เป็นเพียงค่าประมาณเบื้องต้นจากสูตร Mifflin-St Jeor',
  };
}

// ==========================================
// Public API Functions (called from google.script.run)
// ==========================================

function getProfile() {
  initDatabase_();
  const ss = getSpreadsheet_();
  const rows = sheetToObjects_(ss.getSheetByName('Profile'));
  const profile = rows[0] || {
    gender: 'male',
    age: 28,
    height_cm: 172,
    current_weight_kg: 75,
    target_weight_kg: 68,
    activity_level: 'moderately_active',
    work_type: 'นั่งทำงานเป็นหลัก',
    exercise_days: 3,
    exercise_type: 'เดินเร็ว / เวทเทรนนิ่ง',
    deficit_preset: 'moderate',
    daily_deficit_kcal: 500,
    macro_preset: 'balanced',
    carb_pct: 40,
    protein_pct: 30,
    fat_pct: 30,
    dietary_restrictions: '',
    health_goals: 'ลดไขมันอย่างปลอดภัย',
  };
  return { profile, calculation: calculatePlan_(profile) };
}

function saveProfile(p) {
  if (Number(p.carb_pct) + Number(p.protein_pct) + Number(p.fat_pct) !== 100) {
    throw new Error('สัดส่วนคาร์บ + โปรตีน + ไขมัน ต้องรวมกันได้ 100%');
  }
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('Profile');
  if (sheet.getLastRow() > 1) {
    sheet.deleteRows(2, sheet.getLastRow() - 1);
  }
  sheet.appendRow([
    p.gender, Number(p.age), Number(p.height_cm), Number(p.current_weight_kg), Number(p.target_weight_kg),
    p.activity_level, p.work_type || '', Number(p.exercise_days || 0), p.exercise_type || '',
    p.deficit_preset, Number(p.daily_deficit_kcal || 500), p.macro_preset,
    Number(p.carb_pct), Number(p.protein_pct), Number(p.fat_pct),
    p.dietary_restrictions || '', p.health_goals || '', new Date().toISOString()
  ]);
  return { profile: p, calculation: calculatePlan_(p) };
}

function getDiary(dateStr) {
  initDatabase_();
  const ss = getSpreadsheet_();
  const { calculation } = getProfile();
  const allLogs = sheetToObjects_(ss.getSheetByName('FoodLogs'));
  const logs = allLogs.filter((l) => l.log_date === dateStr);

  const totals = logs.reduce(
    (acc, r) => ({
      calories: acc.calories + Number(r.calories || 0),
      carbsG: acc.carbsG + Number(r.carbs_g || 0),
      proteinG: acc.proteinG + Number(r.protein_g || 0),
      fatG: acc.fatG + Number(r.fat_g || 0),
      fiberG: acc.fiberG + Number(r.fiber_g || 0),
      sugarG: acc.sugarG + Number(r.sugar_g || 0),
      sodiumMg: acc.sodiumMg + Number(r.sodium_mg || 0),
    }),
    { calories: 0, carbsG: 0, proteinG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0 }
  );

  const metricsRows = sheetToObjects_(ss.getSheetByName('DailyMetrics'));
  const m = metricsRows.find((r) => r.log_date === dateStr) || { water_ml: 0, activity_calories_burned: 0 };

  // Quality score
  let score = totals.calories === 0 ? 0 : 100;
  const alerts = [];
  if (totals.calories > 0) {
    if (totals.calories > calculation.targetCalories * 1.1) {
      score -= 25;
      alerts.push({ type: 'warning', message: 'พลังงานเกินเป้าหมาย (+' + Math.round(totals.calories - calculation.targetCalories) + ' kcal)' });
    } else if (totals.calories < calculation.targetCalories * 0.7) {
      score -= 15;
      alerts.push({ type: 'info', message: 'พลังงานยังน้อยกว่าเป้าหมายมาก' });
    } else {
      alerts.push({ type: 'success', message: 'พลังงานรวมอยู่ในช่วงเป้าหมาย' });
    }
    if (totals.proteinG < calculation.macros.proteinG * 0.75) {
      score -= 20;
      alerts.push({ type: 'warning', message: 'โปรตีนยังขาดอีก ' + Math.round(calculation.macros.proteinG - totals.proteinG) + ' g' });
    }
    if (totals.fiberG < 20) {
      score -= 10;
      alerts.push({ type: 'info', message: 'ใยอาหารค่อนข้างน้อย (' + Math.round(totals.fiberG) + ' g)' });
    }
    if (totals.sugarG > 36) {
      score -= 15;
      alerts.push({ type: 'warning', message: 'น้ำตาลสูง (' + Math.round(totals.sugarG) + ' g)' });
    }
    if (totals.sodiumMg > 2300) {
      score -= 15;
      alerts.push({ type: 'warning', message: 'โซเดียมเกิน 2,300 mg (' + Math.round(totals.sodiumMg) + ' mg)' });
    }
  } else {
    alerts.push({ type: 'info', message: 'ยังไม่มีการบันทึกอาหารสำหรับวันนี้' });
  }

  return {
    date: dateStr,
    logs,
    totals: {
      calories: Math.round(totals.calories),
      carbsG: Math.round(totals.carbsG * 10) / 10,
      proteinG: Math.round(totals.proteinG * 10) / 10,
      fatG: Math.round(totals.fatG * 10) / 10,
      fiberG: Math.round(totals.fiberG * 10) / 10,
      sugarG: Math.round(totals.sugarG * 10) / 10,
      sodiumMg: Math.round(totals.sodiumMg),
    },
    metrics: {
      waterMl: Number(m.water_ml || 0),
      activityCaloriesBurned: Number(m.activity_calories_burned || 0),
    },
    targets: {
      tdee: Math.round(calculation.tdee),
      targetCalories: calculation.targetCalories,
      carbsG: calculation.macros.carbsG,
      proteinG: calculation.macros.proteinG,
      fatG: calculation.macros.fatG,
    },
    actualDeficit: Math.round(calculation.tdee - totals.calories),
    quality: { balanceScore: Math.max(0, score), alerts },
  };
}

function searchFoods(query) {
  const ss = getSpreadsheet_();
  const foods = sheetToObjects_(ss.getSheetByName('Foods'));
  const q = (query || '').trim().toLowerCase();
  if (!q) return foods.slice(0, 40);
  return foods.filter(
    (f) => String(f.name).toLowerCase().includes(q) || String(f.category).toLowerCase().includes(q)
  );
}

function addFoodLog(entry) {
  const ss = getSpreadsheet_();
  const id = Utilities.getUuid();
  ss.getSheetByName('FoodLogs').appendRow([
    id, entry.logDate, entry.mealType, entry.foodName, entry.portionSize || '1 หน่วยบริโภค',
    Number(entry.servings || 1), Number(entry.weightG || 100),
    Number(entry.calories || 0), Number(entry.carbsG || 0), Number(entry.proteinG || 0), Number(entry.fatG || 0),
    Number(entry.fiberG || 0), Number(entry.sugarG || 0), Number(entry.sodiumMg || 0),
    entry.dataSource || 'user', entry.confidenceLevel || 'high', new Date().toISOString()
  ]);
  return { id };
}

function deleteFoodLog(id) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('FoodLogs');
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === id) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

function copyDiaryFromDate(fromDate, toDate) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('FoodLogs');
  const logs = sheetToObjects_(sheet).filter((l) => l.log_date === fromDate);
  if (logs.length === 0) throw new Error('ไม่พบรายการอาหารในวันที่ ' + fromDate);
  logs.forEach((l) => {
    sheet.appendRow([
      Utilities.getUuid(), toDate, l.meal_type, l.food_name, l.portion_size,
      l.servings, l.weight_g, l.calories, l.carbs_g, l.protein_g, l.fat_g,
      l.fiber_g, l.sugar_g, l.sodium_mg, l.data_source, l.confidence_level, new Date().toISOString()
    ]);
  });
  return { copiedCount: logs.length };
}

function saveDailyMetrics(logDate, waterMl, activityCaloriesBurned) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('DailyMetrics');
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    let d = data[i][0];
    if (d instanceof Date) d = Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    if (d === logDate) {
      const nextW = waterMl !== null && waterMl !== undefined ? waterMl : data[i][1];
      const nextA = activityCaloriesBurned !== null && activityCaloriesBurned !== undefined ? activityCaloriesBurned : data[i][2];
      sheet.getRange(i + 1, 2, 1, 2).setValues([[nextW, nextA]]);
      return { waterMl: nextW, activityCaloriesBurned: nextA };
    }
  }
  const w = waterMl || 0;
  const a = activityCaloriesBurned || 0;
  sheet.appendRow([logDate, w, a]);
  return { waterMl: w, activityCaloriesBurned: a };
}

function getFavorites() {
  return sheetToObjects_(getSpreadsheet_().getSheetByName('Favorites'));
}

function addFavorite(item) {
  const ss = getSpreadsheet_();
  ss.getSheetByName('Favorites').appendRow([
    Utilities.getUuid(), item.food_name, item.portion_size, item.weight_g,
    item.calories, item.carbs_g, item.protein_g, item.fat_g,
    item.fiber_g || 0, item.sugar_g || 0, item.sodium_mg || 0, item.data_source || 'user'
  ]);
  return true;
}

// ==========================================
// Weight Tracking & Trend Analysis
// ==========================================

function getWeightData() {
  const ss = getSpreadsheet_();
  const logs = sheetToObjects_(ss.getSheetByName('WeightLogs')).sort((a, b) =>
    String(a.log_date).localeCompare(String(b.log_date))
  );
  const { profile, calculation } = getProfile();

  const series = logs.map((pt, idx) => {
    const ptTime = new Date(pt.log_date).getTime();
    const win = logs.filter((other, j) => {
      if (j > idx) return false;
      const diff = (ptTime - new Date(other.log_date).getTime()) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff < 7;
    });
    const avg = win.reduce((s, x) => s + Number(x.weight_kg), 0) / (win.length || 1);
    return { logDate: pt.log_date, weightKg: Number(pt.weight_kg), movingAvg7d: Math.round(avg * 100) / 100 };
  });

  return {
    logs,
    series,
    latestWeight: series.length ? series[series.length - 1].weightKg : null,
    latest7dAvg: series.length ? series[series.length - 1].movingAvg7d : null,
    targetWeightKg: Number(profile.target_weight_kg),
    bmi: calculation.bmi,
  };
}

function addWeightLog(logDate, weightKg, note) {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName('WeightLogs');
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    let d = data[i][1];
    if (d instanceof Date) d = Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    if (d === logDate) {
      sheet.getRange(i + 1, 3, 1, 2).setValues([[Number(weightKg), note || '']]);
      return true;
    }
  }
  sheet.appendRow([Utilities.getUuid(), logDate, Number(weightKg), note || '']);
  return true;
}

// ==========================================
// Reports (Weekly / Monthly)
// ==========================================

function getReport(period) {
  const days = period === 'monthly' ? 30 : 7;
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));
  const startStr = Utilities.formatDate(start, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const endStr = Utilities.formatDate(end, Session.getScriptTimeZone(), 'yyyy-MM-dd');

  const ss = getSpreadsheet_();
  const { calculation } = getProfile();
  const logs = sheetToObjects_(ss.getSheetByName('FoodLogs')).filter(
    (l) => l.log_date >= startStr && l.log_date <= endStr
  );

  const byDay = {};
  logs.forEach((l) => {
    if (!byDay[l.log_date]) byDay[l.log_date] = { date: l.log_date, calories: 0, proteinG: 0, carbsG: 0, fatG: 0 };
    byDay[l.log_date].calories += Number(l.calories || 0);
    byDay[l.log_date].proteinG += Number(l.protein_g || 0);
    byDay[l.log_date].carbsG += Number(l.carbs_g || 0);
    byDay[l.log_date].fatG += Number(l.fat_g || 0);
  });

  const dailySeries = Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date));
  const count = dailySeries.length;
  const avgCalories = count ? Math.round(dailySeries.reduce((s, d) => s + d.calories, 0) / count) : 0;
  const avgOf_ = (key) => (count ? Math.round((dailySeries.reduce((s, d) => s + d[key], 0) / count) * 10) / 10 : 0);
  const avgProteinG = avgOf_('proteinG');
  const avgCarbsG = avgOf_('carbsG');
  const avgFatG = avgOf_('fatG');

  let onTarget = 0, over = 0, under = 0;
  dailySeries.forEach((d) => {
    d.calories = Math.round(d.calories);
    if (d.calories > calculation.targetCalories * 1.1) over++;
    else if (d.calories < calculation.targetCalories * 0.85) under++;
    else onTarget++;
  });

  const weights = sheetToObjects_(ss.getSheetByName('WeightLogs'))
    .filter((w) => w.log_date >= startStr && w.log_date <= endStr)
    .sort((a, b) => String(a.log_date).localeCompare(String(b.log_date)));
  const startWeight = weights.length ? Number(weights[0].weight_kg) : null;
  const latestWeight = weights.length ? Number(weights[weights.length - 1].weight_kg) : null;

  const consistencyPct = Math.round((count / days) * 100);
  const strengths = [];
  const improvements = [];
  if (consistencyPct >= 70) {
    strengths.push('บันทึกอาหารสม่ำเสมอ ' + count + ' จาก ' + days + ' วัน (' + consistencyPct + '%)');
  } else {
    improvements.push('บันทึกอาหารเพียง ' + count + ' จาก ' + days + ' วัน ควรบันทึกให้ต่อเนื่องมากขึ้นเพื่อความแม่นยำ');
  }
  if (count > 0 && onTarget >= Math.ceil(count * 0.6)) {
    strengths.push('คุมพลังงานอยู่ในเป้าหมายได้ดี (' + onTarget + ' วัน)');
  } else if (over > 0) {
    improvements.push('มีวันที่พลังงานเกินเป้าหมาย ' + over + ' วัน ลองวางแผนมื้อล่วงหน้า');
  }
  if (avgProteinG >= 80) {
    strengths.push('ได้รับโปรตีนเฉลี่ย ' + avgProteinG + ' g/วัน ช่วยรักษามวลกล้ามเนื้อ');
  } else if (count > 0) {
    improvements.push('โปรตีนเฉลี่ย ' + avgProteinG + ' g/วัน ยังค่อนข้างน้อย ควรเพิ่มอกไก่ ไข่ ปลา หรือเต้าหู้');
  }

  return {
    period,
    startDate: startStr,
    endDate: endStr,
    daysTotal: days,
    daysLogged: count,
    consistencyPct,
    targetCalories: calculation.targetCalories,
    tdee: Math.round(calculation.tdee),
    avgCalories,
    avgProteinG,
    avgCarbsG,
    avgFatG,
    estimatedDailyDeficit: count ? Math.round(calculation.tdee - avgCalories) : 0,
    adherence: { onTarget, over, under },
    weight: { startWeight, latestWeight },
    dailySeries,
    strengths,
    improvements,
  };
}

// ==========================================
// Google Gemini Settings & AI Integration
// ==========================================

function fetchAvailableModels_(apiKey) {
  if (!apiKey) return ['gemini-2.5-flash', 'gemini-2.0-flash'];
  try {
    const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      method: 'get',
      headers: { 'x-goog-api-key': apiKey },
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() !== 200) return ['gemini-2.5-flash', 'gemini-2.0-flash'];
    const data = JSON.parse(res.getContentText());
    const models = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).indexOf('generateContent') !== -1)
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) =>
        name.indexOf('gemini') !== -1 &&
        name !== 'gemini-2.5-pro' &&
        name.indexOf('gemini-1.') === -1 &&
        name.indexOf('embedding') === -1
      );
    return models.length ? models : ['gemini-2.5-flash', 'gemini-2.0-flash'];
  } catch (e) {
    return ['gemini-2.5-flash', 'gemini-2.0-flash'];
  }
}

function getAiSettings() {
  const props = PropertiesService.getUserProperties();
  const key = props.getProperty('GEMINI_API_KEY') || '';
  const availableModels = fetchAvailableModels_(key);
  let model = props.getProperty('GEMINI_MODEL') || '';
  if (!model || model === 'gemini-2.5-pro' || availableModels.indexOf(model) === -1) {
    model = availableModels.find((m) => m.indexOf('flash') !== -1) || availableModels[0] || 'gemini-2.5-flash';
    if (key) props.setProperty('GEMINI_MODEL', model);
  }
  const masked = key.length >= 8 ? key.slice(0, 4) + '...' + key.slice(-4) : null;
  return { hasKey: Boolean(key), maskedKey: masked, model, availableModels };
}

function saveAiSettings(apiKey, model) {
  const props = PropertiesService.getUserProperties();
  if (apiKey && apiKey.trim()) props.setProperty('GEMINI_API_KEY', apiKey.trim());
  const effectiveKey = props.getProperty('GEMINI_API_KEY') || '';
  const availableModels = fetchAvailableModels_(effectiveKey);
  if (model && model.trim() && model.trim() !== 'gemini-2.5-pro' && availableModels.indexOf(model.trim()) !== -1) {
    props.setProperty('GEMINI_MODEL', model.trim());
  } else {
    const autoModel = availableModels.find((m) => m.indexOf('flash') !== -1) || availableModels[0];
    if (autoModel) props.setProperty('GEMINI_MODEL', autoModel);
  }
  return getAiSettings();
}

function callGemini_(parts, isJson, temperature) {
  const props = PropertiesService.getUserProperties();
  const apiKey = props.getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('ยังไม่ได้ตั้งค่า Google Gemini API Key กรุณาไปที่หน้าตั้งค่า');

  const savedModel = props.getProperty('GEMINI_MODEL') || '';
  const liveModels = fetchAvailableModels_(apiKey);
  const candidates = [];
  if (savedModel && savedModel.indexOf('gemini-2.') === -1 && savedModel.indexOf('gemini-1.') === -1) {
    candidates.push(savedModel);
  }
  liveModels.forEach((m) => {
    if (candidates.indexOf(m) === -1) candidates.push(m);
  });
  ['gemini-flash-latest', 'gemini-pro-latest'].forEach((m) => {
    if (candidates.indexOf(m) === -1) candidates.push(m);
  });

  if (candidates.length === 0) {
    throw new Error('ไม่พบโมเดล Gemini ที่ใช้งานได้สำหรับ API Key นี้');
  }

  const payload = {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: temperature != null ? temperature : 0.3 },
  };
  if (isJson) payload.generationConfig.responseMimeType = 'application/json';

  let lastErr = '';
  for (let i = 0; i < Math.min(candidates.length, 10); i++) {
    const m = candidates[i];
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent';
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': apiKey },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const code = res.getResponseCode();
    if (code === 200) {
      if (m !== savedModel) props.setProperty('GEMINI_MODEL', m);
      const data = JSON.parse(res.getContentText());
      return data.candidates[0].content.parts[0].text;
    }
    lastErr = '[' + m + '] HTTP ' + code + ': ' + res.getContentText().slice(0, 180);
    if (code === 401 || code === 403) break;
  }
  throw new Error(lastErr);
}

function testGeminiConnection() {
  const ans = callGemini_([{ text: 'ตอบสั้นๆ ว่า OK' }], false);
  const s = getAiSettings();
  return { ok: true, model: s.model, reply: ans };
}

function reconcileAiCalories_(item) {
  const n = (v) => { const x = parseFloat(v); return isFinite(x) && x > 0 ? x : 0; };
  const fromMacros = Math.round(n(item.carbsG) * 4 + n(item.proteinG) * 4 + n(item.fatG) * 9);
  if (fromMacros <= 0) return item;
  const cal = n(item.calories);
  if (cal <= 0 || Math.abs(cal - fromMacros) / fromMacros > 0.15) item.calories = fromMacros;
  return item;
}

function analyzeFoodTextAI(text) {
  const prompt = 'คุณคือนักกำหนดอาหารผู้เชี่ยวชาญอาหารไทย ใช้ข้อมูลตารางโภชนาการอาหารไทย (กรมอนามัย/INMUCAL) และ USDA\n' +
    'วิเคราะห์อาหารทั้งหมดในข้อความ: """' + text + '""" รวมเป็นผลลัพธ์เดียว\n' +
    'วิธีคำนวณ: 1) ใช้ปริมาณที่ผู้ใช้ระบุเสมอ (จำนวนจาน ฟอง กรัม ขนาดแก้ว) และคูณให้ถูก ' +
    '2) แยกส่วนประกอบเป็นกรัม รวมน้ำมันปรุง น้ำตาล กะทิ ซอส ' +
    '3) calories = carbsG*4 + proteinG*4 + fatG*9 ' +
    '4) ประเมินแบบอาหารร้านทั่วไปในไทย ไม่ใช่สูตรคลีน เว้นแต่ผู้ใช้ระบุ\n' +
    'ค่าอ้างอิง: ข้าวสวย 1 ทัพพี ≈ 55-60 g ≈ 80 kcal, ข้าว 1 จาน ≈ 160 g ≈ 210 kcal, น้ำมัน 1 ช้อนโต๊ะ ≈ 120 kcal, ' +
    'อาหารผัดจานเดียวใช้น้ำมัน 1-1.5 ช้อนโต๊ะ, ไข่ดาว ≈ 120-140 kcal, ไข่ต้ม ≈ 75 kcal, กะทิ 100 ml ≈ 200 kcal, ' +
    'ก๋วยเตี๋ยวน้ำ 1 ชาม ≈ 300-400 kcal, ชาไทย/กาแฟเย็นหวานปกติ 1 แก้ว ≈ 250-400 kcal\n' +
    'ตอบเป็น JSON เท่านั้น ตัวเลขไม่มีหน่วย: ' +
    '{"foodName":"","portionSize":"","estimatedWeightG":0,"ingredients":["ส่วนประกอบ น้ำหนัก g"],"carbsG":0,"proteinG":0,"fatG":0,"calories":0,"fiberG":0,"sugarG":0,"sodiumMg":0,"marginOfError":"","confidenceLevel":"medium"}';
  const raw = callGemini_([{ text: prompt }], true, 0.1);
  return reconcileAiCalories_(JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim()));
}

function analyzeFoodImageAI(base64Data, mimeType, note) {
  const prompt = 'คุณคือนักโภชนาการ วิเคราะห์อาหารจากรูปภาพ' + (note ? ' (' + note + ')' : '') +
    ' ส่งกลับเป็น JSON เท่านั้น: {"foodName":"","portionSize":"","estimatedWeightG":0,"calories":0,"carbsG":0,"proteinG":0,"fatG":0,"fiberG":0,"sugarG":0,"sodiumMg":0,"marginOfError":"","clarificationQuestion":null,"confidenceLevel":"medium"}';
  const raw = callGemini_(
    [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64Data } }],
    true
  );
  return JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim());
}

function askNutritionAI(question, dateStr) {
  const profileData = getProfile();
  const diary = getDiary(dateStr);
  const weight = getWeightData();
  const prompt = 'คุณคือ AI Nutrition Assistant ตอบภาษาไทยอย่างปลอดภัยโดยอิงข้อมูลจริงของผู้ใช้เท่านั้น ห้ามสร้างข้อมูลเท็จ:\n' +
    'โปรไฟล์และเป้าหมาย: ' + JSON.stringify(profileData) + '\n' +
    'สรุปอาหารวันนี้: ' + JSON.stringify(diary) + '\n' +
    'ข้อมูลน้ำหนัก: ' + JSON.stringify({ latestWeight: weight.latestWeight, latest7dAvg: weight.latest7dAvg }) + '\n\n' +
    'คำถาม: ' + question;
  return callGemini_([{ text: prompt }], false);
}
