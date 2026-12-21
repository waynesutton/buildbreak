import { useEffect, useMemo, useRef, useState } from "react";
import { Laptop, Pause, Play, Tag } from "lucide-react";
import type { LiveNode } from "../lib/convexApi";
import { Button } from "./AdminUi";

// Simplified world continent polygons [lon, lat] for crisp zero-dependency dotted sphere rendering.
const CONTINENTS: Array<Array<[number, number]>> = [
  [[-168,66],[-140,70],[-125,70],[-95,72],[-80,63],[-60,52],[-55,47],[-67,45],[-75,35],[-81,25],[-83,30],[-97,26],[-90,21],[-84,10],[-78,8],[-85,11],[-95,16],[-105,20],[-112,31],[-118,33],[-124,42],[-125,49],[-135,57],[-152,60],[-165,61]],
  [[-52,60],[-42,60],[-35,68],[-20,76],[-24,82],[-50,82],[-65,77],[-55,68]],
  [[-78,9],[-70,12],[-60,8],[-50,1],[-35,-6],[-38,-14],[-42,-23],[-53,-34],[-65,-42],[-68,-54],[-74,-52],[-73,-40],[-71,-18],[-81,-5]],
  [[-9,37],[-9,43],[-2,44],[-4,48],[2,51],[8,54],[10,58],[5,61],[12,66],[25,71],[32,69],[40,66],[42,56],[38,47],[28,41],[22,37],[16,40],[12,44],[5,43],[-5,36]],
  [[-6,50],[2,51],[0,55],[-3,58],[-6,57],[-8,54],[-9,52]],
  [[-17,15],[-12,28],[-6,36],[10,37],[15,32],[25,31],[33,31],[43,12],[51,11],[41,-2],[40,-15],[35,-25],[28,-33],[18,-34],[14,-22],[12,-6],[9,4],[-8,5],[-16,12]],
  [[27,41],[40,42],[45,48],[60,56],[72,70],[105,76],[140,73],[170,66],[162,56],[142,52],[135,44],[128,35],[122,31],[120,23],[110,20],[105,10],[100,14],[95,17],[88,22],[80,8],[72,21],[66,25],[56,26],[48,30],[44,13],[36,28],[35,36]],
  [[130,31],[136,34],[141,38],[145,44],[140,42],[135,36],[130,33]],
  [[95,5],[105,-6],[115,-8],[125,-8],[130,-3],[118,2],[104,1]],
  [[114,-22],[122,-17],[131,-12],[137,-15],[143,-11],[146,-19],[153,-28],[150,-37],[141,-38],[135,-34],[125,-34],[115,-34],[113,-26]],
  [[167,-46],[172,-43],[178,-37],[174,-35],[171,-41],[166,-45]],
];

