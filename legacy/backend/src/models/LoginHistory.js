const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const LoginHistory = sequelize.define("LoginHistory", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: true },
    email_attempted: { type: DataTypes.STRING(100), allowNull: false },
    status: { type: DataTypes.STRING(20), allowNull: false }, // "success", "failed"
    ip_address: { type: DataTypes.STRING(50), allowNull: true },
    is_anomaly: { type: DataTypes.BOOLEAN, defaultValue: false }
}, { tableName: "login_history", timestamps: true });

module.exports = LoginHistory;
