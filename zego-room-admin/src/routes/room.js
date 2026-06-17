import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { actions } from "../zego/actions.js";
import { recordAudit } from "../db.js";
import { readString, readUserIds, ensureMaxUsers } from "../middleware/safeRequest.js";

export const roomRouter = Router();
roomRouter.use(requireAuth);

async function handleAction(req, res, name, params) {
  const { appId, secret } = req.zego;
  const roomId = req.params.roomId;
  try {
    const result = await actions[name]({ appId, secret, roomId, ...params });
    recordAudit({
      roomId, action: name, operator: "admin",
      request: { ...params, RoomId: roomId },
      response: result.body,
      zegoCode: result.body?.Code,
      success: result.body?.Code === 0,
    });
    req.session.flash = { ok: result.body?.Code === 0, message: result.body?.Message || JSON.stringify(result.body) };
  } catch (err) {
    recordAudit({
      roomId, action: name, operator: "admin",
      request: { ...params, RoomId: roomId },
      response: { error: err.message, httpStatus: err.httpStatus, body: err.body },
      zegoCode: err.body?.Code ?? null,
      success: false,
    });
    req.session.flash = { ok: false, message: err.message };
  }
  res.redirect(`/rooms/${roomId}`);
}

roomRouter.get("/", (_req, res) => res.redirect("/rooms/demo"));

roomRouter.get("/rooms/:roomId", async (req, res) => {
  const { appId, secret } = req.zego;
  const roomId = req.params.roomId;
  const [numR, userR, streamR] = await Promise.all([
    actions.getRoomOnlineNumber({ appId, secret, roomId }).catch(e => ({ body: { Code: -1, Message: e.message, _httpStatus: e.httpStatus } })),
    actions.getRoomUserList({ appId, secret, roomId }).catch(e => ({ body: { Code: -1, Message: e.message, _httpStatus: e.httpStatus } })),
    actions.getRoomStreamList({ appId, secret, roomId }).catch(e => ({ body: { Code: -1, Message: e.message, _httpStatus: e.httpStatus } })),
  ]);
  res.render("dashboard", {
    roomId, online: numR.body, users: userR.body, streams: streamR.body,
    flash: req.session.flash || null, appId,
  });
  req.session.flash = null;
});

roomRouter.post("/rooms/:roomId/close",         (req, res) => handleAction(req, res, "closeRoom", {}));
roomRouter.post("/rooms/:roomId/streams/:streamId/delete", (req, res) => handleAction(req, res, "deleteStream", { streamId: req.params.streamId, userId: readString(req.body.userId) }));
roomRouter.post("/rooms/:roomId/kickout", (req, res) => {
  try {
    const ids = ensureMaxUsers(readUserIds(req.body.userIds));
    return handleAction(req, res, "kickoutUsers", { userIds: ids, customReason: readString(req.body.customReason) || undefined });
  } catch (err) {
    req.session.flash = { ok: false, message: err.message };
    return res.redirect(`/rooms/${req.params.roomId}`);
  }
});

