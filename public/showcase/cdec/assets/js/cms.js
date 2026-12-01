/* ==========================================================================
   CDEC — content layer
   Loads saved text overrides from /api/content and applies them to the page.
   With ?edit=1 inside the editor frame it switches the page into edit mode.

   Overrides are keyed by a stable DOM path ("child indices") so the club can
   rewrite copy without touching HTML. Dynamic sections re-render themselves,
   so a MutationObserver re-applies saved text when that happens.
   ========================================================================== */

(function () {
  "use strict";

  var SKIP_TAGS = {
    HTML: 1, BODY: 1, HEAD: 1, SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1,
    SVG: 1, PATH: 1, CIRCLE: 1, RECT: 1, G: 1, IFRAME: 1, IMG: 1, INPUT: 1,
    TEXTAREA: 1, SELECT: 1, OPTION: 1, BUTTON: 0, CANVAS: 1, VIDEO: 1, AUDIO: 1,
    SOURCE: 1, BR: 1, HR: 1, NOSCRIPT: 1
  };

  // Tags that make an element a container rather than a line of text.
  var BLOCK_TAGS = {
    DIV: 1, P: 1, SECTION: 1, ARTICLE: 1, UL: 1, OL: 1, LI: 1, H1: 1, H2: 1,
    H3: 1, H4: 1, H5: 1, H6: 1, TABLE: 1, THEAD: 1, TBODY: 1, TR: 1, TD: 1,
    TH: 1, FORM: 1, HEADER: 1, FOOTER: 1, NAV: 1, ASIDE: 1, MAIN: 1,
    FIGURE: 1, FIGCAPTION: 1, BLOCKQUOTE: 1, PRE: 1, DETAILS: 1, SUMMARY: 1
  };

  var path = window.location.pathname.replace(/\/+$/, "");
  var slug = (function () {
    if (path === "" || path === "/index" || path === "/index.html") return "index";
    if (path.indexOf("/qr/") === 0) {
      var scenario = new URLSearchParams(window.location.search).get("s") || "qr1";
      if (["qr1", "qr2", "qr3"].indexOf(scenario) === -1) scenario = "qr1";
      return "qr-result-" + scenario;
    }
    var last = path.split("/").pop() || "index";
    return last.replace(/\.html$/, "");
  })();

  var editMode = /[?&]edit=1\b/.test(window.location.search) && window.parent !== window;

  var storedBlocks = {};     // key -> { h, o, href } from the server
  var baseline = new WeakMap(); // element -> { raw, norm } when editing started
  var linkBaseline = new WeakMap(); // <a> -> href when editing started
  var applying = false;
  var observer = null;

  /* --- DOM paths --------------------------------------------------------- */

  function keyFor(el) {
    var chain = [];
    var node = el;
    while (node && node !== document.body) {
      var parent = node.parentElement;
      if (!parent) return null;
      chain.unshift(Array.prototype.indexOf.call(parent.children, node));
      node = parent;
    }
    return chain.join("-");
  }

  function elementFor(key) {
    var parts = String(key).split("-");
    var node = document.body;
    for (var i = 0; i < parts.length; i++) {
      var index = Number(parts[i]);
      if (!node || !node.children || !node.children[index]) return null;
      node = node.children[index];
    }
    return node === document.body ? null : node;
  }

  /* --- editable detection ------------------------------------------------ */

  function hasBlockChild(el) {
    var kids = el.children;
    for (var i = 0; i < kids.length; i++) {
      if (BLOCK_TAGS[kids[i].tagName]) return true;
    }
    return false;
  }

  function editableCandidate(el) {
    if (!el.tagName || SKIP_TAGS[el.tagName] === 1) return false;
    if (el.hasAttribute("data-no-cms")) return false;
    if (el.closest(".badge, .skip-link, [data-no-cms]")) return false;
    if (!el.textContent || !el.textContent.trim()) return false;
    if (hasBlockChild(el)) return false;
    var html = el.innerHTML;
    if (/<(input|textarea|select|canvas|svg|iframe|img)/i.test(html)) return false;
    return true;
  }

  function editableElements() {
    var candidates = [];
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (node) {
        return editableCandidate(node)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP;
      }
    });
    var node = walker.nextNode();
    while (node) {
      candidates.push(node);
      node = walker.nextNode();
    }

    // Keep only the outermost editable block so a line of text is never
    // wrapped in a second, nested editor. Candidates arrive in document order,
    // so an ancestor is always seen before its descendants.
    var chosen = [];
    candidates.forEach(function (el) {
      var parent = el.parentElement;
      var nested = false;
      while (parent) {
        if (chosen.indexOf(parent) > -1) { nested = true; break; }
        parent = parent.parentElement;
      }
      if (!nested) chosen.push(el);
    });
    return chosen;
  }

  /* --- applying saved text ----------------------------------------------- */

  function applyBlocks() {
    if (applying) return;
    var keys = Object.keys(storedBlocks);
    if (!keys.length) return;
    applying = true;
    try {
      for (var i = 0; i < keys.length; i++) {
        var block = storedBlocks[keys[i]] || {};
        var el = elementFor(keys[i]);
        if (!el) continue;
        var html = block.h;
        if (typeof html === "string" && html && !sameText(el.innerHTML, html)) {
          el.innerHTML = html;
        }
        if (typeof block.href === "string" && block.href && el.getAttribute("href") !== block.href) {
          el.setAttribute("href", block.href);
        }
      }
    } finally {
      applying = false;
    }
  }

  function watchDynamicContent() {
    if (editMode || observer || !window.MutationObserver) return;
    observer = new MutationObserver(function () {
      if (applying) return;
      window.requestAnimationFrame(applyBlocks);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  /* --- edit mode --------------------------------------------------------- */

  var dirtyCount = 0;

  // The editor adds its own attributes, which show up in innerHTML. Strip them
  // before comparing so untouched text never counts as a change.
  function cleanHTML(el) {
    var clone = el.cloneNode(true);
    var marked = clone.querySelectorAll(".cms-editable, [contenteditable], .cms-link");
    for (var i = 0; i < marked.length; i++) {
      marked[i].classList.remove("cms-editable");
      marked[i].classList.remove("cms-link");
      marked[i].removeAttribute("contenteditable");
      marked[i].removeAttribute("spellcheck");
    }
    return cleanStr(clone.innerHTML);
  }

  function cleanStr(html) {
    return String(html)
      .replace(/\s+class="\s*"/g, "")
      .replace(/\s+contenteditable="[^"]*"/g, "")        .replace(/\s+spellcheck="[^"]*"/g, "");
  }

  // Page scripts sometimes rewrite text with a trailing non-breaking space or
  // different whitespace. Compare on a normalised copy so that is never saved
  // as if an editor had typed it.
  function sameText(a, b) {
    var norm = function (s) {
      return String(s)
        .replace(/&nbsp;/g, " ")
        .replace(/\u00a0/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    };
    return norm(a) === norm(b);
  }

  // Text comparison ignores how a link inside the block points, because link
  // addresses are saved separately, keyed by the link itself. Without this a
  // changed URL would also rewrite every block that contains that link.
  function neutralise(root) {
    var marked = root.querySelectorAll(".cms-editable, [contenteditable], .cms-link");
    for (var i = 0; i < marked.length; i++) {
      marked[i].classList.remove("cms-editable");
      marked[i].classList.remove("cms-link");
      marked[i].removeAttribute("contenteditable");
      marked[i].removeAttribute("spellcheck");
    }
    var links = root.querySelectorAll("[href]");
    for (var j = 0; j < links.length; j++) links[j].removeAttribute("href");
    return cleanStr(root.innerHTML);
  }

  function neutralHTML(el) {
    return neutralise(el.cloneNode(true));
  }

  // Every change the editor would save: rewritten text blocks plus new link
  // addresses. One entry per element, whether it carries text, a link or both.
  function changes() {
    var blocks = {};
    var els = editableElements();
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var before = baseline.get(el);
      if (before === undefined) continue;
      if (sameText(neutralHTML(el), before.norm)) continue;
      var key = keyFor(el);
      if (!key) continue;
      var previous = storedBlocks[key];
      blocks[key] = {
        h: cleanHTML(el),
        o: previous && previous.o ? previous.o : cleanStr(before.raw)
      };
    }

    var links = document.querySelectorAll("a[href]");
    for (var j = 0; j < links.length; j++) {
      var link = links[j];
      if (link.closest("[data-no-cms]")) continue;
      var was = linkBaseline.get(link);
      if (was === undefined) continue;
      var href = link.getAttribute("href") || "";
      if (href === was) continue;
      var linkKey = keyFor(link);
      if (!linkKey) continue;
      if (blocks[linkKey]) blocks[linkKey].href = href;
      else blocks[linkKey] = { href: href };
    }

    return blocks;
  }

  function markDirty() {
    var count = Object.keys(changes()).length;
    if (count !== dirtyCount) {
      dirtyCount = count;
      window.parent.postMessage({ cms: "dirty", count: count }, window.location.origin);
    }
  }

  /* --- link editing ------------------------------------------------------ */

  var dialog = null;
  var dialogLink = null;

  function buildDialog() {
    if (dialog) return dialog;
    dialog = document.createElement("div");
    dialog.className = "cms-dialog";
    dialog.hidden = true;
    dialog.innerHTML =
      '<form class="cms-dialog__panel">' +
      '<h2 class="cms-dialog__title">Change this link</h2>' +
      '<p class="cms-dialog__hint"></p>' +
      '<label class="cms-dialog__label">Link address' +
      '<input class="cms-dialog__input" type="text" autocomplete="off" spellcheck="false">' +
      "</label>" +
      '<p class="cms-dialog__error" hidden></p>' +
      '<div class="cms-dialog__actions">' +
      '<button type="button" class="cms-dialog__cancel btn btn--ghost">Cancel</button>' +
      '<button type="submit" class="cms-dialog__ok btn">Use this link</button>' +
      "</div></form>";
    document.body.appendChild(dialog);

    var input = dialog.querySelector(".cms-dialog__input");
    var error = dialog.querySelector(".cms-dialog__error");

    dialog.querySelector(".cms-dialog__cancel").addEventListener("click", closeDialog);
    dialog.querySelector("form").addEventListener("submit", function (event) {
      event.preventDefault();
      if (!dialogLink) return closeDialog();
      var value = input.value.trim();
      if (!value) {
        error.hidden = false;
        error.textContent = "Enter a web address, or cancel to leave it as it is.";
        return;
      }
      if (!/^(https?:\/\/|mailto:|tel:|\/|#|\.\.?\/)/i.test(value)) {
        error.hidden = false;
        error.textContent = "Start with https://, mailto:, tel: or a path like /get-involved.";
        return;
      }
      dialogLink.setAttribute("href", value);
      closeDialog();
      markDirty();
    });

    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) closeDialog();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && dialog && !dialog.hidden) {
        closeDialog();
        event.stopPropagation();
      }
    });

    return dialog;
  }

  function openLinkDialog(link) {
    var box = buildDialog();
    dialogLink = link;
    var href = link.getAttribute("href") || "";
    box.querySelector(".cms-dialog__hint").textContent =
      "Currently: " + (href || "no address") + "  \u2014  this link is on the " + slug + " page.";
    box.querySelector(".cms-dialog__error").hidden = true;
    var input = box.querySelector(".cms-dialog__input");
    input.value = href;
    box.hidden = false;
    window.setTimeout(function () {
      input.focus();
      input.select();
    }, 30);
  }

  function closeDialog() {
    if (dialog) dialog.hidden = true;
    dialogLink = null;
  }

  function collect() {
    return changes();
  }

  function startEditing() {
    var els = editableElements();

    // Record every baseline before touching the DOM.
    els.forEach(function (el) {
      if (!baseline.has(el)) baseline.set(el, { raw: el.innerHTML, norm: neutralHTML(el) });
    });

    // Links are edited by clicking them, so remember where each one points.
    Array.prototype.forEach.call(document.querySelectorAll("a[href]"), function (link) {
      if (link.closest("[data-no-cms]")) return;
      if (!linkBaseline.has(link)) linkBaseline.set(link, link.getAttribute("href") || "");
      link.classList.add("cms-link");
    });

    els.forEach(function (el) {
      el.setAttribute("contenteditable", "true");
      el.setAttribute("spellcheck", "true");
      el.classList.add("cms-editable");
      el.addEventListener("input", markDirty);
      el.addEventListener("blur", markDirty);
    });

    // Links must not navigate while editing; clicking one edits its address.
    document.addEventListener(
      "click",
      function (e) {
        var link = e.target.closest && e.target.closest("a");
        if (!link) return;
        e.preventDefault();
        if (link.closest("[data-no-cms]")) return;
        openLinkDialog(link);
      },
      true
    );

    document.body.classList.add("cms-editing");
    markDirty();

    // Keep the toolbar in sync even when a change is not announced by an
    // input event (pasting, drag-and-drop, IME composition, undo).
    window.setInterval(markDirty, 800);
  }

  window.CDEC_CMS = {
    page: slug,
    editMode: editMode,
    collect: collect,
    apply: applyBlocks,
    blocks: function () { return storedBlocks; }
  };

  window.addEventListener("message", function (event) {
    if (event.origin !== window.location.origin) return;
    if (!event.data || typeof event.data.cms !== "string") return;
    if (event.data.cms === "collect") {
      var blocks = collect();
      window.parent.postMessage(
        { cms: "blocks", page: slug, blocks: blocks, dirty: dirtyCount },
        window.location.origin
      );
    }
  });

  /* --- boot -------------------------------------------------------------- */

  function init() {
    // Let content.js/site.js and the tool scripts finish their first render.
    window.setTimeout(function () {
      fetch("/api/content?page=" + encodeURIComponent(slug), { credentials: "same-origin" })
        .then(function (res) {
          if (!res.ok) throw new Error("content " + res.status);
          return res.json();
        })
        .then(function (data) {
          storedBlocks = (data && data.blocks) || {};
          applyBlocks();
        })
        .catch(function () {
          storedBlocks = {}; // offline or not deployed: show the built-in copy
        })
        .then(function () {
          if (editMode) startEditing();
          else watchDynamicContent();
          try {
            window.parent.postMessage({ cms: "ready", page: slug, editMode: editMode }, window.location.origin);
          } catch (err) {
            /* not framed */
          }
        });
    }, 30);
  }

  if (document.readyState === "complete") init();
  else window.addEventListener("load", init);
})();
