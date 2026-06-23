const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const connectDB = require("./db");
const {
  Farmer,
  Crop,
  FarmingLog,
  MarketplaceListing,
  Order,
  SupplyChain
} = require("./models");

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "smart-farmer-super-secret-key-12345";

// Connect to MongoDB
connectDB();

app.use(cors());
app.use(express.json());

// Middleware for authentication
const authenticateJWT = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Access denied. No token provided." });
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const farmer = await Farmer.findById(decoded.id).select("-password");
    if (!farmer) {
      return res.status(404).json({ error: "Farmer not found." });
    }
    req.farmer = farmer;
    next();
  } catch (error) {
    res.status(400).json({ error: "Invalid token." });
  }
};

// ==================== AUTHENTICATION ROUTES ====================

// Register
app.post("/api/auth/register", async (req, res) => {
  try {
    const { farmer_name, phone, village, password } = req.body;
    if (!farmer_name || !phone || !village || !password) {
      return res.status(400).json({ error: "All fields are required" });
    }

    const existingPhone = await Farmer.findOne({ phone });
    if (existingPhone) {
      return res.status(400).json({ error: "Mobile number is already registered" });
    }

    const existingName = await Farmer.findOne({ farmer_name });
    if (existingName) {
      return res.status(400).json({ error: "Farmer name is already taken" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newFarmer = new Farmer({
      farmer_name,
      phone,
      village,
      password: hashedPassword
    });

    await newFarmer.save();
    res.status(201).json({ message: "Registration successful" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error during registration" });
  }
});

// Login
app.post("/api/auth/login", async (req, res) => {
  try {
    const { phone, password } = req.body;
    if (!phone || !password) {
      return res.status(400).json({ error: "Mobile number and password are required" });
    }

    // Try finding by phone or username
    const farmer = await Farmer.findOne({
      $or: [{ phone: phone }, { farmer_name: phone }]
    });

    if (!farmer) {
      return res.status(400).json({ error: "Invalid Mobile Number/Username or Password" });
    }

    const isMatch = await bcrypt.compare(password, farmer.password);
    if (!isMatch) {
      return res.status(400).json({ error: "Invalid Mobile Number/Username or Password" });
    }

    const token = jwt.sign({ id: farmer._id, name: farmer.farmer_name }, JWT_SECRET, {
      expiresIn: "7d"
    });

    res.json({
      token,
      farmer: {
        id: farmer._id,
        farmer_name: farmer.farmer_name,
        phone: farmer.phone,
        village: farmer.village
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error during login" });
  }
});

// Profile
app.get("/api/auth/profile", authenticateJWT, async (req, res) => {
  res.json(req.farmer);
});

app.put("/api/auth/profile", authenticateJWT, async (req, res) => {
  try {
    const { farmer_name, phone, village } = req.body;
    const farmer = await Farmer.findById(req.farmer._id);

    if (farmer_name) farmer.farmer_name = farmer_name;
    if (phone) {
      const existing = await Farmer.findOne({ phone, _id: { $ne: farmer._id } });
      if (existing) {
        return res.status(400).json({ error: "Phone number already in use" });
      }
      farmer.phone = phone;
    }
    if (village) farmer.village = village;

    await farmer.save();
    res.json({
      message: "Profile updated successfully",
      farmer: {
        id: farmer._id,
        farmer_name: farmer.farmer_name,
        phone: farmer.phone,
        village: farmer.village
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error during profile update" });
  }
});

// ==================== CROP MANAGEMENT ROUTES ====================

// Get all crops for a farmer
app.get("/api/crops", authenticateJWT, async (req, res) => {
  try {
    const crops = await Crop.find({ farmer: req.farmer._id });
    res.json(crops);
  } catch (err) {
    res.status(500).json({ error: "Server error fetching crops" });
  }
});

// Add new crop
app.post("/api/crops", authenticateJWT, async (req, res) => {
  try {
    const { crop_name, season, quantity } = req.body;
    if (!crop_name || !season) {
      return res.status(400).json({ error: "Crop name and season are required" });
    }

    const newCrop = new Crop({
      farmer: req.farmer._id,
      crop_name,
      season,
      quantity: Number(quantity) || 0
    });

    await newCrop.save();
    res.status(201).json(newCrop);
  } catch (err) {
    res.status(500).json({ error: "Server error creating crop" });
  }
});

// Update crop
app.put("/api/crops/:id", authenticateJWT, async (req, res) => {
  try {
    const { crop_name, season, quantity } = req.body;
    const crop = await Crop.findOneAndUpdate(
      { _id: req.params.id, farmer: req.farmer._id },
      { crop_name, season, quantity: Number(quantity) || 0 },
      { new: true }
    );
    if (!crop) return res.status(404).json({ error: "Crop not found" });
    res.json(crop);
  } catch (err) {
    res.status(500).json({ error: "Server error updating crop" });
  }
});

// Delete crop
app.delete("/api/crops/:id", authenticateJWT, async (req, res) => {
  try {
    const crop = await Crop.findOneAndDelete({ _id: req.params.id, farmer: req.farmer._id });
    if (!crop) return res.status(404).json({ error: "Crop not found" });
    res.json({ message: "Crop deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: "Server error deleting crop" });
  }
});

// ==================== FARMING LOG ROUTES ====================

// Get logs
app.get("/api/logs", authenticateJWT, async (req, res) => {
  try {
    const logs = await FarmingLog.find({ farmer: req.farmer._id }).populate("crop");
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: "Server error fetching logs" });
  }
});

// Create log
app.post("/api/logs", authenticateJWT, async (req, res) => {
  try {
    const { crop_id, activity, pesticide_name, estimated_yield, activity_date } = req.body;
    if (!crop_id || !activity) {
      return res.status(400).json({ error: "Crop and Activity are required" });
    }

    const crop = await Crop.findOne({ _id: crop_id, farmer: req.farmer._id });
    if (!crop) return res.status(404).json({ error: "Crop not found" });

    const newLog = new FarmingLog({
      farmer: req.farmer._id,
      crop: crop_id,
      activity,
      pesticide_name: pesticide_name || "",
      estimated_yield: Number(estimated_yield) || 0,
      activity_date: activity_date ? new Date(activity_date) : new Date()
    });

    await newLog.save();

    // If activity is "Harvesting", update crop quantity in stock
    if (activity === "Harvesting" && estimated_yield > 0) {
      crop.quantity += Number(estimated_yield);
      await crop.save();
    }

    res.status(201).json(newLog);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error creating log" });
  }
});

// Delete log
app.delete("/api/logs/:id", authenticateJWT, async (req, res) => {
  try {
    const log = await FarmingLog.findOneAndDelete({ _id: req.params.id, farmer: req.farmer._id });
    if (!log) return res.status(404).json({ error: "Log not found" });
    res.json({ message: "Log deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: "Server error deleting log" });
  }
});

// ==================== MARKETPLACE ROUTES ====================

// Get active listings across all farmers
app.get("/api/marketplace", authenticateJWT, async (req, res) => {
  try {
    const listings = await MarketplaceListing.find({ status: "Active" })
      .populate("farmer", "farmer_name phone village")
      .populate("crop");
    res.json(listings);
  } catch (err) {
    res.status(500).json({ error: "Server error fetching listings" });
  }
});

// Get farmer's own listings
app.get("/api/marketplace/my-listings", authenticateJWT, async (req, res) => {
  try {
    const listings = await MarketplaceListing.find({ farmer: req.farmer._id }).populate("crop");
    res.json(listings);
  } catch (err) {
    res.status(500).json({ error: "Server error fetching listings" });
  }
});

// List crop for sale
app.post("/api/marketplace/list", authenticateJWT, async (req, res) => {
  try {
    const { crop_id, quantity, price_per_unit } = req.body;
    if (!crop_id || !quantity || !price_per_unit) {
      return res.status(400).json({ error: "Crop, quantity and price are required" });
    }

    const crop = await Crop.findOne({ _id: crop_id, farmer: req.farmer._id });
    if (!crop) return res.status(404).json({ error: "Crop not found" });

    if (crop.quantity < Number(quantity)) {
      return res.status(400).json({ error: `Insufficient crop quantity. Available: ${crop.quantity} quintals` });
    }

    const newListing = new MarketplaceListing({
      farmer: req.farmer._id,
      crop: crop_id,
      quantity: Number(quantity),
      price_per_unit: Number(price_per_unit)
    });

    await newListing.save();

    // Deduct quantity from crop inventory
    crop.quantity -= Number(quantity);
    await crop.save();

    res.status(201).json(newListing);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error creating listing" });
  }
});

// Buy listing (creates Order and Supply Chain entry)
app.post("/api/marketplace/buy/:id", authenticateJWT, async (req, res) => {
  try {
    const { buyer_name, buyer_company, buyer_phone, quantity } = req.body;
    if (!buyer_name || !buyer_company || !buyer_phone || !quantity) {
      return res.status(400).json({ error: "All buyer details and quantity are required" });
    }

    const listing = await MarketplaceListing.findById(req.params.id)
      .populate("crop")
      .populate("farmer");

    if (!listing || listing.status !== "Active") {
      return res.status(404).json({ error: "Listing not found or inactive" });
    }

    const qtyToBuy = Number(quantity);
    if (listing.quantity < qtyToBuy) {
      return res.status(400).json({ error: `Not enough stock. Available: ${listing.quantity} quintals` });
    }

    const total_price = qtyToBuy * listing.price_per_unit;

    // Create Order
    const newOrder = new Order({
      crop: listing.crop._id,
      listing: listing._id,
      seller: listing.farmer._id,
      buyer_name,
      buyer_company,
      buyer_phone,
      quantity: qtyToBuy,
      total_price
    });
    await newOrder.save();

    // Create Supply Chain Tracker
    const supplyChain = new SupplyChain({
      order: newOrder._id,
      status: "Packed",
      location: listing.farmer.village || "Warehouse"
    });
    await supplyChain.save();

    // Deduct listing quantity
    listing.quantity -= qtyToBuy;
    if (listing.quantity <= 0) {
      listing.status = "Sold Out";
    }
    await listing.save();

    res.status(201).json({ message: "Purchase successful", order: newOrder, supply: supplyChain });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error processing purchase" });
  }
});

// ==================== SUPPLY CHAIN TRACKER ROUTES ====================

// Get all orders where current farmer is seller
app.get("/api/supply-chain/sales", authenticateJWT, async (req, res) => {
  try {
    const orders = await Order.find({ seller: req.farmer._id }).populate("crop");
    const orderIds = orders.map(o => o._id);
    const tracking = await SupplyChain.find({ order: { $in: orderIds } }).populate({
      path: "order",
      populate: { path: "crop" }
    });
    res.json(tracking);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error fetching sales tracking" });
  }
});

// Update tracking status
app.put("/api/supply-chain/:id", authenticateJWT, async (req, res) => {
  try {
    const { status, location } = req.body;
    if (!status || !location) {
      return res.status(400).json({ error: "Status and location are required" });
    }

    const tracking = await SupplyChain.findById(req.params.id);
    if (!tracking) {
      return res.status(404).json({ error: "Tracking record not found" });
    }

    tracking.status = status;
    tracking.location = location;
    tracking.update_date = new Date();
    await tracking.save();

    res.json(tracking);
  } catch (err) {
    res.status(500).json({ error: "Server error updating supply chain tracking" });
  }
});

// ==================== REVENUE & ANALYTICS ROUTES ====================

// Dashboard Summary Cards
app.get("/api/analytics/summary", authenticateJWT, async (req, res) => {
  try {
    // 1. Total crops types registered by this farmer
    const totalCropsCount = await Crop.countDocuments({ farmer: req.farmer._id });

    // 2. Active fields / crops in stock
    const crops = await Crop.find({ farmer: req.farmer._id });
    const totalStock = crops.reduce((acc, c) => acc + c.quantity, 0);

    // 3. Upcoming Harvests (logs with activity other than Harvesting in last 30 days)
    const upcomingCount = await FarmingLog.countDocuments({
      farmer: req.farmer._id,
      activity: { $ne: "Harvesting" }
    });

    // 4. Revenue generated (sum of all completed sales orders)
    const sales = await Order.find({ seller: req.farmer._id });
    const totalRevenue = sales.reduce((acc, s) => acc + s.total_price, 0);

    res.json({
      totalCrops: totalCropsCount,
      totalStock,
      upcomingHarvests: upcomingCount,
      totalRevenue
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error fetching summary data" });
  }
});

// Revenue Chart
app.get("/api/analytics/revenue-chart", authenticateJWT, async (req, res) => {
  try {
    const sales = await Order.find({ seller: req.farmer._id }).sort({ order_date: 1 });
    
    // Group sales by month
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthlyData = {};

    // Seed data with 0
    months.forEach(m => {
      monthlyData[m] = 0;
    });

    sales.forEach(sale => {
      const date = new Date(sale.order_date);
      const monthName = months[date.getMonth()];
      monthlyData[monthName] += sale.total_price;
    });

    const chartData = months.map(m => ({
      month: m,
      revenue: monthlyData[m]
    }));

    res.json(chartData);
  } catch (err) {
    res.status(500).json({ error: "Server error fetching revenue chart data" });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});