# PossumFit REST API Specification

Base URL: `/api`  
Authentication: `Authorization: Bearer <JWT_TOKEN>` (required on all endpoints except `/health`, `/auth/register`, `/auth/login`).

## Health
- `GET /api/health` — Returns `{ status: "ok", service: "possumfit-backend" }`

## Authentication
- `POST /api/auth/register` — Body: `{ email, password, displayName }` -> `201 { token, user }`
- `POST /api/auth/login` — Body: `{ email, password }` -> `200 { token, user }`
- `GET /api/auth/me` — Returns current authenticated user profile summary.
- `PUT /api/auth/account` — Body: `{ displayName, email, currentPassword? }` (`currentPassword` required when the email changes) -> `200 { token, user, message }`; a fresh token is returned because the JWT carries the email. `401` wrong password, `409` email taken.
- `PUT /api/auth/password` — Body: `{ currentPassword, newPassword }` (min 6 chars) -> `200 { message }`; `401` wrong current password.

## Profile & TDEE
- `GET /api/profile` — Returns `{ profile, calculation, bmi }`
- `PUT /api/profile` — Updates personal profile, validates macro sum = 100%, recalculates BMR (Mifflin-St Jeor), TDEE, Target Calories, Macros, and safety warnings.

## Foods & Favorites
- `GET /api/foods?q=<query>` — Search public database + user's custom foods.
- `POST /api/foods` — Create a custom food item (`data_source = "user"`).
- `GET /api/foods/favorites` — List user's favorite foods.
- `POST /api/foods/favorites` — Save a food item to favorites.
- `DELETE /api/foods/favorites/:id` — Remove favorite.

## Food Diary & Daily Metrics
- `GET /api/diary?date=YYYY-MM-DD` — Returns logs, macro totals, water & activity metrics, targets, actual deficit, and daily balance score/alerts.
- `POST /api/diary` — Log a meal item (`breakfast | lunch | dinner | snack | beverage`) with `dataSource` (`database | user | ai`) and `confidenceLevel` (`high | medium | low`).
- `PUT /api/diary/:id` — Update a food log entry.
- `DELETE /api/diary/:id` — Delete a food log entry.
- `POST /api/diary/copy` — Body: `{ fromDate, toDate }` — Copy all food logs from another date.
- `PUT /api/diary/daily-metrics` — Body: `{ logDate, waterMl?, activityCaloriesBurned?, steps? }` (`GET /api/diary` returns `metrics.steps`)

## Weight Tracking
- `GET /api/weight` — Returns weight logs, 7-day rolling average series, weekly rate trend, BMI, and TDEE delta.
- `POST /api/weight` — Upsert weight log for a date (`{ logDate, weightKg, note? }`) and sync latest weight to profile.
- `DELETE /api/weight/:id` — Delete a weight log.

## Exercise Log
- `GET /api/exercise?date=YYYY-MM-DD` — `{ exercises[], totals: { activeKcal, durationMin }, activityTypes[] }`; each exercise includes `activity_label` and `hr_zone` (from avg HR and age).
- `POST /api/exercise` — Body: `{ logDate, activityType, durationMin, distanceKm?, avgHr?, maxHr?, activeKcal?, note? }`. Without `activeKcal` the server estimates it from heart rate (Keytel, minus resting energy) or MET; `kcal_source` = `device | heart_rate | met`.
- `PUT /api/exercise/:id` — same body. `DELETE /api/exercise/:id`.
- Every change sets `daily_metrics.activity_calories_burned` for that date to the sum of its workouts.

## Menstrual Cycle
- `GET /api/cycle?today=YYYY-MM-DD` — `{ periods[], prediction }`; prediction has avg cycle/period length, current cycle day, next period, ovulation and fertile window, late/irregular flags.
- `POST /api/cycle` — Body: `{ startDate, endDate?, flow: light|medium|heavy, symptoms[], note? }`
- `PUT /api/cycle/:id` — same body. `DELETE /api/cycle/:id`.

## Reports
- `GET /api/reports?period=weekly|monthly&endDate=YYYY-MM-DD` — `endDate` is the client's local date. Returns `headline`, `targets`, `averages`, `adherence`, `activity` (steps, exercise, water), `energy` (daily balance, projected kg/month), `weight`, `grades` (eating / protein / movement: good|ok|poor|none), `strengths`, `improvements`, and `days[]` with one entry per date (food, steps, exercise, status).

## Google Gemini AI Integration (Rate Limited)
- `POST /api/ai/analyze-text` — Body: `{ text }` -> Structured Thai food nutrition estimate with margin of error & assumptions.
- `POST /api/ai/analyze-image` — `multipart/form-data` (`image` = before-eating photo, optional `after` = leftovers photo, each max 10MB JPEG/PNG/WebP/HEIC, optional `note`) -> `{ items[], totals, summary, hasAfterPhoto, uncertainty, clarificationQuestion, calorieRange }`; each item holds the eaten amount plus `servedCalories`, `servedWeightG`, `eatenPercent`.
- `POST /api/ai/chat` — Body: `{ question, date? }` -> AI Nutrition Assistant grounded in real user DB data.
- `GET /api/ai/history` — Recent AI chat history.

## Settings
- `GET /api/settings/ai` — Returns `{ hasUserKey, hasSystemKey, maskedKey, model, availableModels }` (never returns raw key).
- `PUT /api/settings/ai` — Encrypts and saves user Gemini API key (AES-256-GCM) and/or model.
- `DELETE /api/settings/ai` — Removes user's stored Gemini API key.
