const express = require("express");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const Drink = require("../models/Drink");
const Food = require("../models/Food");
const Hotel = require("../models/Hotel");
const Ingredient = require("../models/Ingredient");
const KitchenTask = require("../models/KitchenTask");
const User = require("../models/User");
const requireAuth = require("../middleware/require-auth");
const requireRole = require("../middleware/require-role");
const parseBookingPayload = require("../utils/booking-validation");
const isValidDate = require("../utils/date-validation");

const router = express.Router();
router.use(requireAuth);
router.use(requireRole("guest"));

function serializeBooking(booking) {
  const hotel = booking.hotelId && typeof booking.hotelId === "object" && booking.hotelId.name
    ? booking.hotelId
    : null;
  return {
    id: booking._id.toString(),
    date: new Date(booking.date).toISOString().slice(0, 10),
    status: booking.status || "pending",
    hotel: {
      id: hotel ? hotel._id.toString() : booking.hotelId ? booking.hotelId.toString() : "",
      name: hotel ? hotel.name : booking.hotelName || "Select a hotel branch",
      location: hotel ? hotel.location : booking.hotelLocation || "",
    },
    guestCount: booking.guestCount,
    childrenCount: booking.childrenCount,
    driverCount: booking.driverCount,
    guideCount: booking.guideCount,
    meals: booking.meals.map((meal) => ({
      type: meal.type,
      ...(meal.name ? { name: meal.name } : {}),
      time: meal.time,
      hasIngredients: Boolean(meal.hasIngredients),
      ingredients: (meal.ingredients || []).map((ingredient) => ({
        id: ingredient.ingredientId.toString(),
        name: ingredient.name,
      })),
      foods: meal.foods.map((food) => ({
        id: food.foodId.toString(),
        name: food.name,
      })),
      desserts: (meal.desserts || []).map((food) => ({
        id: food.foodId.toString(),
        name: food.name,
      })),
      drinks: (meal.drinks || []).map((drink) => ({
        id: drink.drinkId.toString(),
        name: drink.name,
      })),
    })),
    isVegetarian: booking.isVegetarian,
    hasAllergies: booking.hasAllergies,
    allergyCount: booking.allergyCount,
    notes: booking.notes || "",
    createdAt: booking.createdAt,
  };
}

async function buildBookingFields(value) {
  const hotel = await Hotel.findById(value.hotelId).select("name location").lean();
  if (!hotel) return { error: "The selected hotel branch is no longer available." };

  const requestedFoodIds = [...new Set(
    value.meals.flatMap((meal) => [...meal.foodIds, ...meal.dessertIds]),
  )];
  const requestedDrinkIds = [...new Set(value.meals.flatMap((meal) => meal.drinkIds))];
  const foods = await Food.find({ _id: { $in: requestedFoodIds } }).select("name").lean();
  const foodById = new Map(foods.map((food) => [food._id.toString(), food]));
  if (foodById.size !== requestedFoodIds.length) {
    return { error: "One or more selected foods or desserts are no longer available." };
  }
  const drinks = requestedDrinkIds.length
    ? await Drink.find({ _id: { $in: requestedDrinkIds } }).select("name").lean()
    : [];
  const drinkById = new Map(drinks.map((drink) => [drink._id.toString(), drink]));
  if (drinkById.size !== requestedDrinkIds.length) {
    return { error: "One or more selected drinks are no longer available." };
  }

  const requestedIngredientIds = [
    ...new Set(value.meals.flatMap((meal) => meal.ingredientIds)),
  ];
  let ingredients = [];
  if (requestedIngredientIds.length > 0) {
    ingredients = await Ingredient.find({ _id: { $in: requestedIngredientIds } })
      .select("name")
      .lean();
    if (ingredients.length !== requestedIngredientIds.length) {
      return { error: "One or more selected ingredients are no longer available." };
    }
  }
  const ingredientById = new Map(ingredients.map((ingredient) => [ingredient._id.toString(), ingredient]));

  return {
    value: {
      hotelId: hotel._id,
      hotelName: hotel.name,
      hotelLocation: hotel.location,
      date: new Date(`${value.date}T00:00:00.000Z`),
      guestCount: value.guestCount,
      childrenCount: value.childrenCount,
      driverCount: value.driverCount,
      guideCount: value.guideCount,
      meals: value.meals.map((meal) => ({
        type: meal.type,
        ...(meal.name ? { name: meal.name } : {}),
        time: meal.time,
        hasIngredients: meal.hasIngredients,
        ingredients: meal.ingredientIds.map((ingredientId) => ({
          ingredientId,
          name: ingredientById.get(ingredientId).name,
        })),
        foods: meal.foodIds.map((foodId) => ({
          foodId,
          name: foodById.get(foodId).name,
        })),
        desserts: meal.dessertIds.map((foodId) => ({
          foodId,
          name: foodById.get(foodId).name,
        })),
        drinks: meal.drinkIds.map((drinkId) => ({
          drinkId,
          name: drinkById.get(drinkId).name,
        })),
      })),
      isVegetarian: value.isVegetarian,
      hasAllergies: value.hasAllergies,
      allergyCount: value.allergyCount,
      notes: value.notes,
    },
  };
}

