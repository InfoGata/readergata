import { Button } from "@/components/ui/button";
import {
  analyticsConfigured,
  doNotTrackEnabled,
  shouldAskForAnalytics,
} from "@/lib/analytics";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setShareAnalytics } from "@/store/reducers/settingsReducer";
import { Link } from "@tanstack/react-router";
import React from "react";
import { useTranslation } from "react-i18next";

/**
 * Asks once whether to share analytics. Both answers are remembered and
 * neither button is styled as the expected one. Ignoring it is a no, since
 * nothing is captured without a yes.
 */
const AnalyticsPrompt: React.FC = () => {
  const { t } = useTranslation("settings");
  const dispatch = useAppDispatch();
  const settings = useAppSelector((state) => state.settings);

  if (
    !analyticsConfigured ||
    !shouldAskForAnalytics(settings, doNotTrackEnabled())
  ) {
    return null;
  }

  return (
    <section
      aria-labelledby="analytics-prompt-title"
      className="mb-4 flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="space-y-1">
        <h2 id="analytics-prompt-title" className="text-sm font-medium">
          {t("analyticsPrompt")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("analyticsDescription")}{" "}
          <Link to="/privacy" className="text-primary hover:underline">
            {t("analyticsPrivacyLink")}
          </Link>
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button
          variant="outline"
          onClick={() => dispatch(setShareAnalytics(false))}
        >
          {t("analyticsDecline")}
        </Button>
        <Button
          variant="outline"
          onClick={() => dispatch(setShareAnalytics(true))}
        >
          {t("analyticsAccept")}
        </Button>
      </div>
    </section>
  );
};

export default AnalyticsPrompt;
