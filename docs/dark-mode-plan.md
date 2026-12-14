# Dark Mode — Scoping Notes

Status: scoped, not started. Picked back up whenever we decide to build it.

## What exists today

- No theme infrastructure in the main app. `ThemedText`/`ThemedView` (`components/themed-text.tsx`, `components/themed-view.tsx`) are unused Expo boilerplate — every real screen hardcodes its own colors in `StyleSheet.create`.
- Pre-auth screens already have a fixed dark palette (`#0A0E1A` bg, `#C9A961` gold, `#E8D7B5` text, `#1A1F2E` inputs) — this is permanent by design, not a toggle, and is unrelated to this work.
- `app/(auth)/settings.tsx` already exists — natural home for an in-app light/dark/system toggle.

## Scale

~1,079 hardcoded hex color references across 30 files.

By file (hex color count):
- `app/(auth)/index.tsx` — 143 (search)
- `app/(auth)/interests.tsx` — 95
- `app/(auth)/settings.tsx` — 79
- `app/(auth)/profile/[id].tsx` — 79
- `app/(auth)/edit-profile.tsx` — 78
- `app/(onboarding)/profile-setup.tsx` — 90
- `app/(auth)/verification-status.tsx` — 68
- `app/(onboarding)/masjid-affiliation.tsx` — 55
- `app/(auth)/notifications.tsx` — 53
- `app/(imam)/dashboard.tsx` — 47
- `app/(onboarding)/references.tsx` — 37
- `app/(auth)/interest-received/[interestId].tsx` — 38
- `app/(auth)/interest-answers/[interestId].tsx` — 38
- `app/(auth)/payment.tsx` — 26
- `app/(auth)/questions/[id].tsx` — 25
- `app/(imam)/login.tsx` — 16
- `app/(onboarding)/profile-intro.tsx` — 12
- `app/(auth)/explore.tsx` — 4
- `app/(auth)/_layout.tsx` — 2
- Shared components: `SignUpForm.tsx` (26), `HierarchicalEthnicityPicker.tsx` (22), `searchablePicker.tsx` (17), `waliContactCard.tsx` (14), `OnboardingProgress.tsx` (14)

## The palette is smaller than it looks

13 colors account for ~91% of all references:

| Hex | Count | Likely role |
|---|---|---|
| `#7B8799` | 209 | muted text |
| `#070A12` | 205 | primary text |
| `#F2CC66` | 189 | gold accent |
| `#E7EAF0` | 100 | border |
| `#FFFFFF` | 89 | surface/card |
| `#F7F8FB` | 51 | background |
| `#17803A` | 32 | success |
| `#9CA3AF` | 27 | muted text (secondary shade) |
| `#E03A3A` | 23 | danger |
| `#FFF9E6` | 17 | accent surface (gold-tinted) |
| `#F8F1DA` | 17 | accent surface (gold-tinted) |
| `#EAF5EE` | 11 | success surface |
| `#B7312C` | 10 | danger (darker shade) |

The remaining ~30 distinct colors (2-7 uses each) are mostly status-badge tints (amber/orange/red variants) — these probably should stay fixed across themes rather than flip, since they're semantic (warning/error), not background/surface.

## Plan

1. **Infrastructure** (~1 session): `ThemeProvider` context + palette object (light/dark variant per token) + `Appearance` (RN) for system-setting detection + `AsyncStorage` to persist an explicit user override (light/dark/system).
2. **Toggle UI** in `app/(auth)/settings.tsx`.
3. **File-by-file conversion**: replace hardcoded hex with theme tokens. Not a pure find-replace — each file needs a judgment pass (e.g. status badge colors likely stay fixed; backgrounds/text/borders flip). Recommended order: highest-traffic screens first (search `index.tsx`, `profile/[id].tsx`, `settings.tsx`), then the rest.

## Open decision

Full sweep across all 30 files in one go, vs. phased (infrastructure + toggle + highest-traffic screens first, rest later) — not yet decided.
