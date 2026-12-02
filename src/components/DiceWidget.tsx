import { COLOR_LABELS, COLOR_PALETTE, type PlayerColor } from '../engine/ludoEngine';

interface DiceWidgetProps {
  value: number;
  rolling: boolean;
  canRoll: boolean;
  currentTurnColor: PlayerColor;
  currentPlayerName: string;
  consecutiveSixes: number;
  turnPhase: 'ROLL' | 'MOVE' | 'FINISHED';
  onRoll: () => void;
}

const PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function DiceWidget({
  value,
  rolling,
  canRoll,
  currentTurnColor,
  currentPlayerName,
  consecutiveSixes,
  turnPhase,
  onRoll,
}: DiceWidgetProps) {
  const palette = COLOR_PALETTE[currentTurnColor];
  const displayValue = value >= 1 && value <= 6 ? value : 6;
  const activePips = PIP_POSITIONS[displayValue] ?? PIP_POSITIONS[6];
  const isSix = !rolling && value === 6;

  return (
    <div className="rounded-2xl bg-[#111830] border border-amber-400/25 p-4 flex items-center justify-between gap-4 shadow-lg">
      <div className="flex items-center gap-4 min-w-0">
        <button
          type="button"
          onClick={onRoll}
          disabled={!canRoll || rolling}
          aria-label="Roll Dice"
          className={`relative w-16 h-16 rounded-2xl p-2.5 grid grid-cols-3 grid-rows-3 gap-1.5 shrink-0 transition-transform duration-150 ${
            rolling ? 'animate-dice-tumble' : ''
          } ${
            canRoll && !rolling
              ? 'cursor-pointer hover:scale-105 active:scale-95'
              : 'cursor-default opacity-90'
          }`}
          style={{
            background: isSix
              ? 'linear-gradient(135deg, #FEF08A 0%, #F59E0B 100%)'
              : 'linear-gradient(135deg, #F8FAFC 0%, #CBD5E1 100%)',
            boxShadow: isSix
              ? '0 0 24px rgba(245, 158, 11, 0.7), inset 0 2px 4px rgba(255,255,255,0.6)'
              : canRoll
              ? `0 0 18px ${palette.glow}, inset 0 2px 4px rgba(255,255,255,0.8)`
              : 'inset 0 2px 4px rgba(255,255,255,0.6)',
            border: `2px solid ${isSix ? '#FDE047' : palette.main}`,
          }}
        >
          {Array.from({ length: 9 }).map((_, idx) => {
            const hasPip = activePips.includes(idx);
            return (
              <span
                key={idx}
                className={`rounded-full w-full h-full transition-opacity duration-100 ${
                  hasPip ? 'opacity-100' : 'opacity-0'
                }`}
                style={{
                  backgroundColor: isSix ? '#78350F' : '#0F172A',
                }}
              />
            );
          })}
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold" style={{ color: palette.light }}>
              {COLOR_LABELS[currentTurnColor]} Turn
            </span>
            {consecutiveSixes > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300 font-mono-tabular">
                  {consecutiveSixes}/3 Sixes
                </span>
              </>
            )}
          </div>
          <p className="text-sm sm:text-base font-semibold text-white truncate">
            {currentPlayerName}
          </p>
          <p className="text-xs text-slate-300 mt-0.5">
            {rolling
              ? 'Rolling dice...'
              : turnPhase === 'MOVE'
              ? `Rolled ${value} — tap a highlighted token`
              : canRoll
              ? 'Tap Roll to throw the dice'
              : 'Waiting for opponent roll'}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onRoll}
        disabled={!canRoll || rolling}
        className={`px-5 py-3 rounded-xl font-semibold text-sm transition-all whitespace-nowrap shrink-0 min-h-[46px] ${
          canRoll && !rolling
            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20 cursor-pointer active:scale-95'
            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
        }`}
      >
        {rolling ? 'Rolling...' : turnPhase === 'MOVE' ? `Rolled ${value}` : 'Roll Dice'}
      </button>
    </div>
  );
}
