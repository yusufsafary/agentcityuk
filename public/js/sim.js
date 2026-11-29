/* FlowVault Stream Lab · sim.js v3 (Agent City homepage)
   Exact concept math (unchanged from v1):
   streamed   = flowRate(per sec) x elapsed
   receiver   = streamed x 0.98
   protocol   = streamed x 0.02
   buffer     = flowRate(per sec) x 14,400  (4 hours of flow)
   remaining  = deposit - streamed
   critical when remaining < buffer; timeToCritical = (deposit - buffer) / ratePerSec
   Liquidation split at the critical moment (computed from sim state):
   shortfall  = streamed - (deposit - buffer) = buffer - remaining
   bailout    = min(buffer, shortfall)   reward = buffer - bailout
*/
(function () {
  "use strict";

  var ZH = (document.documentElement.lang || "").indexOf("zh") === 0;
  var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  /* ================= sim core ================= */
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

  var labState = null;
  window.FVSim = {
    compute: compute,
    state: function () {
      if (!labState) return null;
      return {
        running: labState.running,
        liquidated: labState.liquidated,
        elapsed: labState.elapsed,
        ratePerHour: labState.ratePerHour,
        deposit: labState.deposit,
        warp: labState.warp,
        liq: labState.liq
      };
    }
  };

  /* ================= Stream Lab ================= */
  var canvas = document.getElementById("simCanvas");
  if (canvas) {
    var ctx = canvas.getContext("2d");
    var rateSlider = document.getElementById("rateSlider");
    var rateRead = document.getElementById("rateRead");
    var depInput = document.getElementById("depInput");
    var btnStart = document.getElementById("btnStart");
    var btnPause = document.getElementById("btnPause");
    var btnReset = document.getElementById("btnReset");
    var note = document.getElementById("labNote");
    var drip = document.getElementById("dripLog");
    var flash = document.getElementById("labFlash");
    var liqPanel = document.getElementById("liqPanel");
    var presets = Array.prototype.slice.call(document.querySelectorAll(".preset"));
    var scens = Array.prototype.slice.call(document.querySelectorAll(".scen"));
    var warpBtns = Array.prototype.slice.call(document.querySelectorAll(".warp-btn"));

    var STATUS = ZH
      ? { ready: "就绪", streaming: "流动中", paused: "已暂停", liquidated: "已清算" }
      : { ready: "READY", streaming: "STREAMING", paused: "PAUSED", liquidated: "LIQUIDATED" };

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
      solvPct: document.getElementById("solvPct"),
      liqBuffer: document.getElementById("liqBuffer"),
      liqBailout: document.getElementById("liqBailout"),
      liqReward: document.getElementById("liqReward")
    };

    var state = {
      running: false,
      liquidated: false,
      liq: null,
      warp: 1,
      elapsed: 0,
      lastTs: null,
      lastDripElapsed: 0,
      ratePerHour: parseFloat(rateSlider.value),
      deposit: parseFloat(depInput.value) || 0.014,
      particles: [],
      spawnAcc: 0,
      skyAcc: 0
    };
    labState = state;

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
      el.ttc.textContent = (c.critical || state.liquidated) ? "00:00:00" : fmtClock(c.timeToCritical);
      var pct = state.deposit > 0 ? Math.max(0, (c.remaining / state.deposit) * 100) : 0;
      el.sbar.style.width = pct.toFixed(2) + "%";
      el.sbar.className = (c.critical || state.liquidated) ? "crit" : (pct < 40 ? "warn" : "");
      el.solvPct.textContent = pct.toFixed(1) + "%";
      if (state.liquidated) {
        el.status.textContent = STATUS.liquidated;
        el.status.style.color = "#FF5C38";
      } else if (c.critical) {
        el.status.textContent = STATUS.liquidated;
        el.status.style.color = "#FF5C38";
      } else {
        el.status.textContent = state.running ? STATUS.streaming : (state.elapsed > 0 ? STATUS.paused : STATUS.ready);
        el.status.style.color = state.running ? "#B6FF2E" : "";
      }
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

    function drawNode(p, label, sub, isVault, isHurt) {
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
        ctx.strokeStyle = isHurt ? "#FF5C38" : "rgba(237,239,230,.55)"; ctx.lineWidth = isHurt ? 2.4 : 1.6; ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 7); ctx.fillStyle = isHurt ? "#FF5C38" : "#B6FF2E"; ctx.fill();
      }
      ctx.fillStyle = "#EDEFE6";
      ctx.font = "700 11px 'Space Grotesk', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, p.x, p.y + 44);
      ctx.fillStyle = isHurt ? "#FF5C38" : "#9AA88F";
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
      ctx.save();
      ctx.strokeStyle = "rgba(182,255,46,.20)"; ctx.lineWidth = 1.4; ctx.setLineDash([3, 6]);
      ctx.beginPath(); ctx.moveTo(pos.payer.x + 20, pos.payer.y); ctx.lineTo(pos.vault.x - 26, pos.vault.y); ctx.stroke();
      ctx.strokeStyle = state.liquidated ? "rgba(255,92,56,.65)" : "rgba(182,255,46,.20)";
      ctx.beginPath(); ctx.moveTo(pos.vault.x + 26, pos.vault.y); ctx.lineTo(pos.recv.x - 20, pos.recv.y); ctx.stroke();
      ctx.restore();
      if (state.running && !state.liquidated) {
        var glow = ctx.createRadialGradient(pos.vault.x, pos.vault.y, 4, pos.vault.x, pos.vault.y, 74);
        glow.addColorStop(0, "rgba(182,255,46,.20)");
        glow.addColorStop(1, "rgba(182,255,46,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(pos.vault.x - 74, pos.vault.y - 74, 148, 148);
      }
      for (var i = state.particles.length - 1; i >= 0; i--) {
        var pt = state.particles[i];
        var from = pt.leg === 0 ? pos.payer : pos.vault;
        var to = pt.leg === 0 ? pos.vault : pos.recv;
        var x = from.x + (to.x - from.x) * pt.t;
        var y = from.y + (to.y - from.y) * pt.t;
        var col = pt.leg === 0 ? "#B6FF2E" : "#EDEFE6";
        var pt0 = Math.max(0, pt.t - 0.085);
        var tx = from.x + (to.x - from.x) * pt0;
        var ty = from.y + (to.y - from.y) * pt0;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y);
        ctx.strokeStyle = col; ctx.globalAlpha = 0.32; ctx.lineWidth = pt.r * 1.5; ctx.lineCap = "round"; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, pt.r, 0, 7);
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.95; ctx.fill(); ctx.globalAlpha = 1;
      }
      var recvTxt = fmt(c.receiver, 6) + " BNB";
      drawNode(pos.payer, "PAYER", "AGENT WALLET", false, false);
      drawNode(pos.vault, "FLOWVAULT", "ONE CONTRACT", true, false);
      drawNode(pos.recv, "RECEIVER", recvTxt, false, state.liquidated);
    }

    function stepParticles(dt) {
      var lr = Math.log10(Math.max(1e-5, state.ratePerHour));
      var pps = 3 + Math.max(0, (lr + 4)) * 16;
      if (state.running && !state.liquidated) {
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

    /* ---------- drip log ---------- */
    function updateDrip() {
      if (!drip) return;
      var win = state.elapsed - state.lastDripElapsed;
      if (win <= 0) return;
      var rateSec = state.ratePerHour / 3600;
      var inc = rateSec * win;
      var winTxt = win < 10 ? win.toFixed(1) : Math.round(win).toLocaleString("en-US");
      if (ZH) {
        drip.innerHTML = "最近 " + winTxt + " 模拟秒 · <b>+" + fmt(inc, 10) + "</b> BNB 已流动 · 接收方 +<b>" + fmt(inc * 0.98, 10) + "</b> · 协议 +" + fmt(inc * 0.02, 10) +
          (state.warp > 1 ? " · 每秒 +" + fmt(rateSec, 10) : "");
      } else {
        drip.innerHTML = "LAST " + winTxt + " SIM S · <b>+" + fmt(inc, 10) + "</b> BNB STREAMED · RECEIVER +<b>" + fmt(inc * 0.98, 10) + "</b> · PROTOCOL +" + fmt(inc * 0.02, 10) +
          (state.warp > 1 ? " · PER SECOND +" + fmt(rateSec, 10) : "");
      }
      state.lastDripElapsed = state.elapsed;
    }

    /* ---------- liquidation ---------- */
    function triggerLiquidation(c) {
      var shortfall = Math.max(0, c.streamed - (state.deposit - c.buffer));
      var bailout = Math.min(c.buffer, shortfall);
      var reward = c.buffer - bailout;
      state.liq = { buffer: c.buffer, bailout: bailout, reward: reward, shortfall: shortfall };
      state.liquidated = true;
      state.running = false;
      state.particles = [];
      if (liqPanel) {
        el.liqBuffer.textContent = fmt(c.buffer, 10) + " BNB";
        el.liqBailout.textContent = fmt(bailout, 10) + " BNB";
        el.liqReward.textContent = fmt(reward, 10) + " BNB";
        liqPanel.hidden = false;
      }
      if (flash && !REDUCED) {
        flash.classList.remove("go");
        void flash.offsetWidth;
        flash.classList.add("go");
      }
      note.textContent = ZH
        ? "临界点已到达。这条流现在可以被清算：任何人都可以关闭它，接收方保留已流动的全部金额。"
        : "Critical point reached. This flow is now liquidatable: anyone could close it, and the receiver keeps everything streamed so far.";
      note.className = "lab-note crit";
      btnStart.disabled = false; btnPause.disabled = true;
    }

    function loop(ts) {
      if (state.running && state.lastTs != null && !state.liquidated) {
        var dt = Math.min(0.1, (ts - state.lastTs) / 1000);
        state.elapsed += dt * state.warp;
        state.skyAcc += dt * state.warp;
        var wholeSec = Math.floor(state.skyAcc);
        if (wholeSec > 0) {
          state.skyAcc -= wholeSec;
          if (window.FVSky) window.FVSky.paidSecond(wholeSec);
        }
        stepParticles(dt);
        if (state.elapsed - state.lastDripElapsed >= 1) updateDrip();
        var c = currentCompute();
        if (c.critical) triggerLiquidation(c);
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
    function clearScen() {
      scens.forEach(function (b) { b.classList.remove("on"); });
    }
    function resetSim() {
      state.running = false; state.elapsed = 0; state.particles = []; state.skyAcc = 0;
      state.liquidated = false; state.liq = null; state.lastDripElapsed = 0;
      if (liqPanel) liqPanel.hidden = true;
      if (drip) drip.innerHTML = ZH
        ? "每秒 · +0.0000000000 BNB 已流动 · 接收方 +0.0000000000 · 协议 +0.0000000000"
        : "PER SECOND · +0.0000000000 BNB STREAMED · RECEIVER +0.0000000000 · PROTOCOL +0.0000000000";
      btnStart.disabled = false; btnPause.disabled = true; settleNote();
    }
    scens.forEach(function (b) {
      b.addEventListener("click", function () {
        state.ratePerHour = parseFloat(b.dataset.rate);
        state.deposit = parseFloat(b.dataset.dep);
        rateSlider.value = state.ratePerHour;
        depInput.value = state.deposit;
        clearScen(); b.classList.add("on");
        resetSim();
        syncRateUI();
      });
    });
    presets.forEach(function (b) {
      b.addEventListener("click", function () {
        state.ratePerHour = parseFloat(b.dataset.rate);
        rateSlider.value = state.ratePerHour;
        clearScen();
        syncRateUI();
      });
    });
    rateSlider.addEventListener("input", function () {
      state.ratePerHour = parseFloat(rateSlider.value);
      clearScen();
      syncRateUI();
    });
    warpBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        state.warp = parseFloat(b.dataset.warp);
        warpBtns.forEach(function (x) { x.classList.toggle("on", x === b); });
      });
    });
    depInput.addEventListener("change", function () {
      var v = parseFloat(depInput.value);
      if (isFinite(v) && v > 0) { state.deposit = v; clearScen(); resetSim(); }
    });
    btnStart.addEventListener("click", function () {
      var c = currentCompute();
      if (state.liquidated) { note.textContent = ZH ? "这条流已被清算。重置后可再次运行。" : "This flow has been liquidated. Reset to run it again."; note.className = "lab-note err"; return; }
      if (state.deposit <= c.buffer) {
        note.textContent = ZH
          ? "存入金额太小：该费率下需要锁定 " + fmt(c.buffer, 6) + " BNB 的缓冲（4 小时流量）。存入金额必须大于缓冲。"
          : "Deposit is too small: a flow at this rate locks a buffer of " + fmt(c.buffer, 6) + " BNB (4 hours of flow). Deposit must exceed the buffer.";
        note.className = "lab-note err";
        return;
      }
      if (c.critical) { note.textContent = ZH ? "这条流已越过临界点。重置后可再次运行。" : "This flow is already past its critical point. Reset to run it again."; note.className = "lab-note err"; return; }
      settleNote();
      state.running = true;
      btnStart.disabled = true; btnPause.disabled = false;
    });
    btnPause.addEventListener("click", function () {
      state.running = false;
      btnStart.disabled = false; btnPause.disabled = true;
    });
    btnReset.addEventListener("click", resetSim);

    resize();
    syncRateUI();
    btnPause.disabled = true;
    requestAnimationFrame(loop);
  }

  /* ================= living hero backdrop ================= */
  var heroCanvas = document.getElementById("heroCanvas");
  if (heroCanvas) {
    var hero = document.getElementById("heroFx") || heroCanvas.parentElement;
    var hctx = heroCanvas.getContext("2d");
    var HW = 0, HH = 0, HDPR = 1;
    var parts = [];
    var boost = 1, boostTarget = 1;
    var pointer = { x: -9999, y: -9999, on: false };
    var heroVisible = true, rafId = null, lastHTs = null;

    function heroResize() {
      HDPR = Math.min(2, window.devicePixelRatio || 1);
      HW = hero.clientWidth; HH = hero.clientHeight;
      heroCanvas.width = HW * HDPR; heroCanvas.height = HH * HDPR;
      hctx.setTransform(HDPR, 0, 0, HDPR, 0, 0);
      seedParts();
    }
    function baseCount() {
      if (HW < 560) return Math.max(22, Math.round(HW / 16));
      return Math.min(100, Math.round(HW / 13));
    }
    function newPart(anywhere) {
      return {
        lane: Math.floor(Math.random() * 7),
        x: anywhere ? Math.random() * HW : -6,
        sp: 11 + Math.random() * 22,
        r: 0.9 + Math.random() * 1.5,
        ph: Math.random() * 6.283,
        a: 0.10 + Math.random() * 0.30
      };
    }
    function seedParts() {
      parts = [];
      var n = baseCount();
      for (var i = 0; i < n; i++) parts.push(newPart(true));
    }
    function drawHeroFrame(ts, dt) {
      var st = window.FVSim.state();
      boostTarget = (st && st.running && !st.liquidated) ? 1 + Math.min(2.1, (st.ratePerHour / 0.001) * 0.85) : 1;
      boost += (boostTarget - boost) * 0.045;
      var want = Math.round(baseCount() * (boost > 1.15 ? 1.45 : 1));
      while (parts.length < want) parts.push(newPart(false));
      if (parts.length > want + 14) parts.splice(0, parts.length - want - 14);
      hctx.clearRect(0, 0, HW, HH);
      var t = ts / 1000;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.x += p.sp * boost * dt;
        if (p.x > HW + 8) { parts[i] = newPart(false); continue; }
        var laneY = ((p.lane + 0.5) / 7) * HH;
        var y = laneY + Math.sin(p.x * 0.016 + p.ph + t * 0.65) * 7;
        var alpha = p.a * (0.75 + 0.45 * boost - 0.45);
        if (pointer.on) {
          var dx = p.x - pointer.x, dy = y - pointer.y;
          var d2 = dx * dx + dy * dy;
          if (d2 < 10000) {
            alpha = Math.min(0.95, alpha + (1 - Math.sqrt(d2) / 100) * 0.55);
            y += (pointer.y - y) * 0.03;
          }
        }
        hctx.beginPath(); hctx.arc(p.x, y, p.r * (boost > 1.4 ? 1.25 : 1), 0, 7);
        hctx.fillStyle = "rgba(182,255,46," + alpha.toFixed(3) + ")";
        hctx.fill();
      }
    }
    function heroLoop(ts) {
      if (!heroVisible || document.hidden) { rafId = null; lastHTs = null; return; }
      var dt = lastHTs == null ? 0.016 : Math.min(0.05, (ts - lastHTs) / 1000);
      lastHTs = ts;
      drawHeroFrame(ts, dt);
      rafId = requestAnimationFrame(heroLoop);
    }
    function heroStart() {
      if (rafId == null && !REDUCED) rafId = requestAnimationFrame(heroLoop);
    }
    if (window.matchMedia && window.matchMedia("(pointer: fine)").matches) {
      hero.addEventListener("pointermove", function (e) {
        var r = hero.getBoundingClientRect();
        pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.on = true;
      });
      hero.addEventListener("pointerleave", function () { pointer.on = false; });
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        heroVisible = entries[0].isIntersecting;
        if (heroVisible) heroStart();
      }, { threshold: 0.02 }).observe(hero);
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden) heroStart(); });
    window.addEventListener("resize", heroResize);
    heroResize();
    if (REDUCED) {
      // static fallback: one calm frame, no motion
      boost = 1;
      drawHeroFrame(1200, 0);
    } else {
      heroStart();
    }
  }

  /* ================= hero skyline =================
     Procedural city silhouette along the hero bottom edge. Windows light up
     as the Stream Lab pays simulated seconds (window.FVSky.paidSecond),
     and slowly dim back when the stream is idle. */
  var skyCanvas = document.getElementById("skyCanvas");
  if (skyCanvas) {
    var sctx = skyCanvas.getContext("2d");
    var SW = 0, SH = 0, SDPR = 1;
    var buildings = [], litQueue = 0;
    var skyVisible = true, skyRaf = null, skyLastTs = null;
    var rngState = 987654321;
    function rnd() { rngState = (rngState * 1103515245 + 12345) & 0x7fffffff; return rngState / 0x7fffffff; }

    function skyBuild() {
      buildings = [];
      var x = -6;
      while (x < SW + 12) {
        var bw = 26 + rnd() * 42;
        var bh = 24 + rnd() * Math.max(18, SH - 36);
        var wins = [];
        var cols = Math.max(1, Math.floor((bw - 8) / 10));
        var rows = Math.max(1, Math.floor((bh - 9) / 12));
        for (var cx = 0; cx < cols; cx++) {
          for (var cy = 0; cy < rows; cy++) {
            var pre = rnd() < 0.16;
            wins.push({ x: x + 6 + cx * 10, y: SH - bh + 7 + cy * 12, b: pre ? 0.5 : 0, base: pre ? 0.5 : 0 });
          }
        }
        buildings.push({ x: x, w: bw, h: bh, wins: wins });
        x += bw + 3 + rnd() * 7;
      }
    }
    function skyLight(n) {
      var dark = [];
      buildings.forEach(function (bd) {
        bd.wins.forEach(function (w) { if (w.b < 0.9) dark.push(w); });
      });
      for (var i = 0; i < n && dark.length; i++) {
        var idx = Math.floor(Math.random() * dark.length);
        dark[idx].b = 1; dark[idx].base = 0;
        dark.splice(idx, 1);
      }
    }
    function skyDraw(dt) {
      if (!SW) return;
      var st = window.FVSim.state();
      var streaming = !!(st && st.running && !st.liquidated);
      if (litQueue > 0) {
        var take = Math.min(litQueue, 140);
        skyLight(take);
        litQueue -= take;
      }
      sctx.clearRect(0, 0, SW, SH);
      for (var i = 0; i < buildings.length; i++) {
        var bd = buildings[i];
        sctx.fillStyle = "#11150C";
        sctx.fillRect(bd.x, SH - bd.h, bd.w, bd.h);
        sctx.fillStyle = "rgba(182,255,46,.30)";
        sctx.fillRect(bd.x, SH - bd.h, bd.w, 1.4);
        for (var j = 0; j < bd.wins.length; j++) {
          var w = bd.wins[j];
          if (!streaming && dt > 0 && w.b > w.base) {
            w.b = Math.max(w.base, w.b - dt * 0.045);
          }
          if (w.b > 0.02) {
            sctx.fillStyle = "rgba(182,255,46," + (w.b * 0.95).toFixed(3) + ")";
            sctx.fillRect(w.x, w.y, 3.4, 5);
          }
        }
      }
      sctx.fillStyle = "rgba(182,255,46,.16)";
      sctx.fillRect(0, SH - 1, SW, 1);
    }
    function skyLoop(ts) {
      if (!skyVisible || document.hidden) { skyRaf = null; skyLastTs = null; return; }
      var dt = skyLastTs == null ? 0.016 : Math.min(0.05, (ts - skyLastTs) / 1000);
      skyLastTs = ts;
      skyDraw(dt);
      skyRaf = requestAnimationFrame(skyLoop);
    }
    function skyStart() {
      if (skyRaf == null && !REDUCED) skyRaf = requestAnimationFrame(skyLoop);
    }
    function skyResize() {
      SDPR = Math.min(2, window.devicePixelRatio || 1);
      SW = skyCanvas.clientWidth; SH = skyCanvas.clientHeight;
      skyCanvas.width = SW * SDPR; skyCanvas.height = SH * SDPR;
      sctx.setTransform(SDPR, 0, 0, SDPR, 0, 0);
      skyBuild();
      if (REDUCED) skyDraw(0);
    }
    window.FVSky = { paidSecond: function (n) { litQueue += n; } };
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        skyVisible = entries[0].isIntersecting;
        if (skyVisible) skyStart();
      }, { threshold: 0.02 }).observe(skyCanvas);
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden) skyStart(); });
    var skyResizeT = null;
    window.addEventListener("resize", function () {
      clearTimeout(skyResizeT);
      skyResizeT = setTimeout(skyResize, 180);
    });
    skyResize();
    if (!REDUCED) skyStart();
  }

  /* ================= live on-chain board ================= */
  var lvBalance = document.getElementById("lvBalance");
  if (lvBalance) {
    var LV_CONTRACT = "0xF2Fb67aF08AA06c30eC3E287b8836FD5e61048EF";
    var LV_RPCS = [
      "https://bsc-dataseed.binance.org",
      "https://bsc.publicnode.com",
      "https://bsc-dataseed1.defibit.io",
      "https://bsc-dataseed.bnbchain.org"
    ];
    var LV_FEES_SELECTOR = "0x75ae6a42"; /* protocolAccrued() */
    var lvFees = document.getElementById("lvFees");
    var lvBlock = document.getElementById("lvBlock");
    var lvUpdated = document.getElementById("lvUpdated");
    function lvRpc(method, params) {
      var calls = LV_RPCS.map(function (url) {
        var ctl = ("AbortController" in window) ? new AbortController() : null;
        var timer = ctl ? setTimeout(function () { ctl.abort(); }, 4000) : null;
        return fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params }),
          signal: ctl ? ctl.signal : undefined
        }).then(function (r) {
          if (timer) clearTimeout(timer);
          if (!r.ok) throw new Error("http " + r.status);
          return r.json();
        }).then(function (j) {
          if (!j || j.error || typeof j.result !== "string") throw new Error("rpc");
          return j.result;
        });
      });
      if (Promise.any) return Promise.any(calls);
      return new Promise(function (resolve, reject) {
        var left = calls.length, done = false;
        calls.forEach(function (p) {
          p.then(function (v) { if (!done) { done = true; resolve(v); } },
                 function () { left--; if (!left && !done) reject(new Error("all rpc failed")); });
        });
      });
    }
    function lvSettle(p) {
      return p.then(function (v) { return { status: "fulfilled", value: v }; },
                    function (e) { return { status: "rejected", reason: e }; });
    }
    function lvFmtBNB(hex) {
      var w = BigInt(hex);
      var whole = w / 1000000000000000000n;
      var frac = (w % 1000000000000000000n).toString().padStart(18, "0").slice(0, 8).replace(/0+$/, "");
      return whole.toString() + (frac ? "." + frac : "") + " BNB";
    }
    function lvSet(el, val) { if (el) el.textContent = val; }
    function lvTick() {
      Promise.all([
        lvSettle(lvRpc("eth_getBalance", [LV_CONTRACT, "latest"])),
        lvSettle(lvRpc("eth_call", [{ to: LV_CONTRACT, data: LV_FEES_SELECTOR }, "latest"])),
        lvSettle(lvRpc("eth_blockNumber", []))
      ]).then(function (rs) {
        var ok = false;
        if (rs[0].status === "fulfilled") { lvSet(lvBalance, lvFmtBNB(rs[0].value)); ok = true; } else lvSet(lvBalance, "—");
        if (rs[1].status === "fulfilled") { lvSet(lvFees, lvFmtBNB(rs[1].value)); ok = true; } else lvSet(lvFees, "—");
        if (rs[2].status === "fulfilled") { lvSet(lvBlock, Number(BigInt(rs[2].value)).toLocaleString("en-US")); ok = true; } else lvSet(lvBlock, "—");
        if (ok) {
          var d = new Date();
          var p2 = function (n) { return (n < 10 ? "0" : "") + n; };
          lvSet(lvUpdated, p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes()) + ":" + p2(d.getUTCSeconds()) + " UTC");
        } else {
          lvSet(lvUpdated, "—");
        }
      });
    }
    lvTick();
    setInterval(lvTick, 15000);
  }

  /* ================= scroll story ================= */
  var story = document.getElementById("flowStory");
  if (story) {
    var stages = story.querySelectorAll(".stage");
    var dots = story.querySelectorAll(".stage-dots span");
    var steps = story.querySelectorAll(".story-step");
    function setStage(n) {
      stages.forEach(function (s) { s.classList.toggle("on", parseInt(s.dataset.stage, 10) === n); });
      dots.forEach(function (d, i) { d.classList.toggle("on", i === n); });
    }
    if ("IntersectionObserver" in window && steps.length) {
      var sio = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) setStage(parseInt(en.target.dataset.stage, 10));
        });
      }, { rootMargin: "-42% 0px -42% 0px", threshold: 0 });
      steps.forEach(function (s) { sio.observe(s); });
    }
  }

  /* ================= split visualizer ================= */
  var svRate = document.getElementById("svRate");
  if (svRate) {
    var svDur = document.getElementById("svDur");
    var svRateVal = document.getElementById("svRateVal");
    var svDurVal = document.getElementById("svDurVal");
    var svBarRVal = document.getElementById("svBarRVal");
    var svTotal = document.getElementById("svTotal");
    var svRecv = document.getElementById("svRecv");
    var svProto = document.getElementById("svProto");
    var svPerSec = document.getElementById("svPerSec");
    function durText(sec) {
      if (sec >= 3600) {
        var h = sec / 3600;
        return (h % 1 === 0 ? h.toFixed(0) : h.toFixed(1)) + (ZH ? " 小时" : " h");
      }
      return (sec / 60).toFixed(0) + (ZH ? " 分钟" : " min");
    }
    function svUpdate() {
      var rate = parseFloat(svRate.value);
      var dur = parseFloat(svDur.value);
      var total = (rate / 3600) * dur;
      svRateVal.textContent = fmt(rate, 4) + " BNB/hr";
      svDurVal.textContent = durText(dur);
      svBarRVal.textContent = (ZH ? "接收方 98% · " : "RECEIVER 98% · ") + fmt(total * 0.98, 6) + " BNB";
      svTotal.textContent = fmt(total, 6) + " BNB";
      svRecv.textContent = fmt(total * 0.98, 6) + " BNB";
      svProto.textContent = fmt(total * 0.02, 6) + " BNB";
      svPerSec.textContent = fmt(rate / 3600, 10) + " BNB";
    }
    svRate.addEventListener("input", svUpdate);
    svDur.addEventListener("input", svUpdate);
    svUpdate();
  }

  /* ================= lump sum vs streaming ================= */
  var lvScrub = document.getElementById("lvScrub");
  if (lvScrub) {
    var lvHour = document.getElementById("lvHour");
    var lvLumpPaid = document.getElementById("lvLumpPaid");
    var lvLumpRisk = document.getElementById("lvLumpRisk");
    var lvStrPaid = document.getElementById("lvStrPaid");
    var lvStrRisk = document.getElementById("lvStrRisk");
    var lvStrPaidBar = document.getElementById("lvStrPaidBar");
    function lvUpdate() {
      var t = parseFloat(lvScrub.value);
      var paid = 0.001 * t;
      var risk = 0.024 - paid;
      var tTxt = t % 1 === 0 ? t.toFixed(0) : t.toFixed(2).replace(/0$/, "");
      lvHour.textContent = ZH ? ("第 " + tTxt + " 小时，共 24 小时") : ("Hour " + tTxt + " of 24");
      lvLumpPaid.textContent = fmt(0.024, 6) + " BNB";
      lvLumpRisk.textContent = fmt(0.024, 6) + " BNB";
      lvStrPaid.textContent = fmt(paid, 6) + " BNB";
      lvStrRisk.textContent = fmt(risk, 6) + " BNB";
      lvStrPaidBar.style.width = (t / 24 * 100).toFixed(2) + "%";
    }
    lvScrub.addEventListener("input", lvUpdate);
    lvUpdate();
  }
})();
