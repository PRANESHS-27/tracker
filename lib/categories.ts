import type { Category } from "@/types";

// Curated default categories. Colors picked to look cohesive on white.
export const DEFAULT_CATEGORIES: Category[] = [
  // Income
  { id: "salary",   name: "Salary",       icon: "Wallet",        color: "#0F6630", type: "income"  },
  { id: "freelance",name: "Freelance",    icon: "Briefcase",     color: "#1F9D55", type: "income"  },
  { id: "gifts-in", name: "Gifts",        icon: "Gift",          color: "#3FB46A", type: "income"  },
  { id: "other-in", name: "Other Income", icon: "CircleDollarSign", color: "#16823F", type: "income" },

  // Expenses
  { id: "food",       name: "Food & Dining", icon: "UtensilsCrossed", color: "#E0A82E", type: "expense" },
  { id: "groceries",  name: "Groceries",     icon: "ShoppingCart",    color: "#6FCB89", type: "expense" },
  { id: "transport",  name: "Transport",     icon: "Car",             color: "#1F9D55", type: "expense" },
  { id: "rent",       name: "Rent",          icon: "Home",            color: "#0F6630", type: "expense" },
  { id: "utilities",  name: "Utilities",     icon: "Plug",            color: "#16823F", type: "expense" },
  { id: "entertainment", name: "Entertainment", icon: "Film",          color: "#3FB46A", type: "expense" },
  { id: "shopping",   name: "Shopping",      icon: "ShoppingBag",     color: "#A8E1B8", type: "expense" },
  { id: "health",     name: "Health",        icon: "HeartPulse",      color: "#D24B4B", type: "expense" },
  { id: "education",  name: "Education",     icon: "GraduationCap",   color: "#0B4A23", type: "expense" },
  { id: "emi",        name: "EMI / Loans",   icon: "Landmark",        color: "#4B5A50", type: "expense" },
  { id: "subscriptions", name: "Subscriptions", icon: "Repeat",       color: "#16823F", type: "expense" },
  { id: "travel",     name: "Travel",        icon: "Plane",           color: "#1F9D55", type: "expense" },
  { id: "other-out",  name: "Other",         icon: "Circle",          color: "#4B5A50", type: "expense" },
];

// O(1) id → Category lookup. The previous `DEFAULT_CATEGORIES.find(c => c.id === id)`
// was called inside loops on every analytics call, turning O(m) aggregators into
// O(m·n) and making the dashboard noticeably lag on large transaction lists.
export const CATEGORY_BY_ID: Map<string, Category> = new Map(
  DEFAULT_CATEGORIES.map((c) => [c.id, c])
);

export function getCategory(id: string): Category | undefined {
  return CATEGORY_BY_ID.get(id);
}

// Common-case helper for code that just wants the human-readable name. Saves
// the property access in hot loops (transactions table rows, KPIs, etc.).
export function categoryName(id: string): string {
  return CATEGORY_BY_ID.get(id)?.name ?? id;
}

// Same for color. Falls back to a neutral gray for unknown ids so the UI
// doesn't have to special-case the "missing" path.
export const FALLBACK_CATEGORY_COLOR = "#999";
export function categoryColor(id: string): string {
  return CATEGORY_BY_ID.get(id)?.color ?? FALLBACK_CATEGORY_COLOR;
}
