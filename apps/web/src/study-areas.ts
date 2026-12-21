import type { StudyTrack, Subject } from './types';

export const STUDY_AREAS = ['SCIENCE', 'ARTS', 'COMMERCE', 'TECHNICAL', 'VOCATIONAL', 'OTHER', 'ALL'] as const;
export type StudyArea = typeof STUDY_AREAS[number];
export interface PracticePreset { subject?: string; area?: StudyArea }

export const AREA_DETAILS: Record<StudyArea, { title: string; description: string; icon: string }> = {
  SCIENCE: { title: 'Science', description: 'Physics, Chemistry, Biology and more', icon: 'flask' },
  ARTS: { title: 'Arts & Humanities', description: 'Literature, Government, languages and more', icon: 'book' },
  COMMERCE: { title: 'Commerce & Business', description: 'Accounting, Economics, Commerce and more', icon: 'briefcase' },
  TECHNICAL: { title: 'Technical', description: 'Technical Drawing, construction and more', icon: 'tool' },
  VOCATIONAL: { title: 'Vocational & Trade', description: 'Practical and trade subjects', icon: 'layers' },
  OTHER: { title: 'Other subjects', description: 'Subjects without a study area', icon: 'grid' },
  ALL: { title: 'All subjects', description: 'Browse every available subject', icon: 'grid' },
};

export function hasStudyAreas(exam: string) { return exam === 'WAEC' || exam === 'NECO'; }
export function isGeneral(subject: Subject) { return subject.tracks?.includes('GENERAL') ?? false; }
export function subjectsForArea(subjects: Subject[], area: StudyArea | ''): Subject[] {
  if (!area) return [];
  if (area === 'ALL') return subjects;
  return subjects.filter(subject => {
    const tracks: StudyTrack[] = subject.tracks ?? [];
    return tracks.includes('GENERAL') || (area === 'OTHER' ? tracks.length === 0 : tracks.includes(area));
  });
}

export function readStudyArea(exam: string): StudyArea | '' {
  if (!hasStudyAreas(exam)) return '';
  try {
    const value = localStorage.getItem('kindness-study-area:' + exam);
    return STUDY_AREAS.find(area => area === value) ?? '';
  } catch { return ''; }
}

export function rememberStudyArea(exam: string, area: StudyArea) {
  try { localStorage.setItem('kindness-study-area:' + exam, area); } catch { /* Storage may be unavailable. */ }
}
