const router = require('express').Router();
const { User, Ad } = require('../models');
const { protect } = require('../middleware/auth');
const { fail, paginate } = require('../utils');

router.use(protect);

router.get('/', async (req, res) => {
  const { favorites } = await User.findById(req.user.id).select('+favorites');
  res.json(await paginate(Ad, { _id: { $in: favorites } }, req.query));
});

router.post('/:adId', async (req, res) => {
  if (!(await Ad.exists({ _id: req.params.adId }))) fail(404, 'Ad not found');
  await User.updateOne({ _id: req.user.id }, { $addToSet: { favorites: req.params.adId } });
  res.json({ success: true, message: 'Added to favorites' });
});

router.delete('/:adId', async (req, res) => {
  await User.updateOne({ _id: req.user.id }, { $pull: { favorites: req.params.adId } });
  res.json({ success: true, message: 'Removed from favorites' });
});

module.exports = router;
