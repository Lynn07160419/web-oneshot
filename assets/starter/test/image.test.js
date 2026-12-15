import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { stripImageMetadata } from '../server/image.js';

// 带“方向=6”和 GPS 的 TIFF 结构，大端或小端
function exif(le) {
  const b = Buffer.alloc(8 + 2 + 24 + 4 + 2 + 24 + 4 + 24);
  const u16 = (v, o) => (le ? b.writeUInt16LE(v, o) : b.writeUInt16BE(v, o));
  const u32 = (v, o) => (le ? b.writeUInt32LE(v, o) : b.writeUInt32BE(v, o));
  b.write(le ? 'II' : 'MM', 0, 'latin1'); u16(42, 2); u32(8, 4);
  const gps = 8 + 2 + 24 + 4;
  u16(2, 8);
  u16(0x0112, 10); u16(3, 12); u32(1, 14); u16(6, 18);
  u16(0x8825, 22); u16(4, 24); u32(1, 26); u32(gps, 30);
  u16(1, gps); u16(2, gps + 2); u16(5, gps + 4); u32(3, gps + 6); u32(gps + 18, gps + 10);
  u32(30, gps + 18); u32(1, gps + 22);
  return b;
}
const seg = (marker, data) => {
  const h = Buffer.from([0xff, marker, 0, 0]);
  h.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([h, data]);
};
const jfif = seg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1'));
const scan = Buffer.concat([seg(0xdb, Buffer.alloc(65)), seg(0xda, Buffer.alloc(10)), Buffer.from([1, 2, 3, 0xff, 0xd9])]);

test('JPEG：去掉位置、注释和厂商信息，保留方向、颜色配置和图像数据', () => {
  for (const le of [true, false]) {
    const icc = seg(0xe2, Buffer.from('ICC_PROFILE\0\x01\x01profile', 'latin1'));
    const input = Buffer.concat([Buffer.from([0xff, 0xd8]),
      seg(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), exif(le)])),
      jfif, icc, seg(0xfe, Buffer.from('secret')), seg(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0secret')), scan]);
    const out = stripImageMetadata(input);
    assert.ok(!out.includes(Buffer.from('secret')));
    assert.ok(!out.includes(Buffer.from([0x88, 0x25])) && !out.includes(Buffer.from([0x25, 0x88])), 'GPS 标记应已去掉');
    assert.ok(out.subarray(2).indexOf(jfif) === 0, 'JFIF 仍在最前面');
    assert.ok(out.includes(icc));
    assert.ok(out.subarray(out.length - scan.length).equals(scan), '图像数据原样保留');
    const t = out.indexOf('Exif\0\0') + 6;
    assert.equal(out.readUInt16LE(t + 18), 6, '方向值保留');
  }
});

test('JPEG：方向是 1 或没有 EXIF 时不再写入 EXIF', () => {
  const input = Buffer.concat([Buffer.from([0xff, 0xd8]), jfif, scan]);
  assert.ok(stripImageMetadata(input).equals(input));
});

test('PNG：去掉 eXIf 和文字块，其余原样', () => {
  const chunk = (type, data) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
    return b;
  };
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = chunk('IHDR', Buffer.alloc(13)), idat = chunk('IDAT', Buffer.alloc(5)), iend = chunk('IEND', Buffer.alloc(0));
  const out = stripImageMetadata(Buffer.concat([sig, ihdr, chunk('eXIf', exif(true)), chunk('tEXt', Buffer.from('Comment\0secret')), idat, iend]));
  assert.ok(out.equals(Buffer.concat([sig, ihdr, idat, iend])));
});

test('WebP：去掉 EXIF、XMP 块并清掉对应标志', () => {
  const chunk = (type, data) => {
    const h = Buffer.alloc(8); h.write(type, 0, 'latin1'); h.writeUInt32LE(data.length, 4);
    return Buffer.concat([h, data, Buffer.alloc(data.length & 1)]);
  };
  const flags = Buffer.alloc(10); flags[0] = 0x10 | 0x08 | 0x04;
  const body = Buffer.concat([chunk('VP8X', flags), chunk('VP8L', Buffer.alloc(7)),
    chunk('EXIF', Buffer.concat([exif(true), Buffer.from('secret')])), chunk('XMP ', Buffer.from('secret'))]);
  const head = Buffer.alloc(12); head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(body.length + 4, 4); head.write('WEBP', 8, 'latin1');
  const out = stripImageMetadata(Buffer.concat([head, body]));
  assert.ok(!out.includes(Buffer.from('secret')));
  assert.equal(out[20], 0x10, '只留下“含透明”标志');
  assert.equal(out.readUInt32LE(4), out.length - 8, 'RIFF 长度正确');
});

test('认不出的格式原样返回，结构损坏时报错而不是存下半张图', () => {
  const gif = Buffer.from('GIF89a....');
  assert.equal(stripImageMetadata(gif), gif);
  assert.throws(() => stripImageMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0])));
});
