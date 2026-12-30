const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Setting = sequelize.define('Setting', {
  key: {
    type: DataTypes.STRING(100),
    primaryKey: true
  },
  value: {
    type: DataTypes.JSON,
    allowNull: true
  }
}, {
  tableName: 'Settings',
  timestamps: false
});

module.exports = Setting;
