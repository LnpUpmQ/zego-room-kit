import express from "express";
import session from "express-session";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderFile } from "ejs";
import { promisify } from "node:util";
import { config } from "./src/config.js";
import { initDb } from "./src/db.js";
import { authRouter } from "./src/routes/auth.js";
import { roomRouter } from "./src/routes/room.js";
import { auditRouter } from "./src/routes/audit.js";
import { queryLogin } from "./src/middleware/queryLogin.js";

const renderEjs = promisify(renderFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const viewsDir = path.resolve("./views");
initDb(config.auditDbPath);
const app = express();
app.engine("ejs", async (filePath, options, callback) => {
  try {
    const body = await renderEjs(filePath, options);
    if (options.layout === false) return callback(null, body);
    const layoutTpl = path.join(viewsDir, "layout.ejs");
    const html = await renderEjs(layoutTpl, { ...options, body, flash: options.flash ?? null });
    callback(null, html);
  } catch (e) { callback(e); }
});
app.set("view engine", "ejs");
app.set("views", viewsDir);
app.use(express.urlencoded({ extended: false }));
app.use(express.static("public"));
app.use(session({ secret: config.sessionSecret, resave: false, saveUninitialized: false, cookie: { sameSite: "lax", httpOnly: true, maxAge: 1000 * 60 * 60 * 8 } }));
// 任何路由遇到 ?appId=&serverSecret= 都自动注入 session（必须在所有路由之前）
app.use(queryLogin);
app.use("/", authRouter);
app.use("/", roomRouter);
app.use("/", auditRouter);
app.get("/healthz", (_req, res) => res.json({ ok: true }));
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  app.listen(config.port, "127.0.0.1", () => console.log(`zego-room-admin listening on http://127.0.0.1:${config.port}`));
}
export default app;
