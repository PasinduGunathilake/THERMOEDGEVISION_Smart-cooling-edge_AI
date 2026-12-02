"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { HalftoneWave } from "@/components/halftone-wave";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { loginUser } from "@/lib/api";

const FEATURES = [
  {
    num: "01",
    title: "Monitor your space",
    description: "Keep an eye on live streams and occupancy.",
  },
  {
    num: "02",
    title: "Manage edge hardware",
    description: "Stay in control of your connected devices.",
  },
  {
    num: "03",
    title: "Understand performance",
    description: "Explore analytics, logs, and system health.",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [showForgotHint, setShowForgotHint] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await loginUser(email, password, rememberMe);
      if (res.success && res.user) {
        setUser(res.user);
        router.replace("/");
      } else {
        setErrorMsg(res.error || "Invalid email or password");
      }
    } catch {
      setErrorMsg("Unable to reach backend server. Ensure backend server is running.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-background text-foreground p-0 lg:p-3 gap-0">
      {/* Left Deep Teal Branding Panel */}
      <div className="relative lg:col-span-5 bg-[#062b30] text-white lg:rounded-3xl overflow-hidden flex flex-col justify-between p-8 lg:p-10">
        {/* Decorative Ambient Glow & Concentric Rings */}
        <div className="pointer-events-none absolute -bottom-24 -left-24 size-80 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -top-20 -right-20 size-96 rounded-full border border-cyan-400/15" />
        <div className="pointer-events-none absolute -top-36 -right-36 size-[30rem] rounded-full border border-cyan-400/10" />

        {/* Top Brand */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="size-9 rounded-lg bg-white/95 p-1 flex items-center justify-center shrink-0 shadow-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="THERMOEDGEVISION Logo"
              className="size-full object-contain"
            />
          </div>
          <span className="font-bold tracking-wider text-sm">
            THERMOEDGEVISION
          </span>
        </div>

        {/* Center Hero Copy & Feature Box */}
        <div className="relative z-10 flex flex-col gap-6 my-8">
          <div className="flex flex-col gap-3">
            <span className="text-[11px] font-semibold tracking-[0.18em] text-cyan-200/70 uppercase">
              Intelligent Cooling Management
            </span>
            <h1 className="text-3xl lg:text-4xl font-bold leading-tight tracking-tight">
              Smarter cooling.
              <br />
              <span className="text-cyan-400">One clear view.</span>
            </h1>
            <p className="text-xs lg:text-sm text-cyan-100/75 leading-relaxed max-w-sm">
              Monitor your space. Keep cooling in balance. Your entire system,
              connected in one workspace.
            </p>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/5 backdrop-blur-sm p-5 flex flex-col gap-4">
            {FEATURES.map((f) => (
              <div key={f.num} className="flex items-start gap-3.5">
                <span className="size-7 rounded-md bg-white/10 border border-white/10 flex items-center justify-center text-[11px] font-mono text-cyan-300 shrink-0 mt-0.5">
                  {f.num}
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-white">
                    {f.title}
                  </span>
                  <span className="text-[11px] text-cyan-100/70">
                    {f.description}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Workspace Footer */}
        <div className="relative z-10 text-[10px] tracking-[0.16em] text-cyan-200/50 uppercase">
          THERMOEDGEVISION / WORKSPACE
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="relative overflow-hidden lg:col-span-7 flex flex-col items-center justify-center p-6 lg:p-12">
        <HalftoneWave className="absolute inset-x-0 bottom-0 w-full h-80 text-primary/20" />
        <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-6">
          <Card className="w-full shadow-sm border border-border p-2">
            <CardHeader>
              <CardTitle className="text-2xl font-bold tracking-tight">
                Welcome back
              </CardTitle>
              <CardDescription className="text-xs">
                Log in to your cooling management workspace.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {errorMsg && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive font-medium">
                    {errorMsg}
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="login-email"
                    className="text-xs font-medium text-foreground"
                  >
                    Email address
                  </label>
                  <Input
                    id="login-email"
                    type="email"
                    required
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-10"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="login-password"
                    className="text-xs font-medium text-foreground"
                  >
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <Input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      required
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 pr-14 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 text-xs font-medium text-primary hover:underline cursor-pointer"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 cursor-pointer text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="size-3.5 rounded border-border accent-primary"
                    />
                    Remember me
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowForgotHint((s) => !s)}
                    className="font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>

                {showForgotHint && (
                  <div className="rounded-lg bg-secondary/70 border border-border px-3 py-2 text-[11px] text-secondary-foreground">
                    Contact your system administrator to reset or reissue your
                    workspace password.
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 w-full font-semibold"
                >
                  {isSubmitting ? "Signing in..." : "Log in"}
                </Button>

                <Separator className="my-1" />

                <div className="flex flex-col items-center gap-0.5 text-center text-xs">
                  <span className="text-muted-foreground">
                    Need an account?
                  </span>
                  <span className="font-semibold text-primary">
                    Contact your administrator
                  </span>
                </div>
              </form>
            </CardContent>
          </Card>

          <p className="text-[11px] text-muted-foreground">
            THERMOEDGEVISION · Cooling management workspace
          </p>
        </div>
      </div>
    </div>
  );
}
