const mongoose = require("mongoose");

const drinkSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    normalizedName: { type: String, required: true, unique: true, maxlength: 100 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

drinkSchema.index({ name: 1 });

module.exports = mongoose.models.Drink || mongoose.model("Drink", drinkSchema);
