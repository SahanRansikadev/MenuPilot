const express = require("express");
const ChatMessage = require("../models/ChatMessage");
const User = require("../models/User");
const requireAuth = require("../middleware/require-auth");
const requireRole = require("../middleware/require-role");

const router = express.Router();

router.use(requireAuth, requireRole("admin", "kitchenTeam"));

function serializeMessage(message) {
  return {
    id: message._id.toString(),
    senderId: message.senderId.toString(),
    senderName: message.senderName,
    senderRole: message.senderRole,
    text: message.text,
    createdAt: message.createdAt,
  };
}

router.get("/messages", async (_req, res) => {
  try {
    const messages = await ChatMessage.find({})
      .sort({ createdAt: -1, _id: -1 })
      .limit(100)
      .lean();
    return res.json({ messages: messages.reverse().map(serializeMessage) });
  } catch (error) {
    console.error("Chat message lookup failed:", error);
    return res.status(500).json({ error: "Unable to load team messages right now." });
  }
});

router.post("/messages", async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text || text.length > 2000) {
    return res.status(400).json({ error: "Enter a message of up to 2000 characters." });
  }

  try {
    const sender = await User.findById(req.userId).select("name").lean();
    if (!sender) return res.status(404).json({ error: "Your account could not be found." });

    const message = await ChatMessage.create({
      senderId: req.userId,
      senderName: sender.name,
      senderRole: req.userRole,
      text,
    });
    return res.status(201).json({ message: serializeMessage(message) });
  } catch (error) {
    console.error("Chat message creation failed:", error);
    return res.status(500).json({ error: "Unable to send your message right now." });
  }
});

module.exports = router;
