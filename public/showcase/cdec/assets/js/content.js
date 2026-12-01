/* ==========================================================================
   CDEC — site content
   ==========================================================================

   THIS IS THE FILE TO EDIT. Everything a club officer might want to change
   lives here: contacts, meeting details, officers, videos, quiz emails, and
   the QR scenarios.

   Two conventions you must keep:

   1. `isPlaceholder: true`  marks content that is a STAND-IN. The site draws
      a visible "Placeholder" mark wherever it is used, so nobody mistakes
      invented names or emails for real ones. Set it to false once real
      content replaces it.

   2. The History page distinguishes VERIFIED facts (sourced from Union
      University's published ACM chapter record) from UNVERIFIED club
      narrative. See `history` below.

   Nothing here is sent anywhere. Every tool runs in the browser.
   ========================================================================== */

window.CDEC = (function () {
  "use strict";

  /* ---------------------------------------------------------------------
     ORGANIZATION
     --------------------------------------------------------------------- */
  const org = {
    short: "CDEC",
    name: "Computer Development and Engagement Club",
    affiliation: "A student organization at Union University",
    city: "Jackson, Tennessee",
    // The club's brief self-description, used in the footer and meta tags.
    tagline: "Building, breaking, and defending technology together at Union University.",

    // --- Contact & getting involved -------------------------------------
    // UPDATE THESE. Any value left as a placeholder is flagged on the page.
    email: "[club email — add one]",
    emailIsPlaceholder: true,

    groupmeUrl: "",                 // e.g. "https://groupme.com/join_group/00000000/xxxxx"
    groupmeIsPlaceholder: true,

    meetingDay: "[day of week]",
    meetingTime: "[time]",
    meetingPlace: "[building + room]",
    meetingIsPlaceholder: true,

    instagram: "",                   // optional, e.g. "https://instagram.com/cdec.uu"
    joinUrl: "get-involved.html",

    // The made-up student the training emails are addressed to. Used in the
    // quiz and the inspector so a personalized attack reads realistically.
    // Replace with any neutral sample name you like.
    sampleStudent: "Jordan Avery",
    sampleStudentIsPlaceholder: true
  };

  /* ---------------------------------------------------------------------
     LEADERSHIP
     ---------------------------------------------------------------------
     Elena Hazard (President) and Ethan King (Vice President) are the current
     actual officers. Every other entry is a PLACEHOLDER so the page shows
     the full shape of the roster without inventing real people.
     --------------------------------------------------------------------- */
  const leadership = [
    {
      name: "Elena Hazard",
      role: "President",
      initials: "EH",
      bio: "Leads the club, sets the meeting agenda, and serves as the primary contact for the Computer Science department and the university.",
      contact: "",                  // add an email later
      contactIsPlaceholder: true,
      isPlaceholder: false           // real person
    },
    {
      name: "Ethan King",
      role: "Vice President",
      initials: "EK",
      bio: "Runs technical programming, organizes the phishing-awareness workshops, and coordinates the club's web presence.",
      contact: "",
      contactIsPlaceholder: true,
      isPlaceholder: false           // real person
    },
    {
      name: "Placeholder Name",
      role: "Secretary",
      initials: "—",
      bio: "Takes meeting notes, tracks attendance, and posts announcements to the club GroupMe.",
      contact: "",
      contactIsPlaceholder: true,
      isPlaceholder: true
    },
    {
      name: "Placeholder Name",
      role: "Treasurer",
      initials: "—",
      bio: "Manages the club budget, tracks funding requests, and handles reimbursement paperwork through Student Life.",
      contact: "",
      contactIsPlaceholder: true,
      isPlaceholder: true
    },
    {
      name: "Placeholder Name",
      role: "Events Coordinator",
      initials: "—",
      bio: "Plans workshops, guest speakers, and campus events such as Cybersecurity Awareness Month tabling.",
      contact: "",
      contactIsPlaceholder: true,
      isPlaceholder: true
    },
    {
      name: "Placeholder Name",
      role: "Faculty Advisor",
      initials: "—",
      bio: "Department of Computer Science faculty liaison. Provides guidance, room reservations, and institutional continuity.",
      contact: "",
      contactIsPlaceholder: true,
      isPlaceholder: true
    }
  ];

  /* ---------------------------------------------------------------------
     HISTORY
     ---------------------------------------------------------------------
     `verified: true` items come from Union University's published ACM
     chapter record (uu.edu/org/acm/about.htm — since removed from the live
     site, preserved in search indexes). `verified: false` items are open
     placeholders the club should fill with its own story.
     --------------------------------------------------------------------- */
  const history = {
    verifiedNote:
      "These entries come from Union University's published ACM chapter record. " +
      "The chapter's former page is no longer live on uu.edu.",
    summary: {
      // Facts we could corroborate.
      facts: [
        "Union University hosted an ACM chapter prior to 1989.",
        "The chapter that most recently carried the ACM name at Union started in 1994.",
        "Judith Belew served as the first president of that 1994 chapter.",
        "Pat Laffoon served as its first faculty advisor."
      ],
      // Things we could not find a public record for.
      unknown: [
        "Why the pre-1989 chapter ended, and what the gap between the two chapters looked like.",
        "Whether an ACM chapter was continuously chartered between 1994 and the club's transition away from ACM.",
        "The exact year the chapter stopped operating under the ACM name."
      ]
    },
    timeline: [
      {
        year: "Pre-1989",
        title: "Union's first ACM chapter",
        body: "Union University hosted an Association for Computing Machinery chapter at some point before 1989. The public record confirms it existed but does not describe its activities or why it ended.",
        verified: true,
        source: "uu.edu ACM chapter record"
      },
      {
        year: "1989–1994",
        title: "A gap with no public record",
        body: "Between the end of the earlier chapter and the 1994 restart, no ACM chapter history is publicly documented. If alumni know this period, this is the place to capture it.",
        verified: false,
        source: "placeholder — needs club/alumni input"
      },
      {
        year: "1994",
        title: "The chapter restarts",
        body: "Union's next ACM student chapter began in 1994. Judith Belew was its first president and Pat Laffoon served as the first faculty advisor.",
        verified: true,
        source: "uu.edu ACM chapter record"
      },
      {
        year: "1994–recent",
        title: "Decades under the ACM name",
        body: "The chapter operated under the ACM banner for roughly three decades. Founding year, growth, notable events, competition results, and officer rosters from this span still need to be gathered from department records and alumni.",
        verified: false,
        source: "placeholder — needs department archive"
      },
      {
        year: "Recent",
        title: "Branching away from ACM",
        body: "The club chose to leave the ACM organization and continue as an independent student organization. The reasons for the split, the vote, and the transition timeline should be documented here by the officers who made the decision.",
        verified: false,
        source: "placeholder — needs officer input"
      },
      {
        year: "Today",
        title: "Computer Development and Engagement Club",
        body: "Now operating as CDEC, the club keeps the technical mission of the old chapter while broadening into development projects, peer engagement, and campus-wide security awareness education.",
        verified: false,
        source: "placeholder — needs officer input"
      }
    ]
  };

  /* ---------------------------------------------------------------------
     VIDEOS
     ---------------------------------------------------------------------
     Leave `youtubeId: ""` and the site renders a designed placeholder tile.
     Paste a YouTube video ID (the part after `v=`) to embed it for real.
     --------------------------------------------------------------------- */
  const videos = [
    {
      title: "[Video slot 1 — title goes here]",
      blurb: "Add a link in assets/js/content.js to embed this video. Suggested: a short welcome or what-CDEC-is video recorded by the officers.",
      youtubeId: "",
      isPlaceholder: true
    },
    {
      title: "[Video slot 2 — title goes here]",
      blurb: "Suggested: a phishing-awareness explainer, a recording of a club workshop, or a tour of the security tools we build.",
      youtubeId: "",
      isPlaceholder: true
    }
  ];

  /* ---------------------------------------------------------------------
     QUIZ EMAILS — "Real or Fake?"
     ---------------------------------------------------------------------
     `verdict` must be "phish" or "legit".
     `flags` is shown after the user answers. For a legitimate email, list
     the reassuring signals instead so the user learns what "good" looks like.
     --------------------------------------------------------------------- */
  const quizEmails = [
    {
      id: "q1",
      verdict: "phish",
      subject: "URGENT: Your Union email storage has exceeded its limit",
      fromName: "Union University IT Helpdesk",
      fromAddr: "helpdesk@union-edu-support.example",
      replyTo: "no-reply@union-edu-support.example",
      dateLabel: "Mon, Oct 13, 6:42 AM",
      body: [
        "Dear User,",
        "Our monitoring system has detected that your mailbox has exceeded its storage quota. You will be unable to send or receive new messages within 24 hours.",
        "To avoid deactivation of your account, you must confirm your mailbox credentials immediately."
      ],
      action: { type: "button", text: "Confirm My Mailbox", url: "http://union-edu-support.example/webmail/verify" },
      attachment: null,
      signature: ["Union University IT Helpdesk", "Do not reply to this message."],
      flags: [
        "The sender's domain is union-edu-support.example, not uu.edu. Look at what comes after the @, not the display name.",
        "\"Dear User\" — official university mail about your account uses your name.",
        "A 24-hour deadline is manufactured urgency. Real IT departments do not delete mailboxes overnight.",
        "The link uses http://, not https://, and points somewhere unrelated to uu.edu.",
        "IT will never ask you to confirm your password through an emailed link."
      ],
      explain:
        "This is credential phishing. The display name says \"Union University IT Helpdesk,\" which is a label the sender typed in themselves — it proves nothing. The real tell is the domain after the @ and the http link to a look-alike address."
    },
    {
      id: "q2",
      verdict: "legit",
      subject: "Registration window for Spring 2027 opens Monday",
      fromName: "Union University Office of the Registrar",
      fromAddr: "registrar@uu.edu",
      replyTo: "",
      dateLabel: "Fri, Oct 10, 2:15 PM",
      body: [
        "Dear {{first}},",
        "The registration window for the Spring 2027 term opens on Monday, October 20, at 8:00 a.m. and remains open through November 7.",
        "Your assigned registration time is based on completed credit hours and will appear in your student portal. Please review your degree audit and meet with your advisor before your window opens.",
        "No action is required from you today."
      ],
      action: { type: "link", text: "Log in to the student portal", url: "https://uu.edu/portal" },
      attachment: null,
      signature: ["Office of the Registrar", "Union University · Jackson, Tennessee"],
      flags: [
        "Legitimate domain: registrar@uu.edu is Union's own domain.",
        "Uses your real first name.",
        "States clearly that no action is required today — real mail rarely demands instant action.",
        "Points you to a site you can navigate to yourself rather than an unfamiliar login page.",
        "No attachment, no credential request, and no link telling you to \"verify\" anything."
      ],
      explain:
        "This one is genuine. It matches the pattern of real registrar mail: correct domain, personal greeting, a normal timeframe, and the option to ignore it for now."
    },
    {
      id: "q3",
      verdict: "phish",
      subject: "Office of the President — Quick Favor Needed",
      fromName: "Dr. Placeholder Sender",
      fromAddr: "president.office.uu@gmail.com",
      replyTo: "president.office.uu@gmail.com",
      dateLabel: "Wed, Oct 8, 4:51 PM",
      body: [
        "Are you available right now?",
        "I am heading into a meeting and need a small favor handled discreetly. I cannot talk on the phone at the moment — please reply by email only.",
        "I need you to purchase a few gift cards for a staff recognition event today. I will reimburse you as soon as my meeting ends."
      ],
      action: null,
      attachment: null,
      signature: ["Sent from my iPhone"],
      flags: [
        "A free gmail.com address claiming to be the President's office. Real executive mail comes from an institutional domain.",
        "Authority plus a request for secrecy — \"handled discreetly\" and \"email only\" are textbook pretext.",
        "Asks you to buy gift cards. Gift cards are untraceable, which is exactly why scammers demand them.",
        "Promises reimbursement, which flips the normal burden: they want your money out the door first.",
        "\"Sent from my iPhone\" is appended to make the short, rushed tone feel plausible."
      ],
      explain:
        "This is a business email compromise, or CEO fraud. It does not need a link or a password — it just needs you to feel important and rushed. Verify any request for money or gift cards through a phone number you look up yourself."
    },
    {
      id: "q4",
      verdict: "legit",
      subject: "Your hold request is ready for pickup",
      fromName: "Union University Library",
      fromAddr: "library-noreply@uu.edu",
      replyTo: "",
      dateLabel: "Thu, Oct 9, 11:03 AM",
      body: [
        "Hello {{first}},",
        "The item you requested is now available at the circulation desk and will be held for seven days.",
        "If you no longer need it, you can cancel the hold from your library account. Contact the circulation desk if you have questions about your account."
      ],
      action: { type: "link", text: "View your library account", url: "https://library.uu.edu/account" },
      attachment: null,
      signature: ["Circulation Desk", "Union University Library"],
      flags: [
        "library-noreply@uu.edu is a real institutional subdomain of uu.edu.",
        "Describes an action you actually took — you placed the hold.",
        "Gives a reasonable window (seven days) instead of a countdown.",
        "Offers a way to decline, which a pressure tactic never does.",
        "No credentials, no attachment, no urgency."
      ],
      explain:
        "Genuine. The strongest signal is that it matches something you did yourself. When a message lines up with a real action you took, that is reassuring — but still check the domain."
    },
    {
      id: "q5",
      verdict: "phish",
      subject: "Final notice: your parcel could not be delivered",
      fromName: "Parcel Notification Service",
      fromAddr: "tracking@parcel-notify-delivery.example",
      replyTo: "",
      dateLabel: "Sat, Oct 11, 8:27 PM",
      body: [
        "Your package could not be delivered because the address on file was incomplete.",
        "A redelivery fee of $1.99 is required before we can release your parcel. This is your final notice — unclaimed parcels are returned to sender after 48 hours.",
        "Please use the button below to pay the redelivery fee and confirm your address."
      ],
      action: { type: "button", text: "Pay $1.99 Redelivery Fee", url: "http://parcel-notify-delivery.example/pay" },
      attachment: { name: "Delivery_Receipt.html", size: "4 KB" },
      signature: ["Parcel Notification Service", "This is an automated message."],
      flags: [
        "You were not expecting a parcel, and the message never names the carrier.",
        "A tiny fee is the hook — the real goal is your card number and billing address.",
        "The 48-hour return threat creates urgency for a package that may not exist.",
        "The attachment is an .html file, which can open a fake payment page in your browser.",
        "The link is http and points to an .example domain with a hyphenated look-alike name."
      ],
      explain:
        "This is a delivery-fee scam. The $1.99 is not the point; it is small enough that people do not stop to question it. Never enter card details from a link in a shipping notification — go to the carrier's site yourself."
    },
    {
      id: "q6",
      verdict: "phish",
      subject: "Payroll: direct deposit information needs re-confirmation",
      fromName: "UU Payroll Services",
      fromAddr: "payroll@uu-payroll.example.com",
      replyTo: "payroll.updates@mail-relay.example.net",
      dateLabel: "Tue, Oct 7, 1:36 PM",
      body: [
        "As part of our annual system migration, all employees and student workers must re-confirm their direct deposit details.",
        "Accounts that are not re-confirmed before the next pay period may experience a delay in payment.",
        "Please review the attached form and return it with your banking information."
      ],
      action: null,
      attachment: { name: "Direct_Deposit_Update_Form.pdf.exe", size: "312 KB" },
      signature: ["UU Payroll Services", "Human Resources · Union University"],
      flags: [
        "The From domain uu-payroll.example.com is not uu.edu, and the Reply-To goes to a completely different domain — replies would go to the scammer.",
        "The attachment is named .pdf.exe. The .exe is the real extension; the .pdf is there to fool you.",
        "Asks for banking details by email. Payroll changes go through an authenticated system, never an emailed form.",
        "Threatens a delayed paycheck, which is a pressure tactic aimed at people who cannot afford it.",
        "The \"annual migration\" excuse is vague and never names a system you could verify."
      ],
      explain:
        "This one is the most dangerous kind: a double extension attachment plus a mismatched reply-to. A .pdf.exe file is an executable, not a document. Banking information should only ever be entered in a system you navigated to yourself."
    }
  ];

  /* ---------------------------------------------------------------------
     INSPECTOR ROUNDS — "Spot the Difference"
     ---------------------------------------------------------------------
     Each round shows the SAME email twice: once as it really was sent, and
     once as a tampered version. Fields whose values differ between `safe`
     and `phish` are the differences the player must click.

     Do not add a manual list of differences — the game computes them by
     comparing the two objects key by key.
     --------------------------------------------------------------------- */
  const inspectorRounds = [
    {
      id: "spot1",
      title: "Round 1 — Account notice",
      scenario: "Both messages claim to be a password-expiry warning from Union IT. Click every field that was changed in the version on the right.",
      safe: {
        fromName: "Union University IT Support",
        fromAddr: "itsupport@uu.edu",
        replyTo: "itsupport@uu.edu",
        subject: "Your Union password expires in 14 days",
        greeting: "Hello {{first}},",
        bodyCallout: "You can change your password from the account settings page in the student portal.",
        linkText: "Change your password",
        linkUrl: "https://uu.edu/portal/account/security",
        signature: "Union University IT Support · Jackson, Tennessee",
        attachment: "No attachments"
      },
      phish: {
        fromName: "Union University IT Support",
        fromAddr: "itsupport@uu-portal.example",
        replyTo: "reset.desk@mail-relay.example.net",
        subject: "Your Union password expires in 14 days",
        greeting: "Hello {{first}},",
        bodyCallout: "You can change your password from the account settings page in the student portal.",
        linkText: "Change your password",
        linkUrl: "http://uu-portal.example/account/verify",
        signature: "Union University IT Support · Jackson, Tennessee",
        attachment: "No attachments"
      },
      lesson:
        "The display name and the visible link text were copied perfectly. What changed is invisible at a glance: the domain after the @, the Reply-To, and where the link actually goes. Hovering a link and reading the address bar are the two habits that catch this."
    },
    {
      id: "spot2",
      title: "Round 2 — Parcel notification",
      scenario: "A shipping update. One version is what the carrier actually sent; the other has been altered. Click the fields that differ.",
      safe: {
        fromName: "Ridgeline Shipping",
        fromAddr: "notifications@ridgelineshipping.com",
        replyTo: "support@ridgelineshipping.com",
        subject: "Your package is out for delivery",
        greeting: "Hello {{first}},",
        bodyCallout: "Your package is out for delivery today and requires no action. Track it any time from your account.",
        linkText: "Track your package",
        linkUrl: "https://ridgelineshipping.com/track/RD884120773US",
        signature: "Ridgeline Shipping Customer Care",
        attachment: "No attachments"
      },
      phish: {
        fromName: "Ridgeline Shipping",
        fromAddr: "notifications@ridgelineshipping.com",
        replyTo: "billing@ridgeline-shipping-pay.example",
        subject: "Your package is on hold — payment required",
        greeting: "Dear Customer,",
        bodyCallout: "Your package is on hold and will be returned unless a redelivery fee is paid within 48 hours.",
        linkText: "Trac your package",
        linkUrl: "http://ridgeline-shipping-pay.example/pay-now",
        signature: "Ridgeline Shipping Customer Care",
        attachment: "Invoice_884120773.html"
      },
      lesson:
        "This tampered version reuses the real sender address, which is why the From line alone is not enough. The tells are the greeting switching to \"Dear Customer,\" the threat and fee, the typo in the link text, the look-alike payment domain, and an .html attachment pretending to be an invoice."
    },
    {
      id: "spot3",
      title: "Round 3 — Financial aid notice",
      scenario: "A message about financial aid verification. Only one of these came from the university. Click every field that changed.",
      safe: {
        fromName: "Union University Student Financial Services",
        fromAddr: "finaid@uu.edu",
        replyTo: "finaid@uu.edu",
        subject: "Action needed: one item missing from your file",
        greeting: "Hello {{first}},",
        bodyCallout: "Our office needs one additional document to complete your file. Sign in to your financial aid portal to see the specific requirement and submit it securely.",
        linkText: "Open the financial aid portal",
        linkUrl: "https://uu.edu/finaid/portal",
        signature: "Student Financial Services · Union University",
        attachment: "No attachments"
      },
      phish: {
        fromName: "Union University Student Financial Services",
        fromAddr: "finaid@uu-edu-financial.example",
        replyTo: "finaid@uu-edu-financial.example",
        subject: "Action needed: one item missing from your file",
        greeting: "Hello {{first}},",
        bodyCallout: "Our office needs one additional document to complete your file. Sign in to your financial aid portal to see the specific requirement and submit it securely.",
        linkText: "Open the financial aid portal",
        linkUrl: "https://uu.edu.finaid-secure.example/portal",
        signature: "Student Financial Services · Union University",
        attachment: "No attachments"
      },
      lesson:
        "The link is the whole trick. It starts with https://uu.edu, which reads as safe, but the real domain is whatever sits immediately before the first single slash — here, finaid-secure.example. Subdomains can be bought by anyone. Read the address right-to-left from the first slash."
    }
  ];

  /* ---------------------------------------------------------------------
     QR SCENARIOS — "Scan it — is it real?"
     ---------------------------------------------------------------------
     A QR code is just a link you cannot read. Each card below represents a
     poster, flyer, or table tent someone might encounter on campus.

     `shownUrl` is the FICTIONAL destination the card represents, and it is
     displayed as text so the lesson works even without a phone.

     The real QR encodes an internal CDEC explainer page, so scanning it is
     always safe. That page tells the player what the code represented and
     whether it should have been trusted.
     --------------------------------------------------------------------- */
  const qrScenarios = [
    {
      id: "qr1",
      title: "Study-room booking poster",
      scenario: "A flyer taped to a library table advertises a faster way to book group study rooms.",
      shownUrl: "https://uu.edu/library/study-rooms",
      result: "legit",
      why: [
        "The host is uu.edu itself, the university's real domain.",
        "There is no subdomain trickery — nothing is inserted before uu.edu.",
        "It uses https, and the path is a plain readable page rather than a redirect.",
        "Booking a room is a normal university action, so a university link is the expected destination."
      ]
    },
    {
      id: "qr2",
      title: "Parking ticket payment sticker",
      scenario: "A sticker placed over a campus parking kiosk says you can pay a citation online and avoid a late fee.",
      shownUrl: "http://uu-parking-payments.example/citation?id=88213",
      result: "suspect",
      why: [
        "The domain is uu-parking-payments.example, not uu.edu. Hyphenated look-alikes are the most common trick.",
        "It is http, not https — anything you type on that page travels unencrypted.",
        "It carries a query string with an ID, a pattern used to make a fake page feel personalized.",
        "A sticker over an official kiosk is a classic attack. Look for a real printed notice or go to the university's own site."
      ]
    },
    {
      id: "qr3",
      title: "Wi-Fi login QR tent card",
      scenario: "A table tent near the lobby says \"Scan to join Campus Guest Wi-Fi\" and asks you to sign in with your school account.",
      shownUrl: "https://uu.edu-wifi-login.example/portal",
      result: "suspect",
      why: [
        "The domain ends in uu.edu-wifi-login.example. The real domain is the last part before the first slash, so this belongs to someone else entirely.",
        "The dots make the eye stop at \"uu.edu\" long before it reaches the actual domain.",
        "A Wi-Fi captive portal never needs your main university password.",
        "Physical placement is not proof. Anyone can set a tent card on a table."
      ]
    }
  ];

  /* ---------------------------------------------------------------------
     SIGNAL DICTIONARY — used by the link checker
     --------------------------------------------------------------------- */
  const lookalikePatterns = [
    "uu.edu", "union.edu", "unionuniversity", "uu-portal", "uu-login",
    "uu-mail", "uuwebmail", "uu-finaid", "uu-payroll", "uu-parking"
  ];

  const suspiciousTlds = [
    ".example", ".zip", ".mov", ".top", ".xyz", ".click", ".link", ".work",
    ".rest", ".gq", ".tk", ".ml", ".cf", ".buzz", ".surf", ".quest", ".monster"
  ];

  const shorteners = [
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly",
    "rebrand.ly", "cutt.ly", "shorturl.at", "rb.gy", "tiny.cc"
  ];

  /* ---------------------------------------------------------------------
     GENERAL PHISHING GUIDANCE — reused on the hub page
     --------------------------------------------------------------------- */
  const redFlagGuide = [
    {
      title: "Check the domain, not the name",
      body: "A display name is typed in by whoever sent the message. Only the part after the @ is real. Union mail comes from uu.edu, and a message from \"Union University IT\" at a gmail.com address is not from Union."
    },
    {
      title: "Read links right-to-left",
      body: "The real domain is the text immediately before the first single slash. In https://uu.edu.secure-login.example/portal, the actual destination is secure-login.example. Anything before that can be faked with cheap subdomains."
    },
    {
      title: "Treat urgency as a warning",
      body: "Deadlines measured in hours, threats of account closure, and warnings about losing a paycheck are pressure tactics. Real offices give you normal amounts of time."
    },
    {
      title: "Never enter a password from a link",
      body: "If a message tells you to sign in, open a new tab and navigate to the site yourself. That single habit defeats most credential phishing."
    },
    {
      title: "Suspect unexpected attachments",
      body: "Watch for double extensions like .pdf.exe, and for .html attachments, which open a fake login page in your browser. When in doubt, do not open it."
    },
    {
      title: "Report it instead of deleting it",
      body: "Deleting a phishing email hides it from everyone else. Forward it to your IT department so they can block the sender and warn the campus."
    }
  ];

  const reportSteps = [
    {
      title: "Do not click, and do not reply",
      body: "Replying confirms your address is live and gets you more mail. Just leave it alone."
    },
    {
      title: "Forward it to IT",
      body: "Send the original message to your university IT or security team. Note the sender's full address in your note, not just the display name."
    },
    {
      title: "If you already clicked",
      body: "Change your password from a device you trust, turn on multi-factor authentication, and tell IT what you entered. Reporting early is far better than reporting late."
    }
  ];

  return {
    org, leadership, history, videos,
    quizEmails, inspectorRounds, qrScenarios,
    lookalikePatterns, suspiciousTlds, shorteners,
    redFlagGuide, reportSteps
  };
})();
