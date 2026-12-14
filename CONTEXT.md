# Nukhah Mobile

Muslim matchmaking app. Signed-up users go through a funnel before reaching the main app: profile, masjid affiliation, references. Membership (payment) is not part of that funnel — it's checked separately, only when a user tries to express interest or respond to one.

## Language

**Sign Up**:
Creates the Supabase auth account directly (name, nationality, date of birth, phone, email, password — including the 18+ check) and leads straight into Onboarding. Replaces the old Application system — there is no review/approval step. Previously, "applying" created the auth account too, but left the user waiting in a `pending` state for admin review before Onboarding could begin.
_Avoid_: "Application" or "apply" for this flow — those terms now refer only to the legacy system below.

**Application (legacy)**:
The pre-removal signup path: `brother_application`/`sister_application` rows with a `pending`/`approved`/`rejected` status, reviewed by an admin before the applicant could proceed. Removed in favour of Sign Up (no more review gate). The tables are kept in the database as historical record only — no app code reads or writes them anymore.
_Avoid_: Treating these tables as live data, or joining to them for current user info — see [[nukhbah-web-main CONTEXT.md]] for what replaced the email join. Also avoid assuming every Legacy Application account finished onboarding back then — many were approved (an auth account exists) but never completed Profile Setup, and are still trickling through it today; see Sign-Up Prefill below for why that matters.

**Sign-Up Prefill**:
First/last name, date of birth, and phone, captured once at Sign Up and copied into `user_metadata` so Profile Setup (`app/(onboarding)/profile-setup.tsx` on mobile, `src/pages/ProfileSetup.tsx` on web) can show them read-only instead of asking twice. Legacy Application accounts predate this, as do accounts created by an out-of-date mobile build still hitting the old Application-era signup path after web had already moved to Sign Up (both cases leave `user_metadata` missing these fields at account-creation time, most commonly `date_of_birth`) — Profile Setup detects this per-field (not account-wide) and falls back to a normal editable input with the same validation Sign Up uses, rather than blocking the user or silently saving a blank value. Edit Profile (`app/(auth)/edit-profile.tsx` on mobile, `src/pages/EditProfile.tsx` on web) carries the same fallback for `date_of_birth` specifically, keyed off whether the brother/sister row itself already has one — this covers profiles that were saved with a blank DOB before Profile Setup's validation existed (web's Profile Setup didn't enforce this field before this fix).
_Avoid_: Treating a missing prefill field as account corruption needing "contact support" — it's an expected gap for this cohort, with a designed self-service fallback. Also avoid assuming Edit Profile ever lets DOB be *changed* once set — the fallback field there only ever appears when the stored value is already blank, not as a general edit.

**Onboarding**:
The post-Sign-Up setup funnel — `app/(onboarding)/`: profile-intro → profile-setup → masjid-affiliation → references. Each screen is a *task* the user must complete, tracked by `OnboardingProgress` and the `userStatus.onboardingCompleted` flag. Does not include payment — see Membership Gate.
_Avoid_: Assuming payment is one of the tasks — it was, before the paywall moved to interest-action time (see [[nukhah-mobile docs/adr/0003]]); `app/(onboarding)/payment.tsx` no longer exists.

**Membership Gate**:
The rule that a user must have an active subscription (`subscribers.subscribed = true`) before they can express interest, or accept/reject a received one — checked in `app/(auth)/profile/[id].tsx`'s handlers and enforced at the database level via a trigger on `interests`, same pattern as the Wali Gate. `withdrawInterest` is deliberately exempt. Blocked users are sent to `app/(auth)/payment.tsx`, which resumes the exact action that triggered the gate once the purchase is confirmed (polling `subscribers` briefly first, since the RevenueCat webhook that updates it lands asynchronously after the purchase itself succeeds). See [[nukhah-mobile docs/adr/0003]].
_Avoid_: Confusing with Testing Mode, which is a separate, additional bypass (`userStatus.testingMode || userStatus.paid`), not the gate itself.

**Testing Mode**:
A global (not per-user) flag in `app_settings` (`key = 'testing_mode'`). Currently the only thing it affects is the Membership Gate: when true, `userStatus.testingMode || userStatus.paid` is satisfied for everyone regardless of subscription status. It has no effect on Onboarding, which never checks payment.
_Avoid_: Conflating with a user-level setting — it affects everyone at once. Also avoid assuming it still gates onboarding — that was true before [[nukhah-mobile docs/adr/0003]], not after.

**Top Match**:
A brother/sister profile scoring `compatibility_score` ≥ 0.7 (the same 70%-vector/30%-hard-rule blend described in `docs/matching-engine.md`, and the same number already shown as "X% match" on every card) relative to the viewer. On both Discover and Local tabs, Top Matches are pulled into their own "⭐ Top Matches" section above the regular sorted list, on both mobile and web — not merely sorted first within one list. Capped at 10, highest score first; anyone qualifying beyond the 10th falls back into the regular list rather than disappearing. If nobody clears the threshold, the section doesn't render at all; the screen looks exactly like it does without this feature.
_Avoid_: Confusing with the plain sort order — every list is already sorted by `compatibility_score` descending regardless of Top Match status; Top Match is a separate, hard-threshold *section*, not just "whoever's first."

