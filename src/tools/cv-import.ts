// Reads an existing CV (PDF, DOCX or plain text) in the browser and tries to
// pull out the usual sections, so the builder can prefill its form. Everything
// runs on the device; the file is never uploaded anywhere.
import { strFromU8, unzipSync, unzlibSync } from 'fflate';

export interface ImportedExperience {
  role: string;
  company: string;
  period: string;
  bullets: string;
}

export interface ImportedEducation {
  degree: string;
  school: string;
  period: string;
}

export interface ParsedCv {
  name?: string;
  headline?: string;
  email?: string;
  phone?: string;
  location?: string;
  website?: string;
  summary?: string;
  skills?: string;
  experience?: ImportedExperience[];
  education?: ImportedEducation[];
}

export async function extractTextFromFile(file: File): Promise<string> {
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'txt' || ext === 'md' || ext === 'rtf' || file.type.startsWith('text/')) {
    return file.text();
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (ext === 'docx') return docxText(bytes);
  if (ext === 'pdf') return pdfText(bytes);
  throw new Error('Unsupported file');
}

function docxText(bytes: Uint8Array): string {
  let zip: Record<string, Uint8Array>;
  try {
    zip = unzipSync(bytes, { filter: (entry) => entry.name === 'word/document.xml' });
  } catch {
    throw new Error('Could not open this DOCX file');
  }
  const xmlBytes = zip['word/document.xml'];
  if (!xmlBytes) throw new Error('Could not find the text in this DOCX file');
  return strFromU8(xmlBytes)
    // Word list items (w:numPr) carry no bullet glyph in the text, so add one
    // to keep them apart from role and company lines.
    .replace(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g, (block, inner: string) =>
      inner.includes('<w:numPr') ? `• ${inner}</w:p>` : block,
    )
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:tab[^>]*\/>/g, ' ')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num: string) => String.fromCodePoint(Number(num)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function latin1(bytes: Uint8Array): string {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return out;
}

interface PdfObject {
  id: number;
  dict: string;
  stream?: Uint8Array;
}

interface PdfFont {
  codeBytes: number;
  toUnicode?: Map<number, string>;
  differences?: Map<number, string>;
}

interface PdfFragment {
  x: number;
  y: number;
  text: string;
  size: number;
}

type PdfToken =
  | { kind: 'string'; value: string }
  | { kind: 'hex'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'name'; value: string }
  | { kind: 'array'; value: PdfToken[] }
  | { kind: 'dict' }
  | { kind: 'arrayEnd' }
  | { kind: 'operator'; value: string };

const WIN_ANSI_EXTRA: Record<number, string> = {
  0x80: '€',
  0x82: '‚',
  0x83: 'ƒ',
  0x84: '„',
  0x85: '…',
  0x86: '†',
  0x87: '‡',
  0x88: 'ˆ',
  0x89: '‰',
  0x8a: 'Š',
  0x8b: '‹',
  0x8c: 'Œ',
  0x8e: 'Ž',
  0x91: '‘',
  0x92: '’',
  0x93: '“',
  0x94: '”',
  0x95: '•',
  0x96: '–',
  0x97: '—',
  0x98: '˜',
  0x99: '™',
  0x9a: 'š',
  0x9b: '›',
  0x9c: 'œ',
  0x9e: 'ž',
  0x9f: 'Ÿ',
};

function winAnsiByte(code: number): string {
  return WIN_ANSI_EXTRA[code] ?? String.fromCharCode(code);
}

function decodePdfStream(dict: string, data: Uint8Array): Uint8Array | null {
  if (/\/(DCTDecode|JPXDecode|CCITTFaxDecode|LZWDecode|RunLengthDecode)\b/.test(dict)) return null;
  if (/\/FlateDecode\b/.test(dict)) {
    try {
      // PDF FlateDecode streams are zlib-wrapped (fflate's inflateSync is
      // for raw DEFLATE only, so use unzlibSync here).
      return unzlibSync(data);
    } catch {
      return null;
    }
  }
  return data;
}

function parsePdfObjects(bytes: Uint8Array, raw: string): Map<number, PdfObject> {
  const objects = new Map<number, PdfObject>();
  const objRe = /(\d+)\s+\d+\s+obj\b/g;
  let match: RegExpExecArray | null;
  while ((match = objRe.exec(raw))) {
    const id = Number(match[1]);
    const start = match.index + match[0].length;
    const end = raw.indexOf('endobj', start);
    if (end === -1) break;
    const body = raw.slice(start, end);
    let dict = body;
    let stream: Uint8Array | undefined;
    const streamMatch = /(?<!end)stream\r?\n/.exec(body);
    if (streamMatch) {
      dict = body.slice(0, streamMatch.index);
      const dataStart = start + streamMatch.index + streamMatch[0].length;
      let dataEnd = raw.indexOf('endstream', dataStart);
      if (dataEnd === -1) dataEnd = end;
      const lengthMatch = dict.match(/\/Length\s+(\d+)\b(?!\s+\d+\s+R)/);
      let length = dataEnd - dataStart;
      if (lengthMatch) {
        const declared = Number(lengthMatch[1]);
        if (declared > 0 && dataStart + declared <= dataEnd) length = declared;
      } else {
        while (length > 0 && (bytes[dataStart + length - 1] === 0x0a || bytes[dataStart + length - 1] === 0x0d)) {
          length -= 1;
        }
      }
      const decoded = decodePdfStream(dict, bytes.subarray(dataStart, dataStart + length));
      if (decoded) stream = decoded;
    }
    objects.set(id, { id, dict, stream });
    objRe.lastIndex = end + 6;
  }

  // Modern PDFs store some dictionaries inside compressed object streams.
  for (const obj of Array.from(objects.values())) {
    if (!obj.stream || !/\/Type\s*\/ObjStm\b/.test(obj.dict)) continue;
    const n = Number((obj.dict.match(/\/N\s+(\d+)/) ?? [])[1] ?? 0);
    const first = Number((obj.dict.match(/\/First\s+(\d+)/) ?? [])[1] ?? 0);
    if (!n || !first) continue;
    const text = latin1(obj.stream);
    const header = text.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < n; i += 1) {
      const objNum = header[i * 2];
      const offset = header[i * 2 + 1];
      if (!Number.isFinite(objNum) || !Number.isFinite(offset)) continue;
      const from = first + offset;
      const nextOffset = i + 1 < n ? header[(i + 1) * 2 + 1] : undefined;
      const to = nextOffset !== undefined ? first + nextOffset : text.length;
      if (!objects.has(objNum)) objects.set(objNum, { id: objNum, dict: text.slice(from, to) });
    }
  }
  return objects;
}

