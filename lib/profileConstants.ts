// Shared client-safe constants for the profile module.
// Kept separate from lib/profile.ts which is a "use server" file (server
// actions / route handlers) and can therefore only export async functions.

export const AVATAR_COLORS = [
  "#1F9D55", // primary green
  "#0F6630", // deep green
  "#16823F", // mid green
  "#E0A82E", // amber
  "#D24B4B", // red
  "#3FB46A", // light green
  "#0B4A23", // forest
];
