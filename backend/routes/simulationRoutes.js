const router = require('express').Router();
const ctrl = require('../controllers/innovationController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/digital-twin', authorize('super_admin', 'cluster_admin'), ctrl.listSimulations);
router.post('/digital-twin', authorize('super_admin', 'cluster_admin'), ctrl.runDigitalTwin);
router.post('/profit', authorize('super_admin', 'cluster_admin'), ctrl.simulateProfit);

module.exports = router;
