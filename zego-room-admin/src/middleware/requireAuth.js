import { config } from "../config.js";

export function requireAuth(req, res, next) {
  // 1. 已登录直接放行
  const z = req.session?.zego;
  if (z && z.appId && z.secret) {
    req.zego = { appId: z.appId, secret: z.secret };
    return next();
  }
  // 2. 没登录，但启动时配了默认凭据 -> 自动注入 session
  if (config.defaultZego) {
    req.session.zego = { ...config.defaultZego };
    req.zego = { ...config.defaultZego };
    return next();
  }
  // 3. 没默认凭据 -> 跳登录
  res.redirect("/login");
}