function glyphToUnicode(name: string): string {
  if (/^uni[0-9A-Fa-f]{4,6}$/.test(name)) return String.fromCodePoint(parseInt(name.slice(3), 16));
  if (/^u[0-9A-Fa-f]{4,6}$/.test(name)) return String.fromCodePoint(parseInt(name.slice(1), 16));
  if (name.length === 1) return name;
  const names: Record<string, string> = {
    space: ' ',
    period: '.',
    comma: ',',
    hyphen: '-',
    endash: '–',
    emdash: '—',
    quoteleft: '‘',
    quoteright: '’',
    quotedblleft: '“',
    quotedblright: '”',
    bullet: '•',
    ampersand: '&',
    colon: ':',
    semicolon: ';',
    slash: '/',
    parenleft: '(',
    parenright: ')',
    plus: '+',
    percent: '%',
    at: '@',
    underscore: '_',
    zero: '0',
    one: '1',
    two: '2',
    three: '3',
    four: '4',
    five: '5',
    six: '6',
    seven: '7',
    eight: '8',
    nine: '9',
  };
  return names[name] ?? '';
}

function hexToUnits(hex: string): number[] {
  const clean = hex.replace(/\s+/g, '');
  if (!clean) return [];
  if (clean.length <= 2) return [parseInt(clean, 16)];
  const units: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    units.push(parseInt(clean.slice(i, i + 4).padEnd(4, '0'), 16));
  }
  return units;
}

function unitsToString(units: number[]): string {
  let out = '';
  for (const unit of units) out += String.fromCharCode(unit);
  return out;
}

function parseCMap(text: string): { map: Map<number, string>; codeBytes: number } {
  const map = new Map<number, string>();
  let maxSourceBytes = 0;
  const noteSource = (hex: string) => {
    maxSourceBytes = Math.max(maxSourceBytes, Math.ceil(hex.length / 2));
  };

  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const match of block[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      noteSource(match[1]);
      map.set(parseInt(match[1], 16), unitsToString(hexToUnits(match[2])));
    }
  }

  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g;
    for (const match of block[1].matchAll(re)) {
      noteSource(match[1]);
      const start = parseInt(match[1], 16);
      const end = parseInt(match[2], 16);
      if (match[3]) {
        const units = hexToUnits(match[3]);
        for (let code = start; code <= end; code += 1) {
          const shifted = units.slice();
          if (shifted.length) shifted[shifted.length - 1] += code - start;
          map.set(code, unitsToString(shifted));
        }
      } else if (match[4]) {
        const targets = Array.from(match[4].matchAll(/<([0-9A-Fa-f]+)>/g), (item) => hexToUnits(item[1]));
        for (let i = 0; i < targets.length && start + i <= end; i += 1) {
          map.set(start + i, unitsToString(targets[i]));
        }
      }
    }
  }

  return { map, codeBytes: Math.min(2, Math.max(1, maxSourceBytes)) };
}

function buildPdfFont(objects: Map<number, PdfObject>, id: number): PdfFont {
  const obj = objects.get(id);
  if (!obj) return { codeBytes: 1 };
  const dict = obj.dict;
  let codeBytes = /\/Subtype\s*\/Type0\b/.test(dict) ? 2 : 1;
  let toUnicode: Map<number, string> | undefined;
  const toUniRef = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(dict);
  if (toUniRef) {
    const cmapObj = objects.get(Number(toUniRef[1]));
    if (cmapObj?.stream) {
      const parsed = parseCMap(latin1(cmapObj.stream));
      if (parsed.map.size) {
        toUnicode = parsed.map;
        if (parsed.codeBytes) codeBytes = parsed.codeBytes;
      }
    }
  }

  let differences: Map<number, string> | undefined;
  let encodingDict = dict;
  const encRef = /\/Encoding\s+(\d+)\s+\d+\s+R/.exec(dict);
  if (encRef) encodingDict = objects.get(Number(encRef[1]))?.dict ?? '';
  const diffMatch = /\/Differences\s*\[([^\]]*)\]/.exec(encodingDict);
  if (diffMatch) {
    let code = 0;
    for (const part of diffMatch[1].trim().split(/\s+/)) {
      if (/^\d+$/.test(part)) {
        code = Number(part);
      } else if (part.startsWith('/')) {
        const char = glyphToUnicode(part.slice(1));
        if (char) {
          differences ??= new Map();
          differences.set(code, char);
        }
        code += 1;
      }
    }
  }

  return { codeBytes, toUnicode, differences };
}

