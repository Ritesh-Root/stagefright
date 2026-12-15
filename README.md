# StageFright

Rehearse a talk on a teleprompter while your webcam reads your pulse, then see which lines of your script ran hot.

StageFright is a desktop app (Electron) built on the [Presage SmartSpectra SDK](https://physiology.presagetech.com/). You paste your script, sit through a short calibration, and rehearse one cue at a time with a clicker or the keyboard. Afterwards the script comes back as a cue sheet: each line is marked Steady, Warm or Hot against your own speaking baseline, and you can open any line to see the pulse trace behind it.

> Rehearsal feedback only. Not a medical device; it does not diagnose or treat anything.

## How it works

1. **Script.** Paste your talk. Each non-empty line becomes a cue; a line longer than about 200 characters is split at sentence ends.
2. **Calibrate (about 2 minutes).** 60 seconds sitting still, then 45 seconds reading a neutral passage aloud at presenting volume. Speaking raises everyone's pulse, so the second baseline is the one each cue is compared with.
3. **Rehearse.** The current cue is large, the next one dim. Space, Right arrow or Page Down moves on (most presentation clickers send these); Left or Page Up goes back; Esc ends the run. After the last cue there is an 8-second hold so the pulse reading can catch up.
4. **Review.** Each cue gets a level, a reason in plain words, and a detail view with its pulse trace. Run the same script again and the review shows what changed per cue.

### Signals and scoring

| SDK signal | Used for |
| --- | --- |
| Pulse rate | Main signal per cue, against the speaking baseline |
| HRV (RMSSD) | Shown in the calibration summary when a stable value arrives |
| Blinking | Blink rate per cue against the speaking baseline |
| Expressions | Share of fear and surprise per cue against the baseline |
| Validation status | Framing and lighting hints, signal-quality dot |

- The SDK's pulse is a rolling average that trails speech by about 6 seconds, so each cue is read 6 seconds late.
- A cue is **Warm** when its median pulse is 7% or more above your speaking baseline, and **Hot** at 15% or more.
- Two face signals each add a reason and raise the cue one level: blinking at 1.6× your baseline rate or more, and a rise of 0.15 or more in the fear-plus-surprise expression share. They are only read on cues of 5 seconds or longer.
- A cue shorter than 4 seconds is read over a 4-second pulse window centred on it. A cue with no steady pulse value in its window is marked "No steady reading".
- If pulse never steadies during calibration, or your key has no pulse access, StageFright offers a "blinks and expressions only" mode and says so on the review.

Breathing is not used: it can't be measured while you talk.

## Requirements

- macOS on Apple silicon, Linux, or Windows x64 (the platforms the SDK ships for)
- Node.js 20 or newer
- A webcam, a face in good front light, shoulders in frame
- A Presage API key from [physiology.presagetech.com](https://physiology.presagetech.com/). Without a key StageFright runs in **simulated mode**: the whole flow works, the readings are generated, and a banner says so on every screen.

## Setup

```bash
git clone <this repo>
cd stagefright
npm ci
```

Run with simulated signals:

```bash
npm start -- --simulate
```

Run with the SDK:

```bash
read -rs SMARTSPECTRA_API_KEY && export SMARTSPECTRA_API_KEY && npm start
```

Paste the key and press Enter. It isn't shown and doesn't go into shell history.

The first `npm start` downloads the Electron binary. On macOS the system asks for camera access the first time.

If you start it from a VS Code terminal and Electron behaves like plain Node, that terminal has set `ELECTRON_RUN_AS_NODE`. Run `env -u ELECTRON_RUN_AS_NODE npm start` instead.

## Consent and data handling

StageFright asks for consent on first launch and reminds you before each calibration. It only runs while you are on the calibration or rehearsal screen, and the camera light goes off when you leave them.

**Computed on your computer.** The SDK turns camera frames into numbers: pulse rate, HRV, blinks and expression scores. StageFright never saves or sends video, images or audio.

**Stored on your computer.** Your scripts, and for each run the cue timings, the numbers above, your baselines and the scores. They live in the app's local storage (IndexedDB in Electron's user-data folder, for example `~/Library/Application Support/stagefright` on macOS). Nothing is uploaded. They stay until you delete them.

**Deleting.** The Privacy screen deletes one run, one script with all its runs, or everything (which also resets consent). Deleting the user-data folder does the same.

**Sent off your computer.**

- *Key check.* The SDK sends your API key to Presage to validate it and count usage.
- *Insight snapshots.* While pulse is measured, the SmartSpectra SDK may send summary numbers (pulse rate and HRV, no video or images) to Presage's LLM insight service on its own: the first when pulse steadies, then about once a minute. Presage's SDK docs say these snapshots need breathing and pulse measured together; StageFright never requests breathing, but it can't turn the feature off directly and this hasn't been checked with a live key yet. The main process blocks any insight request from the app window, and it drops any reply unread; the Privacy screen counts them. In "blinks and expressions only" mode no pulse is measured.
- *Telemetry.* The SDK can send usage telemetry to Presage. StageFright turns it off; you can turn it on in Privacy.

StageFright has no account, server or AI service of its own. The app window can't reach the network: its Content Security Policy only allows local files, the main process cancels every other request, and WebRTC is limited to proxied connections (the app has no proxy and never opens one).

**The API key** is read from the environment by the main process, removed from the environment before the window opens, and added to the SDK's configuration in the main process. The window never sees it.

## Limits

- Pulse rises when you speak, move or laugh. StageFright compares cues with your own speaking baseline, but a Hot cue means "your pulse was higher here", not "you were nervous here".
- The 6-second lag correction is an average. Cues under 4 seconds share pulse readings with their neighbours, so their levels blur together.
- Lighting, glasses, motion and a turned head all lower signal quality; the quality dot shows it live.
- Not a medical device. It does not diagnose or treat anything.

## Development

```bash
npm test        # unit tests (node:test)
npm run check   # tests and a production build
```

Layout: `src/main` (Electron main process, window hardening, key handling), `src/capture` (SDK and simulated signal sources), `src/scoring` (cue splitting and scoring, pure functions), `src/renderer` (React screens built on Astryx components, and IndexedDB storage), `src/themes/stage` (the Astryx theme: colors, type and radii). `npm run build` bundles the renderer into `dist/`, and the window loads `dist/index.html`.

## Licence

StageFright is MIT licensed (see `LICENSE`). It depends on:

- `@smartspectra/node-sdk` 3.5.0, proprietary, under Presage's terms (its own LICENSE, NOTICE and the LGPL notices for the ffmpeg it bundles ship inside the package)
- Electron 45.7.0 and esbuild 0.28.2, MIT
- Astryx 0.7.19 (`@astryxdesign/core`, `theme-chocolate`, `cli`), React 19.3.1 and StyleX 0.19.2, MIT
- Lucide icons 1.66.0, ISC
- Fraunces, Atkinson Hyperlegible Next and IBM Plex Mono via Fontsource, SIL Open Font License 1.1
