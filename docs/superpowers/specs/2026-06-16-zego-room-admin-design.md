# ZEGO 房间管理后台 设计稿

日期：2026-06-16

## 目标

做一个本地运行的 Web 工具，覆盖 ZEGO 实时音视频「房间信令接口」一整套能力，**在线管理房间内的用户和流**：

- 查看某个房间的当前人数
- 列出房间内的用户及其在线状态
- 列出房间内的流
- 给房间增加 / 删除流
- 给房间推送广播 / 弹幕 / 自定义消息
- 关闭整个房间
- 踢出指定用户（核心需求，来自 `kick-out-user` 文档）

后端 Node + Express + EJS 模板，服务端渲染为主；操作全部落 SQLite 审计日志；ZEGO 凭据不落盘，仅在登录后保存在服务端 session 里。

## 范围（YAGNI）

**做**：

- ZEGO 「房间信令接口」下全部 11 个 GET 接口
- 凭据登录页（AppId + ServerSecret）+ session
- 单一仪表盘页面，按房间维度执行上述所有操作
- 每次操作写一条审计记录（who/when/action/params/result）
- 简易错误提示，ZEGO 返回的 `Code`/`Message` 透传展示

**不做**（后续再说）：

- 多用户/角色权限（只一个管理员）
- 混流转码、媒体服务、用户/流封禁规则接口（属于别的接口组）
- 实时房间事件（用 ZEGO 回调；本期不接）
- 部署相关（Docker/PM2）

## 架构

```
浏览器管理员 ──HTTP(SSR)──► Express + EJS 应用 ──HTTPS GET──► rtc-api.zego.im
                            - 登录/会话
                            - 路由 + 控制器
                            - 签名模块
                            - SQLite 审计
```

分层（一个文件一种职责）：

- `src/zego/sign.js` —— 生成 `SignatureNonce` / `Timestamp` / `Signature`（V2 签名）
- `src/zego/client.js` —— 封装对 `https://rtc-api.zego.im` 的 GET 调用
- `src/zego/actions.js` —— 把 11 个 Action 各自包成一个命名函数
- `src/middleware/requireAuth.js` —— 校验 session 是否有凭据
- `src/routes/auth.js` —— 登录 / 登出
- `src/routes/room.js` —— 仪表盘 + 各操作的 POST 接口
- `src/db.js` —— better-sqlite3 初始化 + `audit_logs` 表
- `views/*.ejs` —— `login.ejs`、`layout.ejs`、`dashboard.ejs`、`audit.ejs`
- `app.js` —— Express 装配

## 数据流

1. 浏览器打开 `/`，未登录 → 重定向 `/login`
2. 提交 `AppId` + `ServerSecret` → 写入 `req.session.zego`（内存 session，`express-session` 内存 store 即可；进程重启就失效，符合「不落盘」要求）
3. 仪表盘 `GET /rooms/:roomId` 展示该房间快照（人数 / 用户列表 / 流列表），并提供各操作表单
4. 用户点按钮 → 表单 POST → 控制器调用 `actions.xxx(...)` → 拿到 ZEGO JSON → 写审计 → 渲染结果

## 关键模块

### 签名（V2）

ZEGO 服务端 API 公共参数：`AppId`、`SignatureNonce`、`Timestamp`、`Signature`、`SignatureVersion=2.0`。
签名原文构造规则（来自 ZEGO 官方文档）：

```
StringToSign = SignatureNonce + Timestamp + AppId + ServerSecret
Signature    = SHA1(StringToSign).toLowerCase()   // 16 进制小写
```

详见 `src/zego/sign.js`，并写一个本地单元测试 `test/sign.test.js` 覆盖：

- 给定固定输入产出预期 Signature
- `SignatureNonce` 每次都不同
- `Timestamp` 取当前秒

### 11 个 Action 命名

