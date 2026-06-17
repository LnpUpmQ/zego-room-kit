import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { initDb, recordAudit, listAudit } from "../src/db.js";
describe("audit db", () => {
  let tmp;
  beforeEach(() => {
    tmp = path.resolve(`./data/test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    fs.mkdirSync("./data", { recursive: true });
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  });
  it("records and lists entries", () => {
    initDb(tmp);
    recordAudit({ roomId: "r1", action: "KickoutUser", operator: "admin", request: { RoomId: "r1" }, response: { Code: 0, Message: "success" }, zegoCode: 0, success: true });
    const rows = listAudit({ roomId: "r1", limit: 10 });
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe("KickoutUser");
    expect(rows[0].success).toBe(1);
  });
  it("strips Signature from request", () => {
    initDb(tmp);
    recordAudit({ roomId: "r1", action: "X", operator: "admin", request: { RoomId: "r1", Signature: "leak" }, response: {}, zegoCode: 0, success: true });
    const rows = listAudit({ limit: 1 });
    expect(rows[0].request).not.toContain("Signature");
  });
});
