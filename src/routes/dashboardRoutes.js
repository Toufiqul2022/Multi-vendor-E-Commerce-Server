const express = require('express');
const router = express.Router();
const { 
    getSellerDashboardStats, 
    getBuyerDashboardStats 
} = require('../controllers/dashboardController');
const verifyToken = require('../middlewares/authMiddleware');
const verifyRole = require('../middlewares/roleMiddleware');

router.get('/seller', verifyToken, verifyRole('seller'), getSellerDashboardStats);
router.get('/buyer', verifyToken, verifyRole('buyer'), getBuyerDashboardStats);

module.exports = router;