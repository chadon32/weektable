export function buildWalmartSearchUrl(query: string): string {
  const q = encodeURIComponent(query.trim());
  return `https://www.walmart.com/search?q=${q}`;
}

export function buildAmazonSearchUrl(query: string): string {
  const q = encodeURIComponent(query.trim());
  return `https://www.amazon.com/s?k=${q}`;
}

export function buildInstacartSearchUrl(query: string): string {
  const q = encodeURIComponent(query.trim());
  return `https://www.instacart.com/store/s?k=${q}`;
}

export function buildStoreLinks(itemName: string) {
  return {
    walmart: buildWalmartSearchUrl(itemName),
    amazon: buildAmazonSearchUrl(itemName),
    instacart: buildInstacartSearchUrl(itemName),
  };
}
