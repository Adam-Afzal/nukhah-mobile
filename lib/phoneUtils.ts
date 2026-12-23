// lib/phoneUtils.ts
// See CONTEXT.md "Reference" and docs/adr/0005 — mirrors the normalization
// done by the enforce_reference_phone_gate() Postgres trigger, so client-side
// validation and the DB backstop agree on what counts as "the same number."

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const trimmed = digits.startsWith('0') ? digits.slice(1) : digits;
  return trimmed.slice(-10);
}

export function phonesMatch(a: string, b: string): boolean {
  const normalizedA = normalizePhone(a);
  const normalizedB = normalizePhone(b);
  if (normalizedA.length < 7 || normalizedB.length < 7) return false;
  return normalizedA === normalizedB;
}
