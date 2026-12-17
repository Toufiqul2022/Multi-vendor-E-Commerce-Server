const mongoose = require('mongoose');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { createSplitOrdersFromCart, restoreOrderItemsStock } = require('../utils/splitCartOrders');

const VALID_ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
const VALID_PAYMENT_STATUSES = ['Pending', 'Paid', 'Failed', 'Cancelled'];
const VALID_PAYMENT_METHODS = ['CashOnDelivery', 'OnlinePayment', 'SSLCommerz'];

const ORDER_POPULATE = [
    { path: 'buyer', select: 'name email' },
    { path: 'seller', select: 'name email' },
    { path: 'parentOrder', select: '_id totalAmount paymentMethod paymentStatus transactionId createdAt' },
    {
        path: 'items.product',
        select: 'name price image seller',
        populate: { path: 'seller', select: 'name' },
    },
];

async function isSellerAuthorizedForOrder(order, sellerId) {
    if (order.seller) {
        return order.seller.toString() === sellerId.toString();
    }
    // Legacy fallback for orders created before seller field existed
    const sellerProducts = await Product.find({ seller: sellerId }).select('_id');
    const sellerProductIds = sellerProducts.map((p) => p._id.toString());
    return order.items.some(
        (item) => item.product && sellerProductIds.includes((item.product._id || item.product).toString())
    );
}

// 1. Place Order (Buyer Only) - Splits cart into 1 ParentOrder + 1 Sub-Order per seller
const placeOrder = async (req, res, next) => {
    try {
        const { shippingAddress, paymentMethod } = req.body || {};
        const buyerId = req.user._id;

        if (!shippingAddress || typeof shippingAddress !== 'string' || !shippingAddress.trim()) {
            return res.status(400).json({ success: false, message: 'Valid shipping address is required' });
        }

        const chosenPaymentMethod = paymentMethod || 'CashOnDelivery';
        if (!VALID_PAYMENT_METHODS.includes(chosenPaymentMethod)) {
            return res.status(400).json({
                success: false,
                message: `Invalid payment method. Allowed methods: ${VALID_PAYMENT_METHODS.join(', ')}`,
            });
        }

        const cart = await Cart.findOne({ user: buyerId }).populate('items.product');
        const { parentOrder, subOrders } = await createSplitOrdersFromCart({
            cart,
            buyerId,
            shippingAddress,
            paymentMethod: chosenPaymentMethod,
            paymentStatus: 'Pending',
        });

        // Clear cart after placing order
        await Cart.findOneAndDelete({ user: buyerId });

        res.status(201).json({
            success: true,
            message:
                subOrders.length > 1
                    ? `Order placed and split into ${subOrders.length} seller packages`
                    : 'Order placed successfully',
            data: {
                parentOrder,
                subOrders,
            },
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        next(error);
    }
};

// 2. Get My Orders (Buyer)
const getMyOrders = async (req, res, next) => {
    try {
        const orders = await Order.find({ buyer: req.user._id })
            .populate(ORDER_POPULATE)
            .sort('-createdAt');

        res.status(200).json({
            success: true,
            count: orders.length,
            data: orders,
        });
    } catch (error) {
        next(error);
    }
};

// 3. Get Single Order Details (Buyer or Seller)
const getOrderById = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid order ID format' });
        }

        const order = await Order.findById(req.params.id).populate(ORDER_POPULATE);

        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        if (req.user.role === 'buyer') {
            if (order.buyer._id.toString() !== req.user._id.toString()) {
                return res.status(403).json({ success: false, message: 'Not authorized to view this order' });
            }
        } else if (req.user.role === 'seller') {
            const authorized = await isSellerAuthorizedForOrder(order, req.user._id);
            if (!authorized) {
                return res.status(403).json({ success: false, message: 'Not authorized to view this order' });
            }
        }

        let siblingSubOrders = [];
        if (req.user.role === 'buyer' && order.parentOrder) {
            siblingSubOrders = await Order.find({
                parentOrder: order.parentOrder._id || order.parentOrder,
                _id: { $ne: order._id },
            })
                .select('_id seller totalPrice orderStatus')
                .populate('seller', 'name');
        }

        res.status(200).json({
            success: true,
            data: {
                ...order.toObject(),
                siblingSubOrders,
            },
        });
    } catch (error) {
        next(error);
    }
};

