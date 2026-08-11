"use client";

import { useEffect, useState, useCallback } from "react";
import { css } from "../../styled-system/css";
import { fetchEventGroups, fetchEventGroupsByDate, type EventGroup } from "@/lib/api";
import { EventSection } from "./EventSection";
import { Header } from "./Header";
import { ChartControls } from "./ChartControls";
import { config } from "@/lib/config";

interface EventListProps {
  initialEvents: EventGroup[];
  siteName: string;
}

const DAYS_OPTIONS = [
  { value: 7, label: "7日" },
  { value: 14, label: "14日" },
  { value: 30, label: "30日" },
  { value: 60, label: "60日" },
  { value: 90, label: "90日" },
  { value: 180, label: "180日" },
  { value: 365, label: "1年" },
];

function formatDateInput(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function EventList({ initialEvents, siteName }: EventListProps) {
  const [events, setEvents] = useState(initialEvents);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [displayDays, setDisplayDays] = useState(config.displayDays);
  const [useDateRange, setUseDateRange] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    const today = new Date();
    setStartDate(formatDateInput(new Date(today.getFullYear(), today.getMonth() - 1, today.getDate()))); // 1 month ago
    setEndDate(formatDateInput(today));
    setLastUpdated(new Date());
    setNow(new Date());
  }, []);

  const refreshEvents = useCallback(async (days?: number) => {
    const d = days ?? displayDays;
    setIsLoading(true);
    try {
      const data = await fetchEventGroups(d);
      setEvents(data);
      setLastUpdated(new Date());
      setNow(new Date());
      setApiError(null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "バックエンドに接続できません";
      setApiError(msg);
      console.error("Failed to fetch events:", error);
    } finally {
      setIsLoading(false);
    }
  }, [displayDays]);

  const handleDaysChange = (days: number) => {
    setDisplayDays(days);
    setUseDateRange(false);
    refreshEvents(days);
  };

  const handleDateRangeApply = async () => {
    if (!startDate || !endDate) return;
    setUseDateRange(true);
    setIsLoading(true);
    try {
      const data = await fetchEventGroupsByDate(startDate, endDate);
      setEvents(data);
      setLastUpdated(new Date());
      setNow(new Date());
      setApiError(null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "バックエンドに接続できません";
      setApiError(msg);
      console.error("Failed to fetch events:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwitchToDays = () => {
    setUseDateRange(false);
    refreshEvents(displayDays);
  };

  useEffect(() => {
    if (!useDateRange) {
      const interval = setInterval(() => refreshEvents(), config.refreshInterval);
      return () => clearInterval(interval);
    }
  }, [refreshEvents, useDateRange]);

  return (
    <div className={css({ minH: "100vh", bg: "bg" })}>
      <Header lastUpdated={lastUpdated} siteName={siteName} />
      <ChartControls />

      {/* モバイルの固定ボトムバー分パディング */}
      <main className={css({ maxW: "1400px", mx: "auto", px: 4, py: 4, pb: { base: 20, md: 4 } })}>
        {/* 表示期間コントロール */}
        <div
          className={css({
            display: "flex",
            alignItems: "center",
            gap: 2,
            mb: 3,
            flexWrap: "wrap",
          })}
        >
          <span
            className={css({
              fontSize: "sm",
              color: "text.muted",
              fontWeight: "600",
              whiteSpace: "nowrap",
            })}
          >
            表示期間
          </span>

          {/* Days dropdown mode */}
          <div className={css({ display: "flex", alignItems: "center", gap: 1 })}>
            <select
              value={displayDays}
              onChange={(e) => handleDaysChange(parseInt(e.target.value))}
              className={css({
                px: 3,
                py: 1.5,
                borderRadius: "md",
                fontSize: "sm",
                fontWeight: "600",
                border: "1px solid",
                borderColor: useDateRange ? "border" : "accent",
                bg: useDateRange ? "bg.subtle" : "accent",
                color: useDateRange ? "text.muted" : "white",
                cursor: "pointer",
                outline: "none",
              })}
            >
              {DAYS_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <span className={css({ fontSize: "xs", color: "text.muted", mx: 1 })}>or</span>

            {/* Date range mode */}
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={css({
                px: 2,
                py: 1.5,
                borderRadius: "md",
                fontSize: "sm",
                border: "1px solid",
                borderColor: useDateRange ? "accent" : "border",
                bg: "bg.subtle",
                color: "text",
                outline: "none",
                _focus: { borderColor: "accent" },
              })}
            />
            <span className={css({ fontSize: "sm", color: "text.muted" })}>〜</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={css({
                px: 2,
                py: 1.5,
                borderRadius: "md",
                fontSize: "sm",
                border: "1px solid",
                borderColor: useDateRange ? "accent" : "border",
                bg: "bg.subtle",
                color: "text",
                outline: "none",
                _focus: { borderColor: "accent" },
              })}
            />
            <button
              onClick={handleDateRangeApply}
              className={css({
                px: 3,
                py: 1.5,
                borderRadius: "md",
                fontSize: "sm",
                fontWeight: "600",
                border: "1px solid",
                borderColor: "accent",
                bg: "bg.subtle",
                color: "accent",
                cursor: "pointer",
                _hover: { bg: "accent", color: "white" },
              })}
            >
              適用
            </button>
          </div>

          {useDateRange && (
            <button
              onClick={handleSwitchToDays}
              className={css({
                px: 2,
                py: 1,
                borderRadius: "sm",
                fontSize: "xs",
                color: "text.muted",
                cursor: "pointer",
                textDecoration: "underline",
              })}
            >
              日数表示に戻す
            </button>
          )}
        </div>

      {/* ローディングインジケーター */}
        {isLoading && (
          <div
            className={css({
              position: "fixed",
              top: 3,
              right: 3,
              bg: "accent",
              color: "white",
              px: 3,
              py: 1,
              borderRadius: "full",
              fontSize: "xs",
              zIndex: 50,
            })}
          >
            更新中...
          </div>
        )}

        {/* バックエンド接続エラー警告 */}
        {apiError && (
          <div
            className={css({
              mb: 4,
              p: 3,
              bg: "vrc.error",
              color: "white",
              borderRadius: "md",
              fontSize: "sm",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 3,
            })}
          >
            <span>
              ⚠️ {apiError}
            </span>
            <button
              onClick={() => useDateRange ? handleDateRangeApply() : refreshEvents()}
              className={css({
                px: 3,
                py: 1,
                bg: "white",
                color: "vrc.error",
                borderRadius: "sm",
                fontSize: "xs",
                fontWeight: "700",
                cursor: "pointer",
                _hover: { opacity: 0.8 },
              })}
            >
              再試行
            </button>
          </div>
        )}

        {/* イベント一覧 */}
        {events.length === 0 ? (
          <div
            className={css({
              textAlign: "center",
              py: 20,
              color: "text.muted",
            })}
          >
            <p className={css({ fontSize: "xl", mb: 2 })}>データがありません</p>
            <p className={css({ fontSize: "sm" })}>
              イベントが開始されるとここに表示されます
            </p>
          </div>
        ) : (
          <div className={css({ display: "flex", flexDirection: "column", gap: 3 })}>
            {events.map((event, index) => {
              const start = new Date(event.startTime);
              const end = new Date(event.endTime);
              const isLive = now ? now >= start && now <= end : false;

              return (
                <div key={event.eventDate} className={css({ position: "relative" })}>
                  {isLive && (
                    <div className={css({ display: "flex", alignItems: "center", gap: 2, mb: 3 })}>
                      <span
                        className={css({
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 1,
                          px: 2,
                          py: "2px",
                          borderRadius: "full",
                          fontSize: "xs",
                          fontWeight: "700",
                          bg: "vrc.success",
                          color: "white",
                        })}
                      >
                        <span
                          className={css({
                            w: "5px",
                            h: "5px",
                            borderRadius: "full",
                            bg: "white",
                            display: "inline-block",
                          })}
                        />
                        LIVE
                      </span>
                    </div>
                  )}
                  <EventSection 
                    event={event} 
                    defaultOpen={index === 0} 
                    isLive={isLive} 
                  />
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
