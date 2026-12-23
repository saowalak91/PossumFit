-- 002: Thai standard rice serving (1 ทัพพี ≈ 55-60 g ≈ 80 kcal, กรมอนามัย).
-- The original seed used 100 g per ทัพพี. Idempotent: only rows still on the old values change.
-- Past food_logs keep the values they were logged with.

UPDATE foods
SET default_portion_size = '1 ทัพพี (60g)', default_weight_g = 60,
    calories = 78, carbs_g = 16.9, protein_g = 1.6, fat_g = 0.2,
    fiber_g = 0.2, sugar_g = 0.1, sodium_mg = 1
WHERE is_public = TRUE AND name = 'ข้าวขาวสวย' AND default_weight_g = 100;

UPDATE foods
SET default_portion_size = '1 ทัพพี (60g)', default_weight_g = 60,
    calories = 74, carbs_g = 15.4, protein_g = 1.6, fat_g = 0.6,
    fiber_g = 1.0, sugar_g = 0.1, sodium_mg = 2
WHERE is_public = TRUE AND name = 'ข้าวกล้องหุงสุก' AND default_weight_g = 100;
