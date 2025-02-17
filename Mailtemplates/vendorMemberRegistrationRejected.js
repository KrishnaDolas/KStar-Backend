const vendorMemberRegistrationRejected = (remark) => {
    return `
    <body style="margin: 0; padding: 0; font-family: 'Arial', sans-serif; background-color: #f8f9fa;">
    <div style="max-width: 600px; margin: 30px auto; background: #ffffff; border-radius: 12px; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.1); overflow: hidden; border: 2px solid #ffdede;">
        <!-- Header Section -->
        <div style="background: linear-gradient(135deg, #f06d6d, #ff4f4f); text-align: center; padding: 40px 20px; color: #ffffff; font-family: 'Helvetica', sans-serif;">
            <img src="https://img.freepik.com/free-vector/hand-drawn-people-asking-questions-illustration_23-2148906555.jpg?t=st=1733899035~exp=1733902635~hmac=3e806c084d2e29ad1b4ba930e7ffe3376ad5a3150dabcdde715568f9e2c8fc3d&w=826" alt="Rejection" style="width: 80px; border-radius: 50%; border: 4px solid #ffffff; margin-bottom: 20px; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);">
            <h1 style="font-size: 26px; margin: 10px 0; font-weight: 600;">Registration Rejected</h1>
            <p style="font-size: 18px; margin: 5px 0 0;">We’re Sorry, Your Registration Was Not Approved</p>
        </div>

        <!-- Decorative Line -->
        <div style="width: 120px; height: 4px; background: #f06d6d; margin: 20px auto; border-radius: 5px;"></div>

        <!-- Content Section -->
        <div style="padding: 30px 20px; text-align: center;">
            <h2 style="font-size: 24px; color: #c0392b; margin-bottom: 15px; font-weight: 600; margin-top: -10px;">Reason for Rejection</h2>
            <p style="font-size: 16px; color: #444; line-height: 1.6; margin-bottom: 25px;">Unfortunately, your vendor registration did not meet the criteria set by our Company. Below is the remark provided for your reference.</p>

            <div style="background: #ffeef0; padding: 20px; margin: 20px auto; border-radius: 8px; font-size: 16px; color: #333; width: 80%; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); text-align: left;">
                <p style="margin: 10px 0;"><strong>Vendor Admin Remark:</strong></p>
                <p style="margin: 10px 0;">${remark}</p>
            </div>

            <p style="font-size: 16px; color: #444; margin-bottom: 25px;">If you believe this was a mistake or need assistance, please contact our support team for further clarification.</p>
        </div>

        <!-- Footer Section -->
        <div style="background-color: #343a40; text-align: center; padding: 20px; color: #ffffff;">
            <p style="font-size: 14px; margin: 0;">Made with ❤️ by KisaanStar</p>
            <p style="font-size: 14px; margin: 0;">© 2024 KisaanStar. All Rights Reserved.</p>
        </div>
    </div>
</body>
    `;
};
module.exports = vendorMemberRegistrationRejected;