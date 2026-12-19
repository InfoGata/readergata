import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export type ChatProviderKind =
  | "anthropic"
  | "openai"
  | "google"
  | "openai-compatible";

export type ChatSearchProvider = "tavily" | "brave";

export interface ChatSettings {
  provider: ChatProviderKind;
  /** Kept per provider so switching back and forth doesn't lose a key. */
  apiKeys: Partial<Record<ChatProviderKind, string>>;
  /** Overrides the provider's default model. */
  model?: string;
  /** Only used by openai-compatible endpoints. */
  baseUrl?: string;
  searchProvider?: ChatSearchProvider;
  searchApiKey?: string;
  /**
   * Whether to use each provider's own web search. Unset means the provider's
   * default; see searchByDefault in lib/chat/config.
   */
  nativeSearch?: Partial<Record<ChatProviderKind, boolean>>;
  /**
   * No longer written. One switch used to cover every provider, and persisted
   * state still carries it: true is a "no" for any provider without a choice
   * of its own.
   */
  disableNativeSearch?: boolean;
}

const defaultChatSettings: ChatSettings = {
  provider: "anthropic",
  apiKeys: {},
};

interface SettingsState {
  corsProxyUrl?: string;
  disableAutoUpdatePlugins?: boolean;
  pluginsPreinstalled?: boolean;
  /** Analytics is opt-in: undefined means never asked. See lib/analytics. */
  shareAnalytics?: boolean;
  /**
   * Over-the-air updates from GitHub in the native app. Opt-in: they bypass the
   * store the app came from. See lib/ota-update.
   */
  otaUpdates?: boolean;
  /**
   * No longer written. Analytics used to be on unless this was true, and
   * persisted state still carries it: true is a "no" that shouldn't be asked
   * again, but false was never a "yes".
   */
  disableAnalytics?: boolean;
  /** The chat assistant. Keys stay on this device. */
  chat?: ChatSettings;
}

const initialState: SettingsState = {};

const settingsSlice = createSlice({
  name: "settings",
  initialState,
  reducers: {
    saveCorsProxyUrl: (state, action: PayloadAction<string | undefined>) => {
      return {
        ...state,
        corsProxyUrl: action.payload,
      };
    },
    toggleDisableAutoUpdatePlugins: (state) => {
      return {
        ...state,
        disableAutoUpdatePlugins: !state.disableAutoUpdatePlugins,
      };
    },
    setPluginsPreInstalled: (state) => {
      return { ...state, pluginsPreinstalled: true };
    },
    setShareAnalytics: (state, action: PayloadAction<boolean>) => {
      return { ...state, shareAnalytics: action.payload };
    },
    setOtaUpdates: (state, action: PayloadAction<boolean>) => {
      return { ...state, otaUpdates: action.payload };
    },
    setChatProvider: (state, action: PayloadAction<ChatProviderKind>) => {
      const chat = state.chat ?? defaultChatSettings;
      // A model id only means something to the provider it was typed for.
      return {
        ...state,
        chat: { ...chat, provider: action.payload, model: undefined },
      };
    },
    setChatApiKey: (
      state,
      action: PayloadAction<{ provider: ChatProviderKind; apiKey?: string }>
    ) => {
      const chat = state.chat ?? defaultChatSettings;
      return {
        ...state,
        chat: {
          ...chat,
          apiKeys: {
            ...chat.apiKeys,
            [action.payload.provider]: action.payload.apiKey || undefined,
          },
        },
      };
    },
    setChatModel: (state, action: PayloadAction<string | undefined>) => {
      const chat = state.chat ?? defaultChatSettings;
      return {
        ...state,
        chat: { ...chat, model: action.payload || undefined },
      };
    },
    setChatBaseUrl: (state, action: PayloadAction<string | undefined>) => {
      const chat = state.chat ?? defaultChatSettings;
      return {
        ...state,
        chat: { ...chat, baseUrl: action.payload || undefined },
      };
    },
    setChatSearch: (
      state,
      action: PayloadAction<{
        searchProvider?: ChatSearchProvider;
        searchApiKey?: string;
        nativeSearch?: { provider: ChatProviderKind; enabled: boolean };
      }>
    ) => {
      const chat = state.chat ?? defaultChatSettings;
      const { nativeSearch } = action.payload;
      return {
        ...state,
        chat: {
          ...chat,
          searchProvider: action.payload.searchProvider,
          searchApiKey: action.payload.searchApiKey || undefined,
          nativeSearch: nativeSearch
            ? {
                ...chat.nativeSearch,
                [nativeSearch.provider]: nativeSearch.enabled,
              }
            : chat.nativeSearch,
        },
      };
    },
  },
});

export const {
  saveCorsProxyUrl,
  toggleDisableAutoUpdatePlugins,
  setPluginsPreInstalled,
  setShareAnalytics,
  setOtaUpdates,
  setChatProvider,
  setChatApiKey,
  setChatModel,
  setChatBaseUrl,
  setChatSearch,
} = settingsSlice.actions;

export default settingsSlice.reducer;
