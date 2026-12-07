const router = require('express').Router();
const ctrl = require('../controllers/agentSyncController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope, authorize('super_admin', 'cluster_admin'));
router.get('/', ctrl.listApprovals);
router.patch('/:id', ctrl.decideApproval);

module.exports = router;
