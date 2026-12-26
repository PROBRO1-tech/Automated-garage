/* AutoSense AI — Interactive CAD Floor Plan, Elevation & BOM Engine */
(function () {
  "use strict";

  const $ = id => document.getElementById(id);
  const Data = window.BlueprintData;

  const state = {
    presetId: "standard",
    view: "plan", // plan | elevation
    zoom: 1,
    panX: 0,
    panY: 0,
    layers: { arch: true, sensors: true, robotics: true, power: true, network: true },
    opts: { dims: true, fov: true, reach: true, vehicle: true, labels: true },
    selectedId: "rob-arm-l",
    hoverId: null,
    bomFilter: "all"
  };

  let canvas, ctx;
  let hitTargets = [];
  let isDragging = false;
  let dragStart = { x: 0, y: 0, panX: 0, panY: 0 };
  let didDrag = false;
  let width = 800, height = 520, dpr = 1;

  function preset() {
    return Data.BAY_PRESETS[state.presetId] || Data.BAY_PRESETS.standard;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(320, Math.floor(rect.width));
    height = Math.max(260, Math.floor(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getPlanTransform() {
    const p = preset();
    const padX = 115, padY = 95;
    const baseScale = Math.min((width - padX * 2) / p.widthM, (height - padY * 2) / p.depthM);
    const scale = Math.max(12, baseScale * state.zoom);
    const ox = (width - p.widthM * scale) / 2 + state.panX;
    const oy = (height - p.depthM * scale) / 2 + state.panY;
    return { scale, ox, oy, p };
  }

  function getElevTransform() {
    const p = preset();
    const totalH = p.heightM + 1.3; // include pit depth below grade
    const padX = 110, padY = 85;
    const baseScale = Math.min((width - padX * 2) / p.widthM, (height - padY * 2) / totalH);
    const scale = Math.max(16, baseScale * state.zoom);
    const ox = (width - p.widthM * scale) / 2 + state.panX;
    const groundY = height / 2 + (p.heightM - 1.3) * 0.5 * scale + state.panY - 12;
    return { scale, ox, groundY, p };
  }

  function draw() {
    resize();
    hitTargets = [];
    ctx.clearRect(0, 0, width, height);

    // Classic blueprint deep navy background
    const bg = ctx.createRadialGradient(width * 0.5, height * 0.45, 30, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
    bg.addColorStop(0, "#082342");
    bg.addColorStop(1, "#031120");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    if (state.view === "plan") {
      drawFloorPlan();
    } else {
      drawElevation();
    }

    drawTitleBlock();
  }

  function drawFloorPlan() {
    const { scale, ox, oy, p } = getPlanTransform();
    const bw = p.widthM * scale;
    const bh = p.depthM * scale;

    // Outer subtle blueprint graph grid
ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.065)";
    ctx.lineWidth = 1;
    const minorStep = 0.5 * scale;
    if (minorStep >= 10) {
      for (let x = ox; x <= ox + bw + 0.5; x += minorStep) {
        ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + bh); ctx.stroke();
      }
      for (let y = oy; y <= oy + bh + 0.5; y += minorStep) {
        ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + bw, y); ctx.stroke();
      }
    }
    ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
    for (let m = 0; m <= Math.floor(p.widthM); m++) {
      const x = ox + m * scale;
      ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + bh); ctx.stroke();
    }
    for (let m = 0; m <= Math.floor(p.depthM); m++) {
      const y = oy + m * scale;
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + bw, y); ctx.stroke();
    }
    ctx.restore();

    // Entry/Exit Aprons outside walls
    if (state.layers.arch) {
  ctx.save();
      ctx.fillStyle = "rgba(34, 211, 238, 0.045)";
      ctx.strokeStyle = "rgba(34, 211, 238, 0.25)";
      ctx.setLineDash([5, 5]);
      const apronW = 0.9 * scale;
      const doorH = 3.4 * scale;
      ctx.fillRect(ox - apronW, oy + (bh - doorH) / 2, apronW, doorH);
      ctx.strokeRect(ox - apronW, oy + (bh - doorH) / 2, apronW, doorH);
      ctx.fillRect(ox + bw, oy + (bh - doorH) / 2, apronW, doorH);
      ctx.strokeRect(ox + bw, oy + (bh - doorH) / 2, apronW, doorH);
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(125, 211, 252, 0.65)";
      ctx.font = "700 9.5px ui-monospace, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText("IN →", ox - apronW * 0.5, oy + bh * 0.5 + 3);
      ctx.fillText("OUT →", ox + bw + apronW * 0.5, oy + bh * 0.5 + 3);
      ctx.restore();
    }

    // Structural perimeter walls (0.22 m thick)
    const wallT = Math.max(6, 0.22 * scale);
ctx.save();
    ctx.fillStyle = "rgba(148, 163, 184, 0.24)";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.6;
    ctx.fillRect(ox - wallT, oy - wallT, bw + wallT * 2, bh + wallT * 2);
    ctx.strokeRect(ox - wallT, oy - wallT, bw + wallT * 2, bh + wallT * 2);
    ctx.clearRect(ox, oy, bw, bh);
    // Redraw interior tinted floor
    ctx.fillStyle = "rgba(6, 28, 52, 0.92)";
    ctx.fillRect(ox, oy, bw, bh);
    // Re-draw crisp interior 1m grid
    ctx.strokeStyle = "rgba(56, 189, 248, 0.13)";
    ctx.lineWidth = 1;
    for (let m = 0; m <= Math.floor(p.widthM); m++) {
      const x = ox + m * scale;
      ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + bh); ctx.stroke();
    }
    for (let m = 0; m <= Math.floor(p.depthM); m++) {
      const y = oy + m * scale;
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + bw, y); ctx.stroke();
    }
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(ox, oy, bw, bh);
    ctx.restore();

    // Recessed underbody pit & architectural zones
    if (state.layers.arch) {
      drawArchComponents(ox, oy, bw, bh, scale);
    }

    // Network trunk cabling (drawn under equipment)
    if (state.layers.network) {
      drawNetworkTrunk(ox, oy, bw, bh);
    }

    // Overhead Gantry footprint & rails
    if (state.layers.sensors) {
      const g = Data.COMPONENTS.find(c => c.id === "sen-gantry");
      const gx = ox + (g.nx * bw) - (g.wM * 0.5 * scale);
      const gy = oy + (g.ny * bh) - (g.dM * 0.5 * scale);
      const gw = Math.min(bw - 18, g.wM * scale);
      const gd = Math.min(bh - 18, g.dM * scale);
      const cx = ox + bw * 0.5 - gw / 2;
      const cy = oy + bh * 0.5 - gd / 2;
  ctx.save();
      ctx.strokeStyle = "rgba(34, 211, 238, 0.55)";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(cx, cy, gw, gd);
      ctx.setLineDash([]);
      // Dual gantry rail bars
      ctx.fillStyle = "rgba(34, 211, 238, 0.35)";
      ctx.fillRect(cx, cy - 3, gw, 5);
      ctx.fillRect(cx, cy + gd - 2, gw, 5);
      // Sample bridge position
      const bx = cx + gw * 0.32;
      ctx.fillStyle = "rgba(34, 211, 238, 0.22)";
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx - 5, cy - 4, 10, gd + 8);
      ctx.strokeRect(bx - 5, cy - 4, 10, gd + 8);
      ctx.restore();
      hitTargets.push({ id: g.id, x: bx, y: cy + 16, r: 16, name: g.name, sub: g.protocol });
    }

    // Largest vehicle envelope (CargoVolt E-Van 5.6 × 2.15 m)
    if (state.opts.vehicle) {
      const vw = 5.6 * scale;
      const vh = 2.15 * scale;
      const vx = ox + (bw - vw) / 2;
      const vy = oy + (bh - vh) / 2;
  ctx.save();
      ctx.fillStyle = "rgba(248, 250, 252, 0.06)";
      ctx.strokeStyle = "rgba(248, 250, 252, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      roundRect(ctx, vx, vy, vw, vh, 0.35 * scale);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      // Centerline crosshair
      ctx.strokeStyle = "rgba(248, 250, 252, 0.2)";
      ctx.beginPath();
      ctx.moveTo(vx - 12, oy + bh / 2); ctx.lineTo(vx + vw + 12, oy + bh / 2);
      ctx.moveTo(ox + bw / 2, vy - 12); ctx.lineTo(ox + bw / 2, vy + vh + 12);
      ctx.stroke();
      // Label
      ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
      ctx.font = "600 10px ui-monospace, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText("MAX VEHICLE ENVELOPE — 5.60 m × 2.15 m (E-VAN)", ox + bw / 2, oy + bh / 2 + 3);
      ctx.restore();
    }

    // Robotic Arm Reach Radii
    if (state.layers.robotics && state.opts.reach) {
      Data.COMPONENTS.filter(c => c.kind === "robot").forEach(r => {
        const rx = ox + r.nx * bw;
        const ry = oy + r.ny * bh;
    ctx.save();
        ctx.fillStyle = "rgba(129, 140, 248, 0.075)";
        ctx.strokeStyle = "rgba(129, 140, 248, 0.42)";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.arc(rx, ry, r.reachM * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      });
    }

    // Sensor FoV Cones
    if (state.layers.sensors && state.opts.fov) {
      Data.COMPONENTS.filter(c => c.kind === "sensor" && c.fovM).forEach(s => {
        const sx = ox + s.nx * bw;
        const sy = oy + s.ny * bh;
        const angle = Math.atan2(oy + bh / 2 - sy, ox + bw / 2 - sx);
    ctx.save();
        ctx.fillStyle = "rgba(34, 211, 238, 0.07)";
        ctx.strokeStyle = "rgba(34, 211, 238, 0.28)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.arc(sx, sy, s.fovM * scale * 0.55, angle - 0.52, angle + 0.52);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      });
    }

    // Draw interactive component markers by layer
    Data.COMPONENTS.forEach(c => {
      if (!state.layers[c.layer]) return;
      if (["door", "pit", "zone", "gantry"].includes(c.kind)) return;
      drawMarker(c, ox + c.nx * bw, oy + c.ny * bh, scale);
    });

    // Extra 3 E-Stop markers for complete 4-corner safety plan
    if (state.layers.power) {
      Data.ESTOP_MARKERS.forEach((m, idx) => {
        const ex = ox + m.nx * bw;
        const ey = oy + m.ny * bh;
    ctx.save();
        ctx.fillStyle = "#f43f5e";
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(ex, ey, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (state.opts.labels) {
          ctx.font = "700 8px ui-monospace, Consolas, monospace";
          ctx.fillStyle = "#fda4af";
          ctx.textAlign = "center";
          ctx.fillText(`E${idx + 1}`, ex, ey - 9);
        }
        ctx.restore();
        hitTargets.push({ id: "pwr-estop", x: ex, y: ey, r: 10, name: "Wall E-Stop Node", sub: "Hardwired Dual-Channel STO" });
      });
    }

    // Metric Dimension Lines & North Arrow
    if (state.opts.dims) {
      drawDimensionH(ox, oy - 34, ox + bw, `${p.widthM.toFixed(1)} m`);
      drawDimensionV(ox - 46, oy, oy + bh, `${p.depthM.toFixed(1)} m`);
      // Scale bar bottom-left
      const barPx = 2 * scale;
      const sx = ox;
      const sy = oy + bh + 30;
  ctx.save();
      ctx.strokeStyle = "#7dd3fc";
      ctx.fillStyle = "#7dd3fc";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy); ctx.lineTo(sx + barPx, sy);
      ctx.moveTo(sx, sy - 5); ctx.lineTo(sx, sy + 5);
      ctx.moveTo(sx + barPx * 0.5, sy - 3); ctx.lineTo(sx + barPx * 0.5, sy + 3);
      ctx.moveTo(sx + barPx, sy - 5); ctx.lineTo(sx + barPx, sy + 5);
      ctx.stroke();
      ctx.font = "600 9.5px ui-monospace, Consolas, monospace";
      ctx.textAlign = "left";
      ctx.fillText("0m", sx, sy + 14);
      ctx.textAlign = "center";
      ctx.fillText("1m", sx + barPx * 0.5, sy + 14);
      ctx.textAlign = "right";
      ctx.fillText("2m SCALE", sx + barPx + 22, sy + 14);
      ctx.restore();
    }

    // North Arrow
    const nx = ox + bw + 44, ny = oy + 26;
ctx.save();
    ctx.strokeStyle = "#7dd3fc";
    ctx.fillStyle = "#7dd3fc";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(nx, ny, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(nx, ny - 10); ctx.lineTo(nx + 5, ny + 4); ctx.lineTo(nx, ny + 1); ctx.lineTo(nx - 5, ny + 4); ctx.closePath(); ctx.fill();
    ctx.font = "700 9px ui-monospace, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText("N", nx, ny - 17);
    ctx.restore();
  }

  function drawArchComponents(ox, oy, bw, bh, scale) {
    Data.COMPONENTS.filter(c => c.layer === "arch").forEach(c => {
      const cx = ox + c.nx * bw;
      const cy = oy + c.ny * bh;
      const w = Math.max(8, c.wM * scale);
      const d = Math.max(12, c.dM * scale);
      const isSel = state.selectedId === c.id;
      const isHov = state.hoverId === c.id;

  ctx.save();
      if (c.kind === "pit") {
        ctx.fillStyle = "rgba(14, 165, 233, 0.08)";
        ctx.strokeStyle = isSel || isHov ? "#fff" : "rgba(148, 163, 184, 0.55)";
        ctx.lineWidth = isSel ? 2.2 : 1.3;
        ctx.fillRect(cx - w / 2, cy - d / 2, w, d);
        ctx.strokeRect(cx - w / 2, cy - d / 2, w, d);
        // Grating hatch
        ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
        for (let x = cx - w / 2 + 10; x < cx + w / 2; x += 12) {
          ctx.beginPath(); ctx.moveTo(x, cy - d / 2); ctx.lineTo(x, cy + d / 2); ctx.stroke();
        }
      } else if (c.kind === "door") {
        ctx.fillStyle = "#22d3ee";
        ctx.fillRect(cx - 4, cy - d / 2, 8, d);
      } else {
        ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
        ctx.strokeStyle = isSel || isHov ? "#fff" : "#94a3b8";
        ctx.lineWidth = isSel ? 2.2 : 1.2;
        ctx.fillRect(cx - w / 2, cy - d / 2, w, d);
        ctx.strokeRect(cx - w / 2, cy - d / 2, w, d);
      }
      if (state.opts.labels && c.kind !== "door") {
        const shortArch = {
          "arch-pit": "OPTICAL PIT",
          "arch-carousel": "PARTS CAROUSEL",
          "arch-hvac": "HVAC / EXHAUST",
          "arch-console": "CTRL DESK"
        };
        const label = shortArch[c.id] || c.name.slice(0, 14);
        ctx.font = "700 8.5px ui-monospace, Consolas, monospace";
        ctx.textAlign = "center";
        const ly = c.id === "arch-console" ? cy + d / 2 + 12 : c.id === "arch-pit" ? cy + d / 2 + 12 : cy - d / 2 - 5;
        const tw = ctx.measureText(label).width + 6;
        ctx.fillStyle = "rgba(3, 17, 32, 0.78)";
        ctx.fillRect(cx - tw / 2, ly - 8, tw, 11);
        ctx.fillStyle = "#cbd5e1";
        ctx.fillText(label, cx, ly);
      }
      ctx.restore();
      hitTargets.push({ id: c.id, x: cx, y: cy, r: Math.max(16, Math.min(w, d) * 0.55), name: c.name, sub: c.mount });
    });
  }

  function drawNetworkTrunk(ox, oy, bw, bh) {
    const rack = Data.COMPONENTS.find(c => c.id === "net-rack");
    const rx = ox + rack.nx * bw;
    const ry = oy + rack.ny * bh;
ctx.save();
    ctx.strokeStyle = "rgba(52, 211, 153, 0.32)";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    Data.COMPONENTS.filter(c => c.layer === "sensors" || c.layer === "robotics").forEach(c => {
      if (c.kind === "gantry") return;
      const tx = ox + c.nx * bw;
      const ty = oy + c.ny * bh;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx, ty);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawMarker(c, x, y, scale) {
    // E1-E4 perimeter markers represent all 4 wall E-Stops cleanly
    if (c.id === "pwr-estop") {
      return;
    }
    const isSel = state.selectedId === c.id;
    const isHov = state.hoverId === c.id;
    const colorMap = {
      sensors: "#22d3ee",
      robotics: "#818cf8",
      power: "#f59e0b",
      network: "#34d399",
      arch: "#cbd5e1"
    };
    const col = colorMap[c.layer] || "#22d3ee";

ctx.save();
    if (c.kind === "panel") {
      const w = Math.max(12, (c.wM || 0.55) * scale);
      const d = Math.max(20, (c.dM || 0.9) * scale);
      ctx.fillStyle = "rgba(6, 20, 38, 0.92)";
      ctx.strokeStyle = isSel || isHov ? "#fff" : col;
      ctx.lineWidth = isSel ? 2.4 : 1.6;
      ctx.fillRect(x - w / 2, y - d / 2, w, d);
      ctx.strokeRect(x - w / 2, y - d / 2, w, d);
    } else if (c.kind === "robot") {
      ctx.fillStyle = "#0b1a30";
      ctx.strokeStyle = isSel || isHov ? "#fff" : col;
      ctx.lineWidth = isSel ? 2.6 : 2;
      ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
    } else if (c.kind === "safety" && c.id === "pwr-fire") {
      ctx.strokeStyle = isSel || isHov ? "#fff" : col;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6); ctx.stroke();
    } else {
      ctx.fillStyle = "#061a30";
      ctx.strokeStyle = isSel || isHov ? "#fff" : col;
      ctx.lineWidth = isSel ? 2.4 : 1.7;
      ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
    }

    const TAGS = {
      "arch-pit": "OPTICAL PIT",
      "arch-carousel": "PARTS CAROUSEL",
      "arch-hvac": "HVAC / EXHAUST",
      "arch-console": "CTRL DESK",
      "sen-lidar": "S1 LiDAR",
      "sen-thermal": "S2 IR",
      "sen-obd": "S3 CAN",
      "sen-acoustic": "S4 MIC",
      "sen-brake": "S5 BRAKE",
      "sen-tire": "S6 TIRE",
      "sen-fluid": "S7 FLUID",
      "sen-vibration": "S8 NVH",
      "rob-arm-l": "R1 ARM-L",
      "rob-arm-r": "R2 ARM-R",
      "rob-fluid": "R3 FLUID",
      "rob-tire": "R4 TIRE",
      "pwr-main": "400V",
      "pwr-hv": "HV LOCK",
      "pwr-estop": "E-STOP",
      "pwr-fire": "FIRE SUPP.",
      "net-rack": "EDGE AI",
      "net-ap": "WI-FI 6E"
    };

    if (state.opts.labels) {
      ctx.font = "700 8.5px ui-monospace, Consolas, monospace";
      const tag = TAGS[c.id] || c.name.split(" (")[0].slice(0, 12);
      ctx.fillStyle = isSel || isHov ? "#ffffff" : col;

      let lx = x;
      let ly = y + 20;
      let align = "center";

      if (c.id === "pwr-fire") {
        // Place neatly above the vehicle envelope so it never overlaps center text
        ly = y - 22;
      } else if (c.id === "net-ap" || c.ny <= 0.22) {
        ly = y - 14;
      } else if (c.ny >= 0.80) {
        ly = y + 20;
      } else if (c.nx <= 0.08) {
        lx = x + 16;
        ly = y + 3;
        align = "left";
      } else if (c.nx >= 0.92) {
        lx = x - 16;
        ly = y + 3;
        align = "right";
      }

      // Crisp dark pill halo behind text for blueprint legibility
      ctx.textAlign = align;
      const tw = ctx.measureText(tag).width + 6;
      const bx = align === "center" ? lx - tw / 2 : align === "left" ? lx - 3 : lx - tw + 3;
      ctx.fillStyle = "rgba(3, 17, 32, 0.82)";
      ctx.fillRect(bx, ly - 8, tw, 11);
      ctx.fillStyle = isSel || isHov ? "#ffffff" : "#d8ecff";
      ctx.fillText(tag, lx, ly);
    }
    ctx.restore();

    hitTargets.push({ id: c.id, x, y, r: 15, name: c.name, sub: `${c.protocol} • ${c.mount}` });
  }

  function drawElevation() {
    const { scale, ox, groundY, p } = getElevTransform();
    const bw = p.widthM * scale;
    const ceilingY = groundY - p.heightM * scale;

    // Concrete slab & ground fill
ctx.save();
    ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
    ctx.fillRect(ox - 20, groundY, bw + 40, 0.25 * scale);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ox - 24, groundY); ctx.lineTo(ox + bw + 24, groundY); ctx.stroke();

    // Recessed Optical Pit (-0.9 m)
    if (state.layers.arch) {
      const pw = 5.2 * scale;
      const pd = 0.9 * scale;
      const px = ox + (bw - pw) / 2;
      ctx.fillStyle = "rgba(14, 165, 233, 0.12)";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.6;
      ctx.fillRect(px, groundY, pw, pd);
      ctx.strokeRect(px, groundY, pw, pd);
      ctx.font = "600 9.5px ui-monospace, Consolas, monospace";
      ctx.fillStyle = "#7dd3fc";
      ctx.textAlign = "center";
      ctx.fillText("RECESSED OPTICAL PIT (−0.90 m) • FLUID SPECTROMETER + UNDERBODY IR", ox + bw / 2, groundY + pd * 0.6);
    }

    // Walls & roof beam
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(ox, ceilingY, bw, p.heightM * scale);

    // Doors (3.0 m clear opening)
    const doorH = 3.0 * scale;
    ctx.fillStyle = "rgba(34, 211, 238, 0.25)";
    ctx.fillRect(ox - 4, groundY - doorH, 8, doorH);
    ctx.fillRect(ox + bw - 4, groundY - doorH, 8, doorH);

    // Overhead Linear Sensor Gantry (z = 3.05 m)
    if (state.layers.sensors) {
      const gy = groundY - Math.min(p.heightM - 0.35, 3.05) * scale;
      const gx = ox + bw * 0.18;
      const gw = bw * 0.64;
      ctx.fillStyle = "rgba(34, 211, 238, 0.28)";
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 1.8;
      ctx.fillRect(gx, gy - 8, gw, 14);
      ctx.strokeRect(gx, gy - 8, gw, 14);
      // Scan curtain down to floor
      const grad = ctx.createLinearGradient(0, gy, 0, groundY);
      grad.addColorStop(0, "rgba(34, 211, 238, 0.28)");
      grad.addColorStop(1, "rgba(34, 211, 238, 0.0)");
      ctx.fillStyle = grad;
      ctx.fillRect(ox + bw * 0.43, gy + 6, bw * 0.14, groundY - gy - 6);
      ctx.fillStyle = "#22d3ee";
      ctx.font = "600 9px ui-monospace, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText("OVERHEAD SENSOR GANTRY (z ≈ 3.05 m)", ox + bw / 2, gy - 13);
    }

    // Fire Suppression Grid
    if (state.layers.power) {
      const fy = ceilingY + 0.18 * scale;
      ctx.strokeStyle = "rgba(245, 158, 11, 0.7)";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(ox + 20, fy); ctx.lineTo(ox + bw - 20, fy); ctx.stroke();
      for (let i = 1; i <= 5; i++) {
        const sx = ox + (bw / 6) * i;
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath(); ctx.arc(sx, fy + 4, 3, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Side profile vehicle envelope (CargoVolt E-Van: 5.6 m × 2.45 m)
    if (state.opts.vehicle) {
      const vw = 5.6 * scale;
      const vh = 2.45 * scale;
      const vx = ox + (bw - vw) / 2;
      const vy = groundY - vh;
      ctx.fillStyle = "rgba(248, 250, 252, 0.08)";
      ctx.strokeStyle = "rgba(248, 250, 252, 0.7)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      roundRect(ctx, vx, vy, vw, vh, 14);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      // wheels
      const wr = 0.36 * scale;
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "#94a3b8";
      ctx.beginPath(); ctx.arc(vx + vw * 0.22, groundY - wr, wr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(vx + vw * 0.78, groundY - wr, wr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 10px ui-monospace, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText("E-VAN ENVELOPE (5.60 × 2.45 m)", ox + bw / 2, vy + vh * 0.45);
    }

    // Side Robotic Arm silhouette (parked neatly left of E-Van envelope)
    if (state.layers.robotics) {
      const rx = ox + bw * 0.16;
      ctx.strokeStyle = "#818cf8";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(rx, groundY);
      ctx.lineTo(rx - 14, groundY - 0.9 * scale);
      ctx.lineTo(rx + 26, groundY - 1.55 * scale);
      ctx.stroke();
      ctx.fillStyle = "#818cf8";
      ctx.beginPath(); ctx.arc(rx, groundY - 4, 6, 0, Math.PI * 2); ctx.fill();
    }

    // Dimension lines
    if (state.opts.dims) {
      drawDimensionH(ox, ceilingY - 28, ox + bw, `${p.widthM.toFixed(1)} m`);
      drawDimensionV(ox - 42, ceilingY, groundY, `${p.heightM.toFixed(1)} m`);
      drawDimensionV(ox + bw + 40, groundY, groundY + 0.9 * scale, "0.9m");
    }

    ctx.fillStyle = "rgba(125,211,252,0.85)";
    ctx.font = "700 11px ui-monospace, Consolas, monospace";
    ctx.textAlign = "left";
    ctx.fillText("SECTION A–A  //  SIDE ELEVATION", ox, ceilingY - 46);
    ctx.restore();
  }

  function drawDimensionH(x1, y, x2, text) {
ctx.save();
    ctx.strokeStyle = "#38bdf8";
    ctx.fillStyle = "#bae6fd";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x1, y); ctx.lineTo(x2, y);
    ctx.moveTo(x1, y - 6); ctx.lineTo(x1, y + 6);
    ctx.moveTo(x2, y - 6); ctx.lineTo(x2, y + 6);
    ctx.stroke();
    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(text, (x1 + x2) / 2, y - 5);
    ctx.restore();
  }

  function drawDimensionV(x, y1, y2, text) {
ctx.save();
    ctx.strokeStyle = "#38bdf8";
    ctx.fillStyle = "#bae6fd";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y1); ctx.lineTo(x, y2);
    ctx.moveTo(x - 6, y1); ctx.lineTo(x + 6, y1);
    ctx.moveTo(x - 6, y2); ctx.lineTo(x + 6, y2);
    ctx.stroke();
    ctx.translate(x - 10, (y1 + y2) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function drawTitleBlock() {
    const p = preset();
    const w = 228, h = 50;
    const x = width - w - 12, y = height - h - 10;
ctx.save();
    ctx.fillStyle = "rgba(4, 16, 30, 0.88)";
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 1.1;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#e0f2fe";
    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    ctx.textAlign = "left";
    ctx.fillText("AUTOSENSE AI — BAY 01", x + 9, y + 15);
    ctx.fillStyle = "#7fa2c7";
    ctx.font = "500 9px ui-monospace, Consolas, monospace";
    ctx.fillText(`${state.view === "plan" ? "FLOOR PLAN" : "SECTION A-A"} • ${p.widthM}×${p.depthM}×${p.heightM}m`, x + 9, y + 29);
    ctx.fillText("REV 2.4  |  UNITS: METERS  |  NTS", x + 9, y + 42);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function renderKPIsAndSuitability() {
    const p = preset();
    const t = Data.computeBOMTotals(p);
    $("kpiArea").textContent = `${t.areaM2.toFixed(1)} m² · ${t.volumeM3.toFixed(0)} m³`;
    $("kpiClear").textContent = `${t.clearFrontRear.toFixed(1)}m / ${t.clearSides.toFixed(1)}m / ${t.clearHeight.toFixed(2)}m`;
    const comp = $("kpiComp");
    comp.textContent = t.compliance;
    comp.className = t.compliance === "PASS" ? "ok" : t.compliance === "TIGHT" ? "warn" : "bad";
    $("kpiPower").textContent = `${(t.peakPowerW / 1000).toFixed(1)} / ${(t.continuousW / 1000).toFixed(1)} kW`;
    $("kpiBreaker").textContent = t.recommendedBreaker;
    $("kpiCost").textContent = `$${t.totalCost.toLocaleString()}`;

    $("suitBox").innerHTML = `
      <div style="margin-bottom:5px"><b style="color:var(--text-0)">${p.name}</b></div>
      <div style="color:var(--text-2);margin-bottom:6px">${p.desc}</div>
      <div>• Front/Rear Margin: <b>${t.clearFrontRear.toFixed(2)} m</b></div>
      <div>• Left/Right Margin: <b>${t.clearSides.toFixed(2)} m</b></div>
      <div>• Overhead Clearance: <b>${t.clearHeight.toFixed(2)} m</b></div>
      <div>• Est. 3Φ Current: <b>${t.amps3Phase} A</b> → ${t.recommendedBreaker}</div>
      <div>• Recommended HVAC: <b>12 ACH</b> (~${Math.round((t.volumeM3 * 12) / 60)} m³/min)</div>`;
  }

  function renderInspector() {
    const el = $("specInspector");
    const c = Data.COMPONENTS.find(x => x.id === state.selectedId);
    if (!c) return;
    const p = preset();
    const xm = (c.nx * p.widthM).toFixed(2);
    const ym = (c.ny * p.depthM).toFixed(2);
    el.innerHTML = `
      <h3 class="spec-title">${c.name}</h3>
      <span class="spec-layer-pill">${c.layer} • ${c.id}</span>
      <div class="spec-kv">
        <span class="k">Coords (X,Y,Z)</span><span class="v">${xm}m, ${ym}m, ${c.zM.toFixed(2)}m</span>
        <span class="k">Mount / Zone</span><span class="v">${c.mount}</span>
        <span class="k">Quantity</span><span class="v">${c.qty}</span>
        <span class="k">Protocol</span><span class="v">${c.protocol}</span>
        <span class="k">Power Draw</span><span class="v">${c.powerW} W</span>
        <span class="k">Est. CapEx</span><span class="v">$${c.costUSD.toLocaleString()}</span>
        ${c.reachM ? `<span class="k">Arm Reach</span><span class="v">${c.reachM.toFixed(2)} m radius</span>` : ""}
        ${c.fovM ? `<span class="k">FoV Range</span><span class="v">${c.fovM.toFixed(1)} m</span>` : ""}
      </div>
      <div class="spec-block">
        <h4>Engineering Specification</h4>
        ${c.spec}
      </div>
      <div class="spec-block">
        <h4>Clearance Requirement</h4>
        ${c.clearance}
      </div>
      <div class="spec-block">
        <h4>Safety Interlock</h4>
        ${c.safety}
      </div>`;
  }

  function renderBOM() {
    const p = preset();
    const scaleFactor = p.id === "compact" ? 0.92 : p.id === "fleet" ? 1.18 : 1.0;
    const rows = state.bomFilter === "all"
      ? Data.COMPONENTS
      : Data.COMPONENTS.filter(c => c.layer === state.bomFilter);
    const subtotal = Math.round(rows.reduce((s, c) => s + c.costUSD, 0) * scaleFactor);
    const subW = rows.reduce((s, c) => s + c.powerW, 0);
    $("bomSummaryText").textContent = `${rows.length} items • ${(subW / 1000).toFixed(2)} kW peak • $${subtotal.toLocaleString()}`;

    $("bomBody").innerHTML = rows.map(c => `
      <tr data-id="${c.id}" class="${state.selectedId === c.id ? "selected" : ""}">
        <td style="font-family:var(--font-mono);color:var(--cyan)">${c.id}</td>
        <td><b>${c.name}</b></td>
        <td style="text-transform:uppercase;font-size:10px;color:var(--text-2)">${c.layer}</td>
        <td style="font-family:var(--font-mono)">${c.qty}</td>
        <td>${c.mount}</td>
        <td style="font-family:var(--font-mono);font-size:10.5px">${c.protocol}</td>
        <td style="font-family:var(--font-mono)">${c.powerW}</td>
        <td style="font-family:var(--font-mono)">$${Math.round(c.costUSD * scaleFactor).toLocaleString()}</td>
      </tr>`).join("");

    $("bomBody").querySelectorAll("tr").forEach(tr => {
      tr.addEventListener("click", () => {
        state.selectedId = tr.dataset.id;
        renderInspector();
        renderBOM();
        draw();
      });
    });
  }

  function renderArchFlow() {
    $("archFlow").innerHTML = Data.DATA_FLOW_NODES.map(n => `
      <div class="flow-node">
        <div class="tier">Tier ${n.tier}</div>
        <strong>${n.label}</strong>
        <span>${n.sub}</span>
      </div>`).join("");
  }

  function exportCSV() {
    const p = preset();
    const scaleFactor = p.id === "compact" ? 0.92 : p.id === "fleet" ? 1.18 : 1.0;
    const header = ["ID", "Name", "Layer", "Qty", "Mount", "Protocol", "Power_W", "Est_Cost_USD"];
    const lines = Data.COMPONENTS.map(c =>
      [c.id, `"${c.name}"`, c.layer, c.qty, `"${c.mount}"`, `"${c.protocol}"`, c.powerW, Math.round(c.costUSD * scaleFactor)].join(",")
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `autosense-bay-bom-${p.id}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function exportJSON() {
    const p = preset();
    const payload = {
      project: "AutoSense AI — Automated Sensor Garage",
      revision: "2.4",
      preset: p,
      totals: Data.computeBOMTotals(p),
      components: Data.COMPONENTS
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `autosense-bay-blueprint-${p.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function bindCanvasEvents() {
    const tooltip = $("bpTooltip");

    canvas.addEventListener("mousedown", e => {
      isDragging = true;
      didDrag = false;
      dragStart = { x: e.clientX, y: e.clientY, panX: state.panX, panY: state.panY };
      canvas.classList.add("dragging");
    });

    window.addEventListener("mouseup", () => {
      isDragging = false;
      canvas.classList.remove("dragging");
    });

    canvas.addEventListener("mousemove", e => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (isDragging) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) didDrag = true;
        state.panX = dragStart.panX + dx;
        state.panY = dragStart.panY + dy;
        draw();
        return;
      }

      // Update real-world coordinate readout
      if (state.view === "plan") {
        const { scale, ox, oy, p } = getPlanTransform();
        const xm = (mx - ox) / scale;
        const ym = (my - oy) / scale;
        $("coordReadout").textContent = (xm >= 0 && xm <= p.widthM && ym >= 0 && ym <= p.depthM)
          ? `X: ${xm.toFixed(2)} m, Y: ${ym.toFixed(2)} m`
          : "X: — m, Y: — m";
      } else {
        const { scale, ox, groundY } = getElevTransform();
        const xm = (mx - ox) / scale;
        const zm = (groundY - my) / scale;
        $("coordReadout").textContent = `X: ${xm.toFixed(2)} m, Z: ${zm.toFixed(2)} m`;
      }

      let found = null;
      for (let i = hitTargets.length - 1; i >= 0; i--) {
        const t = hitTargets[i];
        const dx = mx - t.x, dy = my - t.y;
        if (dx * dx + dy * dy <= t.r * t.r) { found = t; break; }
      }
      state.hoverId = found ? found.id : null;
      canvas.classList.toggle("hover-item", Boolean(found));
      if (found) {
        tooltip.hidden = false;
        tooltip.innerHTML = `<strong>${found.name}</strong><span>${found.sub}</span>`;
        tooltip.style.left = Math.min(mx + 14, width - 250) + "px";
        tooltip.style.top = Math.max(8, my - 10) + "px";
      } else {
        tooltip.hidden = true;
      }
      draw();
    });

    canvas.addEventListener("mouseleave", () => {
      tooltip.hidden = true;
      state.hoverId = null;
      draw();
    });

    canvas.addEventListener("click", () => {
      if (didDrag || !state.hoverId) return;
      state.selectedId = state.hoverId;
      renderInspector();
      renderBOM();
      draw();
    });

    canvas.addEventListener("wheel", e => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 1.12 : 0.9;
      state.zoom = Math.max(0.6, Math.min(2.8, state.zoom * delta));
      $("zoomLabel").textContent = `${Math.round(state.zoom * 100)}%`;
      draw();
    }, { passive: false });
  }

  function init() {
    canvas = $("bpCanvas");
    ctx = canvas.getContext("2d");

    document.querySelectorAll(".preset-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        state.presetId = btn.dataset.preset;
        document.querySelectorAll(".preset-btn").forEach(b => b.classList.toggle("active", b === btn));
        renderKPIsAndSuitability();
        renderInspector();
        renderBOM();
        draw();
      });
    });

    document.querySelectorAll("[data-layer]").forEach(chk => {
      chk.addEventListener("change", () => {
        state.layers[chk.dataset.layer] = chk.checked;
        draw();
      });
    });

    const optMap = { optDims: "dims", optFov: "fov", optReach: "reach", optVehicle: "vehicle", optLabels: "labels" };
    Object.keys(optMap).forEach(id => {
      $(id).addEventListener("change", e => {
        state.opts[optMap[id]] = e.target.checked;
        draw();
      });
    });

    document.querySelectorAll(".view-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        state.view = btn.dataset.view;
        document.querySelectorAll(".view-btn").forEach(b => b.classList.toggle("active", b === btn));
        draw();
      });
    });

    $("btnZoomIn").addEventListener("click", () => {
      state.zoom = Math.min(2.8, state.zoom * 1.18);
      $("zoomLabel").textContent = `${Math.round(state.zoom * 100)}%`;
      draw();
    });
    $("btnZoomOut").addEventListener("click", () => {
      state.zoom = Math.max(0.6, state.zoom * 0.84);
      $("zoomLabel").textContent = `${Math.round(state.zoom * 100)}%`;
      draw();
    });
    $("btnZoomReset").addEventListener("click", () => {
      state.zoom = 1; state.panX = 0; state.panY = 0;
      $("zoomLabel").textContent = "100%";
      draw();
    });

    document.querySelectorAll(".btab").forEach(btn => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.btab;
        document.querySelectorAll(".btab").forEach(b => b.classList.toggle("active", b === btn));
        $("btabBom").classList.toggle("active", target === "bom");
        $("btabArch").classList.toggle("active", target === "arch");
        $("btabSafety").classList.toggle("active", target === "safety");
      });
    });

    document.querySelectorAll(".fbtn").forEach(btn => {
      btn.addEventListener("click", () => {
        state.bomFilter = btn.dataset.bfilter;
        document.querySelectorAll(".fbtn").forEach(b => b.classList.toggle("active", b === btn));
        renderBOM();
      });
    });

    $("btnExportBomCsv").addEventListener("click", exportCSV);
    $("btnExportSpecJson").addEventListener("click", exportJSON);
    $("btnPrintBp").addEventListener("click", () => window.print());

    bindCanvasEvents();
    window.addEventListener("resize", draw);

    renderKPIsAndSuitability();
    renderInspector();
    renderBOM();
    renderArchFlow();
    draw();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
