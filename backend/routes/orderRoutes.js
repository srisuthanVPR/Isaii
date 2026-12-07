const router = require('express').Router();
const ctrl = require('../controllers/orderController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { createOrderValidator } = require('../validators/erpValidators');

router.use(authenticate, enforceClusterScope);
router.post('/feasibility', authorize('super_admin', 'cluster_admin', 'customer'), ctrl.checkOrderFeasibility);
router.get('/', authorize('super_admin', 'cluster_admin', 'customer'), ctrl.listOrders);
router.get('/:id', authorize('super_admin', 'cluster_admin', 'customer'), ctrl.getOrder);
router.post('/', authorize('super_admin', 'cluster_admin', 'customer'), createOrderValidator, validateRequest, ctrl.createOrder);
router.patch('/:id/status', authorize('super_admin', 'cluster_admin'), ctrl.updateOrderStatus);
router.post('/:id/feedback', authorize('customer', 'super_admin'), ctrl.submitOrderFeedback);

module.exports = router;
