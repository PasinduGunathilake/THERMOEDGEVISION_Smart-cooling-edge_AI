"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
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
import { Separator } from "@/components/ui/separator";
import { fetchSystemStatus, type SystemStatusResponse } from "@/lib/api";

function parsePercent(val?: string): number {
  if (!val) return 0;
  const num = parseFloat(val.replace(/[^\d.]/g, ""));
  return Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : 0;
}

function parseRatioPercent(val?: string): number {
  if (!val) return 0;
  const parts = val.split("/").map((p) => parseFloat(p.replace(/[^\d.]/g, "")));
  if (parts.length === 2 && Number.isFinite(parts[0]) && parts[1] > 0) {
    return Math.min(100, Math.max(0, Math.round((parts[0] / parts[1]) * 100)));
  }
  return 0;
}

export function EdgeHardwareView() {
  const [status, setStatus] = useState<SystemStatusResponse | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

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

  const perf = status?.Machine_Performance;
  const onnx = status?.onnx_info;
  const node = status?.node_info;
  const cloud = status?.cloud_sync;
  const isStreamActive = status?.is_stream_active ?? false;

  const cpuPct = parsePercent(perf?.cpu_usage);
  const ramPct = parseRatioPercent(perf?.cpu_memory);
  const gpuPct = parsePercent(perf?.gpu_usage);
  const vramPct = parseRatioPercent(perf?.gpu_memory);

  const modelFile =
    onnx?.model_file ||
    onnx?.model_name?.split(" ")[0] ||
    "YOLOv11n.onnx";
  const modelSize =
    onnx?.model_size_mb != null
      ? `${onnx.model_size_mb} MB`
      : onnx?.model_name?.match(/\(([^)]+)\)/)?.[1] || "N/A";

  const onnxRunning =
    Boolean(onnx?.execution_provider) &&
    !onnx?.execution_provider?.toLowerCase().includes("disabled");

  return (
    <AppShell breadcrumb="Edge hardware" isOnline={isOnline}>
      <div className="flex-1 min-h-0 flex flex-col gap-3.5 max-w-7xl w-full mx-auto">
        {/* Page Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-col">
            <h1 className="text-xl font-bold tracking-tight text-foreground leading-tight">
              Edge hardware
            </h1>
            <p className="text-xs text-muted-foreground">
              Compute resources, inference health, and cloud connectivity.
            </p>
          </div>

          <Badge
            variant="secondary"
            className="bg-secondary text-secondary-foreground px-3 py-1"
          >
            {isOnline
              ? isStreamActive
                ? "Online · Active inference"
                : "Online · Standby"
              : "Offline"}
          </Badge>
        </div>

        {/* Primary Node Telemetry Card */}
        <Card size="sm" className="shrink-0 [--card-spacing:--spacing(3.5)]">
          <CardHeader>
            <div className="flex flex-col gap-1.5">
              <Badge variant="secondary" className="w-fit text-[10px] tracking-wider uppercase">
                Primary Node
              </Badge>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <CardTitle className="text-base font-bold">NODE-01</CardTitle>
                <span className="text-xs font-medium text-foreground">
                  {node?.hostname || "Edge Processing Node"}
                </span>
              </div>
            </div>
            <CardAction>
              <span className="text-xs text-muted-foreground">
                {node?.os_info || "Edge Host"}
              </span>
            </CardAction>
          </CardHeader>

          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-1">
            {/* CPU Usage */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">CPU usage</span>
              <span className="text-2xl font-bold tracking-tight">
                {perf?.cpu_usage || "0.0%"}
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                Frequency · {perf?.cpu_frequency || "N/A"}
              </span>
              <Progress value={cpuPct} />
            </div>

            {/* System Memory */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">System memory</span>
              <span className="text-2xl font-bold tracking-tight text-primary">
                {perf?.cpu_memory || "0 / 0 GB"}
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                {node?.memory_total_gb != null
                  ? `${node.memory_total_gb} GB RAM total`
                  : "System RAM"}
              </span>
              <Progress value={ramPct} />
            </div>

            {/* GPU Compute */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">GPU compute</span>
              <span className="text-2xl font-bold tracking-tight">
                {perf?.gpu_usage || "0.0 %"}
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                {perf?.gpu_name || "No GPU detected"}
              </span>
              <Progress value={gpuPct} />
            </div>

            {/* GPU Thermal */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">GPU thermal</span>
              <span className="text-2xl font-bold tracking-tight">
                {perf?.gpu_temp || "N/A"}
              </span>
              <span className="text-[11px] text-muted-foreground truncate">
                VRAM · {perf?.gpu_memory || "0 / 0 GB"}
              </span>
              <Progress value={vramPct} />
            </div>
          </CardContent>

          <CardFooter className="bg-transparent py-2.5 text-xs gap-4">
            <span className="text-muted-foreground">IP address</span>
            <span className="font-mono font-medium text-foreground">
              {onnx?.ip_address || "127.0.0.1"}
            </span>
          </CardFooter>
        </Card>

        {/* Middle 2-Column Subsystem Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0 items-stretch">
          {/* 01: ONNX Inference Engine */}
          <Card size="sm" className="flex flex-col justify-between [--card-spacing:--spacing(3.5)]">
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <Badge variant="secondary" className="font-mono text-[11px]">
                  01
                </Badge>
                <CardTitle className="text-sm font-bold">
                  ONNX inference engine
                </CardTitle>
              </div>
              <CardDescription className="text-xs pt-0.5">
                YOLOv11 object detection &amp; bounding box predictor
              </CardDescription>
              <CardAction>
                <Badge
                  variant={onnxRunning ? "secondary" : "destructive"}
                  className={
                    onnxRunning
                      ? "bg-secondary text-secondary-foreground"
                      : ""
                  }
                >
                  {onnxRunning ? "Running" : "Disabled"}
                </Badge>
              </CardAction>
            </CardHeader>

            <CardContent className="flex flex-col gap-3">
              <Separator />
              <div className="flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Pipeline status</span>
                  <span className="font-semibold text-foreground">
                    {onnxRunning ? "Active Thread Worker" : "Model Missing"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Execution provider</span>
                  <span className="font-semibold text-foreground truncate">
                    {onnx?.execution_provider || "N/A"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">YAML config</span>
                  <span className="font-semibold text-foreground">
                    params.yaml Synchronized
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 02: MongoDB Atlas Cloud Sync */}
          <Card size="sm" className="flex flex-col justify-between [--card-spacing:--spacing(3.5)]">
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <Badge variant="secondary" className="font-mono text-[11px]">
                  02
                </Badge>
                <CardTitle className="text-sm font-bold">
                  MongoDB Atlas cloud sync
                </CardTitle>
              </div>
              <CardDescription className="text-xs pt-0.5">
                Real-time telemetry &amp; HVAC control event logger
              </CardDescription>
              <CardAction>
                <Badge
                  variant={cloud?.connected ? "secondary" : "destructive"}
                  className={
                    cloud?.connected
                      ? "bg-secondary text-secondary-foreground"
                      : ""
                  }
                >
                  {cloud?.connected ? "Connected" : "Offline"}
                </Badge>
              </CardAction>
            </CardHeader>

            <CardContent className="flex flex-col gap-3">
              <Separator />
              <div className="flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Cluster connection</span>
                  <span className="font-semibold text-foreground">
                    {cloud?.connected ? "Atlas Cloud TLS/SSL" : "Disconnected"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Database name</span>
                  <span className="font-semibold text-foreground font-mono">
                    {cloud?.db_name || "smart_cooling_db"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Collection</span>
                  <span className="font-semibold text-foreground font-mono">
                    {cloud?.collection_name || "telemetry_logs"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bottom Card: Runtime Configuration */}
        <Card size="sm" className="shrink-0 [--card-spacing:--spacing(3.5)]">
          <CardHeader>
            <CardTitle className="text-sm font-bold">
              Runtime configuration
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">
                Execution provider
              </span>
              <span className="text-xs font-semibold text-foreground truncate">
                {onnx?.execution_provider || "N/A"}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Target model</span>
              <span className="text-xs font-semibold text-foreground font-mono">
                {modelFile}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Model size</span>
              <span className="text-xs font-semibold text-foreground">
                {modelSize}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
