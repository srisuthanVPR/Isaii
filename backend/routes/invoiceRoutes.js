const router = require('express').Router();
const ctrl = require('../controllers/orderController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin', 'customer'), ctrl.listInvoices);
router.post('/', authorize('super_admin', 'cluster_admin'), ctrl.generateInvoice);

module.exports = router;
