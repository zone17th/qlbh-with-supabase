import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { normalizePath, parsePositiveIdParams, parsePositiveIds } from "./http.ts";

Deno.test("normalizePath keeps root api paths", () => {
  assertEquals(normalizePath("/api/v1/products"), "/api/v1/products");
  assertEquals(normalizePath("/api/v1"), "/api/v1");
});

Deno.test("normalizePath strips known Supabase function prefix", () => {
  assertEquals(
    normalizePath("/functions/v1/api/api/v1/products"),
    "/api/v1/products",
  );
  assertEquals(normalizePath("/functions/v1/api/health"), "/health");
});

Deno.test("normalizePath strips forwarded function-name prefix", () => {
  assertEquals(normalizePath("/api/health"), "/health");
  assertEquals(normalizePath("/api/api/v1/me"), "/api/v1/me");
  assertEquals(normalizePath("/api/api/v1/products"), "/api/v1/products");
});

Deno.test("normalizePath does not accept arbitrary api substrings", () => {
  assertEquals(normalizePath("/x/api/v1/products"), "/x/api/v1/products");
  assertEquals(normalizePath("/x/health"), "/x/health");
});

Deno.test("parsePositiveIds keeps unique positive integer ids", () => {
  assertEquals(parsePositiveIds("1, 2,2,-1,0,x,3.5,4"), [1, 2, 4]);
});

Deno.test("parsePositiveIds returns an empty list for blank input", () => {
  assertEquals(parsePositiveIds(null), []);
  assertEquals(parsePositiveIds(""), []);
});

Deno.test("parsePositiveIdParams prefers a plural list and falls back to a singular id", () => {
  assertEquals(
    parsePositiveIdParams(new URLSearchParams("categoryIds=1,2&categoryId=3"), "categoryIds", "categoryId"),
    [1, 2],
  );
  assertEquals(
    parsePositiveIdParams(new URLSearchParams("categoryId=3"), "categoryIds", "categoryId"),
    [3],
  );
});
