/**
 * Back-to-top control in the shared footer: scrolls to the header, moves
 * focus there for keyboard and screen-reader users, and announces the jump
 * on the polite status region. Loaded from the base layout on every page.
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
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({
        top: 0,
        behavior: prefersReduced ? 'auto' : 'smooth'
      });
      topHeader.focus({ preventScroll: true });
      if (topStatus) {
        topStatus.textContent = 'Navigated to top of page';
        clearTimeout(statusTimeout);
        statusTimeout = setTimeout(function () {
          topStatus.textContent = '';
        }, 3000);
      }
    });
  }
})();
