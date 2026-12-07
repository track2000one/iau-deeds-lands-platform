# IAU Digital Twin V1.0 — operational acceptance gate

Status: release candidate; production deployment success is not operational acceptance.

## Evidence to record before sign-off

- Backend and frontend CI, deployed commit IDs and live health.
- Administrator readiness panel: source count, map and feature counts by status, expected financial columns and vacant-land table presence.
- Original C1 upload by authorized administrator; confirm exact bytes, verify rendering and match real buildings to approved records and deeds.
- No false matches, incorrect campus assignments or unauthorized access. Check admin, central registry, vacant land, and mosque-only accounts separately. Drafts must remain private.
- Browser acceptance with actual authorized plans: 2D, polygon edit, 2.5D, 3D, selection, GPU fallback, keyboard controls, mobile layout.
- Check 4D observed dates against source records; verify current-cycle 5D totals, missing values and precision. No historical reconstruction or surveyed elevations.
- Review actual endpoint latency and errors; don't infer GIS-specific load from service-wide metrics. Run controlled performance tests in an isolated environment.
- Verify daily/weekly/monthly backups and perform isolated restore without switching production volumes. Record recovery duration and data integrity.
- Resolve independent vacant-land migration and explicitly approve publication workflow. No source records are deleted or modified by this gate.
- Record security/dependency audit, findings and owner approval.

Do not mark the version operationally accepted until blockers are resolved and evidence is recorded.
