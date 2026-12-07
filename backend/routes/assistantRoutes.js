const router = require('express').Router();
const ctrl = require('../controllers/assistantController');
const { authenticate, enforceClusterScope } = require('../middleware/auth');

router.use(authenticate, enforceClusterScope);
router.post('/query', ctrl.queryAssistant);

module.exports = router;
