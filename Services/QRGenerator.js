


const QRCode = require('qrcode');

const generateQR = async (upiId, amount, orderId) => {
    const upiLink = `upi://pay?pa=${upiId}&pn=Merchant&am=${amount}&cu=INR&tn=Order-${orderId}`;
    return await QRCode.toDataURL(upiLink);
};

// generateQR("merchant@upi", 100, "12345").then(url => {
//     console.log(url); // QR code image URL
// });