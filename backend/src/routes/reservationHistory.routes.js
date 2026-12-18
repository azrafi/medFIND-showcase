/** Member 2 (Abdullah Al Zahur Rafi) - Feature 3: Reservation History & Reorder */
const { Router } = require('express');
const ctrl = require('../controllers/reservationHistory.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize, loadOwnerPharmacy } = require('../middleware/auth');
const { imageUpload } = require('../middleware/upload');
const { idParam } = require('../validators/common');
const v = require('../validators/member2.validators');

const router = Router();
const patient = [authenticate, authorize('patient')];
const owner = [authenticate, authorize('owner'), loadOwnerPharmacy];

// patient side (not under /reservations/..., where GET /reservations/:id would match "history")
router.get('/reservation-history', patient, validate(v.historyQuery, 'query'), ctrl.myHistory);
router.get('/reservation-history/:id/reorder', patient, validate(idParam(), 'params'), ctrl.reorderCheck);
router.post('/reservation-history/:id/reorder', patient, validate(idParam(), 'params'), imageUpload.single('prescription'), validate(v.reorder), ctrl.reorder);

// pharmacy owner side
router.get('/owner/reservation-history', owner, validate(v.historyQuery, 'query'), ctrl.ownerHistory);

module.exports = router;
