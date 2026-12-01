// The Wrapped score, made live in the browser with Web Audio: no music files,
// nothing to license. A warm pad walks through four chords, a soft pulse keeps
// time, and bell notes pick out the chord. Each slide sets how much is going
// on (its energy); count-ups climb in pitch and land on a bell.

export type WrappedMood = "build" | "quiet" | "duck";

export interface WrappedAudio {
  setMuted: (muted: boolean) => void;
  // How busy the music is (0–1) and whether to step back for a slide
  setScene: (energy: number, mood?: WrappedMood) => void;
  slideChange: () => void;
  countTick: (progress: number) => void;
  land: () => void;
  dispose: () => void;
}

const BPM = 76;
const BEAT = 60 / BPM;
const MASTER_LEVEL = 0.32;

// D major, I – vi – IV – V, voiced open and soft (Hz)
const CHORDS = [
  {
    bass: 73.42,
    pad: [293.66, 369.99, 440.0, 659.25],
    bells: [587.33, 659.25, 739.99, 880.0, 1108.73],
  }, // Dmaj9
  {
    bass: 61.74,
    pad: [246.94, 293.66, 369.99, 554.37],
    bells: [493.88, 587.33, 739.99, 880.0, 987.77],
  }, // Bm9
  {
    bass: 49.0,
    pad: [246.94, 293.66, 369.99, 493.88],
    bells: [587.33, 739.99, 783.99, 987.77, 1174.66],
  }, // Gmaj7
  {
    bass: 55.0,
    pad: [277.18, 329.63, 440.0, 587.33],
    bells: [554.37, 659.25, 739.99, 880.0, 1108.73],
  }, // A6sus
];

// Rising scale for count-ups (D major pentatonic, two octaves)
const CLIMB = [
  587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98, 1760.0,
  1975.53,
];

