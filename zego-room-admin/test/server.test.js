import { describe, it, expect, vi } from "vitest";
import request from "supertest";

vi.mock("../src/zego/client.js", () => {
  const fake = { get: async () => ({ httpStatus: 200, body: { Code: 0, Message: "ok" } }) };
  return { defaultClient: fake, createClient: () => fake };
});

const { default: app } = await import("../app.js");
const agent = request.agent(app);

describe("end-to-end", () => {
  it("login (form) -> dashboard -> kickout -> audit", async () => {
    await agent.post("/login").type("form").send({ appId: "1", serverSecret: "s" }).expect(302);
    const dash = await agent.get("/rooms/r1").expect(200);
    expect(dash.text).toContain("在线人数");
    await agent.post("/rooms/r1/kickout").type("form").send({ userIds: ["u1"] }).expect(302);
    const audit = await agent.get("/audit").expect(200);
    expect(audit.text).toContain("KickOutUser");
  });

  it("URL query login -> dashboard directly", async () => {
    const r = await request(app).get("/rooms/r1?appId=42&serverSecret=abc").expect(200);
    expect(r.text).toContain("在线人数");
  });

  it("URL 缺 serverSecret 时不自动登录，跳 /login", async () => {
    const r = await request(app).get("/rooms/r1?appId=42").expect(302);
    expect(r.headers.location).toBe("/login");
  });
});
