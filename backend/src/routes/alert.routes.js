/** Member 4 (Md Didarul Islam Nayan) - Feature 3: Low-Stock & Expiry Alerts */
const { Router } = require('express');
const ctrl = require('../controllers/alert.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize, loadOwnerPharmacy } = require('../middleware/auth');
const { idParam } = require('../validators/common');
const v = require('../validators/member4.validators');

const router = Router();
const owner = [authenticate, authorize('owner'), loadOwnerPharmacy];
const admin = [authenticate, authorize('admin')];

// pharmacy owner: minimum stock levels (declared before /owner/alerts/:id so "stock-levels" is never read as an id)
router.get('/owner/alerts/stock-levels', owner, validate(v.stockLevelsQuery, 'query'), ctrl.stockLevels);
router.patch('/owner/alerts/stock-levels/:itemId', owner, validate(v.itemIdParam, 'params'), validate(v.minStockLevel), ctrl.setMinLevel);

// pharmacy owner: alert dashboard
router.get('/owner/alerts', owner, validate(v.alertsQuery, 'query'), ctrl.list);
router.patch('/owner/alerts/:id/resolve', owner, validate(idParam(), 'params'), validate(v.resolveAlert), ctrl.resolve);

// admin: run the hourly scan now (same logic as the node-cron job)
router.post('/admin/alerts/scan', admin, ctrl.runScan);

module.exports = router;
