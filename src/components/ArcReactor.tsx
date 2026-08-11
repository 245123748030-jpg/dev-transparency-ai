import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  type MotionValue,
} from "framer-motion";
import * as THREE from "three";
import { Activity } from "lucide-react";
import { computeProjectInsights, startOfWeekUtc } from "@/lib/insights";
import type { Doc } from "@/convex/_generated/dataModel";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

/* ------------------------------------------------------------------ */
/* Exact color tokens from index.css, resolved at runtime              */
/* (oklch values can't be passed to three.js directly, so convert).    */
/* ------------------------------------------------------------------ */

function oklchToHex(value: string): string {
  const match = value.match(/oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (!match) return "#ffffff";
  const L = parseFloat(match[1]);
  const C = parseFloat(match[2]);
  const H = (parseFloat(match[3]) * Math.PI) / 180;

  // oklch -> oklab
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  // oklab -> linear sRGB
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  const toSrgb = (c: number) => {
    const clamped = Math.min(1, Math.max(0, c));
    return clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * clamped ** (1 / 2.4) - 0.055;
  };
  const channel = (c: number) =>
    Math.round(Math.min(255, Math.max(0, toSrgb(c) * 255)))
      .toString(16)
      .padStart(2, "0");
  const r =
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g =
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl =
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return `#${channel(r)}${channel(g)}${channel(bl)}`;
}

function readToken(name: string): string {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  if (raw.startsWith("oklch")) return oklchToHex(raw);
  return raw || "#ffffff";
}

/** Same thresholds as the dashboard / project pages: >=75 healthy, >=55 steady. */
function healthTokenFor(score: number): string {
  if (score >= 75) return "--primary";
  if (score >= 55) return "--chart-2";
  return "--chart-4";
}

/* ------------------------------------------------------------------ */
/* Representative 8-week activity, scored by the app's own engine.     */
/* The hero is public (no user data yet), so this is the product's     */
/* default healthy picture — computed, not hardcoded.                  */
/* ------------------------------------------------------------------ */

function representativeHealth() {
  const now = Date.now();
  const thisWeek = startOfWeekUtc(now);
  const counts = [10, 11, 9, 0, 10, 11, 7, 6];

  const commits: Doc<"commits">[] = [];
  counts.forEach((n, week) => {
    const ws = thisWeek - (counts.length - 1 - week) * WEEK_MS;
    for (let i = 0; i < n; i++) {
      commits.push({
        authoredAt: ws + (i % 5) * DAY_MS + (9 + (i % 8)) * 3_600_000,
        messageSubject: `commit ${week}-${i}`,
        additions: 10 + ((i * 7) % 40),
        deletions: 2 + ((i * 3) % 12),
      } as unknown as Doc<"commits">);
    }
  });
  commits[commits.length - 1].authoredAt = now - 2 * DAY_MS;

  const prs: Doc<"pullRequests">[] = [
    {
      state: "merged",
      createdAt: thisWeek - 7 * DAY_MS,
      mergedAt: thisWeek - 5 * DAY_MS,
      number: 41,
      title: "Representative merge",
      additions: 180,
      deletions: 60,
    },
    {
      state: "merged",
      createdAt: thisWeek - 2 * WEEK_MS - 3 * DAY_MS,
      mergedAt: thisWeek - 2 * WEEK_MS - DAY_MS,
      number: 38,
      title: "Earlier merge",
      additions: 220,
      deletions: 90,
    },
    {
      state: "open",
      createdAt: now - 3 * DAY_MS,
      number: 47,
      title: "Open review",
      additions: 90,
      deletions: 30,
    },
  ] as unknown as Doc<"pullRequests">[];

  const insights = computeProjectInsights({ commits, prs, now });
  return { score: insights.healthScore, label: insights.healthLabel };
}

const HEALTH = representativeHealth();

/* ------------------------------------------------------------------ */
/* Rings — one per layer, own speed, own tilt, own phase + arc gap     */
/* ------------------------------------------------------------------ */

// Inner ring fastest; speed ratios ~3.4:2:1 so the differential rotation stays
// clearly readable, and the outermost ring counter-rotates (negative speed)
// for a gyroscope-like depth cue.
const RINGS = [
  { radius: 1.42, tube: 0.02, arc: 5.6, tiltX: 0.26, tiltY: 0.12, phase: 0.4, speed: 1 },
  { radius: 1.82, tube: 0.014, arc: 4.9, tiltX: -0.2, tiltY: 0.2, phase: 2.1, speed: 0.58 },
  { radius: 2.22, tube: 0.01, arc: 5.9, tiltX: 0.1, tiltY: -0.26, phase: 4.0, speed: -0.34 },
];

/* ------------------------------------------------------------------ */
/* Particles — fixed orbit ring. Geometry is built once at module load  */
/* (not during render), so the component stays render-pure.            */
/* ------------------------------------------------------------------ */

function buildParticleGeometry(): THREE.BufferGeometry {
  const count = 140;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const radius = 2.55 + Math.random() * 1.15;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = Math.sin(angle) * radius;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return geometry;
}

const PARTICLE_GEOMETRY = buildParticleGeometry();

/* ------------------------------------------------------------------ */
/* The scene: everything animates in one useFrame, reading the intro   */
/* MotionValue (0 = idle, 1 = fully lit) driven by Framer Motion.      */
/* ------------------------------------------------------------------ */

function ReactorScene({
  glow,
  intro,
}: {
  glow: THREE.Color;
  intro: MotionValue<number>;
}) {
  const coreRef = useRef<THREE.Mesh>(null);
  const shellRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const particlesRef = useRef<THREE.Points>(null);
  const bloomRef = useRef<{ intensity: number } | null>(null);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const p = intro.get();
    const breathe = 0.5 + 0.5 * Math.sin(t * 2.1);

    RINGS.forEach((ring, i) => {
      const mesh = ringRefs.current[i];
      if (!mesh) return;
      // ~0.06 rad/s idle → ~1.0 rad/s at full spin: still a calm rest state,
      // but the top speed is up ~35% so the spin-up lands with real energy.
      mesh.rotation.z += delta * (0.06 + 0.95 * p) * ring.speed;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.4 + 2.1 * p + 0.35 * breathe;
    });

    if (coreRef.current) {
      const mat = coreRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.45 + 3.2 * p + 0.6 * breathe;
      coreRef.current.scale.setScalar(1 + 0.08 * breathe + 0.025 * p);
      coreRef.current.rotation.z += delta * 0.13 * (0.3 + p);
    }

    if (shellRef.current) {
      const mat = shellRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.08 + 0.24 * p;
      shellRef.current.rotation.y += delta * 0.08 * (0.3 + p);
      shellRef.current.rotation.x += delta * 0.05;
    }

    if (haloRef.current) {
      const mat = haloRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.15 + 0.45 * p + 0.15 * breathe;
    }

    if (particlesRef.current) {
      particlesRef.current.rotation.z += delta * (0.015 + 0.08 * p);
      const mat = particlesRef.current.material as THREE.PointsMaterial;
      mat.opacity = 0.25 + 0.55 * p;
    }

    if (bloomRef.current) {
      // 0.4 idle → 2.0 full: the bloom ramp tracks the intro motion, now
      // hot enough that the core visibly flares as it spins up.
      bloomRef.current.intensity = 0.4 + 1.6 * p;
    }
  });

  return (
    <>
      <ambientLight intensity={0.4} />
      <pointLight position={[0, 0, 4]} intensity={26} color={glow} decay={0} />
      <pointLight position={[0, 0, -4]} intensity={6} color={glow} decay={0} />

      {/* low-poly emissive core */}
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#080808"
          emissive={glow}
          emissiveIntensity={0.6}
          roughness={0.3}
          metalness={0.7}
        />
      </mesh>

      {/* soft additive halo around the core */}
      <mesh ref={haloRef}>
        <sphereGeometry args={[1.02, 24, 24]} />
        <meshBasicMaterial
          color={glow}
          transparent
          opacity={0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* containment wireframe */}
      <mesh ref={shellRef}>
        <icosahedronGeometry args={[1.32, 1]} />
        <meshBasicMaterial
          color={glow}
          wireframe
          transparent
          opacity={0.12}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* concentric rotating rings */}
      {RINGS.map((ring, i) => (
        <group key={i} rotation={[ring.tiltX, ring.tiltY, 0]}>
          <mesh
            ref={(el) => {
              ringRefs.current[i] = el;
            }}
            rotation={[0, 0, ring.phase]}
          >
            <torusGeometry args={[ring.radius, ring.tube, 12, 160, ring.arc]} />
            <meshStandardMaterial
              color="#000000"
              emissive={glow}
              emissiveIntensity={0.5}
              transparent
              opacity={0.9}
            />
          </mesh>
        </group>
      ))}

      {/* sparse orbiting particles */}
      <points ref={particlesRef} geometry={PARTICLE_GEOMETRY}>
        <pointsMaterial
          color={glow}
          size={0.035}
          transparent
          opacity={0.45}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      <EffectComposer multisampling={0}>
        <Bloom
          ref={(el: { intensity: number } | null) => {
            bloomRef.current = el;
          }}
          mipmapBlur
          intensity={0.9}
          luminanceThreshold={0.12}
          luminanceSmoothing={0.65}
          radius={1.15}
        />
      </EffectComposer>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Public component — panel chrome + canvas + HTML score overlay       */
