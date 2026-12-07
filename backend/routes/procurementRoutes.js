const router = require('express').Router();
const ctrl = require('../controllers/inventoryController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/ranked-suppliers', authorize('super_admin', 'cluster_admin'), ctrl.getRankedSuppliers);
router.get('/', authorize('super_admin', 'cluster_admin', 'supplier'), ctrl.listProcurementRequests);
router.post('/', authorize('super_admin', 'cluster_admin'), ctrl.createProcurementRequest);
router.post('/:id/quotations', authorize('super_admin', 'cluster_admin', 'supplier'), ctrl.submitQuotation);
router.post('/quotations/:quotationId/approve', authorize('super_admin', 'cluster_admin'), ctrl.approveQuotation);
router.patch('/:id/delivery', authorize('super_admin', 'cluster_admin', 'supplier'), ctrl.updateDeliveryStatus);

module.exports = router;
