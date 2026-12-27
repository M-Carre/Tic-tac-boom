(function () {
  "use strict";

  var MIN_MS = 20000;
  var MAX_MS = 90000;
  var TICK_MS = 560;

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
    for (i = 0; i < 90; i += 1) {
      var a = Math.random() * Math.PI * 2;
      var sp = 2.4 + Math.random() * 9;
      particles.push({
        kind: "fire",
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        decay: 0.012 + Math.random() * 0.02,
        size: 4 + Math.random() * 10,
        hue: 12 + Math.random() * 36
      });
    }
    for (i = 0; i < 36; i += 1) {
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
    for (i = 0; i < 3; i += 1) {
      particles.push({
        kind: "wave",
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        life: 1,
        decay: 0.018 + i * 0.004,
        size: 12 + i * 10,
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
        ctx.fillStyle = "hsl(" + p.hue + ", 100%, 62%)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "fire") {
        p.vx *= 0.98;
        p.vy = p.vy * 0.98 + 0.06;
        p.x += p.vx;
        p.y += p.vy;
        ctx.globalAlpha = Math.max(p.life, 0);
        ctx.fillStyle = "hsl(" + p.hue + ", 100%, " + (48 + p.life * 20) + "%)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + p.life), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "smoke") {
        p.x += p.vx;
        p.y += p.vy;
        p.size += 0.35;
        ctx.globalAlpha = Math.max(p.life * 0.28, 0);
        ctx.fillStyle = "#d8cfc6";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "wave") {
        p.size += 9;
        ctx.globalAlpha = Math.max(p.life * 0.55, 0);
        ctx.strokeStyle = "#ffe7a8";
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

  function unlockAudio() {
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

  function playTick() {
    if (!audioCtx || muted || !noiseBuffer) return;
    var t = audioCtx.currentTime;
    var isTac = tickIsTac;
    tickIsTac = !tickIsTac;

    var osc = audioCtx.createOscillator();
    var oscGain = audioCtx.createGain();
    var filter = audioCtx.createBiquadFilter();
    osc.type = "square";
    osc.frequency.setValueAtTime(isTac ? 740 : 1180, t);
    filter.type = "bandpass";
    filter.frequency.value = isTac ? 820 : 1300;
    filter.Q.value = 4;
    oscGain.gain.setValueAtTime(0.0001, t);
    oscGain.gain.exponentialRampToValueAtTime(0.16, t + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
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
    clickGain.gain.setValueAtTime(0.22, t);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    click.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(masterGain);
    click.start(t);
    click.stop(t + 0.04);
  }

  function playBoom() {
    if (!audioCtx || muted || !noiseBuffer) return;
    var t = audioCtx.currentTime;

    var sub = audioCtx.createOscillator();
    var subGain = audioCtx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(92, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.85);
    subGain.gain.setValueAtTime(0.0001, t);
    subGain.gain.exponentialRampToValueAtTime(0.95, t + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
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
    boomGain.gain.exponentialRampToValueAtTime(0.42, t + 0.015);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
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
    blastGain.gain.exponentialRampToValueAtTime(0.85, t + 0.012);
    blastGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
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
    crackGain.gain.setValueAtTime(0.7, t);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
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
    playBoom();

    if (navigator.vibrate) {
      navigator.vibrate([70, 40, 110, 40, 220]);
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
    playTick();
    tickTimer = window.setInterval(function () {
      if (state === "armed") playTick();
    }, TICK_MS);
    watchTimer = window.setInterval(function () {
      if (state === "armed" && Date.now() >= explodeAt) explode();
    }, 80);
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

  startBtn.addEventListener("click", startFromGesture);
  restartBtn.addEventListener("click", startFromGesture);
  stopBtn.addEventListener("click", stopRound);

  muteBtn.addEventListener("click", function () {
    muted = !muted;
    muteBtn.classList.toggle("is-muted", muted);
    muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
    muteBtn.setAttribute("aria-label", muted ? "Activer le son" : "Couper le son");
    if (masterGain) masterGain.gain.value = muted ? 0 : 1;
  });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && state === "armed") {
      requestWakeLock();
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
      if (Date.now() >= explodeAt) explode();
    }
  });

  window.addEventListener("resize", resizeCanvas);

  resizeCanvas();
  setBodyState("idle");
  rafId = window.requestAnimationFrame(drawParticles);
})();