async function cancelOpenTasks(bookingId) {
  await KitchenTask.updateMany(
    { bookingId, status: { $in: ["sent", "accepted", "preparing"] } },
    { $set: { status: "cancelled", costingStatus: "cancelled" } },
  );
}

async function findUnavailableMealTypes(date, hotelId, excludeBookingId) {
  const query = {
    date: new Date(`${date}T00:00:00.000Z`),
    hotelId,
    status: { $ne: "cancelled" },
    "meals.type": { $in: ["Breakfast", "Lunch", "Tea time", "Dinner", "Barbecue", "Other"] },
  };
  if (excludeBookingId) query._id = { $ne: excludeBookingId };

  const bookings = await Booking.find(query).select("meals.type").lean();
  return [...new Set(bookings.flatMap((booking) => booking.meals.map((meal) => meal.type)))];
}

router.get("/availability", async (req, res) => {
  const { date, hotelId, excludeBookingId } = req.query;
  if (
    !isValidDate(date) ||
    !mongoose.isValidObjectId(hotelId) ||
    (excludeBookingId !== undefined && !mongoose.isValidObjectId(excludeBookingId))
  ) {
    return res.status(400).json({ error: "Choose a valid date and hotel branch." });
  }

  try {
    const hotelExists = await Hotel.exists({ _id: hotelId });
    if (!hotelExists) return res.status(404).json({ error: "Hotel branch not found." });

    if (excludeBookingId) {
      const editableBooking = await Booking.exists({ _id: excludeBookingId, userId: req.userId });
      if (!editableBooking) return res.status(404).json({ error: "Booking not found." });
    }

    const bookedMealTypes = await findUnavailableMealTypes(date, hotelId, excludeBookingId);
    return res.json({ bookedMealTypes });
  } catch (error) {
    console.error("Booking availability lookup failed:", error);
    return res.status(500).json({ error: "Unable to check meal availability right now." });
  }
});

router.get("/calendar", async (_req, res) => {
  try {
    const bookings = await Booking.find({ status: { $ne: "cancelled" } })
      .select("date hotelName hotelLocation hotelId meals.type meals.name meals.time")
      .populate({ path: "hotelId", select: "name location" })
      .sort({ date: 1 })
      .lean();

    return res.json({
      bookings: bookings.map((booking) => {
        const hotel = booking.hotelId && booking.hotelId.name ? booking.hotelId : null;
        return {
          id: booking._id.toString(),
          date: new Date(booking.date).toISOString().slice(0, 10),
          hotel: {
            id: hotel ? hotel._id.toString() : booking.hotelId ? booking.hotelId.toString() : "",
            name: hotel ? hotel.name : booking.hotelName || "Hotel branch",
            location: hotel ? hotel.location : booking.hotelLocation || "",
          },
          meals: (booking.meals || []).map((meal) => ({
            type: meal.type,
            name: meal.name || meal.type,
            time: meal.time,
          })),
        };
      }),
    });
  } catch (error) {
    console.error("Guest booking calendar lookup failed:", error);
    return res.status(500).json({ error: "Unable to load the booking calendar right now." });
  }
});

router.get("/", async (req, res) => {
  try {
    const bookings = await Booking.find({ userId: req.userId }).sort({ date: 1, createdAt: -1 }).lean();
    return res.json({ bookings: bookings.map(serializeBooking) });
  } catch (error) {
    console.error("Booking lookup failed:", error);
    return res.status(500).json({ error: "Unable to load your bookings right now." });
  }
});

router.get("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Choose a valid booking." });
  }
  try {
    const booking = await Booking.findOne({ _id: req.params.id, userId: req.userId }).lean();
    if (!booking) return res.status(404).json({ error: "Booking not found." });
    return res.json({ booking: serializeBooking(booking) });
  } catch (error) {
    console.error("Booking detail lookup failed:", error);
    return res.status(500).json({ error: "Unable to load this booking right now." });
  }
});

