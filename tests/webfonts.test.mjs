import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";

const fonts = new URL("../src/assets/fonts/", import.meta.url);
const css = readFileSync(
  new URL("../src/styles/fonts.css", import.meta.url),
  "utf8",
);
const INSTRUMENT_TTF =
  "Instrument_Sans/InstrumentSans-VariableFont_wdth,wght.ttf";
const FLEX_TTF =
  "Google_Sans_Flex/GoogleSansFlex-VariableFont_GRAD,ROND,opsz,slnt,wdth,wght.ttf";
const INSTRUMENT = "Instrument_Sans/instrument-sans.woff2";
const FLEX = "Google_Sans_Flex/google-sans-flex-fallback.woff2";

// WOFF2 known-table index (the spec's list), as far as these fonts need it.
const KNOWN = [
  "cmap",
  "head",
  "hhea",
  "hmtx",
  "maxp",
  "name",
  "OS/2",
  "post",
  "cvt ",
  "fpgm",
  "glyf",
  "loca",
  "prep",
  "CFF ",
  "VORG",
  "EBDT",
  "EBLC",
  "gasp",
  "hdmx",
  "kern",
  "LTSH",
  "PCLT",
  "VDMX",
  "vhea",
  "vmtx",
  "BASE",
  "GDEF",
  "GPOS",
  "GSUB",
  "EBSC",
  "JSTF",
  "MATH",
  "CBDT",
  "CBLC",
  "COLR",
  "CPAL",
  "SVG ",
  "sbix",
  "acnt",
  "avar",
  "bdat",
  "bloc",
  "bsln",
  "cvar",
  "fdsc",
  "feat",
  "fmtx",
  "fvar",
  "gvar",
];

function sfntTables(buffer) {
  const tables = {};
  for (let i = 0; i < buffer.readUInt16BE(4); i++) {
    const at = 12 + i * 16;
    tables[buffer.toString("latin1", at, at + 4)] = buffer.subarray(
      buffer.readUInt32BE(at + 8),
      buffer.readUInt32BE(at + 8) + buffer.readUInt32BE(at + 12),
    );
  }
  return tables;
}

// Table directory and untransformed tables of a WOFF2 file (glyf/loca are skipped).
function woff2Tables(buffer) {
  assert.equal(buffer.toString("latin1", 0, 4), "wOF2");
  let at = 48;
  const base128 = () => {
    let value = 0;
    for (;;) {
      const byte = buffer[at++];
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
  };
  const entries = [];
  for (let i = 0; i < buffer.readUInt16BE(12); i++) {
    const flags = buffer[at++];
    let tag = KNOWN[flags & 0x3f];
    if ((flags & 0x3f) === 63) {
      tag = buffer.toString("latin1", at, at + 4);
      at += 4;
    }
    assert.ok(tag, `unknown WOFF2 table index ${flags & 0x3f}`);
    const length = base128();
    const version = flags >> 6;
    const transformed = ["glyf", "loca"].includes(tag)
      ? version === 0
      : version !== 0;
    entries.push({
      tag,
      length: transformed ? base128() : length,
      transformed,
    });
  }
  const data = brotliDecompressSync(
    buffer.subarray(at, at + buffer.readUInt32BE(20)),
  );
  const tables = {};
  let offset = 0;
  for (const entry of entries) {
    if (!entry.transformed)
      tables[entry.tag] = data.subarray(offset, offset + entry.length);
    else tables[entry.tag] = null;
    offset += entry.length;
  }
  return tables;
}

function codepoints(cmap) {
  const found = new Set();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const table = cmap.subarray(cmap.readUInt32BE(8 + i * 8));
    const format = table.readUInt16BE(0);
    if (format === 4) {
      const segments = table.readUInt16BE(6) / 2;
      for (let s = 0; s < segments; s++) {
        const end = table.readUInt16BE(14 + s * 2);
        const start = table.readUInt16BE(16 + segments * 2 + s * 2);
        if (start !== 0xffff) for (let c = start; c <= end; c++) found.add(c);
      }
    } else if (format === 12) {
      for (let g = 0; g < table.readUInt32BE(12); g++) {
        const at = 16 + g * 12;
        for (
          let c = table.readUInt32BE(at);
          c <= table.readUInt32BE(at + 4);
          c++
        )
          found.add(c);
      }
    }
  }
  return found;
}

