export type OrnamentKind = 'ball' | 'star' | 'bell' | 'moon' | 'garland' | 'snow' | 'heart' | 'ice' | 'cone' | 'drop' | 'lantern';

export type Ornament = {
  name: string;
  kind: OrnamentKind;
  color: number;
  x: number;
  y: number;
  z: number;
  place: string;
};

export const ITEMS: readonly Ornament[] = [
  { name: 'Алый шар', kind: 'ball', color: 0xff6087, x: 0.65, y: 0.82, z: 33.5, place: 'у ящика на тропинке' },
  { name: 'Ледяная звезда', kind: 'star', color: 0x93dfff, x: 9.36, y: 1.19, z: 22.79, place: 'на капоте синей машины' },
  { name: 'Синий колокольчик', kind: 'bell', color: 0x7399ff, x: 22.4, y: 0.9, z: 8.9, place: 'на лавочке у площадки' },
  { name: 'Медный месяц', kind: 'moon', color: 0xffb278, x: 17.3, y: 0.83, z: -3.4, place: 'у качелей' },
  { name: 'Гирлянда «Иней»', kind: 'garland', color: 0xa8fbef, x: 28, y: 0.83, z: -13.3, place: 'у дальней горки' },
  { name: 'Снежинка', kind: 'snow', color: 0xd7eaff, x: 26.5, y: 0.86, z: -32.8, place: 'у мусорных баков' },
  { name: 'Бархатное сердце', kind: 'heart', color: 0xfb627c, x: 11.4, y: 0.92, z: -39.1, place: 'на лавочке возле подъезда' },
  { name: 'Золотой шар', kind: 'ball', color: 0xffd085, x: -12.2, y: 0.78, z: -34, place: 'на тумбе у торца дома' },
  { name: 'Гирлянда «Угольки»', kind: 'garland', color: 0xff9471, x: -25.6, y: 1.08, z: -25, place: 'у фургона на старой парковке' },
  { name: 'Серебряная сосулька', kind: 'ice', color: 0xccd9ff, x: -29.2, y: 0.9, z: -5.6, place: 'на лавочке у западной стены' },
  { name: 'Хвойная шишка', kind: 'cone', color: 0xecc48f, x: -16.7, y: 0.79, z: 4, place: 'под берёзой' },
  { name: 'Лиловая капля', kind: 'drop', color: 0xbb8cff, x: -24, y: 1.09, z: 19.5, place: 'на бордовой машине' },
  { name: 'Бумажный фонарик', kind: 'lantern', color: 0xff917c, x: -11.2, y: 0.84, z: 19, place: 'на ящике под фонарём' },
];

export const START = { x: 0, z: 37 };
export const ENTRANCE = { x: 1.55, z: -43.2 };
export const FOYER = { x: 0, z: 3.6, treeX: 0, treeZ: -3.45 };
export const TIME_LIMIT = 7 * 60;

export const pad = (number: number, places = 2) => String(Math.max(0, number)).padStart(places, '0');
export const clock = (seconds: number) => `${pad(Math.floor(seconds / 60))}:${pad(Math.floor(seconds % 60))}`;

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

export type Result = { won: boolean; score: number; collected: number; hung: number; elapsed: number };
export type RecordEntry = Result & { id: string; date: number };
export type Prompt = { type: 'take' | 'door' | 'hang'; text: string };
export type GameView = {
  score: number;
  collected: number;
  hung: number;
  remaining: number;
  indoors: boolean;
  prompt: Prompt | null;
  place: string;
  lantern: boolean;
  bearing: number;
};

export const INITIAL_VIEW: GameView = {
  score: 0,
  collected: 0,
  hung: 0,
  remaining: TIME_LIMIT,
  indoors: false,
  prompt: { type: 'take', text: 'Подобрать алый шар' },
  place: 'Въезд во двор',
  lantern: false,
  bearing: 0,
};

export const INTRO = 'Видишь блеск на ящике? Кажется, там первая игрушка.';

export type GameEvent =
  | { type: 'hint'; text: string; pet?: boolean }
  | { type: 'pickup'; item: Ornament; points: number }
  | { type: 'hang'; item: Ornament }
  | { type: 'enter' }
  | { type: 'result'; result: Result }
  | { type: 'pause' }
  | { type: 'graphics' };