const router = require('express').Router();
const ctrl = require('../controllers/selfHealingNetworkController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('super_admin', 'cluster_admin'));
router.get('/capacity', ctrl.getSwarmNetworkCapacity);
router.post('/optimize', ctrl.optimizeSwarmNetwork);

module.exports = router;
