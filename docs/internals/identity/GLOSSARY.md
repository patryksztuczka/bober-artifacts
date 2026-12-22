# Identity

Who is calling. Identity owns the people who can sign in, how they prove who they are, and how long that proof lasts. Other contexts reference a User by id and learn the caller from Identity's middleware.

## Language

**User**:
A person who has signed in at least once, known by one email address. Other contexts refer to a User by id, or by that address when something is shared before the person's first Sign-in.
_Avoid_: Account, customer, profile

**Member**:
Someone whose email address the installation's operator listed, directly or through its domain. Membership is not a property of the User: it is read from the installation's configuration each time it matters. Only Members publish new Artifacts.
_Avoid_: Employee, admin, internal user

**Sign-in**:
Proving to the system that you read mail at an address, by entering a Sign-in code. It starts a Session, and the first one creates the User (Identity ADR 0003).
_Avoid_: Login, log in, sign-up, register, authenticate (as a noun)

**Sign-in code**:
A short number sent by email that completes one Sign-in for the address it was sent to. It expires, works once and stops working after a few wrong guesses.
_Avoid_: OTP, password, magic link, verification code

**Admitted address**:
An email address that may receive a Sign-in code: a Member's, or one an Artifact is shared with, by address or by domain. Asking for a code with any other address looks the same and sends nothing.
_Avoid_: Allowlisted, invited user

**Session**:
The period during which the system accepts a signed-in User's requests without asking again. It ends at sign-out or when it expires, and using the app does not extend it.
_Avoid_: Token, cookie, login

**Current User**:
The User a request acts for, known only after Identity has checked the Session or an MCP client's access token. An operation that needs one refuses a request without it.
_Avoid_: Me, principal

**Current Viewer**:
The person opening an Artifact: the Current User, or nobody when the request is signed out. Only operations that also work signed out read it.
_Avoid_: Guest, anonymous user, visitor

**MCP client**:
An AI assistant or tool that calls the MCP endpoint for a User, such as Claude or Cursor. It registers itself with Identity, and acts only for a User who gave it Consent.
_Avoid_: Agent, integration, connected app, OAuth client (outside the auth package)

**Consent**:
A User's permission for one MCP client to act for them. The User gives it on the consent screen, after Sign-in; the MCP client then holds an access token bound to the MCP endpoint and can renew it.
_Avoid_: Authorization, grant, approval
