/**
 * Eight calm landscape backgrounds for the focus timer, drawn as SVG.
 * Motion is limited to a few slow opacity/position changes (cheap for the
 * battery) and is switched off by `still` and by the system's "Reduce motion".
 */
import { useId, type ReactNode } from 'react'
import type { SceneId } from '../../lib/focus/scenes'

const W = 1600
const H = 1000

/** Deterministic pseudo-random numbers, so the art looks the same every time. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function stars(count: number, seed: number, maxY: number) {
  const rand = seeded(seed)
  return Array.from({ length: count }, (_, i) => ({
    x: rand() * W,
    y: rand() * maxY,
    r: 0.8 + rand() * 1.8,
    twinkle: i % 5 === 0,
    delay: rand() * 6,
  }))
}

/** A row of pine trees standing on `baseY`. */
function pines(xs: number[], baseY: number, height: number, rand: () => number) {
  return xs
    .map((x) => {
      const h = height * (0.7 + rand() * 0.5)
      const w = h * 0.34
      const tiers = 4
      let d = ''
      for (let t = 0; t < tiers; t++) {
        const top = baseY - h + (t * h) / (tiers + 0.6)
        const bottom = top + h / 2.1
        const half = (w / 2) * (0.55 + (t / tiers) * 0.6)
        d += `M${x} ${top} L${x + half} ${bottom} L${x - half} ${bottom} Z `
      }
      d += `M${x - 3} ${baseY - h * 0.2} h6 v${h * 0.2} h-6 Z`
      return d
    })
    .join(' ')
}

const STARS_CITY = stars(40, 7, 420)
const STARS_PEAKS = stars(140, 21, 620)

function Svg({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label={label}
    >
      {children}
    </svg>
  )
}

