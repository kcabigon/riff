// The Wrapped score, made live in the browser with Web Audio: no music files,
// nothing to license. An upbeat pop loop at 112 BPM: four-on-the-floor-ish
// drums, a bouncing bass, offbeat chord stabs and a sparkly arpeggio over a
// I–V–vi–IV progression. Each slide sets the energy, which decides how many
// layers play; quiet slides drop the drums, and count-ups climb in pitch and
// land on a chord.

export type WrappedMood = "build" | "quiet" | "duck";

export interface WrappedAudio {
  setMuted: (muted: boolean) => void;
  // How busy the music is (0–1) and whether to step back for a slide
  setScene: (energy: number, mood?: WrappedMood) => void;
  slideChange: () => void;
  countTick: (progress: number) => void;
  land: () => void;
  // Call from every tap: iOS can suspend the context (another app's audio,
  // a phone call, locking the screen) and only a tap may resume it
  wake: () => void;
  dispose: () => void;
}

const BPM = 112;
const SIXTEENTH = 60 / BPM / 4;
const MASTER_LEVEL = 0.3;

// D major, I – V – vi – IV (Hz)
const CHORDS = [
  {
    root: 73.42,
    stab: [293.66, 369.99, 440.0, 587.33],
    arp: [587.33, 739.99, 880.0, 1174.66],
  }, // D
  {
    root: 55.0,
    stab: [277.18, 329.63, 440.0, 554.37],
    arp: [554.37, 659.25, 880.0, 1108.73],
  }, // A
  {
    root: 61.74,
    stab: [293.66, 369.99, 493.88, 587.33],
    arp: [493.88, 587.33, 739.99, 987.77],
  }, // Bm
  {
    root: 49.0,
    stab: [293.66, 392.0, 493.88, 587.33],
    arp: [587.33, 783.99, 987.77, 1174.66],
  }, // G
];

