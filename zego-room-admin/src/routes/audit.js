import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { listAudit } from "../db.js";
export const auditRouter = Router();
auditRouter.use(requireAuth);
auditRouter.get("/audit", (req, res) => {
  const rows = listAudit({ roomId: req.query.roomId, limit: req.query.limit });
  res.render("audit", { rows, roomId: req.query.roomId || "" });
});
