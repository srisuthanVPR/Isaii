const router = require('express').Router();
const ctrl = require('../controllers/livelihoodCircularDemoController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin', 'customer'), ctrl.listQuotations);
router.post('/simulate', authorize('super_admin', 'cluster_admin'), ctrl.simulateQuotations);
router.patch('/:id/approve', authorize('super_admin', 'cluster_admin'), ctrl.approveQuotationScenario);
router.patch('/:id/customer-confirm', authorize('customer', 'super_admin', 'cluster_admin'), ctrl.customerConfirmQuotation);

module.exports = router;
