import type { Href } from 'expo-router';

export const ROUTINE_HREF = '/plan?section=routine' as Href;
export const GOALS_HREF = '/plan?section=goals' as Href;
/** Choosing a first routine: a page of its own, so it can also follow the opening pages. */
export const START_HREF = '/plan/start' as Href;
export const versionHref = (id: string) => `/plan/version/${id}` as Href;
export const EXCUSED_HREF = '/plan/excused' as Href;
