"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Upload,
  CircleStop,
  Camera,
  VideoOff,
  Fan,
  Link2,
  Play,
  Copy,
  Check,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  captureFrameSnapshot,
  fetchSystemStatus,
  getVideoFeedUrl,
  setVideoStreamUrl,
  stopVideoStream,
  uploadVideoStream,
  type SystemStatusResponse,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const COOLING_MODES = ["baseline", "alternate", "normal", "active", "turbo"] as const;

const DEMO_VIDEO_LINKS = [
  {
    label: "Demo Clip 1",
    subtitle: "09:30",
    url: "https://github.com/PasinduGunathilake/THERMOEDGEVISION_Smart-cooling-edge_AI/releases/download/demo_clips/v2_clip_02_at_09m30s.mp4",
  },
  {
    label: "Demo Clip 2",
    subtitle: "19:00",
    url: "https://github.com/PasinduGunathilake/THERMOEDGEVISION_Smart-cooling-edge_AI/releases/download/demo_clips/v2_clip_03_at_19m00s.mp4",
  },
  {
    label: "Demo Clip 3",
    subtitle: "28:30",
    url: "https://github.com/PasinduGunathilake/THERMOEDGEVISION_Smart-cooling-edge_AI/releases/download/demo_clips/v2_clip_04_at_28m30s.mp4",
  },
  {
    label: "Demo Clip 4",
    subtitle: "34:58",
    url: "https://github.com/PasinduGunathilake/THERMOEDGEVISION_Smart-cooling-edge_AI/releases/download/demo_clips/v2_clip_05_at_34m58s.mp4",
  },
] as const;

