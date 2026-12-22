# Artifacts

What people publish and who may open it. Artifacts owns every published page, its history, and the rules for sharing it.

## Language

**Artifact**:
A page, with the files it needs, published at one address that stays the same while its content changes. It starts private: only its Owner can open it.
_Avoid_: Document, page (for the whole), site, project

**Version**:
One published state of an Artifact's files, numbered from 1. It never changes (Artifacts ADR 0003).
_Avoid_: Revision, draft, release

**Current version**:
The Version the Artifact points at: the last one published, or an older one that was restored.
_Avoid_: Latest version, live version, head

**Base version**:
The Version an editor started from when publishing a new one. If it is no longer the Current version, the new one is refused.
_Avoid_: Parent, previous version

**Entry file**:
The file that opens when someone opens the Artifact. Every Version has one.
_Avoid_: Main page, root

**Owner**:
The User who published the Artifact. There is exactly one. Only the Owner shares it, changes its title and Settings, and deletes it.
_Avoid_: Author, creator, admin

**Editor**:
Someone with a Grant to change an Artifact: they publish Versions, restore them and see the whole history. They cannot share it.
_Avoid_: Collaborator, contributor

**Viewer**:
Someone who may open an Artifact and nothing else. They see one Version: the pinned one, or the Current version.
_Avoid_: Reader, guest

**Grant**:
Access to one Artifact given to one Audience in one role, Editor or Viewer. When several apply to a person, the best one counts.
_Avoid_: Permission, share, invitation, ACL entry

**Audience**:
Who a Grant is for: one email address, everybody at exactly one email domain, or the Public.
_Avoid_: Recipient, group, target

**Public**:
The Audience of anyone who has the Artifact's address, signed in or not. It can only be given the Viewer role.
_Avoid_: Unlisted, anonymous, everyone

**Settings**:
What the Owner decides about an Artifact besides its title and Grants: the Allowed hosts, the Pinned version and when it expires.
_Avoid_: Options, configuration

**Allowed host**:
A host on the internet that the Artifact's pages may load from and call. Without any, a page reaches only its own files.
_Avoid_: Whitelist, trusted domain

**Pinned version**:
The Version every Viewer sees, whatever the Current version is.
_Avoid_: Frozen, published version

**Expiry**:
The moment an Artifact closes to Viewers. The Owner and Editors keep their access.
_Avoid_: Deadline, time to live

**Content host**:
The separate hostname that serves Artifact files and nothing else, so a page's scripts never share an origin with the app (Artifacts ADR 0001).
_Avoid_: CDN, static host, sandbox domain

**Content link**:
A short-lived signed address on the Content host where one person's browser loads one Version. The app makes one on each visit. It is not the address people share.
_Avoid_: Artifact URL, share link, token

**Upload link**:
A short-lived signed address on the Content host that takes one file for one Artifact. The file becomes part of the Artifact when a Version names it.
_Avoid_: Presigned URL, dropbox
