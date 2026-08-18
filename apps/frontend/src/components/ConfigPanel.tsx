import { useEffect, useState } from "react";
import { css } from "../../styled-system/css";
import { fetchConfig, type MonitorConfig } from "@/lib/api";

export function ConfigPanel() {
  const [config, setConfig] = useState<MonitorConfig | null>(null);

  useEffect(() => {
    fetchConfig().then(setConfig).catch((error) => {
      console.error("設定の取得に失敗:", error);
    });
  }, []);

  if (!config) return null;

  return (
    <div
      className={css({
        borderTop: "1px solid",
        borderColor: "border",
        bg: "bg",
        px: 6,
        py: 2,
        display: "flex",
        flexWrap: "wrap",
        gap: 4,
        color: "text.muted",
        fontSize: "xs",
      })}
    >
      <span>常時監視</span>
      <span>通常 {config.poll_interval_minutes}分</span>
      <span>稼働時 {config.poll_open_interval_minutes}分</span>
      <span>新規検出 {config.idle_discovery_interval_minutes}分</span>
    </div>
  );
}
