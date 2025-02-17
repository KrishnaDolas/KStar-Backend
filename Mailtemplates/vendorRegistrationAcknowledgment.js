const vendorRegistrationAcknowledgment = () => {
    return `
    <body style="margin: 0; padding: 0; font-family: 'Arial', sans-serif; background-color: #f9f9fc;">
    <div style="max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 16px; box-shadow: 0px 8px 20px rgba(0, 0, 0, 0.1); overflow: hidden; border: 2px solid #e3e8ff;">
        <!-- Header Section -->
        <div style="background: linear-gradient(135deg, #4e54c8, #8f94fb); text-align: center; padding: 50px 20px; color: #ffffff;">
            <img src="https://img.freepik.com/free-vector/helping-partner-concept-illustration_114360-8867.jpg?t=st=1733898092~exp=1733901692~hmac=525b5b3feb5f5ede5ba52f4fc4a3b7b09a315d1878812b0f18ba9825f31dae6d&w=740" alt="Vendor Registration" style="width: 120px; border-radius: 12px; border: 4px solid #ffffff; box-shadow: 0px 4px 10px rgba(0, 0, 0, 0.2); margin-bottom: 20px;">
            <h1 style="font-size: 28px; font-weight: bold; margin: 10px 0;">Vendor Registration Successful</h1>
            <p style="font-size: 18px; margin: 5px 0 0;">Welcome to KisaanStar!</p>
        </div>

        <!-- Decorative Line -->
        <div style="width: 120px; height: 4px; background: #ff6f61; margin: 20px auto;"></div>

        <!-- Content Section -->
        <div style="text-align: center; padding: 40px 20px; margin-top: -20px;">
            <h2 style="font-size: 24px; color: #4e54c8; margin-bottom: 20px; margin-top: -20px;">Registration Acknowledged!</h2>
            <p style="font-size: 16px; color: #555; line-height: 1.8; margin-bottom: 25px; margin-top: -10px;">
                Thank you for registering as a vendor with KisaanStar. Your application has been successfully received,
                and our team is reviewing the details.
            </p>
            <p style="font-size: 16px; color: #555; line-height: 1.8; margin-bottom: 25px; margin-top: -10px;">
                Once approved, you will receive an email with your login credentials and further steps to access the dashboard.
            </p>
        </div>

        <!-- Footer Section -->
        <div style="background-color: #333333; text-align: center; padding: 20px 15px; color: #ffffff;">
            <p style="font-size: 14px; margin: 0;">Made with ❤️ by KisaanStar</p>
            <p style="font-size: 14px; margin: 0;">© 2024 KisaanStar. All Rights Reserved.</p>
        </div>
    </div>
</body>
    `;
};
module.exports = vendorRegistrationAcknowledgment;