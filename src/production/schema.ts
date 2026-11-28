export const places = ['home', 'street', 'station', 'stairs', 'control', 'hospital', 'field', 'printshop', 'archive', 'cemetery'] as const;
export const actions = ['enter', 'walk', 'run', 'stop', 'search', 'read', 'phone', 'open', 'hold', 'write', 'talk', 'fall', 'rescue', 'rest', 'reveal', 'wait', 'sit', 'knock'] as const;
export const props = ['phone', 'letter', 'notebook', 'breadLoaf', 'canteen', 'silverBriefcase', 'ironKey', 'mug', 'crutch'] as const;
export const shots = ['wide', 'medium', 'close', 'detail'] as const;
export const moods = ['calm', 'tense', 'sad'] as const;
export type Place = typeof places[number];
export type Action = typeof actions[number];
export type Prop = typeof props[number];
export type Shot = typeof shots[number];
export type Mood = typeof moods[number];
export type CastRole = 'lead' | 'mother' | 'father' | 'sister' | 'friend' | 'medic' | 'officer';
export type Beat = {
  start: number; end: number; text: string; place: Place; action: Action; prop?: Prop;
  shot: Shot; mood: Mood; cast: CastRole[]; facing: 1 | -1; roomProps: number;
  supportOffset?: number;
  moving: boolean; grip: boolean; captionMargin: number; floorY: number;
};
export type EpisodePlan = {
  version: 1; title: string; duration: number; period: 'modern' | 'historic';
  narratorTiming: 'srt' | 'waveform' | 'estimated'; beats: Beat[];
};
export type Cue = { start: number; end: number; text: string };
export type Pause = { start: number; end: number };
export const MIN_BEAT = 0.25;
export const MAX_BEAT = 5;
export const SAFE_MARGIN = 84;
export const FLOOR_Y = 855;
export const VALID_CAST: CastRole[] = ['lead', 'mother', 'father', 'sister', 'friend', 'medic', 'officer'];
