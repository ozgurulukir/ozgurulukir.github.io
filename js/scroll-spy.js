/**
 * Homepage navigation behavior: section links in the nav move focus to
 * their target section (stamping tabindex="-1" on first use), and an
 * IntersectionObserver keeps aria-current on the nav link and brand whose
 * section is in view. Loaded by index.html only.
 */
(function () {
  'use strict';

  const navLinks = Array.from(document.querySelectorAll('.nav-list a')).filter(function (link) {
    return link.pathname === '/' && link.hash.length > 1;
  });
  const sections = navLinks.map(function (link) {
    return document.getElementById(link.hash.slice(1));
  }).filter(Boolean);

  navLinks.forEach(function (link) {
    link.addEventListener('click', function () {
      const targetId = link.hash.slice(1);
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        if (!targetEl.hasAttribute('tabindex')) {
          targetEl.setAttribute('tabindex', '-1');
        }
        targetEl.focus({ preventScroll: true });
      }
    });
  });

  if ('IntersectionObserver' in window && sections.length > 0) {
    let activeId = null;
    const brandLink = document.querySelector('.brand');
    const heroSection = document.getElementById('hero');
    const observeTargets = heroSection ? [heroSection].concat(sections) : sections;

    function updateActiveNav(id) {
      if (activeId === id) return;
      activeId = id;
      if (brandLink) {
        if (id && id !== 'hero') {
          brandLink.removeAttribute('aria-current');
        } else {
          brandLink.setAttribute('aria-current', 'page');
        }
      }
      navLinks.forEach(function (link) {
        if (link.hash === '#' + id) {
          link.setAttribute('aria-current', 'true');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    }

    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          updateActiveNav(entry.target.id);
        }
      });
    }, {
      rootMargin: '-20% 0px -50% 0px',
      threshold: 0
    });

    observeTargets.forEach(function (section) {
      observer.observe(section);
    });
  }
})();
