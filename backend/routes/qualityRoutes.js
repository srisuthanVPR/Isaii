const router = require('express').Router();
const ctrl = require('../controllers/qualityPaymentController');
const { authenticate, authorize, enforceClusterScope } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.use(authenticate, enforceClusterScope);
router.get('/analytics', authorize('super_admin', 'cluster_admin'), ctrl.getQualityAnalytics);
router.get('/', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.listQualityReports);
router.get('/:id/images/:stage', authorize('super_admin', 'cluster_admin', 'artisan'), ctrl.getInspectionImage);
router.post('/inspect', authorize('super_admin', 'cluster_admin', 'artisan'), upload, ctrl.inspectProductImage);
router.post('/:id/post-repair', authorize('super_admin', 'cluster_admin', 'artisan'), upload, ctrl.submitPostRepairInspection);
router.patch('/:id/review', authorize('super_admin', 'cluster_admin'), ctrl.reviewQualityReport);

module.exports = router;
