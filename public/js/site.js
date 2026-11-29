/* FlowVault · site.js v1 */
(function () {
  "use strict";
  // mobile nav
  var burger = document.querySelector(".burger");
  var nav = document.querySelector("nav.main");
  if (burger && nav) {
    burger.addEventListener("click", function () { nav.classList.toggle("open"); });
    nav.addEventListener("click", function (e) { if (e.target.tagName === "A") nav.classList.remove("open"); });
  }
  // reveal on scroll
  var els = document.querySelectorAll(".rv");
  if ("IntersectionObserver" in window && els.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.08 });
    els.forEach(function (e) { io.observe(e); });
  } else {
    els.forEach(function (e) { e.classList.add("in"); });
  }
  // ticker demo counter: one demo stream at 0.001 BNB/hour, ticking per second
  var tickEls = document.querySelectorAll(".tick-amt");
  if (tickEls.length) {
    var rate = 0.001 / 3600, t0 = Date.now();
    setInterval(function () {
      var v = rate * ((Date.now() - t0) / 1000);
      var s = v.toLocaleString("en-US", { minimumFractionDigits: 10, maximumFractionDigits: 10 });
      tickEls.forEach(function (e) { e.textContent = s; });
    }, 250);
  }
})();
