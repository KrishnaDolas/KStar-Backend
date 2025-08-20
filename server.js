// ======================
// Import Dependencies
// ======================
const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const cors = require("cors");
const bcrypt = require("bcrypt");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const bodyParser = require("body-parser");
const QRCode = require('qrcode');


// ======================
// Import Mail Templates
// ======================

const advisorymemberloginpassword = require("./Mailtemplates/advisorymemberloginpassword");
const advisoryAdminLoginPassword = require("./Mailtemplates/advisoryAdminLoginPassword");
const vendorRegistrationAcknowledgment = require("./Mailtemplates/vendorRegistrationAcknowledgment");
const vendorAdminLoginPassword = require("./Mailtemplates/vendorAdminLoginPassword");
const vendorMemberRegistrationApproved = require("./Mailtemplates/vendorMemberRegistrationApproved");
const vendorMemberRegistrationRejected = require("./Mailtemplates/vendorMemberRegistrationRejected");
const authenticateAdvisoryMember = require("./middleware/authenticateAdvisoryMember");

// ======================
// Load Environment Variables
// ======================
dotenv.config({ path: __dirname + '/.env' });

// ======================
// Initialize Express App
// ======================
const app = express();

// ======================
// Initialize Body Parser
// ======================
app.use(bodyParser.json({ limit: "100mb" }));
app.use(bodyParser.urlencoded({ extended: true, limit: "100mb" }));

// ======================
// Middleware
// ======================
app.use(
    cors({
        origin: ["https://kisaanstar.com", "https://www.kisaanstar.com/", "http://localhost:3000"],
        credentials: true,
    })
);

app.use(express.json());
app.use(cookieParser());

// ======================
// Database Connection
// ======================
mongoose
    .connect(process.env.MONGO_URI)
    .then(() => console.log("MongoDB connected" + process.env.MONGO_URI))
    .catch((err) => console.error("Database connection error:", err));

