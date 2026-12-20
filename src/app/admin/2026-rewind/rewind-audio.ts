import { claimPlaybackSession } from "@/components/wrapped/wrapped-audio";

// "One More Take" — a 32-bar swing chart in F. MIDI notes, 4/4.
// Bass plays quarter notes. Chords change at the half bar and the lead
// reads swung eighths, with zero marking a space in the phrase.
const beat = 60 / 144;
const swing = 0.63;
const F6 = [53, 57, 62, 67];
const D7 = [54, 60, 63, 69];
const Gm = [53, 58, 62, 69];
const C13 = [52, 58, 62, 69];
const Am = [55, 60, 64, 71];
type Bar = [bass: number[], chords: number[][], melody: number[]];
// prettier-ignore
const head: Bar[] = [
  [[41, 45, 48, 49], [F6],      [0, 72, 74, 77, 0, 74, 72, 0]],
  [[50, 42, 45, 44], [D7],      [69, 0, 0, 66, 69, 72, 75, 0]],
  [[43, 46, 50, 49], [Gm],      [74, 0, 0, 70, 0, 69, 67, 0]],
  [[36, 40, 43, 44], [C13],     [0, 0, 64, 67, 69, 70, 72, 0]],
  [[45, 40, 38, 42], [Am, D7],  [0, 72, 76, 79, 0, 78, 75, 0]],
  [[43, 38, 36, 40], [Gm, C13], [74, 0, 69, 70, 0, 67, 64, 0]],
  [[41, 40, 38, 42], [F6, D7],  [65, 0, 0, 0, 0, 0, 0, 0]],
  [[43, 37, 36, 40], [Gm, C13], [0, 67, 69, 70, 72, 0, 0, 0]],
];
// The piano answers the opening theme over the same changes.
// prettier-ignore
const solo = [
  [69, 72, 74, 0, 0, 72, 69, 68],
  [69,  0, 66, 0, 0, 63, 62, 60],
  [58,  0,  0, 62, 65, 67, 69, 70],
  [72,  0,  0, 70, 69, 67, 64, 0],
  [0,  64, 67, 71, 72, 75, 74, 72],
  [70, 69, 67, 0, 0, 64, 67, 68],
  [69,  0, 72, 0, 0, 69, 66, 0],
  [67, 69, 70, 74, 0, 0, 0, 0],
];
// prettier-ignore
const bridge: Bar[] = [
  [[34, 41, 45, 46], [[53, 57, 60, 62]], [77, 0, 74, 0, 0, 72, 69, 0]],
  [[47, 38, 41, 44], [[53, 56, 59, 62]], [0, 71, 74, 77, 80, 0, 77, 0]],
  [[45, 43, 40, 39], [Am],               [76, 0, 0, 72, 0, 71, 69, 0]],
  [[38, 33, 36, 42], [D7],               [0, 0, 69, 72, 75, 0, 74, 0]],
  [[43, 46, 50, 44], [Gm],               [0, 74, 77, 81, 0, 77, 74, 0]],
  [[43, 47, 50, 49], [[53, 59, 62, 69]], [71, 0, 0, 69, 67, 0, 0, 0]],
  [[43, 46, 38, 37], [Gm],               [0, 65, 67, 69, 70, 74, 77, 0]],
  [[36, 40, 43, 40], [C13],              [76, 0, 74, 0, 72, 0, 0, 0]],
];

