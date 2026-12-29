/** Runs the race on another thread, so the page stays smooth while the processor sweats. */
import { race } from "./race.ts";

postMessage(race());
