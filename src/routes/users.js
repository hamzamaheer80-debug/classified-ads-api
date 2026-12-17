const router = require('express').Router();
const { body } = require('express-validator');
const { protect } = require('../middleware/auth');
const { validate } = require('../utils');

router.use(protect);
router.get('/me', (req, res) => res.json({ success: true, data: req.user }));
router.put('/me', validate([
  body('name').optional().isString().trim().notEmpty(),
  body('phone').optional().isString().trim(),
  body('city').optional().isString().trim(),
]), async (req, res) => {
  req.user.set(req.data);
  await req.user.save();
  res.json({ success: true, data: req.user });
});

module.exports = router;
