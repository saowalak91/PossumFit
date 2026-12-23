# PossumFit — Personal Nutrition & Calorie Deficit Tracking System

ระบบ Web Application สำหรับคำนวณ BMR/TDEE (สูตร Mifflin-St Jeor), กำหนดเป้าหมาย Calorie Deficit อย่างปลอดภัย, ติดตามแคลอรี่และสารอาหาร (Carbs, Protein, Fat, Fiber, Sugar, Sodium, น้ำดื่ม), ติดตามน้ำหนักแบบ Trend Analysis และวิเคราะห์อาหารด้วย **Google Gemini API** (ข้อความ, รูปภาพ, และ AI Nutrition Assistant)

## โครงสร้างโปรเจกต์

- `backend/` — Node.js + Express + TypeScript + PostgreSQL + JWT + AES-256-GCM + Google Gemini API
- `frontend/` — React + TypeScript + Vite + Tailwind CSS + Chart.js
- `docs/` — [ARCHITECTURE.md](docs/ARCHITECTURE.md) (System Architecture & ER Diagram) และ [API_SPEC.md](docs/API_SPEC.md)
- `docker-compose.yml` — รัน PostgreSQL 16 + Backend + Frontend (Nginx)

## การติดตั้งและใช้งาน (Local Development)

### 1. เตรียมฐานข้อมูล PostgreSQL
สร้างฐานข้อมูลชื่อ `possumfit` (หรือใช้ Docker เฉพาะ Postgres):
```bash
docker compose up -d postgres
```

### 2. ตั้งค่า Backend
```bash
cd backend
cp .env.example .env
# แก้ไข DATABASE_URL, JWT_SECRET, ENCRYPTION_SECRET ตามต้องการ
npm install
npm run migrate
npm run seed
npm run dev
```
Backend จะทำงานที่ `http://localhost:4000`

### 3. ตั้งค่า Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend จะทำงานที่ `http://localhost:5173`

### 4. รันทั้งหมดด้วย Docker Compose
สร้างไฟล์ `.env` ที่ root ของโปรเจกต์ (ข้างๆ `docker-compose.yml`) เพื่อกำหนด secret — Backend จะไม่ยอมสตาร์ทในโหมด production หากใช้ค่าตัวอย่าง:
```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env
echo "ENCRYPTION_SECRET=$(openssl rand -hex 32)" >> .env
docker compose up --build
```
> ห้ามเปลี่ยน `ENCRYPTION_SECRET` หลังมีผู้ใช้บันทึก Gemini API Key แล้ว มิฉะนั้นจะถอดรหัส Key เดิมไม่ได้
เข้าใช้งานได้ที่ `http://localhost:8080`

## การทดสอบ (Unit Tests)
```bash
cd backend
npm test
```

## ความปลอดภัย (Security)
- API Key ของ Google Gemini จะถูกเข้ารหัสด้วย **AES-256-GCM** ในฐานข้อมูล และไม่ส่งกลับไปที่ Frontend แบบ Plaintext
- คำขอทั้งหมดไปยัง Google Gemini ถูกส่งผ่าน Backend เท่านั้น พร้อม Rate Limit และจำกัดขนาดรูปภาพไม่เกิน 10 MB (JPEG, PNG, WebP, HEIC)
- ใช้ Parameterized SQL Queries ป้องกัน SQL Injection และแยกข้อมูลผู้ใช้ด้วย JWT (`user_id`)