function pointInPoly(lon: number, lat: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function isLand(lon: number, lat: number): boolean {
  for (let i = 0; i < CONTINENTS.length; i++) {
    if (pointInPoly(lon, lat, CONTINENTS[i])) return true;
  }
  return false;
}

interface SphereDot {
  lat: number;
  lon: number;
  land: boolean;
}

function buildFibonacciSphere(count: number): Array<SphereDot> {
  const dots: Array<SphereDot> = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const theta = golden * i;
    const lat = Math.asin(y);
    const lon = (((theta % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    dots.push({
      lat,
      lon,
      land: isLand((lon * 180) / Math.PI, (lat * 180) / Math.PI),
    });
  }
  return dots;
}

const SPHERE_DOTS = buildFibonacciSphere(2600);
const HUB_LAT = (37.5 * Math.PI) / 180;
const HUB_LON = (-122.5 * Math.PI) / 180;

interface ProjectedMarker {
  key: string;
  node: LiveNode;
  count: number;
  x: number;
  y: number;
  z: number;
}

interface CobeGlobeProps {
  nodes: Array<LiveNode>;
}

export function CobeGlobe({ nodes }: CobeGlobeProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodesRef = useRef<Array<LiveNode>>(nodes);
  nodesRef.current = nodes;

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  const [spinning, setSpinning] = useState(!prefersReducedMotion);
  const [showLabels, setShowLabels] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<{
    node: LiveNode;
    count: number;
    x: number;
    y: number;
  } | null>(null);
  const [projectedMarkers, setProjectedMarkers] = useState<Array<ProjectedMarker>>([]);

  const stateRef = useRef({
    rotLon: 1.05,
    rotLat: 0.28,
    dragging: false,
    lastX: 0,
    lastY: 0,
    spinning: !prefersReducedMotion,
    lastMarkerKey: "",
  });

  useEffect(() => {
    stateRef.current.spinning = spinning;
  }, [spinning]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const vp = viewportRef.current;
    if (!canvas || !vp) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let frameTick = 0;
    // The canvas can't use CSS variables, so read them again when the theme changes.
    const shell = vp.closest<HTMLElement>(".adm");
    let theme: string | undefined;
    let colors = { sphere: "", edge: "", land: "", arc: "" };
    function readColors() {
      if (!vp || (theme !== undefined && theme === shell?.dataset.theme)) return;
      theme = shell?.dataset.theme ?? "";
      const css = getComputedStyle(vp);
      const token = (name: string) => css.getPropertyValue(name).trim();
      colors = {
        sphere: token("--sunken"),
        edge: token("--line-strong"),
        land: token("--chart-1"),
        arc: token("--chart-2"),
      };
    }

    function project(lat: number, lon: number, cx: number, cy: number, R: number) {
      const { rotLon, rotLat } = stateRef.current;
      const cLat = Math.cos(lat);
      const sLat = Math.sin(lat);
      const dLon = lon + rotLon;
      const x0 = cLat * Math.sin(dLon);
      const y0 = sLat;
      const z0 = cLat * Math.cos(dLon);
      const cT = Math.cos(rotLat);
      const sT = Math.sin(rotLat);
      return {
        x: cx + x0 * R,
        y: cy - (y0 * cT - z0 * sT) * R,
        z: y0 * sT + z0 * cT,
      };
    }

    function drawFrame() {
      if (!canvas || !vp || !ctx) return;
      readColors();
      const dpr = window.devicePixelRatio || 1;
      const w = vp.clientWidth;
      const h = vp.clientHeight;
      if (w > 0 && h > 0) {
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const cx = w / 2;
        const cy = h / 2;
        const R = Math.min(w, h) * 0.46;

        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fillStyle = colors.sphere;
        ctx.fill();
        ctx.strokeStyle = colors.edge;
        ctx.lineWidth = 1;
        ctx.stroke();

        for (let i = 0; i < SPHERE_DOTS.length; i++) {
          const d = SPHERE_DOTS[i];
          const p = project(d.lat, d.lon, cx, cy, R);
          if (p.z < -0.02) continue;
          if (d.land) {
            ctx.globalAlpha = p.z > 0.55 ? 1 : p.z > 0.2 ? 0.6 : 0.35;
            ctx.fillStyle = colors.land;
            ctx.fillRect(p.x - 1.3, p.y - 1.3, 2.6, 2.6);
          } else if (p.z > 0.15) {
            ctx.globalAlpha = 0.7;
            ctx.fillStyle = colors.edge;
            ctx.fillRect(p.x - 0.7, p.y - 0.7, 1.4, 1.4);
          }
        }

        ctx.globalAlpha = 1;

        // Cluster live sessions sharing the same coarse city coordinate so markers never stack on top of each other.
        const clustered = new Map<string, { node: LiveNode; count: number }>();
        const currentNodes = nodesRef.current;
        for (let i = 0; i < currentNodes.length; i++) {
          const n = currentNodes[i];
          const cKey = `${n.lat.toFixed(1)},${n.lon.toFixed(1)}`;
          const existing = clustered.get(cKey);
          if (existing) {
            existing.count += 1;
          } else {
            clustered.set(cKey, { node: n, count: 1 });
          }
        }

        // Draw thin connector arcs from visible clustered nodes to the Convex hub.
        const hub = project(HUB_LAT, HUB_LON, cx, cy, R);
        const visible: Array<ProjectedMarker> = [];

        for (const [cKey, entry] of clustered.entries()) {
          const n = entry.node;
          const p = project((n.lat * Math.PI) / 180, (n.lon * Math.PI) / 180, cx, cy, R);
          if (p.z > 0.08) {
            if (hub.z > 0.08 && Math.hypot(hub.x - p.x, hub.y - p.y) > 22) {
              ctx.beginPath();
              ctx.moveTo(hub.x, hub.y);
              const mx = (hub.x + p.x) / 2;
              const my = (hub.y + p.y) / 2 - 22;
              ctx.quadraticCurveTo(mx, my, p.x, p.y);
              ctx.globalAlpha = 0.6;
              ctx.strokeStyle = colors.arc;
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.globalAlpha = 1;
            }
            visible.push({ key: cKey, node: n, count: entry.count, x: p.x, y: p.y, z: p.z });
          }
        }

        // Only update React marker positions when rotation, viewport, or live nodes actually changed.
        frameTick++;
        const markerKey = `${Math.round(stateRef.current.rotLon * 120)}:${Math.round(stateRef.current.rotLat * 120)}:${w}x${h}:${visible.map((m) => `${m.key}:${m.count}:${m.node.path}`).join(",")}`;
        if (
          markerKey !== stateRef.current.lastMarkerKey &&
          (frameTick % 2 === 0 || stateRef.current.dragging || !stateRef.current.spinning)
        ) {
          stateRef.current.lastMarkerKey = markerKey;
          setProjectedMarkers(visible);
        }
      }

      if (stateRef.current.spinning && !stateRef.current.dragging) {
        stateRef.current.rotLon += 0.0028;
      }
      rafId = window.requestAnimationFrame(drawFrame);
    }

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    function handleMove(e: PointerEvent) {
      if (!stateRef.current.dragging) return;
      const dx = e.clientX - stateRef.current.lastX;
      const dy = e.clientY - stateRef.current.lastY;
      stateRef.current.rotLon += dx * 0.006;
      stateRef.current.rotLat = Math.max(
        -0.85,
        Math.min(0.85, stateRef.current.rotLat + dy * 0.005),
      );
      stateRef.current.lastX = e.clientX;
      stateRef.current.lastY = e.clientY;
    }
    function handleUp() {
      stateRef.current.dragging = false;
    }
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, []);

  return (
    <div className="adm-globe">
      <div
        ref={viewportRef}
        className="adm-globe-view"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          stateRef.current.dragging = true;
          stateRef.current.lastX = e.clientX;
          stateRef.current.lastY = e.clientY;
        }}
      >
        <canvas ref={canvasRef} role="img" aria-label="Globe with a marker for each place that has a visitor now" />
        {projectedMarkers.map(({ key, node, count, x, y, z }) => (
          <button
            key={key}
            type="button"
            className="adm-globe-pin"
            style={{ left: x, top: y, opacity: z > 0.32 ? 1 : 0.72 }}
            aria-label={`${node.city}, ${node.country}: ${count} online, on ${node.path}`}
            onMouseEnter={() => setHoveredNode({ node, count, x, y })}
            onMouseLeave={() => setHoveredNode(null)}
            onFocus={() => setHoveredNode({ node, count, x, y })}
            onBlur={() => setHoveredNode(null)}
          >
            <Laptop aria-hidden="true" />
            {showLabels ? <span>{node.country}{count > 1 ? ` ${count}` : ""}</span> : null}
          </button>
        ))}
        {hoveredNode ? (
          <div
            className="adm-tip"
            style={{
              left: Math.max(0, Math.min((viewportRef.current?.clientWidth ?? 300) - 180, hoveredNode.x + 14)),
              top: Math.max(0, hoveredNode.y - 54),
            }}
          >
            <strong>{hoveredNode.node.city}, {hoveredNode.node.country}</strong>
            <span>{hoveredNode.count > 1 ? `${hoveredNode.count} online` : hoveredNode.node.path}</span>
          </div>
        ) : null}
      </div>
      <div className="adm-row">
        <Button variant="quiet" icon={spinning ? Pause : Play} onClick={() => setSpinning((on) => !on)}>
          {spinning ? "Pause" : "Spin"}
        </Button>
        <Button variant="quiet" icon={Tag} aria-pressed={showLabels} onClick={() => setShowLabels((on) => !on)}>
          {showLabels ? "Hide labels" : "Show labels"}
        </Button>
      </div>
    </div>
  );
}
