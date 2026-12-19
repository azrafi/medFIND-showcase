/** Member 3 - Module 3, Feature 1: Featured Pharmacies & Favourites */
const service = require('../services/featured.service');
const { ok, created, getPagination } = require('../utils/helpers');

async function featured(req, res) {
  ok(res, await service.listFeatured(req.validatedQuery), 'Featured pharmacies');
}

async function adminList(req, res) {
  const q = req.validatedQuery;
  ok(res, await service.adminList({ ...q, ...getPagination(q, { limit: 10 }) }), 'Featured pharmacies');
}

async function eligible(req, res) {
  ok(res, await service.eligiblePharmacies(), 'Pharmacies that can be featured');
}

async function feature(req, res) {
  created(res, await service.featurePharmacy(req.user, req.body), 'Pharmacy featured');
}

async function end(req, res) {
  ok(res, await service.endFeature(req.user, req.params.id), 'Feature ended');
}

async function favourites(req, res) {
  ok(res, await service.listFavourites(req.user), 'Favourites');
}

async function addFavourite(req, res) {
  const result = await service.addFavourite(req.user, req.body);
  if (result.created) created(res, result.favourite, 'Added to favourites');
  else ok(res, result.favourite, 'Already in favourites');
}

async function removeFavourite(req, res) {
  ok(res, await service.removeFavourite(req.user, req.params.kind, req.params.id), 'Removed from favourites');
}

module.exports = { featured, adminList, eligible, feature, end, favourites, addFavourite, removeFavourite };
