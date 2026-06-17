import "dotenv/config";
import path from "node:path";

const required = (key, fallback) => {
  const v = process.env[key];
  if (v === undefined || v === "") { if (fallback !== undefined) return fallback; throw new Error(`Missing env: ${key}`); }
  return v;
};

const envAppId = process.env.APP_ID;
const envServerSecret = process.env.SERVER_SECRET;
const defaultZego = (() => {
  if (!envAppId || !envServerSecret) return null;
  const appId = Number(envAppId);
  if (!Number.isInteger(appId) || appId <= 0) return null;
  return { appId, secret: String(envServerSecret) };
})();

export const config = {
  port: Number(required("PORT", "3000")),
  sessionSecret: required("SESSION_SECRET", "dev-only-secret"),
  auditDbPath: path.resolve(required("AUDIT_DB_PATH", "./data/audit.db")),
  // 启动时的默认凭据，env 配了就直接登录；不配就走 /login 表单
  defaultZego,
};
