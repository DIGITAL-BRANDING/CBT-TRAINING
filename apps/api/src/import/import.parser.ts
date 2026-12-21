import { BadRequestException } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import * as ExcelJS from 'exceljs';
import { normalizeHeader, RawRow } from './import.validator';

export interface ParsedFile {
  headers: string[];
  rows: { rowNumber: number; data: RawRow }[]; // rowNumber = line/row in the file (header is row 1)
}

export async function parseUpload(filename: string, buffer: Buffer): Promise<ParsedFile> {
  const name = filename.toLowerCase();
  if (name.endsWith('.csv')) return parseCsv(buffer);
  if (name.endsWith('.xlsx')) return parseXlsx(buffer);
  throw new BadRequestException('Unsupported file type. Upload a .csv or .xlsx file');
}

function build(records: { rowNumber: number; cells: string[] }[]): ParsedFile {
  if (!records.length) throw new BadRequestException('The file is empty');
  const headers = records[0].cells.map(normalizeHeader);
  const rows = records.slice(1).map(({ rowNumber, cells }) => ({
    rowNumber,
    data: Object.fromEntries(headers.map((h, i) => [h, (cells[i] ?? '').toString()])) as RawRow,
  }));
  return { headers, rows };
}

function parseCsv(buffer: Buffer): ParsedFile {
  let out: { record: string[]; info: { lines: number } }[];
  try {
    out = parse(buffer, { bom: true, skip_empty_lines: true, relax_column_count: true, trim: true, info: true });
  } catch (e) {
    throw new BadRequestException('Could not read the CSV file: ' + (e as Error).message);
  }
  return build(out.map((r) => ({ rowNumber: r.info.lines, cells: r.record })));
}

async function parseXlsx(buffer: Buffer): Promise<ParsedFile> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as any);
  } catch {
    throw new BadRequestException('Could not read the Excel file');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new BadRequestException('The workbook has no sheets');
  const cols = ws.columnCount;
  const records: { rowNumber: number; cells: string[] }[] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    for (let c = 1; c <= cols; c++) cells.push(row.getCell(c).text ?? '');
    if (cells.some((x) => x.trim())) records.push({ rowNumber: row.number, cells });
  });
  return build(records);
}