router.post("/", async (req, res) => {
  const parsed = parseBookingPayload(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const resolved = await buildBookingFields(parsed.value);
    if (resolved.error) return res.status(400).json({ error: resolved.error });
    const bookedMealTypes = await findUnavailableMealTypes(parsed.value.date, parsed.value.hotelId);
    const conflicts = parsed.value.meals
      .filter((meal) => bookedMealTypes.includes(meal.type))
      .map((meal) => meal.type);
    if (conflicts.length) {
      return res.status(409).json({
        error: `These meal types are already booked for this hotel branch and date: ${conflicts.join(", ")}.`,
      });
    }
    const user = await User.findById(req.userId).select("name email").lean();
    if (!user) return res.status(401).json({ error: "Account not found. Please sign in again." });
    const booking = await Booking.create({
      userId: req.userId,
      guestName: user.name || "",
      guestEmail: user.email || "",
      ...resolved.value,
    });
    return res.status(201).json({ booking: serializeBooking(booking) });
  } catch (error) {
    console.error("Booking creation failed:", error);
    return res.status(500).json({ error: "Unable to save your booking right now." });
  }
});

router.patch("/:id/postpone", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Choose a valid booking." });
  }
  const date = req.body?.date;
  if (!isValidDate(date)) {
    return res.status(400).json({ error: "Choose a valid new booking date." });
  }

  try {
    const booking = await Booking.findOne({ _id: req.params.id, userId: req.userId });
    if (!booking) return res.status(404).json({ error: "Booking not found." });

    const today = new Date();
    const todayKey = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}-${String(today.getUTCDate()).padStart(2, "0")}`;
    if (date < todayKey) {
      return res.status(400).json({ error: "The new booking date cannot be in the past." });
    }

    if (date === new Date(booking.date).toISOString().slice(0, 10)) {
      return res.status(400).json({ error: "Choose a date different from the current booking date." });
    }

    const bookedMealTypes = await findUnavailableMealTypes(date, booking.hotelId, booking._id);
    const conflicts = (booking.meals || [])
      .map((meal) => meal.type)
      .filter((mealType, index, types) => types.indexOf(mealType) === index)
      .filter((mealType) => bookedMealTypes.includes(mealType));
    if (conflicts.length) {
      return res.status(409).json({
        error: `These meal types are already booked for this hotel branch and date: ${conflicts.join(", ")}.`,
      });
    }

    booking.date = new Date(`${date}T00:00:00.000Z`);
    booking.status = "pending";
    await booking.save();
    return res.json({ booking: serializeBooking(booking) });
  } catch (error) {
    console.error("Booking postponement failed:", error);
    return res.status(500).json({ error: "Unable to postpone this booking right now." });
  }
});

router.put("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Choose a valid booking." });
  }
  const parsed = parseBookingPayload(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const booking = await Booking.findOne({ _id: req.params.id, userId: req.userId });
    if (!booking) return res.status(404).json({ error: "Booking not found." });
    const resolved = await buildBookingFields(parsed.value);
    if (resolved.error) return res.status(400).json({ error: resolved.error });
    const bookedMealTypes = await findUnavailableMealTypes(
      parsed.value.date,
      parsed.value.hotelId,
      booking._id,
    );
    const conflicts = parsed.value.meals
      .filter((meal) => bookedMealTypes.includes(meal.type))
      .map((meal) => meal.type);
    if (conflicts.length) {
      return res.status(409).json({
        error: `These meal types are already booked for this hotel branch and date: ${conflicts.join(", ")}.`,
      });
    }
    const user = await User.findById(req.userId).select("name email").lean();
    if (!user) return res.status(401).json({ error: "Account not found. Please sign in again." });
    Object.assign(booking, resolved.value, {
      guestName: user.name || "",
      guestEmail: user.email || "",
      status: "pending",
    });
    await booking.save();
    await cancelOpenTasks(booking._id);
    return res.json({ booking: serializeBooking(booking) });
  } catch (error) {
    console.error("Booking update failed:", error);
    return res.status(500).json({ error: "Unable to update your booking and its kitchen tasks right now." });
  }
});

router.delete("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Choose a valid booking." });
  }
  try {
    const booking = await Booking.findOne({ _id: req.params.id, userId: req.userId });
    if (!booking) return res.status(404).json({ error: "Booking not found." });
    await cancelOpenTasks(booking._id);
    await booking.deleteOne();
    return res.json({ success: true });
  } catch (error) {
    console.error("Booking deletion failed:", error);
    return res.status(500).json({ error: "Unable to delete your booking right now." });
  }
});

module.exports = router;
