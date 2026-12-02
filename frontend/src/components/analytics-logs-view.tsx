"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FolderDown,
  Download,
  X,
  CheckCircle2,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  deleteCaptureRecord,
  fetchAnalyticsLogs,
  fetchSystemLogs,
  getExportCapturesUrl,
  getExportSystemLogsUrl,
  type AnalyticsLogsResponse,
  type LogLevelFilter,
  type SystemLogEntry,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const LOG_FILTERS: {
  key: LogLevelFilter;
  label: string;
  baseClass: string;
  activeClass: string;
}[] = [
  {
    key: "ALL",
    label: "All",
    baseClass: "border-border bg-card text-muted-foreground hover:text-foreground",
    activeClass: "border-foreground/40 bg-muted text-foreground font-semibold",
  },
  {
    key: "ERROR",
    label: "Error",
    baseClass:
      "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100",
    activeClass:
      "border-rose-500 bg-rose-100 text-rose-800 font-semibold ring-2 ring-rose-500/20",
  },
  {
    key: "WARNING",
    label: "Warning",
    baseClass:
      "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100",
    activeClass:
      "border-amber-500 bg-amber-100 text-amber-900 font-semibold ring-2 ring-amber-500/20",
  },
  {
    key: "INFO",
    label: "Info",
    baseClass:
      "border-primary/40 bg-secondary text-secondary-foreground hover:bg-secondary/80",
    activeClass:
      "border-primary bg-primary text-primary-foreground font-semibold",
  },
];

