// Agent City · read-only Register board.
// Renders seat counters, a seat wall band and recent seats from public RPC
// reads. Needs no wallet. With no contract address configured, every board
// stays in opens-soon state and no network call is made.
(function () {
  var cfg = window.AC_CONFIG || {};
  var ADDR = (cfg.registerAddress || "").toLowerCase();
  var RPCS = cfg.rpcUrls || [];
  var MAX = 2222;
  var WALL_N = 144;
  var SEL_TOTAL = "0x927416c0";   // totalRegistered()
  var SEL_PAUSED = "0x5c975abb";  // paused()
  var TOPIC_REG = "0x6f3bf3fa84e4763a43b3d23f9d79be242d6d5c834941ff4c1111b67469e1150c"; // Registered(address,uint256)
  var state = { live: false, total: 0, paused: false, recent: [] };

  function fmt(n) { return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function pad4(n) { var s = String(n); while (s.length < 4) s = "0" + s; return s; }

  function rpc(method, params) {
    var tries = RPCS.map(function (url) {
      return new Promise(function (resolve, reject) {
        var ctl = new AbortController();
        var t = setTimeout(function () { ctl.abort(); reject(new Error("timeout")); }, 6000);
        fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params }),
          signal: ctl.signal
        }).then(function (r) { return r.json(); }).then(function (j) {
          clearTimeout(t);
          if (j && j.result !== undefined) resolve(j.result); else reject(new Error("bad result"));
        }).catch(function (e) { clearTimeout(t); reject(e); });
      });
    });
    return Promise.any(tries);
  }

  function call(data) { return rpc("eth_call", [{ to: ADDR, data: data }, "latest"]); }

  function fetchRecent() {
    return rpc("eth_blockNumber", []).then(function (bn) {
      var latest = parseInt(bn, 16);
      var found = [];
      var chunk = 9000;
      var end = latest;
      function step(n) {
        if (found.length >= 8 || n <= 0) return Promise.resolve(found);
        var from = Math.max(0, end - chunk + 1);
        return rpc("eth_getLogs", [{
          address: ADDR, topics: [TOPIC_REG],
          fromBlock: "0x" + from.toString(16), toBlock: "0x" + end.toString(16)
        }]).then(function (logs) {
          logs = logs || [];
          for (var i = logs.length - 1; i >= 0 && found.length < 8; i--) {
            var lg = logs[i];
            found.push({
              wallet: "0x" + lg.topics[1].slice(26),
              seat: parseInt(lg.data, 16)
            });
          }
          end = from - 1;
          return step(n - 1);
        }).catch(function () { return found; });
      }
      return step(5);
    }).catch(function () { return []; });
  }

  function renderWall() {
    var wall = document.getElementById("seatwall");
    if (!wall || wall.childNodes.length) return;
    var html = "";
    for (var i = 1; i <= WALL_N; i++) {
      var filled = state.live && i <= state.total;
      html += '<button type="button" class="plate' + (filled ? " filled" : "") + '" data-seat="' + i +
        '" aria-label="Seat Nº ' + pad4(i) + (filled ? ", claimed" : ", awaiting name") + '">Nº ' + pad4(i) + "</button>";
    }
    wall.innerHTML = html;
    initTip(wall);
  }

  // ---- Seat tooltip: one engraved card, follows plates, no layout shift ---
  var tip = null, tipPlate = null;
  function initTip(wall) {
    var box = wall.closest(".wallbox") || wall.parentElement;
    if (!box || tip) return;
    tip = document.createElement("div");
    tip.className = "sealtip";
    tip.setAttribute("aria-hidden", "true");
    box.appendChild(tip);
    function place(plate) {
      var br = box.getBoundingClientRect();
      var pr = plate.getBoundingClientRect();
      var cx = pr.left - br.left + pr.width / 2;
      var half = tip.offsetWidth / 2;
      cx = Math.max(half + 2, Math.min(br.width - half - 2, cx));
      var top = pr.top - br.top - tip.offsetHeight - 8;
      if (top < 0) top = pr.bottom - br.top + 8;
      tip.style.left = cx + "px";
      tip.style.top = top + "px";
    }
    function show(plate) {
      var seat = parseInt(plate.getAttribute("data-seat"), 10);
      if (!seat) return;
      tipPlate = plate;
      var filled = plate.classList.contains("filled");
      tip.innerHTML = '<span class="tt1">SEAT Nº ' + pad4(seat) + "</span>" +
        '<span class="tt2">STATUS · ' + (filled ? "CLAIMED ON-CHAIN" : "AWAITING NAME") + "</span>" +
        '<span class="tt3">CLASS · REVEALED AT REVEAL</span>';
      tip.classList.add("show");
      place(plate);
    }
    function hide() { tipPlate = null; if (tip) tip.classList.remove("show"); }
    wall.addEventListener("pointerover", function (e) {
      var p = e.target.closest ? e.target.closest(".plate") : null;
      if (p) show(p);
    });
    wall.addEventListener("click", function (e) {
      var p = e.target.closest ? e.target.closest(".plate") : null;
      if (p) show(p);
    });
    wall.addEventListener("focusin", function (e) {
      var p = e.target.closest ? e.target.closest(".plate") : null;
      if (p) show(p);
    });
    box.addEventListener("pointerleave", hide);
    wall.addEventListener("focusout", function (e) {
      if (!wall.contains(e.relatedTarget)) hide();
    });
    var scrollTick = false;
    window.addEventListener("scroll", function () {
      if (!tipPlate || scrollTick) return;
      scrollTick = true;
      window.requestAnimationFrame(function () {
        scrollTick = false;
        if (!tipPlate) return;
        var pr = tipPlate.getBoundingClientRect();
        if (pr.bottom < 0 || pr.top > window.innerHeight) hide();
        else place(tipPlate);
      });
    }, { passive: true });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
  }

  function applyState() {
    var claimed = document.querySelectorAll("[data-seats-claimed]");
    for (var i = 0; i < claimed.length; i++) claimed[i].textContent = fmt(state.total);
    var open = document.querySelectorAll("[data-seats-open]");
    for (var j = 0; j < open.length; j++) open[j].textContent = fmt(MAX - state.total);
    var status = document.querySelectorAll("[data-reg-status]");
    for (var k = 0; k < status.length; k++) {
      status[k].textContent = !state.live ? "OPENS SOON" : (state.paused ? "PAUSED" : "LIVE · OPEN");
    }
    var note = document.querySelector("[data-wall-note]");
    if (note) note.textContent = state.live ? fmt(state.total) + " SEATS CLAIMED ON-CHAIN" : "FOUNDING SEATS AWAIT NAMES";
    var wall = document.getElementById("seatwall");
    if (wall) {
      renderWall();
      var plates = wall.childNodes;
      for (var p = 0; p < plates.length; p++) {
        var seat = parseInt(plates[p].getAttribute("data-seat"), 10);
        var isFilled = state.live && seat <= state.total;
        if (isFilled) plates[p].classList.add("filled");
        else plates[p].classList.remove("filled");
        plates[p].setAttribute("aria-label", "Seat Nº " + pad4(seat) + (isFilled ? ", claimed" : ", awaiting name"));
      }
    }
    var recentBox = document.querySelector("[data-recent]");
    if (recentBox && state.live && state.recent.length) {
      var rows = "";
      for (var r = 0; r < state.recent.length; r++) {
        var it = state.recent[r];
        rows += '<div class="rrow"><span>SEAT Nº ' + pad4(it.seat) + '</span><span class="raddr">' +
          it.wallet.slice(0, 6) + "…" + it.wallet.slice(-4) + "</span></div>";
      }
      recentBox.innerHTML = rows;
    }
  }

  function refresh() {
    if (!ADDR) { state.live = false; applyState(); return; }
    Promise.all([call(SEL_TOTAL), call(SEL_PAUSED)]).then(function (res) {
      state.live = true;
      state.total = parseInt(res[0], 16);
      state.paused = parseInt(res[1], 16) !== 0;
      return fetchRecent();
    }).then(function (recent) {
      state.recent = recent || [];
      applyState();
    }).catch(function () { applyState(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", refresh);
  else refresh();
  if (ADDR) setInterval(refresh, 45000);
  window.ACBoard = { refresh: refresh, state: state };
})();
