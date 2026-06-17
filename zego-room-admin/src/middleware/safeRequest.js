export function readString(v) { if (Array.isArray(v)) return v[0]; return v == null ? "" : String(v); }
export function readUserIds(v) {
  if (Array.isArray(v)) return v.map(String).filter(Boolean);
  if (typeof v === "string" && v.length) return v.split(",").map(s => s.trim()).filter(Boolean);
  return [];
}
export function ensureMaxUsers(ids, max = 5) {
  if (ids.length === 0) throw new Error("至少选择 1 个用户");
  if (ids.length > max) throw new Error(`最多 ${max} 个用户`);
  return ids;
}