function formatTitleCase(str?: string): string {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

export function AnalyticsLogsView() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [analytics, setAnalytics] = useState<AnalyticsLogsResponse | null>(null);
  const [logs, setLogs] = useState<SystemLogEntry[]>([]);
  const [logSource, setLogSource] = useState<string>("mongodb");
  const [levelFilter, setLevelFilter] = useState<LogLevelFilter>("ALL");
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [cleared, setCleared] = useState<boolean>(false);

  const loadAnalytics = useCallback(async () => {
    try {
      const data = await fetchAnalyticsLogs();
      setAnalytics(data);
      setIsOnline(true);
    } catch {
      setIsOnline(false);
    }
  }, []);

  const loadSystemLogs = useCallback(
    async (filter: LogLevelFilter) => {
      try {
        const data = await fetchSystemLogs(filter);
        setLogs(data.logs || []);
        setLogSource(data.source || "mongodb");
        setCleared(false);
        setIsOnline(true);
      } catch {
        setIsOnline(false);
      }
    },
    []
  );

  useEffect(() => {
    loadAnalytics();
    const id = setInterval(loadAnalytics, 4000);
    return () => clearInterval(id);
  }, [loadAnalytics]);

  useEffect(() => {
    loadSystemLogs(levelFilter);
    const id = setInterval(() => loadSystemLogs(levelFilter), 3000);
    return () => clearInterval(id);
  }, [levelFilter, loadSystemLogs]);

  async function handleDeleteCapture(docId: string) {
    if (!window.confirm("Delete this captured record from MongoDB?")) return;
    setDeletingId(docId);
    try {
      const res = await deleteCaptureRecord(docId);
      if (res.success) {
        await Promise.all([loadAnalytics(), loadSystemLogs(levelFilter)]);
      }
    } finally {
      setDeletingId(null);
    }
  }

  function handleDownloadImage(base64: string, shortId: string) {
    const link = document.createElement("a");
    link.href = `data:image/jpeg;base64,${base64}`;
    link.download = `capture_${shortId}.jpg`;
    link.click();
  }

  const isMongoConnected = analytics?.status === "connected";
  const captures = analytics?.capture_logs ?? [];
  const displayedLogs = cleared ? [] : logs;

  return (
    <AppShell breadcrumb="Analytics & logs" isOnline={isOnline}>
      <div className="flex-1 min-h-0 flex flex-col gap-3.5 max-w-7xl w-full mx-auto">
        {/* Page Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-col">
            <h1 className="text-xl font-bold tracking-tight text-foreground leading-tight">
              Analytics &amp; logs
            </h1>
            <p className="text-xs text-muted-foreground">
              Review frame captures, database events, and system activity.
            </p>
          </div>

          <Badge
            variant={isMongoConnected ? "secondary" : "destructive"}
            className={
              isMongoConnected
                ? "bg-secondary text-secondary-foreground px-3 py-1"
                : "px-3 py-1"
            }
          >
            {isMongoConnected ? "MongoDB connected" : "MongoDB standby"}
          </Badge>
        </div>

        {/* Middle 2-Column Row: Frame Capture History (7 cols) + Database Audit Trail (5 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0 items-stretch">
          {/* Left: Frame Capture History */}
          <Card
            size="sm"
            className="lg:col-span-7 flex flex-col min-h-[240px] [--card-spacing:--spacing(3.5)]"
          >
            <CardHeader className="shrink-0">
              <div className="flex flex-col gap-0.5">
                <CardTitle className="text-sm font-bold">
                  Frame capture history
                </CardTitle>
                <CardDescription className="text-xs">
                  MongoDB captures
                </CardDescription>
              </div>
              <CardAction>
                <Button
                  size="sm"
                  onClick={() => {
                    window.location.href = getExportCapturesUrl();
                  }}
                  className="bg-foreground text-background hover:bg-foreground/90"
                >
                  <FolderDown data-icon="inline-start" />
                  Export captures (.zip)
                </Button>
              </CardAction>
            </CardHeader>

            <CardContent className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2.5 pr-2">
              {captures.length === 0 ? (
                <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground text-center">
                  No captured frames yet. Click &ldquo;Capture frame&rdquo; on
                  Overview during a stream.
                </div>
              ) : (
                captures.map((cap) => (
                  <div
                    key={cap.doc_id}
                    className="rounded-xl border border-border bg-card p-3 flex items-center gap-3.5"
                  >
                    {/* Left Thumbnail */}
                    {cap.image_base64 ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`data:image/jpeg;base64,${cap.image_base64}`}
                        alt={`Capture ${cap.short_id}`}
                        className="w-24 h-16 rounded-lg object-cover border border-border shrink-0"
                      />
                    ) : (
                      <div className="w-24 h-16 rounded-lg bg-muted border border-border flex items-center justify-center text-[10px] text-muted-foreground shrink-0">
                        No image
                      </div>
                    )}

                    {/* Middle Metadata */}
                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-foreground">
                          {cap.time}
                        </span>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          #{cap.short_id}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px]">
                        <div className="truncate">
                          <span className="text-muted-foreground">Students: </span>
                          <span className="font-semibold text-foreground">
                            {cap.persons}
                          </span>
                        </div>
                        <div className="truncate">
                          <span className="text-muted-foreground">Fan Speed: </span>
                          <span className="font-semibold text-foreground">
                            {formatTitleCase(cap.fan_speed)}
                          </span>
                        </div>
                        <div className="truncate">
                          <span className="text-muted-foreground">Occupancy: </span>
                          <span className="font-semibold text-foreground">
                            {formatTitleCase(cap.occupancy)}
                          </span>
                        </div>
                        <div className="truncate">
                          <span className="text-muted-foreground">Louver: </span>
                          <span className="font-semibold text-foreground">
                            {formatTitleCase(cap.louver.replace(/_/g, " "))}
                          </span>
                        </div>
                        <div className="col-span-2 truncate">
                          <span className="text-muted-foreground">Temperature: </span>
                          <span className="font-semibold text-foreground">
                            {cap.temp_range}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right Badge + Action Buttons */}
                    <div className="flex flex-col items-end justify-between gap-2 shrink-0">
                      <Badge
                        variant="secondary"
                        className="bg-secondary text-secondary-foreground text-[11px]"
                      >
                        {cap.ac_count} ACs · {formatTitleCase(cap.ac_mode)}
                      </Badge>

                      <div className="flex flex-col gap-1.5 w-24">
                        {cap.image_base64 && (
                          <Button
                            variant="outline"
                            size="xs"
                            className="w-full"
                            onClick={() =>
                              handleDownloadImage(cap.image_base64, cap.short_id)
                            }
                          >
                            Download
                          </Button>
                        )}
                        {isAdmin && (
                          <Button
                            variant="outline"
                            size="xs"
                            disabled={deletingId === cap.doc_id}
                            onClick={() => handleDeleteCapture(cap.doc_id)}
                            className="w-full border-rose-200 text-destructive hover:bg-rose-50 hover:text-destructive"
                          >
                            {deletingId === cap.doc_id ? "Deleting..." : "Delete"}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Right: Database Audit Trail */}
          <Card
            size="sm"
            className="lg:col-span-5 flex flex-col min-h-[240px] [--card-spacing:--spacing(3.5)]"
          >
            <CardHeader className="shrink-0">
              <div className="flex flex-col gap-0.5">
                <CardTitle className="text-sm font-bold">
                  Database audit trail
                </CardTitle>
                <CardDescription className="text-xs">
                  Recent synchronization events
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 pr-2">
              {captures.length === 0 ? (
                <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground text-center">
                  No synchronization events recorded yet.
                </div>
              ) : (
                captures.map((cap, idx) => (
                  <div key={cap.doc_id} className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="size-6 rounded-full bg-secondary flex items-center justify-center text-primary shrink-0 mt-0.5">
                          <CheckCircle2 className="size-3.5" />
                        </div>
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-xs font-semibold text-foreground truncate">
                            Document #{cap.short_id} logged
                          </span>
                          <span className="text-[11px] text-muted-foreground truncate">
                            {cap.persons}{" "}
                            {cap.persons === 1 ? "student" : "students"} ·{" "}
                            {cap.ac_count}/4 ACs active (
                            {formatTitleCase(cap.ac_mode)})
                          </span>
                          <span className="text-[11px] text-muted-foreground truncate">
                            Target temperature {cap.temp_range}
                          </span>
                          <span className="text-[11px] text-muted-foreground font-mono">
                            {cap.time}
                          </span>
                        </div>
                      </div>

                      <Badge
                        variant="secondary"
                        className="bg-secondary text-secondary-foreground text-[10px] shrink-0"
                      >
                        Saved to database
                      </Badge>
                    </div>
                    {idx < captures.length - 1 && <Separator />}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Bottom Full-Width: System Activity Log */}
        <Card
          size="sm"
          className="flex-1 min-h-[220px] flex flex-col [--card-spacing:--spacing(3.5)]"
        >
          <CardHeader className="shrink-0">
            <div className="flex items-center gap-2.5">
              <CardTitle className="text-sm font-bold">
                System activity log
              </CardTitle>
              <Badge
                variant="secondary"
                className="bg-secondary text-secondary-foreground"
              >
                Live logs
              </Badge>
            </div>
            <CardAction>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    window.location.href = getExportSystemLogsUrl(levelFilter);
                  }}
                  className="bg-foreground text-background hover:bg-foreground/90"
                >
                  <Download data-icon="inline-start" />
                  Export log
                </Button>
                {isAdmin && (
                  <Button
                    size="sm"
                    onClick={() => setCleared(true)}
                    className="bg-amber-500 text-primary-foreground hover:bg-amber-600"
                  >
                    <X data-icon="inline-start" />
                    Clear logs
                  </Button>
                )}
              </div>
            </CardAction>
          </CardHeader>

          <CardContent className="flex-1 min-h-0 flex flex-col gap-2.5">
            {/* Filter Pills */}
            <div className="flex items-center gap-2 shrink-0">
              {LOG_FILTERS.map((f) => {
                const isSelected = levelFilter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setLevelFilter(f.key)}
                    className={cn(
                      "px-3 py-1 rounded-md text-xs border transition-all cursor-pointer",
                      isSelected ? f.activeClass : f.baseClass
                    )}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* Log Table */}
            <div className="flex-1 min-h-0 overflow-y-auto rounded-lg border border-border">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-card border-b border-border text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <tr>
                    <th className="py-2 px-3 w-40">Timestamp</th>
                    <th className="py-2 px-3 w-24">Level</th>
                    <th className="py-2 px-3 w-56">Source</th>
                    <th className="py-2 px-3">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 font-mono text-[11px]">
                  {displayedLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-6 text-center text-muted-foreground font-sans text-xs"
                      >
                        {cleared
                          ? "Logs cleared. Waiting for next refresh cycle..."
                          : `No ${levelFilter.toLowerCase()} logs found.`}
                      </td>
                    </tr>
                  ) : (
                    displayedLogs.map((entry, idx) => {
                      const lvl = (entry.level || "INFO").toUpperCase();
                      const isWarn = lvl === "WARNING" || lvl === "WARN";
                      const isErr = lvl === "ERROR" || lvl === "CRITICAL";
                      const sourceStr = entry.function
                        ? `${entry.module}:${entry.function}:${entry.line}`
                        : entry.module;

                      return (
                        <tr
                          key={`${entry.timestamp}-${idx}`}
                          className={cn(
                            idx % 2 === 1 ? "bg-muted/40" : "bg-card"
                          )}
                        >
                          <td className="py-1.5 px-3 text-muted-foreground whitespace-nowrap">
                            {entry.timestamp}
                          </td>
                          <td
                            className={cn(
                              "py-1.5 px-3 font-semibold whitespace-nowrap font-sans",
                              isErr
                                ? "text-destructive"
                                : isWarn
                                  ? "text-amber-700"
                                  : "text-primary"
                            )}
                          >
                            {formatTitleCase(lvl)}
                          </td>
                          <td className="py-1.5 px-3 text-muted-foreground truncate max-w-[220px]">
                            {sourceStr}
                          </td>
                          <td
                            className={cn(
                              "py-1.5 px-3 font-sans",
                              isErr
                                ? "text-destructive"
                                : isWarn
                                  ? "text-amber-800"
                                  : "text-foreground"
                            )}
                          >
                            {entry.message}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>

          <CardFooter className="bg-transparent py-2 justify-between text-[11px] font-mono text-muted-foreground shrink-0">
            <span className="truncate">
              edge-ai-node-01:~$ systemctl status smart-cooling-edge-service --follow
            </span>
            <span className="text-primary font-semibold shrink-0">
              {displayedLogs.length} lines ·{" "}
              {logSource === "mongodb" ? "MongoDB" : "Local"}
            </span>
          </CardFooter>
        </Card>
      </div>
    </AppShell>
  );
}
