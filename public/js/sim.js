/* FlowVault Stream Lab · sim.js v1
   Exact concept math:
   streamed   = flowRate(per sec) x elapsed
   receiver   = streamed x 0.98
   protocol   = streamed x 0.02
   buffer     = flowRate(per sec) x 14,400  (4 hours of flow)
   remaining  = deposit - streamed
   critical when remaining < buffer; timeToCritical = (deposit - buffer) / ratePerSec
*/
(function () {
  "use strict";

  function compute(ratePerHour, deposit, elapsedSec) {
    var rateSec = ratePerHour / 3600;
    var streamed = rateSec * elapsedSec;
    var buffer = rateSec * 14400;
    var remaining = deposit - streamed;
    var ttc = rateSec > 0 ? Math.max(0, (deposit - buffer) / rateSec - elapsedSec) : Infinity;
    return {
      ratePerSec: rateSec,
      streamed: streamed,
      receiver: streamed * 0.98,
      protocol: streamed * 0.02,
      buffer: buffer,
      remaining: remaining,
      timeToCritical: ttc,
      critical: remaining < buffer - 1e-15
    };
  }
  window.FVSim = { compute: compute };

  var canvas = document.getElementById("simCanvas");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");

  var rateSlider = document.getElementById("rateSlider");
  var rateRead = document.getElementById("rateRead");
  var depInput = document.getElementById("depInput");
  var btnStart = document.getElementById("btnStart");
  var btnPause = document.getElementById("btnPause");
  var btnReset = document.getElementById("btnReset");
  var note = document.getElementById("labNote");
  var presets = Array.prototype.slice.call(document.querySelectorAll(".preset"));

  var el = {
    elapsed: document.getElementById("cElapsed"),
    streamed: document.getElementById("cStreamed"),
    receiver: document.getElementById("cReceiver"),
    protocol: document.getElementById("cProtocol"),
    buffer: document.getElementById("cBuffer"),
    remaining: document.getElementById("cRemaining"),
    ttc: document.getElementById("cTtc"),
    status: document.getElementById("cStatus"),
    sbar: document.getElementById("sbarFill"),
    solvPct: document.getElementById("solvPct")
  };

  var state = {
    running: false,
    elapsed: 0,          // simulated seconds accumulated
    lastTs: null,
    ratePerHour: parseFloat(rateSlider.value),
    deposit: parseFloat(depInput.value) || 0.014,
    particles: [],
    spawnAcc: 0
  };

  function fmt(n, dp) {
    return n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
  }
  function fmtClock(sec) {
    if (!isFinite(sec)) return "––:––:––";
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    function p(x) { return (x < 10 ? "0" : "") + x; }
    return p(h) + ":" + p(m) + ":" + p(s);
  }

  function currentCompute() {
    return compute(state.ratePerHour, state.deposit, state.elapsed);
  }

  function render() {
    var c = currentCompute();
    el.elapsed.textContent = fmtClock(state.elapsed);
    el.streamed.innerHTML = fmt(c.streamed, 10) + " <small>BNB</small>";
    el.receiver.innerHTML = fmt(c.receiver, 10) + " <small>BNB</small>";
    el.protocol.innerHTML = fmt(c.protocol, 10) + " <small>BNB</small>";
    el.buffer.innerHTML = fmt(c.buffer, 6) + " <small>BNB</small>";
    el.remaining.innerHTML = fmt(Math.max(0, c.remaining), 10) + " <small>BNB</small>";
    el.ttc.textContent = c.critical ? "00:00:00" : fmtClock(c.timeToCritical);
    var pct = state.deposit > 0 ? Math.max(0, (c.remaining / state.deposit) * 100) : 0;
    el.sbar.style.width = pct.toFixed(2) + "%";
    el.sbar.className = c.critical ? "crit" : (pct < 40 ? "warn" : "");
    el.solvPct.textContent = pct.toFixed(1) + "%";
    el.status.textContent = c.critical ? "CRITICAL" : (state.running ? "STREAMING" : (state.elapsed > 0 ? "PAUSED" : "READY"));
    el.status.style.color = c.critical ? "#FF5C38" : (state.running ? "#B6FF2E" : "");
    draw(c);
  }

  /* ---------- canvas scene ---------- */
  var W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener("resize", resize);

  function nodePos() {
    var midY = H * 0.44;
    return {
      payer: { x: W * 0.13, y: midY },
      vault: { x: W * 0.50, y: midY },
      recv: { x: W * 0.87, y: midY }
    };
  }

  function drawNode(p, label, sub, isVault) {
    ctx.save();
    if (isVault) {
      var s = 46;
      ctx.strokeStyle = "#B6FF2E"; ctx.lineWidth = 2.4;
      ctx.fillStyle = "rgba(182,255,46,.08)";
      roundRect(p.x - s / 2, p.y - s / 2, s, s, 12); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - 15, p.y + 5);
      ctx.bezierCurveTo(p.x - 6, p.y + 5, p.x - 5, p.y - 7, p.x + 3, p.y - 7);
      ctx.lineTo(p.x + 12, p.y - 7);
      ctx.strokeStyle = "#B6FF2E"; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.stroke();
      ctx.beginPath(); ctx.arc(p.x + 16.5, p.y - 7, 2.4, 0, 7); ctx.fillStyle = "#B6FF2E"; ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, 7);
      ctx.fillStyle = "rgba(237,239,230,.05)"; ctx.fill();
      ctx.strokeStyle = "rgba(237,239,230,.55)"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 7); ctx.fillStyle = "#B6FF2E"; ctx.fill();
    }
    ctx.fillStyle = "#EDEFE6";
    ctx.font = "700 11px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, p.x, p.y + 44);
    ctx.fillStyle = "#9AA88F";
    ctx.font = "10px 'Space Mono', monospace";
    ctx.fillText(sub, p.x, p.y + 60);
    ctx.restore();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw(c) {
    if (!W) resize();
    ctx.clearRect(0, 0, W, H);
    var pos = nodePos();
    // rails
    ctx.save();
    ctx.strokeStyle = "rgba(182,255,46,.20)"; ctx.lineWidth = 1.4; ctx.setLineDash([3, 6]);
    ctx.beginPath(); ctx.moveTo(pos.payer.x + 20, pos.payer.y); ctx.lineTo(pos.vault.x - 26, pos.vault.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pos.vault.x + 26, pos.vault.y); ctx.lineTo(pos.recv.x - 20, pos.recv.y); ctx.stroke();
    ctx.restore();
    // particles
    for (var i = state.particles.length - 1; i >= 0; i--) {
      var pt = state.particles[i];
      var from = pt.leg === 0 ? pos.payer : pos.vault;
      var to = pt.leg === 0 ? pos.vault : pos.recv;
      var x = from.x + (to.x - from.x) * pt.t;
      var y = from.y + (to.y - from.y) * pt.t;
      ctx.beginPath(); ctx.arc(x, y, pt.r, 0, 7);
      ctx.fillStyle = pt.leg === 0 ? "#B6FF2E" : "#EDEFE6";
      ctx.globalAlpha = 0.95; ctx.fill(); ctx.globalAlpha = 1;
    }
    var recvTxt = fmt(c.receiver, 6) + " BNB";
    drawNode(pos.payer, "PAYER", "AGENT WALLET", false);
    drawNode(pos.vault, "FLOWVAULT", "ONE CONTRACT", true);
    drawNode(pos.recv, "RECEIVER", recvTxt, false);
  }

  function stepParticles(dt) {
    // spawn density proportional to rate (log scale across preset range)
    var lr = Math.log10(Math.max(1e-5, state.ratePerHour)); // -5 .. -1
    var pps = 3 + Math.max(0, (lr + 4)) * 16;               // 0.0001/hr -> ~3/s, 0.01/hr -> ~35/s
    if (state.running) {
      state.spawnAcc += pps * dt;
      while (state.spawnAcc >= 1) {
        state.spawnAcc -= 1;
        state.particles.push({ leg: Math.random() < 0.55 ? 0 : 1, t: 0, r: 1.4 + Math.random() * 1.6 });
      }
    }
    for (var i = state.particles.length - 1; i >= 0; i--) {
      var pt = state.particles[i];
      pt.t += dt * 0.55;
      if (pt.t >= 1) {
        if (pt.leg === 0) { pt.leg = 1; pt.t = 0; }
        else state.particles.splice(i, 1);
      }
    }
  }

  function loop(ts) {
    if (state.running && state.lastTs != null) {
      var dt = Math.min(0.1, (ts - state.lastTs) / 1000);
      state.elapsed += dt;
      stepParticles(dt);
      var c = currentCompute();
      if (c.critical) {
        state.running = false;
        note.textContent = "Critical point reached. This flow is now liquidatable: anyone could close it, the receiver keeps everything streamed so far, and the locked buffer would go to the liquidator.";
        note.className = "lab-note crit";
        btnStart.disabled = false; btnPause.disabled = true;
      }
    } else {
      stepParticles(0);
    }
    state.lastTs = ts;
    render();
    requestAnimationFrame(loop);
  }

  /* ---------- controls ---------- */
  function syncRateUI() {
    rateRead.innerHTML = "Rate: <b>" + fmt(state.ratePerHour, 4) + " BNB / hour</b> · " +
      (state.ratePerHour / 3600).toExponential(3) + " BNB / sec · buffer " + fmt(state.ratePerHour * 4, 6) + " BNB";
    presets.forEach(function (b) {
      b.classList.toggle("on", Math.abs(parseFloat(b.dataset.rate) - state.ratePerHour) < 1e-12);
    });
  }
  function settleNote() {
    note.textContent = "";
    note.className = "lab-note";
  }
  presets.forEach(function (b) {
    b.addEventListener("click", function () {
      state.ratePerHour = parseFloat(b.dataset.rate);
      rateSlider.value = state.ratePerHour;
      syncRateUI();
    });
  });
  rateSlider.addEventListener("input", function () {
    state.ratePerHour = parseFloat(rateSlider.value);
    syncRateUI();
  });
  depInput.addEventListener("change", function () {
    var v = parseFloat(depInput.value);
    if (isFinite(v) && v > 0) { state.deposit = v; state.elapsed = 0; state.running = false; btnStart.disabled = false; btnPause.disabled = true; settleNote(); }
  });
  btnStart.addEventListener("click", function () {
    var c = currentCompute();
    if (state.deposit <= c.buffer) {
      note.textContent = "Deposit is too small: a flow at this rate locks a buffer of " + fmt(c.buffer, 6) + " BNB (4 hours of flow). Deposit must exceed the buffer.";
      note.className = "lab-note err";
      return;
    }
    if (c.critical) { note.textContent = "This flow is already past its critical point. Reset to run it again."; note.className = "lab-note err"; return; }
    settleNote();
    state.running = true;
    btnStart.disabled = true; btnPause.disabled = false;
  });
  btnPause.addEventListener("click", function () {
    state.running = false;
    btnStart.disabled = false; btnPause.disabled = true;
  });
  btnReset.addEventListener("click", function () {
    state.running = false; state.elapsed = 0; state.particles = [];
    btnStart.disabled = false; btnPause.disabled = true; settleNote();
  });

  resize();
  syncRateUI();
  btnPause.disabled = true;
  requestAnimationFrame(loop);
})();
