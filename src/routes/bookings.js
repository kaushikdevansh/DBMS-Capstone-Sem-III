const router = require('express').Router();
const ctrl = require('../controllers/bookingController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.post('/', ctrl.create);
router.get('/mine', ctrl.mine);
router.get('/', authorize('admin'), ctrl.all);
router.patch('/:id/cancel', ctrl.cancel);

module.exports = router;
