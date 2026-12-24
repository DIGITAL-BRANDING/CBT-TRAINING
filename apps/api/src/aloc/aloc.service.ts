import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ImportService } from '../import/import.service';
import { AlocImportDto, AlocQuestionsDto } from './aloc.dto';

type JsonObject = Record<string, unknown>;
type AlocQuestion = { id?: string; text?: string; options?: Record<string, string> | Array<{ label?: string; text?: string }>; correctAnswer?: string; examType?: string; subject?: string; year?: number; metadata?: JsonObject; provenance?: JsonObject };
function object(value: unknown): JsonObject { return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {}; }
function csvCell(value: unknown) { const text = String(value ?? ''); return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text; }
function optionRows(value: AlocQuestion['options']) {
  if (Array.isArray(value)) return value.flatMap((row, index) => { const text = typeof row?.text === 'string' ? row.text : ''; return text ? [{ label: String(row.label || String.fromCharCode(65 + index)).toUpperCase(), text }] : []; });
  const options = object(value);
  return ['a', 'b', 'c', 'd', 'e'].flatMap(key => {
    const value = options[key] ?? options[key.toUpperCase()];
    return typeof value === 'string' && value.trim() ? [{ label: key.toUpperCase(), text: value }] : [];
  });
}
function normaliseQuestion(value: unknown) {
  const row = object(value) as AlocQuestion;
  return { id: typeof row.id === 'string' ? row.id : null, text: typeof row.text === 'string' ? row.text : '', options: optionRows(row.options), correctAnswer: typeof row.correctAnswer === 'string' ? row.correctAnswer.toUpperCase() : null, examType: typeof row.examType === 'string' ? row.examType.toUpperCase() : '', subject: typeof row.subject === 'string' ? row.subject : '', year: Number.isInteger(row.year) ? row.year : null, metadata: object(row.metadata), provenance: object(row.provenance) };
}

@Injectable()
export class AlocService {
  constructor(private readonly importer: ImportService) {}
  get configured() { return Boolean(process.env.ALOC_API_KEY?.trim()); }
  private baseUrl() { return (process.env.ALOC_API_BASE_URL || 'https://dev.aloc.com.ng/api/v1').replace(/\/$/, ''); }

  private async request(query: AlocQuestionsDto) {
    if (!this.configured) throw new ServiceUnavailableException('ALOC_API_KEY is not configured on the API service.');
    if (!query.subject && !query.examType && !query.year) throw new BadRequestException('Choose at least one ALOC filter: subject, exam type or year.');
    const params = new URLSearchParams();
    if (query.subject) params.set('subject', query.subject.trim());
    if (query.examType) params.set('examType', query.examType);
    if (query.year) params.set('year', String(query.year));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.cursor) params.set('cursor', query.cursor);
    params.set('contentSource', query.contentSource || 'historical');
    const response = await fetch(this.baseUrl() + '/questions?' + params.toString(), { headers: { 'X-API-Key': process.env.ALOC_API_KEY!.trim(), Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    const body = await response.json().catch(() => null);
    if (!response.ok) { const message = object(body).message; throw new ServiceUnavailableException(typeof message === 'string' ? 'ALOC: ' + message : 'ALOC returned HTTP ' + response.status + '.'); }
    const root = object(body);
    return { items: Array.isArray(root.data) ? root.data.map(normaliseQuestion) : [], pagination: object(root.pagination), meta: object(root.meta) };
  }

  preview(query: AlocQuestionsDto) { return this.request(query); }

  async importPage(actorId: string, dto: AlocImportDto) {
    const result = await this.request(dto);
    const rows = result.items.filter(item => item.text && item.subject && item.examType && item.options.length >= 2 && item.correctAnswer);
    if (!rows.length) throw new BadRequestException('ALOC returned no importable multiple-choice questions for these filters.');
    const csv = ['exam_body,subject,question,option_a,option_b,option_c,option_d,option_e,correct,year,external_id,source,topic,difficulty', ...rows.map(item => [item.examType, item.subject, item.text, ...['A', 'B', 'C', 'D', 'E'].map(label => item.options.find(option => option.label === label)?.text || ''), item.correctAnswer, item.year || '', item.id || '', 'ALOC', typeof item.metadata.topic === 'string' ? item.metadata.topic : '', this.difficulty(item.metadata.difficultyScore)].map(csvCell).join(','))].join('\n');
    const report = await this.importer.importQuestions({ originalname: 'aloc-questions.csv', buffer: Buffer.from(csv, 'utf8') }, actorId, { commit: dto.commit === true, publish: dto.publish === true, strict: dto.strict !== false });
    return { ...report, source: 'ALOC', fetched: result.items.length, importedCandidates: rows.length, pagination: result.pagination, meta: result.meta };
  }

  private difficulty(value: unknown) { const score = Number(value); if (Number.isFinite(score) && score <= 2) return 'EASY'; if (Number.isFinite(score) && score >= 4) return 'HARD'; return 'MEDIUM'; }
}
