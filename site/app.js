(function () {
  var REPO = 'dewinceena/pokopuff';
  var BASE_DL = 'https://github.com/' + REPO + '/releases/latest/download/';

  function detectOS() {
    var ua = (navigator.userAgent || '').toLowerCase();
    var platform = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '').toLowerCase();
    var combined = platform + ' ' + ua;
    if (combined.indexOf('win') !== -1) return 'windows';
    if (combined.indexOf('mac') !== -1 && combined.indexOf('iphone') === -1 && combined.indexOf('ipad') === -1) return 'macos';
    return 'linux';
  }

  function applyHeroCTA(os) {
    var cta = document.getElementById('hero-primary-cta');
    var label = document.getElementById('hero-primary-label');
    var note = document.getElementById('hero-platform-note');
    if (!cta || !label) return;

    if (os === 'windows') {
      cta.href = BASE_DL + 'Pokopuff-windows-portable.exe';
      label.textContent = 'Download for Windows (.exe)';
      if (note) {
        note.textContent = 'Windows 10 & 11 · Portable zero-install .exe · Also available for Linux';
      }
    } else if (os === 'macos') {
      cta.href = 'https://github.com/' + REPO + '/issues';
      label.textContent = 'Track macOS Support';
      if (note) {
        note.textContent = 'Currently available for Linux (Wayland/X11) & Windows 10/11 · Vote for macOS in Issues';
      }
    } else {
      cta.href = BASE_DL + 'Pokopuff-linux-x86_64.AppImage';
      label.textContent = 'Download for Linux (AppImage)';
      if (note) {
        note.textContent = 'Linux (Wayland / Hyprland / X11) · Zero-sudo AppImage & .deb (AUR coming soon) · Also for Windows 10/11';
      }
    }
  }

  function activateTab(os) {
    var tabs = document.querySelectorAll('[data-os-tab]');
    var panels = document.querySelectorAll('[data-os-panel]');
    tabs.forEach(function (tab) {
      var isMatch = tab.getAttribute('data-os-tab') === os;
      tab.classList.toggle('active', isMatch);
      tab.setAttribute('aria-selected', String(isMatch));
    });
    panels.forEach(function (panel) {
      var isMatch = panel.getAttribute('data-os-panel') === os;
      panel.classList.toggle('active', isMatch);
    });
  }

  var detected = detectOS();
  applyHeroCTA(detected);
  activateTab(detected);

  document.querySelectorAll('[data-os-tab]').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var os = tab.getAttribute('data-os-tab');
      if (os) activateTab(os);
    });
  });

  // Theme toggle
  var toggleBtn = document.getElementById('theme-toggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', function () {
      var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      var next = isDark ? 'light' : 'dark';
      if (next === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
      }
      try {
        localStorage.setItem('pokopuff-site-theme', next);
      } catch (e) {}
    });
  }

  // Copy to clipboard buttons
  document.querySelectorAll('[data-copy-target]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-copy-target');
      var el = id ? document.getElementById(id) : null;
      if (!el) return;
      var text = el.textContent || '';
      var orig = btn.textContent;

      function markCopied() {
        btn.textContent = 'Copied!';
        btn.classList.add('copied');
        setTimeout(function () {
          btn.textContent = orig;
          btn.classList.remove('copied');
        }, 1600);
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(markCopied).catch(function () {});
      } else {
        var area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        try {
          document.execCommand('copy');
          markCopied();
        } catch (e) {}
        document.body.removeChild(area);
      }
    });
  });

  // Optional non-blocking GitHub Releases latest version badge
  var versionText = document.getElementById('version-text');
  if (versionText && typeof fetch === 'function') {
    fetch('https://api.github.com/repos/' + REPO + '/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        if (data && typeof data.tag_name === 'string' && data.tag_name.length > 0) {
          versionText.textContent = data.tag_name;
        }
      })
      .catch(function () {
        // Keep graceful fallback version label
      });
  }
})();
