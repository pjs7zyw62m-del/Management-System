# Corporate browser gateway — staging only

The owner pilot remains unchanged. Do not publish this branch or remove
Cloudflare Access from the existing owner hostname.

## First controlled rollout

- Run the gateway on the VPS as an unprivileged dedicated service account
  with Python 3.11+ and aiohttp. It binds only to 127.0.0.1:3189.
- Supply BLACKCELL_CORP_PUBLISHABLE_KEY using the current corporate public
  configuration, not a service-role key or private signing secret.
- Supply BLACKCELL_BROWSER_ROUTES as a JSON mapping from independently
  verified corporate auth user UUIDs to unique, already isolated loopback
  browser ports. Daramy's existing port is 3192. Never map port 3191.
  Do not guess the user's UUID from their display name.
- Use a new hostname browser-session.blackcellcorp.com, routed to the
  gateway, not directly to any Firefox instance. Keep the route unpublished
  until all authentication tests pass. Configure Selkies to accept the
  new gateway origin and the BLACKCELL OS embedding origin.
- Enable the OS integration only after gateway validation, using the
  browserGatewayEnabled: true property in the corporate public config.
  Refresh the OS module version on release. Confirm CSP allows the
  gateway fetch and iframe and the gateway receives the correct origin.
- No interactive Cloudflare login should be required for the new hostname.
  The gateway itself must enforce corporate authentication. Do not
  weaken Access on the existing owner hostname or expose raw browser ports.

## Release gates

1. Unauthenticated HTTP and WebSocket requests denied; unauthorized origins denied.
2. Expired, revoked, Level 0, inactive and ledger-only identities denied.
3. Verified Daramy identity can connect to port 3192 only; another identity
   cannot connect to or reuse his route. Corporate tokens never reach Firefox.
4. Verify full Selkies HTTP/WebSocket compatibility, including video, touch,
   mobile keyboard and disconnect reset. No live compatibility test performed yet.
5. Verify sign-out/close stops the stream and Firefox playback, and re-opening
   does not inherit a different person's cookies or tabs.
6. Validate concurrent load and resource budgets on the VPS before broad rollout.

## Remaining implementation

The route registry is deliberately static in this first stage. An isolated
provisioning controller must create and destroy dedicated containers and
network protections, allocate unique ports and profiles, enforce capacity,
and update the registry atomically. A separate owner migration is required
before retiring the original owner-only route. Do not share a Firefox
container between identities. Do not give the public-facing gateway access
to the Docker socket.

Rollback: disable the feature flag and remove only the new gateway route.
Do not change the existing owner browser or corporate database.
