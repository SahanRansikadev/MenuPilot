const express = require("express");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const KitchenTask = require("../models/KitchenTask");
const requireAuth = require("../middleware/require-auth");
const requireRole = require("../middleware/require-role");

const router = express.Router();
const nextStatuses = {
  sent: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: [],
  cancelled: [],
};

router.use(requireAuth, requireRole("kitchenTeam"));

function serializeTask(task) {
  const booking = task.bookingId && task.bookingId.date ? task.bookingId : null;
  return {
    id: task._id.toString(),
    booking: booking
      ? {
          id: booking._id.toString(),
          date: new Date(booking.date).toISOString().slice(0, 10),
          guestCount: booking.guestCount,
        }
      : { id: task.bookingId.toString(), date: "", guestCount: 0 },
    hotelName: task.hotelName,
    recipeName: task.recipeName,
    mealType: task.mealType,
    description: task.description || "",
    ingredients: task.ingredients || [],
    supplies: (task.supplies || []).map((supply) => ({
      id: supply._id.toString(),
      name: supply.name,
      quantity: supply.quantity,
      unit: supply.unit,
      received: Boolean(supply.received),
      actualQuantity: supply.actualQuantity ?? null,
      actualPrice: supply.actualPrice ?? null,
    })),
    foods: task.foods || [],
    drinks: task.drinks || [],
    desserts: task.desserts || [],
    guestIngredients: task.guestIngredients || [],
    isVegetarian: Boolean(task.isVegetarian),
    hasAllergies: Boolean(task.hasAllergies),
    allergyCount: task.allergyCount || 0,
    costingStatus: task.costingStatus || "not_submitted",
    actualTotalPrice: task.actualTotalPrice,
    mealIndex: task.mealIndex,
    instructions: task.instructions,
    notes: task.notes || "",
    kitchenNotes: task.kitchenNotes || "",
    status: task.status,
    createdAt: task.createdAt,
  };
}

router.get("/tasks", async (req, res) => {
  try {
    const tasks = await KitchenTask.find({ assignedTo: req.userId })
      .populate({ path: "bookingId", select: "date guestCount hotelName" })
      .sort({ createdAt: -1 })
      .limit(300)
      .lean();
    return res.json({ tasks: tasks.map(serializeTask) });
  } catch (error) {
    console.error("Kitchen task lookup failed:", error);
    return res.status(500).json({ error: "Unable to load your kitchen tasks right now." });
  }
});

router.get("/calendar", async (_req, res) => {
  try {
    const bookings = await Booking.find({ status: { $ne: "cancelled" } })
      .select("date guestCount hotelName hotelLocation hotelId meals.type meals.name meals.time")
      .populate({ path: "hotelId", select: "name location" })
      .sort({ date: 1 })
      .limit(1000)
      .lean();
    return res.json({
      bookings: bookings.map((booking) => {
        const hotel = booking.hotelId && booking.hotelId.name ? booking.hotelId : null;
        return {
          id: booking._id.toString(),
          date: new Date(booking.date).toISOString().slice(0, 10),
          hotel: {
            name: hotel ? hotel.name : booking.hotelName || "—",
            location: hotel ? hotel.location : booking.hotelLocation || "",
          },
          guestCount: booking.guestCount,
          meals: (booking.meals || []).map((meal) => ({
            type: meal.type,
            name: meal.name || "",
            time: meal.time,
          })),
        };
      }),
    });
  } catch (error) {
    console.error("Kitchen booking calendar lookup failed:", error);
    return res.status(500).json({ error: "Unable to load the booking calendar right now." });
  }
});

router.patch("/tasks/:id/status", async (req, res) => {
  const { status } = req.body || {};
  if (!mongoose.isValidObjectId(req.params.id) || !Object.values(nextStatuses).flat().includes(status)) {
    return res.status(400).json({ error: "Choose a valid task status." });
  }

  try {
    const task = await KitchenTask.findOne({ _id: req.params.id, assignedTo: req.userId });
    if (!task) return res.status(404).json({ error: "Kitchen task not found." });
    if (!nextStatuses[task.status]?.includes(status)) {
      return res.status(409).json({ error: `A task in ${task.status} status cannot move to ${status}.` });
    }
    if (
      status === "ready" &&
      task.mealIndex !== null &&
      task.mealIndex !== undefined &&
      !["submitted", "confirmed"].includes(task.costingStatus)
    ) {
      return res.status(409).json({ error: "Submit the supply checklist and actual total before marking this meal ready." });
    }

    task.status = status;
    await task.save();
    return res.json({ task: { id: task._id.toString(), status: task.status } });
  } catch (error) {
    console.error("Kitchen task update failed:", error);
    return res.status(500).json({ error: "Unable to update this kitchen task right now." });
  }
});