/* ------------------------------------------------------------------ */

export default function ArcReactor() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-15% 0px" });
  const intro = useMotionValue(0);
  const prefersReduced = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const [palette] = useState(() => ({
    glow: readToken(healthTokenFor(HEALTH.score)),
    glowColor: new THREE.Color(readToken(healthTokenFor(HEALTH.score))),
    score: HEALTH.score,
    label: HEALTH.label,
  }));

  useEffect(() => {
    if (prefersReduced) {
      intro.set(1);
      return;
    }
    if (!inView) return;
    const controls = animate(intro, 1, { duration: 0.9, ease: "easeOut" });
    return () => controls.stop();
  }, [inView, intro, prefersReduced]);

  return (
    <div
      ref={ref}
      className="border-2 border-foreground bg-[#0c0e0d] shadow-hard-lg"
    >
      {/* Panel header */}
      <div className="flex items-center justify-between border-b-2 border-foreground/15 bg-muted/60 px-4 py-2">
        <span className="inline-flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
          <Activity className="size-3.5 text-primary" />
          health core · live model output
        </span>
        <span className="flex gap-1.5">
          <span className="size-2.5 border border-foreground/30 bg-primary" />
          <span className="size-2.5 border border-foreground/30 bg-chart-2" />
          <span className="size-2.5 border border-foreground/30 bg-chart-4" />
        </span>
      </div>

      {/* Canvas + score overlay */}
      <div className="relative aspect-square">
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, 0, 5.6], fov: 42 }}
          gl={{ alpha: true, antialias: false, powerPreference: "high-performance" }}
          style={{ background: "transparent" }}
        >
          <ReactorScene glow={palette.glowColor} intro={intro} />
        </Canvas>

        <motion.div
          initial={{ opacity: 0.4 }}
          animate={{ opacity: inView ? 1 : 0.4 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 grid place-items-center"
        >
          <div className="flex flex-col items-center text-center">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.3em] text-muted-foreground">
              health
            </p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span
                className="font-mono text-6xl font-bold leading-none tabular-nums sm:text-7xl"
                style={{ color: palette.glow }}
              >
                {palette.score}
              </span>
              <span className="font-mono text-sm text-muted-foreground">
                /100
              </span>
            </div>
            <p
              className="mt-2 font-mono text-[10px] font-medium uppercase tracking-[0.25em]"
              style={{ color: palette.glow }}
            >
              {palette.label}
            </p>
          </div>
        </motion.div>
      </div>

      {/* Panel footer */}
      <div className="flex items-center justify-between border-t-2 border-foreground/15 bg-muted/60 px-4 py-2.5 font-mono text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="size-1.5" style={{ background: palette.glow }} />
          model output · 8-week window
        </span>
        <span>
          {palette.score}/100 · {palette.label.toLowerCase()}
        </span>
      </div>
    </div>
  );
}
