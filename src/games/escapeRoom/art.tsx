/**
 * Escape Room art: original flat vector drawings in the style of the classic
 * Flash "escape the room" games. Every object is drawn in its own box
 * (0..w, 0..h) and positioned by the layout.
 */
import type { ReactNode } from 'react';
import type { RoomTheme } from '../../content/schema';
import type { ItemIcon } from './layout';

const K = '#1a120c'; // outline
const SW = 3;

export interface ArtState {
  /** The lock on this object has been opened. */
  open: boolean;
  /** Door only: how many of its parts have been fitted. */
  fitted?: number;
  /** Door only: total parts it needs. */
  needed?: number;
}

/** Small padlock drawn on locked objects. */
function Padlock({ x, y, s = 1, color = '#ffd23f' }: { x: number; y: number; s?: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-10 0 v-10 a10 10 0 0 1 20 0 v10" fill="none" stroke="#c9ccd4" strokeWidth="5" />
      <path d="M-10 0 v-10 a10 10 0 0 1 20 0 v10" fill="none" stroke={K} strokeWidth="1.5" />
      <rect x="-15" y="-1" width="30" height="25" rx="5" fill={color} stroke={K} strokeWidth={SW} />
      <circle cx="0" cy="9" r="3.5" fill={K} />
      <rect x="-1.4" y="10" width="2.8" height="7" fill={K} />
    </g>
  );
}

function Lamp({ x, y, on }: { x: number; y: number; on: boolean }) {
  return <circle cx={x} cy={y} r="7" fill={on ? '#44d07b' : '#ff5964'} stroke={K} strokeWidth="2.5" className={on ? 'er-led-on' : ''} />;
}

/** Lines of fake text for posters and notes. */
function Lines({ x, y, w, n, gap = 12, color = '#8a7f6a' }: { x: number; y: number; w: number; n: number; gap?: number; color?: string }) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <rect key={i} x={x} y={y + i * gap} width={w * (i % 3 === 2 ? 0.6 : i % 2 ? 0.85 : 1)} height="4" rx="2" fill={color} />
      ))}
    </g>
  );
}

// ------------------------------------------------------------------ walls

