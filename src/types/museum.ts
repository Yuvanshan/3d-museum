export type MusicMood = 'musicbox' | 'piano' | 'harp';

export type SceneChapter = 'opening' | 'gallery' | 'finale' | 'celebration';

export interface MemoryPhoto {
  id: string;
  imageUrl: string;
  title: string;
  wish: string;
  dateLabel?: string;
}

export interface AvatarAppearance {
  partnerAHair: string;
  partnerAShirt: string;
  partnerAPants: string;
  partnerASkin: string;
  partnerBHair: string;
  partnerBTop: string;
  partnerBPants: string;
  partnerBSkin: string;
}

export interface LoveLetterContent {
  kicker: string;
  heading: string;
  salutation: string;
  body: string;
  closing: string;
  signature: string;
}

export interface MuseumData {
  id: string;
  title: string;
  fromName: string;
  toName: string;
  subtitle: string;
  anniversaryDate: string;
  openingLines: [string, string, string];
  finaleQuestion: string;
  finaleSuccessTitle: string;
  finaleSuccessSubtitle: string;
  musicMood: MusicMood;
  customAudioDataUrl?: string;
  customAudioName?: string;
  avatars: AvatarAppearance;
  letter: LoveLetterContent;
  photos: MemoryPhoto[];
  createdAt: string;
  expiresAt: string;
  isDemo?: boolean;
}

export interface MuseumCreatePayload {
  title: string;
  fromName: string;
  toName: string;
  subtitle: string;
  anniversaryDate: string;
  openingLines: [string, string, string];
  finaleQuestion: string;
  finaleSuccessTitle: string;
  finaleSuccessSubtitle: string;
  musicMood: MusicMood;
  customAudioDataUrl?: string;
  customAudioName?: string;
  avatars: AvatarAppearance;
  letter: LoveLetterContent;
  photos: MemoryPhoto[];
}

export interface CreateMuseumResponse {
  id: string;
  expiresAt: string;
  createdAt: string;
  sharePath: string;
  totalCreated?: number;
}

export const NO_BUTTON_PROMPTS: string[] = [
  'Do you love me?',
  'Wait... are you sure?',
  "nah that's not right...",
  'be serious...',
  "okay now you're just playing...",
  'okay last chance...',
];

export const DEFAULT_AVATARS: AvatarAppearance = {
  partnerAHair: '#241a16',
  partnerAShirt: '#f4f1ec',
  partnerAPants: '#263042',
  partnerASkin: '#f0c9ad',
  partnerBHair: '#3a2319',
  partnerBTop: '#faf0ec',
  partnerBPants: '#27324a',
  partnerBSkin: '#f4cfba',
};

export const DEFAULT_OPENING_LINES: [string, string, string] = [
  'I got you something...',
  'Just for you.',
  'For you, always. ♡',
];

export const DEFAULT_LETTER: LoveLetterContent = {
  kicker: 'A little piece of forever',
  heading: 'To my favorite person.',
  salutation: 'My love,',
  body: [
    'If I could keep one thing from this world, it would be the feeling of being with you. The little laughs, the quiet moments, the way even an ordinary day becomes a memory when you are there.',
    'This museum is not just a collection of pictures. It is a reminder of everything I treasure about us, and everything I still hope we get to experience together.',
    'No matter where life takes us, I hope we never stop choosing each other.',
    'In every lifetime, I would find my way back to you.',
  ].join('\n\n'),
  closing: 'Always yours, ♡',
  signature: 'With all my love',
};

export const DEFAULT_PHOTO_PROMPTS: Array<{ title: string; wish: string; dateLabel: string }> = [
  {
    title: 'First Hello',
    wish: 'From the very first smile, everything felt softer and brighter.',
    dateLabel: 'Chapter 01',
  },
  {
    title: 'Morning Coffee',
    wish: 'Slow mornings with you are still my favorite kind of magic.',
    dateLabel: 'Chapter 02',
  },
  {
    title: 'Partners in Chaos',
    wish: "Every little adventure becomes a story when I'm with you.",
    dateLabel: 'Chapter 03',
  },
  {
    title: 'Golden Hour Walk',
    wish: 'I hope we never run out of sunsets to chase hand in hand.',
    dateLabel: 'Chapter 04',
  },
  {
    title: 'Late Night Laughs',
    wish: 'Thank you for turning tired evenings into memories I replay forever.',
    dateLabel: 'Chapter 05',
  },
  {
    title: 'Rainy Day Shelter',
    wish: 'With you beside me, even the greyest skies feel like home.',
    dateLabel: 'Chapter 06',
  },
  {
    title: 'Little Celebrations',
    wish: 'Here is to cheering for every small win and every big dream.',
    dateLabel: 'Chapter 07',
  },
  {
    title: 'Starlit Promises',
    wish: 'Out of all the places I could be, I am grateful to be right here.',
    dateLabel: 'Chapter 08',
  },
  {
    title: 'Quiet Comfort',
    wish: 'You are my calm, my laughter, and my safest place to land.',
    dateLabel: 'Chapter 09',
  },
  {
    title: 'Still Choosing You',
    wish: 'If I could live our story twice, I would still find you first.',
    dateLabel: 'Chapter 10',
  },
];

export const MUSEUM_EXPIRY_DAYS = 7;
export const MUSEUM_EXPIRY_MS = MUSEUM_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
