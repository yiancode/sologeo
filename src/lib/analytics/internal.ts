const OWNER = "yian20133213@gmail.com";
export function isInternalEmail(email?: string | null): boolean {
  if (!email) return false;
  const configured = (process.env.ADMIN_INTERNAL_EMAILS ?? "")
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  return new Set([OWNER, ...configured]).has(email.toLowerCase());
}
