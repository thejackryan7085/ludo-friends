import { useEffect, useRef } from 'react';
import {
  COLOR_PALETTE,
  HOME_GOAL_COORDS,
  HOME_LANE_COORDS,
  OUTER_TRACK_COORDS,
  PLAYER_COLORS,
  STAR_TRACK_INDICES,
  START_INDICES,
  getTokenBoardCoord,
  type LudoGameState,
  type PlayerColor,
} from '../engine/ludoEngine';
import { soundFX } from '../utils/sound';

interface LudoBoardCanvasProps {
  gameState: LudoGameState;
  legalTokenIndices: number[];
  interactiveColor: PlayerColor | null;
  onSelectToken: (tokenIndex: number) => void;
}

interface TokenAnim {
  color: PlayerColor;
  tokenIndex: number;
  steps: number[]; // sequence of progress values
  startTime: number;
  stepDurationMs: number;
  lastSoundStep: number;
}

interface BurstEffect {
  row: number;
  col: number;
  color: string;
  startTime: number;
}

interface RenderedTokenHit {
  tokenIndex: number;
  x: number;
  y: number;
  radius: number;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number,
  fill: string,
  stroke?: string
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function LudoBoardCanvas({
  gameState,
  legalTokenIndices,
  interactiveColor,
  onSelectToken,
}: LudoBoardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const stateRef = useRef(gameState);
  const legalRef = useRef(legalTokenIndices);
  const interactiveColorRef = useRef(interactiveColor);

  stateRef.current = gameState;
  legalRef.current = legalTokenIndices;
  interactiveColorRef.current = interactiveColor;

  const prevTokensRef = useRef<Record<PlayerColor, [number, number, number, number]>>({
    red: [-1, -1, -1, -1],
    green: [-1, -1, -1, -1],
    yellow: [-1, -1, -1, -1],
    blue: [-1, -1, -1, -1],
  });
  const animsRef = useRef<Map<string, TokenAnim>>(new Map());
  const burstsRef = useRef<BurstEffect[]>([]);
  const hitTargetsRef = useRef<RenderedTokenHit[]>([]);
  const boardMetricsRef = useRef({ size: 600, pad: 12, cell: 38.4 });

  // Detect token changes to trigger step-by-step animations and capture bursts
  useEffect(() => {
    const now = performance.now();
    for (const color of gameState.playerOrder) {
      const player = gameState.players[color];
      if (!player) continue;
      const prev = prevTokensRef.current[color];
      for (let i = 0; i < 4; i++) {
        const from = prev[i];
        const to = player.tokens[i];
        if (from !== to) {
          const key = `${color}_${i}`;
          if (from === -1 && to >= 0) {
            animsRef.current.set(key, {
              color,
              tokenIndex: i,
              steps: [-1, to],
              startTime: now,
              stepDurationMs: 220,
              lastSoundStep: 0,
            });
          } else if (from >= 0 && to > from) {
            const steps: number[] = [];
            for (let s = from; s <= to; s++) steps.push(s);
            animsRef.current.set(key, {
              color,
              tokenIndex: i,
              steps,
              startTime: now,
              stepDurationMs: 110,
              lastSoundStep: 0,
            });
          } else if (from >= 0 && to === -1) {
            const [row, col] = getTokenBoardCoord(color, i, from);
            burstsRef.current.push({
              row,
              col,
              color: COLOR_PALETTE[color].main,
              startTime: now,
            });
            animsRef.current.set(key, {
              color,
              tokenIndex: i,
              steps: [from, -1],
              startTime: now,
              stepDurationMs: 280,
              lastSoundStep: 0,
            });
          }
        }
      }
      prevTokensRef.current[color] = [...player.tokens] as [number, number, number, number];
    }
  }, [gameState]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let size = Math.min(container.clientWidth || 560, 620);
    const updateSize = () => {
      if (!container || !canvas) return;
      const rect = container.getBoundingClientRect();
      size = Math.max(280, Math.min(rect.width, 620));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      const pad = Math.round(size * 0.022);
      const cell = (size - pad * 2) / 15;
      boardMetricsRef.current = { size, pad, cell };
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    let rafId = 0;

    const render = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = canvas.width / size;
      ctx.save();
      ctx.scale(dpr, dpr);

      const { pad, cell } = boardMetricsRef.current;
      const innerSize = cell * 15;

      // 1. Board outer luxury navy lacquer frame
      ctx.fillStyle = '#090F22';
      drawRoundedRect(ctx, 0, 0, size, size, 18);
      ctx.fill();

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 1.5, 1.5, size - 3, size - 3, 17);
      ctx.stroke();

      // Inner board background
      ctx.fillStyle = '#0F172F';
      drawRoundedRect(ctx, pad, pad, innerSize, innerSize, 10);
      ctx.fill();

      const cellXY = (row: number, col: number) => ({
        x: pad + col * cell,
        y: pad + row * cell,
      });

      // 2. Draw 52 outer track cells
      for (let idx = 0; idx < OUTER_TRACK_COORDS.length; idx++) {
        const [r, c] = OUTER_TRACK_COORDS[idx];
        const { x, y } = cellXY(r, c);

        let fill = '#162040';
        let stroke = 'rgba(148, 163, 184, 0.22)';

        // Colored start squares
        let startColor: PlayerColor | null = null;
        for (const color of PLAYER_COLORS) {
          if (START_INDICES[color] === idx) {
            startColor = color;
            break;
          }
        }

        if (startColor) {
          fill = COLOR_PALETTE[startColor].main;
          stroke = 'rgba(255, 255, 255, 0.35)';
        } else if (STAR_TRACK_INDICES.has(idx)) {
          fill = '#1D294D';
          stroke = 'rgba(245, 158, 11, 0.45)';
        }

        ctx.fillStyle = fill;
        ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);

        if (startColor) {
          drawStar(
            ctx,
            x + cell / 2,
            y + cell / 2,
            5,
            cell * 0.28,
            cell * 0.13,
            'rgba(255,255,255,0.9)'
          );
        } else if (STAR_TRACK_INDICES.has(idx)) {
          drawStar(
            ctx,
            x + cell / 2,
            y + cell / 2,
            5,
            cell * 0.3,
            cell * 0.14,
            'rgba(251, 191, 36, 0.85)',
            'rgba(180, 83, 9, 0.6)'
          );
        }
      }

      // 3. Draw 4 colored home lanes
      for (const color of PLAYER_COLORS) {
        const pal = COLOR_PALETTE[color];
        for (const [r, c] of HOME_LANE_COORDS[color]) {
          const { x, y } = cellXY(r, c);
          ctx.fillStyle = pal.main;
          ctx.globalAlpha = 0.85;
          ctx.fillRect(x + 0.75, y + 0.75, cell - 1.5, cell - 1.5);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.75, y + 0.75, cell - 1.5, cell - 1.5);
        }
      }

