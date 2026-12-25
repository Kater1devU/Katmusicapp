// Câu trả lời của màn giới thiệu (quốc gia, độ tuổi, nghề), chỉ lưu trong máy
import { useMemo } from 'react';
import { kvGet, kvSet, useDbVersion } from './db';
import { setCountry } from './country';

export type AgeGroup = 'u18' | '18_24' | '25_34' | '35p';
export type Occupation = 'student' | 'working' | 'between' | 'na';
export const AGE_GROUPS: AgeGroup[] = ['u18', '18_24', '25_34', '35p'];
export const OCCUPATIONS: Occupation[] = ['student', 'working', 'between', 'na'];

type About = { done: boolean; country?: string; age?: AgeGroup | null; job?: Occupation | null; language?: string };
const KEY = 'zyx.about';

export const getAbout = (): About => kvGet<About>(KEY) ?? { done: false };
export function useAboutDone(): boolean {
  const v = useDbVersion();
  return useMemo(() => getAbout().done, [v]);
}

export function saveAbout(a: { country: string; age: AgeGroup | null; job: Occupation | null; language: string }) {
  kvSet(KEY, { ...a, done: true });
  setCountry(a.country);
}
