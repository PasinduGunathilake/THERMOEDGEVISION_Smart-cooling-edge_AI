"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Save, CheckCircle2, ShieldAlert } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  fetchAcRules,
  fetchModelConfig,
  updateAcRules,
  updateModelConfig,
  type AcRuleItem,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const LEVEL_BADGE_STYLES: Record<string, string> = {
  empty: "bg-slate-100 text-slate-600 border-slate-200",
  low: "bg-secondary text-secondary-foreground border-primary/20",
  medium: "bg-sky-50 text-sky-700 border-sky-200",
  high: "bg-amber-50 text-amber-800 border-amber-200",
  full: "bg-rose-50 text-rose-700 border-rose-200",
};

const COOLING_MODE_OPTIONS = [
  { value: "baseline", label: "Baseline" },
  { value: "alternate", label: "Alternate" },
  { value: "normal", label: "Normal" },
  { value: "active", label: "Active" },
  { value: "turbo", label: "Turbo" },
];

const FAN_SPEED_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "max", label: "Max" },
];

const LOUVER_OPTIONS = [
  { value: "down", label: "Down" },
  { value: "swing", label: "Swing" },
  { value: "horizontal", label: "Horizontal" },
  { value: "all_swing_fresh_air", label: "All Swing" },
  { value: "closed", label: "Closed" },
];

