module.exports = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message;
  if (err.name === 'CastError') [status, message] = [400, `Invalid ${err.path}`];
  else if (err.name === 'ValidationError') status = 400;
  else if (err.code === 11000) [status, message] = [409, `${Object.keys(err.keyValue)[0]} already exists`];
  if (status >= 500) { console.error(err); message = 'Server error'; }
  res.status(status).json({ success: false, message, errors: status < 500 ? err.errors : undefined });
};
