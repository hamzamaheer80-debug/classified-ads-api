const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { fail } = require('../utils');

exports.protect = async (req, res, next) => {
  const [type, token] = (req.headers.authorization || '').split(' ');
  if (type !== 'Bearer' || !token) fail(401, 'Not authorized, token missing');
  let id;
  try { ({ id } = jwt.verify(token, process.env.JWT_SECRET)); } catch { fail(401, 'Invalid or expired token'); }
  req.user = await User.findById(id);
  if (!req.user) fail(401, 'User no longer exists');
  next();
};

exports.adminOnly = (req, res, next) => {
  if (req.user.role !== 'admin') fail(403, 'Admin access only');
  next();
};
