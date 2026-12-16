# BLACKCELL Racing standalone host

Target: https://race.blackcellcorp.com/ (separate host, existing private competition service).

## Release contents
- / → racing/index.html
- /race/ → existing authenticated invitation dashboard
- /race/login/ → dedicated racer login; section selection carries through to dashboard
- /race/control/ → corporate owner portal on blackcellcorp.com (preserves existing corporate login session)
- API: https://api.blackcellcorp.com/functions/v1/blackcell-work-challenge-guest

No competition database or media migration is required. Existing invitation links remain valid on the original website. The new host does not publicly expose private statistics or driver portraits. A dedicated username/password system and multi-season database are separate future changes.

## Deployment checklist (existing VPS and Cloudflare Tunnel)
1. Confirm the active source revision and static-site root on the VPS. Deploy the source changes to the existing corporate static site first, including racing/index.html and the updated race pages. Do not replace the corporate site's root index.
2. Deploy the updated guest edge function to the existing self-hosted API using its established deployment process. Preserve its environment variables, credentials and database. The new exact HTTPS origin is already in the source allowlist; verify that OPTIONS from https://race.blackcellcorp.com returns that same Access-Control-Allow-Origin. Do not deploy to the retired hosted project.
3. Create a dedicated static document root, for example /srv/blackcell-racing. Copy only the following paths from the verified release, preserving paths:
   - racing/index.html (copy to index.html)
   - race/index.html, race/login/index.html
   - race/race.css, race/race-hero.avif, race/helmet-red.avif, race/helmet-silver.avif
   - corp-config.js (the existing browser-safe public configuration)
   Do not copy the full repository, private media, .git, environment files, secrets or OS pages into this root.
4. Use a separate loopback HTTP listener on an unused port (3183 is an example, check first). Example Nginx server block:
```nginx
server {
    listen 127.0.0.1:3183;
    server_name race.blackcellcorp.com;
    root /srv/blackcell-racing;
    index index.html;
    add_header X-Robots-Tag "noindex, nofollow, noarchive" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header X-Content-Type-Options "nosniff" always;
    location = / { try_files /index.html =404; }
    location = /racing/ { return 302 /; }
    location = /race/control/ { return 302 https://blackcellcorp.com/race/control/; }
    location / { try_files $uri $uri/ =404; }
}
```
   Validate with nginx -t; test local HTTP and missing paths before reload. Existing virtual hosts must not be changed.
5. In the existing Cloudflare Tunnel, add the public hostname race.blackcellcorp.com pointing at the verified loopback listener (if cloudflared runs on the host). Use the corresponding reachable service address if cloudflared runs in a container. Ensure HTTPS and DNS are configured through the tunnel. Do not change the existing apex, www, API or email records. Do not add an additional paid hosting plan.
6. Verify /, /race/login/, /race/, /race/race.css, and /corp-config.js on the new hostname. Confirm an invalid invitation is denied. With the owner's own valid invitation, check standings, driver comparison, race log, entry permission, media playback and mobile layout. Do not log the invitation or include it in query parameters. Verify corporate Race Control stays on its original host and existing links still work.
7. Verify no unrelated BLACKCELL OS assets or private data are available from the standalone document root. Retain previous deployment artifacts for rollback. Rollback by disabling only the new hostname and restoring the earlier guest function release if needed.

The source commit does not itself activate DNS, the VPS listener or the edge function deployment. These must be verified separately.

## Racer and fan access update

The unified login uses existing private racer invitations for competitors and separate fan passes for spectators. Fan passes must begin with `fan_` followed by 64 lowercase hexadecimal characters. They cannot satisfy the existing racer invitation format.

For each approved fan, generate a separate pass on the VPS with a cryptographically secure random generator (32 random bytes, hex encoded, prefixed with fan_). Store only the SHA-256 digest of the complete pass in the edge-runtime secret `BLACKCELL_RACING_FAN_TOKEN_HASHES`, as a comma-separated list of 64-character lowercase hex digests. Deliver the pass privately to the approved fan, never in GitHub, URL parameters, logs, or chat. Remove a digest to revoke that pass. Preserve other edge runtime secrets and use the existing deployment procedure to reload the environment. An empty allowlist disables fan access.

The fan endpoint only returns two drivers' names, numbers, aggregate minutes, deadline and status. No underlying race invitation, work-entry dates, private media or corporate authorization are returned. The server checks the fan pass on every request. Fan access does not create a Supabase Auth user or any BLACKCELL OS membership. The fan pass is held in browser memory only; logout or closing the page clears it.

Before releasing:
- Deploy the updated race guest edge function and confirm the fan allowlist is configured.
- Update the dedicated container's static release with the new racing homepage, login and race dashboard from one pinned revision.
- Test invalid/unconfigured/revoked passes, valid fan pass aggregate response, rejection of a fan pass by every racer mutation, and rejection of a racer invitation as a fan pass. Verify no private data or credentials appear in the response. Recheck the existing racer invitation and corporate Race Control.
- Confirm the fan login's 30-second refresh, sign-out and responsive layout.

This is an invitation-only spectator release. Self-registration, passwords, fan profiles/favorites, notification preferences and approved spectator media are not implemented. No changes to corporate signup policy or database schema are required for this release.
