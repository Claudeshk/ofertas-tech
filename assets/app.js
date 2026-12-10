(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ROOT = document.documentElement.getAttribute("data-root") || "";
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var fmt = function (n) { return "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
  var norm = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };

  /* toast */
  var toastEl;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("on");
    clearTimeout(toastEl._t); toastEl._t = setTimeout(function () { toastEl.classList.remove("on"); }, 2000);
  }

  /* relative time */
  function ago(ts) {
    var s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
    if (s < 90) return "hace un momento";
    if (s < 3600) return "hace " + Math.round(s / 60) + " min";
    if (s < 86400) return "hace " + Math.round(s / 3600) + " h";
    if (s < 86400 * 30) { var d = Math.round(s / 86400); return "hace " + d + (d === 1 ? " día" : " días"); }
    return null;
  }
  function times(root) {
    $$("time[data-ts]", root).forEach(function (t) { var a = ago(t.getAttribute("data-ts")); if (a) t.textContent = a; });
  }
  times();

  /* saved */
  var saved = function () { return store.get("ot-saved", []); };
  function paintSaved(root) {
    var s = saved();
    $$("[data-save]", root).forEach(function (b) {
      var on = s.indexOf(b.getAttribute("data-save")) > -1;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.setAttribute("aria-label", on ? "Quitar de guardados" : "Guardar oferta");
    });
  }
  paintSaved();
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-save]");
    if (b) {
      var id = b.getAttribute("data-save"), s = saved(), i = s.indexOf(id);
      if (i > -1) { s.splice(i, 1); toast("Quitada de guardados"); } else { s.push(id); toast("Oferta guardada en este navegador"); }
      store.set("ot-saved", s); paintSaved();
      if (document.body.getAttribute("data-page") === "guardados") renderSaved();
      return;
    }
    var sh = e.target.closest("[data-share]");
    if (sh) {
      var url = sh.getAttribute("data-share"), title = sh.getAttribute("data-title") || document.title;
      if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () {}); }
      else if (navigator.clipboard) { navigator.clipboard.writeText(url).then(function () { toast("Enlace copiado"); }); }
      else { toast(url); }
    }
  });

  /* feed: tabs, chips, view */
  var feed = $("#feed");
  if (feed) {
    var posts = $$(".post", feed);
    var state = { sort: "recent", cat: "all" };
    var sorters = {
      recent: function (a, b) { return b.dataset.ts.localeCompare(a.dataset.ts); },
      discount: function (a, b) { return (+b.dataset.disc) - (+a.dataset.disc); },
      price: function (a, b) { return (+a.dataset.price) - (+b.dataset.price); }
    };
    var empty = $("#empty");
    function apply() {
      var shown = 0;
      posts.sort(sorters[state.sort]).forEach(function (p) {
        feed.appendChild(p);
        var ok = state.cat === "all" || p.dataset.cat === state.cat;
        p.hidden = !ok; if (ok) shown++;
      });
      if (empty) empty.hidden = shown > 0;
    }
    $$("[data-sort]").forEach(function (t) {
      t.addEventListener("click", function () {
        state.sort = t.getAttribute("data-sort");
        $$("[data-sort]").forEach(function (x) { x.setAttribute("aria-selected", x === t ? "true" : "false"); });
        apply();
      });
    });
    $$("[data-cat]").forEach(function (c) {
      if (c.tagName !== "BUTTON") return;
      c.addEventListener("click", function () {
        state.cat = c.getAttribute("data-cat");
        $$("button[data-cat]").forEach(function (x) { x.setAttribute("aria-pressed", x === c ? "true" : "false"); });
        apply();
      });
    });
    var q = new URLSearchParams(location.search).get("cat");
    if (q) { var cb = $('button[data-cat="' + q + '"]'); if (cb) cb.click(); }
    $$("[data-view]").forEach(function (v) {
      v.addEventListener("click", function () {
        var m = v.getAttribute("data-view");
        feed.classList.toggle("is-grid", m === "grid");
        $$("[data-view]").forEach(function (x) { x.setAttribute("aria-pressed", x === v ? "true" : "false"); });
        store.set("ot-view", m);
      });
    });
    var pv = store.get("ot-view", "list"); var vb = $('[data-view="' + pv + '"]'); if (vb) vb.click();
  }

  /* compact card for JS-rendered lists (search, saved) */
  function cardHTML(d) {
    var disc = d.was > d.price ? Math.round((1 - d.price / d.was) * 100) : 0;
    return '<article class="post" data-cat="' + esc(d.category) + '">' +
      '<div class="product">' + (disc ? '<span class="badge">-' + disc + '%</span>' : "") +
      '<a class="photo" href="' + ROOT + esc(d.url) + '"><img src="' + ROOT + 'assets/img/' + esc(d.image) + '" alt="' + esc(d.name) + '" loading="lazy"></a>' +
      '<div class="info"><h3><a href="' + ROOT + esc(d.url) + '">' + esc(d.name) + '</a></h3>' +
      '<div class="price-row"><span class="price">' + fmt(d.price) + '</span>' + (disc ? '<span class="was">' + fmt(d.was) + '</span>' : "") + '</div>' +
      '<div class="actions"><span class="store-pill">' + esc(d.store) + '</span><span class="grow"></span>' +
      '<button class="icon-btn" data-save="' + esc(d.id) + '" aria-pressed="false" aria-label="Guardar oferta">' + (window.__ICON_BOOKMARK || "") + '</button>' +
      '</div></div></div></article>';
  }
  var index;
  function loadIndex(cb) {
    if (index) return cb(index);
    fetch(ROOT + "search.json").then(function (r) { return r.json(); }).then(function (j) { index = j; cb(j); }).catch(function () { cb([]); });
  }
  function renderSaved() {
    var box = $("#saved-feed"); if (!box) return;
    loadIndex(function (all) {
      var ids = saved();
      var list = all.filter(function (d) { return ids.indexOf(d.id) > -1; });
      box.innerHTML = list.map(cardHTML).join("");
      box.classList.add("is-grid"); paintSaved(box);
      var e = $("#saved-empty"); if (e) e.hidden = list.length > 0;
    });
  }
  if (document.body.getAttribute("data-page") === "guardados") renderSaved();

  /* search */
  var input = $("#q");
  if (input) {
    var out = $("#results"), none = $("#no-results"), hint = $("#search-hint");
    function run() {
      var term = norm(input.value).trim();
      loadIndex(function (all) {
        if (!term) { out.innerHTML = ""; none.hidden = true; hint.hidden = false; return; }
        hint.hidden = true;
        var words = term.split(/\s+/);
        var list = all.filter(function (d) { var hay = norm(d.name + " " + d.category + " " + d.store); return words.every(function (w) { return hay.indexOf(w) > -1; }); });
        out.innerHTML = list.map(cardHTML).join(""); out.classList.add("is-grid"); paintSaved(out);
        none.hidden = list.length > 0;
      });
    }
    input.addEventListener("input", run);
    var pq = new URLSearchParams(location.search).get("q"); if (pq) { input.value = pq; run(); }
    input.focus();
  }
})();
