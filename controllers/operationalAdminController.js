const dotenv = require("dotenv");
const bcrypt = require("bcrypt");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const bodyParser = require("body-parser");
const QRCode = require('qrcode');




const OperationalAdmin = require("../models/OperationalAdmin")
const { generateRandomPassword,transporter } = require("../Services/HelperFunction");

const advisoryAdminLoginPassword = require("../Mailtemplates/advisoryAdminLoginPassword");
// const OperationalMember = require("../models/OperationalMember");
const authenticateOperationalAdmin = require("../middleware/authenticateOperaationalAdmin");
const OperationalMember = require("../models/OperationalMember");
const authenticateOperationalAdminAndMember = require("../middleware/authenticateOperationalAdminAndMember");

const PlacedOrder = global.PlacedOrder || require("../server");
const CustomerAddress = global.CustomerAddress || require("../server");





// Register a new operational admin
exports.registerOperationalAdmin = async (req, res) => {
    try {
        const { employmentId, fullName, dob, officialEmail } = req.body;

        // Check for existing operational Admin by employment ID or email
        const existingAdmin = await OperationalAdmin.findOne({
            $or: [{ employmentId }, { officialEmail }],
        });

        // If Employment ID or Email is already registered
        if (existingAdmin) {
            return res.status(400).json({ message: "Employment ID or Email is already registered" });
        }

        // ✅ Create a new instance of OperationalAdmin
        const newAdmin = new OperationalAdmin({
            employmentId,
            fullName,
            dob,
            officialEmail,
        });

        // Save the new Operational Admin to the database
        await newAdmin.save();

        // Respond with success message and registered admin details
        res.status(201).json({
            message: "Operational Admin registered successfully",
            admin: newAdmin, // ✅ Use `newAdmin` instead of overwriting `OperationalAdmin`
        });
    } catch (error) {
        // Handle server errors
        console.error("Error during Operational admin registration:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
};



// Send Login Password for Operational Admin

exports.sendOperationalAdminLoginPassword = async (req, res) => {

    try {
        const { officialEmail } = req.body;

        // Check if Operational Admin exists
        const admin = await OperationalAdmin.findOne({ officialEmail });
        if (!admin) {
            return res.status(400).json({ message: "Email is not registered" });
        }

        // Generate a random password
        const password = generateRandomPassword();
        const hashedPassword = await bcrypt.hash(password, 10);

        // Update the password in the database
        admin.password = hashedPassword;
        await admin.save();

        // Send email with the generated password
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: officialEmail,
            subject: "Your Operational Admin Login Password",
            html: advisoryAdminLoginPassword(password),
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


// Operational Admin Login
exports.operationalAdminLogin = async (req, res) => {

    try {
        const { officialEmail, password } = req.body;

        // Check for Operational Admin
        const admin = await OperationalAdmin.findOne({ officialEmail });
        if (!admin || !(await bcrypt.compare(password, admin.password))) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        // Check if login is disabled
        if (admin.isLoginDisabled) {
            return res.status(403).json({
                message: "Your account login has been disabled. Contact your admin.",
            });
        }

        // Generate JWT token
        const token = jwt.sign({ id: admin._id, email: admin.officialEmail },
            process.env.JWT_SECRET, { expiresIn: "8h" }
        );

        // Set cookie and respond
        res.cookie("operationalAdminSession", token, {
            httpOnly: true,
            secure: true,
            sameSite: "none",
            maxAge: 8 * 60 * 60 * 1000,
        });
        res.status(200).json({
            message: "Login successful",
            token,
            admin: {
                fullName: admin.fullName,
                officialEmail: admin.officialEmail,
                employmentId: admin.employmentId,
            },
        });
    } catch (error) {
        console.error("Error during operational admin login:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
}

// Operational Admin Dashboard

exports.operationalAdminDashboard = async (req, res) => {

    try {
        const token = req.cookies.operationalAdminSession;

        // Verify the token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const operationalAdmin = await OperationalAdmin.findById(decoded.id);

        if (!operationalAdmin) {
            return res.status(404).json({ message: "Operational Admin not found" });
        }

        // Return full admin details
        res.status(200).json({
            message: "Welcome to your dashboard",
            token,
            operationalAdmin: {
                id: operationalAdmin._id,
                employmentId: operationalAdmin.employmentId,
                fullName: operationalAdmin.fullName,
                dob: operationalAdmin.dob,
                officialEmail: operationalAdmin.officialEmail,
                isLoginDisabled: operationalAdmin.isLoginDisabled,
            },
        });
    } catch (error) {
        console.error("Error fetching Operational Admin dashboard:", error);
        res.status(500).json({ message: "Server error", error });
    }
}

//operational member register

exports.operationalMemberRegister = [
    authenticateOperationalAdmin,
    async (req, res) => {
        try {
            const { employmentId, fullName, dob, officialEmail, mobileNo } = req.body;

            // Check for existing Operational Member
            const existingMember = await OperationalMember.findOne({
                $or: [{ employmentId }, { officialEmail }],
            });

            if (existingMember) {
                return res
                    .status(400)
                    .json({ message: "Employment ID or Email is already registered" });
            }

            // Create new Operational Member
            const operationalMember = new OperationalMember({
                employmentId,
                fullName,
                dob,
                mobileNo,
                officialEmail,
            });

            await operationalMember.save();
            res.status(201).json({
                message: "Operational Member registered successfully",
                operationalMember,
            });
        } catch (error) {
            console.error("Error during operational member registration:", error);
            res.status(500).json({ message: "Server error. Please try again later." });
        }
    }
];


//operational member login toggle on and off
exports.operationalMemberLoginToggle = [
    authenticateOperationalAdmin,
    async (req, res) => {
        try {

            // Check for existing Operational Member
            const operationalMember = await OperationalMember.findById(req.params.id);

            if (!operationalMember) {
                return res.status(404).json({ message: "Operational Member not found" });
            }

            // Toggle login status
            operationalMember.isLoginDisabled = !operationalMember.isLoginDisabled;
            await operationalMember.save();

            res.status(200).json({
                message: "Operational Member login status updated",
                operationalMember,
            });
        } catch (error) {
            console.error("Error during login toggle:", error);
            res.status(500).json({ message: "Server error. Please try again later." });
        }
    }
];

//Get all operational members
exports.getAllOperationalMembers = [

    authenticateOperationalAdmin,
    async (req, res) => {
    try {
        // Fetch all Operational Members
        const operationalMembers = await OperationalMember.find({}, {
            password: 0,
            updatedAt: 0,
            __v: 0,
        }); // Exclude password from results

        res.status(200).json({
            message: "Operational Members fetched successfully",
            operationalMembers,
        });
    } catch (error) {
        console.error("Error fetching operational members:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
    }
    
];

//get orders by Operation member id

exports.getOrdersByOperationalMemberId = [
    authenticateOperationalAdmin,
    async (req, res) => {

        console.log("token");
        try {
            const { operationalMemberId } = req.params;
            const { startDate, endDate, page = 1, limit = 10 } = req.query;

            // Build query object
            let query = { operationalMemberId };

            // Apply date filter if provided
            if (startDate && endDate) {
                query.createdAt = {
                    $gte: new Date(startDate), // Convert to Date object
                    $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) // Include the end date
                };
            }

            // Fetch orders placed by the selected Operational Member with pagination 
            const orders = await PlacedOrder.find(query)
                .populate("customerId", "fullName mobileNumber alternateMobileNumber") // Get customer details
                .populate("advisoryMemberId", "fullName mobileNumber") // Get advisor details
                .populate("items.productId", "name price") // Fetch product details
                .sort({ updatedAt: -1 })
                .skip((page - 1) * limit)
                .limit(parseInt(limit))
                .lean(); // Convert Mongoose documents to plain JSON objects

            // Fetch customer addresses separately
            const customerIds = orders.map(order => order.customerId);
            const customerAddresses = await CustomerAddress.find({ customerId: { $in: customerIds } }).lean();

            // Create a map for quick lookup
            const addressMap = {};
            customerAddresses.forEach(address => {
                addressMap[address.customerId.toString()] = address;
            });

            // Format response as per your requirement
            const formattedOrders = orders.map(order => {
                const address = addressMap[order.customerId._id.toString()] || {}; // Get address if exists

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
                orders: formattedOrders,
                currentPage: page,
                totalPages: Math.ceil(formattedOrders.length / limit)
            });

        } catch (error) {
            console.error("Error fetching orders:", error);
            res.status(500).json({ message: "Error fetching orders" });
        }
    }
];

// operational Admin Logout
exports.operationalAdminLogout = async (req, res) => {
    try {
        // Clear the Operational Admin session cookie
        res.clearCookie("operationalAdminSession", {
            httpOnly: true,
            secure: true,
            sameSite: "none",
        });

        res.status(200).json({
            message: "Operational Admin logged out successfully",
        });
    } catch (error) {
        console.error("Error during logout:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
}

//get all placed orders by operational member
exports.trackOrders = [
    authenticateOperationalAdminAndMember,
    async (req, res) => {
        try {
            const { startDate, endDate, orderStatus } = req.query;

            
            // Fetch orders placed by all advisors
            let query = { advisoryMemberId: { $exists: true, $ne: null } };

            // Apply date filter if provided
            if (startDate && endDate) {
            query.createdAt = {
                $gte: new Date(startDate), // Convert to Date object
                $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) // Include the end date
            };
            }

            // Apply order status filter if provided
            if (orderStatus) {
            query.orderStatus = orderStatus;

            // console.log("orderStatus", orderStatus);
            }

            const orders = await PlacedOrder.find(query)
            .populate("customerId", "fullName mobileNumber alternate MobileNumber") // Get customer details
            .populate("advisoryMemberId", "fullName mobileNumber") // Get advisor details
            .populate("items.productId", "name price") // Fetch product details
            .sort({ updatedAt: -1 })
            .lean(); // Convert Mongoose documents to plain JSON objects

            // console.log("orders", orders);

            // Fetch customer addresses separately
            const customerIds = orders.map(order => order.customerId._id);
            // console.log("customerIds", customerIds);
            const customerAddresses = await CustomerAddress.find({ customerId: { $in: customerIds } }).lean();


            // console.log("customerAddresses", customerAddresses);
            // Create a map for quick lookup
            const addressMap = {};
            customerAddresses.forEach(address => {
                // console.log("address", address);
            addressMap[address.customerId.toString()] = address;
            });

            // Format response as per your requirement
            const formattedOrders = orders.map(order => {
            const address = addressMap[order.customerId._id.toString()] || {}; // Get address if exists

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

