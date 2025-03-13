const jwt = require('jsonwebtoken');
// const config = require('../config');
const OperationalAdmin = require('../models/OperationalAdmin');
const { config } = require('dotenv');

function authenticateOperationalAdmin(req, res, next) {
      const token = req.cookies.operationalAdminSession;
    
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
            const admin =  OperationalAdmin.findById(decoded.id);
            if (!admin) {
                return res.status(403).json({ message: "Access denied.Operational  Admin only." });
            }
    
            next();
}



module.exports = authenticateOperationalAdmin;