const HttpError = require('../utils/http-error');

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(new HttpError(400, 'Request body is invalid.', 'VALIDATION_ERROR'));
    }
    req.body = result.data;
    return next();
  };
}

module.exports = validateBody;
