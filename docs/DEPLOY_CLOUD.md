# คู่มือ Deploy PossumFit ขึ้น Cloud (Vercel + Neon) — ฟรี

ระบบแบ่งเป็น 3 ส่วน ทุกส่วนใช้แผนฟรีได้:

| ส่วน | ที่ไหน | โฟลเดอร์ |
|---|---|---|
| หน้าบ้าน (React + Vite) | Vercel โปรเจกต์ที่ 1 | `frontend` |
| หลังบ้าน (Node.js + Express) | Vercel โปรเจกต์ที่ 2 (รันเป็น Serverless Function) | `backend` |
| ฐานข้อมูล PostgreSQL | Neon | — |

หลังบ้านบน Vercel ไม่หลับเหมือนเซิร์ฟเวอร์ฟรีทั่วไป จึงไม่ต้องรอ 30–60 วินาทีตอนเปิดครั้งแรก

---

## ขั้นตอนที่ 1: สร้างฐานข้อมูลบน Neon
1. สมัครและล็อกอินที่ [https://neon.tech](https://neon.tech)
2. กด **Create a project** → ตั้งชื่อ `possumfit` → เลือก Region ใกล้ไทย (เช่น Singapore `aws-ap-southeast-1`)
3. สร้างฐานข้อมูลชื่อ `possumfit` (หรือใช้ฐานที่ Neon สร้างให้ก็ได้ แต่ต้องใช้ชื่อเดียวกันทุกที่)
4. กด **Connect** → เลือกฐานข้อมูลที่ใช้ → เปิด **Connection pooling** → เลือกรูปแบบ **Connection string** แล้วคัดลอกเก็บไว้
   - หน้าตาประมาณ `postgresql://neondb_owner:...@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/possumfit?sslmode=require`
   - host ต้องมี `-pooler` และท้าย URL ต้องเป็นชื่อฐานที่ใช้จริง (ระวังสับสนกับ `/neondb` ที่ Neon สร้างให้ตั้งต้น)
   - ไม่ต้องรัน SQL เอง: ตอน deploy หลังบ้าน ระบบจะสร้างตารางและใส่ข้อมูลอาหารตั้งต้นให้อัตโนมัติ

---

## ขั้นตอนที่ 2: Deploy หลังบ้านบน Vercel
1. ล็อกอินที่ [https://vercel.com](https://vercel.com) ด้วย GitHub → **Add New…** → **Project** → เลือก Repo `PossumFit`
2. ตั้งค่า:
   - **Project Name**: ตัวพิมพ์เล็กเท่านั้น เช่น `possum-fit-api`
   - **Root Directory**: `backend`
   - **Framework Preset**: `Express` (ปกติตรวจเจอเอง; คำสั่ง build อยู่ใน `backend/vercel.json` แล้ว)
3. เพิ่ม **Environment Variables** โดยติ๊กเฉพาะ **Production**
   (ตอน build ของ Production ระบบจะรัน migration กับฐานข้อมูลจริง จึงไม่ควรให้ Preview เห็นค่าเหล่านี้):

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | Connection string แบบ pooled จากขั้นตอนที่ 1 — ต้องขึ้นต้นด้วย `postgresql://` ทันที ไม่มี `psql`, เครื่องหมายคำพูด หรือ `DATABASE_URL=` ติดมา |
   | `JWT_SECRET` | สุ่มยาว 32 ตัวอักษรขึ้นไป |
   | `ENCRYPTION_SECRET` | สุ่มยาว 32 ตัวอักษรขึ้นไป (ใช้เข้ารหัส Gemini API Key ของผู้ใช้) |
   | `CORS_ORIGIN` | URL ของหน้าบ้านจากขั้นตอนที่ 3 เช่น `https://possum-fit.vercel.app` (ใส่ทีหลังได้) |
   | `GEMINI_DEFAULT_MODEL` | `gemini-3.5-flash-lite` |

   ⚠️ ถ้าย้ายมาจากเซิร์ฟเวอร์เดิม ให้คัดลอก `JWT_SECRET` และ `ENCRYPTION_SECRET` ค่าเดิมมาให้ตรงทุกตัวอักษร
   ถ้า `ENCRYPTION_SECRET` เปลี่ยน Gemini API Key ที่ผู้ใช้บันทึกไว้จะถอดรหัสไม่ได้ ถ้า `JWT_SECRET` เปลี่ยน ทุกคนจะถูกออกจากระบบ

   ห้ามตั้ง `SEED_DEMO_USER` บนเว็บจริง (ตัวแปรนี้สร้างบัญชีเดโมที่รหัสผ่านอยู่ในโค้ด ใช้เฉพาะตอนรันในเครื่อง)
4. กด **Deploy** แล้วดู Build Logs ต้องเห็น `Applied migration:` ครบทุกไฟล์ และ `Seeds completed.`
5. ทดสอบเปิด `https://<ชื่อโปรเจกต์หลังบ้าน>.vercel.app/api/health` ต้องได้ `{"status":"ok", ...}`

---

## ขั้นตอนที่ 3: Deploy หน้าบ้านบน Vercel
1. **Add New…** → **Project** → เลือก Repo `PossumFit` อีกครั้ง (เป็นโปรเจกต์ที่ 2)
2. ตั้งค่า:
   - **Project Name**: ตัวพิมพ์เล็ก เช่น `possum-fit`
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
3. เพิ่ม **Environment Variable**:
   - `VITE_API_URL` = `https://<ชื่อโปรเจกต์หลังบ้าน>.vercel.app/api` (มี `/api` ต่อท้าย)
4. กด **Deploy** จะได้ลิงก์เว็บ เช่น `https://possum-fit.vercel.app`

ค่า `VITE_API_URL` ถูกฝังลงไฟล์ตอน build ถ้าแก้ภายหลังต้องกด **Redeploy** ทุกครั้ง

---

## ขั้นตอนที่ 4: เชื่อม CORS และเริ่มใช้งาน
1. กลับไปที่โปรเจกต์หลังบ้านบน Vercel → **Settings → Environment Variables** → ตั้ง `CORS_ORIGIN` เป็น URL ของหน้าบ้าน → **Deployments → ⋯ → Redeploy**
2. เปิดเว็บหน้าบ้าน → **สมัครสมาชิก** → ไปที่เมนู **ตั้งค่า** เพื่อใส่ Google Gemini API Key (เก็บแบบเข้ารหัส AES-256-GCM ใน PostgreSQL)

หลังจากนี้ ทุกครั้งที่ push ขึ้น `main` ทั้งสองโปรเจกต์จะ deploy ใหม่เอง

---

## แก้ปัญหาที่พบบ่อย

| อาการ | สาเหตุและวิธีแก้ |
|---|---|
| Build หลังบ้านล้มด้วย `getaddrinfo ENOTFOUND base` | `DATABASE_URL` ไม่ได้ขึ้นต้นด้วย `postgresql://` (มี `psql '...'` หรือเครื่องหมายคำพูดติดมา) แก้ค่าแล้ว Redeploy |
| หน้าเว็บขึ้น `FUNCTION_INVOCATION_FAILED` | Root Directory ของโปรเจกต์หน้าบ้านไม่ใช่ `frontend` Vercel จึงนำหลังบ้านไปรันแทน |
| ล็อกอินแล้วขึ้น 404 หรือ Failed to fetch | `VITE_API_URL` ผิด หรือยังไม่ได้ Redeploy หน้าบ้านหลังแก้ค่า |
| Console ขึ้น error เรื่อง CORS | `CORS_ORIGIN` ของหลังบ้านไม่ตรงกับ URL หน้าบ้าน (ต้องมี `https://` และไม่มี `/` ปิดท้าย) |
| ขึ้น "อีเมลหรือรหัสผ่านไม่ถูกต้อง" ทั้งที่รหัสถูก | `DATABASE_URL` อาจชี้ไปฐานข้อมูลอื่น (เช่น `/neondb` แทน `/possumfit`) ตรวจชื่อฐานท้าย URL |
| เว็บขึ้น `DEPLOYMENT_PAUSED` | โปรเจกต์บน Vercel ถูก Pause ไว้ กด Resume ในหน้า Settings ของโปรเจกต์นั้น |
| ส่งรูปอาหารไม่ได้ | Vercel รับคำขอได้ไม่เกิน 4.5 MB หน้าเว็บย่อรูปให้ก่อนส่ง แต่รูป HEIC บางรูปย่อไม่ได้ ให้ลองถ่ายเป็น JPEG |
