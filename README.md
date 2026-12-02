# 2027 Colorado Convention Planning Map

Mobile-friendly planning website showing:

- Kingdom Hall locations in the convention planning areas
- International delegate hotels in Downtown Denver, the Denver Tech Center, and RidgeGate
- Nearby RTD rail stations
- DTC-centered Kingdom Hall bus-access review records
- Team-specific Hall assignment maps
- Hotel-to-field-service bus route planning
- Denver 2027 circular branding throughout the linked map pages

## Website

https://letdesignworks.github.io/colorado-convention-map/

## Main sections

- Full Planning Map: `/`
- Standalone Full Map: `/full-map.html`
- Full-screen Map: `/map-fullscreen.html`
- Bus Access Review: `/bus-access/`
- Team Assignment Maps: `/team/`
- Bus Route Planner: `/routes/`
- Activity Planning: `/activity-planning/` — ordered multi-stop bus routes, territory links, repeated runs, cost per unique delegate, and combined route review.

Activity Planning preserves the existing activity scheduler and field-service routes. New shared routes use private `reviews` records with type `activity-multistop-route`; existing administrator authentication and Firestore permissions apply. Public visitors can calculate and save routes on their own device. JSON export/import provides a backup. Saved territory plans supply meeting-place stops and optional map outlines; custom pickup points are editable without changing territory records. All entered times are Denver wall time. Pricing uses the full occupied bus window and distinguishes repeat rides by the same delegates from new groups.

Run `node tests/activity-planning.mjs` for route timing, cost, capacity, persistence, and conflict checks.

## Planning note

### Address visibility and boundary duplicate check

In Territories, use the controls immediately above the map to hide or show automatically loaded assessor/GIS addresses. Uploaded and manually added addresses remain visible, along with relevant avoid warnings. This is a display preference remembered by the browser; grouping, saved work, and PDF exports still use the complete address set.

**Scan addresses in boundary** checks all loaded addresses inside the selected meeting-place or territory boundary, including hidden and unassigned rows. Review the suggested copies, select the address and map location to keep when needed, and choose **Remove confirmed duplicates**. Separate units and restrictive avoid/excluded flags are retained. Addresses outside the chosen boundary are unchanged. **Undo last duplicate cleanup** is available until the next workspace edit; **SAVE YOUR WORK** retains the cleaned set. Explicit removal history prevents older saved copies from reappearing during a later complete-session save.

### Edit a saved territory or PDF

In Territories, choose a meeting place and show all saved territories. Select an outline or list entry, choose the saved version, and click **Edit this territory**. The saved PDF list also has an **Edit territory** button. Opening an edit asks before replacing an existing workspace and creates a separate editable plan with the same territory ID. Use **Edit Boundary** or the address tools, then **Save Updated Territory & PDF**. This applies any open boundary handles, saves the revised plan, and retains a new PDF snapshot; earlier PDFs and the original full plan remain available. Incomplete snapshots cannot replace current work.

Verification: `node tests/saved-territories.mjs`, `node tests/saved-territories-layer.mjs`, `node tests/territory-saving.mjs`, and `node tests/saved-territory-export.mjs`. `tests/territory-saving-browser.mjs` also covers selecting an older PDF, canceling replacement, changing its boundary, saving and reopening the revision; it requires Playwright and access to the site's map/PDF library CDNs.

Travel times, drive-time areas, rail proximity, and route estimates are planning aids. Verify current service, live travel conditions, roadway restrictions, and motorcoach access before final assignments.
