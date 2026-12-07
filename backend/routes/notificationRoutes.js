const router = require('express').Router();
const ctrl = require('../controllers/agentSyncController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);
router.get('/', ctrl.listNotifications);
router.patch('/:id/read', ctrl.markNotificationRead);

module.exports = router;
