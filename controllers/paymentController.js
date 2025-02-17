
const TransactionDetails = require('../models/TransactionDetails')
const mongoose = require("mongoose");


exports.uploadTransactionsDetails = async (req, res) => {
    try {
        const { transactionId, customerId, screenshot } = req.body;

        // Validate required fields
        if ( !customerId || !screenshot) {
            return res.status(400).json({ message: "Missing required fields." });
        }

        // Check if transaction already exists
        const existingTransaction = await TransactionDetails.findOne({ transactionId });
        if (existingTransaction) {
            return res.status(400).json({ message: "Transaction ID already exists." });
        }

        // Validate Base64 image format
        if (!/^data:image\/(png|jpeg|jpg);base64,/.test(screenshot)) {
            return res.status(400).json({ message: "Invalid Base64 image format." });
        }

        // Create and save transaction details
        const newTransaction = new TransactionDetails({
            transactionId,
            customerId,
            screenshot, // Base64 stored directly (Not recommended for large images)
        });

        await newTransaction.save();

        res.status(201).json({
            message: "Transaction details uploaded successfully",
            transaction: newTransaction,
        });
    } catch (error) {
        console.error("Error uploading transaction details:", error);
        res.status(500).json({ message: "Error uploading transaction details." });
    }
};