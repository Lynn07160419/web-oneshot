// 去掉照片里的拍摄位置、设备型号、拍摄时间等附加信息，不改动画面。
// 浏览器里压缩过的照片已经没有这些信息，但有人会绕过网页直接调用上传接口，所以服务端保存前还要再去一次。
// 支持 JPEG、PNG、WebP；其他格式原样返回，由调用方决定是否接收。
//
// JPEG 的拍摄方向记在 EXIF 里，整段删掉会让竖拍的照片显示成横的。
// 所以删掉 EXIF 后，只把“方向”这一项重新写回去。

export function stripImageMetadata(buf) {
  if (isJpeg(buf)) return stripJpeg(buf);
  if (isPng(buf)) return stripPng(buf);
  if (isWebp(buf)) return stripWebp(buf);
  return buf;
}

const isJpeg = b => b.length > 4 && b[0] === 0xff && b[1] === 0xd8;
const isPng = b => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
const isWebp = b => b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';

function stripJpeg(buf) {
  const keep = [buf.subarray(0, 2)];
  let orientation = 1;
  let insertAt = 1; // 方向信息放在 APP0（JFIF）之后
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) throw new Error('JPEG 结构不对');
    const marker = buf[i + 1];
    if (marker === 0xff) { i++; continue; } // 填充字节
    if (marker === 0xd9) { keep.push(buf.subarray(i)); i = buf.length; break; }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { keep.push(buf.subarray(i, i + 2)); i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    const end = i + 2 + len;
    if (len < 2 || end > buf.length) throw new Error('JPEG 结构不对');
    const seg = buf.subarray(i, end);
    const data = buf.subarray(i + 4, end);
    if (marker === 0xda) { keep.push(buf.subarray(i)); i = buf.length; break; } // 之后是图像数据，原样保留
    if (marker === 0xe1 && data.toString('latin1', 0, 6) === 'Exif\0\0') {
      orientation = readOrientation(data.subarray(6)) || orientation;
    } else if (marker === 0xe0 && data.toString('latin1', 0, 5) === 'JFIF\0') {
      keep.push(seg);
      if (keep.length === 2) insertAt = 2;
    } else if (marker === 0xe2 && data.toString('latin1', 0, 12) === 'ICC_PROFILE\0') {
      keep.push(seg); // 颜色配置，删了会偏色
    } else if (marker === 0xee && data.toString('latin1', 0, 5) === 'Adobe') {
      keep.push(seg); // 决定 CMYK 照片的颜色换算
    } else if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      // 其他 APPn（EXIF、XMP、厂商私有信息）和注释一律去掉
    } else {
      keep.push(seg);
    }
    i = end;
  }
  if (orientation !== 1) keep.splice(insertAt, 0, orientationSegment(orientation));
  return Buffer.concat(keep);
}

function readOrientation(tiff) {
  try {
    const le = tiff.toString('latin1', 0, 2) === 'II';
    const u16 = o => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
    const u32 = o => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
    const ifd = u32(4);
    const count = u16(ifd);
    for (let n = 0; n < count; n++) {
      const e = ifd + 2 + n * 12;
      if (u16(e) === 0x0112) {
        const v = u16(e + 8);
        return v >= 1 && v <= 8 ? v : 1;
      }
    }
  } catch { /* EXIF 写坏了就当没有方向信息 */ }
  return 1;
}

// 只含一项“方向”的最小 EXIF 段
function orientationSegment(value) {
  const tiff = Buffer.alloc(26);
  tiff.write('II', 0, 'latin1');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8);          // 一项
  tiff.writeUInt16LE(0x0112, 10);    // 方向
  tiff.writeUInt16LE(3, 12);         // SHORT
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt16LE(value, 18);
  tiff.writeUInt32LE(0, 22);         // 没有下一个 IFD
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function stripPng(buf) {
  const keep = [buf.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + len;
    if (end > buf.length) throw new Error('PNG 结构不对');
    if (!PNG_DROP.has(type)) keep.push(buf.subarray(i, end));
    i = end;
    if (type === 'IEND') break;
  }
  return Buffer.concat(keep);
}

function stripWebp(buf) {
  const chunks = [];
  let i = 12;
  while (i + 8 <= buf.length) {
    const type = buf.toString('latin1', i, i + 4);
    const len = buf.readUInt32LE(i + 4);
    const end = i + 8 + len + (len & 1);
    if (i + 8 + len > buf.length) throw new Error('WebP 结构不对');
    if (type !== 'EXIF' && type !== 'XMP ') chunks.push(Buffer.from(buf.subarray(i, Math.min(end, buf.length))));
    i = end;
  }
  const vp8x = chunks.find(c => c.toString('latin1', 0, 4) === 'VP8X');
  if (vp8x) vp8x[8] &= ~0x0c; // 清掉“含 EXIF”“含 XMP”两个标志
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
}
