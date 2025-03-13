const jwt = require('jsonwebtoken');
const OperationalMember = require('../models/OperationalMember');
const OperationalAdmin = require('../models/OperationalAdmin');
const { config } = require('dotenv');

function authenticateOperationalAdminAndMember(req, res, next) {
    const token = req.cookies.operationalMemberSession || req.cookies.operationalAdminSession;
    console.log(token);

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

    // Check if the user is an Operational Member or Operational Admin
    Promise.all([
        OperationalMember.findById(decoded.id),
        OperationalAdmin.findById(decoded.id)
    ]).then(([member, admin]) => {
        if (!member && !admin) {
            return res.status(403).json({ message: "Access denied. Operational Member or Admin only." });
        }
        next();
    }).catch(err => {
        return res.status(500).json({ message: "Server error" });
    });
}

module.exports = authenticateOperationalAdminAndMember;