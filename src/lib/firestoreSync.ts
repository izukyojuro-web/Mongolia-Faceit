import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { PlayerProfile, StandoffAccount, isStaffMember } from '../types/platform';
import { getFirebaseClientAuth, isFirebaseAuthEnabled } from './firebaseAuth';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

let cachedDb: Firestore | null = null;
let connectionChecked = false;

export function getFirestoreClient(): Firestore | null {
  if (!isFirebaseAuthEnabled()) return null;
  if (cachedDb) return cachedDb;
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const dbId = firebaseConfig.firestoreDatabaseId || undefined;
  try {
    cachedDb = initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      dbId
    );
  } catch {
    cachedDb = dbId ? getFirestore(app, dbId) : getFirestore(app);
  }
  return cachedDb;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const auth = getFirebaseClientAuth();
  const user = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified,
      isAnonymous: user?.isAnonymous,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  const db = getFirestoreClient();
  if (!db) return;

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function syncSignedInUserToFirestore(
  player: PlayerProfile,
  standoffAccount: StandoffAccount | null
): Promise<void> {
  const db = getFirestoreClient();
  const auth = getFirebaseClientAuth();
  const fbUser = auth?.currentUser;
  if (!db || !fbUser || !fbUser.emailVerified) return;
  if (fbUser.uid !== player.id) return;

  const isOwnerAdmin = fbUser.email === 'izukyojuro@gmail.com';
  const safeAvatar =
    typeof player.avatarUrl === 'string' && !player.avatarUrl.startsWith('data:')
      ? player.avatarUrl.slice(0, 512)
      : '';

  try {
    const publicSnap = await getDocFromServer(doc(db, 'players_public', player.id));
    const publicPayload: Record<string, unknown> = {
      playerId: player.id,
      nickname: (player.username || 'Player').slice(0, 32),
      avatar: safeAvatar,
      avatarFrame: (player.equippedFrameId || 'frame_default').slice(0, 64),
      standoffId: (standoffAccount?.gameUid || player.standoffId || '').slice(0, 24),
      updatedAt: serverTimestamp(),
    };

    if (!publicSnap.exists()) {
      publicPayload.createdAt = serverTimestamp();
      publicPayload.isVerified = isOwnerAdmin ? Boolean(player.isVerifiedPlayer) : false;
      publicPayload.isPremium = isOwnerAdmin ? Boolean(player.isPremium) : false;
      publicPayload.standoffVerified = isOwnerAdmin
        ? standoffAccount?.verifiedStatus === 'verified'
        : false;
      await setDoc(doc(db, 'players_public', player.id), publicPayload);
    } else if (isOwnerAdmin) {
      publicPayload.isVerified = Boolean(player.isVerifiedPlayer);
      publicPayload.isPremium = Boolean(player.isPremium);
      publicPayload.standoffVerified = standoffAccount?.verifiedStatus === 'verified';
      await setDoc(doc(db, 'players_public', player.id), publicPayload, { merge: true });
    } else {
      await setDoc(doc(db, 'players_public', player.id), publicPayload, { merge: true });
    }
  } catch (err) {
    console.warn('[Firestore sync] skipped players_public sync:', err);
  }

  try {
    const privateSnap = await getDocFromServer(doc(db, 'users_private', player.id));
    const role = isOwnerAdmin
      ? 'admin'
      : isStaffMember(player) && privateSnap.exists()
      ? (privateSnap.data()?.role as string) || 'player'
      : 'player';

    const privatePayload: Record<string, unknown> = {
      uid: player.id,
      email: (fbUser.email || player.email || '').slice(0, 254),
      selectedFrameId: (player.equippedFrameId || 'frame_default').slice(0, 64),
      equippedBadgeIds: player.equippedBadgeId ? [player.equippedBadgeId.slice(0, 64)] : [],
      showcasedTrophyIds: (player.showcaseTrophyIds || []).slice(0, 6),
      updatedAt: serverTimestamp(),
    };

    if (!privateSnap.exists()) {
      privatePayload.role = isOwnerAdmin ? 'admin' : 'player';
      privatePayload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'users_private', player.id), privatePayload);
    } else {
      if (isOwnerAdmin) {
        privatePayload.role = role;
      }
      await setDoc(doc(db, 'users_private', player.id), privatePayload, { merge: true });
    }
  } catch (err) {
    console.warn('[Firestore sync] skipped users_private sync:', err);
  }

  if (standoffAccount && standoffAccount.userId === player.id && /^\d{6,15}$/.test(standoffAccount.gameUid)) {
    const safeSo2Avatar =
      typeof standoffAccount.avatarUrl === 'string' && !standoffAccount.avatarUrl.startsWith('data:')
        ? standoffAccount.avatarUrl.slice(0, 512)
        : '';
    try {
      const so2Snap = await getDocFromServer(doc(db, 'standoff_accounts', player.id));
      const so2Payload: Record<string, unknown> = {
        userId: player.id,
        gameUid: standoffAccount.gameUid.slice(0, 15),
        nickname: standoffAccount.nickname.slice(0, 32),
        avatarUrl: safeSo2Avatar,
        sourceType:
          isOwnerAdmin && standoffAccount.sourceType === 'provider' ? 'authorized_api' : 'manual',
        verifiedStatus: isOwnerAdmin ? standoffAccount.verifiedStatus : 'unverified',
        updatedAt: serverTimestamp(),
      };
      if (!so2Snap.exists()) {
        so2Payload.createdAt = serverTimestamp();
        await setDoc(doc(db, 'standoff_accounts', player.id), so2Payload);
      } else {
        await setDoc(doc(db, 'standoff_accounts', player.id), so2Payload, { merge: true });
      }
    } catch (err) {
      console.warn('[Firestore sync] skipped standoff_accounts sync:', err);
    }
  }
}

export async function removeStandoffAccountFromFirestore(userId: string): Promise<void> {
  const db = getFirestoreClient();
  const auth = getFirebaseClientAuth();
  const fbUser = auth?.currentUser;
  if (!db || !fbUser || !fbUser.emailVerified || fbUser.uid !== userId) return;

  try {
    await deleteDoc(doc(db, 'standoff_accounts', userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `standoff_accounts/${userId}`);
  }
}
