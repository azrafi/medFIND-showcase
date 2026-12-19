/** Member 3 - Module 3, Feature 1: Featured Pharmacies & Favourites */
const { Pharmacy, MasterMedicine, CatalogItem, FeaturedPharmacy, Favourite } = require('../models');
const ApiError = require('../utils/ApiError');
const { DAY_MS, isOpenAt, pageMeta, medicineName } = require('../utils/helpers');

/** "Well-rated": the minimum average rating (and number of reviews) a pharmacy needs to be featured. */
const MIN_RATING = 4;
const MIN_RATING_COUNT = 1;

function statusOf(f, at = new Date()) {
  if (f.endedAt) return 'Ended';
  if (f.startsAt > at) return 'Scheduled';
  if (f.endsAt <= at) return 'Expired';
  return 'Active';
}

function pharmacySummary(p) {
  return {
    id: p._id,
    name: p.name,
    area: p.address.area,
    address: `${p.address.line}, ${p.address.area}, ${p.address.city}`,
    verified: p.verification.status === 'Verified',
    openNow: isOpenAt(p.openingHours),
    openingHours: p.openingHoursText,
    rating: p.ratingAverage,
    ratingCount: p.ratingCount,
  };
}

function isWellRated(p) {
  return p.ratingAverage >= MIN_RATING && p.ratingCount >= MIN_RATING_COUNT;
}

/** Ids (as strings) of public pharmacies featured right now. Used to highlight them in search results. */
async function activeFeaturedIds() {
  const ids = await FeaturedPharmacy.distinct('pharmacy', FeaturedPharmacy.activeFilter());
  return new Set(ids.map(String));
}

// ---------- public ----------

