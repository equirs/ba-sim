import { collectorScript } from "ba-sim";

/** A stand-in collector who stays where they start and calls with their horn, so their partner hears the calls. */
export default collectorScript({
  id: "caller-collector",
  name: "Caller",
  role: "collector",
  waves: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  formats: ["DuoAtt"],
  *run(p) {
    p.keepCalling({ firstCall: "asap" });
    yield* p.wait();
  },
});
