# paikinmai FB Messenger Bot

บอทตอบแชท Facebook Messenger อัตโนมัติ ใช้ Claude API (Haiku) — เหมาะกับปริมาณ 5-10 ข้อความ/คน/วัน

## โครงสร้างไฟล์
- `server.js` — server หลัก (webhook + เรียก Claude + ส่งกลับ Facebook)
- `.env.example` — ตัวอย่างค่า config ที่ต้องตั้ง
- `chat_history.json` — จะถูกสร้างอัตโนมัติตอนรันจริง (เก็บประวัติแชทแบบง่าย)

## ขั้นตอนติดตั้ง

### 1. ติดตั้ง dependency
```
npm install
```

### 2. ตั้งค่า .env
คัดลอก `.env.example` เป็น `.env` แล้วใส่ค่า:
- `PAGE_ACCESS_TOKEN` — จาก Meta Developer App > Messenger > Settings > Generate Token (ต้องเชื่อมกับเพจที่ต้องการก่อน)
- `VERIFY_TOKEN` — ตั้งเองเป็นอะไรก็ได้ (สตริงลับ) ใช้ตอน verify webhook
- `ANTHROPIC_API_KEY` — จาก console.anthropic.com

### 3. แก้ข้อมูลร้านใน server.js
เปิด `server.js` หา `SYSTEM_PROMPT` แล้วแก้ส่วน "ข้อมูลร้าน" ให้ตรงกับร้านจริง (ชื่อร้าน, เวลาเปิด-ปิด, ที่ตั้ง, เมนูแนะนำ)

### 4. Deploy ขึ้น Render (แนะนำเพราะฟรีและง่าย)
1. สร้าง repo บน GitHub แล้ว push โค้ดนี้ขึ้นไป
2. ไปที่ render.com > New > Web Service > เชื่อม repo
3. ตั้งค่า:
   - Build command: `npm install`
   - Start command: `npm start`
4. เพิ่ม Environment Variables ตามในไฟล์ `.env` (ใส่ผ่านหน้า Render ไม่ต้อง upload ไฟล์ .env)
5. Deploy เสร็จจะได้ URL เช่น `https://your-app.onrender.com`

### 5. ตั้งค่า Webhook ที่ Meta Developer App
1. ไปที่ App > Messenger > Settings > Webhooks
2. Callback URL: `https://your-app.onrender.com/webhook`
3. Verify Token: ใส่ค่าเดียวกับ `VERIFY_TOKEN` ใน .env
4. Subscribe field: เลือก `messages`
5. เลือกเพจที่ต้องการเชื่อมต่อ (paikinmai)

### 6. ทดสอบ
ทักแชทเข้าเพจตัวเอง ดูว่าบอทตอบกลับไหม แล้วดู log ใน Render dashboard ถ้ามี error

## ปรับแต่งเพิ่มเติม
- อยากเปลี่ยนโทนการตอบ → แก้ `SYSTEM_PROMPT` ใน server.js
- อยากเปลี่ยนเรื่องที่ต้อง handoff ไปแอดมิน → แก้กติกาใน `SYSTEM_PROMPT`
- อยากได้แจ้งเตือนเข้า Line/Email ตอน handoff → เพิ่ม logic ใน `server.js` (ทักมาบอกได้ จะช่วยต่อให้)
