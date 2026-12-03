/* ==========================================================================
   Lightbox — click an image on a project page to see it larger.

   Every image in an exhibit (.exhibit-media) or an article figure
   (.article-media), unless it's a link, opens in a dialog the colour of the
   page, fitted to the window (styles in lightbox.css). Click anywhere or press Escape to close;
   Previous and Next, or the arrow keys, step through the page's images in
   order. Along the top, where the site's name is on every page, the project
   the picture belongs to (the nearest h2 above it) and which of its
   pictures this is; along the bottom, its caption: the matching line of the
   exhibit's captions (.exhibit-captions), or the figure's figcaption.

   Where the View Transitions API is supported, the picture grows out of its
   place on the page and settles back into it on closing. With reduced
   motion the page only cross-fades. Elsewhere it simply appears.
   ========================================================================== */

(function () {
  'use strict';

  // A picture inside a link is the way in to somewhere else (an exhibit's
  // case study), so it's left to its link.
  var thumbs = Array.prototype.slice.call(
    document.querySelectorAll('.exhibit-media img, .article-media img')
  ).filter(function (img) { return !img.closest('a'); });
  if (!thumbs.length || typeof HTMLDialogElement !== 'function') return;

  var root = document.documentElement;
  var header = document.querySelector('.site-header');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var headings = Array.prototype.slice.call(document.querySelectorAll('main h2'));

  // Each picture belongs to the project (or chapter) whose heading is the
  // nearest above it. A heading made of spans ("Reviews", then its years)
  // gives its first; any other gives its whole text.
  function titleFor(img) {
    var title = '';
    headings.forEach(function (heading) {
      if (heading.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING) {
        title = (heading.querySelector('span') || heading).textContent.trim();
      }
    });
    return title;
  }

  // An exhibit's plates are captioned in order in its label; an article's
  // figure has its own figcaption (shared by the images in it).
  function captionFor(img) {
    var exhibit = img.closest('.exhibit');
    var caption = null;
    if (exhibit) {
      var plates = Array.prototype.slice.call(exhibit.querySelectorAll('.exhibit-media img'));
      caption = exhibit.querySelectorAll('.exhibit-captions li')[plates.indexOf(img)];
    } else if (img.closest('figure')) {
      caption = img.closest('figure').querySelector('figcaption');
    }
    return caption ? caption.textContent.trim() : '';
  }

  var items = thumbs.map(function (img) {
    return { img: img, title: titleFor(img), caption: captionFor(img) };
  });

  items.forEach(function (item) {
    var set = items.filter(function (other) { return other.title === item.title; });
    item.n = set.indexOf(item) + 1;
    item.of = set.length;
  });

  var dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.tabIndex = -1; // so it can take focus itself (see open)
  dialog.setAttribute('aria-labelledby', 'lightbox-place');
  dialog.setAttribute('aria-describedby', 'lightbox-caption');
  dialog.innerHTML =
    '<div class="lightbox-bar">' +
      '<p class="lightbox-place" id="lightbox-place">' +
        '<span class="lightbox-title"></span> <span class="lightbox-count"></span>' +
      '</p>' +
      '<button class="lightbox-close" type="button">Close</button>' +
    '</div>' +
    '<img class="lightbox-image" alt="">' +
    '<div class="lightbox-bar">' +
      '<p class="lightbox-caption" id="lightbox-caption"></p>' +
      '<div class="lightbox-steps">' +
        '<button class="lightbox-step" type="button" data-step="-1">Previous</button>' +
        '<button class="lightbox-step" type="button" data-step="1">Next</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(dialog);

  var picture = dialog.querySelector('.lightbox-image');
  var title = dialog.querySelector('.lightbox-title');
  var count = dialog.querySelector('.lightbox-count');
  var caption = dialog.querySelector('.lightbox-caption');
  dialog.querySelector('.lightbox-steps').hidden = items.length < 2;

  var current = -1;
  var busy = false;

  function show(index) {
    var item = items[index];
    var img = item.img;
    current = index;
    // The thumbnail's width and height give the picture its shape before
    // it has loaded.
    ['width', 'height'].forEach(function (size) {
      if (img.hasAttribute(size)) picture.setAttribute(size, img.getAttribute(size));
      else picture.removeAttribute(size);
    });
    picture.src = img.currentSrc || img.src;
    picture.alt = img.alt;
    picture.classList.toggle('is-screen', img.classList.contains('is-screen'));
    title.textContent = item.title;
    count.textContent = item.of > 1 ? item.n + ' of ' + item.of : '';
    caption.textContent = item.caption;
  }

  // Wait, briefly, for a new picture to be ready, so it never shows half
  // drawn.
  function ready() {
    var decoded = picture.decode ? picture.decode().catch(function () {}) : Promise.resolve();
    var enough = new Promise(function (resolve) { setTimeout(resolve, 1500); });
    return Promise.race([decoded, enough]);
  }

  // The picture and its place on the page share a name during a transition,
  // so the browser can move one into the other. Not with reduced motion.
  function name(element, value) {
    element.style.viewTransitionName = value && !still.matches ? value : '';
  }

  // Make a change as a view transition where supported, one at a time.
  function change(update) {
    if (!document.startViewTransition) {
      update();
      return Promise.resolve();
    }
    busy = true;
    root.classList.add('is-lightboxing');
    return document.startViewTransition(update).finished
      .catch(function () {})
      .then(function () {
        busy = false;
        root.classList.remove('is-lightboxing');
      });
  }

  // Keep the current picture's place on the page in view behind the
  // lightbox, so that closing settles it back where it belongs.
  function reveal(img) {
    var box = img.getBoundingClientRect();
    var top = header ? header.offsetHeight : 0;
    if (box.top < top || box.bottom > window.innerHeight) {
      img.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }

  function open(index) {
    if (busy || dialog.open) return;
    var thumb = items[index].img;
    name(thumb, 'lightbox');
    change(function () {
      name(thumb, '');
      show(index);
      dialog.showModal();
      // The dialog takes focus rather than Close, its first button, so the
      // arrow keys step straight away and nothing shows a focus ring until
      // Tab moves onto a button.
      dialog.focus();
      name(picture, 'lightbox');
      return ready();
    });
  }

  function close() {
    if (busy || !dialog.open) return;
    var thumb = items[current].img;
    change(function () {
      name(picture, '');
      dialog.close();
      name(thumb, 'lightbox');
      thumb.focus({ preventScroll: true });
    }).then(function () {
      name(thumb, '');
    });
  }

  function step(by) {
    if (busy || !dialog.open) return;
    var index = (current + by + items.length) % items.length;
    change(function () {
      show(index);
      reveal(items[index].img);
      return ready();
    });
  }

  items.forEach(function (item, index) {
    var img = item.img;
    img.classList.add('is-zoomable');
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-haspopup', 'dialog');
    // A mounted picture sits on a plate larger than itself. Pointing
    // anywhere on the plate shows its number, so a click anywhere on it
    // opens the picture.
    var plate = img.closest('.plate') || img;
    plate.classList.add('is-zoomable');
    plate.addEventListener('click', function () { open(index); });
    img.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open(index);
      }
    });
  });

  // Previous and Next step; a click anywhere else closes.
  dialog.addEventListener('click', function (event) {
    var button = event.target.closest('[data-step]');
    if (button) step(Number(button.getAttribute('data-step')));
    else close();
  });

  dialog.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      step(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      step(-1);
    }
  });

  // Escape closes the same way as a click, rather than all at once.
  dialog.addEventListener('cancel', function (event) {
    event.preventDefault();
    close();
  });

  // If the browser closes it anyway, leave nothing behind.
  dialog.addEventListener('close', function () {
    name(picture, '');
  });
})();
