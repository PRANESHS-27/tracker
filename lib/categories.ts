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

export function getCategory(id: string): Category | undefined {
  return DEFAULT_CATEGORIES.find((c) => c.id === id);
}
