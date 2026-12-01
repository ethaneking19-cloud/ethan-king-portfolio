/* ==========================================================================
   CDEC — "Scan It — Is It Real?" QR checker + link inspector
   Depends on: content.js, site.js, vendor/qrcode-generator.js

   The QR codes generated here always point at this site's own explainer
   page, never at an outside destination, so they are safe to scan. The
   "claims to go to" address on each card is a fictional teaching example.
   ========================================================================== */

(function () {
  "use strict";

  const D = window.CDEC;
  const U = window.CDECUI;
  const el = function (s) { return document.querySelector(s); };

  if (!D || !U) return;

  /* ======================================================================
     Part 1 — QR scenario cards
     ====================================================================== */

  function resultUrl(id) {
    try {
      return new URL("qr/result.html?s=" + encodeURIComponent(id), window.location.href).href;
    } catch (e) {
      return "qr/result.html?s=" + encodeURIComponent(id);
    }
  }

  function qrMarkup(text, label) {
    if (typeof window.qrcode !== "function") {
      return '<p class="small muted">QR library unavailable.</p>';
    }
    try {
      const qr = window.qrcode(0, "M");   // 0 = auto type, M = medium correction
      qr.addData(text);
      qr.make();
      return qr.createSvgTag({
        cellSize: 4,
        margin: 12,
        scalable: true,
        alt: label,
        title: label
      });
    } catch (e) {
      return '<p class="small muted">Could not render this code.</p>';
    }
  }

  function renderQrCards() {
    const host = el("#qr-grid");
    if (!host) return;

    host.innerHTML = D.qrScenarios.map(function (s) {
      const target = resultUrl(s.id);
      const safe = s.result === "legit";

      return '' +
        '<article class="qr-card">' +
          '<div class="qr-card__img" data-qr>' + qrMarkup(target, "QR code: " + s.title) + "</div>" +
          '<h3 class="qr-card__title">' + U.esc(s.title) + "</h3>" +
          '<p class="qr-card__scenario">' + U.esc(s.scenario) + "</p>" +

          '<div class="qr-card__url">' +
            "<strong>Claims to go to:</strong><br>" + U.esc(s.shownUrl) +
          "</div>" +

          '<button class="btn btn--primary btn--sm btn--block" type="button" data-reveal-verdict>' +
            "Reveal the verdict" +
          "</button>" +

          '<div class="hidden mt-4" data-verdict>' +
            '<p class="mb-4">' +
              (safe
                ? '<span class="badge badge--ok">Genuine destination</span>'
                : '<span class="badge badge--fake">Do not trust this</span>') +
            "</p>" +
            '<ul class="findings" style="text-align:left">' +
              s.why.map(function (w) {
                return '<li><span class="findings__mark findings__mark--' + (safe ? "good" : "bad") + '" aria-hidden="true">' +
                  (safe ? "\u2713" : "\u2715") + "</span><span>" + U.esc(w) + "</span></li>";
              }).join("") +
            "</ul>" +
          "</div>" +

          '<p class="tiny muted mt-4 mb-0" style="text-align:left;word-break:break-all">' +
            "<strong>Encoded in this demo code:</strong><br>" +
            '<span class="mono">' + U.esc(target) + "</span>" +
          "</p>" +
        "</article>";
    }).join("");
  }

  function initQrCards() {
    const host = el("#qr-grid");
    if (!host) return;

    host.addEventListener("click", function (e) {
      const btn = e.target.closest("[data-reveal-verdict]");
      if (!btn) return;
      const card = btn.closest(".qr-card");
      const verdict = card.querySelector("[data-verdict]");
      const open = !verdict.classList.contains("hidden");

      verdict.classList.toggle("hidden", open);
      btn.textContent = open ? "Reveal the verdict" : "Hide the verdict";
    });
  }

  /* ======================================================================
     Part 2 — Link inspector
     ====================================================================== */

  const LEVEL_MARK = { bad: "\u2715", warn: "!", info: "i", good: "\u2713" };
  const LEVEL_CLASS = { bad: "bad", warn: "warn", info: "info", good: "good" };

  function add(list, level, title, body) {
    list.push({ level: level, title: title, body: body });
  }

  function analyze(raw) {
    const findings = [];
    let score = 0;

    // A web address never contains whitespace. Catching this here stops a
    // pasted sentence from being silently parsed into a nonsense host.
    if (/\s/.test(raw)) {
      return {
        ok: false,
        message: "A web address cannot contain spaces. Paste just the link — if you copied it out of a sentence, take only the part that starts with http, https, or www."
      };
    }

    let candidate = raw;
    let assumedScheme = false;

    if (!/^[a-z][a-z0-9+.\-]*:/i.test(candidate)) {
      candidate = "https://" + candidate;
      assumedScheme = true;
    }

    let u;
    try {
      u = new URL(candidate);
    } catch (e) {
      return { ok: false, message: "That does not parse as a web address. Check for typos, stray spaces, or characters copied from a formatted message." };
    }

    const host = u.hostname.toLowerCase();
    const isUnion = (host === "uu.edu" || host.endsWith(".uu.edu"));
    const labels = host.split(".");
    const tld = "." + labels[labels.length - 1];
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);

    if (host.indexOf("%") !== -1) {
      return {
        ok: false,
        message: "That does not look like a real web address. It contains encoded characters where a domain name should be, which usually means part of a sentence or a formatted message was pasted."
      };
    }

    /* --- Protocol ---------------------------------------------------- */
    if (u.protocol === "http:") {
      add(findings, "warn", "Not encrypted (http://)",
        "Anything transmitted over http can be read or altered in transit. No login page should ever use it.");
      score += 15;
    } else if (u.protocol === "https:") {
      add(findings, "good", "Uses https",
        "The connection is encrypted. Note that https only proves the connection is private — it says nothing about whether the site is honest.");
    } else {
      add(findings, "bad", "Unusual scheme: " + u.protocol,
        "Legitimate web links use http or https. Other schemes can run code or load embedded content, and are a serious warning sign.");
      score += 45;
    }

    if (assumedScheme) {
      add(findings, "info", "No scheme provided",
        "You pasted an address without http:// or https://, so we assumed https for this check. In a real message, always see the full address.");
    }

    /* --- Credentials embedded in the link ---------------------------- */
    if (u.username || u.password) {
      add(findings, "bad", "Credentials hidden in the link",
        "Everything before the @ is ignored by the browser as a username. Attackers use it to make a domain look familiar while the real destination sits after the @.");
      score += 40;
    }

    /* --- Union domain / look-alikes ---------------------------------- */
    if (isUnion) {
      add(findings, "good", "This is Union University's own domain",
        "The host ends in uu.edu, a domain only Union University controls. Even so, confirm the path makes sense before signing in.");
    } else {
      D.lookalikePatterns.forEach(function (p) {
        if (host.indexOf(p) !== -1) {
          add(findings, "bad", 'Contains "' + p + '" but is not ' + p,
            "The host is " + host + ", which merely contains the text " + p +
            ". Anyone can register a domain that includes it, and it does not give them any connection to Union.");
          score += 35;
        }
      });
    }

    /* --- Character tricks -------------------------------------------- */
    if (host.indexOf("xn--") !== -1) {
      add(findings, "bad", "Punycode domain",
        "The host contains \"xn--\", meaning it uses internationalized characters that can render as near-identical letters. This is a known homoglyph attack pattern.");
      score += 45;
    }
    if (/[^\x00-\x7F]/.test(host)) {
      add(findings, "bad", "Non-ASCII characters in the domain",
        "The host contains characters outside the standard Latin set. These often display as a letter that looks identical to a normal one.");
      score += 40;
    }

    /* --- IP literal --------------------------------------------------- */
    if (isIp) {
      add(findings, "warn", "The address is a raw IP number",
        "Legitimate services use named domains. Links pointing straight at an IP address are common in phishing and in short-lived malicious infrastructure.");
      score += 25;
    }

    /* --- Structure ---------------------------------------------------- */
    if (labels.length > 3 && !isIp) {
      add(findings, "warn", "Deeply nested subdomains (" + labels.length + " parts)",
        "The host has " + labels.length + " parts: " + host + ". Extra subdomains are frequently stacked so that a trusted-looking word appears immediately before the first slash.");
      score += 15;
    }

    if (D.suspiciousTlds.indexOf(tld) !== -1) {
      if (tld === ".example") {
        add(findings, "info", "Reserved example domain",
          ".example is reserved for teaching and documentation, so this address cannot exist in the real world. Our training samples use it on purpose.");
        score += 5;
      } else {
        add(findings, "warn", "Frequently abused domain suffix (" + tld + ")",
          "The " + tld + " suffix is cheap or free to register and shows up disproportionately in phishing campaigns.");
        score += 20;
      }
    }

    if (D.shorteners.indexOf(host) !== -1) {
      add(findings, "warn", "Link shortener",
        "The visible address hides the real destination completely. If you must follow it, preview it first or expand it with a tool you trust.");
      score += 25;
    }

    if (u.port && u.port !== "80" && u.port !== "443") {
      add(findings, "warn", "Unusual port (:" + u.port + ")",
        "Standard web traffic runs on 443. A specific port number often indicates a server being run ad hoc rather than a real service.");
      score += 15;
    }

    /* --- Redirect parameters ------------------------------------------ */
    const redirectKeys = /^(url|uri|redirect|redirect_uri|next|goto|continue|target|dest|destination|return|returnurl|return_url|link|out|to)$/i;
    const foundRedirects = [];
    u.searchParams.forEach(function (v, k) {
      if (redirectKeys.test(k)) foundRedirects.push(k);
    });
    if (foundRedirects.length) {
      add(findings, "warn", "Redirect parameter: " + foundRedirects.join(", "),
        "This link carries another address as a parameter. That is how a familiar domain is used to bounce you somewhere entirely different.");
      score += 20;
    }

    /* --- Path hints ---------------------------------------------------- */
    const sensitive = /(login|log-in|signin|sign-in|verify|verification|secure|account|update|confirm|password|credential|billing|payment|wallet|invoice|suspend)/i;
    if (sensitive.test(u.pathname)) {
      add(findings, "info", "Path mentions a sensitive action",
        "The path contains a word like login, verify, or account. That is not proof of anything by itself, but it is exactly where phishing links aim to land you — so check the domain even harder before typing anything.");
      score += 10;
    }

    /* --- Dangerous file extensions ------------------------------------- */
    const doubleExt = /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|jpg|jpeg|png|txt|invoice)\.(exe|scr|js|vbs|bat|cmd|com|pif|zip|rar|html?)$/i;
    if (doubleExt.test(u.pathname)) {
      add(findings, "bad", "Double file extension",
        "The file name ends in a document extension but the real extension comes last. This is an executable disguised as a document.");
      score += 45;
    }

    /* --- Length --------------------------------------------------------- */
    if (raw.length > 110) {
      add(findings, "info", "Long address (" + raw.length + " characters)",
        "Very long URLs are used to push the real domain out of view in an address bar or a preview.");
      score += 8;
    }

    const hostHyphens = (labels[labels.length - 2] || "").indexOf("-") !== -1;
    if (hostHyphens && !isUnion) {
      add(findings, "info", "Hyphenated domain",
        "Hyphens are not suspicious on their own, but phishers favour them for addresses like union-university.example that read convincingly at a glance.");
      score += 8;
    }

    /* --- Risk ------------------------------------------------------------ */
    let level = "low";
    if (score >= 45) level = "high";
    else if (score >= 20) level = "med";

    // Put the most serious findings first.
    const order = { bad: 0, warn: 1, info: 2, good: 3 };
    findings.sort(function (a, b) { return order[a.level] - order[b.level]; });

    return {
      ok: true,
      level: level,
      score: Math.min(score, 100),
      findings: findings,
      parts: {
        scheme: u.protocol.replace(":", ""),
        host: host,
        port: u.port || "(default)",
        path: u.pathname || "/",
        query: u.search || "(none)",
        fragment: u.hash || "(none)"
      }
    };
  }

  function pctClass(level) {
    return level === "high" ? "high" : level === "med" ? "med" : "low";
  }

  function levelLabel(level) {
    return level === "high" ? "High risk" : level === "med" ? "Suspicious" : "Nothing obvious";
  }

  function renderResults(res, raw) {
    const host = el("#lc-results");
    if (!host) return;

    if (!res.ok) {
      host.innerHTML = '<div class="card"><h3>Could not read that address</h3><p class="small mb-0">' +
        U.esc(res.message) + "</p></div>";
      return;
    }

    const findings = res.findings.map(function (f) {
      return '' +
        "<li>" +
          '<span class="findings__mark findings__mark--' + LEVEL_CLASS[f.level] + '" aria-hidden="true">' +
            LEVEL_MARK[f.level] +
          "</span>" +
          "<span>" +
            '<span class="findings__t">' + U.esc(f.title) + "</span><br>" +
            '<span class="small">' + U.esc(f.body) + "</span>" +
          "</span>" +
        "</li>";
    }).join("");

    const p = res.parts;

    host.innerHTML = '' +
      '<div class="card">' +
        '<span class="eyebrow">Result</span>' +
        "<h3>" + U.esc(levelLabel(res.level)) + "</h3>" +
        '<div class="risk mb-5">' +
          '<div class="risk__bar">' +
            '<div class="risk__fill risk__fill--' + pctClass(res.level) + '" style="width:' +
              (res.level === "high" ? 100 : res.level === "med" ? 58 : Math.max(10, res.score) ) + '%"></div>' +
          "</div>" +
          '<span class="tiny muted">Pattern risk score: ' + res.score + " / 100</span>" +
        "</div>" +

        '<ul class="findings">' + findings + "</ul>" +

        '<div class="callout__title mt-6">The parts of this address</div>' +
        '<div class="mrow"><span class="mrow__k">Scheme</span><span class="mrow__v mono">' + U.esc(p.scheme) + "</span></div>" +
        '<div class="mrow"><span class="mrow__k">Domain</span><span class="mrow__v mono">' + U.esc(p.host) + "</span></div>" +
        '<div class="mrow"><span class="mrow__k">Port</span><span class="mrow__v mono">' + U.esc(p.port) + "</span></div>" +
        '<div class="mrow"><span class="mrow__k">Path</span><span class="mrow__v mono">' + U.esc(p.path) + "</span></div>" +
        '<div class="mrow"><span class="mrow__k">Query</span><span class="mrow__v mono">' + U.esc(p.query) + "</span></div>" +

        '<p class="tiny muted mt-5 mb-0">' +
          "Inspected as text only. This tool did not visit the address or contact any server. " +
          (raw ? "Checked: <span class=\"mono\">" + U.esc(raw) + "</span>" : "") +
        "</p>" +
      "</div>";
  }

  function initLinkChecker() {
    const input = el("#lc-input");
    const btn = el("#lc-check");
    if (!input || !btn) return;

    const run = function () {
      const raw = input.value.trim();
      if (!raw) {
        el("#lc-results").innerHTML =
          '<div class="card"><h3>Nothing to inspect</h3><p class="small mb-0">Paste a web address into the box first.</p></div>';
        return;
      }
      if (raw.length > 2000) {
        el("#lc-results").innerHTML =
          '<div class="card"><h3>That is too long to inspect</h3><p class="small mb-0">Paste just the web address, without surrounding message text.</p></div>';
        return;
      }
      renderResults(analyze(raw), raw);
    };

    btn.addEventListener("click", run);

    input.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") run();
    });

    const ex = el("#lc-example");
    if (ex) {
      const examples = [
        "https://uu.edu/portal/account/security",
        "https://uu.edu.secure-login.example/portal",
        "http://uu-parking-payments.example/citation?id=88213",
        "http://192.0.2.14/webmail/verify?redirect=https://uu.edu",
        "https://bit.ly/3xQrt9"
      ];
      let i = 0;
      ex.addEventListener("click", function () {
        input.value = examples[i % examples.length];
        i += 1;
        run();
      });
    }

    const cl = el("#lc-clear");
    if (cl) {
      cl.addEventListener("click", function () {
        input.value = "";
        el("#lc-results").innerHTML =
          '<div class="card"><h3>Nothing inspected yet</h3><p class="small muted mb-0">Paste an address and press <strong>Inspect this link</strong>.</p></div>';
        input.focus();
      });
    }
  }

  /* --- Boot ------------------------------------------------------------- */

  document.addEventListener("DOMContentLoaded", function () {
    renderQrCards();
    initQrCards();
    initLinkChecker();
  });

  // Expose for the scan-result page.
  window.CDECQR = { analyze: analyze, renderResults: renderResults, levelLabel: levelLabel };
})();
