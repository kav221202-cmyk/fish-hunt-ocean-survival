# Browser regression checklist — Fish Hunt: Ocean Survival

Use a local server (`py -m http.server 5500`) and open `http://localhost:5500`. Record actual outcomes in `docs/phase-7-test-results.md`. Status options: Pass, Fail, Blocked, Not run.

## Startup and UI
- [ ] Page loads over localhost; no fatal module/import errors.
- [ ] Canvas, HUD, toolbar, identity card, mission card, puzzle card and statistics render.
- [ ] Browser console has no unexplained errors.
- [ ] Check desktop and narrow/mobile viewport; verify no unintended horizontal overflow.
- [ ] Check keyboard focus visibility and form labels; check touch controls if available.

## Identity
- [ ] Guest cannot start with the overlay button or keyboard.
- [ ] Valid username and made-up 6–12 digit PIN create a profile.
- [ ] Duplicate username (including different letter case) is rejected.
- [ ] Invalid username/PIN is rejected with useful feedback.
- [ ] Correct credentials sign in; incorrect PIN keeps gameplay locked.
- [ ] Sign out stops an active round and relocks gameplay.
- [ ] Reload/session behaviour matches documentation.
- [ ] If feasible, inspect browser storage: raw PIN is not stored; note that verifier and local account storage are still client-controlled.
- [ ] If feasible, test unavailable storage/Web Crypto and confirm a clear error rather than silent access.

## Gameplay
- [ ] Start a round after signing in.
- [ ] WASD and arrow-key movement work; player stays within the play area.
- [ ] Collecting food updates score and food count.
- [ ] Shark collision changes health according to game rules; invulnerability prevents immediate repeated damage if designed.
- [ ] Pause button, P and Escape pause/resume correctly; timer and hazards freeze while paused.
- [ ] Timer expiry and health depletion end the round correctly.
- [ ] Restart resets round state.
- [ ] Shield, bonus-score and slow-current power-ups work and expire.
- [ ] Sound toggle behaves as expected; saved preference works when storage is available.
- [ ] Best score, rounds completed, food total and score total update/persist as designed.

## Fish Game API / treasure
- [ ] Load a practice puzzle; observe loading, image and answer form.
- [ ] Invalid/wrong answers give feedback and do not grant reward.
- [ ] Correct answers produce success feedback.
- [ ] On a gameplay run, the tenth food item triggers one treasure challenge for that dive.
- [ ] Correct gameplay answer gives the intended +50 points and 8-second shield; challenge closes and play resumes as designed.
- [ ] Trigger or observe API/network/CORS failure if feasible; record exact status/message and verify core gameplay remains recoverable.
- [ ] Inspect Console and Network tab; record the actual API outcome.

