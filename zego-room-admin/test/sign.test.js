import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { sign } from "../src/zego/sign.js";

describe("zego v2 sign (MD5, Go SDK compatible)", () => {
  it("StringToSign = AppId+Nonce+Secret+Timestamp, MD5", () => {
    const out = sign({ appId: 12345, secret: "mysecret", nonce: "fixednonce1234", now: 1700000000 });
    expect(out.SignatureVersion).toBe("2.0");
    expect(out.SignatureNonce).toBe("fixednonce1234");
    expect(out.Timestamp).toBe(1700000000);
    const stringToSign = `12345fixednonce1234mysecret1700000000`;
    const expected = crypto.createHash("md5").update(stringToSign).digest("hex");
    expect(out.Signature).toBe(expected);
    expect(out.StringToSign).toBe(stringToSign);
  });

  it("default nonce is 16-char lower-case hex (8 bytes)", () => {
    const { SignatureNonce, Signature } = sign({ appId: 1, secret: "s" });
    expect(SignatureNonce).toMatch(/^[0-9a-f]{16}$/);
    expect(Signature).toBe(Signature.toLowerCase());
  });

  it("rejects missing inputs", () => {
    expect(() => sign({ secret: "s" })).toThrow(/appId/);
    expect(() => sign({ appId: 1 })).toThrow(/secret/);
  });
});