function buildFontMaps(objects: Map<number, PdfObject>): {
  global: Map<string, PdfFont>;
  byContent: Map<number, Map<string, PdfFont>>;
} {
  const global = new Map<string, PdfFont>();
  const byContent = new Map<number, Map<string, PdfFont>>();
  const fontCache = new Map<number, PdfFont>();
  const getFont = (id: number): PdfFont => {
    if (!fontCache.has(id)) fontCache.set(id, buildPdfFont(objects, id));
    return fontCache.get(id) as PdfFont;
  };

  const fontRefs = (dict: string): Map<string, PdfFont> => {
    const result = new Map<string, PdfFont>();
    const fontMatch = /\/Font\s*(<<[\s\S]*?>>|(\d+)\s+\d+\s+R)/.exec(dict);
    if (!fontMatch) return result;
    let inner: string;
    if (fontMatch[1].startsWith('<<')) {
      inner = fontMatch[1].slice(2, -2);
    } else {
      const refDict = objects.get(Number(fontMatch[2]))?.dict ?? '';
      const nested = /\/Font\s*<<([\s\S]*?)>>/.exec(refDict);
      inner = nested ? nested[1] : refDict;
    }
    for (const ref of inner.matchAll(/\/([A-Za-z0-9_.+-]+)\s+(\d+)\s+\d+\s+R/g)) {
      result.set(ref[1], getFont(Number(ref[2])));
    }
    return result;
  };

  for (const obj of objects.values()) {
    if (obj.dict.includes('/Font')) {
      for (const [name, font] of fontRefs(obj.dict)) {
        if (!global.has(name)) global.set(name, font);
      }
    }
    if (!/\/Type\s*\/Page\b/.test(obj.dict) || /\/Type\s*\/Pages\b/.test(obj.dict)) continue;
    const contentIds: number[] = [];
    const contentsMatch = /\/Contents\s*(?:\[([^\]]*)\]|(\d+)\s+\d+\s+R)/.exec(obj.dict);
    if (contentsMatch) {
      const rawRefs = contentsMatch[1] ?? contentsMatch[2] ?? '';
      for (const ref of rawRefs.matchAll(/(\d+)\s+\d+\s+R/g)) contentIds.push(Number(ref[1]));
    }
    let resourceDict = obj.dict;
    const resRef = /\/Resources\s+(\d+)\s+\d+\s+R/.exec(obj.dict);
    if (resRef) resourceDict += '\n' + (objects.get(Number(resRef[1]))?.dict ?? '');
    const map = fontRefs(resourceDict);
    if (map.size) {
      for (const contentId of contentIds) byContent.set(contentId, map);
    }
  }
  return { global, byContent };
}

function readPdfString(s: string, start: number): [string, number] {
  let i = start + 1;
  let depth = 1;
  let out = '';
  while (i < s.length && depth > 0) {
    const c = s[i];
    if (c === '\\') {
      const n = s[i + 1];
      if (n === 'n' || n === 'r') {
        out += '\n';
        i += 2;
      } else if (n === 't') {
        out += ' ';
        i += 2;
      } else if (n >= '0' && n <= '7') {
        let oct = n;
        i += 2;
        while (oct.length < 3 && s[i] >= '0' && s[i] <= '7') {
          oct += s[i];
          i += 1;
        }
        out += String.fromCharCode(parseInt(oct, 8));
      } else if (n === '\r' || n === '\n') {
        i += 2;
      } else {
        out += n ?? '';
        i += 2;
      }
      continue;
    }
    if (c === '(') {
      depth += 1;
      out += c;
      i += 1;
      continue;
    }
    if (c === ')') {
      depth -= 1;
      if (depth > 0) out += c;
      i += 1;
      continue;
    }
    out += c;
    i += 1;
  }
  return [out, i];
}

