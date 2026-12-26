# Bulk Inventory Update: Excel and CSV files

Module 3, Member 1 (Audrija Chowdhury). Owners open **Medicine Catalog > Bulk update** (`/owner/catalog/bulk`).

## Files that can be read

| File | Result |
|---|---|
| `.csv`, `.xlsx`, `.xlsm` | Read. In a workbook, the first visible sheet is used |
| `.xls` (Excel 97-2003) | Refused, with a message to save it as `.xlsx` |
| Damaged or password-protected workbook | Refused with a message |

At most 5 MB and 1000 rows.

## Headings

- Needed: brand name, strength, and a price or a stock quantity. Optional: dosage form, manufacturer, minimum stock level.
- A title or notes may stand above the headings, which must be within the first 10 filled rows.
- A unit is allowed, e.g. `Price (BDT)` or `Price in Tk`.
- Columns that are not recognised are listed on the page as "Some columns were not used" (`ignoredColumns` in the API).
- Row numbers in the result are the row numbers of the file.

## Database

Each row is saved in its own transaction. Atlas and replica sets support that. A plain local MongoDB does not, and used to reject every row with "Transaction numbers are only allowed on a replica set member". `services/transaction.js` now saves without a transaction there and prints a warning. With `NODE_ENV=production` it never does that.
