/* AutoSense AI — Zero-Dependency HiDPI Live Telemetry Charts */
(function () {
  "use strict";

  function resizeCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(120, Math.floor(rect.width));
    const h = Math.max(80, Math.floor(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function drawMultiLineChart(canvas, opts) {
    if (!canvas) return;
    const { ctx, w, h } = resizeCanvas(canvas);
    const pad = { top: 14, right: 10, bottom: 20, left: 36 };
    const cw = w - pad.left - pad.right;
    const ch = h - pad.top - pad.bottom;

    ctx.clearRect(0, 0, w, h);

    // Subtle grid
    const rows = 4;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    ctx.font = "10px ui-monospace, Consolas, monospace";
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    const min = opts.min;
    const max = opts.max;
    const span = Math.max(0.001, max - min);

    for (let i = 0; i <= rows; i++) {
      const y = pad.top + (ch / rows) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + cw, y);
      ctx.stroke();
      const val = max - (span / rows) * i;
      ctx.fillText(opts.formatY ? opts.formatY(val) : val.toFixed(0), pad.left - 5, y);
    }

    // Threshold line (optional)
    if (typeof opts.threshold === "number" && opts.threshold >= min && opts.threshold <= max) {
      const ty = pad.top + ((max - opts.threshold) / span) * ch;
      ctx.save();
      ctx.strokeStyle = "rgba(244, 63, 94, 0.55)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pad.left, ty);
      ctx.lineTo(pad.left + cw, ty);
      ctx.stroke();
      ctx.restore();
    }

    // Series
    opts.series.forEach(s => {
      const data = s.data;
      if (!data || data.length < 2) return;
      const stepX = cw / (opts.maxPoints - 1);
      const startIdx = Math.max(0, opts.maxPoints - data.length);

      ctx.save();
      ctx.beginPath();
      data.forEach((v, idx) => {
        const clamped = Math.max(min, Math.min(max, v));
        const x = pad.left + (startIdx + idx) * stepX;
        const y = pad.top + ((max - clamped) / span) * ch;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.stroke();

      // Soft area fill
      if (s.fill) {
        const lastX = pad.left + (startIdx + data.length - 1) * stepX;
        const firstX = pad.left + startIdx * stepX;
        ctx.lineTo(lastX, pad.top + ch);
        ctx.lineTo(firstX, pad.top + ch);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + ch);
        grad.addColorStop(0, s.fill);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
    });

    // Legend along bottom
    let lx = pad.left;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = "10px system-ui, sans-serif";
    opts.series.forEach(s => {
      ctx.fillStyle = s.color;
      ctx.fillRect(lx, h - 10, 10, 3);
      lx += 14;
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(s.label, lx, h - 8.5);
      lx += ctx.measureText(s.label).width + 14;
    });
  }

  window.TelemetryCharts = {
    drawMultiLineChart
  };
})();
