// The Wrapped score, made live in the browser with Web Audio: no music files,
// nothing to license. Downtempo electronica in the spirit of Tycho: warm,
// wide, detuned synth pads with slow filter sweeps, a plucky arpeggio trailing
// into echo, a round melodic bass, and soft, roomy drums at 104 BPM. The pads
// breathe with the kick, and everything runs through a little tape warmth and
// a big reverb. Each slide sets the energy, which decides how many layers
// play; quiet slides drop the drums, and count-ups climb in pitch and land on
// a chord.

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

const BPM = 104;
const SIXTEENTH = 60 / BPM / 4;
const BEAT = SIXTEENTH * 4;
const MASTER_LEVEL = 0.34;

// Lush, sunrise chords in D: Dmaj9 – Bm11 – Gmaj9 – A6/9 (Hz). Each has a
// bass root, the pad voicing, and the arpeggio's notes.
const CHORDS = [
  {
    root: 73.42,
    pad: [293.66, 369.99, 440.0, 554.37, 659.25],
    arp: [587.33, 659.25, 739.99, 880.0, 1108.73],
  },
  {
    root: 61.74,
    pad: [246.94, 293.66, 369.99, 440.0, 659.25],
    arp: [493.88, 587.33, 659.25, 739.99, 880.0],
  },
  {
    root: 49.0,
    pad: [246.94, 293.66, 369.99, 440.0, 587.33],
    arp: [493.88, 587.33, 739.99, 880.0, 987.77],
  },
  {
    root: 55.0,
    pad: [277.18, 329.63, 369.99, 493.88, 659.25],
    arp: [554.37, 659.25, 739.99, 987.77, 1108.73],
  },
];

