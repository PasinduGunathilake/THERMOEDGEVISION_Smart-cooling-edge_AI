"use client";

import { useState } from "react";
import {
  ExternalLink,
  Mail,
  FolderGit2,
  RotateCcw,
  Video,
  Cpu,
  Sliders,
  Database,
  Monitor,
  Layers,
  Sparkles,
  Server,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Canvas,
  CanvasControls,
  CanvasEdge,
  type CanvasEdgeType,
  CanvasNode,
  CanvasNodeContent,
  CanvasNodeDescription,
  CanvasNodeFooter,
  CanvasNodeHeader,
  CanvasNodeTitle,
  CanvasPanel,
  type CanvasPosition,
} from "@/components/ui/canvas";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

interface ArchNodeSpec {
  id: string;
  title: string;
  content: string;
  footer: string;
  handles: { source: boolean; target: boolean };
  icon: React.ComponentType<{ className?: string }>;
}

const ARCH_NODES: ArchNodeSpec[] = [
  {
    id: "input",
    title: "1. Video Ingestion",
    content: "Reads uploaded MP4, direct Video URL, RTSP, or camera frames; caps >1280px for AI.",
    footer: "Raw BGR frames",
    handles: { source: true, target: false },
    icon: Video,
  },
  {
    id: "pipeline",
    title: "2. PredictionPipeline",
    content: "Decouples adaptive MJPEG display & box overlay from background AI via thread locks.",
    footer: "Non-blocking frame loop",
    handles: { source: true, target: true },
    icon: Layers,
  },
  {
    id: "vision",
    title: "3. CLAHE & ONNX Worker",
    content: "LAB CLAHE (brightness < 80), 640×640 letterbox, yolo11n.onnx (10.1 MB) & OpenCV NMS.",
    footer: "CUDA / CPU · Daemon thread",
    handles: { source: true, target: true },
    icon: Cpu,
  },
  {
    id: "mongodb",
    title: "MongoDB Atlas",
    content: "Stores RBAC users, manual Base64 frame captures, & async WARNING/ERROR system logs.",
    footer: "TLS/SSL · 3 collections",
    handles: { source: true, target: true },
    icon: Database,
  },
  {
    id: "cooling",
    title: "4. CoolingController",
    content: "Thread-safe 5-tier HVAC rule engine loaded from params.yaml (0–150+ students).",
    footer: "Occupancy-based control rules",
    handles: { source: true, target: true },
    icon: Sliders,
  },
  {
    id: "api",
    title: "5. Flask API & RBAC",
    content: "Signed-token REST & MJPEG gateway, stream controls, & live CPU/RAM/GPU telemetry.",
    footer: "Auth guards · Gunicorn/Flask",
    handles: { source: true, target: true },
    icon: Server,
  },
  {
    id: "frontend",
    title: "6. Next.js 16 Dashboard",
    content: "Stream modal, Overview, Edge hardware, Analytics (ZIP/CSV), Settings & Users.",
    footer: "Token REST + MJPEG stream",
    handles: { source: false, target: true },
    icon: Monitor,
  },
];

const INITIAL_POSITIONS: Record<string, CanvasPosition> = {
  input: { x: 0, y: 105 },
  pipeline: { x: 265, y: 105 },
  vision: { x: 530, y: 0 },
  mongodb: { x: 530, y: 210 },
  cooling: { x: 795, y: 0 },
  api: { x: 795, y: 210 },
  frontend: { x: 1060, y: 105 },
};

const ARCH_EDGES: {
  id: string;
  source: string;
  target: string;
  type: CanvasEdgeType;
}[] = [
  { id: "in-pipe", source: "input", target: "pipeline", type: "animated" },
  { id: "pipe-vision", source: "pipeline", target: "vision", type: "animated" },
  { id: "pipe-db", source: "pipeline", target: "mongodb", type: "temporary" },
  { id: "vision-cool", source: "vision", target: "cooling", type: "animated" },
  { id: "db-api", source: "mongodb", target: "api", type: "animated" },
  { id: "cool-ui", source: "cooling", target: "frontend", type: "animated" },
  { id: "api-ui", source: "api", target: "frontend", type: "animated" },
];

const TECH_GROUPS = [
  {
    label: "Edge AI & Vision",
    items: ["Python 3.10+", "Ultralytics YOLOv11", "ONNX Runtime", "OpenCV", "NumPy"],
  },
  {
    label: "MLOps & Training",
    items: ["Optuna HPO", "MLflow", "Roboflow", "Jupyter"],
  },
  {
    label: "Backend & Cloud",
    items: ["Flask REST API", "MongoDB Atlas (TLS)", "PyYAML", "psutil / GPUtil"],
  },
  {
    label: "Frontend UI",
    items: ["Next.js 16", "TypeScript", "Tailwind CSS", "shadcn/ui (Base UI)"],
  },
];

