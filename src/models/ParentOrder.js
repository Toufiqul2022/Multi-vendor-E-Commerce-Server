const mongoose = require('mongoose');

const parentOrderSchema = new mongoose.Schema(
  {
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    shippingAddress: {
      type: String,
      required: true,
    },
    paymentMethod: {
      type: String,
      enum: ['CashOnDelivery', 'OnlinePayment', 'SSLCommerz'],
      default: 'CashOnDelivery',
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Cancelled'],
      default: 'Pending',
    },
    transactionId: {
      type: String,
      default: null,
      sparse: true,
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    subOrders: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Order',
      },
    ],
    paymentDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

parentOrderSchema.index({ buyer: 1 });
parentOrderSchema.index({ transactionId: 1 });
parentOrderSchema.index({ createdAt: -1 });

module.exports = mongoose.model('ParentOrder', parentOrderSchema);
