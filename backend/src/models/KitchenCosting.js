const mongoose = require("mongoose");

const ingredientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    quantity: { type: Number, required: true, min: 0.001, max: 1000000 },
    unit: { type: String, trim: true, maxlength: 20, default: "" },
    unitPrice: { type: Number, required: true, min: 0, max: 100000000 },
    total: { type: Number, required: true, min: 0, max: 100000000 },
  },
  { _id: true },
);

const kitchenCostingSchema = new mongoose.Schema(
  {
    hotelId: { type: mongoose.Schema.Types.ObjectId, ref: "Hotel", required: true, index: true },
    hotelName: { type: String, required: true, trim: true, maxlength: 100 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    guestName: { type: String, required: true, trim: true, maxlength: 100 },
    guestEmail: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true, index: true },
    bookingDate: { type: Date, required: true, index: true },
    guestCount: { type: Number, required: true, min: 1 },
    mealIndex: { type: Number, required: true, min: 0 },
    mealType: { type: String, required: true, trim: true, maxlength: 40 },
    mealName: { type: String, trim: true, maxlength: 100, default: "" },
    mealTime: { type: String, required: true, trim: true, maxlength: 20 },
    allocatedAmount: { type: Number, required: true, min: 0, max: 100000000 },
    ingredients: { type: [ingredientSchema], required: true, validate: [(items) => items.length > 0, "Add at least one ingredient."] },
    totalCost: { type: Number, required: true, min: 0, max: 100000000 },
    balance: { type: Number, required: true, min: -100000000, max: 100000000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

kitchenCostingSchema.index({ bookingId: 1, mealIndex: 1 }, { unique: true });

module.exports = mongoose.models.KitchenCosting || mongoose.model("KitchenCosting", kitchenCostingSchema);
