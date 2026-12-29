// Store and web builds use app.json exactly as written. A staging test build (APP_VARIANT=staging,
// set only by the "staging" profile in eas.json) becomes a separate app, "Omeora Staging", with its
// own bundle ID so it installs beside the TestFlight / Play app without touching it or its data.
const STAGING = process.env.APP_VARIANT === "staging";

// The staging app ID has no Sign in with Apple or Push capability (staging signs in with a
// password), so drop those entitlements. Listed first so it runs after the plugins that add them.
function withoutStoreEntitlements(config) {
  const { withEntitlementsPlist } = require("expo/config-plugins");
  return withEntitlementsPlist(config, (c) => {
    delete c.modResults["aps-environment"];
    delete c.modResults["com.apple.developer.applesignin"];
    return c;
  });
}

module.exports = ({ config }) => {
  if (!STAGING) return config;
  return {
    ...config,
    name: "Omeora Staging",
    scheme: "biblestudyapp-staging",
    ios: { ...config.ios, bundleIdentifier: "com.omeora.app.staging", usesAppleSignIn: false },
    android: { ...config.android, package: "com.omeora.app.staging" },
    plugins: [withoutStoreEntitlements, ...config.plugins],
  };
};
