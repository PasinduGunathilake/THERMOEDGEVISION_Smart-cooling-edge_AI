import { cn } from "@/lib/utils";

const HALFTONE_DOTS = (() => {
  const dots: {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    rot: number;
    opacity: number;
  }[] = [];
  const cols = 22;
  const rows = 22;
  for (let r = 0; r < rows; r++) {
    const v = r / (rows - 1);
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1);
      const wave =
        Math.sin(u * Math.PI * 1 + v * 1.5) * 32 +
        Math.cos(u * Math.PI * 2 - v * 1.8) * 18;
      const baseTop = 28 + u * 165 + wave * (1 - v * 0.35);
      const cy = baseTop + v * (385 - baseTop);
      if (cy > 378 || cy < 6) continue;

      const cx = u * 224 + Math.sin(v * 2.2 + u * 1.5) * 4;
      const depth = Math.pow(v, 0.8) * (1 - u * 0.42);
      const rx = Number((0.7 + depth * 4.3).toFixed(1));
      const ry = Number((rx * (0.62 + 0.38 * (1 - v * 0.4))).toFixed(1));
      const rot = Number((-18 + u * 28).toFixed(1));
      const opacity = Number(Math.min(0.45, 0.08 + depth * 0.38).toFixed(2));

      dots.push({
        cx: Number(cx.toFixed(1)),
        cy: Number(cy.toFixed(1)),
        rx,
        ry,
        rot,
        opacity,
      });
    }
  }
  return dots;
})();

interface HalftoneWaveProps {
  className?: string;
}

/** Decorative halftone wave pattern shared by the sidebar and login background. */
export function HalftoneWave({ className }: HalftoneWaveProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 224 380"
      preserveAspectRatio="xMidYMax slice"
      className={cn("pointer-events-none select-none", className)}
    >
      {HALFTONE_DOTS.map((dot, idx) => (
        <ellipse
          key={idx}
          cx={dot.cx}
          cy={dot.cy}
          rx={dot.rx}
          ry={dot.ry}
          transform={`rotate(${dot.rot} ${dot.cx} ${dot.cy})`}
          fill="currentColor"
          fillOpacity={dot.opacity}
        />
      ))}
    </svg>
  );
}
