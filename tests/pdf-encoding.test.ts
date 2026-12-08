import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { createElement as h } from 'react';
import * as F from '@formepdf/react';
import { renderDocument } from '@formepdf/core';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { prepareFonts } from '../src/assets/imports';

const root = resolve(import.meta.dirname, '..');
// A CFF-outline (`OTTO`) subset of Source Sans 3; see OpenDocCFFFixture-LICENSE.md.
const cffFixture = readFileSync(resolve(root, 'tests/fixtures/fonts/OpenDocCFFFixture-Regular.otf'));
const naskh = readFileSync(resolve(root, 'tests/fixtures/fonts/NotoNaskhArabic-Regular.ttf'));
const pdfjs = { standardFontDataUrl: resolve(root, 'node_modules/pdfjs-dist/standard_fonts') + '/', verbosity: 0 };

/** Raw PDF object dictionaries, by object number. */
function objects(pdf: Buffer): Map<number, string> {
  const source = pdf.toString('latin1');
  const result = new Map<number, string>();
  for (const match of source.matchAll(/(?:^|[\r\n])(\d+) 0 obj\s*([\s\S]*?)(?:stream\r?\n|endobj)/g)) result.set(Number(match[1]), match[2]);
  return result;
}

/** The decompressed stream of object `id`, read by its direct /Length. */
function stream(pdf: Buffer, id: number): Buffer {
  const source = pdf.toString('latin1');
  const object = new RegExp(`(?:^|[\\r\\n])${id} 0 obj\\s*([\\s\\S]*?)stream\\r?\\n`).exec(source);
  assert.ok(object, `Object ${id} must be a stream.`);
  const length = /\/Length\s+(\d+)\b(?!\s+\d+\s+R)/.exec(object[1]);
  assert.ok(length);
  const start = object.index + object[0].length;
  return inflateSync(pdf.subarray(start, start + Number(length[1])));
}

/** Items of the CFF INDEX at `at`, and the offset after it. */
function cffIndex(cff: Buffer, at: number): [Buffer[], number] {
  const count = cff.readUInt16BE(at);
  if (!count) return [[], at + 2];
  const size = cff[at + 2];
  const offset = (index: number) => cff.readUIntBE(at + 3 + index * size, size);
  const base = at + 3 + (count + 1) * size - 1;
  const items = Array.from({ length: count }, (_, index) => cff.subarray(base + offset(index), base + offset(index + 1)));
  return [items, base + offset(count)];
}

/** Top-level operators and integer operands of a CFF DICT. */
function cffDict(data: Buffer): [number, number[]][] {
  const entries: [number, number[]][] = [];
  let operands: number[] = [];
  for (let at = 0; at < data.length;) {
    const b0 = data[at];
    if (b0 <= 21) { entries.push([b0 === 12 ? 0x0c00 | data[at + 1] : b0, operands]); operands = []; at += b0 === 12 ? 2 : 1; }
    else if (b0 === 28) { operands.push(data.readInt16BE(at + 1)); at += 3; }
    else if (b0 === 29) { operands.push(data.readInt32BE(at + 1)); at += 5; }
    else if (b0 === 30) { operands.push(NaN); do at++; while ((data[at] & 15) !== 15 && (data[at] >> 4) !== 15); at++; }
    else if (b0 <= 246) { operands.push(b0 - 139); at += 1; }
    else if (b0 <= 250) { operands.push((b0 - 247) * 256 + data[at + 1] + 108); at += 2; }
    else { operands.push(-(b0 - 251) * 256 - data[at + 1] - 108); at += 2; }
  }
  return entries;
}

function pdffonts(pdf: Buffer): { stdout: string; stderr: string } | undefined {
  const directory = mkdtempSync(resolve(tmpdir(), 'opendoc-pdffonts-'));
  try {
    writeFileSync(resolve(directory, 'test.pdf'), pdf);
    const result = spawnSync('pdffonts', [resolve(directory, 'test.pdf')], { encoding: 'utf8' });
    return result.error ? undefined : { stdout: result.stdout, stderr: result.stderr };
  } finally { rmSync(directory, { recursive: true, force: true }); }
}

function pdfinfo(pdf: Buffer): string | undefined {
  const directory = mkdtempSync(resolve(tmpdir(), 'opendoc-pdfinfo-'));
  try {
    writeFileSync(resolve(directory, 'test.pdf'), pdf);
    const result = spawnSync('pdfinfo', ['-enc', 'UTF-8', resolve(directory, 'test.pdf')], { encoding: 'utf8' });
    return result.error ? undefined : result.stdout;
  } finally { rmSync(directory, { recursive: true, force: true }); }
}

