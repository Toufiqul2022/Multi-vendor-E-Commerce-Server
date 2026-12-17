const express = require("express");
const router = express.Router();
const {
  getUserProfile,
  updateUserProfile,
  changePassword,
} = require("../controllers/authController");
const verifyToken = require("../middlewares/authMiddleware");

router
  .route("/profile")
  .get(verifyToken, getUserProfile)
  .patch(verifyToken, updateUserProfile);

router.patch("/change-password", verifyToken, changePassword);

module.exports = router;
