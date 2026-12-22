// โพสต์คลิปบอลเล่า90 ลง YouTube + Facebook ผ่าน Upload-Post
// วิธีใช้อยู่ใน balllao90/README.md
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, openAsBlob, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const API = process.env.UPLOAD_POST_API_URL || 'https://api.upload-post.com/api';
// ในคลาวด์ proxy จะใส่คีย์จริงแทนค่านี้ให้ ถ้ารันที่เครื่องตัวเองให้ตั้ง UPLOAD_POST_API_KEY
const KEY = process.env.UPLOAD_POST_API_KEY || 'set-by-proxy';
const POLL_MS = Number(process.env.UPLOAD_POST_POLL_MS || 5000);
const MAX_POLLS = 60;
const PLATFORMS = ['youtube', 'facebook'];

class UserError extends Error {}

async function api(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: { Authorization: `Apikey ${KEY}`, ...options.headers },
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { message: text.slice(0, 500) };
  }
  if (!res.ok || body.success === false) {
    throw new UserError(`API ตอบ HTTP ${res.status}: ${JSON.stringify(body)}`);
  }
  return body;
}

function loadClip(dir) {
  const metaPath = join(dir, 'clip.json');
  const videoPath = join(dir, 'video.mp4');
  if (!existsSync(metaPath)) throw new UserError(`ไม่พบ ${metaPath}`);
  if (!existsSync(videoPath)) throw new UserError(`ไม่พบ ${videoPath}`);
  if (statSync(videoPath).size === 0) throw new UserError('video.mp4 เป็นไฟล์เปล่า');

  const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
  const problems = [];
  if (!meta.profile) problems.push('ต้องมี profile (ชื่อโปรไฟล์ใน Upload-Post)');
  if (!meta.title) problems.push('ต้องมี title');
  else if ([...meta.title].length > 100) problems.push('title ยาวเกิน 100 ตัวอักษร (ขีดจำกัดของ YouTube)');
  if (typeof meta.ai_generated !== 'boolean') problems.push('ai_generated ต้องเป็น true หรือ false');
  const platforms = meta.platforms ?? PLATFORMS;
  if (!Array.isArray(platforms) || !platforms.length || platforms.some((p) => !PLATFORMS.includes(p))) {
    problems.push(`platforms ใช้ได้เฉพาะ: ${PLATFORMS.join(', ')}`);
  }
  if (!['public', 'unlisted', 'private'].includes(meta.youtube_privacy ?? 'public')) {
    problems.push('youtube_privacy ต้องเป็น public, unlisted หรือ private');
  }
  if (problems.length) throw new UserError(`clip.json ยังไม่ถูกต้อง:\n- ${problems.join('\n- ')}`);
  return { meta, platforms, videoPath };
}

function buildFields({ meta, platforms }) {
  const caption = [meta.description, (meta.hashtags ?? []).join(' ')].filter(Boolean).join('\n\n');
  const fields = [
    ['user', meta.profile],
    ['title', meta.title],
    ...platforms.map((p) => ['platform[]', p]),
    ['async_upload', 'true'],
  ];
  if (caption) fields.push(['description', caption]);
  if (meta.scheduled_date) {
    fields.push(['scheduled_date', meta.scheduled_date], ['timezone', meta.timezone ?? 'Asia/Bangkok']);
  }
  if (platforms.includes('youtube')) {
    fields.push(
      ['privacyStatus', meta.youtube_privacy ?? 'public'],
      ['categoryId', '17'], // Sports
      ['selfDeclaredMadeForKids', 'false'],
      ['containsSyntheticMedia', String(meta.ai_generated)],
      ['defaultLanguage', 'th'],
      ['defaultAudioLanguage', 'th'],
      ...(meta.tags ?? []).map((t) => ['tags[]', t]),
    );
  }
  if (platforms.includes('facebook')) {
    fields.push(
      ['facebook_media_type', 'REELS'],
      ['video_state', 'PUBLISHED'],
      ['facebook_is_ai_generated', String(meta.ai_generated)],
    );
    if (meta.facebook_page_id) fields.push(['facebook_page_id', String(meta.facebook_page_id)]);
  }
  return fields;
}

