const Product = require('../models/Product');
const Order = require('../models/Order');

// 1. Seller Dashboard Statistics
const getSellerDashboardStats = async (req, res, next) => {
    try {
        const sellerId = req.user._id;

        // Total products count for this seller
        const totalProducts = await Product.countDocuments({ seller: sellerId });

        // Get seller product IDs
        const sellerProducts = await Product.find({ seller: sellerId }).select('_id');
        const productIds = sellerProducts.map(p => p._id);
        const productIdStrings = productIds.map(id => id.toString());

        // Find orders owned by this seller (new sub-orders + legacy fallback)
        const orders = await Order.find({
            $or: [
                { seller: sellerId },
                { seller: null, 'items.product': { $in: productIds } },
            ],
        })
            .populate('buyer', 'name email')
            .populate('seller', 'name email')
            .populate('items.product', 'name price image seller')
            .sort('-createdAt');

        let totalSales = 0;
        let releasedEarnings = 0;
        let pendingEarnings = 0;
        let pendingOrdersCount = 0;
        let completedOrdersCount = 0;

        orders.forEach(order => {
            if (order.orderStatus === 'Pending' || order.orderStatus === 'Processing') {
                pendingOrdersCount++;
            } else if (order.orderStatus === 'Delivered') {
                completedOrdersCount++;
            }

            if (order.orderStatus !== 'Cancelled') {
                if (order.seller) {
                    totalSales += order.totalPrice || 0;
                    const earning = typeof order.sellerEarning === 'number' ? order.sellerEarning : (order.totalPrice || 0);
                    if (order.payoutStatus === 'Released' || order.payoutStatus === 'PaidOut') {
                        releasedEarnings += earning;
                    } else {
                        pendingEarnings += earning;
                    }
                } else {
                    // Legacy unsplit order fallback
                    order.items.forEach(item => {
                        const itemSellerId =
                            item.product && item.product.seller
                                ? (item.product.seller._id || item.product.seller).toString()
                                : null;

                        if (itemSellerId === sellerId.toString()) {
                            totalSales += item.price * item.quantity;
                        }
                    });
                }
            }
        });

        // Low stock products (stock <= 5)
        const lowStockProducts = await Product.find({
            seller: sellerId,
            stock: { $lte: 5 },
        }).populate('category', 'name slug');

        // Recent 5 orders (clean up to show only items belonging to this seller for privacy)
        const recentOrders = orders.slice(0, 5).map(order => {
            const orderObj = order.toObject();
            orderObj.items = orderObj.items.filter(item => {
                const itemSellerId =
                    item.product && item.product.seller
                        ? (item.product.seller._id || item.product.seller).toString()
                        : null;
                return itemSellerId === sellerId.toString() || productIdStrings.includes(item.product?._id?.toString());
            });
            return orderObj;
        });

        res.status(200).json({
            success: true,
            data: {
                totalProducts,
                totalOrders: orders.length,
                pendingOrders: pendingOrdersCount,
                completedOrders: completedOrdersCount,
                totalSales,
                releasedEarnings,
                pendingEarnings,
                lowStockCount: lowStockProducts.length,
                lowStockProducts,
                recentOrders,
            },
        });
    } catch (error) {
        next(error);
    }
};

// 2. Buyer Dashboard Statistics
const getBuyerDashboardStats = async (req, res, next) => {
    try {
        const buyerId = req.user._id;

        const orders = await Order.find({ buyer: buyerId })
            .populate('items.product', 'name price image')
            .sort('-createdAt');

        let totalSpent = 0;
        let pendingOrdersCount = 0;
        let completedOrdersCount = 0;

        orders.forEach(order => {
            if (order.orderStatus !== 'Cancelled') {
                totalSpent += order.totalPrice;
            }
            if (order.orderStatus === 'Pending' || order.orderStatus === 'Processing') {
                pendingOrdersCount++;
            } else if (order.orderStatus === 'Delivered') {
                completedOrdersCount++;
            }
        });

        const recentOrders = orders.slice(0, 5);

        res.status(200).json({
            success: true,
            data: {
                totalOrders: orders.length,
                pendingOrders: pendingOrdersCount,
                completedOrders: completedOrdersCount,
                totalSpent,
                recentOrders,
            },
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getSellerDashboardStats,
    getBuyerDashboardStats,
};
