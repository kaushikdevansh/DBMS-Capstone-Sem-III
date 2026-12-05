const router = require('express').Router();
const ctrl = require('../controllers/showController');
const { protect, authorize } = require('../middleware/auth');

router.get('/', ctrl.list);
router.get('/:id', ctrl.get);
router.get('/:id/messages', ctrl.messages);
router.post('/:id/messages', protect, ctrl.postMessage);
router.post('/', protect, authorize('admin'), ctrl.create);
router.put('/:id', protect, authorize('admin'), ctrl.update);
router.delete('/:id', protect, authorize('admin'), ctrl.remove);

module.exports = router;
