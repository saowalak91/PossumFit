# คู่มือ Deploy PossumFit ขึ้น Cloud (Vercel + Render + Neon) — ฟรีและเร็ว

ชุดนี้ใช้สถาปัตยกรรมแบบแยกส่วน (React + Node.js + PostgreSQL) ทำให้โหลดหน้าเว็บและบันทึกข้อมูลเร็วระดับเสี้ยววินาที (เร็วกว่า Google Apps Script หลายสิบเท่า)

---

## ขั้นตอนที่ 1: สร้างฐานข้อมูล PostgreSQL ฟรีบน Neon
1. สมัครและล็อกอินที่ [https://neon.tech](https://neon.tech)
2. กด **Create a project** -> ตั้งชื่อ `possumfit` -> เลือก Region ใกล้ไทย (เช่น Singapore `aws-ap-southeast-1`)
3. คัดลอก **Connection string (`DATABASE_URL`)** เก็บไว้ (หน้าตาประมาณ `postgresql://neondb_owner:...@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`)
   - *(หมายเหตุ: ไม่ต้องรัน SQL เอง เพราะ Backend จะรัน Migration สร้างตารางและ Seed อาหารให้อัตโนมัติตอนเปิดเครื่องครั้งแรก!)*

---

## ขั้นตอนที่ 2: Deploy Backend บน Render
1. อัปโหลดโฟลเดอร์โปรเจกต์ `PossumFit` ขึ้น GitHub Repository ของคุณ
2. สมัคร/ล็อกอินที่ [https://render.com](https://render.com) -> กด **New +** -> **Web Service** -> เลือก Repo `PossumFit`
3. ตั้งค่าดังนี้:
   - **Root Directory**: `backend`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`
4. เพิ่ม **Environment Variables**:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = *(วาง Connection string จาก Neon)*
   - `JWT_SECRET` = *(ตั้งรหัสยาวๆ 32 ตัวอักษรขึ้นไป)*
   - `ENCRYPTION_SECRET` = *(ตั้งรหัสยาวๆ 32 ตัวอักษรขึ้นไป สำหรับเข้ารหัส Gemini API Key)*
   - `CORS_ORIGIN` = `http://localhost:5173` *(เดี๋ยวกลับมาแก้เป็น URL ของ Vercel ในขั้นตอนที่ 4)*
5. กด **Create Web Service** รอจนขึ้นสถานะ `Live` และทดสอบเปิด `https://<your-render-url>.onrender.com/api/health` ต้องขึ้น `{"status":"ok"}`

---

## ขั้นตอนที่ 3: Deploy Frontend บน Vercel
1. สมัคร/ล็อกอินที่ [https://vercel.com](https://vercel.com) -> กด **Add New...** -> **Project** -> เลือก Repo `PossumFit`
2. ตั้งค่าดังนี้:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
3. เพิ่ม **Environment Variable**:
   - `VITE_API_URL` = `https://<your-render-url>.onrender.com/api` *(อย่าลืม `/api` ต่อท้าย)*
4. กด **Deploy** จะได้ลิงก์เว็บแอปของตัวเอง เช่น `https://possumfit-xxx.vercel.app`

---

## ขั้นตอนที่ 4: เชื่อม CORS และเริ่มใช้งาน
1. กลับไปที่ **Render** -> เมนู **Environment** -> แก้ไข `CORS_ORIGIN` เป็น URL ของ Vercel ที่ได้มา (เช่น `https://possumfit-xxx.vercel.app`) แล้วกด Save Changes
2. เปิดเว็บ Vercel ของคุณ:
   - กด **สมัครสมาชิก** เพื่อสร้างบัญชีใหม่
   - ไปที่เมนู **ตั้งค่า** เพื่อใส่ Google Gemini API Key ของคุณ (ระบบจะเข้ารหัส AES-256-GCM เก็บใน PostgreSQL ให้อย่างปลอดภัย)
