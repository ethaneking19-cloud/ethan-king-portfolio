/* ==========================================================================
   CDEC — "Spot the Difference" email inspector
   Depends on: content.js, site.js

   Each round shows the same email twice. Fields whose values differ between
   the `safe` and `phish` objects ARE the answers; nothing is hard-coded, so
   editing content.js is enough to add or change a round.
   ========================================================================== */

(function () {
  "use strict";

  const D = window.CDEC;
  const U = window.CDECUI;
  const el = function (s) { return document.querySelector(s); };

  if (!D || !U || !el("#spot-inspector")) return;

  // The fields shown for every round, in display order.
  const FIELDS = [
    ["fromName",    "From name"],
    ["fromAddr",    "From address"],
    ["replyTo",     "Reply-To"],
    ["subject",     "Subject"],
    ["greeting",    "Greeting"],
    ["bodyCallout", "Message body"],
    ["linkText",    "Link text"],
    ["linkUrl",     "Link destination"],
    ["attachment",  "Attachment"],
    ["signature",   "Signature"]
  ];

  let round = 0;
  let found = 0;
  let misses = 0;
  let locked = false;
  let results = [];

  /* --- Helpers ---------------------------------------------------------- */

  function firstName() {
    return String(D.org.sampleStudent || "Student").trim().split(/\s+/)[0];
  }

  function tx(s) {
    return U.esc(s).replace(/\{\{first\}\}/g, U.esc(firstName()));
  }

  // Differences for the current round, computed by comparing the two versions.
  function diffKeys(r) {
    return FIELDS.filter(function (pair) {
      const k = pair[0];
      return r.safe[k] !== r.phish[k];
    }).map(function (pair) { return pair[0]; });
  }

  /* --- Rendering -------------------------------------------------------- */

  function fieldMarkup(r, key, label, side) {
    return '' +
      '<button class="field" type="button" data-key="' + U.esc(key) + '" data-side="' + side + '" ' +
        'aria-pressed="false" title="Click if this field was changed">' +
        '<span class="field__k">' + U.esc(label) + "</span>" +
        '<span class="field__v">' + tx(r[side][key]) + "</span>" +
      "</button>";
  }

  function renderRound() {
    const r = D.inspectorRounds[round];
    const diffs = diffKeys(r);

    found = 0;
    misses = 0;
    locked = false;

    el("#spot-title").textContent = r.title;
    el("#spot-scenario").textContent = r.scenario;
    el("#s-round").textContent = String(round + 1);
    el("#s-rounds").textContent = String(D.inspectorRounds.length);
    el("#s-found").textContent = "0";
    el("#s-total").textContent = String(diffs.length);
    el("#s-miss").textContent = "0";
    el("#spot-feedback").innerHTML = "";
    el("#spot-next").hidden = true;
    el("#spot-reveal").disabled = false;
    el("#spot-results").classList.add("hidden");

    const left = FIELDS.map(function (pair) {
      return fieldMarkup(r, pair[0], pair[1], "safe");
    }).join("");

    const right = FIELDS.map(function (pair) {
      return fieldMarkup(r, pair[0], pair[1], "phish");
    }).join("");

    el("#spot-inspector").innerHTML = '' +
      '<div class="inspector__col">' +
        '<div class="inspector__head inspector__head--real">As it was really sent</div>' +
        '<div class="inspector__body">' +
          '<p class="inspector__hint">The genuine message from the real sender.</p>' +
          left +
        "</div>" +
      "</div>" +
      '<div class="inspector__col">' +
        '<div class="inspector__head inspector__head--fake">The version you received</div>' +
        '<div class="inspector__body">' +
          '<p class="inspector__hint">Compare against the left. Click every field that was changed.</p>' +
          right +
        "</div>" +
      "</div>";
  }

  /* --- Gameplay --------------------------------------------------------- */

  function markFound(key) {
    const nodes = el("#spot-inspector").querySelectorAll('.field[data-key="' + CSS.escape(key) + '"]');
    Array.prototype.forEach.call(nodes, function (n) {
      n.classList.remove("is-miss");
      n.classList.add("is-found");
      n.setAttribute("aria-pressed", "true");
      n.disabled = true;
    });
  }

  function markMiss(node) {
    node.classList.add("is-miss");
    window.setTimeout(function () { node.classList.remove("is-miss"); }, 400);
  }

  function handleClick(e) {
    if (locked) return;
    const node = e.target.closest(".field");
    if (!node || node.disabled) return;

    const key = node.getAttribute("data-key");
    const r = D.inspectorRounds[round];
    const diffs = diffKeys(r);

    if (diffs.indexOf(key) === -1) {
      // Not a difference.
      misses += 1;
      el("#s-miss").textContent = String(misses);
      markMiss(node);
      return;
    }

    if (node.classList.contains("is-found")) return;

    markFound(key);
    found += 1;
    el("#s-found").textContent = String(found);

    if (found === diffs.length) {
      finishRound(true);
    }
  }

  function finishRound(completed) {
    locked = true;
    const r = D.inspectorRounds[round];
    const diffs = diffKeys(r);

    results.push({ round: round, found: found, total: diffs.length, misses: misses });

    // Reveal anything that was not spotted.
    if (!completed) {
      diffs.forEach(function (k) {
        const nodes = el("#spot-inspector").querySelectorAll('.field[data-key="' + CSS.escape(k) + '"]');
        Array.prototype.forEach.call(nodes, function (n) {
          if (!n.classList.contains("is-found")) {
            n.classList.add("is-revealed");
            n.disabled = true;
          }
        });
      });
    }

    const all = completed && misses === 0;
    const diffList = diffs.map(function (k) {
      const pair = FIELDS.filter(function (p) { return p[0] === k; })[0];
      return "<li><strong>" + U.esc(pair[1]) + ":</strong> " +
        "sent as <code>" + tx(r.safe[k]) + "</code> but arrived as <code>" + tx(r.phish[k]) + "</code></li>";
    }).join("");

    el("#spot-feedback").innerHTML = '' +
      '<div class="verdict ' + (all ? "verdict--right" : "verdict--wrong") + '">' +
        '<div class="verdict__head">' +
          '<span class="verdict__icon" aria-hidden="true">' + (all ? "\u2713" : "\u2715") + "</span>" +
          "<span>" +
            (completed
              ? (all ? "Perfect — every change found with no misclicks." : "All changes found, with " + misses + " misclick" + (misses === 1 ? "" : "s") + ".")
              : "Round revealed — " + found + " of " + diffs.length + " changes found.") +
          "</span>" +
        "</div>" +
        "<p>" + tx(r.lesson) + "</p>" +
        '<div class="callout__title mt-4">Every field that changed</div>' +
        '<ul class="small">' + diffList + "</ul>" +
        '<div class="callout__title mt-4">Why this matters</div>' +
        '<p class="small mb-0">On the left, the values are consistent with each other. On the right, one or two have been swapped for look-alikes. Nothing in the right-hand column looks unusual on its own — which is exactly why comparison and a habit of inspecting links catch what a quick glance does not.</p>' +
      "</div>";

    // Lock every field so the finished board stops inviting clicks.
    Array.prototype.forEach.call(el("#spot-inspector").querySelectorAll(".field"), function (n) {
      n.disabled = true;
    });

    el("#spot-reveal").disabled = true;
    el("#spot-next").hidden = false;
    el("#spot-next").textContent = round === D.inspectorRounds.length - 1
      ? "See your summary \u2192"
      : "Next round \u2192";
    el("#spot-next").focus();
  }

  function nextRound() {
    round += 1;
    if (round >= D.inspectorRounds.length) {
      showResults();
    } else {
      renderRound();
      el("#spot-brief").scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }

  /* --- Results ---------------------------------------------------------- */

  function showResults() {
    el("#spot-inspector").classList.add("hidden");
    el("#spot-brief").classList.add("hidden");
    el("#spot-actions").classList.add("hidden");
    el("#spot-feedback").innerHTML = "";

    const totalFound = results.reduce(function (a, r) { return a + r.found; }, 0);
    const totalDiffs = results.reduce(function (a, r) { return a + r.total; }, 0);
    const totalMisses = results.reduce(function (a, r) { return a + r.misses; }, 0);
    const pct = totalDiffs ? Math.round((totalFound / totalDiffs) * 100) : 0;

    const rows = results.map(function (r) {
      const data = D.inspectorRounds[r.round];
      const perfect = r.found === r.total && r.misses === 0;
      return '' +
        "<li>" +
          '<span class="review-list__mark review-list__mark--' + (perfect ? "ok" : "no") + '" aria-hidden="true">' +
            (perfect ? "\u2713" : "\u2715") +
          "</span>" +
          "<span>" +
            '<span class="strong">' + U.esc(data.title) + "</span><br>" +
            '<span class="small muted">Found ' + r.found + " of " + r.total +
              " changed fields, with " + r.misses + " misclick" + (r.misses === 1 ? "" : "s") + "." +
            "</span>" +
          "</span>" +
        "</li>";
    }).join("");

    el("#spot-results").innerHTML = '' +
      '<div class="card center">' +
        '<span class="eyebrow" style="justify-content:center">Your result</span>' +
        '<div class="score-ring" style="--pct:' + pct + '">' +
          '<div class="score-ring__val">' + totalFound + "/" + totalDiffs + "</div>" +
          '<div class="score-ring__sub">' + pct + "%</div>" +
        "</div>" +
        "<h2>You found " + totalFound + " of " + totalDiffs + " altered fields</h2>" +
        '<p class="lede" style="margin-inline:auto">' +
          (totalMisses === 0
            ? "And you did it without a single misclick, which means you are reading each field rather than guessing."
            : "You also clicked " + totalMisses + " field" + (totalMisses === 1 ? "" : "s") + " that had not been changed. That is normal — it means you were checking carefully rather than skimming.") +
        "</p>" +
        '<div class="stats mt-7" style="text-align:left">' +
          "<div>" +
            '<div class="stat__num">' + totalFound + "</div>" +
            '<div class="stat__label">Changed fields spotted</div>' +
          "</div>" +
          "<div>" +
            '<div class="stat__num">' + (totalDiffs - totalFound) + "</div>" +
            '<div class="stat__label">Changes that got past you</div>' +
          "</div>" +
          "<div>" +
            '<div class="stat__num">' + pct + "%</div>" +
            '<div class="stat__label">Detection rate</div>' +
          "</div>" +
        "</div>" +
        '<div class="btn-row mt-7" style="justify-content:center">' +
          '<button class="btn btn--primary" type="button" id="spot-again">Play again</button>' +
          '<a class="btn btn--ghost" href="qr-check.html">Try the QR checker</a>' +
        "</div>" +
      "</div>" +
      '<div class="card mt-5">' +
        "<h3>Round by round</h3>" +
        '<ul class="review-list mt-5">' + rows + "</ul>" +
        '<div class="callout callout--ok mt-5">' +
          '<div class="callout__title">The habit worth keeping</div>' +
          '<p class="small mb-0">Before you trust a message, check three things: the domain after the @, the actual destination of any link, and whether the visible link text matches where it really goes. Those three checks catch the overwhelming majority of tampered email.</p>' +
        "</div>" +
      "</div>";

    el("#spot-results").classList.remove("hidden");
    el("#spot-results").scrollIntoView({ block: "start", behavior: "smooth" });
  }

  /* --- Lifecycle -------------------------------------------------------- */

  function reset() {
    round = 0;
    results = [];
    el("#spot-inspector").classList.remove("hidden");
    el("#spot-brief").classList.remove("hidden");
    el("#spot-actions").classList.remove("hidden");
    el("#spot-results").classList.add("hidden");
    el("#spot-results").innerHTML = "";
    renderRound();
  }

  /* --- Events ----------------------------------------------------------- */

  el("#spot-inspector").addEventListener("click", handleClick);

  el("#spot-reveal").addEventListener("click", function () {
    if (locked) return;
    finishRound(false);
  });

  el("#spot-next").addEventListener("click", nextRound);
  el("#s-restart").addEventListener("click", reset);

  el("#spot-results").addEventListener("click", function (e) {
    if (e.target.closest("#spot-again")) reset();
  });

  reset();
})();
