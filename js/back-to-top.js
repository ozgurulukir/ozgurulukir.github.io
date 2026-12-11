/**
 * Back-to-top control in the shared footer: scrolls to the header, moves
 * focus there for keyboard and screen-reader users, and announces the jump
 * on the polite status region. The announcement string ships in the
 * markup (data-status-message on the status region), localized by the
 * build — this script owns no strings. Scroll motion is owned by CSS: the
 * global prefers-reduced-motion gate forces instant scrolling and the
 * no-preference gate keeps it smooth, and a two-argument scrollTo defers
 * to that cascade. Loaded from the base layout on every page.
 */
(function () {
  'use strict';

  var backToTop = document.querySelector('.back-to-top');
  var topHeader = document.getElementById('top');
  var topStatus = document.getElementById('back-to-top-status');
  var statusTimeout;
  if (backToTop && topHeader) {
    backToTop.addEventListener('click', function (e) {
      e.preventDefault();
      window.scrollTo(0, 0);
      topHeader.focus({ preventScroll: true });
      if (topStatus) {
        topStatus.textContent = topStatus.getAttribute('data-status-message');
        clearTimeout(statusTimeout);
        statusTimeout = setTimeout(function () {
          topStatus.textContent = '';
        }, 3000);
      }
    });
  }
})();
