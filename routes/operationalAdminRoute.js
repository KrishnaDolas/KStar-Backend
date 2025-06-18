const express = require('express');
const router = express.Router();

//add the required controller functions
const { registerOperationalAdmin,sendOperationalAdminLoginPassword ,operationalAdminLogin, operationalAdminDashboard, operationalAdminLogout, operationalMemberRegister, operationalMemberLoginToggle, getAllOperationalMembers, trackOrders, getOrdersByOperationalMemberId} = require('../controllers/operationalAdminController');

// register operational admin
router.post('/registerOperationalAdmin',  registerOperationalAdmin);

// send login password
router.post('/sendLoginPassword', sendOperationalAdminLoginPassword);

// operational admin login
router.post('/login', operationalAdminLogin);

// operational admin dashboard
router.get('/dashbord', operationalAdminDashboard);

// register operational member
router.post('/register-operational-member', operationalMemberRegister);

// operational member login toggle
router.patch('/toggle-login/:id', operationalMemberLoginToggle);

// Get all opertional Members
router.get('/operational-members', getAllOperationalMembers);

// Get orders by operational Members
router.post('/get-orders/:operationalMemberId', getOrdersByOperationalMemberId);

// get orderss by advisorss
router.post("/track-orders", trackOrders); 


//operational admin logout
router.post('/logout',operationalAdminLogout);

module.exports = router;