-- Migration 004: workout log. Daily activity calories are the sum of a day's workouts.
-- Every migration reruns on start, so all statements are idempotent.

CREATE TABLE IF NOT EXISTS exercise_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    log_date DATE NOT NULL,
    activity_type VARCHAR(20) NOT NULL,
    duration_min INT NOT NULL CHECK (duration_min > 0 AND duration_min <= 1440),
    distance_km NUMERIC(6,2) CHECK (distance_km IS NULL OR (distance_km >= 0 AND distance_km <= 500)),
    avg_hr INT CHECK (avg_hr IS NULL OR (avg_hr >= 30 AND avg_hr <= 250)),
    max_hr INT CHECK (max_hr IS NULL OR (max_hr >= 30 AND max_hr <= 250)),
    active_kcal INT NOT NULL CHECK (active_kcal >= 0 AND active_kcal <= 10000),
    kcal_source VARCHAR(12) NOT NULL DEFAULT 'device' CHECK (kcal_source IN ('device', 'heart_rate', 'met')),
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exercise_logs_user_date ON exercise_logs (user_id, log_date);
