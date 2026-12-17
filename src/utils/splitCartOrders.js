const ParentOrder = require('../models/ParentOrder');
const Order = require('../models/Order');
const Product = require('../models/Product');

const DEFAULT_COMMISSION_RATE = Number(process.env.PLATFORM_COMMISSION_RATE ?? 0.1);

/**
 * Validate cart items, deduct stock atomically, and split checkout
 * into 1 ParentOrder + N Child Sub-Orders (1 Order per seller).
 */
async function createSplitOrdersFromCart({
  cart,
  buyerId,
  shippingAddress,
  paymentMethod = 'CashOnDelivery',
  paymentStatus = 'Pending',
  transactionId = null,
}) {
  if (!cart || !cart.items || cart.items.length === 0) {
    const err = new Error('Your cart is empty');
    err.statusCode = 400;
    throw err;
  }

  // Phase 1: Validate stock and group items by seller without mutating DB
  const sellerGroupsMap = new Map();
  const stockDeductions = [];
  let grandTotal = 0;

  for (const item of cart.items) {
    const product = item.product;
    if (!product) {
      const err = new Error(
        'One or more products in your cart are no longer available. Please review your cart.'
      );
      err.statusCode = 400;
      throw err;
    }

    if (product.stock < item.quantity) {
      const err = new Error(
        `Product "${product.name}" does not have enough stock (Available: ${product.stock}, requested: ${item.quantity})`
      );
      err.statusCode = 400;
      throw err;
    }

    const sellerId = product.seller ? product.seller.toString() : 'platform';
    const lineTotal = product.price * item.quantity;
    grandTotal += lineTotal;

    if (!sellerGroupsMap.has(sellerId)) {
      sellerGroupsMap.set(sellerId, {
        seller: product.seller || null,
        items: [],
        subtotal: 0,
      });
    }

    const group = sellerGroupsMap.get(sellerId);
    group.items.push({
      product: product._id,
      quantity: item.quantity,
      price: product.price,
    });
    group.subtotal += lineTotal;

    stockDeductions.push({
      product: product._id,
      quantity: item.quantity,
    });
  }

  // Phase 2: Deduct product stocks atomically
  for (const entry of stockDeductions) {
    await Product.findByIdAndUpdate(entry.product, {
      $inc: { stock: -entry.quantity },
    });
  }

  // Phase 3: Create ParentOrder + Child Sub-Orders per seller
  const commissionRate = Number.isFinite(DEFAULT_COMMISSION_RATE) ? DEFAULT_COMMISSION_RATE : 0.1;

  const parentOrder = await ParentOrder.create({
    buyer: buyerId,
    shippingAddress: shippingAddress.trim(),
    paymentMethod,
    paymentStatus,
    transactionId,
    totalAmount: grandTotal,
    subOrders: [],
  });

  const createdSubOrders = [];
  for (const group of sellerGroupsMap.values()) {
    const commissionAmount = Math.round(group.subtotal * commissionRate);
    const sellerEarning = Math.max(0, group.subtotal - commissionAmount);

    const subOrder = await Order.create({
      parentOrder: parentOrder._id,
      buyer: buyerId,
      seller: group.seller,
      items: group.items,
      totalPrice: group.subtotal,
      commissionRate,
      commissionAmount,
      sellerEarning,
      payoutStatus: 'Pending',
      shippingAddress: shippingAddress.trim(),
      paymentMethod,
      paymentStatus,
      orderStatus: 'Pending',
      transactionId,
    });

    parentOrder.subOrders.push(subOrder._id);
    createdSubOrders.push(subOrder);
  }

  await parentOrder.save();

  const populatedSubOrders = await Order.find({ _id: { $in: parentOrder.subOrders } })
    .populate('buyer', 'name email')
    .populate('seller', 'name email')
    .populate({
      path: 'items.product',
      select: 'name price image seller',
      populate: { path: 'seller', select: 'name' },
    });

  return {
    parentOrder,
    subOrders: populatedSubOrders,
    stockDeductions,
  };
}

/**
 * Restore product stock for an array of order items or stockDeductions.
 */
async function restoreOrderItemsStock(items = []) {
  for (const item of items) {
    if (item?.product && item?.quantity) {
      await Product.findByIdAndUpdate(item.product._id || item.product, {
        $inc: { stock: item.quantity },
      });
    }
  }
}

module.exports = {
  createSplitOrdersFromCart,
  restoreOrderItemsStock,
};
