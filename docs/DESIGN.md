# Heads Up: Design System ("Calm Instrument")

Heads Up interrupts people at a risky moment, so its screens must read in one glance, stay calm, and never tell anyone what to do. This page records what we took from the best mobile design systems, the rules we built, and the tokens in `app/constants/theme.ts`.

## 1. What we studied, and what we took

| Benchmark | What it does best | What Heads Up takes | What it leaves |
|---|---|---|---|
| **Apple HIG** (Health, Weather, Wallet, Settings) | Typographic hierarchy instead of decoration; large titles; inset grouped lists on a grey canvas; summary first, detail on demand (Health "Highlights"); one primary action per screen | Large-title headers, inset grouped rows with hairline dividers, a summary block ahead of the full table, one filled button per screen, concentric corner radii | Liquid Glass translucency: costly on Android, and blur under text hurts contrast |
| **Material 3 Expressive** (Pixel, Google apps) | Tonal surfaces instead of borders, larger shapes, emphasized type, 48 dp targets, bottom sheets with a handle, ripple feedback | Tonal containers, ripples (`android_ripple`), bottom sheets with a drag handle, Material Symbols icons; it feels native on Seeker and Pixel | Dynamic colour: the attention colour must stay fixed so the warning facts always look the same |
| **Stripe / Linear** | Restraint: one accent, neutral greys, tabular numbers, monospace identifiers, status pills | One indigo accent, tabular figures for every number, monospace addresses, small status pills | Dense dashboards |
| **Phantom / Apple Pay** (signing) | Shows what will happen before you sign, then a clear progress and result | Watch and Exit sheets: a "what happens" list, then a step tracker, then a result with the explorer link | Celebration animations |
| **Robinhood / Revolut** (finance) | A big number up front | A hero with symbol, name and the key numbers | Red/green as good/bad, confetti, gamification: they conflict with "facts, not verdicts" |
| **Severe-weather and safety alerts** (Apple Weather, Android Safety Check) | Calm, specific, icon plus label, no alarm language | Facts that deserve a second look get an amber icon and container, always with words | Sirens, shouting copy, red screens |

## 2. Principles

1. **Glance first.** Every screen answers its question in the first 400 dp: Home shows whether Heads Up is working, the card shows what stands out, a sheet shows what will happen.
2. **Facts, not verdicts.** Emphasis goes to *facts* (issuer can freeze, top 10 hold 93%), never to a judgement. There is no green "safe" state for a token, and no score.
3. **Amber means "look at this fact", nothing more.** It uses the Worker's own warning rules (`worker/src/card.ts` `lines()`): honeypot flagged, issuer can freeze, issuer can mint more, top 10 hold ≥ 50%, liquidity < $25k or no pools. Green is used only for *the app's* states (permission on, note confirmed), never for tokens.
4. **Never by colour alone.** Every coloured state also has an icon and words, and TalkBack reads each row as one sentence.
5. **One primary action.** One filled button per screen or sheet; everything else is tonal or text.
6. **Show the privacy, don't just claim it.** A lock line and the Activity link sit wherever data leaves the phone.
7. **Native, light, offline.** System font, the bundled Material Symbols font, no remote assets, no new network calls.

## 3. Tokens (`app/constants/theme.ts`)

### Colour (light)

| Role | Hex | Use | Contrast |
|---|---|---|---|
| `canvas` | `#F2F3F6` | Screen background (grouped canvas) | |
| `surface` | `#FFFFFF` | Cards, rows, sheets | |
| `surfaceMuted` | `#E9EBEF` | Tonal buttons, inputs, chips | |
| `hairline` | `#E2E5EA` | Dividers inside groups | non-text |
| `ink` | `#0F1419` | Primary text, hero background | 18.5:1 on surface |
| `ink2` | `#454D5A` | Secondary text | 8.5:1 on surface |
| `ink3` | `#5E6673` | Captions, metadata | 5.8:1 on surface, 5.2:1 on canvas |
| `accent` / `accentSoft` | `#3546C8` / `#ECEEFD` | Brand, primary button, links, selected | 7.3:1 white on accent; 6.4:1 on soft |
| `attention` / `attentionSoft` | `#8A4300` / `#FFF1DE` | Facts worth a second look | 6.6:1 |
| `positive` / `positiveSoft` | `#1D6B3B` / `#E5F4EA` | App state is fine; note confirmed | 5.7:1 |
| `critical` / `criticalSoft` | `#B42318` / `#FDECEA` | App errors; destructive actions | 5.8:1 |

All text pairs meet WCAG AA (≥ 4.5:1); the lowest is `ink3` on `canvas` at 5.2:1.

### Type (system font; numbers use tabular figures)

