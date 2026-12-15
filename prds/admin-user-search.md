# Admin user search

2026-12-15 21:29 UTC

Admins need to find a signed-in builder before granting judge access, even when the account falls outside the newest 500.

Search names and GitHub logins on users and email on private userContacts with Convex full-text indexes. Check admin access first. Merge up to 50 hits per field by user ID. Keep the current role controls. Clearing the field restores the newest accounts.

Check prefix matches, pasted emails, duplicate hits, missing contacts, empty results and access denial.

## Admins only

2026-12-15 23:39 UTC

Add a checkbox below search. Default to all users. Read the newest 500 admins through an isAdmin index and apply the same word matching within that group. Keep the search text when switching views and update the list when access changes.
