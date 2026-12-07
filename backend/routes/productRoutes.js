const router = require('express').Router();
const ctrl = require('../controllers/partnerController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.get('/', ctrl.listProducts);
router.post('/', authenticate, enforceClusterScope, authorize('super_admin', 'cluster_admin'), ctrl.createProduct);
router.put('/:id', authenticate, enforceClusterScope, authorize('super_admin', 'cluster_admin'), ctrl.updateProduct);

module.exports = router;
