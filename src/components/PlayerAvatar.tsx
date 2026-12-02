import { useState } from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { getAvatarOption } from '../utils/avatars';

interface PlayerAvatarProps {
  avatarId: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  ringColor?: string;
}

const SIZE_MAP = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export function PlayerAvatar({
  avatarId,
  name,
  size = 'md',
  ringColor,
}: PlayerAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const option = getAvatarOption(avatarId);
  const sizeCls = SIZE_MAP[size];

  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 bg-gradient-to-br ${option.accentBg} border-2 ${option.accentBorder} flex items-center justify-center shadow-inner`}
      style={ringColor ? { borderColor: ringColor, boxShadow: `0 0 12px ${ringColor}40` } : undefined}
    >
      <div className={`${sizeCls} flex items-center justify-center`}>
        {option.imageSrc && !imgFailed ? (
          <img
            src={option.imageSrc}
            alt={`${name} avatar (${option.label})`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : avatarId === 'crown' ? (
          <Crown className="w-1/2 h-1/2 text-amber-300" />
        ) : avatarId === 'gem' ? (
          <Sparkles className="w-1/2 h-1/2 text-violet-300" />
        ) : (
          <span className="font-display font-bold text-amber-100">{option.initials}</span>
        )}
      </div>
    </div>
  );
}
