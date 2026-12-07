const router = require('express').Router();
const ctrl = require('../controllers/userClusterController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('super_admin', 'cluster_admin'));
router.get('/', ctrl.listUsers);
router.patch('/:id', ctrl.updateUserStatus);

module.exports = router;
