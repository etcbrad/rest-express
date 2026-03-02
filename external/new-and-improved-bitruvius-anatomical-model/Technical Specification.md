BITRUVIUS 2.5D SYSTEM ENGINE SPECIFICATION

Version: 1.1.0

Focus: Cardboard-Rigging Logic, Physical Constraints, and Data Serialization.

1. CORE ARCHITECTURAL AXIOMS

The Table Metaphor: The coordinate system (r) represents a physical pin on a 2D table surface.

Functional Cardboard: Elements are 2.5D cutouts. They possess Z-depth (layering) but no 3D volume.

True Reparenting: The skeletal hierarchy is a reversible graph. Any node can become the Root (r) while maintaining visual continuity.

SkiFree Motion: Boundary resets and interactions prioritize snappy, axis-parallel, low-frame-count movement over fluid interpolation.

2. DATA SCHEMA: THE COMMAND STRING

A character's state is serialized into a standardized, audit-ready string.
r:[x],[y];br:[deg];[joint_id]:[deg];v:[0/1];ss:[0/1];tm:[0/1];b:[val];hp:[0/1]

Key

Definition

Operational Logic

r

Master Pin

Global $(X, Y)$ anchor. The $(0,0)$ of the current hierarchy.

br

Body Rotation

Global rotation applied at the Master Pin anchor.



$$id$$



Joint Angle

Local rotation of a specific segment (e.g., a1:45).

v

Visual Mode

0: Normal; 1: Solid Black Silhouette.

ss

Safe Switch

Manual override to force shadows on objects $\ge 95\%$ black.

tm

Tennis Ball

High-contrast mocap/tracking mode (Yellow-Green/Purple).

b

Blur

Gaussian blur radius ($0.0$ to $10.0$).

hp

Hole Punch

Binary toggle for stencil-based transparency masks.

3. KINEMATICS & HIERARCHY

3.1 Dynamic Root Displacement (The Handshake)

When a user toggles a pin to a new segment, the engine performs a True Reparenting operation using a coordinate handshake to prevent model "snapping":

Capture: Capture the world $(X, Y)$ of the target node before any hierarchy shifts.

Invert: Reverse the parent-child relationships in the skeletal graph along the path from the target node to the current root.

Re-root: Update r to the captured world coordinates. This ensures the character stays fixed on the table while the internal logic shifts.

Normalization: Recalculate all local rotations relative to the new parent to maintain the exact visual pose.

4. RENDERING ENGINE

4.1 Thin-Paper Shadow (TPS)

Shadows must simulate paper thickness on a table.

Light Source: Global angle (e.g., 45°).

Inverse Rotation: The shadow offset $(dx, dy)$ must be rotated by $-\alpha$ (where $\alpha$ is segment rotation) to ensure shadows always fall "down" relative to the table regardless of limb orientation.

Luminosity Gate: Shadows are automatically disabled if segment luminosity is $\le 5\%$.

Safe Switch: A contextual override that bypasses the Luminosity Gate.

4.2 Hole Punching

Operation: Destination-Out composite blending.

Persistence: Holes are properties of the cardboard segment and rotate/scale with the parent ID.

5. DIAGNOSTICS & TRACKING

5.1 Tennis Ball Mode

Joints: Bright Yellow-Green (#CCFF00), scaled $1.5x$.

Bones: Solid Purple (#800080).

Calibration: Automated 1-second (30 frame) T-pose pre-roll at the start of any export or tracking session.

Internal Loop: Backend uses the Tennis Ball buffer to verify Z-order collisions and depth accuracy in real-time.

5.2 OOB (Out-of-Bounds) Sentinel

Trigger: Centroid of r exceeds viewport boundaries.

Visual: Red "Negative Token" (-1) appears at the viewport edge (Smash Bros style tribute).

Reset Animation: A 2-frame "SkiFree" snap back to the viewport center, moving strictly parallel to the X or Y axis based on the furthest excursion point.

6. UI COMPONENT LOGIC

6.1 Contextual Control Visibility

The UI prevents clutter by hiding "Edge Case" tools until triggered.

Logic: IF (Luminosity <= 0.05 OR VisualMode == 'Solid') SHOW 'Safe Switch' ADJACENT TO 'Color/Solid Toggle';

6.2 Hybrid Interaction Protocol

The system maintains bi-directional synchronization between the canvas and the sidebar:

Canvas: Double-click on a Red Node triggers toggleMasterPin.

Sidebar: Tree-view selection re-orders the visual hierarchy list to reflect the new parent-child flow.

7. EXPORT & INTEROPERABILITY

Primary: Transparent HEVC/MOV for background footage projection.

Secondary: APNG/SVG for layered animation tools. APNG is preferred for multi-layer data retention.

Metadata: The Rig String must be embedded in file headers (PNG Chunks/SVG Data-Attributes) to allow "re-fastening" in external editors.

8. ASSET STANDARDS & MAINTENANCE

8.1 Reference Scaling

To ensure coordinate consistency across devices, the system uses a Reference Height. The main Torso segment is defined as $1.0$ units. All $r$ values and shadow offsets scale relative to this constant.

8.2 Asset Trimming

All "Cardboard" PNG/SVG assets must have Tight Padding. Transparent margins must be trimmed to the visible edge of the artwork to ensure accurate shadow placement and "Hole Punch" alignment.

EOF - Bitruvius Technical Specification v1.1.0