export function SystemSettingsView() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (!authLoading && user && !isAdmin) {
      router.replace("/");
    }
  }, [authLoading, user, isAdmin, router]);

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [confidence, setConfidence] = useState<number>(0.45);
  const [nms, setNms] = useState<number>(0.6);
  const [rules, setRules] = useState<AcRuleItem[]>([]);

  const [isConfirmOpen, setIsConfirmOpen] = useState<boolean>(false);
  const [isSavingThresholds, setIsSavingThresholds] = useState<boolean>(false);
  const [isSavingRules, setIsSavingRules] = useState<boolean>(false);

  const [thresholdNotice, setThresholdNotice] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);
  const [rulesNotice, setRulesNotice] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [cfg, acRes] = await Promise.all([
        fetchModelConfig(),
        fetchAcRules(),
      ]);
      if (typeof cfg.confidence_threshold === "number") {
        setConfidence(cfg.confidence_threshold);
      }
      if (typeof cfg.nms_threshold === "number") {
        setNms(cfg.nms_threshold);
      }
      if (acRes.success && Array.isArray(acRes.rules)) {
        setRules(acRes.rules);
      }
      setIsOnline(true);
    } catch {
      setIsOnline(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleConfirmSaveThresholds() {
    setIsSavingThresholds(true);
    try {
      const res = await updateModelConfig(confidence, nms);
      if (res.success) {
        setThresholdNotice({
          text: `Saved live (Conf: ${confidence.toFixed(2)}, NMS: ${nms.toFixed(2)})`,
          isError: false,
        });
        setIsConfirmOpen(false);
      } else {
        setThresholdNotice({
          text: res.error || "Failed to update thresholds",
          isError: true,
        });
      }
    } catch {
      setThresholdNotice({
        text: "Failed to reach Flask backend",
        isError: true,
      });
    } finally {
      setIsSavingThresholds(false);
      setTimeout(() => setThresholdNotice(null), 4000);
    }
  }

  function updateRuleField<K extends keyof AcRuleItem>(
    key: string,
    field: K,
    value: AcRuleItem[K]
  ) {
    setRules((prev) =>
      prev.map((r) => (r.key === key ? { ...r, [field]: value } : r))
    );
  }

  async function handleSaveCoolingRules() {
    setIsSavingRules(true);
    try {
      const payload: Record<
        string,
        Omit<AcRuleItem, "key" | "occupancy_level">
      > = {};
      for (const r of rules) {
        payload[r.key] = {
          min_students: Number(r.min_students) || 0,
          max_students: Number(r.max_students) || 0,
          ac_active_count: Number(r.ac_active_count) || 0,
          ac_mode: r.ac_mode,
          temp_min: Number(r.temp_min) || 24,
          temp_max: Number(r.temp_max) || 25,
          fan_speed: r.fan_speed,
          louver_position: r.louver_position,
          description: r.description,
        };
      }
      const res = await updateAcRules(payload);
      if (res.success) {
        setRulesNotice({
          text: res.message || "Cooling rules saved & applied live!",
          isError: false,
        });
      } else {
        setRulesNotice({
          text: res.error || "Failed to update cooling rules",
          isError: true,
        });
      }
    } catch {
      setRulesNotice({
        text: "Failed to reach Flask backend",
        isError: true,
      });
    } finally {
      setIsSavingRules(false);
      setTimeout(() => setRulesNotice(null), 4000);
    }
  }

  if (!authLoading && user && !isAdmin) {
    return null;
  }

  return (
    <AppShell breadcrumb="System settings" isOnline={isOnline}>
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3.5 max-w-7xl w-full mx-auto pr-1">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-col">
            <h1 className="text-xl font-bold tracking-tight text-foreground leading-tight">
              System settings
            </h1>
            <p className="text-xs text-muted-foreground">
              Fine-tune detection, automate cooling, and manage operator access.
            </p>
          </div>
          {!isAdmin && user && (
            <Badge variant="secondary" className="gap-1.5 text-amber-800 bg-amber-50 border border-amber-200">
              <ShieldAlert className="size-3.5" />
              Operator view (Admin required to save changes)
            </Badge>
          )}
        </div>

        {/* Section 1: YOLOv11n Detection Thresholds */}
        <Card size="sm" className="shrink-0 [--card-spacing:--spacing(3.5)]">
          <CardHeader>
            <div className="flex flex-col gap-0.5">
              <CardTitle className="text-sm font-bold">
                YOLOv11n detection thresholds
              </CardTitle>
              <CardDescription className="text-xs">
                Adjust confidence and NMS suppression live without restarting
                the server.
              </CardDescription>
            </div>
            <CardAction>
              <div className="flex items-center gap-2.5">
                {thresholdNotice && (
                  <Badge
                    variant={
                      thresholdNotice.isError ? "destructive" : "secondary"
                    }
                  >
                    {thresholdNotice.text}
                  </Badge>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={!isAdmin}
                  onClick={() => setIsConfirmOpen(true)}
                  className="bg-destructive text-primary-foreground hover:bg-destructive/90"
                >
                  <Save data-icon="inline-start" />
                  Save thresholds
                </Button>
              </div>
            </CardAction>
          </CardHeader>

          <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Confidence Threshold */}
            <div className="rounded-xl border border-border bg-card p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-foreground">
                  Confidence threshold (score)
                </span>
                <Input
                  type="number"
                  min={0.05}
                  max={0.95}
                  step={0.01}
                  value={confidence}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v)) {
                      setConfidence(Math.min(0.95, Math.max(0.05, v)));
                    }
                  }}
                  className="w-20 h-8 text-center font-mono text-xs"
                />
              </div>

              <Slider
                value={[confidence]}
                min={0.05}
                max={0.95}
                step={0.01}
                onValueChange={(val) => {
                  const next = Array.isArray(val) ? val[0] : val;
                  if (typeof next === "number") {
                    setConfidence(Number(next.toFixed(2)));
                  }
                }}
              />

              <div className="flex items-start gap-2.5">
                <Badge
                  variant="secondary"
                  className="bg-secondary text-secondary-foreground shrink-0"
                >
                  Optimal: 0.45
                </Badge>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Derived from Optuna HPO tuning &amp; F1-score analytics (Peak
                  F1: 0.87).
                </p>
              </div>

              <div className="flex flex-col gap-1 text-[11px] text-muted-foreground leading-snug">
                <p>
                  <span className="font-semibold text-foreground">
                    Increasing (&gt;0.45):
                  </span>{" "}
                  Higher precision; eliminates false alarms, but may miss
                  distant/occluded students.
                </p>
                <p>
                  <span className="font-semibold text-foreground">
                    Decreasing (&lt;0.45):
                  </span>{" "}
                  Higher sensitivity; detects distant students, but risks false
                  alarms on chairs/monitors.
                </p>
              </div>
            </div>

            {/* NMS Suppression Threshold */}
            <div className="rounded-xl border border-border bg-card p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-foreground">
                  NMS suppression threshold
                </span>
                <Input
                  type="number"
                  min={0.1}
                  max={0.95}
                  step={0.01}
                  value={nms}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v)) {
                      setNms(Math.min(0.95, Math.max(0.1, v)));
                    }
                  }}
                  className="w-20 h-8 text-center font-mono text-xs"
                />
              </div>

              <Slider
                value={[nms]}
                min={0.1}
                max={0.95}
                step={0.01}
                onValueChange={(val) => {
                  const next = Array.isArray(val) ? val[0] : val;
                  if (typeof next === "number") {
                    setNms(Number(next.toFixed(2)));
                  }
                }}
              />

              <div className="flex items-start gap-2.5">
                <Badge
                  variant="secondary"
                  className="bg-secondary text-secondary-foreground shrink-0"
                >
                  Optimal: 0.60
                </Badge>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Derived from IoU validation sweeps for computer lab student
                  separation.
                </p>
              </div>

              <div className="flex flex-col gap-1 text-[11px] text-muted-foreground leading-snug">
                <p>
                  <span className="font-semibold text-foreground">
                    Increasing (&gt;0.60):
                  </span>{" "}
                  Allows tighter box overlaps; good for dense rows, but risks
                  duplicate boxes on the same student.
                </p>
                <p>
                  <span className="font-semibold text-foreground">
                    Decreasing (&lt;0.60):
                  </span>{" "}
                  Strictly suppresses overlaps; eliminates duplicates, but risks
                  deleting adjacent seated students.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Occupancy Based Control Rules */}
        <Card
          id="ac-rules"
          size="sm"
          className="flex-1 min-h-0 flex flex-col [--card-spacing:--spacing(3.5)]"
        >
          <CardHeader className="shrink-0">
            <div className="flex flex-col gap-0.5">
              <CardTitle className="text-sm font-bold">
                Occupancy based control rules
              </CardTitle>
              <CardDescription className="text-xs">
                Changes apply immediately without restart and persist to
                params.yaml.
              </CardDescription>
            </div>
            <CardAction>
              <div className="flex items-center gap-2.5">
                {rulesNotice && (
                  <Badge
                    variant={rulesNotice.isError ? "destructive" : "secondary"}
                  >
                    {rulesNotice.text}
                  </Badge>
                )}
                <Button
                  size="sm"
                  onClick={handleSaveCoolingRules}
                  disabled={!isAdmin || isSavingRules || rules.length === 0}
                  className="bg-amber-500 text-primary-foreground hover:bg-amber-600"
                >
                  <CheckCircle2 data-icon="inline-start" />
                  {isSavingRules ? "Saving..." : "Save cooling rules"}
                </Button>
              </div>
            </CardAction>
          </CardHeader>

          <CardContent className="flex-1 min-h-0 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableHead className="text-xs">Occupancy level</TableHead>
                  <TableHead className="text-xs">Students (min–max)</TableHead>
                  <TableHead className="text-xs">Units on</TableHead>
                  <TableHead className="text-xs">Cooling mode</TableHead>
                  <TableHead className="text-xs">Temperature (°C)</TableHead>
                  <TableHead className="text-xs">Fan speed</TableHead>
                  <TableHead className="text-xs">Vent direction</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center text-xs text-muted-foreground py-6"
                    >
                      Loading occupancy control rules...
                    </TableCell>
                  </TableRow>
                ) : (
                  rules.map((rule) => {
                    const lvl = (
                      rule.occupancy_level ||
                      rule.key.replace("_occupancy", "")
                    ).toLowerCase();
                    const badgeStyle =
                      LEVEL_BADGE_STYLES[lvl] || LEVEL_BADGE_STYLES.low;

                    if (!authLoading && user && !isAdmin) {
    return null;
  }

  return (
                      <TableRow key={rule.key}>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "w-20 justify-center capitalize font-semibold",
                              badgeStyle
                            )}
                          >
                            {lvl}
                          </Badge>
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={0}
                              value={rule.min_students}
                              onChange={(e) =>
                                updateRuleField(
                                  rule.key,
                                  "min_students",
                                  parseInt(e.target.value || "0", 10)
                                )
                              }
                              className="w-14 h-7 text-xs px-2"
                            />
                            <span className="text-muted-foreground">–</span>
                            <Input
                              type="number"
                              min={0}
                              value={rule.max_students}
                              onChange={(e) =>
                                updateRuleField(
                                  rule.key,
                                  "max_students",
                                  parseInt(e.target.value || "0", 10)
                                )
                              }
                              className="w-14 h-7 text-xs px-2"
                            />
                          </div>
                        </TableCell>

                        <TableCell>
                          <Input
                            type="number"
                            min={0}
                            max={4}
                            value={rule.ac_active_count}
                            onChange={(e) =>
                              updateRuleField(
                                rule.key,
                                "ac_active_count",
                                parseInt(e.target.value || "0", 10)
                              )
                            }
                            className="w-14 h-7 text-xs px-2"
                          />
                        </TableCell>

                        <TableCell>
                          <Select
                            value={rule.ac_mode}
                            onValueChange={(val) => {
                              if (val) updateRuleField(rule.key, "ac_mode", val);
                            }}
                          >
                            <SelectTrigger size="sm" className="w-28 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                {COOLING_MODE_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={16}
                              max={30}
                              step={0.5}
                              value={rule.temp_min}
                              onChange={(e) =>
                                updateRuleField(
                                  rule.key,
                                  "temp_min",
                                  parseFloat(e.target.value || "16")
                                )
                              }
                              className="w-14 h-7 text-xs px-2"
                            />
                            <span className="text-muted-foreground">–</span>
                            <Input
                              type="number"
                              min={16}
                              max={30}
                              step={0.5}
                              value={rule.temp_max}
                              onChange={(e) =>
                                updateRuleField(
                                  rule.key,
                                  "temp_max",
                                  parseFloat(e.target.value || "16")
                                )
                              }
                              className="w-14 h-7 text-xs px-2"
                            />
                          </div>
                        </TableCell>

                        <TableCell>
                          <Select
                            value={rule.fan_speed}
                            onValueChange={(val) => {
                              if (val)
                                updateRuleField(rule.key, "fan_speed", val);
                            }}
                          >
                            <SelectTrigger size="sm" className="w-24 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                {FAN_SPEED_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </TableCell>

                        <TableCell>
                          <Select
                            value={rule.louver_position}
                            onValueChange={(val) => {
                              if (val)
                                updateRuleField(
                                  rule.key,
                                  "louver_position",
                                  val
                                );
                            }}
                          >
                            <SelectTrigger size="sm" className="w-28 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                {LOUVER_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>

          <CardFooter className="bg-transparent py-2 text-[11px] text-muted-foreground shrink-0">
            Units on: number of active air conditioners (0–4). Vent direction:
            position of the AC louver.
          </CardFooter>
        </Card>
      </div>

      {/* Threshold Disclaimer Confirmation Dialog */}
      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="sm:max-w-md text-center">
          <DialogHeader className="items-center text-center">
            <DialogTitle className="text-xl font-bold">
              Update Detection Thresholds?
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              These thresholds are calibrated for optimal occupancy accuracy.
              <br />
              <span className="text-foreground font-medium">
                Modifying them may cause incorrect people detection count and
                affect cooling performance
              </span>
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="sm:justify-center gap-3 pt-2 bg-transparent border-t-0">
            <Button
              type="button"
              onClick={() => setIsConfirmOpen(false)}
              className="bg-teal-500 text-primary-foreground hover:bg-teal-600 min-w-24"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isSavingThresholds}
              onClick={handleConfirmSaveThresholds}
              className="bg-destructive text-primary-foreground hover:bg-destructive/90 min-w-24"
            >
              {isSavingThresholds ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