| Token | Size / line | Weight | Use |
|---|---|---|---|
| `largeTitle` | 32 / 38 | 800 | Home, onboarding |
| `title` | 26 / 32 | 800 | Card hero symbol, sheet result |
| `title2` | 20 / 26 | 700 | Section headers, sheet titles |
| `headline` | 17 / 22 | 600 | Row titles, fact values |
| `body` | 16 / 23 | 400 | Paragraphs |
| `callout` | 15 / 21 | 500 | Buttons, emphasized rows |
| `subhead` | 14 / 20 | 400 | Row subtitles |
| `footnote` | 13 / 18 | 400 | Metadata, attribution |
| `caption` | 12 / 16 | 600 | Pills, metric labels |
| `label` | 13 / 18 | 600 | Group labels (sentence case, like current iOS) |
| `mono` | 13 / 18 | 400 | Addresses, memos, request lines |

### Space, shape, depth

- Spacing on a 4 dp grid: 4, 8, 12, 16, 20, 24, 32, 40. Screen margin 16, group gap 24.
- Radius: 10 (chips, inputs), 14 (buttons, rows), 20 (cards), 28 (sheets, hero), full (pills, avatars). Inner radius = outer radius − padding (concentric).
- Depth comes from tone (white on `canvas`), not borders or heavy shadows. Sheets use a scrim of ink at 40%.
- Minimum touch target 48 dp; icons 20–24 dp, in 36–40 dp tonal circles where they lead a row.

## 4. Components (`app/components/ui.tsx`)

| Component | Notes |
|---|---|
| `Screen`, `LargeTitle` | Canvas background, safe areas, large-title header with optional trailing icon buttons |
| `Group` + `Row` | Inset grouped list (Apple Settings pattern): optional sentence-case label, white card, hairline dividers, leading icon tile, title, subtitle, trailing value or chevron |
| `Button` | `filled` (accent), `tonal` (`surfaceMuted`), `plain` (text), `destructive`; 52 dp, radius 14, ripple, busy spinner |
| `IconButton` | 44 dp circle for headers |
| `Icon` | Material Symbols via `expo-symbols` (bundled font) |
| `Pill` | Small status label: neutral, accent, attention, positive, critical; always text, optional icon |
| `StatusRow` | Icon tile + sentence + detail + optional action; states `ok`, `todo`, `checking` |
| `Callout` | Tinted container for notes and errors (attention, critical, accent, neutral) |
| `Sheet` | Bottom sheet: scrim, 28 dp top radius, drag handle, title row with close |
| `StepTracker` | Signing progress: done, current (spinner), upcoming |
| `FactTile` / `FactRow` | Hero metrics and the full facts list; amber when the Worker's rule flags the fact |
| `TokenAvatar` | Initials in a tonal circle, colour derived from the token string (decorative only) |
| `Attribution` | "Data by CoinGecko API" with the CoinGecko mark colour, 13 sp, link role |

## 5. Screen patterns

- **Home:** large title with Activity and Settings icon buttons; a status hero (listening / needs attention with fix-its); "Try it"; Recent tokens and Watching as grouped rows with avatars and chevrons. Each Watching row says what changed since you watched: the first change that holds in amber with a warning icon (as flagged facts on the card), otherwise the liquidity and price moves in neutral grey, then when it was last checked. A **Check now** row ends the list.
- **Onboarding:** brand mark, one-sentence promise, privacy card, numbered step cards that turn into ticks, progress count, the Done button in a sticky footer. When step 1 or 2 turns done, the screen scrolls the next unfinished step (or "Try it") into view, because its button would otherwise sit below the fold behind the footer. It does not move while chat apps are being ticked, and it does not animate when the system asks for reduced motion.
- **Card:** hero (avatar, `$SYMBOL`, name, address with copy), "Stands out" amber facts first, a 2×2 metric grid, the full facts group, attribution, then a bottom action bar with Watch (filled) and Details / Exit (tonal).
- **Candidates:** a plain explanation, then equal rows (no row is highlighted); "On CoinGecko" is a neutral pill.
- **Sheets (Watch, Exit):** what will happen → step tracker → result with the explorer link.
- **Activity, Settings, Privacy:** grouped lists; requests in monospace; destructive action last, in red text.

## 6. Labels the tests rely on

`app/e2e/judge-path.sh` and the Fake Wallet suite find elements by text and test id. Keep these exact strings and ids when changing screens: "Allow notifications", "Turn on notification access", `open-access-after-guide`, "Send test notification", "Card ready …", the card button "Watch", "Connect wallet and sign", "Watching. Devnet confirmed the note.", `watch-close`, `nav-activity`, `onboarding`, `onboarding-done`, "Network requests (n)", and the request line "POST api.devnet.solana.com (sendTransaction)". The script skips any target behind the onboarding footer, since the UI dump still lists hidden views.
