import { area } from "../tile";

// the raised platforms only players can enter, from the bridge tiles in the client's scene dumps. Overlapping
// rectangles cover each one, along with blocked tiles on it (e.g. under a cannon)

export const WEST_CANNON = [area(20, 30, 22, 35), area(19, 32, 23, 35)];
/** Missing from wave 10's arena. */
export const EAST_CANNON = [area(39, 30, 41, 35), area(38, 32, 42, 35)];
export const HORN_OF_GLORY = [area(47, 16, 52, 22), area(46, 17, 46, 20)];
