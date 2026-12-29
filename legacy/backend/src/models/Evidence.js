const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");
const crypto = require("crypto");

const Evidence = sequelize.define("Evidence", {
    id:             { type: DataTypes.INTEGER,  primaryKey: true, autoIncrement: true },
    case_id:        { type: DataTypes.INTEGER,  allowNull: false },
    file_name:      { type: DataTypes.STRING(255), allowNull: false },
    original_name:  { type: DataTypes.STRING(255), allowNull: false },
    file_type:      { type: DataTypes.STRING(100), allowNull: true },
    file_size:      { type: DataTypes.BIGINT,     defaultValue: 0 },
    file_path:      { type: DataTypes.STRING(500), allowNull: false },
    sha256_hash:    { type: DataTypes.STRING(64),  allowNull: true },
    description:    { type: DataTypes.TEXT,        allowNull: true },
    uploaded_by:    { type: DataTypes.INTEGER,     allowNull: true },
    chain_of_custody: { type: DataTypes.JSONB,     defaultValue: [] },
    is_sealed:      { type: DataTypes.BOOLEAN,     defaultValue: false },
}, { tableName: "evidence", timestamps: true });

module.exports = Evidence;
