

const jwt = require('jsonwebtoken');



module.exports = (req, res, next) => {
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

