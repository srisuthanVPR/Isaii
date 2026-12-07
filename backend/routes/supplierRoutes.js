const router = require('express').Router();
const ctrl = require('../controllers/partnerController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);
router.get('/', authorize('super_admin', 'cluster_admin', 'supplier'), ctrl.listSuppliers);
router.put('/:id/catalogue', authorize('super_admin', 'cluster_admin', 'supplier'), ctrl.updateSupplierCatalogue);

module.exports = router;
