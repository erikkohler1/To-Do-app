// Creates the app icons in public/icons from one SVG drawing.
// Run with:  npm run icons
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')
mkdirSync(outDir, { recursive: true })

// A check mark inside a rounded square, on a deep blue background.
// `inset` shrinks the artwork so it stays inside the "safe zone" of maskable icons.
function iconSvg({ rounded, inset }) {
  const s = 512
  const pad = s * inset
  const box = s - pad * 2
  const scale = box / 512
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4c8df6"/>
      <stop offset="1" stop-color="#1b4fbf"/>
    </linearGradient>
  </defs>
  <rect width="${s}" height="${s}" rx="${rounded ? 112 : 0}" fill="url(#bg)"/>
  <g transform="translate(${pad} ${pad}) scale(${scale})">
    <rect x="112" y="112" width="288" height="288" rx="72" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="28"/>
    <path d="M176 262 L235 321 L346 196" fill="none" stroke="#ffffff" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`
}

const plain = Buffer.from(iconSvg({ rounded: false, inset: 0 }))
const maskable = Buffer.from(iconSvg({ rounded: false, inset: 0.1 }))

await sharp(plain).resize(192, 192).png().toFile(join(outDir, 'icon-192.png'))
await sharp(plain).resize(512, 512).png().toFile(join(outDir, 'icon-512.png'))
await sharp(maskable).resize(512, 512).png().toFile(join(outDir, 'icon-maskable-512.png'))
// iPhone home-screen icon: square, no transparency (iOS rounds the corners itself).
await sharp(plain).resize(180, 180).flatten({ background: '#1b4fbf' }).png().toFile(join(outDir, 'apple-touch-icon.png'))
writeFileSync(join(outDir, 'favicon.svg'), iconSvg({ rounded: true, inset: 0 }))

console.log('Icons written to', outDir)
