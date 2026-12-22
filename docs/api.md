# API

One endpoint. It reports on the status page itself, not on the monitored sites.

## `GET /health`

```bash
curl http://localhost:3020/health
```

`200` when the database answers:

```json
{ "status": "ok" }
```

`503` when it doesn't:

```json
{ "status": "database_unreachable" }
```
