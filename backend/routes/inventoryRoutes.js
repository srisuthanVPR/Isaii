const router = require('express').Router();
const ctrl = require('../controllers/inventoryController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { stockMovementValidator } = require('../validators/erpValidators');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin'), ctrl.listMaterials);
router.post('/', authorize('super_admin', 'cluster_admin'), ctrl.createMaterial);
router.post('/movements', authorize('super_admin', 'cluster_admin'), stockMovementValidator, validateRequest, ctrl.moveStock);
router.get('/transactions', authorize('super_admin', 'cluster_admin'), ctrl.listTransactions);
router.post('/reserve', authorize('super_admin', 'cluster_admin'), ctrl.reserveMaterial);
router.post('/issue', authorize('super_admin', 'cluster_admin'), ctrl.issueMaterial);
router.get('/reservations', authorize('super_admin', 'cluster_admin'), ctrl.listReservations);
router.post('/forecast', authorize('super_admin', 'cluster_admin'), ctrl.forecastInventory);

module.exports = router;
