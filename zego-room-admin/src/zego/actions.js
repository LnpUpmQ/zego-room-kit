import {defaultClient} from "./client.js";

const DEBUG = process.env.ZEGO_DEBUG === "1";

function log(...args) {
  if (DEBUG) console.error("[action]", ...args);
}

function need(name, v) {
  if (v === undefined || v === null || v === "") throw new Error(`Missing ${name}`);
  return v;
}

function s(v) {
  return v == null ? v : String(v);
}

// 业务名 -> ZEGO 老接口 Action 名（参考 https://doc-zh.zego.im/real-time-video-server/api-reference/room/）。
// 规则：URL slug 拆词 PascalCase，例如
//   describe-user-num      -> DescribeUserNum
//   kick-out-user          -> KickOutUser
//   send-broadcast-message -> SendBroadcastMessage
//
// 数组型参数：使用"字段名[]"形式（ZEGO 老接口的 query 习惯），例如
//   query: { "RoomId[]": ["r1", "r2"] }  -> URL: RoomId%5B%5D=r1&RoomId%5B%5D=r2
//   query: { "UserId[]": ["a", "b"] }
const ACTION = {
  getRoomOnlineNumber: "DescribeUserNum",          // /room/describe-user-num
  getRoomUserList: "DescribeUserList",          // /room/describe-user-list
  getRoomStreamList: "DescribeSimpleStreamList",  // /room/describe-simple-streamlist
  deleteStream: "DeleteStream",              // /room/delete-stream
  closeRoom: "CloseRoom",                 // /room/close
  kickoutUsers: "KickoutUser",               // /room/kick-out-user
  broadcastMessage: "SendBroadcastMessage",      // /room/send-broadcast-message
  barrageMessage: "SendBarrageMessage",        // /room/send-barrage-message
};

function asActionMap(client) {
  return {
    getRoomOnlineNumber: async ({appId, secret, roomId}) => {
      const list = s(need("RoomId", roomId));
      log("getRoomOnlineNumber", {roomId: list, action: ACTION.getRoomOnlineNumber});
      const r = await client.get({appId, secret, action: ACTION.getRoomOnlineNumber, query: {"RoomId[]": [list]}});
      log("getRoomOnlineNumber ->", {Code: r.body?.Code, Message: r.body?.Message, Data: JSON.stringify(r.body?.Data ?? {})});
      return r;
    },
    getRoomUserList: async ({appId, secret, roomId}) => {
      const list = s(need("RoomId", roomId));
      log("getRoomUserList", {roomId: list, action: ACTION.getRoomUserList});
      const r = await client.get({appId, secret, action: ACTION.getRoomUserList, query: {RoomId: list}});
      log("getRoomUserList ->", {Code: r.body?.Code, Message: r.body?.Message, Data: JSON.stringify(r.body?.Data ?? {})});
      return r;
    },
    getRoomStreamList: async ({appId, secret, roomId}) => {
      const list = s(need("RoomId", roomId));
      log("getRoomStreamList", {roomId: list, action: ACTION.getRoomStreamList});
      const r = await client.get({appId, secret, action: ACTION.getRoomStreamList, query: {RoomId: list}});
      log("getRoomStreamList ->", {Code: r.body?.Code, Message: r.body?.Message, Data: JSON.stringify(r.body?.Data ?? {})});
      return r;
    },
    closeRoom: async ({appId, secret, roomId}) => {
      const list = s(need("RoomId", roomId));
      log("closeRoom", {roomId: list, action: ACTION.closeRoom});
      const r = await client.get({appId, secret, action: ACTION.closeRoom, query: {"RoomId[]": [list]}});
      log("closeRoom ->", {Code: r.body?.Code, Message: r.body?.Message, Data: JSON.stringify(r.body?.Data ?? {})});
      return r;
    },
    deleteStream: async ({appId, secret, roomId, streamId, userId}) => {
      log("deleteStream", {roomId, streamId, userId, action: ACTION.deleteStream});
      const r = await client.get({
        appId,
        secret,
        action: ACTION.deleteStream,
        query: {
            RoomId: s(need("RoomId", roomId)),
            StreamId: s(need("StreamId", streamId)),
            UserId: s(need("UserId", userId)),
          }
      });
      log("deleteStream ->", {Code: r.body?.Code, Message: r.body?.Message, Data: JSON.stringify(r.body?.Data ?? {})});
      return r;
    },
    kickoutUsers: async ({appId, secret, roomId, userIds, customReason}) => {
      const list = need("UserId[]", userIds);
      if (!Array.isArray(list) || list.length === 0) throw new Error("UserId[] required");
      if (list.length > 5) throw new Error("UserId[] must be <= 5");
      log("kickoutUsers", {roomId, userIds: list, customReason, action: ACTION.kickoutUsers});
      const query = {RoomId: s(need("RoomId", roomId)), "UserId[]": list.map(s)};
      if (customReason) query.CustomReason = s(customReason);
      const r = await client.get({appId, secret, action: ACTION.kickoutUsers, query});
      log("kickoutUsers ->", {Code: r.body?.Code, Message: r.body?.Message, Data: JSON.stringify(r.body?.Data ?? {})});
      return r;
    },
    broadcastMessage: async ({appId, secret, roomId, content}) => {
      log("broadcastMessage", {roomId, contentLen: s(content).length, action: ACTION.broadcastMessage});
      const r = await client.get({
        appId,
        secret,
        action: ACTION.broadcastMessage,
        query: {RoomId: s(need("RoomId", roomId)), Content: s(need("Content", content))}
      });
      log("broadcastMessage ->", {Code: r.body?.Code, Message: r.body?.Message, Data: JSON.stringify(r.body?.Data ?? {})});
      return r;
    },
    barrageMessage: async ({appId, secret, roomId, content}) => {
      log("barrageMessage", {roomId, contentLen: s(content).length, action: ACTION.barrageMessage});
      const r = await client.get({
        appId,
        secret,
        action: ACTION.barrageMessage,
        query: {RoomId: s(need("RoomId", roomId)), Content: s(need("Content", content))}
      });
      log("barrageMessage ->", {Code: r.body?.Code, Message: r.body?.Message, Data: JSON.stringify(r.body?.Data ?? {})});
      return r;
    },
  };
}

export function createActions({client = defaultClient} = {}) {
  return asActionMap(client);
}

export const actions = createActions();