function nextPdfToken(content: string, start: number): [PdfToken | null, number] {
  let i = start;
  while (i < content.length) {
    const c = content[i];
    if (/\s/.test(c)) {
      i += 1;
    } else if (c === '%') {
      while (i < content.length && content[i] !== '\n' && content[i] !== '\r') i += 1;
    } else {
      break;
    }
  }
  if (i >= content.length) return [null, i];
  const c = content[i];
  if (c === '(') {
    const [value, next] = readPdfString(content, i);
    return [{ kind: 'string', value }, next];
  }
  if (c === '<') {
    if (content[i + 1] === '<') {
      let depth = 0;
      while (i < content.length) {
        if (content[i] === '<' && content[i + 1] === '<') {
          depth += 1;
          i += 2;
        } else if (content[i] === '>' && content[i + 1] === '>') {
          depth -= 1;
          i += 2;
          if (depth === 0) break;
        } else {
          i += 1;
        }
      }
      return [{ kind: 'dict' }, i];
    }
    const end = content.indexOf('>', i + 1);
    if (end === -1) return [null, content.length];
    return [{ kind: 'hex', value: content.slice(i + 1, end).replace(/\s+/g, '') }, end + 1];
  }
  if (c === '[') {
    const items: PdfToken[] = [];
    let j = i + 1;
    while (j < content.length) {
      const [token, next] = nextPdfToken(content, j);
      if (!token) {
        j = next;
        break;
      }
      j = next;
      if (token.kind === 'arrayEnd') break;
      items.push(token);
    }
    return [{ kind: 'array', value: items }, j];
  }
  if (c === ']') return [{ kind: 'arrayEnd' }, i + 1];
  if (c === '/') {
    let j = i + 1;
    while (j < content.length && !/[\s[\]<>()\/%]/.test(content[j])) j += 1;
    const name = content.slice(i + 1, j).replace(/#([0-9A-Fa-f]{2})/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
    return [{ kind: 'name', value: name }, j];
  }
  if (/[-+.\d]/.test(c)) {
    const match = /^[-+]?(?:\d+\.?\d*|\.\d+)/.exec(content.slice(i));
    if (match) return [{ kind: 'number', value: Number(match[0]) }, i + match[0].length];
  }
  let j = i;
  while (j < content.length && !/[\s[\]<>()\/%]/.test(content[j])) j += 1;
  if (j === i) return [null, i + 1];
  return [{ kind: 'operator', value: content.slice(i, j) }, j];
}

function hexToBytes(hex: string): number[] {
  const out: number[] = [];
  const clean = hex.replace(/[^0-9A-Fa-f]/g, '');
  for (let i = 0; i + 1 < clean.length; i += 2) out.push(parseInt(clean.slice(i, i + 2), 16));
  return out;
}

function pdfStringBytes(value: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i += 1) bytes.push(value.charCodeAt(i) & 0xff);
  return bytes;
}

function decodePdfBytes(bytes: number[], font?: PdfFont): string {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    return out;
  }
  const codeBytes = font?.codeBytes ?? 1;
  const map = font?.toUnicode ?? font?.differences;
  if (map && map.size) {
    let out = '';
    for (let i = 0; i < bytes.length; i += codeBytes) {
      const code = codeBytes === 2 ? (bytes[i] << 8) | (bytes[i + 1] ?? 0) : bytes[i];
      const mapped = map.get(code);
      if (mapped !== undefined) out += mapped;
      else if (codeBytes === 1) out += winAnsiByte(code);
      else out += String.fromCharCode(code);
    }
    return out;
  }
  if (codeBytes === 2) {
    let out = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    return out;
  }
  return bytes.map(winAnsiByte).join('');
}

type PdfMatrix = [number, number, number, number, number, number];

function multiplyPdfMatrix(m: PdfMatrix, n: PdfMatrix): PdfMatrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

function scanPdfContent(content: string, fonts: Map<string, PdfFont>): PdfFragment[] {
  const fragments: PdfFragment[] = [];
  const operands: PdfToken[] = [];
  let fontSize = 12;
  let fontName = '';
  let leading = 0;
  let lineX = 0;
  let lineY = 0;
  let x = 0;
  let y = 0;
  let ctm: PdfMatrix = [1, 0, 0, 1, 0, 0];
  const ctmStack: PdfMatrix[] = [];
  let i = 0;

  const numbers = () =>
    operands.filter((token): token is { kind: 'number'; value: number } => token.kind === 'number').map((token) => token.value);
  const lastString = () => {
    for (let k = operands.length - 1; k >= 0; k -= 1) {
      const token = operands[k];
      if (token.kind === 'string' || token.kind === 'hex') return token;
    }
    return null;
  };
  const decodeToken = (token: { kind: 'string'; value: string } | { kind: 'hex'; value: string }) => {
    const bytes = token.kind === 'hex' ? hexToBytes(token.value) : pdfStringBytes(token.value);
    return decodePdfBytes(bytes, fonts.get(fontName));
  };
  const show = (text: string) => {
    if (!text) return;
    const scale = Math.hypot(ctm[0], ctm[1]) || 1;
    const size = (fontSize || 12) * scale;
    fragments.push({
      x: ctm[0] * x + ctm[2] * y + ctm[4],
      y: ctm[1] * x + ctm[3] * y + ctm[5],
      text,
      size,
    });
    x += text.length * (fontSize || 12) * 0.5;
  };

  while (i < content.length) {
    const [token, next] = nextPdfToken(content, i);
    if (!token) break;
    i = next;
    if (token.kind === 'operator') {
      const op = token.value;
      if (op === 'q') {
        ctmStack.push(ctm.slice() as PdfMatrix);
      } else if (op === 'Q') {
        ctm = ctmStack.pop() ?? [1, 0, 0, 1, 0, 0];
      } else if (op === 'cm') {
        const vals = numbers();
        if (vals.length >= 6) {
          ctm = multiplyPdfMatrix(vals.slice(-6) as PdfMatrix, ctm);
        }
      } else if (op === 'BT') {
        lineX = 0;
        lineY = 0;
        x = 0;
        y = 0;
      } else if (op === 'Tf') {
        const name = operands.find((item): item is { kind: 'name'; value: string } => item.kind === 'name');
        const size = numbers().pop();
        if (name) fontName = name.value;
        if (size && size > 0) fontSize = size;
      } else if (op === 'Tm') {
        const vals = numbers();
        if (vals.length >= 6) {
          lineX = vals[vals.length - 2];
          lineY = vals[vals.length - 1];
          x = lineX;
          y = lineY;
        }
      } else if (op === 'Td' || op === 'TD') {
        const vals = numbers();
        if (vals.length >= 2) {
          const tx = vals[vals.length - 2];
          const ty = vals[vals.length - 1];
          lineX += tx;
          lineY += ty;
          if (op === 'TD') leading = -ty;
          x = lineX;
          y = lineY;
        }
      } else if (op === 'T*') {
        lineY -= leading;
        x = lineX;
        y = lineY;
      } else if (op === 'TL') {
        const val = numbers().pop();
        if (val !== undefined) leading = val;
      } else if (op === 'Tj' || op === "'" || op === '"') {
        if (op !== 'Tj') {
          lineY -= leading;
          x = lineX;
          y = lineY;
        }
        const str = lastString();
        if (str) show(decodeToken(str));
      } else if (op === 'TJ') {
        const arr = operands.find((item): item is { kind: 'array'; value: PdfToken[] } => item.kind === 'array');
        if (arr) {
          let text = '';
          for (const item of arr.value) {
            if (item.kind === 'string' || item.kind === 'hex') {
              text += decodeToken(item);
            } else if (item.kind === 'number' && item.value <= -150 && text && !/\s$/.test(text)) {
              text += ' ';
            }
          }
          show(text);
        }
      }
      operands.length = 0;
    } else if (token.kind !== 'arrayEnd') {
      operands.push(token);
      if (operands.length > 16) operands.shift();
    }
  }
  return fragments;
}