router.patch("/tasks/:id/supply", async (req, res) => {
  const { supplies, actualTotalPrice, kitchenNotes } = req.body || {};
  if (
    !mongoose.isValidObjectId(req.params.id) ||
    !Array.isArray(supplies) ||
    !Number.isFinite(actualTotalPrice) ||
    actualTotalPrice < 0 ||
    actualTotalPrice > 100000000 ||
    (kitchenNotes !== undefined && (typeof kitchenNotes !== "string" || kitchenNotes.length > 1000))
  ) {
    return res.status(400).json({ error: "Provide a valid supply checklist and actual total." });
  }
  const receivedById = new Map();
  for (const item of supplies) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !mongoose.isValidObjectId(item.id) ||
      typeof item.received !== "boolean" ||
      (item.actualQuantity !== null && item.actualQuantity !== undefined &&
        (!Number.isFinite(item.actualQuantity) || item.actualQuantity <= 0 || item.actualQuantity > 1000000)) ||
      (item.actualPrice !== null && item.actualPrice !== undefined &&
        (!Number.isFinite(item.actualPrice) || item.actualPrice < 0 || item.actualPrice > 100000000))
    ) {
      return res.status(400).json({ error: "Mark each requested ingredient as received or missing." });
    }
    if (receivedById.has(item.id)) return res.status(400).json({ error: "The supply checklist contains duplicate items." });
    receivedById.set(item.id, item);
  }

  try {
    const task = await KitchenTask.findOne({ _id: req.params.id, assignedTo: req.userId });
    if (!task) return res.status(404).json({ error: "Kitchen task not found." });
    if (task.status === "cancelled" || task.status === "ready") {
      return res.status(409).json({ error: "This kitchen task can no longer be updated." });
    }
    if (task.costingStatus === "confirmed") {
      return res.status(409).json({ error: "The admin has already confirmed this kitchen cost." });
    }
    if (receivedById.size !== task.supplies.length || task.supplies.some((item) => !receivedById.has(item._id.toString()))) {
      return res.status(400).json({ error: "The checklist must include every requested ingredient exactly once." });
    }
    task.supplies.forEach((item) => {
      const submittedItem = receivedById.get(item._id.toString());
      item.received = submittedItem.received;
      item.actualQuantity = submittedItem.received ? submittedItem.actualQuantity ?? null : null;
      item.actualPrice = submittedItem.received ? submittedItem.actualPrice ?? null : null;
    });
    task.actualTotalPrice = actualTotalPrice;
    if (kitchenNotes !== undefined) task.kitchenNotes = kitchenNotes.trim();
    task.costingStatus = "submitted";
    await task.save();
    return res.json({
      task: {
        id: task._id.toString(),
        costingStatus: task.costingStatus,
        actualTotalPrice: task.actualTotalPrice,
        kitchenNotes: task.kitchenNotes || "",
      },
    });
  } catch (error) {
    console.error("Kitchen supply update failed:", error);
    return res.status(500).json({ error: "Unable to submit this supply checklist right now." });
  }
});

router.delete("/tasks/:id/supply", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Choose a valid kitchen task." });
  }
  try {
    const task = await KitchenTask.findOne({ _id: req.params.id, assignedTo: req.userId });
    if (!task) return res.status(404).json({ error: "Kitchen task not found." });
    if (task.status === "ready" || task.status === "cancelled" || task.costingStatus === "confirmed") {
      return res.status(409).json({ error: "The submitted costing for this task can no longer be deleted." });
    }
    if (task.costingStatus !== "submitted") {
      return res.status(409).json({ error: "There is no submitted costing to delete." });
    }
    task.supplies.forEach((supply) => {
      supply.received = false;
      supply.actualQuantity = null;
      supply.actualPrice = null;
    });
    task.actualTotalPrice = null;
    task.kitchenNotes = "";
    task.costingStatus = "not_submitted";
    await task.save();
    return res.json({ message: "Submitted kitchen costing deleted." });
  } catch (error) {
    console.error("Kitchen costing deletion failed:", error);
    return res.status(500).json({ error: "Unable to delete this submitted costing right now." });
  }
});

module.exports = router;
