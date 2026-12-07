const router = require('express').Router();
const ctrl = require('../controllers/livelihoodCircularDemoController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('super_admin', 'cluster_admin'));
router.get('/', ctrl.getCircularMarketplace);
router.post('/match', ctrl.matchCircularListing);
router.post('/requests/:id/approve', ctrl.approveCircularExchange);

module.exports = router;
