import type { StoreSection } from "@weektable/shared";

export function guessStoreSection(name: string): StoreSection {
  const n = name.toLowerCase();
  if (/(milk|cheese|yogurt|butter|cream|egg)/.test(n)) return "dairy";
  if (/(chicken|beef|pork|turkey|bacon|sausage|lamb)/.test(n)) return "meat";
  if (/(salmon|shrimp|fish|tuna|cod|tilapia)/.test(n)) return "seafood";
  if (/(bread|bagel|tortilla|bun|roll)/.test(n)) return "bakery";
  if (/(frozen|ice cream)/.test(n)) return "frozen";
  if (
    /(apple|banana|lettuce|tomato|onion|garlic|spinach|berry|lemon|lime|potato|carrot|pepper|avocado|cucumber|herb|cilantro|basil)/.test(
      n,
    )
  ) {
    return "produce";
  }
  if (/(water|juice|soda|coffee|tea|wine|beer)/.test(n)) return "beverages";
  if (/(flour|rice|pasta|oil|spice|can|beans|oat|sugar|salt|sauce|broth)/.test(n)) {
    return "pantry";
  }
  return "other";
}
