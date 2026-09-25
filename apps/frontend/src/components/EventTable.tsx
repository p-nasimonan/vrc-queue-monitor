
import React, { useEffect, useState, useCallback } from "react";
import { css } from "../../styled-system/css";
import { fetchEventGroups, type EventGroup } from "@/lib/api";
import { Header } from "./Header";
import { config } from "@/lib/config";

interface EventTableProps {
  initialEvents: EventGroup[];
  siteName: string;
}

interface TableRow {
  id: number;
  eventId: string;
  isFirstInEvent: boolean;
  eDate: string;
  eStart: string;
  eEnd: string;
  eTime: string;
  worldName: string;
  instName: string;
  capacity: number;
  maxCurrent: number;
  maxQueue: number;
  maxTotal: number;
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

// 全期間CSV用: 入手可能な記録を全て対象にするための大きな日数
const ALL_PERIODS_DAYS = 3650;

export function EventTable({ initialEvents, siteName }: EventTableProps) {
  const [events, setEvents] = useState(initialEvents);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [displayDays, setDisplayDays] = useState(config.displayDays);
  const [isExportingAll, setIsExportingAll] = useState(false);

  useEffect(() => {
    setLastUpdated(new Date());
  }, []);

  const refreshEvents = useCallback(async (days?: number) => {
    const d = days ?? displayDays;
    setIsLoading(true);
    try {
      const data = await fetchEventGroups(d);
      setEvents(data);
      setLastUpdated(new Date());
    } catch (error) {
      console.error("Failed to fetch events:", error);
    } finally {
      setIsLoading(false);
    }
  }, [displayDays]);

  useEffect(() => {
    refreshEvents();
    const interval = setInterval(refreshEvents, config.refreshInterval);
    return () => clearInterval(interval);
  }, [refreshEvents]);

  const handleDaysChange = (days: number) => {
    setDisplayDays(days);
    refreshEvents(days);
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("ja-JP", {
      year: "numeric",
      month: "short",
      day: "numeric",
      weekday: "short",
      timeZone: "Asia/Tokyo",
    });
  };

  const formatTime = (dateStr: string) =>
    new Date(dateStr).toLocaleTimeString("ja-JP", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Tokyo",
    });

  // ========== 計算ロジックの共通化とパフォーマンス最適化 (useMemo) ==========
  // 画面描画用とCSV出力用の計算を1つにまとめ、不要な再計算を防ぐ
  const computeTableRows = (sourceEvents: EventGroup[]): TableRow[] => {
    return sourceEvents.flatMap((event) => {
      const eDate = formatDate(event.eventDate);
      const eStart = formatTime(event.startTime);
      const eEnd = formatTime(event.endTime);
      const eTime = `${eStart} - ${eEnd}`;

      return event.instances.map((inst, i) => {
        let maxCurrent = 0;
        let maxQueue = 0;
        let maxTotal = 0;

        inst.metrics.forEach((m) => {
          if (m.current_users > maxCurrent) maxCurrent = m.current_users;
          if (m.queue_size > maxQueue) maxQueue = m.queue_size;
          const total = m.current_users + m.queue_size;
          if (total > maxTotal) maxTotal = total;
        });

        const instName = inst.display_name ? `${inst.display_name} (${inst.name})` : inst.name;

        return {
          id: inst.id,
          eventId: event.eventDate,
          isFirstInEvent: i === 0,
          eDate,
          eStart,
          eEnd,
          eTime,
          worldName: inst.world_name,
          instName,
          capacity: inst.capacity,
          maxCurrent,
          maxQueue,
          maxTotal,
        };
      });
    });
  };

  const tableRows = React.useMemo(() => computeTableRows(events), [events]);

  // ========== CSVエクスポート処理 ==========
  const buildCsvContent = (rows: TableRow[]) => {
    const headers = [
      "イベント日",
      "開始時間",
      "終了時間",
      "ワールド名",
      "インスタンス名",
      "定員",
      "最高参加人数",
      "最高待機列",
      "最大合計接続",
    ];

    const csvRows = rows.map((row) => {
      return [
        `"${row.eDate}"`,
        `"${row.eStart}"`,
        `"${row.eEnd}"`,
        `"${row.worldName.replace(/"/g, '""')}"`,
        `"${row.instName.replace(/"/g, '""')}"`,
        row.capacity,
        row.maxCurrent,
        row.maxQueue,
        row.maxTotal,
      ].join(",");
    });

    return [headers.join(","), ...csvRows].join("\n");
  };

