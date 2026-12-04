/** Member 1: Medicine Catalog Management */
const { z, objectId, pagination } = require('./common');

const price = z.coerce.number({ error: 'price must be a number' }).positive('price must be greater than 0').max(100000);
const qty = (label) => z.coerce.number({ error: `${label} must be a number` }).int(`${label} must be a whole number`).min(0, `${label} cannot be negative`).max(1000000);

// ----- Feature 1: catalog -----
const masterListQuery = z.object({ search: z.string().trim().max(100).optional(), ...pagination });

const catalogListQuery = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(['all', 'in_stock', 'low_stock', 'out_of_stock']).optional(),
  ...pagination,
});

const addCatalogItem = z.object({
  masterMedicineId: objectId('masterMedicineId'),
  price,
  stockQuantity: qty('stockQuantity'),
  minStockLevel: qty('minStockLevel').default(10),
});

const updateCatalogItem = z
  .object({ price: price.optional(), stockQuantity: qty('stockQuantity').optional(), minStockLevel: qty('minStockLevel').optional() })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Provide at least one of price, stockQuantity, minStockLevel' });

module.exports = { masterListQuery, catalogListQuery, addCatalogItem, updateCatalogItem };
