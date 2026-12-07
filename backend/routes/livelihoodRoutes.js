const router = require('express').Router();
const ctrl = require('../controllers/livelihoodCircularDemoController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/forecast', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.getLivelihoodForecasts);
router.patch('/preferences', authorize('artisan', 'super_admin', 'cluster_admin'), ctrl.updateLivelihoodGoal);
router.post('/opportunities/:taskId/respond', authorize('artisan'), ctrl.respondToWorkOpportunity);

module.exports = router;
