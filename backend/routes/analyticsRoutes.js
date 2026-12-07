const router = require('express').Router();
const ctrl = require('../controllers/agentSyncController');
const { authenticate, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/dashboard', ctrl.getDashboardAnalytics);
router.get('/action-centre', ctrl.getActionCentre);

module.exports = router;
