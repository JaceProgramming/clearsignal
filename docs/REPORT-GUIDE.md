# ClearSignal: full briefing and guide for the slides and the report

This file is for someone who has never seen the project. Part A explains everything: the background, the idea, the whole system and the links. Part B says exactly what to put in the 6-slide deck and in the written report. You can make both files from this document alone.

It describes the product as it is now (Round 3.2, 2026-12-06). `README.md` and `docs/team-guide/` still describe an older version in places; where they differ, this file is right.

## Links

| What | Link |
|---|---|
| Live app (published domain) | https://clearsignal.simjae325.workers.dev |
| Advanced view of the live app | https://clearsignal.simjae325.workers.dev/?advanced=1 |
| Source code | https://github.com/JaceProgramming/clearsignal |
| Demo video (YouTube, unlisted) | TODO: add the link |
| Deck (PDF) | TODO: add the link |

The product was renamed from "Signal in the Noise" to **ClearSignal** on 2026-12-06. The live app is at https://clearsignal.simjae325.workers.dev; the earlier address (signal-in-the-noise.simjae325.workers.dev) was closed the same day. Use "ClearSignal" in the deck, the report and the video; "Find the signal in the noise" works as the tagline.

Team name: **Elephant**. Member names and roles: TODO.

---

# Part A. What the project is

## A1. In one sentence
ClearSignal reads thousands of server log lines, sets aside the normal ones with simple rules, sends only the few suspicious "attack stories" to an AI for a plain-English explanation, blocks the most dangerous one by itself and emails the owner.

## A2. Background: the problem
- Every server writes a **log**: one line per request, with the time, the visitor's address (IP), the page and the result. A small business produces thousands of lines an hour.
- An attack leaves traces in the log, but they are a few lines hidden among thousands of normal ones. That is the "signal in the noise".
- Large companies have a security team (a SOC) and costly tools (a SIEM) to watch logs. A small company or a solo developer has neither, so nobody reads the log and attacks are found late.
- Sending every log line to an AI is not the answer either: it is slow, it costs money on every run, and the AI can be wrong about ordinary traffic.
- Add one statistic here with a named source and year (for example on how long breaches go unnoticed at small companies). Do not use a number without a source.

## A3. The idea
Two stages, cheap first and smart second:
1. **Stage 1, rules.** Ordinary code with fixed rules checks every line. It is fast, free and gives the same answer every time. It drops about 98% of the lines as normal.
2. **Stage 2, AI.** Only the suspicious lines that link into one story (an "attack chain") go to the AI. The AI never sees the raw log. It explains what happened in plain English and gives a risk score from 0 to 100.

Then the tool acts on the score instead of only showing an alert:

| Risk score | What happens |
|---|---|
| 90 or more | Blocked automatically, and the owner gets an email |
| 70 to 89 | The owner sees one **Block** button |
| Below 70 | Watched only |

## A4. Who it is for
The owner of a small business or a solo developer with no security training. So the main screen has one button, everyday English and no technical words. The technical detail is still there, behind a switch called Advanced view.

## A5. What the user sees
1. **Start screen.** A headline, "Are we under attack?", and one button, **Check my logs**. Under "More options": use my own log file, or try a quiet day.
2. **Progress.** Three plain steps: reading lines, setting aside normal traffic, asking the AI about what is left.
3. **Result**, on one page:
   - a status card (for example "1 attack blocked", "2 more need your OK") with an **AI: live** or **AI: cached** badge;
   - a risk gauge showing the highest score;
   - three tiles with small charts: lines checked, incidents, when it happened;
   - an incidents table, highest risk first, each row with a risk bar and one action: **Block**, or "Blocked" with **Undo**.
4. **Open a row** to read the story step by step, the next steps (for example "reset this user's password") and a box called "What the AI says".
5. **Settings.** An Auto-protect switch, the owner sign-in and the Advanced view switch.
6. **Owner mode** (after the password): the AI call is live, the alert email is sent, and a **Send test email** button appears.
7. **Advanced view.** The pipeline, a table of the AI's assessments, the raw log feed, the MITRE ATT&CK mapping, copyable firewall rules, a downloadable incident report, the cost comparison and the audit log.

