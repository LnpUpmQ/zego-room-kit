# ZEGO 房间管理后台 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 搭一个本地运行的 Web 工具，覆盖 ZEGO 实时音视频「房间信令接口」一整套能力，按房间在线管理用户和流（踢人、关房间、推送消息、增删流、查人数/用户/流）。

**Architecture:** Node + Express + EJS 服务端渲染；ZEGO 调用统一走 `src/zego/client.js`（HTTPS GET + V2 签名）；11 个 Action 包在 `src/zego/actions.js`；凭据走 `express-session` 内存 session，不落盘；所有操作写 `better-sqlite3` 审计。

**Tech Stack:** Node 24、Express 4、express-session、EJS、better-sqlite3、dotenv、vitest。

---

## 文件结构

新建：`package.json`、`package-lock.json`、`.gitignore`、`.env.example`、`app.js`、`src/{config,db}.js`、`src/zego/{sign,client,actions}.js`、`src/middleware/{requireAuth,safeRequest}.js`、`src/routes/{auth,room,audit}.js`、`views/{layout,login,dashboard,audit,partials/flash}.ejs`、`public/{styles.css,app.js}`、`test/{sign,audit,client,actions,server}.test.js`。

---

## Task 1: 项目骨架与依赖

**Files:** Create: `package.json`、`.gitignore`、`.env.example`、`app.js`

- [ ] **Step 1: 初始化 package.json**

```json
{
  "name": "zego-room-admin",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=20" },
  "scripts": { "start": "node app.js", "dev": "nodemon app.js", "test": "vitest run" },
  "dependencies": { "better-sqlite3": "^11.3.0", "dotenv": "^16.4.5", "ejs": "^3.1.10", "express": "^4.21.1", "express-session": "^1.18.1" },
  "devDependencies": { "nodemon": "^3.1.7", "supertest": "^7.0.0", "vitest": "^2.1.4" }
}
```

- [ ] **Step 2: `.gitignore`**

```
node_modules/
.env
data/
logs/
*.log
coverage/
```

- [ ] **Step 3: `.env.example`**

```
PORT=3000
SESSION_SECRET=change-me-please
AUDIT_DB_PATH=./data/audit.db
```

- [ ] **Step 4: 最小的 `app.js`**

