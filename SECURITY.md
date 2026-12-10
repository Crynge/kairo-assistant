# Security policy

Kairo acts on a person's behalf, so we take security reports seriously.

## Reporting a vulnerability

Please **do not open a public issue**. Report it privately through [GitHub security advisories](https://github.com/Crynge/kairo-assistant/security/advisories/new) with steps to reproduce and the impact you see. We aim to reply within 72 hours.

## Scope

We are most interested in:

- Ways to call the API without the access token
- Ways to make the agent run an `external` or `critical` tool without approval
- Prompt injection from web pages, email or tool output that leads to an action
- Leaks of stored API keys or passwords
- Server-side request forgery past the private-network guard

## Hardening checklist for self-hosters

- Set long random values for `KAIRO_ACCESS_TOKEN` and `KAIRO_SECRET`, and keep them out of git.
- Serve the API over HTTPS only.
- Keep the autonomy setting on **Balanced** or **Ask first** unless you fully trust your tools.
- Use app passwords for email, not your main password.
- Back up the `/data` volume, which holds your database.
