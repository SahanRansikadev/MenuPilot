const express = require("express");
const Drink = require("../models/Drink");
const requireAuth = require("../middleware/require-auth");
const requireRole = require("../middleware/require-role");

const router = express.Router();
router.use(requireAuth, requireRole("guest"));

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeDrink(drink) {
  return { id: drink._id.toString(), name: drink.name };
}

router.get("/", async (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";

  try {
    const filter = search ? { name: new RegExp(escapeRegex(search), "i") } : {};
    const drinks = await Drink.find(filter).select("name").sort({ name: 1 }).limit(12).lean();
    return res.json({ drinks: drinks.map(serializeDrink) });
  } catch (error) {
    console.error("Drink search failed:", error);
    return res.status(500).json({ error: "Unable to search drinks right now." });
  }
});

router.post("/", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 100) {
    return res.status(400).json({ error: "Drink names must be between 1 and 100 characters." });
  }

  const normalizedName = name.toLocaleLowerCase("en");
  try {
    const existing = await Drink.findOne({ normalizedName }).lean();
    if (existing) return res.json({ drink: serializeDrink(existing) });

    const drink = await Drink.create({ name, normalizedName, createdBy: req.userId });
    return res.status(201).json({ drink: serializeDrink(drink) });
  } catch (error) {
    if (error && error.code === 11000) {
      try {
        const existing = await Drink.findOne({ normalizedName }).lean();
        if (existing) return res.json({ drink: serializeDrink(existing) });
      } catch (lookupError) {
        console.error("Duplicate drink lookup failed:", lookupError);
        return res.status(500).json({ error: "Unable to add this drink right now." });
      }
    }

    console.error("Drink creation failed:", error);
    return res.status(500).json({ error: "Unable to add this drink right now." });
  }
});

module.exports = router;
