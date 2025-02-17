const express = require('express');
const router = express.Router();

const { uploadTransactionsDetails } = require("../controllers/paymentController"); // ✅ Use object destructuring
const authenticateCustomer = require('../middleware/authenticateCustomer');

router.post('/uploadTransactionDetails', authenticateCustomer, uploadTransactionsDetails);

module.exports = router;