      // 4. Draw 4 Corner 6x6 Home Bases
      const baseRegions: Record<PlayerColor, [number, number]> = {
        red: [0, 0],
        green: [0, 9],
        yellow: [9, 9],
        blue: [9, 0],
      };

      for (const color of PLAYER_COLORS) {
        const [br, bc] = baseRegions[color];
        const { x, y } = cellXY(br, bc);
        const bw = cell * 6;
        const pal = COLOR_PALETTE[color];
        const isCurrent = stateRef.current.currentTurnColor === color && stateRef.current.status === 'playing';

        // Outer colored base frame
        ctx.fillStyle = pal.dark;
        drawRoundedRect(ctx, x + 1, y + 1, bw - 2, bw - 2, 10);
        ctx.fill();

        // Active turn glow on base border
        ctx.strokeStyle = isCurrent ? '#FBBF24' : pal.main;
        ctx.lineWidth = isCurrent ? 2.5 : 1.5;
        drawRoundedRect(ctx, x + 1.5, y + 1.5, bw - 3, bw - 3, 10);
        ctx.stroke();

        // Inner dark-navy yard panel
        const inset = cell * 0.85;
        ctx.fillStyle = '#0D1429';
        drawRoundedRect(ctx, x + inset, y + inset, bw - inset * 2, bw - inset * 2, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 4 circular token sockets
        const yardCoords = [
          [br + 1.8, bc + 1.8],
          [br + 1.8, bc + 3.2],
          [br + 3.2, bc + 1.8],
          [br + 3.2, bc + 3.2],
        ];
        for (const [sr, sc] of yardCoords) {
          const sx = pad + (sc + 0.5) * cell;
          const sy = pad + (sr + 0.5) * cell;
          ctx.beginPath();
          ctx.arc(sx, sy, cell * 0.44, 0, Math.PI * 2);
          ctx.fillStyle = '#151F3E';
          ctx.fill();
          ctx.strokeStyle = pal.main;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // 5. Center 3x3 Finishing Crown Area
      const cx0 = pad + 6 * cell;
      const cy0 = pad + 6 * cell;
      const cw = cell * 3;
      const centerX = cx0 + cw / 2;
      const centerY = cy0 + cw / 2;

      const drawTriangle = (p1: [number, number], p2: [number, number], fill: string) => {
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
      };

      // Left = Red, Top = Green, Right = Yellow, Bottom = Blue
      drawTriangle([cx0, cy0], [cx0, cy0 + cw], COLOR_PALETTE.red.main);
      drawTriangle([cx0, cy0], [cx0 + cw, cy0], COLOR_PALETTE.green.main);
      drawTriangle([cx0 + cw, cy0], [cx0 + cw, cy0 + cw], COLOR_PALETTE.yellow.main);
      drawTriangle([cx0, cy0 + cw], [cx0 + cw, cy0 + cw], COLOR_PALETTE.blue.main);

      // Center medallion
      ctx.beginPath();
      ctx.arc(centerX, centerY, cell * 0.46, 0, Math.PI * 2);
      ctx.fillStyle = '#091022';
      ctx.fill();
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawStar(ctx, centerX, centerY, 4, cell * 0.28, cell * 0.11, '#FBBF24');

      // 6. Capture Bursts
      burstsRef.current = burstsRef.current.filter((b) => now - b.startTime < 550);
      for (const burst of burstsRef.current) {
        const t = (now - burst.startTime) / 550;
        const bx = pad + (burst.col + 0.5) * cell;
        const by = pad + (burst.row + 0.5) * cell;
        ctx.beginPath();
        ctx.arc(bx, by, cell * (0.3 + t * 1.15), 0, Math.PI * 2);
        ctx.strokeStyle = burst.color;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.lineWidth = 3.5 * (1 - t);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 7. Compute live token positions (animated or stationary) and group overlaps
      interface TokenRenderItem {
        color: PlayerColor;
        tokenIndex: number;
        row: number;
        col: number;
        lift: number;
        isLegal: boolean;
        isFinished: boolean;
        coordKey: string;
      }

      const items: TokenRenderItem[] = [];
      const curState = stateRef.current;
      const legalSet = new Set(legalRef.current);
      const actColor = interactiveColorRef.current;

      for (const color of curState.playerOrder) {
        const player = curState.players[color];
        if (!player || player.forfeited) continue;

        for (let i = 0; i < 4; i++) {
          const animKey = `${color}_${i}`;
          const anim = animsRef.current.get(animKey);
          let row = 0;
          let col = 0;
          let lift = 0;

          if (anim) {
            const totalSteps = anim.steps.length - 1;
            const elapsed = now - anim.startTime;
            const totalMs = Math.max(1, totalSteps * anim.stepDurationMs);

            if (elapsed >= totalMs) {
              animsRef.current.delete(animKey);
              [row, col] = getTokenBoardCoord(color, i, player.tokens[i]);
            } else {
              const exactStep = elapsed / anim.stepDurationMs;
              const segIdx = Math.min(totalSteps - 1, Math.floor(exactStep));
              const segT = exactStep - segIdx;
              const pA = anim.steps[segIdx];
              const pB = anim.steps[segIdx + 1];
              const [rA, cA] = getTokenBoardCoord(color, i, pA);
              const [rB, cB] = getTokenBoardCoord(color, i, pB);
              row = rA + (rB - rA) * segT;
              col = cA + (cB - cA) * segT;
              lift = Math.sin(segT * Math.PI) * cell * 0.26;

              if (segIdx > anim.lastSoundStep && pB > pA) {
                anim.lastSoundStep = segIdx;
                soundFX.playStep();
              }
            }
          } else {
            [row, col] = getTokenBoardCoord(color, i, player.tokens[i]);
          }

          const isLegal = actColor === color && legalSet.has(i);
          const isFinished = player.tokens[i] === 56;
          items.push({
            color,
            tokenIndex: i,
            row,
            col,
            lift,
            isLegal,
            isFinished,
            coordKey: anim ? `anim_${animKey}` : `${row.toFixed(2)},${col.toFixed(2)}`,
          });
        }
      }

      // Group stationary overlapping tokens for neat rosette offsets
      const groups = new Map<string, TokenRenderItem[]>();
      for (const item of items) {
        const list = groups.get(item.coordKey) ?? [];
        list.push(item);
        groups.set(item.coordKey, list);
      }

      const newHits: RenderedTokenHit[] = [];
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);

      // Draw non-legal tokens first, legal tokens last on top so they are always clickable
      const orderedItems = [...items].sort((a, b) => Number(a.isLegal) - Number(b.isLegal));

      for (const item of orderedItems) {
        const group = groups.get(item.coordKey) ?? [item];
        const idxInGroup = group.indexOf(item);
        const count = group.length;

        let offsetX = 0;
        let offsetY = 0;
        let scale = 1;

        if (count > 1) {
          scale = count === 2 ? 0.82 : 0.72;
          const angle = (idxInGroup / count) * Math.PI * 2 + Math.PI / 4;
          const dist = cell * (count === 2 ? 0.17 : 0.21);
          offsetX = Math.cos(angle) * dist;
          offsetY = Math.sin(angle) * dist;
        }

        if (item.isFinished) {
          const [gr, gc] = HOME_GOAL_COORDS[item.color];
          void gr;
          void gc;
          scale *= 0.72;
        }

        const px = pad + (item.col + 0.5) * cell + offsetX;
        const py = pad + (item.row + 0.5) * cell + offsetY - item.lift;
        const tokenRadius = cell * 0.36 * scale;
        const pal = COLOR_PALETTE[item.color];

        // Selectable pulsing golden halo
        if (item.isLegal) {
          ctx.beginPath();
          ctx.arc(px, py, tokenRadius + 3 + pulse * 4, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + pulse * 0.45})`;
          ctx.lineWidth = 2.6;
          ctx.stroke();

          newHits.push({
            tokenIndex: item.tokenIndex,
            x: px,
            y: py,
            radius: Math.max(tokenRadius * 1.55, cell * 0.62),
          });
        }

        // Ground shadow
        ctx.beginPath();
        ctx.ellipse(
          px,
          py + item.lift * 0.5 + tokenRadius * 0.22,
          tokenRadius * 0.92,
          tokenRadius * 0.65,
          0,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fill();

        // Token base disc
        ctx.beginPath();
        ctx.arc(px, py, tokenRadius, 0, Math.PI * 2);
        const grad = ctx.createRadialGradient(
          px - tokenRadius * 0.3,
          py - tokenRadius * 0.3,
          tokenRadius * 0.1,
          px,
          py,
          tokenRadius
        );
        grad.addColorStop(0, pal.light);
        grad.addColorStop(0.55, pal.main);
        grad.addColorStop(1, pal.dark);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = item.isLegal ? '#FDE047' : 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = item.isLegal ? 2.2 : 1.5;
        ctx.stroke();

        // Inner jewel cap
        ctx.beginPath();
        ctx.arc(px, py, tokenRadius * 0.46, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      hitTargetsRef.current = newHits;
      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const findHitToken = (clientX: number, clientY: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    let bestIdx: number | null = null;
    let bestDist = Infinity;
    for (const hit of hitTargetsRef.current) {
      const dist = Math.hypot(x - hit.x, y - hit.y);
      if (dist <= hit.radius && dist < bestDist) {
        bestDist = dist;
        bestIdx = hit.tokenIndex;
      }
    }
    return bestIdx;
  };

  return (
    <div
      ref={containerRef}
      className="w-full max-w-[620px] mx-auto flex items-center justify-center select-none"
    >
      <canvas
        ref={canvasRef}
        onClick={(e) => {
          const hit = findHitToken(e.clientX, e.clientY);
          if (hit !== null) {
            onSelectToken(hit);
          }
        }}
        onMouseMove={(e) => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const hit = findHitToken(e.clientX, e.clientY);
          canvas.style.cursor = hit !== null ? 'pointer' : 'default';
        }}
        className="rounded-[18px] shadow-[0_18px_50px_rgba(0,0,0,0.65)] touch-manipulation"
        aria-label="LUDO FRIENDS 2D Game Board"
      />
    </div>
  );
}