| ZEGO Action | 函数名 | HTTP 路径 | 备注 |
| --- | --- | --- | --- |
| `GetRoomOnlineNumber` | `getRoomOnlineNumber` | `GET /rooms/:roomId` 内联 | 拉人数 |
| `GetRoomUserList` | `getRoomUserList` | 同上 | 拉用户 |
| `GetUserState` | `getUserState` | `POST /rooms/:roomId/users/:userId/state` | 单个用户状态 |
| `AddStreamToRoom` | `addStream` | `POST /rooms/:roomId/streams` | 增流 |
| `DeleteStreamFromRoom` | `deleteStream` | `POST /rooms/:roomId/streams/:streamId/delete` | 删流 |
| `GetRoomStreamList` | `getRoomStreamList` | `GET /rooms/:roomId` 内联 | 列流 |
| `CloseRoom` | `closeRoom` | `POST /rooms/:roomId/close` | 关房间 |
| `KickoutUser` | `kickoutUsers` | `POST /rooms/:roomId/kickout` | 踢人（1–5 个） |
| `BroadcastMessage` | `broadcastMessage` | `POST /rooms/:roomId/messages/broadcast` | 广播 |
| `BarrageMessage` | `barrageMessage` | `POST /rooms/:roomId/messages/barrage` | 弹幕 |
| `SendCustomCommand` | `sendCustomCommand` | `POST /rooms/:roomId/messages/custom` | 自定义消息 |

`client.get({ appId, secret, action, query })` 是唯一会发出 HTTPS 请求的地方，返回 `{ httpStatus, body }`，其中 `body` 是 ZEGO JSON。

### 审计日志

表 `audit_logs`：

```sql
CREATE TABLE audit_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  room_id     TEXT    NOT NULL,
  action      TEXT    NOT NULL,
  operator    TEXT    NOT NULL,
  request     TEXT    NOT NULL,    -- JSON.stringify 入参
  response    TEXT    NOT NULL,    -- JSON.stringify ZEGO 返回
  zego_code   INTEGER,             -- 顶层 Code
  success     INTEGER NOT NULL     -- 0/1
);
CREATE INDEX idx_audit_created_at ON audit_logs(created_at);
CREATE INDEX idx_audit_room_id     ON audit_logs(room_id);
```

提供 `GET /audit?roomId=&limit=50` 简单列表页。

## UI（极简 SSR）

- `login.ejs`：AppId + ServerSecret 表单
- `dashboard.ejs`（一个页面搞定）：
  - 顶部：当前房间 ID（URL 段）、人数、刷新按钮
  - 区块 1：用户表（UserId、在线状态、操作：踢出/查状态）
  - 区块 2：流表（StreamId、操作：删除）
  - 区块 3：增加流（StreamId + UserId）
  - 区块 4：推送消息（广播 / 弹幕 / 自定义，每个一个表单）
  - 区块 5：关闭房间（危险按钮，红色）
  - 区块 6：踢出多个用户（多选 UserId，提交批量）
- `audit.ejs`：时间倒序列出审计
- 公共布局 `layout.ejs`：导航 + flash 提示

不写 CSS 框架，原生 CSS 即可；用一点点 JS 增强表单交互（确认弹窗）。

## 依赖

- `express` —— HTTP 框架
- `express-session` —— 内存 session
- `ejs` —— 模板
- `better-sqlite3` —— 同步 SQLite，写审计最简单
- `dotenv` —— 仅用于 `SESSION_SECRET`；ZEGO 凭据不进 .env
- 开发期：`nodemon`、`vitest`

全部走 npm 脚本：`npm start`、`npm run dev`、`npm test`。

## 安全

- 凭据仅活在 session，`ServerSecret` 不写日志
- 关闭房间、踢人按钮二次确认
- CSRF：所有写操作要求同源 POST；先用 `SameSite=Lax` cookie 兜底，不引第三方
- 审计记录里 `request` 字段过滤掉 `Signature` 字段，避免落盘泄漏
- 监听 `127.0.0.1`，默认不对外暴露（启动日志里写明）

## 测试

- 单元：`test/sign.test.js` 覆盖签名算法
- 单元：`test/actions.test.js` 拦截 `client`，断言每个 Action 把参数正确拼到 query 并透传返回值
- 手工 e2e：起服务后用 ZEGO 测试 AppId 跑通 `KickoutUser` 和 `GetRoomUserList`

## 失败与边界

- ZEGO 返回非 200：审计 `success=0`，展示 `Message`
- 网络超时（5s）：审计 `success=0`，提示「ZEGO 无响应」
- `KickoutUser` 用户 ID 数量 > 5：表单前端拦截；后端再校验一次
- 未登录访问业务路由：重定向 `/login`
- `UserId[]` / `StreamId` 含特殊字符：URL 编码交给 `client` 统一处理
