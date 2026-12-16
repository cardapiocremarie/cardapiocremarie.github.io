/* Entrada animada: aparece ao abrir o app (uma vez por sessão).
   Fica no <head> para decidir antes da tela ser desenhada. */
(function () {
  var d = document.documentElement;
  try {
    var reduzir = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduzir || sessionStorage.getItem("cremarie.intro")) { d.className += " sem-intro"; return; }
    sessionStorage.setItem("cremarie.intro", "1");
  } catch (e) { /* sem sessionStorage: mostra a entrada mesmo assim */ }
  d.className += " com-intro";
})();
