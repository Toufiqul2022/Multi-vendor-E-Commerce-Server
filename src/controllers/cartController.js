const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Product = require('../models/Product');

const CART_PRODUCT_POPULATE = {
    path: 'items.product',
    select: 'name price image stock seller',
    populate: { path: 'seller', select: 'name' },
};

// Helper to calculate cart subtotal safely
const calculateSubtotal = (items) => {
    return items.reduce((acc, item) => {
        if (item.product && typeof item.product.price === 'number') {
            return acc + item.product.price * item.quantity;
        }
        return acc;
    }, 0);
};

// 1. Add to Cart (Buyer Only)
const addToCart = async (req, res, next) => {
    try {
        const { productId, quantity } = req.body || {};
        const buyerId = req.user._id;

        if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
            return res.status(400).json({ success: false, message: 'Invalid product ID format' });
        }

        const qty = parseInt(quantity, 10);
        if (isNaN(qty) || qty < 1) {
            return res.status(400).json({ success: false, message: 'Quantity must be a valid integer of at least 1' });
        }

        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }

        if (product.stock <= 0) {
            return res.status(400).json({ success: false, message: 'Product is currently out of stock' });
        }

        if (product.stock < qty) {
            return res.status(400).json({
                success: false,
                message: `Only ${product.stock} items left in stock`,
            });
        }

        let cart = await Cart.findOne({ user: buyerId });

        if (!cart) {
            cart = await Cart.create({
                user: buyerId,
                items: [{ product: productId, quantity: qty }],
            });
        } else {
            // Filter out any null/orphaned items before operating
            cart.items = cart.items.filter(item => item.product);

            const itemIndex = cart.items.findIndex(
                item => item.product.toString() === productId.toString()
            );

            if (itemIndex > -1) {
                const newQuantity = cart.items[itemIndex].quantity + qty;
                if (product.stock < newQuantity) {
                    return res.status(400).json({
                        success: false,
                        message: `Cannot add more. Stock limit reached (Available: ${product.stock})`,
                    });
                }
                cart.items[itemIndex].quantity = newQuantity;
            } else {
                cart.items.push({ product: productId, quantity: qty });
            }

            await cart.save();
        }

        const populatedCart = await Cart.findById(cart._id).populate(CART_PRODUCT_POPULATE);

        const subtotal = calculateSubtotal(populatedCart.items);

        res.status(200).json({
            success: true,
            message: 'Product added to cart successfully',
            data: {
                ...populatedCart.toObject(),
                subtotal,
            },
        });
    } catch (error) {
        next(error);
    }
};

// 2. Get My Cart (Buyer Only)
const getMyCart = async (req, res, next) => {
    try {
        let cart = await Cart.findOne({ user: req.user._id }).populate(CART_PRODUCT_POPULATE);

        if (!cart) {
            return res.status(200).json({
                success: true,
                data: {
                    user: req.user._id,
                    items: [],
                    subtotal: 0,
                },
            });
        }

        // Clean out any orphaned items if product was deleted
        const originalLength = cart.items.length;
        cart.items = cart.items.filter(item => item.product !== null);

        if (cart.items.length !== originalLength) {
            await cart.save();
        }

        const subtotal = calculateSubtotal(cart.items);

        res.status(200).json({
            success: true,
            data: {
                ...cart.toObject(),
                subtotal,
            },
        });
    } catch (error) {
        next(error);
    }
};

// 3. Update Cart Item Quantity (Buyer Only)
const updateCartQuantity = async (req, res, next) => {
    try {
        const { productId } = req.params;
        const { quantity } = req.body || {};

        if (!mongoose.Types.ObjectId.isValid(productId)) {
            return res.status(400).json({ success: false, message: 'Invalid product ID format' });
        }

        const qty = parseInt(quantity, 10);
        if (isNaN(qty) || qty < 1) {
            return res.status(400).json({ success: false, message: 'Quantity must be a valid number of at least 1' });
        }

        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }

        if (product.stock < qty) {
            return res.status(400).json({
                success: false,
                message: `Requested quantity exceeds available stock (${product.stock})`,
            });
        }

        const cart = await Cart.findOne({ user: req.user._id });
        if (!cart) {
            return res.status(404).json({ success: false, message: 'Cart not found' });
        }

        // Clean null items and find matching item
        cart.items = cart.items.filter(item => item.product);
        const itemIndex = cart.items.findIndex(
            item => item.product.toString() === productId.toString()
        );

        if (itemIndex > -1) {
            cart.items[itemIndex].quantity = qty;
            await cart.save();
        } else {
            return res.status(404).json({ success: false, message: 'Product not found in cart' });
        }

        const updatedCart = await Cart.findOne({ user: req.user._id }).populate(CART_PRODUCT_POPULATE);

        const subtotal = calculateSubtotal(updatedCart.items);

        res.status(200).json({
            success: true,
            message: 'Cart quantity updated successfully',
            data: {
                ...updatedCart.toObject(),
                subtotal,
            },
        });
    } catch (error) {
        next(error);
    }
};

// 4. Remove Item from Cart (Buyer Only)
const removeCartItem = async (req, res, next) => {
    try {
        const { productId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(productId)) {
            return res.status(400).json({ success: false, message: 'Invalid product ID format' });
        }

        const cart = await Cart.findOne({ user: req.user._id });
        if (!cart) {
            return res.status(404).json({ success: false, message: 'Cart not found' });
        }

        // Filter safely guarding against null products
        cart.items = cart.items.filter(
            item => item.product && item.product.toString() !== productId.toString()
        );
        await cart.save();

        const updatedCart = await Cart.findOne({ user: req.user._id }).populate(CART_PRODUCT_POPULATE);

        const subtotal = updatedCart ? calculateSubtotal(updatedCart.items) : 0;

        res.status(200).json({
            success: true,
            message: 'Item removed from cart',
            data: updatedCart
                ? { ...updatedCart.toObject(), subtotal }
                : { items: [], subtotal: 0 },
        });
    } catch (error) {
        next(error);
    }
};

// 5. Clear Cart (Buyer Only)
const clearCart = async (req, res, next) => {
    try {
        await Cart.findOneAndDelete({ user: req.user._id });
        res.status(200).json({
            success: true,
            message: 'Cart cleared successfully',
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    addToCart,
    getMyCart,
    updateCartQuantity,
    removeCartItem,
    clearCart,
};
