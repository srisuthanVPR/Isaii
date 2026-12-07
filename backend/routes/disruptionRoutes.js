const router = require('express').Router();
const ctrl = require('../controllers/selfHealingNetworkController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin'), ctrl.listDisruptions);
router.post('/report', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.reportDisruption);

module.exports = router;
