/* AutoSense AI — Blueprint Engineering Data, Coordinates & BOM */
(function () {
  "use strict";

  const BAY_PRESETS = {
    compact: {
      id: "compact",
      name: "Compact Single Bay",
      widthM: 10.0,
      depthM: 6.0,
      heightM: 3.4,
      desc: "Tight urban retrofit for sedans & compact EVs."
    },
    standard: {
      id: "standard",
      name: "Standard Sensor Bay (Recommended)",
      widthM: 12.0,
      depthM: 7.5,
      heightM: 3.8,
      desc: "Full clearance for sedans, SUVs, GT coupes & E-Vans with 4 robotic arms."
    },
    fleet: {
      id: "fleet",
      name: "Extended Fleet / Commercial Bay",
      widthM: 15.0,
      depthM: 9.0,
      heightM: 4.4,
      desc: "High-roof commercial EVs, dual parts carousel & staging apron."
    }
  };

  // All positions are normalized (nx, ny) within the interior bay footprint (0..1),
  // so resizing presets scales wall-mounted equipment intelligently!
  // heightM is Z elevation above floor (negative = recessed pit).
  const COMPONENTS = [
    // === ARCHITECTURE & STRUCTURE ===
    {
      id: "arch-door-in",
      name: "High-Speed Entry Roll-Up Door",
      layer: "arch",
      kind: "door",
      nx: 0.0, ny: 0.50, wM: 0.35, dM: 3.4, zM: 3.0,
      powerW: 750,
      costUSD: 4200,
      qty: 1,
      protocol: "Modbus TCP / Safety PLC",
      mount: "West Wall Center",
      clearance: "0.8 m apron + dual light curtain",
      spec: "Insulated rapid-acting door (1.4 m/s) interlocked with bay presence & E-Stop relays.",
      safety: "Auto-reverse edge sensor + photoelectric curtain stops close within 40 ms."
    },
    {
      id: "arch-door-out",
      name: "High-Speed Exit Roll-Up Door",
      layer: "arch",
      kind: "door",
      nx: 1.0, ny: 0.50, wM: 0.35, dM: 3.4, zM: 3.0,
      powerW: 750,
      costUSD: 4200,
      qty: 1,
      protocol: "Modbus TCP / Safety PLC",
      mount: "East Wall Center",
      clearance: "Clear exit lane until VERIFY=PASS",
      spec: "Drive-through exit door released automatically only after post-repair verification passes.",
      safety: "Interlocked with vehicle lock chocks and HV isolation check."
    },
    {
      id: "arch-pit",
      name: "Recessed Underbody Optical Pit",
      layer: "arch",
      kind: "pit",
      nx: 0.50, ny: 0.50, wM: 5.2, dM: 1.25, zM: -0.9,
      powerW: 240,
      costUSD: 8600,
      qty: 1,
      protocol: "Drain + Sump Float Sensor",
      mount: "Bay Centerline Floor",
      clearance: "Load-rated steel grating (4.5 t/axle)",
      spec: "Sealed shallow pit housing fluid spectrometer, underbody thermal IR & drainage trough.",
      safety: "Oil-water separator, sump float alarm & explosion-proof LED strips."
    },
    {
      id: "arch-carousel",
      name: "Automated Parts Carousel",
      layer: "arch",
      kind: "zone",
      nx: 0.14, ny: 0.11, wM: 2.2, dM: 0.95, zM: 2.2,
      powerW: 600,
      costUSD: 14500,
      qty: 1,
      protocol: "OPC-UA / REST",
      mount: "North-West Wall Alcove",
      clearance: "1.0 m robotic pick aisle",
      spec: "Vertical indexed storage for ignition coils, brake pads, 12V AGMs, clamps, weights & washers.",
      safety: "RFID inventory verification & interlocked pick shutter."
    },
    {
      id: "arch-hvac",
      name: "HVAC & Exhaust Extraction Hood",
      layer: "arch",
      kind: "zone",
      nx: 0.85, ny: 0.11, wM: 2.1, dM: 0.9, zM: 3.3,
      powerW: 2200,
      costUSD: 7800,
      qty: 1,
      protocol: "BACnet / Relay",
      mount: "North-East Ceiling / Wall",
      clearance: "Minimum 12 ACH airflow",
      spec: "HEPA + active-carbon exhaust extraction for ICE idle tests, VOC fumes & thermal stability.",
      safety: "Auto-boosts to 100% if CO > 25 ppm or smoke/aerosol detected."
    },
    {
      id: "arch-console",
      name: "Operator Supervisory Desk",
      layer: "arch",
      kind: "zone",
      nx: 0.86, ny: 0.89, wM: 2.0, dM: 0.85, zM: 1.05,
      powerW: 350,
      costUSD: 3400,
      qty: 1,
      protocol: "HTTPS / WebSocket",
      mount: "South-East Corner",
      clearance: "Direct line of sight to Bay 01",
      spec: "Dual-display control console hosting AutoSense AI dashboard, E-Stop pendant & report printer.",
      safety: "Outside robotic arm maximum sweep envelope."
    },

    // === SENSORS & OVERHEAD GANTRY ===
    {
      id: "sen-gantry",
      name: "Overhead Linear Sensor Gantry",
      layer: "sensors",
      kind: "gantry",
      nx: 0.50, ny: 0.50, wM: 7.4, dM: 4.8, zM: 3.05,
      powerW: 900,
      costUSD: 16800,
      qty: 1,
      protocol: "EtherCAT (1 kHz)",
      mount: "Dual Ceiling Rails",
      clearance: "2.65 m under-bridge vertical clearance",
      spec: "Belt-driven dual-rail aluminum bridge sweeping LiDAR, vision cameras & top IR bar over vehicle.",
      safety: "Encoder soft-limits, magnetic home switches & servo torque collision stop."
    },
    {
      id: "sen-lidar",
      name: "3D LiDAR & Vision Arch",
      layer: "sensors",
      kind: "sensor",
      nx: 0.50, ny: 0.14, zM: 2.85, fovM: 4.2,
      powerW: 85,
      costUSD: 5200,
      qty: 1,
      protocol: "GigE Vision / PoE+",
      mount: "Overhead Gantry Bridge",
      clearance: "Unobstructed optical line of sight",
      spec: "Solid-state 3D ToF LiDAR + 12 MP stereo cameras; ±0.4 mm ride height, panel gap & camber.",
      safety: "Class 1 eye-safe 905 nm laser."
    },
    {
      id: "sen-thermal",
      name: "Thermal IR Gantry (Dual LWIR)",
      layer: "sensors",
      kind: "sensor",
      nx: 0.50, ny: 0.86, zM: 2.6, fovM: 4.0,
      powerW: 60,
      costUSD: 6400,
      qty: 2,
      protocol: "GigE Vision / RTSP",
      mount: "Bridge + Recessed Pit",
      clearance: "Direct line to pack/engine/rotors",
      spec: "640×512 uncooled microbolometer (-20 °C to 650 °C, ±0.5 °C) for delta-T hotspot mapping.",
      safety: "Passive optical sensor (no radiation emission)."
    },
    {
      id: "sen-obd",
      name: "Wireless OBD-II / CAN & BMS Bridge",
      layer: "sensors",
      kind: "sensor",
      nx: 0.24, ny: 0.26, zM: 1.6, fovM: 2.8,
      powerW: 35,
      costUSD: 1900,
      qty: 1,
      protocol: "ISO 15765 / DoIP / MQTT",
      mount: "North-West Drop Mast",
      clearance: "Magnetic dock reel near driver door",
      spec: "Auto-tethered CAN-FD / DoIP dongle reading live PIDs, HV cell voltages, fuel trims & DTCs.",
      safety: "Galvanic 2.5 kV isolation protects bay compute from vehicle spikes."
    },
    {
      id: "sen-acoustic",
      name: "Acoustic & Ultrasonic Array",
      layer: "sensors",
      kind: "sensor",
      nx: 0.24, ny: 0.74, zM: 1.4, fovM: 3.1,
      powerW: 25,
      costUSD: 2800,
      qty: 1,
      protocol: "PoE Audio / UDP",
      mount: "South-West Pedestal",
      clearance: "Isolated on rubber anti-vib mount",
      spec: "24-channel beamforming MEMS array (48 kHz) localizing misfires, bearing whine & vac leaks.",
      safety: "Passive sensing."
    },
    {
      id: "sen-brake",
      name: "Laser Brake & Rotor Scanner",
      layer: "sensors",
      kind: "sensor",
      nx: 0.76, ny: 0.26, zM: 0.45, fovM: 2.6,
      powerW: 55,
      costUSD: 4600,
      qty: 4,
      protocol: "EtherCAT / PoE",
      mount: "4-Corner Floor Rail Pods",
      clearance: "Retracts flush during drive-in",
      spec: "Triangulation laser sensors measuring pad thickness (±0.08 mm) and rotor runout (μm).",
      safety: "Class 2 laser shuttered while vehicle enters."
    },
    {
      id: "sen-tire",
      name: "Drive-Over Tire & Load Pad",
      layer: "sensors",
      kind: "sensor",
      nx: 0.76, ny: 0.74, zM: 0.0, fovM: 2.4,
      powerW: 110,
      costUSD: 9200,
      qty: 1,
      protocol: "RS-485 / Modbus TCP",
      mount: "Flush Floor Wheel Pads",
      clearance: "4.5 t per-axle load rating",
      spec: "Piezo weigh-in-motion + stereo line laser for tread depth, PSI fusion & slip-angle alignment.",
      safety: "Anti-slip diamond-plate border."
    },
    {
      id: "sen-fluid",
      name: "Underbody Fluid Optical Array",
      layer: "sensors",
      kind: "sensor",
      nx: 0.37, ny: 0.86, zM: -0.35, fovM: 2.3,
      powerW: 45,
      costUSD: 3700,
      qty: 1,
      protocol: "USB3 / Edge Bridge",
      mount: "Inside Optical Pit Rail",
      clearance: "Sealed IP67 sapphire window",
      spec: "UV-Vis spectrometer distinguishing coolant, engine oil, brake fluid & ATF sheen drips.",
      safety: "IP67 washdown enclosure."
    },
    {
      id: "sen-vibration",
      name: "Tri-Axial Chassis Vibration Rig",
      layer: "sensors",
      kind: "sensor",
      nx: 0.63, ny: 0.86, zM: -0.1, fovM: 2.5,
      powerW: 180,
      costUSD: 5400,
      qty: 1,
      protocol: "EtherCAT (2 kHz FFT)",
      mount: "Wheel Roller Dyno Mounts",
      clearance: "Dynamic roller speed 0–110 km/h",
      spec: "MEMS tri-axial accelerometers performing harmonic order tracking for imbalance & bushing play.",
      safety: "Automatic wheel chock engagement prior to spin test."
    },

    // === ROBOTIC REPAIR STATIONS ===
    {
      id: "rob-arm-l",
      name: "Robotic Tool Arm L (6-DOF)",
      layer: "robotics",
      kind: "robot",
      nx: 0.34, ny: 0.17, zM: 0.0, reachM: 2.35,
      powerW: 3200,
      costUSD: 34000,
      qty: 1,
      protocol: "EtherCAT / ROS 2",
      mount: "North-West Floor Turret",
      clearance: "2.35 m working envelope + cobot torque limit",
      spec: "Collaborative 6-axis arm (20 kg payload) for coil swap, BMS tether, 12V AGM & brake service.",
      safety: "Dual-channel torque sensing, SIL-3 safe speed zone."
    },
    {
      id: "rob-arm-r",
      name: "Robotic Tool Arm R (6-DOF)",
      layer: "robotics",
      kind: "robot",
      nx: 0.66, ny: 0.17, zM: 0.0, reachM: 2.35,
      powerW: 3200,
      costUSD: 34000,
      qty: 1,
      protocol: "EtherCAT / ROS 2",
      mount: "North-East Floor Turret",
      clearance: "2.35 m working envelope + cobot torque limit",
      spec: "Paired 6-axis arm for caliper slide pins, intake clamps, ADAS target board & torque spindle.",
      safety: "Anti-collision mutual-exclusion zone with Arm L."
    },
    {
      id: "rob-fluid",
      name: "Fluid & Cooling Service Rig",
      layer: "robotics",
      kind: "robot",
      nx: 0.34, ny: 0.83, zM: 0.0, reachM: 2.1,
      powerW: 1850,
      costUSD: 19500,
      qty: 1,
      protocol: "OPC-UA / Modbus TCP",
      mount: "South-West Service Dock",
      clearance: "Spill-berm containment tray",
      spec: "Closed-loop vacuum-bleed coolant flush, oil top-off & UV leak tracer station (-0.8 bar).",
      safety: "Secondary 110% containment & drip float shutoff."
    },
    {
      id: "rob-tire",
      name: "Auto-Inflate, Torque & Balance Arm",
      layer: "robotics",
      kind: "robot",
      nx: 0.66, ny: 0.83, zM: 0.0, reachM: 2.2,
      powerW: 1400,
      costUSD: 17200,
      qty: 1,
      protocol: "EtherCAT / OPC-UA",
      mount: "South-East Service Dock",
      clearance: "Integrated dry N₂ generator line",
      spec: "Automated valve-core setter, nitrogen fill (±0.1 PSI), tie-rod adjuster & zinc balance placer.",
      safety: "Pressure-relief valve capped at 5.0 bar."
    },

    // === POWER, HV & SAFETY ===
    {
      id: "pwr-main",
      name: "Main 400V 3-Phase Distribution Panel",
      layer: "power",
      kind: "panel",
      nx: 0.04, ny: 0.22, wM: 0.55, dM: 1.05, zM: 1.5,
      powerW: 0,
      costUSD: 6200,
      qty: 1,
      protocol: "Power Meter Modbus",
      mount: "West Wall North",
      clearance: "1.1 m arc-flash service front",
      spec: "63A 3-Phase service entrance feeding robotic arms, HVAC, dyno rollers & 48V/24V DC rails.",
      safety: "Type B RCD/GFCI protection for EV/inverter equipment."
    },
    {
      id: "pwr-hv",
      name: "EV HV Lockout & Grounding Station",
      layer: "power",
      kind: "panel",
      nx: 0.04, ny: 0.78, wM: 0.55, dM: 0.85, zM: 1.4,
      powerW: 40,
      costUSD: 3100,
      qty: 1,
      protocol: "Hardwired SIL-3",
      mount: "West Wall South",
      clearance: "Insulated rescue hook & Class 0 gloves rack",
      spec: "Equipotential bonding bar, HV service-disconnect padlock station & thermal runaway monitor.",
      safety: "Monitors bay for HF/electrolyte off-gas & pack temp > 70 °C."
    },
    {
      id: "pwr-estop",
      name: "Wall E-Stop Pushbutton Nodes (×4)",
      layer: "power",
      kind: "safety",
      nx: 0.96, ny: 0.24, zM: 1.25,
      powerW: 10,
      costUSD: 1400,
      qty: 4,
      protocol: "Hardwired Dual-Channel Safety PLC",
      mount: "4 Bay Corners + Console",
      clearance: "Unobstructed 1.25 m height",
      spec: "Mushroom latching Emergency Stop buttons wired directly to STO (Safe Torque Off) relays.",
      safety: "Hardwired Category 4 / PLe — independent of software."
    },
    {
      id: "pwr-fire",
      name: "Clean-Agent + EV Deluge Fire System",
      layer: "power",
      kind: "safety",
      nx: 0.50, ny: 0.50, zM: 3.65,
      powerW: 30,
      costUSD: 11200,
      qty: 1,
      protocol: "FACP Dry Contact",
      mount: "Overhead Ceiling Grid",
      clearance: "Full 90 m² coverage",
      spec: "FK-5-1-12 clean-agent suppression for electronics + underbody water-mist lance stub for EV pack.",
      safety: "Triggered by multi-spectrum IR flame + thermal rate-of-rise."
    },

    // === NETWORK & COMPUTE ===
    {
      id: "net-rack",
      name: "Edge AI Compute & Safety PLC Rack",
      layer: "network",
      kind: "panel",
      nx: 0.96, ny: 0.72, wM: 0.65, dM: 0.90, zM: 1.6,
      powerW: 1150,
      costUSD: 18500,
      qty: 1,
      protocol: "10GbE / MQTT / OPC-UA / CAN",
      mount: "East Wall South",
      clearance: "Rear filtered intake, UPS backed",
      spec: "Dual-GPU inference server (local rule engine + vision/acoustic ML), 24-port PoE+ & SIL-3 PLC.",
      safety: "3 kVA online UPS keeps PLC & sensors alive during outages."
    },
    {
      id: "net-ap",
      name: "Industrial Wi-Fi 6E & Telemetry AP",
      layer: "network",
      kind: "net",
      nx: 0.50, ny: 0.05, zM: 3.4,
      powerW: 25,
      costUSD: 950,
      qty: 1,
      protocol: "2.5GbE PoE+ / TLS 1.3",
      mount: "North Center Ceiling",
      clearance: "Line-of-sight RF coverage",
      spec: "Low-latency wireless link for OTA vehicle updates, tablet override & cloud audit archive.",
      safety: "VLAN segmented from Safety PLC & OT motion bus."
    }
  ];

  // Additional E-Stop visual marker positions for all 4 corners
  const ESTOP_MARKERS = [
    { nx: 0.03, ny: 0.36 },
    { nx: 0.97, ny: 0.24 },
    { nx: 0.03, ny: 0.64 },
    { nx: 0.97, ny: 0.60 }
  ];

  const DATA_FLOW_NODES = [
    { id: "edge-sensors", label: "8 Bay Sensor Arrays", sub: "LiDAR • IR • Acoustic • Brake • Tire • Fluid • NVH • CAN", tier: 0 },
    { id: "edge-bus", label: "OT Ingestion Bus", sub: "EtherCAT (1 kHz) • GigE Vision • MQTT / DoIP", tier: 1 },
    { id: "edge-ai", label: "Edge AI Fusion & Rules", sub: "Anomaly Detection • DTC Root-Cause • Repair Planner", tier: 2 },
    { id: "safety-plc", label: "Safety PLC (SIL-3 / PLe)", sub: "E-Stop STO • Door Interlocks • HV Lockout • CO Guard", tier: 2 },
    { id: "robot-exec", label: "4 Robotic Stations + Carousel", sub: "Arms L/R • Fluid Rig • Auto-Inflate/Torque", tier: 3 },
    { id: "verify-ui", label: "AutoSense Console & Audit", sub: "Re-Scan Verify • Live Telemetry • JSON/PDF Certificate", tier: 4 }
  ];

  function computeBOMTotals(preset) {
    const scaleFactor = preset.id === "compact" ? 0.92 : preset.id === "fleet" ? 1.18 : 1.0;
    const totalCost = Math.round(COMPONENTS.reduce((sum, c) => sum + c.costUSD, 0) * scaleFactor);
    const peakPowerW = COMPONENTS.reduce((sum, c) => sum + c.powerW, 0);
    // Diversity factor ~0.62 since all 4 arms and doors don't peak simultaneously
    const continuousW = Math.round(peakPowerW * 0.62);
    const areaM2 = preset.widthM * preset.depthM;
    const volumeM3 = areaM2 * preset.heightM;
    // 3-phase 400V line current: P / (sqrt(3) * 400 * pf=0.9)
    const amps3Phase = Math.ceil(peakPowerW / (1.732 * 400 * 0.9));
    // Largest vehicle: CargoVolt E-Van (5.6m L × 2.15m W × 2.45m H)
    const vanL = 5.6, vanW = 2.15, vanH = 2.45;
    const clearFrontRear = ((preset.widthM - vanL) / 2);
    const clearSides = ((preset.depthM - vanW) / 2);
    const clearHeight = (preset.heightM - vanH);
    const compliance = (clearFrontRear >= 2.2 && clearSides >= 2.0 && clearHeight >= 1.0)
      ? "PASS"
      : (clearFrontRear >= 1.7 && clearSides >= 1.6 && clearHeight >= 0.8)
      ? "TIGHT"
      : "WARN";

    return {
      totalCost,
      peakPowerW,
      continuousW,
      areaM2,
      volumeM3,
      amps3Phase,
      recommendedBreaker: amps3Phase <= 32 ? "40A 3Φ" : amps3Phase <= 50 ? "63A 3Φ" : "80A 3Φ",
      clearFrontRear,
      clearSides,
      clearHeight,
      compliance
    };
  }

  window.BlueprintData = {
    BAY_PRESETS,
    COMPONENTS,
    ESTOP_MARKERS,
    DATA_FLOW_NODES,
    computeBOMTotals
  };
})();
