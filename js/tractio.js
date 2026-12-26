// ===== Tractio — shared JS for all three pages =====
(function () {
  'use strict';

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    var root = document.getElementById('section-tractio');
    if (!root) return;

    // ---- Mobile nav toggle ----
    var nav = root.querySelector('.nav');
    var toggle = nav && nav.querySelector('.nav-toggle');
    if (nav && toggle) {
      toggle.addEventListener('click', function () {
        var open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      // Close the menu after tapping a link
      nav.querySelectorAll('.nav-menu a').forEach(function (a) {
        a.addEventListener('click', function () {
          nav.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        });
      });
    }

    // ---- Mark current nav item active (keeps nav markup byte-identical) ----
    var path = location.pathname.replace(/index\.html$/, '').replace(/\/+$/, '') || '/';
    root.querySelectorAll('[data-nav]').forEach(function (a) {
      var target = a.getAttribute('data-nav').replace(/\/+$/, '') || '/';
      if (path === target) a.classList.add('active');
    });

    // ---- FAQ accordion ----
    root.querySelectorAll('.faq-item').forEach(function (item) {
      var q = item.querySelector('.faq-q');
      var ans = item.querySelector('.faq-a');
      if (!q || !ans) return;
      q.addEventListener('click', function () {
        var isOpen = item.classList.contains('open');
        root.querySelectorAll('.faq-item').forEach(function (other) {
          other.classList.remove('open');
          var a = other.querySelector('.faq-a');
          if (a) a.style.maxHeight = null;
        });
        if (!isOpen) {
          item.classList.add('open');
          ans.style.maxHeight = ans.scrollHeight + 'px';
        }
      });
    });

    // ---- Forms: Formspree, inline confirmation ----
    // Each form posts to its own endpoint and uses a hidden _gotcha honeypot
    // (handled server-side by Formspree) instead of a client-side challenge.
    root.querySelectorAll('form[data-formspree]').forEach(initForm);

    // ---- Missed-call calculator ----
    initCalculator(root);

    function initForm(form) {
      var endpoint = form.getAttribute('data-formspree');
      var fields = form.querySelector('.form-fields');
      var success = form.querySelector('.form-success');
      var error = form.querySelector('.form-error');

      form.querySelectorAll('input, textarea, select').forEach(function (f) {
        f.addEventListener('input', function () {
          var g = f.closest('.form-group');
          if (g) g.classList.remove('invalid');
        });
      });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!validate(form)) return;

        var btn = form.querySelector('button[type="submit"]');
        var label = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
        if (error) error.style.display = 'none';

        var fd = new FormData(form);
        if (form.getAttribute('data-subject')) fd.append('_subject', form.getAttribute('data-subject'));

        fetch(endpoint, { method: 'POST', headers: { Accept: 'application/json' }, body: fd })
          .then(function (res) {
            if (!res.ok) throw new Error('submit failed');
            if (fields) fields.style.display = 'none';
            if (success) {
              success.style.display = 'block';
              success.setAttribute('tabindex', '-1');
              success.focus();
            }
          })
          .catch(function () {
            if (error) error.style.display = 'block';
          })
          .finally(function () {
            if (btn) { btn.disabled = false; btn.textContent = label; }
          });
      });
    }

    function validate(form) {
      var ok = true;
      form.querySelectorAll('[required]').forEach(function (f) {
        var g = f.closest('.form-group');
        var v = !!f.value.trim();
        if (v && f.type === 'email') v = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.value.trim());
        if (v && f.type === 'tel') v = /[\d]{7,}/.test(f.value.replace(/\D/g, ''));
        if (g) g.classList.toggle('invalid', !v);
        if (!v) ok = false;
      });
      return ok;
    }

    function initCalculator(root) {
      var calc = root.querySelector('#calculator');
      if (!calc) return;

      var byId = function (id) { return document.getElementById(id); };
      var inputs = {
        calls: byId('calc-calls'), value: byId('calc-value'), book: byId('calc-book'),
        unanswered: byId('calc-unanswered'), neverback: byId('calc-neverback'), margin: byId('calc-margin')
      };
      var figures = byId('calc-figures');
      var empty = byId('calc-empty');
      var emailForm = byId('calc-email-form');
      var out = {
        year: byId('calc-year'), profit: byId('calc-profit'),
        missed: byId('calc-missed'), lostcust: byId('calc-lostcust'), lostmo: byId('calc-lostmo')
      };
      var hid = {
        calls: byId('hid-calls'), value: byId('hid-value'), book: byId('hid-book'),
        unanswered: byId('hid-unanswered'), neverback: byId('hid-neverback'),
        margin: byId('hid-margin'), year: byId('hid-year')
      };

      // Parse a REQUIRED field: { present, ok, val }. Out-of-range or non-numeric = not ok.
      function required(el) {
        var raw = (el.value || '').trim();
        var min = parseFloat(el.getAttribute('min'));
        var max = parseFloat(el.getAttribute('max'));
        if (raw === '') return { present: false, ok: false, val: NaN };
        var n = Number(raw);
        if (!isFinite(n)) return { present: true, ok: false, val: NaN };
        if (n < min || n > max) return { present: true, ok: false, val: n };
        return { present: true, ok: true, val: n };
      }

      // Parse an ESTIMATE: clamp to range; fall back to its default when empty/invalid.
      function estimate(el) {
        var def = parseFloat(el.getAttribute('data-default'));
        var min = parseFloat(el.getAttribute('min'));
        var max = parseFloat(el.getAttribute('max'));
        var raw = (el.value || '').trim();
        if (raw === '') return def;
        var n = Number(raw);
        if (!isFinite(n)) return def;
        if (n < min) return min;
        if (n > max) return max;
        return n;
      }

      function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }

      function markInvalid(el, res) {
        var field = el.closest('.calc-field');
        if (field) field.classList.toggle('invalid', res.present && !res.ok);
      }

      function showEmpty() {
        if (figures) figures.hidden = true;
        if (empty) empty.hidden = false;
        if (emailForm) emailForm.hidden = true;
        Object.keys(hid).forEach(function (k) { if (hid[k]) hid[k].value = ''; });
      }

      function showFigures() {
        if (empty) empty.hidden = true;
        if (figures) figures.hidden = false;
        if (emailForm) emailForm.hidden = false;
      }

      function recompute() {
        var rc = required(inputs.calls), rv = required(inputs.value), rb = required(inputs.book);
        markInvalid(inputs.calls, rc);
        markInvalid(inputs.value, rv);
        markInvalid(inputs.book, rb);

        if (!(rc.ok && rv.ok && rb.ok)) { showEmpty(); return; }

        var unanswered = estimate(inputs.unanswered);
        var neverback = estimate(inputs.neverback);
        var margin = estimate(inputs.margin);

        var missedPerMonth = rc.val * (unanswered / 100) * 52 / 12;
        var lostCustomersMo = missedPerMonth * (neverback / 100) * (rb.val / 100);
        var lostRevenueMo = lostCustomersMo * rv.val;
        var lostRevenueYear = lostRevenueMo * 12;
        var lostProfitYear = lostRevenueYear * (margin / 100);

        out.year.textContent = money(lostRevenueYear);
        out.profit.textContent = money(lostProfitYear);
        out.missed.textContent = Math.round(missedPerMonth).toLocaleString('en-US');
        out.lostcust.textContent = lostCustomersMo.toFixed(1);
        out.lostmo.textContent = money(lostRevenueMo);

        hid.calls.value = rc.val;
        hid.value.value = rv.val;
        hid.book.value = rb.val;
        hid.unanswered.value = unanswered;
        hid.neverback.value = neverback;
        hid.margin.value = margin;
        hid.year.value = Math.round(lostRevenueYear);

        showFigures();
      }

      Object.keys(inputs).forEach(function (k) {
        if (inputs[k]) inputs[k].addEventListener('input', recompute);
      });

      recompute(); // required fields start empty -> empty state
    }
  });
})();
