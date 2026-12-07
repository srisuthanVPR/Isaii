const router = require('express').Router();
const ctrl = require('../controllers/selfHealingNetworkController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope, authorize('super_admin', 'cluster_admin'));
router.post('/generate', ctrl.generateRecoveryPlans);
router.post('/:id/approve', ctrl.approveRecoveryPlan);
router.post('/:id/execute', ctrl.executeRecoveryPlan);
router.get('/history', ctrl.getRecoveryHistory);

module.exports = router;
