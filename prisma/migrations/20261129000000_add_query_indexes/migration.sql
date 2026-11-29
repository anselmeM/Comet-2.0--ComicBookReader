-- Indexes for hot query paths that were doing sequential scans / sorts:
--   * session/account lookups and cascade deletes by userId
--   * library sorting/filtering inside a user (lastReadAt, title, year)
--   * feed/profile reads of a user's progress ordered by updatedAt
--   * DM history in both directions ordered by createdAt
--   * invitation lookup by (email, status) during registration
-- Written with IF NOT EXISTS so it is safe on databases provisioned earlier.

-- Account / Session
CREATE INDEX IF NOT EXISTS "Account_userId_idx" ON "Account"("userId");
CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId");

-- Invitation
CREATE INDEX IF NOT EXISTS "Invitation_email_status_idx" ON "Invitation"("email", "status");

-- Comic (library list/sort/filter)
CREATE INDEX IF NOT EXISTS "Comic_userId_lastReadAt_idx" ON "Comic"("userId", "lastReadAt");
CREATE INDEX IF NOT EXISTS "Comic_userId_title_idx" ON "Comic"("userId", "title");
CREATE INDEX IF NOT EXISTS "Comic_userId_year_idx" ON "Comic"("userId", "year");

-- ReadingProgress (profile aggregate / feed ordering)
CREATE INDEX IF NOT EXISTS "ReadingProgress_userId_updatedAt_idx" ON "ReadingProgress"("userId", "updatedAt");

-- DirectMessage (conversation history both directions)
CREATE INDEX IF NOT EXISTS "DirectMessage_receiverId_senderId_createdAt_idx" ON "DirectMessage"("receiverId", "senderId", "createdAt");
CREATE INDEX IF NOT EXISTS "DirectMessage_createdAt_idx" ON "DirectMessage"("createdAt");
