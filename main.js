/* The Cocktail House — site behaviour. No dependencies. */
(function () {
  "use strict";
  var CFG = window.CH_CONFIG || {};
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Footer year stays current without a rebuild ---------- */
  $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ---------- Tracking: GA4 + Meta Pixel (only fire if loaded) ---------- */
  function track(event, params) {
    params = params || {};
    if (typeof window.gtag === "function") window.gtag("event", event, params);
    if (typeof window.fbq === "function") {
      var map = { whatsapp_click: "Contact", quote_submit: "Lead", planner_use: "CustomizeProduct" };
      if (map[event]) window.fbq("track", map[event], params);
      else window.fbq("trackCustom", event, params);
    }
  }
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-track]");
    if (el) track(el.getAttribute("data-track"), { location: el.getAttribute("data-track-label") || "" });
  });

  // "2027-01-04" -> "4 Jan 2027" for WhatsApp messages
  function niceDate(v) {
    var d = new Date(v + "T00:00:00");
    return isNaN(d) ? v : d.getDate() + " " + ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()] + " " + d.getFullYear();
  }
  function waLink(text) {
    return "https://wa.me/" + (CFG.whatsapp || "NUMBER") + "?text=" + encodeURIComponent(text);
  }

  /* ---------- Scroll reveal ---------- */
  var reveals = $$(".reveal, .section-head, .tile, .package, .step, .service, .shot");
  reveals.forEach(function (el) { el.classList.add("reveal"); });
  if ("IntersectionObserver" in window && !reduceMotion) {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en, i) {
        if (en.isIntersecting) {
          en.target.style.transitionDelay = (i % 4) * 80 + "ms";
          en.target.classList.add("is-in"); rio.unobserve(en.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(function (el) { rio.observe(el); });
    // Safety: never leave content hidden if the observer is throttled.
    setTimeout(function () { reveals.forEach(function (el) { if (el.getBoundingClientRect().top < innerHeight) el.classList.add("is-in"); }); }, 1200);
  } else {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ---------- Header: shrink on scroll ---------- */
  var header = $("[data-header]");
  if (header) {
    var onScroll = function () { header.classList.toggle("is-scrolled", window.scrollY > 12); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Mobile menu ---------- */
  var panel = $("#menu-panel");
  var openBtn = $("[data-menu-open]");
  var closeBtn = $("[data-menu-close]");
  function setMenu(open) {
    if (!panel) return;
    panel.hidden = !open;
    openBtn.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
    (open ? closeBtn : openBtn).focus();
  }
  if (panel && openBtn) {
    openBtn.addEventListener("click", function () { setMenu(true); });
    closeBtn.addEventListener("click", function () { setMenu(false); });
    panel.addEventListener("keydown", function (e) {
      if (e.key === "Escape") setMenu(false);
      if (e.key === "Tab") trapFocus(e, panel);
    });
    $$("a", panel).forEach(function (a) { a.addEventListener("click", function () { if (a.hash) setMenu(false); }); });
  }
  function trapFocus(e, container) {
    var f = $$("a[href], button:not([disabled]), input, select, textarea", container).filter(function (x) { return x.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- Bar planner ---------- */
  var planner = $("#planner");
  if (planner) {
    var range = $("#guests-range"), num = $("#guests-input"), send = $("#planner-send");
    var out = {};
    $$("[data-out]", planner).forEach(function (el) { out[el.getAttribute("data-out")] = el; });
    var shown = { bartenders: 1, glasses: 120, ice: 40, guests: 40 };
    var raf = null, usedOnce = false;
    var MIN = 10, MAX = 500;

    function eventType() { var c = $("input[name=event]:checked", planner); return c ? c.value : "party"; }
    function calc(guests, type) {
      var per = type === "wedding" ? 30 : 40;
      return {
        guests: guests,
        bartenders: Math.max(1, Math.ceil(guests / per)),
        glasses: guests * 3,
        ice: guests,
        package: guests <= 40 ? "House Bar" : guests <= 150 ? "Signature Bar" : "Grand Bar",
      };
    }
    function animateTo(target) {
      if (raf) cancelAnimationFrame(raf);
      var keys = ["bartenders", "glasses", "ice", "guests"];
      if (reduceMotion) {
        keys.forEach(function (k) { shown[k] = target[k]; out[k].textContent = target[k]; });
        return;
      }
      var from = {}; keys.forEach(function (k) { from[k] = shown[k]; });
      var start = performance.now(), dur = 350;
      // Safety net: background tabs throttle rAF, so always land on the final numbers.
      clearTimeout(animateTo.t);
      animateTo.t = setTimeout(function () {
        if (raf) cancelAnimationFrame(raf);
        keys.forEach(function (k) { shown[k] = target[k]; out[k].textContent = target[k]; });
      }, dur + 80);
      (function step(now) {
        var t = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - t, 3);
        keys.forEach(function (k) {
          shown[k] = Math.round(from[k] + (target[k] - from[k]) * e);
          out[k].textContent = shown[k];
        });
        if (t < 1) raf = requestAnimationFrame(step);
      })(start);
    }
    function update(source) {
      var g = parseInt(source === "num" ? num.value : range.value, 10);
      if (isNaN(g)) return;
      var clamped = Math.min(MAX, Math.max(MIN, g));
      if (source === "num") range.value = clamped; else num.value = clamped;
      range.style.setProperty("--fill", ((clamped - MIN) / (MAX - MIN)) * 100 + "%");
      var type = eventType(), r = calc(clamped, type);
      animateTo(r);
      out.package.textContent = r.package;
      send.href = waLink(
        "Hi The Cocktail House team, I'm planning a " + type + " for " + r.guests + " guests. " +
        "Suggested: " + r.bartenders + " bartender" + (r.bartenders > 1 ? "s" : "") + ", " + r.package + ". Can you share a quote?"
      );
      if (!usedOnce && source) { usedOnce = true; track("planner_use", { guests: r.guests, event_type: type }); }
      // Share the guest count the visitor picked with the enquiry section (and the contact page, via this visit's storage).
      if (source === "range" || source === "num") {
        try { sessionStorage.setItem("ch_guests", String(clamped)); } catch (e) { /* storage blocked: fine */ }
        document.dispatchEvent(new CustomEvent("ch:guests", { detail: clamped }));
      }
    }
    range.addEventListener("input", function () { update("range"); });
    num.addEventListener("input", function () { update("num"); });
    num.addEventListener("blur", function () {
      var v = parseInt(num.value, 10);
      num.value = isNaN(v) ? range.value : Math.min(MAX, Math.max(MIN, v));
      update("num");
    });
    $$("input[name=event]", planner).forEach(function (r) { r.addEventListener("change", function () { update("seg"); }); });
    send.addEventListener("click", function () {
      track("whatsapp_click", { location: "planner", guests: num.value, event_type: eventType() });
    });
    update(null);
  }

  /* ---------- Enquiry "Chat on WhatsApp": name from the form + guests from the planner slider ---------- */
  function plannerGuests() {
    var r = $("#guests-range");
    if (r) return r.value;
    try { return sessionStorage.getItem("ch_guests") || ""; } catch (e) { return ""; }
  }
  $$("[data-wa-enquiry]").forEach(function (btn) {
    var form = $("[data-quote-form]", btn.closest("section") || document);
    var nameEl = form && form.elements["name"], guestsEl = form && form.elements["guests"];
    function guests() { return (guestsEl && guestsEl.value.trim()) || plannerGuests(); }
    function refresh() {
      btn.href = waLink("Hi The Cocktail House team,\nName: " + (nameEl ? nameEl.value.trim() : "") + "\nNumber of guests: " + guests());
    }
    function ask(field, msg) {
      var err = document.getElementById(field.getAttribute("aria-describedby"));
      field.setAttribute("aria-invalid", "true");
      if (err) err.textContent = msg;
      field.focus();
    }
    btn.addEventListener("click", function (e) {
      if (nameEl && nameEl.value.trim().length < 2) { e.preventDefault(); ask(nameEl, "Please enter your name, then tap Chat on WhatsApp again."); return; }
      if (guestsEl && !guests()) { e.preventDefault(); ask(guestsEl, "Please enter the number of guests, then tap Chat on WhatsApp again."); return; }
      refresh();
      track("whatsapp_click", { location: btn.getAttribute("data-track-label") || "enquiry", guests: guests() });
    });
    [nameEl, guestsEl].forEach(function (f) { if (f) f.addEventListener("input", refresh); });
    // Moving the slider at the top fills the guest count here too.
    document.addEventListener("ch:guests", function (e) {
      if (!guestsEl) return refresh();
      guestsEl.value = e.detail;
      guestsEl.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // Slider used on another page earlier in this visit: carry its number into this form.
    if (guestsEl && !guestsEl.value && !$("#guests-range")) { var g = plannerGuests(); if (g) guestsEl.value = g; }
    refresh();
  });

  /* ---------- FAQ accordion: one open at a time ---------- */
  $$("[data-accordion]").forEach(function (acc) {
    var btns = $$(".faq-q", acc);
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var open = btn.getAttribute("aria-expanded") === "true";
        btns.forEach(function (b) {
          b.setAttribute("aria-expanded", "false");
          document.getElementById(b.getAttribute("aria-controls")).hidden = true;
        });
        if (!open) {
          btn.setAttribute("aria-expanded", "true");
          document.getElementById(btn.getAttribute("aria-controls")).hidden = false;
        }
      });
    });
  });

  /* ---------- Gallery filters ---------- */
  var filters = $("[data-filters]");
  if (filters) {
    var status = $("[data-filter-status]");
    filters.addEventListener("click", function (e) {
      var b = e.target.closest("[data-filter]"); if (!b) return;
      var f = b.getAttribute("data-filter");
      $$("[data-filter]", filters).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      var n = 0;
      $$("[data-gallery] .shot").forEach(function (s) {
        var show = f === "all" || s.getAttribute("data-cat") === f;
        s.hidden = !show; if (show) n++;
      });
      if (status) status.textContent = n + " photos shown";
    });
  }

  /* ---------- Lightbox ---------- */
  var shots = $$("[data-gallery] .shot");
  if (shots.length) {
    var lb = document.createElement("div");
    lb.className = "lightbox"; lb.hidden = true;
    lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Photo viewer");
    lb.innerHTML =
      '<div class="lightbox-bar"><button class="icon-btn" type="button" data-lb="close"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg><span class="visually-hidden">Close</span></button></div>' +
      '<figure><img alt=""><figcaption></figcaption></figure>' +
      '<div class="lightbox-nav"><button class="icon-btn" type="button" data-lb="prev"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span class="visually-hidden">Previous photo</span></button>' +
      '<button class="icon-btn" type="button" data-lb="next"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg><span class="visually-hidden">Next photo</span></button></div>';
    document.body.appendChild(lb);
    var lbImg = $("img", lb), lbCap = $("figcaption", lb), current = 0, opener = null;
    function visible() { return shots.filter(function (s) { return !s.hidden; }); }
    function show(i) {
      var list = visible(); if (!list.length) return;
      current = (i + list.length) % list.length;
      var s = list[current], img = $("img", s);
      lbImg.src = img.currentSrc || img.src; lbImg.alt = img.alt;
      lbCap.textContent = s.getAttribute("data-caption") || "";
    }
    function open(s) {
      opener = s; show(visible().indexOf(s));
      lb.hidden = false; document.body.style.overflow = "hidden";
      requestAnimationFrame(function () { lb.classList.add("is-open"); });
      $("[data-lb=close]", lb).focus();
    }
    function close() {
      lb.classList.remove("is-open");
      setTimeout(function () { lb.hidden = true; }, reduceMotion ? 0 : 200);
      document.body.style.overflow = "";
      if (opener) opener.focus();
    }
    shots.forEach(function (s) { s.addEventListener("click", function () { open(s); }); });
    lb.addEventListener("click", function (e) {
      var a = e.target.closest("[data-lb]");
      if (a) { var k = a.getAttribute("data-lb"); if (k === "close") close(); if (k === "prev") show(current - 1); if (k === "next") show(current + 1); }
      else if (e.target === lb) close();
    });
    lb.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") show(current - 1);
      else if (e.key === "ArrowRight") show(current + 1);
      else if (e.key === "Tab") trapFocus(e, lb);
    });
  }

  /* ---------- Reels: muted, tap to play ---------- */
  $$("button.reel").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var src = btn.getAttribute("data-video");
      if (!src) {  // no video yet: placeholder behaviour
        var cap = $(".cap", btn); if (cap && !btn.dataset.told) { btn.dataset.told = "1"; cap.textContent += " (video coming soon)"; }
        return;
      }
      var v = $("video", btn);
      if (!v) {
        v = document.createElement("video");
        v.src = src; v.muted = true; v.playsInline = true; v.loop = true; v.setAttribute("playsinline", "");
        btn.appendChild(v);
      }
      if (v.paused) { v.play(); btn.classList.add("is-playing"); } else { v.pause(); btn.classList.remove("is-playing"); }
    });
  });

  /* ---------- Events sub-nav: highlight current section ---------- */
  var subnav = $("[data-subnav]");
  if (subnav && "IntersectionObserver" in window) {
    var links = $$("a", subnav);
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) links.forEach(function (l) {
          var on = l.getAttribute("href") === "#" + en.target.id;
          l.classList.toggle("is-active", on);
          if (on) l.setAttribute("aria-current", "location"); else l.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    links.forEach(function (l) { var t = $(l.getAttribute("href")); if (t) io.observe(t); });
  }

  /* ---------- Quote forms ---------- */
  $$("[data-quote-form]").forEach(function (form) {
    var statusEl = $(".form-status", form);
    var rules = {
      name: function (v) { return v.trim().length >= 2 ? "" : "Please enter your name."; },
      phone: function (v) { return /^(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/.test(v.trim()) ? "" : "Please enter a 10-digit mobile number, like 98765 43210."; },
      date: function (v) {
        if (!v) return "Please pick your event date.";
        var d = new Date(v + "T00:00:00"), today = new Date(); today.setHours(0, 0, 0, 0);
        return d < today ? "The event date is in the past. Please pick a future date." : "";
      },
      event_type: function (v) { return v ? "" : "Please choose an event type."; },
      guests: function (v) { var n = parseInt(v, 10); return n >= 5 && n <= 2000 ? "" : "Please enter the number of guests (between 5 and 2000)."; },
      venue: function (v) { return v.trim().length >= 2 ? "" : "Please tell us the city or venue."; },
    };
    var labels = { name: "Name", phone: "Phone", date: "Event date", event_type: "Event type", guests: "Number of guests", venue: "City / venue" };

    function check(field) {
      var msg = rules[field.name](field.value);
      var err = document.getElementById(field.getAttribute("aria-describedby"));
      field.setAttribute("aria-invalid", msg ? "true" : "false");
      if (err) err.textContent = msg;
      return msg;
    }
    Object.keys(rules).forEach(function (k) {
      var f = form.elements[k];
      f.addEventListener("blur", function () { if (f.value) check(f); });
      f.addEventListener("input", function () { if (f.getAttribute("aria-invalid") === "true") check(f); });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      statusEl.hidden = true; statusEl.className = "form-status";
      var bad = Object.keys(rules).filter(function (k) { return check(form.elements[k]); });
      if (bad.length) {
        statusEl.hidden = false; statusEl.classList.add("err");
        statusEl.textContent = "Please fix: " + bad.map(function (k) { return labels[k]; }).join(", ") + ".";
        form.elements[bad[0]].focus();
        return;
      }
      if (form.elements._gotcha.value) return; // spam trap

      var d = {}; new FormData(form).forEach(function (v, k) { if (k !== "_gotcha") d[k] = v; });
      var btn = $("button[type=submit]", form);
      var done = function () {
        track("quote_submit", { event_type: d.event_type, guests: d.guests });
        form.reset();
        statusEl.hidden = false; statusEl.classList.add("ok");
        statusEl.textContent = "Request sent. We'll reply on WhatsApp within a few hours.";
        statusEl.focus && statusEl.setAttribute("tabindex", "-1"); statusEl.focus();
      };

      if (!CFG.formEndpoint) {
        // No endpoint configured yet: hand the details to WhatsApp so no enquiry is lost.
        var msg = "Hi The Cocktail House team, I'd like a quote.\n" +
          "Name: " + d.name + "\nPhone: " + d.phone + "\nDate: " + niceDate(d.date) + "\nEvent: " + d.event_type +
          "\nGuests: " + d.guests + "\nVenue: " + d.venue + (d.notes ? "\nNotes: " + d.notes : "");
        // A link, not window.open: pop-up blockers stop window.open after validation.
        track("quote_submit", { event_type: d.event_type, guests: d.guests, via: "whatsapp" });
        statusEl.hidden = false; statusEl.classList.add("ok");
        statusEl.innerHTML = "";
        var p = document.createElement("p"); p.textContent = "Almost done. Tap below to send your details to us on WhatsApp.";
        var a = document.createElement("a");
        a.className = "btn btn-brass"; a.href = waLink(msg); a.target = "_blank"; a.rel = "noopener";
        a.textContent = "Send my request on WhatsApp"; a.style.marginTop = "12px";
        a.setAttribute("data-track", "whatsapp_click"); a.setAttribute("data-track-label", "form_fallback");
        statusEl.appendChild(p); statusEl.appendChild(a);
        a.focus();
        return;
      }
      btn.disabled = true; btn.textContent = "Sending…";
      fetch(CFG.formEndpoint, { method: "POST", headers: { Accept: "application/json" }, body: new FormData(form) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); done(); })
        .catch(function () {
          statusEl.hidden = false; statusEl.classList.add("err");
          statusEl.innerHTML = 'That didn\'t go through. Please try again, or <a href="' + waLink("Hi The Cocktail House team, I'd like a quote.") + '" target="_blank" rel="noopener" style="color:inherit">message us on WhatsApp</a>.';
        })
        .finally(function () { btn.disabled = false; btn.textContent = "Request my quote"; });
    });
  });
})();
