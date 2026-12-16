// Static demo only: explains disabled features and searches the saved books.
(function () {
  var script = document.currentScript;
  var base = script ? script.src.replace(/\/demo\/demo\.js.*$/, "") : "";
  var lang = document.documentElement.lang === "es" ? "es" : "en";
  var text = {
    en: { off: "This works in the full store. The demo is for browsing books only.", none: "No books match.", results: "Matching books" },
    es: { off: "Esto funciona en la tienda completa. La demostración es solo para explorar libros.", none: "Ningún libro coincide.", results: "Libros que coinciden" },
  }[lang];

  var notice = document.createElement("p");
  notice.className = "demo-notice";
  notice.setAttribute("role", "status");
  notice.hidden = true;
  document.body.appendChild(notice);
  var timer;
  function tell(msg) {
    notice.textContent = msg;
    notice.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(function () { notice.hidden = true; }, 4000);
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-demo-only]");
    if (a) { e.preventDefault(); tell(text.off); return; }
    var b = e.target.closest && e.target.closest("button[type=button]");
    if (b) tell(text.off);
  });

  var books = null;
  function load() {
    if (books) return Promise.resolve(books);
    return fetch(base + "/demo/search.json").then(function (r) { return r.json(); }).then(function (b) { books = b; return b; });
  }
  function fold(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }

  var form = document.querySelector("form[role=search]");
  var input = form && form.querySelector("input[name=q]");
  var list;
  function show(q) {
    if (!list) {
      list = document.createElement("ul");
      list.className = "demo-results";
      list.setAttribute("aria-label", text.results);
      input.parentElement.style.position = "relative";
      input.parentElement.appendChild(list);
    }
    var words = fold(q).split(/\s+/).filter(Boolean);
    if (!words.length) { list.hidden = true; return; }
    load().then(function (all) {
      var hits = all.filter(function (b) {
        var hay = fold(b.title + " " + b.by);
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      }).slice(0, 8);
      list.innerHTML = "";
      if (!hits.length) {
        var p = document.createElement("p"); p.textContent = text.none; var li0 = document.createElement("li"); li0.appendChild(p); list.appendChild(li0);
      }
      hits.forEach(function (b) {
        var li = document.createElement("li"), a = document.createElement("a");
        a.href = base + "/" + lang + "/books/" + b.slug + "/";
        a.textContent = b.title;
        if (b.by) { var s = document.createElement("span"); s.textContent = b.by; a.appendChild(document.createTextNode(" ")); a.appendChild(s); }
        li.appendChild(a); list.appendChild(li);
      });
      list.hidden = false;
    });
  }
  if (input) {
    input.removeAttribute("role");
    input.removeAttribute("aria-expanded");
    input.removeAttribute("aria-controls");
    input.removeAttribute("aria-autocomplete");
    input.addEventListener("input", function () { show(input.value); });
  }

  // The promotion banner's countdown, ticking as it does in the full store.
  var clock = document.querySelector("[data-ends-at]");
  if (clock) {
    var end = new Date(clock.getAttribute("data-ends-at")).getTime();
    var sizes = { d: 86400000, h: 3600000, m: 60000, s: 1000 };
    var tickTimer = function () {
      var ms = end - Date.now(), left = Math.max(0, Math.floor(ms / 1000) * 1000);
      ["d", "h", "m", "s"].forEach(function (u) {
        var n = Math.floor(left / sizes[u]); left -= n * sizes[u];
        var el = clock.querySelector('[data-part="' + u + '"]');
        if (el) el.textContent = (n < 10 ? "0" : "") + n;
      });
      clock.classList.remove("invisible");
      if (ms > 0) setTimeout(tickTimer, (ms % 1000) + 20);
    };
    tickTimer();
  }

  document.addEventListener("submit", function (e) {
    e.preventDefault();
    if (e.target === form && input) { show(input.value); var first = list && list.querySelector("a"); if (first) first.focus(); return; }
    tell(text.off);
  });
})();
