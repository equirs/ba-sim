/**
 * Hearing, guessing and making calls, by horn and in chat.
 *
 * @module ba-sim/utils/calls
 * @category Utilities
 */

export { styleReader, waitForEggToTell, waitForChattedEgg } from "./calls/heard-calls";
export { guessOrder, readCallFromGuesses, guessedCall, type CallGuess } from "./calls/call-guess";
export { guessPoison } from "./healer/healers";
export { poisonToFeed, hearOrGuessPoison, eggsToTry, styleToTry } from "./calls/unheard-calls";
export { waitForNewCall } from "./healer/one-x-healer";
export { NUFF_CALL, heardChat, lastChat, chatCalls, type ChatFrom } from "./calls/chat-calls";
export { lastTypedTime } from "./wave-end/wave-end";
export { RP_ME, rpCalledBy, rpHealerOn, fightOrBringRps, type RpLures, dodgeRpHealers } from "./calls/rp-lures";
export { holdRpLures, rpFollower } from "./calls/rp-west";
export type { AvoidedTiles } from "./movement/rp-dodge";
export { callLateRunner, lateRunnerLeft } from "./calls/late-runner";
