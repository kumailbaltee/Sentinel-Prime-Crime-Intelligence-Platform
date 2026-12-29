const express = require('express');
const router = express.Router();
const { getTimeline, addTimelineEvent } = require('../controllers/timelineController');
const { verifyToken } = require('../middleware/authMiddleware');

router.get('/', verifyToken, getTimeline);
router.post('/', verifyToken, addTimelineEvent);

module.exports = router;
