import { teammateScript } from "ba-sim";

/** A stand-in attacker who stays where they start and calls with their horn, so their partner hears the calls. */
export default teammateScript({
  id: "caller-attacker",
  name: "Caller",
  role: "attacker",
  waves: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  formats: ["DuoAtt"],
  *run(p) {
    p.keepCalling({ firstCall: "asap" });
    yield* p.wait();
  },
});
