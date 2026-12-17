const express = require("express");
const router = express.Router();
const {
  addProduct,
  getAllProducts,
  getProductById,
  getMyProducts,
  updateProduct,
  deleteProduct,
} = require("../controllers/productController");
const verifyToken = require("../middlewares/authMiddleware");
const verifyRole = require("../middlewares/roleMiddleware");

router
  .route("/")
  .get(getAllProducts)
  .post(verifyToken, verifyRole("seller"), addProduct);

router.get("/my-products", verifyToken, verifyRole("seller"), getMyProducts);

router
  .route("/:id")
  .get(getProductById)
  .patch(verifyToken, verifyRole("seller"), updateProduct)
  .delete(verifyToken, verifyRole("seller"), deleteProduct);

module.exports = router;
