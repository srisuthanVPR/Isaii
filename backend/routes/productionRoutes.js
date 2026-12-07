const router = require('express').Router();
const ctrl = require('../controllers/productionController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { createTaskValidator } = require('../validators/erpValidators');

router.use(authenticate, enforceClusterScope);
router.get('/tasks', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.listTasks);
router.post('/tasks', authorize('super_admin', 'cluster_admin'), createTaskValidator, validateRequest, ctrl.createTask);
router.patch('/tasks/:id', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.updateTask);
router.post('/logs', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.logProductionProgress);
router.post('/optimize', authorize('super_admin', 'cluster_admin'), ctrl.optimizeAllocation);

module.exports = router;
