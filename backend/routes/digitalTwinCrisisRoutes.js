const router = require('express').Router();
const ctrl = require('../controllers/selfHealingNetworkController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope, authorize('super_admin', 'cluster_admin'));
router.get('/crisis', ctrl.listCrisisSimulations);
router.post('/crisis', ctrl.runCrisisSimulator);

module.exports = router;
