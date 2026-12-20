/* vakil — تعامل‌ها و جلوه‌های حرکتی (بدون وابستگی) */
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var hasIO = "IntersectionObserver" in window;

  /* بدون جاوااسکریپت هیچ متنی پنهان نمی‌شود؛ کلاس فقط با JS اضافه می‌شود */
  root.classList.add("vk-js");

  /* ---------- نوار پیشرفت اسکرول ---------- */

  var progress = doc.createElement("div");
  progress.className = "vk-progress";
  progress.setAttribute("aria-hidden", "true");
  doc.body.appendChild(progress);

  var progressQueued = false;

  function paintProgress() {
    progressQueued = false;
    var max = root.scrollHeight - window.innerHeight;
    var ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progress.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
  }

  function queueProgress() {
    if (progressQueued) return;
    progressQueued = true;
    window.requestAnimationFrame(paintProgress);
  }

  window.addEventListener("scroll", queueProgress, { passive: true });
  window.addEventListener("resize", queueProgress);
  paintProgress();

  /* ---------- منوی موبایل ---------- */

  var burger = doc.querySelector(".vk-burger");
  var nav = doc.querySelector(".vk-demo-nav");

  if (burger && nav) {
    burger.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      burger.setAttribute("aria-expanded", open ? "true" : "false");
      doc.body.classList.toggle("vk-menu-open", open);
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) {
        nav.classList.remove("is-open");
        burger.setAttribute("aria-expanded", "false");
        doc.body.classList.remove("vk-menu-open");
      }
    });

    doc.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        burger.setAttribute("aria-expanded", "false");
        doc.body.classList.remove("vk-menu-open");
        burger.focus();
      }
    });
  }

  /* ---------- سربرگ هنگام اسکرول ---------- */

  var header = doc.querySelector(".vk-header");

  function paintHeader() {
    if (header) {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    }
    queueProgress();
  }

  window.addEventListener("scroll", paintHeader, { passive: true });
  paintHeader();

  /* ---------- سال پابرگ ---------- */

  var year = doc.querySelector("[data-vk-year]");
  if (year) {
    try {
      year.textContent = new Intl.DateTimeFormat("fa-IR", { year: "numeric" }).format(new Date());
    } catch (error) {
      /* سال پیش‌فرض در HTML می‌ماند */
    }
  }

  /* ---------- نوار اعتماد: دوبرابر کردن برای حلقه‌ی بی‌درز ---------- */

  var track = doc.querySelector(".vk-trust__track");
  var trustList = doc.querySelector(".vk-trust__list");

  if (track && trustList && !reduceMotion) {
    var clone = trustList.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    track.appendChild(clone);
  }

  /* ---------- ورود بخش‌ها با پلّه‌بندی ---------- */

  var revealables = [].slice.call(doc.querySelectorAll(".vk-reveal"));

  if (hasIO && !reduceMotion) {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var siblings = [].slice.call(
            entry.target.parentElement ? entry.target.parentElement.children : []
          ).filter(function (el) { return el.classList.contains("vk-reveal"); });
          var index = Math.max(0, siblings.indexOf(entry.target));
          entry.target.style.setProperty("--vk-stagger", (index % 4) * 0.09 + "s");
          entry.target.classList.add("is-in");
          revealObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" }
    );
    revealables.forEach(function (el) { revealObserver.observe(el); });

    /* نخ طلایی بخش «روش کار» */
    var steps = doc.querySelector(".vk-steps");
    if (steps) {
      var stepsObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              steps.classList.add("is-in");
              stepsObserver.disconnect();
            }
          });
        },
        { threshold: 0.2 }
      );
      stepsObserver.observe(steps);
    }
  } else {
    revealables.forEach(function (el) { el.classList.add("is-in"); });
    var stepsNoIO = doc.querySelector(".vk-steps");
    if (stepsNoIO) stepsNoIO.classList.add("is-in");
  }

  /* ---------- شمارنده‌ی آمار (ارقام فارسی) ---------- */

  var counters = [].slice.call(doc.querySelectorAll("[data-count]"));

  function formatFa(value, suffix) {
    var text = value.toLocaleString("fa-IR");
    return suffix ? text + suffix : text;
  }

  if (hasIO && !reduceMotion && counters.length) {
    var counterObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          counterObserver.unobserve(el);
          var target = parseInt(el.getAttribute("data-count"), 10) || 0;
          var suffix = el.getAttribute("data-suffix") || "";
          var started = null;
          var duration = 1500;

          function step(timestamp) {
            if (started === null) started = timestamp;
            var t = Math.min(1, (timestamp - started) / duration);
            var eased = 1 - Math.pow(1 - t, 3);
            el.textContent = formatFa(Math.round(target * eased), suffix);
            if (t < 1) window.requestAnimationFrame(step);
          }

          window.requestAnimationFrame(step);
        });
      },
      { threshold: 0.6 }
    );
    counters.forEach(function (el) { counterObserver.observe(el); });
  }

  /* ---------- تیلت سه‌بعدی کارت پروانه (فقط نشانگر دقیق) ---------- */

  var tiltEl = doc.querySelector("[data-tilt]");

  if (tiltEl && finePointer && !reduceMotion) {
    var BASE_ROTATE = 2.2;

    tiltEl.addEventListener("pointermove", function (event) {
      var rect = tiltEl.getBoundingClientRect();
      var x = (event.clientX - rect.left) / rect.width - 0.5;
      var y = (event.clientY - rect.top) / rect.height - 0.5;
      tiltEl.style.transform =
        "rotate(" + BASE_ROTATE + "deg) rotateY(" + (x * -7).toFixed(2) +
        "deg) rotateX(" + (y * 7).toFixed(2) + "deg)";
    });

    tiltEl.addEventListener("pointerleave", function () {
      tiltEl.style.transform = "rotate(" + BASE_ROTATE + "deg)";
    });
  }

  /* ---------- پرسش‌های متداول: باز بودن یک پرسش در هر لحظه ---------- */

  var accordions = [].slice.call(doc.querySelectorAll(".vk-accordion details"));

  accordions.forEach(function (item) {
    item.addEventListener("toggle", function () {
      if (!item.open) return;
      accordions.forEach(function (other) {
        if (other !== item) other.open = false;
      });
    });
  });

  /* ---------- اسکلتون و نمایش نرم تصویر پرتره ---------- */

  var portrait = doc.querySelector(".vk-idcard__photo");
  var portraitLoading = doc.querySelector(".vk-idcard__loading");

  function portraitReady() {
    if (portrait) portrait.classList.add("is-loaded");
    if (portraitLoading) portraitLoading.classList.add("is-done");
  }

  if (portrait) {
    if (portrait.complete && portrait.naturalWidth > 0) {
      portraitReady();
    } else {
      portrait.addEventListener("load", portraitReady);
      portrait.addEventListener("error", portraitReady);
    }
  }
})();
