const router = require('express').Router();
const ctrl = require('../controllers/livelihoodCircularDemoController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope, authorize('super_admin', 'cluster_admin'));
router.get('/', ctrl.getImpactDashboard);

module.exports = router;
