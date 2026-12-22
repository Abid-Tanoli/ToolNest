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
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:tab[^>]*\/>/g, ' ')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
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

function pdfText(bytes: Uint8Array): string {
  const raw = latin1(bytes);
  const parts: string[] = [];
  // Match "stream" keywords only, not the "stream" inside "endstream".
  const streamRe = /(?<!end)stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(raw))) {
    const start = match.index + match[0].length;
    const end = raw.indexOf('endstream', start);
    if (end === -1) break;
    const dictStart = Math.max(0, raw.lastIndexOf('<<', match.index));
    const dict = raw.slice(dictStart, match.index);
    // Skip past the whole "endstream" keyword so its tail cannot match again.
    streamRe.lastIndex = end + 9;
    if (/\/(DCTDecode|JPXDecode|CCITTFaxDecode|Image)/.test(dict)) continue;
    // Use the declared stream length when it is a plain number; otherwise
    // drop the line break that sits between the data and "endstream".
    let dataEnd = end;
    const lengthMatch = dict.match(/\/Length\s+(\d+)\b(?!\s+\d+\s+R)/);
    if (lengthMatch) {
      const declared = Number(lengthMatch[1]);
      if (declared > 0 && start + declared <= end) dataEnd = start + declared;
    } else {
      while (dataEnd > start && (bytes[dataEnd - 1] === 0x0a || bytes[dataEnd - 1] === 0x0d)) {
        dataEnd -= 1;
      }
    }
    const data = bytes.subarray(start, dataEnd);
    let content = '';
    if (dict.includes('/FlateDecode')) {
      try {
        // PDF FlateDecode streams are zlib-wrapped (fflate's inflateSync is
        // for raw DEFLATE only, so use unzlibSync here).
        content = latin1(unzlibSync(data));
      } catch {
        continue;
      }
    } else {
      content = latin1(data);
    }
    if (/Tj|TJ|BT/.test(content)) parts.push(pdfStrings(content));
  }
  const text = parts.join('\n').trim();
  if (!text) throw new Error('No selectable text found in this PDF');
  return text;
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

// Walks a PDF content stream and collects the strings drawn with Tj / TJ,
// adding a line break on text-position operators.
function pdfStrings(content: string): string {
  let out = '';
  let i = 0;
  while (i < content.length) {
    const ch = content[i];
    if (ch === '(') {
      const [str, next] = readPdfString(content, i);
      out += str;
      i = next;
    } else if (ch === '<' && content[i + 1] !== '<') {
      const end = content.indexOf('>', i);
      if (end === -1) break;
      const hex = content.slice(i + 1, end).replace(/\s+/g, '');
      if (/^feff/i.test(hex)) {
        let s = '';
        for (let j = 4; j + 3 < hex.length; j += 4) {
          s += String.fromCharCode(parseInt(hex.slice(j, j + 4), 16));
        }
        out += s;
      } else {
        for (let j = 0; j + 1 < hex.length; j += 2) {
          const code = parseInt(hex.slice(j, j + 2), 16);
          if (!Number.isNaN(code)) out += String.fromCharCode(code);
        }
      }
      i = end + 1;
    } else if (/[A-Za-z*'"]/.test(ch)) {
      let j = i;
      while (j < content.length && /[A-Za-z*'"]/.test(content[j])) j += 1;
      const op = content.slice(i, j);
      if (op === 'Td' || op === 'TD' || op === 'T*' || op === 'ET' || op === "'" || op === '"') {
        out += '\n';
      }
      i = j;
    } else {
      i += 1;
    }
  }
  return out;
}

interface SectionDef {
  key: 'summary' | 'experience' | 'education' | 'skills' | 'other';
  re: RegExp;
}

const SECTION_DEFS: SectionDef[] = [
  { key: 'summary', re: /^(professional summary|career summary|summary|profile|objective|career objective|about me|about)\b/i },
  { key: 'experience', re: /^(work experience|professional experience|employment history|employment|work history|experience)\b/i },
  { key: 'education', re: /^(education|academic background|academic history|qualifications)\b/i },
  { key: 'skills', re: /^(technical skills|core skills|key skills|skills|competencies|expertise)\b/i },
  { key: 'other', re: /^(certifications?|projects?|languages?|awards?|interests?|references?|volunteering|publications?|hobbies|additional information)\b/i },
];

const DATE_RANGE =
  /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*)?(?:19|20)\d{2}\s*(?:–|—|-|to)\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*)?(?:(?:19|20)\d{2}|present|current|today)/i;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const URL_RE = /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/[^\s,;)]+|[a-z0-9-]+\.(?:com|net|org|io|dev|design|me|pk|co|ai|app)(?:\/[^\s,;)]*)?)/i;
const PHONE_RE = /(\+?\d[\d\s().-]{7,}\d)/;

function cleanLines(text: string): string[] {
  return text
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[•●○▪■◆·]/g, '-')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, index, list) => line.length > 0 || list[index - 1]?.length);
}

function stripBullet(line: string): string {
  return line.replace(/^[-*•\s]+/, '').trim();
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
  let pending: string[] = [];
  const flushPending = () => {
    if (current) {
      for (const line of pending) {
        if (current.bulletList.length < 6) current.bulletList.push(line);
      }
    }
    pending = [];
  };
  const hasBulletMark = (raw: string) => /^[-*•●○▪■◆·]/.test(raw.trim());
  for (const raw of lines) {
    const line = stripBullet(raw);
    if (!line) continue;
    const range = line.match(DATE_RANGE);
    if (range) {
      // CVs often list role and company before the dates. Take the last two
      // plain lines as this entry's header; earlier ones are bullets of the
      // previous entry.
      const headerLines = pending.slice(-2);
      if (pending.length > 2 && current) {
        for (const extra of pending.slice(0, -2)) {
          if (current.bulletList.length < 6) current.bulletList.push(extra);
        }
      }
      pending = [];
      const period = range[0].trim();
      const rest = line.replace(range[0], '').replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, '').trim();
      const headerParts = rest ? splitHeader(rest) : headerLines.flatMap(splitHeader);
      current = {
        role: headerParts[0] ?? '',
        company: headerParts.slice(1).join(' '),
        period,
        bullets: '',
        bulletList: [],
      };
      entries.push(current);
    } else if (hasBulletMark(raw)) {
      // Plain lines above a marked bullet are unmarked bullets of the same role.
      flushPending();
      if (current && current.bulletList.length < 6) current.bulletList.push(line);
    } else {
      pending.push(line);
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
  for (const raw of lines) {
    const line = stripBullet(raw);
    if (!line) continue;
    const range = line.match(DATE_RANGE);
    if (range) {
      const headerLines = pending.slice(-2);
      pending = [];
      const rest = line.replace(range[0], '').replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, '').trim();
      const headerParts = rest ? splitHeader(rest) : headerLines.flatMap(splitHeader);
      entries.push({
        degree: headerParts[0] ?? '',
        school: headerParts.slice(1).join(' '),
        period: range[0].trim(),
      });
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

  const email = lines.join(' ').match(EMAIL_RE);
  if (email) result.email = email[0];

  const phone = phoneFrom(lines.slice(0, 20));
  if (phone) result.phone = phone;

  // Contact lines often hold several items separated by "|" (email, phone,
  // city, website), so check each item on its own.
  const topParts = lines
    .slice(0, 20)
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
      .flatMap((line) => line.split(/[,;|•]/))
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
