const router = require('express').Router();
const ctrl = require('../controllers/partnerController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin', 'customer'), ctrl.listCustomers);
router.post('/', authorize('super_admin', 'cluster_admin'), ctrl.createCustomer);

module.exports = router;
