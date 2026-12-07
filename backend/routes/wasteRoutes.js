const router = require('express').Router();
const ctrl = require('../controllers/innovationController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin'), ctrl.listWaste);
router.post('/', authorize('super_admin', 'cluster_admin'), ctrl.recordWasteAndRecommend);

module.exports = router;
