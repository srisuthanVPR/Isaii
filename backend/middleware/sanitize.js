/**
 * Sanitizes incoming request objects against NoSQL injection ($ operators, dot paths)
 * and basic XSS script tags while preserving normal text fields.
 */
const sanitizeValue = (val) => {
  if (typeof val === 'string') {
    return val
      .replace(/<\s*script[^>]*>([\s\S]*?)<\s*\/\s*script>/gi, '')
      .replace(/javascript:/gi, '');
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val && typeof val === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(val)) {
      if (k.startsWith('$') || k.includes('.')) {
        continue;
      }
      clean[k] = sanitizeValue(v);
    }
    return clean;
  }
  return val;
};

const sanitizeInput = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params);
  }
  next();
};

module.exports = { sanitizeInput };
