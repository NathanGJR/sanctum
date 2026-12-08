// Opens a PowerPoint file (.pptx / .ppsx / .potx are zip files of XML) without any other software.
// The XML goes to the console, which turns it into editable slides; pictures and videos are copied
// into the library's slides folder.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

/** Read every entry of a zip file: [{ name, data: Buffer }]. */
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('This file is not a PowerPoint (.pptx) file.');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (buf.readUInt32LE(local) !== 0x04034b50) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + csize);
    out.push({ name, get data() {
      return method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw);
    } });
  }
  return out;
}

const KEEP_MEDIA = /\.(png|jpe?g|gif|bmp|webp|svg|mp4|m4v|mov|webm)$/i;

/**
 * Unpack a presentation: the XML parts as text, and its pictures saved under slides/<id>/.
 * Returns { id, dir, xml: { 'ppt/slides/slide1.xml': '…' }, media: { 'ppt/media/image1.png': 'slides/<id>/image1.png' } }.
 */
function extract(file, slidesDir) {
  const entries = readZip(fs.readFileSync(file));
  if (!entries.some((e) => e.name === 'ppt/presentation.xml')) throw new Error('This file is not a PowerPoint presentation (.pptx).');
  const id = crypto.randomBytes(6).toString('hex');
  const dir = path.join(slidesDir, id);
  fs.mkdirSync(dir, { recursive: true });
  const xml = {};
  const media = {};
  for (const e of entries) {
    if (/\.(xml|rels)$/i.test(e.name)) xml[e.name] = e.data.toString('utf8');
    else if (e.name.startsWith('ppt/media/') && KEEP_MEDIA.test(e.name)) {
      const base = path.basename(e.name).replace(/[^\w.-]/g, '_');
      fs.writeFileSync(path.join(dir, base), e.data);
      media[e.name] = `slides/${id}/${base}`;
    }
  }
  return { id, dir: `slides/${id}`, xml, media };
}

module.exports = { extract, readZip };
