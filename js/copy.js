/**
 * Shared copy-to-clipboard behavior for every copy button on the site.
 *
 * One state machine (result state, label/tooltip/aria updates, 2s auto-reset,
 * Escape-to-clear) instead of one per button. Auto-initializes:
 *   - every <button data-copy="..."> (copies the attribute's value)
 *   - every <pre> inside .post-content (wraps it and injects a copy button)
 *
 * Idle strings (resting label, tooltip, aria-label) are captured from each
 * button's own markup at init time; success/failure strings live in the
 * per-kind tables below.
 */
(function () {
  'use strict';

  var RESET_DELAY = 2000;
  var timeouts = new WeakMap(); // btn -> pending reset timeout id
  var idleStrings = new WeakMap(); // btn -> idle label/tooltip/aria from markup
  var statusEls = new WeakMap(); // btn -> external live region (may be null)
  var active = new Set(); // buttons currently showing a result state

  var COPY_ICON =
    '<svg class="copy-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25v-7.5Z"/><path fill="currentColor" d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25v-7.5Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0-.25-.25v-7.5a.25.25 0 0 0-.25-.25h-7.5Z"/></svg>';
  var CHECK_ICON =
    '<svg class="check-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>';

  // Idle strings live in the markup (static templates for data-copy buttons,
  // the construction below for injected code-copy buttons); these tables hold
  // only the success/failure strings the state machine applies.
  var CODE_STRINGS = {
    successLabel: 'Copied!',
    successTooltip: 'Copied! (Esc to clear)',
    successAria: 'Code snippet copied to clipboard (Press Escape to clear)',
    successStatus: 'Code snippet copied to clipboard. Press Escape to clear status.',
    failureLabel: 'Failed',
    failureTooltip: 'Failed (Esc to clear)',
    failureAria: 'Failed to copy code snippet (Press Escape to clear)',
    failureStatus: 'Failed to copy code snippet. Press Escape to clear status.'
  };

  var EMAIL_STRINGS = {
    successTooltip: 'Copied!',
    successAria: 'Email address copied to clipboard (Press Escape to clear)',
    successStatus: 'Email address copied to clipboard. Press Escape to clear status.',
    failureTooltip: 'Failed to copy',
    failureAria: 'Failed to copy email address (Press Escape to clear)',
    failureStatus: 'Failed to copy email address. Press Escape to clear status.'
  };

  function fallbackCopy(text, done) {
    var textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    try {
      textarea.select();
      var successful = document.execCommand('copy');
      done(successful);
    } catch {
      done(false);
    } finally {
      if (textarea.parentNode) textarea.parentNode.removeChild(textarea);
    }
  }

  function copy(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { done(true); },
        function () { fallbackCopy(text, done); }
      );
    } else {
      fallbackCopy(text, done);
    }
  }

  // Resting strings come from the markup the button ships with — captured
  // once at init, so markup stays their single source. aria is preserved as
  // null when the button ships without one, so resets never stamp "".
  function captureIdle(btn) {
    var label = btn.querySelector('.code-copy-label');
    var tooltip = btn.querySelector('.copy-tooltip');
    return {
      label: label ? label.textContent : null,
      tooltip: tooltip ? tooltip.textContent : '',
      aria: btn.hasAttribute('aria-label') ? btn.getAttribute('aria-label') : null
    };
  }

  function resetButton(btn) {
    var idle = idleStrings.get(btn);
    var statusEl = statusEls.get(btn);
    if (!idle) return;
    btn.classList.remove('copied');
    btn.classList.remove('success');
    var label = btn.querySelector('.code-copy-label');
    if (label && idle.label !== null) label.textContent = idle.label;
    var tooltip = btn.querySelector('.copy-tooltip');
    if (tooltip) tooltip.textContent = idle.tooltip;
    if (idle.aria === null) {
      btn.removeAttribute('aria-label');
    } else {
      btn.setAttribute('aria-label', idle.aria);
    }
    if (statusEl) statusEl.textContent = '';
    active.delete(btn);
  }

  function showResult(btn, s, statusEl, success) {
    var label = btn.querySelector('.code-copy-label');
    var nextLabel = success ? s.successLabel : s.failureLabel;
    if (label && nextLabel != null) {
      label.textContent = nextLabel;
    }
    var tooltip = btn.querySelector('.copy-tooltip');
    if (tooltip) {
      tooltip.textContent = success ? s.successTooltip : s.failureTooltip;
    }
    btn.setAttribute('aria-label', success ? s.successAria : s.failureAria);
    if (statusEl) {
      statusEl.textContent = success ? s.successStatus : s.failureStatus;
    }
    // The checkmark icon follows success only — a failed copy must not show
    // one. `copied` alone drives tooltip visibility and accent styling.
    btn.classList.add('copied');
    btn.classList.toggle('success', Boolean(success));
    active.add(btn);
  }

  function initCopyButton(btn, getText, s, statusEl) {
    idleStrings.set(btn, captureIdle(btn));
    statusEls.set(btn, statusEl || null);
    btn.addEventListener('click', function () {
      copy(getText(), function (success) {
        showResult(btn, s, statusEl, success);
        clearTimeout(timeouts.get(btn));
        var t = setTimeout(function () {
          timeouts.delete(btn);
          resetButton(btn);
        }, RESET_DELAY);
        timeouts.set(btn, t);
      });
    });
  }

  // Auto-init data-copy buttons (e.g. the contact email). An optional
  // data-copy-status attribute names the live region for announcements.
  function wireDataCopyButtons() {
    document.querySelectorAll('button[data-copy]').forEach(function (btn) {
      initCopyButton(
        btn,
        function () { return btn.getAttribute('data-copy') || ''; },
        EMAIL_STRINGS,
        document.getElementById(btn.getAttribute('data-copy-status') || '')
      );
    });
  }

  // Wrap post code blocks and inject a copy button on each.
  function initCodeCopyButtons() {
    document.querySelectorAll('.post-content pre').forEach(function (pre, index) {
      if (pre.closest('.code-block-wrapper')) return;
      pre.setAttribute('aria-label', 'Code snippet ' + (index + 1));
      var wrapper = document.createElement('div');
      wrapper.className = 'code-block-wrapper';
      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(pre);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy-btn';
      btn.setAttribute('aria-label', 'Copy code snippet to clipboard');
      btn.setAttribute('aria-keyshortcuts', 'Escape');

      var statusId = 'code-copy-status-' + index;
      var tooltipId = 'tooltip-' + index;
      btn.setAttribute('aria-describedby', tooltipId + ' ' + statusId);
      btn.innerHTML =
        COPY_ICON +
        CHECK_ICON +
        '<span class="code-copy-label">Copy</span>' +
        '<span class="copy-tooltip" role="tooltip" id="' + tooltipId + '">Copy snippet</span>' +
        '<span class="sr-only" aria-live="polite" id="' + statusId + '"></span>';

      wrapper.appendChild(btn);
      initCopyButton(
        btn,
        function () {
          var code = pre.querySelector('code');
          return code ? code.innerText : pre.innerText;
        },
        CODE_STRINGS,
        btn.querySelector('[aria-live="polite"]')
      );
    });
  }

  // Escape clears every active copy button; only claim the key when there is
  // something to clear, so dialogs and browser Escape behavior keep working.
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || active.size === 0) return;
    e.preventDefault();
    active.forEach(function (btn) {
      var t = timeouts.get(btn);
      if (t) clearTimeout(t);
      timeouts.delete(btn);
      resetButton(btn);
    });
    active.clear();
  });

  function init() {
    wireDataCopyButtons();
    initCodeCopyButtons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