/** Pharmacies featured right now (verified and not suspended), for the home page. */
async function listFeatured({ limit = 6 } = {}) {
  const now = new Date();
  const features = await FeaturedPharmacy.find(FeaturedPharmacy.activeFilter(now)).sort({ startsAt: -1 }).populate('pharmacy');
  const seen = new Set();
  const pharmacies = [];
  for (const f of features) {
    const p = f.pharmacy;
    if (!p || !p.isPublic || seen.has(String(p._id))) continue;
    seen.add(String(p._id));
    pharmacies.push({ ...pharmacySummary(p), featured: true, featuredUntil: f.endsAt, note: f.note || null });
  }
  pharmacies.sort((a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount);
  return { total: pharmacies.length, pharmacies: pharmacies.slice(0, limit) };
}

// ---------- admin ----------

async function adminList({ status = 'Active', page, limit, skip }) {
  const now = new Date();
  const filters = {
    Active: FeaturedPharmacy.activeFilter(now),
    Scheduled: { startsAt: { $gt: now }, endedAt: null },
    Past: { $or: [{ endedAt: { $ne: null } }, { endsAt: { $lte: now } }] },
    All: {},
  };
  const [total, list, active, scheduled, past] = await Promise.all([
    FeaturedPharmacy.countDocuments(filters[status]),
    FeaturedPharmacy.find(filters[status]).sort({ startsAt: -1 }).skip(skip).limit(limit)
      .populate('pharmacy', 'name address ratingAverage ratingCount verification isSuspended')
      .populate('createdBy', 'name').populate('endedBy', 'name'),
    FeaturedPharmacy.countDocuments(filters.Active),
    FeaturedPharmacy.countDocuments(filters.Scheduled),
    FeaturedPharmacy.countDocuments(filters.Past),
  ]);
  return {
    counts: { active, scheduled, past },
    rules: { minRating: MIN_RATING, minRatingCount: MIN_RATING_COUNT },
    features: list.map((f) => ({
      id: f._id,
      status: statusOf(f, now),
      pharmacy: f.pharmacy ? {
        id: f.pharmacy._id, name: f.pharmacy.name, area: f.pharmacy.address.area,
        rating: f.pharmacy.ratingAverage, ratingCount: f.pharmacy.ratingCount, public: f.pharmacy.isPublic,
      } : null,
      startsAt: f.startsAt,
      endsAt: f.endsAt,
      endedAt: f.endedAt,
      note: f.note || null,
      createdBy: f.createdBy ? f.createdBy.name : null,
      endedBy: f.endedBy ? f.endedBy.name : null,
    })),
    pagination: pageMeta(page, limit, total),
  };
}

/** Verified, non-suspended, well-rated pharmacies that are not featured now or later: the admin's choices. */
async function eligiblePharmacies() {
  const now = new Date();
  const busy = await FeaturedPharmacy.distinct('pharmacy', { endsAt: { $gt: now }, endedAt: null });
  const list = await Pharmacy.find({
    ...Pharmacy.publicFilter(),
    _id: { $nin: busy },
    ratingAverage: { $gte: MIN_RATING },
    ratingCount: { $gte: MIN_RATING_COUNT },
  }).sort({ ratingAverage: -1, ratingCount: -1, name: 1 });
  return { rules: { minRating: MIN_RATING, minRatingCount: MIN_RATING_COUNT }, pharmacies: list.map(pharmacySummary) };
}

async function featurePharmacy(admin, { pharmacyId, days, startsAt, note }) {
  const p = await Pharmacy.findById(pharmacyId);
  if (!p) throw ApiError.notFound('Pharmacy not found');
  if (!p.isPublic) throw ApiError.badRequest('Only verified pharmacies that are not suspended can be featured');
  if (!isWellRated(p)) {
    throw ApiError.badRequest(`Only well-rated pharmacies can be featured (at least ${MIN_RATING} stars from ${MIN_RATING_COUNT}+ review${MIN_RATING_COUNT === 1 ? '' : 's'}); this one has ${p.ratingAverage} from ${p.ratingCount}`);
  }
  const now = new Date();
  const start = startsAt && startsAt > now ? startsAt : now;
  const end = new Date(start.getTime() + days * DAY_MS);
  const overlap = await FeaturedPharmacy.findOne({ pharmacy: p._id, endedAt: null, startsAt: { $lt: end }, endsAt: { $gt: start } });
  if (overlap) throw ApiError.conflict(`${p.name} is already featured from ${overlap.startsAt.toISOString().slice(0, 10)} to ${overlap.endsAt.toISOString().slice(0, 10)}`);
  const f = await FeaturedPharmacy.create({ pharmacy: p._id, startsAt: start, endsAt: end, note, createdBy: admin._id });
  return { id: f._id, status: statusOf(f), pharmacy: { id: p._id, name: p.name }, startsAt: f.startsAt, endsAt: f.endsAt, note: f.note || null };
}

/** Ends an active or scheduled feature now. */
async function endFeature(admin, id) {
  const f = await FeaturedPharmacy.findById(id).populate('pharmacy', 'name');
  if (!f) throw ApiError.notFound('Featured entry not found');
  const status = statusOf(f);
  if (status === 'Ended' || status === 'Expired') throw ApiError.conflict(`This feature has already ${status === 'Ended' ? 'been ended' : 'expired'}`);
  f.endedAt = new Date();
  f.endedBy = admin._id;
  await f.save();
  return { id: f._id, status: statusOf(f), pharmacy: f.pharmacy ? f.pharmacy.name : null, endedAt: f.endedAt };
}

// ---------- favourites (patients) ----------

async function listFavourites(user) {
  const favs = await Favourite.find({ user: user._id }).sort({ createdAt: -1 }).populate('pharmacy').populate('medicine');
  const featured = await activeFeaturedIds();
  const pharmacies = [];
  const medicines = [];
  const medicineIds = favs.filter((f) => f.kind === 'medicine' && f.medicine).map((f) => f.medicine._id);
  const counts = medicineIds.length
    ? await CatalogItem.aggregate([
      { $match: { medicine: { $in: medicineIds }, isActive: true } },
      { $lookup: { from: Pharmacy.collection.name, localField: 'pharmacy', foreignField: '_id', as: 'p' } },
      { $unwind: '$p' },
      { $match: { 'p.verification.status': 'Verified', 'p.isSuspended': false } },
      { $group: { _id: '$medicine', pharmacies: { $sum: 1 }, inStock: { $sum: { $cond: [{ $gt: ['$stockQuantity', 0] }, 1, 0] } }, minPrice: { $min: '$price' } } },
    ])
    : [];
  const byMedicine = new Map(counts.map((c) => [String(c._id), c]));

  for (const f of favs) {
    if (f.kind === 'pharmacy' && f.pharmacy) {
      const p = f.pharmacy;
      pharmacies.push({ ...pharmacySummary(p), available: p.isPublic, featured: featured.has(String(p._id)), savedAt: f.createdAt });
    } else if (f.kind === 'medicine' && f.medicine) {
      const m = f.medicine;
      const c = byMedicine.get(String(m._id));
      medicines.push({
        id: m._id, name: medicineName(m), brandName: m.brandName, genericName: m.genericName, strength: m.strength,
        dosageForm: m.dosageForm, manufacturer: m.manufacturer, requiresPrescription: m.requiresPrescription, available: m.isActive,
        pharmacyCount: c ? c.pharmacies : 0, inStockCount: c ? c.inStock : 0, minPrice: c ? c.minPrice : null, savedAt: f.createdAt,
      });
    }
  }
  return {
    pharmacies,
    medicines,
    ids: { pharmacies: pharmacies.map((p) => p.id), medicines: medicines.map((m) => m.id) },
  };
}

async function addFavourite(user, { kind, id }) {
  if (kind === 'pharmacy') {
    const p = await Pharmacy.findOne({ _id: id, ...Pharmacy.publicFilter() });
    if (!p) throw ApiError.notFound('Pharmacy not found or not verified');
  } else {
    const m = await MasterMedicine.findOne({ _id: id, isActive: true });
    if (!m) throw ApiError.notFound('Medicine not found');
  }
  const key = { user: user._id, kind, [kind]: id };
  const existing = await Favourite.findOne(key);
  if (existing) return { created: false, favourite: { id: existing._id, kind, targetId: id } };
  const f = await Favourite.create(key);
  return { created: true, favourite: { id: f._id, kind, targetId: id } };
}

async function removeFavourite(user, kind, id) {
  const r = await Favourite.deleteOne({ user: user._id, kind, [kind]: id });
  if (r.deletedCount === 0) throw ApiError.notFound('This is not in your favourites');
  return { kind, targetId: id };
}

module.exports = {
  MIN_RATING, MIN_RATING_COUNT, activeFeaturedIds,
  listFeatured, adminList, eligiblePharmacies, featurePharmacy, endFeature,
  listFavourites, addFavourite, removeFavourite,
};
