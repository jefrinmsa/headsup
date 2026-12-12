// Builds the Solana dApp Store media from the app icon and docs/screenshots (needs ffmpeg on PATH).
//   node dapp-store/make-media.mjs
// Output in dapp-store/media: icon-512.png (opaque), banner-1200x600.png, preview-1..7.png (1080×1920, 9:16).
// Rules it follows (docs.solanamobile.com/dapp-store/listing-page-guidelines): icon 512×512 with a background,
// banner 1200×600, 4–8 previews of the same size, PNG/JPG, at most 3 MB each. Check with: node dapp-store/check.mjs
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const out = join(here, 'media')
const img = (f) => join(root, 'app', 'assets', 'images', f)
const shot = (f) => join(root, 'docs', 'screenshots', f)

// Fonts: Segoe UI on Windows; set FONT_BOLD / FONT_REGULAR elsewhere (for example DejaVuSans-Bold.ttf).
const FONT_BOLD = process.env.FONT_BOLD ?? 'C:/Windows/Fonts/segoeuib.ttf'
const FONT_REGULAR = process.env.FONT_REGULAR ?? 'C:/Windows/Fonts/segoeui.ttf'

// The store screenshots: facts only, the same promises the README makes.
const PREVIEWS = [
  ['card-notification.png', 'Token in a chat?', 'Facts arrive a second later'],
  ['card-screen.png', 'Facts, not verdicts', 'What stands out is marked in amber'],
  ['candidates.png', 'Never guesses a ticker', 'Several tokens share it? You choose'],
  ['details.png', 'Price and pools', 'Hourly price, top pools, liquidity'],
  ['watch-sheet.png', 'Watch a token', 'Your wallet signs, Heads Up pays'],
  ['home.png', 'Know what changed', 'Alerts when a watched token moves'],
  ['activity.png', 'Your messages stay put', 'See every request the app made'],
]

/**
 * A drawtext option value. Two parsers read it: the filtergraph parser removes the single quotes (protecting
 * commas and semicolons), then the option parser splits on ':' and reads '\' escapes. So ':' and '\' are
 * backslash-escaped inside the quotes, and a quote itself closes, escapes and reopens them.
 */
const q = (s) => `'${String(s).replace(/[\\:]/g, '\\$&').replaceAll("'", "'\\''")}'`
const text = (font, s, size, color, x, y) =>
  `drawtext=fontfile=${q(font)}:text=${q(s)}:expansion=none:fontsize=${size}:fontcolor=${color}:x=${x}:y=${y}`

function ffmpeg(args) {
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: 'inherit' })
}

mkdirSync(out, { recursive: true })

// Icon: the adaptive icon's two layers flattened (full square, no transparency), 512×512, RGB.
ffmpeg([
  '-i', img('android-icon-background.png'),
  '-i', img('android-icon-foreground.png'),
  '-filter_complex', '[0][1]overlay,scale=512:512,format=rgb24',
  '-frames:v', '1', join(out, 'icon-512.png'),
])

// Banner: background layer, the rounded icon, name and line. 1200×600, RGB.
ffmpeg([
  '-i', img('android-icon-background.png'),
  '-i', img('icon.png'),
  '-filter_complex',
  [
    '[0]scale=1200:1200,crop=1200:600[b]',
    '[1]scale=280:280[i]',
    `[b][i]overlay=100:160,${text(FONT_BOLD, 'Heads Up', 104, 'white', 440, 170)},` +
      `${text(FONT_REGULAR, 'Token facts the moment a chat mentions one', 32, '0xE4E7FF', 446, 320)},` +
      `${text(FONT_REGULAR, 'Data by CoinGecko API', 26, '0xC9CEF5', 446, 385)},format=rgb24`,
  ].join(';'),
  '-frames:v', '1', join(out, 'banner-1200x600.png'),
])

// Previews: caption above the screenshot on the brand background. 1080×1920 (9:16), RGB.
PREVIEWS.forEach(([file, title, line], i) => {
  ffmpeg([
    '-i', img('android-icon-background.png'),
    '-i', shot(file),
    '-filter_complex',
    [
      '[0]scale=1920:1920,crop=1080:1920[b]',
      '[1]scale=-2:1440[s]',
      `[b][s]overlay=(W-w)/2:370,${text(FONT_BOLD, title, 68, 'white', '(w-text_w)/2', 120)},` +
        `${text(FONT_REGULAR, line, 44, '0xE4E7FF', '(w-text_w)/2', 225)},` +
        `${text(FONT_REGULAR, 'Data by CoinGecko API', 28, '0xC9CEF5', '(w-text_w)/2', 1850)},format=rgb24`,
    ].join(';'),
    '-frames:v', '1', join(out, `preview-${i + 1}.png`),
  ])
})

console.log(`dApp Store media written to ${out}`)