interface PdfLine {
  text: string;
  x0: number;
  x1: number;
  y: number;
  size: number;
}

function layoutPdfFragments(fragments: PdfFragment[]): string {
  if (!fragments.length) return '';
  const sorted = [...fragments].sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: { y: number; size: number; items: PdfFragment[] }[] = [];
  for (const frag of sorted) {
    const last = groups[groups.length - 1];
    const tolerance = Math.max(2, Math.min(frag.size, last?.size ?? frag.size) * 0.45);
    if (last && Math.abs(frag.y - last.y) <= tolerance) {
      last.items.push(frag);
      last.y = (last.y + frag.y) / 2;
      last.size = Math.max(last.size, frag.size);
    } else {
      groups.push({ y: frag.y, size: frag.size, items: [frag] });
    }
  }

  const lines: PdfLine[] = [];
  const makeLine = (items: PdfFragment[], y: number, size: number): PdfLine => {
    const sortedItems = [...items].sort((a, b) => a.x - b.x);
    let text = '';
    let x0 = Infinity;
    let x1 = -Infinity;
    let prevEnd = -Infinity;
    for (const item of sortedItems) {
      const width = item.text.length * item.size * 0.5;
      const end = item.x + width;
      x0 = Math.min(x0, item.x);
      x1 = Math.max(x1, end);
      if (text) {
        const gap = item.x - prevEnd;
        const lastChar = text[text.length - 1];
        if (gap > Math.max(1, item.size * 0.18) && lastChar !== ' ' && !/^\s/.test(item.text)) text += ' ';
      }
      text += item.text;
      prevEnd = end;
    }
    return { text: text.replace(/\s+/g, ' ').trim(), x0, x1, y, size };
  };
  for (const group of groups) {
    // Same-height fragments far apart belong to different columns, so keep
    // them as separate lines instead of merging them into one wide line.
    const items = [...group.items].sort((a, b) => a.x - b.x);
    let run: PdfFragment[] = [];
    let prevEnd = -Infinity;
    for (const item of items) {
      if (run.length) {
        const gap = item.x - prevEnd;
        if (gap > Math.max(20, Math.min(item.size, run[run.length - 1].size) * 2.2)) {
          lines.push(makeLine(run, group.y, group.size));
          run = [];
        }
      }
      run.push(item);
      prevEnd = item.x + item.text.length * item.size * 0.5;
    }
    if (run.length) lines.push(makeLine(run, group.y, group.size));
  }
  const nonEmptyLines = lines.filter((line) => line.text.length > 0);
  lines.length = 0;
  lines.push(...nonEmptyLines);
  if (!lines.length) return '';

  const minX = Math.min(...lines.map((line) => line.x0));
  const maxX = Math.max(...lines.map((line) => line.x1));
  const maxY = Math.max(...lines.map((line) => line.y));
  const minY = Math.min(...lines.map((line) => line.y));
  let gutter: number | null = null;
  const headerCut = maxY - (maxY - minY) * 0.18;
  if (lines.length >= 6 && maxX - minX > 80 && maxY - minY > 40) {
    const body = lines.filter((line) => line.y < headerCut);
    const valid = (candidate: number): boolean => {
      let left = 0;
      let right = 0;
      let crossing = 0;
      for (const line of body) {
        if (line.x1 <= candidate - 3) left += 1;
        else if (line.x0 >= candidate + 3) right += 1;
        else crossing += 1;
      }
      return crossing <= 1 && left >= 2 && right >= 2;
    };
    let runStart: number | null = null;
    let bestStart = 0;
    let bestEnd = 0;
    for (let candidate = minX + (maxX - minX) * 0.12; candidate <= maxX - (maxX - minX) * 0.12; candidate += 2) {
      if (valid(candidate)) {
        if (runStart === null) runStart = candidate;
      } else if (runStart !== null) {
        if (candidate - runStart > bestEnd - bestStart) {
          bestStart = runStart;
          bestEnd = candidate;
        }
        runStart = null;
      }
    }
    if (runStart !== null && maxX - (maxX - minX) * 0.12 - runStart > bestEnd - bestStart) {
      bestStart = runStart;
      bestEnd = maxX - (maxX - minX) * 0.12;
    }
    if (bestEnd - bestStart >= 6) gutter = (bestStart + bestEnd) / 2;
  }

  if (gutter === null) return lines.map((line) => line.text).join('\n');

  // Everything in the top band (name, headline, contact line) reads first,
  // even when it sits over one of the columns.
  const headerLines = lines.filter((line) => line.y >= headerCut);
  const full: PdfLine[] = [];
  const left: PdfLine[] = [];
  const right: PdfLine[] = [];
  for (const line of lines) {
    if (line.y >= headerCut) continue;
    if (line.x1 <= gutter + 2) left.push(line);
    else if (line.x0 >= gutter - 2) right.push(line);
    else full.push(line);
  }
  if (left.length < 2 || right.length < 2) return lines.map((line) => line.text).join('\n');
  return [...headerLines, ...full, ...left, ...right].map((line) => line.text).join('\n');
}

