(function (w, d) {
  "use strict";
  var GA = "G-9KNDVMBV0V", BUY = "AW-18549620444/q7BXCPaAqbAdENz9ko1F", PIXEL = "";
  var API = "https://script.google.com/macros/s/AKfycbyMqvlROnEtvZ3pOjy7S8PoOdbryVmtFxzeqmDVn-dkzdz-b1mq-vhrIDxTGsuSLZ-f/exec";
  var SITE = "https://curated-archive.com", DAY = 864e5;
  var DONE = /^(PAID|SETTLED|DECANTING|SHIPPED|DELIVERED)\b/;
  var DEAD = /^(EXPIRED|CANCELL?ED|REFUNDED|VOID|FAILED)\b/;
  var BOT = /(^|[^u])bot|crawl|spider|slurp|externalhit|lighthouse|headless/i.test(navigator.userAgent);
  var SHOP = /^\/(index\.html)?$/.test(location.pathname);
  var Q = new URLSearchParams(location.search.slice(1) + "&" + (location.hash.split("?")[1] || ""));

  function get(k) { try { return JSON.parse(w.localStorage.getItem(k) || "null"); } catch (_) { return null; } }
  function put(k, v) { try { w.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } }
  function del(k) { try { w.localStorage.removeItem(k); } catch (_) {} }
  function slug(s) { return String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }

  function ad() { var a = get("ca_ad"); return a && Date.now() - a.t < 90 * DAY ? a : null; }
  function tail() { var a = ad(); return a ? "?" + a.m : ""; }
  function landing() {
    var k = ["gclid", "gbraid", "wbraid", "ttclid", "msclkid", "oppref", "fbclid"].filter(function (x) { return Q.get(x); })[0];
    var src = Q.get("utm_source") || "", med = Q.get("utm_medium") || "", camp = Q.get("gad_campaignid") || Q.get("utm_campaign") || "", out = [];
    if (k) out.push(k + "=" + Q.get(k).slice(0, k === "fbclid" ? 40 : 120));
    if (src || med) out.push("utm=" + (src + "/" + med).slice(0, 30));
    if (camp) out.push("c=" + camp.slice(0, 30));
    if (!out.length) return "";
    var paid = !!(k && k !== "fbclid") || /cpc|ppc|paid|ads/i.test(med), old = ad(), m = out.join("&");
    if (paid || !old || !old.paid) put("ca_ad", { m: m, paid: paid, t: Date.now() });
    return m;
  }

  function vid() {
    try {
      var v = w.localStorage.getItem("ca_vid");
      if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); w.localStorage.setItem("ca_vid", v); }
      return v;
    } catch (_) { return Math.random().toString(36).slice(2); }
  }
  function log(route, ref) {
    if (BOT) return;
    var u = API + "?action=hit&route=" + encodeURIComponent(route.slice(0, 200)) + "&ref=" + encodeURIComponent((ref || "").slice(0, 300)) + "&vid=" + encodeURIComponent(vid());
    try { fetch(u, { method: "GET", mode: "no-cors", keepalive: true }).catch(function () {}); } catch (_) {}
  }
  function step(name, what) { log("#step/" + name + (what ? "/" + what : "") + tail(), SITE + location.pathname); }

  function id(l) { return slug(l.category) + "-" + slug(l.name) + "-" + l.size + "ml"; }
  function row(l) { return { item_id: id(l), item_name: l.name, item_brand: l.category, item_variant: l.size + "ml", price: Number(l.unitPrice) || 0, quantity: l.quantity || 1 }; }
  function sum(ls) { return Math.round(ls.reduce(function (s, l) { return s + (Number(l.unitPrice) || 0) * (l.quantity || 1); }, 0) * 100) / 100; }
  function ga(name, p) { try { p.send_to = GA; w.gtag("event", name, p); } catch (_) {} }
  function fb(name, p, eid) { try { if (PIXEL && w.fbq) w.fbq("track", name, p, eid ? { eventID: eid } : {}); } catch (_) {} }
  function send(g, f, ls) {
    var v = sum(ls);
    ga(g, { currency: "PHP", value: v, items: ls.map(row) });
    fb(f, { currency: "PHP", value: v, content_type: "product", content_ids: ls.map(id) });
  }

  var seen = {}, started = false;
  var act = {
    view: function (l) { var k = slug(l.category) + "/" + slug(l.name); if (seen[k]) return; seen[k] = 1; send("view_item", "ViewContent", [l]); },
    add: function (l, quiet) { if (!quiet) step("add", slug(l.category) + "/" + slug(l.name) + "/" + l.size + "ml"); send("add_to_cart", "AddToCart", [l]); },
    checkout: function (ls) { if (started || !ls.length) return; started = true; step("checkout"); send("begin_checkout", "InitiateCheckout", ls); },
    order: function (o) { step("order", o.id); },
    recheck: function () { settle(true); }
  };

  function sale(oid, total, lines) {
    if (!(total > 0) || get("ca_conv_" + oid) || (w.history.state && w.history.state.ca_conv === oid)) return;
    if (!put("ca_conv_" + oid, 1)) { try { w.history.replaceState({ ca_conv: oid }, ""); } catch (_) {} }
    var ls = lines || [];
    try { w.gtag("event", "conversion", { send_to: BUY, value: total, currency: "PHP", transaction_id: oid }); } catch (_) {}
    ga("purchase", { transaction_id: oid, value: total, currency: "PHP", items: ls.map(row) });
    fb("Purchase", { currency: "PHP", value: total, content_type: "product", content_ids: ls.map(id) }, oid);
    step("paid", oid);
  }
  function tell(o) { try { d.dispatchEvent(new CustomEvent("ca:order", { detail: o })); } catch (_) {} }
  function ask(oid) {
    return fetch(API + "?action=track&id=" + encodeURIComponent(oid) + "&v=" + Date.now()).then(function (r) { return r.json(); });
  }
  function age(o) { var t = Date.parse((o && o.timestamp) || ""); return isNaN(t) ? 0 : Date.now() - t; }
  function oidOf(v) { return /^[A-Za-z0-9_-]{4,40}$/.test(v || "") ? v : ""; }

  function confirm(oid, tries) {
    if (!tries.length) return;
    setTimeout(function () {
      ask(oid).then(function (o) {
        if (!o || !o.ok) return;
        if (!DONE.test(o.status)) return confirm(oid, tries.slice(1));
        if (age(o) < 7 * DAY) sale(oid, Number(o.total), null);
        tell({ state: "paid", id: oid, total: Number(o.total) });
      }).catch(function () { confirm(oid, tries.slice(1)); });
    }, tries[0]);
  }
  function settle(again) {
    var paid = again ? "" : oidOf(Q.get("paid")), failed = again ? "" : oidOf(Q.get("failed")), p = get("ca_pending_order") || {};
    if (paid && p.id === paid && p.total > 0) {
      sale(paid, Number(p.total), p.items);
      del("ca_pending_order");
      return tell({ state: "paid", id: paid, total: Number(p.total) });
    }
    if (paid) return confirm(paid, [0, 4000, 8000, 15000, 30000, 60000]);
    if (failed && p.id === failed) tell({ state: "failed", id: failed, total: Number(p.total), url: p.url });
    else if (failed) ask(failed).then(function (o) {
      if (o && o.ok && !DONE.test(o.status)) tell({ state: "failed", id: failed, total: Number(o.total) || 0, url: "" });
    }).catch(function () {});
    if (!p.id) return;
    ask(p.id).then(function (o) {
      if (!o || !o.ok) return;
      if (DONE.test(o.status)) {
        if (age(o) < 7 * DAY) sale(p.id, Number(o.total || p.total), p.items);
        del("ca_pending_order");
        return tell({ state: "paid", id: p.id, total: Number(o.total || p.total) });
      }
      if (DEAD.test(o.status) || age(o) > 7 * DAY) { del("ca_pending_order"); return tell({ state: "none" }); }
      if (!failed && p.url && age(o) < DAY) tell({ state: "unpaid", id: p.id, total: Number(o.total || p.total), url: p.url });
    }).catch(function () {});
  }

  function bagCount() {
    var e = d.querySelector(".bag b"); if (!e) return;
    var n = (get("ca_cart") || []).reduce(function (s, l) { return s + (Number(l.quantity) || 0); }, 0);
    e.textContent = n || "";
  }
  function buyBox() {
    var b = d.querySelector(".buy"), stock = d.querySelector(".stock");
    if (!b || (stock && stock.classList.contains("out"))) return;
    var add = b.querySelector(".add"), all = [].slice.call(b.querySelectorAll("[data-s]")), cur = null, warmed = false;
    var c = b.getAttribute("data-c"), n = b.getAttribute("data-n"), go = b.getAttribute("data-go"), key = (c + " " + n).split(/\s+/).join(" ");
    function line() { return { category: c, name: n, size: Number(cur.getAttribute("data-s")), quantity: 1, unitPrice: Number(cur.getAttribute("data-p")), image: b.getAttribute("data-i") || "" }; }
    function first() { return all.filter(function (x) { return !x.disabled; })[0] || null; }
    function pick(x) {
      cur = x;
      all.forEach(function (y) { y.setAttribute("aria-pressed", y === cur ? "true" : "false"); });
      add.disabled = !cur;
      add.textContent = cur ? "Add to Cart · " + cur.querySelector("b").textContent + " · " + cur.querySelector("span").textContent : "Sold out";
    }
    function off(x) {
      x.disabled = true; x.querySelector("span").textContent = "Sold out";
      if (x === cur) pick(first());
      if (!first() && stock) { stock.className = "stock out"; stock.textContent = "Sold out for the moment."; }
    }
    function warm() {
      if (warmed || (navigator.connection && navigator.connection.saveData)) return;
      warmed = true;
      try { fetch("/", { priority: "low" }).catch(function () {}); } catch (_) {}
    }
    function json(u) { return fetch(u + "?v=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
    add.onclick = null;
    all.forEach(function (x) { x.addEventListener("click", function () { pick(x); }); });
    add.addEventListener("click", function () {
      if (!cur) return;
      var l = line(), bag = get("ca_cart"), same;
      if (!Array.isArray(bag)) bag = [];
      same = bag.filter(function (y) { return y.category === l.category && y.name === l.name && y.size === l.size; })[0];
      if (same) same.quantity += 1; else bag.push(l);
      var kept = put("ca_cart", bag);
      step("add", go + "/" + l.size + "ml");
      try { w.sessionStorage.setItem("ca_added", JSON.stringify(l)); } catch (_) {}
      add.disabled = true; add.textContent = "Opening your bag";
      location.href = "/#/" + (kept ? "bag/" : "p/") + go;
    });
    w.addEventListener("pageshow", function (e) { if (e.persisted) { pick(cur); bagCount(); } });
    w.addEventListener("load", function () { setTimeout(warm, 1200); });
    b.addEventListener("pointerdown", warm);
    pick(first());
    if (cur) act.view(line());
    json("/size_caps_live.json").then(function (j) {
      if (!j) return;
      var own = (j.bottles && j.bottles[key]) || {}, def = j.default || {};
      all.forEach(function (x) {
        var s = x.getAttribute("data-s"), v = own[s] !== undefined && own[s] !== null ? own[s] : def[s];
        if (!x.disabled && v !== undefined && v !== null && Number(v) <= 0) off(x);
      });
    });
    json("/stock_holds.json").then(function (j) {
      if (j && j.bottles && Object.prototype.hasOwnProperty.call(j.bottles, c + " " + n)) all.forEach(off);
    });
  }

  if (PIXEL) {
    (function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    })(w, d, "script", "https://connect.facebook.net/en_US/fbevents.js");
    w.fbq("init", PIXEL); w.fbq("track", "PageView");
  }

  var mark = landing(), here = SHOP ? (/verify=/.test(location.hash) ? "#/" : location.hash || "#/") : location.pathname;
  log(here + (mark && here.indexOf("?") < 0 ? "?" + mark : ""), d.referrer);
  bagCount();
  buyBox();
  var early = w.CAQ || [];
  w.CAQ = { push: function (a) { try { act[a[0]].apply(null, a.slice(1)); } catch (_) {} } };
  early.forEach(w.CAQ.push);
  if (SHOP) {
    try {
      var l = JSON.parse(w.sessionStorage.getItem("ca_added") || "null");
      if (l) { w.sessionStorage.removeItem("ca_added"); act.add(l, true); }
    } catch (_) {}
  }
  settle(false);
  w.addEventListener("pageshow", function (e) { if (e.persisted) settle(true); });
})(window, document);
