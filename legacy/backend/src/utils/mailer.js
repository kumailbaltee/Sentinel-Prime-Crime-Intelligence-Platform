const nodemailer = require("nodemailer");
require("dotenv").config();

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER || "your_email@gmail.com",
        pass: process.env.EMAIL_PASS || "your_app_password"
    }
});

const sendOTPEmail = async (email, otpCode, username) => {
    const mailOptions = {
        from: `"Sentinel Prime Intelligence" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: `🔐 Your OTP Code - Sentinel Prime`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 10px; overflow: hidden;">
                <div style="background: linear-gradient(135deg, #1a1a1a 0%, #333 100%); padding: 30px; text-align: center; border-bottom: 3px solid #FF3131;">
                    <h1 style="color: white; margin: 0;">🛡️ Sentinel Prime</h1>
                </div>
                <div style="padding: 30px; background: #0a0a0a; color: #fff;">
                    <h2 style="color: #FF3131;">Hello ${username},</h2>
                    <p style="color:#aaa;">Your One-Time Password (OTP) is:</p>
                    <div style="background: #1a1a1a; padding: 20px; text-align: center; font-size: 36px; font-weight: bold; letter-spacing: 8px; border-radius: 8px; border: 2px solid #FF3131; color: #FF3131; margin: 20px 0;">
                        ${otpCode}
                    </div>
                    <p style="color:#aaa;">This OTP is valid for <strong style="color:#fff">10 minutes</strong>.</p>
                    <p style="color:#aaa;">If you didn't request this, please ignore this email.</p>
                    <hr style="margin: 20px 0; border: 0; border-top: 1px solid #333;">
                    <p style="color: #666; font-size: 12px;">Sentinel Prime Intelligence - Secure Law Enforcement Platform</p>
                </div>
            </div>
        `
    };

    try {
        await transporter.sendMail(mailOptions);
        console.log(`✅ OTP email sent to ${email}`);
        return true;
    } catch (error) {
        console.error('❌ Email error:', error.message);
        console.log(`\n======================================================`);
        console.log(`🔐 SENTINEL PRIME OTP FOR [${email}]: [ ${otpCode} ]`);
        console.log(`======================================================\n`);
        return true;
    }
};

const sendResetPasswordEmail = async (email, otpCode, username) => {
    const mailOptions = {
        from: `"Sentinel Prime Intelligence" <${process.env.EMAIL_USER || "noreply@sentinelprime.com"}>`,
        to: email,
        subject: "🔑 Password Reset Request - Sentinel Prime",
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 10px; overflow: hidden;">
                <div style="background: linear-gradient(135deg, #1a1a1a 0%, #333 100%); padding: 30px; text-align: center; border-bottom: 3px solid #f26207;">
                    <h1 style="color: white; margin: 0;">🛡️ Sentinel Prime</h1>
                </div>
                <div style="padding: 30px; background: #0a0a0a; color: #fff;">
                    <h2 style="color: #f26207;">Password Reset</h2>
                    <p>Hello ${username}, we received a request to reset your password. Use the OTP below to proceed:</p>
                    <div style="background: #1a1a1a; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 5px; border-radius: 5px; border: 1px solid #333; color: #f26207;">
                        ${otpCode}
                    </div>
                    <p style="margin-top: 20px;">This OTP is valid for <strong>10 minutes</strong>.</p>
                    <p>If you didn't request this, please secure your account immediately.</p>
                    <hr style="margin: 20px 0; border: 0; border-top: 1px solid #333;">
                    <p style="color: #666; font-size: 12px;">Sentinel Prime Intelligence - Secure Law Enforcement Platform</p>
                </div>
            </div>
        `
    };

    try {
        await transporter.sendMail(mailOptions);
        console.log(`✅ Reset email sent to ${email}`);
        return true;
    } catch (error) {
        console.error("❌ Email error:", error.message);
        console.log(`\n======================================================`);
        console.log(`🔐 SENTINEL PRIME RESET OTP FOR [${email}]: [ ${otpCode} ]`);
        console.log(`======================================================\n`);
        return true;
    }
};

module.exports = { sendOTPEmail, sendResetPasswordEmail };