function Mountains({ id }: { id: string }) {
  return (
    <Svg label="Misty mountains at sunrise">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7d9cc6" />
          <stop offset="0.45" stopColor="#e7b9a6" />
          <stop offset="0.7" stopColor="#f7d9b6" />
        </linearGradient>
        <radialGradient id={`${id}sun`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset="0.35" stopColor="#ffe6b5" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd9a0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}mist`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      <circle cx="820" cy="560" r="260" fill={`url(#${id}sun)`} className="anim-glow" />
      <circle cx="820" cy="560" r="62" fill="#fff4d8" />
      <path d="M0 600 L140 520 L260 570 L420 470 L560 545 L700 480 L860 560 L1010 470 L1160 540 L1320 460 L1460 530 L1600 490 V1000 H0Z" fill="#a9b4cc" />
      <rect className="anim-drift" x="-100" y="540" width="1800" height="140" fill={`url(#${id}mist)`} />
      <path d="M0 700 L180 610 L330 680 L520 580 L690 690 L860 600 L1040 700 L1220 610 L1400 690 L1600 620 V1000 H0Z" fill="#7d8eaf" />
      <rect className="anim-drift-slow" x="-100" y="660" width="1800" height="150" fill={`url(#${id}mist)`} />
      <path d="M0 820 L220 720 L400 800 L600 710 L800 820 L1000 730 L1200 820 L1400 740 L1600 800 V1000 H0Z" fill="#4c5f82" />
      <path d="M0 920 L300 840 L600 900 L900 830 L1200 910 L1600 850 V1000 H0Z" fill="#2f3d5a" />
    </Svg>
  )
}

function Lake({ id }: { id: string }) {
  const rand = seeded(3)
  const left = pines([60, 130, 190, 260, 320, 380, 450], 640, 210, rand)
  const right = pines([1180, 1240, 1310, 1370, 1440, 1500, 1560], 640, 220, rand)
  return (
    <Svg label="Lake with pines at dusk">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#262552" />
          <stop offset="0.4" stopColor="#5d3f78" />
          <stop offset="0.6" stopColor="#c0637a" />
          <stop offset="0.66" stopColor="#f0a05c" />
        </linearGradient>
        <linearGradient id={`${id}lake`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c7737c" />
          <stop offset="0.25" stopColor="#6a4677" />
          <stop offset="1" stopColor="#1f1d40" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      <circle cx="820" cy="640" r="90" fill="#ffd08a" opacity="0.8" className="anim-glow" />
      <path d="M0 620 C200 560 380 600 560 575 C760 545 960 600 1160 570 C1340 545 1480 590 1600 570 V660 H0Z" fill="#3a2f5c" />
      <rect y="640" width={W} height={H - 640} fill={`url(#${id}lake)`} />
      <g className="anim-shimmer" fill="#ffd9a0">
        <rect x="770" y="670" width="100" height="3" rx="1.5" />
        <rect x="740" y="705" width="160" height="3" rx="1.5" />
        <rect x="785" y="745" width="70" height="3" rx="1.5" />
        <rect x="720" y="790" width="200" height="3" rx="1.5" opacity="0.6" />
      </g>
      <path d={left} fill="#191330" />
      <path d={right} fill="#191330" />
      <g transform="translate(0 1280) scale(1 -1)" opacity="0.25">
        <path d={left} fill="#191330" />
        <path d={right} fill="#191330" />
      </g>
    </Svg>
  )
}

function Ocean({ id }: { id: string }) {
  return (
    <Svg label="Ocean sunset">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#35295e" />
          <stop offset="0.35" stopColor="#9b4a78" />
          <stop offset="0.55" stopColor="#f07f5f" />
          <stop offset="0.62" stopColor="#ffc078" />
        </linearGradient>
        <linearGradient id={`${id}sea`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a4a78" />
          <stop offset="1" stopColor="#1c1838" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      <g className="anim-drift-slow" fill="#f6a07a" opacity="0.45">
        <ellipse cx="380" cy="300" rx="220" ry="16" />
        <ellipse cx="1180" cy="240" rx="260" ry="14" />
        <ellipse cx="900" cy="380" rx="180" ry="10" />
      </g>
      <circle cx="800" cy="620" r="120" fill="#ffd98c" />
      <rect y="620" width={W} height={H - 620} fill={`url(#${id}sea)`} />
      <g fill="#ffd98c" className="anim-shimmer">
        <rect x="700" y="640" width="200" height="5" rx="2.5" />
        <rect x="730" y="670" width="140" height="4" rx="2" />
        <rect x="680" y="705" width="240" height="4" rx="2" />
        <rect x="750" y="745" width="100" height="3" rx="1.5" />
        <rect x="710" y="790" width="180" height="3" rx="1.5" opacity="0.6" />
        <rect x="760" y="840" width="80" height="3" rx="1.5" opacity="0.5" />
      </g>
    </Svg>
  )
}

function City({ id }: { id: string }) {
  const rand = seeded(11)
  const back: { x: number; w: number; h: number }[] = []
  for (let x = 0; x < W; ) {
    const w = 70 + rand() * 90
    back.push({ x, w, h: 200 + rand() * 260 })
    x += w + 6
  }
  const front: { x: number; w: number; h: number }[] = []
  for (let x = -20; x < W; ) {
    const w = 90 + rand() * 120
    front.push({ x, w, h: 140 + rand() * 300 })
    x += w + 10
  }
  const windows: { x: number; y: number; twinkle: boolean }[] = []
  for (const b of front) {
    for (let wx = b.x + 14; wx < b.x + b.w - 16; wx += 24) {
      for (let wy = H - b.h + 20; wy < H - 30; wy += 32) {
        if (rand() < 0.28) windows.push({ x: wx, y: wy, twinkle: rand() < 0.15 })
      }
    }
  }
  return (
    <Svg label="City skyline at twilight">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f1636" />
          <stop offset="0.45" stopColor="#2d3a78" />
          <stop offset="0.75" stopColor="#8a6aae" />
          <stop offset="1" stopColor="#e8a29d" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      {STARS_CITY.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#ffffff" opacity="0.7" className={s.twinkle ? 'anim-twinkle' : undefined} style={s.twinkle ? { animationDelay: `${s.delay}s` } : undefined} />
      ))}
      <circle cx="1260" cy="210" r="34" fill="#f5ecd5" opacity="0.9" />
      <g fill="#2b2f5c">
        {back.map((b, i) => (
          <rect key={i} x={b.x} y={H - b.h - 120} width={b.w} height={b.h + 120} />
        ))}
      </g>
      <g fill="#141a35">
        {front.map((b, i) => (
          <rect key={i} x={b.x} y={H - b.h} width={b.w} height={b.h} />
        ))}
      </g>
      <g fill="#ffd98a">
        {windows.map((w, i) => (
          <rect key={i} x={w.x} y={w.y} width="10" height="14" rx="1" opacity="0.85" className={w.twinkle ? 'anim-twinkle' : undefined} />
        ))}
      </g>
    </Svg>
  )
}

function Forest({ id }: { id: string }) {
  const rand = seeded(5)
  const xs = (start: number, step: number) => Array.from({ length: Math.ceil(W / step) + 1 }, (_, i) => start + i * step + rand() * 20)
  return (
    <Svg label="Forest in morning light">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfe0d0" />
          <stop offset="0.6" stopColor="#f3efc8" />
        </linearGradient>
        <linearGradient id={`${id}ray`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffbe0" stopOpacity="0.7" />
          <stop offset="1" stopColor="#fffbe0" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      <path d={pines(xs(0, 60), 640, 260, rand)} fill="#a9cdb2" />
      <g className="anim-glow">
        <polygon points="980,0 1140,0 760,1000 520,1000" fill={`url(#${id}ray)`} opacity="0.5" />
        <polygon points="1200,0 1290,0 1060,1000 920,1000" fill={`url(#${id}ray)`} opacity="0.35" />
      </g>
      <path d={pines(xs(-30, 85), 780, 330, rand)} fill="#6b9f7b" />
      <path d={pines(xs(10, 120), 960, 430, rand)} fill="#335f45" />
      <rect y="940" width={W} height="60" fill="#284c37" />
    </Svg>
  )
}

function Desert({ id }: { id: string }) {
  return (
    <Svg label="Desert dunes at golden hour">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f1b96c" />
          <stop offset="0.5" stopColor="#f6cf95" />
          <stop offset="0.65" stopColor="#fbe3b8" />
        </linearGradient>
        <radialGradient id={`${id}sun`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff6dd" />
          <stop offset="1" stopColor="#fff0c8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      <circle cx="1080" cy="430" r="220" fill={`url(#${id}sun)`} className="anim-glow" />
      <circle cx="1080" cy="430" r="70" fill="#fff3d0" />
      <path d="M0 640 C260 560 520 600 760 630 C1000 660 1260 580 1600 610 V1000 H0Z" fill="#e8a55e" />
      <path d="M0 720 C300 650 560 760 860 700 C1120 650 1380 720 1600 680 V1000 H0Z" fill="#d78845" />
      <path d="M0 830 C260 760 520 820 760 790 C1060 750 1300 860 1600 790 V1000 H0Z" fill="#b9692f" />
      <path d="M0 930 C340 860 700 950 1000 900 C1260 860 1440 920 1600 900 V1000 H0Z" fill="#8f4b24" />
    </Svg>
  )
}

function Peaks({ id }: { id: string }) {
  return (
    <Svg label="Snowy peaks under stars">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#040a1c" />
          <stop offset="0.6" stopColor="#13224d" />
          <stop offset="1" stopColor="#2d3f73" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      {STARS_PEAKS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#ffffff" opacity={s.twinkle ? undefined : 0.75} className={s.twinkle ? 'anim-twinkle' : undefined} style={s.twinkle ? { animationDelay: `${s.delay}s` } : undefined} />
      ))}
      <path d="M1290 150 a60 60 0 1 0 50 95 a48 48 0 1 1 -50 -95z" fill="#eef2fb" opacity="0.9" />
      <path d="M0 760 L260 470 L420 640 L640 360 L860 620 L1060 420 L1280 650 L1440 520 L1600 640 V1000 H0Z" fill="#3a4a7a" />
      <g fill="#e6edf8">
        <path d="M260 470 L310 525 L285 520 L262 545 L238 515 L215 520Z" />
        <path d="M640 360 L720 455 L690 445 L655 480 L625 450 L590 465 L600 410Z" />
        <path d="M1060 420 L1125 495 L1095 488 L1070 512 L1040 485 L1010 495Z" />
        <path d="M1440 520 L1490 570 L1465 566 L1442 585 L1420 565 L1400 568Z" />
      </g>
      <path d="M0 860 L200 760 L420 840 L640 750 L880 850 L1100 770 L1340 850 L1600 780 V1000 H0Z" fill="#1d2748" />
      <path d="M0 950 L400 890 L800 940 L1200 880 L1600 930 V1000 H0Z" fill="#111833" />
    </Svg>
  )
}

function Hills({ id }: { id: string }) {
  return (
    <Svg label="Rolling green hills">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fb8e6" />
          <stop offset="0.7" stopColor="#d6ecfa" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      <g fill="#ffffff" opacity="0.9" className="anim-drift">
        <ellipse cx="320" cy="220" rx="120" ry="34" />
        <ellipse cx="400" cy="200" rx="80" ry="40" />
        <ellipse cx="1120" cy="160" rx="150" ry="36" />
        <ellipse cx="1210" cy="140" rx="90" ry="42" />
      </g>
      <g fill="#ffffff" opacity="0.7" className="anim-drift-slow">
        <ellipse cx="760" cy="300" rx="110" ry="26" />
        <ellipse cx="820" cy="285" rx="70" ry="30" />
      </g>
      <path d="M0 600 C220 520 460 520 700 580 C940 640 1200 520 1600 560 V1000 H0Z" fill="#a8d98a" />
      <path d="M0 700 C260 620 520 700 820 660 C1100 620 1340 700 1600 650 V1000 H0Z" fill="#7cc463" />
      <path d="M0 810 C300 730 600 830 900 780 C1180 735 1400 800 1600 770 V1000 H0Z" fill="#53a24a" />
      <path d="M0 920 C360 850 760 940 1100 890 C1320 860 1480 900 1600 890 V1000 H0Z" fill="#337d38" />
    </Svg>
  )
}

const SCENE_COMPONENTS: Record<SceneId, (props: { id: string }) => ReactNode> = {
  mountains: Mountains,
  lake: Lake,
  ocean: Ocean,
  city: City,
  forest: Forest,
  desert: Desert,
  peaks: Peaks,
  hills: Hills,
}

/** A full-bleed background. `still` turns off all motion (used for thumbnails). */
export function Scene({ scene, still, className = '' }: { scene: SceneId; still?: boolean; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const Art = SCENE_COMPONENTS[scene] ?? Mountains
  return (
    <div className={`absolute inset-0 overflow-hidden ${still ? 'scene-static' : ''} ${className}`}>
      <Art id={id} />
    </div>
  )
}
