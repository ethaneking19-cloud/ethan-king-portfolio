/* ==========================================================================
   CDEC — "Real or Fake?" phishing quiz
   Depends on: content.js, site.js
   Everything runs client-side. Nothing is sent anywhere.
   ========================================================================== */

(function () {
  "use strict";

  const D = window.CDEC;
  const U = window.CDECUI;
  const el = function (s) { return document.querySelector(s); };

  if (!D || !U || !el("#quiz-mail")) return;

  let deck = [];
  let idx = 0;
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let answers = [];
  let locked = false;

  /* --- Helpers ---------------------------------------------------------- */

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function firstName() {
    return String(D.org.sampleStudent || "Student").trim().split(/\s+/)[0];
  }

  // Escape, then substitute the {{first}} token used in the sample emails.
  function tx(s) {
    return U.esc(s).replace(/\{\{first\}\}/g, U.esc(firstName()));
  }

  function initials(name) {
    const parts = String(name || "").split(/\s+/).filter(Boolean).slice(0, 2);
    if (!parts.length) return "?";
    return parts.map(function (w) { return w[0]; }).join("").toUpperCase();
  }

  /* --- Email rendering -------------------------------------------------- */

  function renderMail(m) {
    const date = m.dateLabel
      ? '<div class="mail__meta">' + U.esc(m.dateLabel) + "</div>"
      : "";

    const body = (m.body || []).map(function (p) {
      return "<p>" + tx(p) + "</p>";
    }).join("");

    let action = "";
    if (m.action) {
      action = m.action.type === "button"
        ? '<p><span class="mail__btn" title="' + U.esc(m.action.url) + '">' + U.esc(m.action.text) + "</span></p>"
        : '<p><span class="mail__link" title="' + U.esc(m.action.url) + '">' + U.esc(m.action.text) + "</span></p>";
    }

    const attach = m.attachment
      ? '<div class="mail__attachment">&#128206; <span class="mono">' + U.esc(m.attachment.name) +
        '</span> <span class="muted tiny">' + U.esc(m.attachment.size || "") + "</span></div>"
      : "";

    const sig = (m.signature || []).map(function (l) {
      return "<div>" + tx(l) + "</div>";
    }).join("");

    // Details a real mail client hides until you go looking for them.
    const rows = [];
    if (m.replyTo) {
      rows.push('<div class="mrow"><span class="mrow__k">Reply-To</span><span class="mrow__v mono">' +
        U.esc(m.replyTo) + "</span></div>");
    }
    if (m.action) {
      rows.push('<div class="mrow"><span class="mrow__k">Link goes to</span><span class="mrow__v mono">' +
        U.esc(m.action.url) + "</span></div>");
    }
    if (m.attachment) {
      rows.push('<div class="mrow"><span class="mrow__k">Attachment</span><span class="mrow__v mono">' +
        U.esc(m.attachment.name) + "</span></div>");
    }

    const inspect = rows.length
      ? '<div class="mail__inspect">' +
          '<button class="btn btn--ghost btn--sm" type="button" data-reveal>Reveal hidden details</button>' +
          '<div class="hidden" data-details>' + rows.join("") + "</div>" +
        "</div>"
      : "";

    return '' +
      '<div class="mail">' +
        '<div class="mail__chrome">' +
          '<div class="mail__dots" aria-hidden="true"><i></i><i></i><i></i></div>' +
          '<span class="mail__chrome-title">Inbox &mdash; sample message</span>' +
        "</div>" +
        '<div class="mail__headers">' +
          '<h2 class="mail__subject">' + tx(m.subject) + "</h2>" +
          '<div class="mail__from">' +
            '<div class="mail__avatar" aria-hidden="true">' + U.esc(initials(m.fromName)) + "</div>" +
            '<div class="mail__from-lines">' +
              '<div class="mail__from-name">' + U.esc(m.fromName) + "</div>" +
              '<div class="mail__from-addr">&lt;' + U.esc(m.fromAddr) + "&gt;</div>" +
            "</div>" +
            date +
          "</div>" +
        "</div>" +
        '<div class="mail__body">' +
          body + action + attach +
          '<div class="mail__signature">' + sig + "</div>" +
          inspect +
        "</div>" +
      "</div>";
  }

  /* --- State render ----------------------------------------------------- */

  function updateProgress() {
    const pct = deck.length ? Math.round((answers.length / deck.length) * 100) : 0;
    const bar = el("#q-progress-bar");
    bar.style.width = pct + "%";
    const wrap = el("#q-progress");
    if (wrap) wrap.setAttribute("aria-valuenow", String(pct));
  }

  function showQuestion() {
    locked = false;
    const m = deck[idx];

    el("#quiz-mail").innerHTML = renderMail(m);

    const buttons = el("#quiz-answers").querySelectorAll(".answer");
    Array.prototype.forEach.call(buttons, function (b) {
      b.disabled = false;
      b.classList.remove("is-correct", "is-wrong");
      delete b.dataset.answered;
    });

    el("#quiz-feedback").innerHTML = "";
    el("#quiz-next-row").hidden = true;
    el("#q-num").textContent = String(idx + 1);
    el("#q-total").textContent = String(deck.length);
    el("#q-score").textContent = String(score);
    el("#q-streak").textContent = String(streak);
    el("#quiz-next").textContent = idx === deck.length - 1 ? "See results \u2192" : "Next question \u2192";
    updateProgress();
  }

  /* --- Answering -------------------------------------------------------- */

  function answer(choice) {
    if (locked) return;
    locked = true;

    const m = deck[idx];
    const correct = choice === m.verdict;
    const wasPhish = m.verdict === "phish";

    if (correct) {
      score += 1;
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
    } else {
      streak = 0;
    }

    answers.push({
      id: m.id,
      subject: m.subject,
      verdict: m.verdict,
      chose: choice,
      correct: correct
    });

    // Mark the answer buttons.
    const buttons = el("#quiz-answers").querySelectorAll(".answer");
    Array.prototype.forEach.call(buttons, function (b) {
      b.disabled = true;
      const val = b.getAttribute("data-answer");
      if (val === m.verdict) b.classList.add("is-correct");
      if (val === choice && !correct) b.classList.add("is-wrong");
    });

    // Feedback panel.
    const flagList = (m.flags || []).map(function (f) {
      return "<li>" + tx(f) + "</li>";
    }).join("");

    el("#quiz-feedback").innerHTML = '' +
      '<div class="verdict ' + (correct ? "verdict--right" : "verdict--wrong") + '">' +
        '<div class="verdict__head">' +
          '<span class="verdict__icon" aria-hidden="true">' + (correct ? "\u2713" : "\u2715") + "</span>" +
          "<span>" +
            (correct ? "Correct." : "Not quite.") + " " +
            "This message " + (wasPhish ? "was phishing." : "was legitimate.") +
          "</span>" +
        "</div>" +
        "<p>" + tx(m.explain) + "</p>" +
        '<div class="callout__title mt-4">' +
          (wasPhish ? "The clues you could have caught" : "Why this one was safe") +
        "</div>" +
        '<ul class="redflags' + (wasPhish ? "" : " redflags--clean") + '">' + flagList + "</ul>" +
      "</div>";

    // Reveal the hidden details automatically once answered, so the lesson lands.
    const details = el("#quiz-mail").querySelector("[data-details]");
    if (details) {
      details.classList.remove("hidden");
      const btn = el("#quiz-mail").querySelector("[data-reveal]");
      if (btn) btn.classList.add("hidden");
    }

    el("#q-score").textContent = String(score);
    el("#q-streak").textContent = String(streak);
    el("#quiz-next-row").hidden = false;
    updateProgress();

    // Move focus to the next control for keyboard users.
    el("#quiz-next").focus();
  }

  function next() {
    idx += 1;
    if (idx >= deck.length) {
      showResults();
    } else {
      showQuestion();
    }
  }

  /* --- Results ---------------------------------------------------------- */

  function verdictMessage(pct) {
    if (pct === 100) return {
      title: "Perfect score.",
      body: "You caught every single one, including the attacks that hide behind a real sender address. That is a genuinely rare result — most people miss at least one."
    };
    if (pct >= 80) return {
      title: "Strong instincts.",
      body: "You caught nearly everything. The one you missed is worth reviewing — it is usually a message that copies a real sender and changes only the link."
    };
    if (pct >= 50) return {
      title: "A solid start.",
      body: "You caught the obvious ones and slipped on the subtle ones. That is the normal pattern: urgency scams are easy to spot, tampered links and look-alike domains are not."
    };
    if (pct >= 30) return {
      title: "Good thing you practiced here.",
      body: "Several of these got past you. Read through the explanations below — almost every miss comes down to not checking the domain after the @ or where a link actually points."
    };
    return {
      title: "Worth another run.",
      body: "This is exactly why we built the tool. Work through each explanation below, then try again — the pattern is learnable and your second attempt is usually much better."
    };
  }

  function showResults() {
    el("#quiz-stage").classList.add("hidden");

    const total = deck.length;
    const pct = Math.round((score / total) * 100);
    const msg = verdictMessage(pct);

    const review = answers.map(function (a) {
      const wasPhish = a.verdict === "phish";
      return '' +
        '<li>' +
          '<span class="review-list__mark review-list__mark--' + (a.correct ? "ok" : "no") + '" aria-hidden="true">' +
            (a.correct ? "\u2713" : "\u2715") +
          "</span>" +
          "<span>" +
            '<span class="strong">' + U.esc(a.subject) + "</span><br>" +
            '<span class="small muted">' +
              "This message was " + (wasPhish ? "phishing" : "legitimate") + ". " +
              (a.correct
                ? "You answered correctly."
                : "You answered \u201c" + (a.chose === "phish" ? "phishing" : "legitimate") + "\u201d.") +
            "</span>" +
          "</span>" +
        "</li>";
    }).join("");

    el("#quiz-results").innerHTML = '' +
      '<div class="card center">' +
        '<span class="eyebrow" style="justify-content:center">Your result</span>' +
        '<div class="score-ring" style="--pct:' + pct + '">' +
          '<div class="score-ring__val">' + score + "/" + total + "</div>" +
          '<div class="score-ring__sub">' + pct + "%</div>" +
        "</div>" +
        "<h2>" + U.esc(msg.title) + "</h2>" +
        '<p class="lede" style="margin-inline:auto">' + U.esc(msg.body) + "</p>" +

        '<div class="stats mt-7" style="text-align:left">' +
          "<div>" +
            '<div class="stat__num">' + score + "</div>" +
            '<div class="stat__label">Correct answers out of ' + total + "</div>" +
          "</div>" +
          "<div>" +
            '<div class="stat__num">' + bestStreak + "</div>" +
            '<div class="stat__label">Longest correct streak</div>' +
          "</div>" +
          "<div>" +
            '<div class="stat__num">' + pct + "%</div>" +
            '<div class="stat__label">Overall accuracy</div>' +
          "</div>" +
        "</div>" +

        '<div class="btn-row mt-7" style="justify-content:center">' +
          '<button class="btn btn--primary" type="button" id="quiz-again">Try again</button>' +
          '<a class="btn btn--ghost" href="spot-the-difference.html">Try Spot the Difference</a>' +
        "</div>" +
      "</div>" +

      '<div class="card mt-5">' +
        "<h3>Every question, reviewed</h3>" +
        '<p class="small muted">Go back through the ones you missed. The explanation matters more than the score.</p>' +
        '<ul class="review-list mt-5">' + review + "</ul>" +
      "</div>";

    el("#quiz-results").classList.remove("hidden");
    el("#quiz-results").scrollIntoView({ block: "start", behavior: "smooth" });
  }

  /* --- Lifecycle -------------------------------------------------------- */

  function reset() {
    deck = shuffle(D.quizEmails.slice());
    idx = 0;
    score = 0;
    streak = 0;
    bestStreak = 0;
    answers = [];
    locked = false;

    el("#quiz-stage").classList.remove("hidden");
    el("#quiz-results").classList.add("hidden");
    el("#quiz-results").innerHTML = "";
    el("#quiz-answers").classList.remove("hidden");

    showQuestion();
  }

  /* --- Events ----------------------------------------------------------- */

  el("#quiz-answers").addEventListener("click", function (e) {
    const btn = e.target.closest(".answer");
    if (!btn || btn.disabled) return;
    answer(btn.getAttribute("data-answer"));
  });

  el("#quiz-next").addEventListener("click", next);
  el("#q-restart").addEventListener("click", reset);

  el("#quiz-results").addEventListener("click", function (e) {
    if (e.target.closest("#quiz-again")) reset();
  });

  // Reveal hidden details on demand.
  el("#quiz-mail").addEventListener("click", function (e) {
    const btn = e.target.closest("[data-reveal]");
    if (!btn) return;
    const details = el("#quiz-mail").querySelector("[data-details]");
    if (!details) return;
    details.classList.toggle("hidden");
    btn.textContent = details.classList.contains("hidden")
      ? "Reveal hidden details"
      : "Hide hidden details";
  });

  reset();
})();
