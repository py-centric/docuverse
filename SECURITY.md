# Security Policy

## Supported versions

Docuverse is an internal portal. Only the current main branch and the latest deployed release receive security fixes.

## Reporting a vulnerability

Do not open a public issue for a security problem. Report it to the PyCentric security contact through the internal channel and include:

- Affected route or component.
- Reproduction steps.
- Impact and any data exposed.
- Suggested remediation if known.

## Security controls

- HTTP Basic access gate through `ACCESS_USER` and `ACCESS_PASSWORD`.
- Operator token for admin writes through `ADMIN_TOKEN`.
- Security headers and a strict production CSP.
- DOMPurify sanitization for Markdown and Mermaid SVG.
- Path traversal protection for document ids and delete paths.
- Atomic content writes with temporary files and rename.
- `noindex` metadata and a full-disallow `robots.txt`.

## Deployment requirements

- Cloudflare Access or an equivalent zero-trust proxy in front of every deployment.
- TLS 1.3 and HSTS.
- Admin token rotation.
- Encrypted daily backups of the `content/` directory.
- No secrets in Git.

## Out of scope

Application-level multi-user identity, per-user authorization, and audit-grade attribution are not implemented. Until they are, the portal must remain an internal, access-controlled surface.