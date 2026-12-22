# Coaching HQ — independent mobile app development build v0.3

Mobile-first React Native + Expo application for track & field and cross-country coaches. This is source code, **not an installed APK** and **not approved for official meet timing**.

## Working source features
- Local athlete roster and training groups.
- Workout and race session setup; individual/group start, split, finish; multi-rep workouts and recovery countdown.
- User-selectable split intervals with shorter final laps for distances such as 1500m.
- Latest-split projected race finish (elapsed time + remaining meters at last segment pace), last-segment mile and kilometer pace.
- Session undo, locally stored history, Excel `.xlsx` results (Splits, Reps, Session sheets).
- Supabase email/password sign-in, user-owned team workspaces, explicitly opt-in athlete upload/download.
- Team-owner invitations valid 7 days with limited uses; coaches join by invitation code.
- Completed-session publication to the selected team, with stable per-split event IDs and retry-safe upsert.
- An event retry queue module with deduplication tests; **not yet integrated into live workout recording**.

## Run it locally
1. Install Node.js LTS and Git. Unzip, open terminal in `coaching-hq`.
2. `npm install` then `npx expo install --check` (use `npx expo install --fix` if needed).
3. Copy `.env.example` to `.env`; get the project's **publishable** key in the Supabase dashboard and paste it. `EXPO_PUBLIC_` values are visible to every app user: NEVER use a service-role or secret key.
4. `npx expo start` and use Expo Go or a development client compatible with Expo SDK 54.
5. Create and verify an account; make a team; add athletes; time a workout. In Team cloud, optionally upload the roster and publish *completed* results.
6. Run `npm test` for deterministic timing/queue tests.

## APK build (requires your Expo account)
`npm install -g eas-cli`, `eas login`, `eas build:configure`, `eas build --platform android --profile preview`. The preview profile in `eas.json` requests an Android APK. Distribution requires finishing the Expo build and downloading the resulting artifact. This has **not** been executed or tested here.

## Critical limitations
- **Live multi-coach synchronization is NOT complete.** Completed-session publishing allows shared results afterwards, but no shared gun time or simultaneous live timing yet.
- Active app sessions now use a monotonic clock, resisting manual wall-clock edits while the JavaScript runtime remains alive. Restarts still reconstruct timing from the device wall clock and have not been validated for official timing.
- AsyncStorage is not a transactional timing event store; device/browser process termination can interrupt a recording. Real-world offline recovery has not been qualified.
- No production-grade audit trail for corrected timing events, no certified meet timing, no physical device verification, and no App Store publication.
- Do not upload athlete PII until institutional data-handling policies are approved.

## Ownership and security
Supabase project: `plexfybbhcoojgzqeyaf`, US East. The DB enables RLS on teams, members, athletes, sessions, assignments, timing events, and invites. The team owner creates invitations; team membership is checked for access. The client contains only a publishable key. Secrets, `.env`, athlete rosters, and signing material are excluded via `.gitignore`.

GitHub source repo: https://github.com/CoachB82322/Coaching-HQ . The connected GitHub tool returned 403 on a write operation; **this package has not been uploaded to GitHub**.
