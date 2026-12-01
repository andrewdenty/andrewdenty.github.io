/* Andrew Denty — site interactions (loaded on every page)
   - Appearance: follows the system light/dark setting; the header toggle
     overrides it. A tiny inline script in each page's <head> applies a saved
     choice before first paint, so there's no flash.
   - Hover previews: pointing at a project shows its thumbnail in the panel
     to the right, always in the same place. Each row names its image in
     data-preview; the images load once the page is idle.
   - Email: clicking copies the address instead of opening a mail client.
   - Location: under "Copenhagen", the local time beside a dot the colour of
     the sky there; hover or tap swaps the time for the name of that sky.
*/
(function () {
  'use strict';

  /* ---------- Appearance ---------- */

  // Flipping the toggle saves the choice. Flipping it back so it matches the
  // system again forgets it, and the site goes back to following the system.
  var THEME_KEY = 'theme';
  var THEME_COLORS = { light: '#fdfdfd', dark: '#131316' }; // keep in step with site.css
  var root = document.documentElement;
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var themeToggle = document.querySelector('.theme-toggle');
  var themeLabel = document.querySelector('.theme-toggle-label');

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
    if (themeToggle) themeToggle.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    if (themeLabel) themeLabel.textContent = theme === 'dark' ? 'Light' : 'Dark';

    // Browser chrome (e.g. Safari's tab bar) should match the page.
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
      var scheme = (meta.getAttribute('media') || '').indexOf('dark') > -1 ? 'dark' : 'light';
      meta.setAttribute('content', THEME_COLORS[chosenTheme() || scheme]);
    });
  }

  function applyTheme(theme) {
    if (theme === systemTheme()) root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    syncThemeUI();
  }

  function setTheme(theme) {
    rememberTheme(theme === systemTheme() ? null : theme);

    if (document.startViewTransition && !reducedMotion.matches) {
      document.startViewTransition(function () { applyTheme(theme); });
      return;
    }

    root.setAttribute('data-theme-switching', '');
    applyTheme(theme);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.removeAttribute('data-theme-switching'); });
    });
  }

  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      setTheme(activeTheme() === 'dark' ? 'light' : 'dark');
    });
  }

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

  /* ---------- Hover previews ---------- */

  // Each project row names one thumbnail (data-preview). Pointing at the item,
  // or tabbing to it, shows that thumbnail in the panel to the right, always in
  // the same place. site.css does the fade and the gentle zoom.
  var panel = document.querySelector('.preview-panel');
  var frame = panel && panel.querySelector('.preview-frame');
  var previewRows = Array.prototype.slice.call(document.querySelectorAll('.item-row[data-preview]'));
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  var wideEnough = window.matchMedia('(min-width: 641px)');
  var activeThumb = null;

  function previewsWanted() {
    return canHover.matches && wideEnough.matches;
  }

  // Each thumbnail is made once, on first need, and kept in the frame.
  function thumbFor(row) {
    if (!row.previewThumb) {
      var img = document.createElement('img');
      img.className = 'preview-thumb';
      if (row.getAttribute('data-preview-kind') === 'logo') img.className += ' preview-thumb--logo';
      img.alt = '';
      img.decoding = 'async';
      img.src = row.getAttribute('data-preview');
      frame.appendChild(img);
      void img.offsetWidth; // settle its hidden state, so even the first show fades in
      row.previewThumb = img;
    }
    return row.previewThumb;
  }

  function showPreview(row) {
    if (!previewsWanted()) return;
    var thumb = thumbFor(row);
    if (activeThumb && activeThumb !== thumb) activeThumb.classList.remove('is-active');
    thumb.classList.add('is-active');
    activeThumb = thumb;
    panel.classList.add('is-active');
  }

  function hidePreview() {
    panel.classList.remove('is-active');
    if (activeThumb) activeThumb.classList.remove('is-active');
    activeThumb = null;
  }

  if (frame && previewRows.length) {
    previewRows.forEach(function (row) {
      var link = row.querySelector('.item');
      link.addEventListener('mouseenter', function () { showPreview(row); });
      link.addEventListener('mouseleave', hidePreview);
      // Keyboard users get the same preview as they tab through the list.
      link.addEventListener('focus', function () {
        if (link.matches(':focus-visible')) showPreview(row);
      });
      link.addEventListener('blur', hidePreview);
    });

    // Don't leave a preview showing when coming back to the page.
    window.addEventListener('pageshow', hidePreview);

    // Fetch the thumbnails once the page is idle, so the first hover is instant.
    var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 200); };
    var preload = function () {
      if (previewsWanted()) previewRows.forEach(thumbFor);
    };
    if (document.readyState === 'complete') {
      idle(preload);
    } else {
      window.addEventListener('load', function () { idle(preload); });
    }
  }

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
    var trailing = row && row.querySelector('.item-trailing');
    var status = row && row.querySelector('[role="status"]');
    var timer;

    link.addEventListener('click', function (event) {
      event.preventDefault();

      copyText(link.getAttribute('data-copy')).then(function () {
        // The fallback briefly moves focus; give it back so keyboard users keep their place.
        if (document.activeElement !== link) link.focus({ preventScroll: true });
        if (trailing) trailing.textContent = 'Copied';
        if (status) status.textContent = 'Email address copied';
        if (row) row.classList.add('is-copied');
        clearTimeout(timer);
        timer = setTimeout(function () {
          if (trailing) trailing.textContent = 'Copy';
          if (status) status.textContent = '';
          if (row) row.classList.remove('is-copied');
        }, 2000);
      }, function () {
        // Couldn't copy: open the mail app instead (the link is a mailto:).
        window.location.href = link.href;
      });
    });
  });

  /* ---------- Location sky ---------- */

  // Under the "Copenhagen" heading: the local time, beside a dot the colour of
  // the sky there right now (worked out from the height of the sun). Pointing
  // at the line, or tapping it on a phone, swaps the time for the name of that
  // sky. Without JavaScript the line stays hidden.
  var skyDot = document.querySelector('.location-sky');
  var skyLine = skyDot && skyDot.closest('.location');

  if (skyLine) {
    var RAD = Math.PI / 180;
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

    var skyName = skyLine.querySelector('.location-sky-name');
    var skyTime = skyLine.querySelector('.location-time');
    var skyTimeFormat = null;
    try {
      skyTimeFormat = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Copenhagen',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      });
    } catch (error) {
      skyTimeFormat = null; // no time zone support: show the sky without the time
    }

    // Where the sun is over Copenhagen. Formulas from SunCalc (Vladimir Agafonkin).
    var sunOverCopenhagen = function (date) {
      var days = date.valueOf() / 864e5 - 10957.5; // since midday, 1 January 2000
      var anomaly = RAD * (357.5291 + 0.98560028 * days);
      var centre = RAD * (1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) + 0.0003 * Math.sin(3 * anomaly));
      var longitude = anomaly + centre + RAD * 102.9372 + Math.PI;
      var tilt = RAD * 23.4397;
      var declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
      var rightAscension = Math.atan2(Math.sin(longitude) * Math.cos(tilt), Math.cos(longitude));
      var hourAngle = RAD * (280.16 + 360.9856235 * days + COPENHAGEN.longitude) - rightAscension;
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

    var updateSky = function () {
      var now = new Date();
      var sun = sunOverCopenhagen(now);
      skyDot.style.backgroundColor = skyColourFor(sun.height);
      if (skyName) skyName.textContent = skyNameFor(sun);
      if (skyTime && skyTimeFormat) skyTime.textContent = skyTimeFormat.format(now);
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

    // Phones can't hover, so a tap swaps the time and the name instead.
    // Without time zone support there's no time to show, so the name stays.
    var canHoverSky = window.matchMedia('(hover: hover)');
    if (!skyTimeFormat) skyLine.classList.add('is-showing-sky');
    skyLine.addEventListener('click', function () {
      if (skyTimeFormat && !canHoverSky.matches) skyLine.classList.toggle('is-showing-sky');
    });
  }
})();
