# Fish Hunt: Ocean Survival

**Fish Hunt: Ocean Survival** is a browser-based 2D survival game built with HTML, CSS, and vanilla JavaScript for the CIS045-3 Distributed Service Architectures assignment. The player collects food, avoids sharks, manages health and time, and can solve a puzzle supplied by the University of Bedfordshire Fish Game API.

## Project status

The implementation includes the core survival game, game systems, API integration, event-based coordination, and a browser-only virtual identity demonstration. Phase 7 adds a documented validation process and static checks. JavaScript syntax checks were run against all four source modules while preparing this package and passed. **Full browser regression tests, visual checks in the user's browser, and a live API test have not been independently executed as part of this package preparation.** Their outcomes must not be inferred from the static checks; record observed results in `docs/phase-7-test-results.md` after execution.

## Features

### Survival gameplay

- Move using **W/A/S/D** or the arrow keys.
- On-screen directional controls are provided for smaller/touch screens.
- Collect food to increase score.
- Avoid sharks; collisions affect health and use temporary hit invulnerability.
- Survive the 60-second round while the difficulty increases.
- Pause/resume using the Pause button, `P`, or `Escape`.
- The game pauses automatically when the browser window loses focus.
- Collect shield, bonus-score, and slow-current power-ups.
- Optional generated sound effects use the Web Audio API; the sound preference is saved when browser storage is available.
- Best score and aggregate round, food, and score statistics are stored locally when storage is available.

### Fish Game API treasure challenge

- Requests a puzzle from the external Fish Game API using HTTP `GET` and JSON.
- After the configured food milestone (10 items in the current source), a treasure challenge is intended to trigger once per dive.
- Players enter the fish and chest values shown by the puzzle image.
- A correct gameplay challenge answer is intended to grant **50 points** and an **8-second shield**; practice puzzles do not grant gameplay rewards.
- Loading and error feedback are handled by the API adapter and UI.
- Availability depends on internet access, the external service, and browser CORS policy. If the request fails, record the actual message and whether gameplay remains usable.

### Virtual identity (coursework demonstration)

- Create a local demo profile, sign in, and sign out.
- Usernames are 3–20 characters and allow letters, numbers, underscores, and hyphens; lookup is case-insensitive.
- PINs must be 6–12 digits. Use a made-up PIN only; never reuse a real credential.
- A random salt and PBKDF2-HMAC-SHA-256 verifier (150,000 iterations, 256-bit output) are stored instead of the raw PIN.
- Profile records are stored in `localStorage`; the current signed-in username is held in `sessionStorage`.
- Gameplay is gated until a profile is signed in. Signing out stops the active round and returns the game to its locked state.
- Authentication lifecycle events do not include the raw PIN or verifier.

**Security limitation:** this is not production-grade authentication. All client code and browser storage are controlled by the user, and there is no trusted server enforcing identity or authorizing scores/rewards. Numeric PINs have limited entropy. Do not use real credentials or sensitive information.

## Run locally

Use a local HTTP server; do not open `index.html` directly using a `file://` URL.

From the project root (the directory containing `index.html`):

```powershell
py -m http.server 5500
```

If `py` is unavailable:

```bash
python -m http.server 5500
```

Open <http://localhost:5500>. Alternatively, use the VS Code Live Server extension. Stop the Python server with `Ctrl+C`.

## Controls

| Input | Action |
|---|---|
| `W`, `A`, `S`, `D` or arrow keys | Swim |
| `P` or `Escape` | Pause/resume during a round |
| Space | Start/restart where allowed by the current game state |
| On-screen directional buttons | Swim on supported touch devices |
| Pause button | Pause/resume the round |
| Sound button | Toggle sound effects |
| Virtual Identity panel | Create a demo profile, sign in, or sign out |
| Ocean Puzzle panel | Load a practice puzzle when the external API is available |

## Project structure

