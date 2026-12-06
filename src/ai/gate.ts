// respond: Round 3 owner password gate for live AI and email. Server only.
// The password is read on the server and is never logged, returned or written anywhere.

function ownerPassword(): string | undefined {
  const p = typeof process !== "undefined" ? process.env?.OWNER_PASSWORD : undefined;
  return p ? p : undefined;
}

/** Constant-time string compare: the time depends only on the length of the expected value. */
export function safeEqual(given: string, expected: string): boolean {
  const n = expected.length;
  let diff = given.length ^ n;
  for (let i = 0; i < n; i++) diff |= (given.charCodeAt(i % (given.length || 1)) || 0) ^ expected.charCodeAt(i);
  return diff === 0;
}

/** False when OWNER_PASSWORD is unset or the header is missing; otherwise a constant-time compare. */
export function isUnlocked(pass: string | null | undefined): boolean {
  const expected = ownerPassword();
  if (!expected || typeof pass !== "string" || !pass) return false;
  return safeEqual(pass, expected);
}
