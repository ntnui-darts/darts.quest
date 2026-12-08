// Limits used by the tournament statistics. Kept apart from the calculations so
// that code which only displays the numbers does not need the game code.

// A won leg with this many darts or fewer counts as a fast leg.
export const FAST_LEG_MAX_DARTS = 24
// A leg won with a final visit of at least this much counts as a high checkout.
export const HIGH_CHECKOUT_MIN = 100
// Visits that score at least this much are counted. A visit of 140 or more is
// counted in both groups.
export const HIGH_VISIT_MIN = 100
export const HIGHER_VISIT_MIN = 140
