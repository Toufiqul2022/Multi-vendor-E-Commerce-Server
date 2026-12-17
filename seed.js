require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const User = require('./src/models/User');
const Category = require('./src/models/Category');
const Product = require('./src/models/Product');
const Cart = require('./src/models/Cart');
const Order = require('./src/models/Order');

const connectDB = async () => {
    const uri =
        process.env.MONGO_URI ||
        `mongodb+srv://${encodeURIComponent(process.env.DB_USER || '')}:${encodeURIComponent(process.env.DB_PASS || '')}@cluster0.mnfzzab.mongodb.net/exclusiveDB?retryWrites=true&w=majority`;

    await mongoose.connect(uri);
    console.log('MongoDB connected successfully!');
};

const seedData = async () => {
    try {
        await connectDB();

        console.log('Clearing existing categories, products, carts, and orders...');
        await Promise.all([
            Category.deleteMany({}),
            Product.deleteMany({}),
            Cart.deleteMany({}),
            Order.deleteMany({}),
            User.deleteMany({ email: { $in: ['seller@exclusive.com', 'buyer@exclusive.com'] } }),
        ]);

        const rawPassword = 'Abc123@#';
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(rawPassword, salt);

        // 1. Seller User: toufiqul8865@gmail.com
        let seller = await User.findOne({ email: 'toufiqul8865@gmail.com' });
        if (!seller) {
            seller = await User.create({
                name: 'Toufiqul Islam',
                email: 'toufiqul8865@gmail.com',
                password: hashedPassword,
                role: 'seller',
            });
            console.log('Created Seller User: toufiqul8865@gmail.com');
        } else {
            seller.password = hashedPassword;
            seller.role = 'seller';
            await seller.save();
            console.log('Updated existing Seller User: toufiqul8865@gmail.com');
        }

        // 2. Buyer User: sayem19062007@gmail.com
        let buyer = await User.findOne({ email: 'sayem19062007@gmail.com' });
        if (!buyer) {
            buyer = await User.create({
                name: 'Sayem',
                email: 'sayem19062007@gmail.com',
                password: hashedPassword,
                role: 'buyer',
            });
            console.log('Created Buyer User: sayem19062007@gmail.com');
        } else {
            buyer.password = hashedPassword;
            buyer.role = 'buyer';
            await buyer.save();
            console.log('Updated existing Buyer User: sayem19062007@gmail.com');
        }

        // 3. Categories (8 Real E-Commerce Categories)
        console.log('Seeding 8 real e-commerce categories...');
        const categoriesData = [
            {
                name: 'Phones & Tablets',
                slug: 'phones-tablets',
                description: 'Flagship smartphones, iPads, tablets, and smart mobile accessories',
            },
            {
                name: 'Computers & Laptops',
                slug: 'computers-laptops',
                description: 'High-performance laptops, desktop setups, 4K monitors, and PC components',
            },
            {
                name: 'SmartWatch & Wearables',
                slug: 'smartwatch-wearables',
                description: 'Smart watches, fitness trackers, and intelligent wearable tech',
            },
            {
                name: 'Cameras & Photography',
                slug: 'cameras-photography',
                description: 'Professional DSLR, mirrorless cameras, lenses, and 4K aerial drones',
            },
            {
                name: 'Headphones & Audio',
                slug: 'headphones-audio',
                description: 'Noise-canceling headphones, true wireless earbuds, and portable bluetooth speakers',
            },
            {
                name: 'Gaming & Consoles',
                slug: 'gaming-consoles',
                description: 'Next-gen gaming consoles, haptic controllers, and RGB mechanical keyboards',
            },
            {
                name: "Men's & Women's Fashion",
                slug: 'fashion-lifestyle',
                description: 'Trendy apparel, premium jackets, stylish sneakers, and designer accessories',
            },
            {
                name: 'Home & Lifestyle',
                slug: 'home-lifestyle',
                description: 'Smart home appliances, modern lighting, ergonomic chairs, and desk setups',
            },
        ];

        const createdCategories = await Category.insertMany(categoriesData);
        console.log(`Inserted ${createdCategories.length} categories.`);

        const catMap = {};
        createdCategories.forEach(cat => {
            catMap[cat.slug] = cat._id;
        });

        // 4. Products (24 Real, High-Demand Products with Curated Unsplash Photos)
        console.log('Seeding 24 products assigned to seller toufiqul8865@gmail.com...');
        const productsData = [
            // --- Gaming & Consoles ---
            {
                name: 'HAVIT HV-G92 Wireless Gamepad',
                description: 'Ergonomic dual vibration wireless gaming controller compatible with PC, PS4, and Android devices. Features textured grip and precision analog sticks.',
                price: 120,
                stock: 25,
                image: 'https://images.unsplash.com/photo-1600080972464-8e5f35f63d08?auto=format&fit=crop&w=800&q=80',
                category: catMap['gaming-consoles'],
                seller: seller._id,
            },
            {
                name: 'AK-900 RGB Mechanical Gaming Keyboard',
                description: 'Tactile blue mechanical switches with ultra-fast response, 16.8M color RGB backlighting, aircraft-grade aluminum alloy top plate, and anti-ghosting.',
                price: 350,
                stock: 18,
                image: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80',
                category: catMap['gaming-consoles'],
                seller: seller._id,
            },
            {
                name: 'PlayStation 5 DualSense Wireless Controller',
                description: 'Discover a deeper gaming experience with innovative haptic feedback, dynamic adaptive triggers, and a built-in microphone array.',
                price: 75,
                stock: 40,
                image: 'https://images.unsplash.com/photo-1606318801954-d46846fe72e2?auto=format&fit=crop&w=800&q=80',
                category: catMap['gaming-consoles'],
                seller: seller._id,
            },
            {
                name: 'Logitech G502 HERO High Performance Gaming Mouse',
                description: 'HERO 25K optical sensor with sub-micron precision, 11 programmable buttons, adjustable weight system, and programmable LIGHTSYNC RGB.',
                price: 65,
                stock: 32,
                image: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=800&q=80',
                category: catMap['gaming-consoles'],
                seller: seller._id,
            },
            {
                name: 'Nintendo Switch OLED Model - Neon Blue & Red',
                description: 'Vibrant 7-inch OLED screen, wide adjustable stand, dock with a wired LAN port, 64 GB of internal storage, and enhanced audio.',
                price: 349,
                stock: 12,
                image: 'https://images.unsplash.com/photo-1578303512597-8be92233f024?auto=format&fit=crop&w=800&q=80',
                category: catMap['gaming-consoles'],
                seller: seller._id,
            },

            // --- Computers & Laptops ---
            {
                name: 'ASUS ROG Zephyrus G16 Gaming Laptop',
                description: 'Intel Core i9 13th Gen, NVIDIA GeForce RTX 4070 8GB, 32GB DDR5 RAM, 1TB NVMe Gen4 SSD, 240Hz Nebula QHD Display for tournament gaming.',
                price: 1599,
                stock: 8,
                image: 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=800&q=80',
                category: catMap['computers-laptops'],
                seller: seller._id,
            },
            {
                name: 'Apple MacBook Pro 14" M3 Pro Chip',
                description: '11-core CPU, 14-core GPU, 18GB Unified Memory, 512GB SSD storage, Liquid Retina XDR display, Space Black finish.',
                price: 1999,
                stock: 10,
                image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80',
                category: catMap['computers-laptops'],
                seller: seller._id,
            },
            {
                name: 'IPS LCD Ultra-Wide Gaming Monitor 27"',
                description: '144Hz 1ms IPS gaming panel with AMD FreeSync Premium, HDR400 color fidelity, frameless design, and height-adjustable stand.',
                price: 370,
                stock: 15,
                image: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=80',
                category: catMap['computers-laptops'],
                seller: seller._id,
            },
            {
                name: 'RGB Liquid CPU Cooler 240mm',
                description: 'High-performance dual 120mm PWM fan AIO liquid cooler with addressable ARGB lighting infinity mirror pump and braided tubing.',
                price: 160,
                stock: 14,
                image: 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=800&q=80',
                category: catMap['computers-laptops'],
                seller: seller._id,
            },
            {
                name: 'Dell UltraSharp 32" 4K USB-C Hub Monitor',
                description: 'IPS Black technology with 2000:1 contrast ratio, 4K UHD 3840x2160 resolution, 98% DCI-P3 coverage, and 90W USB-C power delivery.',
                price: 799,
                stock: 6,
                image: 'https://images.unsplash.com/photo-1547119957-637f8679db1e?auto=format&fit=crop&w=800&q=80',
                category: catMap['computers-laptops'],
                seller: seller._id,
            },

            // --- Phones & Tablets ---
            {
                name: 'iPhone 15 Pro Max 256GB - Natural Titanium',
                description: 'Forged in titanium with aerospace-grade durability, A17 Pro game-changing chip, 48MP main camera with 5x telephoto optical zoom, USB-C 3.',
                price: 1199,
                stock: 15,
                image: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=800&q=80',
                category: catMap['phones-tablets'],
                seller: seller._id,
            },
            {
                name: 'Samsung Galaxy S24 Ultra 5G 256GB',
                description: 'Titanium frame with integrated S Pen, Galaxy AI capabilities, 200MP quad-lens zoom camera system, Snapdragon 8 Gen 3 for Galaxy.',
                price: 1299,
                stock: 14,
                image: 'https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?auto=format&fit=crop&w=800&q=80',
                category: catMap['phones-tablets'],
                seller: seller._id,
            },
            {
                name: 'Google Pixel 8 Pro 128GB - Bay Blue',
                description: 'Google Tensor G3 chip with Google AI, Super Actua display, Pro camera controls with 50MP sensor, and 7 years of OS updates.',
                price: 899,
                stock: 18,
                image: 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=800&q=80',
                category: catMap['phones-tablets'],
                seller: seller._id,
            },
            {
                name: 'iPad Pro 11" M2 Liquid Retina 128GB',
                description: 'Apple M2 8-core CPU, 10-core GPU, 11-inch Liquid Retina display with ProMotion and True Tone, supports Apple Pencil hover.',
                price: 799,
                stock: 12,
                image: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=800&q=80',
                category: catMap['phones-tablets'],
                seller: seller._id,
            },

            // --- SmartWatch & Wearables ---
            {
                name: 'Apple Watch Series 9 GPS 45mm Midnight',
                description: 'Powerful S9 SiP with double tap gesture, always-on Retina display up to 2000 nits, ECG, Blood Oxygen sensor, and emergency SOS.',
                price: 399,
                stock: 22,
                image: 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=800&q=80',
                category: catMap['smartwatch-wearables'],
                seller: seller._id,
            },
            {
                name: 'Samsung Galaxy Watch 6 Classic 47mm',
                description: 'Iconic rotating bezel with stainless steel casing, advanced sleep coaching, body composition analysis, and sapphire crystal glass.',
                price: 329,
                stock: 16,
                image: 'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=800&q=80',
                category: catMap['smartwatch-wearables'],
                seller: seller._id,
            },
            {
                name: 'Garmin Forerunner 265 Running Smartwatch',
                description: 'Brilliant AMOLED touchscreen display, training readiness metrics, morning report, Garmin Pay, and up to 13 days of battery life.',
                price: 449,
                stock: 9,
                image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
                category: catMap['smartwatch-wearables'],
                seller: seller._id,
            },

            // --- Headphones & Audio ---
            {
                name: 'Sony WH-1000XM5 Noise-Canceling Headphones',
                description: 'Industry leading active noise canceling with Auto NC Optimizer, 8 microphones, 30-hour battery life, and ultra-comfortable soft fit leather.',
                price: 348,
                stock: 20,
                image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
                category: catMap['headphones-audio'],
                seller: seller._id,
            },
            {
                name: 'Bose QuietComfort 45 Bluetooth Headphones',
                description: 'High-fidelity audio with adjustable EQ, Quiet and Aware modes, lightweight comfortable cushions for all-day listening pleasure.',
                price: 279,
                stock: 15,
                image: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80',
                category: catMap['headphones-audio'],
                seller: seller._id,
            },
            {
                name: 'Apple AirPods Pro (2nd Generation) USB-C',
                description: 'Up to 2x more Active Noise Cancellation, Adaptive Audio, Transparency mode, Personalized Spatial Audio, and MagSafe Charging Case.',
                price: 249,
                stock: 28,
                image: 'https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=800&q=80',
                category: catMap['headphones-audio'],
                seller: seller._id,
            },
            {
                name: 'JBL Flip 6 Portable Waterproof Bluetooth Speaker',
                description: 'Bold JBL Original Pro Sound with 2-way speaker system, IP67 waterproof and dustproof, 12 hours of playtime, PartyBoost compatible.',
                price: 129,
                stock: 35,
                image: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=800&q=80',
                category: catMap['headphones-audio'],
                seller: seller._id,
            },

            // --- Cameras & Photography ---
            {
                name: 'Canon EOS R50 Mirrorless Camera with 18-45mm Lens',
                description: 'Compact 24.2MP APS-C sensor, 4K uncropped 30p movie recording, Dual Pixel CMOS AF II with people/animal/vehicle subject detection.',
                price: 679,
                stock: 7,
                image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
                category: catMap['cameras-photography'],
                seller: seller._id,
            },
            {
                name: 'Sony Alpha 7 IV Full-Frame Camera Body',
                description: '33MP full-frame Exmor R back-illuminated sensor, 4K 60p 10-bit 4:2:2 recording, S-Cinetone color profile, and real-time Eye AF.',
                price: 2498,
                stock: 5,
                image: 'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=800&q=80',
                category: catMap['cameras-photography'],
                seller: seller._id,
            },
            {
                name: 'DJI Mini 4 Pro Drone with RC-N2 Controller',
                description: 'Sub-249g ultralight foldable drone, Omnidirectional obstacle sensing, 4K/60fps HDR true vertical shooting, 34-min flight time.',
                price: 759,
                stock: 11,
                image: 'https://images.unsplash.com/photo-1508614589041-895b88991e3e?auto=format&fit=crop&w=800&q=80',
                category: catMap['cameras-photography'],
                seller: seller._id,
            },
        ];

        const createdProducts = await Product.insertMany(productsData);
        console.log(`Inserted ${createdProducts.length} products for seller.`);

        // 5. Cart for Buyer sayem19062007@gmail.com
        console.log('Seeding Cart for buyer sayem19062007@gmail.com...');
        await Cart.create({
            user: buyer._id,
            items: [
                {
                    product: createdProducts[0]._id, // HAVIT Gamepad
                    quantity: 2,
                },
                {
                    product: createdProducts[19]._id, // AirPods Pro
                    quantity: 1,
                },
                {
                    product: createdProducts[20]._id, // JBL Flip 6
                    quantity: 1,
                },
            ],
        });
        console.log('Cart seeded successfully with 3 products.');

        // 6. Orders (Covering Delivered, Shipped, Processing, Pending, Cancelled)
        console.log('Seeding 5 realistic orders for buyer sayem19062007@gmail.com...');
        const ordersData = [
            // Order 1: Delivered
            {
                buyer: buyer._id,
                items: [
                    {
                        product: createdProducts[6]._id, // MacBook Pro M3
                        quantity: 1,
                        price: createdProducts[6].price,
                    },
                    {
                        product: createdProducts[3]._id, // Logitech G502 Mouse
                        quantity: 1,
                        price: createdProducts[3].price,
                    },
                ],
                totalPrice: createdProducts[6].price * 1 + createdProducts[3].price * 1,
                shippingAddress: 'House 14, Road 5, Dhanmondi, Dhaka - 1205',
                paymentMethod: 'OnlinePayment',
                paymentStatus: 'Paid',
                orderStatus: 'Delivered',
            },
            // Order 2: Shipped
            {
                buyer: buyer._id,
                items: [
                    {
                        product: createdProducts[10]._id, // iPhone 15 Pro Max
                        quantity: 1,
                        price: createdProducts[10].price,
                    },
                    {
                        product: createdProducts[14]._id, // Apple Watch Series 9
                        quantity: 1,
                        price: createdProducts[14].price,
                    },
                ],
                totalPrice: createdProducts[10].price * 1 + createdProducts[14].price * 1,
                shippingAddress: 'Flat 4B, Road 11, Banani, Dhaka - 1213',
                paymentMethod: 'OnlinePayment',
                paymentStatus: 'Paid',
                orderStatus: 'Shipped',
            },
            // Order 3: Processing
            {
                buyer: buyer._id,
                items: [
                    {
                        product: createdProducts[17]._id, // Sony WH-1000XM5
                        quantity: 1,
                        price: createdProducts[17].price,
                    },
                    {
                        product: createdProducts[1]._id, // AK-900 Keyboard
                        quantity: 1,
                        price: createdProducts[1].price,
                    },
                ],
                totalPrice: createdProducts[17].price * 1 + createdProducts[1].price * 1,
                shippingAddress: 'Apartment 7C, Gulshan-2, Dhaka - 1212',
                paymentMethod: 'CashOnDelivery',
                paymentStatus: 'Pending',
                orderStatus: 'Processing',
            },
            // Order 4: Pending
            {
                buyer: buyer._id,
                items: [
                    {
                        product: createdProducts[2]._id, // PS5 Controller
                        quantity: 1,
                        price: createdProducts[2].price,
                    },
                ],
                totalPrice: createdProducts[2].price * 1,
                shippingAddress: 'Sector 3, Uttara Model Town, Dhaka - 1230',
                paymentMethod: 'CashOnDelivery',
                paymentStatus: 'Pending',
                orderStatus: 'Pending',
            },
            // Order 5: Cancelled
            {
                buyer: buyer._id,
                items: [
                    {
                        product: createdProducts[8]._id, // RGB Liquid Cooler
                        quantity: 1,
                        price: createdProducts[8].price,
                    },
                ],
                totalPrice: createdProducts[8].price * 1,
                shippingAddress: 'Mirpur DOHS, Road 9, Dhaka - 1216',
                paymentMethod: 'CashOnDelivery',
                paymentStatus: 'Pending',
                orderStatus: 'Cancelled',
            },
        ];

        const createdOrders = await Order.insertMany(ordersData);
        console.log(`Inserted ${createdOrders.length} sample orders.`);

        console.log('\n===============================================');
        console.log('REAL DATA SEEDING COMPLETE SUCCESSFULLY!');
        console.log('===============================================');
        console.log(`Categories: 8 categories created`);
        console.log(`Products:   24 real products created`);
        console.log(`Cart:       1 active cart with 3 items ($618 total)`);
        console.log(`Orders:     5 orders across all lifecycle statuses`);
        console.log('-----------------------------------------------');
        console.log('BUYER:');
        console.log('  Email:    sayem19062007@gmail.com');
        console.log('  Password: Abc123@#');
        console.log('  Role:     buyer');
        console.log('-----------------------------------------------');
        console.log('SELLER:');
        console.log('  Email:    toufiqul8865@gmail.com');
        console.log('  Password: Abc123@#');
        console.log('  Role:     seller');
        console.log('===============================================');

        process.exit(0);
    } catch (error) {
        console.error('Seeding error:', error);
        process.exit(1);
    }
};

seedData();
