import defaults from './portal-content.json';

import { STUDY_AREAS, type StudyArea } from './study-areas';
import { resultBoards, tokenBoards, type ResultBoard, type TokenBoard } from './result-services';

export type PortalExam = 'WAEC' | 'NECO' | 'JAMB';
export type DirectorySubject = { code: string; name: string; area: StudyArea };
export type PortalContent = Omit<typeof defaults, 'popular'> & { popular: Record<PortalExam, DirectorySubject[]> };
export const portalExams: PortalExam[] = ['JAMB', 'WAEC', 'NECO'];
export const publishedContent: PortalContent = parsePortalContent(defaults);
const draftKey = 'kindness-portal-draft-v1';

export function parsePortalContent(value: unknown): PortalContent {
  if (!value || typeof value !== 'object') throw new Error('Choose a valid portal JSON file.');
  const data = value as PortalContent;
  if (data.version !== 1) throw new Error('This portal file version is unsupported.');
  const string = (input: unknown, max = 240) => {
    if (typeof input !== 'string' || !input.trim() || input.length > max) throw new Error('A text field is missing or too long.');
    return input.trim();
  };
  const boolean = (input: unknown) => {
    if (typeof input !== 'boolean') throw new Error('A display setting is missing.');
    return input;
  };
  const email = data.settings?.supportEmail;
  if (typeof email !== 'string' || (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254))) throw new Error('Enter a valid support email or leave it empty.');
  const accent = data.settings?.accent;
  if (typeof accent !== 'string' || !/^#[0-9a-f]{6}$/i.test(accent)) throw new Error('Choose a six-digit colour.');
  const directory = (board: PortalExam): DirectorySubject[] => {
    const rows = data.popular?.[board];
    if (!Array.isArray(rows) || rows.length > 30) throw new Error('Each subject directory must contain up to 30 entries.');
    const seen = new Set<string>();
    return rows.map(row => {
      const code = string(row?.code, 20).toUpperCase();
      if (!/^[A-Z0-9_-]+$/.test(code) || seen.has(code) || !STUDY_AREAS.includes(row?.area)) throw new Error('Subject codes must be unique and areas valid.');
      seen.add(code);
      return { code, name: string(row?.name, 90), area: row.area };
    });
  };
  const token = (board: TokenBoard) => {
    const item = data.services?.tokens?.[board];
    const price = item?.displayPrice;
    if (typeof price !== 'string' || (price && !/^\d{1,7}(\.\d{1,2})?$/.test(price))) throw new Error('Display prices must be blank or valid naira amounts.');
    return { visible: boolean(item?.visible), displayPrice: price };
  };
  const checkBoards = Object.fromEntries(resultBoards.map(board => [board, boolean(data.services?.checkBoards?.[board])])) as Record<ResultBoard, boolean>;
  return {
    version: 1,
    landing: {
      announcement: string(data.landing?.announcement, 80), announcementDetail: string(data.landing?.announcementDetail, 120),
      headline: string(data.landing?.headline, 100), description: string(data.landing?.description),
      showPopular: boolean(data.landing?.showPopular), showHowItWorks: boolean(data.landing?.showHowItWorks), showOffline: boolean(data.landing?.showOffline)
    },
    exams: { WAEC: string(data.exams?.WAEC, 90), NECO: string(data.exams?.NECO, 90), JAMB: string(data.exams?.JAMB, 90) },
    popular: { JAMB: directory('JAMB'), WAEC: directory('WAEC'), NECO: directory('NECO') },
    services: { showTokens: boolean(data.services?.showTokens), showChecking: boolean(data.services?.showChecking), showJamb: boolean(data.services?.showJamb),
      tokens: Object.fromEntries(tokenBoards.map(board => [board, token(board)])) as PortalContent['services']['tokens'], checkBoards,
      showVtu: boolean(data.services?.showVtu) },
    dashboard: {
      headline: string(data.dashboard?.headline, 100), description: string(data.dashboard?.description),
      showExams: boolean(data.dashboard?.showExams), showServices: boolean(data.dashboard?.showServices), showActivity: boolean(data.dashboard?.showActivity)
    },
    settings: { siteName: string(data.settings?.siteName, 40), accent, supportEmail: email.trim() }
  };
}

export function displayNaira(price: string): string {
  return price ? new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(Number(price)) : '';
}

export function readDraft(): PortalContent | null {
  try {
    const raw = localStorage.getItem(draftKey);
    return raw ? parsePortalContent(JSON.parse(raw)) : null;
  } catch { return null; }
}

export function saveDraft(content: PortalContent): boolean {
  try { localStorage.setItem(draftKey, JSON.stringify(content)); return true; } catch { return false; }
}

export function portalJson(content: PortalContent) {
  return JSON.stringify(parsePortalContent(content), null, 2) + '\n';
}
