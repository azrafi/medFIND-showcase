/** Member 4 (Md Didarul Islam Nayan) - Feature 4: AI Medicine Information */
const { Router } = require('express');
const ctrl = require('../controllers/medicineInfo.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const v = require('../validators/member4.validators');

const router = Router();
const admin = [authenticate, authorize('admin')];
const medicineId = validate(v.medicineIdParam, 'params');

// public: only Published summaries, always with the disclaimer
router.get('/medicines/:medicineId/ai-info', medicineId, ctrl.publicInfo);

// admin: generate, edit and review summaries
router.get('/admin/medicine-info', admin, validate(v.medicineInfoQuery, 'query'), ctrl.adminList);
router.get('/admin/medicine-info/:medicineId', admin, medicineId, ctrl.adminDetail);
router.post('/admin/medicine-info/:medicineId/generate', admin, medicineId, ctrl.generate);
router.put('/admin/medicine-info/:medicineId', admin, medicineId, validate(v.editInfo), ctrl.edit);
router.patch('/admin/medicine-info/:medicineId/review', admin, medicineId, validate(v.reviewInfo), ctrl.review);

module.exports = router;
