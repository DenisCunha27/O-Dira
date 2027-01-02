import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RULES_PATH = fs.existsSync(path.resolve('DRAFT_firestore.rules'))
  ? path.resolve('DRAFT_firestore.rules')
  : path.resolve('firestore.rules');

const rulesText = fs.readFileSync(RULES_PATH, 'utf8');

test('Dirty Dozen & Security Spec invariants are strictly enforced in Firestore Rules', () => {
  // 1. Default deny catch-all
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  // 2. Email verified check on write paths
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);

  // 3. Identity binding & private PII / vault isolation
  assert.match(rulesText, /match \/users\/\{userId\}/);
  assert.match(rulesText, /match \/private\/info/);
  assert.match(rulesText, /match \/vault\/meta/);
  assert.match(rulesText, /match \/spaces\/\{spaceId\}/);
  assert.match(rulesText, /data\.senderId == request\.auth\.uid/);

  // 4. Strict key allowlisting against shadow fields
  assert.match(rulesText, /data\.keys\(\)\.hasAll\(/);
  assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);

  // 5. ID poisoning & size guards
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /data\.text\.size\(\) <= 2000/);
  assert.match(rulesText, /data\.attachmentDataUrl\.size\(\) <= 180000/);
  assert.match(rulesText, /data\.notes is list && data\.notes\.size\(\) <= 400/);

  // 6. Temporal integrity
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);

  // 7. Query enforcer on allow list
  assert.match(rulesText, /allow list:\s*if isSignedIn\(\) && existing\(\)\.roomId == 'global'/);
  assert.match(rulesText, /allow list:\s*if isValidId\(userId\) && isOwner\(userId\) && existing\(\)\.uid == request\.auth\.uid/);
  assert.equal(/allow list:\s*if isSignedIn\(\);/.test(rulesText), false);

  // 8. Phase 5B Quimê Multiplayer Hub rules & RBAC invariants
  assert.match(rulesText, /function isQuimeAdmin\(\)/);
  assert.match(rulesText, /request\.auth\.token\.email == 'orlandocunhagraf@gmail\.com'/);
  assert.match(rulesText, /match \/quime_global\/\{docId\}/);
  assert.match(rulesText, /match \/quime_houses\/\{ownerUid\}/);
  assert.match(rulesText, /match \/quime_presence\/\{userId\}/);
  assert.match(rulesText, /function isValidQuimeGlobalDoc\(data\)/);
  assert.match(rulesText, /function isValidQuimeHouseDoc\(data, ownerUid\)/);
  assert.match(rulesText, /function isValidQuimePresenceDoc\(data, userId\)/);
  assert.match(rulesText, /allow list:\s*if isSignedIn\(\) && existing\(\)\.hubId == 'global'/);

  // 9. Quimê Physical-Station Minigames Multiplayer & P2P Signaling rules
  assert.match(rulesText, /match \/quime_minigames\/\{stationKey\}/);
  assert.match(rulesText, /function isValidQuimeMinigameDoc\(data, docId\)/);
  assert.match(rulesText, /function isValidQuimeMinigameInputDoc\(data, userId\)/);
  assert.match(rulesText, /data\.maxSeats in \[2, 4\]/);
  assert.match(rulesText, /data\.stateJson\.size\(\) <= 45000/);
  assert.match(rulesText, /match \/p2pRooms\/\{roomId\}\/signals\/\{peerId\}/);

  // 10. Shared Co-op Spaces rules
  assert.match(rulesText, /match \/shared_spaces\/\{shareCode\}/);
  assert.match(rulesText, /function isValidSharedSpaceDoc\(data, docId\)/);
});
