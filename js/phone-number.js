export function normalizeIndianMobile(value) {
  const compact = String(value ?? "").trim().replace(/[\s()-]/g, "");
  const match = compact.match(/^(?:\+?91)?([6-9]\d{9})$/);
  return match ? `+91${match[1]}` : null;
}
