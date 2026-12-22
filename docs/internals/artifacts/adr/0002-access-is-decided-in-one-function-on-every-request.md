# Access is decided in one function, on every request

**Status:** accepted, 2026-12-22.

Three things change who may open an Artifact: its Owner, its Grants and its expiry. There are several ways in: the list, the details, a file read over MCP, a new Version, a Content link, an Upload link. If each checked access its own way, one of them would get it wrong, and that one would be the leak.

One pure function takes an Artifact, the person asking (or nobody) and the time, and answers owner, editor, viewer or nothing. The best Grant that applies wins. Every operation goes through it, and so does every request for a content file: the signature on a Content link says which Artifact and Version were opened and by whom, and the function is asked again whether that person may open the Artifact now.

Someone without access gets the answer they would get for an id that does not exist. Signed in, that is "not found". Signed out, it is "sign in first", for a private Artifact and for a made-up id alike.

## Consequences

- Taking access away works on the next request, including for a page that is already open once it loads another file. What a browser has already loaded stays on that screen.
- A Content link names one Version. After the Owner pins another, a viewer with the page already open keeps the Version they opened until the link expires, an hour at most.
- Every content file costs a database read. For a page of a few files that is cheap, and it is the price of the line above.
- Content is not cached at the edge or shared between people.
- A Grant to a domain matches that domain exactly. A subdomain needs its own Grant.

## Considered options

- Trust the Content link until it expires: no read per file, but a person removed a minute ago keeps loading pages.
- Row filters in each query: fast for lists, and the rule then lives in as many places as there are queries.
