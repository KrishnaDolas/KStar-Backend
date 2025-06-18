const express = require('express');
const router = express.Router();

//add the required controller functions
const { sendOperationalMemberLoginPassword ,operationalMemberLogin,operationalMemberDashboard, getAllAdvisoryMembers, getOrdersByAdvisoryMember, operationalMemberLogout, updateOrderStatus } = require('../controllers/operationalMemberController');



// send login password
router.post('/sendLoginPassword', sendOperationalMemberLoginPassword);

// operational admin login
router.post('/login', operationalMemberLogin);

// operational admin dashboard
router.get('/dashbord', operationalMemberDashboard);

// get all adviory members
router.get('/all-advisory-Members', getAllAdvisoryMembers);

// get placed orders by advisory member
router.post('/orders/:advisoryMemberId', getOrdersByAdvisoryMember);

// update order status
router.put('/update-orderStatus', updateOrderStatus);

// operational member logout
router.post('/logout',operationalMemberLogout);



module.exports = router;