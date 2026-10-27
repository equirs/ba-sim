// OSRS collision flags, as RuneLite's CollisionData reports them
export const WALL_NORTH_WEST = 0x1;
export const WALL_NORTH = 0x2;
export const WALL_NORTH_EAST = 0x4;
export const WALL_EAST = 0x8;
export const WALL_SOUTH_EAST = 0x10;
export const WALL_SOUTH = 0x20;
export const WALL_SOUTH_WEST = 0x40;
export const WALL_WEST = 0x80;
export const OBJECT = 0x100;
export const FLOOR_DECORATION = 0x40000;
export const FLOOR = 0x200000;

export const BLOCK_FULL = OBJECT | FLOOR_DECORATION | FLOOR;

/** Marks a tile outside the loaded scene. All bits are set, so it blocks everything. */
export const UNLOADED = -1;
