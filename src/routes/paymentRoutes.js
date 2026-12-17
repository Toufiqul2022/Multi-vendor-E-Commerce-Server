const express = require('express');
const router = express.Router();
const {
  initSSLCommerzPayment,
  sslSuccess,
  sslFail,
  sslCancel,
  sslIpn,
  getOrderByTranId,
} = require('../controllers/paymentController');
const verifyToken = require('../middlewares/authMiddleware');
const verifyRole = require('../middlewares/roleMiddleware');

// 1. Initialize SSLCommerz Payment Session (Buyer Only)
router.post('/ssl-init', verifyToken, verifyRole('buyer'), initSSLCommerzPayment);

// 2. SSLCommerz Redirection Callbacks (POST from SSLCommerz gateway)
router.post('/ssl-success', sslSuccess);
router.post('/ssl-fail', sslFail);
router.post('/ssl-cancel', sslCancel);

// 3. SSLCommerz IPN (Instant Payment Notification) Webhook
router.post('/ssl-ipn', sslIpn);

// 4. Query Order Info by Transaction ID
router.get('/order/:tranId', getOrderByTranId);

module.exports = router;
