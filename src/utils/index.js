const { validationResult, matchedData } = require('express-validator');

const fail = (status, message, errors) => { throw Object.assign(new Error(message), { status, errors }); };

const validate = (rules) => [...rules, (req, res, next) => {
  const result = validationResult(req);
  if (!result.isEmpty()) fail(400, 'Validation failed', result.array().map((e) => ({ field: e.path, message: e.msg })));
  req.data = matchedData(req, { locations: ['body'] }); // only validated fields are used
  next();
}];

const paginate = async (model, filter, query, sort = '-createdAt', populate = []) => {
  const page = Math.max(parseInt(query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit) || 10, 1), 50);
  const [data, total] = await Promise.all([
    model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).populate(populate),
    model.countDocuments(filter),
  ]);
  return { success: true, page, limit, total, pages: Math.ceil(total / limit), data };
};

module.exports = { fail, validate, paginate };
