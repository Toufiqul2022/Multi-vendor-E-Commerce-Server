const express = require('express');
const router = express.Router();
const {
    addToCart,
    getMyCart,
    updateCartQuantity,
    removeCartItem,
    clearCart
} = require('../controllers/cartController');
const verifyToken = require('../middlewares/authMiddleware');
const verifyRole = require('../middlewares/roleMiddleware');

// সব কার্ট রুট শুধু Buyer রা এক্সেস করতে পারবে
router.use(verifyToken, verifyRole('buyer'));

router.route('/')
    .get(getMyCart)
    .post(addToCart)
    .delete(clearCart);

router.route('/:productId')
    .patch(updateCartQuantity)
    .delete(removeCartItem);

module.exports = router;