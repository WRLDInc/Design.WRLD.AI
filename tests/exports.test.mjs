import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const url = (path) => new URL(`../${path}`, import.meta.url);
const bytes = (path) => readFileSync(url(path));
const FAVICONS = 'assets/logos/favicons';
const SIZES = [512, 1024, 2048];
const names = readdirSync(url('assets/logos/svg')).map((file) => file.replace(/\.svg$/, '')).sort();
const SIGNATURE = '89504e470d0a1a0a';

/** Width, height and color type from a PNG's IHDR. */
function header(png, label) {
  assert.equal(png.subarray(0, 8).toString('hex'), SIGNATURE, `${label} is not a PNG`);
  assert.equal(png.subarray(12, 16).toString('latin1'), 'IHDR', label);
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), colorType: png[25] };
}

/** Chunks of one type, joined. */
function chunks(png, type) {
  const found = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    if (png.subarray(at + 4, at + 8).toString('latin1') === type) found.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  return found.length ? Buffer.concat(found) : null;
}

test('every SVG has its three PNGs and there are no others', () => {
  const expected = names.flatMap((name) => SIZES.map((size) => `${name}-${size}.png`));
  assert.deepEqual(readdirSync(url('assets/logos/png')).sort(), expected.sort());
});

for (const name of names) {
  test(`${name}: PNGs keep the SVG's shape, longest side as named`, () => {
    const [, w, h] = bytes(`assets/logos/svg/${name}.svg`).toString().match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
    for (const size of SIZES) {
      const path = `assets/logos/png/${name}-${size}.png`;
      const png = header(bytes(path), path);
      assert.equal(Math.max(png.width, png.height), size, path);
      // The short side is whole pixels, so it may be off by one.
      assert.ok(Math.abs(png.width / png.height - w / h) * Math.min(png.width, png.height) < 1.01 * (w / h), path);
    }
  });
}

test('the favicon folder holds exactly the planned files', () => {
  assert.deepEqual(readdirSync(url(FAVICONS)).sort(), [
    'android-chrome-192x192.png', 'android-chrome-512x512.png', 'apple-touch-icon.png', 'favicon-16x16.png',
    'favicon-32x32.png', 'favicon-48x48.png', 'favicon.ico', 'favicon.svg', 'site.webmanifest',
  ]);
});

test('the vector favicon is a copy of the approved one', () => {
  assert.ok(bytes(`${FAVICONS}/favicon.svg`).equals(bytes('assets/logos/svg/favicon.svg')), 'run scripts/export_pngs.py');
});

test('favicon PNGs are square, at their size and transparent outside the tile', () => {
  for (const size of [16, 32, 48]) {
    const path = `${FAVICONS}/favicon-${size}x${size}.png`;
    const png = header(bytes(path), path);
    assert.deepEqual([png.width, png.height], [size, size], path);
    assert.ok(png.colorType === 6 || png.colorType === 4 || chunks(bytes(path), 'tRNS'), `${path} has no transparency`);
  }
});

test('favicon.ico holds the 16, 32 and 48 PNGs', () => {
  const ico = bytes(`${FAVICONS}/favicon.ico`);
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 3]);
  const sizes = [0, 1, 2].map((i) => {
    const entry = 6 + 16 * i;
    const image = ico.subarray(ico.readUInt32LE(entry + 12), ico.readUInt32LE(entry + 12) + ico.readUInt32LE(entry + 8));
    const png = header(image, `ico entry ${i}`);
    assert.deepEqual([png.width, png.height], [ico[entry], ico[entry + 1]]);
    return png.width;
  });
  assert.deepEqual(sizes.sort((a, b) => a - b), [16, 32, 48]);
});

test('apple and android icons are opaque, full-bleed on the near-black ground', () => {
  for (const [file, size] of [['apple-touch-icon', 180], ['android-chrome-192x192', 192], ['android-chrome-512x512', 512]]) {
    const png = bytes(`${FAVICONS}/${file}.png`);
    const { width, height, colorType } = header(png, file);
    assert.deepEqual([width, height, colorType], [size, size, 2], `${file}: size, plain RGB`);
    assert.equal(chunks(png, 'tRNS'), null, `${file} has a transparent color`);
    // The first pixel of the first row is stored as is under every row filter.
    assert.equal(inflateSync(chunks(png, 'IDAT')).subarray(1, 4).toString('hex'), '0f0f0f', `${file}: corner`);
  }
});

test('site.webmanifest names the site and points at real icons', () => {
  const manifest = JSON.parse(bytes(`${FAVICONS}/site.webmanifest`).toString());
  assert.equal(manifest.name, 'WRLD.AI Design');
  assert.equal(manifest.theme_color, '#0F0F0F');
  assert.equal(manifest.background_color, '#0F0F0F');
  assert.deepEqual(manifest.icons.map((icon) => icon.sizes), ['192x192', '512x512']);
  for (const icon of manifest.icons) {
    const path = `${FAVICONS}/${icon.src}`;
    assert.ok(existsSync(url(path)), path);
    const png = header(bytes(path), path);
    assert.equal(`${png.width}x${png.height}`, icon.sizes);
    assert.equal(icon.type, 'image/png');
  }
});
