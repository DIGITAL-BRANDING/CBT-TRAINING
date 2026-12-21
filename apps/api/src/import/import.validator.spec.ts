import { fingerprint, missingHeaders, normalizeHeader, validateRow } from './import.validator';

const good = {
  exam_body: 'jamb', subject: 'MTH', question: 'Solve for x: 2x + 5 = 17.',
  option_a: '4', option_b: '5', option_c: '6', option_d: '7', correct: 'c',
};

describe('import validator', () => {
  it('accepts a valid row and normalises it', () => {
    const r = validateRow(good);
    expect(r.ok).toBe(true);
    expect(r.value.examBody).toBe('JAMB');
    expect(r.value.options).toHaveLength(4);
    expect(r.value.options.find((o) => o.isCorrect).label).toBe('C');
    expect(r.value.difficulty).toBe('MEDIUM');
  });

  it('rejects a correct letter that points to an empty option', () => {
    const r = validateRow({ ...good, correct: 'E' });
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/empty option/);
  });

  it('rejects gaps, duplicate options and bad years', () => {
    expect(validateRow({ ...good, option_c: '', option_d: '7' }).errors.join()).toMatch(/without gaps/);
    expect(validateRow({ ...good, option_b: '4' }).errors.join()).toMatch(/different/);
    expect(validateRow({ ...good, year: '1900' }).errors.join()).toMatch(/year/);
  });

  it('reports every problem in one row', () => {
    const r = validateRow({ exam_body: '', subject: '', question: 'x', option_a: 'a', option_b: '', correct: 'Z' });
    expect(r.errors.length).toBeGreaterThanOrEqual(5);
  });

  it('detects missing headers and normalises header names', () => {
    expect(normalizeHeader(' Option A ')).toBe('option_a');
    expect(missingHeaders(['exam_body', 'subject'])).toEqual(['question', 'option_a', 'option_b', 'correct']);
  });

  it('fingerprint ignores case and spacing but not year', () => {
    const a = fingerprint('JAMB', 'MTH', 2019, 'Solve  for x');
    expect(a).toBe(fingerprint('JAMB', 'MTH', 2019, 'solve for X'));
    expect(a).not.toBe(fingerprint('JAMB', 'MTH', 2020, 'Solve for x'));
  });
});
