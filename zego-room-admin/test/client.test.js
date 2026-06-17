import { describe, it, expect, vi, afterEach } from "vitest";
import { createClient, ZegoError } from "../src/zego/client.js";

afterEach(() => vi.restoreAllMocks());

const fakeSign = () => ({ SignatureNonce: "n", Timestamp: 1, Signature: "s", SignatureVersion: "2.0" });

describe("zego client", () => {
  it("GETs rtc-api.zego.im with signed query", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 200, text: async () => JSON.stringify({ Code: 0, Message: "success" }) });
    const client = createClient({ fetchImpl: fetchMock, sign: fakeSign });
    const res = await client.get({ appId: 1, secret: "sec", action: "KickoutUser", query: { RoomId: "r1", UserId: ["u1"] } });
    expect(res.httpStatus).toBe(200);
    expect(res.body).toEqual({ Code: 0, Message: "success" });
    const url = fetchMock.mock.calls[0][0];
    expect(url.startsWith("https://rtc-api.zego.im/?")).toBe(true);
    expect(url).toContain("Action=KickoutUser");
    expect(url).toContain("Signature=s");
    expect(url).toContain("UserId=u1");
  });

  it("throws ZegoError on non-200 with server message", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 400,
      text: async () => JSON.stringify({ Code: 1001, Message: "Invalid signature" }),
    });
    const client = createClient({ fetchImpl: fetchMock, sign: fakeSign });
    await expect(client.get({ appId: 1, secret: "s", action: "X", query: {} }))
      .rejects.toThrow(/zego http 400: Invalid signature/);
    try {
      await client.get({ appId: 1, secret: "s", action: "X", query: {} });
    } catch (e) {
      expect(e).toBeInstanceOf(ZegoError);
      expect(e.httpStatus).toBe(400);
      expect(e.body).toEqual({ Code: 1001, Message: "Invalid signature" });
    }
  });
});
