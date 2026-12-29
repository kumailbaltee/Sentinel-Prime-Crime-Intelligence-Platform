const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const Case = sequelize.define("Case", {
    id:               { type: DataTypes.INTEGER,  primaryKey: true, autoIncrement: true },
    case_number:      { type: DataTypes.STRING(50), allowNull: false, unique: true },
    title:            { type: DataTypes.STRING(200), allowNull: false },
    description:      { type: DataTypes.TEXT,        allowNull: true },
    fir_number:       { type: DataTypes.STRING(50),  allowNull: true },
    crime_type:       { type: DataTypes.STRING(100), allowNull: true },
    status:           { type: DataTypes.ENUM("open","active","closed","suspended"), defaultValue: "open" },
    priority:         { type: DataTypes.ENUM("low","medium","high","critical"),     defaultValue: "medium" },
    location:         { type: DataTypes.STRING(200), allowNull: true },
    incident_date:    { type: DataTypes.DATEONLY,    allowNull: true },
    assigned_officer: { type: DataTypes.INTEGER,     allowNull: true },
    created_by:       { type: DataTypes.INTEGER,     allowNull: true },
    criminal_ids:     { type: DataTypes.JSONB,       defaultValue: [] },
    milestones:       { type: DataTypes.JSONB,       defaultValue: [] },
    notes:            { type: DataTypes.TEXT,        allowNull: true },
}, { tableName: "cases", timestamps: true });

module.exports = Case;
