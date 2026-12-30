const express = require('express');
const { auth, authorize } = require('../middleware/auth');
const workHoursService = require('../services/WorkHoursService');

const router = express.Router();

// Settings routes removed:
// - GET  /database        exposed DB_PASSWORD from .env
// - POST /database/test   SSRF via mysql2.createConnection on client-supplied host
// - PUT  /database        wrote arbitrary values into .env

router.get('/work-hours', auth, async (req, res) => {
  try {
    const hours = await workHoursService.getWorkHours();
    return res.json(hours);
  } catch (err) {
    return res.status(500).json({ message: 'Server error' });
  }
});

router.put('/work-hours', auth, authorize('admin'), async (req, res) => {
  try {
    const { start, end } = req.body || {};
    if (!workHoursService.isValidTime(start) || !workHoursService.isValidTime(end)) {
      return res.status(400).json({ message: 'Invalid work hours format', code: 'invalid_work_hours' });
    }
    if (workHoursService.toMinutes(end) <= workHoursService.toMinutes(start)) {
      return res.status(400).json({ message: 'Work hours end must be after start', code: 'invalid_work_hours' });
    }
    const hours = await workHoursService.setWorkHours(start, end);
    return res.json(hours);
  } catch (err) {
    return res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
