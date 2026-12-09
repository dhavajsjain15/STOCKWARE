# StockWare Design System (DESIGN.md)

This document formalizes the visual and interaction contract for the **StockWare** Predictive Inventory Management & Demand Forecasting Platform.

---

## 🎨 Color Tokens & Aesthetic Palette

The aesthetic direction follows an **Operate & Experience** mode: deep space obsidian backgrounds with glowing cybernetic accents to communicate precision, ML intelligence, and actionable clarity.

| Token | Hex Value | Usage |
|---|---|---|
| `surface-canvas` | `#0B0F19` | Main application background (Deep Obsidian) |
| `surface-panel` | `#111827` | Card and table surfaces with 85% opacity |
| `surface-border` | `#1E293B` | Subtle 1px structural container divider |
| `brand-primary` | `#6366F1` | Electric Indigo (CTA buttons, ML active highlights) |
| `brand-secondary`| `#06B6D4` | Cyber Cyan (3D LiDAR lasers, telemetry indicators) |
| `status-optimal` | `#10B981` | Emerald Green (Stock is stable, safe inventory) |
| `status-critical`| `#EF4444` | Crimson Flame (Restock immediately, stockout risk) |
| `text-primary` | `#F8FAFC` | High-contrast body and headers (≥ 7:1 contrast) |
| `text-muted` | `#94A3B8` | Metadata, SKUs, and secondary labels |

---

## 📐 3D & Elevation System

- **3D LiDAR Isometric Projection**:
  - Implemented with Three.js `OrthographicCamera` positioned at isometric angles `(20, 24, 20)`.
  - Orthographic rendering eliminates perspective distortion, allowing warehouse staff to visually compare vertical stock stacks accurately.
- **Card Depth Elevation**:
  - `transform-style: preserve-3d;`
  - Subtle `hover:-translate-y-1` with 3D drop shadows (`shadow-xl shadow-indigo-500/10`).
  - Active beacons feature real-time WebGL point lights creating directional glows on metallic rack posts.

---

## ⚡ Motion & Micro-Interactions

- **Stockout Beacon Pulse**:
  - Critical reorder alerts pulse with a soft scale ping (`scale: 1.0` -> `1.15`), grabbing immediate peripheral attention without distracting audio blares.
- **LiDAR Scanner Sweep**:
  - Continuous sine-wave animated laser beam traversing across warehouse bays to visualize active background ML polling.
- **Micro Audio Feedback**:
  - Subtle dual-tone synthesized frequency (660Hz -> 880Hz for optimal status, 220Hz -> 150Hz for reorder alert) triggered upon executing `POST /api/predict`.

---

## 📱 Multi-Platform Implementations

1. **Web Dashboard**: React 18, Three.js WebGL, Tailwind CSS ([frontend/src/App.jsx](file:///c:/Users/HOME/OneDrive/Desktop/Fieldvigil/frontend/src/App.jsx)).
2. **Interactive Generative UI**: Standalone high-fidelity HTML twin ([stockware_3d_experience.html](file:///C:/Users/HOME/.gemini/antigravity/brain/c3adb1dc-6d5b-448c-838d-eaf757b8b144/stockware_3d_experience.html)).
3. **Figma Canvas**: `StockWare 3D Predictive Inventory UI & Design System` ([https://www.figma.com/design/60AzRfdHlRoRN0UibJqQ2q](https://www.figma.com/design/60AzRfdHlRoRN0UibJqQ2q)).
4. **Figma Code Connect**: [frontend/StockWare.figma.tsx](file:///c:/Users/HOME/OneDrive/Desktop/Fieldvigil/frontend/StockWare.figma.tsx).
5. **Native iOS & VisionOS**: SwiftUI Spatial Client ([frontend/StockWareView.swift](file:///c:/Users/HOME/OneDrive/Desktop/Fieldvigil/frontend/StockWareView.swift)).
