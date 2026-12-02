import type { AvatarId } from '../engine/ludoEngine';
import crestImg from '../assets/images/ludo_crest_emblem_1796210617626.jpg';
import heroImg from '../assets/images/hero_board_showcase_1796210618547.jpg';

export interface AvatarOption {
  id: AvatarId;
  label: string;
  imageSrc?: string;
  accentBg: string;
  accentBorder: string;
  initials: string;
}

export const BRAND_CREST_SRC = crestImg;
export const HERO_SHOWCASE_SRC = heroImg;

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'lion',
    label: 'Royal Lion',
    imageSrc: '/src/assets/images/avatar_royal_lion_1796210618236.jpg',
    accentBg: 'from-amber-500/25 to-amber-900/40',
    accentBorder: 'border-amber-400/60',
    initials: 'RL',
  },
  {
    id: 'phoenix',
    label: 'Crimson Phoenix',
    imageSrc: '/src/assets/images/avatar_crimson_phoenix_1796210618294.jpg',
    accentBg: 'from-rose-500/25 to-rose-900/40',
    accentBorder: 'border-rose-400/60',
    initials: 'CP',
  },
  {
    id: 'falcon',
    label: 'Emerald Falcon',
    imageSrc: '/src/assets/images/avatar_emerald_falcon_1796210618709.jpg',
    accentBg: 'from-emerald-500/25 to-emerald-900/40',
    accentBorder: 'border-emerald-400/60',
    initials: 'EF',
  },
  {
    id: 'wolf',
    label: 'Sapphire Wolf',
    imageSrc: '/src/assets/images/avatar_sapphire_wolf_1796210619067.jpg',
    accentBg: 'from-blue-500/25 to-blue-900/40',
    accentBorder: 'border-blue-400/60',
    initials: 'SW',
  },
  {
    id: 'crown',
    label: 'Imperial Crest',
    imageSrc: BRAND_CREST_SRC,
    accentBg: 'from-indigo-500/25 to-slate-900/60',
    accentBorder: 'border-amber-300/60',
    initials: 'IC',
  },
  {
    id: 'gem',
    label: 'Astral Ace',
    accentBg: 'from-violet-600/35 to-indigo-950/80',
    accentBorder: 'border-violet-400/60',
    initials: 'AA',
  },
];

export function getAvatarOption(avatarId: string): AvatarOption {
  return AVATAR_OPTIONS.find((option) => option.id === avatarId) ?? AVATAR_OPTIONS[0];
}

export function resolveAvatarSrc(avatarId?: string | null): string | undefined {
  if (!avatarId) return undefined;
  return getAvatarOption(avatarId).imageSrc;
}
