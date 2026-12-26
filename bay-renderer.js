/* AutoSense AI — Animated Automated Sensor Garage Bay Renderer (Canvas2D) */
(function () {
  "use strict";

  class BayRenderer {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.callbacks = callbacks || {};
      this.width = 800;
      this.height = 480;
      this.dpr = 1;
      this.hitTargets = [];
      this.hoverTarget = null;
      this.armPos = {};
      window.GarageData.ROBOT_STATIONS.forEach(st => {
        this.armPos[st.id] = { x: st.base.x, y: st.base.y };
      });
      this.lastTime = 0;

      this._bindPointer();
    }

    _bindPointer() {
      this.canvas.addEventListener("mousemove", e => {
        if (this.active === false) return;
        const rect = this.canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        let found = null;
        for (let i = this.hitTargets.length - 1; i >= 0; i--) {
          const t = this.hitTargets[i];
          const dx = mx - t.x;
          const dy = my - t.y;
          if (dx * dx + dy * dy <= t.r * t.r) {
            found = t;
            break;
          }
        }
        this.hoverTarget = found;
        this.canvas.style.cursor = found ? "pointer" : "default";
        if (this.callbacks.onHover) {
          this.callbacks.onHover(found, mx, my);
        }
      });

      this.canvas.addEventListener("mouseleave", () => {
        if (this.active === false) return;
        this.hoverTarget = null;
        if (this.callbacks.onHover) this.callbacks.onHover(null, 0, 0);
      });

      this.canvas.addEventListener("click", () => {
        if (this.active === false) return;
        if (this.hoverTarget && this.callbacks.onSelect) {
          this.callbacks.onSelect(this.hoverTarget);
        }
      });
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

    getCarGeom(vehicle, carOffsetX) {
      const cx = this.width * 0.5 + (carOffsetX || 0) * this.width;
      const cy = this.height * 0.5;
      const scale = Math.min(this.width / 820, this.height / 470);
      let len = 340 * scale;
      let wid = 152 * scale;
      if (vehicle.body === "hatchback") { len = 296 * scale; wid = 148 * scale; }
      if (vehicle.body === "suv") { len = 358 * scale; wid = 166 * scale; }
      if (vehicle.body === "coupe") { len = 330 * scale; wid = 156 * scale; }
      if (vehicle.body === "supercar") { len = 348 * scale; wid = 172 * scale; }
      if (vehicle.body === "roadster") { len = 312 * scale; wid = 158 * scale; }
      if (vehicle.body === "wagon") { len = 356 * scale; wid = 154 * scale; }
      if (vehicle.body === "pickup") { len = 392 * scale; wid = 170 * scale; }
      if (vehicle.body === "minivan") { len = 374 * scale; wid = 168 * scale; }
      if (vehicle.body === "van") { len = 382 * scale; wid = 168 * scale; }
      return { cx, cy, len, wid, scale };
    }

    localToCanvas(geom, pt) {
      return {
        x: geom.cx + pt.x * (geom.len * 0.48),
        y: geom.cy + pt.y * (geom.wid * 0.48)
      };
    }

    render(state, nowMs) {
      this.resize();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - (this.lastTime || nowMs)) / 1000));
      this.lastTime = nowMs;
      const t = nowMs / 1000;
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      this.hitTargets = [];

      // Background
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
      bg.addColorStop(0, "#0f1829");
      bg.addColorStop(1, "#060a12");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const geom = this.getCarGeom(state.vehicle, state.carOffsetX);

      this._drawFloorAndRails(ctx, w, h, geom, state);
      this._drawSensorLinks(ctx, geom, state, t);
      this._drawVehicle(ctx, geom, state, t);

      if (state.viewMode === "thermal") {
        this._drawThermalOverlay(ctx, geom, state, t);
      } else if (state.viewMode === "lidar") {
        this._drawLidarMesh(ctx, geom, state, t);
      }

      if (state.phase === "SCANNING" || state.phase === "VERIFYING") {
        this._drawGantrySweep(ctx, geom, state, t);
      } else {
        this._drawIdleGantry(ctx, geom);
      }

      this._drawRobotArms(ctx, geom, state, dt, t);
      this._drawSensorPods(ctx, state, t);
      this._drawFaultHotspots(ctx, geom, state, t);

      // Subtle mode badge inside canvas top-left
      ctx.save();
      ctx.font = "700 10px ui-monospace, Consolas, monospace";
      ctx.fillStyle = "rgba(148,163,184,0.65)";
      ctx.textAlign = "left";
      ctx.fillText(`BAY-01 // ${state.viewMode.toUpperCase()} VIEW // ${state.vehicle.plate}`, 14, 20);
      ctx.restore();
    }

    _drawFloorAndRails(ctx, w, h, geom, state) {
      // Fine engineering grid
      ctx.save();
      const step = 32;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.065)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y < h; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      // Bay parking box
      const bx = w * 0.10;
      const by = h * 0.16;
      const bw = w * 0.80;
      const bh = h * 0.68;

      ctx.strokeStyle = state.estop ? "rgba(244,63,94,0.55)" : "rgba(56,189,248,0.22)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);

      // Corner hazard chevrons
      const cornerLen = 20;
      ctx.strokeStyle = state.estop ? "#f43f5e" : "#f59e0b";
      ctx.lineWidth = 3;
      const corners = [
        [bx, by, 1, 1], [bx + bw, by, -1, 1],
        [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]
      ];
      corners.forEach(([cx, cy, sx, sy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + sx * cornerLen, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + sy * cornerLen);
        ctx.stroke();
      });

      // Recessed tire/dyno roller pads (4 corners under stationary vehicle)
      const baseGeom = this.getCarGeom(state.vehicle, 0);
      const wheelOffsets = [
        { x: -0.58, y: -0.76 }, { x: 0.56, y: -0.76 },
        { x: -0.58, y: 0.76 }, { x: 0.56, y: 0.76 }
      ];
      wheelOffsets.forEach(o => {
        const p = this.localToCanvas(baseGeom, o);
        const pw = 56 * baseGeom.scale;
        const ph = 30 * baseGeom.scale;
        ctx.fillStyle = "rgba(30, 41, 59, 0.75)";
        ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
        ctx.lineWidth = 1;
        this._roundRect(ctx, p.x - pw / 2, p.y - ph / 2, pw, ph, 5);
        ctx.fill();
        ctx.stroke();
        // roller lines
        ctx.strokeStyle = "rgba(148,163,184,0.2)";
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(p.x + i * 9 * baseGeom.scale, p.y - ph * 0.36);
          ctx.lineTo(p.x + i * 9 * baseGeom.scale, p.y + ph * 0.36);
          ctx.stroke();
        }
      });

      // Overhead gantry guide rails (top and bottom)
      const ryTop = by - 6;
      const ryBot = by + bh + 6;
      ctx.fillStyle = "rgba(51, 65, 85, 0.55)";
      ctx.fillRect(bx, ryTop - 3, bw, 5);
      ctx.fillRect(bx, ryBot - 2, bw, 5);

      // Floor direction arrows (entry side -> right front)
      ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const ax = bx + 28 + i * 22;
        const ay = h * 0.5;
        ctx.beginPath();
        ctx.moveTo(ax - 7, ay - 10);
        ctx.lineTo(ax + 4, ay);
        ctx.lineTo(ax - 7, ay + 10);
        ctx.stroke();
      }

      // Label bay floor center
      ctx.font = "600 9.5px ui-monospace, Consolas, monospace";
      ctx.fillStyle = "rgba(100,116,139,0.5)";
      ctx.textAlign = "center";
      ctx.fillText("DRIVE-IN SENSOR PAD  →  FRONT", geom.cx, by + bh - 8);
      ctx.restore();
    }

    _drawVehicle(ctx, geom, state, t) {
      const { cx, cy, len, wid, scale } = geom;
      const v = state.vehicle;
      const xray = state.viewMode === "xray";
      const lidar = state.viewMode === "lidar";

      ctx.save();
      ctx.translate(cx, cy);

      // Soft ground shadow
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
      this._roundRect(ctx, -len / 2 + 4, -wid / 2 + 8, len, wid, 34 * scale);
      ctx.fill();
      ctx.restore();

      // Wheels (4 corners)
      const wx = len * 0.285;
      const wy = wid * 0.455;
      const wheelL = 50 * scale;
      const wheelW = 19 * scale;
      const wheelCoords = [
        [-wx, -wy], [wx, -wy], [-wx, wy], [wx, wy]
      ];
      wheelCoords.forEach(([x, y]) => {
        ctx.fillStyle = "#111827";
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.2;
        this._roundRect(ctx, x - wheelL / 2, y - wheelW / 2, wheelL, wheelW, 5 * scale);
        ctx.fill();
        ctx.stroke();
        // Brake rotor hint inside in xray mode
        if (xray) {
          ctx.fillStyle = "rgba(245, 158, 11, 0.45)";
          ctx.fillRect(x - 10 * scale, y + (y < 0 ? 7 * scale : -11 * scale), 20 * scale, 4 * scale);
        }
      });

      // Body shell contour
      const bodyRadius = v.body === "van" ? 22 * scale : v.body === "suv" ? 28 * scale : 36 * scale;
      const bodyGrad = ctx.createLinearGradient(-len / 2, -wid / 2, len / 2, wid / 2);
      if (v.type === "ev") {
        bodyGrad.addColorStop(0, xray ? "rgba(30, 41, 59, 0.32)" : "#1e293b");
        bodyGrad.addColorStop(0.5, xray ? "rgba(51, 65, 85, 0.25)" : "#283a54");
        bodyGrad.addColorStop(1, xray ? "rgba(30, 41, 59, 0.35)" : "#1b283d");
      } else if (v.type === "hybrid") {
        bodyGrad.addColorStop(0, xray ? "rgba(20, 45, 58, 0.32)" : "#183342");
        bodyGrad.addColorStop(0.5, xray ? "rgba(26, 56, 74, 0.24)" : "#20475c");
        bodyGrad.addColorStop(1, xray ? "rgba(20, 45, 58, 0.34)" : "#142a38");
      } else {
        bodyGrad.addColorStop(0, xray ? "rgba(45, 32, 36, 0.32)" : "#2c2430");
        bodyGrad.addColorStop(0.5, xray ? "rgba(62, 42, 48, 0.24)" : "#3d2f3c");
        bodyGrad.addColorStop(1, xray ? "rgba(45, 32, 36, 0.34)" : "#261d28");
      }

      ctx.fillStyle = lidar ? "rgba(6, 22, 34, 0.45)" : bodyGrad;
      ctx.strokeStyle = lidar ? "rgba(34, 211, 238, 0.85)" : xray ? "rgba(56, 189, 248, 0.65)" : "rgba(148, 163, 184, 0.48)";
      ctx.lineWidth = lidar ? 1.5 : 2;
      this._roundRect(ctx, -len / 2, -wid / 2, len, wid, bodyRadius);
      ctx.fill();
      ctx.stroke();

      // Side mirrors
      ctx.fillStyle = lidar ? "rgba(34,211,238,0.4)" : "#1e293b";
      this._roundRect(ctx, len * 0.14, -wid / 2 - 9 * scale, 16 * scale, 10 * scale, 4 * scale);
      ctx.fill(); ctx.stroke();
      this._roundRect(ctx, len * 0.14, wid / 2 - 1 * scale, 16 * scale, 10 * scale, 4 * scale);
      ctx.fill(); ctx.stroke();

      // Cabin / glasshouse (faded when x-ray)
      if (!xray && !lidar) {
        if (v.body === "pickup") {
          // Crew cab + open rear cargo bed
          ctx.fillStyle = "rgba(7, 13, 24, 0.85)";
          ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
          this._roundRect(ctx, -len * 0.04, -wid * 0.38, len * 0.30, wid * 0.76, 12 * scale);
          ctx.fill(); ctx.stroke();
          // Open cargo bed
          ctx.fillStyle = "rgba(10, 15, 22, 0.9)";
          ctx.strokeStyle = "rgba(148, 163, 184, 0.38)";
          this._roundRect(ctx, -len * 0.46, -wid * 0.40, len * 0.38, wid * 0.80, 6 * scale);
          ctx.fill(); ctx.stroke();
          // Bed ribs
          ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
          for (let i = -3; i <= 3; i++) {
            ctx.beginPath();
            ctx.moveTo(-len * 0.44, i * wid * 0.10);
            ctx.lineTo(-len * 0.10, i * wid * 0.10);
            ctx.stroke();
          }
        } else if (v.body === "roadster") {
          // Open-top cockpit + twin headrests
          ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
          this._roundRect(ctx, -len * 0.24, -wid * 0.34, len * 0.42, wid * 0.68, 18 * scale);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
          this._roundRect(ctx, len * 0.06, -wid * 0.36, len * 0.14, wid * 0.72, 10 * scale);
          ctx.fill();
          ctx.fillStyle = "#334155";
          ctx.beginPath(); ctx.arc(-len * 0.08, -wid * 0.17, 9 * scale, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(-len * 0.08, wid * 0.17, 9 * scale, 0, Math.PI * 2); ctx.fill();
        } else {
          const glassX = (v.body === "van" || v.body === "minivan" || v.body === "wagon" || v.body === "hatchback") ? -len * 0.42 : -len * 0.30;
          const glassW = (v.body === "van" || v.body === "minivan") ? len * 0.72 : (v.body === "wagon" || v.body === "hatchback") ? len * 0.68 : len * 0.56;
          const glassH = wid * 0.74;
          ctx.fillStyle = "rgba(7, 13, 24, 0.82)";
          ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
          ctx.lineWidth = 1.2;
          this._roundRect(ctx, glassX, -glassH / 2, glassW, glassH, 18 * scale);
          ctx.fill();
          ctx.stroke();

          // Roof panel inside glass
          const roofX = (v.body === "van" || v.body === "minivan" || v.body === "wagon") ? -len * 0.39 : -len * 0.19;
          const roofW = (v.body === "van" || v.body === "minivan") ? len * 0.56 : v.body === "wagon" ? len * 0.50 : len * 0.33;
          const roofH = wid * 0.62;
          ctx.fillStyle = "rgba(30, 41, 59, 0.65)";
          this._roundRect(ctx, roofX, -roofH / 2, roofW, roofH, 12 * scale);
          ctx.fill();

          // Supercar rear aero wing
          if (v.body === "supercar") {
            ctx.fillStyle = "#0f172a";
            ctx.strokeStyle = "rgba(248, 113, 113, 0.7)";
            ctx.lineWidth = 1.5;
            this._roundRect(ctx, -len * 0.49, -wid * 0.44, 14 * scale, wid * 0.88, 3 * scale);
            ctx.fill(); ctx.stroke();
          }
        }
      }

      // Internal Cutaway Powertrain & Battery Architecture
      if (xray || state.phase === "SCANNING" || state.phase === "RESOLVING" || state.phase === "VERIFYING") {
        const alpha = xray ? 1 : 0.34;
        ctx.save();
        ctx.globalAlpha = alpha;
        this._drawInternals(ctx, v, len, wid, scale, state, t);
        ctx.restore();
      }

      // Headlights (front = +len/2) & Taillights (rear = -len/2)
      ctx.fillStyle = "rgba(125, 211, 252, 0.9)";
      ctx.shadowColor = "#38bdf8";
      ctx.shadowBlur = 10;
      ctx.fillRect(len / 2 - 5 * scale, -wid * 0.35, 4 * scale, 18 * scale);
      ctx.fillRect(len / 2 - 5 * scale, wid * 0.35 - 18 * scale, 4 * scale, 18 * scale);

      ctx.fillStyle = "rgba(244, 63, 94, 0.85)";
      ctx.shadowColor = "#f43f5e";
      ctx.shadowBlur = 8;
      ctx.fillRect(-len / 2 + 1 * scale, -wid * 0.36, 4 * scale, 22 * scale);
      ctx.fillRect(-len / 2 + 1 * scale, wid * 0.36 - 22 * scale, 4 * scale, 22 * scale);
      ctx.shadowBlur = 0;

      ctx.restore();
    }

    _drawInternals(ctx, v, len, wid, scale, state, t) {
      const hasFault = id => state.faults.some(f => f.id === id && f.status !== "resolved");

      // Coolant rails
      ctx.strokeStyle = hasFault("thermal-coolant-air") || hasFault("hyb-inverter-cool")
        ? `rgba(245, 158, 11, ${0.55 + 0.3 * Math.sin(t * 6)})`
        : "rgba(34, 211, 238, 0.5)";
      ctx.lineWidth = 2.5 * scale;
      ctx.beginPath();
      ctx.moveTo(len * 0.38, -wid * 0.16);
      ctx.lineTo(-len * 0.28, -wid * 0.16);
      ctx.moveTo(len * 0.38, wid * 0.16);
      ctx.lineTo(-len * 0.28, wid * 0.16);
      ctx.stroke();

      if (v.type === "ev" || v.type === "hybrid") {
        // HV Battery Pack grid
        const px = -len * 0.22;
        const pw = v.type === "hybrid" ? len * 0.30 : len * 0.44;
        const ph = wid * 0.56;
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.strokeStyle = "rgba(129, 140, 248, 0.65)";
        ctx.lineWidth = 1.4;
        this._roundRect(ctx, px, -ph / 2, pw, ph, 6 * scale);
        ctx.fill();
        ctx.stroke();

        const cols = v.type === "hybrid" ? 3 : 6;
        const rows = 2;
        const gap = 3 * scale;
        const cw = (pw - gap * (cols + 1)) / cols;
        const ch = (ph - gap * (rows + 1)) / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const isHotCell = hasFault("ev-cell-imbalance") && r === 1 && c === 2;
            ctx.fillStyle = isHotCell
              ? `rgba(244, 63, 94, ${0.65 + 0.3 * Math.sin(t * 7)})`
              : "rgba(56, 189, 248, 0.28)";
            ctx.fillRect(px + gap + c * (cw + gap), -ph / 2 + gap + r * (ch + gap), cw, ch);
          }
        }
      }

      if (v.type === "ev") {
        // Front & Rear Electric Drive Motors
        ctx.fillStyle = "rgba(129, 140, 248, 0.55)";
        this._roundRect(ctx, len * 0.24, -22 * scale, 34 * scale, 44 * scale, 6 * scale);
        ctx.fill();
        this._roundRect(ctx, -len * 0.35, -22 * scale, 34 * scale, 44 * scale, 6 * scale);
        ctx.fill();
      } else {
        // ICE Engine block (front)
        const ex = len * 0.16;
        ctx.fillStyle = hasFault("ice-misfire-c2") || hasFault("ice-lean-bank1")
          ? "rgba(245, 158, 11, 0.5)"
          : "rgba(148, 163, 184, 0.38)";
        ctx.strokeStyle = "rgba(248, 250, 252, 0.45)";
        ctx.lineWidth = 1.2;
        this._roundRect(ctx, ex, -wid * 0.20, 62 * scale, wid * 0.40, 6 * scale);
        ctx.fill(); ctx.stroke();

        // Cylinder indicators
        for (let i = 0; i < 3; i++) {
          const cy1 = -16 * scale + i * 16 * scale;
          const misfire = hasFault("ice-misfire-c2") && i === 1;
          ctx.fillStyle = misfire ? "#f43f5e" : "#34d399";
          ctx.beginPath();
          ctx.arc(ex + 22 * scale, cy1, 4.5 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ex + 42 * scale, cy1, 4.5 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Front radiator / chiller core
      ctx.fillStyle = "rgba(34, 211, 238, 0.45)";
      ctx.fillRect(len * 0.41, -wid * 0.28, 8 * scale, wid * 0.56);
    }

    _drawThermalOverlay(ctx, geom, state, t) {
      const { cx, cy, len, wid } = geom;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Ambient cool thermal base
      const baseHeat = ctx.createRadialGradient(cx, cy, 10, cx, cy, len * 0.58);
      baseHeat.addColorStop(0, "rgba(37, 99, 235, 0.35)");
      baseHeat.addColorStop(0.6, "rgba(79, 70, 229, 0.18)");
      baseHeat.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = baseHeat;
      ctx.fillRect(cx - len * 0.7, cy - wid, len * 1.4, wid * 2);

      // Warm powertrain core
      const coreX = state.vehicle.type === "ev" ? cx - len * 0.05 : cx + len * 0.26;
      const warm = ctx.createRadialGradient(coreX, cy, 6, coreX, cy, len * 0.24);
      warm.addColorStop(0, "rgba(245, 158, 11, 0.36)");
      warm.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = warm;
      ctx.beginPath(); ctx.arc(coreX, cy, len * 0.24, 0, Math.PI * 2); ctx.fill();

      // Active fault hotspots glow bright orange/red
      state.faults.forEach(f => {
        if (f.status === "resolved") return;
        const p = this.localToCanvas(geom, f.hotspot);
        const pulse = 1 + 0.16 * Math.sin(t * 5);
        const rad = (f.severity === "critical" ? 56 : 42) * geom.scale * pulse;
        const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, rad);
        g.addColorStop(0, "rgba(255, 245, 200, 0.85)");
        g.addColorStop(0.35, "rgba(244, 63, 94, 0.65)");
        g.addColorStop(0.7, "rgba(245, 158, 11, 0.28)");
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();
      });

      ctx.restore();
    }

    _drawLidarMesh(ctx, geom, state, t) {
      const { cx, cy, len, wid } = geom;
      ctx.save();
      ctx.strokeStyle = "rgba(34, 211, 238, 0.38)";
      ctx.fillStyle = "rgba(34, 211, 238, 0.85)";
      ctx.lineWidth = 0.8;
      const cols = 15;
      const rows = 7;
      for (let r = 0; r <= rows; r++) {
        for (let c = 0; c <= cols; c++) {
          const u = c / cols - 0.5;
          const v = r / rows - 0.5;
          const edgeRound = 1 - Math.pow(Math.abs(u) * 1.9, 4) * 0.25;
          const x = cx + u * len * 0.96;
          const y = cy + v * wid * 0.92 * edgeRound + Math.sin(t * 3 + c * 0.6 + r) * 1.2;
          ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill();
          if (c < cols) {
            const x2 = cx + ((c + 1) / cols - 0.5) * len * 0.96;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y); ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    _drawGantrySweep(ctx, geom, state, t) {
      const bx = this.width * 0.10;
      const bw = this.width * 0.80;
      const by = this.height * 0.16;
      const bh = this.height * 0.68;

      const sweepNorm = state.scanProgress; // 0..1
      const gx = bx + 20 + sweepNorm * (bw - 40);
      const isVerify = state.phase === "VERIFYING";
      const color = isVerify ? "16, 185, 129" : "34, 211, 238";

      ctx.save();
      // Glow sheet
      const grad = ctx.createLinearGradient(gx - 42, 0, gx + 42, 0);
      grad.addColorStop(0, `rgba(${color}, 0)`);
      grad.addColorStop(0.5, `rgba(${color}, 0.28)`);
      grad.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(gx - 42, by - 4, 84, bh + 8);

      // Gantry bridge bar
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = `rgba(${color}, 0.9)`;
      ctx.lineWidth = 1.5;
      ctx.fillRect(gx - 5, by - 12, 10, bh + 24);
      ctx.strokeRect(gx - 5, by - 12, 10, bh + 24);

      // Laser line
      ctx.strokeStyle = `rgba(${color}, 0.95)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx, by - 4);
      ctx.lineTo(gx, by + bh + 4);
      ctx.stroke();

      // Acoustic wave ring from mic array during scan
      const r = 20 + ((t * 95) % 160);
      ctx.strokeStyle = `rgba(${color}, ${Math.max(0, 0.36 - r / 480)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(geom.cx, geom.cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _drawIdleGantry(ctx, geom) {
      const bx = this.width * 0.10;
      const by = this.height * 0.16;
      const bh = this.height * 0.68;
      const gx = bx + 18;
      ctx.save();
      ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.fillRect(gx - 4, by - 10, 8, bh + 20);
      ctx.strokeRect(gx - 4, by - 10, 8, bh + 20);
      ctx.restore();
    }

    _drawSensorLinks(ctx, geom, state, t) {
      ctx.save();
      const scanning = state.phase === "SCANNING" || state.phase === "VERIFYING";
      window.GarageData.SENSORS.forEach(s => {
        const sx = s.pos.x * this.width;
        const sy = s.pos.y * this.height;
        const sStatus = state.sensorStatus[s.id] || "ready";
        if (!scanning && sStatus !== "fault" && sStatus !== "warning") return;

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(geom.cx, geom.cy);
        ctx.setLineDash([5, 6]);
        ctx.lineDashOffset = -t * 36;
        if (sStatus === "fault") ctx.strokeStyle = "rgba(244, 63, 94, 0.32)";
        else if (sStatus === "warning") ctx.strokeStyle = "rgba(245, 158, 11, 0.28)";
        else ctx.strokeStyle = state.phase === "VERIFYING" ? "rgba(16, 185, 129, 0.26)" : "rgba(34, 211, 238, 0.26)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.restore();
    }

    _drawSensorPods(ctx, state, t) {
      window.GarageData.SENSORS.forEach(s => {
        const x = s.pos.x * this.width;
        const y = s.pos.y * this.height;
        const st = state.sensorStatus[s.id] || "ready";
        const isSel = state.selectedType === "sensor" && state.selectedId === s.id;
        const isHov = this.hoverTarget && this.hoverTarget.type === "sensor" && this.hoverTarget.id === s.id;

        let color = "#22d3ee";
        if (st === "nominal") color = "#10b981";
        else if (st === "warning") color = "#f59e0b";
        else if (st === "fault") color = "#f43f5e";
        else if (st === "scanning") color = "#22d3ee";

        ctx.save();
        if (st === "scanning" || st === "fault" || isSel || isHov) {
          const pulseR = 14 + 4 * Math.sin(t * 5);
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(x, y, pulseR, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Housing
        ctx.fillStyle = "#0f172a";
        ctx.strokeStyle = isSel || isHov ? "#f8fafc" : color;
        ctx.lineWidth = isSel || isHov ? 2.4 : 1.8;
        ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // Core LED
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(x, y, 3.8, 0, Math.PI * 2); ctx.fill();

        // Label
        ctx.font = "600 9.5px system-ui, sans-serif";
        ctx.fillStyle = isSel || isHov ? "#f8fafc" : "#94a3b8";
        ctx.textAlign = "center";
        const ly = s.pos.y < 0.5 ? y - 16 : y + 20;
        ctx.fillText(s.short, x, ly);
        ctx.restore();

        this.hitTargets.push({
          type: "sensor",
          id: s.id,
          x, y, r: 16,
          title: s.name,
          subtitle: `${s.type} • ${st.toUpperCase()}`
        });
      });
    }

    _drawRobotArms(ctx, geom, state, dt, t) {
      const activeFault = state.activeRepairFaultId
        ? state.faults.find(f => f.id === state.activeRepairFaultId)
        : null;

      window.GarageData.ROBOT_STATIONS.forEach(st => {
        const bx = st.base.x * this.width;
        const by = st.base.y * this.height;
        const isActive = activeFault && activeFault.station === st.id && state.phase === "RESOLVING";

        let tx = bx;
        let ty = by + (st.base.y < 0.5 ? 24 : -24);
        if (isActive) {
          const hp = this.localToCanvas(geom, activeFault.hotspot);
          tx = hp.x;
          ty = hp.y;
        }

        // Smooth arm kinematics interpolation
        const cur = this.armPos[st.id];
        const speed = state.estop ? 0 : Math.min(1, dt * 6.5);
        cur.x += (tx - cur.x) * speed;
        cur.y += (ty - cur.y) * speed;

        // Compute elbow joint for 2-link arm look
        const mx = (bx + cur.x) * 0.5 + (st.base.x < 0.5 ? -20 : 20) * (isActive ? 1 : 0.3);
        const my = (by + cur.y) * 0.5;

        ctx.save();
        // Base turret
        ctx.fillStyle = "#1e293b";
        ctx.strokeStyle = isActive ? st.color : "rgba(148,163,184,0.35)";
        ctx.lineWidth = isActive ? 2 : 1.3;
        ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // Arm links
        ctx.strokeStyle = isActive ? st.color : "rgba(148, 163, 184, 0.38)";
        ctx.lineWidth = isActive ? 5 : 3.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(mx, my);
        ctx.lineTo(cur.x, cur.y);
        ctx.stroke();

        // Joint dot
        ctx.fillStyle = "#0f172a";
        ctx.beginPath(); ctx.arc(mx, my, 4, 0, Math.PI * 2); ctx.fill();
        ctx.stroke();

        // End effector tool
        ctx.fillStyle = isActive ? "#fff" : "#64748b";
        ctx.beginPath(); ctx.arc(cur.x, cur.y, isActive ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();

        // Active repair animation effect
        if (isActive) {
          this._drawToolEffect(ctx, cur.x, cur.y, activeFault.effectType, st.color, t);
        }
        ctx.restore();
      });
    }

    _drawToolEffect(ctx, x, y, effectType, color, t) {
      ctx.save();
      if (effectType === "torque") {
        // Rotating ring + subtle sparks
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 14, t * 8, t * 8 + Math.PI * 1.15);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const ang = t * 9 + i * 1.57;
          const dist = 8 + ((t * 40 + i * 7) % 14);
          ctx.fillStyle = "#fef08a";
          ctx.fillRect(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, 2.5, 2.5);
        }
      } else if (effectType === "fluid") {
        const r = 8 + ((t * 32) % 20);
        ctx.strokeStyle = `rgba(56, 189, 248, ${1 - r / 30})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      } else if (effectType === "inflate") {
        const r = 10 + 8 * Math.abs(Math.sin(t * 6));
        ctx.strokeStyle = "rgba(52, 211, 153, 0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      } else {
        // Flash / BMS firmware pulse
        const r = 8 + ((t * 36) % 24);
        ctx.strokeStyle = color;
        ctx.globalAlpha = Math.max(0, 1 - r / 32);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    _drawFaultHotspots(ctx, geom, state, t) {
      if (!state.scanCompleted && state.phase === "IDLE") return;

      state.faults.forEach(f => {
        if (!f.detected) return;
        const p = this.localToCanvas(geom, f.hotspot);
        const isSel = state.selectedType === "fault" && state.selectedId === f.id;
        const isHov = this.hoverTarget && this.hoverTarget.type === "fault" && this.hoverTarget.id === f.id;

        let color = f.severity === "critical" ? "#f43f5e" : "#f59e0b";
        let label = "!";
        if (f.status === "resolving") { color = "#818cf8"; label = "⚙"; }
        if (f.status === "resolved") { color = "#10b981"; label = "✓"; }

        ctx.save();
        if (f.status !== "resolved") {
          const pr = 12 + 5 * Math.sin(t * 5.2);
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(p.x, p.y, pr, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = color;
        ctx.strokeStyle = isSel || isHov ? "#ffffff" : "#0b111c";
        ctx.lineWidth = isSel || isHov ? 2.6 : 1.8;
        ctx.beginPath(); ctx.arc(p.x, p.y, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        ctx.fillStyle = "#fff";
        ctx.font = "700 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, p.x, p.y + 0.5);

        // Compact DTC tag when hovered or selected
        if (isSel || isHov || f.status === "resolving") {
          const tag = f.code;
          ctx.font = "700 9.5px ui-monospace, Consolas, monospace";
          const tw = ctx.measureText(tag).width + 10;
          ctx.fillStyle = "rgba(6, 9, 15, 0.9)";
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          this._roundRect(ctx, p.x - tw / 2, p.y - 28, tw, 15, 4);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#f8fafc";
          ctx.fillText(tag, p.x, p.y - 20.5);
        }
        ctx.restore();

        this.hitTargets.push({
          type: "fault",
          id: f.id,
          x: p.x, y: p.y, r: 15,
          title: `${f.code} — ${f.title}`,
          subtitle: `${f.status.toUpperCase()} • ${f.automatedAction}`
        });
      });
    }

    _roundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }
  }

  window.BayRenderer = BayRenderer;
})();
