const mongoose = require("mongoose");
const Category = require("../models/Category");
const Product = require("../models/Product");

// Helper function to generate URL slug
const createSlug = (text) => {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

// 1. Add Category (Seller / Admin)
const addCategory = async (req, res, next) => {
  try {
    const { name, description } = req.body || {};

    if (!name || typeof name !== "string" || !name.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Category name is required" });
    }

    const trimmedName = name.trim();
    const slug = createSlug(trimmedName);

    if (!slug) {
      return res.status(400).json({
        success: false,
        message: "Category name must contain valid alphanumeric characters",
      });
    }

    // Check if category already exists (by slug or case-insensitive name)
    const categoryExists = await Category.findOne({
      $or: [
        { slug },
        { name: { $regex: new RegExp(`^${trimmedName}$`, "i") } },
      ],
    });

    if (categoryExists) {
      return res
        .status(400)
        .json({ success: false, message: "Category already exists" });
    }

    const category = await Category.create({
      name: trimmedName,
      slug,
      description: description ? description.trim() : "",
    });

    res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

// 2. Get All Categories (Public)
const getAllCategories = async (req, res, next) => {
  try {
    const categories = await Category.find({}).sort({ name: 1 });
    res.status(200).json({
      success: true,
      count: categories.length,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};

// 3. Get Single Category (Public)
const getCategoryById = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid category ID format" });
    }

    const category = await Category.findById(req.params.id);
    if (!category) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }
    res.status(200).json({ success: true, data: category });
  } catch (error) {
    next(error);
  }
};

// 4. Update Category (Seller / Admin)
const updateCategory = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid category ID format" });
    }

    const { name, description } = req.body || {};
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }

    if (name) {
      const trimmedName = name.trim();
      if (!trimmedName) {
        return res
          .status(400)
          .json({ success: false, message: "Category name cannot be empty" });
      }

      const slug = createSlug(trimmedName);
      if (!slug) {
        return res.status(400).json({
          success: false,
          message: "Category name must contain valid alphanumeric characters",
        });
      }

      // Check for duplicate slug on other categories
      const duplicate = await Category.findOne({
        slug,
        _id: { $ne: category._id },
      });
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: "Another category with this name already exists",
        });
      }

      category.name = trimmedName;
      category.slug = slug;
    }

    if (description !== undefined) {
      category.description = typeof description === "string" ? description.trim() : "";
    }

    const updatedCategory = await category.save();

    res.status(200).json({
      success: true,
      message: "Category updated successfully",
      data: updatedCategory,
    });
  } catch (error) {
    next(error);
  }
};

// 5. Delete Category (Seller / Admin)
const deleteCategory = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid category ID format" });
    }

    const category = await Category.findById(req.params.id);
    if (!category) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }

    // Safety check: Prevent deleting categories that have products assigned
    const productsCount = await Product.countDocuments({ category: category._id });
    if (productsCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete category. It is currently linked to ${productsCount} product(s). Please reassign or delete those products first.`,
      });
    }

    await category.deleteOne();
    res
      .status(200)
      .json({ success: true, message: "Category deleted successfully" });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  addCategory,
  getAllCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
};
