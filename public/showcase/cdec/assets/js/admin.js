/* ==========================================================================
   CDEC — editor shell
   Talks to the Worker at /api/* and drives the in-page editor inside the frame.
   ========================================================================== */

(function () {
  "use strict";

  var PAGES = [
    { slug: "index", url: "/", label: "Home", group: "Club pages" },
    { slug: "about", url: "/about", label: "About", group: "Club pages" },
    { slug: "history", url: "/history", label: "History", group: "Club pages" },
    { slug: "leadership", url: "/leadership", label: "Leadership", group: "Club pages" },
    { slug: "get-involved", url: "/get-involved", label: "Get Involved", group: "Club pages" },
    { slug: "phish-hub", url: "/phish-hub", label: "Phishing Hub", group: "Training tools" },
    { slug: "quiz", url: "/quiz", label: "Real or Fake quiz", group: "Training tools" },
    { slug: "spot-the-difference", url: "/spot-the-difference", label: "Spot the Difference", group: "Training tools" },
    { slug: "qr-check", url: "/qr-check", label: "QR checker", group: "Training tools" },
    { slug: "qr-result-qr1", url: "/qr/result?s=qr1", label: "Poster result", group: "QR scan results" },
    { slug: "qr-result-qr2", url: "/qr/result?s=qr2", label: "Parking result", group: "QR scan results" },
    { slug: "qr-result-qr3", url: "/qr/result?s=qr3", label: "Wi-Fi result", group: "QR scan results" }
  ];

  var loginView = document.getElementById("login-view");
  var appView = document.getElementById("app-view");
  var loginForm = document.getElementById("login-form");
  var passwordInput = document.getElementById("password");
  var loginError = document.getElementById("login-error");
  var loginSubmit = document.getElementById("login-submit");
  var pageList = document.getElementById("page-list");
  var frame = document.getElementById("frame");
  var statusEl = document.getElementById("status");
  var saveBtn = document.getElementById("save");
  var reloadBtn = document.getElementById("reload");
  var signoutBtn = document.getElementById("signout");

  var current = null;
  var dirty = 0;
  var pendingCollect = null;
  var collectTimer = null;

  /* --- helpers ---------------------------------------------------------- */

  function api(path, options) {
    return fetch(path, Object.assign({ credentials: "same-origin" }, options || {})).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        return { ok: res.ok, status: res.status, body: body };
      });
    });
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function updateSaveState() {
    saveBtn.disabled = dirty === 0;
    saveBtn.textContent = dirty > 0 ? "Save " + dirty + " change" + (dirty === 1 ? "" : "s") : "Save changes";
  }

  /* --- views ------------------------------------------------------------ */

  function showLogin(message) {
    appView.hidden = true;
    loginView.hidden = false;
    loginError.hidden = !message;
    if (message) loginError.textContent = message;
    window.setTimeout(function () { passwordInput.focus(); }, 50);
  }

  function showApp() {
    loginView.hidden = true;
    appView.hidden = false;
    if (!current) selectPage(PAGES[0]);
  }

  /* --- page list -------------------------------------------------------- */

  function buildList() {
    var groups = {};
    PAGES.forEach(function (page) {
      (groups[page.group] = groups[page.group] || []).push(page);
    });

    pageList.innerHTML = Object.keys(groups).map(function (name) {
      var items = groups[name].map(function (page) {
        return '<li><button type="button" class="admin-pages__link" data-slug="' + page.slug + '">' +
          page.label + "</button></li>";
      }).join("");
      return '<li class="admin-pages__group"><span>' + name + "</span><ul>" + items + "</ul></li>";
    }).join("");
  }

  function selectPage(page) {
    current = page;
    dirty = 0;
    updateSaveState();
    setStatus("Editing " + page.label);

    Array.prototype.forEach.call(pageList.querySelectorAll("[data-slug]"), function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-slug") === page.slug);
    });

    // The cache-buster keeps HTML and editor scripts current after a deploy.
    frame.src = page.url + (page.url.indexOf("?") > -1 ? "&" : "?") + "edit=1&_=" + Date.now();
  }

  /* --- frame messages --------------------------------------------------- */

  window.addEventListener("message", function (event) {
    if (event.origin !== window.location.origin) return;
    var data = event.data || {};

    if (data.cms === "dirty") {
      dirty = Number(data.count) || 0;
      updateSaveState();
      setStatus(dirty ? dirty + " unsaved change" + (dirty === 1 ? "" : "s") : "No unsaved changes");
    }

    if (data.cms === "blocks" && pendingCollect) {
      window.clearTimeout(collectTimer);
      pendingCollect(data.blocks || {});
      pendingCollect = null;
    }
  });

  function collectBlocks() {
    return new Promise(function (resolve) {
      pendingCollect = resolve;
      frame.contentWindow.postMessage({ cms: "collect" }, window.location.origin);
      collectTimer = window.setTimeout(function () {
        if (pendingCollect) {
          pendingCollect({});
          pendingCollect = null;
        }
      }, 4000);
    });
  }

  /* --- save ------------------------------------------------------------- */

  function save() {
    if (!current) return;
    saveBtn.disabled = true;
    setStatus("Saving…");

    collectBlocks().then(function (blocks) {
      if (!Object.keys(blocks).length) {
        setStatus("No changes to save");
        updateSaveState();
        return;
      }
      return api("/api/content?page=" + encodeURIComponent(current.slug), {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ blocks: blocks })
      }).then(function (res) {
        if (res.status === 401) {
          showLogin("Your session expired. Sign in again to save.");
          return;
        }
        if (!res.ok) {
          setStatus(res.body.error || "Could not save");
          updateSaveState();
          return;
        }
        dirty = 0;
        updateSaveState();
        setStatus("Saved — reloading page");
        window.setTimeout(function () { selectPage(current); }, 400);
      });
    }).catch(function () {
      setStatus("Could not reach the server");
      updateSaveState();
    });
  }

  /* --- boot ------------------------------------------------------------- */

  buildList();

  api("/api/session").then(function (res) {
    if (res.body && res.body.authenticated) {
      showApp();
      return;
    }
    showLogin(res.body && res.body.configured === false
      ? "The editor is not configured yet. An administrator must set the team password."
      : "");
  }).catch(function () {
    showLogin("Could not reach the server.");
  });

  loginForm.addEventListener("submit", function (event) {
    event.preventDefault();
    loginError.hidden = true;
    loginSubmit.disabled = true;
    loginSubmit.textContent = "Signing in…";

    api("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: passwordInput.value })
    }).then(function (res) {
      if (res.ok) {
        passwordInput.value = "";
        showApp();
        return;
      }
      showLogin(res.body.error || "That password is not correct.");
    }).catch(function () {
      showLogin("Could not reach the server.");
    }).then(function () {
      loginSubmit.disabled = false;
      loginSubmit.textContent = "Sign in";
    });
  });

  pageList.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-slug]");
    if (!btn) return;
    var page = PAGES.filter(function (p) { return p.slug === btn.getAttribute("data-slug"); })[0];
    if (!page) return;
    if (dirty > 0 && !window.confirm("Discard your unsaved changes?")) return;
    selectPage(page);
  });

  saveBtn.addEventListener("click", save);
  reloadBtn.addEventListener("click", function () {
    if (dirty > 0 && !window.confirm("Discard your unsaved changes?")) return;
    if (current) selectPage(current);
  });

  signoutBtn.addEventListener("click", function () {
    api("/api/logout", { method: "POST" }).then(function () {
      current = null;
      dirty = 0;
      frame.src = "about:blank";
      showLogin("");
    });
  });

  // Escape leaves the current text block instead of leaving the page.
  document.addEventListener("keydown", function (event) {
    var active = document.activeElement;
    if (event.key === "Escape" && active && active.isContentEditable) {
      active.blur();
      event.preventDefault();
    }
  });

  // Ctrl/Cmd+S saves.
  document.addEventListener("keydown", function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      save();
    }
  });

  window.addEventListener("beforeunload", function (event) {
    if (dirty > 0) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
})();
