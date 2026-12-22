# โพสต์คลิปบอลเล่า90 ลง YouTube + Facebook

ส่งคลิปผ่าน [Upload-Post](https://www.upload-post.com) แยกจากบอทแชท ไม่ต้อง `npm install` เพิ่ม (ใช้ Node 22.21 ขึ้นไป)

## ตั้งค่าครั้งแรก
1. สมัคร Upload-Post แล้วสร้างโปรไฟล์ชื่อ `balllao90`
2. เชื่อมช่อง YouTube และ **เพจ** Facebook กับโปรไฟล์นั้น
3. สร้าง API key แล้วใส่ในช่อง network secret ของ Claude Code
   (host `api.upload-post.com`, header `Authorization`, prefix `Apikey`)
   ถ้ารันที่เครื่องตัวเอง ให้ตั้งตัวแปร `UPLOAD_POST_API_KEY` แทน ห้าม commit คีย์
4. ตรวจการเชื่อมต่อ: `npm run balllao90 -- check`

## ลงคลิป
หนึ่งคลิปต่อหนึ่งโฟลเดอร์ใน `balllao90/clips/` มี `video.mp4` และ `clip.json` (ดูตัวอย่างใน `example/`)

```
npm run balllao90 -- post balllao90/clips/001             # ตรวจข้อมูล ยังไม่โพสต์
npm run balllao90 -- post balllao90/clips/001 --publish   # โพสต์จริง
npm run balllao90 -- status <request_id>
```

- `youtube_privacy`: `public` / `unlisted` / `private` มีผลเฉพาะ YouTube ส่วน Facebook จะเผยแพร่ทันที
- `ai_generated`: ติดป้ายเนื้อหา AI ทั้งสองที่
- `facebook_page_id`: ใส่เมื่อเชื่อมไว้หลายเพจ
- `scheduled_date`: ตั้งเวลา เช่น `2027-01-05T18:30:00` (เวลาไทย)
- ส่งแล้วจะมี `result.json` กันโพสต์ซ้ำ ไฟล์วิดีโอไม่ถูก commit
- ถ้าลงสำเร็จแค่ที่เดียว ให้แก้ `platforms` เหลือเฉพาะที่พลาด แล้วส่งใหม่พร้อม `--publish --force` จะได้ไม่ซ้ำในที่ที่ลงแล้ว
