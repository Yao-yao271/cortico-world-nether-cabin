export function createWeatherAudio({ output, track, stop, tone }) {
  // Pink rain: sum random bands sampled one octave apart. Only allocate
  // the short loop after opt-in and a user gesture, through the existing master.
  let ambience = 'off', rain = null, rainBuffer = null;
  function ambient(preset) {
    if (ambience !== preset) {
      stop();
      ambience = preset;
    }
    if (preset !== 'rain' || rain) return;
    const bus = output();
    if (!bus) return;
    const { ctx: c, master } = bus;
    if (!rainBuffer) {
      rainBuffer = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
      const samples = rainBuffer.getChannelData(0);
      for (let period = 1; period <= 128; period *= 2) {
        let value = 0;
        for (let i = 0; i < samples.length; i++) {
          if (i % period === 0) value = (Math.random() - .5) * .25;
          samples[i] += value;
        }
      }
    }
    const g = c.createGain();
    g.gain.setValueAtTime(.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(.068, c.currentTime + .45);
    rain = c.createBufferSource();
    rain.buffer = rainBuffer;
    rain.loop = true;
    rain.connect(g);
    g.connect(master);
    track(rain, g, () => { rain = null; });
    rain.start();
  }

  return {
    ambient,
    wish() {
      if (ambience !== 'meteor') return;
      tone({ f0: 1280, dur: .85, vol: .042 });
      tone({ f0: 2940, dur: .42, vol: .012 });
    },
    dispose() { rainBuffer = null; },
  };
}
