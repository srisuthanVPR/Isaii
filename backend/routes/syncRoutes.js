const router = require('express').Router();
const ctrl = require('../controllers/agentSyncController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);
router.get('/bootstrap', ctrl.getSyncBootstrap);
router.post('/batch', ctrl.batchSyncOfflineQueue);

module.exports = router;