export function AboutView() {
  const [positions, setPositions] =
    useState<Record<string, CanvasPosition>>(INITIAL_POSITIONS);

  const hasMoved = ARCH_NODES.some(
    (n) =>
      positions[n.id].x !== INITIAL_POSITIONS[n.id].x ||
      positions[n.id].y !== INITIAL_POSITIONS[n.id].y
  );

  return (
    <AppShell breadcrumb="About">
      <div className="flex-1 min-h-0 flex flex-col gap-3 max-w-7xl w-full mx-auto">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-col">
            <h1 className="text-xl font-bold tracking-tight text-foreground leading-tight">
              About THERMOEDGEVISION
            </h1>
            <p className="text-xs text-muted-foreground">
              Interactive system architecture, MLOps workflow, and project overview.
            </p>
          </div>

          
        </div>

        {/* Interactive System Architecture Canvas */}
        <Card
          size="sm"
          className="flex-1 min-h-[340px] flex flex-col [--card-spacing:--spacing(3)]"
        >
          <CardHeader className="shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <CardTitle className="text-sm font-bold">
                  Inspected System Architecture
                </CardTitle>
                <CardDescription className="text-xs">
                  Drag nodes, pan, or zoom to explore the live decoupled inference &amp; HVAC pipeline.
                </CardDescription>
              </div>
              <div className="hidden sm:flex items-center gap-2 text-[11px] text-muted-foreground">
                <span>Solid/Dot: Live pipeline</span>
                <span>·</span>
                <span>Dashed: Manual capture / async logs</span>
              </div>
            </div>
          </CardHeader>

          <CardContent className="flex-1 min-h-0 flex flex-col">
            <Canvas className="flex-1 min-h-[300px] bg-muted/25" fitViewPadding={0.08}>
              {ARCH_EDGES.map((edge) => (
                <CanvasEdge
                  key={edge.id}
                  source={edge.source}
                  target={edge.target}
                  type={edge.type}
                />
              ))}

              {ARCH_NODES.map((node) => {
                const Icon = node.icon;
                return (
                  <CanvasNode
                    key={node.id}
                    id={node.id}
                    className="w-52 shadow-sm"
                    handles={node.handles}
                    position={positions[node.id]}
                    onPositionChange={(pos) =>
                      setPositions((prev) => ({ ...prev, [node.id]: pos }))
                    }
                  >
                    <CanvasNodeHeader>
                      <CanvasNodeTitle className="flex items-center gap-1.5 text-xs">
                        <Icon className="size-3.5 text-primary shrink-0" />
                        <span>{node.title}</span>
                      </CanvasNodeTitle>
                    </CanvasNodeHeader>
                    <CanvasNodeContent>
                      <p className="text-[11px] text-foreground leading-snug">
                        {node.content}
                      </p>
                    </CanvasNodeContent>
                    <CanvasNodeFooter className="py-1.5 text-[10px] text-muted-foreground">
                      {node.footer}
                    </CanvasNodeFooter>
                  </CanvasNode>
                );
              })}

              <CanvasControls orientation="horizontal" position="bottom-start" />

              <CanvasPanel position="top-end">
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={!hasMoved}
                  onClick={() => setPositions(INITIAL_POSITIONS)}
                >
                  <RotateCcw data-icon="inline-start" />
                  Reset layout
                </Button>
              </CanvasPanel>
            </Canvas>
          </CardContent>
        </Card>

        {/* Bottom 2-Column Row: MLOps Summary + Tech Stack & Author */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 shrink-0 items-stretch">
          {/* Left: MLOps & Model Optimization */}
          <Card
            size="sm"
            className="lg:col-span-5 flex flex-col justify-between [--card-spacing:--spacing(3)]"
          >
            <CardHeader>
              <CardTitle className="text-xs font-bold">
                MLOps &amp; Model Training
              </CardTitle>
              <CardDescription className="text-[11px]">
                Roboflow annotation, Optuna 5-trial HPO (9 params), &amp; MLflow
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              <div>
                <span className="text-muted-foreground">Peak validation: </span>
                <span className="font-semibold text-foreground">83.71% mAP@50</span>
              </div>
              <div>
                <span className="text-muted-foreground">Peak F1-score: </span>
                <span className="font-semibold text-foreground">0.87</span>
              </div>
              <div>
                <span className="text-muted-foreground">Tracker: </span>
                <span className="font-semibold font-mono text-foreground">
                  sqlite:///mlflow.db
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Export: </span>
                <span className="font-semibold text-primary">
                  yolo11n.onnx (10.1 MB)
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Right: Tech Stack & Author */}
          <Card
            size="sm"
            className="lg:col-span-7 flex flex-col justify-between [--card-spacing:--spacing(3)]"
          >
            <CardContent className="flex flex-col gap-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TECH_GROUPS.map((group) => (
                  <div key={group.label} className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-muted-foreground">
                      {group.label}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {group.items.map((tech) => (
                        <Badge
                          key={tech}
                          variant="outline"
                          className="text-[9px] px-1.5 py-0"
                        >
                          {tech}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-xs font-bold text-foreground">
                    Developed by: Pasindu Gunathilake
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    BSc. Computer Science · University of Jaffna, Sri Lanka
                  </span>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <a
                    href="https://pasindugunathilake.github.io/Portfolio-PG"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                  >
                    <ExternalLink className="size-3.5" />
                    Portfolio
                  </a>
                  <a
                    href="mailto:pasindugunatilake144@gmail.com"
                    className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                  >
                    <Mail className="size-3.5" />
                    Email
                  </a>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