export function createWrappedAudio(): WrappedAudio | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;

  let ctx: AudioContext;
  try {
    ctx = new Ctx();
  } catch {
    return null;
  }
  void ctx.resume();

  // master → gentle compressor → speakers
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  comp.connect(ctx.destination);
  const master = ctx.createGain();
  master.gain.value = 0.0001;
  master.connect(comp);

  // Scene bus: everything but the count-up bells, so ducking leaves those
  const scene = ctx.createGain();
  scene.gain.value = 1;
  scene.connect(master);

  // Space: a soft feedback delay, filtered so the repeats stay dark
  const delay = ctx.createDelay(2);
  delay.delayTime.value = BEAT * 0.75;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.38;
  const delayTone = ctx.createBiquadFilter();
  delayTone.type = "lowpass";
  delayTone.frequency.value = 2400;
  const wet = ctx.createGain();
  wet.gain.value = 0.32;
  delay.connect(delayTone).connect(feedback).connect(delay);
  delayTone.connect(wet).connect(master);

  // Pad: detuned triangles through a breathing lowpass
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.frequency.value = 900;
  padFilter.Q.value = 0.5;
  const padGain = ctx.createGain();
  padGain.gain.value = 0.11;
  padFilter.connect(padGain).connect(scene);
  const breathe = ctx.createOscillator();
  breathe.frequency.value = 0.07;
  const breatheDepth = ctx.createGain();
  breatheDepth.gain.value = 260;
  breathe.connect(breatheDepth).connect(padFilter.frequency);
  breathe.start();

  const padVoices = CHORDS[0].pad.map((freq, i) => {
    const pair = [-6, 6].map((cents) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? "sine" : "triangle";
      o.frequency.value = freq;
      o.detune.value = cents;
      o.connect(padFilter);
      o.start();
      return o;
    });
    return pair;
  });

  const bellBus = ctx.createGain();
  bellBus.gain.value = 1;
  bellBus.connect(scene);
  bellBus.connect(delay);

  // Count-up bells skip the scene bus so they still sound when ducked
  const climbBus = ctx.createGain();
  climbBus.gain.value = 1;
  climbBus.connect(master);
  climbBus.connect(delay);

  const bell = (
    freq: number,
    t: number,
    level: number,
    length: number,
    out: AudioNode
  ) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    g.connect(out);
    // fundamental + a quiet bright partial gives a soft mallet tone
    [1, 3.01].forEach((ratio, i) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = freq * ratio;
      if (i === 0) {
        o.connect(g);
      } else {
        const pg = ctx.createGain();
        pg.gain.value = 0.12;
        o.connect(pg).connect(g);
      }
      o.start(t);
      o.stop(t + length + 0.05);
    });
  };

  const pulse = (freq: number, t: number, level: number) => {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + BEAT * 1.6);
    o.connect(g).connect(scene);
    o.start(t);
    o.stop(t + BEAT * 1.7);
  };

  // Sequencer: eighth notes, scheduled a little ahead
  let energy = 0.2;
  let chordIndex = 0;
  let step = 0;
  let nextTime = ctx.currentTime + 0.1;
  const EIGHTH = BEAT / 2;

  const setChord = (index: number, t: number) => {
    const chord = CHORDS[index];
    padVoices.forEach((pair, i) =>
      pair.forEach((o) => o.frequency.setTargetAtTime(chord.pad[i], t, 0.35))
    );
  };

  const schedule = () => {
    if (ctx.state === "closed") return;
    while (nextTime < ctx.currentTime + 0.2) {
      const stepInBar = step % 8;
      if (stepInBar === 0) {
        chordIndex = Math.floor(step / 8) % CHORDS.length;
        setChord(chordIndex, nextTime);
      }
      const chord = CHORDS[chordIndex];
      // pulse on beats 1 and 3, joined by 2 and 4 when the energy is up
      if (stepInBar === 0 || stepInBar === 4) {
        pulse(chord.bass, nextTime, 0.16 + energy * 0.08);
      } else if (energy > 0.6 && stepInBar % 2 === 0) {
        pulse(chord.bass * 2, nextTime, 0.05);
      }
      // bells: sparse at rest, busier as the energy rises
      const chance = 0.08 + energy * 0.45;
      if (stepInBar !== 0 && Math.random() < chance) {
        const note =
          chord.bells[Math.floor(Math.random() * chord.bells.length)];
        bell(note, nextTime, 0.04 + energy * 0.03, 1.4, bellBus);
      }
      nextTime += EIGHTH;
      step++;
    }
  };
  const timer = window.setInterval(schedule, 40);
  schedule();

  let muted = false;
  const fadeMaster = (to: number, seconds: number) => {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), t);
    master.gain.exponentialRampToValueAtTime(Math.max(to, 0.0001), t + seconds);
  };
  fadeMaster(MASTER_LEVEL, 2.5);

  let lastClimb = -1;

  return {
    setMuted(next) {
      muted = next;
      if (!next) void ctx.resume();
      fadeMaster(next ? 0 : MASTER_LEVEL, next ? 0.25 : 0.8);
    },
    setScene(nextEnergy, mood = "build") {
      energy = Math.max(0, Math.min(1, nextEnergy));
      const t = ctx.currentTime;
      const level = mood === "duck" ? 0.05 : mood === "quiet" ? 0.55 : 1;
      scene.gain.setTargetAtTime(level, t, 0.6);
      padFilter.frequency.setTargetAtTime(
        mood === "quiet" ? 600 : 800 + energy * 900,
        t,
        0.8
      );
    },
    slideChange() {
      if (muted) return;
      // a soft upward pair of bells from the current chord
      const chord = CHORDS[chordIndex];
      const t = ctx.currentTime + 0.01;
      bell(chord.bells[0], t, 0.05, 1.2, bellBus);
      bell(chord.bells[2], t + 0.09, 0.04, 1.2, bellBus);
      lastClimb = -1;
    },
    countTick(progress) {
      if (muted) return;
      const index = Math.min(
        CLIMB.length - 1,
        Math.floor(progress * CLIMB.length)
      );
      if (index === lastClimb) return;
      lastClimb = index;
      bell(CLIMB[index], ctx.currentTime + 0.005, 0.035, 0.5, climbBus);
    },
    land() {
      if (muted) return;
      const t = ctx.currentTime + 0.01;
      [587.33, 880.0, 1174.66, 1479.98].forEach((f, i) =>
        bell(f, t + i * 0.015, 0.05, 2.4, climbBus)
      );
      lastClimb = -1;
    },
    dispose() {
      window.clearInterval(timer);
      fadeMaster(0, 0.3);
      window.setTimeout(() => {
        void ctx.close();
      }, 400);
    },
  };
}
