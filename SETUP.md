# LUDO FRIENDS — Firebase & Deployment Setup Guide

## 1. Enable Anonymous Authentication (For Guest Play)
Google Sign-In is configured automatically. To allow players to join immediately as Guests without signing in with Google:
1. Open the [Firebase Console](https://console.firebase.google.com/) and select your provisioned project (`gen-lang-client-0391684971`).
2. Navigate to **Build → Authentication → Sign-in method**.
3. Click **Add new provider → Anonymous**, toggle **Enable**, and click **Save**.

Guest accounts created with Anonymous Auth can seamlessly link to a Google account from the Player Profile page (`linkWithPopup`) while keeping all match history and stats.

## 2. Firestore Security Rules
Security rules are defined in `firestore.rules` and deployed via AI Studio. They enforce:
- Strict schema validation (`isValidUser`, `isValidRoom`, `isValidGame`, `isValidGamePlayer`, `isValidMatchHistory`).
- Atomic stat increments coupled to verified `matchHistory` records (`existsAfter`).
- Turn-sequence and active-player enforcement on all multiplayer game updates.

## 3. Server-Side Dice & Cloud Functions
- **Active Preview & Vercel Runtime**: `POST /api/dice/roll` verifies the player's Firebase ID token using `firebase-admin/auth` and generates dice outcomes with Node's `crypto.randomInt(1, 7)`.
- **Firebase Cloud Functions (Blaze Plan)**: Full server-authoritative `rollDice` and `moveToken` functions are ready in `functions/src/index.ts`. To deploy them after upgrading your Firebase project to Blaze:
  ```bash
  cd functions && npm install && npm run deploy
  ```

## 4. Deploy to Vercel with GitHub
1. Push this repository to GitHub.
2. Import the repository in Vercel (`vercel.json` is preconfigured for Vite SPA + `/api/dice/roll`).
3. Ensure `firebase-applet-config.json` is present or add your Firebase web configuration, and add your deployed Vercel domain to **Firebase Console → Authentication → Settings → Authorized domains**.
