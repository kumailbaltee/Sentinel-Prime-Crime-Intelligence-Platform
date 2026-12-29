const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const OTP = sequelize.define("OTP", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    otp_code: { type: DataTypes.STRING(6), allowNull: false },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    is_used: { type: DataTypes.BOOLEAN, defaultValue: false }
}, { tableName: "otp_codes", timestamps: true });

module.exports = OTP;
