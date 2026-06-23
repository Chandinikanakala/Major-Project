const mongoose = require("mongoose");

// Farmer Schema
const FarmerSchema = new mongoose.Schema({
  farmer_name: { type: String, required: true, unique: true },
  phone: { type: String, required: true, unique: true },
  village: { type: String, required: true },
  password: { type: String, required: true },
}, { timestamps: true });

// Crop Schema
const CropSchema = new mongoose.Schema({
  farmer: { type: mongoose.Schema.Types.ObjectId, ref: "Farmer", required: true },
  crop_name: { type: String, required: true },
  season: { type: String, required: true },
  quantity: { type: Number, default: 0 }, // in quintals
}, { timestamps: true });

// Farming Log Schema
const FarmingLogSchema = new mongoose.Schema({
  farmer: { type: mongoose.Schema.Types.ObjectId, ref: "Farmer", required: true },
  crop: { type: mongoose.Schema.Types.ObjectId, ref: "Crop", required: true },
  activity: { type: String, required: true }, // e.g. Seed Sowing, Fertilizer, Pest Control, Harvesting, Irrigation
  pesticide_name: { type: String, default: "" }, // Pesticide usage tracking
  estimated_yield: { type: Number, default: 0 }, // Estimated harvest yields
  activity_date: { type: Date, default: Date.now }
}, { timestamps: true });

// Marketplace Listing Schema
const MarketplaceListingSchema = new mongoose.Schema({
  farmer: { type: mongoose.Schema.Types.ObjectId, ref: "Farmer", required: true },
  crop: { type: mongoose.Schema.Types.ObjectId, ref: "Crop", required: true },
  price_per_unit: { type: Number, required: true }, // in Rs. per quintal
  quantity: { type: Number, required: true },
  status: { type: String, default: "Active", enum: ["Active", "Sold Out", "Cancelled"] }
}, { timestamps: true });

// Order Schema (Transactions)
const OrderSchema = new mongoose.Schema({
  crop: { type: mongoose.Schema.Types.ObjectId, ref: "Crop", required: true },
  listing: { type: mongoose.Schema.Types.ObjectId, ref: "MarketplaceListing", required: true },
  seller: { type: mongoose.Schema.Types.ObjectId, ref: "Farmer", required: true },
  buyer_name: { type: String, required: true },
  buyer_company: { type: String, required: true },
  buyer_phone: { type: String, required: true },
  quantity: { type: Number, required: true },
  total_price: { type: Number, required: true },
  order_date: { type: Date, default: Date.now }
}, { timestamps: true });

// Supply Chain Schema
const SupplyChainSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
  status: { type: String, default: "Packed", enum: ["Packed", "In Transit", "Delivered"] },
  location: { type: String, required: true },
  update_date: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = {
  Farmer: mongoose.model("Farmer", FarmerSchema),
  Crop: mongoose.model("Crop", CropSchema),
  FarmingLog: mongoose.model("FarmingLog", FarmingLogSchema),
  MarketplaceListing: mongoose.model("MarketplaceListing", MarketplaceListingSchema),
  Order: mongoose.model("Order", OrderSchema),
  SupplyChain: mongoose.model("SupplyChain", SupplyChainSchema)
};
