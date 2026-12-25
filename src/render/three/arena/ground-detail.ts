import { loadGroundDetail, type ObjectDump } from "../models/client-dump";

const NONE: readonly ObjectDump[] = [];

/** The ground decorations by region that the client leaves out in low detail, each loaded when it's first needed. */
export class GroundDetail {
  private readonly regions = new Map<number, readonly ObjectDump[]>();

  constructor(private readonly load: typeof loadGroundDetail = loadGroundDetail) {}

  /** Returns the region's decorations, or none in low detail and until they load. */
  shown(region: number, lowDetail: boolean): readonly ObjectDump[] {
    if (lowDetail) {
      return NONE;
    }
    const loaded = this.regions.get(region);
    if (loaded === undefined) {
      // set first, so later frames don't load it again
      this.regions.set(region, NONE);
      void this.load(region).then((objects) => this.regions.set(region, objects ?? NONE));
    }
    return loaded ?? NONE;
  }
}
