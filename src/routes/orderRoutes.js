const express = require('express');
const router = express.Router();
const {
    placeOrder,
    getMyOrders,
    getOrderById,
    getAllOrdersForSeller,
    updateOrderStatus,
    cancelOrder
} = require('../controllers/orderController');
const verifyToken = require('../middlewares/authMiddleware');
const verifyRole = require('../middlewares/roleMiddleware');

// Buyer Routes
router.post('/', verifyToken, verifyRole('buyer'), placeOrder);
router.get('/my-orders', verifyToken, verifyRole('buyer'), getMyOrders);
router.patch('/:id/cancel', verifyToken, verifyRole('buyer'), cancelOrder);

// Seller / Admin Routes
router.get('/', verifyToken, verifyRole('seller'), getAllOrdersForSeller);
router.patch('/:id/status', verifyToken, verifyRole('seller'), updateOrderStatus);

// Shared Route (Buyer or Seller)
router.get('/:id', verifyToken, getOrderById);

module.exports = router;