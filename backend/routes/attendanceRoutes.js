const router = require('express').Router();
const ctrl = require('../controllers/productionController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.listAttendance);
router.post('/', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.markAttendance);

module.exports = router;
