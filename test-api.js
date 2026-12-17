const { Readable } = require('stream');
const jwt = require('jsonwebtoken');
const app = require('./src/app');
const generateToken = require('./src/utils/generateToken');
const verifyRole = require('./src/middlewares/roleMiddleware');

function createMockReqRes({ method = 'GET', url = '/', headers = {}, body = null }) {
    let bodyBuffer = null;
    if (body !== null && body !== undefined) {
        bodyBuffer = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
        headers['content-length'] = bodyBuffer.length;
        if (!headers['content-type']) {
            headers['content-type'] = 'application/json';
        }
    }

    const req = bodyBuffer ? Readable.from([bodyBuffer]) : Readable.from([]);
    req.method = method;
    req.url = url;
    req.headers = Object.fromEntries(
        Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)])
    );
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = req.connection;

    const res = new (require('events').EventEmitter)();
    res.statusCode = 200;
    res._headers = {};
    res.setHeader = (k, v) => { res._headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => res._headers[k.toLowerCase()];
    res.writeHead = (status, headers = {}) => {
        res.statusCode = status;
        Object.entries(headers).forEach(([k, v]) => res.setHeader(k, v));
    };

    let responseData = '';
    const promise = new Promise((resolve) => {
        res.write = (chunk) => {
            responseData += chunk ? chunk.toString() : '';
            return true;
        };
        res.end = (chunk) => {
            if (chunk) responseData += chunk.toString();
            let parsedBody = responseData;
            try {
                parsedBody = JSON.parse(responseData);
            } catch (e) {}
            resolve({ statusCode: res.statusCode, headers: res._headers, body: parsedBody });
        };
    });

    return { req, res, promise };
}

async function simulate(options) {
    const { req, res, promise } = createMockReqRes(options);
    app.handle(req, res);
    return promise;
}

async function runTests() {
    let passed = 0;
    let failed = 0;

    const assert = (name, condition, details = '') => {
        if (condition) {
            console.log(` [PASS] ${name}`);
            passed++;
        } else {
            console.error(` [FAIL] ${name}: ${details}`);
            failed++;
        }
    };

    // 1. Root route
    const resRoot = await simulate({ method: 'GET', url: '/' });
    assert('Root endpoint returns 200', resRoot.statusCode === 200 && resRoot.body.success === true, JSON.stringify(resRoot));

    // 2. Health endpoint
    const resHealth = await simulate({ method: 'GET', url: '/health' });
    assert('Health endpoint returns healthy', resHealth.statusCode === 200 && resHealth.body.status === 'healthy', JSON.stringify(resHealth));

    // 3. 404 handler
    const res404 = await simulate({ method: 'GET', url: '/api/non-existent-endpoint' });
    assert('404 for unknown endpoint', res404.statusCode === 404 && res404.body.success === false, JSON.stringify(res404));

    // 4. Auth validation - empty register
    const resRegEmpty = await simulate({
        method: 'POST',
        url: '/api/auth/register',
        body: {}
    });
    assert('Register empty body returns 400', resRegEmpty.statusCode === 400 && resRegEmpty.body.message.includes('required'), JSON.stringify(resRegEmpty));

    // 5. Auth validation - short password
    const resRegShortPass = await simulate({
        method: 'POST',
        url: '/api/auth/register',
        body: { name: 'Test', email: 'test@example.com', password: '123' }
    });
    assert('Register short password returns 400', resRegShortPass.statusCode === 400 && resRegShortPass.body.message.includes('6 characters'), JSON.stringify(resRegShortPass));

    // 6. Auth validation - invalid email
    const resRegBadEmail = await simulate({
        method: 'POST',
        url: '/api/auth/register',
        body: { name: 'Test', email: 'not-an-email', password: 'password123' }
    });
    assert('Register bad email returns 400', resRegBadEmail.statusCode === 400 && resRegBadEmail.body.message.includes('valid email'), JSON.stringify(resRegBadEmail));

    // 7. Auth login - empty login
    const resLoginEmpty = await simulate({
        method: 'POST',
        url: '/api/auth/login',
        body: {}
    });
    assert('Login empty body returns 400', resLoginEmpty.statusCode === 400, JSON.stringify(resLoginEmpty));

    // 8. Protected route without token - Cart
    const resCartNoToken = await simulate({ method: 'GET', url: '/api/cart' });
    assert('Cart without token returns 401', resCartNoToken.statusCode === 401 && resCartNoToken.body.message.includes('no token provided'), JSON.stringify(resCartNoToken));

    // 9. Protected route with invalid token
    const resInvalidToken = await simulate({
        method: 'GET',
        url: '/api/cart',
        headers: { 'Authorization': 'Bearer invalid.token.value' }
    });
    assert('Invalid token returns 401', resInvalidToken.statusCode === 401 && resInvalidToken.body.message.includes('Invalid token'), JSON.stringify(resInvalidToken));

    // 10. Malformed JSON handling
    const resMalformedJson = await simulate({
        method: 'POST',
        url: '/api/auth/login',
        headers: { 'Content-Type': 'application/json' },
        body: '{"invalid-json'
    });
    assert('Malformed JSON returns 400', resMalformedJson.statusCode === 400 && resMalformedJson.body.message.includes('JSON'), JSON.stringify(resMalformedJson));

    // 11. Token generation & decoding
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key';
    const testToken = generateToken('user123', 'seller');
    const decodedToken = jwt.verify(testToken, process.env.JWT_SECRET);
    assert('Token generated and decoded successfully', decodedToken.id === 'user123' && decodedToken.role === 'seller');

    // 12. Role Middleware check - Allowed role
    let rolePassed = false;
    const buyerMiddleware = verifyRole('buyer');
    buyerMiddleware({ user: { role: 'buyer' } }, {}, () => { rolePassed = true; });
    assert('Role middleware allows authorized role', rolePassed === true);

    // 13. Role Middleware check - Denied role
    let roleDeniedStatus = null;
    let roleDeniedMsg = null;
    const sellerOnlyMiddleware = verifyRole('seller');
    const mockRes = {
        status: (code) => {
            roleDeniedStatus = code;
            return {
                json: (data) => { roleDeniedMsg = data.message; }
            };
        }
    };
    sellerOnlyMiddleware({ user: { role: 'buyer' } }, mockRes, () => {});
    assert('Role middleware blocks unauthorized role with 403', roleDeniedStatus === 403 && roleDeniedMsg.includes('Access denied'));

    // 14. Role Middleware check - Admin override
    let adminOverridePassed = false;
    sellerOnlyMiddleware({ user: { role: 'admin' } }, mockRes, () => { adminOverridePassed = true; });
    assert('Role middleware permits admin override', adminOverridePassed === true);

    // 15. Category ID validation
    const resBadCatId = await simulate({ method: 'GET', url: '/api/categories/invalid-id-format' });
    assert('Invalid Category ID returns 400', resBadCatId.statusCode === 400 && resBadCatId.body.message.includes('Invalid category ID format'));

    // 16. Product ID validation
    const resBadProdId = await simulate({ method: 'GET', url: '/api/products/not-an-objectid' });
    assert('Invalid Product ID returns 400', resBadProdId.statusCode === 400 && resBadProdId.body.message.includes('Invalid product ID format'));

    console.log(`\n========================================`);
    console.log(`Total tests passed: ${passed}/${passed + failed}`);
    console.log(`========================================`);
}

runTests().catch(console.error);
