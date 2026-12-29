/** Slower than this doesn't look like movement any more. Phones saving their battery draw 30 a second, which is fine. */
const LATE = 1 / 24;
/** Seconds' worth of late frames before something has to change. */
const PATIENCE = 1;
/** With so few frames a second, drawing fewer pixels won't save it. */
const HOPELESS = 1 / 7;
/** One long hiccup, such as another tab starting, counts as this at most. */
const HICCUP = 0.3;

/** Notices when a device can't keep up with the scene, so the page never pays for it for long. */
export class Pace {
  #late = 0;
  #frames = 0;

  /** `gap` is the time since the browser last asked for a frame, in seconds. */
  judge(gap: number): "fine" | "less" | "stop" {
    if (gap <= LATE) {
      // Frames that come in time make up for late ones.
      this.#late = Math.max(0, this.#late - gap * 2);
      if (this.#late === 0) this.#frames = 0;
      return "fine";
    }
    this.#late += Math.min(gap, HICCUP);
    this.#frames++;
    if (this.#late < PATIENCE) return "fine";
    const average = this.#late / this.#frames;
    this.#late = this.#frames = 0;
    return average > HOPELESS ? "stop" : "less";
  }
}
