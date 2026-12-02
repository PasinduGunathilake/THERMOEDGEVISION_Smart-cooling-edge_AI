"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Upload,
  CircleStop,
  Camera,
  VideoOff,
  Fan,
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
import { Progress } from "@/components/ui/progress";
import {
  captureFrameSnapshot,
  fetchSystemStatus,
  getVideoFeedUrl,
  stopVideoStream,
  uploadVideoStream,
  type SystemStatusResponse,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const COOLING_MODES = ["baseline", "alternate", "normal", "active", "turbo"] as const;

export function DashboardOverview() {
  const router = useRouter();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<SystemStatusResponse | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [streamNonce, setStreamNonce] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isStopping, setIsStopping] = useState<boolean>(false);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [actionMessage, setActionMessage] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  const showNotice = useCallback((text: string, isError = false) => {
    setActionMessage({ text, isError });
    setTimeout(() => {
      setActionMessage(null);
    }, 3500);
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const data = await fetchSystemStatus();
      setStatus(data);
      setIsOnline(true);
    } catch {
      setIsOnline(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    const id = setInterval(loadStatus, 2000);
    return () => clearInterval(id);
  }, [loadStatus]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const res = await uploadVideoStream(file);
      if (res.success) {
        setStreamNonce((n) => n + 1);
        showNotice(res.message || `Stream switched to ${file.name}`);
        await loadStatus();
      } else {
        showNotice(res.error || "Video upload failed", true);
      }
    } catch {
      showNotice("Failed to reach Flask backend for upload", true);
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  }

  async function handleStopStream() {
    setIsStopping(true);
    try {
      const res = await stopVideoStream();
      if (res.success) {
        setStreamNonce((n) => n + 1);
        showNotice("Stream stopped");
        await loadStatus();
      } else {
        showNotice(res.error || "Failed to stop stream", true);
      }
    } catch {
      showNotice("Failed to stop stream", true);
    } finally {
      setIsStopping(false);
    }
  }

  async function handleCaptureFrame() {
    setIsCapturing(true);
    try {
      const res = await captureFrameSnapshot();
      if (res.success) {
        showNotice(`Snapshot saved (${res.student_count ?? 0} students)`);
      } else {
        showNotice(res.error || "Capture failed", true);
      }
    } catch {
      showNotice("Capture request failed", true);
    } finally {
      setIsCapturing(false);
    }
  }

  const isActive = status?.is_stream_active ?? false;
  const hvac = status?.hvac;
  const personCount = status?.person_count ?? 0;
  const capacity = status?.capacity ?? 150;
  const occupancyPct = status?.occupancy_percentage ?? 0;
  const activeAcCount = hvac?.ac_active_count ?? 0;
  const activeMode = (hvac?.ac_mode || "").toLowerCase();

  const tempDisplay =
    !isActive || hvac?.temp_min === 0
      ? "OFF"
      : hvac?.temp_min != null && hvac?.temp_max != null
        ? `${hvac.temp_min} - ${hvac.temp_max}°C`
        : "N/A";

  const acUnits =
    status?.ac_units ??
    [1, 2, 3, 4].map((id) => ({
      id,
      status: "STANDBY" as const,
      fan_speed: "OFF",
      louver: "CLOSED",
    }));

  const perf = status?.Machine_Performance;

  return (
    <AppShell breadcrumb="Overview" isOnline={isOnline}>
      <div className="flex-1 min-h-0 flex flex-col gap-3 max-w-7xl w-full mx-auto">
        {/* Page Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-col">
            <h1 className="text-xl font-bold tracking-tight text-foreground leading-tight">
              System overview
            </h1>
            <p className="text-xs text-muted-foreground">
              Monitor your space. Keep cooling in balance.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {actionMessage && (
              <Badge
                variant={actionMessage.isError ? "destructive" : "secondary"}
              >
                {actionMessage.text}
              </Badge>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={handleFileChange}
            />

            <Button
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
            >
              <Upload data-icon="inline-start" />
              {isUploading ? "Uploading..." : "Upload stream"}
            </Button>

            <Button
              size="sm"
              variant="destructive"
              onClick={handleStopStream}
              disabled={isStopping || !isActive}
              className="bg-destructive text-primary-foreground hover:bg-destructive/90"
            >
              <CircleStop data-icon="inline-start" />
              Stop stream
            </Button>
          </div>
        </div>

        {/* Top 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
          <Card size="sm" className="[--card-spacing:--spacing(2.5)]">
            <CardHeader>
              <CardDescription className="text-xs">Target temperature</CardDescription>
              <CardTitle className="text-xl font-bold text-primary">
                {tempDisplay}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-[11px] text-muted-foreground truncate">
                {isActive
                  ? hvac?.description || "Active climate target"
                  : "No active stream · Energy saver"}
              </p>
            </CardContent>
          </Card>

          <Card size="sm" className="[--card-spacing:--spacing(2.5)]">
            <CardHeader>
              <CardDescription className="text-xs">Inference latency</CardDescription>
              <CardTitle className="text-xl font-bold">
                {isActive && status?.system_metrics?.latency
                  ? status.system_metrics.latency
                  : "N/A"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-[11px] text-muted-foreground truncate">
                {isActive
                  ? status?.onnx_info?.execution_provider || "ONNX Runtime"
                  : "Connect a stream to measure"}
              </p>
            </CardContent>
          </Card>

          <Card size="sm" className="[--card-spacing:--spacing(2.5)]">
            <CardHeader>
              <CardDescription className="text-xs">System mode</CardDescription>
              <CardTitle className="text-xl font-bold uppercase">
                {isActive && activeMode ? activeMode : "OFF"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-[11px] text-muted-foreground truncate">
                {isActive
                  ? hvac?.ac_status_text || "Automated HVAC active"
                  : "All 4 air conditioners are off"}
              </p>
            </CardContent>
          </Card>

          <Card size="sm" className="[--card-spacing:--spacing(2.5)]">
            <CardHeader>
              <CardDescription className="text-xs">Occupancy</CardDescription>
              <CardTitle className="text-xl font-bold">
                {personCount} / {capacity}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-[11px] text-muted-foreground truncate">
                Students detected · Capacity {capacity}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Main Middle Grid: Live Stream (7 cols) + Air Conditioning (5 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 flex-1 min-h-0 items-stretch">
          {/* Left: Live Stream Card */}
          <Card size="sm" className="lg:col-span-7 bg-secondary/80 border border-border min-h-0 flex flex-col">
            <CardHeader className="shrink-0">
              <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-bold">
                  Live stream
                </CardTitle>
                <Badge variant="outline" className="bg-card">
                  YOLO11n
                </Badge>
              </div>
              <CardAction>
                <Button
                  size="sm"
                  onClick={handleCaptureFrame}
                  disabled={!isActive || isCapturing}
                  className="bg-foreground text-background hover:bg-foreground/90"
                >
                  <Camera data-icon="inline-start" />
                  {isCapturing ? "Saving..." : "Capture frame"}
                </Button>
              </CardAction>
            </CardHeader>

            <CardContent className="flex-1 min-h-0 flex flex-col gap-2.5">
              {/* Video Viewport */}
              <div className="relative w-full flex-1 min-h-[160px] rounded-xl bg-card border border-border overflow-hidden flex items-center justify-center">
                {isActive ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      key={streamNonce}
                      src={getVideoFeedUrl(streamNonce)}
                      alt="Live Annotated Stream"
                      className="size-full object-contain"
                    />
                    <Badge
                      variant="secondary"
                      className="absolute bottom-2.5 left-2.5 bg-card/90 text-emerald-700 border border-emerald-500/30"
                    >
                      Stream active
                    </Badge>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-1.5 text-center px-6">
                    <div className="size-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground">
                      <VideoOff className="size-4" />
                    </div>
                    <p className="text-sm font-semibold text-destructive">
                      No video source connected
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Standby for occupancy detection.
                    </p>
                    <Badge
                      variant="secondary"
                      className="absolute bottom-2.5 left-2.5 bg-amber-100 text-amber-800 border-amber-200"
                    >
                      Stream stopped
                    </Badge>
                  </div>
                )}
              </div>

              {/* Automatic Cooling Mode Selector */}
              <div className="flex flex-col gap-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-foreground">
                    Automatic cooling mode
                  </span>
                  <span className="text-[11px] text-muted-foreground truncate">
                    {isActive
                      ? `${activeMode.toUpperCase()} · ${hvac?.description || ""}`
                      : "No mode active while stopped"}
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {COOLING_MODES.map((mode) => {
                    const isModeActive =
                      isActive &&
                      (activeMode === mode || activeMode.includes(mode));
                    return (
                      <div
                        key={mode}
                        className={cn(
                          "px-2 py-1 rounded-md text-xs font-medium border text-center capitalize transition-colors",
                          isModeActive
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-card/80 text-muted-foreground border-border"
                        )}
                      >
                        {mode}
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right: 4-Unit Air Conditioning Matrix */}
          <div className="lg:col-span-5 flex flex-col gap-2.5 min-h-0">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-foreground">
                  Air conditioning
                </h2>
                <Badge variant="secondary">
                  {activeAcCount} of 4 running
                </Badge>
              </div>
              {isAdmin && (
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => router.push("/settings")}
                >
                  Edit rules
                </Button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 flex-1 min-h-0">
              {acUnits.map((unit) => {
                const unitActive = isActive && unit.status === "ACTIVE";
                return (
                  <Card
                    key={unit.id}
                    size="sm"
                    className={cn(
                      "justify-between [--card-spacing:--spacing(2.5)] transition-colors",
                      unitActive ? "ring-primary/40" : ""
                    )}
                  >
                    <CardHeader>
                      <CardTitle className="text-xs font-semibold">
                        Air conditioner {unit.id}
                      </CardTitle>
                      <CardAction>
                        <Badge
                          variant={unitActive ? "default" : "secondary"}
                          className={cn(
                            unitActive
                              ? "bg-emerald-600 text-primary-foreground"
                              : ""
                          )}
                        >
                          {unitActive ? "Active" : "Off"}
                        </Badge>
                      </CardAction>
                    </CardHeader>

                    <CardContent className="flex flex-col items-center justify-center gap-1 py-0.5">
                      <Fan
                        className={cn(
                          "size-5",
                          unitActive
                            ? "text-primary animate-spin"
                            : "text-muted-foreground/50"
                        )}
                      />
                      <span
                        className={cn(
                          "text-[11px] font-medium",
                          unitActive
                            ? "text-foreground"
                            : "text-muted-foreground"
                        )}
                      >
                        {unitActive ? "Running" : "Powered off"}
                      </span>
                    </CardContent>

                    <CardFooter className="bg-transparent border-t-0 pt-0 justify-between text-[11px]">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-muted-foreground">
                          Fan speed
                        </span>
                        <span className="font-semibold capitalize">
                          {unitActive
                            ? unit.fan_speed.toLowerCase()
                            : "Off"}
                        </span>
                      </div>
                      <div className="flex flex-col text-right">
                        <span className="text-[10px] text-muted-foreground">
                          Vent direction
                        </span>
                        <span className="font-semibold capitalize">
                          {unitActive
                            ? unit.louver.toLowerCase().replace(/_/g, " ")
                            : "Closed"}
                        </span>
                      </div>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom 3-Column Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 shrink-0">
          {/* Card 1: System Uptime */}
          <Card size="sm" className="[--card-spacing:--spacing(2.5)]">
            <CardHeader>
              <CardDescription className="text-xs">System uptime</CardDescription>
              <CardTitle className="text-xl font-bold font-mono">
                {status?.system_metrics?.uptime || "0d 00:00:00"}
              </CardTitle>
              <CardAction>
                <Badge variant="secondary">
                  {isActive ? "Stream active" : "Standby"}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent>
              <p className="text-[11px] text-muted-foreground truncate">
                {isActive
                  ? hvac?.ac_status_text || "Monitoring classroom"
                  : "All ACs off · No active stream"}
              </p>
            </CardContent>
          </Card>

          {/* Card 2: Occupancy Level */}
          <Card size="sm" className="[--card-spacing:--spacing(2.5)]">
            <CardHeader>
              <CardDescription className="text-xs">Occupancy level</CardDescription>
              <CardTitle className="text-lg font-bold capitalize">
                {isActive
                  ? (status?.occupancy_level || "LOW").toLowerCase()
                  : "Standby"}
              </CardTitle>
              <CardAction>
                <span className="text-xs font-semibold text-foreground">
                  {occupancyPct}%
                </span>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5">
              <Progress value={occupancyPct} />
              <p className="text-[11px] text-muted-foreground">
                {personCount} students detected out of {capacity}
              </p>
            </CardContent>
          </Card>

          {/* Card 3: Edge Hardware Performance */}
          <Card size="sm" className="[--card-spacing:--spacing(2.5)]">
            <CardHeader>
              <CardTitle className="text-xs font-semibold">
                Edge hardware performance
              </CardTitle>
              <CardAction>
                <Badge
                  variant="secondary"
                  className="bg-emerald-500/15 text-emerald-700"
                >
                  Live
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">CPU usage</span>
                <span className="font-semibold">
                  {perf?.cpu_usage || "0.0%"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">GPU usage</span>
                <span className="font-semibold">
                  {perf?.gpu_usage || "0.0 %"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">GPU temperature</span>
                <span className="font-semibold text-amber-700">
                  {perf?.gpu_temp || "N/A"}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
