// Checks the dApp Store listing against the portal's rules before anything is submitted.
//   node dapp-store/check.mjs            offline checks
//   node dapp-store/check.mjs --online   also checks that the website, privacy and terms links answer 200
//   node dapp-store/check.mjs --apk <path-to-apk>   also checks the APK's package, versions, ABIs and signer
// Rules: docs.solanamobile.com/dapp-store/listing-page-guidelines, submit-new-app, build-and-sign-an-apk.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const listing = JSON.parse(readFileSync(join(here, 'listing.json'), 'utf8'))
const app = JSON.parse(readFileSync(join(here, '..', 'app', 'app.json'), 'utf8')).expo
const args = process.argv.slice(2)
const problems = []
const notes = []
const fail = (m) => problems.push(m)

// --- listing text ---
const len = (s) => [...(s ?? '')].length
if (!listing.app_name || len(listing.app_name) > 25) fail(`app_name must be 1–25 characters (${len(listing.app_name)})`)
if (!listing.short_description || len(listing.short_description) > 50)
  fail(`short_description must be 1–50 characters (${len(listing.short_description)})`)
if (!listing.long_description) fail('long_description is empty')
if (!listing.whats_new) fail('whats_new is empty')
if (!/Data by CoinGecko API/.test(listing.long_description)) fail('long_description must credit "Data by CoinGecko API"')
// Facts, not verdicts (CLAUDE.md invariant 3), in the store copy too.
const verdict = /\b(safe|legit|scam|rug|moon|recommend|guaranteed)\b/i
for (const k of ['app_name', 'short_description', 'long_description', 'whats_new'])
  if (verdict.test(listing[k])) fail(`${k} contains a verdict word: ${listing[k].match(verdict)[0]}`)

// --- identity: the portal matches the APK by package name, which can never change ---
if (listing.package_name !== app.android?.package)
  fail(`package_name ${listing.package_name} differs from app.json android.package ${app.android?.package}`)
if (!Number.isInteger(app.android?.versionCode)) fail('app.json android.versionCode is missing')
if (!app.version) fail('app.json version is missing')

// --- links: public HTTPS pages (the portal checks them) ---
for (const k of ['website', 'privacy_policy_url', 'terms_url'])
  if (!/^https:\/\/\S+$/.test(listing[k] ?? '')) fail(`${k} must be an https:// URL`)
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(listing.support_email ?? ''))
  notes.push('support_email is not set: the portal asks for one (fill it in listing.json or in the portal)')

