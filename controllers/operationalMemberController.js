// Send Login Password for Operational Member

const dotenv = require("dotenv");
const bcrypt = require("bcrypt");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const bodyParser = require("body-parser");
const QRCode = require('qrcode');




const { generateRandomPassword,transporter } = require("../Services/HelperFunction");
const authenticateOperationalMember = require("../middleware/authenticateOperationalMember");
const OperationalMember = require("../models/OperationalMember");
const AdvisoryMember = require("../server");
const CustomerAddress = global.PlacedOrder || require("../server");
const PlacedOrder = global.PlacedOrder || require("../server");


const advisorymemberloginpassword = require("../Mailtemplates/advisorymemberloginpassword");

exports.sendOperationalMemberLoginPassword = async (req, res) => {

    try {
        const { officialEmail } = req.body;

        // Check if Operational Member exists
        const member = await OperationalMember.findOne({ officialEmail });
        if (!member) {
            return res.status(400).json({ message: "Email is not registered" });
        }

        // Generate a random password
        const password = generateRandomPassword();
        const hashedPassword = await bcrypt.hash(password, 10);

        // Update the password in the database
        member.password = hashedPassword;
        await member.save();

        // Send email with the generated password
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: officialEmail,
            subject: "Your Operational Member Login Password",
            html: advisorymemberloginpassword(password),
        };

        transporter.sendMail(mailOptions, (error) => {
            if (error) {
                console.error("Error sending email:", error);
                return res
                    .status(500)
                    .json({ message: "Error sending email. Please try again." });
            }
            res.status(200).json({
                message: "Password sent to your registered email",
            });
        });
    } catch (error) {
        console.error("Error during sending password:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }

}

// Operational Member Login
exports.operationalMemberLogin = async (req, res) => {

    try {
        const { officialEmail, password } = req.body;

        // Check for Operational Member
        const member = await OperationalMember.findOne({ officialEmail });
        if (!member || !(await bcrypt.compare(password, member.password))) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        // Check if login is disabled
        if (member.isLoginDisabled) {
            return res.status(403).json({
                message: "Your account login has been disabled. Contact your admin.",
            });
        }

        // Generate JWT token
        const token = jwt.sign({ id: member._id, email: member.officialEmail },
            process.env.JWT_SECRET, { expiresIn: "8h" }
        );

        // Set cookie and respond
        res.cookie("operationalMemberSession", token, {
            httpOnly: true,
            secure: true,
            sameSite: "none",
            maxAge: 8 * 60 * 60 * 1000,
        });
        res.status(200).json({
            message: "Login successful",
            token,
            member: {
                fullName: member.fullName,
                officialEmail: member.officialEmail,
                employmentId: member.employmentId,
            },
        });
    } catch (error) {
        console.error("Error during operational member login:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
}

// Operational Member Dashboard

exports.operationalMemberDashboard = async (req, res) => {

    try {
        const token = req.cookies.operationalMemberSession;

        // Verify the token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const operationalMember = await OperationalMember.findById(decoded.id);

        if (!operationalMember) {
            return res.status(404).json({ message: "Operational Member not found" });
        }

        // Return full member details
        res.status(200).json({
            message: "Welcome to your dashboard",
            token,
            operationalMember: {
                id: operationalMember._id,
                employmentId: operationalMember.employmentId,
                fullName: operationalMember.fullName,
                dob: operationalMember.dob,
                officialEmail: operationalMember.officialEmail,
                mobileNo: operationalMember.mobileNo,
                isLoginDisabled: operationalMember.isLoginDisabled,
            },
        });
    } catch (error) {
        console.error("Error fetching Operational Member dashboard:", error);
        res.status(500).json({ message: "Server error", error });
    }
}

// get all advisory members
exports.getAllAdvisoryMembers = [
    authenticateOperationalMember.authenticateAll,
     async (req, res) => {

        try {
            const advisoryMembers = await AdvisoryMember.find()
                .select("-password")
                .sort({ fullName: 1 });

            res.status(200).json({ advisoryMembers });
        } catch (error) {
            console.error("Error fetching Advisory Members:", error);
            res.status(500).json({ message: "Server error", error });
        }


}
]

exports.getOrdersByAdvisoryMember = [
    authenticateOperationalMember.authenticateOperationalMember,
    async (req, res) => {
        try {
            const { advisoryMemberId } = req.params;
            const { startDate, endDate } = req.query;

            // Validate advisoryMemberId
            if (!advisoryMemberId) {
                return res.status(400).json({ message: "Advisory Member ID is required" });
            }

            // Fetch orders placed by the specified advisor
            let query = { advisoryMemberId };

            // Apply date filter if provided
            if (startDate && endDate) {
                query.createdAt = {
                    $gte: new Date(startDate), // Convert to Date object
                    $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) // Include the end date
                };
            }

            const orders = await PlacedOrder.find(query)
                .populate("customerId", "fullName mobileNumber alternateMobileNumber") // Get customer details
                .populate("advisoryMemberId", "fullName mobileNumber") // Get advisor details
                .populate("items.productId", "name price") // Fetch product details
                .sort({ createdAt: -1 })
                .lean(); // Convert Mongoose documents to plain JSON objects

            // Fetch customer addresses separately
            const customerIds = orders.map(order => order.customerId._id);
            const customerAddresses = await CustomerAddress.find({ customerId: { $in: customerIds } }).lean();

            // Create a map for quick lookup
            const addressMap = {};
            customerAddresses.forEach(address => {
                addressMap[address.customerId.toString()] = address;
            });

            console.log("Address Map:", addressMap); // Debugging line to check address mapping

            // Format response as per your requirement
            const formattedOrders = orders.map(order => {
                const address = addressMap[order.customerId._id.toString()] || {}; // Get address if exists

                console.log("Order Address:", address); // Debugging line to check address for each order

                return {
                    orderId: order.orderId,
                    orderDate: order.createdAt,
                    advisorName: order.advisoryMemberId?.fullName || "N/A",
                    customerName: order.customerId?.fullName || "N/A",
                    customerMobile: order.customerId?.mobileNumber || "N/A",
                    alternateMobile: order.customerId?.alternateMobileNumber || "N/A",
                    village: address.village || "N/A",
                    taluka: address.taluka || "N/A",
                    district: address.district || "N/A",
                    pincode: address.pincode || "N/A",
                    nearbyLocation: address.nearbyLocation || "N/A",
                    postOffice: address.postOffice || "N/A",
                    products: order.items.map(item => ({
                        productName: item.productName,
                        quantity: item.quantity
                    })),
                    totalAmount: order.totalAmount,
                    discountAmount: order.discountAmount || 0, // Assuming discount is part of schema
                    finalAmount: order.totalAmount - (order.discountAmount || 0),
                    status: order.orderStatus
                };
            });

            res.status(200).json({
                message: "Orders fetched successfully",
                totalOrders: formattedOrders.length,
                orders: formattedOrders
            });

        } catch (error) {
            console.error("Error fetching orders:", error);
            res.status(500).json({ message: "Error fetching orders" });
        }
    }
];

// orders status update api

exports.updateOrderStatus = [
    authenticateOperationalMember.authenticateOperationalMember,
    async (req, res) => {
        try {
            const { orderId, status } = req.body;

            const operationalMemberId = req.operationalMemberId;

            // Validate orderId and status
            if (!orderId || !status) {
            return res.status(400).json({ message: "Order ID and status are required" });
            }

            // Check if status is valid
            const validStatuses = [
            "Order Placed",
            "Order Confirmed",
            "Order Cancelled",
            "Ready to Ship",
            "Delivered",
            "Return",
            ];
            if (!validStatuses.includes(status)) {
            return res.status(400).json({ message: "Invalid order status" });
            }

            // Check if order exists
            const order = await PlacedOrder.findOne({ orderId });
            if (!order) {
            return res.status(404).json({ message: "Order not found" });
            }

            // Update order status
            order.orderStatus = status;
            order.operationalMemberId = operationalMemberId;
            await order.save();

            res.status(200).json({ message: "Order status updated successfully" });

        } catch (error) {
            console.error("Error updating order status:", error);
            res.status(500).json({ message: "Error updating order status" });
        }
    }
];

// operation member logout
exports.operationalMemberLogout = async (req, res) => {
    try {
        res.clearCookie("operationalMemberSession", {
            httpOnly: true,
            secure: true,
            sameSite: "none",
        });
        res.status(200).json({ message: "Logout Successful !" });
    } catch (error) {
        console.error("Error during operational member logout:", error);
        res.status(500).json({ message: "Server error please try again later on the same interview in the lawn" });
    }
}

