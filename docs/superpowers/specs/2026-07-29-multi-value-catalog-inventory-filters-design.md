# Multi-value Catalog and Inventory Filters Design

## Goal

Allow users to filter products by multiple categories and filter inventory summaries or transactions by multiple products.

## User Interface

- Use one shared searchable multi-select component across all three filters.
- Render every selected option as a chip containing its label and a remove button.
- Render a clear-all button at the right edge when at least one option is selected.
- Clicking the field or its search area opens a portal menu with searchable options and selection checks.
- Keep the menu open while options are toggled so users can select several values quickly.
- Wrap chips on smaller screens, then scroll inside the field after three rows to avoid expanding the filter section indefinitely.
- An empty selection means all categories or all products.

## API Contract

- Product listing accepts `categoryIds` as a comma-separated list of positive IDs.
- Inventory summary and inventory transaction listing accept `productIds` in the same format.
- Existing `categoryId` and `productId` parameters remain supported for backward compatibility.
- Invalid, duplicate, or non-positive list entries are ignored.

## Data Flow

The page stores selected IDs as `number[]`, serializes them as comma-separated strings through the existing query helper, and resets pagination to page zero when searching. The API parses the list into a set and retains records whose category or product ID belongs to that set.

## Testing

- Component tests cover selecting multiple options, removing one chip, clearing all chips, filtering options, and preserving the open menu while selecting.
- Page tests verify each screen sends the selected ID list and reset clears it.
- Deno tests cover positive ID list parsing and backward-compatible singular parameters.

