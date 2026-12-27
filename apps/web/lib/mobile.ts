/** Accepts 09XXXXXXXXX or +639XXXXXXXXX. */
export function normalizeMobile(input: string) {
  const match = /^(?:\+?63|0)(9\d{9})$/.exec(input.replace(/[\s()-]/g, ""));
  return match ? `+63${match[1]}` : undefined;
}
