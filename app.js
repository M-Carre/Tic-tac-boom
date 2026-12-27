(function () {
  "use strict";

  var MIN_MS = 20000;
  var MAX_MS = 90000;
  var TICK_MS = 500;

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
  var tickIsTac = false;
  var wakeLock = null;
  var audioCtx = null;
  var masterGain = null;
  var noiseBuffer = null;
  var htmlPools = { tic: [], tac: [], boom: [], tension: [] };
  var htmlCursor = { tic: 0, tac: 0, boom: 0, tension: 0 };
  var htmlReady = false;
  var htmlUnlocked = false;
  var particles = [];
  var sparksOn = false;
  var rafId = 0;
  var lastSpark = 0;

  function randomDurationMs() {
    return MIN_MS + Math.floor(Math.random() * (MAX_MS - MIN_MS + 1));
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

  function synthTension(sampleRate) {
    var duration = 2.4;
    var n = Math.floor(sampleRate * duration);
    var samples = new Float32Array(n);
    var i;
    for (i = 0; i < n; i += 1) {
      var t = i / sampleRate;
      var beat = t % 0.8;
      var lub = Math.exp(-beat * 18) * Math.sin(2 * Math.PI * 52 * t);
      var dubT = beat - 0.18;
      var dub = dubT > 0 ? Math.exp(-dubT * 22) * Math.sin(2 * Math.PI * 46 * t) * 0.72 : 0;
      var drone = Math.sin(2 * Math.PI * 41 * t) * 0.16 + Math.sin(2 * Math.PI * 61.5 * t) * 0.07;
      var air = (Math.random() * 2 - 1) * 0.025;
      var fade = 1;
      if (t < 0.04) fade = t / 0.04;
      if (t > duration - 0.04) fade = (duration - t) / 0.04;
      samples[i] = softClip((lub * 0.55 + dub * 0.5 + drone + air) * fade) * 0.42;
    }
    return samples;
  }

  function synthBoom(sampleRate) {
    var duration = 2.25;
    var n = Math.floor(sampleRate * duration);
    var samples = new Float32Array(n);
    var i;
    for (i = 0; i < n; i += 1) {
      var t = i / sampleRate;
      var crack = (Math.random() * 2 - 1) * Math.exp(-t * 55) * (t < 0.012 ? 1.8 : 0.9);
      var shock = Math.sin(2 * Math.PI * 180 * t) * Math.exp(-t * 38) * 0.7;
      var subFreq = 118 * Math.pow(22 / 118, Math.min(t / 0.95, 1));
      var sub = Math.sin(2 * Math.PI * subFreq * t) * Math.exp(-t * 1.55) * 1.15;
      var roarFreq = 78 - 46 * Math.min(t / 0.8, 1);
      var roar = Math.sin(2 * Math.PI * roarFreq * t);
      roar = softClip(roar * 2.4) * Math.exp(-t * 1.9) * 0.72;
      var blast = (Math.random() * 2 - 1) * Math.exp(-t * 2.6) * 0.95;
      var debris = (Math.random() * 2 - 1) * Math.exp(-t * 1.35) * (t > 0.04 ? 0.38 : 0.1);
      var sizzle = (Math.random() * 2 - 1) * Math.exp(-t * 1.1) * 0.22;
      var mixed = crack + shock + sub + roar + blast + debris + sizzle;
      samples[i] = softClip(mixed * 1.55);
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
    htmlPools.tension = makeAudioPool(encodeWav(synthTension(rate), rate), 1);
    htmlPools.tension[0].loop = true;
    htmlReady = true;
  }

  function applyHtmlMute() {
    var names = ["tic", "tac", "boom", "tension"];
    var n;
    var i;
    for (n = 0; n < names.length; n += 1) {
      var pool = htmlPools[names[n]];
      for (i = 0; i < pool.length; i += 1) {
        pool[i].muted = muted;
        pool[i].volume = muted ? 0 : names[n] === "tension" ? 0.46 : 1;
      }
    }
  }

  function primeHtmlAudio() {
    prepareHtmlSounds();
    if (htmlUnlocked) {
      applyHtmlMute();
      return;
    }
    var names = ["tic", "tac", "boom", "tension"];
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
                audio.volume = muted ? 0 : kind === "tension" ? 0.46 : 1;
                audio.muted = muted;
              }
            }).catch(function () {});
          }
        })(pool[i], names[n]);
      }
    }
    htmlUnlocked = true;
  }

  function startTension() {
    if (!htmlReady || muted) return;
    var audio = htmlPools.tension[0];
    if (!audio) return;
    audio._playId += 1;
    audio.loop = true;
    audio.muted = false;
    audio.volume = 0.46;
    try {
      audio.currentTime = 0;
    } catch (e) {}
    var playPromise = audio.play();
    if (playPromise && playPromise.catch) playPromise.catch(function () {});
  }

  function stopTension() {
    if (!htmlReady) return;
    var audio = htmlPools.tension[0];
    if (!audio) return;
    audio._playId += 1;
    try {
      audio.pause();
    } catch (e) {}
    try {
      audio.currentTime = 0;
    } catch (e2) {}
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
    audio.volume = name === "tension" ? 0.46 : 1;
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

  function playTick() {
    if (muted) return;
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
    sub.frequency.setValueAtTime(118, t);
    sub.frequency.exponentialRampToValueAtTime(22, t + 0.95);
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
    boomOsc.frequency.setValueAtTime(70, t);
    boomOsc.frequency.exponentialRampToValueAtTime(32, t + 0.7);
    shaper.curve = makeDistortionCurve(48);
    shaper.oversample = "2x";
    boomFilter.type = "lowpass";
    boomFilter.frequency.setValueAtTime(420, t);
    boomFilter.frequency.exponentialRampToValueAtTime(70, t + 0.9);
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
    blastFilter.frequency.setValueAtTime(3800, t);
    blastFilter.frequency.exponentialRampToValueAtTime(90, t + 1.15);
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
    crackFilter.frequency.value = 1400;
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
    rumble.frequency.setValueAtTime(48, t);
    rumble.frequency.linearRampToValueAtTime(22, t + 1.5);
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
    stopTension();
    releaseWakeLock();
  }

  function explode() {
    if (state !== "armed") return;
    state = "exploded";
    clearTimers();
    sparksOn = false;
    setBodyState("exploded");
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
    stopTension();
    playBoom();

    if (navigator.vibrate) {
      navigator.vibrate([110, 30, 160, 40, 320]);
    }
  }

  function armBomb() {
    var duration = randomDurationMs();
    state = "armed";
    explodeAt = Date.now() + duration;
    tickIsTac = false;
    sparksOn = true;
    particles = [];
    setBodyState("armed");
    startBtn.hidden = true;
    restartBtn.hidden = true;
    stopBtn.hidden = false;
    boum.hidden = true;
    hint.classList.add("is-concealed");
    tagline.textContent = "Tic… tac… tic… tac…";
    requestWakeLock();
    startTension();
    playTick();
    tickTimer = window.setInterval(function () {
      if (state === "armed") playTick();
    }, TICK_MS);
    watchTimer = window.setInterval(function () {
      if (state === "armed" && Date.now() >= explodeAt) explode();
    }, 80);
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
    if (muted) {
      stopTension();
    } else {
      unlockAudio();
      playHtml("tic");
      if (state === "armed") startTension();
    }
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
  muted = false;
  muteBtn.classList.remove("is-muted");
  muteBtn.setAttribute("aria-pressed", "false");
  resizeCanvas();
  setBodyState("idle");
  rafId = window.requestAnimationFrame(drawParticles);
})();