  const downloadCsv = (csvContent: string, filename: string) => {
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
    const blob = new Blob([bom, csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    downloadCsv(buildCsvContent(tableRows), `vrc_queue_export_${new Date().toISOString().split("T")[0]}.csv`);
  };

  const handleExportAllCSV = async () => {
    setIsExportingAll(true);
    try {
      const allEvents = await fetchEventGroups(ALL_PERIODS_DAYS);
      downloadCsv(buildCsvContent(computeTableRows(allEvents)), `vrc_queue_export_all_${new Date().toISOString().split("T")[0]}.csv`);
    } catch (error) {
      console.error("Failed to export all-period CSV:", error);
    } finally {
      setIsExportingAll(false);
    }
  };

  return (
    <div className={css({ minH: "100vh", bg: "bg" })}>
      <Header lastUpdated={lastUpdated} siteName={siteName} />

      <main className={css({ maxW: "1200px", mx: "auto", px: 4, py: 6 })}>
        <div className={css({ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 6, gap: 4, flexWrap: "wrap" })}>
          <h2 className={css({ fontSize: "2xl", fontWeight: "bold", color: "text" })}>イベント一覧 (表形式)</h2>

          <div className={css({ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" })}>
            <span className={css({ fontSize: "sm", color: "text.muted", fontWeight: "600", whiteSpace: "nowrap" })}>
              表示期間
            </span>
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
                borderColor: "accent",
                bg: "accent",
                color: "white",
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

            <button
              onClick={handleExportCSV}
              className={css({
                bg: "accent",
                color: "white",
                px: 4,
                py: 2,
                borderRadius: "md",
                fontWeight: "600",
                fontSize: "sm",
                cursor: "pointer",
                transition: "background 0.2s",
                _hover: { bg: "accent.hover", opacity: 0.9 },
              })}
            >
              CSVをダウンロード
            </button>

            <button
              onClick={handleExportAllCSV}
              disabled={isExportingAll}
              className={css({
                bg: "bg.subtle",
                color: "accent",
                px: 4,
                py: 2,
                borderRadius: "md",
                border: "1px solid",
                borderColor: "accent",
                fontWeight: "600",
                fontSize: "sm",
                cursor: isExportingAll ? "wait" : "pointer",
                transition: "background 0.2s",
                _hover: { bg: "accent", color: "white" },
              })}
            >
              {isExportingAll ? "読み込み中..." : "全期間をCSVダウンロード"}
            </button>
          </div>
        </div>

        {isLoading && (
          <div className={css({ position: "fixed", top: 3, right: 3, bg: "accent", color: "white", px: 3, py: 1, borderRadius: "full", fontSize: "xs", zIndex: 50 })}>
            更新中...
          </div>
        )}

        {events.length === 0 ? (
          <div className={css({ textAlign: "center", py: 20, color: "text.muted" })}>
            <p className={css({ fontSize: "xl", mb: 2 })}>データがありません</p>
          </div>
        ) : (
          <div className={css({ overflowX: "auto", bg: "bg.card", borderRadius: "lg", border: "1px solid", borderColor: "border", boxShadow: "sm" })}>
            <table className={css({ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "sm" })}>
              <thead>
                <tr className={css({ bg: "bg.subtle", borderBottom: "2px solid", borderColor: "border" })}>
                  <th className={css({ p: 3, color: "text.muted", fontWeight: "600" })}>イベント日</th>
                  <th className={css({ p: 3, color: "text.muted", fontWeight: "600" })}>時間</th>
                  <th className={css({ p: 3, color: "text.muted", fontWeight: "600" })}>ワールド名 / インスタンス名</th>
                  <th className={css({ p: 3, color: "text.muted", fontWeight: "600" })}>定員</th>
                  <th className={css({ p: 3, color: "text.muted", fontWeight: "600" })}>最高参加人数</th>
                  <th className={css({ p: 3, color: "text.muted", fontWeight: "600" })}>最高待機列</th>
                  <th className={css({ p: 3, color: "text.muted", fontWeight: "600" })}>最大合計接続</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row) => (
                  <tr 
                    key={row.id} 
                    className={css({ 
                      borderBottom: "1px solid", 
                      borderColor: "border",
                      _hover: { bg: "bg.subtle" } 
                    })}
                  >
                    <td className={css({ p: 3, fontWeight: row.isFirstInEvent ? "600" : "normal", color: "text" })}>
                      {row.isFirstInEvent ? row.eDate : ""}
                    </td>
                    <td className={css({ p: 3, color: "text" })}>
                      {row.isFirstInEvent ? row.eTime : ""}
                    </td>
                    <td className={css({ p: 3, color: "text" })}>
                      <div className={css({ fontWeight: "600" })}>{row.worldName}</div>
                      <div className={css({ fontSize: "xs", color: "text.muted" })}>{row.instName}</div>
                    </td>
                    <td className={css({ p: 3, color: "text" })}>{row.capacity}</td>
                    <td className={css({ p: 3, color: "text", fontWeight: "bold" })}>{row.maxCurrent}</td>
                    <td className={css({ p: 3, color: row.maxQueue > 0 ? "vrc.warning" : "text", fontWeight: "bold" })}>{row.maxQueue}</td>
                    <td className={css({ p: 3, color: "accent", fontWeight: "bold" })}>{row.maxTotal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
