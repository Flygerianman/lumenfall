// Synthesized sound only: every effect and the music loop are built from oscillators and
// filtered noise in WebAudio, so the game ships no audio files and makes no network request.
// Nothing here creates an AudioContext until unlock() is called from a user gesture, so a
// headless screenshot run stays silent and never throws.

const MUSIC_BASS = [55, 43.65, 65.41, 49]; // A1, F1, C2, G1: one bar each, A minor.
const MUSIC_ARP = [220, 261.63, 329.63, 440, 329.63, 261.63]; // A3 C4 E4 A4, back down.

export function createAudio() {
  let context = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = null;
  let bar = 0;
  let step = 0;

  function ensure() {
    if (context !== null) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      musicGain = context.createGain();
      musicGain.gain.value = 0.11;
      musicGain.connect(master);
    } catch {
      context = null;
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, when = 0) {
    if (context === null || muted) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    if (context === null || muted) return;
    const t0 = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  function musicTick() {
    if (context === null || muted) return;
    const bass = MUSIC_BASS[bar % MUSIC_BASS.length];
    tone(bass, 0.9, 'sine', 0.5, undefined, 0);
    tone(bass * 2, 0.4, 'triangle', 0.12, undefined, 0);
    const arp = MUSIC_ARP[step % MUSIC_ARP.length];
    tone(arp, 0.22, 'sine', 0.16, undefined, 0);
    tone(arp * 2, 0.14, 'sine', 0.05, undefined, 0.25);
    step += 1;
    if (step % 2 === 0) bar += 1;
  }

  return {
    /** Call from a key or pointer gesture: creates the context and starts the music. */
    unlock() {
      if (!ensure()) return;
      if (context.state === 'suspended') context.resume().catch(() => {});
      if (musicTimer === null) {
        musicTimer = window.setInterval(musicTick, 500);
        musicTick();
      }
    },
    setMuted(value) {
      muted = value;
      if (master !== null) master.gain.value = value ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      tone(720 + Math.random() * 120, 0.07, 'square', 0.06, 320);
    },
    hit() {
      noise(0.08, 0.14, 2600);
    },
    explode() {
      noise(0.35, 0.3, 900);
      tone(160, 0.3, 'sawtooth', 0.12, 40);
    },
    pickup() {
      tone(880, 0.09, 'sine', 0.12, 1320);
    },
    dash() {
      noise(0.18, 0.16, 1800);
    },
    hurt() {
      tone(220, 0.25, 'sawtooth', 0.2, 70);
      noise(0.2, 0.2, 700);
    },
    waveClear() {
      tone(523.25, 0.14, 'triangle', 0.16);
      tone(659.25, 0.14, 'triangle', 0.16, undefined, 0.12);
      tone(783.99, 0.28, 'triangle', 0.18, undefined, 0.24);
    },
    upgrade() {
      tone(1046.5, 0.12, 'sine', 0.14, 1568);
    },
    gameOver() {
      tone(392, 0.3, 'triangle', 0.18, 370);
      tone(311.13, 0.3, 'triangle', 0.18, 293.66, 0.28);
      tone(233.08, 0.6, 'triangle', 0.2, 220, 0.56);
    },
    victory() {
      tone(523.25, 0.16, 'triangle', 0.16);
      tone(659.25, 0.16, 'triangle', 0.16, undefined, 0.14);
      tone(783.99, 0.16, 'triangle', 0.16, undefined, 0.28);
      tone(1046.5, 0.5, 'triangle', 0.2, undefined, 0.42);
    },
    click() {
      tone(660, 0.05, 'sine', 0.1, 880);
    },
  };
}
