// Not Found (404) Handler
const notFound = (req, res, next) => {
    const error = new Error(`Not Found - ${req.originalUrl}`);
    res.status(404);
    next(error);
};

// Centralized Error Handler
const errorHandler = (err, req, res, next) => {
    let statusCode = res.statusCode >= 400 && res.statusCode <= 599 ? res.statusCode : 500;
    let message = err.message || 'Internal Server Error';

    // JSON syntax error from express.json()
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        statusCode = 400;
        message = 'Invalid JSON payload received';
    }

    // Mongoose CastError (Invalid ObjectId)
    if (err.name === 'CastError') {
        statusCode = 404;
        message = `Resource not found (Invalid ${err.path || 'ID'} format)`;
    }

    // Mongoose Duplicate Key Error
    if (err.code === 11000) {
        statusCode = 400;
        const keys = err.keyValue ? Object.keys(err.keyValue).join(', ') : 'Field';
        message = `Duplicate value: '${keys}' already exists`;
    }

    // Mongoose Validation Error
    if (err.name === 'ValidationError') {
        statusCode = 400;
        message = Object.values(err.errors).map(val => val.message).join(', ');
    }

    // JWT Errors
    if (err.name === 'JsonWebTokenError') {
        statusCode = 401;
        message = 'Invalid authentication token';
    }
    if (err.name === 'TokenExpiredError') {
        statusCode = 401;
        message = 'Authentication token expired';
    }

    res.status(statusCode).json({
        success: false,
        message,
        stack: process.env.NODE_ENV === 'production' ? null : err.stack,
    });
};

module.exports = { notFound, errorHandler };
