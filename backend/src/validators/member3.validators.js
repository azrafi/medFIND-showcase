/** Member 3: Medicine Search & Filter */
const { z, pagination, csvList, boolFlag } = require('./common');
const { DOSAGE_FORMS } = require('../models/MasterMedicine');

// ----- Feature 1 -----
const suggestionsQuery = z.object({
  q: z.string().trim().min(2, 'q must have at least 2 characters').max(100),
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

const searchQuery = z
  .object({
    q: z.string().trim().max(100).optional(),
    dosageForm: csvList.refine((arr) => !arr || arr.every((f) => DOSAGE_FORMS.includes(f)), { message: `dosageForm must be among: ${DOSAGE_FORMS.join(', ')}` }),
    strength: csvList,
    manufacturer: csvList,
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    inStock: boolFlag,
    sort: z.enum(['relevance', 'name', 'price_asc', 'price_desc', 'pharmacies']).default('relevance'),
    ...pagination,
  })
  .refine((d) => d.minPrice === undefined || d.maxPrice === undefined || d.minPrice <= d.maxPrice, { message: 'minPrice cannot be greater than maxPrice', path: ['minPrice'] });

const filtersQuery = z.object({ q: z.string().trim().max(100).optional() });
const popularQuery = z.object({ limit: z.coerce.number().int().min(1).max(20).default(6) });

module.exports = { suggestionsQuery, searchQuery, filtersQuery, popularQuery };
