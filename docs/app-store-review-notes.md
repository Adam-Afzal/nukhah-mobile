# App Store Review Notes — this build

(Paste the relevant parts of this into App Store Connect's "App Review Information" → Notes field. Not committed with real credentials — fill in the demo account line yourself before pasting.)

## Demo account

Email: [YOUR DEMO EMAIL]
Password: [YOUR DEMO PASSWORD]

This account is fully set up so the reviewer isn't blocked by any of the app's verification steps:
- Wali information submitted and approved (sisters only — not applicable if your demo account is a brother)
- Masjid affiliation / imam verification completed
- Active membership, so subscription-gated actions (expressing interest, accepting/declining interest) work immediately

## What this app does

Mithaq is a matchmaking app for practicing Muslims seeking marriage. Users create a profile (brother or sister), get verified through their local masjid/imam, and browse/express interest in compatible profiles. Sisters' interest actions go through their wali (guardian) for oversight, consistent with Islamic marriage practices.

## What changed in this build

- Fixed a bug where a user without an active membership could, in some cases, see a dead-end error (no way to subscribe) instead of a prompt to purchase membership when trying to express interest or respond to interest.
- Fixed a bug where force-quitting the app and reopening it would sometimes sign the user out even though their session was still valid.
- Added online/last-active status indicators to profiles.
- Fixed Android-specific UI issues with several profile dropdown fields (build, marital status, prayer consistency, aqeedah, living arrangements) that displayed incorrectly on some devices.
- Filter and data-quality fixes with no visible UI impact beyond allowing multiple selections in one profile filter.

## Subscription / in-app purchase

This app uses an auto-renewing subscription (monthly membership) to unlock the ability to express interest in a profile and accept/decline interest received. Browsing profiles does not require a subscription. The subscription is implemented via RevenueCat on top of StoreKit — standard auto-renewing subscription, manageable via the device's App Store subscription settings, with no custom cancellation flow to review.

## Account creation / verification flow (context for the reviewer)

New users sign up, set up a profile, and submit:
- A masjid affiliation, verified by that masjid's imam (asynchronous — may take time in production, but the demo account above is pre-verified)
- For sisters, a wali's contact details, reviewed by an admin before interest actions are unlocked (demo account above is pre-approved)
- At least one personal reference, contacted via SMS for verification

None of these steps block basic use of the app (browsing, editing your own profile) — they only gate expressing/accepting interest, which is why the demo account is pre-verified to let the reviewer test that flow directly.

## Age requirement

Users must be 18 or older to create an account — date of birth is collected and validated at sign-up.

## Contact

[Your support email / phone, if Apple asks you to provide one separately from the account holder info already on file.]
