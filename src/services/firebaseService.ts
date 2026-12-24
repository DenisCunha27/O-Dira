// Unified Firebase service: Google Auth (with Drive scope token),
// lightweight user profile metadata, Global Chat realtime rooms,
// Casual 14-game invites, and Firestore quota Circuit Breaker.
// Heavy vault payloads & binary media/books are persisted in Google Drive + IndexedDB.

export {
  auth,
  db,
  firebaseApp,
  FIRESTORE_QUOTA_TRIPPED_EVENT,
  FIRESTORE_QUOTA_WARNING,
  getFirestoreCircuitState,
  guardFirestoreWrite,
  handleFirestoreError,
  isFirestoreCircuitOpen,
  isFirestoreQuotaError,
  OperationType,
  subscribeFirestoreCircuit,
  testFirestoreConnection,
  tripFirestoreCircuit,
  type FirestoreCircuitState,
  type FirestoreErrorInfo,
} from './firebaseClient';

export {
  clearDriveAccessToken,
  firebaseGoogleSignIn,
  firebaseLogout,
  getDriveAccessToken,
  getDriveTokenAgeMs,
  GOOGLE_DRIVE_FILE_SCOPE,
  hasPreviouslyAuthorizedDrive,
  initFirebaseAuth,
  initFirebasePersistence,
  restorePersistedDriveToken,
  savePersistedDriveToken,
  setDriveAccessToken,
  syncUserProfileToFirestore,
  toUserProfile,
  trySilentDriveTokenRefresh,
  type AuthUserProfile,
  type PersistedDriveToken,
} from './firebaseAuth';

export {
  acceptGameInvite,
  cancelGameInvite,
  deleteChatMessage,
  sendChatAttachment,
  sendChatText,
  subscribeGameInvites,
  subscribeGlobalMessages,
  syncChatUserProfile,
  type GlobalChatMessage,
  type GlobalGameInvite,
} from './chatService';
