/**
 * Lightweight, zero-dependency multi-page PDF 1.4 & UTF-8 HTML generator for authorized
 * Doctor-exclusive Patient Summary and Consultation Clinical Reports.
 */

const DEVANAGARI_ROMAN_MAP: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'अं': 'am', 'अः': 'ah',
  'क': 'ka', 'ख': 'kha', 'ग': 'ga', 'घ': 'gha', 'ङ': 'nga',
  'च': 'cha', 'छ': 'chha', 'ज': 'ja', 'झ': 'jha', 'ञ': 'nya',
  'ट': 'ta', 'ठ': 'tha', 'ड': 'da', 'ढ': 'dha', 'ण': 'na',
  'त': 'ta', 'थ': 'tha', 'द': 'da', 'ध': 'dha', 'न': 'na',
  'प': 'pa', 'फ': 'pha', 'ब': 'ba', 'भ': 'bha', 'म': 'ma',
  'य': 'ya', 'र': 'ra', 'ल': 'la', 'व': 'va', 'श': 'sha', 'ष': 'sha', 'स': 'sa', 'ह': 'ha',
  'ळ': 'la', 'क्ष': 'ksha', 'ज्ञ': 'gya',
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ः': 'h', 'ँ': 'n', '्': '',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '।': '.', '॥': '.',
};

const MATRA_CHARS = new Set(['ा', 'ि', 'ी', 'ु', 'ू', 'ृ', 'े', 'ै', 'ो', 'ौ', '्']);

