---
"@digilac/simap-mcp": patch
---

- `README.md` now installs the server with `npx -y @digilac/simap-mcp@latest`. Without `@latest`, `npx` keeps using an older copy installed with `npm install -g`, so those users never got updates. Existing configurations keep working.
