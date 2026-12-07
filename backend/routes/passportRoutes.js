const router = require('express').Router();
const ctrl = require('../controllers/innovationController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');

router.get('/verify/:passportId', ctrl.verifyPassportPublic);
router.get('/', authenticate, enforceClusterScope, authorize('super_admin', 'cluster_admin', 'customer'), ctrl.listPassports);
router.post('/', authenticate, enforceClusterScope, authorize('super_admin', 'cluster_admin'), ctrl.generatePassport);

module.exports = router;
