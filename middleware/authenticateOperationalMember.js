const jwt = require('jsonwebtoken');
const OperationalMember = require('../models/OperationalMember');
const { config } = require('dotenv');

function authenticateOperationalMember(req, res, next) {
    const token = req.cookies.operationalMemberSession || req.cookies.advisoryAdminSession;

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
        req.operationalMemberId = decoded.id; 
    } catch (err) {
        return res
            .status(401)
            .json({ message: "Invalid token, authorization denied" });
    }

    // Check if the user is an Operational Member
    const member = OperationalMember.findById(decoded.id);
    if (!member) {
        return res.status(403).json({ message: "Access denied. Operational Member only." });
    }

    next();
}

function authenticateAll(req, res, next) {
    const token = req.cookies.operationalMemberSession || req.cookies.operationalAdminSession || req.cookies.advisoryMemberSession || req.cookies.advisoryAdminSession;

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

    next();
}

module.exports = {
    authenticateOperationalMember,
    authenticateAll
};
