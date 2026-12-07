const router = require('express').Router();
const ctrl = require('../controllers/userClusterController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', ctrl.listClusters);
router.get('/:id', ctrl.getCluster);
router.post('/', authenticate, authorize('super_admin', 'cluster_admin'), ctrl.createCluster);
router.put('/:id/config', authenticate, authorize('super_admin', 'cluster_admin'), ctrl.updateClusterConfig);
router.patch('/:id/approval', authenticate, authorize('super_admin'), ctrl.approveCluster);

module.exports = router;
