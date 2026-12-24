/**
 * The one colour file. Screens use these names (hg.green, or the Tailwind
 * classes bg-hg-green, text-hg-quiet, ...), never hex codes. Each colour has
 * one job; contrast figures are against white or the cream background.
 * src/index.css repeats these values for Tailwind; a unit test keeps the two equal.
 */
export const hg = {
  /** main text */
  ink: "#2c2418",
  /** secondary text */
  inkSoft: "#5f523f",
  /** quiet text on cream (5.35:1) */
  quiet: "#75634a",
  /** errors and emergencies only */
  danger: "#9b2c1c",
  /** go and growth; main button, white text (5.07:1) */
  green: "#4f7a24",
  /** art and bars only */
  greenMid: "#9fc26d",
  /** art and backgrounds only */
  greenLight: "#c8d8b0",
  /** backgrounds only */
  greenTint: "#eef6e1",
  /** food and energy; accent, white text (5.33:1) */
  clay: "#b04e10",
  /** art and borders only */
  clayMid: "#efb66c",
  /** backgrounds only */
  clayLight: "#f6d9b8",
  /** backgrounds only */
  clayTint: "#fdeeea",
  /** borders only */
  clayRose: "#f0b8a8",
  /** water; white text (5.72:1) */
  water: "#2a6f7d",
  /** art and bars only */
  waterMid: "#8fd0df",
  /** backgrounds and borders only */
  waterLight: "#cfe5e8",
  /** backgrounds only */
  waterTint: "#edf7fb",
  /** reward; dark text only (8.53:1 with ink) */
  gold: "#f0b93e",
  /** reward text on cream (5.58:1) */
  goldInk: "#8b5a12",
  /** backgrounds only */
  goldLight: "#f1dca1",
  /** consistency text on cream (6.14:1) */
  olive: "#5f6131",
  /** page and card background */
  cream: "#fff8ee",
  /** raised card background */
  paper: "#fffaf1",
  /** white */
  white: "#ffffff",
  /** warm highlight background */
  sand: "#fff1da",
  /** muted background */
  linen: "#f3ead7",
  /** borders */
  line: "#e6d5ba",
  /** soft borders */
  lineSoft: "#eadcc7",
  /** strong borders and dividers */
  lineStrong: "#d9c7a8",
} as const

export type HgColor = keyof typeof hg
