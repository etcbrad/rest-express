# Code Streamliner - Lightweight Edition

## Project Overview
A high-performance skeletal animation and posing engine built with React, Vite, and custom physics.

## Recent Optimizations
- **Onion Skinning Removed**: Disabled the "ghosting" wireframe effect to reduce rendering overhead and memory consumption.
- **Codebase Slimmed**: Removed all test files (`*.test.ts`) and temporary assets to minimize project size.
- **Dependency Cleanup**: Re-synchronized `node_modules` and performed a clean production build.

## Core Features
- FK/IK/Hybrid skeletal control.
- Physics-based posing (XPBD).
- SVG/PNG/Video export capabilities.
- Persistent state via LocalStorage and image caching.
