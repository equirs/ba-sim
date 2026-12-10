import { describe, expect, it } from "vitest";
import { cheapestAssignment, RULED_OUT } from "./assignment";

describe("cheapestAssignment", () => {
  it("picks each column once for the lowest total", () => {
    expect(
      cheapestAssignment([
        [1, 2],
        [1, 9],
      ]),
    ).toEqual([1, 0]);
  });

  it("leaves a row out when there are more rows than columns", () => {
    expect(cheapestAssignment([[RULED_OUT], [0]])).toEqual([-1, 0]);
  });
});
