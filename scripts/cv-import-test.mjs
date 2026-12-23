// Tests for src/tools/cv-import.ts. No network and no real files needed.
// Usage: npm run test:cv-import  (or: node scripts/cv-import-test.mjs)
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { strToU8, zipSync } from 'fflate';
import { extractTextFromFile, parseCvText } from '../src/tools/cv-import.ts';

function pdfFromObjects(objects) {
  const parts = [Buffer.from('%PDF-1.4\n', 'latin1')];
  objects.forEach((body, index) => {
    parts.push(Buffer.from(`${index + 1} 0 obj\n`, 'latin1'));
    parts.push(Buffer.isBuffer(body) ? body : Buffer.from(body, 'latin1'));
    parts.push(Buffer.from('\nendobj\n', 'latin1'));
  });
  parts.push(Buffer.from('trailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1'));
  return Buffer.concat(parts);
}

function streamObject(dict, data, compress = false) {
  const payload = compress ? deflateSync(Buffer.from(data, 'latin1')) : Buffer.from(data, 'latin1');
  const parts = [`<< ${dict} /Length ${payload.length}${compress ? ' /Filter /FlateDecode' : ''} >>\nstream\n`];
  return Buffer.concat([Buffer.from(parts[0], 'latin1'), payload, Buffer.from('\nendstream', 'latin1')]);
}

