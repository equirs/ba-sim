import { teammateScript } from "ba-sim";

/** Idles at the start, out of the healers' sight. The main renders runners on the west side of the arena. */
export default teammateScript({
  id: "w6-60s-collector",
  name: "60s idle collector",
  role: "collector",
  waves: [6],
  *run(c) {
    c.keepCalling();
    yield* c.wait();
  },
});
