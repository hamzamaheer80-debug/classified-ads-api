const router = require('express').Router();
const { isValidObjectId } = require('mongoose');
const { body } = require('express-validator');
const { Ad, Category, User } = require('../models');
const { protect } = require('../middleware/auth');
const { fail, validate, paginate } = require('../utils');

const populate = [
  { path: 'category', select: 'name parent' },
  { path: 'seller', select: 'name city phone' },
];
const sorts = new Map([['price_asc', 'price'], ['price_desc', '-price'], ['oldest', 'createdAt']]);
const like = (v) => new RegExp(String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

const rules = (required) => {
  const field = (n) => (required ? body(n) : body(n).optional());
  return [
    ...['title', 'description', 'location'].map((n) => field(n).isString().trim().notEmpty()),
    field('price').isFloat({ min: 0 }).toFloat(),
    field('category').isMongoId(),
    body('images').optional().isArray({ max: 8 }),
    body('images.*').isURL(),
  ];
};

const checkCategory = async (id) => {
  if (id && !(await Category.exists({ _id: id }))) fail(400, 'Category does not exist');
};

const ownAd = async (req) => {
  const ad = await Ad.findById(req.params.id);
  if (!ad) fail(404, 'Ad not found');
  if (String(ad.seller) !== req.user.id && req.user.role !== 'admin') fail(403, 'You can only change your own ads');
  return ad;
};

// List, search and filter
router.get('/', async (req, res) => {
  const { q, category, location, minPrice, maxPrice, seller, sort } = req.query;
  const filter = {};
  if (q) filter.$or = [{ title: like(q) }, { description: like(q) }];
  if (location) filter.location = like(location);
  if (seller) filter.seller = seller;
  if (category) {
    if (!isValidObjectId(category)) fail(400, 'Invalid category');
    filter.category = { $in: [category, ...(await Category.find({ parent: category }).distinct('_id'))] };
  }
  for (const [op, value] of [['$gte', minPrice], ['$lte', maxPrice]]) {
    if (!value) continue;
    if (Number.isNaN(Number(value))) fail(400, 'Price filters must be numbers');
    filter.price = { ...filter.price, [op]: Number(value) };
  }
  res.json(await paginate(Ad, filter, req.query, sorts.get(sort), populate));
});

router.get('/:id', async (req, res) => {
  const data = await Ad.findById(req.params.id).populate(populate);
  if (!data) fail(404, 'Ad not found');
  res.json({ success: true, data });
});

router.post('/', protect, validate(rules(true)), async (req, res) => {
  await checkCategory(req.data.category);
  res.status(201).json({ success: true, data: await Ad.create({ ...req.data, seller: req.user.id }) });
});

router.put('/:id', protect, validate(rules(false)), async (req, res) => {
  const ad = await ownAd(req);
  await checkCategory(req.data.category);
  ad.set(req.data);
  res.json({ success: true, data: await ad.save() });
});

router.delete('/:id', protect, async (req, res) => {
  const ad = await ownAd(req);
  await ad.deleteOne();
  await User.updateMany({ favorites: ad._id }, { $pull: { favorites: ad._id } });
  res.json({ success: true, message: 'Ad deleted' });
});

module.exports = router;