test('CFF OpenType fonts embed as CIDFontType0 with a CID-keyed FontFile3 subset', async t => {
  // "office" shapes to an ff ligature, U+FB01 has its own glyph, and U+0394
  // and U+2206 share one glyph that must keep both source characters.
  const text = 'office ﬁnal AVATAR Δ∆';
  const pdf = Buffer.from(await renderDocument(h(F.Document, { fonts: [{ family: 'Fixture', src: cffFixture }] },
    h(F.Page, { size: 'A4', margin: 45 }, h(F.Text, { style: { fontFamily: 'Fixture', fontSize: 28 } }, text)))));
  const dictionaries = objects(pdf);
  const cidFonts = [...dictionaries.values()].filter(dictionary => /\/Subtype\s*\/CIDFontType[02]\b/.test(dictionary));
  assert.equal(cidFonts.length, 1);

  await t.test('font dictionaries match the CFF program type', () => {
    assert.match(cidFonts[0], /\/Subtype\s*\/CIDFontType0\b/);
    assert.doesNotMatch(cidFonts[0], /\/CIDToGIDMap/, 'CIDFontType0 fonts select glyphs through the CFF charset.');
    const descriptor = [...dictionaries.values()].find(dictionary => dictionary.includes('/Type /FontDescriptor'));
    assert.ok(descriptor);
    assert.doesNotMatch(descriptor, /\/FontFile2\b/);
    const reference = /\/FontFile3\s+(\d+)\s+0\s+R/.exec(descriptor);
    assert.ok(reference, 'The descriptor must reference a FontFile3 program.');
    assert.match(dictionaries.get(Number(reference[1]))!, /\/Subtype\s*\/CIDFontType0C\b/);
  });

  await t.test('the embedded program is a small CID-keyed CFF with an identity charset', () => {
    const descriptor = [...dictionaries.values()].find(dictionary => dictionary.includes('/Type /FontDescriptor'))!;
    const cff = stream(pdf, Number(/\/FontFile3\s+(\d+)/.exec(descriptor)![1]));
    assert.equal(cff[0], 1, 'CFF major version 1.');
    assert.ok(cff.length < cffFixture.length / 2, `The ${cff.length}-byte program must be a subset.`);
    const [, afterNames] = cffIndex(cff, cff[2]);
    const [[topDict]] = cffIndex(cff, afterNames);
    const top = cffDict(topDict);
    // ROS (12 30) comes first: Adobe (SID 391), Identity (SID 392), supplement 0.
    assert.deepEqual(top[0], [0x0c1e, [391, 392, 0]]);
    const value = (op: number) => top.find(([code]) => code === op)?.[1];
    const glyphs = value(0x0c22)![0];
    const [charstrings] = cffIndex(cff, value(17)![0]);
    assert.equal(charstrings.length, glyphs, 'CIDCount covers every glyph.');
    // Charset format 2, one range: CIDs 1..n-1 are glyphs 1..n-1.
    const charset = value(15)![0];
    assert.deepEqual([...cff.subarray(charset, charset + 5)], [2, 0, 1, (glyphs - 2) >> 8, (glyphs - 2) & 255]);
    // Δ and ∆ share an outline under two CIDs.
    const programs = charstrings.map(program => program.toString('hex'));
    assert.ok(new Set(programs).size < programs.length, 'A glyph with two source strings is duplicated.');
  });

  await t.test('pdf.js extracts exact text and draws every glyph', async () => {
    const task = getDocument({ data: new Uint8Array(pdf), ...pdfjs });
    try {
      const page = await (await task.promise).getPage(1);
      const content = await page.getTextContent({ disableNormalization: true });
      assert.equal(content.items.map(item => 'str' in item ? item.str : '').join(''), text);
      const viewport = page.getViewport({ scale: 1 });
      const canvas = createCanvas(Math.ceil(viewport.width), 100);
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, canvasContext: context as unknown as CanvasRenderingContext2D, viewport }).promise;
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      // Separate ink runs across the line: every outline must be drawn,
      // including those whose subroutines were kept while others were pruned.
      const inked = Array.from({ length: canvas.width }, (_, x) => Array.from({ length: canvas.height }, (_, y) => pixels[(y * canvas.width + x) * 4] < 128).some(Boolean));
      const runs = inked.filter((ink, x) => ink && !inked[x - 1]).length;
      assert.ok(runs >= 14, `Only ${runs} separate glyph shapes were drawn.`);
    } finally { await task.destroy(); }
  });

  await t.test('poppler reports a consistent font type', { skip: !pdffonts(pdf) && 'pdffonts is not installed' }, () => {
    const { stdout, stderr } = pdffonts(pdf)!;
    assert.doesNotMatch(stderr, /Mismatch/i);
    assert.match(stdout, /CID Type 0C\s+Identity-H\s+yes/);
  });
});