## A6. The built-in sample log
The **Check my logs** button runs one bundled log of 3,500 lines. It is synthetic (made up, from a fixed seed) and holds four separate stories inside normal traffic:

| # | Story in plain words | Result |
|---|---|---|
| 1 | Someone tries leaked passwords on many accounts, gets into one, then downloads customer files | Risk 92: blocked automatically, email sent |
| 2 | A leaked API key is used from several places, gives itself admin rights, then downloads data | Risk 88: needs the owner's OK |
| 3 | One visitor scans the website for hidden pages, then tries to break in through the address bar | Risk in the 70s: needs the owner's OK |
| 4 | Someone guesses the password of one account nine times and fails | Watched only, never sent to the AI |

Numbers the app computes for this log: **3,500 lines read, 85 suspicious, 3,415 set aside (97.6%), 3 attack chains, 1 watch item.**

"Try a quiet day" runs a second log: **1,050 normal lines, 0 alerts, the AI is not called.** That log contains nine "decoys", normal events that look a little like attacks (an office where many people share one address, a forgotten password, a real admin change, a big but legitimate download). None of them raises an alert. This is the proof against false alarms.

## A7. The eight rules (Stage 1)

| Rule | Plain meaning | Fires when |
|---|---|---|
| R1 | Trying leaked passwords on many accounts | 10 or more failed logins from one address in 60 s, on 5 or more users |
| R2 | Login from the attacker's address | a successful login from an address that R1 flagged in the last 15 min |
| R3 | Mass download of data | 20 or more exports, or 50 MB or more, by one account in 5 min |
| R4 | One key used from many places | one API key seen from 3 or more addresses in 10 min |
| R5 | A normal account doing admin work | a successful admin request by a non-admin |
| R6 | Scanning the site | 15 or more "not found" or "forbidden" answers on 15 or more pages in 60 s |
| R7 | Injection attempts | 3 or more requests with attack patterns in the address in 5 min |
| R8 | Guessing one account's password | 8 or more failed logins on one user from one address in 5 min |

**Chains.** Two rule hits join into one chain when they share an address, a user or a key and happen within 30 minutes of each other. A chain needs at least two hits. A single hit is only "watched". Full detail: `docs/DETECTION.md`.

## A8. The AI (Stage 2)
- Model: **Gemini 3.1 Flash-Lite** (Google), a low-cost model.
- It receives one chain and that chain's flagged lines only (16, 14 and 46 lines for the three chains), never the 3,500.
- It returns a plain explanation of the impact, MITRE ATT&CK technique tags and a risk score.
- It always answers: there is a 4-second limit, and after that the app shows a saved answer. The badge always says which one is on screen: **AI: live** with the model name and the time taken, or **AI: cached**.
- The live call runs only for the owner (after the password), so visitors to the public site never spend the owner's money. They see the saved answer.
- Scores repeat from run to run (temperature 0).

## A9. The response
- **Auto-block.** A chain with risk 90 or more is blocked without a click when Auto-protect is on. Every block has **Undo**.
- **The block is simulated.** It happens in the browser: the attacker's later requests appear as "403 BLOCKED" while normal visitors stay OK. The screen says so. The firewall rules shown in Advanced view are real text that could be pasted into Nginx or a Cloudflare firewall.
- **The email is real.** In owner mode the server sends an alert through Resend: what happened, what was blocked, what to do next and how many incidents wait for approval. **Send test email** sends one on demand for the demo.
- **Also available:** a downloadable incident report, a 5-line summary to paste into chat, and an audit log of every action.

## A10. Why the two stages save money
Sending only the suspicious lines means far fewer tokens (the unit an AI is billed in). The app computes the comparison and shows it in Advanced view as "with filter" against "without filter": tokens, estimated cost and estimated time. Read the ratios from the screen for the 3,500-line log. For reference, the older single-attack sample (1,240 lines) gave about 54 times fewer tokens and about 20 times lower cost. On a quiet day the AI is not called at all, so the cost is zero. Method and price source: `docs/DETECTION.md` §5.

## A11. How it is built

