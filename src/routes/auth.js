const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body } = require('express-validator');
const { User } = require('../models');
const { fail, validate } = require('../utils');

const email = () => body('email').isEmail().withMessage('Valid email required').toLowerCase();
const send = (res, status, user) => res.status(status).json({
  success: true,
  token: jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  user,
});

router.post('/register', validate([
  body('name').isString().trim().notEmpty(),
  email(),
  body('password').isString().isLength({ min: 6 }).withMessage('Minimum 6 characters'),
]), async (req, res) => {
  const { data } = req;
  const isAdmin = data.email === process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (isAdmin && (!process.env.ADMIN_PASSWORD || data.password !== process.env.ADMIN_PASSWORD))
    fail(403, 'Admin registration credentials do not match');
  const role = isAdmin ? 'admin' : 'user';
  send(res, 201, await User.create({ ...data, role, password: await bcrypt.hash(data.password, 10) }));
});

router.post('/login', validate([email(), body('password').isString().notEmpty()]), async (req, res) => {
  const user = await User.findOne({ email: req.data.email }).select('+password');
  if (!user || !(await bcrypt.compare(req.data.password, user.password))) fail(401, 'Invalid email or password');
  send(res, 200, user);
});

module.exports = router;
