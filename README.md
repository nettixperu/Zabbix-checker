<div align="center">
  <img src="assets/nettix-wordmark.svg" alt="Nettix" width="190">
  <h1>Zabbix Support Alerts</h1>
  <p><strong>See Zabbix incidents and coordinate first response right from your browser.</strong></p>
  <p>Lightweight companion extension for Chrome and Firefox · Spanish interface · No extra backend</p>
  <p><sub>v0.2.1 · Firefox API compatibility fix</sub></p>
  <p>
    <a href="downloads/zabbix-support-chrome-v0.2.1.zip"><strong>Download for Chrome</strong></a>
    &nbsp;·&nbsp;
    <a href="downloads/zabbix-support-firefox-v0.2.1.zip"><strong>Download for Firefox</strong></a>
  </p>
  <p><a href="README.es.md">Leer en español</a></p>
  <img src="docs/screenshots/popup-demo.png" width="350" alt="Zabbix Support Alerts popup showing sample incidents, severity, case ownership, and team notes">
  <p><sub>Popup captured in Chromium. All incidents, hosts, and operator names shown are fictional demo data.</sub></p>
</div>

## Why this extension?

Keep the active incident queue visible without leaving your current tab or waiting for an email. Zabbix Support Alerts brings the most urgent problems into a compact browser popup and gives operators a shared place to acknowledge an incident and leave a short update.

## What it can do

- **Triage at a glance:** severity colors, resource-category icons, age, host, and case status in a compact list.
- **Find the important alerts:** critical-count badge, severity summary on the browser icon, and a popup search for hosts or problem text.
- **Coordinate in context:** take a case by acknowledging it in Zabbix; add short comments that other operators can see on the event.
- **Go to the source:** open the matching problem directly in the Zabbix interface.
- **Choose how alerts reach you:** optional gentle sound and browser notifications; turn the sound on or off from the popup.
- **Stay current:** refresh on demand and poll Zabbix every 30 seconds while the browser is open.
- **Keep the setup simple:** connect one Zabbix instance per browser profile. The extension talks directly to Zabbix; it has no separate service or database.

Comments are saved as Zabbix event acknowledgements, so the operator, time, and message stay with the event. The extension does not create a separate chat or assignment database.

## Install and connect

### Chrome

1. [Download the Chrome package](downloads/zabbix-support-chrome-v0.2.1.zip) and extract it.
2. Open `chrome://extensions`, turn on **Developer mode**, and choose **Load unpacked**.
3. Select the extracted package folder.
4. Open the extension, enter your Zabbix URL and your individual username and password, then allow access to that Zabbix origin.

See Google's guide to [loading an unpacked extension](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).

### Firefox

1. [Download the Firefox package](downloads/zabbix-support-firefox-v0.2.1.zip) and extract it.
2. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `manifest.json` from the extracted folder.
3. Open the extension and connect your individual Zabbix account.

This is a temporary developer installation and Firefox removes it when the browser restarts. Regular Firefox releases require Mozilla-signed add-ons; this repository's package has not been submitted for signing or published on AMO. See Mozilla's [temporary installation guide](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) and [signing overview](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/).

### Requirements

- A Zabbix account allowed to view problems and acknowledge events.
- An HTTPS Zabbix URL. HTTP is accepted only for localhost testing.
- MFA-enabled Zabbix groups may not allow this extension's username-and-password API login. Check the permitted access method with your Zabbix administrator.

## Security and privacy

- The password is sent to Zabbix for sign-in and is not saved by the extension.
- The Zabbix session token is stored in the browser's local extension storage so the session can continue. Browser local storage is **not encrypted**; protect the browser profile and sign out on shared computers.
- Use a separate Zabbix account for each operator. Do not share credentials.
- The extension requests access only to the Zabbix origin configured by the operator and communicates directly with that instance.
- Problems and comments remain in Zabbix. No Nettix-hosted backend receives them.

## Scope and current limitations

- One Zabbix instance per browser profile; the browser must remain open to poll for alerts.
- Taking a case uses Zabbix's acknowledgement state. It is not an independent assignment system and does not provide a “release case” action.
- Comments use `event.acknowledge` and are available for Zabbix trigger problems. They are not a general-purpose team chat and cannot be edited or deleted here.
- The popup renders up to 50 rows at a time. Zabbix results are still processed as a full list, so unusually large problem sets can increase memory use and slow filtering.
- If the Zabbix role cannot read user records, comments remain visible but some author names may appear as user IDs.

## Build locally

The same UI and logic are packaged with separate browser manifests:

- Chrome: Manifest V3 service worker (`manifest.chrome.json`).
- Firefox: Manifest V3 background script (`manifest.firefox.json`).

With Node.js and `zip` installed, run:

```sh
node scripts/package.mjs
```

This creates unpacked builds in `dist/chrome` and `dist/firefox`, plus browser-specific ZIP files. The published downloads are in [`downloads/`](downloads/).

## Project

Built by [Nettix](https://www.nettix.com.pe/) for support teams working with Zabbix. Suggestions and bug reports are welcome in [GitHub Issues](https://github.com/nettixperu/Zabbix-checker/issues).
