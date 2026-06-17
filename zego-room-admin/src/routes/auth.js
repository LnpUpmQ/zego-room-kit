import { Router } from "express";

export const authRouter = Router();

authRouter.get("/login", (_req, res) => {
  res.render("login", { error: null, layout: false });
});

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
