import crypto from "node:crypto";

// ZEGO v2 签名（与 ZEGO 服务端 Go SDK GenerateSignature 对齐）：
//   StringToSign = AppId + SignatureNonce + ServerSecret + Timestamp
//   Signature    = MD5(StringToSign)
// 注意：这是 ZEGO 老接口在 SignatureVersion=2.0 时的实际算法（部分文档写 HMAC-SHA1，
// 实际服务端按 Version 分支处理，Go SDK 用的就是 MD5 这一支）。
// 参考：
//   - 官方中文 v2 文档（HMAC-SHA1）
//   - ZEGO 服务端 Go SDK（MD5）
function makeNonce() {
  return crypto.randomBytes(8).toString("hex"); // 16 hex 字符（8 字节）
}

export function sign({ appId, secret, nonce, now } = {}) {
  if (appId === undefined || appId === null || appId === "") throw new Error("Missing appId");
  if (!secret) throw new Error("Missing secret");

  const SignatureNonce = nonce ?? makeNonce();
  const Timestamp = now ?? Math.floor(Date.now() / 1000);

  // 顺序与 Go SDK fmt.Sprintf("%d%s%s%d", appId, signatureNonce, serverSecret, timestamp) 完全一致
  const StringToSign = `${appId}${SignatureNonce}${secret}${Timestamp}`;
  const Signature = crypto.createHash("md5").update(StringToSign).digest("hex");

  return { SignatureNonce, Timestamp, Signature, SignatureVersion: "2.0", StringToSign };
}
