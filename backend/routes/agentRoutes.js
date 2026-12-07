const router = require('express').Router();
const ctrl = require('../controllers/agentSyncController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin'), ctrl.getAgentsOverview);
router.post('/execute', authorize('super_admin', 'cluster_admin'), ctrl.executeAgents);
router.patch('/recommendations/:id', authorize('super_admin', 'cluster_admin'), ctrl.updateRecommendationStatus);
router.post('/voice', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.processVoiceCommand);

module.exports = router;