**Onboarding gate**:
The redirect logic in `app/(auth)/_layout.tsx` that re-evaluates `userStatus` every time an `(auth)` screen renders and force-navigates users who haven't finished Onboarding to the correct step. This is the authority for where a user resumes after closing and reopening the app.

**Wali Gate**:
The rule that a sister profile must have `wali_name` and `wali_phone` filled in *and* have passed Wali Review before she can express interest, or accept/decline a received interest. `wali_relationship`, `wali_email`, and `wali_preferred_contact` are optional extras — not every wali has an email. Wali fields stay optional in profile-setup — a sister can finish Onboarding without one — so this is enforced at the point of the interest action, not at profile-setup. Enforced at the database level (not just client-side) since mobile and web each have their own independent interest-handling code with no shared backend layer. See [[nukhah-mobile docs/adr/0001]] for why it's DB-level, [[nukhah-mobile docs/adr/0002]] for why it requires review.
_Avoid_: Confusing with `applied_by_wali` — a separate flag recording whether the wali is the one who filled in the profile-setup form on the sister's behalf, not whether wali info exists at all.

**Aqeedah**:
A brother/sister profile field (`brother.aqeedah` / `sister.aqeedah`) capturing theological methodology — `salafi_ahlul_hadith` or `other`. Required at Profile Setup and on the Edit Profile screen (blocks saving the whole form, on both platforms) — but nullable at the DB level, since it was added after profiles already existed and there's no honest value to backfill existing rows with. A pre-existing profile with `aqeedah: null` can still be browsed/matched on normally; it's only blocked from saving *edits* until the owner sets it, which is the actual backfill mechanism — there is no separate migration or forced prompt outside Edit Profile.
_Avoid_: Adding a DB `NOT NULL` constraint — this field's required-ness lives entirely at the app layer specifically so existing rows aren't broken.

**Own Ethnicity vs Preferred Ethnicity**:
A profile's own ethnicity (`brother.ethnicity` / `sister.ethnicity`, single value) and its partner-ethnicity preference (`brother.preferred_ethnicity` / `sister.preferred_ethnicity`, array) share the same picker UI (`HierarchicalEthnicityPicker` on mobile, `EthnicityPicker` on web) but are not symmetric: "open to all X backgrounds" is a valid idea for a *preference* (you don't mind which Pakistani sub-background your partner has) but not for your *own* identity (you either belong to a specific sub-background or you don't — there's nothing to be "open to" about yourself). Both still let you stop at a bare parent value (e.g. "Pakistani" with no sub-background specified) for consistency with parents that have no sub-ethnicities at all — only the wording differs: a preference frames it as "Any {Parent} — open to all backgrounds," your own ethnicity frames the identical value as "Just {Parent}," with no "open to" language.
_Avoid_: Assuming the picker is identical for both fields just because it's the same component — the "open to all" framing must stay preference-only, which web already enforces (`multiSelect` prop) and mobile is being fixed to match. Also avoid assuming the underlying stored value differs between the two framings — "Just Pakistani" and "Any Pakistani" both save the exact same bare-parent string.

**Online Status**:
A profile's presence indicator, shown as a dot + text label ("Online" or "Last seen X ago") on both search-result cards and the full profile page, on mobile and web. Backed by `brother.last_active_at` / `sister.last_active_at` (`timestamptz`), bumped by a heartbeat every 60 seconds while the app is foregrounded/the tab is visible — not Supabase Realtime Presence. A profile counts as Online if `last_active_at` is within the last 5 minutes (the heartbeat interval is shorter than this threshold specifically so timer jitter never flickers someone to "Last seen" between beats); otherwise the label shows a relative "Last seen" time computed from the same column. Always visible to all viewers for now — no per-user opt-out exists yet.
_Avoid_: Assuming this uses Realtime Presence channels (like the notification system does) — it deliberately doesn't, to keep the mechanism to a single polled/computed column instead of a stateful channel.

**Wali Review**:
The admin approve/reject workflow a sister's wali details must pass before the Wali Gate opens — a trust/safety check that the wali info looks genuine, since anyone can type a plausible-looking name/phone/email. Tracked by `sister.wali_review_status`: absent/null (not submitted), `pending`, `approved`, or `rejected` (with `wali_reject_reason`). Editing any wali field resets an approved or rejected sister back to `pending` automatically — there is no "approved forever" state once content changes.
_Avoid_: Confusing with imam verification or reference verification (`verification_status: 'pending' | 'verified' | 'rejected'` on masjid affiliation and references) — these are separate review tracks with their own tables and their own status values (`verified`, not `approved`). A sister can be wali-approved and reference-unverified at the same time; they don't gate each other.