```text
fish-hunt/
├── index.html
├── README.md
├── styles/
│   └── main.css
├── src/
│   ├── main.js                 # Game state, simulation, rendering, UI and integration
│   ├── api/
│   │   └── fishApi.js          # HTTP request and API response validation
│   ├── auth/
│   │   └── profileAuth.js      # Browser-only demo profile workflow
│   └── events/
│       └── gameEvents.js       # Shared custom-event names/helpers
├── scripts/
│   └── phase-7-static-check.ps1
├── tests/
│   └── browser-regression-checklist.md
└── docs/
    ├── api-investigation.md
    ├── phase-1-test-results.md
    ├── phase-2-test-results.md
    ├── phase-3-test-results.md
    ├── phase-4-test-results.md
    ├── phase-5-test-results.md
    ├── phase-6-test-results.md
    └── phase-7-test-results.md
```

## Architecture and coursework concepts

- **Separation of concerns:** `index.html` defines the page structure, `styles/main.css` defines presentation, and `src/main.js` coordinates game state and the UI. The main module is still relatively large and could be decomposed further in future work.
- **Low coupling:** the API-specific network and response handling is isolated in `src/api/fishApi.js`, so the rest of the game does not need to know HTTP details.
- **Validation and error handling:** the API adapter checks HTTP status, JSON parsing, required values, and the puzzle image URL before returning data.
- **Event-based interoperability:** `src/events/gameEvents.js` centralizes custom events used for communication between features. These events coordinate code in the same browser; they are not a distributed message broker.
- **State-driven gameplay:** game modes, timer, health, score, hazards, power-ups and treasure challenge state coordinate the round lifecycle.
- **Persistence:** `localStorage` stores local statistics, preferences and demo account records; `sessionStorage` stores the current demo session marker. Storage can be edited or cleared by the user.
- **Responsive and accessible UI:** semantic form labels, button types, live status regions, keyboard controls, focus styles, and responsive CSS support usability. These should still be checked in the target browser and viewport sizes.

## Phase 7 — validation and evidence

Phase 7 focuses on static validation, browser regression testing, evidence capture, and recording limitations rather than adding new gameplay features.

### Static checks performed for this package

The following commands were executed with Node.js v22.16.0 and each returned exit code `0`:

```bash
node --check src/main.js
node --check src/api/fishApi.js
node --check src/events/gameEvents.js
node --check src/auth/profileAuth.js
```

These checks validate JavaScript syntax only. They do not prove that the browser UI works, the API is reachable, or gameplay paths pass end-to-end tests.

### Browser checks and evidence

The browser regression checklist is in `tests/browser-regression-checklist.md`; the Phase 7 results log is `docs/phase-7-test-results.md`. Record actual outcomes for profile creation/sign-in/sign-out, gameplay movement, scoring, collisions, timer, pause/resume, power-ups, treasure challenge, API success/failure, storage behaviour, console output and responsive controls. Capture genuine screenshots in an `evidence/` folder if required by the assignment. Do not mark browser tests as passed unless they were run and observed.

## Known limitations and recommended improvements

1. **Authentication:** replace the local demonstration with a trusted authentication provider or backend only if the assignment/lecturer requires it. A real system needs server-side authorization and secure session handling.
2. **API dependency:** the puzzle service can be unavailable or blocked by CORS. The game should show a clear error and remain recoverable; document what happens in the test environment.
3. **Local records:** browser-stored scores and statistics are not tamper-resistant or synchronized across devices.
4. **Main-module size:** `src/main.js` currently coordinates many responsibilities. A future refactor could extract rendering, input, audio, statistics and challenge UI into focused modules, but avoid a broad refactor during final validation unless a defect requires it.
5. **UI/UX validation:** verify at desktop and narrow/mobile widths; check contrast, keyboard focus, form validation, overlay readability and touch target sizes in the actual browser.
6. **Evidence quality:** use screenshots from the running application and maintain a clear link between test IDs, observed outcomes, and screenshots/defect IDs.

## References

- University of Bedfordshire Fish Game API documentation: <https://marcconrad.com/uob/fish/doc.php>
- MDN Web Docs — Fetch API: <https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API>
- MDN Web Docs — Web Crypto API: <https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API>
- MDN Web Docs — `localStorage`: <https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage>
- MDN Web Docs — `sessionStorage`: <https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage>
- OWASP Authentication Cheat Sheet: <https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html>
- OWASP Password Storage Cheat Sheet: <https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html>
