const dotenv = require("dotenv");
const bcrypt = require("bcrypt");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const bodyParser = require("body-parser");
const QRCode = require('qrcode');


const { generateRandomPassword,transporter } = require("../Services/HelperFunction");
const advisoryAdminLoginPassword = require("../Mailtemplates/advisoryAdminLoginPassword");



const LogisticsMember = require("../models/LogisticsMember");


exports.registerLogisticMember = async (req, res) => {

    try {
        const { employmentId, fullName,dob, officialEmail } = req.body;

        // Check for existing logistic member by employment ID or email
        const existingMember = await LogisticsMember.findOne({
            $or: [{ employmentId }, { officialEmail }],
        });

        // If Employment ID or Email is already registered
        if (existingMember) {
            return res.status(400).json({ message: "Employment ID or Email is already registered" });
        }

        // Create a new instance of LogisticsMember
        const newMember = new LogisticsMember({
            employmentId,
            fullName,
            dob,
            officialEmail,
        });

        // Save the new logistic member to the database
        await newMember.save();

        // Respond with success message and registered member details
        res.status(201).json({
            message: "Logistic Member registered successfully",
            member: newMember,
        });
    } catch (error) {
        // Handle server errors
        console.error("Error during logistic member registration:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }

};



exports.sendLogisticMemberLoginPassword = async (req, res) => {

    try {
        const { officialEmail } = req.body;

        // Check if Logistic Member exists
        const member = await LogisticsMember.findOne({ officialEmail });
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
            subject: "Your Logistic Member Login Password",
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

};



exports.logisticMemberLogin = async (req, res) => {

    try {
        const { officialEmail, password } = req.body;

        // Check for Logistic Member
        const member = await LogisticsMember.findOne({ officialEmail });

        console.log(password, member.password);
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
        res.cookie("logisticMemberSession", token, {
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
        console.error("Error during logistic member login:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
};

exports.logisticMemberDashboard = async (req, res) => {

    try {
        const token = req.cookies.logisticMemberSession;

        // Verify the token
        if (!token) {
            return res
                .status(401)
                .json({ message: "No token, authorization denied" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const logisticMember = await LogisticsMember.findById(decoded.id);

        if (!logisticMember) {
            return res.status(404).json({ message: "Logistic Member not found" });
        }

        // Return full member details
        res.status(200).json({
            message: "Welcome to your dashboard",
            token,
            logisticMember: {
                id: logisticMember._id,
                employmentId: logisticMember.employmentId,
                fullName: logisticMember.fullName,
                dob: logisticMember.dob,
                officialEmail: logisticMember.officialEmail,
                isLoginDisabled: logisticMember.isLoginDisabled,
            },
        });
    } catch (error) {
        console.error("Error fetching Logistic Member dashboard:", error);
        res.status(500).json({ message: "Server error", error });
    }
}


exports.logisticMemberLogout = async (req, res) => {
    try {
        const token = req.cookies.logisticMemberSession;

        // Verify if the session exists before clearing
        if (!token) {
            return res.status(400).json({ message: "No active session found" });
        }

        res.clearCookie("logisticMemberSession", {
            httpOnly: true,
            secure: true,
            sameSite: "none",
        });

        res.status(200).json({ message: "Logout successful and session cleared" });
    } catch (error) {
        console.error("Error during logistic member logout:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
};
