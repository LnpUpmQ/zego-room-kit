# ZEGO Room Kit

本地运行的 ZEGO 实时音视频房间管理工具集。

## 子项目

- **[zego-room-admin](./zego-room-admin/README.md)** — Web 后台，覆盖 ZEGO 实时音视频「房间信令接口」(v2)：查询在线人数 / 用户 / 流、踢人、删除流。

## 快速开始

```bash
git clone <repo>
cd zego-room-kit
npm install
npm start
# 浏览器打开 http://127.0.0.1:3000
```

`npm start` 会进入 `zego-room-admin/` 并启动 Express 服务。

## 环境要求

- Node.js >= 20（已在 `package.json` 的 `engines` 中声明）
- 一个可用的 ZEGO AppId + ServerSecret（[ZEGO 控制台](https://console.zego.im/) 创建）

## 配置

启动前在三处任选其一传入凭据（**URL 参数** / **环境变量** / **登录表单**），
详细规则见 [zego-room-admin/README.md](./zego-room-admin/README.md#登录凭据三种来源)。

> ⚠️ **安全提示**：`ServerSecret` 是高敏感凭据。
> - 不要 commit 到仓库、不要写进截图 / 日志 / 聊天。
> - 不要用 URL 参数 (`?appId=&serverSecret=`) 在生产环境访问 —— secret 会进访问日志和 Referer。

## 许可证

仅供内部使用。