test('TrueType fonts keep FontFile2, and mixed outline types share a document without mismatches', async () => {
  const pdf = Buffer.from(await renderDocument(h(F.Document, { fonts: [{ family: 'Fixture', src: cffFixture }, { family: 'Naskh', src: naskh }] },
    h(F.Page, { size: 'A4', margin: 45 },
      h(F.Text, { style: { fontFamily: 'Fixture', fontSize: 14 } }, 'Response'),
      h(F.Text, { style: { fontFamily: 'Naskh', fontSize: 14, direction: 'rtl' } }, 'الرد')))));
  const dictionaries = [...objects(pdf).values()];
  assert.equal(dictionaries.filter(dictionary => /\/Subtype\s*\/CIDFontType2\b/.test(dictionary) && /\/CIDToGIDMap\s+\d+/.test(dictionary)).length, 1);
  assert.equal(dictionaries.filter(dictionary => /\/Subtype\s*\/CIDFontType0\b/.test(dictionary)).length, 1);
  assert.equal(dictionaries.filter(dictionary => /\/FontFile2\s+\d+/.test(dictionary)).length, 1);
  assert.equal(dictionaries.filter(dictionary => /\/FontFile3\s+\d+/.test(dictionary)).length, 1);
  const report = pdffonts(pdf);
  if (report) {
    assert.doesNotMatch(report.stderr, /Mismatch/i);
    assert.match(report.stdout, /CID TrueType\s+Identity-H\s+yes/);
  }
});

test('Non-ASCII titles, authors, subjects, and bookmarks are UTF-16BE text strings', async () => {
  const title = 'الرد على ملاحظات الوزارة', author = 'فريق العمل', subject = 'Réponse ⏳';
  const pdf = Buffer.from(await renderDocument(h(F.Document, { title, author, subject, lang: 'ar', fonts: [{ family: 'Naskh', src: naskh }] },
    h(F.Page, { size: 'A4', margin: 45 },
      h(F.Text, { bookmark: 'الملاحظات', style: { fontFamily: 'Naskh', fontSize: 14, direction: 'rtl' } }, 'الملاحظات'),
      h(F.Text, { bookmark: 'Plain (ASCII)', style: { fontSize: 14 } }, 'Plain')))));
  const source = pdf.toString('latin1');
  const utf16 = (value: string) => `<FEFF${Buffer.from(value, 'utf16le').swap16().toString('hex').toUpperCase()}>`;
  assert.ok(source.includes(`/Title ${utf16(title)}`), 'The Info title must be UTF-16BE with a byte order mark.');
  assert.ok(source.includes(`/Author ${utf16(author)}`));
  assert.ok(source.includes(`/Subject ${utf16(subject)}`));
  assert.ok(source.includes(`/Title ${utf16('الملاحظات')}`), 'Outline titles are text strings too.');
  assert.ok(source.includes('/Title (Plain \\(ASCII\\))'), 'ASCII text strings stay literal.');
  assert.ok(!pdf.includes(Buffer.from(title, 'utf8')), 'No raw UTF-8 title bytes remain.');

  const task = getDocument({ data: new Uint8Array(pdf), ...pdfjs });
  try {
    const document = await task.promise;
    const info = (await document.getMetadata()).info as Record<string, unknown>;
    assert.deepEqual([info.Title, info.Author, info.Subject], [title, author, subject]);
    assert.deepEqual((await document.getOutline()).map(item => item.title), ['الملاحظات', 'Plain (ASCII)']);
  } finally { await task.destroy(); }

  const report = pdfinfo(pdf);
  if (report) {
    assert.match(report, new RegExp(`^Title:\\s+${title}$`, 'm'));
    assert.match(report, new RegExp(`^Author:\\s+${author}$`, 'm'));
  }
});

test('font import accepts CFF OpenType faces and rejects CFF2 outlines', async () => {
  const result = await prepareFonts(root, [{ filename: 'OpenDocCFFFixture-Regular.otf', bytes: cffFixture }]);
  assert.equal(result.name, 'OpenDoc CFF Fixture');
  assert.equal(result.faces[0].file.mime, 'font/otf');
  assert.equal(result.compatibility.status, 'ready');
  assert.ok(result.specimen);
  const specimen = Buffer.from(result.specimen.contents);
  assert.ok(specimen.includes(Buffer.from('/FontFile3')) && specimen.includes(Buffer.from('/CIDFontType0C')), 'The specimen embeds the CFF program.');

  // An OTTO font whose only outline table is CFF2.
  const cff2 = Buffer.from(cffFixture);
  const tables = cff2.readUInt16BE(4);
  const record = Array.from({ length: tables }, (_, index) => 12 + index * 16).find(offset => cff2.toString('ascii', offset, offset + 4) === 'CFF ');
  assert.ok(record);
  cff2.write('CFF2', record, 'ascii');
  await assert.rejects(prepareFonts(root, [{ filename: 'variable-outlines.otf', bytes: cff2 }]), /CFF2 outlines are not supported/);
});
