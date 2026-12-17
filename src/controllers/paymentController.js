const ParentOrder = require('../models/ParentOrder');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const { createSplitOrdersFromCart, restoreOrderItemsStock } = require('../utils/splitCartOrders');

async function rollbackSplitCheckout(parentOrderId, stockDeductions) {
  await restoreOrderItemsStock(stockDeductions);
  await Order.deleteMany({ parentOrder: parentOrderId });
  await ParentOrder.findByIdAndDelete(parentOrderId);
}

async function markTransactionPaid(tranId, paymentBody = {}) {
  const paymentDetails = {
    val_id: paymentBody.val_id,
    card_type: paymentBody.card_type,
    bank_tran_id: paymentBody.bank_tran_id,
    amount: paymentBody.amount,
    paidAt: new Date().toISOString(),
    raw: paymentBody,
  };

  const parentOrder = await ParentOrder.findOne({ transactionId: tranId });
  if (parentOrder) {
    if (parentOrder.paymentStatus !== 'Paid') {
      parentOrder.paymentStatus = 'Paid';
      parentOrder.paymentDetails = paymentDetails;
      await parentOrder.save();

      await Order.updateMany(
        { parentOrder: parentOrder._id },
        {
          $set: {
            paymentStatus: 'Paid',
            orderStatus: 'Processing',
            paymentDetails,
          },
        }
      );

      await Cart.findOneAndDelete({ user: parentOrder.buyer });
    }
    return { parentOrder, buyerId: parentOrder.buyer };
  }

  // Legacy single-order fallback
  const legacyOrder = await Order.findOne({ transactionId: tranId });
  if (legacyOrder) {
    if (legacyOrder.paymentStatus !== 'Paid') {
      legacyOrder.paymentStatus = 'Paid';
      legacyOrder.orderStatus = 'Processing';
      legacyOrder.paymentDetails = paymentDetails;
      await legacyOrder.save();
      await Cart.findOneAndDelete({ user: legacyOrder.buyer });
    }
    return { legacyOrder, buyerId: legacyOrder.buyer };
  }

  return null;
}

async function markTransactionAborted(tranId, statusLabel, paymentBody = {}) {
  const parentOrder = await ParentOrder.findOne({ transactionId: tranId });
  if (parentOrder) {
    if (parentOrder.paymentStatus !== 'Paid') {
      parentOrder.paymentStatus = statusLabel;
      parentOrder.paymentDetails = paymentBody;
      await parentOrder.save();

      const subOrders = await Order.find({ parentOrder: parentOrder._id });
      for (const sub of subOrders) {
        if (sub.orderStatus !== 'Cancelled') {
          sub.paymentStatus = statusLabel;
          sub.orderStatus = 'Cancelled';
          sub.paymentDetails = paymentBody;
          await sub.save();
          await restoreOrderItemsStock(sub.items);
        }
      }
    }
    return;
  }

  // Legacy fallback
  const legacyOrder = await Order.findOne({ transactionId: tranId });
  if (legacyOrder && legacyOrder.paymentStatus !== 'Paid') {
    legacyOrder.paymentStatus = statusLabel;
    legacyOrder.orderStatus = 'Cancelled';
    legacyOrder.paymentDetails = paymentBody;
    await legacyOrder.save();
    await restoreOrderItemsStock(legacyOrder.items);
  }
}

/**
 * 1. Initialize SSLCommerz Payment Session (Creates ParentOrder + Split Seller Sub-Orders)
 * POST /api/payment/ssl-init (Protected - Buyer)
 */
