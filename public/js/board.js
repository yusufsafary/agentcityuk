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
      html += '<span class="plate' + (filled ? " filled" : "") + '" data-seat="' + i + '">Nº ' + pad4(i) + "</span>";
    }
    wall.innerHTML = html;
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
        if (state.live && seat <= state.total) plates[p].classList.add("filled");
        else plates[p].classList.remove("filled");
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
