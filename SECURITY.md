# Security policy

## Reporting a vulnerability

Report vulnerabilities privately through GitHub: open the Security tab of this repository and choose "Report a vulnerability". Please do not open a public issue for a security problem.

Include the affected route or file, steps to reproduce and the impact you expect. You will get a first answer within 7 days.

## Scope

In scope: the web app and its API routes (/api/card, /api/badge, /api/score, /api/deep), the card renderer, and the handling of visitor API keys in the deep pass.

Visitor API keys are sent per request over HTTPS, used for that one provider call and never stored, cached or logged by the server. A way to make the server keep, log, echo or forward a key anywhere other than the chosen provider is a high severity finding, as is any way to make the server reach a private network address through a custom endpoint.

Out of scope: rate limit evasion by spreading requests across many addresses, findings that need a compromised browser or device, and reports from automated scanners without a working proof of concept.

## Supported versions

Only the current main branch and the live deployment are supported.