// คลิปเดิม + ข้อมูลเดิม = คีย์เดิม ถ้าเน็ตหลุดแล้วส่งซ้ำใน 24 ชม. จะไม่กลายเป็นสองโพสต์
async function idempotencyKey(videoPath, fields) {
  const hash = createHash('sha256').update(JSON.stringify(fields));
  for await (const chunk of createReadStream(videoPath)) hash.update(chunk);
  return hash.digest('hex');
}

async function waitForResult(requestId) {
  for (let i = 0; i < MAX_POLLS; i++) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    const status = await api(`/uploadposts/status?request_id=${encodeURIComponent(requestId)}`);
    const state = String(status.status ?? '').toLowerCase();
    if (['completed', 'failed', 'error', 'partial', 'cancelled'].includes(state)) return status;
    console.log(`สถานะ: ${state || 'ไม่ทราบ'}`);
  }
  return null;
}

async function showStatus(requestId) {
  console.log(JSON.stringify(await api(`/uploadposts/status?request_id=${encodeURIComponent(requestId)}`), null, 2));
}

async function check() {
  console.log(JSON.stringify(await api('/uploadposts/users'), null, 2));
  console.log(JSON.stringify(await api('/uploadposts/facebook/pages'), null, 2));
}

async function post(dirArg, { publish, force }) {
  const dir = resolve(dirArg);
  const clip = loadClip(dir);
  const fields = buildFields(clip);
  const resultPath = join(dir, 'result.json');

  console.log(`คลิป: ${clip.videoPath}`);
  for (const [k, v] of fields) console.log(`  ${k}: ${v}`);

  if (existsSync(resultPath) && !force) {
    throw new UserError(`คลิปนี้เคยส่งแล้ว ดู ${resultPath} (ถ้าตั้งใจส่งซ้ำให้ใส่ --force)`);
  }
  if (!publish) {
    console.log('\nยังไม่ได้โพสต์ (โหมดตรวจ) ถ้าถูกต้องแล้วให้รันซ้ำพร้อม --publish');
    return;
  }

  const form = new FormData();
  for (const [k, v] of fields) form.append(k, v);
  form.append('video', await openAsBlob(clip.videoPath, { type: 'video/mp4' }), basename(clip.videoPath));

  const sent = await api('/upload', {
    method: 'POST',
    body: form,
    headers: { 'Idempotency-Key': force ? randomUUID() : await idempotencyKey(clip.videoPath, fields) },
  });
  const save = (status) => writeFileSync(resultPath, JSON.stringify({ sent, status }, null, 2) + '\n');
  save(null); // บันทึกทันทีที่ส่งสำเร็จ กันส่งซ้ำแม้ขั้นเช็กสถานะพัง

  if (clip.meta.scheduled_date || !sent.request_id) {
    console.log(`ระบบรับแล้ว:\n${JSON.stringify(sent, null, 2)}`);
    return;
  }

  console.log(`ส่งแล้ว request_id: ${sent.request_id}`);
  const status = await waitForResult(sent.request_id);
  if (!status) {
    throw new UserError(`ยังประมวลผลไม่เสร็จ เช็กต่อด้วย: npm run balllao90 -- status ${sent.request_id}`);
  }
  save(status);
  console.log(JSON.stringify(status, null, 2));
  const results = Array.isArray(status.results) ? status.results : [];
  if (String(status.status).toLowerCase() !== 'completed' || results.some((r) => r.success === false)) {
    throw new UserError('มีบางแพลตฟอร์มโพสต์ไม่สำเร็จ ดูรายละเอียดด้านบน');
  }
  console.log('โพสต์เสร็จแล้ว');
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { publish: { type: 'boolean' }, force: { type: 'boolean' } },
  });
  const [command, arg] = positionals;
  if (command === 'check') await check();
  else if (command === 'status' && arg) await showStatus(arg);
  else if (command === 'post' && arg) await post(arg, values);
  else throw new UserError('ใช้: check | post <โฟลเดอร์คลิป> [--publish] [--force] | status <request_id>');
} catch (err) {
  console.error(err instanceof UserError ? err.message : `${err.message} ${err.cause?.message ?? ''}`);
  process.exitCode = 1;
}
