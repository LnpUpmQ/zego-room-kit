// 任何路由遇到 ?appId=&serverSecret= 查询参数时，自动把凭据写入 session。
// 这样可以直接打开 http://host/rooms/<id>?appId=...&serverSecret=... 进入 dashboard。
//
// 注意：
//   - secret 会出现在 URL 里，进而进访问日志/Referer，**别在生产**用
//   - 已有 session 时，URL 参数会覆盖（一次性的"切账号"行为）
export function queryLogin(req, _res, next) {
  const qAppId = req.query?.appId;
  const qSecret = req.query?.serverSecret;
  if (qAppId && qSecret) {
    const appId = Number(qAppId);
    if (Number.isInteger(appId) && appId > 0) {
      req.session.zego = { appId, secret: String(qSecret) };
    }
  }
  next();
}
