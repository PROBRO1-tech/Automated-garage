/* AutoSense AI — Simulation, Diagnostics & Automated Resolution Engine */
(function () {
  "use strict";

  const MAX_POINTS = 60;

  class GarageEngine {
    constructor(onChange, onToast) {
      this.onChange = onChange;
      this.onToast = onToast || (() => {});
      this.speed = 1;
      this.paused = false;
      this.estop = false;
      this.fullAuto = false;
      this.viewMode = "standard";
      this.selectedType = null;
      this.selectedId = null;

      this.phase = "IDLE"; // IDLE, ENTERING, SCANNING, DIAGNOSING, ISSUES_FOUND, RESOLVING, VERIFYING, RESOLVED
      this.phaseDetail = "Awaiting automated scan command";
      this.scanProgress = 0;
      this.scanCompleted = false;
      this.carOffsetX = 0;
      this.activeRepairFaultId = null;
      this.repairQueue = [];
      this.sensorStatus = {};
      this.logs = [];
      this.reportHistory = [];

      // Telemetry ring buffers
      this.telemetry = {
        primaryA: [],
        primaryB: [],
        vibration: [],
        acoustic: [],
        current: {}
      };

      this._timer = 0;
      this._stepIndex = 0;
      this._stepElapsed = 0;
      this._teleAccum = 0;
      this._sessionStartedAt = null;
      this._sessionVerifiedAt = null;

      this.loadVehicle(window.GarageData.VEHICLES[0].id, true);
    }

    loadVehicle(vehicleId, skipAnimation) {
      const v = window.GarageData.getVehicleById(vehicleId);
      this.vehicle = v;
      this.fullAuto = false;
      this.paused = false;
      this.repairQueue = [];
      this.activeRepairFaultId = null;
      this.scanProgress = 0;
      this.scanCompleted = false;
      this._sessionStartedAt = null;
      this._sessionVerifiedAt = null;
      this.selectedType = null;
      this.selectedId = null;

      // Instantiate default faults for this vehicle
      this.faults = v.defaultFaults
        .map(id => window.GarageData.getFaultById(id))
        .filter(Boolean)
        .map(f => ({
          ...f,
          detected: false,
          status: "pending", // pending | resolving | resolved
          currentStep: -1,
          progress: 0
        }));

      this.sensorStatus = {};
      window.GarageData.SENSORS.forEach(s => {
        this.sensorStatus[s.id] = "ready";
      });

      this._resetTelemetry();

      if (skipAnimation) {
        this.carOffsetX = 0;
        this.phase = "IDLE";
        this.phaseDetail = "Vehicle positioned in Bay 01 — ready to scan";
        this.log("system", `Bay initialized with ${v.name} (${v.plate}, ${v.badge}).`);
      } else {
        this.carOffsetX = -0.65;
        this.phase = "ENTERING";
        this.phaseDetail = `Guiding ${v.name} onto sensor roller pad...`;
        this._timer = 0;
        this.log("system", `New vehicle entering bay: ${v.name} (${v.plate}).`);
      }
      this.onChange();
    }

    _resetTelemetry() {
      this.telemetry.primaryA = [];
      this.telemetry.primaryB = [];
      this.telemetry.vibration = [];
      this.telemetry.acoustic = [];
      for (let i = 0; i < 32; i++) {
        this._sampleTelemetry(true);
      }
    }

    _sampleTelemetry(silent) {
      const m = this.vehicle.baseMetrics;
      let pA = m.primaryA;
      let pB = m.primaryB;
      let vib = m.vibrationRms;
      let ac = m.acousticDb;
      let hv = m.hvVoltage;
      let aux = m.auxVoltage;
      let eff = m.efficiency;
      let soh = m.soh;
      let cool = m.coolantBar;
      let tires = {
        fl: this.vehicle.targetPsi,
        fr: this.vehicle.targetPsi,
        rl: this.vehicle.targetPsi,
        rr: this.vehicle.targetPsi
      };

      // Apply impact of unresolved faults
      this.faults.forEach(f => {
        if (f.status === "resolved") return;
        const factor = f.status === "resolving" ? Math.max(0.15, 1 - f.progress) : 1;
        const d = f.readings || {};
        if (d.primaryA) pA += d.primaryA * factor;
        if (d.primaryB) pB += d.primaryB * factor;
        if (d.vibrationRms) vib += d.vibrationRms * factor;
        if (d.acousticDb) ac += d.acousticDb * factor;
        if (d.hvVoltage) hv += d.hvVoltage * factor;
        if (d.auxVoltage) aux += d.auxVoltage * factor;
        if (d.efficiency) eff += d.efficiency * factor;
        if (d.soh) soh += d.soh * factor;
        if (d.coolantBar) cool += d.coolantBar * factor;
        if (f.tireDelta) {
          Object.keys(f.tireDelta).forEach(k => {
            tires[k] += f.tireDelta[k] * factor;
          });
        }
      });

      const jitter = (amp) => (Math.random() - 0.5) * amp;
      pA += jitter(0.6);
      pB += jitter(0.8);
      vib = Math.max(0.05, vib + jitter(0.04));
      ac = Math.max(36, ac + jitter(1.1));

      this.telemetry.primaryA.push(pA);
      this.telemetry.primaryB.push(pB);
      this.telemetry.vibration.push(vib);
      this.telemetry.acoustic.push(ac);
      if (this.telemetry.primaryA.length > MAX_POINTS) this.telemetry.primaryA.shift();
      if (this.telemetry.primaryB.length > MAX_POINTS) this.telemetry.primaryB.shift();
      if (this.telemetry.vibration.length > MAX_POINTS) this.telemetry.vibration.shift();
      if (this.telemetry.acoustic.length > MAX_POINTS) this.telemetry.acoustic.shift();

      this.telemetry.current = {
        primaryA: pA,
        primaryB: pB,
        vibration: vib,
        acoustic: ac,
        hvVoltage: hv,
        auxVoltage: aux,
        soc: m.soc,
        soh,
        efficiency: eff,
        coolantBar: cool,
        tires
      };
      if (!silent) {
        // lightweight telemetry listener hook handled by app loop
      }
    }

    log(category, message) {
      const d = new Date();
      const ts = d.toTimeString().slice(0, 8);
      this.logs.unshift({ time: ts, category, message });
      if (this.logs.length > 140) this.logs.pop();
    }

    startFullAuto() {
      if (this.estop) {
        this.onToast("Clear E-Stop safety interlock first.", "err");
        return;
      }
      this.fullAuto = true;
      this.paused = false;
      this.log("system", `Full Auto Cycle initiated for ${this.vehicle.plate}.`);
      this.startScan(false);
    }

    startScan(isVerify) {
      if (this.estop) {
        this.onToast("Cannot scan while E-Stop is engaged.", "err");
        return;
      }
      this.paused = false;
      this.scanProgress = 0;
      this._timer = 0;
      this.activeRepairFaultId = null;
      this.repairQueue = [];
      if (!isVerify && !this._sessionStartedAt) {
        this._sessionStartedAt = new Date();
      }
      this.phase = isVerify ? "VERIFYING" : "SCANNING";
      this.phaseDetail = isVerify
        ? "Re-scanning all subsystems to verify automated repairs..."
        : "Overhead gantry & 8 sensor arrays sweeping vehicle...";

      window.GarageData.SENSORS.forEach(s => {
        this.sensorStatus[s.id] = "scanning";
      });
      this.log(
        isVerify ? "verify" : "scan",
        isVerify ? "Starting post-repair verification sweep." : "Engaged 8-array automated diagnostic sweep."
      );
      this.onChange();
    }

    resolveAll() {
      if (this.estop) {
        this.onToast("Clear E-Stop interlock before resolving faults.", "err");
        return;
      }
      const pending = this.faults.filter(f => f.detected && f.status === "pending");
      if (pending.length === 0) {
        this.onToast("No unresolved faults queued.", "ok");
        return;
      }
      this.paused = false;
      this.repairQueue = pending.map(f => f.id);
      this._startNextRepair();
    }

    resolveSingle(faultId) {
      if (this.estop) {
        this.onToast("Clear E-Stop interlock before resolving faults.", "err");
        return;
      }
      const f = this.faults.find(x => x.id === faultId);
      if (!f || f.status === "resolved") return;
      this.paused = false;
      if (this.phase === "RESOLVING" && this.activeRepairFaultId !== faultId) {
        if (!this.repairQueue.includes(faultId)) this.repairQueue.push(faultId);
        this.onToast(`${f.code} added to automated repair queue.`, "ok");
        this.onChange();
        return;
      }
      this.repairQueue = [faultId];
      this._startNextRepair();
    }

    _startNextRepair() {
      if (this.repairQueue.length === 0) {
        this.activeRepairFaultId = null;
        if (this.fullAuto) {
          this.startScan(true);
        } else {
          const remaining = this.faults.filter(f => f.detected && f.status !== "resolved").length;
          this.phase = remaining === 0 ? "ISSUES_FOUND" : "ISSUES_FOUND";
          this.phaseDetail = remaining === 0
            ? "All faults resolved — click Re-Scan Verify to certify."
            : `${remaining} issue(s) remaining. Select next or click Resolve All.`;
          this.onChange();
        }
        return;
      }

      const nextId = this.repairQueue.shift();
      const fault = this.faults.find(f => f.id === nextId);
      if (!fault || fault.status === "resolved") {
        this._startNextRepair();
        return;
      }

      this.phase = "RESOLVING";
      this.activeRepairFaultId = fault.id;
      fault.status = "resolving";
      fault.currentStep = 0;
      fault.progress = 0;
      this._stepIndex = 0;
      this._stepElapsed = 0;
      this.selectedType = "fault";
      this.selectedId = fault.id;
      this.phaseDetail = `Resolving ${fault.code}: ${fault.automatedAction}`;
      this.log("repair", `[${fault.code}] Dispatched ${fault.automatedAction}.`);
      this.onChange();
    }

    injectFault(faultId) {
      const catalogFault = window.GarageData.getFaultById(faultId);
      if (!catalogFault) return false;
      if (this.faults.some(f => f.id === faultId && f.status !== "resolved")) {
        this.onToast(`${catalogFault.code} is already active on this vehicle.`, "warn");
        return false;
      }

      // Remove resolved duplicate if exists
      this.faults = this.faults.filter(f => f.id !== faultId);
      const entry = {
        ...catalogFault,
        detected: this.scanCompleted,
        status: "pending",
        currentStep: -1,
        progress: 0
      };
      this.faults.push(entry);

      if (this.scanCompleted) {
        this._updateSensorStatesFromFaults();
        if (this.phase === "RESOLVED" || this.phase === "IDLE") {
          this.phase = "ISSUES_FOUND";
          this.phaseDetail = `New fault detected: ${entry.code} (${entry.title})`;
        }
        this.selectedType = "fault";
        this.selectedId = entry.id;
      }
      this.log("diag", `Injected fault [${entry.code}] ${entry.title} for testing.`);
      this.onToast(`Injected ${entry.code}: ${entry.title}`, "warn");
      this.onChange();
      return true;
    }

    injectRandomFault() {
      const compat = window.GarageData.getFaultsForVehicleType(this.vehicle.type);
      const available = compat.filter(c => !this.faults.some(f => f.id === c.id && f.status !== "resolved"));
      if (available.length === 0) {
        this.onToast("All compatible faults are already active!", "warn");
        return;
      }
      const pick = available[Math.floor(Math.random() * available.length)];
      this.injectFault(pick.id);
    }

    togglePause() {
      if (this.estop) return;
      this.paused = !this.paused;
      this.log("system", this.paused ? "Simulation paused by operator." : "Simulation resumed.");
      this.onChange();
    }

    toggleEStop() {
      this.estop = !this.estop;
      if (this.estop) {
        this.paused = true;
        this.fullAuto = false;
        this.log("safety", "EMERGENCY STOP engaged — all robotic actuators locked safe.");
        this.onToast("Emergency Stop engaged!", "err");
      } else {
        this.paused = false;
        this.log("safety", "Safety interlock cleared — bay ready to resume.");
        this.onToast("Safety interlock cleared.", "ok");
      }
      this.onChange();
    }

    setSpeed(mult) {
      this.speed = mult;
      this.onChange();
    }

    setViewMode(mode) {
      this.viewMode = mode;
      this.onChange();
    }

    select(type, id) {
      this.selectedType = type;
      this.selectedId = id;
      this.onChange();
    }

    _updateSensorStatesFromFaults() {
      window.GarageData.SENSORS.forEach(s => {
        const hits = this.faults.filter(f => f.detected && f.status !== "resolved" && f.sensorIds.includes(s.id));
        if (hits.some(f => f.severity === "critical")) this.sensorStatus[s.id] = "fault";
        else if (hits.length > 0) this.sensorStatus[s.id] = "warning";
        else this.sensorStatus[s.id] = "nominal";
      });
    }

    computeHealthScore() {
      let score = 100;
      this.faults.forEach(f => {
        if (f.status === "resolved") return;
        if (!this.scanCompleted && !f.detected) return;
        score -= f.severity === "critical" ? 18 : 9;
      });
      return Math.max(12, Math.min(100, score));
    }

    getProgressInfo() {
      if (this.phase === "SCANNING") {
        return {
          title: "Running 8-Array Automated Sensor Sweep",
          pct: Math.round(this.scanProgress * 100),
          sub: this.scanProgress < 0.35
            ? "LiDAR geometry & wheel alignment capture..."
            : this.scanProgress < 0.7
            ? "Thermal IR & ultrasonic beamforming pass..."
            : "OBD-II/BMS freeze-frame & fluid spectral scan..."
        };
      }
      if (this.phase === "VERIFYING") {
        return {
          title: "Post-Repair Verification Sweep",
          pct: Math.round(this.scanProgress * 100),
          sub: "Re-validating sensors, torque, thermal delta & DTCs..."
        };
      }
      if (this.phase === "DIAGNOSING") {
        return {
          title: "AI Root-Cause Diagnosis Engine",
          pct: Math.min(100, Math.round((this._timer / 1.1) * 100)),
          sub: "Cross-correlating multi-sensor anomalies & building repair plan..."
        };
      }
      if (this.phase === "RESOLVING" && this.activeRepairFaultId) {
        const f = this.faults.find(x => x.id === this.activeRepairFaultId);
        if (f) {
          return {
            title: `Auto-Resolving ${f.code}: ${f.automatedAction}`,
            pct: Math.round(f.progress * 100),
            sub: f.repairSteps[Math.min(f.repairSteps.length - 1, Math.max(0, f.currentStep))]
          };
        }
      }
      return null;
    }

    tick(rawDt) {
      // Telemetry stream keeps running gently even when idle
      this._teleAccum += rawDt;
      const shouldSample = this._teleAccum >= 0.22;
      if (shouldSample) {
        this._teleAccum = 0;
        this._sampleTelemetry(false);
      }

      if (this.estop || this.paused) return shouldSample;
      const dt = rawDt * this.speed;
      let uiDirty = shouldSample;

      if (this.phase === "ENTERING") {
        this._timer += dt;
        const p = Math.min(1, this._timer / 1.6);
        const eased = 1 - Math.pow(1 - p, 3);
        this.carOffsetX = -0.65 * (1 - eased);
        if (p >= 1) {
          this.carOffsetX = 0;
          this.phase = "IDLE";
          this.phaseDetail = "Vehicle locked on pad — ready for automated scan";
          this.log("system", `${this.vehicle.plate} centered and chocked on Bay 01 pad.`);
          this.onChange();
          uiDirty = true;
        }
      } else if (this.phase === "SCANNING") {
        this.scanProgress += dt / 3.8;
        if (this.scanProgress >= 1) {
          this.scanProgress = 1;
          this.phase = "DIAGNOSING";
          this._timer = 0;
          this.phaseDetail = "Correlating sensor anomalies with AI fault rules...";
          this.log("scan", "Sweep complete. Fusing LiDAR, Thermal, Acoustic & CAN telemetry.");
          this.onChange();
          uiDirty = true;
        }
      } else if (this.phase === "DIAGNOSING") {
        this._timer += dt;
        if (this._timer >= 1.1) {
          this.scanCompleted = true;
          let count = 0;
          this.faults.forEach(f => {
            if (!f.detected) {
              f.detected = true;
              count++;
              this.log("diag", `Identified [${f.code}] ${f.title} (${f.severity.toUpperCase()}).`);
            }
          });
          this._updateSensorStatesFromFaults();
          const unresolved = this.faults.filter(f => f.status !== "resolved");
          if (unresolved.length > 0) {
            this.phase = "ISSUES_FOUND";
            this.phaseDetail = `${unresolved.length} issue(s) identified — ready for automated resolution`;
            this.selectedType = "fault";
            this.selectedId = unresolved[0].id;
            if (count > 0) {
              this.onToast(`Scan detected ${unresolved.length} issue(s) on ${this.vehicle.plate}.`, "warn");
            }
            if (this.fullAuto) {
              this.resolveAll();
            }
          } else {
            this.phase = "RESOLVED";
            this.phaseDetail = "Vehicle nominal — zero active faults detected";
            this.onToast("Zero faults found — vehicle is healthy!", "ok");
            this.fullAuto = false;
          }
          this.onChange();
          uiDirty = true;
        }
      } else if (this.phase === "RESOLVING" && this.activeRepairFaultId) {
        const f = this.faults.find(x => x.id === this.activeRepairFaultId);
        if (f) {
          const stepDur = 1.05; // seconds per robotic step at 1x
          this._stepElapsed += dt;
          const totalDur = f.repairSteps.length * stepDur;
          f.progress = Math.min(1, (this._stepIndex * stepDur + this._stepElapsed) / totalDur);
          if (this._stepElapsed >= stepDur) {
            this._stepElapsed = 0;
            this._stepIndex++;
            if (this._stepIndex >= f.repairSteps.length) {
              f.progress = 1;
              f.status = "resolved";
              f.currentStep = f.repairSteps.length - 1;
              this._updateSensorStatesFromFaults();
              this.log("repair", `[${f.code}] Resolved via ${f.automatedAction}.`);
              this.onToast(`Resolved ${f.code}: ${f.title}`, "ok");
              this._startNextRepair();
            } else {
              f.currentStep = this._stepIndex;
              this.log("repair", `[${f.code}] Step ${this._stepIndex + 1}/${f.repairSteps.length}: ${f.repairSteps[this._stepIndex]}`);
            }
          }
          uiDirty = true;
        }
      } else if (this.phase === "VERIFYING") {
        this.scanProgress += dt / 2.9;
        if (this.scanProgress >= 1) {
          this.scanProgress = 1;
          this.fullAuto = false;
          this._updateSensorStatesFromFaults();
          const remaining = this.faults.filter(f => f.status !== "resolved");
          if (remaining.length === 0) {
            this.phase = "RESOLVED";
            this._sessionVerifiedAt = new Date();
            this.phaseDetail = "All systems verified nominal — cleared for exit";
            this.log("verify", `Verification PASSED for ${this.vehicle.plate}. Health score 100%.`);
            this.onToast(`Verification passed! ${this.vehicle.name} cleared for release.`, "ok");
          } else {
            this.phase = "ISSUES_FOUND";
            this.phaseDetail = `Verification found ${remaining.length} unresolved issue(s).`;
            this.log("verify", `Verification incomplete: ${remaining.length} unresolved fault(s).`);
            this.onToast(`${remaining.length} issue(s) still require resolution.`, "warn");
          }
          this.onChange();
          uiDirty = true;
        }
      }

      return uiDirty;
    }

    buildReport() {
      const resolved = this.faults.filter(f => f.status === "resolved");
      const active = this.faults.filter(f => f.status !== "resolved");
      const totalCost = resolved.reduce((s, f) => s + f.estimatedCost, 0);
      const totalMin = resolved.reduce((s, f) => s + f.estimatedMin, 0);
      return {
        generatedAt: new Date().toISOString(),
        bay: "AutoSense AI — Automated Sensor Bay 01",
        vehicle: {
          name: this.vehicle.name,
          plate: this.vehicle.plate,
          vin: this.vehicle.vin,
          type: this.vehicle.badge,
          powertrain: this.vehicle.powertrain,
          energy: this.vehicle.energy,
          mileage: this.vehicle.mileage
        },
        phase: this.phase,
        healthScore: this.computeHealthScore(),
        verifiedAt: this._sessionVerifiedAt ? this._sessionVerifiedAt.toISOString() : null,
        summary: {
          totalFaults: this.faults.length,
          resolvedCount: resolved.length,
          activeCount: active.length,
          estimatedCostUSD: totalCost,
          estimatedServiceMinutes: totalMin
        },
        faults: this.faults.map(f => ({
          code: f.code,
          title: f.title,
          system: f.system,
          severity: f.severity,
          status: f.status,
          automatedAction: f.automatedAction,
          readingText: f.readingText,
          estimatedCost: f.estimatedCost,
          estimatedMin: f.estimatedMin
        }))
      };
    }
  }

  window.GarageEngine = GarageEngine;
})();