const initSSLCommerzPayment = async (req, res, next) => {
  try {
    const { shippingAddress, city = 'Dhaka', phoneNumber = '' } = req.body;
    const buyerId = req.user._id;

    if (!shippingAddress || typeof shippingAddress !== 'string' || !shippingAddress.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Valid shipping address is required for checkout',
      });
    }

    const cart = await Cart.findOne({ user: buyerId }).populate('items.product');
    if (!cart || !cart.items || cart.items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Your cart is empty. Please add items to cart before proceeding.',
      });
    }

    const tran_id = `TXN_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;

    const { parentOrder, subOrders, stockDeductions } = await createSplitOrdersFromCart({
      cart,
      buyerId,
      shippingAddress,
      paymentMethod: 'SSLCommerz',
      paymentStatus: 'Pending',
      transactionId: tran_id,
    });

    const store_id = process.env.SSLCOMMERZ_STORE_ID || 'testbox';
    const store_passwd = process.env.SSLCOMMERZ_STORE_PASSWORD || 'qwerty';
    const isLive = process.env.SSLCOMMERZ_IS_LIVE === 'true';
    const serverUrl = process.env.SERVER_URL || 'http://localhost:5000';

    const sslczUrl = isLive
      ? 'https://securepay.sslcommerz.com/gwprocess/v4/api.php'
      : 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php';

    const postData = {
      store_id,
      store_passwd,
      total_amount: parentOrder.totalAmount.toString(),
      currency: 'BDT',
      tran_id,
      success_url: `${serverUrl}/api/payment/ssl-success`,
      fail_url: `${serverUrl}/api/payment/ssl-fail`,
      cancel_url: `${serverUrl}/api/payment/ssl-cancel`,
      ipn_url: `${serverUrl}/api/payment/ssl-ipn`,
      shipping_method: 'Courier',
      product_name:
        subOrders.length > 1
          ? `Exclusive Marketplace (${subOrders.length} Seller Packages)`
          : 'Exclusive E-Commerce Order',
      product_category: 'General',
      product_profile: 'general',
      cus_name: req.user.name || 'Customer',
      cus_email: req.user.email || 'customer@exclusive.com',
      cus_add1: shippingAddress.slice(0, 100),
      cus_city: city || 'Dhaka',
      cus_postcode: '1200',
      cus_country: 'Bangladesh',
      cus_phone: phoneNumber || req.user.phone || '01700000000',
      ship_name: req.user.name || 'Customer',
      ship_add1: shippingAddress.slice(0, 100),
      ship_city: city || 'Dhaka',
      ship_postcode: '1200',
      ship_country: 'Bangladesh',
    };

    try {
      const response = await fetch(sslczUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams(postData).toString(),
      });

      const result = await response.json();

      if (result?.status === 'SUCCESS' && result?.GatewayPageURL) {
        return res.status(200).json({
          success: true,
          message: 'SSLCommerz payment session initiated successfully',
          GatewayPageURL: result.GatewayPageURL,
          tran_id,
          orderId: parentOrder._id,
          parentOrderId: parentOrder._id,
          subOrdersCount: subOrders.length,
        });
      }

      await rollbackSplitCheckout(parentOrder._id, stockDeductions);
      return res.status(400).json({
        success: false,
        message: result?.failedreason || 'Failed to initiate payment session with SSLCommerz',
      });
    } catch (apiError) {
      await rollbackSplitCheckout(parentOrder._id, stockDeductions);
      return res.status(502).json({
        success: false,
        message: 'Could not connect to SSLCommerz gateway. Please try again or use Cash on Delivery.',
        error: apiError.message,
      });
    }
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

/**
 * 2. SSLCommerz Success Callback
 * POST /api/payment/ssl-success
 */
const sslSuccess = async (req, res, next) => {
  try {
    const { tran_id } = req.body || {};
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';

    if (!tran_id) {
      return res.redirect(`${clientUrl}/payment/fail?message=Missing+transaction+ID`);
    }

    const updated = await markTransactionPaid(tran_id, req.body);
    if (!updated) {
      return res.redirect(`${clientUrl}/payment/fail?tran_id=${tran_id}&message=Order+not+found`);
    }

    const targetId = updated.parentOrder?._id || updated.legacyOrder?._id;
    const queryParam = updated.parentOrder ? `parentOrderId=${targetId}` : `orderId=${targetId}`;

    return res.redirect(`${clientUrl}/payment/success?tran_id=${tran_id}&${queryParam}`);
  } catch (error) {
    next(error);
  }
};

/**
 * 3. SSLCommerz Fail Callback
 * POST /api/payment/ssl-fail
 */
const sslFail = async (req, res, next) => {
  try {
    const { tran_id, error: sslError } = req.body || {};
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';

    if (tran_id) {
      await markTransactionAborted(tran_id, 'Failed', req.body);
    }

    return res.redirect(
      `${clientUrl}/payment/fail?tran_id=${tran_id || ''}&reason=${encodeURIComponent(
        sslError || 'Transaction failed or rejected'
      )}`
    );
  } catch (error) {
    next(error);
  }
};

/**
 * 4. SSLCommerz Cancel Callback
 * POST /api/payment/ssl-cancel
 */
const sslCancel = async (req, res, next) => {
  try {
    const { tran_id } = req.body || {};
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';

    if (tran_id) {
      await markTransactionAborted(tran_id, 'Cancelled', req.body);
    }

    return res.redirect(`${clientUrl}/payment/cancel?tran_id=${tran_id || ''}`);
  } catch (error) {
    next(error);
  }
};

/**
 * 5. SSLCommerz IPN Webhook
 * POST /api/payment/ssl-ipn
 */
const sslIpn = async (req, res) => {
  try {
    const { tran_id, status } = req.body || {};

    if (tran_id && (status === 'VALID' || status === 'VALIDATED')) {
      await markTransactionPaid(tran_id, req.body);
    }

    return res.status(200).send('IPN Received');
  } catch (err) {
    console.error('IPN processing error:', err);
    return res.status(500).send('IPN processing error');
  }
};

/**
 * 6. Get Order & Split Sub-Orders By Transaction ID
 * GET /api/payment/order/:tranId
 */
const getOrderByTranId = async (req, res, next) => {
  try {
    const { tranId } = req.params;

    const parentOrder = await ParentOrder.findOne({ transactionId: tranId }).populate(
      'buyer',
      'name email phone'
    );

    if (parentOrder) {
      const subOrders = await Order.find({ parentOrder: parentOrder._id })
        .populate('seller', 'name email')
        .populate({
          path: 'items.product',
          select: 'name price image seller',
          populate: { path: 'seller', select: 'name' },
        });

      return res.status(200).json({
        success: true,
        data: { parentOrder, subOrders },
      });
    }

    // Legacy single-order fallback
    const order = await Order.findOne({ transactionId: tranId })
      .populate('buyer', 'name email phone')
      .populate('seller', 'name email')
      .populate('items.product', 'name price image seller');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found for transaction',
      });
    }

    return res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  initSSLCommerzPayment,
  sslSuccess,
  sslFail,
  sslCancel,
  sslIpn,
  getOrderByTranId,
};
