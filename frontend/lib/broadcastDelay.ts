import type { LiveFrame } from "./liveTimeline.ts";

// One instance per selected feed. Keep a replay horizon larger than the queue.
export class BroadcastDelay {
  private times = new Map<string, number>();
  private frames: { at: number; frame: LiveFrame }[] = [];
  private active = true;
  paused = false;
  complete = false;
  readonly delayMs: number;
  constructor(seconds: number) {
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 120)
      throw Error("Choose a delay of 0–120 seconds.");
    this.delayMs = seconds * 1000;
  }
  get pending() {
    return this.frames.length;
  }
  enqueue(frame: LiveFrame, received: number) {
    if (!this.active || this.complete || this.times.has(frame.cursor)) return;
    const at = frame.presentationMs ?? received;
    const plays = this.frames.reduce((n, item) => n + item.frame.plays.length, frame.plays.length);
    if (plays > 3000 || this.pending >= 600 || at > received + 120000) {
      this.revoke();
      throw Error("Invalid playback window");
    }
    this.times.set(frame.cursor, at);
    if (this.times.size > 4096)
      this.times.delete(this.times.keys().next().value!);
    this.frames.push({ at: at + this.delayMs, frame });
    this.frames.sort((a, b) => a.at - b.at);
  }
  due(now: number) {
    return (
      this.active &&
      !this.paused &&
      this.pending > 0 &&
      this.frames[0].at <= now
    );
  }
  take(now: number, authorized: boolean) {
    if (!authorized) this.revoke();
    const ready: LiveFrame[] = [];
    while (this.due(now)) ready.push(this.frames.shift()!.frame);
    return ready;
  }
  revoke() {
    this.active = false;
    this.frames = [];
    this.times.clear();
  }
}
