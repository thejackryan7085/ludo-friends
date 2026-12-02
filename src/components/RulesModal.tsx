import { X, Shield, Dice6, Crown, Swords, Ban } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const RULES = [
  {
    icon: Dice6,
    title: 'Releasing Tokens & Extra Turns',
    body: 'Each player controls 4 tokens in their corner yard. Roll a 6 to deploy a token onto your starting square. Rolling a 6 grants an extra roll.',
  },
  {
    icon: Ban,
    title: 'Three Consecutive Sixes Rule',
    body: 'Rolling three 6s in a row forfeits the current turn immediately and passes play to the next player.',
  },
  {
    icon: Swords,
    title: 'Capturing Opponents',
    body: 'Landing on an opponent token on a standard outer square sends that opponent token back to their home yard and grants you a bonus roll.',
  },
  {
    icon: Shield,
    title: 'Safe Squares',
    body: 'All 4 colored starting squares and 4 star-marked squares are safe zones. Tokens on safe squares cannot be captured by opponents.',
  },
  {
    icon: Crown,
    title: 'Home Lane & Victory',
    body: 'Only your color can enter your colored home lane. An exact dice roll is required to land in the central finishing crown. First player to get all 4 tokens home wins!',
  },
];

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#0F172E] border border-amber-400/30 shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 id="rules-title" className="font-display text-xl font-bold text-amber-200">
            Classic Ludo Rules
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {RULES.map((rule) => {
            const Icon = rule.icon;
            return (
              <div key={rule.title} className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white mb-1">{rule.title}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{rule.body}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
