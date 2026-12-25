type SlipField = { label: string; value: string };

const OMIT_KEYS = /^(status|success|message|respcode|responsecode|respmsg|responsemessage|pdf|pdfbase64|filebase64|slipbase64|contenttype|reference|providerreference|requestreference|requestid|authorization|token|secret|password|rawresponse)$/;
const WRAPPER_KEYS = new Set(['data', 'result', 'details', 'verification', 'user_data', 'userdata', 'identity']);

function readableLabel(value: string) {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_.-]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/\b[a-z]/g, letter => letter.toUpperCase()).replace(/\b(Bvn|Nin|Ngn|Dob|Lga)\b/g, word => word.toUpperCase());
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(displayValue).filter(Boolean).join(', ');
  return '';
}

function flattenFields(value: unknown, path: string[] = [], rows: SlipField[] = [], depth = 0): SlipField[] {
  if (depth > 7 || !value || typeof value !== 'object' || Array.isArray(value)) return rows;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (OMIT_KEYS.test(normalized) || /photo|image|selfie|fingerprint|base64|binary|signature|encrypted/.test(normalized)) continue;
    const nextPath = WRAPPER_KEYS.has(normalized) ? path : [...path, readableLabel(key)];
    const text = displayValue(child);
    if (text) rows.push({ label: nextPath.join(' · ') || readableLabel(key), value: text.slice(0, 500) });
    else if (child && typeof child === 'object') flattenFields(child, nextPath, rows, depth + 1);
    if (rows.length >= 60) return rows;
  }
  return rows;
}

function ascii(value: string) {
  return value.replace(/[ɓƁ]/g, 'b').replace(/[ɗƊ]/g, 'd').replace(/[ƙƘ]/g, 'k').replace(/[ƴƳ]/g, 'y')
    .replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, '?');
}

function pdfText(value: string) {
  return '(' + ascii(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)') + ')';
}

