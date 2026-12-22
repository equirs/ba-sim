import { teammateScript } from "ba-sim";

/** A stand-in healer who stays where they start and calls with their horn, so their partner hears the calls. */
export default teammateScript({
  id: "caller-healer",
  name: "Caller",
  role: "healer",
  waves: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  formats: ["DuoAtt"],
  *run(p) {
    p.keepCalling({ firstCall: "asap" });
    yield* p.wait();
  },
});
