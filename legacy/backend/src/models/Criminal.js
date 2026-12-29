const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Criminal = sequelize.define("Criminal", {
    id:             { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    full_name:      { type: DataTypes.STRING(150), allowNull: false },
    alias:          { type: DataTypes.STRING(100), allowNull: true },
    cnic:           { type: DataTypes.STRING(20),  allowNull: true, unique: true },
    dob:            { type: DataTypes.DATEONLY,     allowNull: true },
    gender:         { type: DataTypes.ENUM("male","female","other"), defaultValue: "male" },
    nationality:    { type: DataTypes.STRING(60),  defaultValue: "Pakistani" },
    address:        { type: DataTypes.TEXT,         allowNull: true },
    photo_url:      { type: DataTypes.STRING(500),  allowNull: true },
    crime_category: { type: DataTypes.STRING(100),  allowNull: true },
    status:         { type: DataTypes.ENUM("wanted","arrested","convicted","released","deceased"), defaultValue: "wanted" },
    risk_level:     { type: DataTypes.ENUM("low","medium","high","critical"),                     defaultValue: "medium" },
    offenses:       { type: DataTypes.JSONB,        defaultValue: [] },
    associates:     { type: DataTypes.JSONB,        defaultValue: [] },
    notes:          { type: DataTypes.TEXT,         allowNull: true },
    added_by:       { type: DataTypes.INTEGER,      allowNull: true },
}, { tableName: "criminals", timestamps: true });

module.exports = Criminal;
