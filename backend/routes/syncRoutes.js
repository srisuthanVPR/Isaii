const router = require('express').Router();
const ctrl = require('../controllers/agentSyncController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);
router.get('/bootstrap', ctrl.getSyncBootstrap);
router.post('/batch', authorize('artisan'), ctrl.batchSyncOfflineQueue);

module.exports = router;
