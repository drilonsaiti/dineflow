# Venue printer agent

On a computer connected to the venue printer, install Node.js 20.19 or newer. In DineFlow venue settings, choose **Issue printer credential**. Store the displayed credential in the service environment on that computer.

Set `DINEFLOW_API_URL` to the HTTPS API origin, `DINEFLOW_PRINTER_TOKEN` to the issued credential and `PRINTER_HOST` to the local printer address. Set `PRINTER_PORT` if the printer uses a port other than 9100. Start the process with `node printer-bridge/agent.mjs`. Run it under the venue's process supervisor for unattended shifts.

The agent pulls one committed ticket at a time, sends plain text to a network receipt printer, and acknowledges the job. A lost acknowledgement is retried. If the process dies after claiming a job, staff should check the physical printer before reprinting. A successful acknowledgement confirms socket delivery. Paper, character encoding and device compatibility require an on-site print test.

Issuing a new credential immediately invalidates the old one. Revoke the credential in venue settings to disconnect a retired agent. The API never needs a connection into the venue network.

## Webhook egress

The API operator configures `WEBHOOK_DESTINATIONS_JSON` as a JSON object mapping each approved HTTPS hostname to its public IPv4 address. Update the pin when the provider changes addresses. Limit deployment egress to those addresses on TCP 443. The client validates the hostname with TLS and uses the pinned address for the connection. Missing configuration disables delivery. Run a delivery test against the approved provider after deployment.
