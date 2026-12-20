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

    // ---- Forms: Formspree + Cloudflare Turnstile, inline confirmation ----
    // Each form carries its own endpoint + its own .cf-turnstile widget, so a
    // reset only ever targets that form's widget (passed by element, never by
    // a shared name) — safe even when a site has several widgets.
    root.querySelectorAll('form[data-formspree]').forEach(initForm);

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

        var token = form.querySelector('input[name="cf-turnstile-response"]');
        if (!token || !token.value) {
          alert('Please wait for the security check to finish loading, then try again.');
          return;
        }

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
            resetTurnstile(form);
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

    function resetTurnstile(form) {
      if (!(window.turnstile && typeof window.turnstile.reset === 'function')) return;
      var container = form.querySelector('.cf-turnstile');
      if (!container) return;
      try { window.turnstile.reset(container); } catch (e) {}
    }
  });
})();
