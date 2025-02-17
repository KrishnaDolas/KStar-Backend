const advisoryAdminLoginPassword = (password) => {
    return `
    
   <body style="margin: 0; padding: 0; font-family: 'Poppins', sans-serif; background-color: #f5f7fa;">
    <div style="max-width: 600px; margin: 40px auto; background: #fff; border-radius: 12px; box-shadow: 0px 8px 16px rgba(0, 0, 0, 0.2); overflow: hidden;">
        <!-- Header Section -->
        <div style="background: linear-gradient(to right, #74D680, #378B29); text-align: center; padding: 20px 20px; border-bottom-left-radius: 12px; border-bottom-right-radius: 12px;">
            <img src="https://img.freepik.com/free-vector/security-concept-illustration_114360-1528.jpg?t=st=1733897337~exp=1733900937~hmac=a0c3635594acfc7674a383a8df218a934f2e371ff304b9fd47c0de329f505863&w=740" alt="Logo" style="width: 100px; height: 100px; border-radius: 50%; margin-bottom: 10px; border: 3px solid #ffffff;">
            <h1 style="font-size: 26px; font-weight: bold; color: #ffffff; margin: 10px 0;">Welcome to KisaanStar</h1>
            <p style="font-size: 16px; color: #ffffff; margin: 0;">Hello Advisor Admin, Here is your Password to Login</p>
        </div>

        <!-- Decorative Line -->
        <div style="width: 100px; height: 4px; background: #74D680; margin: 20px auto;"></div>

        <!-- Content Section -->
        <div style="text-align: center; padding: 30px 20px; background-color: #ffffff; margin-top: -20px;">
            <h2 style="font-size: 24px; color: #74D680; margin-bottom: 15px;">Here is Your Password</h2>
            <p style="font-size: 16px; color: #555; margin-bottom: 20px;">Use the password below to log in to your account:</p>
            <div style="display: inline-block; padding: 15px 25px; font-size: 18px; font-weight: bold; color: #ffffff; background: linear-gradient(to right, #74D680, #378B29); border-radius: 8px; text-decoration: none; letter-spacing: 1px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); transition: background 0.3s ease;">
                ${password}
            </div>
            <p style="margin-top: 20px;">For your security, do not save your password anywhere. You will receive a new password every time you log in.</p>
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
module.exports = advisoryAdminLoginPassword;