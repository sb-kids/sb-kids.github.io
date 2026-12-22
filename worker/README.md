# sb-owner worker

The API behind the owner panel. Holds the GitHub token so the panel never does.

Secrets (set in the Cloudflare dashboard, never in this repo):
- `GH_TOKEN`  fine-grained token, contents:write on sb-kids/sb-kids.github.io
- `OWNER_KEY` the owner key the panel sends in the X-Owner-Key header

Routes, all requiring `X-Owner-Key`:
- `GET  /content`  -> { content, sha }
- `POST /save`     -> commits data/content.json
- `POST /revert`   -> restores the version before the last panel commit
<!-- trigger build 16:09:47Z -->