export function WallArt({ theme, wall }: { theme: RoomTheme; wall: number }) {
  if (theme === 'archive') {
    return (
      <g>
        <rect width="1000" height="470" fill="#3d5246" />
        {Array.from({ length: 25 }, (_, i) => (
          <rect key={i} x={i * 40 + 6} width="18" height="470" fill="#384c41" />
        ))}
        {/* dado rail and wainscot */}
        <rect y="300" width="1000" height="10" fill="#5a3b22" stroke={K} strokeWidth="2" />
        <rect y="310" width="1000" height="150" fill="#5e3f26" />
        {Array.from({ length: 10 }, (_, i) => (
          <rect key={i} x={i * 100 + 12} y="324" width="76" height="120" rx="4" fill="none" stroke="#45301c" strokeWidth="3" />
        ))}
        <rect y="455" width="1000" height="18" fill="#2c1d10" />
        <rect y="470" width="1000" height="130" fill="#6b4a2b" />
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1={i * 90 + (wall % 2) * 40} y1="470" x2={i * 90 + (wall % 2) * 40 - 40} y2="600" stroke="#5a3d22" strokeWidth="3" />
        ))}
      </g>
    );
  }
  if (theme === 'arcade') {
    return (
      <g>
        <rect width="1000" height="470" fill="#251a3d" />
        {/* carpet-style confetti on the wall */}
        {Array.from({ length: 60 }, (_, i) => {
          const x = (i * 173) % 1000;
          const y = (i * 97) % 440 + 10;
          const c = ['#ff5ec4', '#38b6ff', '#ffd23f', '#44d07b'][i % 4];
          return i % 3 ? (
            <circle key={i} cx={x} cy={y} r="4" fill={c} opacity=".35" />
          ) : (
            <path key={i} d={`M${x} ${y} l8 -8 l8 8`} stroke={c} strokeWidth="3" fill="none" opacity=".35" />
          );
        })}
        <rect y="420" width="1000" height="10" fill="#ff5ec4" opacity=".8" />
        <rect y="455" width="1000" height="18" fill="#120c20" />
        <rect y="470" width="1000" height="130" fill="#1a1230" />
        {Array.from({ length: 20 }, (_, i) =>
          Array.from({ length: 3 }, (_, j) => (
            <rect key={`${i}-${j}`} x={i * 50 + (j % 2) * 25} y={470 + j * 43} width="25" height="43" fill="#231842" />
          )),
        )}
      </g>
    );
  }
  return (
    <g>
      <rect width="1000" height="470" fill="#56677a" />
      {/* cinder block wall */}
      {Array.from({ length: 12 }, (_, row) =>
        Array.from({ length: 9 }, (_, col) => (
          <rect key={`${row}-${col}`} x={col * 120 - (row % 2) * 60} y={row * 40} width="118" height="38" fill="#5d6f83" stroke="#4a596a" strokeWidth="2" />
        )),
      )}
      {wall === 0 && (
        <g>
          <rect x="430" y="60" width="340" height="18" fill="#ffd23f" stroke={K} strokeWidth="2" />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${440 + i * 38} 60 l18 0 l-12 18 l-18 0 z`} fill={K} />
          ))}
        </g>
      )}
      <rect y="455" width="1000" height="18" fill="#2e3742" />
      <rect y="470" width="1000" height="130" fill="#8b8f93" />
      {Array.from({ length: 6 }, (_, i) => (
        <circle key={i} cx={(i * 211 + wall * 70) % 1000} cy={520 + (i % 3) * 25} r={10 + (i % 2) * 8} fill="#7b7f84" />
      ))}
    </g>
  );
}

// ------------------------------------------------------------------ objects

export function ObjectArt({ art, w, h, st }: { art: string; w: number; h: number; st: ArtState }): ReactNode {
  switch (art) {
    // ---------------- archive
    case 'poster-curve':
      return (
        <g transform={`rotate(-2 ${w / 2} ${h / 2})`}>
          <rect width={w} height={h} fill="#efe3c4" stroke={K} strokeWidth={SW} />
          <rect x="16" y="16" width={w - 32} height="16" fill="#b94a3d" />
          <path d={`M24 60 v${h - 100} h${w - 48}`} stroke={K} strokeWidth="3" fill="none" />
          <path d={`M28 66 C 50 ${h - 60}, 80 ${h - 50}, ${w - 26} ${h - 46}`} stroke="#3b6aa0" strokeWidth="4" fill="none" />
          <Lines x={24} y={h - 28} w={w - 60} n={1} />
          <circle cx="20" cy="10" r="4" fill="#c33" />
          <circle cx={w - 20} cy="10" r="4" fill="#c33" />
        </g>
      );
    case 'clock':
      return (
        <g>
          <circle cx={w / 2} cy={h / 2} r={w / 2 - 2} fill="#f5ecd6" stroke={K} strokeWidth={SW + 1} />
          <circle cx={w / 2} cy={h / 2} r={w / 2 - 10} fill="none" stroke="#5e3f26" strokeWidth="3" />
          <line x1={w / 2} y1={h / 2} x2={w / 2} y2="16" stroke={K} strokeWidth="4" strokeLinecap="round" />
          <line x1={w / 2} y1={h / 2} x2={w - 22} y2={h / 2} stroke={K} strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    case 'door':
      return <Door w={w} h={h} st={st} fill="#7a4a26" dark="#4d2c14" />;
    case 'plant':
      return (
        <g>
          <path d={`M${w * 0.2} ${h * 0.6} l${w * 0.1} ${h * 0.4} h${w * 0.4} l${w * 0.1} -${h * 0.4} z`} fill="#b5562f" stroke={K} strokeWidth={SW} />
          {[-40, -15, 10, 35].map((a, i) => (
            <path
              key={i}
              d={`M${w / 2} ${h * 0.6} q ${a} -${h * 0.3} ${a * 1.4} -${h * 0.55}`}
              stroke="#2f7a3e"
              strokeWidth="9"
              strokeLinecap="round"
              fill="none"
            />
          ))}
        </g>
      );
    case 'window':
      return (
        <g>
          <rect width={w} height={h} fill="#26384a" stroke={K} strokeWidth={SW + 2} />
          <rect x="8" y="8" width={w - 16} height={h - 16} fill="#3b5a78" />
          {Array.from({ length: 14 }, (_, i) => (
            <line key={i} x1={(i * 37) % (w - 20) + 14} y1={(i * 29) % (h - 40) + 14} x2={(i * 37) % (w - 20) + 10} y2={(i * 29) % (h - 40) + 30} stroke="#9fc3e4" strokeWidth="2" />
          ))}
          <rect x={w / 2 - 4} width="8" height={h} fill="#5e3f26" stroke={K} strokeWidth="2" />
          <rect y={h / 2 - 4} width={w} height="8" fill="#5e3f26" stroke={K} strokeWidth="2" />
        </g>
      );
    case 'desk':
      return (
        <g>
          <rect y="0" width={w} height="22" rx="4" fill="#7a4a26" stroke={K} strokeWidth={SW} />
          <rect x="16" y="22" width="40" height={h - 22} fill="#5e3a1d" stroke={K} strokeWidth={SW} />
          <rect x={w - 180} y="22" width="164" height={h - 22} fill="#6a4122" stroke={K} strokeWidth={SW} />
          <rect x={w - 170} y="36" width="144" height="56" rx="3" fill={st.open ? '#3a2412' : '#7a4a26'} stroke={K} strokeWidth={SW} />
          {st.open ? (
            <rect x={w - 176} y="80" width="156" height="30" fill="#7a4a26" stroke={K} strokeWidth={SW} />
          ) : (
            <Padlock x={w - 98} y={58} s={0.9} />
          )}
          <rect x={w - 170} y="104" width="144" height="56" rx="3" fill="#7a4a26" stroke={K} strokeWidth={SW} />
          <rect x={w - 112} y="128" width="28" height="7" rx="3" fill="#c9a24a" stroke={K} strokeWidth="1.5" />
        </g>
      );
    case 'book':
      return (
        <g>
          <path d={`M0 ${h} L10 8 L${w / 2} 14 L${w / 2} ${h} Z`} fill="#f5ecd6" stroke={K} strokeWidth="2.5" />
          <path d={`M${w} ${h} L${w - 10} 8 L${w / 2} 14 L${w / 2} ${h} Z`} fill="#efe3c4" stroke={K} strokeWidth="2.5" />
          <Lines x={16} y={20} w={w / 2 - 28} n={2} gap={9} />
          <Lines x={w / 2 + 10} y={20} w={w / 2 - 28} n={2} gap={9} />
        </g>
      );
    case 'lamp':
      return (
        <g>
          <rect x={w / 2 - 4} y={h * 0.35} width="8" height={h * 0.55} fill="#c9a24a" stroke={K} strokeWidth="2" />
          <ellipse cx={w / 2} cy={h - 6} rx={w * 0.35} ry="8" fill="#c9a24a" stroke={K} strokeWidth="2.5" />
          <path d={`M4 ${h * 0.38} Q${w / 2} 0 ${w - 4} ${h * 0.38} Z`} fill="#2f7a3e" stroke={K} strokeWidth={SW} />
          <ellipse cx={w / 2} cy={h * 0.4} rx={w * 0.4} ry="7" fill="#fff3b0" opacity=".9" />
        </g>
      );
    case 'bookshelf':
      return (
        <g>
          <rect width={w} height={h} fill="#5e3a1d" stroke={K} strokeWidth={SW} />
          {[0, 1, 2, 3].map((r) => (
            <g key={r}>
              <rect x="12" y={12 + r * 96} width={w - 24} height="84" fill="#3a2412" />
              {Array.from({ length: 11 }, (_, i) => {
                const bw = 18 + ((i * 7 + r * 3) % 12);
                const bx = 16 + i * 27;
                const bh = 58 + ((i * 13 + r * 5) % 22);
                const colors = ['#8c2f2f', '#2f5d8c', '#3f7a46', '#c9a24a', '#6b3f8c', '#b5562f'];
                const red = r === 1 && i === 6;
                return bx + bw < w - 14 ? (
                  <rect key={i} x={bx} y={12 + r * 96 + 84 - bh} width={bw} height={bh} fill={red ? '#e0403a' : colors[(i + r) % colors.length]} stroke={K} strokeWidth="2" />
                ) : null;
              })}
              <rect x="6" y={96 + r * 96} width={w - 12} height="10" fill="#7a4a26" stroke={K} strokeWidth="2" />
            </g>
          ))}
        </g>
      );
    case 'safe':
      return (
        <g>
          <rect x="-14" y="-14" width={w + 28} height={h + 28} fill="#c9a24a" stroke={K} strokeWidth={SW} />
          <rect width={w} height={h} fill="#555d68" stroke={K} strokeWidth={SW} />
          {st.open ? (
            <g>
              <rect x="10" y="10" width={w - 20} height={h - 20} fill="#1c2026" />
              <path d={`M${w} 0 l60 -20 v${h + 40} l-60 -20 z`} fill="#6b7480" stroke={K} strokeWidth={SW} />
            </g>
          ) : (
            <g>
              <circle cx={w / 2} cy={h / 2} r="46" fill="#7d8692" stroke={K} strokeWidth={SW} />
              <circle cx={w / 2} cy={h / 2} r="30" fill="#aab2bd" stroke={K} strokeWidth="2.5" />
              {Array.from({ length: 12 }, (_, i) => (
                <line
                  key={i}
                  x1={w / 2 + Math.cos((i * Math.PI) / 6) * 36}
                  y1={h / 2 + Math.sin((i * Math.PI) / 6) * 36}
                  x2={w / 2 + Math.cos((i * Math.PI) / 6) * 44}
                  y2={h / 2 + Math.sin((i * Math.PI) / 6) * 44}
                  stroke={K}
                  strokeWidth="2.5"
                />
              ))}
              <rect x={w - 40} y={h / 2 - 30} width="14" height="60" rx="6" fill="#aab2bd" stroke={K} strokeWidth="2.5" />
            </g>
          )}
          <Lamp x={24} y={24} on={st.open} />
        </g>
      );
    case 'rug':
      return (
        <g>
          <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill="#8c2f2f" stroke={K} strokeWidth={SW} />
          <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 22} ry={h / 2 - 12} fill="none" stroke="#c9a24a" strokeWidth="4" />
        </g>
      );
    case 'cabinet':
      return (
        <g>
          <rect width={w} height={h} rx="4" fill="#7d8b78" stroke={K} strokeWidth={SW} />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <rect x="14" y={14 + i * 94} width={w - 28} height="80" rx="3" fill={st.open && i === 1 ? '#2a2f2a' : '#8f9d89'} stroke={K} strokeWidth={SW} />
              <rect x={w / 2 - 26} y={34 + i * 94} width="52" height="10" rx="4" fill="#c9ccd4" stroke={K} strokeWidth="2" />
              <rect x={w / 2 - 22} y={52 + i * 94} width="44" height="18" fill="#efe3c4" stroke={K} strokeWidth="1.5" />
            </g>
          ))}
          {st.open && <rect x="6" y="160" width={w - 12} height="44" fill="#8f9d89" stroke={K} strokeWidth={SW} />}
          {!st.open && <circle cx={w - 26} cy="22" r="7" fill="#c9a24a" stroke={K} strokeWidth="2" />}
          <Lamp x={22} y={h - 20} on={st.open} />
        </g>
      );
    case 'corkboard':
      return (
        <g>
          <rect width={w} height={h} fill="#c48a52" stroke={K} strokeWidth={SW + 2} />
          <rect x="22" y="18" width="80" height="90" fill="#fff8b0" stroke={K} strokeWidth="2" transform="rotate(-5 60 60)" />
          <rect x="120" y="30" width="86" height="110" fill="#f5ecd6" stroke={K} strokeWidth="2" transform="rotate(4 160 80)" />
          <Lines x={128} y={48} w={68} n={6} gap={14} />
          <circle cx="60" cy="24" r="5" fill="#e0403a" stroke={K} strokeWidth="1.5" />
          <circle cx="164" cy="34" r="5" fill="#2f5d8c" stroke={K} strokeWidth="1.5" />
        </g>
      );
    case 'catalog':
      return (
        <g>
          <rect width={w} height={h} fill="#7a4a26" stroke={K} strokeWidth={SW} />
          {Array.from({ length: 3 }, (_, r) =>
            Array.from({ length: 4 }, (_, c) => {
              const lit = st.open || false;
              return (
                <g key={`${r}-${c}`}>
                  <rect x={14 + c * 60} y={14 + r * 66} width="52" height="56" fill="#8f5a2f" stroke={K} strokeWidth="2.5" />
                  <rect x={26 + c * 60} y={26 + r * 66} width="28" height="12" fill={lit ? '#fff3b0' : '#efe3c4'} stroke={K} strokeWidth="1.5" />
                  <circle cx={40 + c * 60} cy={54 + r * 66} r="4" fill="#c9a24a" stroke={K} strokeWidth="1.5" />
                </g>
              );
            }),
          )}
          <Lamp x={w - 16} y={-14} on={st.open} />
        </g>
      );

    // ---------------- arcade
    case 'poster-arcade':
      return (
        <g transform={`rotate(2 ${w / 2} ${h / 2})`}>
          <rect width={w} height={h} fill="#14102a" stroke={K} strokeWidth={SW} />
          <rect x="6" y="6" width={w - 12} height={h - 12} fill="none" stroke="#ff5ec4" strokeWidth="3" />
          <text x={w / 2} y="44" textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="20" fill="#ffd23f">
            HI-SCORE
          </text>
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <rect x="22" y={66 + i * 30} width="40" height="10" fill="#38b6ff" />
              <rect x="74" y={66 + i * 30} width={w - 100} height="10" fill="#44d07b" opacity={1 - i * 0.15} />
            </g>
          ))}
        </g>
      );
    case 'door-metal':
      return <Door w={w} h={h} st={st} fill="#5b6475" dark="#3a4150" metal />;
    case 'neon':
      return (
        <g>
          <rect width={w} height={h} rx="14" fill="#140e24" stroke={K} strokeWidth={SW} />
          <text x={w / 2} y={h / 2 + 14} textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="38" fill="none" stroke="#ff5ec4" strokeWidth="3" className="er-neon">
            GAME OVER
          </text>
        </g>
      );
    case 'bin':
      return (
        <g>
          <path d={`M6 10 h${w - 12} l-8 ${h - 10} h-${w - 28} z`} fill="#38b6ff" stroke={K} strokeWidth={SW} />
          <rect x="0" y="2" width={w} height="14" rx="4" fill="#1688cc" stroke={K} strokeWidth={SW} />
        </g>
      );
    case 'arcade-cabinet':
    case 'arcade-cabinet-2': {
      const live = art === 'arcade-cabinet';
      return (
        <g>
          <path d={`M10 0 h${w - 20} l10 ${h * 0.45} l-10 ${h * 0.12} v${h * 0.43} h-${w - 20} v-${h * 0.43} l-10 -${h * 0.12} z`} fill={live ? '#e0403a' : '#2f5d8c'} stroke={K} strokeWidth={SW} />
          <rect x="20" y="10" width={w - 40} height="40" fill="#ffd23f" stroke={K} strokeWidth="2.5" />
          <text x={w / 2} y="38" textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="18" fill={K}>
            {live ? 'QUIZ BLASTER' : 'TILT'}
          </text>
          <rect x="24" y="62" width={w - 48} height={h * 0.32} rx="8" fill={live ? (st.open ? '#103b22' : '#0b1a2c') : '#06070b'} stroke={K} strokeWidth={SW} />
          {live && !st.open && (
            <g className="er-blink">
              <text x={w / 2} y={62 + h * 0.18} textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="14" fill="#38b6ff">
                INSERT ANSWER
              </text>
            </g>
          )}
          {live && st.open && (
            <text x={w / 2} y={62 + h * 0.18} textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="16" fill="#44d07b">
              YOU WIN
            </text>
          )}
          <rect x="6" y={h * 0.57} width={w - 12} height="36" fill={live ? '#a8262f' : '#1f4266'} stroke={K} strokeWidth={SW} />
          <circle cx="50" cy={h * 0.57 + 18} r="9" fill={K} />
          <circle cx={w - 70} cy={h * 0.57 + 18} r="8" fill="#ffd23f" stroke={K} strokeWidth="2" />
          <circle cx={w - 44} cy={h * 0.57 + 18} r="8" fill="#38b6ff" stroke={K} strokeWidth="2" />
          <rect x={w / 2 - 22} y={h * 0.75} width="44" height="30" fill="#14102a" stroke={K} strokeWidth="2.5" />
          {live && <Lamp x={w / 2} y={h * 0.75 + 15} on={st.open} />}
        </g>
      );
    }
    case 'manual':
      return (
        <g transform={`rotate(-4 ${w / 2} ${h / 2})`}>
          <rect width={w} height={h} fill="#fff8b0" stroke={K} strokeWidth={SW} />
          <rect x="10" y="10" width={w - 20} height="14" fill="#ff5ec4" />
          <Lines x={12} y={34} w={w - 24} n={5} gap={13} />
        </g>
      );
    case 'claw':
      return (
        <g>
          <rect width={w} height={h} rx="6" fill="#ff5ec4" stroke={K} strokeWidth={SW} />
          <rect x="16" y="16" width={w - 32} height={h * 0.55} fill="#c6ecff" stroke={K} strokeWidth={SW} opacity=".9" />
          <line x1={w / 2} y1="16" x2={w / 2} y2={st.open ? h * 0.4 : 70} stroke={K} strokeWidth="3" />
          <path d={`M${w / 2 - 16} ${st.open ? h * 0.4 + 18 : 88} l16 -18 l16 18`} stroke={K} strokeWidth="4" fill="none" />
          {[0, 1, 2, 3, 4].map((i) => (
            <circle key={i} cx={36 + i * 38} cy={h * 0.55 - 10 - (i % 2) * 12} r="16" fill={['#ffd23f', '#44d07b', '#38b6ff', '#ff8c42', '#fff'][i]} stroke={K} strokeWidth="2.5" />
          ))}
          <rect x="16" y={h * 0.62} width={w - 32} height={h * 0.32} fill="#c43b98" stroke={K} strokeWidth={SW} />
          <rect x={w / 2 - 14} y={h * 0.68} width="28" height="36" rx="4" fill="#14102a" stroke={K} strokeWidth="2" />
          {!st.open && <rect x={w / 2 - 6} y={h * 0.7} width="12" height="4" fill="#ffd23f" />}
          <Lamp x={w - 36} y={h * 0.7} on={st.open} />
        </g>
      );
    case 'trophies':
      return (
        <g>
          <rect y={h - 18} width={w} height="18" fill="#6b3f8c" stroke={K} strokeWidth={SW} />
          {[0, 1, 2, 3].map((i) => (
            <g key={i} transform={`translate(${30 + i * 70} ${h - 18})`}>
              <rect x="-16" y="-14" width="32" height="14" fill="#7a4a26" stroke={K} strokeWidth="2" />
              <rect x="-4" y="-34" width="8" height="20" fill="#ffd23f" stroke={K} strokeWidth="2" />
              <path d={`M-22 -${78 + (i % 2) * 14} h44 q0 40 -22 44 q-22 -4 -22 -44 z`} fill={i === 2 ? '#c9ccd4' : '#ffd23f'} stroke={K} strokeWidth="2.5" />
            </g>
          ))}
          <rect x={w - 50} y={h - 70} width="40" height="52" fill="#fff8b0" stroke={K} strokeWidth="2" transform={`rotate(6 ${w - 30} ${h - 44})`} />
        </g>
      );
    case 'counter':
      return (
        <g>
          <rect width={w} height={h} fill="#38b6ff" stroke={K} strokeWidth={SW} />
          <rect x="10" y="10" width={w - 20} height="40" fill="#c6ecff" stroke={K} strokeWidth="2.5" />
          {Array.from({ length: 8 }, (_, i) => (
            <circle key={i} cx={30 + i * 44} cy="30" r="10" fill={['#ffd23f', '#ff5ec4', '#44d07b'][i % 3]} stroke={K} strokeWidth="2" />
          ))}
          <rect y="0" width={w} height="12" fill="#1688cc" stroke={K} strokeWidth={SW} />
        </g>
      );
    case 'vending':
      return (
        <g>
          <rect width={w} height={h} rx="6" fill="#44d07b" stroke={K} strokeWidth={SW} />
          <rect x="16" y="16" width={w * 0.58} height={h * 0.7} fill="#0b1a2c" stroke={K} strokeWidth={SW} />
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2].map((c) => <circle key={`${r}-${c}`} cx={40 + c * 38} cy={50 + r * 56} r="13" fill="#ffd23f" stroke={K} strokeWidth="2" />),
          )}
          <rect x={w * 0.66} y="30" width={w * 0.28} height="70" fill="#0b1a2c" stroke={K} strokeWidth="2.5" />
          {[0, 1, 2].map((r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={w * 0.68 + c * 28} y={112 + r * 26} width="22" height="20" rx="3" fill="#c9ccd4" stroke={K} strokeWidth="1.5" />))}
          <rect x="16" y={h * 0.78} width={w * 0.58} height="44" fill="#1c2b1f" stroke={K} strokeWidth="2.5" />
          {st.open && <circle cx={w * 0.3} cy={h * 0.78 + 22} r="13" fill="#ffd23f" stroke={K} strokeWidth="2.5" />}
          {!st.open && <Padlock x={w * 0.8} y={h * 0.72} s={0.9} />}
          <Lamp x={w * 0.8} y={h * 0.9} on={st.open} />
        </g>
      );
    case 'flyer':
      return (
        <g transform={`rotate(3 ${w / 2} ${h / 2})`}>
          <rect width={w} height={h} fill="#c6ecff" stroke={K} strokeWidth={SW} />
          <text x={w / 2} y="34" textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="15" fill="#e0403a">
            STAFF TIPS
          </text>
          <Lines x={14} y={52} w={w - 28} n={7} gap={14} color="#5a7a94" />
        </g>
      );
    case 'fusebox':
    case 'circuit':
      return (
        <g>
          <rect width={w} height={h} rx="6" fill={art === 'fusebox' ? '#5b6475' : '#3d6b4a'} stroke={K} strokeWidth={SW} />
          <rect x="14" y="14" width={w - 28} height={h - 28} rx="4" fill={art === 'fusebox' ? '#3a4150' : '#2a4d34'} stroke={K} strokeWidth="2.5" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <rect x={30 + i * 38} y="40" width="26" height="70" rx="4" fill={st.open ? '#44d07b' : '#c9ccd4'} stroke={K} strokeWidth="2" />
              <rect x={36 + i * 38} y={st.open ? 46 : 80} width="14" height="24" rx="3" fill={K} />
            </g>
          ))}
          <path d={`M30 ${h - 60} h${w - 60}`} stroke={st.open ? '#ffd23f' : '#6c7286'} strokeWidth="5" strokeDasharray="14 8" />
          <Lamp x={w - 34} y={h - 32} on={st.open} />
          <text x="30" y={h - 26} fontFamily="Bungee, sans-serif" fontSize="14" fill="#ffd23f">
            {st.open ? 'POWER' : 'ORDER?'}
          </text>
        </g>
      );

    // ---------------- workshop
    case 'chalkboard':
      return (
        <g>
          <rect width={w} height={h} fill="#7a4a26" stroke={K} strokeWidth={SW} />
          <rect x="12" y="12" width={w - 24} height={h - 24} fill="#2c3e33" />
          <path d={`M40 ${h - 50} q60 -90 120 -40 t110 -60`} stroke="#e6efe9" strokeWidth="3" fill="none" opacity=".8" />
          <Lines x={36} y={36} w={140} n={3} gap={16} color="#cfd8d2" />
          <rect x="30" y={h - 14} width="40" height="6" fill="#fff" />
        </g>
      );
    case 'door-machine':
      return <Door w={w} h={h} st={st} fill="#c9a24a" dark="#8a6a26" machine />;
    case 'cone':
      return (
        <g>
          <path d={`M${w / 2 - 8} 0 h16 l${w / 2 - 14} ${h - 14} h-${w - 12} z`} fill="#ff8c42" stroke={K} strokeWidth={SW} />
          <path d={`M${w * 0.32} ${h * 0.4} h${w * 0.36} l4 14 h-${w * 0.44} z`} fill="#fff" />
          <rect y={h - 16} width={w} height="16" rx="3" fill="#ff8c42" stroke={K} strokeWidth={SW} />
        </g>
      );
    case 'pegboard':
      return (
        <g>
          <rect width={w} height={h} fill="#c9a571" stroke={K} strokeWidth={SW} />
          {Array.from({ length: 8 }, (_, r) => Array.from({ length: 17 }, (_, c) => <circle key={`${r}-${c}`} cx={14 + c * 20} cy={14 + r * 22} r="2.5" fill="#8a6a3e" />))}
          <path d="M40 30 v90 M30 30 h20" stroke="#5b6475" strokeWidth="8" strokeLinecap="round" />
          <circle cx="120" cy="70" r="30" fill="none" stroke="#e0403a" strokeWidth="8" />
          <rect x="190" y="40" width="120" height="100" fill="#f5ecd6" stroke={K} strokeWidth="2" transform="rotate(-3 250 90)" />
          <Lines x={202} y={56} w={96} n={5} gap={15} />
        </g>
      );
    case 'workbench':
      return (
        <g>
          <rect width={w} height="26" fill="#a87a45" stroke={K} strokeWidth={SW} />
          <rect x="20" y="26" width="26" height={h - 26} fill="#8a6235" stroke={K} strokeWidth={SW} />
          <rect x={w - 46} y="26" width="26" height={h - 26} fill="#8a6235" stroke={K} strokeWidth={SW} />
          <rect x="46" y={h - 50} width={w - 92} height="14" fill="#8a6235" stroke={K} strokeWidth="2.5" />
          <path d="M120 0 l30 -40 h50 l30 40" fill="#c96a3a" stroke={K} strokeWidth="2.5" />
          <rect x="300" y="-14" width="90" height="14" fill="#5b6475" stroke={K} strokeWidth="2" />
        </g>
      );
    case 'toolbox':
      return (
        <g>
          <path d={`M${w * 0.3} 30 v-20 h${w * 0.4} v20`} stroke={K} strokeWidth="6" fill="none" />
          <rect y="30" width={w} height={h - 30} rx="6" fill="#e0403a" stroke={K} strokeWidth={SW} />
          <rect y="30" width={w} height="34" rx="6" fill={st.open ? '#a8262f' : '#ff5964'} stroke={K} strokeWidth={SW} />
          {st.open && <path d={`M20 30 l30 -40 l90 -10`} stroke="#5b6475" strokeWidth="8" strokeLinecap="round" fill="none" />}
          {!st.open && <Padlock x={w / 2} y={60} s={0.9} />}
          <Lamp x={w - 24} y={h - 22} on={st.open} />
        </g>
      );
    case 'scaffold':
      return (
        <g>
          {[0, 1].map((c) => (
            <g key={c}>
              <rect x={20 + c * (w - 56)} width="16" height={h} fill="#5b6475" stroke={K} strokeWidth="2.5" />
            </g>
          ))}
          {[0, 1, 2, 3].map((r) => (
            <g key={r}>
              <rect x="10" y={20 + r * 105} width={w - 20} height="16" fill="#c9a24a" stroke={K} strokeWidth="2.5" />
              {r < 3 && <line x1="36" y1={36 + r * 105} x2={w - 36} y2={20 + (r + 1) * 105} stroke="#5b6475" strokeWidth="6" />}
            </g>
          ))}
          {/* blocks stacked on the planks: building on what's there */}
          {[0, 1, 2].map((i) => (
            <rect key={i} x={70 + i * 50} y={-24 + 2 * 105 - i * 0} width="44" height="44" fill={['#e0403a', '#38b6ff', '#44d07b'][i]} stroke={K} strokeWidth="2.5" />
          ))}
          <rect x="140" y={3 * 105 - 60} width="110" height="80" fill="#f5ecd6" stroke={K} strokeWidth="2" transform={`rotate(4 195 ${3 * 105 - 20})`} />
          <Lines x={150} y={3 * 105 - 46} w={88} n={4} gap={14} />
        </g>
      );
    case 'crate':
      return (
        <g>
          <rect width={w} height={h} fill="#b8864c" stroke={K} strokeWidth={SW} />
          {st.open ? (
            <g>
              <rect x="10" y="10" width={w - 20} height={h - 20} fill="#3a2a16" />
              <path d={`M0 0 l-30 -50 h${w} l30 50`} fill="#c99a5e" stroke={K} strokeWidth={SW} />
            </g>
          ) : (
            <g>
              {[0, 1, 2, 3].map((i) => (
                <rect key={i} x="0" y={i * (h / 4)} width={w} height={h / 4} fill="none" stroke="#7a5a2e" strokeWidth="3" />
              ))}
              <line x1="0" y1="0" x2={w} y2={h} stroke="#7a5a2e" strokeWidth="10" />
              <text x={w / 2} y={h / 2 + 10} textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="22" fill={K} opacity=".7">
                FRAGILE
              </text>
            </g>
          )}
          <Lamp x={w - 20} y={20} on={st.open} />
        </g>
      );
    case 'bulb':
      return (
        <g>
          <line x1={w / 2} y1="0" x2={w / 2} y2={h * 0.5} stroke={K} strokeWidth="3" />
          <circle cx={w / 2} cy={h * 0.7} r={w * 0.28} fill="#fff3b0" stroke={K} strokeWidth={SW} />
          <circle cx={w / 2} cy={h * 0.7} r={w * 0.5} fill="#fff3b0" opacity=".18" />
        </g>
      );
    case 'locker':
      return (
        <g>
          <rect width={w} height={h} fill="#38b6ff" stroke={K} strokeWidth={SW} />
          <rect x="12" y="12" width={w - 24} height={h - 24} fill={st.open ? '#0f2c44' : '#2e9be0'} stroke={K} strokeWidth={SW} />
          {!st.open && [0, 1, 2, 3, 4].map((i) => <rect key={i} x={w / 2 - 40} y={30 + i * 14} width="80" height="6" rx="3" fill="#1688cc" />)}
          {!st.open && <Padlock x={w - 40} y={h / 2} s={0.9} />}
          {st.open && <path d={`M12 12 l-50 20 v${h - 64} l50 20 z`} fill="#2e9be0" stroke={K} strokeWidth={SW} />}
          <Lamp x={w / 2} y={h - 30} on={st.open} />
        </g>
      );
    case 'blueprint':
      return (
        <g transform={`rotate(-3 ${w / 2} ${h / 2})`}>
          <rect width={w} height={h} fill="#2f5d8c" stroke={K} strokeWidth={SW} />
          {Array.from({ length: 10 }, (_, i) => (
            <line key={i} x1={i * 22} y1="0" x2={i * 22} y2={h} stroke="#4a7aac" strokeWidth="1" />
          ))}
          <rect x="30" y="30" width="80" height="60" fill="none" stroke="#e6efe9" strokeWidth="3" />
          <circle cx="160" cy="70" r="26" fill="none" stroke="#e6efe9" strokeWidth="3" />
          <Lines x={30} y={110} w={150} n={3} gap={12} color="#c6ecff" />
        </g>
      );
    default:
      return <rect width={w} height={h} fill="#888" stroke={K} strokeWidth={SW} />;
  }
}

function Door({ w, h, st, fill, dark, metal, machine }: { w: number; h: number; st: ArtState; fill: string; dark: string; metal?: boolean; machine?: boolean }) {
  const needed = st.needed ?? 3;
  const fitted = st.fitted ?? 0;
  return (
    <g>
      <rect x="-12" y="-12" width={w + 24} height={h + 12} fill={K} />
      {st.open ? (
        <g>
          <rect width={w} height={h} fill="#fff3b0" />
          <rect width={w} height={h} fill="url(#er-daylight)" />
          <path d={`M0 0 l-${w * 0.35} 30 v${h - 60} l${w * 0.35} 30 z`} fill={fill} stroke={K} strokeWidth={SW} />
        </g>
      ) : (
        <g>
          <rect width={w} height={h} fill={fill} stroke={K} strokeWidth={SW} />
          {machine ? (
            <g>
              {Array.from({ length: 8 }, (_, i) => (
                <rect key={i} x="0" y={i * (h / 8)} width={w} height={h / 8} fill="none" stroke={dark} strokeWidth="3" />
              ))}
              <rect x="20" y={h * 0.3} width={w - 40} height={h * 0.32} rx="8" fill="#3a4150" stroke={K} strokeWidth={SW} />
            </g>
          ) : metal ? (
            <g>
              <rect x="20" y="24" width={w - 40} height="70" fill={dark} stroke={K} strokeWidth="2.5" />
              <text x={w / 2} y="68" textAnchor="middle" fontFamily="Bungee, sans-serif" fontSize="20" fill="#ffd23f">
                STAFF
              </text>
            </g>
          ) : (
            <g>
              <rect x="22" y="24" width={w - 44} height={h * 0.38} rx="4" fill="none" stroke={dark} strokeWidth="4" />
              <rect x="22" y={h * 0.52} width={w - 44} height={h * 0.4} rx="4" fill="none" stroke={dark} strokeWidth="4" />
            </g>
          )}
          {/* the slots for what you've found */}
          <g transform={`translate(${w / 2 - ((needed - 1) * 46) / 2} ${machine ? h * 0.46 : h * 0.5})`}>
            {Array.from({ length: needed }, (_, i) => (
              <g key={i} transform={`translate(${i * 46} 0)`}>
                <circle r="17" fill={i < fitted ? '#44d07b' : '#14161e'} stroke={K} strokeWidth={SW} />
                {i < fitted ? <path d="M-7 0 l5 5 l9 -10" stroke="#0b2414" strokeWidth="4" fill="none" /> : <rect x="-3" y="-8" width="6" height="16" rx="2" fill="#555" />}
              </g>
            ))}
          </g>
        </g>
      )}
    </g>
  );
}

// ------------------------------------------------------------------ items

export function ItemArt({ icon, size = 44 }: { icon: ItemIcon; size?: number }) {
  const body = (() => {
    switch (icon) {
      case 'key-small':
      case 'key-gold':
      case 'key-silver': {
        const c = icon === 'key-gold' ? '#ffd23f' : icon === 'key-silver' ? '#d6dae2' : '#c9a24a';
        return (
          <g transform="rotate(-35 50 50)">
            <circle cx="30" cy="50" r="16" fill={c} stroke={K} strokeWidth="5" />
            <circle cx="30" cy="50" r="6" fill="#1b1e29" />
            <rect x="44" y="45" width="42" height="10" fill={c} stroke={K} strokeWidth="4" />
            <rect x="70" y="55" width="8" height="12" fill={c} stroke={K} strokeWidth="3" />
            <rect x="80" y="55" width="6" height="9" fill={c} stroke={K} strokeWidth="3" />
          </g>
        );
      }
      case 'handle':
        return (
          <g>
            <rect x="18" y="40" width="64" height="18" rx="9" fill="#c9a24a" stroke={K} strokeWidth="5" />
            <circle cx="24" cy="49" r="16" fill="#c9a24a" stroke={K} strokeWidth="5" />
          </g>
        );
      case 'token':
        return (
          <g>
            <circle cx="50" cy="50" r="32" fill="#ffd23f" stroke={K} strokeWidth="5" />
            <circle cx="50" cy="50" r="20" fill="none" stroke="#d9a900" strokeWidth="4" />
            <path d="M42 50 h16 M50 42 v16" stroke={K} strokeWidth="5" />
          </g>
        );
      case 'keycard':
        return (
          <g>
            <rect x="16" y="28" width="68" height="46" rx="6" fill="#38b6ff" stroke={K} strokeWidth="5" />
            <rect x="24" y="38" width="20" height="14" rx="2" fill="#ffd23f" stroke={K} strokeWidth="2" />
            <rect x="50" y="60" width="26" height="5" fill={K} />
          </g>
        );
      case 'fuse':
        return (
          <g>
            <rect x="22" y="38" width="56" height="24" rx="4" fill="#c6ecff" stroke={K} strokeWidth="5" opacity=".95" />
            <rect x="12" y="36" width="14" height="28" rx="3" fill="#c9ccd4" stroke={K} strokeWidth="4" />
            <rect x="74" y="36" width="14" height="28" rx="3" fill="#c9ccd4" stroke={K} strokeWidth="4" />
            <path d="M28 50 q8 -8 14 0 t14 0 t14 0" stroke="#ff8c42" strokeWidth="3" fill="none" />
          </g>
        );
      case 'gear':
        return (
          <g>
            {Array.from({ length: 8 }, (_, i) => (
              <rect key={i} x="45" y="12" width="10" height="20" fill="#c9a24a" stroke={K} strokeWidth="3" transform={`rotate(${i * 45} 50 50)`} />
            ))}
            <circle cx="50" cy="50" r="24" fill="#c9a24a" stroke={K} strokeWidth="5" />
            <circle cx="50" cy="50" r="8" fill="#1b1e29" stroke={K} strokeWidth="3" />
          </g>
        );
      case 'crowbar':
        return <path d="M24 80 L70 28 q8 -8 14 0 l-4 6" stroke="#e0403a" strokeWidth="10" strokeLinecap="round" fill="none" />;
      case 'lever':
        return (
          <g>
            <rect x="44" y="20" width="12" height="56" rx="5" fill="#c9ccd4" stroke={K} strokeWidth="4" />
            <circle cx="50" cy="20" r="13" fill="#e0403a" stroke={K} strokeWidth="5" />
          </g>
        );
    }
  })();
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      {body}
    </svg>
  );
}

/** Shared gradients, rendered once per room. */
export function ArtDefs() {
  return (
    <defs>
      <clipPath id="er-clip">
        <rect width="1000" height="600" />
      </clipPath>
      <radialGradient id="er-vignette" cx="50%" cy="45%" r="75%">
        <stop offset="0.55" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity=".6" />
      </radialGradient>
      <linearGradient id="er-daylight" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#bfe6ff" />
        <stop offset="1" stopColor="#fff3b0" />
      </linearGradient>
    </defs>
  );
}
