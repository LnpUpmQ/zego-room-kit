import { sign as defaultSign } from "./sign.js";

const ENDPOINT = "https://rtc-api.zego.im/";
const DEBUG = process.env.ZEGO_DEBUG === "1";

function buildUrl(action, query, signature) {
  const params = new URLSearchParams();
  params.set("Action", action);
  params.set("AppId", String(signature.appId));
  params.set("SignatureNonce", signature.SignatureNonce);
  params.set("Timestamp", String(signature.Timestamp));
  params.set("Signature", signature.Signature);
  params.set("SignatureVersion", signature.SignatureVersion || "2.0");
  for (const [k, v] of Object.entries(query)) {
    if (Array.isArray(v)) {
      for (const item of v) params.append(k, String(item));
    } else if (v !== undefined && v !== null) {
      params.set(k, String(v));
    }
  }
  return `${ENDPOINT}?${params.toString()}`;
}

// ZEGO 老接口的 Data 字段有时是字符串化的 JSON，自动解析
function parseData(body) {
  if (!body || typeof body.Data !== "string") return body;
  try {
    return { ...body, Data: JSON.parse(body.Data) };
  } catch {
    return body;
  }
}

export class ZegoError extends Error {
  constructor(message, { httpStatus, body, cause, url } = {}) {
    super(message);
    this.name = "ZegoError";
    this.httpStatus = httpStatus;
    this.body = body;
    this.url = url;
    if (cause) this.cause = cause;
  }
}

export function createClient({ fetchImpl = globalThis.fetch, sign: signFn = defaultSign, timeoutMs = 5000, debug = DEBUG } = {}) {
  function log(...args) { if (debug) console.error("[zego]", ...args); }

  async function get({ appId, secret, action, query = {} }) {
    const signature = signFn({ appId, secret });
    const url = buildUrl(action, query, { appId, ...signature });

    log("action:", action);
    log("query :", JSON.stringify(query));
    log("url   :", url);

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    let res;
    try {
      res = await fetchImpl(url, { method: "GET", signal: ac.signal });
    } catch (err) {
      throw new ZegoError(`zego request failed: ${err.message}`, { cause: err, url });
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    body = parseData(body);

    if (res.status !== 200) {
      const serverMsg = body?.Message || body?.message || body?.raw || "";
      log("error :", `http ${res.status}`, serverMsg);
      throw new ZegoError(`zego http ${res.status}${serverMsg ? `: ${serverMsg}` : ""}`, {
        httpStatus: res.status, body, url,
      });
    }
    log("ok    :", `http ${res.status} Code=${body?.Code} Message=${body?.Message}`);
    return { httpStatus: res.status, body, url };
  }
  return { get };
}

export const defaultClient = createClient();
