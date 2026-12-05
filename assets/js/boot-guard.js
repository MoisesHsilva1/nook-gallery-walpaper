
(function () {
  'use strict';

  if (window.location.protocol !== 'file:') {
    return;
  }

  var app = document.getElementById('app');
  var notice = document.getElementById('origem-file');

  if (app) {
    app.hidden = true;
    app.setAttribute('aria-busy', 'false');
  }

  if (notice) {
    notice.hidden = false;
  }
})();
