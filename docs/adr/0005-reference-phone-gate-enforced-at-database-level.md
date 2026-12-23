# Enforce the reference self-number gate at the database level, not just client-side

References are entered on 4 independent screens — `app/(onboarding)/references.tsx` and `app/(auth)/verification-status.tsx` on mobile, `src/pages/onboarding/Reference.tsx` and `src/pages/MyAccount.tsx` on web — each inserting into the `reference` table directly, with no shared backend layer between them. This is the same structural fact that led to [[nukhah-mobile docs/adr/0001]] (Wali Gate) and [[nukhah-mobile docs/adr/0003]] (Membership Gate) enforcing their rules in Postgres rather than trusting any one client.

A user was able to submit a reference using their own phone number (`brother.phone`/`sister.phone`), or reuse the same phone number across multiple references for the same user — defeating the point of an independent third-party character reference.

**Decision**: enforce this as a Postgres trigger on `reference` INSERT (not UPDATE — references are insert-only on both platforms, with no edit path), rejecting a new reference row if `reference_phone` matches either the submitting user's own phone or any phone already used in one of their other references. Matching strips non-digit characters and normalizes away a leading country code/trunk zero first, so differently-formatted versions of the same number (e.g. `+447911123456` vs `07911 123 456`) still match rather than only catching exact string equality. Client-side checks are kept on all 4 screens for a fast, friendly error message before the round-trip; the database remains the source of truth.

**Considered Options**
- Client-side only, duplicated across 4 screens on two platforms — rejected for the same reason ADR 0001 and ADR 0003 rejected it: a bug or regression in any one of the 4 screens silently reopens the gap with no backstop, and a future caller inserting into `reference` directly (e.g. admin tooling) wouldn't be covered at all.
- Database-level (chosen) — one migration, applies uniformly regardless of which of the 4 screens (or any future one) performs the insert.

**Scope note**: deliberately limited to the `reference` table/`reference_phone` column. `sister.wali_phone` has the same underlying risk (a sister entering her own number as her wali's) but was explicitly kept out of scope — Wali Review already provides a human review layer references don't have, and bundling both into one change risked scope creep on a task framed narrowly around references.
