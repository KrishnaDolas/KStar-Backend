const express = require('express');
const logisticMemberController = require('../controllers/logisticMemberController');
const router = express.Router();

router.post('/register', logisticMemberController.registerLogisticMember);

router.post('/sendLoginPassword', logisticMemberController.sendLogisticMemberLoginPassword);

router.post('/login', logisticMemberController.logisticMemberLogin);

router.get('/dashboard', logisticMemberController.logisticMemberDashboard);

router.get('/logout', logisticMemberController.logisticMemberLogout);

module.exports = router;