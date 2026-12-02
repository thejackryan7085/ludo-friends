import { User, LogIn, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { BRAND_CREST_SRC } from '../utils/avatars';
import { PlayerAvatar } from './PlayerAvatar';
import type { UserProfile } from '../services/authService';

export type NavSection = 'home' | 'local' | 'online' | 'profile';

interface TopNavProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenRules: () => void;
  onOpenAuth: () => void;
  profile: UserProfile | null;
  authLoading: boolean;
}

export function TopNav({
  activeSection,
  onNavigate,
  onOpenRules,
  onOpenAuth,
  profile,
  authLoading,
}: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkCls = (isActive: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-1 border-b-2 ${
      isActive
        ? 'text-amber-300 border-amber-400'
        : 'text-slate-300 border-transparent hover:text-white hover:border-slate-600'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#070B18]/90 backdrop-blur-md border-b border-amber-400/15">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Crest + Wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigate('home');
          }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 rounded-lg"
        >
          <img
            src={BRAND_CREST_SRC}
            alt="LUDO FRIENDS crest"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-amber-400/40"
          />
          <span className="font-display text-lg sm:text-xl font-bold tracking-wider text-amber-200">
            LUDO FRIENDS
          </span>
        </button>

        {/* Zone 2: Single-line Navigation Links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={navLinkCls(activeSection === 'home')}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('local')}
            className={navLinkCls(activeSection === 'local')}
          >
            Pass &amp; Play
          </button>
          <button
            type="button"
            onClick={() => onNavigate('online')}
            className={navLinkCls(activeSection === 'online')}
          >
            Online Rooms
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className={navLinkCls(false)}
          >
            How to Play
          </button>
        </nav>

        {/* Zone 3: Primary User Action */}
        <div className="flex items-center gap-3 shrink-0">
          {authLoading ? (
            <div className="h-9 w-28 rounded-xl bg-slate-800/80 animate-pulse" />
          ) : profile ? (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate('profile');
              }}
              className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#111830] hover:bg-[#162040] border border-amber-400/30 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <PlayerAvatar avatarId={profile.avatarId} name={profile.username} size="sm" />
              <span className="text-sm font-semibold text-slate-100 max-w-[110px] truncate">
                {profile.username}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-xl bg-[#111830] border border-slate-700/70 text-slate-200 hover:text-amber-300 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-800 bg-[#0B1124] px-4 py-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('home');
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-slate-100 hover:bg-slate-800/70"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('local');
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-slate-100 hover:bg-slate-800/70"
          >
            Pass &amp; Play / Vs Computer
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('online');
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-slate-100 hover:bg-slate-800/70"
          >
            Online Private Rooms
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenRules();
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-slate-100 hover:bg-slate-800/70"
          >
            How to Play
          </button>
          {profile && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate('profile');
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-amber-300 hover:bg-slate-800/70 flex items-center gap-2"
            >
              <User className="w-4 h-4" />
              <span>Player Profile</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
}
