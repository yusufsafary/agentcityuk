// Agent City · site motion system.
// Reveal animations, gold-rule draw-ins, Grand Hall parallax, plate lightbox.
// Transform and opacity only. Honors prefers-reduced-motion throughout.
(function () {
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Footer year stamp.
  var y = document.querySelectorAll("[data-year]");
  for (var i = 0; i < y.length; i++) { y[i].textContent = new Date().getFullYear(); }

  // ---- Back-to-top seal --------------------------------------------------
  var totop = document.createElement("button");
  totop.className = "totop";
  totop.type = "button";
  totop.setAttribute("aria-label", "Back to top");
  var timg = document.createElement("img");
  timg.src = "/img/logo.svg";
  timg.alt = "";
  timg.width = 29;
  timg.height = 29;
  totop.appendChild(timg);
  document.body.appendChild(totop);
  var onScrollTop = function () {
    if (window.scrollY > 640) totop.classList.add("show");
    else totop.classList.remove("show");
  };
  window.addEventListener("scroll", onScrollTop, { passive: true });
  onScrollTop();
  totop.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  });

  // ---- FAQ accordion: opening one answer closes others -------------------
  var acc = document.querySelectorAll(".qa details.q");
  acc.forEach(function (dt) {
    dt.addEventListener("toggle", function () {
      if (!dt.open) return;
      acc.forEach(function (o) { if (o !== dt) o.open = false; });
    });
  });

  // ---- Reveal + rule draw-in -------------------------------------------
  var revealSel = ".thead, .phase, .tl-phase, .cell, .gitem, .q, .note, .ledger, .plateimg, .wallbox, .desk, .reg, .hall, .prose h2, .prose p, .prose ul, .wp-cover, .toc, .mnote, .pull, .doc, .signoff, .lost-in, .gate, .parade";
  var targets = document.querySelectorAll(revealSel);
  var rules = document.querySelectorAll(".rule");
  if (reduced || !("IntersectionObserver" in window)) {
    // Everything simply visible; no classes needed.
  } else {
    targets.forEach(function (el, idx) {
      el.classList.add("rv");
      el.style.transitionDelay = (idx % 3) * 70 + "ms";
    });
    rules.forEach(function (el) { el.classList.add("rvl"); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -4% 0px" });
    targets.forEach(function (el) { io.observe(el); });
    rules.forEach(function (el) { io.observe(el); });
  }

  // ---- Grand Hall parallax ----------------------------------------------
  var media = document.querySelector("[data-plx]");
  var hall = media ? media.closest(".hall-in") : null;
  if (media && hall && !reduced) {
    var ticking = false;
    function update() {
      ticking = false;
      var r = hall.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      var progress = Math.min(1, Math.max(0, -r.top / (r.height || 1)));
      media.style.transform = "translateY(" + (progress * 54).toFixed(1) + "px)";
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    update();
  }

  // ---- Plate lightbox -----------------------------------------------------
  var lb = null;
  function closeLb() {
    if (!lb) return;
    document.body.removeChild(lb);
    lb = null;
    document.body.style.overflow = "";
    document.removeEventListener("keydown", onKey);
  }
  function onKey(e) { if (e.key === "Escape") closeLb(); }
  function openLb(src, capText) {
    closeLb();
    lb = document.createElement("div");
    lb.className = "lb";
    lb.setAttribute("role", "dialog");
    lb.setAttribute("aria-label", "Plate view");
    var img = document.createElement("img");
    img.src = src;
    img.alt = "";
    var cap = document.createElement("div");
    cap.className = "cap";
    cap.textContent = capText || "";
    var x = document.createElement("button");
    x.className = "x";
    x.type = "button";
    x.setAttribute("aria-label", "Close");
    x.textContent = "×";
    lb.appendChild(img);
    lb.appendChild(cap);
    lb.appendChild(x);
    lb.addEventListener("click", function (e) { if (e.target !== img) closeLb(); });
    document.body.appendChild(lb);
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
  }
  function capTextOf(el) {
    if (!el) return "";
    var parts = [];
    el.childNodes.forEach(function (n) {
      var t = (n.textContent || "").replace(/\s+/g, " ").trim();
      if (t) parts.push(t);
    });
    return parts.length ? parts.join(" · ") : el.textContent.replace(/\s+/g, " ").trim();
  }
  var clickables = document.querySelectorAll("[data-lb]");
  clickables.forEach(function (el) {
    el.addEventListener("click", function () {
      var img = el.tagName === "IMG" ? el : el.querySelector("img");
      if (!img) return;
      var capEl = el.querySelector(".cap") || (el.closest("figure") && el.closest("figure").querySelector(".cap"));
      openLb(img.getAttribute("src"), capEl ? capTextOf(capEl) : img.getAttribute("alt"));
    });
  });

  // ---- Parade of Citizens: pause offscreen and while touched -------------
  var parade = document.getElementById("parade");
  if (parade && !reduced && "IntersectionObserver" in window) {
    var pio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        parade.classList.toggle("off", !en.isIntersecting);
      });
    }, { threshold: 0.02 });
    pio.observe(parade);
    var holdTimer = null;
    parade.addEventListener("pointerdown", function () {
      parade.classList.add("hold");
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    });
    var releaseHold = function () {
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = setTimeout(function () { parade.classList.remove("hold"); }, 2400);
    };
    parade.addEventListener("pointerup", releaseHold);
    parade.addEventListener("pointercancel", releaseHold);
  }

  // ---- Ken Burns: run only while a chapter plate is on screen ------------
  var bleeds = document.querySelectorAll(".bleed");
  if (bleeds.length && !reduced && "IntersectionObserver" in window) {
    bleeds.forEach(function (f) { f.classList.add("kb-pause"); });
    var bio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        en.target.classList.toggle("kb-pause", !en.isIntersecting);
      });
    }, { threshold: 0.02 });
    bleeds.forEach(function (f) { bio.observe(f); });
  }

  // ---- Grand Hall gold dust ------------------------------------------------
  var dust = document.querySelector(".hall-dust");
  var hallIn = dust ? dust.closest(".hall-in") : null;
  if (dust && hallIn && !reduced) {
    var ctx2 = dust.getContext("2d");
    if (ctx2) {
      var W = 0, H = 0, parts = [], running = false, rafId = null, visible = false;
      function sizeDust() {
        var r = hallIn.getBoundingClientRect();
        var dpr = Math.min(2, window.devicePixelRatio || 1);
        W = Math.max(1, Math.round(r.width));
        H = Math.max(1, Math.round(r.height));
        dust.width = Math.round(W * dpr);
        dust.height = Math.round(H * dpr);
        ctx2.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      function seedDust() {
        parts = [];
        var n = Math.round(Math.min(42, Math.max(18, W / 14)));
        for (var i = 0; i < n; i++) {
          parts.push({
            x: Math.random() * W, y: Math.random() * H,
            r: 0.6 + Math.random() * 1.3,
            vy: 0.08 + Math.random() * 0.22,
            ph: Math.random() * Math.PI * 2,
            sw: 0.15 + Math.random() * 0.4,
            a: 0.25 + Math.random() * 0.5
          });
        }
      }
      function tickDust() {
        if (!running) { rafId = null; return; }
        ctx2.clearRect(0, 0, W, H);
        var t = Date.now() / 1000;
        for (var i = 0; i < parts.length; i++) {
          var p = parts[i];
          p.y -= p.vy;
          if (p.y < -3) { p.y = H + 3; p.x = Math.random() * W; }
          var x = p.x + Math.sin(t * 0.6 + p.ph) * 9 * p.sw;
          var tw = 0.55 + 0.45 * Math.sin(t * 1.4 + p.ph * 2.1);
          ctx2.beginPath();
          ctx2.arc(x, p.y, p.r, 0, Math.PI * 2);
          ctx2.fillStyle = "rgba(216,182,74," + (p.a * tw).toFixed(3) + ")";
          ctx2.fill();
        }
        rafId = window.requestAnimationFrame(tickDust);
      }
      function syncDust() {
        var should = visible && !document.hidden;
        if (should && !running) { running = true; if (!rafId) rafId = window.requestAnimationFrame(tickDust); }
        else if (!should) { running = false; }
      }
      sizeDust();
      seedDust();
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (en) { visible = en.isIntersecting; syncDust(); });
        }, { threshold: 0.02 }).observe(hallIn);
      } else { visible = true; syncDust(); }
      document.addEventListener("visibilitychange", syncDust);
      var rzTimer = null;
      window.addEventListener("resize", function () {
        if (rzTimer) clearTimeout(rzTimer);
        rzTimer = setTimeout(function () { sizeDust(); seedDust(); }, 220);
      }, { passive: true });
    }
  }
})();
