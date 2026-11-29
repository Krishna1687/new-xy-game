import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
export function decodeRGBA(png) {
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  assert.equal(png[24], 8); assert.equal(png[25], 6);
  const chunks = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') chunks.push(png.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4, data = Buffer.alloc(stride * height);
  const paeth = (a, b, c) => {
    const prediction = a + b - c;
    const da = Math.abs(prediction - a), db = Math.abs(prediction - b), dc = Math.abs(prediction - c);
    if (da <= db && da <= dc) return a;
    return db <= dc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const target = y * stride + x;
      const left = x >= 4 ? data[target - 4] : 0;
      const up = y ? data[target - stride] : 0;
      const upperLeft = y && x >= 4 ? data[target - stride - 4] : 0;
      const predictor = [0, left, up, Math.floor((left + up) / 2), paeth(left, up, upperLeft)][filter];
      assert.notEqual(predictor, undefined);
      data[target] = (raw[y * (stride + 1) + x + 1] + predictor) & 255;
    }
  }
  return { width, height, data };
}
