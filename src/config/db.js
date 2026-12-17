const mongoose = require('mongoose');

const connectDB = async () => {
    try {
        const uri =
            process.env.MONGO_URI ||
            `mongodb+srv://${encodeURIComponent(process.env.DB_USER || '')}:${encodeURIComponent(process.env.DB_PASS || '')}@cluster0.mnfzzab.mongodb.net/exclusiveDB?retryWrites=true&w=majority`;

        await mongoose.connect(uri);

        console.log("MongoDB Connected Successfully with Mongoose!");
    } catch (error) {
        console.error("MongoDB connection error:", error.message || error);
        process.exit(1);
    }
};

module.exports = connectDB;
