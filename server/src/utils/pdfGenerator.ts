/**
 * Lightweight, zero-dependency multi-page PDF 1.4 generator for authorized
 * Doctor-exclusive Patient Summary and Consultation Clinical Reports.
 */

function escapePdfText(input: string): string {
  return String(input || '')
    .replace(/[^\x20-\x7E]/g, (ch) => {
      // Transliterate common symbols cleanly for standard WinAnsi Helvetica
      if (ch === '•') return '-';
      if (ch === '°') return ' deg ';
      if (ch === '—' || ch === '–') return '-';
      return '?';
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
