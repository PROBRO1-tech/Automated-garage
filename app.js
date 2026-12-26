/* AutoSense AI — Main UI Controller */
(function () {
  "use strict";

  const $ = id => document.getElementById(id);

  let engine;
  let renderer2d;
  let renderer3d;
  let bayDim = "3d";
  let logFilter = "all";
  let lastUiUpdate = 0;

  // Toast helper
  function showToast(message, kind) {
    const stack = $("toastStack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = "toast" + (kind ? ` ${kind}` : "");
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function populateVehicles() {
    const sel = $("vehicleSelect");
    sel.innerHTML = "";
    const groups = [
      { type: "ev", label: "⚡ Electric Vehicles (EV)" },
      { type: "hybrid", label: "◈ Hybrid & Plug-In (HEV / PHEV)" },
      { type: "ice", label: "◉ Internal Combustion (ICE)" }
    ];
    groups.forEach(g => {
      const og = document.createElement("optgroup");
      og.label = g.label;
      window.GarageData.VEHICLES.filter(v => v.type === g.type).forEach(v => {
        const opt = document.createElement("option");
        opt.value = v.id;
        opt.textContent = `${v.name} — ${v.badge} (${v.plate})`;
        og.appendChild(opt);
      });
      sel.appendChild(og);
    });
  }

  function switchSideTab(name) {
    document.querySelectorAll(".side-tab").forEach(b => {
      b.classList.toggle("active", b.dataset.side === name);
    });
    $("sideIssues").classList.toggle("active", name === "issues");
    $("sideInspector").classList.toggle("active", name === "inspector");
    $("sideVehicle").classList.toggle("active", name === "vehicle");
  }

  function switchBottomTab(name) {
    document.querySelectorAll(".bottom-tab").forEach(b => {
      b.classList.toggle("active", b.dataset.bottom === name);
    });
    $("bottomTelemetry").classList.toggle("active", name === "telemetry");
    $("bottomSensors").classList.toggle("active", name === "sensors");
    $("bottomLogs").classList.toggle("active", name === "logs");
    $("bottomReport").classList.toggle("active", name === "report");
    if (name === "telemetry") renderTelemetry();
  }

  function renderPipeline() {
    const steps = {
      enter: "pending",
      scan: "pending",
      diagnose: "pending",
      resolve: "pending",
      verify: "pending"
    };
    const p = engine.phase;
    if (p === "ENTERING") {
      steps.enter = "active";
    } else if (p === "IDLE") {
      steps.enter = "done";
    } else if (p === "SCANNING") {
      steps.enter = "done";
      steps.scan = "active";
    } else if (p === "DIAGNOSING") {
      steps.enter = "done";
      steps.scan = "done";
      steps.diagnose = "active";
    } else if (p === "ISSUES_FOUND") {
      steps.enter = "done";
      steps.scan = "done";
      const rem = engine.faults.filter(f => f.detected && f.status !== "resolved").length;
      steps.diagnose = rem > 0 ? "fault" : "done";
      if (rem === 0) steps.resolve = "done";
    } else if (p === "RESOLVING") {
      steps.enter = "done";
      steps.scan = "done";
      steps.diagnose = "done";
      steps.resolve = "active";
    } else if (p === "VERIFYING") {
      steps.enter = "done";
      steps.scan = "done";
      steps.diagnose = "done";
      steps.resolve = "done";
      steps.verify = "active";
    } else if (p === "RESOLVED") {
      Object.keys(steps).forEach(k => (steps[k] = "done"));
    }

    document.querySelectorAll(".pipe-step").forEach(el => {
      const st = steps[el.dataset.step];
      el.classList.remove("active", "done", "fault");
      if (st !== "pending") el.classList.add(st);
    });
  }

  function renderHeaderAndKPIs() {
    const v = engine.vehicle;
    $("vehicleSelect").value = v.id;
    const badge = $("vehicleBadge");
    badge.textContent = v.badge;
    badge.className = "chip " + (v.type === "ev" ? "chip-ev" : v.type === "hybrid" ? "chip-hybrid" : "chip-ice");

    const phaseLabel = $("phaseLabel");
    const phaseDetail = $("phaseDetail");
    const phaseDot = $("phaseDot");
    phaseDot.className = "phase-dot";

    if (engine.estop) {
      phaseLabel.textContent = "E-STOP ENGAGED";
      phaseDetail.textContent = "All actuators & motion locked safe";
      phaseDot.classList.add("fault");
    } else if (engine.paused) {
      phaseLabel.textContent = "PAUSED";
      phaseDetail.textContent = engine.phaseDetail;
      phaseDot.classList.add("warn");
    } else {
      phaseLabel.textContent = engine.phase.replace("_", " ");
      phaseDetail.textContent = engine.phaseDetail;
      if (engine.phase === "SCANNING" || engine.phase === "DIAGNOSING" || engine.phase === "VERIFYING" || engine.phase === "ENTERING") {
        phaseDot.classList.add("busy");
      } else if (engine.phase === "RESOLVING") {
        phaseDot.classList.add("repair");
      } else if (engine.phase === "ISSUES_FOUND") {
        const rem = engine.faults.filter(f => f.detected && f.status !== "resolved").length;
        phaseDot.classList.add(rem > 0 ? "fault" : "warn");
      }
    }

    // KPIs
    const health = engine.computeHealthScore();
    const kpiH = $("kpiHealth");
    kpiH.textContent = engine.scanCompleted ? `${health}%` : "—";
    kpiH.className = "kpi-value " + (!engine.scanCompleted ? "" : health >= 90 ? "kpi-ok" : health >= 65 ? "kpi-warn" : "kpi-fault");

    const activeCount = engine.scanCompleted ? engine.faults.filter(f => f.detected && f.status !== "resolved").length : 0;
    const resolvedCount = engine.faults.filter(f => f.status === "resolved").length;
    $("kpiFaults").textContent = activeCount;
    $("kpiResolved").textContent = resolvedCount;
    $("issuesTabCount").textContent = activeCount;

    const kpiSafe = $("kpiSafety");
    if (engine.estop) {
      kpiSafe.textContent = "E-STOP";
      kpiSafe.className = "kpi-value kpi-fault";
    } else {
      kpiSafe.textContent = engine.phase === "RESOLVING" ? "ACTIVE" : "LOCKED";
      kpiSafe.className = "kpi-value " + (engine.phase === "RESOLVING" ? "kpi-warn" : "kpi-ok");
    }

    // Action button states
    const busy = ["SCANNING", "DIAGNOSING", "VERIFYING", "ENTERING"].includes(engine.phase);
    const resolving = engine.phase === "RESOLVING";
    $("btnFullAuto").disabled = engine.estop || busy || resolving;
    $("btnScan").disabled = engine.estop || busy || resolving;
    $("btnResolveAll").disabled = engine.estop || busy || resolving || activeCount === 0;
    $("btnVerifyNow").disabled = engine.estop || busy || resolving || !engine.scanCompleted;
    $("btnPause").disabled = engine.estop || (!busy && !resolving);
    $("btnPause").textContent = engine.paused ? "▶ Resume" : "❚❚ Pause";
    $("btnEStop").classList.toggle("engaged", engine.estop);
    $("estopBanner").hidden = !engine.estop;

    // Progress pill
    const prog = engine.getProgressInfo();
    const pill = $("progressPill");
    if (prog && !engine.estop) {
      pill.hidden = false;
      $("progressTitle").textContent = prog.title;
      $("progressPct").textContent = `${prog.pct}%`;
      $("progressFill").style.width = `${prog.pct}%`;
      $("progressSub").textContent = prog.sub;
    } else {
      pill.hidden = true;
    }

    // Speed buttons
    document.querySelectorAll(".speed-btn").forEach(b => {
      b.classList.toggle("active", Number(b.dataset.speed) === engine.speed);
    });
    document.querySelectorAll(".mode-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.mode === engine.viewMode);
    });
  }

  function renderIssuesList() {
    const list = $("issuesList");
    const detected = engine.faults.filter(f => f.detected);
    const unresolved = detected.filter(f => f.status !== "resolved").length;

    if (!engine.scanCompleted && detected.length === 0) {
      $("issuesSummary").textContent = "Run a sensor sweep to identify issues.";
      list.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">◎</span>
          <strong>No scan data yet</strong>
          <p>Click <b>Full Auto Cycle</b> or <b>Run Scan</b> to sweep ${engine.vehicle.name} with all 8 sensor arrays.</p>
        </div>`;
      return;
    }

    if (detected.length === 0) {
      $("issuesSummary").textContent = "Vehicle passed all checks.";
      list.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">✓</span>
          <strong>All systems nominal</strong>
          <p>Use <b>+ Inject Fault</b> to simulate an anomaly and test automated resolution.</p>
        </div>`;
      return;
    }

    $("issuesSummary").textContent = unresolved > 0
      ? `${unresolved} active / ${detected.length} detected`
      : `All ${detected.length} resolved — verify to certify`;

    list.innerHTML = detected.map(f => {
      const isSel = engine.selectedType === "fault" && engine.selectedId === f.id;
      const cls = f.status === "resolved" ? "resolved" : f.status === "resolving" ? "resolving" : f.severity;
      const sevText = f.status === "resolved" ? "Resolved" : f.status === "resolving" ? "Resolving" : f.severity;
      const sevCls = f.status === "resolved" ? "sev-resolved" : f.status === "resolving" ? "sev-resolving" : `sev-${f.severity}`;
      const disableBtn = engine.estop || f.status !== "pending";
      return `
        <div class="issue-card ${cls} ${isSel ? "selected" : ""}" data-fault-id="${f.id}">
          <div class="issue-top">
            <span class="issue-code">${f.code} • ${f.system}</span>
            <span class="sev-pill ${sevCls}">${sevText}</span>
          </div>
          <div class="issue-title">${f.title}</div>
          <div class="issue-meta">${f.readingText}</div>
          <div class="issue-actions">
            <span class="issue-action-tag">⚙ ${f.automatedAction}</span>
            ${f.status === "pending" ? `<button class="btn-resolve-one" data-resolve-id="${f.id}" ${disableBtn ? "disabled" : ""}>Auto-Fix</button>` : ""}
          </div>
          ${f.status === "resolving" ? `
            <div class="issue-mini-progress">
              <div class="progress-track"><div class="progress-fill" style="width:${Math.round(f.progress * 100)}%"></div></div>
            </div>` : ""}
        </div>`;
    }).join("");

    list.querySelectorAll(".issue-card").forEach(card => {
      card.addEventListener("click", e => {
        if (e.target.closest(".btn-resolve-one")) return;
        engine.select("fault", card.dataset.faultId);
        switchSideTab("inspector");
      });
    });
    list.querySelectorAll(".btn-resolve-one").forEach(btn => {
      btn.addEventListener("click", e => {
        e.stopPropagation();
        engine.resolveSingle(btn.dataset.resolveId);
      });
    });
  }

  function renderInspector() {
    const el = $("inspectorContent");
    if (!engine.selectedId) {
      el.className = "inspector-empty";
      el.innerHTML = "Select a detected fault or click a sensor pod in the bay to inspect live telemetry, root-cause analysis, and robotic repair sequence.";
      return;
    }

    el.className = "insp-card";
    if (engine.selectedType === "sensor") {
      const s = window.GarageData.getSensorById(engine.selectedId);
      if (!s) return;
      const st = engine.sensorStatus[s.id] || "ready";
      const linked = engine.faults.filter(f => f.detected && f.sensorIds.includes(s.id));
      el.innerHTML = `
        <div class="insp-section">
          <h4>Sensor Array Details</h4>
          <div style="font-weight:700;font-size:13.5px;margin-bottom:6px">${s.name}</div>
          <div class="insp-kv">
            <span class="k">Status</span><span class="v">${st.toUpperCase()}</span>
            <span class="k">Modality</span><span class="v">${s.type}</span>
            <span class="k">Sample Rate</span><span class="v">${s.rate}</span>
            <span class="k">Accuracy</span><span class="v">${s.accuracy}</span>
            <span class="k">Coverage</span><span class="v">${s.zone}</span>
          </div>
          <p style="color:var(--text-2);font-size:11.5px;margin:8px 0 0">${s.spec}</p>
        </div>
        <div class="insp-section">
          <h4>Linked Detections (${linked.length})</h4>
          ${linked.length === 0
            ? `<div style="color:var(--text-2);font-size:11.5px">No anomalies reported by this sensor array.</div>`
            : linked.map(f => `<div style="font-size:11.5px;padding:4px 0;border-bottom:1px solid var(--panel-border)"><b>${f.code}</b> — ${f.title} <span style="color:var(--text-2)">(${f.status})</span></div>`).join("")}
        </div>`;
      return;
    }

    const f = engine.faults.find(x => x.id === engine.selectedId);
    if (!f) {
      el.innerHTML = "";
      return;
    }
    const sensorNames = f.sensorIds.map(id => window.GarageData.getSensorById(id)?.short || id).join(", ");
    const stepHtml = f.repairSteps.map((st, idx) => {
      let cls = "";
      let icon = "○";
      if (f.status === "resolved" || (f.status === "resolving" && idx < f.currentStep)) {
        cls = "done"; icon = "✓";
      } else if (f.status === "resolving" && idx === f.currentStep) {
        cls = "active"; icon = "⚙";
      }
      return `<li class="${cls}"><span>${icon}</span><span>${st}</span></li>`;
    }).join("");

    el.innerHTML = `
      <div class="insp-section">
        <h4>Diagnostic Finding</h4>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
          <span style="font-family:var(--font-mono);font-weight:700;color:var(--cyan)">${f.code}</span>
          <span class="sev-pill ${f.status === "resolved" ? "sev-resolved" : f.status === "resolving" ? "sev-resolving" : `sev-${f.severity}`}">${f.status === "pending" ? f.severity : f.status}</span>
        </div>
        <div style="font-weight:700;font-size:13.5px;margin-bottom:6px">${f.title}</div>
        <div class="insp-kv">
          <span class="k">System</span><span class="v">${f.system}</span>
          <span class="k">Detected By</span><span class="v">${sensorNames}</span>
          <span class="k">Evidence</span><span class="v">${f.readingText}</span>
          <span class="k">Est. Cost / Time</span><span class="v">$${f.estimatedCost} / ${f.estimatedMin} min</span>
        </div>
      </div>
      <div class="insp-section">
        <h4>AI Root-Cause Analysis</h4>
        <p style="margin:0 0 6px;font-size:11.5px;color:var(--text-1)"><b>Symptom:</b> ${f.symptom}</p>
        <p style="margin:0;font-size:11.5px;color:var(--text-2)"><b>Root Cause:</b> ${f.rootCause}</p>
      </div>
      <div class="insp-section">
        <h4>Automated Repair Sequence</h4>
        <div style="font-size:11px;color:var(--indigo);font-family:var(--font-mono);margin-bottom:6px">${f.automatedAction}</div>
        <ul class="step-list">${stepHtml}</ul>
        ${f.status === "pending" ? `<button id="btnInspFix" class="btn btn-emerald" style="width:100%;justify-content:center;margin-top:9px" ${engine.estop ? "disabled" : ""}>✓ Execute Automated Fix</button>` : ""}
      </div>`;

    const fixBtn = $("btnInspFix");
    if (fixBtn) {
      fixBtn.addEventListener("click", () => engine.resolveSingle(f.id));
    }
  }

  function renderVehicleSpec() {
    const v = engine.vehicle;
    const c = engine.telemetry.current;
    $("vehicleSpecContent").innerHTML = `
      <div class="insp-card">
        <div class="insp-section">
          <h4>Vehicle Identity</h4>
          <div style="font-weight:700;font-size:14px;margin-bottom:6px">${v.name}</div>
          <div class="insp-kv">
            <span class="k">Year / Plate</span><span class="v">${v.year} / ${v.plate}</span>
            <span class="k">VIN</span><span class="v">${v.vin}</span>
            <span class="k">Class</span><span class="v">${v.badge}</span>
            <span class="k">Mileage</span><span class="v">${v.mileage}</span>
            <span class="k">Powertrain</span><span class="v">${v.powertrain}</span>
            <span class="k">Energy System</span><span class="v">${v.energy}</span>
            <span class="k">Tire Spec</span><span class="v">${v.targetPsi} PSI</span>
          </div>
        </div>
        <div class="insp-section">
          <h4>Live Baseline Snapshot</h4>
          <div class="insp-kv">
            <span class="k">Health Score</span><span class="v">${engine.scanCompleted ? engine.computeHealthScore() + "%" : "Pending scan"}</span>
            <span class="k">${v.baseMetrics.primaryAName}</span><span class="v">${c.primaryA ? c.primaryA.toFixed(1) : "—"} °C</span>
            <span class="k">${v.baseMetrics.primaryBName}</span><span class="v">${c.primaryB ? c.primaryB.toFixed(1) : "—"} °C</span>
            <span class="k">Coolant Press</span><span class="v">${c.coolantBar ? c.coolantBar.toFixed(2) : "—"} bar</span>
            <span class="k">Efficiency</span><span class="v">${c.efficiency ? c.efficiency.toFixed(1) : "—"}%</span>
            <span class="k">12V Aux Bus</span><span class="v">${c.auxVoltage ? c.auxVoltage.toFixed(1) : "—"} V</span>
          </div>
        </div>
      </div>`;
  }

  function renderTelemetry() {
    const v = engine.vehicle;
    const m = v.baseMetrics;
    const c = engine.telemetry.current;
    if (!c.tires) return;

    $("chartTitleA").textContent = m.primaryLabel;
    $("chartValA").textContent = `${m.primaryAName}: ${c.primaryA.toFixed(1)}${m.primaryUnit} • ${m.primaryBName}: ${c.primaryB.toFixed(1)}${m.primaryUnit}`;
    window.TelemetryCharts.drawMultiLineChart($("chartPrimary"), {
      min: m.primaryMin,
      max: m.primaryMax,
      maxPoints: 60,
      threshold: v.type === "ev" ? 55 : 108,
      series: [
        { label: m.primaryAName, color: "#22d3ee", data: engine.telemetry.primaryA, fill: "rgba(34,211,238,0.18)" },
        { label: m.primaryBName, color: "#f59e0b", data: engine.telemetry.primaryB, fill: "rgba(245,158,11,0.12)" }
      ]
    });

    $("chartValB").textContent = `${c.vibration.toFixed(2)} g • ${c.acoustic.toFixed(1)} dB`;
    window.TelemetryCharts.drawMultiLineChart($("chartVibration"), {
      min: 0,
      max: 1.4,
      maxPoints: 60,
      threshold: 0.72,
      formatY: val => val.toFixed(1),
      series: [
        { label: "Vib RMS (g)", color: "#818cf8", data: engine.telemetry.vibration, fill: "rgba(129,140,248,0.18)" },
        { label: "Acoustic (dB/60)", color: "#34d399", data: engine.telemetry.acoustic.map(a => (a - 30) / 45) }
      ]
    });

    // Tire pressure cards
    $("chartValTire").textContent = `Target ${v.targetPsi} PSI`;
    const positions = [
      ["fl", "Front L"], ["fr", "Front R"],
      ["rl", "Rear L"], ["rr", "Rear R"]
    ];
    $("tireGauges").innerHTML = positions.map(([key, label]) => {
      const psi = c.tires[key];
      const delta = psi - v.targetPsi;
      const cls = Math.abs(delta) > 5 ? "crit" : Math.abs(delta) > 2 ? "warn" : "";
      return `
        <div class="tire-box ${cls}">
          <div class="tire-pos">${label}</div>
          <div class="tire-psi">${psi.toFixed(1)}</div>
          <div class="tire-sub">${delta >= 0 ? "+" : ""}${delta.toFixed(1)} PSI</div>
        </div>`;
    }).join("");

    // Electrical / Energy Bus
    $("chartValBus").textContent = v.type === "ice" ? "12V ICE Bus" : "HV + 12V Dual Bus";
    const rows = [];
    if (v.type !== "ice") {
      rows.push(["HV Pack Voltage", `${c.hvVoltage.toFixed(1)} V`]);
      rows.push(["State of Health", `${c.soh.toFixed(1)} %`]);
    } else {
      rows.push(["Thermal Eff.", `${c.efficiency.toFixed(1)} %`]);
    }
    rows.push(["12V Aux Rail", `${c.auxVoltage.toFixed(1)} V`]);
    rows.push(["Coolant Pressure", `${c.coolantBar.toFixed(2)} bar`]);
    rows.push(["State of Charge", `${c.soc} %`]);
    $("busMetrics").innerHTML = rows.map(([k, val]) => `<div class="bus-row"><span>${k}</span><strong>${val}</strong></div>`).join("");
  }

  function renderSensorMatrix() {
    $("sensorMatrix").innerHTML = window.GarageData.SENSORS.map(s => {
      const st = engine.sensorStatus[s.id] || "ready";
      const badgeCls = st === "fault" ? "sev-critical" : st === "warning" ? "sev-warning" : st === "nominal" ? "sev-resolved" : "sev-resolving";
      return `
        <div class="sensor-tile ${st}" data-sensor-id="${s.id}">
          <div class="sensor-tile-head">
            <span class="sensor-tile-name">${s.name}</span>
            <span class="sev-pill ${badgeCls}">${st}</span>
          </div>
          <div class="sensor-tile-spec">${s.spec}</div>
          <div class="sensor-tile-foot">
            <span>${s.type}</span>
            <span>${s.rate} • ${s.accuracy}</span>
          </div>
        </div>`;
    }).join("");

    $("sensorMatrix").querySelectorAll(".sensor-tile").forEach(tile => {
      tile.addEventListener("click", () => {
        engine.select("sensor", tile.dataset.sensorId);
        switchSideTab("inspector");
      });
    });
  }

  function renderLogs() {
    $("logCount").textContent = engine.logs.length;
    const filtered = logFilter === "all" ? engine.logs : engine.logs.filter(l => l.category === logFilter);
    $("logList").innerHTML = filtered.slice(0, 60).map(l => `
      <div class="log-entry">
        <span class="log-time">${l.time}</span>
        <span class="log-cat log-cat-${l.category}">${l.category}</span>
        <span>${l.message}</span>
      </div>`).join("");
  }

  function renderReport() {
    const rep = engine.buildReport();
    const verifiedBadge = rep.verifiedAt
      ? `<span class="sev-pill sev-resolved">VERIFIED PASS</span>`
      : `<span class="sev-pill sev-warning">${rep.phase}</span>`;
    $("reportContent").innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div>
          <strong style="font-size:14px">${rep.vehicle.name} (${rep.vehicle.plate})</strong>
          <div style="font-size:11px;color:var(--text-2);font-family:var(--font-mono)">VIN ${rep.vehicle.vin} • ${rep.vehicle.powertrain}</div>
        </div>
        ${verifiedBadge}
      </div>
      <div class="report-grid">
        <div class="report-stat"><div class="kpi-label">Health Score</div><div class="kpi-value kpi-ok">${engine.scanCompleted ? rep.healthScore + "%" : "—"}</div></div>
        <div class="report-stat"><div class="kpi-label">Faults Resolved</div><div class="kpi-value kpi-cyan">${rep.summary.resolvedCount} / ${rep.summary.totalFaults}</div></div>
        <div class="report-stat"><div class="kpi-label">Est. Service Time</div><div class="kpi-value">${rep.summary.estimatedServiceMinutes} min</div></div>
        <div class="report-stat"><div class="kpi-label">Est. Parts &amp; Ops</div><div class="kpi-value">$${rep.summary.estimatedCostUSD}</div></div>
      </div>
      <table class="report-table">
        <thead>
          <tr><th>Code</th><th>Issue</th><th>System</th><th>Automated Action</th><th>Status</th><th>Est.</th></tr>
        </thead>
        <tbody>
          ${rep.faults.length === 0
            ? `<tr><td colspan="6" style="color:var(--text-2)">No faults recorded.</td></tr>`
            : rep.faults.map(f => `
              <tr>
                <td style="font-family:var(--font-mono);font-weight:700">${f.code}</td>
                <td>${f.title}</td>
                <td>${f.system}</td>
                <td>${f.automatedAction}</td>
                <td><span class="sev-pill ${f.status === "resolved" ? "sev-resolved" : f.status === "resolving" ? "sev-resolving" : `sev-${f.severity}`}">${f.status}</span></td>
                <td style="font-family:var(--font-mono)">$${f.estimatedCost}</td>
              </tr>`).join("")}
        </tbody>
      </table>`;
  }

  function renderAllUI() {
    if (!engine) return;
    renderPipeline();
    renderHeaderAndKPIs();
    renderIssuesList();
    renderInspector();
    renderVehicleSpec();
    renderSensorMatrix();
    renderLogs();
    renderReport();
    renderTelemetry();
  }

  function openFaultModal() {
    const compat = window.GarageData.getFaultsForVehicleType(engine.vehicle.type);
    const body = $("faultCatalogList");
    body.innerHTML = compat.map(f => {
      const exists = engine.faults.some(x => x.id === f.id && x.status !== "resolved");
      return `
        <button class="fault-option" data-inject-id="${f.id}" ${exists ? "disabled" : ""}>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">
            <span style="font-family:var(--font-mono);font-weight:700;color:var(--cyan);font-size:11px">${f.code}</span>
            <span class="sev-pill sev-${f.severity}">${exists ? "Active" : f.severity}</span>
          </div>
          <div style="font-weight:700;font-size:12px;margin-bottom:2px">${f.title}</div>
          <div style="font-size:10.5px;color:var(--text-2)">${f.system} • ${f.automatedAction}</div>
        </button>`;
    }).join("");

    body.querySelectorAll(".fault-option").forEach(btn => {
      btn.addEventListener("click", () => {
        if (engine.injectFault(btn.dataset.injectId)) {
          btn.disabled = true;
          const pill = btn.querySelector(".sev-pill");
          if (pill) pill.textContent = "Active";
        }
      });
    });
    $("faultModal").hidden = false;
  }

  function exportJsonReport() {
    const rep = engine.buildReport();
    const blob = new Blob([JSON.stringify(rep, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `autosense-report-${rep.vehicle.plate.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Service report JSON exported.", "ok");
  }

  function init() {
    populateVehicles();
    engine = new window.GarageEngine(() => renderAllUI(), showToast);

    const tooltip = $("bayTooltip");
    const callbacks = {
      onHover(target, mx, my) {
        if (!target) {
          tooltip.hidden = true;
          return;
        }
        tooltip.hidden = false;
        tooltip.innerHTML = `<strong>${target.title}</strong><span>${target.subtitle}</span>`;
        tooltip.style.left = Math.min(mx + 14, $("bayStage").clientWidth - 250) + "px";
        tooltip.style.top = Math.max(10, my - 12) + "px";
      },
      onSelect(target) {
        engine.select(target.type, target.id);
        switchSideTab("inspector");
      }
    };
    renderer2d = new window.BayRenderer($("bayCanvas"), callbacks);
    renderer3d = new window.Bay3DRenderer($("bayCanvas"), callbacks);
    renderer2d.active = bayDim === "2d";
    renderer3d.active = bayDim === "3d";
    $("camPresets").hidden = bayDim !== "3d";

    // Wire 2D / 3D toggle & camera presets
    document.querySelectorAll(".dim-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        bayDim = btn.dataset.dim;
        renderer2d.active = bayDim === "2d";
        renderer3d.active = bayDim === "3d";
        document.querySelectorAll(".dim-btn").forEach(b => b.classList.toggle("active", b === btn));
        $("camPresets").hidden = bayDim !== "3d";
        tooltip.hidden = true;
      });
    });

    document.querySelectorAll(".cam-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        renderer3d.setPreset(btn.dataset.cam);
        document.querySelectorAll(".cam-btn").forEach(b => b.classList.toggle("active", b === btn));
      });
    });

    // Wire events
    $("vehicleSelect").addEventListener("change", e => {
      engine.loadVehicle(e.target.value, false);
    });
    $("btnFullAuto").addEventListener("click", () => engine.startFullAuto());
    $("btnScan").addEventListener("click", () => engine.startScan(false));
    $("btnResolveAll").addEventListener("click", () => engine.resolveAll());
    $("btnVerifyNow").addEventListener("click", () => engine.startScan(true));
    $("btnPause").addEventListener("click", () => engine.togglePause());
    $("btnResetBay").addEventListener("click", () => engine.loadVehicle(engine.vehicle.id, true));
    $("btnEStop").addEventListener("click", () => engine.toggleEStop());
    $("btnReleaseEStop").addEventListener("click", () => engine.toggleEStop());

    $("btnInjectFault").addEventListener("click", openFaultModal);
    $("btnCloseModal").addEventListener("click", () => ($("faultModal").hidden = true));
    $("btnDoneModal").addEventListener("click", () => ($("faultModal").hidden = true));
    $("btnInjectRandom").addEventListener("click", () => {
      engine.injectRandomFault();
      openFaultModal();
    });
    $("faultModal").addEventListener("click", e => {
      if (e.target.id === "faultModal") $("faultModal").hidden = true;
    });

    $("btnExportJson").addEventListener("click", exportJsonReport);
    $("btnPrintReport").addEventListener("click", () => {
      switchBottomTab("report");
      setTimeout(() => window.print(), 120);
    });
    $("btnClearLogs").addEventListener("click", () => {
      engine.logs = [];
      renderLogs();
    });

    document.querySelectorAll(".speed-btn").forEach(b => {
      b.addEventListener("click", () => engine.setSpeed(Number(b.dataset.speed)));
    });
    document.querySelectorAll(".mode-btn").forEach(b => {
      b.addEventListener("click", () => engine.setViewMode(b.dataset.mode));
    });
    document.querySelectorAll(".side-tab").forEach(b => {
      b.addEventListener("click", () => switchSideTab(b.dataset.side));
    });
    document.querySelectorAll(".bottom-tab").forEach(b => {
      b.addEventListener("click", () => switchBottomTab(b.dataset.bottom));
    });
    document.querySelectorAll(".filter-btn").forEach(b => {
      b.addEventListener("click", () => {
        logFilter = b.dataset.filter;
        document.querySelectorAll(".filter-btn").forEach(x => x.classList.toggle("active", x === b));
        renderLogs();
      });
    });

    // Keyboard shortcuts
    window.addEventListener("keydown", e => {
      if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT") return;
      const k = e.key.toLowerCase();
      if (k === " ") { e.preventDefault(); engine.togglePause(); }
      else if (k === "s") engine.startScan(false);
      else if (k === "r") engine.resolveAll();
      else if (k === "e") engine.toggleEStop();
    });

    window.addEventListener("resize", () => renderTelemetry());

    renderAllUI();

    // Main animation loop
    let prev = performance.now();
    let lastPhase = engine.phase;
    function frame(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      const dirty = engine.tick(dt);
      if (bayDim === "3d") {
        renderer3d.render(engine, now);
      } else {
        renderer2d.render(engine, now);
      }
      if (engine.phase !== lastPhase) {
        lastPhase = engine.phase;
        renderAllUI();
      } else if (dirty && now - lastUiUpdate > 160) {
        lastUiUpdate = now;
        if ($("bottomTelemetry").classList.contains("active")) {
          renderTelemetry();
        }
        if (engine.phase === "SCANNING" || engine.phase === "VERIFYING" || engine.phase === "DIAGNOSING" || engine.phase === "RESOLVING") {
          renderHeaderAndKPIs();
          renderIssuesList();
          if (engine.selectedType === "fault") renderInspector();
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
