import { claimPlaybackSession } from "@/components/wrapped/wrapped-audio";

// "Sidewalk Bounce" — 102 BPM. Each bar is a 16-pad pattern.
// Bass offsets are relative to A1, chord and hook notes are MIDI pitches.
const beat = 60 / 102;
type Hit = [pad: number, pitch: number, length: number];
type Bar = {
  kicks: number[];
  bass: Hit[];
  chord: number[];
  chops: number[];
  hook: Hit[];
};
// prettier-ignore
const groove: Bar[] = [
  {
    kicks: [0, 3, 6, 10, 11],
    bass: [[0,0,2.6], [3,12,1], [6,0,3], [10,7,1.5], [14,0,1], [15,2,0.8]],
    chord: [57,60,64,69], chops: [0,3,10],
    hook: [[6,76,1.6], [8,79,1], [10,81,3]],
  },
  {
    kicks: [0, 2, 7, 8, 14],
    bass: [[0,3,3], [6,10,1], [8,3,3.5], [14,3,1], [15,0,0.8]],
    chord: [55,60,64,67], chops: [0,6,7,14],
    hook: [[3,79,1.5], [6,76,3], [11,72,1], [12,74,1], [14,76,1.5]],
  },
  {
    kicks: [0, 3, 6, 9, 10],
    bass: [[0,-2,2.6], [3,10,1], [6,-2,2], [9,5,1.6], [12,10,1], [14,4,1]],
    chord: [55,59,62,67], chops: [0,3,9],
    hook: [[6,74,1.6], [8,79,1], [10,83,3]],
  },
  {
    kicks: [0, 6, 8, 10, 15],
    bass: [[0,5,3.5], [6,12,1], [8,5,1.5], [10,5,1.5], [14,3,1], [15,2,0.8]],
    chord: [54,57,62,66], chops: [0,6,10,11],
    hook: [[2,81,2], [5,78,1], [6,76,2], [10,74,2]],
  },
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
  master.gain.value = 0.65;
  master.connect(ctx.destination);
  const room = ctx.createDelay(0.5);
  room.delayTime.value = beat * 0.75;
  const wet = ctx.createGain();
  wet.gain.value = 0.15;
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
  // Short sampled hits: a pitched kick, snare with three closely spaced
  // handclaps, and a filtered noise hat that can ring out on the offbeat.
  const kick = sample(
    0.36,
    53,
    (t, p) =>
      Math.tanh(
        1.65 * Math.exp(-11 * t) * sin(p + 10 * (1 - Math.exp(-55 * t)))
      ) +
      0.25 * Math.exp(-155 * t) * noise()
  );
  const snare = sample(0.31, 189, (t, p) => {
    const clap =
      t < 0.033 ? Math.exp(-95 * (t % 0.011)) : Math.exp(-19 * (t - 0.033));
    return (
      0.7 * clap * noise() +
      Math.exp(-26 * t) *
        (sin(p + 1.8 * (1 - Math.exp(-100 * t))) + 0.35 * sin(1.83 * p))
    );
  });
  let previous = 0;
  const hat = sample(0.27, 1, (t) => {
    const n = noise();
    const high = n - previous;
    previous = n;
    return Math.exp(-12 * t) * high;
  });
  const bass = sample(
    1.15,
    55,
    (t, p) =>
      Math.tanh(
        1.45 * sin(p) + 0.56 * sin(2 * p) + 0.32 * Math.exp(-9 * t) * sin(3 * p)
      ) * Math.exp(-1.9 * t)
  );
  const keys = sample(
    0.66,
    261.63,
    (t, p) =>
      Math.exp(-4 * t) *
        (sin(p) +
          0.45 * sin(1.995 * p) +
          0.22 * sin(3.01 * p) +
          0.16 * sin(4 * p)) +
      Math.exp(-24 * t) * 0.15 * noise()
  );
  // A short pitch scoop into a whistle, like a mono synth with portamento.
  const whistle = sample(1.2, 659.26, (t, p) => {
    const phase = p + 5 * Math.exp(-40 * t) + 0.38 * sin(33 * t);
    return (
      Math.min(1, t * 75) *
      (sin(phase) + 0.16 * sin(2 * phase)) *
      Math.exp(-1.5 * t)
    );
  });
  const scratch = sample(
    0.29,
    460,
    (t, p) =>
      Math.sin((Math.PI * t) / 0.29) *
      (0.45 * noise() + sin(p * (1 - t * 2.8)) * sin(1.1 * p))
  );

  function play(
    buffer: AudioBuffer,
    at: number,
    level: number,
    pitch = 0,
    length = buffer.duration
  ) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = 2 ** (pitch / 12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.setTargetAtTime(0, at + length, buffer === hat ? 0.008 : 0.015);
    src.connect(gain).connect(master);
    if (buffer === whistle) gain.connect(room);
    src.start(at);
    src.stop(at + length + 0.09);
  }

  function scheduleBeat(index: number, t: number) {
    const bar = Math.floor(index / 4) % 16;
    const part = groove[bar % 4];
    const drop = bar === 7 || bar === 15;
    const full = progress > 0.42;
    const step = beat / 4;
    for (let i = 0; i < 4; i++) {
      const pad = (index % 4) * 4 + i;
      // Push alternate sixteenths a little late for an MPC-style shuffle.
      const at = t + (i + (i % 2 ? 0.12 : 0)) * step;
      if (drop && pad >= 12) {
        if (pad === 12) play(snare, at, 0.32);
        if (pad === 13 || pad === 15)
          play(scratch, at, 0.11, pad === 13 ? 0 : 6, step * 0.8);
        continue;
      }
      if (part.kicks.includes(pad)) play(kick, at, i === 0 ? 0.64 : 0.5);
      if (pad === 4 || pad === 12)
        play(snare, at + 0.013, 0.34, pad === 4 ? 0 : -0.4);
      if (pad === 15 && bar % 2 === 0) play(snare, at, 0.085, 2);
      if (i % 2 === 0) {
        const open = pad === 14 && bar % 2 === 0;
        play(
          hat,
          at,
          i === 0 ? 0.088 : 0.062,
          i === 0 ? 0 : 1,
          open ? 0.21 : 0.039
        );
      } else if (full && (pad === 7 || pad === 11 || pad === 15)) {
        play(hat, at, 0.034, 3, 0.03);
      }

      for (const [hit, pitch, length] of part.bass) {
        if (pad === hit) play(bass, at + 0.008, 0.32, pitch, length * step);
      }
      if (part.chops.includes(pad) && (bar !== 7 || pad < 8)) {
        const length = pad === 0 ? 2.1 : 0.68;
        for (const key of part.chord)
          play(keys, at + 0.01, 0.078, key - 60, step * length);
      }
      // Give the beat room between hooks. Bring the answer in more often
      // as the listener gets further into the cards.
      if (bar < 4 || (bar >= 8 && bar < 12) || (full && bar % 2 === 1)) {
        for (const [hit, note, length] of part.hook) {
          if (hit === pad)
            play(
              whistle,
              at + 0.012,
              0.085 + 0.025 * progress,
              note - 76,
              step * length
            );
        }
      }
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