function pdfText(bytes: Uint8Array): string {
  const raw = latin1(bytes);
  const objects = parsePdfObjects(bytes, raw);
  const { global, byContent } = buildFontMaps(objects);
  const pages: string[] = [];
  const streams = Array.from(objects.values()).sort((a, b) => a.id - b.id);
  for (const obj of streams) {
    if (!obj.stream) continue;
    const dict = obj.dict;
    if (/\/Type\s*\/(ObjStm|XRef|Metadata|XObject|Font)\b/.test(dict)) continue;
    if (/\/Subtype\s*\/(Image|Type1C|CIDFontType0C|XML)\b/.test(dict)) continue;
    if (/\/Length1\b/.test(dict)) continue;
    const content = latin1(obj.stream);
    if (!/\bBT\b/.test(content) || !/(?:Tj|TJ)\b/.test(content)) continue;
    const fragments = scanPdfContent(content, byContent.get(obj.id) ?? global);
    const pageText = layoutPdfFragments(fragments);
    if (pageText) pages.push(pageText);
  }
  const text = pages.join('\n').trim();
  if (!text) throw new Error('No selectable text found in this PDF');
  return text;
}

interface SectionDef {
  key: 'summary' | 'experience' | 'education' | 'skills' | 'contact' | 'other';
  re: RegExp;
}

const SECTION_DEFS: SectionDef[] = [
  { key: 'summary', re: /^(professional summary|career summary|summary|profile|objective|career objective|about me|about)\b/i },
  { key: 'contact', re: /^(contact|contact details|contact information|personal details|personal information)\b/i },
  { key: 'experience', re: /^(work experience|professional experience|employment history|employment|work history|experience)\b/i },
  { key: 'education', re: /^(education|academic background|academic history|qualifications)\b/i },
  { key: 'skills', re: /^(technical skills|core skills|key skills|skills|competencies|expertise)\b/i },
  { key: 'other', re: /^(certifications?|projects?|languages?|awards?|interests?|references?|volunteering|publications?|hobbies|additional information)\b/i },
];

const MONTH_NAME =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE_RANGE = new RegExp(
  `(\\b${MONTH_NAME}\\b\\.?\\s+)?(?:19|20)\\d{2}\\s*(?:–|—|-|to)\\s*(?:\\b${MONTH_NAME}\\b\\.?\\s+)?(?:(?:19|20)\\d{2}|present|current|today)`,
  'i',
);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const URL_RE = /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/[^\s,;)]+|[a-z0-9-]+\.(?:com|net|org|io|dev|design|me|pk|co|ai|app)(?:\/[^\s,;)]*)?)/i;
const PHONE_RE = /(\+?\d[\d\s().-]{7,}\d)/;

function cleanLines(text: string): string[] {
  return text
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, index, list) => line.length > 0 || list[index - 1]?.length);
}

function isShortLabelLine(line: string): boolean {
  return line.length <= 70 && !/[.!?]$/.test(line);
}

function stripBullet(line: string): string {
  return line.replace(/^[-*•●○▪■◆·\s]+/, '').trim();
}

function headingOf(line: string): { key: SectionDef['key']; rest: string } | null {
  const cleaned = stripBullet(line).replace(/[:\s]+$/, '');
  if (!cleaned || cleaned.length > 60) return null;
  for (const def of SECTION_DEFS) {
    const match = cleaned.match(def.re);
    if (match) {
      const rest = cleaned.slice(match[0].length).replace(/^[\s:–—-]+/, '').trim();
      if (!rest && cleaned.length > 30) continue;
      return { key: def.key, rest };
    }
  }
  return null;
}

