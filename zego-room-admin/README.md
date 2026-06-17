# ZEGO 房间管理后台

本地运行的 Web 工具，覆盖 ZEGO 实时音视频「房间信令接口」（v2）。

文档参考：https://doc-zh.zego.im/real-time-video-server/api-reference

## 启动

```bash
cp .env.example .env       # 至少改 SESSION_SECRET，必要时配 APP_ID/SERVER_SECRET
npm install
npm start                  # http://127.0.0.1:3000
```

## 登录凭据：三种来源

按优先级：**URL 参数 > 环境变量 > 表单**。

### 1) URL 参数（一次性链接）
```
http://127.0.0.1:3000/rooms/10?appId=xxxx&serverSecret=xxxx
```
⚠️ secret 出现在 URL 里会进访问日志/Referer，**别在生产**用。

### 2) 环境变量（启动时预置）
```ini
# .env
APP_ID=xxxx
SERVER_SECRET=xxxx
```
配好后直接访问 `http://127.0.0.1:3000/`，跳过登录页。

### 3) 表单（默认）
浏览器打开 `http://127.0.0.1:3000/login`，填入 AppId + ServerSecret。

## 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | HTTP 监听端口 |
| `SESSION_SECRET` | `dev-only-secret` | Express session 签名密钥，**生产务必改** |
| `APP_ID` | — | 可选，预置 AppId（启动时自动登录） |
| `SERVER_SECRET` | — | 可选，预置 ServerSecret（启动时自动登录） |
| `ZEGO_DEBUG` | `0` | `=1` 时打每个 action 的入参/URL/响应 |

## 功能

- 房间内人数 / 用户 / 流 实时拉取
- 删除流
- 踢出 1–5 个用户

## 签名（v2 规约）

参考 ZEGO 文档「调用方式」：

```
StringToSign = SignatureNonce + Timestamp + AppId + ServerSecret
Signature     = MD5(StringToSign)
```

## 常见问题

- **`zego http 400: signature error`**：AppId 与 ServerSecret 不匹配，去 ZEGO 控制台核对。
- **`Code 2: input params error`**：请求参数不合法，最常见是 RoomId 不存在。
- **示例 AppID `xxxx`**：ZEGO 文档里公开的示例号，请用你自己控制台创建的 AppID。
- **明文 secret 进日志**：本项目不会主动把 secret 写进日志；但 `?appId=&serverSecret=` 形式的 URL 会进访问日志，**别在生产**用。

## 目录

```
app.js
src/
  config.js
  zego/{sign,client,actions}.js
  middleware/{queryLogin,requireAuth,safeRequest}.js
  routes/{auth,room}.js
views/
test/
scripts/smoke.mjs
```

## 测试

```bash
npm test
```

## 终端烟测

```powershell
node scripts/smoke.mjs --appId=xxxx --serverSecret=<secret> --roomId=demo
```

## 安全

- 新 secret 用环境变量传：`$env:SERVER_SECRET = "..."; node scripts/smoke.mjs --appId=... --serverSecret=$env:SERVER_SECRET`，避免进 shell history。