// --- media ---
/** Width, height and colour type from a PNG's IHDR chunk (colour type 2 = RGB, so it can't be transparent). */
function png(file) {
  const b = readFileSync(file)
  if (b.readUInt32BE(0) !== 0x89504e47 || b.toString('ascii', 12, 16) !== 'IHDR') return null
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25], bytes: b.length }
}
const MAX_BYTES = 3 * 1024 * 1024
function media(rel, check) {
  const file = join(here, rel)
  if (!existsSync(file)) return fail(`${rel} is missing (run node dapp-store/make-media.mjs)`)
  const p = png(file)
  if (!p) return fail(`${rel} is not a PNG`)
  if (p.bytes > MAX_BYTES) fail(`${rel} is over 3 MB`)
  check(p, rel)
  return p
}
media(listing.media.icon, (p, rel) => {
  if (p.w !== 512 || p.h !== 512) fail(`${rel} must be 512×512 (is ${p.w}×${p.h})`)
  if (p.colorType !== 2) fail(`${rel} must have a background (save as RGB, no alpha)`)
})
media(listing.media.banner, (p, rel) => {
  if (p.w !== 1200 || p.h !== 600) fail(`${rel} must be 1200×600 (is ${p.w}×${p.h})`)
})
const previews = listing.media.previews ?? []
if (previews.length < 4 || previews.length > 8) fail(`4–8 previews are required (${previews.length})`)
let first = null
for (const rel of previews) {
  media(rel, (p) => {
    if (!first) {
      first = p
      if (p.w * 16 !== p.h * 9 && p.w * 9 !== p.h * 16) fail(`${rel}: the first preview must be 9:16 or 16:9`)
    } else if (p.w !== first.w || p.h !== first.h) fail(`${rel} must match the first preview (${first.w}×${first.h})`)
  })
}
const listed = new Set(previews.map((p) => p.replace(/^media\//, '')))
for (const f of readdirSync(join(here, 'media')).filter((f) => f.startsWith('preview-')))
  if (!listed.has(f)) notes.push(`media/${f} is not listed in listing.json`)

// --- optional: links answer ---
if (args.includes('--online')) {
  for (const k of ['website', 'privacy_policy_url', 'terms_url']) {
    try {
      const r = await fetch(listing[k], { method: 'GET', redirect: 'follow' })
      if (r.status !== 200) fail(`${k} answered ${r.status}: ${listing[k]}`)
    } catch (e) {
      fail(`${k} unreachable: ${listing[k]} (${e.message})`)
    }
  }
}

// --- optional: the APK (APK only, release-signed, arm64-v8a, same package, current versions) ---
const apkAt = args.indexOf('--apk')
if (apkAt !== -1) {
  const apk = args[apkAt + 1]
  if (!apk || !existsSync(apk)) fail(`--apk: file not found: ${apk}`)
  else {
    if (!apk.endsWith('.apk')) fail('the dApp Store accepts an .apk only (not .aab)')
    const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT
    const bt = sdk && join(sdk, 'build-tools')
    const latest = bt && existsSync(bt) ? readdirSync(bt).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop() : null
    if (!latest) fail('ANDROID_HOME/build-tools not found: cannot inspect the APK')
    else {
      const aapt = join(bt, latest, process.platform === 'win32' ? 'aapt.exe' : 'aapt')
      // apksigner's own launcher is a .bat on Windows; running its jar directly needs no shell.
      const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java'
      const apksigner = join(bt, latest, 'lib', 'apksigner.jar')
      const badging = execFileSync(aapt, ['dump', 'badging', apk], { encoding: 'utf8' })
      const pkg = badging.match(/package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/)
      if (!pkg) fail('could not read the APK package line')
      else {
        if (pkg[1] !== listing.package_name) fail(`APK package ${pkg[1]} differs from ${listing.package_name}`)
        if (Number(pkg[2]) !== app.android.versionCode) fail(`APK versionCode ${pkg[2]} differs from app.json ${app.android.versionCode}`)
        if (pkg[3] !== app.version) fail(`APK versionName ${pkg[3]} differs from app.json ${app.version}`)
        notes.push(`APK ${pkg[1]} ${pkg[3]} (versionCode ${pkg[2]}), ${(statSync(apk).size / 1048576).toFixed(1)} MB`)
      }
      if (!/native-code:.*'arm64-v8a'/.test(badging)) fail('the APK must include arm64-v8a')
      if (/application-debuggable/.test(badging)) fail('the APK is a debug build')
      const certs = execFileSync(java, ['-jar', apksigner, 'verify', '--print-certs', apk], { encoding: 'utf8' })
      const dn = certs.match(/certificate DN: (.+)/)?.[1] ?? ''
      if (/CN=Android Debug/.test(dn)) fail('the APK is signed with the debug key')
      const sha = certs.match(/certificate SHA-256 digest: ([0-9a-f]+)/)?.[1]
      notes.push(`signer ${dn}, certificate SHA-256 ${sha}`)
    }
  }
}

for (const n of notes) console.log(`note: ${n}`)
if (problems.length) {
  for (const p of problems) console.error(`FAIL: ${p}`)
  process.exit(1)
}
console.log(`dApp Store listing OK: ${previews.length} previews, icon, banner, ${listing.package_name} ${app.version} (${app.android.versionCode})`)
