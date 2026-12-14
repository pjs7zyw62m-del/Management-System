# War Room public-source assets

Upload the approved artwork package here: hero.webp, ukraine.webp, israel-palestine.webp, sudan.webp, myanmar.webp, drc.webp, world.svg. The portraits are illustrative, not actual battlefield photographs. The map is based on Natural Earth public-domain data and displays broad geographic references only; it is not a territorial-control or operational map.

The public UN News refresh script is scripts/refresh-war-room.py. It writes feed.json atomically; failures preserve the last successful snapshot. For a VPS deployment, run it every 30 minutes from the deployed site directory using the server scheduler. No private library or user information is sent. UCDP requires its own API access token; CFR is linked as an editorial source. Neither is represented as a live synchronized API.
