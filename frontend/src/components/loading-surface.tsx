export function LoadingSurface({
  statusText = "Getting things ready",
  subText = "Preparing your cooling management workspace.",
  caption = "Just a moment...",
}: {
  statusText?: string;
  subText?: string;
  caption?: string;
}) {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#062b30] text-white flex flex-col items-center justify-between px-6 py-8 select-none">
      {/* Ambient Bottom-Left Teal Glow */}
      <div className="pointer-events-none absolute -bottom-32 -left-24 size-[34rem] rounded-full bg-cyan-500/20 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 left-0 h-80 w-96 bg-gradient-to-tr from-teal-500/20 via-cyan-400/10 to-transparent blur-2xl" />

      {/* Top-Right Concentric Rings */}
      <div className="pointer-events-none absolute -top-28 -right-28 size-[28rem] rounded-full border border-cyan-400/12" />
      <div className="pointer-events-none absolute -top-44 -right-44 size-[38rem] rounded-full border border-cyan-400/10" />
      <div className="pointer-events-none absolute -top-60 -right-60 size-[48rem] rounded-full border border-cyan-400/8" />

      {/* Bottom-Left Concentric Rings */}
      <div className="pointer-events-none absolute -bottom-36 -left-36 size-[26rem] rounded-full border border-cyan-300/10" />
      <div className="pointer-events-none absolute -bottom-52 -left-52 size-[36rem] rounded-full border border-cyan-300/8" />

      {/* Top Spacer */}
      <div className="h-4" />

      {/* Center Brand & Loading Status */}
      <div className="relative z-10 flex flex-col items-center text-center gap-6 max-w-sm">
        <div className="flex flex-col items-center gap-3">
          <div className="size-14 rounded-2xl bg-white/95 p-2 shadow-lg shadow-black/25 ring-1 ring-white/20 flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="THERMOEDGEVISION Logo"
              className="size-full object-contain"
            />
          </div>

          <div className="flex flex-col items-center gap-1">
            <span className="text-xl font-bold tracking-[0.14em] text-white uppercase">
              THERMOEDGEVISION
            </span>
            <span className="text-[10px] font-semibold tracking-[0.22em] text-cyan-300/80 uppercase">
              Intelligent Cooling Management
            </span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 pt-2">
          <h1 className="text-lg font-semibold tracking-tight text-white">
            {statusText}
          </h1>
          <p className="text-xs text-cyan-100/75">{subText}</p>
        </div>

        <div className="flex flex-col items-center gap-2.5 w-full">
          <div className="relative h-[2px] w-56 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-20 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)] animate-loading-slide" />
          </div>
          <span className="text-[11px] text-cyan-100/60">{caption}</span>
        </div>
      </div>

      {/* Bottom Footer */}
      <p className="relative z-10 text-[11px] text-cyan-100/50 tracking-wide">
        THERMOEDGEVISION · Occupancy based Intelligent Air Condition management workspace
      </p>
    </div>
  );
}
