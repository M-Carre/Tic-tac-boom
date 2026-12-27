(function () {
  "use strict";

  var MIN_MS = 20000;
  var MAX_MS = 90000;
  var CLASSIC_TICK_MS = 500;
  var CHRONO_TICK_MS = 1000;
  var MODE_KEY = "ticTacBoumSoundMode";

  var startBtn = document.getElementById("startBtn");
  var restartBtn = document.getElementById("restartBtn");
  var stopBtn = document.getElementById("stopBtn");
  var muteBtn = document.getElementById("muteBtn");
  var hint = document.getElementById("hint");
  var tagline = document.getElementById("tagline");
  var boum = document.getElementById("boum");
  var flash = document.getElementById("flash");
  var canvas = document.getElementById("fx");
  var bomb = document.getElementById("bomb");
  var ctx = canvas.getContext("2d");

  var state = "idle";
  var muted = false;
  var explodeAt = 0;
  var tickTimer = 0;
  var watchTimer = 0;
  var tickAnchor = 0;
  var tickCount = 0;
  var tickIsTac = false;
  var tickMs = CLASSIC_TICK_MS;
  var soundMode = "classic";
  var fakeouts = [];
  var holdingBreath = false;
  var wakeLock = null;
  var audioCtx = null;
  var masterGain = null;
  var noiseBuffer = null;
  var htmlPools = { tic: [], tac: [], boom: [], chrono: [] };
  var htmlCursor = { tic: 0, tac: 0, boom: 0, chrono: 0 };
  var htmlReady = false;
  var htmlUnlocked = false;
  var particles = [];
  var sparksOn = false;
  var rafId = 0;
  var lastSpark = 0;

  function randomDurationMs() {
    var span = MAX_MS - MIN_MS + 1;
    if (window.crypto && window.crypto.getRandomValues) {
      var buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return MIN_MS + (buf[0] % span);
    }
    return MIN_MS + Math.floor(Math.random() * span);
  }

  function setBodyState(name) {
    document.body.classList.remove("is-idle", "is-armed", "is-exploded");
    document.body.classList.add("is-" + name);
  }

  function resizeCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + "px";
    canvas.style.height = window.innerHeight + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function fuseTip() {
    var flame = document.getElementById("flame");
    var rect = flame.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height * 0.35
    };
  }

  function bombCenter() {
    var rect = bomb.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height * 0.58
    };
  }

  function spawnSpark(x, y) {
    var angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
    var speed = 0.6 + Math.random() * 1.8;
    particles.push({
      kind: "spark",
      x: x,
      y: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.4,
      life: 1,
      decay: 0.03 + Math.random() * 0.04,
      size: 1.2 + Math.random() * 2.2,
      hue: 28 + Math.random() * 22
    });
  }

  function spawnExplosion(cx, cy) {
    var i;
    for (i = 0; i < 140; i += 1) {
      var a = Math.random() * Math.PI * 2;
      var sp = 3.2 + Math.random() * 13;
      particles.push({
        kind: "fire",
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        decay: 0.012 + Math.random() * 0.02,
        size: 5 + Math.random() * 13,
        hue: 8 + Math.random() * 34
      });
    }
    for (i = 0; i < 48; i += 1) {
      var da = Math.random() * Math.PI * 2;
      var dsp = 4 + Math.random() * 11;
      particles.push({
        kind: "fire",
        x: cx,
        y: cy,
        vx: Math.cos(da) * dsp,
        vy: Math.sin(da) * dsp,
        life: 1,
        decay: 0.02 + Math.random() * 0.03,
        size: 2 + Math.random() * 4,
        hue: 18 + Math.random() * 20
      });
    }
    for (i = 0; i < 52; i += 1) {
      var sa = Math.random() * Math.PI * 2;
      var ssp = 0.6 + Math.random() * 2.4;
      particles.push({
        kind: "smoke",
        x: cx,
        y: cy,
        vx: Math.cos(sa) * ssp,
        vy: Math.sin(sa) * ssp - 0.6,
        life: 1,
        decay: 0.006 + Math.random() * 0.008,
        size: 16 + Math.random() * 22,
        hue: 0
      });
    }
    for (i = 0; i < 5; i += 1) {
      particles.push({
        kind: "wave",
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        life: 1,
        decay: 0.014 + i * 0.003,
        size: 10 + i * 12,
        hue: 0
      });
    }
  }

  function drawParticles(now) {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    if (sparksOn && now - lastSpark > 40) {
      var tip = fuseTip();
      spawnSpark(tip.x, tip.y);
      if (Math.random() > 0.45) spawnSpark(tip.x, tip.y);
      lastSpark = now;
    }

    var next = [];
    var i;
    for (i = 0; i < particles.length; i += 1) {
      var p = particles[i];
      p.life -= p.decay;
      if (p.life <= 0) continue;

      if (p.kind === "spark") {
        p.vy += 0.04;
        p.x += p.vx;
        p.y += p.vy;
        ctx.globalAlpha = Math.max(p.life, 0);
        ctx.fillStyle = "hsl(" + p.hue + ", 100%, 46%)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "fire") {
        p.vx *= 0.98;
        p.vy = p.vy * 0.98 + 0.06;
        p.x += p.vx;
        p.y += p.vy;
        ctx.globalAlpha = Math.max(p.life, 0);
        ctx.fillStyle = "hsl(" + p.hue + ", 100%, " + (38 + p.life * 16) + "%)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + p.life), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "smoke") {
        p.x += p.vx;
        p.y += p.vy;
        p.size += 0.35;
        ctx.globalAlpha = Math.max(p.life * 0.38, 0);
        ctx.fillStyle = "#6f675f";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "wave") {
        p.size += 9;
        ctx.globalAlpha = Math.max(p.life * 0.55, 0);
        ctx.strokeStyle = "#e85d04";
        ctx.lineWidth = 4 * p.life;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      }

      next.push(p);
    }

    ctx.globalAlpha = 1;
    particles = next;
    rafId = window.requestAnimationFrame(drawParticles);
  }

  function setPlaybackSession() {
    if ("audioSession" in navigator) {
      try {
        navigator.audioSession.type = "playback";
      } catch (e) {}
    }
  }

  function encodeWav(samples, sampleRate) {
    var n = samples.length;
    var buffer = new ArrayBuffer(44 + n * 2);
    var view = new DataView(buffer);
    var i;
    function writeStr(offset, text) {
      var c;
      for (c = 0; c < text.length; c += 1) {
        view.setUint8(offset + c, text.charCodeAt(c));
      }
    }
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + n * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, n * 2, true);
    for (i = 0; i < n; i += 1) {
      var s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buffer], { type: "audio/wav" });
  }

  function softClip(x) {
    return Math.tanh(x);
  }

  function synthTick(isTac, sampleRate) {
    var duration = 0.052;
    var n = Math.floor(sampleRate * duration);
    var samples = new Float32Array(n);
    var freq = isTac ? 690 : 1380;
    var i;
    var peak = 0.0001;
    for (i = 0; i < n; i += 1) {
      var t = i / sampleRate;
      var env = Math.exp(-t * 92);
      var metal =
        Math.sin(2 * Math.PI * freq * t) * 0.55 +
        Math.sin(2 * Math.PI * freq * 2.73 * t) * 0.28 +
        Math.sin(2 * Math.PI * freq * 5.11 * t) * 0.16;
      var square = Math.sin(2 * Math.PI * freq * t) >= 0 ? 0.22 : -0.22;
      var click = (Math.random() * 2 - 1) * Math.exp(-t * 210);
      samples[i] = (metal + square + click * 0.72) * env;
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    for (i = 0; i < n; i += 1) {
      samples[i] = softClip((samples[i] / peak) * 1.55) * 0.995;
    }
    return samples;
  }

  function synthChrono(sampleRate) {
    var duration = 0.26;
    var n = Math.floor(sampleRate * duration);
    var samples = new Float32Array(n);
    var i;
    var peak = 0.0001;
    for (i = 0; i < n; i += 1) {
      var t = i / sampleRate;
      var beep = 0;
      if (t < 0.07) {
        var e1 = Math.exp(-t * 28);
        beep += Math.sin(2 * Math.PI * 1760 * t) * e1 * 0.72;
        beep += (Math.sin(2 * Math.PI * 1760 * t) >= 0 ? 0.18 : -0.18) * e1;
      } else if (t >= 0.1 && t < 0.18) {
        var t2 = t - 0.1;
        var e2 = Math.exp(-t2 * 30);
        beep += Math.sin(2 * Math.PI * 1480 * t2) * e2 * 0.78;
        beep += (Math.sin(2 * Math.PI * 1480 * t2) >= 0 ? 0.16 : -0.16) * e2;
      }
      var metal = Math.sin(2 * Math.PI * 3120 * t) * Math.exp(-t * 40) * 0.08;
      samples[i] = beep + metal;
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    for (i = 0; i < n; i += 1) {
      samples[i] = softClip((samples[i] / peak) * 1.4) * 0.96;
    }
    return samples;
  }

  function synthBoom(sampleRate) {
    var duration = 2.45;
    var n = Math.floor(sampleRate * duration);
    var samples = new Float32Array(n);
    var lp = 0;
    var i;
    for (i = 0; i < n; i += 1) {
      var t = i / sampleRate;
      var subFreq = 72 * Math.pow(42 / 72, Math.min(t / 1.05, 1));
      var sub = Math.sin(2 * Math.PI * subFreq * t) * Math.exp(-t * 1.25) * 1.25;
      var bass = Math.sin(2 * Math.PI * 96 * t) * Math.exp(-t * 1.7) * 0.72;
      var warm = Math.sin(2 * Math.PI * 138 * t) * Math.exp(-t * 2.1) * 0.48;
      var chest = Math.sin(2 * Math.PI * 54 * t) * Math.exp(-t * 1.45) * 0.9;
      var thump = Math.sin(2 * Math.PI * 68 * t) * Math.exp(-t * 16) * 0.85;
      var raw = Math.random() * 2 - 1;
      lp += 0.08 * (raw - lp);
      var roar = softClip(lp * 3.2) * Math.exp(-t * 1.55) * 0.95;
      var rumble = Math.sin(2 * Math.PI * (48 - 10 * Math.min(t / 1.6, 1)) * t) * Math.exp(-t * 1.15) * 0.55;
      var mixed = sub + bass + warm + chest + thump + roar + rumble;
      samples[i] = softClip(mixed * 1.35);
    }
    return samples;
  }

  function makeAudioPool(blob, count) {
    var url = URL.createObjectURL(blob);
    var pool = [];
    var i;
    for (i = 0; i < count; i += 1) {
      var audio = new Audio(url);
      audio.preload = "auto";
      audio.playsInline = true;
      audio.setAttribute("playsinline", "true");
      audio.setAttribute("webkit-playsinline", "true");
      audio.volume = 1;
      audio.muted = false;
      audio._playId = 0;
      pool.push(audio);
    }
    return pool;
  }

  function prepareHtmlSounds() {
    if (htmlReady) return;
    var rate = 22050;
    htmlPools.tic = makeAudioPool(encodeWav(synthTick(false, rate), rate), 3);
    htmlPools.tac = makeAudioPool(encodeWav(synthTick(true, rate), rate), 3);
    htmlPools.boom = makeAudioPool(encodeWav(synthBoom(rate), rate), 2);
    htmlPools.chrono = makeAudioPool(encodeWav(synthChrono(rate), rate), 3);
    htmlReady = true;
  }

  function applyHtmlMute() {
    var names = ["tic", "tac", "boom", "chrono"];
    var n;
    var i;
    for (n = 0; n < names.length; n += 1) {
      var pool = htmlPools[names[n]];
      for (i = 0; i < pool.length; i += 1) {
        pool[i].muted = muted;
        pool[i].volume = muted ? 0 : 1;
      }
    }
  }

  function primeHtmlAudio() {
    prepareHtmlSounds();
    if (htmlUnlocked) {
      applyHtmlMute();
      return;
    }
    var names = ["tic", "tac", "boom", "chrono"];
    var n;
    var i;
    for (n = 0; n < names.length; n += 1) {
      var pool = htmlPools[names[n]];
      for (i = 0; i < pool.length; i += 1) {
        (function (audio, kind) {
          var id = audio._playId + 1;
          audio._playId = id;
          audio.muted = false;
          audio.volume = 0;
          var playPromise = audio.play();
          if (playPromise && playPromise.then) {
            playPromise.then(function () {
              if (audio._playId === id) {
                audio.pause();
                try {
                  audio.currentTime = 0;
                } catch (e) {}
                audio.volume = muted ? 0 : 1;
                audio.muted = muted;
              }
            }).catch(function () {});
          }
        })(pool[i], names[n]);
      }
    }
    htmlUnlocked = true;
  }

  function playHtml(name) {
    if (!htmlReady || muted) return null;
    var pool = htmlPools[name];
    if (!pool.length) return null;
    var audio = pool[htmlCursor[name] % pool.length];
    htmlCursor[name] += 1;
    audio._playId += 1;
    try {
      audio.pause();
    } catch (e) {}
    try {
      audio.currentTime = 0;
    } catch (e2) {}
    audio.muted = false;
    audio.volume = 1;
    var playPromise = audio.play();
    return playPromise || true;
  }

  function unlockWebAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    if (!audioCtx) {
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = muted ? 0 : 1;
      masterGain.connect(audioCtx.destination);
    }

    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    var silent = audioCtx.createBuffer(1, 1, audioCtx.sampleRate || 22050);
    var src = audioCtx.createBufferSource();
    src.buffer = silent;
    src.connect(masterGain);
    src.start(0);

    if (!noiseBuffer) {
      noiseBuffer = makeNoiseBuffer(1.6);
    }
  }

  function unlockAudio() {
    setPlaybackSession();
    unlockWebAudio();
    primeHtmlAudio();
  }

  function makeNoiseBuffer(seconds) {
    var length = Math.floor(audioCtx.sampleRate * seconds);
    var buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    var i;
    for (i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function makeDistortionCurve(amount) {
    var n = 256;
    var curve = new Float32Array(n);
    var i;
    for (i = 0; i < n; i += 1) {
      var x = (i * 2) / n - 1;
      curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  function playWebTick(isTac) {
    if (!audioCtx || muted || !noiseBuffer) return;
    var t = audioCtx.currentTime;

    var osc = audioCtx.createOscillator();
    var oscGain = audioCtx.createGain();
    var filter = audioCtx.createBiquadFilter();
    osc.type = "square";
    osc.frequency.setValueAtTime(isTac ? 690 : 1380, t);
    filter.type = "bandpass";
    filter.frequency.value = isTac ? 980 : 1680;
    filter.Q.value = 6;
    oscGain.gain.setValueAtTime(0.0001, t);
    oscGain.gain.exponentialRampToValueAtTime(0.34, t + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(filter);
    filter.connect(oscGain);
    oscGain.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.06);

    var click = audioCtx.createBufferSource();
    var clickFilter = audioCtx.createBiquadFilter();
    var clickGain = audioCtx.createGain();
    click.buffer = noiseBuffer;
    clickFilter.type = "highpass";
    clickFilter.frequency.value = isTac ? 1800 : 2600;
    clickGain.gain.setValueAtTime(0.42, t);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
    click.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(masterGain);
    click.start(t);
    click.stop(t + 0.04);
  }

  function playChronoBeep() {
    if (muted) return;
    var htmlPlay = playHtml("chrono");
    if (htmlPlay && htmlPlay.then) {
      htmlPlay.catch(function () {
        playWebChrono();
      });
    } else if (!htmlPlay) {
      playWebChrono();
    }
  }

  function playWebChrono() {
    if (!audioCtx || muted) return;
    var t = audioCtx.currentTime;
    function beep(start, freq) {
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.07);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(start);
      osc.stop(start + 0.08);
    }
    beep(t, 1760);
    beep(t + 0.1, 1480);
  }

  function playTick() {
    if (muted) return;
    if (soundMode === "chrono") {
      playChronoBeep();
      return;
    }
    var isTac = tickIsTac;
    tickIsTac = !tickIsTac;
    var htmlPlay = playHtml(isTac ? "tac" : "tic");
    if (htmlPlay && htmlPlay.then) {
      htmlPlay.catch(function () {
        playWebTick(isTac);
      });
    } else if (!htmlPlay) {
      playWebTick(isTac);
    }
  }

  function playWebBoom() {
    if (!audioCtx || muted || !noiseBuffer) return;
    var t = audioCtx.currentTime;

    var sub = audioCtx.createOscillator();
    var subGain = audioCtx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(78, t);
    sub.frequency.exponentialRampToValueAtTime(42, t + 1.05);
    subGain.gain.setValueAtTime(0.0001, t);
    subGain.gain.exponentialRampToValueAtTime(1, t + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
    sub.connect(subGain);
    subGain.connect(masterGain);
    sub.start(t);
    sub.stop(t + 1.4);

    var boomOsc = audioCtx.createOscillator();
    var shaper = audioCtx.createWaveShaper();
    var boomFilter = audioCtx.createBiquadFilter();
    var boomGain = audioCtx.createGain();
    boomOsc.type = "sawtooth";
    boomOsc.frequency.setValueAtTime(96, t);
    boomOsc.frequency.exponentialRampToValueAtTime(48, t + 0.85);
    shaper.curve = makeDistortionCurve(48);
    shaper.oversample = "2x";
    boomFilter.type = "lowpass";
    boomFilter.frequency.setValueAtTime(220, t);
    boomFilter.frequency.exponentialRampToValueAtTime(60, t + 1.05);
    boomGain.gain.setValueAtTime(0.0001, t);
    boomGain.gain.exponentialRampToValueAtTime(0.62, t + 0.01);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
    boomOsc.connect(shaper);
    shaper.connect(boomFilter);
    boomFilter.connect(boomGain);
    boomGain.connect(masterGain);
    boomOsc.start(t);
    boomOsc.stop(t + 1.15);

    var blast = audioCtx.createBufferSource();
    var blastFilter = audioCtx.createBiquadFilter();
    var blastGain = audioCtx.createGain();
    blast.buffer = noiseBuffer;
    blastFilter.type = "lowpass";
    blastFilter.frequency.setValueAtTime(680, t);
    blastFilter.frequency.exponentialRampToValueAtTime(70, t + 1.35);
    blastGain.gain.setValueAtTime(0.0001, t);
    blastGain.gain.exponentialRampToValueAtTime(1, t + 0.008);
    blastGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);
    blast.connect(blastFilter);
    blastFilter.connect(blastGain);
    blastGain.connect(masterGain);
    blast.start(t);
    blast.stop(t + 1.3);

    var crack = audioCtx.createBufferSource();
    var crackFilter = audioCtx.createBiquadFilter();
    var crackGain = audioCtx.createGain();
    crack.buffer = noiseBuffer;
    crackFilter.type = "bandpass";
    crackFilter.frequency.value = 280;
    crackFilter.Q.value = 0.7;
    crackGain.gain.setValueAtTime(1, t);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    crack.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(masterGain);
    crack.start(t);
    crack.stop(t + 0.2);

    var rumble = audioCtx.createOscillator();
    var rumbleGain = audioCtx.createGain();
    rumble.type = "triangle";
    rumble.frequency.setValueAtTime(58, t);
    rumble.frequency.linearRampToValueAtTime(36, t + 1.7);
    rumbleGain.gain.setValueAtTime(0.0001, t + 0.04);
    rumbleGain.gain.exponentialRampToValueAtTime(0.28, t + 0.12);
    rumbleGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    rumble.connect(rumbleGain);
    rumbleGain.connect(masterGain);
    rumble.start(t);
    rumble.stop(t + 1.75);
  }

  function playBoom() {
    if (muted) return;
    var htmlPlay = playHtml("boom");
    if (htmlPlay && htmlPlay.then) {
      htmlPlay.catch(function () {
        playWebBoom();
      });
    } else if (!htmlPlay) {
      playWebBoom();
    }
  }

  function requestWakeLock() {
    if (!navigator.wakeLock || !navigator.wakeLock.request) return;
    navigator.wakeLock.request("screen").then(function (lock) {
      wakeLock = lock;
    }).catch(function () {
      wakeLock = null;
    });
  }

  function releaseWakeLock() {
    if (!wakeLock) return;
    wakeLock.release().catch(function () {});
    wakeLock = null;
  }

  function clearTimers() {
    if (tickTimer) {
      window.clearInterval(tickTimer);
      tickTimer = 0;
    }
    if (watchTimer) {
      window.clearInterval(watchTimer);
      watchTimer = 0;
    }
  }

  function randomUnit() {
    if (window.crypto && window.crypto.getRandomValues) {
      var buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
  }

  function scheduleFakeouts(duration) {
    var pauses = [];
    var count = 1 + Math.floor(randomUnit() * 3);
    var guardStart = 2500;
    var guardEnd = 1800;
    var minGap = 2200;
    var i;
    var attempts = 0;
    if (duration < 12000) count = 1;
    while (pauses.length < count && attempts < 40) {
      attempts += 1;
      var pauseLen = 1000 + Math.floor(randomUnit() * 1001);
      var latestStart = duration - guardEnd - pauseLen;
      if (latestStart <= guardStart) break;
      var start = guardStart + Math.floor(randomUnit() * (latestStart - guardStart + 1));
      var end = start + pauseLen;
      var overlaps = false;
      for (i = 0; i < pauses.length; i += 1) {
        if (!(end + minGap < pauses[i].start || start > pauses[i].end + minGap)) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) pauses.push({ start: start, end: end });
    }
    pauses.sort(function (a, b) {
      return a.start - b.start;
    });
    return pauses;
  }

  function inFakeout(elapsed) {
    var i;
    for (i = 0; i < fakeouts.length; i += 1) {
      if (elapsed >= fakeouts[i].start && elapsed < fakeouts[i].end) return true;
    }
    return false;
  }

  function setHolding(on) {
    holdingBreath = on;
    document.body.classList.toggle("is-holding", on);
  }

  function pumpTicks() {
    if (state !== "armed") return;
    if (Date.now() >= explodeAt) {
      explode();
      return;
    }
    var elapsed = Date.now() - (explodeAt - currentDuration);
    var paused = inFakeout(elapsed);
    setHolding(paused);
    var now = performance.now();
    var due = tickAnchor + tickCount * tickMs;
    if (now >= due) {
      if (!paused) playTick();
      tickCount += 1;
      while (tickAnchor + tickCount * tickMs < now - tickMs) {
        tickCount += 1;
      }
    }
  }

  function showIdle(message) {
    state = "idle";
    sparksOn = false;
    setBodyState("idle");
    startBtn.hidden = false;
    restartBtn.hidden = true;
    stopBtn.hidden = true;
    boum.hidden = true;
    boum.classList.remove("is-on");
    flash.classList.remove("is-on");
    tagline.textContent = message || "Passez le téléphone. La mèche brûle…";
    hint.classList.remove("is-concealed");
    hideAftermath();
    setHolding(false);
    setModeLocked(false);
    releaseWakeLock();
  }

  function hideAftermath() {
    var aftermath = document.getElementById("aftermath");
    aftermath.hidden = true;
    aftermath.classList.remove("is-on");
  }

  function showAftermath() {
    var aftermath = document.getElementById("aftermath");
    aftermath.hidden = false;
    aftermath.classList.remove("is-on");
    void aftermath.offsetWidth;
    aftermath.classList.add("is-on");
  }

  function explode() {
    if (state !== "armed") return;
    state = "exploded";
    clearTimers();
    sparksOn = false;
    setBodyState("exploded");
    setHolding(false);
    setModeLocked(false);
    stopBtn.hidden = true;
    startBtn.hidden = true;
    restartBtn.hidden = false;
    hint.classList.add("is-concealed");
    tagline.textContent = "La bombe a explosé !";
    boum.hidden = false;
    boum.classList.remove("is-on");
    void boum.offsetWidth;
    boum.classList.add("is-on");
    flash.classList.remove("is-on");
    void flash.offsetWidth;
    flash.classList.add("is-on");

    var center = bombCenter();
    spawnExplosion(center.x, center.y);
    showAftermath();
    playBoom();

    if (navigator.vibrate) {
      navigator.vibrate([110, 30, 160, 40, 320]);
    }
  }

  var currentDuration = 0;

  function armBomb() {
    var duration = randomDurationMs();
    currentDuration = duration;
    state = "armed";
    explodeAt = Date.now() + duration;
    fakeouts = scheduleFakeouts(duration);
    tickIsTac = false;
    tickMs = soundMode === "chrono" ? CHRONO_TICK_MS : CLASSIC_TICK_MS;
    sparksOn = true;
    particles = [];
    setBodyState("armed");
    setHolding(false);
    setModeLocked(true);
    startBtn.hidden = true;
    restartBtn.hidden = true;
    stopBtn.hidden = false;
    boum.hidden = true;
    hideAftermath();
    hint.classList.add("is-concealed");
    tagline.textContent = soundMode === "chrono" ? "Bip… bip… bip…" : "Tic… tac… tic… tac…";
    requestWakeLock();
    playTick();
    tickAnchor = performance.now();
    tickCount = 1;
    tickTimer = window.setInterval(pumpTicks, 20);
    watchTimer = window.setInterval(function () {
      if (state === "armed" && Date.now() >= explodeAt) explode();
    }, 50);
  }

  function unlockFromGesture() {
    unlockAudio();
  }

  function startFromGesture() {
    unlockAudio();
    if (state === "armed") return;
    armBomb();
  }

  function stopRound() {
    if (state !== "armed") return;
    clearTimers();
    particles = [];
    showIdle("Manche arrêtée. Prêts pour une autre ?");
  }

  startBtn.addEventListener("touchstart", unlockFromGesture, { passive: true });
  restartBtn.addEventListener("touchstart", unlockFromGesture, { passive: true });
  startBtn.addEventListener("pointerdown", unlockFromGesture);
  restartBtn.addEventListener("pointerdown", unlockFromGesture);
  startBtn.addEventListener("click", startFromGesture);
  restartBtn.addEventListener("click", startFromGesture);
  stopBtn.addEventListener("click", stopRound);

  muteBtn.addEventListener("click", function () {
    muted = !muted;
    muteBtn.classList.toggle("is-muted", muted);
    muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
    muteBtn.setAttribute("aria-label", muted ? "Activer le son" : "Couper le son");
    if (masterGain) masterGain.gain.value = muted ? 0 : 1;
    applyHtmlMute();
    if (!muted) {
      unlockAudio();
      playHtml(soundMode === "chrono" ? "chrono" : "tic");
    }
  });

  function setModeLocked(locked) {
    var buttons = document.querySelectorAll(".mode-btn");
    var i;
    for (i = 0; i < buttons.length; i += 1) {
      buttons[i].disabled = locked;
    }
  }

  function applySoundMode(mode, preview) {
    soundMode = mode === "chrono" ? "chrono" : "classic";
    tickMs = soundMode === "chrono" ? CHRONO_TICK_MS : CLASSIC_TICK_MS;
    try {
      window.localStorage.setItem(MODE_KEY, soundMode);
    } catch (e) {}
    var buttons = document.querySelectorAll(".mode-btn");
    var i;
    for (i = 0; i < buttons.length; i += 1) {
      var active = buttons[i].getAttribute("data-mode") === soundMode;
      buttons[i].classList.toggle("is-active", active);
      buttons[i].setAttribute("aria-pressed", active ? "true" : "false");
    }
    if (preview && state !== "armed") {
      unlockAudio();
      if (!muted) playHtml(soundMode === "chrono" ? "chrono" : "tic");
    }
  }

  document.getElementById("soundMode").addEventListener("click", function (event) {
    var btn = event.target.closest(".mode-btn");
    if (!btn || state === "armed") return;
    applySoundMode(btn.getAttribute("data-mode"), true);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      setPlaybackSession();
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
      if (state === "armed") {
        requestWakeLock();
        if (Date.now() >= explodeAt) explode();
      }
    }
  });

  window.addEventListener("resize", resizeCanvas);

  setPlaybackSession();
  prepareHtmlSounds();
  try {
    applySoundMode(window.localStorage.getItem(MODE_KEY) || "classic", false);
  } catch (e) {
    applySoundMode("classic", false);
  }
  muted = false;
  muteBtn.classList.remove("is-muted");
  muteBtn.setAttribute("aria-pressed", "false");
  resizeCanvas();
  setBodyState("idle");
  rafId = window.requestAnimationFrame(drawParticles);
})();
