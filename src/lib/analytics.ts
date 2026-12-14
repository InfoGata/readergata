/**
 * Whether this build has analytics at all. A fork or a self-hoster that never
 * sets a key gets no initialised client, no requests and no switch -- rather
 * than a client trusted to stay quiet on its own.
 */
export const analyticsConfigured = Boolean(
  import.meta.env.VITE_PUBLIC_POSTHOG_KEY
);

/**
 * Whether the browser is asking not to be tracked.
 *
 * Checked by the app rather than left to PostHog's `respect_dnt`, which the SDK
 * ignores in cookieless "always" mode. The setting also has to show as
 * overridden rather than as a switch that appears to do nothing.
 */
export const doNotTrackEnabled = (): boolean => {
  const nav = navigator as Navigator & { msDoNotTrack?: string | null };
  const win = window as Window & { doNotTrack?: string | null };
  return [nav.doNotTrack, nav.msDoNotTrack, win.doNotTrack].some(
    (flag) => flag === "1" || flag === "yes"
  );
};

/**
 * Analytics is opt-in: only an explicit yes captures anything, and Do Not
 * Track can veto that yes. Never having answered is a no.
 *
 * Deliberately says nothing about whether a key is configured. That guarantee
 * is structural -- the Analytics component never initialises PostHog without
 * one, so there is no client to capture through -- and folding it in here would
 * make this answer differently on a machine with a .env than on CI.
 */
export const shouldCapture = (
  shareAnalytics: boolean | undefined,
  doNotTrack: boolean
): boolean => shareAnalytics === true && !doNotTrack;

/**
 * Whether to ask. Only someone who has never answered is asked, which leaves
 * out anyone who turned analytics off back when it was on by default, and
 * anyone whose browser has already answered for them.
 */
export const shouldAskForAnalytics = (
  settings: { shareAnalytics?: boolean; disableAnalytics?: boolean },
  doNotTrack: boolean
): boolean =>
  settings.shareAnalytics === undefined &&
  !settings.disableAnalytics &&
  !doNotTrack;
