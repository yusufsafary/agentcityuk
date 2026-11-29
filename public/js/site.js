// Agent City · minimal site script: footer year stamp + nav state safety.
(function () {
  var y = document.querySelectorAll('[data-year]');
  for (var i = 0; i < y.length; i++) { y[i].textContent = new Date().getFullYear(); }
})();
