const vendorAdminLoginPassword = (password) => {
    return ` 
    <body style="margin: 0; padding: 0; font-family: 'Poppins', sans-serif; background-color: #f4f7fa;">
    <div style="max-width: 600px; margin: 30px auto; background: #ffffff; border-radius: 12px; box-shadow: 0px 8px 30px rgba(0, 0, 0, 0.1); overflow: hidden;">
        <!-- Header Section -->
        <div style="background: linear-gradient(135deg, #FF6F61, #D5006D); text-align: center; padding: 40px 20px; border-bottom-left-radius: 12px; border-bottom-right-radius: 12px; color: #ffffff;">
            <img src="https://img.freepik.com/free-vector/account-concept-illustration_114360-399.jpg?t=st=1733900296~exp=1733903896~hmac=fac818edb392e706e21aef64b80f7aa33268da5909c2e1088edc080753b1583f&w=740" alt="Logo" style="width: 80px; margin-bottom: 15px; border-radius: 50%;">
            <h1 style="font-size: 26px; font-weight: 600; margin: 10px 0;">Welcome to KisaanStar</h1>
            <p style="font-size: 16px; margin: 0;">Hello Vendor Admin, Here is Your Login Password</p>
        </div>

        <!-- Decorative Line -->
        <div style="width: 100px; height: 4px; background: #FF6F61; margin: 20px auto; border-radius: 5px;"></div>

        <!-- Content Section -->
        <div style="text-align: center; padding: 30px 20px; background-color: #ffffff; margin-top: -20px;">
            <h2 style="font-size: 24px; color: #FF6F61; margin-bottom: 15px; font-weight: 600;">Your Password is Ready</h2>
            <p style="font-size: 16px; color: #777; margin-bottom: 20px;">Use the password below to log in to your account:</p>
            <div style="display: inline-block; padding: 15px 25px; font-size: 18px; font-weight: bold; color: #ffffff; background-color: #FF6F61; border-radius: 8px; text-decoration: none; letter-spacing: 1px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.2);">
                ${password}
            </div>
            <p style="font-size: 14px; color: #555; margin-top: 20px;">For your security, do not save your password anywhere. You will receive a new password each time you log in.</p>
        </div>

        <!-- Footer Section -->
        <div style="background-color: #333333; text-align: center; padding: 20px; color: #ffffff;">
            <p style="font-size: 14px; margin: 0;">Made with ❤️ by KisaanStar</p>
            <p style="font-size: 14px; margin: 0;">© 2024 KisaanStar. All Rights Reserved.</p>
        </div>
    </div>
</body>
    `;
};
module.exports = vendorAdminLoginPassword;