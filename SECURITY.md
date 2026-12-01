# Security Policy

## Supported versions

FreeSandbox is currently in active prototype development. Security fixes are applied to the latest `main` branch.

| Version | Supported |
|---|---|
| `main` | Yes |
| Older commits/tags | Best effort |

## Reporting a vulnerability

Please **do not** open a public issue for sensitive security vulnerabilities.

Instead:

1. Use GitHub's private vulnerability reporting for this repository if available.
2. If private reporting is unavailable, contact the maintainer via GitHub with a minimal report and mark it as security-sensitive.

Include:

- Affected file/area and version/commit.
- Reproduction steps or proof of concept.
- Impact assessment.
- Suggested mitigation, if known.

## Scope notes

FreeSandbox includes browser client code, local persistence, PWA/service worker behavior, and an optional dedicated WebSocket server. Reports related to auth bypass, remote code execution, unsafe deserialization, path traversal, denial of service, or data exposure are especially relevant.
