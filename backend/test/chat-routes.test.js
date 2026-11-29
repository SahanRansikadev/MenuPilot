const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const mongoose = require("mongoose");
const app = require("../src/application");
const ChatMessage = require("../src/models/ChatMessage");
const Session = require("../src/models/Session");
const User = require("../src/models/User");

test("admin and kitchen team can exchange chat messages while guests are rejected", async (t) => {
  const originals = {
    sessionFindOne: Session.findOne,
    userFindById: User.findById,
    chatFind: ChatMessage.find,
    chatCreate: ChatMessage.create,
  };
  const adminId = new mongoose.Types.ObjectId();
  let requesterRole = "admin";
  const messages = [];

  Session.findOne = () => ({ lean: async () => ({ userId: adminId }) });
  User.findById = (id) => ({
    select() { return this; },
    lean: async () => ({
      _id: id,
      name: requesterRole === "admin" ? "Alex Admin" : "Kim Kitchen",
      role: requesterRole,
    }),
  });
  ChatMessage.find = () => ({
    sort() { return this; },
    limit() { return this; },
    lean: async () => [...messages].reverse(),
  });
  ChatMessage.create = async (data) => {
    const message = {
      ...data,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date("2026-11-29T04:00:00.000Z"),
    };
    messages.push(message);
    return message;
  };
  t.after(() => {
    Session.findOne = originals.sessionFindOne;
    User.findById = originals.userFindById;
    ChatMessage.find = originals.chatFind;
    ChatMessage.create = originals.chatCreate;
  });

  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  assert.notEqual(address, null);
  assert.equal(typeof address, "object");
  const baseUrl = `http://127.0.0.1:${address.port}/api/chat/messages`;
  const headers = {
    "Content-Type": "application/json",
    Cookie: "menupilot_session=team-chat-test-session",
  };

  const invalidResponse = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ text: "   " }),
  });
  assert.equal(invalidResponse.status, 400);

  const tooLongResponse = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ text: "x".repeat(2001) }),
  });
  assert.equal(tooLongResponse.status, 400);

  const sendResponse = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ text: "Dinner prep is on schedule." }),
  });
  assert.equal(sendResponse.status, 201);
  const sent = (await sendResponse.json()).message;
  assert.equal(sent.senderRole, "admin");
  assert.equal(sent.senderName, "Alex Admin");
  assert.equal(sent.text, "Dinner prep is on schedule.");

  requesterRole = "kitchenTeam";
  const replyResponse = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ text: "Thanks, we are ready." }),
  });
  assert.equal(replyResponse.status, 201);
  assert.equal((await replyResponse.json()).message.senderRole, "kitchenTeam");

  const kitchenResponse = await fetch(baseUrl, { headers });
  assert.equal(kitchenResponse.status, 200);
  const kitchenMessages = (await kitchenResponse.json()).messages;
  assert.equal(kitchenMessages.length, 2);
  assert.equal(kitchenMessages[0].id, sent.id);
  assert.equal(kitchenMessages[1].text, "Thanks, we are ready.");

  requesterRole = "guest";
  const guestResponse = await fetch(baseUrl, { headers });
  assert.equal(guestResponse.status, 403);
});