function escapePdfString(value) {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function pdfFile(buffer, name) {
  return new File([buffer], name, { type: 'application/pdf' });
}

// Encodes every ASCII character 0x20..0x7E as a custom 2-byte CID (0x0100+).
// The PDF also has a ToUnicode bfrange mapping those codes back to ASCII.
// Without the font map this text reads as garbage.
function embeddedHex(text) {
  let out = '';
  for (const char of text) {
    const code = 0x100 + (char.charCodeAt(0) - 0x20);
    out += code.toString(16).padStart(4, '0');
  }
  return out;
}

function embeddedFontCvPdf() {
  const lines = [
    'Ayesha Khan',
    'Product Designer',
    'ayesha.khan@example.com | +92 300 1234567 | Lahore, Pakistan | ayeshakhan.design',
    'PROFILE',
    'Product designer with four years of experience.',
    'EXPERIENCE',
    'Product Designer',
    'Northstar Labs',
    '2022 - Present',
    '- Redesigned onboarding and improved activation by 23%.',
    '- Built a design system used by three teams.',
    'Junior Designer',
    'Trellis Studio',
    '2020 - 2022',
    '- Delivered 18 client websites.',
    'SKILLS',
    'Figma, Research, Prototyping',
    'EDUCATION',
    'BSc Computer Science',
    'University of Karachi',
    '2016 - 2020',
  ];
  const content = [
    'BT',
    ...lines.map((line, index) => `/F1 11 Tf 1 0 0 1 60 ${800 - index * 18} Tm <${embeddedHex(line)}> Tj`),
    'ET',
  ].join('\n');
  const cmap = [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
    '1 beginbfrange',
    '<0100> <015E> <0020>',
    'endbfrange',
    'endcmap',
    'end',
    'end',
  ].join('\n');
  const buf = pdfFromObjects([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type0 /BaseFont /TNEmbedded /Encoding /Identity-H /ToUnicode 6 0 R >>',
    streamObject('', content, true),
    streamObject('', cmap, true),
  ]);
  return { buf, lines };
}

function twoColumnPdf() {
  const draws = [];
  const draw = (x, y, text, size = 10) => {
    draws.push(`/F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${escapePdfString(text)}) Tj`);
  };
  // Draw the right column first, then the left column, then the header, to
  // prove the extractor orders them by position and not stream order.
  draw(250, 700, 'PROFILE');
  draw(250, 680, 'Product designer with four years of experience.');
  draw(250, 660, 'EXPERIENCE');
  draw(250, 640, 'Product Designer');
  draw(250, 620, 'Northstar Labs');
  draw(250, 600, '2022 - Present');
  draw(250, 580, '- Redesigned onboarding and improved activation.');

  draw(50, 700, 'CONTACT');
  draw(50, 680, 'ayesha.khan@example.com');
  draw(50, 660, 'Lahore, Pakistan');
  draw(50, 640, 'SKILLS');
  draw(50, 620, 'Figma, Research, Prototyping');
  draw(50, 600, 'EDUCATION');
  draw(50, 580, 'BSc Computer Science');
  draw(50, 560, 'University of Karachi');

  draw(240, 810, 'Ayesha Khan', 16);
  draw(250, 790, 'Product Designer', 12);
  draw(90, 770, 'ayesha.khan@example.com | +92 300 1234567 | Lahore, Pakistan', 10);

  const content = ['BT', ...draws, 'ET'].join('\n');
  return pdfFromObjects([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    streamObject('', content, false),
  ]);
}

function docxCvFile() {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>',
    '<w:p><w:r><w:t>Sara Ahmed</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>Digital Marketing Manager</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>sara.ahmed@example.com • +92 333 1234567 • Lahore, Pakistan • linkedin.com/in/saraahmed</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>PROFESSIONAL SUMMARY</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>Digital marketing manager with six years of experience in B2B SaaS.</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>WORK EXPERIENCE</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>Senior Digital Marketing Manager</w:t><w:tab/><w:t>Jan 2021 &#x2013; Present</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>BrightWave Media</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>Led a team of four and grew qualified leads by 38% in one year.</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>EDUCATION</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>BSc Marketing</w:t><w:tab/><w:t>2014 &#x2013; 2018</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>University of the Punjab</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>SKILLS</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>SEO, Google Ads, Content Strategy</w:t></w:r></w:p>',
    '</w:body></w:document>',
  ].join('');
  const zip = zipSync({ 'word/document.xml': strToU8(xml) });
  return new File([zip], 'sara.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

function dxP(text, list = false) {
  const ppr = list ? '<w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>' : '';
  return `<w:p>${ppr}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
}
function dxCell(width, inner) {
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${inner}</w:tc>`;
}
function dxRow(cells) {
  return `<w:tr>${cells.join('')}</w:tr>`;
}
function dxTable(widths, rows) {
  return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/></w:tblPr><w:tblGrid>${widths
    .map((w) => `<w:gridCol w:w="${w}"/>`)
    .join('')}</w:tblGrid>${rows.join('')}</w:tbl>`;
}
function tableDocxFile(body) {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
  const zip = zipSync({ 'word/document.xml': strToU8(xml) });
  return new File([zip], 'table-cv.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

const tests = [
  {
    name: 'DOCX table: sidebar contact block does not leak into experience bullets',
    run: async () => {
      const header = `<w:p><w:r><w:t>Ayesha Khan</w:t></w:r></w:p><w:p><w:r><w:t>Product Designer</w:t></w:r></w:p>`;
      const main = [
        dxP('PROFILE'),
        dxP('Product designer with four years of experience.'),
        dxP('EXPERIENCE'),
        dxP('Product Designer\t2022 – Present'),
        dxP('Northstar Labs'),
        dxP('• Redesigned onboarding and lifted activation by 23%.'),
        dxP('Junior Designer\t2020 – 2022'),
        dxP('Trellis Studio'),
        dxP('• Delivered 18 client websites.'),
      ].join('');
      const sidebar = [
        dxP('CONTACT'),
        dxP('ayesha.khan@example.com'),
        dxP('+92 300 1234567'),
        dxP('Karachi, Pakistan'),
        dxP('ayeshakhan.design'),
        dxP('SKILLS'),
        dxP('Product design, User research, Figma'),
        dxP('EDUCATION'),
        dxP('BSc Computer Science'),
        dxP('University of Karachi'),
        dxP('2016 – 2020'),
      ].join('');
      const file = tableDocxFile(
        dxTable([12000], [dxRow([dxCell(12000, header)])]) +
          dxTable([6600, 2400], [dxRow([dxCell(6600, main), dxCell(2400, sidebar)])]),
      );
      const parsed = parseCvText(await extractTextFromFile(file));
      assert.equal(parsed.name, 'Ayesha Khan');
      assert.equal(parsed.headline, 'Product Designer');
      assert.equal(parsed.email, 'ayesha.khan@example.com');
      assert.equal(parsed.phone, '+92 300 1234567');
      assert.equal(parsed.location, 'Karachi, Pakistan');
      assert.equal(parsed.website, 'ayeshakhan.design');
      assert.equal(parsed.skills, 'Product design, User research, Figma');
      assert.equal(parsed.experience?.length, 2);
      assert.equal(parsed.experience?.[0]?.role, 'Product Designer');
      assert.equal(parsed.experience?.[0]?.company, 'Northstar Labs');
      assert.equal(parsed.experience?.[0]?.bullets, 'Redesigned onboarding and lifted activation by 23%.');
      assert.equal(parsed.experience?.[1]?.role, 'Junior Designer');
      assert.equal(parsed.experience?.[1]?.company, 'Trellis Studio');
      assert.equal(parsed.experience?.[1]?.bullets, 'Delivered 18 client websites.');
      assert.equal(parsed.education?.[0]?.degree, 'BSc Computer Science');
      assert.equal(parsed.education?.[0]?.school, 'University of Karachi');
    },
  },
  {
    name: 'DOCX table: dates in their own cell after role and bullets keep both jobs',
    run: async () => {
      const body =
        dxP('Ayesha Khan') +
        dxP('Product Designer') +
        dxP('ayesha.khan@example.com | +92 300 1234567 | Karachi, Pakistan') +
        dxTable([12000], [dxRow([dxCell(12000, dxP('EXPERIENCE'))])]) +
        dxTable([9000, 3000], [
          dxRow([
            dxCell(9000, dxP('Product Designer') + dxP('Northstar Labs') + dxP('• Redesigned onboarding and lifted activation by 23%.') + dxP('• Built a design system used by three squads.')),
            dxCell(3000, dxP('2022 – Present')),
          ]),
          dxRow([dxCell(9000, dxP('Junior Designer') + dxP('Trellis Studio') + dxP('• Delivered 18 client websites.')), dxCell(3000, dxP('2020 – 2022'))]),
        ]) +
        dxTable([12000], [dxRow([dxCell(12000, dxP('SKILLS') + dxP('Figma, Research'))])]);
      const parsed = parseCvText(await extractTextFromFile(tableDocxFile(body)));
      assert.equal(parsed.name, 'Ayesha Khan');
      assert.equal(parsed.skills, 'Figma, Research');
      assert.equal(parsed.experience?.length, 2);
      assert.equal(parsed.experience?.[0]?.role, 'Product Designer');
      assert.equal(parsed.experience?.[0]?.company, 'Northstar Labs');
      assert.equal(parsed.experience?.[0]?.period, '2022 – Present');
      assert.match(parsed.experience?.[0]?.bullets ?? '', /Redesigned onboarding/);
      assert.match(parsed.experience?.[0]?.bullets ?? '', /Built a design system/);
      assert.equal(parsed.experience?.[1]?.role, 'Junior Designer');
      assert.equal(parsed.experience?.[1]?.period, '2020 – 2022');
      assert.equal(parsed.experience?.[1]?.bullets, 'Delivered 18 client websites.');
    },
  },
  {
    name: 'DOCX table: Word list paragraphs (w:numPr) become bullet lines',
    run: async () => {
      const body =
        dxP('Ayesha Khan') +
        dxP('Product Designer') +
        dxP('EXPERIENCE') +
        dxP('Product Designer\t2022 – Present') +
        dxP('Northstar Labs') +
        dxP('Redesigned onboarding and lifted activation by 23%.', true) +
        dxP('Built a design system used by three squads.', true);
      const parsed = parseCvText(await extractTextFromFile(tableDocxFile(body)));
      assert.equal(parsed.experience?.[0]?.role, 'Product Designer');
      assert.equal(parsed.experience?.[0]?.company, 'Northstar Labs');
      assert.equal(
        parsed.experience?.[0]?.bullets,
        'Redesigned onboarding and lifted activation by 23%.\nBuilt a design system used by three squads.',
      );
    },
  },
  {
    name: 'parseCvText: plain text CV fills every section',
    run: () => {
      const text = [
        'Bilal Ahmed',
        'Frontend Developer',
        'bilal.ahmed@example.com | +92 321 5550199 | Lahore, Pakistan | bilalahmed.dev',
        '',
        'PROFILE',
        'Frontend developer who builds fast, accessible web apps.',
        '',
        'EXPERIENCE',
        'Senior Frontend Developer',
        'TechNomad Solutions',
        '2021 - Present',
        '- Built a dashboard used by 4,000 daily users.',
        '- Improved page load time by 35%.',
        'Frontend Developer',
        'Pixel Works',
        '2019 - 2021',
        '- Delivered 12 marketing sites for clients.',
        '',
        'EDUCATION',
        'BS Computer Science',
        'FAST University',
        '2015 - 2019',
        '',
        'SKILLS',
        'JavaScript, TypeScript, HTML/CSS, Accessibility',
      ].join('\n');
      const parsed = parseCvText(text);
      assert.equal(parsed.name, 'Bilal Ahmed');
      assert.equal(parsed.headline, 'Frontend Developer');
      assert.equal(parsed.email, 'bilal.ahmed@example.com');
      assert.equal(parsed.phone, '+92 321 5550199');
      assert.equal(parsed.location, 'Lahore, Pakistan');
      assert.equal(parsed.website, 'bilalahmed.dev');
      assert.match(parsed.summary ?? '', /Frontend developer/);
      assert.equal(parsed.skills, 'JavaScript, TypeScript, HTML/CSS, Accessibility');
      assert.equal(parsed.experience?.length, 2);
      assert.equal(parsed.experience?.[0]?.role, 'Senior Frontend Developer');
      assert.equal(parsed.experience?.[0]?.company, 'TechNomad Solutions');
      assert.equal(parsed.experience?.[0]?.period, '2021 - Present');
      assert.match(parsed.experience?.[0]?.bullets ?? '', /4,000 daily users/);
      assert.equal(parsed.education?.[0]?.degree, 'BS Computer Science');
      assert.equal(parsed.education?.[0]?.school, 'FAST University');
      assert.equal(parsed.education?.[0]?.period, '2015 - 2019');
    },
  },
  {
    name: 'parseCvText: tab-separated role and dates keep company, bullets and degree',
    run: () => {
      const text = [
        'Sara Ahmed',
        'Digital Marketing Manager',
        'sara.ahmed@example.com | +92 333 1234567 | Lahore, Pakistan | linkedin.com/in/saraahmed',
        'PROFESSIONAL SUMMARY',
        'Marketing leader with six years in B2B SaaS.',
        'WORK EXPERIENCE',
        'Senior Digital Marketing Manager\tJan 2021 – Present',
        'BrightWave Media',
        'Led a team of four and grew leads by 38%.',
        'Managed a monthly budget across Google Ads and LinkedIn.',
        'Digital Marketing Specialist\tMar 2018 – Dec 2020',
        'Pixelforge Studio',
        'Delivered SEO and content campaigns for 12 retail clients.',
        'EDUCATION',
        'BSc Marketing\t2014 – 2018',
        'University of the Punjab',
        'SKILLS',
        'SEO, Google Ads, Content Strategy',
      ].join('\n');
      const parsed = parseCvText(text);
      assert.equal(parsed.experience?.length, 2);
      assert.equal(parsed.experience?.[0]?.role, 'Senior Digital Marketing Manager');
      assert.equal(parsed.experience?.[0]?.company, 'BrightWave Media');
      assert.equal(parsed.experience?.[0]?.period, 'Jan 2021 – Present');
      assert.match(parsed.experience?.[0]?.bullets ?? '', /Led a team of four/);
      assert.match(parsed.experience?.[0]?.bullets ?? '', /Managed a monthly budget/);
      assert.equal(parsed.experience?.[1]?.company, 'Pixelforge Studio');
      assert.equal(parsed.education?.[0]?.degree, 'BSc Marketing');
      assert.equal(parsed.education?.[0]?.school, 'University of the Punjab');
      assert.equal(parsed.education?.[0]?.period, '2014 – 2018');
    },
  },
  {
    name: 'parseCvText: empty input returns an empty result',
    run: () => assert.deepEqual(parseCvText('   \n  '), {}),
  },
  {
    name: 'extractTextFromFile: DOCX tabs, bullets and numeric entities, then parser',
    run: async () => {
      const text = await extractTextFromFile(docxCvFile());
      assert.match(text, /Jan 2021 – Present/);
      assert.match(text, /sara\.ahmed@example\.com • \+92 333 1234567 • Lahore, Pakistan/);
      const parsed = parseCvText(text);
      assert.equal(parsed.name, 'Sara Ahmed');
      assert.equal(parsed.headline, 'Digital Marketing Manager');
      assert.equal(parsed.email, 'sara.ahmed@example.com');
      assert.equal(parsed.phone, '+92 333 1234567');
      assert.equal(parsed.location, 'Lahore, Pakistan');
      assert.equal(parsed.website, 'linkedin.com/in/saraahmed');
      assert.equal(parsed.experience?.[0]?.role, 'Senior Digital Marketing Manager');
      assert.equal(parsed.experience?.[0]?.company, 'BrightWave Media');
      assert.equal(parsed.experience?.[0]?.period, 'Jan 2021 – Present');
      assert.match(parsed.experience?.[0]?.bullets ?? '', /Led a team of four/);
      assert.equal(parsed.education?.[0]?.degree, 'BSc Marketing');
      assert.equal(parsed.education?.[0]?.school, 'University of the Punjab');
      assert.equal(parsed.skills, 'SEO, Google Ads, Content Strategy');
    },
  },
  {
    name: 'PDF: embedded Type0 font is decoded with its ToUnicode CMap',
    run: async () => {
      const { buf, lines } = embeddedFontCvPdf();
      const text = await extractTextFromFile(pdfFile(buf, 'embedded-font-cv.pdf'));
      for (const line of lines) assert.ok(text.includes(line), `missing extracted line: ${line}`);
      const parsed = parseCvText(text);
      assert.equal(parsed.name, 'Ayesha Khan');
      assert.equal(parsed.headline, 'Product Designer');
      assert.equal(parsed.email, 'ayesha.khan@example.com');
      assert.equal(parsed.phone, '+92 300 1234567');
      assert.equal(parsed.location, 'Lahore, Pakistan');
      assert.equal(parsed.website, 'ayeshakhan.design');
      assert.equal(parsed.experience?.[0]?.role, 'Product Designer');
      assert.equal(parsed.experience?.[0]?.company, 'Northstar Labs');
      assert.match(parsed.experience?.[0]?.bullets ?? '', /Redesigned onboarding/);
      assert.equal(parsed.experience?.[1]?.company, 'Trellis Studio');
      assert.equal(parsed.education?.[0]?.degree, 'BSc Computer Science');
      assert.equal(parsed.education?.[0]?.school, 'University of Karachi');
      assert.equal(parsed.skills, 'Figma, Research, Prototyping');
    },
  },
  {
    name: 'PDF: two-column layout reads header first, then left column, then right column',
    run: async () => {
      const text = await extractTextFromFile(pdfFile(twoColumnPdf(), 'two-column-cv.pdf'));
      const out = text.split('\n');
      assert.equal(out[0], 'Ayesha Khan');
      assert.equal(out[1], 'Product Designer');
      assert.match(out[2], /ayesha\.khan@example\.com/);
      assert.ok(text.indexOf('CONTACT') > text.indexOf('Ayesha Khan'), 'header must come before columns');
      assert.ok(text.indexOf('SKILLS') > text.indexOf('CONTACT'), 'left column must stay in order');
      assert.ok(text.indexOf('PROFILE') > text.indexOf('University of Karachi'), 'left column must come before right column');
      assert.ok(text.lastIndexOf('Northstar Labs') > text.indexOf('PROFILE'));
      const parsed = parseCvText(text);
      assert.equal(parsed.name, 'Ayesha Khan');
      assert.equal(parsed.email, 'ayesha.khan@example.com');
      assert.equal(parsed.location, 'Lahore, Pakistan');
      assert.equal(parsed.skills, 'Figma, Research, Prototyping');
      assert.equal(parsed.experience?.[0]?.role, 'Product Designer');
      assert.equal(parsed.experience?.[0]?.company, 'Northstar Labs');
      assert.equal(parsed.experience?.[0]?.period, '2022 - Present');
      assert.match(parsed.experience?.[0]?.bullets ?? '', /Redesigned onboarding/);
    },
  },
  {
    name: 'PDF: flipped page transform (cm) keeps top-to-bottom line order',
    run: async () => {
      const content = [
        'q 1 0 0 -1 0 842 cm',
        'BT',
        '/F1 12 Tf',
        '1 0 0 1 72 60 Tm (First Line) Tj',
        '1 0 0 1 72 80 Tm (Second Line) Tj',
        '1 0 0 1 72 100 Tm (Third Line) Tj',
        'ET',
        'Q',
      ].join('\n');
      const buf = pdfFromObjects([
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
        streamObject('', content, false),
      ]);
      const text = await extractTextFromFile(pdfFile(buf, 'flipped.pdf'));
      assert.equal(text, 'First Line\nSecond Line\nThird Line');
    },
  },
  {
    name: 'PDF: font Encoding Differences glyph names decode without ToUnicode',
    run: async () => {
      const content = 'BT /F1 12 Tf 1 0 0 1 72 760 Tm (ABCD) Tj ET';
      const buf = pdfFromObjects([
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /TNDiff /Encoding << /Differences [65 /A /B /space /C] >> >>',
        streamObject('', content, false),
      ]);
      const text = await extractTextFromFile(pdfFile(buf, 'differences.pdf'));
      assert.equal(text, 'AB C');
    },
  },
  {
    name: 'parseCvText: pasted LinkedIn profile text fills every section',
    run: () => {
      const text = [
        'Ayesha Khan',
        'Product Designer',
        'Karachi, Pakistan',
        'Contact info',
        'linkedin.com/in/ayeshakhan',
        'ayesha.khan@example.com',
        '',
        'About',
        'Product designer with four years of experience shipping mobile and web products.',
        '',
        'Experience',
        'Product Designer',
        'Northstar Labs · Full-time',
        'Jan 2022 - Present',
        'Karachi, Pakistan',
        '- Redesigned onboarding for a savings app, lifting activation by 23%.',
        '- Built a 60-component design system used by three squads.',
        '',
        'Junior Designer',
        'Trellis Studio · Full-time',
        'Jun 2020 - Dec 2021',
        'Karachi, Pakistan',
        '- Delivered 18 client websites from wireframe to hand-off.',
        '',
        'Education',
        'BSc Computer Science',
        'University of Karachi',
        '2016 - 2020',
        '',
        'Skills',
        'Product Design · User Research · Figma · Design Systems',
      ].join('\n');
      const parsed = parseCvText(text);
      assert.equal(parsed.name, 'Ayesha Khan');
      assert.equal(parsed.headline, 'Product Designer');
      assert.equal(parsed.email, 'ayesha.khan@example.com');
      assert.equal(parsed.location, 'Karachi, Pakistan');
      assert.equal(parsed.website, 'linkedin.com/in/ayeshakhan');
      assert.match(parsed.summary ?? '', /Product designer with four years/);
      assert.equal(parsed.skills, 'Product Design, User Research, Figma, Design Systems');
      assert.equal(parsed.experience?.length, 2);
      assert.equal(parsed.experience?.[0]?.role, 'Product Designer');
      assert.equal(parsed.experience?.[0]?.company, 'Northstar Labs');
      assert.equal(parsed.experience?.[0]?.period, 'Jan 2022 - Present');
      assert.match(parsed.experience?.[0]?.bullets ?? '', /Redesigned onboarding/);
      assert.doesNotMatch(parsed.experience?.[0]?.bullets ?? '', /Karachi/);
      assert.equal(parsed.experience?.[1]?.company, 'Trellis Studio');
      assert.equal(parsed.education?.[0]?.degree, 'BSc Computer Science');
      assert.equal(parsed.education?.[0]?.school, 'University of Karachi');
    },
  },
  {
    name: 'parseCvText: old website CV text keeps education line out of location',
    run: () => {
      const text = [
        'JOHN SMITH',
        'Software Engineer',
        'john.smith@example.com | +1 415 555 0132 | linkedin.com/in/johnsmith',
        '',
        'SUMMARY',
        'Backend engineer with 6 years of experience building APIs.',
        '',
        'WORK EXPERIENCE',
        'Senior Engineer at Acme Corp',
        '2021 - Present',
        '- Led a team of four engineers.',
        '- Cut API latency by 40%.',
        '',
        'Software Engineer | Beta LLC',
        '2018 - 2021',
        '- Built billing services in Node.js.',
        '',
        'EDUCATION',
        'BS Computer Science, MIT',
        '2014 - 2018',
        '',
        'SKILLS',
        'Node.js, TypeScript, AWS, Postgres',
      ].join('\n');
      const parsed = parseCvText(text);
      assert.equal(parsed.name, 'JOHN SMITH');
      assert.equal(parsed.email, 'john.smith@example.com');
      assert.equal(parsed.phone, '+1 415 555 0132');
      assert.equal(parsed.location, undefined);
      assert.equal(parsed.experience?.[0]?.role, 'Senior Engineer');
      assert.equal(parsed.experience?.[0]?.company, 'Acme Corp');
      assert.equal(parsed.experience?.[1]?.company, 'Beta LLC');
      assert.equal(parsed.education?.[0]?.degree, 'BS Computer Science');
      assert.equal(parsed.education?.[0]?.school, 'MIT');
      assert.equal(parsed.skills, 'Node.js, TypeScript, AWS, Postgres');
    },
  },
];

let failed = 0;
for (const test of tests) {
  try {
    await Promise.resolve(test.run());
    console.log(`PASS cv-import test: ${test.name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL cv-import test: ${test.name}\n  ${error?.stack ?? error}`);
  }
}
if (failed) {
  console.error(`\n${failed} of ${tests.length} cv-import tests failed.`);
  process.exit(1);
}
console.log(`\nAll ${tests.length} cv-import tests passed. No network used.`);
