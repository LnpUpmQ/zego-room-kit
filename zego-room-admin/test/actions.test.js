import { describe, it, expect, vi } from "vitest";
import { createActions } from "../src/zego/actions.js";
const ok = (body) => ({ httpStatus: 200, body: { Code: 0, Message: "success", ...body } });
describe("zego actions", () => {
  function make() {
    const callArgs = [];
    const client = { get: vi.fn(async (args) => { callArgs.push(args); return ok({}); }) };
    return { actions: createActions({ client }), callArgs, client };
  }

  it("getRoomOnlineNumber -> DescribeUserNum with RoomId[]", async () => {
    const { actions, callArgs } = make();
    await actions.getRoomOnlineNumber({ appId: 1, secret: "s", roomId: "r1" });
    expect(callArgs[0].action).toBe("DescribeUserNum");
    expect(callArgs[0].query).toEqual({ "RoomId[]": ["r1"] });
  });

  it("getRoomUserList -> DescribeUserList with RoomId", async () => {
    const { actions, callArgs } = make();
    await actions.getRoomUserList({ appId: 1, secret: "s", roomId: "r1" });
    expect(callArgs[0].action).toBe("DescribeUserList");
    expect(callArgs[0].query).toEqual({ RoomId: "r1" });
  });

  it("getRoomStreamList -> DescribeSimpleStreamList with RoomId", async () => {
    const { actions, callArgs } = make();
    await actions.getRoomStreamList({ appId: 1, secret: "s", roomId: "r1" });
    expect(callArgs[0].action).toBe("DescribeSimpleStreamList");
    expect(callArgs[0].query).toEqual({ RoomId: "r1" });
  });

  it("closeRoom -> CloseRoom with RoomId[]", async () => {
    const { actions, callArgs } = make();
    await actions.closeRoom({ appId: 1, secret: "s", roomId: "r1" });
    expect(callArgs[0].action).toBe("CloseRoom");
    expect(callArgs[0].query).toEqual({ "RoomId[]": ["r1"] });
  });

  it("kickoutUsers -> KickoutUser with RoomId (string) + UserId[]", async () => {
    const { actions, callArgs } = make();
    await actions.kickoutUsers({ appId: 1, secret: "s", roomId: "r1", userIds: ["a","b"] });
    expect(callArgs[0].action).toBe("KickoutUser");
    expect(callArgs[0].query).toEqual({ RoomId: "r1", "UserId[]": ["a","b"] });
  });

  it("deleteStream -> DeleteStream sends StreamId", async () => {
    const { actions, callArgs } = make();
    await actions.deleteStream({ appId:1, secret:"s", roomId:"r1", streamId:"st1", userId:"u1" });
    expect(callArgs[0].action).toBe("DeleteStream");
    expect(callArgs[0].query).toEqual({ RoomId: "r1", StreamId: "st1", UserId: "u1" });
  });

  it("barrageMessage -> SendBarrageMessage sends Content", async () => {
    const { actions, callArgs } = make();
    await actions.barrageMessage({ appId:1, secret:"s", roomId:"r1", content:"hi" });
    expect(callArgs[0].action).toBe("SendBarrageMessage");
    expect(callArgs[0].query).toMatchObject({ RoomId: "r1", Content: "hi" });
  });

  it("throws when > 5 users in kickout", async () => {
    const { actions } = make();
    await expect(actions.kickoutUsers({ appId:1, secret:"s", roomId:"r", userIds:["a","b","c","d","e","f"] })).rejects.toThrow(/<= 5/);
  });
});







