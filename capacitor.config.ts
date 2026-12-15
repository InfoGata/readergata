/// <reference types="@capawesome/capacitor-live-update" />
import { CapacitorConfig } from "@capacitor/cli";
import { readFileSync } from "node:fs";
import { nativeFingerprint } from "./native-fingerprint";

// The Capacitor CLI transpiles this file to CommonJS, so no `import.meta`
// here or in anything it imports. Paths resolve from the project root.
// Over-the-air bundles must be signed with the matching private key (see
// scripts/ota-crypto.ts). Reading it here, without a fallback, means no binary
// can be built that accepts unsigned updates.
const otaPublicKey = readFileSync("ota-public-key.pem", "utf8").trim();

const config: CapacitorConfig = {
  appId: "com.readergata.app",
  appName: "ReaderGata",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    // Over-the-air updates of the web bundle. See src/lib/ota-update.ts.
    LiveUpdate: {
      // The app decides when to check and what to install. No `appId` either,
      // so nothing goes to Capawesome Cloud.
      autoUpdateStrategy: "none",
      // The native identity of this binary, readable from JS through
      // getChannel(). Nothing else uses the channel without Capawesome Cloud.
      defaultChannel: `native-${nativeFingerprint()}`,
      // Go back to the built-in bundle if a downloaded one doesn't call
      // ready() in time, and never run that one again.
      readyTimeout: 10000,
      autoBlockRolledBackBundles: true,
      autoDeleteBundles: true,
      // With a key set, the plugin refuses any bundle that wasn't signed with
      // the private key. That key lives outside the repo
      // (scripts/ota-paths.ts), so write access to GitHub releases isn't
      // enough to ship code to the app.
      publicKey: otaPublicKey,
    },
  },
};

export default config;
