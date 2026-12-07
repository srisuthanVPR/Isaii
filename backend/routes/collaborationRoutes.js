const router = require('express').Router();
const ctrl = require('../controllers/innovationController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin'), ctrl.listCollaborations);
router.post('/recommend', authorize('super_admin', 'cluster_admin'), ctrl.recommendCollaboration);
router.patch('/:id/approve', authorize('super_admin', 'cluster_admin'), ctrl.approveCollaboration);

module.exports = router;
