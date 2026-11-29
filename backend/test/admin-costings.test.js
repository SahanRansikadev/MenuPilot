const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const mongoose = require("mongoose");
const app = require("../src/application");
const Booking = require("../src/models/Booking");
const Hotel = require("../src/models/Hotel");
const KitchenCosting = require("../src/models/KitchenCosting");
const Session = require("../src/models/Session");
const User = require("../src/models/User");

function queryFor(value) {
  return {
    select() { return this; },
    lean: async () => value,
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

test("admins can save, list, update, and delete validated booking meal costings", async (t) => {
  const originals = {
    sessionFindOne: Session.findOne,
    userFindById: User.findById,
    hotelFindById: Hotel.findById,
    bookingFindById: Booking.findById,
    costingFind: KitchenCosting.find,
    costingExists: KitchenCosting.exists,
    costingCreate: KitchenCosting.create,
    costingFindById: KitchenCosting.findById,
    costingFindByIdAndDelete: KitchenCosting.findByIdAndDelete,
  };
  const adminId = new mongoose.Types.ObjectId();
  const guestId = new mongoose.Types.ObjectId();
  const hotelId = new mongoose.Types.ObjectId();
  const otherHotelId = new mongoose.Types.ObjectId();
  const bookingId = new mongoose.Types.ObjectId();
  const costingId = new mongoose.Types.ObjectId();
  const ingredientId = new mongoose.Types.ObjectId();
  let bookingHotelId = hotelId;
  let created;
  let deletedId;

  const booking = {
    _id: bookingId,
    date: new Date("2026-12-05T00:00:00.000Z"),
    guestCount: 4,
    hotelId,
    userId: guestId,
    meals: [{ type: "Dinner", name: "Family dinner", time: "19:00" }],
  };
  const makeCosting = (values) => ({
    ...values,
    _id: costingId,
    bookingDate: booking.date,
    guestCount: booking.guestCount,
    ingredients: (values.ingredients || []).map((item) => ({ ...item, _id: ingredientId })),
    createdAt: new Date("2026-11-29T00:00:00.000Z"),
    updatedAt: new Date("2026-11-29T00:00:00.000Z"),
    async save() {},
  });

  Session.findOne = () => queryFor({ userId: adminId });
  User.findById = (id) => queryFor(id.toString() === adminId.toString()
    ? { _id: adminId, role: "admin" }
    : { _id: guestId, name: "Casey Guest", email: "casey@example.com", role: "guest" });
  Hotel.findById = () => queryFor({ _id: hotelId, name: "Villa Serene" });
  Booking.findById = () => queryFor({ ...booking, hotelId: bookingHotelId });
  KitchenCosting.exists = async () => null;
  KitchenCosting.create = async (values) => {
    created = makeCosting(values);
    return created;
  };
  KitchenCosting.find = () => ({
    sort() { return this; },
    limit() { return this; },
    lean: async () => created ? [created] : [],
  });
  KitchenCosting.findById = () => created;
  KitchenCosting.findByIdAndDelete = async (id) => {
    deletedId = id;
    return created;
  };
  t.after(() => {
    Session.findOne = originals.sessionFindOne;
    User.findById = originals.userFindById;
    Hotel.findById = originals.hotelFindById;
    Booking.findById = originals.bookingFindById;
    KitchenCosting.find = originals.costingFind;
    KitchenCosting.exists = originals.costingExists;
    KitchenCosting.create = originals.costingCreate;
    KitchenCosting.findById = originals.costingFindById;
    KitchenCosting.findByIdAndDelete = originals.costingFindByIdAndDelete;
  });

  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  assert.notEqual(address, null);
  const baseUrl = `http://127.0.0.1:${address.port}/api/admin/costings`;
  const headers = {
    "Content-Type": "application/json",
    Cookie: "menupilot_session=admin-costing-session",
  };
  const payload = {
    hotelId: hotelId.toString(),
    userId: guestId.toString(),
    bookingId: bookingId.toString(),
    mealIndex: 0,
    allocatedAmount: 5000,
    ingredients: [{ name: "Rice", quantity: 2, unit: "kg", unitPrice: 1000 }],
  };

  const createResponse = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  assert.equal(createResponse.status, 201);
  const createdResult = await createResponse.json();
  assert.equal(createdResult.costing.totalCost, 2000);
  assert.equal(createdResult.costing.balance, 3000);
  assert.equal(created.hotelName, "Villa Serene");
  assert.equal(created.guestName, "Casey Guest");

  bookingHotelId = otherHotelId;
  const mismatchedBookingResponse = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  assert.equal(mismatchedBookingResponse.status, 400);
  bookingHotelId = hotelId;

  const listResponse = await fetch(baseUrl, { headers });
  assert.equal(listResponse.status, 200);
  assert.equal((await listResponse.json()).costings.length, 1);

  const updateResponse = await fetch(`${baseUrl}/${costingId}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      allocatedAmount: 1500,
      ingredients: [{ name: "Rice", quantity: 2, unit: "kg", unitPrice: 1000 }],
    }),
  });
  assert.equal(updateResponse.status, 200);
  const updatedResult = await updateResponse.json();
  assert.equal(updatedResult.costing.balance, -500);

  const deleteResponse = await fetch(`${baseUrl}/${costingId}`, { method: "DELETE", headers });
  assert.equal(deleteResponse.status, 200);
  assert.equal(deletedId.toString(), costingId.toString());
});