function wrap(value: string, max = 56) {
  const words = ascii(value).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (word.length > max) {
      if (line) lines.push(line);
      line = '';
      for (let i = 0; i < word.length; i += max) lines.push(word.slice(i, i + max));
    } else if (!line) line = word;
    else if (line.length + word.length + 1 <= max) line += ' ' + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function rectangle(x: number, y: number, width: number, height: number, color: string) {
  return `q ${color} rg ${x} ${y} ${width} ${height} re f Q\n`;
}

function line(x1: number, y1: number, x2: number, y2: number, color = '0.83 0.86 0.91') {
  return `q ${color} RG 0.6 w ${x1} ${y1} m ${x2} ${y2} l S Q\n`;
}

function text(x: number, y: number, size: number, value: string, font = 'F1', color = '0.12 0.17 0.27') {
  return `BT ${color} rg /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm ${pdfText(value)} Tj ET\n`;
}

function tableHeader(commands: string[], y: number) {
  commands.push(rectangle(48, y - 24, 499, 24, '0.91 0.94 0.97'));
  commands.push(text(59, y - 16, 9, 'VERIFICATION DETAIL', 'F2', '0.25 0.32 0.43'));
  commands.push(text(232, y - 16, 9, 'RESULT', 'F2', '0.25 0.32 0.43'));
  commands.push(line(221, y - 24, 221, y, '0.80 0.84 0.89'));
}

function addPdfPage(
  objects: string[],
  content: string,
  pageObjectId: number,
  streamObjectId: number,
) {
  const streamLength = Buffer.byteLength(content, 'latin1');
  objects[pageObjectId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObjectId} 0 R >>`;
  objects[streamObjectId] = `<< /Length ${streamLength} >>\nstream\n${content}endstream`;
}

function assemblePdf(pageCount: number, pageStreams: string[]) {
  const objects: string[] = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  const pageIds = pageStreams.map((_, index) => 5 + index * 2);
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pageStreams.forEach((stream, index) => addPdfPage(objects, stream, pageIds[index], pageIds[index] + 1));
  let output = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(output, 'latin1');
    output += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(output, 'latin1');
  output += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) output += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  output += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(output, 'latin1');
}

export function createVerificationSlipPdf(input: {
  kind: 'BVN' | 'NIN';
  tier?: string;
  reference?: string | null;
  completedAt?: Date;
  providerResult: unknown;
}) {
  const rows = flattenFields(input.providerResult);
  const idIndex = rows.findIndex(row => new RegExp(`\\b${input.kind}\\b`, 'i').test(row.label));
  const identifier = idIndex >= 0 ? rows[idIndex] : undefined;
  const premium = input.tier?.toLowerCase() === 'premium';
  if (premium && idIndex >= 0) rows.splice(idIndex, 1);
  const findValue = (label: string) => rows.find(row => row.label.toLowerCase().includes(label))?.value || '';
  const fullName = [findValue('first name'), findValue('middle name'), findValue('last name')].filter(Boolean).join(' ');
  const birthDate = findValue('date of birth') || findValue('dob');
  const gender = findValue('gender');
  const pageStreams: string[] = [];
  let commands: string[] = [];
  let y = 0;
  let pageNumber = 0;

  const startPage = (first: boolean) => {
    pageNumber++;
    commands = [];
    commands.push(rectangle(0, 760, 595, 82, '0.06 0.12 0.25'));
    commands.push(text(48, 811, 18, 'Kindness One', 'F2', '1 1 1'));
    commands.push(text(48, 785, 11, `${input.kind} VERIFICATION SLIP${input.tier ? ' - ' + input.tier.toUpperCase() : ''}`, 'F2', '0.80 0.87 1'));
    commands.push(text(48, 733, 18, `${input.kind} verification result`, 'F2'));
    commands.push(text(48, 713, 9, 'Printable verification record generated from the K-Tech response.', 'F1', '0.38 0.43 0.52'));
    if (first) {
      commands.push(rectangle(48, 678, 98, 22, '0.87 0.96 0.91'));
      commands.push(text(60, 686, 9, 'VERIFICATION COMPLETE', 'F2', '0.11 0.43 0.28'));
      if (input.reference) commands.push(text(48, 657, 9, 'Provider reference: ' + input.reference.slice(0, 72), 'F1', '0.32 0.37 0.46'));
      commands.push(text(48, 641, 9, 'Completed: ' + (input.completedAt ?? new Date()).toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) + ' UTC', 'F1', '0.32 0.37 0.46'));
      y = 619;
      if (premium && identifier) {
        commands.push(rectangle(48, 538, 499, 74, '0.06 0.12 0.25'));
        commands.push(text(63, 595, 8, `${input.kind} PREMIUM VERIFICATION CARD`, 'F2', '0.75 0.83 0.97'));
        commands.push(text(63, 570, 19, identifier.value.slice(0, 36), 'F2', '1 1 1'));
        if (fullName) commands.push(text(63, 550, 9, fullName.slice(0, 48), 'F2', '0.88 0.91 0.96'));
        const secondary = [birthDate, gender].filter(Boolean).join('  |  ');
        if (secondary) commands.push(text(365, 550, 8, secondary.slice(0, 35), 'F1', '0.88 0.91 0.96'));
        y = 522;
      }
    } else {
      commands.push(text(48, 737, 9, 'Provider reference: ' + (input.reference || 'Not supplied'), 'F1', '0.32 0.37 0.46'));
      y = 711;
    }
    commands.push(text(48, y, 11, 'Personal information', 'F2'));
    y -= 8;
    tableHeader(commands, y);
    y -= 24;
  };

  startPage(true);
  const detailRows = rows.length ? rows : [{ label: 'Verification result', value: 'K-Tech confirmed this verification.' }];
  for (const row of detailRows) {
    const valueLines = wrap(row.value, 51).slice(0, 5);
    const rowHeight = Math.max(26, valueLines.length * 12 + 10);
    if (y - rowHeight < 52) {
      pageStreams.push(commands.join('') + text(48, 29, 8, `Kindness One - Private identity record - Page ${pageNumber}`, 'F1', '0.48 0.52 0.60'));
      startPage(false);
    }
    commands.push(rectangle(48, y - rowHeight, 173, rowHeight, '0.97 0.98 0.99'));
    commands.push(rectangle(221, y - rowHeight, 326, rowHeight, '1 1 1'));
    commands.push(line(48, y - rowHeight, 547, y - rowHeight));
    commands.push(line(221, y - rowHeight, 221, y));
    commands.push(text(59, y - 17, 9, wrap(row.label, 27)[0] || '', 'F2', '0.30 0.35 0.44'));
    valueLines.forEach((valueLine, index) => commands.push(text(232, y - 17 - index * 12, 9, valueLine, 'F1', '0.13 0.17 0.24')));
    y -= rowHeight;
  }
  pageStreams.push(commands.join('') + text(48, 29, 8, `Kindness One - Private identity record - Page ${pageNumber}`, 'F1', '0.48 0.52 0.60'));
  return assemblePdf(pageStreams.length, pageStreams);
}
