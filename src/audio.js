// Short retro sounds made with Web Audio. Each note is [start Hz, end Hz, seconds].
const SOUNDS = {
  step: { type: 'square', volume: 0.015, notes: [[140, 110, 0.03]] },
  switch: { type: 'square', volume: 0.05, notes: [[330, 440, 0.06]] },
  door: { type: 'triangle', volume: 0.12, notes: [[180, 90, 0.12]] },
  loot: { type: 'square', volume: 0.05, notes: [[523, 523, 0.07], [659, 659, 0.07], [784, 784, 0.12]] },
  caught: { type: 'sawtooth', volume: 0.06, notes: [[400, 80, 0.4]] },
  shot: { type: 'sawtooth', volume: 0.025, notes: [[900, 150, 0.06]] },
  alarm: { type: 'square', volume: 0.05, notes: [[880, 660, 0.15], [880, 660, 0.15], [880, 660, 0.15]] },
  echo: { type: 'sine', volume: 0.12, notes: [[800, 200, 0.25]] },
  win: { type: 'square', volume: 0.05, notes: [[523, 523, 0.1], [659, 659, 0.1], [784, 784, 0.1], [1047, 1047, 0.25]] },
};

let context;

// Call from a click or key press: browsers block sound until then.
export function unlockAudio() {
  if (!window.AudioContext) return;
  context ??= new AudioContext();
  context.resume();
}

export function playSound(name) {
  if (!context) return;
  const { type, volume, notes } = SOUNDS[name];
  let start = context.currentTime;
  for (const [from, to, seconds] of notes) {
    const oscillator = new OscillatorNode(context, { type, frequency: from });
    const gain = new GainNode(context, { gain: volume });
    oscillator.frequency.linearRampToValueAtTime(to, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.linearRampToValueAtTime(0, start + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds);
    start += seconds;
  }
}
