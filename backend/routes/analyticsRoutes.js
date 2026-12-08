const router = require('express').Router();
const ctrl = require('../controllers/agentSyncController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, authorize('super_admin', 'cluster_admin'), enforceClusterScope);
router.get('/demand-forecast', ctrl.getDemandForecast);
router.get('/dashboard', ctrl.getDashboardAnalytics);
router.get('/action-centre', ctrl.getActionCentre);

module.exports = router;
