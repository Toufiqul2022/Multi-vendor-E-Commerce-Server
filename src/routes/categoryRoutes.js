const express = require("express");
const router = express.Router();
const {
  addCategory,
  getAllCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
} = require("../controllers/categoryController");
const verifyToken = require("../middlewares/authMiddleware");
const verifyRole = require("../middlewares/roleMiddleware");

router
  .route("/")
  .get(getAllCategories)
  .post(verifyToken, verifyRole("seller"), addCategory);

router
  .route("/:id")
  .get(getCategoryById)
  .patch(verifyToken, verifyRole("seller"), updateCategory)
  .delete(verifyToken, verifyRole("seller"), deleteCategory);

module.exports = router;
