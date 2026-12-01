/* ==========================================================================
   CDEC — shared site behaviour
   Depends on: assets/js/content.js (window.CDEC)
   ========================================================================== */

(function () {
  "use strict";

  const D = window.CDEC;

  /* --- Utilities ------------------------------------------------------- */

  // Escape untrusted strings before putting them into innerHTML.
  function esc(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // A small "Placeholder" badge used wherever stand-in content appears.
  function phBadge(label) {
    return '<span class="badge badge--ph" title="Stand-in content — replace before publishing">' +
           esc(label || "Placeholder") + "</span>";
  }

  // Wrap stand-in text in the dotted placeholder treatment.
  function ph(text, isPlaceholder) {
    if (isPlaceholder) return '<span class="ph" title="Placeholder — replace before publishing">' + esc(text) + "</span>";
    return esc(text);
  }

  function initialsFrom(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "—";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* --- Header / footer -------------------------------------------------- */

  function initNav() {
    const toggle = $(".nav-toggle");
    const nav = $("#site-nav");
    if (!toggle || !nav) return;

    toggle.addEventListener("click", function () {
      const open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });

    // Close the menu after tapping a link on mobile.
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  function initYear() {
    $$("[data-year]").forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  /* --- Content injection from content.js -------------------------------- */

  // Fill every element carrying data-org="field" with the matching value.
  function initOrgFields() {
    $$("[data-org]").forEach(function (el) {
      const key = el.getAttribute("data-org");
      const value = D.org[key];
      if (value === undefined) return;

      const isPh = D.org[key.replace(/([A-Z].*)$/, "") + "IsPlaceholder"] ||
                   D.org[key + "IsPlaceholder"];

      if (key === "meetingDay" || key === "meetingTime" || key === "meetingPlace") {
        el.innerHTML = ph(value, false); // rendered as a combined block instead
        return;
      }
      el.innerHTML = ph(value, !!isPh);
    });
  }

  // Meeting line: "[day] at [time] · [place]"
  function initMeeting() {
    $$("[data-meeting]").forEach(function (el) {
      const day = D.org.meetingDay, time = D.org.meetingTime, place = D.org.meetingPlace;
      el.innerHTML =
        '<span class="ph">' + esc(day) + "</span> at " +
        '<span class="ph">' + esc(time) + "</span> &middot; " +
        '<span class="ph">' + esc(place) + "</span> " +
        phBadge("Placeholder");
    });
  }

  // GroupMe button: real link if configured, otherwise a disabled state.
  function initGroupme() {
    $$("[data-groupme]").forEach(function (el) {
      const has = !!(D.org.groupmeUrl && D.org.groupmeUrl.trim());
      if (has) {
        el.innerHTML = '<a class="btn btn--primary" href="' + esc(D.org.groupmeUrl) +
          '" target="_blank" rel="noopener noreferrer">Join the club GroupMe</a>';
      } else {
        el.innerHTML =
          '<span class="btn btn--ghost" aria-disabled="true" title="Add a GroupMe link in assets/js/content.js">' +
          "GroupMe link coming soon</span> " + phBadge("Add link");
      }
    });
  }

  // Leadership roster.
  function initLeadership() {
    const grid = $("#leadership-grid");
    if (!grid) return;

    grid.innerHTML = D.leadership.map(function (p) {
      const contact = p.contact
        ? '<p class="person__contact">' + esc(p.contact) + "</p>"
        : '<p class="person__contact">' + ph("[contact method]", p.contactIsPlaceholder !== false) + "</p>";

      return '' +
        '<article class="card person' + (p.isPlaceholder ? " card--red" : "") + '">' +
          '<div class="person__photo">' + esc(p.initials || initialsFrom(p.name)) + "</div>" +
          '<h3 class="person__name">' + esc(p.name) + "</h3>" +
          '<p class="person__role">' + esc(p.role) + "</p>" +
          (p.isPlaceholder ? '<p class="mb-4">' + phBadge("Placeholder") + "</p>" : "") +
          '<p class="person__bio">' + esc(p.bio) + "</p>" +
          contact +
        "</article>";
    }).join("");
  }

  // Video cards. A blank youtubeId renders a designed placeholder tile.
  function initVideos() {
    const host = $("#video-grid");
    if (!host) return;

    host.innerHTML = D.videos.map(function (v, i) {
      const frame = v.youtubeId
        ? '<iframe src="https://www.youtube-nocookie.com/embed/' + esc(v.youtubeId) +
          '" title="' + esc(v.title) + '" loading="lazy" allowfullscreen ' +
          'allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe>'
        : '<div class="video__placeholder">' +
            '<div>' +
              '<div class="video__play" aria-hidden="true">&#9654;</div>' +
              '<p class="strong" style="color:#fff">Video slot ' + (i + 1) + ' — not yet added</p>' +
              '<p>Paste a YouTube ID into <code>assets/js/content.js</code> to embed the real video here.</p>' +
            "</div>" +
          "</div>";

      return '' +
        '<article class="video">' +
          '<div class="video__frame">' + frame + "</div>" +
          '<div class="video__meta">' +
            '<h3>' + esc(v.title) + "</h3>" +
            (v.isPlaceholder ? '<p class="mb-4">' + phBadge("Placeholder") + "</p>" : "") +
            "<p>" + esc(v.blurb) + "</p>" +
          "</div>" +
        "</article>";
    }).join("");
  }

  // Report-an-email steps.
  function initReportSteps() {
    const host = $("#report-steps");
    if (!host) return;
    host.innerHTML = D.reportSteps.map(function (s, i) {
      return '' +
        '<article class="card">' +
          '<div class="card__icon">' + (i + 1) + "</div>" +
          "<h3>" + esc(s.title) + "</h3>" +
          "<p>" + esc(s.body) + "</p>" +
        "</article>";
    }).join("");
  }

  // Red-flag guide.
  function initRedFlags() {
    const host = $("#red-flag-guide");
    if (!host) return;
    host.innerHTML = D.redFlagGuide.map(function (f, i) {
      return '' +
        '<article class="card card--red">' +
          '<div class="card__icon">' + (i + 1) + "</div>" +
          "<h3>" + esc(f.title) + "</h3>" +
          "<p>" + esc(f.body) + "</p>" +
        "</article>";
    }).join("");
  }

  // History timeline. Verified entries are visually separated from placeholders.
  function initHistoryTimeline() {
    const host = $("#history-timeline");
    if (!host) return;

    host.innerHTML = D.history.timeline.map(function (t) {
      const badge = t.verified
        ? '<span class="badge badge--real">Verified</span>'
        : phBadge("Not verified");

      return '' +
        '<li class="' + (t.verified ? "is-real" : "is-ph") + '">' +
          '<span class="timeline__year">' + esc(t.year) + "</span>" +
          badge +
          "<h3>" + esc(t.title) + "</h3>" +
          "<p>" + esc(t.body) + "</p>" +
          '<p class="tiny muted">Source: ' + esc(t.source) + "</p>" +
        "</li>";
    }).join("");
  }

  function initHistoryFacts() {
    const facts = $("#history-facts");
    if (facts) {
      facts.innerHTML = D.history.summary.facts.map(function (f) {
        return "<li>" + esc(f) + ' <span class="badge badge--real">Sourced</span></li>';
      }).join("");
    }
    const unknown = $("#history-unknown");
    if (unknown) {
      unknown.innerHTML = D.history.summary.unknown.map(function (f) {
        return "<li>" + esc(f) + "</li>";
      }).join("");
    }
  }

  /* --- Boot ------------------------------------------------------------- */
  document.addEventListener("DOMContentLoaded", function () {
    initNav();
    initYear();
    initOrgFields();
    initMeeting();
    initGroupme();
    initLeadership();
    initVideos();
    initReportSteps();
    initRedFlags();
    initHistoryTimeline();
    initHistoryFacts();
  });

  // Expose helpers for the tool scripts.
  window.CDECUI = { esc: esc, phBadge: phBadge, ph: ph, $: $, $$: $$ };
})();
