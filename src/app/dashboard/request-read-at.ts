import { cache } from "react";

/**
 * One instant per server render, taken before the first waiting-payments read.
 * The layout (count) and Home (count and amount) share it, so Home's fuller
 * reading is never outranked by the layout's from the same render.
 */
export const requestReadAt = cache((): number => Date.now());
