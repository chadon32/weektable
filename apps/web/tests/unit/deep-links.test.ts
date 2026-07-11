import { describe, it, expect } from "vitest";
import {
  buildWalmartSearchUrl,
  buildAmazonSearchUrl,
  buildInstacartSearchUrl,
} from "../../lib/deep-links";

describe("deep links", () => {
  it("builds walmart search url", () => {
    const url = buildWalmartSearchUrl("organic spinach");
    expect(url).toContain("walmart.com");
    expect(url.toLowerCase()).toContain("spinach");
  });
  it("builds amazon search url", () => {
    expect(buildAmazonSearchUrl("oat milk")).toContain("amazon.com");
  });
  it("builds instacart search url", () => {
    expect(buildInstacartSearchUrl("eggs")).toContain("instacart.com");
  });
});
