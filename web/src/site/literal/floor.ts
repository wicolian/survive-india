// One part of the page talks or listens at a time. Who starts takes the floor, and the one before ends what it does.
let holder: (() => void) | null = null;

/** Call it inside each tap that starts a sound or the mic. `leave` ends that sound or that recording, and keeps what is on the screen. */
export function take(leave: () => void) {
  if (holder !== leave) holder?.();
  holder = leave;
}
export const holds = (leave: () => void) => holder === leave;
