// 実行時設定: k8s ConfigMap の値は entrypoint が生成する /config.js で
// window.__CONFIG__ に注入される（ビルド後の環境でも変更可能にするため）。
// ローカル開発時は vite の import.meta.env.VITE_* を使う。

declare global {
  interface Window {
    __CONFIG__?: Record<string, string>;
  }
}

const runtimeConfig = (typeof window !== "undefined" && window.__CONFIG__) || {};

const get = (key: string, viteKey: string, fallback: string): string =>
  runtimeConfig[key] || import.meta.env[viteKey] || fallback;

export const config = {
  siteName: get("SITE_NAME", "VITE_SITE_NAME", "VRC Queue Monitor"),

  useMockApi: get("USE_MOCK_API", "VITE_USE_MOCK_API", "false") === "true",

  refreshInterval: parseInt(get("REFRESH_INTERVAL", "VITE_REFRESH_INTERVAL", "60000")),

  displayDays: parseInt(get("DISPLAY_DAYS", "VITE_DISPLAY_DAYS", "30")),

  defaultTheme: get("DEFAULT_THEME", "VITE_DEFAULT_THEME", "light") as "light" | "dark",

  timezone: get("TIMEZONE", "VITE_TIMEZONE", "Asia/Tokyo"),
};
