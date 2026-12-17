const mongoose = require("mongoose");
const Product = require("../models/Product");
const Category = require("../models/Category");
const Cart = require("../models/Cart");

// 1. Add Product (Seller Only)
const addProduct = async (req, res, next) => {
  try {
    const { name, description, price, image, category, stock } = req.body || {};

    if (
      !name ||
      !description ||
      price === undefined ||
      !image ||
      !category ||
      stock === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields (name, description, price, image, category, stock)",
      });
    }

    const trimmedName = typeof name === "string" ? name.trim() : "";
    const trimmedDesc = typeof description === "string" ? description.trim() : "";
    const trimmedImage = typeof image === "string" ? image.trim() : "";

    if (!trimmedName || !trimmedDesc || !trimmedImage) {
      return res.status(400).json({
        success: false,
        message: "Name, description, and image cannot be empty",
      });
    }

    const numPrice = Number(price);
    if (isNaN(numPrice) || numPrice < 0) {
      return res.status(400).json({
        success: false,
        message: "Price must be a valid number greater than or equal to 0",
      });
    }

    const numStock = parseInt(stock, 10);
    if (isNaN(numStock) || numStock < 0) {
      return res.status(400).json({
        success: false,
        message: "Stock must be a valid integer greater than or equal to 0",
      });
    }

    // Category validation
    if (!mongoose.Types.ObjectId.isValid(category)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID format",
      });
    }

    const categoryExists = await Category.findById(category);
    if (!categoryExists) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    const product = await Product.create({
      name: trimmedName,
      description: trimmedDesc,
      price: numPrice,
      image: trimmedImage,
      category,
      stock: numStock,
      seller: req.user._id,
    });

    const populatedProduct = await Product.findById(product._id)
      .populate("category", "name slug")
      .populate("seller", "name email");

    res.status(201).json({
      success: true,
      message: "Product added successfully",
      data: populatedProduct,
    });
  } catch (error) {
    next(error);
  }
};

// 2. Get All Products (Public - Search, Category Filter, Price Range, Sorting, Pagination)
const getAllProducts = async (req, res, next) => {
  try {
    const {
      keyword,
      category,
      minPrice,
      maxPrice,
      sort,
      page = 1,
      limit = 10,
    } = req.query;

    const query = {};

    // Safe regex search for keyword (search in name or description)
    if (keyword && typeof keyword === "string" && keyword.trim()) {
      const escapedKeyword = keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { name: { $regex: escapedKeyword, $options: "i" } },
        { description: { $regex: escapedKeyword, $options: "i" } },
      ];
    }

    // Category filter: support either Category ObjectId or slug
    if (category && typeof category === "string" && category.trim()) {
      const catTrimmed = category.trim();
      if (mongoose.Types.ObjectId.isValid(catTrimmed)) {
        query.category = catTrimmed;
      } else {
        const foundCategory = await Category.findOne({ slug: catTrimmed.toLowerCase() });
        if (foundCategory) {
          query.category = foundCategory._id;
        } else {
          query.category = new mongoose.Types.ObjectId(); // Non-matching ID to return 0 results cleanly
        }
      }
    }

    // Price range filter
    const parsedMinPrice = minPrice !== undefined ? Number(minPrice) : null;
    const parsedMaxPrice = maxPrice !== undefined ? Number(maxPrice) : null;

    if (
      (parsedMinPrice !== null && !isNaN(parsedMinPrice)) ||
      (parsedMaxPrice !== null && !isNaN(parsedMaxPrice))
    ) {
      query.price = {};
      if (parsedMinPrice !== null && !isNaN(parsedMinPrice) && parsedMinPrice >= 0) {
        query.price.$gte = parsedMinPrice;
      }
      if (parsedMaxPrice !== null && !isNaN(parsedMaxPrice) && parsedMaxPrice >= 0) {
        query.price.$lte = parsedMaxPrice;
      }
    }

    // Sorting
    let sortOption = "-createdAt";
    const allowedSorts = [
      "price",
      "-price",
      "createdAt",
      "-createdAt",
      "name",
      "-name",
      "stock",
      "-stock",
    ];
    if (sort && allowedSorts.includes(sort)) {
      sortOption = sort;
    }

    // Pagination
    const pageNumber = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const skip = (pageNumber - 1) * pageSize;

    const totalProducts = await Product.countDocuments(query);

    const products = await Product.find(query)
      .populate("category", "name slug")
      .populate("seller", "name email")
      .sort(sortOption)
      .skip(skip)
      .limit(pageSize);

    res.status(200).json({
      success: true,
      count: products.length,
      total: totalProducts,
      totalPages: Math.ceil(totalProducts / pageSize) || 1,
      currentPage: pageNumber,
      data: products,
    });
  } catch (error) {
    next(error);
  }
};

