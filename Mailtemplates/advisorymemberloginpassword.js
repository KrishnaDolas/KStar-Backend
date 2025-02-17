const advisorymemberloginpassword = (password) => {
    return `
    
   <body style="margin: 0; padding: 0; font-family: 'Poppins', sans-serif; background-color: #f5f7fa;">
    <div style="max-width: 600px; margin: 40px auto; background: #fff; border-radius: 12px; box-shadow: 0px 8px 16px rgba(0, 0, 0, 0.2); overflow: hidden;">
        <!-- Header Section -->
        <div style="background: linear-gradient(to right, #74D680, #378B29); padding: 20px; text-align: center;">
            <img src="https://img.freepik.com/free-vector/safe-concept-illustration_114360-408.jpg?t=st=1733895846~exp=1733899446~hmac=a2dc8412dd5e4cceccf641265ecdf3e550d40991872909bc886a94b0592b74f1&w=826" alt="Logo" style="width: 120px; height: 120px; margin-bottom: 10px; border-radius: 50%; border: 2px solid #fff;">
            <h1 style="font-size: 24px; color: #ffffff; margin: 0;">Welcome To KisaanStar</h1>
            <p style="font-size: 16px; color: #ffffff; margin: 10px 0;">Hello Advisor Member, Here is your Password to Login</p>
        </div>
        
        <div style="height: 5px; background-color: #0FD64F;"></div>

        <!-- Content Section -->
        <div style="padding: 30px 20px; text-align: center; margin-top: -20px;">
            <h2 style="font-size: 20px; color: #74D680; margin: 0 0 10px;">Here is Your Password</h2>
            <p style="font-size: 16px; color: #666; margin: 0 0 20px;">Use the password below to access your account:</p>
            <div style="display: inline-block; padding: 15px 25px; font-size: 16px; color: #ffffff; background: linear-gradient(to right, #74D680, #378B29); border-radius: 8px; text-decoration: none; font-weight: bold;">
                ${password}
            </div>
            <p style="margin-top: 20px;">For your security, do not save your password anywhere. You will receive a new password every time you log in.</p>
        </div>
        
        <!-- Footer Section -->
        <div style="background-color: #333333; padding: 10px; text-align: center; font-size: 12px; color: #ffffff;">
            <p style="margin: 0;">Made with ❤️ by KisaanStar</p>
            <p style="margin: 0;">© 2025 KisaanStar. All Rights Reserved.</p>
        </div>
    </div>
</body>

    `;
};
module.exports = advisorymemberloginpassword;