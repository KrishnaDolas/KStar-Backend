const jwt = require('jsonwebtoken');
const OperationalMember = require('../models/OperationalMember');
const OperationalAdmin = require('../models/OperationalAdmin');
const AdvisoryAdmin = global.AdvisoryAdmin || require("../server");
const { config } = require('dotenv');
const LogisticsMember = require('../models/LogisticsMember');

function authenticateOperationalAdminAndMember(req, res, next) {
    const token = req.cookies.operationalMemberSession || req.cookies.operationalAdminSession || req.cookies.advisoryAdminSession || req.cookies.logisticMemberSession;
    console.log(token);

    // Check if the token exists
    if (!token) {
        return res
            .status(401)
            .json({ message: "No token, authorization denied !" });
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
        OperationalAdmin.findById(decoded.id),
        AdvisoryAdmin.findById(decoded.id),
        LogisticsMember.findById(decoded.id)
    ]).then(([member, admin, advisoryAdmin,logisticMember]) => {
        if (!member && !admin && !advisoryAdmin && !logisticMember) {
            return res.status(403).json({ message: "Access denied. Operational Member , logistic Member, operational Admin or Admin only." });
        }
        next();
    }).catch(err => {
        return res.status(500).json({ message: "Server error" });
    });
}

module.exports = authenticateOperationalAdminAndMember;