export function createRewindAudio(progress: number) {
  const Context =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Context) return null;
  let ctx: AudioContext;
  try {
    ctx = new Context();
  } catch {
    return null;
  }
  void ctx.resume();
  const releaseSession = claimPlaybackSession();
  const master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  const room = ctx.createDelay(0.5);
  room.delayTime.value = 0.105;
  const wet = ctx.createGain();
  wet.gain.value = 0.13;
  room.connect(wet).connect(master);

  // Build a small sample bank once per play. Even the busiest bars only
  // need pitched buffer playback while the browser is animating cards.
  const sin = Math.sin;
  const noise = () => Math.random() * 2 - 1;
  function sample(
    seconds: number,
    hz: number,
    wave: (t: number, phase: number) => number
  ) {
    const buffer = ctx.createBuffer(1, Math.ceil(seconds * 32000), 32000);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / buffer.sampleRate;
      data[i] =
        Math.min(1, t * 500, (seconds - t) * 80) *
        wave(t, 2 * Math.PI * hz * t);
    }
    return buffer;
  }
  const piano = sample(
    1.5,
    261.63,
    (t, p) =>
      Math.exp(-2.8 * t) *
        (sin(p + 0.8 * Math.exp(-10 * t) * sin(2 * p)) +
          0.23 * sin(2.002 * p)) +
      0.18 * Math.exp(-14 * t) * sin(5.01 * p)
  );
  const vibes = sample(
    1.4,
    523.25,
    (t, p) =>
      Math.exp(-2.1 * t) * sin(p) * (0.9 + 0.1 * sin(34 * t)) +
      0.28 * Math.exp(-9 * t) * sin(4.01 * p) +
      0.12 * Math.exp(-35 * t) * sin(9.2 * p)
  );
  const bass = sample(
    1,
    65.406,
    (t, p) =>
      Math.exp(-3.4 * t) * (sin(p) + 0.52 * sin(2 * p) + 0.22 * sin(3 * p)) +
      Math.exp(-28 * t) * (0.3 * sin(5 * p) + 0.14 * noise())
  );
  const kick = sample(
    0.28,
    53,
    (t, p) => Math.exp(-16 * t) * sin(p + 9 * (1 - Math.exp(-48 * t)))
  );
  let previous = 0;
  const ride = sample(0.46, 1, (t) => {
    const n = noise();
    const high = n - previous;
    previous = n;
    return (
      Math.exp(-9 * t) * (high * 0.55 + 0.17 * sin(28800 * t) * sin(9600 * t))
    );
  });
  const brush = sample(
    0.25,
    182,
    (t, p) => Math.exp(-19 * t) * (noise() + 0.5 * sin(p))
  );

  function play(
    buffer: AudioBuffer,
    at: number,
    level: number,
    pitch = 0,
    length = 1
  ) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = 2 ** (pitch / 12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.setTargetAtTime(0, at + length, 0.024);
    src.connect(gain).connect(master);
    if (buffer === vibes || buffer === piano) gain.connect(room);
    src.start(at);
    src.stop(at + length + 0.15);
  }

  function scheduleBeat(index: number, t: number) {
    const bar = Math.floor(index / 4) % 32;
    const b = index % 4;
    const [line, chords, theme] = (bar >= 16 && bar < 24 ? bridge : head)[
      bar % 8
    ];
    const off = t + beat * swing;
    const backbeat = b % 2 === 1;
    const breakBar = bar % 8 === 7 && b >= 2;
    const full = progress > 0.42;
    if (!breakBar) {
      play(bass, t, backbeat ? 0.21 : 0.24, line[b] - 36, beat * 0.84);
      if (!backbeat) play(kick, t, 0.23);
      else play(brush, t + 0.012, 0.07 + progress * 0.05);
      play(ride, t, backbeat ? 0.054 : 0.037);
      if (backbeat || full) play(ride, off, backbeat ? 0.036 : 0.016);
    } else if (b === 3) {
      play(brush, t, 0.07);
      play(brush, off, 0.11, 2);
    }

    const chord = chords[b >= 2 ? 1 : 0] ?? chords[0];
    const stab = (at: number, duration: number) =>
      chord.forEach((key, i) =>
        play(piano, at + i * 0.004, 0.062, key - 60, duration)
      );
    if (b === 0) stab(t + 0.009, beat * (bar % 2 ? 0.52 : 1.26));
    if (b === 2) stab(bar % 2 || breakBar ? t : off, beat * 0.54);
    if (b === 1 && (full || bar % 4 === 2)) stab(off, beat * 0.26);

    const keys = bar >= 8 && bar < 16;
    const notes = keys ? solo[bar - 8] : theme;
    for (const eighth of [0, 1]) {
      const step = b * 2 + eighth;
      const note = notes[step];
      if (!note) continue;
      const at = (eighth ? off : t) + 0.01;
      const length = notes[step + 1] ? beat * (eighth ? 0.29 : 0.53) : beat;
      play(
        keys ? piano : vibes,
        at,
        keys ? 0.135 : 0.15,
        note - (keys ? 60 : 72),
        length
      );
      if (progress > 0.72 && !eighth && !keys)
        play(piano, at, 0.065, note - 72, length);
    }
  }

  let next = ctx.currentTime + 0.04;
  let index = 0;
  function schedule() {
    const now = ctx.currentTime;
    if (next < now) {
      const missed = Math.ceil((now - next) / beat);
      next += missed * beat;
      index += missed;
    }
    while (next < now + 0.22) {
      scheduleBeat(index++, next);
      next += beat;
    }
  }
  schedule();
  const timer = window.setInterval(schedule, 70);
  return {
    setProgress(value: number) {
      progress = value;
    },
    dispose() {
      window.clearInterval(timer);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.024);
      releaseSession();
      window.setTimeout(() => void ctx.close(), 150);
    },
  };
}