export function DashboardOverview() {
  const router = useRouter();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<SystemStatusResponse | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [streamNonce, setStreamNonce] = useState<number>(0);
  const [isStreamDialogOpen, setIsStreamDialogOpen] = useState<boolean>(false);
  const [streamMode, setStreamMode] = useState<"url" | "upload">("url");
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isStartingStream, setIsStartingStream] = useState<boolean>(false);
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

  function handleOpenStreamDialog() {
    setModalError(null);
    setCopiedUrl(null);
    setIsStreamDialogOpen(true);
  }

  async function handleCopyDemoLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => {
        setCopiedUrl((prev) => (prev === url ? null : prev));
      }, 1500);
    } catch {
      setVideoUrl(url);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setModalError(null);
  }

  async function handleConfirmStream() {
    setModalError(null);

    if (streamMode === "url") {
      const trimmed = videoUrl.trim();
      if (!trimmed) {
        setModalError("Please paste a video link (http://, https://, or rtsp://).");
        return;
      }
      setIsStartingStream(true);
      try {
        const res = await setVideoStreamUrl(trimmed);
        if (res.success) {
          setStreamNonce((n) => n + 1);
          setIsStreamDialogOpen(false);
          setVideoUrl("");
          showNotice(res.message || "Stream started from URL");
          await loadStatus();
        } else {
          setModalError(res.error || "Failed to load video from URL.");
        }
      } catch {
        setModalError("Failed to reach Flask backend.");
      } finally {
        setIsStartingStream(false);
      }
      return;
    }

    if (!selectedFile) {
      setModalError("Please choose a video file to upload.");
      return;
    }

    setIsStartingStream(true);
    try {
      const res = await uploadVideoStream(selectedFile);
      if (res.success) {
        setStreamNonce((n) => n + 1);
        setIsStreamDialogOpen(false);
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        showNotice(res.message || `Stream switched to ${selectedFile.name}`);
        await loadStatus();
      } else {
        setModalError(res.error || "Video upload failed.");
      }
    } catch {
      setModalError("Failed to reach Flask backend for upload.");
    } finally {
      setIsStartingStream(false);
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

            <Button
              size="sm"
              onClick={handleOpenStreamDialog}
              disabled={isStartingStream}
            >
              <Play data-icon="inline-start" />
              {isStartingStream ? "Starting..." : "Stream"}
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

      {/* Stream Source Dialog (URL Link or Video Upload) */}
      <Dialog
        open={isStreamDialogOpen}
        onOpenChange={(open) => {
          if (!isStartingStream) {
            setIsStreamDialogOpen(open);
            if (!open) setModalError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="items-center text-center">
            <DialogTitle className="text-xl font-bold">
              Start Video Stream
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              Choose a video source to start real-time occupancy detection.
            </DialogDescription>
          </DialogHeader>

          {/* 2-Option Selector */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-muted">
            <button
              type="button"
              onClick={() => {
                setStreamMode("url");
                setModalError(null);
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-all cursor-pointer",
                streamMode === "url"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Link2 className="size-3.5" />
              Video Link
            </button>
            <button
              type="button"
              onClick={() => {
                setStreamMode("upload");
                setModalError(null);
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-all cursor-pointer",
                streamMode === "upload"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Upload className="size-3.5" />
              Upload Video
            </button>
          </div>

          {streamMode === "url" ? (
            <div className="flex flex-col gap-2 pt-1">
              <Input
                type="url"
                placeholder="https://.../demo_clip.mp4 or rtsp://..."
                value={videoUrl}
                onChange={(e) => {
                  setVideoUrl(e.target.value);
                  if (modalError) setModalError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !isStartingStream) {
                    handleConfirmStream();
                  }
                }}
                disabled={isStartingStream}
              />
              <p className="text-[11px] text-muted-foreground">
                Paste a direct demo Link or an RTSP camera stream URL for system demostration.
              </p>

              {/* Quick Sample Demo Links */}
              <div className="flex flex-col gap-1.5 pt-1">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Sample demo clips (click to paste or copy):
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {DEMO_VIDEO_LINKS.map((clip) => {
                    const isSelected = videoUrl.trim() === clip.url;
                    const isCopied = copiedUrl === clip.url;
                    return (
                      <div
                        key={clip.url}
                        className={cn(
                          "flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-xs transition-colors",
                          isSelected
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-muted/30 hover:bg-muted/60 text-foreground"
                        )}
                      >
                        <button
                          type="button"
                          disabled={isStartingStream}
                          onClick={() => {
                            setVideoUrl(clip.url);
                            if (modalError) setModalError(null);
                          }}
                          className="flex flex-col items-start text-left min-w-0 flex-1 cursor-pointer"
                          title="Click to paste link into input"
                        >
                          <span className="font-medium truncate w-full leading-tight">
                            {clip.label}
                          </span>
                          <span className="text-[10px] text-muted-foreground leading-tight">
                            Classroom · {clip.subtitle}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyDemoLink(clip.url)}
                          className="p-1 rounded hover:bg-background text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                          title={isCopied ? "Copied!" : "Copy link"}
                          aria-label={`Copy ${clip.label} link`}
                        >
                          {isCopied ? (
                            <Check className="size-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="size-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isStartingStream}
                className="flex flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-border bg-muted/30 px-4 py-5 text-center transition-colors hover:border-primary/60 hover:bg-muted/60 cursor-pointer"
              >
                <Upload className="size-5 text-primary" />
                <span className="text-xs font-medium text-foreground">
                  {selectedFile ? selectedFile.name : "Click to select a video file"}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {selectedFile
                    ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`
                    : "MP4, AVI, MKV, MOV supported"}
                </span>
              </button>
            </div>
          )}

          {modalError && (
            <p className="text-xs font-medium text-destructive text-center">
              {modalError}
            </p>
          )}

          <DialogFooter className="sm:justify-center gap-3 pt-2 bg-transparent border-t-0">
            <Button
              type="button"
              variant="outline"
              disabled={isStartingStream}
              onClick={() => {
                setIsStreamDialogOpen(false);
                setModalError(null);
              }}
              className="min-w-24"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isStartingStream}
              onClick={handleConfirmStream}
              className="min-w-24"
            >
              {isStartingStream ? "Loading..." : "OK"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