// Bass rhythm over one bar of 16ths: 1 = root, 2 = octave up, 0 = rest
const BASS = [1, 0, 0, 1, 0, 0, 2, 0, 1, 0, 0, 1, 0, 2, 0, 1];
// Arpeggio order through the chord's four notes
const ARP = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 2];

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
  // Held while sound is on: muting hands the phone's audio back (someone's
  // own music resumes), unmuting (a tap) claims it again
  let releaseSession: (() => void) | null = claimPlaybackSession();

  // master → compressor (glues the drums) → speakers
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 4;
  comp.attack.value = 0.005;
  comp.release.value = 0.12;
  comp.connect(ctx.destination);
  const master = ctx.createGain();
  master.gain.value = 0.0001;
  master.connect(comp);

  // Scene bus carries the loop; count-up bells skip it so ducking leaves them
  const scene = ctx.createGain();
  scene.connect(master);
  // Drums get their own bus so quiet slides can drop them
  const drums = ctx.createGain();
  drums.connect(scene);

  // A dotted-eighth delay for the stabs and arp, kept bright but short
  const delay = ctx.createDelay(1);
  delay.delayTime.value = SIXTEENTH * 3;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.28;
  const delayTone = ctx.createBiquadFilter();
  delayTone.type = "highpass";
  delayTone.frequency.value = 500;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  delay.connect(delayTone).connect(feedback).connect(delay);
  delayTone.connect(wet).connect(scene);

  // Bright layers (stabs, arp) pass through a filter that opens with energy
  const bright = ctx.createBiquadFilter();
  bright.type = "lowpass";
  bright.frequency.value = 2400;
  bright.Q.value = 0.7;
  bright.connect(scene);
  bright.connect(delay);

  // A soft pad underneath so the quiet slides still have harmony
  const pad = ctx.createGain();
  pad.gain.value = 0.05;
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.frequency.value = 1200;
  padFilter.connect(pad).connect(scene);
  const padVoices = CHORDS[0].stab.map((freq, i) => {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = freq;
    o.detune.value = i % 2 ? 7 : -7;
    o.connect(padFilter);
    o.start();
    return o;
  });

  const noise = ctx.createBuffer(
    1,
    Math.floor(ctx.sampleRate * 0.5),
    ctx.sampleRate
  );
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

  const kick = (t: number) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain();
    env(g, t, 0.9, 0.003, 0.32);
    o.connect(g).connect(drums);
    o.start(t);
    o.stop(t + 0.4);
  };

  const clap = (t: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1600;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    // three quick bursts read as hands, not a snare
    g.gain.setValueAtTime(0.0001, t);
    [0, 0.012, 0.024].forEach((dt) => {
      g.gain.setValueAtTime(0.35, t + dt);
      g.gain.exponentialRampToValueAtTime(0.08, t + dt + 0.01);
    });
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    src.connect(bp).connect(g).connect(drums);
    src.start(t);
    src.stop(t + 0.25);
  };

  const hat = (t: number, open: boolean, level: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7500;
    const g = ctx.createGain();
    env(g, t, level, 0.002, open ? 0.16 : 0.035);
    src.connect(hp).connect(g).connect(drums);
    src.start(t);
    src.stop(t + 0.2);
  };

  const bass = (freq: number, t: number) => {
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.value = freq;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + 0.15);
    const g = ctx.createGain();
    env(g, t, 0.22, 0.005, 0.18);
    o.connect(lp).connect(g).connect(scene);
    o.start(t);
    o.stop(t + 0.25);
  };

  const pluck = (freq: number, t: number, level: number, length: number) => {
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = freq;
    const g = ctx.createGain();
    env(g, t, level, 0.004, length);
    o.connect(g).connect(bright);
    o.start(t);
    o.stop(t + length + 0.05);
  };

  const bell = (freq: number, t: number, level: number, length: number) => {
    const g = ctx.createGain();
    env(g, t, level, 0.006, length);
    g.connect(master);
    g.connect(delay);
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

  // Sequencer: 16th notes, scheduled a little ahead
  let energy = 0.2;
  let quiet = false;
  let chordIndex = 0;
  let step = 0;
  let nextTime = ctx.currentTime + 0.1;

  const schedule = () => {
    if (ctx.state === "closed") return;
    // Background tabs throttle this timer to about once a second (or less).
    // Skip the notes that time passed by rather than playing them all at once
    // on the way back.
    if (nextTime < ctx.currentTime) {
      const behind = Math.ceil((ctx.currentTime - nextTime) / SIXTEENTH);
      nextTime += behind * SIXTEENTH;
      step += behind;
    }
    while (nextTime < ctx.currentTime + 0.15) {
      const s = step % 16;
      const t = nextTime;
      if (s === 0) {
        chordIndex = Math.floor(step / 16) % CHORDS.length;
        CHORDS[chordIndex].stab.forEach((f, i) =>
          padVoices[i].frequency.setTargetAtTime(f, t, 0.05)
        );
      }
      const chord = CHORDS[chordIndex];
      const full = !quiet;

      // Drums: kick on every beat once things get going, clap on 2 and 4
      if (full && energy >= 0.3) {
        if (s % 4 === 0) kick(t);
        if (energy >= 0.7 && s === 14) kick(t);
        if (s === 4 || s === 12) clap(t);
        if (s % 2 === 0) hat(t, s % 4 === 2, s % 4 === 2 ? 0.05 : 0.035);
        else if (energy >= 0.6) hat(t, false, 0.018);
      } else if (s === 0 || s === 8) {
        // a soft heartbeat keeps the time on quiet slides
        kick(t);
      }

      // Bass bounces whenever the drums are in
      if (full && energy >= 0.3 && BASS[s]) {
        bass(chord.root * BASS[s], t);
      }

      // Chord stabs on the offbeats
      if (
        full &&
        energy >= 0.4 &&
        (s === 2 || s === 6 || s === 10 || s === 14)
      ) {
        chord.stab.forEach((f) => pluck(f, t, 0.035, 0.14));
      }

      // Arpeggio: 8ths in the middle, 16ths at the top
      const arpOn =
        energy >= 0.75 ||
        (energy >= 0.45 && s % 2 === 0) ||
        (quiet && s % 4 === 0);
      if (arpOn) {
        pluck(chord.arp[ARP[s]], t, quiet ? 0.03 : 0.045, quiet ? 0.5 : 0.18);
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
  fadeMaster(MASTER_LEVEL, 1.2);

  let lastClimb = -1;

  return {
    setMuted(next) {
      muted = next;
      if (next) {
        // Fade out, then suspend: a suspended context's clock stops, so the
        // sequencer schedules nothing while muted instead of building notes
        // nobody hears
        fadeMaster(0, 0.25);
        window.setTimeout(() => {
          // Muted, or the story closed in the meantime (a closed context
          // can't be suspended)
          if (!muted || ctx.state === "closed") return;
          ctx.suspend().catch(() => {});
          releaseSession?.();
          releaseSession = null;
        }, 300);
      } else {
        releaseSession ??= claimPlaybackSession();
        void ctx.resume().then(() => fadeMaster(MASTER_LEVEL, 0.6));
      }
    },
    wake() {
      if (!muted && ctx.state !== "running" && ctx.state !== "closed") {
        void ctx.resume();
      }
    },
    setScene(nextEnergy, mood = "build") {
      energy = Math.max(0, Math.min(1, nextEnergy));
      quiet = mood !== "build";
      const t = ctx.currentTime;
      scene.gain.setTargetAtTime(mood === "duck" ? 0.05 : 1, t, 0.3);
      bright.frequency.setTargetAtTime(
        quiet ? 1400 : 1800 + energy * 3500,
        t,
        0.4
      );
      pad.gain.setTargetAtTime(quiet ? 0.07 : 0.035, t, 0.4);
    },
    slideChange() {
      if (muted) return;
      // a quick upward pair from the current chord
      const chord = CHORDS[chordIndex];
      const t = ctx.currentTime + 0.01;
      bell(chord.arp[1], t, 0.05, 0.5);
      bell(chord.arp[3], t + 0.07, 0.045, 0.6);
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
      bell(CLIMB[index], ctx.currentTime + 0.005, 0.04, 0.35);
    },
    land() {
      if (muted) return;
      const t = ctx.currentTime + 0.01;
      [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) =>
        bell(f, t + i * 0.02, 0.05, 1.6)
      );
      kick(t);
      lastClimb = -1;
    },
    dispose() {
      window.clearInterval(timer);
      fadeMaster(0, 0.3);
      window.setTimeout(() => {
        void ctx.close();
        releaseSession?.();
        releaseSession = null;
      }, 400);
    },
  };
}

// iPhones mute Web Audio when the ringer switch is on silent, unless the page
// asks for media playback. Safari 17+ takes that request directly
// (navigator.audioSession); older iOS switches over once an <audio> element is
// playing, so a looping silent clip does it there. Must run inside a tap.
// Returns a cleanup that hands the session back.
export function claimPlaybackSession(): () => void {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) {
    const previous = nav.audioSession.type;
    nav.audioSession.type = "playback";
    return () => {
      if (nav.audioSession) nav.audioSession.type = previous;
    };
  }
  if (!/iPad|iPhone|iPod/.test(navigator.userAgent)) return () => {};

  const url = URL.createObjectURL(silentWav());
  const el = new Audio(url);
  el.loop = true;
  el.setAttribute("playsinline", "");
  void el.play().catch(() => {});
  return () => {
    el.pause();
    el.removeAttribute("src");
    el.load();
    URL.revokeObjectURL(url);
  };
}

// Half a second of 8 kHz mono silence as a WAV file
function silentWav(): Blob {
  const rate = 8000;
  const samples = rate / 2;
  const buf = new ArrayBuffer(44 + samples);
  const v = new DataView(buf);
  const text = (at: number, str: string) =>
    [...str].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + samples, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true); // byte rate
  v.setUint16(32, 1, true); // block align
  v.setUint16(34, 8, true); // 8-bit
  text(36, "data");
  v.setUint32(40, samples, true);
  new Uint8Array(buf, 44).fill(128); // 8-bit silence is the midpoint
  return new Blob([buf], { type: "audio/wav" });
}
