const router = require('express').Router();
const ctrl = require('../controllers/qualityPaymentController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin', 'artisan', 'supplier'), ctrl.listPayments);
router.post('/calculate', authorize('super_admin', 'cluster_admin'), ctrl.calculateAndCreateArtisanPayment);
router.patch('/:id/approve', authorize('super_admin', 'cluster_admin'), ctrl.approveAndPay);
router.post('/:id/dispute', authorize('artisan', 'super_admin', 'cluster_admin'), ctrl.disputePayment);

module.exports = router;
