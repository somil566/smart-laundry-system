const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const providerController = require('../controllers/providerController');
const orderController = require('../controllers/orderController');
const chatController = require('../controllers/chatController');
const operationsController = require('../controllers/operationsController');
const {
    verifyToken,
    optionalAuth,
    requireAdminGate,
    isProviderOrAdmin,
    isAdmin
} = require('../middleware/auth');
const { authRateLimiter, trackingRateLimiter } = require('../middleware/rateLimit');

// Session ID Issuance & Public Auth Providers
router.post('/auth/session', optionalAuth, authController.issueSession);
router.get('/auth/providers', authController.getAuthProvidersConfig);

// Customer Auth (Google, Email OTP, Password — Rate Limited)
router.post('/auth/google', authRateLimiter, optionalAuth, authController.googleCustomerAuth);
router.post('/auth/email-otp/request', authRateLimiter, authController.requestEmailOtp);
router.post('/auth/email-otp/verify', authRateLimiter, optionalAuth, authController.verifyEmailOtp);
router.post('/auth/signup', authRateLimiter, authController.customerSignup);
router.post('/auth/login', authRateLimiter, authController.customerLogin);
router.get('/auth/profile', verifyToken, authController.getCustomerProfile);
router.put('/auth/profile', verifyToken, authController.updateCustomerProfile);
router.post('/auth/addresses', verifyToken, authController.addAddress);
router.post('/auth/subscribe', verifyToken, authController.subscribePlan);

// Public Discovery & Session-Isolated Booking & Tracking
router.get('/public/providers', providerController.getPublicProviders);
router.get('/public/providers/:id', providerController.getProviderById);
router.post('/public/orders', optionalAuth, orderController.createPublicOrder);
router.get('/public/orders', optionalAuth, orderController.getCustomerOrders);
router.get('/public/orders/track/:query', trackingRateLimiter, optionalAuth, orderController.trackOrder);
router.post('/public/orders/:id/rate', optionalAuth, orderController.rateOrder);

// Real-Time Chat (Session Scoped for customers, Full access for encrypted admin)
router.get('/messages', optionalAuth, chatController.getMessages);
router.post('/messages', optionalAuth, chatController.sendMessage);

// Hidden Encrypted Admin & Service Provider Portal API
// Requests without matching ADMIN_SECRET_PATH + X-Admin-Gate receive 404
const adminPrefix = process.env.ADMIN_SECRET_PATH || '/ll-portal-secret';

router.post(`${adminPrefix}/login`, requireAdminGate, authRateLimiter, authController.adminLogin);
router.post(`${adminPrefix}/logout`, requireAdminGate, verifyToken, authController.adminLogout);
router.get(`${adminPrefix}/me`, requireAdminGate, verifyToken, isProviderOrAdmin, authController.getAdminSession);

router.get(`${adminPrefix}/stats`, requireAdminGate, verifyToken, isProviderOrAdmin, orderController.getAdminStats);
router.get(`${adminPrefix}/orders`, requireAdminGate, verifyToken, isProviderOrAdmin, orderController.getAllOrders);
router.put(`${adminPrefix}/orders/:id`, requireAdminGate, verifyToken, isProviderOrAdmin, orderController.updateOrderStatus);
router.delete(`${adminPrefix}/orders/:id`, requireAdminGate, verifyToken, isAdmin, orderController.deleteOrder);

router.post(`${adminPrefix}/providers`, requireAdminGate, verifyToken, isAdmin, providerController.createProvider);
router.put(`${adminPrefix}/providers/:id`, requireAdminGate, verifyToken, isProviderOrAdmin, providerController.updateProvider);

router.get(`${adminPrefix}/users`, requireAdminGate, verifyToken, isAdmin, authController.getUsers);
router.post(`${adminPrefix}/users`, requireAdminGate, verifyToken, isAdmin, authController.createUserByAdmin);
router.delete(`${adminPrefix}/users/:id`, requireAdminGate, verifyToken, isAdmin, authController.deleteUser);
router.get(`${adminPrefix}/audit-logs`, requireAdminGate, verifyToken, isAdmin, authController.getAuditLogs);
router.get(`${adminPrefix}/notifications`, requireAdminGate, verifyToken, isProviderOrAdmin, authController.getNotificationLogs);

router.get(`${adminPrefix}/inventory`, requireAdminGate, verifyToken, isProviderOrAdmin, operationsController.getInventory);
router.post(`${adminPrefix}/inventory`, requireAdminGate, verifyToken, isProviderOrAdmin, operationsController.createInventoryItem);
router.put(`${adminPrefix}/inventory/:id`, requireAdminGate, verifyToken, isProviderOrAdmin, operationsController.updateInventoryItem);
router.delete(`${adminPrefix}/inventory/:id`, requireAdminGate, verifyToken, isAdmin, operationsController.deleteInventoryItem);

router.get(`${adminPrefix}/machines`, requireAdminGate, verifyToken, isProviderOrAdmin, operationsController.getMachines);
router.post(`${adminPrefix}/machines`, requireAdminGate, verifyToken, isProviderOrAdmin, operationsController.createMachine);
router.put(`${adminPrefix}/machines/:id`, requireAdminGate, verifyToken, isProviderOrAdmin, operationsController.updateMachine);
router.delete(`${adminPrefix}/machines/:id`, requireAdminGate, verifyToken, isAdmin, operationsController.deleteMachine);

module.exports = router;