// Bass over one bar of 16ths: a long root, a pickup, a fifth (0 = rest)
const BASS: [number, number][] = [
  [0, 1], // [16th, multiple of the root]
  [6, 1],
  [8, 1.5],
  [14, 2],
];
// Arpeggio order through the chord's five notes: rises, turns, rises again
const ARP = [0, 2, 3, 4, 3, 2, 1, 2, 0, 2, 3, 4, 3, 4, 2, 3];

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

  // ── Master chain: tape warmth → soft top → gentle glue → speakers ────────
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 2.5;
  comp.attack.value = 0.01;
  comp.release.value = 0.25;
  comp.connect(ctx.destination);
  const air = ctx.createBiquadFilter(); // takes the digital edge off the top
  air.type = "lowpass";
  air.frequency.value = 9000;
  air.connect(comp);
  const tape = ctx.createWaveShaper(); // soft saturation
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6);
  }
  tape.curve = curve;
  tape.connect(air);
  const master = ctx.createGain();
  master.gain.value = 0.0001;
  master.connect(tape);

  // Scene bus carries the loop; count-up bells skip it so ducking leaves them
  const scene = ctx.createGain();
  scene.connect(master);
  const drums = ctx.createGain(); // so quiet slides can drop them
  drums.connect(scene);

  // ── Space: a long, soft reverb (a decaying-noise impulse) ─────────────────
  const reverb = ctx.createConvolver();
  const irLength = Math.floor(ctx.sampleRate * 3.2);
  const ir = ctx.createBuffer(2, irLength, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    for (let i = 0; i < irLength; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLength, 2.6);
    }
  }
  reverb.buffer = ir;
  const reverbReturn = ctx.createGain();
  reverbReturn.gain.value = 0.32;
  reverb.connect(reverbReturn).connect(scene);
  const reverbSend = ctx.createGain();
  reverbSend.connect(reverb);

  // ── Echo: dotted eighths, darkening as they repeat ────────────────────────
  const delay = ctx.createDelay(1.5);
  delay.delayTime.value = SIXTEENTH * 3;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.42;
  const echoTone = ctx.createBiquadFilter();
  echoTone.type = "lowpass";
  echoTone.frequency.value = 2600;
  delay.connect(echoTone).connect(feedback).connect(delay);
  const echoReturn = ctx.createGain();
  echoReturn.gain.value = 0.36;
  echoTone.connect(echoReturn);
  echoReturn.connect(scene);
  echoReturn.connect(reverbSend);

  // ── Pad: detuned saws, chorused wide, through a slowly sweeping filter ────
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.frequency.value = 1400;
  padFilter.Q.value = 0.8;
  const sweep = ctx.createOscillator();
  sweep.frequency.value = 0.045; // one slow breath every ~22 seconds
  const sweepDepth = ctx.createGain();
  sweepDepth.gain.value = 700;
  sweep.connect(sweepDepth).connect(padFilter.frequency);
  sweep.start();
  // The kick ducks this gain, so the pad breathes with the beat
  const padPump = ctx.createGain();
  padPump.gain.value = 1;
  const pad = ctx.createGain();
  pad.gain.value = 0.045;
  padFilter.connect(padPump).connect(pad);
  // Chorus: two short delays wobbling against each other, panned apart
  [-0.7, 0.7].forEach((panValue, i) => {
    const d = ctx.createDelay(0.05);
    d.delayTime.value = 0.018 + i * 0.006;
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 0.3 + i * 0.13;
    const wobbleDepth = ctx.createGain();
    wobbleDepth.gain.value = 0.004;
    wobble.connect(wobbleDepth).connect(d.delayTime);
    wobble.start();
    const pan = ctx.createStereoPanner();
    pan.pan.value = panValue;
    pad.connect(d).connect(pan).connect(scene);
  });
  pad.connect(reverbSend);

  const padVoices = CHORDS[0].pad.map((freq) =>
    [-9, 9].map((cents) => {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = freq;
      o.detune.value = cents;
      o.connect(padFilter);
      o.start();
      return o;
    })
  );

  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate), ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const env = (
    g: GainNode,
    t: number,
    peak: number,
    attack: number,
    decay: number
  ) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  };

  // ── Drums: soft and roomy ─────────────────────────────────────────────────
  const kick = (t: number, level: number) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.14);
    const g = ctx.createGain();
    env(g, t, level, 0.004, 0.42);
    o.connect(g).connect(drums);
    o.start(t);
    o.stop(t + 0.5);
    // the pad dips and swells back over the beat
    padPump.gain.cancelScheduledValues(t);
    padPump.gain.setValueAtTime(1, t);
    padPump.gain.linearRampToValueAtTime(0.55, t + 0.03);
    padPump.gain.linearRampToValueAtTime(1, t + BEAT * 0.85);
  };

  const snare = (t: number, level: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1900;
    bp.Q.value = 0.6;
    const g = ctx.createGain();
    env(g, t, level, 0.003, 0.22);
    src.connect(bp).connect(g);
    g.connect(drums);
    g.connect(reverbSend); // most of its body is the room
    src.start(t);
    src.stop(t + 0.3);
    const body = ctx.createOscillator();
    body.frequency.setValueAtTime(210, t);
    body.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    const bg = ctx.createGain();
    env(bg, t, level * 0.5, 0.002, 0.1);
    body.connect(bg).connect(drums);
    body.start(t);
    body.stop(t + 0.15);
  };

  const hat = (t: number, level: number, open: boolean) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 8000;
    const g = ctx.createGain();
    env(g, t, level, 0.002, open ? 0.18 : 0.04);
    const pan = ctx.createStereoPanner();
    pan.pan.value = 0.3;
    src.connect(hp).connect(g).connect(pan).connect(drums);
    src.start(t);
    src.stop(t + 0.25);
  };

  // ── Bass: round, with a little glide into each note ───────────────────────
  const bass = (freq: number, t: number, length: number) => {
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(freq * 0.97, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.04);
    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.value = freq / 2;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
    g.gain.setValueAtTime(0.2, t + length * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(lp);
    sub.connect(lp);
    lp.connect(g).connect(scene);
    o.start(t);
    sub.start(t);
    o.stop(t + length + 0.05);
    sub.stop(t + length + 0.05);
  };

  // ── Arpeggio: a plucky synth whose filter snaps shut, into the echo ───────
  const pluck = (freq: number, t: number, level: number) => {
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = "sawtooth";
    o2.frequency.value = freq;
    o2.detune.value = 7;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 3;
    lp.frequency.setValueAtTime(3800, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + 0.22);
    const g = ctx.createGain();
    env(g, t, level, 0.004, 0.32);
    o.connect(lp);
    o2.connect(lp);
    lp.connect(g);
    g.connect(scene);
    g.connect(delay);
    o.start(t);
    o2.start(t);
    o.stop(t + 0.4);
    o2.stop(t + 0.4);
  };

  // Count-up and slide-change bells skip the scene bus, so ducking leaves them
  const bell = (freq: number, t: number, level: number, length: number) => {
    const g = ctx.createGain();
    env(g, t, level, 0.006, length);
    g.connect(master);
    g.connect(delay);
    g.connect(reverbSend);
    [1, 3.01].forEach((ratio, i) => {
      const o = ctx.createOscillator();
      o.frequency.value = freq * ratio;
      if (i === 0) o.connect(g);
      else {
        const pg = ctx.createGain();
        pg.gain.value = 0.12;
        o.connect(pg).connect(g);
      }
      o.start(t);
      o.stop(t + length + 0.05);
    });
  };

  // ── Sequencer: 16ths with a touch of swing and uneven velocity ────────────
  let energy = 0.2;
  let quiet = false;
  let chordIndex = 0;
  let step = 0;
  let nextTime = ctx.currentTime + 0.1;
  const human = () => 0.85 + Math.random() * 0.3;

  const schedule = () => {
    if (ctx.state === "closed") return;
    while (nextTime < ctx.currentTime + 0.2) {
      const s = step % 16;
      // odd 16ths land a little late: a lazy, human groove
      const t = nextTime + (s % 2 === 1 ? SIXTEENTH * 0.12 : 0);
      // Two bars per chord, so the harmony unfolds slowly
      if (s === 0 && Math.floor(step / 16) % 2 === 0) {
        chordIndex = Math.floor(step / 32) % CHORDS.length;
        CHORDS[chordIndex].pad.forEach((f, i) =>
          padVoices[i].forEach((o) => o.frequency.setTargetAtTime(f, t, 0.4))
        );
      }
      const chord = CHORDS[chordIndex];
      const drumsOn = !quiet && energy >= 0.3;

      if (drumsOn) {
        if (s === 0 || s === 8) kick(t, 0.75 * human());
        if (energy >= 0.65 && s === 10) kick(t, 0.45 * human());
        if (energy >= 0.45 && (s === 4 || s === 12)) snare(t, 0.3 * human());
        if (s % 2 === 0) hat(t, 0.028 * human(), s === 6 || s === 14);
        else if (energy >= 0.7) hat(t, 0.012 * human(), false);
      } else if (!quiet && (s === 0 || s === 8)) {
        // before the drums come in, the pad still breathes on the beat
        padPump.gain.setTargetAtTime(0.75, t, 0.02);
        padPump.gain.setTargetAtTime(1, t + 0.05, 0.25);
      }

      if (drumsOn) {
        for (const [at, mult] of BASS) {
          if (s === at)
            bass(chord.root * mult, t, at === 0 ? BEAT * 1.4 : BEAT * 0.6);
        }
      }

      // Arpeggio: 8ths once things move, 16ths at the top; sparse when quiet
      const arpOn =
        energy >= 0.75 ||
        (energy >= 0.35 && s % 2 === 0) ||
        (s % 4 === 0 && (quiet || energy < 0.35));
      if (arpOn) {
        pluck(
          chord.arp[ARP[s] % chord.arp.length],
          t,
          (quiet ? 0.03 : 0.04) * human()
        );
      }

      nextTime += SIXTEENTH;
      step++;
    }
  };
  const timer = window.setInterval(schedule, 25);
  schedule();

  let muted = false;
  const fadeMaster = (to: number, seconds: number) => {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), t);
    master.gain.exponentialRampToValueAtTime(Math.max(to, 0.0001), t + seconds);
  };
  fadeMaster(MASTER_LEVEL, 2);

  let lastClimb = -1;

  return {
    setMuted(next) {
      muted = next;
      if (!next) void ctx.resume();
      fadeMaster(next ? 0 : MASTER_LEVEL, next ? 0.25 : 0.8);
    },
    setScene(nextEnergy, mood = "build") {
      energy = Math.max(0, Math.min(1, nextEnergy));
      quiet = mood !== "build";
      const t = ctx.currentTime;
      scene.gain.setTargetAtTime(mood === "duck" ? 0.05 : 1, t, 0.4);
      // the pad opens up as the energy rises, and closes for quiet slides
      padFilter.frequency.setTargetAtTime(
        quiet ? 900 : 1100 + energy * 1400,
        t,
        1.2
      );
      pad.gain.setTargetAtTime(quiet ? 0.06 : 0.045, t, 0.6);
    },
    slideChange() {
      if (muted) return;
      const chord = CHORDS[chordIndex];
      const t = ctx.currentTime + 0.01;
      bell(chord.arp[2], t, 0.035, 0.8);
      bell(chord.arp[4], t + 0.08, 0.03, 0.9);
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
      bell(CLIMB[index], ctx.currentTime + 0.005, 0.035, 0.4);
    },
    land() {
      if (muted) return;
      const t = ctx.currentTime + 0.01;
      [587.33, 739.99, 880.0, 1108.73, 1318.51].forEach((f, i) =>
        bell(f, t + i * 0.03, 0.04, 2.2)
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