function splitHeader(line: string): string[] {
  return line
    .split(/\s+[|–—]\s+|\s+-\s+|\s+at\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

function parseExperience(lines: string[]): ImportedExperience[] {
  interface DraftExperience extends ImportedExperience {
    bulletList: string[];
  }
  const entries: DraftExperience[] = [];
  let current: DraftExperience | null = null;
  let pending: { text: string; marked: boolean }[] = [];
  const hasBulletMark = (raw: string) => /^[-*•●○▪■◆·]/.test(raw.trim());
  const isContactLine = (line: string) => {
    const digits = (line.match(/\d/g) ?? []).length;
    return (
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(line) ||
      (/^\+?[\d\s().-]+$/.test(line) && digits >= 9) ||
      /^(?:https?:\/\/|www\.|linkedin\.com)/i.test(line) ||
      /^[A-Za-z][A-Za-z .'-]+,\s*[A-Za-z][A-Za-z .'-]+$/.test(line)
    );
  };
  const addBullet = (target: DraftExperience | null, text: string) => {
    if (target && target.bulletList.length < 6) target.bulletList.push(text);
  };
  const flushPending = () => {
    for (const item of pending) addBullet(current, item.text);
    pending = [];
  };
  for (const raw of lines) {
    const line = stripBullet(raw);
    if (!line || isContactLine(line)) continue;
    const range = line.match(DATE_RANGE);
    if (range) {
      const period = range[0].trim();
      const rest = line.replace(range[0], '').replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, '').trim();
      const items = pending;
      pending = [];
      // Table layouts often put the dates in their own cell at the end of a
      // row: role, company and bullets sit above the date line. In the usual
      // layout the dates sit below the role and company, so earlier pending
      // lines are bullets of the previous entry.
      const rowDates =
        !rest &&
        items.length > 2 &&
        !items[0].marked &&
        isShortLabelLine(items[0].text) &&
        isShortLabelLine(items[1].text) &&
        items.slice(2).some((item) => item.marked || item.text.length > 60 || /[.!?]$/.test(item.text));
      let headerParts: string[];
      let rowBullets: string[] = [];
      if (rest) {
        for (const item of items) addBullet(current, item.text);
        headerParts = splitHeader(rest);
      } else if (rowDates) {
        headerParts = [items[0], items[1]].flatMap((item) => splitHeader(item.text));
        rowBullets = items.slice(2).map((item) => item.text);
      } else {
        for (const item of items.slice(0, -2)) addBullet(current, item.text);
        headerParts = items.slice(-2).flatMap((item) => splitHeader(item.text));
      }
      current = {
        role: headerParts[0] ?? '',
        // LinkedIn prints "Company · Full-time", so drop the job type.
        company: headerParts
          .slice(1)
          .join(' ')
          .replace(
            /\s*[·•|]\s*(?:full[\s-]?time|part[\s-]?time|contract|freelance|self[\s-]?employed|internship|temporary|seasonal|volunteer|apprenticeship)\b.*$/i,
            '',
          )
          .trim(),
        period,
        bullets: '',
        bulletList: [],
      };
      for (const bullet of rowBullets) addBullet(current, bullet);
      entries.push(current);
    } else if (hasBulletMark(raw)) {
      // A marked line with pending text above it belongs to that block (for
      // example a role block above a table date cell). A marked line on its
      // own belongs to the current entry.
      if (pending.length > 0) pending.push({ text: line, marked: true });
      else addBullet(current, line);
    } else if (current && !current.company && current.bulletList.length === 0 && pending.length === 0 && isShortLabelLine(line)) {
      // Word layouts often put the company on the line after the role and dates.
      current.company = line;
    } else {
      pending.push({ text: line, marked: false });
    }
  }
  flushPending();
  return entries
    .filter((entry) => entry.role || entry.company)
    .slice(0, 5)
    .map(({ bulletList, ...entry }) => ({ ...entry, bullets: bulletList.join('\n') }));
}

function parseEducation(lines: string[]): ImportedEducation[] {
  const entries: ImportedEducation[] = [];
  let pending: string[] = [];
  let current: ImportedEducation | null = null;
  for (const raw of lines) {
    const line = stripBullet(raw);
    if (!line) continue;
    const range = line.match(DATE_RANGE);
    if (range) {
      const headerLines = pending.slice(-2);
      pending = [];
      const rest = line.replace(range[0], '').replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, '').trim();
      let headerParts = rest ? splitHeader(rest) : headerLines.flatMap(splitHeader);
      // "Degree, Institution" on one line is common in pasted profile text.
      if (headerParts.length === 1 && headerParts[0].includes(',')) {
        const [first, ...more] = headerParts[0].split(',');
        headerParts = [first.trim(), more.join(',').trim()].filter(Boolean);
      }
      current = {
        degree: headerParts[0] ?? '',
        school: headerParts.slice(1).join(' '),
        period: range[0].trim(),
      };
      entries.push(current);
    } else if (current && !current.school && pending.length === 0) {
      // The institution often sits on the line directly below the degree and dates.
      current.school = line;
    } else {
      pending.push(line);
    }
  }
  return entries
    .filter((entry) => entry.degree || entry.school)
    .slice(0, 4)
    .map((entry) => ({
      ...entry,
      degree: entry.degree || entry.school,
      school: entry.degree ? entry.school : '',
    }));
}

function phoneFrom(lines: string[]): string | undefined {
  for (const line of lines) {
    if (/^(19|20)\d{2}\s*[–—-]\s*((19|20)\d{2}|present)/i.test(line)) continue;
    const match = line.match(PHONE_RE);
    if (!match) continue;
    const digits = match[1].replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) continue;
    if (/^(19|20)\d{2}$/.test(digits)) continue;
    return match[1].trim();
  }
  return undefined;
}

