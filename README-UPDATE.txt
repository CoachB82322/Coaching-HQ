Coaching HQ v0.4 update

Files in this archive are replacements/additions for the repository root.
1. Upload/extract these files into /workspaces/Coaching-HQ, replacing existing files.
2. In the Codespaces terminal run:
   npx expo install react-native-safe-area-context
   npm install
   npm test
   npx expo install --check
3. If all checks pass:
   git status
   git add App.js CloudScreen.js app.json eas.json package.json workout.js workout.test.js package-lock.json
   git commit -m "Improve timing layout and add multi-block workout templates"
   git push origin main
4. Build a replacement APK:
   npx eas-cli@latest build --platform android --profile preview

The app package identifier and Expo project ID are preserved. Install the new APK over the existing app; do not uninstall the existing app, so its locally saved roster and sessions remain on the device.
