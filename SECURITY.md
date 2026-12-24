# Security

## IMPORTANT

We do not accept AI generated security reports. We receive a large number of
these and we absolutely do not have the resources to review them all. If you
submit one that will be an automatic ban from the project.

## Threat Model

### Overview

JoCode is an AI-powered coding assistant that runs locally on your machine. It provides an agent system with access to powerful tools including shell execution, file operations, and web access.

### No Sandbox

JoCode does **not** sandbox the agent. The permission system exists as a UX feature to help users stay aware of what actions the agent is taking - it prompts for confirmation before executing commands, writing files, etc. However, it is not designed to provide security isolation.

If you need true isolation, run JoCode inside a Docker container or VM.

### Local Server

JoCode's interfaces connect to a local JoCode server, which listens on `127.0.0.1` by default and requires HTTP Basic Auth. The background service generates a random password and stores it in its service configuration (`jocode service get password` prints it). A server started with `jocode serve` uses `JOCODE_PASSWORD` or `JOCODE_SERVER_PASSWORD` when set, and otherwise generates a random password and prints it. It is the end user's responsibility to keep the password private and to secure any network exposure of the server - any functionality it provides is not a vulnerability.

### Out of Scope

| Category                        | Rationale                                                               |
| ------------------------------- | ----------------------------------------------------------------------- |
| **Server access when opted-in** | If you enable server mode, API access is expected behavior              |
| **Sandbox escapes**             | The permission system is not a sandbox (see above)                      |
| **LLM provider data handling**  | Data sent to your configured LLM provider is governed by their policies |
| **MCP server behavior**         | External MCP servers you configure are outside our trust boundary       |
| **Malicious config files**      | Users control their own config; modifying it is not an attack vector    |

---

# Reporting Security Issues

We appreciate your efforts to responsibly disclose your findings, and will make every effort to acknowledge your contributions.

To report a security issue, please use the GitHub Security Advisory ["Report a Vulnerability"](https://github.com/Claven07/JoCode/security/advisories/new) tab (if enabled on the repository).

The team will send a response indicating the next steps in handling your report. After the initial reply to your report, the security team will keep you informed of the progress towards a fix and full announcement, and may ask for additional information or guidance.

## Escalation

No dedicated JoCode security email or escalation timeline has been published yet. Use the GitHub Security Advisory form above. An email address inherited from another project is not a verified JoCode security channel, so do not send confidential vulnerability details to such an address unless its authorization is independently confirmed.
