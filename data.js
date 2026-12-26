/* AutoSense AI — Mixed-Fleet Vehicle, Sensor & Fault Knowledge Base (All Major Car Types) */
(function () {
  "use strict";

  const SENSORS = [
    {
      id: "lidar",
      name: "3D LiDAR & Vision Arch",
      short: "LiDAR Arch",
      type: "Optical / ToF",
      rate: "30 Hz",
      zone: "Full Body & Suspension",
      pos: { x: 0.50, y: 0.10 },
      pos3d: { x: 0.0, y: 2.35, z: -2.05 },
      spec: "±0.4 mm ride height, panel gap, camber & frame scan",
      accuracy: "99.4%"
    },
    {
      id: "thermal",
      name: "Thermal IR Gantry",
      short: "Thermal IR",
      type: "LWIR 640×512",
      rate: "25 Hz",
      zone: "Battery / Engine / Brakes",
      pos: { x: 0.50, y: 0.90 },
      pos3d: { x: 0.0, y: 2.25, z: 2.05 },
      spec: "-20 °C to 650 °C hotspot delta & coolant flow map",
      accuracy: "±0.5 °C"
    },
    {
      id: "obd",
      name: "OBD-II / CAN & BMS Bridge",
      short: "CAN / BMS",
      type: "ISO 15765 / Ethernet",
      rate: "100 Hz",
      zone: "ECU, BMS, Inverter & DTC",
      pos: { x: 0.16, y: 0.24 },
      pos3d: { x: -2.95, y: 1.55, z: -1.45 },
      spec: "Live PIDs, cell voltages, fuel trims, DTC freeze frames",
      accuracy: "Exact Digital"
    },
    {
      id: "acoustic",
      name: "Acoustic & Ultrasonic Array",
      short: "Acoustic Mic",
      type: "24-Ch Beamforming",
      rate: "48 kHz",
      zone: "Powertrain & Air/Vac Leaks",
      pos: { x: 0.16, y: 0.76 },
      pos3d: { x: -2.95, y: 1.4, z: 1.45 },
      spec: "Pinpoints bearing whine, misfire knock, hiss & cavitation",
      accuracy: "97.8%"
    },
    {
      id: "brake",
      name: "Laser Brake & Rotor Scanner",
      short: "Laser Brake",
      type: "Triangulation Laser",
      rate: "15 Hz",
      zone: "4-Corner Pads & Rotors",
      pos: { x: 0.84, y: 0.24 },
      pos3d: { x: 2.95, y: 0.55, z: -1.45 },
      spec: "Pad thickness mm, rotor runout μm, caliper drag heat",
      accuracy: "±0.08 mm"
    },
    {
      id: "tire",
      name: "Drive-Over Tire & Load Pad",
      short: "Tire Pad",
      type: "Piezo + Stereo Line",
      rate: "20 Hz",
      zone: "PSI, Tread & Corner Weight",
      pos: { x: 0.84, y: 0.76 },
      pos3d: { x: 2.95, y: 0.18, z: 1.45 },
      spec: "Auto TPMS fusion, tread depth map & alignment slip angle",
      accuracy: "±0.2 PSI"
    },
    {
      id: "fluid",
      name: "Underbody Fluid Optical Array",
      short: "Fluid Optical",
      type: "UV-Vis + Spectrometer",
      rate: "10 Hz",
      zone: "Coolant, Oil, Brake, ATF",
      pos: { x: 0.33, y: 0.90 },
      pos3d: { x: -1.35, y: 0.12, z: 2.05 },
      spec: "Spectral drip signature, glycol sheen & pressure drop",
      accuracy: "98.6%"
    },
    {
      id: "vibration",
      name: "Tri-Axial Vibration Rig",
      short: "NVH Rig",
      type: "MEMS Accelerometers",
      rate: "2 kHz",
      zone: "Chassis, Mounts & Wheels",
      pos: { x: 0.67, y: 0.90 },
      pos3d: { x: 1.35, y: 0.15, z: 2.05 },
      spec: "Harmonic FFT order tracking for imbalance & bushing play",
      accuracy: "±0.01 g"
    }
  ];

  const ROBOT_STATIONS = [
    { id: "arm_left", name: "Robotic Tool Arm L", base: { x: 0.28, y: 0.12 }, base3d: { x: -1.85, y: 0, z: -2.0 }, color: "#818cf8" },
    { id: "arm_right", name: "Robotic Tool Arm R", base: { x: 0.72, y: 0.12 }, base3d: { x: 1.85, y: 0, z: -2.0 }, color: "#22d3ee" },
    { id: "fluid_rig", name: "Fluid & Cooling Service Rig", base: { x: 0.28, y: 0.88 }, base3d: { x: -1.85, y: 0, z: 2.0 }, color: "#38bdf8" },
    { id: "tire_rig", name: "Auto-Inflate & Torque Arm", base: { x: 0.72, y: 0.88 }, base3d: { x: 1.85, y: 0, z: 2.0 }, color: "#34d399" }
  ];

  // Comprehensive 14-vehicle mixed fleet covering every major car/body class
  const VEHICLES = [
    // --- ELECTRIC VEHICLES (EV) ---
    {
      id: "ev-sedan",
      name: "Apex EV-S Touring",
      plate: "EV-9042",
      year: 2025,
      type: "ev",
      badge: "EV SEDAN",
      body: "sedan",
      color: "#2b4b72",
      vin: "5APX25AW8N0041928",
      powertrain: "Dual-Motor AWD (340 kW)",
      energy: "82 kWh NMC 800V Pack",
      mileage: "24,610 km",
      targetPsi: 38,
      baseMetrics: {
        primaryLabel: "HV Pack / Inverter Temp (°C)", primaryAName: "HV Pack", primaryBName: "Inverter",
        primaryA: 31.5, primaryB: 42.0, primaryMin: 20, primaryMax: 95, primaryUnit: "°C",
        hvVoltage: 746.4, auxVoltage: 13.8, soc: 74, soh: 97.6, efficiency: 93.8,
        vibrationRms: 0.18, acousticDb: 44.2, brakeTemp: 34, coolantBar: 2.1
      },
      defaultFaults: ["ev-cell-imbalance", "brk-drag-fr", "tire-low-rl", "thermal-coolant-air"]
    },
    {
      id: "ev-suv",
      name: "VoltRidge E-SUV Dual",
      plate: "EVS-5120",
      year: 2026,
      type: "ev",
      badge: "EV SUV",
      body: "suv",
      color: "#1e5b6e",
      vin: "5VRG26AW1P0061102",
      powertrain: "Dual-Motor AWD (390 kW)",
      energy: "98 kWh NMC 800V Pack",
      mileage: "11,420 km",
      targetPsi: 40,
      baseMetrics: {
        primaryLabel: "HV Pack / Inverter Temp (°C)", primaryAName: "HV Pack", primaryBName: "Inverter",
        primaryA: 33.2, primaryB: 44.0, primaryMin: 20, primaryMax: 95, primaryUnit: "°C",
        hvVoltage: 758.0, auxVoltage: 13.9, soc: 81, soh: 99.1, efficiency: 92.5,
        vibrationRms: 0.20, acousticDb: 45.8, brakeTemp: 35, coolantBar: 2.2
      },
      defaultFaults: ["hyb-inverter-cool", "elec-adas-radar", "tire-align-drift"]
    },
    {
      id: "ev-roadster",
      name: "Solstice EV Roadster",
      plate: "EVR-0088",
      year: 2026,
      type: "ev",
      badge: "ROADSTER",
      body: "roadster",
      color: "#0e7490",
      vin: "5SLS26RD7N0008841",
      powertrain: "Tri-Motor Torque-Vec (560 kW)",
      energy: "75 kWh Performance Pack",
      mileage: "6,240 km",
      targetPsi: 36,
      baseMetrics: {
        primaryLabel: "HV Pack / Drive Unit (°C)", primaryAName: "HV Pack", primaryBName: "Drive Unit",
        primaryA: 34.5, primaryB: 48.0, primaryMin: 20, primaryMax: 100, primaryUnit: "°C",
        hvVoltage: 790.2, auxVoltage: 13.9, soc: 68, soh: 98.8, efficiency: 94.1,
        vibrationRms: 0.22, acousticDb: 46.0, brakeTemp: 40, coolantBar: 2.4
      },
      defaultFaults: ["ev-cell-imbalance", "brk-drag-fr", "nvh-wheel-imbal"]
    },
    {
      id: "ev-pickup",
      name: "TerraVolt EV Pickup",
      plate: "EVT-3309",
      year: 2026,
      type: "ev",
      badge: "EV PICKUP",
      body: "pickup",
      color: "#334e68",
      vin: "5TVL26TK9P0033091",
      powertrain: "Quad-Motor 4×4 (620 kW)",
      energy: "131 kWh Structural Pack",
      mileage: "19,880 km",
      targetPsi: 46,
      baseMetrics: {
        primaryLabel: "HV Pack / Inverter Temp (°C)", primaryAName: "HV Pack", primaryBName: "Inverter",
        primaryA: 32.0, primaryB: 46.5, primaryMin: 20, primaryMax: 100, primaryUnit: "°C",
        hvVoltage: 412.6, auxVoltage: 13.8, soc: 63, soh: 97.9, efficiency: 89.4,
        vibrationRms: 0.27, acousticDb: 47.4, brakeTemp: 38, coolantBar: 2.3
      },
      defaultFaults: ["thermal-coolant-air", "tire-low-rl", "ev-12v-low"]
    },
    {
      id: "ev-van",
      name: "CargoVolt E-Van 350",
      plate: "FLT-2285",
      year: 2026,
      type: "ev",
      badge: "EV VAN",
      body: "van",
      color: "#3b526b",
      vin: "7CVL26LF9P0012047",
      powertrain: "Rear High-Torque E-Drive (210 kW)",
      energy: "110 kWh LFP 400V Pack",
      mileage: "68,420 km",
      targetPsi: 44,
      baseMetrics: {
        primaryLabel: "LFP Pack / Drive Unit (°C)", primaryAName: "LFP Pack", primaryBName: "Drive Unit",
        primaryA: 33.0, primaryB: 45.0, primaryMin: 20, primaryMax: 95, primaryUnit: "°C",
        hvVoltage: 404.5, auxVoltage: 13.7, soc: 49, soh: 96.4, efficiency: 90.2,
        vibrationRms: 0.25, acousticDb: 48.0, brakeTemp: 39, coolantBar: 2.0
      },
      defaultFaults: ["ev-12v-low", "tire-low-rl", "elec-adas-radar", "nvh-wheel-imbal"]
    },

    // --- HYBRID & PLUG-IN HYBRID (HEV / PHEV) ---
    {
      id: "hyb-suv",
      name: "Strata H9 Plug-In Hybrid",
      plate: "HYB-4418",
      year: 2024,
      type: "hybrid",
      badge: "PHEV SUV",
      body: "suv",
      color: "#1b4d5c",
      vin: "2STR24PH4M0187342",
      powertrain: "2.0L Turbo + E-Axle (295 kW)",
      energy: "18.5 kWh Pack + 52L Fuel",
      mileage: "41,280 km",
      targetPsi: 36,
      baseMetrics: {
        primaryLabel: "ICE Coolant / Hybrid Pack (°C)", primaryAName: "Coolant", primaryBName: "HV Pack",
        primaryA: 88.0, primaryB: 34.0, primaryMin: 25, primaryMax: 125, primaryUnit: "°C",
        hvVoltage: 388.2, auxVoltage: 14.1, soc: 58, soh: 95.1, efficiency: 87.4,
        vibrationRms: 0.34, acousticDb: 56.5, brakeTemp: 38, coolantBar: 1.5
      },
      defaultFaults: ["ice-misfire-c2", "hyb-inverter-cool", "tire-align-drift", "fluid-oil-seep"]
    },
    {
      id: "hyb-wagon",
      name: "Nordic Cross Estate PHEV",
      plate: "WGN-6104",
      year: 2025,
      type: "hybrid",
      badge: "WAGON",
      body: "wagon",
      color: "#255863",
      vin: "2NRD25WG3N0042109",
      powertrain: "2.0L Turbo + Rear E-Motor (310 kW)",
      energy: "19 kWh Pack + 60L Fuel",
      mileage: "29,110 km",
      targetPsi: 37,
      baseMetrics: {
        primaryLabel: "Coolant / HV Pack (°C)", primaryAName: "Coolant", primaryBName: "HV Pack",
        primaryA: 86.5, primaryB: 32.5, primaryMin: 25, primaryMax: 125, primaryUnit: "°C",
        hvVoltage: 394.0, auxVoltage: 14.0, soc: 62, soh: 96.3, efficiency: 88.9,
        vibrationRms: 0.29, acousticDb: 53.1, brakeTemp: 36, coolantBar: 1.6
      },
      defaultFaults: ["thermal-coolant-air", "brk-wear-fl", "elec-adas-radar"]
    },
    {
      id: "hyb-supercar",
      name: "Valkyrie R-X Mid-Hybrid",
      plate: "HYP-0911",
      year: 2026,
      type: "hybrid",
      badge: "SUPERCAR",
      body: "supercar",
      color: "#8f2d3e",
      vin: "9VLK26SC1P0000911",
      powertrain: "4.0L V8 + Twin Axial E-Motors (680 kW)",
      energy: "9.8 kWh High-C Pack + 64L",
      mileage: "4,890 km",
      targetPsi: 34,
      baseMetrics: {
        primaryLabel: "V8 Oil / E-Motor Temp (°C)", primaryAName: "V8 Oil", primaryBName: "E-Motor",
        primaryA: 94.0, primaryB: 52.0, primaryMin: 30, primaryMax: 135, primaryUnit: "°C",
        hvVoltage: 420.5, auxVoltage: 14.2, soc: 79, soh: 99.4, efficiency: 85.2,
        vibrationRms: 0.39, acousticDb: 67.2, brakeTemp: 46, coolantBar: 1.9
      },
      defaultFaults: ["hyb-inverter-cool", "brk-drag-fr", "ice-lean-bank1", "nvh-wheel-imbal"]
    },
    {
      id: "hyb-minivan",
      name: "OmniSpace M8 Hybrid",
      plate: "MPV-7812",
      year: 2025,
      type: "hybrid",
      badge: "MINIVAN",
      body: "minivan",
      color: "#365f70",
      vin: "4OMN25MV6N0078123",
      powertrain: "2.5L Atkinson + E-CVT (182 kW)",
      energy: "6.4 kWh NiMH/Li + 65L",
      mileage: "38,750 km",
      targetPsi: 38,
      baseMetrics: {
        primaryLabel: "Coolant / HV Pack (°C)", primaryAName: "Coolant", primaryBName: "HV Pack",
        primaryA: 87.2, primaryB: 31.8, primaryMin: 25, primaryMax: 120, primaryUnit: "°C",
        hvVoltage: 288.4, auxVoltage: 13.9, soc: 55, soh: 96.0, efficiency: 89.0,
        vibrationRms: 0.28, acousticDb: 52.4, brakeTemp: 35, coolantBar: 1.5
      },
      defaultFaults: ["tire-low-rl", "tire-align-drift", "fluid-oil-seep"]
    },
    {
      id: "hyb-luxsedan",
      name: "Sovereign L8 Executive",
      plate: "LUX-1005",
      year: 2025,
      type: "hybrid",
      badge: "LUX SEDAN",
      body: "sedan",
      color: "#2c3a4f",
      vin: "3SVR25LX2N0010054",
      powertrain: "3.0L I6 Turbo + 48V ISG (320 kW)",
      energy: "48V Mild Hybrid + 72L",
      mileage: "22,300 km",
      targetPsi: 36,
      baseMetrics: {
        primaryLabel: "Coolant / Oil Temp (°C)", primaryAName: "Coolant", primaryBName: "Oil Temp",
        primaryA: 89.0, primaryB: 93.0, primaryMin: 35, primaryMax: 130, primaryUnit: "°C",
        hvVoltage: 48.2, auxVoltage: 14.0, soc: 71, soh: 97.2, efficiency: 83.6,
        vibrationRms: 0.23, acousticDb: 51.0, brakeTemp: 35, coolantBar: 1.6
      },
      defaultFaults: ["ev-12v-low", "elec-adas-radar", "brk-drag-fr"]
    },

    // --- INTERNAL COMBUSTION (ICE) ---
    {
      id: "ice-hatch",
      name: "Metro Civic-R Hatchback",
      plate: "HCH-2491",
      year: 2024,
      type: "ice",
      badge: "HATCHBACK",
      body: "hatchback",
      color: "#4c3b5e",
      vin: "1MTR24HB5M0024917",
      powertrain: "1.5L Turbo I4 (148 kW)",
      energy: "47L Gasoline (Direct Inj.)",
      mileage: "34,150 km",
      targetPsi: 33,
      baseMetrics: {
        primaryLabel: "Coolant / Oil Temp (°C)", primaryAName: "Coolant", primaryBName: "Oil Temp",
        primaryA: 89.5, primaryB: 94.0, primaryMin: 60, primaryMax: 135, primaryUnit: "°C",
        hvVoltage: 0, auxVoltage: 14.1, soc: 60, soh: 94.0, efficiency: 38.4,
        vibrationRms: 0.36, acousticDb: 59.5, brakeTemp: 36, coolantBar: 1.3
      },
      defaultFaults: ["ice-lean-bank1", "tire-low-rl", "brk-wear-fl"]
    },
    {
      id: "ice-gt",
      name: "Titan V6 GT Coupe",
      plate: "GT-7701",
      year: 2023,
      type: "ice",
      badge: "COUPE GT",
      body: "coupe",
      color: "#6b3140",
      vin: "1TTN23V62K0093811",
      powertrain: "3.0L Twin-Turbo V6 (335 kW)",
      energy: "68L Gasoline (Direct Inj.)",
      mileage: "52,940 km",
      targetPsi: 35,
      baseMetrics: {
        primaryLabel: "Coolant / Oil Temp (°C)", primaryAName: "Coolant", primaryBName: "Oil Temp",
        primaryA: 90.5, primaryB: 96.0, primaryMin: 60, primaryMax: 135, primaryUnit: "°C",
        hvVoltage: 0, auxVoltage: 14.2, soc: 66, soh: 91.0, efficiency: 36.2,
        vibrationRms: 0.42, acousticDb: 63.8, brakeTemp: 41, coolantBar: 1.4
      },
      defaultFaults: ["ice-lean-bank1", "ice-misfire-c2", "brk-wear-fl", "nvh-wheel-imbal"]
    },
    {
      id: "ice-offroad",
      name: "Monolith X7 Trail 4×4",
      plate: "OFF-8840",
      year: 2024,
      type: "ice",
      badge: "4×4 SUV",
      body: "suv",
      color: "#3f5343",
      vin: "1MNL24V84M0088402",
      powertrain: "4.4L Twin-Turbo V8 4×4 (390 kW)",
      energy: "92L Gasoline",
      mileage: "47,620 km",
      targetPsi: 36,
      baseMetrics: {
        primaryLabel: "Coolant / Oil Temp (°C)", primaryAName: "Coolant", primaryBName: "Oil Temp",
        primaryA: 92.0, primaryB: 98.5, primaryMin: 60, primaryMax: 135, primaryUnit: "°C",
        hvVoltage: 0, auxVoltage: 14.0, soc: 52, soh: 92.4, efficiency: 32.8,
        vibrationRms: 0.46, acousticDb: 65.2, brakeTemp: 42, coolantBar: 1.5
      },
      defaultFaults: ["fluid-oil-seep", "tire-align-drift", "ice-misfire-c2", "ev-12v-low"]
    },
    {
      id: "ice-pickup",
      name: "IronHaul F-250 Crew 4×4",
      plate: "TRK-5521",
      year: 2023,
      type: "ice",
      badge: "PICKUP",
      body: "pickup",
      color: "#52463a",
      vin: "1IRH23PK8K0055218",
      powertrain: "3.5L Eco-V6 Twin-Turbo (300 kW)",
      energy: "98L Gasoline / Tow Spec",
      mileage: "76,340 km",
      targetPsi: 45,
      baseMetrics: {
        primaryLabel: "Coolant / Trans Temp (°C)", primaryAName: "Coolant", primaryBName: "Trans Oil",
        primaryA: 91.5, primaryB: 84.0, primaryMin: 60, primaryMax: 135, primaryUnit: "°C",
        hvVoltage: 0, auxVoltage: 14.1, soc: 44, soh: 89.5, efficiency: 31.4,
        vibrationRms: 0.49, acousticDb: 64.9, brakeTemp: 43, coolantBar: 1.6
      },
      defaultFaults: ["fluid-oil-seep", "brk-wear-fl", "nvh-wheel-imbal", "tire-low-rl"]
    }
  ];

  // Hotspot coordinates are normalized in car-local space:
  // x: -1 (rear bumper) to +1 (front bumper)
  // y: -1 (left/driver side) to +1 (right/passenger side)
  const FAULT_CATALOG = [
    {
      id: "ev-cell-imbalance", code: "P0A7F", title: "HV Battery Module #4 Cell Voltage Drift",
      system: "Battery / HV", severity: "critical", vehicleTypes: ["ev", "hybrid"],
      sensorIds: ["obd", "thermal"], hotspot: { x: -0.08, y: 0.24 }, station: "arm_left", effectType: "flash",
      symptom: "Cell group #4 lags by 112 mV under load; +9.4 °C thermal delta detected.",
      rootCause: "BMS passive balancing profile drifted after repeated DC fast-charge cycles.",
      readings: { primaryA: 12.5, efficiency: -3.2, hvVoltage: -11.4, soh: -1.8 },
      readingText: "ΔV = 112 mV (limit 35 mV) • Mod #4 = 44.0 °C",
      automatedAction: "BMS Active Balance & Firmware Patch",
      repairSteps: [
        "Isolate HV contactor check & engage bay safety ground",
        "Run targeted BMS active cell-equalization discharge cycle",
        "Flash calibrated charge-curve v4.8.2 via CAN-Ethernet",
        "Verify cell delta < 18 mV and pack temp uniformity"
      ],
      estimatedCost: 85, estimatedMin: 18
    },
    {
      id: "thermal-coolant-air", code: "P2B5A", title: "Thermal Loop Cavitation / Air Pocket",
      system: "Thermal", severity: "warning", vehicleTypes: ["ev", "hybrid"],
      sensorIds: ["thermal", "acoustic", "fluid"], hotspot: { x: 0.48, y: -0.22 }, station: "fluid_rig", effectType: "fluid",
      symptom: "Pump ultrasonic cavitation spikes and uneven front chiller plate temperature.",
      rootCause: "Trapped air pocket reducing glycol circulation velocity by 22%.",
      readings: { primaryB: 16.0, coolantBar: -0.55, acousticDb: 5.5 },
      readingText: "Flow = 7.4 L/min (spec 9.5–12) • Pressure = 1.55 bar",
      automatedAction: "Automated Vacuum Bleed & Coolant Top-Off",
      repairSteps: [
        "Dock robotic quick-connect coupler to thermal service port",
        "Pull -0.8 bar vacuum purge to evacuate entrained air",
        "Inject deaerated low-conductivity glycol to spec level",
        "Cycle pump PWM 0–100% and confirm zero cavitation noise"
      ],
      estimatedCost: 65, estimatedMin: 14
    },
    {
      id: "hyb-inverter-cool", code: "P0A93", title: "Inverter Cooling Efficiency Degraded",
      system: "Thermal", severity: "critical", vehicleTypes: ["hybrid", "ev"],
      sensorIds: ["thermal", "obd"], hotspot: { x: 0.42, y: 0.28 }, station: "fluid_rig", effectType: "fluid",
      symptom: "Inverter IGBT heatsink rising 24 °C above nominal during regen test.",
      rootCause: "Partial restriction in micro-channel heat exchanger + stale pump duty map.",
      readings: { primaryB: 21.0, efficiency: -4.1, coolantBar: -0.4 },
      readingText: "Inverter = 62 °C idle • ΔP = 0.48 bar restriction",
      automatedAction: "Reverse-Pulse Heat Exchanger Flush",
      repairSteps: [
        "Lock out HV bus & verify < 50V residual potential",
        "Attach dual-hose flush rig to inverter cooling loop",
        "Run bidirectional filtered pulse flush (12 cycles)",
        "Pressure-test loop and confirm thermal recovery curve"
      ],
      estimatedCost: 110, estimatedMin: 20
    },
    {
      id: "ice-misfire-c2", code: "P0302", title: "Cylinder #2 Ignition Misfire",
      system: "Powertrain", severity: "critical", vehicleTypes: ["ice", "hybrid"],
      sensorIds: ["obd", "acoustic", "vibration"], hotspot: { x: 0.54, y: -0.18 }, station: "arm_left", effectType: "torque",
      symptom: "Rough idle harmonics (0.85 g RMS) and intermittent knock spike on Bank 1 Cyl 2.",
      rootCause: "High-resistance ignition coil pack boot causing weak secondary spark.",
      readings: { vibrationRms: 0.48, acousticDb: 6.2, efficiency: -4.6, primaryA: 6.5 },
      readingText: "Misfire count = 19/1000 rev • Coil R = 14.8 kΩ",
      automatedAction: "Auto Coil Swap & Ignition Timing Check",
      repairSteps: [
        "De-energize ignition rail & release retention clip via gantry arm",
        "Swap Cylinder #2 coil module from automated parts carousel",
        "Torque fastener to 9.5 N·m & seat weatherproof connector",
        "Run live firing-order oscilloscope verify (0 misfires)"
      ],
      estimatedCost: 145, estimatedMin: 16
    },
    {
      id: "ice-lean-bank1", code: "P0171", title: "Fuel System Too Lean (Bank 1)",
      system: "Powertrain", severity: "warning", vehicleTypes: ["ice", "hybrid"],
      sensorIds: ["obd", "acoustic", "thermal"], hotspot: { x: 0.66, y: 0.16 }, station: "arm_right", effectType: "torque",
      symptom: "Long-term fuel trim at +18.4%; faint ultrasonic intake hiss near MAF boot.",
      rootCause: "Hairline crack / loose clamp on PCV breather hose drawing unmetered air.",
      readings: { primaryA: 8.0, efficiency: -2.8, acousticDb: 4.5 },
      readingText: "LTFT B1 = +18.4% (spec ±5%) • 39 kHz hiss @ intake",
      automatedAction: "Smoke-Test Locate & Intake Clamp Re-Torque",
      repairSteps: [
        "Inject low-pressure UV tracer smoke into intake plenum",
        "Confirm leak coordinates via optical vision arch",
        "Replace breather sleeve & torque stainless clamp to 5.2 N·m",
        "Reset adaptive fuel trims and confirm LTFT within ±2.5%"
      ],
      estimatedCost: 92, estimatedMin: 15
    },
    {
      id: "fluid-oil-seep", code: "FLUID-OIL", title: "Minor Sump Drain-Plug Oil Seep",
      system: "Fluids", severity: "warning", vehicleTypes: ["ice", "hybrid"],
      sensorIds: ["fluid", "thermal"], hotspot: { x: 0.25, y: 0.05 }, station: "fluid_rig", effectType: "fluid",
      symptom: "Spectrometer detected hydrocarbon sheen (12 mm²) beneath oil pan.",
      rootCause: "Compressed crush washer weeping under thermal expansion cycles.",
      readings: { primaryB: 7.5 },
      readingText: "Seep rate ≈ 0.4 mL/hr • Oil level 88%",
      automatedAction: "Crush Washer Swap, Torque & Oil Top-Off",
      repairSteps: [
        "Position underbody containment pan & drain-vacuum seal",
        "Install new copper crush washer & re-torque plug to 34 N·m",
        "Top off synthetic 0W-20 oil to exact laser dipstick spec",
        "Degrease pan & verify zero UV fluorescence under pressure"
      ],
      estimatedCost: 58, estimatedMin: 12
    },
    {
      id: "brk-drag-fr", code: "BRK-FR", title: "Front-Right Brake Caliper Drag",
      system: "Brakes", severity: "warning", vehicleTypes: ["ev", "hybrid", "ice"],
      sensorIds: ["brake", "thermal", "vibration"], hotspot: { x: 0.56, y: 0.72 }, station: "arm_right", effectType: "torque",
      symptom: "FR rotor 49 °C hotter than FL after roll-test; slight rotational drag torque.",
      rootCause: "Corroded caliper slide pin preventing full pad retraction after braking.",
      readings: { brakeTemp: 49, efficiency: -2.4, vibrationRms: 0.14 },
      readingText: "FR Rotor = 83 °C vs FL = 34 °C • Drag = 14 N·m",
      automatedAction: "Slide-Pin Clean, Silicone Lube & Re-Torque",
      repairSteps: [
        "Extend wheel cradle lift & remove FR wheel via torque spindle",
        "Extract & ultrasonic-clean caliper slide pins",
        "Apply high-temp ceramic silicone grease & reassemble",
        "Spin-test rotor (< 1.5 N·m drag) and re-torque lugs 140 N·m"
      ],
      estimatedCost: 78, estimatedMin: 17
    },
    {
      id: "brk-wear-fl", code: "BRK-FL", title: "Front-Left Brake Pads Below Spec",
      system: "Brakes", severity: "critical", vehicleTypes: ["ev", "hybrid", "ice"],
      sensorIds: ["brake", "acoustic"], hotspot: { x: 0.56, y: -0.72 }, station: "arm_left", effectType: "torque",
      symptom: "Laser scanner measures 2.1 mm remaining friction material on inner pad.",
      rootCause: "Accelerated pad wear approaching steel wear indicator threshold.",
      readings: { brakeTemp: 28, acousticDb: 5.0 },
      readingText: "Pad = 2.1 mm (min 3.0 mm) • Rotor runout 18 μm",
      automatedAction: "Automated Brake Pad Set Swap & Bedding",
      repairSteps: [
        "Raise FL hub & retract caliper piston with servo tool",
        "Install ceramic low-dust pad set from parts dock",
        "Measure rotor thickness & runout (< 25 μm pass)",
        "Execute automated hydraulic pressure & sensor wear reset"
      ],
      estimatedCost: 195, estimatedMin: 22
    },
    {
      id: "tire-low-rl", code: "TPMS-RL", title: "Rear-Left Tire Under-Inflation",
      system: "Tires", severity: "warning", vehicleTypes: ["ev", "hybrid", "ice"],
      sensorIds: ["tire", "lidar"], hotspot: { x: -0.58, y: -0.72 }, station: "tire_rig", effectType: "inflate",
      symptom: "Rear-left tire 7.6 PSI below placard spec; slight sidewall bulge detected.",
      rootCause: "Seasonal temperature drop + minor valve core micro-seep.",
      readings: { efficiency: -1.8, vibrationRms: 0.08 }, tireDelta: { rl: -7.6 },
      readingText: "RL = 7.6 PSI below target • Valve micro-leak checked",
      automatedAction: "Auto Valve Core Seat & Nitrogen Fill",
      repairSteps: [
        "Align robotic auto-inflator chuck onto RL valve stem",
        "Tighten Schrader valve core to 0.35 N·m & leak-check",
        "Fill dry nitrogen to exact vehicle placard target PSI",
        "Re-learn TPMS sensor baseline & confirm 0.0 PSI decay"
      ],
      estimatedCost: 22, estimatedMin: 6
    },
    {
      id: "tire-align-drift", code: "ALN-FR", title: "Front Toe Alignment Out of Spec",
      system: "Suspension", severity: "warning", vehicleTypes: ["ev", "hybrid", "ice"],
      sensorIds: ["lidar", "tire", "vibration"], hotspot: { x: 0.62, y: 0.48 }, station: "tire_rig", effectType: "inflate",
      symptom: "Inner tread edge wearing 1.4 mm faster; front toe +0.42° out of tolerance.",
      rootCause: "Pothole impact shifted tie-rod adjuster locknut slightly.",
      readings: { vibrationRms: 0.16, efficiency: -1.5 }, tireDelta: { fr: -2.1 },
      readingText: "Toe-In = +0.42° (spec ±0.10°) • Camber ok",
      automatedAction: "Laser-Guided Tie-Rod Micro-Adjustment",
      repairSteps: [
        "Lock steering wheel centered with robotic actuator",
        "Read live 3D LiDAR wheel plane vectors at 30 Hz",
        "Adjust tie-rod sleeve to 0.04° toe & torque jam nut",
        "Verify symmetric roll-tracking on drive-over pad"
      ],
      estimatedCost: 95, estimatedMin: 14
    },
    {
      id: "nvh-wheel-imbal", code: "NVH-RR", title: "Rear-Right Wheel Harmonic Imbalance",
      system: "Suspension", severity: "warning", vehicleTypes: ["ev", "hybrid", "ice"],
      sensorIds: ["vibration", "acoustic"], hotspot: { x: -0.58, y: 0.72 }, station: "tire_rig", effectType: "inflate",
      symptom: "First-order 14.2 Hz cyclic shake peaking above 90 km/h roller simulation.",
      rootCause: "Lost 20 g adhesive wheel balance weight on inner barrel.",
      readings: { vibrationRms: 0.36, acousticDb: 4.1 },
      readingText: "Peak = 0.58 g @ 14.2 Hz • Missing 20 g @ 115°",
      automatedAction: "Laser-Place Adhesive Balance Weight",
      repairSteps: [
        "Spin RR roller drum to map imbalance phase angle",
        "Clean inner rim barrel via rotary brush nozzle",
        "Apply precision 20 g zinc weight at 115° mark",
        "Re-spin verify (< 0.12 g residual vibration)"
      ],
      estimatedCost: 38, estimatedMin: 9
    },
    {
      id: "ev-12v-low", code: "B1211", title: "12V Auxiliary Battery High Internal Resistance",
      system: "Electronics", severity: "critical", vehicleTypes: ["ev", "hybrid", "ice"],
      sensorIds: ["obd"], hotspot: { x: 0.72, y: -0.26 }, station: "arm_left", effectType: "flash",
      symptom: "Aux bus sags to 10.9V during wake-up; risk of contactor/ECU boot failure.",
      rootCause: "Sulfation degradation lowering cold-cranking reserve below 48%.",
      readings: { auxVoltage: -2.1, soc: -3 },
      readingText: "12V Bus = 11.6V • ESR = 14.2 mΩ (limit 7.5 mΩ)",
      automatedAction: "12V AGM Swap & DC-DC Profile Reset",
      repairSteps: [
        "Connect memory-saver power supply to OBD-II pin 16",
        "Unclamp & swap 12V AGM module via robotic lift arm",
        "Register new battery serial & capacity in gateway ECU",
        "Load-test DC-DC converter charge rail at 13.9–14.2V"
      ],
      estimatedCost: 175, estimatedMin: 13
    },
    {
      id: "elec-adas-radar", code: "C1A42", title: "Front ADAS Radar / Camera Misalignment",
      system: "Electronics", severity: "warning", vehicleTypes: ["ev", "hybrid", "ice"],
      sensorIds: ["lidar", "obd"], hotspot: { x: 0.90, y: 0.0 }, station: "arm_right", effectType: "flash",
      symptom: "Forward radar yaw offset +2.6° causing phantom lane-keep nudges.",
      rootCause: "Minor bumper flex shifted radar bracket datum after curb bump.",
      readings: { acousticDb: 0.8 },
      readingText: "Yaw Offset = +2.6° (spec ±0.5°) • Confidence 68%",
      automatedAction: "Dynamic Target Calibration & Sensor Zero",
      repairSteps: [
        "Deploy motorized laser corner-reflector board in bay",
        "Adjust radar mounting micro-screws via optical feedback",
        "Execute CAN static + dynamic horizon calibration routine",
        "Verify yaw offset < 0.2° and target lock confidence > 98%"
      ],
      estimatedCost: 130, estimatedMin: 15
    }
  ];

  window.GarageData = {
    SENSORS,
    ROBOT_STATIONS,
    VEHICLES,
    FAULT_CATALOG,
    getVehicleById(id) { return VEHICLES.find(v => v.id === id) || VEHICLES[0]; },
    getFaultById(id) { return FAULT_CATALOG.find(f => f.id === id) || null; },
    getSensorById(id) { return SENSORS.find(s => s.id === id) || null; },
    getFaultsForVehicleType(type) { return FAULT_CATALOG.filter(f => f.vehicleTypes.includes(type)); }
  };
})();
