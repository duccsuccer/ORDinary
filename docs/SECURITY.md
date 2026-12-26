# Trust boundaries
Keep plans on the device by default. No accounts, analytics, identity documents, file uploads or third-party browser resources. Optional private sync is disabled unless the server is configured; without configuration everything stays local.

Treat storage, backups and URL fragments as untrusted. Preserve recoverable data before overwriting it. Keep [response protections](../next.config.mjs) in force and prevent external links from exposing the opener or referrer.

## Optional encrypted sync
- The browser encrypts before upload with Web Crypto: HKDF derives independent identifier and key material, and AES-256-GCM uses a fresh IV per encryption. The server stores ciphertext plus the IV and metadata, never the key.
- `/plan#sync=...` carries the secret needed to decrypt. `/plan#share=...` contains only a version and selected university IDs, never a plan ID or key. A sync link grants full access to the plan: anyone holding it can read, overwrite or delete the row (identified by `sync_id`). Anyone with `sync_id` alone can overwrite or delete the ciphertext via the endpoints but cannot decrypt it. There is no recovery, so keep the secret out of screenshots, logs, chat and support requests.
- The plaintext plan stays in the browser and downloads. Local storage and backups are plaintext; backups deliberately exclude the sync secret. XSS, malicious extensions or a compromised browser can read the plan and secret. Avoid untrusted links and scripts.
- Plaintext secrets must never be logged or placed in query strings, commits, `NEXT_PUBLIC_*` values or client bundles.
- The sync service can see metadata such as `sync_id`, ciphertext size, timestamps and IP address, though not plan contents.
- Rate limiting is in-process and per instance; it is not a distributed guarantee.
- Sync requests are capped at 100 KiB encoded, well below the 1 MB local backup limit; larger plans still work locally but cannot sync.
- Unlinking a device stops further syncing there but does not rotate the secret. Rotation does not erase existing copies of the plan or secret; after a successful rotation, old links can no longer access new updates (a new link is required).
