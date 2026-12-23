# Language Translation (English / Arabic / Urdu) — Scoping Notes

Status: scoped, not started. Picked back up whenever we decide to build it.

## What exists today

- No i18n infrastructure in either repo: no `i18next`/`react-i18next`/`expo-localization`, no `I18nManager`/RTL handling anywhere. Every user-facing string is hardcoded directly in JSX, `Alert.alert()` calls, and option-label arrays.
- Arabic **and** Urdu are both RTL (Urdu uses the Perso-Arabic script, same writing direction as Arabic) — so this isn't "English + 2 more languages," it's "LTR + RTL, twice." Only English is LTR among the three target languages.
- Two separate codebases (mobile + web) each need their own extraction pass — no shared string layer between them today.
- Many option labels (marital status, build, beard/hijab commitment, prayer consistency, aqeedah, living arrangements, wali contact) are the exact same domain vocabulary duplicated across both repos — see `CLAUDE.md`'s DB tables section and this session's beard/build backfill work. These only need translating **once**, then copied into both repos' locale files.

## Scale

**Mobile** — ~550-600 user-facing strings across 24 files with real content (7 of 31 screens are pure layout/redirects with zero strings — not counted).

By file (rough JSX text-literal count; `SignUpForm.tsx` count includes alerts/labels/placeholders):
- `app/(onboarding)/profile-setup.tsx` — 29
- `app/(auth)/profile/[id].tsx` — 29
- `app/(auth)/edit-profile.tsx` — 29
- `app/(auth)/index.tsx` — 26
- `app/(auth)/settings.tsx` — 22
- `app/(imam)/dashboard.tsx` — 21 *(staff-facing — candidate for exclusion, see below)*
- `app/(auth)/interests.tsx` — 17
- `components/SignUpForm.tsx` — ~68 (shared by both brother/sister sign-up flows)
- `app/(auth)/verification-status.tsx` — 11
- `app/(auth)/payment.tsx` — 10
- `app/(auth)/interest-received/[interestId].tsx` — 9
- Remaining ~14 smaller screens — 1-7 each

**Web** — 53 non-trivial `.tsx` files (excluding shadcn `ui/` primitives):
- `src/pages/ProfileSetup.tsx` — 77
- `src/pages/AdminDashboard.tsx` — 74 *(staff-facing — candidate for exclusion)*
- `src/pages/EditProfile.tsx` — 73
- `src/pages/Privacy.tsx` — 32
- `src/pages/Browse.tsx` — 26
- `src/pages/Index.tsx` — 25
- `src/pages/Terms.tsx` — 23
- `src/components/Navigation.tsx` — 23
- `src/pages/ProfileDetail.tsx` — 19
- `src/pages/ImamDashboard.tsx` — 14 *(staff-facing — candidate for exclusion)*
- Remaining ~40 smaller pages — 1-13 each

## Plan

### Phase 1 — Mobile infrastructure (do once, pays for itself immediately)
- Add `i18next` + `react-i18next` + `expo-localization` (device-locale detection, with a manual override for an in-app language switcher later).
- Create `locales/en.json`, `locales/ar.json`, `locales/ur.json`, namespaced by screen (`profile_setup.*`, `search.*`, `settings.*`, etc.).
- Build an `options.json` namespace **first**, before touching any screen — the 8 shared dropdown enums (build, marital status, beard/hijab commitment, prayer consistency, aqeedah, living arrangements, wali contact) are reused identically across `profile-setup.tsx`, `edit-profile.tsx`, and `index.tsx`'s filters. Extracting once instead of four times is the single biggest time-saver available here.

### Phase 2 — Mobile extraction, ordered by string count (highest-value first)
`profile-setup.tsx` / `profile/[id].tsx` / `edit-profile.tsx` → `index.tsx` → `settings.tsx` → `SignUpForm.tsx` → `interests.tsx` → remaining smaller screens.
`(imam)/dashboard.tsx` excluded from scope by default (staff-facing, not member-facing).

### Phase 3 — Mobile RTL (deliberately last, not parallel with extraction)
Verify the English re-skin is pixel-identical to today first (zero visual regression — proves extraction alone didn't break anything), then flip `I18nManager.forceRTL(true)` and fix layout per-screen once real Arabic/Urdu translated text exists to test against. Doing this blind, without real translated strings, means redoing it.

### Phase 4 — Web, same pattern
- `i18next` + `react-i18next` + `i18next-browser-languagedetector` (browser-locale detection, mirrors mobile's library choice).
- Same `options.json`-first approach — and since mobile/web share identical domain vocabulary, the *translated* option strings only need writing once and copying into both repos' locale files, not re-translating twice.
- Extraction order: `ProfileSetup.tsx` / `EditProfile.tsx` → `Browse.tsx` → `Index.tsx` → `Navigation.tsx` → `ProfileDetail.tsx` → remaining smaller pages.
- `AdminDashboard.tsx` and `ImamDashboard.tsx`/imam-login excluded from scope by default — same reasoning as mobile's imam dashboard.

## Open decisions

- **Imam/admin dashboards**: excluded from scope by default above (staff tools, not member-facing) — confirm this is actually wanted, since it's ~95 strings saved across both repos if excluded (21 mobile imam dashboard + 74 web admin + 14 web imam dashboard).
- **Translation source**: proper human/professional translation recommended over machine translation, given this is religious/relationship content — not yet decided who does this or when in the timeline it happens relative to Phase 2/4 extraction.
- **Full sweep vs. phased**: not yet decided whether to do all of Phase 1+2 (mobile) in one pass, or stop after infrastructure + highest-traffic screens and leave the rest for later — same open question as the dark mode plan.
