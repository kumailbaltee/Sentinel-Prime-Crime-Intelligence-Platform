const User = require("./User");
const OTP = require("./OTP");
const AuditLog = require("./AuditLog");
const LoginHistory = require("./LoginHistory");

// ============ ASSOCIATIONS ============
User.hasMany(OTP, { foreignKey: "user_id" });
OTP.belongsTo(User, { foreignKey: "user_id" });

User.hasMany(AuditLog, { foreignKey: "user_id" });
AuditLog.belongsTo(User, { foreignKey: "user_id" });

User.hasMany(LoginHistory, { foreignKey: "user_id" });
LoginHistory.belongsTo(User, { foreignKey: "user_id" });

module.exports = { User, OTP, AuditLog, LoginHistory };