// 4. Seller Get All Orders (Seller sees only their own sub-orders)
const getAllOrdersForSeller = async (req, res, next) => {
    try {
        const sellerId = req.user._id;
        const sellerProducts = await Product.find({ seller: sellerId }).select('_id');
        const sellerProductIds = sellerProducts.map((p) => p._id);
        const sellerProductIdStrings = sellerProductIds.map((id) => id.toString());

        const orders = await Order.find({
            $or: [
                { seller: sellerId },
                { seller: null, 'items.product': { $in: sellerProductIds } },
            ],
        })
            .populate('buyer', 'name email')
            .populate('seller', 'name email')
            .populate('parentOrder', '_id totalAmount paymentMethod paymentStatus')
            .populate('items.product', 'name price image seller')
            .sort('-createdAt');

        // For legacy orders without order.seller, filter out other sellers' items
        const normalizedOrders = orders.map((ord) => {
            if (ord.seller) return ord;
            const obj = ord.toObject();
            obj.items = obj.items.filter(
                (item) =>
                    item.product &&
                    sellerProductIdStrings.includes((item.product._id || item.product).toString())
            );
            return obj;
        });

        res.status(200).json({
            success: true,
            count: normalizedOrders.length,
            data: normalizedOrders,
        });
    } catch (error) {
        next(error);
    }
};

// 5. Update Order Status (Seller Only - updates only this seller's sub-order)
const updateOrderStatus = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid order ID format' });
        }

        const { orderStatus, paymentStatus } = req.body || {};
        const order = await Order.findById(req.params.id);

        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        if (req.user.role !== 'admin') {
            const authorized = await isSellerAuthorizedForOrder(order, req.user._id);
            if (!authorized) {
                return res.status(403).json({
                    success: false,
                    message: 'Not authorized to update status for this order',
                });
            }
        }

        if (orderStatus !== undefined) {
            if (!VALID_ORDER_STATUSES.includes(orderStatus)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid order status. Allowed: ${VALID_ORDER_STATUSES.join(', ')}`,
                });
            }

            if (orderStatus === 'Cancelled' && order.orderStatus !== 'Cancelled') {
                await restoreOrderItemsStock(order.items);
            }

            order.orderStatus = orderStatus;
        }

        if (paymentStatus !== undefined) {
            if (!VALID_PAYMENT_STATUSES.includes(paymentStatus)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid payment status. Allowed: ${VALID_PAYMENT_STATUSES.join(', ')}`,
                });
            }
            order.paymentStatus = paymentStatus;
        }

        // Release seller payout when this sub-order is both Delivered and Paid
        if (order.orderStatus === 'Delivered' && order.paymentStatus === 'Paid' && order.payoutStatus === 'Pending') {
            order.payoutStatus = 'Released';
        }

        await order.save();

        const updatedOrder = await Order.findById(order._id).populate(ORDER_POPULATE);

        res.status(200).json({
            success: true,
            message: 'Order status updated successfully',
            data: updatedOrder,
        });
    } catch (error) {
        next(error);
    }
};

// 6. Cancel Order (Buyer Only - cancels specific Pending sub-order)
const cancelOrder = async (req, res, next) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid order ID format' });
        }

        const order = await Order.findById(req.params.id);

        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        if (order.buyer.toString() !== req.user._id.toString()) {
            return res.status(403).json({ success: false, message: 'Not authorized to cancel this order' });
        }

        if (order.orderStatus !== 'Pending') {
            return res.status(400).json({
                success: false,
                message: `Cannot cancel order with status '${order.orderStatus}'. Only 'Pending' orders can be cancelled.`,
            });
        }

        order.orderStatus = 'Cancelled';
        await order.save();

        await restoreOrderItemsStock(order.items);

        const updatedOrder = await Order.findById(order._id).populate(ORDER_POPULATE);

        res.status(200).json({
            success: true,
            message: 'Order cancelled successfully',
            data: updatedOrder,
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    placeOrder,
    getMyOrders,
    getOrderById,
    getAllOrdersForSeller,
    updateOrderStatus,
    cancelOrder,
};