```js
import express from "express";
import { config } from "./src/config.js";
const app = express();
app.get("/healthz", (_req, res) => res.json({ ok: true }));
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  app.listen(config.port, "127.0.0.1", () => console.log(`zego-room-admin listening on http://127.0.0.1:${config.port}`));
}
export default app;
```

- [ ] **Step 5: 安装并提交**

```bash
npm install
git add package.json package-lock.json .gitignore .env.example app.js
git commit -m "chore: bootstrap express app skeleton"
```

---

## Task 2: 配置与数据库初始化

**Files:** Create: `src/config.js`、`src/db.js`；Test: `test/audit.test.js`

- [ ] **Step 1: `src/config.js`**

```js
import "dotenv/config";
import path from "node:path";
const required = (key, fallback) => {
  const v = process.env[key];
  if (v === undefined || v === "") { if (fallback !== undefined) return fallback; throw new Error(`Missing env: ${key}`); }
  return v;
};
export const config = {
  port: Number(required("PORT", "3000")),
  sessionSecret: required("SESSION_SECRET", "dev-only-secret"),
  auditDbPath: path.resolve(required("AUDIT_DB_PATH", "./data/audit.db")),
};
```

- [ ] **Step 2: 写失败测试 `test/audit.test.js`**

```js
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { initDb, recordAudit, listAudit } from "../src/db.js";
const tmp = path.resolve(`./data/test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
describe("audit db", () => {
  beforeEach(() => { fs.mkdirSync("./data", { recursive: true }); if (fs.existsSync(tmp)) fs.unlinkSync(tmp); });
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
```

- [ ] **Step 3: 跑测试确认失败**

```bash
npx vitest run test/audit.test.js
```

Expected: 失败（`../src/db.js` 不存在）。

- [ ] **Step 4: 实现 `src/db.js`**

```js
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
let db = null;
export function initDb(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.exec(`CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (datetime("now")),
    room_id TEXT NOT NULL, action TEXT NOT NULL, operator TEXT NOT NULL,
    request TEXT NOT NULL, response TEXT NOT NULL, zego_code INTEGER, success INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_room_id ON audit_logs(room_id);`);
  return db;
}
export function getDb() { if (!db) throw new Error("db not initialized"); return db; }
export function recordAudit({ roomId, action, operator, request, response, zegoCode, success }) {
  const safeRequest = { ...request }; delete safeRequest.Signature;
  getDb().prepare(`INSERT INTO audit_logs (room_id, action, operator, request, response, zego_code, success) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(roomId, action, operator, JSON.stringify(safeRequest), JSON.stringify(response ?? {}), zegoCode ?? null, success ? 1 : 0);
}
export function listAudit({ roomId, limit = 50 } = {}) {
  const lim = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
  if (roomId) return getDb().prepare("SELECT * FROM audit_logs WHERE room_id = ? ORDER BY id DESC LIMIT ?").all(roomId, lim);
  return getDb().prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?").all(lim);
}
```

- [ ] **Step 5: 跑测试确认通过**

```bash
npx vitest run test/audit.test.js
```

- [ ] **Step 6: 提交**

```bash
git add src/config.js src/db.js test/audit.test.js
git commit -m "feat: add config and sqlite audit store"
```

---

## Task 3: V2 签名

**Files:** Create: `src/zego/sign.js`；Test: `test/sign.test.js`

- [ ] **Step 1: 写失败测试 `test/sign.test.js`**

```js
import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { sign } from "../src/zego/sign.js";
describe("zego v2 sign", () => {
  it("matches sha1 of nonce+ts+appId+secret", () => {
    const fakeNow = 1700000000;
    const { SignatureNonce, Timestamp, Signature } = sign({ appId: 12345, secret: "mysecret", nonce: "fixednonce1234", now: fakeNow });
    expect(SignatureNonce).toBe("fixednonce1234");
    expect(Timestamp).toBe(fakeNow);
    const expected = crypto.createHash("sha1").update(`fixednonce1234${fakeNow}12345mysecret`).digest("hex");
    expect(Signature).toBe(expected);
  });
  it("uses lower-case hex and 16-char nonce by default", () => {
    const { SignatureNonce, Signature } = sign({ appId: 1, secret: "s" });
    expect(SignatureNonce).toMatch(/^[0-9a-f]{16}$/);
    expect(Signature).toBe(Signature.toLowerCase());
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npx vitest run test/sign.test.js
```

- [ ] **Step 3: 实现 `src/zego/sign.js`**

```js
import crypto from "node:crypto";
function makeNonce() { return crypto.randomBytes(8).toString("hex"); }
export function sign({ appId, secret, nonce, now }) {
  const SignatureNonce = nonce ?? makeNonce();
  const Timestamp = now ?? Math.floor(Date.now() / 1000);
  const StringToSign = `${SignatureNonce}${Timestamp}${appId}${secret}`;
  const Signature = crypto.createHash("sha1").update(StringToSign).digest("hex");
  return { SignatureNonce, Timestamp, Signature, SignatureVersion: "2.0" };
}
```

- [ ] **Step 4: 跑测试确认通过**

```bash
npx vitest run test/sign.test.js
```

- [ ] **Step 5: 提交**

```bash
git add src/zego/sign.js test/sign.test.js
git commit -m "feat: add zego v2 signing"
```

---

## Task 4: ZEGO HTTP 客户端

**Files:** Create: `src/zego/client.js`；Test: `test/client.test.js`

- [ ] **Step 1: 写失败测试 `test/client.test.js`**

```js
import { describe, it, expect, vi, afterEach } from "vitest";
import { createClient } from "../src/zego/client.js";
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
  it("throws ZegoError on non-200", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 500, text: async () => "oops" });
    const client = createClient({ fetchImpl: fetchMock, sign: fakeSign });
    await expect(client.get({ appId: 1, secret: "s", action: "X", query: {} })).rejects.toThrow(/zego http 500/);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npx vitest run test/client.test.js
```

- [ ] **Step 3: 实现 `src/zego/client.js`**

```js
import { sign as defaultSign } from "./sign.js";
const ENDPOINT = "https://rtc-api.zego.im/";
function buildUrl(action, query, signature) {
  const params = new URLSearchParams();
  params.set("Action", action);
  params.set("AppId", String(signature.appId));
  params.set("SignatureNonce", signature.SignatureNonce);
  params.set("Timestamp", String(signature.Timestamp));
  params.set("Signature", signature.Signature);
  params.set("SignatureVersion", signature.SignatureVersion || "2.0");
  for (const [k, v] of Object.entries(query)) {
    if (Array.isArray(v)) { for (const item of v) params.append(k, String(item)); }
    else if (v !== undefined && v !== null) { params.set(k, String(v)); }
  }
  return `${ENDPOINT}?${params.toString()}`;
}
export class ZegoError extends Error {
  constructor(message, { httpStatus, body, cause } = {}) {
    super(message); this.name = "ZegoError"; this.httpStatus = httpStatus; this.body = body; if (cause) this.cause = cause;
  }
}
export function createClient({ fetchImpl = globalThis.fetch, sign: signFn = defaultSign, timeoutMs = 5000 } = {}) {
  async function get({ appId, secret, action, query = {} }) {
    const signature = signFn({ appId, secret });
    const url = buildUrl(action, query, { appId, ...signature });
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    let res;
    try { res = await fetchImpl(url, { method: "GET", signal: ac.signal }); }
    catch (err) { throw new ZegoError(`zego request failed: ${err.message}`, { cause: err }); }
    finally { clearTimeout(timer); }
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    if (res.status !== 200) throw new ZegoError(`zego http ${res.status}`, { httpStatus: res.status, body });
    return { httpStatus: res.status, body };
  }
  return { get };
}
export const defaultClient = createClient();
```

- [ ] **Step 4: 跑测试确认通过**

```bash
npx vitest run test/client.test.js
```

- [ ] **Step 5: 提交**

```bash
git add src/zego/client.js test/client.test.js
git commit -m "feat: add zego http client with signing"
```

---

## Task 5: 11 个 Action 封装

**Files:** Create: `src/zego/actions.js`；Test: `test/actions.test.js`

- [ ] **Step 1: 写失败测试**

```js
import { describe, it, expect, vi } from "vitest";
import { createActions } from "../src/zego/actions.js";
const ok = (body) => ({ httpStatus: 200, body: { Code: 0, Message: "success", ...body } });
describe("zego actions", () => {
  const callArgs = [];
  function make() {
    const client = { get: vi.fn(async (args) => { callArgs.push(args); return ok({}); }) };
    return { actions: createActions({ client }), callArgs };
  }
  it("getRoomOnlineNumber passes RoomId", async () => {
    const { actions, callArgs } = make();
    await actions.getRoomOnlineNumber({ appId: 1, secret: "s", roomId: "r1" });
    expect(callArgs[0].action).toBe("GetRoomOnlineNumber");
    expect(callArgs[0].query).toEqual({ RoomId: "r1" });
  });
  it("kickoutUsers sends UserId[]", async () => {
    const { actions, callArgs } = make();
    await actions.kickoutUsers({ appId: 1, secret: "s", roomId: "r1", userIds: ["a","b"] });
    expect(callArgs[0].action).toBe("KickoutUser");
    expect(callArgs[0].query).toEqual({ RoomId: "r1", UserId: ["a","b"] });
  });
  it("addStream requires StreamId and UserId", async () => {
    const { actions } = make();
    await expect(actions.addStream({ appId:1, secret:"s", roomId:"r", streamId:"", userId:"u" })).rejects.toThrow(/StreamId/);
  });
  it("barrageMessage sends Content", async () => {
    const { actions, callArgs } = make();
    await actions.barrageMessage({ appId:1, secret:"s", roomId:"r1", content:"hi" });
    expect(callArgs[0].action).toBe("BarrageMessage");
    expect(callArgs[0].query).toMatchObject({ RoomId: "r1", Content: "hi" });
  });
  it("throws when > 5 users in kickout", async () => {
    const { actions } = make();
    await expect(actions.kickoutUsers({ appId:1, secret:"s", roomId:"r", userIds:["a","b","c","d","e","f"] })).rejects.toThrow(/<= 5/);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npx vitest run test/actions.test.js
```

- [ ] **Step 3: 实现 `src/zego/actions.js`**

```js
import { defaultClient } from "./client.js";
function need(name, v) { if (v === undefined || v === null || v === "") throw new Error(`Missing ${name}`); return v; }
function asActionMap(client) {
  return {
    getRoomOnlineNumber: ({ appId, secret, roomId }) => client.get({ appId, secret, action: "GetRoomOnlineNumber", query: { RoomId: need("RoomId", roomId) } }),
    getRoomUserList:    ({ appId, secret, roomId }) => client.get({ appId, secret, action: "GetRoomUserList",    query: { RoomId: need("RoomId", roomId) } }),
    getUserState:       ({ appId, secret, roomId, userId }) => client.get({ appId, secret, action: "GetUserState", query: { RoomId: need("RoomId", roomId), UserId: need("UserId", userId) } }),
    getRoomStreamList:  ({ appId, secret, roomId }) => client.get({ appId, secret, action: "GetRoomStreamList", query: { RoomId: need("RoomId", roomId) } }),
    addStream:          ({ appId, secret, roomId, streamId, userId }) => client.get({ appId, secret, action: "AddStreamToRoom", query: { RoomId: need("RoomId", roomId), StreamId: need("StreamId", streamId), UserId: need("UserId", userId) } }),
    deleteStream:       ({ appId, secret, roomId, streamId }) => client.get({ appId, secret, action: "DeleteStreamFromRoom", query: { RoomId: need("RoomId", roomId), StreamId: need("StreamId", streamId) } }),
    closeRoom:          ({ appId, secret, roomId }) => client.get({ appId, secret, action: "CloseRoom", query: { RoomId: need("RoomId", roomId) } }),
    kickoutUsers: ({ appId, secret, roomId, userIds, customReason }) => {
      const list = need("UserId[]", userIds);
      if (!Array.isArray(list) || list.length === 0) throw new Error("UserId[] required");
      if (list.length > 5) throw new Error("UserId[] must be <= 5");
      const query = { RoomId: need("RoomId", roomId), UserId: list };
      if (customReason) query.CustomReason = customReason;
      return client.get({ appId, secret, action: "KickoutUser", query });
    },
    broadcastMessage:   ({ appId, secret, roomId, content }) => client.get({ appId, secret, action: "BroadcastMessage", query: { RoomId: need("RoomId", roomId), Content: need("Content", content) } }),
    barrageMessage:     ({ appId, secret, roomId, content }) => client.get({ appId, secret, action: "BarrageMessage",   query: { RoomId: need("RoomId", roomId), Content: need("Content", content) } }),
    sendCustomCommand:  ({ appId, secret, roomId, content, fromUserId }) => {
      const q = { RoomId: need("RoomId", roomId), Content: need("Content", content) };
      if (fromUserId) q.FromUserId = fromUserId;
      return client.get({ appId, secret, action: "SendCustomCommand", query: q });
    },
  };
}
export function createActions({ client = defaultClient } = {}) { return asActionMap(client); }
export const actions = createActions();
```

- [ ] **Step 4: 跑测试确认通过**

```bash
npx vitest run test/actions.test.js
```

- [ ] **Step 5: 提交**

```bash
git add src/zego/actions.js test/actions.test.js
git commit -m "feat: add 11 zego room-signal actions"
```

---

## Task 6: 鉴权中间件、登录、登出

**Files:** Create: `src/middleware/requireAuth.js`、`src/routes/auth.js`、`views/login.ejs`、`public/styles.css`；Modify: `app.js`

- [ ] **Step 1: `src/middleware/requireAuth.js`**

```js
export function requireAuth(req, res, next) {
  const z = req.session?.zego;
  if (!z || !z.appId || !z.secret) return res.redirect("/login");
  req.zego = z;
  next();
}
```

- [ ] **Step 2: `src/routes/auth.js`**

```js
import { Router } from "express";
export const authRouter = Router();
authRouter.get("/login", (req, res) => { res.render("login", { error: null, layout: false }); });
authRouter.post("/login", (req, res) => {
  const appIdRaw = (req.body?.appId ?? "").toString().trim();
  const secret = (req.body?.serverSecret ?? "").toString().trim();
  const appId = Number(appIdRaw);
  if (!appIdRaw || !Number.isInteger(appId) || appId <= 0 || !secret) {
    return res.status(400).render("login", { error: "AppId 和 ServerSecret 不能为空", layout: false });
  }
  req.session.zego = { appId, secret };
  res.redirect("/");
});
authRouter.post("/logout", (req, res) => { req.session.destroy(() => res.redirect("/login")); });
```

- [ ] **Step 3: 更新 `app.js` 接入 session、视图、auth 路由**

```js
import express from "express";
import session from "express-session";
import { config } from "./src/config.js";
import { initDb } from "./src/db.js";
import { authRouter } from "./src/routes/auth.js";
import path from "node:path";
initDb(config.auditDbPath);
const app = express();
app.set("view engine", "ejs");
app.set("views", path.resolve("./views"));
app.use(express.urlencoded({ extended: false }));
app.use(session({ secret: config.sessionSecret, resave: false, saveUninitialized: false, cookie: { sameSite: "lax", httpOnly: true, maxAge: 1000 * 60 * 60 * 8 } }));
app.use("/", authRouter);
app.get("/healthz", (_req, res) => res.json({ ok: true }));
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  app.listen(config.port, "127.0.0.1", () => console.log(`zego-room-admin listening on http://127.0.0.1:${config.port}`));
}
export default app;
```

- [ ] **Step 4: `views/login.ejs`**

```html
<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8" /><title>登录 - ZEGO 房间管理</title><link rel="stylesheet" href="/styles.css" /></head>
<body class="login-page">
  <form method="post" action="/login" class="card">
    <h1>ZEGO 房间管理</h1>
    <p class="muted">凭据只保存在浏览器会话中，进程结束即清空。</p>
    <% if (error) { %><div class="error"><%= error %></div><% } %>
    <label>AppId<input name="appId" required inputmode="numeric" /></label>
    <label>ServerSecret<input name="serverSecret" type="password" required /></label>
    <button type="submit">登录</button>
  </form>
</body>
</html>
```

- [ ] **Step 5: `public/styles.css`**

```css
:root { color-scheme: light dark; }
body { font: 14px/1.5 system-ui, sans-serif; margin: 0; background:#0f172a0a; }
header { background:#0f172a; color:#fff; padding: 12px 20px; display:flex; justify-content:space-between; align-items:center; }
header a { color:#fff; text-decoration: none; }
main { max-width: 1100px; margin: 24px auto; padding: 0 20px; }
.card { background:#fff; padding: 20px; border-radius: 8px; box-shadow: 0 1px 4px #00000010; margin-bottom: 24px; }
.login-page { display:flex; min-height:100vh; align-items:center; justify-content:center; background:#f1f5f9; }
.login-page .card { width: 360px; }
label { display:block; margin: 12px 0 4px; }
input, textarea, select { width:100%; padding: 8px; box-sizing:border-box; }
button { padding: 8px 14px; cursor: pointer; }
button.danger { background:#dc2626; color:#fff; border:none; }
table { width:100%; border-collapse: collapse; }
th, td { text-align:left; padding: 8px; border-bottom: 1px solid #e5e7eb; }
.muted { color: #64748b; }
.error { color: #b91c1c; margin: 8px 0; }
.success { color: #15803d; }
.section { margin-top: 20px; }
```

- [ ] **Step 6: 手动验证登录**

```bash
npm start &
sleep 1
curl -i -X POST http://127.0.0.1:3000/login -d "appId=12345&serverSecret=abc" -H "Content-Type: application/x-www-form-urlencoded" -c cookies.txt
curl -i http://127.0.0.1:3000/healthz
```

Expected: 登录 302 → `/`；会话 cookie 写入。

- [ ] **Step 7: 提交**

```bash
git add src/middleware/requireAuth.js src/routes/auth.js views/login.ejs public/styles.css app.js
git commit -m "feat: add login/logout and session"
```

---

## Task 7: 仪表盘 + 房间快照 + 各操作 POST

**Files:** Create: `src/middleware/safeRequest.js`、`src/routes/room.js`、`views/{layout,partials/flash,dashboard}.ejs`、`public/app.js`；Modify: `app.js`

- [ ] **Step 1: `src/middleware/safeRequest.js`**

```js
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
```

- [ ] **Step 2: `src/routes/room.js`**

```js
import { Router } from "express";
import { requireAuth } from "../src/middleware/requireAuth.js";
import { actions } from "../src/zego/actions.js";
import { recordAudit } from "../src/db.js";
import { readString, readUserIds, ensureMaxUsers } from "../src/middleware/safeRequest.js";
export const roomRouter = Router();
roomRouter.use(requireAuth);
async function handleAction(req, res, name, params) {
  const { appId, secret } = req.zego;
  const roomId = req.params.roomId;
  try {
    const result = await actions[name]({ appId, secret, roomId, ...params });
    recordAudit({ roomId, action: name, operator: "admin", request: { ...params, RoomId: roomId }, response: result.body, zegoCode: result.body?.Code, success: result.body?.Code === 0 });
    req.session.flash = { ok: result.body?.Code === 0, message: result.body?.Message || JSON.stringify(result.body) };
  } catch (err) {
    recordAudit({ roomId, action: name, operator: "admin", request: { ...params, RoomId: roomId }, response: { error: err.message }, zegoCode: null, success: false });
    req.session.flash = { ok: false, message: err.message };
  }
  res.redirect(`/rooms/${roomId}`);
}
roomRouter.get("/", (req, res) => res.redirect("/rooms/demo"));
roomRouter.get("/rooms/:roomId", async (req, res) => {
  const { appId, secret } = req.zego;
  const roomId = req.params.roomId;
  const [numR, userR, streamR] = await Promise.all([
    actions.getRoomOnlineNumber({ appId, secret, roomId }).catch(e => ({ body: { Code: -1, Message: e.message } })),
    actions.getRoomUserList({ appId, secret, roomId }).catch(e => ({ body: { Code: -1, Message: e.message } })),
    actions.getRoomStreamList({ appId, secret, roomId }).catch(e => ({ body: { Code: -1, Message: e.message } })),
  ]);
  res.render("dashboard", { roomId, online: numR.body, users: userR.body, streams: streamR.body, flash: req.session.flash || null, appId });
  req.session.flash = null;
});
roomRouter.post("/rooms/:roomId/close", (req, res) => handleAction(req, res, "closeRoom", {}));
roomRouter.post("/rooms/:roomId/streams", (req, res) => handleAction(req, res, "addStream", { streamId: readString(req.body.streamId), userId: readString(req.body.userId) }));
roomRouter.post("/rooms/:roomId/streams/:streamId/delete", (req, res) => handleAction(req, res, "deleteStream", { streamId: req.params.streamId }));
roomRouter.post("/rooms/:roomId/kickout", (req, res) => {
  try {
    const ids = ensureMaxUsers(readUserIds(req.body.userIds));
    return handleAction(req, res, "kickoutUsers", { userIds: ids, customReason: readString(req.body.customReason) || undefined });
  } catch (err) {
    req.session.flash = { ok: false, message: err.message };
    return res.redirect(`/rooms/${req.params.roomId}`);
  }
});
roomRouter.post("/rooms/:roomId/users/:userId/state", (req, res) => handleAction(req, res, "getUserState", { userId: req.params.userId }));
roomRouter.post("/rooms/:roomId/messages/broadcast", (req, res) => handleAction(req, res, "broadcastMessage", { content: readString(req.body.content) }));
roomRouter.post("/rooms/:roomId/messages/barrage", (req, res) => handleAction(req, res, "barrageMessage", { content: readString(req.body.content) }));
roomRouter.post("/rooms/:roomId/messages/custom", (req, res) => handleAction(req, res, "sendCustomCommand", { content: readString(req.body.content), fromUserId: readString(req.body.fromUserId) || undefined }));
```

- [ ] **Step 3: 视图文件**

`views/layout.ejs`：
```html
<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8" /><title>ZEGO 房间管理</title><link rel="stylesheet" href="/styles.css" /></head>
<body>
  <header>
    <div><a href="/">ZEGO 房间管理</a> · 房间 <code><%= typeof roomId !== "undefined" ? roomId : "" %></code></div>
    <form method="post" action="/logout"><button>退出</button></form>
  </header>
  <main>
    <%- include("partials/flash", { flash }) %>
    <%- body %>
  </main>
  <script src="/app.js"></script>
</body>
</html>
```

`views/partials/flash.ejs`：
```html
<% if (flash) { %>
  <div class="card <%= flash.ok ? "success" : "error" %>"><%= flash.message %></div>
<% } %>
```

`views/dashboard.ejs`：
```html
<div class="card">
  <form method="get" action="/rooms/<%= roomId %>">
    <label>房间 ID <input name="roomId" value="<%= roomId %>" /></label>
    <button type="submit">切换</button>
  </form>
  <p>AppId: <code><%= appId %></code></p>
  <p>在线人数：<strong><%= online?.OnlineCount ?? "-" %></strong></p>
</div>
<div class="card section">
  <h2>用户</h2>
  <form method="post" action="/rooms/<%= roomId %>/kickout" data-confirm="确定踢出选中的用户？">
    <table>
      <tr><th></th><th>UserId</th><th>操作</th></tr>
      <% (users?.UserList || []).forEach(function(u){ %>
        <tr>
          <td><input type="checkbox" name="userIds" value="<%= u.UserId %>" /></td>
          <td><%= u.UserId %></td>
          <td><form method="post" action="/rooms/<%= roomId %>/users/<%= u.UserId %>/state" style="display:inline"><button>查状态</button></form></td>
        </tr>
      <% }) %>
    </table>
    <label>踢人原因（可选）<input name="customReason" /></label>
    <button type="submit" class="danger">踢出选中</button>
  </form>
</div>
<div class="card section">
  <h2>流</h2>
  <table>
    <tr><th>StreamId</th><th>UserId</th><th>操作</th></tr>
    <% (streams?.StreamList || []).forEach(function(s){ %>
      <tr>
        <td><%= s.StreamId %></td>
        <td><%= s.UserId %></td>
        <td><form method="post" action="/rooms/<%= roomId %>/streams/<%= encodeURIComponent(s.StreamId) %>/delete" data-confirm="确定删除该流？" style="display:inline"><button class="danger">删除</button></form></td>
      </tr>
    <% }) %>
  </table>
  <h3>增加流</h3>
  <form method="post" action="/rooms/<%= roomId %>/streams">
    <label>StreamId<input name="streamId" required /></label>
    <label>UserId<input name="userId" required /></label>
    <button type="submit">增加</button>
  </form>
</div>
<div class="card section">
  <h2>推送消息</h2>
  <form method="post" action="/rooms/<%= roomId %>/messages/broadcast">
    <label>广播内容<input name="content" required /></label>
    <button type="submit">发广播</button>
  </form>
  <form method="post" action="/rooms/<%= roomId %>/messages/barrage">
    <label>弹幕内容<input name="content" required /></label>
    <button type="submit">发弹幕</button>
  </form>
  <form method="post" action="/rooms/<%= roomId %>/messages/custom">
    <label>自定义消息内容<input name="content" required /></label>
    <label>发送者 UserId（可选）<input name="fromUserId" /></label>
    <button type="submit">发自定义</button>
  </form>
</div>
<div class="card section">
  <h2>危险操作</h2>
  <form method="post" action="/rooms/<%= roomId %>/close" data-confirm="确定关闭整个房间？此操作不可逆！">
    <button type="submit" class="danger">关闭房间</button>
  </form>
</div>
```

- [ ] **Step 4: `public/app.js`**

```js
document.addEventListener("submit", (e) => {
  const form = e.target;
  if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) e.preventDefault();
});
```

- [ ] **Step 5: 替换 `app.js`，接入 micro layout 引擎、room 路由、static**

```js
import express from "express";
import session from "express-session";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./src/config.js";
import { initDb } from "./src/db.js";
import { authRouter } from "./src/routes/auth.js";
import { roomRouter } from "./src/routes/room.js";
import { auditRouter } from "./src/routes/audit.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
initDb(config.auditDbPath);
const app = express();
app.engine("ejs", (filePath, options, callback) => {
  import("node:fs/promises").then(async (fs) => {
    try {
      const renderTpl = (tpl) => tpl.replace(/<%([=-]?)([\s\S]*?)%>/g, (_, op, code) => {
        if (op === "=" || op === "-") return String(eval(code) ?? "");
        eval(code); return "";
      });
      const bodyTpl = await fs.readFile(filePath, "utf8");
      const body = renderTpl(bodyTpl);
      if (options.layout === false) return callback(null, body);
      const layoutTpl = await fs.readFile(path.join(__dirname, "views", "layout.ejs"), "utf8");
      const html = renderTpl(layoutTpl).replace("<%- body %>", body);
      callback(null, html);
    } catch (e) { callback(e); }
  });
});
app.set("view engine", "ejs");
app.set("views", path.resolve("./views"));
app.use(express.urlencoded({ extended: false }));
app.use(express.static("public"));
app.use(session({ secret: config.sessionSecret, resave: false, saveUninitialized: false, cookie: { sameSite: "lax", httpOnly: true, maxAge: 1000 * 60 * 60 * 8 } }));
app.use("/", authRouter);
app.use("/", roomRouter);
app.use("/", auditRouter);
app.get("/healthz", (_req, res) => res.json({ ok: true }));
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  app.listen(config.port, "127.0.0.1", () => console.log(`zego-room-admin listening on http://127.0.0.1:${config.port}`));
}
export default app;
```

- [ ] **Step 6: 手动跑一遍**

```bash
npm start &
curl -i -X POST http://127.0.0.1:3000/login -d "appId=12345&serverSecret=abc" -H "Content-Type: application/x-www-form-urlencoded" -c cookies.txt
curl -i http://127.0.0.1:3000/rooms/demo -b cookies.txt
```

Expected: 仪表盘 HTML 返回。

- [ ] **Step 7: 提交**

```bash
git add src/middleware/safeRequest.js src/routes/room.js views/ public/ app.js
git commit -m "feat: add dashboard with all 11 room-signal operations"
```

---

## Task 8: 审计查看页

**Files:** Create: `src/routes/audit.js`、`views/audit.ejs`

- [ ] **Step 1: `src/routes/audit.js`**

```js
import { Router } from "express";
import { requireAuth } from "../src/middleware/requireAuth.js";
import { listAudit } from "../src/db.js";
export const auditRouter = Router();
auditRouter.use(requireAuth);
auditRouter.get("/audit", (req, res) => {
  const rows = listAudit({ roomId: req.query.roomId, limit: req.query.limit });
  res.render("audit", { rows, roomId: req.query.roomId || "" });
});
```

- [ ] **Step 2: `views/audit.ejs`**

```html
<div class="card">
  <form method="get" action="/audit">
    <label>过滤房间 ID（可选）<input name="roomId" value="<%= roomId %>" /></label>
    <label>条数 <input name="limit" value="50" inputmode="numeric" /></label>
    <button type="submit">查询</button>
  </form>
</div>
<div class="card">
  <table>
    <tr><th>时间</th><th>房间</th><th>Action</th><th>Code</th><th>成功</th><th>请求</th><th>响应</th></tr>
    <% rows.forEach(function(r){ %>
      <tr>
        <td><%= r.created_at %></td>
        <td><%= r.room_id %></td>
        <td><%= r.action %></td>
        <td><%= r.zego_code %></td>
        <td><%= r.success ? "✅" : "❌" %></td>
        <td><code><%= r.request %></code></td>
        <td><code><%= r.response %></code></td>
      </tr>
    <% }) %>
  </table>
</div>
```

- [ ] **Step 3: 提交**

```bash
git add src/routes/audit.js views/audit.ejs
git commit -m "feat: add audit log viewer"
```

---

## Task 9: 端到端测试 + 启动文档

**Files:** Create: `test/server.test.js`、`README.md`

- [ ] **Step 1: 端到端测试 `test/server.test.js`**

```js
import { describe, it, expect, vi } from "vitest";
import request from "supertest";

vi.mock("../src/zego/client.js", () => ({
  defaultClient: { get: vi.fn(async ({ action }) => ({ httpStatus: 200, body: { Code: 0, Message: "ok", Action: action } })) },
  createClient: () => ({ get: vi.fn(async ({ action }) => ({ httpStatus: 200, body: { Code: 0, Message: "ok", Action: action } })) }),
}));

const { default: app } = await import("../app.js");
const agent = request.agent(app);

describe("end-to-end", () => {
  it("login -> dashboard -> kickout -> audit", async () => {
    await agent.post("/login").type("form").send({ appId: "1", serverSecret: "s" }).expect(302);
    const dash = await agent.get("/rooms/r1").expect(200);
    expect(dash.text).toContain("在线人数");
    await agent.post("/rooms/r1/kickout").type("form").send({ userIds: ["u1"] }).expect(302);
    const audit = await agent.get("/audit").expect(200);
    expect(audit.text).toContain("KickoutUser");
  });
});
```

> 注意：`vi.mock` 是 hoisted 到模块顶部的，需要保证 `app.js` 的导入路径正确；`defaultClient` 在 `actions.js` 顶部被导入并 `actions = createActions()`，所以拦截 `client.js` 就能让 actions 走 mock。

- [ ] **Step 2: 跑全部测试**

```bash
npm test
```

Expected: 全部通过。

- [ ] **Step 3: 写 `README.md`**

```markdown
# ZEGO 房间管理后台

本地运行的 Web 工具，覆盖 ZEGO 实时音视频「房间信令接口」。

## 启动

```bash
cp .env.example .env       # 至少改 SESSION_SECRET
npm install
npm start                  # http://127.0.0.1:3000
```

浏览器打开后填入 ZEGO 控制台拿到的 AppId 和 ServerSecret，凭据仅存于浏览器 session，进程结束即清空。

## 功能

- 房间内人数 / 用户 / 流 实时拉取
- 增加 / 删除房间流
- 推送广播 / 弹幕 / 自定义消息
- 踢出 1–5 个用户
- 关闭整个房间
- 所有操作落 SQLite 审计，可在 /audit 查看

## 目录

```
app.js
src/
  config.js
  db.js
  zego/{sign,client,actions}.js
  middleware/{requireAuth,safeRequest}.js
  routes/{auth,room,audit}.js
views/
test/
```

## 测试

```bash
npm test
```
```

- [ ] **Step 4: 提交**

```bash
git add test/server.test.js README.md
git commit -m "test: add e2e and README"
```

---

## 自审

- Spec 覆盖：登录 session ✓、签名 ✓、11 个 Action ✓、审计 ✓、UI 区块 ✓、安全 ✓、失败与边界 ✓
- 类型/命名一致性：路由函数 ↔ actions 函数 ↔ 测试 mock 命名一致
- 无 placeholder / TBD
