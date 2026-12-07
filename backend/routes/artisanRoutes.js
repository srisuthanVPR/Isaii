const router = require('express').Router();
const ctrl = require('../controllers/partnerController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.get('/', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.listArtisans);
router.post('/', authorize('super_admin', 'cluster_admin'), ctrl.createArtisan);
router.patch('/:id', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.updateArtisan);

module.exports = router;