// 3. Get Single Product (Public)
const getProductById = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID format",
      });
    }

    const product = await Product.findById(req.params.id)
      .populate("category", "name slug")
      .populate("seller", "name email");

    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }

    res.status(200).json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
};

// 4. Get My Products (Seller Only)
const getMyProducts = async (req, res, next) => {
  try {
    const products = await Product.find({ seller: req.user._id })
      .populate("category", "name slug")
      .sort("-createdAt");

    res.status(200).json({
      success: true,
      count: products.length,
      data: products,
    });
  } catch (error) {
    next(error);
  }
};

// 5. Update Product (Seller / Owner Only)
const updateProduct = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID format",
      });
    }

    const product = await Product.findById(req.params.id);

    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }

    // Verify product ownership (allow admin override if applicable)
    if (
      product.seller.toString() !== req.user._id.toString() &&
      req.user.role !== "admin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this product",
      });
    }

    const { name, description, price, image, category, stock } = req.body || {};

    if (name !== undefined) {
      const trimmed = typeof name === "string" ? name.trim() : "";
      if (!trimmed) {
        return res.status(400).json({ success: false, message: "Product name cannot be empty" });
      }
      product.name = trimmed;
    }

    if (description !== undefined) {
      const trimmed = typeof description === "string" ? description.trim() : "";
      if (!trimmed) {
        return res.status(400).json({ success: false, message: "Description cannot be empty" });
      }
      product.description = trimmed;
    }

    if (image !== undefined) {
      const trimmed = typeof image === "string" ? image.trim() : "";
      if (!trimmed) {
        return res.status(400).json({ success: false, message: "Product image URL cannot be empty" });
      }
      product.image = trimmed;
    }

    if (price !== undefined) {
      const numPrice = Number(price);
      if (isNaN(numPrice) || numPrice < 0) {
        return res.status(400).json({
          success: false,
          message: "Price must be a valid number greater than or equal to 0",
        });
      }
      product.price = numPrice;
    }

    if (stock !== undefined) {
      const numStock = parseInt(stock, 10);
      if (isNaN(numStock) || numStock < 0) {
        return res.status(400).json({
          success: false,
          message: "Stock must be a valid integer greater than or equal to 0",
        });
      }
      product.stock = numStock;
    }

    if (category !== undefined) {
      if (!mongoose.Types.ObjectId.isValid(category)) {
        return res.status(400).json({
          success: false,
          message: "Invalid category ID format",
        });
      }
      const categoryExists = await Category.findById(category);
      if (!categoryExists) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }
      product.category = category;
    }

    await product.save();

    const updatedProduct = await Product.findById(product._id)
      .populate("category", "name slug")
      .populate("seller", "name email");

    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: updatedProduct,
    });
  } catch (error) {
    next(error);
  }
};

// 6. Delete Product (Seller / Owner Only)
const deleteProduct = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID format",
      });
    }

    const product = await Product.findById(req.params.id);

    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }

    // Verify product ownership (allow admin override)
    if (
      product.seller.toString() !== req.user._id.toString() &&
      req.user.role !== "admin"
    ) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to delete this product",
      });
    }

    await product.deleteOne();

    // Clean up: remove deleted product from active user carts
    await Cart.updateMany({}, { $pull: { items: { product: product._id } } });

    res
      .status(200)
      .json({ success: true, message: "Product deleted successfully" });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  addProduct,
  getAllProducts,
  getProductById,
  getMyProducts,
  updateProduct,
  deleteProduct,
};