function isNameCandidate(line: string): boolean {
  if (!line || line.length > 45) return false;
  if (/resume|curriculum vitae|\bcv\b/i.test(line)) return false;
  if (/[@\d]/.test(line)) return false;
  if (!/^[A-Za-z][A-Za-z .'-]+$/.test(line)) return false;
  const words = line.split(/\s+/);
  return words.length >= 2 && words.length <= 5;
}

export function parseCvText(input: string): ParsedCv {
  const lines = cleanLines(input);
  const result: ParsedCv = {};
  if (!lines.length) return result;

  const contactIdx = lines.findIndex((line) => headingOf(line)?.key === 'contact');
  const contactEnd = contactIdx === -1 ? contactIdx : lines.findIndex((line, idx) => idx > contactIdx && headingOf(line));
  const contactBlock = contactIdx === -1 ? [] : lines.slice(contactIdx + 1, contactEnd === -1 ? undefined : contactEnd);

  // Header lines are the lines above the first known heading. The CONTACT
  // block counts too, because a table CV can put contact details in a right
  // sidebar at the end. Do not scan the whole CV here: in a short CV a degree
  // line like "BS Computer Science, MIT" can look like a "City, Country" place.
  const firstHeading = lines.findIndex((line) => headingOf(line) !== null);
  const headerLines = firstHeading === -1 ? lines.slice(0, 20) : lines.slice(0, firstHeading);
  const topLines = [...headerLines, ...contactBlock];

  const email = lines.join(' ').match(EMAIL_RE);
  if (email) result.email = email[0];

  const phone = phoneFrom(topLines);
  if (phone) result.phone = phone;

  // Contact lines often hold several items separated by "|" (email, phone,
  // city, website), so check each item on its own.
  const topParts = topLines
    .flatMap((line) => line.split(/\s*[|;•]\s*/))
    .map((part) => part.trim())
    .filter(Boolean);
  const urlPart = topParts.find((part) => {
    if (EMAIL_RE.test(part)) return false;
    return /linkedin\.com|https?:\/\/|www\./i.test(part) || /\b[a-z0-9-]+\.(com|net|org|io|dev|design|me|pk|co|ai|app)\b/i.test(part);
  });
  if (urlPart) {
    const url = urlPart.match(URL_RE);
    if (url) result.website = url[0];
  }

  // Split into sections by known headings.
  const sections: Record<string, string[]> = {
    preamble: [],
    summary: [],
    experience: [],
    education: [],
    skills: [],
    contact: [],
    other: [],
  };
  let currentKey: string | null = null;
  for (const line of lines) {
    const heading = headingOf(line);
    if (heading) {
      currentKey = heading.key;
      if (heading.rest) sections[currentKey].push(heading.rest);
      continue;
    }
    sections[currentKey ?? 'preamble'].push(line);
  }

  // Name and headline from the top lines.
  const preamble = sections.preamble;
  let nameIndex = -1;
  for (let i = 0; i < Math.min(preamble.length, 8); i += 1) {
    const parts = splitHeader(preamble[i]);
    if (isNameCandidate(preamble[i])) {
      result.name = preamble[i];
      nameIndex = i;
    } else if (parts.length === 2 && isNameCandidate(parts[0]) && parts[1].length <= 50) {
      result.name = parts[0];
      result.headline = parts[1];
      nameIndex = i;
    }
    if (nameIndex !== -1) break;
  }
  if (!result.headline && nameIndex !== -1) {
    for (let i = nameIndex + 1; i < Math.min(preamble.length, nameIndex + 4); i += 1) {
      const line = preamble[i];
      if (EMAIL_RE.test(line) || /\d{5,}/.test(line) || /https?:|linkedin\.com|www\./i.test(line)) continue;
      if (headingOf(line)) continue;
      if (line.length <= 60 && line.split(/\s+/).length <= 8 && /[A-Za-z]/.test(line)) {
        result.headline = line;
        break;
      }
    }
  }

  // Location: a short "City, Country" item near the top.
  for (const part of [...topParts, ...preamble.slice(0, 12)]) {
    const cleaned = part.replace(/^location\s*[:\-–]\s*/i, '').trim();
    if (cleaned.length > 60 || /@|\d{4,}|https?:|linkedin/i.test(cleaned)) continue;
    if (/^[A-Za-z][A-Za-z .'-]+,\s*[A-Za-z][A-Za-z .'-]+$/.test(cleaned)) {
      result.location = cleaned;
      break;
    }
  }

  if (sections.summary.length) {
    const summary = sections.summary
      .filter((line) => stripBullet(line).length > 0)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (summary) result.summary = summary.slice(0, 900);
  }

  if (sections.skills.length) {
    const skills = sections.skills
      .map(stripBullet)
      .filter(Boolean)
      .flatMap((line) => line.split(/[,;|•·]/))
      .map((skill) => skill.trim())
      .filter((skill) => skill.length > 0 && skill.length < 40);
    if (skills.length) result.skills = Array.from(new Set(skills)).join(', ').slice(0, 400);
  }

  const experience = parseExperience(sections.experience);
  if (experience.length) result.experience = experience;

  const education = parseEducation(sections.education);
  if (education.length) result.education = education;

  return result;
}
