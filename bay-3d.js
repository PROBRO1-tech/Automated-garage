/* AutoSense AI — Interactive Zero-Dependency 3D Sensor Garage Renderer (Canvas2D Projection) */
(function () {
  "use strict";

  function hexToRgb(hex) {
    const clean = (hex || "#2b4b72").replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function shadeHex(hex, factor) {
    const [r, g, b] = hexToRgb(hex);
    const cr = Math.max(0, Math.min(255, Math.round(r * factor)));
    const cg = Math.max(0, Math.min(255, Math.round(g * factor)));
    const cb = Math.max(0, Math.min(255, Math.round(b * factor)));
    return `rgb(${cr},${cg},${cb})`;
  }

  function vSub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
  function vCross(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x
    };
  }
  function vNorm(a) {
    const l = Math.hypot(a.x, a.y, a.z) || 1;
    return { x: a.x / l, y: a.y / l, z: a.z / l };
  }
  function vDot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }

  // Dimensions in meters for every body class
  const BODY_SPECS = {
    hatchback: { L: 4.15, W: 1.80, baseH: 0.56, cabH: 0.58, cabX0: -1.78, cabX1: 0.72, clearY: 0.24 },
    sedan:     { L: 4.78, W: 1.88, baseH: 0.52, cabH: 0.52, cabX0: -1.35, cabX1: 0.90, clearY: 0.22 },
    suv:       { L: 4.90, W: 1.98, baseH: 0.68, cabH: 0.68, cabX0: -2.05, cabX1: 0.85, clearY: 0.30 },
    coupe:     { L: 4.62, W: 1.92, baseH: 0.48, cabH: 0.44, cabX0: -1.32, cabX1: 0.75, clearY: 0.19 },
    supercar:  { L: 4.68, W: 2.04, baseH: 0.40, cabH: 0.36, cabX0: -1.05, cabX1: 0.88, clearY: 0.15, wing: true },
    roadster:  { L: 4.35, W: 1.90, baseH: 0.48, cabH: 0.28, cabX0: -0.95, cabX1: 0.75, clearY: 0.19, open: true },
    wagon:     { L: 4.88, W: 1.88, baseH: 0.54, cabH: 0.56, cabX0: -2.18, cabX1: 0.85, clearY: 0.22 },
    pickup:    { L: 5.45, W: 2.02, baseH: 0.72, cabH: 0.68, cabX0: -0.35, cabX1: 1.15, clearY: 0.34, bed: true },
    minivan:   { L: 5.15, W: 1.98, baseH: 0.66, cabH: 0.76, cabX0: -2.28, cabX1: 1.28, clearY: 0.24 },
    van:       { L: 5.55, W: 2.05, baseH: 0.76, cabH: 1.18, cabX0: -2.55, cabX1: 1.55, clearY: 0.26 }
  };

  class Bay3DRenderer {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.callbacks = callbacks || {};
      this.width = 800;
      this.height = 480;
      this.dpr = 1;

      this.yaw = -0.62;
      this.pitch = 0.44;
      this.dist = 8.4;
      this.autoRotate = false;
      this.target = { x: 0, y: 0.65, z: 0 };

      this.isDragging = false;
      this.didDrag = false;
      this.dragStart = { x: 0, y: 0, yaw: 0, pitch: 0 };
      this.hitTargets = [];
      this.hoverTarget = null;
      this.armTip = {};
      window.GarageData.ROBOT_STATIONS.forEach(s => {
        this.armTip[s.id] = { x: s.base3d.x, y: 1.15, z: s.base3d.z * 0.85 };
      });
      this.lastTime = 0;

      this._bindEvents();
    }

    setPreset(name) {
      this.autoRotate = false;
      if (name === "orbit") { this.yaw = -0.62; this.pitch = 0.44; this.dist = 8.4; }
      else if (name === "front") { this.yaw = -0.35; this.pitch = 0.24; this.dist = 7.4; }
      else if (name === "side") { this.yaw = 0.0; this.pitch = 0.16; this.dist = 8.2; }
      else if (name === "top") { this.yaw = -0.001; this.pitch = 1.38; this.dist = 9.0; }
      else if (name === "spin") { this.autoRotate = true; }
    }

    _bindEvents() {
      this.canvas.addEventListener("mousedown", e => {
        if (!this.active) return;
        this.isDragging = true;
        this.didDrag = false;
        this.dragStart = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch };
        this.autoRotate = false;
      });
      window.addEventListener("mouseup", () => { this.isDragging = false; });

      this.canvas.addEventListener("mousemove", e => {
        if (!this.active) return;
        const rect = this.canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        if (this.isDragging) {
          const dx = e.clientX - this.dragStart.x;
          const dy = e.clientY - this.dragStart.y;
          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) this.didDrag = true;
          this.yaw = this.dragStart.yaw + dx * 0.008;
          this.pitch = Math.max(0.10, Math.min(1.42, this.dragStart.pitch + dy * 0.007));
          return;
        }

        let found = null;
        for (let i = this.hitTargets.length - 1; i >= 0; i--) {
          const t = this.hitTargets[i];
          const dx = mx - t.x, dy = my - t.y;
          if (dx * dx + dy * dy <= t.r * t.r) { found = t; break; }
        }
        this.hoverTarget = found;
        this.canvas.style.cursor = found ? "pointer" : "grab";
        if (this.callbacks.onHover) this.callbacks.onHover(found, mx, my);
      });

      this.canvas.addEventListener("click", () => {
        if (!this.active || this.didDrag) return;
        if (this.hoverTarget && this.callbacks.onSelect) {
          this.callbacks.onSelect(this.hoverTarget);
        }
      });

      this.canvas.addEventListener("wheel", e => {
        if (!this.active) return;
        e.preventDefault();
        this.dist = Math.max(4.6, Math.min(14.5, this.dist + (e.deltaY > 0 ? 0.55 : -0.55)));
      }, { passive: false });
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(260, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (this.width !== w || this.height !== h || this.dpr !== dpr) {
        this.width = w;
        this.height = h;
        this.dpr = dpr;
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _makeCamera() {
      const cy = Math.cos(this.pitch) * this.dist;
      const camPos = {
        x: this.target.x + Math.sin(this.yaw) * cy,
        y: this.target.y + Math.sin(this.pitch) * this.dist,
        z: this.target.z + Math.cos(this.yaw) * cy
      };
      const forward = vNorm(vSub(this.target, camPos));
      const worldUp = { x: 0, y: 1, z: 0 };
      const right = vNorm(vCross(forward, worldUp));
      const up = vCross(right, forward);
      const fov = Math.min(this.width, this.height) * 0.92;

      return {
        camPos,
        project: (p) => {
          const rel = vSub(p, camPos);
          const cz = vDot(rel, forward);
          if (cz < 0.2) return null;
          const cx = vDot(rel, right);
          const cy2 = vDot(rel, up);
          return {
            x: this.width * 0.5 + (cx / cz) * fov,
            y: this.height * 0.52 - (cy2 / cz) * fov,
            depth: cz
          };
        }
      };
    }

    _pushBox(faces, cx, y0, cz, lx, ly, lz, color, opts) {
      const hx = lx / 2, hz = lz / 2;
      const y1 = y0 + ly;
      const v = [
        { x: cx - hx, y: y0, z: cz - hz },
        { x: cx + hx, y: y0, z: cz - hz },
        { x: cx + hx, y: y0, z: cz + hz },
        { x: cx - hx, y: y0, z: cz + hz },
        { x: cx - hx, y: y1, z: cz - hz },
        { x: cx + hx, y: y1, z: cz - hz },
        { x: cx + hx, y: y1, z: cz + hz },
        { x: cx - hx, y: y1, z: cz + hz }
      ];
      const quads = [
        [4, 5, 6, 7, 1.15], // top
        [0, 3, 2, 1, 0.55], // bottom
        [1, 2, 6, 5, 0.96], // front (+x)
        [3, 0, 4, 7, 0.72], // rear (-x)
        [2, 3, 7, 6, 0.88], // right (+z)
        [0, 1, 5, 4, 0.78]  // left (-z)
      ];
      const o = opts || {};
      quads.forEach(([a, b, c, d, lit]) => {
        faces.push({
          pts: [v[a], v[b], v[c], v[d]],
          fill: o.fillOverride || shadeHex(color, lit),
          stroke: o.stroke || "rgba(255,255,255,0.14)",
          alpha: o.alpha !== undefined ? o.alpha : 1,
          wireOnly: Boolean(o.wireOnly)
        });
      });
    }

    render(state, nowMs) {
      this.active = true;
      this.resize();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - (this.lastTime || nowMs)) / 1000));
      this.lastTime = nowMs;
      const t = nowMs / 1000;
      if (this.autoRotate && !this.isDragging && !state.paused) {
        this.yaw += dt * 0.36;
      }

      const ctx = this.ctx;
      const cam = this._makeCamera();
      this.hitTargets = [];

      // Background studio gradient
      const bg = ctx.createRadialGradient(this.width * 0.5, this.height * 0.35, 30, this.width * 0.5, this.height * 0.5, this.width * 0.72);
      bg.addColorStop(0, "#101c31");
      bg.addColorStop(1, "#050911");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, this.width, this.height);

      // 3D Garage Bay Floor & Grid
      this._drawFloor3D(ctx, cam, state);

      // Collect all 3D faces for painter's-algorithm depth sorting
      const faces = [];
      const v = state.vehicle;
      const spec = BODY_SPECS[v.body] || BODY_SPECS.sedan;
      const offX = (state.carOffsetX || 0) * 6.0;
      const isXray = state.viewMode === "xray";
      const isLidar = state.viewMode === "lidar";
      const isThermal = state.viewMode === "thermal";

      // Bay structural pillars / gantry rails (background geometry)
      this._pushBox(faces, 0, 0, -2.05, 6.2, 0.08, 0.08, "#334155", { alpha: 0.9 });
      this._pushBox(faces, 0, 0, 2.05, 6.2, 0.08, 0.08, "#334155", { alpha: 0.9 });
      [[-3.0, -2.05], [3.0, -2.05], [-3.0, 2.05], [3.0, 2.05]].forEach(([px, pz]) => {
        this._pushBox(faces, px, 0, pz, 0.12, 2.55, 0.12, "#1e293b", { stroke: "rgba(56,189,248,0.28)" });
      });
      // Overhead horizontal gantry rails
      this._pushBox(faces, 0, 2.48, -2.05, 6.2, 0.10, 0.10, "#243449", { stroke: "rgba(34,211,238,0.4)" });
      this._pushBox(faces, 0, 2.48, 2.05, 6.2, 0.10, 0.10, "#243449", { stroke: "rgba(34,211,238,0.4)" });

      // Car internals (shown brightly in X-Ray mode, subtly during scan/resolve)
      if (isXray || state.phase === "SCANNING" || state.phase === "RESOLVING" || state.phase === "VERIFYING") {
        const ia = isXray ? 0.92 : 0.4;
        if (v.type === "ev" || v.type === "hybrid") {
          const packLen = v.type === "hybrid" ? spec.L * 0.34 : spec.L * 0.48;
          this._pushBox(faces, offX - 0.15, spec.clearY + 0.06, 0, packLen, 0.18, spec.W * 0.56, "#6366f1", {
            alpha: ia, stroke: "#a5b4fc"
          });
        }
        if (v.type === "ev") {
          this._pushBox(faces, offX + spec.L * 0.28, spec.clearY + 0.08, 0, 0.55, 0.30, 0.65, "#818cf8", { alpha: ia });
          this._pushBox(faces, offX - spec.L * 0.30, spec.clearY + 0.08, 0, 0.55, 0.30, 0.65, "#818cf8", { alpha: ia });
        } else {
          this._pushBox(faces, offX + spec.L * 0.28, spec.clearY + 0.12, 0, 0.85, 0.38, 0.72, "#f59e0b", { alpha: ia });
        }
      }

      // 4 Wheels
      const wx = spec.L * 0.31;
      const wz = spec.W * 0.48;
      const wh = spec.clearY + 0.14;
      [[-wx, -wz], [wx, -wz], [-wx, wz], [wx, wz]].forEach(([dx, dz]) => {
        this._pushBox(faces, offX + dx, 0, dz, 0.64, wh * 1.15, 0.26, "#111827", { stroke: "rgba(148,163,184,0.4)" });
        // Alloy rim face
        this._pushBox(faces, offX + dx, 0.08, dz + (dz < 0 ? -0.02 : 0.02), 0.38, wh * 0.82, 0.26, "#64748b", { stroke: "rgba(226,232,240,0.5)" });
      });

      // Vehicle Body Shell
      const bodyColor = isThermal ? "#1d4ed8" : isLidar ? "#062336" : (v.color || "#2b4b72");
      const bodyAlpha = isXray ? 0.24 : isLidar ? 0.28 : 0.96;
      const bodyStroke = isLidar ? "#22d3ee" : isXray ? "rgba(56,189,248,0.75)" : "rgba(255,255,255,0.18)";

      // Lower chassis
      this._pushBox(faces, offX, spec.clearY, 0, spec.L, spec.baseH, spec.W, bodyColor, {
        alpha: bodyAlpha, stroke: bodyStroke, wireOnly: isLidar
      });

      // Cabin / Greenhouse (tailored to body type)
      const cabLen = spec.cabX1 - spec.cabX0;
      const cabCx = offX + (spec.cabX0 + spec.cabX1) / 2;
      if (spec.open) {
        // Roadster windshield + roll hoops (open top)
        this._pushBox(faces, offX + spec.cabX1 - 0.12, spec.clearY + spec.baseH, 0, 0.26, spec.cabH, spec.W * 0.84, "#38bdf8", {
          alpha: 0.55, stroke: "#bae6fd"
        });
        this._pushBox(faces, offX - 0.45, spec.clearY + spec.baseH, -0.35, 0.18, 0.22, 0.22, "#475569");
        this._pushBox(faces, offX - 0.45, spec.clearY + spec.baseH, 0.35, 0.18, 0.22, 0.22, "#475569");
      } else {
        this._pushBox(faces, cabCx, spec.clearY + spec.baseH, 0, cabLen, spec.cabH, spec.W * 0.86, isThermal ? "#2563eb" : "#16243a", {
          alpha: isXray ? 0.18 : isLidar ? 0.22 : 0.92,
          stroke: isLidar ? "#22d3ee" : "rgba(186,230,253,0.4)",
          wireOnly: isLidar
        });
      }

      // Pickup open bed side rails
      if (spec.bed) {
        this._pushBox(faces, offX - spec.L * 0.26, spec.clearY + spec.baseH, -spec.W * 0.44, spec.L * 0.42, 0.16, 0.12, bodyColor, { alpha: bodyAlpha });
        this._pushBox(faces, offX - spec.L * 0.26, spec.clearY + spec.baseH, spec.W * 0.44, spec.L * 0.42, 0.16, 0.12, bodyColor, { alpha: bodyAlpha });
      }

      // Supercar rear wing
      if (spec.wing) {
        this._pushBox(faces, offX - spec.L * 0.45, spec.clearY + spec.baseH + 0.18, 0, 0.28, 0.05, spec.W * 0.96, "#0f172a", { stroke: "#fb7185" });
        this._pushBox(faces, offX - spec.L * 0.45, spec.clearY + spec.baseH, -0.45, 0.12, 0.18, 0.06, "#0f172a");
        this._pushBox(faces, offX - spec.L * 0.45, spec.clearY + spec.baseH, 0.45, 0.12, 0.18, 0.06, "#0f172a");
      }

      // Headlights (+x front) & Taillights (-x rear)
      this._pushBox(faces, offX + spec.L / 2 + 0.01, spec.clearY + spec.baseH * 0.56, -spec.W * 0.34, 0.05, 0.10, 0.34, "#7dd3fc", { fillOverride: "#7dd3fc", stroke: "#e0f2fe" });
      this._pushBox(faces, offX + spec.L / 2 + 0.01, spec.clearY + spec.baseH * 0.56, spec.W * 0.34, 0.05, 0.10, 0.34, "#7dd3fc", { fillOverride: "#7dd3fc", stroke: "#e0f2fe" });
      this._pushBox(faces, offX - spec.L / 2 - 0.01, spec.clearY + spec.baseH * 0.58, -spec.W * 0.34, 0.05, 0.10, 0.40, "#fb7185", { fillOverride: "#f43f5e", stroke: "#fda4af" });
      this._pushBox(faces, offX - spec.L / 2 - 0.01, spec.clearY + spec.baseH * 0.58, spec.W * 0.34, 0.05, 0.10, 0.40, "#fb7185", { fillOverride: "#f43f5e", stroke: "#fda4af" });

      // Sort faces back-to-front by average depth
      const projected = [];
      faces.forEach(f => {
        const pts2 = f.pts.map(cam.project);
        if (pts2.some(p => !p)) return;
        const avgD = pts2.reduce((s, p) => s + p.depth, 0) / pts2.length;
        projected.push({ pts2, avgD, f });
      });
      projected.sort((a, b) => b.avgD - a.avgD);

      projected.forEach(({ pts2, f }) => {
        ctx.save();
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.moveTo(pts2[0].x, pts2[0].y);
        for (let i = 1; i < pts2.length; i++) ctx.lineTo(pts2[i].x, pts2[i].y);
        ctx.closePath();
        if (!f.wireOnly) {
          ctx.fillStyle = f.fill;
          ctx.fill();
        }
        ctx.strokeStyle = f.stroke;
        ctx.lineWidth = f.wireOnly ? 1.2 : 0.9;
        ctx.stroke();
        ctx.restore();
      });

      // Thermal IR glowing 3D hotspot blobs
      if (isThermal) {
        state.faults.forEach(f => {
          if (f.status === "resolved") return;
          const hp = this._hotspotTo3D(f, spec, offX);
          const p = cam.project(hp);
          if (!p) return;
          const rad = (f.severity === "critical" ? 360 : 260) / p.depth;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, rad);
          g.addColorStop(0, "rgba(255, 245, 200, 0.9)");
          g.addColorStop(0.4, "rgba(244, 63, 94, 0.7)");
          g.addColorStop(1, "rgba(245, 158, 11, 0)");
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        });
      }

      // Sliding 3D Overhead Gantry Scan Bridge + Laser Curtain
      if (state.phase === "SCANNING" || state.phase === "VERIFYING") {
        this._drawGantryBridge3D(ctx, cam, state);
      }

      // 3D Sensor Pods + telemetry lines
      this._drawSensors3D(ctx, cam, state, t, offX);

      // 3D Articulated Robotic Repair Arms
      this._drawRobotArms3D(ctx, cam, state, spec, offX, dt, t);

      // 3D Fault Hotspot Beacons
      this._drawFaults3D(ctx, cam, state, spec, offX, t);

      // HUD badge
      ctx.save();
      ctx.font = "700 10px ui-monospace, Consolas, monospace";
      ctx.fillStyle = "rgba(148,163,184,0.75)";
      ctx.textAlign = "left";
      ctx.fillText(`BAY-01 // 3D ${state.viewMode.toUpperCase()} // ${v.name.toUpperCase()} (${v.badge})`, 14, 20);
      ctx.fillStyle = "rgba(100,116,139,0.75)";
      ctx.fillText("Drag to orbit • Scroll to zoom", 14, 34);
      ctx.restore();
    }

    _hotspotTo3D(f, spec, offX) {
      return {
        x: offX + f.hotspot.x * (spec.L * 0.48),
        y: f.system === "Tires" || f.system === "Brakes" ? 0.38 : spec.clearY + spec.baseH * 0.72,
        z: f.hotspot.y * (spec.W * 0.48)
      };
    }

    _drawFloor3D(ctx, cam, state) {
      ctx.save();
      ctx.lineWidth = 1;
      for (let x = -4; x <= 4; x += 0.8) {
        const a = cam.project({ x, y: 0, z: -2.8 });
        const b = cam.project({ x, y: 0, z: 2.8 });
        if (!a || !b) continue;
        ctx.strokeStyle = Math.abs(x) < 0.05 ? "rgba(56,189,248,0.22)" : "rgba(148,163,184,0.12)";
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (let z = -2.8; z <= 2.81; z += 0.8) {
        const a = cam.project({ x: -4, y: 0, z });
        const b = cam.project({ x: 4, y: 0, z });
        if (!a || !b) continue;
        ctx.strokeStyle = Math.abs(z) < 0.05 ? "rgba(56,189,248,0.22)" : "rgba(148,163,184,0.12)";
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      // Yellow/red bay perimeter outline
      const c = [
        cam.project({ x: -3.2, y: 0.01, z: -2.2 }),
        cam.project({ x: 3.2, y: 0.01, z: -2.2 }),
        cam.project({ x: 3.2, y: 0.01, z: 2.2 }),
        cam.project({ x: -3.2, y: 0.01, z: 2.2 })
      ];
      if (c.every(Boolean)) {
        ctx.strokeStyle = state.estop ? "rgba(244,63,94,0.75)" : "rgba(245,158,11,0.5)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(c[0].x, c[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(c[i].x, c[i].y);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawGantryBridge3D(ctx, cam, state) {
      const gx = -2.8 + state.scanProgress * 5.6;
      const isVerify = state.phase === "VERIFYING";
      const col = isVerify ? "16,185,129" : "34,211,238";
      const p1 = cam.project({ x: gx, y: 2.48, z: -2.05 });
      const p2 = cam.project({ x: gx, y: 2.48, z: 2.05 });
      const b1 = cam.project({ x: gx, y: 0.02, z: -2.05 });
      const b2 = cam.project({ x: gx, y: 0.02, z: 2.05 });
      if (!p1 || !p2 || !b1 || !b2) return;

      ctx.save();
      ctx.fillStyle = `rgba(${col}, 0.22)`;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(b1.x, b1.y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(${col}, 0.95)`;
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
      ctx.restore();
    }

    _drawSensors3D(ctx, cam, state, t, offX) {
      const scanning = state.phase === "SCANNING" || state.phase === "VERIFYING";
      window.GarageData.SENSORS.forEach(s => {
        const sp = cam.project(s.pos3d);
        if (!sp) return;
        const st = state.sensorStatus[s.id] || "ready";
        let color = "#22d3ee";
        if (st === "nominal") color = "#10b981";
        else if (st === "warning") color = "#f59e0b";
        else if (st === "fault") color = "#f43f5e";

        // Beam line
        if (scanning || st === "fault" || st === "warning") {
          const cp = cam.project({ x: offX, y: 0.65, z: 0 });
          if (cp) {
            ctx.save();
            ctx.strokeStyle = st === "fault" ? "rgba(244,63,94,0.34)" : st === "warning" ? "rgba(245,158,11,0.3)" : "rgba(34,211,238,0.28)";
            ctx.setLineDash([4, 5]);
            ctx.lineDashOffset = -t * 32;
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(sp.x, sp.y); ctx.lineTo(cp.x, cp.y); ctx.stroke();
            ctx.restore();
          }
        }

        // Pedestal stem to floor
        const base = cam.project({ x: s.pos3d.x, y: 0, z: s.pos3d.z });
        if (base && s.pos3d.y < 1.9) {
          ctx.strokeStyle = "rgba(148,163,184,0.35)";
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(sp.x, sp.y); ctx.stroke();
        }

        ctx.save();
        ctx.fillStyle = "#0b111c";
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 3, 0, Math.PI * 2); ctx.fill();
        ctx.font = "600 9px system-ui, sans-serif";
        ctx.fillStyle = "#cbd5e1";
        ctx.textAlign = "center";
        ctx.fillText(s.short, sp.x, sp.y - 12);
        ctx.restore();

        this.hitTargets.push({ type: "sensor", id: s.id, x: sp.x, y: sp.y, r: 14, title: s.name, subtitle: `${s.type} • ${st.toUpperCase()}` });
      });
    }

    _drawRobotArms3D(ctx, cam, state, spec, offX, dt, t) {
      const activeFault = state.activeRepairFaultId ? state.faults.find(f => f.id === state.activeRepairFaultId) : null;
      window.GarageData.ROBOT_STATIONS.forEach(st => {
        const isActive = activeFault && activeFault.station === st.id && state.phase === "RESOLVING";
        const tgt = isActive
          ? this._hotspotTo3D(activeFault, spec, offX)
          : { x: st.base3d.x, y: 1.05, z: st.base3d.z * 0.85 };
        const cur = this.armTip[st.id];
        const k = state.estop ? 0 : Math.min(1, dt * 6);
        cur.x += (tgt.x - cur.x) * k;
        cur.y += (tgt.y - cur.y) * k;
        cur.z += (tgt.z - cur.z) * k;

        const shoulder = { x: st.base3d.x, y: 0.45, z: st.base3d.z };
        const elbow = { x: (shoulder.x + cur.x) * 0.5, y: Math.max(shoulder.y, cur.y) + 0.65, z: (shoulder.z + cur.z) * 0.5 };

        const pBase = cam.project(st.base3d);
        const pSh = cam.project(shoulder);
        const pEl = cam.project(elbow);
        const pTip = cam.project(cur);
        if (!pBase || !pSh || !pEl || !pTip) return;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = isActive ? st.color : "rgba(148,163,184,0.45)";
        ctx.lineWidth = isActive ? 5.5 : 4;
        ctx.beginPath();
        ctx.moveTo(pBase.x, pBase.y); ctx.lineTo(pSh.x, pSh.y); ctx.lineTo(pEl.x, pEl.y); ctx.lineTo(pTip.x, pTip.y);
        ctx.stroke();

        ctx.fillStyle = isActive ? "#fff" : "#64748b";
        ctx.beginPath(); ctx.arc(pTip.x, pTip.y, isActive ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();
        if (isActive) {
          const r = 8 + 8 * Math.abs(Math.sin(t * 7));
          ctx.strokeStyle = st.color;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(pTip.x, pTip.y, r, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      });
    }

    _drawFaults3D(ctx, cam, state, spec, offX, t) {
      if (!state.scanCompleted && state.phase === "IDLE") return;
      state.faults.forEach(f => {
        if (!f.detected) return;
        const p = cam.project(this._hotspotTo3D(f, spec, offX));
        if (!p) return;
        let color = f.severity === "critical" ? "#f43f5e" : "#f59e0b";
        let label = "!";
        if (f.status === "resolving") { color = "#818cf8"; label = "⚙"; }
        if (f.status === "resolved") { color = "#10b981"; label = "✓"; }

        ctx.save();
        if (f.status !== "resolved") {
          const pr = 11 + 4 * Math.sin(t * 5);
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.6;
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(p.x, p.y, pr, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = color;
        ctx.strokeStyle = state.selectedType === "fault" && state.selectedId === f.id ? "#fff" : "#0b111c";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.font = "700 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, p.x, p.y + 0.5);
        ctx.restore();

        this.hitTargets.push({ type: "fault", id: f.id, x: p.x, y: p.y, r: 14, title: `${f.code} — ${f.title}`, subtitle: `${f.status.toUpperCase()} • ${f.automatedAction}` });
      });
    }
  }

  window.Bay3DRenderer = Bay3DRenderer;
})();
