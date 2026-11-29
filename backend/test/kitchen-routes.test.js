const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const mongoose = require("mongoose");
const app = require("../src/application");
const KitchenTask = require("../src/models/KitchenTask");
const Session = require("../src/models/Session");
const User = require("../src/models/User");

test("kitchen team can see assigned work and advance its status", async (t) => {
  const originalSessionFindOne = Session.findOne;
  const originalUserFindById = User.findById;
  const originalKitchenTaskFind = KitchenTask.find;
  const originalKitchenTaskFindOne = KitchenTask.findOne;
  const kitchenMemberId = new mongoose.Types.ObjectId();
  const taskId = new mongoose.Types.ObjectId();
  const bookingId = new mongoose.Types.ObjectId();
  const supplyId = new mongoose.Types.ObjectId();
  let queriedAssignee;
  let saved = false;
  const task = {
    _id: taskId,
    assignedTo: kitchenMemberId,
    bookingId: { _id: bookingId, date: new Date("2026-12-05T00:00:00.000Z"), guestCount: 4 },
    hotelName: "Villa Serene",
    recipeName: "Coconut curry",
    mealType: "Dinner",
    description: "",
    ingredients: ["Coconut milk", "Chicken"],
    supplies: [{
      _id: supplyId,
      name: "Coconut milk",
      quantity: 500,
      unit: "ml",
      received: false,
    }],
    foods: [{ name: "Coconut curry" }],
    desserts: [{ name: "Watalappan" }],
    guestIngredients: [],
    mealIndex: 0,
    costingStatus: "not_submitted",
    actualTotalPrice: null,
    instructions: "Simmer until cooked.",
    notes: "Serve at 7pm.",
    status: "sent",
    createdAt: new Date("2026-11-29T00:00:00.000Z"),
    async save() { saved = true; },
  };

  Session.findOne = () => ({ lean: async () => ({ userId: kitchenMemberId }) });
  User.findById = () => ({
    select() { return this; },
    lean: async () => ({ _id: kitchenMemberId, role: "kitchenTeam" }),
  });
  KitchenTask.find = (query) => {
    queriedAssignee = query.assignedTo;
    return {
      populate() { return this; },
      sort() { return this; },
      limit() { return this; },
      lean: async () => [task],
    };
  };
  KitchenTask.findOne = (query) => {
    assert.equal(query.assignedTo.toString(), kitchenMemberId.toString());
    return task;
  };
  t.after(() => {
    Session.findOne = originalSessionFindOne;
    User.findById = originalUserFindById;
    KitchenTask.find = originalKitchenTaskFind;
    KitchenTask.findOne = originalKitchenTaskFindOne;
  });

  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  assert.notEqual(address, null);
  assert.equal(typeof address, "object");
  const baseUrl = `http://127.0.0.1:${address.port}/api/kitchen/tasks`;
  const headers = {
    "Content-Type": "application/json",
    Cookie: "menupilot_session=kitchen-test-session",
  };

  const listResponse = await fetch(baseUrl, { headers });
  assert.equal(listResponse.status, 200);
  const result = await listResponse.json();
  assert.equal(result.tasks[0].recipeName, "Coconut curry");
  assert.deepEqual(result.tasks[0].ingredients, ["Coconut milk", "Chicken"]);
  assert.equal(queriedAssignee.toString(), kitchenMemberId.toString());

  const statusResponse = await fetch(`${baseUrl}/${taskId}/status`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ status: "accepted" }),
  });
  assert.equal(statusResponse.status, 200);
  assert.equal((await statusResponse.json()).task.status, "accepted");
  assert.equal(task.status, "accepted");
  assert.equal(saved, true);

  const incompleteSupplyResponse = await fetch(`${baseUrl}/${taskId}/supply`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ supplies: [], actualTotalPrice: 1250 }),
  });
  assert.equal(incompleteSupplyResponse.status, 400);

  const supplyResponse = await fetch(`${baseUrl}/${taskId}/supply`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      supplies: [{ id: supplyId.toString(), received: true, actualQuantity: 250, actualPrice: 430 }],
      actualTotalPrice: 1250,
      kitchenNotes: "Use the fresh batch.",
    }),
  });
  assert.equal(supplyResponse.status, 200);
  assert.equal(task.supplies[0].received, true);
  assert.equal(task.supplies[0].actualQuantity, 250);
  assert.equal(task.supplies[0].actualPrice, 430);
  assert.equal(task.actualTotalPrice, 1250);
  assert.equal(task.kitchenNotes, "Use the fresh batch.");
  assert.equal(task.costingStatus, "submitted");

  const preparingResponse = await fetch(`${baseUrl}/${taskId}/status`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ status: "preparing" }),
  });
  assert.equal(preparingResponse.status, 200);
  const readyResponse = await fetch(`${baseUrl}/${taskId}/status`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ status: "ready" }),
  });
  assert.equal(readyResponse.status, 200);
});

test("kitchen members can delete submitted costing but not administrator-assigned tasks", async (t) => {
  const originalSessionFindOne = Session.findOne;
  const originalUserFindById = User.findById;
  const originalKitchenTaskFindOne = KitchenTask.findOne;
  const memberId = new mongoose.Types.ObjectId();
  const taskId = new mongoose.Types.ObjectId();
  const supplyId = new mongoose.Types.ObjectId();
  let saved = false;
  const task = {
    _id: taskId,
    assignedTo: memberId,
    status: "accepted",
    costingStatus: "submitted",
    actualTotalPrice: 1250,
    kitchenNotes: "Use fresh produce.",
    supplies: [{
      _id: supplyId,
      received: true,
      actualQuantity: 500,
      actualPrice: 420,
    }],
    async save() { saved = true; },
  };

  Session.findOne = () => ({ lean: async () => ({ userId: memberId }) });
  User.findById = () => ({
    select() { return this; },
    lean: async () => ({ _id: memberId, role: "kitchenTeam" }),
  });
  KitchenTask.findOne = (query) => {
    if (query.assignedTo.toString() !== memberId.toString()) return null;
    return task;
  };
  t.after(() => {
    Session.findOne = originalSessionFindOne;
    User.findById = originalUserFindById;
    KitchenTask.findOne = originalKitchenTaskFindOne;
  });

  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  assert.notEqual(address, null);
  assert.equal(typeof address, "object");
  const baseUrl = `http://127.0.0.1:${address.port}/api/kitchen/tasks/${taskId}`;
  const taskDeleteResponse = await fetch(baseUrl, {
    method: "DELETE",
    headers: { Cookie: "menupilot_session=kitchen-delete-session" },
  });
  assert.equal(taskDeleteResponse.status, 404);
  assert.equal(saved, false);

  const response = await fetch(`${baseUrl}/supply`, {
    method: "DELETE",
    headers: { Cookie: "menupilot_session=kitchen-delete-session" },
  });
  assert.equal(response.status, 200);
  assert.equal(saved, true);
  assert.equal(task.costingStatus, "not_submitted");
  assert.equal(task.actualTotalPrice, null);
  assert.equal(task.kitchenNotes, "");
  assert.equal(task.supplies[0].received, false);
  assert.equal(task.supplies[0].actualQuantity, null);
  assert.equal(task.supplies[0].actualPrice, null);
});
