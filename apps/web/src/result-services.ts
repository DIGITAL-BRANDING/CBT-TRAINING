export const resultBoards = ['WAEC', 'NECO', 'NABTEB', 'JAMB', 'NBAIS'] as const;
export type ResultBoard = typeof resultBoards[number];
export type TokenBoard = 'WAEC' | 'NECO' | 'NABTEB' | 'NBAIS';
export const tokenBoards: TokenBoard[] = ['WAEC', 'NECO', 'NABTEB', 'NBAIS'];

export const resultResources: Record<ResultBoard, { result: string; token?: string }> = {
  WAEC: { result: 'https://www.waecdirect.org/default.aspx?lang=en', token: 'https://www.waecdirect.org/default.aspx?lang=en' },
  NECO: { result: 'https://results.neco.gov.ng/', token: 'https://results.neco.gov.ng/' },
  NABTEB: { result: 'https://student.nabteb.gov.ng/exams/results', token: 'https://epins.nabteb.gov.ng/' },
  JAMB: { result: 'https://efacility.jamb.gov.ng/account/' },
  NBAIS: { result: 'https://resultchecker.nbais.com.ng/', token: 'https://payments.nbais.com.ng/payments' },
};

export const boardImages: Record<ResultBoard, { logo: string; sample?: string }> = {
  WAEC: { logo: '/images/results/waec-logo.png', sample: '/images/results/waec-card.png' },
  NECO: { logo: '/images/results/neco-logo.png', sample: '/images/results/neco-card.png' },
  NABTEB: { logo: '/images/results/nabteb-logo.png', sample: '/images/results/nabteb-card.png' },
  JAMB: { logo: '/images/results/jamb-logo.png' },
  NBAIS: { logo: '/images/results/nbais-logo.png', sample: '/images/results/nbais-card.png' },
};

export function isResultBoard(value: string | undefined): value is ResultBoard {
  return resultBoards.some(board => board === value);
}

export function isTokenBoard(value: string | undefined): value is TokenBoard {
  return tokenBoards.some(board => board === value);
}

export const tokenPath = (board: TokenBoard) => '#/services/token/' + board;
export const checkPath = (board?: ResultBoard) => '#/services/check' + (board ? '/' + board : '');
