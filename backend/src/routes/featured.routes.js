/** Member 3 (Abdullah Al Muqit) - Module 3, Feature 1: Featured Pharmacies & Favourites */
const { Router } = require('express');
const ctrl = require('../controllers/featured.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { idParam } = require('../validators/common');
const v = require('../validators/member3.validators');

const router = Router();
const admin = [authenticate, authorize('admin')];
const patient = [authenticate, authorize('patient')];

// public: pharmacies featured right now (home page)
router.get('/featured/pharmacies', validate(v.featuredQuery, 'query'), ctrl.featured);

// admin: feature verified, well-rated pharmacies for a set period
router.get('/admin/featured', admin, validate(v.adminFeaturedQuery, 'query'), ctrl.adminList);
router.get('/admin/featured/eligible', admin, ctrl.eligible);
router.post('/admin/featured', admin, validate(v.featurePharmacy), ctrl.feature);
router.patch('/admin/featured/:id/end', admin, validate(idParam(), 'params'), ctrl.end);

// patients: favourite pharmacies and medicines
router.get('/favourites', patient, ctrl.favourites);
router.post('/favourites', patient, validate(v.addFavourite), ctrl.addFavourite);
router.delete('/favourites/:kind/:id', patient, validate(v.favouriteParams, 'params'), ctrl.removeFavourite);

module.exports = router;
