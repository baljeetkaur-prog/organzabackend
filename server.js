require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const cloudinary = require("cloudinary").v2;
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const multer = require("multer");

// 🔹 Cloudinary Config
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// 🔹 Multer + Cloudinary Storage Setup
const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "grocery_app",
    allowed_formats: ["jpg", "png", "jpeg", "webp"],
  },
});

const upload = multer({ storage });

const app = express();

// middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(cors({
  origin: true,        
  credentials: true,   
}));
app.use(cookieParser());

// db connect
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected Successfully!"))
  .catch((e) => console.log("MongoDB Connection Error: ", e));

// user schema
const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  phone: String,
  password: String,
}, { timestamps: true });

const Users = mongoose.model("Users", userSchema);

// register
app.post("/api/register", async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;
    const existing = await Users.findOne({ email });
    if (existing) return res.status(400).json({ message: "User already exists!" });

    const hashed = await bcrypt.hash(password, 10);
    const user = new Users({ name, email, phone, password: hashed });
    await user.save();

    res.json({ message: "User registered successfully!" });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});

// login
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await Users.findOne({ email });
    if (!user) return res.status(400).json({ message: "User not found!" });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ message: "Invalid credentials!" });

    const token = jwt.sign(
      { id: user._id, email: user.email },
      process.env.JWT_SECRET || "secret123",
      { expiresIn: "7d" }
    );

    // 🟢 set token in cookie
    res.cookie("token", token, {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    // 🟢 MUST return token also
    res.json({
      success: true,
      message: "Login successful!",
      token, // ← THIS WAS MISSING
      user: {
        _id: user._id,   // ← Add ID here
        name: user.name,
        email: user.email,
        phone: user.phone
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});


// logout
app.post("/api/logout", (req, res) => {
  res.clearCookie("token");
  res.json({ message: "Logged out successfully!" });
});
app.post("/api/change-password", async (req, res) => {
  try {
    const { email, oldPassword, newPassword } = req.body;

    const user = await Users.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found!" });

    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch) return res.status(400).json({ message: "Old password is incorrect!" });

    const hashedNew = await bcrypt.hash(newPassword, 10);
    user.password = hashedNew;
    await user.save();

    res.json({ message: "Password changed successfully!" });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});
const categorySchema=new mongoose.Schema({name:{type:String,unique:true, required:true}, image:{type:String}}, {timestamps:true}); 
const Category=mongoose.model("Category", categorySchema); 
app.post("/api/categories", async (req, res) => {
  try {
    const data = req.body;

    // If array, insert many
    if (Array.isArray(data)) {
      const categories = await Category.insertMany(data);
      return res.json({ message: "Categories added successfully!", categories });
    }

    // If single object
    const { name, image } = data;
    if (!name) return res.status(400).json({ message: "Category name is required" });

    const existing = await Category.findOne({ name });
    if (existing) return res.status(400).json({ message: "Category already exists!" });

    const category = new Category({ name, image });
    await category.save();

    res.json({ message: "Category added successfully!", category });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.get("/api/categories", async (req, res) => {
  try {
    const categories = await Category.find().sort({ createdAt: 1 });
    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});
const subCategorySchema=new mongoose.Schema({name:{type:String, required:true}, image:{type:String}, category:{type:mongoose.Schema.Types.ObjectId, ref:"Category", required:true}}, {timestamps:true}); 
subCategorySchema.index({name:1, category: 1}, {unique:true}); 
const SubCategory = mongoose.model("SubCategory", subCategorySchema);
app.post("/api/subcategories", async (req, res) => {
  try {
    const data = req.body;

    if (Array.isArray(data)) {
      const subcategories = await SubCategory.insertMany(data);
      return res.json({ message: "Subcategories added successfully!", subcategories });
    }

    const { name, image, category } = data;
    if (!name || !category)
      return res.status(400).json({ message: "Name and category are required" });

    const existing = await SubCategory.findOne({ name, category });
    if (existing)
      return res
        .status(400)
        .json({ message: "Subcategory already exists in this category!" });

    const subcategory = new SubCategory({ name, image, category });
    await subcategory.save();

    res.json({ message: "Subcategory added successfully!", subcategory });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

app.get("/api/subcategories", async (req, res) => {
  try {
    const subcategories = await SubCategory.find().populate("category", "name");
    res.json(subcategories);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});
// product schema
const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    originalPrice: {
      type: Number,
      required: true,
    },
    discountedPrice: {
      type: Number,
      required: true,
    },
    starRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    review: {
      type: String,
      default: "",
    },
      reviews: [                                  // new detailed reviews
    {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "Users" },
      rating: Number,
      comment: String,
      createdAt: { type: Date, default: Date.now },
    },
  ],
    badge: {
      type: String, // e.g. "New", "Sale"
      default: "",
    },
    description: {
      type: String,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    specifications: {
      type: Map,
      of: String, // e.g. { brand: "Amul", size: "1L", type: "Toned Milk" }
      default: {},
    },
    image: {
      type: String, // main product image
      default: null,
    },
    relatedImages: {
      type: [String], // array of additional images
      default: [],
    },
    subcategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SubCategory",
      required: true,
    },
  },
  { timestamps: true }
);

const Product = mongoose.model("Product", productSchema);
app.post(
  "/api/products",
  upload.fields([
    { name: "image", maxCount: 1 },
    { name: "relatedImages", maxCount: 5 },
  ]),
  async (req, res) => {
    try {
      const {
        name,
        originalPrice,
        discountedPrice,
        starRating,
        review,
        badge,
        description,
        quantity,
        specifications,
        subcategory,
      } = req.body;

      // extract uploaded image URLs
      const image = req.files?.image?.[0]?.path || null;
      const relatedImages = req.files?.relatedImages?.map((file) => file.path) || [];

      // create product
      const product = new Product({
        name,
        originalPrice,
        discountedPrice,
        starRating,
        review,
        badge,
        description,
        quantity,
        specifications: specifications ? JSON.parse(specifications) : {},
        image,
        relatedImages,
        subcategory,
      });

      await product.save();

      res.json({ message: "Product added successfully!", product });
    } catch (error) {
      console.error("Error adding product:", error);
      res.status(500).json({ message: "Server error", error: error.message });
    }
  }
);
app.get("/api/products", async (req, res) => {
  try {
    const products = await Product.find()
      .populate({
        path: "subcategory",
        select: "name category",
        populate: { path: "category", select: "name" },
      })
      .sort({ createdAt: -1 });

    res.json(products);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});
app.get("/api/products/search", async (req, res) => {
  try {
    const { q } = req.query; // search query
    if (!q || q.trim() === "") return res.json([]);

    const regex = new RegExp(q, "i"); // case-insensitive partial match
    const products = await Product.find({ name: regex })
      .limit(10) // limit results for suggestions
      .select("name _id image discountedPrice"); // return only needed fields

    res.json(products);
  } catch (err) {
    console.error("Search error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});
// GET /api/products/:id
app.get("/api/products/:id", async (req, res) => {
  try {
    const product = await Product.findOne({ _id: req.params.id }).populate("subcategory");
    if (!product) return res.status(404).json({ message: "Product not found" });
    res.json(product);
  } catch (err) {
    console.error("Product fetch error:", err);
    res.status(500).json({ message: err.message });
  }
});

// POST /api/products/:id/review
app.post("/api/products/:id/review", async (req, res) => {
  try {
    const { rating, comment, userId, orderId } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ message: "Rating must be between 1 and 5" });
    }
    if (!comment?.trim()) {
      return res.status(400).json({ message: "Comment is required" });
    }

    // REMOVE the isValid check and use findOne with string directly
    const product = await Product.findOne({ _id: req.params.id });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    // Optional: add duplicate prevention
    // const hasReviewed = product.reviews.some(r => r.userId.toString() === userId);
    // if (hasReviewed) return res.status(400).json({ message: "You have already reviewed this product" });

    product.reviews.push({ 
      userId, 
      rating, 
      comment: comment.trim(),
      // orderId if you want to store it in review
    });

    const totalRating = product.reviews.reduce((acc, r) => acc + r.rating, 0);
    product.starRating = totalRating / product.reviews.length || 0; // avoid NaN if no reviews
    product.review = `${product.reviews.length} review${product.reviews.length !== 1 ? 's' : ''}`;

    await product.save();

    res.json({ message: "Review added successfully!", product });
  } catch (err) {
    console.error("Review submission error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

const cartSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "Users", required: true, unique: true },
    items: [
      {
        productId: { type: mongoose.Schema.Types.ObjectId, ref: "Products", required: true },
        name: String,
        image: String,
        price: Number,
        quantity: { type: Number, default: 1, min: 1 },
      },
    ],
  },
  { timestamps: true }
);

const Cart = mongoose.model("Cart", cartSchema);

// --- ADD ITEM TO CART ---
app.post("/api/cart/add", async (req, res) => {
  try {
    const { userId, product } = req.body;

    if (!userId) return res.status(401).json({ message: "Please login to add products to cart" });
    if (!mongoose.Types.ObjectId.isValid(userId)) return res.status(400).json({ message: "Invalid userId" });
    if (!product || !product.productId) return res.status(400).json({ message: "Invalid product" });

    let cart = await Cart.findOne({ userId });
    if (!cart) cart = new Cart({ userId, items: [] });

    const existing = cart.items.find(i => String(i.productId) === String(product.productId));
    if (existing) {
      existing.quantity += product.quantity || 1;
      if (existing.quantity < 1) existing.quantity = 1;
    } else {
      cart.items.push({ ...product, quantity: product.quantity || 1 });
    }

    await cart.save();
    res.json({ success: true, cart });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// --- GET USER CART ---
app.get("/api/cart/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return res.status(400).json({ message: "Invalid userId" });

    const cart = await Cart.findOne({ userId });
    res.json({ success: true, items: cart ? cart.items : [] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// --- REMOVE ITEM FROM CART ---
app.delete("/api/cart/item/:userId/:itemId", async (req, res) => {
  try {
    const { userId, itemId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(itemId))
      return res.status(400).json({ message: "Invalid id" });

    const cart = await Cart.findOne({ userId });
    if (!cart) return res.status(404).json({ message: "Cart not found" });

    cart.items = cart.items.filter(i => String(i._id) !== itemId);
    await cart.save();

    res.json({ success: true, cart });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// --- CLEAR CART ---
app.delete("/api/cart/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return res.status(400).json({ message: "Invalid userId" });

    await Cart.findOneAndDelete({ userId });
    res.json({ success: true, message: "Cart cleared" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

// --- UPDATE ITEM QUANTITY ---
app.put("/api/cart/update", async (req, res) => {
  try {
    const { userId, itemId, quantity } = req.body;

    if (!mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(itemId))
      return res.status(400).json({ message: "Invalid ID" });

    const cart = await Cart.findOne({ userId });
    if (!cart) return res.status(404).json({ message: "Cart not found" });

    const item = cart.items.id(itemId);
    if (!item) return res.status(404).json({ message: "Item not found" });

    item.quantity = Math.max(1, quantity); // quantity cannot be less than 1
    await cart.save();

    res.json({ success: true, cart });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});
const orderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "Users", required: true },
    items: [
      {
        productId: { type: mongoose.Schema.Types.ObjectId, ref: "Products" },
        name: String,
        image: String,
        price: Number,
        quantity: Number,
      },
    ],
    customer: {
      firstName: String,
      lastName: String,
      phone: String,
      email: String,
    },
    address: {
      street: String,
      city: String,
      state: String,
      pincode: String,
    },
    paymentMethod: { type: String, enum: ["cod", "card", "upi"], default: "cod" },
    total: Number,
    status: { type: String, default: "Confirmed" }, // pending, paid, shipped
  },
  { timestamps: true }
);

const Order = mongoose.model("Order", orderSchema);
app.post("/api/order", async (req, res) => {
  try {
    const { userId, items, customer, address, paymentMethod, total } = req.body;

    if (!userId || !items || items.length === 0)
      return res.status(400).json({ message: "Cart is empty or user not found" });

    // 1️⃣ Check stock for each product
    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) return res.status(404).json({ message: `Product ${item.name} not found` });
      if (product.quantity < item.quantity) {
        return res.status(400).json({
          message: `Insufficient stock for ${product.name}. Available: ${product.quantity}`,
        });
      }
    }

    // 2️⃣ Deduct quantity for each product
    for (const item of items) {
      await Product.findByIdAndUpdate(item.productId, { $inc: { quantity: -item.quantity } });
    }

    // 3️⃣ Create order
    const newOrder = new Order({
      userId,
      items,
      customer,
      address,
      paymentMethod,
      total,
      status: paymentMethod === "cod" ? "pending" : "paid",
    });

    await newOrder.save();

    // 4️⃣ Clear user's cart
    await Cart.findOneAndDelete({ userId });

    res.json({ success: true, message: "Order placed successfully", orderId: newOrder._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

app.get("/api/order/user/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    if (!userId) return res.status(400).json({ success: false, message: "User ID is required" });

    // Only fetch orders for THIS user
    const orders = await Order.find({ userId }).sort({ createdAt: -1 });

    res.json({ success: true, orders });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});
app.get("/api/order/:orderId", async (req, res) => {
  try {
    const { orderId } = req.params;
    if (!orderId) return res.status(400).json({ success: false, message: "Order ID is required" });

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });

    res.json({ success: true, order });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});
// Admin updates order status
app.put("/api/order/:orderId/status", async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body; // "pending", "paid", "shipped", "delivered"

    if (!["pending","paid","shipped","delivered","cancelled"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });

    order.status = status;
    await order.save();

    res.json({ success: true, order });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});
app.get("/api/order", async (req, res) => {
  try {
    const orders = await Order.find(); // fetch all orders
    res.json(orders);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});
const wishlistSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "Users", required: true, unique: true },

    items: [
      {
        productId: { type: String, required: true },
        name: String,
        image: String,
        price: Number,
        addedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);



const Wishlist = mongoose.model("Wishlist", wishlistSchema);
app.post("/api/wishlist/add", async (req, res) => {
  try {
    const { userId, product } = req.body;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (!product || !product.productId) {
      return res.status(400).json({ message: "Invalid product" });
    }

    const mongoUserId = new mongoose.Types.ObjectId(userId);

    let wishlist = await Wishlist.findOne({ userId: mongoUserId });
    if (!wishlist) {
      wishlist = new Wishlist({ userId: mongoUserId, items: [] });
    }

    const exists = wishlist.items.some(
      i => i.productId === String(product.productId)
    );

    if (exists) {
      return res.status(400).json({ message: "Product already in wishlist" });
    }

    wishlist.items.push({
      productId: String(product.productId),
      name: product.name,
      image: product.image,
      price: product.price,
    });

    await wishlist.save();
    res.json({ success: true, wishlist });
  } catch (err) {
    console.error("Add to wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});


app.get("/api/wishlist/:userId", async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const mongoUserId = new mongoose.Types.ObjectId(userId);
    const wishlist = await Wishlist.findOne({ userId: mongoUserId });

    res.json({ success: true, items: wishlist ? wishlist.items : [] });
  } catch (err) {
    console.error("Wishlist fetch error:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

app.delete("/api/wishlist/item/:userId/:itemId", async (req, res) => {
  try {
    const { userId, itemId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const wishlist = await Wishlist.findOne({ userId });
    if (!wishlist) return res.status(404).json({ message: "Wishlist not found" });

    wishlist.items = wishlist.items.filter(i => String(i._id) !== itemId);
    await wishlist.save();

    res.json({ success: true, wishlist });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

const orderHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Users",
      required: true,
    },

    items: [
      {
        productId: { type: String, required: true },
        name: String,
        image: String,
        price: Number,
        quantity: Number,
      },
    ],

    customer: {
      name: String,
      email: String,
      phone: String,
    },

    address: {
      line1: String,
      city: String,
      state: String,
      pincode: String,
    },

    paymentMethod: {
      type: String,
      enum: ["cod", "online"],
      required: true,
    },

    status: {
      type: String,
      enum: ["pending", "paid", "shipped", "delivered", "cancelled"],
      default: "pending",
    },

    total: {
      type: Number,
      required: true,
    },
  },
  { timestamps: true } // createdAt & updatedAt for Order History
);
// GET /api/users/:id
app.get("/api/users/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id))
      return res.status(400).json({ message: "Invalid user ID" });

    const user = await Users.findById(id).select("name email phone");
    if (!user) return res.status(404).json({ message: "User not found" });

    res.json(user); // returns { _id, name, email, phone }
  } catch (err) {
    console.error("Error fetching user:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});






const PORT = process.env.PORT || 9000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