function axes(fvar) {
  const list = [];
  for (let i = 0; i < fvar.readUInt16BE(8); i++) {
    const at = fvar.readUInt16BE(4) + i * fvar.readUInt16BE(10);
    list.push(fvar.toString("latin1", at, at + 4));
  }
  return list.sort();
}

function unicodeRange(family) {
  const rule = css
    .split("@font-face")
    .find((block) => block.includes(`font-family: "${family}"`));
  const range = rule?.match(/unicode-range:([^;]+);/)?.[1];
  if (!range) return null;
  const found = new Set();
  for (const part of range.split(",")) {
    const [from, to = from] = part.trim().replace(/^U\+/, "").split("-");
    for (let c = parseInt(from, 16); c <= parseInt(to, 16); c++) found.add(c);
  }
  return found;
}

const read = (name) => readFileSync(new URL(name, fonts));
const original = {
  instrument: sfntTables(read(INSTRUMENT_TTF)),
  flex: sfntTables(read(FLEX_TTF)),
};
const shipped = {
  instrument: woff2Tables(read(INSTRUMENT)),
  flex: woff2Tables(read(FLEX)),
};

test("the site loads only the small WOFF2 web fonts", () => {
  assert.doesNotMatch(css, /\.ttf|truetype/);
  assert.match(css, new RegExp(INSTRUMENT.replace(".", "\\.")));
  assert.match(css, new RegExp(FLEX.replace(".", "\\.")));
  assert.ok(read(INSTRUMENT).length < 120_000);
  assert.ok(read(FLEX).length < 200_000);
});

test("Instrument Sans keeps every character, axis and variation of the original", () => {
  assert.deepEqual(
    codepoints(shipped.instrument.cmap),
    codepoints(original.instrument.cmap),
  );
  assert.deepEqual(axes(shipped.instrument.fvar), ["wdth", "wght"]);
  assert.ok(shipped.instrument.gvar?.length > 0, "outline variations missing");
  assert.ok(shipped.instrument.HVAR?.length > 0, "width variations missing");
  assert.ok(shipped.instrument.GPOS && shipped.instrument.GSUB);
  assert.equal(unicodeRange("Instrument Sans"), null);
});

test("the Google Sans Flex fallback still varies by weight and optical size", () => {
  // subset-font can silently drop gvar on large subsets: every weight then
  // renders as regular. See src/assets/fonts/WEBFONTS.md.
  assert.ok(shipped.flex.gvar?.length > 0, "outline variations missing");
  assert.ok(shipped.flex.HVAR?.length > 0, "width variations missing");
  assert.deepEqual(axes(shipped.flex.fvar), ["opsz", "wght"]);
});

test("the fallback covers every character Instrument Sans lacks", () => {
  const instrument = codepoints(original.instrument.cmap);
  const flex = codepoints(shipped.flex.cmap);
  const missing = [...codepoints(original.flex.cmap)].filter(
    (c) => c > 0x20 && !instrument.has(c) && !flex.has(c),
  );
  assert.deepEqual(missing, []);
  assert.ok(flex.has(0x20b9), "rupee sign");
});

test("the fallback's unicode-range matches the file, so other scripts never download it", () => {
  const range = unicodeRange("Google Sans Flex");
  assert.deepEqual(range, codepoints(shipped.flex.cmap));
  for (const c of [0x0915, 0x0627, 0x0628])
    assert.equal(range.has(c), false, `U+${c.toString(16)} in range`);
});