// Helper function to generate random password
const generateRandomPassword = () => {
    const chars =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let password = "KSP_";
    for (let i = 0; i < 24; i++) {
        password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
};

const generateCustomerPassword = () => {
    const randomNumber = Math.floor(10000 + Math.random() * 90000);
    return `KSP${randomNumber}`;
};

// ======================
// SMTP Configuration
// ======================

console.log("SMTP Host:", process.env.SMTP_HOST);
console.log("SMTP Port:", process.env.SMTP_PORT);

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: process.env.SMTP_PORT === "465",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

transporter.verify((error, success) => {
    if (error) {
        console.error("SMTP configuration error:", error);
    } else {
        console.log("SMTP transporter is ready");
    }
});

//======================== =================//
//           Generate QR api
//======================== =================//


// const generateQR = async (upiId, amount, orderId) => {
//     const upiLink = `upi://pay?pa=${upiId}&pn=Merchant&am=${amount}&cu=INR&tn=Order-${orderId}`;
//     return await QRCode.toDataURL(upiLink);
// };

app.post("/api/generate-qr", async (req, res) => {
    try {
        const { amount, customerName } = req.body;
        const upiId = process.env.UPI_ID;

        if (!amount || !customerName) {
            return res.status(400).json({ message: "Missing required fields: upiId, amount, customerName" });
        }

        const upiLink = `upi://pay?pa=${upiId}&pn=Merchant&am=${amount}&cu=INR&tn=Order-${customerName}`;
        const qrCodeUrl = await QRCode.toDataURL(upiLink);

        res.json({ qrCode: qrCodeUrl, upiLink });
    } catch (error) {
        console.error("QR Code Generation Error:", error);
        res.status(500).json({ message: "Failed to generate QR code" });
    }
});


// ====================== ====================== \\
//           Customer Section Start              \\
// ====================== ====================== \\

// ======================
// Customer Schema and Model
// ======================

const customerSchema = new mongoose.Schema({
    fullName: {
        type: String,
        required: true,
        minlength: 7,
    },
    mobileNumber: {
        type: String,
        required: true,
        unique: true,
        match: /^[0-9]{10}$/,
    },
    password: {
        type: String,
        required: true,
    },
    alternateMobileNumber: {
        type: String,
        default: "NA",
    },
    registeredBy: {
        type: String,
        default: "Registered by self",
    },
}, { timestamps: true });

const Customer = mongoose.model("Customer", customerSchema);

// ======================
// Routes (Customer Registration)
// ======================

app.post("/api/customers/register", async(req, res) => {
    try {
        const { fullName, mobileNumber, password, advisorName } = req.body;

        // Validation: Check if mobile number is already registered
        const existingCustomer = await Customer.findOne({ mobileNumber });
        if (existingCustomer) {
            return res
                .status(400)
                .json({ message: "Mobile number already registered" });
        }

        // Validation: Check full name length
        if (fullName.length < 7) {
            return res
                .status(400)
                .json({ message: "Full name must be at least 7 characters" });
        }

        // Validation: Check mobile number format
        if (!/^[0-9]{10}$/.test(mobileNumber)) {
            return res
                .status(400)
                .json({ message: "Mobile number must be exactly 10 digits" });
        }

        // Hash and salt the password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // If an advisorName is provided, save it in the registeredBy field
        const registeredBy = advisorName || "Registered by self";

        // Create a new customer
        const newCustomer = new Customer({
            fullName,
            mobileNumber,
            password: hashedPassword,
            registeredBy, // Store the advisor's name or "Registered by self"
        });

        // Save the customer to the database
        await newCustomer.save();
        res.status(201).json({ message: "Customer registered successfully" });
    } catch (error) {
        console.error("Error during registration:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Routes (Customer Login)
// ======================

app.post("/api/customers/login", async(req, res) => {
    try {
        const { mobileNumber, password } = req.body;

        // Find customer by mobile number
        const customer = await Customer.findOne({ mobileNumber });
        if (!customer) {
            return res
                .status(400)
                .json({ message: "Invalid mobile number or password" });
        }

        // Compare passwords
        const isPasswordValid = await bcrypt.compare(password, customer.password);
        if (!isPasswordValid) {
            return res
                .status(400)
                .json({ message: "Invalid mobile number or password" });
        }

        // Generate JWT token
        const token = jwt.sign({ id: customer._id, mobileNumber: customer.mobileNumber },
            process.env.JWT_SECRET, { expiresIn: "2h" }
        );

        // Set cookie for session

        res.cookie("customerSession", token, {
            httpOnly: true,
            secure: true,
            sameSite: "none",
            maxAge: 8 * 60 * 60 * 1000,
        });

        res.status(200).json({ message: "Login successful", token });
    } catch (error) {
        console.error("Error during login:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Routes (Customer Dashboard)
// ======================

app.get("/api/customers/dashboard", async(req, res) => {
    try {
        const token = req.cookies.customerSession; // Get token from cookies

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Fetch customer details
        const customer = await Customer.findById(decoded.id);

        if (!customer) {
            return res.status(404).json({ message: "Customer not found" });
        }

        // Fetch customer address details
        const customerAddress = await CustomerAddress.findOne({
            customerId: decoded.id,
        });

        // Define default blank address
        const defaultAddress = {
            village: "",
            nearbyLocation: "",
            pincode: "",
            postOffice: "",
            state: "",
            taluka: "",
            district: "",
        };

        // Fetch customer farming details
        const customerFarmingDetails = await CustomerFarmingDetails.findOne({
            customerId: decoded.id,
        });

        // Define default blank farming details
        const defaultFarmingDetails = {
            sourceOfIrrigation: [],
            landAcquisition: "",
            kisaanstarInfo: "",
            crop: [],
            animalHusbandry: [],
        };

        // If farming details not found, use default values
        const farmingDetails = customerFarmingDetails || defaultFarmingDetails;

        res.status(200).json({
            message: "Welcome to your dashboard",
            customer: {
                customer_id: customer._id,
                fullName: customer.fullName,
                mobileNumber: customer.mobileNumber,
                alternateMobileNumber: customer.alternateMobileNumber,
                registrationDate: customer._id.getTimestamp(),
                registeredBy: customer.registeredBy, // Show if registered by self or by advisor
            },
            address: customerAddress || defaultAddress, // Return fetched address or blank fields
            farmingDetails: farmingDetails, // Include farming details in the response
            token: token, // Send token back in response (for frontend usage)
        });
    } catch (error) {
        console.error("Error during dashboard access:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Customer Update History Schema
// ======================
const customerUpdateHistorySchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer", // Reference to the Customer model
        required: true,
    },
    updateHistory: [{
        updatedBy: {
            type: String, // Name or mobile number of the person who made the update
            required: true,
        },
        updateDetails: {
            type: String, // The details of the update
            required: true,
        },
        updatedAt: {
            type: Date,
            default: Date.now, // Timestamp when the update occurred
        },
    }, ],
});

const CustomerUpdateHistory = mongoose.model(
    "CustomerUpdateHistory",
    customerUpdateHistorySchema
);

// ======================
// Route: Update Customer Details
// ======================

app.put("/api/customers/update", async(req, res) => {
    try {
        const token = req.cookies.customerSession;

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied" });
        }

        // Extract the editor's ID from the token
        const editorId = decoded.id;

        // Fetch the editor's details from the database
        const editor = await Customer.findById(editorId);
        if (!editor) {
            return res
                .status(404)
                .json({ message: "Editor not found. Cannot update profile." });
        }

        // Extract customer ID from the token (assuming customer edits their own profile)
        const customerId = decoded.id;

        // Find the customer in the database
        const customer = await Customer.findById(customerId);
        if (!customer) {
            return res.status(404).json({ message: "Customer not found" });
        }

        // Extract updated details from the request body
        const { fullName, alternateMobileNumber } = req.body;

        // Validation for fullName
        if (fullName && fullName.length < 7) {
            return res
                .status(400)
                .json({ message: "Full name must be at least 7 characters" });
        }

        // Update the customer's details
        let updateDetails = [];
        if (fullName) {
            customer.fullName = fullName;
            updateDetails.push(`Full Name updated to ${fullName}`);
        }

        if (alternateMobileNumber) {
            customer.alternateMobileNumber = alternateMobileNumber;
            updateDetails.push(
                `Alternate Mobile Number updated to ${alternateMobileNumber}`
            );
        }

        // Save the updated customer to the database
        await customer.save();

        // Check if update history exists for the customer, if not create it
        let updateHistory = await CustomerUpdateHistory.findOne({
            customerId: customer._id,
        });

        if (!updateHistory) {
            updateHistory = new CustomerUpdateHistory({
                customerId: customer._id,
                updateHistory: [],
            });
        }

        // Push the update details into the update history array
        updateHistory.updateHistory.push({
            updatedBy: editor.fullName, // Use the name of the editor instead of the mobile number
            updateDetails: updateDetails.join(", "), // Concatenate all update details
        });

        // Save the update history
        await updateHistory.save();

        res.status(200).json({
            message: "Customer details updated successfully",
            customer: {
                fullName: customer.fullName,
                alternateMobileNumber: customer.alternateMobileNumber,
                registrationDate: customer.createdAt,
                registeredBy: customer.registeredBy,
                updateHistory: updateHistory.updateHistory, // Include the update history in the response
            },
        });
    } catch (error) {
        console.error("Error updating customer details:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Customer Address Schema and Model
// ======================
const customerAddressSchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer", // Reference to the Customer model
        required: true,
    },

    village: {
        type: String,
        // required: true,
    },
    nearbyLocation: {
        type: String,
        // required: true,
    },
    pincode: {
        type: String,
        // required: true,
        match: /^[0-9]{5,6}$/, // Validate 5 or 6 digit pincode
    },
    postOffice: {
        type: String,
        // required: true,
    },
    state: {
        type: String,
        // required: true,
    },
    taluka: {
        type: String,
        // required: true,
    },
    district: {
        type: String,
        // required: true,
    },
});

const CustomerAddress = mongoose.model(
    "CustomerAddress",
    customerAddressSchema
);


// ✅ Register the Model in Global Scope
global.CustomerAddress = CustomerAddress;
// ======================
// Address Update History Schema
// ======================
const addressUpdateHistorySchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer", // Reference to the Customer model
        required: true,
    },
    updateHistory: [{
        updatedBy: {
            type: String, // Name or mobile number of the person who made the update
            required: true,
        },
        updateDetails: {
            type: String, // The details of the update
            required: true,
        },
        updatedAt: {
            type: Date,
            default: Date.now, // Timestamp when the update occurred
        },
    }, ],
});

const AddressUpdateHistory = mongoose.model(
    "AddressUpdateHistory",
    addressUpdateHistorySchema
);

// ======================
// Route: Add Customer Address
// ======================
app.post("/api/customers/address", async(req, res) => {
    try {
        const token = req.cookies.customerSession;

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Extract customerId from the token
        const customerId = decoded.id;

        // Validate request body
        const {
            village,
            nearbyLocation,
            pincode,
            postOffice,
            state,
            taluka,
            district,
        } = req.body;
        if (!village ||
            !nearbyLocation ||
            !pincode ||
            !postOffice ||
            !state ||
            !taluka ||
            !district
        ) {
            return res
                .status(400)
                .json({ message: "Please provide all required fields" });
        }

        // Check if the customer already has an address
        const existingAddress = await CustomerAddress.findOne({ customerId });

        if (existingAddress) {
            // If the customer already has an address, return an error
            return res.status(400).json({
                message: "Customer already has an address. You cannot add more than one address.",
            });
        }

        // If no address exists, create a new one
        const newAddress = new CustomerAddress({
            customerId,
            village,
            nearbyLocation,
            pincode,
            postOffice,
            state,
            taluka,
            district,
        });

        // Save the new address
        await newAddress.save();

        res.status(201).json({
            message: "Address added successfully",
            address: newAddress,
        });
    } catch (error) {
        console.error("Error adding address:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Update Customer Address with History
// ======================
app.put("/api/customers/address", async(req, res) => {
    try {
        const token = req.cookies.customerSession;

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied" });
        }

        // Extract the editor's ID from the token
        const editorId = decoded.id;

        // Fetch the editor's details from the database
        const editor = await Customer.findById(editorId);
        if (!editor) {
            return res
                .status(404)
                .json({ message: "Editor not found. Cannot update address." });
        }

        // Extract customer ID from the token (assuming customer edits their own address)
        const customerId = decoded.id;

        // Find the customer address in the database
        const existingAddress = await CustomerAddress.findOne({ customerId });
        if (!existingAddress) {
            return res
                .status(404)
                .json({ message: "No address found for this customer." });
        }

        // Extract updated address details from the request body
        const {
            village,
            nearbyLocation,
            pincode,
            postOffice,
            state,
            taluka,
            district,
        } = req.body;

        // Initialize the array to store update details
        let updateDetails = [];

        if (village && village !== existingAddress.village) {
            existingAddress.village = village;
            updateDetails.push(`Village updated to ${village}`);
        }
        if (nearbyLocation && nearbyLocation !== existingAddress.nearbyLocation) {
            existingAddress.nearbyLocation = nearbyLocation;
            updateDetails.push(`Nearby Location updated to ${nearbyLocation}`);
        }
        if (pincode && pincode !== existingAddress.pincode) {
            existingAddress.pincode = pincode;
            updateDetails.push(`Pincode updated to ${pincode}`);
        }
        if (postOffice && postOffice !== existingAddress.postOffice) {
            existingAddress.postOffice = postOffice;
            updateDetails.push(`Post Office updated to ${postOffice}`);
        }
        if (state && state !== existingAddress.state) {
            existingAddress.state = state;
            updateDetails.push(`State updated to ${state}`);
        }
        if (taluka && taluka !== existingAddress.taluka) {
            existingAddress.taluka = taluka;
            updateDetails.push(`Taluka updated to ${taluka}`);
        }
        if (district && district !== existingAddress.district) {
            existingAddress.district = district;
            updateDetails.push(`District updated to ${district}`);
        }

        // If no fields are updated, return an error message
        if (updateDetails.length === 0) {
            return res
                .status(400)
                .json({ message: "No changes detected in the address" });
        }

        // Save the updated address
        await existingAddress.save();

        // Check if address update history exists for the customer, if not create it
        let addressUpdateHistory = await AddressUpdateHistory.findOne({
            customerId: customerId,
        });
        if (!addressUpdateHistory) {
            addressUpdateHistory = new AddressUpdateHistory({
                customerId: customerId,
                updateHistory: [],
            });
        }

        // Push the update details into the update history array
        addressUpdateHistory.updateHistory.push({
            updatedBy: editor.fullName, // Use the name of the editor (could be mobile number if needed)
            updateDetails: updateDetails.join(", "), // Concatenate all update details
        });

        // Save the address update history
        await addressUpdateHistory.save();

        // Respond with success message and updated address
        res.status(200).json({
            message: "Customer address updated successfully",
            address: existingAddress,
            updateHistory: addressUpdateHistory.updateHistory, // Include the address update history in the response
        });
    } catch (error) {
        console.error("Error updating address:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

//====================================
// Nearby customer
//=====================================



// Authenticate customer, advisoryMember, or advisoryAdmin

const authenticateUser = (req, res, next) => {
    // Get token from cookies (customerSession, advisoryMemberSession, or advisoryAdminSession)
    const customerToken = req.cookies.customerSession;
    const advisoryMemberToken = req.cookies.advisoryMemberSession;
    const advisoryAdminToken = req.cookies.advisoryAdminSession;
    const opertionalMemberToken = req.cookies.operationalMemberSession;

    let token, userRole;

    if (customerToken) {
        token = customerToken;
        userRole = "customer";
    } else if (advisoryMemberToken) {
        token = advisoryMemberToken;
        userRole = "advisoryMember";
    } else if (advisoryAdminToken) {
        token = advisoryAdminToken;
        userRole = "advisoryAdmin";
    } else if (opertionalMemberToken) {
        token = opertionalMemberToken;
        userRole = "operationalMember";
    }
     else {
        return res.status(401).json({ message: "No token, authorization denied" });
    }

    // Verify the JWT token
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Attach user details to request object
        req.user = {
            _id: decoded.id,  // User ID
            role: userRole,   // Role (customer/advisoryMember/advisoryAdmin)
        };

        next(); // Continue to the next middleware or route handler
    } catch (err) {
        return res.status(401).json({ message: "Invalid token, authorization denied" });
    }
};



// ✅ Get Nearby Customers with Pagination
app.get("/api/customers/nearby/:customerId", authenticateUser, async (req, res) => {
    try {
        const { customerId } = req.params;
        let { offset = 0, limit = 10 } = req.query;

        // Convert query parameters to integers
        offset = parseInt(offset);
        limit = parseInt(limit);

        if (isNaN(offset) || offset < 0) offset = 0;
        if (isNaN(limit) || limit <= 0) limit = 10;

        // ✅ Find customer's address
        const customerAddress = await CustomerAddress.findOne({ customerId });
        if (!customerAddress) {
            return res.status(404).json({ message: "Customer address not found." });
        }

        const { pincode } = customerAddress;

        // ✅ Find nearby customers with pagination
        const nearbyCustomers = await CustomerAddress.find({ 
            pincode, 
            customerId: { $ne: customerId } 
        })
        .populate("customerId", "fullName name mobileNumber")
        .skip(offset)
        .limit(limit);

        // ✅ Count total matching customers
        const totalCustomers = await CustomerAddress.countDocuments({
            pincode,
            customerId: { $ne: customerId }
        });

        if (nearbyCustomers.length === 0) {
            return res.status(404).json({ message: "No nearby customers found for this pincode." });
        }

        res.status(200).json({
            message: "Nearby customers retrieved successfully",
            pincode,
            totalCustomers,
            offset,
            limit,
            nearbyCustomers
        });

    } catch (error) {
        console.error("Error fetching nearby customers:", error);
        res.status(500).json({ message: "Internal server error" });
    }
});



// ======================
// Customer Farming Details Schema and Model
// ======================
const customerFarmingDetailsSchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer", // Reference to the Customer model
        required: true,
    },
    sourceOfIrrigation: {
        type: [String], // Array to store multiple selected options
        default: [], // Default to an empty array
    },
    landAcquisition: {
        type: String, // Single value for land acquisition
    },
    kisaanstarInfo: {
        type: String, // Now storing the kisaanstar info as a string
    },
    crop: {
        type: [String], // Array to store multiple crops
        default: [],
    },
    animalHusbandry: {
        type: [String], // Array to store multiple options
        default: [],
    },
});

const CustomerFarmingDetails = mongoose.model(
    "CustomerFarmingDetails",
    customerFarmingDetailsSchema
);

// ======================
// Farming Details Update History Schema and Model
// ======================
const farmingDetailsUpdateHistorySchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer", // Reference to the Customer model
        required: true,
    },
    updateHistory: [{
        updatedBy: {
            type: String, // Name or identifier of the person who made the update
            required: true,
        },
        updateDetails: {
            type: String, // The details of the update
            required: true,
        },
        updatedAt: {
            type: Date,
            default: Date.now, // Timestamp when the update occurred
        },
    }, ],
});

const FarmingDetailsUpdateHistory = mongoose.model(
    "FarmingDetailsUpdateHistory",
    farmingDetailsUpdateHistorySchema
);

// ======================
// Route: Add Customer Farming Details
// ======================
app.post("/api/customers/farming-details", async(req, res) => {
    try {
        const token = req.cookies.customerSession; // Get token from cookies

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Fetch customer ID from the token
        const customerId = decoded.id;

        // Check if farming details already exist for this customer
        const existingFarmingDetails = await CustomerFarmingDetails.findOne({
            customerId,
        });

        if (existingFarmingDetails) {
            return res.status(400).json({
                message: "Farming details already exist. Please use the PUT API to update.",
            });
        }

        // Extract farming details from the request body
        const {
            sourceOfIrrigation,
            landAcquisition,
            kisaanstarInfo,
            crop,
            animalHusbandry,
        } = req.body;

        // Create new farming details
        const farmingDetails = new CustomerFarmingDetails({
            customerId,
            sourceOfIrrigation,
            landAcquisition,
            kisaanstarInfo,
            crop,
            animalHusbandry,
        });

        // Save the new farming details
        await farmingDetails.save();

        res.status(201).json({
            message: "Farming details added successfully",
            farmingDetails,
        });
    } catch (error) {
        console.error("Error adding farming details:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Update Customer Farming Details with History
// ======================
app.put("/api/customers/farming-details", async(req, res) => {
    try {
        const token = req.cookies.customerSession;

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied" });
        }

        // Extract editor ID from the token
        const editorId = decoded.id;

        // Fetch editor details
        const editor = await Customer.findById(editorId);
        if (!editor) {
            return res
                .status(404)
                .json({ message: "Editor not found. Cannot update farming details." });
        }

        // Extract customer ID from the token (assuming customer edits their own farming details)
        const customerId = decoded.id;

        // Find existing farming details in the database
        let farmingDetails = await CustomerFarmingDetails.findOne({ customerId });
        if (!farmingDetails) {
            return res
                .status(404)
                .json({ message: "No farming details found for this customer." });
        }

        // Extract updated farming details from the request body
        const {
            sourceOfIrrigation,
            landAcquisition,
            kisaanstarInfo,
            crop,
            animalHusbandry,
        } = req.body;

        // Initialize array to store update details
        let updateDetails = [];

        if (
            sourceOfIrrigation &&
            !arraysAreEqual(sourceOfIrrigation, farmingDetails.sourceOfIrrigation)
        ) {
            farmingDetails.sourceOfIrrigation = sourceOfIrrigation;
            updateDetails.push(
                `Source of Irrigation updated to: ${sourceOfIrrigation.join(", ")}`
            );
        }
        if (landAcquisition && landAcquisition !== farmingDetails.landAcquisition) {
            farmingDetails.landAcquisition = landAcquisition;
            updateDetails.push(`Land Acquisition updated to: ${landAcquisition}`);
        }
        if (kisaanstarInfo && kisaanstarInfo !== farmingDetails.kisaanstarInfo) {
            farmingDetails.kisaanstarInfo = kisaanstarInfo;
            updateDetails.push(`Kisaanstar Info updated to: ${kisaanstarInfo}`);
        }
        if (crop && !arraysAreEqual(crop, farmingDetails.crop)) {
            farmingDetails.crop = crop;
            updateDetails.push(`Crop updated to: ${crop.join(", ")}`);
        }
        if (
            animalHusbandry &&
            !arraysAreEqual(animalHusbandry, farmingDetails.animalHusbandry)
        ) {
            farmingDetails.animalHusbandry = animalHusbandry;
            updateDetails.push(
                `Animal Husbandry updated to: ${animalHusbandry.join(", ")}`
            );
        }

        // If no fields are updated, return an error message
        if (updateDetails.length === 0) {
            return res
                .status(400)
                .json({ message: "No changes detected in farming details" });
        }

        // Save updated farming details
        await farmingDetails.save();

        // Check if farming details update history exists for the customer, if not create it
        let farmingDetailsUpdateHistory = await FarmingDetailsUpdateHistory.findOne({
            customerId,
        });
        if (!farmingDetailsUpdateHistory) {
            farmingDetailsUpdateHistory = new FarmingDetailsUpdateHistory({
                customerId,
                updateHistory: [],
            });
        }

        // Push the update details into the update history array
        farmingDetailsUpdateHistory.updateHistory.push({
            updatedBy: editor.fullName, // Use the name of the editor
            updateDetails: updateDetails.join(", "), // Concatenate all update details
        });

        // Save the farming details update history
        await farmingDetailsUpdateHistory.save();

        // Respond with success message and updated details
        res.status(200).json({
            message: "Customer farming details updated successfully",
            farmingDetails,
            updateHistory: farmingDetailsUpdateHistory.updateHistory, // Include update history
        });
    } catch (error) {
        console.error("Error updating farming details:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// Helper function to compare two arrays
function arraysAreEqual(arr1, arr2) {
    if (arr1.length !== arr2.length) return false;
    return arr1.every((value, index) => value === arr2[index]);
}

// ======================
// Route: Get the All product
// ======================

app.get("/api/customers/get-products", async(req, res) => {
    try {
        // Fetch approved products
        const approvedProducts = await Product.find({ status: "approved",isActive:true },
            "-productBasedPrice -createdAt -updatedAt -__v -descriptionSecond -note  -productBannerImages -modeOfUse -productChemicalComposition -featuresAndBenefits -howToUse -doses -youtubeVideoLinks -faqs -productDescription"
        );

        if (approvedProducts.length === 0) {
            return res.status(200).json({
                message: "No approved products.",
            });
        }

        // Fetch stock details for the products
        const productIds = approvedProducts.map((product) => product._id);
        const stockDetails = await Stock.find({ productId: { $in: productIds } });

        // Map stock details to their respective products
        const productsWithStock = approvedProducts.map((product) => {
            const stock = stockDetails.find(
                (stockItem) => stockItem.productId.toString() === product._id.toString()
            );

            // Filter the productImages field to include only the first two images
            const filteredImages = product.productImages ?
                product.productImages.slice(0, 2) // Include only images with id 0 and 1
                :
                [];

            return {
                ...product.toObject(),
                stock: stock ?
                    {
                        stockListedForSell: stock.stockListedForSell,
                    } :
                    null,
                productImages: filteredImages,
            };
        });

        res.status(200).json({
            message: "Approved products fetched successfully.",
            products: productsWithStock,
        });
    } catch (error) {
        console.error("Error fetching approved products:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});


// ======================
// Route: Get Product by ID
// ======================
app.get("/api/customers/get-products/:id", async(req, res) => {
    try {
        const { id } = req.params;

        // Fetch product by ID and exclude specific fields
        const product = await Product.findOne({ _id: id, status: "approved",isActive:true },
            "-productBasedPrice -createdAt -updatedAt -__v"
        );

        if (!product) {
            return res.status(404).json({
                message: "Product not found or not approved or vendor login disabled.",
            });
        }

        // Fetch stock details for the product
        const stock = await Stock.findOne({ productId: id }); // Corrected query to use id

        // Include stock details if available
        const productWithStock = {
            ...product.toObject(),
            stock: stock ?
                {
                    stockListedForSell: stock.stockListedForSell,
                } :
                null,
        };

        res.status(200).json({
            message: "Product fetched successfully.",
            product: productWithStock,
        });
    } catch (error) {
        console.error("Error fetching product:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Cart Schema
// ======================
const cartSchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true,
    },
    items: [{
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        quantity: { type: Number, required: true },
    }, ],
}, { timestamps: true });

const Cart = mongoose.model("Cart", cartSchema);

// ======================
// Middleware: Authenticate Customer
// ======================
const authenticateCustomer = (req, res, next) => {
    const token = req.cookies.customerSession;

    // Check if the token exists
    if (!token) {
        return res.status(401).json({ message: "No token, authorization denied" });
    }

    // Verify the JWT token
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.customerId = decoded.id; // Attach customer ID to the request
        next();
    } catch (err) {
        return res
            .status(401)
            .json({ message: "Invalid token, authorization denied" });
    }
};




// ======================
// Schema: NotifyMe Schema
// ======================
const notifyMeSchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true,
    },
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true,
    },
    message: {
        type: String,
        default: "This product is out of stock. Please notify me when it's available.",
    },
    status: {
        type: String,
        enum: ["pending", "completed"],
        default: "pending",
    },
}, { timestamps: true });

const NotifyMe = mongoose.model("NotifyMe", notifyMeSchema);

// ======================
// Route: Notify Me
// ======================
app.post(
    "/api/customers/notify-me/:productId",
    authenticateCustomer,
    async(req, res) => {
        try {
            const { productId } = req.params;

            // Validate productId
            if (!productId) {
                return res.status(400).json({ message: "Product ID is required." });
            }

            // Check stock for the product
            const stock = await Stock.findOne({ productId });
            if (!stock) {
                return res.status(404).json({ message: "Product not found." });
            }

            if (stock.stockListedForSell > 0) {
                return res.status(400).json({
                    message: "Product is in stock. Notify Me is only applicable for out-of-stock products.",
                });
            }

            // Check for existing notify requests
            const existingNotification = await NotifyMe.findOne({
                customerId: req.customerId,
                productId,
            });

            if (existingNotification) {
                if (existingNotification.status !== "completed") {
                    return res.status(400).json({
                        message: "You have already requested to be notified for this product.",
                    });
                }
            }

            // Save the new notification request
            const notifyMe = new NotifyMe({
                customerId: req.customerId,
                productId,
                status: "pending", // Default to pending
            });
            await notifyMe.save();

            res.status(201).json({
                message: "Notification request has been recorded. You will be notified when the product is back in stock.",
            });
        } catch (error) {
            console.error("Error in Notify Me API:", error);
            res
                .status(500)
                .json({ message: "Server error. Please try again later." });
        }
    }
);

// ======================
// Route: Add to Cart
// ======================
app.post("/api/cart/add", authenticateCustomer, async(req, res) => {
    const { productId, quantity } = req.body;

    if (!productId || !quantity || quantity <= 0) {
        return res.status(400).json({ message: "Invalid product or quantity" });
    }

    try {
        // Fetch the stock details for the product
        const stock = await Stock.findOne({ productId });
        if (!stock) {
            return res.status(404).json({ message: "Product not found in stock" });
        }

        // Check if the quantity exceeds the stock available for sale
        if (quantity > stock.stockListedForSell) {
            return res.status(400).json({
                message: "Insufficient stock available",
                availableStock: stock.stockListedForSell,
            });
        }

        // Find or create the customer's cart
        let cart = await Cart.findOne({ customerId: req.customerId });
        if (!cart) {
            cart = new Cart({ customerId: req.customerId, items: [] });
        }

        // Check if the product already exists in the cart
        const existingItem = cart.items.find(
            (item) => item.productId.toString() === productId
        );
        if (existingItem) {
            // Update the quantity in the cart directly
            if (quantity > stock.stockListedForSell) {
                return res.status(400).json({
                    message: "Quantity exceeds available stock",
                    availableStock: stock.stockListedForSell,
                });
            }
            existingItem.quantity = quantity;
        } else {
            // Add the product to the cart
            cart.items.push({ productId, quantity });
        }

        // Save the cart
        await cart.save();

        res.status(200).json({ message: "Product added to cart", cart });
    } catch (error) {
        console.error("Error adding to cart:", error);
        res.status(500).json({ message: "Error adding to cart" });
    }
});

// ======================
// Route: View Cart
// ======================
app.get("/api/cart", authenticateCustomer, async(req, res) => {
    try {
        const cart = await Cart.findOne({ customerId: req.customerId }).populate(
            "items.productId",
            "productName productImages productBrandName toggleSell sellPrice MRP"
        );

        if (!cart || cart.items.length === 0) {
            return res.status(200).json({statusCode:0, message: "Cart is empty" });
        }

        const updatedItems = await Promise.all(
            cart.items.map(async(item) => {
                const stock = await Stock.findOne({ productId: item.productId._id });

                // Determine the price based on toggleSell
                const price = item.productId.toggleSell ?
                    item.productId.sellPrice :
                    item.productId.MRP;

                return {
                    productId: item.productId._id,
                    productName: item.productId.productName,
                    productBrandName: item.productId.productBrandName,
                    quantity: item.quantity,
                    price,
                    availableStock: stock ? stock.stockListedForSell : 0,
                    outOfStock: stock ? stock.stockListedForSell < item.quantity : true,
                    productImages: item.productId.productImages[0],
                };
            })
        );

        res
            .status(200)
            .json({ message: "Cart retrieved successfully", cart: updatedItems });
    } catch (error) {
        console.error("Error retrieving cart:", error);
        res.status(500).json({ message: "Error retrieving cart" });
    }
});

// ======================
// Route: Remove from Cart
// ======================
app.delete("/api/cart/remove", authenticateCustomer, async(req, res) => {
    const { productId } = req.body;

    if (!productId) {
        return res.status(400).json({ message: "Product ID is required" });
    }

    try {
        const cart = await Cart.findOne({ customerId: req.customerId });
        if (!cart) {
            return res.status(404).json({ message: "Cart not found" });
        }

        cart.items = cart.items.filter(
            (item) => item.productId.toString() !== productId
        );
        await cart.save();

        res.status(200).json({ message: "Product removed from cart", cart });
    } catch (error) {
        console.error("Error removing from cart:", error);
        res.status(500).json({ message: "Error removing from cart" });
    }
});

// ======================
// Route: Clear Cart
// ======================
app.delete("/api/cart/clear", authenticateCustomer, async(req, res) => {
    try {
        const cart = await Cart.findOne({ customerId: req.customerId });
        if (!cart) {
            return res.status(404).json({ message: "Cart not found" });
        }

        cart.items = [];
        await cart.save();

        res.status(200).json({ message: "Cart cleared successfully" });
    } catch (error) {
        console.error("Error clearing cart:", error);
        res.status(500).json({ message: "Error clearing cart" });
    }
});

// ======================
// Schema: Request Callback Schema
// ======================

const RequestCallbackSchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true,
    },
    cartDetails: [{
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        quantity: {
            type: Number,
            required: true,
            min: 1,
        },
    }, ],
    status: {
        type: String,
        enum: ["pending", "approved"],
        default: "pending",
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

const RequestCallback = mongoose.model(
    "RequestCallback",
    RequestCallbackSchema
);

// ======================
// Route: Request Callback
// ======================
app.post(
    "/api/customers/request-callback",
    authenticateCustomer,
    async(req, res) => {
        try {
            // Retrieve the customer's cart
            const cart = await Cart.findOne({ customerId: req.customerId }).populate(
                "items.productId"
            );

            if (!cart || cart.items.length === 0) {
                return res.status(400).json({
                    message: "Cart is empty. Add items to the cart before requesting a callback.",
                });
            }

            // Prepare cart details for the callback request
            const cartDetails = cart.items.map((item) => {
                const product = item.productId;

                // Validate product and quantity data
                if (!product ||
                    typeof item.quantity !== "number" ||
                    item.quantity <= 0
                ) {
                    throw new Error("Invalid cart data");
                }

                return {
                    productId: product._id,
                    quantity: item.quantity,
                };
            });

            // Create a new callback request
            const requestCallback = new RequestCallback({
                customerId: req.customerId,
                cartDetails,
            });
            await requestCallback.save();

            // Clear the cart after saving the callback request
            cart.items = [];
            await cart.save();

            res.status(201).json({
                message: "Your callback request has been submitted successfully, and your cart has been cleared.",
            });
        } catch (error) {
            if (error.message === "Invalid cart data") {
                res.status(400).json({
                    message: "Callback request failed due to invalid cart data.",
                });
            } else {
                console.error("Error in Request Callback API:", error);
                res
                    .status(500)
                    .json({ message: "Server error. Please try again later." });
            }
        }
    }
);

// ======================
// PlacedOrder Schema
// ======================
const placedOrderSchema = new mongoose.Schema({
    orderId: { type: String, required: true, unique: true },
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true,
    },
    items: [{
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        quantity: { type: Number, required: true },
        productName:{type:String},
    }, ],
    totalAmount: { type: Number, required: true },
    paymentMethod: {
        type: String,
        enum: ["COD", "Online"],
        default: "COD",
        required: true,
    },
    transactionId: {
        type: String,
        required: function() {
            return this.paymentMethod === "Online";
        },
    },
    orderStatus: {
        type: String,
        enum: [
            "Order Placed",
            "Order Confirmed",
            "Order Cancelled",
            "Ready to Ship",
            "Delivered",
            "Return",
        ],
        default: "Order Placed",
    },
    orderPlacedBy:{
        type:String,
        default:"By self"
    },
    advisoryMemberId:{
         type: mongoose.Schema.Types.ObjectId,
         ref: "AdvisoryMember",
    },
    operationalMemberId:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "OperationalMember",
   },
    createdAt: { type: Date, default: Date.now },
}, { timestamps: true });

const PlacedOrder = mongoose.model("PlacedOrder", placedOrderSchema);


// ✅ Register the Model in `global` Before Using Controllers
global.PlacedOrder = PlacedOrder;


const generateOrderId = async() => {
    let orderId;
    let exists = true;

    // Get current date in Indian Standard Time (IST)
    const indianDate = new Date().toLocaleString("en-US", {
        timeZone: "Asia/Kolkata",
    });
    const date = new Date(indianDate);
    const month = ("0" + (date.getMonth() + 1)).slice(-2); // Extract month (01-12)
    const year = date.getFullYear().toString().slice(-2); // Extract last 2 digits of year (e.g., 2025 -> 25)

    do {
        // Generate a 4-digit random number
        const randomNumber = Math.floor(1000 + Math.random() * 9000);
        orderId = `KS${month}${year}${randomNumber}`;

        // Check if the orderId already exists
        exists = await PlacedOrder.exists({ orderId });
    } while (exists);

    return orderId;
};

// ======================
// Route: Place Order
// ======================
app.post("/api/orders/place", authenticateCustomer, async(req, res) => {
    try {
        const { paymentMethod, transactionId, couponCode } = req.body;


        let orderPlacedBy ="By self";


        //cheack if the custormer provided valid and full address

        const customerAddress = await CustomerAddress.findOne({
            customerId: req.customerId,
        });
        if(!customerAddress || !customerAddress.village || !customerAddress.pincode || !customerAddress.taluka || !customerAddress.state || !customerAddress.district) {
            return res.status(400).json({ message: "Customer address is incomplete. Please provide a valid address." });
        }


        // let customerId ;
        // if(req.user.role==="advisoryMember"){
        //     const advisoryId = req.user._id;
        //     const advisoryMember = await AdvisoryMember.findById(req.user._id);
        //     console.log("advisor "+advisoryMember)
        //     orderPlacedBy = advisoryMember.fullName;
        //     console.log("orderPlacedBy "+orderPlacedBy);
        //      customerId=  req.body?.customerId;
        // }else{
        //     customerId= req.user._id;
        // }

        // Validate payment method
        if (!paymentMethod || !["COD", "Online"].includes(paymentMethod)) {
            return res.status(400).json({ message: "Invalid payment method." });
        }

        // Validate transactionId for online payment
        if (
            paymentMethod === "Online" &&
            (!transactionId || transactionId.trim() === "")
        ) {
            return res
                .status(400)
                .json({ message: "Transaction ID is required for online payment." });
        }

        // Retrieve the customer's cart
        const cart = await Cart.findOne({ customerId: req.customerId }).populate(
            "items.productId"
        );

        if (!cart || cart.items.length === 0) {
            return res
                .status(400)
                .json({ message: "Cart is empty, cannot place order." });
        }

        // Calculate total amount
        let totalAmount = 0;
        const items = cart.items.map((item) => {
            const product = item.productId;

            if (!product ||
                typeof product.MRP !== "number" ||
                typeof product.sellPrice !== "number" ||
                product.MRP <= 0
            ) {
                throw new Error("Invalid product or price data");
            }

            if (typeof item.quantity !== "number" || item.quantity <= 0) {
                throw new Error("Invalid quantity");
            }

            const price = product.toggleSell ? product.sellPrice : product.MRP;
            totalAmount += price * item.quantity;

            return {
                productId: product._id,
                quantity: item.quantity,
            };
        });

        // Apply coupon if provided
        if (couponCode) {
            const coupon = await Coupon.findOne({ code: couponCode });

            if (!coupon) {
                return res.status(400).json({ message: "Invalid coupon code." });
            }

            const currentDate = new Date();

            if (currentDate < coupon.validFrom || currentDate > coupon.validTo) {
                return res.status(400).json({
                    message: "This coupon is not valid during the current period.",
                });
            }

            if (coupon.usageCount >= coupon.maxUsages) {
                return res
                    .status(400)
                    .json({ message: "This coupon has exceeded its usage limit." });
            }

            // Deduct the discount from totalAmount
            totalAmount -= coupon.discountAmount;
            totalAmount = Math.max(totalAmount, 0);

            // Increment coupon usage count
            coupon.usageCount += 1;
            await coupon.save();
        }

        // Generate unique orderId
        const orderId = await generateOrderId();

        // Create the order
        const newOrder = new PlacedOrder({
            orderId,
            customerId: req.customerId,
            items,
            totalAmount,
            paymentMethod,
            orderPlacedBy,
            ...(paymentMethod === "Online" && { transactionId }),
            
        });

        // Update stock for each product
        for (const item of items) {
            const stock = await Stock.findOne({ productId: item.productId });

            if (!stock || stock.stockListedForSell < item.quantity) {
                throw new Error(`Insufficient stock for product ID: ${item.productId}`);
            }

            stock.stockListedForSell -= item.quantity;
            stock.totalStock = stock.stockOnHold + stock.stockListedForSell;
            await stock.save();
        }

        // Save the order
        await newOrder.save();

        // Clear the cart after placing the order
        cart.items = [];
        await cart.save();

        res.status(200).json({
            message: "Order placed successfully",
            order: newOrder,
            ...(couponCode && { couponApplied: couponCode }),
        });
    } catch (error) {
        if (error.message === "Invalid product or price data") {
            res.status(400).json({
                message: "Order placement failed due to invalid product or price data.",
            });
        } else if (error.message === "Invalid quantity") {
            res.status(400).json({
                message: "Order placement failed due to invalid quantity.",
            });
        } else if (error.message.startsWith("Insufficient stock")) {
            res.status(400).json({
                message: error.message,
            });
        } else {
            console.error("Error placing order:", error);
            res.status(500).json({ message: "Error placing order." });
        }
    }
});

//================================
// Route :Order place By the AdvisoryMember
//================================

app.post("/api/orders/place-by-advisor", authenticateUser, async (req, res) => {
    try {
        const { customerId, paymentMethod, transactionId, couponCode, orders } = req.body;

        if (!Array.isArray(orders)) {
            return res.status(400).json({ message: "Invalid request: orders must be an array." });
        }

        // Validate advisory member role
        const advisoryMember = await AdvisoryMember.findById(req.user._id);
        if (!advisoryMember) {
            return res.status(403).json({ message: "Unauthorized access." });
        }

        //cheack if the custormer provided valid and full address

        const customerAddress = await CustomerAddress.findOne({
            customerId: customerId,
        });
        if(!customerAddress || !customerAddress.village || !customerAddress.pincode || !customerAddress.taluka || !customerAddress.state || !customerAddress.district) {
            return res.status(400).json({ message: "Customer address is incomplete. Please provide a valid address." });
        }

        let orderPlacedBy = advisoryMember.fullName;
        let advisoryMemberId = advisoryMember._id;
        let placedOrders = []; // Store successfully placed orders
        let failedOrders = []; // Store failed orders with reason
        let items = [];
        let totalAmount = 0;

        for (const order of orders) {
            try {
                const { productId, quantity } = order;

                // Validate required fields
                if (!customerId || !productId || !quantity || quantity <= 0) {
                    failedOrders.push({ order, reason: "Invalid customerId, productId, or quantity." });
                    continue;
                }

                if (!paymentMethod || !["COD", "Online"].includes(paymentMethod)) {
                    failedOrders.push({ order, reason: "Invalid payment method." });
                    continue;
                }

                if (paymentMethod === "Online" && (!transactionId || transactionId.trim() === "")) {
                    failedOrders.push({ order, reason: "Transaction ID is required for online payment." });
                    continue;
                }

                // Fetch product details
                const product = await Product.findById(productId);
                if (!product) {
                    failedOrders.push({ order, reason: "Product not found." });
                    continue;
                }

                // Product name
                const productName = product.productName;

                // Calculate total amount
                const price = product.toggleSell ? product.sellPrice : product.MRP;
                totalAmount += price * quantity;

                // Apply coupon if provided
                if (couponCode) {
                    const coupon = await Coupon.findOne({ code: couponCode });

                    if (!coupon) {
                        failedOrders.push({ order, reason: "Invalid coupon code." });
                        continue;
                    }

                    const currentDate = new Date();
                    if (currentDate < coupon.validFrom || currentDate > coupon.validTo) {
                        failedOrders.push({ order, reason: "Coupon is not valid during this period." });
                        continue;
                    }

                    if (coupon.usageCount >= coupon.maxUsages) {
                        failedOrders.push({ order, reason: "Coupon has exceeded its usage limit." });
                        continue;
                    }

                    // Deduct the discount from totalAmount
                    totalAmount -= coupon.discountAmount;
                    totalAmount = Math.max(totalAmount, 0);

                    // Increment coupon usage count
                    coupon.usageCount += 1;
                    await coupon.save();
                }

                // Check stock availability
                const stock = await Stock.findOne({ productId });
                if (!stock || stock.stockListedForSell < quantity) {
                    failedOrders.push({ order, reason: `Insufficient stock for product ID: ${productId}` });
                    continue;
                }

                // Update items array
                items.push({ productId, quantity, productName });

                // Update stock
                stock.stockListedForSell -= quantity;
                stock.totalStock = stock.stockOnHold + stock.stockListedForSell;
                await stock.save();
            } catch (orderError) {
                console.error("Error processing order:", orderError);
                failedOrders.push({ order, reason: "Unexpected error while processing order." });
            }
        }

        // Generate unique orderId
        const orderId = await generateOrderId();

        console.log("items "+items);

        // Create the order
        const newOrder = new PlacedOrder({
            orderId,
            customerId,
            items:items,
            totalAmount,
            paymentMethod,
            orderPlacedBy,
            advisoryMemberId,
            ...(paymentMethod === "Online" && { transactionId }),
        });

        await newOrder.save();
        placedOrders.push(newOrder);

        return res.status(200).json({
            message: "Orders processed",
            placedOrders,
            failedOrders,
        });

    } catch (error) {
        console.error("Error placing orders by advisor:", error);
        res.status(500).json({ message: "Error placing orders. " + error });
    }
});














// ======================
// Coupon Schema
// ======================

const CouponSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true }, // Unique coupon code
    discountAmount: { type: Number, required: true }, // Discount amount
    validFrom: { type: Date, required: true }, // Start date of validity
    validTo: { type: Date, required: true }, // End date of validity
    maxUsages: { type: Number, required: true }, // Maximum times the coupon can be used
    usageCount: { type: Number, default: 0 }, // Tracks how many times the coupon has been used
    createdAt: { type: Date, default: Date.now }, // When the coupon was created
});

const Coupon = mongoose.model("Coupon", CouponSchema);

// ======================
// Route: Get All Coupons
// ======================
app.get("/api/customers/get-coupons", authenticateUser, async(req, res) => {
    try {
        // Fetch all coupons from the database
        const coupons = await Coupon.find().sort({ createdAt: -1 }); // Sort by latest created first

        // If no coupons are found
        if (coupons.length === 0) {
            return res.status(200).json({ message: "No coupons available.", coupons: [] });
        }

        // Return coupons
        res.status(200).json({
            message: "Coupons retrieved successfully.",
            coupons: coupons.map((coupon) => ({
                code: coupon.code,
                discountAmount: coupon.discountAmount,
                validFrom: coupon.validFrom,
                validTo: coupon.validTo,
                maxUsages: coupon.maxUsages,
                usageCount: coupon.usageCount,

            })),
        });
    } catch (error) {
        console.error("Error fetching coupons:", error);
        res.status(500).json({ message: "Error fetching coupons." });
    }
});



// ======================
// Route: Create a Coupon (this is get added to the Super Admin this as well as the coupon schema)
// ======================
app.post("/api/coupons/create", async(req, res) => {
    try {
        const { code, discountAmount, validFrom, validTo, maxUsages } = req.body;

        // Validate input
        if (!code || !discountAmount || !validFrom || !validTo || !maxUsages) {
            return res.status(400).json({ message: "All fields are required." });
        }

        if (new Date(validFrom) > new Date(validTo)) {
            return res
                .status(400)
                .json({ message: "'validFrom' must be earlier than 'validTo'." });
        }

        if (discountAmount <= 0 || maxUsages <= 0) {
            return res.status(400).json({
                message: "Discount amount and max usages must be positive values.",
            });
        }

        // Create new coupon
        const newCoupon = new Coupon({
            code,
            discountAmount,
            validFrom: new Date(validFrom),
            validTo: new Date(validTo),
            maxUsages,
        });

        // Save to database
        await newCoupon.save();

        res.status(201).json({
            message: "Coupon created successfully.",
            coupon: {
                code: newCoupon.code,
                discountAmount: newCoupon.discountAmount,
                validFrom: newCoupon.validFrom,
                validTo: newCoupon.validTo,
                maxUsages: newCoupon.maxUsages,
            },
        });
    } catch (error) {
        if (error.code === 11000) {
            res.status(400).json({
                message: "Coupon code must be unique. This code already exists.",
            });
        } else {
            console.error("Error creating coupon:", error);
            res.status(500).json({ message: "Error creating coupon." });
        }
    }
});

// get placed order for advisor and customers

app.get("/api/orders/:customerId", authenticateUser, async(req, res) => {
    try {
        const { customerId } = req?.params; 

        const offset = parseInt(req.query.offset) || 0;
        const limit = parseInt(req.query.limit) || 5;
        
        // console.log("user authenticated "+ req.user.role);

        let targetCustomerId;
        if(req.user.role ==="customer"){
            targetCustomerId = req.user._id;
        }else{
            targetCustomerId=customerId;
        }

        // const targetCustomerId = customerId || req.customerId;


        const orders = await PlacedOrder.find({ customerId: targetCustomerId })
            .populate("items.productId", "productName productImages")
            .sort({ createdAt: -1 })
            .skip(offset)
            .limit(limit);
        if (orders.length === 0) {
            return res.status(200).json({
                message: "No more orders to load.",
                orders: [],
            });
        }


        const formattedOrders = orders.map((order) => ({
            orderId: order.orderId,
            totalAmount: order.totalAmount,
            orderStatus: order.orderStatus,
            createdAt: order.createdAt,
            orderPlacedBy: order.orderPlacedBy,
            items: order.items.map((item) => ({
                productId: item.productId._id,
                name: item.productId.productName,
                quantity: item.quantity,
                productImages: item.productId.productImages[0],
            })),
        }));

        res.status(200).json({
            message: "Orders retrieved successfully",
            orders: formattedOrders,
        });
    } catch (error) {
        console.error("Error fetching orders:", error);
        res.status(500).json({ message: "Error fetching orders" });
    }
});




app.post("/api/customers/logout", (req, res) => {
    try {
        res.clearCookie("customerSession", {
            httpOnly: true,
            secure: true,
            sameSite: "none",
        });
        // res.status(200).json({ message: "Logged out successfully" });
    } catch (error) {
        console.error("Error during logout:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});



const advisoryMemberSchema = new mongoose.Schema({
    employmentId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true },
    dob: { type: Date },
    officialEmail: { type: String, required: true, unique: true },
    password: { type: String },
    isLoginDisabled: { type: Boolean, default: false },
}, { timestamps: true });

const AdvisoryMember = mongoose.model("AdvisoryMember", advisoryMemberSchema);

module.exports = AdvisoryMember;


app.post("/api/advisory-member/send-password", async(req, res) => {
    try {
        const { officialEmail } = req.body;

        console.log("Request to send password for email:", officialEmail);

        const member = await AdvisoryMember.findOne({ officialEmail });

        console.log("Found member:", member);
        if (!member) {
            return res.status(400).json({ message: "Email is not registered" });
        }

        const password = generateRandomPassword();
        const hashedPassword = await bcrypt.hash(password, 10);


        member.password = hashedPassword;
        await member.save();


        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: officialEmail,
            subject: "Your Advisory Member Login Password",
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
});



app.post("/api/advisory-member/login", async(req, res) => {
    try {
        const { officialEmail, password } = req.body;

        const member = await AdvisoryMember.findOne({ officialEmail });
        if (!member) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        if (member.isLoginDisabled) {
            return res.status(403).json({
                message: "Your account login has been disabled. Contact your admin.",
            });
        }

        if (!(await bcrypt.compare(password, member.password))) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        const token = jwt.sign({ id: member._id, email: member.officialEmail },
            process.env.JWT_SECRET, { expiresIn: "2h" }
        );


        const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
        const existingSession = await AdvisorySession.findOne({
            advisoryMemberId: member._id,
            "sessions.date": today,
        });

        if (existingSession) {

            const sessionIndex = existingSession.sessions.findIndex(
                (s) => s.date === today
            );
            existingSession.sessions[sessionIndex].logs.push({
                loginTime: new Date(),
            });
            await existingSession.save();
        } else {

            const newSession = new AdvisorySession({
                advisoryMemberId: member._id,
                sessions: [{ date: today, logs: [{ loginTime: new Date() }] }],
            });
            await newSession.save();
        }

        // Set cookie and respond
        res.cookie("advisoryMemberSession", token, {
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
        console.error("Error during advisory member login:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});



app.get("/api/advisory-member/dashboard", async(req, res) => {
    try {
        const token = req.cookies.advisoryMemberSession;

        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);


        const advisoryMember = await AdvisoryMember.findById(decoded.id);

        if (!advisoryMember) {
            return res.status(404).json({ message: "Advisory Member not found" });
        }

        const dob = advisoryMember.dob ? advisoryMember.dob : "NA";

        res.status(200).json({
            message: "Welcome to your dashboard",
            advisoryMember: {
                fullName: advisoryMember.fullName,
                email: advisoryMember.officialEmail,
                employmentId: advisoryMember.employmentId,
                DOB: dob,
                registrationDate: advisoryMember._id.getTimestamp(),
            },
            token: token,
        });
    } catch (error) {
        console.error("Error during dashboard access:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});



// helper funstion to migrate the address from customer to customerAddress

// async function migrateAndCleanAddresses() {
//   console.log("🚀 Starting address migration...");

//   try {
//     const customers = await Customer.find({ village: { $exists: true, $ne: "" } }).lean();

//     console.log(`📦 Found ${customers.length} customers with address fields.`);

//     let migratedCount = 0;
//     let cleanedCount = 0;

//     const safe = (val) => (typeof val === "string" && val.trim() !== "" ? val.trim() : "N/A");

//     for (const customer of customers) {
//       const customerId = customer._id;
//       const existingAddress = await CustomerAddress.findOne({ customerId });

//       const customerName = customer.fullName || customer.name || "Unnamed";

//       console.log("🔍 Checking customer:", {
//         _id: customerId,
//         name: customerName,
//         village: customer.village,
//         taluka: customer.taluka,
//         district: customer.district,
//       });

//       if (!existingAddress) {
//         const newAddress = new CustomerAddress({
//           customerId,
//           village: safe(customer.village),
//           nearbyLocation: safe(customer.nearbyLocation),
//           pincode: typeof customer.pincode === "string" && customer.pincode.trim() ? customer.pincode.trim() : "000000",
//           postOffice: safe(customer.postOffice),
//           state: safe(customer.state),
//           taluka: safe(customer.taluka),
//           district: safe(customer.district),
//         });

//         await newAddress.save();

//         console.log(`✅ Address migrated for: ${customerName}`);
//         migratedCount++;
//       } else {
//         console.log(`⚠️ Address already exists for: ${customerName}`);
//       }

//       // 🗑️ Clean address fields from customer record
//       const unsetFields = {
//         village: "",
//         nearbyLocation: "",
//         pincode: "",
//         postOffice: "",
//         state: "",
//         taluka: "",
//         district: "",
//       };

//       await Customer.updateOne({ _id: customerId }, { $unset: unsetFields });
//       console.log(`🗑️  Removed address fields for: ${customerId}`);
//       cleanedCount++;
//     }

//     console.log("🎉 Address migration and cleanup completed.");
//     console.log(`✅ Migrated: ${migratedCount}`);
//     console.log(`🧹 Cleaned: ${cleanedCount}`);
//   } catch (error) {
//     console.error("❌ Migration error:", error);
//   }
// }


app.get("/api/advisory-member/search-customer/:number", async (req, res) => {
    try {
        const token =
            req.cookies.advisoryMemberSession ||
            req.cookies.advisoryAdminSession ||
            req.cookies.operationalMemberSession;

        if (!token) {
            console.log("No token found in cookies");
            return res.status(401).json({ message: "No token, authorization denied" });
        }

        const { number } = req.params;

        console.log("Searching for customer with number:", number);

        const customer = await Customer.findOne({
            $or: [{ mobileNumber: number }, { alternateMobileNumber: number }],
        }).lean();

        if (!customer) {
            return res.status(404).json({
                message: "Customer not found with the provided number",
            });
        }

        // console.log("customer "+ customer) ;

        // 📌 Migrate address to CustomerAddress if not already present
        let customerAddress = await CustomerAddress.findOne({
            customerId: customer._id,
        });
       
    

        // 🌱 Get farming details
        const customerFarmingDetails = await CustomerFarmingDetails.findOne({
            customerId: customer._id,
        });

        res.status(200).json({
            message: "Customer fetched Successfully",
            customer: {
                _id: customer._id,
                fullName: customer.fullName?.trim() || customer.name?.trim() || "N/A",
                mobileNumber: customer.mobileNumber,
                alternateMobileNumber:
                    customer.alternateMobileNumber || customer.alternativeNumber,
                registeredBy: customer.registeredBy || "Ram Mane",
                createdAt: customer?.createdAt || "2025-03-17T05:44:46.601Z",
            },
            address: customerAddress
                ? {
                      village: customerAddress.village,
                      nearbyLocation: customerAddress.nearbyLocation,
                      pincode: customerAddress.pincode,
                      postOffice: customerAddress.postOffice,
                      state: customerAddress.state,
                      taluka: customerAddress.taluka,
                      district: customerAddress.district,
                  }
                : null,
            farmingDetails: customerFarmingDetails
                ? {
                      sourceOfIrrigation: customerFarmingDetails.sourceOfIrrigation,
                      landAcquisition: customerFarmingDetails.landAcquisition,
                      kisaanstarInfo: customerFarmingDetails.kisaanstarInfo,
                      crop: customerFarmingDetails.crop,
                      animalHusbandry: customerFarmingDetails.animalHusbandry,
                  }
                : null,
        });
    } catch (error) {
        console.error(" Error searching customer:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});



app.post("/api/advisory-member/add-customer", async(req, res) => {
    const { fullName, mobileNumber, alternateMobileNumber } = req.body;

    try {
        const token = req.cookies.advisoryMemberSession; // Get token from cookies

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Fetch advisory member details
        const advisoryMember = await AdvisoryMember.findById(decoded.id);
        if (!advisoryMember) {
            return res.status(404).json({ message: "Advisory Member not found" });
        }

        // Check if customer already exists
        const existingCustomer = await Customer.findOne({ mobileNumber });
        if (existingCustomer) {
            return res
                .status(400)
                .json({ message: "Customer already exists with this mobile number" });
        }

        // Generate password for the customer
        const password = generateCustomerPassword();

        // Hash the password before saving
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create a new customer
        const customer = new Customer({
            fullName,
            mobileNumber,
            alternateMobileNumber,
            password: hashedPassword,
            registeredBy: `Advisory Member: ${advisoryMember.fullName}`,
        });

        await customer.save();

        res.status(201).json({
            message: "Customer added successfully",
            customer: {
                id: customer._id,
                fullName: customer.fullName,
                mobileNumber: customer.mobileNumber,
                alternateMobileNumber: customer.alternateMobileNumber,
            },
            actualPassword: password, // Provide the generated password
        });
    } catch (error) {
        console.error("Error while adding customer:", error);
        res.status(500).json({ message: "Server error", error });
    }
});

// ======================
// Route: Advisory Member Add Customer Address
// ======================
app.post("/api/advisory-member/add-address/:customerId", async(req, res) => {
    const {
        village,
        nearbyLocation,
        pincode,
        postOffice,
        state,
        taluka,
        district,
    } = req.body;

    const { customerId } = req.params; // Get customerId from the URL parameter

    try {
        const token = req.cookies.advisoryMemberSession || req.cookies.advisoryAdminSession; // Get token from cookies

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Fetch advisory member details
        const advisoryMember = await AdvisoryMember.findById(decoded.id);
        if (!advisoryMember) {
            return res.status(404).json({ message: "Advisory Member not found" });
        }

        // Check if the customer exists
        const customer = await Customer.findById(customerId);
        if (!customer) {
            return res.status(400).json({ message: "Customer not found" });
        }

        // Check if address already exists for this customer
        const existingAddress = await CustomerAddress.findOne({ customerId });
        if (existingAddress) {
            return res
                .status(400)
                .json({ message: "Address already exists for this customer" });
        }

        // Create a new address for the customer
        const customerAddress = new CustomerAddress({
            customerId,
            village,
            nearbyLocation,
            pincode,
            postOffice,
            state,
            taluka,
            district,
        });

        await customerAddress.save();

        res.status(201).json({
            message: "Address added successfully",
            address: {
                customerId: customerAddress.customerId,
                village: customerAddress?.village,
                nearbyLocation: customerAddress?.nearbyLocation,
                pincode: customerAddress?.pincode,
                postOffice: customerAddress?.postOffice,
                state: customerAddress?.state,
                taluka: customerAddress?.taluka,
                district: customerAddress?.district,
            },
        });
    } catch (error) {
        console.error("Error while adding address:", error);
        res.status(500).json({ message: "Server error", error });
    }
});

// ======================
// Route: Advisory Member Add Customer Farming Details
// ======================
app.post(
    "/api/advisory-member/add-farming-details/:customerId",
    async(req, res) => {
        const { customerId } = req.params;

        const {
            sourceOfIrrigation,
            landAcquisition,
            kisaanstarInfo,
            crop,
            animalHusbandry,
        } = req.body;

        try {
        const token = req.cookies.advisoryMemberSession || req.cookies.advisoryAdminSession; // Get token from cookies

            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied" });
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            const advisoryMember = await AdvisoryMember.findById(decoded.id);
            if (!advisoryMember) {
                return res.status(404).json({ message: "Advisory Member not found" });
            }

            const customer = await Customer.findById(customerId);
            if (!customer) {
                return res.status(404).json({ message: "Customer not found" });
            }

            const existingFarmingDetails = await CustomerFarmingDetails.findOne({
                customerId,
            });
            if (existingFarmingDetails) {
                return res
                    .status(400)
                    .json({ message: "Farming details already exist for this customer" });
            }

            const farmingDetails = new CustomerFarmingDetails({
                customerId,
                sourceOfIrrigation,
                landAcquisition,
                kisaanstarInfo,
                crop,
                animalHusbandry,
            });

            await farmingDetails.save();

            res.status(201).json({
                message: "Farming details added successfully",
                farmingDetails,
            });
        } catch (error) {
            console.error("Error adding farming details:", error);
            res.status(500).json({ message: "Server error", error });
        }
    }
);

// ======================
// Route: Advisory Member Update Customer Details
// ======================

app.put(
    "/api/advisory-member/update-customer/:customerId",
    async(req, res) => {
        try {
        const token = req.cookies.advisoryMemberSession || req.cookies.advisoryAdminSession; // Get token from cookies

            // Check if the token exists
            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied" });
            }

            // Verify the JWT token
            let decoded;
            try {
                decoded = jwt.verify(token, process.env.JWT_SECRET);
            } catch (err) {
                return res
                    .status(401)
                    .json({ message: "Invalid token, authorization denied" });
            }

            // Extract the advisory member's ID from the token
            const advisoryMemberId = decoded.id;

            // Fetch the advisory member's details
            const advisoryMember = await AdvisoryMember.findById(advisoryMemberId);
            if (!advisoryMember) {
                return res.status(404).json({
                    message: "Advisory Member not found. Cannot update customer details.",
                });
            }

            // Extract the customerId from the URL parameters
            const { customerId } = req.params;

            // Find the customer in the database
            const customer = await Customer.findById(customerId);
            if (!customer) {
                return res.status(404).json({ message: "Customer not found" });
            }

            // Extract updated details from the request body
            const { fullName, alternateMobileNumber } = req.body;

            // Array to store details of the updates made
            let updateDetails = [];

            // Compare and update the customer's full name if it's different
            if (fullName && fullName !== customer.fullName) {
                customer.fullName = fullName;
                updateDetails.push(`Full Name updated to ${fullName}`);
            }

            // Compare and update the customer's alternate mobile number if it's different
            if (
                alternateMobileNumber &&
                alternateMobileNumber !== customer.alternateMobileNumber
            ) {
                customer.alternateMobileNumber = alternateMobileNumber;
                updateDetails.push(
                    `Alternate Mobile Number updated to ${alternateMobileNumber}`
                );
            }

            // If no updates were made
            if (updateDetails.length === 0) {
                // Record a no-change update in the update history
                let updateHistory = await CustomerUpdateHistory.findOne({
                    customerId: customer._id,
                });

                if (!updateHistory) {
                    updateHistory = new CustomerUpdateHistory({
                        customerId: customer._id,
                        updateHistory: [],
                    });
                }

                // Add a record indicating no changes were made
                updateHistory.updateHistory.push({
                    updatedBy: `Advisory Member: ${advisoryMember.fullName}`,
                    updateDetails: "No changes made",
                });

                // Save the update history
                await updateHistory.save();

                return res.status(200).json({
                    message: "No changes made to the customer details",
                    customer: {
                        _id: customer._id,
                        fullName: customer.fullName,
                        mobileNumber: customer.mobileNumber,
                        alternateMobileNumber: customer.alternateMobileNumber,
                    },
                    updateHistory: updateHistory.updateHistory,
                });
            }

            // Save the updated customer details
            await customer.save();

            // Check if update history exists for the customer, if not create it
            let updateHistory = await CustomerUpdateHistory.findOne({
                customerId: customer._id,
            });

            if (!updateHistory) {
                updateHistory = new CustomerUpdateHistory({
                    customerId: customer._id,
                    updateHistory: [],
                });
            }

            // Push the update details into the update history array
            updateHistory.updateHistory.push({
                updatedBy: `Advisory Member: ${advisoryMember.fullName}`, // Include who updated the record
                updateDetails: updateDetails.join(", "), // Concatenate all update details
            });

            // Save the update history
            await updateHistory.save();

            // Respond with success and updated details
            res.status(200).json({
                message: "Customer details updated successfully",
                customer: {
                    _id: customer._id,
                    fullName: customer.fullName,
                    mobileNumber: customer.mobileNumber,
                    alternateMobileNumber: customer.alternateMobileNumber,
                    registrationDate: customer.createdAt,
                    registeredBy: customer.registeredBy,
                    updateHistory: updateHistory.updateHistory, // Include the update history in the response
                },
            });
        } catch (error) {
            console.error("Error updating customer details:", error);
            res
                .status(500)
                .json({ message: "Server error. Please try again later." });
        }
    }
);

// ======================
// Route: Advisory Member Update Customer Address by ID
// ======================
app.put("/api/advisory-member/update-address/:customerId", async(req, res) => {
    try {
        const token = req.cookies.advisoryMemberSession || req.cookies.advisoryAdminSession; // Get token from cookies

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied" });
        }

        // Extract the advisory member's ID from the token
        const advisoryMemberId = decoded.id;

        // Fetch the advisory member's details
        const advisoryMember = await AdvisoryMember.findById(advisoryMemberId);
        if (!advisoryMember) {
            return res.status(404).json({
                message: "Advisory Member not found. Cannot update address details.",
            });
        }

        // Extract the customerId from the URL parameters
        const { customerId } = req.params;

        // Find the customer's address in the database
        const customerAddress = await CustomerAddress.findOne({ customerId });
        if (!customerAddress) {
            return res.status(404).json({ message: "Customer address not found" });
        }

        // Extract updated address details from the request body
        const {
            village,
            nearbyLocation,
            pincode,
            postOffice,
            state,
            taluka,
            district,
        } = req.body;

        // Array to store details of the updates made
        let updateDetails = [];

        // Compare and update each address field if it's different
        if (village && village !== customerAddress.village) {
            customerAddress.village = village;
            updateDetails.push(`Village updated to ${village}`);
        }

        if (nearbyLocation && nearbyLocation !== customerAddress.nearbyLocation) {
            customerAddress.nearbyLocation = nearbyLocation;
            updateDetails.push(`Nearby Location updated to ${nearbyLocation}`);
        }

        if (pincode && pincode !== customerAddress.pincode) {
            customerAddress.pincode = pincode;
            updateDetails.push(`Pincode updated to ${pincode}`);
        }

        if (postOffice && postOffice !== customerAddress.postOffice) {
            customerAddress.postOffice = postOffice;
            updateDetails.push(`Post Office updated to ${postOffice}`);
        }

        if (state && state !== customerAddress.state) {
            customerAddress.state = state;
            updateDetails.push(`State updated to ${state}`);
        }

        if (taluka && taluka !== customerAddress.taluka) {
            customerAddress.taluka = taluka;
            updateDetails.push(`Taluka updated to ${taluka}`);
        }

        if (district && district !== customerAddress.district) {
            customerAddress.district = district;
            updateDetails.push(`District updated to ${district}`);
        }

        // If no updates were made
        if (updateDetails.length === 0) {
            // Record a no-change update in the update history
            let updateHistory = await AddressUpdateHistory.findOne({
                customerId,
            });

            if (!updateHistory) {
                updateHistory = new AddressUpdateHistory({
                    customerId,
                    updateHistory: [],
                });
            }

            // Add a record indicating no changes were made
            updateHistory.updateHistory.push({
                updatedBy: `Advisory Member: ${advisoryMember.fullName}`,
                updateDetails: "No changes made",
            });

            // Save the update history
            await updateHistory.save();

            return res.status(200).json({
                message: "No changes made to the customer address details",
                address: customerAddress,
                updateHistory: updateHistory.updateHistory,
            });
        }

        // Save the updated customer address details
        await customerAddress.save();

        // Check if update history exists for the customer's address, if not create it
        let updateHistory = await AddressUpdateHistory.findOne({
            customerId,
        });

        if (!updateHistory) {
            updateHistory = new AddressUpdateHistory({
                customerId,
                updateHistory: [],
            });
        }

        // Push the update details into the update history array
        updateHistory.updateHistory.push({
            updatedBy: `Advisory Member: ${advisoryMember.fullName}`, // Include who updated the record
            updateDetails: updateDetails.join(", "), // Concatenate all update details
        });

        // Save the update history
        await updateHistory.save();

        // Respond with success and updated details
        res.status(200).json({
            message: "Customer address details updated successfully",
            address: customerAddress,
            updateHistory: updateHistory.updateHistory, // Include the update history in the response
        });
    } catch (error) {
        console.error("Error updating customer address details:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Update Farming Details
// ======================

app.put(
    "/api/advisory-member/update-farming-details/:customerId",
    async(req, res) => {
        try {
        const token = req.cookies.advisoryMemberSession || req.cookies.advisoryAdminSession; // Get token from cookies

            // Check if the token exists
            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied" });
            }

            // Verify the JWT token
            let decoded;
            try {
                decoded = jwt.verify(token, process.env.JWT_SECRET);
            } catch (err) {
                return res
                    .status(401)
                    .json({ message: "Invalid token, authorization denied" });
            }

            const { customerId } = req.params;

            // Verify that the customer exists
            const customer = await Customer.findById(customerId);
            if (!customer) {
                return res.status(404).json({ message: "Customer not found" });
            }

            const advisoryMemberId = decoded.id;

            // Fetch the advisory member's details
            const advisoryMember = await AdvisoryMember.findById(advisoryMemberId);
            if (!advisoryMember) {
                return res.status(404).json({ message: "Advisory Member not found" });
            }

            // Fetch current farming details
            const farmingDetails = await CustomerFarmingDetails.findOne({
                customerId,
            });
            if (!farmingDetails) {
                return res
                    .status(404)
                    .json({ message: "Customer farming details not found" });
            }

            const {
                sourceOfIrrigation,
                landAcquisition,
                kisaanstarInfo,
                crop,
                animalHusbandry,
            } = req.body;

            let updateDetails = [];

            // Check and update each field if changed
            if (
                sourceOfIrrigation &&
                JSON.stringify(farmingDetails.sourceOfIrrigation.sort()) !==
                JSON.stringify(sourceOfIrrigation.sort())
            ) {
                farmingDetails.sourceOfIrrigation = sourceOfIrrigation;
                updateDetails.push(
                    `Source of Irrigation updated to ${sourceOfIrrigation.join(", ")}`
                );
            }

            if (
                landAcquisition &&
                farmingDetails.landAcquisition !== landAcquisition
            ) {
                farmingDetails.landAcquisition = landAcquisition;
                updateDetails.push(`Land Acquisition updated to ${landAcquisition}`);
            }

            if (kisaanstarInfo && farmingDetails.kisaanstarInfo !== kisaanstarInfo) {
                farmingDetails.kisaanstarInfo = kisaanstarInfo;
                updateDetails.push(`Kisaanstar Info updated to ${kisaanstarInfo}`);
            }

            if (
                crop &&
                JSON.stringify(farmingDetails.crop.sort()) !==
                JSON.stringify(crop.sort())
            ) {
                farmingDetails.crop = crop;
                updateDetails.push(`Crops updated to ${crop.join(", ")}`);
            }

            if (
                animalHusbandry &&
                JSON.stringify(farmingDetails.animalHusbandry.sort()) !==
                JSON.stringify(animalHusbandry.sort())
            ) {
                farmingDetails.animalHusbandry = animalHusbandry;
                updateDetails.push(
                    `Animal Husbandry updated to ${animalHusbandry.join(", ")}`
                );
            }

            // Save updated farming details
            await farmingDetails.save();

            // Log update history
            let historyMessage =
                updateDetails.length > 0 ? updateDetails.join(", ") : "No changes made";

            let farmingUpdateHistory = await FarmingDetailsUpdateHistory.findOne({
                customerId,
            });
            if (!farmingUpdateHistory) {
                farmingUpdateHistory = new FarmingDetailsUpdateHistory({
                    customerId,
                    updateHistory: [],
                });
            }

            // Add the update details to history
            farmingUpdateHistory.updateHistory.push({
                updatedBy: `Advisory Member: ${advisoryMember.fullName}`,
                updateDetails: historyMessage,
            });

            await farmingUpdateHistory.save();

            res.status(200).json({
                message: updateDetails.length > 0 ?
                    "Customer farming details updated successfully" :
                    "No changes made to the customer farming details",
                farmingDetails,
                updateHistory: farmingUpdateHistory.updateHistory,
            });
        } catch (error) {
            console.error("Error updating farming details:", error);
            res
                .status(500)
                .json({ message: "Server error. Please try again later." });
        }
    }
);

//===============================================
// Route : Advisory Member Get Placed Orders by advisor
//===============================================

app.get("/api/advisory-member/placed-orders",authenticateAdvisoryMember, async(req, res) => {
    try {
        const advisoryMemberId = req.advisoryMemberId; // Extracted from middleware
        let { startDate, endDate, page = 1, limit = 10 } = req.query;

        if (!advisoryMemberId) {
            return res.status(400).json({ message: "Advisory Member ID is required" });
        }

        // Convert page & limit to numbers
        page = parseInt(page) || 1;
        limit = parseInt(limit) || 10;
        const skip = (page - 1) * limit;

        // Build query object
        let query = { advisoryMemberId };

        if (startDate && endDate) {
            const parsedStartDate = new Date(startDate);
            const parsedEndDate = new Date(endDate);
        
            if (isNaN(parsedStartDate.getTime()) || isNaN(parsedEndDate.getTime())) {
                return res.status(400).json({ message: "Invalid date format" });
            }
        
            query.createdAt = {
                $gte: parsedStartDate,
                $lte: new Date(parsedEndDate.setHours(23, 59, 59, 999)) // Ensure endDate covers full day
            };
        }

        // Fetch total count
        const totalOrders = await PlacedOrder.countDocuments(query);

        // Fetch orders with customer and product details
        const orders = await PlacedOrder.find(query)
            .populate("customerId", "fullName mobileNumber") // Get customer name & number
            .populate("items.productId", "name price") // Get product name & price
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(); // Convert Mongoose documents to plain JSON objects

        // Format response to include only required fields
        const formattedOrders = orders.map(order => ({
            customerName: order.customerId.fullName,
            mobileNumber: order.customerId.mobileNumber,
            items: order.items.map(item => ({
                productName: item.productName, // Extract product name
                quantity: item.quantity,
            })),
            totalAmount: order.totalAmount,
            paymentMethod: order.paymentMethod,
            status: order.orderStatus,
            orderPlacedBy: order.orderPlacedBy
        }));

        res.status(200).json({
            message: "Orders fetched successfully",
            totalOrders,
            totalPages: Math.ceil(totalOrders / limit),
            currentPage: page,
            orders: formattedOrders
        });
    } catch (error) {
        console.error("Error fetching orders:", error);
        res.status(500).json({ message: "Error fetching orders" });
    }
});



// ======================
// Password Regeneration History Schema and Model
// ======================
const passwordRegenerationHistorySchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer", // Reference to the Customer model
        required: true,
    },
    regenerationHistory: [{
        regeneratedBy: {
            type: String, // Name or identifier of the advisory member
            required: true,
        },
        regeneratedAt: {
            type: Date,
            default: Date.now, // Timestamp when the password was regenerated
        },
    }, ],
});

const PasswordRegenerationHistory = mongoose.model(
    "PasswordRegenerationHistory",
    passwordRegenerationHistorySchema
);

// ======================
// Route: Regenerate Customer Password with History
// ======================

app.put(
    "/api/advisory-member/regenerate-password/:customerId",
    async(req, res) => {
        const { customerId } = req.params;

        try {
            const token = req.cookies.advisoryMemberSession;

            // Check if the token exists
            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied" });
            }

            // Verify the token
            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            // Fetch advisory member details
            const advisoryMember = await AdvisoryMember.findById(decoded.id);
            if (!advisoryMember) {
                return res.status(404).json({ message: "Advisory Member not found" });
            }

            // Find customer by ID
            const customer = await Customer.findById(customerId);

            console.log("customer",customer);
            if (!customer) {
                return res
                    .status(404)
                    .json({ message: "Customer not found with this ID" });
            }

            // Generate a new password
            const newPassword = generateCustomerPassword();

            // Hash the new password
            const hashedPassword = await bcrypt.hash(newPassword, 10);

            // Update the customer's password
            customer.password = hashedPassword;
            await customer.save();

            // Track password regeneration in history
            let passwordHistory = await PasswordRegenerationHistory.findOne({
                customerId,
            });

            if (!passwordHistory) {
                // Create a new history record if none exists
                passwordHistory = new PasswordRegenerationHistory({
                    customerId,
                    regenerationHistory: [],
                });
            }

            // Add regeneration details
            passwordHistory.regenerationHistory.push({
                regeneratedBy: `Advisory Member: ${advisoryMember.fullName}`,
            });

            // Save the updated history
            await passwordHistory.save();

            res.status(200).json({
                message: "Password regenerated successfully",
                customer: {
                    id: customer._id,
                    fullName: customer.fullName,
                    mobileNumber: customer.mobileNumber,
                },
                actualPassword: newPassword, // Provide the new password
                history: passwordHistory.regenerationHistory, // Include password regeneration history
            });
        } catch (error) {
            console.error("Error while regenerating password:", error);
            res.status(500).json({ message: "Server error", error });
        }
    }
);

// ======================
// Schema: Tagging Schema
// ======================
const taggingSchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer", // Reference to the Customer model
        required: true,
    },
    
    tags: [{
        service1: {
            type: String,
            required: true, // This field is mandatory
        },
        service2: {
            type: String,
            required: true, // This field is mandatory
        },

        remarks: {
            type: String,
            required: false, // This field is optional
        },
        advisorName: {
            type: String,
            
        },
        taggedDate:{
            type: Date,
             // This field is mandatory
        },
    }, ],
}, { timestamps: true });

const Tagging = mongoose.model("Tagging", taggingSchema);

// ======================
// Route: Add or Update Tagging for Customer
// ======================
app.post("/api/advisory-member/tagging/:customerId", async(req, res) => {
    try {
        const { service1, service2, remarks ,advisorName, taggedDate} = req.body;

        const token = req.cookies.advisoryMemberSession || req.cookies.advisoryAdminSession || req.cookies.operationalMemberSession; // Get token from cookies

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
            console.log("tagging decoded "+decoded);
        } catch (err) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied" });
        }

        // Validate required fields
        if (!service1 || !service2 ) {
            return res.status(400).json({
                message: "Service1 and Service2 and advisorName are required fields.",
            });
        }

        // let currentDate =await new Date();
        // console.log("date "+currentDate);

        // Check if tagging for the customer already exists
        let tagging = await Tagging.findOne({ customerId: req.params.customerId });

        if (tagging) {
            // If exists, push a new tag to the tags array
            const newTag = {
                service1,
                service2,
                remarks: remarks || "", 
                advisorName,
                taggedDate,
                // Optional remarks
            };

            tagging.tags.push(newTag); // Add the new tag to the array
            await tagging.save();

            return res.status(200).json({
                message: "New tag added successfully.",
                tagging,
            });
        } else {
            // If no tagging exists for this customer, create a new tagging record with the first tag
            const newTagging = new Tagging({
                customerId: req.params.customerId,
                tags: [{
                    service1,
                    service2,
                    remarks: remarks || "",
                    advisorName,
                    taggedDate,
                }, ],
            });
            await newTagging.save();

            return res.status(201).json({
                message: "Tagging added successfully.",
                newTagging,
            });
        }
    } catch (error) {
        console.error("Error in tagging:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Get All Tagging for Customer
// ======================
app.get("/api/advisory-member/tagging/:customerId", async(req, res) => {
    try {
        const token = req.cookies.advisoryMemberSession || req.cookies.advisoryAdminSession  || req.cookies.operationalMemberSession; // Get token from cookies

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied" });
        }

        // Fetch the tagging record for the customer by customerId
        const tagging = await Tagging.findOne({
            customerId: req.params.customerId,
        });

        if (!tagging) {
            return res
                .status(404)
                .json({ message: "No tagging found for this customer." });
        }

        res.status(200).json({
            message: "Tagging records fetched successfully.",
            tagging,
        });
    } catch (error) {
        console.error("Error fetching tagging records:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

app.get("/api/advisory-member/get-products", async (req, res) => {
    try {
        const token = req.cookies.advisoryMemberSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Fetch approved products
        const approvedProducts = await Product.find(
            { status: "approved", isActive: true },
            "-productBasedPrice -createdAt -updatedAt -__v"
        );

        if (approvedProducts.length === 0) {
            return res.status(404).json({
                message: "No approved products found for this advisory member.",
            });
        }

        // Get product IDs
        const productIds = approvedProducts.map(product => product._id);

        // Fetch stock for these products
        const stockDetails = await Stock.find(
            { productId: { $in: productIds } },
            "productId stockListedForSell totalStock soldStock lastUpdated"
        );

        // Attach stock info
        const productsWithStock = approvedProducts.map(product => {
            const stock = stockDetails.find(
                stockItem => stockItem.productId.toString() === product._id.toString()
            );

            return {
                ...product.toObject(),
                stock: stock || {
                    stockListedForSell: 0,
                    totalStock: 0,
                    soldStock: 0,
                    lastUpdated: null
                }
            };
        });

        res.status(200).json({
            message: "Approved products fetched successfully.",
            approvedProducts: productsWithStock,
        });
    } catch (error) {
        console.error("Error fetching approved products:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});


// ======================
// Route: Advisory Member Logout
// ======================

app.post("/api/advisory-member/logout", async(req, res) => {
    try {
        const token = req.cookies.advisoryMemberSession; // Get token from cookies

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const memberId = decoded.id;

        const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
        const session = await AdvisorySession.findOne({
            advisoryMemberId: memberId,
            "sessions.date": today,
        });

        if (session) {
            const sessionIndex = session.sessions.findIndex((s) => s.date === today);
            const logs = session.sessions[sessionIndex].logs;
            if (logs.length > 0 && !logs[logs.length - 1].logoutTime) {
                logs[logs.length - 1].logoutTime = new Date(); // Update logout time
                await session.save();
            }
        }

        // Clear the session cookie
        res.clearCookie("advisoryMemberSession", {
            httpOnly: true,
            secure: true,
            sameSite: "none",
        });

        res.status(200).json({ message: "Logged out successfully" });
    } catch (error) {
        console.error("Error during logout:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ====================== ====================== \\
//           Advisory Section End                \\
// ====================== ====================== \\

// ====================== ====================== \\
//           Advisory Admin Section Start        \\
// ====================== ====================== \\

// ======================
// Schema (Advisory Admin)
// ======================
const advisoryAdminSchema = new mongoose.Schema({
    employmentId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true },
    dob: { type: Date },
    officialEmail: { type: String, required: true, unique: true },
    password: { type: String },
    isLoginDisabled: { type: Boolean, default: false },
}, { timestamps: true });

const AdvisoryAdmin = mongoose.model("AdvisoryAdmin", advisoryAdminSchema);

// export to global
global.AdvisoryAdmin = AdvisoryAdmin;

// ======================
// Routes (Advisory Admin Registration) Delete this
// ======================
app.post("/api/advisory-admin/register", async(req, res) => {
    try {
        const { employmentId, fullName, dob, officialEmail } = req.body;

        // Check for existing Advisory Admin
        const existingAdmin = await AdvisoryAdmin.findOne({
            $or: [{ employmentId }, { officialEmail }],
        });

        // If Employment ID or Email is already registered
        if (existingAdmin) {
            return res
                .status(400)
                .json({ message: "Employment ID or Email is already registered" });
        }

        // Create a new Advisory Admin
        const advisoryAdmin = new AdvisoryAdmin({
            employmentId,
            fullName,
            dob,
            officialEmail,
        });

        // Save the new Advisory Admin to the database
        await advisoryAdmin.save();

        // Respond with success message and registered admin details
        res.status(201).json({
            message: "Advisory Admin registered successfully",
            advisoryAdmin,
        });
    } catch (error) {
        // Handle server errors
        console.error("Error during advisory admin registration:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Routes (Send Login Password for Advisory Admin)
// ======================

app.post("/api/advisory-admin/send-password", async(req, res) => {
    try {
        const { officialEmail } = req.body;

        // Check if Advisory Admin exists
        const admin = await AdvisoryAdmin.findOne({ officialEmail });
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
            subject: "Your Advisory Admin Login Password",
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
});

// ======================
// Routes (Advisory Admin Login)
// ======================

app.post("/api/advisory-admin/login", async(req, res) => {
    try {
        const { officialEmail, password } = req.body;

        // Check for Advisory Admin
        const admin = await AdvisoryAdmin.findOne({ officialEmail });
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
            process.env.JWT_SECRET, { expiresIn: "2h" }
        );

        // Set cookie and respond
        res.cookie("advisoryAdminSession", token, {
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
        console.error("Error during advisory admin login:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Fetch Advisory Admin Dashboard
// ======================
app.get("/api/advisory-admin/dashboard", async(req, res) => {
    try {
        const token = req.cookies.advisoryAdminSession;

        // Verify the token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const advisoryAdmin = await AdvisoryAdmin.findById(decoded.id);

        if (!advisoryAdmin) {
            return res.status(404).json({ message: "Advisory Admin not found" });
        }

        // Return full admin details
        res.status(200).json({
            message: "Welcome to your dashboard",
            token,
            advisoryAdmin: {
                id: advisoryAdmin._id,
                employmentId: advisoryAdmin.employmentId,
                fullName: advisoryAdmin.fullName,
                dob: advisoryAdmin.dob,
                officialEmail: advisoryAdmin.officialEmail,
                isLoginDisabled: advisoryAdmin.isLoginDisabled,
            },
        });
    } catch (error) {
        console.error("Error fetching Advisory Admin dashboard:", error);
        res.status(500).json({ message: "Server error", error });
    }
});

// ======================
// Routes (Advisory Member Registration by Advisory Admin)
// ======================

app.post("/api/advisory-admin/register-advisory-member", async(req, res) => {
    try {
        const token = req.cookies.advisoryAdminSession;

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied" });
        }

        // Check if the user is an Advisory Admin
        const admin = await AdvisoryAdmin.findById(decoded.id);
        if (!admin) {
            return res.status(403).json({ message: "Access denied. Admin only." });
        }

        const { employmentId, fullName, dateOfBirth, officialEmail } = req.body;

        // Check for existing Advisory Member
        const existingMember = await AdvisoryMember.findOne({
            $or: [{ employmentId }, { officialEmail }],
        });

        if (existingMember) {
            return res
                .status(400)
                .json({ message: "Employment ID or Email is already registered" });
        }

        // Create new Advisory Member
        const advisoryMember = new AdvisoryMember({
            employmentId,
            fullName,
            dob: dateOfBirth,
            officialEmail,
        });

        await advisoryMember.save();
        res.status(201).json({
            message: "Advisory Member registered successfully",
            advisoryMember,
        });
    } catch (error) {
        console.error("Error during advisory member registration by admin:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Routes (Toggle Advisory Member Login by Advisory Admin)
// ======================

app.patch(
    "/api/advisory-admin/advisory-members/toggle-login/:id",
    async(req, res) => {
        try {
            const token = req.cookies.advisoryAdminSession;

            // Check if the token exists
            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied" });
            }

            // Verify the JWT token
            let decoded;
            try {
                decoded = jwt.verify(token, process.env.JWT_SECRET);
            } catch (err) {
                return res
                    .status(401)
                    .json({ message: "Invalid token, authorization denied" });
            }

            // Find Advisory Member by ID
            const member = await AdvisoryMember.findById(req.params.id);
            if (!member) {
                return res.status(404).json({ message: "Advisory Member not found" });
            }

            // Toggle loginDisabled status
            member.isLoginDisabled = !member.isLoginDisabled;
            await member.save();

            res.status(200).json({
                message: `Advisory Member login ${
          member.isLoginDisabled ? "disabled" : "enabled"
        }`,
                loginDisabled: member.isLoginDisabled,
            });
        } catch (error) {
            console.error("Error toggling login status for Advisory Member:", error);
            res.status(500).json({ message: "Error toggling login status" });
        }
    }
);

// ======================
// Routes (Get All Advisory Members)
// ======================

app.get("/api/advisory-admin/advisory-members", async(req, res) => {
    try {
        const token = req.cookies.advisoryAdminSession;

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied" });
        }

        // Check if the user is an Advisory Admin
        const admin = await AdvisoryAdmin.findById(decoded.id);
        if (!admin) {
            return res.status(403).json({
                message: "Access denied. Only Advisory Admins can view this information.",
            });
        }

        // Fetch all Advisory Members
        const advisoryMembers = await AdvisoryMember.find({}, {
            password: 0,
            updatedAt: 0,
            __v: 0,
        }); // Exclude password from results

        res.status(200).json({
            message: "Advisory Members fetched successfully",
            advisoryMembers,
        });
    } catch (error) {
        console.error("Error fetching advisory members:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

const advisorySessionSchema = new mongoose.Schema({
    advisoryMemberId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "AdvisoryMember",
        required: true,
    },
    sessions: [{
        date: { type: String, required: true }, // Store as 'YYYY-MM-DD'
        logs: [{
            loginTime: { type: Date, required: true },
            logoutTime: { type: Date }, // Null if not logged out yet
        }, ],
    }, ],
});

const AdvisorySession = mongoose.model(
    "AdvisorySession",
    advisorySessionSchema
);

app.get("/api/advisory-admin/sessions/:advisoryMemberId", async(req, res) => {
    try {
        const token = req.cookies.advisoryAdminSession;

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied" });
        }

        // Check if the user is an Advisory Admin
        const admin = await AdvisoryAdmin.findById(decoded.id);
        if (!admin) {
            return res.status(403).json({
                message: "Access denied. Only Advisory Admins can view this information.",
            });
        }

        const { advisoryMemberId } = req.params;

        const sessionLogs = await AdvisorySession.findOne({
            advisoryMemberId,
        }).populate("advisoryMemberId", "fullName officialEmail");

        if (!sessionLogs) {
            return res
                .status(404)
                .json({ message: "No session logs found for this member" });
        }

        res.status(200).json({
            message: "Session logs retrieved successfully",
            member: sessionLogs.advisoryMemberId,
            sessions: sessionLogs.sessions,
        });
    } catch (error) {
        console.error("Error fetching session logs:", error);
        res.status(500).json({ message: "Error fetching session logs" });
    }
});


// =====================
// Routes Advisory Admin track placed orders by advisor members
// =====================
app.get("/api/advisory-admin/placed-orders", async (req, res) => {
    try {
        const token = req.cookies.advisoryAdminSession  || req.cookies.operationalMemberSession;


        //  console all the parameters from query

        console.log("Query Parameters:", req.query);

        // Check if the token exists
        if (!token) {
            return res.status(401).json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res.status(401).json({ message: "Invalid token, authorization denied" });
        }
        // Extract date filters from query params
        let { startDate, endDate, status } = req.query;


        // Fetch only those orders which are placed by advisors
        let query = { advisoryMemberId: { $exists: true, $ne: null } };
        
                

        // Add status filter if provided
        if (status) {
            query.orderStatus = status;
        }

        // Apply date filter if provided
        if (startDate && endDate) {
            query.createdAt = {
            $gte: new Date(startDate), // Convert to Date object
            $lte: new Date(new Date(endDate).setHours(23, 59, 59, 999)) // Include the end date
            };
        }

        // Fetch orders placed by advisors only (where advisoryMemberId exists)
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
            message: "Advisor-placed orders fetched successfully",
            totalOrders: formattedOrders.length,
            orders: formattedOrders
        });

    } catch (error) {
        console.error("Error fetching advisor-placed orders:", error);
        res.status(500).json({ message: "Error fetching advisor-placed orders" });
    }
});


// ======================
// Routes (Advisory Admin Logout)
// ======================

app.post("/api/advisory-admin/logout", (req, res) => {
    try {
        // Clear the Advisory Admin session cookie
        res.clearCookie("advisoryAdminSession", {
            httpOnly: true,
            secure: true,
            sameSite: "none",
        });

        res.status(200).json({
            message: "Advisory Admin logged out successfully",
        });
    } catch (error) {
        console.error("Error during logout:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ====================== ====================== \\
//           Advisory Admin Section End          \\
// ====================== ====================== \\

// ====================== ====================== \\
//           Vender Section Start                \\
// ====================== ====================== \\

const vendorMemberSchema = new mongoose.Schema({
    isLoginDisabled: { type: Boolean, default: false },
    profilephoto: { type: String },
    fullName: { type: String, required: true },
    mobileNumber: { type: String, required: true },
    alternateMobileNumber: { type: String },
    fullAddress: { type: String },
    emailId: { type: String, unique: true },
    addressProof: { type: String },
    panCard: { type: String },
    shopName: { type: String },
    shopRegistrationProof: { type: String },
    shopLogo: { type: String },
    shopWebsite: { type: String },
    shopAddress: { type: String},
    shopAddressProof: { type: String },
    gstNo: { type: String },
    gstCertificate: { type: String},
    panImage: { type: String},
    cinNo: { type: String},
    seedLicenseNo: { type: String },
    pesticidesLicenseNo: { type: String },
    fertilizerLicenseNo: { type: String },
    otherLicenseNo: { type: String },
    shopActLicense: { type: String  },
    gramPanchayatNoc: { type: String },
    cancelledCheque: { type: String  },
    bankAccountNumber: { type: String  },
    bankAccountName: { type: String  },
    bankCode: { type: String  },
    bankName: { type: String  },
    registrationStatus: {
        type: String,
        enum: ["pending", "approved", "rejected"], // Only allow these statuses
        default: "pending",
    },
    password: { type: String }, // Add this line to store the password
}, { timestamps: true });

const VendorMember = mongoose.model("VendorMember", vendorMemberSchema);

// ======================
// Routes (Vendor Member Registration)
// ======================

app.post("/api/vendor-member/register-request", async(req, res) => {
    try {
        const {
            profilephoto,
            fullName,
            mobileNumber,
            alternateMobileNumber,
            fullAddress,
            emailId,
            addressProof,
            panCard,
            shopName,
            shopRegistrationProof,
            shopLogo,
            shopWebsite,
            shopAddress,
            shopAddressProof,
            gstNo,
            gstCertificate,
            panImage,
            cinNo,
            seedLicenseNo,
            pesticidesLicenseNo,
            fertilizerLicenseNo,
            otherLicenseNo,
            shopActLicense,
            gramPanchayatNoc,
            cancelledCheque,
            bankAccountNumber,
            bankAccountName,
            bankCode,
            bankName,
        } = req.body;

        // Validate if images are smaller than 1MB
        const validateImageSize = (image) => {
            const buffer = Buffer.from(image, "base64");
            return buffer.length <= 1048576; // 1MB in bytes
        };

        if (!validateImageSize(addressProof) ||
            !validateImageSize(profilephoto) ||
            !validateImageSize(panCard) ||
            !validateImageSize(shopRegistrationProof) ||
            !validateImageSize(shopLogo) ||
            !validateImageSize(shopAddressProof) ||
            !validateImageSize(gstCertificate) ||
            !validateImageSize(panImage) ||
            !validateImageSize(shopActLicense) ||
            !validateImageSize(gramPanchayatNoc) ||
            !validateImageSize(cancelledCheque)
        ) {
            return res.status(400).json({ message: "Some images exceed 1MB" });
        }

        // Check for existing Vendor Member by emailId
        const existingVendorByEmail = await VendorMember.findOne({ emailId });
        if (existingVendorByEmail) {
            return res.status(400).json({
                message: "Email is already registered. Please try with another email.",
            });
        }

        // Check for existing Vendor Member by mobileNumber
        const existingVendorByMobile = await VendorMember.findOne({ mobileNumber });
        if (existingVendorByMobile) {
            return res.status(400).json({
                message: "Mobile number is already registered. Please try with another number.",
            });
        }

        // Create new Vendor Member (initial registration)
        const vendorMember = new VendorMember({
            profilephoto,
            fullName,
            mobileNumber,
            alternateMobileNumber,
            fullAddress,
            emailId,
            addressProof,
            panCard,
            shopName,
            shopRegistrationProof,
            shopLogo,
            shopWebsite,
            shopAddress,
            shopAddressProof,
            gstNo,
            gstCertificate,
            panImage,
            cinNo,
            seedLicenseNo,
            pesticidesLicenseNo,
            fertilizerLicenseNo,
            otherLicenseNo,
            shopActLicense,
            gramPanchayatNoc,
            cancelledCheque,
            bankAccountNumber,
            bankAccountName,
            bankCode,
            bankName,
        });

        await vendorMember.save();

        // Send acknowledgment email
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: emailId,
            subject: "Vendor Registration Acknowledgment",
            html: vendorRegistrationAcknowledgment(),
        };

        transporter.sendMail(mailOptions, (error, info) => {
            if (error) {
                console.error("Error sending email:", error);
                return res
                    .status(500)
                    .json({ message: "Error sending acknowledgment email" });
            }
            res.status(201).json({
                message: "Vendor registration request sent successfully",
            });
        });
    } catch (error) {
        console.error("Error during vendor registration:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Vendor Member Login
// ======================
app.post("/api/vendor-member/login", async(req, res) => {
    const { emailId, password } = req.body;

    try {
        // Validate input
        if (!emailId || !password) {
            return res
                .status(400)
                .json({ message: "Email and password are required" });
        }

        // Find the vendor member by email
        const vendorMember = await VendorMember.findOne({ emailId });
        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found" });
        }
        // Check if login is disabled
        if (vendorMember.isLoginDisabled) {
            return res.status(403).json({
                message: "Your account login has been disabled. Contact your admin.",
            });
        }

        // Verify the password
        const isMatch = await bcrypt.compare(password, vendorMember.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid credentials" });
        }

        // Generate a JWT token
        const token = jwt.sign({ id: vendorMember._id },
            process.env.JWT_SECRET, { expiresIn: "2h" }
        );

        // Send the token and vendor member details
        res.cookie("vendorMemberSession", token, {
            httpOnly: true, // Prevent access via JavaScript
            secure: true, // Only send cookie over HTTPS
            sameSite: "none", // Allow cross-site requests
            maxAge: 8 * 60 * 60 * 1000, // 2 hours
        });

        res.status(200).json({
            message: "Login successful",
            token,
            vendorMember: {
                id: vendorMember._id,
                fullName: vendorMember.fullName,
                emailId: vendorMember.emailId,
                mobile: vendorMember.mobile,
            },
        });
    } catch (error) {
        console.error("Error during login:", error);
        res.status(500).json({ message: "Server error", error });
    }
});

// ======================
// Route: Fetch Vendor Member dashboard
// ======================
app.get("/api/vendor-member/dashboard", async(req, res) => {
    try {
        const token = req.cookies.vendorMemberSession;

        // Verify the token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const vendorMember = await VendorMember.findById(decoded.id);

        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found" });
        }

        // Return full registration details
        res.status(200).json({
            message: "Welcome to your dashboard",
            token,
            vendorMember: {
                id: vendorMember._id,
                profilephoto: vendorMember.profilephoto,
                fullName: vendorMember.fullName,
                mobileNumber: vendorMember.mobileNumber,
                alternateMobileNumber: vendorMember.alternateMobileNumber,
                fullAddress: vendorMember.fullAddress,
                emailId: vendorMember.emailId,
                addressProof: vendorMember.addressProof,
                panCard: vendorMember.panCard,
                shopName: vendorMember.shopName,
                shopRegistrationProof: vendorMember.shopRegistrationProof,
                shopLogo: vendorMember.shopLogo,
                shopWebsite: vendorMember.shopWebsite,
                shopAddress: vendorMember.shopAddress,
                shopAddressProof: vendorMember.shopAddressProof,
                gstNo: vendorMember.gstNo,
                gstCertificate: vendorMember.gstCertificate,
                panImage: vendorMember.panImage,
                cinNo: vendorMember.cinNo,
                seedLicenseNo: vendorMember.seedLicenseNo,
                pesticidesLicenseNo: vendorMember.pesticidesLicenseNo,
                fertilizerLicenseNo: vendorMember.fertilizerLicenseNo,
                otherLicenseNo: vendorMember.otherLicenseNo,
                shopActLicense: vendorMember.shopActLicense,
                gramPanchayatNoc: vendorMember.gramPanchayatNoc,
                cancelledCheque: vendorMember.cancelledCheque,
                bankAccountNumber: vendorMember.bankAccountNumber,
                bankAccountName: vendorMember.bankAccountName,
                bankCode: vendorMember.bankCode,
                bankName: vendorMember.bankName,
            },
        });
    } catch (error) {
        console.error("Error fetching details:", error);
        res.status(500).json({ message: "Server error", error });
    }
});

// ======================
// Product Request Schema
// ======================
const productRequestSchema = new mongoose.Schema({
    vendorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "VendorMember",
        required: true,
    },
    productImages: {
        type: [String],
        validate: {
            validator: function(images) {
                return images.length >= 2;
            },
            message: "At least two product images are required.",
        },
        required: true,
    },
    productName: {
        type: String,
        required: true,
        validate: {
            validator: function(name) {
                return name.split(" ").length >= 2;
            },
            message: "Product name must contain at least two words.",
        },
    },
    productBasedPrice: {
        type: Number,
        required: true,
        min: [0.01, "Product based price must be greater than zero."],
    },
    productBannerImages: {
        type: [String],
        validate: {
            validator: function(images) {
                return images.length >= 1;
            },
            message: "At least one product banner image is required.",
        },
        required: true,
    },
    productDescription: {
        type: String,
        required: true,
        validate: {
            validator: function(desc) {
                return desc.split(" ").length >= 5 && desc.split(" ").length <= 200;
            },
            message: "Product description must be between 5 and 200 words.",
        },
    },
    productBrandName: { type: String, required: true },
    category: { type: String, required: true },
    subCategory: { type: String, required: true },
    modeOfUse: { type: String, required: true },
    note: { type: String, required: true },
    descriptionSecond: { type: String },
    productChemicalComposition: { type: String },
    featuresAndBenefits: {
        type: [String],
        validate: {
            validator: function(features) {
                return features.length >= 1;
            },
            message: "At least one feature or benefit is required.",
        },
        required: true,
    },
    howToUse: {
        type: [String],
        validate: {
            validator: function(usage) {
                return usage.length >= 1;
            },
            message: "At least one usage instruction is required.",
        },
        required: true,
    },
    doses: {
        type: [String],
        validate: {
            validator: function(doses) {
                return doses.length >= 1;
            },
            message: "At least one dose instruction is required.",
        },
        required: true,
    },
    youtubeVideoLinks: { type: [String] },
    faqs: {
        type: [{
            question: { type: String, required: true },
            answer: { type: String, required: true },
        }, ],
        validate: {
            validator: function(faqs) {
                return faqs.length >= 1;
            },
            message: "At least one FAQ is required.",
        },
        required: true,
    },
    sellerDetails: {
        shopName: { type: String, required: true },
        gstNo: { type: String, required: true },
    },
    status: {
        type: String,
        enum: ["pending", "approved", "rejected"],
        default: "pending",
    },
}, { timestamps: true });

const ProductRequest = mongoose.model("ProductRequest", productRequestSchema);

// ======================
// Product Request Route
// ======================
app.post("/api/vendor-member/product-request", async(req, res) => {
    try {
        const token = req.cookies.vendorMemberSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Find the Vendor Member
        const vendorMember = await VendorMember.findById(decoded.id);
        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found." });
        }

        // Extract product data from request body
        const {
            productImages,
            productName,
            productBasedPrice,
            productBannerImages,
            productDescription,
            category,
            subCategory,
            modeOfUse,
            note,
            descriptionSecond,
            productChemicalComposition,
            featuresAndBenefits,
            howToUse,
            doses,
            youtubeVideoLinks,
            faqs,
        } = req.body;

        // Create new product request
        const newProductRequest = new ProductRequest({
            vendorId: vendorMember._id,
            productImages,
            productName,
            productBasedPrice,
            productBannerImages,
            productDescription,
            productBrandName: vendorMember.shopName, // Auto-filled from vendor member details
            category,
            subCategory,
            modeOfUse,
            note,
            descriptionSecond,
            productChemicalComposition,
            featuresAndBenefits,
            howToUse,
            doses,
            youtubeVideoLinks,
            faqs,
            sellerDetails: {
                shopName: vendorMember.shopName,
                gstNo: vendorMember.gstNo,
            },
        });

        // Save product request
        await newProductRequest.save();
        res.status(201).json({
            message: "Product request submitted successfully.",
            productRequest: newProductRequest,
        });
    } catch (error) {
        console.error("Error submitting product request:", error);
        res.status(500).json({ error: error });
    }
});

// ======================
// Route: Get All Pending Product Requests for the Vendor
// ======================
app.get("/api/vendor-member/product-request", async(req, res) => {
    try {
        const token = req.cookies.vendorMemberSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Find the Vendor Member
        const vendorMember = await VendorMember.findById(decoded.id);
        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found." });
        }

        const pendingProductRequests = await ProductRequest.find({
            vendorId: vendorMember._id,
            status: "pending",
        }).select("productName status productImages category productBasedPrice");

        if (pendingProductRequests.length === 0) {
            return res
                .status(404)
                .json({ message: "No pending product requests found." });
        }

        res.status(200).json({
            message: "Pending product requests fetched successfully.",
            pendingProductRequests,
        });
    } catch (error) {
        console.error("Error fetching pending product requests:", error);
        res
            .status(500)
            .json({ message: "Error fetching pending product requests." });
    }
});

// ======================
// Route: Get Product Request Details by ID
// ======================
app.get("/api/vendor-member/product-request/:id", async(req, res) => {
    try {
        const token = req.cookies.vendorMemberSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Find the Vendor Member
        const vendorMember = await VendorMember.findById(decoded.id);
        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found." });
        }

        // Find the product request by ID
        const productRequest = await ProductRequest.findOne({
            vendorId: vendorMember._id,
            _id: req.params.id,
        });

        if (!productRequest) {
            return res.status(404).json({ message: "Product request not found." });
        }

        // Return the product request details
        res.status(200).json({
            message: "Product request details fetched successfully.",
            productRequest,
        });
    } catch (error) {
        console.error("Error fetching product request details:", error);
        res
            .status(500)
            .json({ message: "Error fetching product request details." });
    }
});

// ======================
// Route: Update Product Request (Only Pending Status Allowed to Update)
// ======================

app.patch("/api/vendor-member/product-request/:id", async(req, res) => {
    try {
        const token = req.cookies.vendorMemberSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Find the Vendor Member
        const vendorMember = await VendorMember.findById(decoded.id);
        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found." });
        }

        // Find the Product Request by ID
        const productRequest = await ProductRequest.findById(req.params.id);
        if (!productRequest) {
            return res.status(404).json({ message: "Product Request not found." });
        }

        // Check if the status is pending before allowing updates
        if (productRequest.status !== "pending") {
            return res.status(400).json({
                message: "You cannot update this product request because its status is not pending.",
            });
        }

        // Extract the updatable product data from the request body
        const {
            productImages,
            productName,
            productBasedPrice,
            productBannerImages,
            productDescription,
            category,
            subCategory,
            modeOfUse,
            note,
            descriptionSecond,
            productChemicalComposition,
            featuresAndBenefits,
            howToUse,
            doses,
            youtubeVideoLinks,
            faqs,
        } = req.body;

        // Update the product request, but do not allow the auto-filled fields to be changed
        productRequest.productImages =
            productImages || productRequest.productImages;
        productRequest.productName = productName || productRequest.productName;
        productRequest.productBasedPrice =
            productBasedPrice || productRequest.productBasedPrice;
        productRequest.productBannerImages =
            productBannerImages || productRequest.productBannerImages;
        productRequest.productDescription =
            productDescription || productRequest.productDescription;
        productRequest.category = category || productRequest.category;
        productRequest.subCategory = subCategory || productRequest.subCategory;
        productRequest.modeOfUse = modeOfUse || productRequest.modeOfUse;
        productRequest.note = note || productRequest.note;
        productRequest.descriptionSecond =
            descriptionSecond || productRequest.descriptionSecond;
        productRequest.productChemicalComposition =
            productChemicalComposition || productRequest.productChemicalComposition;
        productRequest.featuresAndBenefits =
            featuresAndBenefits || productRequest.featuresAndBenefits;
        productRequest.howToUse = howToUse || productRequest.howToUse;
        productRequest.doses = doses || productRequest.doses;
        productRequest.youtubeVideoLinks =
            youtubeVideoLinks || productRequest.youtubeVideoLinks;
        productRequest.faqs = faqs || productRequest.faqs;

        // Save the updated product request
        await productRequest.save();

        res.status(200).json({
            message: "Product request updated successfully.",
            productRequest,
        });
    } catch (error) {
        console.error("Error updating product request:", error);
        res.status(500).json({ message: "Error updating product request" });
    }
});

// ======================
// Route: Get Approved Products for a Vendor Member
// ======================

app.get("/api/vendor-member/approved-products", async(req, res) => {
    try {
        const token = req.cookies.vendorMemberSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Get vendorId from decoded token
        const vendorId = decoded.id;

        // Fetch approved products for the specific vendor member
        const approvedProducts = await Product.find({ vendorId, status: "approved" },
            "-MRP -toggleSell -sellPrice -createdAt -updatedAt -__v"
        );

        if (approvedProducts.length === 0) {
            return res.status(404).json({
                message: "No approved products found for this vendor member.",
            });
        }

        res.status(200).json({
            message: "Approved products fetched successfully.",
            approvedProducts,
        });
    } catch (error) {
        console.error("Error fetching approved products:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Routes (Vendor Member Logout)
// ======================

app.post("/api/vendor-member/logout", async(req, res) => {
    try {
        const token = req.cookies.vendorMemberSession;

        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        res.clearCookie("vendorMemberSession", {
            httpOnly: true,
            secure: true,
            sameSite: "none",
        });

        res.status(200).json({ message: "Logged out successfully" });
    } catch (error) {
        console.error("Error during logout:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ====================== ====================== \\
//           Vender Section End                  \\
// ====================== ====================== \\

// ====================== ====================== \\
//           Vender Admin Section Start          \\
// ====================== ====================== \\

// ======================
// Schema (Vendor Admin)
// ======================
const vendorAdminSchema = new mongoose.Schema({
    employmentId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true },
    dob: { type: Date },
    officialEmail: { type: String, required: true, unique: true },
    password: { type: String },
    isLoginDisabled: { type: Boolean, default: false },
}, { timestamps: true });

const VendorAdmin = mongoose.model("VendorAdmin", vendorAdminSchema);

// ======================
// Route (Register Vendor Admin) Delete this
// ======================

app.post("/api/vendor-admin/register", async(req, res) => {
    try {
        const { employmentId, fullName, dob, officialEmail } = req.body;

        // Check for existing Vendor Admin by Employment ID or Official Email
        const existingAdmin = await VendorAdmin.findOne({
            $or: [{ employmentId }, { officialEmail }],
        });

        // Return error if either Employment ID or Email already exists
        if (existingAdmin) {
            return res.status(400).json({
                message: "Employment ID or Email is already registered",
            });
        }

        // Create a new Vendor Admin
        const vendorAdmin = new VendorAdmin({
            employmentId,
            fullName,
            dob,
            officialEmail,
        });

        // Save the new Vendor Admin to the database
        await vendorAdmin.save();

        // Send success response with registered Vendor Admin details
        res.status(201).json({
            message: "Vendor Admin registered successfully",
            vendorAdmin,
        });
    } catch (error) {
        // Handle server errors
        console.error("Error during vendor admin registration:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route (Send Login Password for Vendor Admin)
// ======================

app.post("/api/vendor-admin/send-password", async(req, res) => {
    try {
        const { officialEmail } = req.body;

        // Check if Vendor Admin exists by officialEmail
        const admin = await VendorAdmin.findOne({ officialEmail });
        if (!admin) {
            return res.status(400).json({
                message: "Email is not registered",
            });
        }

        // Generate a random password
        const password = generateRandomPassword(); // Utility function to generate random password
        const hashedPassword = await bcrypt.hash(password, 10); // Hash the generated password

        // Update the password in the database
        admin.password = hashedPassword;
        await admin.save();

        // Configure email options for sending the password
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: officialEmail,
            subject: "Your Vendor Admin Login Password",
            html: vendorAdminLoginPassword(password),
        };

        // Send the email with the generated password
        transporter.sendMail(mailOptions, (error) => {
            if (error) {
                console.error("Error sending email:", error);
                return res.status(500).json({
                    message: "Error sending email. Please try again.",
                });
            }
            res.status(200).json({
                message: "Password sent to your registered email",
            });
        });
    } catch (error) {
        // Handle server errors
        console.error("Error during sending password:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route (Vendor Admin Login)
// ======================

app.post("/api/vendor-admin/login", async(req, res) => {
    try {
        const { officialEmail, password } = req.body;

        // Check for Vendor Admin by officialEmail
        const admin = await VendorAdmin.findOne({ officialEmail });

        // Validate email and password
        if (!admin || !(await bcrypt.compare(password, admin.password))) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        // Check if login is disabled for the admin
        if (admin.isLoginDisabled) {
            return res.status(403).json({
                message: "Your account login has been disabled. Contact your admin.",
            });
        }

        // Generate JWT token for session
        const token = jwt.sign({ id: admin._id, email: admin.officialEmail },
            process.env.JWT_SECRET, { expiresIn: "2h" }
        );

        // Set the JWT token in a cookie
        res.cookie("vendorAdminSession", token, {
            httpOnly: true, // Prevent access via JavaScript
            secure: true, // Only send cookie over HTTPS
            sameSite: "none", // Allow cross-site requests
            maxAge: 8 * 60 * 60 * 1000, // Cookie expiration time (2 hours)
        });

        // Respond with success and admin details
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
        // Handle server errors
        console.error("Error during vendor admin login:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Fetch Vendor Admin Dashboard
// ======================
app.get("/api/vendor-admin/dashboard", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Verify the token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const vendorAdmin = await VendorAdmin.findById(decoded.id);

        if (!vendorAdmin) {
            return res.status(404).json({ message: "Vendor Admin not found" });
        }

        // Return full admin details
        res.status(200).json({
            message: "Welcome to your dashboard",
            token,
            vendorAdmin: {
                id: vendorAdmin._id,
                employmentId: vendorAdmin.employmentId,
                fullName: vendorAdmin.fullName,
                dob: vendorAdmin.dob,
                officialEmail: vendorAdmin.officialEmail,
            },
        });
    } catch (error) {
        console.error("Error fetching Vendor Admin dashboard:", error);
        res.status(500).json({ message: "Server error", error });
    }
});

// ======================
// Routes (Fetch Vendor Member Requests pending vaala)
// ======================
app.get(
    "/api/vendor-admin/vendor-member/pending-registration-requests",
    async(req, res) => {
        try {
            const token = req.cookies.vendorAdminSession;

            // Check if the token exists
            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied" });
            }

            // Verify the JWT token
            let decoded;
            try {
                decoded = jwt.verify(token, process.env.JWT_SECRET);
            } catch (err) {
                return res
                    .status(401)
                    .json({ message: "Invalid token, authorization denied" });
            }

            // Check if the user is a Vendor Admin
            const admin = await VendorAdmin.findById(decoded.id);
            if (!admin) {
                return res.status(403).json({
                    message: "Access denied. Only Vendor Admins can view this information.",
                });
            }

            // Fetch all Vendor Member registration requests with pending status
            const vendorRequests = await VendorMember.find({ registrationStatus: "pending" }, { updatedAt: 0, __v: 0 });

            // Check if there are no pending requests
            if (!vendorRequests.length) {
                return res.status(404).json({
                    message: "No pending vendor registration requests found.",
                });
            }

            // Respond with the fetched vendor requests
            res.status(200).json({
                message: "Pending vendor registration requests fetched successfully.",
                vendorRequests,
            });
        } catch (error) {
            console.error("Error fetching vendor registration requests:", error);
            res
                .status(500)
                .json({ message: "Server error. Please try again later." });
        }
    }
);

// ======================
// Routes (Fetch Vendor Member Requests approved vaala)
// ======================
// app.get( "/api/vendor-admin/vendor-member/approved-registration-requests",
//   async (req, res) => {
//     try {
//       const token = req.cookies.vendorAdminSession;

//       // Check if the token exists
//       if (!token) {
//         return res
//           .status(401)
//           .json({ message: "No token, authorization denied" });
//       }

//       // Verify the JWT token
//       let decoded;
//       try {
//         decoded = jwt.verify(token, process.env.JWT_SECRET);
//       } catch (err) {
//         return res
//           .status(401)
//           .json({ message: "Invalid token, authorization denied" });
//       }

//       // Check if the user is a Vendor Admin
//       const admin = await VendorAdmin.findById(decoded.id);
//       if (!admin) {
//         return res.status(403).json({
//           message:
//             "Access denied. Only Vendor Admins can view this information.",
//         });
//       }

//       // Fetch all Vendor Member registration requests with pending status
//       const vendorRequests = await VendorMember.find(
//         { registrationStatus: "approved" },
//         { updatedAt: 0, __v: 0 }
//       );

//       // Check if there are no approved requests
//       if (!vendorRequests.length) {
//         return res.status(404).json({
//           message: "No approved vendor registration requests found.",
//         });
//       }

//       // Respond with the fetched vendor requests
//       res.status(200).json({
//         message: "Approved vendor registration requests fetched successfully.",
//         vendorRequests,
//       });
//     } catch (error) {
//       console.error("Error fetching vendor registration requests:", error);
//       res
//         .status(500)
//         .json({ message: "Server error. Please try again later." });
//     }
//   }
// );

// ======================
// Routes (Fetch Vendor Member Requests rejected vaala)
// ======================
app.get(
    "/api/vendor-admin/vendor-member/rejected-registration-requests",
    async(req, res) => {
        try {
            const token = req.cookies.vendorAdminSession;

            // Check if the token exists
            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied" });
            }

            // Verify the JWT token
            let decoded;
            try {
                decoded = jwt.verify(token, process.env.JWT_SECRET);
            } catch (err) {
                return res
                    .status(401)
                    .json({ message: "Invalid token, authorization denied" });
            }

            // Check if the user is a Vendor Admin
            const admin = await VendorAdmin.findById(decoded.id);
            if (!admin) {
                return res.status(403).json({
                    message: "Access denied. Only Vendor Admins can view this information.",
                });
            }

            // Fetch all Vendor Member registration requests with pending status
            const vendorRequests = await VendorMember.find({ registrationStatus: "rejected" }, { updatedAt: 0, __v: 0 });

            // Check if there are no approved requests
            if (!vendorRequests.length) {
                return res.status(404).json({
                    message: "No approved vendor registration requests found.",
                });
            }

            // Respond with the fetched vendor requests
            res.status(200).json({
                message: "Approved vendor registration requests fetched successfully.",
                vendorRequests,
            });
        } catch (error) {
            console.error("Error fetching vendor registration requests:", error);
            res
                .status(500)
                .json({ message: "Server error. Please try again later." });
        }
    }
);

// ======================
// Routes (Update Vendor Member Registration Status)
// ======================

app.patch(
    "/api/vendor-admin/vendor-member/update-status/:id",
    async(req, res) => {
        try {
            const token = req.cookies.vendorAdminSession;

            // Check token
            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied" });
            }

            // Verify token
            let decoded;
            try {
                decoded = jwt.verify(token, process.env.JWT_SECRET);
            } catch (err) {
                return res
                    .status(401)
                    .json({ message: "Invalid token, authorization denied" });
            }

            // Ensure user is Vendor Admin
            const admin = await VendorAdmin.findById(decoded.id);
            if (!admin) {
                return res.status(403).json({
                    message: "Access denied. Only Vendor Admins can update the status.",
                });
            }

            const { id } = req.params;
            const { status, remark } = req.body;

            // Validate request body
            if (!status || !["approved", "rejected"].includes(status)) {
                return res
                    .status(400)
                    .json({ message: "Status must be either 'approved' or 'rejected'." });
            }

            // Find the vendor member
            const vendorMember = await VendorMember.findById(id);
            if (!vendorMember) {
                return res.status(404).json({ message: "Vendor Member not found." });
            }

            // Prevent changing status if it's already 'approved' or 'rejected'
            if (vendorMember.registrationStatus === "approved") {
                return res.status(400).json({
                    message: "This vendor has already been approved and cannot be changed.",
                });
            }

            if (
                vendorMember.registrationStatus === "rejected" &&
                status === "approved"
            ) {
                return res.status(400).json({
                    message: "This vendor's registration has been rejected, status cannot be changed to approved.",
                });
            }

            // Prepare the update data
            const updateData = { registrationStatus: status };
            if (status === "rejected") updateData.remark = remark;

            // Update the vendor member status
            const updatedMember = await VendorMember.findOneAndUpdate({ _id: id }, { $set: updateData }, { new: true });

            if (!updatedMember) {
                return res
                    .status(404)
                    .json({ message: "Vendor Member not found or no changes made." });
            }

            // Send the email based on the status
            if (status === "approved") {
                const password = generateRandomPassword(); // Utility function to generate random password

                const hashedPassword = await bcrypt.hash(password, 10);

                // Update the password and send the email
                vendorMember.password = hashedPassword;
                await vendorMember.save(); // Save the password in the database

                const mailOptions = {
                    from: process.env.EMAIL_USER,
                    to: vendorMember.emailId,
                    subject: "Vendor Member Registration Approved",
                    html: vendorMemberRegistrationApproved(
                        vendorMember.emailId,
                        password
                    ),
                };

                transporter.sendMail(mailOptions, (error) => {
                    if (error) {
                        console.error("Error sending approval email:", error);
                    }
                });
            } else if (status === "rejected") {
                const mailOptions = {
                    from: process.env.EMAIL_USER,
                    to: vendorMember.emailId,
                    subject: "Vendor Member Registration Rejected",
                    html: vendorMemberRegistrationRejected(remark),
                };

                transporter.sendMail(mailOptions, (error) => {
                    if (error) {
                        console.error("Error sending rejection email:", error);
                    }
                });
            }

            res.status(200).json({
                message: `Vendor Member status updated to ${status}`,
                updatedMember,
            });
        } catch (error) {
            console.error("Error updating vendor registration status:", error);
            res
                .status(500)
                .json({ message: "Server error. Please try again later." });
        }
    }
);

// ======================
// Password Regeneration History Schema and Model
// ======================
const vendorPasswordRegenerationHistorySchema = new mongoose.Schema({
    id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "VendorMember", // Reference to the VendorMember model
        required: true,
    },
    regenerationHistory: [{
        regeneratedBy: {
            type: String, // Name or identifier of the Vendor Admin
            required: true,
        },
        regeneratedAt: {
            type: Date,
            default: Date.now, // Timestamp when the password was regenerated
        },
    }, ],
});

const VendorPasswordRegenerationHistory = mongoose.model(
    "VendorPasswordRegenerationHistory",
    vendorPasswordRegenerationHistorySchema
);

// ======================
// Route: Regenerate Vendor Member Password with History
// ======================

app.put("/api/vendor-admin/regenerate-password/:id", async(req, res) => {
    const { id } = req.params;

    try {
        const token = req.cookies.vendorAdminSession;

        // Check if the token exists
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        // Verify the token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Fetch Vendor Admin details
        const vendorAdmin = await VendorAdmin.findById(decoded.id);
        if (!vendorAdmin) {
            return res.status(404).json({ message: "Vendor Admin not found" });
        }

        // Find Vendor Member by ID
        const vendorMember = await VendorMember.findById(id);
        if (!vendorMember) {
            return res
                .status(404)
                .json({ message: "Vendor Member not found with this ID" });
        }

        // Generate a new password
        const newPassword = generateCustomerPassword();

        // Hash the new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Update the Vendor Member's password
        vendorMember.password = hashedPassword;
        await vendorMember.save();

        // Track password regeneration in history
        let passwordHistory = await VendorPasswordRegenerationHistory.findOne({
            id,
        });

        if (!passwordHistory) {
            // Create a new history record if none exists
            passwordHistory = new VendorPasswordRegenerationHistory({
                id,
                regenerationHistory: [],
            });
        }

        // Add regeneration details
        passwordHistory.regenerationHistory.push({
            regeneratedBy: `Vendor Admin: ${vendorAdmin.fullName}`,
        });

        // Save the updated history
        await passwordHistory.save();

        res.status(200).json({
            message: "Password regenerated successfully",
            vendorMember: {
                id: vendorMember._id,
                fullName: vendorMember.fullName,
                emailId: vendorMember.emailId,
            },
            actualPassword: newPassword, // Provide the new password
            history: passwordHistory.regenerationHistory, // Include password regeneration history
        });
    } catch (error) {
        console.error("Error while regenerating password:", error);
        res.status(500).json({ message: "Server error", error });
    }
});

// ======================
// Routes (Vendor Member Registration request send by vender admin)
// ======================

app.post(
    "/api/vendor-admin/vender-admin-register-request",
    async(req, res) => {
        try {
            const token = req.cookies.vendorAdminSession;

            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied" });
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            const vendorAdmin = await VendorAdmin.findById(decoded.id);
            if (!vendorAdmin) {
                return res.status(404).json({ message: "Vendor Admin not found" });
            }

            const {
                profilephoto,
                fullName,
                mobileNumber,
                alternateMobileNumber,
                fullAddress,
                emailId,
                addressProof,
                panCard,
                shopName,
                shopRegistrationProof,
                shopLogo,
                shopWebsite,
                shopAddress,
                shopAddressProof,
                gstNo,
                gstCertificate,
                panImage,
                cinNo,
                seedLicenseNo,
                pesticidesLicenseNo,
                fertilizerLicenseNo,
                otherLicenseNo,
                shopActLicense,
                gramPanchayatNoc,
                cancelledCheque,
                bankAccountNumber,
                bankAccountName,
                bankCode,
                bankName,
            } = req.body;

            // Validate if images are smaller than 1MB
        // const validateImageSize = (image) => {
        //     const buffer = Buffer.from(image, "base64");
        //     return buffer.length <= 1048576; // 1MB in bytes
        // };

        // if (!validateImageSize(addressProof) ||
        //     !validateImageSize(profilephoto) ||
        //     !validateImageSize(panCard) ||
        //     !validateImageSize(shopRegistrationProof) ||
        //     !validateImageSize(shopLogo) ||
        //     !validateImageSize(shopAddressProof) ||
        //     !validateImageSize(gstCertificate) ||
        //     !validateImageSize(panImage) ||
        //     !validateImageSize(shopActLicense) ||
        //     !validateImageSize(gramPanchayatNoc) ||
        //     !validateImageSize(cancelledCheque)
        // ) {
        //     return res.status(400).json({ message: "Some images exceed 1MB" });
        // }

            // Check for existing Vendor Member by emailId
            const existingVendorByEmail = await VendorMember.findOne({ emailId });
            if (existingVendorByEmail) {
                return res.status(400).json({
                    message: "Email is already registered. Please try with another email.",
                });
            }

            // Check for existing Vendor Member by mobileNumber
            const existingVendorByMobile = await VendorMember.findOne({
                mobileNumber,
            });
            if (existingVendorByMobile) {
                return res.status(400).json({
                    message: "Mobile number is already registered. Please try with another number.",
                });
            }

            // Create new Vendor Member (initial registration)
            const vendorMember = new VendorMember({
                profilephoto,
                fullName,
                mobileNumber,
                alternateMobileNumber,
                fullAddress,
                emailId,
                addressProof,
                panCard,
                shopName,
                shopRegistrationProof,
                shopLogo,
                shopWebsite,
                shopAddress,
                shopAddressProof,
                gstNo,
                gstCertificate,
                panImage,
                cinNo,
                seedLicenseNo,
                pesticidesLicenseNo,
                fertilizerLicenseNo,
                otherLicenseNo,
                shopActLicense,
                gramPanchayatNoc,
                cancelledCheque,
                bankAccountNumber,
                bankAccountName,
                bankCode,
                bankName,
            });

            await vendorMember.save();

            // Send acknowledgment email
            const mailOptions = {
                from: process.env.EMAIL_USER,
                to: emailId,
                subject: "Vendor Registration Acknowledgment",
                html: vendorRegistrationAcknowledgment(),
            };

            transporter.sendMail(mailOptions, (error, info) => {
                if (error) {
                    console.error("Error sending email:", error);
                    return res
                        .status(500)
                        .json({ message: "Error sending acknowledgment email" });
                }
                res.status(201).json({
                    message: "Vendor registration request sent successfully",
                });
            });
        } catch (error) {
            console.error("Error during vendor registration:", error);
            res
                .status(500)
                .json({ message: "Server error. Please try again later." });
        }
    }
);

// ======================
// Route: Toggle Vendor Member Login Status
// ======================
app.patch("/api/vendor-admin/vendor-members/toggle-login/:id", async (req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Check if the token exists
        if (!token) {
            return res.status(401).json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res.status(401).json({ message: "Invalid token, authorization denied" });
        }

        // Find Vendor Member by ID
        const vendorMember = await VendorMember.findById(req.params.id);
        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found" });
        }

        // Toggle loginDisabled status
        vendorMember.isLoginDisabled = !vendorMember.isLoginDisabled;
        await vendorMember.save();

        // Update all related products' isActive status
        const newStatus = vendorMember.isLoginDisabled ? false : true;
        await Product.updateMany({ vendorId: vendorMember._id }, { isActive: newStatus });

        res.status(200).json({
            message: `Vendor Member login ${vendorMember.isLoginDisabled ? "disabled" : "enabled"}`,
            loginDisabled: vendorMember.isLoginDisabled,
            productsUpdated: true,
        });
    } catch (error) {
        console.error("Error toggling login status for Vendor Member:", error);
        res.status(500).json({ message: "Error toggling login status" });
    }
});

// ======================
// Route: Get All Pending Product Requests for Vendor Admin (Selected Fields)
// ======================
app.get(
    "/api/vendor-admin/vender-member/pending-product-request",
    async(req, res) => {
        try {
            const token = req.cookies.vendorAdminSession;

            // Validate token
            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied." });
            }

            let decoded;
            try {
                decoded = jwt.verify(token, process.env.JWT_SECRET);
            } catch (error) {
                return res
                    .status(401)
                    .json({ message: "Invalid token, authorization denied." });
            }

            // Find Vendor Admin
            const vendorAdmin = await VendorAdmin.findById(decoded.id); // Assuming there's a VendorAdmin model
            if (!vendorAdmin) {
                return res.status(404).json({ message: "Vendor Admin not found." });
            }

            // Fetch all pending product requests for Vendor Admin
            const pendingProductRequests = await ProductRequest.find({
                status: "pending",
            }).select("productName status productImages category productBasedPrice"); // Fields to be included

            if (pendingProductRequests.length === 0) {
                return res
                    .status(404)
                    .json({ message: "No pending product requests found." });
            }

            // Return the list of pending product requests
            res.status(200).json({
                message: "Pending product requests fetched successfully.",
                pendingProductRequests,
            });
        } catch (error) {
            console.error("Error fetching pending product requests:", error);
            res
                .status(500)
                .json({ message: "Error fetching pending product requests." });
        }
    }
);

// ======================
// Route: Get Full Details of a Pending Product Request by ID (For Vendor Admin)
// ======================
app.get(
    "/api/vendor-admin/vender-member/pending-product-request/:id",
    async(req, res) => {
        try {
            const token = req.cookies.vendorAdminSession;

            // Validate token
            if (!token) {
                return res
                    .status(401)
                    .json({ message: "No token, authorization denied." });
            }

            let decoded;
            try {
                decoded = jwt.verify(token, process.env.JWT_SECRET);
            } catch (error) {
                return res
                    .status(401)
                    .json({ message: "Invalid token, authorization denied." });
            }

            // Find Vendor Admin
            const vendorAdmin = await VendorAdmin.findById(decoded.id); // Assuming there's a VendorAdmin model
            if (!vendorAdmin) {
                return res.status(404).json({ message: "Vendor Admin not found." });
            }

            // Find the Product Request by ID
            const productRequest = await ProductRequest.findById(req.params.id);

            if (!productRequest) {
                return res.status(404).json({ message: "Product request not found." });
            }

            // Return the full details of the product request
            res.status(200).json({
                message: "Product request details fetched successfully.",
                productRequest,
            });
        } catch (error) {
            console.error("Error fetching product request details:", error);
            res
                .status(500)
                .json({ message: "Error fetching product request details." });
        }
    }
);

// ======================
// Route: Approve Product Schema
// ======================

const productSchema = new mongoose.Schema({
    vendorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "VendorMember",
        required: true,
    },
    productName: { type: String, required: true },
    productDescription: { type: String, required: true },
    productImages: [{ type: String, required: true }],
    productBannerImages: [{ type: String, required: true }],
    productBrandName: { type: String, required: true },
    category: { type: String, required: true },
    subCategory: { type: String, required: true },
    modeOfUse: { type: String, required: true },
    note: { type: String, required: true },
    descriptionSecond: { type: String },
    productChemicalComposition: { type: String },
    featuresAndBenefits: [{ type: String, required: true }],
    howToUse: [{ type: String, required: true }],
    doses: [{ type: String, required: true }],
    youtubeVideoLinks: [{ type: String }],
    faqs: [{
        question: { type: String, required: true },
        answer: { type: String, required: true },
    }, ],
    sellerDetails: {
        shopName: { type: String, required: true },
        gstNo: { type: String, required: true },
    },
    productBasedPrice: { type: Number, required: true },
    MRP: { type: Number, required: true },
    toggleSell: { type: Boolean, default: false },
    sellPrice: {
        type: Number,
        default: 0, // Default to 0 if not provided
    },
    isActive: { type: Boolean, default: true },
    status: {
        type: String,
        enum: ["pending", "approved", "rejected"],
        default: "pending",
    },
}, { timestamps: true });

// Pre-save hook to enforce sellPrice logic
productSchema.pre("save", function(next) {
    if (!this.toggleSell) {
        this.sellPrice = 0; // Reset sellPrice to 0 when toggleSell is false
    }
    next();
});

const Product = mongoose.model("Product", productSchema);

// ======================
// Route:  Approve the Product
// ======================
app.patch("/api/vendor-admin/approve-product/:id", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Find the pending product request by ID
        const productRequest = await ProductRequest.findById(req.params.id);
        if (!productRequest) {
            return res.status(404).json({ message: "Product request not found." });
        }

        // Extract fields from request body
        const { MRP, toggleSell, sellPrice } = req.body;

        // Validation: MRP must be greater than productBasePrice
        if (MRP <= productRequest.productBasedPrice) {
            return res.status(400).json({
                message: "MRP must be greater than the product's base price.",
            });
        }

        // Validation: If toggleSell is true, sellPrice is required
        if (toggleSell && (!sellPrice || sellPrice <= 0)) {
            return res.status(400).json({
                message: "Sell price is required and must be greater than 0 when toggleSell is true.",
            });
        }

        // Validation: sellPrice must be less than or equal to MRP
        if (toggleSell && sellPrice > MRP) {
            return res.status(400).json({
                message: "Sell price cannot exceed MRP.",
            });
        }

        // Create a new product in the Product schema
        const newProduct = new Product({
            vendorId: productRequest.vendorId,
            productImages: productRequest.productImages,
            productName: productRequest.productName,
            productDescription: productRequest.productDescription,
            productBrandName: productRequest.productBrandName,
            productBasedPrice: productRequest.productBasedPrice,
            productBannerImages: productRequest.productBannerImages,
            category: productRequest.category,
            subCategory: productRequest.subCategory,
            modeOfUse: productRequest.modeOfUse,
            note: productRequest.note,
            descriptionSecond: productRequest.descriptionSecond,
            productChemicalComposition: productRequest.productChemicalComposition,
            featuresAndBenefits: productRequest.featuresAndBenefits,
            howToUse: productRequest.howToUse,
            doses: productRequest.doses,
            youtubeVideoLinks: productRequest.youtubeVideoLinks,
            faqs: productRequest.faqs,
            sellerDetails: productRequest.sellerDetails,
            MRP,
            toggleSell,
            sellPrice: toggleSell ? sellPrice : 0, // Apply toggleSell logic
            status: "approved",
        });

        // Save the product to the Product schema
        await newProduct.save();

        // Delete the approved product request from the ProductRequest schema
        await productRequest.deleteOne();

        res.status(200).json({
            message: "Product approved and moved to Product schema successfully.",
            product: newProduct,
        });
    } catch (error) {
        console.error("Error approving product request:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: List of Approve Product
// ======================

app.get("/api/vendor-admin/products", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession  || req.cookies.advisoryMemberSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Fetch all products, selecting specific fields to return
        const products = await Product.find({},
            "productName category productBasedPrice MRP status subCategory productBrandName"
        );

        if (products.length === 0) {
            return res.status(404).json({ message: "No products found." });
        }

        res.status(200).json({
            message: "Products fetched successfully.",
            products,
        });
    } catch (error) {
        console.error("Error fetching products:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Approve Product  with ID
// ======================

app.get("/api/vendor-admin/products/:id", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        const productId = req.params.id;

        const product = await Product.findById(
            productId,
            "-__v -createdAt -updatedAt -faqs._id"
        );

        const stock = await Stock.findOne({ productId },
            "-_id -productId -createdAt -updatedAt -__v"
        );

        if (!product) {
            return res.status(404).json({ message: "Product not found." });
        }

        res.status(200).json({
            message: "Product fetched successfully.",
            product,
            stock: stock || {
                stockOnHold: 0,
                stockListedForSell: 0,
                totalStock: 0,
            },
        });
    } catch (error) {
        console.error("Error fetching product:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Schema: Stock Schema
// ======================
const stockSchema = new mongoose.Schema({
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true,
    },
    stockOnHold: { type: Number, default: 0 },
    stockListedForSell: { type: Number, default: 0 },
    totalStock: { type: Number, default: 0 }, // Total stock will be stored in the database
}, { timestamps: true });

// Ensure totalStock is always calculated correctly before save
stockSchema.pre("save", function (next) {
    this.stockOnHold = Number(this.stockOnHold) || 0;
    this.stockListedForSell = Number(this.stockListedForSell) || 0;
    this.totalStock = this.stockListedForSell + this.stockOnHold;
    next();
});

const Stock = mongoose.model("Stock", stockSchema);


// ======================
// Route: Add/Update Stock for Product
// ======================

app.patch("/api/vendor-admin/add-stock/:id", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        const productId = req.params.id;

        // Fetch the product by ID to ensure it exists
        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found." });
        }

        // Validate stock fields in request body
        const { stockOnHold, stockListedForSell } = req.body;
        if (stockOnHold === undefined || stockListedForSell === undefined) {
            return res.status(400).json({
                message: "Both stockOnHold and stockListedForSell are required.",
            });
        }

        // Update or create stock record in the Stock schema
        let stock = await Stock.findOne({ productId });
        if (!stock) {
            // Create a new stock record if it doesn't exist
            stock = new Stock({
                productId,
                stockOnHold: stockOnHold || 0,
                stockListedForSell: stockListedForSell || 0,
                totalStock: stockOnHold + stockListedForSell,
            });
        } else {
            // Update the existing stock record
            stock.stockOnHold = stockOnHold;
            stock.stockListedForSell = stockListedForSell;
            stock.totalStock = stockOnHold + stockListedForSell;
        }

        // Save the stock record
        await stock.save();

        res.status(200).json({
            message: "Stock updated successfully.",
            stock,
        });
    } catch (error) {
        console.error("Error updating stock:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Product Update History Schema
// ======================
const productUpdateHistorySchema = new mongoose.Schema({
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product", // Reference to the Product model
        required: true,
    },
    updateHistory: [{
        updatedBy: {
            type: String, // Name or identifier (e.g., admin username) of the person who made the update
            required: true,
        },
        updateDetails: {
            type: String, // Details about what was updated
            required: true,
        },
        updatedAt: {
            type: Date,
            default: Date.now, // Timestamp when the update occurred
        },
    }, ],
});

const ProductUpdateHistory = mongoose.model(
    "ProductUpdateHistory",
    productUpdateHistorySchema
);

app.patch("/api/vendor-admin/update-product/:id", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        const adminUsername = decoded.username; // Assuming the token includes the admin's username
        const productId = req.params.id;

        // Fetch the product by ID to ensure it exists
        const product = await Product.findById(productId);
        if (!product) {
            return res.status(404).json({ message: "Product not found." });
        }

        // Extract fields from request body
        const {
            productName,
            productDescription,
            productImages,
            productBannerImages,
            category,
            subCategory,
            modeOfUse,
            note,
            descriptionSecond,
            productChemicalComposition,
            featuresAndBenefits,
            howToUse,
            doses,
            youtubeVideoLinks,
            faqs,
            productBasedPrice,
            MRP,
            toggleSell,
            isActive,
            sellPrice,
        } = req.body;

        // Ensure non-editable fields are not updated
        const updatedFields = {
            ...(productName && { productName }),
            ...(productDescription && { productDescription }),
            ...(productImages && { productImages }),
            ...(productBannerImages && { productBannerImages }),
            ...(category && { category }),
            ...(subCategory && { subCategory }),
            ...(modeOfUse && { modeOfUse }),
            ...(note && { note }),
            ...(descriptionSecond && { descriptionSecond }),
            ...(productChemicalComposition && { productChemicalComposition }),
            ...(featuresAndBenefits && { featuresAndBenefits }),
            ...(howToUse && { howToUse }),
            ...(doses && { doses }),
            ...(youtubeVideoLinks && { youtubeVideoLinks }),
            ...(faqs && { faqs }),
            ...(productBasedPrice !== undefined && { productBasedPrice }),
            ...(MRP !== undefined && { MRP }),
            ...(toggleSell !== undefined && { toggleSell }),
            ...(isActive !== undefined && { isActive }),
            ...(toggleSell && sellPrice !== undefined && { sellPrice }),
        };

        // Adjust sellPrice based on toggleSell logic
        if (toggleSell === false) {
            updatedFields.sellPrice = 0; // Reset sellPrice to 0 when toggleSell is false
        }

        // Update product in the database
        const updatedProduct = await Product.findByIdAndUpdate(
            productId, { $set: updatedFields }, { new: true, runValidators: true }
        );

        // Prepare update details
        const updateDetails = Object.keys(updatedFields)
            .map((field) => `${field}: ${updatedFields[field]}`)
            .join(", ");

        // Log update history
        await ProductUpdateHistory.findOneAndUpdate({ productId }, {
            $push: {
                updateHistory: {
                    updatedBy: adminUsername,
                    updateDetails: updateDetails || "No significant changes",
                },
            },
        }, { upsert: true, new: true });

        res.status(200).json({
            message: "Product updated successfully.",
            product: updatedProduct,
        });
    } catch (error) {
        console.error("Error updating product:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Get Vendor Members
// ======================
app.get("/api/vendor-admin/get-vendor-members", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Fetch Vendor Members from the database
        const vendorMembers = await VendorMember.find({},
            "fullName shopName gstNo  shopName mobileNumber emailId"
        );
        if (!vendorMembers.length) {
            return res.status(404).json({ message: "No Vendor Members found." });
        }

        res.status(200).json({
            message: "Vendor Members fetched successfully.",
            vendorMembers,
        });
    } catch (error) {
        console.error("Error fetching Vendor Members:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Get Vendor Member Details with Products and Stock
// ======================
app.get("/api/vendor-admin/get-vendor-member-details/:id", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Fetch Vendor Member details
        const vendorMember = await VendorMember.findById(req.params.id);
        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found." });
        }

        // Fetch approved products for the Vendor Member
        const approvedProducts = await Product.find({
            vendorId: req.params.id,
            status: "approved",
        });

        // Fetch stock details for these products
        const productIds = approvedProducts.map((product) => product._id);
        const stockDetails = await Stock.find({ productId: { $in: productIds } });

        // Map stock details to the respective products
        const productsWithStock = approvedProducts.map((product) => {
            const stock = stockDetails.find(
                (stockItem) => stockItem.productId.toString() === product._id.toString()
            );
            return {
                ...product.toObject(),
                stock: stock || {
                    stockOnHold: 0,
                    stockListedForSell: 0,
                    totalStock: 0,
                }, // Default stock values if no stock found
            };
        });

        // Combine Vendor Member details and their products with stock
        const result = {
            vendorMember: vendorMember.toObject(),
            products: productsWithStock,
        };

        res.status(200).json({
            message: "Vendor Member details with approved products and stock fetched successfully.",
            data: result,
        });
    } catch (error) {
        console.error(
            "Error fetching Vendor Member details, products, and stock:",
            error
        );
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Toggle Vendor Member Login by Vendor Admin
// ======================
app.patch("/api/vendor-admin/vendor-members/toggle-login/:id", async (req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Check if the token exists
        if (!token) {
            return res.status(401).json({ message: "No token, authorization denied" });
        }

        // Verify the JWT token
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res.status(401).json({ message: "Invalid token, authorization denied" });
        }

        // Find Vendor Member by ID
        const vendorMember = await VendorMember.findById(req.params.id);
        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found" });
        }

        // Toggle loginDisabled status
        vendorMember.isLoginDisabled = !vendorMember.isLoginDisabled;
        await vendorMember.save();

        // Update all related products' isActive status
        const newStatus = vendorMember.isLoginDisabled ? false : true;
        await Product.updateMany({ vendorId: vendorMember._id }, { isActive: newStatus });

        res.status(200).json({
            message: `Vendor Member login ${vendorMember.isLoginDisabled ? "disabled" : "enabled"}`,
            loginDisabled: vendorMember.isLoginDisabled,
            productsUpdated: true,
        });
    } catch (error) {
        console.error("Error toggling login status for Vendor Member:", error);
        res.status(500).json({ message: "Error toggling login status" });
    }
});

// ======================
// Route: Add and Approve Product for a Vendor Member
// ======================
app.post("/api/vendor-admin/add-product", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Extract request data
        const {
            vendorId,
            productName,
            productDescription,
            productImages,
            productBannerImages,
            productBrandName,
            category,
            subCategory,
            modeOfUse,
            note,
            descriptionSecond,
            productChemicalComposition,
            featuresAndBenefits,
            howToUse,
            doses,
            youtubeVideoLinks,
            faqs,
            productBasedPrice,
            MRP,
            toggleSell,
            sellPrice,
        } = req.body;

        // Validate Vendor Member ID
        const vendorMember = await VendorMember.findById(vendorId);
        if (!vendorMember) {
            return res.status(404).json({ message: "Vendor Member not found." });
        }

        // Auto-fill seller details
        const sellerDetails = {
            shopName: vendorMember.shopName,
            gstNo: vendorMember.gstNo,
        };

        // Validation: MRP must be greater than productBasedPrice
        if (MRP <= productBasedPrice) {
            return res.status(400).json({
                message: "MRP must be greater than the product's base price.",
            });
        }

        // Validation: If toggleSell is true, sellPrice is required
        if (toggleSell && (!sellPrice || sellPrice <= 0)) {
            return res.status(400).json({
                message: "Sell price is required and must be greater than 0 when toggleSell is true.",
            });
        }

        // Validation: sellPrice must be less than or equal to MRP
        if (toggleSell && sellPrice > MRP) {
            return res.status(400).json({
                message: "Sell price cannot exceed MRP.",
            });
        }

        // Create a new Product entry
        const newProduct = new Product({
            vendorId,
            productName,
            productDescription,
            productImages,
            productBannerImages,
            productBrandName: productBrandName || vendorMember.shopName,
            category,
            subCategory,
            modeOfUse,
            note,
            descriptionSecond,
            productChemicalComposition,
            featuresAndBenefits,
            howToUse,
            doses,
            youtubeVideoLinks,
            faqs,
            sellerDetails,
            productBasedPrice,
            MRP,
            toggleSell,
            sellPrice: toggleSell ? sellPrice : 0, // Apply toggleSell logic
            status: "approved", // Auto-approve by Vendor Admin
        });

        // Save the Product to the database
        await newProduct.save();

        res.status(200).json({
            message: "Product added and approved successfully for the Vendor Member.",
            product: newProduct,
        });
    } catch (error) {
        console.error("Error adding and approving product:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Product Rejected Schema
// ======================
const productRejectedSchema = new mongoose.Schema({
    productName: { type: String, required: true },
    productBasedPrice: { type: Number, required: true },
    status: { type: String, enum: ["rejected"], default: "rejected" },
    productImages: [{ type: String, required: true }], // Images stored in base64
    remark: { type: String, required: true }, // Admin's reason for rejection
    rejectedAt: { type: Date, default: Date.now },
}, { timestamps: true });

const ProductRejected = mongoose.model(
    "ProductRejected",
    productRejectedSchema
);

// ======================
// Route: Reject Product Request (Vendor Admin)
// ======================

app.patch("/api/vendor-admin/reject-product/:id", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Find the product request by ID
        const productRequest = await ProductRequest.findById(req.params.id);
        if (!productRequest) {
            return res.status(404).json({ message: "Product request not found." });
        }

        // Extract remark from request body
        const { remark } = req.body;

        // Validation: Remark is required
        if (!remark || remark.trim().length === 0) {
            return res
                .status(400)
                .json({ message: "Remark is required for rejecting a product." });
        }

        // Create a new entry in the ProductRejected schema
        const rejectedProduct = new ProductRejected({
            productName: productRequest.productName,
            productBasedPrice: productRequest.productBasedPrice,
            productImages: productRequest.productImages,
            remark,
        });

        // Save the rejected product
        await rejectedProduct.save();

        // Delete the rejected product request from ProductRequest schema
        await productRequest.deleteOne();

        res.status(200).json({
            message: "Product rejected successfully and details moved to ProductRejected schema.",
            rejectedProduct,
        });
    } catch (error) {
        console.error("Error rejecting product request:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Route: Vendor Admin Get All Rejected Products List
// ======================

app.get("/api/vendor-admin/rejected-product", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        // Validate token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied." });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res
                .status(401)
                .json({ message: "Invalid token, authorization denied." });
        }

        // Fetch all rejected products
        const rejectedProducts = await ProductRejected.find({},
            "productName  MRP status "
        );

        if (rejectedProducts.length === 0) {
            return res.status(404).json({ message: "No rejected products found." });
        }

        res.status(200).json({
            message: "Rejected products fetched successfully.",
            rejectedProducts,
        });
    } catch (error) {
        console.error("Error fetching rejected products:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ======================
// Routes (Vendor Admin Logout)
// ======================

app.post("/api/vendor-admin/logout", async(req, res) => {
    try {
        const token = req.cookies.vendorAdminSession;

        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        res.clearCookie("vendorAdminSession", {
            httpOnly: true,
            secure: true,
            sameSite: "none",
        });

        res.status(200).json({ message: "Logged out successfully" });
    } catch (error) {
        console.error("Error during logout:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
});

// ====================== ====================== \\
//           Vender Admin Section End            \\
// ====================== ====================== \\

// ======================
// Routes (To Be Modularized Later)
// ======================







                    //========================================
                    // New dev Routes  (Ram Mane)
                    //=========================================



// ======================
// Transaction Details Routes 
// ======================



// upload transaction Details
app.use('/api/customers', require('./routes/paymentRoute'));

//=======================================================



// ======================
// Operational Admin Routes
// ======================

app.use("/api/operational-admin", require("./routes/operationalAdminRoute"));


// ======================
// Operaational Member Routes
//========================

app.use("/api/operational-member" , require("./routes/operationalMemberRoute"))

// app.use("/api/operational-member", require("./routes/operationalMemberRoute"));


// =======================
// Logistic Member Routes
// =======================

app.use("/api/logistic-member", require("./routes/logisticMemberRoute"));


//=====================================================================================

app.get("/", (req, res) => {
    res.send("API is running...Loptop");
});

// ======================
// Start the Server
// ======================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () =>
    console.log(`Server running on port http://localhost:${PORT}`)
);