| Part | Technology |
|---|---|
| Web app | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Hosting | Cloudflare Workers, through vinext |
| Rule engine | plain TypeScript, no outside calls, same result every time |
| AI | Gemini 3.1 Flash-Lite through the Gemini API |
| Email | Resend |
| Tests | Vitest unit tests for every rule, every expected number and the decoys |

```
log lines ──> Stage 1: 8 rules ──> rule hits ──> chains (shared address, user or key, within 30 min)
  3,500          97.6% set aside        85 lines          3 chains + 1 watch item
                                                             │
                                             Stage 2: AI, one chain at a time
                                             (4 s limit, saved answer if slow)
                                                             │
                                          risk ≥ 90: auto-block + email to the owner
                                          70–89: Block button    below 70: watch
```

- One page and one server endpoint (`/api/analyze`). No database: nothing is stored on the server.
- Secrets (the AI key, the email key, the owner password, the admin address) stay on the server. They are never in the code, the page or the logs, and the admin address is shown masked ("j***@…").
- Every number on screen is computed while the app runs. None is typed in by hand.

## A12. How it was made
- **Before the event:** only instructions, design documents, safety checks for the AI coding tool and a clickable mock-up. No app code.
- **During the event:** the app code was written with **Claude Code** (Anthropic's AI coding assistant) as three parallel sessions, each with its own part: the rule engine and data, the screen, and the AI and response. A fourth session merged the work, ran the checks and tested the live site.
- **Three rounds in one day:**
  1. **Round 1:** the two-stage pipeline with two attack stories and a technical dashboard.
  2. **Round 2:** evidence for every alert ("12 failed logins against a limit of 10"), the MITRE ATT&CK map, support for real Nginx and Apache logs, an attacker who changes address.
  3. **Round 3:** the judges said the screen was too technical and too busy for a non-technical owner, that it told only two attack stories and that the response was manual. The team rebuilt the first screen as one button with a plain result, grew the engine to 8 rules and a mixed log with 3 chains, and added auto-block and the real email.

## A13. Limits to state openly
- All data is synthetic. No real company's logs are used.
- The block is simulated in the browser; it does not change a real firewall.
- On the public site without the password, the AI answer is a saved one and no email is sent.
- The email goes to one configured admin address.
- A plain web-server log has no user or key in it, so only the rules that need an address and a URL (R6, R7) work fully on it.

## A14. What comes next
Real log sources (a live feed instead of a file), a real firewall connection so the block takes effect, alerts to chat apps, more rules, and accounts for more than one owner.

## A15. Words to know

| Word | Plain meaning |
|---|---|
| Log | A line the server writes for every request |
| IP address | The network address of a visitor |
| SOC / SIEM | A security team / the tool it uses to watch logs |
| Rule engine | Code with fixed rules; no AI |
| Attack chain | Several suspicious events linked into one story |
| LLM | The kind of AI that reads and writes text |
| Token | The unit an AI is billed in |
| MITRE ATT&CK | A public catalogue of attack techniques |
| API key | A secret code a program uses to reach a service |
| 403 | The web answer for "forbidden" |
| Live / cached | A real AI call / a saved AI answer |

---

# Part B. What to put in the deck and the report

The organisers' judging rubric is not in this repository. This part follows the judges' Round 3 feedback and the usual criteria: problem, innovation, technical depth, working demo, impact and clarity. If a rubric is published, map each slide to it.

## B1. Rules for both files
- **Every number comes from the live screen or from a test.** Open the app, read the figure, copy it.
- **One sourced statistic** for the problem.
- **Say what is simulated:** the block is simulated, the email is real, the data is synthetic.
- **Never show a secret:** no password, no key, no full admin address. Hide the address in the inbox screenshot.
- **Plain words**, the same way the product speaks.
- **The same four links** in both files: live app, video, deck, source code.

## B2. Numbers to use

| Fact | Value | Where to check it |
|---|---|---|
| Sample log | 3,500 lines | result screen |
| Suspicious lines | 85 | result screen |
| Set aside as normal | 97.6% | result screen |
| Attack chains | 3, plus 1 watch item | incidents table |
| Rules | 8 | section A7 |
| Highest risk | 92, blocked automatically | risk gauge |
| Second attack | 88, needs approval | incidents table |
| Quiet day | 1,050 lines, 0 alerts, AI not called | "Try a quiet day" |
| Decoys that stay silent | 9 | section A6 |
| AI time limit | 4 s | section A8 |
| Token and cost ratios | read from the screen | Advanced view |
| Rule engine time | read from the screen | Advanced view |
| Number of tests | read from `npm test` | terminal |

## B3. The 6 slides

| # | Slide | Content | Picture |
|---|---|---|---|
| 1 | Problem | A small team has thousands of log lines and no security team. One sourced statistic. The user: a non-technical owner or a solo developer. (A2, A4) | A large number with one line under it |
| 2 | Solution and demo | "One button. One answer. The dangerous attack is already blocked, and you got an email." The live link and a QR code. (A1, A5) | The result screen |
| 3 | How it works | 3,500 lines → 8 rules → 85 suspicious → 3 attack stories → the AI explains each. The AI never sees the raw log. The three risk levels. (A3, A7, A8) | The funnel from A11 |
| 4 | Why it is different | Four proofs with one number each: cheaper (the ratios), no false alarms (1,050 lines, 0 alerts), it acts (auto-block and a real email), it is honest (the live / cached badge and the 4 s limit). (A6, A8, A9, A10) | Four tiles |
| 5 | We listened, impact, next | Before and after the judges' feedback: too technical → one plain page; two attack stories → 8 rules and 3 chains; manual response → auto-block and email. Who benefits, and what is next. (A12, A14) | A before / after table |
| 6 | Team and links | Team Elephant, names and roles. The four links. Credits: Claude Code, vinext, Gemini, Resend, Cloudflare. | QR codes |

Appendix, only if extra slides are allowed: the rule table (A7), the diagram (A11), the test results.

Design: white background, black text, one accent colour (blue `#2563eb`), the same look as the app. About 20 words a slide. One idea a slide.

## B4. The report (PDF, 4 to 6 pages)

| # | Section | Take it from |
|---|---|---|
| 1 | Summary: problem, solution, result numbers, the four links (half a page) | A1, B2, Links |
| 2 | Problem and user | A2, A4 |
| 3 | The idea | A3 |
| 4 | Walk-through with 4 or 5 screenshots, one line each | A5, B5 |
| 5 | The sample log and what the tool finds in it | A6 |
| 6 | Detection: the rules and how chains form | A7 |
| 7 | AI use: what it receives, what it returns, the time limit, live and cached | A8 |
| 8 | Response: auto-block, email, report | A9 |
| 9 | Architecture and stack, with the diagram | A11 |
| 10 | Evidence: tests, expected against actual numbers, the cost comparison | B2, A10 |
| 11 | Security and honesty | A11, A13 |
| 12 | How it was built, and the three rounds | A12 |
| 13 | Limits and next steps | A13, A14 |
| 14 | Team and credits | Links |

## B5. Screenshots to take

| # | Screen | Used in |
|---|---|---|
| 1 | Start screen with the one button | report 4 |
| 2 | Result: status card, risk gauge, tiles, incidents | slide 2, report 4 |
| 3 | An open incident with "What the AI says" and the AI: live badge | slide 4, report 7 |
| 4 | A blocked incident with Undo | report 8 |
| 5 | The alert email in the inbox, address hidden | slide 4, report 8 |
| 6 | Quiet day: 0 alerts | slide 4 |
| 7 | Advanced view: cost comparison and timings | slide 4, report 10 |

Take them on the live site, signed in as the owner, at one window size.

## B6. Checklist before export
- [ ] Every number matches the live screen.
- [ ] The statistic has a source and a year.
- [ ] No secret and no full email address in any picture.
- [ ] "Simulated block, real email, synthetic data" appears in both files.
- [ ] The four links open from a phone in a private window.
- [ ] The deck has 6 slides; no text is cut off in either PDF.
- [ ] The deck and video links replace the TODO lines at the top of this file and in `README.md`.

## B7. Still needed
- The organisers' rubric, if there is one.
- Member names and roles.
- The YouTube link.
- A working alert email for screenshot 5. The test sender only delivers to the address the Resend account was registered with (`docs/DEPLOY.md`).
