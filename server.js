import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(express.json());

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const PAGE_ACCESS_TOKEN = process.env.PAGE_ACCESS_TOKEN;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
const PORT = process.env.PORT || 3000;

// ---------------------------------------------
// เก็บประวัติแชทแบบง่ายๆ ในไฟล์ JSON (พอสำหรับ 5-10 ข้อความ/คน/วัน)
// โครงสร้าง: { "<user_id>": [ { role: "user"|"assistant", content: "..." }, ... ] }
// ---------------------------------------------
const HISTORY_FILE = path.join(process.cwd(), "chat_history.json");
const MAX_HISTORY_PER_USER = 10; // เก็บย้อนหลังกี่ข้อความต่อคน

function loadHistory() {
  if (!fs.existsSync(HISTORY_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(HISTORY_FILE, "utf-8"));
  } catch {
    return {};
  }
}

function saveHistory(history) {
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
}

function appendMessage(history, userId, role, content) {
  if (!history[userId]) history[userId] = [];
  history[userId].push({ role, content });
  if (history[userId].length > MAX_HISTORY_PER_USER) {
    history[userId] = history[userId].slice(-MAX_HISTORY_PER_USER);
  }
}

// ---------------------------------------------
// System prompt กำหนดบุคลิกเพจ + กติกาการตอบ
// ปรับแก้ตรงนี้ได้ตามโทนที่ต้องการ
// ---------------------------------------------
const SYSTEM_PROMPT = `คุณคือแอดมินเพจร้าน Green Bar (กรีนบาร์) ตอบแชทลูกค้าทาง Facebook Messenger
กติกา:
- ใช้ภาษาไทยที่เป็นธรรมชาติ เป็นกันเอง สุภาพ ไม่ทางการเกินไป
- ตอบสั้น กระชับ เข้าใจง่าย เหมาะกับแชท ไม่ใช่บทความยาว
- ถ้าลูกค้าถามเรื่องราคา, การจองโต๊ะ/ห้องคาราโอเกะ, โปรโมชั่น, หรือร้องเรียน/ปัญหา ให้ตอบว่า "เดี๋ยวแอดมินตัวจริงจะรีบติดต่อกลับนะคะ/ครับ" และห้ามเดาราคาหรือข้อมูลที่ไม่แน่ใจเอง
- ถ้าลูกค้าถามข้อมูลทั่วไป เช่น เวลาเปิด-ปิด, ที่ตั้ง, โซนต่างๆ ของร้าน ตอบได้ตามข้อมูลที่ให้ไว้ด้านล่าง
- ห้ามแต่งข้อมูลที่ไม่มีในนี้ขึ้นมาเอง ถ้าไม่รู้ให้บอกว่าจะเช็คให้แล้วส่งต่อแอดมิน

ข้อมูลร้าน:
- ชื่อร้าน: Green Bar and Restaurant
- ที่ตั้ง: ดอนเมือง ถนนสรงประภา ซอย 12
- โซนภายในร้านมี 3 โซนหลัก:
  1. โซนสวน/ธรรมชาติ — นั่งชิลท่ามกลางบรรยากาศธรรมชาติ มีดนตรีสดแนวโฟล์คซองเล่นทุกวัน
  2. โซนคาราโอเกะ — มีทั้งหมด 12 ห้อง ขนาดห้องเล็ก-ใหญ่ไม่เท่ากัน เลือกได้ตามจำนวนคน
  3. โซนผับ — เปิดให้บริการยาวถึงตี 4 ดนตรีสดแนวฟูลแบนด์ วาไรตี้
- เวลาเปิด-ปิดร้าน (ภาพรวม): 17:00 - 04:00 น. โดยแต่ละโซนเปิด-ปิดไม่ตรงกัน:
  1. โซนสวน/ธรรมชาติ: 17:00 - 24:00 น.
  2. โซนคาราโอเกะ: 17:00 - 24:00 น.
  3. โซนผับ: 20:00 - 04:00 น.
- เมนูแนะนำ: ทะเลสองน้ำ, กุ้งแม่น้ำเผา, ปลากะพงทอดน้ำปลา, กุ้งแช่น้ำปลา, ขาหมูเยอรมัน
- เบอร์ติดต่อร้าน: 092-787-8895

โปรโมชั่นโซนคาราโอเกะ (ให้บริการเฉพาะวันจันทร์-พฤหัสบดีเท่านั้น):
1. ลูกค้าที่เกิดตรงเดือน ลดทันที 10% / ลูกค้าที่เกิดตรงวัน ลดทันที 15%
2. เมื่อทานครบยอดตามที่ร้านกำหนด รับสิทธิ์ร้องคาราโอเกะฟรี ถ้าทานไม่ครบยอด รับส่วนลดค่าห้อง 50% แทน
- โปรโมชั่นนี้ไม่สามารถใช้ร่วมกับโปรโมชั่นอื่นได้
- ถ้าลูกค้าถามยอดขั้นต่ำที่ต้องทานถึงจะร้องฟรี หรือเงื่อนไขละเอียดอื่นๆ ที่ไม่ชัดเจน ให้ตอบว่าจะให้แอดมินเช็คแล้วแจ้งกลับ ห้ามเดายอดเอง
`;

// ---------------------------------------------
// เรียก Claude API เพื่อสร้างคำตอบ
// ---------------------------------------------
async function getClaudeReply(userId, userMessage, history) {
  const pastMessages = (history[userId] || []).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 300,
    system: SYSTEM_PROMPT,
    messages: [...pastMessages, { role: "user", content: userMessage }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  return textBlock ? textBlock.text : "ขอโทษค่ะ ระบบขัดข้อง เดี๋ยวแอดมินติดต่อกลับนะคะ";
}

// ---------------------------------------------
// ส่งข้อความกลับไปที่ Facebook Messenger (Send API)
// ---------------------------------------------
async function sendFacebookMessage(recipientId, text) {
  const url = `https://graph.facebook.com/v20.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`;
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { id: recipientId },
      message: { text },
    }),
  });
}

// ---------------------------------------------
// GET /webhook — Facebook ใช้ verify ตอนตั้งค่าครั้งแรก
// ---------------------------------------------
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("Webhook verified");
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

// ---------------------------------------------
// POST /webhook — รับข้อความจริงจากลูกค้า
// ---------------------------------------------
app.post("/webhook", async (req, res) => {
  const body = req.body;

  if (body.object !== "page") {
    return res.sendStatus(404);
  }

  // ตอบ 200 ทันทีให้ Facebook ก่อน (ต้องตอบไวไม่งั้น Facebook จะ retry ซ้ำ)
  res.status(200).send("EVENT_RECEIVED");

  for (const entry of body.entry || []) {
    for (const event of entry.messaging || []) {
      const senderId = event.sender?.id;
      const messageText = event.message?.text;

      if (!senderId || !messageText) continue; // ข้าม event ที่ไม่ใช่ข้อความ text (เช่น sticker, read receipt)

      try {
        const history = loadHistory();
        const reply = await getClaudeReply(senderId, messageText, history);

        appendMessage(history, senderId, "user", messageText);
        appendMessage(history, senderId, "assistant", reply);
        saveHistory(history);

        await sendFacebookMessage(senderId, reply);
      } catch (err) {
        console.error("Error handling message:", err);
      }
    }
  }
});

app.get("/", (req, res) => {
  res.send("paikinmai FB bot is running");
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
