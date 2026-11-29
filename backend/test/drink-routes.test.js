const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");
const mongoose = require("mongoose");
const app = require("../src/application");
const Booking = require("../src/models/Booking");
const Drink = require("../src/models/Drink");
const Session = require("../src/models/Session");
const User = require("../src/models/User");

test("guests can use saved drinks and admins can add, update, and remove catalog drinks", async (t) => {
  const originals = {
    sessionFindOne: Session.findOne,
    userFindById: User.findById,
    drinkFind: Drink.find,
    drinkFindOne: Drink.findOne,
    drinkCreate: Drink.create,
    drinkFindByIdAndUpdate: Drink.findByIdAndUpdate,
    drinkFindByIdAndDelete: Drink.findByIdAndDelete,
    bookingExists: Booking.exists,
  };
  const userId = new mongoose.Types.ObjectId();
  const entries = [];
  let requesterRole = "guest";
  let bookingReference;

  Session.findOne = () => ({ lean: async () => ({ userId }) });
  User.findById = (id) => ({
    select() { return this; },
    lean: async () => ({ _id: id, role: requesterRole }),
  });
  Drink.find = (query) => ({
    select() { return this; },
    sort() { return this; },
    limit() { return this; },
    lean: async () => query.name
      ? entries.filter((entry) => query.name.test(entry.name)).slice(0, 12)
      : entries,
  });
  Drink.findOne = (query) => ({
    lean: async () => entries.find((entry) => entry.normalizedName === query.normalizedName) || null,
  });
  Drink.create = async (drink) => {
    const entry = { ...drink, _id: new mongoose.Types.ObjectId() };
    entries.push(entry);
    return entry;
  };
  Drink.findByIdAndUpdate = (id, update) => ({
    select() { return this; },
    lean: async () => {
      const entry = entries.find((item) => item._id.toString() === id.toString());
      if (entry) Object.assign(entry, update.$set);
      return entry || null;
    },
  });
  Drink.findByIdAndDelete = async (id) => {
    const index = entries.findIndex((entry) => entry._id.toString() === id.toString());
    if (index < 0) return null;
    return entries.splice(index, 1)[0];
  };
  Booking.exists = async (query) => {
    bookingReference = query;
    return null;
  };
  t.after(() => {
    Session.findOne = originals.sessionFindOne;
    User.findById = originals.userFindById;
    Drink.find = originals.drinkFind;
    Drink.findOne = originals.drinkFindOne;
    Drink.create = originals.drinkCreate;
    Drink.findByIdAndUpdate = originals.drinkFindByIdAndUpdate;
    Drink.findByIdAndDelete = originals.drinkFindByIdAndDelete;
    Booking.exists = originals.bookingExists;
  });

  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  assert.notEqual(address, null);
  assert.equal(typeof address, "object");
  const baseUrl = `http://127.0.0.1:${address.port}/api`;
  const headers = {
    "Content-Type": "application/json",
    Cookie: "menupilot_session=drink-catalog-session",
  };

  const guestAddResponse = await fetch(`${baseUrl}/drinks`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name: " Ceylon   tea " }),
  });
  assert.equal(guestAddResponse.status, 201);
  const guestDrink = (await guestAddResponse.json()).drink;
  assert.equal(guestDrink.name, "Ceylon tea");

  const searchResponse = await fetch(`${baseUrl}/drinks?search=tea`, { headers });
  assert.equal(searchResponse.status, 200);
  assert.deepEqual((await searchResponse.json()).drinks, [guestDrink]);

  requesterRole = "admin";
  const addResponse = await fetch(`${baseUrl}/admin/drinks`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name: "Iced coffee" }),
  });
  assert.equal(addResponse.status, 201);
  const adminDrink = (await addResponse.json()).drink;

  const updateResponse = await fetch(`${baseUrl}/admin/drinks/${adminDrink.id}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ name: "Iced coffee with milk" }),
  });
  assert.equal(updateResponse.status, 200);
  assert.equal((await updateResponse.json()).drink.name, "Iced coffee with milk");

  const listResponse = await fetch(`${baseUrl}/admin/drinks`, { headers });
  assert.equal(listResponse.status, 200);
  assert.equal((await listResponse.json()).drinks.length, 2);

  const deleteResponse = await fetch(`${baseUrl}/admin/drinks/${adminDrink.id}`, {
    method: "DELETE",
    headers,
  });
  assert.equal(deleteResponse.status, 200);
  assert.deepEqual(bookingReference, { "meals.drinks.drinkId": adminDrink.id });
});
