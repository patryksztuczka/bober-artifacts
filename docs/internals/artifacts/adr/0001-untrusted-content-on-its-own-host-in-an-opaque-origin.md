# Artifact content is untrusted, so it runs on its own host in an opaque origin

**Status:** accepted, 2026-12-22.

An Artifact is HTML with scripts, written by a person or an AI assistant, and opened by someone who is signed in. Served from the app's origin, any script in it could call the api as its viewer: list their Artifacts, share them, delete them. We cannot tell good scripts from bad ones, and removing scripts would remove the product.

Content therefore never shares an origin with the app. It is served only on the Content host, a second hostname of the same Worker, under a signed, short-lived Content link. The Worker decides by the request's host first: app routes do not exist on the Content host, and content routes do not exist anywhere else. The app shows the page in an iframe with `sandbox` and without `allow-same-origin`, and the response carries the same sandbox as a Content-Security-Policy, so a Content link opened directly is confined too. Each page gets an opaque origin: no cookies, no storage, nothing to share with another Artifact.

The policy also limits the network to the files of the Version itself and to the hosts in the Artifact's Settings. A page that read something sensitive has nowhere to send it unless its Owner allowed that host.

## Consequences

- An installation needs two hostnames, and the app refuses to start when they are the same.
- Pages cannot use `localStorage`, cookies or IndexedDB. They ship their scripts and styles inline or as files next to the page.
- A page loaded in the browser cannot call the api, by design. An Artifact that needs live data needs a decision of its own.
- An Owner who allows a host trusts it with everything the page can see.

## Considered options

- Sandbox the iframe on the app's origin: one missing header or one direct link, and the script runs as the app.
- A subdomain per Artifact: stronger separation between Artifacts, at the cost of a wildcard certificate and DNS record in every installation. The opaque origin gives the same separation.
- Sanitise the HTML: it breaks charts and interactive pages, which are the reason to publish.
