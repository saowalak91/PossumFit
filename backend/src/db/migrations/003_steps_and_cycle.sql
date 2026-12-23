-- Migration 003: daily step count and menstrual cycle tracking.
-- Every migration reruns on start, so all statements are idempotent.

ALTER TABLE daily_metrics ADD COLUMN IF NOT EXISTS steps INT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS period_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE,
    flow VARCHAR(10) NOT NULL DEFAULT 'medium' CHECK (flow IN ('light', 'medium', 'heavy')),
    symptoms TEXT[] NOT NULL DEFAULT '{}',
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, start_date),
    CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_period_logs_user_start ON period_logs (user_id, start_date DESC);
