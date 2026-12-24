const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Pharmacy = require('../models/Pharmacy');
const ApiError = require('../utils/ApiError');

/** Verifies the "Authorization: Bearer <JWT>" header and attaches req.user. */
async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw ApiError.unauthorized('Missing or malformed Authorization header (expected: Bearer <token>)');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Invalid or expired token');
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw ApiError.unauthorized('Account not found or disabled');
  req.user = user;
  next();
}

/**
 * Role-based access: authorize('admin'), authorize('owner', 'admin') ...
 * New accounts must open the link in the verification email first. Only `false` is refused: accounts made before
 * email verification existed, and the demo accounts, have no value there.
 */
function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) throw ApiError.unauthorized();
    if (!roles.includes(req.user.role)) {
      throw ApiError.forbidden(`This action requires role: ${roles.join(' or ')}`);
    }
    if (req.user.emailVerified === false) {
      throw ApiError.forbidden('Please verify your email first. Open the link we sent you, or ask for a new one.');
    }
    next();
  };
}

/** For pharmacy-owner routes: loads the pharmacy that belongs to the logged-in owner into req.pharmacy. */
async function loadOwnerPharmacy(req, _res, next) {
  const pharmacy = await Pharmacy.findOne({ owner: req.user._id });
  if (!pharmacy) throw ApiError.notFound('You have not registered a pharmacy yet');
  req.pharmacy = pharmacy;
  next();
}

module.exports = { authenticate, authorize, loadOwnerPharmacy };
