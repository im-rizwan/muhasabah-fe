# 13 · Connection


## Connection  —  /health and /health/db

Settings › Connection shows whether entries are synced. /health = Muhasabah server, /health/db = Your saved data.
The app saves every log on the phone first and sends it when it can, with an Idempotency-Key header per entry so a retry never saves twice, so a server problem never blocks logging. Everyday screens only show the quiet offline and sync patterns from section 3 (TD-Offline, TD-Sync-error).
The slow first open is already covered by Auth-Opening-slow.
No technical words: no 'database', 'uptime' or environment name on screen.

CONNECTION · notes for the backend team
108 (Built 15 Dec, now in main: every signed-in POST takes an Idempotency-Key header; a retry with the same key gets the first response back.) Entries made offline are sent later and may be retried. Without an idempotency key or client-made ids, a retry can create duplicates. Please accept an Idempotency-Key header or a client id on every POST.
109 (Later, not in the first release: response schemas come with API check row 33.) /health/db's 503 body isn't described.
110 (Built 15 Dec, now in main: /health no longer returns environment.) /health returns environment and uptime to anyone. Fine for a status check, but consider not exposing environment in production.


## Screens on this page

- **SV-Status**: Connection · all well (390×844) · [picture](../screens/14-connection/SV-Status.png) · [source](../screens/14-connection/source/SV-Status.dc.html)
- **SV-Checking**: Checking (390×844) · [picture](../screens/14-connection/SV-Checking.png) · [source](../screens/14-connection/source/SV-Checking.dc.html)
- **SV-Database-down**: Saved data not reachable (503) (390×844) · [picture](../screens/14-connection/SV-Database-down.png) · [source](../screens/14-connection/source/SV-Database-down.dc.html)
- **SV-Synced**: Back and synced (390×844) · [picture](../screens/14-connection/SV-Synced.png) · [source](../screens/14-connection/source/SV-Synced.dc.html)
