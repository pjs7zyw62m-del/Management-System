# BLACKCELL Browser phone mode

The OS detects phone, tablet and desktop separately. Phone display scaling is client-side; it does not itself change the remote Firefox user agent.

The browser image now accepts the trusted provisioning environment variable BLACKCELL_BROWSER_MODE=phone. The default remains desktop, including tablets. Phone mode requests mobile websites using the installed Firefox major version and uses compact browser chrome. It is still Firefox ESR, not an Android or iOS browser engine.

## Deployment contract (not yet activated)

- Build the updated browser image using the existing deployment build procedure.
- Provision a dedicated, access-controlled phone container and a fresh /config volume for each authorized account that uses phone mode. Do not reuse desktop volumes or change a running user's mode.
- Keep the same private gateway authentication, account checks, per-user routing, revocation, origin restrictions, and disconnect-reset behavior. The launch process path remains /config/blackcell-gecko so the existing reset selector remains valid.
- The existing gateway is deployed separately. Extend its authenticated session creation and routing to select a phone container based on a validated device-mode hint; never use a client-supplied account, upstream host, or container identifier. Bind routing to the authenticated session, and prevent concurrent devices from switching one another's routes.
- Negotiate a narrow, readable remote display using Selkies' dynamic resizing. Verify minimum resolution, device pixel ratio and touch coordinate mapping on physical devices before enabling all users.
- Test Google search mobile layout, scrolling, touch targets, native keyboard focus, orientation changes, tabs, playback shutdown on close, and desktop/tablet regressions.
- Rollback: route sessions to their existing desktop containers. No database or user media changes are necessary.

Mobile site availability depends on the destination website. This does not assert automatic native keyboard support or full mobile emulation until runtime testing passes.
