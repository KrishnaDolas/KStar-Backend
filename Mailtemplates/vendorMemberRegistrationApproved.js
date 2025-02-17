const vendorMemberRegistrationApproved = (emailId, password) => {
    return ` 
    <body style="margin: 0; padding: 0; font-family: 'Arial', sans-serif; background-color: #f0f4f8;">
    <div style="max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 20px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1); overflow: hidden; border: 2px solid #e0e4fc;">
        <!-- Header Section -->
        <div style="background: linear-gradient(135deg, #4caf50, #1e88e5); text-align: center; padding: 40px 20px; color: #ffffff;">
            <img src="https://img.freepik.com/free-vector/company-has-achieved-successful-business-deal_1150-43185.jpg?t=st=1733898604~exp=1733902204~hmac=e81695095cb911107b6f799009596f0a111ba6262b92a85f6fb6d706a0ef6255&w=826" alt="Vendor Registration" style="width: 120px; border-radius: 50%; border: 5px solid #ffffff; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2); margin-bottom: 20px;">
            <h1 style="font-size: 32px; font-weight: bold; margin: 10px 0;">Welcome Aboard!</h1>
            <p style="font-size: 18px; margin: 5px 0 0;">Your Vendor Account is Approved</p>
        </div>

        <!-- Decorative Line -->
        <div style="width: 140px; height: 4px; background: #ffffff; margin: 20px auto; border-radius: 2px;"></div>

        <!-- Content Section -->
        <div style="text-align: center; padding: 40px 30px; margin-top: -30px;">
            <h2 style="font-size: 26px; color: #1e88e5; margin-bottom: 20px; margin-top: -10px;">Your Account is Now Active</h2>
            <p style="font-size: 16px; color: #555555; line-height: 1.6; margin-bottom: 30px;">Congratulations! Your vendor registration has been successfully approved. Below are your login credentials. Please keep them secure and use them to access your account on our platform.</p>

            <div style="background: #f8faff; padding: 20px; margin: 20px auto; border-radius: 12px; text-align: left; font-size: 16px; color: #333333; width: 85%; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.1);">
                <p style="margin: 10px 0; margin-top: -10px;"><strong>Username (Email):</strong> ${emailId}</p>
                <p style="margin: 10px 0; margin-top: -10px;"><strong>Password:</strong> ${password}</p>
            </div>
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
module.exports = vendorMemberRegistrationApproved;