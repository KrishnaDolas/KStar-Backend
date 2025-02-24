const jwt = require("jsonwebtoken");

module.exports = (req, res, next) => {
    const token = req.cookies.advisoryMemberSession;

    if (!token) {
        return res.status(401).json({ message: "No token, authorization denied" });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.advisoryMemberId = decoded.id; // Extract advisoryMemberId from the token
        next();
    } catch (err) {
        return res.status(401).json({ message: "Invalid token, authorization denied" });
    }
};