/* Andrew Denty — site interactions (loaded on every page)
   - Appearance: follows the system light/dark setting; the sky dot in the
     footer switches it. A tiny inline script in each page's <head>
     applies a saved choice before first paint, so there's no flash.
   - Email: clicking copies the address instead of opening a mail client.
   - Pointer badge: with a mouse or trackpad, a small circle of grey glass
     follows the pointer over outside links, with an arrow in it ("Copy"
     over Email).
   - Location: in the footer, Copenhagen's local time beside a dot the colour
     of the sky there (with the moon in it after dark); hover or tap swaps the
     time for the name of that sky and how far ahead of the visitor it is.
*/
(function () {
  'use strict';

  /* ---------- Appearance ---------- */

  // The switch is the sky dot in the footer: a click (or tap) flips light and
  // dark and saves the choice. Nothing says so, not even on hover; it's a
  // quiet extra. Flipping back to the system's own appearance forgets the
  // choice, and the site goes back to following the system.
  var THEME_KEY = 'theme';
  var THEME_COLORS = { light: '#fdfdfd', dark: '#131316' }; // keep in step with site.css
  var root = document.documentElement;
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var themeToggles = Array.prototype.slice.call(document.querySelectorAll('[data-theme-toggle]'));

  function otherTheme(theme) {
    return theme === 'dark' ? 'light' : 'dark';
  }

  function systemTheme() {
    return systemDark.matches ? 'dark' : 'light';
  }

  function chosenTheme() {
    var theme = root.getAttribute('data-theme');
    return theme === 'light' || theme === 'dark' ? theme : null;
  }

  function activeTheme() {
    return chosenTheme() || systemTheme();
  }

  function rememberTheme(theme) {
    try {
      if (theme) localStorage.setItem(THEME_KEY, theme);
      else localStorage.removeItem(THEME_KEY);
    } catch (error) {
      // Storage unavailable (e.g. some private modes): the choice lasts for this page only.
    }
  }

  function syncThemeUI() {
    var theme = activeTheme();

    // Screen readers hear where the switch goes: "Switch to dark mode".
    themeToggles.forEach(function (toggle) {
      toggle.setAttribute('aria-label', 'Switch to ' + otherTheme(theme) + ' mode');
    });

    // Browser chrome (e.g. Safari's tab bar) should match the page. Both
    // metas get the colour of the appearance showing, not just their own:
    // iPhone Safari 26 can tint its top bar from the one whose media doesn't
    // match (a dark bar over a light page), so neither may disagree. The
    // media pair in the HTML stays for when JavaScript is off.
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
      meta.setAttribute('content', THEME_COLORS[theme]);
    });
  }

  function applyTheme(theme) {
    if (theme === systemTheme()) root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    syncThemeUI();
  }

  // The cross-fade between light and dark, while it runs. It covers the page
  // for a moment, which the browser counts as the pointer leaving whatever it
  // was over (see Settled hover).
  var themeTransition = null;

  function setTheme(theme) {
    rememberTheme(theme === systemTheme() ? null : theme);

    if (document.startViewTransition && !reducedMotion.matches) {
      var transition = document.startViewTransition(function () { applyTheme(theme); });
      var done = function () {
        if (themeTransition === transition) themeTransition = null;
      };
      themeTransition = transition;
      transition.finished.then(done, done);
      return;
    }

    root.setAttribute('data-theme-switching', '');
    applyTheme(theme);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.removeAttribute('data-theme-switching'); });
    });
  }

  themeToggles.forEach(function (toggle) {
    toggle.addEventListener('click', function () {
      setTheme(otherTheme(activeTheme()));
    });
  });

  // Stay in step if the system appearance changes (e.g. at sunset)...
  systemDark.addEventListener('change', syncThemeUI);

  // ...or the theme is changed in another tab.
  window.addEventListener('storage', function (event) {
    if (event.key !== THEME_KEY) return;
    var theme = event.newValue;
    if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
    else root.removeAttribute('data-theme');
    syncThemeUI();
  });

  syncThemeUI();

  /* ---------- Nudge ---------- */

  // The site's small "done" signal (the motion is in site.css): something
  // just confirmed dims a little and rises back into place. Used when the
  // chosen reader on About is clicked again.
  function nudge(element) {
    element.classList.remove('is-nudged');
    void element.offsetWidth; // start again if it's still moving
    element.classList.add('is-nudged');
  }

  document.addEventListener('animationend', function (event) {
    if (event.animationName === 'nudge' || event.animationName === 'nudge-fade') {
      event.target.classList.remove('is-nudged');
    }
  });

  /* ---------- Copy email ---------- */

  // Older API, but it still works in places the async clipboard is blocked
  // (some in-app browsers, e.g. when the site is opened from LinkedIn).
  function legacyCopy(text) {
    var field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.top = '0';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    field.setSelectionRange(0, text.length);
    var copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    document.body.removeChild(field);
    return copied;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {
        if (!legacyCopy(text)) throw new Error('Copy failed');
      });
    }
    return legacyCopy(text) ? Promise.resolve() : Promise.reject(new Error('Copy failed'));
  }

  document.querySelectorAll('[data-copy]').forEach(function (link) {
    var row = link.closest('.item-row');
    var status = row && row.querySelector('[role="status"]');
    var timer;

    // With a mouse the badge says "Copied" (below). On a touch screen
    // "Copied" takes the word's place for 2 seconds (is-copied, site.css).
    link.addEventListener('click', function (event) {
      event.preventDefault();

      copyText(link.getAttribute('data-copy')).then(function () {
        // The fallback briefly moves focus; give it back so keyboard users keep their place.
        if (document.activeElement !== link) link.focus({ preventScroll: true });
        if (status) status.textContent = 'Email address copied';
        if (row) row.classList.add('is-copied');
        if (pointerBadge) pointerBadge.copied(link);
        clearTimeout(timer);
        timer = setTimeout(function () {
          if (status) status.textContent = '';
          if (row) row.classList.remove('is-copied');
        }, 2000);
      }, function () {
        // Couldn't copy: open the mail app instead (the link is a mailto:).
        window.location.href = link.href;
      });
    });
  });

  /* ---------- Pointer badge ---------- */

  // With a mouse or trackpad, pointing at an outside link brings up a small
  // circle of flat grey glass with an arrow in it, just above and to the
  // right of the pointer, and it follows the pointer on a light spring: a
  // touch of lag and a little overshoot (after philipreadman.com). Over Email
  // it reads "Copy", and "Copied" once clicked. From the keyboard it sits
  // just after the focused link (above it, in the footer). Touch screens get
  // no badge: there the arrows show beside the links, and Email says "Copied"
  // in its own place. The look is in site.css.
  var pointerBadge = null;

  (function () {
    var LINKS = 'a[target="_blank"], a[data-copy]';
    if (!document.querySelector(LINKS)) return;

    function linkFor(target) {
      if (!target || !target.closest) return null;
      return target.closest(LINKS);
    }

    var FROM_POINTER = { x: 18, y: 6 }; // its bottom-left corner, right of and above the pointer's tip
    var SPRING = { stiffness: 500, damping: 32 }; // catches up in about 150ms, overshoots ~4%
    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

    var badge = document.createElement('div');
    badge.className = 'pointer-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.setAttribute('data-mode', 'arrow');
    badge.innerHTML =
      '<div class="pointer-badge-body">' +
      '<svg viewBox="0 0 16 16" fill="none"><path d="M5 4.75h6.25V11M11.05 4.95 4.75 11.25" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '<span class="pointer-badge-text">Cop<span class="pointer-badge-end">y</span></span>' +
      '</div>';
    document.body.appendChild(badge);

    var body = badge.querySelector('.pointer-badge-body');
    var word = badge.querySelector('.pointer-badge-text');
    var ending = badge.querySelector('.pointer-badge-end');
    var position = { x: 0, y: 0 };
    var velocity = { x: 0, y: 0 };
    var goal = { x: 0, y: 0 };
    var frame = null;
    var lastTime = 0;
    var link = null; // the link it's showing for
    var source = null; // what brought it up: 'pointer', 'focus' or 'tap'
    var pointer = null; // where the mouse was last
    var hideTimer = null;
    var scrollTimer = null;
    var copyTimer = null;
    var copyDone = false; // "Copied" has had its 2 seconds
    var fading = false; // on its way out, but still in sight

    function isShowing() {
      return badge.classList.contains('is-visible');
    }

    function focusVisible(element) {
      try {
        return element.matches(':focus-visible');
      } catch (error) {
        return true; // no :focus-visible here, so count any focus
      }
    }

    function render() {
      badge.style.translate = position.x + 'px ' + position.y + 'px';
    }

    // The spring, worked out in small steps of time so it moves the same at
    // any frame rate.
    function step(time) {
      var elapsed = Math.min(0.064, Math.max(0, time - lastTime) / 1000);
      var steps = Math.max(1, Math.ceil(elapsed / 0.004));
      var dt = elapsed / steps;
      lastTime = time;
      for (var i = 0; i < steps; i++) {
        velocity.x += (SPRING.stiffness * (goal.x - position.x) - SPRING.damping * velocity.x) * dt;
        velocity.y += (SPRING.stiffness * (goal.y - position.y) - SPRING.damping * velocity.y) * dt;
        position.x += velocity.x * dt;
        position.y += velocity.y * dt;
      }
      var settled = Math.abs(goal.x - position.x) + Math.abs(goal.y - position.y) < 0.2 &&
        Math.abs(velocity.x) + Math.abs(velocity.y) < 4;
      if (settled) {
        position.x = goal.x;
        position.y = goal.y;
        velocity.x = velocity.y = 0;
      }
      render();
      frame = settled ? null : requestAnimationFrame(step);
    }

    // Sends its top-left corner to a spot: on the spring while it's in
    // sight (even fading out, so it travels on to the next link rather than
    // jumping), and straight there when it's appearing or with reduced motion.
    function moveTo(x, y) {
      // Never past the edge of the window.
      var width = parseFloat(body.style.width) || body.offsetWidth;
      x = Math.max(8, Math.min(x, window.innerWidth - width - 8));
      goal.x = Math.round(x);
      goal.y = Math.round(y);
      if ((isShowing() || fading) && !reducedMotion.matches) {
        if (!frame) {
          lastTime = performance.now();
          frame = requestAnimationFrame(step);
        }
        return;
      }
      cancelAnimationFrame(frame);
      frame = null;
      position.x = goal.x;
      position.y = goal.y;
      velocity.x = velocity.y = 0;
      render();
    }

    function followPointer(x, y) {
      moveTo(x + FROM_POINTER.x, y - FROM_POINTER.y - body.offsetHeight);
    }

    // From the keyboard (or a tap): just after the link, level with it. In
    // the footer the next link is in the way, so it sits just above.
    function besideLink(target) {
      var box = target.getBoundingClientRect();
      if (target.closest('.site-footer')) {
        var width = parseFloat(body.style.width) || body.offsetWidth;
        moveTo(box.left + box.width / 2 - width / 2, box.top - 8 - body.offsetHeight); // clear of the focus ring
        return;
      }
      moveTo(box.right + 8, box.top + box.height / 2 - body.offsetHeight / 2); // clear of the focus ring
    }

    // With the pointer it follows the pointer; from the keyboard (or a tap)
    // it sits beside the link.
    function place(target, x, y) {
      if (x === undefined) besideLink(target);
      else followPointer(x, y);
    }

    // As wide as what it shows (the arrow, or "Copy"), with the same space
    // either side.
    function fitWidth() {
      var padding = parseFloat(getComputedStyle(body).paddingLeft) || 0;
      var content = badge.getAttribute('data-mode') === 'copy' ? word.offsetWidth : 16; // the arrow's 16px
      body.style.width = Math.ceil(content + 2 * padding) + 'px';
    }

    function resetWord() {
      copyDone = false;
      ending.classList.remove('is-writing');
      ending.textContent = 'y';
      fitWidth();
    }

    // What the badge shows for a link.
    function setLink(target) {
      if (target === link) return;
      link = target;
      var mode = target.hasAttribute('data-copy') ? 'copy' : 'arrow';
      if (mode !== badge.getAttribute('data-mode')) {
        if (copyDone) resetWord(); // "Copied" goes once the badge moves off Email
        badge.setAttribute('data-mode', mode);
      }
      fitWidth();
    }

    function reveal() {
      clearTimeout(hideTimer);
      hideTimer = null;
      if (!isShowing()) {
        void badge.offsetWidth; // settle its size before it fades in
        badge.classList.add('is-visible');
      }
    }

    function hide() {
      clearTimeout(hideTimer);
      hideTimer = null;
      link = null;
      source = null;
      if (isShowing()) fading = true;
      badge.classList.remove('is-visible');
    }

    // A moment's wait before it goes, so crossing the gap between two links
    // doesn't flicker it off and on.
    function hideSoon() {
      if (isShowing() && !hideTimer) hideTimer = setTimeout(hide, 80);
    }

    function check(target, x, y) {
      var found = linkFor(target);
      if (found) {
        source = 'pointer';
        setLink(found);
        place(found, x, y);
        reveal();
      } else if (source === 'pointer' && isShowing()) {
        followPointer(x, y); // keeps up while it waits to go
        hideSoon();
      }
    }

    document.addEventListener('pointermove', function (event) {
      if (event.pointerType !== 'mouse' || !finePointer.matches) return;
      pointer = { x: event.clientX, y: event.clientY };
      check(event.target, pointer.x, pointer.y);
    }, { passive: true });

    root.addEventListener('pointerleave', function () {
      if (source === 'pointer') hide();
    });

    window.addEventListener('blur', hide);

    // Scrolling moves the page under a still pointer, so look again once it
    // stops. A badge beside a focused link moves with the link.
    window.addEventListener('scroll', function () {
      if (source === 'focus' && link) place(link);
      if (!pointer) return;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(function () {
        check(document.elementFromPoint(pointer.x, pointer.y), pointer.x, pointer.y);
      }, 60);
    }, { passive: true });

    document.addEventListener('focusin', function (event) {
      if (!finePointer.matches) return;
      var target = linkFor(event.target);
      if (!target || !focusVisible(target)) return;
      if (source === 'pointer' && link === target) return; // focus given back after a click
      source = 'focus';
      setLink(target);
      place(target);
      reveal();
    });

    document.addEventListener('focusout', function () {
      if (source === 'focus') hideSoon();
    });

    badge.addEventListener('transitionend', function (event) {
      if (event.propertyName !== 'opacity' || isShowing()) return;
      fading = false;
      if (copyDone) resetWord();
    });

    ending.addEventListener('animationend', function () {
      ending.classList.remove('is-writing');
    });

    function sync() {
      root.classList.toggle('has-pointer-badge', finePointer.matches);
      if (!finePointer.matches) hide();
    }

    sync();
    finePointer.addEventListener('change', sync);

    // Email's click handler (above) tells the badge once the address is
    // copied. "Copy" is rewritten in place as "Copied", and stays at least
    // 2 seconds; after that it turns back into "Copy" only once the badge
    // has moved off Email or faded, never in front of you.
    pointerBadge = {
      copied: function (target) {
        if (!finePointer.matches) return;
        if (link !== target || !isShowing()) {
          // A tap on a touch screen that also has a trackpad: show it beside Email.
          source = 'tap';
          setLink(target);
          place(target);
          reveal();
        }
        ending.textContent = 'ied';
        ending.classList.remove('is-writing');
        void ending.offsetWidth; // start again if it's still writing
        ending.classList.add('is-writing');
        fitWidth();
        copyDone = false;
        clearTimeout(copyTimer);
        copyTimer = setTimeout(function () {
          copyDone = true;
          if (source === 'tap') hide();
          else if (link !== target || !isShowing()) resetWord();
        }, 2000);
      }
    };
  })();

  /* ---------- Settled hover ---------- */

  // Opens something (adds a class) once the pointer settles on it: it has
  // moved only a few pixels since the last check, so sweeping across it on
  // the way somewhere else does nothing. It stays a moment after the pointer
  // leaves, so drifting just off the edge doesn't snap it shut. site.css does
  // the fading. Used by the About column and the footer's Copenhagen; taps on
  // phones are handled by each.
  var SETTLE_CHECK = 80; // ms between checks on the pointer
  var SETTLE_DISTANCE = 8; // px it may move between checks and still count as settled
  var LINGER = 200; // ms it stays open after the pointer leaves
  var canHover = window.matchMedia('(hover: hover)');

  function openWhenSettled(element, className) {
    var pointerX, pointerY, lastX, lastY, settleTimer, closeTimer;

    var isHoverPointer = function (event) {
      return canHover.matches && event.pointerType !== 'touch';
    };

    var trackPointer = function (event) {
      pointerX = event.clientX;
      pointerY = event.clientY;
    };

    var checkSettled = function () {
      if (Math.abs(pointerX - lastX) + Math.abs(pointerY - lastY) < SETTLE_DISTANCE) {
        element.removeEventListener('pointermove', trackPointer);
        element.classList.add(className);
      } else {
        lastX = pointerX;
        lastY = pointerY;
        settleTimer = setTimeout(checkSettled, SETTLE_CHECK);
      }
    };

    element.addEventListener('pointerenter', function (event) {
      if (!isHoverPointer(event)) return;
      clearTimeout(closeTimer);
      if (element.classList.contains(className)) return; // back within the linger
      lastX = pointerX = event.clientX;
      lastY = pointerY = event.clientY;
      element.addEventListener('pointermove', trackPointer);
      settleTimer = setTimeout(checkSettled, SETTLE_CHECK);
    });

    var closeSoon = function () {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(function () {
        element.classList.remove(className);
      }, LINGER);
    };

    element.addEventListener('pointerleave', function (event) {
      if (!isHoverPointer(event)) return;
      clearTimeout(settleTimer);
      element.removeEventListener('pointermove', trackPointer);
      // Switching light and dark (a click on the footer's sky dot) cross-fades
      // over the page, which reads as the pointer leaving. It hasn't, so wait
      // for the cross-fade, then close only if the pointer has really gone.
      // (Coming back, the browser says the pointer entered again, which keeps
      // it open.)
      if (themeTransition) {
        var unlessStillHere = function () {
          if (!element.matches(':hover')) closeSoon();
        };
        themeTransition.finished.then(unlessStillHere, unlessStillHere);
        return;
      }
      closeSoon();
    });
  }

  /* ---------- About: who's reading ---------- */

  // The About column offers four versions of the bio, one per kind of reader.
  // Pointing at the column shows the choices once the pointer settles (see
  // Settled hover above); picking one swaps the bio. site.css does the
  // fading. Phones can't hover, so there a tap on the column opens the
  // choices and a tap anywhere else closes them again.
  var aboutIntro = document.querySelector('.about-intro');
  var audienceOptions = Array.prototype.slice.call(document.querySelectorAll('[data-audience]'));

  if (aboutIntro && audienceOptions.length) {
    var audienceBios = Array.prototype.slice.call(aboutIntro.querySelectorAll('[data-audience-bio]'));
    var canHoverAbout = canHover;

    openWhenSettled(aboutIntro, 'is-open');

    var showAudience = function (audience) {
      audienceOptions.forEach(function (option) {
        option.setAttribute('aria-pressed', option.getAttribute('data-audience') === audience ? 'true' : 'false');
      });
      audienceBios.forEach(function (bio) {
        bio.classList.toggle('is-active', bio.getAttribute('data-audience-bio') === audience);
      });
    };

    // Clicking the reader already chosen nudges its bio, to show it's the
    // one loaded.
    audienceOptions.forEach(function (option) {
      option.addEventListener('click', function () {
        if (option.getAttribute('aria-pressed') !== 'true') {
          showAudience(option.getAttribute('data-audience'));
          return;
        }
        var bio = aboutIntro.querySelector('.about-bio.is-active');
        if (bio) nudge(bio);
      });
    });

    // A link can choose the reader: /?for=designers (or product, engineers,
    // everyone) opens the page on that version, so it can go straight to the
    // people it's for. It's set as the page opens, without the fade.
    var requested = '';
    try {
      requested = (new URLSearchParams(window.location.search).get('for') || '').toLowerCase();
    } catch (e) {}
    var isAudience = audienceOptions.some(function (option) {
      return option.getAttribute('data-audience') === requested;
    });
    if (isAudience && requested !== 'everyone') {
      audienceBios.forEach(function (bio) { bio.style.transition = 'none'; });
      showAudience(requested);
      void aboutIntro.offsetWidth; // apply the swap before the fades come back
      audienceBios.forEach(function (bio) { bio.style.transition = ''; });
    }

    aboutIntro.addEventListener('click', function (event) {
      if (canHoverAbout.matches || event.target.closest('[data-audience]')) return;
      aboutIntro.classList.toggle('is-open');
    });

    document.addEventListener('click', function (event) {
      if (!aboutIntro.contains(event.target)) aboutIntro.classList.remove('is-open');
    });
  }

  /* ---------- Location sky ---------- */

  // In the footer: Copenhagen's local time, beside a dot the colour of the sky
  // there right now (worked out from the height of the sun). After dark the
  // dot shows the moon, lit as much as the real one. Pointing at the line, or
  // tapping the words on a phone, swaps the time for the name of that sky,
  // then the moon's phase and how far ahead of (or behind) the visitor
  // Copenhagen is. A click on the dot switches light and dark (see
  // Appearance). Without JavaScript only "Copenhagen" shows.
  var skyDot = document.querySelector('.location-sky');
  var skyLine = skyDot && skyDot.closest('.location');
  var skyText = skyLine && (skyLine.querySelector('.location-text') || skyLine); // "Copenhagen" and the time

  if (skyLine) {
    var RAD = Math.PI / 180;
    var TILT = RAD * 23.4397; // of the Earth's axis
    var COPENHAGEN = { latitude: 55.6761, longitude: 12.5683 };

    // Sky colours by the sun's height in degrees; the dot blends between them.
    var SKY_COLOURS = [
      [-18, '#0b1026'], // night
      [-12, '#18204a'],
      [-6, '#343b73'], // blue hour
      [-3, '#6a4e86'],
      [0, '#d9735d'], // sunrise and sunset
      [3, '#ee9c5c'],
      [5.5, '#f1c493'], // pale gold, so gold to blue passes through haze, not grey
      [8, '#a9c9e2'],
      [20, '#78b4e6'],
      [45, '#4d9de6'] // high summer sun
    ];

    // The moon's lit side. It comes out as the sky darkens, fading in while
    // the sun goes from 6° to 10° below the horizon.
    var MOON_COLOUR = '#ebe5d5';
    var MOON_FADE = [-6, -10];

    var skyName = skyLine.querySelector('.location-sky-name');
    var skyTime = skyLine.querySelector('.location-time');
    var skyFooter = skyLine.closest('.site-footer');
    var skyNeighbours = skyFooter ? Array.prototype.slice.call(skyFooter.querySelectorAll('.contact')) : [];
    var skyTimeFormat = null;
    var skyDateFormat = null; // the full date and time there, to work out its offset from UTC
    try {
      skyTimeFormat = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Copenhagen',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      });
      skyDateFormat = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Copenhagen',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        hourCycle: 'h23'
      });
    } catch (error) {
      skyTimeFormat = skyDateFormat = null; // no time zone support: show the sky without the time
    }

    // Formulas for the sun and the moon from SunCalc (Vladimir Agafonkin).
    // Days count from midday, 1 January 2000.
    var daysSince2000 = function (date) {
      return date.valueOf() / 864e5 - 10957.5;
    };

    // Where the sun is among the stars.
    var sunAmongStars = function (days) {
      var anomaly = RAD * (357.5291 + 0.98560028 * days);
      var centre = RAD * (1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) + 0.0003 * Math.sin(3 * anomaly));
      var longitude = anomaly + centre + RAD * 102.9372 + Math.PI;
      return {
        declination: Math.asin(Math.sin(TILT) * Math.sin(longitude)),
        rightAscension: Math.atan2(Math.sin(longitude) * Math.cos(TILT), Math.cos(longitude))
      };
    };

    // Where the sun is over Copenhagen.
    var sunOverCopenhagen = function (days) {
      var sun = sunAmongStars(days);
      var declination = sun.declination;
      var hourAngle = RAD * (280.16 + 360.9856235 * days + COPENHAGEN.longitude) - sun.rightAscension;
      var latitude = RAD * COPENHAGEN.latitude;
      return {
        height: Math.asin(Math.sin(latitude) * Math.sin(declination) +
          Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle)) / RAD,
        morning: Math.sin(hourAngle) < 0, // still climbing towards midday
        nearMidnight: Math.cos(hourAngle) < -0.87, // within about two hours of it
        middayHeight: 90 - Math.abs(COPENHAGEN.latitude - declination / RAD),
        midnightHeight: COPENHAGEN.latitude + declination / RAD - 90
      };
    };

    // Where the moon is among the stars, and how far away it is (km).
    var moonAmongStars = function (days) {
      var anomaly = RAD * (134.963 + 13.064993 * days);
      var longitude = RAD * (218.316 + 13.176396 * days + 6.289 * Math.sin(anomaly));
      var latitude = RAD * 5.128 * Math.sin(RAD * (93.272 + 13.22935 * days));
      return {
        declination: Math.asin(Math.sin(latitude) * Math.cos(TILT) + Math.cos(latitude) * Math.sin(TILT) * Math.sin(longitude)),
        rightAscension: Math.atan2(Math.sin(longitude) * Math.cos(TILT) - Math.tan(latitude) * Math.sin(TILT), Math.cos(longitude)),
        distance: 385001 - 20905 * Math.cos(anomaly)
      };
    };

    // How much of the moon is lit (0 to 1), and how far it is through its
    // month (0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter).
    var moonPhase = function (days) {
      var SUN_DISTANCE = 149598000; // km
      var sun = sunAmongStars(days);
      var moon = moonAmongStars(days);
      var apart = sun.rightAscension - moon.rightAscension;
      var elongation = Math.acos(Math.sin(sun.declination) * Math.sin(moon.declination) +
        Math.cos(sun.declination) * Math.cos(moon.declination) * Math.cos(apart));
      var phaseAngle = Math.atan2(SUN_DISTANCE * Math.sin(elongation), moon.distance - SUN_DISTANCE * Math.cos(elongation));
      var waning = Math.atan2(Math.cos(sun.declination) * Math.sin(apart), Math.sin(sun.declination) * Math.cos(moon.declination) -
        Math.cos(sun.declination) * Math.sin(moon.declination) * Math.cos(apart)) > 0;
      return {
        lit: (1 + Math.cos(phaseAngle)) / 2,
        phase: 0.5 + (waning ? 0.5 : -0.5) * phaseAngle / Math.PI
      };
    };

    // Its name. Within a day of new, a quarter or full counts as that.
    var moonNameFor = function (phase) {
      var day = 1 / 29.53;
      if (phase < day || phase > 1 - day) return 'new moon';
      if (Math.abs(phase - 0.25) < day) return 'first quarter moon';
      if (Math.abs(phase - 0.5) < day) return 'full moon';
      if (Math.abs(phase - 0.75) < day) return 'last quarter moon';
      if (phase < 0.25) return 'waxing crescent';
      if (phase < 0.5) return 'waxing gibbous';
      if (phase < 0.75) return 'waning gibbous';
      return 'waning crescent';
    };

    // A picture of it for the dot: the lit part on a disc of radius 1, as seen
    // from the north. Waxing, the right side is lit; waning, the left. The
    // shadow's edge is half an ellipse, bowing towards the lit side while it's
    // a crescent and away from it once more than half is lit.
    var moonPictureFor = function (moon, colour) {
      var waxing = moon.phase < 0.5;
      var bow = Math.abs(1 - 2 * moon.lit).toFixed(3);
      var path = 'M0 -1A1 1 0 0 ' + (waxing ? 1 : 0) + ' 0 1' +
        'A' + bow + ' 1 0 0 ' + ((moon.lit > 0.5) === waxing ? 1 : 0) + ' 0 -1Z';
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 2 2">' +
        '<path fill="' + colour + '" d="' + path + '"/></svg>';
      return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    };

    // How far ahead of UTC Copenhagen's clocks are, in minutes (60 in winter,
    // 120 in summer).
    var copenhagenOffset = function (date) {
      var minute = Math.floor(date.valueOf() / 60000) * 60000;
      var clock = {};
      skyDateFormat.formatToParts(minute).forEach(function (part) {
        clock[part.type] = Number(part.value);
      });
      return (Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute) - minute) / 60000;
    };

    // "6 hours ahead of you", "1½ hours behind you", or nothing for anyone
    // already on Copenhagen time. Time zones differ in quarter hours.
    var timeDifferenceAt = function (date) {
      if (!skyDateFormat) return '';
      var minutes = copenhagenOffset(date) + date.getTimezoneOffset();
      var quarters = Math.round(Math.abs(minutes) / 15);
      if (!quarters) return '';
      var hours = Math.floor(quarters / 4);
      var part = ['', '¼', '½', '¾'][quarters % 4];
      var size = hours ? hours + part + (hours === 1 && !part ? ' hour' : ' hours') : quarters * 15 + ' minutes';
      return size + (minutes > 0 ? ' ahead of you' : ' behind you');
    };

    // A name for each part of the day, through the year.
    var skyNameFor = function (sun) {
      var height = sun.height;
      if (height >= 6) {
        if (sun.middayHeight < 20) return 'Low winter sun'; // roughly November to January
        if (height >= 20) return 'Sky blue';
        return sun.morning ? 'Morning light' : 'Long light';
      }
      if (height >= 1) return sun.morning ? 'Morning gold' : 'Golden hour';
      if (height >= -2) return sun.morning ? 'Sunrise' : 'Sunset';
      if (height >= -6) return sun.morning ? 'First light' : 'Afterglow';
      if (sun.nearMidnight && sun.midnightHeight > -12) return 'Light night'; // summer nights that never get dark
      if (height >= -12) return 'Blue hour';
      if (height >= -18) return sun.morning ? 'Before dawn' : 'Nightfall';
      return 'Night sky';
    };

    var mixColours = function (from, to, amount) {
      var mixed = '#';
      for (var i = 1; i < 7; i += 2) {
        var a = parseInt(from.slice(i, i + 2), 16);
        var b = parseInt(to.slice(i, i + 2), 16);
        var channel = Math.round(a + (b - a) * amount).toString(16);
        mixed += channel.length < 2 ? '0' + channel : channel;
      }
      return mixed;
    };

    var skyColourFor = function (height) {
      if (height <= SKY_COLOURS[0][0]) return SKY_COLOURS[0][1];
      for (var i = 1; i < SKY_COLOURS.length; i++) {
        var low = SKY_COLOURS[i - 1];
        var high = SKY_COLOURS[i];
        if (height <= high[0]) return mixColours(low[1], high[1], (height - low[0]) / (high[0] - low[0]));
      }
      return SKY_COLOURS[SKY_COLOURS.length - 1][1];
    };

    // The name reaches as far as Contact, or on a phone (where Contact has a
    // line of its own) the end of the line. Where there isn't room for all of
    // it, the moon's phase gives way first (the dot still shows it), then the
    // time difference.
    var canHoverSky = canHover;
    var skyNames = []; // each version of the name, as its parts
    var skyShown = '';

    // The name comes in a part at a time (site.css steps them in), so each
    // part has a span of its own. A hidden copy measures each version
    // against the room there is, without disturbing the one on show.
    var skyMeasure = null;
    if (skyName) {
      skyMeasure = document.createElement('span');
      skyMeasure.className = 'location-sky-measure';
      skyMeasure.setAttribute('aria-hidden', 'true');
      skyName.parentNode.appendChild(skyMeasure);
    }

    var showSkyName = function (parts) {
      var text = parts.join(', ');
      if (text === skyShown) return;
      skyShown = text;
      skyName.textContent = '';
      parts.forEach(function (part, index) {
        if (index) skyName.appendChild(document.createTextNode(' '));
        var span = document.createElement('span');
        span.textContent = part + (index < parts.length - 1 ? ',' : '');
        skyName.appendChild(span);
      });
    };

    var fitSkyName = function () {
      if (!skyName || !skyNames.length) return;
      var limit = Infinity;
      if (skyFooter) {
        var footer = getComputedStyle(skyFooter);
        var gap = parseFloat(footer.columnGap) || 0;
        var line = skyLine.getBoundingClientRect();
        limit = skyFooter.getBoundingClientRect().right - (parseFloat(footer.paddingRight) || 0);
        skyNeighbours.forEach(function (neighbour) {
          var box = neighbour.getBoundingClientRect();
          if (box.width && box.left > line.left && box.top < line.bottom && box.bottom > line.top) {
            limit = Math.min(limit, box.left - gap);
          }
        });
      }
      for (var i = 0; i < skyNames.length; i++) {
        skyMeasure.textContent = skyNames[i].join(', ');
        if (skyMeasure.getBoundingClientRect().right <= limit || i === skyNames.length - 1) {
          showSkyName(skyNames[i]);
          return;
        }
      }
    };

    var updateSky = function () {
      var now = new Date();
      var days = daysSince2000(now);
      var sun = sunOverCopenhagen(days);
      var colour = skyColourFor(sun.height);
      var moonlight = Math.min(1, (MOON_FADE[0] - sun.height) / (MOON_FADE[0] - MOON_FADE[1]));
      var moon = moonlight > 0 ? moonPhase(days) : null;
      skyDot.style.backgroundColor = colour;
      skyDot.style.backgroundImage = moon && moon.lit > 0.01 ? moonPictureFor(moon, mixColours(colour, MOON_COLOUR, moonlight)) : '';

      var sky = skyNameFor(sun);
      var phase = moon ? moonNameFor(moon.phase) : '';
      var difference = timeDifferenceAt(now);
      skyNames = [[sky, phase, difference], [sky, difference], [sky, phase], [sky]].map(function (parts) {
        return parts.filter(Boolean);
      });
      fitSkyName();
      // Without time zone support there's no time to show, so the name stands in for it.
      if (skyTime) skyTime.textContent = skyTimeFormat ? skyTimeFormat.format(now) : sky;
    };

    // Move on with the minute, and catch up when the tab comes back into view.
    var tickSky = function () {
      updateSky();
      setTimeout(tickSky, 60000 - (Date.now() % 60000) + 50);
    };
    tickSky();
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) updateSky();
    });

    // Fit the name again when the window changes size.
    var fitFrame;
    window.addEventListener('resize', function () {
      cancelAnimationFrame(fitFrame);
      fitFrame = requestAnimationFrame(fitSkyName);
    });

    // Pointing at the line, the dot included, swaps the time for the name
    // once the pointer settles, as on About, so passing on the way to the
    // bottom of the screen does nothing. Phones can't hover, so a tap on the
    // words swaps them instead (a tap on the dot switches light and dark),
    // and a tap anywhere else swaps them back. The words listen for the tap
    // rather than the whole line: as the dot's neighbour, not its parent,
    // they keep taps near the dot from being pulled onto it.
    openWhenSettled(skyLine, 'is-showing-sky');
    skyText.addEventListener('click', function () {
      if (skyTimeFormat && !canHoverSky.matches) skyLine.classList.toggle('is-showing-sky');
    });
    document.addEventListener('click', function (event) {
      if (!skyLine.contains(event.target)) skyLine.classList.remove('is-showing-sky');
    });
    canHoverSky.addEventListener('change', fitSkyName);
  }
})();
