const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Attendance = sequelize.define('Attendance', {
  AttendanceID: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  AttendanceDate: {
    type: DataTypes.DATE,
    allowNull: false
  },
  Status: {
    type: DataTypes.ENUM('Present', 'Absent', 'Late', 'Excused'),
    allowNull: false
  },
  Reason: {
    type: DataTypes.TEXT
  },
  child_PersonID: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'Children',
      key: 'PersonID'
    }
  },
  classID: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'ClassRooms',
      key: 'classID'
    }
  },
  recordedByRole: {
    type: DataTypes.ENUM('teacher', 'admin'),
    allowNull: false,
    defaultValue: 'teacher'
  }
}, {
  timestamps: true,
  tableName: 'Attendances',
  indexes: [
    {
      unique: true,
      fields: ['child_PersonID', 'AttendanceDate', 'recordedByRole'],
      name: 'uq_att_child_date_role'
    }
  ]
});

module.exports = Attendance;
