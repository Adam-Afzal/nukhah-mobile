// Same rules as Sign Up (components/SignUpForm.tsx) — kept separate so
// Profile Setup's fallback input (for accounts missing date_of_birth in
// user_metadata) validates identically without re-deriving the logic.
export function validateDateOfBirth(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Required';

  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return 'Use YYYY-MM-DD format (e.g. 1990-01-15)';

  const [, y, m, d] = match;
  const dob = new Date(`${y}-${m}-${d}T00:00:00`);
  const roundTrips =
    dob.getFullYear() === Number(y) &&
    dob.getMonth() + 1 === Number(m) &&
    dob.getDate() === Number(d);

  if (isNaN(dob.getTime()) || !roundTrips) return 'Not a real date';

  const minAge = new Date();
  minAge.setFullYear(minAge.getFullYear() - 18);
  if (dob > minAge) return 'You must be at least 18 years old';

  return null;
}
