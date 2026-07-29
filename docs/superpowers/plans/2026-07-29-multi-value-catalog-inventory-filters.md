# Multi-value Catalog and Inventory Filters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add reusable chip-based multi-select filters for product categories and inventory products.

**Architecture:** A new `SearchableMultiSelect` owns the portal menu, search, chip rendering, and removal interactions. Pages keep `number[]` filter state and send comma-separated plural query parameters; backend services parse those values into sets while preserving singular query compatibility.

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest, Testing Library, Supabase Edge Functions, Deno tests

---

### Task 1: Positive ID list parser

**Files:**
- Modify: `supabase/functions/api/http.ts`
- Modify: `supabase/functions/api/http.test.ts`

- [ ] **Step 1: Write failing parser tests**

Add tests asserting `parsePositiveIds("1,2,2,-1,x")` returns `[1, 2]`, blank input returns `[]`, and a singular fallback can be combined without duplicates.

- [ ] **Step 2: Run the Deno HTTP tests and verify failure**

Run: `deno test --allow-env supabase/functions/api/http.test.ts --config supabase/functions/api/deno.json`

Expected: FAIL because `parsePositiveIds` is not exported.

- [ ] **Step 3: Implement the parser**

Export a helper that splits comma-separated values, parses positive integers, removes invalid values and duplicates, and returns `number[]`.

- [ ] **Step 4: Run the Deno HTTP tests**

Expected: PASS.

### Task 2: Shared searchable multi-select

**Files:**
- Create: `frontend/src/components/SearchableMultiSelect.tsx`
- Create: `frontend/src/components/SearchableMultiSelect.test.tsx`

- [ ] **Step 1: Write failing interaction tests**

Render three product options and assert users can select two values without closing the menu, remove one selected chip, clear all values, and filter options by Vietnamese text without diacritics.

- [ ] **Step 2: Run the targeted component test and verify failure**

Run: `npm test -- src/components/SearchableMultiSelect.test.tsx`

Expected: FAIL because the component does not exist.

- [ ] **Step 3: Implement the component**

Use the existing `SearchableSelect` portal positioning and search normalization patterns. Expose `label`, `options`, `placeholder`, `searchPlaceholder`, `values`, and `onChange`; render removable chips and a clear-all control with accessible labels.

- [ ] **Step 4: Run the targeted component test**

Expected: PASS.

### Task 3: Product category multi-filter

**Files:**
- Modify: `frontend/src/pages/CatalogPage.tsx`
- Modify: `frontend/src/pages/CatalogPage.test.tsx`
- Modify: `frontend/src/services/catalogService.ts`
- Modify: `supabase/functions/api/services/catalog.ts`

- [ ] **Step 1: Write failing page test**

Select two category options, trigger product search, and assert `catalogService.products` receives `categoryIds: "1,2"`; reset must send no category list.

- [ ] **Step 2: Run the catalog page test and verify failure**

Run: `npm test -- src/pages/CatalogPage.test.tsx`

Expected: FAIL because the page still accepts one category.

- [ ] **Step 3: Implement frontend and API filtering**

Replace `filterCategoryId` with `filterCategoryIds: number[]`, use `SearchableMultiSelect`, serialize the list, and filter product rows by a parsed category ID set. Fall back to the singular `categoryId` when the plural parameter is absent.

- [ ] **Step 4: Run the catalog page test**

Expected: PASS.

### Task 4: Inventory product multi-filters

**Files:**
- Modify: `frontend/src/pages/InventoryPage.tsx`
- Modify: `frontend/src/pages/InventoryPage.test.tsx`
- Modify: `frontend/src/services/inventoryService.ts`
- Modify: `supabase/functions/api/services/inventory.ts`

- [ ] **Step 1: Write failing inventory tests**

Assert summary search sends two selected IDs as `productIds`, transaction search sends its own selected list, and each reset removes only its corresponding list.

- [ ] **Step 2: Run the inventory page test and verify failure**

Run: `npm test -- src/pages/InventoryPage.test.tsx`

Expected: FAIL because both filters still accept one product.

- [ ] **Step 3: Implement frontend and API filtering**

Replace `sumProductId` and `txProductId` with arrays, render the shared multi-select in both tabs, serialize plural parameters, and filter summary/transaction rows against parsed product ID sets while keeping singular compatibility.

- [ ] **Step 4: Run the inventory page test**

Expected: PASS.

### Task 5: Verification

**Files:**
- Verify all modified frontend and Edge Function files.

- [ ] **Step 1: Run targeted frontend tests**

Run: `npm test -- src/components/SearchableMultiSelect.test.tsx src/pages/CatalogPage.test.tsx src/pages/InventoryPage.test.tsx`

Expected: PASS.

- [ ] **Step 2: Run all frontend tests and build**

Run: `npm test`

Run: `npm run build`

Expected: PASS, allowing the existing Vite chunk-size warning.

- [ ] **Step 3: Run all Edge Function tests**

Run: `deno test --allow-env supabase/functions/api --config supabase/functions/api/deno.json`

Expected: PASS.

- [ ] **Step 4: Inspect desktop and mobile layouts**

Verify `/sales` and both `/inventory` tabs in the local browser. Selected chips must remain readable, individually removable, clearable as a group, and contained without overlapping surrounding controls.