function transliterateDevanagariForPdf(input: string): string {
  const chars = Array.from(input);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const mapped = DEVANAGARI_ROMAN_MAP[ch];
    if (mapped !== undefined) {
      const next = chars[i + 1];
      // Strip inherent trailing 'a' when followed by a matra or halant
      if (mapped.endsWith('a') && mapped.length >= 2 && next && MATRA_CHARS.has(next)) {
        out += mapped.slice(0, -1);
      } else {
        out += mapped;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function escapePdfText(input: string): string {
  const normalized = transliterateDevanagariForPdf(String(input || ''));
  return normalized
    .replace(/[^\x20-\x7E]/g, (ch) => {
      // Transliterate common symbols cleanly for standard WinAnsi Helvetica
      if (ch === '•') return '-';
      if (ch === '°') return ' deg ';
      if (ch === '—' || ch === '–') return '-';
      if (ch === '✓') return '[OK]';
      return ' ';
    })
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLine(text: string, maxChars = 90): string[] {
  const raw = String(text || '').trim();
  if (!raw) return [''];
  const words = raw.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface PdfSection {
  heading: string;
  lines: string[];
}

export function buildClinicalPdf(params: {
  title: string;
  subtitle: string;
  clinicLine: string;
  metaLine: string;
  confidentialityNotice: string;
  sections: PdfSection[];
}): Buffer {
  const PAGE_HEIGHT = 792;
  const START_Y = 748;
  const BOTTOM_Y = 58;
  const MARGIN_X = 48;

  type DrawCmd = { text: string; y: number; font: 'F1' | 'F2'; size: number; colorRgb: string };
  const pages: DrawCmd[][] = [[]];
  let currentPage = pages[0]!;
  let y = START_Y;

  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_Y) {
      currentPage = [];
      pages.push(currentPage);
      y = START_Y;
    }
  };

  // Header block on page 1
  currentPage.push({ text: params.title, y, font: 'F2', size: 15, colorRgb: '0.043 0.176 0.243' });
  y -= 18;
  currentPage.push({ text: params.subtitle, y, font: 'F1', size: 10, colorRgb: '0.28 0.33 0.41' });
  y -= 14;
  currentPage.push({ text: params.clinicLine, y, font: 'F2', size: 9.5, colorRgb: '0.05 0.46 0.43' });
  y -= 13;
  currentPage.push({ text: params.metaLine, y, font: 'F1', size: 8.5, colorRgb: '0.35 0.40 0.48' });
  y -= 14;

  for (const nl of wrapLine(`NOTICE: ${params.confidentialityNotice}`, 96)) {
    currentPage.push({ text: nl, y, font: 'F1', size: 8, colorRgb: '0.55 0.15 0.15' });
    y -= 11;
  }
  y -= 8;

  for (const sec of params.sections) {
    ensureSpace(34);
    currentPage.push({ text: sec.heading.toUpperCase(), y, font: 'F2', size: 10.5, colorRgb: '0.06 0.30 0.50' });
    y -= 14;

    if (sec.lines.length === 0) {
      ensureSpace(14);
      currentPage.push({ text: '  - None recorded', y, font: 'F1', size: 9, colorRgb: '0.45 0.50 0.58' });
      y -= 13;
    } else {
      for (const rawLine of sec.lines) {
        const wrapped = wrapLine(rawLine, 92);
        for (const wl of wrapped) {
          ensureSpace(14);
          currentPage.push({ text: wl, y, font: 'F1', size: 9, colorRgb: '0.12 0.15 0.20' });
          y -= 12.5;
        }
      }
    }
    y -= 8;
  }

  // Build PDF Objects: 1=Catalog, 2=Pages, 3=F1(Helvetica), 4=F2(Helvetica-Bold), then alternating Content + Page objects
  const totalPages = pages.length;
  const pageObjIds: number[] = [];
  const objects: string[] = [];

  // Placeholder slots 1..4
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(''); // Filled after pages are known
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  pages.forEach((cmds, pageIdx) => {
    const contentLines: string[] = ['BT'];
    for (const c of cmds) {
      contentLines.push(`${c.colorRgb} rg /${c.font} ${c.size} Tf 1 0 0 1 ${MARGIN_X} ${c.y.toFixed(1)} Tm (${escapePdfText(c.text)}) Tj`);
    }
    // Footer
    contentLines.push(
      `0.45 0.50 0.58 rg /F1 8 Tf 1 0 0 1 ${MARGIN_X} 28 Tm (${escapePdfText(
        `Electropathy AI Authorized Clinical Report | Page ${pageIdx + 1} of ${totalPages}`
      )}) Tj`
    );
    contentLines.push('ET');
    const stream = contentLines.join('\n');

    const contentObjId = objects.length + 1;
    objects.push(`<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`);

    const pageObjId = objects.length + 1;
    pageObjIds.push(pageObjId);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
  });

  objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${totalPages} >>`;

  // Serialize PDF with accurate byte offsets
  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let bytePos = Buffer.byteLength(chunks[0]!, 'utf8');

  objects.forEach((body, idx) => {
    offsets.push(bytePos);
    const entry = `${idx + 1} 0 obj\n${body}\nendobj\n`;
    chunks.push(entry);
    bytePos += Buffer.byteLength(entry, 'utf8');
  });

  const xrefOffset = bytePos;
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i++) {
    chunks.push(`${String(offsets[i]!).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return Buffer.from(chunks.join(''), 'utf8');
}

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a UTF-8 print-ready HTML clinical report supporting full Devanagari (Hindi/Marathi)
 * alongside English so clinicians can print or save crisp multilingual PDFs.
 */
export function buildClinicalHtml(params: {
  title: string;
  subtitle: string;
  clinicLine: string;
  metaLine: string;
  confidentialityNotice: string;
  sections: PdfSection[];
}): string {
  const sectionHtml = params.sections
    .map(
      (sec) => `
      <section style="margin-bottom:16px;">
        <h2 style="font-size:13px;text-transform:uppercase;color:#0F4C81;border-bottom:1px solid #CBD5E1;padding-bottom:4px;margin:0 0 8px;">${escapeHtml(sec.heading)}</h2>
        ${
          sec.lines.length === 0
            ? '<p style="color:#64748B;font-size:12px;margin:0;">- None recorded</p>'
            : `<ul style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.55;">${sec.lines
                .map((l) => `<li>${escapeHtml(l)}</li>`)
                .join('')}</ul>`
        }
      </section>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&display=swap" rel="stylesheet" />
</head>
<body style="font-family:'Noto Sans Devanagari','Inter',sans-serif;color:#0F172A;margin:28px;max-width:780px;">
  <h1 style="margin:0 0 4px;font-size:18px;color:#0B2D3E;">${escapeHtml(params.title)}</h1>
  <div style="font-size:12.5px;color:#475569;margin-bottom:4px;">${escapeHtml(params.subtitle)}</div>
  <div style="font-size:12.5px;font-weight:700;color:#0F766E;margin-bottom:4px;">${escapeHtml(params.clinicLine)}</div>
  <div style="font-size:11px;color:#64748B;margin-bottom:10px;">${escapeHtml(params.metaLine)}</div>
  <div style="font-size:11px;color:#881337;background:#FFF1F2;border:1px solid #FECDD3;padding:8px 10px;border-radius:8px;margin-bottom:16px;">
    <strong>NOTICE:</strong> ${escapeHtml(params.confidentialityNotice)}
  </div>
  ${sectionHtml}
</body>
</html>`;
}
